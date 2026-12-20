// lab browser storage: IndexedDB of the page's profile (survives a closed tab; same browser context = same device).
// Values are stored as codec text (bigint / Uint8Array exact). No node: imports.
import { encode, decode } from '../../src/seal.ts';
import type { Kv, LabStorage } from './contract.ts';

function db(name: string): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  });
}
function req<T>(r: IDBRequest<T>): Promise<T> { return new Promise((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); }

export class BrowserKv implements Kv {
  private d: Promise<IDBDatabase>;
  readonly name: string;
  constructor(name: string) { this.name = name; this.d = db(name); }
  private async st(mode: IDBTransactionMode) { return (await this.d).transaction('kv', mode).objectStore('kv'); }
  async get(k: string) { const s = await req((await this.st('readonly')).get(k)); return s === undefined ? null : decode(s as string); }
  async set(k: string, v: unknown) { await req((await this.st('readwrite')).put(encode(v), k)); }
  async delete(k: string) { await req((await this.st('readwrite')).delete(k)); }
  async keys() { return (await req((await this.st('readonly')).getAllKeys())).map(String); }
  async clear() { await req((await this.st('readwrite')).clear()); }
}

export function browserStorage(id: string): LabStorage {
  return { id, kind: 'browser', dir: `lab-${id}`, kv: (name) => new BrowserKv(`lab-${id}-${name}`) };
}
