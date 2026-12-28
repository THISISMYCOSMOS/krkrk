// I347: this device's store has the contract, or does not, and the store of the app before (join({ adopt })) was never looked at: a restore, a key replacement or a
// backup came first. Nothing of the old store is passed over without a word, and no sentence sends the person to another device for what lies on this one.
// And a backup file the app made with the pieces, under a password of its own, is opened by that password.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Device, chainOf, memoryWorld } from './deploy.fixture.ts';
import { Contracts, nameOf } from './authority.fixture.ts';
import { ADDR } from './start.fixture.ts';
import { OF, oldApp } from './oldapp.fixture.ts';
import { exportBackup, fromVault } from '../portable/index.ts';

let red = 0; const scene = async (run: () => Promise<void>) => { try { await run(); } catch (e) { red++; console.log(`RED ${String((e as Error).stack).split('\n').filter((l) => l.trim()).slice(0, 14).join('\n    ')}`); } };
let n = 0; const ok = (what: string) => { n++; console.log(`ok  ${what}`); };
const votes = async (s: any) => (await s.vault.forContract(ADDR).get('voter'))?.votes, keyOf_ = async (s: any) => nameOf(await s.vault.getSigningKey(ADDR));

await scene(async () => {
  const io = memoryWorld(), o = oldApp(io), chain = new Contracts(io); chain.at.set(ADDR, { key: nameOf(o.key), counter: 0n }); const s: any = await new Device(io).open({}, { authority: chain.tools() } as any), spec = { contractAddress: ADDR, compiledContract: {} } as any;
  const r = await s.replaceAuthority(spec); assert.equal(r.ok, false); assert.equal(r.advice.code, 'authority-elsewhere'); assert.match(r.advice.text, /open it first|먼저 열고/); assert.match(String(r.error), /adopt/); assert.equal(chain.now(ADDR).key, nameOf(o.key));
  assert.ok((await s.join(OF, { adopt: o.adopt })).ok); assert.ok((await s.replaceAuthority(spec)).ok); s.stop(); ok('replaceAuthority() before the first join says to open the contract first, and works after it');
});

for (const which of ['here', 'old'] as const) await scene(async () => {
  const io = memoryWorld(), a: any = await new Device(io).open(), j = await a.joinAsNew(OF, { votes: 0, secret: 's' }); await j.contract.callTx.vote(1n); const b = await a.makeBackup(); a.stop();
  const o = oldApp(io); await o.call('vote', [2n]); await o.call('vote', [3n]); const chain = new Contracts(io); chain.at.set(ADDR, { key: nameOf(o.key), counter: 0n });
  const d = new Device(io), s: any = await d.open({}, { authority: chain.tools() } as any); assert.ok((await s.restoreBackup(b.file, b.code)).ok); const k = await s.join(OF, { adopt: o.adopt });
  assert.equal(k.ok, false, 'the old store was passed over without a word'); assert.equal(k.advice.code, 'changed-elsewhere'); assert.equal(await votes(s), 1);
  const c = await k.choose(which); assert.ok(c.ok, c.advice?.text); assert.equal(await votes(s), which === 'old' ? 2 : 1); assert.equal(await keyOf_(s), nameOf(o.key), 'the key the contract takes'); s.stop();
  const again: any = await (await d.died()).open({}, { authority: chain.tools() } as any); assert.ok((await again.join(OF, { adopt: o.adopt })).ok, 'asked once'); assert.equal(await votes(again), which === 'old' ? 2 : 1); again.stop();
  ok(`restored before the first join({ adopt }): the two are shown, the person says '${which}', once`);
});

await scene(async () => {
  const io = memoryWorld(), a: any = await new Device(io).open(), j = await a.joinAsNew(OF, { votes: 0, secret: 's' }); await j.contract.callTx.vote(1n); const b = await a.makeBackup(); a.stop();
  const o = oldApp(io); o.state = await (async () => ({ votes: 1, secret: 's' }))(); const s: any = await new Device(io).open(); assert.ok((await s.restoreBackup(b.file, b.code)).ok);
  assert.ok((await s.join(OF, { adopt: o.adopt })).ok); s.stop(); ok('the same data in both: nothing is asked');
});

await scene(async () => {
  const io = memoryWorld(), a = new Device(io), s: any = await a.open(), j = await s.joinAsNew(OF, { votes: 0, secret: 's' }), password = 'Correct horse battery 9 staple!'; await j.contract.callTx.vote(1n);
  const f: any = await exportBackup({ password, vault: fromVault(s.vault), journal: a.journal, includeSigningKeys: true, networkId: 'undeployed', anchor: { read: async () => ({ height: 1, blockHash: 'ab'.repeat(32), chainTime: new Date(io.read().chainTime).toISOString(), genesis: await chainOf(io).genesis() }) } } as any), text = typeof f.file === 'string' ? f.file : JSON.stringify(f.file); s.stop();
  const d = new Device(io), t: any = await d.open(); assert.equal((await t.restoreBackup(text, `${password}x`)).advice.code, 'backup-code-typo'); const r = await t.restoreBackup(text, password); assert.ok(r.ok, r.advice.text); assert.equal(await votes(t), 1);
  assert.doesNotMatch(r.advice.text, /showed before|전에 나온/); const b = await t.makeBackup(); assert.ok(b.ok); assert.notEqual(b.code, password); assert.match(b.code, /^[0-9A-Z]{4,}(-[0-9A-Z]+)+$/); t.stop();
  const u: any = await new Device(io).open(); assert.ok((await u.restoreBackup(b.file, b.code)).ok); assert.equal(await votes(u), 1); u.stop(); ok('a file made with exportBackup() opens with its own password, which does not become the code of this device');
});

await scene(async () => {
  const s: any = await new Device(memoryWorld()).open(), b = await s.makeBackup(); assert.equal(b.ok, false); assert.match(b.advice.text, /open your data|데이터를 먼저 열고/); s.stop(); ok('a backup before the first join says to open the data first');
});
console.log(red ? `oldstore.unit: ${red} RED, ${n} passed` : `oldstore.unit: ${n} passed`); process.exit(red ? 1 : 0);
