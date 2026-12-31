// call-guard/start: the backups that are kept up to date by themselves without a server (INVARIANTS I90-I93, I290-I295): a folder, in which each device writes one
// file of its own. In a browser a person picks it once (File System Access API: desktop Chrome and Edge since 86; Firefox and Safari have none), in Node it is
// backupDir (files.ts). Whether another program synchronises the folder is the person's choice; nothing is uploaded here.
//   - a device writes over its own file only, and only while that holds what this device put there: whatever such a program does and in whatever order, the
//     backup of one device is never in the way of another's (I290)
//   - the files of the others are read each time (place.ts, storeFile): who went on, and from what, is inside them (I291)
//   - a file is replaced in one step (the browser's close(), a rename): a cut leaves the old one or the new one
//   - the browser may ask again: with "allow this time" the permission ends when the last tab of the site is closed, and only a press can ask for it (I93)
import type { BackupStore } from './place.ts';
import { inTime } from '../src/core/opening.ts';
import { answered } from './soon.ts';

/** empty: switched on, and there is nothing of this device there (not written yet, or taken away). lost: the folder is not there, or cannot be opened, or (I585) it has no backup in it at all any more although this device wrote one. */
export type AutoState = 'off' | 'on' | 'empty' | 'paused' | 'other' | 'lost';
/** For the text of a file that is there and cannot be read (I293, I316). */
export const UNREAD = '?';
/** The files right in one folder. */
export interface FolderLike {
  names(): Promise<string[]>;
  /** null: there is no such file. Throws when it cannot be read. */
  read(name: string): Promise<string | null>;
  /** In one step: a cut leaves what was there or the new text. */
  write(name: string, text: string): Promise<void>;
  remove(name: string): Promise<void>;
}
/**
 * The folder as a BackupStore. A file is `<id>-<device>.cgbackup`; whatever has the id in its name is looked at, so also the copies that people and
 * synchronising programs make of one ("… (1).cgbackup", "… (conflicted copy …).cgbackup"). by: the device that asks.
 */
export function folderStore(f: FolderLike): BackupStore {
  const own = (id: string, by = 'new') => `${id}-${by}.cgbackup`;
  const look = async (id: string, by?: string) => {
    let text = ''; const beside: { name: string; text: string }[] = [];
    for (const name of (await f.names()).filter((n) => n.includes(id) && n.endsWith('.cgbackup') && !n.startsWith('.')).sort()) {
      const t = await f.read(name).catch(() => UNREAD); // (it is there all the same: I293)
      if (t === null) continue; if (name === own(id, by)) text = t; else beside.push({ name, text: t });
    }
    return { text, beside, version: text || beside.length ? await digest(JSON.stringify([text, beside])) : null };
  };
  return {
    apart: true,
    async named(part, but) { const out: string[] = []; for (const n of (await f.names()).filter((x) => x.includes(part) && !x.includes(but) && x.endsWith('.cgbackup') && !x.startsWith('.'))) { const t = await f.read(n).catch(() => null); if (t !== null) out.push(t); } return out; },
    async get(id, { by } = {}) { const { version, ...x } = await look(id, by); return version === null ? null : { ...x, version }; },
    async put(id, text, { ifVersion, by } = {}) {
      const { version, beside } = await look(id, by); if (ifVersion !== undefined && ifVersion !== version) return { ok: false, conflict: true };
      await f.write(own(id, by), text); if (await f.read(own(id, by)) !== text) throw new Error('call-guard/start: the folder does not hold what was written into it');
      return { ok: true, version: await digest(JSON.stringify([text, beside])) }; // (what came beside it meanwhile is found at the next look)
    },
    async delete(id, { ifVersion, by } = {}) { if (ifVersion !== undefined && ifVersion !== (await look(id, by)).version) return { ok: false, conflict: true }; await f.remove(own(id, by)); return { ok: true }; },
  };
}

export interface DirHandleLike {
  values(): AsyncIterable<{ kind: string; name: string }>;
  getFileHandle(name: string, o?: { create?: boolean }): Promise<{
    getFile(): Promise<{ text(): Promise<string> }>;
    createWritable(): Promise<{ write(x: unknown): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>;
  }>;
  removeEntry(name: string): Promise<void>;
  queryPermission?(o: { mode: 'readwrite' }): Promise<string>; requestPermission?(o: { mode: 'readwrite' }): Promise<string>;
}
export interface AutoRecord { id: string; handle: DirHandleLike; /** I585: the files this device has put there since it was picked. */ wrote?: string[] }
export interface AutoStore<R = AutoRecord> { get(): Promise<R | null>; set(r: R | null): Promise<unknown> }
/** The folder this person picked for this account. */
export interface AutoFolder extends FolderLike {
  /** Can this browser do it at all? */
  readonly able: boolean;
  /** From a press only, soon after it: the picker, or the permission for the folder picked before (another: not that one). null: closed without a choice. */
  choose(another?: boolean): Promise<'on' | 'paused' | null>;
  /** From a press only: asks for the permission of the folder that is chosen, and never opens the window. */
  ask(): Promise<void>;
  state(): Promise<'off' | 'on' | 'paused' | 'lost'>;
  /** Lets go of it. What is in it stays. */
  off(): Promise<void>;
}

const digest = async (s: string) => Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, '0')).join('');
const MODE = { mode: 'readwrite' } as const, gone = (e: unknown) => (e as Error)?.name === 'NotFoundError';

/** The handle is kept in an IndexedDB of its own, because only IndexedDB can keep one. */
export function autoFolder(store: AutoStore, picker: ((o: object) => Promise<DirHandleLike>) | undefined = (globalThis as any).showDirectoryPicker?.bind(globalThis)): AutoFolder {
  let known: AutoRecord | null | undefined;
  void store.get().then((r) => { if (known === undefined) known = r; }, () => {}); // a press then need not wait for it
  const permission = async (h: DirHandleLike) => { try { return await h.queryPermission?.(MODE) ?? 'granted'; } catch { return 'denied'; } }, allowed = async (h: DirHandleLike) => await permission(h) === 'granted';
  /** Another tab may have chosen meanwhile: asked once for each look at the folder, which begins with its names. */
  const at = async (anew = false) => { if (anew || !known) known = await store.get(); if (!known) throw new Error('call-guard/start: no folder is chosen'); return known.handle; };
  const isBackup = (e: { kind: string; name: string }) => e.kind === 'file' && e.name.endsWith('.cgbackup') && !e.name.startsWith('.');
  /** I585: a disk or a share that is away can leave its empty place behind, and a folder that is picked by its path is that place then. */
  const note = async (name: string, there: boolean) => { const r = await store.get(), was = r?.wrote ?? []; if (r && r.id === known?.id && was.includes(name) !== there) await store.set(known = { ...r, wrote: there ? [...was, name] : was.filter((x) => x !== name) }); };
  const state = async () => {
    const h = (known = await store.get())?.handle; if (!h) return 'off'; if (!(await allowed(h))) return 'paused';
    try { const wrote = !!known!.wrote?.length; for await (const e of h.values()) if (!wrote || isBackup(e)) return 'on'; return wrote ? 'lost' : 'on'; } catch { return 'lost'; } // (I315: whatever it is called, the way on is a folder that opens)
  };
  return {
    get able() { return typeof picker === 'function'; }, state,
    async choose(another = false) {
      const h = (known ??= await store.get())?.handle;
      const may = h && !another ? await permission(h) : 'denied'; // (I315: 'denied' is not asked for any more, only the window helps)
      if (h && may !== 'denied') {
        if (may !== 'granted' && await answered(Promise.resolve(h.requestPermission?.(MODE)), 'the permission of the folder', 300_000).catch(() => 'denied') !== 'granted') return 'paused'; // (I255)
        if (await answered(state(), 'the folder', 2_000).catch(() => 'lost') === 'on') return 'on'; // else it is gone, or switched off in another tab (two seconds: the browser opens the window only soon after the press)
      }
      let handle: DirHandleLike; try { handle = await picker!({ id: 'call-guard-backup', ...MODE }); } catch (e) { if ((e as Error)?.name === 'AbortError') return null; throw e; }
      await store.set(known = { id: globalThis.crypto.randomUUID(), handle }); return await allowed(handle) ? 'on' : 'paused';
    },
    async ask() { const h = (known ??= await store.get())?.handle; if (h && !(await allowed(h))) await h.requestPermission?.(MODE).catch(() => {}); },
    async off() { await store.set(null); known = null; },
    async names() {
      const out: string[] = []; let some = false; for await (const e of (await at(true)).values()) { if (e.kind === 'file') out.push(e.name); some ||= isBackup(e); }
      if (!some && known?.wrote?.length) throw new Error('call-guard/start: the backup that was put into this folder is not there: the folder is empty, as the place of a disk that is away'); return out;
    },
    async read(name) {
      const h = await at(); for (let i = 1; ; i++) try { return await (await (await h.getFileHandle(name)).getFile()).text(); } catch (e) {
        if (i < 5 && (gone(e) || (e as Error)?.name === 'NotReadableError')) continue; // (I316: it was replaced after getFile(), by another tab or program: Chromium says one or the other)
        if (gone(e)) return null; throw e;
      }
    },
    async write(name, text) {
      const dir = await at(), fresh = await dir.getFileHandle(name).then(() => false, gone), h = await dir.getFileHandle(name, { create: true });
      try {
        const w = await h.createWritable(); try { await w.write(text); await w.close(); } catch (e) { await w.abort?.().catch(() => {}); throw e; } // (beside the file: only close() puts it in its place)
      } catch (e) {
        // I433: `create` made an empty file at once. It would lie there for good, as a backup that nobody can read. (Only one made here, and only while nothing is in it)
        if (fresh) try { if (await (await h.getFile()).text() === '') await dir.removeEntry(name); } catch { /* the folder is gone, or somebody took it away */ }
        throw e;
      }
      await note(name, true);
    },
    async remove(name) { const h = await at(); await note(name, false); /* I857: first, as in Node */ await h.removeEntry(name).catch(async (e) => { if (gone(e)) return; await note(name, true); throw e; }); },
  };
}

/** One record per wallet account (`of`) in an IndexedDB of its own. Not made before something is written to it. */
export function idbAuto<R = AutoRecord>(dbName: string, of: string, idb: IDBFactory | undefined = (globalThis as any).indexedDB): AutoStore<R> {
  const open = () => inTime(new Promise<IDBDatabase>((ok, bad) => { const r = idb!.open(dbName, 1); r.onupgradeneeded = () => { r.result.createObjectStore('file'); }; r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }), dbName, (late) => late.close());
  const key = digest(of); // the account is not written down in the clear
  const there = async () => { try { return (await inTime(idb!.databases(), 'list', () => {})).some((d) => d.name === dbName); } catch { return true; } };
  return {
    async get() {
      if (!idb || !(await there())) return null; const k = await key, db = await open();
      try { return await new Promise((ok, bad) => { const q = db.transaction('file').objectStore('file').get(k); q.onsuccess = () => ok(q.result ?? null); q.onerror = () => bad(q.error); }); } finally { db.close(); }
    },
    async set(r) {
      if (!idb || (r === null && !(await there()))) return; const k = await key, db = await open();
      try { return await new Promise<void>((ok, bad) => { const t = db.transaction('file', 'readwrite', { durability: 'strict' } as any), s = t.objectStore('file');
        if (r) s.put(r, k); else s.delete(k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => bad(t.error); }); } finally { db.close(); }
    },
  };
}
