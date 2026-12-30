// call-guard/start: the second place of every private state and signing key (INVARIANTS I80-I84, vault CopyStore).
// The official Level store writes to IndexedDB without asking for strict durability, and nothing it offers asks for it: after a
// power cut or a crash of the operating system its last writes can be gone although they were read back. The journal entry of a
// call is removed right after such a write, so a landed state could be lost with both. Here every accepted value is written
// with durability 'strict' first; the vault puts it back when its store turns out to have gone behind it.
// Encrypted with the same password as the journal, under names that say nothing (HMAC). Not in a backup file: it holds nothing
// the vault does not, except the one value the app replaced last (kept, I84).
import { inTime, putAside } from '../src/core/opening.ts';
import { deriveKeys, isSalt, unsealAny } from '../src/core/seal.ts';
import { decode, deriveTagKey, encode, newSalt, seal, tagWith } from '../src/seal.ts';
import { CopyDamagedError, type CopyStore, type StateCopy } from '../vault/index.ts';

const ROWS = 'copies', META = 'meta', STRICT = { durability: 'strict' } as IDBTransactionOptions;
const req = <T>(r: IDBRequest<T>) => new Promise<T>((ok, bad) => { r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
const done = (t: IDBTransaction) => new Promise<void>((ok, bad) => { t.oncomplete = () => ok(); t.onerror = () => bad(t.error ?? new Error('transaction failed')); t.onabort = () => bad(t.error ?? new Error('transaction aborted')); });

/** What was read under this name; what does not open, or has another name in it, is damaged and nothing else is (I333). */
export async function whole<T extends { name: string }>(name: string, open: () => Promise<T>): Promise<T> {
  let c: T; try { c = await open(); } catch (e) { throw new CopyDamagedError(e); }
  if (c?.name !== name) throw new CopyDamagedError(new Error('call-guard/start: a copy is not under its own name')); return c;
}
/** In IndexedDB. Opened at the first use; a database that cannot be opened makes every call throw, which the vault takes as no answer (I333). */
export function idbCopies(dbName: string, password: string, idb: IDBFactory = (globalThis as any).indexedDB): CopyStore {
  let opened: Promise<{ db: IDBDatabase; seals: CryptoKey[]; tag: CryptoKey }> | undefined;
  const open = () => (opened ??= (async () => {
    const db = await inTime(new Promise<IDBDatabase>((ok, bad) => {
      const r = idb.open(dbName, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(ROWS); r.result.createObjectStore(META); };
      r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); r.onblocked = () => bad(new Error('blocked'));
    }), dbName, (late) => late.close());
    db.onclose = () => { opened = undefined; }; db.onversionchange = () => { opened = undefined; db.close(); }; // closed by the browser: opened again at the next use
    const t = db.transaction(META, 'readwrite', STRICT), m = t.objectStore(META);
    let salt = await req(m.get('salt')) as string | undefined; // one readwrite transaction at a time, also across tabs
    if (!isSalt(salt)) { if (salt !== undefined) await putAside(m, salt); salt = newSalt(); m.put(salt, 'salt'); }
    await done(t);
    const [seals, tag] = await Promise.all([deriveKeys(password, salt), deriveTagKey(password, salt)]); return { db, seals, tag };
  })().catch((e) => { opened = undefined; throw e; }));
  void open().catch(() => {}); // its two keys are drawn while the page starts, not in the way of a restore or a first request (I160)
  const read = async (key: string, suffix: string): Promise<StateCopy | null> => {
    const { db, seals, tag } = await open(), name = await tagWith(tag, key);
    const raw = await req(db.transaction(ROWS).objectStore(ROWS).get(name + suffix));
    if (raw === undefined) return null;
    return whole(name + suffix, async () => decode<{ name: string; copy: StateCopy }>(await unsealAny(seals, String(raw)))).then((c) => c.copy);
  };
  return {
    get: (key) => read(key, ''),
    kept: (key) => read(key, '#kept'),
    async put(key, copy, kept) {
      const { db, seals, tag } = await open(), name = await tagWith(tag, key);
      const box = (n: string, c: StateCopy) => seal(seals[0], encode({ name: n, copy: c }));
      const [a, b] = await Promise.all([box(name, copy), kept ? box(`${name}#kept`, kept) : undefined]);
      const t = db.transaction(ROWS, 'readwrite', STRICT), s = t.objectStore(ROWS);
      s.put(a, name);
      if (b !== undefined) s.put(b, `${name}#kept`); else if (kept === null) s.delete(`${name}#kept`);
      await done(t);
    },
  };
}

/** For tests and scripts without IndexedDB: the same contract in a Map given from outside (what a "disk" holds). */
export function memoryCopies(disk: Map<string, string> = new Map()): CopyStore {
  const read = (k: string) => { const v = disk.get(k); try { return v === undefined ? null : decode<StateCopy>(v); } catch (e) { throw new CopyDamagedError(e); } };
  return {
    get: async (key) => read(key), kept: async (key) => read(`${key}#kept`),
    async put(key, copy, kept) { const a = encode(copy), b = kept ? encode(kept) : undefined; disk.set(key, a); if (b !== undefined) disk.set(`${key}#kept`, b); else if (kept === null) disk.delete(`${key}#kept`); },
  };
}
