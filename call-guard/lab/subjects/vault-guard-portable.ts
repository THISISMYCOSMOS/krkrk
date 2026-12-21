// lab subject "vault-guard-portable": the full stack through public entry points only (vault/index.ts,
// portable/index.ts, and call-guard's Node or browser entry, injected like the reference call-guard subject):
//   - vault (createVault) over the official Level provider, its backend in the device's lab storage (level-kv.ts);
//     locks: in Node there are no Web Locks, so devices on the same storage in one process share one memoryLocks()
//     (= one browser profile's navigator.locks) and a child process (kill runner) is its own profile; in Chromium the
//     vault's default, navigator.locks of the tab's context (same storage = same context);
//   - call-guard (createCallGuard) with providers.privateStateProvider = the vault's view of the contract (through
//     ctx.instrumentStore for injection points 6 and 7), scope = scopeNow = vault.scope (README: accountId = vault scope
//     = guard scope), the entry's journal store beside the store (Node: file, browser: IndexedDB), chain = the lab
//     indexer (E3);
//   - portable exportBackup / importBackup over fromVault(vault) and the guard's journal; the anchor is read through
//     the lab indexer (the fake chain has no block hash or height to give: fixed lab values, the anchor is recorded,
//     not judged).
// caps { journal, durableStore, backup, tabs }: every scene is in caps, and the pass statements are asserted (ASSERTED).
// No node: imports (the Chromium page bundles this file).
import { createVault, type LockManagerLike } from '../../vault/index.ts';
import { exportBackup, importBackup, fromVault, type AnchorReader } from '../../portable/index.ts';
import type { LabContext, LabStorage, LabSubject } from '../engine/contract.ts';
import { kvLevelFactory, levelName, LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD } from './level-kv.ts';

export interface VaultGuardEnv {
  createCallGuard(providers: any, opts: any): any;
  stateHash(s: unknown): string;
  journalFor(storage: LabStorage): any;
  /** undefined: the vault's default (navigator.locks). */
  locksFor(storage: LabStorage): LockManagerLike | undefined;
}

function labAnchor(ctx: LabContext): AnchorReader {
  return { async read() { const a = await ctx.providers.indexer.observe([]); return { genesis: await ctx.providers.indexer.genesis(), height: 0, blockHash: 'lab-fake-chain', chainTime: a.time.toISOString() }; } };
}

export function vaultGuardPortableSubject(env: VaultGuardEnv): LabSubject {
  return {
    name: 'vault-guard-portable',
    caps: { journal: true, durableStore: true, backup: true, tabs: true },
    async open(ctx) {
      const { address, privateStateId } = ctx.contract;
      const locks = env.locksFor(ctx.storage);
      const vault = await createVault({
        name: levelName(ctx.storage, 'vault-guard-portable'), accountId: ctx.scope, password: () => LAB_STORE_PASSWORD,
        networkId: ctx.network.networkId, chain: ctx.providers.indexer, levelFactory: kvLevelFactory(ctx.storage), ...(locks ? { locks } : {}),
        signingKeyDelegate: null, // the lab DApp never deploys
      });
      const view = vault.forContract(address);
      const p = { ...ctx.providers, privateStateProvider: ctx.instrumentStore(view) };
      const journal = env.journalFor(ctx.storage);
      const guard = env.createCallGuard(p, {
        journal, chain: ctx.providers.indexer, sdk: ctx.sdk, scope: vault.scope, scopeNow: () => vault.scope,
        waitMs: ctx.timing.waitMs, pollMs: ctx.timing.pollMs, ttlMarginMs: ctx.timing.ttlMarginMs,
      });
      const port = fromVault(vault); const anchor = labAnchor(ctx);
      return {
        async call(circuit, args) {
          try { await guard.callTx({ contractAddress: address, privateStateId, circuitId: circuit, args }); return { ok: true }; }
          catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}${e?.outcome ? `(${e.outcome})` : ''}: ${String(e?.message ?? e).slice(0, 120)}` }; }
        },
        async recover() { return { outcomes: (await guard.reconcile()).map((r: any) => String(r.outcome)) }; },
        async stateHash(_addr, id) { const s = await view.get(id); return s === null || s === undefined ? null : env.stateHash(s); },
        async exportBackup() { return (await exportBackup({ password: LAB_BACKUP_PASSWORD, vault: port, journal, networkId: ctx.network.networkId, anchor })).file; },
        async importBackup(file) {
          const rep = await importBackup(file, { password: LAB_BACKUP_PASSWORD, vault: port, guard, networkId: ctx.network.networkId, anchor, era: ctx.sdk.era });
          return { verdicts: rep.rows.map((r) => r.verdict), outcomes: rep.rows.filter((r) => r.verdict === 'carried' && r.outcome).map((r) => String(r.outcome)) };
        },
        async close() {},
      };
    },
  };
}
