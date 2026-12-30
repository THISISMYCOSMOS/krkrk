// I672: a guard that does not hold a press for an untold landing (no holdUntold): the earlier one landed, this one goes too, with what was put in now.
//   node test/nohold.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, PendingCallError, RefusedCallLandedError, wasNotSent, wasRefused, REFUSED_SETTLE_MS } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { sideKey, type JournalEntry, type JournalStore } from '../src/core/types.ts';
import { checkResend, checkTransition } from '../src/core/invariants.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const K = keyOf('c', 'p'); const W = REFUSED_SETTLE_MS, FAST = 50; // (what the guard sleeps on its clock passes 50 times as fast)
const no = () => Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' });
/** One device and a ledger that applies one transaction id once. wallet: ok; locked (refused, nothing went); relayed (refused, but the bytes went: they land by land()); silent; node (the node said no). */
function world(o: { psid?: string } = {}) {
  const psid = o.psid === undefined ? 'p' : o.psid;
  const w = {
    builds: 0, state: { total: 0n } as any, sent: [] as string[], pool: new Set<string>(), chain: [] as string[], skew: 0, slept: 0, result: (n: number): unknown => ({ receipt: BigInt(n) }), onSubmit: null as null | (() => void | Promise<void>),
    wallet: 'ok' as 'ok' | 'locked' | 'relayed' | 'silent' | 'node', j: new MemoryJournalStore() as JournalStore,
    land(id: string) { w.pool.delete(id); if (!w.chain.includes(id)) w.chain.push(id); },
    guard({ reload = false, ...extra }: Record<string, unknown> = {}) {
      const g = createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        midnightProvider: { submitTx: async (f: any) => {
          w.sent.push(f.id); await w.onSubmit?.();
          if (w.wallet === 'locked') throw no(); if (w.wallet === 'node') throw new Error('1010: Invalid Transaction: Custom error: 170');
          if (w.wallet === 'relayed') { w.pool.add(f.id); throw no(); }
          if (w.wallet === 'silent') return new Promise(() => {});
          w.land(f.id); return f.id;
        } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 60, pollMs: 2, holdUntold: true,
        clock: { mono: () => performance.now() + w.skew - (reload ? 1e13 : 0), wall: () => Date.now() + w.skew, sleep: async (ms: number) => { w.skew += ms * FAST; w.slept += ms * FAST; await sleep(0); } },
        chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => w.chain.includes(i)); return { time: new Date(Date.now() + w.skew), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 7 } : null }; } } as any,
        sdk: {
          createUnprovenCallTx: async () => { const n = 1 + w.builds++, id = `ab${n.toString(16).padStart(4, '0')}`; return { public: { nextContractState: `after ${n}` }, private: { result: w.result(n), nextPrivateState: psid === '' ? undefined : { total: w.state.total + 1n }, unprovenTx: { id, ttl: Date.now() + w.skew + 600_000 } } }; },
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
          txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
        } as any, ...extra,
      } as any);
      const press = (args: unknown = ['yes'], circuitId = 'vote', given: Record<string, unknown> = {}) => g.callTx({ contractAddress: 'c', ...(psid === '' ? {} : { privateStateId: psid }), circuitId, args, ...given } as any).then((v: any) => ({ v, e: undefined as any }), (e: any) => ({ v: undefined as any, e }));
      return { ...g, press };
    },
    entries: async () => (await w.j.list()).entries,
    /** Applied by the ledger, held by the device. */
    books: () => [w.chain.length, Number(w.state.total)],
  };
  return w;
}
for (const hold of [false, true]) {
  const w = world({ psid: hold ? 'held' : 'free' }); let val: any = w.state, fail = true; Object.defineProperty(w, 'state', { get: () => val, set: (x) => { if (fail) { fail = false; throw new Error('the store is full'); } val = x; } });
  const g = w.guard({ holdUntold: hold }), one = await g.press(['500'], 'vote', { requestId: 'deposit:7' }); assert.equal(one.e?.name, 'CallNotStoredError');
  const { v, e } = await g.press(['50'], 'vote', { requestId: 'deposit:7' });
  if (hold) { assert.equal(e?.name, 'PendingCallError'); assert.equal(e.settled.firstInput, true); assert.deepEqual([w.sent.length, w.books()], [1, [1, 1]]); }
  else { assert.ok(v); assert.deepEqual([v.earlier.outcome, v.earlier.sameRequest, v.earlier.firstInput, v.firstInput], ['stored', true, undefined, undefined]); assert.deepEqual([w.sent.length, w.books()], [2, [2, 2]]); }
}
console.log('ok I672: two landed, each with its own input, and the answer does not say that the second one was not sent'); process.exit(0);
