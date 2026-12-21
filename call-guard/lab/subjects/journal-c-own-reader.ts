// lab subject "journal-c@own-reader" (LAB3, FABLE-JUDGE-GRID 2.24 / 1.2): journal-c (./journal-c.ts, unchanged) reading
// the chain with its OWN indexer query instead of the lab's E3 ChainReader (call-guard's read contract: time first, then
// the lookups strictly after, explicit "none" only). The one natural query a developer writes: the head block's time and
// the tx lookups in ONE GraphQL request (E10 ctx.providers.indexerFetch, the same lab fake indexer; lines marked
// // @own-reader). Same best-result pick as the ChainReader, so the only difference is the read order: in one request
// the lookups can be resolved at an older height than the block field (src/chain/indexer.ts's own note on why it
// makes two requests). No node: imports.
import type { LabSubject } from '../engine/contract.ts';

/** C's own state fingerprint (bigint and bytes kept apart from strings). Not call-guard's stateHash. */
const fp = (s: unknown) => (s === null || s === undefined ? 'none' : JSON.stringify(s, (_k, x) => (typeof x === 'bigint' ? `n:${x}` : x instanceof Uint8Array ? `u:${Array.from(x).join('.')}` : typeof x === 'string' ? `s:${x}` : x)));

const ST: Record<string, string> = { SUCCESS: 'SucceedEntirely', PARTIAL_SUCCESS: 'FailFallible', FAILURE: 'FailEntirely' };       // @own-reader

export function journalCOwnReaderSubject(stateHash: (s: unknown) => string): LabSubject {
  return {
    name: 'journal-c@own-reader',
    caps: { journal: true, durableStore: true, backup: false, tabs: false },
    async open(ctx) {
      const p = ctx.providers; const ps = p.privateStateProvider; const jr = ctx.storage.kv('journal-c');
      const { address, privateStateId: id } = ctx.contract; const key = `${address}:${id}`;
      async function observe(ids: string[]) { // C's own chain reader: ONE request, the head block's time and the lookups   // @own-reader
        const q = `query (${ids.map((_, i) => `$i${i}: HexEncoded!`).join(', ')}) { block { timestamp } ${ids.map((_, i) => `t${i}: transactions(offset: { identifier: $i${i} }) { transactionResult { status } }`).join(' ')} }`; // @own-reader
        const r = await p.indexerFetch('http://lab-indexer.invalid/api/v4/graphql', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: q, variables: Object.fromEntries(ids.map((x, i) => [`i${i}`, x])) }) }); // @own-reader
        const j = await r.json(); if (!r.ok || j?.errors?.length || !j?.data?.block) throw new Error('indexer: no answer');  // @own-reader
        const all = ids.flatMap((_, i) => (j.data[`t${i}`] ?? []).map((x: any) => ST[x?.transactionResult?.status]));   // @own-reader
        const best = ['SucceedEntirely', 'FailFallible', 'FailEntirely'].find((s) => all.includes(s));                   // @own-reader
        return { time: new Date(j.data.block.timestamp), found: best ? { status: best } : null };                       // @own-reader
      }                                                                                                                 // @own-reader

      async function settle(): Promise<string> {
        const e: any = await jr.get(key); if (!e) return 'none';
        const cur = fp(await ps.get(id));
        if (cur === e.nextFp) { await jr.delete(key); return 'stored'; }            // stored before the cut: cleanup only
        let a; try { a = await observe(e.txIds); } catch { return 'offline'; } // keep the entry                          // @own-reader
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
        async stateHash(_addr, sid) { const s = await ps.get(sid); return s === null || s === undefined ? null : stateHash(s); },
        async close() {},
      };
    },
  };
}
