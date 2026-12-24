// ACCEPTANCE-RC3 caution 2: a reopened session answered 'busy' over and over (lab S4.refresh.reopen: 11 in a row in 6 of 30
// runs). The holder was the session's own watch(): (1) its pass was settling the very entry recover() asked about (saving
// the encrypted state takes tens of ms), and (2) after sending a cut-off call's bytes again (I47) a pass waited for the
// block, up to waitMs (120 s by default), with the private state's lock held. Now a guard's second pass takes the running
// settle's result, a call or a decision waits for it (at most 10 s), and the wait after a send again holds no lock.
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore as createGuardCore0, CallNotStoredError, PendingCallError, wasNotSent, type GuardEvent, type SettleResult } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
const createGuardCore: typeof createGuardCore0 = (p, o) => createGuardCore0(p, { holdUntold: false, ...o }); // what this file tests is not I50 (told.unit.ts, invariants.prop.ts)

let worlds = 0; const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => boolean, what: string, ms = 5_000) => { const end = performance.now() + ms; while (!f()) { if (performance.now() > end) throw new Error(`timed out: ${what}`); await sleep(1); } };
function world(o: { waitMs?: number; pollMs?: number; saveMs?: number; bytes?: boolean } = {}) {
  const at = `c${++worlds}`; // each world its own private state: the in-process lock is one per process
  const w = {
    key: keyOf(at, 'p'), lose: 0, builds: 0, saves: 0, sent: [] as string[], arrived: new Map<string, number>(), visibleMs: 0, state: { total: 0n } as any, saveMs: o.saveMs ?? 0, hang: false,
    j: new MemoryJournalStore(), events: [] as GuardEvent[],
    guard: (extra: Record<string, unknown> = {}) => createGuardCore({
      privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.saves++; await sleep(w.saveMs); w.state = x; } },
      midnightProvider: { submitTx: async (f: any) => { w.sent.push(f.id); if (w.lose > 0) { w.lose--; throw new Error('socket hang up ECONNRESET'); } if (!w.arrived.has(f.id)) w.arrived.set(f.id, performance.now()); return f.id; } },
    } as any, {
      journal: w.j, liveness: nodeLiveness(), waitMs: o.waitMs ?? 20, pollMs: o.pollMs ?? 2, onEvent: (e: GuardEvent) => { w.events.push(e); },
      chain: { genesis: async () => 'g', observe: async (ids: string[]) => { if (w.hang) await new Promise(() => {}); const id = ids.find((i) => w.arrived.has(i) && w.arrived.get(i)! + w.visibleMs <= performance.now()); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 3 } : null }; } },
      sdk: {
        createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id: `ab${(++w.builds).toString(16).padStart(4, '0')}`, ttl: Date.now() + 600_000 } } }),
        submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx),
        inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
        ...(o.bytes === false ? {} : { txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) }),
      },
      ...extra,
    } as any),
    call: (g: any) => g.callTx({ contractAddress: at, privateStateId: 'p', circuitId: 'x' }).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined, e })),
    /** A call cut off before its bytes reached the node. */
    async cutOff(g: any) { w.lose = 1; const { e } = await w.call(g); assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending', String(e)); },
    outcomes: (rs: SettleResult[]) => rs.map((r) => `${r.outcome}/${r.reason ?? '-'}`),
  };
  return w;
}

{ // (1) the watch's own pass is saving the call; recover() asked over and over meanwhile (what the lab's person does)
  const w = world({ saveMs: 60, bytes: false }); const g = w.guard(); w.visibleMs = 40; const { e } = await w.call(g); assert.equal(e?.outcome, 'pending');
  await sleep(45); const told: string[] = []; const watch = g.watch({ minMs: 1, offlineMs: 15_000, onChange: (rs) => told.push(...w.outcomes(rs)) });
  await until(() => w.saves === 1, 'the watch saves'); const asked: string[] = [];
  for (let i = 0; i < 20; i++) asked.push(...w.outcomes(await g.reconcile({ deadlineMs: 20_000 })));
  assert.ok(asked.length === 1 && asked[0].startsWith('stored'), `answers: ${asked}`);
  await until(() => told.length > 0, 'the watch tells too'); assert.match(told[0], /^stored/); assert.equal(w.events.filter((x) => x.kind === 'settled' && x.outcome === 'stored').length, 1, 'one settle, one event');
  assert.deepEqual([w.saves, w.state.total, w.j.m.size], [1, 1n, 0]); watch.stop();
  console.log("ok caution 2 recover() while the session's own watch() settles the same entry: its result, not 'busy' (20 asks: stored once, then nothing open); one save, one event");
}
{ // (1) a press, a person's decision and open() meanwhile: they wait for that settle, then go on
  const w = world({ saveMs: 60, bytes: false }); const g = w.guard(); w.visibleMs = 40; await w.call(g); await sleep(45);
  const pass = g.reconcile(); await until(() => w.saves === 1, 'settling'); w.visibleMs = 0;
  const [a, b] = await Promise.all([w.call(g), w.call(g)]); assert.equal(w.outcomes(await pass)[0].split('/')[0], 'stored');
  assert.ok(a.v && b.e instanceof PendingCallError && wasNotSent(b.e), `one of two presses goes, the other is refused as before: ${a.e} ${b.e}`); assert.equal(w.state.total, 2n);
  { const x = world({ saveMs: 60, bytes: false }); const h = x.guard(); x.visibleMs = 40; const { e } = await x.call(h); await sleep(45); const p = h.reconcile(); await until(() => x.saves === 1, 'settling');
    await h.discard(x.key, { id: e.entry.id } as any); /* was: throws 'another call or reconcile ... is running' */ assert.equal(x.outcomes(await p)[0].split('/')[0], 'stored'); }
  // another guard (another tab in this process): 'busy' at once, as before
  { const x = world({ saveMs: 60, bytes: false }); const h = x.guard(); x.visibleMs = 40; await x.call(h); await sleep(45); const p = h.reconcile(); await until(() => x.saves === 1, 'settling');
    assert.deepEqual(x.outcomes(await x.guard().reconcile()), ['busy/-']); assert.ok((await x.call(x.guard())).e instanceof PendingCallError); await p; }
  console.log('ok caution 2 a press or a decision while this guard settles the private state: waits and goes on (a second press at the same time is still refused); another tab still gets busy at once');
}
{ // the wait is bounded: a settle that hangs (an indexer that never answers) holds a press 10 s at most (virtual time)
  let mono = 0; const clock = { mono: () => mono, wall: () => Date.now(), sleep: async (ms: number) => { mono += ms; if (mono > 60_000) throw new Error('still waiting after a minute'); await sleep(0); } };
  const w = world({ bytes: false }); const g = w.guard({ clock }); w.visibleMs = 1e9; await w.call(g); w.hang = true;
  const rs = await g.reconcile({ deadlineMs: 20 }); assert.deepEqual(w.outcomes(rs), ['busy/-']); const t0 = mono;
  const { e } = await w.call(g); assert.ok(e instanceof PendingCallError && wasNotSent(e), String(e)); assert.ok(mono - t0 >= 10_000 && mono - t0 < 10_500, `${mono - t0}`);
  assert.deepEqual(w.outcomes(await g.reconcile({ deadlineMs: 20 })), ['busy/-'], 'a pass that joins it stops at its own deadline');
  console.log('ok caution 2 a settle that never ends: a press waits 10 s for it, then PendingCallError (not sent); a pass stops at its own deadline');
}
{ // (2) I47: bytes sent again, the block takes longer than the pass: the lock is free meanwhile
  const w = world({ waitMs: 1_500, pollMs: 10 }); const g = w.guard({ waitMs: 30 }); await w.cutOff(g); w.visibleMs = 400;
  const own = w.guard(); const t0 = performance.now(); const pass = own.reconcile(); await until(() => w.sent.length === 2, 'sent again');
  const other = w.guard(); const seen: string[] = []; while (performance.now() - t0 < 250) { seen.push(...w.outcomes(await other.reconcile()), ...w.outcomes(await own.reconcile())); await sleep(5); }
  assert.ok(seen.length > 20 && seen.every((x) => x === 'pending/resent'), `not busy, not sent again: ${[...new Set(seen)]}`); assert.equal(w.sent.length, 2); assert.equal((await w.j.get(w.key))?.resent, 1, 'RESEND_MAX is not used up meanwhile');
  assert.deepEqual(w.outcomes(await pass).map((x) => x.split('/')[0]), ['stored']); assert.ok(performance.now() - t0 >= 400); assert.deepEqual([w.state.total, w.j.m.size], [1n, 0]);
  console.log(`ok caution 2 I47: while a pass waits for bytes it sent again (${Math.round(performance.now() - t0)} ms), ${seen.length} other asks (same guard and another tab): pending 'resent', 0 busy, sent again once; then stored`);
}
{ // (2) its deadline ends first: 'pending' with 'resent' (was 'busy', and busy for the rest of waitMs); a press waits for the rest and goes on
  const w = world({ waitMs: 3_000, pollMs: 10 }); const g = w.guard({ waitMs: 30 }); await w.cutOff(g); w.visibleMs = 500; const own = w.guard();
  const [r] = await own.reconcile({ deadlineMs: 60 }); assert.deepEqual([r.outcome, r.reason, r.journal], ['pending', 'resent', 'kept'], r.detail); assert.match(r.detail, /sent again as it was \(1 of 3/); assert.ok(r.retryAfterMs! <= 3_000);
  const { v, e } = await w.call(own); assert.ok(v, String(e)); assert.deepEqual([w.state.total, w.sent.length, new Set(w.sent).size, w.j.m.size], [2n, 3, 2, 0], 'the cut-off call landed first, then the new one');
  console.log('ok caution 2 I47: the deadline ends during that wait: pending, resent, kept; the next press waits for the cut-off call to land, stores it, then goes');
}
{ // (2) the watch asks again soon after a send again (offlineMs), not only when waitMs is over
  const w = world({ waitMs: 60_000, pollMs: 5 }); const g = w.guard({ waitMs: 30 }); await w.cutOff(g); w.visibleMs = 150; const own = w.guard(); const told: string[] = []; const t0 = performance.now();
  const watch = own.watch({ minMs: 1, offlineMs: 40, deadlineMs: 50, onChange: (rs) => told.push(...w.outcomes(rs)) });
  await until(() => told.some((x) => x.startsWith('stored')), 'stored by the watch', 3_000); watch.stop(); assert.deepEqual([told[0], w.sent.length], ['pending/resent', 2]); assert.ok(!told.some((x) => x.startsWith('busy')), told.join());
  console.log(`ok caution 2 I47: watch() with a deadline shorter than the block: ${told.join(' -> ')} in ${Math.round(performance.now() - t0)} ms, never busy`);
}
