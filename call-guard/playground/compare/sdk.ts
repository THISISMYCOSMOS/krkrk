// The voting contract as both apps see it, over the lab's fake SDK (which proves, balances, submits, waits, stores in
// the order midnight-js does). vote(choice): the chain gets a commitment, the device keeps choice and salt.
// reveal(): opens the commitment with them. One vote per voter, checked against the contract state, as a circuit would.
import { fakeSdk } from '../../lab/engine/fake-sdk.ts';
import type { Choice, Ledger, VoteTx } from './chain.ts';

export interface Ballot { choice: Choice; salt: string; revealed: boolean }
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b as ArrayBuffer), (x) => x.toString(16).padStart(2, '0')).join('');
const commit = async (choice: Choice, salt: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${choice}:${salt}`)));
export const NO_BALLOT = '이 기기에 공개할 표가 없어요.', VOTED = '이미 투표한 사람이에요.';

export function voteSdk(ledger: () => Promise<Ledger>, era: string) {
  const sdk = fakeSdk({ marker: 'compare', era });
  const base = sdk.createUnprovenCallTx.bind(sdk);
  sdk.createUnprovenCallTx = async (providers: any, options: any) => {
    const built: any = await base(providers, options);
    const on = await ledger();
    const prev: Ballot | null = await providers.privateStateProvider.forContract(options.contractAddress).get(options.privateStateId);
    let next: Ballot, pub: VoteTx['pub'];
    if (options.circuitId === 'vote') {
      if (on.commitment) throw new Error(VOTED);
      next = { choice: options.args[0], salt: hex(crypto.getRandomValues(new Uint8Array(32))), revealed: false };
      pub = { commitment: await commit(next.choice, next.salt) };
    } else {
      if (!prev) throw new Error(NO_BALLOT);
      if (await commit(prev.choice, prev.salt) !== on.commitment) throw new Error('failed assert: commitment mismatch');
      next = { ...prev, revealed: true };
      pub = { choice: prev.choice };
    }
    built.private.nextPrivateState = next;
    built.private.result = [];
    built.private.unprovenTx = { ...built.private.unprovenTx, pub };
    return built;
  };
  return sdk;
}
