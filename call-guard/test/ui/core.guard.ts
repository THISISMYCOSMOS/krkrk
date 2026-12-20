// ui/core driven by a real call-guard (createCallGuard with a fake SDK, node and chain, as test/calltx.unit.ts):
// the reducer reads the guard's real events, results and errors, and its effects run against the real guard.
// node test/ui/core.guard.ts
import assert from 'node:assert/strict';
import { hostname } from 'node:os';
import { createCallGuard, MemoryJournalStore, keyOf, stateHash, type GuardEvent } from '../../src/index.ts';
import { stepCall, initialCall, callView, callActions, closeWarning, type CallModel, type CallInput, type CallEffect, type CallState } from '../../ui/core/index.ts';

const TTL = Date.parse('2026-12-19T13:00:00Z');
let chainNow = new Date('2026-12-19T12:00:00Z');
const store = new Map<string, any>();
const chain = new Map<string, any>();
let landOnSubmit = true; let n = 0;
const providers: any = {
  privateStateProvider: { forContract: () => ({ get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: unknown) => { store.set(k, v); } }) },
  midnightProvider: { submitTx: async (f: any) => { if (landOnSubmit) chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 7 }); return f.id; } },
};
const sdk = {
  createUnprovenCallTx: async (_p: any, o: any) => {
    if (o.args?.[0] === 'boom') throw new Error('witness threw');
    const cur = store.get('ps') ?? { total: 0n };
    return { private: { nextPrivateState: { total: cur.total + BigInt(o.args?.[0] ?? 1) }, result: [], unprovenTx: { id: `ee${++n}`, ttl: TTL } }, public: {} };
  },
  submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
  inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
};
const fakeChain: any = { observe: async (ids: string[]) => { for (const id of ids) { const r = chain.get(id); if (r) return { time: chainNow, found: { txId: id, ...r }, network: 'g1' }; } return { time: chainNow, found: null, network: 'g1' }; }, genesis: async () => 'g1' };

// --- the app glue a React hook would be: events and effect outcomes go into the reducer --------------------------
const KEY = keyOf('c1', 'ps');
let m: CallModel = initialCall(KEY);
const seenStates: CallState[] = [];
const warnings: (string | undefined)[] = [];
let arg: unknown = 1;
const pending: Promise<unknown>[] = [];
function dispatch(input: CallInput) {
  const r = stepCall(m, input);
  m = r.model;
  if (seenStates[seenStates.length - 1] !== m.state) seenStates.push(m.state);
  warnings.push(closeWarning([m]));
  for (const e of r.effects) pending.push(run(e));
}
async function run(e: CallEffect): Promise<void> {
  switch (e.kind) {
    case 'callTx': await g.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [arg] }).then((value) => dispatch({ type: 'callSettled', value }), (error) => dispatch({ type: 'callFailed', error })); break;
    case 'reconcile': await g.reconcile().then((results) => dispatch({ type: 'reconciled', results }), (error) => dispatch({ type: 'callFailed', error })); break;
    case 'resolve': await g.resolve(e.key, e.action, e.seen).then(() => {}, (error) => dispatch({ type: 'decisionFailed', error })); break;
    case 'discard': await g.discard(e.key, e.opts as any).then(() => {}, (error) => dispatch({ type: 'decisionFailed', error })); break;
    default: break;
  }
}
const settle = async () => { while (pending.length) await pending.shift(); };
const events: GuardEvent[] = [];
const g = createCallGuard(providers, { journal: new MemoryJournalStore(), sdk, chain: fakeChain, waitMs: 5, pollMs: 1, onEvent: (e) => { events.push(e); dispatch({ type: 'event', event: e }); } });

store.set('ps', { total: 0n });
// 1. start: nothing open -> idle
dispatch({ type: 'start' }); await settle(); assert.equal(m.state, 'idle');
// 2. happy path: working -> submitting -> waiting -> done; close warning exactly while submitting / waiting
seenStates.length = 0; warnings.length = 0;
dispatch({ type: 'user', action: 'call' }); await settle();
assert.deepEqual(seenStates, ['working', 'submitting', 'waiting', 'done']);
const happy = seenStates.join(' -> ');
assert.ok(events.some((e) => e.kind === 'beforeSubmit'), 'real beforeSubmit event consumed');
assert.ok(warnings.includes('close-warning'));
assert.equal(store.get('ps').total, 1n);
dispatch({ type: 'user', action: 'confirm' }); assert.equal(m.state, 'idle');
console.log(`ok real callTx: ${happy}, close warning only while submitting/waiting`);

// 3. not sent (the witness throws before anything is journaled as submitting): not-sent, retry offered and works
arg = 'boom'; dispatch({ type: 'user', action: 'call' }); await settle();
assert.equal(m.state, 'not-sent'); assert.deepEqual(callActions(m), ['retry']);
arg = 2; dispatch({ type: 'user', action: 'retry' }); await settle(); assert.equal(m.state, 'done'); assert.equal(store.get('ps').total, 3n);
dispatch({ type: 'user', action: 'confirm' });
console.log('ok real NotSentError: not-sent -> retry -> done');

// 4. unseen within waitMs, before TTL: CallNotStoredError('pending') -> pending with B3 chain times, no retry
arg = 1; landOnSubmit = false; dispatch({ type: 'user', action: 'call' }); await settle();
assert.equal(m.state, 'pending'); assert.deepEqual(callActions(m, 'operator'), []);
assert.equal(m.chainTime, chainNow.toISOString()); assert.ok(m.settlesAfter && Date.parse(m.settlesAfter) > TTL);
assert.match(callView(m).countdown!, /분/);
// another call now: PendingCallError carrying the earlier call's result (B1 settled) -> still pending, never retry
dispatch({ type: 'user', action: 'call' }); assert.equal(m.state, 'pending', 'no call button in pending');
await g.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }).then(() => assert.fail('must refuse'), (error) => {
  assert.equal(error.constructor.name, 'PendingCallError'); assert.equal(error.settled?.outcome, 'pending');
  dispatch({ type: 'callFailed', error });
});
assert.equal(m.state, 'pending', 'real PendingCallError.settled (pending) -> pending, never retry'); assert.ok(!callActions(m, 'operator').includes('retry'));
// it lands later: reconcile (watch) -> done
const entryTx = events.filter((e) => e.kind === 'submitted').pop() as any;
chain.set(entryTx.entry.txIds[0], { status: 'SucceedEntirely', blockHeight: 20 });
// watch() asks again by itself; its onChange results go into the reducer as they are
const w = g.watch({ minMs: 1, maxMs: 20, onChange: (results) => dispatch({ type: 'reconciled', results }) });
for (let i = 0; i < 200 && m.state !== 'done'; i++) await new Promise((r) => setTimeout(r, 5));
w.stop(); await settle();
assert.equal(m.state, 'done'); assert.equal(store.get('ps').total, 4n);
dispatch({ type: 'user', action: 'confirm' }); landOnSubmit = true;
console.log('ok real CallNotStoredError(pending): pending with chainTime/settlesAfter; real PendingCallError.settled -> pending; watch() -> done');

// 5. landed, but the stored state changed meanwhile: conflict -> needs-decision holding { id, storedHash }
landOnSubmit = false; dispatch({ type: 'user', action: 'call' }); await settle(); assert.equal(m.state, 'pending');
const sub = events.filter((e) => e.kind === 'submitted').pop() as any;
chain.set(sub.entry.txIds[0], { status: 'SucceedEntirely', blockHeight: 30 });
store.set('ps', { total: 100n }); // another tab wrote meanwhile
dispatch({ type: 'start' }); await settle();
assert.equal(m.state, 'needs-decision'); assert.equal(m.seen?.id, sub.entry.id); assert.equal(m.seen?.storedHash, stateHash({ total: 100n }));
const shown = { ...m.seen! };
// the operator picks "drop" (step 1), the state changes again under the screen, then step 2: the real guard refuses
dispatch({ type: 'user', action: 'resolve', role: 'operator', seen: shown, choice: 'drop' });
store.set('ps', { total: 101n });
dispatch({ type: 'user', action: 'resolve', role: 'operator', seen: shown, choice: 'drop', confirm: true }); await settle();
assert.equal(store.get('ps').total, 101n, 'nothing written by a stale decision');
assert.equal(m.state, 'needs-decision', 'StaleDecisionError -> checking -> reconcile -> the new screen');
assert.equal(m.seen?.storedHash, stateHash({ total: 101n }));
// the old screen (old seen) cannot act any more, even in two steps: no resolve effect is produced
const before = m;
const r1 = stepCall(m, { type: 'user', action: 'resolve', role: 'operator', seen: shown, choice: 'drop' });
assert.ok(!r1.effects.some((e) => e.kind === 'resolve')); assert.equal(r1.model.state, 'checking'); m = before;
// on the current screen it goes through
dispatch({ type: 'user', action: 'resolve', role: 'operator', seen: { ...m.seen! }, choice: 'store' });
dispatch({ type: 'user', action: 'resolve', role: 'operator', seen: { ...m.seen! }, choice: 'store', confirm: true }); await settle();
assert.equal(m.state, 'idle', "real 'resolved' event -> idle"); assert.equal(store.get('ps').total, 5n);
assert.equal((await g.reconcile()).length, 0);
landOnSubmit = true;
console.log('ok real conflict: needs-decision with seen; stale decision refused by the guard and the screen refreshed; current decision -> resolved -> idle');

// 6. never lands: past TTL + margin on chain time -> dropped, retry offered
landOnSubmit = false; dispatch({ type: 'user', action: 'call' }); await settle(); assert.equal(m.state, 'pending');
chainNow = new Date(TTL + 180_000); dispatch({ type: 'start' }); await settle();
assert.equal(m.state, 'dropped'); assert.deepEqual(callActions(m), ['retry']);
console.log('ok real dropped after TTL + margin: dropped -> retry offered');
console.log('ui/core with a real guard: 6 scenarios passed');
