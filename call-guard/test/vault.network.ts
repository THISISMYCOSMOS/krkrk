// ACCEPTANCE-RC3 #9 (F9): a store made on another network. open() / create() / join() refuse with VaultNetworkError
// (storedNetwork, currentNetwork) before anything is sent; nothing is written or deleted; plain reads still work. The
// identity is networkId + genesis (block 0) + block 1 (the chain instance, I14: a re-created devnet keeps its networkId and
// its genesis). Migration of stores written by older versions: a header with no network, with no chain instance, or no
// header at all opens, learns what is missing once, and keeps every state.
//   node test/vault.network.ts
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { META, VaultNetworkError, VaultForeignNetworkError, VaultStateMissingError, type Vault } from '../vault/index.ts';
import { fromVault, exportBackup, inspectBackup, importBackup } from '../portable/index.ts';
import { openFile, sealPayload } from '../portable/inner.ts';
import { MemoryJournalStore, createCallGuard, wasNotSent } from '../src/index.ts';
import { startCallGuard, StartError } from '../start/index.ts';
import { SAY } from '../start/advice.ts';
import { nodeLiveness } from '../src/index.ts';
import { memoryLocks } from '../vault/index.ts';
import { env, open, bare, rawRows, check, summary, ADDR_A, G1, G2, PW, type Env } from './vault.helpers.ts';
import { ADDR, PSID, COIN, memoryWorld, edit, fakeChain as startChain, fakeProviders, fakeSdk, fakeFind } from './start.fixture.ts';

const B1 = '11'.repeat(32), B1b = '22'.repeat(32);
const BORN = Date.parse('2026-12-20T00:00:00Z'), REBORN = Date.parse('2026-12-21T00:00:00Z');
/** A chain whose reader also gives block 1 (identity(), as indexerChain does). g / origin / offline can change. */
function chainWith(e: Env, origin: string | null = B1) {
  const c: any = e.chain; c.origin = origin; c.reads = 0;
  c.identity = async () => { c.reads++; if (c.offline) throw new Error('offline'); return { network: c.g, origin: c.origin ? { hash: c.origin, time: new Date(BORN) } : null }; };
  return c as { g: string; origin: string | null; offline: boolean; reads: number; identity: unknown };
}
const header = (e: Env) => bare(e).forContract(META).get('cg~vault') as Promise<any>;
/** Rewrites the header the way an older version left it. */
const asOlder = async (e: Env, f: (h: any) => any) => { const m = bare(e).forContract(META); await m.set('cg~vault', f(await m.get('cg~vault'))); };
const unchanged = async (e: Env, f: () => Promise<unknown>) => {
  const a = await rawRows(e); await f(); const b = await rawRows(e);
  assert.deepEqual([...b.entries()].sort(), [...a.entries()].sort(), 'not one raw row changed');
};
const refused = async (p: Promise<unknown>, stored: object, current: object) => {
  const err: any = await p.then(() => null, (x) => x);
  assert.ok(err instanceof VaultNetworkError, `VaultNetworkError, got ${err === null ? 'no error' : err}`);
  assert.equal(err.name, 'VaultNetworkError'); assert.equal(err.code, 'CALL_GUARD_VAULT_FOREIGN_NETWORK');
  assert.deepEqual(err.storedNetwork, stored); assert.deepEqual(err.currentNetwork, current);
  assert.ok(err instanceof VaultForeignNetworkError, 'the name up to rc3 is the same class');
  assert.deepEqual([err.recorded, err.current], [stored, current], 'the field names up to rc3 still read');
};
const seeded = async (origin: string | null = B1) => {
  const e = env(); const c = chainWith(e, origin); const v = await open(e);
  await v.create(ADDR_A, 'k', { n: 1n });
  return { e, c, v };
};

await check('another genesis, another networkId, the same genesis with another block 1 (devnet re-created): open(), create() and checkNetwork() refuse; reads work; not one row changed', async () => {
  for (const [what, change, opts, now] of [
    ['genesis', (c: any) => { c.g = G2; }, {}, { networkId: 'undeployed', genesis: G2, origin: B1 }],
    ['networkId', () => {}, { networkId: 'preview' }, { networkId: 'preview', genesis: G1, origin: B1 }],
    ['block 1', (c: any) => { c.origin = B1b; }, {}, { networkId: 'undeployed', genesis: G1, origin: B1b }],
  ] as const) {
    const { e, c } = await seeded(); change(c);
    const v2 = await open(e, opts);
    const stored = { networkId: 'undeployed', genesis: G1, origin: B1 };
    await unchanged(e, async () => {
      await refused(v2.open(ADDR_A, 'k'), stored, now);
      await refused(v2.open(ADDR_A, 'never'), stored, now);
      await refused(v2.create(ADDR_A, 'new', { n: 0n }), stored, now);
      await refused(v2.checkNetwork(), stored, now);
      await refused(v2.forContract(ADDR_A).set('k', { n: 9n }), stored, now);
    });
    assert.deepEqual(await v2.forContract(ADDR_A).get('k'), { n: 1n }, `${what}: plain reads still give the state`);
    assert.equal((await v2.network()).state, 'foreign-network');
  }
});
await check('back on its own network the same store opens again with its state', async () => {
  const { e, c } = await seeded(); c.origin = B1b;
  await assert.rejects((await open(e)).open(ADDR_A, 'k'), VaultNetworkError);
  c.origin = B1; const v = await open(e);
  assert.deepEqual(await v.open(ADDR_A, 'k'), { n: 1n }); assert.equal((await v.network()).state, 'same');
});
await check('the devnet is re-created under a vault that is already open: open() and checkNetwork() read the network again and refuse; after a failed read the known mismatch still refuses writes', async () => {
  const { c, v } = await seeded();
  c.origin = B1b;
  await assert.rejects(v.open(ADDR_A, 'k'), VaultNetworkError);
  await assert.rejects(v.checkNetwork(), VaultNetworkError);
  c.offline = true;
  assert.equal((await v.network()).state, 'unchecked', 'network() answers about now');
  await assert.rejects(v.forContract(ADDR_A).set('k', { n: 9n }), VaultNetworkError);
});
await check('offline: another networkId is refused without a chain read; the same networkId opens (unchecked)', async () => {
  const { e, c } = await seeded(); c.offline = true;
  await refused((await open(e, { networkId: 'preview' })).open(ADDR_A, 'k'), { networkId: 'undeployed', genesis: G1, origin: B1 }, { networkId: 'preview' });
  const v = await open(e); assert.deepEqual(await v.open(ADDR_A, 'k'), { n: 1n }); assert.equal((await v.environment()).network, 'unchecked');
});
await check('a store made offline keeps its networkId: on another networkId it refuses and does not take that network; on its own it learns the genesis', async () => {
  const e = env(); const c = chainWith(e); c.offline = true;
  await (await open(e)).create(ADDR_A, 'k', { n: 1n });
  assert.equal((await header(e)).networkId, 'undeployed'); assert.equal((await header(e)).network, undefined);
  c.offline = false;
  const other = await open(e, { networkId: 'preview' });
  await refused(other.open(ADDR_A, 'k'), { networkId: 'undeployed' }, { networkId: 'preview', genesis: G1, origin: B1 });
  await refused(other.archive({ password: PW }), { networkId: 'undeployed' }, { networkId: 'preview', genesis: G1, origin: B1 });
  assert.equal((await header(e)).network, undefined, 'the other network is not recorded');
  const v = await open(e); assert.deepEqual(await v.open(ADDR_A, 'k'), { n: 1n });
  assert.deepEqual((await header(e)).network, { networkId: 'undeployed', genesis: G1, origin: B1 });
});

// ---- migration: what versions up to 0.1.1-rc3 left
await check('migration: a header with no network and no networkId (older version, made offline) opens with its states, records the network seen first (adopted), and from then on refuses another', async () => {
  const { e, c, v } = await seeded(); await v.forContract(ADDR_A).set('j', { s: 'two' }); const id = v.vaultId;
  await asOlder(e, ({ v: ver, vaultId, scope }) => ({ v: ver, vaultId, scope }));
  const v2 = await open(e);
  assert.equal(v2.vaultId, id); assert.deepEqual(await v2.open(ADDR_A, 'k'), { n: 1n }); assert.deepEqual(await v2.open(ADDR_A, 'j'), { s: 'two' });
  assert.equal((await v2.meta(ADDR_A, 'k'))!.generation, 1, 'the point did not move');
  const h = await header(e); assert.equal(h.networkSince, 'adopted'); assert.deepEqual(h.network, { networkId: 'undeployed', genesis: G1, origin: B1 });
  c.g = G2; await assert.rejects((await open(e)).open(ADDR_A, 'k'), VaultNetworkError);
});
await check('migration: the same store opened while offline opens too, and writes nothing about the network', async () => {
  const { e, c } = await seeded(); await asOlder(e, ({ v: ver, vaultId, scope }) => ({ v: ver, vaultId, scope }));
  c.offline = true;
  assert.deepEqual(await (await open(e)).open(ADDR_A, 'k'), { n: 1n }); assert.equal((await header(e)).network, undefined);
});
await check('migration: a header with a network but no block 1 (0.1.1-rc3) opens and learns block 1 once; networkSince is kept; a re-created devnet is refused after that', async () => {
  const { e, c } = await seeded(); await asOlder(e, ({ networkId: _n, ...h }) => ({ ...h, network: { networkId: h.network.networkId, genesis: h.network.genesis } }));
  const v = await open(e); assert.deepEqual(await v.open(ADDR_A, 'k'), { n: 1n });
  const h = await header(e); assert.deepEqual(h.network, { networkId: 'undeployed', genesis: G1, origin: B1 }); assert.equal(h.networkSince, 'created');
  await unchanged(e, async () => { await (await open(e)).open(ADDR_A, 'k'); });
  c.origin = B1b; await assert.rejects((await open(e)).open(ADDR_A, 'k'), VaultNetworkError);
});
await check('migration: a plain official Level store with no vault header opens with its states', async () => {
  const e = env(); chainWith(e); await bare(e).forContract(ADDR_A).set('old', { n: 7n });
  const v = await open(e); assert.deepEqual(await v.open(ADDR_A, 'old'), { n: 7n }); assert.equal((await v.network()).state, 'same');
});
await check('a reader that gives no block 1 (genesis() only, a chain at height 0, a pruned indexer) never makes a store foreign and never erases the recorded one', async () => {
  const { e, c } = await seeded(); const c0 = c.identity;
  c.origin = null; assert.deepEqual(await (await open(e)).open(ADDR_A, 'k'), { n: 1n });
  c.identity = undefined; assert.deepEqual(await (await open(e)).open(ADDR_A, 'k'), { n: 1n });
  assert.equal((await header(e)).network.origin, B1); c.identity = c0;
});
await check('rebaseNetwork() works when only block 1 differs: archive, then the store moves on; the archive holds the states and the old network', async () => {
  const { e, c } = await seeded(); c.origin = B1b;
  const v = await open(e); const file = await v.archive({ password: PW });
  const p = await openFile(file, PW); assert.deepEqual(p.network, { networkId: 'undeployed', genesis: G1, origin: B1 });
  const n = await v.network(); await v.rebaseNetwork({ network: { networkId: 'undeployed', genesis: G1, origin: B1b }, archivedBackupId: n.archived!.backupId });
  await v.create(ADDR_A, 'k', { n: 0n }); assert.equal((await v.network()).state, 'same');
});

// ---- the start path: join() refuses before a call can be made
await check('start: join() and joinAsNew() on a store of another network -> advice store-other-network, VaultNetworkError, nothing sent; the state is still there', async () => {
  const io = memoryWorld(); const db = new MemoryLevel<string, string>(); const journal = new MemoryJournalStore();
  const start = (networkId = 'undeployed') => startCallGuard({ backup: 'remind', providers: fakeProviders(io, {}, { networkId }), name: 'net-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' },
    { journal, liveness: nodeLiveness(), locks: memoryLocks(), levelFactory: () => db, password: () => PW, chain: startChain(io), sdk: fakeSdk(io), find: fakeFind(), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000 } });
  const spec = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };
  const s1 = await start(); assert.equal((await s1.joinAsNew(spec, { votes: 0, secret: 's' })).ok, true); s1.stop();
  const s2 = await start('other-net');
  for (const j of [await s2.join(spec), await s2.joinAsNew(spec, { votes: 0, secret: 'fresh' })]) {
    assert.equal(j.ok, false); if (j.ok) return;
    assert.equal(j.advice.code, 'store-other-network'); assert.ok(j.error instanceof VaultNetworkError);
  }
  s2.stop(); edit(io, (w) => { w.genesis = 'cd'.repeat(32); });
  await assert.rejects(start(), (e: any) => e instanceof StartError && e.advice.code === 'store-other-network' && e.cause instanceof VaultNetworkError); // I245: the network itself was made anew: said at the start
  assert.equal(Object.keys(io.read().landed).length + Object.keys(io.read().mempool).length, 0, 'nothing was sent');
  edit(io, (w) => { delete w.genesis; });
  const s4 = await start(); assert.equal((await s4.join(spec)).ok, true); assert.deepEqual(await s4.vault.open(ADDR, PSID), { votes: 0, secret: 's' }); s4.stop();
  void COIN;
});

// ---- the guard's own check (I48): a page that keeps its handle while the network under it changes
await check('I48 guard over the real vault: callTx and open() on a store of another network prove, journal and send nothing (NotSentError, cause VaultNetworkError); back on its own network the same guard sends', async () => {
  const { e, c, v } = await seeded(); let builds = 0, sent = 0; const journal = new MemoryJournalStore();
  const sdk: any = { createUnprovenCallTx: async () => { builds++; return { private: { nextPrivateState: { n: 2n }, unprovenTx: { id: 'ab01', ttl: Date.now() + 600_000 } } }; },
    submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(x.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) };
  const chain: any = { genesis: async () => c.g, observe: async (ids: string[]) => ({ time: new Date(), network: c.g, found: sent ? { txId: ids[0], status: 'SucceedEntirely', blockHeight: 1 } : null }) };
  const g = createCallGuard({ privateStateProvider: v, midnightProvider: { submitTx: async (f: any) => { sent++; return f.id; } } } as any, { journal, chain, sdk, waitMs: 50, pollMs: 2, scope: 'acct-1' });
  const spec = { contractAddress: ADDR_A, privateStateId: 'k', circuitId: 'x' };
  c.origin = B1b; // the devnet is re-created: same networkId, same genesis, another block 1; the page is still open
  await unchanged(e, async () => {
    for (const f of [() => g.callTx(spec as any), () => g.open({ ...spec, txIds: ['ab02'], ttl: new Date(Date.now() + 600_000), nextPrivateState: { n: 2n } })]) {
      const err: any = await (f() as Promise<unknown>).then(() => null, (x) => x); assert.ok(wasNotSent(err), String(err)); assert.ok(err.cause instanceof VaultNetworkError, String(err.cause));
    }
  });
  assert.deepEqual([builds, sent, journal.m.size], [0, 0, 0]);
  c.offline = true; c.origin = B1; await assert.rejects(g.callTx(spec as any), (x: any) => wasNotSent(x) && x.cause instanceof VaultNetworkError, 'the chain cannot be asked: what was last read still holds'); c.offline = false;
  assert.equal((await g.callTx(spec as any)).status, 'SucceedEntirely'); assert.deepEqual([sent, await v.open(ADDR_A, 'k')], [1, { n: 2n }]);
});
await check('I48 start: the network changes after join(): a call sends nothing, advice store-other-network', async () => {
  const io = memoryWorld(); const db = new MemoryLevel<string, string>(); const chain: any = startChain(io); let origin = B1;
  chain.identity = async () => ({ network: await chain.genesis(), origin: { hash: origin, time: new Date(BORN) } });
  const s = await startCallGuard({ backup: 'remind', providers: fakeProviders(io, {}, { networkId: 'undeployed' }), name: 'net-dapp-2', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' },
    { journal: new MemoryJournalStore(), liveness: nodeLiveness(), locks: memoryLocks(), levelFactory: () => db, password: () => PW, chain, sdk: fakeSdk(io), find: fakeFind(), timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000 } });
  const spec = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };
  const j = await s.joinAsNew(spec, { votes: 0, secret: 's' }); assert.equal(j.ok, true); if (!j.ok) return;
  origin = B1b;
  const r: any = await j.contract.callTx.vote(1n); assert.equal(r.ok, false, JSON.stringify(r)); assert.equal(r.advice.code, 'store-other-network'); assert.equal(r.advice.text, SAY.networkMoved.en); assert.equal(wasNotSent(r.error), true);
  s.stop(); assert.equal(Object.keys(io.read().landed).length + Object.keys(io.read().mempool).length, 0, 'nothing was sent');
});

// ---- portable: a backup across a re-created devnet
const T0 = '2026-12-20T05:00:00.000Z';
const anchorAt = (origin: string | undefined, born: number, height = 42) => ({ read: async () => ({ genesis: G1, height, blockHash: '77'.repeat(32), chainTime: T0, ...(origin ? { origin: { hash: origin, time: new Date(born).toISOString() } } : {}) }) });
const ctxOf = (v: Vault, anchor: any) => ({ password: PW, vault: fromVault(v), guard: createCallGuard({ privateStateProvider: v } as any, { journal: new MemoryJournalStore(), chain: { observe: async () => { throw new Error('unused'); }, genesis: async () => G1 }, scope: 'acct-1' }) as any, networkId: 'undeployed', anchor });
await check('portable: a backup carries block 1; on the re-created devnet (same networkId, same genesis) it is foreign and nothing is written; on its own network it is fresh and the imported state opens', async () => {
  const { v } = await seeded();
  const { file } = await exportBackup({ password: PW, vault: fromVault(v), journal: new MemoryJournalStore(), networkId: 'undeployed', anchor: anchorAt(B1, BORN) });
  assert.deepEqual((await openFile(file, PW)).network, { networkId: 'undeployed', genesis: G1, origin: B1 });
  const e2 = env(); chainWith(e2, B1b); const v2 = await open(e2);
  const r = await importBackup(file, ctxOf(v2, anchorAt(B1b, REBORN))); assert.equal(r.rows[0].verdict, 'foreign'); assert.equal(r.applied, 'none');
  await assert.rejects(v2.open(ADDR_A, 'k'), VaultStateMissingError);
  const e3 = env(); chainWith(e3); const v3 = await open(e3);
  assert.equal((await importBackup(file, ctxOf(v3, anchorAt(B1, BORN)))).rows[0].verdict, 'fresh'); assert.deepEqual(await v3.open(ADDR_A, 'k'), { n: 1n });
});
await check('portable: a file without block 1 (0.1.1-rc3): made before this chain\'s block 1 -> foreign; made after it, or a reader without block 1 -> judged as before', async () => {
  const { v } = await seeded();
  const { file } = await exportBackup({ password: PW, vault: fromVault(v), journal: new MemoryJournalStore(), networkId: 'undeployed', anchor: anchorAt(B1, BORN) });
  const p = await openFile(file, PW); delete p.network.origin; const old = await sealPayload(p, PW);
  const fresh = async (origin: string | null) => { const e2 = env(); chainWith(e2, origin); return open(e2); };
  assert.equal((await inspectBackup(old, ctxOf(await fresh(B1b), anchorAt(B1b, REBORN)))).rows[0].verdict, 'foreign');
  assert.equal((await inspectBackup(old, ctxOf(await fresh(B1), anchorAt(B1, BORN)))).rows[0].verdict, 'fresh');
  assert.equal((await inspectBackup(old, ctxOf(await fresh(null), anchorAt(undefined, 0)))).rows[0].verdict, 'fresh');
});
await check('portable: importing into a store of the network before the re-creation -> busy, nothing written', async () => {
  const { e, c } = await seeded(); c.origin = B1b; const v = await open(e);
  const e2 = env(); chainWith(e2, B1b); const src = await open(e2); await src.create(ADDR_A, 'k', { n: 5n });
  const { file } = await exportBackup({ password: PW, vault: fromVault(src), journal: new MemoryJournalStore(), networkId: 'undeployed', anchor: anchorAt(B1b, BORN) });
  await unchanged(e, async () => { const r = await importBackup(file, ctxOf(v, anchorAt(B1b, BORN))); assert.equal(r.rows[0].verdict, 'busy'); });
});
await check('portable: the same when only the import can read the network (the vault\'s own reader is offline): the recorded block 1 decides -> busy, nothing written', async () => {
  const { e, c } = await seeded(); c.offline = true; const v = await open(e);
  const e2 = env(); chainWith(e2, B1b); const src = await open(e2); await src.create(ADDR_A, 'k', { n: 5n });
  const { file } = await exportBackup({ password: PW, vault: fromVault(src), journal: new MemoryJournalStore(), networkId: 'undeployed', anchor: anchorAt(B1b, BORN) });
  await unchanged(e, async () => { const r = await importBackup(file, ctxOf(v, anchorAt(B1b, BORN))); assert.equal(r.rows[0].verdict, 'busy'); });
});
summary('vault network');
