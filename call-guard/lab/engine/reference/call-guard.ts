// Reference subject "call-guard": the same DApp with every call through guard.callTx and guard.reconcile() on start,
// over the lab's durable private-state store (the official-store stand-in). The guard module (Node entry, browser
// entry, or a mutated copy for L4) and the journal store are injected, so this file has no node: imports.
// Only call-guard's public API is used: createCallGuard, reconcile, callTx, resolve, discard, stateHash, a JournalStore.
// LAB3 (E9): resolve(hint) is what a person does with what reconcile() leaves to a person, as call-guard's own errors
// say (guard.ts wayOut): conflict / undecidable -> resolve(key, 'store' | 'drop', seen) by what the chain shows (hint);
// an undecidable across eras / without ids or TTL -> discard(key, { id, force, reason }); another network ->
// discard(key, { id }); unreadable -> discard(key). Another account's entry is not this person's: refused.
import type { LabSubject, LabStorage, PersonHint } from '../contract.ts';
import { officialJoin } from './join.ts';

export interface GuardEnv {
  createCallGuard(providers: any, opts: any): any;
  stateHash(s: unknown): string;
  journalFor(storage: LabStorage): any;
  /** Shown in cell notes when not the shipped guard (L4 mutants). */
  label?: string;
}

/** A person settles every entry reconcile() leaves to a person (E9). One word per entry acted on. */
export async function personSettles(guard: any, hint: PersonHint): Promise<{ actions: string[] }> {
  const actions: string[] = [];
  for (const r of await guard.reconcile()) {
    const id = r.entry?.id;
    try {
      if (r.outcome === 'unreadable') { await guard.discard(r.key); actions.push('discard'); }
      else if (r.reason === 'cross-era' || r.reason === 'no-tx-ids-or-ttl') { await guard.discard(r.key, { id, force: true, reason: 'lab person: the chain was checked by hand' }); actions.push('force-discard'); }
      else if (r.outcome === 'conflict' || r.outcome === 'undecidable') { const a = hint.landed ? 'store' : 'drop'; await guard.resolve(r.key, a, { id, storedHash: r.storedHash }); actions.push(`resolve-${a}`); }
      else if (r.outcome === 'foreign') { await guard.discard(r.key, { id }); actions.push('discard'); }
    } catch { actions.push('refused'); }
  }
  return { actions };
}

export function callGuardSubject(env: GuardEnv, name = 'call-guard'): LabSubject {
  return {
    name,
    caps: { journal: true, durableStore: true, backup: false, tabs: true },
    async open(ctx) {
      const p = ctx.providers;
      const { address, privateStateId } = ctx.contract;
      const guard = env.createCallGuard(p, {
        holdUntold: false, // as measured: this subject's person never says "seen"
        journal: env.journalFor(ctx.storage), chain: p.indexer, sdk: ctx.sdk, scope: ctx.scope,
        waitMs: ctx.timing.waitMs, pollMs: ctx.timing.pollMs, ttlMarginMs: ctx.timing.ttlMarginMs,
      });
      return {
        async call(circuit, args) {
          try { await guard.callTx({ contractAddress: address.toLowerCase(), privateStateId, circuitId: circuit, args }); return { ok: true }; }
          catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}${e?.outcome ? `(${e.outcome})` : ''}: ${String(e?.message ?? e).slice(0, 120)}` }; }
        },
        async recover() { return { outcomes: (await guard.reconcile()).map((r: any) => String(r.outcome)) }; },
        resolve: (hint) => personSettles(guard, hint),
        join: () => officialJoin(ctx.sdk, p, p.privateStateProvider, address.toLowerCase(), privateStateId), // E13: the guard does not change how the app joins
        async stateHash(_addr, id) { const s = await p.privateStateProvider.get(id); return s === null || s === undefined ? null : env.stateHash(s); },
        async close() {},
      };
    },
  };
}
