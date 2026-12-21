// portable over the REAL vault (vault/index.ts, MASTER-PLAN C5) through fromVault(), not the test fake: the CONTRACTS 1.3
// surface portable uses (meta, list, forContract().get, importRecord, network) and the vault's own archive() file read by
// portable (CONTRACTS 2, one format). Runs only where vault/ exists (it lands from branch wt-vault); elsewhere it prints
// "skipped" and passes. Signing keys are not in the 1.3 surface: the last test pins what is missing.
//   node test/portable.realvault.ts
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MemoryLevel } from 'memory-level';
import { FakeNet, test, finish, A1, A2, PW, BPW, NETWORK_ID, H } from './portable.fixture.ts';
import { createCallGuard, MemoryJournalStore, keyOf } from './portable.src.ts';
import { fromVault, exportBackup, inspectBackup, importBackup, type ImportContext, type ImportChoice, type ImportReport } from '../portable/index.ts';
import { openFile, verifyContents } from '../portable/inner.ts';

const VAULT = new URL('../vault/index.ts', import.meta.url);
if (!existsSync(fileURLToPath(VAULT))) {
  console.log('portable over the real vault: skipped (vault/ is not on this branch yet)');
  process.exit(0);
}
const mod: any = await import(VAULT.href);

const ACCT = 'acct-1';
const v = (n: number, tag = 'v') => ({ votes: BigInt(n), tag, bytes: new Uint8Array([n & 255, 2]) });
let seq = 0;

async function device(net: FakeNet, label: string) {
  const db = new MemoryLevel<string, string>();
  const chain = {
    observe: (t: string[]) => net.observe(t), genesis: () => net.genesis(),
    anchor: async () => { const r = await net.read(); return { height: r.height, blockHash: r.blockHash, chainTime: r.chainTime }; },
  };
  const vault = await mod.createVault({ name: `pv-${label}-${seq++}`, accountId: ACCT, password: () => PW, networkId: NETWORK_ID, chain, locks: mod.memoryLocks(), levelFactory: () => db, signingKeyDelegate: null });
  const journal = new MemoryJournalStore();
  const guard = createCallGuard({ privateStateProvider: vault }, { journal, chain: net, scope: ACCT, ttlMarginMs: 60_000 });
  return { label, net, vault, port: fromVault(vault), journal, guard };
}
type Dev = Awaited<ReturnType<typeof device>>;
const ctx = (d: Dev, extra: Partial<ImportContext> = {}): ImportContext => ({ password: BPW, vault: d.port, guard: d.guard, networkId: NETWORK_ID, anchor: d.net, ...extra });
const backup = (d: Dev, extra: Record<string, unknown> = {}) => exportBackup({ password: BPW, vault: d.port, journal: d.journal, networkId: NETWORK_ID, anchor: d.net, ...extra });
const k = (id: string) => keyOf(A1, id, ACCT);
const rowOf = (rep: ImportReport, key?: string) => { const r = key === undefined ? rep.rows[0] : rep.rows.find((x) => x.key === key); assert.ok(r, `no row ${key?.slice(0, 10)}`); return r!; };
async function imp(d: Dev, file: string, key: string, verdict: string, choices?: Record<string, ImportChoice>) {
  const rep = await importBackup(file, ctx(d), choices);
  const r = rowOf(rep, key);
  assert.equal(r.verdict, verdict, r.detail);
  return r;
}

test('real vault: fresh -> same -> newer -> older (refused, then allowRollback with seen); points copied, tombstone carried', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  await a.vault.forContract(A1).set('s1', v(1));
  await a.vault.forContract(A1).set('s2', v(5)); await a.vault.forContract(A1).remove('s2');
  const f1 = (await backup(a)).file;
  let r = await imp(b, f1, k('s1'), 'fresh'); assert.equal(r.outcome, 'written'); assert.equal(r.changed, true);
  assert.equal(rowOf(await inspectBackup(f1, ctx(b)), k('s2')).verdict, 'same', 'the tombstone was copied as a tombstone');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  assert.equal(await b.vault.forContract(A1).get('s2'), null);
  const [ma, mb] = [await a.vault.meta(A1, 's1'), await b.vault.meta(A1, 's1')];
  assert.deepEqual([mb.root, mb.lineage, mb.generation, mb.stateHash], [ma.root, ma.lineage, ma.generation, ma.stateHash], 'copy keeps the point (1.3.2)');
  r = await imp(b, f1, k('s1'), 'same'); assert.equal(r.changed, false);
  await a.vault.forContract(A1).set('s1', v(2));
  const f2 = (await backup(a)).file;
  r = await imp(b, f2, k('s1'), 'newer'); assert.equal(r.outcome, 'written');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
  const shown = rowOf(await inspectBackup(f1, ctx(b)), k('s1'));
  assert.equal(shown.verdict, 'older');
  r = await imp(b, f1, k('s1'), 'older'); assert.equal(r.outcome, 'refused');
  assert.equal(H(await b.vault.forContract(A1).get('s1')), H(v(2)), 'refused: the state hash is unchanged');
  r = await imp(b, f1, k('s1'), 'older', { [k('s1')]: { allowRollback: true, reason: 'operator test', seen: shown.seen! } });
  assert.equal(r.outcome, 'written');
  const back = await b.vault.meta(A1, 's1');
  assert.ok(back.lineage.startsWith(`${b.vault.vaultId}.`), 'a rollback starts a lineage of this vault');
  assert.ok(back.ancestry.some((p: any) => p.lineage === ma.lineage), 'and keeps the backup\'s lineage as an ancestor (must-fix 4-2)');
  // the point rolled back from is in the device's ancestry now: older, never unknown (3.6)
  assert.equal(rowOf(await inspectBackup(f2, ctx(b)), k('s1')).verdict, 'older', 'afterwards the root\'s backups still relate');
});

test('real vault: diverged after both sides wrote; take backup with seen; a stale seen is refused', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  await a.vault.forContract(A1).set('s1', v(1));
  await imp(b, (await backup(a)).file, k('s1'), 'fresh');
  await b.vault.forContract(A1).set('s1', v(3)); // forks: the lineage is A's, so B starts its own (1.2.3)
  await a.vault.forContract(A1).set('s1', v(4));
  const f = (await backup(a)).file;
  const shown = rowOf(await inspectBackup(f, ctx(b)), k('s1'));
  assert.equal(shown.verdict, 'diverged');
  await b.vault.forContract(A1).set('s1', v(6));
  await assert.rejects(importBackup(f, ctx(b), { [k('s1')]: { take: 'backup', seen: shown.seen! } }), { name: 'StaleImportChoiceError' });
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(6));
  const now = rowOf(await inspectBackup(f, ctx(b)), k('s1'));
  const r = await imp(b, f, k('s1'), 'diverged', { [k('s1')]: { take: 'backup', seen: now.seen! } });
  assert.equal(r.outcome, 'written');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(4));
});

test('real vault: a carried call (journal first, then the state) lands -> stored on the importing device', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  await a.vault.forContract(A1).set('s1', v(1));
  const tx = 'cafe0001';
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: [tx], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
  const { file, carried } = await backup(a);
  assert.equal(carried, 1);
  net.landed.set(tx, 'SucceedEntirely');
  const r = await imp(b, file, k('s1'), 'carried');
  assert.equal(r.base, 'fresh'); assert.equal(r.carriedEntry, 'written'); assert.equal(r.outcome, 'stored');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
  assert.equal((await b.guard.pending()).entries.length, 0);
});

test('real vault: a write between the verdict and importRecord -> VaultRaceError -> that key "race", nothing written', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  await a.vault.forContract(A1).set('s1', v(1));
  await imp(b, (await backup(a)).file, k('s1'), 'fresh');
  await a.vault.forContract(A1).set('s1', v(2));
  const f = (await backup(a)).file;
  const sneaky = { ...b.port, importRecord: async (...x: Parameters<typeof b.port.importRecord>) => { await b.vault.forContract(A1).set('s1', v(9)); return b.port.importRecord(...x); } };
  const rep = await importBackup(f, { ...ctx(b), vault: sneaky });
  const r = rowOf(rep, k('s1'));
  assert.equal(r.verdict, 'newer'); assert.equal(r.outcome, 'race'); assert.equal(r.changed, false);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(9));
});

test('real vault: vault.archive() is a backup file portable reads (one format); foreign network refused, archive kept', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  await a.vault.forContract(A1).set('s1', v(1));
  const archived = await a.vault.archive({ password: BPW, journal: [] });
  const rep = await inspectBackup(archived, ctx(b));
  assert.equal(rep.kind, 'archive');
  assert.equal(rowOf(rep, k('s1')).verdict, 'fresh');
  assert.equal(rowOf(await importBackup(archived, ctx(b)), k('s1')).outcome, 'written');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  // the network restarts under A: A's vault is foreign-network; portable makes only an archive, under the recorded network
  const oldGenesis = net.genesisHash;
  net.genesisHash = 'cd'.repeat(32);
  assert.equal((await a.port.network()).state, 'foreign-network');
  await assert.rejects(backup(a), { name: 'BackupExportError' });
  const arch = await backup(a, { kind: 'archive' });
  const c = await device(net, 'C');
  assert.equal(rowOf(await inspectBackup(arch.file, ctx(c))).verdict, 'foreign');
  net.genesisHash = oldGenesis;
});

test('real vault: signing keys are not in the CONTRACTS 1.3 surface (no signingKeyMeta / listSigningKeys / importSigningKeyRecord)', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A');
  await a.vault.forContract(A1).set('s1', v(1));
  for (const m of ['signingKeyMeta', 'listSigningKeys', 'importSigningKeyRecord']) assert.equal(typeof a.vault[m], 'undefined', `${m} appeared: wire it in vault-port.ts`);
  await assert.rejects(backup(a, { includeSigningKeys: true }), /listSigningKeys/);
  assert.ok((await backup(a)).file, 'without signing keys the export works');
});

test('real vault: archive() with signing keys and a removed one opens as a backup (2.2.2); judging signing keys needs the missing members', async () => {
  const net = new FakeNet();
  const db = new MemoryLevel<string, string>();
  const chain = { observe: (t: string[]) => net.observe(t), genesis: () => net.genesis(), anchor: async () => { const r = await net.read(); return { height: r.height, blockHash: r.blockHash, chainTime: r.chainTime }; } };
  const a = await mod.createVault({ name: `pv-sk-${seq++}`, accountId: ACCT, password: () => PW, networkId: NETWORK_ID, chain, locks: mod.memoryLocks(), levelFactory: () => db, signingKeys: 'include' });
  await a.forContract(A1).set('s1', v(1));
  await a.setSigningKey(A1, { tag: 'schnorr', value: '11'.repeat(32) });
  await a.setSigningKey(A2, { tag: 'schnorr', value: '22'.repeat(32) });
  await a.removeSigningKey(A2);
  const file = await a.archive({ password: BPW, includeSigningKeys: true });
  const p = await verifyContents(await openFile(file, BPW), BPW);
  assert.equal(p.signing.size, 2); assert.equal(p.signing.get(A2), null, 'the removed key is a tombstone point');
  const b = await device(net, 'B');
  await assert.rejects(inspectBackup(file, ctx(b)), /signing-key points/, 'refused before anything is written');
  assert.equal(await b.vault.forContract(A1).get('s1'), null);
});

await finish('portable over the real vault');
