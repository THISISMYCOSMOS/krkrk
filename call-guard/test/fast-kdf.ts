// Tests only: PBKDF2 with 2 rounds instead of 600,000, in this process, for every caller of WebCrypto (Level, seal.ts). A
// backup or a restore derives some ten keys, a second or more; the rounds are not what these tests are about. Files made in
// such a process open only there. Where the real rounds are run: test/start.backup.kill.ts, test/start.browser.ts, test/portable.*.
// The official store derives its key and opens a value for every read, a thousand times in one scene, and most of the time of these tests went into the way to
// another thread and back. So the plain cases (AES-GCM with a raw key, PBKDF2) are done here by node:crypto, the same bytes and the same errors; all others as ever.
import { createCipheriv, createDecipheriv, KeyObject, pbkdf2Sync } from 'node:crypto';
const s = globalThis.crypto.subtle as any, TAG = 16, secrets = new WeakMap<CryptoKey, KeyObject>(), keys = new Map<string, Promise<CryptoKey>>(), bits = new Map<string, ArrayBuffer>();
const bytes = (x: any): Buffer => (ArrayBuffer.isView(x) ? Buffer.from(x.buffer, x.byteOffset, x.byteLength) : Buffer.from(x)), secretOf = (k: CryptoKey) => { let o = secrets.get(k); if (!o) secrets.set(k, o = KeyObject.from(k)); return o; };
const whole = (b: Buffer): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, kept = <V>(m: Map<string, V>, k: string, v: V): V => { if (m.size > 2_000) m.clear(); m.set(k, v); return v; };
/** AES-GCM as nearly everybody asks for it: 12 bytes of iv, a tag of 16, a key that may do it. */
const plain = (alg: any, key: any, use: string) => alg?.name === 'AES-GCM' && alg.iv?.byteLength === 12 && (alg.tagLength ?? 128) === 128 && key?.algorithm?.name === 'AES-GCM' && key.usages.includes(use);
const own: Record<string, (real: (...a: any[]) => Promise<any>, ...a: any[]) => Promise<any>> = {
  async encrypt(real, alg, key, data) {
    if (!plain(alg, key, 'encrypt')) return real(alg, key, data);
    const c = createCipheriv(`aes-${key.algorithm.length}-gcm` as 'aes-256-gcm', secretOf(key), bytes(alg.iv)); if (alg.additionalData) c.setAAD(bytes(alg.additionalData)); return whole(Buffer.concat([c.update(bytes(data)), c.final(), c.getAuthTag()]));
  },
  async decrypt(real, alg, key, data) {
    const all = data && bytes(data); if (!plain(alg, key, 'decrypt') || all.length < TAG) return real(alg, key, data);
    const c = createDecipheriv(`aes-${key.algorithm.length}-gcm` as 'aes-256-gcm', secretOf(key), bytes(alg.iv)); if (alg.additionalData) c.setAAD(bytes(alg.additionalData)); c.setAuthTag(all.subarray(all.length - TAG));
    try { return whole(Buffer.concat([c.update(all.subarray(0, all.length - TAG)), c.final()])); } catch { throw new DOMException('The operation failed for an operation-specific reason', 'OperationError'); }
  },
  importKey(real, format, data, alg, extractable, usages) {
    const name = typeof alg === 'string' ? alg : alg?.name; if (format !== 'raw' || (name !== 'AES-GCM' && name !== 'PBKDF2') || !Array.isArray(usages)) return real(format, data, alg, extractable, usages);
    const at = `${name} ${!!extractable} ${usages} ${bytes(data).toString('hex')}`; return keys.get(at) ?? kept(keys, at, real(format, data, alg, extractable, usages)); // (a key cannot be changed: one object does for all)
  },
  async deriveBits(real, alg, key, length) {
    if (alg?.name !== 'PBKDF2') return real(alg, key, length); const hash = (typeof alg.hash === 'string' ? alg.hash : alg.hash?.name)?.replace('-', '').toLowerCase();
    if (!/^sha(256|384|512)$/.test(hash) || !(length > 0) || length % 8 || !key?.usages?.includes('deriveBits')) return real({ ...alg, iterations: 2 }, key, length);
    const secret = secretOf(key).export(), salt = bytes(alg.salt), at = `${hash} ${length} ${salt.toString('hex')} ${secret.toString('hex')}`; return (bits.get(at) ?? kept(bits, at, whole(pbkdf2Sync(secret, salt, 2, length / 8, hash)))).slice(0);
  },
  deriveKey: (real, alg, ...rest) => real(alg?.name === 'PBKDF2' ? { ...alg, iterations: 2 } : alg, ...rest),
};
/** An answer is a task of its own, as WebCrypto's is: what is due (a setTimeout) gets its turn between two of them. */
const { setImmediate: soon } = globalThis, turn = () => new Promise<void>((r) => { soon(r); });
for (const [k, f] of Object.entries(own)) { const real = s[k].bind(s); Object.defineProperty(s, k, { configurable: true, value: async (...a: unknown[]) => { const r = f(real, ...a); r.catch(() => {}); await turn(); return r; } }); }
export {};
