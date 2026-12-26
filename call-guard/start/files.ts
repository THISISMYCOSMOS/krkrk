// call-guard/start/node: what a browser keeps in IndexedDB, as files (INVARIANTS I223, I224): the second place of every stored value, the
// official Level store in a folder, and a folder for the backups. Whatever is said to be written is on the disk by then: a file is
// written beside its name, fsynced, given its name, and the folder is fsynced.
import { createHash } from 'node:crypto';
import { closeSync, fsyncSync, linkSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeSync } from 'node:fs';
import path from 'node:path';
import { Level } from 'level';
import { decode, deriveKey, deriveTagKey, encode, newSalt, seal, tagWith, unseal } from '../src/seal.ts';
import { syncDir } from '../src/journal/file.ts';
import { linkNew, readOrNull } from '../src/lock/lockfile.ts';
import type { CopyStore, LockManagerLike, StateCopy } from '../vault/index.ts';
import type { Aside, AsideStore } from './aside.ts';
import type { BackupStore } from './place.ts';

const any = () => globalThis.crypto.randomUUID();
const drop = (f: string) => { try { rmSync(f, { force: true }); } catch { /* a leftover; nothing reads it */ } };
/** `text` in a new file beside `f`, on the disk. */
function beside(f: string, text: string): string {
  const tmp = `${f}.${any()}.tmp`, fd = openSync(tmp, 'wx', 0o600);
  try { writeAll(fd, text); fsyncSync(fd); } catch (e) { drop(tmp); throw e; } finally { closeSync(fd); }
  return tmp;
}
/** (writeSync may write less than it was given.) */
const writeAll = (fd: number, text: string) => { const b = Buffer.from(text, 'utf8'); for (let i = 0; i < b.length;) i += writeSync(fd, b, i); };

export class WrongPasswordError extends Error { constructor(cause: unknown) { super('call-guard/start: this folder was locked with another password', { cause }); this.name = 'WrongPasswordError'; } }
/** vault CopyStore in a folder: one sealed file per key, with the value and the one the app replaced last (kept) together, so both change at once. */
export function fileCopies(dir: string, password: string): CopyStore & { ready(): Promise<unknown> } {
  let opened: Promise<{ seals: CryptoKey; tag: CryptoKey }> | undefined;
  const open = () => (opened ??= (async () => {
    mkdirSync(dir, { recursive: true, mode: 0o700 }); const f = path.join(dir, 'salt');
    if (readOrNull(f) === null) { linkNew(f, newSalt(), true); syncDir(dir); }
    const salt = readFileSync(f, 'utf8').trim(), [seals, tag] = await Promise.all([deriveKey(password, salt), deriveTagKey(password, salt)]);
    // the password, told at the start: else it would come out one by one, as a state, a journal and a key that cannot be read
    const c = path.join(dir, 'check'), was = readOrNull(c); if (was === null) { linkNew(c, await seal(seals, 'call-guard'), true); syncDir(dir); } else await unseal(seals, was).catch((e) => { throw new WrongPasswordError(e); });
    return { seals, tag };
  })().catch((e) => { opened = undefined; throw e; }));
  void open().catch(() => {}); // its two keys are drawn while the app starts (as idbCopies)
  type Row = { name: string; copy: StateCopy; kept?: StateCopy };
  const at = async (key: string) => { const { seals, tag } = await open(), name = await tagWith(tag, key); return { seals, name, f: path.join(dir, `${name}.copy`) }; };
  const read = async (key: string): Promise<Row | null> => {
    const { seals, name, f } = await at(key), raw = readOrNull(f); if (raw === null) return null;
    const row = decode<Row>(await unseal(seals, raw)); if (row.name !== name) throw new Error('call-guard/start: a copy is not under its own name');
    return row;
  };
  return {
    ready: open,
    get: async (key) => (await read(key))?.copy ?? null,
    kept: async (key) => (await read(key))?.kept ?? null,
    async put(key, copy, kept) { // (one at a time per key: under the vault's lock of that key)
      const { seals, name, f } = await at(key), was = kept === undefined ? (await read(key).catch(() => null))?.kept : kept ?? undefined;
      const tmp = beside(f, await seal(seals, encode({ name, copy, ...(was ? { kept: was } : {}) })));
      try { renameSync(tmp, f); } catch (e) { drop(tmp); throw e; }
      syncDir(dir);
    },
  };
}

/** Which folder of a `dir` counts (aside.ts, I245). A file that cannot be read stops the start: the wrong one of two folders must not be opened by a guess. */
export const asideFile = (f: string, how: NonNullable<AsideStore['how']>): AsideStore => ({
  how,
  async get() {
    const raw = readOrNull(f); if (raw === null) return null; let r: Aside | undefined; try { r = JSON.parse(raw); } catch { /* said below */ }
    if (r?.v !== 1 || !Number.isInteger(r.now) || typeof r.nets !== 'object' || !r.nets) throw new Error(`call-guard/start/node: ${f} cannot be read. It says which folder beside it counts: put it back, or remove it to go on with the first one`);
    return r;
  },
  async set(r) { const tmp = beside(f, JSON.stringify(r)); try { renameSync(tmp, f); } catch (e) { drop(tmp); throw e; } syncDir(path.dirname(f)); },
});

/**
 * The database of the official private state store in a folder, for everybody who shares it. That store opens it for every operation
 * and closes it again, one at a time in its own thread only; for all others Level says it is locked. Here one waits for the other
 * (which is also what keeps the system's lock in place: a second open in one process, by another thread, would let go of it on
 * POSIX). Somebody who opens the folder without these locks (an app of its own, a tool) is waited for as well, for waitMs.
 * Every write is on the disk when it returns (Level's own default is not: a power cut takes the last ones).
 */
export function levelIn(folder: string, locks: LockManagerLike, waitMs = 10_000): Level<string, any> {
  const lock = `call-guard-level:${path.resolve(folder)}`;
  return new (class extends (Level as any) {
    #free: (() => void) | undefined;
    async #turn() {
      await new Promise<void>((has, no) => { locks.request(lock, { mode: 'exclusive' }, () => new Promise<void>((free) => { this.#free = free; has(); })).catch(no); });
    }
    #done() { const f = this.#free; this.#free = undefined; f?.(); }
    async _open(options: any) {
      await this.#turn();
      for (const end = performance.now() + waitMs; ;) {
        try { return await super._open(options); }
        catch (e: any) {
          if (e?.code === 'LEVEL_LOCKED' && performance.now() < end) { await new Promise((r) => setTimeout(r, 5 + Math.random() * 15)); continue; }
          this.#done(); throw e;
        }
      }
    }
    async _close() { try { return await super._close(); } finally { this.#done(); } }
    async _put(k: any, v: any, o: any) { return super._put(k, v, { ...o, sync: true }); }
    async _del(k: any, o: any) { return super._del(k, { ...o, sync: true }); }
    async _batch(ops: any, o: any) { return super._batch(ops, { ...o, sync: true }); }
  } as any)(folder) as Level<string, any>;
}

const NO_LINKS = new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EMLINK', 'EINVAL']);
/**
 * A backupStore that is a folder (I224): another disk, a mounted share, a folder something else copies away. Each write is a file of its
 * own, `<id>.<number>.cgbackup`; the highest number is what is there. A name can be given once only, so of two that write over the
 * same one, one is told that the other was first (ifVersion), also from two machines on one share. `"deleted"`: taken away.
 */
export function folderStore(dir: string): BackupStore {
  const GONE = '"deleted"';
  type There = { n: number; text: string; version: string };
  const nameOf = (id: string, n: number) => path.join(dir, `${id}.${String(n).padStart(10, '0')}.cgbackup`);
  const numbers = (id: string) => readdirSync(dir).flatMap((f) => { const m = f.startsWith(`${id}.`) && /^\.(\d{10})\.cgbackup$/.exec(f.slice(id.length)); return m ? [Number(m[1])] : []; }).sort((a, b) => b - a);
  const whole = (text: string) => { try { JSON.parse(text); return true; } catch { return false; } };
  /** The newest one that is there in full (on a disk without hard links one can be half written). */
  const look = (id: string): { top: number; now: There | null } => {
    for (let i = 0; ; i++) { // (taken away between the listing and the reading: somebody wrote a newer one)
      const all = numbers(id); let moved = false;
      for (const n of all) {
        const text = readOrNull(nameOf(id, n)); if (text === null) { moved = true; break; }
        if (whole(text)) return { top: all[0], now: { n, text, version: `${n}-${createHash('sha256').update(text).digest('hex').slice(0, 16)}` } };
      }
      if (!moved || i > 50) return { top: all[0] ?? 0, now: null };
    }
  };
  /** Number n is this text. false: somebody was first. */
  const add = (id: string, n: number, text: string): boolean => {
    const f = nameOf(id, n), tmp = beside(f, text);
    try { linkSync(tmp, f); }
    catch (e: any) {
      if (e?.code === 'EEXIST') return false; if (!NO_LINKS.has(e?.code)) throw e;
      let fd: number; try { fd = openSync(f, 'wx', 0o600); } catch (x: any) { if (x?.code === 'EEXIST') return false; throw x; }
      try { writeAll(fd, text); fsyncSync(fd); } finally { closeSync(fd); }
    } finally { drop(tmp); }
    syncDir(dir);
    // it was read a while ago: others may have gone past this number meanwhile, and taken the older ones away
    if (numbers(id)[0] !== n) { drop(f); return false; }
    return true;
  };
  const older = (id: string, n: number) => { for (const x of numbers(id)) if (x < n) drop(nameOf(id, x)); };
  /** One write over exactly what is there. */
  const over = (id: string, text: string, ifVersion: string | null | undefined) => {
    const { top, now } = look(id), there = now && now.text !== GONE ? now.version : null;
    if (ifVersion !== undefined && ifVersion !== there) return null;
    if (!add(id, top + 1, text)) return null;
    older(id, top + 1); return `${top + 1}-${createHash('sha256').update(text).digest('hex').slice(0, 16)}`;
  };
  return {
    async get(id) { const { now } = look(id); return now && now.text !== GONE ? { text: now.text, version: now.version } : null; },
    async put(id, text, { ifVersion } = {}) { const version = over(id, text, ifVersion); return version === null ? { ok: false, conflict: true } : { ok: true, version }; },
    async delete(id, { ifVersion } = {}) {
      const { now } = look(id); if (!now || now.text === GONE) return { ok: true };
      return over(id, GONE, ifVersion ?? now.version) === null ? { ok: false, conflict: true } : { ok: true };
    },
  };
}
