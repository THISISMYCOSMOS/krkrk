// What comes too late at the wallet. I120/I171: a request that was stopped after the wallet had been asked, and is answered all the same:
// what the wallet booked is released. I171: a request whose window went to another one hears it, and can be stopped. I192: a transaction
// that is (nearly) past its TTL is neither shown to the person nor handed over, and "it can still land" is never said of it.
//   node test/wallet-late.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { adviceForError, SAY, textOf } from '../start/advice.ts';
import { HOLD_MS, WAIT_MS } from '../start/wallet.ts';
import type { CallOutcome, Recovery, StartSession } from '../start/index.ts';
import { createGuardCore } from '../src/guard.ts';
import { ClockBehindError, TooLateError, wasNotSent } from '../src/index.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { timed } from '../src/core/time.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { Contracts, nameOf } from './authority.fixture.ts';
import { ADDR, type Hooks } from './start.fixture.ts';
import { Device, SPEC, block, edit, landed, memoryWorld, sent, type More } from './deploy.fixture.ts';
import { onlyBalances } from '../src/providers.ts';

let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const until = async (f: () => boolean, what: string) => { for (let i = 0; i < 600; i++) { if (f()) return; await sleep(5); } assert.fail(`it never came: ${what}`); };
const T = { waitMs: 60, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 };
type No = Extract<CallOutcome, { ok: false }>; const no = (r: { ok: boolean }) => { assert.equal(r.ok, false, JSON.stringify(r)); return r as No; };
const at = (contractAddress: string) => ({ ...SPEC, contractAddress }), addr = (i: number) => `${i}${i}`.repeat(32).slice(0, 64);
const contract = async (s: StartSession, a: string) => { const j = await s.joinAsNew(at(a), { count: 0 }); assert.ok(j.ok, JSON.stringify(j)); return j.contract; };
/** A wallet that answers when it is told to. windows: one for each request it was asked for. */
class Slow { windows: (() => void)[] = []; hooks: Hooks = {}; constructor() { this.hooks.asked = () => { this.hooks.balance = new Promise<void>((r) => { this.windows.push(r); }); }; } }
async function page(more: More = {}, authority?: (io: ReturnType<typeof memoryWorld>) => Contracts) {
  const io = memoryWorld(), d = new Device(io), w = new Slow(), rows: Recovery[][] = [], released: unknown[] = [], chain = authority?.(io);
  const s = await d.open(w.hooks, { ...(chain ? { authority: chain.tools() } : {}), ...more, timing: { ...T, ...more.timing }, opts: { releaseUnsent: (tx: unknown) => { released.push(tx); }, onChange: (r) => rows.push(r), ...more.opts } });
  return { io, d, w, s, rows, released, chain, row: () => rows.at(-1)?.filter((r) => r.cancel) ?? [] };
}

// ---- 1. stopped after the wallet had been asked; the wallet answers all the same (I120)
{
  for (const what of ['a call', 'a deployment'] as const) {
    const p = await page({ timing: { stallMs: 20 } }), c = what === 'a call' ? await contract(p.s, ADDR) : null; const press = c ? c.callTx.vote('yes') : p.s.deploy(SPEC);
    await until(() => p.w.windows.length === 1, 'the window'); await until(() => p.row().length === 1, 'the row'); await p.row()[0].cancel!(); assert.equal(no(await press).advice.code, 'cancelled'); assert.deepEqual(p.released, []);
    p.w.windows[0](); await until(() => p.released.length === 1, `${what}: what the wallet booked is released`); assert.deepEqual([sent(p.io), (await p.s.guard.pending()).entries], [[], []]); await sleep(10); assert.equal(p.released.length, 1, 'once'); p.s.stop();
  }
  ok('I120: a call or a deployment stopped while the wallet asks, and approved there all the same: not sent, and what the wallet booked is released, once');
}

// ---- 2. a key change that the wallet never answers, or answers late (it had no way out)
{
  const p = await page({ timing: { stallMs: 30, waitMs: 400 } }, (io) => new Contracts(io)); p.w.hooks.balance = undefined; const asked = p.w.hooks.asked; p.w.hooks.asked = undefined; const dep = await p.s.deploy(SPEC); assert.ok(dep.ok); p.chain!.at.set(dep.contractAddress, { key: nameOf(await p.s.vault.getSigningKey(dep.contractAddress as any) as any), counter: 0n }); p.w.hooks.asked = asked; const before = sent(p.io).length;
  const press = p.s.replaceAuthority({ compiledContract: SPEC.compiledContract, contractAddress: dep.contractAddress }); await until(() => p.w.windows.length === 1, 'the window'); await until(() => p.row().length === 1, 'a row after a while'); assert.equal(p.row()[0].advice.text, SAY.walletWaiting.en);
  await p.row()[0].cancel!(); const r = await press; assert.ok(!r.ok); assert.deepEqual([r.status, r.advice.code, r.sendAgain], ['not-sent', 'cancelled', true]); await until(() => p.row().length === 0, 'its row goes'); p.w.windows[0](); await until(() => p.released.length === 1, 'released'); assert.equal(sent(p.io).length, before); p.s.stop();
  ok('a key change the wallet does not answer: a row that says so, with a way to stop; what it balanced after that is released and not sent');
}

// ---- 3. its window went to another request (I171)
for (const lang of ['ko', 'en'] as const) {
  const p = await page({ ttlSeconds: 2, opts: { lang } }), [a, b] = [await contract(p.s, addr(1)), await contract(p.s, addr(2))]; // (a window has 1 s here: half the TTL)
  const t0 = performance.now(), one = a.callTx.vote('yes'); await until(() => p.w.windows.length === 1, 'the first window'); const two = b.callTx.vote('no'); await until(() => p.w.windows.length === 2, 'the second window'); const took = performance.now() - t0; assert.ok(took > 900 && took < 1_500, `${took} ms`);
  await until(() => p.row().some((r) => r.advice.text === SAY.walletPassed[lang]), 'the first one hears it'); const [row] = p.row(); assert.deepEqual([p.row().length, row.advice.code, row.outcome], [1, 'not-sent-yet', 'busy']);
  await row.cancel!(); assert.equal(no(await one).advice.code, 'cancelled'); p.w.windows[1](); assert.ok((await two).ok); await until(() => p.row().length === 0, 'its row goes');
  const again = a.callTx.vote('yes'); await until(() => p.w.windows.length === 3, 'pressed again'); p.w.windows[2](); assert.ok((await again).ok); assert.equal(landed(p.io).length, 2); assert.deepEqual(p.released, []); p.s.stop();
  if (lang === 'en') ok('I171: a request whose window went to another one: said at once, with a way to stop; pressed again it goes; each landed once');
}
{ // a wallet that shows both: the first one is answered after all, and goes
  const p = await page({ ttlSeconds: 2 }), [a, b] = [await contract(p.s, addr(1)), await contract(p.s, addr(2))], one = a.callTx.vote('yes'); await until(() => p.w.windows.length === 1, 'the first'); const two = b.callTx.vote('no'); await until(() => p.w.windows.length === 2, 'the second');
  p.w.windows[0](); p.w.windows[1](); assert.ok((await one).ok); assert.ok((await two).ok); await until(() => p.row().length === 0, 'no row is left'); assert.equal(landed(p.io).length, 2); p.s.stop();
  ok('I171: a wallet that keeps both windows: the one that was passed is still answered, and goes');
}

// ---- 4. the TTL (I192)
{
  assert.ok(WAIT_MS <= 300_000 && HOLD_MS < WAIT_MS, 'the wait in the line is clearly shorter than the default TTL of 600 s');
  // through the guard alone, on a clock of its own. The proof, the line, the wallet: which one takes the time
  const run = async (o: { proof?: number; line?: number; wallet?: number; ttl?: number; ttlOff?: number; config?: number; unreadable?: boolean }) => {
    let skew = 0, state: any = { total: 0n }; const now = () => Date.now() + skew, log: string[] = [], released: unknown[] = [], ttl = o.ttl ?? 600_000, id = 'ab0001';
    const g = createGuardCore({ ...(o.config ? { config: { ttlSeconds: o.config } } : {}), privateStateProvider: { get: async () => state, set: async (_k: string, x: any) => { state = x; } }, walletProvider: { balanceTx: onlyBalances(async (tx: any) => { log.push('wallet'); skew += o.wallet ?? 0; return { ...tx, balanced: true }; }) }, midnightProvider: { submitTx: async (f: any) => { log.push('sent'); return f.id; } } } as any, {
      journal: new MemoryJournalStore(), liveness: nodeLiveness(), waitMs: 30, pollMs: 2, holdUntold: true, releaseUnsent: (tx: unknown) => { released.push(tx); }, ...(o.line === undefined ? {} : { walletTurn: async (ask: () => Promise<any>) => { skew += o.line!; return ask(); } }),
      clock: { mono: () => performance.now() + skew, wall: now, sleep: async (ms: number) => { skew += ms; await sleep(0); } }, chain: { genesis: async () => 'g', observe: async (ids: string[]) => ({ time: new Date(now()), network: 'g', found: log.includes('sent') ? { txId: ids[0], status: 'SucceedEntirely', blockHeight: 1 } : null }) } as any,
      sdk: { createUnprovenCallTx: async () => ({ public: {}, private: { result: 1, nextPrivateState: { total: 1n }, unprovenTx: { id, ttl: now() + ttl + (o.ttlOff ?? 0) } } }), submitTxAsync: async (p: any, x: any) => { skew += o.proof ?? 0; return p.midnightProvider.submitTx(await p.walletProvider.balanceTx(x.unprovenTx)); }, inspect: (f: any) => { if (o.unreadable && !f.balanced) throw new Error('not yet'); return { txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }; } } as any,
    } as any);
    const r = await g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', args: ['yes'] } as any).then(() => 'ok', (e: any) => { assert.ok(e instanceof TooLateError && wasNotSent(e), String(e?.stack ?? e)); return 'too late'; });
    if (r === 'too late') assert.deepEqual([(await g.pending()).entries, released.length], [[], log.includes('wallet') ? 1 : 0], 'nothing is left of it, and what was booked is released'); return [r, ...log].join(', ');
  };
  const M = 60_000;
  for (const [what, o, is] of [
    ['all quick', {}, 'ok, wallet, sent'], ['a proof of 8 minutes', { proof: 8 * M }, 'ok, wallet, sent'], ['a proof of 9.5 minutes, no line', { proof: 9.5 * M }, 'too late'], ['a proof of 11 minutes', { proof: 11 * M }, 'too late'],
    ['10 minutes in the line', { line: 10 * M }, 'too late'], ['proof 5, line 4.5', { proof: 5 * M, line: 4.5 * M }, 'too late'], ['proof 4, line 4', { proof: 4 * M, line: 4 * M }, 'ok, wallet, sent'],
    ['the person approves after 9 minutes', { wallet: 9 * M }, 'ok, wallet, sent'], ['the person approves after 10 minutes', { wallet: 10 * M }, 'too late, wallet'], ['after 9 min 55 s', { wallet: 9 * M + 55_000 }, 'too late, wallet'],
    ['a short TTL of the app', { ttl: 30_000, proof: 20_000 }, 'ok, wallet, sent'], ['a short TTL of the app, a slow proof', { ttl: 30_000, proof: 25_000 }, 'too late'],
    ['another clock made the TTL', { ttlOff: -4 * 24 * 60 * M, config: 600, proof: 8 * M }, 'ok, wallet, sent'], ['another clock, and too slow', { ttlOff: -4 * 24 * 60 * M, config: 600, proof: 9.5 * M }, 'too late'], ['another clock and no setting: it cannot be told', { ttlOff: -4 * 24 * 60 * M, proof: 9.5 * M }, 'ok, wallet, sent'],
    ['a TTL that cannot be read before the wallet has it', { unreadable: true, proof: 9.5 * M }, 'ok, wallet, sent'],
  ] as const) assert.equal(await run(o), is, what);
  ok('I192: with too little of its TTL left (the proof, the line, the person) a transaction is neither asked for in the wallet nor sent, nothing is left of it and the coins are released; before that all goes as ever (16 cases)');
}
{ // I365: this device's clock is behind the chain's, and midnight-js sets the TTL by it
  const M = 60_000, run = async (o: { behind: number; proof?: number; blind?: boolean; made?: boolean }) => {
    let skew = 0, state: any = { total: 0n }; const log: string[] = [], real = () => Date.now() + skew, wall = () => real() - o.behind;
    const g = createGuardCore({ config: { ttlSeconds: 600 }, privateStateProvider: { get: async () => state, set: async (_k: string, x: any) => { state = x; } }, walletProvider: { balanceTx: onlyBalances(async (tx: any) => { log.push('wallet'); return tx; }) }, midnightProvider: { submitTx: async (f: any) => { log.push('sent'); return f.id; } } } as any, {
      journal: new MemoryJournalStore(), liveness: nodeLiveness(), waitMs: 30, pollMs: 2, clock: { mono: () => performance.now() + skew, wall, sleep: async (ms: number) => { skew += ms; await sleep(0); } },
      chain: { genesis: async () => 'g', identity: async () => ({ network: 'g', ...(o.blind ? {} : { time: new Date(real() - 5_000) }) }), observe: async (ids: string[]) => ({ time: new Date(real()), network: 'g', found: log.includes('sent') ? { txId: ids[0], status: 'SucceedEntirely', blockHeight: 1 } : null }) } as any,
      sdk: { createUnprovenCallTx: async (_p: any, x: any) => { log.push('built'); return x.made ?? { public: {}, private: { result: 1, nextPrivateState: { total: 1n }, unprovenTx: { id: 'ab0001', ttl: wall() + 600_000 } } }; }, submitTxAsync: async (p: any, x: any) => { skew += o.proof ?? 0; return p.midnightProvider.submitTx(await p.walletProvider.balanceTx(x.unprovenTx)); }, inspect: (f: any) => { if (o.made && !log.includes('wallet')) throw new Error('not yet'); return { txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }; } } as any,
    } as any);
    const e: any = await g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', args: ['yes'], ...(o.made ? { made: { public: {}, private: { result: 1, nextPrivateState: { total: 1n }, unprovenTx: { id: 'ab0001', ttl: wall() + 600_000 } } } } : {}) } as any).then(() => null, (x: any) => x);
    if (e) { assert.ok(wasNotSent(e)); assert.deepEqual((await g.pending()).entries, []); } return [e ? e.name : 'ok', ...log].join(', ');
  };
  for (const [what, o, is] of [
    ['20 minutes', { behind: 20 * M }, 'ClockBehindError'], ['9.5 of the 10', { behind: 9.5 * M }, 'ClockBehindError'], ['5 minutes, all quick', { behind: 5 * M }, 'ok, built, wallet, sent'], ['5 minutes and a proof of 5', { behind: 5 * M, proof: 5 * M }, 'ClockBehindError, built'],
    ['5 minutes and a proof of 11: that is too long on any clock', { behind: 5 * M, proof: 11 * M }, 'TooLateError, built'], ['right', { behind: 0 }, 'ok, built, wallet, sent'], ['20 minutes ahead', { behind: -20 * M }, 'ok, built, wallet, sent'], ['a reader that gives no time', { behind: 20 * M, blind: true }, 'ok, built, wallet, sent'],
    ['a transaction the wallet makes, 20 minutes', { behind: 20 * M, made: true }, 'ClockBehindError, built, wallet'],
  ] as const) assert.equal(await run(o), is, what);
  for (const lang of ['ko', 'en'] as const) { const r = adviceForError(new ClockBehindError(20 * M, -10 * M, 'wallet'), { lang, scope: 's', recover: async () => [], minutes: 12 } as any); assert.deepEqual([r.status, r.sendAgain, r.advice.code], ['not-sent', true, 'not-sent']); assert.equal(r.advice.text, SAY.clockBehind[lang].replace('{behind}', '20')); }
  ok('I365: a clock so far behind that the transaction would be past its TTL: nothing is built, proved or asked, and the sentence says that it is the clock; one that is behind by less goes');
}
{ // the reckoning itself
  let mono = 0, wall = 5_000_000; const clock = { mono: () => mono, wall: () => wall }, begin = async (ttl: number) => { const t = timed(clock, (x) => x, 600); await t.wallet({ ttl: wall + ttl }, async () => 'asked'); return t; };
  const asleep = await begin(600_000); wall += 595_000; assert.throws(() => asleep.check('hand-over'), TooLateError, 'the device slept: only one of its clocks went on');
  const set = await begin(600_000); wall -= 3_600_000; mono += 300_000; set.check('hand-over'); mono += 295_000; assert.throws(() => set.check('hand-over'), TooLateError, 'the clock was set back: the other one counts');
  const shorter = await begin(600_000); shorter.final(wall + 60_000); mono += 55_000; assert.throws(() => shorter.check('hand-over'), TooLateError, 'the wallet gave it a shorter TTL'); const longer = await begin(600_000); longer.final(wall + 9_000_000); mono += 595_000; assert.throws(() => longer.check('hand-over'), TooLateError, 'the calls in it still have the TTL they were made with');
  // its turn never comes: it ends when there is too little left, not when its turn would be, and it leaves the line
  const real = timed({ mono: () => performance.now(), wall: () => Date.now() }, (x) => x, 0.5), t0 = performance.now(); let left = false;
  await assert.rejects(real.wallet({ ttl: Date.now() + 500 }, async () => assert.fail('asked'), (_go, over) => { void over.then(() => { left = true; }); return Promise.race([new Promise<never>(() => {}), sleep(3_000) as Promise<never>]); }), TooLateError); const took = performance.now() - t0; assert.ok(took > 300 && took < 900 && left, `${took} ms`);
  ok('I192: reckoned by whichever clock went further (a device that slept, a clock that was set), by the shorter of two TTLs, and it ends in the line when its time is over');
}
for (const lang of ['ko', 'en'] as const) { // in the line of ./start: the request that would get its turn too late ends before, and says so; so do a deployment and a key change
  const p = await page({ ttlSeconds: 1, opts: { lang } }, (io) => new Contracts(io)), [a, b, c] = [await contract(p.s, addr(1)), await contract(p.s, addr(2)), await contract(p.s, addr(3))];
  const one = a.callTx.vote('yes'); await until(() => p.w.windows.length === 1, 'the first'); const two = b.callTx.vote('no'); await sleep(20); const t0 = performance.now(), late = [c.callTx.vote('yes'), p.s.deploy(SPEC)]; // (a window has 0.5 s, and 0.2 s must be left: the third one would have its turn after 1 s)
  for (const x of late) { const r = no(await x); assert.deepEqual([r.status, r.advice.code, r.sendAgain, r.advice.text], ['not-sent', 'not-sent', true, SAY.tooLate[lang]]); } const took = performance.now() - t0; assert.ok(took > 600 && took < 1_100, `${took} ms`); assert.notEqual(SAY.tooLate[lang], textOf('not-sent', lang));
  assert.equal(p.w.windows.length, 2, 'the wallet was never asked for them'); for (const x of p.w.windows) x(); for (const x of [one, two]) { const r = await x; if (!r.ok) assert.deepEqual([r.status, r.advice.text], ['not-sent', SAY.tooLate[lang]], 'answered after its TTL'); } await until(() => p.row().length === 0, 'no row is left'); p.s.stop();
  if (lang === 'en') ok('I192: in the line of all requests of the site: one that would have its turn too late ends before, with a sentence of its own, and the wallet is never asked');
}
void block; void edit;
console.log(`wallet late unit: ${n} ok`);
process.exit(0); // (requests to a wallet that never answers are still waiting)
