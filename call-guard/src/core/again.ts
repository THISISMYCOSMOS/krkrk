// One read that failed is no answer (I332): it is asked again at once, a few times, before anybody has to hear of it.
import type { Unread } from './types.ts';

/** `ask`, up to three times. `no`: this error is an answer (nothing is asked again). The last error is thrown. */
export async function again<T>(ask: () => Promise<T>, no: (err: unknown) => boolean = () => false): Promise<T> {
  for (let i = 0; ; i++) try { return await ask(); } catch (err) { if (i === 2 || no(err)) throw err; await new Promise((r) => setTimeout(r, 20 + 60 * i)); }
}
export class JournalNotReadError extends Error { constructor(error: string) { super(`call-guard: an entry of the journal cannot be read now (${error}); try again`); this.name = 'JournalNotReadError'; } }
/** I334: every entry, for whoever concludes something from one that is not there: an entry that only could not be read now is asked for again, and then thrown. (A damaged one is in `unreadable`, as from list().) */
export const listAll = <L extends { unreadable: ReadonlyArray<Omit<Unread, 'error'> & { error?: string }> }>(journal: { list(): Promise<L> }): Promise<L> => again(async () => { const l = await journal.list(), u = l.unreadable.find((x) => x.retry); if (u) throw new JournalNotReadError(u.error ?? 'a read error'); return l; });
