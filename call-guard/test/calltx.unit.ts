// callTx() flow with a fake SDK and fake chain: every exception path. node test/calltx.unit.ts
import assert from 'node:assert/strict';
import { hostname } from 'node:os';
import { createCallGuard as createCallGuard0, MemoryJournalStore, PendingCallError, CallNotStoredError, keyOf, stateHash, wasNotSent, wasRefused, NotSentError, InvariantError, JournalValueError, JournalUnreadableError, CoinConflictError, WalletRefusedError, RefusedCallLandedError, isNodeRejection, sideKey, type GuardEvent, type SettleResult } from '../src/index.ts';
import { JournalOwnershipError } from '../src/core/types.ts';
import { decode } from '../src/core/codec.ts';
import { createGuardCore as createGuardCore0, loadSdk } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { FakeNet, makeDevice, pendingCall, backupOf, doImport, rowOf, sk, A1 } from './portable.fixture.ts';
const createGuardCore: typeof createGuardCore0 = (p, o) => createGuardCore0(p, { holdUntold: false, ...o }); // what this file tests is not I50 (told.unit.ts, invariants.prop.ts)
const createCallGuard: typeof createCallGuard0 = (p, o) => createCallGuard0(p, { holdUntold: false, ...o }); // what this file tests is not I50 (told.unit.ts, invariants.prop.ts)

const TTL = Date.parse('2026-12-19T13:00:00Z');
let chainNow = new Date('2026-12-19T12:00:00Z');
const store = new Map<string, any>();
const chain = new Map<string, any>();
let nodeBehaviour: 'accept' | 'reject' | 'transport' | 'retry1010' | 'failEntirely' = 'accept';
let landOnSubmit = true; let n = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const providers: any = {
  privateStateProvider: { forContract: () => ({ get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: unknown) => { store.set(k, v); } }) },
  midnightProvider: { submitTx: async (f: any) => {
    if (nodeBehaviour === 'reject') throw new Error('1010: Invalid Transaction: Custom error: 239');
    if (nodeBehaviour === 'retry1010') { chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 98 }); throw new Error('1010: Invalid Transaction: Custom error: 170'); } // a wallet that retried: the first send landed
    if (nodeBehaviour === 'failEntirely') { chain.set(f.id, { status: 'FailEntirely', blockHeight: 8 }); return f.id; }
    if (nodeBehaviour === 'transport') { if (landOnSubmit) chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 99 }); throw new Error('socket hang up ECONNRESET'); }
    if (landOnSubmit) chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 7 });
    return f.id;
  } },
};
const sdk = {
  createUnprovenCallTx: async (_p: any, o: any) => { await sleep(20); if (o.args?.[0] === 'boom') throw new Error('witness threw'); const cur = store.get('ps') ?? { total: 0n };
    // the candidate state carries marker bytes: I25 checks they never leave the guard through an event or an error
    return { private: { nextPrivateState: { total: cur.total + BigInt(o.args?.[0] ?? 1), secret: 'CANDIDATE-SECRET', sk: new Uint8Array([0xde, 0xad, 0xbe, 0xef]) },
      result: [`r:${String(o.args?.[0] ?? '')}`], // B2: the circuit's return value, as midnight-js gives it in private.result
      unprovenTx: { id: o.args?.[1] === 'idOverride' ? o.args[2] : `ee${++n}`, ttl: o.args?.[1] === 'nottl' ? undefined : TTL } },
      public: { nextContractState: `cs${n}`, publicTranscript: [] } }; }, // hex ids, as real ones
  submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
  inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
};
const events: GuardEvent[] = [];
const errors: unknown[] = []; // every error callTx threw, for the I25 check at the end
const caught = <T>(p: Promise<T>) => p.catch((e) => { errors.push(e); throw e; });
const j = new MemoryJournalStore();
const fakeChain: any = { observe: async (ids: string[]) => { for (const id of ids) { const r = chain.get(id) ?? chain.get(`0x${id}`); if (r) return { time: chainNow, found: { txId: id, ...r }, network: 'g1' }; } return { time: chainNow, found: null, network: 'g1' }; }, genesis: async () => 'g1' };
const g = createCallGuard(providers, { journal: j, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => events.push(e) });
const call = (...args: unknown[]) => caught(g.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args }));
const open = async () => (await j.list()).entries.length;

store.set('ps', { total: 0n });
// 1. happy path
let rec = await call(5); assert.equal(rec.status, 'SucceedEntirely'); assert.equal(store.get('ps').total, 5n); assert.equal(await open(), 0);
assert.ok(events.some((e) => e.kind === 'settled' && e.outcome === 'stored' && typeof e.windowMs === 'number')); console.log('ok landed: stored, journal empty, submit->store window reported');

// 2. two concurrent calls on the same private state: one refused, no overwrite
const [a, b] = await Promise.allSettled([call(10), call(100)]);
assert.equal([a, b].filter((x) => x.status === 'fulfilled').length, 1);
assert.ok([a, b].some((x) => x.status === 'rejected' && x.reason instanceof PendingCallError));
assert.ok([15n, 105n].includes(store.get('ps').total)); console.log(`ok concurrent call refused (busy); total ${store.get('ps').total}, nothing overwritten`);

// 3. not seen within waitMs, chain time before TTL: pending, kept, next call blocked; later the chain shows it -> stored
landOnSubmit = false; const before = store.get('ps').total;
await assert.rejects(call(1), (e: any) => e instanceof CallNotStoredError && e.outcome === 'pending' && e.retryAfterMs > 0 && e.reason === 'not-on-chain');
assert.equal(await open(), 1); assert.equal(store.get('ps').total, before);
await assert.rejects(call(1), (e: any) => e instanceof PendingCallError && /not settled/.test(e.message)); console.log('ok unseen tx: pending (not failed), next call blocked');
const pendingTx = (await j.list()).entries[0].txIds![0];
chain.set(pendingTx, { status: 'SucceedEntirely', blockHeight: 20 });
assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.equal(store.get('ps').total, before + 1n); console.log('ok it lands later: reconcile stores it');

// 4. same, but it never lands: dropped only when chain time passes TTL + margin
await assert.rejects(call(1), (e: any) => e.outcome === 'pending');
chainNow = new Date(TTL + 60_000); assert.equal((await g.reconcile())[0].outcome, 'pending');
chainNow = new Date(TTL + 180_000); assert.deepEqual(((r) => [r.outcome, r.reason])((await g.reconcile())[0]), ['dropped', 'expired']); assert.equal(store.get('ps').total, before + 1n);
chainNow = new Date('2026-12-19T12:00:00Z'); console.log('ok never lands: dropped only after chain time passes TTL + margin');

// 5. indexer unreachable after submit: offline, kept
const ct = g; const gOff = createCallGuard(providers, { journal: j, sdk, chain: { observe: async () => { throw new Error('ECONNREFUSED'); }, genesis: async () => 'g1' } as any, waitMs: 5, pollMs: 1, refusedSettleMs: 5 });
await assert.rejects(caught(gOff.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] })), (e: any) => e.outcome === 'offline');
assert.equal(await open(), 1); chainNow = new Date(TTL + 180_000); await ct.reconcile(); chainNow = new Date('2026-12-19T12:00:00Z'); console.log('ok indexer unreachable: offline, kept');

// 6. node refuses the tx as invalid. Default: kept and settled from the chain (pending until TTL + margin, then dropped).
landOnSubmit = true; nodeBehaviour = 'reject';
await assert.rejects(call(1), (e: any) => e instanceof CallNotStoredError && e.outcome === 'pending' && /node refused it: 1010/.test(e.detail) && e.retryAfterMs > 0);
assert.equal(await open(), 1); console.log('ok node rejection (default): pending, entry kept, slot blocked');
chainNow = new Date(TTL + 60_000); assert.equal((await g.reconcile())[0].outcome, 'pending');
chainNow = new Date(TTL + 180_000); assert.equal((await g.reconcile())[0].outcome, 'dropped'); assert.equal(await open(), 0);
chainNow = new Date('2026-12-19T12:00:00Z'); console.log('ok node rejection (default): dropped only after chain time passes TTL + margin');
// 6b. ACCEPTANCE-RC3 #4: fastDrop deleted the entry on a 1010 without asking the chain (landed state lost, 6c). The option is
// gone; passing it is refused with why, never ignored (true or false; undefined is "not passed").
for (const v of [true, false]) assert.throws(() => createCallGuard(providers, { journal: j, sdk, chain: fakeChain, fastDrop: v } as any), /fastDrop option was removed.*already landed.*Remove it/s);
createCallGuard(providers, { journal: j, sdk, chain: fakeChain, fastDrop: undefined } as any);
console.log('ok ACCEPTANCE-RC3 #4 fastDrop is refused with the reason (not ignored)');
// 6c. a wallet that retries internally: the first send landed, the retry got 1010. Default: the chain shows it, stored.
nodeBehaviour = 'retry1010'; const t6 = store.get('ps').total;
rec = await call(3); assert.equal(rec.status, 'SucceedEntirely'); assert.equal(store.get('ps').total, t6 + 3n); assert.equal(await open(), 0);
console.log('ok 1010 from a retrying wallet after the tx landed (default): stored, nothing lost');
nodeBehaviour = 'accept';
// 6d. the chain records FailEntirely. Default: pending until TTL + margin (the same bytes could land again), then dropped.
nodeBehaviour = 'failEntirely'; const t6d = store.get('ps').total; const ev6d = events.length;
// reason (ui lane): 'fail-entirely-until-ttl' tells this pending apart from 'not-on-chain' without reading the detail
await assert.rejects(call(1), (e: any) => e instanceof CallNotStoredError && e.outcome === 'pending' && /FailEntirely/.test(e.detail) && e.retryAfterMs > 0 && e.reason === 'fail-entirely-until-ttl');
assert.equal((events.slice(ev6d).find((e) => e.kind === 'settled') as any)?.reason, 'fail-entirely-until-ttl');
assert.equal(await open(), 1); assert.equal(store.get('ps').total, t6d);
// the same bytes land again before TTL: the SUCCESS record wins, stored
const feTx = (await j.list()).entries[0].txIds![0]; chain.set(feTx, { status: 'SucceedEntirely', blockHeight: 9 });
assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.equal(store.get('ps').total, t6d + 1n);
console.log('ok FailEntirely (default): pending, kept; the same bytes landing later are stored');
await assert.rejects(call(1), (e: any) => e.outcome === 'pending');
chainNow = new Date(TTL + 60_000); const pFE = (await g.reconcile())[0]; assert.deepEqual([pFE.outcome, pFE.reason], ['pending', 'fail-entirely-until-ttl']);
chainNow = new Date(TTL + 180_000); const rFE = (await g.reconcile())[0]; assert.equal(rFE.outcome, 'dropped'); assert.match(rFE.detail, /block 8 as FailEntirely/); assert.equal(rFE.reason, 'fail-entirely');
chainNow = new Date('2026-12-19T12:00:00Z'); assert.equal(store.get('ps').total, t6d + 1n);
console.log('ok FailEntirely (default): dropped after TTL + margin, found record in detail');
nodeBehaviour = 'accept';

// 7. transport error after handing it over, but it did land: ask the chain, store
nodeBehaviour = 'transport'; const t7 = store.get('ps').total;
rec = await call(2); assert.equal(store.get('ps').total, t7 + 2n); assert.equal(await open(), 0); console.log('ok submit reported a socket error but tx landed: stored');
nodeBehaviour = 'accept';

// 8. failure while building (before anything is sent): nothing kept
await assert.rejects(call('boom'), /witness threw/); assert.equal(await open(), 0); console.log('ok failure before submit: dropped');

// 9. tx without TTL is never sent
await assert.rejects(call(1, 'nottl'), /no TTL/); assert.equal(await open(), 0); console.log('ok no TTL: refused before submit');

// 10. a crashed process left a reservation: the next call takes over
await j.put({ key: keyOf('c1', 'ps'), id: 'old', contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', phase: 'built', owner: { pid: 2 ** 22 + 9, host: hostname(), run: 'gone' }, createdAt: 'x', updatedAt: new Date().toISOString() });
await call(1); assert.equal(await open(), 0); console.log('ok dead owner reservation taken over');
// 11. same pid but an earlier run (container restart, pid 1): also dead
await j.put({ key: keyOf('c1', 'ps'), id: 'old2', contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', phase: 'reserved', owner: { pid: process.pid, host: hostname(), run: 'previous-run' }, createdAt: 'x', updatedAt: new Date().toISOString() });
await call(1); assert.equal(await open(), 0); console.log('ok same pid, earlier run: taken over');

// 12. I21: a non-hex tx id is never journaled. 0x-prefixed hex is normalized; anything else is refused before sending.
{
  let sent = 0; const realSubmit = providers.midnightProvider.submitTx;
  providers.midnightProvider.submitTx = async (f: any) => { sent++; return realSubmit(f); };
  await assert.rejects(call(1, 'idOverride', 'not-hex!'), /not hex.*not submitted/); assert.equal(sent, 0); assert.equal(await open(), 0);
  await assert.rejects(call(1, 'idOverride', '0xzz'), /not hex/); assert.equal(sent, 0); assert.equal(await open(), 0);
  await assert.rejects(call(1, 'idOverride', ''), /not hex/); assert.equal(sent, 0);
  console.log('ok I21 non-hex tx id: refused before sending, nothing sent, slot free');
  const t12 = store.get('ps').total;
  const seen: string[][] = []; const put0 = j.put.bind(j); j.put = async (e: any) => { if (e.txIds) seen.push([...e.txIds]); return put0(e); };
  rec = await call(1, 'idOverride', '0xABCD12'); assert.equal(rec.txId, 'ABCD12'); assert.equal(store.get('ps').total, t12 + 1n);
  assert.ok(seen.length && seen.every((ids) => ids.every((i) => /^[0-9a-fA-F]+$/.test(i))), `journaled ids ${JSON.stringify(seen)}`);
  console.log('ok I21 0x-prefixed id: journaled without 0x, looked up, stored');
  // the node answers with a non-hex id after accepting: the inspected (hex) ids stay, the node's id is not journaled
  seen.length = 0; providers.midnightProvider.submitTx = async (f: any) => { sent++; await realSubmit(f); return 'node-said-this'; };
  rec = await call(1); assert.equal(rec.status, 'SucceedEntirely');
  assert.ok(seen.every((ids) => !ids.includes('node-said-this'))); console.log('ok I21 non-hex id from the node: not journaled, settled by the inspected ids');
  j.put = put0; providers.midnightProvider.submitTx = realSubmit;
}

// 13. ps.set throws while callTx settles: CallNotStoredError('offline'), entry kept, 'settled' event; reconcile stores it later.
{
  const t13 = store.get('ps').total; const ev0 = events.length;
  const realFor = providers.privateStateProvider.forContract; let failSet = true;
  providers.privateStateProvider.forContract = () => { const p = realFor(); return { ...p, set: async (k: string, v: unknown) => { if (failSet) throw new Error('store locked'); return p.set(k, v); } }; };
  await assert.rejects(call(1), (e: any) => e instanceof CallNotStoredError && e.outcome === 'offline' && /store locked/.test(e.detail) && e.retryAfterMs === undefined);
  assert.equal(await open(), 1); assert.equal(store.get('ps').total, t13);
  assert.ok(events.slice(ev0).some((e) => e.kind === 'settled' && e.outcome === 'offline'), 'no settled event');
  failSet = false; assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.equal(store.get('ps').total, t13 + 1n);
  providers.privateStateProvider.forContract = realFor;
  console.log('ok ps.set fails during settle: CallNotStoredError offline, entry kept, settled event; reconcile stores it');
}

// 14. I25: no plaintext candidate state leaves the guard (events, errors, reconcile results, pending()); handed-out entries
//     are frozen copies, so a caller mutating them cannot change what the guard writes next.
{
  // a handler that tries to rewrite the entry of the 'journal' event must not change the next journal write
  const writes: any[] = []; const put0 = j.put.bind(j); j.put = async (e: any) => { writes.push(structuredClone(e)); return put0(e); };
  const gMut = createCallGuard(providers, { journal: j, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => {
    events.push(e);
    if (e.kind === 'journal') {
      const x: any = e.entry;
      assert.equal(Reflect.set(x, 'phase', 'submitted'), false); assert.equal(Reflect.set(x, 'nextHash', 'evil'), false); assert.equal(Reflect.set(x, 'circuitId', 'evil'), false);
      assert.throws(() => { x.txIds?.push('ff'); x.owner.run = 'evil'; });
    }
  } });
  const t14 = store.get('ps').total;
  rec = await caught(gMut.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] })); assert.equal(store.get('ps').total, t14 + 1n);
  assert.ok(writes.length >= 2 && writes.every((w) => w.circuitId === 'deposit' && w.nextHash !== 'evil' && w.owner.run !== 'evil'));
  assert.deepEqual(writes.map((w) => w.phase), ['built', 'submitting', 'submitted']);
  j.put = put0;
  // an error's entry: frozen, and mutating it leaves the journal entry as it was
  landOnSubmit = false;
  const err: any = await call(1).then(() => null, (e) => e); assert.ok(err instanceof CallNotStoredError && err.outcome === 'pending');
  const before = await j.get(err.entry.key);
  assert.ok(Object.isFrozen(err.entry) && Object.isFrozen(err.entry.txIds)); assert.equal(Reflect.set(err.entry, 'ttl', 'x'), false);
  assert.throws(() => err.entry.txIds.push('ff'));
  const pend = await g.pending(); assert.ok(pend.entries.every((e: any) => !('nextPrivateState' in e) && Object.isFrozen(e)));
  const rr = await g.reconcile(); assert.equal(rr[0].outcome, 'pending'); assert.ok(Object.isFrozen(rr[0].entry) && !('nextPrivateState' in rr[0].entry!));
  const after = await j.get(err.entry.key); assert.deepEqual(after, before);
  chain.set(after!.txIds![0], { status: 'SucceedEntirely', blockHeight: 30 }); assert.equal((await g.reconcile())[0].outcome, 'stored'); landOnSubmit = true;
  // PendingCallError: sanitized too
  // (B1: callTx settles a leftover entry first; this one's tx is not on chain, so it stays pending and blocks the call)
  await j.put({ ...before!, id: 'blocker', txIds: ['ff99'], updatedAt: new Date().toISOString() });
  const pe: any = await call(1).then(() => null, (e) => e); assert.ok(pe instanceof PendingCallError && Object.isFrozen(pe.entry) && !('nextPrivateState' in pe.entry));
  assert.ok(pe.settled?.outcome === 'pending' && Object.isFrozen(pe.settled.entry) && !('nextPrivateState' in pe.settled.entry), 'I25 PendingCallError.settled');
  await j.remove(before!.key, 'blocker');
  // every event and every error of this whole file: no candidate bytes, no nextPrivateState key
  const dump = (x: unknown) => JSON.stringify(x, (_k, v) => typeof v === 'bigint' ? `${v}n` : v instanceof Uint8Array ? Buffer.from(v).toString('hex') : v);
  const out = [...events, ...errors.map((e: any) => ({ message: e?.message, ...e })), ...rr, pend];
  assert.ok(events.length > 20 && errors.length > 10, `scenarios too thin: ${events.length} events, ${errors.length} errors`);
  for (const x of out) {
    const s = dump(x);
    for (const needle of ['CANDIDATE-SECRET', 'deadbeef', 'nextPrivateState']) assert.ok(!s.includes(needle), `I25 leak of ${needle} in ${s.slice(0, 200)}`);
    const ent = (x as any).entry; if (ent && 'id' in ent) assert.ok(Object.isFrozen(ent), 'I25 handed-out entry is not frozen');
  }
  console.log(`ok I25 ${events.length} events + ${errors.length} errors + reconcile/pending: no candidate-state bytes, entries frozen copies; mutating them changes no journal write`);
}

// 15. I30 / I31 (Astra 8229cb2 paths 1-3; GPT's two scripts with their assertions turned to the safe side). A separate
//     journal per case; set and submit are counted.
{
  let sets = 0, subs = 0;
  const prov: any = { privateStateProvider: { forContract: () => ({ get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: unknown) => { sets++; store.set(k, v); } }) },
    midnightProvider: { submitTx: async (f: any) => { subs++; return providers.midnightProvider.submitTx(f); } } };
  const mkG = (jj: MemoryJournalStore, evs: GuardEvent[], extra: any = {}) => createCallGuard(prov, { journal: jj, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => evs.push(e), ...extra });
  const c15 = (gg: any) => caught(gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }));
  const failingHold = (jj: MemoryJournalStore) => { (jj as any).hold = async () => { const r: any = async () => { throw new Error('unlock EIO'); }; r.lost = () => false; return r; }; };
  landOnSubmit = true; nodeBehaviour = 'accept';
  // (a) release fails after a stored call: the value is returned (not a bare Error), cleanup 1, one warning event.
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; failingHold(jj); const gg = mkG(jj, evs);
    const t0 = store.get('ps').total; sets = 0; subs = 0;
    const res = await c15(gg);
    assert.equal(res.status, 'SucceedEntirely'); assert.equal(res.journal, 'removed'); assert.equal(res.cleanup.length, 1); assert.match(res.cleanup[0], /unlock EIO/);
    const warns = evs.filter((e) => e.kind === 'warning'); assert.equal(warns.length, 1); assert.deepEqual([(warns[0] as any).code, (warns[0] as any).detail], ['hold-release-failed', res.cleanup[0]]);
    assert.deepEqual([store.get('ps').total, jj.m.size, subs, sets], [t0 + 1n, 0, 1, 1]);
    console.log('ok I30 release fails after a stored call: value returned, cleanup 1, one warning event; state +1, journal 0, 1 submit, 1 set');
    // (b) release fails while the call is pending: CallNotStoredError(pending) as it was, entry kept, cleanup on the error.
    landOnSubmit = false;
    const e: any = await c15(gg).then(() => null, (x) => x);
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending', String(e)); assert.equal(e.journal, 'kept'); assert.equal(e.cleanup.length, 1); assert.equal(wasNotSent(e), false); // I35: handed over assert.match(e.cleanup[0], /unlock EIO/);
    assert.equal(jj.m.size, 1); landOnSubmit = true;
    chain.set((await jj.list()).entries[0].txIds![0], { status: 'SucceedEntirely', blockHeight: 40 });
    const rr = await gg.reconcile(); assert.equal(rr[0].outcome, 'stored'); assert.equal(rr[0].journal, 'removed'); assert.equal(jj.m.size, 0);
    console.log('ok I30 release fails while pending: CallNotStoredError(pending) unchanged (not masked), journal kept, cleanup on the error; reconcile stores it');
  }
  // (c) the journal remove throws BEFORE deleting, after the save: D-1, the value is returned with journal 'kept'; the next
  //     callTx is blocked; reconcile removes it with no second set.
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const orig = jj.remove.bind(jj); let fail = 'before' as '' | 'before' | 'after';
    jj.remove = async (k: string, id?: string) => { const f = fail; fail = ''; if (f === 'after') await orig(k, id); if (f) throw new Error(`EIO: remove (${f})`); return orig(k, id); };
    const gg = mkG(jj, evs); const t0 = store.get('ps').total; sets = 0; subs = 0;
    const res = await c15(gg);
    assert.equal(res.status, 'SucceedEntirely'); assert.equal(res.journal, 'kept'); assert.deepEqual([store.get('ps').total, jj.m.size, sets, subs], [t0 + 1n, 1, 1, 1]);
    const ev: any = evs.find((x) => x.kind === 'settled'); assert.equal(ev.outcome, 'stored'); assert.equal(ev.journal, 'kept'); assert.match(ev.detail, /saved; removing its journal entry failed \(EIO: remove \(before\)\): the entry is kept/);
    const rr = await gg.reconcile(); assert.equal(rr[0].outcome, 'stored'); assert.match(rr[0].detail, /already saved/); assert.equal(rr[0].journal, 'removed');
    assert.deepEqual([store.get('ps').total, jj.m.size, sets, subs], [t0 + 1n, 0, 1, 1]);
    console.log("ok I31 remove fails before deleting, after the save: value returned, journal 'kept'; reconcile -> stored (already saved), no second set, journal 0");
    // B1: the same, but the app calls again without reconcile(): callTx settles the leftover first, as reconcile() would
    // (already saved: no second set of it, one 'settled' event), then the new call goes on.
    fail = 'before'; evs.length = 0; sets = 0; subs = 0; const t1 = store.get('ps').total;
    const k1 = await c15(gg); assert.equal(k1.journal, 'kept'); assert.equal(jj.m.size, 1);
    const leftId = (await jj.list()).entries[0].id;
    const res3 = await c15(gg);
    assert.equal(res3.status, 'SucceedEntirely'); assert.equal(res3.journal, 'removed');
    const st3 = evs.filter((x) => x.kind === 'settled') as any[]; assert.equal(st3.length, 3);
    assert.deepEqual([st3[1].entry.id, st3[1].outcome, st3[1].journal], [leftId, 'stored', 'removed']); assert.match(st3[1].detail, /already saved/);
    assert.deepEqual([store.get('ps').total, jj.m.size, sets, subs], [t1 + 2n, 0, 2, 2]);
    console.log("ok B1 the next callTx without reconcile(): settles the leftover first (stored, already saved: no second set, one settled event), then the new call is stored; journal 0");
    // (d) the remove throws AFTER deleting (e.g. the directory sync): journal 'unknown', no "kept" claim anywhere; reconcile -> [].
    fail = 'after'; evs.length = 0;
    const res2 = await c15(gg);
    assert.equal(res2.status, 'SucceedEntirely'); assert.equal(res2.journal, 'unknown'); assert.equal(jj.m.size, 0);
    const ev2: any = evs.find((x) => x.kind === 'settled'); assert.equal(ev2.journal, 'unknown'); assert.doesNotMatch(ev2.detail, /kept/); assert.match(ev2.detail, /it reads as gone: whether it is gone for good is unknown/);
    assert.deepEqual(await gg.reconcile(), []);
    console.log("ok I31 remove fails after deleting: value returned, journal 'unknown', no 'kept' in the detail; reconcile -> []");
  }
  // (d2) the store says so itself: the error carries removed: true (FileJournalStore: unlinked, the folder sync failed).
  //      journal 'unknown' at once, without reading the entry back.
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const orig = jj.remove.bind(jj); const og = jj.get.bind(jj);
    let gone = false; let readsAfter = 0;
    jj.remove = async (k: string, id?: string) => { await orig(k, id); gone = true; throw Object.assign(new Error('EIO: fsync of the journal folder'), { code: 'EIO', removed: true }); };
    jj.get = async (k: string) => { if (gone) readsAfter++; return og(k); };
    const gg = mkG(jj, evs); const t0 = store.get('ps').total;
    const res = await c15(gg);
    assert.equal(res.status, 'SucceedEntirely'); assert.equal(res.journal, 'unknown'); assert.equal(readsAfter, 0, 'read the entry back although the store said removed: true');
    assert.deepEqual([store.get('ps').total, jj.m.size], [t0 + 1n, 0]);
    const ev: any = evs.find((x) => x.kind === 'settled'); assert.equal(ev.journal, 'unknown'); assert.match(ev.detail, /removed, but that could not be made durable \(EIO: fsync/); assert.doesNotMatch(ev.detail, /kept/);
    console.log("ok I31 remove throws with removed: true (unlinked, folder sync failed): value returned, journal 'unknown' without reading it back");
  }
  // (e) dropped (FailEntirely, chain time past TTL + margin when callTx asks) and the remove fails: CallNotStoredError('dropped') with journal 'kept'; reconcile drops it.
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const orig = jj.remove.bind(jj); let fail = true;
    jj.remove = async (k: string, id?: string) => { if (fail) { fail = false; throw new Error('EIO: remove'); } return orig(k, id); };
    const gg = mkG(jj, evs); nodeBehaviour = 'failEntirely'; const was = chainNow; chainNow = new Date(TTL + 180_000);
    const e: any = await c15(gg).then(() => null, (x) => x); nodeBehaviour = 'accept';
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'dropped', String(e)); assert.equal(e.journal, 'kept'); assert.match(e.detail, /the entry is kept/); assert.equal(jj.m.size, 1);
    const rr = await gg.reconcile(); assert.equal(rr[0].outcome, 'dropped'); assert.equal(rr[0].journal, 'removed'); assert.equal(jj.m.size, 0); chainNow = was;
    console.log("ok I31 dropped and the remove fails: CallNotStoredError('dropped') with journal 'kept'; reconcile removes it");
  }
}

// 16. I35: wasNotSent(e) is true only for errors thrown before this call's bytes reached the node's submitTx; false for
//     everything thrown after the hand-over
//     (CallNotStoredError, InvariantError) and for a thrown primitive (unknown). A fresh journal and guard per case.
{
  // node: F1 (adversarial E2E 2026-12-21) wallet errors inside submitTx, DApp connector style (dapp-connector-api 4.x
  // APIError: type 'DAppConnectorAPIError', code, reason): 'walletRejected' / 'permissionRejected' (nothing sent),
  // 'bareRejected' (the F1 repro: an Error with code 'Rejected', no type), 'appNotSent' (the app's submitTx throws
  // NotSentError), 'disconnected' (the wallet may have forwarded it), 'otherTypeRejected' (code 'Rejected' from another API).
  // wrap: the SDK wraps the provider's error (midnight-js ProviderFailedError, cause redacted). wipe: F2, the journal
  // folder is gone at the 'submitted' write (the entry is lost, the write fails with ENOENT).
  // S8 (REPORT §1, 2026-12-22): 'relayRejected' (the wallet relays it, then answers Rejected: an app's retry wrapper, a
  // wallet answering a closed window), 'timeout1010' (a transport error whose text has 1010 in it), build 'secondsTtl'
  // (an app's inspect gives seconds), failRefused (the journal write of the refusal fails), skewMs (chain time ahead).
  type C = { build?: 'throw' | 'primitive' | 'map' | 'nottl' | 'nonhex' | 'secondsTtl'; node?: 'reject' | 'lost' | 'never' | 'failEntirely' | 'walletRejected' | 'permissionRejected' | 'bareRejected' | 'appNotSent' | 'disconnected' | 'otherTypeRejected' | 'relayRejected' | 'timeout1010' | 'dup244'; genesisDown?: boolean; observeDown?: boolean;
    failPut?: 'built' | 'submitting' | 'submitted'; slot?: 'pending' | 'unreadable'; scopeNow?: string; coin?: boolean; releaseFails?: boolean; setThrows?: boolean; setNoop?: boolean; lose?: boolean; noPs?: boolean; wrap?: boolean; wipe?: boolean;
    failRefused?: boolean; onBuild?: (n: number, landed: Set<string>) => void };
  const apiError = (code: string, reason: string, type = 'DAppConnectorAPIError') => Object.assign(new Error(reason), { type, code, reason });
  const attempt = async (c: C) => {
    const jj = new MemoryJournalStore(); let submits = 0; const landed = new Set<string>(); let st: any = { total: 0n }; let builds = 0; const clock = { skewMs: 0 };
    if (c.failRefused) { const p0 = jj.put.bind(jj); jj.put = async (e: any) => { if (e.refused) throw new Error('EIO: journal write failed'); return p0(e); }; }
    if (c.failPut) { const p0 = jj.put.bind(jj); jj.put = async (e: any) => { if (e.phase === c.failPut) throw new Error('EIO: journal write failed'); return p0(e); }; }
    if (c.wipe) { const p0 = jj.put.bind(jj); jj.put = async (e: any) => { if (e.phase === 'submitted') { jj.m.clear(); throw Object.assign(new Error("ENOENT: no such file or directory, open '/tmp/journal/x.tmp'"), { code: 'ENOENT' }); } return p0(e); }; }
    if (c.releaseFails || c.lose) (jj as any).hold = async () => { const rel: any = async () => { if (c.releaseFails) throw new Error('unlock EIO'); }; rel.lost = () => !!c.lose && landed.size > 0; return rel; };
    if (c.slot === 'pending') await jj.put({ key: keyOf('c', 'p'), id: 'open', contractAddress: 'c', privateStateId: 'p', circuitId: 'x', phase: 'submitted', owner: { pid: 2 ** 22 + 3, host: hostname(), run: 'gone' },
      prevHash: 'h', nextHash: 'h2', nextPrivateState: { total: 1n }, txIds: ['ab01'], ttl: new Date(Date.now() + 3_600_000).toISOString(), network: 'g', createdAt: 'x', updatedAt: new Date().toISOString() } as any);
    if (c.slot === 'unreadable') jj.m.set(keyOf('c', 'p'), 'not a journal entry');
    const prov: any = { privateStateProvider: { get: async () => st, set: async (_k: string, x: any) => { if (c.setThrows) throw new Error('store locked'); if (!c.setNoop) st = x; } },
      midnightProvider: { submitTx: async (f: any) => { submits++; if (c.node === 'reject') throw new Error('1010: Invalid Transaction: Custom error'); if (c.node === 'lost') throw new Error('socket hang up ECONNRESET');
        if (c.node === 'walletRejected') throw apiError('Rejected', 'User rejected the transaction');
        if (c.node === 'permissionRejected') throw apiError('PermissionRejected', 'The dApp has no permission to submit');
        if (c.node === 'bareRejected') throw Object.assign(new Error('User rejected the transaction'), { code: 'Rejected', reason: 'User rejected' });
        if (c.node === 'appNotSent') throw new NotSentError('my wallet: locked, nothing was sent', { cause: new Error('locked') });
        if (c.node === 'disconnected') throw apiError('Disconnected', 'The connection to the wallet was lost');
        if (c.node === 'otherTypeRejected') throw apiError('Rejected', 'rejected by the relay', 'RelayError');
        if (c.node === 'relayRejected') { landed.add(f.id); throw apiError('Rejected', 'User rejected the transaction'); }
        if (c.node === 'dup244') { landed.add(f.id); throw new Error('1010: Invalid Transaction: Custom error: 244'); }
        if (c.node === 'timeout1010') throw new Error('request timed out after 1010 ms');
        if (c.node !== 'never') landed.add(f.id); return f.id; } } };
    const sdk2: any = {
      createUnprovenCallTx: async () => { if (c.build === 'throw') throw new Error('witness threw'); if (c.build === 'primitive') throw 'witness threw a string'; // eslint-disable-line no-throw-literal
        const id = c.build === 'nonhex' ? 'not-hex!' : `ab${(2 + builds).toString(16).padStart(2, '0')}`; const k = builds++; c.onBuild?.(k, landed); // one tx id per call, as real ones
        return { private: { nextPrivateState: c.build === 'map' ? { total: { a: undefined } } : { total: st.total + 1n }, unprovenTx: { id, ttl: c.build === 'nottl' ? undefined : c.build === 'secondsTtl' ? Math.floor((Date.now() + 600_000) / 1000) : Date.now() + 600_000 } } }; },
      submitTxAsync: async (p: any, o: any) => { try { return await p.midnightProvider.submitTx(o.unprovenTx); } catch (x) { if (c.wrap) throw Object.assign(new Error('Provider failed: midnightProvider.submitTx'), { code: 'PROVIDER_FAILED' }); throw x; } },
      inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: ['n1'], dust: [] }) };
    const ch: any = { genesis: async () => { if (c.genesisDown) throw new Error('ECONNREFUSED indexer'); return 'g'; },
      observe: async (ids: string[]) => { if (c.observeDown) throw new Error('ECONNREFUSED'); const id = ids.find((i) => landed.has(i)); return { time: new Date(Date.now() + clock.skewMs), network: 'g', found: id ? { txId: id, status: c.node === 'failEntirely' ? 'FailEntirely' : 'SucceedEntirely', blockHeight: 1 } : null }; } };
    const coinCheck = c.coin ? { claim: async () => [{ other: { label: 'other call', pid: 1 }, zswap: ['n1'], dust: [] }], release: async () => {} } : false;
    const gg = createGuardCore(prov, { journal: jj, chain: ch, sdk: sdk2, liveness: nodeLiveness(), waitMs: 10, pollMs: 2, refusedSettleMs: 5, coinCheck: coinCheck as any, ...(c.scopeNow ? { scope: 'A', scopeNow: () => c.scopeNow! } : {}) });
    const e = await gg.callTx({ contractAddress: 'c', privateStateId: c.noPs ? '' : 'p', circuitId: 'x' } as any).then(() => undefined, (x) => x);
    const again = () => { c.node = undefined; return gg.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x' } as any); };
    return { e, submits, jj, again, count: () => submits, gg, landed, clock, state: () => st };
  };
  const before: [string, C, RegExp, ((e: any) => boolean)?][] = [
    ['indexer down before the call', { genesisDown: true }, /ECONNREFUSED indexer/],
    ['build / witness throws', { build: 'throw' }, /witness threw/],
    ["journal write of 'built' fails", { failPut: 'built' }, /EIO: journal write failed/],
    ["journal write of 'submitting' fails", { failPut: 'submitting' }, /EIO: journal write failed/],
    ['another call open on this state', { slot: 'pending' }, /not settled yet/, (e) => e instanceof PendingCallError],
    ['journal slot unreadable', { slot: 'unreadable' }, /cannot be read/, (e) => e instanceof JournalUnreadableError],
    ['Map in the next private state', { build: 'map' }, /cannot store exactly/, (e) => e instanceof JournalValueError],
    ['coin spent by another call', { coin: true }, /same shielded coin/, (e) => e instanceof CoinConflictError],
    ['another account current (scopeNow)', { scopeNow: 'B' }, /not sent \(nothing journaled\)/],
    ['tx without TTL', { build: 'nottl' }, /no TTL/],
    ['non-hex tx id', { build: 'nonhex' }, /not hex/],
    ['TTL in seconds from the app\'s inspect (REPORT §2)', { build: 'secondsTtl' }, /before 2001-09-09/],
    ['an empty privateStateId', { noPs: true }, /privateStateId must be a non-empty string/],
  ];
  for (const [name, c, re, cls] of before) {
    const { e, submits } = await attempt(c);
    assert.equal(submits, 0, name); assert.equal(wasNotSent(e), true, `${name}: ${e?.message}`); assert.ok(e instanceof NotSentError, name); assert.match(e.message, re, name);
    if (cls) assert.ok(cls(e), `${name}: keeps its own class`);
    else if (e.cause !== undefined) { assert.ok(e.cause instanceof Error, name); assert.equal(e.message, e.cause.message, `${name}: same message as the cause`); assert.equal(e.name, 'NotSentError'); }
  }
  console.log(`ok I35 wasNotSent table, before the hand-over: ${before.length} kinds -> true, submitTx never called (foreign errors become NotSentError with the same message and cause; guard errors keep their class)`);
  // ACCEPTANCE-RC3 #4 (devnet 3/3: chain +1, device 0): the node answers 1010 Custom error 244 for the copy of a tx that is
  // already in a block. Was, under fastDrop: the entry deleted unasked and "not sent". Now: the chain is asked, stored.
  { const { e, submits, jj, state } = await attempt({ node: 'dup244' }); assert.equal(submits, 1); assert.equal(e, undefined, String(e?.message)); assert.equal(state().total, 1n); assert.equal(jj.m.size, 0); }
  { const { e, jj, gg, state } = await attempt({ node: 'dup244', observeDown: true }); assert.ok(e instanceof CallNotStoredError && e.outcome === 'offline'); assert.equal(wasNotSent(e), false); assert.equal(jj.m.size, 1, 'kept'); assert.equal(state().total, 0n); assert.ok(gg); }
  console.log('ok ACCEPTANCE-RC3 #4 1010 Custom error 244 (a copy of a landed tx): asked and stored; indexer down: kept, never "not sent"');
  const after: [string, C, (e: any) => boolean][] = [
    ['node connection lost, not landed', { node: 'lost' }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending'],
    ['node refused (default: settled from the chain)', { node: 'reject' }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending'],
    ['not seen in time', { node: 'never' }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending'],
    ['indexer down after submit', { observeDown: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'offline'],
    ['FailEntirely', { node: 'failEntirely' }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending' && e.reason === 'fail-entirely-until-ttl'],
    ['lock release fails while pending', { node: 'never', releaseFails: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending' && e.cleanup.length === 1],
    ['private-state write throws', { setThrows: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'offline'],
    ['private-state write does nothing (I5)', { setNoop: true }, (e) => e instanceof InvariantError && e.id === 'I5'],
    ['lock lost after landing (I34)', { lose: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'busy'],
    ['a transport error naming 1010 (REPORT §1)', { node: 'timeout1010' }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending' && e.journal === 'kept' && /submit reported/.test(e.detail) && !/node refused/.test(e.detail)],
  ];
  for (const [name, c, ok] of after) {
    const { e, submits } = await attempt(c);
    assert.equal(submits, 1, name); assert.ok(ok(e), `${name}: ${e?.constructor?.name} ${e?.outcome ?? ''} ${e?.message}`); assert.equal(wasNotSent(e), false, name); assert.ok(!(e instanceof NotSentError), name);
  }
  console.log(`ok I35 wasNotSent table, after the hand-over: ${after.length} kinds (pending, offline, dropped, busy, release failure, I5) -> false`);
  for (const m of ['request timed out after 1010 ms', 'gateway 504 (request id 1010)', 'disconnected at block 1010', 'ECONNRESET 1010', '1010: Invalid Transaction: socket']) assert.equal(isNodeRejection(new Error(m)), false, m);
  for (const m of ['1010: Invalid Transaction: Custom error: 196', 'RpcError: 1010: Invalid Transaction', 'Invalid Transaction: Stale']) assert.equal(isNodeRejection(new Error(m)), true, m);
  console.log('ok REPORT §1 isNodeRejection: 1010 only as the code or with Invalid Transaction, never in a transport error');
  { const { e, submits } = await attempt({ build: 'primitive' }); assert.equal(submits, 0); assert.equal(e, 'witness threw a string'); assert.equal(wasNotSent(e), false); }
  for (const x of [undefined, null, 'x', 1, {}, new Error('plain'), Object.create(null)]) assert.equal(wasNotSent(x), false);
  const other = await import('../src/core/errors.ts?copy=b'); const { e: eb } = await attempt({ build: 'throw' });
  assert.equal(other.wasNotSent(eb), true, 'a second copy of the package reads the mark'); assert.equal(other.wasNotSent(new CallNotStoredError({}, 'pending', 'x')), false);
  console.log('ok I35 a thrown primitive stays as thrown (false: unknown); plain values and errors are false; a second copy of the package reads the same mark');

  // F1 (adversarial E2E 2026-12-21): the wallet refused inside submitTx, before anything reached the node. Was: pending,
  // wasNotSent false, no cause, the private state blocked for TTL + margin (721 s at TTL 600) with no way out.
  // REPORT §1 (2026-12-22): the entry is KEPT, marked refused, and does not block the next call, which asks the chain
  // about it first. Was: removed at once without asking the chain (a wallet that relayed it first: the action twice).
  const refused: [string, C, string][] = [
    ['wallet Rejected (DApp connector APIError)', { node: 'walletRejected' }, 'Rejected'],
    ['wallet Rejected, the SDK wraps the error (ProviderFailedError)', { node: 'walletRejected', wrap: true }, 'Rejected'],
    ['wallet PermissionRejected', { node: 'permissionRejected' }, 'PermissionRejected'],
  ];
  for (const [name, c, code] of refused) {
    const { e, submits, jj, again, count, gg } = await attempt(c);
    assert.equal(submits, 1, name);
    assert.deepEqual([wasRefused(e), wasNotSent(e)], [true, false], `${name}: ${e?.constructor?.name} ${e?.message}`); assert.ok(e instanceof WalletRefusedError && !(e instanceof NotSentError), name); // ACCEPTANCE-RC3 #3
    assert.equal(e.cause?.code, code, `${name}: the wallet's error is the cause`); assert.match(e.message, /wallet refused/, name); assert.match(e.message, new RegExp(code), name);
    assert.equal(e.entry, undefined, `${name}: no 'entry' (an app reads that as another call holding the slot)`); assert.equal(e.refusedEntry?.phase, 'submitting', name);
    assert.deepEqual([e.journal, typeof e.refusedEntry?.refused, e.settlesAfter > new Date().toISOString()], ['kept', 'string', true], name);
    assert.equal(jj.m.size, 1, `${name}: its entry is kept`); assert.ok((await jj.get(keyOf('c', 'p')))?.refused, `${name}: marked refused`);
    const [r0] = await gg.reconcile(); assert.deepEqual([r0.outcome, r0.reason, r0.journal], ['pending', 'refused-until-ttl', 'kept'], `${name}: reconcile keeps it until TTL + margin`);
    const r = await again(); assert.equal(r.status, 'SucceedEntirely', `${name}: the next call goes through at once`); assert.equal(count(), 2, `${name}: never sent again`);
    const left = (await jj.list()).entries; assert.deepEqual(left.map((x: any) => [x.key, x.slot, x.id]), [[sideKey(keyOf('c', 'p'), e.refusedEntry.id), keyOf('c', 'p'), e.refusedEntry.id]], `${name}: moved aside, kept`);
  }
  { const { e, jj, again } = await attempt({ node: 'appNotSent', wrap: true }); assert.deepEqual([wasRefused(e), wasNotSent(e)], [true, false]); assert.ok(e instanceof WalletRefusedError); assert.match(e.message, /app's submitTx said nothing was sent \(my wallet: locked/); assert.ok(wasNotSent(e.cause) && e.cause.cause?.message === 'locked', "the app's own NotSentError is the cause"); assert.equal(jj.m.size, 1); assert.equal((await again()).status, 'SucceedEntirely'); }
  console.log(`ok I35/F1+S8 wallet refused (${refused.length} kinds + the app's own NotSentError from submitTx): WalletRefusedError, wasRefused true, wasNotSent false (ACCEPTANCE-RC3 #3), the wallet's error as cause, entry KEPT (refused, reconcile: refused-until-ttl), the next call goes through and moves it aside`);
  // S8 (REPORT §1): the wallet relayed it, then said Rejected. The next call asks the chain first: it landed, so the next
  // call is NOT sent (the action is not done twice) and the refused call's private state is stored.
  { const { e, again, count, jj, state } = await attempt({ node: 'relayRejected' });
    assert.ok(e instanceof WalletRefusedError && wasRefused(e) && !wasNotSent(e), String(e)); assert.equal(jj.m.size, 1);
    const x: any = await again().then(() => null, (y) => y);
    assert.ok(x instanceof RefusedCallLandedError && x instanceof PendingCallError && wasNotSent(x), String(x)); assert.equal(count(), 1, 'the next call was not sent');
    assert.deepEqual([x.settled?.outcome, x.entry?.id, state().total, jj.m.size], ['stored', e.refusedEntry.id, 1n, 0]);
    assert.equal((await again()).status, 'SucceedEntirely'); assert.deepEqual([count(), state().total], [2, 2n], 'a call after that is a new action'); }
  // ... and it lands while the next call is being built: asked again right before the bytes go
  { const { e, again, count, jj, state } = await attempt({ node: 'walletRejected', onBuild: (k, landed) => { if (k === 1) landed.add('ab02'); } });
    assert.ok(e instanceof WalletRefusedError, String(e));
    const x: any = await again().then(() => null, (y) => y);
    assert.ok(x instanceof RefusedCallLandedError, String(x)); assert.deepEqual([count(), x.settled?.outcome, state().total, jj.m.size], [1, 'stored', 1n, 0]); }
  // ... the refused call never lands: dropped once chain time passes TTL + margin
  { const { e, again, jj, gg, clock } = await attempt({ node: 'walletRejected' });
    assert.ok(e instanceof WalletRefusedError); await again(); assert.equal(jj.m.size, 1);
    clock.skewMs = 600_000 + 121_000; const rs = await gg.reconcile(); assert.deepEqual(rs.map((r) => [r.outcome, r.reason, r.journal]), [['dropped', 'expired', 'removed']]); assert.equal(jj.m.size, 0); }
  // ... the refusal cannot be journaled: NOT "not sent" (unmarked, the entry would be settled and sent again as any sent
  //     call's: a new request could land the action twice); CallNotStoredError, and the next call waits for it
  { const { e, again, count } = await attempt({ node: 'walletRejected', failRefused: true });
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending' && !wasNotSent(e) && e.journal === 'kept', String(e)); assert.match(e.detail, /said it refused to send it, but journaling the refusal failed \(EIO/); assert.equal(e.cause?.code, 'Rejected');
    const x: any = await again().then(() => null, (y) => y); assert.ok(x instanceof PendingCallError && !(x instanceof RefusedCallLandedError), String(x)); assert.equal(count(), 1); }
  // ... I34: the lock was lost at the refusal: nothing written, the entry left to the new holder (busy, not "not sent")
  { const { e, jj } = await attempt({ node: 'relayRejected', lose: true });
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'busy' && !wasNotSent(e) && e.journal === 'unknown', String(e)); assert.equal((await jj.get(keyOf('c', 'p')))?.refused, undefined); }
  // ... I37: a refused call journaled for another ledger era (the app moved to a new era since): this era's empty answer
  //     proves nothing (its indexer may not see that era's txs), so it is NOT moved aside: the next call waits for it
  //     (found by the model, seed -1658283551: o2 went out beside a refused call that had landed)
  { const { e, again, count, jj } = await attempt({ node: 'walletRejected' });
    assert.ok(e instanceof WalletRefusedError); const k = keyOf('c', 'p'); const cur: any = await jj.get(k); await jj.put({ ...cur, era: 'v8' });
    const x: any = await again().then(() => null, (y) => y);
    assert.ok(x instanceof PendingCallError && !(x instanceof RefusedCallLandedError), String(x)); assert.equal(count(), 1, 'the next call was not sent');
    assert.deepEqual([x.settled?.outcome, x.settled?.reason, [...jj.m.keys()]], ['pending', 'not-on-chain', [k]]); }
  // S8 (found by the S8 acceptance probe 2 and the REPORT s4-refusal-shapes rerun): the wallet relayed the refused call,
  // the chain did not show it yet, the next call went with the SAME candidate ({ total: 1 } from { total: 0 }), and the
  // refused one landed after it. Was: reconcile() read the stored state as the refused call's candidate ("already
  // saved") and removed it: the action twice on chain, the device once, nobody told. Now the refused call is marked
  // passedBy before the next call's bytes go, the next call journals passedRefused, and either landing is a person's
  // conflict ('double-landing'), in both orders.
  { const c: C = { node: 'walletRejected' }; const { e, again, jj, gg, landed, state, count } = await attempt(c);
    assert.ok(e instanceof WalletRefusedError, String(e));
    const n = await again(); assert.equal(n.status, 'SucceedEntirely'); assert.deepEqual([count(), state().total], [2, 1n]);
    const [side] = (await jj.list()).entries as any[]; assert.equal(side.id, e.refusedEntry.id, 'moved aside, kept');
    assert.ok(typeof side.passedBy === 'string' && side.passedBy !== side.id, 'passedBy names the next call');
    landed.add('ab02'); // the relayed refused call lands after the next call was stored
    const rs = await gg.reconcile(); const r: any = rs.find((x) => x.entry?.id === side.id);
    assert.deepEqual([r?.outcome, r?.reason, r?.journal, state().total, jj.m.size], ['conflict', 'double-landing', 'kept', 1n, 1], `refused call landed after the next one: ${r?.outcome} ${r?.detail}`);
    assert.equal(r.entry.passedBy, side.passedBy);
    await gg.resolve(r.key, 'drop', { id: r.entry.id, storedHash: r.storedHash! }, { allowLanded: true }); // a person keeps the stored state
    assert.deepEqual([jj.m.size, state().total], [0, 1n]); }
  // ... the other order: the refused call lands first (not saved: the next call may land too), a person stores it, then
  //     the next call lands over a stored state equal to its own candidate: not "already saved" (passedRefused)
  { const c: C = { node: 'walletRejected' }; const { e, jj, gg, landed, state } = await attempt(c);
    assert.ok(e instanceof WalletRefusedError, String(e)); c.node = 'never';
    const x: any = await gg.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x' } as any).then(() => null, (y) => y);
    assert.ok(x instanceof CallNotStoredError && x.outcome === 'pending', String(x));
    const slot: any = await jj.get(keyOf('c', 'p')); assert.deepEqual(slot.passedRefused, [e.refusedEntry.id], 'the next call journals the refused call it went past');
    landed.add('ab02');
    const r1: any = (await gg.reconcile()).find((y) => y.entry?.id === e.refusedEntry.id);
    assert.deepEqual([r1?.outcome, r1?.reason, state().total], ['conflict', 'double-landing', 0n], `refused call landed while the next one is open: ${r1?.outcome} ${r1?.detail}`);
    await gg.resolve(r1.key, 'store', { id: r1.entry.id, storedHash: r1.storedHash! }); assert.equal(state().total, 1n);
    landed.add('ab03'); // the next call lands too: the same candidate { total: 1 }
    const r2: any = (await gg.reconcile()).find((y) => y.entry?.id === slot.id);
    assert.deepEqual([r2?.outcome, r2?.reason, r2?.journal, state().total], ['conflict', 'double-landing', 'kept', 1n], `the next call landed over an equal candidate: ${r2?.outcome} ${r2?.detail}`);
    await gg.resolve(r2.key, 'drop', { id: r2.entry.id, storedHash: r2.storedHash! }, { allowLanded: true }); assert.deepEqual([jj.m.size, state().total], [0, 1n]); }
  // ... open() (a call the app submits itself) beside a refused call: both marked before open() returns
  { const { e, jj, gg } = await attempt({ node: 'walletRejected' });
    const o = await gg.open({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x', txIds: ['ab0f'], ttl: Date.now() + 600_000, nextPrivateState: { total: 1n } } as any);
    assert.equal(o.opened, true); assert.deepEqual([(await jj.get(sideKey(keyOf('c', 'p'), e.refusedEntry.id)) as any)?.passedBy, (await jj.get(keyOf('c', 'p')) as any)?.passedRefused, o.entry.passedRefused], [o.entry.id, [e.refusedEntry.id], [e.refusedEntry.id]]); }
  // ... I32 (S8): one reconcile settles the slot first (here a carried open({ phase: 'submitted' }) call, as a
  //     version before 0.2.0 left it: not marked), then the unmarked refused call beside it, which lands and stores: the slot's
  //     earlier conflict is settled again so its storedHash is the stored state now (X103; the model's fixed example no
  //     longer reaches this since refused calls a call went past are never stored by themselves)
  { const { e, jj, gg, landed, state } = await attempt({ node: 'walletRejected' }); assert.ok(e instanceof WalletRefusedError, String(e));
    const o = await gg.open({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x', txIds: ['ab0e'], ttl: Date.now() + 600_000, nextPrivateState: { total: 5n }, prevHash: stateHash({ total: 7n }), phase: 'submitted', id: 'carried' } as any);
    assert.equal(o.opened, true); const sideNow: any = await jj.get(sideKey(keyOf('c', 'p'), e.refusedEntry.id)), slotNow: any = await jj.get(keyOf('c', 'p')); assert.deepEqual([sideNow.passedBy, slotNow.passedRefused], ['carried', [e.refusedEntry.id]], 'I35 8: marked (F22)');
    delete sideNow.passedBy; delete slotNow.passedRefused; await jj.put(sideNow); await jj.put(slotNow);
    landed.add('ab0e'); landed.add('ab02');
    const rs = await gg.reconcile(); const sr: any = rs.find((x) => x.entry?.id === 'carried'), rr: any = rs.find((x) => x.entry?.id === e.refusedEntry.id);
    assert.deepEqual([rr?.outcome, state().total, sr?.outcome], ['stored', 1n, 'conflict'], `${rr?.detail} | ${sr?.detail}`);
    assert.equal(sr.storedHash, stateHash({ total: 1n }), 'the conflict carries the stored state after the refused call was stored'); }
  console.log("ok S8 a refused call relayed and the next call with an equal candidate both land (either order): conflict 'double-landing' for a person, never 'already saved' or saved by itself (passedBy / passedRefused journaled before the bytes go, open() too); was: removed as already saved, the action twice in silence");
  console.log('ok S8 refused after relaying: the next call finds it landed (RefusedCallLandedError, not sent, its state stored), also when it lands while the next call builds; never landed: dropped after TTL + margin; a refused call of another era stays in the way (I37); refusal not journaled or lock lost: CallNotStoredError (not "not sent"), the next call waits');
  const unclear: [string, C, string][] = [
    ['wallet Disconnected (it may have forwarded it)', { node: 'disconnected' }, 'Disconnected'],
    ['wallet Disconnected, wrapped by the SDK', { node: 'disconnected', wrap: true }, 'Disconnected'],
    ["code 'Rejected' from another API type", { node: 'otherTypeRejected' }, 'Rejected'],
    ["Error with code 'Rejected' and no type (REPORT §1: an app's retry wrapper)", { node: 'bareRejected' }, 'Rejected'],
  ];
  for (const [name, c, code] of unclear) {
    const { e, jj } = await attempt(c);
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending', `${name}: ${e?.constructor?.name} ${e?.message}`); assert.equal(wasNotSent(e), false, name);
    assert.equal(e.cause?.code, code, `${name}: the submit's error is the cause`); assert.match(e.detail, /the submit reported/, name);
    assert.ok(e.settlesAfter, `${name}: how long it can last`); assert.equal(e.journal, 'kept', name); assert.equal(jj.m.size, 1, name);
  }
  { const { e } = await attempt({ node: 'lost', wrap: true }); assert.match(e.cause?.message ?? '', /ECONNRESET/, 'a transport error is the cause too'); }
  console.log(`ok I35/F1 a wallet error that may have reached the node (${unclear.length} kinds): pending, wasNotSent false, kept, with the submit's error as cause and settlesAfter`);

  // F2 (adversarial E2E 2026-12-21): the journal folder is gone after the hand-over (the 'submitted' write fails, the
  // entry is lost). Was: CallNotStoredError journal 'kept' with no trace of the ENOENT (I31: 'kept' only when read back).
  { const { e, jj } = await attempt({ node: 'never', wipe: true });
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending', String(e)); assert.equal(wasNotSent(e), false);
    assert.equal(jj.m.size, 0); assert.equal(e.journal, 'unknown', "not 'kept': the entry is not there");
    assert.match(e.detail, /ENOENT/); assert.match(e.detail, /holds no entry/); assert.match(e.cause?.message ?? '', /ENOENT/); }
  { const { e, jj } = await attempt({ node: 'never', failPut: 'submitted' });
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending', String(e)); assert.equal(jj.m.size, 1);
    assert.equal(e.journal, 'kept', "the 'submitting' entry is there: kept"); assert.match(e.detail, /EIO: journal write failed/); assert.match(e.detail, /'submitting' entry is kept/); }
  console.log("ok I31/F2 the 'submitted' write fails after the hand-over: journal 'unknown' when the entry is gone (ENOENT named, as cause too), 'kept' only when the 'submitting' entry reads back");

  // F2 as found: a FileJournalStore whose folder is deleted at 'beforeSubmit' (a tmp reaper, rm -rf).
  { const { FileJournalStore } = await import('../src/index.ts'); const { mkdtempSync, rmSync, existsSync } = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'calltx-f2-')); const fj = new FileJournalStore(join(dir, 'journal'), 'f2 journal password');
    let st: any = { total: 0n };
    const prov: any = { privateStateProvider: { get: async () => st, set: async (_k: string, x: any) => { st = x; } }, midnightProvider: { submitTx: async (f: any) => f.id } };
    const sdk3: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: st.total + 1n }, unprovenTx: { id: 'ab09', ttl: Date.now() + 600_000 } } }),
      submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) };
    const ch: any = { genesis: async () => 'g', observe: async () => ({ time: new Date(), network: 'g', found: null }) };
    const gf = createGuardCore(prov, { journal: fj, chain: ch, sdk: sdk3, liveness: nodeLiveness(), waitMs: 10, pollMs: 2, refusedSettleMs: 5, onEvent: (ev) => { if (ev.kind === 'beforeSubmit') rmSync(join(dir, 'journal'), { recursive: true, force: true }); } });
    const e: any = await gf.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x' } as any).then(() => undefined, (x) => x);
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending', String(e)); assert.equal(existsSync(join(dir, 'journal', 'x')), false);
    assert.equal(e.journal, 'unknown', `F2: ${e.journal} — ${e.detail}`); assert.match(e.detail, /ENOENT/);
    rmSync(dir, { recursive: true, force: true }); }
  console.log("ok I31/F2 as found (FileJournalStore folder deleted at beforeSubmit): journal 'unknown', ENOENT in the detail");
}

// ───────────── B bundle (0.1.1): B1 auto-recovery, B2 wrap, B3 beforeSubmit / chain time, B7 open ─────────────
// A fresh journal per case; the private state 'ps' and the fake chain above are shared (totals compared relative).
const ASIDE = /checkAside/; // S8: callTx lists the journal for refused calls moved aside; watch tests count passes only
const until = async (f: () => boolean, what: string, ms = 3000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error(`timed out waiting for ${what}`); await sleep(2); } };
const KEY = keyOf('c1', 'ps');
const MARGIN = 120_000;
/** An earlier call's entry left in the journal (its process gone): submitted on tx `tx`, built on the stored state now. */
const leftover = (tx: string, over: any = {}) => {
  const prev = store.get('ps'); const next = { total: prev.total + 1000n };
  return { key: KEY, id: `left-${tx}`, contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', phase: 'submitted', owner: { pid: 2 ** 22 + 5, host: hostname(), run: 'gone' },
    prevHash: stateHash(prev), nextHash: stateHash(next), nextPrivateState: next, txIds: [tx], ttl: new Date(TTL).toISOString(), network: 'g1', createdAt: 'x', updatedAt: new Date().toISOString(), ...over } as any;
};
const counted = () => { const c = { subs: 0, sets: 0 }; const prov: any = {
  privateStateProvider: { forContract: () => ({ get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: unknown) => { c.sets++; store.set(k, v); } }) },
  midnightProvider: { submitTx: async (f: any) => { c.subs++; return providers.midnightProvider.submitTx(f); } } }; return { c, prov }; };
landOnSubmit = true; nodeBehaviour = 'accept'; chainNow = new Date('2026-12-19T12:00:00Z');

// 17. B1: callTx settles an earlier call's leftover entry first, exactly as reconcile() would (settle() under the same lock,
//     the same decision and checks, one 'settled' event); the new call goes on only if that settled it away.
{
  const mk = (jj: MemoryJournalStore, evs: GuardEvent[], prov: any) => createCallGuard(prov, { journal: jj, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => evs.push(e) });
  const settledOf = (evs: GuardEvent[], id: string) => evs.filter((e: any) => e.kind === 'settled' && e.entry?.id === id) as any[];
  // (a) not on chain yet, before TTL: pending. PendingCallError carries that result; nothing of the new call happens.
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const { c, prov } = counted(); const gg = mk(jj, evs, prov);
    const L = leftover('ab71'); await jj.put(L); const t0 = store.get('ps').total;
    const pe: any = await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }).then(() => null, (e) => e);
    assert.ok(pe instanceof PendingCallError, String(pe)); assert.equal(wasNotSent(pe), true); assert.match(pe.message, /not settled yet \(pending: /);
    assert.deepEqual([pe.settled?.outcome, pe.settled?.journal, pe.settled?.entry?.id, pe.settled?.retryAfterMs > 0], ['pending', 'kept', L.id, true]);
    assert.equal(pe.settled.settlesAfter, new Date(TTL + MARGIN).toISOString()); assert.equal(pe.settled.chainTime, chainNow.toISOString());
    assert.deepEqual([settledOf(evs, L.id).length, settledOf(evs, L.id)[0].outcome, evs.filter((e) => e.kind === 'journal').length], [1, 'pending', 0]);
    assert.deepEqual([c.subs, c.sets, store.get('ps').total, jj.m.size, (await jj.get(KEY))?.id], [0, 0, t0, 1, L.id]);
    console.log('ok B1 leftover not on chain yet: PendingCallError with settled (pending, retryAfterMs, chainTime, settlesAfter), one settled event, nothing built or sent');
    // (b) it lands later: the next callTx saves it first, then builds on that saved state
    chain.set('ab71', { status: 'SucceedEntirely', blockHeight: 50 }); evs.length = 0;
    const res = await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [2] });
    assert.equal(res.status, 'SucceedEntirely'); assert.equal(store.get('ps').total, t0 + 1000n + 2n, 'the new call was built on the healed state');
    const order = evs.map((e: any) => e.kind === 'settled' ? `settled:${e.entry.id === L.id ? 'left' : 'new'}:${e.outcome}` : e.kind);
    assert.deepEqual(order, ['settled:left:stored', 'journal', 'beforeSubmit', 'submitted', 'settled:new:stored']);
    assert.deepEqual([c.subs, c.sets, jj.m.size], [1, 2, 0]);
    console.log('ok B1 leftover landed: the next callTx saves it first (one settled event), then builds the new call on that state; journal 0');
  }
  // (c) never landed, chain time past TTL + margin: dropped (its candidate never saved), the new call goes on
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const { c, prov } = counted(); const gg = mk(jj, evs, prov);
    const L = leftover('ab72'); await jj.put(L); const t0 = store.get('ps').total;
    chainNow = new Date(TTL + MARGIN + 60_000);
    const res = await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [3] }).finally(() => { chainNow = new Date('2026-12-19T12:00:00Z'); });
    assert.equal(res.status, 'SucceedEntirely'); assert.equal(store.get('ps').total, t0 + 3n);
    assert.deepEqual([settledOf(evs, L.id)[0]?.outcome, settledOf(evs, L.id)[0]?.journal, c.subs, c.sets, jj.m.size], ['dropped', 'removed', 1, 1, 0]);
    console.log('ok B1 leftover never landed, past TTL + margin: dropped first (candidate not saved), then the new call is stored');
  }
  // (d) landed over a changed stored state: conflict. The error carries what resolve() needs (I32); after that, calls go on.
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const { c, prov } = counted(); const gg = mk(jj, evs, prov);
    const L = leftover('ab73'); await jj.put(L); chain.set('ab73', { status: 'SucceedEntirely', blockHeight: 51 });
    store.set('ps', { total: store.get('ps').total + 7n }); const t0 = store.get('ps').total; // written by something else meanwhile
    const pe: any = await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }).then(() => null, (e) => e);
    assert.ok(pe instanceof PendingCallError && pe.settled?.outcome === 'conflict', String(pe)); assert.match(pe.message, /decide it with resolve\(\)/);
    assert.equal(pe.settled.storedHash, stateHash(store.get('ps'))); assert.deepEqual([c.subs, c.sets, store.get('ps').total], [0, 0, t0]);
    // I32 (다): the chain shows it landed, so keeping the other write ('drop') needs the person's explicit allowLanded
    await assert.rejects(gg.resolve(KEY, 'drop', { id: pe.settled.entry.id, storedHash: pe.settled.storedHash }), /allowLanded/); assert.equal(jj.m.size, 1);
    await gg.resolve(KEY, 'drop', { id: pe.settled.entry.id, storedHash: pe.settled.storedHash }, { allowLanded: true });
    const res = await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] });
    assert.equal(res.status, 'SucceedEntirely'); assert.deepEqual([store.get('ps').total, jj.m.size], [t0 + 1n, 0]);
    console.log('ok B1 leftover landed over a changed state: conflict, nothing written; error.settled { entry.id, storedHash } goes to resolve(); then calls go on');
  }
  // (e) I34: the cross-process lock is lost while the leftover is being settled -> nothing written, no new entry, not sent
  {
    for (const when of ['before-save', 'after-remove'] as const) {
      const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const { c, prov } = counted(); const gg = mk(jj, evs, prov);
      let lost = false; (jj as any).hold = async () => { const rel: any = async () => {}; rel.lost = () => lost; return rel; };
      const L = leftover(`ab74${when === 'before-save' ? 'a' : 'b'}`); await jj.put(L); chain.set(L.txIds[0], { status: 'SucceedEntirely', blockHeight: 52 });
      const t0 = store.get('ps').total; const creates0 = jj.create.bind(jj); let creates = 0; jj.create = async (e: any) => { creates++; return creates0(e); };
      if (when === 'before-save') { const og = fakeChain.observe; fakeChain.observe = async (ids: string[]) => { lost = true; fakeChain.observe = og; return og(ids); }; } // lost while the chain is asked
      else { const orm = jj.remove.bind(jj); jj.remove = async (k: string, id?: string) => { await orm(k, id); lost = true; }; }
      const pe: any = await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }).then(() => null, (e) => e);
      assert.ok(pe instanceof PendingCallError && wasNotSent(pe), `${when}: ${pe}`); assert.equal(c.subs, 0);
      if (when === 'before-save') {
        assert.equal(pe.settled?.outcome, 'busy'); assert.deepEqual([store.get('ps').total, (await jj.get(KEY))?.id, creates], [t0, L.id, 1]);
      } else {
        assert.match(pe.message, /after the earlier call was settled; not sent \(I34\)/); assert.equal(pe.settled?.outcome, 'stored');
        assert.deepEqual([store.get('ps').total, jj.m.size, creates], [t0 + 1000n, 0, 1], 'no create after the lock was lost');
      }
    }
    console.log('ok B1 I34 lock lost while settling the leftover: before the save -> busy, nothing written; after it -> PendingCallError, no new entry created, nothing sent');
  }
  // (f) a dead process's reservation (never sent): dropped with a 'settled' event (I22: no silent removal), then the call goes on;
  //     a live one: busy, PendingCallError "in progress"
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const { prov } = counted(); const gg = mk(jj, evs, prov);
    await jj.put({ key: KEY, id: 'dead-res', contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', phase: 'built', owner: { pid: 2 ** 22 + 9, host: hostname(), run: 'gone' }, createdAt: 'x', updatedAt: new Date().toISOString() } as any);
    await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] });
    assert.deepEqual([settledOf(evs, 'dead-res')[0]?.outcome, jj.m.size], ['dropped', 0]);
    await jj.put({ key: KEY, id: 'live-res', contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', phase: 'reserved', owner: { pid: process.ppid, host: hostname(), run: 'x' }, createdAt: 'x', updatedAt: new Date().toISOString() } as any);
    const pe: any = await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }).then(() => null, (e) => e);
    assert.ok(pe instanceof PendingCallError && /in progress/.test(pe.message) && pe.settled?.outcome === 'busy', String(pe)); assert.equal((await jj.get(KEY))?.id, 'live-res');
    console.log("ok B1 a dead process's reservation: dropped with a settled event, call goes on; a live one: PendingCallError (busy), left alone");
  }
}

// 18. B1: reconcile({ deadlineMs, signal }) does not hold start-up: entries not reached -> offline, journal 'unknown' (I40,
//     FABLE-REVIEW-G must-fix 4: nothing was read for them, so 'kept' would be a claim it cannot make), reason
//     'not-looked-at'; the one in flight -> busy (journal unknown) and it finishes in the background with its own 'settled' event.
{
  const jd = new MemoryJournalStore(); const evs: GuardEvent[] = [];
  let release!: () => void; let gate = new Promise<void>((r) => { release = r; }); let hangs = 0;
  const slowChain: any = { genesis: async () => 'g1', observe: async (ids: string[]) => { hangs++; await gate; return fakeChain.observe(ids); } };
  const gd = createCallGuard(providers, { journal: jd, sdk, chain: slowChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => evs.push(e) });
  const mkE = (ps: string, tx: string) => { store.set(ps, { total: 0n }); const next = { total: 5n }; return { key: keyOf('c1', ps), id: `e-${ps}`, contractAddress: 'c1', privateStateId: ps, circuitId: 'deposit', phase: 'submitted', owner: { pid: 2 ** 22 + 5, host: hostname(), run: 'gone' },
    prevHash: stateHash({ total: 0n }), nextHash: stateHash(next), nextPrivateState: next, txIds: [tx], ttl: new Date(TTL).toISOString(), network: 'g1', createdAt: 'x', updatedAt: new Date().toISOString() } as any; };
  await jd.put(mkE('psA', 'aa81')); await jd.put(mkE('psB', 'bb81')); chain.set('aa81', { status: 'SucceedEntirely', blockHeight: 60 });
  const t = performance.now();
  const rs = await gd.reconcile({ deadlineMs: 60 });
  const took = performance.now() - t;
  assert.ok(took < 1500, `reconcile took ${took} ms past its deadline`);
  assert.deepEqual(rs.map((r) => [r.entry?.id, r.outcome, r.journal]), [['e-psA', 'busy', 'unknown'], ['e-psB', 'offline', 'unknown']]);
  assert.match(rs[1].detail, /not looked at: its deadline of 60 ms passed; nothing read or written for it/); assert.doesNotMatch(rs[1].detail, /kept/);
  assert.equal(rs[1].reason, 'not-looked-at'); assert.equal(rs[0].reason, undefined); assert.equal(rs[1].settlesAfter, new Date(TTL + MARGIN).toISOString());
  assert.deepEqual([store.get('psA').total, store.get('psB').total, jd.m.size, hangs], [0n, 0n, 2, 1]);
  assert.equal(evs.filter((e: any) => e.kind === 'settled' && e.entry.id === 'e-psA').length, 0);
  release(); await until(() => evs.some((e: any) => e.kind === 'settled' && e.entry.id === 'e-psA'), 'the late settled event');
  const late: any = evs.find((e: any) => e.kind === 'settled' && e.entry.id === 'e-psA');
  assert.deepEqual([late.outcome, late.journal, store.get('psA').total, (await jd.get(keyOf('c1', 'psA'))) ?? null], ['stored', 'removed', 5n, null]);
  console.log(`ok B1 reconcile({ deadlineMs: 60 }) returned in ${Math.round(took)} ms: in-flight entry busy (journal unknown), the next offline (journal unknown, reason not-looked-at, nothing read; I40); the in-flight one finished later with its own settled event (stored)`);
  // signal: aborted while the first entry is asked
  gate = new Promise<void>((r) => { release = r; }); const ac = new AbortController(); evs.length = 0;
  await jd.put(mkE('psC', 'cc81'));
  const p = gd.reconcile({ signal: ac.signal }); await until(() => hangs >= 2, 'the lookup'); ac.abort();
  const rs2 = await p; assert.deepEqual(rs2.map((r) => r.outcome), ['busy', 'offline']); assert.match(rs2[0].detail, /aborted/);
  release(); await until(() => evs.some((e: any) => e.kind === 'settled' && e.outcome === 'pending'), 'the late pending event');
  const rs3 = await gd.reconcile({ deadlineMs: 2000 }); assert.deepEqual(rs3.map((r) => r.outcome), ['pending', 'pending']);
  assert.equal(rs3[0].chainTime, chainNow.toISOString());
  console.log('ok B1 reconcile({ signal }) aborted mid-way: same shape (busy, offline), late event; a later reconcile settles both (pending, chainTime set)');
  // the journal does not even list in time: throws, nothing settled; bad options throw
  const jl = new MemoryJournalStore(); jl.list = () => new Promise(() => {});
  const gl = createCallGuard(providers, { journal: jl, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5 });
  await assert.rejects(gl.reconcile({ deadlineMs: 30 }), /did not list its entries before its deadline of 30 ms passed; nothing was settled/);
  await assert.rejects(gd.reconcile({ deadlineMs: -1 }), /deadlineMs/); await assert.rejects(gd.reconcile({ signal: {} as any }), /AbortSignal/);
  for (const k of ['psB', 'psC']) await jd.remove(keyOf('c1', k));
  console.log('ok B1 reconcile deadline while the journal lists: throws (nothing settled); bad deadlineMs / signal refused');
}

// 19. B1: watch() calls reconcile() again by itself: a pending entry at its retryAfterMs (within [minMs, maxMs]), nothing
//     when nothing is open, again when callTx leaves an entry or the browser comes back online; onChange on changes only.
{
  const jw = new MemoryJournalStore(); let lists = 0; const l0 = jw.list.bind(jw); let failList = 0;
  jw.list = async () => { lists++; if (failList > 0) { failList--; throw new Error('EIO: journal folder'); } return l0(); };
  const gw = createCallGuard(providers, { journal: jw, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5 });
  const L = leftover('ab91'); await jw.put(L); const t0 = store.get('ps').total;
  const seen: SettleResult[][] = []; const errs: unknown[] = [];
  const w = gw.watch({ minMs: 5, maxMs: 40, offlineMs: 10, onChange: (rs) => seen.push(rs), onError: (e) => errs.push(e) });
  await until(() => seen.length >= 1, 'the first pass');
  assert.deepEqual(seen[0].map((r) => [r.entry?.id, r.outcome]), [[L.id, 'pending']]);
  const passes = lists; await sleep(150); assert.ok(lists - passes >= 2, `pending not asked again (${lists - passes} passes)`); assert.equal(seen.length, 1, 'onChange told an unchanged result');
  chain.set('ab91', { status: 'SucceedEntirely', blockHeight: 70 });
  await until(() => seen.length >= 2, 'the landing');
  assert.deepEqual(seen[1].map((r) => [r.outcome, r.journal]), [['stored', 'removed']]); assert.equal(store.get('ps').total, t0 + 1000n);
  const idle = lists; await sleep(120); assert.equal(lists, idle, 'watch kept polling with nothing open');
  console.log('ok B1 watch: pending asked again within maxMs, landing stored by itself, onChange only on changes, idle once nothing is open');
  // callTx leaves an entry (CallNotStoredError) -> the watch is poked and takes it from there
  landOnSubmit = false;
  const e: any = await gw.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }).then(() => null, (x) => x);
  assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending'); landOnSubmit = true;
  assert.equal(e.chainTime, chainNow.toISOString()); assert.equal(e.settlesAfter, new Date(TTL + MARGIN).toISOString());
  await until(() => seen.length >= 3, 'the poke'); assert.equal(seen[2][0].outcome, 'pending');
  chain.set((await jw.list()).entries[0].txIds![0], { status: 'SucceedEntirely', blockHeight: 71 });
  await until(() => seen.length >= 4, 'the landing after the poke'); assert.equal(seen[3][0].outcome, 'stored'); assert.equal(jw.m.size, 0);
  console.log('ok B3 CallNotStoredError carries chainTime and settlesAfter (TTL + margin); B1 the watch is poked by it and stores the landing');
  // a pass that throws -> onError, asked again after offlineMs
  await jw.put(leftover('ab92')); failList = 1; const errs0 = errs.length; w.check();
  await until(() => errs.length > errs0 && seen.length >= 5, 'onError then a pass');
  assert.match(String((errs[errs0] as Error).message), /EIO: journal folder/); assert.equal(seen[4][0].outcome, 'pending');
  console.log('ok B1 watch: a pass that throws goes to onError and is tried again after offlineMs');
  // stop(): nothing more, a poke does nothing
  w.stop(); const at = lists; await sleep(80);
  await gw.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }).catch(() => {}); await sleep(60);
  assert.ok(lists - at <= 1, `watch ran after stop() (${lists - at} lists)`); // the callTx itself does not list
  // online / visibilitychange on the given target; listeners removed on stop; signal stops it
  const ls = new Map<string, Set<() => void>>();
  const target = { addEventListener: (k: string, f: () => void) => { (ls.get(k) ?? ls.set(k, new Set()).get(k)!).add(f); }, removeEventListener: (k: string, f: () => void) => { ls.get(k)?.delete(f); } };
  const ac = new AbortController(); const seen2: SettleResult[][] = [];
  gw.watch({ minMs: 60_000, maxMs: 60_000, offlineMs: 60_000, target, signal: ac.signal, onChange: (rs) => seen2.push(rs) });
  await until(() => seen2.length >= 1, 'the first pass of watch 2'); const before = lists;
  for (const f of ls.get('online') ?? []) f(); await until(() => lists > before, 'the online pass');
  assert.deepEqual([ls.get('online')?.size, ls.get('visibilitychange')?.size], [1, 1]);
  ac.abort(); assert.deepEqual([ls.get('online')?.size, ls.get('visibilitychange')?.size], [0, 0]);
  const w3 = gw.watch({ signal: ac.signal }); const l3 = lists; await sleep(30); assert.equal(lists, l3, 'a watch with an aborted signal ran'); w3.stop();
  assert.throws(() => gw.watch({ minMs: -1 }), /minMs/); assert.throws(() => gw.watch({ offlineMs: NaN }), /offlineMs/);
  for (const k of (await l0()).entries) await jw.remove(k.key);
  console.log('ok B1 watch: stop() ends it (a later poke does nothing); online on the target runs a pass; signal removes the listeners; bad delays refused');
}

// 20. B2: guard.wrap(deployed, { privateStateId }) keeps the handle's shape: deployed.callTx.x(...args) runs a guarded call
//     and resolves to the SDK's call data (result, private, public) plus journal and cleanup.
{
  const jb = new MemoryJournalStore(); const gb = createCallGuard(providers, { journal: jb, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5 });
  const compiled = { tag: 'compiled' }; let rawCalls = 0;
  const deployed = { contractAddress: 'c1', compiledContract: compiled, deployTxData: { public: { contractAddress: 'c1' } }, extra: 42,
    callTx: { deposit: async () => { rawCalls++; }, withdraw: async () => { rawCalls++; } }, circuitMaintenanceTx: {} };
  const seenOpts: any[] = []; const create0 = sdk.createUnprovenCallTx; sdk.createUnprovenCallTx = async (p: any, o: any) => { seenOpts.push(o); return create0(p, o); };
  const w = gb.wrap(deployed, { privateStateId: 'ps' });
  assert.deepEqual(Object.keys(w.callTx).sort(), ['deposit', 'withdraw']); assert.ok(Object.isFrozen(w.callTx)); assert.equal((w as any).extra, 42); assert.equal(deployed.callTx.deposit.length, 0);
  const t0 = store.get('ps').total;
  const r = await w.callTx.deposit(4);
  assert.deepEqual([r.status, r.public.status, r.public.txId, r.txId, r.journal], ['SucceedEntirely', 'SucceedEntirely', r.txId, r.txId, 'removed']);
  assert.deepEqual(r.result, ['r:4']); assert.deepEqual(r.private.result, ['r:4']); assert.match(String(r.public.nextContractState), /^cs\d+$/);
  assert.deepEqual((r.private.nextPrivateState as any).total, t0 + 4n); assert.equal(store.get('ps').total, t0 + 4n);
  (r.private.nextPrivateState as any).total = -1n; assert.equal(store.get('ps').total, t0 + 4n, 'the returned state aliases the stored one');
  assert.deepEqual([seenOpts[0].compiledContract, seenOpts[0].contractAddress, seenOpts[0].privateStateId, seenOpts[0].circuitId, seenOpts[0].args], [compiled, 'c1', 'ps', 'deposit', [4]]);
  await w.callTx.withdraw(); assert.equal('args' in seenOpts[1], false, 'no args given: none passed'); assert.equal(rawCalls, 0, 'the unguarded callTx was used');
  // a transaction context (several calls in one tx) is refused before anything is journaled or sent
  const ctx = { getAdditionalMappings: () => [] };
  const e: any = await w.callTx.deposit(ctx, 1).then(() => null, (x) => x);
  assert.ok(e instanceof NotSentError && wasNotSent(e) && /one transaction/.test(e.message), String(e)); assert.equal(jb.m.size, 0);
  // the contract address from deployTxData when the handle has none at the top; missing pieces refused
  const w2 = gb.wrap({ deployTxData: { public: { contractAddress: 'c1' } }, callTx: { deposit: 1 } } as any, { privateStateId: 'ps' }); await w2.callTx.deposit(1);
  assert.throws(() => gb.wrap(deployed, { privateStateId: '' }), /privateStateId/); assert.throws(() => gb.wrap(deployed, null as any), /privateStateId/); assert.throws(() => gb.wrap({} as any, { privateStateId: 'ps' }), /callTx/);
  assert.throws(() => gb.wrap({ callTx: {} } as any, { privateStateId: 'ps' }), /contractAddress/);
  sdk.createUnprovenCallTx = create0;
  console.log('ok B2 wrap(deployed): same circuit keys, args forwarded (none when none), result / private.result / private.nextPrivateState (a copy) / public; txCtx refused (NotSentError, nothing journaled)');
}

// 21. B3: 'beforeSubmit' comes after the durable 'submitting' entry (every tx id and the TTL) and before the bytes go;
//     a call refused before that sends none.
{
  const jo = new MemoryJournalStore(); const evs: string[] = []; let durableAt: any = null; let subsAt = -1; let subs = 0;
  const prov: any = { privateStateProvider: providers.privateStateProvider, midnightProvider: { submitTx: async (f: any) => { subs++; return providers.midnightProvider.submitTx(f); } } };
  const go = createCallGuard(prov, { journal: jo, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => {
    evs.push(e.kind === 'journal' ? `journal:${e.entry.phase}` : e.kind);
    if (e.kind === 'beforeSubmit') { durableAt = decode(jo.m.get(e.entry.key)!); subsAt = subs; }
  } });
  await go.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] });
  assert.deepEqual(evs, ['journal:built', 'beforeSubmit', 'submitted', 'settled']);
  assert.equal(durableAt.phase, 'submitting'); assert.ok(durableAt.txIds?.length && durableAt.ttl); assert.equal(subsAt, 0);
  evs.length = 0; await go.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1, 'nottl'] }).catch(() => {});
  assert.ok(!evs.includes('beforeSubmit'), `beforeSubmit for a call never sent: ${evs}`);
  console.log("ok B3 events: journal(built) -> beforeSubmit (durable 'submitting' with ids and TTL, submitTx not called yet) -> submitted -> settled; none for a call refused before");
}

// 22. B7: guard.open(spec) journals a call this guard does not submit (a midnight-js beforeSubmit hook, or portable's
//     carried entry) exactly as callTx journals its own; reconcile() / callTx then settle it like one of callTx's.
{
  const jo = new MemoryJournalStore(); const evs: GuardEvent[] = []; const go = createCallGuard(providers, { journal: jo, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => evs.push(e) });
  const prev = store.get('ps'); const next = { total: prev.total + 9n };
  const base = { contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', txIds: ['0xAB0001'], ttl: TTL, nextPrivateState: next, prevPrivateState: prev };
  const refused: [string, any, RegExp][] = [
    ['no txIds', { ...base, txIds: [] }, /txIds/], ['non-hex id', { ...base, txIds: ['zz'] }, /txIds/], ['no TTL', { ...base, ttl: undefined }, /TTL/],
    ['both prev forms', { ...base, prevHash: 'h' }, /not both/], ['a function in the state', { ...base, nextPrivateState: { m: () => 1 } }, /cannot store exactly/],
    ['bad phase', { ...base, phase: 'built' }, /phase/], ['no circuitId', { ...base, circuitId: '' }, /circuitId/], ['nothing', undefined, /needs/],
    // FABLE-REVIEW-G: a TTL in seconds (1970 as ms, recommendation 1, I42 ④), a carried 'submitted' call without the state it
    // was built on (must-fix 2, I42 ③), an empty era
    ['TTL in seconds', { ...base, ttl: Math.floor(TTL / 1000) }, /before 2001-09-09: a TTL in seconds/], ['TTL in seconds as a Date', { ...base, ttl: new Date(Math.floor(TTL / 1000)) }, /in seconds/],
    ['submitted without prev', { contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', txIds: ['ab0001'], ttl: TTL, nextPrivateState: next, phase: 'submitted', id: 'carried-x' }, /needs prevHash or prevPrivateState/],
    ['empty era', { ...base, era: '' }, /era/],
  ];
  for (const [name, spec, re] of refused) { const e: any = await go.open(spec).then(() => null, (x) => x); assert.ok(wasNotSent(e) && re.test(e.message), `${name}: ${e}`); }
  assert.equal(jo.m.size, 0); assert.equal(evs.length, 0);
  console.log(`ok B7 open() refuses ${refused.length} bad specs before anything is journaled (NotSentError: do not submit)`);
  const rec = await go.open(base);
  assert.equal(rec.opened, true); assert.deepEqual([rec.entry.phase, rec.entry.txIds, rec.entry.era, rec.entry.network], ['submitting', ['AB0001'], 'v9', 'g1']); assert.ok(Object.isFrozen(rec.entry) && !('nextPrivateState' in rec.entry));
  assert.deepEqual(evs.map((e) => e.kind), ['journal', 'beforeSubmit']);
  const dur = (await jo.get(KEY))!; assert.deepEqual([dur.prevHash, dur.nextHash, dur.ttl], [stateHash(prev), stateHash(next), new Date(TTL).toISOString()]);
  (next as any).total = -5n; assert.equal(((await jo.get(KEY))!.nextPrivateState as any).total, prev.total + 9n, 'open() kept a live reference');
  // the slot is this call's now: a callTx on the same state settles it first (not on chain, before TTL: pending, refused)
  const pe: any = await go.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] }).then(() => null, (x) => x);
  assert.ok(pe instanceof PendingCallError && pe.settled?.outcome === 'pending', String(pe));
  // a second open() of another call is refused the same way; the same id again (portable re-carrying it) writes nothing
  const e2: any = await go.open({ ...base, txIds: ['ab0002'] }).then(() => null, (x) => x); assert.ok(e2 instanceof PendingCallError && wasNotSent(e2));
  // FABLE-REVIEW-G must-fix 1 (I42 ①): "the same id" is the same call only with the same content. The candidate above was
  // mutated by the caller (-5n) after open(): re-opening with that changed candidate is ANOTHER call (refused, not sent);
  // with the candidate as it was opened, it is the same call (opened: false, nothing written).
  const changed: any = await go.open({ ...base, id: rec.entry.id, phase: 'submitted' }).then(() => null, (x) => x);
  assert.ok(changed instanceof PendingCallError && wasNotSent(changed) && changed.settled?.outcome === 'pending', String(changed));
  (next as any).total = prev.total + 9n;
  const again = await go.open({ ...base, id: rec.entry.id, phase: 'submitted' }); assert.equal(again.opened, false); assert.equal((await jo.get(KEY))!.phase, 'submitting');
  for (const [what, over] of [['tx ids', { txIds: ['ab0009'] }], ['TTL', { ttl: TTL + 1000 }], ['era', { era: 'v10' }], ['starting state', { prevPrivateState: { total: 777n } }]] as const) {
    const x: any = await go.open({ ...base, ...over, id: rec.entry.id }).then(() => null, (y) => y);
    assert.ok(x instanceof PendingCallError && wasNotSent(x), `same id, other ${what}: ${x}`);
  }
  assert.equal((await jo.get(KEY))!.id, rec.entry.id);
  // it lands: reconcile stores it, as one of callTx's
  chain.set('AB0001', { status: 'SucceedEntirely', blockHeight: 80 });
  const rr = await go.reconcile(); assert.deepEqual(rr.map((r) => [r.outcome, r.journal]), [['stored', 'removed']]); assert.equal(store.get('ps').total, prev.total + 9n);
  // portable's carried entry (phase 'submitted', its own id, prevHash as carried): no beforeSubmit; I2 still holds when it settles
  evs.length = 0; const cur = store.get('ps');
  const r2 = await go.open({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', txIds: ['ab0003'], ttl: new Date(TTL).toISOString(), nextPrivateState: { total: 1n }, prevHash: stateHash({ total: 12345n }), phase: 'submitted', id: 'carried-1' });
  assert.deepEqual([r2.opened, r2.entry.id, r2.entry.phase], [true, 'carried-1', 'submitted']); assert.deepEqual(evs.map((e) => e.kind), ['journal']);
  chain.set('ab0003', { status: 'SucceedEntirely', blockHeight: 81 });
  const rr2 = await go.reconcile(); assert.equal(rr2[0].outcome, 'conflict'); assert.deepEqual(store.get('ps'), cur, 'I2: saved over a state it was not built on');
  await go.resolve(KEY, 'drop', { id: 'carried-1', storedHash: rr2[0].storedHash! }, { allowLanded: true });
  // without prevHash / prevPrivateState: the stored state now
  const r3 = await go.open({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', txIds: ['ab0004'], ttl: TTL, nextPrivateState: { total: cur.total + 1n } });
  assert.equal((await jo.get(KEY))!.prevHash, stateHash(cur)); chainNow = new Date(TTL + MARGIN + 1000);
  const rr3 = await go.reconcile(); chainNow = new Date('2026-12-19T12:00:00Z'); assert.deepEqual([rr3[0].entry?.id, rr3[0].outcome, jo.m.size], [r3.entry.id, 'dropped', 0]);
  console.log("ok B7 open(): durable 'submitting' entry (hex ids, TTL, era, network; a copy of the state), journal + beforeSubmit events; slot rules as callTx (B1 settle, PendingCallError); same id -> opened: false; settled by reconcile like callTx's (stored / I2 conflict / dropped past TTL)");
}

// ───────────── FABLE-REVIEW-G (0.1.1-rc1 review): the four must-fix repros as regressions, and the code-level recommendations ─────────────
// The review's own world (test/repro-g-common.ts in the review): one fake chain, store and SDK per case.
function worldG() {
  const GT = Date.parse('2026-12-19T13:00:00Z');
  const store = new Map<string, any>(); const chain = new Map<string, any>();
  const w: any = { store, chain, now: new Date('2026-12-19T12:00:00Z'), sent: [] as string[], land: true, n: 0, TTL: GT };
  w.providers = {
    privateStateProvider: { forContract: () => ({ get: async (k: string) => (store.has(k) ? store.get(k) : null), set: async (k: string, v: unknown) => { if (!w.noopSet) store.set(k, v); } }) },
    midnightProvider: { submitTx: async (f: any) => { w.sent.push(f.id); if (w.land) chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 7 }); return f.id; } },
  };
  w.sdk = {
    createUnprovenCallTx: async (_p: any, o: any) => { if (w.buildGate) await w.buildGate; const cur = store.get(o.privateStateId) ?? { total: 0n };
      return { private: { nextPrivateState: w.nextOf ? w.nextOf(cur) : { total: cur.total + 1n }, result: 'r', unprovenTx: { id: `ee${++w.n}`, ttl: GT } }, public: {} }; },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
    inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
  };
  w.fakeChain = { observe: async (ids: string[]) => { if (w.slow?.(ids)) await (w.gate ?? new Promise((r) => setTimeout(r, w.slowMs ?? 100))); for (const id of ids) { const r = chain.get(id); if (r) return { time: w.now, found: { txId: id, ...r }, network: 'g1' }; } return { time: w.now, found: null, network: 'g1' }; }, genesis: async () => 'g1' };
  w.journal = new MemoryJournalStore(); w.events = [] as GuardEvent[];
  w.guard = (extra: any = {}) => createCallGuard(w.providers, { journal: w.journal, sdk: w.sdk, chain: w.fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e: GuardEvent) => w.events.push(e), ...extra });
  return w;
}
const GMARGIN = 120_000;
// 23. must-fix 1 (I42 ①): open({ id }) took ANY entry with that id as "this call": a rebuilt tx B under the same app-level id
//     got opened: false, the caller submitted it, it landed, and nothing ever stored it (A's empty answer dropped the entry).
{
  const w = worldG(); const gg = w.guard(); w.store.set('ps', { total: 0n });
  const base = { contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x', ttl: w.TTL, prevPrivateState: { total: 0n } };
  const a = await gg.open({ ...base, id: 'call-1', txIds: ['aa01'], nextPrivateState: { total: 1n } });
  assert.equal(a.opened, true);
  const b: any = await gg.open({ ...base, id: 'call-1', txIds: ['bb02'], nextPrivateState: { total: 5n } }).then(() => null, (x) => x);
  assert.ok(b instanceof PendingCallError && wasNotSent(b), `the rebuilt tx under the same id was taken as the same call: ${b}`);
  assert.deepEqual([b.settled?.outcome, (await w.journal.get(keyOf('c1', 'ps')))?.txIds], ['pending', ['aa01']]);
  // the caller is told not to submit B; the same call again (same content) is still opened: false, nothing written
  const again = await gg.open({ ...base, id: 'call-1', txIds: ['aa01'], nextPrivateState: { total: 1n }, phase: 'submitted' });
  assert.deepEqual([again.opened, again.entry.txIds, again.entry.phase], [false, ['aa01'], 'submitting']);
  // A was never sent (the wallet refused it): dropped after TTL + margin, the device keeps 0, the slot is free again
  w.now = new Date(w.TTL + 10 * 60_000);
  const r = await gg.reconcile(); assert.deepEqual(r.map((x) => [x.outcome, x.reason]), [['dropped', 'expired']]); assert.equal(w.store.get('ps').total, 0n);
  console.log('ok FABLE-G must-fix 1: open() with the same id but another tx (rebuilt under the app id) -> PendingCallError (not sent), the journaled tx stays watched; the same call again -> opened: false');
}
// 24. must-fix 2 (I42 ③): open({ phase: 'submitted' }) without prevHash / prevPrivateState took "whatever is stored now" as the
//     call's base: I2 was void, a newer stored state (S2) was overwritten by the carried call's older candidate (S1).
{
  const w = worldG(); const gg = w.guard();
  w.store.set('ps', { total: 2n }); w.chain.set('aa01', { status: 'SucceedEntirely', blockHeight: 5 });
  const carried = { contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x', id: 'carried-T', phase: 'submitted' as const, txIds: ['aa01'], ttl: w.TTL, nextPrivateState: { total: 1n } };
  const e: any = await gg.open(carried).then(() => null, (x) => x);
  assert.ok(wasNotSent(e) && /needs prevHash or prevPrivateState/.test(e.message), String(e)); assert.equal(w.journal.m.size, 0);
  assert.deepEqual(await gg.reconcile(), []); assert.equal(w.store.get('ps').total, 2n);
  // carried with the state it was built on (S0): landed over another state -> conflict, never overwritten (I2 holds)
  await gg.open({ ...carried, prevHash: stateHash({ total: 0n }) });
  const r = await gg.reconcile(); assert.deepEqual(r.map((x) => x.outcome), ['conflict']); assert.equal(w.store.get('ps').total, 2n);
  console.log("ok FABLE-G must-fix 2: open({ phase: 'submitted' }) without the carried base -> refused (not sent, nothing journaled); with it, a newer stored state is a conflict, not overwritten");
}
// 25. must-fix 3 (I38): discard({ force }) removed a healthy, still pending entry only because its era differed, BEFORE TTL +
//     margin; the tx landed afterwards and its state was lost.
{
  const w = worldG(); w.land = false; w.store.set('ps', { total: 0n });
  const v9 = w.guard(); await v9.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).catch(() => {});
  const v10 = w.guard({ sdk: { ...w.sdk, era: 'v10' } });
  const [r] = await v10.reconcile(); assert.equal(r.outcome, 'pending');
  const rec: any = await v10.discard(r.key, { id: r.entry!.id, force: true, reason: 'looks stuck' }).then((x) => x, (x) => x);
  assert.ok(rec instanceof Error && /can still land/.test(rec.message), `force went before TTL + margin: ${rec?.action ?? rec}`);
  assert.ok(await w.journal.get(r.key), 'the refused force removed the entry');
  // it lands within its TTL: reconcile() on the v10 guard stores it (a landing is settled across eras, I37)
  w.chain.set('ee1', { status: 'SucceedEntirely', blockHeight: 9 });
  const st = await v10.reconcile(); assert.deepEqual(st.map((x) => [x.outcome, x.journal]), [['stored', 'removed']]); assert.equal(w.store.get('ps').total, 1n);
  // never lands: past TTL + margin it is undecidable (cross-era); the next call says force discard, not resolve(); force goes
  await v9.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).catch(() => {});
  w.now = new Date(w.TTL + GMARGIN); // exactly at TTL + margin: still pending (I17 boundary), force refused
  const at: any = await v10.discard(r.key, { id: (await w.journal.get(r.key))!.id, force: true, reason: 'gone' }).then((x) => x, (x) => x);
  assert.ok(at instanceof Error && /can still land/.test(at.message), String(at?.action ?? at));
  w.now = new Date(w.TTL + GMARGIN + 1000);
  const [u] = await v10.reconcile(); assert.deepEqual([u.outcome, u.reason], ['undecidable', 'cross-era']);
  const pe: any = await v10.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).then(() => null, (x) => x);
  assert.ok(pe instanceof PendingCallError && /discard\(key, \{ id, force: true, reason \}\)/.test(pe.message) && !/decide it with resolve\(\)/.test(pe.message), String(pe?.message));
  const gone = await v10.discard(u.key, { id: u.entry!.id, force: true, reason: 'checked: never landed' });
  assert.equal(gone?.action, 'force-discard'); assert.equal(w.journal.m.size, 0); assert.equal(w.store.get('ps').total, 1n);
  console.log('ok FABLE-G must-fix 3: force on an entry only its era keeps (I37) is refused until chain time passes TTL + margin; it lands meanwhile -> stored; after, undecidable (cross-era) -> PendingCallError says force discard; force goes');
}
// 26. must-fix 4 (I40): reconcile({ deadlineMs }) said journal: 'kept' for an entry it never looked at, while another settle
//     had already stored and removed it.
{
  const w = worldG(); w.land = false; const gg = w.guard(); const g2 = w.guard();
  w.store.set('p1', { total: 0n }); w.store.set('p2', { total: 0n });
  for (const ps of ['p1', 'p2']) await gg.callTx({ contractAddress: 'c1', privateStateId: ps, circuitId: 'x' }).catch(() => {});
  w.chain.set('ee2', { status: 'SucceedEntirely', blockHeight: 9 });
  w.slow = (ids: string[]) => ids.includes('ee1'); w.slowMs = 150;
  const p = gg.reconcile({ deadlineMs: 50 });
  await sleep(10);
  await g2.reconcile().catch(() => {});
  const rs = await p; const x = rs.find((y) => y.key === keyOf('c1', 'p2'))!;
  assert.equal(await w.journal.get(keyOf('c1', 'p2')), null); assert.equal(w.store.get('p2').total, 1n);
  assert.deepEqual([x.outcome, x.journal, x.reason], ['offline', 'unknown', 'not-looked-at']); assert.doesNotMatch(x.detail, /kept/);
  await sleep(200); // let the in-flight p1 settle end
  console.log("ok FABLE-G must-fix 4: an entry reconcile({ deadlineMs }) did not look at is offline / journal 'unknown' / reason 'not-looked-at' (another settle had stored and removed it)");
}
// 27. recommendations 2 (I44) and 9 (I45): a stored call never throws afterwards (an undefined candidate used to throw a
//     SyntaxError after the save); one hand-over per call (an SDK retry of submitTx is refused, no second beforeSubmit).
{
  const w = worldG(); w.store.set('pu', { total: 0n }); w.nextOf = () => undefined;
  const gg = w.guard();
  const r = await gg.callTx({ contractAddress: 'c1', privateStateId: 'pu', circuitId: 'x' });
  assert.deepEqual([r.status, r.journal, r.private.nextPrivateState, r.cleanup, w.store.get('pu'), w.journal.m.size], ['SucceedEntirely', 'removed', undefined, [], undefined, 0]);
  w.nextOf = undefined;
  // an SDK that retries submitTx after a transport error (the first send arrived and landed): refused, the call still settles
  let subs = 0; let fail = true; const sdkR = { ...w.sdk, submitTxAsync: async (p: any, o: any) => { try { return await p.midnightProvider.submitTx(o.unprovenTx); } catch { return p.midnightProvider.submitTx(o.unprovenTx); } } };
  const provR = { ...w.providers, midnightProvider: { submitTx: async (f: any) => { subs++; w.chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 8 }); if (fail) { fail = false; throw new Error('socket hang up ECONNRESET'); } return f.id; } } };
  const evs: GuardEvent[] = [];
  const gr = createCallGuard(provR, { journal: w.journal, sdk: sdkR, chain: w.fakeChain, waitMs: 5, pollMs: 1, refusedSettleMs: 5, onEvent: (e) => evs.push(e) });
  w.store.set('pr', { total: 0n });
  const rr = await gr.callTx({ contractAddress: 'c1', privateStateId: 'pr', circuitId: 'x' });
  assert.deepEqual([rr.status, subs, evs.filter((e) => e.kind === 'beforeSubmit').length, w.store.get('pr').total], ['SucceedEntirely', 1, 1, 1n]);
  console.log('ok FABLE-G rec 2 / 9: an undefined candidate is stored and returned (no throw after stored, I44); an SDK retry of submitTx is refused: 1 send, 1 beforeSubmit, stored (I45)');
}
// 28. recommendations 3 (I43), 4, 5 (I46), 7, 8: wrap() refuses another era's handle and honours circuitIds; open({ era });
//     the guard's era is read once; this run's own pre-submit leftover does not block its next call for maxBuildMs.
{
  const w = worldG(); w.store.set('ps', { total: 0n }); const gg = w.guard();
  const deployed = { contractAddress: 'c1', compiledContract: {}, era: 'v9', callTx: { x: async () => {}, y: async () => {} } };
  assert.throws(() => gg.wrap({ ...deployed, era: 'v8' }, { privateStateId: 'ps' }), /handle of ledger era v8, but this guard builds and reads era v9/);
  const wr = gg.wrap(deployed, { privateStateId: 'ps', circuitIds: ['x'] });
  const ny: any = await wr.callTx.y().then(() => null, (e) => e); assert.ok(ny instanceof NotSentError && /not checked when this contract was found/.test(ny.message)); assert.equal(w.journal.m.size, 0);
  assert.equal((await wr.callTx.x()).status, 'SucceedEntirely');
  assert.throws(() => gg.wrap(deployed, { privateStateId: 'ps', circuitIds: ['zz'] }), /circuitIds/); assert.throws(() => gg.wrap(deployed, { privateStateId: 'ps', circuitIds: [] }), /circuitIds/);
  // open({ era }): a carried v10 entry on a v9 guard is never dropped (I37): past TTL + margin it is undecidable
  const o = await gg.open({ contractAddress: 'c1', privateStateId: 'pe', circuitId: 'x', txIds: ['ab10'], ttl: w.TTL, nextPrivateState: { total: 1n }, prevPrivateState: null, phase: 'submitted', era: 'v10' });
  assert.equal(o.entry.era, 'v10'); w.now = new Date(w.TTL + GMARGIN + 1000);
  assert.deepEqual((await gg.reconcile()).map((x) => [x.outcome, x.reason]), [['undecidable', 'cross-era']]);
  await gg.discard(o.key, { id: o.entry.id, force: true, reason: 'test' }); w.now = new Date('2026-12-19T12:00:00Z');
  // I46: sdk.era is read once; a later change is not seen (entries and decisions keep the guard's era)
  const sdk10 = { ...w.sdk, era: 'v10' }; const g10 = w.guard({ sdk: sdk10 }); sdk10.era = 'v9'; w.land = false;
  const e10: any = await g10.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).then(() => null, (e) => e);
  assert.ok(e10 instanceof CallNotStoredError && e10.entry.era === 'v10', String(e10));
  w.now = new Date(w.TTL + GMARGIN + 1000);
  assert.deepEqual((await g10.reconcile()).map((x) => x.outcome), ['dropped']); // v10 entry, v10 guard: same era, dropped
  w.now = new Date('2026-12-19T12:00:00Z'); w.land = true;
  // recommendation 7: a 'built' entry of THIS run (its remove failed earlier) is a leftover once this guard holds the key
  const me = nodeLiveness().me();
  await w.journal.put({ key: keyOf('c1', 'ps'), id: 'mine-built', contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x', phase: 'built', owner: me, createdAt: 'x', updatedAt: new Date().toISOString() } as any);
  const ok7 = await gg.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' });
  assert.equal(ok7.status, 'SucceedEntirely');
  const healed: any = w.events.find((e: any) => e.kind === 'settled' && e.entry.id === 'mine-built'); assert.deepEqual([healed?.outcome, healed?.reason], ['dropped', 'never-sent']);
  // ... while one of another live process stays busy (test 17), and an older run of this pid is dead (test 11)
  console.log("ok FABLE-G rec 3 / 4 / 5 / 7: wrap() refuses a v8 handle and honours circuitIds (NotSentError); open({ era }) keeps the carried era (I37 undecidable, never dropped); sdk.era read once (I46); this run's own 'built' leftover is dropped (never-sent), the call goes on");
}
// 29. recommendation 6 (I40): an InvariantError is never swallowed: in the background after a deadline it is a 'warning'
//     event (code 'invariant') and goes to a running watch's onError; in the foreground reconcile() throws it with the pass's
//     results, and watch() hands those to onChange before onError. Optional DiscardOptions.storedHash (I32) is compared.
{
  const w = worldG(); w.store.set('pa', { total: 0n }); w.store.set('pb', { total: 0n }); w.land = false;
  const gg = w.guard();
  for (const ps of ['pa', 'pb']) await gg.callTx({ contractAddress: 'c1', privateStateId: ps, circuitId: 'x' }).catch(() => {});
  w.chain.set('ee1', { status: 'SucceedEntirely', blockHeight: 9 }); w.noopSet = true; // a store whose set() keeps nothing: I5
  let open1!: () => void; w.gate = new Promise<void>((r) => { open1 = r; }); w.slow = (ids: string[]) => ids.includes('ee1');
  const errs: unknown[] = []; const seen: SettleResult[][] = [];
  const wt = gg.watch({ minMs: 60_000, maxMs: 60_000, offlineMs: 60_000, deadlineMs: 30, onChange: (rs) => seen.push(rs), onError: (e) => errs.push(e) });
  await until(() => seen.length >= 1, 'the first watch pass');
  assert.deepEqual(seen[0].map((x) => [x.outcome, x.journal]), [['busy', 'unknown'], ['offline', 'unknown']]);
  open1(); await until(() => errs.length >= 1, 'the background InvariantError in onError');
  assert.ok(errs[0] instanceof InvariantError && (errs[0] as InvariantError).id === 'I5');
  const warn: any = w.events.find((e: any) => e.kind === 'warning' && e.code === 'invariant'); assert.match(warn?.detail ?? '', /invariant I5/);
  const late: any = w.events.filter((e: any) => e.kind === 'settled' && e.entry.id === seen[0][0].entry?.id).at(-1); assert.deepEqual([late.outcome, late.reason], ['offline', 'invariant']);
  wt.stop(); w.slow = undefined;
  // foreground: thrown at the end, with every entry's result; watch: onChange gets them, then onError
  const fg: any = await gg.reconcile().then(() => null, (e) => e);
  assert.ok(fg instanceof InvariantError && Array.isArray(fg.results), String(fg));
  assert.deepEqual(fg.results.map((x: SettleResult) => [x.outcome, x.reason ?? null]), [['offline', 'invariant'], ['pending', 'not-on-chain']]);
  const seen2: SettleResult[][] = []; const errs2: unknown[] = [];
  const w2 = gg.watch({ minMs: 60_000, maxMs: 60_000, offlineMs: 60_000, onChange: (rs) => seen2.push(rs), onError: (e) => errs2.push(e) });
  await until(() => errs2.length >= 1, 'the watch onError'); w2.stop();
  assert.equal(seen2.length, 1); assert.deepEqual(seen2[0].map((x) => x.outcome), ['offline', 'pending']);
  w.noopSet = false; assert.deepEqual((await gg.reconcile()).map((x) => x.outcome), ['stored', 'pending']);
  // DiscardOptions.storedHash: a damaged entry (no TTL) is undecidable with the storedHash it was shown; force with another
  // stored state -> StaleDecisionError, nothing changed; with the shown one it goes
  const kb = keyOf('c1', 'pb'); const eb = (await w.journal.get(kb))!; await w.journal.put({ ...eb, ttl: undefined } as any);
  const [ub] = await gg.reconcile(); assert.deepEqual([ub.outcome, ub.reason], ['undecidable', 'no-tx-ids-or-ttl']);
  w.store.set('pb', { total: 42n });
  const stale: any = await gg.discard(kb, { id: ub.entry!.id, force: true, reason: 'x', storedHash: ub.storedHash }).then(() => null, (e) => e);
  assert.ok(stale instanceof Error && stale.constructor.name === 'StaleDecisionError', String(stale)); assert.ok(await w.journal.get(kb));
  await assert.rejects(gg.discard(kb, { id: ub.entry!.id, force: true, reason: 'x', storedHash: '' }), /storedHash/);
  const [ub2] = await gg.reconcile();
  assert.equal((await gg.discard(kb, { id: ub2.entry!.id, force: true, reason: 'x', storedHash: ub2.storedHash }))?.action, 'force-discard');
  console.log("ok FABLE-G rec 6: background InvariantError -> 'warning' (invariant) + settled reason 'invariant' + watch onError; foreground -> thrown with err.results, watch onChange then onError; discard({ storedHash }) compared (StaleDecisionError when it changed)");
}
// 30. B1 watch wake-ups (ui React lane): an idle watch (nothing open at its last pass) must look again when (a) callTx is
//     refused with a PendingCallError WITHOUT `settled` because another call holds the private state (busy: another tab
//     or process; its entry may be left behind with nobody else watching), after offlineMs; and (b) a reconcile() the app
//     calls itself (portable importBackup: open() then reconcile()) shows an entry still open, by the same rules as after a
//     pass. Neither wakes it sooner than minMs, and repeated wake-ups give one pass per delay (no busy loop).
{
  const w = worldG(); w.store.set('ps', { total: 0n }); w.land = false;
  let lists = 0; const l0 = w.journal.list.bind(w.journal); w.journal.list = async () => { if (!ASIDE.test(new Error().stack ?? '')) lists++; return l0(); }; // a watch pass, not callTx's look for refused calls (checkAside)
  const gA = w.guard(); const gB = w.guard(); // two tabs over one journal and one store (one in-process lock per key)
  const seen: SettleResult[][] = [];
  const wa = gA.watch({ minMs: 5, maxMs: 400, offlineMs: 40, onChange: (rs) => seen.push(rs) });
  await until(() => seen.length >= 1, 'the first pass'); assert.deepEqual(seen[0], []);
  const idle = lists; await sleep(80); assert.equal(lists, idle, 'an idle watch ran with nothing open');
  // (a) tab B's call holds the key while it builds; tab A's call is refused: busy, nothing settled
  let openBuild!: () => void; w.buildGate = new Promise<void>((r) => { openBuild = r; });
  const pb = gB.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).then(() => null, (e) => e);
  await until(() => w.journal.m.size === 1, "B's reservation");
  const pe: any = await gA.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).then(() => null, (e) => e);
  assert.ok(pe instanceof PendingCallError && wasNotSent(pe) && pe.settled === undefined, `busy refusal without settled: ${pe}`);
  const t0 = performance.now(); await until(() => lists > idle, 'the pass after the busy refusal', 2000);
  assert.ok(performance.now() - t0 >= 30, `woken sooner than offlineMs (${Math.round(performance.now() - t0)} ms)`);
  // no busy loop: tab A keeps retrying while B holds the key; one pass per offlineMs at most
  const h0 = lists; const tH = performance.now(); let tries = 0;
  while (performance.now() - tH < 200) { await gA.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).catch(() => {}); tries++; await sleep(2); }
  const passes = lists - h0; const bound = Math.ceil((performance.now() - tH) / 40) + 2;
  assert.ok(tries >= 20 && passes <= bound, `${passes} passes for ${tries} busy refusals in ${Math.round(performance.now() - tH)} ms (bound ${bound})`);
  // B goes on: submitted, not on chain within its waitMs -> pending. Tab B has no watch; tab A's watch settles it.
  w.buildGate = undefined; openBuild();
  const eb: any = await pb; assert.ok(eb instanceof CallNotStoredError && eb.outcome === 'pending', String(eb));
  await until(() => seen.some((rs) => rs.some((r) => r.outcome === 'pending')), "tab A's watch sees B's pending entry");
  w.chain.set(w.sent.at(-1), { status: 'SucceedEntirely', blockHeight: 9 });
  await until(() => seen.at(-1)?.[0]?.outcome === 'stored', "tab A's watch stores B's landing");
  assert.deepEqual([w.store.get('ps').total, w.journal.m.size], [1n, 0]);
  console.log(`ok B1 watch woken by a busy PendingCallError (no settled): first pass after >= offlineMs, ${passes} passes for ${tries} busy refusals in 200 ms (no busy loop); it then stores the other tab's call, which nobody else watched`);
  // (b) a reconcile() the app calls itself: portable importBackup journals a carried call with open(), then reconcile()
  const idle2 = lists; await sleep(80); assert.equal(lists, idle2, 'idle again');
  const before = { total: 1n };
  const op = await gA.open({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x', txIds: ['cc30'], ttl: w.TTL, nextPrivateState: { total: 2n }, prevPrivateState: before, phase: 'submitted', id: 'carried-30' });
  assert.equal(op.opened, true);
  const rs = await gA.reconcile(); assert.deepEqual(rs.map((r) => [r.entry?.id, r.outcome]), [['carried-30', 'pending']]);
  const after = lists; const t1 = performance.now();
  await until(() => lists > after, 'the pass after the outside reconcile', 2000);
  assert.ok(performance.now() - t1 >= 3, 'woken sooner than minMs');
  // the app keeps calling reconcile() itself: the watch still asks at its own pace (pending: within [minMs, maxMs])
  const h1 = lists; const tR = performance.now(); let outside = 0;
  while (performance.now() - tR < 150) { await gA.reconcile(); outside++; await sleep(3); }
  // a pending entry is asked again at clamp(retryAfterMs) = maxMs (400 ms) here, whoever told the watch: not once per outside call
  const own = lists - h1 - outside; assert.ok(outside >= 20 && own >= 0 && own <= Math.ceil((performance.now() - tR) / 400) + 1, `${own} own passes beside ${outside} outside reconciles`);
  w.chain.set('cc30', { status: 'SucceedEntirely', blockHeight: 10 });
  await until(() => w.journal.m.size === 0, 'the carried call settled by the watch'); assert.deepEqual(w.store.get('ps'), { total: 2n });
  // an outside reconcile with nothing open (or only settled-and-removed entries) wakes nothing
  const idle3 = lists; await gA.reconcile(); await sleep(60); assert.equal(lists, idle3 + 1, 'an empty outside reconcile woke the watch');
  wa.stop();
  console.log(`ok B1 watch woken by a reconcile() the app called itself (open() + reconcile(), as portable importBackup): it asks again by its own rules (${own} own passes beside ${outside} outside reconciles in 150 ms) and settles the carried call; an empty one wakes nothing`);
}
// 30 (c). The same for a PendingCallError without `settled` thrown inside the call (its slot is being written by another
//     process: create() refused, the entry not readable yet): the watch looks again after offlineMs and finds the entry.
{
  const w = worldG(); w.store.set('ps', { total: 0n });
  let writing = false; const c0 = w.journal.create.bind(w.journal), g0 = w.journal.get.bind(w.journal);
  w.journal.create = async (e: any) => (writing ? false : c0(e)); w.journal.get = async (k: string) => (writing ? null : g0(k));
  let lists = 0; const l0 = w.journal.list.bind(w.journal); w.journal.list = async () => { if (!ASIDE.test(new Error().stack ?? '')) lists++; return l0(); }; // a watch pass, not callTx's look for refused calls (checkAside)
  const gA = w.guard(); const seen: SettleResult[][] = [];
  const wa = gA.watch({ minMs: 5, maxMs: 400, offlineMs: 40, onChange: (rs) => seen.push(rs) });
  await until(() => seen.length >= 1, 'the first pass'); const idle = lists; await sleep(60); assert.equal(lists, idle, 'idle');
  writing = true;
  const pe: any = await gA.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).then(() => null, (e) => e);
  assert.ok(pe instanceof PendingCallError && wasNotSent(pe) && pe.settled === undefined && /being written by another process/.test(pe.message), String(pe));
  // the other process's entry becomes readable: a call of its own, submitted, not on chain yet
  const prev = w.store.get('ps'); const next = { total: 5n };
  assert.equal(await c0({ key: keyOf('c1', 'ps'), id: 'other-proc', contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x', phase: 'submitted', owner: { pid: 2 ** 22 + 9, host: hostname(), run: 'gone' }, prevHash: stateHash(prev), nextHash: stateHash(next), nextPrivateState: next, txIds: ['dd30'], ttl: new Date(w.TTL).toISOString(), network: 'g1', createdAt: 'x', updatedAt: new Date().toISOString() } as any), true);
  writing = false;
  await until(() => lists > idle, 'the pass after the refusal', 2000);
  await until(() => seen.some((rs) => rs.some((r) => r.entry?.id === 'other-proc' && r.outcome === 'pending')), "the other process's entry, pending");
  w.chain.set('dd30', { status: 'SucceedEntirely', blockHeight: 11 });
  await until(() => w.journal.m.size === 0, 'stored by the watch'); assert.deepEqual(w.store.get('ps'), next);
  wa.stop();
  console.log("ok B1 watch woken by a PendingCallError without settled from inside the call (slot being written by another process): it looks again and stores that process's call");
}
// 30 (d). The real path of (b): portable importBackup itself (test/portable.fixture.ts: fake vault over the official Level
//     store, real guard) on a device whose watch is idle. The import journals the carried call with open() and its one
//     reconcile() shows it pending; the watch then asks by its own rules and stores the call when it lands. Without the
//     wake-up (X69) the watch stays idle and the carried call waits for the next callTx, 'online' or restart.
{
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  const v30 = (n: number) => ({ votes: BigInt(n), tag: 'w30', bytes: new Uint8Array([n & 255, 1]) });
  await a.vault.forContract(A1).set('s1', v30(1));
  await doImport(b, (await backupOf(a)).file); // B holds A's point: the next import's base is 'same'
  let lists = 0; const l0 = b.journal.list.bind(b.journal); b.journal.list = async () => { if (!ASIDE.test(new Error().stack ?? '')) lists++; return l0(); };
  const seen: SettleResult[][] = [];
  const wb = b.guard.watch({ minMs: 5, maxMs: 400, offlineMs: 40, onChange: (rs) => seen.push(rs) });
  await until(() => seen.length >= 1, 'the first pass'); assert.deepEqual(seen[0], []);
  const idle = lists; await sleep(80); assert.equal(lists, idle, 'an idle watch ran with nothing open');
  const p = await pendingCall(a, A1, 's1', v30(5)); // A's call, submitted, not on chain yet
  const k = sk(b, A1, 's1');
  const row = rowOf(await doImport(b, (await backupOf(a)).file), k);
  assert.deepEqual([row.verdict, row.base, row.outcome], ['carried', 'same', 'pending'], JSON.stringify(row));
  const t0 = performance.now();
  await until(() => seen.some((rs) => rs.some((r) => r.key === k && r.outcome === 'pending')), "the watch's own pass after importBackup", 2000);
  const woke = Math.round(performance.now() - t0);
  net.landed.set(p.tx, 'SucceedEntirely');
  await until(() => seen.some((rs) => rs.some((r) => r.key === k && r.outcome === 'stored')), 'the watch stores the carried call', 3000);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v30(5));
  assert.equal((await b.guard.pending()).entries.length, 0);
  wb.stop();
  console.log(`ok B1 watch woken by portable importBackup itself (carried call, base same, pending): its own pass ${woke} ms after the import, then it stores the call when it lands (device B ${v30(5).votes})`);
}

// ───────────── 31. S8 (2026-12-22): T3-RESULT resend, REPORT §2 마 / 아, REPORT §3 real ledger txs and hand mutants ─────────────
{
  const { toHex, fromHex, encode } = await import('../src/core/codec.ts');
  const { indexerChain } = await import('../src/chain/indexer.ts');
  const DEAD = { pid: 2 ** 22 + 9, host: hostname(), run: 'gone' };
  // A world whose node applies one tx id once (replay protection: a later copy of an id that arrived changes nothing) and
  // whose chain shows an arrived tx after lagMs; its bytes are { id, ttl } as text (Sdk.txBytes / fromBytes).
  const world31 = (o: { lose?: number; lagMs?: number; bytes?: boolean; refuse?: boolean } = {}) => {
    const w: any = { now: Date.parse('2026-12-22T12:00:00Z'), arrived: new Map<string, number>(), got: [] as string[], lose: o.lose ?? 0, builds: 0, state: { total: 0n }, j: new MemoryJournalStore(), refuse: !!o.refuse };
    const bytesOf = (f: any) => new TextEncoder().encode(JSON.stringify({ id: f.id, ttl: f.ttl }));
    w.providers = { privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
      midnightProvider: { submitTx: async (f: any) => {
        w.got.push(toHex(bytesOf(f)));
        if (w.refuse) throw Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'User rejected' });
        if (w.lose > 0) { w.lose--; throw new Error('socket hang up ECONNRESET'); } // the bytes never reached the node
        if (!w.arrived.has(f.id)) w.arrived.set(f.id, w.now); return f.id; } } };
    w.sdk = { era: 'v9',
      createUnprovenCallTx: async () => { w.builds++; return { private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id: `ab${w.builds.toString(16).padStart(4, '0')}`, ttl: w.now + 600_000 } } }; },
      submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx),
      inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
      ...(o.bytes === false ? {} : { txBytes: bytesOf, fromBytes: (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) }) };
    w.chain = { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.arrived.has(i) && w.arrived.get(i) + (o.lagMs ?? 0) <= w.now); return { time: new Date(w.now), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 3 } : null }; } };
    w.guard = (x: any = {}) => createGuardCore(w.providers, { journal: w.j, chain: w.chain, sdk: w.sdk, liveness: nodeLiveness(), waitMs: 20, pollMs: 2, refusedSettleMs: 5, ...x });
    w.call = (g: any) => g.callTx({ contractAddress: 'c31', privateStateId: 'p31', circuitId: 'x' }).then((v: any) => ({ v }), (e: any) => ({ e }));
    return w;
  };
  const K31 = keyOf('c31', 'p31');
  // (a) the bytes did not reach the node (cut off): callTx leaves the entry with the bytes journaled; reconcile() sends the
  //     same bytes again (no rebuild, no new proof) and stores the call. Was: pending until TTL + margin, then dropped.
  { const w = world31({ lose: 1 }); const g = w.guard();
    const r = await w.call(g); assert.ok(r.e instanceof CallNotStoredError && r.e.outcome === 'pending', String(r.e));
    const e = await w.j.get(K31); assert.equal(e?.tx, w.got[0], 'the bytes are journaled as they went'); assert.equal(e?.resent, undefined);
    const [x] = await g.reconcile(); assert.deepEqual([x.outcome, x.journal], ['stored', 'removed'], x.detail); assert.match(x.detail, /sent again as it was \(1 of 3, the same tx ids\)/);
    assert.deepEqual([w.got.length, w.got[1] === w.got[0], w.builds, w.state.total, w.j.m.size], [2, true, 1, 1n, 0]); }
  // (b) T3: the device died right before submitTx (a 'submitting' entry with its bytes, owner gone). Restart: reconcile()
  //     sends it; a callTx on the same state settles it the same way first (B1) and then goes on
  for (const how of ['reconcile', 'callTx'] as const) {
    const w = world31(); const f = { id: 'ab0f00', ttl: w.now + 600_000 }; const hex = toHex(w.sdk.txBytes(f));
    await w.j.put({ key: K31, id: 'cut', contractAddress: 'c31', privateStateId: 'p31', circuitId: 'x', phase: 'submitting', owner: DEAD, prevHash: stateHash(w.state), nextHash: stateHash({ total: 1n }), nextPrivateState: { total: 1n },
      txIds: [f.id], ttl: new Date(f.ttl).toISOString(), tx: hex, network: 'g', era: 'v9', createdAt: 'x', updatedAt: new Date().toISOString() } as any);
    const g = w.guard();
    if (how === 'reconcile') { const [x] = await g.reconcile(); assert.equal(x.outcome, 'stored', x.detail); }
    else { const r = await w.call(g); assert.ok(r.v?.status === 'SucceedEntirely', String(r.e)); }
    assert.deepEqual([w.got[0], w.state.total, w.j.m.size], [hex, how === 'reconcile' ? 1n : 2n, 0], how);
  }
  // (c) no double apply: the first copy did arrive (the indexer is just late); the copy sent again changes nothing on the
  //     node (one id, applied once) and the call is stored once
  { const w = world31({ lagMs: 60_000 }); const g = w.guard();
    const r = await w.call(g); assert.ok(r.e instanceof CallNotStoredError && r.e.outcome === 'pending', String(r.e));
    const [x] = await g.reconcile(); assert.deepEqual([x.outcome, x.reason], ['pending', 'resent'], x.detail);
    assert.deepEqual([w.got.length, w.got[0] === w.got[1], w.arrived.size], [2, true, 1], 'same bytes, one arrival');
    w.now += 61_000; const [y] = await g.reconcile(); assert.equal(y.outcome, 'stored', y.detail); assert.equal(w.state.total, 1n, 'applied once'); }
  // (d) never sent again: a call the wallet refused; past RESEND_MAX; at or past its TTL; an SDK without txBytes / fromBytes;
  //     and bytes that do not carry the entry's id (I47: InvariantError, nothing sent)
  { const w = world31({ refuse: true }); const g = w.guard(); const r = await w.call(g); assert.ok(r.e instanceof WalletRefusedError);
    w.refuse = false; const [x] = await g.reconcile(); assert.deepEqual([x.outcome, x.reason, w.got.length], ['pending', 'refused-until-ttl', 1]); }
  { const w = world31({ lose: 9 }); const g = w.guard(); await w.call(g);
    for (let i = 0; i < 5; i++) await g.reconcile(); assert.equal(w.got.length, 1 + 3, 'at most RESEND_MAX sends again'); assert.equal((await w.j.get(K31))?.resent, 3); }
  { const w = world31({ lose: 1 }); const g = w.guard(); await w.call(g); w.now += 600_000;
    const [x] = await g.reconcile(); assert.deepEqual([x.outcome, x.reason, w.got.length], ['pending', 'not-on-chain', 1], 'not at its TTL'); }
  { const w = world31({ lose: 1, bytes: false }); const g = w.guard(); await w.call(g); assert.equal((await w.j.get(K31))?.tx, undefined);
    const [x] = await g.reconcile(); assert.deepEqual([x.outcome, x.reason, w.got.length], ['pending', 'not-on-chain', 1]); }
  { const w = world31({ lose: 1 }); const g = w.guard(); await w.call(g); const e = (await w.j.get(K31))!;
    await w.j.put({ ...e, tx: toHex(w.sdk.txBytes({ id: 'ab0bad', ttl: Date.parse(e.ttl!) })) } as any);
    const err: any = await g.reconcile().then(() => null, (y) => y); assert.ok(err instanceof InvariantError && err.id === 'I47', String(err));
    const [x] = err.results; assert.deepEqual([x.outcome, x.reason, w.got.length], ['offline', 'invariant', 1], x.detail); assert.ok(await w.j.get(K31), 'kept'); }
  // (e) S8: a call the wallet refused (relayed after all) beside the slot shows landed: the slot's cut-off call is not sent
  //     again (it could land too); the refused one is a person's ('double-landing'), the cut-off one stays pending
  { const w = world31({ refuse: true }); const g = w.guard(); const r = await w.call(g); assert.ok(r.e instanceof WalletRefusedError);
    w.refuse = false; w.lose = 1; const n = await w.call(g); assert.ok(n.e instanceof CallNotStoredError && n.e.outcome === 'pending', String(n.e));
    w.arrived.set('ab0001', w.now); // the refused call was relayed and lands now
    const xs = await g.reconcile(); const slot = xs.find((x) => x.key === K31)!, side = xs.find((x) => x.key !== K31)!;
    assert.deepEqual([slot.outcome, slot.reason, side.outcome, side.reason, w.got.length], ['pending', 'not-on-chain', 'conflict', 'double-landing', 2], `${slot.detail} | ${side.detail}`);
    assert.match(slot.detail, /refused on this private state shows landed \(it was relayed\), so its journaled transaction was not sent again/); }
  console.log('ok S8 I47 (T3-RESULT): a cut-off call is sent again with its journaled bytes (same bytes, no rebuild) by reconcile() and by callTx settling the slot; a copy that already arrived changes nothing (stored once); never for a refused call, past 3 sends, at its TTL, without txBytes, or bytes with another id (I47), or while a refused call beside it shows landed (S8)');
  // (f) I48 (ACCEPTANCE-RC3 #9, R4): a store that knows its network (vault checkNetwork()) is asked before anything is
  //     reserved, built or proved (callTx), before open() journals, and before a journaled call is sent again. Was: only
  //     the vault's open() / join() asked, so a page that kept its handle proved and sent a call whose state could not be saved.
  { const wrong = () => Object.assign(new Error('this store belongs to another network'), { name: 'VaultNetworkError', code: 'CALL_GUARD_VAULT_FOREIGN_NETWORK' });
    { const w = world31(); let asked = 0, away = true; w.providers.privateStateProvider.checkNetwork = async () => { asked++; if (away) throw wrong(); }; const evs: any[] = []; const g = w.guard({ onEvent: (e: any) => evs.push(e) });
      const r = await w.call(g); assert.ok(wasNotSent(r.e) && r.e instanceof NotSentError, String(r.e)); assert.deepEqual([r.e.name, r.e.message, r.e.cause?.name, r.e.cause?.code], ['NotSentError', 'this store belongs to another network', 'VaultNetworkError', 'CALL_GUARD_VAULT_FOREIGN_NETWORK']);
      assert.deepEqual([asked, w.builds, w.got.length, w.j.m.size, evs.filter((e) => e.kind === 'journal').length], [1, 0, 0, 0, 0], 'nothing reserved, built, proved or sent');
      const o: any = await g.open({ contractAddress: 'c31', privateStateId: 'p31', circuitId: 'x', txIds: ['ab0fff'], ttl: new Date(w.now + 600_000), nextPrivateState: { total: 1n } }).then(() => null, (e: any) => e);
      assert.ok(wasNotSent(o), String(o)); assert.equal(o.cause?.name, 'VaultNetworkError'); assert.deepEqual([asked, w.j.m.size], [2, 0], 'open() journals nothing');
      away = false; const ok = await w.call(g); assert.equal(ok.v?.status, 'SucceedEntirely', String(ok.e)); assert.deepEqual([w.state.total, w.j.m.size], [1n, 0], 'back on its network: the same guard sends'); }
    { const w = world31({ lose: 1 }); let away = false; w.providers.privateStateProvider.checkNetwork = async () => { if (away) throw wrong(); }; const g = w.guard(); await w.call(g); away = true;
      const [x] = await g.reconcile(); assert.deepEqual([x.outcome, x.journal, w.got.length], ['pending', 'kept', 1], x.detail); assert.match(x.detail, /the private-state store refused \(this store belongs to another network\), so its journaled transaction was not sent again/);
      away = false; const [y] = await g.reconcile(); assert.deepEqual([y.outcome, w.got.length], ['stored', 2], y.detail); }
    { const w = world31(); w.providers.privateStateProvider.checkNetwork = 'not a function'; const r = await w.call(w.guard()); assert.ok(r.v, String(r.e)); }
    console.log('ok I48 a store of another network (checkNetwork() throws): callTx reserves, builds, proves and sends nothing, open() journals nothing (NotSentError with the store\'s error as cause), a cut-off call is not sent again; a store without checkNetwork() is not asked'); }
  // (g) I17 (R4): a fresh call left 'pending' that reconcile() can send again says to ask within 30 s, not at its TTL + margin
  //     (~12 minutes); settlesAfter still names the end. One that cannot be sent again keeps the long wait.
  { const long = 600_000 + 120_000;
    const at = async (o: any, then: (w: any) => void = () => {}) => { const w = world31({ lose: 1, ...o }); const r = await w.call(w.guard()); then(w); assert.equal(r.e?.outcome, 'pending', String(r.e)); return r.e; };
    const soon = await at({}); assert.equal(soon.retryAfterMs, 30_000); assert.equal(Date.parse(soon.settlesAfter) - Date.parse(soon.chainTime), long);
    assert.equal((await at({ bytes: false })).retryAfterMs, long, 'no bytes journaled: nothing to send again');
    { const w = world31({ refuse: true }); const r = await w.call(w.guard()); assert.ok(r.e instanceof WalletRefusedError); const [x] = await w.guard().reconcile(); assert.ok(x.retryAfterMs! > 30_000, 'a refused call is never sent again'); }
    { const w = world31({ lose: 9 }); const g = w.guard(); await w.call(g); for (let i = 0; i < 4; i++) await g.reconcile(); const [x] = await g.reconcile(); assert.equal(x.retryAfterMs, long, 'past RESEND_MAX'); }
    console.log('ok I17 a fresh pending call that can be sent again: retryAfterMs 30 s (was TTL + margin, 12 min), settlesAfter unchanged; without journaled bytes, refused, or past 3 sends: until TTL + margin'); }
  // (h) R4: each error class carries its own name (a log or JSON of the error said "Error")
  { const w = world31({ lose: 1 }); const r = await w.call(w.guard()); assert.equal(r.e.name, 'CallNotStoredError'); w.lose = 1;
    await w.j.put({ ...(await w.j.get(K31))!, tx: undefined } as any); const p = await w.call(w.guard()); assert.ok(p.e instanceof PendingCallError); assert.equal(p.e.name, 'PendingCallError'); assert.match(String(p.e), /^PendingCallError: call-guard: /);
    assert.equal(new CoinConflictError([{ other: { label: 'x', pid: 1 }, zswap: ['n'], dust: [] } as any]).name, 'CoinConflictError');
    assert.deepEqual([new JournalUnreadableError('k'.repeat(64), new Error('x')).name, new JournalOwnershipError('k'.repeat(64)).name], ['JournalUnreadableError', 'JournalOwnershipError']);
    console.log('ok R4 error names: CallNotStoredError, PendingCallError, CoinConflictError, JournalUnreadableError, JournalOwnershipError'); }

  // ── REPORT §3: real ledger-v9 transactions through loadSdk().inspect (the only code that reads real txs) ──
  const L: any = await import('@midnightntwrk/ledger-v9'); const { LedgerTransaction }: any = await import('@midnightntwrk/midnight-js-types');
  const realTx = (ttl1: string, ttl2: string, seed: number) => {
    const skz = L.ZswapSecretKeys.fromSeed(new Uint8Array(32).fill(seed));
    const coin = L.createShieldedCoinInfo(L.shieldedToken().raw, 1000n);
    const offer = L.ZswapOffer.fromOutput(L.ZswapOutput.new(coin, 0, skz.coinPublicKey, skz.encryptionPublicKey), coin.type, coin.value);
    const tx = L.Transaction.fromParts('undeployed', offer, undefined, L.Intent.new(new Date(ttl1))).addIntent({ tag: 'specific', value: 2 }, L.Intent.new(new Date(ttl2)));
    return LedgerTransaction.fromBytes('v9', 'Finalized', tx.mockProve().serialize()); // the handle midnight-js 6 gives submitTx
  };
  const real = await loadSdk();
  const h1 = realTx('2027-01-01T05:00:00.000Z', '2027-01-01T04:59:30.000Z', 7);
  const ids1 = [...h1.deserialize({ v9: L.Transaction }).identifiers()].map(String);
  const got1 = real.inspect(h1);
  assert.equal(ids1.length, 3); assert.deepEqual(got1.txIds, ids1, 'every identifier of the tx (REPORT §3 H8: not only the first)');
  assert.equal(got1.ttl, Date.parse('2027-01-01T04:59:30.000Z'), 'the smallest intent TTL in epoch MILLISECONDS (REPORT §3 H1: not seconds)');
  assert.equal(typeof real.txBytes, 'function'); assert.equal(typeof real.fromBytes, 'function');
  const back1 = await real.fromBytes!(real.txBytes!(h1), 'v9');
  assert.equal(toHex(real.txBytes!(back1)), toHex(h1.serialize())); assert.deepEqual(real.inspect(back1), got1, 'the bytes made again read the same');
  // callTx with the real inspect, bytes and fromBytes: every id journaled, the TTL in ms, the bytes; the chain answers only for
  // the LAST distinct identifier (any one of them can be what an indexer reports), and the call is stored
  { const w: any = { state: { total: 0n }, j: new MemoryJournalStore(), sent: [] as string[] }; const evs: GuardEvent[] = [];
    const last = ids1[ids1.length - 1]; const h = realTx('2027-01-01T05:00:00.000Z', '2027-01-01T04:59:30.000Z', 8); const ids = [...h.deserialize({ v9: L.Transaction }).identifiers()].map(String);
    const prov: any = { privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } }, midnightProvider: { submitTx: async (f: any) => { w.sent.push(toHex(f.serialize())); return ids[0]; } } };
    const sdkR: any = { ...real, createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: 1n }, unprovenTx: h } }), submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx) };
    const ch: any = { genesis: async () => 'g', observe: async (q: string[]) => ({ time: new Date('2026-12-22T12:00:00Z'), network: 'g', found: q.includes(ids[ids.length - 1]) && w.sent.length ? { txId: ids[ids.length - 1], status: 'SucceedEntirely', blockHeight: 4 } : null }) };
    const gr = createGuardCore(prov, { journal: w.j, chain: ch, sdk: sdkR, liveness: nodeLiveness(), waitMs: 20, pollMs: 2, refusedSettleMs: 5, onEvent: (e) => evs.push(e) });
    const r: any = await gr.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x' }).then((v) => v, (e) => e);
    assert.equal(r.status, 'SucceedEntirely', `a real tx through callTx is stored: ${r?.message}`); assert.equal(w.state.total, 1n);
    const bs: any = evs.find((e) => e.kind === 'beforeSubmit'); assert.deepEqual([...bs.entry.txIds], ids); assert.equal(bs.entry.ttl, '2027-01-01T04:59:30.000Z'); void last; }
  console.log(`ok S8 REPORT §3 real ledger-v9 txs (2 intents + a zswap output, mockProve, midnight-js-types handle) through loadSdk().inspect: all ${ids1.length} identifiers, the smallest TTL in ms, bytes made again read the same; callTx with it journals every id and the TTL and stores the call when the chain shows its last id`);

  // ── REPORT §3 hand mutants H9, H6, H5b: their behaviour, each with a test that fails without it ──
  const small = (o: { nodeId?: (id: string) => string; lands?: (id: string) => string; observe?: (n: number, ids: string[]) => any; onEvent?: (e: GuardEvent, j: MemoryJournalStore) => void; put?: (e: any, p0: any) => Promise<void> }) => {
    const j2 = new MemoryJournalStore(); let st: any = { total: 0n }; let n2 = 0; const landed2 = new Set<string>();
    if (o.put) { const p0 = j2.put.bind(j2); j2.put = (e: any) => o.put!(e, p0); }
    const prov: any = { privateStateProvider: { get: async () => st, set: async (_k: string, x: any) => { st = x; } }, midnightProvider: { submitTx: async (f: any) => { landed2.add(o.lands ? o.lands(f.id) : f.id); return o.nodeId ? o.nodeId(f.id) : f.id; } } };
    const sdk2: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: st.total + 1n }, unprovenTx: { id: 'ab31', ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) };
    const ch: any = { genesis: async () => 'g', observe: async (ids: string[]) => { n2++; if (o.observe) return o.observe(n2, ids); const id = ids.find((i) => landed2.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } };
    const g2 = createGuardCore(prov, { journal: j2, chain: ch, sdk: sdk2, liveness: nodeLiveness(), waitMs: 30, pollMs: 2, refusedSettleMs: 5, ...(o.onEvent ? { onEvent: (e: GuardEvent) => o.onEvent!(e, j2) } : {}) });
    return { j2, run: () => g2.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x' } as any).then((v: any) => ({ v }), (e: any) => ({ e })), state: () => st };
  };
  // H9: the node answers with its own (hex) id and the indexer knows the tx only by that id: it is journaled and found
  { const t = small({ nodeId: () => 'cd9999', lands: () => 'cd9999' }); const r = await t.run(); assert.equal(r.v?.status, 'SucceedEntirely', `the node's id is journaled and asked: ${r.e?.message}`); assert.equal(t.state().total, 1n); }
  // H6: one explicit "not there yet", then only failed looks until waitMs: the explicit answer stands (pending, not offline)
  { const t = small({ lands: () => 'zz', observe: (k) => { if (k === 1) return { time: new Date(), network: 'g', found: null }; throw new Error('ECONNRESET indexer'); } });
    const r = await t.run(); assert.ok(r.e instanceof CallNotStoredError, String(r.e)); assert.deepEqual([r.e.outcome, r.e.reason], ['pending', 'not-on-chain'], r.e.detail); }
  // H5b: right after the hand-over another call's entry holds the slot (the 'submitted' write fails, JournalOwnershipError):
  //      confirmKept compares the id, so it is 'unknown', never 'kept' (I31)
  { const t = small({ lands: () => 'zz', onEvent: (e, j2) => { if (e.kind === 'beforeSubmit') { const cur = decode<any>(j2.m.get(e.entry.key)!); j2.m.set(e.entry.key, encode({ ...cur, id: 'another-call', phase: 'submitted' })); } } });
    const r = await t.run(); assert.ok(r.e instanceof CallNotStoredError && r.e.outcome === 'pending', String(r.e)); assert.equal(r.e.journal, 'unknown', r.e.detail); assert.match(r.e.detail, /holds another entry/); }
  // REPORT §2 마 (MemoryJournalStore): an older copy of this entry ('built', restored from a backup) is read back after the
  // hand-over and the later write fails: reconcile() would drop it as never sent, so not 'kept'
  { let snap: string | undefined; let block = false;
    const t = small({ lands: () => 'zz', put: async (e, p0) => { if (block) throw new Error('EACCES: journal folder read-only'); return p0(e); },
      onEvent: (e, j2) => { if (e.kind === 'journal') snap = j2.m.get(e.entry.key); if (e.kind === 'beforeSubmit') { j2.m.set(e.entry.key, snap!); block = true; } } });
    const r = await t.run(); assert.ok(r.e instanceof CallNotStoredError && r.e.outcome === 'pending', String(r.e)); assert.equal(r.e.journal, 'unknown', r.e.detail); assert.match(r.e.detail, /older copy of its entry \(phase built\)/); }
  console.log("ok S8 REPORT §3 H9 (the node's own id journaled and found), H6 (an explicit answer outlives later failed looks: pending, not offline), H5b (another call's entry after the hand-over: 'unknown'); §2 마 an older 'built' copy read back: 'unknown'");

  // ── REPORT §2 마: a FileJournalStore whose salt is gone or replaced, or whose folder was made again by another process,
  //    reads fine in this process but not after a restart: callTx says journal 'unknown', not 'kept'
  { const { FileJournalStore } = await import('../src/index.ts'); const fs = await import('node:fs'); const { tmpdir } = await import('node:os'); const { join } = await import('node:path');
    const cases: [string, (d: string) => void][] = [
      ['salt deleted (an age-based cleaner)', (d) => fs.rmSync(join(d, 'salt'))],
      ['salt replaced', (d) => fs.writeFileSync(join(d, 'salt'), 'ab'.repeat(32))],
      ['folder deleted, another process made it again', (d) => { fs.rmSync(d, { recursive: true, force: true }); new FileJournalStore(d, 'S8 journal password'); }],
    ];
    for (const [name, hit] of cases) {
      const base = fs.mkdtempSync(join(tmpdir(), 'calltx-s8-')); const dir = join(base, 'journal'); const fj = new FileJournalStore(dir, 'S8 journal password');
      let st: any = { total: 0n };
      const prov: any = { privateStateProvider: { get: async () => st, set: async (_k: string, x: any) => { st = x; } }, midnightProvider: { submitTx: async (f: any) => f.id } };
      const sdk3: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: st.total + 1n }, unprovenTx: { id: 'ab0e', ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) };
      const ch: any = { genesis: async () => 'g', observe: async () => ({ time: new Date(), network: 'g', found: null }) };
      const gf = createGuardCore(prov, { journal: fj, chain: ch, sdk: sdk3, liveness: nodeLiveness(), waitMs: 10, pollMs: 2, refusedSettleMs: 5, onEvent: (ev) => { if (ev.kind === 'beforeSubmit') hit(dir); } });
      const e: any = await gf.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x' } as any).then(() => undefined, (x) => x);
      assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending', `${name}: ${e}`); assert.equal(e.journal, 'unknown', `${name}: ${e.journal} — ${e.detail}`); assert.match(e.detail, name.startsWith('folder') ? /holds no entry for it/ : /after a restart/, name); // I49: the call lock went with the folder, so another process may have the slot: nothing is written into the new one
      fs.rmSync(base, { recursive: true, force: true });
    }
    const base = fs.mkdtempSync(join(tmpdir(), 'calltx-s8-')); const fj = new FileJournalStore(join(base, 'j'), 'S8 journal password'); assert.equal(await fj.reopenable(), null, 'a healthy journal reopens'); fs.rmSync(base, { recursive: true, force: true });
    console.log(`ok S8 REPORT §2 마 FileJournalStore (${cases.length} cases: salt deleted / replaced, folder made again): journal 'unknown' with why, not 'kept' (was: 'kept', then unreadable after a restart)`);
  }

  // ── REPORT §2 아: the indexer's head is at 500 but it gives no block 1 (pruned or a broken replica) ──
  { const w: any = { now: Date.parse('2026-12-22T12:00:00Z'), pruned: true, landed: new Map<string, number>(), state: { total: 0n }, j: new MemoryJournalStore(), sent: 0 };
    const hx = (n: number) => n.toString(16).padStart(64, '0');
    const fetch31 = async (_u: string, init: { body: string }) => {
      const { query, variables } = JSON.parse(init.body); const d: any = {}; const b1 = w.pruned ? null : { hash: hx(0xb1), timestamp: w.now - 3_600_000 };
      if (query.includes('head:')) { d.head = { height: 500 }; d.at = { hash: hx(500) }; d.g = { hash: hx(0x9b) }; d.b1 = b1; for (const [k, v] of Object.entries(variables)) { const ht = w.show === false ? undefined : w.landed.get(v); d[`t${k.slice(1)}`] = ht ? [{ block: { height: ht }, transactionResult: { status: 'SUCCESS' }, contractActions: [] }] : []; } }
      else if (query.includes('height: 0')) { d.block = { hash: hx(0x9b) }; d.b1 = b1; d.top = { height: 500 }; }
      else d.block = { height: 500, timestamp: w.now, hash: hx(500) };
      return { ok: true, status: 200, json: async () => ({ data: d }) };
    };
    const prov: any = { privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } }, midnightProvider: { submitTx: async (f: any) => { w.sent++; if (w.land) w.landed.set(f.id, 400); throw new Error('socket hang up ECONNRESET'); } } };
    const sdk4: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id: `ab${w.sent}${w.sent}`, ttl: w.now + 600_000 } } }), submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) };
    const gp = createGuardCore(prov, { journal: w.j, chain: indexerChain('http://indexer.invalid', 1000, fetch31 as any), sdk: sdk4, liveness: nodeLiveness(), waitMs: 10, pollMs: 2, refusedSettleMs: 5 });
    const call31 = () => gp.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'x' } as any).then((v: any) => ({ v }), (e: any) => ({ e }));
    // (1) no block 1 below the head: callTx sends nothing (was: sent, then offline for good)
    { const r = await call31(); assert.ok(wasNotSent(r.e), String(r.e)); assert.match(r.e.message, /head is at block 500 but it gives no block 1/); assert.deepEqual([w.sent, w.j.m.size], [0, 0]); }
    // (2) pruned only after the call went (the submit was cut): offline, never dropped on such an answer, even far past TTL
    w.pruned = false; { const r = await call31(); assert.ok(r.e instanceof CallNotStoredError && r.e.outcome === 'pending', String(r.e)); }
    w.pruned = true; const e0 = (await w.j.list()).entries[0];
    w.now += 3_600_000; { const [x] = await gp.reconcile(); assert.equal(x.outcome, 'offline', x.detail); assert.match(x.detail, /no block 1 below its head/); assert.equal(w.j.m.size, 1); }
    // (3) the way out: discard with force once chain time is past TTL + margin and the answer does not show it landed
    w.now = Date.parse(e0.ttl!) + 60_000; await assert.rejects(gp.discard(e0.key, { id: e0.id, force: true, reason: 'pruned indexer' }), /can still land/); assert.equal(w.j.m.size, 1);
    await assert.rejects(gp.discard(e0.key, { id: e0.id }), /discard\(key, \{ force: true, reason \}\)/);
    w.now = Date.parse(e0.ttl!) + 121_000; const rec = await gp.discard(e0.key, { id: e0.id, force: true, reason: 'pruned indexer' }); assert.equal(rec?.action, 'force-discard'); assert.match(rec!.detail, /no block 1 below its head/); assert.equal(w.j.m.size, 0);
    // (4) a landing it shows is acted on: stored
    //     (the entry names block 1 of its instance, I14; a pruned indexer can never give it, the landing of this tx id is enough)
    w.pruned = false; w.land = true; w.show = false; w.now = Date.parse('2026-12-22T14:00:00Z'); { const r = await call31(); assert.ok(r.e instanceof CallNotStoredError && r.e.outcome === 'pending', String(r.e)); }
    assert.ok((await w.j.list()).entries[0]?.origin, 'the entry names its block 1');
    w.pruned = true; w.show = true; { const [x] = await gp.reconcile(); assert.equal(x.outcome, 'stored', x.detail); assert.equal(w.state.total, 1n); assert.equal(w.j.m.size, 0); }
    console.log('ok S8 REPORT §2 아 no block 1 below the head: callTx sends nothing (NotSentError); a call sent before is offline (never dropped on such an answer) with force discard as its way out past TTL + margin, refused before; a landing it shows is stored');
  }
}
