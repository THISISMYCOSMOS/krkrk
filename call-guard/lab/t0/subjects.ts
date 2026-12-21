// LAB4 T0 subjects (TEST-DESIGN 3, harness validity): the lab must turn red on failures already known to be real.
// Each factory takes the code of one commit (lab/t0/old.ts: the pre-fix 43c3694 or HEAD, both copied out of git) so
// the same scene runs on both. Only public entry points of that commit are used.
//   t0Sdk           two more circuits over the lab contract: `post` leaves the private state as it is (example-bboard's
//                   post / vote: it only reads a secret key), `toggle` adds / removes `flag: true` (A -> B -> A states)
//   t0CallGuard     call-guard over the lab store; its error text starts with the guard's own `journal` claim (F2);
//                   reader 'graphql' = that commit's indexerChain over the lab indexer (B1); deleteJournalAtSubmit (F2)
//   t0Flow          call-guard flow (createFlow) with a durable intent store (f1) or one store per tab (f5)
//   t0VaultPortable vault + portable + guard of that commit (vault f1)
//   journalAB       the 3-arm naive journal (A_FILE / B_FILE of call-guard-3arm-2026-12-20): written AFTER submit returns
//   failStoreOnce   wraps any subject: the private-state write of the device's second call fails (#1807 store write)
import { rmSync } from 'node:fs';
import path from 'node:path';
import type { LabContext, LabSdk, LabStorage, LabSubject } from '../engine/contract.ts';
import { personSettles } from '../engine/reference/call-guard.ts';
import { LAB_JOURNAL_PASSWORD } from '../engine/reference/node.ts';
import { vaultGuardPortableSubject } from '../subjects/vault-guard-portable.ts';
import type { CodeAt } from './old.ts';

const psOf = (p: any, addr: string) => (p.privateStateProvider.forContract ? p.privateStateProvider.forContract(addr) : p.privateStateProvider);
const errText = (e: any) => `${e?.name ?? 'Error'}${e?.outcome ? `(${e.outcome})` : ''}${e?.journal ? ` journal=${e.journal}` : ''}: ${String(e?.message ?? e).slice(0, 120)}`;

/** The lab contract plus `post` (state unchanged) and `toggle` (flag on / off). */
export function t0Sdk(sdk: LabSdk): LabSdk {
  return {
    ...sdk,
    async createUnprovenCallTx(p: any, o: any) {
      const u = await sdk.createUnprovenCallTx(p, o);
      if (o.circuitId === 'post' || o.circuitId === 'toggle') {
        const prev: any = await psOf(p, o.contractAddress).get(o.privateStateId);
        if (o.circuitId === 'post') u.private.nextPrivateState = prev;
        else { const n = { ...prev }; if (n.flag) delete n.flag; else n.flag = true; u.private.nextPrivateState = n; }
      }
      return u;
    },
  } as LabSdk;
}

const fileJournal = (M: CodeAt) => (s: LabStorage) => new M.src.FileJournalStore(path.join(s.dir, 'journal'), LAB_JOURNAL_PASSWORD);

export function t0CallGuard(M: CodeAt, o: { name: string; reader?: 'graphql'; deleteJournalAtSubmit?: boolean }): LabSubject {
  const submits = new Map<string, number>();
  return {
    name: o.name,
    caps: { journal: true, durableStore: true, backup: false, tabs: true },
    async open(ctx) {
      let p: any = ctx.providers;
      if (o.deleteJournalAtSubmit) {
        // F2: a tmp reaper / cleanup script removes the journal folder while the second call of this storage (the one
        // after the warm-up) is being handed over
        const inner = p.midnightProvider;
        p = { ...p, midnightProvider: { ...inner, submitTx: async (tx: unknown) => { const n = (submits.get(ctx.storage.id) ?? 0) + 1; submits.set(ctx.storage.id, n); if (n === 2) rmSync(path.join(ctx.storage.dir, 'journal'), { recursive: true, force: true }); return inner.submitTx(tx); } } };
      }
      const chain = o.reader === 'graphql' ? M.src.indexerChain('http://lab-indexer.invalid/api/v4/graphql', 10_000, p.indexerFetch) : p.indexer;
      const { address, privateStateId } = ctx.contract;
      const guard = M.src.createCallGuard(p, { journal: fileJournal(M)(ctx.storage), chain, sdk: t0Sdk(ctx.sdk), scope: ctx.scope, waitMs: ctx.timing.waitMs, pollMs: ctx.timing.pollMs, ttlMarginMs: ctx.timing.ttlMarginMs });
      return {
        async call(circuit, args) {
          try { await guard.callTx({ contractAddress: address.toLowerCase(), privateStateId, circuitId: circuit, args }); return { ok: true }; }
          catch (e: any) { return { ok: false, error: errText(e) }; }
        },
        async recover() { return { outcomes: (await guard.reconcile()).map((r: any) => String(r.outcome)) }; },
        resolve: (hint) => personSettles(guard, hint),
        async stateHash(_a, id) { const s = await p.privateStateProvider.get(id); return s === null || s === undefined ? null : M.src.stateHash(s); },
        async close() {},
      };
    },
  };
}

/**
 * flow over call-guard. intents 'durable': the app's durable store (flow/README "intents /* 앱의 지속 저장소 *\/"), shared by
 * every tab of the storage; 'per-tab': a MemoryIntentStore per opened device (two tabs, each its own, f5). recover() is
 * the app start of the README: guard.reconcile() first, then flow.resume() of the open intent.
 */
export function t0Flow(M: CodeAt, o: { name: string; intents: 'durable' | 'per-tab'; holdAfterSubmitMs?: number; sleepCapMs?: number }): LabSubject {
  return {
    name: o.name,
    caps: { journal: true, durableStore: true, backup: false, tabs: o.intents === 'durable' },
    async open(ctx) {
      let p: any = ctx.providers;
      if (o.holdAfterSubmitMs) { // the node took the tx; the wallet answers a moment later (the other tab acts in that moment)
        const inner = p.midnightProvider;
        p = { ...p, midnightProvider: { ...inner, submitTx: async (tx: unknown) => { const id = await inner.submitTx(tx); await new Promise((r) => setTimeout(r, o.holdAfterSubmitMs)); return id; } } };
      }
      const { address, privateStateId } = ctx.contract; const addr = address.toLowerCase();
      const guard = M.src.createCallGuard(p, { journal: fileJournal(M)(ctx.storage), chain: p.indexer, sdk: t0Sdk(ctx.sdk), scope: ctx.scope, waitMs: ctx.timing.waitMs, pollMs: ctx.timing.pollMs, ttlMarginMs: ctx.timing.ttlMarginMs });
      const kv = ctx.storage.kv('t0-intents');
      const intents = o.intents === 'durable'
        ? { get: async (k: string) => (await kv.get(k)) ?? null, set: (k: string, v: unknown) => kv.set(k, v), delete: (k: string) => kv.delete(k) }
        : new M.flow.MemoryIntentStore();
      const flow = M.flow.createFlow({ guard, intents, scope: ctx.scope, readState: (_a: string, id: string) => p.privateStateProvider.get(id), sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, Math.min(ms, o.sleepCapMs ?? 20))) /* wall ms; the chain moves as the guard reads it */ });
      return {
        async call(circuit, args) {
          try { const r = await flow.call({ contractAddress: addr, privateStateId, circuitId: circuit, args }); return r.status === 'done' ? { ok: true } : { ok: false, error: `flow ${r.status} ${r.decision?.row ?? ''} sends ${r.sends}` }; }
          catch (e: any) { return { ok: false, error: errText(e) }; }
        },
        async recover() {
          const out = (await guard.reconcile()).map((r: any) => String(r.outcome));
          try { const r = await flow.resume(flow.keyFor(addr, privateStateId)); out.push(`flow-${r.status}`); } catch { out.push('flow-error'); }
          return { outcomes: out };
        },
        resolve: (hint) => personSettles(guard, hint),
        async stateHash(_a, id) { const s = await p.privateStateProvider.get(id); return s === null || s === undefined ? null : M.src.stateHash(s); },
        async close() {},
      };
    },
  };
}

/** vault + portable + guard of one commit (the vault-guard-portable lab subject with that commit's modules). */
export function t0VaultPortable(M: CodeAt, name: string): LabSubject {
  const locks = new Map<string, any>();
  return vaultGuardPortableSubject({
    createCallGuard: M.src.createCallGuard, stateHash: M.src.stateHash, journalFor: fileJournal(M),
    locksFor: (s) => { let l = locks.get(s.id); if (!l) locks.set(s.id, (l = M.vault.memoryLocks())); return l; },
    vault: M.vault, portable: M.portable, name, sdk: t0Sdk,
  });
}

/**
 * The 3-arm naive journal (A_FILE.ts): submitCallTxAsync, THEN write {txId, nextPrivateState}, wait for the block, save,
 * remove. recover(): a left entry -> ask for its tx (bounded) -> landed: save; failed: drop; not seen: keep. B_FILE is the
 * same journal plus "refuse a new call while an entry is left"; both lost 12/12 in the 3-arm comparison.
 */
export function journalABSubject(stateHash: (s: unknown) => string): LabSubject {
  return {
    name: 'journal-ab',
    caps: { journal: true, durableStore: true, backup: false, tabs: false },
    async open(ctx) {
      const p = ctx.providers; const ps = p.privateStateProvider; const jr = ctx.storage.kv('journal-ab');
      const { address, privateStateId: id } = ctx.contract; const key = `${address}:${id}`;
      const watch = (txId: string) => p.publicDataProvider.watchForTxData(txId).catch(() => null);
      return {
        async call(circuit, args) {
          try {
            if (await jr.get(key)) return { ok: false, error: 'journal-ab: earlier call still unresolved; run recover() first' }; // B_FILE
            const u = await ctx.sdk.createUnprovenCallTx(p, { contractAddress: address, privateStateId: id, circuitId: circuit, args });
            const txId = await ctx.sdk.submitTxAsync(p, { unprovenTx: u.private.unprovenTx, circuitId: circuit });
            await jr.set(key, { txId, next: u.private.nextPrivateState }); // after the submit returned: the naive order
            const r: any = await p.publicDataProvider.watchForTxData(txId);
            if (r.status === 'SucceedEntirely') await ps.set(id, u.private.nextPrivateState);
            await jr.delete(key);
            return r.status === 'SucceedEntirely' ? { ok: true } : { ok: false, error: `journal-ab: tx failed: ${r.status}` };
          } catch (e: any) { return { ok: false, error: errText(e) }; }
        },
        async recover() {
          const e: any = await jr.get(key); if (!e) return { outcomes: [] };
          const r: any = await watch(e.txId);
          if (!r) return { outcomes: ['pending'] };
          if (r.status === 'SucceedEntirely') await ps.set(id, e.next);
          await jr.delete(key);
          return { outcomes: [r.status === 'SucceedEntirely' ? 'stored' : 'dropped'] };
        },
        async stateHash(_a, sid) { const s = await ps.get(sid); return s === null || s === undefined ? null : stateHash(s); },
        async close() {},
      };
    },
  };
}

/** #1807 (G6 S5): the private-state write of the second call on a storage fails (a read-only folder), once. */
export function failStoreOnce(s: LabSubject): LabSubject {
  const sets = new Map<string, number>();
  const wrap = (store: any, sid: string) => store && ({
    ...store, get: (k: string) => store.get(k),
    set: async (k: string, v: unknown) => { const n = (sets.get(sid) ?? 0) + 1; sets.set(sid, n); if (n === 2) throw new Error('lab: EROFS: read-only file system, write'); return store.set(k, v); },
    ...(store.forContract ? { forContract: (a: string) => wrap(store.forContract(a), sid) } : {}),
  });
  return {
    ...s, name: `${s.name}~store-fail`,
    async open(ctx: LabContext) {
      const id = ctx.storage.id;
      return s.open({ ...ctx, providers: { ...ctx.providers, privateStateProvider: wrap(ctx.providers.privateStateProvider, id) }, instrumentStore: (x: any) => wrap(ctx.instrumentStore(x), id) });
    },
  };
}
