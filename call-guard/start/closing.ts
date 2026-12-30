// call-guard/start: the end of a request that landed and that this device cannot finish by itself, for a person whose app has no team to ask (I244).
// Three of them: the data here was changed while it was under way ('landed-but-changed'), it and the request after it both landed ('double-landing'), or it
// landed in part ('partly-landed'). Nobody but the app can say what the data should be now. So nothing is chosen for the person; "OK" (acknowledge) means "go on
// with what this device has":
//  - it ends only a request the chain shows (or one that can never land any more); without an answer nothing is ended, and it is said again;
//  - the data that is here is not touched. Is it by then what the request was made on again, the request is saved as ever;
//  - what the request made is put aside FIRST, in a record of the vault, and is not thrown away: when the contract refuses a later request, the person may go
//    on with it instead, and back again (other()). undoChange() is the app's; this is the person's.
import { CallNotStoredError, keyOf, PendingCallError, type EntryInfo, type SettleResult } from '../src/browser.ts';
import type { JournalEntry, JournalStore } from '../src/core/types.ts';
import { isDamaged } from '../src/core/errors.ts';
import { ABSENT, H, OPAQUE } from '../vault/hash.ts';
import type { Vault } from '../vault/index.ts';

/**
 * vault.record('closed'), by the key of a private state: what was put aside there, the next to be offered first. id: the request that made it. shape (I234): the app's number of
 * the value, absent: 0. A later version of the app may be here when it is put back: without the number, data of the old shape would count as data of the new one.
 */
interface Aside { hash: string; value: unknown; id?: string; at: string; shape?: number }
interface Closed { v: 1; by: Record<string, Aside[]> }
const KEPT = 4;

export interface ClosingDeps {
  vault: Vault;
  /** I234: the number this page works with (a value of a later one is not offered on it), and what brings the stored value to it. */
  shape: (address: string, id: string) => number;
  fit: (address: string, id: string) => Promise<unknown>;
  /** I710: fn beside no request on this private state, under the lock that one has while it is made. Throws when one is open. */
  undisturbed: (address: string, id: string, fn: () => Promise<void>) => Promise<void>;
  /** Nothing was ended: said once more. key, id: of its entry. */
  again: (key: string, id: string) => void;
  /** It is over. hash: of the private state it would have led to (I436). */
  over: (id: string, hash?: string) => Promise<unknown> | void;
}
/** The guard that has the entry (calls, deployments and payments have one each). */
export interface ClosingGuard {
  journal: Pick<JournalStore, 'get'>;
  settle: () => Promise<SettleResult[]>;
  resolve: (key: string, action: 'drop', seen: { id: string; storedHash: string }, o: { allowLanded: true }) => Promise<unknown>;
  discard: (key: string, o: { id: string; force: true; reason: string }) => Promise<unknown>;
  /** The private state this entry leads to; undefined: none. */
  made: (e: JournalEntry) => unknown;
  /** The number of that value where the entry has it (a deployment). Else the stored one's: nothing changes the shape while a request is open. */
  shape?: (e: JournalEntry) => number;
  /** What of it belongs on this device in any case, because nothing is there (a deployment: start/deploy.ts). */
  fill?: (e: JournalEntry) => Promise<unknown>;
}
/** The person's: 'conflict' and 'undecidable', except what the guard says is broken ('stopped'). */
export const forPerson = (r: Pick<SettleResult, 'outcome' | 'reason'> | undefined): boolean => (r?.outcome === 'conflict' || r?.outcome === 'undecidable') && r.reason !== 'invariant';

/** How the request stands that a press ended with, of whichever guard: what forPerson() is asked of (I471: "OK" is beside the sentence on every press that says it). */
export const settledOf = (e: unknown): SettleResult | undefined => (e instanceof PendingCallError ? e.settled : e instanceof CallNotStoredError && e.entry?.key ? { key: e.entry.key, entry: e.entry, outcome: e.outcome, reason: e.reason, detail: e.detail } as SettleResult : undefined);

export function createClosing(d: ClosingDeps) {
  const change = (key: string, fn: (l: Aside[]) => Aside[]) => d.vault.record<Closed>('closed', (c) => ({ v: 1, by: { ...c?.by, [key]: fn(c?.by[key] ?? []) } }));
  const as = (value: unknown, shape: number, id?: string): Aside => ({ hash: H(value), value, ...(id === undefined ? {} : { id }), ...(shape ? { shape } : {}), at: new Date().toISOString() });
  /** (I311: a value that is damaged still has its number in its row, else it is taken for one of this page: the request is ended all the same, and a backup brings the value back) */
  const shapeOf = async (address: string, id: string) => (await d.vault.meta(address, id).catch(async (e) => { if (!isDamaged(e)) throw e; return { shape: await d.vault.shapeLeft(address, id).catch(() => undefined) ?? d.shape(address, id) }; }))?.shape ?? 0;
  const put = (key: string, x: Aside) => change(key, (l) => [x, ...l.filter((y) => y.hash !== x.hash)].slice(0, KEPT));

  /** Recovery.acknowledge of such a request. The rows are asked for again: "what this device has" is what it has when the person says so. */
  const end = (g: () => ClosingGuard, { key, id }: Pick<EntryInfo, 'key' | 'id'>) => async (): Promise<void> => {
    const now = async () => { const rs = await g().settle(); if (rs.some((x) => x.key === key && !x.entry && x.outcome === 'offline')) throw new Error('call-guard/start: its record cannot be read now'); /* I334: not "over by now" */ return rs.find((x) => x.key === key && x.entry?.id === id); };
    try {
      let r = await now(); if (!r) return; // over by now: another press or tab
      const e = await g().journal.get(key); if (forPerson(r) && e?.id === id && g().fill) { await g().fill!(e); r = await now(); if (!r) return; }
      if (!forPerson(r)) return d.again(key, id); // (saved as ever, or nobody can tell now: that is said)
      const made = e?.id === id ? g().made(e) : undefined;
      if (e && made !== undefined && made !== null) await put(keyOf(e.contractAddress, e.privateStateId, d.vault.scope), as(made, g().shape?.(e) ?? await shapeOf(e.contractAddress, e.privateStateId), id));
      if (r.outcome === 'conflict' || r.reason === 'fail-fallible') await g().resolve(key, 'drop', { id, storedHash: r.storedHash! }, { allowLanded: true });
      else await g().discard(key, { id, force: true, reason: 'the person goes on with the data of this device' });
      await d.over(id, made === undefined ? undefined : e?.nextHash);
    } catch { d.again(key, id); } // held by another tab, or changed that very moment: nothing was ended
  };

  /** The contract refused a request made with what is here, and something was put aside for this private state: what puts that in its place (and this aside). */
  async function other(address: string, id: string): Promise<(() => Promise<void>) | undefined> {
    const key = keyOf(address, id, d.vault.scope);
    const look = async () => { const shape = await shapeOf(address, id), cur: unknown = await d.vault.forContract(address).get(id), h = H(cur); return { cur, h, shape, pick: h === ABSENT || h === OPAQUE ? undefined : (await d.vault.record<Closed>('closed'))?.by[key]?.find((x) => x.hash !== h && (x.shape ?? 0) <= d.shape(address, id)) }; };
    if (!(await look()).pick) return undefined;
    return async () => {
      try {
        await d.undisturbed(address, id, async () => {
          const { cur, h, shape, pick } = await look(); if (!pick) return;
          // aside before it is replaced; both to the end, so that the one offered next is the one that was not tried longest
          await change(key, (l) => [...l.filter((x) => x.hash !== h && x.hash !== pick.hash).slice(0, KEPT - 2), as(cur, shape), pick]);
          await d.vault.update(address, id, (x) => { if (H(x) !== h) throw new Error('call-guard/start: the data changed that very moment'); return pick.value; }, { keep: true, shape: pick.shape ?? 0 }); // (kept: undoChange() takes it back)
        });
        await d.fit(address, id).catch(() => {}); // (else at the next press, which says what is wrong)
      } catch { /* as it was: the next refusal offers it again */ }
    };
  }
  /** I752: nothing that was put aside for this private state is kept any more (nor in the second copy of the record: vault.record() writes both). */
  const forget = async (address: string, id: string): Promise<void> => { const its = new Set([address, address.toLowerCase()].map((a) => keyOf(a, id, d.vault.scope))); await d.vault.record<Closed>('closed', (c) => (c && Object.keys(c.by).some((k) => its.has(k)) ? { ...c, by: Object.fromEntries(Object.entries(c.by).filter(([k]) => !its.has(k))) } : undefined)); };
  return { end, other, forget, /** Put aside by another decision of the person (a restore that takes the backup's side). */ aside: async (address: string, id: string, value: unknown, shape?: number) => put(keyOf(address, id, d.vault.scope), as(value, shape ?? await shapeOf(address, id))) };
}
export type Closing = ReturnType<typeof createClosing>;
