// call-guard/start: the ways an app may have written an account in a store of its own, before call-guard (join({ adopt }), INVARIANTS I180). Our own stores are named by the
// bytes of the key and the network (I281), so nothing of ours is ever looked for under another spelling.
import { keyHex } from '../src/core/account.ts';

const FIVE = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l', POLY = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
/** bech32m (BIP-350) of 32 bytes, with the human part hrp. */
export function bech32m(hrp: string, hex: string): string {
  const words: number[] = []; let bits = 0, n = 0;
  for (let i = 0; i < hex.length; i += 2) { bits = ((bits << 8) | parseInt(hex.slice(i, i + 2), 16)) & 0xfff; n += 8; while (n >= 5) { n -= 5; words.push((bits >> n) & 31); } }
  if (n) words.push((bits << (5 - n)) & 31);
  let c = 1; const add = (v: number) => { const top = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ v; POLY.forEach((p, i) => { if ((top >>> i) & 1) c ^= p; }); };
  const h = [...hrp].map((x) => x.charCodeAt(0)); for (const v of [...h.map((x) => x >> 5), 0, ...h.map((x) => x & 31), ...words, 0, 0, 0, 0, 0, 0]) add(v);
  c ^= 0x2bc830a3; return `${hrp}1${[...words, ...[25, 20, 15, 10, 5, 0].map((s) => (c >>> s) & 31)].map((v) => FIVE[v]).join('')}`;
}
/** As the wallet gives it today, in hex, and as the wallet's own text for this network. */
export function usual(scope: string, networkId: string): string[] { const hex = keyHex(scope); return hex === undefined ? [scope] : [...new Set([scope, hex, bech32m(`mn_shield-cpk${networkId === 'mainnet' ? '' : `_${networkId}`}`, hex)])]; }
