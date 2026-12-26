// I55: the circuit's return value survives with the call: journaled (encrypted) with the candidate state, given back by
// guard.circuitResult(r) once the call is stored, until it is told; one the journal cannot carry never stops the call and its
// absence is said; nowhere else (events, errors, results, pending(), files in plain text).   node test/result.unit.ts
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inspect } from 'node:util';
import { FileJournalStore } from '../src/journal/file.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, CallNotStoredError, PendingCallError, RefusedCallLandedError, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf, stateHash } from '../src/core/hash.ts';
import { encode } from '../src/core/codec.ts';
import { checkTransition } from '../src/core/invariants.ts';
import { entryInfo, type JournalStore } from '../src/core/types.ts';

const K = keyOf('c', 'p'); const dir = mkdtempSync(path.join(tmpdir(), 'cg-result-'));
const refusal = () => Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' });
function world(j: JournalStore = new MemoryJournalStore()) {
  const w = {
    j, builds: 0, state: { total: 0n } as any, chain: new Set<string>(), land: true, refuse: false, time: null as number | null, events: [] as GuardEvent[], returns: undefined as unknown,
    guard(extra: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: async (f: any) => { if (w.refuse) throw refusal(); if (!w.land) throw new Error('Remote API shut down'); w.chain.add(f.id); return f.id; } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 60, pollMs: 2, refusedSettleMs: 0, holdUntold: true, onEvent: (e: GuardEvent) => { w.events.push(e); },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.has(i)); return { time: new Date(w.time ?? Date.now()), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async () => { const id = `ab${(2 + w.builds++).toString(16).padStart(4, '0')}`; return { private: { result: w.returns, nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id, ttl: Date.now() + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
        } as any, ...extra,
      } as any);
      const press = (args: unknown = ['yes'], circuitId = 'vote') => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId, args } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    /** Handed over, no answer, the page is gone; then it lands (or not). */
    async cut(returns: unknown, lands = true, extra: Record<string, unknown> = {}) { w.returns = returns; w.land = false; const { e } = await w.guard(extra).press(); assert.ok(e instanceof CallNotStoredError, String(e)); w.land = true; const x = (await w.j.get(K))!; if (lands) w.chain.add(x.txIds![0]); return { e, x }; },
  };
  return w;
}
let n = 0; const ok = (what: string) => { n++; console.log(`ok I55 ${what}`); };
const SECRET = 'receipt-secret-4711', BYTES = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x47, 0x11]), HEX = 'deadbeef4711';
const RICH = () => [{ number: 2n ** 80n, tag: Uint8Array.from(BYTES), first: true, note: SECRET, none: null, list: [1n, [false, 'x'], { deep: Uint8Array.from([7]) }] }, 0n];

{ // ---- cut off, landed: given back with every kind of value, until it is told; each time a copy; also from an encrypted file
  const store = () => new FileJournalStore(path.join(dir, 'a'), 'a-journal-password'); const w = world(store()); await w.cut(RICH());
  for (const f of readdirSync(path.join(dir, 'a'), { recursive: true, withFileTypes: true })) if (f.isFile()) { const text = readFileSync(path.join(f.parentPath, f.name), 'utf8'); for (const s of [SECRET, HEX]) assert.ok(!text.includes(s), `${f.name} holds it in plain text`); }
  for (let reload = 0; reload < 3; reload++) { // every start says it again
    w.j = store(); const g = w.guard(); const [r] = await g.reconcile(); assert.deepEqual([r.outcome, r.reason, r.journal], ['stored', 'landed-untold', 'kept']);
    const got = g.circuitResult(r); assert.deepEqual(got, { known: true, value: RICH() }); assert.ok(got.known); (got.value as any)[0].number = 5n; (got.value as any)[0].tag[0] = 0;
    assert.deepEqual(g.circuitResult(r), { known: true, value: RICH() }, 'a copy each time');
  }
  const g = w.guard(); w.returns = 'other'; const other = await g.press([1n], 'reveal'); assert.ok(other.v, String(other.e)); assert.equal(other.v.result, 'other'); assert.equal(g.circuitResult(other.v).known, false, 'a CallResult has its own');
  const same = await g.press(); assert.ok(same.e instanceof PendingCallError); assert.deepEqual(g.circuitResult(same.e.settled!), { known: true, value: RICH() }, 'the press of the same request that is told');
  assert.equal((await g.pending()).entries.length, 0); w.returns = 7n; const again = await g.press(); assert.equal(again.v.result, 7n);
  ok('bigint, bytes, nested: given back after every reload until the press that is told, a copy each time; encrypted on disk; the call after it has its own');
}
{ // ---- acknowledge() ends it; another request's `earlier` gives it too; without holdUntold it is given with the one result that settles it
  const w = world(); await w.cut(RICH()); const g = w.guard(); const [r] = await g.reconcile(); await g.acknowledge(r.key, { id: r.entry!.id }); assert.equal((await w.j.list()).entries.length, 0); assert.deepEqual(await g.reconcile(), []);
  await w.cut(RICH()); const o = await w.guard().press(['no']); assert.ok(o.v, String(o.e)); const g2 = w.guard(); void g2; assert.equal(o.v.earlier.outcome, 'stored');
  const w2 = world(); await w2.cut(RICH(), true, { holdUntold: false }); const p = w2.guard({ holdUntold: false }); const s = await p.press(['no']); assert.deepEqual([p.circuitResult(s.v.earlier), (await w2.j.list()).entries.length], [{ known: true, value: RICH() }, 0]);
  const w3 = world(); await w3.cut(RICH(), true, { holdUntold: false }); const q = w3.guard({ holdUntold: false }); const [x] = await q.reconcile(); assert.deepEqual([x.journal, q.circuitResult(x)], ['removed', { known: true, value: RICH() }]);
  const marks = (await w.j.list()).entries; assert.equal(marks.length, 1); assert.deepEqual([marks[0].nextPrivateState, marks[0].tx, marks[0].result], [undefined, undefined, { value: RICH() }], 'the marker keeps only this');
  ok('acknowledge() removes it with the entry; `earlier` of another request gives it; without holdUntold the result that settles the call gives it');
}
{ // ---- the wallet said it refused it, and it landed
  const w = world(); w.returns = RICH(); w.refuse = true; const g = w.guard(); await g.press(); w.refuse = false; w.chain.add((await w.j.get(K))!.txIds![0]);
  const r = await g.press(); assert.ok(r.e instanceof RefusedCallLandedError); assert.deepEqual(g.circuitResult(r.e.settled!), { known: true, value: RICH() });
  ok('a call the wallet said it refused that landed: the press that is told gives it');
}
{ // ---- what the journal cannot carry: the call goes, and it is said where and what kind, with no key name and no value
  class Point { x = 1n; } const loop: any = { a: 1n }; loop.me = loop; const trap = new Proxy({}, { ownKeys() { throw new Error(SECRET); }, getPrototypeOf() { throw new Error(SECRET); } });
  const cases: [unknown, RegExp][] = [[new Map([[SECRET, undefined]]), /result\{#1\} is undefined/], [{ [SECRET]: [1n, new Point()] }, /result\{#1\}\[1\] is a Point/], [loop, /result\{#2\} is a cycle/], [[new Date(NaN)], /result\[0\] is an invalid Date/], [() => SECRET, /result is a function/], [{ a: undefined }, /result\{#1\} is undefined/], [trap, /cannot be read/]];
  for (const [value, say] of cases) {
    const w = world(); w.returns = value; const live = await w.guard().press(); assert.ok(live.v, String(live.e)); assert.equal(live.v.result, value, 'a call that is not cut off gives it as it is'); assert.equal(live.v.journal, 'removed');
    await w.cut(value); const g = w.guard(); const [r] = await g.reconcile(); const got = g.circuitResult(r); assert.ok(!got.known && got.why === 'not-encodable', JSON.stringify(got)); assert.match(got.detail, say); assert.ok(!got.detail.includes(SECRET)); assert.deepEqual([w.chain.size, Number(w.state.total)], [2, 2]);
  }
  for (const value of [undefined, null, [], '', 0, false, {}]) { const w = world(); await w.cut(value); const g = w.guard(); const [r] = await g.reconcile(); assert.deepEqual(g.circuitResult(r), { known: true, value }); }
  ok(`${cases.length} values the journal cannot carry: the call is sent and saved all the same, and its absence is said (place and kind only); undefined, null, [], '', 0, false, {} are values`);
}
{ // ---- not there yet, or not recorded: said, never guessed
  const w = world(); const { x } = await w.cut(RICH(), false); const g = w.guard(); let [r] = await g.reconcile(); let c = g.circuitResult(r); assert.deepEqual([r.outcome, c.known, !c.known && c.why], ['pending', false, 'not-stored']);
  w.time = Date.parse(x.ttl!) + 3_600_000; [r] = await g.reconcile(); c = g.circuitResult(r); assert.deepEqual([r.outcome, !c.known && c.why], ['dropped', 'not-stored']);
  const o = world(); const { x: e } = await o.cut(RICH()); const { result: _, ...old } = e; o.j = new MemoryJournalStore(); await o.j.create(old as any); const h = o.guard(); [r] = await h.reconcile(); c = h.circuitResult(r); assert.deepEqual([r.outcome, !c.known && c.why], ['stored', 'not-recorded'], 'an entry of 0.1.1-rc3 or earlier');
  c = h.circuitResult({ ...r }); assert.deepEqual(!c.known && c.why, 'not-recorded', 'a copy the app made is not a result of this guard'); for (const y of [null, undefined, {}, 'x'] as any[]) { c = h.circuitResult(y); assert.equal(!c.known && c.why, 'not-stored'); }
  ok('pending or dropped: not-stored; journaled by an older version: not-recorded');
}
{ // ---- open(): the app's own hand-over, or an entry carried from a backup
  const spec = (more: object) => ({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', txIds: ['ab0001'], ttl: Date.now() + 600_000, nextPrivateState: { total: 1n }, prevHash: stateHash({ total: 0n }), id: 'carried', phase: 'submitted' as const, ...more });
  const cases: [object, object][] = [[{}, { known: false, why: 'not-recorded' }], [{ result: { value: RICH() } }, { known: true, value: RICH() }], [{ result: {} }, { known: true, value: undefined }], [{ result: { value: { a: undefined } } }, { known: false, why: 'not-encodable' }], [{ result: { lost: 'result is a Map' } }, { known: false, why: 'not-encodable' }], [{ result: 'damaged' as any }, { known: false, why: 'not-encodable' }]];
  for (const [more, want] of cases) { const w = world(); w.chain.add('ab0001'); const g = w.guard(); assert.equal((await g.open(spec(more))).opened, true); const [r] = await g.reconcile(); const { detail: _, ...got } = g.circuitResult(r) as any; assert.equal(r.outcome, 'stored'); assert.deepEqual(got, want); }
  ok('open({ result }): as given, or its absence said; it never stops the entry');
}
{ // ---- private: not in events, errors, results, pending(), messages; not even hidden on them
  const w = world(); const { e: cutOff, x } = await w.cut(RICH()); const g = w.guard(); const rs = await g.reconcile(), pending = await g.pending(), r = await g.press(); assert.ok(r.e instanceof PendingCallError);
  const all = [cutOff, rs, w.events, pending, r.e, r.e.settled, r.e.entry, entryInfo(x)];
  for (const [i, y] of all.entries()) for (const text of [inspect(y, { depth: 20, showHidden: true, getters: true }), encode(y), String((y as any).message ?? '')]) for (const s of [SECRET, HEX, String(2n ** 80n), 'result:']) assert.ok(!text.includes(s), `${i}: ${s}`);
  assert.ok(!('result' in entryInfo(x)));
  ok('not in events, errors, results, pending() or messages (also non-enumerable ones); only circuitResult() gives it');
}
{ // ---- I55 at every journal write: recorded once, with the candidate state, before the hand-over
  const base = { key: 'k', id: 'i', contractAddress: 'c', privateStateId: 'p', circuitId: 'v', owner: { pid: 1, host: 'h', run: 'r' }, createdAt: '', updatedAt: '' }, res = { value: 1n };
  const reserved = { ...base, phase: 'reserved' as const }, built = { ...base, phase: 'built' as const, result: res }, sent = { ...built, phase: 'submitting' as const };
  checkTransition(reserved, built); checkTransition(built, sent); checkTransition(reserved, { ...base, phase: 'built' }); checkTransition({ ...base, phase: 'built' }, { ...base, phase: 'submitting' });
  for (const [a, b] of [[built, { ...sent, result: undefined }], [sent, { ...sent, result: { value: 1n } }], [{ ...base, phase: 'built' as const }, sent], [reserved, sent]]) assert.throws(() => checkTransition(a as any, b as any), /I55/);
  ok('checkTransition: written once with the built call, never changed, dropped or added later');
}
rmSync(dir, { recursive: true, force: true });
console.log(`\nresult: ${n} ok (I55)`);
