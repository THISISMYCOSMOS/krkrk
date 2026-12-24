// Test page: the real browser entry (IndexedDB journal, Web Locks, indexer reader) with a fake SDK and a fake indexer
// served by run.ts. Exposes window.cg for the test driver.
import { createCallGuard, IndexedDbJournalStore, PendingCallError, CallNotStoredError, StaleDecisionError, wasNotSent, stateHash, type Seen } from '../../src/browser.ts';
import { connectFollowing, type FollowOpts } from './follow.ts';

const log = (...a: unknown[]) => console.log('[page]', ...a);
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
// Private state stores: localStorage, one per account (as simple as a DApp's own store; the journal is what is under test).
const enc = (v: any) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? { $b: String(x) } : x));
const dec = (s: string | null) => (s === null ? null : JSON.parse(s, (_k, x) => (x && typeof x === 'object' && typeof x.$b === 'string' ? BigInt(x.$b) : x)));
// Accounts (I27/I28): `acct` is the wallet's CURRENT account (what the wallet shows now; undefined = no account, the
// unscoped trials 1–6 and 8). connect(account) builds providers and a guard PINNED to one account: the store, the
// submitter (wallet session) and scope all come from that one value and never read `acct` again. The store that
// follows `acct` lives in follow.ts and is used only as a negative control. All accounts share the SAME journal
// (same IndexedDB name and password).
let acct: string | undefined;
const psKey = (a: string | undefined, k: string) => 'ps:' + (a ? a + ':' : '') + k;
// Write counters per account and kind, in localStorage so they are shared by tabs and survive reloads:
//   init  = the page creating an empty state ({ votes: 0 }) for an account that had none (not a guard write)
//   guard = a write through the providers' store (callTx, reconcile, resolve)
//   app   = the test changing the stored state behind the guard's back (to make a conflict)
type Kind = 'init' | 'guard' | 'app';
const wKey = (kind: Kind, a: string | undefined) => `w:${kind}:${a ?? '-'}`;
const bump = (kind: Kind, a: string | undefined) => localStorage.setItem(wKey(kind, a), String(Number(localStorage.getItem(wKey(kind, a)) ?? 0) + 1));
const raw = {
  get: (a: string | undefined, k: string) => dec(localStorage.getItem(psKey(a, k))),
  set: (a: string | undefined, k: string, v: unknown, kind: Kind) => { bump(kind, a); localStorage.setItem(psKey(a, k), enc(v)); },
};
const storeFor = (a: string | undefined) => ({ get: async (k: string) => raw.get(a, k), set: async (k: string, v: unknown) => raw.set(a, k, v, 'guard') });
// The submitter records which account it submitted as (run.ts keeps it per tx id): the chain's view of who paid.
const submitter = (who: () => string | undefined) => ({
  submitTx: async (f: any) => { const r = await fetch('/submit', { method: 'POST', body: JSON.stringify({ id: f.id, ttl: f.ttl, account: who() ?? '' }) }); if (!r.ok) throw new Error('submit failed'); return f.id; },
});
let probe: IndexedDbJournalStore; // case 15
let proveMs = 0; // case 14: time spent "proving" inside submitTxAsync, before the wallet submits
const sdk = {
  createUnprovenCallTx: async (p: any, o: any) => {
    const cur = (await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId)) ?? { votes: 0n };
    await new Promise((r) => setTimeout(r, 200)); // "building"
    return { private: { nextPrivateState: { votes: cur.votes + 1n }, unprovenTx: { id: hex(), ttl: Date.now() + 10 * 60_000 } } };
  },
  submitTxAsync: async (p: any, o: any) => {
    if (proveMs) { log('proving'); await new Promise((r) => setTimeout(r, proveMs)); }
    return p.midnightProvider.submitTx(o.unprovenTx);
  },
  inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
};
const guardOptions = () => ({
  journal: new IndexedDbJournalStore('cg-test', 'test-journal-password-1'), indexerUri: location.origin + '/graphql', sdk, waitMs: 60_000, pollMs: 200,
  onEvent: (e: any) => log('event', e.kind, e.outcome ?? '', e.entry?.phase ?? ''),
});
export interface Deps { current: () => string | undefined; storeFor: typeof storeFor; submitter: typeof submitter; guardOptions: typeof guardOptions }
const deps: Deps = { current: () => acct, storeFor, submitter, guardOptions };

/** The connect bundle: one account -> scope, wallet session (submitter) and private-state store, together. */
function connect(account?: string) {
  const providers: any = { privateStateProvider: { forContract: () => storeFor(account) }, midnightProvider: submitter(() => account) };
  const guard = createCallGuard(providers, { ...guardOptions(), ...(account ? { scope: account } : {}) });
  return { providers, guard };
}
const init = (a: string | undefined) => { if (raw.get(a, 'vote') === null) raw.set(a, 'vote', { votes: 0n }, 'init'); };
let guard = connect().guard;
const outcome = (e: unknown) => e instanceof PendingCallError ? 'busy' : e instanceof CallNotStoredError ? 'notstored:' + e.outcome
  : wasNotSent(e) ? 'notsent' : e instanceof StaleDecisionError ? 'stale' : 'error:' + (e as Error).message;
(window as any).cg = {
  init: async (a: string | undefined = acct) => init(a),
  /** The app reconnects on account `name`: pinned providers + guard for it (and an empty state if it has none). */
  connect: async (name?: string) => { acct = name; guard = connect(name).guard; init(name); },
  account: async (name: string) => { acct = name; guard = connect(name).guard; init(name); }, // case 7
  /** Negative control (follow.ts): providers that follow the wallet's current account. */
  follow: async (name: string, o: FollowOpts) => { acct = name; guard = connectFollowing(name, o, deps).guard; init(name); },
  /** The wallet switches to `name`; the app has not reacted (guard and providers unchanged). */
  wallet: async (name?: string) => { acct = name; },
  proveMs: async (ms: number) => { proveMs = ms; },
  // case 15 (ACCEPTANCE-RC3 #7): a journal store of this tab, the site data cleared behind it, what it says about a reload
  jOpen: async (db: string) => { probe = new IndexedDbJournalStore(db, 'test-journal-password-1'); await probe.create({ key: 'k', id: 'i', contractAddress: 'c', privateStateId: 'p', circuitId: 'x', phase: 'built', owner: { pid: 0, host: 'browser-tab', run: 'r' }, createdAt: 'x', updatedAt: 'x' } as any); return probe.reopenable('k', 'i'); },
  jClear: async (db: string, stores: string[]) => { const d = await new Promise<IDBDatabase>((ok, bad) => { const r = indexedDB.open(db); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); const t = d.transaction(stores, 'readwrite'); for (const s of stores) t.objectStore(s).clear(); await new Promise<void>((ok) => { t.oncomplete = () => ok(); }); d.close(); },
  jDelete: async (db: string) => { void indexedDB.deleteDatabase(db); await new Promise((r) => setTimeout(r, 100)); },
  jLook: async (db: string) => { const t = performance.now(); const says = await probe.reopenable('k', 'i'); return { says, ms: Math.round(performance.now() - t), readsHere: await probe.get('k').then((e) => (e ? 'yes' : 'no'), () => 'throws'), exists: (await indexedDB.databases()).some((x) => x.name === db) }; },
  votes: async (a: string | undefined = acct) => { const v = raw.get(a, 'vote'); return v === null ? 'none' : String(v.votes); },
  setVotes: async (a: string | undefined, n: number) => raw.set(a, 'vote', { votes: BigInt(n) }, 'app'),
  hashOf: async (a: string | undefined) => stateHash(raw.get(a, 'vote')),
  writes: async (a: string | undefined) => ({ init: Number(localStorage.getItem(wKey('init', a)) ?? 0), guard: Number(localStorage.getItem(wKey('guard', a)) ?? 0), app: Number(localStorage.getItem(wKey('app', a)) ?? 0) }),
  call: async () => { try { const r = await guard.callTx({ contractAddress: 'c1', privateStateId: 'vote', circuitId: 'vote', args: [] }); return 'stored:' + r.status; } catch (e) { return outcome(e); } },
  /** The screen of an app: what landed is told, and acknowledged (I50: else its marker stays and holds the same request once). */
  reconcile: async () => {
    const rs = await guard.reconcile();
    for (const r of rs) if (r.outcome === 'stored' && r.entry?.id) await guard.acknowledge(r.key, { id: r.entry.id });
    return rs.map((r) => r.outcome).join(',');
  },
  /** case 16: a pass is settling (the slow indexer), then a second one and a press of the same page */
  overlap: async () => {
    const words = (p: Promise<{ outcome: string }[]>) => p.then((rs) => rs.map((r) => r.outcome).join(','));
    await guard.pending(); // the journal is open: its key takes longer than the 150 ms below on a busy machine
    const first = words(guard.reconcile()); await new Promise((r) => setTimeout(r, 150));
    // the press asks for what just landed and nobody was told: held once with that news (I50), and the next one goes
    const second = words(guard.reconcile()), press = guard.callTx({ contractAddress: 'c1', privateStateId: 'vote', circuitId: 'vote', args: [] }).then(() => 'sent', (e) => (e instanceof PendingCallError && e.settled?.outcome === 'stored' ? 'landed before' : outcome(e)));
    return [...await Promise.all([first, second, press]), await (window as any).cg.call()];
  },
  /** What a confirm dialog would hold: key, outcome, entry id and storedHash from the same result (I32). */
  reconcileFull: async () => (await guard.reconcile()).map((r) => ({ key: r.key, outcome: r.outcome, id: r.entry?.id, storedHash: r.storedHash })),
  resolve: async (key: string, action: 'store' | 'drop', seen: Seen, opts?: { allowLanded?: boolean }) => { try { return 'ok:' + (await guard.resolve(key, action, seen, opts)).journal; } catch (e) { return outcome(e); } },
  pending: async () => (await guard.pending()).entries.map((e) => e.phase + (e.scope ? '@' + e.scope : '')).join(','),
  pendingCount: async () => (await guard.pending()).entries.length,
};
log('ready');
