// call-guard/start: data that a version before 0.2.0 left on this device (INVARIANTS I331). Its stores have other names (one set for every network: `<name>-call-guard`), so nothing here would open them, and a
// person who has used the app for months would read "this device holds no data" and "join as new". So the start looks for these names, opens none of them, and stops with a sentence until the person decides.
// Whose they are is not asked (the account stands in no name): one more account on the same browser is asked as well, once.
import { addressOf, keyOf, sha256hex } from '../src/core/hash.ts';
import { lockKeyOf } from '../src/core/types.ts';
import { inTime } from '../src/core/opening.ts';
import { baseOf } from './aside.ts';

/** What 0.1.x called its stores: the official state store and the journal (what a request was written to first). */
const LEVEL = (name: string) => `${name}-call-guard`, NAMES = (name: string) => [`level-js-${LEVEL(name)}`, `${LEVEL(name)}-journal`];
/** For a browser without indexedDB.databases(): opened without making it. Throws when there is no answer (I432). */
const isThere = (idb: IDBFactory, name: string) => inTime(new Promise<boolean>((ok) => {
  let there = true; const r = idb.open(name); r.onupgradeneeded = () => { there = false; r.transaction!.abort(); }; r.onerror = () => ok(there); r.onsuccess = () => { r.result.close(); ok(there); }; r.onblocked = () => ok(true);
}), name, () => {});
/** The names of all databases. null: this browser does not list them. Throws when there is no answer (I432). */
export const namesOf = async (idb: IDBFactory): Promise<string[] | null> => { let all; try { all = idb.databases(); } catch { return null; } return inTime(all.then((l) => l.map((x) => x.name ?? ''), () => null), 'list', () => {}); };

/** null: nothing of an older version, or this version has begun beside it already. aside: somebody pressed "OK" here (it says for which account). Nothing is made or changed by looking. */
export async function olderStores(name: string, networkId: string, idb: IDBFactory): Promise<{ aside: boolean } | null> {
  const first = baseOf(name, networkId), all = [...NAMES(name), `${first}-journal`, `${first}-aside`], names = new Set(await namesOf(idb) ?? (await Promise.all(all.map(async (n) => (await isThere(idb, n) ? n : '')))).filter(Boolean)), has = (n: string) => names.has(n);
  return NAMES(name).some(has) && !has(`${first}-journal`) ? { aside: has(`${first}-aside`) } : null;
}
/** Node: the folders in which 0.1.x's state store would be: 0.1.x had no start path for Node, so the app put it there, or left it where the program was started. */
export const olderFolders = (name: string, dirs: readonly string[], join: (...p: string[]) => string): string[] => dirs.map((d) => join(d, LEVEL(name)));

// ---- G1 (I388-I390): the store of an app that used midnight-js alone, or call-guard's pieces with names of its own. This version does not bring such data over, so it does not begin beside it by itself: without
// this a person who has taken part for months would read "this device holds no data", and be told to join as new. It is looked for when a contract is joined of which this version holds nothing, and it stops
// that join only: the same store can be that of another app at the same place (localhost). midnight-js seals the values and not the names of the rows, and those say the contract: no password, no value is read.
/** What midnight-js-level-private-state-provider 6.0.0 calls its database when the app says nothing (MN_LDB_DEFAULT_DB_NAME); in a browser browser-level puts "level-js-" in front. */
export const MIDNIGHT = 'midnight-level-db';
/** Rows that are there after a look at an empty store: what the official store notes of its encryption, and the salt of a journal. */
const NO_DATA = /__midnight_encryption_metadata__$|^salt$/, LOOK_MS = 5_000, /** Of a store that nobody named, so many rows are looked at. */ SOME = 10_000;
export interface OldStoreOptions { oldStores?: readonly string[]; startAsNewBeside?: readonly string[] }
/** The names to look for. Throws on what is not a list of names: a decision about somebody's data is not guessed from another value. */
export function oldNames(o: OldStoreOptions): string[] {
  for (const k of ['oldStores', 'startAsNewBeside'] as const) if (o[k] !== undefined && !(Array.isArray(o[k]) && o[k].every((x) => typeof x === 'string' && x.trim() !== ''))) throw new Error(`call-guard/start: ${k} is a list of names, for example ${k}: ['${MIDNIGHT}']`);
  return [...new Set([MIDNIGHT, ...(o.oldStores ?? [])])].filter((n) => !o.startAsNewBeside?.includes(n));
}
/** What a join is of. */
export interface OldAt { contractAddress: string; privateStateId?: string }
/** here: names of the stores that hold something of this contract. unsure: those of which nobody can say it. text: ./node: its own words, with the folders. */
/** odd: I904: stores nobody named, of which nobody can say whose they are: they stop nothing (an app beside this one may have them), and the developer hears their names. */
export interface OldFound { here: string[]; unsure: string[]; text?: string; odd?: string[] }
/** The join stops here. names: which stores it was. sure: that data of this contract is in one of them; else none of them could be read enough to say. */
export class OldStoreError extends Error {
  readonly names: readonly string[]; readonly sure: boolean;
  constructor({ here, unsure }: OldFound) {
    const names = [...here, ...unsure], list = names.map((n) => `"${n}"`).join(', '), sure = here.length > 0;
    super(`call-guard/start: ${sure ? `this device has data of this contract in ${here.map((n) => `"${n}"`).join(', ')}, which the app used without call-guard/start` : `this device has a store ${list}, which the app or another app at the same place used, and it cannot be told whether data of this contract is in it (it did not open, or its rows do not say)`}. This version does not bring such data over: nothing was opened with a password, written or sent for this contract. Keep the app as it was for whoever has such data. Only if what is in there may stay unused: startAsNewBeside: ${JSON.stringify(names)}`);
    this.name = 'OldStoreError'; this.names = names; this.sure = sure;
  }
}
/**
 * What the names of the rows of one store say (null: they could not be read). The rows of midnight-js are "!<store>!<contract>:<private state id>" and "!<store>!<contract>" for a signing key; versions that kept no
 * contract in the name have the id alone. A row that names another contract is not this one's, whatever its id. A journal of createCallGuard names its rows by a hash: this contract's can be recognised, and any other
 * may be this contract's under a scope of the app, so nobody can say.
 */
export function rowsSay(rows: readonly string[] | null, at: OldAt): 'none' | 'here' | 'unsure' {
  if (!rows) return 'unsure'; const address = addressOf(at.contractAddress).toLowerCase().replace(/^0x/, ''), id = at.privateStateId, slots = id === undefined ? [] : [at.contractAddress, address, address.toUpperCase()].map((a) => sha256hex(`${a}\0${id}`)) /* (a guard before I730 named it by the address as it was given) */; let unsure = false;
  for (const k of rows) {
    if (NO_DATA.test(k)) continue; const m = /^!([^!]+)!([^]*)$/.exec(k);
    if (!m) { if (slots.includes(lockKeyOf(k.replace(/#id$/, '')))) return 'here'; unsure = true; continue; }
    const row = m[2].replace(/^0x/, ''), low = row.toLowerCase(); if (low === address || low.startsWith(`${address}:`) || m[2] === id) return 'here';
  }
  return unsure ? 'unsure' : 'none';
}
/** The names of all rows of a database. null: it does not open or answer (locked, damaged), or has names that are no text. */
export const rowsOf = (idb: IDBFactory, name: string, most?: number) => new Promise<string[] | null>((ok) => {
  let db: IDBDatabase | undefined, over = false; const out: string[] = [], end = (x: string[] | null) => { if (over) return; over = true; clearTimeout(timer); try { db?.close(); } catch { /* closed already */ } ok(x); }, timer = setTimeout(() => end(null), LOOK_MS);
  try {
    const r = idb.open(name); let there = true; r.onupgradeneeded = () => { there = false; r.transaction?.abort(); }; r.onerror = () => end(there ? null : []); r.onblocked = () => end(null);
    r.onsuccess = () => {
      db = r.result; if (over) return db.close(); db.onversionchange = () => db!.close(); // (never in the way of the app's own)
      try {
        const all = Array.from(db.objectStoreNames); if (!all.length) return end([]); const t = db.transaction(all), text = (k: unknown) => (typeof k === 'string' ? k : k instanceof ArrayBuffer || ArrayBuffer.isView(k) ? new TextDecoder().decode(k as ArrayBuffer) : '');
        t.onerror = t.onabort = () => end(null); t.oncomplete = () => end(out);
        for (const n of all) { const q = t.objectStore(n).getAllKeys(undefined, most); q.onsuccess = () => { for (const k of q.result) out.push(text(k)); }; }
      } catch { end(null); }
    };
  } catch { end(null); }
});
/**
 * I490: which names need no look: those this version gave this app here (each time it began anew has its own: aside.ts), and those 0.1.x gave to an app of this very name, for which the start stopped already
 * (olderStores). Another name that only looks like them says nothing: an app may have called its own store "votes-call-guard".
 */
export const ownNames = (name: string, networkId: string) => { const old = [LEVEL(name), `${LEVEL(name)}-journal`], now = baseOf(name, networkId); return (given: string): boolean => { const n = given.replace(/^level-js-/, ''); return old.includes(n) || (n.startsWith(now) && /^(@\d+)?(-[a-z]+)?$/.test(n.slice(now.length))); }; };
/** I490: a set this version made for another app at the same place, or for another network: it has the secret of the device and a journal, by the names that only the start path gives them. */
const otherSet = (n: string, all: ReadonlySet<string>) => { const m = /^level-js-(.+-call-guard@.+)$/.exec(n); return !!m && all.has(`call-guard-vault-secret:${m[1]}`) && all.has(`${m[1]}-journal`); };
/** Browser: what the stores of these names hold of this contract. passed: the names of startAsNewBeside. own: ownNames(). A store of any other name counts only where a row of it names this contract (the app gave it a name and did not say so in oldStores). */
export async function oldStoresHere(names: readonly string[], at: OldAt, idb: IDBFactory, passed: readonly string[] = [], own: (n: string) => boolean = () => false): Promise<OldFound> {
  const out: OldFound = { here: [], unsure: [] }; const listed = await namesOf(idb), all = listed ?? [], set = new Set(all), has = async (n: string) => (listed ? set.has(n) : isThere(idb, n).catch(() => true)); // (not listed: asked one by one)
  for (const n of names) { const says = []; for (const db of new Set([`level-js-${n}`, n])) if (await has(db)) says.push(rowsSay(await rowsOf(idb, db), at)); if (says.includes('here')) out.here.push(n); else if (says.includes('unsure')) out.unsure.push(n); }
  const known = new Set([...names, ...passed].flatMap((n) => [n, `level-js-${n}`])), others = all.filter((n) => n && !known.has(n) && !own(n) && !otherSet(n, set));
  const odd = new Set<string>();
  await Promise.all(others.map(async (n) => { const says = rowsSay(await rowsOf(idb, n, SOME), at), bare = n.replace(/^level-js-/, ''); if (says === 'here' && !out.here.includes(bare)) out.here.push(bare); else if (says === 'unsure' && (n !== bare || /journal/i.test(n))) odd.add(bare); }));
  return odd.size ? { ...out, odd: [...odd] } : out;
}
