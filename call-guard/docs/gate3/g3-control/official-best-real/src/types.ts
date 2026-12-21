import type { FinalizedTx, FinalizedTxRead, MidnightProviders, UnprovenTx } from '@midnightntwrk/midnight-js-types';

/**
 * What one circuit call needs: the same options `submitCallTx` takes for a
 * contract with private state.
 */
export interface DurableCallOptions {
  readonly compiledContract: unknown;
  readonly contractAddress: string;
  readonly circuitId: string;
  readonly privateStateId: string;
  readonly args?: readonly unknown[];
}

/**
 * The in-flight record. It is stored with the app's own private state provider
 * (so the Level provider encrypts it, and exportPrivateStates carries it to
 * another device) under `<privateStateId>::durable-pending`.
 */
export interface PendingCall {
  readonly v: 1;
  readonly circuitId: string;
  /** prepared: built, not yet handed to the node. sent: bytes about to go, or gone, to the node. */
  readonly phase: 'prepared' | 'sent';
  readonly nextPrivateState: unknown;
  readonly createdAt: number;
  /** After this time (ms) the transaction can no longer be included: handed-to-node time + ttlSeconds + skew. */
  readonly deadline: number;
  /** Identifiers of the finalized transaction, first the one the node returned once known. */
  readonly txIds: readonly string[];
  /** The finalized transaction exactly as handed to the node, for an identical resubmission. */
  readonly tx?: { readonly era: string; readonly hex: string };
}

export type RecoveryOutcome =
  | { readonly kind: 'none' }
  | { readonly kind: 'applied'; readonly txId: string; readonly record: FinalizedTxRead }
  | { readonly kind: 'failed'; readonly txId: string; readonly record: FinalizedTxRead }
  | { readonly kind: 'unsent' }
  | { readonly kind: 'expired'; readonly txIds: readonly string[] }
  | { readonly kind: 'pending'; readonly txIds: readonly string[]; readonly deadline: number };

export interface DurableCallResult {
  readonly txId: string;
  readonly record: FinalizedTxRead;
  /** The circuit's JS return value. */
  readonly result: unknown;
  /** How a call left over from before (reload, crash, other device) was settled first. */
  readonly recovered: RecoveryOutcome;
}

/** The steps of a call. Defaults are the official midnight-js 6 functions; tests swap them. */
export interface Pipeline {
  build(
    providers: MidnightProviders,
    options: DurableCallOptions,
  ): Promise<{ unprovenTx: UnprovenTx; nextPrivateState: unknown; result: unknown }>;
  submit(providers: Omit<MidnightProviders, 'privateStateProvider'>, unprovenTx: UnprovenTx, circuitId: string): Promise<string>;
  txIds(tx: FinalizedTx): string[];
  encode(tx: FinalizedTx): { era: string; hex: string };
  decode(stored: { era: string; hex: string }): FinalizedTx;
}

export type CrashPoint = 'afterPrepared' | 'beforeSend' | 'afterSend' | 'beforeApply';

export interface DurableOptions {
  /** Added to the transaction TTL before a sent-but-unseen call is given up. Default 120 000. */
  readonly clockSkewMs?: number;
  /** How long `call` waits for finalization. Default: no bound, like submitCallTx. */
  readonly watchMs?: number;
  /** How long a reload/crash recovery (and `call`, for a call left over) waits on the chain. Default 15 000. */
  readonly recoverWaitMs?: number;
  /** Identical-bytes resubmissions after an ambiguous submit failure. Default { attempts: 3, waitMs: 30 000 }. */
  readonly retry?: { readonly attempts: number; readonly waitMs: number };
  /** FailFallible: keep the old private state ('discard', default, as midnight-js does) or store the next one. */
  readonly onFailFallible?: 'discard' | 'apply';
  /** Builds a private state from keys when this device has none (new device without import). */
  readonly regenerate?: (contractAddress: string, privateStateId: string) => Promise<unknown | null> | unknown | null;
  /** Mutual exclusion per (contract, private state id). Default: Web Locks in a browser, else in-process. */
  readonly lock?: <T>(name: string, fn: () => Promise<T>) => Promise<T>;
  readonly pipeline?: Partial<Pipeline>;
  readonly now?: () => number;
  /**
   * Timestamp (ms) of the latest block the indexer has processed. A sent call is only given up once
   * this is past its deadline, so a lagging indexer cannot make a landed transaction look lost.
   * Default: wall clock (see LIMITS.md).
   */
  readonly indexedChainTime?: () => Promise<number | null>;
  /** Test hook: called at each point where a real crash or reload would lose in-memory work. */
  readonly onStep?: (step: CrashPoint) => Promise<void> | void;
}
