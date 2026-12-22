// ACCEPTANCE-RC3 #1: a call the wallet refused that landed after all never vanishes in silence.
// Was (980147d, unit 20/20, devnet 3/3): reconcile() / watch() stored it and removed its entry, the user knew only
// "refused", pressed again, and the action was on chain twice. Now its entry stays as a marker until acknowledge() or the
// next call, which it stops once (RefusedCallLandedError), across restarts and tabs.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { FileJournalStore } from '../src/index.ts';
import { createGuardCore, PendingCallError, RefusedCallLandedError, StaleDecisionError, WalletRefusedError, wasNotSent, type GuardEvent, type SettleResult } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { sideKey, type JournalStore } from '../src/core/types.ts';
import { checkTransition } from '../src/core/invariants.ts';

/** One device (journal + private state) and one chain. guard() is a fresh guard over them: a restart, or another tab. */
function world(o: { journal?: () => JournalStore; scope?: string } = {}) {
  const w = {
    builds: 0, submits: 0, asked: 0, state: { total: 0n } as any, landed: new Set<string>(), refuse: true, relay: true, buildFails: false, skewMs: 0, setFails: false,
    jj: undefined as unknown as JournalStore, events: [] as GuardEvent[],
    guard(extra: Record<string, unknown> = {}) {
      const j = (o.journal ?? (() => (w.jj ??= new MemoryJournalStore())))(); w.jj = j;
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { if (w.setFails) throw new Error('store locked'); w.state = x; } },
        midnightProvider: { submitTx: async (f: any) => { w.submits++; if (!w.refuse) { w.landed.add(f.id); return f.id; } if (w.relay) w.landed.add(f.id); throw Object.assign(new Error('User rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); } },
      } as any, {
        journal: j, liveness: nodeLiveness(), waitMs: 20, pollMs: 2, refusedSettleMs: 0 /* the settling window has its own tests: settling.unit.ts */, onEvent: (e: GuardEvent) => { w.events.push(e); },
        ...(o.scope ? { scope: o.scope } : {}),
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { w.asked++; const id = ids.find((i) => w.landed.has(i)); return { time: new Date(Date.now() + w.skewMs), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async () => { if (w.buildFails) throw new Error('witness threw'); const id = `ab${(2 + w.builds++).toString(16).padStart(2, '0')}`; return { private: { nextPrivateState: { total: w.state.total + 1n }, unprovenTx: { id, ttl: Date.now() + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx),
          inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
        } as any,
        ...extra,
      } as any);
      const press = () => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay' } as any).then((v) => ({ v, e: undefined as any }), (e) => ({ v: undefined, e }));
      return { ...g, press };
    },
    /** What the chain holds against what the device holds: the acceptance measure. */
    books: () => [w.landed.size, Number(w.state.total)],
  };
  return w;
}
const K = keyOf('c', 'p');
/** The wallet relays, then says "refused"; the app (or a watch) reconciles: landed and saved. */
async function refusedThenLanded(w: ReturnType<typeof world>, settle: (g: ReturnType<ReturnType<typeof world>['guard']>) => Promise<SettleResult[]> = (g) => g.reconcile()) {
  const g = w.guard(); const { e } = await g.press();
  assert.ok(e instanceof WalletRefusedError, String(e)); w.refuse = false;
  const rs = await settle(w.guard());
  assert.deepEqual(rs.map((r) => [r.outcome, r.reason, r.journal, r.entry?.id, typeof r.entry?.landed]), [['stored', 'refused-landed', 'kept', e.refusedEntry.id, 'string']], JSON.stringify(rs.map((r) => r.detail)));
  assert.deepEqual(w.books(), [1, 1]);
  return { g, id: e.refusedEntry.id as string };
}
/** The next press: stopped once, nothing built or sent; the one after it is a new action. */
async function stoppedOnce(w: ReturnType<typeof world>, id: string) {
  const { e } = await w.guard().press();
  assert.ok(e instanceof RefusedCallLandedError && wasNotSent(e), `the next press was not stopped: ${String(e)}; chain / device ${w.books()}`);
  assert.deepEqual([e.entry.id, e.settled?.outcome, e.settled?.reason, w.builds, w.submits], [id, 'stored', 'refused-landed', 1, 1], 'before anything is built or sent');
  assert.deepEqual([(await w.jj.list()).entries.length, w.books()], [0, [1, 1]]);
  const n = await w.guard().press(); assert.equal(n.v?.status, 'SucceedEntirely', String(n.e)); assert.deepEqual(w.books(), [2, 2], 'a press after being told is a new action');
}

{ // by reconcile(), in memory
  const w = world(); const { id } = await refusedThenLanded(w);
  const asked = w.asked; const again = await w.guard().reconcile();
  assert.deepEqual(again.map((r) => [r.outcome, r.reason, r.journal]), [['stored', 'refused-landed', 'kept']]); assert.equal(w.asked, asked, 'a settled marker is not asked about again');
  assert.match(again[0].detail, /acknowledge\(key, \{ id \}\)/);
  await stoppedOnce(w, id);
  console.log('ok #1 refused, relayed, settled by reconcile(): the entry stays as a marker (stored / refused-landed / kept, chain not asked again); the next press is stopped once before anything is built; chain 1 = device 1, then a new action goes');
}
{ // across restarts: a file journal, every step a new store and a new guard
  const dir = mkdtempSync(join(tmpdir(), 'refused-')); const journal = () => new FileJournalStore(join(dir, 'journal'), 'refused test password');
  try {
    const w = world({ journal }); const { id } = await refusedThenLanded(w);
    for (let i = 0; i < 3; i++) assert.deepEqual((await w.guard().reconcile()).map((r) => [r.reason, r.journal]), [['refused-landed', 'kept']]);
    await stoppedOnce(w, id);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  console.log('ok #1 the marker survives restarts (file journal, a new store and guard at each step)');
}
{ // by watch(): onChange tells it, and the watch does not keep asking for a marker
  const w = world(); const told: SettleResult[][] = []; let watch: any;
  const { id } = await refusedThenLanded(w, async (g) => { watch = g.watch({ minMs: 1, offlineMs: 5, maxMs: 5, onChange: (rs) => told.push(rs) }); for (let i = 0; i < 200 && !told.length; i++) await new Promise((r) => setTimeout(r, 2)); return told[0]; });
  const passes = w.events.filter((x) => x.kind === 'settled').length; await new Promise((r) => setTimeout(r, 60));
  assert.deepEqual([told.length, w.events.filter((x) => x.kind === 'settled').length], [1, passes], 'one onChange, no further pass for a marker'); watch.stop();
  await stoppedOnce(w, id);
  console.log('ok #1 settled by watch(): onChange once, no further pass for the marker; the next press is stopped once');
}
{ // acknowledge(): refused before it landed, once after, idempotent; then the next press goes
  const w = world(); w.relay = false; const g = w.guard(); const { e } = await g.press(); const id = e.refusedEntry.id; w.refuse = false;
  await assert.rejects(g.acknowledge(K, { id }), /not a refused call that landed.*not seen landed yet/); assert.equal((await w.jj.list()).entries.length, 1);
  w.landed.add('ab02'); await g.reconcile();
  await assert.rejects(g.acknowledge(K, {} as any), /needs the key and entry\.id/);
  assert.equal(await g.acknowledge(K, { id: 'another' }), null); assert.equal((await w.jj.list()).entries.length, 1, 'another id clears nothing');
  await assert.rejects(g.resolve(K, 'drop', { id, storedHash: 'x' }, { allowLanded: true }), (x: any) => x instanceof StaleDecisionError && /acknowledge/.test(x.message));
  await assert.rejects(g.discard(K, { id }), /acknowledge\(key, \{ id \}\)/);
  await assert.rejects(g.discard(K, { id, force: true, reason: 'x' }), /acknowledge\(key, \{ id \}\)/);
  const [a, b] = await Promise.all([w.guard().acknowledge(K, { id }).catch((x) => x), w.guard().acknowledge(K, { id }).catch((x) => x)]);
  const recs = [a, b].filter((x) => x && !(x instanceof Error)); assert.equal(recs.length, 1, 'of two tabs exactly one clears it');
  assert.deepEqual([recs[0].action, recs[0].entry.id, recs[0].journal], ['acknowledge', id, 'removed']); assert.ok(Object.isFrozen(recs[0].entry) && !('nextPrivateState' in recs[0].entry));
  assert.deepEqual(w.events.filter((x) => x.kind === 'resolved').map((x: any) => [x.action, x.entry.id]), [['acknowledge', id]]);
  assert.equal(await g.acknowledge(K, { id }), null, 'gone already');
  const n = await g.press(); assert.equal(n.v?.status, 'SucceedEntirely', String(n.e)); assert.deepEqual(w.books(), [2, 2]);
  console.log("ok #1 acknowledge(key, { id }): refused for a call not seen landed, another id clears nothing, one of two tabs clears it ('resolved' event), then null; resolve() / discard() point to it; the next press goes through");
}
{ // two tabs press at once after the marker: one is told, none lands before that
  let toldTotal = 0;
  for (let i = 0; i < 20; i++) {
    const w = world(); const { id } = await refusedThenLanded(w);
    const r = await Promise.all([w.guard().press(), w.guard().press()]);
    const told = r.filter((x) => x.e instanceof RefusedCallLandedError); const other = r.find((x) => !(x.e instanceof RefusedCallLandedError))!;
    assert.equal(told.length, 1, 'exactly one tab is told'); assert.equal(told[0].e.entry.id, id); toldTotal++;
    assert.ok(other.e instanceof PendingCallError || other.v, String(other.e));
  }
  assert.equal(toldTotal, 20); console.log('ok #1 two tabs press at once after the marker, 20 times: exactly one gets RefusedCallLandedError (cleared under the lock)');
}
{ // moved aside (a next press that failed while building), then landed: the marker sits under the side key
  for (const way of ['press', 'acknowledge', 'by the slot key'] as const) {
    const w = world(); w.relay = false; const g = w.guard(); const { e } = await g.press(); const id = e.refusedEntry.id;
    w.buildFails = true; assert.match((await g.press()).e.message, /witness threw/); w.buildFails = false; w.refuse = false;
    w.landed.add('ab02'); const rs = await w.guard().reconcile();
    assert.deepEqual(rs.map((r) => [r.key, r.outcome, r.reason, r.journal]), [[sideKey(K, id), 'stored', 'refused-landed', 'kept']]);
    if (way === 'press') { await stoppedOnce(w, id); continue; }
    const rec = await w.guard().acknowledge(way === 'acknowledge' ? sideKey(K, id) : K, { id }); assert.deepEqual([rec?.key, rec?.journal], [sideKey(K, id), 'removed']); const n = await w.guard().press(); assert.ok(n.v, String(n.e)); assert.deepEqual(w.books(), [2, 2]);
  }
  console.log('ok #1 a refused call moved aside and then landed: the same marker under its side key, told once or acknowledged (by that key or the private state\'s)');
}
{ // R4 (model seed 303): the page died while the refused call was moved aside, so two copies of it are left (one id, slot
  // and side), then it landed: both are marked, and telling the person once clears both
  for (const way of ['press', 'acknowledge the side copy', 'acknowledge the slot copy'] as const) {
    const w = world(); w.relay = false; const g = w.guard(); const { e } = await g.press(); const id = e.refusedEntry.id; w.refuse = false;
    const cur = (await w.jj.get(K))!; assert.ok(await w.jj.create({ ...cur, key: sideKey(K, id), slot: K })); w.landed.add('ab02');
    const rs = await w.guard().reconcile(); assert.deepEqual(rs.map((r) => [r.outcome, r.reason, r.entry?.id]), [['stored', 'refused-landed', id], ['stored', 'refused-landed', id]]);
    if (way === 'press') { await stoppedOnce(w, id); continue; }
    const rec = await w.guard().acknowledge(way === 'acknowledge the side copy' ? sideKey(K, id) : K, { id }); assert.deepEqual([rec?.journal, (await w.jj.list()).entries.length], ['removed', 0], way);
    const n = await w.guard().press(); assert.ok(n.v, String(n.e)); assert.deepEqual(w.books(), [2, 2]);
  }
  console.log('ok #1 two copies of one refused call (the page died while it was moved aside): told once or acknowledged once, both markers go');
}
{ // the mark cannot be written: the refused entry stays as it was, marked at the next pass; the next press is stopped either way
  for (const again of [true, false]) {
    const w = world(); const g = w.guard(); const { e } = await g.press(); w.refuse = false; const j: any = w.jj; const put = j.put.bind(j); let bad = true;
    j.put = async (x: any) => { if (bad && x.landed) throw new Error('EIO: journal write failed'); return put(x); };
    const [r] = await g.reconcile(); assert.deepEqual([r.outcome, r.reason, r.journal, r.entry?.landed], ['stored', 'refused-landed', 'kept', undefined]); assert.match(r.detail, /marking it as landed failed \(EIO/);
    bad = false; if (again) { const [r2] = await g.reconcile(); assert.deepEqual([r2.outcome, r2.reason, typeof r2.entry?.landed], ['stored', 'refused-landed', 'string']); }
    await stoppedOnce(w, e.refusedEntry.id);
  }
  console.log('ok #1 the mark cannot be journaled: said in the detail, marked at the next pass, and the next press is stopped either way');
}
{ // the private-state store fails while it lands: nothing is claimed; stored and marked once it works
  const w = world(); const g = w.guard(); const { e } = await g.press(); w.refuse = false; w.setFails = true;
  const [r] = await g.reconcile(); assert.deepEqual([r.outcome, r.entry?.landed, Number(w.state.total)], ['offline', undefined, 0]); w.setFails = false;
  const [r2] = await g.reconcile(); assert.deepEqual([r2.outcome, r2.reason], ['stored', 'refused-landed']); await stoppedOnce(w, e.refusedEntry.id);
  console.log('ok #1 marked only after the private state is saved and read back');
}
{ // an unscoped marker and a guard with scope (I29): the scoped call waits, and the message names the way out
  const w = world(); const { id } = await refusedThenLanded(w); const store = w.jj;
  const w2 = world({ scope: 'A', journal: () => store }); w2.refuse = false; w2.state = w.state;
  const { e } = await w2.guard().press(); assert.ok(e instanceof PendingCallError && !(e instanceof RefusedCallLandedError), String(e)); assert.match(e.message, /landed although the wallet said it refused it.*acknowledge\(key, \{ id \}\) of a guard WITHOUT scope/); assert.equal(w2.submits, 0);
  await assert.rejects(w2.guard().acknowledge(K, { id }), /written without a scope/); assert.equal((await store.list()).entries.length, 1);
  assert.deepEqual((await w2.guard().reconcile()).map((r) => r.outcome), ['foreign']);
  assert.ok(await w.guard().acknowledge(K, { id })); assert.ok((await w2.guard().press()).v);
  console.log('ok #1 / I29 an unscoped marker: foreign to a scoped guard (not cleared by it, its call waits, the message names acknowledge() on a guard without scope)');
}
{ // a call sent earlier beside a marker is not sent again by itself (I47): the user has not been told about the landing yet
  const w = world(); w.relay = false; const g = w.guard({}); const { e } = await g.press(); const id = e.refusedEntry.id; w.refuse = false;
  await g.open({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay', txIds: ['ab77'], ttl: Date.now() + 600_000, nextPrivateState: { total: 9n }, prevPrivateState: { total: 0n }, phase: 'submitted', id: 'carried' } as any);
  w.landed.add('ab02'); await g.reconcile(); const slot: any = await w.jj.get(K); await w.jj.put({ ...slot, tx: 'aa' }); const n = w.submits;
  const side = (await w.guard().reconcile()).find((r) => r.entry?.id === 'carried')!; assert.equal(side.outcome, 'pending'); assert.match(side.detail, /landed \(it was relayed\), and that is not acknowledged yet, so its journaled transaction was not sent again/); assert.equal(w.submits, n); assert.ok(id);
  console.log('ok #1 / I47 a call beside a marker is not sent again by itself');
}
{ // I13 / I35: the mark never comes off, and only a refused, sent call that no later call went past carries it
  const base: any = { key: K, id: 'x', phase: 'submitting', refused: 'r', createdAt: 'x', updatedAt: 'x' };
  checkTransition(base, { ...base, landed: 't' });
  assert.throws(() => checkTransition({ ...base, landed: 't' }, base), /I13/); assert.throws(() => checkTransition({ ...base, landed: 't' }, { ...base, landed: 'u' }), /I13/);
  assert.throws(() => checkTransition({ ...base, refused: undefined }, { ...base, refused: undefined, landed: 't' }), /I35/);
  assert.throws(() => checkTransition({ ...base, passedBy: 'y' }, { ...base, passedBy: 'y', landed: 't' }), /I35/);
  assert.throws(() => checkTransition({ ...base, landed: 't' }, { ...base, landed: 't', passedBy: 'y' }), /I35/);
  console.log('ok #1 / I13 the mark is never changed or taken back, and only a refused sent call without passedBy carries it');
}
