// Runs against the real local devnet indexer (devnet.yml, indexer-standalone 4.4). Skipped if it is not up.
// A contract call cannot be made here (no Compact compiler offline -> no ZK keys for a contract we can deploy),
// so this checks the one provider behaviour the guard's "not on chain yet" branch depends on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';

const http = 'http://127.0.0.1:8088/api/v4/graphql', ws = 'ws://127.0.0.1:8088/api/v4/graphql/ws';
const up = await fetch(http, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"query":"{__typename}"}' }).then((r) => r.ok, () => false);

test('devnet indexer: watchForTxData for an unknown id rejects with a WatchTimeoutError the guard recognises', { skip: !up }, async () => {
  const p = indexerPublicDataProvider(http, ws);
  const err: any = await p.watchForTxData('00'.repeat(32) as any, { maxWaitMs: 1500 }).catch((e) => e);
  console.log('devnet watchForTxData ->', err?.name, err?.code);
  assert.ok(err?.name === 'WatchTimeoutError' || err?.code === 'MIDNIGHT_JS_WATCH_TIMEOUT');
});

test('devnet indexer + guard: a journaled-but-unseen tx id stays pending, then is discarded after the TTL', { skip: !up }, async () => {
  const { Chain, makeRig, tmp, PSID } = await import('./harness.ts');
  const chain = new Chain(); await chain.init();
  const real = indexerPublicDataProvider(http, ws);
  let hit = false;
  const dead = makeRig(tmp(), chain, { beforeSubmitSent: () => { hit = true; return 'hang'; } }, { identify: () => 'ab'.repeat(32) });
  await dead.seed(); dead.contract.callTx.increment().catch(() => {});
  for (let i = 0; i < 200 && !hit; i++) await new Promise((r) => setTimeout(r, 5));
  const r2 = makeRig(dead.dir, chain, {}, { identify: () => 'ab'.repeat(32), publicDataProvider: real as any, lookupMs: 1500 });
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'pending');
  chain.clock += (600 + 60) * 1000 + 1;
  assert.equal((await r2.guard.recover([PSID]))[PSID].outcome, 'discarded');
  console.log('devnet guard recovery: pending -> discarded after TTL (real indexer lookup)');
});
