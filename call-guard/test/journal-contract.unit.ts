// Journal store contract (I9, I33 나): the same table run against FileJournalStore, MemoryJournalStore and
// IndexedDbJournalStore (fake-indexeddb, as in test/idb.unit.ts).
//   node test/journal-contract.unit.ts
//
// For each state of one key (none / this call's entry / another call's entry / an entry whose id cannot be read / a
// read that fails with an I/O error) it runs put(e), remove(key, id), remove(key) and get(key), and checks the result
// AND the raw storage of that key. Only "none" is none: when the current entry's id cannot be read (decryption failure,
// damaged record, I/O error, IndexedDB box without its #id), put and remove(key, id) throw and change nothing. Only
// remove(key) without an id removes unread (discard of an unreadable entry).
// I/O errors are injected below the store: node:fs readFileSync (file), the Map's get (memory), IDBObjectStore get/getKey
// requests that fail asynchronously (IndexedDB).
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FileJournalStore } from '../src/journal/file.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { IndexedDbJournalStore } from '../src/journal/indexeddb.ts';
import { JournalUnreadableError, JournalOwnershipError, type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { keyOf } from '../src/core/hash.ts';

const PW = 'contract-journal-password';
const ent = (key: string, id: string, phase: JournalEntry['phase'] = 'built'): JournalEntry => ({
  key, id, contractAddress: 'c', privateStateId: 'ps', circuitId: 'x', phase, owner: { pid: 1, host: 'h', run: 'r' },
  nextPrivateState: { n: 1n, id }, createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
});
const ioError = () => Object.assign(new Error('EIO: i/o error, read (injected)'), { code: 'EIO' });

// What one operation must do. `throws` always means: and the raw storage of the key is unchanged.
type Want = 'written' | 'gone' | 'unchanged' | { throws: 'owner' | 'unreadable' | 'io' };
type GetWant = 'A' | null | 'unreadable' | 'io';
interface Row { put: Want; removeId: Want; removeAll: Want; get: GetWant; why: string }
const OWNER = { throws: 'owner' } as const, UNREADABLE = { throws: 'unreadable' } as const, IO = { throws: 'io' } as const;

// The common table. The operation's call is id 'A'; put writes A again with phase 'submitting'.
const COMMON: Record<string, Row> = {
  none: { put: 'written', removeId: 'unchanged', removeAll: 'unchanged', get: null, why: 'no entry: put re-creates it, remove has nothing to do' },
  same: { put: 'written', removeId: 'gone', removeAll: 'gone', get: 'A', why: 'this call\'s entry' },
  other: { put: OWNER, removeId: 'unchanged', removeAll: 'gone', get: 'A', why: 'another call\'s entry (B): put refused, remove(key, A) leaves it' },
  unverifiable: { put: UNREADABLE, removeId: UNREADABLE, removeAll: 'gone', get: 'unreadable', why: 'id cannot be read' },
  eio: { put: IO, removeId: IO, removeAll: 'gone', get: 'io', why: 'this call\'s entry, but reading it fails (I/O)' },
};

interface Harness {
  name: string;
  store: JournalStore;
  /** How this store makes "an entry whose id cannot be read" (and its extra states). */
  seed(key: string, row: string): Promise<void>;
  /** The raw storage of key, read around the store (and around any injected failure). */
  snap(key: string): Promise<string>;
  failReads(key: string | null): void;
  extra: Record<string, Row>;
  unverifiableIs: string;
}

async function seedCommon(h: Harness, key: string, row: string) {
  if (row === 'same' || row === 'eio') assert.equal(await h.store.create(ent(key, 'A')), true);
  if (row === 'other') assert.equal(await h.store.create(ent(key, 'B')), true);
}

// ---------- file ----------
const fs = createRequire(import.meta.url)('node:fs');
const realRead = fs.readFileSync;
let fileFail: string | null = null;
fs.readFileSync = (p: any, ...r: any[]) => { if (fileFail && String(p).endsWith(`${fileFail}.entry`)) throw ioError(); return realRead(p, ...r); };
syncBuiltinESMExports();

async function fileHarness(): Promise<Harness> {
  const dir = mkdtempSync(path.join(tmpdir(), 'contract-file-'));
  const store = new FileJournalStore(dir, PW);
  const foreign = new FileJournalStore(mkdtempSync(path.join(tmpdir(), 'contract-foreign-')), 'another journal password');
  const h: Harness = {
    name: 'file', store, unverifiableIs: 'sealed under another password (decryption fails)',
    async seed(key, row) {
      await seedCommon(h, key, row);
      if (row === 'unverifiable') { await foreign.create(ent(key, 'A')); fs.writeFileSync(path.join(dir, `${key}.entry`), realRead(path.join((foreign as any).dir, `${key}.entry`), 'utf8')); }
      if (row === 'empty') fs.writeFileSync(path.join(dir, `${key}.entry`), '');
    },
    async snap(key) {
      // every name of this key (entry, op lock, tmp files) and the entry's bytes
      const names = fs.readdirSync(dir).filter((f: string) => f.startsWith(key)).sort();
      const f = path.join(dir, `${key}.entry`);
      return JSON.stringify({ names, entry: fs.existsSync(f) ? realRead(f, 'utf8') : null });
    },
    failReads(key) { fileFail = key; },
    extra: {
      // An empty file is never a call's entry (create() links whole files); a young one may be an old create() still
      // writing (test/twoproc/repro-empty-create.ts), so put does not write over it and remove(key, id) leaves it.
      empty: { put: OWNER, removeId: 'unchanged', removeAll: 'gone', get: null, why: 'empty file (an old create() in progress or its debris)' },
    },
  };
  return h;
}

// ---------- memory ----------
class FailingMap extends Map<string, string> {
  fail: string | null = null;
  override get(k: string) { if (k === this.fail) throw ioError(); return super.get(k); }
}
async function memoryHarness(): Promise<Harness> {
  const store = new MemoryJournalStore(); const m = new FailingMap(); store.m = m;
  const h: Harness = {
    name: 'memory', store, unverifiableIs: 'not a decodable entry',
    async seed(key, row) { await seedCommon(h, key, row); if (row === 'unverifiable') m.set(key, 'not a journal entry'); },
    async snap(key) { return JSON.stringify(Map.prototype.get.call(m, key) ?? null); },
    failReads(key) { m.fail = key; },
    extra: {},
  };
  return h;
}

// ---------- IndexedDB ----------
const IDBP = (globalThis as any).IDBObjectStore.prototype;
const realGet = IDBP.get, realGetKey = IDBP.getKey;
let idbFail: string | null = null;
const idbFailing = (k: unknown) => idbFail !== null && (k === idbFail || k === `${idbFail}#id`);
// A request that fails later, as a read error does: its transaction gets no write, and the store must not commit one.
const failedRequest = () => { const r: any = { error: new DOMException('EIO: injected read failure', 'UnknownError'), result: undefined }; setTimeout(() => r.onerror?.({ target: r })); return r; };
IDBP.get = function (k: unknown) { return idbFailing(k) ? failedRequest() : realGet.call(this, k); };
IDBP.getKey = function (k: unknown) { return idbFailing(k) ? failedRequest() : realGetKey.call(this, k); };

async function idbHarness(): Promise<Harness> {
  const store = new IndexedDbJournalStore('contract', PW);
  await store.list(); // database and salt exist
  const db: IDBDatabase = await new Promise((ok, bad) => { const r = indexedDB.open('contract'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  const raw = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void) => new Promise<T | undefined>((ok, bad) => {
    const t = db.transaction('entries', mode); const r = fn(t.objectStore('entries')); let v: T | undefined;
    if (r) r.onsuccess = () => { v = r.result; };
    t.oncomplete = () => ok(v); t.onerror = () => bad(t.error); t.onabort = () => bad(t.error);
  });
  const h: Harness = {
    name: 'indexeddb', store, unverifiableIs: 'a box without its #id record',
    async seed(key, row) {
      await seedCommon(h, key, row);
      if (row === 'unverifiable') { await store.create(ent(key, 'A')); await raw('readwrite', (s) => { s.delete(`${key}#id`); }); }
      // the #id record is the id put/remove check (in the transaction, where the box cannot be decrypted)
      if (row === 'undecryptable') await raw('readwrite', (s) => { s.put('not an envelope', key); s.put('A', `${key}#id`); });
      if (row === 'mismatch') { await store.create(ent(key, 'A')); await raw('readwrite', (s) => { s.put('B', `${key}#id`); }); }
    },
    async snap(key) {
      const box = await raw('readonly', (s) => s.get(key)); const id = await raw('readonly', (s) => s.get(`${key}#id`));
      return JSON.stringify({ box: box ?? null, id: id ?? null });
    },
    failReads(key) { idbFail = key; },
    extra: {
      // The box does not decrypt but its #id is A: whose entry it is can be checked, so A may rewrite or remove it.
      undecryptable: { put: 'written', removeId: 'gone', removeAll: 'gone', get: 'unreadable', why: 'box does not decrypt, #id says A' },
      // #id says B beside A's box (never written by call-guard): put/remove follow the #id; get reports it unreadable.
      mismatch: { put: OWNER, removeId: 'unchanged', removeAll: 'gone', get: 'unreadable', why: '#id B beside an entry of A' },
    },
  };
  return h;
}

// ---------- run the table ----------
type Op = 'put' | 'removeId' | 'removeAll' | 'get';
const OPS: Op[] = ['put', 'removeId', 'removeAll', 'get'];
const label: Record<Op, string> = { put: 'put(A)', removeId: 'remove(k, A)', removeAll: 'remove(k)', get: 'get(k)' };

function kindOf(err: unknown): 'owner' | 'unreadable' | 'io' | string {
  if (err instanceof JournalOwnershipError) return 'owner';
  if (err instanceof JournalUnreadableError) return 'unreadable';
  if (/injected/.test(String((err as Error)?.message))) return 'io';
  return `unexpected ${String((err as Error)?.stack ?? err)}`;
}

let cases = 0;
for (const make of [fileHarness, memoryHarness, idbHarness]) {
  const h = await make();
  const rows = { ...COMMON, ...h.extra };
  for (const [row, want] of Object.entries(rows)) {
    const said: string[] = [];
    for (const op of OPS) {
      const key = keyOf('contract', `${h.name}:${row}:${op}`);
      await h.seed(key, row);
      const before = await h.snap(key);
      if (row === 'eio') h.failReads(key);
      let err: unknown = null; let got: JournalEntry | null | undefined;
      try {
        if (op === 'put') await h.store.put(ent(key, 'A', 'submitting'));
        else if (op === 'removeId') await h.store.remove(key, 'A');
        else if (op === 'removeAll') await h.store.remove(key);
        else got = await h.store.get(key);
      } catch (e) { err = e; }
      h.failReads(null);
      const after = await h.snap(key);
      const where = `[${h.name}] ${row} (${want.why}): ${label[op]}`;
      if (op === 'get') {
        const g = want.get;
        if (g === 'unreadable' || g === 'io') assert.equal(kindOf(err), g, `${where}: expected ${g}`);
        else { assert.equal(err, null, `${where}: threw ${kindOf(err)}`); assert.equal(got?.id ?? null, g === 'A' ? (row === 'other' ? 'B' : 'A') : null, where); }
        assert.equal(after, before, `${where}: get changed the storage`);
        said.push(`get ${g === 'A' ? 'reads it' : g === null ? 'null' : `throws ${g}`}`);
      } else {
        const w = want[op];
        if (typeof w === 'object') {
          assert.equal(kindOf(err), w.throws, `${where}: expected to throw ${w.throws}`);
          assert.equal(after, before, `${where}: threw but changed the storage`);
          said.push(`${label[op]} throws ${w.throws}, no change`);
        } else {
          assert.equal(err, null, `${where}: threw ${kindOf(err)}`);
          if (w === 'unchanged') assert.equal(after, before, `${where}: changed the storage`);
          if (w === 'gone') { assert.equal(after, await h.snap(keyOf('contract', 'never-used')), `${where}: something of the key is left`); assert.equal(await h.store.get(key), null, where); }
          if (w === 'written') { const e = await h.store.get(key); assert.equal(e?.id, 'A', where); assert.equal(e?.phase, 'submitting', where); }
          said.push(`${label[op]} ${w}`);
        }
      }
      cases++;
    }
    console.log(`ok [${h.name}] ${row}${row === 'unverifiable' ? ` (${h.unverifiableIs})` : ''}: ${said.join('; ')}`);
  }
}
IDBP.get = realGet; IDBP.getKey = realGetKey; fs.readFileSync = realRead; syncBuiltinESMExports();
console.log(`ok journal contract: ${cases} cases over 3 stores (none / same id / other id / unverifiable / read EIO + store-specific states x put, remove(k, id), remove(k), get); a failed id check changes nothing`);
