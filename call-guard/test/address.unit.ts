// I730: one contract, one spelling. The ledger and midnight-js take an address in capitals too, and the vault keeps one private state for both: so the journal, the locks and the backup must be one as well,
// whichever way the app writes it, and whichever door it comes in by.   node test/address.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { addressOf, keyOf } from '../src/core/hash.ts';
import { slotText, requestOf } from '../src/core/request.ts';
import { onceId } from '../start/once.ts';
import { rowsSay } from '../start/older.ts';
import { openBox } from '../portable/index.ts';
import { sha256hex } from '../src/core/hash.ts';
import { Browser } from './aside.fixture.ts';
import { ADDR, PSID, memoryWorld, edit, type WorldIo } from './start.fixture.ts';

const ok = (m: string) => console.log(`ok I730 ${m}`);
const UP = ADDR.toUpperCase(), WAYS: Record<string, string> = { capitals: UP, 'some capitals': UP.slice(0, 31) + ADDR.slice(31), '0x': `0x${ADDR}`, '0X and capitals': `0X${UP}`, 'white space': ` ${ADDR}\n`, 'a tab and capitals': `\t${UP} ` };

for (const [what, a] of Object.entries(WAYS)) {
  assert.equal(addressOf(a), ADDR, what); for (const s of [undefined, 'me']) assert.equal(keyOf(a, 'p', s), keyOf(ADDR, 'p', s), what);
  assert.equal(slotText('me', a, requestOf('x', []), true), slotText('me', ADDR, requestOf('x', []), true), what);
  const id = { secret: new Uint8Array(32).fill(3), name: 'one' }; assert.deepEqual(await onceId(a, id), await onceId(ADDR, id), what);
}
for (const x of ['', 'c', 'C', `${ADDR}a1`, `0x0x${ADDR}`, ADDR.slice(1), `${ADDR.slice(1)}g`, undefined, null, 7]) assert.equal(addressOf(x), x, 'what is no address stays as it is, and whoever uses it says so');
assert.notEqual(keyOf(ADDR, 'p'), keyOf(ADDR, 'P'), 'the name of a private state is the app\'s, letter by letter');
for (const a of [ADDR, UP]) for (const at of [ADDR, UP]) assert.equal(rowsSay([sha256hex(`${a}\u0000p`)], { contractAddress: at, privateStateId: 'p' }), 'here', 'a journal of the app before, which named its rows by the address as it was given');
ok('every spelling is one address, one journal key and one id on the ledger; what is no address is not touched');

// ---- the guard by itself: callTx, batch, wrap, open, quiet
const guard = (journal: MemoryJournalStore) => {
  const w = { builds: 0, handed: 0, at: [] as string[], state: { n: 0 } as any };
  const g = createGuardCore({ privateStateProvider: { setContractAddress: (a: string) => { w.at.push(a); }, get: async () => w.state, set: async (_: string, x: any) => { w.state = x; } }, midnightProvider: { submitTx: async (f: any) => { w.handed++; return f.id; } } } as any, {
    journal, liveness: nodeLiveness(), waitMs: 20, pollMs: 2, scope: 's', chain: { genesis: async () => 'g', observe: async () => ({ time: new Date(), network: 'g', found: null }) } as any,
    sdk: { createUnprovenCallTx: async (_: any, o: any) => { w.at.push(o.contractAddress); return { private: { nextPrivateState: { n: w.state.n + 1 }, unprovenTx: { id: `ab${(10 + w.builds++).toString(16).padStart(4, '0')}`, ttl: Date.now() + 600_000 } } }; }, submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) } as any,
  } as any);
  return { w, g };
};
for (const [what, a] of Object.entries(WAYS)) {
  const j = new MemoryJournalStore(), { w, g } = guard(j), call = { circuitId: 'vote', args: ['yes'], privateStateId: 'p' };
  await assert.rejects(g.callTx({ contractAddress: a, ...call } as any)); const [e] = (await j.list()).entries; assert.deepEqual([e.contractAddress, e.key], [ADDR, keyOf(ADDR, 'p', 's')], what);
  const doors: [string, () => Promise<unknown>][] = [
    ['callTx', () => g.callTx({ contractAddress: ADDR, ...call } as any)], ['batch', () => g.batch({ contractAddress: ADDR, privateStateId: 'p', calls: [{ circuitId: 'vote', args: ['yes'] }, { circuitId: 'vote', args: ['no'] }] } as any)],
    ['wrap', () => (g.wrap({ contractAddress: ADDR, callTx: { vote: 0 } } as any, { privateStateId: 'p' }) as any).callTx.vote('yes')], ['wrap, as given', () => (g.wrap({ contractAddress: a, callTx: { vote: 0 } } as any, { privateStateId: 'p' }) as any).callTx.vote('yes')],
    ['open', () => g.open({ contractAddress: a, privateStateId: 'p', circuitId: 'vote', txIds: ['ee'], ttl: Date.now() + 600_000, nextPrivateState: { n: 9 }, prevHash: undefined } as any)],
    ['quiet', () => g.quiet(a, 'p', async (l) => { await l.alone(); })],
  ];
  for (const [door, f] of doors) await assert.rejects(f(), { name: 'PendingCallError' }, `${what}: ${door}`);
  assert.equal(w.handed, 1, what); assert.equal((await j.list()).entries.length, 1); assert.ok(w.at.length && w.at.every((x) => x === ADDR), `${what}: ${w.at}`);
  const k = new MemoryJournalStore(), o = guard(k); await o.g.open({ contractAddress: a, privateStateId: 'p', circuitId: 'vote', txIds: ['ee'], ttl: Date.now() + 600_000, nextPrivateState: { n: 9 } } as any); const [r] = (await k.list()).entries; assert.deepEqual([r.contractAddress, r.key], [ADDR, keyOf(ADDR, 'p', 's')], what);
}
ok('the guard by itself: one slot by every door, and the record names the contract one way');

// ---- the start path, with the backup first: join, joinAsNew, undoChange, steps, batch, a key, the guard and the store that cg gives
const mempool = (io: WorldIo) => Object.keys(io.read().mempool).length, waits = (io: WorldIo, on: boolean) => edit(io, (w) => { w.landOnSubmit = !on; });
const block = (io: WorldIo) => edit(io, (w) => { let h = Object.keys(w.landed).length + 1; for (const id of Object.keys(w.mempool)) w.landed[id] = h++; w.mempool = {}; });
const compiledContract = { name: 'Voting' };
for (const [what, a] of Object.entries(WAYS)) {
  const io = memoryWorld(), b = new Browser(io); b.hooks = { bytes: true } as any; b.timing = { waitMs: 60 };
  const s = await b.start(), code = await b.ready(s), spec = (x: string) => ({ contractAddress: x, privateStateId: PSID, compiledContract }) as any;
  const j: any = await s.joinAsNew(spec(a), { votes: 0, secret: 's' } as any); assert.ok(j.ok, `${what}: ${j.advice?.text}`); assert.equal(j.contract.contractAddress, ADDR);
  waits(io, true); const r: any = await j.contract.callTx.vote(1n); assert.equal(r.advice?.code, 'checking', `${what}: ${r.advice?.text}`); assert.equal(mempool(io), 1, `${what}: it goes, and its backup has it`);
  const { payload } = await openBox(b.shelf.text!, code); assert.deepEqual(payload.journal.map((e) => e.contractAddress), [ADDR], what); await s.stop();
  const t = await b.start(), low: any = await t.join(spec(ADDR)); assert.ok(low.ok); const up: any = await t.join(spec(a)); assert.ok(up.ok);
  for (const c of [low, up]) { const x: any = await c.contract.callTx.vote(1n); assert.equal(x.advice.code, 'checking', what); const y: any = await c.contract.callTx.vote(2n); assert.equal(y.advice.code, 'previous-call-open', what); const z: any = await c.contract.batch([{ circuit: 'vote', args: [3n] }, { circuit: 'vote', args: [4n] }]); assert.equal(z.advice.code, 'previous-call-open', what); }
  assert.equal(await t.undoChange(spec(a)), false, 'a request is open there'); await assert.rejects(t.guard.callTx({ contractAddress: a, privateStateId: PSID, circuitId: 'vote', args: [4n], compiledContract } as any), { name: 'PendingCallError' });
  assert.equal(mempool(io), 1, `${what}: one request, one transaction`); block(io); await t.recover(); assert.equal(((await t.vault.forContract(a).get(PSID)) as any).votes, 1); assert.equal(((await t.vault.open(a, PSID)) as any).votes, 1);
  waits(io, false); assert.ok((await up.contract.callTx.vote(5n)).ok); assert.equal(((await t.vault.forContract(ADDR).get(PSID)) as any).votes, 2);
  { const k: any = await t.replaceAuthority({ contractAddress: a, compiledContract } as any); assert.equal(k.contractAddress, ADDR, what); }
  await t.close();
}
ok('the start path, backup first: it goes and is in the backup; after a reload the other spelling finds the same request; one transaction');

process.exit(0);
