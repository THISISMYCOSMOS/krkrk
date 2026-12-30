// I233: what belongs to one kind of contract and not to the whole session. The keys of a contract's circuits (zkConfigProvider) and the
// proof provider that is bound to them are the contract's; the wallet, the chain, the network and the store are the session's. Without this
// an app with two kinds of contracts needed two sessions: two names, so two backups and two recovery codes for one person.

/** midnight-js providers of one kind of contract. httpClientProofProvider(url, zkConfigProvider) is bound to the zkConfigProvider it was made with: give both. */
export interface ContractProviders { zkConfigProvider?: unknown; proofProvider?: unknown }
const KNOWN = ['zkConfigProvider', 'proofProvider'] as const;

/** What is wrong with it (for the developer), or null. The rest is refused, not ignored: a second wallet or store would look used and would not be. */
export function badProviders(p: unknown): string | null {
  if (p === undefined) return null;
  if (typeof p !== 'object' || p === null) return 'providers must be an object: { zkConfigProvider, proofProvider }';
  const odd = Object.keys(p).find((k) => !(KNOWN as readonly string[]).includes(k)); if (odd !== undefined) return `providers takes only zkConfigProvider and proofProvider of this contract, not "${odd.slice(0, 40)}": the wallet, the chain and the store are those of the session`;
  const none = KNOWN.find((k) => k in p && (typeof (p as ContractProviders)[k] !== 'object' || (p as ContractProviders)[k] === null)); if (none) return `providers.${none} is not a provider`;
  return typeof (p as { proofProvider?: { proveTx?: unknown } }).proofProvider?.proveTx === 'function' || !('proofProvider' in p) ? null : 'providers.proofProvider has no proveTx()';
}
/** The session's providers with this contract's own in their place. */
export const ofContract = (session: any, own: ContractProviders | undefined): any => (own === undefined ? session : { ...session, ...own });

/**
 * I460: whether balanceTx may hand the transaction to the network itself. midnight-js means it not to, and the wallet connector does not; but an app whose server pays
 * can have that server send it too, all inside balanceTx. Nothing tells from outside, so one that nobody vouches for is taken for one that may: ./start vouches for the
 * connector it was given (StartOptions.wallet), and the app for its own with onlyBalances().
 */
const ONLY = Symbol.for('call-guard.onlyBalances');
/** "This balanceTx pays for the transaction and gives it back. It never sends it": a wallet that lives in the program itself (the wallet SDK). `balanceTx: onlyBalances(async (tx, ttl) => ...)`. */
export const onlyBalances = <F extends (...a: any[]) => unknown>(balanceTx: F): F => Object.defineProperty(function (this: unknown, ...a: unknown[]) { return balanceTx.apply(this, a); }, ONLY, { value: true }) as unknown as F;
export const mayBalanceSend = (walletProvider: any): boolean => typeof walletProvider?.balanceTx === 'function' && walletProvider.balanceTx[ONLY] !== true;

let said = false;
/** I460: once in a program, for the developer: what an unmarked balanceTx costs a wallet that never sends. */
export function sayMaySend(): void {
  if (said) return; said = true;
  const text = 'call-guard: nothing says that providers.walletProvider.balanceTx only pays, so it is taken for one that may send the transaction too (a server that pays can). When it fails without a clear "no", the person waits until the transaction can no longer land (about 12 minutes) before the same request can be made anew. If it never sends, wrap it: balanceTx: onlyBalances(...), or give the wallet connector as `wallet`. If it may send, all is as it should be.';
  const emit = (globalThis as any).process?.emitWarning;
  if (typeof emit === 'function') emit.call((globalThis as any).process, text, { code: 'CALL_GUARD_MAY_SEND' }); else console.warn(text);
}
