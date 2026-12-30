// The two official export files (midnight-js 6.0.0: PrivateStateExport, SigningKeyExport), written and read here with a key that
// is derived already. The official functions derive a new key on every call (600,000 rounds each): a backup of one contract took
// ten derivations and a restore five, about a second of a request's way to the wallet. The files stay the official ones, both
// ways (test/portable.official.ts, with midnight-js itself):
//   encryptedPayload = base64(2 | salt 32 | iv 12 | tag 16 | AES-256-GCM), key = PBKDF2-SHA256(password, salt, 600,000)
// which is the derivation of the box around them (seal.ts deriveKey), so one salt makes one key for the whole file. An export of
// another layout (the first byte, or `version` inside) is not judged here: it goes to the official import (inner.ts).
import * as superjson from 'superjson';
import { passwordForm } from '../src/core/password.ts';
import { deriveExact } from '../src/core/seal.ts';
import { deriveKey, newSalt } from '../src/seal.ts';
import { MAX_STATES, Unreadable, type PrivateStateExport, type SigningKeyExport } from './format.ts';

/** The key of one password and salt. It cannot be taken out of the CryptoKey, so a device may keep it (./start, I160). */
export interface BackupKey { salt: string; key: CryptoKey }
/** One derivation per password and salt, however many boxes it opens. */
export type Keys = (password: string, salt: string) => Promise<CryptoKey>;
export function keyring(known: ReadonlyArray<BackupKey & { password: string }> = []): Keys {
  const have = new Map(known.map((k) => [`${k.salt}:${passwordForm(k.password)}`, Promise.resolve(k.key)]));
  return (password, salt) => { const at = `${salt.toLowerCase()}:${password}`; let k = have.get(at); if (!k) have.set(at, k = deriveExact(password, salt)); return k; };
}
export const newBackupKey = async (password: string, salt = newSalt()): Promise<BackupKey> => ({ salt, key: await deriveKey(password, salt) });

const LAYOUT = 2, SALT = 32, IV = 12, TAG = 16, HEAD = 1 + SALT + IV + TAG;
type Bytes = Uint8Array<ArrayBuffer>;
const hexOf = (u: Uint8Array) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
const bytesOf = (hex: string): Bytes => Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16));
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (t: string): Bytes | null => { try { return Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); } catch { return null; } };

async function write(k: BackupKey, body: object): Promise<{ encryptedPayload: string; salt: string }> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV));
  const box = new Uint8Array(await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k.key, new TextEncoder().encode(JSON.stringify(body)))); // WebCrypto: the tag is at the end
  const out = new Uint8Array(HEAD + box.length - TAG);
  out[0] = LAYOUT; out.set(bytesOf(k.salt), 1); out.set(iv, 1 + SALT); out.set(box.subarray(box.length - TAG), 1 + SALT + IV); out.set(box.subarray(0, box.length - TAG), HEAD);
  return { encryptedPayload: b64(out), salt: k.salt };
}
/** The states of one contract, by private-state id. */
export async function writeStates(k: BackupKey, states: ReadonlyArray<[string, unknown]>): Promise<PrivateStateExport> {
  const body = { version: 1, exportedAt: new Date().toISOString(), stateCount: states.length, states: Object.fromEntries(states.map(([id, s]) => [id, superjson.stringify(s)])) };
  return { format: 'midnight-private-state-export', ...await write(k, body) };
}
/** Signing keys, by lower-case contract address. */
export async function writeSigningKeys(k: BackupKey, keys: ReadonlyArray<[string, unknown]>): Promise<SigningKeyExport> {
  return { format: 'midnight-signing-key-export', ...await write(k, { version: 1, exportedAt: new Date().toISOString(), keyCount: keys.length, keys: Object.fromEntries(keys) }) };
}

/** What is inside; null: of a layout this code does not know. Anything wrong with it: Unreadable. */
async function read(x: { encryptedPayload: string; salt: string }, password: string, keys: Keys, list: 'states' | 'keys', count: 'stateCount' | 'keyCount'): Promise<Map<string, unknown> | null> {
  const u = unb64(x.encryptedPayload); if (!u || u[0] !== LAYOUT) return null;
  if (u.length < HEAD || hexOf(u.subarray(1, 1 + SALT)) !== x.salt.toLowerCase()) throw new Unreadable('an export is cut short, or its salt is another one');
  const box = new Uint8Array(u.length - HEAD + TAG); box.set(u.subarray(HEAD)); box.set(u.subarray(1 + SALT + IV, HEAD), u.length - HEAD);
  let p: Record<string, unknown>;
  try { p = JSON.parse(new TextDecoder().decode(await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(1 + SALT, 1 + SALT + IV) }, await keys(password, x.salt), box))) as Record<string, unknown>; }
  catch { throw new Unreadable('an export does not open'); }
  if (typeof p?.version === 'number' && p.version !== 1) return null;
  const of = p?.[list], all = typeof of === 'object' && of !== null ? Object.entries(of) : null;
  if (!all || p.version !== 1 || p[count] !== all.length || all.length > MAX_STATES) throw new Unreadable('an export does not hold what it says');
  return new Map(all);
}
export async function readStates(x: PrivateStateExport, password: string, keys: Keys): Promise<Map<string, unknown> | null> {
  const m = await read(x, password, keys, 'states', 'stateCount');
  try { return m && new Map([...m].map(([id, s]) => [id, superjson.parse(s as string)])); } catch { throw new Unreadable('a state in an export cannot be read'); }
}
export async function readSigningKeys(x: SigningKeyExport, password: string, keys: Keys): Promise<Map<string, unknown> | null> {
  const m = await read(x, password, keys, 'keys', 'keyCount');
  // of another kind than midnight-js 6.0.0 has: the installed one decides
  return m && [...m.values()].every((k) => { const { tag, value } = (k ?? {}) as { tag?: unknown; value?: unknown }; return (tag === 'schnorr' || tag === 'ecdsa') && typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value); }) ? m : null;
}
