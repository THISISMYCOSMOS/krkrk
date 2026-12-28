// The app as it was before the start path: createCallGuard over a journal and a store of its own, on the chain of a memoryWorld().
import { chainOf, pageLiveness, sdkOf } from './deploy.fixture.ts';
import { ADDR, COIN, fakeProviders } from './start.fixture.ts';
import { drawKey } from './authority.fixture.ts';
import { MemoryJournalStore, createCallGuard } from '../src/browser.ts';
import { isolatedLocks } from '../vault/locks.ts';

export const OF: any = { contractAddress: ADDR, privateStateId: 'voter', compiledContract: {} };
/** locks: the Web Locks of the browser both apps are in (none: a page that cannot be seen from here). plain: a contract without private state. */
export function oldApp(io: any, o: { locks?: any; scope?: string; plain?: boolean; faults?: any; votes?: number; /** A journal with a lock of its own (hold(), as FileJournalStore): the old app is another process. */ files?: boolean } = {}) {
  let state: any = { votes: o.votes ?? 0, secret: 's' }; const key = drawKey(), journal = new MemoryJournalStore(), spec = o.plain ? { contractAddress: ADDR, compiledContract: {} } : OF;
  if (o.files) { const held = new Set<string>(); (journal as any).hold = async (k: string) => (held.has(k) ? null : (held.add(k), async () => { held.delete(k); })); }
  const store = { forContract: () => ({ get: async () => structuredClone(state), set: async (_: string, v: any) => { state = structuredClone(v); } }), setContractAddress() {} };
  const g = createCallGuard({ ...fakeProviders(io, o.faults ?? {}), privateStateProvider: store } as any, { journal, liveness: pageLiveness(o.locks ?? isolatedLocks()), scope: 'scope' in o ? o.scope : COIN, scopeNow: async () => ('scope' in o ? o.scope : COIN), chain: chainOf(io), sdk: sdkOf(io, o.faults ?? {}), waitMs: 60, pollMs: 2, ttlMarginMs: 1000, refusedSettleMs: 5 } as any);
  return { key, journal, guard: g, get state() { return state; }, set state(v: any) { state = v; }, call: (circuitId: string, args: any[]) => g.callTx({ ...spec, circuitId, args } as any), adopt: async () => (o.plain ? { journal } : { state: structuredClone(state), signingKey: key, journal }) as any };
}
