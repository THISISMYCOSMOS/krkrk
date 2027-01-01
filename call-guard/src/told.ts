// What was told, and when (I322). A request that landed is held for the same request pressed again only as long as nobody was told of it (I50). "Pressed again"
// is a press of somebody who knew: one that began before the person could know how the same request ended is the same wish, and hears the same. The marker in the
// journal cannot say that, for it goes as soon as the first of those presses is told. So what goes is noted here, with the moment it was told.
import type { JournalEntry } from './core/types.ts';

/**
 * When a press began: n among what happened on this page; at for the other pages of this device (epoch ms, one clock, which can be set: I731); back: by how much this page had seen it set back by then. From ./start it is when the wish began, which can be an
 * earlier press that was turned away (I352); now: when this one did (I372).
 */
export interface Press { n: number; at: number; back?: number; now?: number; /** @internal ./start (I343) */ waits?: PressWaits }
/** I343: whoever waited with this press until the guard has a row of its own for it. take(): the guard goes on with it now; gives how long it waited (ms), or throws CallCancelledError when it was stopped meanwhile. */
export interface PressWaits { take(): number }
export interface ToldRow { page: string; at: number; e: Told; /** I901: a mark was left beside what the app itself writes down (Witness). */ mark?: true }
/**
 * I901: an app that notes "done" in localStorage can lose that note: a browser writes localStorage to the disk some seconds later, and what a crash takes out of it is gone without a word, while the
 * journal (IndexedDB) is there. So a mark of ours goes to the same place, after the app was told: what was lost is known by our mark, which went with it. put(): false where nothing can be kept there.
 */
export interface Witness { put(id: string): boolean; has(id: string): boolean }
/** In a browser: one key for each; those nobody asks for any more go after a day. rows: what is noted now. */
export function inLocalStorage(name: string, rows: readonly ToldRow[], of: () => Storage | undefined = () => ('document' in globalThis ? (globalThis as { localStorage?: Storage }).localStorage : undefined)): Witness {
  const key = (id: string) => `call-guard told ${name} ${id}`, on = <T>(f: (s: Storage) => T, no: T): T => { try { const s = of(); return s ? f(s) : no; } catch { return no; } };
  on((s) => { const known = new Set(rows.map((r) => key(r.e.id))); for (const k of Object.keys(s)) if (k.startsWith(key('')) && !known.has(k) && !(Date.now() - Number(s.getItem(k)) < 86_400_000)) s.removeItem(k); }, undefined);
  return { put: (id) => on((s) => { s.setItem(key(id), String(Date.now())); return s.getItem(key(id)) !== null; }, false), has: (id) => on((s) => s.getItem(key(id)) !== null, true) };
}
/** unsaved: a person decided to go on without the state it made (I362). */
export type Told = JournalEntry & { unsaved?: true };
/** Where the pages of one device tell each other. read(): what is there now. */
export interface ToldStore { read(): Promise<readonly ToldRow[] | null | undefined>; add(row: ToldRow): Promise<unknown> }
export type ToldLog = ReturnType<typeof toldLog>;
/** Rows that are kept: a press outlives no more than this many landings of others. */
export const TOLD_ROWS = 64;

/**
 * I731: by how much (ms) the clock of the device has been set back since this page began, as far as this page looked (at every press and every look at what others told): it is held against the clock that nobody sets.
 * Below 20 ms it is no more than how finely a browser tells the time. One that goes on by itself while the other stands still (a device asleep) is not set back.
 */
export function setBack(wall = () => Date.now(), mono = () => performance.now()) {
  let off = wall() - mono(), back = 0;
  return (): number => { const now = wall() - mono(); if (off - now > 20) { back += off - now; off = now; } else off = Math.max(off, now); return back; };
}

/** before: what the store held when this page began: all of it was told before anybody pressed here, whatever the clocks say. */
export function toldLog(store?: ToldStore, before: readonly ToldRow[] = [], witness?: Witness) {
  const older = new Set(before.map((r) => r.e.id)), page = globalThis.crypto.randomUUID(), told = new Map<string, Press>(), here: Told[] = [], put = new Set<string>(), back = setBack(); let n = 0;
  const gone = new Set<string>(); // I901: this page found the mark of these missing
  const seen = new Map<string, number>(); // I731: when this page first saw the row of another one: whoever presses after that presses after it was told, whatever the clock says
  const now = (): Press => ({ n: ++n, at: Date.now(), back: back() });
  const its = (id: string) => told.get(id);
  return {
    /** A press begins: before anything is waited for. */
    press: now,
    /** From now on the person can know that it landed (the first time counts); at: since that moment, taken with press(), where writing it down took a while. */
    told(id: string, at: Press = now()) { if (!told.has(id)) { told.set(id, at); if (told.size > 4 * TOLD_ROWS) told.delete(told.keys().next().value!); } },
    isTold: (id: string) => told.has(id),
    /** Whoever pressed knew of it. */
    knew: (id: string, p: Press) => (its(id)?.n ?? Infinity) <= p.n,
    /** Its marker is about to go, and from then on this is what says that it was done. Throws when the other pages could not be told: then the marker stays. Once for each. */
    async keep(e: Told): Promise<void> {
      const { nextPrivateState: _state, tx: _tx, carriedTx: _carried, passedRefused: _passed, ...row } = e;
      if (!here.some((x) => x.id === e.id)) { here.unshift(row as Told); here.length = Math.min(here.length, TOLD_ROWS); }
      if (!store || put.has(e.id)) return;
      const { result: _result, ...bare } = row; // (what a circuit returned is private, and only the page that has it gives it)
      const mark = witness?.put(e.id); // (before the row: a row without its mark is one that was lost)
      await store.add({ page, at: its(e.id)?.at ?? Date.now(), e: bare as Told, ...(mark ? { mark } : {}) }); put.add(e.id); if (put.size > 4 * TOLD_ROWS) put.delete(put.values().next().value!);
    },
    /** What landed and was told only after that press had begun, the newest first. */
    async since(p: Press, which: (e: JournalEntry) => boolean): Promise<Told[]> {
      const mine = here.filter((e) => !((its(e.id)?.n ?? Infinity) <= p.n) && which(e));
      const all = ((await store?.read()) ?? []).filter((r) => r.page !== page);
      // I901: told before, and what the app noted of it may be lost: whoever presses cannot know of it. Said once: from the next press on it is known
      const lost = all.filter((r) => r.mark && witness && !((its(r.e.id)?.n ?? Infinity) <= p.n) && (gone.has(r.e.id) || !witness.has(r.e.id)) && !here.some((e) => e.id === r.e.id) && which(r.e)).map((r) => r.e);
      for (const { id } of lost) { gone.add(id); this.told(id); witness!.put(id); }
      const rows = all.filter((r) => !older.has(r.e.id) && !gone.has(r.e.id)), was = back() - (p.back ?? 0);
      for (const { e } of rows) if (!seen.has(e.id)) { seen.set(e.id, ++n); if (seen.size > 4 * TOLD_ROWS) seen.delete(seen.keys().next().value!); }
      const other = rows.filter((r) => seen.get(r.e.id)! > p.n && r.at + was >= p.at && !here.some((e) => e.id === r.e.id) && which(r.e)).map((r) => r.e);
      return [...mine, ...lost, ...other].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },
  };
}
