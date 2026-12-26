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
