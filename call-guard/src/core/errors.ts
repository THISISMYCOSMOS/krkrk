/**
 * I35: "not sent" is a mark the guard puts only on errors after which this call's bytes are known not to have reached
 * the node: callTx failed before it handed the transaction to the node's submitTx (or, with fastDrop, the node refused
 * it, which fastDrop takes as final). Only then may an app offer a new request; for every other error it runs
 * reconcile() again (the call may still land).
 *
 * The mark is a registry symbol on the prototype, so two copies of the package in one bundle agree (as HELD, I18).
 * PendingCallError, CoinConflictError, JournalValueError, JournalUnreadableError and JournalOwnershipError are
 * NotSentErrors (thrown before anything is handed over). A foreign error thrown before the hand-over (indexer down,
 * proving, wallet, journal write) reaches the app as a NotSentError with the same message and the original as `cause`.
 * Never marked: CallNotStoredError and InvariantError (both false), and a thrown primitive (unknown: false).
 */
const NOT_SENT = Symbol.for('call-guard.notSent');

export class NotSentError extends Error {
  declare cause?: unknown;
  constructor(message: string, options?: { cause?: unknown }) {
    super(message);
    if (new.target === NotSentError) this.name = 'NotSentError'; // subclasses keep their own name as before
    if (options && 'cause' in options) Object.defineProperty(this, 'cause', { value: options.cause, writable: true, configurable: true, enumerable: false });
  }
}
Object.defineProperty(NotSentError.prototype, NOT_SENT, { value: true });

/** I35: true only for an error the guard marked as thrown before this call's bytes reached the node. */
export function wasNotSent(e: unknown): e is NotSentError {
  return typeof e === 'object' && e !== null && (e as Record<symbol, unknown>)[NOT_SENT] === true;
}
