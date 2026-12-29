// Node entry point: file journal, process liveness, optional coin registry.
import { createGuardCore, type GuardOptions } from './guard.ts';
import { nodeLiveness } from './lock/owner.ts';
import { InflightRegistry } from './inflight.ts';
import { MemoryJournalStore } from './journal/memory.ts';
import type { JournalStore } from './core/types.ts';
import { sayNoScopeNow } from './say-scope.ts';

export type NodeGuardOptions = Omit<GuardOptions, 'liveness' | 'coinCheck'> & {
  coinCheck?: boolean | InflightRegistry; liveness?: GuardOptions['liveness'];
  /** Only one process, and one thread of it, ever uses this journal: a store of your own without hold() is taken then (I226). */
  oneProcess?: true;
};

/** I226: a vault remembers which journal it goes with. Two processes with a journal each on one vault do not see each other's requests, so the start that finds another one says so. */
async function sameJournal(vault: any, journal: JournalStore): Promise<void> {
  if (typeof vault?.record !== 'function' || typeof journal.hold !== 'function' || !journal.tag) return;
  const mine = await journal.tag('call-guard: which journal'); let other = false;
  await vault.record('journal', (was: string | null) => { other = was !== null && was !== mine; return was === mine ? undefined : mine; });
  if (other) process.emitWarning('call-guard: this private state store was used with another journal folder before. Processes that share a store must share the journal folder too: with a folder each, neither sees the open requests of the other, and one can write over the state of the other. If you moved the folder once and on purpose, there is nothing to do.', { code: 'CALL_GUARD_OTHER_JOURNAL' });
}

export function createCallGuard(providers: any, { oneProcess, ...opts }: NodeGuardOptions) {
  if (!opts.liveness && !oneProcess && opts.journal && typeof opts.journal.hold !== 'function' && !(opts.journal instanceof MemoryJournalStore)) {
    throw new Error('call-guard: this journal has no hold(), so two processes (or worker threads) that share it could settle and send one request at the same time. Use FileJournalStore, add hold() to your store (docs/JOURNAL-FORMAT.md), or give oneProcess: true if only one process ever uses it');
  }
  sayNoScopeNow(opts);
  void sameJournal(providers?.privateStateProvider, opts.journal).catch(() => { /* not known: nothing to say */ });
  const coinCheck = !opts.coinCheck ? false : opts.coinCheck instanceof InflightRegistry ? opts.coinCheck : new InflightRegistry();
  return createGuardCore(providers, { ...opts, coinCheck, liveness: opts.liveness ?? nodeLiveness(opts.maxBuildMs) });
}
export { isNodeRejection, PendingCallError, WalletRefusedError, RefusedCallLandedError, CallCancelledError, PrivateStateIdMissingError, CallNotStoredError, StaleDecisionError, NotSentError, TooLateError, ClockBehindError, NetworkChangedError, wasNotSent, wasRefused, InvariantError, JournalValueError, assertJournalable, CoinConflictError, type GuardOptions, type ScopeWhen, type GuardEvent, type DiscardOptions, type DiscardRecord, type AcknowledgeRecord, type CancelResult, type CircuitResult, type RecordedResult, type CallStage, type Sdk, type CoinRegistry, type JournalState, type WarningCode, type CallResult, type SettleResult, type ResolveRecord, type ResolveOptions, type Seen, type ReconcileOptions, type WatchOptions, type Watch, type OpenSpec, type OpenRecord, PatchStateError, type PatchState, type ContractProviders } from './guard.ts';
export { batchName, checkBatch, type BatchCall } from './batch.ts';
export { onlyBalances } from './providers.ts';
export { decide, LEDGER_ERA, UNMARKED_ERA, eraOf, type Outcome, type ChainAnswer, type TxStatus, type Decision, type Observation, type Segment, type ContractCallInfo } from './core/decide.ts';
export { indexerChain, type ChainReader } from './chain/indexer.ts';
export { JournalUnreadableError, JournalOwnershipError, entryInfo, sideKey, lockKeyOf, isSideKey, type EntryInfo, type JournalStore, type JournalEntry, type JournalList, type Liveness, type SettleReason } from './core/types.ts';
export { keyOf, stateHash } from './core/hash.ts';
export { FileJournalStore } from './journal/file.ts';
export { MemoryJournalStore } from './journal/memory.ts';
export { ownerAlive, nodeLiveness } from './lock/owner.ts';
export { InflightRegistry } from './inflight.ts';
