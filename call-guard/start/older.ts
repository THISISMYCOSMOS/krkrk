// call-guard/start: data that a version before 0.2.0 left on this device (INVARIANTS I331). Its stores have other names (one set for every network: `<name>-call-guard`), so nothing here would open them, and a
// person who has used the app for months would read "this device holds no data" and "join as new". So the start looks for these names, opens none of them, and stops with a sentence until the person decides.
// Whose they are is not asked (the account stands in no name): one more account on the same browser is asked as well, once.
import { baseOf } from './aside.ts';

/** What 0.1.x called its stores: the official state store and the journal (what a request was written to first). */
const LEVEL = (name: string) => `${name}-call-guard`, NAMES = (name: string) => [`level-js-${LEVEL(name)}`, `${LEVEL(name)}-journal`];
/** For a browser without indexedDB.databases(): opened without making it. */
const isThere = (idb: IDBFactory, name: string) => new Promise<boolean>((ok) => {
  let there = true; const r = idb.open(name); r.onupgradeneeded = () => { there = false; r.transaction!.abort(); }; r.onerror = () => ok(there); r.onsuccess = () => { r.result.close(); ok(there); }; r.onblocked = () => ok(true);
});

/** null: nothing of an older version, or this version has begun beside it already. aside: somebody pressed "OK" here (it says for which account). Nothing is made or changed by looking. */
export async function olderStores(name: string, networkId: string, idb: IDBFactory): Promise<{ aside: boolean } | null> {
  const first = baseOf(name, networkId), all = [...NAMES(name), `${first}-journal`, `${first}-aside`]; let has: (n: string) => boolean;
  try { const names = new Set((await idb.databases()).map((x) => x.name)); has = (n) => names.has(n); } catch { const names = new Set<string>(); for (const n of all) if (await isThere(idb, n)) names.add(n); has = (n) => names.has(n); }
  return NAMES(name).some(has) && !has(`${first}-journal`) ? { aside: has(`${first}-aside`) } : null;
}
/** Node: the folders in which 0.1.x's state store would be: 0.1.x had no start path for Node, so the app put it there, or left it where the program was started. */
export const olderFolders = (name: string, dirs: readonly string[], join: (...p: string[]) => string): string[] => dirs.map((d) => join(d, LEVEL(name)));

// ---- G1 (I388-I390): the store of an app that used midnight-js alone, or call-guard's pieces with names of its own. This version does not bring such data over, so it does not begin beside it by itself: without
// this a person who has taken part for months would read "this device holds no data", and be told to join as new. Whether anything is in it is all that is looked at: no password, no row is opened, nothing is made.
/** What midnight-js-level-private-state-provider 6.0.0 calls its database when the app says nothing (MN_LDB_DEFAULT_DB_NAME); in a browser browser-level puts "level-js-" in front. */
export const MIDNIGHT = 'midnight-level-db';
/** Rows that are there after a look at an empty store: what the official store notes of its encryption, and the salt of a journal. */
const NO_DATA = /__midnight_encryption_metadata__$|^salt$/, LOOK_MS = 5_000;
export interface OldStoreOptions { oldStores?: readonly string[]; startAsNewBeside?: readonly string[] }
/** The names to look for. Throws on what is not a list of names: a decision about somebody's data is not guessed from another value. */
export function oldNames(o: OldStoreOptions): string[] {
  for (const k of ['oldStores', 'startAsNewBeside'] as const) if (o[k] !== undefined && !(Array.isArray(o[k]) && o[k].every((x) => typeof x === 'string' && x.trim() !== ''))) throw new Error(`call-guard/start: ${k} is a list of names, for example ${k}: ['${MIDNIGHT}']`);
  return [...new Set([MIDNIGHT, ...(o.oldStores ?? [])])].filter((n) => !o.startAsNewBeside?.includes(n));
}
/** The start stops here. names: which stores were found. */
export class OldStoreError extends Error {
  readonly names: readonly string[];
  constructor(names: readonly string[]) { super(`call-guard/start: this device has data in ${names.map((n) => `"${n}"`).join(', ')}, which the app (or another app at the same place) used without call-guard/start. This version does not bring it over: nothing was opened with a password, written or sent. Keep the app as it was for whoever has such data. Only if that data may stay unused: startAsNewBeside: ${JSON.stringify(names)}`); this.name = 'OldStoreError'; this.names = names; }
}
/** Whether a database holds a row that is data. One that does not open or answer (locked, damaged) counts as data: nobody can say that it is empty. */
const holds = (idb: IDBFactory, name: string) => new Promise<boolean>((ok) => {
  let db: IDBDatabase | undefined, over = false; const end = (x: boolean) => { if (over) return; over = true; clearTimeout(timer); try { db?.close(); } catch { /* closed already */ } ok(x); }, timer = setTimeout(() => end(true), LOOK_MS);
  try {
    const r = idb.open(name); let there = true; r.onupgradeneeded = () => { there = false; r.transaction?.abort(); }; r.onerror = () => end(there); r.onblocked = () => end(true);
    r.onsuccess = () => {
      db = r.result; if (over) return db.close(); db.onversionchange = () => db!.close(); // (never in the way of the app's own)
      try {
        const all = Array.from(db.objectStoreNames); if (!all.length) return end(false); const t = db.transaction(all), text = (k: unknown) => (typeof k === 'string' ? k : k instanceof ArrayBuffer || ArrayBuffer.isView(k) ? new TextDecoder().decode(k as ArrayBuffer) : '');
        t.onerror = t.onabort = () => end(true); t.oncomplete = () => end(false);
        for (const n of all) { const q = t.objectStore(n).getAllKeys(undefined, 1_000); q.onsuccess = () => { if (q.result.length === 1_000 || q.result.some((k) => !NO_DATA.test(text(k)))) end(true); }; }
      } catch { end(true); }
    };
  } catch { end(true); }
});
/** Browser: which of these names hold data here. begun: the journals of the first set and of the one this account goes on with: where one is there, this version has begun on this device, and nobody is asked again. */
export async function oldStoresHere(names: readonly string[], begun: readonly string[], idb: IDBFactory): Promise<string[]> {
  if (!names.length) return []; let has: ((n: string) => boolean) | undefined; try { const all = new Set((await idb.databases()).map((x) => x.name)); has = (n) => all.has(n); } catch { /* asked one by one */ }
  for (const b of begun) if (has ? has(b) : await isThere(idb, b)) return [];
  const out: string[] = []; for (const n of names) for (const db of new Set([`level-js-${n}`, n])) if ((!has || has(db)) && await holds(idb, db)) { out.push(n); break; }
  return out;
}
