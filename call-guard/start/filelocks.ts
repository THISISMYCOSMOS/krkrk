// call-guard/start/node: the locks of a browser (Web Locks) for processes and worker threads that share a folder (INVARIANTS I222).
//
// The start path decides everything two tabs could do at once under navigator.locks: one request of a private state at a time, one
// deployment, one payment, the wallet's line, the vault's keys. Node has no such thing between processes, so here it is out of files:
//  - `alive/<run>`: a Level database every thread keeps open while it lives. The system locks an open one and lets go of it when the
//    process ends, however it ends (kill -9, a power cut, a worker that was terminated). So "is it still there" is asked of the
//    system, and not guessed from a pid, a host name or a clock: two containers can have the same pid and host, and a paused machine
//    is not dead. (Level is what the official private state store is made of: where this lock does not work, that store does not either.)
//  - `q/<lock>.<place in line>.<shared|exclusive>.<run>.<any>`: who holds a lock or waits for it. In line order: a lock is held by the
//    first of its line, and by all shared ones before the first exclusive one. A place is given out under a short lock of its own
//    (`<lock>.gate`, src/lock/lockfile.ts) and is always behind everybody who is there, so whoever once has the lock keeps it until its
//    file goes: when it is done, or when its owner is gone (then anybody may take the file away: it has a name of its own).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, readlinkSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Level } from 'level';
import { ownerState, thisOwner } from '../src/lock/owner.ts';
import { changeLock, linkNew } from '../src/lock/lockfile.ts';
import type { LockManagerLike } from '../vault/index.ts';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const any = () => globalThis.crypto.randomUUID().replaceAll('-', '');
const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 32);
const gone = (f: string) => { try { rmSync(f, { force: true, recursive: true }); } catch { /* in use elsewhere: the next one does it */ } };
/** The pid namespace (a container has its own): with pid and start time it names a process of this machine. */
const SPACE = (() => { try { return readlinkSync('/proc/self/ns/pid'); } catch { return ''; } })();
/** This start of this machine: containers on one machine have the same, whatever they are called. */
const BOOT = (() => { try { return readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim(); } catch { return ''; } })();
type Mode = 'shared' | 'exclusive';
interface Ticket { file: string; lock: string; seq: number; mode: Mode; run: string }
const FIRST = 1e12, pad = (n: number) => String(n).padStart(14, '0');
const ticketOf = (file: string): Ticket | null => { const m = /^([0-9a-f]{32})\.(\d{14})\.(shared|exclusive)\.([0-9a-f]{32})\.[0-9a-f]{32}$/.exec(file); return m && { file, lock: m[1], seq: Number(m[2]), mode: m[3] as Mode, run: m[4] }; };
const before = (a: Ticket, b: Ticket) => a.seq < b.seq || (a.seq === b.seq && a.file < b.file);

/** How the threads that share a folder know of each other. Given for tests; by default the open Level database of each. */
export interface Presence {
  /** This thread's name, 32 hex. Its presence is known to the others from here on. */
  me(): Promise<string>;
  /** Has it ended, for sure? */
  isGone(run: string): Promise<boolean>;
}

/** I264: none of this holds between computers (a lock may not be seen there, a new file only later), and nobody would notice. So every thread touches its record while it lives, and who comes later and sees one of another computer move says so. */
const sayOther = (dir: string, host: string) => process.emitWarning(`call-guard: ${dir} is in use on another computer right now (${host}). Processes on several computers cannot share this folder: they do not see each other's locks for certain, so a request can be sent twice and a state can be written over. Use a folder on a disk of each computer, and only one of them at a time for one wallet account.`, { code: 'CALL_GUARD_OTHER_HOST' });
/** See the header. One per folder and thread: two copies of this package, and two calls, share it. (beatMs, me: for tests.) */
export function levelPresence(dir: string, beatMs = 5_000, me: { host?: string; boot?: string } = {}): Presence {
  const at = path.join(dir, 'alive'), owner = { ...thisOwner(), ...(me.host ? { host: me.host } : {}) }, boot = me.boot ?? BOOT, run = any();
  let up: Promise<string> | undefined, kept: Level | undefined; // (kept: an open database nobody refers to is closed)
  const over = new Set<string>(), asking = new Map<string, Promise<boolean>>();
  const card = (r: string) => path.join(at, `${r}.json`), moved = (r: string) => { try { return statSync(card(r)).mtimeMs; } catch { return 0; } }, elsewhere = (w: any) => !!w && (w.boot && boot ? w.boot !== boot : w.host !== owner.host);
  const who = (r: string) => { try { return JSON.parse(readFileSync(path.join(at, `${r}.json`), 'utf8')); } catch { return null; } };
  /** Asked of the system: a database that is open somewhere cannot be opened. */
  const free = async (r: string): Promise<boolean> => {
    const w = who(r), folder = path.join(at, r);
    // a thread of this very process: opening its database here would, on POSIX, let go of the lock this process has on it
    if (w && w.pid === owner.pid && w.start === owner.start && w.host === owner.host && w.space === SPACE) return ownerState(w) === 'gone';
    if (!existsSync(folder)) return !w || ownerState(w) !== 'alive' || w.space !== SPACE; // cleared away: by who saw it ended, or by hand
    const db = new Level(folder, { createIfMissing: false } as any);
    try { await db.open(); await db.close(); return true; }
    catch (e: any) { // damaged, or a file of it is missing (cut while it was made, a power cut): nobody has it. Held, or not known (no more files can be opened): not ended
      const code = e?.cause?.code; return code !== 'LEVEL_LOCKED' && (code !== 'LEVEL_IO_ERROR' || /: No such file or directory/.test(String(e.cause.message))); // (the message has the path in it: nothing else of it is looked at)
    }
  };
  const isGone = (r: string): Promise<boolean> => {
    if (r === run) return Promise.resolve(false); if (over.has(r)) return Promise.resolve(true);
    let p = asking.get(r);
    if (!p) asking.set(r, (p = free(r).then((yes) => { if (yes) { over.add(r); gone(path.join(at, `${r}.json`)); gone(path.join(at, r)); } return yes; }).finally(() => asking.delete(r))));
    return p;
  };
  return {
    isGone,
    me: () => (up ??= (async () => {
      mkdirSync(at, { recursive: true });
      kept = new Level(path.join(at, run)); await kept.open();
      const write = () => writeFileSync(card(run), JSON.stringify({ ...owner, space: SPACE, boot })); write();
      setInterval(() => { try { const t = new Date(); utimesSync(card(run), t, t); } catch { try { write(); } catch { /* next time */ } } }, beatMs).unref();
      const there = readdirSync(at).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, 32)).filter((r) => elsewhere(who(r))), was = there.map((r) => [r, moved(r), who(r)?.host] as const);
      if (was.length) setTimeout(() => { const live = was.find(([r, t]) => moved(r) !== t && moved(r) !== 0); if (live) sayOther(dir, String(live[2])); for (const [r, t] of was) if (moved(r) === t) void isGone(r).catch(() => {}); }, 2.5 * beatMs).unref();
      // what ended processes left (one without its .json is just being made, or was cut there)
      void (async () => { for (const x of new Set(readdirSync(at).map((f) => f.slice(0, 32)))) if (!there.includes(x) && /^[0-9a-f]{32}$/.test(x) && (who(x) || Date.now() - statSync(path.join(at, x)).mtimeMs > 3_600_000)) await isGone(x); })().catch(() => {});
      return run;
    })().catch((e) => { up = undefined; throw e; })),
  };
}

const SHARED: Map<string, LockManagerLike> = ((globalThis as any)[Symbol.for('@proof-kit/call-guard/start:fileLocks')] ??= new Map());

/** The lock manager of everybody who shares `dir` on this machine. */
export function fileLocks(dir: string): LockManagerLike {
  mkdirSync(path.join(dir, 'q'), { recursive: true });
  const real = realpathSync(dir); let made = SHARED.get(real);
  if (!made) SHARED.set(real, (made = locksIn(real, levelPresence(real))));
  return made;
}

/** The rules without the sharing (tests give their own presence). */
export function locksIn(dir: string, presence: Presence): LockManagerLike {
  const q = path.join(dir, 'q'); mkdirSync(q, { recursive: true });
  // who waits looks again and again; somebody of this very thread who lets go says so at once
  const wakes = new Set<() => void>(), nap = (ms: number) => new Promise<void>((r) => { const up = () => { clearTimeout(t); wakes.delete(up); r(); }; const t = setTimeout(up, ms); wakes.add(up); }), leave = (file: string) => { gone(path.join(q, file)); for (const up of [...wakes]) up(); };
  const over = new Set<string>(); // the runs known to have ended
  const all = (): Ticket[] => readdirSync(q).map(ticketOf).filter((t): t is Ticket => t !== null);
  const isGone = async (run: string) => { if (over.has(run)) return true; if (!(await presence.isGone(run))) return false; over.add(run); return true; };
  const token = (run: string) => JSON.stringify({ run, n: any() });

  /** Asks about those who are breaking the short lock of this line (their claims, src/lock/lockfile.ts). */
  const breakers = async (lock: string) => {
    for (const x of readdirSync(q)) if (x.startsWith(`${lock}.gate.`) && x.endsWith('.brk')) { let who: unknown; try { who = JSON.parse(readFileSync(path.join(q, x), 'utf8')).run; } catch { /* done meanwhile, or not ours */ } if (typeof who === 'string') await isGone(who); }
  };
  /** Under the short lock of a lock's line. fn does not wait for anything, so it is held for some file calls. undefined: not to be had until `end`. */
  const atGate = async <T>(lock: string, run: string, end: number, fn: () => T): Promise<{ v: T } | undefined> => {
    const f = path.join(q, `${lock}.gate`), ended = (seen: string) => { try { return over.has(JSON.parse(seen).run); } catch { return true; } };
    for (let wait = 0; ; wait++) {
      const mine = token(run);
      if (linkNew(f, mine, false)) { try { return { v: fn() }; } finally { gone(f); } } // (nobody breaks the lock of a thread that lives: it is still ours)
      const seen = (() => { try { return readFileSync(f, 'utf8'); } catch { return null; } })();
      if (seen !== null && wait > 3) {
        let who: string | undefined; try { who = JSON.parse(seen).run; } catch { /* not ours */ }
        if (who === undefined || await isGone(who)) {
          if (changeLock(f, seen, ended, () => token(run))) continue;
          await breakers(lock); // somebody else is at it: it does so in a moment, or it ended there and the next turn takes its claim away
        }
      }
      if (performance.now() > end) return undefined;
      await sleep(Math.min(20, wait) + Math.random());
    }
  };
  /** Who stands in the way of t: before it in the line, and not both shared. */
  const against = (t: Pick<Ticket, 'lock' | 'mode'> & Partial<Ticket>, now: Ticket[]) => now.filter((x) => x.lock === t.lock && x.file !== t.file && (t.seq === undefined || before(x, t as Ticket)) && !(x.mode === 'shared' && t.mode === 'shared'));
  const clear = async (ts: Ticket[]) => { let some = false; for (const x of ts) if (await isGone(x.run)) { gone(path.join(q, x.file)); some ||= !existsSync(path.join(q, x.file)); } return some; };

  // A lock taken away by steal: whoever has it is told (request() ends with an AbortError), at the latest after TELL_MS.
  const mine = new Map<string, () => void>(); let timer: ReturnType<typeof setInterval> | undefined;
  const TELL_MS = 500;
  const tell = () => { try { for (const f of readdirSync(q)) if (f.startsWith('stolen.')) { const m = mine.get(f.slice(7)); if (m) { gone(path.join(q, f)); m(); } } } catch { /* the next time */ } };
  const listen = (file: string, lost: () => void) => {
    mine.set(file, lost); timer ??= setInterval(tell, TELL_MS); (timer as any).unref?.();
    return () => { mine.delete(file); gone(path.join(q, `stolen.${file}`)); if (!mine.size) { clearInterval(timer); timer = undefined; } };
  };

  /** Waits for the lock among all processes; null only with ifAvailable. */
  const take = async (name: string, mode: Mode, how: { ifAvailable?: boolean; steal?: boolean }): Promise<string | null> => {
    const run = await presence.me(), lock = hash(name);
    const join = () => {
      const now = all().filter((x) => x.lock === lock);
      let seq = now.length ? Math.max(...now.map((x) => x.seq)) + 1 : FIRST;
      if (how.steal) { // before everybody who waits; those who have it lose it
        for (const x of now) if (!against(x, now).length) { writeFileSync(path.join(q, `stolen.${x.file}`), ''); gone(path.join(q, x.file)); }
        seq = Math.min(FIRST, ...now.map((x) => x.seq)) - 1;
      } else if (how.ifAvailable) { const x = against({ lock, mode }, now); if (x.length) return x; }
      const file = `${lock}.${pad(seq)}.${mode}.${run}.${any()}`; linkNew(path.join(q, file), JSON.stringify({ name }), false); return file;
    };
    let got: string | Ticket[] | undefined;
    for (let i = 0; i < 3; i++) { // ifAvailable: once more when those who had it have ended
      got = (await atGate(lock, run, how.ifAvailable ? performance.now() + 2_000 : Infinity, join))?.v;
      if (typeof got === 'string') break;
      if (!got || !(await clear(got))) return null;
    }
    if (typeof got !== 'string') return null;
    if (how.steal) tell();
    const t = ticketOf(got)!; let ask = performance.now() + 30;
    for (let ms = 1; ; ms = Math.min(40, ms * 1.4)) {
      const now = all(), x = against(t, now); if (!x.length) return got;
      if (performance.now() > ask) { if (await clear(x)) continue; ask = performance.now() + 500; }
      await nap(ms + Math.random());
    }
  };

  return {
    async request(name, opts, cb) {
      const mode = (opts.mode ?? 'exclusive') as Mode;
      const file = await take(name, mode, opts); if (file === null) return cb(null);
      let end = () => {}; const lost = new Promise<never>((_, no) => { end = listen(file, () => no(Object.assign(new Error('The lock was stolen by another request.'), { name: 'AbortError' }))); }); lost.catch(() => {});
      try { return await Promise.race([cb({ name, mode }), lost]); } finally { end(); leave(file); }
    },
    async query() {
      const now = all(), held: { name?: string; mode?: string }[] = [];
      for (const t of now) if (!against(t, now).length && !(await isGone(t.run))) { try { held.push({ name: JSON.parse(readFileSync(path.join(q, t.file), 'utf8')).name, mode: t.mode }); } catch { /* let go of meanwhile */ } }
      return { held };
    },
  };
}
