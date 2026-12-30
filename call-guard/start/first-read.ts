// call-guard/start: what startCallGuard() reads of the network (INVARIANTS I274). Several parts of it ask, one after the other, and each had a time limit of its own:
// with an indexer that takes the connection and says nothing the person looked at a page without a word for three times that long. Here all of them share one limit,
// a read that was answered is not made again while it starts, and somebody hears when it takes long. Once it has started, every read goes straight through.
import type { ChainReader } from '../src/browser.ts';
import { chainTimeOf } from '../src/core/time.ts';

/** ms: for all reads of the start together, sayMs: after that long wait() is told, once; both of the time an answer was waited for (I327: what this device works itself in between is not the network's silence). */
export function firstReads(chain: ChainReader, o: { ms: number; sayMs: number; wait: () => void }) {
  let used = 0, open = 0, from = 0, told = false, over = false, silent = false, said: ReturnType<typeof setTimeout> | undefined; const kept = new Map<string, unknown>();
  const read = async <T>(what: string | null, ask: () => Promise<T>): Promise<T> => {
    if (over) { const x = await ask(); silent = false; return x; }
    if (what !== null && kept.has(what)) return kept.get(what) as T;
    let t: ReturnType<typeof setTimeout> | undefined; const late = () => { silent = true; return new Error('call-guard/start: no answer in time', { cause: new TypeError('fetch failed') }); };
    const left = o.ms - used - (open ? performance.now() - from : 0); if (left <= 0) throw late();
    if (!open++) { from = performance.now(); if (!told) said = setTimeout(() => { told = true; if (!over) o.wait(); }, Math.max(0, o.sayMs - used)); }
    try {
      const x = await Promise.race([ask(), new Promise<never>((_, no) => { t = setTimeout(() => no(late()), left); })]);
      if (what !== null) kept.set(what, x); return x;
    } finally { clearTimeout(t); if (!--open) { used += performance.now() - from; clearTimeout(said); } }
  };
  // (I505: every head that any part of the page has seen, from its start on: the guards that read through this one reckon with it)
  const heads = <T extends { time?: Date }>(x: T): T => { chainTimeOf(its, { mono: () => performance.now(), wall: () => Date.now() }).saw(x?.time); return x; };
  const its: ChainReader = { observe: (...a) => read(null, () => chain.observe(...a).then(heads)), genesis: () => read('genesis', () => chain.genesis()), ...(typeof chain.identity === 'function' ? { identity: () => read('identity', () => chain.identity!().then(heads)) } : {}) };
  return {
    // (looked up at each call, and only there when the app's reader has it: a reader without identity() is another kind of reader)
    chain: its,
    /** Whatever else it waits for (I300): the wallet's account before a request is sent again, the key a contract takes. */
    ask: <T>(f: () => Promise<T>) => read(null, f),
    /** I301: it started without an answer, and none has come since. */
    silent: () => silent,
    /** It has started, or it was refused. */
    done: () => { over = true; kept.clear(); clearTimeout(said); },
  };
}
