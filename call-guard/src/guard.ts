// call-guard: keeps one contract call whole, from build to proof to submit to block to private-state save.
// "If the chain moved, the device follows." A journal entry is written before proving; a call cut off after
// submit (tab closed, process died, network dropped, user gave up waiting) is settled later from the chain.
//
// The decisions themselves live in core/decide.ts (pure); this file gathers observations and carries out actions.
// No node: or browser APIs here: the Node (index.ts) and browser (browser.ts) entry points inject journal and liveness.
import { type JournalEntry, type JournalStore, type Liveness, type EntryInfo, entryInfo, JournalUnreadableError, BUSY } from './core/types.ts';
import { keyOf, stateHash } from './core/hash.ts';
import { assertJournalable, JournalValueError } from './core/codec.ts';
import { NotSentError, wasNotSent } from './core/errors.ts';
import { nullifiersOf } from './core/nullifiers.ts';
import { decide, isPreSubmit, validTtl, otherScope, short, UNSCOPED_WAY, type Outcome, type Observation, type ChainAnswer } from './core/decide.ts';
import { indexerChain, type ChainReader } from './chain/indexer.ts';
import { InvariantError, invariant, checkTransition, checkSubmittable, checkDecision, checkStoreScope, checkCleanupClaim, checkSeen, normTxId, stuckReason } from './core/invariants.ts';
export { InvariantError } from './core/invariants.ts';
export { JournalValueError, assertJournalable } from './core/codec.ts';
export { NotSentError, wasNotSent } from './core/errors.ts';
export type { Outcome } from './core/decide.ts';

/**
 * I31: what happened to the journal entry, told apart from the outcome ('stored' says only: landed and saved).
 * removed: gone. kept: still there (read back with the same id, or never touched): the next reconcile() finishes it.
 * unknown: removing failed and reading it back did not show it (gone, but not confirmed for good) or could not read it.
 */
export type JournalState = 'removed' | 'kept' | 'unknown';
/** I30: a clean-up step that failed after the work was done; it never changes the result. */
export type WarningCode = 'hold-release-failed';

// I25: every entry handed out (events, errors, reconcile results) is a frozen copy without nextPrivateState (entryInfo).
export type GuardEvent =
  | { kind: 'journal'; entry: EntryInfo }
  | { kind: 'submitted'; entry: EntryInfo }
  | { kind: 'settled'; entry: EntryInfo | { key: string }; outcome: Outcome; detail: string; ms: number; windowMs?: number; journal: JournalState; storedHash?: string }
  | { kind: 'resolved'; key: string; action: string; entry?: EntryInfo; detail?: string; journal?: JournalState }
  | { kind: 'warning'; key: string; code: WarningCode; detail: string };

/**
 * I32: what the person deciding saw: the entry id (EntryInfo.id) and the storedHash that the same reconcile() result or
 * CallNotStoredError carried. resolve() needs both for every action ('drop' too: it keeps exactly that stored state) and
 * refuses with StaleDecisionError if either changed. discard() takes only the id (DiscardOptions.id).
 */
export interface Seen { id: string; storedHash?: string }
/** discard(key, { force: true, reason }): the human escape for an entry the chain can never settle (I21). */
export interface DiscardOptions {
  /** I32: the id of the entry that was shown. Required for a readable entry; without it only an unreadable entry is removed. */
  id?: string;
  force?: boolean; reason?: string;
  /** I27: discard(key, { force: true, reason, allowOtherScope: true }) is the only way to remove another account's entry here. */
  allowOtherScope?: boolean;
}
/** What discard() removed; the same record is emitted as a 'resolved' event. */
export interface DiscardRecord { key: string; action: 'discard' | 'force-discard'; entry?: EntryInfo; detail: string }

/** Another call holds this private state's slot (or its lock): nothing was sent by this call (I35: a NotSentError). */
export class PendingCallError extends NotSentError {
  entry: EntryInfo;
  constructor(entry: Partial<JournalEntry> | EntryInfo, why: string) {
    const info = entryInfo(entry as Partial<JournalEntry>);
    super(`call-guard: ${why} ("${info.circuitId}", journal ${String(info.id).slice(0, 8)}, phase ${info.phase}).`);
    this.entry = info;
  }
}
/**
 * The call was handed to the node but its private state is not stored (yet). outcome says why; journal says whether the
 * entry is still there (I31); cleanup lists clean-up steps that failed afterwards (I30, also sent as 'warning' events).
 */
export class CallNotStoredError extends Error {
  entry!: EntryInfo; outcome!: Outcome; detail!: string; retryAfterMs?: number; journal!: JournalState; cleanup!: string[];
  /** I32: for conflict / undecidable, the hash of the stored private state it was decided against (pass it to resolve()). */
  storedHash?: string;
  constructor(entry: Partial<JournalEntry> | EntryInfo, outcome: Outcome, detail: string, retryAfterMs?: number, extra: { journal?: JournalState; cleanup?: string[]; storedHash?: string } = {}) {
    super(`call-guard: ${outcome}: ${detail}`);
    Object.assign(this, { entry: entryInfo(entry as Partial<JournalEntry>), outcome, detail, retryAfterMs, journal: extra.journal ?? 'kept', cleanup: extra.cleanup ?? [] });
    if (extra.storedHash !== undefined) this.storedHash = extra.storedHash;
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
/** What callTx returns once the new private state is stored: the chain's record of the tx, plus I31 journal and I30 cleanup. */
export type CallResult = NonNullable<ChainAnswer['found']> & { journal: JournalState; cleanup: string[] };
/** One settled entry: what reconcile() returns per entry and what a 'settled' event carries. */
export interface SettleResult { key: string; entry?: EntryInfo; outcome: Outcome; detail: string; ms: number; retryAfterMs?: number; journal: JournalState; storedHash?: string }
/** What resolve() did; the same record is emitted as a 'resolved' event. */
export interface ResolveRecord { key: string; action: 'store' | 'drop' | 'set'; entry: EntryInfo; journal: JournalState }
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
    this.conflicts = conflicts;
  }
}

/** What call-guard needs from midnight-js. Injected in tests; loaded lazily otherwise. */
export interface Sdk {
  createUnprovenCallTx(providers: any, options: any): Promise<any>;
  submitTxAsync(providers: any, options: any): Promise<string>;
  inspect(finalized: any): { txIds: string[]; ttl?: number; zswap: string[]; dust: string[] };
}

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
  /** How long callTx waits for the block after submit before throwing CallNotStoredError('pending'). Default 120 s. */
  waitMs?: number;
  /** Timeout of one indexer request. Default 10 s. */
  lookupMs?: number;
  /** A pre-submit entry older than this is treated as abandoned whoever owns it. Default 30 min. */
  maxBuildMs?: number;
  /**
   * Delete at once when the node refuses the tx (1010 / Invalid Transaction) or the chain records it FailEntirely.
   * Default false: such entries are kept and settled from the chain (dropped once chain time passes TTL + margin),
   * because FailEntirely leaves no replay protection (the same bytes can still land) and a wallet that retries
   * internally can report 1010 for a tx that already landed. Only if your wallet never retries and you accept the
   * replay premise.
   */
  fastDrop?: boolean;
  /** Side check: refuse a tx that spends a coin another in-flight tx spends. Default off. Node entry accepts true. */
  coinCheck?: false | CoinRegistry;
  /** Who owns an entry and whether it is alive. Given by the entry point (Node: processes, browser: Web Locks). */
  liveness: Liveness;
  onEvent?: (e: GuardEvent) => void;
  sdk?: Sdk;
  /**
   * I27: the account this guard works for. Recommended: walletProvider.getCoinPublicKey() (the value midnight-js uses
   * as the private-state store's accountId), or your own account id. Not secret (it is in events and pending()).
   * When set, it is written into every entry and mixed into the journal key; an entry written for another scope is
   * 'foreign' (kept, never saved into this account's store or deleted), and resolve()/discard() refuse it
   * (only discard({ force: true, reason, allowOtherScope: true }) goes on, under its own rules). I29: an entry written
   * WITHOUT a scope (rc3 and earlier, or a guard without scope) is foreign too, since its account is unknown: settle it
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
  scopeNow?: () => string | Promise<string>;
}

/** The node said the tx is invalid: it was not accepted and never will be. Transport errors are NOT this. */
export const isNodeRejection = (e: any) => /Invalid Transaction|\b1010\b/i.test(String(e?.message ?? e)) && !/ECONN|ETIMEDOUT|socket|network/i.test(String(e?.message ?? e));

async function loadSdk(): Promise<Sdk> {
  const c: any = await import('@midnightntwrk/midnight-js-contracts');
  const { Transaction }: any = await import('@midnightntwrk/ledger-v9');
  return {
    createUnprovenCallTx: c.createUnprovenCallTx,
    submitTxAsync: c.submitTxAsync,
    inspect(finalized: any) {
      const tx = finalized.deserialize({ v9: Transaction });
      const ttls = [...tx.intents.values()].map((i: any) => i.ttl.getTime());
      return { txIds: [...tx.identifiers()].map(String), ttl: ttls.length ? Math.min(...ttls) : undefined, ...nullifiersOf(tx) };
    },
  };
}

type Providers = any; type CallOptions = any;

export function createGuardCore(providers: Providers, opts: GuardOptions) {
  const journal = opts.journal;
  const margin = opts.ttlMarginMs ?? 120_000;
  const waitMs = opts.waitMs ?? 120_000;
  const lookupMs = opts.lookupMs ?? 10_000;
  const pollMs = opts.pollMs ?? 1_000;
  const fastDrop = opts.fastDrop ?? false;
  const scope = opts.scope;
  if (scope !== undefined && (typeof scope !== 'string' || !scope)) throw new Error('call-guard: scope must be a non-empty string (e.g. walletProvider.getCoinPublicKey())');
  const scopeNow = opts.scopeNow;
  if (scopeNow !== undefined && typeof scopeNow !== 'function') throw new Error('call-guard: scopeNow must be a function returning the current account (as scope)');
  if (scopeNow && scope === undefined) throw new Error('call-guard: scopeNow needs scope (the account this guard works for)');
  if (!opts.chain && !opts.indexerUri) throw new Error('call-guard: give indexerUri (the chain decides when a missing tx can be dropped; a local clock is never used)');
  const chain: ChainReader = opts.chain ?? indexerChain(opts.indexerUri!, lookupMs);
  const registry = opts.coinCheck || null;
  const live = opts.liveness;
  if (!live) throw new Error('call-guard: liveness missing (import createCallGuard from the package entry point)');
  let sdk: Sdk | undefined = opts.sdk;
  const emit = (e: GuardEvent) => { try { opts.onEvent?.(e); } catch { /* a UI handler must not break the call */ } };
  const why = (err: unknown) => String((err as Error)?.message ?? err).slice(0, 120);
  // I18: the liveness lock (in-process / Web Locks) and, if the journal has one, its cross-process lock (FileJournalStore).
  // fn gets held(): false once the journal saw its cross-process lock taken over (callTx then sends nothing).
  // I30: withLock ends as fn ended (its value or its error), whatever the release does. A failing release is a
  // 'warning' event and a line in cleanup (callTx puts that array on its result and on CallNotStoredError).
  const withLock = <T>(key: string, fn: (held: () => boolean) => Promise<T>, cleanup?: string[]): Promise<T | typeof BUSY> => live.withLock(key, async () => {
    const release = journal.hold ? await journal.hold(key) : null;
    if (journal.hold && !release) return BUSY;
    let out: { ok: true; v: T } | { ok: false; x: unknown };
    try { out = { ok: true, v: await fn(() => !release?.lost?.()) }; } catch (x) { out = { ok: false, x }; }
    if (release) {
      try { await release(); }
      catch (err) {
        const detail = `the cross-process lock of this private state could not be released (${why(err)}); the result above stands`;
        cleanup?.push(detail); emit({ kind: 'warning', key, code: 'hold-release-failed', detail });
      }
    }
    if (!out.ok) throw out.x;
    return out.v;
  });
  const ps = (addr: string) => providers.privateStateProvider.forContract ? providers.privateStateProvider.forContract(addr) : providers.privateStateProvider;
  const iso = () => new Date().toISOString();

  /** Rewrite the entry. The in-memory entry changes only after the write succeeded, so it never claims more than the journal holds (I19). */
  async function update(e: JournalEntry, patch: Partial<JournalEntry>) {
    const next = { ...e, ...patch, updatedAt: iso() };
    checkTransition(e, next);
    await journal.put(next);
    Object.assign(e, next);
  }

  /**
   * I28: is the store still this guard's account? Asked right before the private-state store is read or written.
   * { ok: false } carries what settle reports: 'foreign' (another account is current) or 'offline' (scopeNow threw).
   */
  async function scopeHere(where: string): Promise<{ ok: true } | { ok: false; outcome: 'foreign' | 'offline'; detail: string }> {
    if (!scopeNow) return { ok: true };
    let now: unknown;
    try { now = await scopeNow(); }
    catch (err) { return { ok: false, outcome: 'offline', detail: `cannot tell the wallet's current account ${where} (scopeNow threw: ${why(err)}): nothing read or written, journal entry kept` }; }
    if (now === scope) return { ok: true };
    return { ok: false, outcome: 'foreign', detail: `the wallet's current account (${short(now)}) is not this guard's (${short(scope)}) ${where}: nothing read or written, journal entry kept; it is settled when that account is current again (I28)` };
  }
  /** I28 after a store write: a throw -> 'offline' (entry kept); another account -> InvariantError('I28') (entry kept). */
  async function scopeAfterWrite(where: string): Promise<{ outcome: 'offline'; detail: string } | null> {
    if (!scopeNow) return null;
    let now: unknown;
    try { now = await scopeNow(); }
    catch (err) { return { outcome: 'offline', detail: `${where}, but the wallet's current account cannot be told (scopeNow threw: ${why(err)}): journal entry kept; reconcile() finishes it` }; }
    checkStoreScope(scope, now, where);
    return null;
  }
  /** I27/I29: why an entry is not this guard's, for refusals. */
  const notOurs = (e: JournalEntry) => e.scope === undefined
    ? `this entry was written without a scope, so its account is unknown (I29: ${UNSCOPED_WAY})`
    : `this entry was written for another account (scope ${String(e.scope).slice(0, 12)}…)`;

  /**
   * One look at the chain for this entry. Never throws: no answer is { ok: false }.
   * The network comes from the same indexer request as the lookups (I14): a cached or separately read genesis could
   * belong to another network than the answer.
   */
  async function look(e: JournalEntry): Promise<Extract<Observation, { pre: false }>['chain']> {
    try {
      const answer = await chain.observe(e.txIds!);
      if (e.network && !answer.network) return { ok: false, why: 'the chain reader gave no network (genesis hash) with its answer' };
      return { ok: true, answer, network: answer.network };
    } catch (err) { return { ok: false, why: why(err) }; }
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
      const seg = segs.length ? `segments ${segs.map((g: any) => `${String(g.id).slice(0, 8)} ${g.success ? 'ok' : 'failed'}`).join(', ')}` : '';
      const calls = cls.length ? `calls ${cls.map((c: any) => `${c.address.length > 16 ? `${c.address.slice(0, 12)}…` : c.address}${typeof c.entryPoint === 'string' && c.entryPoint ? `:${c.entryPoint.slice(0, 40)}` : ` (${typeof c.kind === 'string' ? c.kind.slice(0, 40) : 'ContractAction'})`}`).join(', ')}` : '';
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
      const said: JournalState = back?.id === e.id ? 'kept' : 'unknown';
      checkCleanupClaim(said, back, e.id);
      return { journal: said, note: said === 'kept'
        ? `; removing its journal entry failed (${why(err)}): the entry is kept, the next reconcile() removes it`
        : `; removing its journal entry failed (${why(err)}) and ${readErr !== undefined ? `reading it back failed too (${why(readErr)})` : back ? 'another entry is there now' : 'it reads as gone'}: whether it is gone for good is unknown` };
    }
  }

  type Settled = { outcome: Outcome; detail: string; journal: JournalState; found?: ChainAnswer['found']; retryAfterMs?: number; storedHash?: string };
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
    let back: JournalEntry | null = null; try { back = await journal.get(e.key); } catch { back = null; }
    const left: JournalState = back !== null && back.id === e.id ? 'kept' : 'unknown'; checkCleanupClaim(left, back, e.id);
    return { journal: left, note: `; ${LOST} after the save, so its journal entry is left to that process (I34)${left === 'kept' ? ': the entry is kept, the next reconcile() removes it' : ''}` };
  }
  /**
   * Read the stored private state's hash, only while this guard's account is current (I28: looked at before and after
   * the read). I26: a stored state outside the journalable range can't be compared by hash (a Map hashes as {}). It can't
   * be the journaled prev or next (both are in range), so it is marked "out-of-range:<path>": decide() gives 'conflict'
   * (nothing written, entry kept, resolve() decides). Never 'already saved', never a save over it.
   */
  async function readStored(e: JournalEntry, what: string): Promise<{ ok: true; hash: string; outOfRange?: JournalValueError } | { ok: false; outcome: 'foreign' | 'offline'; detail: string }> {
    const gate = await scopeHere(`before ${what} reads its private state`); if (!gate.ok) return gate;
    const stored = await ps(e.contractAddress).get(e.privateStateId);
    const gate2 = await scopeHere(`while ${what} read its private state`); if (!gate2.ok) return gate2;
    try { assertJournalable(stored, 'stored private state'); return { ok: true, hash: stateHash(stored) }; }
    catch (err) { if (!(err instanceof JournalValueError)) throw err; return { ok: true, hash: `out-of-range:${err.path}`, outOfRange: err }; }
  }
  /** Decide one entry and carry out the decision. ans: a chain answer already in hand (callTx's wait loop). */
  async function settle(e: JournalEntry, held: () => boolean, ans?: Extract<Observation, { pre: false }>['chain']): Promise<Settled> {
    let o: Observation;
    let outOfRange: JournalValueError | undefined;
    const other = otherScope(e, scope); // I27: another account's entry is neither looked up nor compared with this account's store
    if (isPreSubmit(e)) o = { pre: true, ownerAlive: live.alive(e.owner, e.updatedAt), scope };
    else {
      const c = other ? { ok: false as const, why: 'entry of another account' } : !e.txIds?.length || !validTtl(e.ttl) ? { ok: false as const, why: 'no tx ids or no valid TTL' } : ans ?? await look(e);
      let storedHash: string | undefined;
      if (c.ok && c.answer.found?.status === 'SucceedEntirely') {
        const st = await readStored(e, 'settling'); if (!st.ok) return keep(st);
        storedHash = st.hash; outOfRange = st.outOfRange;
      }
      o = { pre: false, chain: c, storedHash, scope };
    }
    let d = decide(e, o, margin, fastDrop);
    checkDecision(e, o, d, margin, fastDrop);
    if (outOfRange && d.outcome === 'conflict') d = { ...d, detail: `${d.detail.split(',')[0]}, but the stored private state holds ${outOfRange.kind} at ${outOfRange.path}, which cannot be compared (I26): not overwritten, entry kept; decide with resolve()` };
    // I32: conflict and undecidable go to a person; they carry the hash of the stored state they were decided against, so
    // resolve() applies the decision only to that state. For undecidable it is read here just to be shown (decide() did
    // not use it).
    let shown = o.pre ? undefined : o.storedHash;
    if ((d.outcome === 'conflict' || d.outcome === 'undecidable') && shown === undefined) {
      const st = await readStored(e, 'settling'); if (!st.ok) return keep(st);
      shown = st.hash;
    }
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
    const rm = d.action === 'none' ? { journal: 'kept' as const, note: '' } : lost ? await leftToHolder(e) : await removeEntry(e);
    return { outcome: d.outcome, detail: d.detail + callInfo(found) + rm.note, journal: rm.journal, retryAfterMs: d.retryAfterMs, found,
      ...(d.outcome === 'conflict' || d.outcome === 'undecidable' ? { storedHash: shown } : {}) };
  }

  /** callTx after submit: ask the chain every pollMs until the tx shows up or waitMs passes (the SDK waits forever). */
  async function waitLanding(e: JournalEntry, held: () => boolean) {
    const end = performance.now() + waitMs;
    let last = await look(e);
    while (!(last.ok && last.answer.found) && performance.now() + pollMs < end) {
      await new Promise((r) => setTimeout(r, pollMs));
      const next = await look(e);
      if (next.ok || !last.ok) last = next; // keep the latest explicit answer over a later failure
    }
    return settle(e, held, last);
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
   * Same options as midnight-js submitCallTx (privateStateId required). Returns { txId, status, blockHeight, journal,
   * cleanup } once the new private state is stored (I31: also when only the journal clean-up failed, journal 'kept' /
   * 'unknown'; I30: cleanup lists failed clean-up steps).
   */
  async function callTx(options: CallOptions): Promise<CallResult> {
    const { contractAddress, privateStateId } = options;
    if (!privateStateId) throw new NotSentError('call-guard: callTx needs privateStateId (calls without private state need no guard)');
    const key = keyOf(contractAddress, privateStateId, scope);
    const cleanup: string[] = []; // I30: filled by withLock after callTxLocked ended; the same array sits on the result / error
    const sent = { handed: false }; // I35: set right before the node's submitTx is called
    let r: CallResult | typeof BUSY;
    try { r = await withLock(key, (held) => callTxLocked(options, key, held, cleanup, sent), cleanup); }
    catch (err) { throw sent.handed ? err : notSent(err); }
    if (r === BUSY) {
      // I33: the one journal read whose failure is read as "none": it only names the other call in the message.
      const other = await journal.get(key).catch(() => null);
      throw new PendingCallError(other ?? ({ id: '--------', circuitId: '?', phase: 'reserved' } as JournalEntry), 'another call or reconcile on this private state is running (this process, another process or another tab)');
    }
    return r;
  }

  async function callTxLocked(options: CallOptions, key: string, held: () => boolean, cleanup: string[], sent: { handed: boolean }): Promise<CallResult> {
    const { contractAddress, privateStateId, circuitId } = options;
    sdk ??= await loadSdk();
    const network = await chain.genesis(); // before anything is reserved: no indexer, no call
    // I28: the store and the wallet must be this guard's account before anything is reserved or built.
    const acct = await scopeHere('when the call starts');
    if (!acct.ok) throw new NotSentError(`call-guard: ${acct.detail.replace(/: nothing read or written, journal entry kept.*$/, '')}; not sent (nothing journaled). Create the providers and the guard for the current account`);
    const entry: JournalEntry = {
      key, id: globalThis.crypto.randomUUID(), contractAddress, privateStateId, circuitId, phase: 'reserved', network,
      ...(scope !== undefined ? { scope } : {}), owner: live.me(), createdAt: iso(), updatedAt: iso(),
    };
    // I27 upgrade: an unscoped entry (written before scope was passed) for the same pair still holds this private state's
    // open call. A scoped guard never settles it (I29, its account is unknown); until a guard without scope on the account
    // that made it settles it, no scoped call starts beside it.
    if (scope !== undefined) {
      // Not caught (Fable F4 must-fix 1): an unreadable legacy entry or a failed read blocks this call, as on the own slot
      // below; discard(legacy key) or a working read lets it go on. Reading it as "none" would open a second call.
      const legacy = await journal.get(keyOf(contractAddress, privateStateId)); // throws: blocked until fixed or discarded
      if (legacy && legacy.scope === undefined) throw new PendingCallError(legacy, `an earlier call on this private state, journaled without a scope, is not settled yet; ${UNSCOPED_WAY}`);
    }
    // 1. Take the slot. One open call per private state, across processes.
    for (let attempt = 0; !(await journal.create(entry)); attempt++) {
      const other = await journal.get(key); // throws JournalUnreadableError: blocked until fixed or discarded
      // Gone again (settled meanwhile) or provable debris the store did not clear yet: try again a few times. Never
      // removed here without an id: a file that reads as none may be another process's create() in progress (I9).
      if (!other) { if (attempt < 3) continue; throw new PendingCallError({ id: '--------', circuitId: '?', phase: 'reserved' } as JournalEntry, 'the journal slot of this private state is being written by another process (or holds an empty file younger than a minute)'); }
      if (attempt === 0 && isPreSubmit(other) && !live.alive(other.owner, other.updatedAt)) {
        if (!held()) throw new PendingCallError(other, `${LOST}; nothing removed, not sent (I34)`);
        await journal.remove(key, other.id); continue;
      }
      throw new PendingCallError(other, other.phase === 'reserved' || other.phase === 'built'
        ? 'another call on this private state is in progress (other tab, process or a concurrent call)'
        : 'an earlier call on this private state was submitted and is not settled yet; run reconcile()');
    }

    let rejected = false;
    const t0 = performance.now(); let tSubmit = 0;
    try {
      // 2. Build, journal the candidate state BEFORE proving.
      const prev = await ps(contractAddress).get(privateStateId);
      // I26: both states must survive the journal and the hash exactly, else refuse before anything is journaled or
      // sent (the slot is freed below: pre-submit). A Map/Set/Date would silently become {} (state lost or corrupted).
      assertJournalable(prev, 'stored private state');
      const unproven = await sdk.createUnprovenCallTx(providers, options);
      const next = unproven.private.nextPrivateState;
      assertJournalable(next, 'nextPrivateState');
      await update(entry, { phase: 'built', prevHash: stateHash(prev), nextHash: stateHash(next), nextPrivateState: next });
      emit({ kind: 'journal', entry: entryInfo(entry) });

      // 3. Wrap only this call's submit: learn tx ids and TTL before the bytes leave.
      const inner = providers.midnightProvider;
      const midnightProvider = Object.create(inner);
      midnightProvider.submitTx = async (finalized: any) => {
        const info = sdk!.inspect(finalized);
        if (!info.ttl) throw new Error('call-guard: transaction has no TTL, so a missing tx could never be dropped safely; not submitted');
        // I21: only hex ids are journaled (the chain can only answer for those). 0x is stripped; anything else: not sent.
        const txIds = (info.txIds ?? []).map(normTxId);
        if (!txIds.length || txIds.some((t) => t === null)) throw new Error(`call-guard: transaction id ${txIds.length ? `"${String(info.txIds[txIds.indexOf(null)]).slice(0, 20)}" is not hex` : 'missing'}, so the chain could never be asked about it; not submitted`);
        info.txIds = txIds as string[];
        if (registry) {
          const conflicts = await registry.claim({ label: entry.id, pid: entry.owner.pid, at: Date.now(), ttl: info.ttl, zswap: info.zswap, dust: info.dust });
          if (conflicts.length) throw new CoinConflictError(conflicts);
        }
        // Fable F2 recommendation 3: the cross-process hold was broken and re-taken by another process (this one was
        // frozen past holdStaleMs): it may be settling this key now, so nothing is sent (still pre-submit: entry dropped).
        if (!held()) throw new PendingCallError(entry, 'the cross-process lock of this private state was taken over by another process while this call was building; not submitted');
        // I28: the account changed while building / proving (a store that follows the wallet): not sent (still pre-submit).
        const acctNow = await scopeHere('right before submitting');
        if (!acctNow.ok) throw new NotSentError(`call-guard: ${acctNow.detail.replace(/: nothing read or written, journal entry kept.*$/, '')}; not submitted`);
        const ttl = new Date(info.ttl).toISOString();
        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl });
        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);
        let id: unknown;
        sent.handed = true; // I35: from here on no error of this call is "not sent" (the node may have the bytes)
        try { id = await inner.submitTx.call(inner, finalized); }
        catch (err) { if (isNodeRejection(err)) rejected = true; throw err; }
        tSubmit = performance.now();
        // The node's own id is added only if it is hex (after stripping 0x); the inspected ids are already journaled (I21).
        const nid = normTxId(typeof id === 'string' ? id : String(id));
        await update(entry, { phase: 'submitted', txIds: nid === null || entry.txIds!.includes(nid) ? entry.txIds : [nid, ...entry.txIds!] });
        emit({ kind: 'submitted', entry: entryInfo(entry) });
        return id;
      };
      await sdk.submitTxAsync({ ...providers, midnightProvider }, { unprovenTx: unproven.private.unprovenTx, circuitId });
    } catch (err) {
      // Not handed over: nothing can land, drop. Refused by the node (1010): dropped at once only with fastDrop; by
      // default it is settled from the chain like a transport error (a retrying wallet can report 1010 for a tx that
      // already landed), so it stays pending until chain time passes TTL + margin.
      await registry?.release(entry.id).catch(() => {});
      if (err instanceof InvariantError) throw err; // change nothing more; reconcile() decides from the chain
      // (I34: a refused submitting entry is not removed once the lock is lost; the new holder's reconcile drops it after TTL.
      // A never-sent reservation of this call is always freed.)
      // I35: never handed over, or refused by the node under fastDrop (taken as final): the error says "not sent".
      if (isPreSubmit(entry) || (rejected && fastDrop)) { if (isPreSubmit(entry) || held()) await journal.remove(key, entry.id).catch(() => {}); throw notSent(err); }
      // Handed over but the submit call failed (transport error or node refusal): it may still land. Ask the chain once.
      const r = await settleOrKeep(entry, () => settle(entry, held));
      emit({ kind: 'settled', entry: entryInfo(entry), outcome: r.outcome, detail: `${r.detail} (submit reported: ${String((err as Error)?.message ?? err).slice(0, 80)})`, ms: performance.now() - t0, journal: r.journal, ...shownHash(r) });
      if (r.outcome === 'stored') return { ...r.found!, journal: r.journal, cleanup };
      throw new CallNotStoredError(entry, r.outcome, rejected ? `${r.detail} (the node refused it: ${why(err)})` : r.detail, r.retryAfterMs, { journal: r.journal, cleanup, storedHash: r.storedHash });
    }

    // 4. Wait for the block, bounded (the SDK waits forever). Then settle exactly as reconcile would.
    try {
      const r = await settleOrKeep(entry, () => waitLanding(entry, held));
      emit({ kind: 'settled', entry: entryInfo(entry), outcome: r.outcome, detail: r.detail, ms: performance.now() - t0, windowMs: tSubmit ? performance.now() - tSubmit : undefined, journal: r.journal, ...shownHash(r) });
      if (r.outcome === 'stored') return { ...r.found!, journal: r.journal, cleanup };
      throw new CallNotStoredError(entry, r.outcome, r.detail, r.retryAfterMs, { journal: r.journal, cleanup, storedHash: r.storedHash });
    } finally {
      await registry?.release(entry.id).catch(() => {});
    }
  }

  /**
   * callTx's settle: a failing private-state store (get/set) is reported as 'offline', never as a bare error.
   * InvariantError passes through unchanged. A journal remove never gets here (removeEntry does not throw), so on this
   * path removing was not attempted and the entry is still there (I31 'kept').
   */
  const shownHash = (r: Settled) => (r.storedHash !== undefined ? { storedHash: r.storedHash } : {});
  async function settleOrKeep(e: JournalEntry, run: () => Promise<Settled>): Promise<Settled> {
    try { return await run(); }
    catch (err) {
      if (err instanceof InvariantError) throw err;
      return { outcome: 'offline', detail: `not settled: ${why(err)} (nothing was removed from the journal; reconcile() settles it)`, journal: 'kept' };
    }
  }

  /** Settle every journaled call. Call it on startup and when the network comes back. */
  async function reconcile(): Promise<SettleResult[]> {
    const { entries, unreadable } = await journal.list();
    const out: SettleResult[] = [];
    for (const u of unreadable) {
      out.push({ key: u.key, outcome: 'unreadable', detail: u.error, ms: 0, journal: 'kept' });
      emit({ kind: 'settled', entry: { key: u.key }, outcome: 'unreadable', detail: u.error, ms: 0, journal: 'kept' });
    }
    let broken: unknown; // I23: one entry's failure must not stop the others; an InvariantError is rethrown at the end
    for (const e of entries) {
      const t = performance.now();
      let got: Settled | null | typeof BUSY;
      // I33: the read again under the lock is not caught here: only "none" or another id skips the entry. A failed read
      // is this entry's result (offline, or unreadable), kept, and the other entries go on.
      try { got = await withLock(e.key, async (held) => { const cur = await journal.get(e.key); return cur?.id === e.id ? settle(cur, held) : null; }); }
      catch (err) {
        if (err instanceof InvariantError) broken ??= err;
        got = err instanceof JournalUnreadableError
          ? { outcome: 'unreadable', detail: why(err), journal: 'kept' }
          : { outcome: 'offline', detail: `not settled this time (${err instanceof InvariantError ? 'invariant' : 'error'}): ${String((err as Error)?.message ?? err).slice(0, 120)}`, journal: 'kept' };
      }
      if (got === null) continue; // settled or replaced meanwhile
      const r: Settled = got === BUSY ? { outcome: 'busy', detail: 'another call or reconcile is working on this private state (this process or another tab)', journal: 'unknown' } : got;
      const ms = performance.now() - t;
      const info = entryInfo(e);
      emit({ kind: 'settled', entry: info, outcome: r.outcome, detail: r.detail, ms, journal: r.journal, ...shownHash(r) });
      out.push({ key: e.key, entry: info, outcome: r.outcome, detail: r.detail, ms, retryAfterMs: r.retryAfterMs, journal: r.journal, ...shownHash(r) });
    }
    if (broken) throw broken;
    return out;
  }

  /**
   * The developer's decision for a 'conflict' or 'undecidable' entry. The chain is asked again first:
   * allowed only when it shows the tx landed (SucceedEntirely or FailFallible). Never runs on its own.
   * 'store' saves the journaled next state, 'drop' keeps the stored one, { set } stores a merged state.
   * I32: seen is what the person was shown: { id: entry.id, storedHash } from the same reconcile() result or
   * CallNotStoredError, for every action ('drop' keeps exactly that stored state). Another entry, another stored state, or
   * a call that is no longer a person's decision (decide() on what the chain and the store show now is not conflict /
   * undecidable: reconcile() settles it) -> StaleDecisionError, nothing changed.
   */
  async function resolve(key: string, action: 'store' | 'drop' | { set: unknown }, seen: Seen): Promise<ResolveRecord> {
    if (typeof action === 'object') assertJournalable(action?.set, 'resolve({ set })'); // I26: before anything is read or written
    const name = typeof action === 'string' ? `'${action}'` : '{ set }';
    if (!seen || typeof seen !== 'object' || typeof seen.id !== 'string' || !seen.id) throw new Error(`call-guard: resolve(key, ${name}, seen) needs seen = { id, storedHash } from the reconcile() result or CallNotStoredError that was shown (I32); nothing is changed`);
    if (typeof seen.storedHash !== 'string' || !seen.storedHash) throw new Error(`call-guard: resolve(key, ${name}, seen) needs seen.storedHash (the stored state the decision was made on, from the same result; 'drop' too, it keeps that state) (I32); nothing is changed`);
    const r = await withLock(key, (held) => resolveLocked(key, action, seen, held));
    if (r === BUSY) throw new Error('call-guard: another call or reconcile on this private state is running (this process or another tab); try again');
    return r;
  }
  async function resolveLocked(key: string, action: 'store' | 'drop' | { set: unknown }, seen: Seen, held: () => boolean): Promise<ResolveRecord> {
    const e = await journal.get(key);
    if (!e || e.id !== seen.id) throw new StaleDecisionError(key, seen, { id: e?.id }, e ? `the journal entry of this private state is another call now (${String(e.id).slice(0, 8)}, shown: ${seen.id.slice(0, 8)})` : 'the journal entry that was shown is gone');
    if (otherScope(e, scope)) throw new Error(`call-guard: ${notOurs(e)}; resolve() it with a guard for that account${e.scope === undefined ? ' (a guard without scope)' : ''}. Nothing is changed`);
    if (isPreSubmit(e) || !e.txIds?.length) throw new Error('call-guard: resolve() is only for submitted calls the chain has answered; this one was never sent (reconcile drops it)');
    const c = await look(e);
    if (!c.ok) throw new Error(`call-guard: cannot ask the chain, so nothing is changed: ${c.why}`);
    if (c.network && e.network && c.network !== e.network) throw new Error('call-guard: entry is from another network; use discard()');
    const s = c.answer.found?.status;
    if (s !== 'SucceedEntirely' && s !== 'FailFallible') throw new Error(`call-guard: the chain shows ${s ?? 'no such tx yet'}; resolve() is only for landed calls (conflict or undecidable). Run reconcile().`);
    // I32 (가): every action, 'drop' too, applies only to the stored state the person saw ('drop' keeps it: if it changed,
    // e.g. restored to the call's starting state, reconcile() may store the candidate itself and 'drop' would lose it).
    const st = await readStored(e, 'resolve()');
    if (!st.ok) throw new Error(`call-guard: ${st.detail}. Nothing is changed`);
    const now = st.hash;
    if (now !== seen.storedHash) throw new StaleDecisionError(key, seen, { id: e.id, storedHash: now }, 'the stored private state changed since the decision was shown');
    // I32 (나): only while it is still a person's decision: decide() on the same observation settle() would make. Anything
    // else (stored / already saved) is reconcile()'s to carry out; a seen made up from the current values does not pass.
    const d = decide(e, { pre: false, chain: c, storedHash: now, scope }, margin, fastDrop);
    if (d.outcome !== 'conflict' && d.outcome !== 'undecidable') throw new StaleDecisionError(key, seen, { id: e.id, storedHash: now }, `this call is not a person's decision now: reconcile() settles it by itself (${d.outcome}: ${d.detail.slice(0, 80)})`);
    checkSeen(e, now, seen, typeof action === 'string' ? action : 'set', s);
    if (action !== 'drop') {
      const value = action === 'store' ? e.nextPrivateState : action.set;
      // Compared with the hash of the value just written, not e.nextHash: an rc1 entry carries an rc1-style (key order)
      // hash, which would report a false I5 after a successful store (Fable F2 recommendation 1). For an rc2+ entry the
      // two are equal (the journaled candidate is in the I26 range).
      const want = stateHash(value);
      if (!held()) throw new Error(`call-guard: ${LOST}; resolve() wrote nothing (I34). Nothing is changed: run reconcile() and decide again`);
      const gate = await scopeHere('before resolve() writes its private state');
      if (!gate.ok) throw new Error(`call-guard: ${gate.detail}. Nothing is changed`);
      await ps(e.contractAddress).set(e.privateStateId, value);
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
    const rm = lost ? await leftToHolder(e) : await removeEntry(e);
    const rec: ResolveRecord = { key, action: typeof action === 'string' ? action : 'set', entry: entryInfo(e), journal: rm.journal };
    emit({ kind: 'resolved', ...rec, ...(rm.note ? { detail: rm.note.slice(2) } : {}) });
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
   * discard(key) without id removes only an unreadable entry.
   */
  async function discard(key: string, opts?: DiscardOptions): Promise<DiscardRecord | null> {
    if (opts?.force && !(typeof opts.reason === 'string' && opts.reason.trim())) throw new Error('call-guard: discard(key, { force: true }) needs a reason (it is put in the resolved event)');
    const r = await withLock(key, (held) => discardLocked(key, opts, held));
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
    const here = await chain.genesis();
    if (e.network && e.network !== here) {
      checkSeen(e, undefined, { id: seenId }, 'discard');
      stillHeld();
      await journal.remove(key, e.id);
      return done({ key, action: 'discard', entry: entryInfo(e), detail: `written on another network (genesis ${e.network.slice(0, 12)}…)${opts?.reason ? `; reason: ${opts.reason}` : ''}` });
    }
    const stuck = stuckReason(e);
    if (!stuck) throw new Error('call-guard: entry is readable and from this network; use reconcile() or resolve()');
    if (!opts?.force) throw new Error(`call-guard: entry is readable and from this network; use reconcile() or resolve(). It can never be settled from the chain (${stuck}): only discard(key, { force: true, reason }) removes it, losing its candidate private state`);
    // I1 for force: if any id can be asked, the chain must answer and must not show it landed.
    if (!isPreSubmit(e) && e.txIds?.some((t) => normTxId(t) === t)) {
      let a: ChainAnswer;
      try { a = await chain.observe(e.txIds); }
      catch (err) { throw new Error(`call-guard: cannot ask the chain about this entry's tx ids, so nothing is changed: ${why(err)}`); }
      if (e.network && a.network !== e.network) throw new Error('call-guard: the chain answer is not from this entry\'s network; nothing is changed');
      const s = a.found?.status;
      if (s === 'SucceedEntirely' || s === 'FailFallible') throw new Error(`call-guard: the chain shows this tx landed (${s}); use resolve(), not discard()`);
    }
    checkSeen(e, undefined, { id: seenId }, 'discard');
    stillHeld();
    await journal.remove(key, e.id);
    return done({ key, action: 'force-discard', entry: entryInfo(e), detail: `${stuck}; reason: ${opts.reason!.trim()}` });
  }

  /** Read-only: what is journaled right now (sanitized copies, I25; the raw store is the caller's own JournalStore). */
  const pending = async () => { const l = await journal.list(); return { entries: l.entries.map(entryInfo), unreadable: l.unreadable }; };

  return { callTx, reconcile, resolve, discard, pending };
}
