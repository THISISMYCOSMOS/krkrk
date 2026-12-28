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
