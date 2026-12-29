// 1.5.1 `device-secret`: 32 random bytes, base64url (hex has two character classes and fails Level's policy). Checked
// against Level's own policy with a staging store `get` (redrawn if refused), then kept IN PLAINTEXT in IndexedDB
// `call-guard-vault-secret:<name>`. No protection against anything running on this device (ui must always say so).
// Not in any backup. If the secret is lost while the Level store remains, Level refuses the new one (wrong key): the
// vault stops as unreadable; nothing is overwritten.
import type { PrivateStoragePasswordProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { inTime } from '../src/core/opening.ts';
import { withStage } from './stage.ts';
import { VaultConfigError, VaultSecretError } from './errors.ts';

const META = '0'.repeat(64);
const b64url = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };

function idb<T>(name: string, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return inTime(new Promise<IDBDatabase>((ok, bad) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('secret'); };
    r.onerror = () => bad(r.error); r.onsuccess = () => ok(r.result);
  }), name, (late) => late.close()).then((db) => new Promise<T>((ok, bad) => {
      const t = db.transaction('secret', mode, { durability: 'strict' } as any); const q = f(t.objectStore('secret'));
      t.oncomplete = () => { db.close(); ok(q.result as T); };
      t.onerror = () => { db.close(); bad(t.error); }; t.onabort = () => { db.close(); bad(t.error); };
  }));
}

async function policyOk(candidate: string): Promise<boolean> {
  try { await withStage('policy-check', () => candidate, (p) => p.forContract(META).get('policy')); return true; }
  catch (e) { if ((e as any)?.name === 'PasswordValidationError') return false; throw e; }
}

export type DeviceSecretProvider = PrivateStoragePasswordProvider & { readonly passwordSource: 'device-secret' };

export function deviceSecret(name: string): DeviceSecretProvider {
  if (typeof indexedDB === 'undefined') throw new VaultConfigError('deviceSecret() needs IndexedDB (a browser)');
  const dbName = `call-guard-vault-secret:${name}`;
  let cached: Promise<string> | undefined;
  const load = async () => {
    const have = await idb<string | undefined>(dbName, 'readonly', (s) => s.get('secret'));
    if (have) return have; // (an empty one was damaged: I304. No other is drawn in its place, nothing would open with it)
    if (have !== undefined) throw Object.assign(new Error('call-guard vault: the device secret is empty'), { name: 'PrivateStateDecryptionError', reason: 'malformed' });
    for (let i = 0; i < 16; i++) {
      const s = b64url(globalThis.crypto.getRandomValues(new Uint8Array(32)));
      if (!(await policyOk(s))) continue;
      try { await idb(dbName, 'readwrite', (st) => st.add(s, 'secret')); return s; }
      catch { const other = await idb<string | undefined>(dbName, 'readonly', (st) => st.get('secret')); if (typeof other === 'string') return other; throw new VaultSecretError('the device secret could not be stored'); }
    }
    throw new VaultSecretError('no device secret passed the password policy in 16 draws');
  };
  const f = (() => (cached ??= load().catch((e) => { cached = undefined; throw e; }))) as DeviceSecretProvider;
  Object.defineProperty(f, 'passwordSource', { value: 'device-secret' });
  return f;
}
