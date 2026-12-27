// I281: an account is the bytes of its key, and each network has its own stores: the names are made of both from the first day, so nothing is ever looked for under another spelling.
// I232: and wherever two accounts are compared, the bytes are. That every row of the situation table holds when the wallet writes the key in another way is in the cells [*.p-spell].
//   node test/spelling.unit.ts [part of a name]
import './virtual-level.ts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ShieldedCoinPublicKey } from '@midnightntwrk/wallet-sdk-address-format';
import { accountText, keyHex, sameAccount, sameScope } from '../src/core/account.ts';
import { bech32m, usual } from '../start/spelling.ts';
import { Browser } from './aside.fixture.ts';
import { fresh, join, state } from './backup-first.fixture.ts';
import { fakeProviders, memoryWorld } from './start.fixture.ts';
import { dirWorld, openNode } from './node.fixture.ts';
import { ACCOUNT, Fault, PLAIN, PayDevice, SPELLED, World, codeOf, joined, until, wait } from './situations.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const write = (hex: string, network: string) => ShieldedCoinPublicKey.codec.encode(network, new ShieldedCoinPublicKey(Buffer.from(hex, 'hex'))).asString();
test('every spelling of a key is that account, and no other key is', async () => {
  for (let i = 0; i < 300; i++) for (const n of ['mainnet', 'preprod', 'undeployed']) {
    const hex = randomBytes(32).toString('hex'), b = write(hex, n), other = randomBytes(32).toString('hex'), hrp = `mn_shield-cpk${n === 'mainnet' ? '' : `_${n}`}`; assert.equal(bech32m(hrp, hex), b); assert.equal(keyHex(b), hex);
    for (const s of [hex, hex.toUpperCase(), `0x${hex}`, b, b.toUpperCase()]) { assert.equal(sameAccount(s, hex), true); assert.ok(sameScope(s, b)); assert.equal(accountText(s), hex); assert.equal(sameScope(s, other), false); }
    assert.deepEqual(usual(hex, n), [hex, b]); assert.deepEqual(usual(b, n), [b, hex]);
  }
  for (const x of ['acct', '', 'ab'.repeat(31), 'mn_shield-cpk1zzz']) { assert.ok(sameScope(x, x)); assert.equal(sameScope(x, 'ab'.repeat(32)), false); assert.deepEqual(usual(x, 'preprod'), [x]); assert.equal(accountText(x), x); }
  assert.ok(sameScope(undefined, undefined)); assert.ok(!sameScope(undefined, ACCOUNT)); assert.ok(!sameScope(ACCOUNT, null));
});
test('one person, one key, one app, two networks: each has its own stores, backup and code, and neither is in the way of the other', async () => {
  const io = memoryWorld(), b = new Browser(io), on = (net: string) => { b.networkId = net; b.coin = write(ACCOUNT, net); };
  on('preview'); const s = await b.start(); await b.ready(s); const c = await fresh(s); assert.ok((await c.vote(1n)).ok); await s.close(); const shelf = b.shelf.data.size;
  on('preprod'); const t = await b.start(), j: any = await t.join({ contractAddress: 'a1'.repeat(32), privateStateId: 'voter', compiledContract: {} }); assert.equal(j.advice?.code, 'state-missing', 'nothing is here yet: not "another network"');
  await b.ready(t); const d = await fresh(t); for (const v of [1n, 2n]) assert.ok((await d.vote(v)).ok); assert.equal((await state(t)).votes, 2); assert.equal(b.shelf.data.size, shelf * 2, 'a backup of its own'); assert.notEqual(b.codes[0], b.codes[1]); await t.close();
  on('preview'); const u = await b.start(); assert.equal((await state(u)).votes, 1); assert.ok((await (await join(u)).vote(3n)).ok); assert.equal((await state(u)).votes, 2); await u.close();
  on('preprod'); const v = await b.start(); assert.equal((await state(v)).votes, 2); await v.close();
});
test('the same in Node: a folder for each network in the one dir', async () => {
  const at = mkdtempSync(path.join(tmpdir(), 'cg-nets-')), world = path.join(at, 'world'), dir = path.join(at, 'data'), on = (networkId: string) => { const providers = fakeProviders(dirWorld(world), {}, { networkId }); providers.walletProvider.getCoinPublicKey = () => write(ACCOUNT, networkId); return openNode({ world, dir }, { backup: 'remind', providers }); };
  try {
    for (const [net, votes] of [['preview', 1], ['preprod', 2]] as const) { const s = await on(net), c = await fresh(s); for (let i = 0; i < votes; i++) assert.ok((await c.vote(BigInt(i))).ok); await s.close(); }
    for (const [net, votes] of [['preview', 1], ['preprod', 2]] as const) { const s = await on(net); await join(s); assert.equal((await state(s)).votes, votes); await s.close(); } assert.deepEqual(readdirSync(dir).sort(), ['node-dapp-call-guard@preprod', 'node-dapp-call-guard@preview']);
  } finally { rmSync(at, { recursive: true, force: true }); }
});
test('the wallet writes its key in another way: the same stores, whatever was there before', async () => {
  const b = new Browser(memoryWorld()), all = [ACCOUNT, write(ACCOUNT, 'undeployed'), ACCOUNT.toUpperCase(), `0x${ACCOUNT}`, write(ACCOUNT, 'mainnet')]; let n = 0, code = '';
  for (const coin of all) { b.coin = coin; const s = await b.start(); if (!n) code = await b.ready(s); const c = n ? await join(s) : await fresh(s); assert.ok((await c.vote(BigInt(n))).ok, coin); assert.equal((await state(s)).votes, ++n, coin); assert.equal(s.vault.scope, ACCOUNT); await s.close(); }
  assert.ok(code); assert.equal((await indexedDB.databases()).filter((d) => d.name!.includes(b.name) && d.name!.endsWith('-journal')).length, 1);
});
test('a call without private state that is open under the other spelling is this account\'s: settled, told, in the backup, and not sent twice', async () => {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); await joined(p, true); const j = await p.s.join(PLAIN); assert.ok(j.ok); w.later(); assert.ok(!(await j.contract.callTx.reveal(1n)).ok); p.s.stop(); p.closed = true;
  const [e] = (await p.d.journal.list()).entries; await p.d.journal.put({ ...e, scope: SPELLED }); // as a guard by hand leaves it whose scope is what the wallet gives
  const q = await w.page(p.d); w.code = await w.p.ready(q.s).catch(() => w.code) ?? w.code; assert.ok(q.s.recovered.every((y) => y.advice.code !== 'other-account')); const k = await q.s.join(PLAIN); assert.ok(k.ok); const n = w.all().length, r: any = await k.contract.callTx.reveal(1n); assert.ok(!r.ok && !r.sendAgain, codeOf(r)); assert.equal(w.all().length, n, 'nothing new went');
  await q.s.setUpBackup(); await until('it is in the backup', () => w.p.shelf.data.size > 0); await wait(80); const b = await w.page(new PayDevice(w.bank)); w.disks.set(b.d, new Map()); assert.ok((await b.s.restoreBackup(null, w.code)).ok); const l = await b.s.join(PLAIN); assert.ok(l.ok); const s: any = await l.contract.callTx.reveal(1n); assert.ok(!s.ok && !s.sendAgain, codeOf(s)); assert.equal(w.all().length, n, 'nor on the other device'); w.stop();
});
test('a backup of another account stays another account\'s, in every spelling', async () => {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); await joined(p, true); const file = await p.s.makeBackup(); assert.ok(file.ok);
  for (const account of ['c1'.repeat(32), write('c1'.repeat(32), 'undeployed')]) { const f = new Fault(); f.account = account; const q = await w.page(new PayDevice(w.bank), { f, store: false }), r = await q.s.restoreBackup(file.file, w.code); assert.ok(!r.ok); assert.equal(r.advice.code, 'backup-other-account'); } w.stop();
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok I232 ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
process.exit();
