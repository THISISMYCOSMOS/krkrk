/**
 * I35: "not sent" is a mark the guard puts only on errors after which this call's bytes are known not to have reached
 * the node: callTx failed before it handed the transaction to the node's submitTx. Only then may an app offer a new
 * request; for every other error it runs reconcile() again (the call may still land).
 *
 * The mark is a registry symbol on the prototype, so two copies of the package in one bundle agree (as HELD, I18).
 * PendingCallError, CoinConflictError, JournalValueError, JournalUnreadableError and JournalOwnershipError are
 * NotSentErrors (thrown before anything is handed over). A foreign error thrown before the hand-over (indexer down,
 * proving, wallet, journal write) reaches the app as a NotSentError with the same message and the original as `cause`.
 * Never marked: CallNotStoredError and InvariantError (both false), WalletRefusedError (below), and a thrown primitive
 * (unknown: false).
 */
const NOT_SENT = Symbol.for('call-guard.notSent');
/**
 * I35 (ACCEPTANCE-RC3 #3): "refused" is a mark of its own, not a kind of "not sent". The bytes had been handed to a wallet
 * that then said it refused (WalletRefusedError). It may have relayed them first (acceptance: 40/40 and 20/20 of such calls
 * were on chain while wasNotSent said true), so the call may still land; its entry is kept and settled from the chain. A
 * registry symbol, as above.
 */
const REFUSED = Symbol.for('call-guard.refused');
/** For guard.ts: puts the "refused" mark on an error class. */
export const markRefused = (c: { prototype: object }) => Object.defineProperty(c.prototype, REFUSED, { value: true });

export class NotSentError extends Error {
  declare cause?: unknown;
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    if (new.target === NotSentError) this.name = 'NotSentError'; // every subclass sets its own
    if (options && 'cause' in options) Object.defineProperty(this, 'cause', { value: options.cause, writable: true, configurable: true, enumerable: false });
  }
}
Object.defineProperty(NotSentError.prototype, NOT_SENT, { value: true });

/** I35: true only for an error the guard marked as thrown before this call's bytes reached the node. */
export function wasNotSent(e: unknown): e is NotSentError {
  return typeof e === 'object' && e !== null && (e as Record<symbol, unknown>)[NOT_SENT] === true;
}
/**
 * I35 (ACCEPTANCE-RC3 #3): true only for WalletRefusedError: the wallet (or the app's submitTx) got this call's bytes and
 * said it refused to send them. Not "not sent" (wasNotSent is false): it may still land. An app may offer the same
 * request again only through a guard over the same journal: its callTx asks the chain about the refused call first and
 * sends nothing if that one landed (RefusedCallLandedError).
 */
export function wasRefused(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as Record<symbol, unknown>)[REFUSED] === true;
}

/**
 * I242: a stored value that cannot be opened although the store's own key is right: it is damaged. midnight-js says 'malformed' for one that has lost its
 * shape, and "wrong-key" for one whose bytes changed ("was modified"); a key that really is another one fails at the store's key check, which has words of its own.
 */
export const isDamaged = (e: unknown): boolean => { const x = e as { name?: unknown; reason?: unknown; message?: unknown } | null | undefined; return x?.name === 'PrivateStateDecryptionError' && (x.reason === 'malformed' || /^(Decryption failed: |Salt mismatch: )/.test(String(x.message))); };

/** What the wallet SDK's promise rejects with keeps its cause under this symbol only (effect's FiberFailure): `cause` is not set. */
const FIBER_CAUSE = Symbol.for('effect/Runtime/FiberFailure/Cause');
/**
 * I251: an error and what it wraps, from the outside in, at most 12 of them: the one place that knows how errors are nested. `cause`; and what effect puts
 * between them, as an object of its own or as the plain data a wallet passes on (Lace 2.5.3: { _tag: 'Fail', error }). Only under those tags: an `error` anywhere else is not a cause.
 */
export function causesOf(e: unknown): unknown[] {
  const out: unknown[] = [e];
  for (let i = 0; i < out.length && out.length < 12; i++) {
    const x = out[i] as any; if (typeof x !== 'object' || x === null) continue;
    const inside = x._tag === 'Fail' ? [x.error ?? x.failure] : x._tag === 'Die' ? [x.defect] : x._tag === 'Sequential' || x._tag === 'Parallel' ? [x.left, x.right] : [];
    for (const y of [x.cause, x[FIBER_CAUSE], ...inside]) if (y !== undefined && y !== null && !out.includes(y)) out.push(y);
  }
  return out;
}
