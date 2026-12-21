// lab subject "memory-sdk": the bboard-ui shape (example-bboard 28b5603, BrowserDeployedBoardManager.ts:226; also
// capacity-exchange, blindcartel, PROBE-W0 table): the plain midnight-js submitCallTx over an in-memory private-state
// provider that lives in the page. A reload (a reopen of the device) starts with an empty Map; nothing survives.
// The provider is the testkit-js inMemoryPrivateStateProvider shape (a Map, forContract-less view here), written out so
// the subject does not load testkit's container stack. No journal, no recovery, no backup (its export is "not
// implemented" in those apps). caps: nothing. Through ctx.instrumentStore so injection points 6 and 7 are reached.
import type { LabSubject, PrivateStateLike } from '../engine/contract.ts';

function inMemoryStore(): PrivateStateLike & { m: Map<string, unknown> } {
  const m = new Map<string, unknown>();
  return { m, get: async (id) => m.get(id) ?? null, set: async (id, s) => { m.set(id, s); }, remove: async (id) => { m.delete(id); }, clear: async () => m.clear() };
}

export function memorySdkSubject(stateHash: (s: unknown) => string): LabSubject {
  return {
    name: 'memory-sdk',
    caps: { journal: false, durableStore: false, backup: false, tabs: false },
    async open(ctx) {
      const mem = inMemoryStore(); // a new page: a new, empty store
      const p = { ...ctx.providers, privateStateProvider: ctx.instrumentStore(mem) };
      const { address, privateStateId } = ctx.contract;
      return {
        async call(circuit, args) {
          try { await ctx.sdk.submitCallTx(p, { contractAddress: address, privateStateId, circuitId: circuit, args }); return { ok: true }; }
          catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` }; }
        },
        async recover() { return { outcomes: [] }; },
        async stateHash(_addr, id) { const s = mem.m.get(id); return s === null || s === undefined ? null : stateHash(s); },
        async close() {},
      };
    },
  };
}
