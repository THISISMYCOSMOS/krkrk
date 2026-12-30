// Browser journal: one encrypted record per (contract, private state) in IndexedDB. Every write is one readwrite
// transaction with durability 'strict' (Chrome's default is relaxed), and a call goes on only after the
// transaction completes. create() uses add(): it fails if the key exists. put/remove check the entry id inside
// the same transaction, so they are exact even across tabs.
// The id is the plaintext <key>#id record written in the same transaction as the box. I33 (나): a box without its #id cannot be checked, so
// put/remove(key, id) refuse it with nothing changed, and get/list report it unreadable (discard(key) removes it).
// A failed read inside the transaction aborts it: nothing is written.
import { encode, decode } from '../core/codec.ts';
import { inTime, putAside } from '../core/opening.ts';
import { checkPassword } from '../core/password.ts';
import { deriveKeys, deriveTagKey, isSalt, tagWith, newSalt, seal, unsealAny } from '../core/seal.ts';
import { type JournalEntry, type JournalStore, type JournalList, JournalUnreadableError, JournalOwnershipError, SALT_LOST, unread } from '../core/types.ts';

const ENTRIES = 'entries'; const META = 'meta'; /** I645, I671: in META, the entries that were there (key, and the end of its box: a later one has the same key) when a new salt had to be drawn: nobody can open those, in no tab, while that salt is the one (the old one may be put back). */ const LOST = 'salt.lost'; const tail = (box: unknown) => String(box).slice(-24);
const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
const done = (t: IDBTransaction) => new Promise<void>((ok, bad) => { t.oncomplete = () => ok(); t.onerror = () => bad(t.error ?? new Error('transaction failed')); t.onabort = () => bad(t.error ?? new Error('transaction aborted')); });
/** Commit nothing from t (already finished or aborted: nothing to do). */
const abort = (t: IDBTransaction) => { try { t.abort(); } catch { /* finished */ } };
const idOf = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const noId = (key: string) => new JournalUnreadableError(key, new Error('its record has no #id field (written with every entry), so whose call it is cannot be checked'));

/** I314: another page that deletes the database or brings it to a new version does not wait for this connection. (The next use of it opens it again, or says why not.) */
const yields = (db: IDBDatabase) => { db.onversionchange = () => db.close(); return db; };

/** I645: as the file journal says it (I563): in Node a warning, on a page in the console. */
const warn = (text: string) => { const p = (globalThis as any).process; if (typeof p?.emitWarning === 'function') p.emitWarning(text, { code: 'CALL_GUARD_NO_SALT' }); else console.warn(text); };
/** reopenable(): how long opening the database again may take. A deletion waiting for this connection holds it back. */
const REOPEN_MS = 2_000;

export class IndexedDbJournalStore implements JournalStore {
  private db!: Promise<IDBDatabase>;
  /** The key that seals first, then those of the password's other Unicode forms (read only): deriveKeys. */
  private k!: Promise<CryptoKey[]>;
  /** I31: the salt the key was derived from, compared with the database's by reopenable(). */
  private salt: string | undefined;
  /** I56: tag()'s key, derived once, when it is first asked for. */
  private tagKey: () => Promise<CryptoKey>;
  private name: string; private idb: IDBFactory;
  constructor(dbName: string, password: string, idb: IDBFactory = (globalThis as any).indexedDB) {
    this.name = dbName; this.idb = idb;
    if (!idb) throw new Error('call-guard: IndexedDB is not available');
    checkPassword(password);
    this.begin = () => {
      this.db = inTime(new Promise<IDBDatabase>((ok, bad) => {
        const r = idb.open(dbName, 1);
        r.onupgradeneeded = () => { r.result.createObjectStore(ENTRIES); r.result.createObjectStore(META); };
        r.onsuccess = () => ok(yields(r.result)); r.onerror = () => bad(r.error);
      }), dbName, (db) => db.close());
      this.salted = this.db.then(async (db) => {
        // Salt: created once, inside one transaction (add fails if another tab created it first).
        const t = db.transaction([META, ENTRIES], 'readwrite', { durability: 'strict' } as any); let lost: Record<string, string> = {}, some = 0, aside: string | undefined;
        const m = t.objectStore(META);
        let salt = await req(m.get('salt')) as string | undefined;
        if (!isSalt(salt)) { const os = t.objectStore(ENTRIES), [ks, vs] = await Promise.all([req(os.getAllKeys()), req(os.getAll())]); ks.map(String).forEach((k, i) => { if (!k.endsWith('#id')) { lost[k] = tail(vs[i]); some++; } }); if (salt !== undefined) aside = await putAside(m, salt); salt = newSalt(); if (some) m.put({ salt, boxes: lost }, LOST); m.put(salt, 'salt'); } // (I591; in one readwrite transaction)
        await done(t).then(() => { if (some) { warn(`call-guard: the journal database ${dbName} holds ${some} entr${some === 1 ? 'y' : 'ies'} and its salt was gone or damaged: they cannot be read without it (the password may be right). ${aside === undefined ? 'Nothing was in its place' : `What was in its place is kept beside it as "${aside}"`}; a new one was made for new entries`); } }, () => { salt = undefined; });
        if (!salt) salt = await req(db.transaction(META).objectStore(META).get('salt')) as string | undefined;
        if (!isSalt(salt)) throw new Error('call-guard: the journal database could not store its salt'); // (a key without it would be another one after a reload)
        return (this.salt = salt);
      });
      this.k = this.salted.then((salt) => deriveKeys(password, salt));
      const mine = this.k; mine.catch(() => { if (this.k === mine) this.dead = true; });
    };
    this.begin();
    let t: Promise<CryptoKey> | undefined; this.tagKey = () => (t ??= this.key().then(() => deriveTagKey(password, this.salt!)).catch((e) => { t = undefined; throw e; }));
  }
  private begin: () => void; private dead = false; private salted!: Promise<string>;
  /** I334: a database that did not open, or whose salt could not be read, is asked again at the next use: one failed read at the start must not stand until a reload. */
  private key(): Promise<CryptoKey[]> { if (this.dead) { this.dead = false; this.begin(); } return this.k; }
  async tag(text: string) { return tagWith(await this.tagKey(), text); }
  /**
   * I31 (ACCEPTANCE-RC3 #7): null when a reload can read what this object reads. This tab's key stays in memory, so after
   * the site data was cleared (the salt with it) its entries still read fine here, and nobody can read them after a
   * reload. So the database is opened again by name, as a reload would (never made: a missing one stays missing), and its
   * salt must be the one the key came from, and the entry must be there. Else why not. Never throws, waits REOPEN_MS at most.
   */
  async reopenable(key?: string, id?: string): Promise<string | null> {
    try { await this.key(); } catch (err) { return `the journal database could not be opened (${String((err as Error)?.message ?? err).slice(0, 120)})`; }
    let timer: ReturnType<typeof setTimeout> | undefined; let late = false; let made = false; let open: IDBDatabase | undefined;
    const look = async (): Promise<string | null> => {
      const db = await new Promise<IDBDatabase>((ok, bad) => {
        const r = this.idb.open(this.name, 1);
        r.onupgradeneeded = () => { made = true; r.transaction!.abort(); }; // it was gone: nothing is made here
        r.onsuccess = () => { if (late) r.result.close(); else ok(r.result); };
        r.onerror = (ev) => { (ev as any).preventDefault?.(); bad(r.error); };
      });
      open = db;
      const t = db.transaction([META, ENTRIES], 'readonly');
      const [salt, there] = await Promise.all([req(t.objectStore(META).get('salt')), key === undefined ? undefined : req(t.objectStore(ENTRIES).get(`${key}#id`))]);
      if (!salt) return 'the journal database holds no salt any more (site data cleared?): no entry can be read after a reload';
      if (salt !== this.salt) return 'the journal database holds another salt than the one its entries were sealed with (cleared and made again?): they cannot be read after a reload';
      return key === undefined || there === id ? null : 'the journal database, opened again, does not hold this entry';
    };
    try {
      return await Promise.race([look(), new Promise<string>((ok) => { timer = setTimeout(() => { late = true; ok(`the journal database could not be opened again within ${REOPEN_MS / 1000} s`); }, REOPEN_MS); })]);
    } catch (err) {
      return made ? 'the journal database is gone (deleted?): no entry can be read after a reload' : `the journal database could not be opened again (${String((err as Error)?.message ?? err).slice(0, 120)})`;
    } finally { clearTimeout(timer); open?.close(); }
  }
  private async tx(mode: IDBTransactionMode) {
    const start = (db: IDBDatabase) => db.transaction(ENTRIES, mode, { durability: 'strict' } as any);
    let t: IDBTransaction;
    void this.key(); await this.salted; // (with its salt, or nothing; what is in it is opened with the key, which takes longer)
    try { t = start(await this.db); }
    catch (err) { if ((err as Error)?.name !== 'InvalidStateError') throw err; t = start(await (this.opening ??= this.again().finally(() => { this.opening = undefined; }))); }
    return { t, s: t.objectStore(ENTRIES) };
  }
  private opening: Promise<IDBDatabase> | undefined;
  /**
   * I314: the browser may close a connection at any time (storage under pressure, a page that slept: Safari), and until a reload every use of it
   * failed. It is opened again, only as the one it was: a page whose site data was cleared goes on after a reload, or an empty journal would let
   * a request go twice, and its entries would be sealed with a key no reload can make again (I31).
   */
  private async again(): Promise<IDBDatabase> {
    const no = (why: string, cause?: unknown) => new Error(`call-guard: ${why}; reload this page`, { cause }); let made = false;
    const db = await inTime(new Promise<IDBDatabase>((ok, bad) => {
      const r = this.idb.open(this.name, 1);
      r.onupgradeneeded = () => { made = true; r.transaction!.abort(); }; // nothing is made here
      r.onsuccess = () => ok(yields(r.result));
      r.onerror = (ev) => { (ev as any).preventDefault?.(); bad(made ? no('the journal database is gone (site data cleared?)') : r.error?.name === 'VersionError' ? no('the journal database was opened by a newer version of this app', r.error) : r.error); };
    }), this.name, (late) => late.close());
    await this.k; const salt = await req(db.transaction(META).objectStore(META).get('salt'));
    if (salt !== this.salt) { db.close(); throw no('the journal database was cleared and made again by another page'); }
    this.db = Promise.resolve(db); return db;
  }
  /** Decrypt a box read under key, with the #id record read beside it. Unreadable unless it decrypts to an entry for
   *  this key whose id the #id record holds (the id put/remove check). */
  private async open(key: string, raw: unknown, id: unknown): Promise<JournalEntry | null> {
    if (raw === undefined || raw === null) return null;
    const keys = await this.key(); let e: JournalEntry; // (its failing says nothing about this entry: I334)
    try { e = decode<JournalEntry>(await unsealAny(keys, String(raw))); } catch (err) { const gone = await this.db.then((db) => req(db.transaction(META).objectStore(META).get(LOST))).catch(() => undefined) as { salt: string; boxes: Record<string, string> } | undefined; throw new JournalUnreadableError(key, gone?.salt === this.salt && gone?.boxes?.[key] === tail(raw) ? new Error(SALT_LOST) : err); }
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
    const box = await seal((await this.key())[0], encode(e));
    // readwrite transactions on one store run one at a time (also across tabs): check-then-add is exact.
    const { t, s } = await this.tx('readwrite');
    if (await req(s.getKey(e.key)) !== undefined) { t.abort(); return false; }
    s.add(box, e.key); s.put(e.id, `${e.key}#id`);
    await done(t); return true;
  }
  async put(e: JournalEntry) {
    const box = await seal((await this.key())[0], encode(e));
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
      try { const e = await this.open(k, vals[i], ids.get(k)); if (e) out.entries.push(e); } catch (err) { out.unreadable.push(unread(k, err)); }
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
    try { const c = this.channel(); c?.postMessage(0); c?.close(); } catch { /* only a hint */ }
  }
  /** I306. Every connection to this database hears it, this page's own too. (unref: Node, where it would keep the process alive) */
  private channel(): BroadcastChannel | undefined { return typeof BroadcastChannel === 'function' ? new BroadcastChannel(`call-guard:${this.name}`) : undefined; }
  onRemoved(fn: () => void): () => void { const c = this.channel(); if (!c) return () => {}; c.onmessage = () => fn(); (c as { unref?(): void }).unref?.(); return () => c.close(); }
}
