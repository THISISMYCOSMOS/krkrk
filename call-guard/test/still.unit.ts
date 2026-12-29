// I330: the network is made anew while a request is made. test/devnet/newchain.ts does it to a real devnet; here every kind of request meets it at each place, on the clock the package has.
//   node test/still.unit.ts [part]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, NetworkChangedError, NotSentError, wasNotSent } from '../src/guard.ts';
import { ASK_MS, stillThere, WAIT_MS } from '../src/chain/still.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { SAY } from '../start/advice.ts';
import { ACTS, codeOf, edit, sentence } from './situations.fixture.ts';
import { X } from './situations.x.ts';
import { onlyBalances } from '../src/providers.ts';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), NEW = 'ff'.repeat(32), only = process.argv[2], red: string[] = []; let n = 0; process.on('unhandledRejection', (e) => { red.push('unhandled'); console.log(e); });
async function part(name: string, fn: () => Promise<void>) { if (only && !name.includes(only)) return; try { await fn(); n++; console.log(`ok ${name}`); } catch (e: any) { red.push(name); console.log(`not ok ${name}\n   ${String(e?.message ?? e).split('\n').slice(0, 8).join('\n   ')}`); } }
setInterval(() => {}, 60_000); // (a page stays, whatever its requests wait for)
const gate = () => { let go!: () => void; const p = new Promise<void>((r) => { go = r; }); return { p, go }; };

// ---- the start path: every row of requests
async function start(row: string, timing: Record<string, number> = {}, /** No backup is asked for before a request: nothing else looks at the network then. */ bare = false) { const cell: any = { say() {}, also() {}, limit() {} }, a = ACTS.find((x) => x.row === row)!, x = new X({ ...a, timing: { ...a.timing, ...timing } } as any, cell); if (!bare) await x.start(); else { x.p = await x.w.page(undefined, { timing: x.a.timing, store: false, opts: { backup: 'remind' } }); await x.a.prep(x.w, x.p, true); await sleep(10); } return x; }
const swap = (x: X, genesis: string | undefined, offline = false) => edit(x.w.io, (w) => { if (genesis === undefined) delete w.genesis; else w.genesis = genesis; w.offline = offline; });
/** What it has to say: another network, nothing sent, and what to do. */
const other = (r: any) => { assert.deepEqual([r.ok, r.status, r.advice.code, r.sendAgain], [false, 'not-sent', 'store-other-network', false], codeOf(r)); assert.ok(Object.values(SAY.networkMoved).includes(r.advice.text), r.advice.text); sentence(r.advice); assert.ok(wasNotSent(r.error)); };
for (const { row } of ACTS) {
  // the wallet looks for its old chain for two minutes and says then that it is catching up (test/logs/newchain-2026-12-28.txt)
  const wallet = (x: X) => { x.f.window = sleep(120_000).then(() => { throw new Error('Wallet is not synced'); }); (x.f.window as Promise<unknown>).catch(() => {}); };
  await part(`${row}: the chain is made anew during the proof: said within seconds, and it is not the wallet's fault`, async () => {
    const x = await start(row), all = x.w.all().length, g = gate(); x.f.prove = g.p; const t = performance.now(), p = x.press(); await sleep(1_000); swap(x, NEW); await sleep(500); wallet(x); g.go(); const r = await p; other(r);
    assert.ok(performance.now() - t < 1_500 + ASK_MS + WAIT_MS, `${Math.round(performance.now() - t)} ms`); assert.equal(x.w.all().length, all); await sleep(130_000); assert.equal(x.w.all().length, all, 'it went later'); swap(x, undefined); x.calm(); await x.follow(); x.w.stop();
  });
  for (const bare of [false, true]) await part(`${row}: the chain is made anew while the window is open, and it is approved then: not handed over${bare ? ' (backup: remind)' : ''}`, async () => {
    const x = await start(row, {}, bare), all = x.w.all().length, g = gate(); x.f.window = g.p; const p = x.press(); await sleep(1_000); swap(x, undefined, true); await sleep(20_000); swap(x, NEW); g.go(); const r = await p; other(r);
    await sleep(5_000); assert.equal(x.w.all().length, all, 'the finished bytes went to the wallet'); swap(x, undefined); x.calm(); await x.follow(); x.w.stop();
  });
}

// ---- the guard itself: how often it asks, and what it waits for
function core(more: object = {}) {
  let hash = 'b1', id = 0; const w = { mode: 'up' as 'up' | 'down' | 'silent' | 'early', asked: 0, sent: 0, wallet: undefined as Promise<void> | undefined, remake: () => { hash = 'b2'; }, state: { n: 0 } as any, landed: new Set<string>(), genesisOnly: false, given: [] as unknown[] };
  const identity = async () => { w.asked++; if (w.mode === 'down') throw new Error('fetch failed'); if (w.mode === 'silent') return new Promise<never>(() => {}); return { network: 'g', origin: w.mode === 'early' ? null : { hash, time: new Date(0) }, height: 4 }; };
  const g = createGuardCore({ privateStateProvider: { get: async () => structuredClone(w.state), set: async (_: string, s: any) => { w.state = s; } }, walletProvider: { balanceTx: onlyBalances(async (tx: any) => { await w.wallet; return tx; }) }, midnightProvider: { submitTx: async (f: any) => { w.sent++; w.landed.add(f.id); return f.id; } } } as any, {
    journal: new MemoryJournalStore(), liveness: nodeLiveness(), waitMs: 10_000, pollMs: 1_000, releaseUnsent: (tx: unknown) => { w.given.push(tx); },
    chain: { genesis: async () => 'g', identity, observe: async (ids: string[]) => { const f = ids.find((x) => w.landed.has(x)); return { time: new Date(), network: 'g', origin: { hash, time: new Date(0) }, found: f ? { txId: f, status: 'SucceedEntirely', blockHeight: 3 } : null }; } } as any,
    sdk: { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { n: w.state.n + 1 }, unprovenTx: { id: `ab${(16 + id++).toString(16)}`, ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(await p.walletProvider.balanceTx(x.unprovenTx)), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) } as any,
    ...more,
  } as any), press = async () => { const t = performance.now(); return g.callTx({ contractAddress: `c${Math.random()}`, privateStateId: 'p', circuitId: 'pay' } as any).then(() => ({ e: undefined as any, ms: performance.now() - t }), (e: any) => ({ e, ms: performance.now() - t })); };
  return Object.assign(w, { g, press });
}
await part('a press that is quick asks once, as before; one that is not asks every five seconds, and the hand-over waits for nothing', async () => {
  const w = core(); assert.equal((await w.press()).e, undefined); assert.equal(w.asked, 1); assert.equal(w.sent, 1);
  w.wallet = sleep(23_000); const t = await w.press(); assert.equal(t.e, undefined); assert.equal(w.asked, 1 + 1 + 4); assert.ok(t.ms < 23_100, `${t.ms}`); await sleep(60_000); assert.equal(w.asked, 6, 'it goes on asking after the call is over');
});
for (const mode of ['down', 'silent', 'early'] as const) await part(`an indexer that is ${mode} during the proof does not stop the hand-over, and holds it up a second at most`, async () => {
  const w = core(); w.wallet = sleep(23_000); const p = w.press(); await sleep(2_000); w.mode = mode; const r = await p; assert.equal(r.e, undefined, String(r.e)); assert.equal(w.sent, 1); assert.ok(r.ms < 23_100 + WAIT_MS, `${r.ms}`);
});
await part('the same genesis and another block 1: the call ends in seconds, what the wallet balanced later is given back, and the next press starts at once', async () => {
  const w = core(), g = gate(); w.wallet = g.p; const p = w.press(); await sleep(1_000); w.remake(); const { e, ms } = await p; assert.ok(e instanceof NetworkChangedError && e instanceof NotSentError, String(e)); assert.ok(ms <= ASK_MS + 100, `${ms}`); assert.deepEqual((await w.g.pending()).entries, []);
  g.go(); await sleep(100); assert.equal(w.sent, 0); assert.equal(w.given.length, 1); w.wallet = undefined; assert.equal((await w.press()).e, undefined);
});
await part('noticed in the moment of the hand-over: nothing goes, and no entry is left', async () => {
  // nobody answered for a while (the devnet is down), and the new one is there when the wallet answers
  const w = core(), g = gate(); w.wallet = g.p; const p = w.press(); await sleep(1_000); w.mode = 'down'; await sleep(20_500); w.mode = 'up'; w.remake(); g.go(); const { e } = await p; assert.ok(e instanceof NetworkChangedError, String(e)); assert.equal(w.sent, 0); assert.deepEqual((await w.g.pending()).entries, []);
});
for (const by of ['backup', 'wallet'] as const) await part(`the ${by} fails because its chain is gone: the network is what is said; it fails on the same chain: its own words stay`, async () => {
  for (const gone of [true, false]) {
    const w = core({ beforeHandOver: async () => { if (by === 'backup') { if (gone) w.remake(); throw new Error('it could not be done'); } } }); if (by === 'wallet') w.wallet = sleep(1_000).then(() => { if (gone) w.remake(); throw new Error('it could not be done'); }); w.wallet?.catch(() => {});
    const { e, ms } = await w.press(); assert.equal(e instanceof NetworkChangedError, gone, String(e)); if (!gone) assert.match(`${e?.message} ${e?.cause?.message}`, /it could not be done/); assert.equal(w.sent, 0); assert.ok(ms < 1_100, `${ms}`); assert.deepEqual((await w.g.pending()).entries, []);
  }
});
await part('cancelled while the chain is asked why the wallet failed: the wallet\'s own words are what is said, at once', async () => {
  const w = core({ stallMs: 500 }); w.wallet = sleep(1_000).then(() => { w.mode = 'silent'; throw new Error('it could not be done'); }); w.wallet.catch(() => {}); const p = w.press(); await sleep(1_010); const [entry] = (await w.g.pending()).entries;
  assert.ok((await w.g.cancel(entry.key, { id: entry.id })).cancelled); const { e, ms } = await p; assert.match(`${e?.message} ${e?.cause?.message}`, /it could not be done/); assert.ok(ms < 1_900, `${ms}`); assert.equal(w.sent, 0); assert.deepEqual((await w.g.pending()).entries, []);
});
await part('open(): an app that submits by itself is told not to, after a wait', async () => {
  const w = core(), o = (id: string) => ({ phase: 'submitting', contractAddress: 'cx', privateStateId: 'p', circuitId: 'pay', txIds: [id], ttl: Date.now() + 600_000, nextPrivateState: { n: 1 } }) as any, get = MemoryJournalStore.prototype.create;
  MemoryJournalStore.prototype.create = async function (e: any) { MemoryJournalStore.prototype.create = get; await sleep(12_000); w.remake(); return get.call(this, e); }; await assert.rejects(w.g.open(o('ab01')), NetworkChangedError); assert.deepEqual((await w.g.pending()).entries, []); assert.equal((await w.g.open(o('ab02'))).opened, true);
});
await part('a question that never ends does not keep the next one from being asked; an old answer does not count over a newer one', async () => {
  const answers: ((x: any) => void)[] = []; let moved = 0; const s = stillThere(() => new Promise((r) => { answers.push(r); }), { network: 'g' }, () => { moved++; });
  await sleep(ASK_MS * 5 + 100); assert.equal(answers.length, 2); answers[1]({ network: 'g' }); await sleep(1); answers[0](undefined); await sleep(1); const t = performance.now(); await s.still(); assert.ok(performance.now() - t < 1); assert.equal(moved, 0); s.end(); await sleep(60_000); assert.equal(answers.length, 2);
  { // the later question says all, and an older one (no block 1 yet) comes after it
    const late: ((x: any) => void)[] = [], has = { network: 'g', origin: { hash: 'b1' } } as any, z = stillThere(() => new Promise((r) => { late.push(r); }), has, () => { moved++; }); await sleep(ASK_MS * 5 + 100); late[1](has); await sleep(1); late[0]({ network: 'g', origin: null }); await sleep(1); const t0 = performance.now(); await z.still(); assert.ok(performance.now() - t0 < 1, 'it asked again'); z.end(); }
});
console.log(red.length ? `still: ${red.length} RED: ${red.join('; ')}` : `still: ${n} ok`); process.exit(red.length ? 1 : 0);
