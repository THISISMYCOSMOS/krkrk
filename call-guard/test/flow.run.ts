// flow driver rules with a scripted guard (no chain): sends only through guard.callTx and only on retry rows,
// waits never send, a person's verdict stops resume() from sending, budgets hold, one intent per key.
// node test/flow.run.ts
import assert from 'node:assert/strict';
import { createCallGuard, MemoryJournalStore, NotSentError, CallNotStoredError, PendingCallError, WalletRefusedError, RefusedCallLandedError, stateHash, type SettleResult } from '../src/index.ts';
import { createFlow, MemoryIntentStore, type GuardLike, type FlowStep, type FlowGuardEvent, type Intent, type IntentStore, type LockManagerLike } from '../flow/index.ts';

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
const failed: string[] = [];
// every case runs even after one failed (so a run against an older flow/ lists each case that fails there)
const t = async (name: string, f: () => Promise<void>) => {
  try { await f(); n++; console.log(`ok  ${name}`); }
  catch (e) { failed.push(name); console.log(`FAIL ${name}\n     ${String((e as Error)?.message ?? e).split('\n').slice(0, 3).join(' | ')}`); }
};
// a restart after a crash: the dead holder's compareAndSet lease (claimMs, default 30 s) has run out by then
const LATER = { now: () => Date.now() + 10 * 60_000 };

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
await t('resume after restart: the recorded entry stored by reconcile -> done, 0 sends', async () => {
  const key = keyOfFlow();
  const { flow, intents } = setup({ calls: [], recs: [async () => row('stored', { key })] }, { v: null });
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', entryId: 'e1', createdAt: 'x' });
  const r = await flow.resume(key);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 0);
});
await t('resume after restart: an intent that recorded no entry (older flow, no sent field) and a stored row -> not "done", not sent (human)', async () => {
  const key = keyOfFlow();
  const { flow, intents, log } = setup({ calls: [async () => ok], recs: [async () => row('stored', { key })] }, { v: null });
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', createdAt: 'x' });
  const r = await flow.resume(key);
  assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.no-entry'); assert.equal(r.sends, 0); assert.equal(log.filter((x) => x === 'callTx').length, 0);
});
await t('resume() after a person was asked: no entry and sent no -> still no send by itself (only retry(key) may)', async () => {
  const key = keyOfFlow();
  const { flow, intents, log } = setup({ calls: [async () => ok], recs: [async () => []] }, { v: null });
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', human: true, sent: 'no', createdAt: 'x' });
  const r = await flow.resume(key);
  assert.equal(r.status, 'human'); assert.equal(r.sends, 0); assert.equal(log.filter((x) => x === 'callTx').length, 0);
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
  const { flow, log } = setup({ calls: [], recs: [] }, { v: { m: undefined } });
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
    const flow = createFlow({ guard: g2, intents, readState: async () => st.v, sleep: async () => {}, maxRetries, ...LATER });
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
  const flow = createFlow({ guard: { callTx: async () => ok, reconcile: async () => [] }, intents, readState: async () => ({ n: 2n }), sleep: async () => {}, ...LATER });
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
// --- adversarial review 2026-12-22 (REPORT §2 가·나·다): regression cases ---
const jev = (key: string, id: string, createdAt = new Date().toISOString(), kind = 'journal', txIds?: string[]): FlowGuardEvent => ({ kind, entry: { key, id, createdAt, ...(txIds ? { txIds } : {}) } });
/** Session 1: flow.call, the guard names its entry by events (when given), then the process dies inside callTx. */
async function crashed(intents: MemoryIntentStore, events: (key: string) => FlowGuardEvent[]) {
  let f: any;
  const g: GuardLike = { callTx: async () => { for (const e of events(f.keyFor('C1', 'ps'))) f.onEvent?.(e); return never(); }, reconcile: async () => [] };
  f = createFlow({ guard: g, intents, readState: async () => null });
  void f.call(opts);
  await new Promise((r) => setTimeout(r, 5));
}
const counted = (recs: () => Promise<SettleResult[]>, log: string[], callTx: () => Promise<any> = async () => ok): GuardLike => ({
  callTx: async () => { log.push('callTx'); return callTx(); },
  reconcile: async () => { log.push('reconcile'); return recs(); },
});
const soon = (ms: number) => new Date(Date.now() + ms).toISOString();
const slowOk = async () => { await new Promise((r) => setTimeout(r, 40)); return ok; };
class PlainStore implements IntentStore { // get/set/delete only (no compareAndSet)
  m = new Map<string, Intent>();
  async get(k: string) { const i = this.m.get(k); return i ? { ...i } : null; }
  async set(k: string, i: Intent) { this.m.set(k, { ...i }); }
  async delete(k: string) { this.m.delete(k); }
}
function fakeLocks(): LockManagerLike { // navigator.locks.request(name, { ifAvailable: true }, cb), one origin
  const held = new Set<string>();
  return { async request(name, _o, cb) { if (held.has(name)) return cb(null); held.add(name); try { return await cb({ name }); } finally { held.delete(name); } } };
}
const openIntent = (key: string, extra: Partial<Intent> = {}): Intent => ({ key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', sent: 'no', createdAt: ago(1_000), ...extra });

await t('REPORT §2 가: resume first; another call\'s entry (journaled after the intent) is dropped -> not this intent\'s: no send (human)', async () => {
  const key = keyOfFlow();
  for (const wired of [true, false]) {
    const intents = new MemoryIntentStore(), log: string[] = [];
    await crashed(intents, (k) => wired ? [jev(k, 'eTip')] : []);
    const flow = createFlow({ guard: counted(async () => row('dropped', { key, journal: 'removed', reason: 'never-sent' as any, entry: { id: 'eOther', key, circuitId: 'other', createdAt: soon(1_000) } as any }), log), intents, readState: async () => null, sleep: async () => {}, ...LATER });
    const r = await flow.resume(key);
    assert.equal(r.sends, 0, `events ${wired ? 'wired' : 'not wired'}: flow re-sent a call that may have landed (the dropped row was another call's)`);
    assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.no-entry');
    assert.deepEqual(log.filter((x) => x === 'callTx'), []);
  }
});
await t('I895: resume with an entry on the key that the wallet refused and that this intent never recorded -> no send by itself (human)', async () => {
  const key = keyOfFlow(), intents = new MemoryIntentStore(), log: string[] = []; await crashed(intents, () => []);
  const flow = createFlow({ guard: counted(async () => row('pending', { key, reason: 'refused-until-ttl', retryAfterMs: 1, entry: { id: 'eOther', key, refused: '2026-12-19T12:00:00.000Z' } as any }), log), intents, readState: async () => null, sleep: async () => {}, ...LATER });
  const r = await flow.resume(key); assert.deepEqual([r.sends, r.status, r.decision?.row, log.filter((x) => x === 'callTx').length], [0, 'human', 'needs-decision.no-entry', 0]);
});
await t('REPORT §2 가: the entry recorded from the guard\'s events is stored -> done, 0 sends, intent gone', async () => {
  const key = keyOfFlow();
  const intents = new MemoryIntentStore();
  await crashed(intents, (k) => [jev(k, 'eTip'), jev(k, 'eTip', undefined, 'beforeSubmit', ['aa'])]);
  const rec = await intents.get(key);
  assert.equal(rec?.entryId, 'eTip'); assert.deepEqual(rec?.txIds, ['aa']); assert.equal(rec?.sent, 'maybe');
  const flow = createFlow({ guard: counted(async () => row('stored', { key, journal: 'removed', entry: { id: 'eTip', createdAt: new Date().toISOString() } as any }), []), intents, readState: async () => null, sleep: async () => {}, ...LATER });
  const r = await flow.resume(key);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 0); assert.equal(await intents.get(key), null);
});
await t('REPORT §2 가: the recorded entry dropped (proven) -> sent no -> sends again through callTx', async () => {
  const key = keyOfFlow();
  const intents = new MemoryIntentStore(), log: string[] = [];
  await crashed(intents, (k) => [jev(k, 'eTip')]);
  let first = true;
  const flow = createFlow({ guard: counted(async () => { if (first) { first = false; return row('dropped', { key, journal: 'removed', entry: { id: 'eTip' } as any }); } return []; }, log), intents, readState: async () => null, sleep: async () => {}, ...LATER });
  const r = await flow.resume(key);
  assert.equal(r.status, 'done'); assert.equal(r.sends, 1); assert.deepEqual(log.filter((x) => x === 'callTx'), ['callTx']);
});
await t('REPORT §2 가: an event of an entry journaled before the send began (an earlier call) is not taken as this send\'s', async () => {
  const key = keyOfFlow();
  const intents = new MemoryIntentStore();
  await crashed(intents, (k) => [jev(k, 'eOld', ago(60_000)), jev(k, 'eTip')]);
  assert.equal((await intents.get(key))?.entryId, 'eTip');
  const flow = createFlow({ guard: counted(async () => row('stored', { key, journal: 'removed', entry: { id: 'eTip' } as any }), []), intents, readState: async () => null, sleep: async () => {}, ...LATER });
  assert.equal((await flow.resume(key)).status, 'done');
});
await t('REPORT §2 가: two entries named during one send (a concurrent direct guard.callTx) -> neither is this intent\'s: no "done"', async () => {
  const key = keyOfFlow();
  const intents = new MemoryIntentStore();
  await crashed(intents, (k) => [jev(k, 'eOther'), jev(k, 'eTip')]);
  assert.equal((await intents.get(key))?.entryId, undefined);
  const flow = createFlow({ guard: counted(async () => row('stored', { key, journal: 'removed', entry: { id: 'eOther' } as any }), []), intents, readState: async () => null, sleep: async () => {}, ...LATER });
  const r = await flow.resume(key);
  assert.equal(r.status, 'human'); assert.equal(r.sends, 0);
});
await t('REPORT §2 다: refused (PendingCallError), then reconcile lists another entry NEWER than the intent as stored -> not "done"; sends its own', async () => {
  const key = keyOfFlow();
  for (const viaEvent of [false, true]) {
    let f: any, calls = 0;
    const guard: GuardLike = {
      callTx: async () => {
        if (calls++ === 0) { if (viaEvent) f.onEvent?.(jev(key, 'eB')); throw new PendingCallError({ ...entry, id: 'eB' }, 'another call on this private state is in progress'); }
        return ok;
      },
      reconcile: async () => row('stored', { key, journal: 'removed', entry: { id: 'eB', createdAt: soon(5_000) } as any }),
    };
    f = createFlow({ guard, intents: new MemoryIntentStore(), readState: async () => ({ votes: 1 }), sleep: async () => {} });
    const r = await f.call(opts);
    assert.equal(r.status, 'done'); assert.ok(r.result, `${viaEvent ? 'event then refusal' : 'refusal'}: "done" without its own result (the stored row was B's)`); assert.equal(r.sends, 2);
  }
});
await t('REPORT §2 나: two tabs share a compareAndSet store and both resume a sent:no intent -> one send; the other is "claimed"', async () => {
  const key = keyOfFlow();
  const store = new MemoryIntentStore(), log: string[] = [];
  await store.set(key, openIntent(key));
  const mk = () => createFlow({ guard: counted(async () => [], log, slowOk), intents: store, readState: async () => null, sleep: async () => {} });
  const [a, b] = await Promise.all([mk().resume(key), mk().resume(key)]);
  assert.equal(log.filter((x) => x === 'callTx').length, 1, 'one press, two sends');
  assert.deepEqual([a.status, b.status].sort(), ['claimed', 'done']);
  assert.equal(await store.get(key), null);
});
await t('REPORT §2 나: two tabs share a plain store under Web Locks and both resume -> one send; the other is "claimed"', async () => {
  const key = keyOfFlow();
  const store = new PlainStore(), locks = fakeLocks(), log: string[] = [];
  await store.set(key, openIntent(key));
  const mk = () => createFlow({ guard: counted(async () => [], log, slowOk), intents: store, locks, readState: async () => null, sleep: async () => {} });
  const [a, b] = await Promise.all([mk().resume(key), mk().resume(key)]);
  assert.equal(log.filter((x) => x === 'callTx').length, 1, 'one press, two sends');
  assert.deepEqual([a.status, b.status].sort(), ['claimed', 'done']);
});
await t('REPORT §2 나: two tabs press at once on a shared store -> one intent, one send; the other is "open"', async () => {
  const store = new MemoryIntentStore(), log: string[] = [];
  const mk = () => createFlow({ guard: counted(async () => [], log, slowOk), intents: store, readState: async () => null, sleep: async () => {} });
  const [a, b] = await Promise.all([mk().call(opts), mk().call(opts)]);
  assert.equal(log.filter((x) => x === 'callTx').length, 1);
  assert.deepEqual([a.status, b.status].sort(), ['done', 'open']);
});
await t('REPORT §2 나: a holder whose lease ran out (frozen in a wait) cannot send after another tab took the intent over', async () => {
  const key = keyOfFlow();
  const store = new MemoryIntentStore(), log: string[] = [];
  await store.set(key, openIntent(key));
  let asleep!: () => void, wake!: () => void;
  const sleeping = new Promise<void>((r) => { asleep = r; }), gate = new Promise<void>((r) => { wake = r; });
  let aRec = 0;
  const A = createFlow({ guard: counted(async () => (aRec++ === 0 ? [{ key, outcome: 'offline', detail: 'd', ms: 1, journal: 'unknown' }] as SettleResult[] : []), log), intents: store, readState: async () => null, sleep: async () => { asleep(); await gate; } });
  const pa = A.resume(key);
  await sleeping;
  const B = createFlow({ guard: counted(async () => [], log), intents: store, readState: async () => null, sleep: async () => {}, ...LATER });
  const rb = await B.resume(key);
  wake();
  const ra = await pa;
  assert.equal(rb.status, 'done');
  assert.equal(log.filter((x) => x === 'callTx').length, 1, 'the frozen holder sent the intent again');
  assert.equal(ra.status, 'claimed'); assert.equal(ra.sends, 0);
});
await t('REPORT §2 나: the lease is renewed while a long send runs (another tab stays out)', async () => {
  const key = keyOfFlow();
  const store = new MemoryIntentStore(), log: string[] = [];
  await store.set(key, openIntent(key));
  const A = createFlow({ guard: counted(async () => [], log, async () => { await new Promise((r) => setTimeout(r, 150)); return ok; }), intents: store, readState: async () => null, sleep: async () => {}, claimMs: 40 });
  const pa = A.resume(key);
  await new Promise((r) => setTimeout(r, 90));
  const B = createFlow({ guard: counted(async () => [], log), intents: store, readState: async () => null, sleep: async () => {}, claimMs: 40 });
  const rb = await B.resume(key);
  assert.equal(rb.status, 'claimed'); assert.equal(rb.sends, 0); assert.ok((rb.retryAfterMs ?? 0) > 0);
  assert.equal((await pa).status, 'done');
});
await t('REPORT §2 나: a finished drive releases its claim (the next tab is not kept out)', async () => {
  const key = keyOfFlow();
  const store = new MemoryIntentStore();
  await store.set(key, openIntent(key, { sent: 'maybe' }));
  const offline = async () => [{ key, outcome: 'offline', detail: 'd', ms: 1, journal: 'unknown' }] as SettleResult[];
  const A = createFlow({ guard: counted(offline, []), intents: store, readState: async () => null, sleep: async () => {}, maxWaits: 0 });
  assert.equal((await A.resume(key)).status, 'wait');
  assert.equal((await store.get(key))?.claim, undefined);
  const B = createFlow({ guard: counted(offline, []), intents: store, readState: async () => null, sleep: async () => {}, maxWaits: 0 });
  assert.equal((await B.resume(key)).status, 'wait');
});
await t('REPORT §2 나: a restart within the dead holder\'s lease -> "claimed" with retryAfterMs, nothing sent', async () => {
  const key = keyOfFlow();
  const intents = new MemoryIntentStore(), log: string[] = [];
  await crashed(intents, (k) => [jev(k, 'eTip')]);
  const r = await createFlow({ guard: counted(async () => [], log), intents, readState: async () => null, sleep: async () => {} }).resume(key);
  assert.equal(r.status, 'claimed'); assert.equal(r.sends, 0); assert.ok((r.retryAfterMs ?? 0) > 0 && (r.retryAfterMs ?? 0) <= 30_000); assert.deepEqual(log, []);
});
await t('REPORT §1 (flow side): "not sent" after flow saw this send\'s beforeSubmit -> not taken: wait, sent stays maybe, no send; the chain decides', async () => {
  const key = keyOfFlow();
  for (const cause of [new Error('Disconnected'), Object.assign(new Error('user rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected' })]) {
    let f: any;
    const intents = new MemoryIntentStore(), log: string[] = [];
    const recs = [async () => [] as SettleResult[], async () => row('stored', { key, journal: 'removed', entry: { id: 'eLate' } as any })];
    f = createFlow({
      guard: { callTx: async () => { log.push('callTx'); f.onEvent?.(jev(key, 'eLate')); f.onEvent?.(jev(key, 'eLate', undefined, 'beforeSubmit', ['aa'])); throw new NotSentError('refused', { cause }); }, reconcile: async () => recs.shift()!() },
      intents, readState: async () => null, sleep: async () => {}, maxWaits: 0,
    });
    const r = await f.call(opts);
    assert.equal(log.length, 1); assert.notEqual(r.status, 'not-sent'); assert.equal(r.sends, 1);
    const it = await intents.get(key);
    assert.equal(it?.sent, 'maybe', `${cause.message}: "not sent" after the hand-over was recorded as evidence`); assert.equal(it?.entryId, 'eLate');
    const again = await createFlow({ guard: { callTx: async () => { log.push('callTx'); return ok; }, reconcile: async () => recs.shift()!() }, intents, readState: async () => null, sleep: async () => {}, ...LATER }).retry(key);
    assert.equal(log.length, 1, 'retry(key) sent again with no evidence'); assert.notEqual(again.status, 'done');
  }
});
// ---- S8 (I35, ACCEPT-S8 5 "flow 갈래"): after a wallet refusal. WalletRefusedError -> a person (never re-prompted by
// itself), a new request only through guard.callTx (which asks the chain about the refused entry first);
// RefusedCallLandedError -> done; a double landing -> a person.
const REFUSED = '2026-12-19T12:00:00.000Z';
const refusedErr = (id: string) => new WalletRefusedError(Object.assign(new Error('user rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected' }), { ...entry, id, txIds: ['aa'], refused: REFUSED }, 'kept', '2026-12-19T13:02:00.000Z', '');
const landedErr = (id: string) => new RefusedCallLandedError({ ...entry, id, refused: REFUSED }, { key: '', entry: { id, refused: REFUSED } as any, outcome: 'stored', detail: 'landed; saved', ms: 1, journal: 'removed' });
await t('S8: WalletRefusedError -> human (not-sent.wallet-refused), intent stays maybe and records the refused entry; resume() does not send; retry(key) sends through callTx', async () => {
  const key = keyOfFlow();
  const { flow, log, intents } = setup({ calls: [async () => { throw refusedErr('eR'); }, async () => ok], recs: [async () => row('pending', { key, entry: { id: 'eR', refused: REFUSED } as any, reason: 'refused-until-ttl', retryAfterMs: 60_000 }), async () => row('pending', { key, entry: { id: 'eR', refused: REFUSED } as any, reason: 'refused-until-ttl', retryAfterMs: 60_000 })] }, { v: null });
  const r = await flow.call(opts);
  assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'not-sent.wallet-refused'); assert.equal(r.sends, 1);
  const it = await intents.get(key);
  assert.equal(it?.sent, 'maybe', 'a refusal is no evidence of "not sent"'); assert.equal(it?.entryId, 'eR'); assert.deepEqual(it?.refusedIds, ['eR']); assert.equal(it?.human, true);
  const r2 = await flow.resume(key);
  assert.equal(r2.status, 'human'); assert.equal(log.filter((x) => x === 'callTx').length, 1, 'resume() never re-prompts the wallet');
  const r3 = await flow.retry(key);
  assert.equal(r3.status, 'done'); assert.equal(log.filter((x) => x === 'callTx').length, 2, 'retry(key): one more send, through callTx');
  assert.equal(await intents.get(key), null);
});
await t('S8: refused, then retry(key): the guard finds the refused send landed (RefusedCallLandedError) -> done.refused-landed, intent gone, the action once', async () => {
  const key = keyOfFlow();
  const { flow, log, intents } = setup({ calls: [async () => { throw refusedErr('eR'); }, async () => { throw landedErr('eR'); }], recs: [async () => row('pending', { key, entry: { id: 'eR', refused: REFUSED } as any, reason: 'refused-until-ttl' })] }, { v: null });
  assert.equal((await flow.call(opts)).decision?.row, 'not-sent.wallet-refused');
  const r = await flow.retry(key);
  assert.equal(r.status, 'done'); assert.equal(r.decision?.row, 'done.refused-landed'); assert.equal(await intents.get(key), null);
  assert.equal(log.filter((x) => x === 'callTx').length, 2);
});
await t('S8: refused, the watch saw it land -> resume(): the recorded refused entry stored -> done.refused-landed, 0 sends', async () => {
  const key = keyOfFlow();
  const { flow, log, intents } = setup({ calls: [async () => { throw refusedErr('eR'); }], recs: [async () => row('stored', { key, journal: 'removed', entry: { id: 'eR', refused: REFUSED } as any })] }, { v: null });
  await flow.call(opts);
  const r = await flow.resume(key);
  assert.equal(r.status, 'done'); assert.equal(r.decision?.row, 'done.refused-landed'); assert.equal(r.sends, 0); assert.equal(await intents.get(key), null);
  assert.equal(log.filter((x) => x === 'callTx').length, 1);
});
// ACCEPTANCE-RC3 #1: the guard keeps a refused call that landed as a marker (stored / refused-landed / kept) until it is
// acknowledged; flow does it once this intent is done, so the next intent is not stopped by it.
await t('RC3 #1: a refused send that landed is acknowledged after the intent is done (slot and aside marker), tried again while busy; a failure is not an error; another call\'s marker is left alone', async () => {
  const key = keyOfFlow();
  const mark = (k: string, id: string) => row('stored', { key: k, reason: 'refused-landed', entry: { id, refused: REFUSED, landed: REFUSED, ...(k === key ? {} : { slot: key }) } as any });
  const run = async (rows: SettleResult[], entryId: string, fails = 0) => {
    const acks: unknown[] = [];
    const intents = new MemoryIntentStore();
    const flow = createFlow({ guard: { callTx: async () => { throw new Error('unexpected callTx'); }, reconcile: async () => rows, acknowledge: async (k, s) => { acks.push([k, s.id, await intents.get(key)]); if (acks.length <= fails) throw new Error('busy'); return null; } }, intents, readState: async () => null, sleep: async () => {} });
    await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', sent: 'maybe', entryId, refusedIds: ['eR'], createdAt: 'x' });
    const r = await flow.resume(key); return { r, acks };
  };
  for (const [k, entryId] of [[key, 'eR'], [`${key}.r.eR`, 'eN']]) {
    const { r, acks } = await run(mark(k, 'eR'), entryId);
    assert.deepEqual([r.status, r.decision?.row, r.sends], ['done', 'done.refused-landed', 0], k); assert.deepEqual(acks, [[k, 'eR', null]], 'after the intent is gone');
  }
  { const { r, acks } = await run(mark(key, 'eR'), 'eR', 1); assert.equal(r.status, 'done'); assert.equal(acks.length, 2, 'tried again'); }
  { const { r, acks } = await run(mark(key, 'eR'), 'eR', 9); assert.equal(r.status, 'done'); assert.equal(acks.length, 3); }
  { const { r, acks } = await run(mark(key, 'eOther'), 'eR'); assert.equal(r.decision?.row, 'needs-decision.no-entry'); assert.equal(acks.length, 0); }
});
await t('RC3 #1 with a real guard: refused after relaying, reconcile() settles it, resume() -> done; the next intent goes (2 on chain, 2 on the device, never a person)', async () => {
  const landed = new Set<string>(); let refuse = true, submits = 0, state: any = { n: 0n };
  let flow!: ReturnType<typeof createFlow>;
  const guard = createCallGuard({ privateStateProvider: { get: async () => state, set: async (_k: string, v: any) => { state = v; } },
    midnightProvider: { submitTx: async (f: any) => { submits++; landed.add(f.id); if (refuse) throw Object.assign(new Error('User rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); return f.id; } } } as any, {
    journal: new MemoryJournalStore(), waitMs: 20, pollMs: 2, refusedSettleMs: 5, onEvent: (e) => flow?.onEvent(e as any),
    chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => landed.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
    sdk: { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { n: state.n + 1n }, unprovenTx: { id: `ab0${landed.size + 1}`, ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) } as any });
  flow = createFlow({ guard, readState: async () => state, sleep: async () => {} });
  const key = flow.keyFor('c1', 'ps');
  const r = await flow.call({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'inc' }); assert.equal(r.decision?.row, 'not-sent.wallet-refused'); refuse = false;
  await guard.reconcile(); // the app's watch
  const r2 = await flow.resume(key); assert.deepEqual([r2.status, r2.decision?.row, (await guard.pending()).entries.length], ['done', 'done.refused-landed', 0]);
  const r3 = await flow.call({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'inc' }); assert.equal(r3.status, 'done', JSON.stringify(r3.decision)); assert.deepEqual([landed.size, submits, state.n], [2, 2, 2n]);
});
// I50: a guard with holdUntold (GuardOptions, off by default). The process that sent the intent died; a watch settled it. Resuming it says done and
// acknowledges it, so the next intent of the same request, a new action, goes. One that landed outside flow is a person's: the press was held
await t('I50 with a real guard and holdUntold: a cut-off intent that landed -> resume() done, acknowledged, the next same intent goes; the same request landed outside flow -> human, retry(key) sends', async () => {
  const landed = new Set<string>(); let submits = 0, state: any = { n: 0n }; let show = true; const journal = new MemoryJournalStore();
  let flow!: ReturnType<typeof createFlow>;
  const guard = createCallGuard({ privateStateProvider: { get: async () => state, set: async (_k: string, v: any) => { state = v; } }, midnightProvider: { submitTx: async (f: any) => { submits++; landed.add(f.id); return f.id; } } } as any, {
    journal, waitMs: 20, pollMs: 2, holdUntold: true, onEvent: (e) => flow?.onEvent(e as any),
    chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = show ? ids.find((i) => landed.has(i)) : undefined; return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
    sdk: { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { n: state.n + 1n }, unprovenTx: { id: `ab0${landed.size + 1}`, ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) } as any });
  const o = { contractAddress: 'c1', privateStateId: 'ps', circuitId: 'inc', args: [1n] };
  const intents = new MemoryIntentStore(); const deps = { guard, intents, readState: async () => state, maxWaits: 1, sleep: async () => {} } as any;
  flow = createFlow(deps); const key = flow.keyFor('c1', 'ps'); show = false;
  const r = await flow.call(o); assert.notEqual(r.status, 'done'); show = true; await guard.reconcile(); // the watch, seen by nobody
  assert.equal((await guard.pending()).entries[0]?.landed !== undefined, true);
  flow = createFlow(deps); const r2 = await flow.resume(key); assert.deepEqual([r2.status, r2.decision?.row, (await guard.pending()).entries.length], ['done', 'done.landed-untold', 0]);
  const r3 = await flow.call(o); assert.deepEqual([r3.status, landed.size, state.n], ['done', 2, 2n], JSON.stringify(r3.decision));
  show = false; await guard.callTx(o as any).catch(() => {}); show = true; await guard.reconcile(); // the app's own call, not flow's
  const r4 = await flow.call(o); assert.deepEqual([r4.status, r4.decision?.row, landed.size], ['human', 'needs-decision.refused-landed-other', 3]);
  const r5 = await flow.retry(key); assert.deepEqual([r5.status, landed.size, submits, state.n], ['done', 4, 4, 4n]);
});
await t('S8: RefusedCallLandedError of a refused entry this intent did not record (another call) -> human; retry(key) then sends (this intent was not sent)', async () => {
  const key = keyOfFlow();
  const { flow, log, intents } = setup({ calls: [async () => { throw landedErr('eOther'); }, async () => ok], recs: [async () => []] }, { v: null });
  const r = await flow.call(opts);
  assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.refused-landed-other');
  assert.equal((await intents.get(key))?.sent, 'no', 'the guard did not send this call (wasNotSent)');
  const r2 = await flow.retry(key);
  assert.equal(r2.status, 'done'); assert.equal(log.filter((x) => x === 'callTx').length, 2);
});
await t('S8: double landing -> a person: the slot row (conflict double-landing) and an aside row of this intent\'s refused entry both win over "done"', async () => {
  const key = keyOfFlow();
  // the slot's call conflicts as a double landing
  let { flow, intents } = setup({ calls: [], recs: [async () => row('conflict', { key, entry: { id: 'eN' } as any, reason: 'double-landing', storedHash: 'h' })] }, { v: null });
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', sent: 'maybe', entryId: 'eN', refusedIds: ['eR'], createdAt: 'x' });
  let r = await flow.resume(key);
  assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.double-landing'); assert.deepEqual(r.decision?.seen, { id: 'eN', storedHash: 'h' });
  // the next call stored, but the refused one (moved aside, <key>.r.<id>) landed too: not "done", a person
  ({ flow, intents } = setup({ calls: [], recs: [async () => [...row('stored', { key, journal: 'removed', entry: { id: 'eN' } as any }), ...row('conflict', { key: `${key}.r.eR`, entry: { id: 'eR', refused: REFUSED, slot: key } as any, reason: 'double-landing', storedHash: 'h2' })]] }, { v: null }));
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', sent: 'maybe', entryId: 'eN', refusedIds: ['eR'], createdAt: 'x' });
  r = await flow.resume(key);
  assert.equal(r.status, 'human'); assert.equal(r.decision?.row, 'needs-decision.double-landing'); assert.ok(await intents.get(key), 'intent kept for the person');
  // an aside row of a refused entry that is NOT this intent's says nothing of it
  ({ flow, intents } = setup({ calls: [], recs: [async () => [...row('stored', { key, journal: 'removed', entry: { id: 'eN' } as any }), ...row('conflict', { key: `${key}.r.eX`, entry: { id: 'eX', refused: REFUSED, slot: key } as any, reason: 'double-landing', storedHash: 'h2' })]] }, { v: null }));
  await intents.set(key, { key, contractAddress: 'C1', privateStateId: 'ps', circuitId: 'inc', startHash: 'absent', sent: 'maybe', entryId: 'eN', refusedIds: ['eR'], createdAt: 'x' });
  assert.equal((await flow.resume(key)).status, 'done');
});
await t('S8: WalletRefusedError after flow saw this send\'s beforeSubmit -> still the person\'s refusal (not a silent wait), sent maybe', async () => {
  const key = keyOfFlow();
  let f: any; const intents = new MemoryIntentStore(); const log: string[] = [];
  f = createFlow({ guard: { callTx: async () => { log.push('callTx'); f.onEvent(jev(key, 'eR')); f.onEvent(jev(key, 'eR', undefined, 'beforeSubmit', ['aa'])); throw refusedErr('eR'); }, reconcile: async () => [] }, intents, readState: async () => null, sleep: async () => {} });
  const r = await f.call(opts);
  assert.equal(r.decision?.row, 'not-sent.wallet-refused'); assert.equal(r.status, 'human'); assert.equal(log.length, 1);
  const it = await intents.get(key); assert.equal(it?.sent, 'maybe'); assert.equal(it?.entryId, 'eR'); assert.deepEqual(it?.refusedIds, ['eR']);
});
await t('claimMode: Web Locks, else the store\'s compareAndSet, else none', async () => {
  const base = { guard: counted(async () => [], []), readState: async () => null };
  assert.equal((createFlow({ ...base, locks: fakeLocks() }) as any).claimMode, 'web-locks');
  assert.equal((createFlow({ ...base, intents: new MemoryIntentStore() }) as any).claimMode, 'compare-and-set');
  assert.equal((createFlow({ ...base, intents: new PlainStore(), locks: false }) as any).claimMode, 'none');
});
await t('f4: the flow entry bundles for the browser (no node: module, no Node-only call-guard file)', async () => {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [new URL('../flow/index.ts', import.meta.url).pathname], bundle: true, platform: 'browser', format: 'esm', write: false, logLevel: 'silent', metafile: true, external: ['@midnightntwrk/*', '@midnight-ntwrk/*'] });
  const bad = Object.keys(r.metafile!.inputs).filter((i) => i.startsWith('node:') || /src\/(index|journal\/file|lock\/owner|inflight)\.ts$/.test(i));
  assert.deepEqual(bad, []);
});
function keyOfFlow() { return createFlow({ guard: { callTx: async () => ok, reconcile: async () => [] }, readState: async () => null }).keyFor('C1', 'ps'); }
console.log(`\nflow.run: ${n} cases ok${failed.length ? `, ${failed.length} FAILED: ${failed.join(' / ')}` : ''}`);
if (failed.length) process.exitCode = 1;
