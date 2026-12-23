// ACCEPTANCE-RC3 #8, scene H13 (docs/gate3/BENCH-SURVEYED.md): the page is refreshed during a call and the app then writes a
// new value over its private state before it tries again. What the product does with each order of the two events:
//   1. written while the call is still open (the scene as the survey tells it): never silent. The landed call is `conflict`,
//      nothing is overwritten, the next call is not sent, and the landed next state is still in the journal (resolve store).
//   2. written after the call was settled and saved (the order lab/t3/sources.ts runs: recovery first, then the write): a
//      plain set() of the app's own value. Nothing tells it from a wanted write, so it is stored: NOT protected
//      (vault/README limit 15). This test pins that, so a change of it is seen.
//   3. the first value written with create() / joinAsNew(): the saved state is kept in both orders.
//   node test/vault.h13.ts
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { startCallGuard } from '../start/index.ts';
import { memoryLocks, VaultStateExistsError } from '../vault/index.ts';
import { MemoryJournalStore, nodeLiveness, PendingCallError } from '../src/index.ts';
import { check, summary } from './vault.helpers.ts';
import { ADDR, PSID, PW, memoryWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type Hooks } from './start.fixture.ts';

const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };
const FIRST = { votes: 0, secret: 'board-1' }, LANDED = { votes: 1, secret: 'board-1' }, NEW = { votes: 0, secret: 'board-2' };
/** A call whose bytes reached the node; the page dies before the block. Returns the reopened session (its first recovery ran). */
async function refreshedMidCall() {
  const io = memoryWorld(); const db = new MemoryLevel<string, string>(); const journal = new MemoryJournalStore();
  const start = (hooks: Hooks = {}) => startCallGuard({ providers: fakeProviders(io, hooks), name: 'h13', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' },
    { journal, liveness: nodeLiveness(), locks: memoryLocks(), levelFactory: () => db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks), find: fakeFind(), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000 } });
  edit(io, (w) => { w.landOnSubmit = false; });
  const s = await start(); const j = await s.joinAsNew(SPEC, FIRST); assert.ok(j.ok);
  const r = await j.contract.callTx.vote(1); assert.equal(r.ok, false); s.stop();
  const land = () => edit(io, (w) => { for (const id of Object.keys(w.mempool)) { w.landed[id] = 1; delete w.mempool[id]; } });
  const s2 = await start(); return { io, s2, land, sent: () => Object.keys(io.read().landed).length + Object.keys(io.read().mempool).length };
}

await check('H13, written while the call is open: the landed call is conflict, nothing overwritten, the next call not sent; resolve(store) gives the landed state', async () => {
  const { s2, land, sent } = await refreshedMidCall(); const g = s2.guard;
  await s2.vault.forContract(ADDR).set(PSID, NEW); land();
  const [r] = await s2.recover(); assert.equal(r.outcome, 'conflict'); assert.equal(r.advice.code, 'landed-but-changed'); assert.equal(r.sendAgain, false);
  assert.deepEqual(await s2.vault.open(ADDR, PSID), NEW, 'the app\'s value was not overwritten');
  const j = await s2.join(SPEC); assert.ok(j.ok); const c = await j.contract.callTx.vote(2);
  assert.ok(!c.ok && c.error instanceof PendingCallError); assert.equal(sent(), 1, 'no second transaction');
  const [seen] = await g.reconcile(); await g.resolve(seen.key, 'store', { id: seen.entry!.id, storedHash: seen.storedHash! });
  assert.deepEqual(await s2.vault.open(ADDR, PSID), LANDED, 'the landed state was kept in the journal'); s2.stop();
});
await check('H13, written after the call was settled and saved (the lab\'s order): the app\'s set() is stored; the landed state is gone from the store (not protected, vault/README limit 15)', async () => {
  const { s2, land } = await refreshedMidCall(); land();
  assert.deepEqual((await s2.recover()).map((r) => r.outcome), ['stored']); assert.deepEqual(await s2.vault.open(ADDR, PSID), LANDED);
  await s2.vault.forContract(ADDR).set(PSID, NEW);
  assert.deepEqual((await s2.recover()).map((r) => [r.outcome, r.reason, r.sendAgain]), [['stored', 'landed-untold', false]], 'nothing is open any more: only the note that this request was done (I50), which writes nothing'); assert.deepEqual(await s2.vault.open(ADDR, PSID), NEW); s2.stop();
});
await check('H13, the new value written with create() / joinAsNew(): refused / joined with the saved state, in both orders', async () => {
  for (const settledFirst of [true, false]) {
    const { s2, land } = await refreshedMidCall(); if (settledFirst) { land(); await s2.recover(); }
    await assert.rejects(s2.vault.create(ADDR, PSID, NEW), VaultStateExistsError);
    assert.ok((await s2.joinAsNew(SPEC, NEW)).ok); if (!settledFirst) { land(); assert.equal((await s2.recover())[0].outcome, 'stored'); }
    assert.deepEqual(await s2.vault.open(ADDR, PSID), LANDED); s2.stop();
  }
});
summary('vault H13');
