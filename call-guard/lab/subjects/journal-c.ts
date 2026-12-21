// lab subject "journal-c": the hand-written journal of a careful developer who knows where a call can be cut, but uses
// no call-guard code (C13 / LAB-CONTRACT 1.3: the STRONG control, not the 33-line C of test/logs/3arm-RESULT.md).
// Over the 3-arm C it adds the expiry rule, the already-stored check and the compare-before-write:
//   - before the bytes leave (inside midnightProvider.submitTx): every tx id, the TTL, the next state, the previous
//     state (and their fingerprints) go to a durable journal beside the store (ctx.storage.kv('journal-c'));
//   - recovery (on start, and before every call while an entry is open): store already = next -> clean up only;
//     else ask the chain (one indexer read: chain time first, then the tx ids): landed -> write next, but only over the
//     previous state (anything else: 'conflict', keep the entry, never overwrite); recorded as failed -> drop; not seen
//     and chain time past TTL + margin -> drop (it can never land); not seen yet -> 'pending'; indexer down -> 'offline'.
// What a careful dev does not do here (the lines it would take are the comparison): cross-tab locking, a network /
// ledger-era check, backup or import. caps { journal, durableStore }. ~30 lines of logic, Node and browser alike.
import type { LabSubject } from '../engine/contract.ts';

/** C's own state fingerprint (bigint and bytes kept apart from strings). Not call-guard's stateHash. */
const fp = (s: unknown) => (s === null || s === undefined ? 'none' : JSON.stringify(s, (_k, x) => (typeof x === 'bigint' ? `n:${x}` : x instanceof Uint8Array ? `u:${Array.from(x).join('.')}` : typeof x === 'string' ? `s:${x}` : x)));

export function journalCSubject(stateHash: (s: unknown) => string): LabSubject {
  return {
    name: 'journal-c',
    caps: { journal: true, durableStore: true, backup: false, tabs: false },
    async open(ctx) {
      const p = ctx.providers; const ps = p.privateStateProvider; const jr = ctx.storage.kv('journal-c');
      const { address, privateStateId: id } = ctx.contract; const key = `${address}:${id}`;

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
        async stateHash(_addr, sid) { const s = await ps.get(sid); return s === null || s === undefined ? null : stateHash(s); },
        async close() {},
      };
    },
  };
}
