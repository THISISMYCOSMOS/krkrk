import type { ContractPrivateStates } from '@midnightntwrk/midnight-js-types';

/** One in-flight call per private state id. Lives in the encrypted private state store itself. */
export interface Entry {
  v: 1;
  seq: number;
  circuit: string;
  phase: 'started' | 'submitting' | 'submitted';
  /** The private state the circuit produced (captured from the witnesses). */
  pending: unknown;
  /** Whether a witness returned a state at all (false: the circuit left it unchanged). */
  captured: boolean;
  txId?: string;
  startedAt: number;
  submittingAt?: number;
  ttlMs: number;
}
export interface Head { v: 1; seq: number }

const E = 'psg/entry/';
const H = 'psg/head/';
export const isJournalId = (id: string) => id.startsWith(E) || id.startsWith(H);

export class Journal {
  private readonly view: ContractPrivateStates<string, any>;
  private readonly id: string;
  constructor(view: ContractPrivateStates<string, any>, id: string) { this.view = view; this.id = id; }
  readEntry = async (): Promise<Entry | null> => (await this.view.get(E + this.id)) as Entry | null;
  writeEntry = (e: Entry) => this.view.set(E + this.id, e);
  dropEntry = () => this.view.remove(E + this.id);
  head = async (): Promise<number> => ((await this.view.get(H + this.id)) as Head | null)?.seq ?? 0;
  writeHead = (seq: number) => this.view.set(H + this.id, { v: 1, seq } satisfies Head);
}
