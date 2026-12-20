// callTx() flow with a fake SDK and fake chain: every exception path. node test/calltx.unit.ts
import assert from 'node:assert/strict';
import { hostname } from 'node:os';
import { createCallGuard, MemoryJournalStore, PendingCallError, CallNotStoredError, keyOf, stateHash, wasNotSent, NotSentError, InvariantError, JournalValueError, JournalUnreadableError, CoinConflictError, type GuardEvent, type SettleResult } from '../src/index.ts';
import { decode } from '../src/core/codec.ts';
import { createGuardCore } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';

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
const g = createCallGuard(providers, { journal: j, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, onEvent: (e) => events.push(e) });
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
await assert.rejects(call(1), (e: any) => e instanceof CallNotStoredError && e.outcome === 'pending' && e.retryAfterMs > 0);
assert.equal(await open(), 1); assert.equal(store.get('ps').total, before);
await assert.rejects(call(1), (e: any) => e instanceof PendingCallError && /not settled/.test(e.message)); console.log('ok unseen tx: pending (not failed), next call blocked');
const pendingTx = (await j.list()).entries[0].txIds![0];
chain.set(pendingTx, { status: 'SucceedEntirely', blockHeight: 20 });
assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.equal(store.get('ps').total, before + 1n); console.log('ok it lands later: reconcile stores it');

// 4. same, but it never lands: dropped only when chain time passes TTL + margin
await assert.rejects(call(1), (e: any) => e.outcome === 'pending');
chainNow = new Date(TTL + 60_000); assert.equal((await g.reconcile())[0].outcome, 'pending');
chainNow = new Date(TTL + 180_000); assert.equal((await g.reconcile())[0].outcome, 'dropped'); assert.equal(store.get('ps').total, before + 1n);
chainNow = new Date('2026-12-19T12:00:00Z'); console.log('ok never lands: dropped only after chain time passes TTL + margin');

// 5. indexer unreachable after submit: offline, kept
const ct = g; const gOff = createCallGuard(providers, { journal: j, sdk, chain: { observe: async () => { throw new Error('ECONNREFUSED'); }, genesis: async () => 'g1' } as any, waitMs: 5, pollMs: 1 });
await assert.rejects(caught(gOff.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args: [1] })), (e: any) => e.outcome === 'offline');
assert.equal(await open(), 1); chainNow = new Date(TTL + 180_000); await ct.reconcile(); chainNow = new Date('2026-12-19T12:00:00Z'); console.log('ok indexer unreachable: offline, kept');

// 6. node refuses the tx as invalid. Default: kept and settled from the chain (pending until TTL + margin, then dropped).
landOnSubmit = true; nodeBehaviour = 'reject';
await assert.rejects(call(1), (e: any) => e instanceof CallNotStoredError && e.outcome === 'pending' && /node refused it: 1010/.test(e.detail) && e.retryAfterMs > 0);
assert.equal(await open(), 1); console.log('ok node rejection (default): pending, entry kept, slot blocked');
chainNow = new Date(TTL + 60_000); assert.equal((await g.reconcile())[0].outcome, 'pending');
chainNow = new Date(TTL + 180_000); assert.equal((await g.reconcile())[0].outcome, 'dropped'); assert.equal(await open(), 0);
chainNow = new Date('2026-12-19T12:00:00Z'); console.log('ok node rejection (default): dropped only after chain time passes TTL + margin');
// 6b. fastDrop: the old behaviour, dropped at once
const gFast = createCallGuard(providers, { journal: j, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, fastDrop: true, onEvent: (e) => events.push(e) });
const callFast = (...args: unknown[]) => caught(gFast.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', args }));
await assert.rejects(callFast(1), /Invalid Transaction/); assert.equal(await open(), 0); console.log('ok node rejection (fastDrop): dropped at once, slot free');
// 6c. a wallet that retries internally: the first send landed, the retry got 1010. Default: the chain shows it, stored.
nodeBehaviour = 'retry1010'; const t6 = store.get('ps').total;
rec = await call(3); assert.equal(rec.status, 'SucceedEntirely'); assert.equal(store.get('ps').total, t6 + 3n); assert.equal(await open(), 0);
console.log('ok 1010 from a retrying wallet after the tx landed (default): stored, nothing lost');
// ... with fastDrop the landed state is lost: that is the premise fastDrop asks you to accept.
await assert.rejects(callFast(4), /Invalid Transaction/); assert.equal(store.get('ps').total, t6 + 3n); assert.equal(await open(), 0);
console.log('ok same with fastDrop: entry deleted although the tx landed (documented premise)');
nodeBehaviour = 'accept';
// 6d. the chain records FailEntirely. Default: pending until TTL + margin (the same bytes could land again), then dropped.
nodeBehaviour = 'failEntirely'; const t6d = store.get('ps').total;
await assert.rejects(call(1), (e: any) => e instanceof CallNotStoredError && e.outcome === 'pending' && /FailEntirely/.test(e.detail) && e.retryAfterMs > 0);
assert.equal(await open(), 1); assert.equal(store.get('ps').total, t6d);
// the same bytes land again before TTL: the SUCCESS record wins, stored
const feTx = (await j.list()).entries[0].txIds![0]; chain.set(feTx, { status: 'SucceedEntirely', blockHeight: 9 });
assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.equal(store.get('ps').total, t6d + 1n);
console.log('ok FailEntirely (default): pending, kept; the same bytes landing later are stored');
await assert.rejects(call(1), (e: any) => e.outcome === 'pending');
chainNow = new Date(TTL + 60_000); assert.equal((await g.reconcile())[0].outcome, 'pending');
chainNow = new Date(TTL + 180_000); const rFE = (await g.reconcile())[0]; assert.equal(rFE.outcome, 'dropped'); assert.match(rFE.detail, /block 8 as FailEntirely/);
chainNow = new Date('2026-12-19T12:00:00Z'); assert.equal(store.get('ps').total, t6d + 1n);
console.log('ok FailEntirely (default): dropped after TTL + margin, found record in detail');
const eFast = await callFast(1).then(() => null, (e) => e);
assert.ok(eFast instanceof CallNotStoredError && eFast.outcome === 'dropped'); assert.equal(await open(), 0);
console.log('ok FailEntirely (fastDrop): dropped at once');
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
  const gMut = createCallGuard(providers, { journal: j, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, onEvent: (e) => {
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
  const mkG = (jj: MemoryJournalStore, evs: GuardEvent[], extra: any = {}) => createCallGuard(prov, { journal: jj, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, onEvent: (e) => evs.push(e), ...extra });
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
  // (e) dropped (FailEntirely, fastDrop) and the remove fails: CallNotStoredError('dropped') with journal 'kept'; reconcile drops it.
  {
    const jj = new MemoryJournalStore(); const evs: GuardEvent[] = []; const orig = jj.remove.bind(jj); let fail = true;
    jj.remove = async (k: string, id?: string) => { if (fail) { fail = false; throw new Error('EIO: remove'); } return orig(k, id); };
    const gg = mkG(jj, evs, { fastDrop: true }); nodeBehaviour = 'failEntirely';
    const e: any = await c15(gg).then(() => null, (x) => x); nodeBehaviour = 'accept';
    assert.ok(e instanceof CallNotStoredError && e.outcome === 'dropped', String(e)); assert.equal(e.journal, 'kept'); assert.match(e.detail, /the entry is kept/); assert.equal(jj.m.size, 1);
    const rr = await gg.reconcile(); assert.equal(rr[0].outcome, 'dropped'); assert.equal(rr[0].journal, 'removed'); assert.equal(jj.m.size, 0);
    console.log("ok I31 dropped and the remove fails: CallNotStoredError('dropped') with journal 'kept'; reconcile removes it");
  }
}

// 16. I35: wasNotSent(e) is true only for errors thrown before this call's bytes reached the node's submitTx (or a node
//     refusal under fastDrop, which fastDrop takes as final); false for everything thrown after the hand-over
//     (CallNotStoredError, InvariantError) and for a thrown primitive (unknown). A fresh journal and guard per case.
{
  type C = { build?: 'throw' | 'primitive' | 'map' | 'nottl' | 'nonhex'; node?: 'reject' | 'lost' | 'never' | 'failEntirely'; genesisDown?: boolean; observeDown?: boolean;
    failPut?: 'built' | 'submitting'; slot?: 'pending' | 'unreadable'; scopeNow?: string; coin?: boolean; fastDrop?: boolean; releaseFails?: boolean; setThrows?: boolean; setNoop?: boolean; lose?: boolean; noPs?: boolean };
  const attempt = async (c: C) => {
    const jj = new MemoryJournalStore(); let submits = 0; const landed = new Set<string>(); let st: any = { total: 0n };
    if (c.failPut) { const p0 = jj.put.bind(jj); jj.put = async (e: any) => { if (e.phase === c.failPut) throw new Error('EIO: journal write failed'); return p0(e); }; }
    if (c.releaseFails || c.lose) (jj as any).hold = async () => { const rel: any = async () => { if (c.releaseFails) throw new Error('unlock EIO'); }; rel.lost = () => !!c.lose && landed.size > 0; return rel; };
    if (c.slot === 'pending') await jj.put({ key: keyOf('c', 'p'), id: 'open', contractAddress: 'c', privateStateId: 'p', circuitId: 'x', phase: 'submitted', owner: { pid: 2 ** 22 + 3, host: hostname(), run: 'gone' },
      prevHash: 'h', nextHash: 'h2', nextPrivateState: { total: 1n }, txIds: ['ab01'], ttl: new Date(Date.now() + 3_600_000).toISOString(), network: 'g', createdAt: 'x', updatedAt: new Date().toISOString() } as any);
    if (c.slot === 'unreadable') jj.m.set(keyOf('c', 'p'), 'not a journal entry');
    const prov: any = { privateStateProvider: { get: async () => st, set: async (_k: string, x: any) => { if (c.setThrows) throw new Error('store locked'); if (!c.setNoop) st = x; } },
      midnightProvider: { submitTx: async (f: any) => { submits++; if (c.node === 'reject') throw new Error('1010: Invalid Transaction: Custom error'); if (c.node === 'lost') throw new Error('socket hang up ECONNRESET'); if (c.node !== 'never') landed.add(f.id); return f.id; } } };
    const sdk2: any = {
      createUnprovenCallTx: async () => { if (c.build === 'throw') throw new Error('witness threw'); if (c.build === 'primitive') throw 'witness threw a string'; // eslint-disable-line no-throw-literal
        return { private: { nextPrivateState: c.build === 'map' ? { total: new Map() } : { total: st.total + 1n }, unprovenTx: { id: c.build === 'nonhex' ? 'not-hex!' : 'ab02', ttl: c.build === 'nottl' ? undefined : Date.now() + 600_000 } } }; },
      submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: ['n1'], dust: [] }) };
    const ch: any = { genesis: async () => { if (c.genesisDown) throw new Error('ECONNREFUSED indexer'); return 'g'; },
      observe: async (ids: string[]) => { if (c.observeDown) throw new Error('ECONNREFUSED'); const id = ids.find((i) => landed.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: c.node === 'failEntirely' ? 'FailEntirely' : 'SucceedEntirely', blockHeight: 1 } : null }; } };
    const coinCheck = c.coin ? { claim: async () => [{ other: { label: 'other call', pid: 1 }, zswap: ['n1'], dust: [] }], release: async () => {} } : false;
    const gg = createGuardCore(prov, { journal: jj, chain: ch, sdk: sdk2, liveness: nodeLiveness(), waitMs: 10, pollMs: 2, fastDrop: !!c.fastDrop, coinCheck: coinCheck as any, ...(c.scopeNow ? { scope: 'A', scopeNow: () => c.scopeNow! } : {}) });
    const e = await gg.callTx({ contractAddress: 'c', privateStateId: c.noPs ? '' : 'p', circuitId: 'x' } as any).then(() => undefined, (x) => x);
    return { e, submits };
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
    ['no privateStateId', { noPs: true }, /needs privateStateId/],
  ];
  for (const [name, c, re, cls] of before) {
    const { e, submits } = await attempt(c);
    assert.equal(submits, 0, name); assert.equal(wasNotSent(e), true, `${name}: ${e?.message}`); assert.ok(e instanceof NotSentError, name); assert.match(e.message, re, name);
    if (cls) assert.ok(cls(e), `${name}: keeps its own class`);
    else if (e.cause !== undefined) { assert.ok(e.cause instanceof Error, name); assert.equal(e.message, e.cause.message, `${name}: same message as the cause`); assert.equal(e.name, 'NotSentError'); }
  }
  console.log(`ok I35 wasNotSent table, before the hand-over: ${before.length} kinds -> true, submitTx never called (foreign errors become NotSentError with the same message and cause; guard errors keep their class)`);
  { const { e, submits } = await attempt({ node: 'reject', fastDrop: true }); assert.equal(submits, 1); assert.equal(wasNotSent(e), true); assert.match(e.message, /1010/); assert.match(e.cause?.message, /1010/); }
  console.log('ok I35 node refusal under fastDrop (taken as final, entry dropped): wasNotSent true');
  const after: [string, C, (e: any) => boolean][] = [
    ['node connection lost, not landed', { node: 'lost' }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending'],
    ['node refused (default: settled from the chain)', { node: 'reject' }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending'],
    ['not seen in time', { node: 'never' }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending'],
    ['indexer down after submit', { observeDown: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'offline'],
    ['FailEntirely under fastDrop', { node: 'failEntirely', fastDrop: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'dropped'],
    ['lock release fails while pending', { node: 'never', releaseFails: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'pending' && e.cleanup.length === 1],
    ['private-state write throws', { setThrows: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'offline'],
    ['private-state write does nothing (I5)', { setNoop: true }, (e) => e instanceof InvariantError && e.id === 'I5'],
    ['lock lost after landing (I34)', { lose: true }, (e) => e instanceof CallNotStoredError && e.outcome === 'busy'],
  ];
  for (const [name, c, ok] of after) {
    const { e, submits } = await attempt(c);
    assert.equal(submits, 1, name); assert.ok(ok(e), `${name}: ${e?.constructor?.name} ${e?.outcome ?? ''} ${e?.message}`); assert.equal(wasNotSent(e), false, name); assert.ok(!(e instanceof NotSentError), name);
  }
  console.log(`ok I35 wasNotSent table, after the hand-over: ${after.length} kinds (pending, offline, dropped, busy, release failure, I5) -> false`);
  { const { e, submits } = await attempt({ build: 'primitive' }); assert.equal(submits, 0); assert.equal(e, 'witness threw a string'); assert.equal(wasNotSent(e), false); }
  for (const x of [undefined, null, 'x', 1, {}, new Error('plain'), Object.create(null)]) assert.equal(wasNotSent(x), false);
  const other = await import('../src/core/errors.ts?copy=b'); const { e: eb } = await attempt({ build: 'throw' });
  assert.equal(other.wasNotSent(eb), true, 'a second copy of the package reads the mark'); assert.equal(other.wasNotSent(new CallNotStoredError({}, 'pending', 'x')), false);
  console.log('ok I35 a thrown primitive stays as thrown (false: unknown); plain values and errors are false; a second copy of the package reads the same mark');
}

// ───────────── B bundle (0.1.1): B1 auto-recovery, B2 wrap, B3 beforeSubmit / chain time, B7 open ─────────────
// A fresh journal per case; the private state 'ps' and the fake chain above are shared (totals compared relative).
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
  const mk = (jj: MemoryJournalStore, evs: GuardEvent[], prov: any) => createCallGuard(prov, { journal: jj, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, onEvent: (e) => evs.push(e) });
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
    await gg.resolve(KEY, 'drop', { id: pe.settled.entry.id, storedHash: pe.settled.storedHash });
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

// 18. B1: reconcile({ deadlineMs, signal }) does not hold start-up: entries not reached -> offline (kept), the one in flight
//     -> busy (journal unknown) and it finishes in the background with its own 'settled' event.
{
  const jd = new MemoryJournalStore(); const evs: GuardEvent[] = [];
  let release!: () => void; let gate = new Promise<void>((r) => { release = r; }); let hangs = 0;
  const slowChain: any = { genesis: async () => 'g1', observe: async (ids: string[]) => { hangs++; await gate; return fakeChain.observe(ids); } };
  const gd = createCallGuard(providers, { journal: jd, sdk, chain: slowChain, waitMs: 5, pollMs: 1, onEvent: (e) => evs.push(e) });
  const mkE = (ps: string, tx: string) => { store.set(ps, { total: 0n }); const next = { total: 5n }; return { key: keyOf('c1', ps), id: `e-${ps}`, contractAddress: 'c1', privateStateId: ps, circuitId: 'deposit', phase: 'submitted', owner: { pid: 2 ** 22 + 5, host: hostname(), run: 'gone' },
    prevHash: stateHash({ total: 0n }), nextHash: stateHash(next), nextPrivateState: next, txIds: [tx], ttl: new Date(TTL).toISOString(), network: 'g1', createdAt: 'x', updatedAt: new Date().toISOString() } as any; };
  await jd.put(mkE('psA', 'aa81')); await jd.put(mkE('psB', 'bb81')); chain.set('aa81', { status: 'SucceedEntirely', blockHeight: 60 });
  const t = performance.now();
  const rs = await gd.reconcile({ deadlineMs: 60 });
  const took = performance.now() - t;
  assert.ok(took < 1500, `reconcile took ${took} ms past its deadline`);
  assert.deepEqual(rs.map((r) => [r.entry?.id, r.outcome, r.journal]), [['e-psA', 'busy', 'unknown'], ['e-psB', 'offline', 'kept']]);
  assert.match(rs[1].detail, /not looked at: its deadline of 60 ms passed/); assert.equal(rs[1].settlesAfter, new Date(TTL + MARGIN).toISOString());
  assert.deepEqual([store.get('psA').total, store.get('psB').total, jd.m.size, hangs], [0n, 0n, 2, 1]);
  assert.equal(evs.filter((e: any) => e.kind === 'settled' && e.entry.id === 'e-psA').length, 0);
  release(); await until(() => evs.some((e: any) => e.kind === 'settled' && e.entry.id === 'e-psA'), 'the late settled event');
  const late: any = evs.find((e: any) => e.kind === 'settled' && e.entry.id === 'e-psA');
  assert.deepEqual([late.outcome, late.journal, store.get('psA').total, (await jd.get(keyOf('c1', 'psA'))) ?? null], ['stored', 'removed', 5n, null]);
  console.log(`ok B1 reconcile({ deadlineMs: 60 }) returned in ${Math.round(took)} ms: in-flight entry busy (journal unknown), the next offline (kept, nothing read); the in-flight one finished later with its own settled event (stored)`);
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
  const gl = createCallGuard(providers, { journal: jl, sdk, chain: fakeChain, waitMs: 5, pollMs: 1 });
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
  const gw = createCallGuard(providers, { journal: jw, sdk, chain: fakeChain, waitMs: 5, pollMs: 1 });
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
  const jb = new MemoryJournalStore(); const gb = createCallGuard(providers, { journal: jb, sdk, chain: fakeChain, waitMs: 5, pollMs: 1 });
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
  assert.throws(() => gb.wrap(deployed, {} as any), /privateStateId/); assert.throws(() => gb.wrap({} as any, { privateStateId: 'ps' }), /callTx/);
  assert.throws(() => gb.wrap({ callTx: {} } as any, { privateStateId: 'ps' }), /contractAddress/);
  sdk.createUnprovenCallTx = create0;
  console.log('ok B2 wrap(deployed): same circuit keys, args forwarded (none when none), result / private.result / private.nextPrivateState (a copy) / public; txCtx refused (NotSentError, nothing journaled)');
}

// 21. B3: 'beforeSubmit' comes after the durable 'submitting' entry (every tx id and the TTL) and before the bytes go;
//     a call refused before that sends none.
{
  const jo = new MemoryJournalStore(); const evs: string[] = []; let durableAt: any = null; let subsAt = -1; let subs = 0;
  const prov: any = { privateStateProvider: providers.privateStateProvider, midnightProvider: { submitTx: async (f: any) => { subs++; return providers.midnightProvider.submitTx(f); } } };
  const go = createCallGuard(prov, { journal: jo, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, onEvent: (e) => {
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
  const jo = new MemoryJournalStore(); const evs: GuardEvent[] = []; const go = createCallGuard(providers, { journal: jo, sdk, chain: fakeChain, waitMs: 5, pollMs: 1, onEvent: (e) => evs.push(e) });
  const prev = store.get('ps'); const next = { total: prev.total + 9n };
  const base = { contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', txIds: ['0xAB0001'], ttl: TTL, nextPrivateState: next, prevPrivateState: prev };
  const refused: [string, any, RegExp][] = [
    ['no txIds', { ...base, txIds: [] }, /txIds/], ['non-hex id', { ...base, txIds: ['zz'] }, /txIds/], ['no TTL', { ...base, ttl: undefined }, /TTL/],
    ['both prev forms', { ...base, prevHash: 'h' }, /not both/], ['Map in the state', { ...base, nextPrivateState: { m: new Map() } }, /cannot store exactly/],
    ['bad phase', { ...base, phase: 'built' }, /phase/], ['no circuitId', { ...base, circuitId: '' }, /circuitId/], ['nothing', undefined, /needs/],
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
  const again = await go.open({ ...base, id: rec.entry.id, phase: 'submitted' }); assert.equal(again.opened, false); assert.equal((await jo.get(KEY))!.phase, 'submitting');
  // it lands: reconcile stores it, as one of callTx's
  chain.set('AB0001', { status: 'SucceedEntirely', blockHeight: 80 });
  const rr = await go.reconcile(); assert.deepEqual(rr.map((r) => [r.outcome, r.journal]), [['stored', 'removed']]); assert.equal(store.get('ps').total, prev.total + 9n);
  // portable's carried entry (phase 'submitted', its own id, prevHash as carried): no beforeSubmit; I2 still holds when it settles
  evs.length = 0; const cur = store.get('ps');
  const r2 = await go.open({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', txIds: ['ab0003'], ttl: new Date(TTL).toISOString(), nextPrivateState: { total: 1n }, prevHash: stateHash({ total: 12345n }), phase: 'submitted', id: 'carried-1' });
  assert.deepEqual([r2.opened, r2.entry.id, r2.entry.phase], [true, 'carried-1', 'submitted']); assert.deepEqual(evs.map((e) => e.kind), ['journal']);
  chain.set('ab0003', { status: 'SucceedEntirely', blockHeight: 81 });
  const rr2 = await go.reconcile(); assert.equal(rr2[0].outcome, 'conflict'); assert.deepEqual(store.get('ps'), cur, 'I2: saved over a state it was not built on');
  await go.resolve(KEY, 'drop', { id: 'carried-1', storedHash: rr2[0].storedHash! });
  // without prevHash / prevPrivateState: the stored state now
  const r3 = await go.open({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'deposit', txIds: ['ab0004'], ttl: TTL, nextPrivateState: { total: cur.total + 1n } });
  assert.equal((await jo.get(KEY))!.prevHash, stateHash(cur)); chainNow = new Date(TTL + MARGIN + 1000);
  const rr3 = await go.reconcile(); chainNow = new Date('2026-12-19T12:00:00Z'); assert.deepEqual([rr3[0].entry?.id, rr3[0].outcome, jo.m.size], [r3.entry.id, 'dropped', 0]);
  console.log("ok B7 open(): durable 'submitting' entry (hex ids, TTL, era, network; a copy of the state), journal + beforeSubmit events; slot rules as callTx (B1 settle, PendingCallError); same id -> opened: false; settled by reconcile like callTx's (stored / I2 conflict / dropped past TTL)");
}
