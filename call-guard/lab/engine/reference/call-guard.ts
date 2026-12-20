// Reference subject "call-guard": the same DApp with every call through guard.callTx and guard.reconcile() on start,
// over the lab's durable private-state store (the official-store stand-in). The guard module (Node entry, browser
// entry, or a mutated copy for L4) and the journal store are injected, so this file has no node: imports.
// Only call-guard's public API is used: createCallGuard, reconcile, callTx, stateHash, a JournalStore.
import type { LabSubject, LabStorage } from '../contract.ts';

export interface GuardEnv {
  createCallGuard(providers: any, opts: any): any;
  stateHash(s: unknown): string;
  journalFor(storage: LabStorage): any;
  /** Shown in cell notes when not the shipped guard (L4 mutants). */
  label?: string;
}

export function callGuardSubject(env: GuardEnv, name = 'call-guard'): LabSubject {
  return {
    name,
    caps: { journal: true, durableStore: true, backup: false, tabs: true },
    async open(ctx) {
      const p = ctx.providers;
      const { address, privateStateId } = ctx.contract;
      const guard = env.createCallGuard(p, {
        journal: env.journalFor(ctx.storage), chain: p.indexer, sdk: ctx.sdk, scope: ctx.scope,
        waitMs: ctx.timing.waitMs, pollMs: ctx.timing.pollMs, ttlMarginMs: ctx.timing.ttlMarginMs,
      });
      return {
        async call(circuit, args) {
          try { await guard.callTx({ contractAddress: address.toLowerCase(), privateStateId, circuitId: circuit, args }); return { ok: true }; }
          catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}${e?.outcome ? `(${e.outcome})` : ''}: ${String(e?.message ?? e).slice(0, 120)}` }; }
        },
        async recover() { return { outcomes: (await guard.reconcile()).map((r: any) => String(r.outcome)) }; },
        async stateHash(_addr, id) { const s = await p.privateStateProvider.get(id); return s === null || s === undefined ? null : env.stateHash(s); },
        async close() {},
      };
    },
  };
}
