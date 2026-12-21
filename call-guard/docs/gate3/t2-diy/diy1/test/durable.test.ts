import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { TxFailedError } from '@midnightntwrk/midnight-js-contracts';
import { PendingTxError, TxExpiredError } from '../src/index.ts';
import { FakeChain } from './fake-chain.ts';
import { ADDR, PSID, newDir, openProfile } from './helpers.ts';

const setup = async (knobs = {}) => {
  const dir = newDir();
  const chain = new FakeChain(join(dir, 'chain.json'));
  const p = openProfile(dir, chain, knobs);
  await p.psp.forContract(ADDR).set(PSID, { privateCounter: 0 });
  return { dir, chain, ...p };
};
const autoMine = (chain: FakeChain) => {
  const t = setInterval(() => chain.mine(), 20);
  return () => clearInterval(t);
};

test('normal call: state applied, journal cleared', async () => {
  const { chain, durable } = await setup();
  const stop = autoMine(chain);
  const r = await durable.call('increment');
  stop();
  assert.equal(r.status, 'applied');
  assert.deepEqual(await durable.getState(), { privateCounter: 1 });
  assert.equal(await durable.pending(), null);
});

test('reload while a call is pending: nothing lost, recover() applies it', async () => {
  const { dir, chain, durable } = await setup();
  await assert.rejects(durable.call('increment'), PendingTxError); // not mined within watchTimeout
  assert.deepEqual(await durable.getState(), { privateCounter: 0 }, 'no speculative state stored');
  assert.equal((await durable.pending())?.phase, 'submitted');
  // "reload": brand-new provider + durable instance over the same storage
  const again = openProfile(dir, chain).durable;
  chain.mine();
  const r = await again.recover();
  assert.equal(r.status, 'applied');
  assert.deepEqual(await again.getState(), { privateCounter: 1 });
  assert.equal(await again.pending(), null);
  assert.equal(chain.load().submits >= 1, true);
});

test('new call after reload first resolves the old pending call (no stale-state call)', async () => {
  const { dir, chain, durable } = await setup();
  await assert.rejects(durable.call('increment'), PendingTxError);
  const again = openProfile(dir, chain).durable;
  await assert.rejects(again.call('increment'), PendingTxError, 'blocked while old tx unresolved');
  const stop = autoMine(chain);
  await again.call('increment');
  stop();
  assert.deepEqual(await again.getState(), { privateCounter: 2 });
});

for (const where of ['after-accept', 'before-node'] as const) {
  test(`process killed right after submit (${where}): recovered on next start`, async () => {
    const { dir, chain, psp } = await setup();
    const res = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', join(import.meta.dirname, 'crash-child.ts'), dir, chain.file, where], { encoding: 'utf8' });
    assert.equal(res.signal, 'SIGKILL', res.stderr);
    await psp.forContract(ADDR).get(PSID); // provider still usable
    const fresh = openProfile(dir, chain).durable;
    const j = await fresh.pending();
    assert.equal(j?.phase, 'submitting');
    if (where === 'before-node') assert.equal(chain.load().pool.length, 0, 'node never got it');
    const first = await fresh.recover(); // resubmits from journaled bytes if the node lacks it
    assert.equal(first.status, 'pending');
    assert.equal(chain.load().pool.length, 1, 'exactly one tx in the pool');
    chain.mine();
    const r = await fresh.recover();
    assert.equal(r.status, 'applied');
    assert.deepEqual(await fresh.getState(), { privateCounter: 1 });
  });
}

test('connection cut, response lost (node has tx): call settles it', async () => {
  const { chain, durable } = await setup({ submitMode: 'lost-response' });
  const stop = autoMine(chain);
  const r = await durable.call('increment');
  stop();
  assert.equal(r.status, 'applied');
  assert.deepEqual(await durable.getState(), { privateCounter: 1 });
});

test('connection cut, request lost: retry resubmits the same tx later', async () => {
  const { dir, chain, durable } = await setup({ submitMode: 'lost-request' });
  await assert.rejects(durable.call('increment'), PendingTxError);
  assert.equal(chain.load().pool.length, 0);
  const online = openProfile(dir, chain).durable; // connection back
  assert.equal((await online.recover()).status, 'pending');
  chain.mine();
  assert.equal((await online.recover()).status, 'applied');
  assert.deepEqual(await online.getState(), { privateCounter: 1 });
});

test('node drops mempool: recover resubmits, applied once', async () => {
  const { dir, chain, durable } = await setup();
  await assert.rejects(durable.call('increment'), PendingTxError);
  chain.dropMempool();
  const d = openProfile(dir, chain).durable;
  assert.equal((await d.recover()).status, 'pending');
  chain.mine();
  assert.equal((await d.recover()).status, 'applied');
  assert.deepEqual(await d.getState(), { privateCounter: 1 });
});

test('tx never lands before TTL: expired, old state kept', async () => {
  let t = 1_000_000;
  const dir = newDir();
  const chain = new FakeChain(join(dir, 'chain.json'));
  const p = openProfile(dir, chain, { submitMode: 'lost-request' }, { now: () => t });
  await p.psp.forContract(ADDR).set(PSID, { privateCounter: 5 });
  await assert.rejects(p.durable.call('increment'), PendingTxError);
  t += 61_000 + 100; // past ttlSeconds + grace
  const d = openProfile(dir, chain, { submitMode: 'lost-request' }, { now: () => t }).durable;
  assert.equal((await d.recover()).status, 'expired');
  assert.deepEqual(await d.getState(), { privateCounter: 5 });
  assert.equal(await d.pending(), null);
  await assert.rejects(d.call('increment'), PendingTxError); // still offline; new call journals again
});

test('fallible failure: TxFailedError carries computed state, stored state unchanged', async () => {
  const { chain, durable } = await setup();
  chain.set({ nextStatus: 'FailFallible' });
  const stop = autoMine(chain);
  const err = await durable.call('increment').catch((e) => e);
  stop();
  assert.ok(err instanceof TxFailedError, String(err));
  assert.deepEqual((err as TxFailedError).privateState, { privateCounter: 1 });
  assert.deepEqual(await durable.getState(), { privateCounter: 0 });
  assert.equal(await durable.pending(), null);
});

test('proof failure: error rethrown, journal cleared, state unchanged', async () => {
  const { durable } = await setup({ proveFails: true });
  await assert.rejects(durable.call('increment'), /proof server/);
  assert.equal(await durable.pending(), null);
  assert.deepEqual(await durable.getState(), { privateCounter: 0 });
});

test('concurrent calls are serialized (each computed from the previous)', async () => {
  const { chain, durable } = await setup();
  const stop = autoMine(chain);
  await Promise.all([durable.call('increment'), durable.call('increment'), durable.call('increment')]);
  stop();
  assert.deepEqual(await durable.getState(), { privateCounter: 3 });
});

test('move to another device: backup with a pending tx is resolved on the new device', async () => {
  const { chain, durable } = await setup();
  const stop = autoMine(chain);
  await durable.call('increment');
  stop();
  await assert.rejects(durable.call('increment'), PendingTxError);
  const backup = JSON.parse(JSON.stringify(await durable.exportBackup('Bq8#zT4w-Vn2kXp7')));
  const other = openProfile(newDir(), chain); // different profile dir = different device
  assert.equal(await other.durable.getState(), null);
  chain.mine();
  const r = await other.durable.importBackup(backup, 'Bq8#zT4w-Vn2kXp7');
  assert.equal(r.status, 'applied');
  assert.deepEqual(await other.durable.getState(), { privateCounter: 2 });
  await assert.rejects(other.durable.importBackup(backup, 'Wr0ng#Pw-Qz7xLk3m'));
});

test('regenerate hook rebuilds missing state', async () => {
  const dir = newDir();
  const chain = new FakeChain(join(dir, 'chain.json'));
  const d = openProfile(dir, chain, {}, { regenerate: () => ({ privateCounter: 0 }) }).durable;
  assert.equal((await d.recover()).status, 'regenerated');
  assert.deepEqual(await d.getState(), { privateCounter: 0 });
});

test('journal is stored encrypted inside the Level provider (not plaintext on disk)', async () => {
  const { dir, durable } = await setup();
  await assert.rejects(durable.call('increment'), PendingTxError);
  const out = spawnSync('grep', ['-r', '-l', 'privateCounter', join(dir, 'level-db')], { encoding: 'utf8' });
  assert.equal(out.stdout.trim(), '');
});

test('node refuses the first submission as invalid: error rethrown, journal cleared, not blocked', async () => {
  const dir = newDir();
  const chain = new FakeChain(join(dir, 'chain.json'));
  const p = openProfile(dir, chain, {
    beforeNode: () => {
      throw new Error('submitTx rejected', { cause: Object.assign(new Error('Transaction is invalid'), { name: 'TransactionInvalidError' }) });
    },
  });
  await p.psp.forContract(ADDR).set(PSID, { privateCounter: 0 });
  await assert.rejects(p.durable.call('increment'), /submitTx rejected/);
  assert.equal(await p.durable.pending(), null);
  assert.deepEqual(await p.durable.getState(), { privateCounter: 0 });
});
