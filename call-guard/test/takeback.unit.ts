// I170 (V6 "느린 두 칸", T3 S3.wallet-reject.reopen): the wallet refused to send a request, the app was told, and the person presses that
// very request again at once. Was: a new transaction that first waited out the settling window (30 s), because the refused one may have
// been relayed all the same. Now the same bytes go again: same ids, applied once by the ledger, whichever copy arrives and whenever.
// Every scene ends with the same count: what the ledger applied is what the device holds, and never more than was asked for.
//   node test/takeback.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, PendingCallError, RefusedCallLandedError, wasNotSent, wasRefused, REFUSED_SETTLE_MS } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { sideKey, type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { checkResend, checkTransition } from '../src/core/invariants.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const K = keyOf('c', 'p'); const W = REFUSED_SETTLE_MS, FAST = 50; // (what the guard sleeps on its clock passes 50 times as fast)
const no = () => Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' });
/** One device and a ledger that applies one transaction id once. wallet: ok; locked (refused, nothing went); relayed (refused, but the bytes went: they land by land()); silent; node (the node said no). */
function world(o: { psid?: string } = {}) {
  const psid = o.psid === undefined ? 'p' : o.psid;
  const w = {
    builds: 0, state: { total: 0n } as any, sent: [] as string[], pool: new Set<string>(), chain: [] as string[], skew: 0, slept: 0, result: (n: number): unknown => ({ receipt: BigInt(n) }), onSubmit: null as null | (() => void | Promise<void>),
    wallet: 'ok' as 'ok' | 'locked' | 'relayed' | 'silent' | 'node', j: new MemoryJournalStore() as JournalStore,
    land(id: string) { w.pool.delete(id); if (!w.chain.includes(id)) w.chain.push(id); },
    guard({ reload = false, ...extra }: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: async (f: any) => {
          w.sent.push(f.id); await w.onSubmit?.();
          if (w.wallet === 'locked') throw no(); if (w.wallet === 'node') throw new Error('1010: Invalid Transaction: Custom error: 170');
          if (w.wallet === 'relayed') { w.pool.add(f.id); throw no(); }
          if (w.wallet === 'silent') return new Promise(() => {});
          w.land(f.id); return f.id;
        } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 60, pollMs: 2, holdUntold: true,
        clock: { mono: () => performance.now() + w.skew - (reload ? 1e13 : 0), wall: () => Date.now() + w.skew, sleep: async (ms: number) => { w.skew += ms * FAST; w.slept += ms * FAST; await sleep(0); } },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.includes(i)); return { time: new Date(Date.now() + w.skew), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 7 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async () => { const n = 1 + w.builds++, id = `ab${n.toString(16).padStart(4, '0')}`; return { public: { nextContractState: `after ${n}` }, private: { result: w.result(n), nextPrivateState: psid === '' ? undefined : { total: w.state.total + 1n }, unprovenTx: { id, ttl: Date.now() + w.skew + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
          txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
        } as any, ...extra,
      } as any);
      const press = (args: unknown = ['yes'], circuitId = 'vote', given: Record<string, unknown> = {}) => g.callTx({ contractAddress: 'c', ...(psid === '' ? {} : { privateStateId: psid }), circuitId, args, ...given } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entries: async () => (await w.j.list()).entries,
    /** Applied by the ledger, held by the device. */
    books: () => [w.chain.length, Number(w.state.total)],
  };
  return w;
}
type World = ReturnType<typeof world>;
const refused = async (w: World, how: 'locked' | 'relayed' = 'locked', g = w.guard(), args: unknown = ['yes']) => { w.wallet = how; const { e } = await g.press(args); assert.ok(wasRefused(e), String(e)); w.wallet = 'ok'; w.slept = 0; return g; };
let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };

for (const where of ['the same tab', 'after a reload'] as const) {
  const w = world(); const g = await refused(w); const h = where === 'the same tab' ? g : w.guard({ reload: true });
  const { v, e } = await h.press(); assert.ok(v, String(e));
  assert.deepEqual([w.sent, w.builds, w.slept, w.books(), await w.entries()], [['ab0001', 'ab0001'], 1, 0, [1, 1], []], 'the same transaction, no new one, no wait');
  assert.deepEqual([v.result, v.private, v.public, v.txId, v.status, v.blockHeight, v.journal, v.earlier], [{ receipt: 1n }, { result: { receipt: 1n }, nextPrivateState: { total: 1n } },
    { ...(where === 'the same tab' ? { nextContractState: 'after 1' } : {}), txId: 'ab0001', status: 'SucceedEntirely', blockHeight: 7 }, 'ab0001', 'SucceedEntirely', 7, 'removed', undefined], 'the result of a request like any other');
  const next = await h.press(); assert.deepEqual([next.v?.txId, w.books()], ['ab0002', [2, 2]], 'and the next press is a new request');
  ok(`refused, the same request again, ${where}: the same transaction goes at once and the press gives its result; the one after it is new`);
}
{ // the refused copy had been relayed. It lands before the press, while the press waits, or long after: always once
  const w = world(); const g = await refused(w, 'relayed'); w.land('ab0001'); const { e } = await g.press(); assert.ok(e instanceof RefusedCallLandedError); assert.deepEqual([w.sent.length, w.books()], [1, [1, 1]]);
  const x = world(); const h = await refused(x, 'relayed'); x.wallet = 'silent'; x.onSubmit = () => { setTimeout(() => x.land('ab0001'), 10); }; const r = await h.press(); assert.deepEqual([r.v?.txId, x.sent.length, x.books()], ['ab0001', 2, [1, 1]]);
  const y = world(); const i = await refused(y, 'relayed'); const late = await i.press(); y.land('ab0001'); assert.ok(late.v); await i.reconcile(); assert.deepEqual([y.books(), await y.entries()], [[1, 1], []]);
  ok('it had been relayed after all, and lands before, during or after the press: applied once, stored once');
}
{ // refused again and again: told as the first time, and the same bytes each time, until their time is over (I402)
  const w = world(); const g = await refused(w);
  for (let i = 0; i < 5; i++) { w.wallet = 'locked'; const { e } = await g.press(); assert.ok(wasRefused(e) && !wasNotSent(e), String(e)); assert.equal(e.refusedEntry.id, (await w.entries())[0].id); assert.match(String(e.cause.message), /locked/); const [x] = await w.entries(); assert.deepEqual([typeof x.refused, x.noResend, x.resent, x.key], ['string', undefined, i + 1, K], 'told each time, never taken in between (I174)'); }
  assert.deepEqual([[...new Set(w.sent)], w.sent.length, w.builds, w.books()], [['ab0001'], 6, 1, [0, 0]]);
  // I402: past the window as well, and one that the wallet had relayed all the same lands whenever it likes: once
  w.skew += W; w.wallet = 'relayed'; assert.ok(wasRefused((await g.press()).e)); w.skew += 5 * W; w.slept = 0; w.wallet = 'ok'; const { v } = await g.press(); w.land('ab0001'); await g.reconcile();
  assert.deepEqual([v?.txId, w.slept, w.builds, w.books(), await w.entries()], ['ab0001', 0, 1, [1, 1], []], 'it went as a second transaction');
  // its time is over: it can land no more, and a new one goes
  const x = world(); const h = await refused(x); x.skew += 3_600_000; const r = await h.press(); assert.deepEqual([r.v?.txId, x.books()], ['ab0002', [1, 1]]);
  ok('refused 7 times, some of them long after the window: one transaction, done once (I402); its time over: a new one');
}
for (const [what, there, said] of [['the journal folder is gone with it', 0, 'unknown'], ['the disk is full', 1, 'kept']] as const) { // I870: the write that sends the refused call on fails. Nothing goes, and what is said of its entry is what the journal holds
  const w = world(), g = await refused(w);
  const j = w.j as any, put = j.put.bind(j), sent = w.sent.length; j.put = async (e: JournalEntry) => { if (!there) await j.remove(e.key, e.id); throw new Error(what); };
  const { e } = await g.press(); j.put = put; assert.ok(e instanceof PendingCallError && wasNotSent(e), String(e)); assert.deepEqual([w.sent.length, w.books(), (await w.entries()).length, e.settled?.journal], [sent, [0, 0], there, said], e.settled?.detail);
  assert.match(e.message, new RegExp(`could not be journaled .*${what}`)); if (!there) assert.match(e.settled!.detail, /reads as gone/);
}
ok('the write before a refused call goes again fails: not sent, and "kept" is said only of an entry that is there (I870)');
{ // whatever is not clearly this request, or cannot be done with the same bytes, goes the way it went: aside, the window, a new transaction
  const scenes: Record<string, { args?: unknown; circuit?: string; extra?: Record<string, unknown>; before?: (w: World) => void | Promise<void>; wait: boolean; refuse?: (w: World) => Promise<any> }> = {
    'other arguments': { args: ['no'], wait: true }, 'another circuit': { circuit: 'reveal', wait: true }, 'arguments that cannot be compared': { args: [new Date(0)], wait: true },
    'without holdUntold': { extra: { holdUntold: false }, wait: true }, 'no window': { extra: { refusedSettleMs: 0 }, wait: false },
    'the stored state changed meanwhile': { before: (w) => { w.state = { total: 0n, note: 'changed by the app' }; }, wait: true },
    'a return value the journal could not carry': { refuse: async (w) => { w.result = () => ({ a: undefined }); const g = await refused(w); w.result = () => 1; return g; }, wait: true },
    'an SDK that cannot read bytes back': { refuse: async (w) => { const g = await refused(w); const [x] = await w.entries(); await w.j.put({ ...x, tx: undefined }); return g; }, wait: true },
  };
  for (const [name, s] of Object.entries(scenes)) {
    const w = world(); const g = s.refuse ? await s.refuse(w) : await refused(w, 'locked', w.guard(s.extra)); await s.before?.(w); w.slept = 0;
    const { v, e } = await g.press(s.args ?? ['yes'], s.circuit); assert.ok(v, `${name}: ${e}`);
    assert.deepEqual([w.sent, w.builds, w.books()], [['ab0001', 'ab0002'], 2, [1, 1]], name); assert.equal(w.slept > W * 0.8, s.wait, `${name}: waited ${w.slept}`);
    const [x] = await w.entries(); assert.deepEqual([x.key, !!x.passedBy, x.resent], [sideKey(K, x.id), true, undefined], name);
  }
  const w = world(); const g = w.guard(); w.wallet = 'node'; assert.equal((await g.press()).e.reason, 'node-refused'); w.wallet = 'ok'; const { v } = await g.press(); assert.deepEqual([v?.txId, w.sent], ['ab0002', ['ab0001', 'ab0002']], 'the node would only refuse these bytes again (I110)');
  ok(`${Object.keys(scenes).length + 1} cases that are not taken up: aside, and a new transaction as before`);
}
{ // I405: the bytes went again and the node says no to them now: the wallet may have relayed the first copy, so no new transaction until its time is over
  const w = world(); const g = await refused(w); let i = 0; w.onSubmit = () => { w.wallet = i++ ? 'ok' : 'node'; };
  const { e } = await g.press(); assert.ok(e instanceof PendingCallError, String(e)); assert.deepEqual([w.sent, w.books()], [['ab0001', 'ab0001'], [0, 0]]);
  w.skew += 3_600_000; const { v } = await g.press(); assert.deepEqual([v?.txId, w.sent, w.books()], ['ab0002', ['ab0001', 'ab0001', 'ab0002'], [1, 1]]);
  ok('the node refuses the bytes this time: held until their time is over, then a new transaction (I405)');
}
{ // no answer: "checking", never "refused" and never "not sent"; what it became is told later, once
  const w = world(); const g = await refused(w); w.wallet = 'silent'; const { e } = await g.press(); assert.ok(e instanceof PendingCallError && e.settled?.reason === 'resent' && e.settled.sameRequest === true, String(e));
  const [x] = await w.entries(); assert.deepEqual([x.refused, x.resent, x.key], [undefined, 1, K]); w.land('ab0001'); w.wallet = 'ok';
  assert.deepEqual((await g.reconcile()).map((r) => [r.outcome, r.reason]), [['stored', 'landed-untold']]); const p = await g.press(); assert.ok(p.e instanceof PendingCallError && p.e.settled?.outcome === 'stored'); assert.deepEqual([w.sent.length, w.books()], [2, [1, 1]]);
  ok('the wallet does not answer this time: "checking", and once it landed the next press is told so');
}
{ // the page dies right after the bytes went again (or right before): the next start finds a sent call, and nothing is lost or done twice
  for (const went of [true, false]) {
    const w = world(); const g = await refused(w);
    if (went) { w.wallet = 'silent'; let gone!: () => void; const sent = new Promise<void>((r) => { gone = r; }); w.onSubmit = () => gone(); void g.press(); await sent; w.onSubmit = null; await sleep(80); }
    else { const [x] = await w.entries(); await w.j.put({ ...x, refused: undefined, resent: 1 }); } // (that one write: a dead process of its own is test/start.kill.ts's)
    const [x] = await w.entries(); assert.deepEqual([x.refused, x.resent, w.sent.length], [undefined, 1, went ? 2 : 1], 'the refusal is taken back before anything goes');
    w.wallet = 'ok'; w.skew += 1_000; const h = w.guard({ reload: true }); if (went) w.land('ab0001');
    let r = await h.reconcile(); for (let i = 0; i < 20 && r[0]?.outcome !== 'stored'; i++) { await sleep(20); r = await h.reconcile(); }
    assert.deepEqual([r[0].outcome, r[0].reason, w.books(), new Set(w.sent).size], ['stored', 'landed-untold', [1, 1], 1], `went ${went}`);
  }
  ok('cut off right before or after the bytes went again: the next start finishes it, once');
}
{ // another tab sees it land first: this press still gives its own result, and nobody is told a second time
  const w = world(); const g = await refused(w); w.wallet = 'silent'; const other = w.guard(); w.onSubmit = () => { w.land('ab0001'); }; const p = g.press(); await sleep(1); for (let i = 0; i < 5; i++) { await other.reconcile(); await sleep(1); }
  const { v, e } = await p; assert.deepEqual([v?.txId, v?.result, v?.private.nextPrivateState], ['ab0001', { receipt: 1n }, { total: 1n }], String(e)); assert.deepEqual([w.books(), await w.entries()], [[1, 1], []]);
  ok('settled by another tab meanwhile: this press still gives its result');
}
{ // a contract without private state (I56): the slot is the request itself
  const w = world({ psid: '' }); const g = await refused(w); const { v } = await g.press(); assert.deepEqual([v?.txId, v?.result, w.sent, w.slept, w.chain.length], ['ab0001', { receipt: 1n }, ['ab0001', 'ab0001'], 0, 1]);
  ok('without private state: the same');
}
{ // I230, I231: what the app gives with a request. One requestId: the bytes of the first press count, whatever is new in this one. Without it, another patchState is another transaction
  for (const psid of ['p', '']) {
    const w = world({ psid }); const g = w.guard(), given = { requestId: 'deposit 1' }; w.wallet = 'locked'; const first = await g.press([1], 'vote', given); assert.ok(wasRefused(first.e), String(first.e)); w.wallet = 'ok'; w.slept = 0;
    const { v, e } = await g.press([2], 'vote', given); assert.deepEqual([v?.txId, w.sent, w.builds, w.slept], ['ab0001', ['ab0001', 'ab0001'], 1, 0], `${psid}: ${e}`);
    const x = world({ psid }); const h = x.guard(); x.wallet = 'locked'; await h.press([1], 'vote', given); x.wallet = 'ok'; const o = await h.press([1], 'vote', { requestId: 'deposit 2' }); assert.deepEqual([o.v?.txId, x.sent], ['ab0002', ['ab0001', 'ab0002']], `${psid}: another name is another request, ${o.e}`);
  }
  const note = (text: string) => ({ patchState: (s: any) => ({ ...s, note: text }) });
  for (const [second, sent, why] of [[note('a'), ['ab0001', 'ab0001'], 'the same input'], [note('b'), ['ab0001', 'ab0002'], 'another input'], [{ ...note('b'), requestId: 'n' }, ['ab0001', 'ab0002'], 'a name the first press did not have']] as const) {
    const w = world(); const g = w.guard(); w.wallet = 'locked'; await g.press(['yes'], 'vote', note('a')); w.wallet = 'ok'; const { v, e } = await g.press(['yes'], 'vote', second);
    assert.ok(v, String(e)); assert.deepEqual([w.sent, w.state.note === undefined || w.chain.length === 1], [sent, true], why);
  }
  const w = world(); const g = w.guard(); w.wallet = 'locked'; await g.press(['yes'], 'vote', { ...note('a'), requestId: 'n' }); w.wallet = 'ok'; const { v } = await g.press(['no'], 'vote', { ...note('b'), requestId: 'n' });
  assert.deepEqual([v?.txId, w.sent, w.builds], ['ab0001', ['ab0001', 'ab0001'], 1], 'one name: the input of the first press');
  ok('what is given with a request: one requestId is one request whatever else is new; without it another patchState is a new transaction');
}
{ // I231 on a store without update(): get and set, and the call is built on what was stored; options of ours never reach the SDK
  const w = world(); const seen: any[] = []; const g = w.guard({ sdk: { createUnprovenCallTx: async (_p: unknown, o: any) => { seen.push([Object.keys(o).sort(), structuredClone(w.state)]); return { public: {}, private: { result: 1, nextPrivateState: { ...w.state, total: w.state.total + 1n }, unprovenTx: { id: 'ab0001', ttl: Date.now() + 600_000 } } }; }, submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) } });
  const { v, e } = await g.press(['yes'], 'vote', { requestId: 'n', patchState: (s: any) => ({ ...s, secret: 'x' }) }); assert.ok(v, String(e));
  assert.deepEqual([seen, w.state], [[[['args', 'circuitId', 'contractAddress', 'privateStateId'], { total: 0n, secret: 'x' }]], { total: 1n, secret: 'x' }]);
  // (this store hands out what it holds: a function that changes its argument and then throws must not have changed that)
  const x = world(), bad = await x.guard().press(['yes'], 'vote', { patchState: (s: any) => { s.secret = 'x'; throw new Error('no'); } }); assert.deepEqual([bad.e?.name, wasNotSent(bad.e), x.state, x.sent, await x.entries()], ['PatchStateError', true, { total: 0n }, [], []]);
  ok('patchState on a store without update(); the SDK is given neither option');
}
{ // the runtime checks behind it (I13, I170)
  const at = new Date().toISOString(), e = { key: K, id: 'x', contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', phase: 'submitting', owner: { pid: 1, host: 'h', run: 'r' }, txIds: ['ab'], ttl: at, tx: 'aa', refused: at, createdAt: at, updatedAt: at } as unknown as JournalEntry;
  const back = { ...e, refused: undefined, resent: 1 }; checkTransition(e, back);
  assert.throws(() => checkTransition(e, { ...e, refused: undefined }), /I13/, 'not counted'); assert.throws(() => checkTransition({ ...e, passedBy: 'y' }, { ...back, passedBy: 'y' }), /I13/); assert.throws(() => checkTransition({ ...e, refusedBy: 'node' }, { ...back, refusedBy: 'node' }), /I13|I110/); assert.throws(() => checkTransition({ ...e, slot: K, key: sideKey(K, 'x') }, { ...back, slot: K, key: sideKey(K, 'x') }), /I13/);
  const info = { txIds: ['ab'], ttl: Date.parse(at) }, by = { press: true, refusedLast: true, max: 3 };
  checkResend(e, info, 'aa', { ...by, back: true }); assert.throws(() => checkResend(e, info, 'aa', by), /I47/); assert.throws(() => checkResend(e, info, 'aa', { ...by, press: false, back: true }), /I170|I47/); assert.throws(() => checkResend({ ...e, passedBy: 'y' }, info, 'aa', { ...by, back: true }), /I170/); assert.throws(() => checkResend({ ...e, refusedBy: 'node' }, info, 'aa', { ...by, back: true }), /I170/);
  ok('a refusal goes only with a counted send of the same bytes, on a press, and never one the node made or a later call passed');
}
{ // any order of refusals, relays, late landings, reloads and presses of one request: one landing per press that was told "done", and the books agree
  const RUNS = Number(process.env.RUNS ?? 150); let seed = Number(process.env.SEED ?? 20261226); const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 2 ** 32; }; let taken = 0, landedTold = 0;
  for (let run = 0; run < RUNS; run++) {
    const w = world(); let g = w.guard(); const log: string[] = []; let done = 0, told = 0;
    for (let step = 0; step < 6; step++) {
      w.wallet = (['ok', 'locked', 'locked', 'relayed', 'silent'] as const)[Math.floor(rnd() * 5)]; if (rnd() < 0.3) for (const id of w.pool) if (rnd() < 0.5) w.land(id);
      if (rnd() < 0.2) { g = w.guard({ reload: true }); log.push('reload'); } if (rnd() < 0.2) w.skew += rnd() * 2 * W;
      const lateLand = rnd() < 0.3; w.onSubmit = lateLand ? () => { setTimeout(() => { for (const id of w.pool) w.land(id); }, 3); } : null;
      const before = w.sent.length; const { v, e } = await g.press(); if (v) done++; else if (e instanceof RefusedCallLandedError || (e instanceof PendingCallError && e.settled?.outcome === 'stored')) { told++; landedTold++; }
      log.push(`${w.wallet}:${v ? `ok ${v.txId}` : e.name}${w.sent.length > before && w.sent.at(-1) === w.sent[before - 1] ? ' (again)' : ''}`); if (v && w.sent.slice(0, before).includes(v.txId)) taken++;
      if (e && !v && wasNotSent(e) && !(e instanceof PendingCallError) && w.sent.length > before) assert.fail(`run ${run}: "not sent" after a hand-over: ${log.join(', ')}`);
    }
    for (const id of w.pool) w.land(id); w.wallet = 'ok'; for (let i = 0; i < 3; i++) await w.guard().reconcile();
    const open = await w.entries(), twice = (await w.guard().reconcile()).filter((r) => r.outcome === 'conflict').length;
    // (a new transaction after the window can still meet a refused one that surfaces later: S8 shows that to a person as a conflict)
    assert.equal(w.chain.length - twice, Number(w.state.total), `run ${run}: ledger ${w.chain.length}, device ${w.state.total}, double ${twice}: ${log.join(', ')}; ${JSON.stringify(open.map((x) => [x.key.length, x.refused, x.landed, x.passedBy]))}`);
    assert.equal(new Set(w.chain).size, w.chain.length); assert.ok(done + told <= w.chain.length, `run ${run}: told "done" ${done + told} times, landed ${w.chain.length}: ${log.join(', ')}`);
  }
  assert.ok(taken > RUNS / 20 && landedTold > 0, `the runs reach it: ${taken}, ${landedTold}`);
  ok(`${RUNS} random orders of refusals, relays, late landings, reloads and presses: ledger and device agree, nobody is told "done" for nothing (${taken} presses taken up)`);
}
console.log(`\n${n} groups pass`);
