// I199: the wallet has another account now than when the page was opened (start/account.ts). The cells [b.*.p-account] of test/situations.unit.ts press every
// kind of request with a wallet whose two answers both change; here is what they do not show: an app that asked its wallet for its keys once (so that only
// StartOptions.wallet can tell), a wallet that says nothing, the sentence, and the places that are no request.
//   node test/account.unit.ts
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { MidnightBech32m, ShieldedAddress, ShieldedCoinPublicKey, ShieldedEncryptionPublicKey } from '@midnightntwrk/wallet-sdk-address-format';
import { AccountChangedError, accountNow, addressBegins, sameAccount, WalletSilentError } from '../start/account.ts';
import { ACTS, ACCOUNT, codeOf, sentence, SPEC, World } from './situations.fixture.ts';
import { X } from './situations.x.ts';

let passed = 0; const ok = (what: string) => { passed++; console.log(`ok ${what}`); }, OTHER = 'c1'.repeat(32), cell: any = { say() {}, also() {}, limit() {} };
const fixed = { env: { coin: () => ACCOUNT } }; // the keys the wallet gave when the page connected
async function start(a = ACTS[0], o: { env?: any; opts?: any; timing?: any } = {}) { const x = new X(a, cell); x.p = await x.w.page(undefined, { ...o, env: { ...fixed.env, ...o.env }, timing: { ...a.timing, ...o.timing } }); await x.w.p.ready(x.p.s); await a.prep(x.w, x.p, true); return x; }

{ // the words: the beginning of the address is the beginning of the address the wallet shows
  for (const network of ['mainnet', 'preprod', 'undeployed']) for (let i = 0; i < 20; i++) {
    const coin = randomBytes(32), whole = MidnightBech32m.encode(network, new ShieldedAddress(new ShieldedCoinPublicKey(coin), new ShieldedEncryptionPublicKey(randomBytes(32)))).asString(), key = ShieldedCoinPublicKey.codec.encode(network, new ShieldedCoinPublicKey(coin)).asString();
    for (const k of [coin.toString('hex'), key]) { const b = addressBegins(k, network); assert.ok(whole.startsWith(b) && b.length > 20, `${whole} ${b}`); } assert.equal(sameAccount(key, coin.toString('hex')), true);
  }
  assert.equal(addressBegins('some account', 'preprod'), 'some account'); ok('the sentence names the account as the wallet shows it');
}
for (const a of ACTS) { // the app's walletProvider keeps the old keys; the wallet itself says which account it has
  const x = await start(a); x.f.account = OTHER; const asked = x.p.d.life.steps.length, r = await x.press();
  assert.deepEqual([r.ok, r.status, r.advice.code, r.sendAgain], [false, 'not-sent', 'other-account', true], codeOf(r)); assert.ok(r.advice.text.includes(addressBegins(ACCOUNT, 'undeployed')), r.advice.text); assert.ok(!x.p.d.life.steps.slice(asked).includes('wallet asked'), 'no window was opened');
  // switched while the proof is made: no window is opened for it. While the window is open: it is approved, and does not go
  if (a.row !== 'pay') { let windows = 0; x.f.account = ACCOUNT; x.f.prove = { then: (f: any) => { x.f.account = OTHER; x.f.prove = undefined; return Promise.resolve().then(f); } }; x.f.window = { then: (f: any) => { windows++; return Promise.resolve().then(f); } }; const q = await x.press(); assert.equal(q.advice.code, 'other-account', codeOf(q)); assert.equal(windows, 0, 'the other account was asked to approve it'); x.f.window = undefined; }
  x.f.account = ACCOUNT; let open = 0; x.f.window = { then: (f: any) => { open++; x.f.account = OTHER; return Promise.resolve().then(f); } }; const w = await x.press(); assert.equal(w.advice.code, 'other-account', codeOf(w)); assert.equal(open, 1); assert.equal(w.sendAgain, true); assert.equal(x.sum(), 0);
  x.calm(); x.f.account = ACCOUNT; await x.follow(); x.w.stop();
}
ok('an app that keeps the keys it got first: the wallet itself is asked, before the state, before its window and before the hand-over');

{ // a wallet that says nothing about its account: a press is not held up by it for long, and nothing goes without an answer
  const x = await start(ACTS[0], { timing: { accountMs: 60 } }), w: any = x.p.s, all = () => x.w.all().length; let mode: 'never' | 'once' | 'throws' | 'locked' = 'never', n = 0;
  const y = await x.w.page(x.p.d, { ...fixed, timing: { accountMs: 60 }, opts: { wallet: { getShieldedAddresses: () => { n++; if (mode === 'never') return new Promise(() => {}); if (mode === 'throws') return Promise.reject(new Error('internal error')); if (mode === 'locked') return Promise.reject(Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' })); return n === 1 ? new Promise(() => {}) : Promise.resolve({ shieldedCoinPublicKey: ACCOUNT }); } } } }); void w;
  x.p = y; await ACTS[0].prep(x.w, y, false); const before = all();
  const r = await x.press(); assert.deepEqual([r.status, r.advice.code, r.sendAgain], ['not-sent', 'wallet-locked', true]); sentence(r.advice); assert.match(r.advice.text, /did not say which account/); assert.ok(r.error instanceof WalletSilentError);
  mode = 'throws'; const t = await x.press(); assert.deepEqual([t.status, t.sendAgain], ['not-sent', true], codeOf(t)); mode = 'locked'; const l = await x.press(); assert.deepEqual([l.status, l.advice.code, l.sendAgain], ['not-sent', 'wallet-locked', true]); assert.equal(all(), before, 'nothing went');
  mode = 'once'; n = 0; const q = await x.press(); assert.ok(q.ok, codeOf(q)); await x.end(); x.w.stop(); ok('no answer: a press begins all the same, and nothing is balanced or handed over without one');
}
{ // asked at most once in vain in one press; 'store' asks nobody
  let asks = 0, answer = true; const here = accountNow({ scope: ACCOUNT, networkId: 'undeployed', provider: { getCoinPublicKey: () => ACCOUNT }, wallet: { getShieldedAddresses: () => { asks++; return answer ? Promise.resolve({ shieldedCoinPublicKey: ACCOUNT }) : new Promise(() => {}); } }, ms: 40 });
  assert.equal(await here('store'), ACCOUNT); assert.equal(asks, 0); answer = false; const t = performance.now(); await here('start'); await here('start'); assert.ok(performance.now() - t < 75, 'waited twice'); assert.equal(asks, 1); await assert.rejects(here('hand-over'), WalletSilentError); answer = true; await here('hand-over'); await here('start'); assert.equal(asks, 4);
  // I252: it forgot the page, is connected again, and another account was picked: each of the three questions finds that out by itself, no later one has to
  for (const when of ['start', 'wallet', 'hand-over'] as const) for (const picked of [OTHER, ACCOUNT]) {
    let lost = true, n = 0; const again = accountNow({ scope: ACCOUNT, networkId: 'x', provider: { getCoinPublicKey: () => ACCOUNT }, connect: async () => { n++; lost = false; return true; }, wallet: { getShieldedAddresses: async () => { if (lost) throw Object.assign(new Error('No account is connected for this dApp. Please reconnect.'), { type: 'DAppConnectorAPIError', code: 'InternalError' }); return { shieldedCoinPublicKey: picked }; } } as any });
    if (picked === ACCOUNT) assert.equal(await again(when), ACCOUNT); else await assert.rejects(again(when), AccountChangedError, when); assert.equal(n, 1);
  }
  for (const k of ['', undefined, null]) await assert.rejects(accountNow({ scope: ACCOUNT, networkId: 'x', provider: { getCoinPublicKey: () => k } })('wallet'), WalletSilentError, 'no key is not another account');
  await assert.rejects(accountNow({ scope: ACCOUNT, networkId: 'x', provider: { getCoinPublicKey: () => OTHER } })('start'), AccountChangedError); assert.equal(await accountNow({ scope: ACCOUNT, networkId: 'x', provider: { getCoinPublicKey: () => ShieldedCoinPublicKey.codec.encode('x', new ShieldedCoinPublicKey(Buffer.from(ACCOUNT, 'hex'))).asString() } })('hand-over'), ACCOUNT, 'the same key written the other way');
  ok('one question in vain a press, and none for the store');
}
{ // what is no request: joining, moving in, the app's own transactions; and what was under way for the old account ends there
  const w = new World(), p = await w.page(undefined, fixed); p.f.account = OTHER; for (const j of [await p.s.join(SPEC), await p.s.joinAsNew(SPEC, { votes: 0, secret: 's' })]) { assert.ok(!j.ok); assert.equal(j.advice.code, 'other-account'); } p.f.account = ACCOUNT;
  const j = await p.s.join(SPEC, { adopt: async () => { p.f.account = OTHER; return { state: { votes: 9, secret: 'of the other account' }, signingKey: null, journal: null }; } }); assert.ok(!j.ok); assert.equal(j.advice.code, 'other-account', 'switched while the app read its old store'); assert.equal((await p.s.vault.list()).entries.length, 0);
  await assert.rejects(async () => p.s.providers.walletProvider.balanceTx({}), AccountChangedError); w.stop();
  const x = await start(); x.w.waitMs = 60; await x.cut('after'); x.p = await x.w.again(x.p, fixed); x.f.account = OTHER; await x.p.s.recover(); await x.end(); x.w.stop(); ok('joining, moving in and the app\'s own transactions are stopped too; what is under way is settled for its own account');
}
console.log(`account: ${passed} ok`); process.exit(0);
