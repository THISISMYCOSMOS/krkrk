// What both apps run on, identical for the two: the official Level private-state store (IndexedDB) and
// midnight-js-shaped providers whose every chain, proof and wallet request goes to the outer page by postMessage.
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { makeProxy } from '../../lab/engine/proxy.ts';
import { BACKEND_OPS, type Backend } from '../../lab/engine/fake-chain.ts';
import { MemoryKv } from '../stack.ts';
import { CONTRACT, type Choice, type Ledger, type Side } from './chain.ts';
import { voteSdk, type Ballot } from './sdk.ts';

const [side, run] = location.hash.slice(1).split('-') as [Side, string];
export const SIDE = side, RUN = run;

let seq = 0;
const waiting = new Map<number, { ok: (v: any) => void; no: (e: Error) => void }>();
type Order = { do: 'vote'; choice: Choice } | { do: 'reveal' } | { do: 'phase'; phase: 'vote' | 'reveal' };
const orders = new Set<(o: Order) => void>();
export const onOrder = (f: (o: Order) => void) => { orders.add(f); return () => { orders.delete(f); }; };
addEventListener('message', (e) => {
  if (e.source !== parent || !e.data) return;
  if (e.data.do) { for (const f of [...orders]) f(e.data); return; }
  const w = waiting.get(e.data.re);
  if (!w) return;
  waiting.delete(e.data.re);
  e.data.error !== undefined ? w.no(new Error(e.data.error)) : w.ok(e.data.value);
});
const ask = (op: string, args: unknown[]) => new Promise<any>((ok, no) => { waiting.set(++seq, { ok, no }); parent.postMessage({ side: SIDE, run: RUN, id: seq, op, args }, '*'); });
/** What this app shows now, for the panel under it. */
export const report = (r: { mine: Choice | null; journal: number; busy: boolean; state: string }) => parent.postMessage({ side: SIDE, run: RUN, report: r }, '*');

const backend = Object.fromEntries(BACKEND_OPS.map((op) => [op, (...a: unknown[]) => ask(op, a)])) as unknown as Backend;
const px = makeProxy({ backend, kv: new MemoryKv(), method: 'block', waitMs: 120_000, pollMs: 300 });
export const store = levelPrivateStateProvider<string, any>({ midnightDbName: `compare-${SIDE}-${RUN}`, accountId: 'voter', privateStoragePasswordProvider: () => 'Compare-Vault-Word-7q!' });
export const providers = { ...px.providers, privateStateProvider: store };
export const sdk = voteSdk(() => ask('ledger', []) as Promise<Ledger>, 'v9');
export const spec = (o: { do: 'vote'; choice: Choice } | { do: 'reveal' }) => ({ contractAddress: CONTRACT, privateStateId: SIDE, circuitId: o.do, args: o.do === 'vote' ? [o.choice] : [] });
export const ballot = (): Promise<Ballot | null> => store.forContract(CONTRACT).get(SIDE);
