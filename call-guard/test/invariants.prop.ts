// Property-based checks of docs/INVARIANTS.md. node test/invariants.prop.ts
//  A. decide() over arbitrary entries and observations (I1 I2 I7 I8 I14 I15 I17 + time monotonicity).
//  B. regressions for gaps found while writing the invariants (I18 concurrent settle, I19 in-memory vs durable entry,
//     runtime checks I5 / I12-I13), I21 force discard over random journals of healthy and damaged entries.
//  C. random scenarios: createGuardCore + MemoryJournalStore + fake SDK + the REAL indexer reader (src/chain/indexer.ts)
//     over a fake GraphQL endpoint whose chain lands, never lands, fails, partly fails, fails then lands again (replay),
//     lags, goes down, catches up (lookups answered from an older snapshot than block fields), changes network; a wallet
//     that retries (1010 after the tx landed); calls cut at random points (crash = the call hangs forever and its process dies,
//     or an injected throw); random reconcile / resolve / discard / restart / network reset; damaged entries (no tx ids,
//     no TTL, broken TTL, no hex id) and discard(key, { force: true }); a person's resolve / discard on what an earlier result
//     showed (I32); the cross-process lock taken over in the middle of an operation (I34); clean-up failures (I30 I31 I33);
//     at the end every entry left must have a way out (I21); 0.1.1 B bundle: callTx / open() settle the slot's earlier
//     entry first (B1), reconcile() stopped mid-way (B1 signal), open() of a call the app submits itself (B7), the app
//     upgrading its ledger era with an indexer that cannot see the other era's txs (B8, I37). After every step the
//     journal, the private states and the events are checked against a reference model of what the chain did.
// Set FC_SEED / FC_RUNS to replay or widen a run.
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import * as fc from 'fast-check';
import { decide, eraOf, type EntryFacts, type Observation, type Decision } from '../src/core/decide.ts';
import { checkDecision, InvariantError, stuckReason } from '../src/core/invariants.ts';
import { createGuardCore, CallCancelledError, CallNotStoredError, PendingCallError, StaleDecisionError, WalletRefusedError, RefusedCallLandedError, wasNotSent, wasRefused, type GuardEvent, type Seen } from '../src/guard.ts';
import { indexerChain } from '../src/chain/indexer.ts';
import { createCallGuard } from '../src/index.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { BUSY, sideKey, lockKeyOf, type JournalEntry, type JournalStore, type Liveness } from '../src/core/types.ts';
import { keyOf, stateHash } from '../src/core/hash.ts';
import { requestOf, sameRequest } from '../src/core/request.ts';
import { encode, decode, canonical, assertJournalable, JournalValueError } from '../src/core/codec.ts';

const T0 = Date.parse('2026-12-19T12:00:00Z');
const H = 3_600_000;
const seed = process.env.FC_SEED ? Number(process.env.FC_SEED) : undefined;
const modelOnly = process.env.FC_ONLY === 'model'; // mutation testing of the model alone
const runs = (n: number) => (process.env.FC_RUNS ? Number(process.env.FC_RUNS) : n);
const OUTCOMES = new Set(['stored', 'dropped', 'pending', 'offline', 'undecidable', 'conflict', 'busy', 'unreadable', 'foreign']);
// outcome -> actions decide() may pair it with (decision table in DESIGN.md)
const ACTIONS: Record<string, string[]> = { stored: ['save', 'delete'], dropped: ['delete'], pending: ['none'], offline: ['none'], undecidable: ['none'], conflict: ['none'], busy: ['none'], foreign: ['none'] };

// ───────────────────────── A. decide() ─────────────────────────
const hashA = fc.option(fc.constantFrom('h0', 'h1', 'h2'), { nil: undefined });
const scopeA = fc.option(fc.constantFrom('sA', 'sB'), { nil: undefined, freq: 2 }); // I27: entry / guard account (undefined: unscoped)
const eraA = fc.option(fc.constantFrom('v9', 'v10'), { nil: undefined }); // B8: the entry's ledger era (undefined: unmarked, v9)
const obsEraA = fc.option(fc.constantFrom('v9', 'v10'), { nil: undefined, freq: 2 }); // the guard's era (undefined: not compared)
const isoA = fc.integer({ min: -H, max: H }).map((d) => new Date(T0 + d).toISOString());
const submittedA = fc.record({
  phase: fc.constantFrom('submitting' as const, 'submitted' as const),
  prevHash: hashA, nextHash: hashA,
  txIds: fc.option(fc.array(fc.constantFrom('t1', 't2'), { maxLength: 2 }), { nil: undefined }),
  ttl: fc.option(isoA, { nil: undefined }),
  network: fc.option(fc.constantFrom('gA', 'gB'), { nil: undefined }),
  origin: fc.option(fc.constantFrom('o1', 'o2'), { nil: undefined }), // I14 / B1: block 1 of the chain instance it was made on
  scope: scopeA, era: eraA,
  // I35 (S8): a refused call a later call went past / a call that went past refused calls (mostly neither)
  passedBy: fc.oneof({ weight: 4, arbitrary: fc.constant(undefined) }, fc.constant('n1')),
  passedRefused: fc.oneof({ weight: 4, arbitrary: fc.constant(undefined) }, fc.constant(['r1']), fc.constant([] as string[])),
  fallibleIn: fc.oneof(fc.constant(undefined), fc.constantFrom([] as number[], [7], [7, 9])), // I150
});
const preA = fc.record({ phase: fc.constantFrom('reserved' as const, 'built' as const), prevHash: hashA, nextHash: hashA, scope: scopeA, era: eraA });
// I14 / B1: block 1 as the answer gives it: not given (a reader without it), none yet (null), or a hash and its time
const originA = fc.oneof({ weight: 3, arbitrary: fc.constant(undefined) }, fc.constant(null),
  { weight: 3, arbitrary: fc.record({ hash: fc.constantFrom('o1', 'o2'), time: fc.integer({ min: -2 * H, max: 2 * H }).map((d) => new Date(T0 + d)) }) });
const foundA = fc.option(fc.record({ txId: fc.constantFrom('t1', 't2'), status: fc.constantFrom('SucceedEntirely' as const, 'FailFallible' as const, 'FailEntirely' as const), blockHeight: fc.nat(100),
  segments: fc.constantFrom(undefined, [{ id: 0, success: true }, { id: 7, success: false }], [{ id: 7, success: true }, { id: 9, success: false }], [{ id: 7, success: false }, { id: 9, success: false }], [{ id: 7, success: false }, { id: 7, success: true }]) }), { nil: null }).map((x) => x as (typeof x & { segments?: { id: number; success: boolean }[] }) | null);
/** I150, restated: every segment of the call is there once and failed. */
const gone = (e: EntryFacts, o: Observation) => !o.pre && o.chain.ok && o.chain.answer.found?.status === 'FailFallible' && !!e.fallibleIn?.length
  && !e.fallibleIn.some((id) => ((o.chain as any).answer.found.segments ?? []).filter((s: any) => s.id === id).map((s: any) => s.success).join() !== 'false');
const chainA = fc.oneof(
  fc.record({ ok: fc.constant(false as const), why: fc.constantFrom('timeout', 'ECONNREFUSED') }),
  fc.record({ ok: fc.constant(true as const), answer: fc.record({ time: fc.integer({ min: -2 * H, max: 2 * H }).map((d) => new Date(T0 + d)), found: foundA, origin: originA }), network: fc.option(fc.constantFrom('gA', 'gB'), { nil: undefined }) }),
);
const postObsA = fc.record({ pre: fc.constant(false as const), chain: chainA, storedHash: hashA, scope: scopeA, era: obsEraA, pastLanded: fc.option(fc.boolean(), { nil: undefined }) /* I541 */ });
const preObsA = fc.record({ pre: fc.constant(true as const), ownerAlive: fc.boolean(), scope: scopeA, era: obsEraA });
const marginA = fc.integer({ min: 0, max: 300_000 });
// I27/I29, restated independently of src (decide.ts otherScope): not this guard's account, "no scope" being a value of its own.
const notOurs = (e: EntryFacts, o: Observation) => e.scope !== o.scope;
// I37, restated independently of src (decide.ts otherEra): the guard reads another ledger era than the entry was written
// for (an entry without era is v9; a guard that names no era is not compared).
const acrossEras = (e: EntryFacts, o: Observation) => o.era !== undefined && (e.era ?? 'v9') !== o.era;
// A TTL the chain can be compared with, restated independently of src (decide.ts validTtl).
const validTtl = (t: unknown): t is string => typeof t === 'string' && t !== '' && Number.isFinite(Date.parse(t));
// I14 / B1, restated independently of src (decide.ts otherOrigin): the answer is from another instance of the network (the
// entry names block 1 and the answer's differs; or the entry names none and block 1 came after its TTL + margin), or it
// cannot be confirmed (the entry names block 1, the answer gives none: not given, or none yet / an indexer re-syncing).
const otherInstance = (e: EntryFacts, o: Observation, m: number) => {
  if (o.pre || !o.chain.ok) return false;
  const b1 = o.chain.answer.origin;
  if (e.origin) return !!b1 && b1.hash !== e.origin;
  return !!b1 && validTtl(e.ttl) && b1.time.getTime() > Date.parse(e.ttl) + m;
};
// I35 (S8), restated independently of src: a refused call a later call went past, or a call that went past refused
// calls (a non-empty list) one of which the chain shows too (I541), both started from one stored state; "already saved" is no proof for either, and the first is
// never saved by itself
const passedR = (e: EntryFacts) => typeof e.passedBy === 'string' && e.passedBy !== '';
const touchedR = (e: EntryFacts, o: { pastLanded?: boolean }) => passedR(e) || (Array.isArray(e.passedRefused) && e.passedRefused.length > 0 && o.pastLanded === true);
const unconfirmed = (e: EntryFacts, o: Observation) => !o.pre && o.chain.ok && !!e.origin && (o.chain.answer.origin === undefined || o.chain.answer.origin === null);
const caseA = fc.oneof(fc.tuple(preA as fc.Arbitrary<EntryFacts>, preObsA as fc.Arbitrary<Observation>), fc.tuple(submittedA as fc.Arbitrary<EntryFacts>, postObsA as fc.Arbitrary<Observation>));

// fast-check 5: fc.assert returns a Promise even for a synchronous property, and a failure rejects it. Not awaited, a
// failing property printed "ok prop" first and died later as an unhandled rejection (FABLE-REVIEW-G); every call awaits.
async function prop(name: string, arb: fc.Arbitrary<any>, p: (...a: any[]) => void, n = 3000) {
  if (modelOnly) return;
  await fc.assert(fc.property(arb, (a: any) => { p(...a); }), { numRuns: runs(n), seed });
  console.log(`ok prop ${name}`);
}
const asEntry = (e: EntryFacts) => ({ key: 'k', id: 'i', contractAddress: 'c', privateStateId: 'p', circuitId: 'x', owner: { pid: 1, host: 'h', run: 'r' }, createdAt: '', updatedAt: '', ...e }) as JournalEntry;

// I15: total (every well-formed input gets a decision from the table) and deterministic and pure.
await prop('I15 decide is total, deterministic and pure', fc.tuple(caseA, marginA), ([e, o], m) => {
  const e0 = structuredClone(e), o0 = structuredClone(o);
  const d = decide(e, o, m);
  assert.ok(OUTCOMES.has(d.outcome) && ACTIONS[d.outcome]?.includes(d.action) && typeof d.detail === 'string', JSON.stringify(d));
  assert.deepEqual(decide(e, o, m), d);
  assert.deepEqual(structuredClone(e), e0); assert.deepEqual(structuredClone(o), o0); // (fast-check records have a null prototype)
});
await prop('I15 an observation of the wrong kind is refused, never guessed', fc.tuple(fc.oneof(fc.tuple(preA, postObsA), fc.tuple(submittedA, preObsA)), marginA), ([e, o], m) => {
  assert.throws(() => decide(e as EntryFacts, o as Observation, m), /decide: /);
});
// I1: delete only with proof.
await prop('I1 delete only with chain proof or a dead pre-submit owner', fc.tuple(caseA, marginA), ([e, o], m) => {
  const d = decide(e, o, m);
  if (d.action !== 'delete') return;
  if (o.pre) { assert.equal(o.ownerAlive, false); return; }
  assert.ok(o.chain.ok, 'delete without an answer');
  const found = o.chain.answer.found;
  const late = o.chain.answer.time.getTime() > Date.parse(e.ttl!) + m;
  const proof = found ? gone(e, o) || (found.status === 'FailEntirely' && late) || (found.status === 'SucceedEntirely' && o.storedHash === e.nextHash && !touchedR(e, o)) : late;
  assert.ok(proof, JSON.stringify({ e, o, d }));
});
// I2 + I8: save only on SucceedEntirely over exactly the state the call started from.
await prop('I2/I8 save only on SucceedEntirely and only over prevHash', fc.tuple(caseA, marginA), ([e, o], m) => {
  const d = decide(e, o, m);
  if (o.pre) { assert.notEqual(d.action, 'save'); return; }
  if (d.action === 'save') {
    assert.ok(o.chain.ok && o.chain.answer.found?.status === 'SucceedEntirely');
    assert.equal(o.storedHash, e.prevHash); assert.notEqual(o.storedHash, e.nextHash);
    assert.ok(!passedR(e), 'I35 (S8) a refused call a later call went past is never saved by itself');
  }
  const landed = o.chain.ok && o.chain.answer.found?.status === 'SucceedEntirely' && e.txIds?.length && e.ttl && !(e.network && o.chain.network && e.network !== o.chain.network) && !notOurs(e, o) && !otherInstance(e, o, m) && !unconfirmed(e, o);
  assert.equal(d.outcome === 'conflict', !!landed && !(o.storedHash === e.nextHash ? !touchedR(e, o as any) : o.storedHash === e.prevHash && !passedR(e)), JSON.stringify({ e, o, d }));
});
// I56: without private state a landing is all there is to know: whatever is stored, and whatever went past it, the decision is the one of
// a call whose state is already saved and that nothing went past. So never a save and never a conflict.
await prop('I56 no private state: never saved, never a conflict; the decision of an already saved call that nothing went past', fc.tuple(submittedA, postObsA, marginA), (e, o, m) => {
  const plain = { ...e, privateStateId: '' }, d = decide(plain, o, m), same = decide({ ...e, privateStateId: 'p', passedBy: undefined, passedRefused: undefined }, { ...o, storedHash: e.nextHash }, m);
  assert.notEqual(d.action, 'save'); assert.notEqual(d.outcome, 'conflict'); assert.deepEqual([d.outcome, d.action, d.reason, d.retryAfterMs], [same.outcome, same.action, same.reason, same.retryAfterMs], JSON.stringify({ e, o, d }));
  checkDecision(asEntry(plain), { ...o, storedHash: e.nextHash }, d, m); // (the guard's own observation: there is nothing stored)
});
// I7: no answer, no change.
await prop('I7 no chain answer => no action', fc.tuple(submittedA, postObsA.filter((o) => !o.chain.ok), marginA), (e, o, m) => {
  const d = decide(e, o, m);
  assert.equal(d.action, 'none'); assert.ok(d.outcome === 'offline' || d.outcome === 'undecidable' || (d.outcome === 'foreign' && notOurs(e, o)));
});
// I27/I29: an entry whose scope is not the guard's is foreign: no save, no delete, whatever the chain or the owner says
// (pre-submit too). "No scope" counts as a scope of its own (I29): an unscoped entry is foreign to a scoped guard and a
// scoped entry to a guard without scope.
await prop('I27/I29 e.scope != o.scope (none included) => foreign, no action', fc.tuple(caseA, marginA), ([e, o], m) => {
  const d = decide(e, o, m);
  if (e.scope === o.scope) return;
  assert.equal(d.outcome, 'foreign'); assert.equal(d.action, 'none');
  assert.match(d.detail, e.scope === undefined ? /without a scope.*guard WITHOUT scope/ : /another account/);
});
// ... and when both have no scope, the decision is the one two equal scopes get (as before scope existed).
await prop('I27/I29 both without scope => the same decision as for equal scopes', fc.tuple(caseA, marginA), ([e, o], m) => {
  if (e.scope !== undefined || o.scope !== undefined) return;
  assert.deepEqual(decide(e, o, m), decide({ ...e, scope: 'sX' }, { ...o, scope: 'sX' } as Observation, m));
});
// I14: foreign entries are kept.
await prop('I14 another network => foreign, kept', fc.tuple(submittedA, postObsA, marginA), (e, o, m) => {
  const d = decide(e, o, m);
  const foreign = o.chain.ok && e.network && o.chain.network && e.network !== o.chain.network;
  if (foreign) assert.equal(d.action, 'none');
  if (foreign && e.txIds?.length && e.ttl) assert.equal(d.outcome, 'foreign');
});
// I14 / B1: the same genesis is not the same chain. Another instance => foreign; an instance that cannot be confirmed =>
// offline; either way no action. Otherwise block 1 changes nothing: the decision is the one without it.
await prop('I14 another instance of the network (block 1) => foreign, unconfirmed => offline, no action; else as without', fc.tuple(submittedA, postObsA, marginA), (e, o, m) => {
  const d = decide(e, o, m);
  const other = otherInstance(e, o, m), unsure = unconfirmed(e, o);
  if (other || unsure) assert.equal(d.action, 'none', JSON.stringify({ e, o, d }));
  const before = !notOurs(e, o) && !!e.txIds?.length && validTtl(e.ttl) && !(e.network && o.chain.ok && o.chain.network && e.network !== o.chain.network);
  if (before && unsure) assert.equal(d.outcome, 'offline'); else if (before && other) assert.equal(d.outcome, 'foreign');
  if (before && other && !unsure) assert.match(d.detail, /re-created with the same genesis/);
  if (!other && !unsure && o.chain.ok) assert.deepEqual(decide({ ...e, origin: undefined }, { ...o, chain: { ...o.chain, answer: { ...o.chain.answer, origin: undefined } } } as Observation, m), d);
});
// I17: retryAfterMs exactly for pending, never negative.
await prop('I17 retryAfterMs defined iff pending, and >= 0', fc.tuple(caseA, marginA), ([e, o], m) => {
  const d = decide(e, o, m);
  assert.equal(d.retryAfterMs !== undefined, d.outcome === 'pending');
  if (d.outcome === 'pending') assert.ok(Number.isFinite(d.retryAfterMs) && d.retryAfterMs! >= 0, String(d.retryAfterMs));
});
// reason (SettleReason, asked for by the ui lane): restated from the observation, independently of decide.ts. FailEntirely
// kept before TTL + margin is 'fail-entirely-until-ttl' (never 'not-on-chain'); every drop and undecidable says why; the
// other outcomes carry none.
await prop('reason: exactly the decision table\'s', fc.tuple(caseA, marginA), ([e, o], m) => {
  const d = decide(e, o, m);
  const st = !o.pre && o.chain.ok ? o.chain.answer.found?.status : undefined;
  const want = d.outcome === 'dropped' ? (o.pre ? 'never-sent' : st === 'FailEntirely' ? 'fail-entirely' : st === 'FailFallible' ? (gone(e, o) ? 'no-effect' : 'BAD') : 'expired')
    : d.outcome === 'pending' ? (st === 'FailEntirely' ? 'fail-entirely-until-ttl' : 'not-on-chain')
    : d.outcome === 'undecidable' ? (!e.txIds?.length || !validTtl(e.ttl) ? 'no-tx-ids-or-ttl' : st === 'FailFallible' ? 'fail-fallible' : 'cross-era')
    : d.outcome === 'conflict' ? (!o.pre && (o.storedHash === e.nextHash ? touchedR(e, o as any) : passedR(e)) ? 'double-landing' : undefined)
    : undefined;
  assert.equal(d.reason, want, JSON.stringify({ e, o, d }));
  if (d.reason === 'cross-era') assert.ok(acrossEras(e, o) && !o.pre && o.chain.ok && o.chain.answer.time.getTime() > Date.parse(e.ttl!) + m, 'cross-era only across eras, past TTL + margin');
  // kept only while the same bytes can still land: chain time not past TTL + margin
  if (d.reason === 'fail-entirely-until-ttl') assert.ok(!o.pre && o.chain.ok && o.chain.answer.time.getTime() <= Date.parse(e.ttl!) + m);
});
// I37 (B8): across ledger eras a submitted entry is never dropped; the only delete is "already saved" (the stored state
// is its candidate). Pre-submit entries (never sent) are not compared.
await prop('I37 across eras: no drop of a submitted entry (only the already-saved delete)', fc.tuple(submittedA, postObsA, marginA), (e, o, m) => {
  const d = decide(e, o, m);
  if (!acrossEras(e, o) || d.action !== 'delete') return;
  assert.ok(o.chain.ok && o.chain.answer.found?.status === 'SucceedEntirely' && o.storedHash === e.nextHash && !touchedR(e, o as any), JSON.stringify({ e, o, d }));
  assert.notEqual(d.outcome, 'dropped');
});
// ... and that is the only difference: the decision within the entry's own era, unless that one is a drop; a drop becomes
// undecidable (past TTL + margin: a person's, with force discard).
await prop('I37 across eras: the same decision as within the era, a drop becomes undecidable', fc.tuple(caseA, marginA), ([e, o], m) => {
  if (!acrossEras(e, o)) return;
  const d = decide(e, o, m); const same = decide(e, { ...o, era: e.era ?? 'v9' } as Observation, m);
  if (o.pre || same.outcome !== 'dropped') { assert.deepEqual(d, same); return; }
  assert.equal(d.action, 'none'); assert.equal(d.outcome, 'undecidable');
  // (I150: recorded as failed whole. It is shown on chain, so the way out is resolve(), as for any other FailFallible)
  if (same.reason === 'no-effect') { assert.equal(d.reason, 'fail-fallible'); assert.match(d.detail, /decide with resolve\(\)|resolve\(key, 'drop'/); return; }
  assert.match(d.detail, /ledger era .*\(I37\).*force: true/);
});
// Time only moves a missing tx towards dropped, never back: pending at t => pending at any earlier t; dropped => dropped later.
await prop('I1 time-monotone: a later chain time never revives, an earlier one never drops', fc.tuple(submittedA, postObsA.filter((o) => o.chain.ok && (!o.chain.answer.found || o.chain.answer.found.status === 'FailEntirely')), marginA, fc.integer({ min: 0, max: 2 * H })), (e, o, m, dt) => {
  const at = (ms: number) => decide(e, { ...o, chain: { ...(o.chain as any), answer: { ...(o.chain as any).answer, time: new Date(ms) } } }, m).outcome;
  const t = (o.chain as any).answer.time.getTime();
  if (at(t) === 'dropped') assert.equal(at(t + dt), 'dropped');
  if (at(t) === 'pending') assert.equal(at(t - dt), 'pending');
});
// The runtime restatement (src/core/invariants.ts checkDecision) accepts every decision decide() makes.
// Domain: guard.ts always reads storedHash when the chain shows SucceedEntirely (decide's precondition, INVARIANTS.md I15).
const guardDomain = ([e, o]: [EntryFacts, Observation]) => o.pre || !(o.chain.ok && o.chain.answer.found?.status === 'SucceedEntirely') || o.storedHash !== undefined;
await prop('runtime checkDecision accepts every decide() result', fc.tuple(caseA.filter(guardDomain), marginA), ([e, o], m) => {
  checkDecision(asEntry(e), o, decide(e, o, m), m);
});
// FailEntirely (I1, review must-fix 4): before TTL + margin it is kept; after, it is dropped.
await prop('I1 FailEntirely: never dropped before TTL + margin', fc.tuple(submittedA.filter((e) => !!e.txIds?.length && !!e.ttl && !e.network && !e.origin && !e.scope), marginA, fc.integer({ min: -2 * H, max: 2 * H })), (e, m, dt) => {
  const time = new Date(Date.parse(e.ttl!) + m + dt);
  const d = decide(e, { pre: false, chain: { ok: true, answer: { time, found: { txId: 't1', status: 'FailEntirely', blockHeight: 5 } } } }, m);
  assert.equal(d.outcome, dt > 0 ? 'dropped' : 'pending', d.detail);
  assert.match(d.detail, /block 5 as FailEntirely/);
});
// ... and rejects the unsafe ones (a decision table edited by mistake).
if (!modelOnly) {
  const e = asEntry({ phase: 'submitted', prevHash: 'h0', nextHash: 'h1', txIds: ['t1'], ttl: new Date(T0).toISOString() });
  const ok = (found: any, storedHash?: string): Observation => ({ pre: false, chain: { ok: true, answer: { time: new Date(T0), found } }, storedHash });
  const bad: [Observation, Decision][] = [
    [ok(null), { outcome: 'dropped', action: 'delete', detail: '' }],                                                   // empty, before TTL+margin
    [{ pre: false, chain: { ok: false, why: 'x' } }, { outcome: 'dropped', action: 'delete', detail: '' }],               // no answer
    [ok({ txId: 't1', status: 'FailFallible' }), { outcome: 'stored', action: 'save', detail: '' }],                     // save on FailFallible
    [ok({ txId: 't1', status: 'SucceedEntirely' }, 'h9'), { outcome: 'stored', action: 'save', detail: '' }],            // overwrite
    [{ pre: true, ownerAlive: true }, { outcome: 'dropped', action: 'delete', detail: '' }],                             // live owner
    [ok({ txId: 't1', status: 'FailEntirely' }), { outcome: 'dropped', action: 'delete', detail: '' }],                  // FailEntirely before TTL+margin
  ];
  for (const [o, d] of bad) assert.throws(() => checkDecision({ ...e, phase: o.pre ? 'built' : 'submitted' }, o, d, 120_000), InvariantError);
  // FailEntirely: accepted only after TTL+margin
  const fe = (time: number): Observation => ({ pre: false, chain: { ok: true, answer: { time: new Date(time), found: { txId: 't1', status: 'FailEntirely' } } } });
  const del: Decision = { outcome: 'dropped', action: 'delete', detail: '' };
  checkDecision(e, fe(T0 + 120_001), del, 120_000);
  assert.throws(() => checkDecision(e, fe(T0 + 120_000), del, 120_000), (x: any) => x instanceof InvariantError && x.id === 'I1');
  // I27: a save or delete of another account's entry (a decide() that lost its scope check), pre-submit too
  assert.throws(() => checkDecision({ ...e, scope: 'sA' }, { ...ok({ txId: 't1', status: 'SucceedEntirely' }, 'h0'), scope: 'sB' }, { outcome: 'stored', action: 'save', detail: '' }, 120_000), (x: any) => x instanceof InvariantError && x.id === 'I27');
  assert.throws(() => checkDecision({ ...e, phase: 'built', scope: 'sA' }, { pre: true, ownerAlive: false }, { outcome: 'dropped', action: 'delete', detail: '' }, 120_000), (x: any) => x instanceof InvariantError && x.id === 'I27');
  // I37: a drop across eras (a decide() that lost its era check); the already-saved delete across eras is accepted
  const late = (found: any, storedHash?: string): Observation => ({ pre: false, chain: { ok: true, answer: { time: new Date(T0 + 120_001), found } }, storedHash, era: 'v10' });
  assert.throws(() => checkDecision(e, late(null), del, 120_000), (x: any) => x instanceof InvariantError && x.id === 'I37');
  assert.throws(() => checkDecision({ ...e, era: 'v9' }, late({ txId: 't1', status: 'FailEntirely' }), del, 120_000), (x: any) => x instanceof InvariantError && x.id === 'I37');
  checkDecision(e, late({ txId: 't1', status: 'SucceedEntirely' }, 'h1'), { outcome: 'stored', action: 'delete', detail: '' }, 120_000);
  checkDecision({ ...e, era: 'v10' }, late(null), del, 120_000);
  // I14 / B1: a drop on an answer from another instance of the network (a decide() that lost its block-1 check)
  const b1 = (origin: any): Observation => ({ pre: false, chain: { ok: true, answer: { time: new Date(T0 + 120_001), found: null, origin } } });
  for (const [ent, o] of [[{ ...e, origin: 'o1' }, b1({ hash: 'o2', time: new Date(T0) })], [{ ...e, origin: 'o1' }, b1(null)], [{ ...e, origin: 'o1' }, b1(undefined)], [e, b1({ hash: 'o2', time: new Date(T0 + 120_001) })]] as const)
    assert.throws(() => checkDecision(ent, o, del, 120_000), (x: any) => x instanceof InvariantError && x.id === 'I14');
  checkDecision({ ...e, origin: 'o1' }, b1({ hash: 'o1', time: new Date(0) }), del, 120_000); checkDecision(e, b1({ hash: 'o2', time: new Date(T0 + 120_000) }), del, 120_000);
  console.log('ok runtime checkDecision rejects 14 unsafe decisions (FailEntirely before TTL+margin; another account\'s entry, I27; a drop across ledger eras, I37; a drop on another instance of the network, I14)');
}
// Boundary noted in INVARIANTS.md (I17): exactly at TTL + margin the entry is still pending, with retryAfterMs 0.
if (!modelOnly) assert.deepEqual(decide({ phase: 'submitted', txIds: ['t'], ttl: new Date(T0).toISOString() }, { pre: false, chain: { ok: true, answer: { time: new Date(T0 + 1000), found: null } } }, 1000).retryAfterMs, 0);
if (!modelOnly) console.log('ok I17 boundary: chain time == TTL + margin -> pending, retryAfterMs 0 (documented)');
// I17 for damaged entries: an unparseable TTL is undecidable (like a missing one), never pending with retryAfterMs NaN.
if (!modelOnly) {
  for (const ttl of ['not-a-date', 'garbage', '2026-13-45T99:99:99Z']) for (const found of [null, { txId: 't', status: 'FailEntirely' as const }, { txId: 't', status: 'SucceedEntirely' as const }]) {
    const d = decide({ phase: 'submitted', txIds: ['t'], ttl, prevHash: 'a', nextHash: 'b' }, { pre: false, chain: { ok: true, answer: { time: new Date(T0), found } }, storedHash: 'a' }, 1000);
    assert.deepEqual([d.outcome, d.action, d.retryAfterMs], ['undecidable', 'none', undefined], `${ttl} ${found?.status}`);
  }
  console.log('ok I17 unparseable TTL -> undecidable, no retryAfterMs (empty answer, FailEntirely, SucceedEntirely alike)');
}

// I26 (journalable range): over random values of the allowed range, decode(encode(x)) deep-equals x and the state
// hash is injective (equal hashes <=> equal values; key order ignored). The leaf domain is kept small so equal and
// near-equal pairs (1 vs 1n vs "1", [] vs {}, bytes vs array, tag-like keys, a Map vs its list of pairs) actually meet. Any value with a
// class instance, a function, an invalid Date or undefined somewhere inside is refused. (I235; test/values.unit.ts asks the official store itself.)
{
  const keyJ = fc.constantFrom('a', 'b', '1', '10', '$b', '$u', 'x y');
  const leafJ = fc.oneof(fc.constant(null), fc.boolean(), fc.constantFrom('', '1', 'a', '$b'), fc.integer({ min: -2, max: 2 }), fc.constantFrom(0.5, -1.25, 1e21),
    fc.bigInt({ min: -2n, max: 2n }), fc.uint8Array({ maxLength: 2, max: 1 }),
    fc.constantFrom(-0, NaN, Infinity), fc.integer({ min: 0, max: 2 }).map((n) => new Date(n)), fc.uint16Array({ maxLength: 2, max: 1 }));
  const { treeJ } = fc.letrec<{ treeJ: unknown }>((tie) => ({
    treeJ: fc.oneof({ depthSize: 'small', withCrossShrink: true }, leafJ, fc.array(tie('treeJ'), { maxLength: 3 }),
      fc.dictionary(keyJ, tie('treeJ'), { maxKeys: 3, noNullPrototype: true }),
      fc.array(tie('treeJ'), { maxLength: 3 }).map((l) => new Set(l)), fc.array(fc.tuple(tie('treeJ'), tie('treeJ')), { maxLength: 2 }).map((l) => new Map(l))),
  }));
  const inOrder = (x: any): any => (x instanceof Map || x instanceof Set ? { [`<${x.constructor.name}>`]: [...x].map(inOrder) } : Array.isArray(x) ? x.map(inOrder) : x && Object.getPrototypeOf(x) === Object.prototype ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, inOrder(v)])) : x); // the order of a Map counts
  const eqJ = (x: unknown, y: unknown) => { try { assert.deepStrictEqual(inOrder(x), inOrder(y)); return true; } catch { return false; } };
  await prop('I26 allowed range: assertJournalable accepts, decode(encode(x)) deep-equals x', fc.tuple(treeJ), (x) => {
    assertJournalable(x); assert.deepStrictEqual(decode(encode(x)), x);
  });
  await prop('I26 stateHash injective over the allowed range (equal hash <=> equal value, key order ignored)', fc.tuple(treeJ, treeJ), (x, y) => {
    assert.equal(canonical(x) === canonical(y), eqJ(x, y), `${canonical(x)} vs ${canonical(y)}`);
    assert.equal(stateHash(x) === stateHash(y), eqJ(x, y));
    const rev = decode(encode(x)); assert.equal(stateHash(rev), stateHash(x)); // what the journal gives back hashes the same
  });
  const poison = fc.constantFrom<[string, () => unknown]>(['BigInt64Array', () => new BigInt64Array(1)], ['invalid Date', () => new Date(NaN)], ['a Map with a function', () => new Map([[1, () => 1]])],
    ['class', () => new (class P { a = 1; })()], ['ArrayBuffer', () => new ArrayBuffer(1)], ['function', () => () => 1], ['undefined', () => undefined],
    ['a RegExp in use', () => Object.assign(/a/g, { lastIndex: 1 })], ['a Set with undefined', () => new Set([undefined])]);
  await prop('I26 a value outside the range anywhere inside is refused with its path', fc.tuple(treeJ, poison, fc.array(fc.oneof(keyJ, fc.nat({ max: 2 })), { maxLength: 3 })), (x, [what, make], steps) => {
    if (!steps.length && what === 'undefined') return; // undefined at the top means "no private state" (allowed)
    // put the poison at a path built from steps (objects: key, arrays: index), creating containers as needed
    const root: any = { r: x }; let cur: any = root; let k: string | number = 'r'; let path = 'state';
    for (const st of steps) {
      const box = typeof st === 'number' ? new Array(st + 1).fill(0) : {};
      cur[k] = box; cur = box; k = st; path += typeof st === 'number' ? `[${st}]` : '{#1}'; // a place, never the key's name
    }
    cur[k] = make();
    assert.throws(() => assertJournalable(root.r), (e: any) => e instanceof JournalValueError && e.path.startsWith(path), path);
  });
}

// I21 (way out): an entry stuckReason() does not name is settled by decide() once the chain answers past TTL + margin, or
// left to resolve() only because the chain shows it landed (SucceedEntirely/FailFallible). Conversely an entry without
// tx ids or a valid TTL is never settled by an empty answer: only discard(key, { force: true }) removes it.
const damagedA = fc.record({
  phase: fc.constantFrom('reserved' as const, 'built' as const, 'submitting' as const, 'submitted' as const),
  prevHash: hashA, nextHash: hashA,
  txIds: fc.constantFrom(undefined, [] as string[], ['ab'], ['zz'], ['zz', 'ab'], ['0xab']),
  ttl: fc.oneof(isoA, fc.constantFrom(undefined, '', 'garbage', '2026-13-45')),
}, { requiredKeys: ['phase'] });
await prop('I21 every entry stuckReason() does not name has a way out once the chain answers', fc.tuple(damagedA, foundA, hashA, marginA), (e, found, storedHash, m) => {
  const ent = asEntry(e as EntryFacts);
  if (e.phase === 'reserved' || e.phase === 'built') { assert.equal(decide(e as EntryFacts, { pre: true, ownerAlive: false }, m).action, 'delete'); return; }
  const ttlOk = typeof e.ttl === 'string' && Number.isFinite(Date.parse(e.ttl));
  const time = new Date((ttlOk ? Date.parse(e.ttl!) : T0) + m + 1);
  const d = decide(e as EntryFacts, { pre: false, chain: { ok: true, answer: { time, found } }, storedHash }, m);
  if (stuckReason(ent) === null) {
    const resolvable = (d.outcome === 'undecidable' || d.outcome === 'conflict') && (found?.status === 'SucceedEntirely' || found?.status === 'FailFallible');
    assert.ok(d.action !== 'none' || resolvable, `${JSON.stringify(e)} ${found?.status}: ${d.outcome}`);
  } else if (!e.txIds?.length || !ttlOk) {
    assert.ok(found !== null || d.action === 'none');
    if (found === null) assert.equal(d.action, 'none', `${JSON.stringify(e)}: an empty answer never settles a stuck entry`);
  }
});

// ───────────────────────── B. regressions ─────────────────────────
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const TTL = T0 + H;
const v = (total: number, tag: string, from: string | null = null) => ({ total, tag, from });
function rig(opts: { slowFirstGet?: boolean; failPut?: string } = {}) {
  const store = new Map<string, any>(); const chain = new Map<string, any>(); let slow = !!opts.slowFirstGet; let n = 0;
  const j = new MemoryJournalStore(); const put = j.put.bind(j); let failPut = opts.failPut;
  j.put = async (e: JournalEntry) => { if (e.phase === failPut) { failPut = undefined; throw new Error('disk full'); } return put(e); };
  const providers: any = {
    privateStateProvider: { forContract: () => ({
      get: async (k: string) => { const x = store.get(k) ?? null; if (slow) { slow = false; await sleep(40); } return x; },
      set: async (k: string, x: unknown) => { store.set(k, x); } }) },
    midnightProvider: { submitTx: async (f: any) => { chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 1 }); return f.id; } },
  };
  const sdk = { createUnprovenCallTx: async () => { const cur = store.get('ps'); const id = `ee${++n}`; return { private: { nextPrivateState: v(cur.total + 1, id, cur.tag), unprovenTx: { id, ttl: TTL } } }; },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) };
  const fake: any = { observe: async (ids: string[]) => { for (const id of ids) { const r = chain.get(id); if (r) return { time: new Date(T0), found: { txId: id, ...r }, network: 'g' }; } return { time: new Date(T0), found: null, network: 'g' }; }, genesis: async () => 'g' };
  return { store, chain, j, providers, sdk, fake };
}
const callOpts = { contractAddress: 'c', privateStateId: 'ps', circuitId: 'x' };
if (!modelOnly) {
  // I18. Before: Node liveness had no in-process lock, so two reconciles (or reconcile + callTx's own settle) could settle
  // the same entry at once. A stale one read the old stored state, a new call landed and saved, then the stale one saved
  // its candidate over it: a landed SucceedEntirely state was lost (final total 1 instead of 2).
  const r = rig({ slowFirstGet: true });
  const v0 = v(0, 'init'), v1 = v(1, 'ee0', 'init');
  r.store.set('ps', v0); r.chain.set('ee0', { status: 'SucceedEntirely', blockHeight: 1 });
  await r.j.create({ key: keyOf('c', 'ps'), id: 'e1', contractAddress: 'c', privateStateId: 'ps', circuitId: 'x', phase: 'submitted', owner: { pid: 1, host: 'h', run: 'r' },
    prevHash: stateHash(v0), nextHash: stateHash(v1), nextPrivateState: v1, txIds: ['ee0'], ttl: new Date(TTL).toISOString(), network: 'g', createdAt: 'a', updatedAt: 'a' });
  const g = createCallGuard(r.providers, { journal: r.j, chain: r.fake, sdk: r.sdk, waitMs: 5, pollMs: 1 });
  const slowOne = g.reconcile();
  await sleep(5);
  await g.reconcile();
  const second = await g.callTx(callOpts).then((x) => x, (e) => e);
  await slowOne;
  const landedAll = second?.status === 'SucceedEntirely' ? 2 : 1; // if the second call landed, its state must be the stored one
  assert.equal(r.store.get('ps').total, landedAll, 'a landed state was overwritten by a stale concurrent settle');
  console.log(`ok I18 concurrent settle in one process: serialized (second call ${second?.status ?? second?.constructor?.name}), no landed state overwritten`);
}
if (!modelOnly) {
  // I19. Before: update() changed the in-memory entry before journal.put. A failed write at 'submitting' (nothing sent)
  // left memory saying submitting and the journal saying built: callTx threw CallNotStoredError('pending', "can still
  // land") for a tx that was never sent, and the live-owned 'built' entry blocked this private state for maxBuildMs (30 min).
  const r = rig({ failPut: 'submitting' }); r.store.set('ps', v(0, 'init'));
  const g = createCallGuard(r.providers, { journal: r.j, chain: r.fake, sdk: r.sdk, waitMs: 5, pollMs: 1 });
  const e1 = await g.callTx(callOpts).then(() => null, (e) => e);
  assert.ok(e1 && !(e1 instanceof CallNotStoredError) && /disk full/.test(e1.message), `wrong report: ${e1?.message}`);
  assert.equal((await r.j.list()).entries.length, 0, 'reservation left behind');
  assert.equal((await g.callTx(callOpts)).status, 'SucceedEntirely');
  console.log('ok I19 journal write fails before submit: error reported as is, slot freed, next call goes through');
}
if (!modelOnly) {
  // I5 runtime check: a private state store that "saves" without saving must not lose the journal entry.
  const r = rig(); r.store.set('ps', v(0, 'init'));
  r.providers.privateStateProvider = { forContract: () => ({ get: async (k: string) => r.store.get(k) ?? null, set: async () => {} }) };
  const g = createCallGuard(r.providers, { journal: r.j, chain: r.fake, sdk: r.sdk, waitMs: 5, pollMs: 1 });
  await assert.rejects(g.callTx(callOpts), (e: any) => e instanceof InvariantError && e.id === 'I5');
  assert.equal((await r.j.list()).entries.length, 1); console.log('ok I5 runtime: save that did not persist -> InvariantError, journal entry kept');
}
if (!modelOnly) {
  // I12/I13 + I45: an SDK that hands a second, different tx to submitTx after the first was accepted must not rewind the
  // journal to 'submitting' or forget the first tx id (it may land). midnight-js 6 calls submitTx once. Since FABLE-REVIEW-G
  // (recommendation 9) the second call is refused before anything (I45: one hand-over per call, no second beforeSubmit),
  // so the call settles the first tx from the chain like any submit that reported an error (pending here).
  const r = rig(); r.store.set('ps', v(0, 'init')); let sends = 0; const evs: GuardEvent[] = [];
  r.sdk.submitTxAsync = async (p: any, o: any) => { await p.midnightProvider.submitTx(o.unprovenTx); return p.midnightProvider.submitTx({ ...o.unprovenTx, id: 'bb' }); };
  r.chain.clear(); r.providers.midnightProvider.submitTx = async (f: any) => { sends++; return f.id; }; // nothing lands yet
  const g = createCallGuard(r.providers, { journal: r.j, chain: r.fake, sdk: r.sdk, waitMs: 5, pollMs: 1, onEvent: (e) => evs.push(e) });
  await assert.rejects(g.callTx(callOpts), (e: any) => e instanceof CallNotStoredError && e.outcome === 'pending' && !wasNotSent(e));
  assert.match((evs.find((x) => x.kind === 'settled') as any)?.detail ?? '', /submit reported: call-guard: submitTx was called a second time/);
  const left = (await r.j.list()).entries; assert.equal(left[0]?.phase, 'submitted'); assert.deepEqual(left[0]?.txIds, ['ee1']);
  assert.deepEqual([sends, evs.filter((x) => x.kind === 'beforeSubmit').length], [1, 1]);
  console.log('ok I12/I13 + I45: a second submitTx of one call is refused before it leaves (1 send, 1 beforeSubmit); journal stays submitted with the first tx id, settled from the chain');
}

const entryShape = (e: any) => ({ phase: e.phase, txIds: e.txIds, ttl: e.ttl, owner: !!e.owner, updatedAt: e.updatedAt });
if (!modelOnly) {
  // I21 force discard, over random journals of healthy and damaged entries with a chain that always answers:
  // reconcile, then resolve('drop') for landed ones, then discard(key, { force: true, reason }) leaves the journal empty;
  // force removes only stuckReason() entries whose tx the chain does not show landed, never touches private state, and
  // every removal is a 'resolved' event carrying the reason and a sanitized entry.
  const shapeA = fc.record({
    phase: fc.constantFrom('built', 'submitted', 'submitted', 'submitted'),
    ids: fc.constantFrom('ok', 'ok', 'none', 'empty', 'nonhex', 'mixed'),
    ttl: fc.constantFrom('ok', 'ok', 'none', 'garbage'),
    owner: fc.constantFrom('ok', 'ok', 'none', 'badtime'),
    status: fc.constantFrom(null, null, 'SucceedEntirely', 'FailFallible', 'FailEntirely'),
    stored: fc.constantFrom('prev', 'prev', 'other'),
    early: fc.boolean(), // also try force BEFORE reconcile, while settleable entries are still there
  });
  let runsN = 0, forced = 0;
  await fc.assert(fc.asyncProperty(fc.array(shapeA, { minLength: 1, maxLength: 5 }), async (shapes) => {
    runsN++;
    const j = new MemoryJournalStore(); const st = new Map<string, any>(); const status = new Map<string, string>(); const evs: GuardEvent[] = [];
    const chain: any = { genesis: async () => 'g', observe: async (ids: string[]) => {
      const hex = ids.filter((i) => /^[0-9a-f]+$/i.test(i)); if (!hex.length) throw new Error('observe: no tx id is hex');
      const id = hex.find((i) => status.has(i));
      return { time: new Date(T0 + 10 * H), found: id ? { txId: id, status: status.get(id), blockHeight: 1 } : null, network: 'g' };
    } };
    const liveness: Liveness = { me: () => ({ pid: 1, host: 'h', run: 'me' }), withLock: async (_k, fn) => fn(),
      alive: (o, u) => { if (!o || !Number.isFinite(Date.parse(u))) throw new Error('cannot tell'); return false; } };
    const providers = { privateStateProvider: { get: async (k: string) => st.get(k) ?? null, set: async (k: string, x: unknown) => { st.set(k, x); } } };
    const g = createGuardCore(providers, { journal: j, chain, liveness, sdk: {} as any, holdUntold: false, onEvent: (e) => evs.push(e) });
    const prev = { v: 0 }, next = { v: 1, secret: 'CANDIDATE' };
    for (const [i, sh] of shapes.entries()) {
      const ps = `p${i}`; const tx = `ab${i}`; st.set(ps, sh.stored === 'prev' ? prev : { v: 9 });
      if (sh.status) status.set(tx, sh.status);
      const e: any = { key: keyOf('c', ps), id: `e${i}`, contractAddress: 'c', privateStateId: ps, circuitId: 'x', phase: sh.phase, network: 'g',
        owner: sh.owner === 'none' ? undefined : { pid: 1, host: 'h', run: 'dead' }, createdAt: 'x', updatedAt: sh.owner === 'badtime' ? 'garbage' : new Date(T0).toISOString(),
        prevHash: stateHash(prev), nextHash: stateHash(next), nextPrivateState: next };
      if (sh.phase === 'submitted') {
        e.txIds = { ok: [tx], none: undefined, empty: [], nonhex: [`zz${i}`], mixed: [`zz${i}`, tx] }[sh.ids];
        e.ttl = { ok: new Date(T0).toISOString(), none: undefined, garbage: 'garbage' }[sh.ttl];
      }
      for (const k of Object.keys(e)) if (e[k] === undefined) delete e[k];
      await j.put(e);
    }
    const forceOnce = async (e: JournalEntry, after: boolean) => {
      const before = JSON.stringify([...st]); const stuck = stuckReason(e);
      const landedTx = e.txIds?.some((t) => /^[0-9a-f]+$/i.test(t) && (status.get(t) === 'SucceedEntirely' || status.get(t) === 'FailFallible'));
      const n = evs.length;
      const r = await g.discard(e.key, { id: e.id, force: true, reason: 'prop' }).then((x) => ({ x }), (err) => ({ err }));
      if ('x' in r) {
        forced++;
        assert.ok(stuck, `force removed a settleable entry ${JSON.stringify(entryShape(e))}`);
        assert.ok(!landedTx, 'force removed an entry whose tx the chain shows landed');
        assert.equal(JSON.stringify([...st]), before, 'force changed private state');
        const ev = evs.slice(n).find((x) => x.kind === 'resolved') as any;
        assert.ok(ev && ev.action === 'force-discard' && /reason: prop/.test(ev.detail) && Object.isFrozen(ev.entry) && !JSON.stringify(ev).includes('CANDIDATE'));
      } else {
        assert.ok(await j.get(e.key), 'refused force changed the journal');
        assert.equal(JSON.stringify([...st]), before, 'refused force changed private state');
        if (after) assert.ok(!stuck || landedTx, `force refused a stuck entry: ${(r as any).err?.message}`);
        // the other way out: landed (stuck with a hex id, or conflict / undecidable); the drainer accepts losing a landed candidate (I32 다)
        if (after) await g.resolve(e.key, 'drop', { id: e.id, storedHash: stateHash(st.get(e.privateStateId)) }, { allowLanded: true });
      }
    };
    for (const [i, e] of (await j.list()).entries.entries()) if (shapes[i]?.early) await forceOnce(e, false);
    await g.reconcile();
    for (const e of (await j.list()).entries) await forceOnce(e, true);
    assert.deepEqual((await j.list()).entries.map((e) => e.id), [], 'an entry was left with no way out');
  }), { numRuns: runs(500), seed });
  console.log(`ok I21 force discard over ${runsN} random journals (${forced} forced): journal always emptied; force only for stuck, never landed, state untouched, evented with reason`);
}
if (!modelOnly) {
  // indexer.ts read order (I1) and network (I14), against a scripted GraphQL endpoint.
  type Reply = (q: string, v: Record<string, string>) => any;
  const reader = (replies: Reply[]) => {
    const seen: { q: string; v: Record<string, string> }[] = [];
    const f = async (_u: string, init: { body: string }) => {
      const { query, variables } = JSON.parse(init.body); seen.push({ q: query, v: variables });
      const r = replies.shift(); if (!r) throw new Error('unexpected request');
      return { ok: true, status: 200, json: async () => ({ data: r(query, variables) }) };
    };
    return { c: indexerChain('http://indexer.invalid', 1000, f as any), seen };
  };
  const r1 = (height: number, ts: number, hash = `h${height}`) => () => ({ block: { height, timestamp: ts, hash } });
  const r2 = (o: { head: number; at?: string | null; g?: string; lists?: Record<string, any[]> }) => (_q: string, v: Record<string, string>) => {
    const d: any = { head: { height: o.head }, at: o.at === undefined ? { hash: 'h10' } : o.at === null ? null : { hash: o.at }, g: { hash: o.g ?? 'gen' } };
    for (const [k, id] of Object.entries(v)) d[k.replace('i', 't')] = o.lists?.[id] ?? [];
    return d;
  };
  const S = (status: string, height = 3) => ({ block: { height }, transactionResult: { status } });
  // time from R1 (the head BEFORE the lookups), network and found from R2; SUCCESS wins over an earlier FAILURE of the same bytes
  let x = reader([r1(10, T0), r2({ head: 12, lists: { ab: [S('FAILURE', 4), S('SUCCESS', 7)] } })]);
  let a = await x.c.observe(['ab']);
  assert.equal(a.time.getTime(), T0); assert.equal(a.network, 'gen'); assert.deepEqual(a.found, { txId: 'ab', status: 'SucceedEntirely', blockHeight: 7 });
  assert.ok(!x.seen[0].q.includes('transactions') && x.seen[1].q.includes('transactions') && /at: block\(offset: \{ height: 10 \}\)/.test(x.seen[1].q) && /g: block\(offset: \{ height: 0 \}\)/.test(x.seen[1].q));
  // empty lists: found null, still the time of R1
  x = reader([r1(10, T0 / 1000), r2({ head: 10 })]); a = await x.c.observe(['ab', 'cd']);
  assert.equal(a.found, null); assert.equal(a.time.getTime(), T0);
  // R2 from an indexer that does not hold block H1 of the same chain: no answer (throws), never "empty"
  for (const bad of [r2({ head: 9 }), r2({ head: 12, at: null }), r2({ head: 12, at: 'other' })]) {
    x = reader([r1(10, T0), bad, bad, bad]); await assert.rejects(x.c.observe(['ab']), /went back|no block 10 hash|changed between/);
  }
  // non-hex ids are skipped; all non-hex is an error, not an empty answer
  x = reader([r1(10, T0), r2({ head: 10, lists: { ab: [S('SUCCESS')] } })]); a = await x.c.observe(['not-hex', 'ab']);
  assert.equal(a.found?.txId, 'ab'); assert.deepEqual(Object.values(x.seen[1].v), ['ab']);
  x = reader([]); await assert.rejects(x.c.observe(['not-hex']), /no tx id is hex/);
  // genesis() is not cached: a network change in a long-lived process is seen
  x = reader([() => ({ block: { hash: 'g1' } }), () => ({ block: { hash: 'g2' } })]);
  assert.equal(await x.c.genesis(), 'g1'); assert.equal(await x.c.genesis(), 'g2');
  console.log('ok indexer: time from R1, lookups+network from R2, head/hash checked, SUCCESS first, non-hex skipped, genesis not cached');
  // Per-call detail (fix 4): segments and contract actions are asked in the lookup and carried in found; malformed ones
  // are left out (never an error, never a different status).
  const P = { block: { height: 5 }, transactionResult: { status: 'PARTIAL_SUCCESS', segments: [{ id: 0, success: true }, { id: 1, success: false }] },
    contractActions: [{ __typename: 'ContractCall', address: '0200ab', entryPoint: 'vote' }, { __typename: 'ContractDeploy', address: '0200cd' }] };
  x = reader([r1(10, T0), r2({ head: 10, lists: { ab: [P] } })]); a = await x.c.observe(['ab']);
  assert.deepEqual(a.found, { txId: 'ab', status: 'FailFallible', blockHeight: 5, segments: [{ id: 0, success: true }, { id: 1, success: false }],
    calls: [{ kind: 'ContractCall', address: '0200ab', entryPoint: 'vote' }, { kind: 'ContractDeploy', address: '0200cd' }] });
  assert.ok(/transactionResult \{ status segments \{ id success \} \} contractActions \{ __typename address \.\.\. on ContractCall \{ entryPoint \} \}/.test(x.seen[1].q));
  x = reader([r1(10, T0), r2({ head: 10, lists: { ab: [{ block: { height: 5 }, transactionResult: { status: 'SUCCESS', segments: 'junk' }, contractActions: [{ address: 7 }] }] } })]);
  a = await x.c.observe(['ab']); assert.deepEqual(a.found, { txId: 'ab', status: 'SucceedEntirely', blockHeight: 5 });
  console.log('ok indexer per-call detail: segments / contract calls carried in found, malformed ones left out (status unchanged)');
}

// ───────────────────────── C. random scenarios ─────────────────────────
type Fate = 'land' | 'never' | 'fail' | 'partial' | 'empty' | 'failThenLand'; // failThenLand: FailEntirely, then the same bytes land SucceedEntirely (no replay protection)
type Cut = { kind: 'crash' | 'fail' | 'lose'; point: string; nth: number } | null;
const CRASH_POINTS = ['hold', 'build', 'inspect', 'put:built:before', 'put:built:after', 'put:submitting:before', 'put:submitting:after', 'submit:before', 'submit:after',
  'put:submitted:before', 'put:submitted:after', 'observe', 'psget', 'set:before', 'set:after', 'remove:before', 'remove:after', 'create:after'];
// remove:after: the entry is gone, then remove throws (a failed directory sync); release: the cross-process hold's release
// throws (I30); get: one journal read throws (I33: the read again under the lock, the read-back after a failed remove, ...).
// remove:flagged: the entry is gone and remove throws with removed: true (FileJournalStore: unlinked, the folder sync failed).
// put:submitted:wipe (F2, adversarial E2E 2026-12-21): the journal folder is gone at the 'submitted' write after the
// hand-over (a tmp reaper, rm -rf): the entry is lost and the write fails with ENOENT.
const FAIL_POINTS = ['hold', 'build', 'put:built:before', 'put:submitting:before', 'put:submitted:before', 'observe', 'psget', 'set:before', 'remove:before', 'set:noop',
  'remove:after', 'remove:flagged', 'release', 'get', 'put:submitted:wipe'];
// a 'fail' cut at one of these makes hook() return true instead of throwing (the caller does the failure itself)
const RETURN_POINTS = new Set(['set:noop', 'remove:flagged', 'put:submitted:wipe']);
// I34: at one of these points another process takes the cross-process lock over (this one was frozen past holdStaleMs):
// from then on this process must write nothing and remove nothing (set:before: inside the write, the documented ms window)
const LOSE_POINTS = ['hold', 'observe', 'psget', 'set:before', 'set:after', 'get', 'scopeNow', 'remove:after']; // remove:after: B1, lost right after the slot's earlier entry was settled away
const loseA = fc.record({ kind: fc.constant('lose' as const), point: fc.constantFrom(...LOSE_POINTS), nth: fc.integer({ min: 1, max: 2 }) });
const cutA: fc.Arbitrary<Cut> = fc.option(fc.oneof(
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('crash' as const), point: fc.constantFrom(...CRASH_POINTS), nth: fc.integer({ min: 1, max: 2 }) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('fail' as const), point: fc.constantFrom(...FAIL_POINTS), nth: fc.integer({ min: 1, max: 2 }) }) },
  { weight: 1, arbitrary: loseA },
), { nil: null, freq: 4 }); // a cut in about 1 of 4 operations
// I28: the wallet switches account DURING an operation, at one of these points (observe: while the chain is asked;
// psget: inside a private-state read; set:before: inside a write, after the guard's check, before the value lands;
// set:after: right after the value landed, before the read-back; remove:before: after every check, before the journal remove;
// scopeNow: inside the guard's own scopeNow() call, right after it read the (old) account; prove: while the call is being
// proved (FABLE-81654d1, the likeliest moment: tens of seconds); put:submitting:after: after the guard's look right before
// submitting, before the bytes go to the wallet (the documented window, I28-1b remaining gap).
type Sw = { point: string; nth: number } | null;
const SWITCH_POINTS = ['observe', 'psget', 'set:before', 'set:after', 'remove:before', 'scopeNow', 'scopeNow', 'prove', 'prove', 'put:submitting:after'];
// I28-1b: a submitter that follows the wallet sends A's call as B only if the switch came after the guard's last look
// (inside that scopeNow() call or after the 'submitting' write); a switch while building / proving must be refused.
const SUBMIT_GAP = new Set(['scopeNow', 'put:submitting:after']);
const swA: fc.Arbitrary<Sw> = fc.option(fc.record({ point: fc.constantFrom(...SWITCH_POINTS), nth: fc.integer({ min: 1, max: 4 }) }), { nil: null, freq: 6 });
const callA = fc.record({
  t: fc.constant('call' as const), ps: fc.constantFrom('a', 'b'), delta: fc.integer({ min: 1, max: 9 }),
  fate: fc.constantFrom<Fate>('land', 'land', 'land', 'land', 'land', 'never', 'fail', 'partial', 'empty', 'failThenLand'), againSec: fc.integer({ min: 1, max: 600 }),
  landSec: fc.oneof({ weight: 5, arbitrary: fc.constant(0) }, fc.constant(-1), fc.integer({ min: 0, max: 40 }), fc.integer({ min: 0, max: 900 })), lagSec: fc.oneof({ weight: 4, arbitrary: fc.constant(0) }, fc.integer({ min: 0, max: 60 }), fc.constant(60)), // -1: lands exactly at its TTL
  ttlSec: fc.integer({ min: 30, max: 600 }), noTtl: fc.integer({ min: 0, max: 9 }).map((x) => x === 0), multiId: fc.boolean(),
  node: fc.constantFrom('ok', 'ok', 'ok', 'ok', 'ok', 'ok', 'reject', 'lost', 'arrivedErr', 'retry1010', 'refused', 'relayRefused', 'disconnected', 'silent', 'silent', 'silentLost'), cut: cutA, sw: swA, // retry1010: a wallet that retried; the first send landed, the retry got 1010
  // refused (F1): the wallet refuses inside submitTx before anything reaches the node (DApp connector APIError 'Rejected');
  // relayRefused (REPORT §1, S8): the wallet relays the bytes, THEN answers 'Rejected' (an app's retry wrapper, a wallet
  // answering a closed window): it may land; disconnected: the wallet forwarded the bytes, then its connection went
  // (APIError 'Disconnected'): it may land
  // silent / silentLost (I49, ACCEPTANCE-RC3-R2 N1): the wallet relayed the bytes / nothing left, and submitTx does not answer:
  // never, or in a later step ('answer') or while another tab works ('tabs')
  arg: fc.constantFrom('yes', 'yes', 'yes', 'yes', 'yes', 'yes', 'no', '?', '#d', '#d', '#d'), circ: fc.constantFrom('x', 'x', 'x', 'x', 'y'), // I50: the request (mostly the same one again); #d: a new argument at every press, and requestId 'd' (I230)
  patch: fc.integer({ min: 0, max: 3 }).map((x) => x === 0), // I231: with a patchState that writes a new input
  again: fc.constantFrom('ok', 'ok', 'ok', 'refused', 'refused', 'relayRefused', 'thenRefused', 'silent', 'silentLost', 'err'), // (thenRefused: taken the first time they go again, refused after that: I174) what the wallet says when its bytes are sent again (I47): refused ("Wallet is locked", CE1), silent...
});
/** What a silent wallet says in the end: accepted, refused, an error without a meaning, or accepted under an id the entry does not have. */
const lateA = fc.constantFrom('ok', 'refused', 'refused', 'err', 'otherId');
// B1: where reconcileA's settle is paused while the signal aborts
const PAUSE_POINTS = ['observe', 'psget', 'set:before', 'set:after', 'get', 'remove:before', 'remove:after'];
// I54: where a call stands when a person cancels it (from its own tab, or another one). wait: what it waits for there (the SDK's
// build, the proof, a journal write, the wallet) is over only once cancel() has answered; else after that many ticks: a race
const CANCEL_POINTS = ['build', 'build', 'prove', 'prove', 'inspect', 'put:built:before', 'put:built:after', 'put:submitting:before', 'put:submitting:after', 'submit:before', 'submit:after'];
const cancelA = fc.record({ t: fc.constant('cancel' as const), call: callA.map((c) => ({ ...c, cut: null, sw: null, noTtl: false })), point: fc.constantFrom(...CANCEL_POINTS), tab: fc.boolean(), ticks: fc.option(fc.integer({ min: 0, max: 12 }), { nil: null, freq: 2 }), again: fc.boolean() });
const openA = fc.record({
  t: fc.constant('open' as const), ps: fc.constantFrom('a', 'b'), delta: fc.integer({ min: 1, max: 9 }),
  fate: fc.constantFrom<Fate>('land', 'land', 'land', 'never', 'fail', 'partial', 'empty'), landSec: fc.oneof({ weight: 4, arbitrary: fc.constant(0) }, fc.integer({ min: 0, max: 900 })),
  lagSec: fc.oneof({ weight: 4, arbitrary: fc.constant(0) }, fc.integer({ min: 0, max: 60 })), ttlSec: fc.integer({ min: 30, max: 600 }),
  node: fc.constantFrom('ok', 'ok', 'ok', 'lost', 'reject', 'arrivedErr'), cut: cutA, arg: fc.constantFrom(undefined, 'yes', 'yes', 'no'), // I50: open() with or without the arguments
  // I42 (FABLE-REVIEW-G must-fix 1, 2): after the open, the app opens again with the same id: the same call ('same': must be
  // opened: false), another tx under that id ('other': never opened: false), or a carried 'submitted' call without the
  // state it was built on ('bare': refused, nothing journaled)
  re: fc.constantFrom('none', 'none', 'none', 'none', 'same', 'other', 'bare'),
  // B8 / recommendation 4: a carried entry (phase 'submitted', its own id, prevPrivateState) of a given ledger era
  era: fc.constantFrom(undefined, undefined, undefined, 'v9', 'v10'),
});
const stepA = fc.oneof(
  { weight: 18, arbitrary: callA },
  { weight: 9, arbitrary: fc.record({ t: fc.constant('advance' as const), sec: fc.oneof(fc.integer({ min: 1, max: 120 }), fc.integer({ min: 100, max: 1200 })) }) },
  { weight: 6, arbitrary: fc.record({ t: fc.constant('nearTtl' as const), sec: fc.integer({ min: -5, max: 200 }) }) }, // chain time to the newest tx's TTL + sec: the boundary
  { weight: 4, arbitrary: fc.record({ t: fc.constant('indexer' as const), down: fc.integer({ min: 0, max: 9 }).map((x) => x < 3) }) },
  // the indexer restarts and catches up: it is behindSec behind the head and gains stepSec DURING each request, so a
  // request's tx lookups are answered from an older snapshot than its block fields (the review's must-fix 1)
  // I250 (F31): one address, several indexers of different heights, each gaining stepSec whenever it answers
  { weight: 4, arbitrary: fc.record({ t: fc.constant('replicas' as const), reps: fc.array(fc.record({ behindSec: fc.constantFrom(0, 60, 300, 900, 1800), stepSec: fc.constantFrom(0, 30, 600, 1800) }), { minLength: 2, maxLength: 3 }) }) },
  { weight: 4, arbitrary: fc.record({ t: fc.constant('catchup' as const), behindSec: fc.integer({ min: 60, max: 1800 }), stepSec: fc.integer({ min: 30, max: 1800 }) }) },
  { weight: 12, arbitrary: fc.record({ t: fc.constant('reconcile' as const), cut: cutA, sw: swA }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('reconcile2' as const) }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('race' as const), call: callA.map((c) => ({ ...c, cut: null, sw: null })) }) },
  // I32: the person decides on what a reconcile() result or CallNotStoredError showed EARLIER (other steps ran since:
  // 'shown'), or on what is current right now ('fresh')
  { weight: 6, arbitrary: fc.record({ t: fc.constant('resolve' as const), ps: fc.constantFrom('a', 'b'), action: fc.constantFrom('store', 'drop', 'set'), seen: fc.constantFrom('shown', 'shown', 'fresh'), allow: fc.boolean(), cut: fc.option(loseA, { nil: null, freq: 4 }) }) },
  // I49: a wallet that has not answered answers now (its callTx, or the pass that sent the bytes again, ended long ago);
  // during: while a reconcile() of the same guard runs
  { weight: 5, arbitrary: fc.record({ t: fc.constant('answer' as const), how: lateA, during: fc.boolean() }) },
  // I49: two tabs. While callTx waits for a silent wallet, the other tab reconciles (and presses): it is not 'busy', and no
  // second call starts; then the wallet answers, or never does
  { weight: 2, arbitrary: fc.record({ t: fc.constant('tabs' as const), call: callA.map((c) => ({ ...c, cut: null, sw: null, node: c.node === 'ok' ? 'silent' : c.node })), press: fc.boolean(), how: fc.option(lateA, { nil: null }) }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('restart' as const) }) },
  { weight: 4, arbitrary: cancelA },
  // I47 (independent review 2026-12-23): the wallet refuses a call late (its callTx had answered 'pending'), or refuses its send again by
  // reconcile(); time passes, the page may be another one by then; the person presses something: another request, that one again, or
  // one that cannot be compared (y.arg / y.circ). Expanded into the plain steps (expand)
  { weight: 4, arbitrary: fc.record({ t: fc.constant('refusedThen' as const), x: callA, late: fc.boolean(), sec: fc.constantFrom(0, 0, 5, 45, 200), restart: fc.boolean(), rec: fc.boolean(), y: callA, z: fc.option(callA, { nil: undefined, freq: 3 }) }) }, // z: I174, and then X once more
  { weight: 1, arbitrary: fc.record({ t: fc.constant('reset' as const) }) },
  // I14 / B1 (devnet 2026-12-21): the network is re-created with the SAME genesis (local devnet down + up): a new block 1
  { weight: 1, arbitrary: fc.record({ t: fc.constant('recreate' as const) }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('discard' as const), ps: fc.constantFrom('a', 'b'), seen: fc.constantFrom('shown', 'fresh', 'none') }) }, // none: discard(key) without id
  // a damaged entry (file damage, another writer; the guard never writes these): no tx ids, no TTL, broken TTL, no hex id (I21)
  { weight: 2, arbitrary: fc.record({ t: fc.constant('damage' as const), ps: fc.constantFrom('a', 'b'), how: fc.constantFrom('noIds', 'noTtl', 'badTtl', 'nonHex', 'noOrigin', 'noOrigin', 'noReq', 'noReq') }) }, // noReq: as 0.1.1-rc3 wrote it (I50) // noOrigin: as an app of before I14 wrote it
  // I152: from here on this is another device, which has the open call from a backup: its bytes came along, nobody pressed it here
  { weight: 3, arbitrary: fc.record({ t: fc.constant('carry' as const), ps: fc.constantFrom('a', 'b') }) },
  { weight: 4, arbitrary: fc.record({ t: fc.constant('carryThen' as const), x: callA, sec: fc.constantFrom(0, 0, 5, 45, 200), rec: fc.boolean(), y: callA }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('force' as const), ps: fc.constantFrom('a', 'b'), seen: fc.constantFrom('shown', 'fresh') }) }, // discard(key, { id, force: true, reason })
  { weight: 3, arbitrary: fc.record({ t: fc.constant('external' as const), ps: fc.constantFrom('a', 'b'), delta: fc.integer({ min: 1, max: 9 }) }) }, // the app (or another device) writes the private state itself
  // the app restores the private state to the one before its current value (a backup, the app's repair): with a dialog
  // open on a conflict, the stored state can go back to the call's starting state (FABLE-81654d1 stale drop)
  { weight: 2, arbitrary: fc.record({ t: fc.constant('restore' as const), ps: fc.constantFrom('a', 'b') }) },
  // I33 (나): this account's journal entry becomes unreadable (wrong password, damage) and later repaired; or every read of
  // it fails with EIO (put / remove(key, id) then fail too, nothing changed) until the disk recovers
  { weight: 2, arbitrary: fc.record({ t: fc.constant('corrupt' as const), ps: fc.constantFrom('a', 'b'), on: fc.boolean() }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('eio' as const), ps: fc.constantFrom('a', 'b'), on: fc.boolean() }) },
  // I27: the wallet switches account (A <-> B): a new guard with the other scope and that account's own private-state
  // store, over the SAME journal. Both accounts start from the same states (the rc3 bug: B saved A's candidate).
  { weight: 3, arbitrary: fc.record({ t: fc.constant('account' as const) }) },
  // ACCEPTANCE-RC3 #1: the person knows that a refused call landed: acknowledge() on what the journal holds
  { weight: 3, arbitrary: fc.record({ t: fc.constant('ack' as const), ps: fc.constantFrom('a', 'b'), bySlot: fc.boolean() }) },
  // I27: the developer tries resolve / discard on the OTHER account's entry: must be refused, nothing changes
  { weight: 2, arbitrary: fc.record({ t: fc.constant('xresolve' as const), ps: fc.constantFrom('a', 'b'), action: fc.constantFrom('store', 'drop', 'discard') }) },
  // B1: reconcile({ signal }) aborted while one entry is being settled (paused at a point): that one 'busy' (journal
  // unknown) and finished in the background with its own 'settled' event; the entries not reached 'offline', untouched
  { weight: 3, arbitrary: fc.record({ t: fc.constant('reconcileA' as const), point: fc.constantFrom(...PAUSE_POINTS), nth: fc.integer({ min: 1, max: 2 }) }) },
  // B7: open() journals a call the app submits itself (a midnight-js beforeSubmit hook), then the app sends the bytes
  { weight: 4, arbitrary: openA },
  // B8: the app upgrades (or rolls back) its ledger era; blind: the new code's indexer reads cannot see the other era's
  // txs (an answer across eras is no proof, I37)
  { weight: 2, arbitrary: fc.record({ t: fc.constant('era' as const), blind: fc.boolean() }) },
);
type Step = any;
const expand = (s: Step): Step[] => (s.t === 'carryThen' ? [
  { ...s.x, cut: null, sw: null, noTtl: false, node: s.x.node === 'refused' ? 'lost' : s.x.node }, { t: 'carry', ps: s.x.ps }, ...(s.sec ? [{ t: 'advance', sec: s.sec }] : []), ...(s.rec ? [{ t: 'reconcile', cut: null, sw: null }] : []), { ...s.y, ps: s.x.ps },
] : s.t !== 'refusedThen' ? [s] : [
  { ...s.x, cut: null, sw: null, noTtl: false, node: s.late ? (s.x.node === 'silentLost' ? 'silentLost' : 'silent') : 'lost', again: 'refused', landSec: s.late && s.x.node !== 'silentLost' ? Math.max(1, s.x.landSec) : s.x.landSec },
  s.late ? { t: 'answer', how: 'refused', during: false, newest: true } : { t: 'reconcile', cut: null, sw: null },
  ...(s.sec ? [{ t: 'advance', sec: s.sec }] : []), ...(s.restart ? [{ t: 'restart' }] : []), ...(s.rec ? [{ t: 'reconcile', cut: null, sw: null }] : []),
  { ...s.y, ps: s.x.ps }, ...(s.z ? [{ ...s.z, ps: s.x.ps, arg: s.x.arg, circ: s.x.circ }] : []),
]);
/** ACCEPTANCE-RC3 #2: the settling window of a refused call in the scenarios that use it (virtual time). */
const WINDOW = 30_000;
const MARGIN = 120_000;
const REASON_OUTCOME: Record<string, string> = { 'fail-entirely-until-ttl': 'pending', 'not-on-chain': 'pending', 'refused-until-ttl': 'pending', 'node-refused': 'pending', 'refused-landed': 'stored', 'landed-untold': 'stored', resent: 'pending', 'hand-over-refused': 'pending', 'carried-unsent': 'pending', 'no-wallet-answer': 'pending', 'double-landing': 'conflict', 'fail-entirely': 'dropped', 'no-effect': 'dropped', expired: 'dropped', 'never-sent': 'dropped',
  'fail-fallible': 'undecidable', 'cross-era': 'undecidable', 'no-tx-ids-or-ttl': 'undecidable', 'not-looked-at': 'offline', invariant: 'offline' };

const stats = new Map<string, number>(); // shows the scenarios are not vacuous
const big = (_k: string, x: unknown) => (typeof x === 'bigint' ? String(x) : x);
/** I50, restated independently of src/core/request.ts: a request by its circuit and arguments ('?': not known), and whether two are the same one. */
let nonces = 0;
const reqOf = (s: { arg?: string; circ?: string }): { circuitId: string; args: unknown[]; requestId?: string } => ({ circuitId: s.circ ?? 'x', args: s.arg === '?' ? [new Map([['a', 1]])] : s.arg?.startsWith('#') ? [++nonces, 1n] : [s.arg ?? 'yes', 1n], ...(s.arg?.startsWith('#') ? { requestId: s.arg.slice(1) } : {}) });
const reqName = (o: { circuitId: string; args?: unknown[]; requestId?: string }) => o.requestId !== undefined ? `${o.circuitId}(#${o.requestId})` : `${o.circuitId}(${!o.args || o.args.some((a) => a instanceof Map) ? '?' : o.args.map(String).join()})`;
const sameReq = (a: string, b: string) => (a.split('(')[0] !== b.split('(')[0] ? false : a.includes('?') || b.includes('?') ? undefined : a === b);
/** I55: what the circuit of call `tag` returned (every fourth one something the journal cannot carry), and what circuitResult() may say of it. */
const RET = 'RET-private-';
const returnOf = (tag: string): unknown => { const k = Number(tag.slice(1)) % 4; return k === 0 ? new (class { [x: string]: unknown; constructor() { this[RET + tag] = 1n; } })() : k === 1 ? undefined : k === 2 ? [{ [RET + tag]: BigInt(tag.slice(1)) }, new Uint8Array([Number(tag.slice(1)) % 256])] : `${RET}${tag}`; };
const saysOf = (tx: { tag: string; noRes?: boolean }) => (tx.noRes ? 'not-recorded' : Number(tx.tag.slice(1)) % 4 === 0 ? 'not-encodable' : encode({ value: returnOf(tx.tag) }));
const count = (k: string) => stats.set(k, (stats.get(k) ?? 0) + 1);
type St = 'SucceedEntirely' | 'FailFallible' | 'FailEntirely';
interface Tx { ids: string[]; tag: string; ps: string; acct: string; scope?: string; ttl: number; fate: Fate; landSec: number; againSec: number; lagSec: number; node: string; arrived: boolean; lands: { at: number; status: St }[]; network: string; inst: number; era: string; entryId?: string; sends?: number; carried?: boolean; markedRefused?: boolean; again?: string; req?: string; lastNo?: boolean; everNo?: boolean; /** I174: a hand-over of it ended for its caller without the wallet refusing it. */ took?: boolean; hands?: number; noRun?: string; noRes?: boolean }
/** I150: an 'empty' call does all it does in one fallible part, so recorded as FailFallible nothing of it is on chain. */
const whole = (tx: { fate: Fate }) => tx.fate === 'empty';
const partOf = (tx: { fate: Fate }, l: { status: St }) => l.status === 'SucceedEntirely' || (l.status === 'FailFallible' && !whole(tx));
const GQL: Record<St, string> = { SucceedEntirely: 'SUCCESS', FailFallible: 'PARTIAL_SUCCESS', FailEntirely: 'FAILURE' };
const BASE = T0 - 24 * H; // block height h has time BASE + h s (1 s blocks) on the first chain instance (W.base after a 'recreate')

/**
 * scoped: the guards pass scope (account A / B) over one journal. pinned (scoped only): every guard's private-state store is
 * bound to its account (levelPrivateStateProvider({ accountId }), no scopeNow); otherwise one store object follows the
 * wallet's current account and the guards pass scopeNow (I28).
 * hold: every guard runs with holdUntold (I50), as the start path: a call that landed is told (its own callTx returned it, the press of
 * the same request that was held for it, acknowledge()) before its entry goes, and no request goes out while the same one landed untold.
 */
async function scenario(window: boolean, steps: Step[], scoped = false, pinned = false, intents = false, hold = false) {
  type Press = { run: string; ps: string; scope?: string; req?: string }; // req undefined: not one that can be compared (a carried call)
  const initStates = () => new Map<string, any>([['a', v(0, 'init-a')], ['b', v(0, 'init-b')]]);
  const W = {
    now: T0, genesis: 'g0', down: false, n: 0, behind: 0, catchStep: 0, reps: null as null | { behind: number; step: number }[], step: 0, // reps (I250): indexers of different heights behind one address, each catching up (behind: the farthest). step: the scenario step running (I35/S8: what a lookup showed in it)
    inst: 0, base: BASE, // I14 / B1: the chain instance (a 'recreate' keeps the genesis, makes a new block 1) and its block 0 time
    // I27: one private-state store per account (as levelPrivateStateProvider({ accountId })); `state` is the current account's.
    acct: 'A', stores: new Map<string, Map<string, any>>([['A', initStates()], ['B', initStates()]]),
    get state(): Map<string, any> { return this.stores.get(this.acct)!; },
    delta: new Map<string, number>([['init-a', 0], ['init-b', 0]]),
    parent: new Map<string, string | null>([['init-a', null], ['init-b', null]]),
    /** I541: the transaction of a journal entry, by its id. */ entryTx: new Map<string, Tx>(), byId: new Map<string, Tx>(), byTag: new Map<string, Tx>(), txs: [] as Tx[],
    human: new Set<string>(),       // tags the developer handled with resolve/discard
    humanSet: new Set<string>(),    // states written by resolve({ set })
    external: new Set<string>(),    // states written outside call-guard
    patched: new Map<string, string>(), // I231: states made by a patchState (a write of the app too, and in external), and the account whose store has it
    knownLeft: new Set<string>(), // reservations left by a failed journal.remove (known gap I20)
    failGet: new Set<string>(),     // journal keys whose get() throws EIO (legacy-read failure, Fable F4 must-fix 1; 'eio' step)
    corrupted: new Map<string, string>(), // journal key -> the entry's bytes before it was made unreadable ('corrupt' step)
    inResolve: false, cut: null as Cut, cutCount: 0, hung: null as null | (() => void),
    sw: null as Sw, swCount: 0, swAt: null as string | null, unchecked: false, // I28 switches during an operation
    lost: new Set<string>(), // I34: journal keys whose cross-process lock was taken over during the running operation
    submitCalled: false, nodeRejected: false, // I35: the running call reached the node's submitTx / the node refused it (1010)
    tookBack: undefined as string | undefined, // I170: the refused call this press took up again
    walletRefused: false, refusedEntry: undefined as string | undefined, // I35 (F1): the wallet refused it before anything reached the node (and its entry id)
    intents: 0, // P-intent: intents the simulated user saw done
    shown: new Map<string, Seen>(), // I32: per journal key, what the last reconcile() result / CallNotStoredError showed a person
    era: 'v9', blind: false, // B8: the ledger era the app's code reads now; blind: its indexer reads cannot see the other era's txs
    lastLost: new Set<string>(), // I34: W.lost of the last op() (op clears W.lost when it ends)
    bs: new Set<string>(), // B3: entry ids a 'beforeSubmit' event was sent for
    bsCall: new Set<string>(), // I45: (entry id, tx ids) a 'beforeSubmit' event was sent for: once per call
    openEra: undefined as string | undefined, // the era an open() in progress was given (a carried entry), else the guard's
    cancelled: new Set<string>(), handedIds: new Set<string>(), // I54: entry ids cancel() said it stopped / whose bytes reached the wallet
    told: new Set<string>(), // ACCEPTANCE-RC3 #1: entry ids of refused calls that landed and the app was told about (or acknowledged)
    waiting: [] as { tx: Tx; run: string; entryId?: string; again: boolean; last: () => boolean; answer: (how: string) => void }[], onSilent: null as null | (() => void), handed: 0, asleep: 0, // I49: submitTx promises not answered yet; hand-overs so far
    beside: false, // two operations at once in this step: a result of one may be from before the other's send again
    window: 0, presses: [] as Press[], lastHand: new Map<string, { known: boolean; more: boolean }>(), // I47: callTx / open() running now and what they ask for; per entry, whether the guard knew that the wallet had refused the hand-over before its last send again
    newRefused: new Set<string>(), toldRefused: new Set<string>(), // I35 (CE1): entries marked refused in this step; refusals this step's callers were told
    seq: 0, keptSaid: new Map<string, number>(), goneAt: new Map<string, number>(), // I31: the order of "journal kept" (its 'settled' event) and of the entry going
    pause: null as null | { point: string; nth: number; n: number; hit: boolean; ac: AbortController; gate: Promise<void> }, // B1 reconcileA
    violations: [] as string[], log: [] as string[],
  };
  const bad = (m: string) => { W.violations.push(m); };
  const sc = (acct = W.acct) => (scoped ? acct : undefined); // the guard's scope (unscoped scenarios: none, and no account switches)
  const inner = new MemoryJournalStore();
  const rawGet = (key: string) => inner.get(key).catch(() => null);
  const eioOn = (key: string) => W.failGet.has(key) && inner.m.has(key); // EIO on reading an entry that is there
  const corruptNow = (key: string) => W.corrupted.has(key) && inner.m.get(key) === `corrupt:${W.corrupted.get(key)}`;
  const corruptEntries = () => [...W.corrupted.keys()].filter(corruptNow).map((k) => decode<JournalEntry>(W.corrupted.get(k)!));
  const presentIds = async () => new Set([...(await inner.list()).entries, ...corruptEntries()].map((e) => e.id)); // an unreadable entry is still there
  // I14 / B1: block heights and hashes of the current chain instance (block 0 = the genesis, the same on every instance)
  const hAt = (t: number) => Math.max(0, Math.floor((t - W.base) / 1000));
  const bhash = (h: number) => (h === 0 ? W.genesis : `${W.genesis}:${W.inst}:${h}`);
  const b1At = (h: number) => (h >= 1 ? { hash: bhash(1), timestamp: W.base + 1000 } : null);
  const wiped = new Map<string, string>(); // F2: entry ids that went with the journal folder -> their ledger era
  const entInst = new Map<string, number>(); // entry id -> the chain instance it was created on (the model's own record)
  /** I14: the entry was written on another network or another instance of this one (restated from the model's world). */
  let racedAway = new Set<string>(); // 'race': entries the concurrent reconcile() removed AFTER the call said 'kept' (W.keptSaid before W.goneAt)
  // I14 residual ①: entry id -> the re-created instance on which nothing tells it from this one's (no origin: see 'recreate'). Only its
  // going WHILE THE APP IS ON THAT INSTANCE is not held against I14 / I1; the instance after it is another one again
  const untold = new Map<string, number>(); const untoldHere = (id: string) => untold.get(id) === W.inst;
  const cannotTell = (e: JournalEntry) => !e.origin && validTtl(e.ttl) && Date.parse(e.ttl) + MARGIN >= W.base + 1000;
  const foreignE = (e: { id?: string; network?: string }) => (!!e.network && e.network !== W.genesis) || (entInst.get(e.id ?? '') ?? W.inst) !== W.inst;
  // What an indexer that has indexed up to time `at` lists for this tx (each landing shows lagSec after its block).
  const listed = (tx: Tx, at: number) => tx.network !== W.genesis || tx.inst !== W.inst || !tx.arrived ? [] : tx.lands.filter((l) => l.at <= tx.ttl && l.at + tx.lagSec * 1000 <= at);
  const seen = (tx: Tx, ...st: St[]) => listed(tx, W.now).some((l) => st.includes(l.status)); // what a caught-up indexer shows now
  const visible = (tx: Tx) => seen(tx, 'SucceedEntirely');
  const pastSeen = (e: JournalEntry) => (e.passedRefused ?? []).some((id) => { const t = W.entryTx.get(id); return !!t && visible(t); });
  const landed = (tx: Tx) => tx.arrived && tx.lands.some((l) => l.status === 'SucceedEntirely' && l.at <= tx.ttl && l.at <= W.now); // on its own network

  async function hook(point: string) {
    const p = W.pause; // B1: reconcile({ signal }) is aborted while this settle is at `point`; it goes on once released
    if (p && !p.hit && p.point === point && ++p.n === p.nth) { p.hit = true; p.ac.abort(); await p.gate; }
    const w = W.sw;
    if (scoped && w && w.point === point && ++W.swCount === w.nth && !W.swAt) {
      W.acct = W.acct === 'A' ? 'B' : 'A'; W.swAt = point; count(`switch:${point}`);
      // I28 remaining gap ①: a switch after the guard's last look at the account and before the write (inside the write, or
      // inside the scopeNow() call right before it). Any later scopeNow() call clears it: the guard looked again.
      if ((point === 'set:before' || point === 'scopeNow') && !pinned) W.unchecked = true;
    }
    const c = W.cut;
    if (!c || c.point !== point || ++W.cutCount !== c.nth) return false;
    if (c.kind === 'lose') { for (const [k, h] of holds) if (liveRuns.has(h.run)) { holds.set(k, { run: 'taken-over' }); W.lost.add(k); } count(`lose:${point}`); return false; }
    if (c.kind === 'fail') { if (RETURN_POINTS.has(point)) return true; throw new Error(`injected failure at ${point}`); }
    W.log.push(`crash at ${point}`); count('crash'); dead.add(P.run); W.hung?.(); return new Promise<never>(() => {});
  }
  const RANK: Record<string, number> = { reserved: 0, built: 1, submitting: 2, submitted: 3 };
  const journal: JournalStore & { put(e: JournalEntry, run?: string): Promise<void> } = {
    async create(e) {
      if (W.lost.has(e.key)) bad(`I34 journal create (${e.phase}) after the cross-process lock was lost`);
      if ((e.phase === 'submitting' || e.phase === 'submitted') && !e.landed && (!e.txIds?.length || !e.ttl)) bad('I4 created submitting without tx ids / TTL'); // (a marker damaged since is moved as it is)
      // (an earlier call's entry that went with the folder is written again as it was: its own era, also while open() of another era settles it)
      if (e.slot === undefined && eraOf(e) !== (wiped.get(e.id) ?? W.openEra ?? W.era)) bad(`B8/I46 entry written with era ${e.era} by a guard reading era ${W.era}${W.openEra ? ` (open() was given era ${W.openEra})` : ''}`);
      // I35 (S8): an entry moved aside is the slot's refused entry under another key, unchanged (its own era, ids, TTL)
      if (e.slot !== undefined) { const was = await rawGet(e.slot); if (!was || was.id !== e.id || !(was.refused || (hold && was.landed)) || eraOf(was) !== eraOf(e) || JSON.stringify(was.txIds) !== JSON.stringify(e.txIds) || was.ttl !== e.ttl || was.nextHash !== e.nextHash) bad(`I35 moved aside an entry that is not the slot's refused one (or, I50, a marker) (${was?.id ?? 'none'})`); }
      const r = await inner.create(e); if (r && !entInst.has(e.id)) entInst.set(e.id, W.inst); await hook('create:after'); return r;
    },
    async put(e, ...by: [run?: string]) {
      if (eioOn(e.key)) throw new Error('EIO: injected read failure (put could not read the current entry; nothing written)');
      if (e.phase === 'submitted' && await hook('put:submitted:wipe')) { // F2: the folder is gone (the call's entry with it)
        inner.m.delete(e.key); wiped.set(e.id, eraOf(e)); count('wipe: journal folder gone at the submitted write');
        for (const i of e.txIds ?? []) { const tx = W.byId.get(i); if (tx) W.human.add(tx.tag); } // its candidate is lost with the folder: outside I1
        throw Object.assign(new Error('ENOENT: no such file or directory (journal folder gone, injected)'), { code: 'ENOENT' });
      }
      await hook(`put:${e.phase}:before`);
      const cur = await rawGet(e.key);
      if (cur && cur.id !== e.id) bad(`I9 put over another call's entry (${cur.id} by ${e.id})`);
      if (cur && cur.id === e.id && (RANK[e.phase] < RANK[cur.phase] || (cur.txIds ?? []).some((t) => !e.txIds?.includes(t)) || (cur.ttl && cur.ttl !== e.ttl))) bad(`I12/I13 journal rewrite went back: ${cur.phase}->${e.phase}`);
      if (cur && cur.id === e.id && eraOf(cur) !== eraOf(e)) bad(`I13 the era of entry ${e.id} changed: ${eraOf(cur)} -> ${eraOf(e)}`);
      // I596: one that was damaged since is written back as damaged as it was by strike() (I582), which only shortens its passedRefused: refusing that would keep the refused call in the journal for good
      const struck = !!cur && cur.id === e.id && cur.phase === e.phase && cur.ttl === e.ttl && JSON.stringify(cur.txIds) === JSON.stringify(e.txIds) && (e.passedRefused?.length ?? 0) < (cur.passedRefused?.length ?? 0);
      if ((e.phase === 'submitting' || e.phase === 'submitted') && (!e.txIds?.length || !e.ttl)) { if (struck) count('I596 a damaged entry, struck'); else bad('I4 submitting without tx ids / TTL'); }
      if (e.landed && !(cur as any)?.landed) {
        const tx = W.byId.get(e.txIds?.[0] ?? ''); count(e.refused ? 'RC3#1 marked: a refused call landed, not told yet' : 'I50 marked: a call landed, not told yet');
        if (!e.refused && (e.refused !== '' || e.tx !== undefined || e.nextPrivateState !== undefined)) bad(`I50 the marker of ${e.id} reads as a refused or open call, or still holds its bytes / private state`);
        if (!(e.refused || hold) || e.passedBy || !tx || !landed(tx) || !ancestry(W.stores.get(tx.acct)!.get(tx.ps).tag).includes(tx.tag) && !W.human.has(tx.tag)) bad(`RC3#1 entry ${e.id} marked landed, but ${!(e.refused || hold) ? 'the wallet did not refuse it' : e.passedBy ? 'a later call went past it' : 'its call did not land or its state is not saved'}`);
      }
      if ((cur as any)?.landed && e.landed !== (cur as any).landed) bad(`RC3#1 the mark of entry ${e.id} was taken back`);
      const its = W.byId.get(e.txIds?.[0] ?? '');
      if (e.refused && !(cur as any)?.refused) {
        W.newRefused.add(e.id);
        // I47 (independent review 2026-12-23): or it is passed over: the wallet refused its last hand-over late (nobody was told "refused"),
        // and a clearly different request is pressed now. Then its time is that refusal's
        // I110: a press of anything on this private state goes past one the NODE refused after its caller had been answered
        if (e.refusedBy === 'node' && (its as any)?.nodeNo && e.refused === e.noResend && W.presses.some((q) => q.run === by[0] && q.ps === e.privateStateId && q.scope === e.scope)) { W.toldRefused.add(e.id); (its as any).passedOver = true; count('I110 refused by the node late: passed over'); }
        else if (its?.lastNo && e.refused === e.noResend && W.presses.some((q) => q.run === by[0] && q.ps === e.privateStateId && q.scope === e.scope && q.req !== undefined && sameReq(q.req, its.req!) === false)) {
          W.toldRefused.add(e.id); (its as any).passedOver = true; count(`I47 refused late, another request pressed: passed over${e.resent ? ' (a send again was refused)' : ''}`);
          if ((cur as any)?.noResend && e.refused !== (cur as any).noResend) bad(`I47 ${its.tag} passed over with ${e.refused} as the time of its last refusal, journaled as ${(cur as any).noResend}`);
        }
      }
      // I152: the bytes a call came here with are taken up (they go next) only by a press of that very request, and only where a landing is told before a new send
      if (cur?.carriedTx && e.tx) {
        if (!hold || e.tx !== cur.carriedTx || !W.presses.some((q) => q.run === by[0] && q.ps === e.privateStateId && q.scope === e.scope && q.req !== undefined && sameReq(q.req, its?.req!) === true)) bad(`I152 the carried call ${its?.tag} (${its?.req}) is sent from here without a press of that request`);
        count('I152 a carried call goes on by a press of the same request');
      }
      // I170: a refusal the caller was told of goes only with a counted send of the same bytes, on a press of that very request, while the
      // settling window would hold a new transaction up; never one the node refused, a later call passed, or out of its slot
      const taken = !!(cur as any)?.refused && e.refused === undefined;
      if (taken) {
        const asked = W.presses.some((q) => q.run === by[0] && q.ps === e.privateStateId && q.scope === e.scope && q.req !== undefined && sameReq(q.req, its?.req!) === true);
        // I174: or one the wallet had taken before it refused it, at any time: a new transaction would never do for it
        const took = !!cur!.noResend; if (took && !its?.took) count('I174 journaled as taken although the wallet had refused every hand-over (the page that was told died first): the careful side');
        if (took && its) { if ((its as any).passedOver) count('I174 back into its slot: the wallet had taken it, and the same request is pressed again'); (its as any).passedOver = false; }
        if (!hold || (!window && !took) || !asked || cur!.refusedBy || cur!.passedBy || cur!.slot || cur!.tx !== e.tx || (e.resent ?? 0) !== (cur!.resent ?? 0) + 1) bad(`I170 the refusal of ${its?.tag} (${its?.req}) was taken back ${!asked ? 'without a press of that request' : 'although it may not be'}`);
        if (its && landed(its) && listed(its, W.now).length && W.behind === 0 && !W.down) count('I170 taken back while the first copy lands');
      }
      if ((e.resent ?? 0) > ((cur as any)?.resent ?? 0)) W.lastHand.set(e.id, { known: taken || !!(cur as any)?.noResend || (!!its?.lastNo && its.noRun === by[0]), more: e.resent! > 3 && !its?.lastNo });
      if (cur && cur.id === e.id && e.req !== cur.req) bad(`I50 the request fingerprint of entry ${e.id} changed`);
      // The refusal is journaled with the time the guard heard it: never earlier than the wallet said it (the settling window would end too soon), and that very
      // moment, unless another operation moved the clock between the two (seed -2071165698 on 2fd4685: a call and a reconcile() at once; later only waits longer)
      if (e.noResend && !(cur as any)?.noResend && !e.refused && its?.lastNo && e.refusedBy !== 'node') {
        const late = Date.parse(e.noResend) - (its as any).refusedAt;
        if (late < 0 || (late > 12_000 /* I505: in the chain's time, reckoned from a head: never too early */ && !W.beside)) bad(`I47 the refusal of ${its.tag} at ${new Date((its as any).refusedAt).toISOString()} journaled as of ${e.noResend}`);
        if (late > 0) count('I47 a refusal heard after another operation moved the clock');
      }
      if (e.noResend && !(cur as any)?.noResend) count(`I47 the last hand-over was refused${e.resent ? ' (a send again)' : ' (the call itself, late)'}`);
      if (e.refused) for (const i of e.txIds ?? []) { const tx = W.byId.get(i); if (tx) tx.markedRefused = true; }
      for (const i of e.txIds ?? []) { const tx = W.byId.get(i); if (tx) W.entryTx.set(e.id, tx); }
      await inner.put(e);
      if (taken) { W.tookBack = e.id; for (const i of e.txIds ?? []) { const tx = W.byId.get(i); if (tx) tx.markedRefused = false; } count(`I170 a refused call is taken up again by a press of the same request${e.resent! > 1 ? ' (not the first time)' : ''}`); }
      await hook(`put:${e.phase}:after`);
    },
    get: async (k) => { if (W.failGet.has(k)) throw new Error('EIO: injected read failure'); await hook('get'); return inner.get(k); },
    // what the store reports: an entry whose reads fail (EIO) is listed as unreadable, as the real stores do
    async list() { const l = await inner.list(); return { entries: l.entries.filter((e) => !eioOn(e.key)), unreadable: [...l.unreadable, ...l.entries.filter((e) => eioOn(e.key)).map((e) => ({ key: e.key, error: 'EIO: injected read failure' }))] }; },
    async remove(key, id) {
      if (id !== undefined && eioOn(key)) throw new Error('EIO: injected read failure (remove could not read the current entry; nothing removed)');
      // I34: nothing is removed once the lock is lost (a never-sent call's own reservation excepted: callTx frees its slot)
      if (W.lost.has(key)) { const cur = await rawGet(key); if (cur && !(RANK[cur.phase] < 2 && liveRuns.has(cur.owner?.run))) bad(`I34 journal remove of a ${cur.phase} entry after the cross-process lock was lost`); }
      await hook('remove:before');
      if (id === undefined && (await rawGet(key))) bad('I9 remove without id while an entry exists');
      const going = id !== undefined ? await rawGet(key) : null;
      await inner.remove(key, id); if (going?.id === id && id !== undefined) { W.goneAt.set(id, ++W.seq); if (untoldHere(id)) for (const i of going?.txIds ?? []) { const tx = W.byId.get(i); if (tx && !W.human.has(tx.tag)) { W.human.add(tx.tag); count('I14 residual: an entry without origin went on the re-created instance it cannot be told from'); } } }
      await hook('remove:after');
      if (await hook('remove:flagged')) { count('remove:flagged'); throw Object.assign(new Error('EIO: folder sync after the unlink (injected)'), { code: 'EIO', removed: true }); }
    },
  };
  // Each process has its own journal object over the one journal (as FileJournalStore per process), with a cross-process
  // hold per key (I18): a live holder blocks it, a dead one's hold is taken over. A failing release (I30) frees the
  // hold and then throws (the fixed FileJournalStore: a token that failed to release does not block its own process).
  const holds = new Map<string, { run: string }>();
  const journalOf = (run: string): JournalStore => ({
    ...journal, put: (e) => journal.put(e, run),
    async hold(key) {
      const h = holds.get(key);
      if (h && h.run !== run && liveRuns.has(h.run)) return null;
      const rec = { run }; holds.set(key, rec); W.lost.delete(key); // a new hold: not lost (I34 is about the token that was taken over)
      const release: any = async () => { if (holds.get(key) === rec) holds.delete(key); await hook('release'); };
      release.lost = () => holds.get(key) !== rec;
      return release;
    },
  });
  // A private-state store: bound to one account (as levelPrivateStateProvider({ accountId })), or (bound null) one object
  // that follows the wallet's current account W.acct (the shape I28 is about).
  const psFor = (bound: string | null, run: string) => {
    const acct = () => bound ?? W.acct;
    const store = () => W.stores.get(acct())!;
    return {
      acct,
      get: async (k: string) => { await hook('psget'); return store().get(k) ?? null; },
      set: async (k: string, x: any) => {
        // (the writer still holding one of this private state's keys itself is a fresh hold: the lost one was another key's,
        // e.g. the other account's entry for the same name, foreign to this guard)
        const cands = [keyOf('c', k), keyOf('c', k, 'A'), keyOf('c', k, 'B')];
        if (cands.some((j) => W.lost.has(j)) && !cands.some((j) => holds.get(j)?.run === run)) bad('I34 private state written after the cross-process lock was lost');
        await hook('set:before');
        if (await hook('set:noop')) return;
        const a = acct(), st = store();
        // I28 remaining gap ①: the account switched between the guard's check and the write (a store that follows the
        // wallet). The value lands in the other account's store; the guard must then throw InvariantError('I28') and keep
        // the entry (checked: unexpected(), and I1 "landed but neither stored nor journaled" for the call's own account).
        const gap = W.unchecked; W.unchecked = false;
        // The other account's stored state is overwritten: its earlier history (txs whose entries are gone) is lost with it.
        // That is the documented gap's damage, not a guard decision: the model stops holding I1 for that history.
        if (gap) { count('I28 gap: written into the other account'); for (const t of ancestry(st.get(k)?.tag ?? '')) W.human.add(t); }
        else if (!W.inResolve) {
          const cur = st.get(k);
          if (x.from !== cur.tag) bad(`I2 save of ${x.tag} over ${cur.tag}, it was built on ${x.from}`);
          const tx = W.byTag.get(x.tag);
          if (tx && tx.acct !== a) bad(`I27 save of account ${tx.acct}'s candidate ${x.tag} into account ${a}'s store`);
          if (W.patched.has(x.tag)) { W.patched.set(x.tag, a); count('I231 stored what patchState made'); const own = (await Promise.all(cands.map(rawGet))).some((e) => e?.owner?.run === run && e.phase === 'reserved'); if (!own) bad('I231 a patch stored while the slot is not its own call\'s reservation: built on by an earlier call'); }
          else if (!tx || !visible(tx)) bad(`I8 save of ${x.tag} whose tx is not SucceedEntirely on chain`);
        }
        st.set(k, x); await hook('set:after');
      },
    };
  };
  // The wallet / node connection that sends the bytes: bound to one account, or (bound null) following the wallet's current
  // account like a store that follows it (FABLE-81654d1: the submitter follows while the store may be pinned).
  const nodeFor = (bound: string | null, run = 'app') => ({
    async submitTx(f: any) {
      const tx: Tx = f.tx; W.handed++; tx.hands = (tx.hands ?? 0) + 1; const hand = tx.hands;
      const rejected = () => Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected' });
      const refusedNow = () => { tx.lastNo = tx.everNo = true; tx.noRun = run; (tx as any).refusedAt = W.now; }; // the wallet refuses the last hand-over, and this page is told
      // I49: the promise a silent wallet leaves behind; answered by a later step, or never
      const silent = (entryId: string | undefined) => new Promise((ok, no) => {
        W.waiting.push({ tx, run, entryId, again: !!f.resent, last: () => hand === tx.hands, answer: (how) => {
          if (how !== 'refused' || !entryId || !calling.has(entryId)) tx.took = true; // (refused only after its callTx had answered 'pending')
          if (how === 'refused') { if (!f.resent) (tx as any).saidNo = true; if (hand === tx.hands) refusedNow(); no(rejected()); } else if (how === 'err') no(new Error('Remote API shut down'));
          else if (how === 'otherId') { const id = `ef${++W.n}`; W.byId.set(id, tx); ok(id); } else ok(tx.ids[0]);
        } }); W.onSilent?.();
      });
      // I47 (T3-RESULT, S8): the journaled bytes sent again by reconcile() / B1: the same tx (same ids), never a refused
      // one; the ledger applies one id once (a copy that arrived before changes nothing), and nothing lands after its TTL
      if (f.resent) {
        count('I47 sent again'); if (!tx.lastNo && tx.hands! > 1) tx.took = true; // (I174: also one that was never answered)
        const e = [...(await inner.list()).entries].find((x) => x.txIds?.some((i) => tx.ids.includes(i)));
        if (e?.refusedBy === 'node') bad(`I110 ${tx.tag} sent again although the node had refused these bytes`);
        if (!e || e.refused || e.landed || e.noResend) bad(`I47 ${tx.tag} sent again although ${!e ? 'no entry journals it' : e.landed ? 'it is a marker' : 'its entry says the wallet refused it (the refusal of the last hand-over goes with the count, before the next one)'}`);
        // a refusal of a hand-over is not final (a locked wallet says the same): a press sends the same bytes on at once, also after
        // RESEND_MAX; by itself the guard does so only after a refused send again, and at most RESEND_MAX times
        // (independent review 2026-12-23) once the wallet refused a hand-over, its bytes go again only by a press of that very request:
        // never by itself, never by a press of something else, nor of something that cannot be compared with it
        const last = e && W.lastHand.get(e.id); const asked = W.presses.some((q) => q.run === run && q.ps === tx.ps && q.scope === tx.scope && q.req !== undefined && sameReq(q.req, tx.req!) === true);
        if (last?.known && !asked) bad(`I47 ${tx.tag} (${tx.req}), whose last hand-over the wallet refused, was sent again ${W.presses.some((q) => q.run === run) ? `by a press of ${W.presses.filter((q) => q.run === run).map((q) => q.req)}` : 'without a press'}`);
        if ((tx as any).passedOver) bad(`I47 ${tx.tag} sent again after another request had gone past it`);
        if (last?.more) bad(`I47 ${tx.tag} sent again ${e!.resent} times, the last hand-over not refused`);
        if (tx.lastNo) count(last?.known ? 'I47 sent on after the wallet had refused it (a press of the same request)' : 'I47 sent again: refused before, but the page that was told died first');
        tx.lastNo = false;
        if (e && calling.has(e.id)) bad(`I49 ${tx.tag} sent again while its own callTx still runs`);
        if ((tx as any).saidNo) count('I47 sent again: the wallet refused it, but the refusal was not journaled (lock lost / write failed)');
        if (e && e.phase !== 'submitting' && e.phase !== 'submitted') bad(`I47 ${tx.tag} sent again from a ${e.phase} entry`);
        if (f.ttl !== tx.ttl) bad(`I47 ${tx.tag} sent again with another TTL`);
        // I35 (S8): never sent again over a refused call of its private state that shows landed (asideStops), as asked in
        // this step (a lagging indexer that hid it is I35's residual)
        if (e && !W.down) for (const x of (await inner.list()).entries) {
          if (x.slot !== e.key || !x.refused) continue;
          const xt: any = W.byId.get(x.txIds?.[0] ?? ''); if (!xt) continue;
          const shows = xt.askedStep === W.step ? xt.askedShown : W.behind === 0 && listed(xt, W.now).some((l) => partOf(xt, l));
          if (shows) bad(`I35/I47 ${tx.tag} sent again although the refused call ${xt.tag} beside it shows landed`);
        }
        const mine = !!e && W.tookBack === e.id; // I170: for this press
        const saysNo = () => { refusedNow(); if (mine) { W.walletRefused = true; W.refusedEntry = e!.id; } };
        const again = tx.again === 'thenRefused' ? ((e?.resent ?? 0) <= 1 ? 'ok' : 'refused') : tx.again ?? 'ok';
        if (again === 'refused') { saysNo(); if ((e?.resent ?? 0) >= 2) tx.again = 'ok'; count('I47 sent again: the wallet refuses (locked, CE1)'); throw rejected(); } // (unlocked after the second refusal)
        if (again === 'silentLost') { count('I49 sent again: nothing left, and no answer'); return silent(e?.id); }
        const said = () => { if (again === 'relayRefused') { saysNo(); if (mine && (e?.resent ?? 0) >= 2) tx.again = 'ok'; count('I47 sent again: relayed, then "refused"'); throw rejected(); } tx.took = true; if (again === 'err') throw new Error('Remote API shut down'); if (again === 'silent') { count('I49 sent again: relayed, no answer'); return silent(e?.id); } return tx.ids[0]; };
        if (tx.arrived) { count('I47 sent again: already there (replay protection)'); return said(); }
        // the same bytes meet the same refusal: the node's 1010 is final for these bytes, and a wallet
        // that refused them asks again (here: refuses again)
        if (tx.node === 'reject') { (tx as any).nodeNo = true; count('I110 sent again: the node refuses it'); throw new Error('1010: Invalid Transaction: Custom error'); }
        if (tx.node === 'refused' && tx.again !== 'thenRefused') { saysNo(); if (mine && (e?.resent ?? 0) >= 2) tx.node = 'ok'; count('I47 sent again: the wallet refuses it again'); throw Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected' }); }
        if (W.now > tx.ttl) { (tx as any).nodeNo = true; count('I47 sent again after its TTL (the node refuses it)'); throw new Error('1010: Invalid Transaction: Stale'); }
        tx.arrived = true; tx.entryId = e?.id; (tx as any).viaResend = true; count('I47 sent again: arrived'); // (not this call's own hand-over)
        const at = W.now + Math.max(0, tx.landSec) * 1000;
        tx.lands = ({ land: [{ at, status: 'SucceedEntirely' }], never: [], fail: [{ at, status: 'FailEntirely' }], partial: [{ at, status: 'FailFallible' }], empty: [{ at, status: 'FailFallible' }],
          failThenLand: [{ at, status: 'FailEntirely' }, { at: at + tx.againSec * 1000, status: 'SucceedEntirely' }] } as Record<Fate, Tx['lands']>)[tx.fate];
        return said();
      }
      W.submitCalled = true; if (run !== 'app') { const mine = await rawGet(keyOf('c', tx.ps, tx.scope)); if (mine) calling.add(mine.id); }
      // I28-1b: the account that sends the call is the one it was made for (its guard's scope), unless the switch came
      // after the guard's last look right before submitting (the documented window between that look and the wallet)
      const by = bound ?? W.acct; const owner = tx.scope ?? tx.acct;
      if (by !== owner) { if (W.swAt && SUBMIT_GAP.has(W.swAt)) count('I28-1b gap: sent by the other account (switch after the look)'); else bad(`I28-1b ${tx.tag}, made for account ${owner}, was submitted by account ${by} (switch at ${W.swAt ?? 'none'})`); }
      { const mine = await rawGet(keyOf('c', tx.ps, tx.scope)); if (mine) { W.handedIds.add(mine.id); if (W.cancelled.has(mine.id)) bad(`I54 ${tx.tag} was handed over although cancel() had stopped it`); } }
      await hook('submit:before');
      // I45: one hand-over per call (the guard refuses an SDK's second submitTx; the app submits an opened call once)
      tx.sends = (tx.sends ?? 0) + 1; if (tx.sends > 1) bad(`I45 ${tx.tag} handed to the node ${tx.sends} times`);
      const e = await rawGet(keyOf('c', tx.ps, tx.scope));
      // (a carried entry was opened 'submitted': its bytes went out before, from another device; no submitting phase here)
      if (!e || (e.phase !== 'submitting' && !(tx.carried && e.phase === 'submitted')) || !tx.ids.every((i) => e.txIds?.includes(i)) || !f.ttl || e.ttl !== new Date(f.ttl).toISOString()) bad(`I3/I4/I10 bytes left without a durable submitting entry with ids+TTL (entry ${e?.phase})`);
      if (e && !W.bs.has(e.id) && !tx.carried) bad(`B3 bytes of ${tx.tag} left without a 'beforeSubmit' event for its entry`);
      // I35 (S8): a refused call of this private state that the indexer shows landed stops the next call before its bytes
      // go (checkAside, takeSlot, recheckAside). Asked in this step: what the indexer answered then (a lagging indexer that
      // hid it is the residual of I35: it lands for the guard after the last look). Not asked: a caught-up indexer shows it.
      if (!tx.carried) for (const x of (await inner.list()).entries) if (x.landed && x.refused && x.privateStateId === tx.ps && x.scope === tx.scope) bad(`RC3#1 ${tx.tag} went out while a refused call that landed (${x.id}) was not told yet`);
      // I50, over the model's own record of what landed (not the journal's): no request goes out while the same one landed on
      // this private state and nobody was told. Refused calls are S8's and RC3#1's (their caller was told "refused")
      if (hold && !tx.carried && tx.req !== undefined) for (const t of W.txs) if (t !== tx && t.req !== undefined && sameReq(t.req, tx.req) !== false && t.ps === tx.ps && t.acct === tx.acct && t.scope === tx.scope && t.entryId !== undefined && !t.markedRefused && landed(t) && !W.told.has(t.tag) && !W.human.has(t.tag)) bad(`I50 ${tx.tag} went out (request ${tx.req}) although the same request ${t.tag} landed and nobody was told`);
      // I174, over the model's own record of the wallet: no new transaction for a request whose earlier one the wallet took at some
      // hand-over, whatever it said later, and which can still land here
      if (!tx.carried && tx.req !== undefined) for (const t of W.txs) if (t !== tx && t.took && t.arrived && t.req !== undefined && sameReq(t.req, tx.req) !== false && t.ps === tx.ps && t.acct === tx.acct && t.scope === tx.scope && t.network === W.genesis && t.inst === W.inst && !W.human.has(t.tag) && t.lands.some((l) => l.status === 'SucceedEntirely' && l.at <= t.ttl && l.at > W.now)) bad(`I174 ${tx.tag} went out (request ${tx.req}) although the wallet had taken the same request ${t.tag} (${t.req}) and it lands later`);
      // (a carried call, opened 'submitted', is no new send: its bytes went out before, from another device)
      if (!W.down && !tx.carried) for (const x of (await inner.list()).entries) {
        const xt: any = x.refused && x.privateStateId === tx.ps && x.scope === tx.scope ? W.byId.get(x.txIds?.[0] ?? '') : undefined;
        if (!xt || xt === tx) continue;
        const shows = xt.askedStep === W.step ? xt.askedShown : W.behind === 0 && listed(xt, W.now).some((l) => partOf(xt, l));
        if (shows) bad(`I35/S8 ${tx.tag} went out although the refused call ${xt.tag} on this private state shows landed`);
        // ACCEPTANCE-RC3 #2: never within the settling window of the refusal, and so a refused call an indexer that keeps up
        // shows within it is never followed by a second landing (one it hides is the residual counted below)
        else if (window && xt.refusedAt !== undefined) {
          if (W.now - xt.refusedAt < WINDOW) bad(`RC3#2 ${tx.tag} went out ${(W.now - xt.refusedAt) / 1000} s after the wallet refused ${xt.tag} (settling window ${WINDOW / 1000} s)`);
          const at = xt.arrived ? xt.lands.find((l: any) => l.status === 'SucceedEntirely' && l.at <= xt.ttl)?.at + xt.lagSec * 1000 : NaN;
          if (at <= xt.refusedAt + WINDOW && xt.network === W.genesis && xt.inst === W.inst && !(xt.askedStep === W.step && !xt.askedShown)) bad(`RC3#2 one action lands twice: ${xt.tag} was visible ${(at - xt.refusedAt) / 1000} s after its refusal, and ${tx.tag} went`);
          count(Number.isFinite(at) ? `RC3#2 residual: a refused call lands after its window (or hidden by a lagging indexer)` : 'RC3#2 the next call went after the window, the refused one not on chain');
        }
        else if (xt.askedStep === W.step && listed(xt, W.now).some((l) => l.status === 'SucceedEntirely')) count('I35/S8 residual: a refused call landed, hidden by a lagging indexer at the last look');
        // I35 (S8): a refused call still open beside the slot when these bytes go is durably marked as passed by this call,
        // and this call journals it (both written before the send): either landing is then a person's ('double-landing')
        // (one that can no longer land, settled dropped but whose remove failed, needs no mark: 30000 runs, seed -1141068286)
        const gone = validTtl(x.ttl) && W.now > Date.parse(x.ttl) + MARGIN && !landed(xt)
          || whole(xt) && !!x.fallibleIn?.length && listed(xt, W.now).some((l) => l.status === 'FailFallible'); // I150: recorded as failed whole, the same case (30000 runs, seed -1442385693)
        if (gone && x.slot !== undefined && x.passedBy !== e?.id) count('I35/S8 a call went out beside a refused call that can no longer land (not marked)');
        if (x.slot !== undefined && e && !gone) {
          if (x.passedBy !== e.id) bad(`I35/S8 ${tx.tag} went out beside the refused call ${xt.tag}, which is not marked passed by it (passedBy ${x.passedBy})`);
          if (x.refusedBy === 'node' && !x.resent) count('I110 went past one the node refused'); else if (!e.passedRefused?.includes(x.id)) bad(`I35/S8 ${tx.tag} went out beside the refused call ${xt.tag} without journaling it (passedRefused)`);
          count('I35/S8 a call went out beside a refused call (both marked)');
        }
      }
      if (tx.node === 'reject') { W.nodeRejected = true; (tx as any).nodeNo = true; throw new Error('1010: Invalid Transaction: Custom error'); }
      if (tx.node === 'refused') { W.walletRefused = true; W.refusedEntry = e?.id; (tx as any).saidNo = true; refusedNow(); throw Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected' }); }
      if (tx.node !== 'relayRefused' && tx.node !== 'silent' && tx.node !== 'silentLost') tx.took = true;
      if (tx.node === 'lost') throw new Error('socket hang up ECONNRESET');
      if (tx.node === 'silentLost') { count('I49 no answer, nothing left the wallet'); return silent(e?.id); }
      tx.arrived = true; tx.entryId = e?.id;
      const at = tx.landSec < 0 ? tx.ttl : W.now + tx.landSec * 1000;
      tx.lands = ({ land: [{ at, status: 'SucceedEntirely' }], never: [], fail: [{ at, status: 'FailEntirely' }], partial: [{ at, status: 'FailFallible' }], empty: [{ at, status: 'FailFallible' }],
        failThenLand: [{ at, status: 'FailEntirely' }, { at: at + tx.againSec * 1000, status: 'SucceedEntirely' }] } as Record<Fate, Tx['lands']>)[tx.fate];
      await hook('submit:after');
      if (tx.node === 'silent') { count('I49 no answer, the bytes are on their way'); return silent(e?.id); }
      if (tx.node === 'arrivedErr') throw new Error('ECONNRESET after send');
      if (tx.node === 'disconnected') throw Object.assign(new Error('The connection to the wallet was lost'), { type: 'DAppConnectorAPIError', code: 'Disconnected', reason: 'Disconnected' });
      if (tx.node === 'relayRefused') { W.walletRefused = true; W.refusedEntry = e?.id; (tx as any).saidNo = true; refusedNow(); throw Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected' }); }
      // 244: the node's answer for a copy of what is in a block, also when that made it stale (devnet, test/devnet/node-refused.ts)
      if (tx.node === 'retry1010') { W.nodeRejected = true; throw new Error('1010: Invalid Transaction: Custom error: 244'); }
      return tx.ids[0];
    },
  });
  const sdk = {
    async createUnprovenCallTx(p: any, o: any) {
      await hook('build');
      const s = o.step; const store = p.privateStateProvider; const cur = await store.get(o.privateStateId);
      if ('requestId' in o || 'patchState' in o) bad('I230 what is given to call-guard reached the SDK');
      if (s.wants && W.patched.get(s.wants) === store.acct()) { if (cur.tag !== s.wants) bad(`I231 built on ${cur.tag}, not on what its patchState made (${s.wants})`); count('I231 built on what patchState made'); }
      const tag = `c${++W.n}`; const ids = s.multiId ? [`ab${W.n}`, `cd${W.n}`] : [`ab${W.n}`]; // hex, as real tx identifiers
      const tx: Tx = { ids, tag, ps: o.privateStateId, acct: store.acct(), scope: p.scope, ttl: W.now + s.ttlSec * 1000, fate: s.fate, landSec: s.landSec, againSec: s.againSec, lagSec: s.lagSec, node: s.node, again: s.again, arrived: false, lands: [], network: W.genesis, inst: W.inst, era: W.era, req: reqName(reqOf(s)) };
      W.txs.push(tx); W.byTag.set(tag, tx); for (const i of ids) W.byId.set(i, tx);
      W.delta.set(tag, s.delta); W.parent.set(tag, cur.tag);
      await hook('prove'); // proving: tens of seconds, the likeliest moment for an account switch (I28-1b)
      return { private: { result: returnOf(tag), nextPrivateState: v(cur.total + s.delta, tag, cur.tag), unprovenTx: { tx, ttl: s.noTtl ? undefined : tx.ttl } } };
    },
    async submitTxAsync(p: any, o: any) { await hook('inspect'); return p.midnightProvider.submitTx(o.unprovenTx); },
    inspect(f: any) { return { txIds: f.tx.ids, ttl: f.ttl, zswap: [], dust: [], ...(whole(f.tx) ? { fallibleIn: [3] } : {}) }; },
    // I47: the bytes as handed over (the call's tag and TTL) and the same tx made again from them (marked: sent again)
    txBytes(f: any) { return new TextEncoder().encode(`${f.tx.tag}|${f.ttl}`); },
    fromBytes(b: Uint8Array) { const [tag, ttl] = new TextDecoder().decode(b).split('|'); const tx = W.byTag.get(tag); if (!tx) throw new Error(`no such tx ${tag}`); return { tx, ttl: Number(ttl), resent: true }; },
    era: 'v9', // B8: the ledger era this SDK reads (the 'era' step switches it, as an app upgrade does)
  };
  // A fake indexer GraphQL endpoint behind the REAL indexerChain (src/chain/indexer.ts), so its read order is what is tested.
  // While catching up (W.behind > 0) the indexer gains catchStep DURING each request: block fields are answered from the
  // new head, tx lookups from the snapshot before (the worst order GraphQL allows between sibling fields).
  const blk = (t: number) => { const h = hAt(t); return { height: h, timestamp: W.base + h * 1000, hash: bhash(h) }; };
  let dice = 7; for (const c of JSON.stringify(steps)) dice = (dice * 31 + c.charCodeAt(0)) % 2147483646 + 1; const roll = (n: number) => (dice = (dice * 48271) % 2147483647) % n;
  const fakeFetch = async (_u: string, init: { body: string }) => {
    const { query, variables } = JSON.parse(init.body) as { query: string; variables: Record<string, string> };
    if (W.down) throw new Error('indexer request timed out');
    const data: any = {};
    if (query.includes('block(offset: { height: 0 }) { hash }') && !query.includes('transactions') && !query.includes('head:')) { // genesis() / identity()
      data.block = { hash: W.genesis }; if (query.includes('b1:')) data.b1 = b1At(hAt(W.now - W.behind)); if (query.includes('top:')) data.top = { height: hAt(W.now - W.behind) };
    }
    else {
      await hook('observe');
      // I250: with several indexers any of them answers, and each field of the request is from before or after what it gained while it answered
      const rep = W.reps?.[roll(W.reps.length)], from = rep ? rep.behind : W.behind, to = Math.max(0, from - (rep ? rep.step : W.catchStep));
      if (rep) { rep.behind = to; W.behind = Math.max(...W.reps!.map((r) => r.behind)); } else W.behind = to;
      const before = W.now - from, after = W.now - to, some = (one: number) => (rep ? [before, after][roll(2)] : one), head = blk(some(after));
      if (/\bn0: block/.test(query)) { // the walk: a block is there with all its transactions, or it is not there yet
        if (query.includes('b1:')) data.b1 = b1At(hAt(some(after)));
        for (const [, alias, x] of query.matchAll(/(n\d+): block\(offset: \{ height: (\d+) \}\)/g)) {
          const h = Number(x), at = some(before), its = W.txs.filter((t) => listed(t, Infinity).some((l) => hAt(l.at) === h));
          data[alias] = h > hAt(at) || its.some((t) => listed(t, Infinity).some((l) => hAt(l.at) === h && !listed(t, at).includes(l))) ? null
            : { timestamp: W.base + h * 1000, transactions: its.filter((t) => !(W.blind && t.era !== W.era)).flatMap((t) => listed(t, at).filter((l) => hAt(l.at) === h).map((l) => ({ identifiers: t.ids, transactionResult: { status: GQL[l.status] } }))) };
        }
        count('I250 blocks looked at');
      }
      else if (!query.includes('transactions')) data.block = head; // R1
      else { // R2
        data.head = head; data.block = head; // (block: lets the pre-0.1.0 single-request reader run against this fake, for mutation checks)
        const h1 = Number(/at: block\(offset: \{ height: (\d+) \}\)/.exec(query)?.[1]);
        data.at = h1 <= hAt(some(after)) ? { hash: bhash(h1) } : null;
        data.g = { hash: W.genesis };
        if (query.includes('b1:')) data.b1 = b1At(hAt(some(after)));
        for (const [, alias, v] of query.matchAll(/(t\d+): transactions\(offset: \{ identifier: \$(i\d+) \}\)/g)) {
          const tx = W.byId.get(variables[v]), at = some(before);
          const blind = !!tx && W.blind && tx.era !== W.era; // B8: this era's code cannot see the other era's txs
          data[alias] = tx && !blind ? listed(tx, at).map((l) => ({ block: { height: hAt(l.at) }, transactionResult: { status: GQL[l.status], ...(l.status === 'FailFallible' ? { segments: [{ id: 0, success: true }, { id: 3, success: false }] } : {}) } })) : [];
          // I35/S8: what the indexer last answered about this tx, and in which step (time does not move within a step)
          if (tx) { (tx as any).askedStep = W.step; (tx as any).askedShown = !blind && listed(tx, at).some((l) => partOf(tx, l)); }
          if (blind && tx.lands.length) count('era:blind lookup');
          if (rep && tx && !blind && !listed(tx, at).length && listed(tx, after).length) count('I250 an empty answer beside a newer head');
        }
      }
    }
    return { ok: true, status: 200, json: async () => ({ data }) };
  };
  const events: GuardEvent[] = [];
  // I25: what leaves the guard (events, errors, reconcile results) carries no candidate state and no live journal object.
  const leak = (x: any, where: string) => {
    const ent = x?.entry;
    if (ent && 'id' in ent && ('nextPrivateState' in ent || !Object.isFrozen(ent) || (ent.txIds && !Object.isFrozen(ent.txIds)))) bad(`I25 ${where}: entry is not a frozen copy without nextPrivateState`);
    const dump = JSON.stringify({ message: x?.message, ...x }, (_k, v) => typeof v === 'bigint' ? String(v) : v);
    if (/"from":|nextPrivateState/.test(dump)) bad(`I25 ${where}: candidate private state left the guard`);
    if (dump.includes(RET)) bad(`I55 ${where}: the circuit's return value left the guard with it`);
  };
  const liveRuns = new Set<string>(); let procN = 0;
  // A dead process does nothing more: whatever it still had running (I49: callTx no longer hangs with the wallet's promise)
  // gets no answer from anything it calls
  const dead = new Set<string>(); const never = new Promise<never>(() => {});
  const whileAlive = <T extends object>(run: string, o: T): T => { const w: any = { ...o }; for (const [k, f] of Object.entries(o)) if (typeof f === 'function') w[k] = async (...a: unknown[]) => { if (dead.has(run)) return never; try { const r = await f.apply(o, a); return dead.has(run) ? never : r; } catch (err) { if (dead.has(run)) return never; throw err; } }; return w; };
  const guards: { circuitResult: (x: any) => any }[] = []; // I55: a result record is read by the guard that made it
  const calling = new Set<string>(); // I49: entries whose own callTx has handed them over and has not ended
  /**
   * A process with one guard. Default: the scenario's guard for the current account (scope sc(), a store that follows
   * W.acct). legacy: a guard WITHOUT scope over account A's store, the setup before scope was passed (I29's way out for
   * entries written without a scope; in these scenarios only account A ever runs without scope).
   */
  function proc(o: { legacy?: boolean; waitMs?: number; origin?: number } = {}) {
    const scope = o.legacy ? undefined : sc();
    const bound = o.legacy ? 'A' : pinned ? W.acct : null;
    const run = `run${++procN}`;
    const providers = { privateStateProvider: Object.assign(whileAlive(run, psFor(bound, run)), { acct: psFor(bound, run).acct }), midnightProvider: whileAlive(run, nodeFor(bound, run)), scope };
    // I28: a following store needs it. A switch can happen inside the call, right after it read the account ('scopeNow').
    const scopeNow = scope !== undefined && bound === null ? async () => { W.unchecked = false; const a = W.acct; await hook('scopeNow'); return a; } : undefined;
    liveRuns.add(run); const held = new Set<string>();
    const pid = procN; // its own (recommendation 7: the guard tells this run's own leftovers by pid, host and run)
    const myEra = W.era; // I46: the era this process's guard reads for its whole life (sdk.era as it was created)
    const liveness: Liveness = {
      me: () => ({ pid, host: 'sim', run }),
      alive: (o) => liveRuns.has(o.run),
      withLock: async (key, fn) => { if (held.has(key)) return BUSY; held.add(key); try { return await fn(); } finally { held.delete(key); } },
    };
    const onEvent = async (ev: GuardEvent) => {
      events.push(ev); leak(ev, `'${ev.kind}' event`);
      if (ev.kind === 'settled' && ev.journal === 'kept' && 'id' in ev.entry) W.keptSaid.set((ev.entry as { id: string }).id, ++W.seq); if (ev.kind === 'settled') count(ev.outcome); if (ev.kind === 'resolved') count(`resolve:${ev.action}`);
      // B3 / I22: 'beforeSubmit' only once the journal durably holds this call as 'submitting' with its ids and TTL
      if (ev.kind === 'beforeSubmit') {
        const call = `${ev.entry.id}|${(ev.entry.txIds ?? []).join(',')}`; if (W.bsCall.has(call)) bad(`I45 a second 'beforeSubmit' for the same call (entry ${ev.entry.id})`); W.bsCall.add(call);
        W.bs.add(ev.entry.id); let cur: JournalEntry | null = null; try { const raw = inner.m.get(ev.entry.key); cur = raw ? decode<JournalEntry>(raw) : null; } catch { cur = null; }
        if (!cur || cur.id !== ev.entry.id || cur.phase !== 'submitting' || !cur.txIds?.length || !cur.ttl) bad(`I22/B3 'beforeSubmit' without a durable submitting entry (${cur?.phase ?? 'none'})`);
      }
      // I37: a submitted entry of another era is never dropped (its drop proofs were read by this era's code)
      const en = ev.kind === 'settled' ? (ev.entry as Partial<JournalEntry>) : null;
      // (compared with this process's era, I46: a settle of an earlier process that went on in the background after the
      // app upgraded reads the era that process was created with)
      if (en && ev.kind === 'settled' && ev.outcome === 'dropped' && (en.phase === 'submitting' || en.phase === 'submitted') && eraOf(en) !== myEra) bad(`I37 entry of era ${eraOf(en)} dropped by a guard reading era ${myEra}: ${ev.detail.slice(0, 80)}`);
      if (en && ev.kind === 'settled' && ev.reason === 'cross-era' && eraOf(en) === myEra) bad(`I37 'cross-era' for an entry of the guard's own era ${myEra}`);
      if (ev.kind === 'warning' && ev.code === 'invariant') bad(`runtime (background, I40) ${ev.detail}`);
    };
    const chain = whileAlive(run, indexerChain('http://indexer.invalid/api/v4/graphql', 60_000, fakeFetch as any));
    // RC3 #2: virtual time. Every process has its own monotonic origin (as performance.now()), so an entry refused by an
    // earlier process is judged by the clocks in the entry and on the chain; a pause runs over (a throttled background tab)
    // (the module's memory of refusals is one here, so a second LIVE guard ('tabs') shares its page's clock: a page's own refusals)
    const origin = o.origin ?? pid * 1e13; const clock = { mono: () => W.now - origin, wall: () => W.now, sleep: async (ms: number) => { if (dead.has(run)) return never;  W.now += Math.max(ms, 1_700); count('RC3#2 held'); W.asleep++; await hook('hold'); await new Promise((r) => setImmediate(r)); W.asleep--; } };
    const pressed = async (o: any, f: () => Promise<any>) => { const q = { run, ps: o.privateStateId, scope, req: o.phase === 'submitted' ? undefined : reqName(o) }; W.presses.push(q); try { return await f(); } finally { if (!dead.has(run)) W.presses.splice(W.presses.indexOf(q), 1); } };
    // I231: a new input at every press; it is a write of the app (W.external), made by the guard: never while an earlier call built on the state is open
    const patched = (o: any) => { const tag = `p${++W.n}`; return { ...o, step: { ...o.step, wants: tag }, patchState: async (st: any) => {
      if (st.tag === tag) return st; W.delta.set(tag, 0); W.parent.set(tag, st.tag); W.external.add(tag); W.patched.set(tag, ''); count('I231 patchState ran');
      return v(st.total, tag, st.tag);
    } }; };
    const listed55 = <G extends ReturnType<typeof createGuardCore>>(g: G): G => { guards.push(g); return g; };
    const press = <G extends ReturnType<typeof createGuardCore>>(g: G): G => ({ ...g, callTx: (o: any) => pressed(o, () => g.callTx(o.step?.patch ? patched(o) : o)), open: (o: any) => pressed(o, () => g.open(o)) });
    return { run, origin, guard: press(listed55(createGuardCore(providers, { journal: whileAlive(run, journalOf(run)), chain, sdk, liveness, waitMs: o.waitMs ?? 2, pollMs: 1, ttlMarginMs: MARGIN, onEvent, scope, scopeNow, refusedSettleMs: window ? WINDOW : 0, clock, holdUntold: hold }))) };
  }
  let P = proc();
  const kill = () => { liveRuns.delete(P.run); dead.add(P.run); calling.clear(); W.presses = W.presses.filter((q) => liveRuns.has(q.run)); W.asleep = 0; W.waiting = W.waiting.filter((x) => liveRuns.has(x.run)); P = proc(); }; // (what a wallet tells a dead page reaches nobody)

  /** Run one guard operation; a crash point makes it hang forever, which kills its process. */
  async function op<T>(f: () => Promise<T>, cut: Cut = null, sw: Sw = null): Promise<{ v?: T; e?: any; crashed?: true }> {
    W.cut = cut; W.cutCount = 0; W.sw = sw; W.swCount = 0; W.swAt = null; W.unchecked = false; W.lost.clear(); W.submitCalled = false; W.nodeRejected = false; W.walletRefused = false; W.refusedEntry = undefined; W.tookBack = undefined;
    let hung!: () => void; const crashed = new Promise<{ crashed: true }>((r) => { hung = () => r({ crashed: true }); }); W.hung = hung;
    // I49: every operation ends, whatever the wallet does (nothing in this model takes seconds)
    let t: ReturnType<typeof setTimeout>; const hangs = new Promise<{ crashed: true }>((r) => { t = setTimeout(() => { bad('I49 a guard operation did not end within 5 s'); r({ crashed: true }); }, 5_000); });
    const r = await Promise.race([f().then((x) => ({ v: x }), (e) => ({ e })), crashed, hangs]); clearTimeout(t!); calling.clear();
    W.lastLost = new Set(W.lost);
    W.cut = null; W.hung = null; W.sw = null; W.lost.clear();
    if ('crashed' in r || W.swAt) kill(); // after an account switch the app makes providers and a guard for the new account
    return r;
  }

  /** What an operation left running (a late answer being journaled once the lock is free, I49) has finished. */
  const quiet = async () => { for (let i = 0; i < 3 || (W.asleep > 0 && i < 60); i++) await new Promise((r) => setImmediate(r)); };
  const ancestry = (tag: string) => { const out: string[] = []; for (let t: string | null | undefined = tag; t; t = W.parent.get(t)) out.push(t); return out; };
  const snapshot = async () => ({ j: JSON.stringify((await inner.list()).entries.map((e) => [e.id, e.phase, e.txIds])), s: JSON.stringify([...W.stores].map(([a, m]) => [a, [...m].map(([k, x]) => [k, x.tag])])) });

  async function checkAll(where: string) {
    const { entries } = await inner.list();
    for (const e of entries) {
      const slot = keyOf(e.contractAddress, e.privateStateId, e.scope);
      // I35 (S8): a call the wallet refused may sit beside its slot (moved aside by a later call): sideKey(slot, id), refused
      if (e.key !== slot && !(e.slot === slot && e.key === sideKey(slot, e.id) && (!!e.refused || !!e.landed))) bad(`I6 entry under the wrong key`);
      if (e.landed && !e.refused && !hold) bad('I50 a marker of a call nobody refused, without holdUntold');
      if (e.slot !== undefined && e.key === slot) bad('I35 an entry moved aside is back in its slot');
    }
    for (const e of entries) { const tx = W.byId.get(e.txIds?.[0] ?? ''); if (tx && e.scope !== tx.scope) bad(`I27 entry scope ${e.scope} is not the scope of its call's guard (${tx.scope}, account ${tx.acct})`); }
    for (const [acct, store] of W.stores) for (const [ps, s] of store) {
      const k = `${acct}/${ps}`;
      const anc = ancestry(s.tag);
      // I8 (state level): the stored state is built only from txs that landed SucceedEntirely (or the developer's own choices).
      for (const t of anc) { const tx = W.byTag.get(t); if (tx && !landed(tx) && !W.human.has(t)) bad(`I8 ${k} holds ${t}, whose tx did not land (${tx.fate}, arrived ${tx.arrived})`); }
      const sum = anc.reduce((a, t) => a + (W.delta.get(t) ?? NaN), 0);
      if (sum !== s.total) bad(`I8 ${k} total ${s.total} is not the sum of its history ${sum}`);
    }
    // I1 (no loss): every tx that landed SucceedEntirely is in the stored history, still journaled, or handled by the developer.
    for (const tx of W.txs) {
      if (!landed(tx) || W.human.has(tx.tag)) continue;
      const inHistory = ancestry(W.stores.get(tx.acct)!.get(tx.ps).tag).includes(tx.tag);
      const journaled = [...entries, ...corruptEntries()].some((e) => e.txIds?.some((i) => tx.ids.includes(i))); // an unreadable entry is still there
      if (!inHistory && !journaled) bad(`I1 ${tx.tag} landed SucceedEntirely but is neither stored nor journaled (${where})`);
      // ACCEPTANCE-RC3 #1: a call journaled as refused that landed is told (RefusedCallLandedError, callTx's own value) or
      // acknowledged before its entry goes; stored in silence is not enough
      if (tx.markedRefused && !journaled && !W.told.has(tx.tag)) bad(`RC3#1 ${tx.tag}, which the wallet said it refused, landed and was stored, and its entry is gone without anyone being told (${where})`);
      // I50: with holdUntold so is every other call
      else if (hold && !journaled && !W.told.has(tx.tag)) bad(`I50 ${tx.tag} landed and was stored, and its entry is gone without anyone being told (${where})`);
    }
  }

  function checkResults(rs: any[]) {
    for (const r of rs) leak(r, 'result');
    // I55: a stored call gives its own return value (or says why it cannot), whoever settled it; nothing else gives one
    for (const r of rs) {
      const all = guards.map((g) => g.circuitResult(r)); const got = all.find((x) => x.known || x.why !== 'not-recorded') ?? all[0]; const t = W.byId.get(r.entry?.txIds?.[0] ?? '');
      const says = got.known ? encode({ value: got.value }) : got.why;
      if (r.outcome !== 'stored' ? says !== 'not-stored' : !!t && says !== saysOf(t)) bad(`I55 ${r.outcome} result of ${t?.tag} gives ${says}, not ${r.outcome === 'stored' ? saysOf(t!) : 'not-stored'}`);
      if (r.outcome === 'stored') count(`I55 return value: ${got.known ? 'given' : got.why}`);
    }
    // every entry, damaged ones included (an unparseable TTL is undecidable since T10 round 2, no NaN)
    for (const r of rs) if ((r.retryAfterMs !== undefined) !== (r.outcome === 'pending') || (r.outcome === 'pending' && !(r.retryAfterMs >= 0))) bad(`I17 ${r.outcome} with retryAfterMs ${r.retryAfterMs}`);
    // B3: settlesAfter is the chain time TTL + margin of a sent entry (absent before submit and without a valid TTL)
    for (const r of rs) if (r.entry) {
      const want = (r.entry.phase === 'submitting' || r.entry.phase === 'submitted') && validTtl(r.entry.ttl) ? new Date(Date.parse(r.entry.ttl) + MARGIN).toISOString() : undefined;
      if (r.settlesAfter !== want) bad(`B3 ${r.outcome} result with settlesAfter ${r.settlesAfter} for a ${r.entry.phase} entry with TTL ${r.entry.ttl}`);
      if (r.chainTime !== undefined && !Number.isFinite(Date.parse(r.chainTime))) bad(`B3 chainTime ${r.chainTime}`);
    }
    // reason (SettleReason): only with its outcome; every pending / dropped says why; 'fail-entirely-until-ttl' only when the
    // chain did record the tx as FailEntirely; 'cross-era' only across eras (the results here are the current guard's)
    for (const r of rs) {
      if (r.reason !== undefined && REASON_OUTCOME[r.reason] !== r.outcome) bad(`reason ${r.reason} on a ${r.outcome} result`);
      if ((r.outcome === 'pending' || r.outcome === 'dropped') && r.reason === undefined) bad(`${r.outcome} result without a reason: ${r.detail.slice(0, 60)}`);
      const tx = W.byId.get(r.entry?.txIds?.[0] ?? '');
      if (r.reason === 'no-effect' && !(tx && whole(tx) && tx.lands.some((l) => l.status === 'FailFallible' && l.at <= W.now))) bad(`I150 no-effect, but the chain never recorded ${tx?.tag} as failed whole`);
      if (r.reason === 'no-effect') count('I150 let go of a call that was recorded without any effect');
      if (r.reason === 'fail-entirely-until-ttl' && !(tx && seen(tx, 'FailEntirely'))) bad(`reason fail-entirely-until-ttl but the chain has no FailEntirely for ${tx?.tag}`);
      if ((r.outcome === 'stored' && !!r.entry?.refused) !== (r.reason === 'refused-landed')) bad(`RC3#1 ${r.outcome} result of a ${r.entry?.refused ? 'refused' : 'not refused'} call with reason ${r.reason}`);
      if (r.reason === 'landed-untold' && !hold) bad("I50 reason 'landed-untold' without holdUntold");
      if (r.reason === 'hand-over-refused' && !(tx?.lastNo || (W.beside && tx?.everNo))) bad(`I47 reason hand-over-refused, but the wallet did not refuse the last hand-over of ${tx?.tag}`);
      if (hold && r.outcome === 'stored' && !r.entry?.refused && r.journal !== 'removed' && r.entry && !['landed-untold'].includes(r.reason)) count(`I50 stored, entry still there, reason ${r.reason ?? 'none'}`);
      if (r.reason === 'cross-era' && r.entry && eraOf(r.entry) === W.era) bad(`reason cross-era for an entry of the guard's own era ${W.era}`);
      // I35 (S8): a refused call a later call went past is never stored by itself; neither it nor a call that went past one
      // is "already saved" (the stored state may be the other's equal candidate): 'double-landing' for a person
      if (r.entry?.passedBy && r.outcome === 'stored') bad(`I35/S8 the refused call ${tx?.tag} that a later call went past was settled stored (${r.detail.slice(0, 60)})`);
      // I541: only where the chain shows the refused one too, to an indexer that hid nothing at the time; and never said where no refused one ever landed
      if (r.entry?.passedRefused?.length && r.outcome === 'stored' && /already saved/.test(r.detail)) count('I541 went past a refused call, already saved: settled');
      if (r.reason === 'double-landing' && !r.entry?.passedBy && !(r.entry?.passedRefused ?? []).some((id: string) => { const t = W.entryTx.get(id); return !!t && landed(t); })) bad(`I541 double-landing said of ${tx?.tag}, and no refused call it went past ever landed`);
      if (r.reason === 'double-landing') { count('I35/S8 double-landing kept for a person'); if (!(r.entry?.passedBy || r.entry?.passedRefused?.length)) bad("reason 'double-landing' for an entry without passedBy / passedRefused"); }
    }
  }
  // The only runtime invariant a well-behaved world may trip: a store whose set() silently does nothing (I5).
  // ... and I28 when the wallet switched account while a following store was being written (the guard cannot tell
  // which store got the value, so it keeps the entry and throws).
  const unexpected = (e: any, cut: Cut) => e instanceof InvariantError && !(e.id === 'I5' && cut?.point === 'set:noop')
    && !(e.id === 'I28' && !pinned && ['set:before', 'set:after', 'scopeNow', 'psget'].includes(W.swAt ?? ''));
  // I32: what a person passes to resolve() / discard(): what an earlier result showed for this key ('shown'; if nothing was
  // shown yet, what is current), or what is current right now ('fresh': the entry's id and the stored state's hash).
  const seenFor = async (key: string, ps: string, how: string): Promise<Seen> => {
    const shown = how === 'shown' ? W.shown.get(key) : undefined;
    if (shown) return shown;
    if (how === 'shown') count('shown:nothing yet');
    return { id: (await rawGet(key))?.id ?? 'none', storedHash: stateHash(W.state.get(ps)) };
  };
  // I32: a reconcile() result / CallNotStoredError carries storedHash exactly for conflict and undecidable, the hash of the
  // stored state it was decided on; it is what the person is shown.
  // (raceFrom: beside a callTx the decision may be older than that call's own save; also on f4131e2, found with seed 3)
  let raceFrom: string | undefined;
  const remember = (x: { key: string; entry?: any; outcome: string; storedHash?: string }) => {
    if (!x.entry) return;
    const person = x.outcome === 'conflict' || x.outcome === 'undecidable';
    if ((x.storedHash !== undefined) !== person) bad(`I32 ${x.outcome} result ${x.storedHash === undefined ? 'without' : 'with'} storedHash`);
    if (person && !W.swAt && x.entry.scope === sc() && x.storedHash !== stateHash(W.state.get(x.entry.privateStateId)) && x.storedHash !== raceFrom) bad(`I32 ${x.outcome} storedHash is not the hash of the stored state`);
    W.shown.set(x.key, { id: x.entry.id, ...(x.storedHash !== undefined ? { storedHash: x.storedHash } : {}) });
  };
  // I32: a StaleDecisionError changes nothing: no write, no journal change, no event
  const staleChangedNothing = async (what: string, before: { j: string; s: string }, evFrom: number) => {
    const after = await snapshot();
    if (after.s !== before.s || after.j !== before.j || events.length !== evFrom) bad(`I32 ${what}: StaleDecisionError, but the ${after.s !== before.s ? 'private state' : after.j !== before.j ? 'journal' : 'events'} changed`);
  };
  /** I500: the marker of a call whose person was told, and that could not be removed: it is no news, the next look tries again. */
  const toldStays = async (e: JournalEntry): Promise<boolean> => { const now = await rawGet(e.key), t = W.byId.get(e.txIds?.[0] ?? ''), so = now?.landed !== undefined && !!t && W.told.has(t.tag); if (so) count('I500 told, and its marker is still there: no news'); return so; };
  /**
   * ACCEPTANCE-RC3 #1: what the caller of callTx / open() was told about refused calls that landed. crashed: the process
   * died in the operation that was about to say it, after the marker was cleared (documented window: a crash between
   * that remove and the app showing the error); counted, and the model stops holding the rule for that call.
   */
  async function told(r: { v?: any; e?: any; crashed?: true }, req: string | undefined) {
    if (r.v?.earlier || r.e?.earlier) { const x = r.v?.earlier ?? r.e.earlier; count(`I50 earlier: ${x.outcome}, sameRequest ${x.sameRequest}`); const t = W.byId.get(x.entry?.txIds?.[0] ?? ''); if (t?.req && !t.markedRefused && x.sameRequest !== (req === undefined ? undefined : sameReq(req, t.req))) bad(`I50 earlier.sameRequest ${x.sameRequest}: this request ${req}, the earlier one ${t.req}`); if (t && x.outcome === 'dropped' && visible(t)) bad(`I1 earlier says dropped, but ${t.tag} landed`); }
    // I35 (CE1): the caller hears "refused" from WalletRefusedError, or from the detail of an error whose refusal could not be journaled for sure
    if (r.e instanceof WalletRefusedError) W.toldRefused.add(r.e.refusedEntry.id); if (r.e instanceof CallNotStoredError && r.e.reason === 'node-refused') { W.toldRefused.add(r.e.entry.id); count('I110 the node refused it: marked, and the caller told'); } if (r.e instanceof CallNotStoredError && /said it refused to send it/.test(r.e.detail)) W.toldRefused.add(r.e.entry.id);
    if (r.crashed) for (const id of W.newRefused) W.toldRefused.add(id); // the process died in the call that was about to say so
    if (r.e instanceof RefusedCallLandedError) for (const i of (r.e.entry.txIds ?? []).slice(0, 1)) { const t = W.byId.get(i); if (t) { if (W.told.has(t.tag)) count('RC3#1 told again (its entry could not be removed)'); W.told.add(t.tag); } }
    if (r.v?.txId) { const t = W.byId.get(r.v.txId); if (t) W.told.add(t.tag); }
    // I50: the press of the same request that was not sent is told what became of the earlier one: "told", and only once
    const held = r.e instanceof PendingCallError && !(r.e instanceof RefusedCallLandedError) && r.e.settled?.reason === 'landed-untold' && r.e.settled.sameRequest !== false ? r.e.settled : undefined;
    if (held) for (const i of (held.entry?.txIds ?? []).slice(0, 1)) {
      const t = W.byId.get(i); if (!t) continue; count(`I50 held: the same request landed before${held.sameRequest === undefined ? ' (its arguments are not known)' : ''}`);
      if (!hold) bad('I50 a request was held without holdUntold');
      if (!landed(t)) bad(`I50 held for ${t.tag}, which did not land`);
      if (req === undefined) bad('I50 a carried call was held');
      else if (sameReq(req, t.req!) === false) bad(`I50 request ${req} was held for ${t.tag}, another request (${t.req})`);
      else if (held.sameRequest !== sameReq(req, t.req!)) bad(`I50 held with sameRequest ${held.sameRequest}: this request ${req}, the earlier one ${t.req}`);
      if (W.told.has(t.tag)) count('I50 told again (its entry could not be removed)'); W.told.add(t.tag);
    }
    if (r.crashed) { const here = await presentIds(); for (const t of W.txs) if ((t.markedRefused || hold) && t.entryId && landed(t) && !here.has(t.entryId) && !W.told.has(t.tag)) { W.told.add(t.tag); count(`${t.markedRefused ? 'RC3#1' : 'I50'} window: the process died after the entry was cleared, before its result was shown`); W.window++; } }
  }
  let heldWallet = false; // I54: this cancel step held the wallet at the hand-over
  async function afterCall(r: { v?: any; e?: any; crashed?: true }, s: Step, acct = W.acct) {
    await told(r, reqName(reqOf(s)));
    if (r.crashed) return;
    if (r.e) leak(r.e, `callTx ${r.e.constructor?.name}`);
    // I35: "not sent" only when the node's submitTx was never called in this call ; every
    // other error object thrown before the hand-over carries the mark (CallNotStoredError / InvariantError never do)
    if (r.e !== undefined) {
      const marked = wasNotSent(r.e), refused = wasRefused(r.e);
      if (marked && W.submitCalled) bad(`I35 wasNotSent on ${r.e?.constructor?.name} although the node's submitTx was called: ${String(r.e?.message).slice(0, 80)}`);
      // F1: the wallet refused: WalletRefusedError, and its entry does not block the private state
      // (unless the lock was lost, I34, or the remove itself failed, I20's gap)
      // (S8: a refusal that could not be journaled, the lock lost or a write failed: CallNotStoredError)
      // ACCEPTANCE-RC3 #3: "refused" is not "not sent" (the wallet had the bytes): wasRefused exactly then
      if (refused !== (r.e instanceof WalletRefusedError) || (refused && (marked || !W.walletRefused))) bad(`I35/RC3#3 wasRefused ${refused}, wasNotSent ${marked} on ${r.e?.constructor?.name} (wallet refused: ${W.walletRefused})`);
      if (W.walletRefused && !refused && !(r.e instanceof InvariantError)) {
        if (r.e instanceof CallNotStoredError && /said it refused to send it, but/.test(r.e.detail)) count('callTx:wallet refused, not journaled -> CallNotStoredError');
        // I49/I54: the cancel step held the wallet at the hand-over for longer than the call waits: the refusal came after its callTx had ended
        else if (heldWallet && r.e instanceof CallNotStoredError && /^the wallet has not answered submitTx/.test(r.e.detail)) count('I49 the held wallet refused after its callTx had ended');
        // I170: taken up again and refused again, but the lock was lost, the chain did not answer, a write failed... : the earlier call is still open, and the press says so
        else if (W.tookBack !== undefined && r.e instanceof PendingCallError) count(`I170 taken up, refused again, and settled as ${r.e.settled ? `${r.e.settled.outcome}/${r.e.settled.reason}` : 'nothing'}`);
        // ... or that one was settled away (it can have no effect any more), and this press's own new transaction then failed before it went
        else if (W.tookBack !== undefined && marked && r.e.earlier?.outcome === 'dropped' && r.e.earlier.entry?.id === W.tookBack) count('I170 taken up, refused again, dropped, and the new transaction was not sent');
        // ... or it was settled away, this press's own new transaction went, and that one is only not on the chain yet (seed 827868311)
        else if (W.tookBack !== undefined && W.tookBack === W.refusedEntry && r.e instanceof CallNotStoredError && r.e.entry.id !== W.tookBack && (r.e as any).earlier?.outcome === 'dropped' && (r.e as any).earlier.entry?.id === W.tookBack) count('I170 taken up, refused again, dropped, and the new transaction is on its way');
        else bad(`I35/F1 the wallet refused it, but callTx threw ${r.e?.constructor?.name}: ${String(r.e?.message).slice(0, 80)}`);
      }
      if (W.walletRefused && refused) {
        count('callTx:wallet refused (wasRefused)');
        // REPORT §1 (S8): the refused call's entry is KEPT (the wallet may have relayed it), marked refused so it does not
        // block the next call; only an entry the lock was lost for (I34) or whose mark could not be written waits instead
        const left = W.refusedEntry && [...(await inner.list()).entries, ...corruptEntries()].find((x) => x.id === W.refusedEntry);
        if (!(r.e instanceof WalletRefusedError)) bad(`I35/S8 the wallet refused it, but callTx threw ${r.e?.constructor?.name}`);
        else {
          if (W.refusedEntry && !left && !eioOn(keyOf('c', s.ps, sc(acct))) && !corruptNow(keyOf('c', s.ps, sc(acct)))) bad(`I35/S8 the wallet refused it and its entry is gone (removed without asking the chain), journal ${r.e.journal}`);
          if (r.e.journal === 'kept' && !left) bad('I31/S8 WalletRefusedError journal kept, but its entry is not there');
          if (left && !left.refused) bad('I35/S8 WalletRefusedError, but its entry is not marked refused');
          if (left?.refused) count('callTx:wallet refused, entry kept + marked');
        }
        if (r.e?.cause?.code !== 'Rejected') bad("I35/F1 the wallet's refusal is not the cause of the WalletRefusedError");
      }
      if (!W.submitCalled && W.tookBack === undefined && typeof r.e === 'object' && r.e !== null && !(r.e instanceof InvariantError) && !(r.e instanceof CallNotStoredError) && !marked) bad(`I35 a call that never reached the node threw an unmarked ${r.e.constructor?.name}: ${String(r.e.message).slice(0, 80)}`);
      if (r.e instanceof CallNotStoredError && marked) bad('I35 CallNotStoredError marked not sent');
      count(marked ? 'callTx:wasNotSent' : 'callTx:error not marked');
    }
    if (unexpected(r.e, s.cut)) bad(`runtime ${r.e.message}`);
    // (S8: a wallet that relayed it before refusing: it may land, and is stored as any landed call)
    if (r.v && W.walletRefused && !W.txs.some((t) => t.entryId !== undefined && t.entryId === W.refusedEntry && visible(t))) {
      // M1: the refused one was this request's earlier transaction, taken up again (I170), settled away as without effect and said so; what is stored is the new one, checked next
      if (W.tookBack !== undefined && W.tookBack === W.refusedEntry && r.v.earlier?.outcome === 'dropped' && r.v.earlier.entry?.id === W.tookBack && W.byId.get(r.v.txId)?.entryId !== W.tookBack) count('I170 taken up, refused again, dropped, and the new transaction is stored');
      else bad('I35/F1 the wallet refused it, but callTx returned stored');
    }
    if (r.v) {
      const st = W.stores.get(acct)!.get(s.ps); const tx = W.byTag.get(st.tag); if (!tx || tx.ps !== s.ps || !visible(tx)) bad('callTx returned stored but the stored state is not its landed candidate');
      // I31: the journal state on the result is a fact: 'kept' -> the call's entry is there, 'removed' -> it is not
      const mine = W.byId.get(r.v.txId); const cur = mine ? await rawGet(keyOf('c', s.ps, mine.scope)) : undefined;
      if (r.v.journal === 'kept' && (!mine?.entryId || cur?.id !== mine.entryId)) bad(`I31 callTx said journal 'kept' but the journal holds ${cur?.id ?? 'nothing'}`);
      if (r.v.journal === 'removed' && mine?.entryId && cur?.id === mine.entryId) bad("I31 callTx said journal 'removed' but the entry is there");
      if (r.v.cleanup?.length) count('callTx:stored+cleanup'); if (r.v.journal !== 'removed') count(`callTx:stored+journal:${r.v.journal}`);
    }
    // B1: callTx settled the slot's earlier entry first; a PendingCallError carries that result (I25, I17, I31, I32 apply)
    if (r.e instanceof PendingCallError && r.e.settled) {
      const st = r.e.settled; checkResults([st]); remember(st); count(`callTx:PendingCallError after settling the slot (${st.outcome})`);
      const cur = await rawGet(st.key);
      if (st.journal === 'kept' && cur?.id !== st.entry?.id && !racedAway.has(st.entry?.id ?? '')) bad(`I31 the slot's earlier entry settled ${st.outcome}, journal kept, but the journal holds ${cur?.id ?? 'nothing'}`);
      if (st.journal === 'removed' && cur?.id === st.entry?.id) bad(`I31 the slot's earlier entry settled ${st.outcome}, journal removed, but it is there`);
      // settled away and removed: the slot is the call's, unless the lock was lost right then (I34)
      if (['stored', 'dropped'].includes(st.outcome) && st.journal === 'removed' && !W.lastLost.has(st.key) && !(r.e instanceof RefusedCallLandedError) && st.reason !== 'landed-untold') bad(`B1 the slot's earlier entry was settled away (${st.outcome}) but the call did not take the slot: ${r.e.message.slice(0, 100)}`);
      // I35 (S8): a refused call that landed stops the next call; only a refused one, only one the chain shows landed
      if (r.e instanceof RefusedCallLandedError) {
        count(`callTx:refused call landed, not sent (${st.outcome})`);
        const tx = W.byId.get(st.entry?.txIds?.[0] ?? '');
        if (!st.entry?.refused) bad('I35/S8 RefusedCallLandedError for an entry the wallet did not refuse');
        // (a marker, already settled: it landed on its own chain, whatever the chain is now or its ids were damaged to)
        const shows = st.entry?.landed ? !tx || landed(tx) : !!tx && listed(tx, W.now).some((l) => partOf(tx, l));
        if (!shows) bad(`I35/S8 RefusedCallLandedError but the chain does not show ${tx?.tag} landed`);
      }
    }
    if (r.e instanceof CallNotStoredError) {
      checkResults([r.e]);
      const cur = await rawGet(r.e.entry.key);
      const kept = !['dropped', 'stored'].includes(r.e.outcome);
      // (I34 busy: the lock was taken over, the new holder may be at the entry: 'unknown')
      // ('unknown' is also the answer when the entry is not there to read back, F2, or reading it back failed)
      const readFault = (s.cut?.kind === 'fail' && s.cut.point === 'get') || W.failGet.has(r.e.entry.key) || corruptNow(r.e.entry.key);
      if (kept && r.e.journal !== 'kept' && !(r.e.outcome === 'busy' && r.e.journal === 'unknown') && !(r.e.journal === 'unknown' && (cur?.id !== r.e.entry.id || readFault))) bad(`I31 ${r.e.outcome} (nothing removed) reported journal ${r.e.journal}`);
      if (r.e.journal === 'unknown' && cur?.id !== r.e.entry.id) count(`callTx:${r.e.outcome}+journal unknown (entry gone)`);
      if (r.e.outcome === 'busy') count('callTx:busy (I34)');
      if (r.e.journal === 'kept' && (cur?.id !== r.e.entry.id || cur.phase !== r.e.entry.phase)) bad(`I19/I31 callTx reported ${r.e.outcome}/${r.e.entry.phase}, journal kept, but the journal holds ${cur?.phase ?? 'nothing'}`);
      if (r.e.journal === 'removed' && cur?.id === r.e.entry.id) bad(`I31 callTx reported journal removed but the entry is there`);
      if (r.e.cleanup?.length) count('callTx:CallNotStoredError+cleanup');
      remember({ key: r.e.entry.key, entry: r.e.entry, outcome: r.e.outcome, storedHash: r.e.storedHash });
    }
    // A finished call (any error) leaves no reservation owned by a live process: otherwise the slot is blocked for nothing.
    // (Known gap, INVARIANTS.md I20: if journal.remove itself fails here, the reservation stays until maxBuildMs.)
    const left = (await inner.list()).entries.filter((e) => (e.phase === 'reserved' || e.phase === 'built') && liveRuns.has(e.owner.run) && !W.knownLeft.has(e.id));
    if (s.cut?.kind === 'fail' && s.cut.point === 'remove:before') { for (const e of left) W.knownLeft.add(e.id); return; }
    for (const e of left) if (eioOn(e.key)) { W.knownLeft.add(e.id); count('I20 reservation left: its remove failed (EIO)'); } // the same known gap
    for (const e of left) if (!W.knownLeft.has(e.id)) bad(`I20 finished callTx left a live ${e.phase} reservation (${r.e?.message?.slice(0, 60)})`);
  }

  /** B1 / I22: an operation that took a slot holding an earlier entry settled it first and said so ('settled' event). */
  function healed(slot0: JournalEntry | null, took: boolean, evFrom: number, what: string) {
    if (!slot0 || wiped.has(slot0.id) || (slot0.landed && !slot0.refused)) return; // (I50: a marker was settled before; another request goes past it)
    const ev = events.slice(evFrom).find((e) => e.kind === 'settled' && (e.entry as { id?: string }).id === slot0.id) as Extract<GuardEvent, { kind: 'settled' }> | undefined;
    if (ev) count(`heal:${what}:${ev.outcome}`);
    if (took && !ev) bad(`B1/I22 ${what} went out over the slot's earlier entry ${slot0.id} (${slot0.phase}) without settling it ('settled' event)`);
  }

  for (const s of steps.flatMap(expand)) {
    W.step++; W.beside = ['race', 'reconcile2', 'reconcileA', 'tabs', 'answer'].includes(s.t); W.newRefused.clear(); W.toldRefused.clear(); W.keptSaid.clear(); W.goneAt.clear();
    W.log.push(JSON.stringify(s));
    const before = await snapshot();
    // (a marker of a refused call that landed is settled: it is told whatever network the app is on now, ACCEPTANCE-RC3 #1)
    const foreignBefore = (await inner.list()).entries.filter((e) => foreignE(e) && !untoldHere(e.id) && !e.landed && (e.phase === 'submitting' || e.phase === 'submitted')).map((e) => e.id); // pre-submit: never sent, may go
    const downAll = W.down;
    const evFrom = events.length;
    const unscopedBefore = scoped ? (await inner.list()).entries.filter((e) => e.scope === undefined).map((e) => e.id) : []; // I29
    if (s.t === 'call') {
      // I6/I27 upgrade (Fable F4): an unscoped entry for the same pair (readable or not) blocks a scoped call; nothing is sent.
      const legacy = scoped && inner.m.has(keyOf('c', s.ps)); const sentBefore = W.txs.filter((t) => t.arrived && !(t as any).viaResend).length;
      const acct0 = W.acct; const slot0 = await rawGet(keyOf('c', s.ps, sc()));
      const r = await op(() => P.guard.callTx({ contractAddress: 'c', privateStateId: s.ps, ...reqOf(s), step: s }), s.cut, s.sw);
      count(r.v ? 'callTx:stored' : r.crashed ? 'callTx:crashed' : `callTx:${r.e?.constructor?.name}`);
      // B1 / I22: a call that went out over an earlier entry in its slot settled that entry first, with a 'settled' event
      healed(slot0, W.txs.filter((t) => t.arrived && !(t as any).viaResend).length > sentBefore, evFrom, 'callTx');
      // I47: a clearly different request is not held up by a call whose last hand-over the wallet refused (it is passed over), unless that call
      // landed, cannot be judged here (another era or network, damaged, unreadable) or the indexer cannot say
      if (slot0?.noResend && !slot0.refused && !slot0.landed && r.e instanceof PendingCallError && !(r.e instanceof RefusedCallLandedError) && r.e.settled?.entry?.id === slot0.id && r.e.settled.outcome === 'pending') {
        const x = W.byId.get(slot0.txIds?.[0] ?? ''); const same = x?.req === undefined ? undefined : sameReq(reqName(reqOf(s)), x.req);
        if ((same === false || (slot0.refusedBy === 'node' && !slot0.resent)) && !s.cut && !s.sw && !W.down && eraOf(slot0) === W.era) bad(`I47 ${reqName(reqOf(s))} was held up by ${x!.tag} (${x!.req}), whose last hand-over the wallet refused: ${r.e.settled.reason}`);
        count(`I47 refused late, held: ${same === undefined ? 'cannot be compared' : same ? 'the same request' : 'another one (cut, down or another era)'}`);
      }
      if (legacy) { count('upgrade:blocked'); if (r.v || W.txs.filter((t) => t.arrived && !(t as any).viaResend).length !== sentBefore) bad('I6/I27 a scoped call went out beside an unscoped (legacy) entry of the same pair'); }
      await afterCall(r, s, acct0);
    } else if (s.t === 'advance') W.now += s.sec * 1000;
    else if (s.t === 'indexer') W.down = s.down;
    else if (s.t === 'replicas') { W.reps = s.reps.map((r) => ({ behind: Math.min(r.behindSec * 1000, W.now - W.base), step: r.stepSec * 1000 })); W.behind = Math.max(...W.reps.map((r) => r.behind)); count('replicas'); }
    else if (s.t === 'catchup') { W.reps = null; W.behind = Math.min(s.behindSec * 1000, W.now - W.base); W.catchStep = s.stepSec * 1000; count('catchup'); }
    else if (s.t === 'nearTtl') { const last = W.txs[W.txs.length - 1]; if (last) W.now = Math.max(W.now, last.ttl + s.sec * 1000); }
    else if (s.t === 'reconcile') {
      const listed = (await journal.list()).entries; // what the store lists as readable (EIO / unreadable ones are reported apart)
      const r = await op(() => P.guard.reconcile(), s.cut, s.sw);
      if (r.v) checkResults(r.v); if (unexpected(r.e, s.cut)) bad(`runtime ${r.e.message}`);
      if (r.v) {
        for (const x of r.v) remember(x);
        // I31: 'kept' -> the entry is there with that id; 'removed' -> it is not
        for (const x of r.v) if (x.entry) {
          const cur = await rawGet(x.key);
          if (x.journal === 'kept' && cur?.id !== x.entry.id) bad(`I31 reconcile said ${x.outcome}, journal kept, but the journal holds ${cur?.id ?? 'nothing'}`);
          if (x.journal === 'removed' && cur?.id === x.entry.id) bad(`I31 reconcile said ${x.outcome}, journal removed, but the entry is there`);
          if (x.journal !== 'removed' && ['stored', 'dropped'].includes(x.outcome)) count(`reconcile:${x.outcome}+journal:${x.journal}`);
        }
        // I33: an entry listed before but left out of the results is gone or replaced (a failed read is never "none")
        const shown = new Set(r.v.map((x) => x.entry?.id));
        for (const e of listed) if (!shown.has(e.id) && (await rawGet(e.key))?.id === e.id && !await toldStays(e)) bad(`I33 reconcile left out entry ${e.id} that is still in the journal`);
      }
    } else if (s.t === 'reconcileA') {
      const listedE = (await journal.list()).entries;
      let release!: () => void; const gate = new Promise<void>((res) => { release = res; });
      const pause = { point: s.point, nth: s.nth, n: 0, hit: false, ac: new AbortController(), gate }; W.pause = pause;
      const r = await op(() => P.guard.reconcile({ signal: pause.ac.signal }));
      const atReturn = await snapshot();
      W.pause = null; release();
      if (unexpected(r.e, null)) bad(`runtime ${r.e.message}`);
      if (r.v) {
        checkResults(r.v); for (const x of r.v) if (x.outcome !== 'busy') remember(x);
        const stopped = r.v.filter((x) => /aborted \(signal\) while this entry was being settled/.test(x.detail));
        const skipped = r.v.filter((x) => /^not looked at: reconcile\(\) was aborted/.test(x.detail));
        if (!pause.hit && (stopped.length || skipped.length)) bad('B1 reconcile() stopped although its signal was never aborted');
        if (stopped.length > 1) bad(`B1 ${stopped.length} entries in flight at once`);
        for (const x of stopped) if (x.outcome !== 'busy' || x.journal !== 'unknown') bad(`B1 the entry in flight at the abort reported ${x.outcome}/${x.journal}`);
        // I40 (FABLE-REVIEW-G must-fix 4): nothing read for it, so nothing claimed: journal 'unknown', never 'kept'
        for (const x of skipped) if (x.outcome !== 'offline' || x.journal !== 'unknown' || x.reason !== 'not-looked-at') bad(`I40 an entry not looked at reported ${x.outcome}/${x.journal}/${x.reason}`);
        // not looked at: nothing read or written for it (its entry exactly as listed)
        for (const x of skipped) { const was = listedE.find((e) => e.id === x.entry?.id); const now = await rawGet(x.key); if (!was || now?.id !== was.id || now.phase !== was.phase) bad(`B1 entry ${x.entry?.id} 'not looked at' but changed (${was?.phase} -> ${now?.phase ?? 'gone'})`); }
        const shownIds = new Set(r.v.map((x) => x.entry?.id));
        for (const e of listedE) if (!shownIds.has(e.id) && (await rawGet(e.key))?.id === e.id && !await toldStays(e)) bad(`I33 reconcile left out entry ${e.id} that is still in the journal`);
        // the one in flight finishes in the background and sends its own 'settled' event
        if (stopped.length) {
          count('reconcile:aborted mid-way'); const id = stopped[0].entry?.id; const from = events.length;
          let late: any; for (const t0 = performance.now(); !late && performance.now() - t0 < 2000;) { await new Promise((res) => setTimeout(res, 1)); late = events.slice(from).find((e) => e.kind === 'settled' && (e.entry as { id?: string }).id === id); }
          if (!late) bad(`B1 the entry in flight when reconcile() stopped (${id}) never sent its 'settled' event`);
          else { count(`reconcile:late settled ${late.outcome}`); if (/\(invariant\)/.test(late.detail)) bad(`runtime (background settle) ${late.detail}`); }
        }
      }
      void atReturn;
    } else if (s.t === 'open') {
      // B7: the app opens the entry itself (a beforeSubmit hook that holds the finalized tx), then sends the bytes.
      // s.era: a carried entry instead (phase 'submitted', its own id, the state it was built on, that ledger era).
      const key = keyOf('c', s.ps, sc()); const legacy = scoped && inner.m.has(keyOf('c', s.ps)); const slot0 = await rawGet(key);
      const cur = W.state.get(s.ps); const tag = `o${++W.n}`; const ids = [`ab${W.n}`]; const carried = s.era !== undefined;
      const tx: Tx = { ids, tag, ps: s.ps, acct: W.acct, scope: sc(), ttl: W.now + s.ttlSec * 1000, fate: s.fate, landSec: s.landSec, againSec: 1, lagSec: s.lagSec, node: s.node, arrived: false, lands: [], network: W.genesis, inst: W.inst, era: s.era ?? W.era, carried, req: s.arg === undefined ? 'x(?)' : reqName(reqOf(s)), noRes: s.arg !== 'yes' };
      W.txs.push(tx); W.byTag.set(tag, tx); for (const i of ids) W.byId.set(i, tx); W.delta.set(tag, s.delta); W.parent.set(tag, cur.tag);
      const spec: any = { contractAddress: 'c', privateStateId: s.ps, circuitId: 'x', txIds: ids, ttl: tx.ttl, nextPrivateState: v(cur.total + s.delta, tag, cur.tag), prevPrivateState: cur, ...(s.arg === undefined ? {} : { args: reqOf(s).args }), ...(s.arg === 'yes' ? { result: { value: returnOf(tag) } } : {}),
        ...(whole(tx) && W.n % 2 ? { fallibleIn: [3] } : {}), // I150: an app that opens the entry itself may know it, or not
        ...(carried ? { phase: 'submitted', id: `carried-${tag}`, era: s.era } : {}) };
      W.openEra = s.era;
      const r = await op(() => P.guard.open(spec), s.cut);
      W.openEra = undefined; await told(r, carried ? undefined : tx.req!); // (a carried call is no press: nothing to compare)
      count(r.v ? `open:${r.v.opened ? 'opened' : 'same'}${carried ? ' (carried)' : ''}` : r.crashed ? 'open:crashed' : `open:${r.e?.constructor?.name}`);
      if (r.e !== undefined) {
        leak(r.e, `open ${r.e?.constructor?.name}`);
        if (unexpected(r.e, s.cut)) bad(`runtime ${r.e.message}`);
        if (!(r.e instanceof InvariantError) && !wasNotSent(r.e)) bad(`B7 open() threw an error not marked "not sent": ${String(r.e?.message).slice(0, 80)}`);
        if (r.e instanceof PendingCallError && r.e.settled) { checkResults([r.e.settled]); remember(r.e.settled); }
        const now = await rawGet(key);
        // left only when it could not be removed: the lock was lost (I34), or its remove failed (an injected failure, EIO:
        // the known gap of I20 for a never-sent entry; reconcile() drops it after TTL + margin)
        if (now?.txIds?.some((i) => ids.includes(i))) { if (W.lastLost.has(key) || W.failGet.has(key) || (s.cut?.kind === 'fail' && s.cut.point.startsWith('remove'))) count('open:left after error (lock lost / remove failed)'); else bad(`B7 open() threw (${String(r.e?.message).slice(0, 60)}) but left its entry`); }
      }
      // I42 ①: whatever open() returned, the durable entry is a sent-phase entry covering this call
      const covers = (d: JournalEntry | null, sp: any, era: string) => !!d && (d.phase === 'submitting' || d.phase === 'submitted') && sp.txIds.every((i: string) => d.txIds?.includes(i)) && d.ttl === new Date(sp.ttl).toISOString()
        && d.nextHash === stateHash(sp.nextPrivateState) && d.prevHash === stateHash(sp.prevPrivateState) && eraOf(d) === era && d.scope === sc();
      if (r.v) {
        if (legacy) bad('I6/I27 open() journaled a scoped call beside an unscoped (legacy) entry of the same pair');
        const d = await rawGet(key);
        if (!d || d.id !== r.v.entry.id || d.phase !== (carried ? 'submitted' : 'submitting') || !covers(d, spec, tx.era)) bad(`I42/B7 open() returned but the durable entry is not this call (${d?.phase}, ${d?.id === r.v.entry.id})`);
        healed(slot0, true, evFrom, 'open');
        await nodeFor(pinned ? W.acct : null).submitTx({ tx, ttl: tx.ttl }).catch(() => {}); // the app's own submission (its error is the app's)
        if ((s.re ?? 'none') !== 'none') {
          // the same id again: the same call / another tx under it / a carried 'submitted' call without its base
          const id = r.v.entry.id; const before2 = await snapshot(); const ev2 = events.length;
          let spec2: any; let tx2: Tx | undefined;
          if (s.re === 'same') spec2 = { ...spec, id };
          else {
            const tag2 = `o${++W.n}`; const ids2 = [`ab${W.n}`];
            tx2 = { ...tx, ids: ids2, tag: tag2, arrived: false, lands: [], sends: 0, entryId: undefined };
            W.txs.push(tx2); W.byTag.set(tag2, tx2); for (const i of ids2) W.byId.set(i, tx2); W.delta.set(tag2, s.delta + 1); W.parent.set(tag2, cur.tag);
            spec2 = { ...spec, id, txIds: ids2, nextPrivateState: v(cur.total + s.delta + 1, tag2, cur.tag), ...(s.arg === 'yes' ? { result: { value: returnOf(tag2) } } : {}) };
            if (s.re === 'bare') { delete spec2.prevPrivateState; spec2.phase = 'submitted'; spec2.id = `bare-${tag2}`; }
          }
          W.openEra = s.era; const r2 = await op(() => P.guard.open(spec2)); W.openEra = undefined; await told(r2, carried ? undefined : tx.req!);
          count(`open:again ${s.re} -> ${r2.v ? (r2.v.opened ? 'opened' : 'same') : r2.e?.constructor?.name}`);
          if (r2.e !== undefined) { if (!(r2.e instanceof InvariantError) && !wasNotSent(r2.e)) bad(`I42 open() again threw an error not marked "not sent": ${String(r2.e?.message).slice(0, 80)}`); if (unexpected(r2.e, null)) bad(`runtime ${r2.e.message}`); if (r2.e instanceof PendingCallError && r2.e.settled) { checkResults([r2.e.settled]); remember(r2.e.settled); } }
          if (s.re === 'bare') { // I42 ③: refused before anything (no lock, no write, no event)
            if (!r2.e || !wasNotSent(r2.e) || !/needs prevHash or prevPrivateState/.test(String(r2.e.message))) bad(`I42 open({ phase: 'submitted' }) without its base was not refused: ${r2.v ? `opened ${r2.v.opened}` : r2.e?.message}`);
            const after2 = await snapshot(); if (after2.j !== before2.j || events.length !== ev2) bad('I42 a refused carried open changed the journal or sent an event');
          }
          if (r2.v) {
            const d2 = await rawGet(key);
            if (!covers(d2, spec2, tx.era)) bad(`I42 open() again (${s.re}) returned opened: ${r2.v.opened}, but the durable entry does not cover that call`);
            if (s.re === 'other' && !r2.v.opened) bad('I42 another tx under the same id was taken as the same call (opened: false): it would go out with no entry watching it');
            if (s.re === 'other' && r2.v.opened && tx2) await nodeFor(pinned ? W.acct : null).submitTx({ tx: tx2, ttl: tx2.ttl }).catch(() => {});
          }
        }
      }
    } else if (s.t === 'era') {
      W.era = W.era === 'v9' ? 'v10' : 'v9'; sdk.era = W.era; W.blind = s.blind; kill(); count(`era -> ${W.era}${s.blind ? ' (blind)' : ''}`);
    } else if (s.t === 'reconcile2') {
      const rs = await Promise.allSettled([P.guard.reconcile(), P.guard.reconcile()]);
      for (const x of rs) if (x.status === 'fulfilled') checkResults(x.value); else if (x.reason instanceof InvariantError) bad(`runtime ${x.reason.message}`);
    } else if (s.t === 'race') {
      W.submitCalled = false; W.nodeRejected = false; W.walletRefused = false; W.refusedEntry = undefined; W.tookBack = undefined;
      raceFrom = stateHash(W.state.get(s.call.ps));
      const [c, rc] = await Promise.allSettled([P.guard.callTx({ contractAddress: 'c', privateStateId: s.call.ps, ...reqOf(s.call), step: s.call }), P.guard.reconcile()]);
      // the reconcile() beside it says it removed that entry, and it went after the call had said 'kept' about it (seed 703, also on 3c59421)
      racedAway = new Set(rc.status === 'fulfilled' ? rc.value.filter((x) => x.journal === 'removed').map((x) => x.entry?.id ?? '').filter((id) => (W.keptSaid.get(id) ?? Infinity) < (W.goneAt.get(id) ?? -1)) : []);
      calling.clear();
      await afterCall(c.status === 'fulfilled' ? { v: c.value } : { e: c.reason }, s.call); racedAway = new Set();
      if (rc.status === 'fulfilled') checkResults(rc.value);
      raceFrom = undefined;
    } else if (s.t === 'answer') {
      // I49: a late answer never sends, never removes, never brings an entry back, never changes the private state; a refusal is
      // journaled as "do not send again" only, an id the entry does not have is added, anything else changes nothing
      const x = s.newest ? W.waiting.pop() : W.waiting.shift();
      if (x) {
        const was = new Map((await inner.list()).entries.map((e) => [e.key, e])); const handed0 = W.handed; const run = s.during ? op(() => P.guard.reconcile()) : null;
        x.answer(s.how); count(`I49 late answer: ${s.how}${x.again ? ' (to a send again)' : ''}`);
        if (run) { const r = await run; if (r.v) { checkResults(r.v); for (const y of r.v) if (y.outcome !== 'busy') remember(y); } if (unexpected(r.e, null)) bad(`runtime ${r.e.message}`); }
        await quiet();
        const now = (await inner.list()).entries;
        if (!run) {
          if ((await snapshot()).s !== before.s) bad('I49 a late answer changed the private state');
          if (W.handed !== handed0) bad('I49 a late answer sent something'); if (events.length !== evFrom) bad(`I49 a late answer sent a '${events[evFrom].kind}' event`);
          if (now.length !== was.size || now.some((e) => was.get(e.key)?.id !== e.id)) bad('I49 a late answer removed an entry or brought one back');
          for (const e of now) {
            const o = was.get(e.key); if (!o) continue; const same = (a: any, b: any) => JSON.stringify({ ...a, updatedAt: 0, noResend: 0, txIds: 0 }, big) === JSON.stringify({ ...b, updatedAt: 0, noResend: 0, txIds: 0 }, big);
            const mine = e.id === x.entryId;
            if (!same(e, o) || (!mine && JSON.stringify(e, big) !== JSON.stringify(o, big))) bad(`I49 a late answer (${s.how}) changed entry ${e.id} beyond noResend / its ids`);
            if (mine && e.noResend !== o.noResend && s.how !== 'refused') bad(`I49 a late '${s.how}' marked its entry noResend`);
          }
        }
        const e = now.find((y) => y.id === x.entryId); if (e?.refused && !was.get(e.key)?.refused) bad('I35 (CE1) a late refusal, which no caller was told, was journaled as `refused`');
        if (e && !e.refused && !e.landed && s.how === 'refused' && !run && !x.last()) { count('I47 a refusal of an earlier hand-over than the last: not about the last one'); if (e.noResend !== was.get(e.key)?.noResend) bad('I47 the refusal of an earlier hand-over was journaled about the last one'); }
        else if (e && !e.refused && !e.landed && s.how === 'refused' && !run) { const k = lockKeyOf(e.key); if (e.noResend) count('I49 late refusal journaled (noResend)'); else if (!eioOn(e.key) && !corruptNow(e.key) && e.key === k && stuckReason(e) === null) bad('I49 a late refusal was not journaled: its bytes could be sent again without a press'); }
      }
    } else if (s.t === 'tabs') {
      const A = P; W.submitCalled = false; W.nodeRejected = false; W.walletRefused = false; W.refusedEntry = undefined; W.tookBack = undefined;
      const C = proc({ waitMs: 12, origin: A.origin }); const from = W.waiting.length; let over = false;
      const silentNow = new Promise<boolean>((res) => { W.onSilent = () => res(true); });
      const call = op(() => C.guard.callTx({ contractAddress: 'c', privateStateId: s.call.ps, ...reqOf(s.call), step: s.call })).then((r) => { over = true; const t = W.byId.get(r.v?.txId ?? ''); if (t) W.told.add(t.tag); return r; }); // (told now, not when this step looks at it)
      const waits = await Promise.race([silentNow, call.then(() => false)]); W.onSilent = null; const w0 = waits ? W.waiting[from] : undefined; const x = w0?.again ? undefined : w0; // (a send again of the slot's earlier call is not this call's own)
      if (x) {
        const t = performance.now(); const rs = await A.guard.reconcile().catch((err) => { if (unexpected(err, null)) bad(`runtime ${err.message}`); return []; }); checkResults(rs);
        const y = rs.find((z) => z.entry?.id === x.entryId);
        if (!over && performance.now() - t < 8) { count(`I49 another tab settles beside the waiting call: ${y?.outcome ?? 'not there'}`); if (y?.outcome === 'busy') bad("I49 another tab was 'busy' while a call only waited for a silent wallet"); }
        if (s.press) { const built = W.txs.length; W.submitCalled = false; const q = await A.guard.callTx({ contractAddress: 'c', privateStateId: s.call.ps, ...reqOf(s.call), step: { ...s.call, node: 'ok' } }).then((v: any) => ({ v }), (e: any) => ({ e })); if (!over) { count('I49 a second press beside the waiting call'); if (W.txs.length !== built || !((q as any).e instanceof PendingCallError)) bad('I49 a second call started while the first waits'); } else await afterCall(q, { ...s.call, node: 'ok' }); W.submitCalled = true; }
        if (s.how && !over) { W.waiting.splice(W.waiting.indexOf(x), 1); x.answer(s.how); }
      }
      const r = await call; if (r.e instanceof WalletRefusedError && s.how === 'refused' && x) { W.walletRefused = true; W.refusedEntry = x.entryId; } else if (r.e instanceof CallNotStoredError && /said it refused to send it, but/.test(r.e.detail)) { W.walletRefused = true; W.refusedEntry = r.e.entry.id; }
      count(`tabs: ${r.v ? 'stored' : r.e?.constructor?.name}${r.e?.reason ? ` ${r.e.reason}` : ''}`);
      await afterCall(r, s.call); liveRuns.delete(C.run); W.waiting = W.waiting.filter((z) => liveRuns.has(z.run));
    } else if (s.t === 'cancel') {
      // I54: cancel and hand-over never both win; what was cancelled leaves no trace and blocks nothing; what was handed over goes on as if nobody had asked
      const key = keyOf('c', s.call.ps, sc()); const A = P; const C = s.tab ? proc({ origin: A.origin }) : A; const sent0 = W.handedIds.size;
      let release!: () => void; const gate = new Promise<void>((res) => { release = res; }); const pause = { point: s.point, nth: 1, n: 0, hit: false, ac: new AbortController(), gate }; W.pause = pause;
      const there = new Promise<boolean>((res) => pause.ac.signal.addEventListener('abort', () => res(true)));
      const call = op(() => A.guard.callTx({ contractAddress: 'c', privateStateId: s.call.ps, ...reqOf(s.call), step: s.call }));
      const waits = await Promise.race([there, call.then(() => false)]); const e = waits ? await rawGet(key) : null; let c: any;
      if (e && e.owner.run === A.run) {
        let freeing: Promise<void> | undefined; const inLock = s.point.startsWith('put:'); // (the call holds the decision lock there: cancel() waits for it, GO_MS at most)
        const asked = C.guard.cancel(key, { id: e.id }).then((v: any) => ({ v }), (x: any) => ({ x })); const free = async () => { for (let i = s.ticks ?? 0; i > 0; i--) await new Promise((res) => setImmediate(res)); release(); };
        if (s.ticks !== null || inLock || s.point.startsWith('submit')) freeing = free(); else { let over = false; void asked.then(() => { over = true; }); for (let i = 0; !over && i < 200; i++) await new Promise((res) => setImmediate(res)); if (!over) bad('I54 cancel() waits for something the cancelled call waits for'); release(); }
        const q = await asked; c = (q as any).v;
        await freeing; // (the wallet held at 'submit:before' looks at the journal now, not in a later step: the next call sends the same bytes again (I47) and may have the slot by then; seed 101)
        if ((q as any).x !== undefined) { count(`I54 cancel() rejected`); if (!eioOn(key) && !corruptNow(key) && !/account/.test(String((q as any).x.message))) bad(`I54 cancel() rejected: ${(q as any).x.message}`); }
        if (c?.cancelled) { W.cancelled.add(e.id); if (W.handedIds.has(e.id)) bad(`I54 cancel() said it stopped ${e.id}, but its bytes had gone`); }
      } else release();
      const r = await call; W.pause = null; await quiet();
      if (c) {
        count(`I54 cancel at ${s.point}${s.tab ? ' (another tab)' : ''}: ${c.cancelled ? `cancelled${c.freed ? '' : ', not let go yet'}` : c.reason}`);
        const now = await rawGet(key);
        if (c.cancelled) {
          // (another tab's cancel is seen at the next step on: the call may have stopped by itself before it, e.g. a refused call before it landed)
          if (!(r.e instanceof CallCancelledError) && !(s.tab && r.e !== undefined && wasNotSent(r.e))) bad(`I54 cancelled, but its callTx ended as ${r.v ? 'stored' : `${r.e?.constructor?.name}: ${String(r.e?.message).slice(0, 80)}`}`);
          if (now?.id === e!.id && !eioOn(key)) bad(`I54 cancelled, but its entry is still there (${now.phase})`);
          if (!s.tab && !c.freed) bad('I54 cancelled in its own tab, but the private state is not free');
        } else if (c.reason === 'handed-over') { if (!W.handedIds.has(e!.id)) bad('I54 "handed over", but nothing was'); }
        else if (c.reason === 'gone') { if (now?.id === e!.id) bad('I54 "gone", but the entry is there'); }
        else if (c.reason !== 'busy') bad(`I54 cancel() refused with '${c.reason}'`);
        if (!c.cancelled && r.e instanceof CallCancelledError) bad(`I54 callTx said cancelled, cancel() said ${c.reason}`);
      } else count(`I54 the call never got to ${s.point}`);
      if (r.e instanceof CallCancelledError && W.handedIds.size !== sent0) bad('I54 a cancelled call handed something over');
      heldWallet = pause.hit && s.point.startsWith('submit'); await afterCall(r, s.call); heldWallet = false; if (s.tab) { liveRuns.delete(C.run); }
      if (c?.cancelled && s.again) { // the same request again, at once: not held up by the cancelled one
        const r2 = await op(() => P.guard.callTx({ contractAddress: 'c', privateStateId: s.call.ps, ...reqOf(s.call), step: { ...s.call, node: 'ok' } }));
        if (r2.e instanceof PendingCallError && r2.e.entry?.id === e!.id) bad('I54 the next press was held up by the cancelled call'); count(`I54 pressed again after a cancel: ${r2.v ? 'stored' : r2.e?.constructor?.name}`); await afterCall(r2, { ...s.call, node: 'ok' });
      }
    } else if (s.t === 'resolve') {
      const key = keyOf('c', s.ps, sc()); const e = await rawGet(key);
      const tx = e?.txIds?.length ? W.byId.get(e.txIds[0]) : undefined;
      const landedNow = !!tx && seen(tx, 'SucceedEntirely', 'FailFallible') && !W.down && !foreignE(e!);
      const cur = W.state.get(s.ps);
      const action = s.action === 'set' ? { set: v(cur.total + 1000, `s${++W.n}`, cur.tag) } : s.action;
      if (typeof action === 'object') { W.delta.set(action.set.tag, 1000); W.parent.set(action.set.tag, cur.tag); W.humanSet.add(action.set.tag); }
      const sn = await seenFor(key, s.ps, s.seen ?? 'fresh'); const hNow = stateHash(cur);
      // I32 (가): every action, 'drop' too, only on the entry and the stored state the person saw
      const matches = !!e && e.id === sn.id && sn.storedHash === hNow;
      // I32 (나), restated from the model's chain: a call reconcile() settles by itself (landed SucceedEntirely over its
      // starting state or its candidate, with ids and a valid TTL, on this network) is not a person's decision
      const autoNow = !!e?.landed || !!e && !!tx && whole(tx) && !!e.fallibleIn?.length && seen(tx, 'FailFallible') && !!e.txIds?.length && validTtl(e.ttl) && !foreignE(e) && eraOf(e) === W.era /* I150 */ || !!e && !!tx && seen(tx, 'SucceedEntirely') && !!e.txIds?.length && validTtl(e.ttl) && !foreignE(e) && (hNow === e.nextHash ? !touchedR(e, { pastLanded: pastSeen(e) }) : hNow === e.prevHash && !passedR(e)); // I35 (S8): 'double-landing' is a person's
      // I32 (다): the person's explicit word for keeping the stored state over a landed call ('drop' only)
      const allow = s.action === 'drop' && s.allow === true;
      W.inResolve = true;
      const r = await op(() => P.guard.resolve(key, action, sn, allow ? { allowLanded: true } : undefined), s.cut ?? null);
      W.inResolve = false;
      if (!r.e && !landedNow) bad(`I11 resolve accepted while the chain shows no landing (${tx?.fate}, visible ${tx && visible(tx)})`);
      // I32: accepted only on the entry and (store / set) the stored state the person saw
      if (!r.e && !matches) bad(`I32 resolve(${s.action}) accepted on ${e ? `entry ${e.id}` : 'no entry'}, stored ${hNow.slice(0, 8)}, but the person saw ${sn.id}, ${String(sn.storedHash).slice(0, 8)}`);
      if (!r.e && autoNow) bad(`I32 resolve(${s.action}) accepted on a call reconcile() settles by itself (stored ${hNow === e!.prevHash ? "is its starting state" : 'is its candidate'})`);
      // FABLE-81654d1: a landed call's candidate that is gone after the person's decision was a person's decision then
      if (!r.e && tx && landed(tx) && s.action !== 'store' && hNow === e!.prevHash && !passedR(e!) && !W.down && !foreignE(e!) && validTtl(e!.ttl)) bad(`I32 resolve(${s.action}) discarded landed candidate ${tx.tag} although reconcile() would store it`);
      // I32 (다) / I36 (A16-U3b): a 'drop' the guard took over a call the chain shows landed (SucceedEntirely, and never
      // FailFallible: what the guard read is part of what a caught-up indexer shows) had the person's allowLanded
      if (!r.e && s.action === 'drop' && !allow && tx && seen(tx, 'SucceedEntirely') && !seen(tx, 'FailFallible')) bad(`I32 (다) resolve('drop') removed landed candidate ${tx.tag} without allowLanded`);
      const landedRefusal = r.e instanceof Error && !(r.e instanceof StaleDecisionError) && /chain shows this call landed \(SucceedEntirely\)/.test(r.e.message);
      if (landedRefusal) {
        count('resolve:drop refused (landed, no allowLanded)');
        if (s.action !== 'drop' || allow) bad(`I32 (다) refused ${s.action}${allow ? ' with allowLanded' : ''} as a landed drop`);
        if ((await rawGet(key))?.id !== e?.id) bad('I32 (다) a refused landed drop changed the journal');
      }
      if (r.e instanceof StaleDecisionError) { count(autoNow && matches ? 'resolve:stale (reconcile settles it)' : 'resolve:stale'); if (matches && !autoNow) bad('I32 StaleDecisionError although the entry and the stored state shown are current'); await staleChangedNothing('resolve', before, evFrom); }
      if (!r.e && s.seen === 'shown') count(`resolve:${s.action} on an earlier result`);
      if (!r.e && e) { W.human.add(tx?.tag ?? ''); for (const t of ancestry(cur.tag)) W.human.add(t); }
      if (r.e && (await snapshot()).s !== before.s) bad('I11 refused resolve changed the private state');
    } else if (s.t === 'intent') {
      // P-intent: a user of an accumulating contract (total += 1) who follows the README rule: a new request only after
      // wasNotSent(e), wasRefused(e) (the same journal's guard checks the refused call first) or a proven 'dropped'; otherwise only reconcile() until this private state has no open entry, then
      // the stored total says whether the intent is done (journal empty: every landed call is stored, I1).
      const target = W.intents + 1; const key = keyOf('c', 'a', sc());
      const clean = { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null };
      let done = false;
      for (let attempt = 0; !done && attempt < 12 && !W.violations.length; attempt++) {
        const c = attempt < s.tries.length ? s.tries[attempt] : clean;
        if (attempt >= s.tries.length) W.down = false;
        const r = await op(() => P.guard.callTx({ contractAddress: 'c', privateStateId: 'a', ...reqOf(c), step: c }), c.cut);
        await afterCall(r, c);
        if (r.v) { done = true; count('intent:stored'); break; }
        const proven = r.e instanceof CallNotStoredError && r.e.outcome === 'dropped';
        if (!r.crashed && (wasNotSent(r.e) || wasRefused(r.e) || proven) && !(r.e instanceof PendingCallError)) {
          count(`intent:new request after ${proven ? 'dropped' : wasRefused(r.e) ? 'wasRefused (same guard)' : 'wasNotSent'}`);
          // ACCEPTANCE-RC3 #1: some time passes, and the app's watch settles things meanwhile without the user hearing of it
          // (the START.md example has no onChange); what it settled must stop the next press if that is this very action
          if (c.gap) { W.now += c.gap.sec * 1000; if (c.gap.rec) { const w = await op(() => P.guard.reconcile()); if (w.v) { checkResults(w.v); if (w.v.some((x) => x.reason === 'refused-landed')) count('intent:the watch settled the refused call before the next press'); } if (unexpected(w.e, null)) bad(`runtime ${w.e.message}`); } }
          continue;
        }
        // I35 (S8): a refused call that was relayed and landed after the next call went is a conflict beside the slot: a
        // person keeps the stored state (which holds the intent) and accepts the refused call's candidate is gone
        const st = r.e instanceof PendingCallError ? r.e.settled : undefined;
        if (st?.entry?.refused && st.outcome === 'conflict' && st.storedHash) {
          const tag = W.byId.get(st.entry.txIds?.[0] ?? '')?.tag; if (tag) W.human.add(tag);
          const rr = await op(() => P.guard.resolve(st.key, 'drop', { id: st.entry!.id, storedHash: st.storedHash! }, { allowLanded: true }));
          if (rr.e) bad(`I35/S8 the person could not resolve the refused call's conflict: ${String(rr.e?.message).slice(0, 100)}`);
          count('intent:person drops a refused call that landed late (conflict)'); continue;
        }
        // not known (or another call is open): reconcile() only, until the entry is gone
        if (r.e instanceof RefusedCallLandedError) count('intent:RefusedCallLandedError (told: the action is done)');
        count(r.crashed ? 'intent:crashed -> reconcile' : `intent:${r.e?.constructor?.name ?? 'error'} -> reconcile`);
        W.down = false;
        if (!(await rawGet(key)) && r.e instanceof PendingCallError && r.e.settled?.outcome === 'offline') W.now += 60_000; // (what it waits for lies beside the slot: the loop below does not run, and an indexer that is behind catches up only as time goes by; FC_SEED=-71257007)
        for (let k = 0; k < 40 && (await rawGet(key)); k++) {
          if (k === 10) kill(); // a reservation of a live process (left by a failed remove, I20) goes when the app restarts
          const rr = await op(() => P.guard.reconcile()); if (rr.v) checkResults(rr.v); if (unexpected(rr.e, null)) bad(`runtime ${rr.e.message}`);
          // I35 (S8 residual): a refused call relayed before the refusal and the next call both landed: one of them is a
          // conflict, and a person keeps the stored state (which holds the intent once)
          const twice = W.txs.some((t) => t.ps === 'a' && (t as any).saidNo && landed(t));
          // ... and (S8) a 'double-landing' conflict (a refused call a later call went past landed, or a call that went
          // past one found its candidate stored): the person keeps the stored state if it is that candidate or holds the
          // intent, else stores the landed call's candidate (which does). The second is also the cost of the rule: a call
          // that went past a refused call, saved, whose remove failed, reads "already saved" as a person's
          // ACCEPTANCE-RC3 #1: this user looks at every result here: one that says the refused call landed is confirmed
          for (const x of rr.v ?? []) if ((x.reason === 'refused-landed' || x.reason === 'landed-untold') && x.entry?.landed) { const a = await op(() => P.guard.acknowledge(x.key, { id: x.entry!.id })); if (a.e) bad(`RC3#1 the user could not acknowledge: ${a.e.message}`); count(`intent:the user confirms a call that landed (${x.reason})`); for (const i of x.entry.txIds ?? []) { const t = W.byId.get(i); if (t) W.told.add(t.tag); } }
          for (const x of rr.v ?? []) if ((twice || x.reason === 'double-landing') && x.outcome === 'conflict' && x.storedHash && x.entry) {
            const tag = W.byId.get(x.entry.txIds?.[0] ?? '')?.tag; if (tag) W.human.add(tag);
            const keep = twice || x.storedHash === x.entry.nextHash || W.state.get('a').total >= target;
            if (!keep) count('intent:person stores a double-landing candidate (the stored state lacks the intent)');
            const rd = await op(() => (keep ? P.guard.resolve(x.key, 'drop', { id: x.entry!.id, storedHash: x.storedHash! }, { allowLanded: true }) : P.guard.resolve(x.key, 'store', { id: x.entry!.id, storedHash: x.storedHash! })));
            if (rd.e instanceof StaleDecisionError) count('intent:person saw a stale double landing (shown again by the next reconcile)');
            else if (rd.e) bad(`I35/S8 the person could not resolve a double landing's conflict: ${String(rd.e?.message).slice(0, 100)}`); else count('intent:person drops one of a double landing (refused call relayed)');
          }
          W.now += 60_000;
        }
        if (await rawGet(key)) { bad('P-intent: the open entry never settled'); break; }
        const total = W.state.get('a').total;
        if (total === target) { done = true; count('intent:done (seen after reconcile)'); }
        else if (total !== target - 1) bad(`P-intent: total ${total} after intent ${target}`);
      }
      if (!done && !W.violations.length) bad(`P-intent: intent ${target} not done after 12 requests`);
      W.intents = target;
    } else if (s.t === 'press') {
      // P-press (I50, holdUntold): a user who reads nothing but the answer to a press, and presses the same request until one says it is
      // done: stored, or held because it landed before. Crashes, reloads and a watch that settles things unseen lie between presses.
      W.intents++; let done = false;
      for (let attempt = 0; !done && attempt < 45 && !W.violations.length; attempt++) {
        const clean = { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null, again: 'ok', gap: { sec: 60, rec: false } };
        const c = attempt < s.tries.length ? s.tries[attempt] : clean; if (attempt >= s.tries.length) W.down = false;
        if (attempt > 20 && attempt % 10 === 0) kill(); // a reservation of a live process (left by a failed remove, I20)
        const before = new Set(W.told); const r = await op(() => P.guard.callTx({ contractAddress: 'c', privateStateId: 'a', ...reqOf({}), step: { ...c, arg: undefined, circ: undefined } }), c.cut);
        await afterCall(r, { ...c, arg: undefined, circ: undefined });
        const st = r.e instanceof PendingCallError ? r.e.settled : undefined;
        if (r.v) { done = true; count('press:stored'); }
        else if (st?.reason === 'landed-untold') { const t = W.byId.get(st.entry?.txIds?.[0] ?? ''); if (t && !before.has(t.tag)) { done = true; count('press:told it is done already (not sent)'); } else count('press:told again of an earlier wish (its entry could not be removed): pressed once more'); }
        else count(r.crashed ? 'press:crashed -> press again' : `press:${r.e?.constructor?.name}${r.e?.outcome ? ` ${r.e.outcome}` : ''} -> press again`);
        if (!done && c.gap) { W.now += c.gap.sec * 1000; if (c.gap.rec) { const w = await op(() => P.guard.reconcile()); if (w.v) { checkResults(w.v); if (w.v.some((x) => x.reason === 'landed-untold')) count('press:the watch settled it unseen before the next press'); } } }
      }
      if (!done && !W.violations.length) bad('P-press: no answer after 45 presses');
    } else if (s.t === 'ack') {
      const slot = keyOf('c', s.ps, sc()); const mark = (await inner.list()).entries.find((e) => lockKeyOf(e.key) === slot && !!e.landed) ?? (await inner.list()).entries.find((e) => lockKeyOf(e.key) === slot);
      const id = mark?.id ?? 'none'; const r = await op(() => P.guard.acknowledge(s.bySlot || !mark ? slot : mark.key, { id }));
      const unread = W.failGet.has(slot) || eioOn(mark?.key ?? slot) || corruptNow(mark?.key ?? slot) || eioOn(slot) || corruptNow(slot);
      if (mark?.landed && !unread) {
        if (r.e) bad(`RC3#1 acknowledge() refused a marker: ${String(r.e.message).slice(0, 100)}`);
        else { count('ack'); if (!r.v || r.v.entry.id !== id || (await presentIds()).has(id)) bad('RC3#1 acknowledge() did not clear the marker'); }
        for (const i of mark.txIds ?? []) { const t = W.byId.get(i); if (t) W.told.add(t.tag); }
      } else if (!unread) { // nothing to acknowledge: null when there is no such entry, refused when it is not a marker; nothing changed
        if (mark ? !r.e : r.v !== null) bad(`RC3#1 acknowledge() of ${mark ? `a ${mark.phase} entry that did not land` : 'nothing'}: ${r.v ? 'accepted' : String(r.e?.message)}`);
      }
      if (r.v && r.v.entry.id === mark?.id) for (const i of mark!.txIds ?? []) { const t = W.byId.get(i); if (t) W.told.add(t.tag); } // cleared a readable marker beside a slot that cannot be read (seed 101): told too
      const after = await snapshot(); if (after.s !== before.s || (!mark?.landed && after.j !== before.j)) bad('RC3#1 acknowledge() changed private state or another entry');
    } else if (s.t === 'restart') kill();
    else if (s.t === 'upgrade') { if (!scoped) { scoped = true; kill(); count('upgrade'); } } // the app starts passing scope (rc3 -> rc4 journal)
    else if (s.t === 'legacy') { // I29's way out for entries written without a scope: the earlier setup on account A
      const L = proc({ legacy: true }); count('legacy');
      const r = await op(() => L.guard.reconcile()); liveRuns.delete(L.run);
      if (r.v) checkResults(r.v); if (unexpected(r.e, null)) bad(`runtime ${r.e.message}`);
    }
    else if (s.t === 'failGet') { const k = keyOf('c', s.ps); if (s.on) W.failGet.add(k); else W.failGet.delete(k); }
    else if (s.t === 'account') { if (scoped) { W.acct = W.acct === 'A' ? 'B' : 'A'; kill(); count('account'); } }
    else if (s.t === 'xresolve') {
      if (scoped) {
        const key = keyOf('c', s.ps, W.acct === 'A' ? 'B' : 'A'); const e = await rawGet(key);
        const id = e?.id ?? 'none'; // the person saw this entry (the refusal checked here is I27's, not I32's)
        const r = await op(() => (s.action === 'discard' ? P.guard.discard(key, { id }) : P.guard.resolve(key, s.action, { id, storedHash: stateHash(W.state.get(s.ps)) })));
        if (e) { count('xresolve'); if (!r.e) bad(`I27 ${s.action} of another account's entry accepted`); }
        const after = await snapshot();
        if (after.s !== before.s || after.j !== before.j) bad(`I27 refused cross-account ${s.action} changed state or journal`);
      }
    }
    else if (s.t === 'reset') W.genesis = `g${++W.n}`;
    else if (s.t === 'recreate') {
      W.inst++; W.base = W.now - 5_000; W.behind = 0; W.reps = null; count('recreate (same genesis)'); // block 1 made 4 s ago
      // I14 residual ①: an entry without origin (written before I14, or by a chain reader that gives none) on a chain re-created
      // within its TTL + margin cannot be told from this instance's: the model does not hold it to I1 / I14 if it goes on
      // exactly this instance (INVARIANTS.md I14 "남은 틈"; seed 1723029664). (A call is not sent before block 1: identify(true).)
      untold.clear(); for (const e of (await inner.list()).entries) if (cannotTell(e)) { untold.set(e.id, W.inst); count('recreate: entry without origin within its TTL (I14 residual)'); }
    }
    else if (s.t === 'restore') {
      // back to the state before the current one (rebuilt exactly: same fields, same hash); what it undoes is the app's doing
      const cur = W.state.get(s.ps); const pt = W.parent.get(cur.tag);
      if (pt) { W.human.add(cur.tag); W.state.set(s.ps, v(cur.total - (W.delta.get(cur.tag) ?? 0), pt, W.parent.get(pt) ?? null)); count('restore'); }
    }
    else if (s.t === 'corrupt') {
      const key = keyOf('c', s.ps, sc());
      if (s.on && !W.corrupted.has(key) && inner.m.has(key) && (await rawGet(key))) { const raw = inner.m.get(key)!; W.corrupted.set(key, raw); inner.m.set(key, `corrupt:${raw}`); count('corrupt'); }
      else if (!s.on && W.corrupted.has(key)) { if (corruptNow(key)) { inner.m.set(key, W.corrupted.get(key)!); count('repair'); } W.corrupted.delete(key); }
    }
    else if (s.t === 'eio') { const key = keyOf('c', s.ps, sc()); if (s.on) { W.failGet.add(key); if (inner.m.has(key)) count('eio'); } else W.failGet.delete(key); }
    else if (s.t === 'external') { const cur = W.state.get(s.ps); const tag = `x${++W.n}`; W.delta.set(tag, s.delta); W.parent.set(tag, cur.tag); W.external.add(tag); W.state.set(s.ps, v(cur.total + s.delta, tag, cur.tag)); }
    else if (s.t === 'damage') {
      const key = keyOf('c', s.ps, sc()); const e = await rawGet(key);
      if (e && (e.phase === 'submitting' || e.phase === 'submitted')) {
        const d: any = { ...e };
        if (s.how === 'noIds') delete d.txIds; else if (s.how === 'nonHex') d.txIds = (e.txIds ?? ['00']).map((i) => `zz-${i}`);
        else if (s.how === 'noTtl') delete d.ttl; else if (s.how === 'noOrigin') delete d.origin; else if (s.how === 'noReq') { delete d.req; delete d.result; for (const i of e.txIds ?? []) { const t = W.byId.get(i); if (t) t.noRes = true; if (t?.req) t.req = `${t.req.split('(')[0]}(?)`; } } else d.ttl = 'not-a-date';
        await inner.put(d); count(`damage:${s.how}`); if (foreignE(d) && cannotTell(d)) untold.set(d.id, W.inst);
        // without a hex id the chain can never be asked: the model no longer holds the guard to I1 for this tx
        if (s.how === 'noIds' || s.how === 'nonHex') for (const i of e.txIds ?? []) { const tx = W.byId.get(i); if (tx) W.human.add(tx.tag); }
      }
    } else if (s.t === 'carry') {
      const key = keyOf('c', s.ps, sc()), e = await rawGet(key);
      if (e && (e.phase === 'submitting' || e.phase === 'submitted') && e.tx && !e.refused && !e.noResend && !e.landed) {
        kill(); const { tx, resent: _, ...rest } = e; await inner.put({ ...rest, phase: 'submitted', carriedTx: tx }); count('I152 carried to another device');
      }
    } else if (s.t === 'force') {
      const key = keyOf('c', s.ps, sc()); const e = await rawGet(key);
      const { id } = await seenFor(key, s.ps, s.seen ?? 'fresh');
      const r = await op(() => P.guard.discard(key, { id, force: true, reason: 'model' }));
      if (r.e instanceof StaleDecisionError) { count('force:stale'); if (e?.id === id) bad('I32 force discard: StaleDecisionError on the entry shown'); await staleChangedNothing('force discard', before, evFrom); }
      if (!r.e && e) {
        count('force');
        if (e.id !== id) bad(`I32 force discard removed entry ${e.id}, the person saw ${id}`);
        const sentE = e.phase === 'submitting' || e.phase === 'submitted';
        if (stuckReason(e) === null && !foreignE(e) && !(eraOf(e) !== W.era && sentE)) bad(`I21/I1 force discard removed an entry reconcile/resolve could settle (${e.phase})`);
        // I38 (FABLE-REVIEW-G must-fix 3): an entry only its era keeps goes by force only once chain time is past TTL + margin
        // (the guard's answer time is at most W.now: the indexer may lag, never lead)
        if (stuckReason(e) === null && !foreignE(e) && sentE && eraOf(e) !== W.era) { count('force:cross-era'); if (!(W.now > Date.parse(e.ttl!) + MARGIN)) bad(`I38 force discard of a cross-era entry before chain time passed its TTL + margin (it can still land)`); }
        for (const i of e.txIds ?? []) { const tx = W.byId.get(i); if (tx) W.human.add(tx.tag); }
      }
      if (r.e && e && !(await rawGet(key))) bad('refused force discard removed the entry');
    } else if (s.t === 'discard') {
      const key = keyOf('c', s.ps, sc()); const e = await rawGet(key); const wasCorrupt = corruptNow(key) ? decode<JournalEntry>(W.corrupted.get(key)!) : null;
      const id = s.seen === 'none' ? undefined : (await seenFor(key, s.ps, s.seen ?? 'fresh')).id;
      const r = await op(() => P.guard.discard(key, id === undefined ? undefined : { id }));
      if (r.e instanceof StaleDecisionError) { count('discard:stale'); if (e && e.id === id) bad('I32 discard: StaleDecisionError on the entry shown'); await staleChangedNothing('discard', before, evFrom); }
      if (!r.e && wasCorrupt && !inner.m.has(key)) { count('discard:unreadable'); W.corrupted.delete(key); for (const i of wasCorrupt.txIds ?? []) { const tx = W.byId.get(i); if (tx) W.human.add(tx.tag); } }
      if (!r.e && e) { if (!foreignE(e)) bad('I14 discard removed a this-network entry'); else if (!(e.network && e.network !== W.genesis)) count('discard:another instance (same genesis)'); if (e.id !== id) bad(`I32 discard removed readable entry ${e.id}, the person saw ${id ?? 'no id'}`); for (const i of e.txIds ?? []) { const tx = W.byId.get(i); if (tx) W.human.add(tx.tag); } }
    }
    await quiet();
    // I7: a step that ran with the indexer down changes neither private state nor any submitted entry.
    if (downAll && W.down && ['reconcile', 'reconcile2', 'resolve', 'call', 'race', 'discard', 'force'].includes(s.t)) {
      const after = await snapshot();
      const sub = (x: string) => JSON.parse(x).filter((r: any) => r[1] === 'submitting' || r[1] === 'submitted');
      if (after.s !== before.s || JSON.stringify(sub(after.j)) !== JSON.stringify(sub(before.j))) bad(`I7 step ${s.t} changed state or submitted entries while the indexer was down`);
    }
    // I35 (ACCEPTANCE-RC3-R2 CE1): an entry is marked `refused` (and so may stop a later call as "refused, but landed") only when
    // the caller of this very call was told so
    for (const id of W.newRefused) if (!W.toldRefused.has(id)) bad(`I35 (CE1) entry ${id} was marked refused in step ${s.t}, but no caller was told "refused"`);
    // I29: a scoped guard never removes an entry written without a scope; only the guard without scope ('legacy') does.
    if (s.t !== 'legacy') { const now = await presentIds(); for (const id of unscopedBefore) if (!now.has(id)) bad(`I29 step ${s.t}: a scoped guard removed an entry written without a scope`); }
    // I14: foreign entries leave only through discard().
    if (s.t !== 'discard' && s.t !== 'force') { const now = await presentIds(); for (const id of foreignBefore) if (!now.has(id)) bad('I14 a foreign-network entry was removed without discard()'); }
    // I22: events report durable facts only.
    for (const ev of events.slice(evFrom)) {
      if (ev.kind === 'journal' || ev.kind === 'submitted') {
        const cur = await rawGet(ev.entry.key);
        if (cur && cur.id === ev.entry.id && RANK[cur.phase] < RANK[ev.kind === 'journal' ? 'built' : 'submitted']) bad(`I22 '${ev.kind}' event before the journal held it`);
      }
    }
    await checkAll(s.t);
    if (W.violations.length) break;
  }
  // I24 drain: indexer back, everyone gone, chain time far past every TTL. Only foreign, undecidable and conflict may remain.
  if (!W.violations.length) {
    W.down = false; W.now += 3 * H; if (W.reps) { W.reps = null; W.behind = 0; } // (the balancer has let go of the ones that were behind)
    // the disk recovers (EIO) and unreadable entries are repaired (the right password); then every entry must settle
    W.failGet.clear(); for (const k of [...W.corrupted.keys()]) { if (corruptNow(k)) inner.m.set(k, W.corrupted.get(k)!); W.corrupted.delete(k); }
    // I27: each account drains its own entries (the other's are foreign to it); I29: entries written without a scope are
    // drained by the earlier setup (a guard without scope on account A, the only account that ran without scope).
    const drainers: (() => { guard: typeof P.guard; scope?: string; done?: () => void })[] = scoped
      ? [() => { W.acct = 'A'; kill(); return { guard: P.guard, scope: 'A' }; }, () => { W.acct = 'B'; kill(); return { guard: P.guard, scope: 'B' }; },
         () => { const L = proc({ legacy: true }); return { guard: L.guard, done: () => liveRuns.delete(L.run) }; }]
      : [() => { kill(); return { guard: P.guard }; }];
    for (const drainer of drainers) {
      const d = drainer();
      const r1 = await op(() => d.guard.reconcile()); const r2 = await op(() => d.guard.reconcile()); d.done?.();
      if (r1.e || r2.e) bad(`drain reconcile threw ${String(r1.e ?? r2.e)}`);
      const stuckIds = new Set((await inner.list()).entries.filter((e) => stuckReason(e) !== null).map((e) => e.id)); // damaged: outside I24
      for (const x of r2.v ?? []) if (!['foreign', 'undecidable', 'conflict'].includes(x.outcome) && !stuckIds.has(x.entry?.id) && !((x.reason === 'refused-landed' || x.reason === 'landed-untold') && x.entry?.landed)) bad(`I24 drain: entry left as ${x.outcome}: ${x.detail}`);
      for (const x of r2.v ?? []) if (x.outcome === 'foreign' && x.entry?.scope === d.scope && x.entry && !foreignE(x.entry)) bad(`I24 drain: own-account entry left foreign: ${x.detail}`);
    }
    await checkAll('drain');
    // I21 drain: every entry left has a way out: discard (foreign), discard with force (stuck), resolve (landed).
    const cleared = new Set<string>(); // ids whose marker was acknowledged: that clears the call's second copy too (R4, clearMark)
    for (const e of (await inner.list()).entries) {
      if (cleared.has(e.id) && (await inner.get(e.key).catch(() => null)) === null) continue;
      // the way out of an account's entry is that account's guard; of an entry without scope, the guard without scope (I29)
      let g = P.guard; let done = () => {};
      if (scoped && e.scope === undefined) { const L = proc({ legacy: true }); g = L.guard; done = () => liveRuns.delete(L.run); }
      else if (e.scope !== undefined && e.scope !== sc()) { W.acct = e.scope; kill(); g = P.guard; }
      const tag = (e.txIds ?? []).map((i) => W.byId.get(i)?.tag).find(Boolean);
      const id = e.id; const storedHash = stateHash(W.stores.get(e.scope ?? 'A')!.get(e.privateStateId)); // the drainer is shown each entry and its stored state (I32)
      const crossEra = eraOf(e) !== W.era && (e.phase === 'submitting' || e.phase === 'submitted'); // I37: force is its way out
      const way = e.landed ? () => g.acknowledge(e.key, { id }) // ACCEPTANCE-RC3 #1
        : foreignE(e) ? () => g.discard(e.key, { id }).catch((err) => { if ((stuckReason(e) !== null || crossEra) && /only discard\(key, \{ force: true, reason \}\) removes it/.test(err.message)) { count(stuckReason(e) !== null ? 'drain:force (another instance, but the entry has no origin and no ids to tell by)' : 'drain:force (another instance and era, but the entry has no origin to tell by)'); return g.discard(e.key, { id, force: true, reason: 'drain' }); } throw err; })
        : stuckReason(e) !== null || crossEra ? () => g.discard(e.key, { id, force: true, reason: 'drain' }).catch((err) => { if (/use resolve/.test(err.message)) return g.resolve(e.key, 'drop', { id, storedHash }, { allowLanded: true }); throw err; })
        : () => g.resolve(e.key, 'drop', { id, storedHash }, { allowLanded: true }); // the drainer accepts losing a landed candidate (I32 다)
      if (tag) W.human.add(tag);
      const r = await op(way as () => Promise<unknown>); done();
      if (e.landed && !r.e) cleared.add(id);
      if (r.e) bad(`I21 drain: no way out for a ${e.phase} entry (${stuckReason(e) ?? 'settleable'}): ${String(r.e?.message ?? r.e).slice(0, 120)}`);
    }
    if ((await inner.list()).entries.length) bad('I21 drain: entries left after discard / force / resolve');
  }
  // P-press: N wishes -> N landed calls; one more only where the process died between clearing the entry and showing the result
  if (steps.some((s) => s.t === 'press') && !W.violations.length) {
    const onChain = W.txs.filter((t) => t.ps === 'a' && landed(t)).length; const total = W.stores.get('A')!.get('a').total;
    if (onChain < W.intents || onChain > W.intents + W.window || total !== onChain) bad(`P-press: ${W.intents} wishes, ${onChain} landed on chain (${W.window} answers lost with a dying process), device total ${total}`);
    else count(onChain > W.intents ? 'P-press window: done twice, the process died between clearing the entry and showing the result' : `P-press ok (${W.intents} wishes)`);
  }
  // P-intent: N intents -> exactly N landed calls on the chain, the device's total N, the journal empty
  else if (intents && !W.violations.length) {
    const onChain = W.txs.filter((t) => t.ps === 'a' && landed(t)).length; const total = W.stores.get('A')!.get('a').total;
    // I35 (S8, the residual named in INVARIANTS.md I35): a wallet that relayed the bytes and then said Rejected, and the
    // relayed tx landed only after the next call's last look (the chain did not show it then): both landed. Never silent:
    // the refused call's candidate was kept and went to a person (conflict; the drain above resolved it). Counted apart.
    // S8: each extra landing is a relayed refused call's, and at least as many landed calls went to a person (one or both
    // of a pair: 'double-landing' can show both)
    const relayed = W.txs.filter((t) => t.ps === 'a' && (t as any).saidNo && landed(t)).length;
    const shown = W.txs.filter((t) => t.ps === 'a' && landed(t) && W.human.has(t.tag)).length;
    const extra = onChain - W.intents;
    if (extra > 0) count('P-intent: a refused call relayed before the refusal landed after the next call went (both landed, shown to a person)');
    if (extra < 0 || extra > relayed || shown < extra || total !== W.intents || (await inner.list()).entries.length) bad(`P-intent: ${W.intents} intents, ${onChain} landed on chain (${relayed} refused-but-relayed, ${shown} shown to a person), device total ${total}, ${(await inner.list()).entries.length} journal entries`);
    else count(`P-intent ok (${W.intents} intents)`);
  }
  if (W.violations.length) throw new Error(`${W.violations.join('\n')}\n--- log ---\n${W.log.join('\n')}`);
}

// Fixed scenarios always run first: the indexer is catching up while a tx that landed is past TTL + margin. A tx lands
// 100 s after submit (TTL 300 s); the indexer restarts 900 s behind and gains 500 s per request; reconcile at TTL + 150 s.
// R1 reads the head at submit + 50 s, R2's lookups see submit + 50 s (tx not indexed yet: empty) while R2's block field
// is at submit + 550 s, past TTL + margin. Taking the time from the lookup request (the pre-fix single request) drops it.
const landedCall = { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 100, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: null };
const CATCHUP_EXAMPLES: [boolean, Step[]][] = [
  [false, [landedCall, { t: 'catchup', behindSec: 900, stepSec: 500 }, { t: 'nearTtl', sec: 150 }, { t: 'reconcile', cut: null }]],
  [false, [landedCall, { t: 'catchup', behindSec: 700, stepSec: 600 }, { t: 'nearTtl', sec: 130 }, { t: 'reconcile', cut: null }]],
  // one jump covers the whole gap: the pre-fix single request saw "empty" (lookup at submit - 550 s) next to a block time
  // of submit + 450 s, past TTL + margin, and dropped the landed tx
  [false, [landedCall, { t: 'catchup', behindSec: 1000, stepSec: 1000 }, { t: 'nearTtl', sec: 150 }, { t: 'reconcile', cut: null }]],
  // I250 (F31): the same with several indexers behind one address: the head of one that is up, the empty answer of one that catches up while it answers
  // (one reconcile() each, and 48 of them: which one answers what is the scenario's own dice, and the bad order is one of 32)
  ...Array.from({ length: 48 }, (_, n) => [false, [landedCall, { t: 'nearTtl', sec: 150 }, { t: 'replicas', n, reps: [{ behindSec: 0, stepSec: 0 }, { behindSec: 900 + 100 * (n % 9), stepSec: 1800 }] }, { t: 'reconcile', cut: null }]] as [boolean, Step[]]),
  // the same, but the network is reset while the process lives: the landed tx's entry must stay (foreign), never be dropped
  [false, [{ ...landedCall, landSec: 0, lagSec: 60 }, { t: 'reset' }, { t: 'nearTtl', sec: 600 }, { t: 'reconcile', cut: null }]],
  // B1 (devnet 2026-12-21): the same, but the network is re-created with the SAME genesis: the entry stays (foreign)
  [false, [{ ...landedCall, landSec: 0, lagSec: 60 }, { t: 'recreate' }, { t: 'nearTtl', sec: 600 }, { t: 'reconcile', cut: null }]],
  // F1: the wallet refuses at submit: not sent, nothing left in the slot, the next call goes out at once
  [false, [{ ...landedCall, node: 'refused' }, { ...landedCall, ps: 'a' }]],
];
const t0 = performance.now();
const ACCOUNT_EXAMPLES: [boolean, Step[], boolean, boolean][] = [
  // the A11 reproduction: A's call lands, A's process dies before the save, the wallet switches to B (same journal,
  // same initial states), B reconciles. rc3 saved A's candidate into B's store and deleted A's entry.
  [false, [{ ...landedCall, landSec: 0, cut: { kind: 'crash', point: 'observe', nth: 1 } }, { t: 'account' }, { t: 'reconcile', cut: null }, { t: 'xresolve', ps: 'a', action: 'drop' }, { t: 'account' }, { t: 'reconcile', cut: null }], true, false],
  // I28 (Astra 4fbb9c4 counterexample 1): the wallet switches to B WHILE A's call settles, one store object following the
  // wallet + scopeNow. While the chain is asked: foreign, nothing written; inside the decision read (psget 3: after the
  // build's two reads): foreign; inside the write: B's store gets the value (documented gap), InvariantError('I28'), A's
  // entry kept; right after the write: I28, entry kept. Each time back on A, reconcile stores it in A once.
  ...(['observe', 'psget', 'set:before', 'set:after'] as const).map((point): [boolean, Step[], boolean, boolean] => [false, [
    { ...landedCall, landSec: 0, sw: { point, nth: point === 'psget' ? 3 : 1 } }, { t: 'reconcile', cut: null }, { t: 'account' }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }], true, false]),
  // the same switch with stores bound to their account (no scopeNow): A's guard keeps writing A's store, stored at once
  [false, [{ ...landedCall, landSec: 0, sw: { point: 'observe', nth: 1 } }, { t: 'reconcile', cut: null }, { t: 'account' }, { t: 'reconcile', cut: null }], true, true],
];
// Fable F4 recommendation 8 (upgrade, mixed): an unscoped (rc3) guard's call lands and its process dies before the save;
// the app restarts passing scope. The scoped guard's calls on that pair are refused while the legacy entry is there,
// also while reading it fails (EIO: fail closed, must-fix 1); its reconcile settles the legacy entry; then calls go on.
// I29 (0.1.1): the scoped guard's reconcile leaves the legacy entry alone (foreign, the store untouched; checked after every
// step by the I8/I1 model checks and the 'I6/I27' call check); the earlier setup (a guard without scope on account A,
// step 'legacy') settles it, then scoped calls on that pair go on.
const UPGRADE_EXAMPLES: [boolean, Step[], boolean, boolean?][] = [
  [false, [{ ...landedCall, landSec: 0, cut: { kind: 'crash', point: 'observe', nth: 1 } }, { t: 'upgrade' },
    { t: 'failGet', ps: 'a', on: true }, { ...landedCall, landSec: 0 }, { t: 'failGet', ps: 'a', on: false },
    { ...landedCall, landSec: 0 }, { t: 'call', ps: 'b', delta: 2, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: null },
    { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }, { t: 'legacy' }, { ...landedCall, landSec: 0 }], false],
  // the same, and the legacy entry still pending (not landed yet) when the scoped guard starts
  [false, [{ ...landedCall, landSec: 30, cut: { kind: 'crash', point: 'observe', nth: 1 } }, { t: 'upgrade' }, { ...landedCall, landSec: 0 },
    { t: 'advance', sec: 60 }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }, { t: 'legacy' }, { ...landedCall, landSec: 0 }], false],
  // upgrade -> account switch -> reconcile: account B's scoped guard sees A's legacy entry as foreign (B's store untouched,
  // A's entry kept); back on A the legacy guard settles it into A's store
  [false, [{ ...landedCall, landSec: 0, cut: { kind: 'crash', point: 'observe', nth: 1 } }, { t: 'upgrade' }, { t: 'account' },
    { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }, { t: 'account' }, { t: 'reconcile', cut: null }, { t: 'legacy' }, { ...landedCall, landSec: 0 }], false],
];
// I32 (Sol 1-4 and repro C): the person decides on what an EARLIER reconcile() showed. Sol: a conflict is shown for e1, the
// person drops it in another tab, a new call e2 takes the slot; the old dialog's 'store' / 'drop' must be refused (before
// 0.1.1 it wrote e1's candidate over the state and deleted e2's entry). C: same entry, the stored state changed after the
// dialog was shown; 'store' / { set } must be refused, the fresh reconcile's result then goes through.
const crashedCall = { ...landedCall, landSec: 0, cut: { kind: 'crash', point: 'observe', nth: 1 } };
const I32_EXAMPLES: [boolean, Step[], boolean, boolean][] = [
  [false, [crashedCall, { t: 'external', ps: 'a', delta: 5 }, { t: 'reconcile', cut: null }, { t: 'resolve', ps: 'a', action: 'drop', seen: 'shown', allow: true },
    crashedCall, { t: 'resolve', ps: 'a', action: 'store', seen: 'shown' }, { t: 'resolve', ps: 'a', action: 'set', seen: 'shown' }, { t: 'resolve', ps: 'a', action: 'drop', seen: 'shown', allow: true },
    { t: 'discard', ps: 'a', seen: 'shown' }, { t: 'reconcile', cut: null }], false, false],
  [false, [crashedCall, { t: 'external', ps: 'a', delta: 5 }, { t: 'reconcile', cut: null }, { t: 'external', ps: 'a', delta: 7 },
    { t: 'resolve', ps: 'a', action: 'store', seen: 'shown' }, { t: 'resolve', ps: 'a', action: 'set', seen: 'shown' }, { t: 'reconcile', cut: null }, { t: 'resolve', ps: 'a', action: 'store', seen: 'shown' }], false, false],
];
// 0.1.1-rc1 (A9, FABLE-81654d1). Stale drop: a conflict is shown over an external write, the app restores the state the
// call began from, the old dialog's drop must be refused (it passed on the id alone and the candidate was lost); then
// reconcile() stores it. The same over FailFallible (undecidable): the stored state changes after it was shown, the old
// drop is refused, a drop on the fresh result goes through. A made-up seen on a call reconcile() stores by itself.
// Unreadable (corrupted) and EIO entries: blocked, nothing changed, settled once repaired; discard(key) removes an
// unreadable one. A switch while proving (store following the wallet + scopeNow, and stores bound to their account).
const partialCrashed = { ...crashedCall, fate: 'partial' };
const callStep231 = { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: true, multiId: false, node: 'ok', cut: null, sw: null, circ: 'x', patch: true, again: 'ok' };
const A9_EXAMPLES: [boolean, Step[], boolean, boolean][] = [
  // I231 (FC_SEED=11): the lock is taken over while the wallet is asked for its account, right before the patched state is written
  [false, [{ ...callStep231, arg: 'yes' }, { t: 'carry', ps: 'a' }, { ...callStep231, arg: 'yes', cut: { kind: 'lose', point: 'scopeNow', nth: 2 } }, { t: 'reconcileA', point: 'observe', nth: 1 }], true, false],
  [false, [crashedCall, { t: 'external', ps: 'a', delta: 5 }, { t: 'reconcile', cut: null }, { t: 'restore', ps: 'a' }, { t: 'resolve', ps: 'a', action: 'drop', seen: 'shown', allow: true }, { t: 'reconcile', cut: null }], false, false],
  [false, [partialCrashed, { t: 'reconcile', cut: null }, { t: 'external', ps: 'a', delta: 3 }, { t: 'resolve', ps: 'a', action: 'drop', seen: 'shown' }, { t: 'reconcile', cut: null }, { t: 'resolve', ps: 'a', action: 'drop', seen: 'shown' }], false, false],
  [false, [crashedCall, { t: 'resolve', ps: 'a', action: 'drop', seen: 'fresh', allow: true }, { t: 'resolve', ps: 'a', action: 'set', seen: 'fresh' }, { t: 'reconcile', cut: null }], false, false],
  [false, [crashedCall, { t: 'corrupt', ps: 'a', on: true }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }, { t: 'resolve', ps: 'a', action: 'drop', seen: 'fresh', allow: true }, { t: 'corrupt', ps: 'a', on: false }, { t: 'reconcile', cut: null }], false, false],
  // I32 (다) / I36 (A16-U3b): a landed call over an outside write (an early migration): conflict. 'drop' without allowLanded
  // is refused (nothing changed); 'store' on the same result goes through; then a 'drop' with allowLanded on a new conflict.
  [false, [crashedCall, { t: 'external', ps: 'a', delta: 5 }, { t: 'reconcile', cut: null }, { t: 'resolve', ps: 'a', action: 'drop', seen: 'shown', allow: false },
    { t: 'resolve', ps: 'a', action: 'store', seen: 'shown' }, crashedCall, { t: 'external', ps: 'a', delta: 2 }, { t: 'reconcile', cut: null },
    { t: 'resolve', ps: 'a', action: 'drop', seen: 'shown', allow: false }, { t: 'resolve', ps: 'a', action: 'drop', seen: 'shown', allow: true }, { t: 'reconcile', cut: null }], false, false],
  [false, [crashedCall, { t: 'corrupt', ps: 'a', on: true }, { t: 'discard', ps: 'a', seen: 'none' }, { ...landedCall, landSec: 0 }], false, false],
  [false, [crashedCall, { t: 'eio', ps: 'a', on: true }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }, { t: 'discard', ps: 'a', seen: 'none' }, { t: 'eio', ps: 'a', on: false }, { t: 'reconcile', cut: null }], false, false],
  [false, [{ ...landedCall, landSec: 0, sw: { point: 'prove', nth: 1 } }, { t: 'reconcile', cut: null }, { t: 'account' }, { ...landedCall, landSec: 0 }, { t: 'reconcile', cut: null }], true, false],
  [false, [{ ...landedCall, landSec: 0, sw: { point: 'prove', nth: 1 } }, { t: 'reconcile', cut: null }, { t: 'account' }, { t: 'reconcile', cut: null }], true, true],
  [false, [{ ...landedCall, landSec: 0, sw: { point: 'put:submitting:after', nth: 1 } }, { t: 'reconcile', cut: null }, { t: 'account' }, { t: 'reconcile', cut: null }], true, false],
];
// 0.1.1 B bundle. B1: the next call settles a landed leftover first (stored) and goes on; the lock lost right after that
// settle (no new entry); a leftover still pending blocks the call until it lands. reconcile({ signal }) aborted while the
// first of two entries is settled. B8 (I37): a landed call's process dies, the app upgrades its era with an indexer that
// cannot see the old era's txs: past TTL + margin it is kept (undecidable), never dropped; the next call is blocked; with
// an indexer that sees it, it is stored across eras. B7: open() + the app's own submit, settled by reconcile; open() cut
// right after its create (a 'submitting' entry never sent: dropped after TTL + margin).
const openStep = { t: 'open', ps: 'a', delta: 3, fate: 'land', landSec: 0, lagSec: 0, ttlSec: 300, node: 'ok', cut: null };
const silentCall = { ...landedCall, landSec: 0, node: 'silent', again: 'ok' };
const B_EXAMPLES: [boolean, Step[], boolean, boolean][] = [
  // I54: cancelled while it is built, proved, balanced and right before the 'submitting' write, from its own tab and another one; too late right after it;
  // beside a refused call that is still open; the same request pressed at once after it
  ...CANCEL_POINTS.flatMap((point) => [true, false].flatMap((tab) => [null, 0, 3].map((ticks): [boolean, Step[], boolean, boolean] => [false, [{ t: 'cancel', call: { ...landedCall, landSec: 0 }, point, tab, ticks, again: true }, { t: 'reconcile', cut: null }], false, false]))),
  [true, [{ ...landedCall, node: 'refused' }, { t: 'cancel', call: { ...landedCall, arg: 'no', landSec: 0 }, point: 'inspect', tab: true, ticks: null, again: true }, { t: 'reconcile', cut: null }], false, false],
  // I49 (ACCEPTANCE-RC3-R2 N1): the wallet never answers: landed at once (stored without it), in 20 s (pending, then stored by the
  // next pass), or never sent; it answers in the end, before and after the entry was settled; two tabs, and a second press
  [false, [silentCall, { ...silentCall, landSec: 20 }, { t: 'answer', how: 'refused', during: false }, { t: 'answer', how: 'refused', during: false }, { t: 'advance', sec: 30 }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }], false, false],
  [false, [{ ...silentCall, node: 'silentLost', again: 'silentLost' }, { t: 'answer', how: 'otherId', during: true }, { t: 'reconcile', cut: null }, { t: 'answer', how: 'refused', during: false }, { t: 'reconcile', cut: null }], false, false],
  [false, [{ t: 'tabs', call: { ...silentCall, landSec: 5 }, press: true, how: 'refused' }, { t: 'tabs', call: silentCall, press: true, how: null }, { t: 'tabs', call: { ...silentCall, landSec: 5 }, press: false, how: 'ok' }], false, false],
  // I35 (CE1): the wallet's service worker died after it relayed, then it is locked: the send again is refused. Only "do not
  // send again": the call lands, is stored, and the next wanted call is not stopped as "refused, but landed"
  [false, [{ ...landedCall, landSec: 60, node: 'arrivedErr', again: 'refused' }, { t: 'reconcile', cut: null }, { t: 'advance', sec: 90 }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }], false, false],
  // I152: never left the device it was made on, carried to another one: not by itself, not by another request; the same request sends it on
  ...[true, false].map((hold) => [false, [{ ...landedCall, landSec: 5, ttlSec: 600, arg: 'yes', circ: 'x', node: 'lost' }, { t: 'carry', ps: 'a' }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0, arg: 'no', circ: 'x' }, { ...landedCall, landSec: 0, arg: 'yes', circ: 'x' }, { t: 'reconcile', cut: null }], false, false, hold] as any),
  // I47 (independent review 2026-12-23): refused late, or on its send again, and then something else is pressed: passed over, its bytes do
  // not go; it was relayed after all and lands later (double-landing); the same request pressed: its own bytes go on; not comparable: held
  ...([['no', 'x'], ['yes', 'y'], ['yes', 'x'], ['?', 'x']] as const).flatMap(([arg, circ]) => [true, false].map((late): [boolean, Step[], boolean, boolean] => [late,
    [{ t: 'refusedThen', x: { ...landedCall, landSec: 900, ttlSec: 600, arg: 'yes', circ: 'x', node: late ? 'silentLost' : 'lost' }, late, sec: 5, restart: arg === 'no', rec: true, y: { ...landedCall, landSec: 0, arg, circ } }, { t: 'reconcile', cut: null }], false, false])),
  [false, [{ t: 'refusedThen', x: { ...landedCall, landSec: 60, ttlSec: 600, arg: 'yes', circ: 'x', node: 'silent' }, late: true, sec: 0, restart: false, rec: false, y: { ...landedCall, landSec: 0, arg: 'no', circ: 'x' } }, { t: 'advance', sec: 90 }, { t: 'reconcile', cut: null }], false, false],
  // I174 (double send): the wallet had X, then refused to send it once more; Y went past it; X is pressed again while X can still land. Y
  // landed (held), never lands and is refused aside too, or was cut off before it went (X's own bytes go again); the page dies on the way back
  ...([['ok', null], ['refused', null], ['relayRefused', null], ['reject', null], ['ok', 'remove:before'], ['reject', 'create:after'], ['refused', 'remove:before'], ['refused', 'put:submitting:before']] as const).flatMap(([node, die]) => [true, false].flatMap((rec) => [true, false].map((win): [boolean, Step[], boolean, boolean] => [win,
    [{ ...landedCall, landSec: 300, ttlSec: 600, arg: 'yes', circ: 'x', node: 'arrivedErr', again: 'refused' }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: rec ? 0 : 20, ttlSec: 600, arg: 'no', circ: 'x', node }, { t: 'advance', sec: 45 }, ...(rec ? [{ t: 'reconcile', cut: null }] : []),
      { ...landedCall, landSec: 0, arg: 'yes', circ: 'x', cut: die ? { kind: 'crash', point: die, nth: 1 } : null }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0, arg: 'yes', circ: 'x' }, { t: 'advance', sec: 400 }, { t: 'reconcile', cut: null }], false, false]))),
  [false, [{ ...landedCall, landSec: 300, ttlSec: 600, arg: '?', circ: 'x', node: 'silent' }, { t: 'answer', how: 'refused', during: false }, { ...landedCall, landSec: 0, arg: 'yes', circ: 'y' }, { ...landedCall, landSec: 0, arg: 'yes', circ: 'x' }, { t: 'advance', sec: 400 }, { t: 'reconcile', cut: null }], false, false],
  // I174 / I35: X is refused at once; the page dies while Y moves it aside (two copies of X); X pressed again: the wallet takes its bytes from
  // the slot, and refuses them the time after; Y goes past it, X is pressed once more: the older copy aside must not speak for it
  ...[true, false].map((win): [boolean, Step[], boolean, boolean] => [win, [{ ...landedCall, landSec: 300, ttlSec: 600, arg: 'yes', circ: 'x', node: 'refused', again: 'thenRefused' }, { ...landedCall, landSec: 0, arg: 'no', circ: 'x', cut: { kind: 'crash', point: 'remove:before', nth: 1 } },
    { ...landedCall, landSec: 0, arg: 'yes', circ: 'x' }, { t: 'advance', sec: 5 }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0, arg: 'no', circ: 'x' }, { t: 'advance', sec: 45 }, { ...landedCall, landSec: 0, arg: 'yes', circ: 'x' }, { t: 'advance', sec: 400 }, { t: 'reconcile', cut: null }], false, false]),
  // I260 (seed -2071165698, 2,394 runs on d194acf): one request that landed twice untold: aside (another request passed it) and in the slot
  // (carried here from another device). The next press of it named the newest only, and both markers went
  [false, [{ t: 'open', ps: 'b', delta: 1, fate: 'land', landSec: 0, lagSec: 0, ttlSec: 30, node: 'ok', cut: null, arg: 'no', re: 'none' }, { ...landedCall, ps: 'b', landSec: 0, arg: 'yes', circ: 'x' },
    { t: 'open', ps: 'b', delta: 1, fate: 'land', landSec: 0, lagSec: 0, ttlSec: 30, node: 'ok', cut: null, arg: 'no', re: 'none', era: 'v10' }, { t: 'reconcile', cut: null }, { ...landedCall, ps: 'b', landSec: 0, arg: 'no', circ: 'x' }] as unknown as Step[], false, false],
  // I47 (seed -2071165698, 23,820 runs on 2fd4685): the wallet refuses a send again while a call and a reconcile() run at once: the guard hears it 1.7 s
  // later on the shared clock and journals that time, which only waits longer (the model had demanded the wallet's own)
  [false, [{ ...landedCall, landSec: 0, lagSec: 60, ttlSec: 30, arg: 'yes', circ: 'x', again: 'thenRefused' },
    { t: 'refusedThen', x: { ...landedCall, ps: 'b', landSec: 0, ttlSec: 30, noTtl: true, arg: 'yes', circ: 'x', again: 'ok' }, late: true, sec: 0, restart: false, rec: false, y: { ...landedCall, landSec: 0, lagSec: 1, ttlSec: 30, arg: 'yes', circ: 'y', again: 'thenRefused' } },
    { ...landedCall, landSec: 0, ttlSec: 30, noTtl: true, arg: 'yes', circ: 'x', again: 'ok' }, { ...landedCall, ps: 'b', landSec: 0, ttlSec: 30, noTtl: true, arg: 'yes', circ: 'x', again: 'ok' },
    { t: 'race', call: { ...landedCall, landSec: 0, ttlSec: 30, noTtl: true, arg: 'yes', circ: 'x', again: 'ok' } }, { ...landedCall, landSec: 0, ttlSec: 30, noTtl: true, arg: 'yes', circ: 'y', again: 'ok' }] as unknown as Step[], true, false],
  // I14 residual ①: an entry without origin on a re-created network, and again re-created after its TTL + margin
  [false, [{ ...crashedCall, lagSec: 60 }, { t: 'damage', ps: 'a', how: 'noOrigin' }, { t: 'recreate' }, { t: 'nearTtl', sec: 200 }, { t: 'reconcile', cut: null }], false, false],
  [false, [{ ...crashedCall, lagSec: 60 }, { t: 'damage', ps: 'a', how: 'noOrigin' }, { t: 'recreate' }, { t: 'nearTtl', sec: 200 }, { t: 'recreate' }, { t: 'reconcile', cut: null }], false, false],
  [false, [crashedCall, { ...landedCall, landSec: 0 }], false, false],
  [false, [crashedCall, { ...landedCall, landSec: 0, cut: { kind: 'lose', point: 'remove:after', nth: 1 } }, { ...landedCall, landSec: 0 }], false, false],
  [false, [{ ...crashedCall, landSec: 200 }, { ...landedCall, landSec: 0 }, { t: 'advance', sec: 250 }, { ...landedCall, landSec: 0 }], false, false],
  [false, [crashedCall, { ...crashedCall, ps: 'b' }, { t: 'reconcileA', point: 'observe', nth: 1 }, { t: 'reconcile', cut: null }], false, false],
  [false, [crashedCall, { ...crashedCall, ps: 'b' }, { t: 'reconcileA', point: 'set:before', nth: 1 }, { ...landedCall, landSec: 0, ps: 'b' }], false, false],
  [false, [crashedCall, { t: 'era', blind: true }, { t: 'nearTtl', sec: 600 }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }], false, false],
  [false, [crashedCall, { t: 'era', blind: false }, { t: 'nearTtl', sec: 600 }, { t: 'reconcile', cut: null }, { ...landedCall, landSec: 0 }], false, false],
  [false, [{ ...crashedCall, fate: 'never' }, { t: 'era', blind: true }, { t: 'nearTtl', sec: 600 }, { t: 'reconcile', cut: null }, { t: 'force', ps: 'a', seen: 'fresh' }, { ...landedCall, landSec: 0 }], false, false],
  [false, [openStep, { t: 'reconcile', cut: null }, { ...openStep, node: 'lost' }, { ...landedCall, landSec: 0 }, { t: 'reconcile', cut: null }], false, false],
  [false, [{ ...openStep, cut: { kind: 'crash', point: 'create:after', nth: 1 } }, { t: 'nearTtl', sec: 600 }, { t: 'reconcile', cut: null }, openStep], false, false],
  [false, [crashedCall, openStep, { t: 'reconcile', cut: null }], true, false],
  // FABLE-REVIEW-G. must-fix 1: another tx under the same id while the first is still pending (never "opened: false");
  // must-fix 2: a carried 'submitted' open without its base (refused); must-fix 3: force on an entry only its era keeps,
  // BEFORE TTL + margin (refused; it lands later and is stored); carried entries of a given era (I37: never dropped);
  // B1 (R10, seed 101): stopped while an earlier result is settled once more (I32: X's marker beside it was only just told of)
  [false, [{ t: 'refusedThen', x: { ...landedCall, landSec: 0, ttlSec: 30, noTtl: true, arg: 'yes', circ: 'x', node: 'ok' }, late: true, sec: 200, restart: false, rec: false, y: { ...landedCall, landSec: -1, ttlSec: 30, arg: 'yes', circ: 'y' } }, { t: 'damage', ps: 'a', how: 'noIds' }, { t: 'reconcileA', point: 'psget', nth: 2 }], false, true],
  // must-fix 4 is the reconcileA examples above (the entry not reached: journal 'unknown').
  [false, [{ ...openStep, landSec: 200, re: 'other' }, { t: 'advance', sec: 250 }, { t: 'reconcile', cut: null }], false, false],
  [false, [{ ...openStep, re: 'same' }, { ...openStep, landSec: 200, re: 'bare' }, { t: 'reconcile', cut: null }], false, false],
  [false, [{ ...crashedCall, landSec: 200 }, { t: 'era', blind: false }, { t: 'force', ps: 'a', seen: 'fresh' }, { t: 'advance', sec: 250 }, { t: 'reconcile', cut: null }], false, false],
  [false, [{ ...openStep, fate: 'never', era: 'v10' }, { t: 'nearTtl', sec: 600 }, { t: 'reconcile', cut: null }, { t: 'force', ps: 'a', seen: 'fresh' }, { ...openStep, era: 'v9', re: 'same' }], false, false],
  // I14 (found by this model, seed 874114412): on a re-created chain the indexer falls back to block 0 (re-syncing). No
  // block 1 is no proof of another instance: force discard removed an entry of THIS instance that reconcile() could settle
  [false, [{ t: 'recreate' }, { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: { kind: 'lose', point: 'observe', nth: 1 }, sw: null }, { t: 'catchup', behindSec: 60, stepSec: 30 }, { t: 'force', ps: 'a', seen: 'shown' }, { t: 'reconcileA', point: 'observe', nth: 1 }], false, true],
  // I35 residual (S8, found by FC_RUNS=30000 seed -545204372): a refused call relayed and landed, then the indexer
  // restarts 91 s behind. The next call's looks (slot settle, the last one right before its bytes go) are answered from
  // snapshots before that landing, so it goes: both land, and one of them is a conflict for a person (counted, not hidden)
  [false, [{ t: 'call', ps: 'b', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null },
    { t: 'catchup', behindSec: 91, stepSec: 30 },
    { t: 'call', ps: 'b', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null }] as Step[], false, true],
  // I32/I35 (S8, found by FC_RUNS=30000 seed 1719129635): a refused call relayed and landed is moved aside; the next call
  // lands FailFallible. One reconcile() settles both: the slot's undecidable showed the stored state, then the side entry
  // stored over it (a stale storedHash). Now the earlier result of that private state is settled once more
  [false, [{ t: 'call', ps: 'b', delta: 1, fate: 'land', againSec: 1, landSec: -1, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null },
    { t: 'call', ps: 'b', delta: 1, fate: 'partial', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null },
    { t: 'advance', sec: 100 }, { t: 'reconcile', cut: null, sw: null },
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 60, ttlSec: 30, noTtl: true, multiId: false, node: 'ok', cut: null, sw: null }] as Step[], false, true],
  // I21 drain (the model's, not the guard's; also on 980147d, seed 1106979758): an entry journaled while the re-synced indexer
  // gave no block 1 carries no origin; damaged (no ids), then the chain is made again: the guard cannot tell it is another
  // instance's and asks for force, which is its way out
  [false, [{ t: 'recreate' }, { t: 'catchup', behindSec: 60, stepSec: 30 }, { t: 'call', ps: 'b', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: { kind: 'lose', point: 'set:before', nth: 1 }, sw: null }, { t: 'damage', ps: 'b', how: 'noIds' }, { t: 'recreate' }] as Step[], false, true],
  // I21 drain (the model's too; also on 980147d, seed -1488843016): the same without damage, but the ledger era changed before
  // the chain was made again: the guard sees an entry of another era (I37) and asks for force
  [false, [{ t: 'recreate' }, { t: 'catchup', behindSec: 60, stepSec: 30 }, { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: null, sw: { point: 'observe', nth: 1 } }, { t: 'era', blind: false }, { t: 'recreate' }] as Step[], true, false],
  // I20 (ACCEPTANCE-RC3 #2, found by FC_RUNS=30000 seed -599068399): a refused call lands while the next one holds its
  // bytes, and the store does not keep its state (I5): the held call ends and must leave no reservation
  [true, [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 1, ttlSec: 30, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null },
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: { kind: 'fail', point: 'set:noop', nth: 1 }, sw: null }] as Step[], false, true],
  // the same for open() (R4, found by seed 911484218): it threw I5 but left its own 'submitting' entry
  [true, [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 1, ttlSec: 30, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null },
    { t: 'open', ps: 'a', delta: 1, fate: 'land', landSec: 0, lagSec: 0, ttlSec: 30, node: 'ok', cut: { kind: 'fail', point: 'set:noop', nth: 1 }, re: 'none', era: undefined }] as Step[], false, true],
  // I35 (R4, found by FC_RUNS=20000 seed 303): the page dies while a refused call is moved aside (two copies of it), then it
  // lands: acknowledge() must clear both markers
  [false, [{ t: 'call', ps: 'b', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 60, ttlSec: 30, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null },
    { t: 'call', ps: 'b', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 60, ttlSec: 30, noTtl: true, multiId: false, node: 'ok', cut: { kind: 'crash', point: 'remove:before', nth: 1 }, sw: null },
    { t: 'nearTtl', sec: 30 }, { t: 'reconcile2' }, { t: 'ack', ps: 'b', bySlot: false }] as Step[], false, true],
  // the same two copies, the side one passed another refused call: a marker in the slot and a conflict aside, one
  // acknowledge() clears both (seed -2066163740)
  [false, [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: -1, lagSec: 60, ttlSec: 30, noTtl: false, multiId: false, node: 'refused', cut: null, sw: null },
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 1, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null },
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: true, multiId: false, node: 'ok', cut: { kind: 'fail', point: 'remove:before', nth: 1 }, sw: null }] as Step[], false, true],
];
// M1 (seed 41270002): refused late; the same request pressed again: its bytes were handed over once more and refused again; the chain then showed them without any effect, so the
// guard dropped them (named as `earlier`) and the new transaction of the same press landed. One effect on chain, and 'stored' is right
const M1_CALL = { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null, arg: 'yes', circ: 'x', patch: true, again: 'ok' };
const M1_EXAMPLES = [[false, [{ t: 'refusedThen', late: true, sec: 0, restart: false, rec: false, x: { ...M1_CALL, fate: 'empty', noTtl: true, arg: '#d' }, y: { ...M1_CALL, lagSec: 60, noTtl: true, patch: false, cut: { kind: 'fail', point: 'hold', nth: 1 } }, z: M1_CALL },
  { t: 'cancel', call: { ...M1_CALL, landSec: -1 }, point: 'build', tab: false, ticks: null, again: false }], false, true],
  // I596 (seed 1501627555): X was refused, the next call went past it; that one's entry is damaged (no ids), and then X is dropped and taken off its list (I582): the rewrite leaves it as damaged as it was
  [false, [{ t: 'refusedThen', x: { ...M1_CALL, ps: 'b', noTtl: true }, late: false, sec: 0, restart: false, rec: false, y: { ...M1_CALL, fate: 'failThenLand', arg: '#d' }, z: undefined }, { t: 'damage', ps: 'b', how: 'noIds' }, { t: 'restore', ps: 'a' }], false, true],
  // I870 (seed 308937890): X was refused, a page died with nothing of its next request journaled, X is pressed again, and the journal folder is gone at the write that would send X on: nothing goes, and 'kept' would be untrue
  [true, [{ ...M1_CALL, ps: 'b', lagSec: 60, arg: '#d', again: 'refused' }, { t: 'refusedThen', x: { ...M1_CALL, ps: 'b', noTtl: true, arg: '#d' }, late: false, sec: 0, restart: false, rec: false, y: { ...M1_CALL, noTtl: true, cut: { kind: 'crash', point: 'hold', nth: 1 } }, z: { ...M1_CALL, noTtl: true, cut: { kind: 'fail', point: 'put:submitted:wipe', nth: 1 } } }], false, true],
  // I887 (FC_SEED=8714 FC_RUNS=15000): a refused call was relayed and landed, and open() took its marker away while the same request was on its way: that press is told of a refused call that landed
  [false, [{ ...M1_CALL, node: 'relayRefused' }, { t: 'open', ps: 'a', delta: 1, fate: 'land', landSec: 0, lagSec: 0, ttlSec: 30, node: 'ok', cut: null, arg: undefined, re: 'none', era: undefined }, { t: 'carryThen', x: { ...M1_CALL, noTtl: true }, sec: 0, rec: false, y: { ...M1_CALL, noTtl: true } }, { t: 'answer', how: 'ok', during: false }], false, true],
  // I570 (FC_SEED=11 FC_RUNS=4000): its landing was told by its own press, and only its entry was left; reconcile() was stopped while it looked at that entry, and promised a 'settled' event
  [false, [{ ...M1_CALL, cut: { kind: 'fail', point: 'remove:before', nth: 1 } }, { t: 'reconcileA', point: 'get', nth: 1 }], false, true]] as unknown as [boolean, Step[], boolean, boolean][];
await fc.assert(fc.asyncProperty(fc.boolean(), fc.array(stepA, { minLength: 1, maxLength: 30 }), fc.integer({ min: 0, max: 2 }).map((x) => x !== 0), fc.integer({ min: 0, max: 3 }).map((x) => x === 0), fc.boolean(), (f, st, sc, pn, h) => scenario(f, st, sc, pn, false, h)), // (fast-check passes a context as a 5th argument)
  { numRuns: runs(3000), seed, examples: [...M1_EXAMPLES, ...CATCHUP_EXAMPLES.map(([f, st]) => [f, st, false, false] as [boolean, Step[], boolean, boolean]), ...ACCOUNT_EXAMPLES, ...I32_EXAMPLES, ...A9_EXAMPLES, ...B_EXAMPLES, ...UPGRADE_EXAMPLES.map(([f, st, sc]) => [f, st, sc, false] as [boolean, Step[], boolean, boolean])].flatMap((x) => [false, true].map((h) => [...x, h] as [boolean, Step[], boolean, boolean, boolean])) });
console.log(`ok model: ${runs(3000)} random scenarios (cut at random points, chain lands/never/fails/partial/fail-then-lands/lags/down/catches up, wallet retry 1010, reconcile/resolve/discard/restart/reset, damaged entries + force discard, account switches over one journal (scope, I27) in 2 of 3, also DURING calls (I28: a store following the wallet + scopeNow, or stores bound to their account in 1 of 4); ${CATCHUP_EXAMPLES.length} fixed catch-up/genesis + ${ACCOUNT_EXAMPLES.length} account-switch + ${UPGRADE_EXAMPLES.length} upgrade (legacy unscoped entry, then scoped guard) + ${I32_EXAMPLES.length} stale-decision (I32) + ${A9_EXAMPLES.length} rc1 (stale drop, made-up seen, unreadable / EIO entry, switch while proving) + ${B_EXAMPLES.length} B-bundle (callTx settles the slot first, reconcile aborted mid-way, era upgrade with a blind indexer, open()) scenarios first; resolve / discard on what an earlier result showed (I32, drop included); the cross-process lock taken over mid-operation (I34); clean-up failures (I30 I31, removed: true); account switches while proving (I28-1b); restores of the stored state; unreadable and EIO journal entries (I33); B1 callTx / open() settle the slot's earlier entry, reconcile({ signal }) aborted mid-way; B7 open() + the app's own submit; B8 ledger-era upgrades, the indexer blind to the other era (I37)), invariants held after every step, every leftover entry had a way out (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
console.log(`   seen: ${[...stats].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);

// P-intent (FABLE-8229cb2 W1 9, Astra's first goal "one retry never runs finished work again"): an accumulating contract
// (total += 1) and a user who follows the README rule only (a new request after wasNotSent(e) or a proven 'dropped',
// otherwise reconcile() until the entry is gone, then read the total). Calls are cut at random points (crash, injected
// failure, lock taken over), the node refuses / loses / retries, the chain lands / never / fails / fails then lands, the
// indexer goes down, the app restarts. After N intents: exactly N calls landed, the device total is N, the journal is empty.
// (a journal folder deleted mid-call, F2, loses the entry: the user cannot follow any rule then; the model counts it as damage, not here)
const gapA = fc.option(fc.record({ sec: fc.constantFrom(0, 1, 30, 200, 900), rec: fc.boolean() }), { nil: null });
const intentTryA = fc.tuple(callA, gapA).map(([c, gap]) => ({ ...c, gap, ps: 'a', delta: 1, sw: null, fate: c.fate === 'partial' ? ('land' as Fate) : c.fate, cut: c.cut?.point === 'put:submitted:wipe' ? null : c.cut })); // FailFallible goes to a person (resolve), not to this user
const intentStepA = fc.oneof(
  { weight: 6, arbitrary: fc.record({ t: fc.constant('intent' as const), tries: fc.array(intentTryA, { maxLength: 4 }) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('advance' as const), sec: fc.integer({ min: 1, max: 900 }) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('indexer' as const), down: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('restart' as const) }) },
);
stats.clear();
const t1 = performance.now();
// S8 (passedBy / passedRefused): found with FC_RUNS=300 / 3000 / 30000 while adding 'double-landing'. ① a relayed refused call and
// the next call (its remove failed after the save) both went to a person (seed 1370079937); ② a call that went past a
// truly refused call, saved, remove failed: its "already saved" is a person's, who keeps the stored state (seed 1290668723)
const S8_INTENT_EXAMPLES: [boolean, Step[]][] = [
  // I31 (R4, seed 712): the second copy of a refused call cannot be removed when the next press is told: what is said about
  // the slot's own entry stays true of the slot
  [false, [{ t: 'intent', tries: [
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: -1, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null, gap: null },
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: true, multiId: false, node: 'ok', cut: { kind: 'fail', point: 'remove:before', nth: 1 }, sw: null, gap: { sec: 900, rec: true } },
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: true, multiId: false, node: 'ok', cut: { kind: 'fail', point: 'remove:before', nth: 1 }, sw: null, gap: null }] },
    { t: 'advance', sec: 1 }] as unknown as Step[]],
  [false, [{ t: 'intent', tries: [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: -1, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null },
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: { kind: 'fail', point: 'remove:before', nth: 2 }, sw: null }] }, { t: 'restart' }] as Step[]],
  [false, [{ t: 'intent', tries: [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'refused', cut: null, sw: null },
    { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: { kind: 'fail', point: 'remove:before', nth: 2 }, sw: null }] }, { t: 'intent', tries: [] }] as Step[]],
  // ③ a refused call past its TTL + margin, settled dropped by the next call but its remove failed: the next call goes
  //    beside it unmarked, which is right (it can no longer land; FC_RUNS=30000, seed -1141068286)
  [false, [{ t: 'intent', tries: [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'refused', cut: null, sw: null }] }, { t: 'advance', sec: 151 },
    { t: 'intent', tries: [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 30, noTtl: false, multiId: false, node: 'ok', cut: { kind: 'fail', point: 'remove:before', nth: 1 }, sw: null }] }, { t: 'intent', tries: [] }] as Step[]],
  // ACCEPTANCE-RC3 #2: relayed, "refused", on chain 6 s later and visible 14 s after that (the devnet's numbers); pressed again
  // at once, after 10 s, after a restart (the process that saw the refusal is gone), and with the indexer down in between
  [true, [{ t: 'intent', tries: [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 6, lagSec: 14, ttlSec: 300, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null }, { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null }] }] as Step[]],
  [true, [{ t: 'intent', tries: [{ ...{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 6, lagSec: 14, ttlSec: 300, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null }, gap: { sec: 10, rec: true } }, { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null }] }] as Step[]],
  [true, [{ t: 'intent', tries: [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 6, lagSec: 14, ttlSec: 300, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null }, { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: { kind: 'crash', point: 'hold', nth: 2 }, sw: null }, { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null }] }] as Step[]],
  [true, [{ t: 'intent', tries: [{ t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'refused', cut: null, sw: null }, { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 6, lagSec: 14, ttlSec: 300, noTtl: false, multiId: false, node: 'relayRefused', cut: null, sw: null }, { t: 'call', ps: 'a', delta: 1, fate: 'land', againSec: 1, landSec: 0, lagSec: 0, ttlSec: 300, noTtl: false, multiId: false, node: 'ok', cut: null, sw: null }] }, { t: 'intent', tries: [] }] as Step[]],
  // FC_SEED=-71257007: the refused one lies beside the slot, and the indexer that would tell of it is behind
  [false, [{"t":"intent","tries":[{"t":"call","ps":"a","delta":1,"fate":"land","againSec":1,"landSec":0,"lagSec":0,"ttlSec":389,"noTtl":false,"multiId":false,"node":"refused","cut":null,"sw":null,"arg":"yes","circ":"x","patch":true,"again":"ok","gap":{"sec":0,"rec":false}},{"t":"call","ps":"a","delta":1,"fate":"failThenLand","againSec":241,"landSec":0,"lagSec":0,"ttlSec":240,"noTtl":false,"multiId":false,"node":"ok","cut":null,"sw":null,"arg":"yes","circ":"x","patch":true,"again":"ok","gap":null}]},{"t":"intent","tries":[{"t":"call","ps":"a","delta":1,"fate":"land","againSec":1,"landSec":-1,"lagSec":60,"ttlSec":30,"noTtl":false,"multiId":false,"node":"relayRefused","cut":null,"sw":null,"arg":"yes","circ":"x","patch":true,"again":"ok","gap":null},{"t":"call","ps":"a","delta":1,"fate":"land","againSec":1,"landSec":0,"lagSec":0,"ttlSec":30,"noTtl":true,"multiId":false,"node":"ok","cut":{"kind":"crash","point":"build","nth":1},"sw":null,"arg":"yes","circ":"x","patch":true,"again":"ok","gap":null}]},{"t":"intent","tries":[]}] as Step[]],
];
// I170: the same scenes by someone who presses the very same request (known arguments): the refused transaction itself goes again
const I170_EXAMPLES = S8_INTENT_EXAMPLES.map(([f, st]) => [f, st.map((x) => ((x as any).tries ? { ...x, tries: (x as any).tries.map((t: any) => ({ ...t, arg: 'yes', circ: 'x', again: 'ok' })) } : x))] as (typeof S8_INTENT_EXAMPLES)[number]);
await fc.assert(fc.asyncProperty(fc.boolean(), fc.array(intentStepA, { minLength: 1, maxLength: 8 }), fc.boolean(), (f, st, h) => scenario(f, st, false, false, true, h)),
  { numRuns: runs(1000), seed, examples: [...S8_INTENT_EXAMPLES, ...I170_EXAMPLES].flatMap(([f, st]) => [false, true].map((h) => [f, st, h] as [boolean, Step[], boolean])) });
console.log(`ok P-intent: ${runs(1000)} users of an accumulating contract who ask again only after wasNotSent(e), wasRefused(e) or 'dropped' (else reconcile()): N intents -> N landed on chain = device total N, journal empty (${((performance.now() - t1) / 1000).toFixed(1)} s)`);
console.log(`   seen: ${[...stats].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);

// P-press (I50): what holdUntold (the start path) is for. Users who only press, and stop when a press says it is done. Without it the
// same users do it twice after every reload that hid a landing (the 'without' count below: the check is not vacuous).
// (no refusals at the first hand-over: a person who is told "refused" is S8's and RC3 #1's)
const pressTryA = fc.tuple(callA, gapA).map(([c, gap]) => ({ ...c, gap, ps: 'a', delta: 1, sw: null, fate: c.fate === 'partial' ? ('land' as Fate) : c.fate, node: c.node === 'refused' ? 'lost' : c.node === 'relayRefused' ? 'arrivedErr' : c.node, cut: c.cut?.point === 'put:submitted:wipe' ? null : c.cut }));
const pressStepA = fc.oneof(
  { weight: 6, arbitrary: fc.record({ t: fc.constant('press' as const), tries: fc.array(pressTryA, { maxLength: 4 }) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('advance' as const), sec: fc.integer({ min: 1, max: 900 }) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('reconcile' as const), cut: cutA, sw: fc.constant(null) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('restart' as const) }) },
);
stats.clear();
const t2 = performance.now();
const reloaded = { ...landedCall, landSec: 0, cut: { kind: 'crash', point: 'observe', nth: 1 }, arg: 'yes', circ: 'x', again: 'ok' };
await fc.assert(fc.asyncProperty(fc.array(pressStepA, { minLength: 1, maxLength: 8 }), (st) => scenario(false, st, false, false, true, true)),
  { numRuns: runs(1000), seed, examples: [[[{ t: 'press', tries: [{ ...reloaded, gap: { sec: 60, rec: true } }] }, { t: 'press', tries: [{ ...reloaded, gap: { sec: 0, rec: false } }] }, { t: 'press', tries: [] }] as Step[]]] });
console.log(`ok P-press (I50): ${runs(1000)} users who press the same request until a press says it is done, across crashes, reloads and a watch nobody looks at: N wishes -> N landed on chain (one more only where the process died between clearing the entry and showing the result) (${((performance.now() - t2) / 1000).toFixed(1)} s)`);
console.log(`   seen: ${[...stats].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
const without = await scenario(false, [{ t: 'press', tries: [{ ...reloaded, gap: { sec: 60, rec: true } }] }] as Step[], false, false, true, false).then(() => 'held', (e) => String(e.message));
assert.match(without, /P-press: 1 wishes, 2 landed on chain/); console.log('ok P-press is not vacuous: the same press after the same reload lands twice without holdUntold');

// P-plain (I56): people who use a contract without private state: several requests side by side, from two tabs, over reloads, crashes at any
// step, a silent, broken or refusing wallet, late landings and cancels. Checked: nobody waits for another request; each wish lands exactly
// once if the person presses until told; the private-state store is never asked; no argument leaves the guard; the journal ends empty.
type PlainAct = { t: 'press'; many: { arg: string; circ: string; wallet: 'ok' | 'silent' | 'down' | 'lost' | 'refuse' | 'relayRefused'; lag: number; die: string | null; cancel: boolean }[]; tab: number } | { t: 'advance'; sec: number } | { t: 'reconcile'; tab: number } | { t: 'ack'; tab: number } | { t: 'reload'; tab: number };
const DIE_POINTS = ['build', 'prove', 'create', 'put:built', 'put:submitting', 'submit', 'after-submit', 'observe'];
const plainPressA = fc.record({ arg: fc.constantFrom('a', 'b', 'c'), circ: fc.constantFrom('post', 'like'), wallet: fc.constantFrom('ok', 'ok', 'silent', 'down', 'lost', 'refuse', 'relayRefused'), lag: fc.constantFrom(0, 0, 30, 200), die: fc.option(fc.constantFrom(...DIE_POINTS), { nil: null, freq: 2 }), cancel: fc.boolean() });
const plainActA = fc.oneof(
  { weight: 6, arbitrary: fc.record({ t: fc.constant('press' as const), many: fc.uniqueArray(plainPressA, { minLength: 1, maxLength: 4, selector: (x) => `${x.circ}(${x.arg})` }), tab: fc.nat(1) }) },
  { weight: 2, arbitrary: fc.record({ t: fc.constant('advance' as const), sec: fc.constantFrom(10, 60, 300, 900) }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('reconcile' as const), tab: fc.nat(1) }) },
  { weight: 1, arbitrary: fc.record({ t: fc.constant('ack' as const), tab: fc.nat(1) }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('reload' as const), tab: fc.nat(1) }) });
async function plainWorld(acts: PlainAct[], tagged: boolean, hold = true) {
  const SECRET = 'ARG-private-', J = new MemoryJournalStore(); let now = T0, n = 0, runs0 = 0, asked = 0; const bad = (m: string): never => { throw new Error(`P-plain: ${m}`); };
  const lands = new Map<string, { at: number; req: string }>(), wishes = new Map<string, number>(), dump: unknown[] = []; const never = () => new Promise<never>(() => {});
  const locks = new Map<string, number>(); const alive = new Set<number>();
  const page = () => { // one tab: its own run; dead: nothing it still does reaches anything
    const run = ++runs0, cleared = new Set<string>(); alive.add(run); const plan = new Map<string, any>(); const owner = { pid: run, host: 'h', run: `r${run}` };
    const step = async (at: string, x?: any) => { if (!alive.has(run)) await never(); if (x?.die === at) { die(); await never(); } };
    const die = () => { alive.delete(run); for (const [k, r] of [...locks]) if (r === run) locks.delete(k); };
    const planOf = (e: any) => [...plan.values()].find((x) => x.id === e.id) ?? [...plan.values()].find((x) => !x.id && x.circ === e.circuitId && (x.id = e.id));
    const journal: any = { get: async (k: string) => { await step('get'); return J.get(k); }, list: async () => { await step('list'); return J.list(); }, remove: async (k: string, id?: string) => { await step('remove'); const e = await J.get(k); if (e?.id === id) for (const t of e?.txIds ?? []) if (lands.has(t)) cleared.add(lands.get(t)!.req); return J.remove(k, id); },
      create: async (e: any) => { await step('create'); const r = await J.create(e); await step('create', planOf(e)); return r; }, put: async (e: any) => { await step('put'); await J.put(e); await step(`put:${e.phase}`, planOf(e)); }, ...(tagged ? { tag: async (t: string) => J.tag(t) } : {}) };
    const liveness: Liveness = { me: () => owner, alive: (o) => alive.has(o.pid), async withLock(k, fn) { if (!alive.has(run)) return never(); if (locks.has(k)) return BUSY; locks.set(k, run); try { return await fn(); } finally { if (locks.get(k) === run) locks.delete(k); } } };
    const store = () => { asked++; throw new Error('the private-state store was asked'); };
    const g = createGuardCore({ privateStateProvider: { get: store, set: store, forContract: store, checkNetwork: store }, midnightProvider: { submitTx: async (f: any) => {
      const x = f.x; await step('submit', x); if (x.wallet === 'refuse') throw Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' });
      if (x.wallet !== 'lost') lands.set(f.id, { at: now + (x.wallet === 'relayRefused' ? 0 : x.lag * 1000), req: x.req }); await step('after-submit', x);
      if (x.wallet === 'relayRefused') throw Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); if (x.wallet === 'silent') return never(); if (x.wallet !== 'ok') throw new Error('socket hang up'); return f.id;
    } } } as any, { journal, liveness, waitMs: 0, pollMs: 1, refusedSettleMs: 0, stallMs: 0, holdUntold: hold, scope: 'acct', onEvent: (e) => { dump.push(e); },
      chain: { genesis: async () => { await step('id'); return 'g'; }, observe: async (ids: string[]) => { await step('observe', [...plan.values()].find((x) => x.tx && ids.includes(x.tx))); const id = ids.find((i) => lands.has(i) && lands.get(i)!.at <= now); return { time: new Date(now), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
      sdk: { createUnprovenCallTx: async (_p: any, o: any) => { if ('privateStateId' in o) bad('privateStateId reached the SDK'); const x = plan.get(`${o.circuitId}(${o.args[0]})`); await step('build', x); x.tx = `ab${(n++).toString(16).padStart(6, '0')}`; return { private: { result: n, nextPrivateState: undefined, unprovenTx: { id: x.tx, ttl: now + 300_000, x } } }; },
        submitTxAsync: async (p: any, o: any) => { await step('prove', o.unprovenTx.x); if (o.unprovenTx.x.gate) await o.unprovenTx.x.gate; return p.midnightProvider.submitTx(o.unprovenTx); }, inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) } as any });
    /** What p comes to, or undefined once this page is dead. */
    const orDead = <T>(p: Promise<T>): Promise<T | undefined> => { let over = false; const end = () => { over = true; }; p.then(end, end); return Promise.race([p, (async () => { while (alive.has(run) && !over) await new Promise((q) => setImmediate(q)); return over ? p : undefined; })()]); };
    return { g, plan, die, orDead, cleared, get dead() { return !alive.has(run); } };
  };
  const tabs = [page(), page()]; const tab = (i: number) => { if (tabs[i].dead) tabs[i] = page(); return tabs[i]; };
  const unheard = new Map<string, number>(); const wanted = new Set<string>(); // requests a person has pressed and was not told about yet
  const tell = (req: string) => { if (wanted.delete(req)) wishes.set(req, (wishes.get(req) ?? 0) + 1); };
  async function press(i: number, many: any[]) {
    const p = tab(i); const before = (await J.list()).entries; for (const x of p.plan.values()) if (!x.busy) p.plan.delete(x.req);
    const done = many.map(async (m) => {
      const req = `${m.circ}(${SECRET}${m.arg})`; const x = { ...m, req, busy: true, gate: undefined as any }; p.plan.set(req, x); wanted.add(req);
      let open!: () => void; if (m.cancel && !m.die) x.gate = new Promise<void>((r) => { open = r; });
      const call = p.g.callTx({ contractAddress: 'c', circuitId: m.circ, args: [SECRET + m.arg] } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      if (x.gate) { let e: any; for (let k = 0; k < 40 && !e; k++) { await new Promise((q) => setImmediate(q)); e = (await J.list()).entries.find((y) => y.phase === 'built' && y.id === x.id); }
        if (e) { const c = await p.orDead(p.g.cancel(e.key, { id: e.id })); if (c && !c.cancelled) bad(`cancel: ${c.reason}`); count('cancelled'); } open(); }
      const r = await p.orDead(call); x.busy = false; if (!r) { count('the page died'); if (p.cleared.has(req)) unheard.set(req, (unheard.get(req) ?? 0) + 1); return; } // (I50: its entry was cleared, and the page died before it could say so)
      dump.push(r.e, r.v); const how = r.v ? 'stored' : r.e.constructor.name; count(how);
      // nobody waits for another request: refused only by an entry of this very request (or, without tag(), of its circuit)
      if (r.e instanceof PendingCallError && tagged && !before.some((e) => e.circuitId === m.circ && sameRequest(e, requestOf(m.circ, [SECRET + m.arg])) === true)) bad(`${req} was held although nothing of it was open: ${r.e.message}`);
      if (r.e instanceof InvariantError) throw r.e; if (r.v || (r.e instanceof PendingCallError && r.e.settled?.outcome === 'stored' && r.e.settled.sameRequest !== false)) tell(req); else if (r.e instanceof RefusedCallLandedError && r.e.settled?.outcome === 'stored') tell(lands.get(r.e.settled.entry!.txIds![0])!.req);
      else if (!(r.e instanceof PendingCallError || r.e instanceof CallNotStoredError || r.e instanceof WalletRefusedError || r.e instanceof CallCancelledError)) throw r.e;
    });
    await Promise.all(done);
  }
  for (const a of acts) {
    if (a.t === 'press') await press(a.tab, a.many); else if (a.t === 'advance') now += a.sec * 1000; else if (a.t === 'reload') { tab(a.tab).die(); } 
    else { for (const x of tab(a.tab).plan.values()) x.die = null; const rs = await tab(a.tab).g.reconcile(); dump.push(rs); if (a.t === 'ack') for (const x of rs) if (x.reason === 'landed-untold' || x.reason === 'refused-landed') { const e = await J.get(x.key); await tab(a.tab).g.acknowledge(x.key, { id: x.entry!.id }); count('acknowledged'); for (const q of [...wanted]) { const [c, y] = [q.split('(')[0], q.slice(q.indexOf('(') + 1, -1)]; if (e && sameRequest(e, requestOf(c, [y])) === true) tell(q); } } }
  }
  // everyone who still waits presses until told; time goes on
  for (let k = 0; wanted.size && k < 12; k++) { now += 400_000; for (const q of [...wanted]) { await tabs[0].die(); await press(0, [{ arg: q.slice(q.indexOf('(') + 1 + SECRET.length, -1), circ: q.split('(')[0], wallet: 'ok', lag: 0, die: null, cancel: false }]); } }
  now += 1_000_000; for (const x of tab(1).plan.values()) x.die = null; if (wanted.size) bad(`never told: ${[...wanted]}`); await tab(1).g.reconcile(); const left = (await J.list()).entries; if (left.length) bad(`left in the journal: ${left.map((e) => `${e.phase} ${e.landed ?? ''}`)}`);
  const landed = new Map<string, number>(); for (const l of lands.values()) landed.set(l.req, (landed.get(l.req) ?? 0) + 1);
  for (const [q, w] of wishes) if ((landed.get(q) ?? 0) < w || (landed.get(q) ?? 0) > w + (unheard.get(q) ?? 0)) bad(`${w} wishes for ${q}, ${landed.get(q) ?? 0} landed`); for (const q of landed.keys()) if (!wishes.has(q)) bad(`${q} landed unwished`);
  if (asked) bad(`the private-state store was asked ${asked} times`); if (inspect(dump, { depth: 12, maxStringLength: null, maxArrayLength: null }).includes(SECRET)) bad('an argument left the guard');
}
stats.clear(); const t3 = performance.now();
const cutPlain = (arg: string, wallet = 'silent'): any => ({ arg, circ: 'post', wallet, lag: 30, die: null, cancel: false });
await fc.assert(fc.asyncProperty(fc.array(plainActA, { minLength: 1, maxLength: 8 }), fc.boolean(), (acts, tagged) => plainWorld(acts as PlainAct[], tagged)), { numRuns: runs(1000), seed,
  examples: [[[{ t: 'press', many: [cutPlain('a'), cutPlain('b', 'down'), cutPlain('c', 'ok')], tab: 0 }, { t: 'advance', sec: 60 }, { t: 'reconcile', tab: 1 }, { t: 'press', many: [cutPlain('a', 'ok')], tab: 1 }], true]] as any });
console.log(`ok P-plain (I56): ${runs(1000)} worlds of requests without private state, side by side in two tabs: each wish landed once, no request waited for another, the private-state store never asked, the journal empty (${((performance.now() - t3) / 1000).toFixed(1)} s)`);
console.log(`   seen: ${[...stats].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
const plainWithout = await plainWorld([{ t: 'press', many: [cutPlain('a')], tab: 0 }, { t: 'advance', sec: 60 }, { t: 'reconcile', tab: 1 }], true, false).then(() => 'held', (e) => String(e.message));
assert.match(plainWithout, /1 wishes for .*, 2 landed/); console.log('ok P-plain is not vacuous: without holdUntold the same presses land twice');
process.exit(0); // (a page that died waits for its chain reader still, and asks once more every 20 s: I343. The time in here stands still, so it would for ever)
