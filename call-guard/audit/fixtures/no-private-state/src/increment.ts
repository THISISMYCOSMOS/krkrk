// Control for `call-guard audit`: calls a circuit that only changes the public ledger. No privateStateId.
// Not built or run; the audit tests only read it.
import { submitCallTx } from '@midnight-ntwrk/midnight-js-contracts';

export async function increment(providers: any, compiledContract: any, contractAddress: string) {
  const tx = await submitCallTx(providers, { compiledContract, contractAddress, circuitId: 'increment' });
  return tx.public.txId;
}
