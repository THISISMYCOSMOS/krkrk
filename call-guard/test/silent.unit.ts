// I49 (ACCEPTANCE-RC3-R2 N1): "the wallet's submitTx answers some day" is not assumed.
// Was (70ac09b, devnet: guard 5/5, start path 5/5): Lace lost its node connection after it relayed, never answered, and
// callTx() hung for good with the private state's lock held, while the transaction was on chain: every tab's reconcile()
// said 'busy' until the page was closed. Now callTx watches the chain beside the wallet's promise, holds no lock another
// tab needs while it waits, and ends within its bound; a late answer never sends, removes or makes anything again.
// Also CE1 of the review of 70ac09b: a refusal of call-guard's own send again is not "the person was told it was refused".
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore as createGuardCore0, CallNotStoredError, NotSentError, PendingCallError, RefusedCallLandedError, WalletRefusedError, wasNotSent, wasRefused, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { callLockOf, type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { checkResend, checkTransition, checkWaiting } from '../src/core/invariants.ts';
const createGuardCore: typeof createGuardCore0 = (p, o) => createGuardCore0(p, { holdUntold: false, ...o }); // what this file tests is not I50 (told.unit.ts, invariants.prop.ts)

const stray: string[] = [];
process.on('unhandledRejection', (r) => { stray.push(String((r as Error)?.message ?? r)); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const locked = () => Object.assign(new Error('Wallet is locked. Please unlock the wallet first.'), { type: 'DAppConnectorAPIError', code: 'Rejected' });
const shutDown = () => Object.assign(new Error('Remote API shut down'), { name: 'RemoteApiShutdownError' });
const K = keyOf('c', 'p');

/** One submitTx the test answers itself (or never): `f` is what was handed over. */
type Sent = { f: any; ok: (id?: unknown) => void; no: (err: unknown) => void };
/** One device (journal, private state), one wallet that answers only when told to, and one chain. guard(): another tab, or after a reload. */
function world(o: { journal?: JournalStore; resend?: boolean; lock?: boolean } = {}) {
  const w = {
    builds: 0, state: { total: 0n } as any, sent: [] as Sent[], chain: new Set<string>(), block1: true, down: false, genesis: 'g', locked: false, events: [] as GuardEvent[], j: o.journal ?? (new MemoryJournalStore() as JournalStore),
    guard(extra: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: (f: any) => new Promise((ok, no) => { w.sent.push({ f, ok: (id = f.id) => ok(id), no }); if (o.lock && w.locked) no(locked()); }) },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 120, pollMs: 5, refusedSettleMs: 0, onEvent: (e: GuardEvent) => { w.events.push(e); },
        chain: {
          genesis: async () => w.genesis, identity: async () => ({ network: w.genesis, origin: w.block1 ? { hash: 'b1', time: new Date(0) } : null }),
          observe: async (ids: string[]) => { if (w.down) throw new Error('fetch failed'); const id = ids.find((i) => w.chain.has(i)); return { time: new Date(), network: w.genesis, origin: w.block1 ? { hash: 'b1', time: new Date(0) } : null, found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; },
        } as any,
        sdk: {
          createUnprovenCallTx: async (_p: any, x: any) => { const id = `ab${(2 + w.builds++).toString(16).padStart(2, '0')}`; return { private: { nextPrivateState: { total: w.state.total + (x.add ?? 1n) }, unprovenTx: { id, ttl: Date.now() + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx),
          inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
          ...(o.resend === false ? {} : { txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) }),
        } as any,
        ...extra,
      } as any);
      const press = (x: Record<string, unknown> = {}) => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay', ...x } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entry: () => w.j.get(K) as Promise<JournalEntry | null>,
    /** Until the wallet was handed its n-th transaction. */
    async handed(n = 1) { for (let i = 0; w.sent.length < n; i++) { assert.ok(i < 400, `the wallet was handed ${w.sent.length} of ${n}`); await sleep(1); } return w.sent[n - 1]; },
    books: () => [w.chain.size, Number(w.state.total)],
  };
  return w;
}
const timed = async <T>(p: Promise<T>): Promise<[T, number]> => { const t = performance.now(); const v = await p; return [v, performance.now() - t]; };
const outcomes = (rs: { outcome: string; reason?: string; journal?: string }[]) => rs.map((r) => [r.outcome, r.reason, r.journal]);
let n = 0; const ok = (what: string) => { n++; console.log(`  ok ${what}`); };

console.log('1. the wallet never answers');
{ // the transaction landed: settled from the chain as soon as it shows, no reload
  const w = world(); const g = w.guard(); const p = g.press(); const s = await w.handed();
  setTimeout(() => w.chain.add(s.f.id), 40);
  const [{ v, e }, ms] = await timed(p);
  assert.ok(v, String(e)); assert.deepEqual([v.txId, v.status, v.journal, w.books(), await w.entry()], [s.f.id, 'SucceedEntirely', 'removed', [1, 1], null]);
  assert.ok(ms < 115, `settled when the chain showed it, not at the end of the wait (${ms.toFixed(0)} ms)`);
  s.no(locked()); await sleep(20);
  assert.deepEqual([w.sent.length, await w.entry(), w.books()], [1, null, [1, 1]], 'a refusal after that changes nothing');
  const again = g.press(); (await w.handed(2)).ok(); w.chain.add(w.sent[1].f.id); assert.ok((await again).v, 'the next action goes');
  ok('it landed: stored from the chain within the wait, the late refusal changes nothing');
}
{ // nothing on chain: bounded, the reason says so, and nobody was blocked meanwhile
  const w = world(); const a = w.guard(), b = w.guard(); const p = timed(a.press()); await w.handed(); await sleep(15);
  const [rs, tb] = await timed(b.reconcile()); // another tab
  assert.deepEqual(outcomes(rs), [['pending', 'not-on-chain', 'kept']], 'another tab can settle it while the call waits'); assert.ok(tb < 60);
  const [second, ts] = await timed(b.press());
  assert.ok(second.e instanceof PendingCallError && wasNotSent(second.e), String(second.e)); assert.ok(ts < 60, `a second press is refused at once (${ts.toFixed(0)} ms)`);
  const entry = (await w.entry())!;
  for (const [what, x] of [['discard', b.discard(K, { id: entry.id, force: true, reason: 't' })], ['resolve', b.resolve(K, 'drop', { id: entry.id, storedHash: 'x' })], ['acknowledge', b.acknowledge(K, { id: entry.id })]] as const) await assert.rejects(x as Promise<unknown>, /is running/, `${what} beside a running call`);
  const [{ e }, ms] = await p;
  assert.ok(e instanceof CallNotStoredError && !wasNotSent(e) && !wasRefused(e), String(e));
  assert.deepEqual([e.outcome, e.reason, e.journal, w.sent.length, w.builds], ['pending', 'no-wallet-answer', 'kept', 1, 1], 'and nobody sent it again while it ran');
  assert.match(e.message, /the wallet has not answered submitTx since it was handed the transaction/); assert.ok(ms < 400, `bounded (${ms.toFixed(0)} ms, waitMs 120)`);
  assert.ok(!('nextPrivateState' in e.entry) && (await w.entry())!.phase === 'submitting');
  ok('nothing on chain: pending within the bound, the reason names the wallet, no other tab was busy, no second send');
}
{ // another tab settles the entry while the call waits: the call still says stored
  const w = world(); const a = w.guard({ pollMs: 60 }), b = w.guard(); const p = a.press(); const s = await w.handed(); w.chain.add(s.f.id);
  assert.deepEqual(outcomes(await b.reconcile()), [['stored', undefined, 'removed']]);
  const { v, e } = await p; assert.ok(v, String(e)); assert.deepEqual([w.books(), await w.entry(), w.sent.length], [[1, 1], null, 1]);
  ok('another tab settled it meanwhile: the call returns stored, saved once');
}
{ // this guard's own watch / reconcile leaves it to the call
  const w = world(); const g = w.guard(); const p = g.press(); await w.handed();
  assert.deepEqual(outcomes(await g.reconcile()), [['busy', undefined, 'unknown']]); w.chain.add(w.sent[0].f.id); assert.ok((await p).v);
  assert.equal(w.events.filter((x) => x.kind === 'settled' && x.outcome === 'stored').length, 1);
  ok("the guard's own passes leave a running call to itself (one 'settled' event)");
}

console.log('2. the wallet answers late');
for (const [what, answer] of [['accepted', (s: Sent) => s.ok()], ['refused', (s: Sent) => s.no(locked())], ['error', (s: Sent) => s.no(shutDown())], ['accepted under another id', (s: Sent) => s.ok('00ffee')]] as const) {
  for (const settledBy of ['nobody', 'another tab', 'another tab, and a new call has the place'] as const) {
    const w = world(); const a = w.guard(), b = w.guard(); const p = a.press(); const s = await w.handed(); const { e } = await p;
    assert.equal(e?.reason, 'no-wallet-answer'); const id = e.entry.id;
    if (settledBy !== 'nobody') { w.chain.add(s.f.id); assert.deepEqual(outcomes(await b.reconcile()), [['stored', undefined, 'removed']]); }
    let other: string | undefined;
    if (settledBy.endsWith('place')) { const q = b.press(); await w.handed(2); assert.equal((await q).e?.reason, 'no-wallet-answer'); other = (await w.entry())!.id; }
    const before = JSON.stringify(await w.entry(), (_k, x) => typeof x === 'bigint' ? String(x) : x); const sends = w.sent.length;
    answer(s); await sleep(25);
    const now = await w.entry(); assert.equal(w.sent.length, sends, 'a late answer sends nothing');
    if (settledBy !== 'nobody') { assert.equal(JSON.stringify(now, (_k, x) => typeof x === 'bigint' ? String(x) : x), before, 'an entry that is gone stays gone, another call\'s stays as it is'); assert.deepEqual(w.books(), [1, 1]); if (other) assert.equal(now?.id, other); continue; }
    assert.deepEqual([now?.id, now?.refused, now?.landed, now?.phase], [id, undefined, undefined, 'submitting'], 'kept, and never marked refused: its caller was told "pending"');
    assert.equal(typeof now?.noResend, what === 'refused' ? 'string' : 'undefined'); assert.deepEqual(now?.txIds, what.endsWith('id') ? ['00ffee', s.f.id] : [s.f.id]);
    const [r] = await b.reconcile(); assert.equal(r.outcome, 'pending');
    assert.equal(w.sent.length, what === 'refused' ? 1 : 2, 'only a call the wallet did not refuse is sent again (I47)');
    w.chain.add(what.endsWith('id') ? '00ffee' : s.f.id); assert.deepEqual(outcomes(await b.reconcile()), [['stored', undefined, 'removed']], 'no marker: nobody was told "refused"'); assert.deepEqual(w.books(), [1, 1]);
    const q = b.press(); await w.handed(w.sent.length + 1); w.chain.add(w.sent.at(-1)!.f.id); assert.ok((await q).v, 'the next action goes at once');
  }
  ok(`${what}: kept, settled or replaced entries: no second send, nothing removed or made again${what === 'refused' ? ', noResend and never refused' : ''}`);
}
{ // the late answer cannot be journaled: nothing escapes, and this guard still knows it
  const w = world(); const g = w.guard(); const p = g.press(); const s = await w.handed(); await p;
  const put = w.j.put.bind(w.j); w.j.put = async () => { throw new Error('disk full'); };
  s.no(locked()); await sleep(20); w.j.put = put;
  assert.equal((await w.entry())!.noResend, undefined); await g.reconcile(); assert.equal(w.sent.length, 1, 'this guard does not send it again');
  ok('a refusal that cannot be journaled: no unhandled rejection, not sent again by this guard');
}
{ // a slow but normal answer (Lace waits for the finalized block): never a failure
  const w = world(); const g = w.guard(); const p = timed(g.press()); const s = await w.handed(); setTimeout(() => s.ok(), 60); setTimeout(() => w.chain.add(s.f.id), 90);
  const [{ v, e }] = await p; assert.ok(v, String(e)); assert.ok(w.events.some((x) => x.kind === 'submitted'));
  const w2 = world(); const p2 = timed(w2.guard().press()); const s2 = await w2.handed(); setTimeout(() => s2.ok(), 100); setTimeout(() => w2.chain.add(s2.f.id), 190);
  const [r2, t2] = await p2; assert.ok(r2.v, String(r2.e)); assert.ok(t2 > 150, 'an "accepted" near the end of the wait gives the chain waitMs again');
  ok('a slow normal answer is stored, the wait goes on from "accepted"');
}

console.log("3. call-guard's own send again (I47)");
{ // the first bytes never left; the wallet never answers the second time either
  const w = world(); const p = w.guard().press(); (await w.handed()).no(shutDown()); assert.equal((await p).e.reason, 'not-on-chain');
  const a = w.guard(), b = w.guard(); const run = timed(a.reconcile()); const s2 = await w.handed(2); await sleep(10);
  const [other, tb] = await timed(b.reconcile()); assert.deepEqual(outcomes(other), [['pending', 'resent', 'kept']], 'no lock held while it waits'); assert.ok(tb < 200);
  const [rs, ms] = await run; assert.deepEqual(outcomes(rs), [['pending', 'resent', 'kept']]); assert.ok(ms < 400, `bounded (${ms.toFixed(0)} ms)`);
  const ctl = new AbortController(); const q = timed(w.guard({ waitMs: 5_000 }).reconcile({ signal: ctl.signal })); setTimeout(() => ctl.abort(), 40); // sent a moment ago: only waited for
  const [ab, ta] = await q; assert.deepEqual(outcomes(ab), [['pending', 'resent', 'kept']]); assert.ok(ta < 1_000, `aborted (${ta.toFixed(0)} ms)`);
  s2.ok(); w.chain.add(s2.f.id); await sleep(20); assert.deepEqual(outcomes(await b.reconcile()), [['stored', undefined, 'removed']]); assert.deepEqual([w.books(), w.sent.length], [[1, 1], 2]);
  ok('a send again the wallet never answers: bounded, stops on abort, no lock held, stored once it lands');
}
{ // the indexer fails near the end of either wait: the last clear answer ("not on chain") stands, not 'offline' (I7)
  const w = world(); const p = w.guard().press(); await w.handed(); setTimeout(() => { w.down = true; }, 40);
  const { e } = await p; assert.ok(e instanceof CallNotStoredError, String(e)); assert.deepEqual([e.outcome, e.reason], ['pending', 'no-wallet-answer']);
  w.down = false; const run = w.guard().reconcile(); await w.handed(2); await sleep(15); w.down = true;
  assert.deepEqual(outcomes(await run), [['pending', 'resent', 'kept']]);
  ok('a failed look after a clear one does not make either wait say offline');
}
{ // CE1: a send again is refused ("Wallet is locked"), then the first copy lands
  const w = world(); const g = w.guard(); const p = g.press(); const s = await w.handed(); s.no(shutDown()); await p;
  const run = timed(g.reconcile()); (await w.handed(2)).no(locked()); const [rs, t] = await run; assert.deepEqual(outcomes(rs), [['pending', 'hand-over-refused', 'kept']]); assert.ok(t < 60, `a refusal ends the wait (${t.toFixed(0)} ms)`);
  const e1 = (await w.entry())!; assert.deepEqual([typeof e1.noResend, e1.refused, e1.resent], ['string', undefined, 1], 'noted, never as "refused": nobody was told that');
  await w.guard().reconcile(); assert.equal(w.sent.length, 2, 'not again at once by itself, also after a reload');
  const q0 = g.press(); (await w.handed(3)).no(locked()); const blocked = await q0; assert.ok(blocked.e instanceof PendingCallError && !(blocked.e instanceof WalletRefusedError) && w.builds === 1, 'the next press goes nowhere past it');
  assert.deepEqual([w.sent[2].f, blocked.e.settled.reason, (await w.entry())!.resent], [s.f, 'hand-over-refused', 2], 'it hands the same transaction over again');
  w.chain.add(s.f.id); assert.deepEqual(outcomes(await g.reconcile()), [['stored', undefined, 'removed']]);
  const q = g.press(); (await w.handed(4)).ok(); w.chain.add(w.sent[3].f.id); const next = await q; // a new, wanted action
  assert.ok(next.v && !(next.e instanceof RefusedCallLandedError), String(next.e)); assert.deepEqual(w.books(), [2, 2]);
  ok('a refused send again: noted, no refused-but-landed marker, a press hands the same transaction over again, the next wanted action goes');
}
{ // independent review 2026-12-23: the wallet stays locked, then the person opens it. After a refusal nothing asks it again but a press of the same request
  const w = world({ lock: true }); const p = w.guard().press(); (await w.handed()).no(shutDown()); await p; w.locked = true;
  const g = w.guard(); for (let i = 0; i < 4; i++) { const [r] = await (i % 2 ? w.guard() : g).reconcile(); assert.deepEqual([r.outcome, r.reason], ['pending', 'hand-over-refused']); assert.ok(r.retryAfterMs !== undefined); await sleep(60); }
  assert.deepEqual([w.sent.length, (await w.entry())!.resent], [2, 1], 'once by itself; the wallet refused that, so no prompt again without a press, in any tab');
  for (const x of [g, w.guard(), g, w.guard()]) { const r = await x.press(); assert.equal(r.e?.settled?.reason, 'hand-over-refused'); } assert.deepEqual([w.sent.length, (await w.entry())!.resent], [6, 5], 'each press of the same request asks the wallet again, also past 3');
  w.locked = false; const n = w.sent.length; const q = w.guard().press({ add: 5n }); const s2 = await w.handed(n + 1); assert.deepEqual([s2.f, w.builds], [w.sent[0].f, 1], 'opened: the same transaction first'); s2.ok(); w.chain.add(s2.f.id);
  (await w.handed(n + 2)).ok(); w.chain.add(w.sent[n + 1].f.id); const { v, e } = await q; assert.ok(v, String(e)); assert.deepEqual([v.earlier?.outcome, w.state.total, w.chain.size, await w.entry()], ['stored', 6n, 2, null]);
  ok('a wallet locked for long: one send again by itself, then only presses of the same request ask it again; opened and pressed: the same transaction lands once, then the new one');
}
{ // the call itself refused late (a person may have said no): never again by itself, by a press at once
  const w = world(); const g = w.guard(); const p = g.press(); const s = await w.handed(); await p; s.no(locked()); await sleep(20);
  for (const x of [g, w.guard()]) { const [r] = await x.reconcile(); assert.deepEqual([r.outcome, r.reason], ['pending', 'hand-over-refused']); } await sleep(150); await w.guard().reconcile(); assert.equal(w.sent.length, 1);
  const q = w.guard().press(); const s2 = await w.handed(2); assert.deepEqual([s2.f, (await w.entry())!.noResend, (await w.entry())!.resent], [s.f, undefined, 1]); s2.ok(); w.chain.add(s2.f.id); (await w.handed(3)).ok(); w.chain.add(w.sent[2].f.id); assert.ok((await q).v); assert.deepEqual(w.books(), [2, 2]);
  ok('the call itself refused late: not sent again by itself; a press hands the same transaction over at once');
}

console.log('4. what the next call says about the one before it (CE1b)');
{
  const w = world(); const g = w.guard(); const p = g.press(); const s = await w.handed(); await p; w.chain.add(s.f.id);
  const q = g.press(); (await w.handed(2)).ok(); w.chain.add(w.sent[1].f.id); const { v, e } = await q;
  assert.ok(v, String(e)); assert.deepEqual([v.earlier?.outcome, v.earlier?.entry?.id !== undefined, w.books()], ['stored', true, [2, 2]], 'stored: `earlier` names the first');
  const w2 = world(); const g2 = w2.guard(); const p2 = g2.press(); const s2 = await w2.handed(); await p2; w2.chain.add(s2.f.id);
  const q2 = g2.press(); await w2.handed(2); const r2 = await q2; assert.deepEqual([r2.e?.reason, r2.e?.earlier?.outcome], ['no-wallet-answer', 'stored'], 'a failure names it too');
  ok('the result, stored or not, carries the earlier call that landed');
}
{ // held back when the app asks for it: nothing is built
  const w = world(); const asked: unknown[] = []; const g = w.guard({ stopAfterLanded: (x: any, y: any) => { asked.push([x.outcome, x.sameRequest, y]); return true; } });
  const p = g.press(); const s = await w.handed(); await p; w.chain.add(s.f.id); const { e } = await g.press();
  assert.ok(e instanceof PendingCallError && wasNotSent(e), String(e)); assert.deepEqual([asked, w.builds, w.sent.length, w.books(), await w.entry()], [[['stored', true, { circuitId: 'pay', sameRequest: true }]], 1, 1, [1, 1], null]);
  ok('stopAfterLanded: the earlier call is saved, the new one is not built');
}
{ // the earlier call's bytes go again, another tab settles it during that wait
  const w = world(); const p = w.guard().press(); (await w.handed()).no(shutDown()); await p;
  const a = w.guard(), b = w.guard(); const q = a.press(); const s2 = await w.handed(2); assert.equal(w.builds, 1, 'the new call waits for it'); w.chain.add(s2.f.id); await b.reconcile();
  (await w.handed(3)).ok(); w.chain.add(w.sent[2].f.id); const { v, e } = await q; assert.ok(v, String(e)); assert.deepEqual([v.earlier?.outcome, w.books()], ['stored', [2, 2]]);
  const w3 = world(); const p3 = w3.guard().press(); (await w3.handed()).no(shutDown()); await p3; // open(): the same wait
  const o = w3.guard().open({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay', txIds: ['ee01'], ttl: Date.now() + 600_000, nextPrivateState: { total: 9n }, prevPrivateState: { total: 1n } } as any); const s3 = await w3.handed(2);
  assert.deepEqual(outcomes(await w3.guard().reconcile()), [['pending', 'resent', 'kept']], 'open() holds no lock while it waits'); w3.chain.add(s3.f.id);
  const rec = await o; assert.deepEqual([rec.opened, rec.earlier?.outcome, (await w3.entry())?.txIds], [true, 'stored', ['ee01']]);
  ok('a call or open() that waits for the earlier one: no lock held, and the result names it');
}

console.log('5. what this call may no longer do');
{ // its call lock was taken over (a frozen process) and its entry settled: nothing is saved over what came after
  const m = new MemoryJournalStore(); let lost = false;
  const j: JournalStore = Object.assign(Object.create(m), { hold: async (key: string) => Object.assign(async () => {}, { lost: () => lost && key === callLockOf(K) }) });
  const w = world({ journal: j }); const p = w.guard({ pollMs: 40 }).press(); const s = await w.handed(); const e = (await w.entry())!;
  await m.remove(K, e.id); w.state = { total: 0n, note: 'later' }; lost = true; w.chain.add(s.f.id); w.state = { total: 0n };
  const { v, e: err } = await p; assert.ok(!v && err instanceof CallNotStoredError, String(err)); assert.deepEqual([w.state, err.outcome], [{ total: 0n }, 'busy']);
  ok('its entry gone and its call lock lost: nothing written, not "stored"');
}
{ // the journal was wiped (site data cleared) while the call waits, not settled by another tab: its entry is written again
  const w = world(); const p = w.guard().press(); const s = await w.handed(); const id = (await w.entry())!.id; await w.j.remove(K, id); s.ok();
  const { e } = await p; assert.deepEqual([e.outcome, e.journal, (await w.entry())?.id, (await w.entry())?.phase], ['pending', 'kept', id, 'submitted']);
  w.chain.add(s.f.id); assert.deepEqual(outcomes(await w.guard().reconcile()), [['stored', undefined, 'removed']]); assert.deepEqual(w.books(), [1, 1]);
  const w2 = world(); const p2 = w2.guard().press(); const s2 = await w2.handed(); await w2.j.remove(K, (await w2.entry())!.id); s2.no(locked()); const r2 = await p2;
  assert.ok(r2.e instanceof WalletRefusedError && r2.e.journal === 'kept', String(r2.e)); assert.equal(typeof (await w2.entry())?.refused, 'string');
  ok('its entry wiped while it waits and not landed: written again (kept), stored later; a refusal is still told as one');
}
{ // I14: a network without block 1 yet: a call made on it could never be told from one of the next instance
  const w = world(); w.block1 = false; const { e } = await w.guard().press(); assert.ok(e instanceof NotSentError && /no block 1 yet/.test(e.message), String(e)); assert.deepEqual([w.builds, w.sent.length, await w.entry()], [0, 0, null]);
  w.block1 = true; const p = w.guard().press(); (await w.handed()).ok(); w.chain.add(w.sent[0].f.id); assert.ok((await p).v);
  ok('no block 1 yet: not sent, nothing reserved; sent once it is there');
}
{ // the runtime checks
  assert.throws(() => checkWaiting(true), /I49/); checkWaiting(false);
  const e = { id: 'i', key: K, phase: 'submitted', txIds: ['ab'], ttl: '2030-01-01T00:00:00.000Z' } as any; const at = new Date().toISOString();
  assert.throws(() => checkTransition({ ...e, resent: 1 }, { ...e, resent: 1, refused: at }), /I35/); assert.throws(() => checkTransition({ ...e, noResend: at }, { ...e, noResend: at, refused: new Date(Date.parse(at) + 1).toISOString() }), /I35/); checkTransition({ ...e, noResend: at, resent: 2 }, { ...e, noResend: at, resent: 2, refused: at }); assert.throws(() => checkTransition({ ...e, noResend: at }, e), /I13/); assert.throws(() => checkTransition({ ...e, noResend: at, resent: 1 }, { ...e, resent: 1 }), /I13/); checkTransition({ ...e, noResend: at, resent: 1 }, { ...e, resent: 2 });
  const b = { ...e, tx: 'ff', noResend: at }; const info = { txIds: ['ab'], ttl: Date.parse(e.ttl) }; const by = (press: boolean, refusedLast: boolean) => ({ press, refusedLast, max: 3 });
  assert.throws(() => checkResend(b, info, 'ff', by(false, true)), /I47/); checkResend(b, info, 'ff', by(true, true)); assert.throws(() => checkResend({ ...b, resent: 1 }, info, 'ff', by(false, true)), /I47/); checkResend({ ...b, resent: 9 }, info, 'ff', by(true, true));
  assert.throws(() => checkResend({ ...b, noResend: undefined, resent: 3 }, info, 'ff', by(true, false)), /I47/); assert.throws(() => checkResend({ ...b, resent: 3 }, info, 'ff', by(false, true)), /I47/); assert.throws(() => checkResend({ ...b, refused: at }, info, 'ff', by(true, true)), /I47/);
  checkTransition(e, { ...e, noResend: at }); checkTransition(e, { ...e, refused: at });
  ok('checkWaiting (I49), a sent-again call is marked refused only as passed over, with the time of its last refusal (I35), noResend goes only with a send again (I13), who may send again (I47)');
}
await sleep(30);
assert.deepEqual(stray, [], 'no unhandled rejection');
console.log(`\nsilent wallet: ${n}/${n} pass (I49, I35, I47)`);
process.exit(0); // the wallets that never answered
