// A clock for tests that ask what comes before what: setTimeout, setInterval and performance.now() go by the turns of the event loop and not by the machine. A turn is worth
// what really passed, and STEP ms at most: a process that gets no processor for half a second has lost one turn and not five time limits of 100 ms each. On a machine with
// time to spare it is the real clock. Import it first. What is waited for is then only late when something really does not answer, however busy the machine is.
const STEP = 2, real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, now: performance.now.bind(performance) };
interface Timer { at: number; n: number; fn: () => void; every?: number; held: boolean }
let now = real.now(), last = now, n = 0, beat: ReturnType<typeof real.setTimeout> | undefined; const timers = new Set<Timer & Record<string, any>>();
const held = () => [...timers].some((t) => t.held);
/** One turn at a time, and in it only what is due: what one timer sets off runs before the next one is looked at. */
function turn() {
  beat = undefined; const t = real.now(); now += Math.min(t - last, STEP); last = t;
  const due = [...timers].filter((x) => x.at <= now).sort((a, b) => a.at - b.at || a.n - b.n)[0];
  if (due) { if (due.every === undefined) timers.delete(due); else due.at = now + due.every; try { due.fn(); } finally { go(); } } else go();
}
function go() { if (beat === undefined && timers.size) beat = real.setTimeout(turn, [...timers].some((x) => x.at <= now) ? 0 : 1); if (beat) held() ? beat.ref() : beat.unref(); }
const add = (fn: (...a: any[]) => void, ms = 0, args: unknown[], every?: number) => {
  const t: Timer & Record<string | symbol, any> = { at: now + Math.max(1, Number(ms) || 0), n: ++n, fn: () => fn(...args), ...(every === undefined ? {} : { every }), held: true };
  const handle = Object.assign(t, { ref() { t.held = true; go(); return handle; }, unref() { t.held = false; go(); return handle; }, hasRef: () => t.held, refresh() { t.at = now + Math.max(1, ms); return handle; }, close() { timers.delete(t); return handle; }, [Symbol.dispose]() { timers.delete(t); } });
  timers.add(t); go(); return handle;
};
const drop = (t: any) => { if (t && timers.has(t)) { timers.delete(t); go(); } else real.clearTimeout(t); };
Object.assign(globalThis, { setTimeout: (fn: any, ms?: number, ...a: unknown[]) => add(fn, ms, a), setInterval: (fn: any, ms?: number, ...a: unknown[]) => add(fn, ms, a, Math.max(1, ms ?? 1)), clearTimeout: drop, clearInterval: drop });
Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
export {};
