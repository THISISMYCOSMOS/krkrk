// call-guard/start: under which spelling of the account this device keeps its data (INVARIANTS I232).
//
// Everything of an account is stored under the text the wallet gave for its coin public key: the official store hashes that text into the name of a
// table, journal entries carry it, the names of copies and keys are made from it. The key is 32 bytes and has more than one spelling (hex; bech32m, with the
// name of the network in it), and a wallet, an SDK or the app can change from one to the other. The page would then open an empty store, and the person
// would read "join as new" while everything is still there. So before the vault is made, the names of the tables are read (nothing is opened or
// decrypted, and nothing is written): if this device has data of the very same key under another spelling, that spelling is used on. Nothing is renamed.
//   - Data under the spelling the wallet gives now comes first: a device never changes its place while what it has there is in use.
//   - A version before this rule may have begun anew under the second spelling. Two private states of one contract cannot be joined into one (P6):
//     the one under the wallet's spelling of today is used, and the other one stays where it is.
import { keyHex } from '../src/core/account.ts';
import { sha256hex } from '../src/core/hash.ts';
import type { VaultOptions } from '../vault/index.ts';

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
const NETWORKS = ['', 'mainnet', 'preprod', 'preview', 'testnet', 'test', 'qanet', 'devnet', 'dev', 'undeployed'];
/** Every way a wallet writes this coin public key; `given` first. Only [given] for a text that is no such key. */
export function spellings(given: string, networkId: string): string[] {
  const hex = keyHex(given); if (hex === undefined) return [given];
  const long = [networkId, networkId.toLowerCase(), ...NETWORKS].map((n) => bech32m(`mn_shield-cpk${n === '' ? '' : `_${n}`}`, hex)), all = [given, given.trim(), hex, ...new Set(long)];
  return [...new Set([...all, ...all.map((x) => x.toUpperCase()), `0x${hex}`, `0x${hex.toUpperCase()}`])];
}

/** The ways an app of today may have named this account in a store of its own. */
export function usual(scope: string, networkId: string): string[] { const hex = keyHex(scope); return hex === undefined ? [scope] : [...new Set([scope, hex, bech32m(`mn_shield-cpk${networkId === 'mainnet' ? '' : `_${networkId}`}`, hex)])]; }

/** The rows of the vault itself (vault/vault.ts): its address of 32 zero bytes. Its header and its canary are there as soon as a page was opened. */
const OWN = `${'0'.repeat(64)}:`, EMPTY = ['cg~canary', 'cg~vault'], SALT = '__midnight_encryption_metadata__';
/** How the official store names the table of an account (midnight-js 5 and 6). */
const tableOf = (accountId: string) => sha256hex(accountId).slice(0, 32);

export const NOTHING = -1, OPENED = 0, RECORDS = 1, DATA = 2;
/**
 * What each account has in the store of this app, by the names of its rows alone: DATA a private state or a signing key, RECORDS only what we keep
 * beside them (a recovery code that somebody wrote down), OPENED a page was here, NOTHING. The official store opens the database and closes it again:
 * it is stopped before it reads or writes a row.
 */
export async function heldIn(dbName: string, make?: VaultOptions['levelFactory']): Promise<(accountId: string) => number> {
  const [{ levelPrivateStateProvider }, factory] = await Promise.all([import('@midnightntwrk/midnight-js-level-private-state-provider'), make ?? import('level').then(({ Level }) => ((db: string) => new Level(db, { createIfMissing: true })) as unknown as NonNullable<VaultOptions['levelFactory']>)]);
  const held = new Map<string, number>(), looked = new Error('looked at');
  const look: NonNullable<VaultOptions['levelFactory']> = (db) => {
    const level: any = factory(db); if (typeof level?.sublevel !== 'function' || typeof level.keys !== 'function') throw looked; // a store that lists nothing
    const sublevel = level.sublevel.bind(level), names = level.keys.bind(level);
    return new Proxy(level, { get: (o, k) => {
      if (k !== 'sublevel') { const v = o[k]; return typeof v === 'function' ? v.bind(o) : v; }
      return (name: string, ...rest: unknown[]) => { const sub = sublevel(name, ...rest); sub.open = async () => {
        for await (const key of names({ keyEncoding: 'utf8' }) as AsyncIterable<string>) {
          const m = /^!(private-states|signing-keys):([0-9a-f]{32})!([^]*)$/.exec(key); if (!m || m[3] === SALT) continue;
          const what = !m[3].startsWith(OWN) ? DATA : m[1] === 'signing-keys' || EMPTY.includes(m[3].slice(OWN.length)) ? OPENED : RECORDS;
          held.set(m[2], Math.max(what, held.get(m[2]) ?? NOTHING));
        }
        throw looked;
      }; return sub; };
    } });
  };
  const s = levelPrivateStateProvider({ midnightDbName: dbName, accountId: 'call-guard', privateStoragePasswordProvider: () => 'Nothing-is-read-1', levelFactory: look }).forContract(OWN.slice(0, -1));
  const end: unknown = await s.get('-').catch((e: unknown) => e); let e: any = end; while (e && e !== looked) e = e.cause;
  if (e !== looked) throw end instanceof Error ? end : new Error('call-guard/start: the names in the store could not be read');
  return (accountId) => held.get(tableOf(accountId)) ?? NOTHING;
}

/**
 * The spelling to use as this session's account. `open`: the scopes of the deployments under way (their first state and key are nowhere else until
 * they landed), asked for only when a page was here with another spelling.
 */
export async function accountHere(given: string, networkId: string, d: { dbName: string; levelFactory?: VaultOptions['levelFactory']; open: () => Promise<string[]> }): Promise<string> {
  const all = spellings(given, networkId); if (all.length === 1) return given;
  const held = await heldIn(d.dbName, d.levelFactory); if (held(given) === DATA) return given;
  const others = all.slice(1).filter((s) => held(s) !== NOTHING); if (!others.length) return given;
  const open = new Set(await d.open()), weigh = (s: string) => (open.has(s) ? DATA : held(s));
  return others.reduce((best, s) => (weigh(s) > weigh(best) ? s : best), given);
}
