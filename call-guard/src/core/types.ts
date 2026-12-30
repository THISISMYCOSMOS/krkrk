// Journal types shared by every store and by the guard. No node: or browser APIs.
import { NotSentError } from './errors.ts';
import type { RecordedResult } from './result.ts';
export type Phase =
  | 'reserved'    // slot taken, nothing built yet: safe to drop once the owner is gone
  | 'built'       // unproven tx built, nothing sent: safe to drop once the owner is gone
  | 'submitting'  // tx ids and TTL known, handed to the node (it may or may not have arrived): only the chain decides
  | 'submitted';  // node accepted it: only the chain decides

/** `start` and `thread` (I221, Node only): when that process started and which of its threads it is. A pid alone is given out again, and worker threads share one. Absent: a browser. */
export interface Owner { pid: number; host: string; run: string; start?: string; thread?: string; /** I544: the pid namespace (Linux). */ space?: string }

/**
 * Why a settle ended where it did: SettleResult.reason, CallNotStoredError.reason and the 'settled' event's reason
 * (asked for by the ui lane, CONTRACTS 5.1: a screen must tell apart outcomes that share a name without parsing `detail`).
 * Machine-readable and stable; `detail` stays the human text and may change wording. Absent where the outcome has one
 * meaning only (stored except 'refused-landed' and 'landed-untold', busy, foreign, unreadable; conflict except 'double-landing') and on 'offline' from a chain or store that did not answer.
 *  - 'fail-entirely-until-ttl' (pending): the chain recorded the tx as FailEntirely. That leaves no replay protection, so
 *    the same bytes can still land until chain time passes TTL + ttlMarginMs (settlesAfter): kept until then, NOT a final
 *    failure yet (no new request: wasNotSent is false). Becomes 'fail-entirely' (dropped) after that, or 'stored'.
 *  - 'not-on-chain' (pending): none of its ids is on chain yet and chain time is before TTL + margin.
 *  - 'refused-until-ttl' (pending, I35 REPORT §1): the wallet said it refused to send this call (JournalEntry.refused)
 *    and none of its ids is on chain yet. Kept and asked again until chain time passes TTL + margin (a wallet that relayed
 *    before refusing would show it landing), but it does NOT block the next call on this private state: that call moves it
 *    aside (JournalEntry.slot) and asks the chain about its ids first and again right before its own bytes go.
 *    On a PendingCallError (I174): this same request was once taken by the wallet and can still land, so it is not made anew.
 *  - 'node-refused' (pending, I110): the node refused these bytes, and the chain does not show them. On the CallNotStoredError of the call
 *    itself the entry is marked refused (refusedBy 'node'), so from then on it is 'refused-until-ttl' like one the wallet refused. On a
 *    result: the node refused the last hand-over after callTx had answered (noResend with refusedBy 'node'): the same bytes never go
 *    again. Either way the next call, of the same request too, asks the chain about it, right before its own bytes go, and goes past it.
 *  - 'refused-landed' (stored, I35 ACCEPTANCE-RC3 #1): a call the wallet refused landed after all (it was relayed before the
 *    refusal). Its private state is saved; its entry stays (journal 'kept', JournalEntry.landed) until the app acknowledges
 *    it (guard.acknowledge(key, { id })) or the next callTx / open() on this private state is stopped by it once
 *    (RefusedCallLandedError). Tell the user it is done: they were told "refused", and a second press would do it twice.
 *  - 'landed-untold' (stored, I50; only with GuardOptions.holdUntold, as the start path): a call that was cut off landed, its
 *    private state is saved, and nobody was told: whoever settled it was not the press that made it. Its entry stays as a
 *    marker (journal 'kept', JournalEntry.landed) until guard.acknowledge(key, { id }), or until the SAME request (circuit
 *    and arguments) is pressed again: that press is not sent, once (PendingCallError with this result as `settled`).
 *    Another request is not held by it.
 *  - 'resent' (pending, I47 T3-RESULT): none of its ids was on chain before TTL, so the journaled bytes were sent again,
 *    exactly as they were (same tx ids, never rebuilt or re-proved); not on chain yet within the wait.
 *  - 'hand-over-refused' (pending, I47): none of its ids is on chain yet, and the wallet refused the last hand-over of its
 *    bytes after callTx had already answered: a send again (often a wallet that is locked), or the call itself, late (a
 *    locked wallet and a person who said no look the same here). Not final, but only a person takes it back: a callTx /
 *    open() of that SAME request hands the SAME bytes over again at once (they can never land twice), so "open your wallet
 *    and press the same thing again" is true advice. Nothing else sends them: not reconcile(), not watch(), not another
 *    request. A clearly different one passes it over as a refused call (then 'refused-until-ttl', at its side key); one
 *    that cannot be compared (no JournalEntry.req, or arguments that cannot be told apart) waits until it has settled.
 *  - 'carried-unsent' (pending, I152): it came here with a backup, none of its ids is on chain yet, and this device has not
 *    handed its bytes over. Pressing that SAME request sends the SAME bytes (they can never land twice); nothing else does.
 *  - 'no-wallet-answer' (pending, I49; only from callTx): the wallet was handed the bytes and has not answered within
 *    waitMs, and none of its ids is on chain yet. Nothing is known about the bytes: they may be on their way, or the wallet
 *    may still be asking the person. Settled from the chain like any sent call; reconcile() then says 'not-on-chain'.
 *  - 'double-landing' (conflict, I35 S8): a call the wallet refused and a later call on the same private state that went
 *    while it was still open (JournalEntry.passedBy / passedRefused) both started from one stored state; this one landed,
 *    and the stored state may already hold the other's change (even when the two candidates are equal), or the other may
 *    still land. Never saved or "already saved" by itself: a person decides (resolve) which one the device keeps.
 *  - 'fail-entirely' (dropped): FailEntirely and chain time past TTL + margin: final, nothing changed.
 *  - 'no-effect' (dropped, I150): recorded as FailFallible, and the chain says that the only part this call had anything in failed
 *    (two people pressed at once and the other one was first, say): nothing of it is on chain, and the same bytes cannot land again.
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
  | 'fail-entirely-until-ttl' | 'not-on-chain' | 'refused-until-ttl' | 'node-refused' | 'resent' | 'hand-over-refused' | 'carried-unsent' | 'no-wallet-answer'
  | 'refused-landed' | 'landed-untold'
  | 'double-landing'
  | 'fail-entirely' | 'no-effect' | 'expired' | 'never-sent'
  | 'fail-fallible' | 'cross-era' | 'no-tx-ids-or-ttl'
  | 'not-looked-at' | 'invariant';

export interface JournalEntry {
  key: string;             // hash([scope,] contractAddress, privateStateId): the file name, one open call per pair (per account with scope)
  id: string;              // this call, for logs
  contractAddress: string;
  privateStateId: string;  // '' (I56): the call has no private state (stateless()): nothing is read from or written to that store for it, and its key is one per request
  circuitId: string;
  phase: Phase;
  owner: Owner;            // who is running the call; only matters before submit
  prevHash?: string;       // hash of the stored private state when the call started
  nextHash?: string;       // hash of nextPrivateState (lets reconcile see "already saved")
  nextPrivateState?: unknown; // what the store must hold if the call lands
  txIds?: string[];        // every identifier of the finalized tx, known before submit
  ttl?: string;            // ISO; once CHAIN time passes it (plus a margin) the tx can no longer land
  network?: string;        // genesis hash of the network the call was made on
  origin?: string;         // I14: hash of block 1 of the chain the call was made on (a re-created network can keep its genesis, B1 2026-12-21). callTx and open() send and journal nothing on a chain that has no block 1 yet or an indexer that has lost it, so absent means: written through a chain reader without identity()
  since?: number | string; // I250: the indexer's head (height) before the transaction was made: no block up to it can hold one of txIds. A time (ISO) where the height is not known: an entry that goes on with an earlier one of an older version. Absent (0.2.0-dev and earlier, a reader without heights, open() that was given none; one that came with a backup has that of the device that made it, I751): createdAt stands for it
  scope?: string;          // I27: the account the call was made for (GuardOptions.scope). Absent: an entry of a scope-less guard
  era?: string;            // B8: the ledger era the call was built for (Sdk.era, e.g. 'v9'). Absent: read as 'v9' (I37)
  refused?: string;        // I35 (REPORT §1): ISO time the wallet refused to send it (DApp connector Rejected / PermissionRejected, or the app's NotSentError) AND callTx reported that (WalletRefusedError), or a clearly different request went past a call whose last hand-over it had refused (then equal to noResend, and that request's result names it: CallResult.earlier). Kept until chain time passes TTL + margin; sent again only by a press of the same request, with the same bytes (I170, I174); does not block another call (it is moved aside)
  refusedBy?: 'node';      // I110: with `refused` or `noResend`: not the wallet but the node said no (its pool turned these bytes away, or dropped them as invalid). Absent: the wallet, or the app
  slot?: string;           // I35 (REPORT §1): set only on an entry moved aside out of its slot (a refused call a later call stepped past): the key of that slot. Its own key is sideKey(slot, id); it is locked, settled and resolved under the slot's key
  tx?: string;             // I47 (T3-RESULT): the finalized tx exactly as handed to the node, hex (Sdk.txBytes), journaled with the ids at 'submitting'. Sent again as it is when the chain shows none of its ids before TTL
  txTtl?: string;          // I510: the TTL of the bytes in `tx`, written with them and only where it is earlier than `ttl`: whoever paid (I460) gave them less time than the transaction had. Past it nobody sends them; the entry is still held until `ttl`, for whatever that payer may have sent itself
  fallibleIn?: number[];   // I150: the segments of its contract calls, when all they do is in the fallible part (Sdk.inspect): the chain saying these failed means that nothing of the call is on it. Absent: part of it may be
  resent?: number;         // I47: how many times the journaled bytes were sent again (journaled before each send; at most RESEND_MAX)
  noResend?: string;       // I47: ISO time the wallet refused the last hand-over of these bytes after callTx had already answered: a send again (ACCEPTANCE-RC3-R2 CE1), or the call itself, late. NOT a refusal anyone was told (that is `refused`): only a press (callTx / open()) of the same request sends the bytes again and clears it; reconcile() and watch() never do; a clearly different request makes it a refused call (`refused`, the same time) and goes past it. With `refused` it says that the wallet may have taken the bytes at an earlier hand-over (I174: wasTaken): the same request is not made anew while this one can land.
  carriedTx?: string;      // I152: the bytes (hex, as `tx`) of a call that came here with a backup, still open, and that nobody pressed on this device: only a press (callTx / open()) of the same request hands them over here, and moves them to `tx` in the write that counts it in `resent`. Never by itself: the person may have refused the call, and made it anew, on the device it comes from. Not in `tx`: what sends by itself reads only that
  passedBy?: string;       // I35 (S8): set only on a refused call moved aside: the id of the later call on this private state whose bytes went while this one was still open (journaled before they went). Its landing is a possible double landing: never saved or "already saved" by itself (conflict, reason 'double-landing')
  passedRefused?: string[]; // I35 (S8): the ids of the refused calls moved aside that were still open when this call's bytes went (journaled with its 'submitting' write, or at open()). Its "already saved" is not proof that it was this call's save: conflict ('double-landing')
  landed?: string;         // ISO time the call was seen landed with its private state saved, and nobody told yet: from then on the entry is a marker; the chain is not asked about it again. On a refused call (I35, ACCEPTANCE-RC3 #1): acknowledge() or the next callTx / open() (RefusedCallLandedError, once) removes it. On any other call (I50, GuardOptions.holdUntold): acknowledge() or the next press of the same request (once); written together with refused: '' (it reads as a settled call to be told, not as one to decide) and without tx and nextPrivateState, which nothing needs any more
  req?: string;            // I50: which request this was: <random 32-byte key>.<keyed SHA-256 of the circuit and its arguments>, hex (core/request.ts); of a request with a name (requestId) also .<the same of its arguments> (I640). Never the arguments. A new key per entry, so two entries never show that their requests were equal. Never in EntryInfo, events, errors, backups or the support bundle. Absent: journaled by open() without args, or arguments that cannot be told apart
  mayCancel?: true;        // I54: whoever runs this call asks the journal under the decision lock (goLockOf) before every step on, so cancel() can stop it for sure until its bytes go. Absent: written by open(): cancel() refuses
  cancelled?: string;      // I54: ISO time a person stopped this call before anything was handed over (only ever on 'reserved' / 'built'). From then on it can never be handed over; whoever runs it lets go, and the entry goes
  result?: RecordedResult; // I55: what the circuit returned, journaled with the candidate state ('built') and kept on the marker of a landed call until it is told. PRIVATE like nextPrivateState: never in EntryInfo, events, errors or the support bundle; only guard.circuitResult() gives it. Absent: open() without it
  createdAt: string;
  pressedAt?: string;      // I372: ISO time the press that made this call began, by this device's clock, when that was before createdAt: it waited (a call before it, a slow store). Only what a person is told goes by it
  updatedAt: string;
}

/**
 * I174: the wallet's last word on these bytes was "no", and there was a hand-over before it that it had not refused when its caller was
 * answered: it may have taken them, and they can land until their TTL. A refusal the app was told of each time leaves no `noResend`; nor
 * does one of a transaction that never entered (I405).
 */
export const wasTaken = (e: Pick<JournalEntry, 'noResend' | 'refusedBy' | 'resent'>): boolean => !!e.noResend && !neverEntered(e);
/**
 * I405, the one rule for every way a transaction goes: the node turned away its very FIRST hand-over, so these bytes were never in its pool, and
 * a new transaction may take their place. What the node says to a later copy (`resent`) says nothing about the copies before it, which may
 * be in the pool: then only the chain, or the end of its time, says what becomes of the request.
 */
export const neverEntered = (e: Pick<JournalEntry, 'refusedBy' | 'resent'>): boolean => e.refusedBy === 'node' && !e.resent;

/** I751: what JournalEntry.since can be: a height, or a time. */
export const isSince = (x: unknown): x is number | string => (typeof x === 'number' ? Number.isSafeInteger(x) && x >= 0 : typeof x === 'string' && Number.isFinite(Date.parse(x)));
/** I510: until when the bytes of an entry can be sent (its own TTL, or their earlier one), epoch ms. */
export const bytesUntil = (e: Pick<JournalEntry, 'ttl' | 'txTtl'>): number => Date.parse(e.txTtl ?? e.ttl ?? '');

/**
 * What leaves the guard about an entry (errors, events, reconcile results): a frozen copy WITHOUT nextPrivateState (I25).
 * Plaintext private state stays inside the guard and the journal; nothing a caller holds aliases journal state.
 * Nor `tx`, nor `req` (I50), nor `result` (I55). `refused` only when the wallet did refuse the call (the empty one of an I50 marker is left out).
 */
export type EntryInfo = Readonly<Omit<JournalEntry, 'nextPrivateState' | 'owner' | 'txIds' | 'tx' | 'txTtl' | 'carriedTx' | 'passedRefused' | 'req' | 'result'> & { owner?: Readonly<Owner>; txIds?: readonly string[]; passedRefused?: readonly string[]; /** I367: it came with a backup, and nothing of it was sent from this device. */ carried?: true }>;

/** I25: frozen, sanitized copy of an entry (tolerates partial objects, e.g. a BUSY placeholder). */
export function entryInfo(e: Partial<JournalEntry>): EntryInfo {
  const out: Record<string, unknown> = {};
  for (const k of ['key', 'id', 'contractAddress', 'privateStateId', 'circuitId', 'phase', 'prevHash', 'nextHash', 'ttl', 'network', 'origin', 'scope', 'era', 'refused', 'refusedBy', 'slot', 'resent', 'noResend', 'passedBy', 'landed', 'mayCancel', 'cancelled', 'createdAt', 'pressedAt', 'updatedAt'] as const) {
    if (e[k] !== undefined && !(k === 'refused' && e[k] === '')) out[k] = e[k];
  }
  if (e.carriedTx) out.carried = true;
  if (e.txIds) out.txIds = Object.freeze(e.txIds.map(String));
  if (Array.isArray(e.passedRefused)) out.passedRefused = Object.freeze(e.passedRefused.map(String));
  if (e.owner) out.owner = Object.freeze({ pid: e.owner.pid, host: e.owner.host, run: e.owner.run });
  return Object.freeze(out) as EntryInfo;
}

/** I645: why an entry does not open that was sealed under a salt that is not there any more. */
export const SALT_LOST = 'the salt was gone or damaged';
export class JournalUnreadableError extends NotSentError { // I35: callTx is blocked before anything is sent
  key: string;
  constructor(key: string, cause: unknown) {
    // (I543: also from a list, whose text is this very sentence already, cut: only what it was about is said again)
    const all = String((cause as Error)?.message ?? cause), why = all.replace(/^call-guard: journal entry .{1,16} (?:was written by another version of call-guard \(|is in an envelope of another version of call-guard \(|cannot be read \(wrong password or damaged file\): )(.*?)(?:\)(?:; the password|, so this version).*|\. Calls on .*)?$/s, '$1').slice(0, 120);
    const form = all.includes('written by another version of call-guard') || why.startsWith('codec: written'); // (it opened with this password, and is in a form this version does not know)
    const envelope = !form && /^unsupported journal envelope(?: v\d+\b|: )/.test(why); // (nobody could try the password on it)
    super(envelope ? `call-guard: journal entry ${key.slice(0, 12)}… is in an envelope of another version of call-guard (${why}), so this version cannot tell whether the password is right. Calls on this private state are blocked: use the version that wrote it, and do not discard() it, it can be a request that is open.`
      : form ? `call-guard: journal entry ${key.slice(0, 12)}… was written by another version of call-guard (${why}); the password is right and it is not damaged. Calls on this private state are blocked: use the version that wrote it, and do not discard() it, it can be a request that is open.`
      : all.includes(SALT_LOST) ? `call-guard: journal entry ${key.slice(0, 12)}… cannot be read: ${SALT_LOST} when this journal was opened, and what was written before that cannot be opened without it (the password may be right). Calls on this private state are blocked until the salt is put back or the entry is removed with discard().`
      : `call-guard: journal entry ${key.slice(0, 12)}… cannot be read (wrong password or damaged file): ${why}. Calls on this private state are blocked until it is fixed or removed with discard().`);
    this.name = 'JournalUnreadableError'; this.key = key;
  }
}

/**
 * `retry` (I334): this entry was not read: the disk or the database gave an error instead (EIO, EACCES, EMFILE …). It may be whole, and the next look can have it: "try again",
 * never "damaged", and nothing that puts it aside. Without `retry` its bytes were read and are no entry of this journal: damaged, or locked with another password.
 */
export interface Unread { key: string; error: string; retry?: true }
export interface JournalList { entries: JournalEntry[]; unreadable: Unread[] }
/** What list() says of an entry whose get() threw `err` (I334). */
export const unread = (key: string, err: unknown): Unread => ({ key, error: String((err as Error)?.message ?? err).slice(0, 200), ...(err instanceof JournalUnreadableError ? {} : { retry: true as const }) });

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
   * Optional (I306): calls `fn` when an entry was removed by whoever shares this journal (another tab), so that a watch() looks at once instead of in a minute. Only a hint: a
   * missed one costs that minute. Returns what ends it.
   */
  onRemoved?(fn: () => void): () => void;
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
   * Optional (I56): a name for `text` that only this journal's password gives: 64 lower-case hex, the same for the same text
   * every time the journal is opened, telling nothing about the text to who cannot open the journal. The guard names the
   * slot of a call without private state with it (contract, circuit and arguments, which can be private). Without it such
   * calls get one slot per circuit: just as safe, but two different requests of one circuit wait for each other.
   */
  tag?(text: string): Promise<string>;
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
/**
 * I54: the decision lock, held only for moments: by a call for each step on until its bytes go (the journal is asked first,
 * then written), and by cancel() (asked first, then marked). So a cancel and a hand-over never both win, also across tabs.
 */
export const goLockOf = (key: string) => `${lockKeyOf(key)}.go`;
/** Is `key` the key of an entry moved aside (sideKey)? */
export const isSideKey = (key: string) => SIDE.test(key);

/**
 * Is this entry a marker, "this call landed and nobody was told yet"? Its call is settled (landed, private state saved); it
 * stays so that a press after a reload is stopped once, never sent twice: any press for one the wallet had refused
 * (ACCEPTANCE-RC3 #1), only the same request for any other (isUntoldMark, I50).
 */
export const isLandedMark = (e: { landed?: unknown }): boolean => typeof e.landed === 'string' && e.landed !== '';
/** I50: the marker of a call that nobody refused: it was cut off, landed, and its outcome was never told. */
export const isUntoldMark = (e: { refused?: unknown; landed?: unknown }): boolean => isLandedMark(e) && !e.refused;

/** I56: a call without private state (callTx without privateStateId): only the chain is concerned, nothing is stored for it. */
export const stateless = (e: { privateStateId?: unknown }): boolean => e.privateStateId === '';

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
