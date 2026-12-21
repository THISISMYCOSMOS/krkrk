// The write-ahead journal: one record per (contract, privateStateId), stored
// as a private state of its own in the same PrivateStateProvider. So it is
// encrypted like the state, persists exactly as long as the state does
// (IndexedDB in a browser, LevelDB on Node), and travels with
// exportPrivateStates / importPrivateStates.

import type { ContractPrivateStates } from '@midnightntwrk/midnight-js-types';

export const JOURNAL_VERSION = 1;

/**
 * prepared   — next private state computed, nothing handed to the node yet.
 * submitting — the finalized tx (bytes + identifiers) is recorded and is
 *              about to be / was handed to midnightProvider.submitTx.
 * submitted  — the node accepted it and returned txId.
 */
export type JournalPhase = 'prepared' | 'submitting' | 'submitted';

export interface JournalRecord<PS = unknown> {
  readonly v: typeof JOURNAL_VERSION;
  readonly phase: JournalPhase;
  readonly circuitId: string;
  /** Private state before the call (what stays if the tx never lands). */
  readonly prevState: PS | null;
  /** Private state the circuit produced (what is stored if the tx lands). */
  readonly nextState: PS;
  readonly createdAt: number;
  /** After this time (ms epoch) the tx can no longer be included (TTL). */
  readonly deadline: number;
  readonly txIds?: readonly string[];
  readonly txEra?: string;
  /** Finalized tx bytes (hex), kept so recovery can resubmit the same tx. */
  readonly txHex?: string;
  readonly submitAttempts?: number;
}

export const journalIdFor = (privateStateId: string): string => `${privateStateId}::durable-journal`;

export class Journal<PS> {
  readonly #view: ContractPrivateStates<string, unknown>;
  readonly #id: string;

  constructor(view: ContractPrivateStates<string, unknown>, privateStateId: string) {
    this.#view = view;
    this.#id = journalIdFor(privateStateId);
  }

  async read(): Promise<JournalRecord<PS> | null> {
    const rec = (await this.#view.get(this.#id)) as JournalRecord<PS> | null;
    if (rec === null) return null;
    if (rec.v !== JOURNAL_VERSION) throw new Error(`durable-state: unknown journal version ${String(rec.v)}`);
    return rec;
  }

  async write(rec: JournalRecord<PS>): Promise<void> {
    await this.#view.set(this.#id, rec);
  }

  async update(patch: Partial<JournalRecord<PS>>): Promise<JournalRecord<PS>> {
    const cur = await this.read();
    if (cur === null) throw new Error('durable-state: no journal record to update');
    const next = { ...cur, ...patch } as JournalRecord<PS>;
    await this.write(next);
    return next;
  }

  async clear(): Promise<void> {
    await this.#view.remove(this.#id);
  }
}

export const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const fromHex = (h: string): Uint8Array => {
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(2 * i, 2 * i + 2), 16);
  return out;
};
