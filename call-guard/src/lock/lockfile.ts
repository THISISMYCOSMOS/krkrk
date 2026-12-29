// A lock that is a file (I6, I18, I220): made with link(), so it is there at once with its whole content or not at all, and
// changed or taken away only by whoever holds the claim on that very content.
//
// Why a claim. "Read it, see that its owner is gone, take it away" is two steps. Between them another process can have broken the
// lock and taken it anew, and the one that comes late takes away a lock that is held. Renaming it away and looking afterwards does
// not help: while it is away a third one takes the free name, and two hold it (NOT-DONE F13, seen with 4 processes). Here nobody
// touches a lock file with content S without first making `<lock>.<name of S>.brk` with link(), which only one can. A content never
// comes back (each carries a random name), so what is still there when the claim is held stays until its holder is done. A claim is a
// lock file itself: when the process that holds it dies in between, the claim is broken in the same way.
import { closeSync, fsyncSync, linkSync, openSync, readFileSync, renameSync, rmSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';

/** I332: all of it, or an error: writeSync() may write less than it was given (a disk that is nearly full) and says so only by its number. */
export function writeAll(fd: number, text: string): void {
  const b = Buffer.from(text, 'utf8');
  for (let i = 0; i < b.length;) { const n = writeSync(fd, b, i); if (!(n > 0)) throw Object.assign(new Error('ENOSPC: nothing more could be written'), { code: 'ENOSPC', syscall: 'write' }); i += n; }
}
const quiet = (f: string) => { try { rmSync(f, { force: true }); } catch { /* a leftover under a name of its own; nothing reads it */ } };
/** I332: `text`, whole, in a new file beside `f` under a name of its own. The one way a file is written here that somebody reads: it gets its name after this. */
export function beside(f: string, text: string, sync = true, mode = 0o666): string {
  const tmp = `${f}.${globalThis.crypto.randomUUID()}.tmp`; let fd: number; try { fd = openSync(tmp, 'wx', mode); } catch (err) { quiet(tmp); throw err; } // (I416: it may have been made all the same, and the name is nobody else's)
  try { try { writeAll(fd, text); if (sync) fsyncSync(fd); } finally { closeSync(fd); } } catch (err) { quiet(tmp); throw err; }
  return tmp;
}
/** I332: `f` holds `text` from now on, or what it held before. */
export function replaceFile(f: string, text: string, sync = true, mode?: number): void { const tmp = beside(f, text, sync, mode); try { renameSync(tmp, f); } catch (err) { quiet(tmp); throw err; } }

export const readOrNull = (f: string) => { try { return readFileSync(f, 'utf8'); } catch (err: any) { if (err?.code === 'ENOENT') return null; throw err; } };

/** Write data to a unique tmp file next to `final` (fsynced if sync), then link it to `final`. false: `final` exists. */
export function linkNew(final: string, data: string, sync: boolean): boolean {
  const tmp = beside(final, data, sync);
  try { linkSync(tmp, final); return true; }
  catch (err: any) {
    if (err?.code === 'EEXIST') return false;
    try { if (data !== '' && readFileSync(final, 'utf8') === data) return true; } catch { /* not there, or not known */ } // I338: it was made all the same (a network disk whose answer was lost): one of ours that nobody knows of would be a lock for ever
    throw err;
  }
  finally { quiet(tmp); } // (not thrown: the link is there, and whoever asked for it has to know that)
}

/** The name of a lock's content: the random one it carries, or a hash of what somebody else wrote there. */
function nameOf(content: string): string {
  try { const { n } = JSON.parse(content); if (typeof n === 'string' && /^[\w-]{8,64}$/.test(n)) return n; } catch { /* not ours */ }
  return createHash('sha256').update(content).digest('hex').slice(0, 32);
}

const unlinked = (f: string) => rmSync(f, { force: true });

/**
 * Do `change` to lock file `f` (default: take it away) if it still holds exactly `seen`. false: it does not, or somebody else is
 * doing it right now: look again. `gone`: is the owner in this content gone? `token`: a new content that names this process.
 */
export function changeLock(f: string, seen: string, gone: (content: string) => boolean, token: () => string, change: () => void = () => unlinked(f), base = f): boolean {
  const claim = `${base}.${nameOf(seen)}.brk`, mine = token();
  if (!linkNew(claim, mine, false)) {
    const who = readOrNull(claim);
    if (who !== null && gone(who)) changeLock(claim, who, gone, token, undefined, base); // it died in between
    return false;
  }
  try { if (readOrNull(f) !== seen) return false; change(); return true; }
  finally { if (readOrNull(claim) === mine) unlinked(claim); } // (not ours: only after this process was taken for dead, by age, from another machine)
}
