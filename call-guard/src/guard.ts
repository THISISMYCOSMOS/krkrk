// call-guard: keeps one contract call whole, from build to proof to submit to block to private-state save.
// "If the chain moved, the device follows." A journal entry is written before proving; a call cut off after
// submit (tab closed, process died, network dropped, user gave up waiting) is settled later from the chain.
//
// The decisions themselves live in core/decide.ts (pure); this file gathers observations and carries out actions.
// No node: or browser APIs here: the Node (index.ts) and browser (browser.ts) entry points inject journal and liveness.
import { stateless, type JournalEntry, type JournalStore, type Liveness, type EntryInfo, type SettleReason, entryInfo, JournalUnreadableError, BUSY, sideKey, lockKeyOf, callLockOf, goLockOf, isSideKey, isLandedMark, isUntoldMark, wasTaken, neverEntered, bytesUntil, isSince } from './core/types.ts';
import { addressOf, keyOf, stateHash, sha256hex } from './core/hash.ts';
import { assertJournalable, canonical, JournalValueError, encode, decode, toHex, fromHex } from './core/codec.ts';
import { JournalNotReadError, listAll } from './core/again.ts';
import { NotSentError, wasNotSent, wasRefused, markRefused, isDamaged, causesOf } from './core/errors.ts';
import { behindOf, chainTimeOf, ClockBehindError, timed, type Timed } from './core/time.ts';
import { fallibleOnly, nullifiersOf } from './core/nullifiers.ts';
import { batchArgs, batchName, checkBatch, createUnprovenBatchTx, type BatchCall } from './batch.ts';
import { sameScope } from './core/account.ts';
import { overlay } from './core/overlay.ts';
import { toldLog, type Press, type PressWaits, type ToldLog } from './told.ts';
import { asPressed, badRequestId, requestOf, fingerprint, isFingerprint, otherInput, sameRequest, slotText, type Request } from './core/request.ts';
import { patchOf, type PatchState } from './patch.ts';
import { badProviders, mayBalanceSend, ofContract, readUntil, type ContractProviders } from './providers.ts';
import { recordResult, takeResult, givenResult, type RecordedResult, type CircuitResult } from './core/result.ts';
import { decide, isPreSubmit, validTtl, otherScope, otherOrigin, said, short, UNSCOPED_WAY, LEDGER_ERA, eraOf, landedShown, type Outcome, type Observation, type ChainAnswer } from './core/decide.ts';
import { indexerChain, type ChainReader, type ChainIdentity } from './chain/indexer.ts';
import { CHAIN_MS, limited } from './chain/limit.ts';
import { schemaFault } from './chain/schema.ts';
import { stillThere } from './chain/still.ts';
import { InvariantError, invariant, checkTransition, checkSubmittable, checkDecision, checkStoreScope, checkCleanupClaim, checkSeen, checkLandedDrop, checkForce, checkOpened, checkResend, checkWaiting, checkRelease, checkTold, checkTaken, normTxId, stuckReason } from './core/invariants.ts';
export { InvariantError } from './core/invariants.ts';
export { JournalValueError, assertJournalable } from './core/codec.ts';
export { NotSentError, wasNotSent, wasRefused } from './core/errors.ts';
export { ClockBehindError, TooLateError } from './core/time.ts';
export { NetworkChangedError } from './chain/still.ts';
export { PatchStateError, type PatchState } from './patch.ts';
export type { ContractProviders } from './providers.ts';
export type { Outcome } from './core/decide.ts';
export type { SettleReason } from './core/types.ts';
export type { CircuitResult, RecordedResult } from './core/result.ts';

/**
 * I31: what happened to the journal entry, told apart from the outcome ('stored' says only: landed and saved).
 * removed: gone. kept: still there, read (or written) under this operation's lock with the same id and not removed: the
 * next reconcile() finishes it. unknown: not confirmed either way: removing failed and reading it back did not show it,
 * it could not be read (outcome 'unreadable' too: ACCEPTANCE-RC3 #7), a restart could not read it (JournalStore
 * reopenable()), another holder may be at it, or it was not looked at (I40: reconcile() stopped before it).
 */
export type JournalState = 'removed' | 'kept' | 'unknown';
/**
 * hold-release-failed (I30), release-unsent-failed (I120): a clean-up step that failed after the work was done; it never changes the result.
 * invariant (I40): a settle that went on in the background after reconcile({ deadlineMs, signal }) stopped was stopped by
 * a runtime invariant check (InvariantError, nothing further changed; its 'settled' event says offline / 'invariant').
 * Report it. A running watch() also gets the error in onError.
 */
export type WarningCode = 'hold-release-failed' | 'release-unsent-failed' | 'invariant';

/** I54: what a call that has handed nothing over yet waits for ('stalled' event). 'turn' (I171): its proof is there, and the wallet has a window of another request open. 'passed' (I171): the wallet was asked for it, and has opened a window of another request since. */
export type CallStage = 'building' | 'proving' | 'turn' | 'wallet' | 'passed' | 'checking';

// I25: every entry handed out (events, errors, reconcile results) is a frozen copy without nextPrivateState (entryInfo).
export type GuardEvent =
  | { kind: 'journal'; entry: EntryInfo }
  /**
   * B3: the entry is durably 'submitting' (tx ids and TTL journaled, checked) and the bytes go to the node's submitTx
   * next. Sent once per call, not awaited (a handler cannot hold the submit back). Named as midnight-js #1746's
   * beforeSubmit hook, at the same point of the call. From open() (B7) it means the same: the caller submits next.
   */
  | { kind: 'beforeSubmit'; entry: EntryInfo }
  /**
   * I54: this callTx has handed nothing over yet and has taken `ms` so far (GuardOptions.stallMs): nothing was sent, and
   * cancel(entry.key, { id: entry.id }) can still stop it. stage: what it waits for now: 'building' (the SDK reads the chain and
   * runs the circuit), 'proving' (the proof), 'wallet' (balancing: the wallet may be locked, or asking the person), 'checking'
   * (this guard's own last look at an earlier call). Sent once stallMs has passed, and again whenever the stage changes after
   * that. Nothing is cut off by itself: proving can take minutes. 'stall-over', once: its bytes go now, or its callTx ends.
   * 'turn' (I171, GuardOptions.walletTurn) is said at once, not after stallMs, and is over ('stall-over') when the wallet is asked. 'passed' is said at once too.
   */
  | { kind: 'stalled'; entry: EntryInfo; stage: CallStage; ms: number }
  | { kind: 'stall-over'; entry: EntryInfo; ms: number }
  | { kind: 'submitted'; entry: EntryInfo }
  | { kind: 'settled'; entry: EntryInfo | { key: string }; outcome: Outcome; detail: string; ms: number; windowMs?: number; journal: JournalState; storedHash?: string; reason?: SettleReason; fault?: string }
  | { kind: 'resolved'; key: string; action: string; entry?: EntryInfo; detail?: string; journal?: JournalState; droppedLanded?: true }
  | { kind: 'warning'; key: string; code: WarningCode; detail: string };

/**
 * I32: what the person deciding saw: the entry id (EntryInfo.id) and the storedHash that the same reconcile() result or
 * CallNotStoredError carried. resolve() needs both for every action ('drop' too: it keeps exactly that stored state) and
 * refuses with StaleDecisionError if either changed. discard() needs only the id (DiscardOptions.id): it neither reads
 * nor writes the private-state store, and every condition it goes on (unreadable, another network, stuckReason, I38's
 * chain answer) is computed again under its lock; DiscardOptions.storedHash is optional and compared when given.
 */
export interface Seen { id: string; storedHash?: string }
/**
 * I32 (다) / I36: resolve(key, 'drop', seen, { allowLanded: true }). 'drop' keeps the stored state and removes the entry
 * with its candidate. When the chain shows the call landed (SucceedEntirely: every conflict), the device then holds no
 * trace of that landed call unless the stored state already has it (saved, then changed). call-guard cannot tell which,
 * so such a 'drop' is refused (nothing changed) unless allowLanded is true: the person states that the stored state shown
 * already holds this call, or accepts losing its private state. A stored state that is the call's starting state in
 * another format (the app migrated before the old entry settled) is not that: resolve(key, 'store', seen) and migrate
 * again. Not needed for FailFallible (undecidable), where the call's effect may not be on chain. Only for 'drop'.
 */
export interface ResolveOptions { allowLanded?: boolean }
/** discard(key, { force: true, reason }): the human escape for an entry the chain can never settle (I21). */
export interface DiscardOptions {
  /** I32: the id of the entry that was shown. Required for a readable entry; without it only an unreadable entry is removed. */
  id?: string;
  force?: boolean; reason?: string;
  /** I27: discard(key, { force: true, reason, allowOtherScope: true }) is the only way to remove another account's entry here. */
  allowOtherScope?: boolean;
  /**
   * I32 (optional, FABLE-REVIEW-G): the storedHash the shown result carried (undecidable results carry one). When given,
   * the stored private state is read under the lock and compared: another state -> StaleDecisionError, nothing changed.
   */
  storedHash?: string;
}
/**
 * I54: what cancel() did. cancelled: true: nothing of this call was handed over and nothing ever will be, whatever the proof
 * server or the wallet still answers. freed: the call has let its private state go, so the next one can be pressed at once
 * (false: another tab or process runs it and has not let go yet, e.g. a frozen tab: it still never sends it).
 * cancelled: false: nothing was changed, and `reason` says why: 'handed-over' (the wallet has the transaction: only the chain
 * says what becomes of it), 'gone' (no such call is waiting: it ended, or another one took its place), 'not-cancellable'
 * (opened with open(): whoever runs it would not ask first),
 * 'busy' (the decision lock was not free in time: try again).
 */
export interface CancelResult { cancelled: boolean; freed: boolean; reason?: 'handed-over' | 'gone' | 'not-cancellable' | 'busy'; detail: string }
/** I54: callTx was stopped by cancel() before anything was handed over: nothing was sent (a NotSentError) and nothing will be. */
export class CallCancelledError extends NotSentError {
  entry: EntryInfo;
  constructor(entry: Partial<JournalEntry>) {
    const info = entryInfo(entry);
    super(`call-guard: this call ("${info.circuitId}", journal ${String(info.id).slice(0, 8)}) was cancelled before anything was handed over: nothing was sent, and a proof or a wallet that still answers changes nothing`);
    this.name = 'CallCancelledError'; this.entry = info;
  }
}
/**
 * I56: callTx (or open()) without a privateStateId, but the circuit made a private state: midnight-js would drop it and
 * land the call. Nothing was sent. Give the privateStateId (as to findDeployedContract).
 */
export class PrivateStateIdMissingError extends NotSentError {
  constructor(circuitId: string) {
    super(`call-guard: circuit "${circuitId}" made a private state, but no privateStateId was given, so there is nowhere to keep it; not sent. Pass the privateStateId (it is left out only for a contract without private state)`);
    this.name = 'PrivateStateIdMissingError';
  }
}
/** What acknowledge() removed; the same record is emitted as a 'resolved' event. */
export interface AcknowledgeRecord { key: string; action: 'acknowledge'; entry: EntryInfo; journal: JournalState }
/** What discard() removed; the same record is emitted as a 'resolved' event. */
export interface DiscardRecord { key: string; action: 'discard' | 'force-discard'; entry?: EntryInfo; detail: string }

/**
 * Another call holds this private state's slot (or its lock): nothing was sent by this call (I35: a NotSentError).
 * B1: when callTx found an earlier call's entry in the slot, it settled it once as reconcile() would (same lock, same
 * decision); `settled` is that result (the same record reconcile() returns, with storedHash for conflict / undecidable,
 * so a person can resolve() it from here). Absent when nothing was settled (the lock was busy, or the slot was being
 * written).
 */
export class PendingCallError extends NotSentError {
  entry: EntryInfo;
  settled?: SettleResult;
  /** I352: only without `settled`: the request under way there is this very one. Left out: it is another one, or nobody can say. */
  sameRequest?: true;
  /** I640: as SettleResult.firstInput, beside sameRequest. */
  firstInput?: true;
  constructor(entry: Partial<JournalEntry> | EntryInfo, why: string, settled?: SettleResult) {
    const info = entryInfo(entry as Partial<JournalEntry>);
    super(`call-guard: ${why} ("${info.circuitId}", journal ${String(info.id).slice(0, 8)}, phase ${info.phase}).`);
    this.name = 'PendingCallError'; this.entry = info;
    if (settled) this.settled = settled;
  }
}
/**
 * I35 (REPORT §1, 2026-12-22): the wallet said it refused to send this call (walletRefused: a DApp connector APIError
 * Rejected / PermissionRejected, or the app's submitTx threw a NotSentError) after it was handed the bytes.
 * NOT a NotSentError (ACCEPTANCE-RC3 #3: wasNotSent is false, wasRefused is true): a wallet can say "refused" after it
 * relayed the bytes (an app's retry wrapper, a wallet that answers a closed window with Rejected), so the call may still
 * land. Its journal entry is NOT removed: it is kept, marked refused (EntryInfo.refused), and
 * settled from the chain until chain time passes settlesAfter (TTL + margin), never sent again (I47). The next call on
 * this private state is not blocked by it: callTx (and open()) ask the chain about its ids first and again right before
 * the new bytes go; if it landed, the new call is not sent (RefusedCallLandedError, also when reconcile() / watch() had
 * settled it meanwhile: SettleReason 'refused-landed', acknowledge()). Thrown only once the refusal is
 * journaled and read back: when it cannot be (the write failed, the lock was lost) callTx throws CallNotStoredError
 * instead (the entry is settled, and its bytes may be sent again, as any sent call's). The wallet's (or
 * the app's) error is `cause`.
 * No `entry` field (an app reads `entry` as "another call holds the slot"): the kept entry is `refusedEntry`.
 */
export class WalletRefusedError extends Error {
  declare cause?: unknown;
  refusedEntry: EntryInfo; journal: JournalState; settlesAfter?: string;
  constructor(err: unknown, entry: Partial<JournalEntry>, journal: JournalState, settlesAfter: string | undefined, note: string) {
    const x = err as { code?: unknown; message?: unknown; reason?: unknown } | null;
    const said = wasNotSent(err) || wasRefused(err) ? `the app's submitTx said nothing was sent (${String(x?.message ?? '').slice(0, 160)})` : `the wallet refused to send the transaction (${String(x?.code)}: ${String(x?.message ?? x?.reason ?? '').slice(0, 160)})`;
    super(`call-guard: ${said}. It may have been relayed before the refusal, so its journal entry is kept until ${settlesAfter ?? 'its TTL + margin'} and settled from the chain (never sent again); the next call on this private state asks the chain about it first and is not blocked by it${note}`);
    Object.defineProperty(this, 'cause', { value: err, writable: true, configurable: true, enumerable: false });
    this.name = 'WalletRefusedError';
    this.refusedEntry = entryInfo(entry); this.journal = journal;
    if (settlesAfter !== undefined) this.settlesAfter = settlesAfter;
  }
}
markRefused(WalletRefusedError);
/**
 * I35 (REPORT §1): a call on this private state that the wallet said it refused to send landed after all (the chain shows
 * it). This call was not sent, so the action is not done twice. `entry` is the refused call; `settled` what settling it
 * did (stored: its private state is saved now). Call again only if the action is wanted a second time.
 * ACCEPTANCE-RC3 #1: thrown once per refused call that landed, whoever saw it land: this call, or a reconcile() / watch()
 * before it (also before a restart, or in another tab). Those leave the entry as a marker (reason 'refused-landed'); it is
 * removed under this private state's lock when this error is thrown, or by acknowledge() when the app told the user itself.
 */
export class RefusedCallLandedError extends PendingCallError {
  constructor(entry: Partial<JournalEntry>, settled: SettleResult) {
    super(entry, `the earlier call on this private state that the wallet said it refused to send landed after all (${settled.outcome}: ${settled.detail.slice(0, 160)}); this call was not sent, so it is not done twice. Call again only if you want it a second time`, settled);
    this.name = 'RefusedCallLandedError';
  }
}
/**
 * The call was handed to the node but its private state is not stored (yet). outcome says why; journal says whether the
 * entry is still there (I31); cleanup lists clean-up steps that failed afterwards (I30, also sent as 'warning' events).
 */
export class CallNotStoredError extends Error {
  entry!: EntryInfo; outcome!: Outcome; detail!: string; retryAfterMs?: number; journal!: JournalState; cleanup!: string[];
  /** Why, machine-readable (SettleReason, core/types.ts): e.g. 'fail-entirely-until-ttl' for a pending FailEntirely. */
  reason?: SettleReason;
  /** 'offline' because something threw (often the private-state store), not because the chain did not answer: as SettleResult.fault. */
  fault?: string;
  /** I32: for conflict / undecidable, the hash of the stored private state it was decided against (pass it to resolve()). */
  storedHash?: string;
  /** B3: the chain time (ISO) of the chain answer the decision was made on; absent when the chain gave none. */
  chainTime?: string;
  /**
   * B3: the chain time (ISO) after which a tx the chain still does not show can no longer land: the entry's TTL +
   * ttlMarginMs. Compare it with chainTime, not with the device clock. Absent for an entry without a valid TTL.
   */
  settlesAfter?: string;
  /**
   * I35 (F1): what the submit reported, as the wallet / node threw it (callTx sees it before midnight-js wraps it): an
   * error the guard cannot read as "nothing was sent" (Disconnected, InternalError, a transport error, a node refusal).
   * The call may still land, so it is settled from the chain; show the cause, and settlesAfter for how long it can last.
   * Absent when the submit itself did not fail.
   */
  declare cause?: unknown;
  constructor(entry: Partial<JournalEntry> | EntryInfo, outcome: Outcome, detail: string, retryAfterMs?: number, extra: { journal?: JournalState; cleanup?: string[]; storedHash?: string; chainTime?: string; settlesAfter?: string; reason?: SettleReason; fault?: string; cause?: { err: unknown } } = {}) {
    super(`call-guard: ${outcome}: ${detail}`);
    this.name = 'CallNotStoredError';
    Object.assign(this, { entry: entryInfo(entry as Partial<JournalEntry>), outcome, detail, retryAfterMs, journal: extra.journal ?? 'kept', cleanup: extra.cleanup ?? [] });
    if (extra.reason !== undefined) this.reason = extra.reason;
    if (extra.fault !== undefined) this.fault = extra.fault;
    if (extra.storedHash !== undefined) this.storedHash = extra.storedHash;
    if (extra.chainTime !== undefined) this.chainTime = extra.chainTime;
    if (extra.settlesAfter !== undefined) this.settlesAfter = extra.settlesAfter;
    if (extra.cause) Object.defineProperty(this, 'cause', { value: extra.cause.err, writable: true, configurable: true, enumerable: false });
  }
}
/**
 * I32: resolve() / discard() was given what the person saw (Seen), and the entry or the stored private state is not that
 * any more (a later call replaced the entry, another tab saved, the state was written or restored meanwhile), or the call
 * is no longer a person's decision (the chain and the stored state now let reconcile() settle it by itself). Nothing was
 * changed and no event was sent: run reconcile() again and show the new result.
 */
export class StaleDecisionError extends Error {
  key: string; seen: Partial<Seen>; current: { id?: string; storedHash?: string };
  constructor(key: string, seen: Partial<Seen>, current: { id?: string; storedHash?: string }, why: string) {
    super(`call-guard: ${why} (I32); nothing was changed. Run reconcile() and decide again on what it shows now`);
    this.name = 'StaleDecisionError'; this.key = key; this.seen = { ...seen }; this.current = current;
  }
}
/**
 * What callTx returns once the new private state is stored: the chain's record of the tx, plus I31 journal and I30
 * cleanup. B2: also what midnight-js submitCallTx gives for the call, as far as call-guard knows it: `result` (the
 * circuit's return value, also as private.result), `private.nextPrivateState` (a copy of the stored state) and `public`
 * (the SDK's public call data from building, e.g. nextContractState, with txId / status / blockHeight from the chain).
 * Not the SDK's finalized tx fields call-guard does not read (txHash, identifiers, segment map, the tx itself).
 */
export type CallResult = NonNullable<ChainAnswer['found']> & {
  journal: JournalState; cleanup: string[];
  /**
   * An earlier call of this private state that this call found open in the journal and settled first (B1): what became of
   * it. 'stored': it had landed too, so BOTH calls are on chain (ACCEPTANCE-RC3-R2 CE1b: a second press right after a
   * 'pending' one landed twice, and its result said only "stored"). Also on the error when this call ends in one.
   * earlier.sameRequest (I50) says whether it was this same request (circuit and arguments).
   */
  earlier?: SettleResult;
  /** I640: this press had other input (arguments, or a patchState that makes another value) than what landed: it sent on the transaction of an earlier press of this same request, with the input of that one. Nothing put in now was sent. */
  firstInput?: true;
  result: unknown;
  private: { result: unknown; nextPrivateState: unknown };
  public: Record<string, unknown> & { txId: string; status: string; blockHeight?: number };
};
/**
 * One settled entry: what reconcile() returns per entry and what a 'settled' event carries. B3: chainTime is the chain
 * time of the answer it was decided on, settlesAfter the chain time (TTL + ttlMarginMs) after which a tx still not shown
 * can no longer land (both ISO, both absent when unknown).
 */
export interface SettleResult {
  key: string; entry?: EntryInfo; outcome: Outcome; detail: string; ms: number; retryAfterMs?: number; journal: JournalState; storedHash?: string; chainTime?: string; settlesAfter?: string;
  /** Why, machine-readable (SettleReason, core/types.ts): e.g. 'fail-entirely-until-ttl' (pending FailEntirely), 'not-looked-at'. */
  reason?: SettleReason;
  /**
   * ACCEPTANCE-RC3 #9: 'offline' because something threw while this entry was settled (often the private-state store: another
   * network's store, a changed password), not because the chain did not answer: that error's class name (its cause's when
   * it is a plain Error), e.g. 'VaultNetworkError'. A name only, never a message. Waiting does not help with most of them.
   */
  fault?: string;
  /**
   * I50: only on an earlier call that a callTx / open() found (CallResult.earlier, PendingCallError.settled): was it the same
   * request, i.e. the same circuit with the same arguments? Absent: the same circuit, but the arguments of one of the two are
   * not known (journaled by open() without args, or arguments that cannot be compared).
   */
  sameRequest?: boolean;
  /** I640: only beside sameRequest true: this press may have had other input than that call (its arguments are others, or it has a patchState). What it put in was not sent. */
  firstInput?: true;
  /** I260: only beside sameRequest true of a press that was held: how many more landings of this same request wait to be told, one per press. */
  more?: number;
}
/**
 * B1: reconcile({ deadlineMs, signal }) does not hold app start-up: once deadlineMs passed or signal aborted, the
 * entries not looked at yet are 'offline' with journal 'unknown' and reason 'not-looked-at' (I40: nothing read or
 * written for them, so nothing is claimed about them) and an entry being settled at that moment is 'busy' (journal
 * 'unknown'): its settle goes on under its lock and sends its own 'settled' event when it ends.
 * wait: false (I300): one look at each entry. What was sent again (I47) is not waited for: it is 'pending' ('resent'), and the entries after it have their turn.
 */
export interface ReconcileOptions { deadlineMs?: number; signal?: AbortSignal; wait?: false }
/**
 * B1: guard.watch(): reconcile() again by itself. After each pass: a pending entry is asked again at its retryAfterMs,
 * offline / busy ones after offlineMs, a person's ones (conflict, undecidable, foreign, unreadable) after maxMs; with
 * no entry left it waits until callTx leaves one (CallNotStoredError, PendingCallError with `settled`: by its result) or
 * is refused because another call, reconcile or process holds the private state (PendingCallError without `settled`:
 * after offlineMs), until a reconcile() the app calls itself shows an entry still open (portable importBackup's: by the
 * same rules as after a pass), or the browser comes back online / visible. Every delay is kept within [minMs, maxMs]: none of
 * these wake-ups but that of the browser (and the journal's onRemoved), which looks at once, asks sooner than minMs from now, and they only ever move the next pass earlier, so repeated ones (an app
 * retrying callTx) still give one pass per delay. It only calls reconcile(): no decision of its own.
 */
export interface WatchOptions {
  /**
   * Called after a pass whenever the results (key, entry id, outcome, journal, and whether the wallet refused the last
   * hand-over: 'hand-over-refused') differ from the last ones told; the first pass always, and so is the next pass after a
   * callTx / open() of this guard ended with an entry still open or was refused because of one: whoever was told "wait"
   * then hears how it stands now, also when it is over and nothing differs from before that press.
   */
  onChange?: (results: SettleResult[]) => void;
  /**
   * A pass that threw (InvariantError, the journal could not list): told here, asked again after offlineMs. An
   * InvariantError from reconcile() carries the pass's results (err.results): onChange gets them first. Also an
   * InvariantError of a settle that went on in the background after a reconcile() deadline (I40, 'warning' event).
   */
  onError?: (err: unknown) => void;
  minMs?: number; maxMs?: number; offlineMs?: number;
  /** Passed to each reconcile() (default 20 s): one hung indexer request never stops the watch. */
  deadlineMs?: number;
  /** Stops the watch when aborted (as stop()). */
  signal?: AbortSignal;
  /** Where 'online' / 'visibilitychange' are listened for (default globalThis, when it has addEventListener). */
  target?: { addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void };
}
export interface Watch {
  stop(): void;
  /** Looks now. tell (I890): the app has shown rows this watch did not give it, so what the next pass finds is told also when it is what this watch said last (an empty list too). */
  check(o?: { tell?: true }): Promise<SettleResult[]>;
}
/** B7: what open() journals for a call submitted outside callTx (see open()). */
export interface OpenSpec {
  contractAddress: string; circuitId: string;
  /** Left out (I56): a call without private state; then nextPrivateState and prev... are left out too, and args names its slot. */
  privateStateId?: string;
  /** I200, only for a carried call without private state (phase 'submitted', with its id): the key of its slot on the device it comes from (JournalEntry.slot ?? key). It stays under it until that request is pressed here. */
  slot?: string;
  /** Every identifier of the finalized tx (hex; a leading 0x is stripped). */
  txIds: readonly string[];
  /**
   * The tx TTL: a Date, epoch MILLISECONDS or an ISO string. I42 ④: a TTL before 2001-09-09 (epoch ms < 1e12) is refused
   * whatever its form (NotSentError, nothing journaled): it is almost surely seconds read as milliseconds (1970), and the
   * first reconcile() would drop the entry before the tx can land. Pass seconds as new Date(seconds * 1000).
   */
  ttl: Date | number | string;
  /** What the store must hold once the tx lands (the call's next private state). Required with privateStateId. */
  nextPrivateState?: unknown;
  /** The stored private state the call was built on (its hash is the entry's prevHash). */
  prevPrivateState?: unknown;
  /** Or its hash, as carried in another device's entry (EntryInfo.prevHash, stateHash). */
  prevHash?: string;
  /** I50: the circuit's arguments, only to know this request again after a restart (JournalEntry.req); they are not journaled. */
  args?: readonly unknown[];
  /** I230: the app's own name for this request, in the place of args. */
  requestId?: string;
  /** Only with phase 'submitted' (I144): the carried entry's own fingerprint of the request (JournalEntry.req), instead of args. */
  req?: string;
  /** Only with phase 'submitted' (I144): when the carried request was made (JournalEntry.createdAt; default now). */
  createdAt?: string;
  /**
   * Only with phase 'submitted' (I751): JournalEntry.since of the carried entry, the height (or the ISO time) before its transaction was made. Left out: createdAt stands for it, and that is the clock
   * of the device it comes from: with one that was more than 30 minutes ahead, a transaction that landed could be taken for one that never did (I250).
   */
  since?: number | string;
  /** Only with phase 'submitted' (I372): JournalEntry.pressedAt of the carried entry. */
  pressedAt?: string;
  /**
   * 'submitting' (default: the bytes go next) or 'submitted' (a carried entry whose tx was already sent). I42 ③:
   * 'submitted' needs prevHash or prevPrivateState (the state the carried call was built on); without either it is
   * refused (NotSentError, nothing journaled), because "the stored state now" would make I2 void for it. 'submitting'
   * without either takes the stored state now (as the SDK does; a write between building and open() is then not seen).
   */
  phase?: 'submitting' | 'submitted';
  /**
   * A carried entry's id: kept. If the slot already holds an entry with this id AND the same call (sent phase, every
   * tx id, TTL, candidate hash, era, network, and starting-state hash when given), nothing is written (opened: false).
   * The same id with anything else is another call: it goes the B1 way (settled first; PendingCallError if still open).
   */
  id?: string;
  /**
   * B8 / I37: the ledger era the call was built for, as carried (EntryInfo.era). Default: this guard's era. An entry of
   * another era is never dropped by this guard (I37); force discard opens only once chain time passes TTL + margin (I38).
   */
  era?: string;
  /**
   * I55: the circuit's return value, as { value }, to be given back by circuitResult() once the call is stored. A carried
   * entry's `result` as it is. One the journal cannot carry does not stop the call: its absence is recorded. Private data.
   */
  result?: RecordedResult;
  /** I150: JournalEntry.fallibleIn (the segments that hold all the call does), if the caller knows it. */
  fallibleIn?: readonly number[];
  /**
   * I151, only with phase 'submitted' and an id: a carried call the wallet (or the node) said it refused, as its entry says
   * (JournalEntry.refused, refusedBy). The next call here goes past it exactly as on the device it comes from.
   */
  refused?: string; refusedBy?: 'node';
  /**
   * I174, with refused: the wallet had taken the call before it refused it (JournalEntry.noResend). So here too the same request is not made
   * anew while this one can still land.
   */
  taken?: true;
  /**
   * I151: the carried refused call had already been gone past: it is journaled beside the slot, never in it, with the id of the call
   * that went past it, if one did (JournalEntry.passedBy). Carry these before the entry of the slot.
   */
  aside?: { passedBy?: string };
  /** I151: the carried call went past refused calls that were still open (JournalEntry.passedRefused). */
  passedRefused?: readonly string[];
  /**
   * I152, only with phase 'submitted' and an id, and not for a refused call: the carried call's own bytes (JournalEntry.tx, hex). They are
   * not sent by this, nor by reconcile() or watch(): only a press of the same request (req) here hands them over, exactly as they are.
   */
  tx?: string;
}
export interface OpenRecord { key: string; entry: EntryInfo; opened: boolean; /** As CallResult.earlier: the earlier call this open() settled out of the slot. */ earlier?: SettleResult }
/**
 * What resolve() did; the same record is emitted as a 'resolved' event. droppedLanded (I32 다): present (true) when a
 * 'drop' on allowLanded removed the candidate of a call the chain showed landed (SucceedEntirely).
 */
export interface ResolveRecord { key: string; action: 'store' | 'drop' | 'set'; entry: EntryInfo; journal: JournalState; droppedLanded?: true }
export interface Conflict { other: { label: string; pid: number }; zswap: string[]; dust: string[] }
/** Side check registry (Node: InflightRegistry). */
export interface CoinRegistry {
  claim(r: { label: string; pid: number; at: number; ttl: number; zswap: string[]; dust: string[] }): Promise<Conflict[]>;
  release(label: string): Promise<void>;
}
export class CoinConflictError extends NotSentError { // I35: refused before submit
  conflicts: Conflict[];
  constructor(conflicts: Conflict[]) {
    const c = conflicts[0];
    super(`call-guard: this transaction spends the same ${c.dust.length ? 'DUST' : 'shielded'} coin as "${c.other.label}" (pid ${c.other.pid}). Only one can land; not submitted.`);
    this.name = 'CoinConflictError'; this.conflicts = conflicts;
  }
}

/** What call-guard needs from midnight-js. Injected in tests; loaded lazily otherwise. */
export interface Sdk {
  /** options.calls (guard.batch()): several calls in one transaction, options.circuitId then names them all (src/batch.ts). */
  createUnprovenCallTx(providers: any, options: any): Promise<any>;
  submitTxAsync(providers: any, options: any): Promise<string>;
  inspect(finalized: any): { txIds: string[]; ttl?: number; zswap: string[]; dust: string[]; /** I150: JournalEntry.fallibleIn; left out when not known */ fallibleIn?: number[] };
  /**
   * I47 (T3-RESULT): the finalized tx's bytes as handed to the node (midnight-js LedgerTransaction.serialize()), and the
   * same tx made again from them (LedgerTransaction.fromBytes(era, 'Finalized', bytes)). With both, callTx journals the
   * bytes with the ids at 'submitting', and a sent call whose ids the chain does not show before its TTL is sent again by
   * reconcile() exactly as it was (never rebuilt or re-proved). Without them nothing is sent again.
   */
  txBytes?(finalized: any): Uint8Array;
  fromBytes?(bytes: Uint8Array, era: string): any | Promise<any>;
  /**
   * B8: the ledger era this SDK builds and reads transactions for (midnight-js LedgerEra, e.g. 'v9'). Written into every
   * entry (JournalEntry.era) and compared with it when settling (I37). Default LEDGER_ERA ('v9'). I46: read once, when the
   * guard is created; one guard has one era for its whole life (a later change of sdk.era is not seen: create a new guard).
   */
  era?: string;
}

/** @internal The clocks the settling window of a refused call reads (GuardOptions.refusedSettleMs), all in ms. */
export interface SettleClock { mono(): number; wall(): number; sleep(ms: number): Promise<void> }
export const REAL_CLOCK: SettleClock = { mono: () => performance.now(), wall: () => Date.now(), sleep: (ms) => new Promise((r) => setTimeout(r, ms)) };
/**
 * GuardOptions.refusedSettleMs by default. "Two blocks" (12 s) is not enough on Midnight: the indexer shows only finalized
 * blocks. Measured on a devnet of node 2.1 + indexer 4.4 (6 s blocks), 25 calls from the hand-over until the
 * indexer showed them: 13.1 to 19.7 s, median 16.7 (into a block 0.2 to 5.9 s, then 13.0 to 14.2 s to be finalized and
 * indexed); docs/gate3/ACCEPT-R3A.md. 30 s leaves room for one missed block.
 */
export const REFUSED_SETTLE_MS = 30_000;
/** By then a sent call has normally shown up (the same measurement): when callTx's own 'pending' is worth asking again (askSoon). */
const SHOWN_BY_MS = 30_000;
/**
 * When this page or process saw a wallet refuse a call (entry id -> monotonic ms). Shared by every guard here, because the
 * wall clock can jump. Another tab or a restarted page has only the entry's own `refused` time (waitedSince).
 */
const REFUSED_AT = new Map<string, { at: number; nth: number }>();
/** nth: which hand-over was refused (0: the call's own, else JournalEntry.resent): a refusal of an earlier one says nothing about when the last one was refused. */
const noteRefused = (id: string, at: number, nth: number) => {
  REFUSED_AT.delete(id); REFUSED_AT.set(id, { at, nth });
  if (REFUSED_AT.size > 256) REFUSED_AT.delete(REFUSED_AT.keys().next().value!); // oldest first: its window is long over
};
/**
 * I35 (ACCEPTANCE-RC3 #2): how long ago, at least, the wallet refused `s`, as of `at` (monotonic) and `wall`. Refused in
 * this page or process: the monotonic clock says it, no clock jump matters. Refused elsewhere (another tab, before a
 * reload): what this call spent since it began counts (the refusal is older than that), and more only if the device
 * clock AND the chain's own time both say so. A device clock that jumped ahead alone does not end the window; one set
 * back, or ahead of the chain, costs the whole window from this call's start and no more. (start/steps.ts asks too: I190.)
 */
export function waitedSince(s: JournalEntry, began: number, at: number, wall: number, chainMs: number | undefined): number {
  const here = REFUSED_AT.get(s.id);
  if (here !== undefined && here.nth === (s.resent ?? 0) && here.at <= at) return at - here.at;
  const refused = Date.parse(s.refused ?? '');
  const both = Number.isFinite(refused) && chainMs !== undefined ? Math.min(wall, chainMs) - refused : 0;
  return Math.max(at - began, Number.isFinite(both) ? both : 0);
}
/**
 * I373: how much longer "not on chain" is no answer about a refused call. Not only by what has passed (waitedSince): the answer has to be about blocks from after the
 * refusal. An indexer that is far behind says "not on chain" of what landed long ago. needs: by its head's time, until a block after the refusal. A head whose time stands
 * still, or that is further behind than anybody waits (a device clock far ahead reads the same), ends it as before.
 */
export const settleLeft = (s: JournalEntry, began: number, at: number, wall: number, chainMs: number | undefined, settleMs: number): number => {
  const waited = waitedSince(s, began, at, wall, chainMs); return Math.max(settleMs - waited, unseen(Date.parse(s.refused ?? ''), chainMs, waited, settleMs));
};
export const unseen = (refused: number, chainMs: number | undefined, waited: number, settleMs: number): number => { const needs = refused + settleMs / 5 - (chainMs ?? NaN); return needs > 0 && needs <= 5 * settleMs && waited < 6 * settleMs ? needs : 0; };

export interface GuardOptions {
  journal: JournalStore;
  /** Indexer GraphQL URL (v4). Chain time and tx results come from it. Required unless chain is given. */
  indexerUri?: string;
  /** Chain reader (tests, or a custom one). observe() must throw when it gets no explicit answer. */
  chain?: ChainReader;
  /** How often callTx asks the chain while waiting for the block. Default 1 s (as the SDK). */
  pollMs?: number;
  /** After the tx TTL, chain time must pass this margin before "not found" means "will never land". Default 120 s. */
  ttlMarginMs?: number;
  /**
   * How long callTx waits after its bytes were handed to the wallet before it throws CallNotStoredError('pending'). Default 120 s.
   * I49: the chain is asked from the hand-over on, whatever the wallet does, so a call that lands is settled then even if
   * submitTx never answers. A wallet that answers "accepted" within it gives the block the same time again, from the answer.
   */
  waitMs?: number;
  /**
   * I54: how long callTx may take before it has handed anything over until a 'stalled' event says so (building, proving, the
   * wallet's balancing). Default 60 s; 0: never. It only tells: nothing is cut off, a person decides with cancel().
   */
  stallMs?: number;
  /** Timeout of one indexer request. Default 10 s. */
  lookupMs?: number;
  /**
   * I35 (ACCEPTANCE-RC3 #2): the settling window of a call the wallet said it refused. Default 30 s; 0 turns it off.
   * A wallet can say "refused" after it relayed the bytes, and a relayed transaction is not visible at once: it waits in
   * the node's pool, gets into a block and is finalized before the indexer shows it (devnet, 25 calls: 13 to 20 s).
   * So the next callTx on that private state is built and proved as always, and right before its bytes go it waits until
   * this much time has passed SINCE THE REFUSAL, asking the chain every pollMs. The refused one shows up: not sent,
   * RefusedCallLandedError. It does not: sent. The time spent proving counts, so a real refusal costs at most the rest.
   * open() waits the same way before it returns. A refused call that lands later still ends as a visible conflict
   * ('double-landing'), never in silence. On a network that takes longer to show a transaction, raise it.
   */
  refusedSettleMs?: number;
  /**
   * I120: gives back what the wallet booked (coins, DUST) for a transaction that will never be sent: a call cancelled, or
   * refused by this guard, after the wallet had balanced it. tx: exactly what this app's walletProvider.balanceTx returned.
   * With the wallet SDK: wallet.revertTransaction, given what this app's submitTx gives wallet.submitTransaction (the wallet's own
   * form of the transaction: any other is ignored in silence). Called at most once per transaction, and only when no byte of it
   * was handed over and no journal entry of the call is left, so nothing can send it any more; never after a hand-over,
   * whatever the wallet or the node answered. For an app that holds the wallet itself: DApp connector wallets (Lace) have no such call.
   */
  releaseUnsent?: (tx: unknown) => unknown;
  /** I460: providers.walletProvider.balanceTx never sends the transaction itself (the wallet connector). Left out: it may, unless it is marked with onlyBalances(). */
  onlyBalances?: boolean;
  /**
   * I903: the longest time (ms, from when it is asked) that whoever pays gives a transaction they send. Theirs is the only answer that says what time it has: when that answer is lost, the
   * request is waited for this long, instead of for the time the transaction had before. Left out: whoever pays leaves the time as it is.
   */
  payerTtlMs?: number;
  /**
   * I171: when each call asks the wallet to balance: ask() asks it. For a wallet that shows one window at a time (./start: one line for
   * all tabs of the site). waits(true) while the call stands behind another one ('stalled', stage 'turn': it can be cancelled),
   * waits(false) when its turn has come; passed(): the window it had went to another request ('stalled', stage 'passed'); over: the call has
   * ended. Once asked, the wallet's answer comes back whenever it comes, also after over: what it booked has to be released (I120). Its
   * errors are read as the wallet's own. Left out: asked at once.
   */
  walletTurn?: <T>(ask: () => Promise<T>, turn: { waits(on: boolean): void; passed(): void; over: Promise<unknown> }) => Promise<T>;
  /**
   * I161: awaited once per call, as the last thing that may take long: the proof and the wallet have answered, and nothing is
   * journaled as sent yet. `entry` is the entry as it is journaled next ('submitting', with the bytes and the private state it
   * leads to). What it throws ends the call: not sent, and nothing of it is left. For a copy that has to be somewhere else before
   * the bytes go (./start). Not asked for the same bytes handed over again (I47). A cancel() during it wins (I54).
   */
  beforeHandOver?: (entry: JournalEntry, /** I460: once more, for one that whoever pays was asked for, so it may have gone, and that came back paid. more: with other ids or a later TTL than it had the first time. */ paid?: { more: boolean }) => Promise<void>;
  /** @internal ./start (I424): awaited right before the bytes of a request that came with a backup go from here for the first time, on its press (I152). What it throws ends the press: not sent, and the entry stays as it is. */
  beforeCarried?: (entry: JournalEntry) => Promise<void>;
  /** @internal ./start, for deployments (I424): an entry does not say which request it was (no `req`): a press of it is sendOn(). */
  pressedById?: boolean;
  /** @internal ./start (I234): awaited under the lock of the private state, before a new call reads it. What it throws ends the call: not sent, nothing of it is left. */
  beforeState?: (at: { contractAddress: string; privateStateId: string }, lock: StateLock) => Promise<void>;
  /** @internal ./start (I770): awaited right before patchState writes, and only when it changes something. What it throws ends the call: not sent, and the private state is as it was. */
  beforePatch?: (entry: JournalEntry) => Promise<void>;
  /** @internal ./start, for deployments: a refusal by the node that comes late marks the entry refused at once (I110), as one the caller was told. */
  nodeRefusalTold?: boolean;
  /** @internal Tests only: the clocks and the pause of that window. */
  clock?: SettleClock;
  /** A pre-submit entry older than this is treated as abandoned whoever owns it. Default 30 min. */
  maxBuildMs?: number;
  /** Side check: refuse a tx that spends a coin another in-flight tx spends. Default off. Node entry accepts true. */
  coinCheck?: false | CoinRegistry;
  /** Who owns an entry and whether it is alive. Given by the entry point (Node: processes, browser: Web Locks). */
  liveness: Liveness;
  onEvent?: (e: GuardEvent) => void;
  /**
   * Asked when a call has just settled an earlier one of the same private state as landed and stored (CallResult.earlier),
   * before anything of the new call is journaled: true: the new call is not sent (PendingCallError, `settled` is the
   * earlier one). Default: it is sent, and its result carries `earlier`. next.sameRequest (I50): the new call is the same
   * request as the earlier one (circuit and arguments); absent: the same circuit, the arguments of one of them not known.
   * Not asked about a request that holdUntold holds by itself. It cannot know of a call that reconcile() / watch() settled before: that is holdUntold.
   */
  stopAfterLanded?: (earlier: SettleResult, next: { circuitId: string; sameRequest?: boolean }) => boolean;
  /**
   * I50: never do one request twice because nobody heard that it was done. Default true (since the acceptance round of 2026-12-24).
   * A call that was cut off (reload, crash, a wait that ended 'pending') and landed is "told" only by its own callTx returning
   * it, or by acknowledge(). Until then its entry stays as a marker (reason 'landed-untold'), whoever settled it: reconcile(),
   * watch() (also when onChange got it: that says nothing about a person), another tab, or another call. The next callTx /
   * open() of the SAME request (circuit and arguments) is not sent, once: PendingCallError, `settled` is the landed call, and
   * the one after it is sent. Another request is not held. While the earlier one is still open nothing new is sent, as always:
   * the same press waits for it, or sends the very same bytes again (I47). Where the arguments of one of the two are not
   * known, the same circuit counts as the same request.
   * Not covered: another device, a cleared journal, a request whose arguments the app makes anew each time (a nonce, a time),
   * so that it looks like another one; and one whose real input is in the private state (a witness), not in the arguments,
   * looks like the same one. false: the entry goes when the call is settled, and a repeated request is sent. For an app that
   * asks before every repeat itself, or whose same request is meant to run again and again with nobody looking.
   */
  holdUntold?: boolean;
  /**
   * @internal ./start (I206; needs holdUntold): what a press is told of (its own result, or the earlier landing that holds it) keeps its marker in
   * the journal when callTx ends, for this page as good as gone. told(what callTx gave or threw) then takes it out, once the app has it. A page
   * that died in between has the marker, and the same request is held once.
   */
  tellLater?: boolean;
  /** @internal ./start (I322): what was told on this device, and when, for all its pages and both its guards. Without it: for this guard alone. */
  toldLog?: ToldLog;
  /** @internal ./start/node (I722): entries whose end was told in a process that has ended, with the marker still in the journal: they hold nothing here, and the first look takes them out. */
  toldBefore?: readonly string[];
  sdk?: Sdk;
  /** @internal ./start (deployments): what loads the SDK when `sdk` is not given. Default: midnight-js (loadSdk). */
  loadSdk?: () => Promise<Sdk>;
  /**
   * I27: the account this guard works for. Recommended: walletProvider.getCoinPublicKey() (the value midnight-js uses
   * as the private-state store's accountId), or your own account id. Not secret (it is in events and pending()).
   * When set, it is written into every entry and mixed into the journal key; an entry written for another scope is
   * 'foreign' (kept, never saved into this account's store or deleted), and resolve()/discard() refuse it
   * (only discard({ force: true, reason, allowOtherScope: true }) goes on, under its own rules). I29: an entry written
   * WITHOUT a scope (a guard without scope) is foreign too, since its account is unknown: settle it
   * on the account that made it with a guard without scope, then pass scope. Until then a scoped call on the same
   * contract and private-state id is refused (one open call per private state). Pass it whenever one journal store can
   * see more than one account; once passed, keep passing it.
   */
  scope?: string;
  /**
   * I28: the account the private-state store (and wallet) point at RIGHT NOW, for a store object that follows the wallet's
   * current account. Needs scope. When given, callTx refuses to start (and to submit) unless it returns scope, and every
   * settle / resolve looks right before it reads or writes the store: another account -> 'foreign' (nothing read or
   * written, entry kept), a throw -> 'offline' (entry kept). If it changed while the store was being written, the entry
   * is kept and InvariantError('I28') is thrown (the value may sit in the other account's store; this account loses
   * nothing). Without it, the providers must be bound to the guard's account: on an account switch, create new providers
   * and a new guard (scope alone cannot see a store that follows the current account).
   */
  scopeNow?: (when: ScopeWhen) => string | Promise<string>;
}
/**
 * What the account is asked for (scopeNow's argument; one that does not look at it is asked the same every time). 'start': a call begins. 'wallet': in its
 * turn, right before the wallet is asked to balance. 'hand-over': right before the bytes go. 'store': the private-state store is about to be, or was just,
 * read or written: for a store that is bound to its account this is always the guard's own. A NotSentError it throws for the first three is the call's error.
 */
export type ScopeWhen = 'start' | 'wallet' | 'hand-over' | 'store';

/**
 * The node said the tx is invalid: it was not accepted and never will be. Transport errors are NOT this. REPORT §1
 * (2026-12-22): a bare 1010 anywhere in the text was read as the node's code ("request timed out after 1010 ms"). Now only
 * "Invalid Transaction" or 1010 as the code ("1010: ..."), and never with a transport word in the text.
 * A 1010 is no proof that the call did not land: the node answers 1010 (Custom error: 244) for the copy of a tx that is already in a block
 * (ACCEPTANCE-RC3 #4), so the entry is always kept. But it decides more than the words of the error (I110): after a refusal of its first hand-over
 * the next press asks the chain for 30 s and then sends a NEW transaction, where any other submit error holds it until the TTL is over. So what is no refusal must not read as one (I732).
 */
export const isNodeRejection = (e: any): boolean => {
  const all = causesOf(e); for (const x of all) {
    const m = typeof x === 'object' && x !== null ? String((x as any).message ?? '') : String(x);
    if (/Invalid Transaction|(?:^|[\s(["'`])1010\s*:/i.test(m) && !TRANSPORT.test(m)) return true;
    if (POOL_REFUSALS.has((x as any)?.code) && fromPool(x, m, all) || POOL_DROPS.has((x as any)?._tag)) return true;
  }
  return false;
};
/**
 * The author RPC's codes for a transaction the node's pool turned away, so it never was in it, and the wallet SDK's tags for one the
 * pool dropped as invalid (another transaction of the same contract or coins went first) or replaced. As the wallet SDK reads
 * them itself (wallet-sdk-capabilities, classifySubmissionFailure). Not here: 1012 (seen lately, perhaps in a block), 1013 (it is
 * in the pool), 1040 (no reason), TransactionDroppedError (dropped for want of room: a peer may still include it).
 */
const POOL_REFUSALS = new Set<unknown>([1001, 1002, 1010, 1011, 1014, 1015, 1016, 1018, 1019, 1020, 1021]);
/** Words of a connection that broke: whatever number stands beside them, the node may have the bytes. */
const TRANSPORT = /ECONN|ETIMEDOUT|socket|network|timed? ?out|timeout|disconnect|\bconnection\b|\bclosed?\b|\bclosing\b|going away|extension/i;
/** What the author RPC says with these codes (polkadot-sdk, rpc-api/src/author/error.rs). */
const POOL_SAYS = /invalid format|Verification Error|Invalid Transaction|Unknown Transaction Validity|Priority is too low|Cycle Detected|Immediately Dropped|not propagable|does not provide any tags|Invalid block ID|not accepting future transactions/i;
/**
 * I732: 1001, 1002, 1010, 1011, 1014 and 1015 are close codes of a WebSocket as well, and then nobody refused anything. So the number alone says nothing: it has to come in an answer of the node, which is polkadot's RpcError,
 * the cause that the wallet SDK's SubmissionError names (where the SDK itself reads it), or an error with the pool's own words. Not known: the request waits, as after any lost connection.
 */
const fromPool = (x: any, said: string, all: unknown[]): boolean => x.type !== 'close' && !('wasClean' in x) && !TRANSPORT.test(`${said} ${typeof x.reason === 'string' ? x.reason : ''}`)
  && (x.name === 'RpcError' || POOL_SAYS.test(said) || all.some((y: any) => y?._tag === 'SubmissionError' && y.cause === x));
const POOL_DROPS = new Set<unknown>(['TransactionInvalidError', 'TransactionUsurpedError']);
/**
 * I110: the node refused these bytes, and not because it has them already. Custom error 244 (IntentAlreadyExists) is what it
 * answers for a copy of a transaction that is in a block: that call landed, so it is waited for as any sent one.
 * Any other refusal is no proof that nothing landed either (an earlier hand-over by the wallet itself may have): the entry is kept.
 */
const turnedAway = (e: unknown): boolean => isNodeRejection(e) && !causesOf(e).some((x) => /custom error:?\s*244\b/i.test(`${(x as any)?.message ?? (typeof x === 'string' ? x : '')} ${String((x as any)?.data ?? '')}`));
/**
 * I35 (F1, 2026-12-21): the wallet itself refused to send, before anything reached the node: a DApp connector APIError
 * (@midnightntwrk/dapp-connector-api 4.x ErrorCodes) with code 'Rejected' ("the user rejected the request") or
 * 'PermissionRejected' (the DApp may not call it), thrown by midnightProvider.submitTx; or an error the app's own
 * submitTx marked NotSentError (it knows nothing was sent). Everything else may have reached the node and stays settled
 * from the chain: 'Disconnected' (the wallet may have forwarded it before the connection went), 'InternalError',
 * 'InvalidRequest' (can be a node refusal a wallet maps), 'InsufficientFunds', transport errors. The wallet SDK's
 * lifecycle tag { _tag: 'Rejected' } is a chain verdict, not this (it has no `code`).
 */
// REPORT §1 (2026-12-22): only the DApp connector's own error type counts. Was: an error without `type` too, so any
// error with code 'Rejected' (an app's retry wrapper after a relayed first try) dropped the entry unasked. Both kinds now
// keep the entry (WalletRefusedError); this only decides whether the next call waits for it.
const WALLET_REFUSED = new Set(['Rejected', 'PermissionRejected']);
const walletRefused = (e: any) => wasNotSent(e) || wasRefused(e)
  || (typeof e === 'object' && e !== null && WALLET_REFUSED.has(e.code) && e.type === 'DAppConnectorAPIError');

/** I460: what a balanceTx that may have sent the transaction threw. Not enough to pay is a "no" as well: nothing was paid. The connector's other codes may come from a submit inside it. */
const payerErr = (e: unknown): unknown => (!walletRefused(e) && !isNodeRejection(e) && causesOf(e).some((x: any) => (x?.type === 'DAppConnectorAPIError' && x.code === 'InsufficientFunds') || /(^|\.)Insufficient(Funds|DustForFee)/.test(`${x?._tag ?? x?.name ?? ''}`)) ? new NotSentError(String((e as Error)?.message ?? e), { cause: e }) : e);

/**
 * The midnight-js 6 SDK as call-guard uses it. Exported for tests (REPORT §3: real ledger transactions through inspect).
 * txBytes / fromBytes (I47): the handle's own serialize(), and LedgerTransaction.fromBytes of midnight-js-types when it
 * can be loaded (else nothing is sent again).
 */
export async function loadSdk(): Promise<Sdk> {
  const c: any = await import('@midnightntwrk/midnight-js-contracts');
  const { Transaction }: any = await import('@midnightntwrk/ledger-v9');
  let LT: any = null;
  try { LT = ((await import('@midnightntwrk/midnight-js-types')) as any).LedgerTransaction ?? null; } catch { LT = null; }
  return {
    era: LEDGER_ERA, // I46: the same constant eraNow() uses before the SDK is loaded; deserialized with { v9: Transaction } below
    createUnprovenCallTx: (p, o) => (o.calls === undefined ? c.createUnprovenCallTx(p, o) : createUnprovenBatchTx({ withContractScopedTransaction: c.withContractScopedTransaction, submitCallTx: c.submitCallTx, Transaction, LedgerTransaction: LT }, p, o)),
    submitTxAsync: c.submitTxAsync,
    inspect(finalized: any) {
      const tx = finalized.deserialize({ v9: Transaction });
      const ttls = [...tx.intents.values()].map((i: any) => i.ttl.getTime());
      return { txIds: [...tx.identifiers()].map(String), ttl: ttls.length ? Math.min(...ttls) : undefined, ...nullifiersOf(tx), fallibleIn: fallibleOnly(tx) };
    },
    ...(LT && typeof LT.fromBytes === 'function' ? {
      txBytes: (finalized: any) => finalized.serialize(),
      fromBytes: (bytes: Uint8Array, era: string) => LT.fromBytes(era, 'Finalized', bytes),
    } : {}),
  };
}

type Providers = any; type CallOptions = any;
/** @internal ./start (I234). alone(): throws while another call of this private state is open, a refused one that can still land among them. still(): throws once the lock is lost (I34). */
export interface StateLock { alone(): Promise<void>; still(): void }

/** What the guards of one page (those with one Liveness) have locked: I254. */
interface OwnLocks { work: Map<string, Set<Promise<unknown>>>; calls: Set<string> }
const PAGES = new WeakMap<object, OwnLocks>(), pageOf = (live: object): OwnLocks => { let p = PAGES.get(live); if (!p) PAGES.set(live, p = { work: new Map(), calls: new Set() }); return p; };

export function createGuardCore(providers: Providers, opts: GuardOptions) {
  const journal = opts.journal;
  const margin = opts.ttlMarginMs ?? 120_000;
  const waitMs = opts.waitMs ?? 120_000;
  const lookupMs = opts.lookupMs ?? 10_000;
  const pollMs = opts.pollMs ?? 1_000;
  const refusedSettleMs = opts.refusedSettleMs ?? REFUSED_SETTLE_MS;
  if (typeof refusedSettleMs !== 'number' || !Number.isFinite(refusedSettleMs) || refusedSettleMs < 0) throw new Error('call-guard: refusedSettleMs must be a number of milliseconds, 0 or more (0: no settling window after a wallet refusal)');
  const stallMs = opts.stallMs ?? 60_000;
  if (typeof stallMs !== 'number' || !Number.isFinite(stallMs) || stallMs < 0) throw new Error('call-guard: stallMs must be a number of milliseconds, 0 or more (0: never told)');
  if (opts.payerTtlMs !== undefined && !(Number.isFinite(opts.payerTtlMs) && opts.payerTtlMs > 0)) throw new Error('call-guard: payerTtlMs must be a number of milliseconds, more than 0');
  const clock = opts.clock ?? REAL_CLOCK;
  // ACCEPTANCE-RC3 #4 (2026-12-22): the option is gone. It removed an entry on the node's 1010 without asking the chain, and
  // 1010 (Custom error: 244) is also the node's answer for a copy of a tx that already landed (devnet 3/3: chain +1, device
  // 0). Refused, not ignored: an app that passes it expects entries to go at once.
  if ((opts as { fastDrop?: unknown }).fastDrop !== undefined) throw new Error("call-guard: the fastDrop option was removed: it deleted a call's journal entry when the node answered 1010, but the node also answers 1010 (Custom error: 244) for a transaction that already landed, so a landed call's private state was lost. Remove it from the options: a refused or failed call is settled from the chain (dropped once chain time passes its TTL + margin)");
  const scope = opts.scope;
  if (scope !== undefined && (typeof scope !== 'string' || !scope)) throw new Error('call-guard: scope must be a non-empty string (e.g. walletProvider.getCoinPublicKey())');
  const holdUntold = opts.holdUntold ?? true;
  if (typeof holdUntold !== 'boolean') throw new Error('call-guard: holdUntold must be true or false');
  /** I206: ids this guard's callers have been told of while the marker is still in the journal: nobody here waits for those. */
  const toldHere = new Set<string>(), later = opts.tellLater === true && holdUntold, owed = new WeakMap<object, { key: string; id: string }[]>();
  const toldOf = (e: { id: string; landed?: string }) => e.landed !== undefined && toldHere.has(e.id);
  /** I322: when that was. Between the look that found it and the moment the app has the answer nobody knows yet, and its marker is not cleared. */
  const log = opts.toldLog ?? toldLog(); for (const id of opts.toldBefore ?? []) { toldHere.add(id); log.told(id); }
  const isOver = (e: { id: string; landed?: string }) => toldOf(e) && log.isTold(e.id);
  const scopeNow = opts.scopeNow;
  if (opts.releaseUnsent !== undefined && typeof opts.releaseUnsent !== 'function') throw new Error('call-guard: releaseUnsent must be a function that takes the transaction walletProvider.balanceTx returned');
  if (scopeNow !== undefined && typeof scopeNow !== 'function') throw new Error('call-guard: scopeNow must be a function returning the current account (as scope)');
  if (scopeNow && scope === undefined) throw new Error('call-guard: scopeNow needs scope (the account this guard works for)');
  if (!opts.chain && !opts.indexerUri) throw new Error('call-guard: give indexerUri (the chain decides when a missing tx can be dropped; a local clock is never used)');
  const chain: ChainReader = opts.chain ? limited(opts.chain, Math.max(lookupMs, CHAIN_MS)) : indexerChain(opts.indexerUri!, lookupMs); // I343
  const registry = opts.coinCheck || null;
  /** coinCheck: a call's coins are its own for as long as it can still land: until it is settled, or the wallet or the node refused it (then the wallet has them back). Once the chain is past its TTL they are free by themselves. */
  const freeCoins = async (id: string) => { await registry?.release(id).catch(() => {}); };
  /** I528, I529: also for its own once more (it came back paid, or its bytes go again). now: a time the chain has surely reached: a clock that was set forward gives no coin free. */
  const claimCoins = async (e: JournalEntry, info: Pick<ReturnType<Sdk['inspect']>, 'zswap' | 'dust'>, ttl: number, now: number): Promise<void> => {
    const conflicts = await registry?.claim({ label: e.id, pid: live.me().pid, at: now, ttl, zswap: info.zswap ?? [], dust: info.dust ?? [] });
    if (conflicts?.length) throw new CoinConflictError(conflicts);
  };
  const onChain = chainTimeOf(opts.chain ?? chain, clock); // I505
  /** I537: for a reader without identity(): the time of the head that it answers with. No answer: 0, a time at which no coin is free yet. Never this device's clock. */
  const seenTime = async (e: JournalEntry): Promise<number> => { const c = registry ? await look(e) : null; return (c?.ok && c.answer.time?.getTime()) || 0; };
  const live = opts.liveness;
  if (!live) throw new Error('call-guard: liveness missing (import createCallGuard from the package entry point)');
  let sdk: Sdk | undefined = opts.sdk;
  /**
   * B8: the ledger era this guard reads (its SDK's), written into new entries and compared when settling (I37).
   * I46: fixed when the guard is created (the lazily loaded SDK reads LEDGER_ERA, checked when it loads), so a reconcile()
   * before the first callTx and one after it judge I37 with the same era.
   */
  const ERA = typeof opts.sdk?.era === 'string' && opts.sdk.era ? opts.sdk.era : LEDGER_ERA;
  const eraNow = () => ERA;
  const emit = (e: GuardEvent) => { try { const r = opts.onEvent?.(e) as unknown; if (r instanceof Promise) r.catch(() => {}); /* I346 */ } catch { /* a UI handler must not break the call */ } };
  const why = (err: unknown) => said((err as Error)?.message ?? err, 120);
  // I18: the liveness lock (in-process / Web Locks) and, if the journal has one, its cross-process lock (FileJournalStore).
  // fn gets held(): false once the journal saw its cross-process lock taken over (callTx then sends nothing), or fn ended.
  // I30: withLock ends as fn ended (its value or its error), whatever the release does. A failing release is a
  // 'warning' event and a line in cleanup (callTx puts that array on its result and on CallNotStoredError).
  const takeLock = <T>(key: string, fn: (held: () => boolean) => Promise<T>, cleanup?: string[]): Promise<T | typeof BUSY> => live.withLock(key, async () => {
    const release = journal.hold ? await journal.hold(key) : null;
    if (journal.hold && !release) return BUSY;
    let out: { ok: true; v: T } | { ok: false; x: unknown }; let over = false; // over: fn ended, so what it left running holds nothing any more (I49)
    try { out = { ok: true, v: await fn(() => !over && !release?.lost?.()) }; } catch (x) { out = { ok: false, x }; }
    over = true;
    if (release) {
      try { await release(); }
      catch (err) {
        const detail = `the cross-process lock of this private state could not be released (${why(err)}); the result above stands`;
        if (!cleanup?.includes(detail)) { cleanup?.push(detail); emit({ kind: 'warning', key, code: 'hold-release-failed', detail }); } // once per call (it takes its locks more than once, I49)
      }
    }
    if (!out.ok) throw out.x;
    return out.v;
  });
  /**
   * I254: what this page itself has locked, by lock name: `work` is what ends by itself (a settle, the mark that a person was told, a decision, the question whether a call runs),
   * `calls` are the calls that run. A press that finds its private state taken waits for the first and never for the second; what another tab or process has is told at once, as ever.
   * One page has several guards (calls, deployments, payments), and a new contract is all of theirs: whoever makes them gives them one Liveness.
   */
  const { work, calls } = pageOf(live);
  const withLock = <T>(key: string, fn: (held: () => boolean) => Promise<T>, cleanup?: string[]): Promise<T | typeof BUSY> => {
    const it = takeLock(key, fn, cleanup), all = work.get(key) ?? new Set<Promise<unknown>>(); work.set(key, all); const mark = it.then(() => {}, () => {}).finally(() => { all.delete(mark); if (!all.size && work.get(key) === all) work.delete(key); }); all.add(mark); return it;
  };
  /** take() once more as long as it is this page's own work that has the lock, until `end`. (Asked before and after: a request that came earlier may end meanwhile.) */
  async function pastOwnWork<T>(lock: string, end: number, take: (got: () => void) => Promise<T | typeof BUSY>): Promise<T | typeof BUSY> {
    for (;;) {
      const before = [...(work.get(lock) ?? [])]; let mine = false; const r = await take(() => { mine = true; });
      if (r !== BUSY || mine || !(before.length || work.has(lock)) || clock.mono() >= end) return r;
      await Promise.race([Promise.all(before.length ? before : work.get(lock)!), clock.sleep(250)]);
    }
  }
  /**
   * ACCEPTANCE-RC3 caution 2 (a reopened session answered 'busy' over and over): this guard's own settles (reconcile(),
   * watch()), by lock key, while they hold it. watch() runs by itself, so an app cannot know it is settling the very entry
   * it asks about: a second pass of this guard takes that settle's result instead of saying 'busy' (ownSettle), and a call
   * or a person's decision waits for it, at most OWN_SETTLE_MS (lockAfterOwn). Only a settle is waited for, never a call
   * (it may be proving), nor another tab or process: those are 'busy' at once, as before.
   */
  const OWN_SETTLE_MS = 10_000;
  type Own = { entry: JournalEntry; done: Promise<Settled | null | typeof BUSY> };
  const settling = new Map<string, Own>();
  async function ownSettle(e: JournalEntry, stopped: () => boolean, fn: (held: () => boolean) => Promise<Settled | null>): Promise<{ v: Settled | null | typeof BUSY; joined: boolean }> {
    const key = lockKeyOf(e.key);
    for (let own = settling.get(key); own; own = settling.get(key)) {
      if (own.entry.key === e.key && own.entry.id === e.id) { const v = await own.done; Object.assign(e, own.entry); return { v: v === null || v === BUSY ? v : { ...v, wait: undefined }, joined: true }; }
      await own.done.catch(() => {});
      if (stopped()) return { v: BUSY, joined: true };
    }
    const mine: Own = { entry: e, done: withLock(key, fn) };
    settling.set(key, mine);
    try { return { v: await mine.done, joined: false }; } finally { settling.delete(key); }
  }
  async function afterOwn(key: string, end: number) {
    for (let own = settling.get(key); own && clock.mono() < end; own = settling.get(key)) await Promise.race([own.done.catch(() => {}), clock.sleep(250)]);
  }
  async function lockAfterOwn<T>(key: string, fn: (held: () => boolean) => Promise<T>, cleanup?: string[], end = clock.mono() + OWN_SETTLE_MS): Promise<T | typeof BUSY> {
    await afterOwn(key, end);
    return withLock(key, fn, cleanup);
  }
  /**
   * I49 (ACCEPTANCE-RC3-R2 N1): a whole callTx (or open()) holds the call lock (callLockOf), and the private state's own
   * lock only while it reads, builds, hands over, settles and writes: never while it waits for the wallet or for a block.
   * So a wallet that never answers blocks no settle of another tab or process, while a second press is still refused at
   * once and nobody else sends this call's bytes again (callRunning). A page or process that died holds neither.
   */
  async function callLock<T>(key: string, fn: (held: () => boolean, end: number) => Promise<T | typeof BUSY>, cleanup?: string[]): Promise<T | typeof BUSY> {
    const end = clock.mono() + OWN_SETTLE_MS, lock = callLockOf(key);
    for (;;) {
      await afterOwn(key, end); if (calls.has(lock)) return BUSY; // a call of this page runs: said at once
      const r = await pastOwnWork(lock, end, (got) => (calls.has(lock) ? Promise.resolve(BUSY) : takeLock(lock, async (held) => { got(); calls.add(lock); try { return await fn(held, end); } finally { calls.delete(lock); } }, cleanup)));
      if (r !== BUSY || calls.has(lock) || !settling.has(key) || clock.mono() >= end) return r; // this guard's own settle asked about it just now (callRunning)
    }
  }
  /** The private state's own lock, for who has its call lock: no call runs then, so what this page does with it ends. */
  const whenFree = <T>(key: string, fn: (held: () => boolean) => Promise<T>, cleanup?: string[], end = clock.mono() + OWN_SETTLE_MS) => pastOwnWork<T>(key, end, (got) => lockAfterOwn(key, (held) => { got(); return fn(held); }, cleanup, end));
  /** Is a callTx or open() of this private state running (here, in another tab or process)? Asked while holding its lock, so none starts meanwhile. */
  const callRunning = async (key: string) => calls.has(callLockOf(key)) || (await withLock(callLockOf(key), async () => true)) === BUSY;
  /** A person's decision (resolve, discard, acknowledge) never goes beside a running call: 'busy', as while one builds. */
  const lockForPerson = <T>(key: string, fn: (held: () => boolean) => Promise<T>, end = clock.mono() + OWN_SETTLE_MS) => pastOwnWork<T>(key, end, (got) => (calls.has(callLockOf(key)) ? (got(), Promise.resolve(BUSY)) : lockAfterOwn<T | typeof BUSY>(key, async (held) => { got(); return (await callRunning(key)) ? BUSY : fn(held); }, undefined, end)));
  /** I49: the lock again after a wait. Another tab or process may be settling this very entry: its turn ends soon. BUSY after RETAKE_MS. */
  const RETAKE_MS = 30_000;
  async function retake<T>(key: string, fn: (held: () => boolean) => Promise<T>, cleanup?: string[], ms = RETAKE_MS): Promise<T | typeof BUSY> {
    for (const end = clock.mono() + ms; ;) {
      const r = await lockAfterOwn(key, fn, cleanup, clock.mono() + Math.min(OWN_SETTLE_MS, ms));
      if (r !== BUSY || clock.mono() >= end) return r;
      await clock.sleep(100);
    }
  }
  /**
   * I54: fn under the decision lock of this private state (goLockOf): held for moments only, so it is waited for. BUSY after
   * GO_MS: a hand-over then sends nothing, a cancel says so.
   */
  const GO_MS = 10_000;
  /** I54: how long cancel() waits for the call it stopped to let its private state go. */
  const LET_GO_MS = 5_000;
  async function deciding<T>(key: string, fn: () => Promise<T>, cleanup?: string[]): Promise<T | typeof BUSY> {
    for (const end = clock.mono() + GO_MS; ;) {
      const r = await withLock(goLockOf(key), fn, cleanup);
      if (r !== BUSY || clock.mono() >= end) return r;
      await clock.sleep(20);
    }
  }
  /**
   * I54: the only way a call goes a step on before its hand-over (its 'built' and 'submitting' writes): under the decision
   * lock, and only while the journal still holds this call and nobody cancelled it. A put() alone would not do: it writes
   * over the mark, and writes an entry that is gone anew. first: what else must hold in that same moment (it may add to the patch).
   * old: what was looked at before this is out of date by now, because the lock was not free: nothing is written, false.
   */
  async function stepOn(e: JournalEntry, patch: Partial<JournalEntry>, cleanup: string[], first?: () => Promise<Partial<JournalEntry>>, old?: () => boolean): Promise<boolean> {
    const r = await deciding(e.key, async () => {
      if (old?.()) return false;
      const s = await journal.get(e.key);
      if (halted.has(e) || (s?.id === e.id && s.cancelled)) throw new CallCancelledError(s ?? e); // (halted, I325: this guard's own word, where the journal took none)
      if (s?.id !== e.id) throw new NotSentError("call-guard: this call's journal entry is gone (or another call's now) although nothing was handed over yet; not sent");
      const more = await first?.(); if (patch.phase === 'submitting') built(e); // (from here on it is no more certain that nothing goes)
      await update(e, { ...patch, ...more }); return true;
    }, cleanup);
    if (r === BUSY) throw new NotSentError(`call-guard: the decision lock of this private state was not free for ${GO_MS / 1000} s; not sent, try again`);
    return r;
  }
  /** I199: how long what the wallet said about its account stands, while the hand-over waits for a lock or a refused call. */
  const LOOK_MS = 1_000;
  /** I54: this guard's calls that have handed nothing over yet, by entry id: cancel() stops them at once. */
  const building = new Map<string, { entry: JournalEntry; stop: () => void }>();
  const built = (e: JournalEntry) => { if (building.get(e.id)?.entry === e) building.delete(e.id); };
  /** I325: the calls among them that cancel() stopped, each by its own entry object: a press that goes on with a record (start/again.ts) has the id of the one before it. */
  const halted = new WeakSet<JournalEntry>();
  /** I54: what cancel() stopped here, so that a second cancel() of it says so and not 'gone'. */
  const stoppedHere = new Set<string>();
  /**
   * I54: a call from its reservation to its hand-over: whatever it waits for goes through or(), which ends when it is
   * cancelled (by this guard at once; by another tab or process once this one sees the mark, asked every pollMs), and says
   * once stallMs passed what it waits for. What the SDK, the prover or the wallet still does after that is not listened to.
   * here, hereAt: the chain it is made on, and when it said so (I330): another one ends it as well, until last(): from then on still() says it.
   */
  function untilHandOver(entry: JournalEntry, here: ChainIdentity, hereAt: number, waited = 0) {
    let fail!: (x: unknown) => void; let over = false, told = false; let stage: CallStage = 'building';
    let done!: () => void; const ended = new Promise<void>((r) => { done = r; });
    const cancelled = new Promise<never>((_, no) => { fail = no; }); cancelled.catch(() => {});
    let first: { err: unknown } | undefined; const stop = () => fail(first ? first.err : new CallCancelledError(entry));
    const began = performance.now() - waited; // I343: since the press
    const spent = () => Math.round(performance.now() - began);
    const tell = () => emit({ kind: 'stalled', entry: entryInfo(entry), stage, ms: spent() });
    const wait = (ms = stallMs) => (stallMs > 0 ? setTimeout(() => { told = true; tell(); }, ms) : undefined); let slow = wait(Math.max(0, stallMs - waited));
    let asking = false;
    const look = setInterval(() => {
      if (asking) return; asking = true;
      journal.get(entry.key).then((s) => { if (s?.id === entry.id && s.cancelled) stop(); }, () => { /* asked again; stepOn() asks for sure */ }).finally(() => { asking = false; });
    }, Math.max(pollMs, 50));
    for (const t of [slow, look]) (t as any)?.unref?.();
    building.set(entry.id, { entry, stop }); cancelled.catch(() => done());
    let last = false; const chainStill = stillThere(() => identify(), here, (e) => { if (last || over) return; halted.add(entry); fail(e); }, clock.mono, hereAt); // (halted: stepOn() lets nothing of it go)
    return {
      or: <T>(p: T | Promise<T>): Promise<T> => Promise.race([Promise.resolve(p), cancelled]),
      at(s: CallStage) { if (s === stage) return; stage = s; if (told && !over) tell(); },
      /** I171: its window went to another request: it may never be answered. */
      passed() { if (over || stage !== 'wallet') return; clearTimeout(slow); stage = 'passed'; told = true; tell(); },
      /** I171: it waits for the window of another request (said at once), or the wallet is asked now (over; its own minute starts here). */
      turn(on: boolean) {
        if (over || on === (stage === 'turn')) return;
        clearTimeout(slow); stage = on ? 'turn' : 'wallet';
        if (on) { told = true; tell(); } else { told = false; emit({ kind: 'stall-over', entry: entryInfo(entry), ms: spent() }); slow = wait(); (slow as any)?.unref?.(); }
      },
      ended, still: chainStill.still,
      /** It has failed already, and the chain is asked whether that is why (I330): a cancel meanwhile ends it at once, and what it failed of is what is said. */
      failing(err: unknown) { first ??= { err }; },
      /** The hand-over begins: from here on only still() ends it for the chain's sake, or it could end while its bytes go. */
      last() { last = true; },
      end() { if (over) return; over = true; chainStill.end(); done(); clearTimeout(slow); clearInterval(look); built(entry); if (told) emit({ kind: 'stall-over', entry: entryInfo(entry), ms: spent() }); },
      get over() { return over; },
    };
  }
  /** The wallet as the SDK gets it for one call: the same object, only that its balancing is seen (I54: 'wallet'). Its methods run on itself. */
  const seenBalancing = (wallet: any, before: { at(s: CallStage): void; turn(on: boolean): void; passed(): void; ended: Promise<void>; still(again?: boolean): Promise<void>; failing(err: unknown): void; readonly over: boolean }, time: Timed, balanced: (tx: unknown) => void, failed: (err: unknown) => void, /** I460 */ goes?: (tx: unknown) => Promise<void>) => (typeof wallet?.balanceTx !== 'function' ? wallet : new Proxy({}, {
    has: (_, k) => k in wallet,
    get: (_, k) => {
      const v = wallet[k];
      if (typeof v !== 'function') return v;
      return k !== 'balanceTx' ? v.bind(wallet) : async (...a: unknown[]) => {
        before.at('wallet'); let r: unknown, went = false;
        // (a late proof, or its turn after a cancel: no window to approve, no coins booked)
        const ask = async () => {
          for (let looked = false; ; looked = true) {
            if (before.over) throw new NotSentError('call-guard: this call was cancelled; the wallet is not asked for it (I54)');
            if (looked) { if (goes) { await goes(a[0]); went = true; } return v.apply(wallet, a); }
            const acct = await scopeHere('right before the wallet is asked', 'wallet'); if (!acct.ok) throw otherAccount(acct, 'the wallet was not asked; not sent'); // I199
          }
        };
        try { r = await time.wallet(a[0], ask, opts.walletTurn && ((go, late) => opts.walletTurn!(go, { waits: (on) => before.turn(on), passed: () => before.passed(), over: Promise.race([before.ended, late]) }))); } // I192
        catch (x) { // I172: as the wallet threw it: midnight-js passes on a copy without its code
          if (went) { failed(x); throw x; } // I460: whoever was asked may have sent it: the chain says how it stands
          let err = x; before.failing(x); if (!walletRefused(err)) try { await before.still(true); } catch (moved) { err = moved; } // I330: it could not go on because its chain is gone
          failed(err); throw err;
        }
        balanced(r); before.at('checking'); return r;
      };
    },
  }));
  /**
   * I120: what the wallet balanced for one call. free(), once the call has ended without a hand-over: each is given to
   * releaseUnsent, unless something could still send it. Never throws, and holds the call's end up for 2 s at most.
   */
  function booked(entry: JournalEntry, sent: { handed: boolean }) {
    const txs: unknown[] = []; let ended = false;
    const free = async () => {
      ended = true;
      if (!opts.releaseUnsent || !txs.length || sent.handed) return;
      let left: JournalEntry | null;
      try { left = await journal.get(entry.key); } catch { return; } // cannot be told: it stays booked until the wallet lets go by itself
      if (left?.id === entry.id) return;
      for (const tx of txs.splice(0)) {
        checkRelease(sent.handed, left, entry.id);
        try { await opts.releaseUnsent(tx); }
        catch (err) { emit({ kind: 'warning', key: entry.key, code: 'release-unsent-failed', detail: `the wallet could not release what it had booked for a call that was not sent (${why(err)})` }); }
      }
    };
    return {
      /** Balanced. After the call has ended (the wallet answered a cancelled call late): given back at once. */
      add(tx: unknown) { if (sent.handed) return; txs.push(tx); if (ended) void free(); },
      free: () => new Promise<void>((r) => { const late = setTimeout(r, 2_000); void free().finally(() => { clearTimeout(late); r(); }); }),
    };
  }
  /** Entries of this guard's own callTx between its hand-over and its result (I49): that call settles them, its passes leave them to it ('busy'). */
  const inFlight = new Set<string>();
  const ps = (addr: string) => providers.privateStateProvider.forContract ? providers.privateStateProvider.forContract(addr) : providers.privateStateProvider;
  const iso = () => new Date().toISOString();

  /**
   * I33 (I592): the one place in the guard where a journal read that failed is no error. undefined: not read, which is not null ("none"). Only for who does the same with "not read" as with
   * the entry still there: a message that names it, a second copy that reconcile() reports, a claim that then is 'unknown'. (Counted by test/keep.unit.ts.)
   */
  const glance = async (key: string): Promise<JournalEntry | null | undefined> => { try { return await journal.get(key); } catch { return undefined; } };

  /** Rewrite the entry. The in-memory entry changes only after the write succeeded, so it never claims more than the journal holds (I19). */
  async function update(e: JournalEntry, patch: Partial<JournalEntry>, /** I582: known not to have landed */ struck: readonly string[] = []) {
    if (e.passedRefused?.length && !struck.length) { // another tab may have taken one off the list since e was read: it does not come back with this write
      const now = await journal.get(e.key); /* I592: not read: nothing is written either, as when the write fails; the list as it was would name a call that never landed */ if (now?.id === e.id) struck = e.passedRefused.filter((x) => !now.passedRefused?.includes(x));
    }
    const next = { ...e, ...patch, updatedAt: iso() }; if (struck.length && next.passedRefused) next.passedRefused = next.passedRefused.filter((x) => !struck.includes(x));
    checkTransition(e, next, struck);
    await journal.put(next);
    Object.assign(e, next);
  }

  /**
   * I28: is the store still this guard's account? Asked right before the private-state store is read or written.
   * { ok: false } carries what settle reports: 'foreign' (another account is current) or 'offline' (scopeNow threw).
   */
  async function scopeHere(where: string, when: ScopeWhen = 'store'): Promise<{ ok: true } | { ok: false; outcome: 'foreign' | 'offline'; detail: string; err?: unknown }> {
    if (!scopeNow) return { ok: true };
    let now: unknown;
    try { now = await scopeNow(when); }
    catch (err) { return { ok: false, err, outcome: 'offline', detail: `cannot tell the wallet's current account ${where} (scopeNow threw: ${why(err)}): nothing read or written, journal entry kept` }; }
    if (sameScope(now, scope)) return { ok: true };
    return { ok: false, outcome: 'foreign', detail: `the wallet's current account (${short(now)}) is not this guard's (${short(scope)}) ${where}: nothing read or written, journal entry kept; it is settled when that account is current again (I28)` };
  }
  /** I28, I199: what stops a call of an account that the wallet does not have now. */
  const otherAccount = (x: { detail: string; err?: unknown }, then: string): NotSentError => (wasNotSent(x.err) ? x.err : new NotSentError(`call-guard: ${x.detail.replace(/: nothing read or written, journal entry kept.*$/, '')}; ${then}`));
  /** I28 after a store write: a throw -> 'offline' (entry kept); another account -> InvariantError('I28') (entry kept). */
  async function scopeAfterWrite(where: string): Promise<{ outcome: 'offline'; detail: string } | null> {
    if (!scopeNow) return null;
    let now: unknown;
    try { now = await scopeNow('store'); }
    catch (err) { return { outcome: 'offline', detail: `${where}, but the wallet's current account cannot be told (scopeNow threw: ${why(err)}): journal entry kept; reconcile() finishes it` }; }
    checkStoreScope(scope, now, where);
    return null;
  }
  /**
   * ACCEPTANCE-RC3 #9: a store that knows its network (vault checkNetwork(), optional) is asked before anything is
   * journaled or proved: a call on a store of another network could land and never be saved here. It throws what the
   * store threw (vault: VaultNetworkError), as the cause of a NotSentError. A store without it is not checked.
   */
  async function storeNetwork(): Promise<void> {
    const store = providers.privateStateProvider as { checkNetwork?: unknown } | undefined;
    if (typeof store?.checkNetwork === 'function') await store.checkNetwork();
  }
  /** I56: the hash both states of a call without private state have. */
  const NO_STATE = stateHash(undefined);
  /**
   * I56: privateStateId as given to callTx / open() / wrap(): left out, '' (the call has no private state); else a real id. An
   * empty one is a mistake, not "none".
   */
  const idOf = (x: { privateStateId?: unknown }, where: string): string => {
    if (x.privateStateId === undefined) return '';
    if (typeof x.privateStateId !== 'string' || !x.privateStateId) throw new NotSentError(`call-guard: ${where}: privateStateId must be a non-empty string (leave it out for a contract without private state)`);
    return x.privateStateId;
  };
  /**
   * The slot of a call: one per private state (I6). I56: without one, two calls have nothing in common but the request, so
   * there is one per request (account, contract, circuit, arguments): different ones run side by side, and the same one
   * finds its own earlier call. The name comes from the journal (tag(), keyed by its password): the arguments can be
   * private. A journal without tag(), or arguments that cannot be told apart: one per circuit.
   */
  async function slotOf(contractAddress: string, privateStateId: string, r: Request, of: string | undefined): Promise<string> {
    if (privateStateId !== '') return keyOf(contractAddress, privateStateId, of);
    if (typeof journal.tag !== 'function') return sha256hex(slotText(of, contractAddress, r, false));
    const t = await journal.tag(slotText(of, contractAddress, r, true));
    if (typeof t !== 'string' || !/^[0-9a-f]{64}$/.test(t)) throw new NotSentError('call-guard: the journal store\'s tag() did not give 64 lower-case hex; not sent');
    return t;
  }
  /**
   * I56: an entry that cannot be read may be this very request's under another name (the journal's password changed: every name
   * did), so a call without private state goes only when all can be read. (With one, its slot is found by its plain name.)
   */
  async function allReadable(): Promise<void> {
    const bad = (await listAll(journal)).unreadable[0];
    if (bad) throw new JournalUnreadableError(bad.key, new Error(`${bad.error}; it may be this very request, so it is not sent`));
  }

  /**
   * I200: this very request, journaled under another slot: a backup brought it here, and slots are named by the journal of the device that
   * made them (tag()). Its arguments are not in the entry, so which slot it has here is only known when it is pressed.
   */
  const brought = async (key: string, contractAddress: string, next: Request): Promise<JournalEntry[]> => (await journal.list()).entries
    .filter((e) => stateless(e) && !otherScope(e, scope) && lockKeyOf(e.key) !== key && e.contractAddress.toLowerCase() === contractAddress.toLowerCase() && (sameRequest(e, next) === true || (next.text === null && e.circuitId === next.circuitId && !isFingerprint(e.req))))
    .sort((a, b) => Number(isSideKey(b.key)) - Number(isSideKey(a.key)));
  /**
   * I200: at a press, under this slot's lock: it moves into its slot here, the refused calls beside it first, and from then on everything is as if
   * this device had made it. One id under two names is what a page leaves that died in between: the next press ends it. A slot that is taken by
   * another call is left as it is: checkBrought() then keeps this press from going beside the one that waits.
   */
  async function bringHere(key: string, contractAddress: string, next: Request, held: () => boolean): Promise<void> {
    for (const e of await brought(key, contractAddress, next)) {
      const r = await lockForPerson(lockKeyOf(e.key), async () => {
        const s = await journal.get(e.key); if (!s || s.id !== e.id) return; // settled meanwhile
        const side = isSideKey(s.key), to = side ? sideKey(key, s.id) : key;
        if (!held()) throw new PendingCallError(s, `${LOST}; nothing written, not sent (I34)`);
        if (!(await journal.create({ ...s, key: to, ...(scope === undefined ? {} : { scope }), ...(side ? { slot: key } : {}), updatedAt: iso() })) && (await journal.get(to))?.id !== s.id) return;
        await journal.remove(s.key, s.id);
      });
      if (r === BUSY) throw new PendingCallError(e, 'this same request came here with a backup, and another tab or process is settling it right now; not sent');
    }
  }
  /** I200: right before the bytes go, as checkUntold(): nothing of this request is left under another name. */
  async function checkBrought(key: string, contractAddress: string, next: Request): Promise<void> {
    const e = (await brought(key, contractAddress, next)).find((x) => holdUntold || !isUntoldMark(x));
    if (e) throw new PendingCallError(e, 'this same request came here with a backup as well, and it is not settled or nobody was told of it yet; not sent, press again');
  }

  /** I27/I29: why an entry is not this guard's, for refusals. */
  const notOurs = (e: JournalEntry) => e.scope === undefined
    ? `this entry was written without a scope, so its account is unknown (I29: ${UNSCOPED_WAY})`
    : `this entry was written for another account (scope ${String(e.scope).slice(0, 12)}…)`;

  /** I250: from when on an absence is final for this entry, and since when it can be on chain. */
  const overOf = (e: JournalEntry) => (validTtl(e.ttl) ? { until: Date.parse(e.ttl) + margin, since: e.since ?? e.createdAt } : undefined);
  /**
   * One look at the chain for this entry. Never throws: no answer is { ok: false }.
   * The network comes from the same indexer request as the lookups (I14): a cached or separately read genesis could
   * belong to another network than the answer.
   */
  async function look(e: JournalEntry): Promise<Extract<Observation, { pre: false }>['chain']> {
    try {
      const answer = await chain.observe(e.txIds!, overOf(e)); onChain.saw(answer?.time);
      if (e.network && !answer.network) return { ok: false, why: 'the chain reader gave no network (genesis hash) with its answer' };
      return { ok: true, answer, network: answer.network };
    } catch (err) { const fault = schemaFault(err); return { ok: false, why: why(err), ...(fault ? { fault } : {}) }; } // I241
  }

  /**
   * Read-only per-call detail (Fable triage fix 4): which segments succeeded and which entry points the tx called, as
   * the indexer reports them. Appended to the detail text only; decide() never sees it (no automatic save or drop).
   */
  function callInfo(found: ChainAnswer['found'] | undefined): string {
    // Never throws (Fable F4 recommendation 2): a custom ChainReader may give any shape. Malformed segments / calls are
    // left out; the decision and the save are already done when this runs, and a throw here would report them 'offline'.
    try {
      if (!found || typeof found !== 'object') return '';
      const f = found as { segments?: unknown; calls?: unknown };
      const segs = Array.isArray(f.segments) ? f.segments.filter((g: any) => g && typeof g === 'object' && (typeof g.id === 'number' || typeof g.id === 'string') && typeof g.success === 'boolean') : [];
      const cls = Array.isArray(f.calls) ? f.calls.filter((c: any) => c && typeof c === 'object' && typeof c.address === 'string' && c.address) : [];
      const few = (all: string[]) => (all.length > 8 ? [...all.slice(0, 8), `${all.length - 8} more`] : all).join(', ');
      const seg = segs.length ? `segments ${few(segs.map((g: any) => `${said(g.id, 8)} ${g.success ? 'ok' : 'failed'}`))}` : '';
      const calls = cls.length ? `calls ${few(cls.map((c: any) => `${short(c.address)}${typeof c.entryPoint === 'string' && c.entryPoint ? `:${said(c.entryPoint, 40)}` : ` (${typeof c.kind === 'string' ? said(c.kind, 40) : 'ContractAction'})`}`))}` : '';
      const parts = [seg, calls].filter(Boolean);
      return parts.length ? ` [indexer: ${parts.join('; ')}]` : '';
    } catch { return ''; }
  }

  /**
   * I31: remove e's entry after its decision was carried out. Never throws: a failed remove does not undo a save or a
   * drop. 'kept' is said only after reading the entry back with the same id (checkCleanupClaim). A store error that
   * carries removed: true (FileJournalStore: unlinked, but the folder sync failed) is 'unknown' at once: the entry is
   * gone from the store now, but not durably, so reading it back could not tell more.
   */
  async function removeEntry(e: JournalEntry): Promise<{ journal: JournalState; note: string }> {
    try { await journal.remove(e.key, e.id); return { journal: 'removed', note: '' }; }
    catch (err) {
      if ((err as { removed?: unknown } | null)?.removed === true) return { journal: 'unknown', note: `; its journal entry was removed, but that could not be made durable (${why(err)}): whether it is gone for good is unknown` };
      let back: JournalEntry | null | undefined; let readErr: unknown;
      try { back = await journal.get(e.key); } catch (x) { readErr = x; }
      const gone = back?.id === e.id ? await afterRestart(e) : null; // I31 (REPORT §2 마): kept only if a restart can read it
      const said: JournalState = back?.id === e.id && gone === null ? 'kept' : 'unknown';
      checkCleanupClaim(said, back, e.id);
      return { journal: said, note: said === 'kept'
        ? `; removing its journal entry failed (${why(err)}): the entry is kept, the next reconcile() removes it`
        : `; removing its journal entry failed (${why(err)}) and ${gone !== null ? gone : readErr !== undefined ? `reading it back failed too (${why(readErr)})` : back ? 'another entry is there now' : 'it reads as gone'}: whether it is gone for good is unknown` };
    }
  }
  /** I31: after a failed journal write of this settle, 'kept' only if the entry reads back with its id (as removeEntry). */
  async function readBack(e: JournalEntry): Promise<{ journal: JournalState; note: string }> {
    let back: JournalEntry | null | undefined; let readErr: unknown;
    try { back = await journal.get(e.key); } catch (x) { readErr = x; }
    const said: JournalState = back?.id === e.id ? 'kept' : 'unknown';
    checkCleanupClaim(said, back, e.id);
    return { journal: said, note: said === 'kept' ? '' : `; ${readErr !== undefined ? `reading its journal entry back failed (${why(readErr)})` : back ? 'the journal holds another entry now' : 'its journal entry reads as gone'}: whether it is still there is unknown (I31)` };
  }
  /**
   * I31 (REPORT §2 마, 2026-12-22): why an entry this process reads could not be read after a restart (JournalStore
   * reopenable(): the salt file gone or replaced, the folder re-created by another process), or null. 'kept' is said only
   * when this is null: was "kept" for an entry that a restart reads as unreadable, so a landed call's state was lost.
   */
  async function afterRestart(e: JournalEntry): Promise<string | null> {
    if (typeof journal.reopenable !== 'function') return null;
    try { const r = await journal.reopenable(e.key, e.id); return r === null || r === undefined ? null : `the journal could not be read after a restart (${String(r).slice(0, 160)})`; }
    catch (err) { return `whether the journal can be read after a restart cannot be told (${why(err)})`; }
  }

  /**
   * I31 (ACCEPTANCE-RC3 #7): a result about to say 'kept' of an entry that was read and left there. Was said without this
   * look, so an entry in an IndexedDB whose salt was cleared (site data cleared, then this call's own write put the entry
   * back, sealed with a key no restart can derive) was 'kept' at every pass and unreadable after a reload.
   */
  async function reopened(e: JournalEntry, r: Settled): Promise<Settled> {
    const gone = r.journal === 'kept' ? await afterRestart(e) : null;
    return gone === null ? r : { ...r, journal: 'unknown', detail: `${r.detail}; ${gone}, so whether reconcile() can settle the call then is unknown (I31)` };
  }

  /** I47: who has journaled bytes sent again: reconcile() / watch() by themselves, a press of another request (or one that cannot be told), a press of this very request. */
  type By = 'after' | 'call' | 'press';
  type Settled = { outcome: Outcome; detail: string; journal: JournalState; found?: ChainAnswer['found']; retryAfterMs?: number; storedHash?: string; chainTime?: string; reason?: SettleReason; fault?: string;
    /** I47: its bytes were just sent again: the caller waits (ms) with the lock released, then settles once more (afterResend with the note). */
    wait?: { ms: number; note: () => string; /** I440: nothing went now, its last send was a moment ago: what is left of the wait counts from the press. */ gap?: true } };
  /** B3: chain time of an answer as ISO (a custom reader may give anything: only a valid Date counts). */
  const isoOf = (t: unknown) => (t instanceof Date && Number.isFinite(t.getTime()) ? t.toISOString() : undefined);
  /** B3: the chain time after which a tx still not shown can no longer land (TTL + margin); undefined without a valid TTL. */
  const settlesAfterOf = (e: { ttl?: string }) => (validTtl(e.ttl) ? new Date(Date.parse(e.ttl) + margin).toISOString() : undefined);
  /** B3: chainTime / settlesAfter for a result, only the ones known. */
  const times = (e: { ttl?: string; phase?: string }, r: { chainTime?: string }) => {
    const after = e.phase === 'submitting' || e.phase === 'submitted' ? settlesAfterOf(e) : undefined;
    return { ...(r.chainTime !== undefined ? { chainTime: r.chainTime } : {}), ...(after !== undefined ? { settlesAfter: after } : {}) };
  };
  // Nothing removed on these paths: the entry, read or written under this lock, is still there (I31 'kept').
  const keep = (r: { outcome: Outcome; detail: string }): Settled => ({ outcome: r.outcome, detail: r.detail, journal: 'kept' });
  /**
   * I34: this process's cross-process lock was taken over (it was frozen past holdStaleMs and another process holds the
   * key now). It writes nothing more and removes nothing; the new holder may be working on the entry, so 'unknown'.
   */
  const LOST = 'the cross-process lock of this private state was taken over by another process';
  const lostHold = (where: string): Settled => ({ outcome: 'busy', detail: `${LOST} ${where}: nothing written, nothing removed (I34); reconcile() later`, journal: 'unknown' });
  /** I34 after a save: the entry is left to the process that holds the key now. 'kept' only if it reads back with this id (I31). */
  async function leftToHolder(e: JournalEntry): Promise<{ journal: JournalState; note: string }> {
    const back = await glance(e.key), its = back?.id === e.id;
    const gone = its ? await afterRestart(e) : null; // I31 (REPORT §2 마)
    const left: JournalState = its && gone === null ? 'kept' : 'unknown'; checkCleanupClaim(left, back, e.id);
    return { journal: left, note: `; ${LOST} after the save, so its journal entry is left to that process (I34)${left === 'kept' ? ': the entry is kept, the next reconcile() removes it' : gone !== null ? `; ${gone}` : ''}` };
  }
  /** I311: SettleResult.storedHash where the stored value is damaged: no hash looks like it. */
  const DAMAGED = 'damaged';
  /**
   * Read the stored private state's hash, only while this guard's account is current (I28: looked at before and after
   * the read). I26: a stored state outside the journalable range can't be compared by hash (undefined inside it hashes as an absent field). It can't
   * be the journaled prev or next (both are in range), so it is marked "out-of-range:<path>" (a place, never a key name: it is shown and logged): decide() gives 'conflict'
   * (nothing written, entry kept, resolve() decides). Never 'already saved', never a save over it.
   * I242: a value that is damaged says nothing against the state this very call was made on: hash is that one's, and a call that landed is saved
   * over it, or nothing would ever end it. shown (I311): what a person decides on instead, so that a decision made on a value that could be read is
   * not carried out on one that cannot, nor the other way round.
   */
  async function readStored(e: JournalEntry, what: string): Promise<{ ok: true; hash: string; shown?: string; outOfRange?: JournalValueError } | { ok: false; outcome: 'foreign' | 'offline'; detail: string }> {
    if (stateless(e)) return { ok: true, hash: NO_STATE }; // I56: there is none, and the store is not asked
    const gate = await scopeHere(`before ${what} reads its private state`); if (!gate.ok) return gate;
    let stored: unknown; try { stored = await ps(e.contractAddress).get(e.privateStateId); } catch (err) { if (!isDamaged(err) || typeof e.prevHash !== 'string') throw err; const g = await scopeHere(`while ${what} read its private state`); return g.ok ? { ok: true, hash: e.prevHash, shown: DAMAGED } : g; }
    const gate2 = await scopeHere(`while ${what} read its private state`); if (!gate2.ok) return gate2;
    try { assertJournalable(stored, 'stored private state'); return { ok: true, hash: stateHash(stored) }; }
    catch (err) { if (!(err instanceof JournalValueError)) throw err; return { ok: true, hash: `out-of-range:${err.path}`, outOfRange: err }; }
  }
  /**
   * FABLE-REVIEW-G recommendation 7 (I20): a pre-submit entry owned by this very run (same pid, host and run id) while this
   * guard holds the key's locks is a leftover of an earlier call of this run that has ended (one call or settle per key
   * at a time in a run, I18): its call is gone, so the next callTx / reconcile drops it instead of waiting maxBuildMs.
   */
  const ownRun = (o: unknown) => { const me = live.me(); const x = o as Partial<JournalEntry['owner']> | null | undefined; return !!x && typeof x === 'object' && x.run === me.run && x.pid === me.pid && x.host === me.host; };
  /**
   * Decide one entry and carry out the decision. ans: a chain answer already in hand (callTx's wait loop).
   * mayResend (I47, T3-RESULT): reconcile() and B1 (callTx / open() settling the slot's earlier entry) send a sent call's
   * journaled bytes again when the chain shows none of its ids before its TTL (resend), then wait for them as callTx does:
   * 'after' (reconcile), 'call' and 'press' (callTx / open(), which hold the call lock; 'press' only when what was pressed is
   * this very request, sameRequest true): the caller waits for them with the lock released (`wait`) and settles once more.
   * callTx's own settles never do (it has just handed them over).
   * told (ACCEPTANCE-RC3 #1, I50): the caller tells the press waiting for it at once that this call landed (callTx's own result,
   * RefusedCallLandedError, the held press of the same request), so its entry goes; otherwise it stays as a marker
   * (markLanded): always for a refused call, with holdUntold for any.
   */
  /**
   * I541: does the chain show one of the refused calls that `e` went past? What the chain cannot be asked about now is not "both landed": it is marked, and says so itself when it is seen.
   * I582: one that is gone from the journal landed, and a person has decided about it: whoever finds that it did not land takes it off this list first (strike()). An entry that cannot be read is not gone: thrown, and e stays as it is.
   */
  async function pastLanded(e: JournalEntry): Promise<boolean> {
    if (!e.passedRefused?.length) return false; const slot = lockKeyOf(e.key);
    let own = await journal.get(e.key); if (own?.id !== e.id) own = await journal.get(e.key === slot ? sideKey(slot, e.id) : slot); if (own?.id !== e.id) return false; // (the journal was emptied under this call: that says nothing about the others)
    for (const id of own.passedRefused ?? []) { // (as it is written there: another tab may have taken one off since e was read)
      let s = await journal.get(sideKey(slot, id)); if (s?.id !== id) s = await journal.get(slot); // (I174: it can be back in its slot)
      if (s?.id !== id) return true;
      if (isLandedMark(s) && !isUntoldMark(s)) return true; const c = await look(s); if (c.ok && landedShown(s, c.answer.found)) return true;
    }
    return false;
  }
  /** I582: this refused call did not land and never will, and its entry goes: no call that went past it lists it any more. Written before the entry goes: a page that dies in between finds it once more. */
  async function strike(e: JournalEntry): Promise<void> {
    if (!e.refused && !e.passedBy && !e.resent) return; // (resent: a press can have taken the refusal back, I170)
    const { entries, unreadable } = await journal.list(); if (e.passedBy && unreadable.some((u) => lockKeyOf(u.key) === lockKeyOf(e.key))) throw new Error('an entry of this private state cannot be read now');
    for (const l of entries) if (l.passedRefused?.includes(e.id) && lockKeyOf(l.key) === lockKeyOf(e.key)) { const s = await journal.get(l.key); if (s?.id === l.id && s.passedRefused?.includes(e.id)) await update(s, { passedRefused: s.passedRefused.filter((x) => x !== e.id) }, [e.id]); }
  }
  async function settle(e: JournalEntry, held: () => boolean, ans?: Look | (() => Promise<Look>), mayResend: false | By = false, told = false): Promise<Settled> {
    let o: Observation;
    let outOfRange: JournalValueError | undefined, unread: string | undefined; // (I311)
    const other = otherScope(e, scope); // I27: another account's entry is neither looked up nor compared with this account's store
    // ACCEPTANCE-RC3 #1 / I50: a call already seen landed and saved is not asked about again: it waits to be told
    told ||= isOver(e); // I206
    if (!other && isLandedMark(e)) {
      const m = told ? await clearMark(e, held) : await landedKept(e);
      if (!m) return lostHold('before removing its journal entry');
      return { outcome: 'stored', reason: e.refused ? 'refused-landed' : 'landed-untold', journal: m.journal, detail: `${e.refused ? `the wallet said it refused this call (${e.refused}), but it landed` : 'this call landed'} (seen ${e.landed})${stateless(e) ? '' : ' and its private state is saved'}${told ? '' : `; ${tell(e)}`}${m.note}` };
    }
    if (isPreSubmit(e)) o = { pre: true, ownerAlive: !ownRun(e.owner) && live.alive(e.owner, e.updatedAt), scope, era: eraNow() };
    else {
      const c = other ? { ok: false as const, why: 'entry of another account' } : !e.txIds?.length || !validTtl(e.ttl) ? { ok: false as const, why: 'no tx ids or no valid TTL' } : typeof ans === 'function' ? await ans() : ans ?? await look(e);
      let storedHash: string | undefined;
      if (c.ok && c.answer.found?.status === 'SucceedEntirely') {
        const st = await readStored(e, 'settling'); if (!st.ok) return keep(st);
        storedHash = st.hash; outOfRange = st.outOfRange; unread = st.shown;
      }
      o = { pre: false, chain: c, storedHash, scope, era: eraNow(), ...(storedHash !== undefined && storedHash === e.nextHash && await pastLanded(e) ? { pastLanded: true } : {}) };
    }
    let d = decide(e, o, margin);
    checkDecision(e, o, d, margin);
    let pre = ''; // I47: what a send again that did not happen says
    let unsure = false; // I31: a journal write of this settle failed, so 'kept' needs a read back
    if (mayResend && d.outcome === 'pending' && d.reason === 'not-on-chain' && !o.pre && o.chain.ok) {
      const again = await resend(e, held, o.chain.answer.time, mayResend);
      if (again && again.left > 0) {
        const k = await readBack(e); // I31
        return { ...afterResend({ outcome: 'pending', detail: d.detail + k.note, journal: k.journal, retryAfterMs: d.retryAfterMs, reason: reasonNow(e, d, o.chain.answer.time) }, again.note()), ...((t) => (t === undefined ? {} : { chainTime: t }))(isoOf(o.chain.answer.time)), ...(again.sent || mayResend !== 'after' ? { wait: { ms: again.left, note: again.note, ...(again.sent ? {} : { gap: true as const }) } } : {}) };
      }
      if (again) { pre = `${again.note()}; `; unsure = !!again.fault; }
    }
    if (outOfRange && d.outcome === 'conflict') d = { ...d, detail: `${d.detail.split(',')[0]}, but the stored private state holds ${outOfRange.kind} at ${outOfRange.path}, which cannot be compared (I26): not overwritten, entry kept; decide with resolve()` };
    // I32: conflict and undecidable go to a person; they carry the hash of the stored state they were decided against, so
    // resolve() applies the decision only to that state. For undecidable it is read here just to be shown (decide() did
    // not use it).
    let shown = o.pre ? undefined : o.storedHash;
    if ((d.outcome === 'conflict' || d.outcome === 'undecidable') && shown === undefined) {
      const st = await readStored(e, 'settling'); if (!st.ok) return keep(st);
      shown = st.hash; unread = st.shown;
    }
    if (unread !== undefined && (d.outcome === 'conflict' || d.outcome === 'undecidable')) { shown = unread; d = { ...d, detail: `${d.detail}. The stored private state is damaged and cannot be read (I311): 'store' puts this call's state in its place, 'drop' leaves it as it is, for a backup to replace` }; }
    if (d.action === 'save') {
      if (!held()) return lostHold('before saving its private state'); // I34
      const gate = await scopeHere('before saving its private state'); if (!gate.ok) return keep(gate);
      await ps(e.contractAddress).set(e.privateStateId, e.nextPrivateState);
      // I28: the account must not have changed while writing (checked before the read-back, so a switch is not reported as I5, and after it)
      const w1 = await scopeAfterWrite('saved its private state'); if (w1) return keep(w1);
      const back = await ps(e.contractAddress).get(e.privateStateId);
      const w2 = await scopeAfterWrite('saved and read back its private state'); if (w2) return keep(w2); // a switch during the read-back is I28, not I5
      invariant(stateHash(back) === e.nextHash, 'I5', 'private state not saved, journal entry kept');
    }
    const found = !o.pre && o.chain.ok ? o.chain.answer.found : undefined;
    // I34: nothing is removed once the lock is lost. Before any write: busy. After a save the outcome stands (the state is
    // saved and read back) and the entry is left to the new holder (its reconcile finds it already saved).
    const lost = d.action !== 'none' && !held();
    if (lost && d.action !== 'save') return lostHold('before removing its journal entry');
    // I31: from here the outcome stands (saved and read back, or proven dropped); the journal remove only sets `journal`.
    // ACCEPTANCE-RC3 #1: a refused call that landed is not removed in silence: unless the caller tells it right now (told),
    // its entry stays as a marker until acknowledge() or the next call on this private state. I50 (holdUntold): so does any other
    // call that landed, until acknowledge() or the next press of the same request
    let unstruck = ''; if (d.outcome === 'dropped' && !lost) try { await strike(e); } catch (err) { if (err instanceof InvariantError) throw err; unstruck = `; that it did not land could not be written down with the calls that went past it (${why(err)}), so its entry stays for the next look`; }
    const after = d.outcome === 'stored' && !!e.refused; // it landed although the wallet said it refused it
    const mark = d.outcome === 'stored' && !told && (after || holdUntold);
    if (d.outcome === 'stored' && told && holdUntold && !lost) await log.keep(e).catch(() => {}); // I322 (a guard that is used directly; ./start clears a marker)
    const rm = unstruck ? await readBack(e).then((k) => ({ ...k, note: unstruck + k.note })) : d.action === 'none' ? (unsure ? await readBack(e) : { journal: 'kept' as const, note: '' }) : lost ? await leftToHolder(e) : mark ? await markLanded(e) : await removeEntry(e);
    if (d.action !== 'none') await freeCoins(e.id);
    // I500: told here, and its entry could not be removed: it is marked as one that landed, so that the next look or press of this page finds what was told, not a call to tell of
    if (d.outcome === 'stored' && told && (holdUntold || after) && !lost && rm.journal === 'kept') await update(e, landedMark(e)).catch((err) => { if (err instanceof InvariantError) throw err; });
    const chainTime = !o.pre && o.chain.ok ? isoOf(o.chain.answer.time) : undefined;
    const reason = after ? 'refused-landed' as const : mark && isUntoldMark(e) ? 'landed-untold' as const : reasonNow(e, d, !o.pre && o.chain.ok ? o.chain.answer.time : undefined); // (not marked: the write failed, the next pass does it)
    const retryAfterMs = (!mayResend || e.carriedTx) && d.reason === 'not-on-chain' && !o.pre && o.chain.ok ? askSoon(e, o.chain.answer.time, d.retryAfterMs) : d.retryAfterMs;
    return { outcome: d.outcome, detail: pre + d.detail + callInfo(found) + rm.note, journal: rm.journal, retryAfterMs, found,
      ...(!o.pre && !o.chain.ok && o.chain.fault ? { fault: o.chain.fault } : {}), ...(d.outcome === 'conflict' || d.outcome === 'undecidable' ? { storedHash: shown } : {}), ...(chainTime !== undefined ? { chainTime } : {}), ...(reason !== undefined ? { reason } : {}) };
  }
  /** I47: a call whose last hand-over the wallet refused after callTx had answered. */
  const refusedLast = (e: JournalEntry) => !!e.noResend || refusedHere(e);
  /** 'hand-over-refused' only while a press of the same request can hand it over again: its bytes are journaled, and so is which request it was (req). */
  /**
   * I152: can a press of the same request hand over the bytes this entry came with? Not without holdUntold: that press would not be
   * stopped once they landed, and would send its own new transaction too. Then it waits for its TTL, as an entry without bytes does.
   */
  const noUse = new Set<string>(); // entry ids whose carried bytes turned out to be unreadable, or not this call's: nobody is told to press for them again
  const known = (e: JournalEntry) => !!e.req || !!opts.pressedById; // is there a press that is known to be this very request?
  const canCarryOn = (e: JournalEntry) => holdUntold && !noUse.has(e.id) && !!e.carriedTx && known(e) && eraOf(e) === ERA && (!sdk || (typeof sdk.fromBytes === 'function' && typeof sdk.txBytes === 'function'));
  const reasonNow = (e: JournalEntry, d: { outcome: Outcome; reason?: SettleReason }, time: Date | undefined): SettleReason | undefined =>
    d.outcome === 'pending' && d.reason === 'not-on-chain' && byNode(e) ? (outside(e) ? 'node-refused' : d.reason) /* (a copy: still open, I405) */
    : d.outcome === 'pending' && d.reason === 'not-on-chain' && refusedLast(e) && typeof e.tx === 'string' && e.tx !== '' && !(e.txTtl && time && time.getTime() >= bytesUntil(e)) /* (I510) */ && eraOf(e) === ERA && known(e) ? 'hand-over-refused'
    : d.outcome === 'pending' && d.reason === 'not-on-chain' && !(e.txTtl && time && bytesUntil(e) <= time.getTime()) /* (I790) */ && canCarryOn(e) ? 'carried-unsent' : d.reason;

  /** I47: the result once the wait after a send again is over: still not on chain -> 'resent', and when to look again. */
  const afterResend = (r: Settled, note: string): Settled => ({ ...r, detail: `${note}; ${r.detail}`, ...(r.outcome === 'pending' && r.reason === 'not-on-chain' ? { reason: 'resent' as const, retryAfterMs: Math.min(r.retryAfterMs ?? waitMs, waitMs) } : {}) });

  /** ACCEPTANCE-RC3 #1 / I50: what a person / an app does about a call that landed and nobody was told. */
  const tell = (e: JournalEntry) => e.refused
    ? 'tell the user it is done: acknowledge(key, { id }) once they know, or the next call on this private state is stopped by it once (RefusedCallLandedError, not sent)'
    : 'tell the user it is done: acknowledge(key, { id }) once they know, or the next press of the same request is not sent, once (I50)';
  /**
   * ACCEPTANCE-RC3 #1 (devnet 3/3, unit 20/20: chain +2 after one "refused" and one more press): a refused call landed, its
   * private state is saved, and nobody was told: the entry becomes a marker (JournalEntry.landed, journaled) instead of
   * going away. A write that fails leaves the entry as it was: the next settle finds it already saved and marks
   * it again, and the next call is stopped by it either way. The same for any call with holdUntold (I50); that marker keeps
   * neither the candidate state (it is saved) nor the transaction.
   */
  const landedMark = (e: JournalEntry): Partial<JournalEntry> => ({ landed: iso(), ...(e.refused ? {} : { refused: '', tx: undefined, txTtl: undefined, carriedTx: undefined, nextPrivateState: undefined }) });
  async function markLanded(e: JournalEntry): Promise<{ journal: JournalState; note: string }> {
    let fault = '';
    try { await update(e, landedMark(e)); }
    catch (err) { if (err instanceof InvariantError) throw err; fault = `; marking it as landed failed (${why(err)}): the next reconcile() does it`; }
    const k = await landedKept(e);
    return { journal: k.journal, note: `; ${e.refused ? 'the wallet had said it refused this call: ' : ''}${tell(e)}${fault}${k.note}` };
  }
  /**
   * The person knows: the marker goes. A page that died in moveAside() left a second copy of this call (one id, in the
   * slot and aside, one lock): it goes too, or the person would be told again. One that cannot be read stays; reconcile() reports it.
   * null: the lock was lost before e went (I34, asked right before each remove).
   */
  async function clearMark(e: JournalEntry, held: () => boolean): Promise<{ journal: JournalState; note: string } | null> {
    const twin = await glance(isSideKey(e.key) ? lockKeyOf(e.key) : sideKey(e.key, e.id));
    // I322: for a press of this very request that is on its way since before its person was told. It cannot be written down: the marker stays, and is told once more
    try { await log.keep(e); } catch (err) { return { journal: 'kept', note: `; that it was told could not be written down (${why(err)}), so it stays` }; }
    if (!held()) return null;
    const copy = twin?.id === e.id ? await removeEntry(twin) : null;
    if (copy && !held()) return null;
    const own = await removeEntry(e);
    return copy && copy.journal !== 'removed' ? { journal: own.journal, note: `${own.note}; the second copy of this call's entry (left when a page died): ${copy.journal}${copy.note}` } : own; // journal is about e's own place (I31)
  }
  /** I31 for a marker: 'kept' only if it reads back with its id and a restart can read it. */
  async function landedKept(e: JournalEntry): Promise<{ journal: JournalState; note: string }> {
    const r = await readBack(e);
    const gone = r.journal === 'kept' ? await afterRestart(e) : null;
    return gone === null ? r : { journal: 'unknown', note: `; ${gone} (I31)` };
  }

  /**
   * I17: a fresh call that callTx left 'pending' (not on chain) need not wait for its TTL + margin: the next reconcile() finds
   * it, or sends its journaled bytes again (I47, resend()). So retryAfterMs is at most SHOWN_BY_MS while that can happen;
   * settlesAfter still says how long it can last. Not for one that cannot be sent again: only the chain time ends it.
   */
  const askSoon = (e: JournalEntry, time: Date, ms: number | undefined) =>
    ms !== undefined && !!(e.tx || e.carriedTx) && !e.refused && !e.noResend && !e.resent && eraOf(e) === ERA && validTtl(e.ttl) && time.getTime() < bytesUntil(e) ? Math.min(ms, SHOWN_BY_MS) : ms;

  /**
   * I440: a wait that is promised has one end, whatever the chain does. An indexer that takes the question and says nothing costs lookupMs each time, so
   * looks one after the other went on past the end of the wait. LAST_MS: what the last look of the wait still gets that begins right at its end; REST_MS: for all
   * together that is asked after the wait (no question has a time of its own there: with twelve refused calls beside it that was 13 s). What did not answer by
   * then is "no answer" (offline, or the last explicit answer stands), never "not on chain".
   */
  const LAST_MS = Math.min(1_000, lookupMs), REST_MS = lookupMs * 3 / 4;
  const untilOf = new WeakMap<object, number>(); // what a press threw -> until when it may still ask (performance.now()): start/once.ts asks the ledger after it
  /** A look of a wait, that gets `ms` (a moment always). lookIn: one after it, in what is left of its press's time; nothing left: not asked. */
  const lookFor = async (e: JournalEntry, ms: number, least = LAST_MS): Promise<Look> => (Math.max(least, ms) > 0 ? await within(Math.max(least, ms), look(e)) : undefined) ?? { ok: false, why: 'no answer from the chain before the wait ended' };
  const lookIn = (e: JournalEntry, past: Past): Promise<Look> => (past.until === undefined ? look(e) : lookFor(e, past.until - performance.now(), 0));
  /** Ask the chain every pollMs until the tx shows up, forMs passes (the SDK waits forever) or halt() says so; the last answer. silent: the last look had none. */
  async function waitFor(e: JournalEntry, forMs = waitMs, halt: () => boolean = () => false): Promise<{ last: Look; silent: boolean }> {
    const end = performance.now() + forMs;
    let last = await lookFor(e, end - performance.now()), silent = !last.ok;
    while (!(last.ok && last.answer.found) && performance.now() + pollMs < end && !halt()) {
      await new Promise((r) => setTimeout(r, pollMs));
      const next = await lookFor(e, end - performance.now()); silent = !next.ok;
      if (next.ok || !last.ok) last = next; // keep the latest explicit answer over a later failure
    }
    return { last, silent };
  }

  type Look = Extract<Observation, { pre: false }>['chain'];
  /** What the wallet's submitTx came to. */
  type Answer = { ok: true; id: unknown } | { ok: false; err: unknown; /** I460, I536: whoever was to pay said no to it, or that there is not enough: there are no bytes that a press could send on. */ payer?: true };
  /** p, or undefined once ms passed (its timer is cleared, so it keeps no process alive). */
  function within<T>(ms: number, p: Promise<T>): Promise<T | undefined> {
    let t: ReturnType<typeof setTimeout>;
    return Promise.race([p, new Promise<undefined>((r) => { t = setTimeout(() => r(undefined), Math.min(2 ** 31 - 1, Math.max(0, ms))); })]).finally(() => clearTimeout(t));
  }
  /**
   * I49 (ACCEPTANCE-RC3-R2 N1): hand a transaction to the wallet's submitTx, which may answer now, after a long time (Lace waits
   * for the finalized block), or never (Lace after its node connection broke, while the transaction landed: guard 5/5 and start
   * path 5/5 hung for good). Nothing awaits it alone and no lock is held for it. The promise returned never rejects.
   */
  function handOver(submit: () => unknown): Promise<Answer> {
    let given: Promise<unknown>;
    try { given = Promise.resolve(submit()); } catch (err) { given = Promise.reject(err); }
    return given.then((id): Answer => ({ ok: true, id }), (err): Answer => ({ ok: false, err }));
  }
  /**
   * I49: callTx after its hand-over, with the private state's lock released: whichever comes first of the chain showing one of
   * the ids (`seen`), the wallet answering with an error, or the end of the wait (waitMs from the hand-over, and again from
   * the wallet's "accepted"). accepted(id): journals that answer; false ends the wait. The wallet is heard before the
   * first look (nothing is visible sooner than pollMs), then the chain is asked every pollMs.
   */
  async function landing(e: JournalEntry, given: Promise<Answer>, accepted: (id: unknown) => Promise<boolean>): Promise<{ seen?: Look; answer?: Answer; /** I440 */ end: number }> {
    let answer: Answer | undefined; let told = false; let last: Look | undefined;
    const heard = given.then((a) => { answer = a; }); const never = new Promise<void>(() => {});
    let end = performance.now() + waitMs;
    for (let first = true; ; first = false) {
      await within(first ? Math.min(pollMs, waitMs) : pollMs, told ? never : heard);
      if (answer && !told) {
        told = true;
        if (!answer.ok || !(await accepted(answer.id))) return { answer, end };
        end = Math.max(end, performance.now() + waitMs);
      }
      const c: Look = await lookFor(e, end - performance.now());
      if (c.ok || !last?.ok || c.fault) last = c; // keep the latest explicit answer over a later failure, except one that no waiting ends (I241)
      if (c.ok && c.answer.found) return { seen: c, answer, end };
      if (performance.now() + pollMs >= end && (told || !answer)) return { seen: last, answer, end };
    }
  }
  /**
   * I49: what the wallet answers when nobody waits for it any more: callTx has already told its caller 'pending', another tab
   * or process may have settled the entry, or it is about a send again (I47). It never sends, never removes and never throws.
   * Under the lock and only onto this same entry, still there (put() would make a settled one again): a refusal is
   * journaled as noResend (nobody was told "refused", so not as `refused`: ACCEPTANCE-RC3-R2 CE1), and a tx id the entry does not have yet is
   * added (I21). (Of whoever pays, I460, as `refused`: no press has bytes to send on, so the next one makes a new transaction after the chain was asked.) Anything else changes nothing: the chain decides. A refusal here is not final (resend()): a wallet that
   * was only locked said the same, and was locked out of its own request until TTL + margin with every press refused.
   * I110: a refusal by the node is final for these bytes (refusedBy): nothing sends them again, and the next press, of the same
   * request too, goes past this one (passOver) and makes a new transaction, after the chain was asked about it (recheckAside).
   */
  const NODE_REFUSED = new Set<string>(); // of those: the node said it (I110), known here before the journal has it
  const HAND_OVER_REFUSED = new Map<string, number>(); // entry id -> which hand-over (0: the call's own, else `resent`): known here at once, also if the write below fails
  /** An answer to an earlier hand-over than the last one says nothing about the last one (another tab may have sent it on). */
  const refusedHere = (e: Pick<JournalEntry, 'id' | 'resent'>) => HAND_OVER_REFUSED.get(e.id) === (e.resent ?? 0);
  /** I110: the last answer was the node's, not the wallet's: a press must not hand the same bytes over again. */
  const byNode = (e: Pick<JournalEntry, 'id' | 'resent' | 'refusedBy'>) => e.refusedBy === 'node' || (refusedHere(e) && NODE_REFUSED.has(e.id));
  /** I405: and that was its first hand-over: a new transaction may take its place. */
  const outside = (e: Pick<JournalEntry, 'id' | 'resent' | 'refusedBy'>) => byNode(e) && neverEntered({ refusedBy: 'node', resent: e.resent });
  /**
   * I174: the wallet may have taken these bytes before it refused them (wasTaken), and they can land until their TTL. Not one that
   * never entered (I405).
   */
  const tookOnce = (e: JournalEntry) => wasTaken(e) && !outside(e);
  const noteNo = (id: string, nth: number, node = false) => {
    if (node) NODE_REFUSED.add(id); else NODE_REFUSED.delete(id);
    noteRefused(id, clock.mono(), nth); HAND_OVER_REFUSED.set(id, Math.max(nth, HAND_OVER_REFUSED.get(id) ?? 0));
    if (HAND_OVER_REFUSED.size > 256) { const old = HAND_OVER_REFUSED.keys().next().value!; HAND_OVER_REFUSED.delete(old); NODE_REFUSED.delete(old); }
  };
  /**
   * I310: this is only written under the private state's lock, and another tab may have that for long (a page that stands still). So it is
   * tried for as long as the bytes can land, and meanwhile the call lock is held where it is free: whoever sends bytes again by itself asks for
   * it (callRunning), so the tab that goes on with an older look at the entry does not send what was refused.
   */
  async function lateAnswer(e: Pick<JournalEntry, 'key' | 'id' | 'txIds' | 'resent' | 'ttl'>, a: Answer): Promise<void> {
    const node = !a.ok && turnedAway(a.err), no = node || (!a.ok && walletRefused(a.err));
    const id = a.ok && typeof a.id === 'string' ? normTxId(a.id) : null;
    const nth = e.resent ?? 0; const heard = onChain.at(); // (the lock may take a while)
    if (no) noteNo(e.id, nth, node);
    if (!no && (id === null || e.txIds?.includes(id))) return;
    try {
      const write = async (held: () => boolean) => {
        const cur = await journal.get(e.key);
        if (!cur || cur.id !== e.id || isPreSubmit(cur) || cur.refused || isLandedMark(cur) || stuckReason(cur) !== null || !held()) return; // (a damaged entry is a person's, I21)
        if (no ? !cur.noResend && (cur.resent ?? 0) === nth : !cur.txIds?.includes(id!)) await update(cur, node ? { noResend: heard, refusedBy: 'node', ...(opts.nodeRefusalTold && !nth ? { refused: heard } : {}) } : no ? (!a.ok && a.payer && !cur.tx ? { refused: heard } : { noResend: heard }) : { txIds: [id!, ...(cur.txIds ?? [])] });
      };
      let r: unknown = await lockAfterOwn(e.key, write); const until = validTtl(e.ttl) ? Date.parse(e.ttl) + margin : 0, more = () => r === BUSY && clock.wall() < until;
      while (more()) {
        let mine = false; await takeLock(callLockOf(e.key), async () => { for (mine = true; more();) r = await retake(e.key, write); });
        if (!mine) r = await retake(e.key, write); // a call runs (this one's own, say): it is that call's while it does
      }
      if (no && await journal.get(e.key).then((x) => x?.id !== e.id || (x.resent ?? 0) <= nth, () => false)) await freeCoins(e.id); // (I542: a "no" to an earlier hand-over says nothing about the last one: its coins are in use)
      if (no) poke(0); // the person was told "checking": from now on it waits for them (a running watch says so)
    } catch (err) { if (err instanceof InvariantError) { emit({ kind: 'warning', key: e.key, code: 'invariant', detail: err.message }); fail(err); } }
  }

  /** The SDK: the one given, or midnight-js loaded once (I46: it must read the era this guard has used since it was created). */
  async function sdkNow(): Promise<Sdk> {
    if (!sdk) {
      const loaded = await (opts.loadSdk ?? loadSdk)();
      invariant((typeof loaded.era === 'string' && loaded.era ? loaded.era : LEDGER_ERA) === ERA, 'I46', `the SDK loaded for ledger era ${String(loaded.era)}, but this guard has read era ${ERA} since it was created; nothing reserved or sent`);
      sdk ??= loaded;
    }
    return sdk;
  }

  /**
   * I47 (T3-RESULT, 2026-12-22): send a sent call's journaled bytes again, exactly as they were, so a call cut off right
   * before (or while) its bytes went out lands without the app writing anything. Only for an entry whose bytes are
   * journaled (JournalEntry.tx), that the wallet did not refuse, of this guard's era, sent again fewer than RESEND_MAX
   * times, while chain time is before its TTL, under the held lock and this guard's account. The bytes are read back and
   * checked (checkResend: same bytes, ids among the entry's, same TTL), the count is journaled BEFORE the send, and the
   * node gets the same transaction id again: the ledger applies one id once, so a copy that already arrived cannot land
   * twice. null: nothing sent and nothing to say; sent false: a note on why not. left: ms to wait for it to land (0: do not).
   * Not again while the last send again may still be on its way (RESEND_GAP_MS since it, in any tab: the entry's updatedAt):
   * the lock is not held during that wait (ACCEPTANCE-RC3 caution 2), so a second pass must not use up RESEND_MAX.
   * Nor while the call itself still runs (I49: it waits with the lock released; by 'call' / 'press': the running call is the caller).
   * The wallet's answer is not waited for (I49: it may never come); note() says what it was once it is known.
   * by (independent review 2026-12-23): a refusal of the last hand-over (HAND_OVER_REFUSED / noResend: a send again, or the call
   * itself, late) is a locked wallet or a person who said no, and the two cannot be told apart. So from then on only a press
   * of THIS request ('press') sends the bytes again, at once and also after RESEND_MAX: that person asks for exactly this, and the
   * same bytes can never do it twice. (Not after a refusal by the node, I110: they would only be refused again.) Never reconcile() / watch() ('after'), and never a press of another request or of one that
   * cannot be compared ('call'): what the person refused would land on the way to something else they wanted. The clearly
   * other request does not wait for it: takeSlot() moves it aside, as a refusal the app was told is (S8).
   * back (I170): a refusal the app was told of, taken back by a press of that same request (takeBack()).
   */
  const RESEND_MAX = 3;
  const RESEND_GAP_MS = Math.max(0, waitMs - pollMs); // waitFor() ends no sooner than this
  const sentAgainAt = new Map<string, number>(); // entry id -> performance.now() of this guard's last send again
  const carriedNo = new Map<string, unknown>(); // I367: entry id -> what beforeCarried threw: the press of that request ends with it
  const AGAIN = new Map<string, Promise<void>>(); // entry id -> its last send again: answered, and the answer journaled
  /**
   * The wait after a send again, the lock released: until the chain shows it, ms passed, or the wallet refused it (nothing is
   * worth waiting for then; the refusal is journaled first, so its short hold on the lock is over when the caller takes it back).
   */
  async function waitAfterResend(e: JournalEntry, ms: number, halt: () => boolean = () => false): Promise<{ last: Look; silent: boolean }> {
    const c = await waitFor(e, ms, () => halt() || refusedHere(e));
    if (refusedHere(e)) await within(RETAKE_MS, AGAIN.get(e.id) ?? Promise.resolve());
    return c;
  }
  async function resend(e: JournalEntry, held: () => boolean, time: Date, by: By, back = false): Promise<{ sent: boolean; note: () => string; left: number; fault?: true; err?: () => unknown; /** Not sent: what stopped it. */ cause?: unknown } | null> {
    const bytes = e.tx || e.carriedTx;
    if (typeof bytes !== 'string' || !bytes || (e.refused && !back) || eraOf(e) !== ERA || !validTtl(e.ttl)) return null;
    if (!(time instanceof Date && time.getTime() < bytesUntil(e)) || !held()) return null;
    const no = refusedLast(e) || back, waits = no || !e.tx; // I152: one that came with a backup waits for a press here too
    if (!e.tx && !canCarryOn(e)) return null;
    const asked = waits && by === 'press' && !byNode(e); // (I110: the node would only refuse them again)
    if (waits && !asked) return null;
    const not = (note: string, x: { left?: number; fault?: true; cause?: unknown } = {}) => ({ sent: false, left: 0, note: () => note, ...x });
    if (e.resent && !asked) {
      const mine = sentAgainAt.get(e.id); const ago = mine !== undefined ? performance.now() - mine : Date.now() - Date.parse(e.updatedAt);
      if (ago >= 0 && ago < RESEND_GAP_MS) return not(`its journaled transaction was sent again ${Math.round(ago / 1000)} s ago (${e.resent} of ${RESEND_MAX})`, { left: RESEND_GAP_MS - ago });
    }
    if ((e.resent ?? 0) >= RESEND_MAX && !asked) return null;
    if (by === 'after' && await callRunning(e.key)) return null;
    // I35 (S8): a refused call beside it that shows landed (or cannot be asked about) stops the send again
    const stop = await asideStops(e.key);
    if (stop !== null) return not(`${stop}, so its journaled transaction was not sent again`);
    let s: Sdk;
    try { s = await sdkNow(); } catch (err) { if (err instanceof InvariantError) throw err; return null; }
    if (typeof s.fromBytes !== 'function' || typeof s.txBytes !== 'function') return null;
    const gate = await scopeHere('before its journaled transaction is sent again', 'hand-over'); if (!gate.ok) return null;
    try { if (!stateless(e)) await storeNetwork(); } // the store cannot save it if it lands: not sent again
    catch (err) { return not(`the private-state store refused (${why(err)}), so its journaled transaction was not sent again`); }
    let f: any; let info: ReturnType<Sdk['inspect']>; let again: string;
    try { f = await s.fromBytes(fromHex(bytes), eraOf(e)); info = s.inspect(f); again = toHex(s.txBytes(f)); }
    catch (err) { if (e.carriedTx) noUse.add(e.id); return not(`its journaled transaction could not be read back (${why(err)}), so it was not sent again`); }
    if (!asked && refusedLast(e)) return null; // (it came while this was being prepared)
    try { checkResend(e, info, again, { press: by === 'press', refusedLast: no, max: RESEND_MAX, back }); }
    catch (err) { if (e.carriedTx) noUse.add(e.id); throw err; }
    if (e.carriedTx && opts.beforeCarried) { try { await opts.beforeCarried(e); } catch (err) { carriedNo.set(e.id, err); throw err; } if (!held()) return null; }
    // I528: the wallet had its coins back when it refused them, and another call may have them by now
    try { await claimCoins(e, info, Date.parse(e.ttl!), time.getTime()); } catch (err) { return not(`${why(err)}, so its journaled transaction was not sent again`, { cause: err }); }
    if (!held()) return null;
    try { await update(e, { resent: (e.resent ?? 0) + 1, noResend: undefined, tx: bytes, carriedTx: undefined, ...(back ? { refused: undefined } : {}) }); sentAgainAt.set(e.id, performance.now()); }
    catch (err) { return not(`the count of sends again could not be journaled (${why(err)}), so it was not sent again`, { fault: true }); }
    const said = `none of its ids was on chain before its TTL, so its journaled transaction was sent again as it was (${asked ? `time ${e.resent}, on a new press ${no ? 'after the wallet had refused it' : 'of the request that came with a backup'}` : `${e.resent} of ${RESEND_MAX}`}, the same tx ids)`;
    let heard = '', err: unknown;
    const me = { key: e.key, id: e.id, txIds: e.txIds, resent: e.resent, ttl: e.ttl };
    const noted = handOver(() => providers.midnightProvider.submitTx(f)).then((a) => { if (!a.ok) { err = a.err; heard = `; the submit reported: ${why(a.err)}`; } return lateAnswer(me, a); });
    AGAIN.set(e.id, noted); void noted.finally(() => { if (AGAIN.get(e.id) === noted) AGAIN.delete(e.id); });
    return { sent: true, left: waitMs, note: () => said + heard, err: () => err };
  }

  /**
   * I35: an error callTx throws before this call was handed to the node's submitTx is marked "not sent". Already marked
   * errors, CallNotStoredError, InvariantError (never marked) and thrown primitives (unknown) pass unchanged; any other
   * error object comes back as a NotSentError with the same message and the original as `cause`.
   */
  function notSent(err: unknown): unknown {
    if (typeof err !== 'object' || err === null || wasNotSent(err) || err instanceof InvariantError || err instanceof CallNotStoredError) return err;
    return new NotSentError(String((err as Error).message ?? err), { cause: err });
  }

  /**
   * I35 (F1, REPORT §1 2026-12-22): the wallet refused to send (walletRefused). Its entry is marked refused (journaled,
   * then read back, I31) and kept, never removed here: { refused } is the WalletRefusedError (wasRefused, the wallet's
   * or the app's own NotSentError as `cause`). Not journaled (the lock was lost, the write failed, it does not read back):
   * { unmarked } says why, and callTx settles it as any sent call (CallNotStoredError).
   */
  async function refusedCall(entry: JournalEntry, held: () => boolean, err: unknown, by?: 'node'): Promise<{ refused: WalletRefusedError } | { unmarked: string }> {
    // I34: the lock was taken over: nothing is written; the new holder settles it as any sent call
    if (!held()) return { unmarked: `${LOST}, so the refusal is not journaled (I34)` };
    let fault: unknown;
    noteRefused(entry.id, clock.mono(), 0);
    try { await update(entry, { refused: onChain.at(), ...(by ? { refusedBy: by } : {}) }); } catch (x) { fault = x; }
    let back: JournalEntry | null | undefined; let readFault: unknown;
    try { back = await journal.get(entry.key); } catch (x) { readFault = x; }
    const there = back !== null && back !== undefined && back.id === entry.id;
    if (fault !== undefined || !there || back!.refused !== entry.refused) {
      return { unmarked: fault !== undefined ? `journaling the refusal failed (${why(fault)})` : readFault !== undefined ? `reading the refusal back failed (${why(readFault)})` : there ? 'the refusal does not read back from the journal' : back ? 'the journal holds another entry' : 'the journal holds no entry for it' };
    }
    const gone = await afterRestart(entry);
    const state: JournalState = gone === null ? 'kept' : 'unknown';
    if (state === 'kept') checkCleanupClaim('kept', back, entry.id);
    return { refused: new WalletRefusedError(err, entry, state, settlesAfterOf(entry), gone !== null ? `. But ${gone} (I31)` : '') };
  }

  /**
   * I31 (F2): callTx settles its own entry from what it last wrote, not from a read, so 'kept' there is a guess until it
   * is read back: the journal folder may be gone, or this call's 'submitted' write may have failed. Before callTx reports
   * 'kept', the entry is read back: the same id is 'kept'; no entry, another entry or a failed read is 'unknown', with
   * why (reconcile() can settle the call only while its entry is there). fault: this call's journal write that failed.
   */
  async function confirmKept(e: JournalEntry, r: Settled, fault: { err: unknown } | undefined): Promise<Settled> {
    if (r.journal !== 'kept') return r;
    let now: JournalEntry | null | undefined; let readFault: unknown;
    try { now = await journal.get(e.key); } catch (x) { readFault = x; }
    const there = now !== null && now !== undefined && now.id === e.id;
    const wrote = fault ? `; this call's journal write after the hand-over failed (${why(fault.err)})` : '';
    // I31 (REPORT §2 마, 2026-12-22): read back, but not something the next reconcile() finishes: an older copy of this
    // entry (restored from a backup: 'reserved' / 'built', read as never sent and dropped), or a journal a restart cannot read
    const notKept = there ? (isPreSubmit(now!) && !isPreSubmit(e) ? `the journal holds an older copy of its entry (phase ${now!.phase}), which reconcile() reads as never sent` : await afterRestart(e)) : null;
    if (there && notKept !== null) return { ...r, journal: 'unknown', detail: `${r.detail}${wrote}; ${notKept}: whether reconcile() can settle the call is unknown (I31)` };
    if (there) { checkCleanupClaim('kept', now, e.id); return wrote ? { ...r, detail: `${r.detail}${wrote}, its '${now!.phase}' entry is kept` } : r; }
    const saw = readFault !== undefined ? `reading its journal entry back failed (${why(readFault)})` : now ? `the journal holds another entry (${String(now.id).slice(0, 8)})` : 'the journal holds no entry for it';
    return { ...r, journal: 'unknown', detail: `${r.detail}${wrote}; ${saw}: whether its entry is still there is unknown, and reconcile() can settle the call only if it is (I31)` };
  }

  /**
   * I14: genesis and block 1 in one read (identity()), or the genesis alone for a reader without it.
   * forCall (REPORT §2 아, 2026-12-22): callTx and open() send nothing when the indexer's head is past block 1 but it
   * gives no block 1 (pruned): the chain instance cannot be told and a call that lands could not be found (was: sent, then
   * offline for good with every way out refused).
   */
  async function identify(forCall = false): Promise<ChainIdentity> {
    if (typeof chain.identity !== 'function') return { network: await chain.genesis() };
    const id = await chain.identity(); onChain.saw(id?.time);
    if (typeof id?.network !== 'string' || !id.network) throw new Error('call-guard: the chain reader gave no network (genesis hash)');
    // I14 (ACCEPTANCE-RC3-R2): no block 1 yet: the entry would name no chain instance, and a network re-created at once could not
    // be told from this one. No contract is deployed on a chain without block 1, so this holds nobody up.
    if (forCall && id.origin === null && !id.pruned) throw new NotSentError('call-guard: this network has no block 1 yet (it was just started, or the indexer is still at block 0), so the chain instance this call is made on cannot be told (I14); nothing journaled, not sent. Try again in a few seconds');
    if (forCall && id.pruned) throw new NotSentError(`call-guard: the indexer's head is at block ${String(id.height ?? '?')} but it gives no block 1: its history is not complete (pruned?), so this chain instance cannot be told and a call that lands might never be found (I14); nothing journaled, not sent. Point indexerUri at an indexer with the whole chain`);
    return id;
  }
  /** I440: identify() of a press that has waited for an earlier call: in what is left of its time. No answer: that call is what it tells of (stillOpen()). */
  async function identifyIn(past: Past, next: Request | null): Promise<ChainIdentity> {
    if (past.until === undefined) return identify(true);
    try {
      const x = await within(past.until - performance.now(), identify(true));
      if (x === undefined) throw new Error('call-guard: the network gave no answer before the time of this press was over', { cause: new TypeError('fetch failed') });
      return x;
    } catch (err) { throw await stillOpen(past, next) ?? err; }
  }
  /** I440: until when such a press waits for this page's own work on the lock (clock.mono()). */
  const endIn = (past: Past) => clock.mono() + Math.max(0, Math.min(OWN_SETTLE_MS, past.until! - performance.now()));
  /** I14: the origin a new entry records: block 1's hash when the reader gave a well-formed one. */
  const originField = (id: ChainIdentity) => (id.origin && typeof id.origin.hash === 'string' && id.origin.hash ? { origin: id.origin.hash } : {});

  /** A placeholder for PendingCallError when the slot's entry could not be read (I33: only used to name it). */
  const UNKNOWN_CALL = { id: '--------', circuitId: '?', phase: 'reserved' } as JournalEntry;
  /** B1: the result record of one settled entry, as reconcile() returns it and the 'settled' event carries it. */
  const resultOf = (e: JournalEntry, r: Settled, ms: number): SettleResult => {
    const x: SettleResult = { key: e.key, entry: entryInfo(e), outcome: r.outcome, detail: r.detail, ms, retryAfterMs: r.retryAfterMs, journal: r.journal, ...shownHash(r), ...times(e, r), ...reasonOf(r) };
    if (r.outcome === 'stored') returned.set(x, e.result); // I55
    return x;
  };
  /**
   * I55: what the circuit of a stored call returned, by its result record and not on it: whatever prints, copies or posts a
   * record (an error's `settled`, a log, a report) cannot carry it. alike(): a copy of a record says the same.
   */
  const returned = new WeakMap<object, RecordedResult | undefined>();
  const alike = (copy: SettleResult, of: SettleResult): SettleResult => { if (returned.has(of)) returned.set(copy, returned.get(of)); return copy; };
  function circuitResult(x: SettleResult): CircuitResult {
    if (typeof x !== 'object' || x === null || x.outcome !== 'stored') return { known: false, why: 'not-stored', detail: 'only a call whose private state is stored (outcome \'stored\') has a return value to give' };
    return givenResult(returned.get(x));
  }
  const settledEvent = (x: SettleResult): GuardEvent =>
    ({ kind: 'settled', entry: x.entry ?? { key: x.key }, outcome: x.outcome, detail: x.detail, ms: x.ms, journal: x.journal, ...(x.storedHash !== undefined ? { storedHash: x.storedHash } : {}), ...reasonOf(x) });

  /**
   * I27 upgrade: an unscoped entry (written before scope was passed) for the same pair still holds this private state's
   * open call. A scoped guard never settles it (I29, its account is unknown, so B1's settling of the slot does not apply
   * to it); until a guard without scope on the account that made it settles it, no scoped call starts beside it.
   */
  async function legacyBlocks(contractAddress: string, privateStateId: string, next: Request | null, request: Request) {
    if (scope !== undefined) {
      // Not caught (Fable F4 must-fix 1): an unreadable legacy entry or a failed read blocks this call, as on the own slot
      // below; discard(legacy key) or a working read lets it go on. Reading it as "none" would open a second call.
      const legacy = await journal.get(await slotOf(contractAddress, privateStateId, request, undefined)); // throws: blocked until fixed or discarded
      // I50: another request's marker holds nobody up, and without holdUntold none does; the same request is stopped until it is acknowledged there
      if (legacy && legacy.scope === undefined && isUntoldMark(legacy)) {
        if (!holdUntold || next === null || sameRequest(legacy, next) === false) return;
        throw new PendingCallError(legacy, `the same request, journaled without a scope, landed (seen ${legacy.landed}) and nobody was told: tell the user, then clear it on the account that made it with acknowledge(key, { id }) of a guard WITHOUT scope`);
      }
      if (legacy && legacy.scope === undefined && isLandedMark(legacy)) throw new PendingCallError(legacy, `an earlier call on this private state, journaled without a scope, landed although the wallet said it refused it (seen ${legacy.landed}): tell the user, then clear it on the account that made it with acknowledge(key, { id }) of a guard WITHOUT scope, and pass scope again`);
      if (legacy && legacy.scope === undefined) throw new PendingCallError(legacy, `an earlier call on this private state, journaled without a scope, is not settled yet; ${UNSCOPED_WAY}`);
    }
  }

  /**
   * I35 (REPORT §1, 2026-12-22): the calls the wallet refused that an earlier call moved aside out of this slot
   * (sideKey(slot, id), JournalEntry.slot), settled under the slot's lock before a new call on this private state goes.
   * Gone (past TTL + margin) or still not landed (refused-until-ttl, fail-entirely-until-ttl): the new call goes on, and
   * they are asked again right before its bytes go (recheckAside). Landed: RefusedCallLandedError (not sent; settling it
   * stored its private state when it could). Anything else (no chain answer, a person's decision, unreadable):
   * PendingCallError (not sent). Returns the keys of the ones left.
   * I50 (holdUntold): so are the markers of requests that landed and nobody was told, in the slot or aside. Those of this same
   * request (next) go now, and this call is not sent (heldBack): it is told here, once. Others stay where they are.
   * I174: one that was this very request (or cannot be told from it) and that the wallet had taken before it refused it is not gone past:
   * it is left in past.twins for takeSlot(), which sends it on or holds this call.
   */
  async function checkAside(key: string, held: () => boolean, call: JournalEntry, next: Request, past: Past, mine?: string): Promise<string[]> {
    past.twins = [];
    let listed: Awaited<ReturnType<JournalStore['list']>>;
    try { listed = await journal.list(); }
    catch (err) { throw new PendingCallError(call, `the journal could not list its entries (${why(err)}), so a call on this private state that the wallet refused earlier cannot be checked; not sent`); }
    const bad = listed.unreadable.find((u) => isSideKey(u.key) && lockKeyOf(u.key) === key);
    if (bad?.retry) throw new PendingCallError(call, `an entry moved aside out of this private state's slot cannot be read now (${bad.error}), so it cannot be checked; not sent`); // I334
    if (bad) throw new PendingCallError(UNKNOWN_CALL, `an entry moved aside out of this private state's slot (a call the wallet refused) cannot be read (${String(bad.error).slice(0, 120)}); discard('${bad.key}') it once you are sure it did not land; not sent`);
    const keys: string[] = []; const repeats: JournalEntry[] = []; const slotId = listed.entries.find((l) => l.key === key)?.id;
    for (const l of listed.entries) {
      if (lockKeyOf(l.key) !== key || !(isSideKey(l.key) || isUntoldMark(l) || toldOf(l))) continue;
      if (!held()) throw new PendingCallError(call, `${LOST}; nothing settled, not sent (I34)`);
      const s = await journal.get(l.key); // again under this slot's lock (I18); throws: blocked until fixed or discarded
      if (s?.id === l.id && toldOf(s) && (sameRequest(s, next) === false || !holdUntold || log.knew(s.id, past.pressed!))) { await clearMark(s, held); continue; } // I206 (I322: this press began when nobody knew: it is held below, as any other)
      if (!s || s.id !== l.id || s.id === mine) continue; // (mine, I170: another tab saw it land; it is this very press, and takeSlot() ends it)
      if (isUntoldMark(s)) { if (holdUntold && sameRequest(s, next) !== false) repeats.push(s); continue; }
      // Two copies of one call (a page died in moveAside() or bringBack()): the one in the slot speaks for it. Its bytes may have gone
      // again from there since, so the older one says too little (when it was refused last, that the wallet had taken it: I174)
      if (isSideKey(s.key) && !isLandedMark(s) && slotId === s.id) { await journal.remove(s.key, s.id); continue; }
      const t = performance.now();
      const r = heard(past, s, await reopened(s, await settleOrKeep(s, () => settle(s, held, () => lookIn(s, past), false, !past.told)))); // told: it stops this call right below
      const x = beside(resultOf(s, r, performance.now() - t), s, next);
      emit(settledEvent(x));
      if (r.outcome === 'dropped') continue; // it can no longer land (its entry is gone, or the next pass removes it)
      if (r.outcome === 'stored') throw new RefusedCallLandedError(s, x);
      // I37: one written for another ledger era stays in the way (this era's code may not see it land)
      if (r.outcome === 'pending' && eraOf(s) === ERA && (r.reason === 'refused-until-ttl' || r.reason === 'fail-entirely-until-ttl')) {
        if (x.sameRequest === false || (!tookOnce(s) && !(await canTakeBack(s, x, past)))) keys.push(s.key); // (I402: this very request, and its bytes can go: they do, not a new transaction)
        else if (x.sameRequest === true) past.twins.unshift({ s, x }); else past.twins.push({ s, x }); // (one that can be sent on comes first)
        continue;
      }
      throw new PendingCallError(s, `an earlier call on this private state that the wallet refused is not settled (${r.outcome}: ${r.detail.slice(0, 160)}); ${wayOut(x)}`, x);
    }
    // I50, I260: one press tells of one landing, so one marker goes per press: the newest that is surely this request, else the newest. The others
    // stay for the next press. (Two may both be this very request: it landed twice, the second time carried here from another device. Or, where the
    // arguments of one side are not known, two requests.) What was cleared unnamed would be done again untold. The two copies of one call go as one (clearMark).
    const newest = repeats.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)), s = newest.find((x) => sameRequest(x, next) === true) ?? newest[0];
    if (s && held()) {
      const t = performance.now();
      const x = beside(resultOf(s, heard(past, s, await reopened(s, await settleOrKeep(s, () => settle(s, held, () => lookIn(s, past), false, !past.told)))), performance.now() - t), s, next);
      emit(settledEvent(x));
      if (x.outcome === 'stored') throw heldBack(s, x, new Set(newest.filter((o) => o.id !== s.id && sameRequest(o, next) === true).map((o) => o.id)).size); // (whatever happens from here on, the lock lost too, this call says so)
      throw new PendingCallError(s, `the same request landed before, and its marker could not be cleared (${x.outcome}: ${x.detail.slice(0, 160)}); not sent`, x);
    }
    if (s) throw new PendingCallError(call, `${LOST}; nothing settled, not sent (I34)`);
    if (holdUntold) { // I322: it was told while this press was on its way, and its marker is gone
      const since = await log.since(past.pressed!, (x) => lockKeyOf(x.key) === key && x.id !== mine && sameRequest(x, next) !== false), e = since.find((x) => sameRequest(x, next) === true) ?? since[0];
      if (e) {
        const x = beside(resultOf(e, { outcome: 'stored', reason: e.refused ? 'refused-landed' : 'landed-untold', journal: 'removed', detail: `${e.refused ? `the wallet said it refused this call (${e.refused}), but it landed` : 'this call landed'}${e.landed ? ` (seen ${e.landed})` : ''} and was told after this press had begun${e.unsaved ? '; the person kept the private state of this device, without what it made' : ''}` }, 0), e, next);
        emit(settledEvent(x)); throw e.refused ? new RefusedCallLandedError(e, x) : heldBack(e, x); // (I887: a refused one is told as one, whoever cleared its marker)
      }
    }
    return keys;
  }
  /** An earlier call's result as a callTx / open() hands it out: with whether it was this same request (I50). */
  const beside = (x: SettleResult, e: JournalEntry, next: Request | null): SettleResult => {
    const same = next === null ? undefined : sameRequest(e, next);
    return same === undefined ? x : alike({ ...x, sameRequest: same, ...(otherInput(e, next!) ? { firstInput: true as const } : {}) }, x);
  };
  /** I50: the press that is held, once: the request landed before, and this error is where the person hears it. */
  const heldBack = (e: JournalEntry & { unsaved?: true }, x: SettleResult, more = 0) => new PendingCallError(e, `${x.sameRequest ? 'the same request' : 'an earlier request of this circuit (its arguments are not known)'} landed before${stateless(e) || e.unsaved ? '' : ' and its private state is saved'}, and nobody was told until now; this call was not sent, so it is not done twice (I50). ${more ? `${more} more of this same request landed too: the next press says so (I260)` : 'Call again to do it once more'}`, alike({ ...x, reason: 'landed-untold', ...(more ? { more } : {}) }, x));
  /**
   * I35 (REPORT §1): right before a new call's bytes go, the refused calls moved aside are asked once more. One the chain
   * now shows landed stops the new call (not sent: RefusedCallLandedError, settled first); no chain answer stops it too
   * (not sent: try again). Under the slot's lock, so no other call (or tab) moves or sends anything meanwhile.
   * ACCEPTANCE-RC3 #2: "not on chain" is no answer while the refused one may still be on its way there, so it is asked
   * every pollMs until refusedSettleMs has passed since the refusal (waitedSince). The time is read BEFORE the chain is
   * asked: the look that lets the new call go was made after the window ended. began: when this call started (monotonic).
   */
  async function recheckAside(keys: readonly string[], held: () => boolean, call: JournalEntry, began: number, next: Request, past: Past, /** I460: false: the press may be over, so nobody hears of it here: it stays to be told. */ tells = true): Promise<string[]> {
    for (;;) {
      const at = clock.mono(), wall = clock.wall(); // (I505: not onChain.now(): a refusal written by a page that had seen no head would then read as one from long ago)
      const open: string[] = [];
      let left = 0; let noAnswer: string | undefined, fault: string | undefined;
      const all = (await Promise.all(keys.map((k) => journal.get(k)))).map((s, i) => ({ s, k: keys[i], c: s && look(s) })); // (asked at once: one after the other, an indexer that says nothing cost lookupMs for each)
      for (const x of all) x.c?.catch(() => {});
      for (const { s, k, c: asked } of all) {
        if (!s) continue;
        open.push(k);
        const c = await asked!;
        left = Math.max(left, settleLeft(s, began, at, wall, c.ok ? c.answer.time?.getTime() : undefined, refusedSettleMs)); // I373
        if (!c.ok) { noAnswer = c.why; fault = c.fault; continue; }
        if (!landedShown(s, c.answer.found)) continue;
        const t = performance.now();
        const now = await reopened(s, await settleOrKeep(s, () => settle(s, held, c, false, tells && !past.told))), r = tells ? heard(past, s, now) : now; // told: it stops this call right below
        const x = beside(resultOf(s, r, performance.now() - t), s, next);
        emit(settledEvent(x)); if (!tells) poke(0);
        throw new RefusedCallLandedError(s, x);
      }
      if (left <= 0) {
        if (noAnswer !== undefined) throw new NotSentError(`call-guard: cannot ask the chain about the earlier call on this private state that the wallet refused, right before this call's bytes go (${noAnswer}); not submitted, try again`, fault ? { cause: Object.assign(new Error(noAnswer), { name: fault }) } : undefined);
        return open;
      }
      await clock.sleep(Math.min(pollMs, left));
      if (!held()) throw new PendingCallError(call, `${LOST} while this call waited to see whether the earlier call the wallet refused gets onto the chain; not submitted (I34)`);
    }
  }
  /**
   * I35 (S8): the call `call` goes (its bytes are handed over next) while the refused calls moved aside under `keys` are
   * still open. Each is marked passedBy (journaled before the bytes go, so it is durable whatever happens next): if one of
   * them was relayed and lands, both may have landed, and it is never saved or "already saved" by itself (decide:
   * conflict 'double-landing'). Returns their ids, which the call journals as passedRefused. A write that fails throws
   * NotSentError (nothing sent).
   */
  async function markPassed(keys: readonly string[], call: JournalEntry, held: () => boolean): Promise<string[]> {
    const ids: string[] = [];
    for (const k of keys) {
      if (!held()) throw new PendingCallError(call, `${LOST}; not sent (I34)`);
      let s: JournalEntry | null;
      try {
        s = await journal.get(k);
        if (!s || !s.refused) continue;
        if (s.passedBy !== call.id) await update(s, { passedBy: call.id });
      } catch (err) {
        if (err instanceof InvariantError) throw err;
        throw new NotSentError(`call-guard: the earlier call on this private state that the wallet refused could not be marked as passed by this call (${why(err)}); not submitted, try again`, { cause: err });
      }
      // I110: not one the node refused. It is marked (it is never saved by itself, and its landing is shown), so a stored state that
      // is this call's candidate is this call's own save: a page that died right after saving needs no person
      if (!neverEntered(s)) ids.push(s.id); // (I405: one whose copy the node refused can still land)
    }
    return ids;
  }
  /**
   * I35 / I47 (S8): before a slot's call is sent again, the refused calls moved aside out of that slot are asked as
   * before a new call's bytes go: one that shows landed (it was relayed), cannot be read, or that the chain gives no
   * answer about stops the send again (a reason), so a refused call that landed is never followed by an automatic
   * second landing. null: none is open, or none shows landed.
   */
  async function asideStops(slot: string): Promise<string | null> {
    let listed: Awaited<ReturnType<JournalStore['list']>>;
    try { listed = await journal.list(); } catch (err) { return `the journal could not list its entries (${why(err)}), so the calls the wallet refused on this private state cannot be checked`; }
    if (listed.unreadable.some((u) => isSideKey(u.key) && lockKeyOf(u.key) === slot)) return 'a call the wallet refused on this private state, moved aside, cannot be read';
    for (const l of listed.entries) {
      if (!isSideKey(l.key) || lockKeyOf(l.key) !== slot) continue;
      if (isUntoldMark(l)) continue; // I50: another request, done; it says nothing about this one
      if (isLandedMark(l)) return 'a call the wallet refused on this private state landed (it was relayed), and that is not acknowledged yet';
      const c = await look(l);
      if (!c.ok) return `the chain could not be asked about a call the wallet refused on this private state (${c.why})`;
      if (landedShown(l, c.answer.found)) return 'a call the wallet refused on this private state shows landed (it was relayed)';
    }
    return null;
  }
  /**
   * I47 (independent review 2026-12-23): the wallet refused the last hand-over of `other` after its callTx had answered (locked, or
   * the person said no), and now a clearly different request is pressed. Sending `other` on would land what was refused; keeping
   * the slot would hold the new one up until TTL + margin. So `other` becomes a refused call like one the app was told of (S8):
   * one durable write, then everything of S8 holds for it (moveAside, the settling window counted from the refusal, passedBy,
   * 'double-landing'), also if the page dies in between. Never for the same request: that press sends the same bytes on, and a
   * new transaction for it could do it twice; nor for one that cannot be compared, for the same reason.
   */
  async function passOver(other: JournalEntry, held: () => boolean): Promise<void> {
    if (!held()) throw new PendingCallError(other, `${LOST}; nothing written, not sent (I34)`);
    const at = other.noResend ?? onChain.at(); // (known only here when that write had failed)
    await update(other, { refused: at, noResend: at, ...(byNode(other) ? { refusedBy: 'node' as const } : {}) });
  }
  /**
   * I35: a refused call still not on chain (I50: or the marker of another request that landed) steps out of the slot so a new call can take it: the same entry under
   * sideKey(slot, id) with slot set is created first, then the slot's copy is removed by id. A crash between the two
   * leaves two copies of one call (one id, one lock): the next callTx removes the one aside (checkAside: the slot's may be newer by
   * then) and moves it again, and reconcile() settles either the same way (the second finds it already saved, or dropped).
   */
  async function moveAside(other: JournalEntry, held: () => boolean): Promise<string> {
    const side: JournalEntry = { ...other, key: sideKey(other.key, other.id), slot: other.key, updatedAt: iso() };
    invariant((!!other.refused || isUntoldMark(other)) && !isPreSubmit(other) && other.slot === undefined && lockKeyOf(side.key) === other.key, 'I35', 'an entry moved aside that the wallet did not refuse and that is not settled, or not out of its own slot');
    if (!held()) throw new PendingCallError(other, `${LOST}; nothing moved, not sent (I34)`);
    if (!(await journal.create(side))) {
      const there = await journal.get(side.key);
      if (there?.id !== other.id) throw new PendingCallError(other, 'the place an earlier call is moved aside to holds another entry; not sent');
    }
    await journal.remove(other.key, other.id);
    return side.key;
  }
  /**
   * I174: the way back. The wallet had taken this call before it refused to send its bytes once more, another request went past it, and
   * now this very request is pressed again. A new transaction could land beside the first one, so its own bytes go once more (takeBack()),
   * from the slot, as any send again. true: they went. false: the slot holds another call, which is settled first. Throws (held back,
   * nothing sent) where they cannot go: the stored state is another one by now, no bytes, its TTL over, arguments not known to be the same.
   * passedBy goes: the call that went past it holds the slot no more, so it landed and its state is the one stored now, or it can no longer
   * land, or it is itself a refused call aside (aside). Those are marked first, as passed by this one (markPassed), so a double landing
   * is never "already saved", whichever of the two is seen first (S8). A page that dies in between leaves two copies of one call, as in
   * moveAside(); the slot's is the newer one.
   */
  async function bringBack(twins: NonNullable<Past['twins']>, held: () => boolean, past: Past, aside: readonly string[]): Promise<boolean> {
    const [{ s, x }, ...more] = twins, key = lockKeyOf(s.key), there = await journal.get(key); // throws: blocked until fixed or discarded
    if (there && there.id !== s.id) return false;
    if (!held()) throw new PendingCallError(s, `${LOST}; nothing written, not sent (I34)`);
    if (there) { await journal.remove(s.key, s.id); past.twins = more; return false; }
    if (!(await canTakeBack(s, x, past))) throw cannotGoOn(s, x);
    invariant(!!s.refused && !isLandedMark(s) && s.slot === key, 'I174', 'an entry goes back into its slot that is not a refused call beside it');
    const ids = await markPassed([...aside, ...more.map((m) => m.s.key)], s, held);
    const { slot: _slot, passedBy: _passedBy, ...rest } = s;
    const back: JournalEntry = { ...rest, key, updatedAt: iso(), ...(ids.length ? { passedRefused: [...new Set([...(s.passedRefused ?? []), ...ids])] } : {}) };
    if (!held()) throw new PendingCallError(s, `${LOST}; nothing written, not sent (I34)`);
    if (!(await journal.create(back))) return false;
    await journal.remove(s.key, s.id);
    past.twins = more;
    const here = { ...x, key, entry: entryInfo(back) }; // (it is no longer where x says)
    if (!(await takeBack(back, here, held, past))) throw cannotGoOn(back, here);
    return true;
  }
  /** I174: this press is held: its first transaction can still land, and cannot be sent on now. */
  const canStillLand = (e: JournalEntry, x: SettleResult) => new PendingCallError(e, `${x.sameRequest ? 'the wallet had taken this same request' : 'the wallet had taken an earlier request of this circuit (its arguments are not known)'} before it refused to hand it over once more (${e.refused}), so it can still land until ${x.settlesAfter ?? 'its TTL and the margin after it have passed'}; a new transaction beside it could do it twice (I174), so this call was not sent. ${wayOut(x)}`, x);
  /** I535: this press is held: its own transaction, which the wallet said it refused, can still land and is the one to go on with, and that cannot be done now. No new one beside it. */
  const heldRefused = (e: JournalEntry, x: SettleResult, r: { note: () => string; cause?: unknown } | null) => Object.assign(new PendingCallError(e, `the wallet said it refused this same request (${e.refused}), but its transaction can still land until ${x.settlesAfter ?? 'its TTL and the margin after it have passed'}, and it could not be handed over again now${r ? `: ${r.note()}` : ''}. A new transaction beside it could do it twice (I535), so this call was not sent. Press again later: the same transaction goes on as soon as it can, and a new one is made once that one can no longer land`, x), r?.cause === undefined ? {} : { cause: r.cause });
  const cannotGoOn = (e: JournalEntry, x: SettleResult) => (tookOnce(e) ? canStillLand(e, x) : heldRefused(e, x, null)); // (which of the two sentences is so)
  /** This call's entry where a call of another tab moved it out of its slot, or null (e's own place is the slot). */
  async function movedAside(e: JournalEntry): Promise<JournalEntry | null> {
    if (isSideKey(e.key)) return null;
    const s = await journal.get(sideKey(e.key, e.id));
    return s?.id === e.id ? s : null;
  }

  /**
   * Take the journal slot of entry.key for a new call (I6: one open call per private state, across processes), under
   * the lock withLock holds for this key.
   * B1 (callTx settles its own leftover): an earlier call's entry found in the slot is settled ONCE, exactly as
   * reconcile() settles it: settle() under this same lock (I18), the same decision table and runtime checks (I1, I2,
   * I5, I7, I8, I14, I27-I34), the same 'settled' event. If that settles it away (stored / dropped, and its entry not
   * 'kept'), the slot is taken; otherwise PendingCallError carrying that result. Nothing of the new call is journaled,
   * built or sent before the slot is taken.
   * accept(other): an entry that already is this call (B7 open() of a carried entry); the slot is left as it is.
   * I35 (REPORT §1): a call the wallet refused that the chain still does not show is moved aside (moveAside, its key
   * pushed to aside) and the slot is taken; one that landed stops the new call (RefusedCallLandedError, not sent).
   * I47: so does one whose last hand-over the wallet refused later on, when this is clearly another request (passOver).
   * I47 / I49: that settle may send the earlier call's bytes again: 'wait' (nothing journaled). The caller lets the lock go,
   * asks the chain for past.wait.ms (past.wait.ans) and takes the slot again: this settles it once more, never sending again.
   * past.earlier: what became of the earlier call, for the new call's result (CallResult.earlier).
   * next (I50): the new request (null: nothing is sent next, a carried entry). With holdUntold: an earlier call that landed and
   * was this same request stops the new one (heldBack: it is told there); another request's becomes a marker and steps aside.
   */
  type Past = {
    /** I440: when this press began, and until when it may ask the chain once its wait is over (performance.now()). */
    from?: number; until?: number;
    wait?: { entry: JournalEntry; ms: number; gap?: true; note: () => string; held: () => boolean; ans?: Look; /** I170: it is this very press now; gives what the wallet said to it. */ mine?: () => unknown; /** I174: the wallet had taken it before. */ took?: true }; earlier?: SettleResult;
    /** I174 (checkAside): this very request, aside, that the wallet had taken before it refused it; and how it stands. */
    twins?: { s: JournalEntry; x: SettleResult }[];
    /** When this press began, if it may take its refused twin up again (I170); and what became of that one, once it landed. */
    began?: number; mine?: Settled;
    /** I231: the patchState of this press. named: a requestId says that the inputs of the first press count; other (I640): and they are not those of this one. */
    patch?: PatchState; named?: boolean; other?: boolean;
    /** I206 (tellLater): what this press tells of; their markers stay until told(). */
    told?: { key: string; id: string }[];
    /** I322: when this press began. says: what a press of a guard that is used directly tells of when it ends. */
    pressed?: Press; waits?: PressWaits; says?: string[]; /** I500: those of them whose entry could not be removed. */ stays?: string[];
    /** I310: what the wallet answered to this call, on its way into the journal: until then the call lock stays this call's. */
    rest?: Promise<void>;
  };
  /** I206: this press is where a person hears that `e` landed: from here on for this page, in the journal once the app has it (told()). */
  const heard = (past: Past, e: JournalEntry, r: Settled): Settled => {
    if (r.outcome === 'stored' && !past.told) { (past.says ??= []).push(e.id); if (r.journal !== 'removed' && isLandedMark(e)) (past.stays ??= []).push(e.id); } // (no mark: its lock was lost, or nothing could be written: whether this press says it clearly is not sure, and it is told once more)
    if (!past.told || r.outcome !== 'stored' || r.journal === 'removed') return r;
    toldHere.add(e.id); past.told.push({ key: e.key, id: e.id }); return r;
  };
  /**
   * I170 (V6 "느린 두 칸", T3 S3.wallet-reject.reopen: 46.6 s, 30 of them the settling window below): the app was told that the
   * wallet refused to send this call, and the person presses that very request again while the window still runs. A NEW
   * transaction has to wait it out (recheckAside: the first may have been relayed all the same, and both would land). The SAME
   * bytes have not: they carry the same transaction ids, and the ledger applies one id once, so whichever copy arrives, and
   * whenever, it is done once. So they go again now, and this press ends with their result. I402: past the window too, until their TTL:
   * a wallet that says "refused" and relays them all the same may do so later than any window. One durable write takes the refusal back and
   * counts the send (I13): from there it is a sent call like any other (cut off, refused again, silent: I47 / I49).
   * Not for one the node refused (I110), arguments that are not known to be the same (I50), a stored state that is no longer the
   * one it was built on, a return value the journal could not carry, a deployment, or without holdUntold (another tab
   * that settles it meanwhile would leave nothing behind to say so). false: nothing went, and it goes on as before. I535: one of which all this is so, and that could not
   * be handed over just now (another call has its coin, say), holds the press (heldRefused).
   * I174: one the wallet had taken before (tookOnce) goes on past the window too: there a new transaction would never do. Its return value
   * may be missing: then this press ends as one that finds its request done (heldBack), like any send again of a call that was cut off.
   */
  const hasResult = (e: JournalEntry) => !!e.result && e.result.lost === undefined;
  async function canTakeBack(other: JournalEntry, was: SettleResult, past: Past): Promise<boolean> {
    if (past.began === undefined || !holdUntold || !other.tx || was.reason !== 'refused-until-ttl' || was.sameRequest !== true || byNode(other) || (!hasResult(other) && !tookOnce(other))) return false;
    if (!tookOnce(other) && !(refusedSettleMs > 0 && new Date(was.chainTime ?? NaN).getTime() < Date.parse(other.ttl!))) return false; // I402
    if (other.txTtl && !(Date.parse(was.chainTime ?? '') < bytesUntil(other))) return false; // I510
    if (stateless(other)) return true;
    const st = await readStored(other, 'sending it on'); if (!st.ok) throw otherAccount(st, 'not sent'); /* (I535: nobody knows whether it can go on: no reason to make it anew) */ if (st.shown !== undefined || st.hash !== other.prevHash) return false;
    if (!past.patch) return true; const now = await ps(other.contractAddress).get(other.privateStateId), same = async () => { const with_ = await patchOf(past.patch!, now); return stateHash(with_) === st.hash || canonical(with_).normalize('NFC') === canonical(now).normalize('NFC') /* I540 */; };
    if (!past.named) return same(); // I231: with other inputs it is another transaction, unless the app gave both one requestId
    past.other = !(await same().catch(() => false)); return true; // I640
  }
  async function takeBack(other: JournalEntry, was: SettleResult, held: () => boolean, past: Past): Promise<boolean> {
    if (!(await canTakeBack(other, was, past))) return false;
    const took = tookOnce(other) || undefined, r = await resend(other, held, new Date(was.chainTime ?? NaN), 'press', true);
    if (r?.fault) { const k = await readBack(other); was = { ...was, journal: k.journal, detail: was.detail + k.note }; } // (I870: that write failed, so 'kept' is said only of an entry that reads back)
    if (!r?.sent) throw heldRefused(other, was, r);
    past.wait = { entry: other, ms: r.left, note: r.note, held, ...(took ? { took } : {}), ...(hasResult(other) ? { mine: r.err ?? (() => undefined) } : {}) };
    return true;
  }
  /**
   * I170: these bytes were refused once more, and this press is told so, as the first one was: `refused` again, and no `noResend` (that is
   * a refusal nobody was told, after a hand-over that was not refused: tookOnce). In that order, so a page that dies in between
   * leaves the one that is held.
   */
  async function tellAgain(e: JournalEntry): Promise<void> {
    if (!e.noResend) await update(e, { noResend: onChain.at() }); // (known only here: that write had failed)
    await update(e, { refused: e.noResend, noResend: undefined });
  }
  /** I170: the SDK's public call data of the last refused calls of this page (after a reload there is none): takeBack()'s press gives it, as every other does. */
  const REFUSED_PUB = new Map<string, Record<string, unknown>>();
  /** The wait takeSlot asked for, its lock let go (I49). */
  async function waitAgain(past: Past, next: Request | null): Promise<void> {
    const w = past.wait!; checkWaiting(w.held()); const now = performance.now(), ms = w.gap && past.from !== undefined ? Math.max(0, Math.min(w.ms, past.from + waitMs - now)) : w.ms;
    past.until = now + ms + REST_MS;
    const { last, silent } = await waitAfterResend(w.entry, ms); w.ans = last;
    if (silent) { const x = await stillOpen(past, next); if (x) throw x; }
  }
  /**
   * I440: the wait for an earlier call is over and the chain says nothing now, so nothing more is asked of it: this press ends with how that call stands by the last
   * answer there was (pending; none at all: offline). Nothing is written or sent, and its entry is left as it is. null: where another word is due: the chain showed
   * it, the wallet refused it, its time is over, or its entry is not there any more (another tab settled it).
   */
  async function stillOpen(past: Past, next: Request | null): Promise<PendingCallError | null> {
    const w = past.wait; if (!w?.ans || refusedHere(w.entry) || (w.ans.ok && w.ans.answer.found)) return null;
    const e = await journal.get(w.entry.key); if (e?.id !== w.entry.id || isLandedMark(e) || e.refused || e.noResend) return null;
    const d = decide(e, { pre: false, chain: w.ans, storedHash: undefined, scope, era: eraNow() }, margin); if (d.outcome !== 'pending' && d.outcome !== 'offline') return null;
    const time = w.ans.ok ? isoOf(w.ans.answer.time) : undefined, r = afterResend({ outcome: d.outcome, detail: d.detail, journal: 'kept', retryAfterMs: d.retryAfterMs, reason: reasonNow(e, d, w.ans.ok ? w.ans.answer.time : undefined), ...(time !== undefined ? { chainTime: time } : {}), ...(!w.ans.ok && w.ans.fault ? { fault: w.ans.fault } : {}) }, w.note());
    return new PendingCallError(e, `an earlier call on this private state was submitted and is not settled yet, and the chain does not answer now; not sent (I440). reconcile() or watch() settles it`, beside(resultOf(e, await reopened(e, r), 0), e, next));
  }
  async function takeSlot(entry: JournalEntry, held: () => boolean, past: Past, next: Request | null, accept?: (other: JournalEntry) => boolean, aside?: string[]): Promise<'created' | 'same' | 'wait' | 'mine'> {
    let healed: SettleResult | undefined;
    /** The earlier call is gone from the slot and landed: does the app want the new one held back? Nothing of it is journaled yet. */
    const landedFirst = (other: JournalEntry, x: SettleResult) => {
      past.earlier = x;
      if (x.outcome !== 'stored' || next === null) return;
      if (holdUntold && x.sameRequest !== false) throw heldBack(other, x);
      if (opts.stopAfterLanded?.(x, { circuitId: entry.circuitId, ...(x.sameRequest !== undefined ? { sameRequest: x.sameRequest } : {}) }) === true) throw new PendingCallError(other, 'an earlier call on this private state landed and its private state is saved now; this call was not sent. Call again only if you want it a second time', x);
    };
    // Gone while this call waited for it (I49). It landed: another tab or process settled it, and this call says so, or it would
    // not be mentioned. It can no longer land: dropped. Otherwise nobody settled it away (its journal was cleared): it is written
    // again and settled below, so this call is not sent beside it (was: "dropped" although it could still land, and sent).
    const w = past.wait;
    if (w?.ans && !past.earlier) {
      const there = await journal.get(entry.key); // throws: blocked until fixed or discarded
      if (there?.id !== w.entry.id && !(await movedAside(w.entry))) {
        const c = w.ans.ok && w.ans.answer.found ? w.ans : w.ans = await lookIn(w.entry, past);
        const st = c.ok ? c.answer.found?.status : undefined;
        const d = decide(w.entry, { pre: false, chain: c, storedHash: st === 'SucceedEntirely' ? w.entry.nextHash : undefined, scope, era: eraNow() }, margin);
        const seen = `the chain shows ${c.ok ? st ?? 'no such tx' : `nothing now (${c.why})`}`;
        const say = (r: Pick<Settled, 'outcome' | 'reason'>, how: string) => landedFirst(w.entry, beside(resultOf(w.entry, { ...r, journal: 'removed', detail: `${how}; ${seen}` }, 0), w.entry, next));
        if (w.mine && c.ok && st === 'SucceedEntirely') { past.mine = { outcome: 'stored', journal: 'removed', detail: 'settled by another tab or process while this call waited for it', found: c.answer.found }; return 'mine'; }
        if (st === 'SucceedEntirely') say({ outcome: 'stored' }, 'settled by another tab or process while this call waited for it');
        else if (d.outcome === 'dropped') say(d, 'its entry was removed by another tab or process while this call waited for it');
        else if (there === null && held()) await journal.create({ ...w.entry });
        else say(d, 'its entry is gone from the journal, and it is not settled');
      }
    }
    // I34: no entry is written once the cross-process lock is lost (another process may be settling this key now)
    if (!held()) throw new PendingCallError(entry, `${LOST}; nothing journaled, not sent (I34)`);
    for (let attempt = 0; ; attempt++) {
      if (past.twins?.length && aside) { if (await bringBack(past.twins, held, past, aside)) return 'wait'; } // I174: no slot for a new transaction
      else if (await journal.create(entry)) { past.wait = past.until = undefined; break; } // (what fails from here on is about this call's own transaction, and it has a wait of its own)
      const other = await journal.get(entry.key); // throws JournalUnreadableError: blocked until fixed or discarded
      // Gone again (settled meanwhile) or provable debris the store did not clear yet: try again a few times. Never
      // removed here without an id: a file that reads as none may be another process's create() in progress (I9).
      if (!other) { if (attempt < 3) continue; throw new PendingCallError(UNKNOWN_CALL, 'the journal slot of this private state is being written by another process (or holds an empty file younger than a minute)', healed); }
      if (accept?.(other)) return 'same';
      if (!healed) {
        if (!held()) throw new PendingCallError(other, `${LOST}; nothing settled, not sent (I34)`);
        // I500: whoever pressed had been told of it, and its marker could not be removed just now either: it steps aside, as one of another request does
        if (isUntoldMark(other) && toldOf(other) && log.knew(other.id, past.pressed!)) { if ((await clearMark(other, held))?.journal !== 'removed' && (await journal.get(other.key))?.id === other.id) await moveAside(other, held); continue; }
        const t = performance.now();
        const again = past.wait?.ans && past.wait.entry.id === other.id ? past.wait : undefined; // its bytes went again, and the wait for them is over
        // told: a refused one that landed, or this same request (I50), stops this call below; another request stays untold
        const same = next === null ? undefined : sameRequest(other, next);
        const told = !!other.refused || (holdUntold && next !== null && same !== false);
        const r = await reopened(other, await settleOrKeep(other, async () => {
          return again ? afterResend(await settle(other, held, again.ans, false, told && !past.told), again.note()) : settle(other, held, () => lookIn(other, past), same === true ? 'press' : 'call', told && !past.told);
        }));
        if (carriedNo.has(other.id)) { const no = carriedNo.get(other.id); carriedNo.delete(other.id); throw no; }
        if (told) heard(past, other, r);
        if (r.wait) { past.wait = { entry: other, ms: r.wait.ms, note: r.wait.note, held, ...(r.wait.gap ? { gap: true as const } : {}) }; return 'wait'; }
        healed = beside(resultOf(other, r, performance.now() - t), other, next);
        emit(settledEvent(healed));
        if (again?.mine && r.outcome === 'stored') { past.mine = r; return 'mine'; } // I170: that is this press, done
        // I170: refused once more: told as the first time, and open to a new transaction once its own window is over (a wallet may
        // say no to these bytes for good). I174: one it had taken before stays closed to one; it ends below, as any press of a call refused late
        if (again?.mine && !again.took && r.outcome === 'pending' && r.reason === 'hand-over-refused') { await tellAgain(other); throw new WalletRefusedError(again.mine(), other, r.journal, settlesAfterOf(other), ''); }
        // I35: the wallet said it refused that call, and it landed: the new call (likely the same action again) is not sent
        if (other.refused && r.outcome === 'stored') throw new RefusedCallLandedError(other, healed);
        if ((r.outcome === 'stored' || r.outcome === 'dropped') && r.journal !== 'kept') {
          landedFirst(other, healed); // (I50: before the look at the lock: its entry is gone, so this press is where it is told)
          // I34: the slot is taken only while this process still holds the key
          if (!held()) throw new PendingCallError(other, `${LOST} after the earlier call was settled; not sent (I34)`, healed);
          continue;
        }
        // I50: another request landed and nobody was told: its marker steps aside, and this call goes
        if (isUntoldMark(other) && r.outcome === 'stored') {
          landedFirst(other, healed);
          if (other.id === entry.id) throw new NotSentError('call-guard: open({ id }): the earlier call with this id landed and is not acknowledged yet; give this one its own id. Nothing journaled, do not submit');
          await moveAside(other, held);
          if (!held()) throw new PendingCallError(other, `${LOST} after an earlier call was moved aside; nothing journaled, not sent (I34)`);
          continue;
        }
      }
      const mine = healed !== undefined && healed.entry?.id === other.id;
      const waits = mine && !!aside && eraOf(other) === ERA && healed!.outcome === 'pending';
      if (waits && !other.refused && refusedLast(other) && (outside(other) || healed!.sameRequest === false) && ['hand-over-refused', 'node-refused', 'not-on-chain', 'fail-entirely-until-ttl'].includes(healed!.reason!)) {
        await passOver(other, held);
        const { retryAfterMs: _again, ...was } = healed!;
        // (I110, the same request again: this press makes it, so there is nothing to say about the first one)
        if (healed!.sameRequest !== true) past.earlier = { ...was, key: sideKey(other.key, other.id), entry: entryInfo({ ...other, key: sideKey(other.key, other.id), slot: other.key }), reason: 'refused-until-ttl', detail: `the ${byNode(other) ? 'node refused it' : 'wallet refused its last hand-over'} (${other.refused}), and a new request was pressed: its bytes are not sent again, and that request goes on without it; ${healed!.detail}` };
        healed = { ...healed!, reason: 'refused-until-ttl' };
      }
      if (waits && other.refused && await takeBack(other, healed!, held, past)) return 'wait';
      if (waits && other.refused && next !== null && tookOnce(other) && healed!.sameRequest !== false) throw canStillLand(other, healed!); // I174 (a page died while another request went past it)
      if (waits && other.refused && (healed!.reason === 'refused-until-ttl' || healed!.reason === 'fail-entirely-until-ttl')) {
        aside!.push(await moveAside(other, held));
        if (!held()) throw new PendingCallError(other, `${LOST} after a refused call was moved aside; nothing journaled, not sent (I34)`);
        continue;
      }
      const how = mine ? ` (${healed!.outcome}: ${healed!.detail.slice(0, 160)})` : '';
      const done = mine && (healed!.outcome === 'stored' || healed!.outcome === 'dropped'); // settled, but its entry is still there
      throw new PendingCallError(other, other.phase === 'reserved' || other.phase === 'built'
        ? `another call on this private state is in progress (other tab, process or a concurrent call)${how}`
        : done ? `an earlier call on this private state is settled, but its journal entry is still there${how}; reconcile() or watch() clears it`
        : `an earlier call on this private state was submitted and is not settled yet${how}; ${mine ? wayOut(healed!) : 'reconcile() or watch() settles it'}`, healed);
    }
    return 'created';
  }
  /**
   * FABLE-REVIEW-G recommendation 8: what a person does with an entry B1 could not settle away, as its result says
   * (an undecidable across eras or a damaged entry goes by force discard, not resolve(), which would refuse it).
   */
  function wayOut(x: SettleResult): string {
    if (x.reason === 'cross-era' || x.reason === 'no-tx-ids-or-ttl') return 'remove it with discard(key, { id, force: true, reason }) once you are sure (error.settled carries what to show; resolve() does not apply)';
    if (x.outcome === 'conflict' || x.outcome === 'undecidable') return 'decide it with resolve() (error.settled carries what to show)';
    if (x.outcome === 'foreign') return 'it is not this guard\'s to settle (error.settled.detail says why; another network: discard(key, { id }))';
    return 'reconcile() or watch() settles it';
  }

  /**
   * Same options as midnight-js submitCallTx. Without privateStateId (I56: a contract without private state) the call is
   * guarded per request: see slotOf(). Returns { txId, status, blockHeight, journal,
   * cleanup } once the new private state is stored (I31: also when only the journal clean-up failed, journal 'kept' /
   * 'unknown'; I30: cleanup lists failed clean-up steps), and B2 the call's return value (result, private, public).
   * B1: an earlier call of this private state still in the journal is settled first, as reconcile() would.
   * requestId (I230): the app's own name for this request, for a call whose arguments are new at every press: the same circuit with the same
   * name is "the same request" then, whatever the arguments are; one that is held or sent on keeps the arguments of its first press.
   * patchState (I231): (stored) => next, run on the stored private state right before the call is built on it, under its lock.
   * providers (I233): zkConfigProvider and proofProvider of this contract, in the place of the guard's.
   */
  async function callTx({ pressed = log.press(), waits = pressed.waits, ...options }: CallOptions): Promise<CallResult> {
    const contractAddress: string = addressOf(options.contractAddress), psid = idOf(options, 'callTx'); options = { ...options, contractAddress }; // I730
    // midnight-js refuses a privateStateId that is there but undefined: left out for it too
    if (psid === '' && 'privateStateId' in options) { const { privateStateId: _none, ...rest } = options; options = rest; }
    let key: string;
    const wrong = badRequestId(options.requestId) ?? badProviders(options.providers) ?? (options.patchState === undefined ? null : typeof options.patchState !== 'function' ? 'patchState must be a function' : psid === '' ? 'patchState needs a privateStateId: this contract is called without private state' : null);
    if (wrong) throw new NotSentError(`call-guard: callTx: ${wrong}; nothing was sent`);
    try {
      if (options.args !== undefined) options = { ...options, args: asPressed(options.args) }; // I313: before anything is waited for
      key = await slotOf(contractAddress, psid, requestOf(options.circuitId, options.args, options.requestId), scope);
    } catch (err) { throw notSent(err); }
    const cleanup: string[] = []; // I30: filled by withLock after callTxLocked ended; the same array sits on the result / error
    const sent = { handed: false }; // I35: set right before the node's submitTx is called
    const past: Past = { pressed, from: performance.now(), ...(waits ? { waits } : {}), ...(options.made === undefined ? { began: clock.mono() } : {}), ...(later && options.untold !== true ? { told: [] } : {}), ...(options.patchState ? { patch: options.patchState, named: options.requestId !== undefined } : {}) };
    const owes = <T>(x: T): T => { if (options.untold !== true) { for (const id of past.says ?? []) log.told(id); for (const id of past.stays ?? []) toldHere.add(id); } if (past.told?.length && typeof x === 'object' && x !== null) owed.set(x, past.told); return x; };
    /** ACCEPTANCE-RC3-R2 CE1b: an earlier call this one settled away is named on its result, whatever that is (`earlier`). */
    const withEarlier = <T>(x: T): T => {
      owes(x); if (past.until !== undefined && typeof x === 'object' && x !== null) untilOf.set(x, past.until); // I440
      // a refused call passed over that then showed landed and stopped this one: how it stands now, not how it stood before
      const now = x instanceof PendingCallError && x.settled !== undefined && x.settled.entry?.id === past.earlier?.entry?.id ? x.settled : past.earlier?.firstInput && !(x instanceof Error) && (x as CallResult | null)?.firstInput === undefined ? alike({ ...past.earlier, firstInput: undefined }, past.earlier) /* I672: this press sent its own */ : past.earlier;
      if (past.earlier && typeof x === 'object' && x !== null) { try { Object.defineProperty(x, 'earlier', { value: now, writable: true, configurable: true, enumerable: true }); } catch { /* a frozen error of someone else's */ } }
      return x;
    };
    const asked = () => requestOf(options.circuitId, options.args, options.requestId, !!options.patchState);
    let r: CallResult | typeof BUSY;
    try {
      await sdkNow(); // I343: before anything is held: a chunk of the app that never arrives keeps no other press out
      // I49: the call lock for the whole call; the private state's own lock only up to the hand-over, and again to settle
      let give!: (x: Promise<never>) => void; const early = new Promise<never>((ok) => { give = ok; }); // I310: the error, while the call lock is still held
      r = await Promise.race([early, callLock(key, async (heldCall, end): Promise<CallResult | typeof BUSY> => {
        for (;;) {
          const next = await whenFree(key, (held) => callTxLocked(options, key, held, heldCall, cleanup, sent, past), cleanup, past.wait ? endIn(past) : end);
          if (next === BUSY) { const open = await stillOpen(past, asked()); if (open) throw open; return BUSY; }
          if (next !== 'wait') return withEarlier(await next().catch(async (err) => { if (past.rest && !await within(250, past.rest.then(() => true))) { give(Promise.reject(err)); await past.rest; } throw err; }));
          await waitAgain(past, asked()); // I47: the earlier call's bytes went again
        }
      }, cleanup)]);
    } catch (err) {
      // B1: an entry left in the journal is watch()'s to ask again. A PendingCallError without `settled` (another call,
      // reconcile or process holds this private state, or its slot is being written): look again after offlineMs.
      if (err instanceof CallNotStoredError && err.journal !== 'removed') poke(err.retryAfterMs ?? 0);
      if (err instanceof PendingCallError) poke(err.settled ? (err.settled.retryAfterMs ?? 0) : 'busy');
      if (err instanceof WalletRefusedError && err.journal !== 'removed') poke(0); // I35: its entry is kept until TTL + margin
      // I170 / I174: the bytes of this very request went again for this press. What then fails before it could be asked how they stand (the
      // account changed, the journal...) is no "not sent": the entry is there, and says what comes of them
      const again = !sent.handed && (past.wait?.mine || past.wait?.took) ? past.wait.entry : undefined;
      if (again && !(err instanceof PendingCallError || err instanceof CallNotStoredError || err instanceof WalletRefusedError || err instanceof InvariantError)) throw withEarlier(Object.assign(new PendingCallError(again, `the transaction of this same request was handed over again, and then: ${why(err)}. How it stands could not be asked; reconcile() or watch() settles it, and nothing new was sent`), otherInput(again, asked()) ? { firstInput: true as const } : {}));
      throw withEarlier(sent.handed || again ? err : notSent(err));
    }
    if (r === BUSY) {
      poke('busy'); // B1: the holder may leave an entry behind (another tab or process): watch() looks again after offlineMs
      const other = await glance(key), same = other && other.landed === undefined && sameRequest(other, asked()) === true;
      throw Object.assign(new PendingCallError(other ?? UNKNOWN_CALL, 'another call or reconcile on this private state is running (this process, another process or another tab)'), same ? { sameRequest: true as const, ...(otherInput(other, asked()) ? { firstInput: true as const } : {}) } : {});
    }
    return r;
  }

  /** I234: what whoever changes a private state beside a call asks for. mine: the call that holds the slot. */
  const stateLock = (key: string, held: () => boolean, mine: JournalEntry): StateLock => ({
    still: () => { if (!held()) throw new PendingCallError(mine, `${LOST} before the private state was brought to this version; nothing was changed (I34)`); },
    alone: async () => {
      const l = await journal.list(), bad = l.unreadable.find((u) => lockKeyOf(u.key) === key); if (bad?.retry) throw new JournalNotReadError(bad.error); if (bad) throw new JournalUnreadableError(bad.key, new Error(bad.error));
      const open = l.entries.find((e) => lockKeyOf(e.key) === key && e.id !== mine.id && !isLandedMark(e)); if (open) throw new PendingCallError(open, 'an earlier call of this private state can still land, and was made from it as it is; not changed');
    },
  });
  /** @internal ./start (I234): fn under the lock of a private state, beside no call that builds on it. PendingCallError when another one has it for long. */
  async function quiet<T>(contractAddress: string, privateStateId: string, fn: (lock: StateLock) => Promise<T>): Promise<T> {
    const key = await slotOf(addressOf(contractAddress), privateStateId, { circuitId: '', text: null }, scope), r = await retake(key, async (held) => ({ v: await fn(stateLock(key, held, UNKNOWN_CALL)) }));
    if (r === BUSY) throw new PendingCallError(UNKNOWN_CALL, 'another call or reconcile on this private state is running (this process, another process or another tab)');
    return r.v;
  }
  /** I393: the step (I167) that a patch is, for the vault: the same value made of the same value is one step, whichever device wrote it, and no word that the two went separate ways. */
  const patchStep = (from: string, to: string) => `${to.slice(0, 22)} patch ${from.slice(0, 22)}`;
  /**
   * I231: patchState on the stored value, before anything of this call is built. The slot is this call's by now, so no earlier call is open that was
   * built on the value as it is. I363: but for one the wallet refused, which may have gone out all the same: its settling window is waited out here (settled), not
   * only before the bytes go, or our own write would leave its result nowhere to be saved. A store with update() (the vault) is written only when it still holds what the patch was made from; else once more.
   */
  async function patchStored({ contractAddress, privateStateId, ...e }: JournalEntry, patch: PatchState, held: () => boolean, before: { or<T>(p: T | Promise<T>): Promise<T> }, settled: () => Promise<unknown>): Promise<void> {
    const store = providers.privateStateProvider as { update?: (address: string, id: string, fn: (now: unknown) => unknown, o: object) => Promise<unknown> };
    for (let again = 4; ; again--) {
      const stored = await before.or(ps(contractAddress).get(privateStateId)); if (stored === null || stored === undefined) return; // (nothing to patch: midnight-js says so)
      assertJournalable(stored, 'stored private state');
      const was = stateHash(stored), next = await before.or(patchOf(patch, stored)); if (stateHash(next) === was) return;
      await before.or(settled());
      if (opts.beforePatch) await before.or(opts.beforePatch({ contractAddress, privateStateId, ...e })); // (after that wait: I802)
      const acct = await scopeHere('right before the private state is patched'); if (!acct.ok) throw otherAccount(acct, 'not sent');
      const still = () => { if (!held()) throw new PendingCallError({ ...e, contractAddress, privateStateId }, `${LOST} before the private state was patched; not sent (I34)`); };
      still();
      if (typeof store.update !== 'function') { await before.or(ps(contractAddress).set(privateStateId, next)); return; }
      let moved = false;
      try { await before.or(store.update(contractAddress, privateStateId, (now) => { still(); if (stateHash(now) !== was) { moved = true; throw new Error('changed meanwhile'); } return next; }, { mustExist: true, keep: true, by: patchStep(was, stateHash(next)) })); return; }
      catch (err) { if (!moved) throw err; if (!again) throw new NotSentError('call-guard: the private state was changed again and again while patchState ran (does it write the state itself?); not sent'); }
    }
  }

  /** I50: right before the bytes go, the journal is asked once more, apart from what checkAside() and takeSlot() did with it. */
  async function checkUntold(key: string, call: JournalEntry, next: Request, open: readonly string[]) {
    if (!holdUntold && !open.length) return;
    const l = (await journal.list()).entries.filter((e) => lockKeyOf(e.key) === key && e.id !== call.id).map((e) => ({ ...e, untold: isUntoldMark(e) && !toldOf(e), same: sameRequest(e, next) }));
    if (holdUntold) checkTold(l);
    checkTaken(l.filter((e) => open.includes(e.key))); // I174: the ones the chain has just been asked about, and that this call goes past
  }

  /** callTx under the private state's lock, up to the hand-over. Returns what is left, run once that lock is released (I49), or 'wait' (takeSlot). */
  async function callTxLocked(options: CallOptions, key: string, held: () => boolean, heldCall: () => boolean, cleanup: string[], sent: { handed: boolean }, past: Past): Promise<(() => Promise<CallResult>) | 'wait'> {
    const { contractAddress, circuitId } = options, privateStateId = idOf(options, 'callTx');
    const { requestId, patchState, providers: its, ...forSdk } = options, all = ofContract(providers, its), request = requestOf(circuitId, options.args, requestId, !!patchState), req = fingerprint(request); // I50: neither the arguments nor requestId are ever journaled
    const began = clock.mono();
    const sdk = await sdkNow(); // I46: the loaded SDK reads the era this guard has used since it was created (LEDGER_ERA)
    const hereAt = clock.mono(), here = await identifyIn(past, request), behind = behindOf(here.time, clock.wall()); // before anything is reserved: no indexer (or one without block 1, I14), no call
    const network = here.network;
    // I28: the store and the wallet must be this guard's account before anything is reserved or built.
    const acct = await scopeHere('when the call starts', 'start');
    if (!acct.ok) throw otherAccount(acct, 'not sent (nothing journaled). Create the providers and the guard for the current account');
    if (privateStateId !== '') await storeNetwork(); // before anything is reserved, built or proved: a store of another network sends nothing
    else await allReadable();
    const entry: JournalEntry = {
      key, id: globalThis.crypto.randomUUID(), contractAddress, privateStateId, circuitId, phase: 'reserved', network, ...originField(here), ...(Number.isSafeInteger(here.height) ? { since: here.height } : {}),
      ...(scope !== undefined ? { scope } : {}), era: eraNow(), ...(req !== undefined ? { req } : {}), mayCancel: true, owner: live.me(), createdAt: iso(), updatedAt: iso(),
    };
    const now = past.pressed?.now ?? past.pressed?.at; if (now !== undefined && now < Date.parse(entry.createdAt)) entry.pressedAt = new Date(now).toISOString(); // I372
    const waited = past.waits?.take() ?? 0, taken = clock.mono(); // I343: from here on every wait has a limit, or the row of untilHandOver()
    if (privateStateId === '') await bringHere(key, contractAddress, request, held);
    await legacyBlocks(contractAddress, privateStateId, request, request);
    // I35 (REPORT §1): calls the wallet refused earlier on this private state are asked about first (and again right
    // before this call's bytes go); one that landed stops this call
    const aside = await checkAside(key, held, entry, request, past, past.wait?.mine ? past.wait.entry.id : undefined);
    let built: { result: unknown; pub: Record<string, unknown>; next: unknown } | undefined; // B2: what the SDK gave for the call
    // B2: the value callTx returns once stored (the next private state as a copy: nothing the caller holds aliases guard state, I25).
    // I44 (FABLE-REVIEW-G recommendation 2): once settle() said 'stored', building the result never throws. An undefined
    // candidate (allowed by I26 at the top) is returned as undefined, not run through JSON (which threw a SyntaxError after
    // the state was stored and the entry removed); any other failure to copy leaves it out and says so in cleanup.
    const copyNext = (): unknown => {
      if (built?.next === undefined) return undefined;
      try { return decode(encode(built.next)); }
      catch (err) { cleanup.push(`the stored private state could not be copied into the result (${why(err)}); it is stored, read it from the private-state store`); return undefined; }
    };
    const done = (r: Settled): CallResult => {
      const f = (r.found ?? {}) as NonNullable<ChainAnswer['found']>;
      return { ...f, journal: r.journal, cleanup, result: built?.result,
        private: { result: built?.result, nextPrivateState: copyNext() },
        public: { ...(built?.pub ?? {}), txId: f.txId, status: f.status, ...(f.blockHeight !== undefined ? { blockHeight: f.blockHeight } : {}) } };
    };
    // 1. Take the slot (B1: an earlier call's entry there is settled first, as reconcile() would; a refused one not on
    // chain is moved aside).
    const slot = await takeSlot(entry, held, past, request, undefined, aside);
    if (slot === 'wait') return 'wait';
    if (slot === 'mine') { // I170: the refused request this press took up again has landed, and that is what this press gives
      const e = past.wait!.entry, r = past.mine!, back = givenResult(e.result);
      built = { result: back.known ? back.value : undefined, pub: REFUSED_PUB.get(e.id) ?? {}, next: e.nextPrivateState };
      const seen = r.found ? undefined : await lookIn(e, past);
      const first = otherInput(e, request, past.other === true) ? { firstInput: true as const } : {}; // I640
      return async () => Object.assign(await done({ ...r, found: r.found ?? (seen?.ok ? seen.answer.found : null) ?? { txId: e.txIds![0], status: 'SucceedEntirely' } }), first);
    }

    const before = untilHandOver(entry, here, hereAt, waited && waited + clock.mono() - taken); // I54, I330
    const coins = booked(entry, sent); // I120
    let given: Promise<Answer> | undefined; // I49: the wallet's answer to the hand-over, if it ever comes; never rejects
    let handedOver!: () => void; const handed = new Promise<void>((r) => { handedOver = r; });
    let sdkFault: { err: unknown } | undefined; // the SDK's own failure around the hand-over: named as cause when nothing better is known
    let ownErr: { err: unknown } | undefined; // I35: what this guard refused with inside submitTx (before midnight-js wraps it)
    let submitErr: { err: unknown } | undefined; // I460: what the submit of a transaction that came back paid threw
    let walletErr: { err: unknown } | undefined; // I172: what the wallet's balancing threw
    const t0 = performance.now(); let tHanded = 0, tSubmit = 0;
    try {
      if (opts.beforeState && privateStateId !== '') await before.or(opts.beforeState({ contractAddress, privateStateId }, stateLock(key, held, entry))); // I234
      if (patchState) await patchStored(entry, patchState, held, before, () => recheckAside(aside, held, entry, began, request, past)); // I231
      // 2. Build, journal the candidate state BEFORE proving.
      const prev = privateStateId === '' ? undefined : await before.or(ps(contractAddress).get(privateStateId));
      // I26: both states must survive the journal and the hash exactly, else refuse before anything is journaled or
      // sent (the slot is freed below: pre-submit). A class instance would silently become {} (state lost or corrupted).
      assertJournalable(prev, 'stored private state');
      const time = timed(clock, (tx) => sdk.inspect(tx), providers.config?.ttlSeconds, false, behind); if (options.made === undefined) time.start(); // I365
      const reads = privateStateId === '' ? all : { ...all, privateStateProvider: readUntil(all.privateStateProvider, () => before.over) }; // I800
      const unproven = await before.or(sdk.createUnprovenCallTx(reads, forSdk));
      const made = unproven.private.nextPrivateState;
      if (privateStateId === '' && made !== undefined && made !== null) throw new PrivateStateIdMissingError(circuitId); // I56
      assertJournalable(made, 'nextPrivateState');
      const next = made === undefined ? undefined : decode(encode(made)); // I313: a witness may have given the app's own object, and it is journaled twice
      built = { result: unproven.private.result, pub: unproven.public && typeof unproven.public === 'object' ? { ...unproven.public } : {}, next };
      await stepOn(entry, { phase: 'built', prevHash: stateHash(prev), nextHash: stateHash(next), ...(privateStateId === '' ? {} : { nextPrivateState: next }), result: recordResult(unproven.private.result) }, cleanup);
      emit({ kind: 'journal', entry: entryInfo(entry) });

      // 3. Wrap only this call's submit: learn tx ids and TTL before the bytes leave.
      const inner = providers.midnightProvider;
      const midnightProvider = overlay(inner as any);
      midnightProvider.submitTx = async (finalized: any, /** I460: what whoever wraps this one looks at last (start/deploy.ts), once more. */ own?: () => Promise<void>) => {
        // I45 (FABLE-REVIEW-G recommendation 9): one hand-over per call. An SDK that calls submitTx again (a retry after a
        // transport error, or a second tx) gets no second 'beforeSubmit' and no second send; the first one is journaled
        // and settled from the chain (the error below reaches callTx after the hand-over: never "not sent").
        if (sent.handed && (!asked || asked.gone)) throw new Error('call-guard: submitTx was called a second time for this call; not sent again (I45: one hand-over per call; the first is journaled and is settled from the chain)');
        if (asked) return submitBalanced(finalized, own).catch((err) => { submitErr = { err }; throw err; });
        // I54: the call has ended (cancelled, say), and its proof or the wallet's answer came after that: nothing of it goes any more
        if (before.over) throw new NotSentError('call-guard: this call has ended (cancelled?) before the proof or the wallet answered; not sent');
        try { await checkBeforeSend(finalized); } catch (err) { ownErr = { err }; throw err; }
        before.end();
        sent.handed = true; // I35: from here on no error of this call is "not sent" (the node may have the bytes)
        tHanded = performance.now();
        given = handOver(() => inner.submitTx.call(inner, finalized));
        handedOver();
        return entry.txIds![0]; // the SDK is done with it; the wallet's answer and the chain are waited for below (I49)
      };
      /**
       * Everything before the hand-over: learn and journal tx ids, TTL (and the bytes, I47), then the last checks. I460: made twice where whoever pays may send it too:
       * 'unpaid' before they are asked, 'paid' when it came back (the wait for them is as long as a person takes, and every look of the first time is old by then).
       */
      const checkBeforeSend = async (finalized: any, how?: 'unpaid' | 'paid', held_ = held) => {
        const info = sdk!.inspect(finalized);
        if (!info.ttl) throw new Error('call-guard: transaction has no TTL, so a missing tx could never be dropped safely; not submitted');
        // REPORT §2 (left from the review before): a TTL in seconds (an app's own inspect) was journaled as 1970, and the
        // first settle dropped a call that could still land. As open() (I42 ④): epoch milliseconds, never guessed.
        if (!(typeof info.ttl === 'number' && Number.isFinite(info.ttl) && info.ttl >= 1e12)) throw new Error(`call-guard: transaction TTL ${String(info.ttl).slice(0, 24)} is before 2001-09-09 (epoch ms < 1e12): a TTL in seconds read as milliseconds? Sdk.inspect must give epoch milliseconds; not submitted`);
        if (behind && info.ttl > clock.wall() && info.ttl <= here.time!.getTime()) throw new ClockBehindError(behind, info.ttl - here.time!.getTime(), 'hand-over'); // I365: one the wallet made (start/transfer.ts), by the same clock
        // I21: only hex ids are journaled (the chain can only answer for those). 0x is stripped; anything else: not sent.
        const txIds = (info.txIds ?? []).map(normTxId);
        if (!txIds.length || txIds.some((t) => t === null)) throw new Error(`call-guard: transaction id ${txIds.length ? `"${String(info.txIds[txIds.indexOf(null)]).slice(0, 20)}" is not hex` : 'missing'}, so the chain could never be asked about it; not submitted`);
        const paid = how === 'paid', was = paid ? Date.parse(entry.ttl!) : 0, older = entry.txIds ?? [];
        info.txIds = paid ? [...new Set([...older, ...txIds as string[]])] : txIds as string[]; const more = paid && (info.ttl > was || info.txIds.length > older.length);
        const ttl = new Date(Math.max(info.ttl, was, how === 'unpaid' && opts.payerTtlMs ? clock.wall() + opts.payerTtlMs : 0)).toISOString(); // (whoever pays can move it: until the later of the two something of it can land)
        // I47 (T3-RESULT): the bytes as they go, so a cut-off call can be sent again exactly as it was
        let tx: string | undefined;
        if (how !== 'unpaid' && typeof sdk!.txBytes === 'function' && typeof sdk!.fromBytes === 'function') {
          try { const b = sdk!.txBytes(finalized); tx = ArrayBuffer.isView(b) && b.byteLength ? toHex(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)) : undefined; } catch { tx = undefined; }
        }
        const goes = { phase: 'submitting' as const, txIds: info.txIds, ttl, ...(tx !== undefined ? { tx, ...(info.ttl < was ? { txTtl: new Date(info.ttl).toISOString() } : {}) /* (I510) */ } : {}), ...(info.fallibleIn?.length ? { fallibleIn: [...info.fallibleIn] } : {}) };
        // whatever stops it below, that much may be on its way already. Not its bytes: with them in the entry it would be sent on by itself
        if (more) await update(entry, { txIds: info.txIds, ttl });
        await claimCoins(entry, info, Date.parse(ttl), here.time ? here.time.getTime() + clock.mono() - hereAt : await seenTime({ ...entry, txIds: info.txIds, ttl })); // (I528: after that write: what came back paid may be on its way, whoever has its coins)
        // I161: before the looks below, which stay the last thing before the bytes go
        if (opts.beforeHandOver) {
          await before.still(); // I330: a backup of data that belongs to a chain that is gone cannot be made, and that is not the backup's fault
          try { await before.or(opts.beforeHandOver({ ...entry, ...goes }, paid ? { more } : undefined)); } catch (err) { await before.still(true); throw err; }
        }
        before.last();
        // I199: every look below is made once more when the lock of the last step was not free: another tab had it for a while, and they are old by then
        for (let again = 3; ; again--) {
          // Fable F2 recommendation 3: the cross-process hold was broken and re-taken by another process (this one was
          // frozen past holdStaleMs): it may be settling this key now, so nothing is sent (still pre-submit: entry dropped).
          if (!held_()) throw new PendingCallError(entry, 'the cross-process lock of this private state was taken over by another process while this call was building; not submitted');
          const there = before.still(); there.catch(() => {}); // I330: beside the looks below
          // I35 (REPORT §1): a refused call moved aside that landed meanwhile stops this one (not sent). Before the account is
          // looked at for the last time (I28-1b: nothing that waits on the chain between that look and the send)
          // and, while one may still be on its way to a block, waits out the rest of its settling window (RC3 #2)
          const open = await recheckAside(aside, held_, entry, began, request, past, !paid);
          await checkUntold(key, entry, request, open);
          if (privateStateId === '') await checkBrought(key, contractAddress, request);
          await there;
          // I28: the account changed while building / proving (a store that follows the wallet): not sent (still pre-submit).
          const acctNow = await scopeHere('right before submitting', 'hand-over');
          if (!acctNow.ok) throw otherAccount(acctNow, 'not submitted');
          time.final(info.ttl); time.check('hand-over'); // I192: past it (a person who took long, a backup, the wait above) nothing would come of it, and "it can still land" would be said for minutes
          const looked = clock.mono();
          // I54: from this write on the call counts as handed over: a cancel() before it wins (nothing is sent), one after it is refused.
          // I35 (S8): in that same moment the refused calls still open are marked as passed by this call, and it journals them
          // (the wallet is never asked under this lock: cancel() waits for it)
          if (await stepOn(entry, goes, cleanup, async () => {
            const past = open.length ? await markPassed(open, entry, held_) : [];
            return past.length ? { passedRefused: [...new Set([...(entry.passedRefused ?? []), ...past])] } : {};
          }, () => clock.mono() - looked > LOOK_MS)) break;
          if (!again) throw new NotSentError('call-guard: another tab or process held up the hand-over again and again; not sent, try again');
        }
        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);
        if (!paid) emit({ kind: 'beforeSubmit', entry: entryInfo(entry) }); // B3: durable 'submitting', the bytes go next (I22)
      };
      /**
       * I460: balanceTx may send the transaction itself, so asking it is the hand-over: the entry is 'submitting' before, with the ids of the proven transaction (the chain
       * shows the same ones, whoever pays and binds it: test/balance.unit.ts), and what comes back is settled as the answer of any submitTx is. Its bytes are not in the
       * entry yet: nothing could send them.
       */
      let asked: { gone: boolean; tell: (a: Answer) => void } | undefined;
      const handToPayer = async (proven: unknown) => {
        try { await checkBeforeSend(proven, 'unpaid'); } catch (err) { ownErr = { err }; throw err; }
        given = new Promise<Answer>((r) => { asked = { gone: false, tell: r }; });
        before.end(); sent.handed = true; tHanded = performance.now(); handedOver();
      };
      /**
       * It came back paid: it goes to submitTx as ever, after the same last looks (checkBeforeSend), while this call is still the one in its slot. What stops it here is not
       * "not sent": whoever paid may have sent it. So nothing of it is a refusal, and the entry waits for the chain, as after any lost answer; nothing of ours sends it.
       */
      const submitBalanced = async (finalized: any, own?: () => Promise<void>) => {
        asked!.gone = true;
        const mine = async <T>(fn: (held: () => boolean) => Promise<T>): Promise<T> => {
          const r = await retake(key, async (h) => { const c = await journal.get(key); return c?.id !== entry.id || c.refused || c.noResend || isLandedMark(c) ? null : { v: await fn(h) }; });
          if (r === BUSY || r === null) throw new Error('this call was settled, or its journal entry could not be reached, before it came back'); return r.v;
        };
        let going: Promise<Answer>;
        try {
          await own?.();
          going = (await mine(async (h) => { await checkBeforeSend(finalized, 'paid', h); return { p: handOver(() => inner.submitTx.call(inner, finalized)) }; })).p;
        } catch (err) { throw Object.assign(new Error(`call-guard: the transaction came back paid and was not submitted: ${why(err)}. Whoever paid for it may have sent it all the same (I460)`), { cause: err }); }
        const a = await going; if (!a.ok) throw a.err; return a.id;
      };
      before.at('proving');
      const rest = Promise.resolve(sdk.submitTxAsync({ ...all, walletProvider: seenBalancing(providers.walletProvider, before, time, coins.add, (err) => { walletErr = { err }; }, !opts.onlyBalances && mayBalanceSend(providers.walletProvider) ? handToPayer : undefined), midnightProvider }, { unprovenTx: unproven.private.unprovenTx, circuitId }));
      await before.or(Promise.race([handed, rest]));
      if (sent.handed) {
        // An SDK that fails after the hand-over (I45: its second submitTx is refused) says nothing about the first: told, not acted on
        rest.then((id) => asked?.tell({ ok: true, id }), (err) => { sdkFault = { err }; const no = walletErr ? walletErr.err : err; asked?.tell(submitErr ? { ok: false, err: submitErr.err } : { ok: false, err: payerErr(no), ...(walletRefused(payerErr(no)) ? { payer: true } : {}) }); });
        return () => afterHandOver();
      }
    } catch (err) {
      before.end();
      // this guard's own refusal inside submitTx, as thrown (midnight-js may wrap it): its class and message reach the app
      const mine = !sent.handed && ownErr ? ownErr.err : undefined;
      // Never handed over (e.g. saving the refused call that landed failed, I5): only this call's own reservation goes, so
      // no other tab waits for a call that has ended (I20, I35: the error says "not sent", an InvariantError stays itself).
      if (!sent.handed && isPreSubmit(entry)) { await journal.remove(key, entry.id).catch(() => {}); await freeCoins(entry.id); await coins.free(); throw mine instanceof InvariantError ? mine : notSent(mine ?? (walletErr && typeof walletErr.err === 'object' && walletErr.err !== null && !wasNotSent(err) ? walletErr.err : err)); }
      if (mine instanceof InvariantError || err instanceof InvariantError) throw mine ?? err; // change nothing more, reconcile() decides from the chain
      // Not handed over, but its 'submitting' entry was written (reading it back failed, say): settled from the chain as a sent one
      sdkFault = { err: mine ?? err };
    }
    before.end();
    // Nothing was handed over (or the SDK came back without doing so: settled as never sent): there is nothing to wait for.
    return () => afterHandOver();

    /**
     * 4. (I49) With the private state's lock released and the call lock held: wait for the wallet's answer and the chain at once
     * (landing), then take the lock again and settle exactly as reconcile() would. Bounded whatever the wallet, the SDK or
     * another tab does. Another tab or process may settle the entry meanwhile: nothing is written onto an entry that is
     * gone, and the call's result is then read off the chain and the store as always ("already saved").
     */
    async function afterHandOver(): Promise<CallResult> {
      let nid: string | null = null; let noted = false; // the node's own id, if it is hex and new (I21); journaled with 'submitted'
      let journalFault: { err: unknown } | undefined; // I31 (F2): this call's journal write after the hand-over that failed
      const inSlot = async () => { const c = await journal.get(key); return c?.id === entry.id ? c : null; };
      const noteAccepted = async () => {
        const c = noted ? null : await inSlot();
        if (!c || isLandedMark(c)) return; // (I50: another tab saw it land and saved it meanwhile: its marker is not written over)
        await update(entry, { phase: 'submitted', txIds: nid === null || entry.txIds!.includes(nid) ? entry.txIds : [nid, ...entry.txIds!] });
        noted = true;
      };
      const accepted = async (id: unknown) => {
        tSubmit = performance.now();
        nid = normTxId(typeof id === 'string' ? id : String(id));
        // held by another tab right now: it is settling this entry; journaled below, when the lock is taken to settle
        try { await lockAfterOwn(key, noteAccepted, cleanup); }
        catch (err) { if (err instanceof InvariantError) throw err; journalFault = { err }; return false; }
        emit({ kind: 'submitted', entry: entryInfo(entry) });
        return true;
      };
      inFlight.add(entry.id); // this guard's own passes leave the entry to this call
      let answered: Answer | undefined, over = false; // what the wallet or the node said while this call waited; it is settled
      let late = given !== undefined; // the wallet's answer is not on the entry (none yet, a refusal that could not be journaled, or I310: nothing was written, the lock was never free): lateAnswer()
      try {
        checkWaiting(held()); // I49: the hold this call was handed over under is over
        const w: Partial<Awaited<ReturnType<typeof landing>>> = given ? await landing(entry, given, accepted) : {}; if (w.end !== undefined) past.until = w.end + REST_MS;
        answered = w.answer;
        const failed = w.answer && !w.answer.ok ? { err: w.answer.err } : undefined; // what the wallet / node's submitTx threw, as thrown
        const silent = given !== undefined && !w.answer; // I49
        let entered = false;
        const conclude = async (locked: () => boolean): Promise<{ r: Settled; refusal: string } | { refused: WalletRefusedError }> => {
          entered = true; late = silent;
          let here: boolean | null; let mine = entry; // null: cannot be read: settled from what this call last wrote (I31)
          try { const c = await inSlot(); here = c !== null; if (c && isLandedMark(c)) mine = c; } catch { here = null; }
          // Gone, and the chain does not show it landed: no settle took it away (only a landing or an ended TTL does), the site data or
          // the folder was wiped. Written again (create: never over anything) while this call still holds both locks, so it can be settled.
          // Unless a call of another tab (one that has run since this one's locks were lost) moved it aside as a refused call: that copy is this
          // call then, with what was journaled on it (refused, passedBy). A second one in the slot would be settled without those
          // marks, and a double landing would pass as "already saved" (independent review 2026-12-23).
          let seen = w.seen;
          if (here === false && !journalFault) { try { mine = await movedAside(entry) ?? entry; } catch (err) { journalFault = { err }; } }
          const aside = here === false && mine !== entry;
          const mark = isLandedMark(mine); // I50: another tab or pass settled it while this call waited: this is the press that is told
          if (here === false && !aside && !journalFault && locked() && heldCall()) {
            seen = await lookIn(entry, past);
            if (!(seen.ok && seen.answer.found)) { try { here = await journal.create({ ...entry }); } catch (err) { journalFault ??= { err }; } }
          }
          // I34: nobody else could start a call here while this one held the call lock. Without it, a gone entry may have been settled
          // by another process and a later call may have changed the state since: nothing is saved over that.
          const held = here === false && !aside && !heldCall() ? () => false : locked;
          if (w.answer?.ok && here && !mark && !journalFault) { try { await noteAccepted(); } catch (err) { if (err instanceof InvariantError) throw err; journalFault = { err }; } }
          if (w.answer?.ok && !noted) late = true; // (an id of the node's own is not on it yet)
          // I35 (F1, REPORT §1 2026-12-22): the wallet said it refused to send it (walletRefused: a DApp connector Rejected /
          // PermissionRejected, or the app's submitTx said NotSentError). WalletRefusedError with the wallet's error as cause (the
          // app can tell "you cancelled" from a failure), but the entry is KEPT, marked refused: a wallet may say so after it
          // relayed the bytes. The next call steps past it after asking the chain (checkAside); reconcile() drops it after
          // TTL + margin. Was: removed at once with no chain look (the action could land twice).
          // Not journaled (the write failed, the lock was lost, the entry is gone): CallNotStoredError. Unmarked, the entry is settled as any
          // sent call's, so an app that offered a new request could land the action twice. This page does not send its bytes again by
          // itself (I47: the person has just said no), and tries once more to journal that when this call is over (lateAnswer: noResend).
          let refusal = '';
          if (failed && walletRefused(failed.err)) {
            const x = mark ? { unmarked: 'it landed, and another tab or process has saved it' } : here === false ? { unmarked: aside ? 'another tab moved its entry aside' : 'the journal holds no entry for it (settled by another tab or process, or lost)' } : await refusedCall(entry, held, failed.err);
            if ('refused' in x) return x;
            if (!mark) { noteNo(entry.id, 0); late = true; }
            refusal = `; the wallet said it refused to send it, but ${x.unmarked}: it is settled from the chain as any sent call (I35)`;
          }
          // Handed over but the submit call failed (transport error or node refusal; 1010 is also the answer for a copy of a tx
          // that already landed, ACCEPTANCE-RC3 #4): it may still land. The chain is asked once. Else: with the answer the wait ended on.
          const r = heard(past, mine, await confirmKept(mine, await settleOrKeep(mine, () => settle(mine, held, seen, false, options.untold !== true && !past.told)), journalFault)); if (past.told?.some((x) => x.id === mine.id)) { late = false; if (r.reason === 'landed-untold') delete r.reason; } // untold (./start, I61): the caller has more to do before anyone is told, so the marker stays until it acknowledges
          if (silent && r.outcome === 'pending' && r.reason === 'not-on-chain') r.reason = 'no-wallet-answer';
          // I110: the node refused it and the chain does not show it: kept, and marked as a call the wallet refused is (S8), so
          // the next press asks the chain about it, right before its own bytes go too, and does not wait for this one's TTL.
          // Not marked here (the chain could not be asked, so the caller is not told "refused", or the write failed): lateAnswer() does.
          if (failed && !mark && here && turnedAway(failed.err) && r.journal === 'kept' && (r.outcome === 'offline' || (r.outcome === 'pending' && r.reason === 'not-on-chain'))) {
            const x = r.outcome === 'offline' ? null : await refusedCall(entry, held, failed.err, 'node');
            if (x !== null && 'refused' in x) r.reason = 'node-refused';
            else { late = true; if (x !== null) refusal += `; the node refused it, but ${x.unmarked}: the next call waits for it`; }
          }
          if (mark && r.outcome === 'stored') { // a plain result: what the chain shows about it, and nothing left to tell
            if (!(seen?.ok && seen.answer.found)) seen = await lookIn(entry, past);
            r.found = (seen.ok ? seen.answer.found : null) ?? { txId: entry.txIds![0], status: 'SucceedEntirely' };
            if (r.reason === 'landed-untold') delete r.reason;
          }
          return { r, refusal };
        };
        // The lock cannot be taken at all (the journal folder is gone): nothing is written, and what the chain says is still told
        const settled = await retake(key, conclude, cleanup, failed || !w.seen || (w.seen.ok && w.seen.answer.found) ? RETAKE_MS : Math.min(RETAKE_MS, Math.max(0, past.until! - performance.now()))) /* (I440: nothing seen, nothing to save: the entry says it all) */.catch((err) => { if (entered) throw err; journalFault ??= { err }; return conclude(() => false); });
        if (settled !== BUSY && 'refused' in settled) { REFUSED_PUB.set(entry.id, built?.pub ?? {}); if (REFUSED_PUB.size > 16) REFUSED_PUB.delete(REFUSED_PUB.keys().next().value!); throw settled.refused; }
        const no = failed && (turnedAway(failed.err) ? 'the node' : walletRefused(failed.err) ? 'the wallet' : null);
        const { r, refusal } = settled !== BUSY ? settled : { r: { outcome: 'busy', detail: 'another tab or process is settling this private state and has not finished; reconcile() or watch() gives this call\'s result', journal: 'unknown' } as Settled, refusal: no ? `; ${no} refused it: that is journaled as soon as the lock is free, and nothing sends it again by itself (I310)` : '' };
        if (r.outcome !== 'stored' && silent) r.detail = `the wallet has not answered submitTx since it was handed the transaction (${Math.round((performance.now() - tHanded) / 1000)} s), and that says nothing about whether it was sent (I49); ${r.detail}`;
        const cause = failed ?? journalFault ?? sdkFault;
        emit({ kind: 'settled', entry: entryInfo(entry), outcome: r.outcome, detail: cause ? `${r.detail} (submit reported: ${String((cause.err as Error)?.message ?? cause.err).slice(0, 80)})` : r.detail, ms: performance.now() - t0, windowMs: tSubmit && !cause ? performance.now() - tSubmit : undefined, journal: r.journal, ...shownHash(r), ...reasonOf(r) });
        if (r.journal === 'removed') late = false;
        over = r.outcome === 'stored' || r.outcome === 'dropped';
        if (r.outcome === 'stored') return done(r);
        // I35 (F1): not readable as "not sent" (Disconnected, a transport error, a node refusal, no answer at all...): it may still
        // land. The error says what the submit reported and carries it as `cause`; settlesAfter says how long it can last.
        const said = !failed ? '' : isNodeRejection(failed.err) ? ` (the node refused it: ${why(failed.err)})` : ` (the submit reported: ${why(failed.err)})`;
        throw new CallNotStoredError(entry, r.outcome, r.detail + said + refusal, r.retryAfterMs, { journal: r.journal, cleanup, storedHash: r.storedHash, ...times(entry, r), ...reasonOf(r), ...(cause ? { cause } : {}) });
      } finally {
        inFlight.delete(entry.id);
        // The answer nobody waited for (or that is not journaled yet). One that is known is this call's until it is written: it keeps the call lock (I310)
        if (late) { const noted = given!.then((a) => lateAnswer(entry, a)); if (answered) past.rest = noted; }
        if (over || (answered && !answered.ok && (turnedAway(answered.err) || walletRefused(answered.err)))) await freeCoins(entry.id);
      }
    }
  }

  /**
   * callTx's settle: a failing private-state store (get/set) is reported as 'offline', never as a bare error.
   * InvariantError passes through unchanged. A journal remove never gets here (removeEntry does not throw), so on this
   * path removing was not attempted and the entry is still there (I31 'kept').
   */
  const shownHash = (r: Settled) => (r.storedHash !== undefined ? { storedHash: r.storedHash } : {});
  const reasonOf = (r: { reason?: SettleReason; fault?: string }) => ({ ...(r.reason !== undefined ? { reason: r.reason } : {}), ...(r.fault !== undefined ? { fault: r.fault } : {}) });
  /** SettleResult.fault: the class name of what threw (of its cause, when it is a plain Error; I327: 'Error' when nothing has a name of its own: that it threw still counts); a name only (V-I16). "(malformed)" behind it: a stored value that is damaged (I242). */
  const faultOf = (err: unknown): { fault: string } => {
    for (const x of causesOf(err) as ({ name?: unknown } | null | undefined)[]) {
      if (typeof x?.name === 'string' && x.name !== 'Error' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(x.name)) return { fault: isDamaged(x) ? `${x.name}(malformed)` : x.name };
    }
    return { fault: 'Error' };
  };
  async function settleOrKeep(e: JournalEntry, run: () => Promise<Settled>): Promise<Settled> {
    try { return await run(); }
    catch (err) {
      if (err instanceof InvariantError) throw err;
      return { outcome: 'offline', detail: `not settled: ${why(err)} (nothing was removed from the journal; reconcile() settles it)`, journal: 'kept', ...faultOf(err) };
    }
  }

  /**
   * B1: when reconcile() stops waiting: deadlineMs passed or signal aborted. reason() is null until then; at() resolves
   * then (never rejects); done() clears the timer and the listener.
   */
  function stopper(o: ReconcileOptions) {
    const { deadlineMs, signal } = o;
    if (deadlineMs !== undefined && !(typeof deadlineMs === 'number' && Number.isFinite(deadlineMs) && deadlineMs >= 0)) throw new Error('call-guard: reconcile({ deadlineMs }) must be a finite number of milliseconds >= 0');
    if (signal !== undefined && (typeof signal !== 'object' || signal === null || typeof signal.addEventListener !== 'function')) throw new Error('call-guard: reconcile({ signal }) must be an AbortSignal');
    let reason: string | null = null; let fire!: () => void;
    const at = new Promise<void>((r) => { fire = r; });
    const stop = (why: string) => { if (reason === null) { reason = why; fire(); } };
    const onAbort = () => stop('reconcile() was aborted (signal)');
    let timer: ReturnType<typeof setTimeout> | undefined;
    // not unref'd: until the deadline it keeps the process alive, so reconcile() returns then (cleared as soon as it ends)
    if (deadlineMs !== undefined) timer = setTimeout(() => stop(`its deadline of ${deadlineMs} ms passed`), deadlineMs);
    if (signal?.aborted) onAbort(); else signal?.addEventListener('abort', onAbort, { once: true });
    return { reason: () => reason, at, done: () => { if (timer !== undefined) clearTimeout(timer); signal?.removeEventListener('abort', onAbort); } };
  }

  /**
   * Settle every journaled call. Call it on startup and when the network comes back (or let watch() do it).
   * B1: reconcile({ deadlineMs, signal }) never holds start-up past the deadline or the abort: the entries not looked at by
   * then are 'offline' with journal 'unknown' and reason 'not-looked-at' (I40: nothing read or written for them, so
   * nothing is claimed: another settle may have finished one meanwhile), one whose bytes were sent again and are waited for
   * is 'pending' ('resent'), and the entry being settled at that moment is 'busy' (journal 'unknown'); its settle goes on under its lock and sends its own 'settled' event when it ends (an
   * InvariantError there is also a 'warning' event, code 'invariant', and goes to running watches' onError). Throws when
   * the journal itself does not list its entries in time (nothing settled), and, after every entry was tried, an
   * InvariantError of one entry (I23), carrying the pass's results in err.results.
   */
  /** I371: how many entries the chain is asked about at once, and how long such an answer counts. */
  const ASK_AHEAD = 8, ASKED_MS = 5_000;
  async function reconcile(o: ReconcileOptions = {}): Promise<SettleResult[]> { return reconcileFor(o, null); }
  /** @internal ./start (I424): a person presses the request of entry `id`, whose own bytes are all there is to send (a deployment): that one is settled as by a press of it. null: it is not there any more. Throws what beforeCarried threw. */
  async function sendOn(id: string): Promise<SettleResult | null> {
    const rs = await reconcileFor({}, null, id);
    if (carriedNo.has(id)) { const no = carriedNo.get(id); carriedNo.delete(id); throw no; }
    return rs.find((r) => r.entry?.id === id) ?? null;
  }
  /** from: the watch whose own pass this is (it schedules itself); every other running watch is told the results (B1). */
  async function reconcileFor(o: ReconcileOptions, from: Watcher | null, press?: string): Promise<SettleResult[]> {
    const stop = stopper(o);
    try {
      const listed = await Promise.race([journal.list(), stop.at.then(() => null)]);
      if (listed === null) throw new Error(`call-guard: the journal did not list its entries before ${stop.reason()}; nothing was settled`);
      const { unreadable } = listed, entries = press === undefined ? listed.entries : listed.entries.filter((x) => x.id === press);
      const out: SettleResult[] = [];
      for (const u of unreadable) {
        // nothing was removed, but an entry that cannot be read back is not 'kept' (I31, ACCEPTANCE-RC3 #7)
        // I334: one the disk did not give now is not said to be lost: as any entry whose settling threw
        const x = u.retry ? { outcome: 'offline' as const, detail: `not read this time: ${u.error}`, ms: 0, journal: 'unknown' as const, fault: 'Error' } : { outcome: 'unreadable' as const, detail: u.error, ms: 0, journal: 'unknown' as const };
        out.push({ key: u.key, ...x }); emit({ kind: 'settled', entry: { key: u.key }, ...x });
      }
      let broken: unknown; // I23: one entry's failure must not stop the others; an InvariantError is rethrown at the end
      const placed: { e: JournalEntry; at: number }[] = []; // I32 (S8): the results settled here, by their place in out
      // read: this pass read the entry before it failed (the private-state store, the chain...), so it is still there
      const failed = (err: unknown, read: boolean): Settled => err instanceof JournalUnreadableError
        ? { outcome: 'unreadable', detail: why(err), journal: 'unknown' }
        : { outcome: 'offline', detail: `not settled this time (${err instanceof InvariantError ? 'invariant' : 'error'}): ${String((err as Error)?.message ?? err).slice(0, 120)}`, journal: read ? 'kept' : 'unknown', ...(err instanceof InvariantError ? { reason: 'invariant' as const } : faultOf(err)) };
      // I35 (S8): a slot's own entry is settled before the refused calls moved aside out of it, so a side entry's conflict
      // shows the stored state after its slot's call was stored (its storedHash is current when reconcile() returns)
      const all = [...entries.filter((x) => !isSideKey(x.key)), ...entries.filter((x) => isSideKey(x.key))];
      // I371: settled one after the other, but the chain is asked about the next few at the same time: with hundreds open the round trips alone took longer than a start waits.
      // An answer counts only for the very ids and TTL it was asked for, and only while it is fresh: else settle() asks for itself
      const asked = new Map<string, { of: string; at: number; ans: ReturnType<typeof look> }>(), of = (x: JournalEntry) => JSON.stringify([x.id, x.txIds, x.ttl, x.phase, x.landed]);
      const askAhead = (from: number) => { if (all.length > ASK_AHEAD) for (const x of all.slice(from, from + ASK_AHEAD)) if (!asked.has(x.key) && !isPreSubmit(x) && !otherScope(x, scope) && x.landed === undefined && !inFlight.has(x.id) && x.txIds?.length && validTtl(x.ttl)) asked.set(x.key, { of: of(x), at: clock.mono(), ans: look(x) }); };
      const fresh = (x: JournalEntry) => { const a = asked.get(x.key); return a && a.of === of(x) && clock.mono() - a.at < ASKED_MS ? a.ans : undefined; };
      for (const [nth, e] of all.entries()) {
        const t = performance.now(); if (stop.reason() === null) askAhead(nth);
        const info = entryInfo(e);
        const late = stop.reason();
        if (late !== null) { // B1 / I40: not looked at: nothing read or written for it, so nothing is claimed about its entry (I31)
          const x: SettleResult = { key: e.key, entry: info, outcome: 'offline', detail: `not looked at: ${late}; nothing read or written for it, reconcile() later`, ms: 0, journal: 'unknown', ...times(e, {}), reason: 'not-looked-at' };
          emit(settledEvent(x)); out.push(x); continue;
        }
        // I33: the read again under the lock is not caught here: only "none" or another id skips the entry. A failed read
        // is this entry's result (offline, or unreadable), kept, and the other entries go on.
        // I35: an entry moved aside out of a slot is settled under that slot's lock (lockKeyOf). I47: reconcile() may send
        // a sent call's journaled bytes again (mayResend).
        let read = false; let joined = false; let over: Settled | null = null; // I570: news of nobody, but the end of it all the same
        const once = async (ans: Parameters<typeof settle>[2], mayResend: false | 'after' | 'press'): Promise<Settled | null | typeof BUSY> => {
          if (inFlight.has(e.id)) return BUSY; // I49: this guard's own callTx is waiting for it, and settles it as soon as the chain shows it
          const x = await ownSettle(e, () => stop.reason() !== null, async (held) => {
            const cur = await journal.get(e.key); if (cur?.id !== e.id) return null; read = true;
            if (toldOf(cur)) { over = { outcome: 'stored', detail: 'it landed and its private state was saved; that was told before', journal: (isOver(cur) ? await clearMark(cur, held) : null)?.journal ?? 'unknown' }; return null; } // I206: not news here
            try { return await reopened(cur, await settle(cur, held, ans ?? await fresh(cur), mayResend)); } finally { Object.assign(e, cur); } // the result shows the entry as it was left (landed, resent, refused)
          });
          if (x.joined && mayResend === 'press' && stop.reason() === null) return once(ans, mayResend); // (a look that nobody pressed for does not send it)
          joined = x.joined; return x.v;
        };
        // I47 / ACCEPTANCE-RC3 caution 2: its bytes were just sent again: wait for them to land with the lock released, so
        // meanwhile another pass, tab or call is not 'busy' for up to waitMs. Stopped during that wait: `sentAgain` stands.
        let sentAgain: Settled | null = null;
        const run = (async () => {
          const first = await once(undefined, press === undefined ? 'after' : 'press');
          if (first === null || first === BUSY || !first.wait) return first;
          sentAgain = { ...first, wait: undefined }; if (o.wait === false) return sentAgain;
          const { last: ans } = await waitAfterResend(e, first.wait.ms, () => stop.reason() !== null);
          if (stop.reason() !== null) return sentAgain;
          sentAgain = null;
          const last = await once(ans, false);
          return last === null || last === BUSY ? last : afterResend(last, first.wait.note());
        })();
        type Ran = { v: Settled | null | typeof BUSY } | { x: unknown };
        const raced = await Promise.race([run.then((v): Ran => ({ v }), (x: unknown): Ran => ({ x })), stop.at.then(() => null)]);
        if (raced === null && sentAgain === null) { // B1: stopped while this entry was being settled: it goes on in the background, under its lock
          out.push({ key: e.key, entry: info, outcome: 'busy', detail: `${stop.reason()} while this entry was being settled; that goes on in the background and sends its own 'settled' event`, ms: performance.now() - t, journal: 'unknown', ...times(e, {}) });
          // I570: the event was promised, so it comes, also when there was nothing left to settle: told before, or gone or held elsewhere (then nobody here knows how it ended, and nothing is claimed)
          run.then((v) => { if (v === null || v === BUSY || !joined) emit(settledEvent(resultOf(e, (v === BUSY ? null : v ?? over) ?? { outcome: 'busy', detail: 'another call, tab or process has this entry or has settled it meanwhile; reconcile() shows whether it is still there', journal: 'unknown' }, performance.now() - t))); },
            (err) => {
              if (joined) return; // the pass whose settle this is says so
              emit(settledEvent(resultOf(e, failed(err, read), performance.now() - t)));
              // I40 / FABLE-REVIEW-G recommendation 6: an InvariantError is never swallowed, also after reconcile() returned
              if (err instanceof InvariantError) { emit({ kind: 'warning', key: e.key, code: 'invariant', detail: err.message }); fail(err); }
            });
          continue;
        }
        let got: Settled | null | typeof BUSY;
        if (raced === null) { run.catch(() => {}); got = sentAgain; }
        else if ('x' in raced) { if (raced.x instanceof InvariantError) broken ??= raced.x; got = failed(raced.x, read); } else got = raced.v;
        if (got === null) continue; // settled or replaced meanwhile
        const r: Settled = got === BUSY ? { outcome: 'busy', detail: 'another call or reconcile is working on this private state (this process or another tab)', journal: 'unknown' } : got;
        const x = resultOf(e, r, performance.now() - t);
        if (!joined || got === BUSY) emit(settledEvent(x)); // one settle, one event: the pass that ran it sends it
        out.push(x);
        if (got !== BUSY) placed.push({ e, at: out.length - 1 });
      }
      // I32 (S8): a slot and the refused calls moved aside out of it are one private state. A store by a later entry of
      // that group makes an earlier conflict / undecidable result's storedHash stale, so that entry is settled once more
      // (never sent again): a person decides on the stored state as it is when reconcile() returns.
      for (let i = 0; i < placed.length && stop.reason() === null; i++) {
        const { e, at } = placed[i];
        if (out[at].storedHash === undefined) continue;
        const group = lockKeyOf(e.key);
        if (!placed.slice(i + 1).some((p) => lockKeyOf(p.e.key) === group && out[p.at].outcome === 'stored')) continue;
        const t = performance.now();
        let read = false;
        const run = ownSettle(e, () => stop.reason() !== null, async (held) => { const cur = await journal.get(e.key); if (cur?.id !== e.id) return null; read = true; try { return await reopened(cur, await settle(cur, held)); } finally { Object.assign(e, cur); } });
        const took: Promise<{ v: Settled | null | typeof BUSY; x?: unknown }> = run.then((x) => ({ v: x.v }), (x: unknown) => ({ v: failed(x, read), x }));
        const raced = await Promise.race([took, stop.at.then(() => null)]);
        if (raced === null) { // B1: stopped meanwhile: the result above stands (a decision on it is checked again, I32); this one goes on under its lock and sends its event
          void took.then((r) => {
            if (r.v !== null && r.v !== BUSY) emit(settledEvent(resultOf(e, r.v, performance.now() - t)));
            if (r.x instanceof InvariantError) { emit({ kind: 'warning', key: e.key, code: 'invariant', detail: r.x.message }); fail(r.x); }
          });
          break;
        }
        if (raced.x instanceof InvariantError) broken ??= raced.x;
        const got = raced.v;
        if (got === null || got === BUSY) continue; // gone meanwhile, or held elsewhere: the result stays as it was
        const y = resultOf(e, got, performance.now() - t);
        emit(settledEvent(y)); out[at] = y;
      }
      // B1: a reconcile() the app calls itself (portable importBackup's, a start-up one) can leave entries open while a
      // watch is idle: every other running watch looks again when its own rules say (never sooner than minMs).
      saw(out, from);
      if (broken) { if (broken instanceof InvariantError) broken.results = out; throw broken; }
      return out;
    } finally { stop.done(); }
  }

  // B1: watch(): every running watch, poked when callTx leaves an entry behind (ms: when it may be asked again; 'busy': the
  // private state is held by another call, reconcile or process, so after offlineMs), told the results of a reconcile()
  // it did not run itself (saw), and told of an InvariantError of a settle that went on in the background (I40).
  type Watcher = { poke: (ms: number | 'busy') => void; saw: (rs: SettleResult[]) => void; fail: (err: unknown) => void };
  const watchers = new Set<Watcher>();
  const poke = (ms: number | 'busy') => { for (const w of watchers) { try { w.poke(ms); } catch { /* a watch never breaks a call */ } } };
  const saw = (rs: SettleResult[], from: Watcher | null) => { for (const w of watchers) { if (w === from) continue; try { w.saw(rs); } catch { /* as above */ } } };
  const fail = (err: unknown) => { for (const w of watchers) { try { w.fail(err); } catch { /* as above */ } } };
  const OPEN_TO_PERSON = new Set<Outcome>(['conflict', 'undecidable', 'foreign', 'unreadable']);
  function watch(o: WatchOptions = {}): Watch {
    const num = (v: unknown, d: number, name: string) => { if (v === undefined) return d; if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) throw new Error(`call-guard: watch({ ${name} }) must be a finite number of milliseconds >= 0`); return v; };
    const minMs = num(o.minMs, 1_000, 'minMs'), maxMs = Math.max(minMs, num(o.maxMs, 60_000, 'maxMs')), offlineMs = num(o.offlineMs, 15_000, 'offlineMs'), deadlineMs = num(o.deadlineMs, 20_000, 'deadlineMs');
    const clamp = (ms: number) => Math.min(maxMs, Math.max(minMs, ms));
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null; let due = Infinity; let stopped = false;
    let running: Promise<SettleResult[]> | null = null; let again = false; let told: string | undefined;
    const signOf = (rs: SettleResult[]) => JSON.stringify(rs.map((r) => [r.key, r.entry?.id ?? null, r.outcome, r.journal, r.reason === 'hand-over-refused' || r.reason === 'carried-unsent']).sort());
    const schedule = (ms: number) => {
      if (stopped) return;
      const wait = Math.max(0, ms); const at = performance.now() + wait;
      if (timer !== null && at >= due) return; // an earlier pass is already due
      if (timer !== null) clearTimeout(timer);
      due = at; timer = setTimeout(() => { timer = null; due = Infinity; void check(); }, wait);
      (timer as { unref?: () => void }).unref?.();
    };
    /** When to look again after a pass; undefined: nothing open, wait for a poke. */
    const nextDelay = (rs: SettleResult[]): number | undefined => {
      let next: number | undefined;
      const at = (ms: number) => { next = next === undefined ? ms : Math.min(next, ms); };
      for (const r of rs) {
        if ((r.outcome === 'stored' || r.outcome === 'dropped') && r.journal === 'removed') continue;
        if (r.entry?.landed !== undefined && (r.reason === 'refused-landed' || r.reason === 'landed-untold')) continue; // ACCEPTANCE-RC3 #1, I50: settled; it waits to be told, not for the chain
        if (r.outcome === 'pending') at(clamp(r.reason === 'resent' ? Math.min(r.retryAfterMs ?? offlineMs, offlineMs / 5) : r.retryAfterMs ?? offlineMs)); // sent again (I47): it may be in the next block
        else if (OPEN_TO_PERSON.has(r.outcome)) at(maxMs);
        else at(clamp(offlineMs)); // offline, busy, or settled with its entry not removed
      }
      return next;
    };
    async function check(o_?: { tell?: true }): Promise<SettleResult[]> {
      if (stopped) return [];
      if (o_?.tell) told = undefined; // I890
      if (running) { again = true; return running; }
      running = (async () => {
        try {
          const rs = await reconcileFor({ deadlineMs, signal: ctl.signal, wait: false }, me);
          if (stopped) return rs;
          const sig = signOf(rs);
          if (sig !== told) { told = sig; try { o.onChange?.(rs); } catch { /* the app's handler must not stop the watch */ } }
          const next = nextDelay(rs); if (next !== undefined) schedule(next);
          return rs;
        } catch (err) {
          if (!stopped) {
            // an InvariantError of one entry: the other entries' results of the same pass still reach onChange (always, as told)
            const rs = err instanceof InvariantError && Array.isArray(err.results) ? (err.results as SettleResult[]) : null;
            if (rs) { told = signOf(rs); try { o.onChange?.(rs); } catch { /* as above */ } }
            try { o.onError?.(err); } catch { /* as above */ } schedule(clamp(offlineMs));
          }
          return [];
        } finally {
          running = null;
          if (again && !stopped) { again = false; schedule(0); }
        }
      })();
      return running;
    }
    const me: Watcher = {
      poke: (ms) => { told = undefined; schedule(clamp(ms === 'busy' ? offlineMs : ms)); },
      // another reconcile()'s results: asked again by the same rules as after a pass of this watch (nothing open: nothing)
      saw: (rs) => { const next = nextDelay(rs); if (next !== undefined) schedule(next); },
      fail: (err) => { if (!stopped) { try { o.onError?.(err); } catch { /* as above */ } } },
    };
    const now = () => schedule(0);
    const visible = () => { if ((globalThis as { document?: { visibilityState?: string } }).document?.visibilityState !== 'hidden') schedule(0); };
    const target = o.target ?? (globalThis as WatchOptions['target']);
    const listen = typeof target?.addEventListener === 'function';
    if (listen) { target!.addEventListener!('online', now); target!.addEventListener!('visibilitychange', visible); }
    watchers.add(me); const deaf = journal.onRemoved?.(now); // I306: another tab brought a request to its end
    const stop = () => {
      if (stopped) return; stopped = true;
      if (timer !== null) clearTimeout(timer); timer = null;
      ctl.abort(); watchers.delete(me); deaf?.();
      if (listen) { target!.removeEventListener?.('online', now); target!.removeEventListener?.('visibilitychange', visible); }
      o.signal?.removeEventListener('abort', stop);
    };
    if (o.signal?.aborted) stop(); else o.signal?.addEventListener('abort', stop, { once: true });
    schedule(0);
    return { stop, check: (x) => check(x) };
  }

  /**
   * The developer's decision for a 'conflict' or 'undecidable' entry. The chain is asked again first:
   * allowed only when it shows the tx landed (SucceedEntirely or FailFallible). Never runs on its own.
   * 'store' saves the journaled next state, 'drop' keeps the stored one, { set } stores a merged state.
   * I32: seen is what the person was shown: { id: entry.id, storedHash } from the same reconcile() result or
   * CallNotStoredError, for every action ('drop' keeps exactly that stored state). Another entry, another stored state, or
   * a call that is no longer a person's decision (decide() on what the chain and the store show now is not conflict /
   * undecidable: reconcile() settles it) -> StaleDecisionError, nothing changed.
   * I32 (다) / I36: 'drop' of a call the chain shows landed (SucceedEntirely) needs opts.allowLanded (ResolveOptions);
   * without it: refused, nothing changed.
   */
  async function resolve(key: string, action: 'store' | 'drop' | { set: unknown }, seen: Seen, opts?: ResolveOptions): Promise<ResolveRecord> {
    if (typeof action === 'object' && action !== null) action = asPressed(action); // I342
    if (typeof action === 'object') assertJournalable(action?.set, 'resolve({ set })'); // I26: before anything is read or written
    const name = typeof action === 'string' ? `'${action}'` : '{ set }';
    if (!seen || typeof seen !== 'object' || typeof seen.id !== 'string' || !seen.id) throw new Error(`call-guard: resolve(key, ${name}, seen) needs seen = { id, storedHash } from the reconcile() result or CallNotStoredError that was shown (I32); nothing is changed`);
    if (typeof seen.storedHash !== 'string' || !seen.storedHash) throw new Error(`call-guard: resolve(key, ${name}, seen) needs seen.storedHash (the stored state the decision was made on, from the same result; 'drop' too, it keeps that state) (I32); nothing is changed`);
    if (opts !== undefined && (typeof opts !== 'object' || opts === null)) throw new Error(`call-guard: resolve(key, ${name}, seen, opts) takes opts = { allowLanded: true } or nothing; nothing is changed`);
    if (opts?.allowLanded !== undefined && opts.allowLanded !== true && opts.allowLanded !== false) throw new Error(`call-guard: resolve(key, ${name}, seen, { allowLanded }) must be true or false; nothing is changed`);
    if (opts?.allowLanded === true && action !== 'drop') throw new Error(`call-guard: resolve(key, ${name}, seen, { allowLanded: true }) is only for 'drop' (it keeps the stored state over a landed call); nothing is changed`);
    const said = log.press(), r = await lockForPerson(lockKeyOf(key), (held) => resolveLocked(key, action, seen, held, opts?.allowLanded === true, said)); // I35: a moved-aside entry under its slot's lock
    if (r === BUSY) throw new Error('call-guard: another call or reconcile on this private state is running (this process or another tab); try again');
    return r;
  }
  /** I473: what a decision about a request that landed writes right now: that value is of the request, whatever the person made of it. */
  let ruling: { key: string; id: string; hash: string } | undefined;
  const decided = (key: string, hash: string): string | undefined => (ruling?.key === key && ruling.hash === hash ? ruling.id : undefined);
  async function resolveLocked(key: string, action: 'store' | 'drop' | { set: unknown }, seen: Seen, held: () => boolean, allowLanded: boolean, knew: Press): Promise<ResolveRecord> {
    const e = await journal.get(key);
    if (!e || e.id !== seen.id) throw new StaleDecisionError(key, seen, { id: e?.id }, e ? `the journal entry of this private state is another call now (${String(e.id).slice(0, 8)}, shown: ${seen.id.slice(0, 8)})` : 'the journal entry that was shown is gone');
    if (otherScope(e, scope)) throw new Error(`call-guard: ${notOurs(e)}; resolve() it with a guard for that account${e.scope === undefined ? ' (a guard without scope)' : ''}. Nothing is changed`);
    if (isLandedMark(e)) throw new StaleDecisionError(key, seen, { id: e.id }, `this call${e.refused ? ', which the wallet said it refused,' : ''} landed and its private state is saved: there is nothing to decide; acknowledge(key, { id }) once the user knows`);
    if (isPreSubmit(e) || !e.txIds?.length) throw new Error('call-guard: resolve() is only for submitted calls the chain has answered; this one was never sent (reconcile drops it)');
    const c = await look(e);
    if (!c.ok) throw new Error(`call-guard: cannot ask the chain, so nothing is changed: ${c.why}`);
    if (c.network && e.network && c.network !== e.network) throw new Error('call-guard: entry is from another network; use discard()');
    const elsewhere = otherOrigin(e, c.answer.origin, margin); // I14 (B1)
    if (elsewhere !== null) throw new Error(`call-guard: entry is from another instance of this network (${elsewhere.replace(/: the network was re-created.*$/, '')}); use discard()`);
    const s = c.answer.found?.status;
    if (s !== 'SucceedEntirely' && s !== 'FailFallible') throw new Error(`call-guard: the chain shows ${s ?? 'no such tx yet'}; resolve() is only for landed calls (conflict or undecidable). Run reconcile().`);
    // I32 (가): every action, 'drop' too, applies only to the stored state the person saw ('drop' keeps it: if it changed,
    // e.g. restored to the call's starting state, reconcile() may store the candidate itself and 'drop' would lose it).
    const st = await readStored(e, 'resolve()');
    if (!st.ok) throw new Error(`call-guard: ${st.detail}. Nothing is changed`);
    const now = st.shown ?? st.hash; // I311
    if (now !== seen.storedHash) throw new StaleDecisionError(key, seen, { id: e.id, storedHash: now }, 'the stored private state changed since the decision was shown');
    // I32 (나): only while it is still a person's decision: decide() on the same observation settle() would make. Anything
    // else (stored / already saved) is reconcile()'s to carry out; a seen made up from the current values does not pass.
    const both = st.hash !== undefined && st.hash === e.nextHash && await pastLanded(e), d = decide(e, { pre: false, chain: c, storedHash: st.hash, scope, era: eraNow(), pastLanded: both }, margin);
    if (d.outcome !== 'conflict' && d.outcome !== 'undecidable') throw new StaleDecisionError(key, seen, { id: e.id, storedHash: now }, `this call is not a person's decision now: reconcile() settles it by itself (${d.outcome}: ${d.detail.slice(0, 80)})`);
    // I32 (다) / I36 (A16-U3b): 'drop' over a call the chain shows landed (SucceedEntirely: every conflict) leaves the device
    // without that call unless the stored state already holds it (saved, then changed). call-guard cannot tell which: a
    // state migrated before the old entry settled is the call's STARTING state in the new format ('drop' loses the call,
    // 'store' and migrating again keeps it). So only on the person's explicit word (allowLanded); otherwise nothing changes.
    const droppedLanded = action === 'drop' && s === 'SucceedEntirely';
    if (droppedLanded && !allowLanded) throw new Error(`call-guard: the chain shows this call landed (SucceedEntirely) and 'drop' keeps the stored state shown without it, unless that state already holds this call (saved, then changed); nothing is changed (I32). A stored state migrated to a new format before this entry settled holds the call's starting state: resolve(key, 'store', seen), then migrate again (docs/REFERENCE.md "앱을 올릴 때", I36). If the stored state shown already holds this call, or you accept losing its private state: resolve(key, 'drop', seen, { allowLanded: true })`);
    checkSeen(e, now, seen, typeof action === 'string' ? action : 'set', s, both);
    checkLandedDrop(typeof action === 'string' ? action : 'set', s, allowLanded);
    // I362: it is done, whatever becomes of the state, and its entry goes: a press of this very request from before this moment is the same wish (as in acknowledge()). Not to be noted: nothing is decided
    if (s === 'SucceedEntirely') { log.told(e.id, knew); await log.keep(action === 'drop' ? { ...e, unsaved: true } : e); }
    if (action !== 'drop') {
      if (stateless(e)) throw new Error(`call-guard: this call has no private state, so there is nothing to store: resolve(key, 'drop', seen) clears it once a person has seen it (I56). Nothing is changed`);
      const value = action === 'store' ? e.nextPrivateState : action.set;
      // Compared with the hash of the value just written, not e.nextHash: the value may be the person's own (action.set).
      const want = stateHash(value);
      if (!held()) throw new Error(`call-guard: ${LOST}; resolve() wrote nothing (I34). Nothing is changed: run reconcile() and decide again`);
      const gate = await scopeHere('before resolve() writes its private state');
      if (!gate.ok) throw new Error(`call-guard: ${gate.detail}. Nothing is changed`);
      const mine = ruling = { key: lockKeyOf(e.key), id: e.id, hash: want };
      try { await ps(e.contractAddress).set(e.privateStateId, value); } finally { if (ruling === mine) ruling = undefined; }
      const w1 = await scopeAfterWrite('resolve() wrote its private state'); if (w1) throw new Error(`call-guard: ${w1.detail}`);
      const back = await ps(e.contractAddress).get(e.privateStateId);
      const w2 = await scopeAfterWrite('resolve() wrote and read back its private state'); if (w2) throw new Error(`call-guard: ${w2.detail}`);
      // I5 for resolve: the store must hold what was written before the entry goes.
      invariant(stateHash(back) === want, 'I5', 'resolve: private state not saved, journal entry kept');
    }
    // I34: drop removes nothing once the lock is lost; after a write the decision stands and the entry is left to the new holder.
    const lost = !held();
    if (lost && action === 'drop') throw new Error(`call-guard: ${LOST}; resolve('drop') removed nothing (I34). Nothing is changed: run reconcile() and decide again`);
    // I31: the decision is carried out; a failed remove only sets `journal` (the next reconcile() finds it already saved).
    const rm = lost ? await leftToHolder(e) : await removeEntry(e); await freeCoins(e.id);
    const rec: ResolveRecord = { key, action: typeof action === 'string' ? action : 'set', entry: entryInfo(e), journal: rm.journal, ...(droppedLanded ? { droppedLanded: true as const } : {}) };
    const said = [droppedLanded ? 'dropped on allowLanded: the chain shows this call landed (SucceedEntirely); the stored state shown is kept, the candidate is gone' : '', rm.note ? rm.note.slice(2) : ''].filter(Boolean).join('; ');
    emit({ kind: 'resolved', ...rec, ...(said ? { detail: said } : {}) });
    return rec;
  }

  /**
   * Remove an entry that can't be settled here. Without force: unreadable (wrong password, damaged file) or written on
   * another network. With { force: true, reason }: also a readable entry that reconcile() can never settle (I21,
   * stuckReason: no tx ids, no hex id, no or broken TTL; pre-submit without owner / updatedAt). Never runs on its own.
   * force never removes an entry the chain could still settle, nor one whose tx the chain shows landed (use resolve()),
   * and refuses when the chain can't be asked about its ids. Every removal emits a 'resolved' event (with the sanitized
   * entry and the reason) and returns the same record; the candidate private state goes with the entry.
   * I32: a readable entry goes only with { id } of the entry that was shown (another id, or no id: StaleDecisionError);
   * discard(key) without id removes only an unreadable entry. { storedHash } (optional): also only while the stored
   * private state is the one shown.
   * I38: an entry that only another ledger era keeps from settling (I37) goes by force only once the chain answers past
   * its TTL + margin without showing it landed (exactly when reconcile() calls it undecidable); before that it can still
   * land and reconcile() settles it, so force is refused.
   */
  async function discard(key: string, opts?: DiscardOptions): Promise<DiscardRecord | null> {
    if (opts?.force && !(typeof opts.reason === 'string' && opts.reason.trim())) throw new Error('call-guard: discard(key, { force: true }) needs a reason (it is put in the resolved event)');
    if (opts?.storedHash !== undefined && (typeof opts.storedHash !== 'string' || !opts.storedHash)) throw new Error('call-guard: discard(key, { storedHash }) must be the non-empty storedHash of the result that was shown (I32); nothing is changed');
    const r = await lockForPerson(lockKeyOf(key), (held) => discardLocked(key, opts, held)); // I35: a moved-aside entry under its slot's lock
    if (r === BUSY) throw new Error('call-guard: another call or reconcile on this private state is running (this process or another tab); try again');
    return r;
  }
  async function discardLocked(key: string, opts: DiscardOptions | undefined, held: () => boolean): Promise<DiscardRecord | null> {
    const done = (rec: DiscardRecord) => { emit({ kind: 'resolved', ...rec }); return rec; };
    // I34: nothing is removed once the cross-process lock is lost
    const stillHeld = () => { if (!held()) throw new Error(`call-guard: ${LOST}; discard() removed nothing (I34). Nothing is changed`); };
    const seenId = opts?.id;
    let e: JournalEntry | null;
    try { e = await journal.get(key); }
    catch (err) {
      if (!(err instanceof JournalUnreadableError)) throw err;
      // I32: discard(key) without id is the way out for an unreadable entry; with an id, what was shown was a readable entry
      if (seenId !== undefined) throw new StaleDecisionError(key, { id: seenId }, {}, 'the journal entry that was shown (readable) cannot be read now');
      stillHeld();
      await journal.remove(key);
      return done({ key, action: 'discard', detail: `unreadable: ${why(err)}${opts?.reason ? `; reason: ${opts.reason}` : ''}` });
    }
    if (!e) return null;
    // I32: a readable entry goes only with the id that was shown
    if (seenId === undefined) throw new StaleDecisionError(key, {}, { id: e.id }, 'the entry is readable, and discard(key) without an id only removes an unreadable one; pass { id } of the entry that was shown');
    if (e.id !== seenId) throw new StaleDecisionError(key, { id: seenId }, { id: e.id }, `the journal entry of this private state is another call now (${e.id.slice(0, 8)}, shown: ${String(seenId).slice(0, 8)})`);
    // I27: another account's entry is that account's to settle. Only discard(key, { force: true, reason, allowOtherScope: true }) goes on, under its own rules below.
    // Fable F4 recommendation 3: force alone is not enough for another account's entry (a healthy entry of another account
    // that is also from another network would go); it also needs allowOtherScope: true, and then the rules below apply.
    if (otherScope(e, scope) && !(opts?.force && opts.allowOtherScope === true)) throw new Error(`call-guard: ${notOurs(e)}; reconcile() or resolve() it with a guard for that account${e.scope === undefined ? ' (a guard without scope)' : ''}${opts?.force ? ', or pass allowOtherScope: true with force and reason' : ''}. Nothing is changed`);
    // I32 (optional storedHash): the stored private state must still be the one shown
    const seenNow: Seen = { id: seenId, ...(opts?.storedHash !== undefined ? { storedHash: opts.storedHash } : {}) };
    let shownNow: string | undefined;
    if (opts?.storedHash !== undefined) {
      const st = await readStored(e, 'discard()');
      if (!st.ok) throw new Error(`call-guard: ${st.detail}. Nothing is changed`);
      shownNow = st.shown ?? st.hash; // I311
      if (shownNow !== opts.storedHash) throw new StaleDecisionError(key, seenNow, { id: e.id, storedHash: shownNow }, 'the stored private state changed since the decision was shown');
    }
    const chainNow = await identify();
    const here = chainNow.network;
    if (e.network && e.network !== here) {
      checkSeen(e, shownNow, seenNow, 'discard');
      stillHeld();
      await journal.remove(key, e.id); await freeCoins(e.id);
      return done({ key, action: 'discard', entry: entryInfo(e), detail: `written on another network (genesis ${e.network.slice(0, 12)}…)${opts?.reason ? `; reason: ${opts.reason}` : ''}` });
    }
    // I14 (B1): the same genesis, another instance of the network (block 1 differs, or came after the entry's TTL + margin)
    const elsewhere = otherOrigin(e, chainNow.origin, margin);
    if (elsewhere !== null) {
      checkSeen(e, shownNow, seenNow, 'discard');
      stillHeld();
      await journal.remove(key, e.id); await freeCoins(e.id);
      return done({ key, action: 'discard', entry: entryInfo(e), detail: `${elsewhere.replace(/: the network was re-created.*$/, '')}: a re-created network${opts?.reason ? `; reason: ${opts.reason}` : ''}` });
    }
    // ACCEPTANCE-RC3 #1: a refused call that landed: its marker goes when it is told, not as "cannot be settled"
    if (isLandedMark(e)) throw new Error(`call-guard: this call${e.refused ? ', which the wallet said it refused,' : ''} landed and its private state is saved: acknowledge(key, { id }) clears its entry once the user knows; nothing is changed`);
    // I37: a submitted entry of another ledger era is never dropped by reconcile(): force (with the checks below) is its way out
    // REPORT §2 아 (2026-12-22): so is one the indexer cannot settle because it has no block 1 below its head (its history
    // is not complete): was refused by every way out. Force needs the same as for another era (I38, checkForce).
    const broken = stuckReason(e);
    const stuck = broken ?? (!isPreSubmit(e) && eraOf(e) !== eraNow() ? `written for ledger era ${eraOf(e)}, this guard reads era ${eraNow()}: reconcile() never drops it (I37)` : null)
      ?? (!isPreSubmit(e) && chainNow.pruned ? `the indexer has no block 1 below its head (block ${String(chainNow.height ?? '?')}): its history is not complete, so reconcile() cannot settle this entry from it (I14)` : null);
    // I14: no block 1 is no proof of another instance (an indexer re-syncing from block 0 has none for the same chain)
    if (!stuck && e.origin && !chainNow.origin) throw new Error(`call-guard: cannot tell which instance of the network this is (${chainNow.origin === null ? 'the indexer has no block 1 yet: a network re-created a moment ago, or an indexer still syncing' : 'the chain reader gives no block 1'}), and this entry names the one it was made on; nothing is changed, try again`);
    if (!stuck) throw new Error('call-guard: entry is readable and from this network; use reconcile() or resolve()');
    if (!opts?.force) throw new Error(`call-guard: entry is readable and from this network; use reconcile() or resolve(). ${broken !== null ? `It can never be settled from the chain (${stuck})` : `It is not settled from the chain by this guard (${stuck})`}: only discard(key, { force: true, reason }) removes it, losing its candidate private state`);
    // I1 for force: if any id can be asked, the chain must answer and must not show it landed.
    let a: ChainAnswer | undefined;
    if (!isPreSubmit(e) && e.txIds?.some((t) => normTxId(t) === t)) {
      try { a = await chain.observe(e.txIds, overOf(e)); }
      catch (err) { throw new Error(`call-guard: cannot ask the chain about this entry's tx ids, so nothing is changed: ${why(err)}`); }
      if (e.network && a.network !== e.network) throw new Error('call-guard: the chain answer is not from this entry\'s network; nothing is changed');
      if (e.origin && a.origin?.hash !== e.origin && !(a.pruned && a.origin === null)) throw new Error('call-guard: the chain answer is not from the instance of the network this entry was made on (block 1 differs or is not given); nothing is changed');
      const s = a.found?.status;
      if (s === 'SucceedEntirely' || s === 'FailFallible') throw new Error(`call-guard: the chain shows this tx landed (${s}); use resolve(), not discard()`);
      // REPORT §2 아: removable only for an incomplete history; an answer with block 1 now is reconcile()'s to settle
      if (broken === null && eraOf(e) === eraNow() && !a.pruned) throw new Error('call-guard: the indexer now gives block 1 (its history is whole), so reconcile() settles this entry; nothing is changed');
      // I38 (FABLE-REVIEW-G must-fix 3): an entry only its era keeps from settling can still land until chain time passes
      // its TTL + margin; until then reconcile() settles it (stored across eras when it lands), and force is refused.
      if (broken === null && !(a.time instanceof Date && a.time.getTime() > Date.parse(e.ttl!) + margin)) throw new Error(`call-guard: this entry can still land (chain time ${isoOf(a.time) ?? 'unknown'} is not past its TTL + margin, ${settlesAfterOf(e)}); reconcile() settles it, nothing is changed`);
    }
    checkSeen(e, shownNow, seenNow, 'discard');
    checkForce(e, eraNow(), a, margin); // I38
    stillHeld();
    await journal.remove(key, e.id); await freeCoins(e.id);
    return done({ key, action: 'force-discard', entry: entryInfo(e), detail: `${stuck}; reason: ${opts.reason!.trim()}` });
  }

  /**
   * ACCEPTANCE-RC3 #1: the app told the user that a call the wallet refused landed after all (SettleResult.reason
   * 'refused-landed', shown by reconcile() / watch()), so its marker goes and the next call on this private state is not
   * stopped by it. I50: the same for a call that was cut off and landed ('landed-untold', holdUntold): the next press of the
   * same request is then sent. id: the entry that was shown (EntryInfo.id). Under the private state's lock, like the next callTx that
   * would take the marker itself, so of two tabs exactly one clears it. null: it is gone already (acknowledged or told by
   * another tab, or another call has the place). An entry that is not such a marker is refused, nothing changed: a
   * refused call that did not land yet is still being settled from the chain.
   * key: SettleResult.key, or the private state's own key (keyOf) when the refused call was moved aside out of it.
   * Call it when the person has seen it (a button, a closed notice), never from onChange by itself: that is as good as
   * no marker.
   */
  async function acknowledge(key: string, seen: { id: string }): Promise<AcknowledgeRecord | null> {
    if (typeof key !== 'string' || !key || !seen || typeof seen.id !== 'string' || !seen.id) throw new Error("call-guard: acknowledge(key, { id }) needs the key and entry.id of the 'refused-landed' or 'landed-untold' result that was shown; nothing is changed");
    const said = log.press(); // I322: the person knows since now, not since it is written down: what they press after this is a new wish, also when they press it at once
    const r = await lockForPerson(lockKeyOf(key), async (held): Promise<AcknowledgeRecord | null> => {
      let e = await journal.get(key);
      if (e?.id !== seen.id && !isSideKey(key)) e = await journal.get(sideKey(key, seen.id));
      if (!e || e.id !== seen.id) return null;
      if (otherScope(e, scope)) throw new Error(`call-guard: ${notOurs(e)}; acknowledge() it with a guard for that account${e.scope === undefined ? ' (a guard without scope)' : ''}. Nothing is changed`);
      if (!isLandedMark(e)) throw new Error(`call-guard: this call is not one that landed and waits to be told (phase ${e.phase}${e.refused ? ', refused, not seen landed yet' : ''}): there is nothing to acknowledge; reconcile() or watch() settles it. Nothing is changed`);
      log.told(e.id, said); const rm = await clearMark(e, held);
      if (rm && rm.journal !== 'removed') toldHere.add(e.id); // I500
      if (!rm) throw new Error(`call-guard: ${LOST}; acknowledge() did not clear this entry (I34)`);
      const rec: AcknowledgeRecord = { key: e.key, action: 'acknowledge', entry: entryInfo(e), journal: rm.journal };
      emit({ kind: 'resolved', ...rec, detail: `the user knows this ${e.refused ? 'refused ' : ''}call landed${rm.note}` });
      return rec;
    });
    if (r === BUSY) throw new Error('call-guard: another call or reconcile on this private state is running (this process or another tab); try again');
    return r;
  }

  /**
   * I54: a person stops the call `id` of slot `key` (EntryInfo of a 'stalled' or 'journal' event, or of pending()) while nothing
   * of it was handed over. The decision is journaled under the lock the hand-over needs too (stepOn), so exactly one of the
   * two happens, also when the call runs in another tab or process: cancelled: true means its transaction never goes, even
   * if the proof or the wallet's answer comes later; else the wallet has it, and only the chain says what becomes of it.
   * It never touches a call that was handed over. Afterwards the same request, or another, can be pressed at once (freed).
   * Rejects when the journal cannot be read or written and another tab or process runs the call (then nothing is claimed: ask again;
   * the guard that runs it needs no journal for this, I325), or for another account's call.
   */
  async function cancel(key: string, seen: { id: string }): Promise<CancelResult> {
    if (typeof key !== 'string' || !key || !seen || typeof seen.id !== 'string' || !seen.id) throw new Error("call-guard: cancel(key, { id }) needs the key and id of the entry that is waiting (the 'stalled' event's entry, or pending()); nothing is changed");
    const no = (reason: NonNullable<CancelResult['reason']>, detail: string): CancelResult => ({ cancelled: false, freed: false, reason, detail });
    const r = await deciding(key, async (): Promise<CancelResult | null> => {
      // I325: a call that this very guard is still building goes a step on only under this lock, and asks this guard as well as the journal (stepOn): what it says holds, also when the disk
      // takes or gives nothing. A call that waits for a proof that never comes could not be stopped at all then
      const mine = building.get(seen.id)?.entry; let s: JournalEntry | null;
      try { s = await journal.get(key); } catch (err) { if (!mine) throw err; halted.add(mine); return null; }
      if (s?.id !== seen.id || toldOf(s)) return stoppedHere.has(seen.id) ? null : no('gone', 'no such call is waiting to be sent: it has ended, or another one took its place; its own callTx says how it ended');
      if (otherScope(s, scope)) throw new Error(`call-guard: ${notOurs(s)}; cancel() it with a guard for that account. Nothing is changed`);
      if (s.cancelled) return null;
      if (!isPreSubmit(s)) return no('handed-over', 'too late to cancel: the wallet has been handed the transaction, so it may be on its way. Nothing was changed; the chain says what becomes of it');
      if (!s.mayCancel) return no('not-cancellable', 'whoever runs this call would not ask before sending it (open()): close or reload that page to stop it. Nothing was changed');
      try { await update(s, { cancelled: iso() }); } catch (err) { if (!mine) throw err; }
      if (mine) halted.add(mine); return null;
    });
    if (r === BUSY) return no('busy', 'the call is being decided on at this moment; nothing was changed, try again');
    if (r) return r;
    stoppedHere.add(seen.id); if (stoppedHere.size > 256) stoppedHere.delete(stoppedHere.values().next().value!);
    building.get(seen.id)?.stop();
    // Whoever runs it lets go: this guard's own call right away, another tab's once it looks at the journal again (pollMs)
    // (it did, too, when another call has the slot by now)
    const letGo = async () => !(await callRunning(key)) || await journal.get(key).then((s) => s !== null && s.id !== seen.id, () => false);
    let freed = false;
    for (const end = clock.mono() + LET_GO_MS; !(freed = await letGo()) && clock.mono() < end;) await clock.sleep(10);
    // The call had died before it was cancelled, or could not remove its own entry: it goes here, as any never-sent one
    if (freed) await withLock(key, async () => { const s = await journal.get(key); if (s?.id === seen.id && s.cancelled) { await journal.remove(key, seen.id); await freeCoins(seen.id); } }).catch(() => {});
    return { cancelled: true, freed, detail: freed ? 'cancelled: nothing of this call was handed over, and nothing will be' : 'cancelled: nothing of this call was handed over, and nothing will be; but the tab or process that runs it has not let go yet, so the next call on this private state is refused until it does (or is closed)' };
  }

  /**
   * B7: open a journal entry for a call this guard does not submit itself: a midnight-js beforeSubmit hook (#1746) that
   * knows the finalized tx, or portable carrying an entry to another device (CONTRACTS 3.7). Call it BEFORE the bytes
   * go to the node; if it throws, do not submit (nothing was journaled: a NotSentError, wasNotSent true). The entry is
   * written as callTx writes its own (I3, I4, I6, I21, I26, I27, I28, I37 era, network, owner) in phase 'submitting' (or
   * 'submitted' for a carried entry), so reconcile(), watch() and a later callTx settle it exactly as one of callTx's.
   * prevHash: the stored state the call was built on (prevPrivateState hashed, or prevHash as carried); for phase
   * 'submitted' one of them is required (I42 ③); for 'submitting' without either, the stored state now (then a write
   * between building and open() is not seen). I2 is enforced when it settles.
   * id: keep a carried entry's id; if the slot already holds that id with the same call (I42 ①: sent phase, every tx
   * id, TTL, candidate hash, era, network, and the starting state when given), nothing is written (opened: false).
   * The same id with different content is another call (B1 below).
   * era: a carried entry's ledger era (default this guard's).
   * An earlier call's entry in the slot is settled first, as in callTx (B1).
   */
  async function open(spec: OpenSpec): Promise<OpenRecord> {
    const past: Past = { pressed: log.press() };
    /** I893: who called open() hears of it by this answer, as after callTx: the next press of that request goes. Nobody hears by one that is carried here ('submitted'), nor of what the answer does not name. */
    const names = (x?: SettleResult) => { const id = x?.entry?.id; if (id === undefined || spec?.phase === 'submitted' || !past.says?.includes(id)) return; log.told(id); if (past.stays?.includes(id)) toldHere.add(id); };
    try {
      if (!spec || typeof spec !== 'object') throw new Error('call-guard: open(spec) needs { contractAddress, privateStateId, circuitId, txIds, ttl, nextPrivateState }');
      const { circuitId } = spec, contractAddress = addressOf(spec.contractAddress) /* I730 */, privateStateId = idOf(spec, 'open()'), none = privateStateId === '';
      if (none && ((spec.nextPrivateState ?? undefined) !== undefined || (spec.prevPrivateState ?? undefined) !== undefined || spec.prevHash !== undefined)) throw new PrivateStateIdMissingError(String(circuitId).slice(0, 40)); // I56
      for (const [k, v] of [['contractAddress', contractAddress], ['circuitId', circuitId]] as const) if (typeof v !== 'string' || !v) throw new Error(`call-guard: open() needs ${k} (a non-empty string); nothing journaled, do not submit`);
      const phase = spec.phase ?? 'submitting';
      if (phase !== 'submitting' && phase !== 'submitted') throw new Error(`call-guard: open({ phase }) is 'submitting' (default) or 'submitted', not ${String(phase).slice(0, 20)}`);
      // I21: hex ids only (0x stripped), at least one; I10 / I4: a TTL the chain time can be compared with
      const ids = Array.isArray(spec.txIds) ? spec.txIds.map(normTxId) : [];
      if (!ids.length || ids.some((t) => t === null)) throw new Error('call-guard: open() needs txIds: every identifier of the finalized tx, hex; nothing journaled, do not submit');
      const ttlMs = spec.ttl instanceof Date ? spec.ttl.getTime() : typeof spec.ttl === 'number' ? spec.ttl : typeof spec.ttl === 'string' ? Date.parse(spec.ttl) : NaN;
      if (!Number.isFinite(ttlMs)) throw new Error('call-guard: open() needs the tx TTL (a Date, epoch ms or ISO string), so a missing tx can ever be dropped; nothing journaled, do not submit');
      // I42 ④ (FABLE-REVIEW-G recommendation 1): epoch MILLISECONDS. A TTL before 2001-09-09 is seconds read as ms (1970):
      // the first reconcile() would drop the entry before the tx could land. Refused, never multiplied (no guessing).
      if (ttlMs < 1e12) throw new Error(`call-guard: open({ ttl }) ${new Date(ttlMs).toISOString()} is before 2001-09-09: a TTL in seconds read as milliseconds? Pass epoch milliseconds (new Date(seconds * 1000)); nothing journaled, do not submit`);
      if (spec.prevHash !== undefined && 'prevPrivateState' in spec) throw new Error('call-guard: open() takes prevPrivateState or prevHash, not both');
      if (spec.prevHash !== undefined && (typeof spec.prevHash !== 'string' || !spec.prevHash)) throw new Error('call-guard: open({ prevHash }) must be a non-empty string (stateHash of the state the call was built on)');
      if (spec.id !== undefined && (typeof spec.id !== 'string' || !spec.id)) throw new Error('call-guard: open({ id }) must be a non-empty string');
      // I42 ③ (FABLE-REVIEW-G must-fix 2): a carried, already sent call states the state it was built on. "The stored state
      // now" as its base would make I2 void for it: a newer stored state would be overwritten by its older candidate.
      if (!none && phase === 'submitted' && spec.prevHash === undefined && !('prevPrivateState' in spec)) throw new Error("call-guard: open({ phase: 'submitted' }) needs prevHash or prevPrivateState (the state the carried call was built on, EntryInfo.prevHash); nothing journaled");
      if (spec.era !== undefined && (typeof spec.era !== 'string' || !spec.era)) throw new Error('call-guard: open({ era }) must be a non-empty string (the ledger era the call was built for, EntryInfo.era)');
      const era = spec.era ?? eraNow();
      assertJournalable(spec.nextPrivateState, 'open({ nextPrivateState })'); // I26
      if ('prevPrivateState' in spec) assertJournalable(spec.prevPrivateState, 'open({ prevPrivateState })');
      // I313: as they are now, whatever the app does to them while this waits for a lock or the chain
      const nextState = none ? undefined : decode(encode(spec.nextPrivateState)), prevGiven = 'prevPrivateState' in spec ? stateHash(spec.prevPrivateState) : undefined;
      if (spec.args !== undefined && !Array.isArray(spec.args)) throw new Error('call-guard: open({ args }) must be the list of the circuit\'s arguments; nothing journaled, do not submit');
      // I144: a carried entry stays the request it was, made when it was made
      if ((spec.req !== undefined || spec.createdAt !== undefined) && phase !== 'submitted') throw new Error("call-guard: open({ req, createdAt }) are for a carried entry (phase: 'submitted'); nothing journaled, do not submit");
      if (spec.req !== undefined && (spec.args !== undefined || spec.requestId !== undefined || !isFingerprint(spec.req))) throw new Error('call-guard: open({ req }) must be the fingerprint of a journal entry, and not together with args; nothing journaled');
      if (spec.createdAt !== undefined && (typeof spec.createdAt !== 'string' || !Number.isFinite(Date.parse(spec.createdAt)))) throw new Error('call-guard: open({ createdAt }) must be an ISO time; nothing journaled');
      if (spec.since !== undefined && (phase !== 'submitted' || !isSince(spec.since))) throw new Error("call-guard: open({ since }) is for a carried entry (phase: 'submitted'): the height of the chain before its transaction was made, or an ISO time; nothing journaled"); // I751
      // I151: S8's marks travel with a carried entry, or its double landing would pass in silence on the other device
      const { refused, refusedBy, taken, aside: beside, passedRefused: wentPast } = spec;
      if (taken !== undefined && (taken !== true || refused === undefined || refusedBy !== undefined)) throw new Error('call-guard: open({ taken }) is only for a call the wallet refused; nothing journaled');
      if ((refused !== undefined || refusedBy !== undefined || beside !== undefined || wentPast !== undefined) && (phase !== 'submitted' || spec.id === undefined)) throw new Error("call-guard: open({ refused, refusedBy, aside, passedRefused }) are for a carried entry (phase: 'submitted', with its id); nothing journaled, do not submit");
      if (refused !== undefined && !validTtl(refused)) throw new Error('call-guard: open({ refused }) must be the ISO time of the refusal; nothing journaled');
      if ((refusedBy !== undefined && (refusedBy !== 'node' || refused === undefined)) || (beside !== undefined && (refused === undefined || typeof beside !== 'object' || beside === null || (beside.passedBy !== undefined && (typeof beside.passedBy !== 'string' || !beside.passedBy))))) throw new Error('call-guard: open({ refusedBy, aside }) are only for a refused call; nothing journaled');
      if (wentPast !== undefined && (!Array.isArray(wentPast) || wentPast.some((x) => typeof x !== 'string' || !x))) throw new Error('call-guard: open({ passedRefused }) must be a list of entry ids; nothing journaled');
      if (spec.tx !== undefined && (phase !== 'submitted' || spec.id === undefined || refused !== undefined || typeof spec.tx !== 'string' || !/^(?:[0-9a-f]{2})+$/.test(spec.tx))) throw new Error("call-guard: open({ tx }) is the hex of a carried call's bytes (phase: 'submitted', with its id, not refused); nothing journaled"); // I152
      if (spec.fallibleIn !== undefined && (!Array.isArray(spec.fallibleIn) || spec.fallibleIn.some((x) => !Number.isSafeInteger(x) || x < 1))) throw new Error('call-guard: open({ fallibleIn }) must be a list of segment ids; nothing journaled');
      // I50: no args given: the request is not known. A carried entry ('submitted') is not a new send: nothing is held for it
      const bad = badRequestId(spec.requestId); if (bad) throw new Error(`call-guard: open(): ${bad}; nothing journaled, do not submit`);
      const known: Request = spec.args === undefined && spec.requestId === undefined ? { circuitId, text: null } : requestOf(circuitId, spec.args, spec.requestId);
      if (spec.slot !== undefined && (!none || phase !== 'submitted' || spec.id === undefined || spec.args !== undefined || spec.requestId !== undefined || typeof spec.slot !== 'string' || !/^[0-9a-f]{64}$/.test(spec.slot))) throw new Error("call-guard: open({ slot }) is the slot key of a carried call without private state (phase: 'submitted', with its id, without args); nothing journaled");
      const key = spec.slot ?? await slotOf(contractAddress, privateStateId, known, scope);
      const next = phase === 'submitting' ? known : null, req = spec.req ?? fingerprint(known);
      const opening = async (held: () => boolean): Promise<OpenRecord | 'wait'> => {
        const began = clock.mono();
        const hereAt = clock.mono(), here = await identifyIn(past, next); // I14: no indexer (or one without block 1 below its head), no entry
        const network = here.network, origin = originField(here).origin;
        const acct = await scopeHere('when open() starts', phase === 'submitting' ? 'hand-over' : 'store'); // I28 (a new send goes right after this)
        if (!acct.ok) throw new NotSentError(`call-guard: ${acct.detail.replace(/: nothing read or written, journal entry kept.*$/, '')}; nothing journaled, do not submit`);
        if (none) await allReadable(); else await storeNetwork(); // as callTx: a store of another network journals nothing, so the app sends nothing
        let prevHash = none ? NO_STATE : spec.prevHash;
        if (prevHash === undefined && prevGiven !== undefined) prevHash = prevGiven;
        if (prevHash === undefined) { const st = await readStored({ contractAddress, privateStateId } as JournalEntry, 'open()'); if (!st.ok) throw new NotSentError(`call-guard: ${st.detail}; nothing journaled, do not submit`); if (st.outOfRange) throw st.outOfRange; prevHash = st.hash; }
        const ttl = new Date(ttlMs).toISOString();
        const entry: JournalEntry = {
          key, id: spec.id ?? globalThis.crypto.randomUUID(), contractAddress, privateStateId, circuitId, phase, network, ...(origin !== undefined ? { origin } : {}),
          ...(scope !== undefined ? { scope } : {}), era, owner: live.me(), prevHash, nextHash: stateHash(nextState),
          ...(none ? {} : { nextPrivateState: nextState }), txIds: ids as string[], ttl, ...(req !== undefined ? { req } : {}), ...(spec.result !== undefined ? { result: takeResult(spec.result) } : {}),
          ...(spec.fallibleIn?.length ? { fallibleIn: [...spec.fallibleIn] } : {}), ...(refused !== undefined ? { refused: new Date(refused).toISOString(), ...(refusedBy ? { refusedBy } : {}), ...(taken ? { noResend: new Date(refused).toISOString() } : {}) } : {}), ...(wentPast?.length ? { passedRefused: [...wentPast] } : {}), ...(spec.tx !== undefined ? { carriedTx: spec.tx } : {}),
          createdAt: spec.createdAt !== undefined ? new Date(spec.createdAt).toISOString() : iso(), updatedAt: iso(),
          ...(phase === 'submitted' && validTtl(spec.pressedAt) ? { pressedAt: new Date(spec.pressedAt!).toISOString() } : {}), // I372
          ...(phase === 'submitting' && Number.isSafeInteger(here.height) ? { since: here.height } : {}), // I250: it goes after this moment, whatever the clock of this device says
          ...(phase === 'submitted' && spec.since !== undefined ? { since: spec.since } : phase === 'submitted' && spec.createdAt === undefined ? { since: new Date(Math.min(Date.parse(ttl), Date.now()) - 2 * 3_600_000).toISOString() } : {}), // I250: it went at a time nobody named
        };
        if (none && next) await bringHere(key, contractAddress, next, held);
        await legacyBlocks(contractAddress, privateStateId, next, known);
        // I42 ① (FABLE-REVIEW-G must-fix 1): the slot already holds THIS call only if its content is this call's too: an
        // entry with the same id but other tx ids, TTL, candidate, era, network or (given) starting state is another call,
        // and taking it as this one would let this call's tx go out with no entry watching it.
        const given = none || spec.prevHash !== undefined || 'prevPrivateState' in spec;
        const want = { id: entry.id, txIds: entry.txIds!, ttl, nextHash: entry.nextHash!, era, ...(given ? { prevHash } : {}) };
        const same = (other: JournalEntry) => spec.id !== undefined && other.id === spec.id && !isPreSubmit(other)
          && (phase === 'submitted' ? !!other.txIds?.length && (entry.txIds!.every((t) => other.txIds!.includes(t)) || other.txIds.every((t) => entry.txIds!.includes(t))) : entry.txIds!.every((t) => other.txIds?.includes(t)) && other.ttl === ttl) && other.nextHash === entry.nextHash
          && eraOf(other) === era && (other.network === undefined || other.network === network) && (other.origin === undefined || other.origin === origin) && (!given || other.prevHash === prevHash);
        /**
         * I900: this very call is journaled here already, and the device it came from heard more of it since (whoever paid moved its time, or gave it one more name): until the later of the two,
         * under any of its names, it can land. Nothing else of the entry changes; the bytes that came with it keep their own time (I510).
         */
        const learn = async (cur: JournalEntry): Promise<JournalEntry> => {
          if (phase !== 'submitted' || isLandedMark(cur)) return cur;
          const later = !cur.tx && Date.parse(ttl) > Date.parse(cur.ttl!), more = entry.txIds!.filter((t) => !cur.txIds!.includes(t)); if (!later && !more.length) return cur;
          if (!held()) throw new PendingCallError(cur, `${LOST}; nothing journaled (I34)`);
          await update(cur, { ...(more.length ? { txIds: [...cur.txIds!, ...more] } : {}), ...(later ? { ttl, ...(cur.carriedTx && !cur.txTtl ? { txTtl: cur.ttl } : {}) } : {}) });
          return (await journal.get(cur.key)) ?? cur;
        };
        // An entry with this id that stepped aside (I50): this very call, landed (nothing to write), or another call: one id names one
        // call here (it is the place an entry is moved aside to), so a second one under it would be lost with the first
        const twin = spec.id === undefined ? null : await journal.get(sideKey(key, entry.id));
        if (twin && same(twin)) return { key: twin.key, entry: entryInfo(await learn(twin)), opened: false };
        const other = twin ?? (spec.id === undefined ? null : await journal.get(key).then((c) => (c?.id === entry.id && !same(c) ? c : null)));
        if (other && (twin || isUntoldMark(other))) throw new NotSentError(`call-guard: open({ id }): another call with this id is still in the journal (${other.landed ? `landed, seen ${other.landed}, not acknowledged yet` : other.phase}); give this one its own id. Nothing journaled, do not submit`);
        if (beside !== undefined) { // I151: beside the slot, as moveAside() left it on its own device
          const side: JournalEntry = { ...entry, key: sideKey(key, entry.id), slot: key, ...(beside.passedBy ? { passedBy: beside.passedBy } : {}) };
          // what is in the slot must be nothing, a marker, or the call that went past this one: any other would not know of it, nor
          // this one of that, and both could land in silence
          const inSlot = await journal.get(key);
          if (inSlot?.id === entry.id) throw new NotSentError('call-guard: open({ aside }): this very call is still in its slot here; reconcile() first. Nothing journaled');
          if (inSlot && inSlot.landed === undefined && inSlot.id !== beside.passedBy && !inSlot.passedRefused?.includes(entry.id)) throw new NotSentError('call-guard: open({ aside }): another call of this device is in the slot; reconcile() first. Nothing journaled');
          if (!held()) throw new PendingCallError(entry, `${LOST}; nothing journaled (I34)`);
          if (!(await journal.create(side)) || (await journal.get(side.key))?.id !== entry.id) throw new NotSentError('call-guard: open({ aside }): the place beside the slot holds another entry. Nothing journaled');
          emit({ kind: 'journal', entry: entryInfo(side) });
          return { key: side.key, entry: entryInfo(side), opened: true };
        }
        // I35 (REPORT §1): a new submit next ('submitting'): the calls the wallet refused earlier here are asked first
        const aside = next ? await checkAside(key, held, entry, next, past) : [];
        const took = await takeSlot(entry, held, past, next, same, aside);
        if (took === 'wait') return 'wait';
        if (took === 'same') {
          const was = await journal.get(key), cur = was && await learn(was);
          checkOpened(cur, phase === 'submitted' && cur ? { ...want, ttl: cur.ttl!, ...(isLandedMark(cur) ? { txIds: cur.txIds! } : {}) } : want); // I42 ① (I900: the later time of the two)
          if (phase === 'submitted' && !isLandedMark(cur!) && !cur!.tx) invariant(Date.parse(cur!.ttl!) >= Date.parse(ttl), 'I900', 'open() returns, but the journal entry is given up sooner than the call it was given can land');
          return { key, entry: entryInfo(cur!), opened: false };
        }
        // I3 / I4 / I21 as before callTx's submit: the DURABLE entry is this call, with every id and the TTL
        let durable: JournalEntry | null;
        try { durable = await journal.get(key); }
        catch (err) { // nothing was sent (the caller is told not to submit): its own entry goes, while this process holds the key (I34, I20)
          if (held()) await journal.remove(key, entry.id).catch(() => {});
          throw err;
        }
        invariant(durable?.id === entry.id && durable.phase === phase, 'I3', `open(): no durable ${phase} entry for this call`);
        checkSubmittable({ ...durable, phase: 'submitting' }, entry.id, entry.txIds!, ttl);
        checkOpened(durable, { ...want, prevHash }); // I42 ①: the entry just written is exactly this call
        // I35 (S8): the app sends next: the refused calls still open beside it are marked as passed, then this call
        // journals them (passedRefused). A write that fails: its own entry goes (nothing was sent), do not submit.
        if (next) {
          try {
            const open = aside.length ? await recheckAside(aside, held, entry, began, next, past) : [], passed = open.length ? await markPassed(open, entry, held) : []; // RC3 #2: its settling window first
            if (passed.length) await update(entry, { passedRefused: passed });
            await checkUntold(key, entry, next, open); // I50, I174
            if (none) await checkBrought(key, contractAddress, next);
            // I199: it waited for an earlier call or a refused one: the account that approved is asked for again, last of all
            if (clock.mono() - began > LOOK_MS) {
              const chainStill = stillThere(() => identify(), here, () => {}, clock.mono, hereAt); await chainStill.still().finally(chainStill.end); // I330
              const now = await scopeHere('right before the app sends', 'hand-over'); if (!now.ok) throw otherAccount(now, 'do not submit');
            }
          } catch (err) {
            // Also for an InvariantError (e.g. saving the refused call that landed failed, I5): nothing was sent, so as in callTx
            // only this call's own entry goes, or it would be watched to its TTL as if it had been (I20)
            if (held()) await journal.remove(key, entry.id).catch(() => {});
            throw err instanceof NotSentError || err instanceof InvariantError || err instanceof PendingCallError ? err : new NotSentError(`call-guard: this call could not journal the refused calls it goes past (${why(err)}); its entry was removed, do not submit`, { cause: err });
          }
        } else if (refused === undefined) { // I35 8: a call that was sent elsewhere went past them as well: if both land, a person hears that it was twice
          try {
            const beside = (await journal.list()).entries.filter((s) => isSideKey(s.key) && lockKeyOf(s.key) === key && s.id !== entry.id && s.landed === undefined && !!s.refused && !wentPast?.includes(s.id)).map((s) => s.key);
            const passed = beside.length ? await markPassed(beside, entry, held) : []; if (passed.length) await update(entry, { passedRefused: [...(wentPast ?? []), ...passed] });
          } catch (err) {
            if (held()) await journal.remove(key, entry.id).catch(() => {});
            throw err instanceof InvariantError ? err : new NotSentError(`call-guard: open(): the refused calls beside this one could not be marked (${why(err)}); nothing of this call is journaled, call open() again`, { cause: err });
          }
        }
        emit({ kind: 'journal', entry: entryInfo(entry) });
        if (phase === 'submitting') emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });
        return { key, entry: entryInfo(entry), opened: true, ...(past.earlier ? { earlier: past.earlier } : {}) };
      };
      const r = await callLock(key, async (_held, end): Promise<OpenRecord | typeof BUSY> => { // I49: as callTx, up to where the app sends
        for (;;) {
          const x = await whenFree(key, opening, undefined, past.wait ? endIn(past) : end);
          if (x === BUSY) { const open = await stillOpen(past, next); if (open) throw open; }
          if (x !== 'wait') return x;
          await waitAgain(past, next);
        }
      });
      if (r === BUSY) throw new PendingCallError(UNKNOWN_CALL, 'another call or reconcile on this private state is running (this process, another process or another tab); nothing journaled, do not submit');
      names(r.earlier); return r;
    } catch (err) { if (err instanceof PendingCallError) names(err.settled); throw notSent(err); }
  }

  /**
   * B2: the same handle midnight-js findDeployedContract / deployContract returned, with callTx guarded:
   * guard.wrap(deployed, { privateStateId }).callTx.vote(a, b) runs guard.callTx({ compiledContract, contractAddress,
   * privateStateId, circuitId: 'vote', args: [a, b] }) and resolves to its CallResult (result / private / public as the
   * SDK's finalized call data, plus journal and cleanup). privateStateId is the one given to findDeployedContract (the
   * handle does not expose it); none was given: wrap(deployed) (I56). A transaction context (several calls in one tx) is refused, nothing sent.
   * I43: the handle's ledger era (deployed.era, midnight-js 6: 'v8' | 'v9') must be this guard's: a v8 handle uses another
   * call interface and its calls would be journaled under the wrong era, so wrap() refuses it at once. circuitIds: the
   * circuitIds given to findDeployedContract. The handle's own callTx refuses the circuits it did not check, but wrap()
   * never calls the handle's functions, so that refusal is not seen here: pass the same circuitIds and the other circuits
   * are refused (NotSentError, nothing journaled). Without it every circuit on the handle is guarded.
   * additionalCoinEncPublicKeyMappings: as in midnight-js's call options, for circuits that pay a shielded coin to somebody
   * else. It is no part of "the same request" (circuit and arguments): the same payment with another key is still one payment.
   * requestId (I230), patchState (I231), providers (I233): as in callTx, for every call of this handle.
   */
  function wrap<T extends { callTx: Record<string, unknown>; contractAddress?: string; compiledContract?: unknown; deployTxData?: any; era?: unknown }>(deployed: T, o: { privateStateId?: string; circuitIds?: readonly string[]; additionalCoinEncPublicKeyMappings?: ReadonlyMap<string, string>; requestId?: string; patchState?: PatchState; providers?: ContractProviders; /** @internal ./start (I322): when the press that calls now began. */ pressed?: () => Press | undefined } = {}): Omit<T, 'callTx'> & { callTx: Record<keyof T['callTx'], (...args: any[]) => Promise<CallResult>> } {
    if (!deployed || typeof deployed !== 'object' || !deployed.callTx || typeof deployed.callTx !== 'object') throw new Error('call-guard: wrap(deployed) needs the handle findDeployedContract / deployContract returned (with callTx)');
    if (!o || typeof o !== 'object') throw new Error('call-guard: wrap(deployed, { privateStateId }) needs the privateStateId given to findDeployedContract ({} when none was: a contract without private state, I56)');
    const psid = idOf(o, 'wrap');
    const contractAddress = deployed.contractAddress ?? deployed.deployTxData?.public?.contractAddress;
    if (typeof contractAddress !== 'string' || !contractAddress) throw new Error('call-guard: wrap(deployed) found no contractAddress on the handle');
    // I43 (FABLE-REVIEW-G recommendation 3): one era: the handle's (when it names one) is the guard's
    if (deployed.era !== undefined && deployed.era !== eraNow()) throw new Error(`call-guard: wrap(deployed) got a handle of ledger era ${String(deployed.era).slice(0, 12)}, but this guard builds and reads era ${eraNow()}; nothing wrapped (use a guard for that era, or the handle as it is)`);
    const declared = Object.keys(deployed.callTx);
    let checked: Set<string> | null = null;
    if (o.circuitIds !== undefined) {
      if (!Array.isArray(o.circuitIds) || !o.circuitIds.length || o.circuitIds.some((c) => typeof c !== 'string' || !declared.includes(c))) throw new Error(`call-guard: wrap(deployed, { circuitIds }) must name at least one circuit of the handle (${declared.slice(0, 8).join(', ')}), as given to findDeployedContract`);
      checked = new Set(o.circuitIds);
    }
    const compiledContract = deployed.compiledContract, keys = o.additionalCoinEncPublicKeyMappings;
    if (keys !== undefined && !(keys instanceof Map)) throw new Error('call-guard: wrap(deployed, { additionalCoinEncPublicKeyMappings }) must be a Map (coin public key -> encryption public key)');
    const given = { ...(keys === undefined ? {} : { additionalCoinEncPublicKeyMappings: new Map(keys) }), ...(o.requestId === undefined ? {} : { requestId: o.requestId }), ...(o.patchState === undefined ? {} : { patchState: o.patchState }), ...(o.providers === undefined ? {} : { providers: o.providers }) };
    const callTxs: Record<string, (...args: any[]) => Promise<CallResult>> = {};
    for (const circuitId of declared) {
      callTxs[circuitId] = async (...args: any[]) => {
        if (checked && !checked.has(circuitId)) throw new NotSentError(`call-guard: circuit '${circuitId}' was not checked when this contract was found (wrap circuitIds); nothing was sent. Find it again with '${circuitId}' in circuitIds`);
        const a0 = args[0] as { getAdditionalMappings?: unknown; getLastUnsubmittedCallTxDataToTransact?: unknown } | undefined;
        if (a0 && typeof a0 === 'object' && (typeof a0.getAdditionalMappings === 'function' || typeof a0.getLastUnsubmittedCallTxDataToTransact === 'function')) {
          throw new NotSentError(`call-guard: callTx.${circuitId}(txCtx, ...) (several calls in one transaction) is not guarded; nothing was sent. Use batch() for that, or call the circuits one at a time`);
        }
        return callTx({ compiledContract, contractAddress, ...(psid !== '' ? { privateStateId: psid } : {}), circuitId, ...given, ...((p) => (p ? { pressed: p } : {}))(o.pressed?.()), ...(args.length ? { args } : {}) });
      };
    }
    return { ...deployed, callTx: Object.freeze(callTxs) } as any;
  }

  /**
   * I130: several calls on one contract and one private state in one transaction (midnight-js withContractScopedTransaction),
   * guarded as one call: one journal entry, one candidate state, and "the same request" is the same circuits with the same
   * arguments in the same order. result: what each circuit returned, in order. The arguments are fixed before anything runs.
   */
  async function batch(options: { calls: readonly BatchCall[]; [k: string]: any }): Promise<CallResult> {
    checkBatch(options?.calls);
    const calls = options.calls.map((c) => ({ circuitId: c.circuitId, args: asPressed([...(c.args ?? [])]) })); // I313
    return callTx({ ...options, calls, circuitId: batchName(calls), args: batchArgs(calls) } as unknown as CallOptions);
  }

  /** Read-only: what is journaled right now (sanitized copies, I25; the raw store is the caller's own JournalStore). */
  const pending = async () => { const l = await journal.list(); return { entries: l.entries.filter((e) => !toldOf(e)).map(entryInfo), unreadable: l.unreadable }; };
  /** @internal ./start (I206): given what callTx / batch gave or threw, takes the markers out that it told of; null: there are none. A look that finds one first does it too. mark: one the caller itself tells of now. */
  const told = (x: unknown, mark?: { key: string; id: string }): ((() => Promise<void>) & { ids: string[] }) | null => {
    if (mark) toldHere.add(mark.id);
    const l = mark ? [mark] : typeof x === 'object' && x !== null ? owed.get(x) : undefined; if (!l) return null;
    for (const { id } of l) log.told(id); // I322
    return Object.assign(async () => {
      for (const { key, id } of l) {
        for (const k of [key, sideKey(lockKeyOf(key), id)]) { const e = await glance(k); if (e?.id === id && toldOf(e)) await log.keep(e).catch(() => {}); } // (I322: written before the lock is asked for: a press of another tab that finds it taken is turned away)
        const gone = await retake(lockKeyOf(key), async (held) => { for (const k of [key, sideKey(lockKeyOf(key), id)]) { const e = await journal.get(k); if (e?.id === id && toldOf(e)) return !!await clearMark(e, held); } return true; }).catch(() => false);
        if (gone !== true) poke('busy');
      }
    }, { ids: l.map((x) => x.id) });
  };

  return { callTx, batch, cancel, circuitResult, reconcile, resolve, discard, acknowledge, pending, watch, wrap, open, /** @internal ./start (I473) */ decided, /** @internal */ sendOn, /** @internal */ quiet, /** @internal */ told, /** @internal */ toldOf, /** @internal ./start (I505): when it is now, for what is compared with heads that come later (ms; I515: never too early). */ chainAt: () => Date.parse(onChain.at()), /** @internal ./start (I440): until when the press that threw this may still ask the network (performance.now()); undefined: it did not wait. */ until: (error: unknown): number | undefined => (typeof error === 'object' && error !== null ? untilOf.get(error) : undefined) };
}
