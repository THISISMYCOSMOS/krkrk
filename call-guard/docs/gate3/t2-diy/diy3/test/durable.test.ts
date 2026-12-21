import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { durablePrivateState, PendingCallError, journalId } from '../src/index.ts';
import { fakeWorld, ADDR, PSID, type FakeKnobs } from './fake-chain.ts';

const fresh = () => mkdtempSync(`${tmpdir()}/durable-`);
const opts = { compiledContract: null, contractAddress: ADDR, privateStateId: PSID, circuitId: 'increment' };

function setup(knobs: FakeKnobs = {}, dir = fresh(), extra: any = {}) {
  const w = fakeWorld(dir, knobs);
  const d = durablePrivateState<any>({ providers: w.providers, contracts: w.contracts, txIdsOf: w.txIdsOf, graceMs: 500, watchMs: 200, ...extra });
  const get = (id = PSID) => w.privateStateProvider.forContract(ADDR).get(id);
  return { w, d, dir, get };
}

test('normal call stores the next private state and clears the journal', async () => {
  const { d, get } = setup();
  await d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
  const r = await d.call(opts);
  assert.deepEqual(r.privateState, { privateCounter: 1 });
  assert.deepEqual(await get(), { privateCounter: 1 });
  assert.equal(await get(journalId(PSID)), null);
});

for (const [phase, expected, outcome] of [['submitted', 1, 'committed'], ['submitting', 0, 'discarded'], ['prepared', 0, 'discarded']] as const) {
  test(`page killed at "${phase}" while the tx is pending: the next page recovers (${outcome})`, async () => {
    const dir = fresh();
    const child = spawnSync(process.execPath, ['test/child-call.ts', dir, phase, '1500'], { encoding: 'utf8' });
    assert.equal(child.signal, 'SIGKILL');
    process.stdout.write(child.stdout);
    // "reload": a new process opens the same on-disk store
    const { d, get } = setup({}, dir);
    assert.deepEqual(await get(), { privateCounter: 0 }, 'old state still there before recovery');
    const r = await d.recover(ADDR, PSID, 10_000);
    console.log(`  recover -> ${r.outcome} ${'reason' in r ? r.reason : ''}`);
    assert.equal(r.outcome, outcome);
    assert.deepEqual(await get(), { privateCounter: expected });
    assert.equal(await get(journalId(PSID)), null);
    // and the app keeps working
    assert.deepEqual((await d.call(opts)).privateState, { privateCounter: expected + 1 });
  });
}

test('the next call after a reload settles the pending one first (no lost update)', async () => {
  const dir = fresh();
  spawnSync(process.execPath, ['test/child-call.ts', dir, 'submitted', '800']);
  const { d, get } = setup({}, dir);
  await assert.rejects(d.call({ ...opts, pendingWaitMs: 0 }), PendingCallError); // refuses to build on stale state
  const r = await d.call({ ...opts, pendingWaitMs: 5_000 }); // no explicit recover()
  assert.deepEqual(r.privateState, { privateCounter: 2 });
  assert.deepEqual(await get(), { privateCounter: 2 });
});

test('cut connection to the indexer while waiting: retried, state stored', async () => {
  const { d, get } = setup({ indexerFailures: 4, inclusionDelayMs: 300 });
  await d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
  await d.call(opts);
  assert.deepEqual(await get(), { privateCounter: 1 });
});

test('node accepted the tx but the answer was lost: found by its pre-recorded id', async () => {
  const { d, get } = setup({ loseSubmitAnswer: true });
  await d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
  const r = await d.call(opts);
  assert.deepEqual(r.privateState, { privateCounter: 1 });
  assert.deepEqual(await get(), { privateCounter: 1 });
});

test('lost answer and the tx is still not visible: PendingCallError, then recover() commits', async () => {
  const { d, get } = setup({ loseSubmitAnswer: true, inclusionDelayMs: 1000 });
  await d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
  await assert.rejects(d.call(opts), PendingCallError);
  assert.deepEqual(await get(), { privateCounter: 0 });
  assert.equal((await d.recover(ADDR, PSID, 5_000)).outcome, 'committed');
  assert.deepEqual(await get(), { privateCounter: 1 });
});

test('FailEntirely: TxFailedError carries the private state, store keeps the old one', async () => {
  const { d, get } = setup({ status: 'FailEntirely' });
  await d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
  await assert.rejects(d.call(opts), (e: any) => e.code === 'MIDNIGHT_JS_C_TX_FAILED' && e.privateState.privateCounter === 1);
  assert.deepEqual(await get(), { privateCounter: 0 });
  assert.equal(await get(journalId(PSID)), null);
});

test('FailFallible: onFailFallible decides; keepFromTxFailedError helper', async () => {
  const a = setup({ status: 'FailFallible' }, fresh(), { onFailFallible: () => 'commit' });
  await a.d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
  await assert.rejects(a.d.call(opts));
  assert.deepEqual(await a.get(), { privateCounter: 1 });
  const b = setup();
  await b.d.ensure(ADDR, PSID, () => ({ privateCounter: 5 }));
  const err = Object.assign(new Error('x'), { code: 'MIDNIGHT_JS_C_TX_FAILED', record: { status: 'FailFallible' }, privateState: { privateCounter: 6 } });
  assert.equal(await b.d.keepFromTxFailedError(err, ADDR, PSID, () => true), true);
  assert.deepEqual(await b.get(), { privateCounter: 6 });
});

test('tx never included: given up after ttl + grace, old state kept', async () => {
  const { d, get } = setup({ drop: true });
  await d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
  await assert.rejects(d.call(opts), /not included before its ttl/);
  assert.deepEqual(await get(), { privateCounter: 0 });
  assert.equal(await get(journalId(PSID)), null);
});

test('concurrent calls in one page are serialized (no lost update)', async () => {
  const { d, get } = setup({ inclusionDelayMs: 100 });
  await d.ensure(ADDR, PSID, () => ({ privateCounter: 0 }));
  await Promise.all([d.call(opts), d.call(opts), d.call(opts)]);
  assert.deepEqual(await get(), { privateCounter: 3 });
});

test('move to another device mid-call: export (with journal) -> import -> recover commits', async () => {
  const dir = fresh();
  spawnSync(process.execPath, ['test/child-call.ts', dir, 'submitted', '1000']);
  const a = setup({}, dir);
  const bundle = await a.d.exportBundle([{ contractAddress: ADDR, privateStateIds: [PSID] }], 'Export-Pass#2026-ok');
  const json = JSON.stringify(bundle); // what the user carries over
  const b = setup({}, dir, {}); // same chain file, but a different store:
  const other = fakeWorld(dir, {}, `${fresh()}/other-device-db`);
  const d2 = durablePrivateState<any>({ providers: other.providers, contracts: other.contracts, txIdsOf: other.txIdsOf, graceMs: 500, watchMs: 200 });
  const outcomes = await d2.importBundle(JSON.parse(json), 'Export-Pass#2026-ok', 'error', 10_000);
  assert.equal(outcomes[0].outcome, 'committed');
  assert.deepEqual(await other.privateStateProvider.forContract(ADDR).get(PSID), { privateCounter: 1 });
  void b;
});

test('ensure() regenerates a missing state (e.g. from keys) once', async () => {
  const { d, get } = setup();
  let n = 0;
  assert.deepEqual(await d.ensure(ADDR, PSID, () => { n++; return { privateCounter: 0 }; }), { privateCounter: 0 });
  await d.ensure(ADDR, PSID, () => { n++; return { privateCounter: 9 }; });
  assert.equal(n, 1);
  assert.deepEqual(await get(), { privateCounter: 0 });
});
