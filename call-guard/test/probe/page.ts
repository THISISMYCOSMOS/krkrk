// C1 probe page (scratch, not part of the test suite). call-guard's real browser entry (IndexedDB journal, Web Locks,
// indexer reader) + a fake SDK + a fake indexer (served by run.ts), over one of two private-state stores:
//   ?store=mem    a bboard-ui style in-memory provider (Map in page memory; gone on reload)
//   ?store=level  the official @midnightntwrk/midnight-js-level-private-state-provider 6.0.0 (browser-level = IndexedDB)
// The private state mimics bboard: { secretKey: Uint8Array(32), votes: bigint }.
import { createCallGuard, IndexedDbJournalStore, PendingCallError, CallNotStoredError } from '../../src/browser.ts';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';

const q = new URLSearchParams(location.search);
const STORE = q.get('store') ?? 'mem';
const DB = q.get('db') ?? 'midnight-level-db';
const log = (...a: unknown[]) => console.log('[page]', ...a);
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const rnd = () => crypto.getRandomValues(new Uint8Array(32));
const ADDR = 'c1'.repeat(32); // a syntactically valid 32-byte hex contract address (Level checks it)

// bboard-ui/src/in-memory-private-state-provider.ts, reduced to the 6.0 forContract shape call-guard uses.
function inMemoryPrivateStateProvider() {
  const states = new Map<string, unknown>();
  return {
    forContract: (a: string) => ({
      get: async (id: string) => states.get(`${a}:${id}`) ?? null,
      set: async (id: string, v: unknown) => { states.set(`${a}:${id}`, v); },
      remove: async (id: string) => { states.delete(`${a}:${id}`); },
    }),
  };
}
const PASSWORD = 'Tq7#vLm9!pXr2&Wz';
let psp: any = STORE === 'level'
  ? levelPrivateStateProvider({ midnightDbName: DB, privateStoragePasswordProvider: () => PASSWORD, accountId: 'acct-A' })
  : inMemoryPrivateStateProvider();
const ps = () => psp.forContract(ADDR);

const providers: any = {
  get privateStateProvider() { return psp; },
  midnightProvider: { submitTx: async (f: any) => { const r = await fetch('/submit', { method: 'POST', body: JSON.stringify({ id: f.id }) }); if (!r.ok) throw new Error('submit failed'); return f.id; } },
};
const sdk = {
  createUnprovenCallTx: async (_p: any, o: any) => {
    const cur: any = await ps().get(o.privateStateId);
    if (!cur) throw new Error('no private state');
    await new Promise((r) => setTimeout(r, 200)); // "proving"
    const id = hex(rnd());
    return { private: { nextPrivateState: { ...cur, votes: cur.votes + 1n }, unprovenTx: { id, ttl: Date.now() + 10 * 60_000 } } };
  },
  submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
  inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
};
const guard = createCallGuard(providers, {
  journal: new IndexedDbJournalStore('cg-probe', 'probe-journal-password-1'), indexerUri: location.origin + '/graphql', sdk, waitMs: 60_000, pollMs: 200,
  onEvent: (e) => log('event', e.kind, (e as any).outcome ?? '', (e as any).entry?.phase ?? ''),
});
const FIXED = new Uint8Array(32).fill(7);
const show = (s: any) => (s ? `{secretKey ${hex(s.secretKey).slice(0, 8)}…, votes ${s.votes}}` : String(s));
const short = (e: unknown) => `${(e as Error)?.constructor?.name}: ${String((e as Error)?.message ?? e).slice(0, 160)}`;
const timed = async <T>(f: () => Promise<T>) => { const t = performance.now(); const v = await f(); return { v, ms: Math.round(performance.now() - t) }; };

(window as any).cg = {
  store: STORE,
  /** What a DApp does on (re)start. 'none': nothing. 'random': bboard getPrivateState(): existing ?? new random key. 'fixed': existing ?? a fixed initial state. */
  init: async (mode: 'none' | 'random' | 'fixed') => {
    if (mode === 'none') return show(await ps().get('bboard'));
    const cur = await ps().get('bboard');
    if (!cur) await ps().set('bboard', { secretKey: mode === 'fixed' ? FIXED : rnd(), votes: 0n });
    return show(await ps().get('bboard'));
  },
  state: async () => show(await ps().get('bboard')),
  call: async () => { try { const r = await guard.callTx({ contractAddress: ADDR, privateStateId: 'bboard', circuitId: 'post', args: [] }); return 'stored:' + r.status; }
    catch (e) { return e instanceof PendingCallError ? 'busy' : e instanceof CallNotStoredError ? 'notstored:' + e.outcome : 'error:' + short(e); } },
  reconcile: async () => (await guard.reconcile()).map((r) => `${r.outcome} (${r.detail.slice(0, 110)})`).join(' | ') || '[] (nothing journaled)',
  pending: async () => (await guard.pending()).entries.map((e) => e.phase).join(',') || '-',
  resolve: async (action: 'store' | 'drop') => { const r = (await guard.reconcile()).find((x) => x.entry && x.storedHash); if (!r) return 'no entry to decide'; try { await guard.resolve(r.key, action, { id: r.entry!.id, storedHash: r.storedHash! }); return 'resolved ' + action; } catch (x) { return 'error:' + short(x); } },
  // Raw store access (Level probe).
  raw: {
    get: async (id: string) => { try { const r = await timed(() => ps().get(id)); return { ok: true, value: show(r.v), ms: r.ms }; } catch (e) { return { ok: false, error: short(e) }; } },
    set: async (id: string, votes: number) => { try { const r = await timed(() => ps().set(id, { secretKey: rnd(), votes: BigInt(votes) })); return { ok: true, ms: r.ms }; } catch (e) { return { ok: false, error: short(e) }; } },
    /** read-modify-write votes+1, n times (no lock: what a DApp does with the bare store). */
    bump: async (id: string, n: number) => { const errs: string[] = []; for (let i = 0; i < n; i++) { try { const s: any = await ps().get(id); await ps().set(id, { ...s, votes: s.votes + 1n }); } catch (e) { errs.push(short(e)); } } return errs; },
    exportStates: async () => { try { const r = await ps().exportPrivateStates(); return { ok: true, bytes: JSON.stringify(r).length }; } catch (e) { return { ok: false, error: short(e) }; } },
    reopen: async (db: string) => { psp = levelPrivateStateProvider({ midnightDbName: db, privateStoragePasswordProvider: () => PASSWORD, accountId: 'acct-A' }); return db; },
  },
};
// Q1 hook (probe-Q1): lets q1-page.ts reach the live provider/guard without changing anything above.
(window as any).__cgInternals = { get psp() { return psp; }, set psp(v: any) { psp = v; }, guard, ADDR, show, short, hex, rnd };
log('ready', STORE, DB);
