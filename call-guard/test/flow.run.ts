// flow driver rules with a scripted guard (no chain): sends only through guard.callTx and only on retry rows,
// waits never send, a person's verdict stops resume() from sending, budgets hold, one intent per key.
// node test/flow.run.ts
import assert from 'node:assert/strict';
import { NotSentError, CallNotStoredError, PendingCallError, stateHash, type SettleResult } from '../src/index.ts';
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
await t('retry(key) after a person: may send, only under I35 (no entry + flow saw its last send not sent)', async () => {
  const key = keyOfFlow();
  const st = { v: { n: 1n } as unknown };
  const { flow, intents } = setup({ calls: [async () => ok], recs: [async () => []] }, st);
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: stateHash({ n: 1n }), human: true, sent: 'no', createdAt: 'x' });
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
await t('resume after restart: no entry, state moved, send unanswered (killed between store and intent delete) -> human, 0 sends (a moved state is no evidence, f5)', async () => {
  const key = keyOfFlow();
  const { flow, intents } = setup({ calls: [], recs: [async () => []] }, { v: { n: 1n } });
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', sent: 'maybe', createdAt: 'x' });
  const r = await flow.resume(key);
  assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.no-entry'); assert.equal(r.sends, 0);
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
// --- adversarial E2E 2026-12-21 (around/FINDINGS.md f1, f5, f4): regression cases ---
const never = () => new Promise<any>(() => {}); // the process dies inside callTx: the call never returns to flow
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
await t('f1: cut inside callTx, the app\'s own reconcile() already stored and removed the entry, circuit kept the state -> resume does not send (human no-entry)', async () => {
  const st = { v: { sk: 'aa' } as unknown }; // a circuit that only reads a key: nextPrivateState === the state it started on
  const intents = new MemoryIntentStore();
  const log: string[] = [];
  const g1: GuardLike = { callTx: () => { log.push('callTx'); return never(); }, reconcile: async () => [] };
  void createFlow({ guard: g1, intents, readState: async () => st.v }).call(opts); // session 1: cut after the node took it
  await new Promise((r) => setTimeout(r, 5));
  for (const maxRetries of [2, 0]) {
    const g2: GuardLike = { callTx: async () => { log.push('callTx'); return ok; }, reconcile: async () => { log.push('reconcile'); return []; } };
    const flow = createFlow({ guard: g2, intents, readState: async () => st.v, sleep: async () => {}, maxRetries });
    const r = await flow.resume(flow.keyFor('C1', 'ps'));
    assert.equal(r.sends, 0, `maxRetries ${maxRetries}: resume sent again with no evidence the first send missed the chain`);
    assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.no-entry');
    assert.notEqual(r.decision?.state, 'not-sent', 'the screen must not say "not sent, fine to do it again"');
    assert.ok(await intents.get(flow.keyFor('C1', 'ps')), 'intent kept for a person');
    const again = await flow.retry(flow.keyFor('C1', 'ps')); // the person's retry(key) is held to the same evidence
    assert.equal(again.sends, 0); assert.equal(again.status, 'human');
    await intents.set(flow.keyFor('C1', 'ps'), { ...(await intents.get(flow.keyFor('C1', 'ps')))!, human: undefined } as any);
  }
  assert.deepEqual(log.filter((x) => x === 'callTx'), ['callTx']);
});
await t('f1: same cut, the state moved (e.g. by another tab) -> not "done" either: done only when flow saw its own call settle', async () => {
  const intents = new MemoryIntentStore();
  const g1: GuardLike = { callTx: () => never(), reconcile: async () => [] };
  void createFlow({ guard: g1, intents, readState: async () => ({ n: 1n }) }).call(opts);
  await new Promise((r) => setTimeout(r, 5));
  const flow = createFlow({ guard: { callTx: async () => ok, reconcile: async () => [] }, intents, readState: async () => ({ n: 2n }), sleep: async () => {} });
  const r = await flow.resume(flow.keyFor('C1', 'ps'));
  assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.no-entry'); assert.equal(r.sends, 0);
});
await t('f1: evidence kept across a restart: not-sent seen by flow -> resume with no entry sends again', async () => {
  const intents = new MemoryIntentStore();
  const f1 = createFlow({ guard: { callTx: async () => { throw new NotSentError('x'); }, reconcile: async () => [] }, intents, readState: async () => null, maxRetries: 0 });
  assert.equal((await f1.call(opts)).status, 'not-sent');
  assert.equal((await intents.get(f1.keyFor('C1', 'ps')))?.sent, 'no');
  const f2 = createFlow({ guard: { callTx: async () => ok, reconcile: async () => [] }, intents, readState: async () => null, sleep: async () => {} });
  const r = await f2.resume(f2.keyFor('C1', 'ps'));
  assert.equal(r.status, 'done'); assert.equal(r.sends, 1);
});
await t('f1: dropped seen by flow (its own reconcile row) -> after a restart with no entry, sends again', async () => {
  const intents = new MemoryIntentStore();
  const key = keyOfFlow();
  const f1 = createFlow({ guard: { callTx: async () => { throw new CallNotStoredError(entry, 'offline', 'no answer'); }, reconcile: async () => row('dropped', { key, journal: 'removed', entry: { id: 'e1', createdAt: new Date(Date.now() + 1).toISOString() } as any }) }, intents, readState: async () => null, sleep: async () => {}, maxRetries: 0 });
  assert.equal((await f1.call(opts)).status, 'not-sent');
  const f2 = createFlow({ guard: { callTx: async () => ok, reconcile: async () => [] }, intents, readState: async () => null, sleep: async () => {} });
  const r = await f2.resume(key);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 1);
});
await t('f5: two tabs, own intent stores: B refused (PendingCallError, not sent), state moved by A -> B is not "done"; B sends its own call', async () => {
  const st = { v: { votes: 0 } as unknown };
  const log: string[] = [];
  let bCalls = 0;
  const guardB: GuardLike = {
    callTx: async () => { log.push('callTx'); if (bCalls++ === 0) throw new PendingCallError(entry, 'another call or reconcile on this private state is running'); return ok; },
    reconcile: async () => { st.v = { votes: 1 }; return []; }, // A landed and was stored meanwhile; its entry is gone
  };
  const flowB = createFlow({ guard: guardB, intents: new MemoryIntentStore(), readState: async () => st.v, sleep: async () => {} });
  const r = await flowB.call(opts);
  assert.notEqual(r.decision?.row, 'done.no-entry');
  assert.equal(r.status, 'done'); assert.ok(r.result, 'done comes from B\'s own callTx result'); assert.equal(r.sends, 2);
});
await t('f5: B refused, then its reconcile() lists A\'s entry (journaled before B began) as stored -> that is A\'s, not B\'s', async () => {
  const key = keyOfFlow();
  let bCalls = 0;
  const guardB: GuardLike = {
    callTx: async () => { if (bCalls++ === 0) throw new PendingCallError(entry, 'lock busy'); return ok; },
    reconcile: async () => row('stored', { key, journal: 'removed', entry: { id: 'eA', createdAt: ago(60_000) } as any }),
  };
  const flowB = createFlow({ guard: guardB, intents: new MemoryIntentStore(), readState: async () => ({ votes: 1 }), sleep: async () => {} });
  const r = await flowB.call(opts);
  assert.equal(r.sends, 2, 'B sent its own call'); assert.ok(r.result);
});
await t('own entry stored by flow\'s reconcile (journaled after the send began) -> done, 0 more sends', async () => {
  const key = keyOfFlow();
  const intents = new MemoryIntentStore();
  void createFlow({ guard: { callTx: () => never(), reconcile: async () => [] }, intents, readState: async () => null }).call(opts);
  await new Promise((r) => setTimeout(r, 5));
  const flow = createFlow({ guard: { callTx: async () => { throw new Error('unexpected callTx'); }, reconcile: async () => row('stored', { key, journal: 'removed', entry: { id: 'e1', createdAt: new Date().toISOString() } as any }) }, intents, readState: async () => null, sleep: async () => {} });
  const r = await flow.resume(key);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 0); assert.equal(await intents.get(key), null);
});
await t('f4: the flow entry bundles for the browser (no node: module, no Node-only call-guard file)', async () => {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [new URL('../flow/index.ts', import.meta.url).pathname], bundle: true, platform: 'browser', format: 'esm', write: false, logLevel: 'silent', metafile: true, external: ['@midnightntwrk/*', '@midnight-ntwrk/*'] });
  const bad = Object.keys(r.metafile!.inputs).filter((i) => i.startsWith('node:') || /src\/(index|journal\/file|lock\/owner|inflight)\.ts$/.test(i));
  assert.deepEqual(bad, []);
});
function keyOfFlow() { return createFlow({ guard: { callTx: async () => ok, reconcile: async () => [] }, readState: async () => null }).keyFor('C1', 'ps'); }
console.log(`\nflow.run: ${n} cases`);
