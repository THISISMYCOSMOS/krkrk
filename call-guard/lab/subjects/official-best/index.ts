// lab subject "official-best" (C26 / Q7, LAB-CONTRACT 1.2 M4): the best a DApp gets from midnight-js 6.0.0 alone, no
// call-guard and no journal of its own:
//   - the OFFICIAL Level private-state provider (levelPrivateStateProvider, account-scoped by the wallet account, its
//     password policy and encryption), its backend in the device's lab storage (../level-kv.ts, for scene 11's wipe);
//   - the plain submitCallTx (build, prove, balance, submit, wait for the block, store the next state);
//   - error handling as the midnight-js-contracts 6.0.0 README "Handling Errors" says: one class per fault, branch on the
//     registered code (`MIDNIGHT_JS_C_TX_FAILED`) rather than instanceof; TxFailedError.privateState is stored by
//     nothing, "read the chain first, and store [it] only if the operation landed". A ledger 9 call's contract part is
//     the fallible segment, so a recorded failure (FailEntirely / FailFallible) leaves the state as it was. Every other
//     error is rethrown to the caller (here: the call reports not ok). 6.0.0 has no ledger 9 class for "submitted, answer
//     unknown" (#1746 is an outside draft), so there is nothing official to recover from after a cut. (The fake chain
//     never records a failed status: the TxFailedError branch is the documented shape, not exercised by a scene.)
//   - backup = the official exportPrivateStates / importPrivateStates of the contract's view, with its own password;
//     import with conflictStrategy 'skip' (never overwrite a state the device already holds: the careful choice of the
//     three; the default 'error' imports nothing on a conflict and 'overwrite' would roll a newer state back).
// caps { journal: false, durableStore: true, backup: true, tabs: false } (LAB-CONTRACT 1.2).
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import type { LabSubject } from '../../engine/contract.ts';
import { kvLevelFactory, levelName, LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD } from '../level-kv.ts';
import { officialJoin } from '../../engine/reference/join.ts';

export function officialBestSubject(stateHash: (s: unknown) => string): LabSubject {
  return {
    name: 'official-best',
    caps: { journal: false, durableStore: true, backup: true, tabs: false },
    async open(ctx) {
      const { address, privateStateId } = ctx.contract;
      const level = levelPrivateStateProvider<string, unknown>({
        midnightDbName: levelName(ctx.storage, 'official-best'), accountId: ctx.scope,
        privateStoragePasswordProvider: () => LAB_STORE_PASSWORD, levelFactory: kvLevelFactory(ctx.storage),
      });
      const view = level.forContract(address);
      const p = { ...ctx.providers, privateStateProvider: ctx.instrumentStore(view) };
      return {
        async call(circuit, args) {
          try { await ctx.sdk.submitCallTx(p, { contractAddress: address, privateStateId, circuitId: circuit, args }); return { ok: true }; }
          catch (e: any) {
            if (e?.code === 'MIDNIGHT_JS_C_TX_FAILED' && e.operation === 'call') return { ok: false, error: `TxFailedError: recorded ${String(e.record?.status ?? 'failed')}; state kept` };
            return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` };
          }
        },
        async recover() { return { outcomes: [] }; },
        async labSetState(s) { await view.set(privateStateId, s); }, // E12 (scene 25): another program writes the Level store
        join: () => officialJoin(ctx.sdk, p, view, address, privateStateId), // E13: the official examples' join over the official Level store
        async stateHash(_addr, id) { const s = await view.get(id); return s === null || s === undefined ? null : stateHash(s); },
        async exportBackup() { return JSON.stringify(await view.exportPrivateStates({ password: LAB_BACKUP_PASSWORD })); },
        async importBackup(file) {
          const r = await view.importPrivateStates(JSON.parse(file), { password: LAB_BACKUP_PASSWORD, conflictStrategy: 'skip' });
          return { verdicts: [r.imported ? 'imported' : r.skipped ? 'skipped' : 'empty'] };
        },
        async close() {},
      };
    },
  };
}
