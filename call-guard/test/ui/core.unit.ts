// ui/core state machine: every call state × every input kind (table-driven), the 5.2 / 5.4 / 5.5 rows, seen checks,
// copy rules. node test/ui/core.unit.ts
import assert from 'node:assert/strict';
import {
  CALL_STATES, ACTIONS, stepCall, initialCall, callView, callActions, closeWarning, remainingMs, copyKey, COPY, text,
  RETRY_CLAIMS, RETRY_CLAIM_PREFIXES, VERDICTS, IMPORT_SCREENS, rowView, stepImport, initialImport, importView,
  DEVICE_STATES, deviceState, deviceActions, deviceView, fromError, type CallState, type CallModel, type CallInput,
  type ImportRow, type Lang,
} from '../../ui/core/index.ts';
import { fromPortableRow } from '../../ui/core/index.ts';
import { PendingCallError } from '../../src/index.ts';
import { K, H1, H2, info, refusedInfo, settled, result, official, errors, inState, COLUMNS } from './core.fixtures.ts';

let checks = 0;
const ok = (msg: string) => console.log(`ok ${msg}`);

// ---------------------------------------------------------------------------------------------------------------
// 1. State × input table (CONTRACTS 5.1, FABLE must-fix 6: 15 states, no `failed`). '=' means: unchanged model.
// Codes: I idle, C checking, W working, S submitting, T waiting, D done, N not-sent, R dropped, P pending, O offline,
// X needs-decision, B busy, L locked, F foreign, H halted.
const CODE: Record<string, CallState> = { I: 'idle', C: 'checking', W: 'working', S: 'submitting', T: 'waiting', D: 'done', N: 'not-sent', R: 'dropped', P: 'pending', O: 'offline', X: 'needs-decision', B: 'busy', L: 'locked', F: 'foreign', H: 'halted' };
assert.deepEqual([...CALL_STATES].sort(), Object.values(CODE).sort());
assert.equal(CALL_STATES.length, 15); assert.ok(!(CALL_STATES as readonly string[]).includes('failed'));
//                         start jrnl bSub subm  st   pe   dr   co   un   of   bu   ur   fo  resv warn  r[]  r[p] |cSet nSnt CNSp PCE  PCEs Stal Inv  FE   FF   NSIF IFun L8   unk  dStl| call rtry conf rchk imp
const TAIL = 'D N P C X C H C X N C H C C';
const TABLE: Record<CallState, string> = {
  idle:             `C W S T D P R X X O B L F I ~ = P ${TAIL} W = = = ~`,
  checking:         `C W S T D P R X X O B L F I ~ I P ${TAIL} = = = = ~`,
  working:          `= = S T D P R X X O B = F = ~ = P ${TAIL} = = = = ~`,
  submitting:       `= = = T D P R X X O B = F = ~ = P ${TAIL} = = = = ~`,
  waiting:          `= = = = D P R X X O B = F = ~ = P ${TAIL} = = = = ~`,
  done:             `C = = = = = = = = = = L = = ~ = = ${TAIL} = = I = ~`,
  'not-sent':       `C = = = = = = = = = = L = = ~ = = ${TAIL} = W = = ~`,
  dropped:          `C = = = = = = = = = = L = = ~ = = ${TAIL} = W = = ~`,
  pending:          `C = = = D P R X X O B L F I ~ I P ${TAIL} = = = = ~`,
  offline:          `C = = = D P R X X O B L F I ~ I P ${TAIL} = = = C ~`,
  'needs-decision': `C = = = D P R X X O B L F I ~ I P ${TAIL} = = = = ~`,
  busy:             `C = = = D P R X X O B L F I ~ I P ${TAIL} = = = = ~`,
  locked:           `C = = = D P R X X O B L F I ~ I P ${TAIL} = = = = ~`,
  foreign:          `C = = = D P R X X O B L F I ~ I P ${TAIL} = = = = ~`,
  halted:           `C = = = D P R X X O B L F I ~ = P ${TAIL} = = = = ~`,
};
// Effects per column: which inputs ask for reconcile() / callTx (when they change the state).
const RECONCILES = new Set(['start', 'callFailed PendingCallError', 'callFailed StaleDecisionError', 'callFailed TxFailed FailEntirely', 'callFailed InsufficientFunds unmarked', 'callFailed unknown', 'decisionFailed Stale', 'user recheck']);
const CALLS = new Set(['user call', 'user retry']);
let cells = 0;
for (const s of CALL_STATES) {
  const row = TABLE[s].split(/\s+/);
  assert.equal(row.length, COLUMNS.length, `row ${s} has ${row.length} cells, ${COLUMNS.length} columns`);
  COLUMNS.forEach(([name, input], i) => {
    const before = inState(s);
    const { model, effects } = stepCall(before, input);
    const want = row[i];
    if (want === '~') { // same screen, only bookkeeping: the operator log (warning, 5.1.2) or the import block (5.2)
      assert.deepEqual({ ...model, operatorLog: [], importBlocking: false }, { ...before, operatorLog: [], importBlocking: false }, `${s} × ${name}`);
      if (input.type === 'importApplying') assert.equal(model.importBlocking, true);
      else assert.equal(model.operatorLog.length, before.operatorLog.length + 1);
      assert.deepEqual(effects, []);
    } else if (want === '=') {
      assert.deepEqual(model, before, `${s} × ${name}: expected unchanged, got ${model.state}`);
      assert.deepEqual(effects, [], `${s} × ${name}: no effect when unchanged`);
    } else {
      assert.equal(model.state, CODE[want], `${s} × ${name}: expected ${CODE[want]}, got ${model.state}`);
      const kinds = effects.map((e) => e.kind);
      if (RECONCILES.has(name)) assert.deepEqual(kinds, ['reconcile'], `${s} × ${name}: reconcile`);
      else if (CALLS.has(name)) assert.deepEqual(kinds, ['callTx'], `${s} × ${name}: callTx`);
      else assert.deepEqual(kinds, [], `${s} × ${name}: no effect`);
    }
    // invariants on every cell
    if (model.state !== 'not-sent' && model.state !== 'dropped') assert.ok(!callActions(model, 'operator').includes('retry'), `${s} × ${name}: retry outside not-sent/dropped`);
    assert.ok(!effects.some((e) => e.kind === 'resolve' || e.kind === 'discard'), `${s} × ${name}: a decision without the person`);
    cells++;
  });
}
checks += cells; ok(`state × input table: ${CALL_STATES.length} states × ${COLUMNS.length} inputs = ${cells} cells`);

// ---------------------------------------------------------------------------------------------------------------
// 2. The U1 table itself: state -> visible -> allowed actions (5.1, 5.1.1).
const want5_1: Record<CallState, { user: string[]; operator: string[]; close: boolean }> = {
  idle: { user: ['call'], operator: [], close: false }, checking: { user: [], operator: [], close: false },
  working: { user: [], operator: [], close: false }, submitting: { user: [], operator: [], close: true },
  waiting: { user: [], operator: [], close: true }, done: { user: ['confirm'], operator: [], close: false },
  'not-sent': { user: ['retry'], operator: [], close: false }, dropped: { user: ['retry'], operator: [], close: false },
  pending: { user: [], operator: [], close: false }, offline: { user: ['recheck'], operator: [], close: false },
  'needs-decision': { user: ['doctor-bundle'], operator: ['resolve'], close: false }, busy: { user: [], operator: [], close: false },
  locked: { user: ['reenter-password'], operator: ['discard'], close: false }, foreign: { user: ['switch-account'], operator: ['discard'], close: false },
  halted: { user: ['doctor-bundle'], operator: [], close: false },
};
for (const s of CALL_STATES) {
  const w = want5_1[s];
  assert.deepEqual([...ACTIONS[s].user], w.user, `${s} user actions`); assert.deepEqual([...ACTIONS[s].operator], w.operator, `${s} operator actions`);
  assert.equal(ACTIONS[s].visible.closeWarning, w.close, `${s} close warning`);
  const m = inState(s);
  assert.equal(closeWarning([m]) === 'close-warning', w.close);
  const vu = callView(m, { role: 'user' }); const vo = callView(m, { role: 'operator' });
  assert.deepEqual(vu.actions.map((a) => a.id), w.user, `${s} user view`);
  assert.deepEqual(vo.actions.map((a) => a.id), [...w.user, ...w.operator], `${s} operator view`);
  assert.notEqual(vu.message, copyKey(m), `${s} has real copy`); assert.notEqual(callView(m, { lang: 'en' }).message, copyKey(m));
  checks++;
}
assert.equal(ACTIONS.pending.visible.feeNote, true); assert.equal(ACTIONS.waiting.visible.feeNote, true);
assert.equal(closeWarning([inState('idle')], { deploying: true }), 'close-warning.deploy'); // D-7
assert.equal(closeWarning([inState('pending'), inState('done')]), undefined);
ok('5.1: 15 rows state -> visible -> actions; close warning only in submitting/waiting (+ deploy flag)');

// ---------------------------------------------------------------------------------------------------------------
// 3. Ordering (5.1.4): reversed / duplicated events and another entry's events.
{
  let m = initialCall(K);
  const feed = (...ins: CallInput[]) => { for (const i of ins) m = stepCall(m, i).model; return m; };
  feed({ type: 'user', action: 'call' });
  assert.equal(m.state, 'working'); assert.equal(m.entryId, undefined);
  // B1 heal: callTx settles an older entry Z before journaling its own: ignored while ours is not journaled yet
  feed({ type: 'event', event: settled('stored', 'Z') }); assert.equal(m.state, 'working');
  feed({ type: 'event', event: { kind: 'journal', entry: info('A', 'built') } }); assert.equal(m.state, 'working'); assert.equal(m.entryId, 'A');
  feed({ type: 'event', event: { kind: 'beforeSubmit', entry: info('A', 'submitting') } }); assert.equal(m.state, 'submitting');
  feed({ type: 'event', event: { kind: 'journal', entry: info('A', 'built') } }); assert.equal(m.state, 'submitting', 'late journal(built) dropped');
  feed({ type: 'event', event: settled('pending', 'Z') }); assert.equal(m.state, 'submitting', 'another entry while in flight');
  feed({ type: 'reconciled', results: [result('busy', 'A')] }); assert.equal(m.state, 'submitting', 'our own lock reads busy');
  feed({ type: 'event', event: { kind: 'submitted', entry: info('A') } }); assert.equal(m.state, 'waiting');
  feed({ type: 'event', event: settled('stored', 'A') }); assert.equal(m.state, 'done');
  feed({ type: 'event', event: { kind: 'submitted', entry: info('A') } }, { type: 'event', event: settled('pending', 'A') }, { type: 'reconciled', results: [result('pending', 'A')] });
  assert.equal(m.state, 'done', 'late events about an ended entry are dropped');
  feed({ type: 'callSettled', value: {} }); assert.equal(m.state, 'done');
  feed({ type: 'user', action: 'confirm' }); assert.equal(m.state, 'idle');
  feed({ type: 'event', event: settled('pending', 'A') }); assert.equal(m.state, 'idle', 'still closed after confirm');
  // done with journal 'kept' / 'unknown' is still done (5.1.2)
  for (const j of ['kept', 'unknown'] as const) assert.equal(stepCall(initialCall(K), { type: 'event', event: settled('stored', 'B', { journal: j } as never) }).model.state, 'done');
  // a warning changes nothing but the operator log (5.1.2)
  const w = stepCall(inState('waiting'), { type: 'event', event: { kind: 'warning', key: K, code: 'hold-release-failed', detail: 'release failed' } }).model;
  assert.equal(w.state, 'waiting'); assert.equal(w.operatorLog.length, 1);
  // events for other keys are ignored
  assert.deepEqual(stepCall(inState('idle'), { type: 'event', event: { ...settled('stored'), entry: { ...info('A'), key: 'other' } } as never }).model, inState('idle'));
  checks += 16; ok('5.1.4 ordering: reversed, duplicate, healed-other-entry and other-key events never move the screen');
}

// ---------------------------------------------------------------------------------------------------------------
// 4. seen (I32 / CONTRACTS 0.10): decisions need the seen the model holds; two steps; stale screens cannot act.
{
  const nd = stepCall(initialCall(K), { type: 'reconciled', results: [result('conflict', 'A', { storedHash: H1 })] }).model;
  assert.equal(nd.state, 'needs-decision'); assert.deepEqual(nd.seen, { id: 'A', storedHash: H1 });
  assert.deepEqual(callView(nd, { role: 'user' }).actions.map((a) => a.id), ['doctor-bundle'], 'a user gets one way on, no choice');
  assert.deepEqual(callView(nd, { role: 'operator' }).actions.map((a) => [a.id, a.operatorOnly]), [['doctor-bundle', false], ['resolve', true]]);
  const seen = { id: 'A', storedHash: H1 };
  // user role cannot resolve
  assert.deepEqual(stepCall(nd, { type: 'user', action: 'resolve', role: 'user', seen, choice: 'store', confirm: true }), { model: nd, effects: [] });
  // second step without the first: nothing
  assert.deepEqual(stepCall(nd, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'store', confirm: true }).effects, []);
  const s1 = stepCall(nd, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'store' });
  assert.deepEqual(s1.effects, []); assert.equal(s1.model.confirm?.action, 'resolve');
  { const c = stepCall(s1.model, { type: 'user', action: 'cancel' }); assert.equal(c.model.confirm, undefined); assert.equal(c.model.state, s1.model.state); assert.deepEqual(c.effects, []);
    assert.equal(callView(c.model, { role: 'operator' }).confirming, undefined);
    assert.equal(callView(s1.model, { role: 'operator' }).confirming?.cancelLabel, text('ko', 'action.cancel'));
    assert.deepEqual(stepCall(c.model, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'store', confirm: true }).effects, [], 'confirm after cancel does nothing'); }
  assert.equal(callView(s1.model, { role: 'operator' }).confirming?.message, text('ko', 'operator.confirm'));
  // a different choice on step 2: nothing
  assert.deepEqual(stepCall(s1.model, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'drop', confirm: true }).effects, []);
  const s2 = stepCall(s1.model, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'store', confirm: true });
  assert.deepEqual(s2.effects, [{ kind: 'resolve', key: K, action: 'store', seen: { id: 'A', storedHash: H1 } }]);
  assert.equal(s2.model.state, 'checking'); assert.equal(s2.model.seen, undefined);
  // the screen changed under the operator (new storedHash): step 2 with the old seen sends nothing, looks again
  const moved = stepCall(s1.model, { type: 'reconciled', results: [result('conflict', 'A', { storedHash: H2 })] }).model;
  assert.equal(moved.confirm, undefined, 'a new result clears the half-done confirmation');
  // watch() saying the same thing again keeps the open question (it used to close while the person was reading it); another entry closes it
  const again = stepCall(s1.model, { type: 'reconciled', results: [result('conflict', 'A', { storedHash: H1 })] }).model;
  assert.deepEqual(again.confirm, s1.model.confirm, 'the very same result keeps the second step open');
  assert.deepEqual(stepCall(again, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'store', confirm: true }).effects, s2.effects);
  assert.equal(stepCall(s1.model, { type: 'reconciled', results: [result('conflict', 'B', { storedHash: H1 })] }).model.confirm, undefined, 'another entry closes it');
  assert.equal(stepCall(s1.model, { type: 'reconciled', results: [result('undecidable', 'A', { storedHash: H1 })] }).model.confirm, undefined, 'another reason closes it');
  checks += 4;
  const st = stepCall(moved, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'store', confirm: true });
  assert.deepEqual(st.effects.map((e) => e.kind), ['reconcile']); assert.equal(st.model.state, 'checking'); assert.equal(st.model.reason, 'stale');
  // seen with another id, or no storedHash: stale
  for (const bad of [{ id: 'B', storedHash: H1 }, { id: 'A' }, {}]) {
    const r = stepCall(nd, { type: 'user', action: 'resolve', role: 'operator', seen: bad, choice: 'drop' });
    assert.deepEqual(r.effects.map((e) => e.kind), ['reconcile']); assert.equal(r.model.state, 'checking');
  }
  // { set } choice is compared by identity
  const val = { v: 1n };
  const a1 = stepCall(nd, { type: 'user', action: 'resolve', role: 'operator', seen, choice: { set: val } }).model;
  assert.deepEqual(stepCall(a1, { type: 'user', action: 'resolve', role: 'operator', seen, choice: { set: { v: 1n } }, confirm: true }).effects, []);
  assert.equal(stepCall(a1, { type: 'user', action: 'resolve', role: 'operator', seen, choice: { set: val }, confirm: true }).effects[0].kind, 'resolve');
  // StaleDecisionError from the guard: checking + reconcile, nothing kept from the old screen
  const back = stepCall(s2.model, { type: 'decisionFailed', error: errors.stale });
  assert.equal(back.model.state, 'checking'); assert.equal(back.model.reason, 'stale'); assert.deepEqual(back.effects.map((e) => e.kind), ['reconcile']);
  // needs-decision without storedHash (a call outside the guard, 5.5): no resolve button and no resolve effect
  const ff = stepCall(initialCall(K), { type: 'callFailed', error: official.failFallible }).model;
  assert.equal(ff.state, 'needs-decision'); assert.deepEqual(callActions(ff, 'operator'), ['doctor-bundle']);
  assert.equal(stepCall(ff, { type: 'user', action: 'resolve', role: 'operator', seen: {}, choice: 'store' }).model.state, 'checking');
  // discard: unreadable (no id) and foreign (id), two steps
  const lk = stepCall(initialCall(K), { type: 'callFailed', error: errors.unreadable }).model;
  assert.equal(lk.state, 'locked');
  const d1 = stepCall(lk, { type: 'user', action: 'discard', role: 'operator', seen: {} }).model;
  assert.deepEqual(stepCall(d1, { type: 'user', action: 'discard', role: 'operator', seen: {}, confirm: true, reason: 'lost password' }).effects, [{ kind: 'discard', key: K, opts: { reason: 'lost password' } }]);
  const fg = stepCall(initialCall(K), { type: 'event', event: settled('foreign', 'A') }).model;
  assert.equal(stepCall(fg, { type: 'user', action: 'discard', role: 'operator', seen: {} }).model.state, 'checking', 'foreign discard without the id is stale');
  const f1 = stepCall(fg, { type: 'user', action: 'discard', role: 'operator', seen: { id: 'A' } }).model;
  assert.deepEqual(stepCall(f1, { type: 'user', action: 'discard', role: 'operator', seen: { id: 'A' }, confirm: true }).effects, [{ kind: 'discard', key: K, opts: { id: 'A' } }]);
  // I32 (다): 'drop' over a conflict (the call landed): step 1 flags it, the message says so and recommends 'store'; step 2 carries allowLanded
  { const d1 = stepCall(nd, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'drop' });
    assert.equal(d1.model.confirm?.landed, true);
    const cv = callView(d1.model, { role: 'operator' }).confirming!;
    assert.equal(cv.message, text('ko', 'operator.confirm.drop-landed')); assert.equal(cv.landed, true); assert.equal(cv.recommendLabel, text('ko', 'action.resolve.store'));
    assert.match(text('ko', 'operator.confirm.drop-landed'), /이미 반영됐어요/); assert.match(text('en', 'operator.confirm.drop-landed'), /already went through/);
    assert.deepEqual(stepCall(d1.model, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'drop', confirm: true }).effects,
      [{ kind: 'resolve', key: K, action: 'drop', seen: { id: 'A', storedHash: H1 }, allowLanded: true }]);
    // store / set on a conflict, and drop on undecidable (FailFallible): no flag, plain confirm
    assert.equal(s1.model.confirm?.landed, undefined); assert.equal(callView(s1.model, { role: 'operator' }).confirming?.landed, undefined);
    const und = stepCall(initialCall(K), { type: 'reconciled', results: [result('undecidable', 'A', { storedHash: H1 })] }).model;
    const u1 = stepCall(und, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'drop' });
    assert.equal(u1.model.confirm?.landed, undefined); assert.equal(callView(u1.model, { role: 'operator' }).confirming?.message, text('ko', 'operator.confirm'));
    assert.deepEqual(stepCall(u1.model, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'drop', confirm: true }).effects, [{ kind: 'resolve', key: K, action: 'drop', seen: { id: 'A', storedHash: H1 } }]);
    // a plain-confirm from step 1 of another kind cannot be turned into a landed drop (and the other way round)
    const forged = { ...s1.model, confirm: { action: 'resolve' as const, choice: 'drop' as const, seen: { ...seen } } };
    assert.deepEqual(stepCall(forged, { type: 'user', action: 'resolve', role: 'operator', seen, choice: 'drop', confirm: true }).effects, [], 'drop on a conflict needs the landed step 1');
  }
  ; ok('seen: resolve/discard only with the held seen, two steps, operator only; stale screen -> checking + reconcile');
}

// ---------------------------------------------------------------------------------------------------------------
// 5. 5.5 official errors (4 rows) and the guard's error kinds.
{
  const st = (e: unknown) => { const t = fromError(e); return t.reason ? `${t.state}.${t.reason}` : t.state; };
  // row 1: TxFailedError FailEntirely -> reconcile (FABLE must-fix 6), FailFallible -> needs-decision
  assert.equal(st(official.failEntirely), 'checking.after-fail');
  let m = stepCall(initialCall(K), { type: 'callFailed', error: official.failEntirely }).model;
  assert.equal(stepCall(m, { type: 'reconciled', results: [] }).model.state, 'halted', 'no journal entry: halted.unguarded-call');
  assert.equal(stepCall(m, { type: 'reconciled', results: [] }).model.reason, 'unguarded-call');
  assert.equal(stepCall(m, { type: 'reconciled', results: [result('pending', 'A', { detail: 'landed in block 3 as FailEntirely, …' })] }).model.reason, 'failed-until-ttl');
  assert.equal(st(official.failFallible), 'needs-decision.fail-fallible');
  // row 2: InsufficientFunds only with the not-sent mark
  assert.equal(st(errors.notSentFunds), 'not-sent.insufficient-funds');
  assert.equal(st(official.insufficientRaw), 'checking.unknown');
  // row 3: ledger8 deploy errors
  assert.equal(st(official.ledger8Unconfirmed), 'halted.deploy-unsettled'); assert.equal(st(official.ledger8NotStored), 'halted.deploy-unsettled');
  // row 4: #1746 names (no adoptFromError)
  assert.equal(st(official.ledger9NotStored), 'needs-decision.not-stored'); assert.equal(st(official.ledger9Unconfirmed), 'needs-decision.unconfirmed');
  // guard first (5.1.4): a CallNotStoredError that also carried an official code is read as the guard's result
  assert.equal(st(Object.assign(new (errors.notStoredPending.constructor as any)(info('A'), 'pending', 'x', 1, {}), { code: 'MIDNIGHT_JS_C_TX_FAILED' })), 'pending');
  // guard errors
  assert.equal(st(errors.notSent), 'not-sent'); assert.equal(st(errors.notSentRejected), 'not-sent.wallet-rejected');
  assert.equal(st(errors.value), 'not-sent.value'); assert.equal(st(errors.coin), 'not-sent.coin-conflict');
  assert.equal(st(errors.pendingCall), 'checking.pending-call', 'PendingCallError is "not sent" but never retry');
  assert.equal(st(errors.pendingCallSettled), 'needs-decision.conflict'); assert.equal(st(errors.pendingCallHealed), 'checking.pending-call');
  assert.deepEqual(fromError(errors.pendingCallSettled).seen, { id: 'A', storedHash: H2 });
  assert.equal(st(errors.unreadable), 'locked.unreadable'); assert.equal(st(errors.stale), 'checking.stale');
  assert.equal(st(errors.invariant), 'halted.invariant'); assert.equal(st(errors.unknown), 'checking.unknown'); assert.equal(st(errors.thrownString), 'checking.unknown');
  assert.equal(st(errors.notStoredConflict), 'needs-decision.conflict'); assert.deepEqual(fromError(errors.notStoredConflict).seen, { id: 'A', storedHash: H2 });
  // a refused decision never shows "retry"
  assert.equal(stepCall(inState('needs-decision'), { type: 'decisionFailed', error: errors.notSent }).model.state, 'checking');
  checks += 26; ok('5.5: 4 official rows (FailEntirely -> reconcile, never retry) + guard error kinds');
}

// ---------------------------------------------------------------------------------------------------------------
// 6. Times (B3: chainTime / settlesAfter; 6.2 fallback retryAfterMs) and the import block.
{
  const m = stepCall(initialCall(K), { type: 'callFailed', error: errors.notStoredPending, at: 1_000 }).model;
  assert.equal(m.state, 'pending'); assert.equal(remainingMs(m), 62 * 60_000); assert.equal(remainingMs(m, 61_000), 61 * 60_000);
  assert.match(callView(m, { nowMs: 1_000 }).countdown!, /약 62분/); assert.equal(callView(m).feeNote, text('ko', 'fee-note'));
  const r = stepCall(initialCall(K), { type: 'reconciled', results: [result('pending', 'A', { retryAfterMs: 30_000 })], at: 0 }).model;
  assert.equal(remainingMs(r, 10_000), 20_000); assert.equal(callView(r, { nowMs: 10_000, lang: 'en' }).countdown, text('en', 'countdown.soon'));
  let b = stepCall(inState('idle'), { type: 'importApplying', on: true }).model;
  assert.deepEqual(callActions(b), []); assert.deepEqual(stepCall(b, { type: 'user', action: 'call' }).effects, []);
  b = stepCall(inState('not-sent'), { type: 'importApplying', on: true }).model;
  assert.deepEqual(stepCall(b, { type: 'user', action: 'retry' }).effects, []);
  b = stepCall(b, { type: 'importApplying', on: false }).model;
  assert.deepEqual(stepCall(b, { type: 'user', action: 'retry' }).effects, [{ kind: 'callTx', key: K }]);
  checks += 10; ok('times: chain-based countdown, retryAfterMs fallback; import-applying blocks call and retry');
}

// ---------------------------------------------------------------------------------------------------------------
// 7. 5.2 import: 10 verdicts -> 6 screens -> actions; the flow; stale choices.
{
  const dev = { generation: 3, stateHash: 'dh' };
  const want: Record<string, { screen: string; user: string[]; operator: string[] }> = {
    fresh: { screen: 'ok', user: [], operator: [] }, newer: { screen: 'ok', user: [], operator: [] }, same: { screen: 'ok', user: [], operator: [] },
    carried: { screen: 'carried', user: [], operator: [] }, older: { screen: 'older', user: [], operator: ['allow-rollback'] },
    diverged: { screen: 'choose', user: [], operator: ['take-backup'] }, unknown: { screen: 'choose', user: [], operator: ['take-backup'] },
    busy: { screen: 'blocked', user: [], operator: [] }, foreign: { screen: 'blocked', user: [], operator: [] },
    unreadable: { screen: 'unreadable', user: ['reenter-password'], operator: [] },
  };
  assert.equal(VERDICTS.length, 10); assert.equal(IMPORT_SCREENS.length, 6);
  const screens = new Set<string>();
  for (const v of VERDICTS) {
    const rv = rowView({ key: 'k', verdict: v, device: dev, outcome: v === 'carried' ? { outcome: 'pending' } : undefined });
    assert.deepEqual({ screen: rv.screen, user: [...rv.user], operator: [...rv.operator] }, want[v], v); screens.add(rv.screen);
  }
  assert.equal(screens.size, 6);
  assert.equal(rowView({ key: 'k', verdict: 'carried', outcome: { outcome: 'conflict', storedHash: 'h' } }).callState, 'needs-decision');
  assert.equal(rowView({ key: 'k', verdict: 'carried', outcome: { outcome: 'stored' } }).callState, 'done');
  assert.equal(rowView({ key: 'k', verdict: 'fresh', sourceMayContinue: true }).copyKey, 'import.ok.source-may-continue');
  assert.deepEqual([...rowView({ key: 'k', verdict: 'newer', tombstone: true, device: dev }).operator], ['allow-delete']); // FABLE must-fix 4-3
  assert.equal(rowView({ verdict: 'foreign', network: true }).copyKey, 'import.foreign.network');

  let im = initialImport();
  const s = (i: Parameters<typeof stepImport>[1]) => { const r = stepImport(im, i); im = r.model; return r.effects; };
  assert.deepEqual(s({ type: 'user', action: 'apply' }), []); // nothing to apply yet
  assert.deepEqual(s({ type: 'user', action: 'pick' }), [{ kind: 'inspect' }]); assert.equal(im.state, 'import-reading');
  const rows: ImportRow[] = [{ key: 'k1', verdict: 'older', device: dev }, { key: 'k2', verdict: 'diverged', device: dev }, { key: 'k3', verdict: 'busy' }, { key: 'k4', verdict: 'fresh' }];
  assert.deepEqual(s({ type: 'inspected', rows }), [{ kind: 'reconcile', key: 'k3' }], 'busy: its open call is looked at without asking'); assert.equal(im.state, 'import-review');
  // nobody has to choose: no row offers a question to a user, and applying right away carries no choice (portable keeps the device value)
  { const v = importView(im); assert.deepEqual(v.rows.map((r) => r.actions.length), [0, 0, 0, 0]); assert.equal(v.canApply, true);
    assert.deepEqual(stepImport(im, { type: 'user', action: 'apply' }).effects, [{ kind: 'importBackup', choices: {} }]);
    assert.ok(importView(im, { role: 'operator' }).rows.flatMap((r) => r.actions).every((a) => a.operatorOnly), 'every action on a row can lose a value: behind 자세히');
    const none = { ...im, rows: rows.slice(0, 3) }; assert.equal(importView(none).canApply, false); assert.equal(importView(none).message, text('ko', 'import-review.nothing')); }
  s({ type: 'user', action: 'take-backup', key: 'k2', seen: dev }); assert.equal(im.state, 'import-review'); // user role: refused
  assert.deepEqual(im.choices, {});
  s({ type: 'user', action: 'take-backup', key: 'k2', seen: dev, role: 'operator' }); assert.equal(im.confirm?.key, 'k2'); assert.deepEqual(im.choices, {});
  s({ type: 'user', action: 'take-backup', key: 'k2', seen: dev, role: 'operator', confirm: true });
  assert.deepEqual(im.choices, { k2: { take: 'backup', seen: dev } });
  { const r = importView(im, { role: 'operator' }).rows[1]; assert.equal(r.message, text('ko', 'import.chosen.backup')); assert.deepEqual(r.actions.map((a) => a.id), ['keep-device']);
    assert.deepEqual(stepImport(im, { type: 'user', action: 'keep-device', key: 'k2' }).model.choices, im.choices, 'a user cannot change it');
    assert.deepEqual(stepImport(im, { type: 'user', action: 'keep-device', key: 'k2', role: 'operator' }).model.choices, {}, 'a choice can be taken back'); }
  s({ type: 'user', action: 'allow-rollback', key: 'k1', seen: dev, role: 'operator' });
  s({ type: 'user', action: 'allow-rollback', key: 'k1', seen: dev, role: 'operator', confirm: true }); // no reason: nothing
  assert.equal(im.choices.k1, undefined);
  s({ type: 'user', action: 'allow-rollback', key: 'k1', seen: dev, role: 'operator', confirm: true, reason: 'wrong vote' });
  assert.deepEqual(im.choices.k1, { allowRollback: true, reason: 'wrong vote', seen: dev });
  assert.equal(importView(im, { role: 'operator' }).rows.length, 4);

  // whole-file unreadable (no key): reenter-password works from core; other actions without a key do nothing
  { let w = initialImport();
    const sw = (i: Parameters<typeof stepImport>[1]) => { const r = stepImport(w, i); w = r.model; return r.effects; };
    sw({ type: 'user', action: 'pick' }); sw({ type: 'inspected', rows: [{ verdict: 'unreadable' }] });
    assert.deepEqual(sw({ type: 'user', action: 'keep-device' }), []); assert.equal(w.state, 'import-review');
    assert.deepEqual(sw({ type: 'user', action: 'reenter-password' }), [{ kind: 'askPassword' }]); assert.equal(w.state, 'import-idle'); }
  // cancel: first click -> back; a second click without a new first one does nothing
  { let w = initialImport();
    const sw = (i: Parameters<typeof stepImport>[1]) => { const r = stepImport(w, i); w = r.model; return r.effects; };
    sw({ type: 'user', action: 'pick' }); sw({ type: 'inspected', rows: [{ key: 'k2', verdict: 'diverged', device: dev }] });
    const op = { key: 'k2', seen: dev, role: 'operator' as const };
    sw({ type: 'user', action: 'take-backup', ...op }); assert.ok(w.confirm);
    assert.equal(importView(w, { role: 'operator' }).confirming?.cancelLabel, text('ko', 'action.cancel')); assert.equal(importView(w).confirming, undefined);
    assert.deepEqual(sw({ type: 'user', action: 'cancel' }), []); assert.equal(w.confirm, undefined); assert.equal(w.state, 'import-review');
    sw({ type: 'user', action: 'take-backup', ...op, confirm: true }); assert.deepEqual(w.choices, {}, 'confirm after cancel does nothing');
    sw({ type: 'user', action: 'cancel' }); assert.equal(w.state, 'import-review'); }
  // fromPortableRow
  assert.deepEqual(fromPortableRow({ verdict: 'foreign', detail: 'a backup of another network (x)' }), { verdict: 'foreign', network: true });
  assert.deepEqual(fromPortableRow({ verdict: 'foreign', detail: 'a backup of another account' }), { verdict: 'foreign' });
  assert.deepEqual(fromPortableRow({ key: 'k', verdict: 'newer', seen: { generation: 2, stateHash: 'h' }, needs: 'allowDelete', detail: '' }), { key: 'k', verdict: 'newer', device: { generation: 2, stateHash: 'h' }, tombstone: true });
  const eff = s({ type: 'user', action: 'apply' }); assert.equal(im.state, 'import-applying');
  assert.deepEqual(eff, [{ kind: 'importBackup', choices: { k2: { take: 'backup', seen: dev }, k1: { allowRollback: true, reason: 'wrong vote', seen: dev } } }]);
  assert.equal(importView(im).blocksCalls, true);
  // stale at apply time: nothing written, read again, choices gone
  assert.deepEqual(s({ type: 'applyFailed', error: Object.assign(new Error('x'), { name: 'StaleImportChoiceError' }) }), [{ kind: 'inspect' }]);
  assert.equal(im.state, 'import-reading'); assert.deepEqual(im.choices, {});
  s({ type: 'inspected', rows });
  // stale screen: a choice with an old device value is refused before anything is chosen
  assert.deepEqual(s({ type: 'user', action: 'take-backup', key: 'k2', seen: { generation: 2, stateHash: 'old' }, role: 'operator' }), [{ kind: 'inspect' }]);
  assert.equal(im.state, 'import-reading'); assert.equal(im.reason, 'stale');
  s({ type: 'inspected', rows }); s({ type: 'user', action: 'apply' }); s({ type: 'applied', rows }); assert.equal(im.state, 'import-done');
  s({ type: 'user', action: 'pick' }); s({ type: 'inspectFailed', error: Object.assign(new Error('x'), { name: 'ImportOfflineError' }) });
  assert.equal(im.state, 'import-error'); assert.equal(importView(im).message, text('ko', 'import-error.offline'));
  s({ type: 'user', action: 'reset' }); assert.equal(im.state, 'import-idle');
  checks += 30; ok('5.2: 10 verdicts -> 6 screens -> actions; flow; busy -> reconcile; stale choice refused; import-applying blocks calls');
}

// ---------------------------------------------------------------------------------------------------------------
// 8. 5.4 this device (6 rows; private-outbox is not built).
{
  const rows: [Parameters<typeof deviceState>[0], string, string[], string[]][] = [
    [{ unlocked: false }, 'vault-locked', ['enter-password'], []],
    [{ unlocked: true, meta: 'present' }, 'present', [], []],
    [{ unlocked: true, meta: 'absent' }, 'absent', ['import-backup'], []],
    [{ unlocked: true, meta: 'tombstone' }, 'absent', ['import-backup'], []],
    [{ unlocked: true, readFailed: true }, 'unreadable', ['reenter-password'], []],
    [{ unlocked: true, meta: 'present', pendingEntry: true }, 'recovering', [], []],
    [{ unlocked: true, meta: 'present', foreignNetwork: true }, 'foreign-network', [], ['archive', 'rebase-network']],
  ];
  for (const [f, s, u, o] of rows) {
    assert.equal(deviceState(f), s); assert.deepEqual(deviceActions(deviceState(f)), u); assert.deepEqual(deviceActions(deviceState(f), 'operator'), [...u, ...o]);
  }
  assert.equal(DEVICE_STATES.length, 6); assert.ok(!(DEVICE_STATES as readonly string[]).includes('private-outbox'));
  // absent never suggests doing it again / making a new value
  assert.ok(!deviceView({ unlocked: true, meta: 'absent' }).actions.some((a) => /call|retry|new/.test(a.id)));
  checks += 22; ok('5.4: 6 device rows; absent points to the original device or a backup, never a new value');
}

// ---------------------------------------------------------------------------------------------------------------
// 8b. S8 (I35 / I47, ACCEPT-S8 5 "ui 갈래"): WalletRefusedError and RefusedCallLandedError are told apart, the three new
// reasons are read, a refused entry that lands later is "it went through after all", never "try again".
{
  const st = (e: unknown) => { const t = fromError(e); return t.reason ? `${t.state}.${t.reason}` : t.state; };
  const claimsRetry = (l: Lang, k: string) => RETRY_CLAIMS[l].some((re) => re.test(text(l, k)));
  // WalletRefusedError: not sent, retry offered, but its entry is kept (refusedEntry), not closed
  assert.equal(st(errors.walletRefused), 'not-sent.wallet-refused');
  assert.equal(fromError(errors.walletRefused).entryId, 'A'); assert.equal(fromError(errors.walletRefused).settlesAfter, '2026-12-19T13:02:00.000Z');
  assert.notEqual(st(errors.walletRefused), st(errors.notSentRejected), 'a refusal at submit is not the pre-submit wallet-rejected line');
  let m = stepCall(initialCall(K), { type: 'event', event: { kind: 'journal', entry: info('A', 'built') } }).model;
  m = stepCall(m, { type: 'event', event: { kind: 'beforeSubmit', entry: info('A', 'submitting') } }).model;
  m = stepCall(m, { type: 'callFailed', error: errors.walletRefused }).model;
  assert.equal(copyKey(m), 'not-sent.wallet-refused'); assert.deepEqual(callActions(m), ['retry']); assert.ok(!m.closed.includes('A'), 'the refused entry is kept: not closed');
  assert.match(text('ko', 'not-sent.wallet-refused'), /이 기기에서라면 다시 해도 괜찮아요/, '"fine" only on this device (same journal)');
  assert.ok(!/아무것도 바뀌지 않았/.test(text('ko', 'not-sent.wallet-refused')), 'a refusal never says nothing changed (it may still land)');
  // watch(): the kept entry is asked again (refused-until-ttl): still not-sent with retry, never "wait, do not send"
  m = stepCall(m, { type: 'event', event: settled('pending', 'A', { entry: refusedInfo('A'), reason: 'refused-until-ttl', retryAfterMs: 60_000 } as never) }).model;
  assert.equal(copyKey(m), 'not-sent.refused-until-ttl'); assert.deepEqual(callActions(m), ['retry']);
  // it lands after all (the wallet had relayed it): done, "went through after all", no retry claim anywhere
  const landed = stepCall(m, { type: 'event', event: settled('stored', 'A', { entry: refusedInfo('A') } as never) }).model;
  assert.equal(copyKey(landed), 'done.refused-landed'); assert.deepEqual(callActions(landed), ['confirm']);
  for (const l of ['ko', 'en'] as Lang[]) assert.ok(!claimsRetry(l, 'done.refused-landed'), `${l} done.refused-landed claims a retry`);
  assert.match(text('ko', 'done.refused-landed'), /결국 반영됐어요/);
  // the same through reconcile() results
  assert.equal(copyKey(stepCall(m, { type: 'reconciled', results: [result('stored', 'A', { entry: refusedInfo('A') })] }).model), 'done.refused-landed');
  // RefusedCallLandedError: the new call (entry B) was not sent; done, both entries closed (late events of B ignored)
  let n = stepCall(initialCall(K), { type: 'event', event: { kind: 'journal', entry: info('B', 'built') } }).model;
  n = stepCall(n, { type: 'callFailed', error: errors.refusedLanded }).model;
  assert.equal(copyKey(n), 'done.refused-landed'); assert.equal(n.entryId, 'A'); assert.ok(n.closed.includes('A') && n.closed.includes('B'));
  assert.equal(stepCall(n, { type: 'event', event: { kind: 'submitted', entry: info('B', 'submitted') } }).model, n, 'a late event of the unsent call is dropped');
  assert.notEqual(st(errors.refusedLanded), st(errors.pendingCallHealed), 'RefusedCallLandedError is not "an earlier call is open"');
  assert.equal(st(errors.refusedLandedPartly), 'needs-decision.undecidable', 'a refused call that landed only partly is a person\'s');
  // 'resent' (I47): pending, no retry, its own line
  const rs = stepCall(inState('pending'), { type: 'event', event: settled('pending', 'A', { reason: 'resent', retryAfterMs: 5_000 } as never) }).model;
  assert.equal(copyKey(rs), 'pending.resent'); assert.deepEqual(callActions(rs, 'operator'), []);
  // 'no-wallet-answer' (I49): the same, and it says to look at the wallet
  const nw = stepCall(inState('pending'), { type: 'event', event: settled('pending', 'A', { reason: 'no-wallet-answer', retryAfterMs: 5_000 } as never) }).model;
  assert.equal(copyKey(nw), 'pending.no-wallet-answer'); assert.deepEqual(callActions(nw, 'operator'), []);
  // 'hand-over-refused' (I47): the same, and it says to wait (opening the wallet alone sends nothing, R10); never "do it again" (a guard without holdUntold would send a new one too)
  const hr = stepCall(inState('pending'), { type: 'event', event: settled('pending', 'A', { reason: 'hand-over-refused', retryAfterMs: 5_000 } as never) }).model;
  assert.equal(copyKey(hr), 'pending.hand-over-refused'); assert.deepEqual(callActions(hr, 'operator'), []); assert.match(text('ko', 'pending.hand-over-refused'), /결과가 정해질 때까지 기다려/);
  // 'landed-untold' (I50, a guard with holdUntold): done, and confirming it acknowledges the entry; a press held for it is done too, both entries closed
  const lu = stepCall(inState('pending'), { type: 'event', event: settled('stored', 'A', { reason: 'landed-untold', journal: 'kept' } as never) }).model;
  assert.equal(copyKey(lu), 'done.landed-untold'); assert.deepEqual(callActions(lu), ['confirm']);
  assert.deepEqual(stepCall(lu, { type: 'user', action: 'confirm' }).effects, [{ kind: 'acknowledge', key: K, id: 'A' }]);
  const heldErr = (sameRequest?: boolean) => Object.assign(new PendingCallError({ ...info('A', 'submitted') } as never, 'held', { ...result('stored', 'A', {}), reason: 'landed-untold', journal: 'removed', ...(sameRequest === undefined ? {} : { sameRequest }) } as never));
  const hp = stepCall(stepCall(initialCall(K), { type: 'event', event: { kind: 'journal', entry: info('B', 'built') } }).model, { type: 'callFailed', error: heldErr(true) }).model;
  assert.equal(copyKey(hp), 'done.landed-untold'); assert.ok(hp.closed.includes('B')); assert.equal(copyKey(stepCall(initialCall(K), { type: 'callFailed', error: heldErr(false) }).model), 'checking.pending-call', 'another request: not this one\'s end');
  for (const l of ['ko', 'en'] as Lang[]) for (const k of ['done.landed-untold', 'pending.hand-over-refused']) assert.ok(!claimsRetry(l, k), `${l} ${k} claims a retry`);
  // 'double-landing' (I35 8): a person decides; 'drop' is a drop over a landed call (two steps, allowLanded)
  let d = stepCall(inState('pending'), { type: 'event', event: settled('conflict', 'A', { reason: 'double-landing', storedHash: H2 } as never) }).model;
  assert.equal(copyKey(d), 'needs-decision.double-landing'); assert.equal(callView(d, { role: 'operator' }).operatorMessage, text('ko', 'operator.needs-decision.double-landing'));
  d = stepCall(d, { type: 'user', action: 'resolve', role: 'operator', seen: { id: 'A', storedHash: H2 }, choice: 'drop' }).model;
  assert.equal(d.confirm?.landed, true);
  { const c = callView(d, { role: 'operator' }).confirming!; assert.equal(c.message, text('ko', 'operator.confirm.drop-double')); assert.equal(c.recommendLabel, undefined, 'nothing is recommended when both may have landed'); }
  const de = stepCall(d, { type: 'user', action: 'resolve', role: 'operator', seen: { id: 'A', storedHash: H2 }, choice: 'drop', confirm: true }).effects;
  assert.deepEqual(de, [{ kind: 'resolve', key: K, action: 'drop', seen: { id: 'A', storedHash: H2 }, allowLanded: true }]);
  // an entry moved aside (key <slot>.r.<id>, its own model in the driver): quiet while it waits or once gone, shown when it double-lands
  const AK = `${K}.r.R`;
  const aside = (o: Parameters<typeof settled>[0], extra: object) => ({ type: 'event', event: { ...settled(o, 'R', extra as never), entry: refusedInfo('R', true) } } as CallInput);
  assert.equal(stepCall(initialCall(AK), aside('pending', { reason: 'refused-until-ttl' })).model.state, 'idle');
  assert.equal(stepCall(initialCall(AK), aside('dropped', { reason: 'expired' })).model.state, 'idle', 'an aside refusal that never landed says nothing (no "do it again")');
  const ad = stepCall(initialCall(AK), aside('conflict', { reason: 'double-landing', storedHash: H1 }));
  assert.equal(copyKey(ad.model), 'needs-decision.double-landing'); assert.deepEqual(ad.model.seen, { id: 'R', storedHash: H1 });
  // portable N3 results and applied (ImportReport.applied)
  assert.deepEqual(fromPortableRow({ key: 'k', verdict: 'fresh', outcome: 'undone', detail: 'x' }), { key: 'k', verdict: 'fresh', result: 'undone' });
  for (const r of ['written', 'not-written', 'undone', 'undo-failed', 'race', 'error'] as const) {
    assert.equal(fromPortableRow({ key: 'k', verdict: 'newer', outcome: r, detail: 'x' }).result, r);
    assert.equal(rowView({ key: 'k', verdict: 'newer', result: r }).copyKey, `import.result.${r}`);
  }
  assert.equal(fromPortableRow({ key: 'k', verdict: 'fresh', outcome: 'written', detail: 'x' }).result, 'written');
  assert.equal(fromPortableRow({ key: 'k', verdict: 'carried', outcome: 'written', detail: 'x' }).result, undefined, 'a carried call: the call screen speaks');
  for (const applied of ['partial', 'none'] as const) {
    const im = stepImport({ ...initialImport(), state: 'import-applying' }, { type: 'applied', rows: [{ key: 'k', verdict: 'fresh', result: 'not-written' }], applied });
    assert.equal(importView(im.model).message, text('ko', `import-done.${applied}`)); assert.equal(importView(im.model).rows[0].message, text('ko', 'import.result.not-written'));
  }
  assert.equal(importView(stepImport({ ...initialImport(), state: 'import-applying' }, { type: 'applied', rows: [], applied: 'all' }).model).message, text('ko', 'import-done'));
  checks += 50; ok('S8: WalletRefusedError (kept entry, retry on this device) vs RefusedCallLandedError (done) vs pre-submit wallet-rejected; refused-until-ttl / resent / double-landing; a refused entry that lands: "went through after all"; aside entries; portable not-written / undone / undo-failed / race / error, applied partial / none');
}

// ---------------------------------------------------------------------------------------------------------------
// 9. Copy (5.1.3): both languages, same keys, every key in use exists, "do it again" only in not-sent / dropped,
// Korean plain 해요체 without jargon.
{
  const ko = Object.keys(COPY.ko).sort(); const en = Object.keys(COPY.en).sort();
  assert.deepEqual(ko, en, 'ko and en have the same keys');
  const used = new Set<string>();
  for (const s of CALL_STATES) used.add(s);
  for (const k of ['checking.start', 'checking.stale', 'checking.pending-call', 'checking.after-fail', 'checking.deciding', 'checking.unknown',
    'not-sent.insufficient-funds', 'not-sent.wallet-rejected', 'not-sent.coin-conflict', 'not-sent.value', 'dropped.failed', 'pending.failed-until-ttl',
    'locked.unreadable', 'halted.invariant', 'halted.deploy-unsettled', 'halted.unguarded-call',
    'operator.needs-decision.conflict', 'operator.needs-decision.undecidable', 'operator.needs-decision.fail-fallible', 'operator.needs-decision.not-stored',
    'operator.needs-decision.unconfirmed', 'operator.locked', 'operator.foreign', 'operator.confirm', 'operator.confirm.drop-landed', 'close-warning', 'close-warning.deploy', 'fee-note',
    'countdown.minutes', 'countdown.soon', 'import-error.offline', 'import-reading.stale',
    'done.refused-landed', 'not-sent.wallet-refused', 'not-sent.refused-until-ttl', 'pending.no-wallet-answer', 'pending.resent', 'pending.hand-over-refused', 'done.landed-untold', 'needs-decision.double-landing', 'operator.needs-decision.double-landing',
    'needs-decision.conflict', 'needs-decision.undecidable', 'operator.confirm.drop-double', 'operator.choice.store', 'operator.choice.drop', 'action.more', 'action.backup-first', 'export-done.partial',
    'import-review.nothing', 'import.same', 'import.chosen.backup', 'import.chosen.delete', 'import.result.written', 'action.keep-device',
    'import-done.partial', 'import-done.none', 'import.result.not-written', 'import.result.undone', 'import.result.undo-failed', 'import.result.race', 'import.result.error']) used.add(k);
  for (const s of CALL_STATES) for (const a of [...ACTIONS[s].user, ...ACTIONS[s].operator]) used.add(a === 'resolve' ? 'action.resolve.store' : `action.${a}`);
  ['action.resolve.drop', 'action.resolve.set'].forEach((k) => used.add(k));
  for (const v of VERDICTS) { const rv = rowView({ key: 'k', verdict: v, device: { generation: 1, stateHash: 'h' } }); used.add(rv.copyKey); [...rv.user, ...rv.operator].forEach((a) => used.add(`action.${a}`)); }
  ['import.ok.source-may-continue', 'import.ok.delete', 'import.foreign.network', 'action.allow-delete', 'action.pick', 'action.apply', 'action.reset'].forEach((k) => used.add(k));
  for (const s of ['import-idle', 'import-reading', 'import-review', 'import-applying', 'import-done', 'import-error']) used.add(s);
  for (const s of DEVICE_STATES) { used.add(s); deviceActions(s, 'operator').forEach((a) => used.add(`action.${a}`)); }
  for (const k of used) for (const l of ['ko', 'en'] as Lang[]) assert.ok(COPY[l][k] !== undefined, `${l} copy missing: ${k}`);
  // reason copy keys produced by the reducer all exist
  // (a reason without its own user line falls back to the state's line, e.g. needs-decision.conflict: the user sees the
  // general text, the operator panel the specific one)
  for (const s of CALL_STATES) { const k = copyKey(inState(s)); assert.ok((COPY.ko[k] ?? COPY.ko[s]) !== undefined, `copy for ${k}`); if (ACTIONS[s].visible.operatorPanel) assert.ok(COPY.ko[`operator.${k}`] !== undefined || s !== 'needs-decision', `operator copy ${k}`); }
  // "doing it again is fine" only under not-sent* / dropped* (I35)
  for (const l of ['ko', 'en'] as Lang[]) for (const [k, s] of Object.entries(COPY[l])) {
    if (k.startsWith('action.')) continue; // button labels: shown only where the action is allowed (table)
    const claims = RETRY_CLAIMS[l].some((re) => re.test(s));
    const allowed = RETRY_CLAIM_PREFIXES.some((p) => k === p || k.startsWith(`${p}.`));
    if (claims) assert.ok(allowed, `${l}.${k} claims a retry is fine outside not-sent/dropped: ${s}`);
    if (l === 'ko' && (k === 'not-sent' || k === 'dropped' || k === 'dropped.failed')) assert.ok(claims, `${k} says it is fine to do it again`);
  }
  // Korean: 해요체, no jargon (user and operator copy)
  const JARGON = /트랜잭션|TTL|reconcile|resolve|discard|해시|일지|저널|journal|nonce|논스|인덱서|indexer|guard|가드|증명|proof|scope|vault|Level|genesis|제네시스|시드|seen|커밋|롤백|노드|체인|ledger|원장|DUST/i;
  for (const [k, s] of Object.entries(COPY.ko)) {
    assert.ok(!JARGON.test(s), `ko.${k} uses jargon: ${s}`);
    if (k.startsWith('action.') || k.startsWith('label.')) continue; // buttons and field labels are phrases, not sentences
    for (const sentence of s.split(/(?<=[.?!])\s+/)) assert.match(sentence, /(요|요\.|요\?)$/, `ko.${k} not 해요체: "${sentence}"`);
    assert.ok(!/습니다|합니다|한다\.|이다\./.test(s), `ko.${k} not plain 해요체`);
  }
  // the guard's detail never reaches the screen
  const m = stepCall(initialCall(K), { type: 'event', event: settled('conflict', 'A', { storedHash: H1, detail: 'SECRET-DETAIL landed in block 7' } as never) }).model;
  for (const l of ['ko', 'en'] as Lang[]) for (const role of ['user', 'operator'] as const) assert.ok(!JSON.stringify(callView(m, { lang: l, role })).includes('SECRET-DETAIL'));
  checks += used.size; ok(`copy: ${ko.length} keys in ko and en; ${used.size} used keys present; retry claims only in not-sent/dropped; 해요체, no jargon; detail never shown`);
}

const U1 = { calls: CALL_STATES.length, verdicts: VERDICTS.length, device: DEVICE_STATES.length, official: 4 };
console.log(`U1 rows covered: 5.1 ${U1.calls} + 5.2 ${U1.verdicts} + 5.4 ${U1.device} + 5.5 ${U1.official} = ${U1.calls + U1.verdicts + U1.device + U1.official}`);
console.log(`ui/core unit: ${checks} checks passed`);
