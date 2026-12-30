// reconcile()/resolve() decisions with fake providers (no chain). node test/settle.unit.ts
import assert from 'node:assert/strict';
import { createCallGuard as createCallGuard0, MemoryJournalStore, keyOf, stateHash, InvariantError, CallNotStoredError, StaleDecisionError, wasNotSent } from '../src/index.ts';
import { BUSY, JournalUnreadableError } from '../src/core/types.ts';
import { hostname } from 'node:os';
const createCallGuard: typeof createCallGuard0 = (p, o) => createCallGuard0(p, { holdUntold: false, ...o }); // what this file tests is not I50 (told.unit.ts, invariants.prop.ts)

const store = new Map<string, unknown>();
const chain = new Map<string, { status: string; blockHeight: number }>();
const broken = new Set<string>();
let hang = false; let genesis = 'g-preview';
const providers = {
  privateStateProvider: { forContract: () => ({ get: async (k: string) => store.get(k) ?? null, set: async (k: string, v: unknown) => { store.set(k, v); } }) },
};
// Fake indexer: explicit empty answer unless broken (error) or hanging (no answer at all).
const fakeChain = (time: () => Date) => ({
  observe: async (ids: string[]) => {
    if (hang) throw new Error('indexer request timed out');
    for (const id of ids) { if (broken.has(id)) throw new Error('indexer error: boom'); const r = chain.get(id); if (r) return { time: time(), found: { txId: id, ...r }, network: genesis }; }
    return { time: time(), found: null, network: genesis };
  },
  genesis: async () => genesis,
});
const DEAD = { pid: 2 ** 22 + 7, host: hostname(), run: 'old' };
const LIVE = { pid: process.ppid, host: hostname(), run: 'x' };
const t = (s: string) => `2026-12-19T${s}:00.000Z`;
let chainNow = new Date(t('12:00'));
const j = new MemoryJournalStore();
const v1 = { v: 1n, bytes: new Uint8Array([1]) }; const v2 = { v: 2n, bytes: new Uint8Array([2]) };
async function add(ps: string, phase: any, extra: any = {}) {
  store.set(ps, extra.stored ?? v1);
  await j.put({ key: keyOf('c1', ps), id: ps, contractAddress: 'c1', privateStateId: ps, circuitId: 'deposit', phase, owner: extra.owner ?? DEAD,
    prevHash: stateHash(v1), nextHash: stateHash(v2), nextPrivateState: v2, txIds: extra.tx ? [extra.tx] : undefined, ttl: extra.ttl ?? t('13:00'),
    network: extra.network ?? 'g-preview', createdAt: t('11:59'), updatedAt: extra.updatedAt ?? new Date().toISOString() });
}
await add('built-dead', 'built');
await add('built-live', 'built', { owner: LIVE });
await add('built-stale', 'built', { owner: LIVE, updatedAt: t('09:00') });
await add('landed', 'submitted', { tx: 'tx-ok' });
await add('landed-saved', 'submitted', { tx: 'tx-ok2', stored: v2 });
await add('landed-changed', 'submitted', { tx: 'tx-ok3', stored: { v: 9n } });
await add('failed', 'submitted', { tx: 'tx-fail' });
await add('partial', 'submitted', { tx: 'tx-partial' });
await add('missing-ttl-passed', 'submitted', { tx: 'tx-none1', ttl: t('11:00') });
await add('missing-before-ttl', 'submitted', { tx: 'tx-none2', ttl: t('13:00') });
await add('submitting-missing', 'submitting', { tx: 'tx-none3', ttl: t('13:00') });
await add('indexer-error', 'submitted', { tx: 'tx-broken' });
await add('other-net', 'submitted', { tx: 'tx-none4', network: 'g-old-devnet' });
j.m.set('bad-key', 'not json at all');
chain.set('tx-ok', { status: 'SucceedEntirely', blockHeight: 10 });
chain.set('tx-ok2', { status: 'SucceedEntirely', blockHeight: 11 });
chain.set('tx-ok3', { status: 'SucceedEntirely', blockHeight: 12 });
chain.set('tx-fail', { status: 'FailEntirely', blockHeight: 13 });
chain.set('tx-partial', { status: 'FailFallible', blockHeight: 14 });
broken.add('tx-broken');

const g = createCallGuard(providers, { journal: j, chain: fakeChain(() => chainNow) as any, sdk: {} as any });
const r = Object.fromEntries((await g.reconcile()).map((x) => [x.entry?.id ?? x.key, x]));
const expect: Record<string, string> = {
  'built-dead': 'dropped', 'built-live': 'busy', 'built-stale': 'dropped',
  landed: 'stored', 'landed-saved': 'stored', 'landed-changed': 'conflict', failed: 'pending', partial: 'undecidable',
  'missing-ttl-passed': 'dropped', 'missing-before-ttl': 'pending', 'submitting-missing': 'pending', 'indexer-error': 'offline', 'bad-key': 'unreadable', 'other-net': 'foreign',
};
for (const [id, want] of Object.entries(expect)) { assert.equal(r[id]?.outcome, want, `${id}: ${r[id]?.detail}`); console.log(`ok ${id}: ${want} — ${r[id].detail}`); }
assert.deepEqual(store.get('landed'), v2); assert.deepEqual(store.get('landed-changed'), { v: 9n }); assert.deepEqual(store.get('failed'), v1); assert.deepEqual(store.get('partial'), v1);
assert.ok(r['missing-before-ttl'].retryAfterMs! > 0);
const left = (await j.list()).entries.map((e) => e.id).sort();
assert.deepEqual(left, ['built-live', 'failed', 'indexer-error', 'landed-changed', 'missing-before-ttl', 'other-net', 'partial', 'submitting-missing']);
console.log('ok store and journal after reconcile');

// The old prototype dropped a tx after 15 s unseen. The local clock is now far past the TTL (12/19 13:00 vs real time),
// but chain time is not: still pending. Only chain time past TTL + margin drops it.
chainNow = new Date(t('13:01'));
{ const rr = await g.reconcile(); for (const id of ['missing-before-ttl', 'failed']) assert.equal(rr.find((x) => x.entry?.id === id)?.outcome, 'pending'); }
console.log('ok within margin after TTL: still pending (empty answer, and FailEntirely by default)');
chainNow = new Date(t('13:03'));
{ const rr = await g.reconcile(); for (const id of ['missing-before-ttl', 'failed']) assert.equal(rr.find((x) => x.entry?.id === id)?.outcome, 'dropped'); }
assert.deepEqual(store.get('failed'), v1); console.log('ok chain time past TTL + margin: dropped (empty answer, and FailEntirely by default)');
// The network must come with the answer (I14): a reader that leaves it out gets no decision for an entry with a network.
{
  await add('no-net', 'submitted', { tx: 'tx-none7', ttl: t('11:00') }); chainNow = new Date(t('23:00'));
  const gn = createCallGuard(providers, { journal: j, chain: { observe: async () => ({ time: chainNow, found: null }), genesis: async () => genesis } as any, sdk: {} as any });
  const rn = (await gn.reconcile()).find((x) => x.entry?.id === 'no-net');
  assert.equal(rn?.outcome, 'offline'); assert.match(rn!.detail, /no network/); assert.ok(await j.get(keyOf('c1', 'no-net')));
  assert.equal((await g.reconcile()).find((x) => x.entry?.id === 'no-net')?.outcome, 'dropped');
  console.log('ok answer without network: offline, kept; with network: decided');
}
// A lookup that hangs/times out is NOT "not found": even long past TTL nothing is dropped (Fable 12/20, must-fix 1).
await add('hung', 'submitted', { tx: 'tx-none5', ttl: t('11:00') });
hang = true; chainNow = new Date(t('23:00'));
assert.equal((await g.reconcile()).find((x) => x.entry?.id === 'hung')?.outcome, 'offline'); hang = false;
assert.ok((await j.get(keyOf('c1', 'hung')))); console.log('ok hung lookup long past TTL: offline, kept (never dropped)');
assert.equal((await g.reconcile()).find((x) => x.entry?.id === 'hung')?.outcome, 'dropped'); console.log('ok explicit empty answer past TTL: dropped');
// Chain can't be asked: never decided.
const g2 = createCallGuard(providers, { journal: j, chain: { observe: async () => { throw new Error('ECONNREFUSED'); }, genesis: async () => { throw new Error('ECONNREFUSED'); } } as any, sdk: {} as any });
assert.equal((await g2.reconcile()).find((x) => x.entry?.id === 'landed-changed')?.outcome, 'offline'); console.log('ok indexer unreachable: offline, kept');

// The developer decides undecidable/conflict entries. resolve() asks the chain again and refuses anything not landed.
await add('fresh', 'submitted', { tx: 'tx-none6', ttl: '2027-01-01T00:00:00.000Z' });
const anyHash = { storedHash: stateHash(v1) };
await assert.rejects(g.resolve(keyOf('c1', 'fresh'), 'store', { id: 'fresh', ...anyHash }), /only for landed calls/); assert.deepEqual(store.get('fresh'), v1);
await assert.rejects(g.resolve(keyOf('c1', 'built-live'), 'store', { id: 'built-live', ...anyHash }), /never sent/);
await assert.rejects(g2.resolve(keyOf('c1', 'partial'), 'store', { id: 'partial', ...anyHash }), /cannot ask the chain/); console.log('ok resolve refused: not landed / never sent / chain unreachable');
// I32: conflict and undecidable results carry the hash of the stored state they were decided against
assert.equal(r['landed-changed'].storedHash, stateHash({ v: 9n })); assert.equal(r.partial.storedHash, stateHash(v1));
assert.equal(r.landed.storedHash, undefined); assert.equal(r['missing-before-ttl'].storedHash, undefined);
await g.resolve(keyOf('c1', 'partial'), 'drop', { id: 'partial', storedHash: r.partial.storedHash! }); assert.deepEqual(store.get('partial'), v1);
await g.resolve(keyOf('c1', 'landed-changed'), { set: { v: 11n } }, { id: 'landed-changed', storedHash: r['landed-changed'].storedHash! }); assert.deepEqual(store.get('landed-changed'), { v: 11n });
await g.discard('bad-key');
await assert.rejects(g.discard(keyOf('c1', 'fresh'), { id: 'fresh' }), /use reconcile/);
await g.discard(keyOf('c1', 'other-net'), { id: 'other-net' }); assert.equal(await j.get(keyOf('c1', 'other-net')), null); console.log('ok discard: other-network entry yes, this-network entry no');
assert.deepEqual((await j.list()).unreadable, []); console.log('ok resolve drop / set, discard unreadable');
// A late reconcile must not delete a newer call's entry (two tabs restored together, Fable must-fix 3).
const k9 = keyOf('c1', 'late'); store.set('late', v1);
const old = { key: k9, id: 'old-call', contractAddress: 'c1', privateStateId: 'late', circuitId: 'x', phase: 'built' as const, owner: DEAD, createdAt: t('10:00'), updatedAt: t('10:00') };
await j.put(old);
await j.remove(k9, 'old-call'); await j.put({ ...old, id: 'new-call', owner: LIVE, updatedAt: new Date().toISOString() });
await j.remove(k9, 'old-call'); assert.equal((await j.get(k9))?.id, 'new-call');
await assert.rejects(j.put({ ...old }), /another call/); console.log('ok remove/put by entry id: a late reconcile leaves the newer call alone');
assert.throws(() => createCallGuard(providers, { journal: j }), /indexerUri/); console.log('ok no chain time source: refused');

// I23: one entry whose private-state store throws does not stop reconcile from settling the others.
{
  const j3 = new MemoryJournalStore();
  const st = new Map<string, unknown>([['ok', v1], ['bad', v1]]);
  const p3 = { privateStateProvider: { forContract: () => ({ get: async (k: string) => { if (k === 'bad') throw new Error('store locked'); return st.get(k) ?? null; }, set: async (k: string, v: unknown) => { st.set(k, v); } }) } };
  for (const id of ['bad', 'ok']) await j3.put({ key: keyOf('c3', id), id, contractAddress: 'c3', privateStateId: id, circuitId: 'x', phase: 'submitted', owner: DEAD,
    prevHash: stateHash(v1), nextHash: stateHash(v2), nextPrivateState: v2, txIds: ['tx-ok'], ttl: t('13:00'), network: 'g-preview', createdAt: id === 'bad' ? t('10:00') : t('10:01'), updatedAt: t('10:00') });
  const g3 = createCallGuard(p3, { journal: j3, chain: fakeChain(() => new Date(t('12:00'))) as any, sdk: {} as any });
  const out = Object.fromEntries((await g3.reconcile()).map((x) => [x.entry?.id, x.outcome]));
  assert.equal(out.ok, 'stored'); assert.equal(out.bad, 'offline'); assert.deepEqual(st.get('ok'), v2); assert.ok(await j3.get(keyOf('c3', 'bad')));
  console.log('ok I23 one failing entry: others still settled, failing one kept (offline)');
}

// I33 (Astra 8229cb2 path 5): reconcile reads each listed entry again under its lock. A read that fails there is not
// "none": that entry's result is offline (unreadable for JournalUnreadableError), one event, entry kept; other entries go on.
{
  const j7 = new MemoryJournalStore(); const st = new Map<string, unknown>([['x', v1], ['y', v1], ['z', v1]]); let sets = 0; const evs: any[] = [];
  const p7 = { privateStateProvider: { forContract: () => ({ get: async (k: string) => st.get(k) ?? null, set: async (k: string, v: unknown) => { sets++; st.set(k, v); } }) } };
  for (const [i, id] of ['x', 'y', 'z'].entries()) await j7.put({ key: keyOf('c7', id), id, contractAddress: 'c7', privateStateId: id, circuitId: 'x', phase: 'submitted', owner: DEAD,
    prevHash: stateHash(v1), nextHash: stateHash(v2), nextPrivateState: v2, txIds: ['tx-ok'], ttl: t('13:00'), network: 'g-preview', createdAt: t(`10:0${i}`), updatedAt: t('10:00') });
  const og = j7.get.bind(j7); const nGet = new Map<string, number>(); let failing = true;
  j7.get = async (k: string) => { // the 2nd read of x (list() reads once, then reconcile under the lock) throws EIO; of z: unreadable
    const n = (nGet.get(k) ?? 0) + 1; nGet.set(k, n);
    if (failing && n === 2 && k === keyOf('c7', 'x')) throw new Error('EIO: i/o error');
    if (failing && n === 2 && k === keyOf('c7', 'z')) throw new JournalUnreadableError(k, new Error('bad tag'));
    return og(k);
  };
  const g7 = createCallGuard(p7, { journal: j7, chain: fakeChain(() => new Date(t('12:00'))) as any, sdk: {} as any, onEvent: (e) => evs.push(e) });
  const r = Object.fromEntries((await g7.reconcile()).map((x) => [x.entry?.id, x]));
  assert.equal(r.x?.outcome, 'offline'); assert.match(r.x.detail, /EIO/);
  assert.deepEqual([r.x.journal, r.z?.journal, r.y?.journal], ['unknown', 'unknown', 'removed'], 'not read back: not said to be kept (ACCEPTANCE-RC3 #7)');
  assert.equal(r.z?.outcome, 'unreadable'); assert.equal(r.y?.outcome, 'stored');
  assert.deepEqual(evs.filter((e) => e.kind === 'settled').map((e) => [e.entry.id, e.outcome]), [['x', 'offline'], ['y', 'stored'], ['z', 'unreadable']]);
  assert.deepEqual([st.get('x'), st.get('y'), st.get('z')], [v1, v2, v1]); assert.ok(await og(keyOf('c7', 'x'))); assert.ok(await og(keyOf('c7', 'z')));
  failing = false;
  const r2 = await g7.reconcile(); assert.deepEqual(r2.map((x) => [x.entry?.id, x.outcome]), [['x', 'stored'], ['z', 'stored']]);
  assert.deepEqual([st.get('x'), st.get('z'), sets, (await j7.list()).entries.length], [v2, v2, 3, 0]);
  console.log('ok I33 a failed read again under the lock: that entry offline (unreadable for a damaged one), one event each, still there but journal unknown (not read back); others stored; next reconcile stores each once');
}

// I5 for resolve: the stored state is read back and must hash to what was written before the entry is removed.
{
  const j5 = new MemoryJournalStore(); const st = new Map<string, unknown>([['r', { v: 9n }]]); let mode: 'noop' | 'other' | 'ok' = 'noop';
  const p5 = { privateStateProvider: { forContract: () => ({ get: async (k: string) => st.get(k) ?? null,
    set: async (k: string, v: unknown) => { if (mode === 'ok') st.set(k, v); else if (mode === 'other') st.set(k, { v: 123n }); } }) } };
  await j5.put({ key: keyOf('c5', 'r'), id: 'r', contractAddress: 'c5', privateStateId: 'r', circuitId: 'x', phase: 'submitted', owner: DEAD,
    prevHash: stateHash(v1), nextHash: stateHash(v2), nextPrivateState: v2, txIds: ['tx-partial'], ttl: t('13:00'), network: 'g-preview', createdAt: t('10:00'), updatedAt: t('10:00') });
  const g5 = createCallGuard(p5, { journal: j5, chain: fakeChain(() => new Date(t('12:00'))) as any, sdk: {} as any });
  const k5 = keyOf('c5', 'r');
  // I32: what the person is shown (undecidable: FailFallible) carries the entry id and the stored state's hash
  const shown = async () => { const x = (await g5.reconcile()).find((y) => y.key === k5)!; assert.equal(x.outcome, 'undecidable'); return { id: x.entry!.id, storedHash: x.storedHash! }; };
  await assert.rejects(g5.resolve(k5, 'store', await shown()), (e: any) => e instanceof InvariantError && e.id === 'I5'); assert.ok(await j5.get(k5));
  mode = 'other';
  await assert.rejects(g5.resolve(k5, { set: { v: 5n } }, await shown()), (e: any) => e instanceof InvariantError && e.id === 'I5'); assert.ok(await j5.get(k5));
  mode = 'ok'; await g5.resolve(k5, 'store', await shown()); assert.deepEqual(st.get('r'), v2); assert.equal(await j5.get(k5), null);
  console.log('ok I5 resolve: a store that did not keep the written state -> InvariantError, entry kept; a real save removes it');
}

// I32 (Sol 1-4, FABLE-8229cb2): a person's decision is carried out only on the entry they saw, and 'store' / { set } only
// over the stored state they saw. Otherwise StaleDecisionError: nothing written, nothing removed, no event.
{
  const j8 = new MemoryJournalStore(); const st = new Map<string, unknown>(); const evs: any[] = []; let sets = 0; let removes = 0;
  const landed: Record<string, string> = {};
  const ch = { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => landed[i]);
    return { time: new Date(t('12:00')), network: 'g', found: id ? { txId: id, status: landed[id], blockHeight: 3 } : null }; } };
  const p8 = { privateStateProvider: { forContract: () => ({ get: async (k: string) => st.get(k) ?? null, set: async (k: string, x: unknown) => { sets++; st.set(k, x); } }) } };
  const orm = j8.remove.bind(j8); j8.remove = async (...a: any[]) => { removes++; return (orm as any)(...a); };
  const g8 = createCallGuard(p8, { journal: j8, chain: ch as any, sdk: {} as any, onEvent: (e) => evs.push(e) });
  const k8 = keyOf('c8', 's');
  const put8 = (id: string, prev: unknown, next: unknown, tx: string, over: any = {}) => j8.put({ key: k8, id, contractAddress: 'c8', privateStateId: 's', circuitId: 'x', phase: 'submitted', owner: DEAD,
    prevHash: stateHash(prev), nextHash: stateHash(next), nextPrivateState: next, txIds: [tx], ttl: t('13:00'), network: 'g', createdAt: t('10:00'), updatedAt: t('10:00'), ...over } as any);
  const show = async () => (await g8.reconcile()).find((x) => x.key === k8)!;
  const nothing = async (what: string, f: () => Promise<unknown>, id: string, stored: unknown) => {
    const [s0, r0, e0] = [sets, removes, evs.length];
    await assert.rejects(f(), (e: any) => e instanceof StaleDecisionError && e.name === 'StaleDecisionError' && e.key === k8 && /I32.*nothing was changed/.test(e.message), what);
    assert.deepEqual([sets - s0, removes - r0, evs.length - e0], [0, 0, 0], `${what}: writes, removes, events`);
    assert.equal((await j8.get(k8))?.id, id, `${what}: journal`); assert.deepEqual(st.get('s'), stored, `${what}: store`);
  };
  // I32 (다): a refusal that is not about staleness (the person's word is missing): nothing written, removed or sent either
  const refusedLanded = async (what: string, f: () => Promise<unknown>, id: string, stored: unknown) => {
    const [s0, r0, e0] = [sets, removes, evs.length];
    await assert.rejects(f(), (e: any) => !(e instanceof StaleDecisionError) && /chain shows this call landed \(SucceedEntirely\).*nothing is changed \(I32\).*resolve\(key, 'store', seen\), then migrate again.*\{ allowLanded: true \}/.test(e.message), what);
    assert.deepEqual([sets - s0, removes - r0, evs.length - e0], [0, 0, 0], `${what}: writes, removes, events`);
    assert.equal((await j8.get(k8))?.id, id, `${what}: journal`); assert.deepEqual(st.get('s'), stored, `${what}: store`);
  };
  // Sol: tab 1 shows a conflict for e1 (stored 5, the call began from 1 and made 6). Tab 2 drops e1, stores 9 and starts
  // e2 (pending). Tab 1's old dialog presses 'store': before 0.1.1 it wrote 6 over 9 and deleted e2's entry.
  st.set('s', { v: 5n }); await put8('e1', { v: 1n }, { v: 6n }, 'tx-e1'); landed['tx-e1'] = 'SucceedEntirely';
  const d1 = await show(); assert.equal(d1.outcome, 'conflict'); assert.equal(d1.storedHash, stateHash({ v: 5n }));
  assert.equal(evs.find((e) => e.kind === 'settled' && e.entry.id === 'e1')?.storedHash, stateHash({ v: 5n }), "the 'settled' event carries storedHash too");
  const seen1 = { id: d1.entry!.id, storedHash: d1.storedHash! };
  await g8.resolve(k8, 'drop', seen1, { allowLanded: true }); st.set('s', { v: 9n }); await put8('e2', { v: 9n }, { v: 10n }, 'tx-e2');
  await nothing("old dialog 'store' after another call took the slot", () => g8.resolve(k8, 'store', seen1), 'e2', { v: 9n });
  await nothing("old dialog { set }", () => g8.resolve(k8, { set: { v: 66n } }, seen1), 'e2', { v: 9n });
  await nothing("old dialog 'drop'", () => g8.resolve(k8, 'drop', seen1), 'e2', { v: 9n });
  console.log("ok I32 Sol: the old dialog's resolve (store / set / drop) on another entry -> StaleDecisionError; store 9 kept, e2 kept, 0 writes, 0 removes, 0 events");
  // repro C (same id, the stored state changed after the dialog was shown): 'store' is refused; a fresh reconcile shows the
  // new state and the decision on it goes through.
  await j8.remove(k8, 'e2'); st.set('s', { v: 5n }); await put8('e3', { v: 1n }, { v: 6n }, 'tx-e3'); landed['tx-e3'] = 'SucceedEntirely';
  const d3 = await show(); assert.equal(d3.outcome, 'conflict');
  st.set('s', { v: 9n }); // another tab wrote meanwhile
  await nothing("'store' over a stored state that changed since it was shown", () => g8.resolve(k8, 'store', { id: 'e3', storedHash: d3.storedHash! }), 'e3', { v: 9n });
  await nothing("{ set } over a stored state that changed since it was shown", () => g8.resolve(k8, { set: { v: 7n } }, { id: 'e3', storedHash: d3.storedHash! }), 'e3', { v: 9n });
  await assert.rejects(g8.resolve(k8, 'store', { id: 'e3', storedHash: d3.storedHash! }), (e: any) => e.current?.storedHash === stateHash({ v: 9n }) && e.seen?.storedHash === stateHash({ v: 5n }));
  const d3b = await show(); assert.equal(d3b.storedHash, stateHash({ v: 9n }));
  const rec3 = await g8.resolve(k8, 'store', { id: d3b.entry!.id, storedHash: d3b.storedHash! });
  assert.equal(rec3.action, 'store'); assert.equal(rec3.journal, 'removed'); assert.deepEqual(st.get('s'), { v: 6n }); assert.equal(await j8.get(k8), null);
  console.log('ok I32 repro C: same id, stored state changed after it was shown -> store / set refused (StaleDecisionError carries seen and current); decided again on the fresh reconcile -> stored');
  // FABLE-81654d1 I32 (가): 'drop' keeps exactly the stored state that was shown, so it checks storedHash too (the earlier
  // "drop passes with the id alone" was wrong). The stored state changed after the dialog: refused; decided on the fresh
  // result: goes through, nothing written.
  st.set('s', { v: 5n }); await put8('e4', { v: 1n }, { v: 6n }, 'tx-e4'); landed['tx-e4'] = 'FailFallible';
  const d4 = await show(); assert.equal(d4.outcome, 'undecidable'); assert.equal(d4.storedHash, stateHash({ v: 5n }), 'undecidable carries storedHash (read only to be shown)');
  st.set('s', { v: 8n });
  await nothing("'drop' over a stored state that changed since it was shown", () => g8.resolve(k8, 'drop', { id: d4.entry!.id, storedHash: d4.storedHash! }), 'e4', { v: 8n });
  const d4b = await show(); assert.equal(d4b.storedHash, stateHash({ v: 8n }));
  const s4 = sets; const rec4 = await g8.resolve(k8, 'drop', { id: d4b.entry!.id, storedHash: d4b.storedHash! }); assert.equal(rec4.action, 'drop'); assert.equal(sets, s4); assert.deepEqual(st.get('s'), { v: 8n }); assert.equal(await j8.get(k8), null);
  console.log("ok I32 (가) 'drop' with the right id but a stored state changed since it was shown -> StaleDecisionError, nothing changed; on the fresh result it goes through (nothing written); undecidable shows storedHash");
  // seen missing or incomplete: refused before anything is read
  await put8('e5', { v: 8n }, { v: 9n }, 'tx-e5'); landed['tx-e5'] = 'FailFallible';
  for (const [what, call, re] of [
    ['no seen', () => (g8.resolve as any)(k8, 'store'), /needs seen = \{ id, storedHash \}/],
    ['no seen for drop', () => (g8.resolve as any)(k8, 'drop'), /needs seen = \{ id, storedHash \}/],
    ['drop without storedHash', () => g8.resolve(k8, 'drop', { id: 'e5' }), /needs seen.storedHash.*'drop' too/],
    ['seen without id', () => g8.resolve(k8, 'drop', {} as any), /needs seen/],
    ['store without storedHash', () => g8.resolve(k8, 'store', { id: 'e5' }), /needs seen.storedHash/],
    ['set without storedHash', () => g8.resolve(k8, { set: { v: 1n } }, { id: 'e5' }), /needs seen.storedHash/],
  ] as const) {
    const [s0, r0, e0] = [sets, removes, evs.length];
    await assert.rejects(call(), (e: any) => re.test(e.message) && /I32/.test(e.message), what);
    assert.deepEqual([sets - s0, removes - r0, evs.length - e0], [0, 0, 0], what); assert.equal((await j8.get(k8))?.id, 'e5');
  }
  console.log('ok I32 resolve without seen, without seen.id, or store / set without seen.storedHash -> refused, nothing changed');
  // discard: a readable entry goes only with the id that was shown
  await j8.remove(k8, 'e5'); await put8('e6', { v: 8n }, { v: 9n }, 'tx-e6', { network: 'g-old' }); // another network: discard() removes it
  await nothing('discard with an old id', () => g8.discard(k8, { id: 'e5' }), 'e6', { v: 8n });
  await nothing('discard without id of a readable entry', () => g8.discard(k8), 'e6', { v: 8n });
  await assert.rejects(g8.discard(k8), /pass \{ id \} of the entry that was shown/);
  assert.equal((await g8.discard(k8, { id: 'e6' }))?.action, 'discard'); assert.equal(await j8.get(k8), null);
  // an entry shown as unreadable that is readable now (repaired, or a new call took the slot): discard(key) without id is refused
  j8.m.set(k8, 'not json at all'); assert.equal((await show()).outcome, 'unreadable');
  // the store never writes over a record whose id it cannot read (I33 나): put is refused, the record untouched ...
  await assert.rejects(put8('e7', { v: 8n }, { v: 9n }, 'tx-e7', { network: 'g-old' }), JournalUnreadableError); assert.equal(j8.m.get(k8), 'not json at all');
  // ... so it is repaired outside the store (the record restored from a backup, the right password): readable now
  j8.m.delete(k8); await put8('e7', { v: 8n }, { v: 9n }, 'tx-e7', { network: 'g-old' });
  await nothing('discard(key) of an entry shown unreadable that is readable now', () => g8.discard(k8), 'e7', { v: 8n });
  // and the other way: an id was shown (readable) but the entry can't be read now -> refused, kept
  j8.m.set(k8, 'damaged since'); const e0 = evs.length;
  await assert.rejects(g8.discard(k8, { id: 'e7' }), (e: any) => e instanceof StaleDecisionError); assert.equal(j8.m.get(k8), 'damaged since'); assert.equal(evs.length, e0);
  assert.equal((await g8.discard(k8))?.action, 'discard'); assert.equal(j8.m.has(k8), false);
  console.log('ok I32 discard: old id refused, readable entry without id refused (also one shown unreadable that is readable now), id shown but unreadable now refused; discard(key) removes an unreadable one, discard(key, { id }) the shown one');
  // FABLE 4-2: the app migrates its stored state to another shape while an entry is open. (가) pending entry, then it lands:
  // conflict, nothing written. The migrated state is the call's STARTING state in the new shape: 'drop' would keep it and
  // lose the landed call (A16-U3b), so it is refused without allowLanded (I32 다); 'store' puts the old-shape candidate
  // back and the app migrates again: the call is in. (나) saved but not removed, then migrated: the migrated state holds the
  // call; 'drop' needs allowLanded too (call-guard cannot tell (가) from (나)), and with it clears the journal, store kept.
  const migrate42 = (x: any) => (x && 'v' in x ? { votes: x.v, schema: 2 } : x);
  {
    st.set('s', { v: 1n }); await put8('m1', { v: 1n }, { v: 2n }, 'tx-m1');
    assert.equal((await show()).outcome, 'pending');
    st.set('s', migrate42(st.get('s'))); landed['tx-m1'] = 'SucceedEntirely'; const s0 = sets;
    const r = await show(); assert.equal(r.outcome, 'conflict'); assert.equal(sets, s0); assert.deepEqual(st.get('s'), { votes: 1n, schema: 2 }); assert.equal((await j8.get(k8))?.id, 'm1');
    await refusedLanded("(가) 'drop' over the migrated starting state", () => g8.resolve(k8, 'drop', { id: r.entry!.id, storedHash: r.storedHash! }), 'm1', { votes: 1n, schema: 2 });
    const rec = await g8.resolve(k8, 'store', { id: r.entry!.id, storedHash: r.storedHash! }); assert.deepEqual([rec.action, rec.journal, rec.droppedLanded], ['store', 'removed', undefined]);
    assert.deepEqual(st.get('s'), { v: 2n }); st.set('s', migrate42(st.get('s'))); assert.deepEqual(st.get('s'), { votes: 2n, schema: 2 }, 'the landed call is in the migrated state');
    const s1 = sets;
    st.set('s', { v: 2n }); await put8('m2', { v: 1n }, { v: 2n }, 'tx-m2'); landed['tx-m2'] = 'SucceedEntirely'; // saved, the remove was cut
    st.set('s', migrate42(st.get('s')));
    const r2 = await show(); assert.equal(r2.outcome, 'conflict'); assert.equal(sets, s1); assert.equal(r2.storedHash, stateHash({ votes: 2n, schema: 2 }));
    await refusedLanded("(나) 'drop' without allowLanded", () => g8.resolve(k8, 'drop', { id: r2.entry!.id, storedHash: r2.storedHash! }), 'm2', { votes: 2n, schema: 2 });
    const e0 = evs.length;
    const rec2 = await g8.resolve(k8, 'drop', { id: r2.entry!.id, storedHash: r2.storedHash! }, { allowLanded: true });
    assert.deepEqual([rec2.action, rec2.journal, rec2.droppedLanded], ['drop', 'removed', true]);
    const ev: any = evs.slice(e0).find((x) => x.kind === 'resolved'); assert.equal(ev?.droppedLanded, true); assert.match(ev?.detail ?? '', /dropped on allowLanded: the chain shows this call landed \(SucceedEntirely\)/);
    assert.equal((await j8.list()).entries.length, 0); assert.deepEqual(st.get('s'), { votes: 2n, schema: 2 }); assert.equal(sets, s1);
    console.log("ok 4-2 migration while an entry is open: pending then landed -> conflict, 0 writes; 'drop' refused (I32 다, nothing changed), 'store' + migrate again -> the call is in; saved-not-removed then migrated -> conflict, 'drop' refused without allowLanded, with it -> journal 0, store as migrated, record and event say droppedLanded");
  }
  // FABLE-81654d1 stale drop (repro, turned around): the call began from 3 and made 4; the stored state was 99, so a
  // conflict was shown. While the dialog is open the stored state goes back to 3 (a backup restored, the app's repair).
  // Now reconcile() can store 4 by itself. Before 0.1.1-rc1 the old dialog's 'drop' passed on the id alone and removed the
  // candidate: chain 4, device 3, journal empty. Now: StaleDecisionError, nothing changed; reconcile() stores 4 once.
  {
    await j8.remove(k8, (await j8.get(k8))?.id ?? '-'); st.set('s', { total: 99n }); await put8('sd', { total: 3n }, { total: 4n }, 'tx-sd'); landed['tx-sd'] = 'SucceedEntirely';
    const d = await show(); assert.equal(d.outcome, 'conflict'); assert.equal(d.storedHash, stateHash({ total: 99n }));
    st.set('s', { total: 3n }); // restored meanwhile
    await nothing("the old dialog's 'drop' after the stored state went back to the call's starting state", () => g8.resolve(k8, 'drop', { id: d.entry!.id, storedHash: d.storedHash! }), 'sd', { total: 3n });
    const s0 = sets; const r = await show(); assert.equal(r.outcome, 'stored'); assert.deepEqual(st.get('s'), { total: 4n }); assert.equal(sets, s0 + 1); assert.equal(await j8.get(k8), null);
    assert.equal(await show(), undefined); assert.equal(sets, s0 + 1);
    console.log("ok I32 (가) stale 'drop' (FABLE-81654d1 repro): conflict shown over 99, stored state restored to 3, the old dialog's drop -> StaleDecisionError, 0 writes, 0 removes, 0 events; reconcile stores 4 once");
  }
  // I32 (나): resolve() only while it is a person's decision. A seen made up from the current values (id and the current
  // storedHash) on a call reconcile() settles by itself (landed over its starting state: stored; already saved) is refused
  // for 'drop', 'store' and { set }: nothing read further, nothing written, nothing removed, no event.
  {
    st.set('s', { total: 3n }); await put8('auto', { total: 3n }, { total: 4n }, 'tx-auto'); landed['tx-auto'] = 'SucceedEntirely';
    const forged = { id: 'auto', storedHash: stateHash({ total: 3n }) };
    for (const [what, action] of [['drop', 'drop'], ['store', 'store'], ['set', { set: { total: 50n } }]] as const) {
      await nothing(`made-up seen, ${what} on a call reconcile() stores by itself`, () => g8.resolve(k8, action as any, forged), 'auto', { total: 3n });
    }
    await assert.rejects(g8.resolve(k8, 'drop', forged), (e: any) => /not a person's decision now: reconcile\(\) settles it by itself \(stored/.test(e.message) && e.current?.storedHash === forged.storedHash);
    st.set('s', { total: 4n }); // saved, the journal remove was cut: already saved
    const saved = { id: 'auto', storedHash: stateHash({ total: 4n }) };
    await nothing("made-up seen, 'drop' on an already saved call", () => g8.resolve(k8, 'drop', saved), 'auto', { total: 4n });
    await nothing("made-up seen, { set } on an already saved call", () => g8.resolve(k8, { set: { total: 51n } }, saved), 'auto', { total: 4n });
    const s0 = sets; const r = await show(); assert.equal(r.outcome, 'stored'); assert.match(r.detail, /already saved/); assert.equal(sets, s0); assert.equal(await j8.get(k8), null);
    console.log("ok I32 (나) a made-up seen on a call reconcile() settles by itself (landed over its starting state / already saved): drop, store, { set } -> StaleDecisionError, nothing changed; reconcile settles it (stored / already saved)");
  }
  // I36 (FABLE-81654d1, an app premise, nothing in the guard): the app migrates its private state BEFORE the old entry is
  // settled (the wrong order). (a) No format number in the state and the migration leaves the same bytes (3 in the old
  // unit and in the new one): the old candidate is stored, in the old unit (the remaining gap the premise closes).
  // (b) A format number in the state: a migration always changes the hash, so the old candidate is a conflict: 0 writes,
  // 0 removes. The migrated state is the call's starting state (3): resolve('drop', seen), the earlier advice, kept it and
  // lost the landed call (A16-U3b, 4000 instead of 5000), and is refused now (I32 다). resolve('store', seen) puts the
  // old-format candidate (4) back, the journal is empty, and the start function migrates again: { fmt: 2, total: 4 }.
  {
    st.set('s', { total: 3n }); await put8('mig-a', { total: 3n }, { total: 4n }, 'tx-mig-a'); landed['tx-mig-a'] = 'SucceedEntirely';
    st.set('s', { total: 3n }); // migrated, same bytes
    const s0 = sets; const ra = await show(); assert.equal(ra.outcome, 'stored'); assert.equal(sets, s0 + 1); assert.deepEqual(st.get('s'), { total: 4n });
    st.set('s', { fmt: 1, total: 3n }); await put8('mig-b', { fmt: 1, total: 3n }, { fmt: 1, total: 4n }, 'tx-mig-b'); landed['tx-mig-b'] = 'SucceedEntirely';
    st.set('s', { fmt: 2, total: 3n }); // migrated: the format number changes the hash
    const [s1, r1] = [sets, removes]; const rb = await show(); assert.equal(rb.outcome, 'conflict'); assert.deepEqual([sets - s1, removes - r1], [0, 0]); assert.equal(rb.storedHash, stateHash({ fmt: 2, total: 3n }));
    const seenB = { id: rb.entry!.id, storedHash: rb.storedHash! };
    await refusedLanded("I36 'drop' over the migrated starting state", () => g8.resolve(k8, 'drop', seenB), 'mig-b', { fmt: 2, total: 3n });
    const recB = await g8.resolve(k8, 'store', seenB); assert.deepEqual([recB.action, recB.journal], ['store', 'removed']);
    assert.equal(await j8.get(k8), null); assert.deepEqual(st.get('s'), { fmt: 1, total: 4n }); assert.equal(sets, s1 + 1);
    const startMigrate = (x: any) => (x?.fmt === 1 ? { fmt: 2, total: x.total } : x); // the start function: journal empty now, so it migrates
    st.set('s', startMigrate(st.get('s'))); assert.deepEqual(st.get('s'), { fmt: 2, total: 4n }, 'the landed old call is in the migrated state');
    console.log("ok I36 migrated before the old entry settled: without a format number and same bytes -> the old-unit candidate is stored (the gap); with a format number -> conflict, 0 writes, 0 removes; resolve('drop', seen) refused (it would keep 3 and lose the landed call, A16-U3b), nothing changed; resolve('store', seen) -> 4 in the old format, journal 0; migrated again -> { fmt: 2, total: 4 }");
  }
  // I32 (다) the opt-in itself: only for 'drop' and only a boolean (refused before the lock: nothing read); not needed over
  // FailFallible (undecidable: the call's effect may not be on chain), and then the record does not say droppedLanded.
  {
    st.set('s', { total: 7n }); await put8('opt', { total: 1n }, { total: 2n }, 'tx-opt'); landed['tx-opt'] = 'SucceedEntirely';
    const ro = await show(); assert.equal(ro.outcome, 'conflict'); const so = { id: ro.entry!.id, storedHash: ro.storedHash! };
    const [s0, r0, e0] = [sets, removes, evs.length];
    await assert.rejects(g8.resolve(k8, 'store', so, { allowLanded: true }), /allowLanded: true \}\) is only for 'drop'/);
    await assert.rejects(g8.resolve(k8, { set: { total: 9n } }, so, { allowLanded: true }), /is only for 'drop'/);
    await assert.rejects(g8.resolve(k8, 'drop', so, { allowLanded: 'yes' } as any), /allowLanded \}\) must be true or false/);
    await assert.rejects(g8.resolve(k8, 'drop', so, null as any), /takes opts = \{ allowLanded: true \} or nothing/);
    await refusedLanded("'drop' with allowLanded: false", () => g8.resolve(k8, 'drop', so, { allowLanded: false }), 'opt', { total: 7n });
    assert.deepEqual([sets - s0, removes - r0, evs.length - e0], [0, 0, 0]); assert.equal((await j8.get(k8))?.id, 'opt');
    assert.equal((await g8.resolve(k8, 'drop', so, { allowLanded: true })).droppedLanded, true); assert.equal(await j8.get(k8), null);
    st.set('s', { total: 7n }); await put8('opt-ff', { total: 1n }, { total: 2n }, 'tx-opt-ff'); landed['tx-opt-ff'] = 'FailFallible';
    const rf = await show(); assert.equal(rf.outcome, 'undecidable');
    const recF = await g8.resolve(k8, 'drop', { id: rf.entry!.id, storedHash: rf.storedHash! }); assert.deepEqual([recF.action, recF.journal, recF.droppedLanded], ['drop', 'removed', undefined]);
    st.set('s', { total: 7n }); await put8('opt-ff2', { total: 1n }, { total: 2n }, 'tx-opt-ff2'); landed['tx-opt-ff2'] = 'FailFallible';
    const rf2 = await show(); assert.equal((await g8.resolve(k8, 'drop', { id: rf2.entry!.id, storedHash: rf2.storedHash! }, { allowLanded: true })).droppedLanded, undefined);
    assert.deepEqual(st.get('s'), { total: 7n }); assert.equal(await j8.get(k8), null);
    console.log("ok I32 (다) allowLanded: refused for 'store' / { set }, a non-boolean, a null opts (before anything is read); allowLanded: false is as none; with true the landed conflict goes (droppedLanded); FailFallible 'drop' needs no opt-in (record without droppedLanded)");
  }
}
// I32 on callTx: a conflict while the call waits carries storedHash on the CallNotStoredError, and resolve() takes it.
{
  const jc = new MemoryJournalStore(); let v: any = { n: 1 }; let writes = 0; const landedAt = new Set<string>();
  const store = { get: async () => v, set: async (_k: string, x: any) => { writes++; v = x; } };
  const ch = { genesis: async () => 'g', observe: async (ids: string[]) => ({ time: new Date(), network: 'g', found: ids.some((i) => landedAt.has(i)) ? { txId: ids[0], status: 'SucceedEntirely' as const, blockHeight: 1 } : null }) };
  const prov: any = { privateStateProvider: store, midnightProvider: { submitTx: async (tx: any) => { landedAt.add(tx.id); v = { n: 50 }; return tx.id; } } }; // another tab writes meanwhile
  const sdk: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { n: 2 }, unprovenTx: { id: 'cc0001', ttl: Date.now() + 600_000 } } }),
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }) };
  const gc = createCallGuard(prov, { journal: jc, chain: ch as any, sdk, waitMs: 30, pollMs: 5 });
  const err: any = await gc.callTx({ contractAddress: 'cc', privateStateId: 'p', circuitId: 'x' }).catch((e) => e);
  assert.ok(err instanceof CallNotStoredError); assert.equal(err.outcome, 'conflict'); assert.equal(err.storedHash, stateHash({ n: 50 })); assert.equal(writes, 0);
  await assert.rejects(gc.resolve(err.entry.key, 'store', { id: err.entry.id, storedHash: stateHash({ n: 1 }) }), StaleDecisionError);
  await gc.resolve(err.entry.key, 'store', { id: err.entry.id, storedHash: err.storedHash }); assert.deepEqual(v, { n: 2 }); assert.equal((await jc.list()).entries.length, 0);
  console.log('ok I32 callTx conflict: CallNotStoredError carries storedHash; resolve(store) with it stores, with another hash is refused');
}

// I34: a process whose cross-process lock was taken over (frozen past holdStaleMs; the journal's release.lost() turns
// true) writes nothing more and removes nothing: busy (reconcile), CallNotStoredError('busy') (callTx), an error
// (resolve / discard). After a save the outcome stands and the entry is left to the new holder.
{
  const jh = new MemoryJournalStore(); const st = new Map<string, unknown>(); let sets = 0; let removes = 0; let lostAt: string | null = null; let lostNow = false;
  const flip = (at: string) => { if (lostAt === at) lostNow = true; };
  (jh as any).hold = async () => { lostNow = false; const rel: any = async () => {}; rel.lost = () => lostNow; return rel; };
  const orm = jh.remove.bind(jh); jh.remove = async (...a: any[]) => { removes++; return (orm as any)(...a); };
  const status: Record<string, string> = {};
  const ch = { genesis: async () => 'g', observe: async (ids: string[]) => { flip('observe'); const id = ids.find((i) => status[i]);
    return { time: new Date(t('12:00')), network: 'g', found: id ? { txId: id, status: status[id], blockHeight: 4 } : null }; } };
  const ph = { privateStateProvider: { forContract: () => ({ get: async (k: string) => { flip('get'); return st.get(k) ?? null; }, set: async (k: string, x: unknown) => { sets++; st.set(k, x); flip('set'); } }) } };
  const evs: any[] = [];
  const gh = createCallGuard(ph, { journal: jh, chain: ch as any, sdk: {} as any, onEvent: (e) => evs.push(e) });
  const put = async (id: string, stored: unknown, tx: string, s0: string, over: any = {}) => { st.set(id, stored); status[tx] = s0;
    await jh.put({ key: keyOf('ch', id), id, contractAddress: 'ch', privateStateId: id, circuitId: 'x', phase: 'submitted', owner: DEAD, prevHash: stateHash(v1), nextHash: stateHash(v2), nextPrivateState: v2,
      txIds: [tx], ttl: t('13:00'), network: 'g', createdAt: t('10:00'), updatedAt: t('10:00'), ...over } as any); return keyOf('ch', id); };
  // save path (landed, stored = prev), delete paths (already saved; dropped past TTL): the lock is lost once the chain answered
  const kSave = await put('save', v1, 'aa01', 'SucceedEntirely'); const kSaved = await put('saved', v2, 'aa02', 'SucceedEntirely');
  const kDrop = await put('drop', v1, 'aa03', 'FailEntirely', { ttl: t('09:00') });
  lostAt = 'observe';
  const r1 = await gh.reconcile();
  assert.deepEqual(r1.map((x) => [x.entry?.id, x.outcome, x.journal]), [['save', 'busy', 'unknown'], ['saved', 'busy', 'unknown'], ['drop', 'busy', 'unknown']]);
  assert.ok(r1.every((x) => /taken over by another process.*nothing written, nothing removed \(I34\)/.test(x.detail)));
  assert.deepEqual([sets, removes, (await jh.list()).entries.length], [0, 0, 3]); assert.deepEqual(st.get('save'), v1);
  lostAt = null;
  const r2 = await gh.reconcile(); assert.deepEqual(r2.map((x) => x.outcome), ['stored', 'stored', 'dropped']); assert.deepEqual([sets, (await jh.list()).entries.length], [1, 0]);
  console.log('ok I34 lock lost after the decision: save / already-saved / dropped -> busy, 0 writes, 0 removes, entries kept (journal unknown); with the lock: stored once, dropped');
  // the lock is lost while writing: the state is saved (the outcome stands), the entry is left to the new holder
  const kMid = await put('mid', v1, 'aa04', 'SucceedEntirely'); lostAt = 'set'; const n0 = removes;
  const r3 = await gh.reconcile(); assert.equal(r3[0].outcome, 'stored'); assert.equal(r3[0].journal, 'kept'); assert.match(r3[0].detail, /after the save.*left to that process \(I34\)/);
  assert.equal(removes, n0); assert.deepEqual(st.get('mid'), v2); assert.equal((await jh.get(kMid))?.id, 'mid');
  lostAt = null; const s1 = sets; assert.equal((await gh.reconcile())[0].outcome, 'stored'); assert.equal(sets, s1); assert.equal(await jh.get(kMid), null);
  console.log('ok I34 lock lost during the write: stored (saved and read back), journal kept, not removed; the next reconcile finds it already saved and removes it (no second write)');
  // resolve / discard: refused with nothing changed when the lock is lost before the write / the remove
  const kRes = await put('res', { v: 9n }, 'aa05', 'FailFallible'); const shown = (await gh.reconcile()).find((x) => x.key === kRes)!;
  const seenRes = { id: 'res', storedHash: shown.storedHash! };
  for (const [what, at, f] of [['store', 'get', () => gh.resolve(kRes, 'store', seenRes)], ['set', 'get', () => gh.resolve(kRes, { set: { v: 3n } }, seenRes)], ['drop', 'observe', () => gh.resolve(kRes, 'drop', seenRes)]] as const) {
    lostAt = at; const [s0, r0, e0] = [sets, removes, evs.length];
    await assert.rejects(f(), /taken over by another process.*\(I34\)\. Nothing is changed/, what);
    assert.deepEqual([sets - s0, removes - r0, evs.length - e0], [0, 0, 0], what); assert.equal((await jh.get(kRes))?.id, 'res'); assert.deepEqual(st.get('res'), { v: 9n });
  }
  lostAt = 'set'; const recR = await gh.resolve(kRes, 'store', seenRes); assert.equal(recR.journal, 'kept'); assert.deepEqual(st.get('res'), v2); assert.equal((await jh.get(kRes))?.id, 'res');
  // the entry left behind is a FailFallible one: reconcile shows it again (undecidable, now over the written state); the
  // person's 'drop' on that removes it, the state stays as resolved
  lostAt = null; const again = (await gh.reconcile())[0]; assert.equal(again.outcome, 'undecidable'); assert.equal(again.storedHash, stateHash(v2));
  await gh.resolve(kRes, 'drop', { id: 'res', storedHash: again.storedHash! }); assert.equal(await jh.get(kRes), null); assert.deepEqual(st.get('res'), v2);
  const kDis = await put('dis', v1, 'aa06', 'SucceedEntirely', { network: 'g-old' }); lostAt = 'observe'; lostNow = false;
  (jh as any).hold = async () => { const rel: any = async () => {}; rel.lost = () => true; return rel; }; // lost from the start
  const r0 = removes; await assert.rejects(gh.discard(kDis, { id: 'dis' }), /taken over by another process; discard\(\) removed nothing \(I34\)/); assert.equal(removes, r0); assert.ok(await jh.get(kDis));
  jh.m.set(keyOf('ch', 'bad'), 'not json'); await assert.rejects(gh.discard(keyOf('ch', 'bad')), /\(I34\)/); assert.ok(jh.m.has(keyOf('ch', 'bad')));
  console.log("ok I34 resolve (store / set / drop) and discard with the lock lost: refused, 0 writes, 0 removes, 0 events; lost during resolve's write: the decision stands, entry left (kept) for the next reconcile");
}
// I34 on callTx: the lock is lost after the call landed -> CallNotStoredError('busy'), nothing written, entry kept for reconcile()
{
  const jc = new MemoryJournalStore(); let v: any = { n: 1 }; let writes = 0; const landedAt = new Set<string>(); let lost = false; let lose = true;
  (jc as any).hold = async () => { lost = false; const rel: any = async () => {}; rel.lost = () => lost; return rel; };
  const store = { get: async () => { if (lose && landedAt.size) lost = true; return v; }, set: async (_k: string, x: any) => { writes++; v = x; } }; // lost while it settles (I49: the lock is taken again for that)
  const ch = { genesis: async () => 'g', observe: async (ids: string[]) => { return { time: new Date(), network: 'g', found: ids.some((i) => landedAt.has(i)) ? { txId: ids[0], status: 'SucceedEntirely' as const, blockHeight: 1 } : null }; } };
  const prov: any = { privateStateProvider: store, midnightProvider: { submitTx: async (tx: any) => { landedAt.add(tx.id); return tx.id; } } };
  const sdk: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { n: 2 }, unprovenTx: { id: 'dd0001', ttl: Date.now() + 600_000 } } }),
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }) };
  const gc = createCallGuard(prov, { journal: jc, chain: ch as any, sdk, waitMs: 30, pollMs: 5 });
  const err: any = await gc.callTx({ contractAddress: 'cc', privateStateId: 'p', circuitId: 'x' }).catch((e) => e);
  assert.ok(err instanceof CallNotStoredError, String(err)); assert.equal(err.outcome, 'busy'); assert.equal(err.journal, 'unknown'); assert.match(err.detail, /I34/);
  assert.equal(writes, 0); assert.deepEqual(v, { n: 1 }); assert.equal((await jc.list()).entries.length, 1);
  lose = false; const r = await gc.reconcile(); assert.equal(r[0].outcome, 'stored'); assert.deepEqual(v, { n: 2 }); assert.equal(writes, 1); assert.equal((await jc.list()).entries.length, 0);
  console.log("ok I34 callTx: lock lost after landing -> CallNotStoredError('busy'), journal unknown, 0 writes, entry kept; reconcile stores it once");
}

// HELD (I18) is process-global: two copies of the package in one process share the in-process lock.
{
  const a = await import('../src/lock/owner.ts?copy=a'); const b = await import('../src/lock/owner.ts?copy=b');
  assert.notEqual(a.nodeLiveness, b.nodeLiveness, 'test needs two module instances');
  const la = a.nodeLiveness(); const lb = b.nodeLiveness();
  let inner: unknown;
  await la.withLock('k-held', async () => { inner = await lb.withLock('k-held', async () => 'ran'); });
  assert.equal(inner, BUSY); assert.equal(await lb.withLock('k-held', async () => 'ran'), 'ran');
  console.log('ok HELD shared across two copies of the package (Symbol.for registry): second copy sees BUSY');
}

// I21: discard(key, { force: true, reason }) is the human way out for a readable entry the chain can never settle
// (damaged file or another writer: no tx ids, no hex id, no or broken TTL; pre-submit without owner). It never runs on
// its own, needs a reason, emits a 'resolved' event with the sanitized entry, and refuses anything reconcile() or
// resolve() can still settle, a tx the chain shows landed, and an entry whose ids the chain can't be asked about.
{
  const j6 = new MemoryJournalStore(); const st = new Map<string, unknown>(); const evs: any[] = []; const cand = { secret: 'CANDIDATE-SECRET' };
  const answers: Record<string, string> = { 'aa01': 'SucceedEntirely', 'aa02': 'FailEntirely' }; // aa00: none; ee00: indexer error
  const ch = { genesis: async () => 'g-preview', observe: async (ids: string[]) => {
    if (ids.includes('ee00')) throw new Error('indexer error: boom');
    if (!ids.some((i) => /^[0-9a-f]+$/i.test(i))) throw new Error('observe: no tx id is hex'); // as indexerChain
    const id = ids.find((i) => answers[i]);
    return { time: new Date(t('23:00')), found: id ? { txId: id, status: answers[id], blockHeight: 5 } : null, network: 'g-preview' };
  } };
  const p6 = { privateStateProvider: { forContract: () => ({ get: async (k: string) => st.get(k) ?? null, set: async (k: string, x: unknown) => { st.set(k, x); } }) } };
  const g6 = createCallGuard(p6, { journal: j6, chain: ch as any, sdk: {} as any, onEvent: (e) => evs.push(e) });
  const put6 = async (id: string, over: any) => { st.set(id, v1); const e: any = { key: keyOf('c6', id), id, contractAddress: 'c6', privateStateId: id, circuitId: 'x', phase: 'submitted', owner: DEAD,
    prevHash: stateHash(v1), nextHash: stateHash(cand), nextPrivateState: cand, txIds: ['aa00'], ttl: t('11:00'), network: 'g-preview', createdAt: t('10:00'), updatedAt: t('10:00'), ...over };
    for (const k of Object.keys(e)) if (e[k] === undefined) delete e[k];
    await j6.put(e); return keyOf('c6', id); };
  const k = {
    noIds: await put6('no-ids', { txIds: undefined }), emptyIds: await put6('empty-ids', { txIds: [] }), noTtl: await put6('no-ttl', { ttl: undefined }),
    badTtl: await put6('bad-ttl', { ttl: 'not-a-date' }), badTtlLanded: await put6('bad-ttl-landed', { ttl: 'not-a-date', txIds: ['aa01'] }),
    badTtlFail: await put6('bad-ttl-fail', { ttl: 'garbage', txIds: ['aa02'] }), badTtlOffline: await put6('bad-ttl-offline', { ttl: 'garbage', txIds: ['ee00'] }),
    nonHex: await put6('non-hex', { txIds: ['zz-not-hex', '0xab'] }), healthy: await put6('healthy', { ttl: '2027-01-01T00:00:00.000Z' }),
    preNoOwner: await put6('pre-no-owner', { phase: 'built', owner: undefined, updatedAt: new Date().toISOString(), txIds: undefined, ttl: undefined }),
    preBadTime: await put6('pre-bad-time', { phase: 'reserved', owner: { pid: 1, host: 'elsewhere', run: 'r' }, updatedAt: 'yesterday', txIds: undefined, ttl: undefined }),
    preLive: await put6('pre-live', { phase: 'built', owner: LIVE, updatedAt: new Date().toISOString(), txIds: undefined, ttl: undefined }),
  };
  // Before: reconcile can't settle the damaged ones, however long it waits (chain time is far past every TTL).
  const before = Object.fromEntries((await g6.reconcile()).map((x) => [x.entry?.id, x.outcome]));
  // An unparseable TTL is treated like a missing one (I17: never pending with retryAfterMs NaN): undecidable, whatever the chain says.
  for (const id of ['no-ids', 'empty-ids', 'no-ttl', 'bad-ttl', 'bad-ttl-fail', 'bad-ttl-offline', 'bad-ttl-landed']) assert.equal(before[id], 'undecidable', id);
  const res = await g6.reconcile();
  for (const r of res) if (r.outcome !== 'pending') assert.equal(r.retryAfterMs, undefined, `${r.entry?.id}: retryAfterMs only for pending`);
  assert.ok(res.filter((r) => r.entry?.id?.startsWith('bad-ttl')).every((r) => /unparseable TTL/.test(r.detail)));
  assert.equal(before['non-hex'], 'offline');
  assert.equal(before['pre-no-owner'], 'busy', 'I594: not a TypeError called offline'); assert.equal(before['pre-bad-time'], 'busy'); assert.equal(before['pre-live'], 'busy'); assert.equal(before.healthy, 'pending');
  st.set('bad-ttl-landed', { v: 77n }); // now with a conflicting stored state as well
  console.log('ok I21 damaged entries: reconcile alone never settles them (undecidable incl. unparseable TTL, no NaN retryAfterMs / offline / busy)');

  // Never silently: plain discard refuses and names the escape; force without a reason refuses; nothing changes.
  const id6 = async (key: string) => (await j6.get(key))!.id;
  await assert.rejects(g6.discard(k.noIds, { id: 'no-ids' }), /force: true/);
  await assert.rejects(g6.discard(k.noIds, { id: 'no-ids', force: true }), /needs a reason/);
  await assert.rejects(g6.discard(k.noIds, { id: 'no-ids', force: true, reason: '  ' }), /needs a reason/);
  assert.ok(await j6.get(k.noIds)); assert.equal(evs.filter((e) => e.kind === 'resolved').length, 0);
  console.log('ok I21 force discard needs { force: true } and a reason; refusals change nothing and emit nothing');

  // Refused: anything the chain can still settle, a landed tx (resolve instead), a chain that can't be asked, a live pre-submit owner.
  await assert.rejects(g6.discard(k.healthy, { id: await id6(k.healthy), force: true, reason: 'x' }), /use reconcile/);
  await assert.rejects(g6.discard(k.preLive, { id: await id6(k.preLive), force: true, reason: 'x' }), /use reconcile/);
  await assert.rejects(g6.discard(k.badTtlLanded, { id: await id6(k.badTtlLanded), force: true, reason: 'x' }), /landed \(SucceedEntirely\); use resolve/);
  await assert.rejects(g6.discard(k.badTtlOffline, { id: await id6(k.badTtlOffline), force: true, reason: 'x' }), /cannot ask the chain/);
  for (const key of [k.healthy, k.preLive, k.badTtlLanded, k.badTtlOffline]) assert.ok(await j6.get(key));
  assert.equal(evs.filter((e) => e.kind === 'resolved').length, 0);
  console.log('ok I21 force refused: decidable entry, live owner, tx landed on chain, chain unreachable (entries kept)');
  // The landed one has its way out through resolve() (needs tx ids, not a TTL).
  // I32: the decision is made on what reconcile() shows now (the stored state was changed to { v: 77n } above).
  const shown6 = (await g6.reconcile()).find((x) => x.key === k.badTtlLanded)!; assert.equal(shown6.storedHash, stateHash({ v: 77n }));
  await g6.resolve(k.badTtlLanded, 'store', { id: shown6.entry!.id, storedHash: shown6.storedHash! }); assert.deepEqual(st.get('bad-ttl-landed'), cand); assert.equal(await j6.get(k.badTtlLanded), null);
  console.log('ok I21 landed tx with a broken TTL leaves through resolve()');

  // Accepted: every stuck entry; journaled as a 'resolved' event with the sanitized entry and the reason; state untouched.
  const stuck = ['noIds', 'emptyIds', 'noTtl', 'badTtl', 'badTtlFail', 'nonHex', 'preNoOwner', 'preBadTime'] as const;
  for (const name of stuck) {
    const id = (await j6.get(k[name]))!.id; const n = evs.length;
    const rec = await g6.discard(k[name], { id, force: true, reason: `operator ticket 42 (${name})` });
    assert.equal(await j6.get(k[name]), null, name); assert.deepEqual(st.get(id), v1, `${name}: private state unchanged`);
    assert.equal(rec?.action, 'force-discard'); assert.equal(rec?.entry?.id, id); assert.match(rec!.detail, /operator ticket 42/);
    const ev = evs.slice(n).find((e) => e.kind === 'resolved'); assert.deepEqual(ev, { kind: 'resolved', ...rec });
    assert.ok(Object.isFrozen(rec!.entry) && !('nextPrivateState' in rec!.entry!)); assert.ok(!JSON.stringify(ev).includes('CANDIDATE-SECRET'));
  }
  assert.equal(await g6.discard(k.noIds, { force: true, reason: 'again' }), null); // already gone: nothing to do, no event
  assert.deepEqual((await j6.list()).entries.map((e) => e.id).sort(), ['bad-ttl-offline', 'healthy', 'pre-live']);
  console.log(`ok I21 force discard removes all ${stuck.length} stuck shapes; 'resolved' event = returned record (sanitized entry + reason); private state unchanged`);
}

// I27 (Fable triage A11, Astra "account switch"): two accounts share one journal store (same dbName/password or folder).
// Account A's call lands but is cut before the save; the wallet switches to account B, whose private-state store is its
// own (midnight-js levelPrivateStateProvider({ accountId })). rc3 (no scope): with the same initial state B's reconcile
// SAVED A's candidate into B's store and deleted A's entry (A lost its state, B got a wrong one); with different initial
// states it was a 'conflict' that B could resolve('drop'), losing A's candidate. With scope: 'foreign', nothing written.
{
  const mkStore = (init: any) => { let v = init; return { get: async () => v, set: async (_k: string, x: any) => { v = x; } }; };
  const landedAt: Record<string, number> = {}; let down = false; let n = 0;
  const ch = { genesis: async () => 'g', observe: async (ids: string[]) => { if (down) throw new Error('indexer down'); const id = ids.find((x) => landedAt[x]);
    return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely' as const, blockHeight: landedAt[id] } : null }; } };
  const mk = (journal: MemoryJournalStore, store: any, who: string, scope: string | undefined, evs: any[] = []) => {
    const prov: any = { privateStateProvider: store, midnightProvider: { submitTx: async (tx: any) => { landedAt[tx.id] = ++n; return tx.id; } } };
    const sdk: any = { createUnprovenCallTx: async (_p: any, o: any) => { const cur = await store.get(o.privateStateId); return { private: { nextPrivateState: { ...cur, owner: who, votes: (cur?.votes ?? 0) + 1 }, unprovenTx: { id: `${who === 'A' ? 'aa' : 'bb'}${String(++n).padStart(4, '0')}`, ttl: Date.now() + 600_000 } } }; },
      submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }) };
    return createCallGuard(prov, { journal, chain: ch as any, sdk, waitMs: 30, pollMs: 5, onEvent: (e) => evs.push(e), ...(scope !== undefined ? { scope } : {}) });
  };
  const call = { contractAddress: 'c-acct', privateStateId: 'ps1', circuitId: 'vote' };
  // A's call: lands on chain, but the indexer is down while callTx waits, so the save never happens (process "dies").
  const cutA = async (gA: any) => { down = true; await assert.rejects(gA.callTx(call), (e: any) => e.outcome === 'offline'); down = false; };
  for (const [name, a0, b0] of [['same initial state', { votes: 0 }, { votes: 0 }], ['different initial state', { votes: 0, sk: 'A' }, { votes: 0, sk: 'B' }]] as const) {
    // rc3 behaviour, kept as the reproduction: no scope.
    {
      const jr = new MemoryJournalStore(); const sA = mkStore({ ...a0 }), sB = mkStore({ ...b0 });
      await cutA(mk(jr, sA, 'A', undefined));
      const r = await mk(jr, sB, 'B', undefined).reconcile();
      if (name === 'same initial state') { assert.equal(r[0].outcome, 'stored'); assert.equal((await sB.get()).owner, 'A'); assert.equal((await jr.list()).entries.length, 0); }
      else assert.equal(r[0].outcome, 'conflict');
      console.log(`ok I27 repro without scope (${name}): B's reconcile -> ${r[0].outcome}${name === 'same initial state' ? ", A's candidate saved into B's store, A's entry deleted" : ''}`);
    }
    const jr = new MemoryJournalStore(); const sA = mkStore({ ...a0 }), sB = mkStore({ ...b0 }); const evB: any[] = [];
    const gA = mk(jr, sA, 'A', 'acct-A'); const gB = mk(jr, sB, 'B', 'acct-B', evB);
    await cutA(gA);
    const [eA] = (await jr.list()).entries;
    assert.equal(eA.scope, 'acct-A'); assert.equal(eA.key, keyOf('c-acct', 'ps1', 'acct-A')); assert.notEqual(eA.key, keyOf('c-acct', 'ps1'));
    const r = await gB.reconcile();
    assert.equal(r.length, 1); assert.equal(r[0].outcome, 'foreign'); assert.match(r[0].detail, /another account/); assert.equal(r[0].entry?.scope, 'acct-A');
    assert.deepEqual(await sB.get(), b0); assert.deepEqual(await sA.get(), a0); assert.ok(await jr.get(eA.key));
    // B can neither resolve nor (plainly or by force) discard it; nothing changes.
    await assert.rejects(gB.resolve(eA.key, 'drop', { id: eA.id, storedHash: stateHash(b0) }), /another account/); await assert.rejects(gB.resolve(eA.key, 'store', { id: eA.id, storedHash: stateHash(b0) }), /another account/);
    await assert.rejects(gB.discard(eA.key, { id: eA.id }), /another account/);
    await assert.rejects(gB.discard(eA.key, { id: eA.id, force: true, reason: 'x' }), /another account.*allowOtherScope/); // rc5: force alone is refused for another account
    await assert.rejects(gB.discard(eA.key, { id: eA.id, force: true, reason: 'x', allowOtherScope: true }), /use reconcile/); // and then force keeps its rules: a settleable entry is refused
    assert.ok(await jr.get(eA.key)); assert.deepEqual(await sB.get(), b0); assert.equal(evB.filter((e) => e.kind === 'resolved').length, 0);
    assert.deepEqual((await gB.pending()).entries.map((e) => e.scope), ['acct-A']);
    // B's own call on the same contract and private-state id has its own slot (not blocked by A's entry) and stores in B.
    const rb = await gB.callTx(call); assert.equal(rb.status, 'SucceedEntirely'); assert.equal((await sB.get()).owner, 'B'); assert.equal((await sB.get()).votes, 1);
    // Back on account A: its entry is settled into A's store.
    const ra = await gA.reconcile();
    assert.equal(ra.length, 1); assert.equal(ra[0].outcome, 'stored'); assert.equal((await sA.get()).owner, 'A'); assert.equal((await sA.get()).votes, 1);
    assert.equal((await jr.list()).entries.length, 0);
    console.log(`ok I27 with scope (${name}): B's reconcile -> foreign, B's store untouched, A's entry kept; B's resolve/discard refused; B's own call stores in B; A's reconcile -> stored in A`);
  }
  // A guard without scope does not settle a scoped entry either (once scope is passed, keep passing it).
  {
    const jr = new MemoryJournalStore(); const sA = mkStore({ votes: 0 });
    await cutA(mk(jr, sA, 'A', 'acct-A'));
    assert.equal((await mk(jr, mkStore({ votes: 0 }), 'X', undefined).reconcile())[0].outcome, 'foreign');
    assert.equal((await mk(jr, sA, 'A', 'acct-A').reconcile())[0].outcome, 'stored');
    console.log('ok I27 a guard without scope sees a scoped entry as foreign');
  }
  // I29 (Astra 4fbb9c4 counterexample 2): an entry written WITHOUT a scope (rc3, or a guard without scope) is foreign to a
  // scoped guard: its account is unknown. Before 0.1.1 the scoped guard settled it "as before" (so account B saved A's
  // candidate into B's store). Now: foreign, store untouched, entry kept, resolve()/discard() refused, a scoped call on the
  // same pair blocked; the way out is a guard WITHOUT scope on the account that made it, then scoped calls go on.
  {
    const jr = new MemoryJournalStore(); const sA = mkStore({ votes: 0 }); const evS: any[] = [];
    await cutA(mk(jr, sA, 'A', undefined));
    const [legacy] = (await jr.list()).entries; assert.equal(legacy.scope, undefined);
    const gS = mk(jr, sA, 'A', 'acct-A', evS);
    await assert.rejects(gS.callTx(call), /without a scope.*guard WITHOUT scope/);
    const r = await gS.reconcile();
    assert.equal(r.length, 1); assert.equal(r[0].outcome, 'foreign'); assert.match(r[0].detail, /without a scope.*account is unknown.*guard WITHOUT scope/);
    assert.deepEqual(await sA.get(), { votes: 0 }); assert.equal((await jr.get(legacy.key))?.id, legacy.id);
    for (const action of ['store', 'drop', { set: { votes: 7 } }] as const) await assert.rejects(gS.resolve(legacy.key, action as any, { id: legacy.id, storedHash: stateHash({ votes: 0 }) }), /without a scope.*Nothing is changed/);
    await assert.rejects(gS.discard(legacy.key, { id: legacy.id }), /without a scope/);
    await assert.rejects(gS.discard(legacy.key, { id: legacy.id, force: true, reason: 'x' }), /without a scope.*allowOtherScope/);
    assert.deepEqual(await sA.get(), { votes: 0 }); assert.equal((await jr.get(legacy.key))?.id, legacy.id); assert.equal(evS.filter((e) => e.kind === 'resolved').length, 0);
    await assert.rejects(gS.callTx(call), /without a scope/);
    // the way out: the same account, a guard without scope (the earlier setup): stored once
    const r2 = await mk(jr, sA, 'A', undefined).reconcile(); assert.equal(r2.length, 1); assert.equal(r2[0].outcome, 'stored'); assert.equal((await sA.get()).votes, 1);
    assert.equal((await jr.list()).entries.length, 0); assert.deepEqual(await gS.reconcile(), []);
    assert.equal((await gS.callTx(call)).status, 'SucceedEntirely'); assert.equal((await sA.get()).votes, 2);
    console.log('ok I29 upgrade: an unscoped entry is foreign to the scoped guard (store untouched, kept, resolve/discard refused, scoped call blocked); a guard without scope on the same account stores it once, then scoped calls go on');
  }
  // I29: account B's scoped guard opens A's unscoped entry (same and different initial states): B's store unchanged, A's
  // entry kept. With different states rc5 gave conflict and B's resolve('store') put A's candidate (A's secret) into B's store.
  for (const [name, a0, b0] of [['same initial state', { votes: 0 }, { votes: 0 }], ['different initial state', { votes: 0, sk: 'A' }, { votes: 0, sk: 'B' }]] as const) {
    const jr = new MemoryJournalStore(); const sA = mkStore({ ...a0 }), sB = mkStore({ ...b0 });
    await cutA(mk(jr, sA, 'A', undefined));
    const [legacy] = (await jr.list()).entries;
    const gB = mk(jr, sB, 'B', 'acct-B');
    const r = await gB.reconcile(); assert.equal(r[0].outcome, 'foreign');
    await assert.rejects(gB.resolve(legacy.key, 'store', { id: legacy.id, storedHash: stateHash(b0) }), /without a scope/); await assert.rejects(gB.resolve(legacy.key, 'drop', { id: legacy.id, storedHash: stateHash(b0) }), /without a scope/);
    assert.deepEqual(await sB.get(), b0); assert.deepEqual(await sA.get(), a0); assert.equal((await jr.get(legacy.key))?.id, legacy.id);
    const rA = await mk(jr, sA, 'A', undefined).reconcile(); assert.equal(rA[0].outcome, 'stored'); assert.equal((await sA.get()).votes, 1); assert.deepEqual(await sB.get(), b0);
    console.log(`ok I29 B's scoped guard on A's unscoped entry (${name}): foreign, B's store unchanged, resolve refused, entry kept; A's guard without scope stores it in A`);
  }
  // Fable F4 must-fix 1: the legacy check fails closed. An unreadable unscoped entry (e.g. written with another password)
  // or a failing read of it (EIO) blocks the scoped call: nothing reserved, nothing sent. discard(legacy key) lets it go on.
  {
    const jr = new MemoryJournalStore(); const sA = mkStore({ votes: 0 });
    const lk = keyOf('c-acct', 'ps1'); jr.m.set(lk, 'not a journal entry');
    let sent = 0; const gS = mk(jr, sA, 'A', 'acct-A'); const nBefore = n;
    await assert.rejects(gS.callTx(call), (e: any) => e?.name === 'JournalUnreadableError' || /unreadable|cannot be read/i.test(e?.message));
    sent = n - nBefore; assert.equal(sent, 0); assert.equal(jr.m.size, 1); assert.deepEqual(await sA.get(), { votes: 0 });
    assert.equal((await gS.discard(lk))?.action, 'discard');
    assert.equal((await gS.callTx(call)).status, 'SucceedEntirely'); assert.equal((await sA.get()).votes, 1);
    console.log('ok I27 upgrade fail closed: an unreadable unscoped entry blocks a scoped call (0 sent, nothing reserved); discard(legacy key) then the call goes on');
  }
  {
    const jr = new MemoryJournalStore(); const sA = mkStore({ votes: 0 });
    await cutA(mk(jr, sA, 'A', undefined)); // a landed, unsaved unscoped entry
    const lk = keyOf('c-acct', 'ps1'); const og = jr.get.bind(jr); let fail = true;
    jr.get = async (k: string) => { if (fail && k === lk) throw new Error('EIO: i/o error'); return og(k); };
    const gS = mk(jr, sA, 'A', 'acct-A'); const landedBefore = Object.keys(landedAt).length;
    await assert.rejects(gS.callTx(call), /EIO/);
    assert.equal(Object.keys(landedAt).length, landedBefore, 'a scoped call was sent while the legacy read failed');
    assert.equal(jr.m.size, 1); assert.deepEqual(await sA.get(), { votes: 0 });
    fail = false;
    await assert.rejects(gS.callTx(call), /without a scope/);
    assert.equal((await gS.reconcile())[0].outcome, 'foreign'); assert.deepEqual(await sA.get(), { votes: 0 });
    const r = await mk(jr, sA, 'A', undefined).reconcile(); assert.equal(r[0].outcome, 'stored'); assert.equal((await sA.get()).votes, 1);
    assert.equal((await gS.callTx(call)).status, 'SucceedEntirely'); assert.equal((await sA.get()).votes, 2);
    console.log('ok I27 upgrade fail closed: get() of the unscoped entry throws EIO -> scoped call refused (0 sent); once readable it is foreign to the scoped guard (I29) and settled by a guard without scope');
  }
  // Fable F4 recommendation 3: force alone does not remove another account's entry, even one from another network; it
  // takes allowOtherScope: true (with force and reason), then the usual force rules apply. This account's store is untouched.
  {
    const jr = new MemoryJournalStore(); const sA = mkStore({ votes: 0 }); const sB = mkStore({ votes: 0 });
    await cutA(mk(jr, sA, 'A', 'acct-A'));
    const [eA] = (await jr.list()).entries; await jr.put({ ...eA, network: 'g-other' }); // A's healthy entry, from another network
    const evs: any[] = []; const gB = mk(jr, sB, 'B', 'acct-B', evs);
    await assert.rejects(gB.discard(eA.key, { id: eA.id }), /another account/);
    await assert.rejects(gB.discard(eA.key, { id: eA.id, force: true, reason: 'cleanup' }), /another account.*allowOtherScope/);
    assert.equal((await jr.list()).entries.length, 1); assert.equal(evs.filter((e) => e.kind === 'resolved').length, 0);
    const rec = await gB.discard(eA.key, { id: eA.id, force: true, reason: 'A was retired', allowOtherScope: true });
    assert.equal(rec?.action, 'discard'); assert.match(rec!.detail, /another network.*reason: A was retired/);
    assert.equal((await jr.list()).entries.length, 0); assert.deepEqual(await sB.get(), { votes: 0 }); assert.deepEqual(await sA.get(), { votes: 0 });
    console.log("ok I27 force discard of another account's entry: refused without allowOtherScope (even from another network), removed with it; no store touched");
  }
  assert.throws(() => createCallGuard({}, { journal: new MemoryJournalStore(), chain: ch as any, scope: '' }), /scope must be/);
  // Per-call detail from the indexer (fix 4) is shown in the detail text only.
  {
    const jr = new MemoryJournalStore(); const st = mkStore({ votes: 0 });
    const ch2 = { genesis: async () => 'g', observe: async (ids: string[]) => ({ time: new Date(), network: 'g', found: { txId: ids[0], status: 'FailFallible' as const, blockHeight: 3,
      segments: [{ id: 0, success: true }, { id: 1, success: false }], calls: [{ kind: 'ContractCall', address: '0200abcdef0123456789', entryPoint: 'vote' }] } }) };
    const prov: any = { privateStateProvider: st, midnightProvider: { submitTx: async (tx: any) => tx.id } };
    const sdk: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { votes: 1 }, unprovenTx: { id: 'cc01', ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }) };
    const g7 = createCallGuard(prov, { journal: jr, chain: ch2 as any, sdk, waitMs: 20, pollMs: 5 });
    await assert.rejects(g7.callTx(call), (e: any) => e.outcome === 'undecidable' && /\[indexer: segments 0 ok, 1 failed; calls 0200abcdef01…:vote\]$/.test(e.detail));
    assert.deepEqual(await st.get(), { votes: 0 }); assert.equal((await jr.list()).entries.length, 1);
    console.log('ok per-call detail: segments and entry points shown in the detail, decision unchanged (undecidable, kept)');
  }
  // Fable F4 recommendation 2: a custom ChainReader that gives malformed segments / calls: the call is stored and reported
  // 'stored' (callInfo never throws; the malformed parts are left out). Before: stored, entry gone, but reported 'offline'.
  for (const [name, extra] of [['segments [null]', { segments: [null] }], ['calls [{ kind }]', { calls: [{ kind: 'ContractCall' }] }], ["segments 'zzz'", { segments: 'zzz' }],
    ['long', { segments: Array.from({ length: 3000 }, (_, id) => ({ id, success: true })), calls: [{ address: 'a\nb\u202ec', entryPoint: 'vote\u0000\u001b[2J' }, ...Array.from({ length: 3000 }, () => ({ address: 'ff'.repeat(32), entryPoint: 'x'.repeat(5000) }))] }],
    ['mixed', { segments: [null, { id: 1 }, { id: 2, success: true }], calls: [null, { address: 5 }, { address: '0300ff', entryPoint: 7 }] }]] as const) {
    const jr = new MemoryJournalStore(); const st = mkStore({ votes: 0 }); const evs: any[] = [];
    const ch3 = { genesis: async () => 'g', observe: async (ids: string[]) => ({ time: new Date(), network: 'g', found: { txId: ids[0], status: 'SucceedEntirely' as const, blockHeight: 3, ...extra } as any }) };
    const prov: any = { privateStateProvider: st, midnightProvider: { submitTx: async (tx: any) => tx.id } };
    const sdk: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { votes: 1 }, unprovenTx: { id: 'cd01', ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }) };
    const g8 = createCallGuard(prov, { journal: jr, chain: ch3 as any, sdk, waitMs: 20, pollMs: 5, onEvent: (e) => evs.push(e) });
    const r = await g8.callTx(call); assert.equal(r.status, 'SucceedEntirely');
    assert.deepEqual(await st.get(), { votes: 1 }); assert.equal((await jr.list()).entries.length, 0);
    const ev = evs.find((e) => e.kind === 'settled'); assert.equal(ev.outcome, 'stored');
    if (name === 'mixed') assert.match(ev.detail, /\[indexer: segments 2 ok; calls 0300ff \(ContractAction\)\]$/);
    else if (name === 'long') { assert.ok(ev.detail.length < 900, `${ev.detail.length}`); assert.match(ev.detail, /7 ok, 2992 more; calls a b c:vote \[2J, /); assert.doesNotMatch(ev.detail, /[\p{Cc}\u202e]/u); }
    else assert.doesNotMatch(ev.detail, /\[indexer/);
  }
  console.log('ok per-call detail from a custom ChainReader with malformed segments / calls: stored and reported stored (malformed parts left out; thousands of them, or control characters, cut to a line)');
}

// I28 (Astra 4fbb9c4 counterexample 1): ONE private-state store object that follows the wallet's current account (the
// shape of test/browser/page.ts before 0.1.1). A submits, the wallet switches to B while callTx waits for the block.
// Assertions on per-account values and journal counts, never on the outcome string alone (Fable 4fbb9c4 section 1).
{
  const W = { acct: 'A', stores: { A: { votes: 0 }, B: { votes: 0 } } as Record<string, any>, landed: {} as Record<string, number>, sent: 0, n: 0,
    onObserve: null as null | (() => void), onSet: null as null | (() => void), nowThrows: false };
  const follow = { get: async () => W.stores[W.acct], set: async (_k: string, x: any) => { W.onSet?.(); W.stores[W.acct] = x; } };
  const ch = { genesis: async () => 'g', observe: async (ids: string[]) => { W.onObserve?.(); const id = ids.find((x) => W.landed[x]);
    return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely' as const, blockHeight: W.landed[id] } : null }; } };
  const mkF = (journal: MemoryJournalStore, withNow: boolean, build?: () => void) => {
    const prov: any = { privateStateProvider: follow, midnightProvider: { submitTx: async (tx: any) => { W.sent++; W.landed[tx.id] = ++W.n; return tx.id; } } };
    const sdk: any = { createUnprovenCallTx: async (_p: any, o: any) => { const cur = await follow.get(); build?.(); return { private: { nextPrivateState: { ...cur, votes: cur.votes + 1 }, unprovenTx: { id: `ab${String(++W.n).padStart(4, '0')}`, ttl: Date.now() + 600_000 } } }; },
      submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }) };
    return createCallGuard(prov, { journal, chain: ch as any, sdk, waitMs: 30, pollMs: 5, scope: 'acct-A', ...(withNow ? { scopeNow: async () => { if (W.nowThrows) throw new Error('wallet not connected'); return `acct-${W.acct}`; } } : {}) });
  };
  const reset = () => { W.acct = 'A'; W.stores = { A: { votes: 0 }, B: { votes: 0 } }; W.onObserve = null; W.onSet = null; W.nowThrows = false; W.sent = 0; };
  const call = { contractAddress: 'c-follow', privateStateId: 'ps1', circuitId: 'vote' };
  const switchOnFirstObserve = () => { W.onObserve = () => { W.acct = 'B'; W.onObserve = null; }; };
  // (가) no scopeNow: the 0.1.0 behaviour, kept as the reproduction (A=0, B=1, journal 0).
  {
    reset(); const jr = new MemoryJournalStore(); switchOnFirstObserve();
    const r = await mkF(jr, false).callTx(call); assert.equal(r.status, 'SucceedEntirely');
    assert.deepEqual([W.stores.A.votes, W.stores.B.votes, (await jr.list()).entries.length], [0, 1, 0]);
    console.log("ok I28 (가) repro without scopeNow: a following store + switch while waiting -> 'stored' but A=0, B=1, journal 0 (why scopeNow or bound providers are needed)");
  }
  // (나) the same store with scopeNow: CallNotStoredError(foreign), A=0, B=0, entry kept; back on A: reconcile stores once, then [].
  {
    reset(); const jr = new MemoryJournalStore(); switchOnFirstObserve(); const g = mkF(jr, true);
    await assert.rejects(g.callTx(call), (e: any) => e instanceof CallNotStoredError && e.outcome === 'foreign' && /current account \(acct-B\).*I28/.test(e.detail));
    assert.deepEqual([W.stores.A.votes, W.stores.B.votes, (await jr.list()).entries.length], [0, 0, 1]);
    assert.equal((await g.reconcile())[0].outcome, 'foreign'); assert.deepEqual([W.stores.A.votes, W.stores.B.votes], [0, 0]); // still B: nothing read or written
    W.acct = 'A';
    const r = await g.reconcile(); assert.equal(r.length, 1); assert.equal(r[0].outcome, 'stored');
    assert.deepEqual([W.stores.A.votes, W.stores.B.votes, (await jr.list()).entries.length], [1, 0, 0]);
    assert.deepEqual(await g.reconcile(), []); assert.equal(W.stores.A.votes, 1);
    console.log('ok I28 (나) scopeNow + switch while waiting: CallNotStoredError(foreign), A=0 B=0, entry kept; back on A reconcile -> A=1 once, then []');
  }
  // (다) the account switches INSIDE set (before the value lands): InvariantError('I28'), A's entry kept (A loses nothing;
  //      B's store got A's candidate: the documented gap between the check and the write, a human fixes B).
  {
    reset(); const jr = new MemoryJournalStore(); const g = mkF(jr, true); W.onSet = () => { W.acct = 'B'; W.onSet = null; };
    await assert.rejects(g.callTx(call), (e: any) => e instanceof InvariantError && e.id === 'I28');
    assert.deepEqual([W.stores.A.votes, W.stores.B.votes, (await jr.list()).entries.length], [0, 1, 1]);
    W.acct = 'A'; assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.deepEqual([W.stores.A.votes, (await jr.list()).entries.length], [1, 0]);
    console.log("ok I28 (다) account switches inside set: InvariantError('I28'), A's entry kept (no loss for A), back on A it is stored once");
  }
  // (라) callTx while another account is current: refused before anything is reserved; nothing sent, nothing journaled.
  {
    reset(); const jr = new MemoryJournalStore(); W.acct = 'B';
    await assert.rejects(mkF(jr, true).callTx(call), /current account \(acct-B\).*not sent/);
    assert.equal(W.sent, 0); assert.equal(jr.m.size, 0); assert.deepEqual([W.stores.A.votes, W.stores.B.votes], [0, 0]);
    // ... and a switch while building: not submitted, the reservation dropped
    W.acct = 'A'; await assert.rejects(mkF(jr, true, () => { W.acct = 'B'; }).callTx(call), /current account \(acct-B\).*not submitted/);
    assert.equal(W.sent, 0); assert.equal(jr.m.size, 0);
    console.log('ok I28 (라) callTx with another account current: refused, 0 sent, journal empty; a switch during build: not submitted, slot freed');
  }
  // (마) scopeNow throws while settling: offline, entry kept, nothing written; once it answers, reconcile stores it.
  {
    reset(); const jr = new MemoryJournalStore(); W.onObserve = () => { W.nowThrows = true; W.onObserve = null; }; const g = mkF(jr, true);
    await assert.rejects(g.callTx(call), (e: any) => e instanceof CallNotStoredError && e.outcome === 'offline' && /scopeNow threw: wallet not connected/.test(e.detail));
    assert.deepEqual([W.stores.A.votes, (await jr.list()).entries.length], [0, 1]);
    W.nowThrows = false; assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.deepEqual([W.stores.A.votes, (await jr.list()).entries.length], [1, 0]);
    console.log('ok I28 (마) scopeNow throws while settling: offline, entry kept, nothing written; then reconcile stores it');
  }
  // (바) FABLE-81654d1 I28-1b: the store is bound to A, but the submitter (midnightProvider: wallet, node connection)
  //      follows the wallet's current account, and the wallet switches to B WHILE PROVING (tens of seconds: the likeliest
  //      moment). Without scopeNow (kept as the reproduction): A's call goes out with B as the submitter (B pays for a tx
  //      it never asked for), 'stored' into A. With scopeNow: the look inside the wrapped submitTx, next to held(), sees
  //      B -> NotSentError (wasNotSent), node never called, the reservation dropped; a scopeNow that throws there: the same.
  {
    const run = async (opts: { scopeNow?: () => string; during: () => void }) => {
      reset(); const jr = new MemoryJournalStore(); let by: string | null = null; let built: string | null = null; let sent = 0;
      const pinnedA = { get: async () => W.stores.A, set: async (_k: string, x: any) => { W.stores.A = x; } };
      const prov: any = { privateStateProvider: pinnedA, midnightProvider: { submitTx: async (tx: any) => { sent++; by = W.acct; W.landed[tx.id] = ++W.n; return tx.id; } } };
      const sdk: any = { createUnprovenCallTx: async () => { const cur = await pinnedA.get(); built = W.acct; opts.during(); // proving
          return { private: { nextPrivateState: { ...cur, votes: cur.votes + 1 }, unprovenTx: { id: `ab${String(++W.n).padStart(4, '0')}`, ttl: Date.now() + 600_000 } } }; },
        submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }) };
      const g = createCallGuard(prov, { journal: jr, chain: ch as any, sdk, waitMs: 30, pollMs: 5, scope: 'acct-A', ...(opts.scopeNow ? { scopeNow: opts.scopeNow } : {}) });
      const r = await g.callTx(call).then((v) => ({ v }), (e) => ({ e }));
      return { r: r as { v?: any; e?: any }, by, built, sent, journal: jr.m.size };
    };
    const neg = await run({ during: () => { W.acct = 'B'; } });
    assert.equal(neg.r.v?.status, 'SucceedEntirely'); assert.deepEqual([neg.built, neg.by, neg.sent, W.stores.A.votes, W.stores.B.votes, neg.journal], ['A', 'B', 1, 1, 0, 0]);
    const pos = await run({ scopeNow: () => `acct-${W.acct}`, during: () => { W.acct = 'B'; } });
    assert.ok(wasNotSent(pos.r.e), String(pos.r.e)); assert.match(pos.r.e.message, /current account \(acct-B\).*right before submitting.*not submitted/);
    assert.deepEqual([pos.built, pos.by, pos.sent, W.stores.A.votes, W.stores.B.votes, pos.journal], ['A', null, 0, 0, 0, 0]);
    let throwing = false;
    const thr = await run({ scopeNow: () => { if (throwing) throw new Error('wallet locked'); return `acct-${W.acct}`; }, during: () => { throwing = true; } });
    assert.ok(wasNotSent(thr.r.e), String(thr.r.e)); assert.match(thr.r.e.message, /scopeNow threw: wallet locked.*not submitted/);
    assert.deepEqual([thr.by, thr.sent, W.stores.A.votes, thr.journal], [null, 0, 0, 0]);
    console.log('ok I28-1b (바) switch while proving, submitter following the wallet: without scopeNow built for A, submitted by B, stored in A (repro); with scopeNow NotSentError (wasNotSent), 0 sent, journal 0; scopeNow throwing there: the same');
  }
  // The switch lands between the guard's read of the store and its write (scopeNow, asked right after the read, still says A
  // and then the wallet moves to B): the look right before the write sees B -> foreign, nothing written anywhere.
  {
    reset(); const jr = new MemoryJournalStore(); W.onObserve = () => { W.nowThrows = true; W.onObserve = null; };
    await assert.rejects(mkF(jr, true).callTx(call), (e: any) => e.outcome === 'offline'); W.nowThrows = false; // a landed, unsaved entry of A
    let read = false; const realGet = follow.get; follow.get = async () => { read = true; return realGet(); };
    const g = createCallGuard({ privateStateProvider: follow }, { journal: jr, chain: ch as any, sdk: {} as any, scope: 'acct-A',
      scopeNow: async () => { const a = W.acct; if (read) { W.acct = 'B'; read = false; } return `acct-${a}`; } });
    const r = await g.reconcile(); follow.get = realGet;
    assert.equal(r[0].outcome, 'foreign'); assert.deepEqual([W.stores.A.votes, W.stores.B.votes, (await jr.list()).entries.length], [0, 0, 1]);
    W.acct = 'A'; assert.equal((await g.reconcile())[0].outcome, 'stored'); assert.equal(W.stores.A.votes, 1);
    console.log('ok I28 switch between the read and the write: the look right before ps.set sees the other account -> foreign, nothing written; back on A stored once');
  }
  assert.throws(() => createCallGuard({}, { journal: new MemoryJournalStore(), chain: ch as any, scopeNow: () => 'x' }), /scopeNow needs scope/);
  console.log('ok I28 scopeNow without scope: refused at creation');
}

// B8 / I37: entries carry the ledger era they were built for (absent: written by 0.1.1-rc1 or earlier, read as 'v9').
// A guard whose SDK reads another era (sdk.era) never drops a submitted entry of another era on an empty answer or on
// FailEntirely past TTL + margin: undecidable, kept, nothing written (CONTRACTS scene 18 ledger-era-mismatch). A landing
// it shows is settled as always (stored / conflict). The way out is discard(key, { id, force: true, reason }).
{
  const { checkTransition } = await import('../src/core/invariants.ts');
  const { eraOf, LEDGER_ERA, UNMARKED_ERA } = await import('../src/index.ts');
  const jr = new MemoryJournalStore(); const evs: any[] = [];
  const mk = (era?: string) => createCallGuard(providers, { journal: jr, chain: fakeChain(() => chainNow) as any, sdk: (era ? { era } : {}) as any, onEvent: (e) => evs.push(e) });
  const ent = (ps: string, tx: string, over: any = {}) => { store.set(ps, v1); return { key: keyOf('c1', ps), id: ps, contractAddress: 'c1', privateStateId: ps, circuitId: 'deposit', phase: 'submitted', owner: DEAD,
    prevHash: stateHash(v1), nextHash: stateHash(v2), nextPrivateState: v2, txIds: [tx], ttl: t('13:00'), network: genesis, createdAt: t('11:59'), updatedAt: new Date().toISOString(), ...over } as any; };
  assert.deepEqual([LEDGER_ERA, UNMARKED_ERA, eraOf({}), eraOf({ era: 'v10' })], ['v9', 'v9', 'v9', 'v10']);
  const v10 = mk('v10'); const v9 = mk();
  chainNow = new Date(t('14:00')); // past TTL + margin for every entry below
  // an old (unmarked) entry, never landed: a v10 guard keeps it (undecidable), a v9 guard drops it as before
  await jr.put(ent('era-empty', 'ea01'));
  let r = await v10.reconcile();
  assert.deepEqual(r.map((x) => [x.entry?.id, x.outcome, x.journal]), [['era-empty', 'undecidable', 'kept']]); assert.match(r[0].detail, /ledger era v9, this guard reads era v10.*\(I37\)/);
  assert.equal(r[0].storedHash, stateHash(v1)); assert.deepEqual([store.get('era-empty'), jr.m.size], [v1, 1]);
  // FailEntirely past TTL + margin: also kept across eras
  await jr.put(ent('era-fail', 'ea02')); chain.set('ea02', { status: 'FailEntirely', blockHeight: 20 });
  r = await v10.reconcile(); assert.deepEqual(r.map((x) => x.outcome).sort(), ['undecidable', 'undecidable']); assert.equal(jr.m.size, 2);
  // the resolve path is not opened by it (the chain does not show a landing): resolve refuses, nothing changes
  await assert.rejects(v10.resolve(keyOf('c1', 'era-empty'), 'drop', { id: 'era-empty', storedHash: r.find((x) => x.entry?.id === 'era-empty')!.storedHash! }));
  // a landing is settled across eras: stored (and conflict over a changed state)
  await jr.put(ent('era-landed', 'ea03', { era: 'v9' })); chain.set('ea03', { status: 'SucceedEntirely', blockHeight: 21 });
  await jr.put(ent('era-changed', 'ea04')); chain.set('ea04', { status: 'SucceedEntirely', blockHeight: 22 }); store.set('era-changed', { v: 9n });
  r = await v10.reconcile(); const by = Object.fromEntries(r.map((x) => [x.entry?.id, x.outcome]));
  assert.deepEqual([by['era-landed'], by['era-changed'], store.get('era-landed')], ['stored', 'conflict', v2]);
  // a pre-submit entry of another era (never sent) with a dead owner is dropped as always: nothing could land
  await jr.put({ ...ent('era-pre', 'x'), phase: 'built', txIds: undefined, ttl: undefined });
  r = await v10.reconcile(); assert.equal(r.find((x) => x.entry?.id === 'era-pre')?.outcome, 'dropped');
  // the same era: dropped as before (backward compatible)
  r = await v9.reconcile(); const by9 = Object.fromEntries(r.map((x) => [x.entry?.id, x.outcome]));
  assert.deepEqual([by9['era-empty'], by9['era-fail']], ['dropped', 'dropped']);
  console.log('ok B8/I37 a v10 guard: unmarked (v9) entries never dropped on empty / FailEntirely past TTL + margin (undecidable, kept, nothing written); landings still stored / conflict; pre-submit dropped; a v9 guard drops them as before');
  // way out: force discard (chain asked, not landed); a plain discard names I37
  await jr.put(ent('era-force', 'ea06', { era: 'v9' }));
  await assert.rejects(v10.discard(keyOf('c1', 'era-force'), { id: 'era-force' }), /ledger era v9, this guard reads era v10.*force: true/);
  const d = await v10.discard(keyOf('c1', 'era-force'), { id: 'era-force', force: true, reason: 'checked on the v9 explorer: never landed' });
  assert.equal(d?.action, 'force-discard'); assert.equal(await jr.get(keyOf('c1', 'era-force')), null);
  // force refuses a landed tx (resolve's), as for any entry
  await jr.put(ent('era-force2', 'ea07')); chain.set('ea07', { status: 'FailFallible', blockHeight: 23 });
  await assert.rejects(v10.discard(keyOf('c1', 'era-force2'), { id: 'era-force2', force: true, reason: 'x' }), /landed/);
  for (const k of ['era-changed', 'era-force2']) await jr.remove(keyOf('c1', k));
  console.log('ok B8/I37 way out: discard(key, { id, force: true, reason }) after the chain shows no landing; refused for a landed tx; plain discard names I37');
  // the era is written on every new entry (callTx / open) and never changes afterwards (I13)
  const base = ent('era-tr', 'ab'); 
  assert.throws(() => checkTransition({ ...base, era: 'v9' }, { ...base, era: 'v10' }), (e: any) => e instanceof InvariantError && e.id === 'I13');
  assert.throws(() => checkTransition(base, { ...base, era: 'v10' }), (e: any) => e instanceof InvariantError && e.id === 'I13', 'unmarked (v9) -> v10');
  checkTransition(base, { ...base, era: 'v9' }); checkTransition({ ...base, era: 'v9' }, base);
  chainNow = new Date(t('12:00'));
  console.log('ok B8 I13: the era of an entry never changes (unmarked reads as v9: unmarked -> v10 refused, unmarked <-> v9 allowed)');
}

// ───────────── I14 / B1 (devnet adversarial E2E 2026-12-21): a re-created network with the same genesis ─────────────
// A local devnet `down` + `up` (CFG_PRESET=dev) keeps genesis 9bfc84eb…cd9c. Was: an old-chain entry that had landed was
// read as "empty past TTL + margin" on the new chain and dropped with its candidate. Now block 1 (made when a chain
// starts, so per instance) is recorded on each entry (origin) and read with every answer, through indexerChain itself.
{
  const { indexerChain } = await import('../src/chain/indexer.ts');
  const { otherOrigin, decide } = await import('../src/core/decide.ts');
  const { PendingCallError } = await import('../src/index.ts');
  const G = '9bfc84eb42031c2406bb0eda8d3a397a4f81744b7124337a267205784b45cd9c', GT = Date.parse('2025-08-05T12:00:00Z'), BLOCK = 6000;
  // One fake v4 indexer over a chain instance: block 0 = genesis (fixed), block h >= 1 made at start + (h - 1) * 6 s.
  const W = { inst: 'a1', start: Date.parse('2026-12-21T11:51:12.001Z'), now: Date.parse('2026-12-21T12:17:00Z'), txs: new Map<string, { inst: string; status: string; h: number }>(), noB1: false, reqs: [] as string[] };
  const head = () => (W.now < W.start ? 0 : Math.floor((W.now - W.start) / BLOCK) + 1);
  const hashAt = (h: number) => (h === 0 ? G : `${W.inst}${h.toString(16).padStart(8, '0')}`.padEnd(64, 'f'));
  const blk = (h: number, sel: string) => (h > head() ? null : { ...(/height/.test(sel) ? { height: h } : {}), ...(/hash/.test(sel) ? { hash: hashAt(h) } : {}), ...(/timestamp/.test(sel) ? { timestamp: h === 0 ? GT : W.start + (h - 1) * BLOCK } : {}) });
  const fetchImpl = async (_u: string, init: { body: string }) => {
    const { query: q, variables: v } = JSON.parse(init.body); W.reqs.push(q);
    const data: Record<string, unknown> = {};
    if (/^\{ block \{/.test(q)) data.block = blk(head(), 'height timestamp hash');
    else if (/\bn0: block/.test(q)) for (const [, k, x] of q.matchAll(/(n\d+): block\(offset: \{ height: (\d+) \}\)/g)) { const b = blk(Number(x), 'timestamp'); data[k] = b && { ...b, transactions: [...W.txs].filter(([, r]) => r.inst === W.inst && r.h === Number(x)).map(([id, r]) => ({ identifiers: [id], transactionResult: { status: r.status } })) }; } // I250
    else if (!q.includes('head:')) data.block = blk(0, 'hash');
    else {
      data.head = { height: head() }; data.at = blk(Number(/at: block\(offset: \{ height: (\d+) \}\)/.exec(q)![1]), 'hash'); data.g = blk(0, 'hash');
      for (const [k, id] of Object.entries(v ?? {})) { const r = W.txs.get(String(id)); data[`t${k.slice(1)}`] = r && r.inst === W.inst && r.h <= head() ? [{ block: { height: r.h }, transactionResult: { status: r.status, segments: null }, contractActions: [] }] : []; }
    }
    if (q.includes('b1: block(offset: { height: 1 })') && !W.noB1) data.b1 = blk(1, 'hash timestamp');
    return { ok: true, status: 200, json: async () => ({ data }) };
  };
  const reader = indexerChain('http://fake-indexer', 1000, fetchImpl as any);
  // the reader: block 1 comes with each answer and with identity() (one request, starting like genesis())
  let a = await reader.observe(['ab01']);
  assert.equal(a.network, G); assert.equal(a.origin?.hash, hashAt(1)); assert.equal(a.origin?.time.toISOString(), '2026-12-21T11:51:12.001Z');
  const id0 = await reader.identity!(); assert.equal(id0.network, G); assert.equal(id0.origin?.hash, hashAt(1)); assert.match(W.reqs.at(-1)!, /^\{ block\(offset: \{ height: 0 \}\) \{ hash \} b1:/);
  W.noB1 = true; a = await reader.observe(['ab01']); assert.equal('origin' in a, false, 'an indexer that leaves b1 out: no origin'); assert.equal('origin' in await reader.identity!(), false); W.noB1 = false;
  { const s0 = W.start; W.start = W.now + 60_000; assert.equal((await reader.identity!()).origin, null, 'no block 1 yet'); assert.equal((await reader.observe(['ab01'])).origin, null); W.start = s0; }
  console.log('ok I14 indexerChain reads block 1 (hash, time) in R2 and in identity() (one request); absent -> no origin, chain at height 0 -> null');

  // the guard: an entry records the instance; on a re-created chain (same genesis) it is foreign, never dropped
  let st: any = { v: 1n }; let submits = 0; let nextTx = 0x10;
  const prov: any = { privateStateProvider: { get: async () => st, set: async (_k: string, x: any) => { st = x; } },
    midnightProvider: { submitTx: async (f: any) => { submits++; if (f.land) W.txs.set(f.id, { inst: W.inst, status: 'SUCCESS', h: head() }); return f.id; } } };
  let land = true;
  const sdk: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { v: st.v + 1n }, unprovenTx: { id: `ab${(nextTx++).toString(16)}`, ttl: W.now + 600_000, land } } }),
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) };
  const jr = new MemoryJournalStore();
  const gi = createCallGuard(prov, { journal: jr, sdk, chain: reader, waitMs: 5, pollMs: 1, ttlMarginMs: 120_000 });
  const K = keyOf('ci', 'psi');
  const call = () => gi.callTx({ contractAddress: 'ci', privateStateId: 'psi', circuitId: 'vote' } as any);
  // 1. a call that is handed over (its wallet forwards it later); the app process dies before it lands: pending, origin = block 1
  land = false;
  const e1: any = await call().then(() => null, (x) => x);
  assert.ok(e1 instanceof CallNotStoredError && e1.outcome === 'pending', String(e1)); assert.equal(e1.entry.origin, hashAt(1), 'the entry names its chain instance');
  const ent1 = (await jr.get(K))!; assert.equal(ent1.origin, hashAt(1)); assert.equal(ent1.network, G);
  W.txs.set(ent1.txIds![0], { inst: W.inst, status: 'SUCCESS', h: head() }); // it landed on the OLD chain
  // 2. compose down + up: the same genesis, a new block 1 (made now); chain time passes the entry's TTL + margin
  const oldB1 = hashAt(1); W.inst = 'b2'; W.start = W.now + 13_000; W.now = Date.parse(ent1.ttl!) + 121_000 + 60_000; const b2start = W.start;
  assert.equal((await reader.observe(['ab01'])).network, G, 'same genesis'); assert.notEqual((await reader.observe(['ab01'])).origin?.hash, oldB1, 'another block 1');
  let rs = await gi.reconcile(); assert.equal(rs.length, 1);
  assert.equal(rs[0].outcome, 'foreign', `${rs[0].outcome}: ${rs[0].detail}`); assert.match(rs[0].detail, /another instance of this network.*re-created/); assert.equal(rs[0].journal, 'kept');
  assert.equal((await jr.get(K))?.nextPrivateState !== undefined, true, 'the candidate of the call that landed on the old chain is kept');
  await assert.rejects(call(), (e: any) => e instanceof PendingCallError && wasNotSent(e)); assert.equal(submits, 1, 'nothing sent on the new chain');
  // the way out: discard(key, { id }) as for another network
  const dr = await gi.discard(K, { id: ent1.id, reason: 'devnet re-created' }); assert.equal(dr?.action, 'discard'); assert.match(dr!.detail, /re-created network; reason: devnet re-created/); assert.equal(await jr.get(K), null);
  console.log('ok I14/B1 re-created chain with the same genesis: an entry made on the old instance is foreign past TTL + margin (kept, never dropped), the next call is refused, discard({ id }) removes it');
  // 3. re-created BEFORE the entry's TTL: still foreign (its block 1 differs), never pending-then-dropped
  land = false; const e3: any = await call().then(() => null, (x) => x); assert.equal(e3?.outcome, 'pending', String(e3));
  const ent3 = (await jr.get(K))!; assert.equal(ent3.origin, hashAt(1)); const t3 = W.now;
  W.inst = 'c3'; W.start = W.now + 5_000; W.now += 20_000;
  rs = await gi.reconcile(); assert.equal(rs[0].outcome, 'foreign', rs[0].detail);
  W.now = Date.parse(ent3.ttl!) + 200_000; rs = await gi.reconcile(); assert.equal(rs[0].outcome, 'foreign', rs[0].detail); assert.ok(await jr.get(K));
  await assert.rejects(gi.resolve(K, 'drop', { id: ent3.id, storedHash: stateHash(st) }), /another instance of this network/);
  // the same entry on its own instance is settled as always (it landed there: stored)
  W.inst = 'b2'; W.start = b2start; W.txs.set(ent3.txIds![0], { inst: 'b2', status: 'SUCCESS', h: Math.floor((t3 - b2start) / BLOCK) + 2 });
  const v3 = st.v; rs = await gi.reconcile(); assert.equal(rs[0].outcome, 'stored', rs[0].detail); assert.equal(st.v, v3 + 1n); assert.equal(await jr.get(K), null);
  console.log('ok I14/B1 re-created before the TTL: foreign at once and after TTL + margin (kept, resolve refused); back on its own instance it is stored');
  // 4. an answer without block 1 for an entry that names one: no answer (offline), never dropped
  land = false; W.inst = 'd4'; W.start = W.now - 60_000; const e4: any = await call().then(() => null, (x) => x); assert.equal(e4?.outcome, 'pending');
  W.noB1 = true; W.now = Date.parse((await jr.get(K))!.ttl!) + 200_000;
  rs = await gi.reconcile(); assert.equal(rs[0].outcome, 'offline', rs[0].detail); assert.match(rs[0].detail, /no block 1/); assert.ok(await jr.get(K));
  W.noB1 = false;
  { // the same chain, its indexer re-syncing from block 0 (or a network re-created a moment ago): no block 1 YET is no
    // proof of another instance (was: foreign, and discard() removed it; found by the model, invariants.prop.ts)
    const s0 = W.start; W.start = W.now + 600_000; const id4 = (await jr.get(K))!.id;
    rs = await gi.reconcile(); assert.equal(rs[0].outcome, 'offline', rs[0].detail); assert.match(rs[0].detail, /no block 1 yet/);
    await assert.rejects(gi.discard(K, { id: id4 }), /cannot tell which instance of the network/);
    await assert.rejects(gi.discard(K, { id: id4, force: true, reason: 'x' }), /cannot tell which instance of the network/);
    assert.equal((await jr.get(K))?.id, id4, 'kept'); W.start = s0;
  }
  rs = await gi.reconcile(); assert.deepEqual([rs[0].outcome, rs[0].reason], ['dropped', 'expired'], 'on its own instance: dropped past TTL + margin as always');
  console.log('ok I14 an answer without block 1 for an entry that names one (not given, or none yet: an indexer re-syncing): offline (kept, discard refused); on its own instance: dropped past TTL + margin as before');
  // 5. upgrade: an entry written WITHOUT origin (0.1.1-rc1 and earlier). Chain began after its TTL + margin -> foreign;
  //    began before it (re-created within the TTL: the residual of I14) -> settled as before.
  const legacy = (id: string, tx: string, ttl: number) => ({ key: K, id, contractAddress: 'ci', privateStateId: 'psi', circuitId: 'vote', phase: 'submitted', owner: DEAD,
    prevHash: stateHash(st), nextHash: stateHash({ v: 99n }), nextPrivateState: { v: 99n }, txIds: [tx], ttl: new Date(ttl).toISOString(), network: G, era: 'v9', createdAt: t('10:00'), updatedAt: t('10:00') } as any);
  W.inst = 'e5'; W.start = W.now; W.now += 60_000;
  await jr.put(legacy('old-1', 'ab77', W.start - 200_000)); // TTL + 120 s margin before block 1
  rs = await gi.reconcile(); assert.equal(rs[0].outcome, 'foreign', rs[0].detail); assert.match(rs[0].detail, /written before this chain began/);
  const dl = await gi.discard(K, { id: 'old-1' }); assert.equal(dl?.action, 'discard');
  W.now = W.start + 120_000; await jr.put(legacy('old-2', 'ab78', W.start - 60_000)); // TTL before block 1, but within the margin: not proof
  rs = await gi.reconcile(); assert.equal(rs[0].outcome, 'dropped', `residual: ${rs[0].detail}`);
  await jr.put(legacy('old-3', 'ab79', W.now + 600_000)); rs = await gi.reconcile(); assert.equal(rs[0].outcome, 'pending', 'an old entry on its own chain: as before');
  await jr.remove(K, 'old-3');
  console.log('ok I14 upgrade: an entry without origin is foreign when the chain began after its TTL + margin (discard removes it); within it, settled as before (residual)');
  // 6. pure: decide / otherOrigin
  const facts: any = { phase: 'submitted', txIds: ['ab'], ttl: '2026-12-21T12:00:00.000Z', network: G, origin: 'o1' };
  const obs = (origin: any): any => ({ pre: false, chain: { ok: true, answer: { time: new Date('2026-12-21T13:00:00Z'), found: null, network: G, ...(origin === 'absent' ? {} : { origin }) }, network: G } });
  assert.equal(decide(facts, obs({ hash: 'o1', time: new Date(0) }), 120_000).outcome, 'dropped');
  assert.equal(decide(facts, obs({ hash: 'o2', time: new Date(0) }), 120_000).outcome, 'foreign');
  assert.equal(decide(facts, obs(null), 120_000).outcome, 'offline');
  assert.equal(decide(facts, obs('absent'), 120_000).outcome, 'offline');
  assert.equal(otherOrigin({ ttl: facts.ttl }, undefined, 0), null); assert.equal(otherOrigin(facts, null, 0), null);
  console.log('ok I14 decide(): same block 1 -> as before; another -> foreign; none yet / not given -> offline');
}
