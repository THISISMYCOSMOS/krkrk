// call-guard/start/node: a file under `dir` is damaged: cut short, changed, empty or gone (a bad disk, half a copy of a folder, a cleaner). INVARIANTS I305.
// Every value is in two places, the official store (level) and the second copies (copies), and either of them alone is enough to go on. So the one that is broken is put beside,
// under a name of its own, and is filled again from the other: nothing is removed, and data that is there is not left behind for a new start. Only where neither can be read
// is the start refused (setAside()). LevelDB itself says that a file is broken or missing only when it is asked for a value in it, a join or a press later: so the folder is read through
// once at the start (6 MB: 7 ms).
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Level } from 'level';
import { StorageEncryption } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { causesOf } from '../src/core/errors.ts';
import { notNow } from './files.ts';

/** LevelDB on a file of its own that is not whole. A folder that is in use, not ours to read, or on a disk that is full or fails: not this. */
const broken = (e: unknown): boolean => causesOf(e).some((x) => { const { code, message } = x as { code?: string; message?: string }; return code === 'LEVEL_CORRUPTION' || (code === 'LEVEL_IO_ERROR' && /(\.ldb|MANIFEST-\d+): (Invalid argument|No such file or directory)/.test(message ?? '')); });
/** [] only where there is no such folder. One that cannot be read now is not an empty one (I332): thrown, and the start says so. */
const list = (dir: string): string[] => { try { return readdirSync(dir); } catch (e: any) { if (e?.code === 'ENOENT' || e?.code === 'ENOTDIR') return []; throw e; } };

export interface LevelFound { broken?: unknown; /** Its own check of the key (midnight-js) says that this is its password. */ opens(password: string): Promise<boolean> }
/** Reads the folder of the official store through. Under the lock everybody opens it with (levelIn). untouched: a copy of it is read, since Level writes to what it opens. */
export async function readLevel(folder: string, untouched = false): Promise<LevelFound> {
  const marks: string[] = [], opens = async (password: string) => {
    for (const x of marks) try { const { salt, keyCheck } = JSON.parse(x); if (await (await StorageEncryption.create(password, { existingSalt: Buffer.from(salt, 'hex') })).decrypt(keyCheck) === 'midnight-private-state-key-check') return true; } catch { /* not this one */ }
    return false;
  };
  const files = list(folder); if (!files.length) return { opens };
  if (!files.includes('CURRENT')) return files.some((f) => /\.ldb$|^MANIFEST-/.test(f)) ? { broken: new Error(`${folder}: CURRENT is gone`), opens } : { opens }; // (Level would begin a new store there, and remove what it does not know)
  const at = untouched ? `${folder}.look-${globalThis.crypto.randomUUID()}` : folder, level = new Level<string, string>(at, { createIfMissing: false });
  try { if (untouched) cpSync(folder, at, { recursive: true }); await level.open(); for await (const [k, v] of level.iterator()) if (k.endsWith('__midnight_encryption_metadata__')) marks.push(v); return { opens }; }
  catch (e) { return { ...(broken(e) ? { broken: e } : {}), opens }; }
  finally { await level.close().catch(() => {}); if (untouched) rmSync(at, { recursive: true, force: true }); }
}
/**
 * I390: the names of the rows of a store the app had before call-guard/start: LevelDB, or a folder of a journal. null: it cannot be read. Nothing is opened, locked or made where it lies (the old program may be
 * at work on it): a copy in the system's folder for temporary files is read, and removed. A copy during which a file changed is made again. Thrown: it cannot be read just now (I702).
 */
export async function oldRows(folder: string): Promise<string[] | null> {
  let top: string | undefined, no: unknown;
  try {
    const files = readdirSync(folder); if (!files.includes('CURRENT')) return files.filter((x) => x !== 'salt' && x !== '.DS_Store').map((x) => x.replace(/\.entry$/, ''));
    const now = () => readdirSync(folder).filter((x) => x !== 'LOCK').sort().map((x) => { const s = statSync(path.join(folder, x)); return `${x} ${s.size} ${s.mtimeMs}`; }).join('\n'); top = mkdtempSync(path.join(tmpdir(), 'call-guard-look-'));
    for (let i = 0; i < 3; i++) {
      const at = path.join(top, String(i)), was = now(); try { cpSync(folder, at, { recursive: true, filter: (x) => path.basename(x) !== 'LOCK' }); } catch (e) { no = e; continue; } if (now() !== was) continue;
      const level = new Level<string, string>(at, { createIfMissing: false }), out: string[] = []; try { await level.open(); for await (const k of level.keys()) out.push(k); return out; } finally { await level.close().catch(() => {}); }
    }
    if (notNow(no)) throw no; return null;
  } catch (e) { if (notNow(e)) throw e; return null; } finally { if (top) try { rmSync(top, { recursive: true, force: true }); } catch { /* the system clears it */ } }
}
/** A LevelDB or a journal of at most 64 MB. Thrown: as oldRows. */
export const small = (folder: string): boolean => { try { const of = readdirSync(folder); return (of.includes('CURRENT') || of.includes('salt')) && of.reduce((n, x) => n + statSync(path.join(folder, x)).size, 0) <= 64 << 20; } catch (e) { if (notNow(e)) throw e; return false; } };
export const levelLock = (folder: string): string => `call-guard-level:${path.resolve(folder)}`; // (as levelIn)
export const hasCopies = (dir: string): boolean => list(dir).some((f) => f.endsWith('.copy'));
/** Beside, whole, under a name of its own. */
export function putBeside(dir: string): string { const to = `${dir}.damaged-${new Date().toISOString().replace(/[:.]/g, '-')}`; renameSync(dir, to); return to; }
/** The salt of a folder of requests with none in it: nothing is locked with it, so a damaged one is drawn anew. With a request in it that request is said to be unreadable. */
export function freshSalt(dir: string): void {
  const f = path.join(dir, 'salt'); if (existsSync(f) && !list(dir).some((x) => x.endsWith('.entry')) && !/^[0-9a-f]{64}$/.test(readFileSync(f, 'utf8').trim())) rmSync(f, { force: true });
}
