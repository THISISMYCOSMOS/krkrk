// I610: data of a contract that is on this device under another account of the wallet: join() says that, and no more; what this account itself lacks, or another id, another contract or a signing key alone, is not that.
// I612: a press on a contract whose private data a request (or the app) emptied says what join() says.
//   node test/otheraccount.unit.ts [part of a name]
import 'fake-indexeddb/auto';
import './virtual-clock.ts';
import './virtual-level.ts';
import assert from 'node:assert/strict';
import { rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BrowserLevel } from 'browser-level';
import { startCallGuard } from '../start/index.ts';
import { SAY, textOf } from '../start/advice.ts';
import { otherAccounts, underOther } from '../start/otheraccount.ts';
import { levelIn } from '../start/files.ts';
import { memoryLocks } from '../vault/index.ts';
import { nodeLiveness } from '../src/index.ts';
import { Device, Person, SPEC, SPEC2 } from './backup-first.fixture.ts';
import { ADDR, COIN, fakeChain, fakeFind, fakeProviders, fakeSdk, memoryWorld } from './start.fixture.ts';
import { World, textCode } from './situations.fixture.ts';

const only = process.argv[2]; const tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const B = 'c1'.repeat(32), LANGS = ['ko', 'en'] as const, text = (j: any) => { assert.ok(!j.ok); assert.equal(j.advice.code, 'state-missing'); return j.advice.text as string; };
const NOT = (s: string) => { for (const x of [COIN, COIN.slice(0, 8), 'voter', 'secret']) assert.ok(!s.includes(x), `it says "${x}"`); };

for (const lang of LANGS) test(`I610 another wallet on the same device, ${lang}: told that the data is under another account, not whose; back with the first one it opens; nothing is written`, async () => {
  const io = memoryWorld(), me = new Person(io), d = new Device(io), a = await me.open(d, { opts: { lang } }); await me.ready(a); assert.ok((await a.joinAsNew(SPEC, { votes: 0, secret: 's' })).ok); await a.stop();
  const d2 = await d.died(), b = await me.open(d2, { opts: { lang }, more: { coin: () => B } }), j: any = await b.join(SPEC); assert.equal(text(j), SAY.underOther[lang]); NOT(`${j.advice.text} ${j.error.message}`); assert.deepEqual((await b.vault.list()).entries, []);
  assert.equal(text(await b.join({ ...SPEC, privateStateId: 'other-id' })), textOf('state-missing', lang)); assert.equal(text(await b.join(SPEC2)), textOf('state-missing', lang));
  await b.vault.setSigningKey(SPEC2.contractAddress as any, { tag: 'schnorr', value: 'fe'.repeat(32) } as any); await b.stop();
  const c = await me.open(await d2.died(), { opts: { lang } }); assert.equal(text(await c.join(SPEC2)), textOf('state-missing', lang), 'a signing key alone is no private data'); assert.ok((await c.join(SPEC)).ok); await c.stop();
});
test('I610 what the first account removed is not there; joined as new, the second has its own, and what it removes itself is said as before', async () => {
  const io = memoryWorld(), me = new Person(io), d = new Device(io), a = await me.open(d); await me.ready(a); assert.ok((await a.joinAsNew(SPEC, { votes: 0, secret: 's' })).ok); assert.ok((await a.joinAsNew(SPEC2, { votes: 0, secret: 's' })).ok); await a.vault.forContract(SPEC2.contractAddress).remove(SPEC2.privateStateId!); await a.stop();
  const b = await me.open(await d.died(), { more: { coin: () => B } }); assert.equal(text(await b.join(SPEC2)), textOf('state-missing', 'en')); assert.ok((await b.joinAsNew(SPEC, { votes: 0, secret: 'b' })).ok); await b.vault.forContract(ADDR).remove(SPEC.privateStateId!); assert.ok([SAY.removedHere.en, SAY.removedThere.en].includes(text(await b.join(SPEC)) as any)); await b.stop();
});
const page = (coin: string, env: object, name = 'other-acc') => { const io = memoryWorld(), p = fakeProviders(io); p.walletProvider.getCoinPublicKey = () => coin; return startCallGuard({ backup: 'remind', providers: p, name, indexerUri: 'http://x.test/api', lang: 'en' }, { chain: fakeChain(io), sdk: fakeSdk(io), find: fakeFind(), liveness: nodeLiveness(), ...env } as any); };
test('I610 the same in the databases of a browser (IndexedDB)', async () => {
  const env = { locks: memoryLocks(), levelFactory: (db: string) => new BrowserLevel(db) }, a = await page(COIN, env); assert.ok((await a.joinAsNew(SPEC, { votes: 0, secret: 's' })).ok); await a.stop();
  const b = await page(B, env); assert.equal(text(await b.join(SPEC)), SAY.underOther.en); await b.stop(); // (what gives the names there is the factory)
  const here = (id: string) => otherAccounts('other-acc-call-guard@undeployed', id), no = async () => { throw new Error('the vault is not asked'); }; // as in a page: nobody gave a factory
  assert.equal(await here(B).has(SPEC, no), true); assert.equal(await here(COIN).has(SPEC, no), false, 'its own'); assert.equal(await here(B).has(SPEC2, no), false); assert.equal(await otherAccounts('nothing-here', B).has(SPEC, no), false); assert.ok(!(await indexedDB.databases()).some((x) => x.name!.includes('nothing-here')), 'looking makes none');
});
test('I610 in a folder that is open once at a time (Node), also while two joins look', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cg-i610-')), locks = memoryLocks(), env = { locks, levelFactory: (db: string) => levelIn(path.join(dir, db), locks) }; process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  const a = await page(COIN, env, 'other-node'); assert.ok((await a.joinAsNew(SPEC, { votes: 0, secret: 's' })).ok); await a.stop(); const b = await page(B, env, 'other-node'), [x, y] = await Promise.all([b.join(SPEC), b.join(SPEC2)]); assert.equal(text(x), SAY.underOther.en); assert.equal(text(y), textOf('state-missing', 'en')); await b.stop();
});
test('I610 where the names of the rows cannot be read, the ordinary sentence is said, and it is true of this account', async () => {
  assert.equal(underOther(null, SPEC, B), false); assert.match(textOf('state-missing', 'en'), /under this account/); assert.match(textOf('state-missing', 'ko'), /지금 계정으로/);
  assert.equal(underOther([`!private-states:${'0'.repeat(32)}!${ADDR}:voter`], SPEC, B), true); assert.equal(underOther([`!signing-keys:${'0'.repeat(32)}!${ADDR}`, 'x', `!private-states:${'0'.repeat(32)}!${ADDR}:voter2`], SPEC, B), false);
});

for (const by of ['a request that landed', 'the app'] as const) test(`I612 emptied by ${by}: callTx, batch and steps say what join() says, and never "restore your backup first"`, async () => {
  const w = new World(), p = await w.page(); w.code = await w.p.ready(p.s); const j = await p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); const c = j.contract; assert.ok((await c.callTx.reveal(1n)).ok);
  if (by === 'the app') await p.s.vault.forContract(SPEC.contractAddress).remove(SPEC.privateStateId!); else { p.f.nextState = () => null; assert.ok((await c.callTx.reveal(2n)).ok); }
  // as midnight-js-contracts 6.0.0 does in getStates() where nothing is stored
  p.f.nextState = (cur) => { if (cur === null || cur === undefined) throw Object.assign(new Error(`No private state found at private state ID '${SPEC.privateStateId}'`), { name: 'PrivateStateNotFoundError' }); return { ...cur, votes: cur.votes + 1 }; };
  const n = w.all().length, want = by === 'the app' ? 'removedHere' : 'requestEnded', of = await p.s.join(SPEC); assert.equal(textCode(text(of)), want); let last: any;
  for (const press of [() => c.callTx.reveal(3n), () => c.callTxWith({ requestId: 'x' }).reveal(3n), () => c.batch([{ circuit: 'reveal', args: [4n] }, { circuit: 'claimItem', args: [4n] }]), () => c.steps('s', { a: (k) => k.callTx.reveal(5n) })]) { last = await press(); assert.equal(textCode(text(last)), want); assert.equal(last.status, 'not-sent'); assert.equal(last.sendAgain, false); if (by === 'the app' && last.step === undefined) assert.equal(typeof last.acknowledge, 'function'); }
  assert.equal(w.all().length, n); if (by === 'the app') { const r: any = await c.callTx.reveal(6n); await r.acknowledge(); assert.ok((await c.callTx.reveal(6n)).ok, 'brought back by its "OK"'); } w.stop();
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); } catch (e: any) { console.log(`RED ${name}\n   ${process.env.TRACE ? e.stack : e.message}`); process.exitCode = 1; continue; } console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); }
process.exit();
