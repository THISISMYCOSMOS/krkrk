// Reading call-guard results and errors by shape (no instanceof: a bundle may hold two copies of the package, and
// official midnight-js errors are told apart by their registered `code` / `name`, CONTRACTS 5.5).
import type { CallState, SeenView, SettleResult, Outcome, JournalState } from './types.ts';

export interface Target {
  state: CallState;
  reason?: string;
  entryId?: string;
  seen?: SeenView;
  retryAfterMs?: number; chainTime?: string; settlesAfter?: string; journal?: JournalState;
  /** The entry reached an end (no later event about it may move the screen). */
  terminal?: boolean;
  /** Ask reconcile() now. */
  reconcile?: boolean;
  afterFlowFail?: boolean;
}

export const OUTCOMES: readonly Outcome[] = ['stored', 'dropped', 'pending', 'offline', 'undecidable', 'conflict', 'busy', 'unreadable', 'foreign'];

const NOT_SENT = Symbol.for('call-guard.notSent'); // the same registry mark call-guard's wasNotSent() reads (I35)
const isObj = (x: unknown): x is Record<string | symbol, any> => typeof x === 'object' && x !== null;
/** I35, by the package's registry mark: true only for errors call-guard marked "not sent". */
export const markedNotSent = (e: unknown): boolean => isObj(e) && e[NOT_SENT] === true;

const FAIL_ENTIRELY = /\bFailEntirely\b/; // decide.ts detail wording; changes only the copy reason, never the actions

/** 5.1: a guard outcome (settled event, reconcile() result, CallNotStoredError, PendingCallError.settled) as a screen. */
export function fromOutcome(r: { outcome: Outcome; detail?: string; entry?: { id?: string } | { key: string }; storedHash?: string; retryAfterMs?: number; chainTime?: string; settlesAfter?: string; journal?: JournalState }): Target {
  const entryId = r.entry && 'id' in r.entry && typeof r.entry.id === 'string' ? r.entry.id : undefined;
  const times = { retryAfterMs: r.retryAfterMs, chainTime: r.chainTime, settlesAfter: r.settlesAfter, journal: r.journal };
  const failed = FAIL_ENTIRELY.test(r.detail ?? '');
  switch (r.outcome) {
    case 'stored': return { state: 'done', entryId, terminal: true, journal: r.journal };
    case 'dropped': return { state: 'dropped', reason: failed ? 'failed' : undefined, entryId, terminal: true, journal: r.journal };
    case 'pending': return { state: 'pending', reason: failed ? 'failed-until-ttl' : undefined, entryId, ...times };
    case 'offline': return { state: 'offline', entryId, ...times };
    case 'busy': return { state: 'busy', entryId, ...times };
    case 'conflict': case 'undecidable':
      return { state: 'needs-decision', reason: r.outcome, entryId, seen: { id: entryId, storedHash: r.storedHash }, ...times };
    case 'unreadable': return { state: 'locked', reason: 'unreadable', entryId, seen: { id: entryId }, ...times };
    case 'foreign': return { state: 'foreign', entryId, seen: { id: entryId }, ...times };
  }
}

const isOutcome = (x: unknown): x is Outcome => typeof x === 'string' && (OUTCOMES as readonly string[]).includes(x);

/** Follows `cause` a few levels (call-guard wraps a foreign pre-submit error as NotSentError with the original as cause). */
function causes(e: unknown): Record<string | symbol, any>[] {
  const out: Record<string | symbol, any>[] = [];
  for (let x = e, i = 0; isObj(x) && i < 6; x = (x as any).cause, i++) out.push(x);
  return out;
}
const connectorCode = (e: unknown): string | undefined => causes(e).find((c) => c.type === 'DAppConnectorAPIError' && typeof c.code === 'string')?.code;

/**
 * Any error thrown by callTx, resolve()/discard() or an official midnight-js call. Order (5.1.4: guard first, then 5.5):
 * InvariantError → StaleDecisionError → CallNotStoredError → PendingCallError → JournalUnreadableError → other I35
 * "not sent" errors → official errors → anything else (may still land: checking + reconcile, never "retry").
 */
export function fromError(e: unknown): Target {
  if (!isObj(e)) return { state: 'checking', reason: 'unknown', reconcile: true };
  if (e.name === 'InvariantError') return { state: 'halted', reason: 'invariant' };
  if (e.name === 'StaleDecisionError') return { state: 'checking', reason: 'stale', reconcile: true };
  const notSent = markedNotSent(e);
  // CallNotStoredError: handed to the node, not stored (yet). Never marked not sent.
  if (!notSent && isOutcome(e.outcome) && isObj(e.entry) && typeof e.journal === 'string') return fromOutcome(e as any);
  if (notSent && isObj(e.entry)) {
    // PendingCallError: another call holds the slot. B1: `settled` is the earlier call's result, decided like reconcile().
    const s = e.settled;
    if (isObj(s) && isOutcome(s.outcome) && s.outcome !== 'stored' && s.outcome !== 'dropped') return fromOutcome(s as SettleResult);
    return { state: 'checking', reason: 'pending-call', reconcile: true };
  }
  if (notSent && typeof e.key === 'string' && !('conflicts' in e) && !('path' in e)) return { state: 'locked', reason: 'unreadable', seen: {} }; // JournalUnreadableError
  if (notSent) {
    if (Array.isArray(e.conflicts)) return { state: 'not-sent', reason: 'coin-conflict' };
    if (typeof e.path === 'string' && typeof e.kind === 'string') return { state: 'not-sent', reason: 'value' };
    const code = connectorCode(e);
    if (code === 'InsufficientFunds') return { state: 'not-sent', reason: 'insufficient-funds' };
    if (code === 'Rejected' || code === 'PermissionRejected') return { state: 'not-sent', reason: 'wallet-rejected' };
    return { state: 'not-sent' };
  }
  // 5.5 official errors, only when the guard did not classify (a call outside the guard, or flow).
  if (e.code === 'MIDNIGHT_JS_C_TX_FAILED') {
    const status = isObj(e.record) ? e.record.status : undefined;
    if (e.operation === 'call' && status === 'FailFallible') return { state: 'needs-decision', reason: 'fail-fallible', seen: {} };
    // FABLE must-fix 6: FailEntirely is no proof (same bytes can still land until TTL): hand to reconcile().
    return { state: 'checking', reason: 'after-fail', reconcile: true, afterFlowFail: true };
  }
  if (e.code === 'MIDNIGHT_JS_C_LEDGER8_UNCONFIRMED' || e.code === 'MIDNIGHT_JS_C_LEDGER8_NOT_STORED') return { state: 'halted', reason: 'deploy-unsettled' };
  if (e.name === 'Ledger9PrivateStatesNotStoredError') return { state: 'needs-decision', reason: 'not-stored', seen: {} };
  if (e.name === 'Ledger9SubmittedTxUnconfirmedError') return { state: 'needs-decision', reason: 'unconfirmed', seen: {} };
  // InsufficientFunds (or anything) without the not-sent mark: it may have reached the node. Follow the guard.
  return { state: 'checking', reason: 'unknown', reconcile: true };
}
