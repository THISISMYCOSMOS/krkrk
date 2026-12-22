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
    if (new.target === NotSentError) this.name = 'NotSentError'; // subclasses keep their own name as before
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
