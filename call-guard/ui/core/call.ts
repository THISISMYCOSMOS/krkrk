// 5.1 call-state reducer. Pure: (model, input) -> { model, effects }. The app runs the effects against call-guard and
// feeds the outcome back as inputs.
import { fromError, fromOutcome, type Target } from './classify.ts';
import { ACTIONS } from './table.ts';
import {
  ENTRY_STATES, IN_FLIGHT, type CallEffect, type CallInput, type CallModel, type CallState, type ResolveChoice,
  type Role, type SeenView, type Step, type GuardEvent,
} from './types.ts';

const MAX_CLOSED = 16;
const MAX_LOG = 20;

export function initialCall(key: string): CallModel {
  return { key, state: 'idle', rank: 0, closed: [], importBlocking: false, operatorLog: [] };
}

const inFlight = (m: CallModel) => IN_FLIGHT.includes(m.state);
const same = (m: CallModel): Step<CallModel, CallEffect> => ({ model: m, effects: [] });
const close = (closed: readonly string[], id?: string) => (id && !closed.includes(id) ? [...closed, id].slice(-MAX_CLOSED) : closed);

const sameSeen = (a?: SeenView, b?: SeenView) => a?.id === b?.id && a?.storedHash === b?.storedHash;

/** Move to a new screen: everything about the old screen (seen, pending confirmation, times) goes. */
function go(m: CallModel, t: Target, rank: number, at?: number): CallModel {
  const n: CallModel = { key: m.key, state: t.state, rank, closed: m.closed, importBlocking: m.importBlocking, operatorLog: m.operatorLog };
  if (t.reason !== undefined) n.reason = t.reason;
  const id = t.entryId ?? (t.state === 'checking' || t.state === 'halted' ? m.entryId : undefined);
  if (id !== undefined) n.entryId = id;
  if (t.seen !== undefined) n.seen = { ...t.seen };
  if (t.retryAfterMs !== undefined) n.retryAfterMs = t.retryAfterMs;
  if (t.chainTime !== undefined) n.chainTime = t.chainTime;
  if (t.settlesAfter !== undefined) n.settlesAfter = t.settlesAfter;
  if (t.journal !== undefined) n.journal = t.journal;
  if (at !== undefined && (t.retryAfterMs !== undefined || t.settlesAfter !== undefined)) n.at = at;
  if (t.afterFlowFail) n.afterFlowFail = true;
  if (t.terminal) n.closed = close(n.closed, id);
  // watch() reports a waiting entry again and again: the very same screen (entry, reason, seen) keeps the open second step,
  // so the question does not close while a person reads it. Anything different drops it, as before (I32).
  if (m.confirm && n.state === m.state && n.reason === m.reason && n.entryId === m.entryId && sameSeen(n.seen, m.seen) && sameSeen(m.confirm.seen, m.seen)) n.confirm = m.confirm;
  return n;
}
function apply(m: CallModel, t: Target, rank: number, at?: number): Step<CallModel, CallEffect> {
  const model = go(m, t, rank, at);
  return { model, effects: t.reconcile ? [{ kind: 'reconcile', key: m.key }] : [] };
}

const keyOfEvent = (e: GuardEvent): string | undefined => ('entry' in e && e.entry ? e.entry.key : 'key' in e ? e.key : undefined);
const idOfEvent = (e: GuardEvent): string | undefined => ('entry' in e && e.entry && 'id' in e.entry ? (e.entry as { id: string }).id : undefined);
const RANK = { journal: 1, beforeSubmit: 2, submitted: 3, settled: 4 } as const;

function onEvent(m: CallModel, e: GuardEvent, at?: number): Step<CallModel, CallEffect> {
  if (keyOfEvent(e) !== m.key) return same(m);
  if (e.kind === 'warning') return same({ ...m, operatorLog: [...m.operatorLog, { code: e.code, detail: e.detail }].slice(-MAX_LOG) });
  const id = idOfEvent(e);
  if (id !== undefined && m.closed.includes(id)) return same(m); // 5.1.4: a late event about an ended entry
  if (e.kind === 'stalled' || e.kind === 'stall-over') return same(m); // I54: nothing was handed over: the same step of the call as before
  if (e.kind === 'resolved') {
    if (inFlight(m)) return same(m);
    return apply({ ...m, closed: close(m.closed, id ?? m.entryId) }, { state: 'idle' }, 0);
  }
  if (e.kind === 'settled') {
    // While our own callTx runs, a settled event for another entry is callTx healing an older one (B1): callTx's own
    // result (value or PendingCallError.settled) tells what matters. Before our entry is journaled we cannot tell them apart.
    if (inFlight(m) && (m.entryId === undefined || id !== m.entryId)) return same(m);
    return apply(m, fromOutcome(e), RANK.settled, at);
  }
  // journal / beforeSubmit / submitted: phase order per entry id (5.1.4)
  const rank = e.kind === 'journal' ? (e.entry.phase === 'submitted' ? RANK.submitted : RANK.journal) : RANK[e.kind];
  if (id === m.entryId && rank <= m.rank) return same(m);
  if (id !== m.entryId && !inFlight(m) && m.state !== 'idle' && m.state !== 'checking' && !(['done', 'not-sent', 'dropped'] as CallState[]).includes(m.state)) {
    // A new call while this screen is about a person's / waiting entry: the guard would have refused it (one slot). Ignore.
    return same(m);
  }
  const state: CallState = rank === RANK.journal ? 'working' : rank === RANK.beforeSubmit ? 'submitting' : 'waiting';
  return apply(m, { state, entryId: id }, rank);
}

function onReconciled(m: CallModel, results: CallInput & { type: 'reconciled' }): Step<CallModel, CallEffect> {
  // a call that landed and that the person has confirmed is nothing open any more, though the guard may still list it (or be busy clearing it): confirm and the
  // next press can come before its acknowledge() is through
  const mine = results.results.filter((r) => r.key === m.key && !((r.outcome === 'stored' || r.outcome === 'busy') && r.entry && m.closed.includes(r.entry.id)));
  const r = mine[mine.length - 1];
  if (!r) {
    if (results.complete === false || !ENTRY_STATES.includes(m.state)) return same(m);
    if (m.afterFlowFail && m.state === 'checking') return apply(m, { state: 'halted', reason: 'unguarded-call' }, 0);
    return apply(m, { state: 'idle' }, 0);
  }
  const id = r.entry?.id;
  if (inFlight(m) && (r.outcome === 'busy' || id !== m.entryId)) return same(m); // our own lock / another entry
  if (id !== undefined && m.closed.includes(id)) return same(m);
  return apply(m, fromOutcome(r), RANK.settled, results.at);
}

const actionAllowed = (m: CallModel, a: string, role: Role) => {
  const row = ACTIONS[m.state];
  return row.user.includes(a as never) || (role === 'operator' && row.operator.includes(a as never));
};
const choiceEq = (a?: ResolveChoice, b?: ResolveChoice) =>
  a === b || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && Object.is(a.set, b.set));
/** I32: the screen's seen must be the one the model holds, field by field. resolve needs both fields present. */
export function seenMatches(held: SeenView | undefined, shown: SeenView | undefined, need: 'resolve' | 'discard'): boolean {
  if (!held || !shown) return false;
  if (need === 'resolve') return typeof held.id === 'string' && typeof held.storedHash === 'string' && held.id === shown.id && held.storedHash === shown.storedHash;
  return held.id === shown.id && (held.id !== undefined || shown.storedHash === undefined);
}
/** A stale screen tried to act: nothing is sent; look again. */
const stale = (m: CallModel): Step<CallModel, CallEffect> => apply(m, { state: 'checking', reason: 'stale', reconcile: true }, 0);

function onUser(m: CallModel, u: CallInput & { type: 'user' }): Step<CallModel, CallEffect> {
  const role = u.role ?? 'user';
  if (u.action === 'cancel') return m.confirm ? same({ ...m, confirm: undefined }) : same(m);
  if (!actionAllowed(m, u.action, role)) return same(m);
  switch (u.action) {
    case 'call': case 'retry':
      if (m.importBlocking) return same(m);
      return { model: go(m, { state: 'working' }, 0), effects: [{ kind: 'callTx', key: m.key }] };
    case 'confirm': return {
      model: go({ ...m, closed: close(m.closed, m.entryId) }, { state: 'idle' }, 0),
      // the guard keeps a refused call that landed (ACCEPTANCE-RC3 #1), or any with holdUntold (I50), until the person knows: they do now
      effects: m.state === 'done' && (m.reason === 'refused-landed' || m.reason === 'landed-untold') && m.entryId !== undefined ? [{ kind: 'acknowledge', key: m.key, id: m.entryId }] : [],
    };
    case 'recheck': return apply(m, { state: 'checking', reconcile: true }, 0);
    case 'reenter-password': return { model: m, effects: [{ kind: 'askPassword', key: m.key }] };
    case 'switch-account': return { model: m, effects: [{ kind: 'switchAccount', key: m.key }] };
    case 'doctor-bundle': return { model: m, effects: [{ kind: 'doctorBundle', key: m.key }] };
    case 'resolve': case 'discard': {
      const need = u.action;
      if (need === 'resolve' && u.choice === undefined) return same(m);
      if (!seenMatches(m.seen, u.seen, need)) return stale(m);
      // I32 (다): a conflict means the call landed; 'drop' keeps the stored state without it, so step 1 says so (landed) and step 2 allows it.
      const landed = need === 'resolve' && u.choice === 'drop' && m.state === 'needs-decision' && (m.reason === 'conflict' || m.reason === 'double-landing');
      if (!u.confirm) return same({ ...m, confirm: { action: need, choice: u.choice, seen: { ...u.seen! }, ...(landed ? { landed: true as const } : {}) } }); // step 1 of 2
      const c = m.confirm;
      if (!c || c.action !== need || !choiceEq(c.choice, u.choice) || !seenMatches(c.seen, u.seen, need) || (c.landed === true) !== landed) return same(m); // no step 1: nothing
      const seen = m.seen!;
      const effect: CallEffect = need === 'resolve'
        ? { kind: 'resolve', key: m.key, action: u.choice!, seen: { id: seen.id!, storedHash: seen.storedHash! }, ...(landed ? { allowLanded: true as const } : {}) }
        : { kind: 'discard', key: m.key, opts: { ...(seen.id !== undefined ? { id: seen.id } : {}), ...(u.reason ? { reason: u.reason } : {}) } };
      return { model: go(m, { state: 'checking', reason: 'deciding' }, 0), effects: [effect] };
    }
  }
}

export function stepCall(m: CallModel, input: CallInput): Step<CallModel, CallEffect> {
  switch (input.type) {
    case 'start': return inFlight(m) ? same(m) : apply(m, { state: 'checking', reason: 'start', reconcile: true }, 0);
    case 'event': return onEvent(m, input.event, input.at);
    case 'reconciled': return onReconciled(m, input);
    case 'callSettled': return same(go({ ...m, closed: close(m.closed, m.entryId) }, { state: 'done', entryId: m.entryId, terminal: true }, RANK.settled));
    case 'callFailed': {
      const t = fromError(input.error);
      // not sent: this call's entry is gone (I35), so its late events must not move the screen. S8 exceptions (and I110's: a call the node refused keeps its entry too):
      // WalletRefusedError keeps its entry (refusedEntry, the screen's entryId): its late landing must still move the
      // screen to "it went through after all"; RefusedCallLandedError ends both this call's entry (not sent) and the
      // refused one (stored).
      const ends = (t.state === 'not-sent' && t.reason !== 'wallet-refused' && t.reason !== 'node-refused') || (t.state === 'done' && (t.reason === 'refused-landed' || t.reason === 'landed-untold'));
      const base = ends ? { ...m, closed: close(m.closed, m.entryId) } : m;
      return apply(base, t, t.state === 'checking' ? 0 : RANK.settled, input.at);
    }
    case 'decisionFailed': {
      const t = fromError(input.error);
      // A refused decision never shows "not sent / retry": nothing about the call changed. Look again.
      if (t.state === 'not-sent') return apply(m, { state: 'checking', reason: 'unknown', reconcile: true }, 0);
      return apply(m, t, t.state === 'checking' ? 0 : RANK.settled, input.at);
    }
    case 'importApplying': return same({ ...m, importBlocking: input.on });
    case 'user': return onUser(m, input);
  }
}
