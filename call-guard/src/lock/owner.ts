// Node liveness: an entry's owner is a thread of a process (pid, host, a random id per run). The exclusive journal file is the lock.
//
// A pid alone does not name an owner (I221). A process that ended gives its pid to another one (in a container the next start has pid 1
// again), and worker threads share one. So an owner also carries when its process started and which thread it is: another start under
// this pid is a process that is gone, the same start is another thread of this very process, which may well be at work.
import { readFileSync, readlinkSync } from 'node:fs';
import { hostname } from 'node:os';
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
/** This thread: `<tid>.<ticks>` of the system's, or `w<threadId>` (0: the main one). */
const THREAD = ((): string => {
  try { if (LINUX) { const tid = path.basename(readlinkSync('/proc/thread-self')), ticks = startOf(`/proc/self/task/${tid}/stat`); if (ticks) return `${tid}.${ticks}`; } } catch { /* no such link */ }
  return `w${threadId}`;
})();
const sameStart = (a: string, b: string) => a === b || (a[0] === 'm' && b[0] === 'm' && Math.abs(Number(a.slice(1)) - Number(b.slice(1))) < 50);

/** Who this is: the pid, the machine, a random id of this load of the package; `start` and `thread`: see above. */
export const thisOwner = (): Owner => ({ pid: process.pid, host: HOST, run: RUN, start: START, thread: THREAD });

/** A worker thread that ended while its process goes on (its process is known to be there). */
const threadGone = (o: Partial<Owner>): boolean => { const [tid, ticks] = String(o.thread ?? '').split('.'); return LINUX && !!ticks && startOf(`/proc/${o.pid}/task/${tid}/stat`) !== ticks; };

/** 'gone': provably. 'alive': seen. 'unknown': another machine, or a worker thread where the system does not say (not Linux). */
export function ownerState(o: Partial<Owner>): 'alive' | 'gone' | 'unknown' {
  if (o.host !== HOST) return 'unknown'; // can't see that machine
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

/** Is the call that owns a pre-submit entry still running? */
export function ownerAlive(o: Owner, updatedAt: string, maxBuildMs: number, now = Date.now()): boolean {
  if (now - new Date(updatedAt).getTime() > maxBuildMs) return false;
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
