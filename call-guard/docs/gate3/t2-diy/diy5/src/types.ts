import type { MidnightProviders } from '@midnightntwrk/midnight-js-types';

export type Phase = 'prepared' | 'submitting' | 'submitted' | 'landed';

/** One call that has been built but whose fate is not yet applied to the private state. */
export interface JournalEntry<PS = unknown> {
  readonly id: string;
  readonly circuitId: string;
  readonly phase: Phase;
  /** Number of calls committed before this one (the journal's `seq` when it was prepared). */
  readonly base: number;
  /** Private state the circuit computed. Applied only once the chain says SucceedEntirely. */
  readonly next: PS;
  /** Identifiers of the balanced tx, written BEFORE the node is asked to take it. */
  readonly txIds: readonly string[];
  readonly txId?: string;
  readonly preparedAt: number;
  readonly ttlMs: number;
}

export type Outcome = 'committed' | 'discarded' | 'abandoned' | 'failed-fallible' | 'failed-entirely';

export interface Meta<PS = unknown> {
  readonly v: 1;
  /** Number of committed calls. Compared on import so an old bundle cannot overwrite a newer store. */
  readonly seq: number;
  readonly pending: JournalEntry<PS> | null;
  readonly last: { readonly id: string; readonly circuitId: string; readonly outcome: Outcome; readonly txId?: string; readonly at: number } | null;
  /** Entries that failed on a FailFallible tx: kept so the app can adopt them after reading the chain. */
  readonly parked: readonly JournalEntry<PS>[];
}

export type Lock = <T>(key: string, fn: () => Promise<T>) => Promise<T>;

export interface Engine {
  createCallTxOptions: (...a: any[]) => any;
  createUnprovenCallTx: (providers: any, options: any) => Promise<any>;
  submitTxAsync: (providers: any, options: any) => Promise<string>;
  /** The `TxFailedError` class of the SAME midnight-js-contracts copy as the three functions above. */
  TxFailedError: new (operation: 'call', record: any, details: any) => Error;
}

export interface DurableOptions<PS> {
  providers: MidnightProviders<any, any, PS>;
  compiledContract: unknown;
  contractAddress: string;
  privateStateId: string;
  /** Ledger transaction identifiers of serialized finalized tx bytes, e.g. via `Transaction.deserialize(...).identifiers()`. */
  txIdentifiers: (serializedTx: Uint8Array) => string[];
  /** Serializes calls per contract+id. Default: in-process mutex. Use `webLocks` for several tabs. */
  lock?: Lock;
  /** Rebuild the private state when the store has none (e.g. new device, wiped cache). */
  regenerate?: () => PS | Promise<PS>;
  /** What to do with the computed state when the chain recorded FailFallible. Default 'park'. */
  onFailFallible?: 'park' | 'discard' | 'commit';
  /** Retries of the build/prove/balance steps, only while the node has not been asked to take the tx. */
  retries?: number;
  retryDelayMs?: number;
  /** How long `call` waits for the chain to report the tx before leaving it in doubt. */
  confirmTimeoutMs?: number;
  /** Per-tx wait used by recover(). */
  probeMs?: number;
  /** Extra time after tx ttl (proving + balancing time) before an unseen tx is declared dead. Default 5 min. */
  expiryMarginMs?: number;
  /** Functions of the app's own `@midnightntwrk/midnight-js-contracts` (this package imports none, so no second copy of it can sneak in). `import { engine } from 'durable-private-state/engine'` gives the default. */
  engine: Engine;
  now?: () => number;
}

export class InDoubtError extends Error {
  readonly entry: JournalEntry;
  constructor(entry: JournalEntry, reason: string, cause?: unknown) {
    super(`call ${entry.id} (${entry.circuitId}) is in doubt: ${reason}`, { cause });
    this.name = 'InDoubtError';
    this.entry = entry;
  }
}

export class StaleBundleError extends Error {
  readonly localSeq: number;
  readonly incomingSeq: number;
  constructor(localSeq: number, incomingSeq: number) {
    super(`refusing to import: local store is at seq ${localSeq}, bundle only at ${incomingSeq}`);
    this.name = 'StaleBundleError';
    this.localSeq = localSeq;
    this.incomingSeq = incomingSeq;
  }
}
