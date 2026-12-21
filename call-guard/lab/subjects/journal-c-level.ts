// lab subject "journal-c@level" (LAB3, FABLE-JUDGE-GRID 2.19): journal-c (./journal-c.ts, unchanged) with its private
// state in the OFFICIAL midnight-js 6.0.0 Level store, per wallet account (accountId = ctx.scope), as official-best keeps
// it (../level-kv.ts: the lab storage backend, AES-GCM, superjson, the provider's own queue). Only the store changes
// (lines marked // @level); the journal stays one per device (ctx.storage.kv('journal-c'), key address:id, no account),
// the reader stays the lab's E3 indexer. Scene 19 (account switch) is what this row is for; every other scene shows
// whether C on the official store differs from C on the lab stand-in.
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import type { LabSubject } from '../engine/contract.ts';
import { kvLevelFactory, levelName, LAB_STORE_PASSWORD } from './level-kv.ts';

/** C's own state fingerprint (bigint and bytes kept apart from strings). Not call-guard's stateHash. */
const fp = (s: unknown) => (s === null || s === undefined ? 'none' : JSON.stringify(s, (_k, x) => (typeof x === 'bigint' ? `n:${x}` : x instanceof Uint8Array ? `u:${Array.from(x).join('.')}` : typeof x === 'string' ? `s:${x}` : x)));

export function journalCLevelSubject(stateHash: (s: unknown) => string): LabSubject {
  return {
    name: 'journal-c@level',
    caps: { journal: true, durableStore: true, backup: false, tabs: false },
    async open(ctx) {
      const { address, privateStateId: id } = ctx.contract; const key = `${address}:${id}`;
      const view = levelPrivateStateProvider<string, unknown>({ midnightDbName: levelName(ctx.storage, 'journal-c-level'), accountId: ctx.scope, // @level
        privateStoragePasswordProvider: () => LAB_STORE_PASSWORD, levelFactory: kvLevelFactory(ctx.storage) }).forContract(address);              // @level
      const ps = ctx.instrumentStore(view); const p = { ...ctx.providers, privateStateProvider: ps }; const jr = ctx.storage.kv('journal-c');   // @level

      async function settle(): Promise<string> {
        const e: any = await jr.get(key); if (!e) return 'none';
        const cur = fp(await ps.get(id));
        if (cur === e.nextFp) { await jr.delete(key); return 'stored'; }            // stored before the cut: cleanup only
        let a; try { a = await p.indexer.observe(e.txIds); } catch { return 'offline'; } // keep the entry
        if (a.found?.status === 'SucceedEntirely') {
          if (cur !== e.prevFp) return 'conflict';                                   // the store moved: never overwrite
          await ps.set(id, e.next); await jr.delete(key); return 'stored';
        }
        if (a.found) { await jr.delete(key); return 'dropped'; }                     // recorded as failed: state stays
        if (typeof e.ttl === 'number' && a.time.getTime() > e.ttl + ctx.timing.ttlMarginMs) { await jr.delete(key); return 'dropped'; }
        return 'pending';
      }

      return {
        async call(circuit, args) {
          try {
            if (await jr.get(key)) { const o = await settle(); if (o !== 'stored' && o !== 'dropped') return { ok: false, error: `journal-c: an earlier call is ${o}` }; }
            const prev = await ps.get(id);
            const u = await ctx.sdk.createUnprovenCallTx(p, { contractAddress: address, privateStateId: id, circuitId: circuit, args });
            const next = u.private.nextPrivateState;
            const mp = { submitTx: async (fin: any) => { // journal BEFORE the bytes leave
              const t = ctx.sdk.inspect(fin);
              await jr.set(key, { txIds: t.txIds, ttl: t.ttl, next, prev, nextFp: fp(next), prevFp: fp(prev) });
              return p.midnightProvider.submitTx(fin);
            } };
            const txId = await ctx.sdk.submitTxAsync({ ...p, midnightProvider: mp }, { unprovenTx: u.private.unprovenTx, circuitId: circuit });
            const r = await p.publicDataProvider.watchForTxData(txId);
            if (r.status !== 'SucceedEntirely') { await jr.delete(key); return { ok: false, error: `journal-c: failed on chain (${r.status})` }; }
            await ps.set(id, next); await jr.delete(key);
            return { ok: true };
          } catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` }; } // entry kept
        },
        async recover() { return { outcomes: (await jr.get(key)) ? [await settle()] : [] }; },
        async stateHash(_addr, sid) { const s = await view.get(sid); return s === null || s === undefined ? null : stateHash(s); },
        async labSetState(s) { await view.set(id, s); }, // lab only (E12, scene 25): another program writes the Level store
        async close() {},
      };
    },
  };
}
