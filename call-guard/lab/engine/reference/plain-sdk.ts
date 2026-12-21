// Reference subject "plain-sdk": a DApp that calls midnight-js submitCallTx with a durable private-state store and
// nothing else (no journal, no recovery). For the lab's self-test and as the comparison column. No node: imports.
import type { LabSubject } from '../contract.ts';
import { officialJoin } from './join.ts';

export function plainSdkSubject(stateHash: (s: unknown) => string): LabSubject {
  return {
    name: 'plain-sdk',
    caps: { journal: false, durableStore: true, backup: false, tabs: false },
    async open(ctx) {
      const p = ctx.providers;
      const { address, privateStateId } = ctx.contract;
      return {
        async call(circuit, args) {
          try { await ctx.sdk.submitCallTx(p, { contractAddress: address, privateStateId, circuitId: circuit, args }); return { ok: true }; }
          catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` }; }
        },
        async recover() { return { outcomes: [] }; },
        join: () => officialJoin(ctx.sdk, p, p.privateStateProvider, address, privateStateId), // E13: the official examples' join
        async stateHash(_addr, id) { const s = await p.privateStateProvider.get(id); return s === null || s === undefined ? null : stateHash(s); },
        async close() {},
      };
    },
  };
}
