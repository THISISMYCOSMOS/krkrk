// I130: several calls in one transaction. (a) createUnprovenBatchTx against an SDK that behaves as midnight-js 6.0.0 does: a random
// segment per call, two calls that drew one, a scope that proves and submits by itself; (b) guard.batch: one entry, one request.
// The same with the real SDK, ledger and node: test/devnet/batch.ts.
import assert from 'node:assert/strict';
import './virtual-clock.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { batchArgs, batchName, BatchError, checkBatch, createUnprovenBatchTx } from '../src/batch.ts';
import { createGuardCore, PendingCallError } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { keyOf } from '../src/core/hash.ts';

let n = 0; const ok = (m: string) => { n++; console.log(`ok ${m}`); };
type Intent = { actions: { entryPoint: string; fallibleTranscript?: unknown }[]; by: number };
type Tx = { intents: Map<number, Intent>; fallibleOffer?: Map<number, unknown> };
const seal = (tx: Tx) => ({ deserialize: () => ({ ...tx, intents: new Map(tx.intents) }) });

/** segments: what each call draws. State: a number; a circuit adds its argument, or doubles. */
function sdkWith(segments: number[], o: { fallible?: string; asserts?: string; noProof?: boolean } = {}) {
  const seen = { built: 0, proved: 0, stored: 0, scopes: 0, options: [] as any[] };
  const sdk = {
    Transaction: {}, LedgerTransaction: { seal: (_e: string, _s: string, tx: Tx) => seal(tx) },
    async submitCallTx(p: any, x: any, scope: any) {
      seen.built++; seen.options.push(x); if (x.circuitId === o.asserts) throw new Error('failed assert: no');
      scope.state ??= await p.privateStateProvider.get(x.privateStateId);
      const next = { total: x.circuitId === 'double' ? scope.state.total * 2 : scope.state.total + x.args[0] };
      const tx: Tx = { intents: new Map([[segments.shift()!, { actions: [{ entryPoint: x.circuitId, ...(x.circuitId === o.fallible ? { fallibleTranscript: {} } : {}) }], by: seen.built }]]) };
      scope.state = next; scope.last = { public: { of: x.circuitId }, private: { result: next.total, nextPrivateState: next, unprovenTx: seal(tx) } };
      scope.merged ??= { intents: new Map() }; for (const [k, v] of tx.intents) scope.merged.intents.set(scope.merged.intents.has(k) ? k + 1000 : k, v); // (as rekey() of midnight-js)
      return { public: scope.last.public, private: { result: next.total, nextPrivateState: next } };
    },
    async withContractScopedTransaction(p: any, fn: any, options: any) {
      seen.scopes++; seen.options.push(options); const scope: any = { getLastUnsubmittedCallTxDataToTransact: () => scope.last && [scope.last, 'p'] }; await fn(scope);
      if (o.noProof) return; seen.proved++; await p.proofProvider.proveTx(seal(scope.merged)); seen.stored++; await p.privateStateProvider.set('p', scope.state);
    },
  };
  return { sdk, seen };
}
const providers = { proofProvider: { proveTx: async () => { throw new Error('the real prover was asked'); } }, privateStateProvider: { get: async () => ({ total: 1 }), set: async () => { throw new Error('stored'); } } };
const CALLS = [{ circuitId: 'add', args: [3] }, { circuitId: 'double' }, { circuitId: 'add', args: [3] }];
const build = (s: ReturnType<typeof sdkWith>, calls: any[] = CALLS) => createUnprovenBatchTx(s.sdk, providers, { calls, circuitId: 'x', args: ['x'], privateStateId: 'p', additionalCoinEncPublicKeyMappings: 'keys' });
const order = (r: any) => [...(r.private.unprovenTx.deserialize() as Tx).intents].sort(([a], [b]) => a - b).map(([, x]) => x.by);

{ // whatever segments were drawn, the calls run in the order given
  for (const drawn of [[1, 2, 3], [3, 2, 1], [2, 3, 1], [9, 700, 40], [1, 3, 2], [3, 1, 2], [2, 1, 3]]) {
    const s = sdkWith([...drawn]), r = await build(s); assert.deepEqual(order(r), [1, 2, 3], String(drawn));
    assert.deepEqual([...r.private.unprovenTx.deserialize().intents.keys()].sort((a: number, b: number) => a - b), drawn.slice().sort((a, b) => a - b), 'the segments that were drawn, no others');
    assert.deepEqual([r.private.result, r.private.nextPrivateState, r.public, s.seen.stored], [[4, 8, 11], { total: 11 }, { of: 'add' }, 0]);
    assert.deepEqual(s.seen.options, [{ additionalCoinEncPublicKeyMappings: 'keys' }, { privateStateId: 'p', circuitId: 'add', args: [3] }, { privateStateId: 'p', circuitId: 'double' }, { privateStateId: 'p', circuitId: 'add', args: [3] }]);
  }
  ok('in the order given whatever segments were drawn; every result, the last state; nothing proved or stored');
}
{ // two calls drew one segment: midnight-js moved one, built again; never in an order that is not known
  const s = sdkWith([5, 5, 7, 8, 7, 6]), r = await build(s); assert.deepEqual([order(r), s.seen.scopes], [[4, 5, 6], 2]);
  const t = sdkWith(Array(30).fill(5)); await assert.rejects(build(t), (e: any) => e instanceof BatchError && /could not be put in order/.test(e.message)); assert.equal(t.seen.scopes, 5);
  ok('two calls in one segment: built again, and given up after 5');
}
{ // not all or nothing, or not built: refused
  await assert.rejects(build(sdkWith([1, 2, 3], { fallible: 'double' })), (e: any) => e instanceof BatchError && /fail by itself/.test(e.message));
  await assert.rejects(build(sdkWith([1, 2, 3], { asserts: 'double' })), /failed assert/); await assert.rejects(build(sdkWith([1, 2, 3], { noProof: true })), BatchError);
  await assert.rejects(createUnprovenBatchTx({ ...sdkWith([1, 2, 3]).sdk, LedgerTransaction: null }, providers, { calls: CALLS }), BatchError);
  for (const bad of [undefined, [], [CALLS[0]], [CALLS[0], null], [CALLS[0], {}], [CALLS[0], { circuitId: 'a+b' }], [CALLS[0], { circuitId: 'a', args: 1 }]]) assert.throws(() => checkBatch(bad), /batch/);
  assert.deepEqual([batchName(CALLS), batchArgs(CALLS)], ['add+double+add', [['add', 3], ['double'], ['add', 3]]]);
  ok('a call with a fallible part, a failed assert, no proof asked for, a wrong list: refused');
}
{ // the guard: one entry, one hand-over; cut off after it and pressed again: the same request, held; another order is another request
  const j = new MemoryJournalStore(), chain = new Set<string>(); let state: any = { total: 1 }, sent = 0, ids = 0, answer = true, shown = true;
  const guard = () => createGuardCore({ privateStateProvider: { get: async () => state, set: async (_: string, x: any) => { state = x; } }, walletProvider: {}, midnightProvider: { submitTx: async (f: any) => { sent++; chain.add(f.id); return answer ? f.id : new Promise(() => {}); } } } as any, {
    journal: j, liveness: nodeLiveness(), waitMs: 40, pollMs: 5, holdUntold: true,
    chain: { genesis: async () => 'g', observe: async (x: string[]) => { const id = shown && x.find((i) => chain.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null } as any; } },
    sdk: { inspect: (f: any) => ({ txIds: [f.id], ttl: Date.now() + 600_000, zswap: [], dust: [] }), submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx),
      createUnprovenCallTx: async (_: any, x: any) => { let t = state.total; const result = x.calls.map((c: any) => (t = c.circuitId === 'double' ? t * 2 : t + c.args[0])); return { private: { result, nextPrivateState: { total: t }, unprovenTx: { id: `ab${(ids++).toString(16).padStart(2, '0')}` } } }; } } as any,
  } as any);
  const press = (g: any, calls: any = CALLS) => g.batch({ contractAddress: 'c', privateStateId: 'p', calls }).then((v: any) => v, (e: any) => e), K = keyOf('c', 'p');
  const g = guard(), r = await press(g); assert.deepEqual([r.result, state, sent, await j.get(K)], [[4, 8, 11], { total: 11 }, 1, null]);
  answer = false; shown = false; await press(g); assert.equal((await j.get(K))!.circuitId, 'add+double+add'); shown = true; answer = true; // the page dies here
  const again = guard(), e = await press(again); assert.ok(e instanceof PendingCallError && e.settled?.sameRequest === true && e.settled.outcome === 'stored'); assert.deepEqual([state, sent], [{ total: 31 }, 2]);
  assert.ok((await press(again, [CALLS[1], CALLS[0]])).txId); assert.deepEqual([state, sent], [{ total: 65 }, 3]);
  await assert.rejects(again.batch({ contractAddress: 'c', privateStateId: 'p', calls: [CALLS[0]] }), /at least two/);
  ok('guard.batch: one entry and one hand-over; cut off, stored, the same batch held once, another order goes');
}
console.log(`\nbatch: ${n}/${n} pass (I130)`);
