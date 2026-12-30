// I47 / I35 (independent review 2026-12-23): who may cause a call's bytes to go again once the wallet has refused them.
// Was: X refused late (callTx had answered 'checking'), or its send again refused by a locked wallet; the person then pressed
// something else, Y, and that press handed X's bytes over again: X landed although it had been refused. Now only a press of
// that very request does. A clearly different one passes X over as a refused call (S8: aside, settling window, passedBy,
// 'double-landing'); one that cannot be compared is held until X has settled.   node test/pressed.unit.ts
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore as createGuardCore0, CallNotStoredError, PendingCallError, RefusedCallLandedError, wasNotSent, wasRefused, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { sideKey, type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { checkResend, checkTransition } from '../src/core/invariants.ts';
const createGuardCore: typeof createGuardCore0 = (p, o) => createGuardCore0(p, { holdUntold: false, ...o }); // what this file tests is not I50 (told.unit.ts, invariants.prop.ts)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (is: () => boolean) => { for (let i = 0; i < 1000 && !is(); i++) await sleep(2); };
const K = keyOf('c', 'p'); const HOUR = 3_600_000;
const shutDown = () => new Error('Remote API shut down');
const locked = () => Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' });
type Sent = { id: string; f: any; ok: () => void; no: (err: unknown) => void };
/** One device; the wallet answers by `wallet`: ok (relayed, landed), gone (nothing left, error), locked (refused), relayed (refused, but the bytes went), silent. */
function world() {
  const w = {
    builds: 0, state: { total: 0n } as any, sent: [] as Sent[], chain: new Set<string>(), wallet: 'ok' as 'ok' | 'gone' | 'locked' | 'silent', skew: 0, slept: 0, onSleep: null as null | (() => void), events: [] as GuardEvent[], j: new MemoryJournalStore() as JournalStore,
    guard({ reload = false, ...extra }: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: (f: any) => new Promise((ok, no) => { const s = { id: f.id, f, ok: () => { w.chain.add(f.id); ok(f.id); }, no }; w.sent.push(s); if (w.wallet === 'ok') s.ok(); else if (w.wallet === 'gone') no(shutDown()); else if (w.wallet === 'locked') no(locked()); }) },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 40, pollMs: 2, refusedSettleMs: 0, onEvent: (e: GuardEvent) => { w.events.push(e); },
        // virtual time on top of the real one: a hold of the settling window passes at once
        // (reload: a page of its own, whose monotonic clock starts elsewhere: it has only the times in the entry)
        clock: { mono: () => performance.now() + w.skew - (reload ? 1e13 : 0), wall: () => Date.now() + w.skew, sleep: async (ms: number) => { w.skew += ms; w.slept += ms; w.onSleep?.(); await sleep(0); } },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.has(i)); return { time: new Date(Date.now() + w.skew), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async () => { const id = `ab${(2 + w.builds++).toString(16).padStart(4, '0')}`; return { private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id, ttl: Date.now() + w.skew + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
          txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
        } as any,
        ...extra,
      } as any);
      const press = (args: unknown = ['yes'], circuitId = 'vote') => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId, args } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entries: async () => (await w.j.list()).entries,
    ids: () => w.sent.map((s) => s.id),
    books: () => [w.chain.size, Number(w.state.total)],
  };
  return w;
}
type World = ReturnType<typeof world>;
const pass = async (w: World, ms: number) => { w.skew += ms; };
const HOWS = {
  /** The wallet did not answer; callTx said 'checking' ('no-wallet-answer'); then it refused: locked, or the person said no. */
  'the call itself, late': async (w: World, args: unknown[], g = w.guard()) => { w.wallet = 'silent'; const { e } = await g.press(args); assert.ok(e instanceof CallNotStoredError && !wasRefused(e), String(e)); w.sent.at(-1)!.no(locked()); await sleep(5); w.wallet = 'ok'; },
  /** The bytes never left; reconcile() sent them again by itself, and a locked wallet refused that. */
  'its send again by itself': async (w: World, args: unknown[], g = w.guard()) => { w.wallet = 'gone'; assert.ok((await g.press(args)).e instanceof CallNotStoredError); w.wallet = 'locked'; await g.reconcile(); await sleep(5); w.wallet = 'ok'; },
} as const;
let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };

for (const [how, refuse] of Object.entries(HOWS)) for (const [args, circuit] of [[['no'], 'vote'], [['yes'], 'reveal']] as const) for (const where of ['the same tab', 'after a reload'] as const) {
  // ---- Y is clearly another request: X's bytes never go again, Y goes in the same press, and says what became of X
  const w = world(); const g = w.guard(); await refuse(w, ['yes'], g); const x = (await w.j.get(K))!; const sends = w.sent.length; assert.equal(typeof x.noResend, 'string');
  const r = await (where === 'the same tab' ? g : w.guard()).press(args as unknown as unknown[], circuit); assert.ok(r.v, String(r.e));
  assert.deepEqual([w.ids().slice(sends), w.books()], [[r.v.txId], [1, 1]], `${how}: only Y's bytes went`);
  assert.deepEqual([r.v.earlier.outcome, r.v.earlier.reason, r.v.earlier.sameRequest, r.v.earlier.key, r.v.earlier.entry.id, r.v.earlier.journal], ['pending', 'refused-until-ttl', false, sideKey(K, x.id), x.id, 'kept']);
  const [side] = await w.entries(); assert.deepEqual([side.id, side.key, side.slot, side.refused, side.noResend, side.passedBy], [x.id, sideKey(K, x.id), K, x.noResend, x.noResend, r.v.entry?.id ?? side.passedBy]); assert.ok(side.passedBy);
  // nothing sends X again now: not reconcile(), not another press. X's own request pressed again is held (I174): the wallet had taken X
  // before it refused it, Y changed the state X was built on, and X can still land: no second transaction for it until X's time is over
  for (const y of [g, w.guard()]) assert.deepEqual((await y.reconcile()).map((z) => [z.outcome, z.reason]), [['pending', 'refused-until-ttl']]);
  for (let i = 0; i < 2; i++) { const again = await w.guard().press(['yes']); assert.ok(again.e instanceof PendingCallError && wasNotSent(again.e) && again.e.settled?.entry?.id === x.id && again.e.settled.sameRequest === true, String(again.e ?? 'sent')); assert.equal(again.e.settled.settlesAfter, new Date(Date.parse(x.ttl!) + 120_000).toISOString()); }
  assert.deepEqual([w.sent.length, w.books()], [sends + 1, [1, 1]]); assert.ok((await w.guard().press(['no'])).v, 'nobody else is held up'); assert.deepEqual(w.books(), [2, 2]);
  await pass(w, HOUR); assert.deepEqual((await w.guard().reconcile()).map((z) => [z.outcome, z.reason, z.journal]), [['dropped', 'expired', 'removed']]); assert.ok((await w.guard().press(['yes'])).v, 'its time over: a new one goes'); assert.deepEqual([await w.entries(), w.books(), w.ids().includes(x.txIds![0], sends)], [[], [3, 3], false]);
  ok(`${how}, then ${circuit === 'vote' ? 'the same circuit with other arguments' : 'another circuit'}, ${where}: X is not sent, Y goes and names it, X expires aside`);
}
{ // ---- X did go out before the wallet said no (relayed), and lands: seen, never in silence
  // ① before Y's bytes go: Y stops, not sent; the next press goes
  const w = world(); const g = w.guard({ refusedSettleMs: 30_000, pollMs: 500 }); await HOWS['the call itself, late'](w, ['yes'], g); const x = (await w.j.get(K))!;
  w.onSleep = () => { if (w.slept > 9_000) w.chain.add(x.txIds![0]); };
  const r = await g.press(['no']); assert.ok(r.e instanceof RefusedCallLandedError && wasNotSent(r.e), String(r.e)); assert.deepEqual([r.e.settled!.reason, r.e.settled!.sameRequest, r.e.settled!.outcome], ['refused-landed', false, 'stored']);
  assert.equal(r.e.earlier.outcome, 'stored', 'how it stands now, not how it stood when it was passed over'); assert.ok(w.slept >= 9_000 && w.slept < 30_000); assert.deepEqual([w.sent.length, w.books(), await w.entries()], [1, [1, 1], []]);
  assert.ok((await g.press(['no'])).v); assert.deepEqual(w.books(), [2, 2]);
  // ② after Y: both landed on the same starting state, one candidate is stored, the other is a person's
  const v = world(); const h = v.guard(); await HOWS['the call itself, late'](v, ['yes'], h); const a = (await v.j.get(K))!; assert.ok((await h.press(['no'])).v); v.chain.add(a.txIds![0]);
  const [d] = await v.guard().reconcile(); assert.deepEqual([d.outcome, d.reason, d.entry!.id, d.journal], ['conflict', 'double-landing', a.id, 'kept']); assert.deepEqual(v.books(), [2, 1]);
  ok('X had been relayed before the refusal: landing inside the settling window stops Y (not sent, sameRequest false), landing after Y is a double-landing for a person');
}
{ // ---- the settling window is counted from the LAST refusal, in this tab and after a reload
  for (const tab of ['the same tab', 'after a reload'] as const) {
    const w = world(); const opt = { refusedSettleMs: 30_000, pollMs: 500, waitMs: 40 }; const g = w.guard(opt); await HOWS['the call itself, late'](w, ['yes'], g); await pass(w, 100_000); // refused long ago
    w.wallet = 'locked'; const s = await g.press(['yes']); assert.equal(s.e?.settled?.reason, 'hand-over-refused'); assert.equal(w.sent.length, 2); await sleep(5); w.wallet = 'ok'; // pressed again: refused just now
    w.slept = 0; const r = await (tab === 'the same tab' ? g : w.guard({ ...opt, reload: true })).press(['no']); assert.ok(r.v, String(r.e)); assert.ok(w.slept > 25_000 && w.slept <= 31_000, `${tab}: held ${w.slept} ms`);
    const v = world(); const h = v.guard(opt); await HOWS['the call itself, late'](v, ['yes'], h); await pass(v, 40_000); v.slept = 0; assert.ok((await (tab === 'the same tab' ? h : v.guard({ ...opt, reload: true })).press(['no'])).v); // (I505: the refusal is kept in the chain's time, as late as it can have been: a new page may wait a little of it again, never the window anew)
    assert.ok(tab === 'the same tab' ? v.slept === 0 : v.slept < 5_000, `${tab}: its window was over before the press, held ${v.slept} ms`);
  }
  ok('the settling window runs from the last refusal (another refusal starts it again); one refused longer ago holds nothing up');
}
for (const how of ['an entry without req', 'open() without args', 'a value that cannot be compared'] as const) { // ---- not known whether it is the same request
  const w = world(); const g = w.guard(); class H { p = 1; }
  await HOWS['the call itself, late'](w, [how === 'a value that cannot be compared' ? new H() : 'yes'], g); let x = (await w.j.get(K))!;
  if (how.startsWith('an entry')) { const { req, ...old } = x; await w.j.remove(K, x.id); await w.j.create(old as JournalEntry); x = (await w.j.get(K))!; }
  const spec = (t: string) => ({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', txIds: [t], ttl: Date.now() + w.skew + 600_000, nextPrivateState: { total: 9n }, prevPrivateState: w.state });
  const press = (t: string) => (how === 'open() without args' ? g.open(spec(t) as any).then((v) => ({ v: v as any, e: undefined as any }), (e) => ({ v: undefined as any, e })) : g.press(['no']));
  for (const t of ['ee01', 'ee02']) { const r = await press(t); assert.ok(r.e instanceof PendingCallError && wasNotSent(r.e) && !(r.e instanceof RefusedCallLandedError), String(r.e ?? 'sent')); assert.deepEqual([r.e.settled!.outcome, 'sameRequest' in r.e.settled!], ['pending', false]); }
  assert.deepEqual([w.sent.length, (await w.j.get(K))!.id, (await w.j.get(K))!.refused], [1, x.id, undefined], 'neither the bytes that were refused nor a second transaction for what may be the same wish');
  if (how.startsWith('an entry')) assert.ok((await w.guard().press(['yes'], 'reveal')).v, 'another circuit is clearly another request'); else { await pass(w, HOUR); assert.ok((await press('ee03')).v); }
  assert.ok(!w.ids().slice(1).includes(x.txIds![0]));
  ok(`${how}: held until the refused call has settled, nothing sent${how.startsWith('an entry') ? '; another circuit goes past it' : ''}`);
}
{ // ---- open(): the app sends the bytes itself; the same rule for the earlier call
  const w = world(); const g = w.guard(); await HOWS['its send again by itself'](w, ['yes'], g); const x = (await w.j.get(K))!; const sends = w.sent.length;
  const spec = (t: string, args: unknown[]) => ({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', args, txIds: [t], ttl: Date.now() + 600_000, nextPrivateState: { total: 9n }, prevPrivateState: { total: 0n } }) as any;
  const o = await g.open(spec('ee01', ['no'])); assert.equal(o.opened, true); assert.deepEqual([o.earlier?.entry?.id, o.earlier?.reason, w.sent.length], [x.id, 'refused-until-ttl', sends]); assert.deepEqual((await w.j.get(K))!.passedRefused, [x.id]);
  const v = world(); const h = v.guard(); await HOWS['the call itself, late'](v, ['yes'], h); const a = (await v.j.get(K))!; v.wallet = 'locked'; const q = await h.open(spec('ee02', ['yes'])).catch((e) => e); assert.ok(q instanceof PendingCallError); assert.deepEqual(v.ids(), [a.txIds![0], a.txIds![0]], 'the same request: its own bytes are offered again');
  ok('open() with other arguments passes it over too; with the same ones it hands the same bytes over again');
}
{ // ---- by itself: never again after a refusal, whoever looks (reconcile(), watch(), another tab, a reload)
  for (const [how, refuse] of Object.entries(HOWS)) {
    const w = world(); const g = w.guard(); await refuse(w, ['yes'], g); const sends = w.sent.length; const seen: string[] = [];
    const h = g.watch({ minMs: 1, offlineMs: 5, maxMs: 5, onChange: (rs) => { seen.push(rs.map((r) => r.reason ?? r.outcome).join()); } });
    for (let i = 0; i < 4; i++) { await w.guard().reconcile(); await sleep(45); } await h.stop();
    assert.equal(w.sent.length, sends, `${how}: a wallet prompt nobody pressed for`); assert.ok(seen.includes('hand-over-refused'), `${how}: ${seen}`);
    const r = await w.guard().press(['yes']); assert.equal(w.ids()[sends], w.ids()[0], 'a press of the same request goes on with the same bytes'); assert.ok(r.v && r.v.earlier.outcome === 'stored' && w.books()[0] === 2, String(r.e));
  }
  // a refusal that could not be written (the lock was lost, the disk): this page still knows
  const w = world(); const g = w.guard(); w.wallet = 'silent'; await g.press(['yes']); const put = w.j.put.bind(w.j); w.j.put = async () => { throw new Error('disk'); }; w.sent[0].no(locked()); await sleep(10); w.j.put = put; w.wallet = 'ok';
  assert.equal((await w.j.get(K))!.noResend, undefined); await g.reconcile(); assert.equal(w.sent.length, 1); const r = await g.press(['no']); assert.ok(r.v, String(r.e)); assert.deepEqual([w.ids()[1], r.v.earlier.reason], [r.v.txId, 'refused-until-ttl']);
  // ... and one callTx itself was told of, whose write failed (CallNotStoredError, not "refused"): the same, and it is journaled once the disk is back
  for (const back of [true, false]) {
    const v = world(); const h = v.guard(); v.wallet = 'locked'; const vp = v.j.put.bind(v.j); let broken = true; v.j.put = async (e) => { if (broken && e.refused) { if (back) broken = false; throw new Error('disk'); } if (broken && e.noResend) throw new Error('disk'); return vp(e); };
    const q = await h.press(['yes']); assert.ok(q.e instanceof CallNotStoredError && !wasRefused(q.e), String(q.e)); assert.equal(q.e.reason, 'hand-over-refused'); await sleep(10); v.wallet = 'ok'; v.j.put = vp;
    assert.equal(typeof (await v.j.get(K))!.noResend, back ? 'string' : 'undefined'); await h.reconcile(); if (back) await v.guard().reconcile(); assert.equal(v.sent.length, 1); const y = await h.press(['no']); assert.ok(y.v && v.sent[1].id === y.v.txId, String(y.e));
  }
  ok('no pass of the guard shows a prompt for it again (reconcile(), watch(), another tab), also when the refusal could not be written; a press of the same request goes on');
}
{ // ---- a watch hears the late refusal at once, and is told how it stands after every press that was told to wait
  const w = world(); const g = w.guard(); const seen: string[][] = []; const h = g.watch({ minMs: 1, offlineMs: 5, maxMs: HOUR, onChange: (rs) => { seen.push(rs.map((r) => r.reason ?? r.outcome)); } }); await sleep(10);
  w.wallet = 'silent'; assert.equal((await g.press(['yes'])).e.reason, 'no-wallet-answer'); await sleep(20); w.sent[0].no(locked()); for (let i = 0; i < 200 && !seen.some((x) => x[0] === 'hand-over-refused'); i++) await sleep(2);
  assert.deepEqual(seen.at(-1), ['hand-over-refused'], JSON.stringify(seen)); const told = seen.length;
  w.wallet = 'locked'; assert.equal((await g.press(['yes'])).e.settled.reason, 'hand-over-refused'); for (let i = 0; i < 200 && seen.length === told; i++) await sleep(2);
  assert.ok(seen.length > told && seen.at(-1)![0] === 'hand-over-refused', 'nothing differs, but that press was told to wait'); await h.stop();
  ok('watch(): onChange says the late refusal at once, and once more after every press that was told to wait');
}
{ // ---- another tab only sees the entry: its own watch says so too (the outcome is the same 'pending', the reason is not)
  // (the entry was sent again as often as it may be, so the other tab hands nothing over: it hears of the refusal from the journal alone)
  const w = world(); const g = w.guard(), other = w.guard({ reload: true }); w.wallet = 'silent'; assert.ok((await g.press()).e instanceof CallNotStoredError);
  for (let i = 0; i < 3; i++) { w.skew += 100; await g.reconcile(); } w.skew += 100; const sends = w.sent.length; assert.equal(sends, 4);
  const seen: string[] = []; const h = other.watch({ minMs: 1, offlineMs: 5, maxMs: 5, onChange: (rs) => { seen.push(rs.map((r) => r.reason ?? r.outcome).join()); } }); await until(() => seen.length > 0); await sleep(20);
  assert.deepEqual(seen, ['not-on-chain']); w.sent.at(-1)!.no(locked()); await until(() => seen.length > 1); await sleep(30); await h.stop();
  assert.deepEqual([seen.slice(1), w.sent.length], [['hand-over-refused'], sends], 'the other tab is told once that it now waits for the person');
  // written before R7 (no req): no press can go on with it, so nobody is told to press again
  const { req: _, ...old } = (await w.j.get(K))!; await w.j.put(old as JournalEntry); assert.deepEqual((await w.guard().reconcile()).map((r) => [r.outcome, r.reason]), [['pending', 'not-on-chain']]);
  ok("watch() in another tab says 'press the same request again' when the wallet refused there, once; of an entry that does not say which request it was, never");
}
{ // ---- the write that passes X over: it fails, or the page dies right after it, or the lock is lost
  const w = world(); const g = w.guard(); await HOWS['the call itself, late'](w, ['yes'], g); const sends = w.sent.length; const put = w.j.put.bind(w.j);
  w.j.put = async (e) => { if (e.refused) throw new Error('disk'); return put(e); }; const r = await g.press(['no']); assert.ok(r.e && wasNotSent(r.e), String(r.e)); assert.deepEqual([w.sent.length, (await w.entries()).map((e) => [e.key, e.refused])], [sends, [[K, undefined]]]); w.j.put = put;
  const create = w.j.create.bind(w.j); w.j.create = async (e) => { if (e.slot) throw new Error('died'); return create(e); }; assert.ok((await g.press(['no'])).e); w.j.create = create;
  assert.equal(typeof (await w.j.get(K))!.refused, 'string'); assert.deepEqual((await w.guard().reconcile()).map((z) => z.reason), ['refused-until-ttl']); assert.equal(w.sent.length, sends, 'marked, still in the slot: nothing sends it');
  const q = await w.guard().press(['no']); assert.ok(q.v); assert.equal(w.sent.length, sends + 1);
  ok('the write fails: nothing sent, nothing changed; the page dies right after it: a refused call in its slot, and the next press goes');
}
{ // ---- never refused: as before, a press of anything completes the earlier call first (its person never said no)
  const w = world(); const g = w.guard(); w.wallet = 'gone'; await g.press(['yes']); w.wallet = 'ok'; const r = await g.press(['no']); assert.ok(r.v, String(r.e)); assert.deepEqual([w.ids()[1], r.v.earlier.outcome, w.books()], [w.ids()[0], 'stored', [2, 2]]);
  // ... and when it is that very hand-over the wallet refuses, the other request goes on in the same press
  const v = world(); const h = v.guard(); v.wallet = 'gone'; await h.press(['yes']); v.wallet = 'silent'; const q = h.press(['no']); for (let i = 0; v.sent.length < 2; i++) { assert.ok(i < 400); await sleep(1); } v.wallet = 'ok'; v.sent[1].no(locked());
  const s = await q; assert.ok(s.v, String(s.e)); assert.deepEqual([v.ids(), s.v.earlier.reason, v.books()], [[v.ids()[0], v.ids()[0], s.v.txId], 'refused-until-ttl', [1, 1]]);
  ok('a call nobody refused still goes first; refused on that very hand-over, it is passed over in the same press');
}
// ---- I152: X was under way on another device and came here with a backup, its bytes with it
const carry = async (left = 'gone' as 'gone' | 'ok') => {
  const w = world(); w.wallet = left; const r = await w.guard({ holdUntold: true }).press(['yes']); if (left === 'gone') assert.ok(r.e instanceof CallNotStoredError);
  const x = (await w.j.get(K))!; assert.ok(x.tx && x.req && !x.carriedTx); w.j = new MemoryJournalStore(); w.sent.length = 0; w.wallet = 'ok'; // the new device: nothing but the file
  const spec = { contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', phase: 'submitted' as const, id: x.id, txIds: x.txIds!, ttl: x.ttl!, nextPrivateState: x.nextPrivateState, prevHash: x.prevHash!, era: x.era!, req: x.req!, createdAt: x.createdAt, tx: x.tx };
  return { w, x, spec };
};
{ const { w, x, spec } = await carry(); const g = w.guard({ holdUntold: true }); await g.open(spec);
  // nothing here sends it by itself, however often it is looked at
  for (const y of [g, w.guard({ reload: true, holdUntold: true })]) assert.deepEqual((await y.reconcile()).map((z) => [z.outcome, z.reason, z.journal, (z.retryAfterMs ?? 0) <= 30_000]), [['pending', 'carried-unsent', 'kept', true]]);
  const stop = g.watch({ minMs: 1, offlineMs: 5, maxMs: 5 }); await sleep(60); await stop.stop(); assert.deepEqual(w.ids(), []);
  // another request does not either, and is not sent past it
  for (const [args, circuit] of [[['no'], 'vote'], [['yes'], 'reveal']] as const) { const { e } = await w.guard({ holdUntold: true }).press(args as unknown as unknown[], circuit); assert.ok(e instanceof PendingCallError, String(e)); assert.deepEqual([e.settled?.outcome, e.settled?.reason], ['pending', 'carried-unsent']); }
  assert.deepEqual([w.ids(), (await w.j.get(K))!.id, (await w.j.get(K))!.carriedTx, (await w.j.get(K))!.tx], [[], x.id, x.tx, undefined]);
  // the same request sends exactly those bytes, once
  const builds = w.builds; { const { e } = await w.guard({ reload: true, holdUntold: true }).press(['yes']); assert.ok(e instanceof PendingCallError && e.settled?.outcome === 'stored', String(e)); } assert.deepEqual([w.ids(), w.books(), w.sent[0].f], [x.txIds, [1, 1], JSON.parse(new TextDecoder().decode(Buffer.from(x.tx!, 'hex')))]); assert.equal(w.builds, builds, 'nothing new was made');
  ok('I152: a call that came with a backup: reconcile(), watch() and other requests send nothing; the same request sends the same bytes, one landing, state once'); }
{ // without holdUntold the press would send its own new transaction as well: the carried bytes wait for their TTL there (one landing, as before)
  const { w, spec } = await carry(); const g = w.guard({ holdUntold: false }); await g.open(spec); assert.deepEqual((await g.reconcile()).map((z) => [z.outcome, z.reason]), [['pending', 'not-on-chain']]);
  assert.ok((await g.press(['yes'])).e instanceof PendingCallError); assert.deepEqual(w.ids(), []); await pass(w, HOUR); assert.ok((await g.press(['yes'])).v); assert.deepEqual([w.sent.length, w.books()], [1, [1, 1]]);
  ok('I152: holdUntold off: nothing is sent on, and one press never lands twice'); }
{ // two presses at once: one hand-over
  const { w, x, spec } = await carry(); const g = w.guard({ holdUntold: true }); await g.open(spec); await Promise.all([g.press(['yes']), w.guard({ holdUntold: true }).press(['yes'])]); assert.deepEqual([w.ids(), w.books()], [x.txIds, [1, 1]]);
  ok('I152: pressed in two tabs at once: one hand-over'); }
{ // the watch of another tab says so once it went on: the outcome stays 'pending', what to do does not
  const { w, spec } = await carry(); await w.guard({ holdUntold: true }).open(spec); const seen: string[] = [];
  const h = w.guard({ reload: true, holdUntold: true }).watch({ minMs: 1, offlineMs: 5, maxMs: 5, onChange: (rs) => { seen.push(rs.map((r) => r.reason ?? r.outcome).join()); } }); await until(() => seen.length > 0); await sleep(20); assert.deepEqual(seen, ['carried-unsent']);
  w.wallet = 'silent'; await w.guard({ holdUntold: true }).press(['yes']); await until(() => seen.length > 1); await h.stop(); assert.ok(seen.length > 1 && seen.at(-1) !== 'carried-unsent', seen.join());
  ok('I152: another tab is told when the carried call has gone on'); }
{ // the runtime checks alone
  const { w, x, spec } = await carry(); await w.guard({ holdUntold: true }).open(spec); const e = (await w.j.get(K))!; const info = { txIds: x.txIds, ttl: Date.parse(x.ttl!) };
  assert.throws(() => checkResend(e, info, x.tx!, { press: false, refusedLast: false, max: 3 }), /I152/); checkResend(e, info, x.tx!, { press: true, refusedLast: false, max: 3 });
  for (const to of [{ carriedTx: undefined }, { carriedTx: undefined, tx: x.tx }, { carriedTx: 'ab', }, { tx: x.tx, resent: 1 }, { carriedTx: undefined, tx: 'ab', resent: 1 }]) assert.throws(() => checkTransition(e, { ...e, ...to } as JournalEntry), /I152/, JSON.stringify(Object.keys(to)));
  checkTransition(e, { ...e, carriedTx: undefined, tx: x.tx, resent: 1 }); ok('I152: the runtime checks alone stop a send without a press and a lost mark'); }
{ // bytes that cannot be used (a damaged file): nothing goes, and nobody is told to press again and again
  for (const tx of ['ff', Buffer.from(JSON.stringify({ id: 'ab9999', ttl: 1 })).toString('hex')]) {
    const { w, spec } = await carry(); const g = w.guard({ holdUntold: true }); await g.open({ ...spec, tx }); assert.ok((await g.press(['yes'])).e);
    assert.deepEqual((await g.reconcile()).map((z) => [z.outcome, z.reason]), [['pending', 'not-on-chain']]); assert.ok((await g.press(['yes'])).e instanceof PendingCallError);
    assert.deepEqual(w.ids(), []); await pass(w, HOUR); assert.ok((await g.press(['yes'])).v); assert.deepEqual(w.books(), [1, 1]);
  }
  ok('I152: carried bytes that cannot be read, or are another transaction: never sent, said once, and let go at TTL'); }
{ // it did land on the way: a press finds it on chain and hands nothing over
  const { w, x, spec } = await carry(); w.chain.add(x.txIds![0]); const g = w.guard({ holdUntold: true }); await g.open(spec); await g.press(['yes']);
  assert.ok(!w.ids().includes(x.txIds![0])); ok('I152: one that had landed is never handed over again'); }
{ // the wallet here refuses it: the mark is gone, the refusal's own rule (I47) takes over; the next press sends the same bytes
  const { w, x, spec } = await carry(); await w.guard({ holdUntold: true }).open(spec); w.wallet = 'locked'; await w.guard({ holdUntold: true }).press(['yes']); const e = (await w.j.get(K))!; assert.deepEqual([e.carriedTx, e.tx, e.resent, typeof e.noResend], [undefined, x.tx, 1, 'string']);
  await w.guard({ holdUntold: true }).reconcile(); assert.equal(w.sent.length, 1); w.wallet = 'ok'; await w.guard({ holdUntold: true }).press(['yes']); assert.deepEqual([w.ids(), w.books()], [[x.txIds![0], x.txIds![0]], [1, 1]]);
  ok('I152: refused by the wallet here -> the rule of a refused hand-over (I47): only the same request, the same bytes'); }
{ // its time is over: let go, nothing sent
  const { w, x, spec } = await carry(); await w.guard({ holdUntold: true }).open(spec); await pass(w, HOUR); assert.deepEqual((await w.guard({ holdUntold: true }).reconcile()).map((z) => z.outcome), ['dropped']); assert.deepEqual([w.ids(), await w.entries()], [[], []]); void x;
  ok('I152: expired -> dropped, never sent'); }
{ const { w, spec } = await carry(); const bad = [{ tx: 'XYZ' }, { tx: '' }, { tx: 'abc' }, { id: undefined }, { phase: 'submitting' }, { refused: new Date().toISOString() }];
  for (const b of bad) await assert.rejects(w.guard({ holdUntold: true }).open({ ...spec, ...b } as any), /nothing journaled/, JSON.stringify(b)); assert.deepEqual(await w.entries(), []);
  ok('I152: open({ tx }) takes only the bytes of a carried, unrefused call'); }

console.log(`\npressed: ${n}/${n} pass (I47, I35/S8)`);
process.exit(0);
