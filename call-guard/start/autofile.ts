// call-guard/start: the backup file that is kept up to date by itself (INVARIANTS I90-I93), for a person who switched it on.
// The File System Access API (desktop Chrome and Edge since 86; Firefox and Safari have none): the person picks a file once,
// and the page may write it again later. The browser may ask again: with "allow this time" the permission ends when the last
// tab of the site is closed, and only a press can ask for it. Nothing is uploaded; that the file lies in a folder another
// program synchronises is the person's choice.
//   - the browser puts a finished file in the place of the old one (createWritable, close): a cut leaves one or the other
//   - a file this device did not write last is never written over (I92): another device keeps its own backup there
//   - the handle is kept in an IndexedDB of its own, because only IndexedDB can keep one
/** empty: switched on, and there is nothing in the file (not written yet, or someone emptied or removed it). */
export type AutoState = 'off' | 'on' | 'empty' | 'paused' | 'other';
export interface FileHandleLike {
  name?: string;
  getFile(): Promise<{ size: number; text(): Promise<string> }>;
  createWritable(): Promise<{ write(x: unknown): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>;
  queryPermission?(o: { mode: 'readwrite' }): Promise<string>; requestPermission?(o: { mode: 'readwrite' }): Promise<string>;
}
/** wrote: the SHA-256 of what this device put there last, and of what it is about to put there. */
export interface AutoRecord { handle: FileHandleLike; wrote: string[] }
export interface AutoStore { get(): Promise<AutoRecord | null>; set(r: AutoRecord | null): Promise<void> }
export interface AutoFile {
  /** Can this browser do it at all? */
  readonly able: boolean;
  /** From a press only, and before anything else is awaited: the picker, or the permission for the file picked before. null: closed without a choice. */
  choose(suggestedName: string): Promise<AutoState | null>;
  state(): Promise<AutoState>;
  /** I90, I92: true when `text` is in the file now. */
  write(text: string): Promise<boolean>;
  off(): Promise<void>;
}

const sha = async (s: string) => Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');
const MODE = { mode: 'readwrite' } as const;

export function autoFile(store: AutoStore, picker: ((o: object) => Promise<FileHandleLike>) | undefined = (globalThis as any).showSaveFilePicker?.bind(globalThis)): AutoFile {
  let known: AutoRecord | null | undefined;
  void store.get().then((r) => { if (known === undefined) known = r; }, () => {}); // a press then need not wait for it
  const keep = async (r: AutoRecord | null) => { await store.set(r); known = r; };
  const allowed = async (h: FileHandleLike) => { try { return (await h.queryPermission?.(MODE) ?? 'granted') === 'granted'; } catch { return false; } };
  /** The hash of what the file holds; '' when it holds nothing or is gone. */
  const inside = async (h: FileHandleLike): Promise<string> => {
    try { const f = await h.getFile(); return f.size === 0 ? '' : await sha(await f.text()); }
    catch (e) { if ((e as Error)?.name === 'NotFoundError') return ''; throw e; }
  };
  const stateNow = async (): Promise<AutoState> => {
    for (let i = 0; ; i++) {
      const r = known = await store.get(); // another tab may have written meanwhile
      if (!r) return 'off';
      if (!(await allowed(r.handle))) return 'paused';
      let now: string; try { now = await inside(r.handle); } catch { return 'paused'; }
      if (now === '') return 'empty';
      if (r.wrote.includes(now)) return 'on';
      if (i > 0) return 'other'; // looked at twice: a tab that wrote between the two reads is not another device
    }
  };
  return {
    get able() { return typeof picker === 'function'; },
    state: stateNow,
    async choose(suggestedName) {
      const had = known ??= await store.get();
      if (had) {
        const h = had.handle;
        if (!(await allowed(h)) && await h.requestPermission?.(MODE).catch(() => 'denied') !== 'granted') return 'paused';
        const s = await stateNow(); if (s !== 'other') return s;
      }
      let handle: FileHandleLike;
      try { handle = await picker!({ suggestedName, id: 'call-guard-backup', types: [{ description: 'Backup', accept: { 'application/octet-stream': ['.cgbackup'] } }] }); }
      catch (e) { if ((e as Error)?.name === 'AbortError') return had ? 'other' : null; throw e; }
      // the browser has asked "replace it?" and emptied the file by now; one that it left as it is counts as replaced too
      const now = await inside(handle);
      await keep({ handle, wrote: now ? [now] : [] });
      return stateNow();
    },
    async write(text) {
      const r = known = await store.get();
      if (!r || !(await allowed(r.handle))) return false;
      const now = await inside(r.handle);
      if (now !== '' && !r.wrote.includes(now)) return false; // I92
      await keep({ handle: r.handle, wrote: [await sha(text), ...(now ? [now] : [])] }); // first: a page that dies around close() still knows the file, whichever of the two it holds
      const w = await r.handle.createWritable();
      try { await w.write(text); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; }
      return true;
    },
    off: () => keep(null),
  };
}

/** One record per wallet account (`of`) in an IndexedDB of its own. Not made before something is written to it. */
export function idbAuto(dbName: string, of: string, idb: IDBFactory | undefined = (globalThis as any).indexedDB): AutoStore {
  const open = () => new Promise<IDBDatabase>((ok, bad) => { const r = idb!.open(dbName, 1); r.onupgradeneeded = () => { r.result.createObjectStore('file'); }; r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  const key = sha(of); // the account is not written down in the clear
  const there = async () => { try { return (await idb!.databases()).some((d) => d.name === dbName); } catch { return true; } };
  return {
    async get() {
      if (!idb || !(await there())) return null; const k = await key, db = await open();
      try { return await new Promise((ok, bad) => { const q = db.transaction('file').objectStore('file').get(k); q.onsuccess = () => ok(q.result ?? null); q.onerror = () => bad(q.error); }); } finally { db.close(); }
    },
    async set(r) {
      if (!idb || (r === null && !(await there()))) return; const k = await key, db = await open();
      try { await new Promise<void>((ok, bad) => { const t = db.transaction('file', 'readwrite', { durability: 'strict' } as any); if (r) t.objectStore('file').put(r, k); else t.objectStore('file').delete(k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => bad(t.error); }); } finally { db.close(); }
    },
  };
}
