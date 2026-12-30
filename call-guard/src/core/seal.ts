// Journal encryption with WebCrypto (globalThis.crypto.subtle: Node 22+ and browsers in a secure context).
// AES-256-GCM, key from PBKDF2-SHA256 (password, 32-byte salt). The key is derived once per store and cached.
// Envelope v3: { v: 3, kdf: 'pbkdf2-sha256', it, iv, data } (data = ciphertext || GCM tag, base64).
import { toHex, fromHex } from './codec.ts';
import { sha256hex } from './hash.ts';

export const PBKDF2_ITERATIONS = 600_000; // OWASP 2023 figure for PBKDF2-SHA256
const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error('call-guard: WebCrypto is not available (browsers need https or localhost)');
  return s;
};
const b64 = (u: Uint8Array) => { let s = ''; for (const b of u) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (t: string) => { const s = atob(t); const u = new Uint8Array(new ArrayBuffer(s.length)); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

export function newSalt(): string { return toHex(globalThis.crypto.getRandomValues(new Uint8Array(32))); }

export async function deriveKey(password: string, saltHex: string, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  if (!password || password.length < 12) throw new Error('journal password must be at least 12 characters');
  const base = await subtle().importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(saltHex), iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * A journal's keys: the password as typed first (every box is sealed with that one), then its other Unicode normal form(s),
 * tried only to read. The same letters (Korean, accented) are other code points on another system (NFC on Windows / Android,
 * NFD from some macOS input), so an entry sealed under one form was unreadable under the other. One key for a password
 * that is the same in every form (ASCII). A form under 12 characters never made a journal: left out.
 */
export function deriveKeys(password: string, saltHex: string): Promise<CryptoKey[]> {
  const forms = [...new Set([password, password.normalize('NFC'), password.normalize('NFD')])].filter((p, i) => i === 0 || p.length >= 12);
  return Promise.all(forms.map((p) => deriveKey(p, saltHex)));
}

/**
 * I56: the key of JournalStore.tag(): from the password (one Unicode form, so that every way of typing it gives the same
 * names) and a salt of its own, so it is another key than the one that seals.
 */
export async function deriveTagKey(password: string, saltHex: string): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(sha256hex(`${saltHex}:tag`)), iterations: PBKDF2_ITERATIONS }, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
}
export const tagWith = async (key: CryptoKey, text: string): Promise<string> => toHex(new Uint8Array(await subtle().sign('HMAC', key, new TextEncoder().encode(text))));

export async function seal(key: CryptoKey, plain: string, iterations = PBKDF2_ITERATIONS): Promise<string> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain)));
  return JSON.stringify({ v: 3, kdf: 'pbkdf2-sha256', it: iterations, iv: toHex(iv), data: b64(data) });
}

/**
 * Open a box with a key derived for it. The envelope's kdf and it are outside the encryption: a box that names another key
 * derivation than this format's is refused as such, not tried and called a wrong password. iterations: the count the
 * key was derived with, when the caller knows it (the journal stores do): another `it` is refused too.
 */
export async function unseal(key: CryptoKey, box: string, iterations?: number): Promise<string> {
  const o = JSON.parse(box);
  if (o?.v !== 3) throw new Error(`unsupported journal envelope v${String(o?.v).slice(0, 12)}`);
  if (typeof o.kdf !== 'string' || !o.kdf || (o.kdf === 'pbkdf2-sha256' && (!Number.isSafeInteger(o.it) || o.it <= 0))) throw new Error('the journal envelope is damaged: it names no key derivation'); // (I543: no version writes that)
  if (o.kdf !== 'pbkdf2-sha256') throw new Error(`unsupported journal envelope: key derivation ${String(o.kdf).slice(0, 24)}${o.it === undefined ? '' : ` with ${String(o.it).slice(0, 12)} iterations`} (this version reads pbkdf2-sha256)`);
  if (iterations !== undefined && o.it !== iterations) throw new Error(`unsupported journal envelope: it names ${o.it} pbkdf2-sha256 iterations, this version's journals use ${iterations}`);
  const plain = await subtle().decrypt({ name: 'AES-GCM', iv: fromHex(o.iv) }, key, unb64(o.data));
  return new TextDecoder().decode(plain);
}

/** unseal() for a journal store: with each of its keys (deriveKeys) in turn. The error is the typed password's. */
export async function unsealAny(keys: readonly CryptoKey[], box: string): Promise<string> {
  let first: unknown;
  for (const [i, k] of keys.entries()) {
    try { return await unseal(k, box, PBKDF2_ITERATIONS); } catch (err) { if (i === 0) first = err; }
  }
  throw first;
}
