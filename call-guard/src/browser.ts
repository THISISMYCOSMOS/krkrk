// Browser entry point: IndexedDB journal, Web Locks between tabs. No node: imports.
// Needs a secure context (https or localhost) for WebCrypto, Web Locks and randomUUID.
import { createGuardCore, type GuardOptions } from './guard.ts';
import { webLocksLiveness } from './lock/weblocks.ts';
import { sayNoScopeNow } from './say-scope.ts';

export type BrowserGuardOptions = Omit<GuardOptions, 'liveness' | 'coinCheck'> & { liveness?: GuardOptions['liveness'] };

export function createCallGuard(providers: any, opts: BrowserGuardOptions) {
  if ((globalThis as any).isSecureContext === false) throw new Error('call-guard: needs a secure context (https or localhost)');
  sayNoScopeNow(opts);
  return createGuardCore(providers, { ...opts, coinCheck: false, liveness: opts.liveness ?? webLocksLiveness() });
}
export { isNodeRejection, PendingCallError, WalletRefusedError, RefusedCallLandedError, CallCancelledError, PrivateStateIdMissingError, CallNotStoredError, StaleDecisionError, NotSentError, TooLateError, ClockBehindError, NetworkChangedError, wasNotSent, wasRefused, InvariantError, JournalValueError, assertJournalable, type GuardOptions, type ScopeWhen, type GuardEvent, type DiscardOptions, type DiscardRecord, type AcknowledgeRecord, type CancelResult, type CircuitResult, type RecordedResult, type CallStage, type Sdk, type JournalState, type WarningCode, type CallResult, type SettleResult, type ResolveRecord, type ResolveOptions, type Seen, type ReconcileOptions, type WatchOptions, type Watch, type OpenSpec, type OpenRecord, PatchStateError, type PatchState, type ContractProviders } from './guard.ts';
export { batchName, checkBatch, type BatchCall } from './batch.ts';
export { onlyBalances } from './providers.ts';
export { decide, LEDGER_ERA, UNMARKED_ERA, eraOf, type Outcome, type ChainAnswer, type TxStatus, type Segment, type ContractCallInfo } from './core/decide.ts';
export { indexerChain, type ChainReader } from './chain/indexer.ts';
export { JournalUnreadableError, JournalOwnershipError, entryInfo, sideKey, lockKeyOf, isSideKey, type EntryInfo, type JournalStore, type JournalEntry, type Liveness, type SettleReason } from './core/types.ts';
export { keyOf, stateHash } from './core/hash.ts';
export { IndexedDbJournalStore } from './journal/indexeddb.ts';
export { MemoryJournalStore } from './journal/memory.ts';
export { loadSdk } from './guard.ts';
