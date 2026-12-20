// Browser journal: one encrypted record per (contract, private state) in IndexedDB. Every write is one readwrite
// transaction with durability 'strict' (Chrome's default is relaxed), and a call goes on only after the
// transaction completes. create() uses add(): it fails if the key exists. put/remove check the entry id inside
// the same transaction, so they are exact even across tabs.
// The id is the plaintext <key>#id record written in the same transaction as the box by every version of this store
// (since it was added, 1d50b5f, still labelled 0.1.0-rc1). I33 (나): a box without its #id cannot be checked, so
// put/remove(key, id) refuse it with nothing changed, and get/list report it unreadable (discard(key) removes it).
// A failed read inside the transaction aborts it: nothing is written.
import { encode, decode } from '../core/codec.ts';
import { deriveKey, newSalt, seal, unseal } from '../core/seal.ts';
import { type JournalEntry, type JournalStore, type JournalList, JournalUnreadableError, JournalOwnershipError } from '../core/types.ts';

const ENTRIES = 'entries'; const META = 'meta';
const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
const done = (t: IDBTransaction) => new Promise<void>((ok, bad) => { t.oncomplete = () => ok(); t.onerror = () => bad(t.error ?? new Error('transaction failed')); t.onabort = () => bad(t.error ?? new Error('transaction aborted')); });
/** Commit nothing from t (already finished or aborted: nothing to do). */
const abort = (t: IDBTransaction) => { try { t.abort(); } catch { /* finished */ } };
const idOf = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const noId = (key: string) => new JournalUnreadableError(key, new Error('its record has no #id field (written with every entry), so whose call it is cannot be checked'));

export class IndexedDbJournalStore implements JournalStore {
  private db: Promise<IDBDatabase>;
  private k: Promise<CryptoKey>;
  constructor(dbName: string, password: string, idb: IDBFactory = (globalThis as any).indexedDB) {
    if (!idb) throw new Error('call-guard: IndexedDB is not available');
    if (!password || password.length < 12) throw new Error('journal password must be at least 12 characters');
    this.db = new Promise((ok, bad) => {
      const r = idb.open(dbName, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(ENTRIES); r.result.createObjectStore(META); };
      r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
    });
    this.k = this.db.then(async (db) => {
      // Salt: created once, inside one transaction (add fails if another tab created it first).
      const t = db.transaction(META, 'readwrite', { durability: 'strict' } as any);
      const m = t.objectStore(META);
      let salt = await req(m.get('salt')) as string | undefined;
      if (!salt) { salt = newSalt(); m.add(salt, 'salt'); }
      await done(t).catch(async () => { salt = undefined; });
      if (!salt) salt = await req(db.transaction(META).objectStore(META).get('salt')) as string;
      return deriveKey(password, salt);
    });
    this.k.catch(() => {});
  }
  private async tx(mode: IDBTransactionMode) {
    const db = await this.db;
    const t = db.transaction(ENTRIES, mode, { durability: 'strict' } as any);
    return { t, s: t.objectStore(ENTRIES) };
  }
  /** Decrypt a box read under key, with the #id record read beside it. Unreadable unless it decrypts to an entry for
   *  this key whose id the #id record holds (the id put/remove check). */
  private async open(key: string, raw: unknown, id: unknown): Promise<JournalEntry | null> {
    if (raw === undefined || raw === null) return null;
    let e: JournalEntry;
    try { e = decode<JournalEntry>(await unseal(await this.k, String(raw))); } catch (err) { throw new JournalUnreadableError(key, err); }
    if (e?.key !== key) throw new JournalUnreadableError(key, new Error(`entry key ${String(e?.key).slice(0, 12)}… does not match its record key`));
    if (idOf(id) === undefined) throw noId(key);
    if (e.id !== id) throw new JournalUnreadableError(key, new Error('its #id field does not match the entry'));
    return e;
  }
  /** Inside a readwrite transaction: is there a box under key, and the plaintext id beside it. Absent only without a box. */
  private async owner(s: IDBObjectStore, key: string): Promise<{ present: false } | { present: true; id: string | undefined }> {
    if (await req(s.getKey(key)) === undefined) return { present: false };
    return { present: true, id: idOf(await req(s.get(`${key}#id`))) };
  }
  async create(e: JournalEntry) {
    const box = await seal(await this.k, encode(e));
    // readwrite transactions on one store run one at a time (also across tabs): check-then-add is exact.
    const { t, s } = await this.tx('readwrite');
    if (await req(s.getKey(e.key)) !== undefined) { t.abort(); return false; }
    s.add(box, e.key); s.put(e.id, `${e.key}#id`);
    await done(t); return true;
  }
  async put(e: JournalEntry) {
    const box = await seal(await this.k, encode(e));
    // Read the current entry's id in the same transaction. Its decryption is async, so the id is kept beside the
    // box as a plain field (the id is a random UUID: no private data).
    const { t, s } = await this.tx('readwrite');
    let cur;
    try { cur = await this.owner(s, e.key); } catch (err) { abort(t); throw err; } // I33 (나): nothing written
    if (cur.present && cur.id === undefined) { abort(t); throw noId(e.key); }
    if (cur.present && cur.id !== e.id) { abort(t); throw new JournalOwnershipError(e.key); }
    s.put(box, e.key); s.put(e.id, `${e.key}#id`);
    await done(t);
  }
  async get(key: string) {
    const { s } = await this.tx('readonly');
    const raw = await req(s.get(key));
    if (raw === undefined || raw === null) return null;
    return this.open(key, raw, await req(s.get(`${key}#id`)));
  }
  async list() {
    const { s } = await this.tx('readonly');
    const [keys, vals] = await Promise.all([req(s.getAllKeys()), req(s.getAll())]);
    const out: JournalList = { entries: [], unreadable: [] };
    const ids = new Map<string, unknown>();
    for (let i = 0; i < keys.length; i++) { const k = String(keys[i]); if (k.endsWith('#id')) ids.set(k.slice(0, -3), vals[i]); }
    for (let i = 0; i < keys.length; i++) {
      const k = String(keys[i]); if (k.endsWith('#id')) continue;
      try { const e = await this.open(k, vals[i], ids.get(k)); if (e) out.entries.push(e); } catch (err) { out.unreadable.push({ key: k, error: String((err as Error).message).slice(0, 200) }); }
    }
    out.entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return out;
  }
  /** With id: only if the box's #id is that call (none or another call: nothing changes; no #id or a failed read:
   *  throws, nothing changes). Without id: removes the record and its #id unread. */
  async remove(key: string, id?: string) {
    const { t, s } = await this.tx('readwrite');
    if (id !== undefined) {
      let cur;
      try { cur = await this.owner(s, key); } catch (err) { abort(t); throw err; } // I33 (나): nothing removed
      if (!cur.present) { abort(t); return; }
      if (cur.id === undefined) { abort(t); throw noId(key); }
      if (cur.id !== id) { abort(t); return; }
    }
    s.delete(key); s.delete(`${key}#id`);
    await done(t);
  }
}
