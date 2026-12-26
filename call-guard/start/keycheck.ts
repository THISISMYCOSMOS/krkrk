// call-guard/start: does the contract still take the proofs this page makes? (I246) The verifier key of a circuit can be replaced while a page is open, or the app's own files
// can be a version older than its contract. The node then turns every request away, and "check the value now and make it again" is said for ever. midnight-js compares the keys
// once, when the page joins. Here the same check (verifyContractState) runs once more after a node has refused, for the circuits of that request only.
import { answered } from './soon.ts';

/** How long a press that was refused waits for this, at most. */
const CHECK_MS = 5_000;
/** The error that midnight-js would throw at the join of now (ContractTypeError); undefined: the keys are the same, or nobody could say in time. */
export async function keysChanged(p: any, contractAddress: string, circuits: readonly string[], ms = CHECK_MS): Promise<Error | undefined> {
  const { publicDataProvider: chain, zkConfigProvider: keys } = p ?? {}; if (typeof chain?.queryContractState !== 'function' || typeof keys?.getVerifierKeys !== 'function' || !circuits.length) return undefined;
  const look = async () => {
    const [{ verifyContractState }, mine, now] = await Promise.all([import('@midnightntwrk/midnight-js-contracts') as Promise<any>, keys.getVerifierKeys([...circuits]), chain.queryContractState(contractAddress)]);
    if (now?.contractState === undefined || !Array.isArray(mine)) return undefined;
    try { await verifyContractState(mine, now.contractState, contractAddress); } catch (e) { if ((e as Error | undefined)?.name === 'ContractTypeError') return e as Error; }
    return undefined;
  };
  return answered(look(), 'which proofs the contract takes', ms).catch(() => undefined);
}
