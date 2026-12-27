// ui/core driven by a real call-guard (createCallGuard with a fake SDK, node and chain, as test/calltx.unit.ts):
// the reducer reads the guard's real events, results and errors, and its effects run against the real guard.
// node test/ui/core.guard.ts
import assert from 'node:assert/strict';
import { hostname } from 'node:os';
import { createCallGuard, MemoryJournalStore, keyOf, stateHash, type GuardEvent } from '../../src/index.ts';
import { stepCall, initialCall, callView, callActions, closeWarning, copyKey, type CallModel, type CallInput, type CallEffect, type CallState } from '../../ui/core/index.ts';

const TTL = Date.parse('2026-12-19T13:00:00Z');
let chainNow = new Date('2026-12-19T12:00:00Z');
const store = new Map<string, any>();
const chain = new Map<string, any>();
let landOnSubmit = true; let n = 0;
/** S8: the wallet answers Rejected after relaying the bytes (REPORT §1): the tx id is kept here, landing only when told. */
let refuseAfterRelay = false; const relayed: string[] = [];
const providers: any = {
  privateStateProvider: { forContract: () => ({ get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: unknown) => { store.set(k, v); } }) },
  midnightProvider: { submitTx: async (f: any) => { if (refuseAfterRelay) { relayed.push(f.id); throw Object.assign(new Error('user rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' }); } if (landOnSubmit) chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 7 }); return f.id; } },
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
    case 'acknowledge': assert.equal((await g.acknowledge(e.key, { id: e.id }))?.entry.id ?? e.id, e.id); break;
    default: break;
  }
}
const copyOf = (x: CallModel) => copyKey(x);
const settle = async () => { while (pending.length) await pending.shift(); };
const events: GuardEvent[] = [];
const g = createCallGuard(providers, { journal: new MemoryJournalStore(), sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => { events.push(e); dispatch({ type: 'event', event: e }); } });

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
// confirm and the next press in one go: the press waits for what this page still does with that state (acknowledge(), I254), then it is a new request like any other: it goes, once, and the screen follows it
const sentSoFar = events.filter((e) => e.kind === 'beforeSubmit').length; landOnSubmit = true;
dispatch({ type: 'user', action: 'confirm' }); dispatch({ type: 'user', action: 'call' }); await settle();
assert.equal(m.state, 'done', 'the screen follows the new request'); assert.equal(events.filter((e) => e.kind === 'beforeSubmit').length, sentSoFar + 1); assert.equal(store.get('ps').total, 5n);
dispatch({ type: 'user', action: 'confirm' }); assert.equal(m.state, 'idle');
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
assert.equal(m.state, 'idle', "real 'resolved' event -> idle"); assert.equal(store.get('ps').total, 6n);
assert.equal((await g.reconcile()).length, 0);
landOnSubmit = true;
console.log('ok real conflict: needs-decision with seen; stale decision refused by the guard and the screen refreshed; current decision -> resolved -> idle');

// 6. never lands: past TTL + margin on chain time -> dropped, retry offered
landOnSubmit = false; dispatch({ type: 'user', action: 'call' }); await settle(); assert.equal(m.state, 'pending');
chainNow = new Date(TTL + 180_000); dispatch({ type: 'start' }); await settle();
assert.equal(m.state, 'dropped'); assert.deepEqual(callActions(m), ['retry']);
console.log('ok real dropped after TTL + margin: dropped -> retry offered');
// 7. S8 (I35): the wallet says it refused after relaying. WalletRefusedError: not-sent.wallet-refused, retry offered, the
// entry kept; the relayed tx lands -> the watch's reconcile -> "went through after all" (done.refused-landed), never retry.
chainNow = new Date('2026-12-19T12:00:00Z'); m = initialCall(KEY);
let total0 = store.get('ps').total;
refuseAfterRelay = true; dispatch({ type: 'user', action: 'call' }); await settle(); refuseAfterRelay = false;
assert.equal(m.state, 'not-sent'); assert.equal(m.reason, 'wallet-refused'); assert.deepEqual(callActions(m), ['retry']);
const refusedId = m.entryId!;
assert.equal((await g.pending()).entries.find((e) => e.id === refusedId)?.refused !== undefined, true, 'the guard kept the refused entry');
chain.set(relayed.pop()!, { status: 'SucceedEntirely', blockHeight: 40 });
dispatch({ type: 'start' }); await settle();
assert.equal(m.state, 'done'); assert.equal(m.reason, 'refused-landed'); assert.match(callView(m).message, /결국 반영됐어요/); assert.deepEqual(callActions(m), ['confirm']);
assert.equal(store.get('ps').total, total0 + 1n, 'its state saved once');
assert.equal((await g.pending()).entries[0]?.landed !== undefined, true, 'the guard keeps the marker until the person knows (ACCEPTANCE-RC3 #1)');
dispatch({ type: 'user', action: 'confirm' }); await settle();
assert.deepEqual([m.state, (await g.pending()).entries.length], ['idle', 0], 'confirmed: acknowledged');
console.log('ok real WalletRefusedError: not-sent.wallet-refused (entry kept, retry) -> it lands -> reconcile -> done.refused-landed; confirm -> acknowledge(): the marker is gone');

// 8. refused after relaying, it lands, the person presses retry: the same guard asks the chain first ->
// RefusedCallLandedError -> done.refused-landed; the action is applied once, the new call never reaches the node
total0 = store.get('ps').total;
refuseAfterRelay = true; dispatch({ type: 'user', action: 'call' }); await settle(); refuseAfterRelay = false;
assert.equal(copyOf(m), 'not-sent.wallet-refused');
const tx8 = relayed.pop()!; chain.set(tx8, { status: 'SucceedEntirely', blockHeight: 41 });
const sentBefore = chain.size;
let thrown: unknown; const g8 = g.callTx; g.callTx = (async (o: any) => { try { return await g8(o); } catch (e) { thrown = e; throw e; } }) as typeof g.callTx;
dispatch({ type: 'user', action: 'retry' }); await settle(); g.callTx = g8;
assert.equal((thrown as Error)?.name, 'RefusedCallLandedError');
assert.equal(copyOf(m), 'done.refused-landed'); assert.deepEqual(callActions(m), ['confirm']);
assert.equal(store.get('ps').total, total0 + 1n, 'applied once'); assert.equal(chain.size, sentBefore, 'nothing new reached the chain');
dispatch({ type: 'user', action: 'confirm' });
assert.equal((await g.reconcile()).length, 0);
console.log('ok real RefusedCallLandedError: refused (relayed, landed), retry -> done.refused-landed, applied once');

console.log('ui/core with a real guard: 8 scenarios passed');
