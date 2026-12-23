// T3 devnet harness: a dead page has no timers. The devnet layer runs devices in this process; when the bench cut kills one
// (refresh, tab-close, browser-exit, kill) its code object lives on ("zombie") although every provider call throws, and a
// zombie that sleeps (a poll, a wait bound of minutes) would keep the bench waiting, hold the profile's locks and let the
// chain's TTL run while no user waits. A real dead page does none of that. So every device runs in its own timer context:
//   alive  setTimeout, Date.now and performance.now are the real ones (offset 0);
//   dead   its timers, pending and new, fire at once in due order, and its own clocks jump to the time they were due, so
//          whatever it still runs ends in milliseconds and lets its locks go. It can reach nothing: the proxy refuses every
//          provider call (chain, wallet, store) of a dead device;
//   ended  (after the harness closed it) nothing fires any more.
// The rule is the same for every arm; the code of an arm is not touched (AsyncLocalStorage decides whose timer it is).
import { AsyncLocalStorage } from 'node:async_hooks';

interface Timer { fn: (...a: any[]) => void; args: any[]; due: number; real: any; held: boolean }
const store = new AsyncLocalStorage<DeviceClock>();
const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, now: Date.now.bind(Date), mono: performance.now.bind(performance), immediate: setImmediate };
let patched = false;
/** What a device asks of something outside it (wallet, node, indexer, proof server): that thing's timers are not the device's. */
export const outsideDevice = <T>(f: () => T): T => store.exit(f);

export class DeviceClock {
  offset = 0; state: 'alive' | 'dead' | 'ended' = 'alive'; fired = 0;
  private timers = new Set<Timer>(); private stepping = false;
  constructor() { patch(); }
  /** Run device code in this device's timer context. */
  run<T>(f: () => T): T { return store.run(this, f); }
  now() { return real.now() + this.offset; }
  /** The device died: what it still has to wait for passes at once. */
  die() { if (this.state !== 'alive') return; this.state = 'dead'; for (const t of this.timers) real.clearTimeout.call(globalThis, t.real); this.step(); }
  /** The harness closed it: nothing of it runs on a timer any more. */
  end() { this.state = 'ended'; for (const t of this.timers) real.clearTimeout.call(globalThis, t.real); this.timers.clear(); }
  add(fn: Timer['fn'], ms: number, args: any[]): Timer & Record<string, any> {
    const wait = Number.isFinite(ms) && ms > 0 ? ms : 0; const clock = this;
    const t: any = { fn, args, due: this.now() + wait, real: undefined, held: true,
      unref() { t.held = false; t.real?.unref?.(); return t; }, ref() { t.held = true; t.real?.ref?.(); return t; }, hasRef: () => t.held, refresh() { return t; }, close() { clock.clear(t); return t; }, [Symbol.dispose]() { clock.clear(t); } };
    if (this.state === 'ended') return t;
    this.timers.add(t);
    if (this.state === 'alive') t.real = store.run(this, () => real.setTimeout.call(globalThis, () => { if (this.timers.delete(t)) { this.fired++; fn(...args); } }, wait));
    else this.step();
    return t;
  }
  clear(t: any) { this.timers.delete(t); if (t.real) real.clearTimeout.call(globalThis, t.real); }
  private step() {
    if (this.stepping || this.state !== 'dead' || !this.timers.size) return; this.stepping = true;
    real.immediate(() => {
      this.stepping = false; if (this.state !== 'dead') return;
      let first: Timer | undefined; for (const t of this.timers) if (!first || t.due < first.due) first = t;
      if (!first) return;
      this.timers.delete(first); this.offset += Math.max(0, first.due - this.now()); this.fired++;
      try { store.run(this, () => first!.fn(...first!.args)); } finally { this.step(); }
    });
  }
}

function patch() {
  if (patched) return; patched = true;
  const st: any = (fn: any, ms?: number, ...a: any[]) => { const c = store.getStore(); return c && typeof fn === 'function' ? c.add(fn, Number(ms ?? 0), a) : (real.setTimeout as any)(fn, ms, ...a); };
  globalThis.setTimeout = Object.assign(st, real.setTimeout) as any; // keeps util.promisify's custom form
  globalThis.clearTimeout = ((t: any) => { if (t && typeof t === 'object' && 'due' in t && 'args' in t) t.close(); else (real.clearTimeout as any)(t); }) as any;
  Date.now = () => real.now() + (store.getStore()?.offset ?? 0);
  performance.now = () => real.mono() + (store.getStore()?.offset ?? 0);
}
