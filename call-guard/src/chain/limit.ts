// A chain reader the app gives (GuardOptions.chain) may wait for its server for ever; the one of this package has a limit of its own (INVARIANTS I343). What does
// not answer in time counts as a network that is down, as everywhere: nothing is decided from silence.
import type { ChainReader } from './indexer.ts';

export const CHAIN_MS = 20_000;
const made = new WeakSet<object>();
export function limited(chain: ChainReader, ms = CHAIN_MS): ChainReader {
  if (made.has(chain)) return chain;
  const soon = <T>(what: string, ask: () => Promise<T>): Promise<T> => {
    let t: ReturnType<typeof setTimeout> | undefined; const p = Promise.resolve().then(ask); p.catch(() => {});
    return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`call-guard: the chain reader gave no answer in ${ms} ms (${what})`, { cause: new TypeError('fetch failed') })), ms); })]).finally(() => clearTimeout(t));
  };
  // (its own methods run on itself, looked up at each call; identity() only where it has one: a reader without it is another kind of reader)
  const r: ChainReader = new Proxy(chain, { get: (c: any, k) => (typeof c[k] !== 'function' ? c[k] : k === 'observe' || k === 'genesis' || k === 'identity' ? (...a: unknown[]) => soon(k, () => c[k](...a)) : c[k].bind(c)) });
  made.add(r); return r;
}
