// I440, I441: a wait that is promised has one end. An indexer that takes the question and says nothing near the end of it, or right after it, costs a moment more and not ten seconds for
// each thing that is asked. What did not answer is "no answer": it is never read as "not on chain", nothing new goes, and the entry of the earlier call stays.
//   node test/waitend.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, NotSentError, PendingCallError, type CallNotStoredError } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { createOnce, type OnceSpec } from '../start/once.ts';
import { drawKey, nameOf, Contracts } from './authority.fixture.ts';
import { Device, SPEC, block, edit, memoryWorld, sent } from './deploy.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`), S = 1_000, now = () => performance.now(), never = new Promise<never>(() => {}), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
const LIMIT = 130 * S;

/** One page with the limits it is shipped with (120 s, 10 s). hangs: is the indexer silent now? lands: when the first transaction is to be seen. */
function world() {
  const w = { hangs: () => false as boolean, slow: () => 0, refuse: false, lands: Infinity, asked: 0, handed: [] as string[], builds: 0, state: { n: 0 } as any, journal: new MemoryJournalStore() };
  const answer = async <T>(x: () => T): Promise<T> => { w.asked++; if (w.hangs()) { await nap(10 * S); throw new TypeError('fetch failed'); } await nap(20 + w.slow()); return x(); };
  const g = createGuardCore({ privateStateProvider: { get: async () => w.state, set: async (_: string, x: any) => { w.state = x; } }, midnightProvider: { submitTx: async (f: any) => { if (w.refuse) throw new NotSentError('the wallet said no'); w.handed.push(f.id); return f.id; } } } as any, {
    journal: w.journal, liveness: nodeLiveness(), holdUntold: true,
    chain: { genesis: () => answer(() => 'g'), identity: () => answer(() => ({ network: 'g', origin: { hash: 'one' }, height: 5, time: new Date() })), observe: (ids: string[]) => answer(() => ({ time: new Date(), network: 'g', origin: { hash: 'one' }, found: now() >= w.lands && w.handed[0] !== undefined && ids.includes(w.handed[0]) ? { txId: w.handed[0], status: 'SucceedEntirely' } : null })) },
    sdk: { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { n: w.state.n + 1 }, unprovenTx: { id: `ab${(16 + w.builds++).toString(16)}`, ttl: Date.now() + 3_600 * S } } }), submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
      txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)) } as any,
  } as any);
  const press = async (circuitId = 'pay') => { const t = now(); const r = await g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId } as any).then((v) => ({ v, e: undefined as any }), (e) => ({ v: undefined, e })); return { ...r, ms: now() - t }; };
  return { w, g, press };
}

// the wait for an earlier call, sent again by this press or a moment before it: the indexer stops answering at any moment of it, or right after it
for (const which of ['pay', 'other'] as const) for (const again of ['by this press', 'a moment ago']) {
  let most = 0;
  for (const from of [0, 60, 100, 110, 115, 118, 119, 119.5, 120, 120.5, 121, 125]) for (const long of [40, 3_600]) {
    const { w, g, press } = world(), first = await press(); assert.equal((first.e as CallNotStoredError)?.outcome, 'pending', String(first.e));
    if (again === 'a moment ago') { const x = await g.reconcile({ wait: false } as any); assert.deepEqual([x[0]?.outcome, x[0]?.reason], ['pending', 'resent']); await nap(5 * S); }
    const t = now() + 200, n = w.builds; w.hangs = () => now() >= t + from * S && now() < t + (from + long) * S; const r = await press(which), what = `${which}, ${again}, silent from ${from} s for ${long} s: ${(r.ms / S).toFixed(1)} s, ${String(r.e)}`; most = Math.max(most, r.ms);
    assert.ok(r.ms <= 123 * S, what); assert.ok(r.e instanceof PendingCallError, what); assert.ok(['pending', 'offline'].includes(r.e.settled?.outcome as string), `${what} ${r.e.settled?.outcome}`); if (from >= 60) assert.equal(r.e.settled?.outcome, 'pending', what); // the last explicit answer stands
    assert.equal(w.builds, n, 'nothing new was made'); assert.equal(new Set(w.handed).size, 1, 'one transaction, whatever is said'); assert.equal((await w.journal.list()).entries.length, 1, 'its entry stays');
    // and it is settled as ever: it landed all the same
    w.hangs = () => false; w.lands = 0; const end = await g.reconcile(); assert.equal(end[0]?.outcome, 'stored', what); assert.deepEqual(w.state, { n: 1 });
  }
  ok(`I440: the ${which === 'pay' ? 'same' : 'other'} request pressed while the earlier one (sent again ${again}) is waited for, and the indexer goes silent: answered after ${(most / S).toFixed(1)} s at the most, "not settled yet", nothing new sent, nothing dropped`);
}
for (const back of [0, 1, 2, 3]) { // from one question on, whichever it is: the last of the wait, or the first after it (which network is this?)
  const well = world(); await well.press(); const n0 = well.w.asked; await well.press(); const all = well.w.asked - n0;
  const { w, press } = world(); await press(); const from = w.asked + all - back; w.hangs = () => w.asked >= from; const r = await press(), what = `silent from question ${all - back} of ${all}: ${(r.ms / S).toFixed(1)} s, ${String(r.e)}`;
  assert.ok(r.ms <= LIMIT, what); assert.ok(r.e instanceof PendingCallError && r.e.settled?.outcome === 'pending', what); assert.equal(new Set(w.handed).size, 1);
}
ok('I440: silent from the last question of the wait on, or from the first one after it: "not settled yet", and not "nothing was sent, the network is down"');
{ // what lands in the last seconds is still heard
  const { w, press } = world(); await press(); w.lands = now() + 119 * S; const r = await press(); assert.equal(r.e?.settled?.outcome, 'stored', String(r.e)); assert.ok(r.ms <= LIMIT); assert.equal(new Set(w.handed).size, 1);
  ok('I440: one that shows at the very end of the wait is told as saved');
}
for (const how of ['slow', 'silent'] as const) { // all that is asked after the wait has one end, however many refused calls stand beside the one that was waited for
  const { w, press } = world(); w.refuse = true; for (let i = 0; i < 12; i++) await press(`c${i}`); w.refuse = false; await press(); await nap(5 * S);
  const t = now(), n = w.handed.length, over = () => now() >= t + 119.5 * S; w.slow = () => (how === 'slow' && over() ? 950 : 0); w.hangs = () => how === 'silent' && over();
  const r = await press(), what = `${how}: ${(r.ms / S).toFixed(1)} s, ${String(r.e)}`; assert.ok(r.ms <= (120 + 1 + 7.5) * S, what); assert.ok(r.e instanceof PendingCallError, what); assert.equal(new Set(w.handed.slice(n)).size <= 1, true, what);
}
ok('I440: twelve refused calls beside it, and an indexer that is slow or silent from the end of the wait on: all together at most 7.5 s after it');
{ // the wait of a call for its own transaction
  for (const from of [100, 115, 119, 120, 121]) { const { w, press } = world(), t = now(); w.hangs = () => now() >= t + from * S; const r = await press(); assert.equal(r.e?.outcome, 'pending', String(r.e)); assert.ok(r.ms <= 121.1 * S, `${from}: ${r.ms}`); assert.equal((await w.journal.list()).entries.length, 1); }
  ok('I440: the same for the wait of a call for its own transaction');
}
{ // the ledger that is asked after the press, and what this device knows of it
  const secret = new Uint8Array(32).map((_, i) => i + 1), c = { contractAddress: 'a1'.repeat(32), circuitId: 'claim' }, spec: OnceSpec = { ledger: (s) => s, circuits: { claim: () => ({ secret, name: 'x' }) } }, error = new PendingCallError({ id: 'e', key: 'k', circuitId: 'claim', phase: 'submitting' } as any, 'open', { key: 'k', outcome: 'pending', detail: '', ms: 0, journal: 'kept', sameRequest: true } as any);
  const run = async (by: number | undefined, read: () => Promise<any>, used = true) => { const once = createOnce({ data: () => ({ queryContractState: read }), state: async () => null, mine: async () => ['e'], guard: () => ({ until: () => by, resolve: async () => {}, reconcile: async (o) => { await nap(o.deadlineMs); return [{ key: 'k', entry: { id: 'e' }, outcome: 'offline', detail: '', ms: 0, journal: 'unknown' } as any]; } }) }); once.add(c, { ...spec, ledger: () => ({ onceUsed: { member: () => used } }) }); const t = now(), x = await once.elsewhere(c, error); return { x, ms: now() - t }; };
  const state = async () => ({ contractState: { deserialize: () => ({ data: {} }) } });
  for (const [by, most] of [[undefined, 10_000], [0, 1_000], [4_000, 4_000]] as const) { const r = await run(by === undefined ? undefined : now() + by, () => never); assert.equal(r.x, false, 'a ledger that does not answer is never "done"'); assert.ok(r.ms <= most + 50, `${by}: ${r.ms}`); }
  const r = await run(now() + 3_000, state); assert.ok(r.ms <= 3_100, String(r.ms)); assert.equal(r.x, false, 'done, and how the own one stands could not be told: its row says it (no "another device")');
  ok('I440: the ledger, and the look at the own requests after it, get what the press still has');
}
for (const from of [100, 119, 119.9, 120]) { // I441: a key that is being replaced has a loop of its own
  const io = memoryWorld(), chain = new Contracts(io), d = new Device(io); let silent = () => false;
  const s = await d.open({}, { authority: chain.tools({ sent: 'waits', silent: () => silent() }), timing: { waitMs: 120 * S, pollMs: S, ttlMarginMs: S, watchMinMs: 3_600 * S, refusedSettleMs: 1 } });
  const made: any = await s.deploy(SPEC); assert.ok(made.ok, String(made.error)); chain.at.set(made.contractAddress, { key: nameOf(await s.vault.getSigningKey(made.contractAddress)), counter: 0n }); edit(io, (x) => { x.landOnSubmit = false; });
  const a = made.contractAddress, k = drawKey(), n = sent(io).length, p = s.replaceAuthority({ compiledContract: SPEC.compiledContract, contractAddress: a, signingKey: k } as any); while (sent(io).length === n) await nap(10);
  const t = now(); silent = () => now() >= t + from * S; const r: any = await p, ms = now() - t; assert.deepEqual([r.ok, r.advice.code, r.sendAgain], [false, 'authority-checking', false]); assert.ok(ms <= 125 * S, `silent from ${from} s: ${(ms / S).toFixed(1)} s`);
  silent = () => false; block(io); await s.recover(); assert.equal(nameOf(await s.vault.getSigningKey(a as any)), chain.now(a).key, 'the key that landed is in its place'); s.stop();
}
ok('I441: replaceAuthority(): the same, and the key that landed is stored later');
process.exit(0);
