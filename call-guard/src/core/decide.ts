// The decision table, as a pure function: no I/O, no node: or browser APIs. guard.ts gathers the observations,
// calls decide(), then carries out the action. Order follows DESIGN.md / docs/DECISIONS.md.
//
// Principles:
//  1. Never drop unless the chain proves the tx can't land: not handed to the node, or an EXPLICIT answer for its ids
//     whose chain time is past TTL + margin (empty, or FailEntirely). A lookup that hangs, times out or errors is NOT
//     "not found". FailEntirely before TTL + margin is not proof by default: it leaves no replay protection in the
//     ledger, so the same bytes can still land. fastDrop (opt-in) drops FailEntirely at once.
//  2. If the chain can't be asked, don't decide (offline): keep the entry.
//  3. Never overwrite a private state that changed since the call began (conflict).
//  4. Never settle another account's entry (I27): an entry whose scope differs from the guard's is foreign, kept.
//     An entry written without a scope is foreign to a guard with one (I29): its owner is unknown.
//  5. An answer read by another ledger era's code is no proof that a tx did NOT land (I37, B8): an entry written for
//     another era than the guard's is never dropped; a landing it shows is still settled (stored / conflict / undecidable).

import type { SettleReason } from './types.ts';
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
  | 'foreign';     // entry was written on another network (genesis differs; discard() to remove), for another account (scope differs, I27) or without a scope while the guard has one (I29): kept, shown

export type TxStatus = 'SucceedEntirely' | 'FailFallible' | 'FailEntirely';

/**
 * One answer from the chain for a set of tx ids. found === null means the indexer explicitly answered "none of these".
 * time: chain time read BEFORE the lookups (indexer.ts). network: genesis hash read in the same request as the lookups.
 */
export interface ChainAnswer { time: Date; found: { txId: string; status: TxStatus; blockHeight?: number; segments?: Segment[]; calls?: ContractCallInfo[] } | null; network?: string }
/**
 * Read-only per-call detail from the indexer (src/chain/indexer.ts), when it gives it: which segments of the tx
 * succeeded and which contract entry points it called. Shown in event/result detail only; decide() never reads it.
 */
export interface Segment { id: number; success: boolean }
export interface ContractCallInfo { kind: string; address: string; entryPoint?: string }

export interface EntryFacts {
  phase: 'reserved' | 'built' | 'submitting' | 'submitted';
  prevHash?: string; nextHash?: string; txIds?: string[]; ttl?: string; network?: string;
  scope?: string; // I27: the account the entry was written for
  era?: string;   // B8/I37: the ledger era the call was built for (absent: UNMARKED_ERA)
}

/**
 * scope: the guard's own account (GuardOptions.scope), undefined when the guard runs without one.
 * era (B8/I37): the ledger era the guard's code reads (its SDK's); undefined: era is not compared (decide() alone, tests).
 */
export type Observation =
  | { pre: true; ownerAlive: boolean; scope?: string; era?: string }
  | { pre: false; chain: { ok: true; answer: ChainAnswer; network?: string } | { ok: false; why: string }; storedHash?: string; scope?: string; era?: string };

/** B8: the ledger era call-guard builds and reads today (midnight-js CURRENT_LEDGER_ERA for ledger-v9). */
export const LEDGER_ERA = 'v9';
/**
 * B8: the era of an entry written before entries carried one (call-guard 0.1.1-rc1 and earlier). Those builds read and
 * wrote ledger-v9 transactions only (the SDK loader deserializes with { v9: Transaction }), so an unmarked entry is v9.
 */
export const UNMARKED_ERA = 'v9';
/** B8: an entry's ledger era, unmarked entries read as UNMARKED_ERA (backward compatible). */
export const eraOf = (e: { era?: unknown }) => (typeof e.era === 'string' && e.era ? e.era : UNMARKED_ERA);
/** I37: the guard reads another ledger era than the entry was written for (o.era undefined: not compared). */
export const otherEra = (e: { era?: unknown }, o: { era?: string }) => o.era !== undefined && eraOf(e) !== o.era;

/**
 * I27/I29: the entry is not this guard's account's: e.scope ≠ scope, with "no scope" (⊥) as a value of its own.
 * An entry written without a scope (rc3, or a scope-less guard) is settled only by a guard without scope; a guard
 * with scope never saves, deletes or resolves it, because it cannot tell which account wrote it (I29).
 */
export const otherScope = (e: { scope?: string }, scope: string | undefined) => e.scope !== scope;
export const short = (s: unknown) => (s === undefined ? 'none' : typeof s !== 'string' ? `(${typeof s})` : s.length > 16 ? `${s.slice(0, 12)}…` : s);
/** I29: what to do with an entry written without a scope, as the guard says it (detail, refusals, PendingCallError). */
export const UNSCOPED_WAY = 'settle it on the account that made it with a guard WITHOUT scope (reconcile()), then pass scope again';
const foreignScope = (e: EntryFacts, o: Observation): Decision => ({ outcome: 'foreign', action: 'none', detail: e.scope === undefined
  ? `written without a scope (this guard: ${short(o.scope)}), so its account is unknown: kept; ${UNSCOPED_WAY}`
  : `written for another account (scope ${short(e.scope)}, this guard: ${short(o.scope)}): kept; it is settled when the guard runs with that account's scope` });

/** reason: see SettleReason (core/types.ts); set exactly where the table gives one (the prop test checks the pairs). */
export interface Decision { outcome: Outcome; action: 'none' | 'delete' | 'save'; detail: string; retryAfterMs?: number; reason?: SettleReason }

export const isPreSubmit = (e: EntryFacts) => e.phase === 'reserved' || e.phase === 'built';
/** A TTL the decision can use: an ISO string Date.parse reads. A broken one is treated as missing (I17, I21). */
export const validTtl = (ttl: unknown): ttl is string => typeof ttl === 'string' && ttl !== '' && Number.isFinite(Date.parse(ttl));

/** fastDrop: drop a FailEntirely at once instead of waiting for TTL + margin (GuardOptions.fastDrop, default false). */
export function decide(e: EntryFacts, o: Observation, marginMs: number, fastDrop = false): Decision {
  if (isPreSubmit(e)) {
    if (o.pre !== true) throw new Error('decide: pre-submit entry needs an owner observation');
    if (otherScope(e, o.scope)) return foreignScope(e, o);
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
  const { time, found } = o.chain.answer;
  const deadline = new Date(e.ttl).getTime() + marginMs;
  const late = time.getTime() > deadline;
  // I37: what would drop this entry (an empty answer or FailEntirely past TTL + margin, fastDrop) was read by another
  // era's code than the entry's: no proof. Kept for a person (undecidable) once it would have been dropped.
  const eraNote = `written for ledger era ${eraOf(e)}, this guard reads era ${o.era}`;
  const crossEra = (what: string): Decision => ({ outcome: 'undecidable', action: 'none', detail: `${what}, but the entry was ${eraNote}: an answer across eras is no proof that it did not land (I37); kept: discard(key, { id, force: true, reason }) once you are sure`, reason: 'cross-era' });
  const cross = otherEra(e, o);
  if (found) {
    const at = `block ${found.blockHeight ?? '?'}`;
    if (found.status === 'FailEntirely') {
      if (cross && late) return crossEra(`landed in ${at} as FailEntirely and chain time ${time.toISOString()} is past its TTL ${e.ttl} (+${marginMs / 1000} s)`);
      if ((fastDrop || late) && !cross) return { outcome: 'dropped', action: 'delete', detail: `landed in ${at} as FailEntirely: nothing changed${fastDrop && !late ? ' (fastDrop)' : `; chain time ${time.toISOString()} is past its TTL ${e.ttl} (+${marginMs / 1000} s), so the same bytes can no longer land`}`, reason: 'fail-entirely' };
      return { outcome: 'pending', action: 'none', detail: `landed in ${at} as FailEntirely, which leaves no replay protection: the same bytes could still land until ${e.ttl} (+${marginMs / 1000} s); kept until then (chain time ${time.toISOString()})`, retryAfterMs: deadline - time.getTime(), reason: 'fail-entirely-until-ttl' };
    }
    if (found.status === 'FailFallible') return { outcome: 'undecidable', action: 'none', detail: `landed in ${at} as FailFallible: part of the call may be on chain; decide with resolve()`, reason: 'fail-fallible' };
    if (o.storedHash === e.nextHash) return { outcome: 'stored', action: 'delete', detail: `landed in ${at}; already saved` };
    if (o.storedHash !== e.prevHash) return { outcome: 'conflict', action: 'none', detail: `landed in ${at}, but the stored private state changed since the call began: not overwritten; decide with resolve()` };
    return { outcome: 'stored', action: 'save', detail: `landed in ${at}; saved` };
  }
  if (late && cross) return crossEra(`the indexer has none of its ids and chain time ${time.toISOString()} is past its TTL ${e.ttl} (+${marginMs / 1000} s)`);
  if (late) {
    return { outcome: 'dropped', action: 'delete', detail: `the indexer has none of its ids and chain time ${time.toISOString()} is past its TTL ${e.ttl} (+${marginMs / 1000} s): it can no longer land`, reason: 'expired' };
  }
  return { outcome: 'pending', action: 'none', detail: `not on chain yet; it can still land until ${e.ttl} (chain time ${time.toISOString()})`, retryAfterMs: deadline - time.getTime(), reason: 'not-on-chain' };
}
