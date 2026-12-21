// flow driver rules with a scripted guard (no chain): sends only through guard.callTx and only on retry rows,
// waits never send, a person's verdict stops resume() from sending, budgets hold, one intent per key.
// node test/flow.run.ts
import assert from 'node:assert/strict';
import { NotSentError, CallNotStoredError, stateHash, type SettleResult } from '../src/index.ts';
import { createFlow, MemoryIntentStore, type GuardLike, type FlowStep } from '../flow/index.ts';

const entry = { key: 'k', id: 'e1', contractAddress: 'c1', privateStateId: 'ps', circuitId: 'inc', phase: 'submitted' as const, owner: { host: 'h', pid: 1, run: 'r' }, createdAt: 'x', updatedAt: 'x' };
const ok = { txId: 'aa', status: 'SucceedEntirely', journal: 'removed', cleanup: [], result: [], private: { result: [], nextPrivateState: {} }, public: { txId: 'aa', status: 'SucceedEntirely' } } as any;
type Script = { calls: (() => Promise<any>)[]; recs: (() => Promise<SettleResult[]>)[] };
function setup(s: Script, state: { v: unknown }, o: { maxRetries?: number; maxWaits?: number } = {}) {
  const log: string[] = [];
  let calls = 0, recs = 0;
  const guard: GuardLike = {
    callTx: async () => { log.push('callTx'); const f = s.calls[calls++]; if (!f) throw new Error('unexpected callTx'); return f(); },
    reconcile: async () => { log.push('reconcile'); const f = s.recs[recs++]; if (!f) throw new Error('unexpected reconcile'); return f(); },
  };
  const intents = new MemoryIntentStore();
  const steps: FlowStep[] = [];
  const flow = createFlow({ guard, intents, readState: async () => state.v, sleep: async (ms) => { log.push(`sleep ${ms}`); }, onStep: (x) => steps.push(x), ...o });
  return { flow, log, intents, steps };
}
const row = (outcome: SettleResult['outcome'], extra: Partial<SettleResult> = {}): SettleResult[] => [{ key: '', entry: { id: 'e1' } as any, outcome, detail: 'd', ms: 1, journal: 'kept', ...extra }];
const opts = { contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc' };
let n = 0;
const t = async (name: string, f: () => Promise<void>) => { await f(); n++; console.log(`ok  ${name}`); };

await t('not sent twice, then stored: 3 sends, all through callTx', async () => {
  const st = { v: null };
  const { flow, log, intents } = setup({ calls: [async () => { throw new NotSentError('x'); }, async () => { throw new NotSentError('y'); }, async () => ok], recs: [] }, st);
  const r = await flow.call(opts);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 3); assert.deepEqual(log, ['callTx', 'callTx', 'callTx']);
  assert.equal(await intents.get(flow.keyFor('C1', 'ps')), null);
});
await t('retry budget: maxRetries=2 -> 3 sends, then not-sent (intent kept)', async () => {
  const ns = async () => { throw new NotSentError('x'); };
  const { flow, intents } = setup({ calls: [ns, ns, ns], recs: [] }, { v: null });
  const r = await flow.call(opts);
  assert.equal(r.status, 'not-sent'); assert.equal(r.sends, 3); assert.ok(await intents.get(flow.keyFor('C1', 'ps')));
});
await t('pending: never sends again; waits, reconciles, stored -> done', async () => {
  const key = keyOfFlow();
  const { flow, log } = setup({ calls: [async () => { throw new CallNotStoredError(entry, 'pending', 'not yet', 7_000); }], recs: [async () => row('pending', { key, retryAfterMs: 3_000 }), async () => row('stored', { key })] }, { v: null });
  const r = await flow.call(opts);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 1);
  assert.deepEqual(log, ['callTx', 'sleep 7000', 'reconcile', 'sleep 3000', 'reconcile']);
});
await t('wait budget: offline x4 -> status wait after 3 waits, one send', async () => {
  const key = keyOfFlow();
  const { flow, log } = setup({ calls: [async () => { throw new Error('ECONNRESET'); }], recs: [async () => row('offline', { key }), async () => row('offline', { key }), async () => row('offline', { key })] }, { v: null });
  const r = await flow.call(opts);
  assert.equal(r.status, 'wait'); assert.equal(r.sends, 1); assert.equal(log.filter((x) => x === 'callTx').length, 1);
});
await t('dropped from reconcile -> send again through callTx', async () => {
  const key = keyOfFlow();
  const { flow, log } = setup({ calls: [async () => { throw new CallNotStoredError(entry, 'offline', 'no answer'); }, async () => ok], recs: [async () => row('dropped', { key, journal: 'removed' })] }, { v: null });
  const r = await flow.call(opts);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 2); assert.deepEqual(log.filter((x) => x !== 'reconcile' && !x.startsWith('sleep')), ['callTx', 'callTx']);
});
await t('conflict -> human, intent marked; resume() does not send even when no entry is left', async () => {
  const key = keyOfFlow();
  const st = { v: { n: 1n } as unknown };
  const { flow, log, intents } = setup({ calls: [async () => { throw new CallNotStoredError(entry, 'conflict', 'changed', undefined, { storedHash: 'h' }); }], recs: [async () => []] }, st);
  const r = await flow.call(opts);
  assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.conflict'); assert.equal((await intents.get(key))?.human, true);
  const r2 = await flow.resume(key); // operator resolved with drop: no entry, state unchanged -> still a person's call
  assert.equal(r2.status, 'human'); assert.equal(log.filter((x) => x === 'callTx').length, 1);
});
await t('retry(key) after a person: may send, only under I35 (no entry + state unchanged)', async () => {
  const key = keyOfFlow();
  const st = { v: { n: 1n } as unknown };
  const { flow, intents } = setup({ calls: [async () => ok], recs: [async () => []] }, st);
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: stateHash({ n: 1n }), human: true, createdAt: 'x' });
  const r = await flow.retry(key);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 1);
});
await t('resume after restart: entry stored by reconcile -> done, 0 sends', async () => {
  const key = keyOfFlow();
  const { flow, intents } = setup({ calls: [], recs: [async () => row('stored', { key })] }, { v: null });
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', createdAt: 'x' });
  const r = await flow.resume(key);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 0);
});
await t('resume after restart: no entry, state moved -> done (killed between store and intent delete), 0 sends', async () => {
  const key = keyOfFlow();
  const { flow, intents } = setup({ calls: [], recs: [async () => []] }, { v: { n: 1n } });
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', createdAt: 'x' });
  const r = await flow.resume(key);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 0);
});
await t('one intent per key: a second call() while one is open -> open, nothing sent', async () => {
  const ns = async () => { throw new NotSentError('x'); };
  const { flow, log } = setup({ calls: [ns, ns, ns], recs: [] }, { v: null });
  await flow.call(opts);
  const r = await flow.call(opts);
  assert.equal(r.status, 'open'); assert.equal(log.length, 3);
});
await t('concurrent call() on one key: serialized (never two drives of one key at once)', async () => {
  let active = 0, peak = 0;
  const slow = async () => { active++; peak = Math.max(peak, active); await new Promise((r) => setTimeout(r, 5)); active--; return ok; };
  const { flow, log } = setup({ calls: [slow, slow], recs: [] }, { v: null });
  const [a, b] = await Promise.all([flow.call(opts), flow.call(opts)]);
  assert.equal(a.status, 'done'); assert.equal(b.status, 'done'); // the second began after the first ended (its intent was gone)
  assert.equal(peak, 1); assert.equal(log.filter((x) => x === 'callTx').length, 2);
});
await t('state outside I26 at start: human, nothing sent', async () => {
  const { flow, log } = setup({ calls: [], recs: [] }, { v: { m: new Map() } });
  const r = await flow.call(opts);
  assert.equal(r.status, 'human'); assert.equal(log.length, 0);
});
await t('key: lower-cased address, scope mixed in (same as guard)', async () => {
  const { flow } = setup({ calls: [], recs: [] }, { v: null });
  assert.equal(flow.keyFor('ABC', 'ps'), flow.keyFor('abc', 'ps'));
});
function keyOfFlow() { return createFlow({ guard: { callTx: async () => ok, reconcile: async () => [] }, readState: async () => null }).keyFor('C1', 'ps'); }
console.log(`\nflow.run: ${n} cases`);
