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
// LAB3: resolve() = the person's way out (E9): the reference call-guard subject's (journal entries), then, if the vault
// says its store belongs to another network (VaultForeignNetworkError: "Use archive() and rebaseNetwork() to move
// on"), exactly that: archive() then rebaseNetwork() with what network() shows. The vault's chain gets an anchor() with
// fixed lab values (as portable's labAnchor: the fake chain has no block hash or height). labSetState (E12, scene 25).
// No node: imports (the Chromium page bundles this file).
import { createVault, type LockManagerLike } from '../../vault/index.ts';
import { exportBackup, importBackup, fromVault, type AnchorReader } from '../../portable/index.ts';
import type { LabContext, LabStorage, LabSubject } from '../engine/contract.ts';
import { personSettles } from '../engine/reference/call-guard.ts';
import { kvLevelFactory, levelName, LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD } from './level-kv.ts';
import { newSecretState } from '../engine/reference/join.ts';

export interface VaultGuardEnv {
  createCallGuard(providers: any, opts: any): any;
  stateHash(s: unknown): string;
  journalFor(storage: LabStorage): any;
  /** undefined: the vault's default (navigator.locks). */
  locksFor(storage: LabStorage): LockManagerLike | undefined;
  /** LAB4 T0: another commit's vault / portable (lab/t0/old.ts), a subject name, a contract with more circuits. Default: this tree's. */
  vault?: { createVault: typeof createVault };
  portable?: { exportBackup: typeof exportBackup; importBackup: typeof importBackup; fromVault: typeof fromVault };
  name?: string;
  sdk?(sdk: LabContext['sdk']): LabContext['sdk'];
}

function labAnchor(ctx: LabContext): AnchorReader {
  return { async read() { const a = await ctx.providers.indexer.observe([]); return { genesis: await ctx.providers.indexer.genesis(), height: 0, blockHash: 'lab-fake-chain', chainTime: a.time.toISOString() }; } };
}

export function vaultGuardPortableSubject(env: VaultGuardEnv): LabSubject {
  return {
    name: env.name ?? 'vault-guard-portable',
    caps: { journal: true, durableStore: true, backup: true, tabs: true },
    async open(ctx) {
      const { address, privateStateId } = ctx.contract;
      const locks = env.locksFor(ctx.storage);
      const P = env.portable ?? { exportBackup, importBackup, fromVault };
      const sdk = env.sdk ? env.sdk(ctx.sdk) : ctx.sdk;
      const vault = await (env.vault?.createVault ?? createVault)({
        name: levelName(ctx.storage, 'vault-guard-portable'), accountId: ctx.scope, password: () => LAB_STORE_PASSWORD,
        networkId: ctx.network.networkId, chain: { ...ctx.providers.indexer, anchor: async () => ({ height: 0, blockHash: 'lab-fake-chain', chainTime: (await ctx.providers.indexer.observe([])).time.toISOString() }) }, levelFactory: kvLevelFactory(ctx.storage), ...(locks ? { locks } : {}),
        signingKeyDelegate: null, // the lab DApp never deploys
      });
      const view = vault.forContract(address);
      const p = { ...ctx.providers, privateStateProvider: ctx.instrumentStore(view) };
      const journal = env.journalFor(ctx.storage);
      const guard = env.createCallGuard(p, {
        holdUntold: false, // as measured: this subject's person never says "seen"
        journal, chain: ctx.providers.indexer, sdk, scope: vault.scope, scopeNow: () => vault.scope,
        waitMs: ctx.timing.waitMs, pollMs: ctx.timing.pollMs, ttlMarginMs: ctx.timing.ttlMarginMs,
      });
      const port = P.fromVault(vault); const anchor = labAnchor(ctx);
      let attached = true; // scenes without a join (1–26) call at once, as before
      return {
        async call(circuit, args) {
          if (!attached) return { ok: false, error: 'not attached: the join was refused (E13)' };
          try { await guard.callTx({ contractAddress: address, privateStateId, circuitId: circuit, args }); return { ok: true }; }
          catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}${e?.outcome ? `(${e.outcome})` : ''}: ${String(e?.message ?? e).slice(0, 120)}` }; }
        },
        async recover() { return { outcomes: (await guard.reconcile()).map((r: any) => String(r.outcome)) }; },
        async resolve(hint) { // E9
          const { actions } = await personSettles(guard, hint);
          try {
            const n = await vault.network();
            if (n.state === 'foreign-network' && n.current) {
              // one decision (move this store to the new network), two calls: one person action
              await vault.archive({ password: LAB_BACKUP_PASSWORD });
              const archivedBackupId = (await vault.network()).archived?.backupId;
              if (archivedBackupId) { await vault.rebaseNetwork({ network: n.current, archivedBackupId }); actions.push('archive-rebase'); } else actions.push('archive-only');
            }
          } catch { actions.push('refused'); }
          return { actions };
        },
        async labSetState(s) { await view.set(privateStateId, s); }, // E12: another program writes the vault's view
        // E13 (scene 28, N1): open the stored state (nothing stored -> VaultStateMissingError, nothing written) or, when a
        // person chose "new participant", create it; then find WITHOUT initialPrivateState (6.0.0 reads what the vault holds).
        // A refused join leaves the app unattached: no call until a join succeeds (the real SDK has no contract handle then).
        async join(o) {
          try {
            if (o?.create) await vault.create(address, privateStateId, newSecretState()); else await vault.open(address, privateStateId);
            await sdk.findDeployedContract!(p, { contractAddress: address, privateStateId });
            attached = true; return { ok: true };
          } catch (e: any) {
            attached = false;
            const word = e?.code === 'CALL_GUARD_VAULT_STATE_MISSING' ? 'state-missing' : e?.code === 'CALL_GUARD_VAULT_STATE_MISMATCH' ? 'state-mismatch' : e?.code === 'CALL_GUARD_VAULT_STATE_EXISTS' ? 'state-exists' : 'join-refused';
            return { ok: false, word, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` };
          }
        },
        async stateHash(_addr, id) { const s = await view.get(id); return s === null || s === undefined ? null : env.stateHash(s); },
        async exportBackup() { return (await P.exportBackup({ password: LAB_BACKUP_PASSWORD, vault: port, journal, networkId: ctx.network.networkId, anchor, partial: true })).file; },
        async importBackup(file) {
          const rep = await P.importBackup(file, { password: LAB_BACKUP_PASSWORD, vault: port, guard, networkId: ctx.network.networkId, anchor, era: sdk.era });
          return { verdicts: rep.rows.map((r) => r.verdict), outcomes: rep.rows.filter((r) => r.verdict === 'carried' && r.outcome).map((r) => String(r.outcome)) };
        },
        async close() {},
      };
    },
  };
}
