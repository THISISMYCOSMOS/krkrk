// ACCEPTANCE-RC3 #2: a call the wallet refused while its transaction was on the way to a block, and the next press at once.
// Was (980147d, devnet 5/5): the next call asked the chain (nothing yet), went, and both landed: chain +2, device +1.
// Now its bytes wait out the rest of a settling window since the refusal, asking the chain; proving counts as waiting.
// Virtual time: nothing here waits for real. A transaction is visible `seenAfter` ms after it was handed to the wallet.
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, NotSentError, PendingCallError, RefusedCallLandedError, WalletRefusedError, wasNotSent, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import type { JournalStore } from '../src/core/types.ts';

const WINDOW = 30_000, POLL = 1_000;
type Core = typeof createGuardCore;
/** Another tab or a restarted page: the module loaded again, so it never saw the refusal itself. */
const otherTab = async (): Promise<Core> => (await import(`../src/guard.ts?tab=${Math.random()}`)).createGuardCore;

function world() {
  const w = {
    mono: 5_000, wall: 1_800_000_000_000, chain: 1_800_000_000_000, // the three clocks; only `mono` never jumps
    state: { total: 0n } as any, seenAt: new Map<string, number>(), refuse: true, relay: true, seenAfter: 18_000, provingMs: 0, down: false, frozen: false, saves: true,
    builds: 0, sentAt: [] as number[], slept: 0, asked: 0, onSleep: undefined as undefined | (() => void | Promise<void>), events: [] as GuardEvent[],
    j: new MemoryJournalStore() as JournalStore,
    pass(ms: number) { w.mono += ms; w.wall += ms; w.chain += ms; },
    clock: { mono: () => w.mono, wall: () => w.wall, sleep: async (ms: number) => { assert.ok(ms > 0 && ms <= POLL, `slept ${ms}`); w.slept += ms; w.pass(ms); await new Promise((r) => setImmediate(r)); await w.onSleep?.(); } },
    guard(extra: Record<string, unknown> = {}, core: Core = createGuardCore) {
      const g = core({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { if (w.saves) w.state = x; } },
        midnightProvider: { submitTx: async (f: any) => { w.sentAt.push(w.mono); if (w.relay || !w.refuse) w.seenAt.set(f.id, w.mono + (w.refuse ? w.seenAfter : 0)); if (!w.refuse) return f.id; throw Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 5, pollMs: POLL, clock: w.clock, onEvent: (e: GuardEvent) => { w.events.push(e); },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { w.asked++; if (w.down) throw new TypeError('fetch failed'); const id = ids.find((i) => (w.seenAt.get(i) ?? Infinity) <= w.mono); return { time: new Date(w.chain), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } },
        sdk: {
          createUnprovenCallTx: async () => { const id = `ab${(2 + w.builds++).toString(16).padStart(2, '0')}`; return { private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id, ttl: w.wall + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => { w.pass(w.provingMs); return p.midnightProvider.submitTx(x.unprovenTx); },
          inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
        },
        ...extra,
      } as any);
      const press = () => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay' } as any).then((v) => ({ v, e: undefined as any }), (e) => ({ v: undefined, e }));
      return { ...g, press };
    },
    /** landed on chain in the end / what the device counts */
    books: () => [w.seenAt.size, Number(w.state.total)],
    /** The first press: refused. From here the wallet approves. */
    async refused(g = w.guard()) { const { e } = await g.press(); assert.equal(e?.constructor.name, 'WalletRefusedError', String(e)); w.refuse = false; w.provingMs = 0; return e as WalletRefusedError; },
  };
  return w;
}
const landedError = (e: any) => e?.constructor.name === 'RefusedCallLandedError' && wasNotSent(e);

{ // the devnet case: relayed, "refused", pressed again at once; visible after 14..20 s
  for (const seenAfter of [1, 1_000, 14_500, 18_000, 19_900, 29_999, 30_000]) for (const provingMs of [0, 2_000, 12_000]) for (const tab of ['same', 'other'] as const) {
    const w = world(); w.seenAfter = seenAfter; await w.refused(); w.provingMs = provingMs; const t0 = w.mono;
    const g = tab === 'same' ? w.guard() : w.guard({}, await otherTab()); const { e, v } = await g.press();
    assert.ok(landedError(e), `${seenAfter} ${provingMs} ${tab}: both went: ${String(e ?? v)}; chain / device ${w.books()}`);
    assert.deepEqual([w.sentAt.length, w.books(), (await w.j.list()).entries.length], [1, [1, 1], 0]);
    assert.ok(w.mono - t0 <= Math.max(seenAfter, provingMs) + POLL, 'stopped at the first look that shows it');
    w.provingMs = 0; const n = await w.guard().press(); assert.ok(n.v, String(n.e)); assert.deepEqual(w.books(), [2, 2], 'pressed again after being told: a new action');
  }
  console.log('ok #2 refused after relaying, pressed again at once: held until the first one shows (1 ms .. the whole window, 0 / 2 / 12 s of proving, same tab and another): RefusedCallLandedError, chain 1 = device 1');
}
{ // a real refusal costs at most the rest of the window
  const rows: string[] = [];
  for (const [pause, provingMs, want] of [[0, 0, 30_000], [0, 12_000, 18_000], [5_000, 12_000, 13_000], [0, 29_500, 500], [0, 30_000, 0], [0, 45_000, 0], [40_000, 0, 0]] as const) for (const tab of ['same', 'other'] as const) {
    const w = world(); w.relay = false; await w.refused(); const at = w.mono; w.pass(pause); w.provingMs = provingMs;
    const { v, e } = await (tab === 'same' ? w.guard() : w.guard({}, await otherTab())).press();
    assert.ok(v, String(e)); assert.equal(w.slept, want, `pause ${pause} proving ${provingMs} ${tab}`); assert.ok(w.sentAt[1] - at >= WINDOW); assert.deepEqual(w.books(), [1, 1]);
    if (tab === 'same') rows.push(`${pause / 1000}+${provingMs / 1000}s:${want / 1000}s`);
  }
  console.log(`ok #2 refused for real: the next call goes, held for the rest of the window only (pause+proving:held ${rows.join(', ')}), never before it ended`);
}
{ // the clock of the device jumps; the refusal was in another tab (in the same tab only the monotonic clock is read)
  const H = 3_600_000, M5 = 300_000; // the chain's clock: 5 min apart (further apart, the transaction's own TTL is over)
  for (const [name, jump, chainJump] of [['device clock an hour ahead', H, 0], ['an hour back', -H, 0], ['the chain 5 min ahead of it', 0, M5], ['5 min behind it', 0, -M5]] as const) for (const tab of ['same', 'other'] as const) {
    const w = world(); await w.refused(); w.wall += jump; w.chain += chainJump;
    const g = tab === 'same' ? w.guard() : w.guard({}, await otherTab()); const { e } = await g.press();
    assert.ok(landedError(e), `${name}, ${tab} tab: ${String(e)}; chain / device ${w.books()}`);
    const x = world(); x.relay = false; await x.refused(); x.wall += jump; x.chain += chainJump; const t0 = x.mono;
    const r = await (tab === 'same' ? x.guard() : x.guard({}, await otherTab())).press(); assert.ok(r.v, String(r.e)); assert.ok(x.mono - t0 <= WINDOW, `${name}: held ${x.mono - t0} ms`);
  }
  { const w = world(); w.relay = false; await w.refused(); w.pass(20_000); const r = await w.guard({}, await otherTab()).press(); assert.ok(r.v); assert.equal(w.slept, 10_000, 'both clocks say 20 s passed: the rest is 10 s'); }
  { const w = world(); w.relay = false; await w.refused(); const [s] = (await w.j.list()).entries; await w.j.put({ ...s, refused: 'garbage' } as any).catch(() => {}); const r = await w.guard({}, await otherTab()).press(); assert.ok(r.v ?? r.e); assert.ok(w.slept <= WINDOW); }
  console.log('ok #2 the device clock jumps an hour ahead / back, or is 5 min off the chain clock: never let go early, never held longer than one window');
}
{ // the indexer cannot be reached
  { const w = world(); await w.refused(); let n = 0; w.onSleep = () => { w.down = ++n < 25; }; const { e } = await w.guard().press(); assert.ok(landedError(e), String(e)); assert.deepEqual([w.sentAt.length, w.books()], [1, [1, 1]]); }
  { const w = world(); w.relay = false; await w.refused(); let n = 0; w.onSleep = () => { w.down = ++n < 25; }; assert.ok((await w.guard().press()).v); assert.equal(w.slept, WINDOW); }
  { // not back when the window ends: not sent, the slot is free, the refused entry stays; the next press asks again
    const w = world(); await w.refused(); w.onSleep = () => { w.down = true; }; const { e } = await w.guard().press();
    assert.ok(e instanceof NotSentError && wasNotSent(e), String(e)); assert.match(e.message, /cannot ask the chain about the earlier call.*fetch failed.*not submitted, try again/); assert.equal(w.slept, WINDOW);
    assert.deepEqual([w.sentAt.length, (await w.j.list()).entries.map((x) => [x.refused !== undefined, x.phase])], [1, [[true, 'submitting']]]);
    w.down = false; w.onSleep = undefined; assert.ok(landedError((await w.guard().press()).e)); assert.deepEqual(w.books(), [1, 1]);
  }
  console.log('ok #2 indexer down for part of the window: asked again, then decided; still down when it ends: NotSentError, nothing sent, the next press asks again');
}
{ // other tabs meanwhile: the held call keeps the lock, so a third press does not go past it
  const w = world(); await w.refused(); const others: any[] = []; w.onSleep = async () => { if (others.length < 3) others.push((await w.guard().press()).e); };
  const { e } = await w.guard().press(); assert.ok(landedError(e)); assert.equal(others.length, 3);
  for (const o of others) assert.ok(o instanceof PendingCallError && !(o instanceof RefusedCallLandedError), String(o)); assert.deepEqual([w.sentAt.length, w.books()], [1, [1, 1]]);
  // the cross-process lock is taken over during the hold (this tab was frozen): nothing is sent
  const x = world(); x.relay = false; let lost = false; (x.j as any).hold = async () => Object.assign(async () => {}, { lost: () => lost }); await x.refused();
  x.onSleep = () => { lost = true; }; const r = await x.guard().press(); assert.ok(r.e instanceof PendingCallError, String(r.e)); assert.match(r.e.message, /while this call waited to see whether the earlier call the wallet refused gets onto the chain; not submitted/); assert.equal(x.sentAt.length, 1);
  console.log('ok #2 a third press during the hold: PendingCallError (the lock is held); the lock lost during it: not sent (I34)');
}
{ // the same for open() (R4, model seed 911484218): it threw I5 but left its own entry, watched to its TTL as if it had been sent
  const w = world(); await w.refused(); w.saves = false;
  const e: any = await w.guard().open({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay', txIds: ['ee01'], ttl: w.wall + 600_000, nextPrivateState: { total: 1n } } as any).then(() => null, (x) => x);
  assert.equal(e?.id, 'I5', String(e)); assert.deepEqual((await w.j.list()).entries.map((x) => [x.refused !== undefined, x.txIds!.includes('ee01')]), [[true, false]], 'only the refused call is left');
  w.saves = true; assert.ok(landedError((await w.guard().press()).e)); assert.deepEqual(w.books(), [1, 1]);
  console.log('ok #2 the same for open(): it throws I5 and leaves no entry of its own; the next press saves the refused call and says so');
}
{ // open(): the app sends by itself right after it returns, so it waits before returning
  const spec = (w: ReturnType<typeof world>) => ({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay', txIds: ['ab77'], ttl: w.wall + 600_000, nextPrivateState: { total: 1n } });
  const w = world(); await w.refused(); await assert.rejects(w.guard().open(spec(w) as any), landedError); assert.deepEqual([(await w.j.list()).entries.length, w.books()], [0, [1, 1]]);
  const x = world(); x.relay = false; await x.refused(); const o = await x.guard().open(spec(x) as any); assert.equal(o.opened, true); assert.equal(x.slept, WINDOW);
  const y = world(); await y.refused(); y.onSleep = () => { y.down = true; }; await assert.rejects(y.guard().open(spec(y) as any), (e: any) => wasNotSent(e) && /not submitted, try again/.test(e.message)); assert.deepEqual((await y.j.list()).entries.map((e) => e.refused !== undefined), [true], 'its own entry is gone, the refused one stays');
  console.log('ok #2 open() waits the same way before it returns (RefusedCallLandedError / opened after the window / NotSentError), its own entry removed when it does not go');
}
{ // the residual: it lands after the window. Both are on chain, and a person is told (never "saved" twice, never silence)
  const w = world(); w.seenAfter = WINDOW + 1; await w.refused(); const { v } = await w.guard().press(); assert.ok(v); assert.equal(w.seenAt.size, 2);
  w.pass(5_000); const rs = await w.guard().reconcile(); assert.deepEqual(rs.map((r) => [r.outcome, r.reason, r.journal]), [['conflict', 'double-landing', 'kept']], JSON.stringify(rs.map((r) => r.detail)));
  console.log("ok #2 the residual: visible 1 ms after the window: both land, and it ends as conflict 'double-landing' (kept for a person)");
}
{ // the refused call lands during the hold and the private-state store does not keep it (I5): the held call has ended, so its
  // own reservation goes too (I20; found by FC_RUNS=30000 seed -599068399): no other tab waits for a call that is over
  const w = world(); await w.refused(); w.saves = false; const { e } = await w.guard().press();
  assert.equal(e?.id, 'I5', String(e)); assert.deepEqual([w.sentAt.length, (await w.j.list()).entries.map((x) => [x.refused !== undefined, x.phase])], [1, [[true, 'submitting']]], 'only the refused call is left');
  w.saves = true; assert.ok(landedError((await w.guard({}, await otherTab()).press()).e)); assert.deepEqual(w.books(), [1, 1]);
  console.log('ok #2 the refused call lands during the hold but its state cannot be saved (I5): the new call is not sent and leaves no reservation; the next press (another tab) saves it and says so');
}
{ // I505: the refusal is written in the chain's time: the device's clock is slow, the page has seen a head, and then the indexer falls behind. (A right clock, and one that is ahead: as before)
  for (const off of [-90_000, -60_000, -20_000, 0, 60_000]) for (const lag of [40_000, 60_000]) for (const tab of ['same', 'other'] as const) {
    const w = world(), reader = { genesis: async () => 'g', identity: async () => ({ network: 'g', height: 9, time: new Date(w.chain) }), observe: async (ids: string[]) => { const id = ids.find((i) => (w.seenAt.get(i) ?? Infinity) <= w.mono); return { time: new Date(w.chain), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } };
    w.wall += off; w.chain -= 12_000; w.refuse = false; const g = w.guard({ chain: reader }), first = await g.press(); assert.ok(first.v, String(first.e)); w.pass(20_000); w.refuse = true;
    w.chain += 12_000 - lag; w.seenAfter = 6_000 + lag; await w.refused(g); const h = tab === 'same' ? g : w.guard({ chain: reader }, await otherTab()), { e, v } = await h.press(); assert.ok(landedError(e), `${off} ${lag} ${tab}: both went: ${String(e ?? v)}`); assert.deepEqual([w.sentAt.length, w.books()], [2, [2, 2]]);
  }
  console.log('ok I505 a device clock 90 s slow to 60 s ahead and an indexer that falls 40 or 60 s behind: a refused call that landed is seen before anything new goes');
}
{ // configuration
  for (const bad of [-1, NaN, Infinity, '30', null]) if (bad !== null) assert.throws(() => world().guard({ refusedSettleMs: bad }), /refusedSettleMs must be a number of milliseconds, 0 or more/);
  const w = world(); w.relay = false; await w.refused(w.guard({ refusedSettleMs: 0 })); const asked = w.asked; assert.ok((await w.guard({ refusedSettleMs: 0 }).press()).v); assert.equal(w.slept, 0); assert.ok(w.asked - asked >= 2, 'without the window it is still asked before the build and right before the send');
  const x = world(); x.seenAfter = 60_000; await x.refused(); assert.ok(landedError((await x.guard({ refusedSettleMs: 90_000 }).press()).e)); assert.deepEqual(x.books(), [1, 1]);
  const y = world(); y.relay = false; await y.refused(); y.refuse = true; assert.ok((await y.guard().press()).e instanceof WalletRefusedError); y.refuse = false; const at = y.mono; assert.ok((await y.guard().press()).v); assert.equal(y.mono - at, WINDOW, 'two refusals: the window of the later one');
  console.log('ok #2 refusedSettleMs: 0 turns it off (still asked twice), a longer one covers a slower network, bad values throw; after two refusals the later one counts');
}
{ // I373: the head the indexer answers from is far behind (blocks land in 6 s all the same): "not on chain" is about a time before the refusal
  for (const lag of [40_000, 60_000, 114_000, 140_000]) for (const pause of [0, 36_000]) for (const tab of ['same', 'other'] as const) {
    const w = world(); w.chain -= lag; w.seenAfter = 6_000 + lag; await w.refused(); w.pass(pause); const g = tab === 'same' ? w.guard() : w.guard({}, await otherTab()), { e, v } = await g.press();
    assert.ok(landedError(e), `${lag} ${pause} ${tab}: both went: ${String(e ?? v)}`); assert.deepEqual([w.sentAt.length, w.books()], [1, [1, 1]]);
  }
  const held = async (set: (w: ReturnType<typeof world>) => void) => { const w = world(); w.relay = false; set(w); await w.refused(); const t0 = w.mono, { v, e } = await w.guard().press(); assert.ok(v, String(e)); return w.mono - t0; };
  assert.equal(await held((w) => { w.chain -= 20_000; }), 30_000, 'an indexer as it always is costs nothing more'); assert.equal(await held((w) => { w.chain -= 60_000; }), 66_000);
  assert.equal(await held((w) => { w.chain -= 3_600_000; }), 30_000, 'a device clock an hour ahead reads the same as a head an hour behind: as before'); assert.equal(await held((w) => { const from = w.chain - 60_000; w.onSleep = () => { w.chain = from; }; w.chain = from; }), 180_000, 'a head whose time stands still ends');
  console.log('ok I373 an indexer 40 to 140 s behind, a refused call that landed 6 s later, pressed again at once and after 36 s, same tab and another: RefusedCallLandedError, chain 1 = device 1; and no longer than six windows');
}
