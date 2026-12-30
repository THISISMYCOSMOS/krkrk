// call-guard/start: a deployment the wallet refused, pressed again (INVARIANTS I73). A refused transaction may still have been relayed
// and land late; a NEW deployment beside it then gives two contracts. So the same press goes on with the SAME deployment: the
// contract it was made for (its address, signing key and first state are in its record) in a transaction of its own. The
// ledger creates an address once: whichever transaction gets there first, the other one fails and there is one contract
// (test/devnet/deploy-same.ts).
//
// One deployment, one record: the record of the refused one is not touched until the new transaction is written, and is then
// replaced by it in one write that names the ids of both. So it is settled as landed when any of its transactions landed, and as
// gone only when none can land any more. Nothing new is stored: the deployment is read back from the journaled transaction.
import type { JournalEntry, JournalStore } from '../src/browser.ts';

/**
 * The deployment of `address` out of the journaled transaction, in a new unproven one that can be balanced; null: it cannot go on, and a new
 * deployment goes as before. `built` is what was built for this press: its code and first ledger must be the same (only the
 * maintenance key and the nonce differ, being drawn anew), or the person would get another contract than the one just asked for.
 * asked (I586): the record says by itself that this very thing was asked for, with its texts in another Unicode form: then the first ledger can have them so, and only the code is compared.
 */
export type SameDeploy = (refused: any, address: string, built: any, networkId: string, asked?: boolean) => Promise<unknown | null>;

export const sameDeploy: SameDeploy = async (refused, address, built, networkId, asked) => {
  const [{ Transaction, Intent, ContractState, ContractMaintenanceAuthority }, { LedgerTransaction }] = await Promise.all([import('@midnightntwrk/ledger-v9'), import('@midnightntwrk/midnight-js-types')]) as any[];
  const read = (tx: any) => tx.deserialize({ v9: Transaction });
  const deploys = (t: any) => [...(t.intents?.values() ?? [])].flatMap((i: any) => i.actions).filter((a: any) => a.initialState !== undefined && a.address !== undefined);
  const now = read(built), [fresh, ...more] = deploys(now), old = deploys(read(refused)).find((a: any) => String(a.address) === address);
  // coins made by the constructor are in an offer of that transaction, which cannot be taken out of a finished one
  if (!old || !fresh || more.length || now.guaranteedOffer !== undefined || now.fallibleOffer?.size) return null;
  const but = (d: any) => { const s = ContractState.deserialize(d.initialState.serialize()); s.maintenanceAuthority = new ContractMaintenanceAuthority([], 0); if (asked) s.data = new ContractState().data; return s.serialize() as Uint8Array; };
  const a = but(old), b = but(fresh);
  if (a.length !== b.length || a.some((x, i) => x !== b[i])) return null;
  const ttl = new Date(Math.min(...[...now.intents.values()].map((i: any) => i.ttl.getTime())));
  return LedgerTransaction.seal('v9', 'Unproven', Transaction.fromParts(networkId, undefined, undefined, Intent.new(ttl).addDeploy(old)));
};

/** A transaction of the deployment `e` as the guard journals it: known by its own ids and those of every one before it. */
export function withEarlier<T extends { txIds: string[]; ttl?: number }>(info: T, e: JournalEntry): T {
  // the record says "gone" by the latest time any of them can land, and that is this one's
  if (info.ttl !== undefined && !(info.ttl >= Date.parse(e.ttl!))) throw new Error('call-guard/start: the wallet gave this transaction less time than the one it refused before; not submitted, try again in a few minutes');
  const has = new Set(info.txIds.map((x) => x.toLowerCase().replace(/^0x/, '')));
  return { ...info, txIds: [...info.txIds, ...e.txIds!.filter((x) => !has.has(x))] };
}

/**
 * The journal of deployments as its guard sees it. goOn(e): the next call in e's slot goes on with e (refused) instead of finding it in the
 * way. Until that call is 'submitting' it is kept here only: a page that dies, a cancel or a failed proof leaves e as it was.
 */
export function goingOn(inner: JournalStore) {
  const on = new Map<string, { was: JournalEntry; now?: JournalEntry; open?: boolean }>();
  const copy = (e: JournalEntry): JournalEntry => ({ ...e });
  const journal: JournalStore = {
    async create(e) {
      const x = on.get(e.key);
      if (!x || x.now) return inner.create(e);
      const there = await inner.get(e.key);
      if (there?.id !== x.was.id || !(there.refused || (x.open && there.landed === undefined))) { on.delete(e.key); return inner.create(e); } // settled meanwhile: the guard finds what is there
      e.id = x.was.id; // the same deployment, so the same record: put() below replaces it and no other
      e.since = x.was.since ?? x.was.createdAt; // I250: its earlier transactions are asked for with it, and may be in a block from before this press
      x.now = copy(e);
      return true;
    },
    async put(e) {
      const x = on.get(e.key);
      if (!x?.now || e.id !== x.was.id) return inner.put(e);
      if (e.phase === 'submitting') { await inner.put(e); on.delete(e.key); } else x.now = copy(e);
    },
    async get(key) { const x = on.get(key); return x?.now ? copy(x.now) : inner.get(key); },
    list: () => inner.list(),
    async remove(key, id) {
      const x = on.get(key);
      if (!x?.now || id !== x.was.id) return inner.remove(key, id);
      on.delete(key);
      const s = await inner.get(key); // the write of 'submitting' failed, and may have gone through all the same: nothing was handed over
      if (s?.id === id && !s.refused) await inner.put(x.was);
    },
    ...(inner.hold ? { hold: (key: string) => inner.hold!(key) } : {}),
    ...(inner.onRemoved ? { onRemoved: (fn: () => void) => inner.onRemoved!(fn) } : {}), // I306
    ...(inner.tag ? { tag: (text: string) => inner.tag!(text) } : {}),
    ...(inner.reopenable ? { reopenable: (key?: string, id?: string) => inner.reopenable!(key, id) } : {}),
  };
  return { journal, /** open: e need not be refused, for a caller that sends e's own bytes again (start/transfer.ts). */ goOn: (e: JournalEntry, open = false) => { on.set(e.key, { was: e, open }); }, over: (key: string) => { on.delete(key); } };
}
