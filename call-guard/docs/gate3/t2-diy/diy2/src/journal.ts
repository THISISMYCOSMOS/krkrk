// A write-ahead record of one call whose transaction may be on its way to the chain.
// It is stored as one more entry of the official private state provider, under the
// contract's own view, so it is encrypted with the same password, lives in the same
// IndexedDB/LevelDB store, and travels with exportPrivateStates/importPrivateStates.

export type JournalPhase = 'submitting' | 'submitted';

export interface JournalEntry<PS = unknown> {
  readonly v: 1;
  /** Random id of this call, for logs. */
  readonly callId: string;
  readonly circuitId: string;
  readonly phase: JournalPhase;
  /** The private state that was current when the call was built. */
  readonly prev: PS | null;
  /** The private state the circuit computed; becomes current only if the tx succeeds. */
  readonly next: PS;
  /** Every identifier of the finalized transaction, known before it is sent. */
  readonly txIds: readonly string[];
  /** The id the node returned, once submitTx resolved. */
  readonly txId?: string;
  readonly createdAt: number;
  /** After this time the transaction's TTL has passed and it can no longer be included. */
  readonly deadline: number;
}

export interface StateView<PS> {
  get(id: string): Promise<PS | null>;
  set(id: string, state: PS): Promise<void>;
  remove(id: string): Promise<void>;
}

export const journalKey = (privateStateId: string): string => `${privateStateId}.__journal`;

export class Journal<PS> {
  readonly view: StateView<unknown>;
  readonly key: string;
  constructor(view: StateView<unknown>, privateStateId: string) {
    this.view = view;
    this.key = journalKey(privateStateId);
  }
  async read(): Promise<JournalEntry<PS> | null> {
    const raw = (await this.view.get(this.key)) as JournalEntry<PS> | null;
    if (raw === null || raw === undefined) return null;
    if (typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.txIds)) {
      throw new Error(`journal entry ${this.key} is not readable; refusing to guess`);
    }
    return raw;
  }
  write(entry: JournalEntry<PS>): Promise<void> {
    return this.view.set(this.key, entry);
  }
  clear(): Promise<void> {
    return this.view.remove(this.key);
  }
}

/** Structural equality for plain private-state data (objects, arrays, bigint, typed arrays, Date, Map, Set). */
export function sameState(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (ArrayBuffer.isView(a) && ArrayBuffer.isView(b)) {
    const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    const y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    return x.length === y.length && x.every((v, i) => v === y[i]);
  }
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a instanceof Map && b instanceof Map) {
    if (a.size !== b.size) return false;
    for (const [k, v] of a) if (!b.has(k) || !sameState(v, b.get(k))) return false;
    return true;
  }
  if (a instanceof Set && b instanceof Set) return a.size === b.size && [...a].every((v) => b.has(v));
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameState((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
