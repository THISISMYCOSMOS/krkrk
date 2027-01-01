// Runtime checks for the invariants in docs/INVARIANTS.md. Cheap and always on; no node: or browser APIs.
// guard.ts calls them right before an irreversible step (save, journal remove, handing bytes to the node).
// A failed check throws InvariantError BEFORE that step, so nothing further changes; the journal entry stays
// and a later reconcile() decides again from the chain.
import { stateless, wasTaken, type JournalEntry } from './types.ts';
import { sameScope } from './account.ts';
import { otherScope, otherEra, eraOf, short, type Decision, type Observation, type ChainAnswer } from './decide.ts';

export class InvariantError extends Error {
  id: string;
  /**
   * reconcile() only (FABLE-REVIEW-G recommendation 6): the results (SettleResult[]) of every entry of the same pass,
   * this one included as 'offline' with reason 'invariant'. watch() hands them to onChange before onError.
   */
  results?: readonly unknown[];
  constructor(id: string, msg: string) {
    super(`call-guard: invariant ${id} violated: ${msg}. Nothing further was changed; please report this.`);
    this.name = 'InvariantError';
    this.id = id;
  }
}

export function invariant(cond: unknown, id: string, msg: string): asserts cond {
  if (!cond) throw new InvariantError(id, msg);
}

const RANK = { reserved: 0, built: 1, submitting: 2, submitted: 3 } as const;

/** I12/I13: a journal rewrite keeps the same call, never moves the phase back, never forgets a tx id, never changes TTL (but I460) or hashes once set. */
export function checkTransition(from: JournalEntry, to: JournalEntry, /** I582: refused calls that are known never to have landed: the only ones that leave passedRefused. */ struck: readonly string[] = []) {
  invariant(from.key === to.key && from.id === to.id, 'I12', 'a journal rewrite changed key or id');
  invariant(RANK[to.phase] >= RANK[from.phase], 'I12', `phase moved back ${from.phase} -> ${to.phase}`);
  invariant(!from.txIds || from.txIds.every((t) => to.txIds?.includes(t)), 'I13', 'a recorded tx id was dropped from the journal');
  invariant(!from.ttl || from.ttl === to.ttl || (!from.tx && Date.parse(to.ttl!) > Date.parse(from.ttl)), 'I13', 'a recorded TTL was changed'); // (I460, I900: whoever pays may move it, later only: nothing is given up sooner)
  invariant(!from.prevHash || (from.prevHash === to.prevHash && from.nextHash === to.nextHash), 'I13', 'prevHash/nextHash changed after built');
  invariant(eraOf(from) === eraOf(to), 'I13', 'the ledger era of the entry changed');
  invariant(from.origin === to.origin, 'I13', 'the chain instance (origin, block 1) of the entry changed');
  invariant(from.since === to.since, 'I250', 'the height the call was made at changed');
  // I56: a call without private state never gets one, nor the other way round
  invariant(from.privateStateId === to.privateStateId && (!stateless(to) || to.nextPrivateState === undefined), 'I56', 'an entry changed its private-state id, or carries a private state without an id to store it under');
  // I35 / I47 (REPORT §1, T3-RESULT): a refusal is never taken back, the slot an entry was moved aside from and the journaled
  // tx bytes never change, and the count of sends again never goes down
  // I170: except in the write that counts the send again of these same bytes, on a press of the refused request itself. Never one the
  // node refused, one a later call went past, or one out of its slot
  invariant(!from.refused || from.refused === to.refused || (to.refused === undefined && !from.refusedBy && !from.passedBy && from.slot === undefined && !from.landed && !!to.tx && (to.resent ?? 0) > (from.resent ?? 0)), 'I13', 'the wallet refusal recorded on the entry was changed or dropped');
  // I35 / I47 (ACCEPTANCE-RC3-R2 CE1): `refused` is what callTx told its caller about its own hand-over. A refusal of a send again
  // (the caller was told 'pending') is `noResend`, and `refused` only once another request went past it (same time in both):
  // else the next, wanted call would be stopped as "refused, but landed"
  // I170: or that press itself was told, after a hand-over that followed a refusal: then `noResend` becomes `refused` (I174 reads the difference)
  const toldAgain = !!from.noResend && !from.refused && to.refused === from.noResend && to.noResend === undefined;
  invariant(!to.refused || !!from.refused || !(to.resent || to.noResend) || to.refused === to.noResend || toldAgain, 'I35', 'a call that was sent again is marked as refused although the wallet did not refuse its last hand-over, or nothing went past it');
  // I47: the wallet's refusal of the last hand-over goes only with the next one (counted in the same write)
  invariant(!from.noResend || from.noResend === to.noResend || toldAgain || (to.noResend === undefined && (to.resent ?? 0) > (from.resent ?? 0)), 'I13', 'the mark that the wallet refused the last hand-over was changed or dropped without a send again');
  // I152: the bytes of a carried call stay where they came until they go from here, on a press of that request (moved in the write
  // that counts it); a marker (I50) needs them no more
  invariant(from.carriedTx === to.carriedTx || (!!from.carriedTx && to.carriedTx === undefined && ((to.tx === from.carriedTx && (to.resent ?? 0) > (from.resent ?? 0)) || (!!to.landed && !to.refused))), 'I152', 'the bytes this call came here with were added, changed, or dropped without being sent from here');
  invariant(!to.carriedTx || !to.tx, 'I152', 'a carried call has bytes that were handed over here and bytes that were not');
  // ACCEPTANCE-RC3 #1 / I50: only a sent call is ever marked landed, and the mark is never taken back. One the wallet did not
  // refuse says so to an older reader (refused: '', written with the mark and never without it)
  invariant(!from.landed || from.landed === to.landed, 'I13', 'the mark that this call landed was changed or dropped');
  invariant(!to.landed || (typeof to.refused === 'string' && RANK[to.phase] >= RANK.submitting && (!to.passedBy || stateless(to))), 'I35', 'marked as landed, but it was never sent, a later call went past it, or an older version would read the mark as an open call');
  invariant(to.refused !== '' || !!to.landed, 'I50', 'an empty refusal on a call that is not marked as landed');
  // I50: the fingerprint of the request is written when the slot is taken and never changes
  invariant(from.req === to.req, 'I13', 'the request fingerprint of the entry changed');
  // I110: who refused is written with the refusal and stays; the bytes the node refused are never sent again
  invariant(from.refusedBy === to.refusedBy || (from.refusedBy === undefined && !!(to.refused || to.noResend)), 'I110', 'who refused this call was changed, or is recorded without a refusal');
  invariant(from.refusedBy !== 'node' || (to.resent ?? 0) === (from.resent ?? 0), 'I110', 'bytes the node refused are sent again');
  invariant(from.slot === to.slot, 'I13', 'the slot of an entry moved aside changed');
  invariant(from.txTtl === to.txTtl || (from.txTtl === undefined ? !from.tx && (!!to.tx || (!!to.carriedTx && to.txTtl === from.ttl)) && Date.parse(to.txTtl!) < Date.parse(to.ttl!) : to.txTtl === undefined && to.tx === undefined && !!to.landed), 'I510', 'the TTL of the journaled bytes was changed, or is not earlier than the TTL of the entry');
  invariant(!from.tx || from.tx === to.tx || (to.tx === undefined && !!to.landed && !to.refused), 'I13', 'the journaled tx bytes changed'); // (I50: a marker needs them no more)
  invariant((to.resent ?? 0) >= (from.resent ?? 0), 'I13', 'the count of sends again went down');
  // I35 (S8): the marks that a later call went past a refused call (and which ones it went past) are never dropped
  invariant(!from.passedBy || !!to.passedBy, 'I13', 'the mark that a later call went past this refused call was dropped');
  // I54: only a call that asks before it goes on can be cancelled, only before the hand-over, and it is never taken back
  invariant(from.mayCancel === to.mayCancel, 'I54', 'whether this call can be cancelled changed');
  invariant(!to.cancelled || (!!to.mayCancel && RANK[to.phase] < RANK.submitting), 'I54', `a call marked as cancelled went on (${to.phase})`);
  invariant(!from.cancelled || from.cancelled === to.cancelled, 'I54', 'the mark that this call was cancelled was changed or dropped');
  // I55: written with the candidate state, before anything is handed over, and the same from then on
  invariant(from.result === to.result || (!from.result && from.phase === 'reserved' && to.phase === 'built'), 'I55', 'the return value recorded with the call was changed, dropped, or added after it was built');
  invariant(!from.passedRefused || from.passedRefused.every((x) => struck.includes(x) || to.passedRefused?.includes(x)), 'I13', 'a refused call this call went past was dropped from its entry');
}

const HEX = /^[0-9a-fA-F]+$/;
/**
 * I21: a tx id the guard may journal is non-empty hex (the indexer looks up only hex ids, so a non-hex id could never be
 * answered and its entry would have no way out). A leading 0x is stripped if the rest is hex. null: not a tx id.
 */
export function normTxId(id: unknown): string | null {
  if (typeof id !== 'string') return null;
  const s = /^0x/i.test(id) ? id.slice(2) : id;
  return HEX.test(s) ? s : null;
}

/**
 * I21: why a READABLE entry can never be settled by reconcile(), or null if it can. Submitted without tx ids, with
 * only non-hex ids (the indexer can't be asked), without TTL or with an unparseable TTL (never provably dropped); pre-submit
 * without an owner or a parseable updatedAt (liveness calls it dead only by age, I593, I594). The guard never writes such an entry
 * (I4, I21 runtime): it comes from a damaged file or another writer. Only these, besides unreadable and foreign-network
 * entries, may leave through discard(key, { force: true, reason }).
 */
export function stuckReason(e: Partial<JournalEntry>): string | null {
  if (e.phase === 'reserved' || e.phase === 'built') {
    if (!e.owner || typeof e.owner !== 'object') return 'pre-submit entry without an owner';
    if (typeof e.updatedAt !== 'string' || !Number.isFinite(Date.parse(e.updatedAt))) return 'pre-submit entry without a valid updatedAt';
    return null;
  }
  if (!Array.isArray(e.txIds) || !e.txIds.length) return 'submitted entry without tx ids';
  if (!e.txIds.some((t) => typeof t === 'string' && HEX.test(t))) return 'submitted entry with no hex tx id (the indexer can only be asked for hex ids)';
  if (typeof e.ttl !== 'string' || !e.ttl) return 'submitted entry without TTL';
  if (!Number.isFinite(Date.parse(e.ttl))) return `submitted entry with an unparseable TTL "${String(e.ttl).slice(0, 30)}"`;
  return null;
}

/** I3/I4: right before the bytes leave, the DURABLE entry is this call, phase submitting, with every tx id and the TTL. */
export function checkSubmittable(durable: JournalEntry | null, id: string, txIds: string[], ttl: string) {
  invariant(durable && durable.id === id, 'I3', 'no durable journal entry for this call before submit');
  invariant(!durable.cancelled, 'I54', 'a cancelled call is about to be handed over');
  invariant(durable.phase === 'submitting', 'I3', `durable phase is ${durable.phase}, not submitting, before submit`);
  invariant(txIds.length > 0 && txIds.every((t) => durable.txIds?.includes(t)), 'I4', 'tx ids not durably recorded before submit');
  invariant(txIds.every((t) => normTxId(t) === t), 'I21', 'a non-hex tx id would be journaled: the chain could never answer for it');
  invariant(durable.ttl === ttl && Number.isFinite(Date.parse(ttl)), 'I4', 'TTL not durably recorded before submit');
}

/**
 * I1/I2/I7/I8: an independent restatement of what decide() may do. Checked on every decision before it is carried out.
 * - save   ⇒ chain answered SucceedEntirely and the stored state is exactly the one the call started from;
 * - delete ⇒ dead pre-submit owner, or an explicit chain answer that proves it (already saved, empty past TTL+margin,
 *   FailEntirely past TTL+margin; never before that: it leaves no replay protection);
 * - no chain answer, foreign network, another account's entry (I27) ⇒ no action;
 * - I14 (B1): an entry that names block 1 is acted on only on an answer giving that same block 1; one that names none,
 *   not on an answer whose block 1 was made after the entry's TTL + margin (the chain began after the call could land);
 *   REPORT §2 아: on an answer whose indexer has no block 1 below its head (pruned) only a save of the landing it shows;
 * - I37: a delete that is not "already saved" (the drop proofs above) only when the entry's ledger era is the guard's.
 * - I35 (S8): no save of a refused call a later call went past (passedBy), and no "already saved" delete of it or of a
 *   call that went past refused calls (passedRefused) of which the chain shows one (pastLanded, I541): those are a person's ('double-landing').
 */
export function checkDecision(e: JournalEntry, o: Observation, d: Decision, marginMs: number) {
  if (d.action === 'none') return;
  invariant(!otherScope(e, o.scope), 'I27', `${d.action} of another account's entry`);
  if (o.pre) { invariant(d.action === 'delete' && (!o.ownerAlive || !!e.cancelled), 'I1', `pre-submit entry ${d.action} with a live owner`); return; }
  invariant(o.chain.ok, 'I7', `${d.action} without a chain answer`);
  invariant(!(e.network && o.chain.network && e.network !== o.chain.network), 'I14', `${d.action} of a foreign-network entry`);
  const b1 = o.chain.answer.origin;
  // (REPORT §2 아: an indexer with no block 1 below its head can never give it; there only the landing of this tx id it
  // shows is acted on, a save or an 'already saved' delete, checked below)
  invariant(!e.origin || (!!b1 && b1.hash === e.origin) || (!!o.chain.answer.pruned && b1 === null), 'I14', `${d.action} of an entry made on chain instance ${String(e.origin).slice(0, 12)} on an answer with block 1 ${b1 ? String(b1.hash).slice(0, 12) : String(b1)}`);
  invariant(!!e.origin || !b1 || !e.ttl || !((b1.time instanceof Date ? b1.time.getTime() : NaN) > Date.parse(e.ttl) + marginMs), 'I14', `${d.action} of an entry whose TTL ${e.ttl} passed before this chain's block 1 (${b1 ? String(b1.time) : ''})`);
  const found = o.chain.answer.found;
  if (d.action === 'save') {
    invariant(!stateless(e), 'I56', 'save of a private state for a call that has none');
    invariant(found?.status === 'SucceedEntirely', 'I8', `save while the chain shows ${found?.status ?? 'nothing'}`);
    invariant(o.storedHash !== undefined && o.storedHash === e.prevHash, 'I2', 'save over a stored state that is not the one the call started from');
    invariant(!e.passedBy, 'I35', 'save of a refused call that a later call on this private state went past (a possible double landing)');
    return;
  }
  const late = !!e.ttl && o.chain.answer.time.getTime() > Date.parse(e.ttl) + marginMs;
  // I14 (REPORT §2 아): an incomplete history (no block 1 below the head) proves no absence and no failure
  // I150: FailFallible with every segment of the call named and failed is a recorded fact about this very tx, also in such a history
  const none = found?.status === 'FailFallible' && !!e.fallibleIn?.length && e.fallibleIn.every((id) => { const s = found.segments?.filter((x) => x.id === id); return s?.length === 1 && !s[0].success; });
  invariant(!o.chain.answer.pruned || none || (found?.status === 'SucceedEntirely' && o.storedHash === e.nextHash), 'I1', `delete on an answer from an indexer without block 1 below its head (${found?.status ?? 'empty answer'})`);
  const proven = found
    ? none || (found.status === 'FailEntirely' && late) || (found.status === 'SucceedEntirely' && o.storedHash === e.nextHash)
    : late;
  invariant(proven, 'I1', `delete without chain proof (${found?.status ?? 'empty answer'}, ttl ${e.ttl})`);
  // I56: without private state nothing is ever saved, and there is no "already saved" to doubt
  // I35 (S8): "already saved" is no proof for a refused call a later call went past, or for a call that went past one
  invariant(!(found?.status === 'SucceedEntirely' && o.storedHash === e.nextHash) || stateless(e) || !(e.passedBy || (e.passedRefused?.length && o.pastLanded)), 'I35', 'delete as "already saved" of a call that may have landed twice with a refused call of this private state');
  const saved = found?.status === 'SucceedEntirely' && o.storedHash === e.nextHash;
  invariant(saved || !otherEra(e, o), 'I37', `drop of an entry written for ledger era ${eraOf(e)} on an answer read by era ${String(o.era)}`);
}

/**
 * I47 (T3-RESULT): right before journaled bytes are sent again, they are exactly this entry's call: the entry was sent
 * (submitting / submitted), callTx did not tell anyone that the wallet refused it, the bytes are the ones journaled with its
 * ids (they decode and encode back to the same hex), every id they carry is one of the entry's ids, and their TTL is the
 * entry's (or the earlier one journaled with them, I510). So the node gets the same transaction again, never a new one: the ledger applies one transaction id once
 * (replay protection). by: is it a press of this very request (circuit and arguments), did the wallet refuse the last
 * hand-over, and the most times it is sent again otherwise: one the wallet refused goes again only on such a press.
 * back (I170): the app was told that the wallet refused it (e.refused), and this press takes that same request up again.
 */
export function checkResend(e: Pick<JournalEntry, 'id' | 'phase' | 'refused' | 'noResend' | 'carriedTx' | 'landed' | 'resent' | 'tx' | 'txIds' | 'ttl'> & Partial<Pick<JournalEntry, 'txTtl' | 'refusedBy' | 'passedBy' | 'slot'>>, info: { txIds?: unknown; ttl?: unknown }, again: string, by: { press: boolean; refusedLast: boolean; max: number; back?: boolean }) {
  invariant(e.phase === 'submitting' || e.phase === 'submitted', 'I47', `send again of a ${e.phase} entry (never handed to the node)`);
  invariant((!e.refused || !!by.back) && !e.landed, 'I47', 'send again of a call the wallet refused to send, or that landed');
  invariant(!by.back || (by.press && !!e.refused && e.refusedBy === undefined && e.passedBy === undefined && e.slot === undefined), 'I170', 'a refusal the app was told of is taken back without a press of that same request, or although the node refused it or a later call went past it');
  invariant(by.press || !(e.noResend || by.refusedLast), 'I47', 'a call whose last hand-over the wallet refused is sent again without a press of that same request');
  invariant(by.press || !e.carriedTx, 'I152', 'a call that came with a backup is sent from here without a press of that same request');
  invariant((e.resent ?? 0) < by.max || (by.press && by.refusedLast), 'I47', `sent again more than ${by.max} times without the wallet having refused the last one`);
  const bytes = e.tx || e.carriedTx;
  invariant(typeof bytes === 'string' && bytes.length > 0 && again === bytes, 'I47', 'the bytes to send again are not the ones journaled with this call');
  const ids = Array.isArray(info.txIds) ? info.txIds.map(normTxId) : [];
  invariant(ids.length > 0 && ids.every((t) => t !== null && !!e.txIds?.includes(t)), 'I47', 'the bytes to send again carry a tx id this entry does not have');
  invariant(typeof info.ttl === 'number' && Number.isFinite(info.ttl) && new Date(info.ttl).toISOString() === (e.txTtl ?? e.ttl), 'I47', `the bytes to send again have another TTL than the ${e.txTtl ?? e.ttl} journaled with them`);
}

/**
 * I28: right after a private-state write (and after its I5 read-back), the wallet's current account (GuardOptions.scopeNow)
 * must still be the guard's scope. If it changed, the write may have gone to the other account's store: the journal entry
 * is kept (no remove), so the account the call was made for loses nothing; the other store needs a human.
 */
export function checkStoreScope(scope: string | undefined, now: unknown, where: string) {
  invariant(sameScope(now, scope), 'I28', `${where}: the wallet's current account changed to ${short(now)} (this guard: ${short(scope)}), so the value may have gone to that account's private-state store; journal entry kept`);
}

/** I31: the guard says a journal entry is 'kept' only about an entry it just read back with the same id. */
export function checkCleanupClaim(said: string, reread: { id?: string } | null | undefined, id: string) {
  invariant(said !== 'kept' || reread?.id === id, 'I31', `said journal entry ${id.slice(0, 8)} is kept, but reading it back shows ${reread ? `entry ${String(reread.id).slice(0, 8)}` : 'none'}`);
}

/**
 * I32: a person's decision (resolve / discard) is carried out only on the entry they saw; resolve ('store', 'set' and
 * 'drop') only on the stored state they saw, and only while it is a person's decision: the chain shows the tx landed
 * (status) and reconcile() could not settle it by itself (restated here without decide(): SucceedEntirely over the
 * call's starting state or its candidate, with tx ids and a valid TTL, is reconcile()'s). Checked right before the
 * irreversible step.
 */
export function checkSeen(e: Pick<JournalEntry, 'id' | 'prevHash' | 'nextHash' | 'ttl' | 'txIds' | 'passedBy' | 'passedRefused'> | null, storedHash: string | undefined, seen: { id?: string; storedHash?: string } | undefined, action: string, status?: string, pastLanded = false) {
  invariant(!!e && typeof seen?.id === 'string' && e.id === seen.id, 'I32', `${action} of entry ${String(e?.id).slice(0, 8)}, but the entry shown was ${String(seen?.id).slice(0, 8)}`);
  // discard() leaves the store alone, so the stored state it was shown matters only when the person passed it (DiscardOptions.storedHash)
  if (action === 'discard') { invariant(seen.storedHash === undefined || storedHash === seen.storedHash, 'I32', `discard over stored state ${String(storedHash).slice(0, 12)}, but the state shown was ${String(seen.storedHash).slice(0, 12)}`); return; }
  invariant(storedHash !== undefined && storedHash === seen.storedHash, 'I32', `${action} over stored state ${String(storedHash).slice(0, 12)}, but the state shown was ${String(seen.storedHash).slice(0, 12)}`);
  // I35 (S8): a refused call a later call went past (passedBy), or a call that went past one (passedRefused), is a
  // person's where decide() makes it 'double-landing'
  const touched = !!e.passedBy || (!!e.passedRefused?.length && pastLanded);
  const settles = status === 'SucceedEntirely' && !!e.txIds?.length && typeof e.ttl === 'string' && Number.isFinite(Date.parse(e.ttl)) && (storedHash === e.nextHash ? !touched : storedHash === e.prevHash && !e.passedBy);
  invariant((status === 'SucceedEntirely' || status === 'FailFallible') && !settles, 'I32', `${action} of a call that is not a person's decision (chain ${status ?? 'nothing'}, stored state ${settles ? "is the call's starting state or its candidate" : 'unknown'}): reconcile() settles it`);
}

/**
 * I32 (다) / I36: resolve('drop') keeps the stored state and removes the entry with its candidate. Over a call the chain
 * shows landed (SucceedEntirely) only on the person's explicit word (ResolveOptions.allowLanded): the stored state shown may
 * be the call's starting state in another format (migrated before the entry settled), which does not hold the call.
 * Checked next to checkSeen, before anything is removed.
 */
export function checkLandedDrop(action: string, status: string | undefined, allowLanded: boolean) {
  invariant(action !== 'drop' || status !== 'SucceedEntirely' || allowLanded === true, 'I32', "drop over a call the chain shows landed (SucceedEntirely) without allowLanded: the stored state shown may not hold it");
}

/**
 * I38 (FABLE-REVIEW-G must-fix 3): discard(key, { force }) of an entry stuckReason() does not name (the I37 way out for an
 * entry written for another ledger era) only where decide() says undecidable (cross-era) right now: a sent entry of another
 * era than the guard's, an explicit chain answer from its network that does not show it landed, and chain time past its
 * TTL + margin. Before that it can still land, and reconcile() settles it (stored across eras, I37). Checked right before
 * the remove.
 */
export function checkForce(e: JournalEntry, era: string, a: ChainAnswer | undefined, marginMs: number) {
  if (stuckReason(e) !== null) return;
  invariant(e.phase === 'submitting' || e.phase === 'submitted', 'I38', `force discard of a settleable ${e.phase} entry`);
  // I14 (REPORT §2 아): the other way out by force: the indexer has no block 1 below its head, so its history is not complete
  // and the entry's chain instance cannot be told; the same conditions as for another era, the instance aside
  const pruned = !!a?.pruned;
  invariant(pruned || eraOf(e) !== era, 'I38', `force discard of a settleable entry of the guard's own ledger era ${era}`);
  invariant(!!a, 'I38', 'force discard of a settleable entry without a chain answer');
  const s = a.found?.status;
  invariant(s !== 'SucceedEntirely' && s !== 'FailFallible', 'I38', `force discard while the chain shows it landed (${s})`);
  invariant(!(e.network && a.network !== e.network), 'I38', 'force discard on an answer from another network');
  invariant(pruned || !e.origin || a.origin?.hash === e.origin, 'I38', 'force discard on an answer from another instance of the network (block 1 differs)');
  invariant(a.time instanceof Date && a.time.getTime() > Date.parse(e.ttl!) + marginMs, 'I38', `force discard before chain time passed its TTL ${e.ttl} + ${marginMs / 1000} s: it can still land`);
}

/**
 * I42 (FABLE-REVIEW-G must-fix 1, 2): when open() returns (opened or not), the durable entry is a sent-phase entry that
 * covers this call: every tx id, the TTL, the candidate's hash, the starting state's hash the caller gave (when given) and
 * the era it was opened for. Checked on the entry read back right before open() returns.
 */
export function checkOpened(durable: JournalEntry | null, want: { id?: string; txIds: readonly string[]; ttl: string; nextHash: string; prevHash?: string; era: string }) {
  invariant(!!durable && (durable.phase === 'submitting' || durable.phase === 'submitted'), 'I42', `open() returns, but the journal holds ${durable ? `a ${durable.phase} entry` : 'nothing'}`);
  invariant(want.id === undefined || durable.id === want.id, 'I42', `open() returns, but the journal holds entry ${String(durable.id).slice(0, 8)}, not ${String(want.id).slice(0, 8)}`);
  invariant(want.txIds.length > 0 && want.txIds.every((t) => durable.txIds?.includes(t)), 'I42', 'open() returns, but the journal entry does not carry every tx id of this call');
  invariant(durable.ttl === want.ttl, 'I42', `open() returns, but the journal entry's TTL ${durable.ttl} is not this call's ${want.ttl}`);
  invariant(durable.nextHash === want.nextHash, 'I42', "open() returns, but the journal entry's candidate is not this call's nextPrivateState");
  invariant(want.prevHash === undefined || durable.prevHash === want.prevHash, 'I42', "open() returns, but the journal entry's starting state is not the one given (prevHash / prevPrivateState)");
  invariant(eraOf(durable) === want.era, 'I42', `open() returns, but the journal entry is of ledger era ${eraOf(durable)}, not ${want.era}`);
}

/**
 * I49 (ACCEPTANCE-RC3-R2 N1): "the wallet's submitTx answers some day" is not assumed. While callTx waits for the wallet, the
 * chain or both, it holds no lock another tab or process needs to settle the entry (held: this call's hold on the private
 * state, still valid). Asked right before every such wait.
 */
export function checkWaiting(held: boolean) {
  invariant(!held, 'I49', "waiting for the wallet or the chain while the private state's lock is held (a wallet that never answers would block it for good)");
}

/**
 * I50: with GuardOptions.holdUntold, right before a new call's bytes go: no entry of this private state (marks: its slot's
 * and the ones moved aside, read again just now) says that the same request landed and nobody was told. same: this entry's
 * request against the new one (undefined: cannot be told, taken as the same one).
 */
export function checkTold(marks: ReadonlyArray<{ id: string; untold: boolean; same: boolean | undefined }>) {
  const m = marks.find((x) => x.untold && x.same !== false);
  invariant(!m, 'I50', `the same request landed before (journal ${String(m?.id).slice(0, 8)}) and nobody was told: sending it again would do it twice`);
}

/**
 * I174: right before a new call's bytes go, of the refused calls it goes past (open: asked about just now, not on chain, still able to land):
 * none is this very request (same: undefined, cannot be told, is taken as the same one) after the wallet had taken it. noResend says that:
 * the refusal was of a later hand-over than the one its caller was answered about. One the node refused (I110) cannot land.
 */
export function checkTaken(open: ReadonlyArray<Pick<JournalEntry, 'id' | 'noResend' | 'refusedBy' | 'resent'> & { same: boolean | undefined }>) {
  const m = open.find((x) => wasTaken(x) && x.same !== false);
  invariant(!m, 'I174', `the wallet had taken the same request (journal ${String(m?.id).slice(0, 8)}) before it refused to hand it over again, and it can still land: a new transaction beside it could do it twice`);
}

/** I120: the wallet is told to release a transaction's coins only when nobody can send it any more: not handed over, and its call's entry is gone. */
export function checkRelease(handed: boolean, inJournal: { id: string } | null, id: string) {
  invariant(!handed && inJournal?.id !== id, 'I120', 'the coins of a transaction that was handed over, or can still be sent, are released');
}
