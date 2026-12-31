// call-guard/start/node: what a browser keeps in IndexedDB, as files (INVARIANTS I223, I224): the second place of every stored value, the
// official Level store in a folder, and a folder for the backups. Whatever is said to be written is on the disk by then: a file is
// written beside its name, fsynced, given its name, and the folder is fsynced.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Level } from 'level';
import { deriveKeys, unsealAny } from '../src/core/seal.ts';
import { decode, deriveTagKey, encode, seal, tagWith } from '../src/seal.ts';
import { makeDir, makeSalt, saltIn, syncDir } from '../src/journal/file.ts';
import { linkNew, readOrNull, replaceFile } from '../src/lock/lockfile.ts';
import type { CopyStore, LockManagerLike, StateCopy } from '../vault/index.ts';
import type { Aside, AsideStore } from './aside.ts';
import { folderStore as inFolder } from './autofile.ts';
import { whole } from './copies.ts';
import type { BackupStore } from './place.ts';

/** `f` holds `text`, on the disk. */
const put = (f: string, text: string) => { replaceFile(f, text, true, 0o600); syncDir(path.dirname(f)); };

/** I573: a whole box that does not open is of another password; one that is cut short, or of a version not known here, says nothing about passwords. */
const otherKey = (e: unknown) => (e as Error | null)?.name === 'OperationError', notOurs = (e: unknown) => (otherKey(e) ? new WrongPasswordError(e) : e), noBox = (raw: string) => { try { return typeof JSON.parse(raw) !== 'object'; } catch { return true; } };
export class WrongPasswordError extends Error { constructor(cause: unknown) { super('call-guard/start: this folder was locked with another password', { cause }); this.name = 'WrongPasswordError'; } }
/** I591: says nothing about the password. */
export class CopiesSaltError extends Error { constructor(dir: string) { super(`call-guard/start: the second copies in ${dir} cannot be read: the file "salt" there is gone or damaged (the password may be right). Put it back from a copy of the folder, or move the whole folder away: the copies are then made anew from the store`); this.name = 'CopiesSaltError'; } }
/** vault CopyStore in a folder: one sealed file per key, with the value and the one the app replaced last (kept) together, so both change at once. */
export function fileCopies(dir: string, password: string): CopyStore & { ready(): Promise<unknown> } {
  let opened: Promise<{ seals: CryptoKey[]; tag: CryptoKey }> | undefined, checked = false; const c = path.join(dir, 'check');
  const open = () => (opened ??= (async () => {
    makeDir(dir, 0o700); const f = path.join(dir, 'salt');
    if (saltIn(f) === null) { // I591: with something kept no new one is drawn (nothing would open, and the right password be called another one). Looked at once more after that: another process puts its salt here before its first copy
      if (readdirSync(dir).some((x) => x === 'check' || x.endsWith('.copy')) && saltIn(f) === null) throw new CopiesSaltError(dir); makeSalt(f, false); syncDir(dir);
    }
    const salt = saltIn(f)!, [seals, tag] = await Promise.all([deriveKeys(password, salt), deriveTagKey(password, salt)]);
    // the password, told at the start: else it would come out one by one, as a state, a journal and a key that cannot be read
    const was = readOrNull(c); let bad: unknown; if (was !== null) await unsealAny(seals, was).then(() => { checked = true; }, (e) => { bad = e; });
    if (!checked) { // I430: it is gone, or nothing was kept here yet. (I573: or it is damaged: then what was kept says the same, and it is written anew.) What was kept says whose password it is; where nothing was, the first thing kept does (put), and not whoever comes first
      let no: unknown, any = false; for (const x of readdirSync(dir)) if (x.endsWith('.copy')) { const raw = readOrNull(path.join(dir, x)); if (raw === null) continue; any = true; try { await unsealAny(seals, raw); } catch (e) { if (!otherKey(no)) no = e; continue; } no = bad = undefined; if (was !== null) rmSync(c, { force: true }); await mark(seals); break; }
      if (bad && !any && noBox(was!)) { rmSync(c, { force: true }); bad = undefined; } // (nothing was kept: nothing to lose)
      if (no) throw notOurs(no); if (bad) throw notOurs(bad);
    }
    return { seals, tag };
  })().catch((e) => { opened = undefined; throw e; }));
  /** Says from here on which password this folder is locked with; another one was here first: refused. */
  const mark = async (seals: CryptoKey[]): Promise<void> => {
    if (checked) return; if (linkNew(c, await seal(seals[0], 'call-guard'), true)) syncDir(dir); else await unsealAny(seals, readFileSync(c, 'utf8')).catch((e) => { throw notOurs(e); }); checked = true;
  };
  void open().catch(() => {}); // its two keys are drawn while the app starts (as idbCopies)
  type Row = { name: string; copy: StateCopy; kept?: StateCopy };
  const at = async (key: string) => { const { seals, tag } = await open(), name = await tagWith(tag, key); return { seals, name, f: path.join(dir, `${name}.copy`) }; };
  const read = async (key: string): Promise<Row | null> => {
    const { seals, name, f } = await at(key), raw = readOrNull(f); if (raw === null) return null;
    return whole(name, async () => decode<Row>(await unsealAny(seals, raw)));
  };
  return {
    ready: open,
    get: async (key) => (await read(key))?.copy ?? null,
    kept: async (key) => (await read(key))?.kept ?? null,
    async put(key, copy, kept) { // (one at a time per key: under the vault's lock of that key)
      const { seals, name, f } = await at(key), was = kept === undefined ? (await read(key).catch((e) => { if (e?.name !== 'CopyDamagedError') throw e; /* the disk: tried again later (copy-failed), with what is kept still there (I84) */ return null; }))?.kept : kept ?? undefined;
      await mark(seals); put(f, await seal(seals[0], encode({ name, copy, ...(was ? { kept: was } : {}) })));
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
  async set(r) { put(f, JSON.stringify(r)); },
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

/**
 * A backupStore that is a folder (I224, I290): another disk, a mounted share, a folder something else copies away. The same as the folder a person picks in a browser
 * (autofile.ts): each device has one file there, written beside its name and then given it, and nobody else's is ever written over or taken away.
 */
export const folderStore = (dir: string, /** I556: throws while the folder is not there to be used. */ ready: () => unknown = () => {}, wrote?: Wrote): BackupStore => inFolder({
  names: async () => { await ready(); return readdirSync(dir, { withFileTypes: true }).filter((f) => !f.isDirectory()).map((f) => f.name); },
  read: async (name) => { await ready(); return readOrNull(path.join(dir, name)); },
  async write(name, text) { await ready(); put(path.join(dir, name), text); wrote?.add(dir, name); },
  async remove(name) { await ready(); const f = path.join(dir, name); wrote?.drop(dir, name); /* I857: first, or a cut between the two leaves the word of a file that this device took away itself */ try { rmSync(f, { force: true }); syncDir(dir); } catch (e) { if (existsSync(f)) wrote?.add(dir, name); throw e; } },
});
/** Is there a backup in this folder, of whatever device? 'none': there is no such folder. The empty place of a share that is not mounted has none in it. */
export const backupsIn = (dir: string): 'none' | 'empty' | 'some' => { try { return readdirSync(dir).some((x) => x.endsWith('.cgbackup') && !x.startsWith('.')) ? 'some' : 'empty'; } catch (e: any) { if (e?.code !== 'ENOENT') throw e; return 'none'; } };

/** I584: which files this device has put into which backup folder: an empty file `<folder>.<file>` (hashes) in `at` for each. So a folder that has nothing in it can be told from one that never had. */
export interface Wrote { /** 'here': into this one; 'elsewhere': only into others; 'never'. */ into(dir: string): 'here' | 'elsewhere' | 'never'; add(dir: string, name: string): void; drop(dir: string, name: string): void }
/** I857: a whole one. What a cut left of one that was being written (`.tmp`) says nothing. */
const NOTE = /^[0-9a-f]{32}\.[0-9a-f]{32}$/;
export function wroteIn(at: string): Wrote {
  const h = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 32), f = (dir: string, name: string) => path.join(at, `${h(dir)}.${h(name)}`);
  return {
    into(dir) { let all: string[]; try { all = readdirSync(at).filter((x) => NOTE.test(x)); } catch (e: any) { if (e?.code !== 'ENOENT') throw e; return 'never'; } return all.some((x) => x.startsWith(`${h(dir)}.`)) ? 'here' : all.length ? 'elsewhere' : 'never'; },
    add(dir, name) { const x = f(dir, name); if (!existsSync(x)) { mkdirSync(at, { recursive: true, mode: 0o700 }); syncDir(path.dirname(at)); put(x, ''); } if (name) rmSync(f(dir, ''), { force: true }); }, // ('': one was there, under a name nobody noted)
    drop(dir, name) { let had = false; for (const x of [name, '']) if (existsSync(f(dir, x))) { rmSync(f(dir, x), { force: true }); had = true; } if (had) syncDir(at); },
  };
}

/**
 * I722: a program that ends right after an answer has no time for what start/soon.ts writes a moment later, and nothing but this can be done while a process ends. held: the press was not sent
 * because the same request had landed: whoever ends after that has heard it, however it ends. What a request gave that went counts only where the program ends in good order (code 0): one that
 * fails right after it may not have used the answer, and its next run is stopped once, as before. A process that is killed writes nothing.
 */
export function toldAtEnd(at: string) {
  const open = new Set<{ ids: readonly string[]; held: boolean }>();
  return {
    before(): string[] { const all: string[] = []; try { for (const x of readdirSync(at)) try { const l: unknown = JSON.parse(readFileSync(path.join(at, x), 'utf8')); if (Array.isArray(l)) all.push(...l.filter((id) => typeof id === 'string')); } catch { /* cut short: told once more */ } } catch { /* nobody ended so */ } return all; },
    /** Once the journals have none of them any more. */
    clear(left: ReadonlySet<string>) { try { for (const x of readdirSync(at)) { const f = path.join(at, x); let l: unknown; try { l = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; /* (one that is being written) */ } if (!Array.isArray(l) || !l.some((id) => left.has(id))) rmSync(f, { force: true }); } } catch { /* next time */ } },
    owes(ids: readonly string[], held: boolean) { const x = { ids, held }; open.add(x); ends.add(leave); return () => { open.delete(x); if (!open.size) ends.delete(leave); }; },
  };
  function leave(code: number) { const ids = [...open].filter((x) => x.held || code === 0).flatMap((x) => x.ids); if (!ids.length) return; try { mkdirSync(at, { recursive: true, mode: 0o700 }); writeFileSync(path.join(at, `${globalThis.crypto.randomUUID()}.json`), JSON.stringify(ids), { flag: 'wx', mode: 0o600 }); } catch { /* told once more */ } }
}
const ends = new Set<(code: number) => void>(); process.on('exit', (code) => { for (const f of ends) f(code ?? 0); });

/** I702: the system could not read just now. It says nothing about what is there, and the next look can have it. */
export const notNow = (e: unknown): boolean => ['EIO', 'ESTALE', 'EMFILE', 'ENFILE', 'EAGAIN', 'EBUSY', 'EINTR', 'ENOMEM', 'ETIMEDOUT'].includes((e as { code?: string } | null)?.code ?? '');
/** I390: whether a store the app had before call-guard/start holds anything, by its files alone: nothing is opened (another process may have it open), nothing is made. What cannot be read counts as data; what cannot be read just now is thrown (I702). */
export function holdsData(at: string): boolean {
  let of; try { of = readdirSync(at, { withFileTypes: true }); } catch (e: any) { if (notNow(e)) throw e; return e?.code !== 'ENOENT'; } // (ENOTDIR: a file of that name)
  const level = of.some((x) => x.name === 'CURRENT'), says = (x: string) => (level ? /\.(ldb|sst|log)$/.test(x) : !['salt', '.DS_Store'].includes(x)); // (LevelDB makes its log empty, and a table only of what was in one)
  return of.some((x) => { if (!says(x.name)) return false; try { return x.isDirectory() || statSync(path.join(at, x.name)).size > 0; } catch { return true; } });
}
