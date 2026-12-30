// call-guard/start: the data of a contract that is on this device under another account of the wallet (INVARIANTS I610). Everything is kept under the account that the wallet names, so that nobody's data gets into
// somebody else's account. But whoever comes back with another wallet read "this device holds no private data": not so. Said now: that there is some, under another account, and to connect that one. Not whose, not how
// many, not since when: whoever sits at this device with a wallet of their own learns no more than that.
// midnight-js keeps every account in one database, in a part whose name ends with a hash of the account, and the names of the rows are not sealed ("!<part>!<contract>:<private state id>"): no value is read.
import { addressOf, sha256hex } from '../src/core/hash.ts';
import { rowsOf } from './older.ts';
import type { OldAt } from './older.ts';

const partOf = (accountId: string) => `:${sha256hex(accountId).slice(0, 32)}`;
export const underOther = (rows: readonly string[] | null, at: OldAt, accountId: string): boolean => {
  const slot = `${addressOf(at.contractAddress).toLowerCase().replace(/^0x/, '')}:${at.privateStateId}`, mine = partOf(accountId);
  return !!rows?.some((k) => { const m = /^!([^!]+)!([^]*)$/.exec(k); return !!m && !m[1].endsWith(mine) && m[2].replace(/^0x/, '') === slot; });
};
/**
 * db: the database of the states. make: who opens it, where that is not the browser: the names are then read while the vault has it open (a folder is open once at a time), and `factory` goes to the vault in its place.
 * visit: makes the vault open it. false where it cannot be read: the ordinary sentence is said then.
 */
export function otherAccounts(db: string, accountId: string, make?: (name: string) => any) {
  const asked = new Set<(rows: string[] | null) => void>(); // (two joins may look at once)
  const factory = make && ((name: string) => {
    const level = make(name); if (typeof level?.keys !== 'function') return level;
    const open = async (...a: unknown[]) => { const r = await level.open(...a), all = [...asked]; asked.clear(); if (all.length) { const rows = await level.keys().all().catch(() => null); for (const tell of all) tell(rows); } return r; };
    return new Proxy({}, { has: (_, k) => k in level, getPrototypeOf: () => Reflect.getPrototypeOf(level), get: (_, k) => (k === 'open' ? open : typeof level[k] === 'function' ? level[k].bind(level) : level[k]) });
  });
  return { factory, async has(at: OldAt, visit: () => Promise<unknown>): Promise<boolean> {
    if (!make) return underOther(await rowsOf((globalThis as any).indexedDB, `level-js-${db}`), at, accountId);
    let rows: string[] | null = null; const tell = (x: string[] | null) => { rows = x; }; asked.add(tell);
    try { await visit(); } catch { return false; } finally { asked.delete(tell); } // (the vault opens it only once the names are read)
    return underOther(rows, at, accountId);
  } };
}
