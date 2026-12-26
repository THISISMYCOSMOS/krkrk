// I232: one account, however its key is written. A wallet's coin public key is 32 bytes; a wallet and an SDK write them as hex or as bech32m
// (`mn_shield-cpk_<network>1...`), and either can change between two versions. The account is the bytes: every comparison goes through here.
// The names under which things are stored are not touched: a store is found by the spelling it was made with (start/spelling.ts). Pure.
const FIVE = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'; // (bech32)
/** The 32 bytes of a coin public key, given as hex or bech32m (its checksum is not looked at: the wallet made it). undefined: neither. */
export function keyHex(k: string): string | undefined {
  const s = k.trim().toLowerCase().replace(/^0x/, ''); if (/^[0-9a-f]{64}$/.test(s)) return s;
  const five = [...s.slice(s.lastIndexOf('1') + 1, -6)].map((c) => FIVE.indexOf(c)); if (!s.includes('1') || five.includes(-1)) return undefined;
  let bits = 0, n = 0, out = ''; for (const v of five) { bits = ((bits << 5) | v) & 0xfff; n += 5; if (n >= 8) { n -= 8; out += ((bits >> n) & 0xff).toString(16).padStart(2, '0'); } }
  return out.length === 64 ? out : undefined;
}
/** Two coin public keys, hex or bech32m. undefined: not to be told. */
export function sameAccount(a: string, b: string): boolean | undefined { const x = keyHex(a), y = keyHex(b); return x === undefined || y === undefined ? undefined : x === y; }
/** Two scopes (I27): the same text, or the same key written in two ways. "No scope" is only itself (I29). */
export const sameScope = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'string' && typeof b === 'string' && sameAccount(a, b) === true);
/** One text for one account, for a name that has to be the same on every device: the bytes in hex, or the scope as it is. */
export const accountText = (scope: string): string => keyHex(scope) ?? scope;
