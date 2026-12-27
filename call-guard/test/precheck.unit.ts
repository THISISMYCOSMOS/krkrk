// I173: startCallGuard({ wallet }): what is certain to fail is said before the proof, and only that. The wallet's answers here have the shapes of
// the official connector (@midnightntwrk/dapp-connector-api 4.1.0) and of Lace 2.5.3 on a devnet (test/lace/real/).
//   node test/precheck.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { SAY, textOf, type AdviceCode } from '../start/advice.ts';
import type { CallOutcome, StartSession } from '../start/index.ts';
import { precheck, PrecheckError, PRECHECK_MS, ZERO_MS, zeroDust, type PrecheckStop, type WalletToAsk } from '../start/precheck.ts';
import { wasNotSent } from '../src/browser.ts';
import { ADDR, type Hooks } from './start.fixture.ts';
import { Device, SPEC, block, edit, landed, memoryWorld, sdkOf, sent } from './deploy.fixture.ts';

let n = 0; const ok = (what: string) => { n++; console.log(`ok ${what}`); };
const NET = 'undeployed', never = new Promise<never>(() => {});
const apiError = (code: string, reason = 'x') => Object.assign(new Error(reason), { type: 'DAppConnectorAPIError', code, reason });
const good = { getConnectionStatus: async () => ({ status: 'connected', networkId: NET }), getDustBalance: async () => ({ balance: 5n, cap: 10n }) };
const says = async (w: unknown, o: { networkId?: string; indexerUri?: string; fetch?: any; ms?: number } = {}) => { const x = await precheck({ wallet: w as WalletToAsk, networkId: NET, ...o }); assert.ok(x === null || (x instanceof PrecheckError && wasNotSent(x))); return x?.stop ?? null; };

{ // what stops a request, and all that does not
  const st = (x: unknown) => ({ ...good, getConnectionStatus: async () => x }), dust = (x: unknown) => ({ ...good, getDustBalance: async () => x });
  const stops: [string, unknown, PrecheckStop][] = [
    ['disconnected', st({ status: 'disconnected' }), 'disconnected'], ['the balance says the connection was lost', { ...good, getDustBalance: async () => { throw apiError('Disconnected'); } }, 'disconnected'],
    ['the status says the connection was lost', { ...good, getConnectionStatus: async () => { throw apiError('Disconnected'); } }, 'disconnected'],
    ['locked, as Lace 2.5.3 says it', { ...good, getDustBalance: async () => { throw apiError('Rejected', 'Wallet is locked'); } }, 'locked'],
    ['another network', st({ status: 'connected', networkId: 'preview' }), 'network'], ['no DUST, none to come', dust({ balance: 0n, cap: 0n }), 'no-dust'], ['the same as numbers', dust({ balance: 0, cap: 0 }), 'no-dust'],
    ['only getDustBalance', { getDustBalance: async () => ({ balance: 0n, cap: 0n }) }, 'no-dust'], ['disconnected goes first', { ...dust({ balance: 0n, cap: 0n }), getConnectionStatus: async () => ({ status: 'disconnected' }) }, 'disconnected'],
  ];
  for (const [what, w, stop] of stops) assert.equal(await says(w), stop, what);
  const goes: [string, unknown][] = [
    ['all well', good], ['DUST that grows', dust({ balance: 0n, cap: 5n })], ['DUST at its end', dust({ balance: 5n, cap: 0n })], ['no cap said', dust({ balance: 0n })], ['no balance said', dust({ cap: 0n })], ['balance as text', dust({ balance: '0', cap: '0' })],
    ['nothing', dust(undefined)], ['null', dust(null)], ['a bare number', dust(0)], ['status unknown', st({ status: 'syncing' })], ['status undefined', st(undefined)], ['no network said', st({ status: 'connected' })], ['an empty network', st({ status: 'connected', networkId: ' ' })],
    ['the network in capitals', st({ status: 'connected', networkId: ' Undeployed ' })], ['no methods', {}], ['every error but one', { getConnectionStatus: async () => { throw apiError('InternalError'); }, getDustBalance: async () => { throw apiError('Rejected', 'User rejected'); } }],
    ['throws at once', { getConnectionStatus: () => { throw new Error('x'); }, getDustBalance: () => { throw 0; } }], ['not a promise', { getConnectionStatus: () => ({ status: 'disconnected' }), getDustBalance: () => 0 }],
    ['an error that only looks like it', { ...good, getDustBalance: async () => { throw new Error('Disconnected'); } }],
  ];
  for (const [what, w] of goes) assert.equal(await says(w), null, what);
  const self = { bal: 0n, async getDustBalance() { return { balance: this.bal, cap: this.bal }; } }; assert.equal(await says(self), 'no-dust', 'asked on the wallet itself');
  ok(`${stops.length} answers that prove it stop the request; ${goes.length} that leave a doubt do not`);
}
{ // the indexer, as this page reaches it
  const uri = 'http://indexer.test/graphql', down = async () => { throw new TypeError('Failed to fetch'); }; const asked: unknown[] = [];
  assert.equal(await says(good, { indexerUri: uri, fetch: async (...a: unknown[]) => { asked.push(a); return { ok: false, status: 503 }; } }), null, 'an answer is an answer'); assert.deepEqual([(asked[0] as any)[0], (asked[0] as any)[1].method, asked.length], [uri, 'POST', 1]);
  assert.equal(await says(good, { indexerUri: uri, fetch: down }), 'indexer'); assert.equal(await says(good, { indexerUri: uri, fetch: () => never }), null); assert.equal(await says(good, { fetch: down }), null, 'no address, not asked');
  assert.equal(await says({ ...good, getDustBalance: async () => ({ balance: 0n, cap: 0n }) }, { indexerUri: uri, fetch: down }), 'no-dust', 'one reason, the wallet\'s first');
  ok('the indexer: only an address this page cannot reach stops the request; any answer, or none in time, does not');
}
{ // half a second at most, whatever does not answer
  const mute = { getConnectionStatus: () => never, getDustBalance: () => never }, took: number[] = [];
  for (const w of [mute, { ...good, getDustBalance: () => never }, { ...good, getConnectionStatus: () => never }]) { const t0 = performance.now(); assert.equal(await says(w, { indexerUri: 'http://x', fetch: () => never }), null); took.push(performance.now() - t0); }
  assert.ok(took.every((t) => t >= PRECHECK_MS - 5 && t < PRECHECK_MS + 100), `${took}`); assert.equal(PRECHECK_MS, 500);
  const t0 = performance.now(); for (let i = 0; i < 100; i++) await says(good); assert.ok(performance.now() - t0 < 200, 'no wait of its own'); assert.equal(await says({ getConnectionStatus: () => never, getDustBalance: async () => ({ balance: 0n, cap: 0n }) }, { ms: 20 }), 'no-dust', 'what is known counts, also when another question stays open');
  ok(`a wallet that does not answer: ${took.map((t) => t.toFixed(0)).join(', ')} ms, and the request goes on; one that answers: no wait`);
}

{ // "0 DUST" may be a wallet that does not know yet: it stops a press, never for good
  let t = 0; const z = zeroDust(ZERO_MS, () => t), press = (s: number) => { t = s * 1000; return z.stops(); };
  assert.deepEqual([press(0), press(10), press(29), press(30), press(31), press(60), press(61)], [true, true, true, false, true, true, false], 'once it has said so for 30 s, one press goes on to the wallet; then again');
  z.some(); assert.deepEqual([press(62), press(91), press(92)], [true, true, false], 'some DUST in between: from the start');
  press(100); z.some(); assert.equal(press(131), true, 'also while the 30 s ran'); z.some(); z.went(); assert.equal(press(200), true, 'a request that went while there was some says nothing of its 0'); assert.equal(press(231), false); z.went(); assert.deepEqual([press(232), press(9_999)], [false, false], 'one went to the node although the wallet said 0: not believed any more');
  const said = async (x: unknown, dust: any) => (await precheck({ wallet: { getDustBalance: async () => x } as any, networkId: NET, dust }))?.stop ?? null, log: string[] = [], dust = { stops: () => { log.push('0'); return false; }, some: () => { log.push('some'); } };
  assert.deepEqual([await said({ balance: 0n, cap: 0n }, dust), await said({ balance: 0n, cap: 3n }, dust), await said({ balance: 3n, cap: 3n }, dust), await said(undefined, dust), await said({ cap: 0n }, dust)], [null, null, null, null, null]); assert.deepEqual(log, ['0', 'some', 'some'], 'no word about it is not "some"');
  ok('0 DUST stops a press, but not for good: said for 30 s, the next press goes on and the wallet decides; if that one went to the node, its 0 is not believed any more');
}

// ---- through startCallGuard
const T = { waitMs: 40, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 };
const no = (r: { ok: boolean }) => { assert.equal(r.ok, false, JSON.stringify(r)); return r as Extract<CallOutcome, { ok: false }>; };
const WHY: Record<Exclude<PrecheckStop, 'indexer'>, { w: WalletToAsk; code: AdviceCode; text: (l: 'ko' | 'en') => string }> = {
  disconnected: { w: { ...good, getConnectionStatus: async () => ({ status: 'disconnected' }) }, code: 'wallet-disconnected', text: (l) => textOf('wallet-disconnected', l) },
  locked: { w: { ...good, getDustBalance: async () => { throw apiError('Rejected', 'Wallet is locked'); } }, code: 'wallet-locked', text: (l) => SAY.lockedNotSent[l] },
  'no-dust': { w: { ...good, getDustBalance: async () => ({ balance: 0n, cap: 0n }) }, code: 'not-enough-funds', text: (l) => SAY.noDustNow[l] },
  network: { w: { ...good, getConnectionStatus: async () => ({ status: 'connected', networkId: 'preview' }) }, code: 'other-network', text: (l) => SAY.walletNetwork[l].replaceAll('{network}', NET) },
};
/** hooks and an SDK that count: builds, proofs, windows. */
const counting = (io: ReturnType<typeof memoryWorld>) => { const c = { built: 0, proved: 0, asked: 0 }, h: Hooks = { asked: () => { c.asked++; } }, sdk: any = sdkOf(io, h); return { c, h, sdk: { ...sdk, createUnprovenCallTx: (...a: unknown[]) => { c.built++; return sdk.createUnprovenCallTx(...a); }, submitTxAsync: (...a: unknown[]) => { c.proved++; return sdk.submitTxAsync(...a); } } }; };
const contract = async (s: StartSession) => { const j = await s.joinAsNew({ ...SPEC, contractAddress: ADDR }, { count: 0 }); assert.ok(j.ok, JSON.stringify(j)); return j.contract; };
for (const [stop, x] of Object.entries(WHY)) for (const lang of ['ko', 'en'] as const) {
  const io = memoryWorld(), d = new Device(io), { c, h, sdk } = counting(io), wallet: any = { ...x.w }, s = await d.open(h, { timing: T, sdk, opts: { lang, wallet } }), k = await contract(s);
  for (const r of [no(await k.callTx.vote('yes')), no(await k.callTx.vote('yes')), no(await s.deploy(SPEC))]) { assert.deepEqual([r.status, r.advice.kind, r.advice.code, r.sendAgain, r.advice.text, wasNotSent(r.error)], ['not-sent', 'show', x.code, true, x.text(lang), true], stop); }
  assert.deepEqual([c, (await s.guard.pending()).entries, d.deploys.m.size, d.made.length, sent(io)], [{ built: 0, proved: 0, asked: 0 }, [], 0, 0, []], `${stop}: nothing was made`);
  Object.assign(wallet, good); assert.ok((await k.callTx.vote('yes')).ok, 'put right, the next press goes'); assert.deepEqual([c.proved, c.asked, landed(io).length], [1, 1, 1]); s.stop();
}
ok('disconnected, no DUST, another network, in two languages: a call (twice) and a deployment end "not sent" with nothing built, proved, asked or written; put right, the same press goes');
{ // a wallet that says 0 and pays all the same (it was still synchronising, somebody else pays): no dead end
  const io = memoryWorld(), d = new Device(io), { c, h, sdk } = counting(io), s = await d.open(h, { timing: { ...T, zeroMs: 60 }, sdk, opts: { wallet: WHY['no-dust'].w } }), k = await contract(s); assert.equal(no(await k.callTx.vote('yes')).advice.text, SAY.noDustNow.en); assert.equal(c.built, 0);
  await new Promise((r) => setTimeout(r, 70)); assert.ok((await k.callTx.vote('yes')).ok, 'the wallet decides'); assert.ok((await k.callTx.vote('no')).ok, 'and is not asked about it any more'); assert.ok((await s.deploy(SPEC)).ok); s.stop();
  ok('a wallet that says 0 DUST and pays all the same: stopped at first, then it goes, and so does everything after it');
}
{ // while an earlier request is open there, this press may be the one that ends it: not stopped
  const io = memoryWorld(), d = new Device(io), { h, sdk } = counting(io), wallet: any = { ...good }, s = await d.open(h, { timing: T, sdk, opts: { wallet } }), k = await contract(s);
  edit(io, (w) => { w.landOnSubmit = false; }); assert.equal(no(await k.callTx.vote('yes')).advice.code, 'checking'); Object.assign(wallet, WHY['no-dust'].w); block(io);
  const r = no(await k.callTx.vote('yes')); assert.deepEqual([r.status, r.advice.code], ['already-done', 'saved']); assert.equal(no(await k.callTx.vote('no')).advice.code, 'not-enough-funds', 'nothing is open any more'); assert.equal(sent(io).length, 1); s.stop();
  ok('an earlier request open there: the press is not stopped for DUST, it says that one went through; the next one is');
}
{ // left out, or a wallet that says nothing certain: as before
  const io = memoryWorld(), d = new Device(io), { c, h, sdk } = counting(io), s = await d.open(h, { timing: T, sdk }), k = await contract(s); assert.ok((await k.callTx.vote('yes')).ok); s.stop();
  const t = await d.open(h, { timing: T, sdk, opts: { wallet: { getConnectionStatus: async () => { throw apiError('Rejected', 'x'); }, getDustBalance: async () => { throw apiError('InternalError'); } } } }), j = await t.join({ ...SPEC, contractAddress: ADDR }); assert.ok(j.ok); assert.ok((await j.contract.callTx.vote('yes')).ok); assert.deepEqual([c.proved, landed(io).length], [2, 2]); t.stop();
  ok('no wallet given, or one that gives no certain answer: the request goes as before');
}
{ // the indexer and the proof server, each by its name, before any wallet window
  const real = globalThis.fetch; let up = true; globalThis.fetch = (async () => { if (up) throw new Error('not in this test'); throw new TypeError('fetch failed'); }) as any;
  try {
    const io = memoryWorld(), d = new Device(io), { c, h, sdk } = counting(io), s = await d.open(h, { timing: T, sdk, chain: undefined, opts: { wallet: good } }), k = await contract(s); up = false;
    const r = no(await k.callTx.vote('yes')); assert.deepEqual([r.status, r.advice.code, r.sendAgain, r.advice.text, c], ['not-sent', 'network-down', true, SAY.indexerDown.en, { built: 0, proved: 0, asked: 0 }]); s.stop();
  } finally { globalThis.fetch = real; }
  for (const lang of ['ko', 'en'] as const) {
    const io = memoryWorld(), d = new Device(io), { c, h, sdk } = counting(io); let off = true;
    const failing = { ...sdk, submitTxAsync: async (...a: any[]) => { if (off) throw Object.assign(new Error('proveTx rejected the transaction', { cause: new Error(lang === 'ko' ? "Error: 'check' returned an error: ProofServerError: Proof Server request failed: url=\"http://localhost:6300/check\"" /* as Chrome gave it */ : 'TypeError: fetch failed') }), { name: 'ProviderFailedError', method: 'proveTx' }); return sdk.submitTxAsync(...a); } };
    const s = await d.open(h, { timing: T, sdk: failing, opts: { lang, wallet: good } }), k = await contract(s), r = no(await k.callTx.vote('yes'));
    assert.deepEqual([r.status, r.advice.code, r.sendAgain, r.advice.text, c.asked, (await s.guard.pending()).entries], ['not-sent', 'network-down', true, SAY.proverDown[lang], 0, []]); off = false; assert.ok((await k.callTx.vote('yes')).ok); s.stop();
  }
  ok('the indexer cannot be reached: said before the proof; the proof server cannot: said when the proof fails, before any wallet window');
}
console.log(`precheck unit: ${n} ok`);
