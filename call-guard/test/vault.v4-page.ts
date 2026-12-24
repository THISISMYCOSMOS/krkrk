// V4 page: test/browser/page.ts (call-guard's browser trials) with the private state store replaced by the vault:
// one vault per account over the official Level provider (browser-level), the browser's Web Locks, the fake indexer
// of test/vault.v4.ts. The guard, journal, fake SDK, submitter and window.cg API are those of page.ts. Changes:
// the contract address is a valid 32-byte hex (Level checks it), the store is async (vault), and every page opens the
// three account vaults before it says ready. Write counters stay in localStorage (counts only, no state).
import { createCallGuard, IndexedDbJournalStore, PendingCallError, CallNotStoredError, StaleDecisionError, wasNotSent, stateHash, type Seen } from '../src/browser.ts';
import { createVault, type Vault } from '../vault/index.ts';
import { connectFollowing, type FollowOpts } from './browser/follow.ts';

const log = (...a: unknown[]) => console.log('[page]', ...a);
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
const ADDR = 'c1'.repeat(32);
const PW = 'Vault-V4-Browser-Pass!3';
const UNSCOPED = 'unscoped-app'; // the vault (Level) needs an accountId even when the guard has no scope
let acct: string | undefined;
const vaults = new Map<string, Vault>();
const vaultOf = (a: string | undefined) => { const v = vaults.get(a ?? UNSCOPED); if (!v) throw new Error('vault not open for ' + a); return v; };
type Kind = 'init' | 'guard' | 'app';
const wKey = (kind: Kind, a: string | undefined) => `w:${kind}:${a ?? '-'}`;
const bump = (kind: Kind, a: string | undefined) => localStorage.setItem(wKey(kind, a), String(Number(localStorage.getItem(wKey(kind, a)) ?? 0) + 1));
const raw = {
  get: async (a: string | undefined, k: string): Promise<any> => vaultOf(a).forContract(ADDR).get(k),
  set: async (a: string | undefined, k: string, v: unknown, kind: Kind) => { bump(kind, a); await vaultOf(a).forContract(ADDR).set(k, v); },
};
const storeFor = (a: string | undefined) => ({ get: (k: string) => raw.get(a, k), set: (k: string, v: unknown) => raw.set(a, k, v, 'guard') });
const submitter = (who: () => string | undefined) => ({
  submitTx: async (f: any) => { const r = await fetch('/submit', { method: 'POST', body: JSON.stringify({ id: f.id, ttl: f.ttl, account: who() ?? '' }) }); if (!r.ok) throw new Error('submit failed'); return f.id; },
});
let proveMs = 0;
const sdk = {
  createUnprovenCallTx: async (p: any, o: any) => {
    const cur = (await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId)) ?? { votes: 0n };
    await new Promise((r) => setTimeout(r, 200));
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
const deps = { current: () => acct, storeFor, submitter, guardOptions } as any;

function connect(account?: string) {
  const providers: any = { privateStateProvider: { forContract: () => storeFor(account) }, midnightProvider: submitter(() => account) };
  const guard = createCallGuard(providers, { ...guardOptions(), ...(account ? { scope: account } : {}) });
  return { providers, guard };
}
const init = async (a: string | undefined) => { if ((await raw.get(a, 'vote')) === null) await raw.set(a, 'vote', { votes: 0n }, 'init'); };
let guard: ReturnType<typeof createCallGuard>;
const outcome = (e: unknown) => e instanceof PendingCallError ? 'busy' : e instanceof CallNotStoredError ? 'notstored:' + e.outcome
  : wasNotSent(e) ? 'notsent' : e instanceof StaleDecisionError ? 'stale' : 'error:' + (e as Error).message;
(window as any).cg = {
  init: async (a: string | undefined = acct) => init(a),
  connect: async (name?: string) => { acct = name; guard = connect(name).guard; await init(name); },
  account: async (name: string) => { acct = name; guard = connect(name).guard; await init(name); },
  follow: async (name: string, o: FollowOpts) => { acct = name; guard = connectFollowing(name, o, deps).guard; await init(name); },
  wallet: async (name?: string) => { acct = name; },
  proveMs: async (ms: number) => { proveMs = ms; },
  votes: async (a: string | undefined = acct) => { const v = await raw.get(a, 'vote'); return v === null ? 'none' : String(v.votes); },
  setVotes: async (a: string | undefined, n: number) => raw.set(a, 'vote', { votes: BigInt(n) }, 'app'),
  hashOf: async (a: string | undefined) => stateHash(await raw.get(a, 'vote')),
  writes: async (a: string | undefined) => ({ init: Number(localStorage.getItem(wKey('init', a)) ?? 0), guard: Number(localStorage.getItem(wKey('guard', a)) ?? 0), app: Number(localStorage.getItem(wKey('app', a)) ?? 0) }),
  call: async () => { try { const r = await guard.callTx({ contractAddress: ADDR, privateStateId: 'vote', circuitId: 'vote', args: [] }); return 'stored:' + r.status; } catch (e) { return outcome(e); } },
  /** The screen of an app: what landed is told, and acknowledged (I50: else its marker stays and holds the same request once). */
  reconcile: async () => {
    const rs = await guard.reconcile();
    for (const r of rs) if (r.outcome === 'stored' && r.entry?.id) await guard.acknowledge(r.key, { id: r.entry.id });
    return rs.map((r) => r.outcome).join(',');
  },
  reconcileFull: async () => (await guard.reconcile()).map((r) => ({ key: r.key, outcome: r.outcome, id: r.entry?.id, storedHash: r.storedHash })),
  resolve: async (key: string, action: 'store' | 'drop', seen: Seen, opts?: { allowLanded?: boolean }) => { try { return 'ok:' + (await guard.resolve(key, action, seen, opts)).journal; } catch (e) { return outcome(e); } },
  pending: async () => (await guard.pending()).entries.map((e) => e.phase + (e.scope ? '@' + e.scope : '')).join(','),
  pendingCount: async () => (await guard.pending()).entries.length,
  /** vault view of an account's key (V-I1 after the trial): generation and whether meta and state agree. */
  vaultMeta: async (a: string | undefined) => { const m = await vaultOf(a).meta(ADDR, 'vote'); return m && { generation: m.generation, outsideWrites: m.outsideWrites ?? 0 }; },
};
for (const a of [UNSCOPED, 'A', 'B']) {
  vaults.set(a, await createVault({ name: 'cg-v4', accountId: a, password: () => PW, networkId: 'undeployed', indexerUri: location.origin + '/graphql', signingKeyDelegate: null, onEvent: (e) => log('vault', e.code) }));
}
guard = connect().guard;
log('ready');
