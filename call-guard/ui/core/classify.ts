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
const REFUSED = Symbol.for('call-guard.refused'); // the registry mark wasRefused() reads
/**
 * I35 (ACCEPTANCE-RC3 #3): the wallet was handed this call's bytes and said it refused (WalletRefusedError). Not "not
 * sent": it may still land. (By name too: 0.1.1-rc3 marked the class not sent.)
 */
export const markedRefused = (e: unknown): boolean => isObj(e) && (e[REFUSED] === true || e.name === 'WalletRefusedError');

const FAIL_ENTIRELY = /\bFailEntirely\b/; // decide.ts detail wording; changes only the copy reason, never the actions

/** What fromOutcome reads of an entry: its id, and the S8 marks (I35: refused, moved aside under `slot`). */
type EntryLike = { id?: string; refused?: string; slot?: string } | { key: string };

/**
 * 5.1: a guard outcome (settled event, reconcile() result, CallNotStoredError, PendingCallError.settled) as a screen.
 * S8 (I35 / I47) reasons: 'refused-until-ttl' (the wallet said it refused this call; kept until TTL + margin, does not
 * block the next call: a new request goes through the same guard, which asks the chain about it first), 'resent' (the
 * journaled bytes were sent again, same tx ids), 'no-wallet-answer' (I49, callTx only: the wallet was handed the bytes and
 * has not answered; the chain decides), 'double-landing' (a refused call and a later one may both have landed:
 * a person decides), 'hand-over-refused' (I47: a locked wallet refused the last hand-over of the same bytes; still open, so no
 * new request from here), 'carried-unsent' (I152: it came with a backup and this device has not sent it; pressing that same request does). A stored entry the wallet had refused went through after all ('done.refused-landed', never "try
 * again"); 'landed-untold' (I50, a guard with holdUntold): done, and its entry stays until the person confirms (acknowledge).
 * An entry moved aside (slot set: a later call already went past it) has nothing to say while it waits or
 * once it is gone (idle): only its landing (a person's, double-landing) is shown.
 */
export function fromOutcome(r: { outcome: Outcome; detail?: string; reason?: string; entry?: EntryLike; storedHash?: string; retryAfterMs?: number; chainTime?: string; settlesAfter?: string; journal?: JournalState }): Target {
  const e = r.entry && 'id' in r.entry ? r.entry : undefined;
  const entryId = e && typeof e.id === 'string' ? e.id : undefined;
  const refused = typeof e?.refused === 'string';
  const aside = typeof e?.slot === 'string';
  const times = { retryAfterMs: r.retryAfterMs, chainTime: r.chainTime, settlesAfter: r.settlesAfter, journal: r.journal };
  const failed = FAIL_ENTIRELY.test(r.detail ?? '');
  switch (r.outcome) {
    case 'stored': return { state: 'done', ...(refused ? { reason: 'refused-landed' } : r.reason === 'landed-untold' ? { reason: r.reason } : {}), entryId, terminal: true, journal: r.journal };
    case 'dropped':
      if (aside) return { state: 'idle', entryId, terminal: true };
      return { state: 'dropped', reason: failed ? 'failed' : undefined, entryId, terminal: true, journal: r.journal };
    case 'pending':
      if (r.reason === 'refused-until-ttl') return aside ? { state: 'idle', entryId } : { state: 'not-sent', reason: 'refused-until-ttl', entryId, ...times };
      if (r.reason === 'node-refused') return { state: 'not-sent', reason: 'node-refused', entryId, ...times }; // I110: the node refused it; pressing again asks the chain about it first
      if (r.reason === 'resent' || r.reason === 'no-wallet-answer' || r.reason === 'hand-over-refused' || r.reason === 'carried-unsent') return { state: 'pending', reason: r.reason, entryId, ...times };
      return { state: 'pending', reason: failed ? 'failed-until-ttl' : undefined, entryId, ...times };
    case 'offline': return { state: 'offline', entryId, ...times };
    case 'busy': return { state: 'busy', entryId, ...times };
    case 'conflict': case 'undecidable':
      return { state: 'needs-decision', reason: r.reason === 'double-landing' ? 'double-landing' : r.outcome, entryId, seen: { id: entryId, storedHash: r.storedHash }, ...times };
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
 * InvariantError → StaleDecisionError → WalletRefusedError → CallNotStoredError → PendingCallError → JournalUnreadableError → other I35
 * "not sent" errors → official errors → anything else (may still land: checking + reconcile, never "retry").
 */
export function fromError(e: unknown): Target {
  if (!isObj(e)) return { state: 'checking', reason: 'unknown', reconcile: true };
  if (e.name === 'InvariantError') return { state: 'halted', reason: 'invariant' };
  if (e.name === 'StaleDecisionError') return { state: 'checking', reason: 'stale', reconcile: true };
  // WalletRefusedError (I35 S8, ACCEPTANCE-RC3 #3): handed to the wallet, which said it refused. Its entry is KEPT
  // (refusedEntry, until settlesAfter) in case the wallet relayed it first; a new request through the same guard is fine
  // (that guard asks the chain about it first and does not send twice). Not "nothing changed": its late landing may show.
  if (markedRefused(e)) {
    const re = isObj(e.refusedEntry) ? e.refusedEntry : {};
    return { state: 'not-sent', reason: 'wallet-refused', entryId: typeof re.id === 'string' ? re.id : undefined, settlesAfter: typeof e.settlesAfter === 'string' ? e.settlesAfter : undefined, journal: typeof e.journal === 'string' ? e.journal as JournalState : undefined };
  }
  const notSent = markedNotSent(e);
  // CallNotStoredError: handed to the node, not stored (yet). Never marked not sent.
  if (!notSent && isOutcome(e.outcome) && isObj(e.entry) && typeof e.journal === 'string') return fromOutcome(e as any);
  if (notSent && isObj(e.entry)) {
    const s = e.settled;
    // RefusedCallLandedError (a PendingCallError, I35 S8): the earlier call the wallet said it refused landed after all;
    // this call was not sent, so the action is not done twice. Stored: it went through (never "try again").
    if (e.name === 'RefusedCallLandedError' && isObj(s) && s.outcome === 'stored') return { state: 'done', reason: 'refused-landed', entryId: typeof e.entry.id === 'string' ? e.entry.id : undefined, terminal: true };
    // I50 (holdUntold): the same request landed before and nobody was told; this one was not sent, so it is not done twice.
    if (isObj(s) && s.outcome === 'stored' && s.reason === 'landed-untold' && s.sameRequest !== false) return { state: 'done', reason: 'landed-untold', entryId: typeof e.entry.id === 'string' ? e.entry.id : undefined, terminal: true };
    // PendingCallError: another call holds the slot. B1: `settled` is the earlier call's result, decided like reconcile().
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
