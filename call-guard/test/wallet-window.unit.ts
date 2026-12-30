// I171: one wallet window at a time for all tabs of a site. I172: what the wallet's connector said, by the step it said it at.
// The wallet here behaves as Lace 2.5.3 did on a devnet (test/lace/real/, 2026-12-26): what is asked while a window is open takes its
// place, and the request that window was for never gets an answer.
//   node test/wallet-window.unit.ts          RUNS=2000 SEED=1 node test/wallet-window.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { adviceForError, adviceForWallet, SAY, textOf, type AdviceCode } from '../start/advice.ts';
import type { CallOutcome, Recovery, StartSession } from '../start/index.ts';
import { connectorError, inLine, LINE, TurnCancelledError, walletLine, walletSaid } from '../start/wallet.ts';
import { handsOver, NODE_MS } from '../start/nodesays.ts';
import { wasNotSent } from '../src/browser.ts';
import { isolatedLocks, type LockManagerLike } from '../vault/locks.ts';
import { Contracts } from './authority.fixture.ts';
import { ADDR, type Hooks } from './start.fixture.ts';
import { Device, SPEC, block, edit, landed, memoryWorld, sdkOf, sent, emptied } from './deploy.fixture.ts';

let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)); const never = new Promise<never>(() => {});
const until = async (f: () => boolean, what: string) => { for (let i = 0; i < 600; i++) { if (f()) return; await sleep(5); } assert.fail(`it never came: ${what}`); };
const free = async (locks: LockManagerLike) => { await sleep(1); let got = false; await locks.request(LINE, { mode: 'exclusive', ifAvailable: true }, async (l) => { got = !!l; }); return got; };
const quiet = { waits: () => {}, over: never };

/** One window. ask() opens it; whatever was asked before and is still open is lost (its age is kept). */
class Wallet {
  asked = 0; open = false; lost: number[] = []; private since = 0; private turn = 0;
  async ask<T>(person: () => Promise<T>): Promise<T> {
    this.asked++; if (this.open) this.lost.push(performance.now() - this.since);
    this.open = true; this.since = performance.now(); const me = ++this.turn;
    try { return await person(); } finally { if (this.turn !== me) await never; this.open = false; } // eslint-disable-line no-unsafe-finally
  }
}
const person = <T>(ms: number, answer: T) => async () => { await sleep(ms); if (answer instanceof Error) throw answer; return answer; };

// ---- the line alone
{ // what it is for
  const w = new Wallet(), without = walletLine(undefined), got: number[] = [];
  for (const i of [1, 2, 3]) void without(() => w.ask(person(5, i)), quiet).then((x) => got.push(x)); await sleep(60); assert.deepEqual([got, w.lost.length], [[3], 2]);
  const v = new Wallet(), locks = isolatedLocks(), tabs = [1, 2, 3, 4, 5].map(() => walletLine(locks));
  assert.deepEqual(await Promise.all(tabs.map((line, i) => line(() => v.ask(person(5, i)), quiet))), [0, 1, 2, 3, 4]); assert.deepEqual([v.lost, v.asked, await free(locks)], [[], 5, true]);
  ok('three at once without a line: only the last one gets an answer; five tabs in line: all five, one window at a time');
}
{ // a request alone: not held up, nothing told; an error is passed on as it is
  const locks = isolatedLocks(), line = walletLine(locks); let told = 0; const turn = { waits: () => { told++; }, over: never }, e = new Error('no'); const took: number[] = [];
  for (let i = 0; i < 200; i++) { const t0 = performance.now(); let at = 0; await line(async () => { at = performance.now(); }, turn); took.push(at - t0); }
  await assert.rejects(line(async () => { throw e; }, turn), (x) => x === e); await assert.rejects(line(() => { throw e; }, turn), (x) => x === e);
  took.sort((a, b) => a - b); assert.ok(took[199] < 100, `${took[199]} ms`); assert.deepEqual([told, await free(locks)], [0, true]);
  // a wallet that answers at once (one inside the app) makes nobody say "waiting"
  await Promise.all([1, 2, 3].map(() => line(() => sleep(20), turn))); assert.equal(told, 0);
  ok(`alone: asked at once (200 times, median ${took[100].toFixed(2)} ms, most ${took[199].toFixed(1)} ms), errors as they are; a wait under 0.7 s is not told`);
}
{ // told while it waits, and no more once it is asked
  const locks = isolatedLocks(), line = walletLine(locks, { tellMs: 10 }), said: boolean[] = []; let close!: () => void;
  const first = line(() => new Promise<void>((r) => { close = r; }), quiet), second = line(async () => { said.push(true, false); return 2; }, { waits: (on) => said.push(on), over: never });
  await sleep(30); assert.deepEqual(said, [true]); close(); await first; assert.equal(await second, 2); assert.deepEqual(said, [true, false, true, false]);
  ok('it is said when a request waits, and taken back right before the wallet is asked for it');
}
{ // a tab that dies with its window open: the browser frees its lock
  const shared = isolatedLocks(); let die!: () => void; const dead = new Promise<void>((r) => { die = r; });
  const mortal: LockManagerLike = { query: () => shared.query!(), request: (name, o, cb) => shared.request(name, o, (l) => Promise.race([cb(l), dead]) as any) };
  void walletLine(mortal)(() => never, quiet); await sleep(5); let asked = false; const next = walletLine(shared)(async () => { asked = true; return 'next'; }, quiet);
  await sleep(20); assert.equal(asked, false); die(); assert.equal(await next, 'next');
  ok('a tab that dies while the wallet asks: the next request goes on at once');
}
{ // a wallet that never answers holds the line for its time, no longer; its own request keeps waiting and still gets a late answer
  const locks = isolatedLocks(), line = walletLine(locks, { holdMs: 40 }); let late!: (x: string) => void, first: string | undefined; const t0 = performance.now();
  void line(() => new Promise<string>((r) => { late = r; }), quiet).then((x) => { first = x; });
  assert.equal(await line(async () => 'second', quiet), 'second'); const took = performance.now() - t0; assert.ok(took >= 35 && took < 400, `${took}`); assert.equal(first, undefined);
  late('first'); await sleep(1); assert.equal(first, 'first'); assert.ok(await free(locks));
  ok('a wallet that never answers: the next one asks after the time it may hold the line; the first one still gets its late answer');
}
{ // cancelled: while it waits the wallet is never asked; while the wallet asks, the line goes on at once
  const locks = isolatedLocks(), line = walletLine(locks); let asked = 0, stop1!: () => void, stop2!: () => void;
  let late!: (x: string) => void; const one = line(() => new Promise<string>((r) => { late = r; }), { waits: () => {}, over: new Promise<void>((r) => { stop1 = r; }) });
  const two = line(async () => { asked++; }, { waits: () => {}, over: new Promise<void>((r) => { stop2 = r; }) }); two.catch(() => {}); const three = line(async () => 3, quiet);
  await sleep(5); stop2(); await assert.rejects(two, /ended while it waited/); stop1(); assert.equal(await three, 3); assert.deepEqual([asked, await free(locks)], [0, true]);
  late('after all'); assert.equal(await one, 'after all', 'what the wallet booked for it can be released (I120)');
  ok('a request cancelled while it waits is never asked for in the wallet; one cancelled while the wallet asks lets the next go on, and the wallet\'s late answer still comes back');
}
{ // I502: a key change or deployContract() that is cancelled in the line was not sent, and says so
  for (const timed of [false, true]) {
    const locks = isolatedLocks(); let free!: () => void, asked = 0, cancel: (() => Promise<void>) | undefined; void locks.request(LINE, { mode: 'exclusive' }, () => new Promise<void>((r) => { free = r; })); await sleep(5);
    const l = inLine({ balanceTx: async () => ++asked }, walletLine(locks, { tellMs: 5 }), (_, c) => { cancel = c; return () => {}; }, timed ? { time: async () => ({ wallet: (_: unknown, ask: any, inTurn: any) => inTurn(ask), check: () => {} }) as any } : {});
    const p = l.wallet.balanceTx('tx').then(() => null, (e: unknown) => e); await sleep(20); await cancel!(); const e = await p; free(); await sleep(5);
    assert.ok(e instanceof TurnCancelledError && wasNotSent(e), String(e)); assert.equal(asked, 0);
    // its time was over while it waited: not sent either, and nobody cancelled anything
    let end!: () => void; void locks.request(LINE, { mode: 'exclusive' }, () => new Promise<void>((r) => { free = r; })); await sleep(5); const x = await Promise.all([walletLine(locks)(async () => ++asked, { waits: () => {}, over: new Promise<void>((r) => { end = r; }) }).then(() => null, (y: unknown) => y), sleep(5).then(() => end())]); free();
    assert.ok(wasNotSent(x[0]) && !(x[0] instanceof TurnCancelledError), String(x[0])); assert.equal(asked, 0);
  }
  ok('I502: cancelled in the line at the wallet: "cancelled", not sent');
}
{ // I504: the wallet's own answer is part of the five seconds that a press gives the question to the node
  const real = globalThis.fetch; globalThis.fetch = (() => new Promise(() => {})) as any;
  for (const ms of [100, 4_900, 60_000]) {
    const send = handsOver({ wallet: { getConfiguration: () => new Promise((r) => setTimeout(() => r({ substrateNodeUri: 'ws://node.test:9944' }), ms)) }, connect: async () => false, account: async () => 'a', height: async () => 10 }), t0 = performance.now();
    await assert.rejects(send(async () => { throw new Error('Transaction submission failed'); }, () => 'ab'.repeat(40)), /submission failed/); assert.ok(performance.now() - t0 <= NODE_MS + 100, `${ms}: ${performance.now() - t0}`);
  }
  globalThis.fetch = real; ok('I504: a wallet that answers late and a node that says nothing: five seconds, all together');
}
{ // the line only ever delays: no locks, locks that fail (at once, later, or without a word), and a lock somebody else never lets go
  for (const [name, locks] of [['none', undefined], ['throws', { request: () => { throw new Error('no locks here'); } }], ['rejects', { request: async () => { throw new Error('SecurityError'); } }],
    ['says taken, then rejects', { request: async (_: string, o: any, cb: any) => { if (o.ifAvailable) return cb(null); throw new Error('gone'); } }]] as [string, any][]) {
    let asked = 0; assert.equal(await walletLine(locks)(async () => ++asked, quiet), 1, name); await sleep(1); assert.equal(asked, 1, name);
  }
  const locks = isolatedLocks(); let letGo!: () => void; void locks.request(LINE, { mode: 'exclusive' }, () => new Promise<void>((r) => { letGo = r; })); let asked = 0; const t0 = performance.now();
  await walletLine(locks, { waitMs: 30 })(async () => { asked++; }, quiet); assert.ok(performance.now() - t0 >= 25); letGo(); await sleep(5); assert.deepEqual([asked, await free(locks)], [1, true], 'once, also when its turn comes after all');
  // released after the callback ran, and the lock manager fails then: the wallet was asked already
  let k = 0; assert.equal(await walletLine({ request: async (_: string, _o: any, cb: any) => { await cb({}); throw new Error('late failure'); } } as any)(async () => ++k, quiet), 1); await sleep(1); assert.equal(k, 1);
  ok('no locks, failing locks, a line that never moves: the wallet is asked all the same, once');
}
{ // whoever has waited its time does without its place in the queue, but no window is taken over before its own time
  for (const query of [true, false]) {
    const all = isolatedLocks(), locks: LockManagerLike = query ? all : { request: (n, o, cb) => all.request(n, o, cb) }, w = new Wallet(), t0 = performance.now(), at: Record<string, number> = {}, gone: string[] = [];
    const ask = (name: string, waitMs: number) => void walletLine(locks, { holdMs: 200, waitMs })(() => { at[name] = performance.now() - t0; return w.ask(() => never); }, { waits: () => {}, passed: () => { gone.push(name); }, over: never });
    ask('A', 5_000); await sleep(1); ask('B', 60); await sleep(1); ask('C', 5_000); await sleep(1); ask('D', 90); await until(() => Object.keys(at).length === 4, 'all four are asked');
    // (without query() the queue is all there is: B asks after its 60 ms, D after its 90; the line then guards what is left of B's time)
    if (query) { assert.deepEqual(w.lost.filter((ms) => ms < 190), [], `asked at ${JSON.stringify(at)}`); await until(() => gone.length === 3, 'each one that was passed hears it'); assert.equal(new Set(gone).size, 3); assert.equal(gone[0], 'A'); }
    else assert.ok(at.C - at.D >= 100, JSON.stringify(at));
  }
  // the line stands still (a page that sleeps holds it): after its time a request asks, and its window has its time all the same
  const locks = isolatedLocks(), w = new Wallet(); void locks.request(LINE, { mode: 'exclusive' }, () => never); const at: number[] = [], t0 = performance.now(); for (let i = 0; i < 3; i++) void walletLine(locks, { holdMs: 120, waitMs: 40 })(() => { at.push(performance.now() - t0); return w.ask(() => never); }, quiet);
  await until(() => at.length === 3, 'all three'); assert.ok(at[0] >= 35 && at[1] - at[0] >= 110 && at[2] - at[1] >= 110, `${at}`);
  // the gate is held by a page that sleeps: done without
  const stuck = isolatedLocks(); void stuck.request(`${LINE}:gate`, { mode: 'exclusive' }, () => never); assert.equal(await walletLine(stuck)(async () => 'asked', quiet), 'asked');
  // a clock that was set back, or a name nobody knows: no window is waited for longer than any may have
  const odd = isolatedLocks(); for (const x of [`${LINE}:window ${Date.now() + 3_600_000} a`, `${LINE}:window x`]) odd.request(x, { mode: 'exclusive' }, () => never).catch(() => {}); const t1 = performance.now(); assert.equal(await walletLine(odd)(async () => 1, quiet), 1); assert.ok(performance.now() - t1 < 500);
  ok('asked without its turn after its time: no window is taken over before its own time is up, also by those; the request whose window went to another one hears it');
}
{ // any mix, any order
  const RUNS = Number(process.env.RUNS ?? 150), SEED = Number(process.env.SEED ?? Date.now() % 1e9); let s = SEED; const rnd = (k: number) => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % k; };
  const HOLD = 60; let total = 0, silent = 0, cancelled = 0, died = 0, passed = 0;
  const round = async (what: string, plan: { how: number; at: number; ms: number }[]) => {
    const shared = isolatedLocks(), w = new Wallet();
    const all = plan.map(({ how, at, ms }) => {
      total++; let end!: () => void, die!: () => void; const over = new Promise<void>((r) => { end = r; }), dead = new Promise<void>((r) => { die = r; }); let gone = false;
      const tab: LockManagerLike = { query: () => shared.query!(), request: (name, o, cb) => shared.request(name, o, async (l) => (gone ? null : Promise.race([cb(l), dead]) as any)) };
      const x = { how, asked: 0, end, got: undefined as string | undefined };
      const go = async () => { await sleep(at); await walletLine(tab, { holdMs: HOLD })(() => { x.asked++; return w.ask(how === 2 ? () => never : person(ms, how === 1 ? new Error('no') : 'yes')); }, { waits: () => {}, over }).then((y: any) => { x.got = y; }, (e) => { x.got = e.message; }); };
      void go(); if (how === 2) silent++;
      if (how === 3) { cancelled++; setTimeout(end, at + ms); } if (how === 4) { died++; setTimeout(() => { gone = true; die(); }, at + ms); }
      return x;
    });
    await until(() => all.every((x) => x.how >= 2 || x.got !== undefined || (w.lost.length > 0 && x.asked === 1)), what);
    for (const x of all) { assert.ok(x.asked <= 1, `${what}: asked twice`); if (x.how < 2 && x.got !== undefined) assert.equal(x.got, x.how ? 'no' : 'yes', what); }
    // a window is taken over only from a request whose time was up, or whose request had ended (cancelled, tab gone)
    const quick = w.lost.filter((ms) => ms < HOLD - 5).length; assert.ok(quick <= all.filter((x) => x.how >= 3).length, `${what}: ${w.lost}`); passed += w.lost.length;
    for (const x of all) x.end(); let f = false; for (let i = 0; i < 100 && !f; i++) { f = await free(shared); if (!f) await sleep(5); } assert.ok(f, `${what}: the line is free again`);
  };
  const plans = Array.from({ length: RUNS }, (_, i) => ({ i, plan: Array.from({ length: 2 + rnd(5) }, () => ({ how: [0, 0, 0, 1, 1, 2, 3, 4][rnd(8)], at: rnd(20), ms: 1 + rnd(20) })) }));
  for (let i = 0; i < plans.length; i += 25) await Promise.all(plans.slice(i, i + 25).map((p) => round(`SEED=${SEED} round ${p.i}`, p.plan)));
  ok(`${RUNS} random mixes of 2-6 tabs, ${total} requests (${silent} never answered, ${cancelled} cancelled, ${died} tabs gone): nobody waits for ever, nobody is asked twice, no window is taken over early (${passed} after their time or their end) (SEED=${SEED})`);
}

// ---- through startCallGuard
type No = Extract<CallOutcome, { ok: false }>;
const T = { waitMs: 40, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 };
const apiError = (code: string, reason: string) => Object.assign(new Error(reason), { type: 'DAppConnectorAPIError', code, reason });
/** midnight-js 6 passes a provider's error on inside its own, as a copy without code, type and reason. */
const wrapping = (sdk: any) => {
  const failed = (method: string, e: any) => Object.assign(new Error(`${method} rejected the transaction. The provider's own failure is on \`cause\``, { cause: Object.assign(new Error(e.message), { name: e.name }) }), { name: 'ProviderFailedError', method, code: 'PROVIDER_FAILED' });
  return { ...sdk, submitTxAsync: (p: any, o: any) => sdk.submitTxAsync({ ...p, walletProvider: { balanceTx: (tx: any) => p.walletProvider.balanceTx(tx).catch((e: any) => { throw failed('balanceTx', e); }) }, midnightProvider: { submitTx: (tx: any) => p.midnightProvider.submitTx(tx).catch((e: any) => { throw failed('submitTx', e); }) } }, o) };
};
const B = 'b2'.repeat(32), at = (contractAddress: string) => ({ ...SPEC, contractAddress });
const contract = async (s: StartSession, a: string) => { const j = await s.joinAsNew(at(a), { count: 0 }); assert.ok(j.ok, JSON.stringify(j)); return j.contract; };
const no = (r: { ok: boolean }) => { assert.equal(r.ok, false, JSON.stringify(r)); return r as No; };
/** hooks whose wallet opens a window of w, answered by p after ms. */
const windows = (w: Wallet, p: () => Promise<unknown>): Hooks => { const h: Hooks = {}; h.asked = () => { const x = w.ask(p); x.catch(() => {}); h.balance = x; }; return h; };
{
  const io = memoryWorld(), d = new Device(io), w = new Wallet(), rows: Recovery[][] = [], h = windows(w, person(8, undefined));
  const [s, t] = [await d.open(h, { timing: T }), await d.open(h, { timing: T, opts: { onChange: (r) => rows.push(r) } })], [a, b] = [await contract(s, ADDR), await contract(t, B)];
  for (let i = 0; i < 10; i++) { const [x, y] = await Promise.all([a.callTx.vote('yes'), b.callTx.vote('no')]); assert.ok(x.ok && y.ok, `${JSON.stringify(x)} ${JSON.stringify(y)}`); }
  await emptied(d); /* (I206) */
  assert.deepEqual([w.lost, w.asked, landed(io).length, (await s.guard.pending()).entries, rows.flat()], [[], 20, 20, [], []]);
  ok('two tabs, two contracts, pressed together 10 times: 20 requests, 20 landed, none refused, never two windows');
  s.stop(); t.stop();
}
for (const lang of ['ko', 'en'] as const) { // the row of the one that waits, and its cancel
  const io = memoryWorld(), d = new Device(io), w = new Wallet(), rows: Recovery[][] = []; let answer!: () => void; const h = windows(w, () => new Promise<void>((r) => { answer = r; }));
  const [s, t] = [await d.open(h, { timing: T }), await d.open(h, { timing: T, opts: { lang, onChange: (r) => rows.push(r) } })], [a, b] = [await contract(s, ADDR), await contract(t, B)];
  const first = a.callTx.vote('yes'); await until(() => w.asked === 1, 'the first window'); const second = b.callTx.vote('no'); await until(() => !!rows.at(-1)?.length, 'the row');
  const [r] = rows.at(-1)!; assert.deepEqual([r.outcome, r.advice.kind, r.advice.code, r.sendAgain, r.advice.text.startsWith(SAY.walletTurn[lang])], ['busy', 'show', 'not-sent-yet', false, true], r.advice.text);
  await r.cancel!(); const x = no(await second); assert.deepEqual([x.status, x.advice.code, x.sendAgain], ['not-sent', 'cancelled', true]); await until(() => rows.at(-1)!.length === 0, 'the row goes');
  const third = b.callTx.vote('no'); await until(() => rows.at(-1)!.length > 0, 'the row again'); answer(); assert.ok((await first).ok); await until(() => w.asked === 2, 'its turn'); await until(() => rows.at(-1)!.length === 0, 'its row goes when it is asked');
  answer(); assert.ok((await third).ok); await emptied(d); assert.deepEqual([w.asked, w.lost, landed(io).length, (await t.guard.pending()).entries], [2, [], 2, []]); s.stop(); t.stop();
  ok(`${lang}: the one that waits has a row with cancel(); cancelled, the wallet is never asked and nothing was sent; pressed again it has its turn after the other one`);
}
{ // everything else of this site that opens a window: a deployment, a key change, the app's own deployContract() with cg.providers
  const io = memoryWorld(), d = new Device(io), chain = new Contracts(io), w = new Wallet(), rows: Recovery[][] = [], h = windows(w, person(15, undefined));
  const s = await d.open(h, { timing: { ...T, waitMs: 400 }, authority: chain.tools(), opts: { onChange: (r) => rows.push(r) } }), a = await contract(s, ADDR), dep = await s.deploy(SPEC); assert.ok(dep.ok); const key: any = await s.vault.getSigningKey(dep.contractAddress as any);
  const { nameOf } = await import('./authority.fixture.ts'); chain.at.set(dep.contractAddress, { key: nameOf(key), counter: 0n });
  const own = s.providers.walletProvider as any; assert.deepEqual([typeof own.getCoinPublicKey(), 'balanceTx' in own], ['string', true]);
  const [x, y, z, tx] = await Promise.all([a.callTx.vote('yes'), s.deploy(SPEC), s.replaceAuthority({ compiledContract: SPEC.compiledContract, contractAddress: dep.contractAddress }), own.balanceTx({ id: 'own' })]);
  assert.ok(x.ok && y.ok && z.ok, JSON.stringify([x, y, z])); assert.deepEqual([tx, w.lost, w.asked], [{ id: 'own' }, [], 5]);
  // the wallet asks for the call; the key change waits, with a row, and is cancelled
  let answer!: () => void; h.asked = () => { const p = w.ask(() => new Promise<void>((r) => { answer = r; })); h.balance = p; }; const before = w.asked, first = a.callTx.vote('yes'); await until(() => w.asked === before + 1, 'the window');
  const change = s.replaceAuthority({ compiledContract: SPEC.compiledContract, contractAddress: dep.contractAddress }); await until(() => !!rows.at(-1)?.some((r) => r.cancel), 'the row'); const row = rows.at(-1)!.find((r) => r.cancel)!; assert.equal(row.advice.text, SAY.walletTurn.en);
  await row.cancel!(); const c = await change; assert.ok(!c.ok); assert.deepEqual([c.status, c.advice.code, c.sendAgain, c.error instanceof TurnCancelledError, wasNotSent(c.error)], ['not-sent', 'cancelled', true, true, true]); const mine = own.balanceTx({ id: 'mine' }); await sleep(30); assert.equal(w.asked, before + 1, "the app's own waits too"); answer(); assert.ok((await first).ok); await until(() => w.asked === before + 2, 'its turn'); answer(); assert.deepEqual([await mine, w.lost], [{ id: 'mine' }, []]); s.stop();
  ok('a call, a deployment, a key change and a balancing of the app\'s own at once: one window after the other; a key change that waits can be cancelled');
}

{ // I651: what the handle of midnight-js itself asks of the wallet (verifier keys: circuitMaintenanceTx) stands in the line as well
  const io = memoryWorld(), d = new Device(io), w = new Wallet(), h = windows(w, person(15, undefined)); let q: any;
  const s = await d.open(h, { timing: T, find: (async (p: any, o: any) => { q = p; return (await import('./start.fixture.ts')).fakeFind()(p, o); }) as any }), a = await contract(s, ADDR);
  const [x, tx] = await Promise.all([a.callTx.vote('yes'), q.walletProvider.balanceTx({ id: 'a verifier key' })]); assert.ok(x.ok, JSON.stringify(x)); assert.deepEqual([tx, w.lost, w.asked], [{ id: 'a verifier key' }, [], 2]); s.stop();
  ok('I651: what the joined handle asks by itself waits for the window of a call');
}

// ---- I172: the errors of the official connector, by the step
type Row = [status: string, code: AdviceCode, sendAgain: boolean, text?: keyof typeof SAY];
const ERRORS: Record<string, { e: Error; balance: Row; submit: Row }> = {
  'Rejected': { e: apiError('Rejected', 'User rejected transaction'), balance: ['not-sent', 'wallet-refused', true, 'notApproved'], submit: ['refused', 'wallet-refused', true] },
  'Rejected, locked': { e: apiError('Rejected', 'Wallet is locked. Please unlock your wallet.'), balance: ['not-sent', 'wallet-locked', true, 'lockedNotSent'], submit: ['refused', 'wallet-locked', true, 'lockedRefused'] },
  'PermissionRejected': { e: apiError('PermissionRejected', 'not allowed'), balance: ['not-sent', 'wallet-permission', false], submit: ['refused', 'wallet-permission', false] },
  'InvalidRequest, a site it does not know': { e: apiError('InvalidRequest', 'Unauthorized request origin: https://dapp.test'), balance: ['not-sent', 'wallet-permission', false], submit: ['waiting', 'checking', false] },
  'Disconnected': { e: apiError('Disconnected', 'the connection was lost'), balance: ['not-sent', 'wallet-disconnected', true], submit: ['waiting', 'checking', false] },
  'InternalError': { e: apiError('InternalError', 'something went wrong'), balance: ['not-sent', 'not-sent', true], submit: ['waiting', 'checking', false] },
  'InvalidRequest': { e: apiError('InvalidRequest', 'cannot read the transaction'), balance: ['not-sent', 'app-bug', false], submit: ['waiting', 'app-bug', false, 'walletInvalid'] },
  'InsufficientFunds (4.1.0)': { e: apiError('InsufficientFunds', 'not enough'), balance: ['not-sent', 'not-enough-funds', true], submit: ['waiting', 'checking', false] },
};
const says = (r: No, [status, code, sendAgain, text]: Row, lang: 'ko' | 'en', what: string) => {
  assert.deepEqual([r.status, r.advice.code, r.sendAgain, r.advice.kind], [status, code, sendAgain, status === 'waiting' ? 'auto' : 'show'], what); if (text) assert.ok(r.advice.text.startsWith(SAY[text][lang]), `${what}: ${r.advice.text}`);
};
{
  let rows = 0;
  for (const [name, x] of Object.entries(ERRORS)) for (const wrapped of [false, true]) for (const lang of ['ko', 'en'] as const) {
    const what = `${name}, ${wrapped ? 'as midnight-js passes it on' : 'itself'}, ${lang}`, io = memoryWorld(), d = new Device(io), h: Hooks = {}, slept: number[] = [];
    const s = await d.open(h, { timing: { ...T, refusedSettleMs: 30_000 }, opts: { lang }, sdk: wrapped ? wrapping(sdkOf(io, h)) : sdkOf(io, h) }), c = await contract(s, ADDR);
    // at balancing: certainly not sent, whatever it said. Nothing is left, and the next press goes at once (the settling window here is 30 s)
    h.balance = Promise.reject(x.e); (h.balance as Promise<never>).catch(() => {}); const r = no(await c.callTx.vote('yes')); says(r, x.balance, lang, `balancing: ${what}`);
    assert.ok(wasNotSent(r.error), what); assert.equal(connectorError(r.error)?.code, (x.e as any).code, 'the wallet\'s own error is there to read'); assert.deepEqual([(await s.guard.pending()).entries, sent(io)], [[], []], what);
    h.balance = undefined; const t0 = performance.now(); assert.ok((await c.callTx.vote('yes')).ok, what); slept.push(performance.now() - t0); assert.ok(slept[0] < 5_000, `${what}: ${slept[0]} ms`); assert.equal(landed(io).length, 1);
    // at submitting: the wallet had the transaction, and here it did go. Never "not sent"; the chain has the last word, and it is there once
    edit(io, (y) => { y.landOnSubmit = false; }); h.answer = Promise.reject(x.e); (h.answer as Promise<never>).catch(() => {}); const q = no(await c.callTx.vote('yes')); says(q, x.submit, lang, `submitting: ${what}`);
    assert.equal(wasNotSent(q.error), false, what); assert.doesNotMatch(q.advice.text, lang === 'ko' ? /보내지 않았/ : /\b(was |were )?not sent\b(?! twice)|nothing (was|has been) sent/i, what); assert.equal((await s.guard.pending()).entries.length, 1, what);
    h.answer = undefined; block(io); const [z] = await s.recover(); assert.deepEqual([z.outcome, sent(io).length, ((await s.vault.forContract(ADDR).get(SPEC.privateStateId)) as any).votes], ['stored', 2, 2], what); s.stop(); rows += 2;
  }
  ok(`${Object.keys(ERRORS).length} answers x 2 steps x bare and through midnight-js x 2 languages, ${rows} rows: balancing is "not sent" for sure and the next press goes at once; submitting never is, and what landed is stored once`);
}
{ // deployments and key changes: the same words
  for (const [name, x] of Object.entries(ERRORS)) {
    const io = memoryWorld(), d = new Device(io), chain = new Contracts(io), h: Hooks = {}, s = await d.open(h, { timing: T, authority: chain.tools() }), dep = await s.deploy(SPEC); assert.ok(dep.ok);
    const { nameOf } = await import('./authority.fixture.ts'); chain.at.set(dep.contractAddress, { key: nameOf(await s.vault.getSigningKey(dep.contractAddress as any) as any), counter: 0n }); const before = sent(io).length;
    h.balance = Promise.reject(x.e); (h.balance as Promise<never>).catch(() => {});
    for (const r of [await s.deploy(SPEC), await s.replaceAuthority({ compiledContract: SPEC.compiledContract, contractAddress: dep.contractAddress })]) says(no(r), x.balance, 'en', `balancing: ${name}`);
    assert.equal(sent(io).length, before); s.stop();
  }
  ok('a deployment and a key change the wallet did not balance say the same, in the same words');
}
{ // what is not the connector's error, or a code nobody knows, says nothing of its own
  for (const e of [undefined, null, 'Rejected', new Error('Rejected'), { code: 'Rejected' }, { type: 'DAppConnectorAPIError' }, { type: 'DAppConnectorAPIError', code: 7 }, apiError('Later', 'something')]) assert.equal(walletSaid(e), undefined);
  assert.equal(walletSaid(apiError('Later', 'Wallet is locked')), 'locked'); // (I247) a code of a later version: its words are read all the same
  const deep = new Error('a', { cause: new Error('b', { cause: apiError('PermissionRejected', 'x') }) }); assert.equal(walletSaid(deep), 'not-allowed'); const loop: any = new Error('loop'); loop.cause = loop; assert.equal(walletSaid(loop), undefined);
  for (const [words, said] of [['Wallet is locked', 'locked'], ['please unlock', 'locked'], ['blocked by the user', 'no'], ['User rejected transaction', 'no']]) assert.equal(walletSaid(apiError('Rejected', words)), said, words);
  const c = { lang: 'en' as const, recover: async () => {} }; assert.equal(adviceForWallet(apiError('InternalError', ''), c), undefined); assert.equal(adviceForError(new Error('x', { cause: apiError('Rejected', 'no') }), c).status, 'unknown', 'no word of its own about whether it was sent');
  assert.equal(textOf('wallet-refused', 'ko').includes('30초'), false);
  ok('only the connector\'s own errors are read, up to five causes deep; "blocked" is not "locked"');
}
{ // inLine: the wallet's other methods run on the wallet itself
  class Real { #k = 'key'; getCoinPublicKey() { return this.#k; } async balanceTx(tx: unknown) { if (tx === 'bad') throw apiError('Disconnected', 'x'); return [this.#k, tx]; } }
  const { wallet, said } = inLine(new Real(), walletLine(isolatedLocks()), () => () => {}); assert.deepEqual([wallet.getCoinPublicKey(), await wallet.balanceTx(1), said()], ['key', ['key', 1], undefined]);
  await assert.rejects(wallet.balanceTx('bad'), (e) => e === said()); const bare = { getCoinPublicKey: () => 'k' }; assert.equal(inLine(bare, walletLine(undefined), () => () => {}).wallet, bare);
  ok('a wallet of a class with private fields works in line; one without balanceTx is left as it is');
}
console.log(`wallet window unit: ${n} ok`);
process.exit(0); // (requests to a wallet that never answers are still waiting)
