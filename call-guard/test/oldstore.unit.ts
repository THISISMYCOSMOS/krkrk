// I347: a key replacement of a contract this device never had says so, and does not name another device that would have replaced the key. A backup before the first join says to open the data first.
// And a backup file the app made with the pieces, under a password of its own, is opened by that password.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Device, chainOf, memoryWorld } from './deploy.fixture.ts';
import { Contracts, drawKey, nameOf } from './authority.fixture.ts';
import { ADDR } from './start.fixture.ts';
import { exportBackup, fromVault } from '../portable/index.ts';

const OF = { contractAddress: ADDR, privateStateId: 'voter', compiledContract: {} } as any;
let red = 0; const scene = async (run: () => Promise<void>) => { try { await run(); } catch (e) { red++; console.log(`RED ${String((e as Error).stack).split('\n').filter((l) => l.trim()).slice(0, 14).join('\n    ')}`); } };
let n = 0; const ok = (what: string) => { n++; console.log(`ok  ${what}`); };
const votes = async (s: any) => (await s.vault.forContract(ADDR).get('voter'))?.votes, keyOf_ = async (s: any) => nameOf(await s.vault.getSigningKey(ADDR));

await scene(async () => {
  const io = memoryWorld(), chain = new Contracts(io), had = drawKey(); chain.at.set(ADDR, { key: nameOf(had), counter: 0n }); const s: any = await new Device(io).open({}, { authority: chain.tools() } as any), spec = { contractAddress: ADDR, compiledContract: {} } as any;
  const r = await s.replaceAuthority(spec); assert.equal(r.ok, false); assert.equal(r.advice.code, 'authority-elsewhere'); assert.match(r.advice.text, /restore a backup file made on the device/); assert.equal(chain.now(ADDR).key, nameOf(had)); assert.equal(await s.vault.getSigningKey(ADDR), null);
  s.stop(); ok('replaceAuthority() of a contract this device never had says to restore a backup, and changes nothing');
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
