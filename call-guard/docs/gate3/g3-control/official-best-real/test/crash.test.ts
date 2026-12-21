import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDurablePrivateState, pendingId } from '../src/index.ts';
import { ADDR, FakeChain, fakePipeline, level, providersFor, PSID } from './fakes.ts';

const child = join(import.meta.dirname, 'crash-child.ts');

function killedAt(crashAt: string) {
  const dir = mkdtempSync(join(tmpdir(), 'dps-crash-'));
  const chainFile = join(dir, 'chain.json');
  const chain = new FakeChain(chainFile);
  return { dir, chain, run: async () => {
    await level(dir).forContract(ADDR).set(PSID, { privateCounter: 7 });
    const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', child, dir, chainFile, crashAt], { encoding: 'utf8' });
    assert.equal(r.signal, 'SIGKILL', `child should die by SIGKILL, got ${r.status} ${r.stderr}`);
  } };
}

const recoverIn = (dir: string, chain: FakeChain) =>
  createDurablePrivateState(providersFor(level(dir), chain), { pipeline: fakePipeline, recoverWaitMs: 1500 }).recover(ADDR, PSID);

test('process SIGKILLed right after submitting: next process applies the state once the tx is final', async () => {
  const { dir, chain, run } = killedAt('afterSend');
  await run();
  assert.equal(chain.load().mempool.length, 1, 'tx reached the node');
  assert.equal(((await level(dir).forContract(ADDR).get(pendingId(PSID))) as { phase: string }).phase, 'sent');
  chain.mine();
  const out = await recoverIn(dir, chain);
  assert.equal(out.kind, 'applied');
  assert.deepEqual(await level(dir).forContract(ADDR).get(PSID), { privateCounter: 8 });
});

test('process SIGKILLed after journaling but before the node got it: next process resubmits and applies', async () => {
  const { dir, chain, run } = killedAt('beforeSend');
  await run();
  assert.equal(chain.load().mempool.length, 0);
  const t = setInterval(() => chain.mine(), 25);
  const out = await recoverIn(dir, chain);
  clearInterval(t);
  assert.equal(out.kind, 'applied');
  assert.equal(chain.included(), 1);
  assert.deepEqual(await level(dir).forContract(ADDR).get(PSID), { privateCounter: 8 });
});

test('process SIGKILLed while proving: next process discards, state unchanged', async () => {
  const { dir, chain, run } = killedAt('afterPrepared');
  await run();
  const out = await recoverIn(dir, chain);
  assert.equal(out.kind, 'unsent');
  assert.deepEqual(await level(dir).forContract(ADDR).get(PSID), { privateCounter: 7 });
  assert.equal(chain.included() + chain.load().mempool.length, 0);
});
