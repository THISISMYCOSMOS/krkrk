// The recovery code: the password of the start path's backup files, drawn by the tool, not chosen by a person.
//   XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX   24 random characters (120 bits) + 4 check characters
// Alphabet: Crockford base32 (no I, L, O, U). The text as shown IS the backup password: with the file and this code,
// `importBackup` of @proof-kit/call-guard/portable opens the file without the start path. No cryptography here: the file is
// sealed by portable (PBKDF2-SHA256 600,000 + AES-GCM); the check characters are a truncated SHA-256, only to tell a typing
// mistake from a damaged file or the code of another file (a wrong code passes them once in 2^20).
// Never put a code into an error, an event, an advice text or a log.
import { passwordOk } from '../portable/index.ts';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const RANDOM = 24, CHECK = 4;

async function checkOf(data: string): Promise<string> {
  const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`call-guard recovery code 1:${data}`)));
  const n = (h[0] << 12) | (h[1] << 4) | (h[2] >> 4);                // 20 bits
  return Array.from({ length: CHECK }, (_, i) => ALPHABET[(n >> (5 * (CHECK - 1 - i))) & 31]).join('');
}
const grouped = (s: string) => s.match(/.{4}/g)!.join('-');

/** A new code. Redrawn when Level's password policy would refuse it (four in a row such as 3456 or AAAA). */
export async function drawCode(): Promise<string> {
  for (let i = 0; i < 16; i++) {
    const data = Array.from(globalThis.crypto.getRandomValues(new Uint8Array(RANDOM)), (b) => ALPHABET[b & 31]).join('');
    const code = grouped(data + await checkOf(data));
    if (await passwordOk(code)) return code;
  }
  throw new Error('call-guard/start: no recovery code passed the password policy in 16 draws');
}

/**
 * Four characters for the file name: files that open with the same code have the same ones, on every device. One browser can hold
 * several wallet accounts, each with a code of its own, and only the name tells their files apart. It says nothing about the
 * account (the code is random), only which files belong together; 20 bits of a hash of the code do not help to guess 120.
 */
export async function labelOf(code: string): Promise<string> {
  const h = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(`call-guard backup label 1:${code}`)));
  const n = (h[0] << 12) | (h[1] << 4) | (h[2] >> 4);
  return Array.from({ length: 4 }, (_, i) => ALPHABET[(n >> (5 * (3 - i))) & 31]).join('');
}

const plain = (typed: string) => typed.normalize('NFKC').toUpperCase().replace(/[\s\p{Pd}\u2212\u200B-\u200D\u2060\uFEFF]/gu, '').replace(/O/g, '0').replace(/[IL]/g, '1');
/** Four characters of a code as a person types them back, read as readCode() reads a whole one; null: not four of its letters. */
export const groupOf = (typed: unknown): string | null => { const s = typeof typed === 'string' && typed.length < 100 ? plain(typed) : ''; return s.length === 4 && [...s].every((c) => ALPHABET.includes(c)) ? s : null; };
/**
 * What a person typed or pasted, as the code it stands for; null: not a code (a typing mistake). Upper or lower case, spaces,
 * line breaks, any dash or none, and full-width letters are all the same; O is 0, I and L are 1 (none of them is in a code).
 */
export async function readCode(typed: unknown): Promise<string | null> {
  if (typeof typed !== 'string' || typed.length > 400) return null;
  const s = plain(typed);
  if (s.length !== RANDOM + CHECK || [...s].some((c) => !ALPHABET.includes(c))) return null;
  return (await checkOf(s.slice(0, RANDOM))) === s.slice(RANDOM) ? grouped(s) : null;
}
