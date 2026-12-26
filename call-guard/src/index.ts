// Node entry point: file journal, process liveness, optional coin registry.
import { createGuardCore, type GuardOptions } from './guard.ts';
import { nodeLiveness } from './lock/owner.ts';
import { InflightRegistry } from './inflight.ts';

export type NodeGuardOptions = Omit<GuardOptions, 'liveness' | 'coinCheck'> & { coinCheck?: boolean | InflightRegistry; liveness?: GuardOptions['liveness'] };

export function createCallGuard(providers: any, opts: NodeGuardOptions) {
  const coinCheck = !opts.coinCheck ? false : opts.coinCheck instanceof InflightRegistry ? opts.coinCheck : new InflightRegistry();
  return createGuardCore(providers, { ...opts, coinCheck, liveness: opts.liveness ?? nodeLiveness(opts.maxBuildMs) });
}
export { isNodeRejection, PendingCallError, WalletRefusedError, RefusedCallLandedError, CallCancelledError, PrivateStateIdMissingError, CallNotStoredError, StaleDecisionError, NotSentError, TooLateError, wasNotSent, wasRefused, InvariantError, JournalValueError, assertJournalable, CoinConflictError, type GuardOptions, type ScopeWhen, type GuardEvent, type DiscardOptions, type DiscardRecord, type AcknowledgeRecord, type CancelResult, type CircuitResult, type RecordedResult, type CallStage, type Sdk, type CoinRegistry, type JournalState, type WarningCode, type CallResult, type SettleResult, type ResolveRecord, type ResolveOptions, type Seen, type ReconcileOptions, type WatchOptions, type Watch, type OpenSpec, type OpenRecord } from './guard.ts';
export { batchName, checkBatch, type BatchCall } from './batch.ts';
export { decide, LEDGER_ERA, UNMARKED_ERA, eraOf, type Outcome, type ChainAnswer, type TxStatus, type Decision, type Observation, type Segment, type ContractCallInfo } from './core/decide.ts';
export { indexerChain, type ChainReader } from './chain/indexer.ts';
export { JournalUnreadableError, JournalOwnershipError, entryInfo, sideKey, lockKeyOf, isSideKey, type EntryInfo, type JournalStore, type JournalEntry, type JournalList, type Liveness, type SettleReason } from './core/types.ts';
export { keyOf, stateHash } from './core/hash.ts';
export { FileJournalStore } from './journal/file.ts';
export { MemoryJournalStore } from './journal/memory.ts';
export { ownerAlive, nodeLiveness } from './lock/owner.ts';
export { InflightRegistry } from './inflight.ts';
