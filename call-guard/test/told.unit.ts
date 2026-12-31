// I50 (user decision 2026-12-23: doing one request twice weighs as much as losing its state): a request that was cut off and
// landed is not sent a second time only because nobody heard that it was done. Guard level (GuardOptions.holdUntold, which
// the start path turns on; test/start.unit.ts 4e has the start path), the request fingerprint (JournalEntry.req), what the
// bare guard says instead (earlier.sameRequest), and two findings of the independent review of 2026-12-23 about an entry
// that is gone from its slot.   node test/told.unit.ts
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, CallNotStoredError, PendingCallError, StaleDecisionError, wasNotSent, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { encode } from '../src/core/codec.ts';
import { fingerprint, requestOf, sameRequest } from '../src/core/request.ts';
import { sideKey, isUntoldMark, isLandedMark, entryInfo, type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { checkTold, checkTransition } from '../src/core/invariants.ts';
import { SAY, adviceForError } from '../start/advice.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const K = keyOf('c', 'p'); const shutDown = () => new Error('Remote API shut down');
type Sent = { f: any; ok: () => void; no: (err: unknown) => void };
function world(o: { answer?: boolean } = {}) {
  const w = {
    builds: 0, state: { total: 0n } as any, sent: [] as Sent[], chain: new Set<string>(), land: true, time: null as number | null, events: [] as GuardEvent[], j: new MemoryJournalStore() as JournalStore, lists: 0,
    guard(extra: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: (f: any) => new Promise((ok, no) => { w.sent.push({ f, ok: () => ok(f.id), no }); if (o.answer !== false) { if (w.land) { w.chain.add(f.id); ok(f.id); } else no(shutDown()); } }) },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 60, pollMs: 2, refusedSettleMs: 0, holdUntold: true, onEvent: (e: GuardEvent) => { w.events.push(e); },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.has(i)); return { time: new Date(w.time ?? Date.now()), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async () => { const id = `ab${(2 + w.builds++).toString(16).padStart(4, '0')}`; return { private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id, ttl: Date.now() + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx),
          inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
          txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
        } as any,
        ...extra,
      } as any);
      const press = (args: unknown = ['yes'], circuitId = 'vote') => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId, args } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entries: async () => (await w.j.list()).entries,
    async handed(n: number) { for (let i = 0; w.sent.length < n; i++) { assert.ok(i < 400, `handed ${w.sent.length} of ${n}`); await sleep(1); } return w.sent[n - 1]; },
    /** The call is handed over and its page is gone before anything shows. */
    async cut(args: unknown = ['yes'], circuitId = 'vote', extra: Record<string, unknown> = {}) { w.land = false; const { e } = await w.guard(extra).press(args, circuitId); assert.ok(e instanceof CallNotStoredError, String(e)); w.land = true; return (await w.j.get(K))!; },
    books: () => [w.chain.size, Number(w.state.total)],
  };
  return w;
}
const id = (e: JournalEntry) => e.txIds![0];
const rows = (rs: any[]) => rs.map((r) => [r.outcome, r.reason, r.journal]);
/** Not sent, says that the same request landed, and nothing of the new call is anywhere. */
const held = (r: any, same: boolean | 'not known' = true) => { assert.ok(r.e instanceof PendingCallError && wasNotSent(r.e), String(r.e ?? 'sent')); assert.deepEqual([r.e.settled.outcome, r.e.settled.reason, r.e.settled.sameRequest], ['stored', 'landed-untold', same === 'not known' ? undefined : same], r.e.message); return r.e as PendingCallError; };
let n = 0; const ok = (what: string) => { n++; console.log(`ok I50 ${what}`); };

{ // ---- the fingerprint: equal for equal arguments, never the arguments, a key of its own per entry
  const u = (...x: number[]) => new Uint8Array(x); const args: unknown[][] = [[], [undefined], [null], [true], [false], [0], [-0], [1], [1n], ['1'], [''], [[]], [{}], [[1n, 2n]], [1n, 2n], [u(1, 2)], [u(1), u(2)], [[1, 2]], ['a,b'], ['a', 'b'], [{ a: 1n }], [{ a: 1n, b: undefined }], [{ b: 1n }], [NaN], [{ bytes: u(9) }], [new Uint16Array([1])], [new Date(0) && 'x']];
  for (const [i, a] of args.entries()) for (const [k, b] of args.entries()) { const e = { circuitId: 'vote', req: fingerprint(requestOf('vote', a)) }; assert.equal(sameRequest(e, requestOf('vote', b)), i === k, `${i} / ${k}`); assert.equal(sameRequest(e, requestOf('reveal', b)), false); }
  const same = (a: unknown[], b: unknown[]) => sameRequest({ circuitId: 'x', req: fingerprint(requestOf('x', a)) }, requestOf('x', b));
  assert.equal(same([{ a: 1n, b: [u(1)] }], [{ b: [Buffer.from([1])], a: 1n }]), true, 'key order and Buffer / Uint8Array do not matter');
  const nullProto = Object.assign(Object.create(null), { a: 1 }); assert.equal(same([nullProto], [{ a: 1 }]), true);
  const loop: any = {}; loop.me = loop; class Handle { ptr = 7; }
  for (const a of [[() => 1], [Symbol('x')], [loop], [new Handle()], [new Map([[1, 2]])], [new Date(0)]]) { assert.equal(fingerprint(requestOf('x', a)), undefined); assert.equal(same([1], a), undefined, 'cannot be told'); assert.equal(sameRequest({ circuitId: 'y' }, requestOf('x', a)), false); }
  assert.equal(requestOf('x', 'not a list').text, null); assert.equal(sameRequest({ circuitId: 'x' }, requestOf('x', [])), undefined, 'nothing noted of its arguments'); assert.equal(sameRequest({ circuitId: 'x', req: 'damaged' }, requestOf('x', [])), undefined);
  assert.equal(same([], undefined as any), true, 'no arguments = an empty list');
  const a = fingerprint(requestOf('vote', ['yes']))!, b = fingerprint(requestOf('vote', ['yes']))!; assert.match(a, /^[0-9a-f]{64}\.[0-9a-f]{64}$/); assert.notEqual(a.slice(0, 64), b.slice(0, 64)); assert.notEqual(a.slice(65), b.slice(65), 'two equal requests do not look equal');
  ok(`fingerprint: ${args.length ** 2} pairs of arguments told apart, key order and Buffer do not matter, what cannot be compared is "not known"; a new key per entry`);
}
{ // ---- nothing outside the journal entry carries it, and the entry does not carry the arguments
  const SECRET = 'my-secret-choice-4711'; const w = world(); const e = await w.cut([SECRET, new Uint8Array([0xde, 0xad, 0xbe, 0xef])]);
  assert.match(e.req!, /^[0-9a-f]{64}\./); assert.ok(!encode(e).includes(SECRET) && !encode(e).includes('deadbeef'), 'not the arguments');
  w.chain.add(id(e)); const g = w.guard(); const rs = await g.reconcile(); const r = await g.press([SECRET, new Uint8Array([0xde, 0xad, 0xbe, 0xef])]); held(r);
  const out = encode([rs, w.events, await g.pending(), r.e, { ...r.e }, r.e.message, r.e.settled]); for (const x of [SECRET, 'deadbeef', e.req!, e.req!.slice(0, 64), e.req!.slice(65), '"req"']) assert.ok(!out.includes(x), `an event, error or result carries ${x.slice(0, 16)}`);
  assert.ok(!('req' in entryInfo(e)));
  ok('the arguments are nowhere; the fingerprint is only in the journal entry (not in events, errors, results or pending())');
}
{ // ---- the marker: kept until told, without the candidate state and the transaction; nothing is asked or sent for it
  const w = world(); const e = await w.cut(); w.chain.add(id(e)); const g = w.guard(); assert.deepEqual(rows(await g.reconcile()), [['stored', 'landed-untold', 'kept']]); assert.deepEqual(w.books(), [1, 1]);
  const m = (await w.j.get(K))!; assert.ok(isUntoldMark(m) && isLandedMark(m)); assert.deepEqual([m.id, m.req, m.refused, m.tx, m.nextPrivateState, typeof m.landed], [e.id, e.req, '', undefined, undefined, 'string']);
  const info = (await g.pending()).entries[0]; assert.deepEqual([typeof info.landed, 'refused' in info], ['string', false], 'the empty refusal is for an older reader only');
  w.chain.clear(); for (let i = 0; i < 3; i++) assert.deepEqual(rows(await w.guard().reconcile()), [['stored', 'landed-untold', 'kept']], 'the chain is not asked again'); assert.equal(w.sent.length, 1);
  await assert.rejects(g.resolve(K, 'drop', { id: e.id, storedHash: 'x' }, { allowLanded: true }), (x: any) => x instanceof StaleDecisionError && /acknowledge/.test(x.message)); await assert.rejects(g.discard(K, { id: e.id, force: true, reason: 't' }), /acknowledge/);
  assert.equal(await g.acknowledge(K, { id: 'another' }), null); assert.equal((await w.entries()).length, 1);
  assert.equal((await g.acknowledge(K, { id: e.id }))?.journal, 'removed'); assert.equal(await g.acknowledge(K, { id: e.id }), null); assert.ok((await g.press()).v, 'told: the same request is a new wish');
  ok('the marker keeps neither the state nor the transaction, is not asked about again, goes with acknowledge() only');
}
{ // ---- held once, whoever settled it; the next press goes. A watch does not keep asking for it
  for (const settledBy of ['the press', 'reconcile()', 'watch()', 'another tab beside the wait'] as const) {
    const w = world(); const e = await w.cut(); const g = w.guard();
    if (settledBy === 'another tab beside the wait') { w.land = false; const q = g.press(); await w.handed(2); w.chain.add(id(e)); await w.guard().reconcile(); held(await q); w.land = true; } else {
      w.chain.add(id(e)); if (settledBy === 'reconcile()') await g.reconcile();
      if (settledBy === 'watch()') { let told = 0; const h = g.watch({ minMs: 1, offlineMs: 5, maxMs: 5, onChange: () => { told++; } }); for (let i = 0; i < 200 && !told; i++) await sleep(2); const s = w.events.length; await sleep(50); assert.deepEqual([told, w.events.length], [1, s], 'no further pass'); h.stop(); }
      held(await g.press());
    }
    assert.deepEqual([w.books(), await w.entries(), w.builds], [[1, 1], [], 1], settledBy); const r = await g.press(); assert.ok(r.v, String(r.e)); assert.equal(r.v.earlier, undefined); assert.deepEqual(w.books(), [2, 2]);
  }
  ok('the same request: held once whoever settled the first (the press, reconcile(), watch(), another tab beside the wait), nothing of it built; the one after it goes');
}
{ // ---- another request is never held by it, and the untold one steps aside and waits
  const w = world(); const e = await w.cut(['yes']); w.chain.add(id(e)); const g = w.guard(); await g.reconcile();
  const r = await g.press(['no']); assert.ok(r.v, String(r.e)); assert.deepEqual([r.v.earlier.outcome, r.v.earlier.reason, r.v.earlier.sameRequest, r.v.earlier.entry.id], ['stored', 'landed-untold', false, e.id]);
  assert.deepEqual((await w.entries()).map((x) => [x.key, x.slot, x.id]), [[sideKey(K, e.id), K, e.id]]); const f = await w.cut(['maybe']); w.chain.add(id(f)); assert.ok((await g.press(['yes'], 'reveal')).v); assert.equal((await w.entries()).length, 2, 'each waits for its own person');
  held(await g.press(['maybe'])); held(await w.guard().press(['yes'])); assert.deepEqual([(await w.entries()).length, w.books()], [0, [4, 4]]); assert.ok((await g.press(['yes'])).v); assert.ok((await g.press(['maybe'])).v);
  // what lies aside does not stop a send again of the slot's call, nor a double-landing check, nor open()
  const v = world(); const a = await v.cut(['yes']); v.chain.add(id(a)); await v.guard().reconcile(); const b = await v.cut(['no']); assert.equal((await v.entries()).length, 2); assert.deepEqual(rows(await v.guard().reconcile()), [['stored', 'landed-untold', 'kept'], ['stored', 'landed-untold', 'kept']]); assert.equal(v.sent.filter((s) => s.f.id === id(b)).length, 2, 'sent again beside it');
  ok('another request (arguments or circuit) goes at once and names it; its marker lies aside until its own request is pressed; a send again of the next call is not stopped by it');
}
{ // ---- what is not known counts as the same request: an entry without req (open() without args), a value that cannot be compared
  for (const how of ['no req', 'open()', 'class instance'] as const) {
    const w = world(); class H { p = 1; } let e: JournalEntry;
    if (how === 'open()') { await w.guard().open({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', txIds: ['ee01'], ttl: Date.now() + 600_000, nextPrivateState: { total: 1n }, prevPrivateState: { total: 0n } }); e = (await w.j.get(K))!; }
    else e = await w.cut(how === 'no req' ? ['yes'] : [new H()]);
    if (how === 'no req') { const { req, ...old } = e; await w.j.remove(K, e.id); await w.j.create(old as JournalEntry); }
    w.chain.add(id(e)); const g = w.guard(); await g.reconcile(); assert.equal((await w.entries())[0].req, undefined);
    assert.ok((await g.press(['yes'], 'reveal')).v, 'another circuit is another request'); const x = held(await g.press(['no']), 'not known'); assert.match(x.message, /its arguments are not known/); assert.ok((await g.press(['no'])).v);
  }
  // open() with args is known; it is held like callTx, and a carried entry (already sent) never is
  const w = world(); const e = await w.cut(['yes']); w.chain.add(id(e)); const g = w.guard(); await g.reconcile();
  const spec = (t: string, more: object) => ({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', txIds: [t], ttl: Date.now() + 600_000, nextPrivateState: { total: 2n }, prevPrivateState: { total: 1n }, ...more });
  await assert.rejects(g.open(spec('ee01', { args: 'yes' }) as any), /args/); const h = await g.open(spec('ee02', { args: ['yes'] })).then((v) => ({ v }), (x) => ({ e: x })); held(h);
  // I893: told by open(), so the next press of it goes, by open() or callTx; and one that is carried in tells nobody
  { const { e } = await g.press(['yes']); assert.equal(e, undefined, `I893: held once by open(), and now it goes: ${e?.message}`); }
  { // carried here ('submitted'): it is stopped by a refused one that landed, and whoever brings a backup in is no person who heard of it: the next press is still stopped by it
    const v = world({ answer: false }), k = v.guard(), first = k.press(), h2 = await v.handed(1); h2.no(Object.assign(new Error('User rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' })); await first; const r = (await v.j.get(K))!; assert.ok(r.refused); v.chain.add(id(r));
    const c = await k.open(spec('ee05', { args: ['no'], phase: 'submitted', prevPrivateState: { total: 0n } }) as any).then(() => undefined, (x: any) => x); assert.equal(c?.name, 'RefusedCallLandedError', String(c));
    const after = await k.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', args: ['yes'], pressed: { n: 1e6, at: Date.now() } } as any).then(() => undefined, (x: any) => x); assert.ok(after && wasNotSent(after), `I893: carried here, and nobody heard: ${String(after ?? 'sent')}`); }
  const w2 = world(); const e2 = await w2.cut(['yes']); w2.chain.add(id(e2)); const g2 = w2.guard(); await g2.reconcile(); const c = await g2.open(spec('ee03', { args: ['yes'], phase: 'submitted' })); assert.equal(c.opened, true); assert.equal((await w2.entries()).length, 2, 'the marker lies aside');
  ok('arguments that are not known (an entry without req, open() without args, a class instance): the same circuit is held once, another never; open({ args }) is held like callTx, a carried entry is not');
}
{ // ---- I260: one request that landed twice untold (the second time from another device's backup, which open() carried here): each landing is told, one per press
  const carried = (t: string, total: bigint) => ({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', args: ['yes'], phase: 'submitted', txIds: [t], ttl: Date.now() + 600_000, nextPrivateState: { total: total + 1n }, prevPrivateState: { total } });
  for (const tellLater of [false, true]) for (const settledBefore of [true, false]) {
    const w = world(); const e = await w.cut(['yes']); w.chain.add(id(e)); const g = w.guard({ tellLater }); await g.reconcile(); await sleep(2);
    await g.open(carried('ee07', 1n) as any); w.chain.add('ee07'); if (settledBefore) await g.reconcile();
    assert.deepEqual(w.books(), [2, settledBefore ? 2 : 1]);
    const names: string[] = [];
    for (const left of [1, 0]) { const x = held(await g.press(['yes'])); assert.equal(x.settled!.more, settledBefore && left ? 1 : undefined, 'and says that there is another'); assert.ok(adviceForError(x, { lang: 'ko' } as any).advice.text.startsWith(settledBefore && left ? SAY.earlierLandedMore.ko : SAY.earlierLandedHeld.ko), 'the person reads it too'); names.push(x.settled!.entry!.txIds![0]); await g.told(x)?.(); assert.equal((await w.entries()).filter((m) => !g.toldOf(m)).length, left, `${left} landing(s) still to tell of`); }
    assert.deepEqual(settledBefore ? names : [...names].reverse(), ['ee07', id(e)], 'the newest first, and then the other: neither goes without a word'); assert.deepEqual(w.books(), [2, 2]);
    assert.ok((await g.press(['yes'])).v, 'both told: now it is a new request'); assert.deepEqual(w.books(), [3, 3]);
  }
  ok('I260 one request that landed twice untold: each landing is told by a press of its own; neither is cleared behind the other');
}
{ // ---- crashes: before it is marked, between the two copies of a move, before the marker goes
  const w = world(); const e = await w.cut(); w.chain.add(id(e)); const put = w.j.put.bind(w.j); w.j.put = async () => { throw new Error('died'); }; const g = w.guard(); const [r] = await g.reconcile(); assert.deepEqual([r.outcome, r.reason, r.journal], ['stored', undefined, 'kept'], r.detail); w.j.put = put;
  assert.equal((await w.j.get(K))!.landed, undefined); assert.deepEqual(w.books(), [1, 1]); held(await w.guard().press()); assert.deepEqual([w.books(), await w.entries()], [[1, 1], []]);
  const v = world(); const a = await v.cut(['yes']); v.chain.add(id(a)); await v.guard().reconcile(); const rm = v.j.remove.bind(v.j); v.j.remove = async () => { throw new Error('died'); }; assert.ok((await v.guard().press(['no'])).e); v.j.remove = rm; assert.equal((await v.entries()).length, 2, 'two copies of one');
  held(await v.guard().press(['yes'])); assert.deepEqual([v.books(), await v.entries()], [[1, 1], []], 'both copies go at once: held once'); assert.ok((await v.guard().press(['yes'])).v);
  const x = world(); const b = await x.cut(); x.chain.add(id(b)); await x.guard().reconcile(); const rx = x.j.remove.bind(x.j); x.j.remove = async () => { throw new Error('disk'); }; held(await x.guard().press()); x.j.remove = rx; held(await x.guard().press()); assert.ok((await x.guard().press()).v, 'a marker that could not be removed holds once more, never sends');
  const y = world(); const yr = y.j.remove.bind(y.j); y.j.remove = async () => { throw new Error('died'); }; const own = await y.guard().press(); assert.ok(own.v); y.j.remove = yr; held(await y.guard().press()); assert.deepEqual(y.books(), [1, 1]);
  ok('a crash between saving and marking, between the two copies of a move, or before the marker went: never sent, held once (once more when the marker could not be removed)');
}
{ // ---- never landed: nothing is held; a conflict is still a person's; off (the bare guard): sent, and says so
  const w = world(); const e = await w.cut(); w.time = Date.now() + 3_600_000; const r = await w.guard().press(); assert.ok(r.v, String(r.e)); assert.deepEqual([r.v.earlier.outcome, r.v.earlier.sameRequest], ['dropped', true]);
  const c = world(); const x = await c.cut(); c.chain.add(id(x)); c.state = { total: 70n }; const g = c.guard(); assert.deepEqual(rows(await g.reconcile()), [['conflict', undefined, 'kept']]); assert.equal((await g.press()).e.settled.outcome, 'conflict'); assert.equal((await c.entries())[0].landed, undefined);
  for (const again of [['yes'], ['no']]) { const b = world(); const z = await b.cut(['yes'], 'vote', { holdUntold: false }); b.chain.add(id(z)); const q = await b.guard({ holdUntold: false }).press(again); assert.ok(q.v); assert.deepEqual([q.v.earlier.sameRequest, q.v.earlier.reason, b.books()], [again[0] === 'yes', undefined, [2, 2]]); }
  const d = world(); const y = await d.cut(['yes'], 'vote', { holdUntold: false }); d.chain.add(id(y)); assert.deepEqual(rows(await d.guard({ holdUntold: false }).reconcile()), [['stored', undefined, 'removed']], 'off: nothing stays'); assert.deepEqual((await d.guard({ holdUntold: false }).press()).v.earlier, undefined);
  // a guard without it beside one with it leaves the marker alone, and is not held by it
  const m = world(); const k = await m.cut(); m.chain.add(id(k)); await m.guard().reconcile(); const off = m.guard({ holdUntold: false }); assert.deepEqual(rows(await off.reconcile()), [['stored', 'landed-untold', 'kept']]); assert.ok((await off.press()).v); held(await m.guard().press()).message;
  assert.throws(() => world().guard({ holdUntold: 'yes' }), /holdUntold/);
  ok('never landed: goes at once; conflict: a person\'s as before; holdUntold off (the bare guard): sent, with earlier.sameRequest; it neither clears nor obeys a marker');
}
{ // ---- the runtime checks
  assert.throws(() => checkTold([{ id: 'a', untold: true, same: true }]), /I50/); assert.throws(() => checkTold([{ id: 'a', untold: false, same: true }, { id: 'b', untold: true, same: undefined }]), /I50/); checkTold([{ id: 'a', untold: true, same: false }, { id: 'b', untold: false, same: true }]);
  const e = { id: 'i', key: K, phase: 'submitted', txIds: ['ab'], ttl: '2030-01-01T00:00:00.000Z', tx: 'ff', req: 'r' } as any; const at = new Date().toISOString(); const { tx, ...bare } = e;
  checkTransition(e, { ...bare, landed: at, refused: '' }); assert.throws(() => checkTransition(e, { ...bare, landed: at }), /I35/); assert.throws(() => checkTransition(e, { ...e, refused: '' }), /I50/); assert.throws(() => checkTransition(e, bare), /I13/); assert.throws(() => checkTransition(e, { ...e, req: 's' }), /I13/); assert.throws(() => checkTransition(e, { ...bare, refused: at, landed: at }), /I13/);
  assert.throws(() => checkTransition({ ...e, phase: 'built' }, { ...e, phase: 'built', landed: at, refused: '' }), /I35/);
  // the check right before the bytes go does not rely on what callTx did with the markers before: they appear while it builds
  const w = world(); const e1 = await w.cut(); w.chain.add(id(e1)); await w.guard().reconcile(); const m = (await w.j.get(K))!; await w.j.remove(K, m.id); const sends = w.sent.length;
  const g = w.guard({ sdk: { createUnprovenCallTx: async () => { await w.j.create({ ...m, key: sideKey(K, m.id), slot: K }); return { private: { nextPrivateState: { total: 9n }, unprovenTx: { id: 'ab99', ttl: Date.now() + 600_000 } } }; }, submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) } });
  const r = await g.press(); assert.equal(r.e?.id, 'I50', String(r.e)); assert.equal(w.sent.length, sends, 'not sent'); assert.deepEqual((await w.entries()).map((x) => x.id), [m.id]);
  ok('checkTold right before the bytes go, whatever was done with the markers before; what a marker may look like (I13, I35)');
}
{ // ---- review 2026-12-23, 2: another tab (one that holds no call lock) moved this call aside as refused and went past it. Its
  // entry is not made again in the slot, and both landing is a person's, not "already saved"
  for (const both of [true, false]) {
    const w = world({ answer: false }); const p = w.guard().press(); const s = await w.handed(1); const e = (await w.j.get(K))!; const at = new Date().toISOString();
    await w.j.create({ ...e, key: sideKey(K, e.id), slot: K, refused: at, passedBy: 'other' }); await w.j.remove(K, e.id); w.state = { total: 1n }; // the other tab's call landed and was saved: the same candidate state
    if (both) w.chain.add(s.f.id); const { v, e: err } = await p; assert.ok(!v && err instanceof CallNotStoredError, String(err ?? 'stored'));
    assert.deepEqual([err.outcome, err.reason, err.journal, w.state.total], both ? ['conflict', 'double-landing', 'kept', 1n] : ['pending', 'refused-until-ttl', 'kept', 1n]); assert.deepEqual((await w.entries()).map((x) => [x.key, x.passedBy]), [[sideKey(K, e.id), 'other']], 'one entry, with its marks');
  }
  console.log('ok I35 its entry moved aside by another tab while it waits: settled there with its marks (double-landing is a person\'s), no second copy in the slot');
}
{ // ---- two different requests landed unheard, and a press whose arguments cannot be compared: each is told by its own press (found by the model, seed 201)
  class Choice { v = 1; }
  const w = world(); const a = await w.cut(['yes']); w.chain.add(id(a)); await w.guard().reconcile(); const b = await w.cut(['no']); w.chain.add(id(b)); const g = w.guard(); await g.reconcile();
  const r = await g.press([new Choice()]); held(r, 'not known'); assert.equal(r.e.entry.id, b.id, 'the newest'); assert.deepEqual((await w.entries()).map((x) => x.id), [a.id], 'the one that was not named stays');
  const n = w.sent.length; const r2 = await g.press(['yes']); held(r2); assert.equal(r2.e.entry.id, a.id); assert.equal(w.sent.length, n, 'and its own request is still held'); assert.ok((await g.press(['yes'])).v);
  ok('two different requests landed unheard, then a press that cannot be compared: only the one it names is cleared, the other is still held for its own request');
}
{ // ---- the lock taken over right after the marker went: this press still says so (nobody else will)
  const w = world(); const e = await w.cut(['yes']); w.chain.add(id(e)); await w.guard().reconcile(); let lost = false;
  const j = w.j, remove = j.remove.bind(j); (j as any).hold = async () => Object.assign(async () => {}, { lost: () => lost }); (j as any).remove = async (k: string, i?: string) => { const r = await (remove as any)(k, i); lost = true; return r; };
  held(await w.guard().press(['yes'])); assert.deepEqual([(await w.entries()).length, w.books()], [0, [1, 1]]);
  ok('the lock lost right after the marker was removed: the press that removed it still tells it');
}
{ // ---- a marker journaled without a scope stops its own request of a scoped guard, and no other
  const w = world(); const e = await w.cut(['yes']); w.chain.add(id(e)); await w.guard().reconcile(); const g = w.guard({ scope: 'acct' });
  const r = await g.press(['yes']); assert.ok(r.e instanceof PendingCallError && wasNotSent(r.e) && /WITHOUT scope/.test(r.e.message), String(r.e)); assert.equal(w.sent.length, 1);
  assert.ok((await g.press(['no'])).v); await w.guard().acknowledge(K, { id: e.id }); assert.ok((await g.press(['yes'])).v);
  ok('a marker journaled without a scope: its own request is stopped until it is acknowledged there, another goes');
}
{ // ---- a late refusal of the first hand-over says nothing about the second (I47)
  const w = world({ answer: false }); const g = w.guard(); await g.press(['yes']); const first = await w.handed(1); const rs = g.reconcile(); await w.handed(2);
  first.no(Object.assign(new Error('User rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' })); await rs; await sleep(20);
  const e = (await w.j.get(K))!; assert.deepEqual([e.resent, e.noResend], [1, undefined]); assert.notEqual((await g.reconcile())[0].reason, 'hand-over-refused');
  console.log('ok I47 a late refusal of an earlier hand-over is not read as the answer to the last one');
}
{ // ---- another tab settles this call and leaves its marker while the call still waits for the wallet: the answer does not write over the marker
  const w = world({ answer: false }); const g = w.guard({ waitMs: 400 }); const p = g.press(['yes']); const s = await w.handed(1); await sleep(10);
  const e = (await w.j.get(K))!; await w.j.put({ ...e, refused: '', landed: new Date().toISOString(), tx: undefined, nextPrivateState: undefined } as any); w.state = { total: 1n };
  const over: string[] = []; const put = w.j.put.bind(w.j); (w.j as any).put = async (x: JournalEntry) => { if (!x.landed) over.push(x.phase); return put(x); };
  s.ok(); await sleep(30); assert.ok((await w.j.get(K))?.landed, 'the marker is as the other tab left it'); w.chain.add(id(e)); const r = await p;
  assert.deepEqual([over, !!r.v, w.books(), (await w.entries()).length, w.events.filter((x) => x.kind === 'warning').length], [[], true, [1, 1], 0, 0], String(r.e));
  ok('a marker another tab left while this call waits is not written over by the wallet\'s answer; the call returns its result and the marker goes');
}
{ // ---- one id names one call: a second call opened under the id of a marker would have no entry of its own (found by the model)
  const spec = (tx: string, more: Record<string, unknown>) => ({ contractAddress: 'c', privateStateId: 'p', circuitId: 'other', txIds: [tx], ttl: Date.now() + 600_000, nextPrivateState: { total: 9n }, prevPrivateState: { total: 1n }, ...more });
  for (const where of ['in the slot', 'aside', 'marked by this very open()'] as const) for (const phase of ['submitting', 'submitted'] as const) {
    const w = world(); const e = await w.cut(['yes']); w.chain.add(id(e)); const g = w.guard(); if (where !== 'marked by this very open()') await g.reconcile();
    if (where === 'aside') { await g.open(spec('ee10', { args: [], id: 'its-own' }) as any); assert.ok((await w.j.get(sideKey(K, e.id)))?.landed); }
    const before = (await w.entries()).map((x) => x.id).sort();
    await assert.rejects(g.open(spec('ee11', { args: [], id: e.id, phase }) as any), (x: any) => wasNotSent(x) && /its own id/.test(x.message), `${where}, ${phase}`);
    const after = await w.entries(); assert.deepEqual(after.map((x) => x.id).sort(), before, `${where}, ${phase}`); assert.ok(after.some((x) => x.id === e.id && x.landed && x.txIds![0] === id(e)), 'the marker is as it was');
  }
  ok('open({ id }) with the id of a call that landed and nobody was told (in the slot, aside, settled by this open()): refused, nothing journaled, the marker stays');
}
{ // ---- review 2026-12-23, 3: the earlier entry vanished while the new call waited for it, and it does not show: not "dropped"
  for (const how of ['can still land', 'chain down', 'past its TTL + margin', 'landed'] as const) {
    const w = world({ answer: false }); const p = w.guard({ holdUntold: false }).press(); (await w.handed(1)).no(shutDown()); await p; const e = (await w.j.get(K))!; const builds = w.builds;
    const g = w.guard({ holdUntold: false, ...(how === 'chain down' ? { chain: { genesis: async () => 'g', observe: async () => { if (w.sent.length > 1) throw new Error('fetch failed'); return { time: new Date(), network: 'g', found: null }; } } } : {}) });
    const q = g.press(['no']); await w.handed(2); await w.j.remove(K, e.id); if (how === 'landed') { w.state = { total: 1n }; w.chain.add(id(e)); } if (how.startsWith('past')) w.time = Date.now() + 3_600_000;
    if (how === 'landed' || how.startsWith('past')) { const s = await w.handed(3); w.chain.add(s.f.id); s.ok(); const r = await q; assert.ok(r.v, String(r.e)); assert.equal(r.v.earlier.outcome, how === 'landed' ? 'stored' : 'dropped'); continue; }
    const { e: err } = await q; assert.ok(err instanceof PendingCallError, String(err ?? 'sent')); assert.deepEqual([err.settled!.outcome, w.sent.length, w.builds], [how === 'chain down' ? 'offline' : 'pending', 2, builds], 'not sent beside it'); assert.equal((await w.j.get(K))?.id, e.id, 'its entry is written again');
  }
  console.log('ok I1 the earlier entry gone while a call waits for it: "dropped" only past its TTL + margin; still able to land (or the chain silent): written again, the new call is not sent');
}
{ // ---- I500: told, and the entry could not be removed at that moment: what the person was told is not told again as something nobody knew
  const once = (w: ReturnType<typeof world>, times = 1) => { let left = times; const remove = w.j.remove.bind(w.j); w.j.remove = async (...a) => { if (left > 0) { left--; throw new Error('the disk says no'); } return remove(...a); }; };
  for (const then of ['reconcile', 'press', 'another'] as const) for (const times of [1, 2]) {
    const w = world(), g = w.guard(); once(w, times); const one = await g.press(); assert.ok(one.v, String(one.e)); assert.equal(one.v.journal, 'kept'); assert.deepEqual((await g.pending()).entries, [], 'nothing waits to be told');
    if (then === 'reconcile') { for (let i = 0; i < times; i++) assert.deepEqual(rows(await g.reconcile()), []); assert.deepEqual(await w.entries(), []); }
    const two = await g.press(then === 'another' ? ['no'] : ['yes']); assert.ok(two.v, `${then} ${times}: ${String(two.e)}`); assert.equal(two.v.earlier, undefined); assert.deepEqual(w.books(), [2, 2]);
  }
  { // the press that is held tells it, and so does acknowledge(): the next press goes
    const w = world(), e = await w.cut(); w.chain.add(id(e)); const g = w.guard(); once(w); assert.equal(held(await g.press()).settled!.journal, 'kept'); assert.ok((await g.press()).v, 'told once'); assert.deepEqual(w.books(), [2, 2]);
    const v = world(), x = await v.cut(); v.chain.add(id(x)); const h = v.guard(); await h.reconcile(); once(v); const said = await h.acknowledge(K, { id: x.id }); assert.equal(said!.journal, 'kept'); assert.deepEqual(rows(await h.reconcile()), []); assert.ok((await h.press()).v); assert.deepEqual(v.books(), [2, 2]);
  }
  { // another page cannot know that it was told: it is said once more, and nothing goes twice unseen
    const w = world(); once(w); assert.ok((await w.guard().press()).v); held(await w.guard().press()); assert.deepEqual(w.books(), [1, 1]);
  }
  console.log('ok I500 a result that was told while its entry could not be removed (its own call, the held press, acknowledge()) is not told again on this page, and the next press goes');
}
{ // I570: reconcile() was stopped in the middle of an entry and said "it sends its own 'settled' event": the event comes, whatever there was left to say. (docs/fixes/q1.md)
  for (const how of ['told before', 'told before, a deadline', 'gone meanwhile', 'to be settled']) {
    const w = world(); let g = w.guard(); const { remove, get } = { remove: w.j.remove.bind(w.j), get: w.j.get.bind(w.j) };
    if (how.startsWith('told')) { let once = true; w.j.remove = async (k: string, i?: string) => { if (once) { once = false; throw new Error('EIO'); } return remove(k, i); }; const r = await g.press(); assert.ok(r.v ?? r.e); assert.equal((await w.entries()).length, 1, 'its entry stayed'); }
    else { const e = await w.cut(); w.chain.add(id(e)); g = w.guard(); }
    const e = (await w.entries())[0], stop = new AbortController(); let go!: () => void; const held = new Promise<void>((r) => { go = r; }); let first = false; const list = w.j.list.bind(w.j); w.j.list = async () => { const l = await list(); first = true; return l; }; w.j.get = async (k: string) => { if (first) { first = false; stop.abort(); await held; } return get(k); };
    const from = w.events.length, [r] = await g.reconcile(how.endsWith('deadline') ? { deadlineMs: 20 } : { signal: stop.signal }); assert.deepEqual([r.outcome, r.journal, r.entry?.id], ['busy', 'unknown', e.id]); if (how.startsWith('gone')) await remove(e.key, e.id); go(); await sleep(50);
    const its = w.events.slice(from).filter((x: any) => x.kind === 'settled' && x.entry.id === e.id) as any[]; assert.equal(its.length, 1, `${how}: ${its.length} events`); assert.equal(its[0].outcome, how.startsWith('gone') ? 'busy' : 'stored'); assert.equal(Number(w.state.total), how.startsWith('gone') ? 0 : 1);
  }
  n++; console.log("ok I570 the entry that was being settled when reconcile() stopped sends its 'settled' event once: also when it was told before (stored), and when it is gone (busy: nobody here knows how it ended)");
}
{ // I887: the wallet said no and the request went in all the same. Its marker is taken away by whoever tells of it while the same request is on its way: that press hears of a refused call that landed, as it does from the marker. (docs/fixes/i3b.md)
  for (const refused of [true, false]) {
    const w = world({ answer: false }), g = w.guard(), first = g.press(); const s = await w.handed(1);
    s.no(refused ? Object.assign(new Error('User rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' }) : shutDown()); const one = await first; assert.equal(one.e.name, refused ? 'WalletRefusedError' : 'CallNotStoredError', String(one.e)); const e = (await w.j.get(K))!; assert.equal(!!e.refused, refused);
    w.chain.add(id(e)); assert.equal((await g.reconcile())[0].reason, refused ? 'refused-landed' : 'landed-untold'); const by = await g.press(); // it takes the marker away
    const two = await g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', args: ['yes'], pressed: { n: 0, at: 0 } } as any).then(() => ({ e: undefined as any }), (e2: any) => ({ e: e2 })); // (began before anybody was told, and came to the lock after)
    for (const x of [by, two]) assert.ok(x.e && wasNotSent(x.e), String(x.e)); assert.deepEqual([by, two].map(({ e: x }) => [x.name, x.settled?.outcome, x.settled?.reason, x.settled?.journal, x.settled?.sameRequest]), [0, 1].map(() => [refused ? 'RefusedCallLandedError' : 'PendingCallError', 'stored', refused ? 'refused-landed' : 'landed-untold', 'removed', true])); assert.match(two.e.settled.detail, /was told after this press had begun/);
    const said = adviceForError(two.e, { lang: 'en' } as any); assert.deepEqual([said.advice.code, said.sendAgain], [refused ? 'refused-landed' : 'saved', false]); assert.equal(w.sent.length, 1);
  }
  n++; console.log('ok I887 a refused call that landed is told as one to the same request on its way, also when its marker was taken away in between');
}
{ // I890: a reconcile() the app shows itself: a watch that had said "nothing" and finds nothing again says so once more when it is asked to tell
  const w = world(), g = w.guard(), said: string[] = [], x = g.watch({ onChange: (rs) => { said.push(rs.map((r) => r.outcome).join() || '-'); }, minMs: 60_000 }); await sleep(20); assert.deepEqual(said, ['-']);
  await x.check(); assert.deepEqual(said, ['-'], 'nothing new'); await x.check({ tell: true }); assert.deepEqual(said, ['-', '-']); x.stop(); ok('I890 check({ tell: true }) says what it finds, also when that is what was said last');
}
console.log(`\ntold: ${n} ok (I50)`);
process.exit(0); // wallets that never answered
