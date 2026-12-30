// The decision table, as a pure function: no I/O, no node: or browser APIs. guard.ts gathers the observations,
// calls decide(), then carries out the action. Order follows DESIGN.md / docs/DECISIONS.md.
//
// Principles:
//  1. Never drop unless the chain proves the tx can't land: not handed to the node, or an EXPLICIT answer for its ids
//     whose chain time is past TTL + margin (empty, or FailEntirely). A lookup that hangs, times out or errors is NOT
//     "not found". FailEntirely before TTL + margin is not proof by default: it leaves no replay protection in the
//     ledger, so the same bytes can still land. (The fastDrop option that dropped it at once is gone: ACCEPTANCE-RC3 #4.)
//  2. If the chain can't be asked, don't decide (offline): keep the entry.
//  3. Never overwrite a private state that changed since the call began (conflict).
//  4. Never settle another account's entry (I27): an entry whose scope differs from the guard's is foreign, kept.
//     An entry written without a scope is foreign to a guard with one (I29): its owner is unknown.
//  5. An answer read by another ledger era's code is no proof that a tx did NOT land (I37, B8): an entry written for
//     another era than the guard's is never dropped; a landing it shows is still settled (stored / conflict / undecidable).

import { sameScope } from './account.ts';
import { stateless, type SettleReason } from './types.ts';
export type { SettleReason } from './types.ts';

export type Outcome =
  | 'stored'       // landed SucceedEntirely: new private state saved (or already saved)
  | 'dropped'      // can never land, or failed entirely: private state unchanged
  | 'pending'      // explicit "not found", chain time before TTL + margin: wait
  | 'offline'      // the chain could not be asked (or gave no answer): wait
  | 'undecidable'  // landed partly (FailFallible): the developer decides with resolve()
  | 'conflict'     // landed, but the stored private state changed meanwhile: the developer decides with resolve()
  | 'busy'         // another live call owns this pre-submit entry
  | 'unreadable'   // entry cannot be decrypted: discard() or fix the password
  | 'foreign';     // entry was written on another network (genesis differs, or block 1 differs / came after its TTL: a re-created network, I14; discard() to remove), for another account (scope differs, I27) or without a scope while the guard has one (I29): kept, shown

export type TxStatus = 'SucceedEntirely' | 'FailFallible' | 'FailEntirely';

/**
 * One answer from the chain for a set of tx ids. found === null means the indexer explicitly answered "none of these".
 * time: chain time read BEFORE the lookups (indexer.ts). network: genesis hash read in the same request as the lookups.
 * origin (I14): block 1 of the chain, read in the same request: null when the chain has no block 1 yet, absent when the
 * reader does not give it.
 */
export interface ChainAnswer {
  time: Date; found: { txId: string; status: TxStatus; blockHeight?: number; segments?: Segment[]; calls?: ContractCallInfo[] } | null; network?: string; origin?: ChainOrigin | null;
  /**
   * I14 (REPORT §2 아): the indexer's head is past block 1 but it has no block 1 (origin null): its history is not complete
   * (pruned, or a broken replica), so an empty answer or a FailEntirely proves nothing. Only a landing it shows is acted on.
   */
  pruned?: true;
}
/**
 * I14 (B1, devnet 2026-12-21): which chain INSTANCE this is. A re-created network can keep its genesis (a local devnet
 * `down` + `up` with CFG_PRESET=dev gives block 0 9bfc84eb…cd9c every time; block 0's time is fixed too), but block 1 is
 * made when the chain starts: it carries that time, so its hash differs per instance.
 */
export interface ChainOrigin { hash: string; time: Date }
/**
 * Read-only per-call detail from the indexer (src/chain/indexer.ts), when it gives it: which segments of the tx
 * succeeded and which contract entry points it called. Shown in event/result detail; decide() reads only the segments, and only to
 * see that the ones a call is in failed (I150).
 */
export interface Segment { id: number; success: boolean }
export interface ContractCallInfo { kind: string; address: string; entryPoint?: string }

export interface EntryFacts {
  phase: 'reserved' | 'built' | 'submitting' | 'submitted';
  prevHash?: string; nextHash?: string; txIds?: string[]; ttl?: string; network?: string;
  origin?: string; // I14: hash of block 1 of the chain the call was made on (absent: not known when it was written)
  scope?: string; // I27: the account the entry was written for
  era?: string;   // B8/I37: the ledger era the call was built for (absent: UNMARKED_ERA)
  refused?: string; // I35 (REPORT §1): the wallet said it refused to send it (reason 'refused-until-ttl' while pending)
  refusedBy?: string; // I110: 'node': the node refused it, not the wallet (words only)
  passedBy?: string; // I35 (S8): a refused call a later call went past while it was open (reason 'double-landing' once it lands)
  cancelled?: string; // I54: a person stopped it before anything was handed over: it never will be
  privateStateId?: string; // '' (I56): a call without private state
  passedRefused?: readonly string[]; // I35 (S8): a call that went past refused calls still open (its "already saved" is no proof)
  fallibleIn?: readonly number[]; // I150: the segments that hold all this call does
}

/**
 * I150: the chain recorded this call as FailFallible and says that every segment the call has anything in failed: nothing of it is
 * on chain. Positive proof only: the entry names its segments, and the answer names each of them as failed.
 */
export const noEffect = (e: { fallibleIn?: readonly number[] }, found: ChainAnswer['found'] | undefined): boolean =>
  found?.status === 'FailFallible' && Array.isArray(e.fallibleIn) && e.fallibleIn.length > 0
  && e.fallibleIn.every((id) => { const s = found.segments?.filter((x) => x.id === id) ?? []; return s.length === 1 && s[0].success === false; });
/** The chain shows this call, or part of it, on chain. */
export const landedShown = (e: { fallibleIn?: readonly number[] }, found: ChainAnswer['found'] | undefined): boolean =>
  found?.status === 'SucceedEntirely' || (found?.status === 'FailFallible' && !noEffect(e, found));

/**
 * scope: the guard's own account (GuardOptions.scope), undefined when the guard runs without one.
 * era (B8/I37): the ledger era the guard's code reads (its SDK's); undefined: era is not compared (decide() alone, tests).
 */
export type Observation =
  | { pre: true; ownerAlive: boolean; scope?: string; era?: string }
  | { pre: false; chain: { ok: true; answer: ChainAnswer; network?: string } | { ok: false; why: string; /** I241: it answered, and this version cannot read it (a class name). */ fault?: string }; storedHash?: string; scope?: string; era?: string; /** I541: the chain shows a refused call that this one went past (passedRefused). Absent: it shows none now. */ pastLanded?: boolean };

/** B8: the ledger era call-guard builds and reads today (midnight-js CURRENT_LEDGER_ERA for ledger-v9). */
export const LEDGER_ERA = 'v9';
/**
 * B8: the era of an entry that carries none (every entry of this package does): the ledger this package began with.
 */
export const UNMARKED_ERA = 'v9';
/** B8: an entry's ledger era, unmarked entries read as UNMARKED_ERA. */
export const eraOf = (e: { era?: unknown }) => (typeof e.era === 'string' && e.era ? e.era : UNMARKED_ERA);
/** I37: the guard reads another ledger era than the entry was written for (o.era undefined: not compared). */
export const otherEra = (e: { era?: unknown }, o: { era?: string }) => o.era !== undefined && eraOf(e) !== o.era;

/**
 * I27/I29: the entry is not this guard's account's: e.scope ≠ scope, with "no scope" (⊥) as a value of its own.
 * An entry written without a scope (a scope-less guard) is settled only by a guard without scope; a guard
 * with scope never saves, deletes or resolves it, because it cannot tell which account wrote it (I29).
 * I232: a call with private state belongs to the store it was made with, so to the very spelling of the account; one without any has no store, and
 * belongs to the account, however its key was written when it was made.
 */
export const otherScope = (e: { scope?: string; privateStateId?: string }, scope: string | undefined) => e.scope !== scope && !(e.privateStateId === '' && sameScope(e.scope, scope));
/** Text from outside (an indexer, a wallet, an error) for a message: at most n characters, and no control character or one that turns the text around. */
export const said = (s: unknown, n: number): string => { const t = String(s); return (t.length > n ? `${t.slice(0, n)}…` : t).replace(/[\p{Cc}\u200e\u200f\u2028-\u202e\u2066-\u2069]+/gu, ' '); };
export const short = (s: unknown) => (s === undefined ? 'none' : typeof s !== 'string' ? `(${typeof s})` : s.length > 16 ? said(s, 12) : said(s, 16));
/** I29: what to do with an entry written without a scope, as the guard says it (detail, refusals, PendingCallError). */
export const UNSCOPED_WAY = 'settle it on the account that made it with a guard WITHOUT scope (reconcile()), then pass scope again';
const foreignScope = (e: EntryFacts, o: Observation): Decision => ({ outcome: 'foreign', action: 'none', detail: e.scope === undefined
  ? `written without a scope (this guard: ${short(o.scope)}), so its account is unknown: kept; ${UNSCOPED_WAY}`
  : `written for another account (scope ${short(e.scope)}, this guard: ${short(o.scope)}): kept; it is settled when the guard runs with that account's scope` });

/**
 * I14: why an entry is not from the chain instance `now` (block 1 of the chain, as the reader gave it), or null.
 * - the entry carries block 1's hash: another hash is another instance;
 * - the entry carries none (the chain's reader gave no block 1): block 1 made after its TTL + margin means the chain began
 *   after the call could last land, so it was made on an earlier instance.
 * now undefined (the reader gives no block 1) or null (the indexer has no block 1: a network re-created a moment ago, or
 * an indexer re-syncing from block 0): not compared, nothing is known; decide() reads an entry WITH an origin as offline.
 */
export function otherOrigin(e: { origin?: string; ttl?: string }, now: ChainOrigin | null | undefined, marginMs: number): string | null {
  if (now === undefined || now === null) return null;
  const again = 'the network was re-created with the same genesis; kept; discard() it if that chain is gone';
  if (e.origin) return now.hash === e.origin ? null : `written on another instance of this network (block 1 ${short(e.origin)}, now ${short(now.hash)}): ${again}`;
  const t = now.time instanceof Date ? now.time.getTime() : NaN;
  if (Number.isFinite(t) && validTtl(e.ttl) && t > Date.parse(e.ttl) + marginMs) return `written before this chain began (its block 1 is from ${now.time.toISOString()}, past the entry's TTL ${e.ttl} + ${marginMs / 1000} s): ${again}`;
  return null;
}

/** reason: see SettleReason (core/types.ts); set exactly where the table gives one (the prop test checks the pairs). */
export interface Decision { outcome: Outcome; action: 'none' | 'delete' | 'save'; detail: string; retryAfterMs?: number; reason?: SettleReason }

export const isPreSubmit = (e: EntryFacts) => e.phase === 'reserved' || e.phase === 'built';
/** A TTL the decision can use: an ISO string Date.parse reads. A broken one is treated as missing (I17, I21). */
export const validTtl = (ttl: unknown): ttl is string => typeof ttl === 'string' && ttl !== '' && Number.isFinite(Date.parse(ttl));

export function decide(e: EntryFacts, o: Observation, marginMs: number): Decision {
  if (isPreSubmit(e)) {
    if (o.pre !== true) throw new Error('decide: pre-submit entry needs an owner observation');
    if (otherScope(e, o.scope)) return foreignScope(e, o);
    if (e.cancelled) return { outcome: 'dropped', action: 'delete', detail: 'cancelled before anything was handed over', reason: 'never-sent' };
    return o.ownerAlive
      ? { outcome: 'busy', action: 'none', detail: 'another call on this private state is still being built' }
      : { outcome: 'dropped', action: 'delete', detail: 'never handed to the node', reason: 'never-sent' };
  }
  if (o.pre !== false) throw new Error('decide: submitted entry needs a chain observation');
  if (otherScope(e, o.scope)) return foreignScope(e, o);
  if (!e.txIds?.length || !e.ttl) return { outcome: 'undecidable', action: 'none', detail: 'submitted without tx ids or TTL: cannot be decided from the chain', reason: 'no-tx-ids-or-ttl' };
  if (!validTtl(e.ttl)) return { outcome: 'undecidable', action: 'none', detail: `submitted with an unparseable TTL "${String(e.ttl).slice(0, 30)}": cannot be decided from the chain`, reason: 'no-tx-ids-or-ttl' };
  if (!o.chain.ok) return { outcome: 'offline', action: 'none', detail: `no answer from the chain: ${o.chain.why}` };
  if (e.network && o.chain.network && e.network !== o.chain.network) {
    return { outcome: 'foreign', action: 'none', detail: `written on another network (genesis ${e.network.slice(0, 12)}…, now ${o.chain.network.slice(0, 12)}…): kept; discard() it if that network is gone` };
  }
  // I14 (B1): the same genesis is not the same chain. An entry that names its block 1 is settled only on an answer that
  // gives block 1 (else no answer: the chain instance cannot be confirmed), and only on that instance. No block 1 is not
  // another instance: an indexer re-syncing from block 0 gives none for the same chain (a re-created one has it in seconds).
  // I14 (REPORT §2 아, 2026-12-22): an indexer whose head is past block 1 but that has no block 1 (pruned, a broken
  // replica) has an incomplete history and can never confirm the instance: what it does not show (or shows failed) may
  // have landed in a block it no longer holds, so that is no answer; a landing it shows of this very tx id is acted on (the
  // chain the app reads moved: the device follows). Was: no answer at all, so a landed call stayed offline for good.
  const shownLanded = o.chain.answer.found?.status === 'SucceedEntirely' || o.chain.answer.found?.status === 'FailFallible';
  if (o.chain.answer.pruned && !shownLanded) return { outcome: 'offline', action: 'none', detail: `no answer from the chain: the indexer has no block 1 below its head (its history is not complete, pruned?), so ${o.chain.answer.found ? 'a FailEntirely' : 'an empty answer'} proves nothing; kept. Point indexerUri at an indexer with the whole chain, or discard(key, { id, force: true, reason }) once chain time is past its TTL + margin` };
  if (e.origin && o.chain.answer.origin == null && !o.chain.answer.pruned) return { outcome: 'offline', action: 'none', detail: `no answer from the chain: ${o.chain.answer.origin === null ? 'the indexer has no block 1 yet (a network re-created a moment ago, or an indexer still syncing)' : 'the chain reader gave no block 1 with its answer'}, and this entry names the chain instance it was made on (I14)` };
  const elsewhere = otherOrigin(e, o.chain.answer.origin, marginMs);
  if (elsewhere !== null) return { outcome: 'foreign', action: 'none', detail: elsewhere };
  const { time, found } = o.chain.answer;
  const deadline = new Date(e.ttl).getTime() + marginMs;
  const late = time.getTime() > deadline;
  // I37: what would drop this entry (an empty answer or FailEntirely past TTL + margin) was read by another
  // era's code than the entry's: no proof. Kept for a person (undecidable) once it would have been dropped.
  const eraNote = `written for ledger era ${eraOf(e)}, this guard reads era ${o.era}`;
  const crossEra = (what: string): Decision => ({ outcome: 'undecidable', action: 'none', detail: `${what}, but the entry was ${eraNote}: an answer across eras is no proof that it did not land (I37); kept: discard(key, { id, force: true, reason }) once you are sure`, reason: 'cross-era' });
  const cross = otherEra(e, o);
  if (found) {
    const at = `block ${said(found.blockHeight ?? '?', 20)}`;
    if (found.status === 'FailEntirely') {
      if (cross && late) return crossEra(`landed in ${at} as FailEntirely and chain time ${time.toISOString()} is past its TTL ${e.ttl} (+${marginMs / 1000} s)`);
      if (late && !cross) return { outcome: 'dropped', action: 'delete', detail: `landed in ${at} as FailEntirely: nothing changed; chain time ${time.toISOString()} is past its TTL ${e.ttl} (+${marginMs / 1000} s), so the same bytes can no longer land`, reason: 'fail-entirely' };
      return { outcome: 'pending', action: 'none', detail: `landed in ${at} as FailEntirely, which leaves no replay protection: the same bytes could still land until ${e.ttl} (+${marginMs / 1000} s); kept until then (chain time ${time.toISOString()})`, retryAfterMs: deadline - time.getTime(), reason: 'fail-entirely-until-ttl' };
    }
    if (noEffect(e, found) && !cross) return { outcome: 'dropped', action: 'delete', detail: `recorded in ${at} as FailFallible: the only part this call had anything in failed (segment ${e.fallibleIn!.join(', ')}), so nothing of it is on chain; it cannot land again`, reason: 'no-effect' };
    if (found.status === 'FailFallible') return { outcome: 'undecidable', action: 'none', detail: `landed in ${at} as FailFallible: part of the call may be on chain; ${stateless(e) ? "it has no private state: resolve(key, 'drop', seen) once a person has seen it" : 'decide with resolve()'}`, reason: 'fail-fallible' };
    // I56: no private state: landed is all there is to know, and nothing is saved (a second landing is told, not decided)
    if (stateless(e)) return { outcome: 'stored', action: 'delete', detail: `landed in ${at}; it has no private state to save` };
    // I35 (S8): a refused call and a later call that went while it was open started from one stored state. When one of
    // them lands, "already saved" (the stored state is its candidate) may be the other's save of an equal candidate, and
    // a save may be followed by the other landing: a double landing that would pass in silence. A person decides.
    // I541: only where the chain shows the refused one too. That one is marked (passedBy, journaled before this call went): it is never saved by itself, and lands it later, its
    // own entry says so (I582: gone from the journal counts as landed: one that did not land is taken off the list first). So a stored state that is this call's candidate is its own save, or the circuit handed the state back as it was.
    const passed = !!e.passedBy, past = !!e.passedRefused?.length && o.pastLanded === true;
    const twice = (why: string): Decision => ({ outcome: 'conflict', action: 'none', detail: `landed in ${at}, ${why}: both may have landed (a double landing); not saved: decide with resolve() which one the device keeps`, reason: 'double-landing' });
    if (o.storedHash === e.nextHash) {
      if (passed) return twice(`although the wallet said it refused it, after a later call on this private state went while it was open, and the stored private state already is its candidate (the later call's?)`);
      if (past) return twice(`and the stored private state already is its candidate, but it went while a call the wallet refused was still open, and that one landed too (the chain shows it, or its entry is gone and nothing says that it did not land)`);
      return { outcome: 'stored', action: 'delete', detail: `landed in ${at}; already saved` };
    }
    if (passed && o.storedHash !== e.prevHash) return twice(`although the wallet said it refused it, after a later call on this private state went while it was open, and the stored private state moved on from there`);
    if (o.storedHash !== e.prevHash) return { outcome: 'conflict', action: 'none', detail: `landed in ${at}, but the stored private state changed since the call began: not overwritten; decide with resolve()` };
    if (passed) return twice(`although the wallet said it refused it, after a later call on this private state from the same stored state went while it was open (it may land too)`);
    return { outcome: 'stored', action: 'save', detail: `landed in ${at}; saved` };
  }
  if (late && cross) return crossEra(`the indexer has none of its ids and chain time ${time.toISOString()} is past its TTL ${e.ttl} (+${marginMs / 1000} s)`);
  if (late) {
    return { outcome: 'dropped', action: 'delete', detail: `the indexer has none of its ids and chain time ${time.toISOString()} is past its TTL ${e.ttl} (+${marginMs / 1000} s): it can no longer land`, reason: 'expired' };
  }
  // I35: a refused call steps aside only on an answer of its own era's code (I37: across eras an empty answer proves nothing)
  if (e.refused && !cross) return { outcome: 'pending', action: 'none', detail: `${e.refusedBy === 'node' ? `the node refused it (${e.refused})` : `the wallet said it refused to send it (${e.refused})`} and it is not on chain; kept until ${e.ttl} (+${marginMs / 1000} s) in case ${e.refusedBy === 'node' ? 'an earlier copy of it is on its way' : 'the wallet relayed it before refusing'}, never sent again, and the next call on this private state is not blocked by it (chain time ${time.toISOString()})`, retryAfterMs: deadline - time.getTime(), reason: 'refused-until-ttl' };
  return { outcome: 'pending', action: 'none', detail: `not on chain yet; it can still land until ${e.ttl} (chain time ${time.toISOString()})`, retryAfterMs: deadline - time.getTime(), reason: 'not-on-chain' };
}
