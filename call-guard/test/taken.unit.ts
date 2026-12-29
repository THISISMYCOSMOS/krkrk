// I174: the wallet took request X (its caller was told "checking"), refused to send the same bytes once more, and another request Y went past
// it. X is pressed again. Was: a new transaction for X beside the first one, which the wallet has had since, and both could land. Now X's
// own bytes go once more when the private state is still the one X was built on; else the press is held and says until when.
// Every scene asks the ledger how often X was done.
//   node test/taken.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, CallNotStoredError, PendingCallError, wasNotSent, wasRefused, REFUSED_SETTLE_MS } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { sideKey, wasTaken, type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { checkTaken, checkTransition, InvariantError } from '../src/core/invariants.ts';
import { adviceForError } from '../start/advice.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const K = keyOf('c', 'p'), W = REFUSED_SETTLE_MS, FAST = 1_000, TTL = 600_000, MARGIN = 120_000;
const no = () => Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' });
/** One device and a ledger that applies a transaction id once, and none after its TTL. wallet: ok (in a block at once), takes (it has the bytes; they land by land()), locked, relays (it says no and has them), gone (an error, nothing left), node (the node says no), silent. */
function world() {
  const w = {
    builds: 0, state: { total: 0n } as any, step: 1n, sent: [] as string[], pool: new Map<string, number>(), chain: [] as string[], req: new Map<string, string>(), skew: 0, slept: 0, proof: true, result: (n: number): unknown => ({ receipt: BigInt(n) }), onSubmit: null as null | (() => void),
    wallet: 'ok' as 'ok' | 'takes' | 'locked' | 'relays' | 'gone' | 'node' | 'silent', j: new MemoryJournalStore() as JournalStore,
    time: () => Date.now() + w.skew,
    land(id?: string) { for (const [x, ttl] of [...w.pool]) if (id === undefined || x === id) { w.pool.delete(x); if (ttl > w.time() && !w.chain.includes(x)) w.chain.push(x); } },
    guard({ reload = false, ...extra }: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: async (f: any) => {
          w.sent.push(f.id); w.onSubmit?.(); if (['ok', 'takes', 'relays', 'silent'].includes(w.wallet)) w.pool.set(f.id, f.ttl);
          if (w.wallet === 'ok') w.land(f.id); if (w.wallet === 'locked' || w.wallet === 'relays') throw no(); if (w.wallet === 'gone') throw new Error('Remote API shut down');
          if (w.wallet === 'node') throw new Error('1010: Invalid Transaction: Custom error: 170'); if (w.wallet === 'silent') return new Promise(() => {}); return f.id;
        } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 40, pollMs: 2, ttlMarginMs: MARGIN, holdUntold: true,
        clock: { mono: () => performance.now() + w.skew - (reload ? 1e13 : 0), wall: () => w.time(), sleep: async (ms: number) => { w.skew += ms * FAST; w.slept += ms * FAST; await sleep(0); } },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.includes(i)); return { time: new Date(w.time()), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 7 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async (_p: any, o: any) => { const n = 1 + w.builds++, id = `ab${n.toString(16).padStart(4, '0')}`; w.req.set(id, `${o.circuitId}(${o.args?.join()})`); return { public: {}, private: { result: w.result(n), nextPrivateState: { total: w.state.total + w.step }, unprovenTx: { id, ttl: w.time() + TTL } } }; },
          submitTxAsync: async (p: any, x: any) => { if (!w.proof) throw new Error('the proof server is gone'); return p.midnightProvider.submitTx(x.unprovenTx); }, inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
          txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
        } as any, ...extra,
      } as any);
      const press = (args: unknown = ['yes'], circuitId = 'vote') => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId, args } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entries: async () => (await w.j.list()).entries,
    /** How many transactions of this request the ledger applied; and how many were ever made. */
    done: (r = 'vote(yes)') => w.chain.filter((id) => w.req.get(id) === r).length, made: (r = 'vote(yes)') => [...w.req.values()].filter((x) => x === r).length,
  };
  return w;
}
type World = ReturnType<typeof world>; type G = ReturnType<World['guard']>;
/** X: the wallet has its bytes, and said no when they went once more by themselves. */
async function taken(w: World, g: G = w.guard(), first: World['wallet'] = 'takes'): Promise<G> {
  w.wallet = first; const { e } = await g.press(); assert.ok(e instanceof CallNotStoredError && !wasRefused(e), String(e)); w.wallet = 'locked'; await g.reconcile();
  const [x] = await w.entries(); assert.ok(x.noResend && !x.refused && x.resent, 'refused when it went again'); w.wallet = 'ok'; return g;
}
/** Y goes past it, or tries to. */
const PAST = {
  /** Its proof failed: it never had bytes of its own. */
  'ended before it was sent': async (w: World, g: G) => { w.proof = false; assert.ok(wasNotSent((await g.press(['no'])).e)); w.proof = true; },
  /** The node refused it (I110): it is aside itself. */
  'the node refused it': async (w: World, g: G) => { w.wallet = 'node'; assert.equal((await g.press(['no'])).e.reason, 'node-refused'); w.wallet = 'ok'; },
  /** The wallet refused it too: it is aside itself. */
  'was refused too': async (w: World, g: G) => { w.wallet = 'locked'; assert.ok(wasRefused((await g.press(['no'])).e)); w.wallet = 'ok'; },
} as const;
const aside = async (w: World) => (await w.entries()).filter((x) => x.slot && w.req.get(x.txIds![0]) === 'vote(yes)');
let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };

for (const [how, past] of Object.entries(PAST)) for (const later of ['at once', 'after a reload, long after']) {
  const w = world(); let g = await taken(w); await past(w, g); assert.equal((await aside(w)).length, 1, 'it stepped aside');
  if (later !== 'at once') { w.skew += 4 * W; g = w.guard({ reload: true }); } w.slept = 0;
  const { v, e } = await g.press(); assert.ok(v, `${how}, ${later}: ${e}`); assert.deepEqual([v.txId, v.result, v.private.nextPrivateState], ['ab0001', { receipt: 1n }, { total: 1n }], how);
  assert.deepEqual([w.made(), w.done(), w.slept, w.state.total], [1, 1, 0, 1n], `${how}: the same transaction, no wait`); assert.equal((await aside(w)).length, 0);
  const again = await g.press(); assert.ok(again.v, String(again.e)); assert.deepEqual([w.made(), w.done()], [2, 2], 'the press after that is a new request');
}
ok(`I174: another request had gone past it, the private state is the same: its own bytes go again (${Object.keys(PAST).length} ways x 2), one landing, and its result`);

for (const lands of [true, false]) {
  const w = world(); const g = await taken(w); const y = await g.press(['no']); assert.ok(y.v, String(y.e)); assert.equal(w.state.total, 1n);
  for (let i = 0; i < 3; i++) {
    w.skew += 2 * W; const sent = w.sent.length, { e } = await (i === 2 ? w.guard({ reload: true }) : g).press(); assert.ok(e instanceof PendingCallError && wasNotSent(e) && !wasRefused(e), String(e)); assert.equal(w.sent.length, sent, 'nothing is sent');
    assert.deepEqual([e.settled?.reason, e.settled?.sameRequest, e.settled?.outcome, e.entry.txIds], ['refused-until-ttl', true, 'pending', ['ab0001']]);
    const [x] = await aside(w), until = Date.parse(e.settled!.settlesAfter!); assert.ok(Math.abs(until - (Date.parse(x.ttl!) + MARGIN)) < 1_000); assert.match(e.message, /can still land until/);
    const a = adviceForError(e, { lang: 'ko' } as any), min = Math.ceil((until - Date.parse(e.settled!.chainTime!)) / 60_000); assert.deepEqual([a.status, a.sendAgain, a.advice.kind], ['waiting', false, 'show']); assert.ok(a.advice.text.includes(`길어도 ${min}분쯤`) && !/[{}]/.test(a.advice.text), a.advice.text);
  }
  assert.equal(w.made(), 1); const z = await g.press(['z']); assert.ok(z.v, `a clearly different request still goes: ${z.e}`);
  if (lands) { w.land('ab0001'); const { e } = await g.press(); assert.equal(e?.settled?.outcome, 'conflict', String(e)); assert.deepEqual([w.made(), w.done()], [1, 1]); continue; } // (its private state is not the stored one's: a person decides, as for any call passed over)
  w.skew += TTL + MARGIN + 1_000; w.land(); const { v, e } = await g.press(); assert.ok(v, String(e)); assert.deepEqual([w.made(), w.done(), v.txId === 'ab0001'], [2, 1, false], 'its time is over: a new one');
}
ok('I174: the private state changed since: held, nothing sent, and it says until when; once that is over a new transaction goes');

/** A value no journal can hold (I26). */
class Odd { a = 1; }
{ // arguments that cannot be compared (journaled without them, or pressed without): it may be this request, so it is held and never sent on
  const w = world(); const g = await taken(w); await PAST['ended before it was sent'](w, g); const sent = w.sent.length;
  const { e } = await g.press([new Odd()]); assert.ok(e instanceof PendingCallError && e.settled?.reason === 'refused-until-ttl' && !('sameRequest' in e.settled), String(e)); assert.equal(w.sent.length, sent); assert.match(adviceForError(e, { lang: 'ko' } as any).advice.text, /같은 요청인지 알 수 없어서/);
  assert.ok((await g.press([new Odd()], 'reveal')).v, 'another circuit is another request'); ok('not known whether it is the same request: held, not sent on');
}
{ // what a send again needs is not there: held, not made anew
  const scenes: Record<string, { extra?: Record<string, unknown>; before?: (w: World) => Promise<void> }> = {
    'without holdUntold': { extra: { holdUntold: false } }, 'no bytes in the journal': { before: async (w) => { const [x] = await aside(w); await w.j.put({ ...x, tx: undefined }); } }, 'the app changed the private state': { before: async (w) => { w.state = { total: 5n }; } },
  };
  for (const [name, s] of Object.entries(scenes)) { const w = world(); const g = await taken(w, w.guard(s.extra)); await PAST['ended before it was sent'](w, g); await s.before?.(w); const { e } = await g.press(); assert.ok(e instanceof PendingCallError && e.settled?.reason === 'refused-until-ttl', `${name}: ${e}`); assert.deepEqual([w.made(), (await aside(w)).length], [1, 1], name); }
  // the journal could not carry its return value: it goes, and once it landed the press says so instead of giving a result (I55)
  const w = world(); w.result = () => new Odd(); const g = await taken(w); await PAST['ended before it was sent'](w, g); const { e } = await g.press(); assert.ok(e instanceof PendingCallError && e.settled?.outcome === 'stored' && e.settled.sameRequest === true, String(e)); assert.deepEqual([w.made(), w.done(), w.state.total], [1, 1, 1n]);
  ok(`${Object.keys(scenes).length} ways it cannot go again: held; without its return value it goes, and the press says it is done`);
}
{ // what the wallet refused each time goes on with its own bytes (I402); so does what the node refused as a copy (I405)
  const w = world(); const g = w.guard(); w.wallet = 'locked'; assert.ok(wasRefused((await g.press()).e)); assert.ok(wasRefused((await g.press()).e), 'and once more (I170)'); w.wallet = 'ok'; await PAST['ended before it was sent'](w, g); w.skew += W; const { v } = await g.press(); assert.deepEqual([w.made(), w.done(), v?.txId === 'ab0001', new Set(w.sent).has('ab0001')], [1, 1, true, true], 'refused twice, told twice: its own bytes, from aside too (I402)');
  const x = world(); const h = await taken(x, x.guard(), 'gone'); x.onSubmit = () => { x.wallet = x.sent.length === 3 ? 'node' : 'ok'; }; const r = await h.press(); assert.ok(r.e instanceof PendingCallError, String(r.v)); assert.deepEqual([x.sent, x.made(), x.done()], [['ab0001', 'ab0001', 'ab0001'], 1, 0], 'sent on, and the node will not take this copy');
  x.skew += TTL + MARGIN + 1_000; const z = await h.press(); assert.ok(z.v, String(z.e)); assert.deepEqual([x.made(), x.done()], [2, 1], 'its time is over: a new one');
  ok('refused at every hand-over: the same transaction (I402); a copy by the node: held until its time is over (I405)');
}
{ // the one that had gone past it was refused, and the wallet had it all the same: both land. Their next states are equal, so only the marks tell: never "already saved" in silence (S8)
  for (const order of [['ab0001', 'ab0002'], ['ab0002', 'ab0001']]) { const w = world(); const g = await taken(w); w.wallet = 'relays'; assert.ok(wasRefused((await g.press(['no'])).e)); w.wallet = 'takes'; const p = await g.press(); assert.ok(p.e?.settled?.sameRequest, String(p.e));
    w.land(order[0]); let rs = await g.reconcile(); w.land(order[1]); rs = [...rs, ...await g.reconcile()]; assert.equal(w.chain.length, 2); assert.ok(rs.some((r) => r.outcome === 'conflict'), JSON.stringify(rs.map((r) => [r.outcome, r.reason]))); }
  ok('it goes back past a refused one, and both land: a person hears of it, whichever is first');
}
{ // the bytes went again for this press, and then the wallet is on another account: not "not sent"
  for (const how of ['taken', 'refused at once'] as const) {
    const w = world(); let acct = 'A'; const extra = { scope: 'A', scopeNow: () => acct }; const g = w.guard(extra); if (how === 'taken') { await taken(w, g); await PAST['ended before it was sent'](w, g); } else { w.wallet = 'locked'; assert.ok(wasRefused((await g.press()).e)); }
    w.wallet = 'takes'; const sent = w.sent.length; w.onSubmit = () => { acct = 'B'; }; const { e } = await g.press(); assert.equal(w.sent.length, sent + 1); assert.ok(e instanceof PendingCallError && e.entry.txIds?.[0] === 'ab0001' && /handed over again/.test(e.message), `${how}: ${e}`);
    acct = 'A'; w.onSubmit = null; w.land(); w.wallet = 'ok'; const r = await g.press(); assert.equal(r.e?.settled?.outcome, 'stored', String(r.e)); assert.deepEqual([w.made(), w.done()], [1, 1], how);
  }
  ok('cut short after its bytes went again (another account): the press names the request that is under way, never "not sent"');
}
{ // the wallet has no more to say to it: refused once more is no "refused" of a new request, it stays the one that was taken
  const w = world(); const g = await taken(w); await PAST['ended before it was sent'](w, g); w.wallet = 'locked';
  for (let i = 0; i < 3; i++) { const { e } = await g.press(); assert.ok(e instanceof PendingCallError && e.settled?.reason === 'hand-over-refused' && !wasRefused(e), String(e)); } const [x] = await w.entries(); assert.deepEqual([x.key, x.refused, wasTaken(x), w.made()], [K, undefined, true, 1]);
  w.land(); w.wallet = 'ok'; const { e } = await g.press(); assert.equal(e?.settled?.outcome, 'stored', String(e)); assert.deepEqual([w.made(), w.done()], [1, 1]); ok('refused again on the way back: it stays the request the wallet had, and nothing new is made');
}
for (const at of ['create', 'remove', 'put'] as const) for (const when of ['before', 'after'] as const) { // the page dies at each write of the way back (nothing it does to the journal from then on is done)
  const w = world(); const g = await taken(w); await PAST['ended before it was sent'](w, g); const real = w.j; let dead = false; const gone = () => Promise.reject(new Error('the page is dead'));
  w.j = new Proxy(real, { get: (o: any, k) => (typeof o[k] !== 'function' ? o[k] : async (...a: any[]) => { if (dead || (k === at && when === 'before')) { dead = true; return gone(); } const r = await o[k](...a); if (k === at) { dead = true; return gone(); } return r; }) });
  const r = await w.guard().press(); assert.ok(dead && r.e, `${at} ${when}`); w.j = real; const copies = (await w.entries()).length; assert.equal(copies, (at === 'create' && when === 'after') || (at === 'remove' && when === 'before') ? 2 : 1, `${at} ${when}`);
  w.skew += 1_000; const h = w.guard({ reload: true }); let { v, e } = await h.press(); for (let i = 0; i < 3 && !v && e.settled?.outcome === 'pending'; i++) { await sleep(40); /* (the page before it wrote down that it sends them again: that one's wait, waitMs, goes by first) */ ({ v, e } = await h.press()); }
  assert.ok(v || e.settled?.outcome === 'stored', `${at} ${when}: ${e}`); assert.deepEqual([w.made(), w.done(), (await w.entries()).length], [1, 1, 0], `${at} ${when}`);
}
ok('the page dies at any write of the way back: the next press goes on with the same transaction, once');

{ // two copies of one call (a page died while it moved aside): the one in the slot went on since, and only it says that the wallet took it
  const w = world(); const g = w.guard(); w.wallet = 'locked'; assert.ok(wasRefused((await g.press()).e)); const [old] = await w.entries(); await w.j.create({ ...old, key: sideKey(K, old.id), slot: K });
  w.wallet = 'takes'; const p = await g.press(); assert.ok(p.e instanceof PendingCallError && p.e.settled?.reason === 'resent', String(p.e)); w.wallet = 'locked'; await g.reconcile(); w.wallet = 'ok'; assert.ok((await g.press(['no'])).v);
  w.skew += 2 * W; const { e } = await g.press(); assert.ok(e instanceof PendingCallError && e.settled?.reason === 'refused-until-ttl', String(e)); w.land(); assert.deepEqual([w.made(), w.done()], [1, 1]); ok('two copies of one call: the older one aside does not speak for it');
}
{ // another device: a backup says of a refused call that the wallet had taken it (taken); there it is held, its bytes did not come along
  const w = world(); const g = await taken(w); assert.ok((await g.press(['no'])).v); const [x] = await aside(w), d = world(); d.state = { total: 1n };
  const spec = { phase: 'submitted', id: x.id, contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', txIds: x.txIds!, ttl: x.ttl!, nextPrivateState: x.nextPrivateState, prevHash: x.prevHash!, req: x.req, refused: x.refused, aside: { passedBy: x.passedBy } } as any;
  const h = d.guard(); await h.open({ ...spec, taken: true }); d.skew += 2 * W; const { e } = await h.press(); assert.ok(e instanceof PendingCallError && e.settled?.reason === 'refused-until-ttl', String(e)); assert.equal(d.builds, 0); assert.ok((await h.press(['no'])).v);
  await assert.rejects(d.guard().open({ ...spec, refused: undefined, aside: undefined, taken: true }), /taken/); await assert.rejects(d.guard().open({ ...spec, refusedBy: 'node', taken: true }), /taken/); ok('carried to another device as taken: held there too');
}
{ // the runtime checks behind it (I174, I13, I35)
  const at = new Date().toISOString(), e = { key: K, id: 'x', contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', phase: 'submitted', owner: { pid: 1, host: 'h', run: 'r' }, txIds: ['ab'], ttl: at, tx: 'aa', noResend: at, resent: 1, createdAt: at, updatedAt: at } as unknown as JournalEntry, is = (id: RegExp) => (x: unknown) => x instanceof InvariantError && id.test(String(x));
  for (const same of [true, undefined]) assert.throws(() => checkTaken([{ ...e, refused: at, same }]), is(/I174/)); checkTaken([{ ...e, refused: at, same: false }, { ...e, resent: undefined, refusedBy: 'node', refused: at, same: true }, { ...e, noResend: undefined, refused: at, same: true }]);
  assert.throws(() => checkTaken([{ ...e, refusedBy: 'node', refused: at, same: true }]), is(/I174/), 'I405: the node refused a copy'); checkTransition(e, { ...e, refused: at }); checkTransition(e, { ...e, refused: at, noResend: undefined }); assert.throws(() => checkTransition(e, { ...e, refused: new Date(1).toISOString(), noResend: undefined }), is(/I35|I13/)); assert.throws(() => checkTransition({ ...e, refused: at }, { ...e, refused: at, noResend: undefined }), is(/I13/), 'that the wallet had taken it is not forgotten'); ok('checkTaken and checkTransition');
}
{ // any order of presses of two requests, wallets that take, refuse or lie, landings, reloads and time: a request the wallet took is never made anew while it can land
  const RUNS = Number(process.env.RUNS ?? 300); let seed = Number(process.env.SEED ?? 20261226); const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed / 2 ** 32; }; const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]; const seen = { held: 0, back: 0 };
  for (let run = 0; run < RUNS; run++) {
    const w = world(), fast = { waitMs: 6, pollMs: 1 }; let g = w.guard(fast); const log: string[] = [], had = new Map<string, number>(); // had: by transaction, until when it can land although the wallet did not refuse some hand-over of it
    for (let k = 0; k < 9; k++) {
      w.wallet = pick(['ok', 'takes', 'takes', 'locked', 'locked', 'gone', 'silent'] as const); w.proof = rnd() > 0.2; if (rnd() < 0.15) w.land(pick([...w.pool.keys()])); if (rnd() < 0.2) { g = w.guard({ ...fast, reload: true }); log.push('reload'); } if (rnd() < 0.2) w.skew += rnd() * 3 * W; if (rnd() < 0.05) w.skew += TTL + MARGIN;
      const r = pick(['yes', 'yes', 'no', 'look', 'look']), before = w.sent.length, made = w.builds; w.onSubmit = () => { const id = w.sent.at(-1)!; const [again, t] = [w.sent.indexOf(id) < w.sent.length - 1, w.time()];
        if (!again) for (const [x, ttl] of had) assert.ok(w.req.get(x) !== w.req.get(id) || ttl < t || w.chain.includes(x), `run ${run}: ${id} went although the wallet had ${x}: ${log.join(', ')}`);
        if (w.wallet !== 'locked') had.set(id, Date.now() + w.skew + TTL); };
      if (r === 'look') { if (rnd() < 0.7) w.wallet = 'locked'; await g.reconcile(); log.push(`look (${w.wallet})`); continue; }
      const { v, e } = await g.press([r]); log.push(`${r} (${w.wallet}): ${v ? `ok ${v.txId}` : `${e.name} ${e.settled?.reason ?? e.reason ?? ''}`}`); if (e?.settled?.reason === 'refused-until-ttl') { seen.held++; assert.ok(w.sent.slice(before).every((id) => w.req.get(id) !== `vote(${r})`), `run ${run}: held, and it went (${w.sent}): ${log.join(', ')}`); } if (w.builds === made && w.sent.length > before && !w.sent.slice(0, before).includes(w.sent.at(-1)!)) assert.fail('sent something it did not make');
      if (v && w.sent.indexOf(v.txId) < before && w.sent.lastIndexOf(v.txId) >= before) seen.back++;
    }
    w.onSubmit = null; w.land(); w.wallet = 'ok'; for (let i = 0; i < 3; i++) await w.guard(fast).reconcile();
  }
  assert.ok(seen.held > RUNS / 40 && seen.back > RUNS / 40, `the runs reach it: ${JSON.stringify(seen)}`); ok(`${RUNS} random orders: no request the wallet had taken was made anew while it could land (${seen.held} held, ${seen.back} sent on)`);
}
console.log(`\n${n} groups pass`);
