// call-guard/start: the backup file that is kept up to date by itself (INVARIANTS I90-I93), for a person who switched it on.
// The File System Access API (desktop Chrome and Edge since 86; Firefox and Safari have none): the person picks a file once,
// and the page may write it again later. The browser may ask again: with "allow this time" the permission ends when the last
// tab of the site is closed, and only a press can ask for it. Nothing is uploaded; that the file lies in a folder another
// program synchronises is the person's choice.
//   - the browser puts a finished file in the place of the old one (createWritable, close): a cut leaves one or the other
//   - a file this device did not write last is never written over (I92): another device keeps its own backup there
//   - the handle is kept in an IndexedDB of its own, because only IndexedDB can keep one
import { answered } from './soon.ts';

/** empty: switched on, and there is nothing in the file (not written yet, or someone emptied or removed it). */
export type AutoState = 'off' | 'on' | 'empty' | 'paused' | 'other';
export interface FileHandleLike {
  name?: string;
  getFile(): Promise<{ size: number; text(): Promise<string> }>;
  createWritable(): Promise<{ write(x: unknown): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>;
  queryPermission?(o: { mode: 'readwrite' }): Promise<string>; requestPermission?(o: { mode: 'readwrite' }): Promise<string>;
}
/** wrote: the SHA-256 of what this device put there last, and of what it is about to put there. */
/** id: of one choice of a file. set(r, was): only while the stored record is still that choice (one transaction); false: it is not. */
export interface AutoRecord { id: string; handle: FileHandleLike; wrote: string[] }
export interface AutoStore<R = AutoRecord> { get(): Promise<R | null>; set(r: R | null, was?: string): Promise<boolean> }
export interface AutoFile {
  /** Can this browser do it at all? */
  readonly able: boolean;
  /** From a press only, and before anything else is awaited: the picker, or the permission for the file picked before. null: closed without a choice. */
  choose(suggestedName: string): Promise<AutoState | null>;
  /** From a press only: asks for the permission of the file that is chosen, and never opens the file window. */
  ask?(): Promise<void>;
  state(): Promise<AutoState>;
  /** What the chosen file holds now; null: it cannot be read. */
  text?(): Promise<string | null>;
  /** I90, I92: true when `text` is in the file now. */
  write(text: string): Promise<boolean>;
  /** I256: `text` is written, read back, and the file emptied again. Throws when the file does not hold what it was given. */
  tries?(text: string): Promise<void>;
  off(): Promise<void>;
}

const sha = async (s: string) => Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');
const MODE = { mode: 'readwrite' } as const;

export function autoFile(store: AutoStore, picker: ((o: object) => Promise<FileHandleLike>) | undefined = (globalThis as any).showSaveFilePicker?.bind(globalThis)): AutoFile {
  let known: AutoRecord | null | undefined;
  void store.get().then((r) => { if (known === undefined) known = r; }, () => {}); // a press then need not wait for it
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
  const file: AutoFile = {
    get able() { return typeof picker === 'function'; },
    state: stateNow,
    async choose(suggestedName) {
      const had = known ??= await store.get();
      if (had) {
        const h = had.handle;
        if (!(await allowed(h)) && await answered(Promise.resolve(h.requestPermission?.(MODE)), 'the permission of the file', 300_000).catch(() => 'denied') !== 'granted') return 'paused'; // (I255)
        const s = await stateNow(); if (s !== 'other' && s !== 'off') return s; // off: switched off in another tab
      }
      let handle: FileHandleLike;
      try { handle = await picker!({ suggestedName, id: 'call-guard-backup', types: [{ description: 'Backup', accept: { 'application/octet-stream': ['.cgbackup'] } }] }); }
      catch (e) { if ((e as Error)?.name === 'AbortError') return had && await stateNow() === 'other' ? 'other' : null; throw e; }
      // the browser has asked "replace it?" and emptied the file by now; one that it left as it is counts as replaced too
      const now = await inside(handle);
      known = { id: globalThis.crypto.randomUUID(), handle, wrote: now ? [now] : [] };
      await store.set(known);
      const s = await stateNow(); return s === 'on' ? 'empty' : s; // whatever it holds, it is not this device's data yet
    },
    async text() { const h = (await store.get())?.handle; if (!h || !(await allowed(h))) return null; try { return await (await h.getFile()).text(); } catch { return null; } },
    async ask() { const h = (known ??= await store.get())?.handle; if (h && !(await allowed(h))) await h.requestPermission?.(MODE).catch(() => {}); },
    async write(text) {
      const r = known = await store.get();
      if (!r || !(await allowed(r.handle))) return false;
      const now = await inside(r.handle);
      if (now !== '' && !r.wrote.includes(now)) return false; // I92
      const next = { ...r, wrote: [await sha(text), ...(now ? [now] : [])] };
      if (!await store.set(next, r.id)) return false; // switched off, or another file chosen, meanwhile
      known = next; // before the file: a page that dies around close() still knows the file, whichever of the two it holds
      const w = await r.handle.createWritable();
      try {
        await w.write(text); // (beside the file: only close() puts it in its place)
        // I265: a program that synchronises the folder may have put another device's file here since the look above: left as it is. Only close() itself is not looked into
        const is = await inside(r.handle); if (is !== now && !(await store.get())?.wrote.includes(is)) { await w.abort?.().catch(() => {}); return false; }
        await w.close();
      } catch (e) { await w.abort?.().catch(() => {}); throw e; }
      const is = await inside(r.handle); return is === next.wrote[0] || !!(await store.get())?.wrote.includes(is); // another device's came right after it: this one is not there
    },
    async tries(text) {
      const r = await file.write(text) ? await store.get() : null; if (!r || await inside(r.handle) !== await sha(text)) throw new Error('the file does not hold what was written to it');
      await file.write('');
    },
    async off() { await store.set(null); known = null; },
  };
  return file;
}

/** One record per wallet account (`of`) in an IndexedDB of its own. Not made before something is written to it. */
export function idbAuto<R extends { id: string } = AutoRecord>(dbName: string, of: string, idb: IDBFactory | undefined = (globalThis as any).indexedDB): AutoStore<R> {
  const open = () => new Promise<IDBDatabase>((ok, bad) => { const r = idb!.open(dbName, 1); r.onupgradeneeded = () => { r.result.createObjectStore('file'); }; r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  const key = sha(of); // the account is not written down in the clear
  const there = async () => { try { return (await idb!.databases()).some((d) => d.name === dbName); } catch { return true; } };
  return {
    async get() {
      if (!idb || !(await there())) return null; const k = await key, db = await open();
      try { return await new Promise((ok, bad) => { const q = db.transaction('file').objectStore('file').get(k); q.onsuccess = () => ok(q.result ?? null); q.onerror = () => bad(q.error); }); } finally { db.close(); }
    },
    async set(r, was) {
      if (!idb || (r === null && !(await there()))) return true; const k = await key, db = await open();
      try { return await new Promise<boolean>((ok, bad) => { const t = db.transaction('file', 'readwrite', { durability: 'strict' } as any), s = t.objectStore('file'); let done = true;
        const put = () => { if (r) s.put(r, k); else s.delete(k); };
        if (was === undefined) put(); else { const q = s.get(k); q.onsuccess = () => { if (q.result?.id === was) put(); else done = false; }; }
        t.oncomplete = () => ok(done); t.onerror = t.onabort = () => bad(t.error); }); } finally { db.close(); }
    },
  };
}
