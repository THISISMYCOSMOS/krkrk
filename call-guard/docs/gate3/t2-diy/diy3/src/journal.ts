// The write-ahead journal. One entry per (contract, private state id), stored as one more
// private state in the official provider, so it is encrypted, scoped to the account, and
// carried by exportPrivateStates / importPrivateStates like any other private state.

import type { PrivateStateProvider } from '@midnightntwrk/midnight-js-types';

export const JOURNAL_SUFFIX = '::pending-call';

export type Phase =
  /** Built and stored before proving; never handed to the node. */
  | 'prepared'
  /** About to be handed to the node. txIds are the ids the transaction will have. */
  | 'submitting'
  /** The node accepted it (txIds include the id it returned). */
  | 'submitted';

export interface JournalEntry<PS = unknown> {
  readonly v: 1;
  readonly opId: string;
  readonly circuitId: string | readonly string[];
  readonly phase: Phase;
  /** The private state to store if, and only if, the transaction succeeds on chain. */
  readonly nextPrivateState: PS;
  readonly txIds: readonly string[];
  readonly createdAt: number;
  /** After this time (ms since epoch) the transaction can no longer be included. */
  readonly deadline: number;
}

export const journalId = (privateStateId: string): string => `${privateStateId}${JOURNAL_SUFFIX}`;

export function journalOf<PS>(psp: PrivateStateProvider<string, unknown>, contractAddress: string, privateStateId: string) {
  const view = psp.forContract(contractAddress);
  const id = journalId(privateStateId);
  return {
    read: async (): Promise<JournalEntry<PS> | null> => {
      const value = (await view.get(id)) as JournalEntry<PS> | null;
      if (value === null) return null;
      if (value.v !== 1) throw new Error(`unknown journal entry version for ${privateStateId}`);
      return value;
    },
    write: (entry: JournalEntry<PS>): Promise<void> => view.set(id, entry),
    clear: (): Promise<void> => view.remove(id),
  };
}
