// A clock for tests that stands still while anything is at work. setTimeout, setInterval, performance.now() and Date go by it. It moves only when nothing is left to do but
// to wait: then it goes straight to the next timer, one timer at a time. So a wait costs no time, and no answer depends on how busy the machine is: a time limit is passed
// when what it waits for does not come, and never because this process got no processor. What takes long is said, not hoped for: stall(ms) is an event loop that stood still
// for so long, and slow() makes everything that WebCrypto does cost time, as it does on a slow phone. Import it before everything else.
//   STALL=<ms per WebCrypto call>[~<ms of a stall>@<one in so many calls>[#seed]] node test/...      the same for a whole file
import './fast-kdf.ts';
import { AsyncResource } from 'node:async_hooks';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const real = { setImmediate: globalThis.setImmediate, Date: globalThis.Date, now: performance.now.bind(performance) };
interface Timer { at: number; n: number; run: () => void; ms: number; every: boolean; held: boolean }
let mono = real.now(), n = 0, busy = 0, still = 0, beat: NodeJS.Immediate | undefined; const wall0 = real.Date.now() - mono, timers = new Set<Timer>();

/** So many turns in which nothing happened: what somebody does with setImmediate comes before the next timer. */
const TURNS = 3;
const first = () => { let next: Timer | undefined; for (const t of timers) if (!next || t.at < next.at || (t.at === next.at && t.n < next.n)) next = t; return next; };
function run(next: Timer) { if (next.every) { next.at = mono + next.ms; next.n = ++n; } else timers.delete(next); try { next.run(); } finally { go(); } }
function turn() {
  beat = undefined; const next = first(); if (!next) return;
  if (next.at <= mono) { still = 0; return run(next); } // (due while something is at work: only where work costs time)
  if (busy) { still = 0; return; } // (the end of that work calls go())
  if (process.getActiveResourcesInfo().some((x) => x.startsWith('FSReq'))) { still = 0; return go(); }
  if (++still < TURNS) return go(); still = 0;
  mono = next.at; hiccup(); run(next);
}
function go() { if (!beat && timers.size) beat = real.setImmediate(turn); if (beat) { let held = false; for (const t of timers) if (t.held) { held = true; break; } if (held) beat.ref(); else beat.unref(); } }
const add = (fn: (...a: any[]) => void, ms: unknown, args: unknown[], every: boolean) => {
  const wait = Math.max(1, Number(ms) || 0) > 2 ** 31 - 1 ? 1 : Math.max(1, Number(ms) || 0), t: any = { at: mono + wait, n: ++n, run: AsyncResource.bind(() => fn(...args)), ms: wait, every, held: true };
  Object.assign(t, { ref() { t.held = true; go(); return t; }, unref() { t.held = false; go(); return t; }, hasRef: () => t.held, refresh() { t.at = mono + wait; timers.add(t); go(); return t; }, close() { drop(t); return t; }, [Symbol.dispose]() { drop(t); } });
  timers.add(t); go(); return t;
};
const drop = (t: any) => { if (timers.delete(t)) go(); };
Object.assign(globalThis, { setTimeout: (fn: any, ms?: number, ...a: unknown[]) => add(fn, ms, a, false), setInterval: (fn: any, ms?: number, ...a: unknown[]) => add(fn, ms, a, true), clearTimeout: drop, clearInterval: drop });
/** (A little on with every look: a loop that asks for the time only ends.) */
Object.defineProperty(performance, 'now', { configurable: true, value: () => (mono += 0.001) });
const wall = () => Math.floor(wall0 + mono);
const Clock = new Proxy(real.Date, { construct: (D, a, to) => Reflect.construct(D, a.length ? a : [wall()], to === Clock ? D : to), apply: () => new real.Date(wall()).toString(), get: (D, k) => (k === 'now' ? wall : Reflect.get(D, k)) });
Object.defineProperty(real.Date.prototype, 'constructor', { configurable: true, writable: true, value: Clock }); globalThis.Date = Clock;

/** The event loop stands still for so long: no timer runs meanwhile, and afterwards all that are due do, in their order. */
export const stall = (ms: number): void => { mono += ms; };
export const elapsed = (): number => mono;
/** What a call of WebCrypto costs from now on, and a stall in one of so many of them. */
let cost = 0, long = 0, oneIn = 0, seed = 1; const roll = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
export const hiccup = () => { if (long && oneIn && roll() < 1 / oneIn) mono += long; };
export function slow(o: { ms?: number; stallMs?: number; oneIn?: number; seed?: number } = {}): void { cost = o.ms ?? 0; long = o.stallMs ?? 0; oneIn = o.oneIn ?? 0; seed = o.seed ?? 1; }
if (process.env.STALL) { const [, ms, l, i, s] = /^([\d.]+)(?:~([\d.]+)@(\d+))?(?:#(\d+))?$/.exec(process.env.STALL)!; slow({ ms: +ms, stallMs: +(l ?? 0), oneIn: +(i ?? 0), seed: +(s ?? 1) }); }

// WebCrypto works in other threads, and so does Level. The answers come here in the order of the questions, so that a run is the same on every machine.
let line: Promise<unknown> = Promise.resolve();
/** The methods `names` of `of` work outside of this thread: the clock stands still until they have answered. ms: what one costs beside that (see slow()). */
export function outside(of: any, names: readonly string[], costs = false): void {
  for (const k of names) {
    const was = of[k]; if (typeof was !== 'function') throw new Error(`virtual-clock: no method ${k}`);
    Object.defineProperty(of, k, { configurable: true, writable: true, value(this: unknown, ...a: unknown[]) {
      busy++; let p: Promise<unknown>; try { p = Promise.resolve(was.apply(this, a)); } catch (e) { busy--; throw e; }
      const mine = line.then(() => p), over = () => { busy--; if (costs) { mono += cost; hiccup(); } go(); }; line = mine.then(over, over); return mine;
    } });
  }
}
outside(globalThis.crypto.subtle, ['encrypt', 'decrypt', 'digest', 'sign', 'verify', 'deriveBits', 'deriveKey', 'importKey', 'exportKey', 'generateKey', 'wrapKey', 'unwrapKey'], true);
// The files of the Node start path are written and read in this thread, and it stands still for each of them.
for (const k of ['openSync', 'fsyncSync', 'linkSync', 'renameSync', 'unlinkSync', 'rmSync', 'readdirSync', 'readFileSync', 'writeFileSync', 'statSync'] as const) { const was = fs[k] as any; (fs as any)[k] = (...a: unknown[]) => { if (cost || long) { mono += cost; hiccup(); } return was(...a); }; }
syncBuiltinESMExports();
