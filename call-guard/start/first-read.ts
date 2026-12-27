// call-guard/start: what startCallGuard() reads of the network (INVARIANTS I274). Several parts of it ask, one after the other, and each had a time limit of its own:
// with an indexer that takes the connection and says nothing the person looked at a page without a word for three times that long. Here all of them share one limit,
// a read that was answered is not made again while it starts, and somebody hears when it takes long. Once it has started, every read goes straight through.
import type { ChainReader } from '../src/browser.ts';

/** ms: for all reads of the start together. sayMs: after that long wait() is told, once. */
export function firstReads(chain: ChainReader, o: { ms: number; sayMs: number; wait: () => void }) {
  let till = Infinity, over = false, silent = false, said: ReturnType<typeof setTimeout> | undefined; const kept = new Map<string, unknown>();
  const read = async <T>(what: string | null, ask: () => Promise<T>): Promise<T> => {
    if (over) { const x = await ask(); silent = false; return x; }
    if (what !== null && kept.has(what)) return kept.get(what) as T;
    if (till === Infinity) { till = performance.now() + o.ms; said = setTimeout(() => { if (!over) o.wait(); }, o.sayMs); }
    let t: ReturnType<typeof setTimeout> | undefined; const late = () => { silent = true; return new Error('call-guard/start: no answer in time', { cause: new TypeError('fetch failed') }); };
    const left = till - performance.now(); if (left <= 0) throw late();
    try {
      const x = await Promise.race([ask(), new Promise<never>((_, no) => { t = setTimeout(() => no(late()), left); })]);
      if (what !== null) kept.set(what, x); return x;
    } finally { clearTimeout(t); }
  };
  return {
    // (looked up at each call, and only there when the app's reader has it: a reader without identity() is another kind of reader)
    chain: { observe: (...a) => read(null, () => chain.observe(...a)), genesis: () => read('genesis', () => chain.genesis()), ...(typeof chain.identity === 'function' ? { identity: () => read('identity', () => chain.identity!()) } : {}) } satisfies ChainReader as ChainReader,
    /** Whatever else it waits for (I300): the wallet's account before a request is sent again, the key a contract takes. */
    ask: <T>(f: () => Promise<T>) => read(null, f),
    /** I301: it started without an answer, and none has come since. */
    silent: () => silent,
    /** It has started, or it was refused. */
    done: () => { over = true; kept.clear(); clearTimeout(said); },
  };
}
