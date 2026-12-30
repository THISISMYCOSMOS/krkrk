// Node liveness: an entry's owner is a thread of a process (pid, host, a random id per run). The exclusive journal file is the lock.
//
// A pid alone does not name an owner (I221). A process that ended gives its pid to another one (in a container the next start has pid 1
// again), and worker threads share one. So an owner also carries when its process started and which thread it is: another start under
// this pid is a process that is gone, the same start is another thread of this very process, which may well be at work.
import { closeSync, fstatSync, openSync, readFileSync, readlinkSync, unlinkSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import path from 'node:path';
import { threadId } from 'node:worker_threads';
import { type Liveness, type Owner, BUSY } from '../core/types.ts';

const HOST = hostname();
const RUN = globalThis.crypto.randomUUID(); // tells a restarted process (same pid, e.g. pid 1 in a container) from the old one
// Keys this process is calling or settling right now (I18). Process-global through Symbol.for, so two copies of the package
// in one process (duplicated node_modules, ESM + bundled copy) share one registry instead of each locking only itself.
const HELD: Set<string> = ((globalThis as any)[Symbol.for('call-guard.held')] ??= new Set<string>());

/** Linux: when a process or thread started, in clock ticks since the machine did ("<ticks>"); undefined: there is none, or no /proc. */
const startOf = (stat: string): string | undefined => { try { const s = readFileSync(stat, 'utf8'); return s.slice(s.lastIndexOf(')') + 2).split(' ')[19]; } catch { return undefined; } };
const LINUX = process.platform === 'linux' && startOf('/proc/self/stat') !== undefined;
/** This process's start: `t<ticks>`, or `m<ms>` of the monotonic clock (the same in all its threads; another process: another one). */
const START = LINUX ? `t${startOf('/proc/self/stat')}` : `m${Math.round(Number(process.hrtime.bigint() / 1_000_000n) - process.uptime() * 1000)}`;
/**
 * I428: where the system does not say when a thread ended (macOS, Windows), a worker keeps a file of its own open for as long as it runs: Node closes what a worker has open when the worker ends, however
 * it ends, and the numbers of open files are those of the whole process, so every other thread of it can look. `<fd>.<device>.<inode>.<made>`; '': it could not be made, or it is the main thread.
 */
const fileAt = (fd: number): string => { const s = fstatSync(fd, { bigint: true }); return `${fd}.${s.dev}.${s.ino}.${s.birthtimeNs}`; };
const openFile = (): string => {
  if (threadId === 0) return '';
  const f = path.join(tmpdir(), `call-guard-worker-${globalThis.crypto.randomUUID()}`); let fd: number | undefined;
  try { fd = openSync(f, 'wx', 0o600); try { unlinkSync(f); } catch { /* an empty file stays in the system's folder for temporary files */ } return `.${fileAt(fd)}`; }
  catch { if (fd !== undefined) try { closeSync(fd); } catch { /* it has none then */ } return ''; }
};
/** This thread: `<tid>.<ticks>` of the system's, or `w<threadId>` (0: the main one) and, of a worker, its open file. */
const THREAD = ((): string => {
  try { if (LINUX) { const tid = path.basename(readlinkSync('/proc/thread-self')), ticks = startOf(`/proc/self/task/${tid}/stat`); if (ticks) return `${tid}.${ticks}`; } } catch { /* no such link */ }
  return `w${threadId}${openFile()}`;
})();
/** Two threads of one process read the clocks at different moments, so theirs can differ by a little (I428). */
export const sameStart = (a: string, b: string): boolean => a === b || (a[0] === 'm' && b[0] === 'm' && Math.abs(Number(a.slice(1)) - Number(b.slice(1))) < 50);

/** I544: which pid numbers these are: a container has its own, and two containers can have one host name (`--network host`, or `hostname:` set alike). undefined: no /proc, or not to be read. */
const SPACE = ((): string | undefined => { try { return LINUX ? readlinkSync('/proc/self/ns/pid') : undefined; } catch { return undefined; } })();

/** Its pid is one of the numbers here. I580: a record that names no space ('' too: filelocks.ts writes that where there is none, macOS and Windows) is of a system without them, or of a version before I544: as this process's. */
export const sameSpace = (o: { space?: string }): boolean => !o.space || o.space === SPACE;

/** Who this is: the pid, the machine, a random id of this load of the package; `start` and `thread`: see above. */
export const thisOwner = (): Owner => ({ pid: process.pid, host: HOST, run: RUN, start: START, thread: THREAD, ...(SPACE === undefined ? {} : { space: SPACE }) });

/** A worker thread that ended while its process goes on (its process is known to be there). */
const fileGone = (its: string): boolean => { try { return fileAt(Number(its.split('.')[0])) !== its; } catch (e: any) { return e?.code === 'EBADF'; } };
const threadGone = (o: Partial<Owner>): boolean => { const own = /^w\d+\.(\d+\.\d+\.\d+\.\d+)$/.exec(String(o.thread ?? '')); if (own) return o.pid === process.pid && fileGone(own[1]); const [tid, ticks] = String(o.thread ?? '').split('.'); return LINUX && !!ticks && startOf(`/proc/${o.pid}/task/${tid}/stat`) !== ticks; };

/** 'gone': provably. 'alive': seen. 'unknown': another machine, other pid numbers (I544: a container beside this one, or this one before it was started again: nobody here can tell which), or a worker thread that nothing says has ended (not Linux). */
export function ownerState(o: Partial<Owner> | null | undefined): 'alive' | 'gone' | 'unknown' {
  if (!o || typeof o !== 'object') return 'unknown'; // I594: it does not say: another version's, or made by hand
  if (o.host !== HOST) return 'unknown'; // can't see that machine
  if (!sameSpace(o)) return 'unknown'; // its pid is no pid here
  if (o.pid === process.pid) {
    if (o.run === RUN) return 'alive';
    if (typeof o.start !== 'string' || !sameStart(o.start, START)) return 'gone'; // the process that had this pid before this one
    if (o.thread === THREAD || o.thread === 'w0') return 'alive'; // another copy of this package here, or the main thread
    return threadGone(o) ? 'gone' : LINUX && typeof o.thread === 'string' && !o.thread.startsWith('w') ? 'alive' : 'unknown';
  }
  try { process.kill(o.pid as number, 0); } catch (e: any) { if (e?.code !== 'EPERM') return 'gone'; }
  if (LINUX && typeof o.start === 'string' && o.start[0] === 't') { // its pid may be another process's by now
    const now = startOf(`/proc/${o.pid}/stat`); if (now !== undefined && (`t${now}` !== o.start || threadGone(o))) return 'gone';
  }
  return 'alive';
}

/** ownerState() 'alive' is this very process and thread, not another one that has its pid by now: only Linux says when they started (I263). */
export const surelyAlive = (o: Partial<Owner>): boolean => LINUX && typeof o.start === 'string' && o.start[0] === 't' && ownerState(o) === 'alive';

/**
 * I593: has what `seen` stands for (a text that is another one after each write) not been written for `ms`? By the clock of the machine, `at` being the time it carries; and by how long this process has
 * seen it unchanged, on the clock that nobody sets: a time from before the clock was set back lies ahead, one that is no time says nothing, and both would hold for hours or for good.
 */
const SEEN = new Map<string, number>();
export function unwritten(seen: string, at: number, ms: number, now = Date.now(), mono = performance.now()): boolean {
  if (now - at > ms) return true;
  const first = SEEN.get(seen); if (first !== undefined) { SEEN.delete(seen); SEEN.set(seen, first); return mono - first > ms; }
  if (SEEN.size > 5_000) SEEN.delete(SEEN.keys().next().value!); SEEN.set(seen, mono); return false; // (I621: the one that was not asked about for longest goes)
}

/** Is the call that owns a pre-submit entry still running? */
export function ownerAlive(o: Owner, updatedAt: string, maxBuildMs: number, now = Date.now(), mono = performance.now()): boolean {
  if (unwritten(`${o?.run} ${updatedAt}`, Date.parse(updatedAt), maxBuildMs, now, mono)) return false;
  return ownerState(o) !== 'gone'; // can't see: wait for maxBuildMs
}

export function nodeLiveness(maxBuildMs = 30 * 60_000): Liveness {
  return {
    me: thisOwner,
    alive: (o, updatedAt) => ownerAlive(o, updatedAt, maxBuildMs),
    withLock: async (key, fn) => { // in-process: one settle/call per private state at a time (I18); across processes the O_EXCL file
      if (HELD.has(key)) return BUSY;
      HELD.add(key);
      try { return await fn(); } finally { HELD.delete(key); }
    },
  };
}
