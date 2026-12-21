import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TxFailedError } from '@midnightntwrk/midnight-js-contracts';
import { createDurablePrivateState, createLocalLock, exportBundle, importBundle, pendingId, PendingCallError } from '../src/index.ts';
import type { DurableOptions } from '../src/index.ts';
import { ADDR, FakeChain, fakePipeline, level, providersFor, PSID, type PS } from './fakes.ts';

const dir = () => mkdtempSync(join(tmpdir(), 'dps-'));
const opts = (extra: DurableOptions = {}): DurableOptions => ({
  pipeline: fakePipeline,
  recoverWaitMs: 300,
  retry: { attempts: 3, waitMs: 600 },
  lock: createLocalLock(), // each page/device has its own; a dead page's locks die with it
  ...extra,
});
const never = () => new Promise<void>(() => {});
const callOpts = { compiledContract: {}, contractAddress: ADDR, circuitId: 'increment', privateStateId: PSID };

/** A device: its own Level directory, opened fresh each time (= page load). */
function device(d: string, chain: FakeChain, extra?: DurableOptions, password?: string) {
  const psp = level(d, password);
  return { psp, durable: createDurablePrivateState(providersFor(psp, chain), opts(extra)) };
}
async function seed(d: string, chain: FakeChain, n = 0) {
  await level(d).forContract(ADDR).set(PSID, { privateCounter: n });
}
const stateOf = async (d: string, password?: string) => (await level(d, password).forContract(ADDR).get(PSID)) as PS | null;
const pendingOf = async (d: string, password?: string) => level(d, password).forContract(ADDR).get(pendingId(PSID));
function miner(chain: FakeChain) {
  const t = setInterval(() => chain.mine(), 25);
  return () => clearInterval(t);
}

test('normal call: state advances, nothing left pending', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  const stop = miner(chain);
  const out = await device(d, chain).durable.call(callOpts);
  stop();
  assert.equal(out.recovered.kind, 'none');
  assert.deepEqual(await stateOf(d), { privateCounter: 1 });
  assert.equal(await pendingOf(d), null);
  assert.equal(chain.included(), 1);
});

test('page reload while the call waits for finalization: state is kept and applied after reload', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  // Page 1: the call is sent, then the page goes away (the promise never continues).
  void device(d, chain, { onStep: (s) => (s === 'afterSend' ? never() : undefined) }).durable.call(callOpts);
  while ((await pendingOf(d)) === null || chain.load().mempool.length === 0) await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(await stateOf(d), { privateCounter: 0 }, 'not applied before finalization');
  chain.mine();
  // Page 2: fresh provider instance on the same store.
  const out = await device(d, chain).durable.recover(ADDR, PSID);
  assert.equal(out.kind, 'applied');
  assert.deepEqual(await stateOf(d), { privateCounter: 1 });
  assert.equal(await pendingOf(d), null);
  // and the next call builds on it
  const stop = miner(chain);
  await device(d, chain).durable.call(callOpts);
  stop();
  assert.deepEqual(await stateOf(d), { privateCounter: 2 });
});

test('reload while still unmined: recover says pending, next call is refused, state untouched', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  void device(d, chain, { onStep: (s) => (s === 'afterSend' ? never() : undefined) }).durable.call(callOpts);
  while (chain.load().mempool.length === 0) await new Promise((r) => setTimeout(r, 10));
  const page2 = device(d, chain).durable;
  assert.equal((await page2.recover(ADDR, PSID)).kind, 'pending');
  await assert.rejects(page2.call(callOpts), PendingCallError);
  assert.deepEqual(await stateOf(d), { privateCounter: 0 });
  chain.mine();
  assert.equal((await page2.recover(ADDR, PSID)).kind, 'applied');
  assert.deepEqual(await stateOf(d), { privateCounter: 1 });
});

test('crash after journaling, before the node got it: recovery resubmits the same bytes', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  void device(d, chain, { onStep: (s) => (s === 'beforeSend' ? never() : undefined) }).durable.call(callOpts);
  while ((await pendingOf(d)) === null || (await pendingOf(d) as { phase: string }).phase !== 'sent') {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(chain.load().mempool.length, 0, 'node never saw it');
  const stop = miner(chain);
  const out = await device(d, chain).durable.recover(ADDR, PSID);
  stop();
  assert.equal(out.kind, 'applied');
  assert.equal(chain.included(), 1);
  assert.deepEqual(await stateOf(d), { privateCounter: 1 });
});

test('crash while proving (before anything was sent): recovery discards, nothing changed', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  void device(d, chain, { onStep: (s) => (s === 'afterPrepared' ? never() : undefined) }).durable.call(callOpts);
  while ((await pendingOf(d)) === null) await new Promise((r) => setTimeout(r, 10));
  const out = await device(d, chain).durable.recover(ADDR, PSID);
  assert.equal(out.kind, 'unsent');
  assert.deepEqual(await stateOf(d), { privateCounter: 0 });
  assert.equal(chain.submits, 0);
});

test('cut connection, reply lost after delivery: call still resolves, exactly one tx on chain', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  chain.update((c) => (c.loseReplyNext = 1));
  const stop = miner(chain);
  const out = await device(d, chain).durable.call(callOpts);
  stop();
  assert.ok(out.txId);
  assert.equal(chain.included(), 1);
  assert.deepEqual(await stateOf(d), { privateCounter: 1 });
});

test('cut connection before delivery: identical bytes are retried, applied once', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  chain.update((c) => (c.rejectNext = 2));
  const stop = miner(chain);
  await device(d, chain).durable.call(callOpts);
  stop();
  assert.equal(chain.included(), 1);
  assert.deepEqual(await stateOf(d), { privateCounter: 1 });
  assert.equal(await pendingOf(d), null);
});

test('sent but never included until past its TTL: expired, state unchanged, next call works', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  let t = Date.now();
  const now = () => t;
  void device(d, chain, { now, onStep: (s) => (s === 'afterSend' ? never() : undefined) }).durable.call(callOpts);
  while (chain.load().mempool.length === 0) await new Promise((r) => setTimeout(r, 10));
  chain.dropMempool();
  t += 60_000 + 120_000 + 1; // ttlSeconds 60 + default skew
  const page2 = device(d, chain, { now }).durable;
  assert.equal((await page2.recover(ADDR, PSID)).kind, 'expired');
  assert.deepEqual(await stateOf(d), { privateCounter: 0 });
  const stop = miner(chain);
  await page2.call(callOpts);
  stop();
  assert.deepEqual(await stateOf(d), { privateCounter: 1 });
});

test('past the deadline but the indexer lags behind it: kept pending, never discarded', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  let t = Date.now();
  const now = () => t;
  void device(d, chain, { now, onStep: (s) => (s === 'afterSend' ? never() : undefined) }).durable.call(callOpts);
  while (chain.load().mempool.length === 0) await new Promise((r) => setTimeout(r, 10));
  const sentAt = t;
  t += 60_000 + 120_000 + 1;
  let indexed = sentAt; // indexer stuck at the block of the send
  const page2 = device(d, chain, { now, indexedChainTime: async () => indexed }).durable;
  assert.equal((await page2.recover(ADDR, PSID)).kind, 'pending');
  chain.mine(); // it had landed all along; the indexer catches up
  indexed = t;
  assert.equal((await page2.recover(ADDR, PSID)).kind, 'applied');
  assert.deepEqual(await stateOf(d), { privateCounter: 1 });
});

test('chain records failure: official TxFailedError carries the next private state, store keeps the old one', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain, 5);
  chain.update((c) => (c.failNext = 'FailEntirely'));
  const stop = miner(chain);
  const err = await device(d, chain).durable.call(callOpts).catch((e: unknown) => e);
  stop();
  assert.ok(err instanceof TxFailedError, `${(err as Error)?.name}: ${(err as Error)?.message} ${(err as Error)?.stack}`);
  assert.deepEqual((err as TxFailedError).privateState, { privateCounter: 6 });
  assert.deepEqual(await stateOf(d), { privateCounter: 5 });
  assert.equal(await pendingOf(d), null);
});

test('FailFallible with onFailFallible=apply stores the next state', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain, 1);
  chain.update((c) => (c.failNext = 'FailFallible'));
  const stop = miner(chain);
  await device(d, chain, { onFailFallible: 'apply' }).durable.call(callOpts);
  stop();
  assert.deepEqual(await stateOf(d), { privateCounter: 2 });
});

test('two concurrent calls on one private state are serialized (no lost update)', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  const stop = miner(chain);
  const { durable } = device(d, chain);
  await Promise.all([durable.call(callOpts), durable.call(callOpts), durable.call(callOpts)]);
  stop();
  assert.deepEqual(await stateOf(d), { privateCounter: 3 });
  assert.equal(chain.included(), 3);
});

test('move to another device/profile, with a call in flight: export, import, recover there', async () => {
  const a = dir();
  const b = dir();
  const chain = new FakeChain();
  await seed(a, chain, 41);
  await level(a).setSigningKey(ADDR, 'cd'.repeat(32) as never);
  void device(a, chain, { onStep: (s) => (s === 'afterSend' ? never() : undefined) }).durable.call(callOpts);
  while (chain.load().mempool.length === 0) await new Promise((r) => setTimeout(r, 10));
  const transfer = 'Tran$fer-Pa55word-Zq';
  const bundle = await exportBundle(level(a), ADDR, { password: transfer });
  const json = JSON.stringify(bundle); // what goes through a file / QR / sync service
  const otherPassword = 'Dev1ce-B-Other-Pa$$w0rd';
  const res = await importBundle(level(b, otherPassword, 'acct-b'), JSON.parse(json), { password: transfer });
  assert.equal(res.states.imported, 2, 'state + in-flight record');
  assert.equal(res.signingKeys?.imported, 1);
  chain.mine();
  const pspB = level(b, otherPassword, 'acct-b');
  const out = await createDurablePrivateState(providersFor(pspB, chain), opts()).recover(ADDR, PSID);
  assert.equal(out.kind, 'applied');
  assert.deepEqual(await pspB.forContract(ADDR).get(PSID), { privateCounter: 42 });
  assert.deepEqual(await pspB.getSigningKey(ADDR), { tag: 'schnorr', value: 'cd'.repeat(32) });
  await assert.rejects(
    importBundle(level(b, otherPassword, 'acct-b'), JSON.parse(json), { password: transfer }),
    /conflict/i,
    'default strategy never silently overwrites',
  );
});

test('wrong transfer password is refused', async () => {
  const a = dir();
  const chain = new FakeChain();
  await seed(a, chain, 3);
  const bundle = await exportBundle(level(a), ADDR, { password: 'Tran$fer-Pa55word-Zq' });
  await assert.rejects(importBundle(level(dir()), bundle, { password: 'Wr0ng-Pa$$word-Kkk' }));
});

test('new device without import: regenerate from keys, then call', async () => {
  const d = dir();
  const chain = new FakeChain();
  const stop = miner(chain);
  const { durable } = device(d, chain, { regenerate: () => ({ privateCounter: 100 }) });
  await durable.call(callOpts);
  stop();
  assert.deepEqual(await stateOf(d), { privateCounter: 101 });
});

test('crash between storing the new state and clearing the record: recovery is idempotent', async () => {
  const d = dir();
  const chain = new FakeChain();
  await seed(d, chain);
  const stop = miner(chain);
  let crashed = false;
  void device(d, chain, {
    onStep: async (s) => {
      if (s === 'beforeApply' && !crashed) {
        crashed = true;
        await level(d).forContract(ADDR).set(PSID, { privateCounter: 1 }); // the set happened...
        return never(); // ...and then the page died before the record was removed
      }
    },
  }).durable.call(callOpts);
  while (!crashed) await new Promise((r) => setTimeout(r, 10));
  const out = await device(d, chain).durable.recover(ADDR, PSID);
  stop();
  assert.equal(out.kind, 'applied');
  assert.deepEqual(await stateOf(d), { privateCounter: 1 }, 'not applied twice');
  assert.equal(await pendingOf(d), null);
});
