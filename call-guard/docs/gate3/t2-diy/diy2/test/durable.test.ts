import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  durablePrivateState,
  CallFailedError,
  CallNotIncludedError,
  PendingCallError,
  StateConflictError,
  journalKey,
} from '../src/index.ts';
import { ADDR, PSID, FakeChain, fakeDeps, identifiersOf, memoryPrivateStateProvider, never, pageLock, type PS } from './helpers.ts';

const TTL_S = 0.2; // tx TTL 200 ms so expiry paths run fast
const GRACE = 100;

function page(chain: FakeChain, store: Map<string, unknown>, deps = fakeDeps(), extra: Record<string, unknown> = {}) {
  const privateStateProvider = memoryPrivateStateProvider(store);
  const providers = {
    privateStateProvider,
    publicDataProvider: chain.publicDataProvider(),
    midnightProvider: chain.midnightProvider(),
    config: { ttlSeconds: TTL_S },
  };
  const d = durablePrivateState<PS>({
    providers,
    compiledContract: {},
    contractAddress: ADDR,
    privateStateId: PSID,
    deps,
    identifiersOf,
    graceMs: GRACE,
    lock: pageLock(),
    ...extra,
  });
  return { d, view: privateStateProvider.forContract(ADDR) };
}

async function seeded(chain = new FakeChain()) {
  const store = new Map<string, unknown>();
  await memoryPrivateStateProvider(store).forContract(ADDR).set(PSID, { privateCounter: 0 });
  return { chain, store };
}

/** Includes every mempool tx as soon as it appears. */
function autoMine(chain: FakeChain, status = 'SucceedEntirely') {
  const t = setInterval(() => [...chain.mempool.keys()].forEach((id) => chain.include(id, status)), 2);
  return () => clearInterval(t);
}

test('normal call stores the next private state and leaves no journal', async () => {
  const { chain, store } = await seeded();
  const stop = autoMine(chain);
  const { d, view } = page(chain, store);
  const r = await d.call('increment');
  stop();
  assert.equal(r.recovered, false);
  assert.deepEqual(await view.get(PSID), { privateCounter: 1 });
  assert.equal(await view.get(journalKey(PSID)), null);
});

test('reload while the tx is pending: the new page applies the next state once it lands', async () => {
  const { chain, store } = await seeded();
  const p1 = page(chain, store, fakeDeps({ afterSend: () => never() })); // page 1 dies while waiting
  void p1.d.call('increment');
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(chain.mempool.size, 1, 'tx reached the node');
  assert.deepEqual(await p1.view.get(PSID), { privateCounter: 0 }, 'not applied before final');
  const pend = await p1.d.pending();
  assert.equal(pend?.phase, 'submitted');

  const p2 = page(chain, store); // reload
  const [txId] = chain.mempool.keys();
  setTimeout(() => chain.include(txId), 20);
  const out = await p2.d.recover();
  assert.equal(out.status, 'applied');
  assert.deepEqual(await p2.view.get(PSID), { privateCounter: 1 });
  assert.equal(await p2.d.pending(), null);
});

test('reload while pending, tx finished as a failure: private state stays as it was', async () => {
  const { chain, store } = await seeded();
  void page(chain, store, fakeDeps({ afterSend: () => never() })).d.call('increment');
  await new Promise((r) => setTimeout(r, 30));
  chain.include([...chain.mempool.keys()][0], 'FailFallible');
  const p2 = page(chain, store);
  const out = await p2.d.recover();
  assert.equal(out.status, 'failed');
  assert.deepEqual(await p2.view.get(PSID), { privateCounter: 0 });
  assert.equal(await p2.d.pending(), null);
});

test('crash after journaling but the tx never lands: expires after TTL+grace, state unchanged', async () => {
  const { chain, store } = await seeded();
  void page(chain, store, fakeDeps({ afterSend: () => never() })).d.call('increment');
  await new Promise((r) => setTimeout(r, 30));
  chain.mempool.clear(); // dropped by the node
  const p2 = page(chain, store);
  const early = await p2.d.recover({ maxWaitMs: 20 });
  assert.equal(early.status, 'pending', 'before the deadline it is undecided');
  const out = await p2.d.recover();
  assert.equal(out.status, 'expired');
  assert.deepEqual(await p2.view.get(PSID), { privateCounter: 0 });
  // and the next call works on the old state
  const stop = autoMine(chain);
  await p2.d.call('increment');
  stop();
  assert.deepEqual(await p2.view.get(PSID), { privateCounter: 1 });
});

test('connection cut after send: call reports pending, nothing lost, later recover applies', async () => {
  const { chain, store } = await seeded();
  let cut = true;
  const deps = fakeDeps({ afterSend: () => { if (cut) { cut = false; chain.networkDown = true; } } });
  const p = page(chain, store, deps, { recoverWaitMs: 50 });
  await assert.rejects(p.d.call('increment'), PendingCallError);
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 0 });
  // a second call is refused while the first is undecided
  await assert.rejects(p.d.call('increment'), PendingCallError);
  chain.networkDown = false;
  chain.include([...chain.mempool.keys()][0]);
  assert.equal((await p.d.recover()).status, 'applied');
  const stop = autoMine(chain);
  await p.d.call('increment');
  stop();
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 2 }, 'second call built on the recovered state');
});

test('interrupted wait inside call() settles in the same call when the chain answers', async () => {
  const { chain, store } = await seeded();
  let first = true;
  const deps = fakeDeps({
    afterSend: (id) => {
      if (first) {
        first = false;
        setTimeout(() => chain.include(id), 20);
        throw new Error('websocket closed');
      }
    },
  });
  const p = page(chain, store, deps);
  const r = await p.d.call('increment');
  assert.equal(r.recovered, true);
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 1 });
});

test('retry only before anything was sent', async () => {
  const { chain, store } = await seeded();
  let fails = 2;
  const stop = autoMine(chain);
  const p = page(chain, store, fakeDeps({ failProve: () => fails-- > 0 }), { retry: { attempts: 3, delayMs: 1 } });
  await p.d.call('increment');
  stop();
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 1 });
  assert.equal(chain.included.size, 1, 'exactly one tx');
});

test('failure without retry leaves state and journal untouched', async () => {
  const { chain, store } = await seeded();
  const p = page(chain, store, fakeDeps({ failProve: () => true }));
  await assert.rejects(p.d.call('increment'), /proof server/);
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 0 });
  assert.equal(await p.d.pending(), null);
});

test('final non-success status: CallFailedError carries the computed state, stored state unchanged', async () => {
  const { chain, store } = await seeded();
  const stop = autoMine(chain, 'FailFallible');
  const p = page(chain, store);
  const e = await p.d.call('increment').catch((x) => x);
  stop();
  assert.ok(e instanceof CallFailedError);
  assert.deepEqual(e.computedPrivateState, { privateCounter: 1 });
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 0 });
});

test('node drops the tx during a live call: CallNotIncludedError after the deadline', async () => {
  const { chain, store } = await seeded();
  const p = page(chain, store, fakeDeps({ afterSend: () => { chain.mempool.clear(); throw new Error('ws closed'); } }));
  await assert.rejects(p.d.call('increment'), CallNotIncludedError);
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 0 });
});

test('move to another device with a pending call: export, import elsewhere, recover', async () => {
  const { chain, store } = await seeded();
  const a = page(chain, store, fakeDeps({ afterSend: () => never() }));
  void a.d.call('increment');
  await new Promise((r) => setTimeout(r, 30));
  const backup = await page(chain, store).d.exportBackup('correct horse battery staple');

  const storeB = new Map<string, unknown>();
  const b = page(chain, storeB);
  chain.include([...chain.mempool.keys()][0]);
  const out = await b.d.importBackup(backup, 'correct horse battery staple');
  assert.equal(out.status, 'applied');
  assert.deepEqual(await b.view.get(PSID), { privateCounter: 1 });
  await assert.rejects(b.d.importBackup(backup, 'wrong password!!'), /Decryption/);
});

test('crash between set(next) and journal clear: recovery is idempotent', async () => {
  const { chain, store } = await seeded();
  void page(chain, store, fakeDeps({ afterSend: () => never() })).d.call('increment');
  await new Promise((r) => setTimeout(r, 30));
  chain.include([...chain.mempool.keys()][0]);
  const p = page(chain, store);
  await p.view.set(PSID, { privateCounter: 1 }); // as if set() ran and the page died before clear()
  assert.equal((await p.d.recover()).status, 'applied');
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 1 });
});

test('another writer changed the state under a pending call: refuse, keep journal', async () => {
  const { chain, store } = await seeded();
  void page(chain, store, fakeDeps({ afterSend: () => never() })).d.call('increment');
  await new Promise((r) => setTimeout(r, 30));
  chain.include([...chain.mempool.keys()][0]);
  const p = page(chain, store);
  await p.view.set(PSID, { privateCounter: 41 });
  await assert.rejects(p.d.recover(), StateConflictError);
  assert.notEqual(await p.d.pending(), null);
});

test('no stored state: regenerate() builds it before the call', async () => {
  const chain = new FakeChain();
  const store = new Map<string, unknown>();
  const stop = autoMine(chain);
  const p = page(chain, store, fakeDeps(), { regenerate: () => ({ privateCounter: 10 }) });
  await p.d.call('increment');
  stop();
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 11 });
});

test('two calls at once on one page run one after another', async () => {
  const { chain, store } = await seeded();
  const stop = autoMine(chain);
  const p = page(chain, store);
  await Promise.all([p.d.call('increment'), p.d.call('increment'), p.d.call('increment')]);
  stop();
  assert.deepEqual(await p.view.get(PSID), { privateCounter: 3 });
});
