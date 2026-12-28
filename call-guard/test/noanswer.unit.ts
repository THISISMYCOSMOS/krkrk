// I343: what a press waits for need not answer: a function of the app, the files of the contract, the wallet, the prover, the indexer, the node. For each operation of the start
// path each of them never answers, one at a time, with the time limits the package has. Then there is an answer, or a row with cancel() no later than a minute and a half after
// the press; cancel() ends the press at once with nothing sent; and once the other side answers again, the same page goes on by the same press, and it is in effect once.
import { elapsed } from './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Device, SPEC as DEPLOY, buildDeploy, chainOf, memoryWorld, sdkOf } from './deploy.fixture.ts';
import { ADDR, COIN, edit, fakeFind, fakeProviders } from './start.fixture.ts';
import { Bank, NIGHT, PayDevice } from './transfer.fixture.ts';
import { Contracts, nameOf } from './authority.fixture.ts';
import { sentence } from './situations.fixture.ts';
import { createCallGuard, MemoryJournalStore } from '../src/browser.ts';
import { isolatedLocks } from '../vault/locks.ts';

(Device as any).asShipped = true; const MIN = 60_000, NEVER = new Promise<never>(() => {}), only = process.argv.slice(2);
let red = 0, n = 0; const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), HANG = Symbol('no answer');
const within = <T>(p: Promise<T>, ms: number): Promise<T | typeof HANG> => Promise.race([p, wait(ms).then((): typeof HANG => HANG)]);
const J: any = { contractAddress: ADDR, privateStateId: 'voter', compiledContract: {} }, PLAIN: any = { contractAddress: ADDR, compiledContract: {} };

/** A page whose foreign functions go through `via`: name -> what it does instead of the real one. */
async function page(io: any, d: any, chain: Contracts, mute: { name?: string; hits: number }) {
  const via = (name: string, fn: (...a: any[]) => any) => (...a: any[]) => (mute.name === name ? (mute.hits++, NEVER) : fn(...a)), all = (o: any, ...names: string[]) => { for (const k of names) o[k] = via(k, o[k].bind(o)); return o; };
  const p: any = fakeProviders(io, {}), sdk: any = all({ ...sdkOf(io, {} as any) }, 'createUnprovenCallTx'), ch: any = all({ ...chainOf(io) }, 'observe', 'genesis'), rows: any[] = [];
  all(p.proofProvider, 'proveTx'); all(p.walletProvider, 'balanceTx', 'getCoinPublicKey'); all(p.midnightProvider, 'submitTx'); p.publicDataProvider = { queryContractState: via('queryContractState', async () => ({})) };
  const w: any = all(d.wallet({}), 'makeTransfer', 'submitTransaction', 'getShieldedAddresses'), a: any = all(chain.tools(), 'now', 'nameOf', 'draw', 'replace');
  w.getConnectionStatus = via('getConnectionStatus', async () => ({ status: 'connected', networkId: 'undeployed' })); w.getDustBalance = via('getDustBalance', async () => ({ balance: 5n, cap: 10n }));
  const s: any = await d.pay({}, { chain: ch, sdk, authority: a, find: via('find', fakeFind()), buildDeploy: via('buildDeploy', buildDeploy(io, d.made)), tools: { paidIn: via('paidIn', async () => [1]) }, opts: { providers: p, wallet: w, onChange: (x: any) => { rows.push(x); }, releaseUnsent: via('releaseUnsent', async () => {}) } });
  return { s, rows, via };
}
type P = Awaited<ReturnType<typeof page>>;
interface Op { points: string[]; /** Before the press. */ prep?(p: P, x: any): Promise<void>; press(p: P, x: any): Promise<any>; /** What it adds to the chain. */ adds: number; ends?: true }
const joined = async ({ s }: P, x: any, spec = J, o?: any) => { const j = spec.privateStateId && !x.there ? await s.joinAsNew(spec, { votes: 0, secret: 's' }, o) : await s.join(spec, o); assert.ok(j.ok, j.advice?.text); x.there = true; x.c = j.contract; };
const CALL = ['getConnectionStatus', 'getDustBalance', 'getShieldedAddresses', 'createUnprovenCallTx', 'proveTx', 'balanceTx', 'submitTx', 'observe', 'genesis'];
const OPS: Record<string, Op> = {
  call: { points: [...CALL, 'patchState'], prep: joined, press: (p, x) => x.c.callTxWith({ patchState: p.via('patchState', async (v: any) => v) }).vote(1n), adds: 1 },
  plain: { points: CALL, prep: (p, x) => joined(p, x, PLAIN), press: (_p, x) => x.c.callTx.vote(1n), adds: 1 },
  batch: { points: CALL, prep: joined, press: (_p, x) => x.c.batch([{ circuit: 'vote', args: [1n] }, { circuit: 'reveal', args: [1n] }]), adds: 1 },
  steps: { points: [...CALL, 'step', 'afterStep'], prep: joined, press: (p, x) => x.c.steps('work', { a: async (c: any) => { await p.via('step', async () => {})(); const r = await c.callTx.vote(1n); await p.via('afterStep', async () => {})(); return r; }, b: (c: any) => c.callTx.reveal(1n) }), adds: 2 },
  deploy: { points: ['getConnectionStatus', 'getDustBalance', 'getShieldedAddresses', 'buildDeploy', 'proveTx', 'balanceTx', 'submitTx', 'observe', 'genesis', 'find', 'queryContractState'], press: ({ s }) => s.deploy(DEPLOY), adds: 1 },
  pay: { points: ['getShieldedAddresses', 'makeTransfer', 'submitTransaction', 'paidIn', 'observe', 'genesis'], press: ({ s }) => s.transfer({ paymentId: 'order-1', outputs: [{ kind: 'unshielded', type: NIGHT, value: 5n, recipient: 'mn_addr_undeployed1bob' }] }), adds: 1 },
  key: { points: ['getShieldedAddresses', 'now', 'nameOf', 'draw', 'replace', 'balanceTx', 'submitTx', 'observe', 'genesis'], prep: async (p, x) => { await joined(p, x); x.chain.at.set(ADDR, { key: nameOf(await p.s.vault.getSigningKey(ADDR as any)), counter: 0n }); }, press: ({ s }) => s.replaceAuthority({ compiledContract: {}, contractAddress: ADDR }), adds: 1 },
  join: { points: ['find', 'queryContractState', 'getShieldedAddresses', 'genesis'], prep: joined, press: ({ s }) => s.join(J), adds: 0, ends: true },
  'join({ adopt })': { points: ['adopt', 'find'], press: (p) => p.s.join(J, { adopt: p.via('adopt', async () => ({ state: { votes: 0, secret: 's' }, signingKey: null, journal: null })) }), adds: 0, ends: true },
  'join({ migrate })': { points: ['migrate'], prep: joined, press: (p) => p.s.join(J, { version: 1, migrate: p.via('migrate', async (v: any) => v) }), adds: 0, ends: true },
  recover: { points: ['observe', 'getShieldedAddresses'], prep: async (p, x) => { await joined(p, x); edit(x.io, (w) => { w.landOnSubmit = false; }); assert.equal((await x.c.callTx.vote(1n)).advice.code, 'checking'); edit(x.io, (w) => { w.landOnSubmit = true; }); }, press: async ({ s }) => ({ ok: true, rows: await s.recover() }), adds: 0, ends: true },
};
for (const [kind, op] of Object.entries(OPS)) for (const point of op.points) {
  if (only.length && !only.includes(kind) && !only.includes(point)) continue;
  const io = memoryWorld(), bank = new Bank(io), chain = new Contracts(io), mute: { name?: string; hits: number } = { hits: 0 }, x: any = { chain, io }, d: any = new PayDevice(bank, []), sent = () => { const w = io.read(); return Object.keys(w.landed).length + Object.keys(w.mempool).length; };
  try {
    const p = await page(io, d, chain, mute); await op.prep?.(p, x); await wait(100); const base = sent(); mute.name = point; const from = elapsed(), work = (async () => op.press(p, x))().catch((e: unknown) => ({ threw: e }));
    let r: any, row: any; for (;;) { r = await within(work, 1_000); if (r !== HANG) break; row = p.rows.at(-1)?.findLast((y: any) => typeof y.cancel === 'function'); if (row || elapsed() - from > 6 * MIN) break; }
    const took = Math.round((elapsed() - from) / 1000); let how = 'answers';
    if (r === HANG && !row && op.ends) assert.fail(`no answer in ${took} s`); if (r === HANG) { assert.ok(row, `no answer and no row in ${took} s`); assert.ok(took <= 90, `the row came after ${took} s`); sentence(row.advice); await row.cancel(); r = await within(work, 15_000); assert.notEqual(r, HANG, 'cancel() did not end it'); assert.equal(r.ok, false); assert.equal(r.advice.code, 'cancelled', r.advice.text); assert.equal(sent(), base + (kind === 'steps' && point === 'afterStep' ? 1 : 0), 'cancelled, and something was sent'); how = `a row after ${took} s, stopped`; }
    assert.ok(!('threw' in r), `threw ${(r as any).threw?.stack}`); if (!r.ok) sentence(r.advice); if (r.status === 'not-sent') assert.equal(sent(), base, `"${r.advice.code}", and something was sent`); assert.ok(took <= 180, `${took} s`);
    const hits = mute.hits; mute.name = undefined; const code = r.ok ? 'ok' : r.advice.code;
    for (let i = 0; !r.ok && r.status !== 'already-done' && i < 6; i++) { r = await within((async () => op.press(p, x))(), 5 * MIN); assert.notEqual(r, HANG, 'the next press does not answer'); if (!r.ok) await wait(20_000); }
    assert.ok(r.ok || r.status === 'already-done', `the same press afterwards: ${r.advice?.code}: ${r.advice?.text}`); assert.ok(sent() - base <= op.adds, `${sent() - base} transactions`); if (kind === 'pay') assert.equal(bank.got('mn_addr_undeployed1bob'), 5n);
    p.s.stop(); assert.ok(hits, 'the situation did not occur'); n++; console.log(`ok  ${kind}: ${point} never answers: ${how} (${code}, ${took} s)`);
  } catch (e) { red++; console.log(`RED ${kind}: ${point} never answers: ${String((e as Error).stack).split('\n').slice(0, 4).join(' | ')}`); }
}

// the start itself, a chunk of the app (midnight-js) that never arrives, and the other tab
const scene = async (what: string, run: () => Promise<void>) => { if (only.length && !only.includes('other')) return; try { await run(); n++; console.log(`ok  ${what}`); } catch (e) { red++; console.log(`RED ${what}: ${String((e as Error).stack).split('\n').slice(0, 6).join(' | ')}`); } };
for (const point of ['getCoinPublicKey', 'genesis', 'observe']) await scene(`startCallGuard(): ${point} never answers`, async () => {
  const io = memoryWorld(), chain = new Contracts(io), d: any = new PayDevice(new Bank(io), []), r: any = await within(page(io, d, chain, { name: point, hits: 0 }).catch((e: any) => e), 2 * MIN); assert.notEqual(r, HANG); if (r.advice) sentence(r.advice); r.s?.stop();
});
await scene('createCallGuard(): midnight-js never loads, and keeps no other press out', async () => {
  const io = memoryWorld(); let loads = 0, state: any = { votes: 0 }; const g = createCallGuard({ ...fakeProviders(io, {}), privateStateProvider: { forContract: () => ({ get: async () => state, set: async (_: string, v: unknown) => { state = v; } }), setContractAddress() {} } } as any, { journal: new MemoryJournalStore(), scope: COIN, scopeNow: async () => COIN, chain: chainOf(io), loadSdk: () => (++loads === 1 ? NEVER : Promise.resolve(sdkOf(io, {} as any) as any)), liveness: { me: () => ({ pid: 0, host: 'x', run: 'r' }), alive: () => false, withLock: (k: string, f: any) => isolated.request(k, { ifAvailable: true }, (l: unknown) => (l ? f() : (undefined as any))) } as any } as any), isolated = isolatedLocks();
  void g.callTx({ ...J, circuitId: 'vote', args: [1n] }).catch(() => {}); await wait(1_000); const r: any = await within(g.callTx({ ...J, circuitId: 'vote', args: [1n] }), MIN); assert.ok(r !== HANG && r.txId);
});
await scene('deploy() in another tab while the first one waits for the files of the contract: it says that it is running there, and goes once that is stopped', async () => {
  const io = memoryWorld(), chain = new Contracts(io), d: any = new PayDevice(new Bank(io), []), mute = { name: 'buildDeploy', hits: 0 } as any, a = await page(io, d, chain, mute), b = await page(io, d, chain, { hits: 0 });
  const first = a.s.deploy(DEPLOY); await wait(2_000); const r: any = await b.s.deploy(DEPLOY); assert.equal(r.ok, false); assert.match(r.advice.text, /running right now|지금 진행되고/); await wait(70_000);
  const row = a.rows.at(-1).findLast((y: any) => y.cancel); assert.ok(row); await row.cancel(); assert.equal((await first).advice.code, 'cancelled'); mute.name = undefined; assert.ok((await b.s.deploy(DEPLOY)).ok); assert.equal(Object.keys(io.read().landed).length, 1); a.s.stop(); b.s.stop();
});
await scene('cancel() on a deployment whose files come after all: nothing of it goes', async () => {
  const io = memoryWorld(), chain = new Contracts(io), d: any = new PayDevice(new Bank(io), []); let come = () => {}; const build = buildDeploy(io, d.made), rows: any[] = [];
  const s: any = await d.pay({}, { chain: chainOf(io), sdk: sdkOf(io, {} as any), authority: chain.tools(), find: fakeFind(), buildDeploy: async (p: any, o: any) => { await new Promise<void>((r) => { come = r; }); return build(p, o); }, opts: { onChange: (x: any) => { rows.push(x); }, wallet: undefined } });
  const press = s.deploy(DEPLOY); await wait(61_000); await rows.at(-1).findLast((y: any) => y.cancel).cancel(); assert.equal((await press).advice.code, 'cancelled'); come(); await wait(5_000); assert.equal(Object.keys(io.read().landed).length, 0); assert.ok(!rows.at(-1).some((y: any) => y.cancel), 'the row is gone'); s.stop();
});
await scene('createCallGuard(): a chain reader of the app that never answers ends the call with nothing sent', async () => {
  for (const name of ['genesis', 'observe'] as const) {
    const io = memoryWorld(), chain: any = { ...chainOf(io) }, locks = isolatedLocks(); let state: any = { votes: 0 }, asked = 0; const real = chain[name]; chain[name] = () => { asked++; return NEVER; };
    const g = createCallGuard({ ...fakeProviders(io, {}), privateStateProvider: { forContract: () => ({ get: async () => state, set: async (_: string, v: unknown) => { state = v; } }), setContractAddress() {} } } as any, { journal: new MemoryJournalStore(), scope: COIN, scopeNow: async () => COIN, chain, sdk: sdkOf(io, {} as any), waitMs: 30_000, liveness: { me: () => ({ pid: 0, host: 'x', run: 'r' }), alive: () => false, withLock: (k: string, f: any) => locks.request(k, { ifAvailable: true }, (l: unknown) => (l ? f() : (undefined as any))) } as any } as any);
    const call = () => g.callTx({ ...J, circuitId: 'vote', args: [1n] } as any).then(() => 'ok', (e: any) => e), r = await within(call(), 5 * MIN); assert.ok(asked); assert.notEqual(r, HANG, `${name}() never answers, and neither does the call`); assert.notEqual(r, 'ok'); if (name === 'genesis') assert.equal(Object.keys(io.read().landed).length, 0);
    chain[name] = real; await within(call(), 5 * MIN); assert.ok(Object.keys(io.read().landed).length <= 1);
  }
});
console.log(red ? `noanswer.unit: ${red} RED, ${n} passed` : `noanswer.unit: ${n} passed`); process.exit(red ? 1 : 0);
