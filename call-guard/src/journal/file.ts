// Node journal: one encrypted file per (contract, private state).
//
// Across processes (I6, I9, I18), with no window where a half-written or someone else's file is visible:
//  - create(): the sealed entry is written to a unique tmp file and fsynced, then link()ed to its final name. link fails
//    with EEXIST if the name exists, so taking the slot is atomic AND the visible file always has its full content
//    (an O_EXCL open followed by a write left an empty file visible to other processes; T3 bug 1).
//  - put()/remove(): the read-check-write runs under a short per-key operation lock (<key>.lock, itself created by
//    link() with the owner's pid/host/run inside). A newer entry can therefore not be created between the id check
//    and the rename/unlink by another put/remove (T3 bug 2). create() takes no lock: it can only add a name that does
//    not exist, and put()/remove() never re-create a name under the lock except through link() (EEXIST = not ours).
//  - hold(): the guard's cross-process per-key lock (<key>.hold) for a whole callTx / settle (I18). Non-blocking:
//    null when another live process holds it. The holder rewrites its time every holdStaleMs / 3, so only a hold
//    nobody refreshes (dead holder on another host, a frozen process) is ever broken by age.
//  A lock whose holder is provably gone (ownerState: its process or its thread ended, or it was written on this host before
//  its last boot) or older than its bound (other hosts can't be checked) is broken, by one process at a time (I220, changeLock).
//  A lock this process failed to release is abandoned (I30): this process breaks it at once (see ABANDONED).
// Verification (I33 나): put() and remove(key, id) read the entry's id under the operation lock before anything changes.
//  Only a missing file is "none". A file that exists but whose id cannot be read (wrong password, damaged, I/O error)
//  makes them throw with nothing changed (an empty file too: ours are linked whole).
// Durability (I3): data is fsynced before it is made visible (tmp fsync, then link / rename), and the directory is
// fsynced after the name changes, so an OS crash or power cut cannot roll back a write that returned.
import { mkdirSync, readFileSync, renameSync, readdirSync, rmSync, existsSync, openSync, closeSync, fsyncSync, statSync, unlinkSync } from 'node:fs';
import { uptime } from 'node:os';
import path from 'node:path';
import { encode, decode } from '../core/codec.ts';
import { checkPassword } from '../core/password.ts';
import { deriveKeys, deriveTagKey, isSalt, tagWith, newSalt, seal, unsealAny } from '../core/seal.ts';
import { type JournalEntry, type JournalStore, type JournalList, type EntryInfo, type Owner, type HoldRelease, entryInfo, JournalUnreadableError, JournalOwnershipError, SALT_LOST, unread } from '../core/types.ts';
import { nodeLiveness, ownerState, thisOwner, sameSpace, surelyAlive, unwritten } from '../lock/owner.ts';
import { beside, changeLock, linkNew, readOrNull, replaceFile } from '../lock/lockfile.ts';

/** fsync a directory so a create/rename/unlink in it survives an OS crash. Platforms that can't (Windows: EISDIR/EPERM on
 *  opening or syncing a directory; some filesystems: EINVAL/ENOTSUP) are skipped: the file data itself is still synced. */
export function syncDir(dir: string) {
  let fd: number;
  try { fd = openSync(dir, 'r'); } catch (err: any) { if (DIR_SYNC_UNSUPPORTED.has(err?.code)) return; throw err; }
  try { fsyncSync(fd); } catch (err: any) { if (!DIR_SYNC_UNSUPPORTED.has(err?.code)) throw err; } finally { closeSync(fd); }
}
const DIR_SYNC_UNSUPPORTED = new Set(['EISDIR', 'EPERM', 'EINVAL', 'ENOTSUP', 'EBADF']);
/** I782: the folder `dir`, and those above it that are not there. The name of a new folder is on the disk only once the folder it is in is synced: without that a power cut can take it with every synced file in it.
 *  One that cannot be synced (a parent that may not be read) stops nothing: the folder is there. */
export function makeDir(dir: string, mode?: number): void {
  const first = mkdirSync(dir, { recursive: true, mode }); if (first === undefined) return;
  for (let d = path.resolve(dir), top = path.resolve(first); d.length >= top.length; d = path.dirname(d)) try { syncDir(path.dirname(d)); } catch { /* said above */ }
}

/**
 * Lock contents (holds and operation locks) this process tried to release and could not (I30). Its own lock would
 * otherwise look alive (same pid, same run) and block this process until holdStaleMs; stale() treats these as abandoned
 * and breaks them at once. Process-wide, so another FileJournalStore on the same folder in this process sees them too.
 * Other processes still see a live pid and wait for the age bound, as for any live holder.
 */
const ABANDONED = new Set<string>();

/** remove() unlinked the entry but could not make that durable (the directory fsync failed): the error carries
 *  removed: true, so the guard can say the journal state is unknown without reading it again (I31). */
function removedNotSynced(err: unknown): unknown {
  if (err !== null && typeof err === 'object') { try { (err as any).removed = true; if ((err as any).removed === true) return err; } catch { /* frozen */ } }
  const out: any = new Error(`call-guard: the journal entry was removed, but its folder could not be synced: ${String((err as Error)?.message ?? err).slice(0, 120)}`);
  out.code = (err as any)?.code; out.cause = err; out.removed = true;
  return out;
}

const uid = () => globalThis.crypto.randomUUID();

/** I591: the salt in this file; null: there is none, or what is there is no salt. */
export function saltIn(f: string): string | null { const s = readOrNull(f)?.trim(); return isSalt(s) ? s : null; }
/** I642: what is at this place. Throws when it cannot be looked at (no rights, a loop of links): that is no "nothing is there". */
export function folderAt(dir: string): 'folder' | 'file' | 'missing' { try { return statSync(dir).isDirectory() ? 'folder' : 'file'; } catch (err: any) { if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') return 'missing'; throw err; } }
/** I622: somebody may be putting the right salt back at this moment (as the warning of I563 says): a file that is none is one only when it has not changed for a second. Its caller is no async function, so it stands still here; only with a damaged one. */
function settled(f: string): void {
  const look = () => { try { const s = statSync(f); return s.size === 0 || saltIn(f) === null ? `${s.size} ${s.mtimeMs} ${s.ino}` : null; } catch { return null; } };
  for (let i = 0, was = look(); was !== null && i < 10; i++) { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1_000); const now = look(); if (now === was) return; was = now; }
}
/** I622: a name of its own: an earlier damaged one stays. */
const damagedName = (f: string): string => { let n = `${f}.damaged`; for (let i = 2; existsSync(n); i++) n = `${f}.damaged.${i}`; return n; };
/** Puts a new salt where there is none that counts. false: another process did. keep: what was there stays beside it, as `salt.damaged`. One process at a time takes a damaged one away, never the new one of another. */
export function makeSalt(f: string, keep: boolean): boolean {
  settled(f);
  for (let i = 0; i < 20; i++) {
    if (linkNew(f, newSalt(), true)) return true; const seen = readOrNull(f); if (seen === null) continue; if (isSalt(seen.trim())) return false;
    changeLock(f, seen, (who) => { try { return ownerState(JSON.parse(who)) === 'gone'; } catch { return true; } }, () => JSON.stringify({ ...thisOwner(), n: uid() }), () => (keep || seen.trim() ? renameSync(f, damagedName(f)) : rmSync(f, { force: true })));
  }
  throw new Error(`call-guard: ${f} is damaged and could not be replaced`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Operation locks (put/remove) are held for milliseconds; one older than this is broken even if its holder can't be checked. */
const OP_LOCK_STALE_MS = 30_000;
/** How long put/remove wait for the operation lock before throwing. */
const OP_LOCK_WAIT_MS = 15_000;
/**
 * I429: a holder whose pid is there, where the system does not say since when (not Linux): it may be another program that was given the pid. Its lock is broken once it is holdStaleMs old and was seen
 * unchanged for this long by who waits. Seen, and not only old: after the computer slept both wake up, and a holder that lives is done in some ms. A look counts for a second at most, so that sleep is no wait.
 */
const WATCH_MS = 10_000, LOOK_MS = 1_000;
const WATCHED = new Map<string, { last: number; for: number }>();

interface LockRec extends Owner { at: number }
/** What is under an entry's name, as put/remove see it under the operation lock. */
type Current = { kind: 'none' } | { kind: 'entry'; e: JournalEntry };

export interface FileJournalOptions {
  /** Open an existing journal without writing anything: no mkdir, no salt file; create/put/remove/hold throw. */
  readOnly?: boolean;
  /** A hold (cross-process per-key lock of a callTx / settle) not refreshed for this long is broken when nobody can say
   *  that its holder is alive (another host, a reused pid). On Linux a holder that is alive but frozen keeps it (LIMITS 16). A live holder refreshes it every holdStaleMs / 3.
   *  Default 30 min, the default maxBuildMs. */
  holdStaleMs?: number;
  /**
   * I282: another lock that everybody who opens this folder goes through (./start/node: the system's own). Given: this store makes no lock files. It has no hold(): what that would
   * guard is the caller's Liveness to lock. put() and remove() run their short step in it: it waits for its turn, and ends with fn.
   */
  lock?: <T>(key: string, fn: () => Promise<T>) => Promise<T>;
}

/** One encrypted file per (contract, private state). See the header for the cross-process rules. */
export class FileJournalStore implements JournalStore {
  private dir: string;
  /** The key that seals first, then those of the password's other Unicode forms (read only): deriveKeys. */
  private k: Promise<CryptoKey[]>;
  /** I56: tag()'s key, derived once, when it is first asked for. */
  private tagKey: () => Promise<CryptoKey>;
  readonly readOnly: boolean;
  private holdStaleMs: number;
  private lock: FileJournalOptions['lock'];
  private me: Owner;
  /** I31 (REPORT §2 마): the salt the key was derived from, compared with the salt file by reopenable(). */
  private salt: string;
  /** I645: there were entries when a new salt had to be drawn. */
  private lost = new Map<string, string>();

  /** Open (read-only) an existing journal: throws if the folder or its salt file is missing; never writes anything. */
  static open(dir: string, password: string, opts: FileJournalOptions = {}) { return new FileJournalStore(dir, password, opts); }

  constructor(dir: string, password: string, opts: FileJournalOptions = {}) {
    checkPassword(password);
    this.dir = dir;
    this.readOnly = !!opts.readOnly;
    const stale = opts.holdStaleMs ?? 30 * 60_000;
    // Infinity/NaN would make the refresh interval overflow to 1 ms (the hold file rewritten hundreds of times a second).
    if (typeof stale !== 'number' || !Number.isFinite(stale) || stale <= 0) throw new Error(`call-guard: holdStaleMs must be a finite positive number of milliseconds (got ${String(stale)})`);
    this.holdStaleMs = stale;
    this.me = nodeLiveness().me();
    if ((this.lock = opts.lock)) (this as { hold?: unknown }).hold = undefined;
    const saltFile = path.join(dir, 'salt');
    if (this.readOnly) {
      if (folderAt(dir) !== 'folder') throw new Error(`call-guard: no journal folder at ${dir}`);
      if (saltIn(saltFile) === null) throw new Error(`call-guard: the journal folder ${dir} has no salt file${existsSync(saltFile) ? ' that is whole' : ''}, so it cannot be decrypted`);
    } else {
      makeDir(dir);
      // linked from a complete tmp file: another process never reads a half-written (empty) salt
      if (saltIn(saltFile) === null) {
        // I563, I591 (one that is no salt is as good as none): entries, and still no salt (another process links it before its first entry): they stay as they are, and why nobody can read them is said here: afterwards it looks like a wrong password
        const names = readdirSync(dir).filter((f) => f.endsWith('.entry')), lost = names.length;
        if (makeSalt(saltFile, lost > 0) && lost && (this.lost = new Map(names.map((f) => [f.slice(0, -6), readOrNull(path.join(dir, f)) ?? ''])))) process.emitWarning(`call-guard: the journal folder ${dir} holds ${lost} entr${lost === 1 ? 'y' : 'ies'} and its salt file was gone or damaged: they cannot be read without it (the password may be right). Put the file "salt" back from a copy of the folder; a new one was made for new entries`, { code: 'CALL_GUARD_NO_SALT' });
        syncDir(dir);
      }
      this.sweep();
    }
    this.salt = readFileSync(saltFile, 'utf8').trim();
    this.k = deriveKeys(password, this.salt);
    this.k.catch(() => {}); // surfaced on first use
    let t: Promise<CryptoKey> | undefined; this.tagKey = () => (t ??= deriveTagKey(password, this.salt));
  }
  async tag(text: string) { return tagWith(await this.tagKey(), text); }
  private file(key: string) { return path.join(this.dir, `${key}.entry`); }
  /**
   * I31 (REPORT §2 마, 2026-12-22): null when the same folder opened again (after a restart) can read what this object
   * reads: its salt file is still the one the key was derived from. Else why not: the salt file was removed (an age-based
   * cleaner: it is the oldest file), or the folder was deleted and made again by another process (another salt). Its
   * entries read fine here and are unreadable after a restart, so the guard does not call them 'kept'.
   */
  async reopenable(): Promise<string | null> {
    let now: string;
    try { now = readFileSync(path.join(this.dir, 'salt'), 'utf8').trim(); }
    catch (err: any) { return err?.code === 'ENOENT' ? `the journal folder's salt file is gone (${path.join(this.dir, 'salt')}): no entry can be read after a restart` : `the journal folder's salt file cannot be read (${String(err?.message ?? err).slice(0, 120)})`; }
    return now === this.salt ? null : 'the journal folder holds another salt than the one its entries were sealed with (deleted and made again by another process?): they cannot be read after a restart';
  }
  private async box(e: JournalEntry) { return seal((await this.k)[0], encode(e)); }
  private writable() { if (this.readOnly) throw new Error('call-guard: this journal was opened read-only'); }

  async create(e: JournalEntry) {
    this.writable();
    const box = await this.box(e);
    if (!linkNew(this.file(e.key), box, true)) return false;
    syncDir(this.dir); return true;
  }

  async put(e: JournalEntry) {
    this.writable();
    const box = await this.box(e);
    await this.withOpLock(e.key, async () => {
      const f = this.file(e.key);
      const cur = await this.current(e.key); // I33 (나): a file whose id cannot be read throws here, nothing written
      if (cur.kind === 'entry' && cur.e.id !== e.id) throw new JournalOwnershipError(e.key);
      if (cur.kind === 'none') {
        // Gone (settled or dropped meanwhile): re-created only if still free, never over a create() that won the name.
        if (!linkNew(f, box, true)) throw new JournalOwnershipError(e.key);
      } else {
        // The name exists and is ours: nobody can replace or remove it while we hold the lock.
        replaceFile(f, box);
      }
      syncDir(this.dir);
    });
  }

  get(key: string) { return this.read(key); }
  private async read(key: string): Promise<JournalEntry | null> {
    const cur = await this.current(key);
    return cur.kind === 'entry' ? cur.e : null;
  }
  /**
   * get() without the overridable method: what put/remove check under the operation lock. 'none' only when the file
   * does not exist. Throws JournalUnreadableError (wrong password, damaged, sealed for another key) or the I/O error
   * when the file exists but cannot be read: the caller then changes nothing (I33 나).
   */
  private async current(key: string): Promise<Current> {
    const raw = readOrNull(this.file(key));
    if (raw === null) return { kind: 'none' };
    const keys = await this.k; let e: JournalEntry; // (its failing says nothing about this file)
    try { e = decode<JournalEntry>(await unsealAny(keys, raw)); }
    catch (err) { throw new JournalUnreadableError(key, this.lost.get(key) === raw ? new Error(SALT_LOST) : err); }
    // An entry sealed for another key (a file copied or renamed in the folder) is not this private state's call.
    if (e?.key !== key) throw new JournalUnreadableError(key, new Error(`entry key ${String(e?.key).slice(0, 12)}… does not match its file name`));
    return { kind: 'entry', e };
  }

  async list() {
    const out: JournalList = { entries: [], unreadable: [] };
    for (const f of readdirSync(this.dir).filter((f) => f.endsWith('.entry'))) {
      const key = f.slice(0, -6);
      try { const e = await this.get(key); if (e) out.entries.push(e); }
      catch (err) { out.unreadable.push(unread(key, err)); /* I334 */ }
    }
    out.entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return out;
  }

  /** list() without plaintext: every readable entry as EntryInfo (no nextPrivateState), unreadable ones reported. */
  async listInfo(): Promise<{ entries: EntryInfo[]; unreadable: JournalList['unreadable'] }> {
    const { entries, unreadable } = await this.list();
    return { entries: entries.map(entryInfo), unreadable };
  }

  /**
   * With id (I9, I33 나): removes the entry only if it reads as that call. None (no file) or another call's entry: nothing
   * changes. A file whose id cannot be read: throws, nothing changes. Without id: removes whatever
   * is there, unread (discard of an unreadable entry). If the unlink happened but the directory fsync failed, the error
   * carries removed: true.
   */
  async remove(key: string, id?: string) {
    this.writable();
    if (id !== undefined) { // cheap pre-check without the lock; the check that counts is repeated under it
      const pre = await this.get(key).catch(() => undefined); // a failed read is decided under the lock
      if (pre === null) return; // no file
      if (pre && pre.id !== id) return;
    }
    await this.withOpLock(key, async () => {
      if (id !== undefined) { const cur = await this.current(key); if (cur.kind !== 'entry' || cur.e.id !== id) return; }
      try { unlinkSync(this.file(key)); } catch (err: any) { if (err?.code === 'ENOENT') return; throw err; }
      try { syncDir(this.dir); } catch (err) { throw removedNotSynced(err); }
    });
  }

  /**
   * The cross-process per-key lock the guard holds for a whole callTx / reconcile / resolve / discard of one private
   * state (I18). Returns a release function, or null at once if another live holder has it.
   */
  async hold(key: string): Promise<HoldRelease | null> {
    this.writable();
    const f = path.join(this.dir, `${key}.hold`);
    let token = this.tryLock(f, this.holdStaleMs);
    if (!token) return null;
    // A live holder refreshes its hold well before holdStaleMs, so only a holder that stopped (dead, frozen, other host
    // gone) is ever broken by age; a long build/prove or wait no longer loses the lock (Fable recommendation 3).
    // A file that is no longer ours (broken as stale while this process was frozen, re-taken by another) is marked lost:
    // the guard checks it right before submit and sends nothing (Fable F2 recommendation 3). Refreshing stops then.
    // The interval is clamped to setInterval's maximum (a larger one would overflow to 1 ms).
    let lost = false;
    const timer = setInterval(() => {
      try { const next = this.refresh(f, token!); if (next === null) { lost = true; clearInterval(timer); } else token = next; } catch { /* next tick */ }
    }, Math.min(2 ** 31 - 1, Math.max(10, Math.floor(this.holdStaleMs / 3))));
    (timer as any).unref?.();
    // I30: a release that fails still throws (the guard reports it as a warning), but its token is abandoned, so this
    // process takes the key again at once instead of waiting holdStaleMs for its own leftover.
    const release: HoldRelease = async () => {
      clearInterval(timer);
      try { this.unlock(f, token!); } catch (err) { ABANDONED.add(token!); throw err; }
    };
    release.lost = () => lost || readOrNull(f) !== token;
    return release;
  }

  /** Rewrite our own lock file with a new time (atomic rename). null if it is no longer ours (broken and re-taken). */
  private refresh(f: string, token: string): string | null {
    if (readOrNull(f) !== token) return null;
    const next = this.token(), tmp = beside(f, next, false);
    try {
      if (changeLock(f, token, this.goneIn(OP_LOCK_STALE_MS, false), () => this.token(), () => renameSync(tmp, f))) return next;
      return readOrNull(f) === token ? token : null; // being broken right now (this process was frozen too long): the next look says
    } finally { rmSync(tmp, { force: true }); }
  }

  // ---------- locks ----------

  private async withOpLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    if (this.lock) return this.lock(key, fn);
    const f = path.join(this.dir, `${key}.lock`);
    const end = Date.now() + OP_LOCK_WAIT_MS;
    let token: string | null;
    while (!(token = this.tryLock(f, OP_LOCK_STALE_MS, false))) {
      if (Date.now() > end) throw new Error(`call-guard: journal entry ${key.slice(0, 12)}… is locked by another process (${f}); try again`);
      await sleep(1 + Math.random() * 3);
    }
    // I30: failing to remove the operation lock does not change what fn did (its value or its error stands). The lock
    // is abandoned: this process breaks it at once, others after OP_LOCK_STALE_MS.
    const unlock = () => { try { this.unlock(f, token!); } catch { ABANDONED.add(token!); } };
    let out: T;
    try { out = await fn(); } catch (err) { unlock(); throw err; }
    unlock();
    return out;
  }

  /** A new lock content that names this thread. */
  private token() { return JSON.stringify({ ...this.me, at: Date.now(), n: uid() }); }
  private goneIn(staleMs: number, frozen: boolean) { return (seen: string) => this.stale(seen, staleMs, frozen); }

  /** Take lock file f (linked from a complete tmp file). Returns its content (the token) or null if a live holder has it. */
  private tryLock(f: string, staleMs: number, frozen = true): string | null {
    const token = this.token();
    for (let attempt = 0; attempt < 4; attempt++) {
      if (linkNew(f, token, false)) return token;
      const seen = readOrNull(f);
      if (seen === null) continue; // released meanwhile
      if (!this.stale(seen, staleMs, frozen)) return null;
      if (changeLock(f, seen, this.goneIn(OP_LOCK_STALE_MS, false), () => this.token())) ABANDONED.delete(seen);
    }
    return null;
  }

  private unlock(f: string, token: string) {
    // Only our own lock: if it was broken as stale and re-taken, the file is someone else's now.
    const gone = this.goneIn(OP_LOCK_STALE_MS, false);
    let done: boolean;
    try { done = changeLock(f, token, gone, () => this.token()); }
    catch (err) { // no room for the claim (a full disk)? Then without one: nobody breaks the lock of a process that is at work
      if ((err as any)?.code !== 'ENOSPC' && (err as any)?.code !== 'EDQUOT') throw err;
      if (readOrNull(f) === token) rmSync(f, { force: true }); return;
    }
    if (!done && readOrNull(f) === token) throw new Error('call-guard: this lock is being broken by another process'); // abandoned: gone in a moment
  }

  /** Is the lock content `seen` abandoned? `frozen`: also when its holder is there but has not written its time for staleMs. */
  private stale(seen: string, staleMs: number, frozen: boolean): boolean {
    if (ABANDONED.has(seen)) return true; // our own, its release failed (I30)
    let r: LockRec;
    try { r = JSON.parse(seen); } catch { return true; } // never written by us half-way (linked whole): garbage
    if (typeof r?.at !== 'number' || typeof r?.pid !== 'number') return true;
    const now = Date.now(), who = ownerState(r);
    if (who === 'gone') return true;
    // it may be anywhere between its check and its write: only its end frees this one. One that stood still for hours too, where it is sure that it is there (I263)
    if (who === 'alive' && (!frozen || surelyAlive(r))) return !surelyAlive(r) && unwritten(seen, r.at, this.holdStaleMs) && this.watched(seen);
    if (unwritten(seen, r.at, staleMs)) return true;
    return r.host === this.me.host && sameSpace(r) && r.at < now - uptime() * 1000; // taken before the last boot, which says nothing about a lock of another machine (I312), nor of another container: uptime() can be this one's own (I581)
  }

  /** This very content was looked at for long enough (I429). */
  private watched(seen: string): boolean {
    const t = performance.now(), w = WATCHED.get(seen) ?? { last: t, for: 0 }; w.for += Math.min(LOOK_MS, t - w.last); w.last = t; WATCHED.delete(seen);
    if (w.for < Math.min(WATCH_MS, this.holdStaleMs)) { if (WATCHED.size > 1_000) WATCHED.delete(WATCHED.keys().next().value!); WATCHED.set(seen, w); return false; } // (I621: the one that was not looked at for longest goes)
    return true;
  }

  /** What a process that ended in the middle left in the folder: claims on a lock (changeLock), files that were never given their name. */
  private sweep() {
    let names: string[]; try { names = readdirSync(this.dir); } catch { return; }
    for (const x of names) {
      const f = path.join(this.dir, x);
      try {
        if (x.endsWith('.brk')) { const who = readOrNull(f); if (who !== null && this.stale(who, OP_LOCK_STALE_MS, false)) changeLock(f, who, this.goneIn(OP_LOCK_STALE_MS, false), () => this.token(), undefined, f.replace(/\.[\w-]+\.brk$/, '')); }
        else if (/\.[0-9a-f-]{36}\.(tmp|stale)$/.test(x) && Date.now() - statSync(f).mtimeMs > 3_600_000) rmSync(f, { force: true });
      } catch { /* somebody else has taken it away, or it stays */ }
    }
  }
}
