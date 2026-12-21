// CONTRACTS 1.5.1 `device-secret` (vault/secret.ts deviceSecret(name)) on fake-indexeddb, with the official Level
// provider over memory-level (test/vault.helpers.ts):
//   - 32 random bytes as base64url (43 chars), passes Level's own password policy, kept in IndexedDB
//     `call-guard-vault-secret:<name>`; the same secret on every later call and from a new provider (a new tab)
//   - two providers (two tabs) drawing at once end with ONE secret (the losing add reads the winner's)
//   - names are separate; the provider says passwordSource 'device-secret' and environment() reports it
//   - a vault opened with it reads its states back after a "restart" (new provider, same IndexedDB)
//   - secret lost (its IndexedDB deleted) while the Level store remains: a new secret is drawn, the vault refuses to
//     open (wrong key) and not one row of the store changes (nothing overwritten, nothing deleted)
//   node test/vault.secret.ts
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { deviceSecret } from '../vault/index.ts';
import { ADDR_A, env, open, rawRows, check, summary } from './vault.helpers.ts';

const idbGet = (name: string) => new Promise<unknown>((ok, bad) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('secret'); };
  r.onerror = () => bad(r.error);
  r.onsuccess = () => { const db = r.result; const q = db.transaction('secret').objectStore('secret').get('secret'); q.onsuccess = () => { db.close(); ok(q.result); }; q.onerror = () => { db.close(); bad(q.error); }; };
});
const idbDelete = (name: string) => new Promise<void>((ok, bad) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = () => ok(); r.onerror = () => bad(r.error); });

await check('device-secret: base64url of 32 bytes, passes the Level policy, stored under call-guard-vault-secret:<name>, the same on every call and from a new provider', async () => {
  const p = deviceSecret('app-1');
  assert.equal(p.passwordSource, 'device-secret');
  const s = await p();
  assert.match(s, /^[A-Za-z0-9_-]{43}$/, 'base64url, 43 chars');
  assert.equal(await idbGet('call-guard-vault-secret:app-1'), s, 'kept in IndexedDB (plaintext, 1.5.1)');
  assert.equal(await p(), s, 'cached');
  assert.equal(await deviceSecret('app-1')(), s, 'a new provider (another tab) reads the same secret');
  assert.notEqual(await deviceSecret('app-2')(), s, 'another name, another secret');
});

await check('device-secret: two tabs drawing at once end with one secret', async () => {
  for (let i = 0; i < 10; i++) {
    const name = `race-${i}`;
    const got = await Promise.all([deviceSecret(name)(), deviceSecret(name)(), deviceSecret(name)()]);
    assert.equal(new Set(got).size, 1, `round ${i}: one secret, got ${new Set(got).size}`);
    assert.equal(await idbGet(`call-guard-vault-secret:${name}`), got[0]);
  }
});

await check('device-secret: a vault opened with it reads its states after a restart; environment() says device-secret', async () => {
  const e = env();
  const v = await open(e, { password: deviceSecret('vault-a') });
  assert.equal((await v.environment()).passwordSource, 'device-secret');
  await v.forContract(ADDR_A).set('k', { n: 7n });
  const v2 = await open(e, { password: deviceSecret('vault-a') });       // new tab: new provider, same IndexedDB
  assert.deepEqual(await v2.forContract(ADDR_A).get('k'), { n: 7n });
});

await check('device-secret lost while the store remains: a new secret is drawn, the vault refuses to open, not one store row changes', async () => {
  const e = env();
  const v = await open(e, { password: deviceSecret('vault-b') });
  await v.forContract(ADDR_A).set('k', { n: 1n });
  const old = await deviceSecret('vault-b')();
  const before = await rawRows(e);
  await idbDelete('call-guard-vault-secret:vault-b');                    // the browser dropped the secret's database
  const fresh = deviceSecret('vault-b');
  await assert.rejects(open(e, { password: fresh }), (x: any) => x?.name === 'PrivateStateDecryptionError', 'open refused by Level (wrong key)');
  assert.notEqual(await fresh(), old, 'a new secret was drawn (the old one is gone)');
  const after = await rawRows(e);
  assert.equal(after.size, before.size, 'row count unchanged');
  for (const [k, val] of before) assert.equal(after.get(k), val, `row ${k.slice(0, 40)} unchanged`);
});

summary('vault device-secret');
