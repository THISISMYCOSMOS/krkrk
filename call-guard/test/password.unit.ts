// Passwords and what stands beside them: a password that is changed (I560), an official export typed in the other Unicode form (I562), a journal folder whose salt is gone (I563), a payment without its fee (I564).
//   node test/password.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { FileJournalStore } from '../src/journal.ts';
import { keyOf } from '../src/core/hash.ts';
import { env, open, bare, rawRows, ADDR_A, PW } from './vault.helpers.ts';
import { Person, Device, SPEC } from './backup-first.fixture.ts';
import { memoryWorld } from './start.fixture.ts';
import { Bank, PayDevice, NIGHT } from './transfer.fixture.ts';
import { tempDir } from './tmp.ts';

const only = process.argv[2], red: string[] = []; let n = 0;
const part = async (name: string, fn: () => Promise<void>) => { if (only && !name.includes(only)) return; try { await fn(); n++; console.log(`ok ${name}`); } catch (e) { red.push(name); console.log(`not ok ${name}\n   ${String((e as Error)?.message ?? e).split('\n').slice(0, 6).join('\n   ')}`); } };
const NEW = 'Brand-New!Passw0rd-x', SK = { tag: 'schnorr', value: '11'.repeat(32) } as any, TYPED = 'Contraseña-Ünïque-7391';

await part('I560 the start path: neither password is changed, also with onlyStore, and everything opens as before', async () => {
  const d = new Device(memoryWorld()), me = new Person(d.io), s = await me.open(d); await me.ready(s); assert.ok((await s.joinAsNew(SPEC, { votes: 0, secret: 'x' })).ok);
  for (const x of [s.vault, s.providers.privateStateProvider] as any[]) for (const f of ['changePassword', 'changeSigningKeysPassword']) for (const o of [undefined, { onlyStore: true }]) await assert.rejects(x[f](() => PW, () => NEW, o), (e: any) => e.name === 'VaultConfigError' && /journal/.test(e.message) && /nothing was changed/i.test(e.message));
  s.stop(); const t = await me.open(await d.died()); assert.ok((await t.join(SPEC)).ok); t.stop();
});
await part('I560 a vault of its own: refused with nothing written, until the app says that it is the store alone', async () => {
  const e = env(), v = await open(e, { signingKeys: 'include', signingKeyDelegate: undefined }); await v.create(ADDR_A, 'k', { n: 1n }); await v.setSigningKey(ADDR_A as any, SK); const was = JSON.stringify([...await rawRows(e)]);
  for (const f of ['changePassword', 'changeSigningKeysPassword'] as const) await assert.rejects(v[f](() => PW, () => NEW), (x: any) => x.name === 'VaultConfigError' && /onlyStore/.test(x.message)); assert.equal(JSON.stringify([...await rawRows(e)]), was);
  await v.changePassword(() => PW, () => NEW, { onlyStore: true }); await v.changeSigningKeysPassword(() => PW, () => NEW, { onlyStore: true });
  const w = await open(e, { password: () => NEW, signingKeys: 'include', signingKeyDelegate: undefined }); assert.deepEqual([await w.open(ADDR_A, 'k'), await w.getSigningKey(ADDR_A as any)], [{ n: 1n }, SK]);
});
await part('I562 an official export of states or signing keys opens with the password in either Unicode form, one of the bare official store too; another password does not', async () => {
  for (const [made, then] of [['NFC', 'NFD'], ['NFD', 'NFC']] as const) for (const own of [true, false]) {
    const e = env(), all = { signingKeys: 'include', signingKeyDelegate: undefined } as const, v = await open(e, all); await v.create(ADDR_A, 'k', { n: 1n }); await v.setSigningKey(ADDR_A as any, SK);
    const from: any = own ? v : bare(e), password = TYPED.normalize(made), typed = TYPED.normalize(then), states = await from.forContract(ADDR_A).exportPrivateStates({ password }), keys = await from.exportSigningKeys({ password });
    const w = await open(env(), all); for (const wrong of ['Something-else-7391', `${typed}x`]) { await assert.rejects(w.forContract(ADDR_A).importPrivateStates(states, { password: wrong }), { name: 'ExportDecryptionError' }); await assert.rejects(w.importSigningKeys(keys, { password: wrong }), { name: 'ExportDecryptionError' }); }
    assert.equal((await w.forContract(ADDR_A).importPrivateStates(states, { password: typed })).imported, 1); assert.equal((await w.importSigningKeys(keys, { password: typed })).imported, 1); assert.deepEqual([await w.open(ADDR_A, 'k'), await w.getSigningKey(ADDR_A as any)], [{ n: 1n }, SK]);
    await assert.rejects(w.forContract(ADDR_A).importPrivateStates(states, { password: typed, conflictStrategy: 'error' }), { name: 'ImportConflictError' }, 'what is wrong with the right form is what is said');
  }
  // no password given: the store's own, which two devices can have in two forms
  const a = await open(env(), { password: () => TYPED.normalize('NFC') }), b = await open(env(), { password: () => TYPED.normalize('NFD') }); await a.create(ADDR_A, 'k', { n: 1n }); assert.equal((await b.forContract(ADDR_A).importPrivateStates(await a.forContract(ADDR_A).exportPrivateStates())).imported, 1);
});
await part('I563 a journal folder with entries and no salt: it is said why they cannot be read; an empty one says nothing', async () => {
  const said: string[] = [], hear = (w: any) => { if (w.code === 'CALL_GUARD_NO_SALT') said.push(w.message); }; process.on('warning', hear); const heard = async () => { await new Promise((r) => setTimeout(r, 20)); return said.splice(0); };
  const dir = tempDir('cg-salt-'), key = keyOf('c', 'p'), e: any = { key, id: 'x1', contractAddress: 'c', privateStateId: 'p', circuitId: 'v', phase: 'built', owner: { pid: 1, host: 'h', run: 'r' }, prevHash: 'h', nextPrivateState: { n: 1n }, createdAt: 'now', updatedAt: 'now' };
  await new FileJournalStore(dir, PW).create(e); new FileJournalStore(dir, PW); assert.deepEqual(await heard(), []);
  const f = path.join(dir, `${key}.entry`), box = readFileSync(f, 'utf8'); rmSync(path.join(dir, 'salt')); const s = new FileJournalStore(dir, PW), w = await heard(); assert.equal(w.length, 1, 'said once'); assert.ok(w[0].includes(dir) && /salt/.test(w[0]), w[0]); assert.equal((await s.list()).unreadable.length, 1); assert.equal(readFileSync(f, 'utf8'), box); process.off('warning', hear);
});
await part('I564 transfer({ payFees: false }): refused before the wallet is asked; true and nothing are as ever', async () => {
  const bank = new Bank(memoryWorld()), d = new PayDevice(bank), cg = await d.pay({}), out = { outputs: [{ kind: 'unshielded', type: NIGHT, value: 5n, recipient: 'bob' }] };
  for (const payFees of [false, 'no', null]) await assert.rejects(async () => cg.transfer({ paymentId: 'p1', payFees, ...out } as any), /payFees/); assert.equal(d.asked, 0);
  for (const [paymentId, x] of [['p1', { payFees: true }], ['p2', {}]] as const) { const r = await cg.transfer({ paymentId, ...x, ...out } as any); assert.ok(r.ok, JSON.stringify((r as any).advice)); } assert.equal(bank.got('bob'), 10n); cg.stop();
});
if (red.length) { console.log(`${red.length} red`); process.exit(1); } console.log(`password unit: ${n} ok`); process.exit(0);
