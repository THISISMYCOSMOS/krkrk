// lab subject "journal-c+lock" (LAB3, FABLE-JUDGE-GRID 2.21 / 2.1): journal-c (./journal-c.ts, unchanged) + the lock
// rule a careful developer adds once told "two tabs or processes can call at once": call() and recover() each run
// alone per private state (lines marked // +lock). Browser: navigator.locks (Web Locks; a closed tab's lock goes with
// it). Node: a lock file created exclusively, waited for up to 5 s, removed after (./journal-c-lock-node.ts; no
// owner-alive check, so a SIGKILLed holder leaves it behind: the 15–25 lines of src/lock/owner.ts it lacks). This is
// the "C + rule" reference row (M3, stop line 2): judge call-guard against it, not only against journal-c.
// No node: imports (the Chromium page bundles this file).
import type { LabSubject } from '../engine/contract.ts';

/** C's own state fingerprint (bigint and bytes kept apart from strings). Not call-guard's stateHash. */
const fp = (s: unknown) => (s === null || s === undefined ? 'none' : JSON.stringify(s, (_k, x) => (typeof x === 'bigint' ? `n:${x}` : x instanceof Uint8Array ? `u:${Array.from(x).join('.')}` : typeof x === 'string' ? `s:${x}` : x)));

/** The lock rule: run fn alone for this name (Node: a lock file, ./journal-c-lock-node.ts; browser: navigator.locks). Throws LockBusy if it can't. */
export type CLock = <T>(name: string, fn: () => Promise<T>) => Promise<T>;
export class LockBusy extends Error { constructor() { super('journal-c+lock: busy (another call holds the lock)'); this.name = 'LockBusy'; } }
/** Browser: Web Locks of the tab's profile (released when the tab dies). */
export const webLock: CLock = (name, fn) => navigator.locks.request(`journal-c:${name}`, fn) as any;                // +lock

export function journalCLockSubject(stateHash: (s: unknown) => string, lockFor: (s: { dir: string }) => CLock): LabSubject {
  return {
    name: 'journal-c+lock',
    caps: { journal: true, durableStore: true, backup: false, tabs: true }, // +lock
    async open(ctx) {
      const p = ctx.providers; const ps = p.privateStateProvider; const jr = ctx.storage.kv('journal-c');
      const { address, privateStateId: id } = ctx.contract; const key = `${address}:${id}`;
      const lock = lockFor(ctx.storage);                                                                                    // +lock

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
          try { return await lock(key, async () => {                                                                     // +lock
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
          }); } // +lock
          catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` }; } // entry kept
        },
        async recover() {
          try { return await lock(key, async () => ({ outcomes: (await jr.get(key)) ? [await settle()] : [] })); }       // +lock
          catch (e) { if (e instanceof LockBusy) return { outcomes: ['busy'] }; throw e; }                                // +lock
        },
        async stateHash(_addr, sid) { const s = await ps.get(sid); return s === null || s === undefined ? null : stateHash(s); },
        async close() {},
      };
    },
  };
}
