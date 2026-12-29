// I120: the wallet is told to release what it booked (GuardOptions.releaseUnsent) for a transaction that will never be sent, and
// only for such a one. Was: cancel(), or a refusal by this guard after the wallet had balanced, left the coins booked until the
// wallet let go by itself (up to hours), and nobody told it.
import assert from 'node:assert/strict';
import './virtual-clock.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, CallCancelledError, InvariantError, wasNotSent, type GuardEvent } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';
import { checkRelease } from '../src/core/invariants.ts';
import { onlyBalances } from '../src/providers.ts';

let n = 0; const ok = (m: string) => { n++; console.log(`ok ${m}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => unknown, what: string) => { for (let i = 0; !(await f()); i++) { assert.ok(i < 1000, what); await sleep(1); } };
const K = keyOf('c', 'p');

/** A wallet that books what it balances and frees it when told, or when the node refuses it (as the wallet SDK does by itself). */
function world() {
  let let_: (() => void) | undefined; let ids = 0;
  const w = {
    j: new MemoryJournalStore(), state: { total: 0 } as any, sent: [] as any[], booked: new Set<any>(), told: [] as any[], events: [] as GuardEvent[],
    hangBalance: false, ttl: () => Date.now() + 600_000, submit: async (f: any): Promise<string> => f.id, afterBalance: async () => {},
    answer: () => { w.hangBalance = false; let_?.(); }, waiting: () => let_ !== undefined,
    guard(extra: Record<string, unknown> = {}) {
      return createGuardCore({
        privateStateProvider: { get: async () => w.state, set: async (_k: string, x: any) => { w.state = x; } },
        walletProvider: { balanceTx: onlyBalances(async (tx: any) => { if (w.hangBalance) await new Promise<void>((r) => { let_ = r; }); const t = { ...tx }; w.booked.add(t); await w.afterBalance(); return t; }) },
        midnightProvider: { submitTx: async (f: any) => { w.sent.push(f); return w.submit(f); } },
      } as any, {
        journal: w.j, liveness: nodeLiveness(), waitMs: 60, pollMs: 5, refusedSettleMs: 0, onEvent: (e: GuardEvent) => { w.events.push(e); },
        releaseUnsent: async (tx: any) => { w.told.push(tx); assert.ok(w.booked.delete(tx), 'exactly what balanceTx returned, once'); },
        chain: { genesis: async () => 'g', observe: async () => ({ time: new Date(), network: 'g', found: null }) },
        sdk: {
          createUnprovenCallTx: async () => ({ private: { nextPrivateState: { total: w.state.total + 1 }, unprovenTx: { id: `ab${(ids++).toString(16).padStart(2, '0')}` } } }),
          submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(await p.walletProvider.balanceTx(x.unprovenTx)),
          inspect: (f: any) => ({ txIds: [f.id], ttl: w.ttl(), zswap: [], dust: [] }),
        } as any,
        ...extra,
      } as any);
    },
    press: (g: any) => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay', args: [1] }).then(() => undefined, (e: any) => e),
  };
  return w;
}

{ // cancelled while the wallet asks: it answers later
  const w = world(); w.hangBalance = true; const g = w.guard(); const p = w.press(g); await until(w.waiting, 'the wallet is asked');
  const e = (await w.j.get(K))!; assert.ok((await g.cancel(K, { id: e.id })).cancelled); assert.ok(await p instanceof CallCancelledError); assert.equal(w.told.length, 0, 'nothing is booked yet');
  w.answer(); await until(() => w.told.length, 'released'); await sleep(10); assert.deepEqual([w.told.length, w.booked.size, w.sent.length], [1, 0, 0]);
  ok('cancelled while the wallet was asked: released when it answers after all, never sent');
}
{ // refused by this guard after the wallet had balanced it (no usable TTL), and the wallet's own error changes nothing
  const w = world(); w.ttl = () => 5; const e = await w.press(w.guard()); assert.ok(wasNotSent(e)); assert.deepEqual([w.told.length, w.booked.size, w.sent.length, await w.j.get(K)], [1, 0, 0, null]);
  for (const f of [() => { throw new Error('wallet closed'); }, async () => { throw new Error('wallet closed'); }]) {
    const x = await w.press(w.guard({ releaseUnsent: f })); assert.ok(wasNotSent(x) && /TTL/.test(x.message));
    assert.match((w.events.at(-1) as any).detail, /wallet closed/); assert.equal((w.events.at(-1) as any).code, 'release-unsent-failed');
  }
  const t = performance.now(); assert.ok(wasNotSent(await w.press(w.guard({ releaseUnsent: () => new Promise(() => {}) })))); assert.ok(performance.now() - t < 4_000, 'a wallet that never answers holds nothing up for good');
  ok('stopped after balancing: released; a wallet that throws or never answers changes nothing for the call');
}
{ // handed over: never, whatever comes back
  for (const [what, submit] of [['accepted', async (f: any) => f.id], ['connection lost', async () => { throw new Error('ECONNRESET'); }], ['wallet refused', async () => { throw Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); }],
    ['node refused', async () => { throw new Error('1010: Invalid Transaction: Custom error: 104'); }], ['no answer', () => new Promise<string>(() => {})]] as [string, (f: any) => Promise<string>][]) {
    const w = world(); w.submit = submit; assert.ok(await w.press(w.guard()), what); await sleep(10); assert.deepEqual([w.told.length, w.sent.length], [0, 1], what);
  }
  ok('handed over (accepted, connection lost, refused by the wallet or the node, no answer): never released');
}
{ // its entry is still there, or cannot be read: something could still send it, so it stays booked
  for (const how of ['kept', 'unreadable']) {
    const w = world(); w.ttl = () => 5; const j = w.j as any, get = j.get.bind(j); let failing = false;
    j.remove = async () => { failing = true; throw new Error('EIO'); }; if (how === 'unreadable') j.get = async (k: string) => { if (failing) throw new Error('EIO'); return get(k); };
    assert.ok(await w.press(w.guard())); assert.deepEqual([w.told.length, w.sent.length], [0, 0], how);
  }
  // written as 'submitting' with its bytes, then the read back fails: reconcile() may send it
  const w = world(); const j = w.j as any, get = j.get.bind(j); let once = false; j.get = async (k: string) => { const x = await get(k); if (!once && x?.phase === 'submitting') { once = true; throw new Error('EIO'); } return x; };
  assert.ok(await w.press(w.guard())); assert.ok(once); assert.deepEqual([w.told.length, (await get(K))?.phase], [0, 'submitting']);
  ok('its journal entry is left or cannot be read: not released');
}
{ // before the wallet was asked there is nothing to release; without the option nothing changes; checked at the start
  const w = world(); w.ttl = () => 5; assert.ok(wasNotSent(await w.press(w.guard({ releaseUnsent: undefined })))); assert.equal(w.booked.size, 1);
  assert.throws(() => w.guard({ releaseUnsent: 'x' }), /releaseUnsent must be a function/);
  const no = (f: () => void) => assert.throws(f, (x: any) => x instanceof InvariantError && x.id === 'I120');
  checkRelease(false, null, 'a'); checkRelease(false, { id: 'b' }, 'a'); no(() => checkRelease(true, null, 'a')); no(() => checkRelease(false, { id: 'a' }, 'a'));
  ok('without the option as before; checkRelease');
}
console.log(`\nrelease: ${n}/${n} pass (I120)`);
