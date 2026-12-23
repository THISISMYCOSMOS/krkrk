// Journal types shared by every store and by the guard. No node: or browser APIs.
import { NotSentError } from './errors.ts';
export type Phase =
  | 'reserved'    // slot taken, nothing built yet: safe to drop once the owner is gone
  | 'built'       // unproven tx built, nothing sent: safe to drop once the owner is gone
  | 'submitting'  // tx ids and TTL known, handed to the node (it may or may not have arrived): only the chain decides
  | 'submitted';  // node accepted it: only the chain decides

export interface Owner { pid: number; host: string; run: string }

/**
 * Why a settle ended where it did: SettleResult.reason, CallNotStoredError.reason and the 'settled' event's reason
 * (asked for by the ui lane, CONTRACTS 5.1: a screen must tell apart outcomes that share a name without parsing `detail`).
 * Machine-readable and stable; `detail` stays the human text and may change wording. Absent where the outcome has one
 * meaning only (stored except 'refused-landed', busy, foreign, unreadable; conflict except 'double-landing') and on 'offline' from a chain or store that did not answer.
 *  - 'fail-entirely-until-ttl' (pending): the chain recorded the tx as FailEntirely. That leaves no replay protection, so
 *    the same bytes can still land until chain time passes TTL + ttlMarginMs (settlesAfter): kept until then, NOT a final
 *    failure yet (no new request: wasNotSent is false). Becomes 'fail-entirely' (dropped) after that, or 'stored'.
 *  - 'not-on-chain' (pending): none of its ids is on chain yet and chain time is before TTL + margin.
 *  - 'refused-until-ttl' (pending, I35 REPORT §1): the wallet said it refused to send this call (JournalEntry.refused)
 *    and none of its ids is on chain yet. Kept and asked again until chain time passes TTL + margin (a wallet that relayed
 *    before refusing would show it landing), but it does NOT block the next call on this private state: that call moves it
 *    aside (JournalEntry.slot) and asks the chain about its ids first and again right before its own bytes go.
 *  - 'refused-landed' (stored, I35 ACCEPTANCE-RC3 #1): a call the wallet refused landed after all (it was relayed before the
 *    refusal). Its private state is saved; its entry stays (journal 'kept', JournalEntry.landed) until the app acknowledges
 *    it (guard.acknowledge(key, { id })) or the next callTx / open() on this private state is stopped by it once
 *    (RefusedCallLandedError). Tell the user it is done: they were told "refused", and a second press would do it twice.
 *  - 'resent' (pending, I47 T3-RESULT): none of its ids was on chain before TTL, so the journaled bytes were sent again,
 *    exactly as they were (same tx ids, never rebuilt or re-proved); not on chain yet within the wait.
 *  - 'no-wallet-answer' (pending, I49; only from callTx): the wallet was handed the bytes and has not answered within
 *    waitMs, and none of its ids is on chain yet. Nothing is known about the bytes: they may be on their way, or the wallet
 *    may still be asking the person. Settled from the chain like any sent call; reconcile() then says 'not-on-chain'.
 *  - 'double-landing' (conflict, I35 S8): a call the wallet refused and a later call on the same private state that went
 *    while it was still open (JournalEntry.passedBy / passedRefused) both started from one stored state; this one landed,
 *    and the stored state may already hold the other's change (even when the two candidates are equal), or the other may
 *    still land. Never saved or "already saved" by itself: a person decides (resolve) which one the device keeps.
 *  - 'fail-entirely' (dropped): FailEntirely and chain time past TTL + margin: final, nothing changed.
 *  - 'expired' (dropped): none of its ids on chain and chain time past TTL + margin: it can no longer land.
 *  - 'never-sent' (dropped): a pre-submit entry whose call is gone: nothing was handed to the node.
 *  - 'fail-fallible' (undecidable): landed partly (FailFallible): resolve() decides.
 *  - 'cross-era' (undecidable, I37): it would have been dropped, but the answer was read by another ledger era's code:
 *    discard(key, { id, force: true, reason }) once sure (allowed exactly then, I38).
 *  - 'no-tx-ids-or-ttl' (undecidable): submitted without tx ids or a parseable TTL (a damaged entry, I21): discard with force.
 *  - 'not-looked-at' (offline, I40): reconcile({ deadlineMs, signal }) stopped before this entry: nothing was read or
 *    written for it (journal 'unknown'); reconcile() again.
 *  - 'invariant' (offline): a runtime invariant check (InvariantError) stopped this entry's settle before anything further
 *    changed; also sent as a 'warning' event with code 'invariant'. Report it.
 */
export type SettleReason =
  | 'fail-entirely-until-ttl' | 'not-on-chain' | 'refused-until-ttl' | 'resent' | 'no-wallet-answer'
  | 'refused-landed'
  | 'double-landing'
  | 'fail-entirely' | 'expired' | 'never-sent'
  | 'fail-fallible' | 'cross-era' | 'no-tx-ids-or-ttl'
  | 'not-looked-at' | 'invariant';

export interface JournalEntry {
  key: string;             // hash([scope,] contractAddress, privateStateId): the file name, one open call per pair (per account with scope)
  id: string;              // this call, for logs
  contractAddress: string;
  privateStateId: string;
  circuitId: string;
  phase: Phase;
  owner: Owner;            // who is running the call; only matters before submit
  prevHash?: string;       // hash of the stored private state when the call started
  nextHash?: string;       // hash of nextPrivateState (lets reconcile see "already saved")
  nextPrivateState?: unknown; // what the store must hold if the call lands
  txIds?: string[];        // every identifier of the finalized tx, known before submit
  ttl?: string;            // ISO; once CHAIN time passes it (plus a margin) the tx can no longer land
  network?: string;        // genesis hash of the network the call was made on
  origin?: string;         // I14: hash of block 1 of the chain the call was made on (a re-created network can keep its genesis, B1 2026-12-21). Absent: written by 0.1.1-rc1 or earlier, on a chain with no block 1 yet, or through a reader without identity()
  scope?: string;          // I27: the account the call was made for (GuardOptions.scope). Absent: an unscoped (rc3 or scope-less) entry
  era?: string;            // B8: the ledger era the call was built for (Sdk.era, e.g. 'v9'). Absent (0.1.1-rc1 and earlier): read as 'v9' (I37)
  refused?: string;        // I35 (REPORT §1): ISO time the wallet refused to send it (DApp connector Rejected / PermissionRejected, or the app's NotSentError) AND callTx reported that (WalletRefusedError): never set by a send again (noResend). Kept until chain time passes TTL + margin; never sent again (I47); does not block the next call (it is moved aside)
  slot?: string;           // I35 (REPORT §1): set only on an entry moved aside out of its slot (a refused call a later call stepped past): the key of that slot. Its own key is sideKey(slot, id); it is locked, settled and resolved under the slot's key
  tx?: string;             // I47 (T3-RESULT): the finalized tx exactly as handed to the node, hex (Sdk.txBytes), journaled with the ids at 'submitting'. Sent again as it is when the chain shows none of its ids before TTL
  resent?: number;         // I47: how many times the journaled bytes were sent again (journaled before each send; at most RESEND_MAX)
  noResend?: string;       // I47 (ACCEPTANCE-RC3-R2 CE1): ISO time the wallet refused a send again, or refused the call after callTx had already answered 'pending'. Its bytes are not sent again. NOT a refusal anyone was told (that is `refused`): it stays an ordinary sent call, and landing leaves no marker
  passedBy?: string;       // I35 (S8): set only on a refused call moved aside: the id of the later call on this private state whose bytes went while this one was still open (journaled before they went). Its landing is a possible double landing: never saved or "already saved" by itself (conflict, reason 'double-landing')
  passedRefused?: string[]; // I35 (S8): the ids of the refused calls moved aside that were still open when this call's bytes went (journaled with its 'submitting' write, or at open()). Its "already saved" is not proof that it was this call's save: conflict ('double-landing')
  landed?: string;         // I35 (ACCEPTANCE-RC3 #1): set only on a refused call: ISO time it was seen landed with its private state saved. From then on the entry is a marker, "a refused call landed, not acknowledged yet": the chain is not asked about it again, acknowledge() or the next callTx / open() (RefusedCallLandedError, once) removes it
  createdAt: string;
  updatedAt: string;
}

/**
 * What leaves the guard about an entry (errors, events, reconcile results): a frozen copy WITHOUT nextPrivateState (I25).
 * Plaintext private state stays inside the guard and the journal; nothing a caller holds aliases journal state.
 */
export type EntryInfo = Readonly<Omit<JournalEntry, 'nextPrivateState' | 'owner' | 'txIds' | 'tx' | 'passedRefused'> & { owner?: Readonly<Owner>; txIds?: readonly string[]; passedRefused?: readonly string[] }>;

/** I25: frozen, sanitized copy of an entry (tolerates partial objects, e.g. a BUSY placeholder). */
export function entryInfo(e: Partial<JournalEntry>): EntryInfo {
  const out: Record<string, unknown> = {};
  for (const k of ['key', 'id', 'contractAddress', 'privateStateId', 'circuitId', 'phase', 'prevHash', 'nextHash', 'ttl', 'network', 'origin', 'scope', 'era', 'refused', 'slot', 'resent', 'noResend', 'passedBy', 'landed', 'createdAt', 'updatedAt'] as const) {
    if (e[k] !== undefined) out[k] = e[k];
  }
  if (e.txIds) out.txIds = Object.freeze(e.txIds.map(String));
  if (Array.isArray(e.passedRefused)) out.passedRefused = Object.freeze(e.passedRefused.map(String));
  if (e.owner) out.owner = Object.freeze({ pid: e.owner.pid, host: e.owner.host, run: e.owner.run });
  return Object.freeze(out) as EntryInfo;
}

export class JournalUnreadableError extends NotSentError { // I35: callTx is blocked before anything is sent
  key: string;
  constructor(key: string, cause: unknown) {
    super(`call-guard: journal entry ${key.slice(0, 12)}… cannot be read (wrong password or damaged file): ${String((cause as Error)?.message ?? cause).slice(0, 120)}. Calls on this private state are blocked until it is fixed or removed with discard().`);
    this.name = 'JournalUnreadableError'; this.key = key;
  }
}

export interface JournalList { entries: JournalEntry[]; unreadable: { key: string; error: string }[] }

export interface JournalStore {
  /** Write e only if no entry with e.key exists. Atomic. Returns false if one exists. */
  create(e: JournalEntry): Promise<boolean>;
  /**
   * Overwrite the entry with e.key, only if the stored entry is this call (same id); none: write it (only if still free).
   * Another call's entry (or, FileJournalStore, an empty file): JournalOwnershipError. I33 (나): an entry whose id cannot
   * be read (JournalUnreadableError, or the store's read error such as EIO) is never written over: throws, nothing changed.
   */
  put(e: JournalEntry): Promise<void>;
  /** null only if none. Throws JournalUnreadableError if it exists but cannot be read (or the store's read error, e.g. EIO). */
  get(key: string): Promise<JournalEntry | null>;
  /** Every entry; unreadable ones are reported, never thrown, so one bad file does not block other contracts. */
  list(): Promise<JournalList>;
  /**
   * Remove the entry. With id: only if the stored entry is that call (a late reconcile must not delete a newer call); none
   * or another call's entry: nothing to do. I33 (나): an entry whose id cannot be read makes remove(key, id) throw with
   * nothing changed. Without id: removes whatever is there, unread (discard of an unreadable entry).
   * An error thrown after the entry was already removed (it could not be made durable) carries removed: true (I31).
   */
  remove(key: string, id?: string): Promise<void>;
  /**
   * Optional cross-process lock for one private state, held by the guard while it reads, decides and writes for that state
   * (I18: callTx until its bytes are handed over and again to settle, reconcile, resolve, discard) on top of
   * Liveness.withLock; and, under callLockOf(key), for a whole callTx (I49). Any string is a key. Returns a release function, or null at once if another live holder has it.
   * FileJournalStore implements it (lock file); IndexedDB needs none (Web Locks already span tabs).
   * The release function may carry lost(): true once the store saw the lock taken over by another process (the guard
   * then sends nothing more under it).
   */
  hold?(key: string): Promise<HoldRelease | null>;
  /**
   * Optional (I31, REPORT §2 마): why an entry this store object reads now could NOT be read by the same store opened
   * again (after a restart), or null when it could. FileJournalStore: the salt file on disk is gone or is not the one this
   * object derived its key from (an age-based cleaner removed it; the folder was deleted and another process made it
   * again with a new salt): its entries read fine in this process but are unreadable after a restart. The guard calls it
   * before it says 'kept'. A store without it is taken as reopening what it reads.
   * ACCEPTANCE-RC3 #7: IndexedDbJournalStore opens its database again by name and looks there: gone, no salt, another
   * salt, or no entry `id` under `key`. key, id: the entry the guard is about to call kept (a store may ignore them).
   */
  reopenable?(key?: string, id?: string): Promise<string | null>;
}

/**
 * I35 (REPORT §1): the key of an entry moved aside out of slot `slot` (a refused call that a later call stepped past).
 * Its lock is the slot's (lockKeyOf), so it is settled under the same lock as the slot's own entry (I18).
 */
export const sideKey = (slot: string, id: string) => `${slot}.r.${id}`;
const SIDE = /^([0-9a-f]{64})\.r\.([0-9A-Za-z-]+)$/;
/** The key whose lock guards `key`: the slot's for an entry moved aside, else the key itself. */
export const lockKeyOf = (key: string) => SIDE.exec(key)?.[1] ?? key;
/**
 * I49: the lock a whole callTx (and open()) holds, beside the private state's own lock `key`, which it lets go while it
 * waits for the wallet and the chain: a second press is refused at once, and nobody sends this call's bytes again meanwhile.
 */
export const callLockOf = (key: string) => `${lockKeyOf(key)}.call`;
/** Is `key` the key of an entry moved aside (sideKey)? */
export const isSideKey = (key: string) => SIDE.test(key);

/**
 * ACCEPTANCE-RC3 #1: is this entry a marker, "a call the wallet refused landed, and nobody was told yet"? Its call is
 * settled (landed, private state saved); it stays so that a press after a reload is stopped once, never sent twice.
 */
export const isLandedMark = (e: { refused?: unknown; landed?: unknown }): boolean => typeof e.refused === 'string' && typeof e.landed === 'string' && e.landed !== '';

/** What hold() returns: release the lock; lost() (optional) is true once the lock was seen taken over by someone else. */
export type HoldRelease = (() => Promise<void>) & { lost?: () => boolean };

export class JournalOwnershipError extends NotSentError {
  constructor(key: string) { super(`call-guard: journal entry ${key.slice(0, 12)}… now belongs to another call; not written`); this.name = 'JournalOwnershipError'; }
}


/** Who runs a call, and whether that call is still alive. Node: process id; browser: Web Locks per private state. */
export interface Liveness {
  me(): Owner;
  /** Is the call that owns a pre-submit entry still running? Called only while holding withLock(key) (browser). */
  alive(o: Owner, updatedAt: string): boolean;
  /**
   * Run fn holding the per-private-state lock, or return BUSY at once if another live call holds it. It must not wait: the
   * guard asks for the call lock (callLockOf) while it holds the state's own, and callTx the other way round (I49).
   */
  withLock<T>(key: string, fn: () => Promise<T>): Promise<T | typeof BUSY>;
}
export const BUSY = Symbol('call-guard busy');
