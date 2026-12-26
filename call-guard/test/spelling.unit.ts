// I232: one account, however the wallet writes its key (src/core/account.ts, start/spelling.ts). That every row of the situation table holds under it is in
// the cells [*.p-spell]; here is what they do not show: the spellings themselves, what the look into the store reads and leaves, which spelling is taken
// when an older version has begun anew under the second one, what is open there, a device that comes from 0.1.1-rc5, and the bare guard.
//   node test/spelling.unit.ts [part of a name]
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { MemoryLevel } from 'memory-level';
import { ShieldedCoinPublicKey } from '@midnightntwrk/wallet-sdk-address-format';
import { accountText, keyHex, sameAccount, sameScope } from '../src/core/account.ts';
import { DATA, NOTHING, OPENED, RECORDS, accountHere, bech32m, heldIn, spellings, usual } from '../start/spelling.ts';
import { ACCOUNT, ACTS, DEPLOY, Fault, GENESIS, PLAIN, PayDevice, SPEC, SPELLED, World, block, codeOf, joined, rawVault, spelled, until, wait, type Page } from './situations.fixture.ts';
import { createVault, memoryLocks } from '../vault/index.ts';
import { PW, pageLiveness } from './deploy.fixture.ts';
import { fakeProviders } from './start.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const write = (hex: string, network: string) => ShieldedCoinPublicKey.codec.encode(network, new ShieldedCoinPublicKey(Buffer.from(hex, 'hex'))).asString();
const stateOf = (p: Page) => rawVault(p.s.vault).forContract(SPEC.contractAddress).get(SPEC.privateStateId!) as Promise<any>;
const rowsOf = async (l: any) => { if (l.status !== 'open') await l.open(); const r: string[] = []; for await (const k of l.keys()) r.push(k); return r.sort(); };

/** What a version before this rule made when the wallet gave the second spelling: a store beside the first one. */
const olderVault = (w: World, d: PayDevice) => createVault({ name: 'unit-dapp-call-guard', accountId: SPELLED, password: () => PW, networkId: 'undeployed', chain: { genesis: async () => GENESIS } as any, levelFactory: () => d.level as any, locks: memoryLocks(), signingKeys: 'include', copies: w.copies(d) } as any);

test('every spelling of a key is that account, and no other key is', async () => {
  for (let i = 0; i < 300; i++) for (const n of ['mainnet', 'preprod', 'undeployed']) {
    const hex = randomBytes(32).toString('hex'), b = write(hex, n), other = randomBytes(32).toString('hex'), hrp = `mn_shield-cpk${n === 'mainnet' ? '' : `_${n}`}`; assert.equal(bech32m(hrp, hex), b); assert.equal(keyHex(b), hex);
    for (const s of [hex, hex.toUpperCase(), `0x${hex}`, b, b.toUpperCase()]) { assert.equal(sameAccount(s, hex), true); assert.ok(sameScope(s, b)); assert.equal(accountText(s), hex); assert.ok(spellings(hex, n).includes(s), s); assert.equal(sameScope(s, other), false); assert.equal(spellings(s, n)[0], s); }
    assert.deepEqual(usual(hex, n), [hex, b]); assert.deepEqual(usual(b, n), [b, hex]);
  }
  for (const x of ['acct', '', 'ab'.repeat(31), 'mn_shield-cpk1zzz']) { assert.ok(sameScope(x, x)); assert.equal(sameScope(x, 'ab'.repeat(32)), false); assert.deepEqual(spellings(x, 'preprod'), [x]); assert.equal(accountText(x), x); }
  assert.ok(sameScope(undefined, undefined)); assert.ok(!sameScope(undefined, ACCOUNT)); assert.ok(!sameScope(ACCOUNT, null));
});
test('the look into the store reads names, writes nothing, and says what an account has', async () => {
  const w = new World(), p = await w.page(), look = async () => (await heldIn('unit-dapp-call-guard', () => p.d.level))(ACCOUNT); assert.equal(await look(), OPENED); await wait(20); const before = await rowsOf(p.d.level);
  assert.equal((await heldIn('unit-dapp-call-guard', () => p.d.level))(SPELLED), NOTHING); assert.deepEqual(await rowsOf(p.d.level), before, 'nothing is written'); await w.p.ready(p.s); assert.equal(await look(), RECORDS); await joined(p, true); assert.equal(await look(), DATA); w.stop();
  const e = new MemoryLevel(); assert.equal((await heldIn('x', () => e))(ACCOUNT), NOTHING); assert.deepEqual(await rowsOf(e), []); assert.equal(await accountHere(SPELLED, 'undeployed', { dbName: 'x', levelFactory: () => e, open: async () => { throw new Error('nobody was here: not asked'); } }), SPELLED);
  await assert.rejects(accountHere(ACCOUNT, 'undeployed', { dbName: 'x', levelFactory: () => { throw new Error('no disk'); }, open: async () => [] }), /no disk/, 'a store that cannot be read is no empty one');
});
test('an older version began anew under the second spelling: what the wallet says today is used, and nothing is lost', async () => {
  const w = new World(), a = await w.page(); await joined(a, true); a.s.stop(); a.closed = true; const { d } = a; // the older version opens the store with the text it is given
  const v = await olderVault(w, d);
  assert.ok(v.scope === SPELLED); await v.create(SPEC.contractAddress, SPEC.privateStateId!, { votes: 7, secret: 'begun anew' }); const b = await w.page(d, { f: spelled() }); assert.equal(b.s.vault.scope, SPELLED); assert.equal((await stateOf(b)).votes, 7); b.s.stop();
  const c = await w.page(d); assert.equal(c.s.vault.scope, ACCOUNT); assert.equal((await stateOf(c)).secret, 's'); w.stop();
});
test('a deployment under way is all there is under the first spelling: it is followed there, and its key is kept', async () => {
  const w = new World(), x = ACTS.find((a) => a.row === 'deploy')!, p = await w.page(undefined, { opts: { backup: 'remind' } }); w.later(); const r = await p.s.deploy({ ...DEPLOY, privateStateId: 'owner1' }); assert.ok(!r.ok); p.s.stop(); p.closed = true; block(w.io); await (await olderVault(w, p.d)).record('code', () => ({ v: 1 }) as any);
  const q = await w.page(p.d, { f: spelled(), opts: { backup: 'remind' } }); assert.equal(q.s.vault.scope, ACCOUNT); assert.ok(q.s.recovered.some((y) => y.advice.code === 'deployed'), JSON.stringify(q.s.recovered.map((y) => y.advice.code))); await x.kept(w, q); w.stop();
});
test('a call without private state that is open under the other spelling is this account\'s: settled, told, in the backup, and not sent twice', async () => {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); await joined(p, true); const j = await p.s.join(PLAIN); assert.ok(j.ok); w.later(); assert.ok(!(await j.contract.callTx.reveal(1n)).ok); p.s.stop(); p.closed = true;
  const [e] = (await p.d.journal.list()).entries; await p.d.journal.put({ ...e, scope: SPELLED }); // as an older version left it that ran while the wallet wrote the key so
  const q = await w.page(p.d); w.code = await w.p.ready(q.s).catch(() => w.code) ?? w.code; assert.ok(q.s.recovered.every((y) => y.advice.code !== 'other-account')); const k = await q.s.join(PLAIN); assert.ok(k.ok); const n = w.all().length, r: any = await k.contract.callTx.reveal(1n); assert.ok(!r.ok && !r.sendAgain, codeOf(r)); assert.equal(w.all().length, n, 'nothing new went');
  await q.s.setUpBackup(); await until('it is in the backup', () => w.p.shelf.data.size > 0); await wait(80); const b = await w.page(new PayDevice(w.bank)); w.disks.set(b.d, new Map()); assert.ok((await b.s.restoreBackup(null, w.code)).ok); const l = await b.s.join(PLAIN); assert.ok(l.ok); const s: any = await l.contract.callTx.reveal(1n); assert.ok(!s.ok && !s.sendAgain, codeOf(s)); assert.equal(w.all().length, n, 'nor on the other device'); w.stop();
});
test('from 0.1.1-rc5, with a call under way, and the wallet writes the key in another way since', async () => {
  const { rc5 } = await import('./rc5.ts'), old = await rc5<typeof import('../start/index.ts')>('start/index.ts'), w = new World(), d = w.d, f = new Fault(), providers = fakeProviders(w.io, w.hooksOf(d, f)), submit = providers.midnightProvider.submitTx; let dead = false;
  providers.midnightProvider.submitTx = async (tx: any) => { const id = await submit(tx); if (dead) { d.life.dead = true; throw new Error('killed'); } return id; };
  const s = await old.startCallGuard({ providers, name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' }, { journal: d.journal, deployJournal: d.deploys, liveness: pageLiveness(d.locks), locks: d.locks, levelFactory: () => d.level, password: () => PW, ...w.env(d, f, w.hooksOf(d, f)), timing: { waitMs: 300, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 } } as any);
  const j: any = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); dead = true; void j.contract.callTx.reveal(1n); await until('it is on the chain', () => w.all().length === 1); await wait(10); s.stop(); const next = await d.died(); w.disks.set(next, w.disks.get(d) ?? new Map());
  const p = await w.page(next, { f: spelled() }); assert.deepEqual(p.s.recovered.map((r) => r.advice.code), ['saved']); await joined(p, false); assert.deepEqual(await stateOf(p), { votes: 1, secret: 's' }); w.stop();
});
test('a backup of another account stays another account\'s, in every spelling', async () => {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); await joined(p, true); const file = await p.s.makeBackup(); assert.ok(file.ok);
  for (const account of ['c1'.repeat(32), write('c1'.repeat(32), 'undeployed')]) { const f = new Fault(); f.account = account; const q = await w.page(new PayDevice(w.bank), { f, store: false }), r = await q.s.restoreBackup(file.file, w.code); assert.ok(!r.ok); assert.equal(r.advice.code, 'backup-other-account'); } w.stop();
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok I232 ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
process.exit();
