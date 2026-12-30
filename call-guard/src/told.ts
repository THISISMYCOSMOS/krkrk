// What was told, and when (I322). A request that landed is held for the same request pressed again only as long as nobody was told of it (I50). "Pressed again"
// is a press of somebody who knew: one that began before the person could know how the same request ended is the same wish, and hears the same. The marker in the
// journal cannot say that, for it goes as soon as the first of those presses is told. So what goes is noted here, with the moment it was told.
import type { JournalEntry } from './core/types.ts';

/**
 * When a press began: n among what happened on this page; at for the other pages of this device (epoch ms, one clock). From ./start it is when the wish began, which can be an
 * earlier press that was turned away (I352); now: when this one did (I372).
 */
export interface Press { n: number; at: number; now?: number; /** @internal ./start (I343) */ waits?: PressWaits }
/** I343: whoever waited with this press until the guard has a row of its own for it. take(): the guard goes on with it now; gives how long it waited (ms), or throws CallCancelledError when it was stopped meanwhile. */
export interface PressWaits { take(): number }
export interface ToldRow { page: string; at: number; e: Told }
/** unsaved: a person decided to go on without the state it made (I362). */
export type Told = JournalEntry & { unsaved?: true };
/** Where the pages of one device tell each other. read(): what is there now. */
export interface ToldStore { read(): Promise<readonly ToldRow[] | null | undefined>; add(row: ToldRow): Promise<unknown> }
export type ToldLog = ReturnType<typeof toldLog>;
/** Rows that are kept: a press outlives no more than this many landings of others. */
export const TOLD_ROWS = 64;

/** before: what the store held when this page began: all of it was told before anybody pressed here, whatever the clocks say. */
export function toldLog(store?: ToldStore, before: readonly ToldRow[] = []) {
  const older = new Set(before.map((r) => r.e.id)), page = globalThis.crypto.randomUUID(), told = new Map<string, Press>(), here: Told[] = [], put = new Set<string>(); let n = 0;
  const now = (): Press => ({ n: ++n, at: Date.now() });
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
      await store.add({ page, at: its(e.id)?.at ?? Date.now(), e: bare as Told }); put.add(e.id); if (put.size > 4 * TOLD_ROWS) put.delete(put.values().next().value!);
    },
    /** I541: did it land, and was the person told of it (or decided about it)? As far as this page and TOLD_ROWS go. */
    has: async (id: string): Promise<boolean> => here.some((e) => e.id === id) || ((await store?.read()) ?? []).some((r) => r.e.id === id),
    /** What landed and was told only after that press had begun, the newest first. */
    async since(p: Press, which: (e: JournalEntry) => boolean): Promise<Told[]> {
      const mine = here.filter((e) => !((its(e.id)?.n ?? Infinity) <= p.n) && which(e));
      const other = ((await store?.read()) ?? []).filter((r) => r.page !== page && !older.has(r.e.id) && r.at >= p.at && !here.some((e) => e.id === r.e.id) && which(r.e)).map((r) => r.e);
      return [...mine, ...other].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    },
  };
}
