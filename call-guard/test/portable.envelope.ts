// Leftovers of the reviews of 2026-12-21 / 22 (ACCEPTANCE-RC3 "그대로 남은 것", REPORT §2) in portable and vault:
//   - the envelope's kdf / it are checked: another value is an unreadable file (e2e vault f2)
//   - a password whose letters are the same but typed as NFC or NFD opens the file (e2e vault f6)
//   - every error class of vault and portable has its own `name`, on misuse too
//   node test/portable.envelope.ts
import assert from 'node:assert/strict';
import * as V from '../vault/index.ts';
import * as P from '../portable/index.ts';
import { MemoryJournalStore, createCallGuard, keyOf } from '../src/index.ts';
import { MemoryLevel } from 'memory-level';
import { test, finish } from './portable.fixture.ts';

const ADDR_A = 'a1'.repeat(32), G1 = 'ab'.repeat(32);
const anchor = { read: async () => ({ genesis: G1, height: 5, blockHash: '77'.repeat(32), chainTime: '2026-12-20T00:00:00.000Z' }) };
const PW1 = '백업비밀번호-Pass-2026!';
const mk = async (state?: unknown) => { const db = new MemoryLevel<string, string>(); const v = await V.createVault({ name: 'pe', accountId: 'acct-1', password: () => 'Vault-Test-Pass!x9Q', networkId: 'undeployed', chain: { genesis: async () => G1, observe: async () => { throw new Error('unused'); }, anchor: anchor.read }, locks: V.memoryLocks(), levelFactory: () => db as any, signingKeyDelegate: null }); if (state) await v.create(ADDR_A, 'k', state); return v; };
const ctx = (v: V.Vault, password: string) => ({ password, vault: P.fromVault(v), networkId: 'undeployed', anchor, guard: createCallGuard({ privateStateProvider: v } as any, { journal: new MemoryJournalStore(), chain: { observe: async () => { throw new Error('unused'); }, genesis: async () => G1 }, scope: 'acct-1' }) as any });
const backup = async (password: string) => (await P.exportBackup({ password, vault: P.fromVault(await mk({ votes: 3n })), journal: new MemoryJournalStore(), networkId: 'undeployed', anchor })).file;

test('envelope: a box that names another kdf or iteration count (or none) is unreadable, nothing written; the untouched file is fresh', async () => {
  const file = await backup(PW1); const o = JSON.parse(file); const box = JSON.parse(o.box);
  assert.deepEqual([box.kdf, box.it], ['pbkdf2-sha256', 600_000]);
  for (const bad of [{ kdf: 'scrypt' }, { it: 1 }, { it: '600000' }, { kdf: undefined }, { it: undefined }]) {
    const v = await mk(); const r = await P.importBackup(JSON.stringify({ ...o, box: JSON.stringify({ ...box, ...bad }) }), ctx(v, PW1));
    assert.equal(r.rows[0].verdict, 'unreadable', JSON.stringify(bad)); assert.equal((await v.list()).entries.length, 0);
  }
  assert.equal((await P.inspectBackup(file, ctx(await mk(), PW1))).rows[0].verdict, 'fresh');
});
test('password: NFC and NFD forms of the same letters open each other\'s file (exportBackup and vault.archive); other letters stay unreadable', async () => {
  const [nfc, nfd] = [PW1.normalize('NFC'), PW1.normalize('NFD')]; assert.notEqual(nfc, nfd);
  for (const [made, typed] of [[nfc, nfd], [nfd, nfc], [nfd, nfd]]) {
    const v = await mk(); assert.equal((await P.importBackup(await backup(made), ctx(v, typed))).rows[0].verdict, 'fresh');
    assert.deepEqual(await v.open(ADDR_A, 'k'), { votes: 3n });
  }
  const arch = await (await mk({ votes: 4n })).archive({ password: nfc });
  assert.equal((await P.inspectBackup(arch, ctx(await mk(), nfd))).rows[0].verdict, 'fresh');
  assert.equal((await P.inspectBackup(arch, ctx(await mk(), nfd + 'x'))).rows[0].verdict, 'unreadable');
});
test('errors: every exported error class is thrown with its own name (never "Error"), misuse included', async () => {
  const classes = { ...V, ...P } as Record<string, any>; let n = 0;
  for (const [k, C] of Object.entries(classes)) {
    if (typeof C !== 'function' || !(C.prototype instanceof Error) || k === 'VaultForeignNetworkError') continue;
    const e = new C({ networkId: 'a' }.networkId, { networkId: 'b' } as any, null); assert.equal(e.name, k); n++;
  }
  assert.ok(n >= 15, `${n} classes`);
  const v = await mk(); const c = ctx(v, PW1); const named = async (p: () => unknown, name: string) => { const e: any = await (async () => p())().then(() => null, (x) => x); assert.equal(e?.name, name, e?.message); };
  await named(() => P.importBackup('x', {} as any), 'PortableConfigError');
  await named(() => P.importBackup('x', { ...c, contracts: ['nope'] }), 'PortableConfigError');
  await named(async () => P.importBackup(await backup(PW1), c, { [keyOf(ADDR_A, 'k', 'acct-1')]: { take: 'both' } } as any), 'PortableConfigError');
  await named(() => V.deviceSecret('x'), 'VaultConfigError');
  await named(() => P.exportBackup({} as any), 'BackupExportError');
});
await finish('portable envelope / password / names');
