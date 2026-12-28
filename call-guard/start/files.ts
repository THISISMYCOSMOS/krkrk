// call-guard/start/node: what a browser keeps in IndexedDB, as files (INVARIANTS I223, I224): the second place of every stored value, the
// official Level store in a folder, and a folder for the backups. Whatever is said to be written is on the disk by then: a file is
// written beside its name, fsynced, given its name, and the folder is fsynced.
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeSync } from 'node:fs';
import path from 'node:path';
import { Level } from 'level';
import { decode, deriveKey, deriveTagKey, encode, newSalt, seal, tagWith, unseal } from '../src/seal.ts';
import { syncDir } from '../src/journal/file.ts';
import { linkNew, readOrNull } from '../src/lock/lockfile.ts';
import type { CopyStore, LockManagerLike, StateCopy } from '../vault/index.ts';
import type { Aside, AsideStore } from './aside.ts';
import { folderStore as inFolder } from './autofile.ts';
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
      const { seals, name, f } = await at(key), was = kept === undefined ? (await read(key).catch((e) => { if (typeof e?.code === 'string') throw e; /* the disk: tried again later (copy-failed), with what is kept still there (I84) */ return null; }))?.kept : kept ?? undefined;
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

/**
 * A backupStore that is a folder (I224, I290): another disk, a mounted share, a folder something else copies away. The same as the folder a person picks in a browser
 * (autofile.ts): each device has one file there, written beside its name and then given it, and nobody else's is ever written over or taken away.
 */
export const folderStore = (dir: string): BackupStore => inFolder({
  names: async () => readdirSync(dir, { withFileTypes: true }).filter((f) => !f.isDirectory()).map((f) => f.name),
  read: async (name) => readOrNull(path.join(dir, name)),
  async write(name, text) { const f = path.join(dir, name), tmp = beside(f, text); try { renameSync(tmp, f); } catch (e) { drop(tmp); throw e; } syncDir(dir); },
  async remove(name) { rmSync(path.join(dir, name), { force: true }); syncDir(dir); },
});
