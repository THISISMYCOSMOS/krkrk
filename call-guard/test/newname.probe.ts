// P28: what a new journal name for the new version would do beside a tab of the version before, and after a rollback. Two guards of the current rules over one private
// state, with one journal (as it is) and with two (the idea). Prints what became of two requests. Not in npm test.   node test/newname.probe.ts
import './fast-kdf.ts';
import * as core from '../src/index.ts';
import { ADDR, COIN, PSID, edit, fakeProviders, memoryWorld, type Hooks } from './start.fixture.ts';
import { chainOf, sdkOf } from './deploy.fixture.ts';

for (const two of [false, true]) {
  const io = memoryWorld(), a = new core.MemoryJournalStore(), b = two ? new core.MemoryJournalStore() : a; let state: any = { votes: 0, secret: 's' }, deaf = false;
  const store = { forContract: () => ({ get: async () => structuredClone(state), set: async (_: string, v: unknown) => { state = structuredClone(v); } }), setContractAddress() {} };
  const guard = (journal: core.JournalStore, hooks: Hooks = {}) => { const g = core.createCallGuard({ ...fakeProviders(io, hooks), privateStateProvider: store } as any, { journal, oneProcess: true, scope: COIN, chain: { ...chainOf(io), observe: async (ids: string[]) => { if (deaf) throw new Error('fetch failed'); return chainOf(io).observe(ids); } }, sdk: sdkOf(io, hooks), waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, refusedSettleMs: 5 } as any); return { ...g, press: (x: string) => g.callTx({ compiledContract: {}, contractAddress: ADDR, privateStateId: PSID, circuitId: 'vote', args: [x] } as any).then(() => 'saved', (e: any) => e.name + (e.outcome ? ` ${e.outcome}` : '')) }; };
  const landed = () => Object.keys(io.read().landed).length, land = () => edit(io, (w) => { for (const t of Object.keys(w.mempool)) w.landed[t] = 1; w.mempool = {}; w.landOnSubmit = true; });
  edit(io, (w) => { w.landOnSubmit = false; }); const said = [await guard(a).press('new tab')]; said.push(await guard(b).press('old tab, another request')); land(); const rs = [...await guard(a).reconcile(), ...(two ? await guard(b).reconcile() : [])].map((r) => r.outcome);
  console.log(`${two ? 'two names' : 'one name '} | a tab of the version before beside it: ${said.join(', ')} | then ${rs.join(', ')} | in blocks ${landed()}, votes stored ${state.votes}`);
  const n = landed(); deaf = true; await guard(a).press('again'); deaf = false; const back = await guard(b).press('again'); console.log(`${two ? 'two names' : 'one name '} | rolled back with a request in a block nobody was told of, the same is pressed: ${back} | sent ${landed() - n} time(s)`);
}
