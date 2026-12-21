import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADDR, PSID, Crash, makeChain, makeDevice, makeStorage, seed } from './harness.ts';
import { InDoubtError, StaleBundleError } from '../src/index.ts';

const stateOf = (d: any) => d.psp.forContract(ADDR).get(PSID);

test('normal call commits private state and journal seq', async () => {
  const chain = makeChain(); const st = makeStorage(); const d = makeDevice(chain, st); await seed(d.psp, 0);
  const r = await d.durable.callTx.increment();
  assert.equal(r.public.status, 'SucceedEntirely');
  assert.deepEqual(await stateOf(d), { n: 1 });
  const s = await d.durable.status(); assert.equal(s.seq, 1); assert.equal(s.pending, null);
  await d.durable.callTx.increment();
  assert.deepEqual(await stateOf(d), { n: 2 }); assert.equal(chain.counter, 2);
});

test('reload while call is pending: tx landed -> recovered and committed exactly once', async () => {
  const chain = makeChain(); const st = makeStorage(); const d1 = makeDevice(chain, st); await seed(d1.psp, 5);
  chain.onSubmit = async (id) => { chain.land(id); throw new Crash('page closed after node accepted'); };
  await assert.rejects(d1.durable.callTx.increment(), InDoubtError); // old page is gone; the stored state is still stale
  assert.deepEqual(await stateOf(d1), { n: 5 });
  chain.onSubmit = null;
  const d2 = makeDevice(chain, st); // reload: same storage, fresh objects
  const rep = await d2.durable.recover();
  assert.deepEqual(rep.settled.map((x) => x.outcome), ['committed']);
  assert.deepEqual(await stateOf(d2), { n: 6 });
  assert.equal(chain.counter, 1);
  assert.deepEqual((await d2.durable.recover()).settled, []); // second recover is a no-op
});

test('reload while proving (node never asked): entry discarded, state untouched, next call works', async () => {
  const chain = makeChain(); const st = makeStorage(); const d1 = makeDevice(chain, st, { retries: 0 }); await seed(d1.psp, 3);
  // simulate a crash during proving: journal written, then the process dies before submitTx -> write the journal by hand
  const j = d1.psp.forContract(ADDR);
  await j.set(`__dps_meta__:${PSID}`, { v: 1, seq: 0, parked: [], last: null, pending: { id: 'x', circuitId: 'increment', phase: 'prepared', base: 0, next: { n: 4 }, txIds: [], preparedAt: chain.clock, ttlMs: 600000 } });
  const d2 = makeDevice(chain, st);
  assert.deepEqual((await d2.durable.recover()).settled.map((x) => x.outcome), ['discarded']);
  assert.deepEqual(await stateOf(d2), { n: 3 });
  await d2.durable.callTx.increment(); assert.deepEqual(await stateOf(d2), { n: 4 });
});

test('cut connection after send: in doubt, further calls refused, later recovery commits', async () => {
  const chain = makeChain(); const st = makeStorage(); const d = makeDevice(chain, st); await seed(d.psp, 0);
  chain.offline = true; chain.onSubmit = async (id) => { chain.landed.set(id, { status: 'SucceedEntirely' }); chain.counter++; };
  await assert.rejects(d.durable.callTx.increment(), InDoubtError);
  assert.deepEqual(await stateOf(d), { n: 0 });
  await assert.rejects(d.durable.callTx.increment(), InDoubtError); // does not build on a state that may be stale
  assert.equal(chain.counter, 1);
  chain.offline = false; chain.onSubmit = null;
  assert.deepEqual((await d.durable.recover()).settled.map((x) => x.outcome), ['committed']);
  assert.deepEqual(await stateOf(d), { n: 1 });
  await d.durable.callTx.increment(); assert.deepEqual(await stateOf(d), { n: 2 }); assert.equal(chain.counter, 2);
});

test('tx not visible yet stays in doubt; after ttl+margin it is abandoned and state is kept', async () => {
  const chain = makeChain(); const st = makeStorage(); const d = makeDevice(chain, st); await seed(d.psp, 7);
  chain.nextStatus = 'pending';
  await assert.rejects(d.durable.callTx.increment(), InDoubtError);
  assert.equal((await d.durable.recover()).inDoubt?.phase, 'submitted');
  chain.clock += 600_000 + 5 * 60_000 + 1;
  assert.deepEqual((await d.durable.recover()).settled.map((x) => x.outcome), ['abandoned']);
  assert.deepEqual(await stateOf(d), { n: 7 });
  chain.nextStatus = 'SucceedEntirely';
  await d.durable.callTx.increment(); assert.deepEqual(await stateOf(d), { n: 8 });
});

test('FailFallible: TxFailedError carries the state, store unchanged, entry parked and adoptable', async () => {
  const chain = makeChain(); const st = makeStorage(); const d = makeDevice(chain, st); await seed(d.psp, 1);
  chain.nextStatus = 'FailFallible';
  const err: any = await d.durable.callTx.increment().catch((e) => e);
  assert.equal(err.code, 'MIDNIGHT_JS_C_TX_FAILED'); assert.deepEqual(err.privateState, { n: 2 });
  assert.deepEqual(await stateOf(d), { n: 1 });
  const s = await d.durable.status(); assert.equal(s.parked.length, 1); assert.equal(s.seq, 0);
  await d.durable.adoptParked(s.parked[0].id);
  assert.deepEqual(await stateOf(d), { n: 2 });
});

test('FailEntirely: nothing applied', async () => {
  const chain = makeChain(); const st = makeStorage(); const d = makeDevice(chain, st); await seed(d.psp, 1);
  chain.nextStatus = 'FailEntirely';
  await assert.rejects(d.durable.callTx.increment(), (e: any) => e.code === 'MIDNIGHT_JS_C_TX_FAILED');
  assert.deepEqual(await stateOf(d), { n: 1 }); assert.equal((await d.durable.status()).pending, null);
});

test('retry: proof/balance failures before submit are retried; state is not double-applied', async () => {
  const chain = makeChain(); const st = makeStorage(); const d = makeDevice(chain, st, { retries: 3 }); await seed(d.psp, 0);
  chain.failProve = 2;
  await d.durable.callTx.increment();
  assert.deepEqual(await stateOf(d), { n: 1 }); assert.equal(chain.counter, 1); assert.equal(chain.submitted.length, 1);
  chain.failProve = 5; const d2 = makeDevice(chain, st, { retries: 1 });
  await assert.rejects(d2.durable.callTx.increment(), /proof server unreachable/);
  assert.deepEqual(await stateOf(d2), { n: 1 }); assert.equal((await d2.durable.status()).pending, null);
});

test('crash between state write and journal clear is replayed idempotently', async () => {
  const chain = makeChain(); const st = makeStorage(); const d1 = makeDevice(chain, st); await seed(d1.psp, 10);
  // wrap set(): die on the 3rd write of the call's commit sequence (journal clear)
  const view = d1.psp.forContract(ADDR); const realSet = view.set.bind(view); let writes = 0;
  const orig = d1.psp.forContract.bind(d1.psp);
  d1.psp.forContract = (a: string) => { const v = orig(a); return Object.assign(Object.create(v), { set: async (id: string, s: any) => { if (id.startsWith('__dps_meta__') && s.pending === null && ++writes === 1) throw new Crash('power cut'); return realSet(id, s); } }); };
  await assert.rejects(d1.durable.callTx.increment(), Crash);
  assert.deepEqual(await stateOf(makeDevice(chain, st)), { n: 11 }); // state already applied...
  const d2 = makeDevice(chain, st);
  assert.equal((await d2.durable.status()).pending?.phase, 'landed'); // ...journal still says "landed, not cleared"
  assert.deepEqual((await d2.durable.recover()).settled.map((x) => x.outcome), ['committed']);
  assert.deepEqual(await stateOf(d2), { n: 11 }); assert.equal((await d2.durable.status()).seq, 1);
});

test('regenerate: empty store gets state rebuilt from keys', async () => {
  const chain = makeChain(); const st = makeStorage(); let calls = 0;
  const d = makeDevice(chain, st, { regenerate: () => { calls++; return { n: 40 }; } });
  await d.durable.callTx.increment();
  assert.equal(calls, 1); assert.deepEqual(await stateOf(d), { n: 41 });
});

test('device move: export/import carries state and the pending entry; stale bundle refused', async () => {
  const chain = makeChain(); const a = makeDevice(chain, makeStorage()); await seed(a.psp, 0);
  await a.durable.callTx.increment(); await a.durable.callTx.increment();
  chain.nextStatus = 'pending'; await assert.rejects(a.durable.callTx.increment(), InDoubtError); // 3rd call in flight at export time
  const bundle = await a.durable.exportBundle({ password: 'Export-Pass-Phrase-9#a' });
  chain.nextStatus = 'SucceedEntirely';
  const lastId = chain.submitted[chain.submitted.length - 1]; chain.land(lastId); // tx lands while moving
  const b = makeDevice(chain, makeStorage('other-account'));
  const res: any = await b.durable.importBundle(bundle, { password: 'Export-Pass-Phrase-9#a' });
  assert.deepEqual(res.recovered.settled.map((x: any) => x.outcome), ['committed']);
  assert.deepEqual(await stateOf(b), { n: 3 });
  await b.durable.callTx.increment(); assert.deepEqual(await stateOf(b), { n: 4 });
  // the old bundle (seq 2) must not overwrite device b (seq 4)
  const stale: any = await b.durable.importBundle(bundle, { password: 'Export-Pass-Phrase-9#a' }).catch((e) => e);
  assert.ok(stale instanceof StaleBundleError); assert.deepEqual([stale.localSeq, stale.incomingSeq], [4, 2]);
  assert.deepEqual(await stateOf(b), { n: 4 });
});

test('concurrent calls on one contract are serialized', async () => {
  const chain = makeChain(); const d = makeDevice(chain, makeStorage()); await seed(d.psp, 0);
  await Promise.all([d.durable.callTx.increment(), d.durable.callTx.increment(), d.durable.callTx.increment()]);
  assert.deepEqual(await stateOf(d), { n: 3 }); assert.equal(chain.counter, 3);
});

test('attachPrivateState does not clobber an existing state (findDeployedContract would)', async () => {
  const { attachPrivateState } = await import('../src/index.ts');
  const chain = makeChain(); const d = makeDevice(chain, makeStorage()); await seed(d.psp, 9);
  assert.deepEqual(await attachPrivateState(d.providers, ADDR, PSID, { n: 0 }), { privateStateId: PSID });
  const empty = makeDevice(chain, makeStorage());
  assert.deepEqual(await attachPrivateState(empty.providers, ADDR, PSID, { n: 0 }), { privateStateId: PSID, initialPrivateState: { n: 0 } });
});

test('forceResolve: user verdict settles a stuck call', async () => {
  const chain = makeChain(); const d = makeDevice(chain, makeStorage()); await seed(d.psp, 0);
  chain.nextStatus = 'pending';
  const err: any = await d.durable.callTx.increment().catch((e) => e);
  await d.durable.forceResolve(err.entry.id, 'discard');
  assert.deepEqual(await stateOf(d), { n: 0 }); assert.equal((await d.durable.status()).pending, null);
});
