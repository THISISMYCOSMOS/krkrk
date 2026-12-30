// I250: "it never landed" is taken from what the indexer SHOWS, not from what it does not show.
//
// An empty lookup proves nothing by itself: nothing in the answer says how far the indexer was when it was looked up. GraphQL answers the
// fields of one request in any order, so a replica that is catching up can answer the lookup before the block of the transaction and the height
// after it (F31: 240 of 11,520 orders of two fake replicas said "did not land" of a call that had landed, and the next press sent it twice).
// What an answer does say of itself is a block: block(height N) is either not there, or there with all its transactions (a selection is resolved
// under its parent, and an indexer stores a block together with them). So before an absence counts, every block that could hold the
// transaction is looked at: from the one the call was made at to the first one past its TTL + margin. Each of them must be shown, by whichever
// indexer, in whatever order, and none may hold it. A replica that is behind shows no block there: no answer, and the next look goes on from there.
//
// What is left to trust: an indexer that shows a finalized block shows it whole. One that shows blocks without their transactions, for good or
// for a moment, can still hide one (docs/LIMITS.md 6).
//
// Cost: nothing until chain time is past TTL + margin and nothing landed; then about one request per 32 blocks (a call of 10 minutes: 4 or 5).

/** When the absence of these transactions would be final, and since when they can be on chain. */
export interface Over {
  /** Chain time (ms) after which none of them can land any more: the latest TTL + margin. */
  until: number;
  /** The indexer's head before the first of them was made (JournalEntry.since), or, where that is not known, the device's time then (ISO). Neither: no absence is concluded. */
  since?: number | string;
}
/** The time of a block as the indexer gives it: ms, or s before 1e12. Not a number, or one that is no time (I643): no answer. */
export const timeOf = (ts: unknown, what: string): Date => { if (typeof ts !== 'number' || !Number.isFinite(ts)) throw new Error(`indexer returned no ${what} timestamp`); const at = new Date(ts < 1e12 ? ts * 1000 : ts); if (Number.isNaN(at.getTime())) throw new Error(`indexer returned a ${what} timestamp that is no time (${ts})`); return at; };
type Post = (query: string) => Promise<any>;
type Block = { timestamp: Date; transactions?: unknown };

/** A device whose clock was ahead by less than this when it made the call is no danger to a walk that begins at a time (Over.since is no height). */
const CLOCK_MS = 30 * 60_000;
/** How often a request is made that an indexer answered which is behind the one before it. */
export const TRIES = 3;
const TOO_MUCH = /too (complex|large|many|big|deep)|complexity|recursion|exceed/i;
const plain = (id: unknown) => String(id).toLowerCase().replace(/^0x/, '');

export function neverLanded(post: Post) {
  /** How many blocks one request asks for; less once the indexer said that it is too much (indexer 4.4: 200 points a query, 6 a block). */
  let width = 32;
  /** By what was looked for: the first block not looked at yet. Finalized blocks do not change, so a walk that was cut short goes on where it was. */
  const walked = new Map<string, number>();

  /** These blocks, in one request each `width`. Only a block that is there; one that is not ends the list (an indexer that is behind). */
  async function blocks(heights: number[], fields: string, origin?: string): Promise<Block[]> {
    for (;;) {
      const some = heights.slice(0, width); let d: any;
      try { d = await post(`{ ${origin === undefined ? '' : 'b1: block(offset: { height: 1 }) { hash } '}${some.map((h, i) => `n${i}: block(offset: { height: ${h} }) { timestamp${fields} }`).join(' ')} }`); }
      catch (err) { if (some.length < 2 || !TOO_MUCH.test(String((err as Error)?.message))) throw err; width = some.length >> 1; continue; }
      if (origin !== undefined && d.b1?.hash !== origin) throw new Error('the indexer gave another block 1 than a moment ago (a network reset, or one that is still syncing): no answer');
      const out: Block[] = [];
      for (let i = 0; i < some.length && d[`n${i}`]; i++) out.push({ ...d[`n${i}`], timestamp: timeOf(d[`n${i}`].timestamp, `block ${some[i]}`) });
      return out;
    }
  }
  const behind = (h: number) => new Error(`the indexer does not show block ${h}, which is below the head it gave before (one that is behind, or has lost its history): no answer`);

  /** The last block made before `time`, as far as it takes to begin there. */
  async function blockAt(time: number, head: number, origin?: string): Promise<number> {
    let lo = 0, hi = head;
    while (hi - lo > 32) {
      const step = Math.ceil((hi - lo) / 32), at: number[] = []; for (let h = lo + step; h < hi; h += step) at.push(h);
      const got = await blocks(at, '', origin); if (!got.length) throw behind(at[0]);
      const past = got.findIndex((b) => b.timestamp.getTime() > time);
      if (past < 0 && got.length < at.length && got.length < width) throw behind(at[got.length]);
      lo = past === 0 ? lo : at[(past < 0 ? got.length : past) - 1]; if (past >= 0) hi = at[past];
    }
    return lo;
  }

  /**
   * null: every block that could hold one of them was shown, and none does (a FailEntirely does not count: it leaves nothing on chain). Else the block that holds one.
   * Throws when a block of these is not shown. head: the height whose time is past over.until; origin: block 1 of the chain it is on.
   */
  return async function never(ids: readonly string[], over: Over, head: number, origin?: string): Promise<number | null> {
    const want = new Set(ids.map(plain)), key = [origin, over.until, ...[...want].sort()].join();
    const known = Number.isSafeInteger(over.since), time = typeof over.since === 'string' ? Date.parse(over.since) - CLOCK_MS : NaN;
    if (!known && !Number.isFinite(time)) throw new Error('when this transaction was made is not known, so its absence cannot be told: no answer'); // I284
    let h = walked.get(key) ?? (known ? Math.max(0, Math.min(over.since as number, head)) : await blockAt(time, head, origin));
    while (h <= head) {
      const next = Array.from({ length: Math.min(32, head - h + 1) }, (_, i) => h + i); let got: Block[] = [];
      // (one that is behind: the next request may well be answered by another, and with them in turn every look would end at the same one)
      for (let i = 0; i < TRIES && !got.length; i++) got = await blocks(next, ' transactions { ... on RegularTransaction { identifiers transactionResult { status } } }', origin);
      if (!got.length) throw behind(h);
      for (const b of got) {
        if (!Array.isArray(b.transactions)) throw new Error(`the indexer gave block ${h} without its transactions: no answer`);
        if (b.transactions.some((t: any) => t?.transactionResult?.status !== 'FAILURE' && Array.isArray(t?.identifiers) && t.identifiers.some((id: unknown) => want.has(plain(id))))) return h;
        if (b.timestamp.getTime() > over.until) { h = Infinity; break; } // nothing after it can hold them
        h++;
      }
      if (walked.size > 255) walked.clear();
      walked.set(key, h);
    }
    return null;
  };
}
