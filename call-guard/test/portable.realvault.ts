// portable over the REAL vault (vault/index.ts, MASTER-PLAN C5) through fromVault(), not the test fake: the CONTRACTS 1.3
// surface portable uses (meta, list, forContract().get, importRecord, network) and the vault's own archive() file read by
// portable (CONTRACTS 2, one format). Runs only where vault/ exists (it lands from branch wt-vault); elsewhere it prints
// "skipped" and passes. Signing keys (1.4.2 'include'): the vault's signingKeyMeta / listSigningKeys /
// importSigningKeyRecord carry them with points, judged with the same table (3.3.3).
//   node test/portable.realvault.ts
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MemoryLevel } from 'memory-level';
import { FakeNet, test, finish, A1, A2, PW, BPW, NETWORK_ID, H } from './portable.fixture.ts';
import { createCallGuard, MemoryJournalStore, keyOf, sideKey, lockKeyOf } from './portable.src.ts';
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

async function device(net: FakeNet, label: string, o: { signing?: boolean } = {}) {
  const db = new MemoryLevel<string, string>();
  const chain = {
    observe: (t: string[]) => net.observe(t), genesis: () => net.genesis(),
    anchor: async () => { const r = await net.read(); return { height: r.height, blockHash: r.blockHash, chainTime: r.chainTime }; },
  };
  const keys = o.signing ? { signingKeys: 'include' } : { signingKeyDelegate: null };
  const vault = await mod.createVault({ name: `pv-${label}-${seq++}`, accountId: ACCT, password: () => PW, networkId: NETWORK_ID, chain, locks: mod.memoryLocks(), levelFactory: () => db, ...keys });
  const journal = new MemoryJournalStore();
  const guard = createCallGuard({ privateStateProvider: vault }, { holdUntold: false, journal, chain: net, scope: ACCT, ttlMarginMs: 60_000 });
  return { label, net, vault, port: fromVault(vault), journal, guard };
}
type Dev = Awaited<ReturnType<typeof device>>;
const ctx = (d: Dev, extra: Partial<ImportContext> = {}): ImportContext => ({ password: BPW, vault: d.port, guard: d.guard, networkId: NETWORK_ID, anchor: d.net, ...extra });
const backup = (d: Dev, extra: Record<string, unknown> = {}) => exportBackup({ password: BPW, vault: d.port, journal: d.journal, networkId: NETWORK_ID, anchor: d.net, partial: true, ...extra });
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

test('real vault (N3, FINDINGS H8): a second write that fails puts the first key back exactly (meta and state); a fresh key goes back to no state; ctx.contracts and the meta key hold', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  for (const [id, n] of [['s1', 1], ['s2', 2], ['s3', 3]] as const) await a.vault.forContract(A1).set(id, v(n));
  await importBackup((await backup(a)).file, ctx(b));
  for (const [id, n] of [['s1', 11], ['s2', 12], ['s3', 13]] as const) await a.vault.forContract(A1).set(id, v(n));
  const f2 = (await backup(a)).file;
  const read = async (d: Dev) => Promise.all(['s1', 's2', 's3'].map(async (id) => { const m = await d.vault.meta(A1, id); return [m.root, m.lineage, m.generation, m.stateHash, m.ancestry, H(await d.vault.forContract(A1).get(id))]; }));
  const before = await read(b);
  let n = 0;
  const failing = { ...b.port, importRecord: async (...x: Parameters<typeof b.port.importRecord>) => { if (++n === 2) throw new Error('disk full'); return b.port.importRecord(...x); } };
  const rep = await importBackup(f2, ctx(b, { vault: failing }));
  assert.deepEqual(['s1', 's2', 's3'].map((id) => rowOf(rep, k(id)).outcome), ['undone', 'error', 'not-written']);
  assert.equal(rep.applied, 'none');
  assert.deepEqual(await read(b), before, 'every point and state as before');
  assert.equal((await importBackup(f2, ctx(b))).applied, 'all');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(11));
  // fresh keys on another device: the written one goes back to no state (a tombstone of this vault's lineage)
  const c = await device(net, 'C');
  let m = 0;
  const failing2 = { ...c.port, importRecord: async (...x: Parameters<typeof c.port.importRecord>) => { if (++m === 2) throw new Error('disk full'); return c.port.importRecord(...x); } };
  const rep2 = await importBackup(f2, ctx(c, { vault: failing2 }));
  assert.equal(rowOf(rep2, k('s1')).outcome, 'undone'); assert.equal(rep2.applied, 'none');
  assert.equal(await c.vault.forContract(A1).get('s1'), null);
  const t = await c.vault.meta(A1, 's1');
  assert.ok(t.tombstone && t.lineage.startsWith(`${c.vault.vaultId}.`), 'a tombstone point on a lineage of this vault');
  // REPORT 2026-12-22 §2 사: the put-back tombstone is marked undone, so the same backup is fresh again and a plain
  // re-import finishes (it was older before, and only allowRollback brought the state back)
  assert.equal(t.undone, true, 'the real vault keeps the put-back mark');
  assert.equal(rowOf(await inspectBackup(f2, ctx(c)), k('s1')).verdict, 'fresh', 'the key was never held: fresh, not older');
  assert.equal(await c.vault.meta(A1, 's2'), null, 's2 was never written on C');
  const again = await importBackup(f2, ctx(c));
  assert.equal(again.applied, 'all'); assert.ok(again.rows.every((r) => r.outcome === 'written'), again.rows.map((r) => `${r.verdict}/${r.outcome}`).join(' '));
  assert.deepEqual(await c.vault.forContract(A1).get('s1'), v(11));
  assert.equal((await c.vault.meta(A1, 's1')).undone, undefined, 'the mark goes with the write');
  // the real vault's meta names its slot: a row of another contract and the bound-port check
  assert.equal(rowOf(await inspectBackup(f2, ctx(b, { contracts: [A2] })), k('s1')).verdict, 'foreign');
  assert.equal((await b.port.meta({ kind: 'state', key: k('s1'), contractAddress: A1, privateStateId: 's1' }))?.key, k('s1'));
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

const SKA = { tag: 'schnorr', value: '11'.repeat(32) }, SKB = { tag: 'schnorr', value: '22'.repeat(32) }, SKC = { tag: 'schnorr', value: '33'.repeat(32) };
const sk = (addr: string) => `signing-key:${addr}`;
const pointOf = (m: any) => m && [m.root, m.lineage, m.generation, m.stateHash, m.tombstone === true];

test('real vault, signingKeys off: the three signing-key members refuse (VaultSigningKeysOffError); includeSigningKeys export refuses, the plain export works', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A');
  await a.vault.forContract(A1).set('s1', v(1));
  await assert.rejects(a.vault.listSigningKeys(), { name: 'VaultSigningKeysOffError' });
  await assert.rejects(a.vault.signingKeyMeta(A1), { name: 'VaultSigningKeysOffError' });
  await assert.rejects(a.vault.importSigningKeyRecord(A1, SKA, { v: 2, root: 'r', lineage: 'o.l', generation: 1, ancestry: [], stateHash: H(SKA) }, null, 'copy'), { name: 'VaultSigningKeysOffError' });
  await assert.rejects(backup(a, { includeSigningKeys: true }), { name: 'VaultSigningKeysOffError' });
  assert.ok((await backup(a)).file, 'without signing keys the export works');
});

test('real vault, signingKeys include: includeSigningKeys export -> import on a fresh vault -> equal keys and points; same on re-import; a removed key stays out', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A', { signing: true }), b = await device(net, 'B', { signing: true });
  await a.vault.forContract(A1).set('s1', v(1));
  await a.vault.setSigningKey(A1, SKA); await a.vault.setSigningKey(A2, SKB); await a.vault.setSigningKey(A2, SKC);
  const removed = 'c3'.repeat(32);
  await a.vault.setSigningKey(removed, SKA); await a.vault.removeSigningKey(removed);
  assert.deepEqual([...await a.vault.listSigningKeys()].sort(), [A1, A2, removed].sort(), 'listSigningKeys = every signing key with a meta (tombstone included)');
  const ma2 = await a.vault.signingKeyMeta(A2);
  assert.equal(ma2.generation, 2); assert.equal(ma2.stateHash, H(SKC)); assert.equal(ma2.key, `s~${A2}`);
  assert.equal((await a.vault.signingKeyMeta(removed)).tombstone, true);
  assert.equal(await b.vault.signingKeyMeta(A1), null, 'a fresh vault holds no signing-key meta');
  const f = (await backup(a, { includeSigningKeys: true })).file;
  const p = await verifyContents(await openFile(f, BPW), BPW);
  assert.deepEqual([...p.signing.keys()].sort(), [A1, A2].sort(), 'portable export carries live keys only');
  const rep = await importBackup(f, ctx(b));
  for (const addr of [A1, A2]) { const r = rowOf(rep, sk(addr)); assert.equal(r.verdict, 'fresh', r.detail); assert.equal(r.outcome, 'written'); }
  assert.deepEqual(await b.vault.getSigningKey(A1), SKA);
  assert.deepEqual(await b.vault.getSigningKey(A2), SKC);
  assert.equal(await b.vault.getSigningKey(removed), null);
  for (const addr of [A1, A2]) assert.deepEqual(pointOf(await b.vault.signingKeyMeta(addr)), pointOf(await a.vault.signingKeyMeta(addr)), 'copy keeps the point (1.3.2)');
  assert.deepEqual([...await b.vault.listSigningKeys()].sort(), [A1, A2].sort());
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  const again = await inspectBackup(f, ctx(b));
  for (const addr of [A1, A2]) assert.equal(rowOf(again, sk(addr)).verdict, 'same');
  // a local write on B after the copy forks into B's own lineage (1.2.3); then A's file is older there
  await b.vault.setSigningKey(A1, SKB);
  const mb = await b.vault.signingKeyMeta(A1);
  assert.ok(mb.lineage.startsWith(`${b.vault.vaultId}.`)); assert.equal(mb.generation, 2);
  assert.equal(rowOf(await inspectBackup(f, ctx(b)), sk(A1)).verdict, 'older');
});

test('real vault, signing keys: newer / older + allowRollback / diverged + take; a write between verdict and write -> race, nothing written', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A', { signing: true }), b = await device(net, 'B', { signing: true });
  await a.vault.setSigningKey(A1, SKA);
  const f1 = (await backup(a, { includeSigningKeys: true })).file;
  await imp(b, f1, sk(A1), 'fresh');
  await a.vault.setSigningKey(A1, SKB);
  const f2 = (await backup(a, { includeSigningKeys: true })).file;
  assert.equal((await imp(b, f2, sk(A1), 'newer')).outcome, 'written');
  assert.deepEqual(await b.vault.getSigningKey(A1), SKB);
  const shown = rowOf(await inspectBackup(f1, ctx(b)), sk(A1));
  assert.equal(shown.verdict, 'older');
  assert.equal((await imp(b, f1, sk(A1), 'older')).outcome, 'refused');
  assert.deepEqual(await b.vault.getSigningKey(A1), SKB);
  assert.equal((await imp(b, f1, sk(A1), 'older', { [sk(A1)]: { allowRollback: true, reason: 'operator test', seen: shown.seen! } })).outcome, 'written');
  assert.deepEqual(await b.vault.getSigningKey(A1), SKA);
  const back = await b.vault.signingKeyMeta(A1);
  assert.ok(back.lineage.startsWith(`${b.vault.vaultId}.`), 'rollback starts a lineage of this vault');
  assert.equal(back.generation, 3, 'device generation (2, after fresh + newer copies) + 1 (1.3.2)');
  // diverged: both sides write after the rollback
  await a.vault.setSigningKey(A1, SKC);
  await b.vault.setSigningKey(A1, SKB);
  const f3 = (await backup(a, { includeSigningKeys: true })).file;
  const d = rowOf(await inspectBackup(f3, ctx(b)), sk(A1));
  assert.equal(d.verdict, 'diverged');
  // race: B's key changes between the verdict and importSigningKeyRecord -> VaultRaceError -> 'race'
  const sneaky = { ...b.port, importRecord: async (...x: Parameters<typeof b.port.importRecord>) => { await b.vault.setSigningKey(A1, SKA); return b.port.importRecord(...x); } };
  const r = rowOf(await importBackup(f3, { ...ctx(b), vault: sneaky }, { [sk(A1)]: { take: 'backup', seen: d.seen! } }), sk(A1));
  assert.equal(r.outcome, 'race'); assert.equal(r.changed, false);
  assert.deepEqual(await b.vault.getSigningKey(A1), SKA, 'nothing written over the racing write');
  const now = rowOf(await inspectBackup(f3, ctx(b)), sk(A1));
  assert.equal((await imp(b, f3, sk(A1), 'diverged', { [sk(A1)]: { take: 'backup', seen: now.seen! } })).outcome, 'written');
  assert.deepEqual(await b.vault.getSigningKey(A1), SKC);
});

test('real vault: importSigningKeyRecord checks expect under the key lock (V-I10) and the copy hash; a null key writes a tombstone', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A', { signing: true });
  const pt = (key: unknown, g = 3) => ({ v: 2, root: 'R', lineage: 'other.L', generation: g, ancestry: [], stateHash: H(key) });
  await assert.rejects(a.vault.importSigningKeyRecord(A1, SKA, pt(SKA), { generation: 1, stateHash: H(SKA) }, 'copy'), { name: 'VaultRaceError' }, 'expect on an empty slot');
  await assert.rejects(a.vault.importSigningKeyRecord(A1, SKA, pt(SKB), null, 'copy'), /point.stateHash/);
  assert.equal(await a.vault.signingKeyMeta(A1), null, 'nothing written by either refusal');
  await a.vault.importSigningKeyRecord(A1, SKA, pt(SKA), null, 'copy');
  const m = await a.vault.signingKeyMeta(A1);
  assert.deepEqual([m.lineage, m.generation, m.stateHash], ['other.L', 3, H(SKA)]);
  await assert.rejects(a.vault.importSigningKeyRecord(A1, SKB, pt(SKB, 5), null, 'copy'), { name: 'VaultRaceError' });
  await a.vault.importSigningKeyRecord(A1, null, { ...pt(null, 4), tombstone: true }, { generation: 3, stateHash: H(SKA) }, 'copy');
  assert.equal(await a.vault.getSigningKey(A1), null);
  const t = await a.vault.signingKeyMeta(A1);
  assert.equal(t.tombstone, true); assert.equal(t.generation, 4);
  assert.deepEqual(await a.vault.listSigningKeys(), [A1]);
});

test('real vault: archive() with signing keys and a removed one opens as a backup (2.2.2) and imports onto an include vault', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A', { signing: true });
  await a.vault.forContract(A1).set('s1', v(1));
  await a.vault.setSigningKey(A1, SKA);
  await a.vault.setSigningKey(A2, SKB);
  await a.vault.removeSigningKey(A2);
  const file = await a.vault.archive({ password: BPW, includeSigningKeys: true });
  const p = await verifyContents(await openFile(file, BPW), BPW);
  assert.equal(p.signing.size, 2); assert.equal(p.signing.get(A2), null, 'the removed key is a tombstone point');
  const b = await device(net, 'B', { signing: true });
  const rep = await importBackup(file, ctx(b));
  assert.equal(rowOf(rep, sk(A1)).outcome, 'written');
  assert.deepEqual(await b.vault.getSigningKey(A1), SKA);
  assert.deepEqual(pointOf(await b.vault.signingKeyMeta(A1)), pointOf(await a.vault.signingKeyMeta(A1)));
  assert.equal(await b.vault.getSigningKey(A2), null);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  // an off vault cannot judge signing keys: refused before anything is written
  const c = await device(net, 'C');
  await assert.rejects(inspectBackup(file, ctx(c)), { name: 'VaultSigningKeysOffError' });
  assert.equal(await c.vault.forContract(A1).get('s1'), null);
});

test('real vault: archive() carries journal entries by portable\'s entryFault (one rule): no network / other network / other scope / bad nextHash / second per key are dropped', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A');
  await a.vault.forContract(A1).set('s1', v(1));
  await a.vault.forContract(A1).set('s2', v(1));
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: ['cafe0002'], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
  const good = await a.journal.get(k('s1')); // as portable's export reads it: the journal store's entry
  assert.ok(good && good.network, 'the guard writes the network into the entry');
  const { network: _n, ...noNet } = good as any;
  const bad = [
    { ...noNet, key: k('s2'), privateStateId: 's2' },
    { ...good, key: k('s2'), privateStateId: 's2', network: 'ef'.repeat(32) },
    { ...good, key: k('s2'), privateStateId: 's2', scope: 'other' },
    { ...good, key: k('s2'), privateStateId: 's2', nextHash: '00'.repeat(32) },
    { ...good, id: 'second' },
    // I151: S8's marks travel, but only as the guard writes them
    { ...good, key: k('s2'), privateStateId: 's2', refused: 'yesterday-ish' },
    { ...good, key: k('s2'), privateStateId: 's2', noResend: 'yesterday-ish' },
    { ...good, key: k('s2'), privateStateId: 's2', passedBy: 'later' },
    { ...good, key: k('s2'), privateStateId: 's2', passedRefused: [7] },
  ];
  const archived = await a.vault.archive({ password: BPW, journal: [good, ...bad] });
  const p = await openFile(archived, BPW);
  assert.equal(p.journal.length, 1, 'only the entry the import accepts is carried');
  assert.equal(p.journal[0].key, k('s1'));
  await verifyContents(p, BPW); // the import's own check opens it
  // before: an entry without network was carried by archive() and the import then refused the whole file
  const b = await device(net, 'B');
  assert.equal(rowOf(await inspectBackup(archived, ctx(b)), k('s1')).verdict, 'carried');
});

test('real vault (REPORT 2026-12-22 §2 라): a carried backup whose hash equals a device state on a history of its own (store wiped, default made again) is diverged, not carried', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A');
  await a.vault.forContract(A1).set('s1', v(1));
  const tx = 'cafe00aa';
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: [tx], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
  const { file } = await backup(a);
  net.landed.set(tx, 'SucceedEntirely');
  const n = await device(net, 'N');            // the app on a wiped store makes its default state again
  await n.vault.forContract(A1).set('s1', v(1));
  await n.vault.forContract(A1).set('s1', v(3)); await n.vault.forContract(A1).set('s1', v(1)); // and wrote on, back at v(1)
  const r = await imp(n, file, k('s1'), 'diverged');
  assert.equal(r.outcome, 'refused'); assert.equal(r.needs, 'take'); assert.equal(r.carriedEntry, 'not-written'); assert.equal(r.changed, false);
  assert.deepEqual(await n.vault.forContract(A1).get('s1'), v(1));
  assert.equal((await n.guard.pending()).entries.length, 0);
  const r2 = await imp(n, file, k('s1'), 'diverged', { [k('s1')]: { take: 'backup', seen: r.seen! } });
  assert.equal(r2.carriedEntry, 'written'); assert.equal(r2.outcome, 'stored');
  assert.deepEqual(await n.vault.forContract(A1).get('s1'), v(2));
});

// I151: a refused call, in its slot or moved aside (<slot>.r.<id>), goes with the backup of its key. An import onto a device that
// holds another one, which the file knows nothing of, is busy for that key until it settled (I35 S8): a double landing could hide.
const refuseAside = async (d: Dev, id: string) => {
  const e = await d.journal.get(k(id));
  assert.ok(e, 'an entry to move aside');
  const side = { ...e, key: sideKey(k(id), e.id), slot: k(id), refused: new Date(d.net.time).toISOString() };
  assert.equal(await d.journal.create(side as any), true);
  await d.journal.remove(k(id), e.id);
  return side;
};

test('real vault (I152): the bytes of an open call come along, marked as carried; those of a refused one do not', async () => {
  const net = new FakeNet(), a = await device(net, 'A'), b = await device(net, 'B');
  for (const [id, tx] of [['s1', 'cafe0701'], ['s2', 'cafe0702']]) {
    await a.vault.forContract(A1).set(id, v(1)); await a.guard.open({ contractAddress: A1, privateStateId: id, circuitId: 'vote', txIds: [tx], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
    const e = (await a.journal.get(k(id)))!; await a.journal.remove(k(id), e.id); await a.journal.create({ ...e, tx: 'ab01', ...(id === 's2' ? { refused: new Date(net.time).toISOString() } : {}) } as any);
  }
  const { file } = await backup(a); await imp(b, file, k('s1'), 'carried');
  const [x, y] = [(await b.journal.get(k('s1')))!, (await b.journal.get(k('s2')))!];
  assert.deepEqual([x.tx, x.carriedTx, x.resent, y.tx, y.carriedTx, !!y.refused], [undefined, 'ab01', undefined, undefined, undefined, true]);
  // from there to a third device: still carried, still the same bytes
  const c = await device(net, 'C'); await imp(c, (await backup(b)).file, k('s1'), 'carried'); const z = (await c.journal.get(k('s1')))!; assert.deepEqual([z.tx, z.carriedTx], [undefined, 'ab01']);
});
test('real vault (I151): refused calls travel with their key: in the slot, moved aside, and beside a later call that went past them', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A');
  const press = (d: Dev, id: string, tx: string, next: number) => d.guard.open({ contractAddress: A1, privateStateId: id, circuitId: 'vote', txIds: [tx], ttl: new Date(net.time + 600_000), nextPrivateState: v(next) });
  for (const id of ['s1', 's2', 's3', 's4']) await a.vault.forContract(A1).set(id, v(1));
  for (const [id, tx] of [['s1', 'cafe0101'], ['s2', 'cafe0102'], ['s3', 'cafe0103']]) await press(a, id, tx, 2);
  const s1 = await refuseAside(a, 's1'); await a.journal.put({ ...s1, noResend: s1.refused } as any); // s1: aside only, slot empty; the wallet had taken it before (I174)
  const e2 = (await a.journal.get(k('s2')))!;                            // s2: refused, still in its slot
  await a.journal.remove(k('s2'), e2.id); await a.journal.create({ ...e2, refused: new Date(net.time).toISOString() } as any);
  const s3 = await refuseAside(a, 's3'); await press(a, 's3', 'cafe0104', 3); // s3: a later call went past a refused one
  const e3 = (await a.journal.get(k('s3')))!; await a.journal.remove(k('s3'), e3.id); await a.journal.create({ ...e3, passedRefused: [s3.id] } as any);
  await a.journal.put({ ...s3, passedBy: e3.id } as any);
  const { file, skipped, carried } = await backup(a);
  assert.deepEqual([skipped, carried], [[], 4]);
  const marks = async (d: Dev) => (await d.journal.list()).entries.map((e) => JSON.stringify([e.key, e.id, e.slot, !!e.refused, !!e.noResend, e.passedBy, e.passedRefused, e.txIds])).sort();
  const b = await device(net, 'B');
  const rep = await inspectBackup(file, ctx(b));
  assert.deepEqual(['s1', 's2', 's3', 's4'].map((id) => { const r = rowOf(rep, k(id)); return [r.verdict, !!r.refusedOnly]; }), [['carried', true], ['carried', true], ['carried', false], ['fresh', false]]);
  await imp(b, file, k('s1'), 'carried');
  assert.deepEqual(await marks(b), await marks(a), 'the same calls with the same marks');
  for (const id of ['s1', 's2', 's3', 's4']) assert.deepEqual(await b.vault.forContract(A1).get(id), v(1), id);
  // the same file again (an import that was cut off and is run once more): the calls are known, nothing is written twice
  const r = await imp(b, file, k('s3'), 'carried'); assert.equal(r.carriedEntry, 'resumed'); assert.deepEqual(await marks(b), await marks(a));
  // cut between the call beside the slot and the one in it: the next import of the file goes on from there
  const cut = await device(net, 'E'); let opened = 0;
  const dying = { ...cut.guard, open: async (o: any) => { if (opened++ === 1) throw new Error('cut'); return cut.guard.open(o); }, pending: () => cut.guard.pending(), reconcile: () => cut.guard.reconcile() };
  await importBackup(file, ctx(cut, { guard: dying as any, contracts: [A1] })).catch(() => {});
  assert.ok((await cut.journal.list()).entries.length > 0 && (await cut.journal.list()).entries.length < 4);
  await imp(cut, file, k('s3'), 'carried'); assert.deepEqual(await marks(cut), await marks(a)); assert.deepEqual(await cut.vault.forContract(A1).get('s3'), v(1));
  // a device with a refused call the file does not know: busy, as before
  const c = await device(net, 'C'); await press(c, 's1', 'beef0101', 7); await refuseAside(c, 's1'); await imp(c, file, k('s1'), 'busy'); assert.equal(await c.vault.forContract(A1).get('s1'), null);
  // both land: a conflict for a person on either device, never in silence
  net.landed.set('cafe0103', 'SucceedEntirely'); net.landed.set('cafe0104', 'SucceedEntirely');
  const told = async (d: Dev) => (await d.guard.reconcile()).filter((x) => lockKeyOf(x.key) === k('s3')).map((x) => [x.key, x.outcome, x.reason]).sort();
  const [onA, onB] = [await told(a), await told(b)];
  assert.deepEqual(onB, onA); assert.deepEqual(onA.map((x) => x[1]).sort(), ['conflict', 'stored'], JSON.stringify(onA));
  assert.deepEqual(await b.vault.forContract(A1).get('s3'), await a.vault.forContract(A1).get('s3'));
});

test('real vault (I151, review 2026-12-25): a carried refused call never comes beside a call of this device that does not know it', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  const press = (d: Dev, tx: string) => d.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: [tx], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
  await a.vault.forContract(A1).set('s1', v(1)); await importBackup((await backup(a)).file, ctx(b));
  await press(a, 'cafe0501'); await refuseAside(a, 's1'); const { file } = await backup(a);
  const rep = await importBackup(file, ctx(b, { beforeWrite: async () => { await press(b, 'beef0501'); } } as any));
  assert.equal(rowOf(rep, k('s1')).outcome, 'error'); assert.notEqual(rep.applied, 'all');
  assert.deepEqual((await b.journal.list()).entries.map((e) => [e.key, e.txIds]), [[k('s1'), ['beef0501']]], 'only the call of this device');
});

test('real vault (I151, review 2026-12-25): a refused call that steps aside and lands while the backup is read: the key is left out, never a whole file that lacks it', async () => {
  const net = new FakeNet(), a = await device(net, 'A');
  await a.vault.forContract(A1).set('s1', v(1));
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: ['cafe0601'], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
  let lists = 0, gets = 0;
  const journal = new Proxy(a.journal, { get: (t: any, p) => {
    if (p === 'list') return async () => { if (++lists === 2) { net.landed.set('cafe0601', 'SucceedEntirely'); await a.guard.reconcile(); } return t.list(); };
    if (p === 'get') return async (key: string) => { if (key === k('s1') && ++gets === 1) await refuseAside(a, 's1'); return t.get(key); };
    return typeof t[p] === 'function' ? t[p].bind(t) : t[p];
  } });
  const r = await backup(a, { journal }); assert.deepEqual([r.skipped.map((x) => [x.key, x.reason]), r.carried], [[[k('s1'), 'busy']], 0]);
  assert.deepEqual(await a.vault.forContract(A1).get('s1'), v(2)); assert.deepEqual((await backup(a)).skipped, [], 'the next one holds it');
});

test('real vault (I35, ACCEPT-R3A): a call the wallet refused that landed: after reconcile() the key with its marker is exported and nothing is carried; the import onto it is busy until acknowledge()', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), c = await device(net, 'C');
  await a.vault.forContract(A1).set('s1', v(1)); await c.vault.forContract(A1).set('s1', v(5));
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: ['cafe0301'], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
  const e = (await a.journal.get(k('s1')))!; await a.journal.remove(k('s1'), e.id); await a.journal.create({ ...e, refused: new Date(net.time).toISOString() } as any);
  net.landed.set('cafe0301', 'SucceedEntirely'); // the wallet relayed it after all
  const [s] = await a.guard.reconcile(); assert.deepEqual([s.outcome, s.reason, s.journal], ['stored', 'refused-landed', 'kept'], s.detail);
  assert.ok((await a.journal.get(k('s1')))?.landed, 'the marker of the real guard');
  const { file, skipped, carried } = await backup(a); assert.deepEqual([skipped, carried], [[], 0]);
  assert.equal((await openFile(file, BPW)).journal.length, 0);
  const b = await device(net, 'B'); assert.equal((await imp(b, file, k('s1'), 'fresh')).outcome, 'written'); assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
  const other = (await backup(c)).file;
  assert.match((await imp(a, other, k('s1'), 'busy')).detail, /landed after all.*guard\.acknowledge\(\)/); assert.deepEqual(await a.vault.forContract(A1).get('s1'), v(2));
  await a.guard.acknowledge(k('s1'), { id: e.id }); await imp(a, other, k('s1'), 'diverged');
});

test('real vault (I35 S8): import onto a device with a refused call moved aside on that key -> busy, nothing written; once it settled -> carried', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  await a.vault.forContract(A1).set('s1', v(1));
  const tx = 'cafe0201';
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: [tx], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
  const { file, carried } = await backup(a);
  assert.equal(carried, 1);
  // B: a call of its own on s1 that the wallet refused, moved aside by a later call that has since settled
  await b.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: ['beef0201'], ttl: new Date(net.time + 120_000), nextPrivateState: v(7) });
  const side = await refuseAside(b, 's1');
  assert.deepEqual((await b.guard.pending()).entries.map((e) => [e.key, e.slot]), [[side.key, k('s1')]]);
  const r = await imp(b, file, k('s1'), 'busy');
  assert.match(r.detail, /moved aside/); assert.equal(r.changed, false);
  assert.equal(await b.vault.forContract(A1).get('s1'), null, 'nothing written');
  assert.deepEqual((await b.guard.pending()).entries.map((e) => e.key), [side.key], 'the carried call is not journaled beside it');
  // the refused call never lands: chain time passes its TTL + margin; reconcile() drops it; the import now carries
  net.time += 600_000;
  const rec = await b.guard.reconcile();
  assert.deepEqual(rec.map((x) => [x.key, x.outcome]), [[side.key, 'dropped']]);
  net.time -= 600_000; // the carried call's TTL is still ahead
  net.landed.set(tx, 'SucceedEntirely');
  const r2 = await imp(b, file, k('s1'), 'carried');
  assert.equal(r2.carriedEntry, 'written'); assert.equal(r2.outcome, 'stored');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
});

test('real vault (I35 S8): a refused call moved aside on the key between the verdict and open() -> that key "race", the carried call not journaled', async () => {
  const net = new FakeNet();
  const a = await device(net, 'A'), b = await device(net, 'B');
  await a.vault.forContract(A1).set('s1', v(1));
  await a.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: ['cafe0401'], ttl: new Date(net.time + 600_000), nextPrivateState: v(2) });
  const { file } = await backup(a);
  let calls = 0;
  const guard = {
    pending: async () => { const p = await b.guard.pending(); return ++calls === 1 ? p : { ...p, entries: [...p.entries, { key: sideKey(k('s1'), 'x1'), id: 'x1', contractAddress: A1, privateStateId: 's1', slot: k('s1') }] }; },
    open: (spec: any) => b.guard.open(spec), reconcile: () => b.guard.reconcile(),
  };
  const rep = await importBackup(file, ctx(b, { guard }));
  const r = rowOf(rep, k('s1'));
  assert.equal(r.verdict, 'carried'); assert.equal(r.outcome, 'race'); assert.equal(r.carriedEntry, 'not-written'); assert.match(r.detail, /moved aside/);
  assert.ok(calls >= 2, 'asked again before open()');
  assert.equal((await b.guard.pending()).entries.length, 0, 'nothing journaled');
  assert.equal(await b.vault.forContract(A1).get('s1'), null, 'nothing written');
});

test('real vault (I35 S8, limit): guard.open({ phase: \'submitted\' }) beside a refused call moved aside does not mark it as passed (no passedRefused); both landing -> the opened call stored, the aside one conflict (not double-landing); portable does not reach this (busy above)', async () => {
  const net = new FakeNet();
  const b = await device(net, 'B');
  await b.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: ['beef0301'], ttl: new Date(net.time + 600_000), nextPrivateState: v(7) });
  const side = await refuseAside(b, 's1');
  const o = await b.guard.open({ contractAddress: A1, privateStateId: 's1', circuitId: 'vote', txIds: ['cafe0301'], ttl: new Date(net.time + 600_000), nextPrivateState: v(2), phase: 'submitted', prevHash: side.prevHash } as any);
  assert.equal(o.opened, true);
  const opened = (await b.journal.get(k('s1')))!;
  assert.equal(opened.passedRefused, undefined, 'the src limit (ACCEPT-S8 "남은 틈"): the aside refused call is not recorded on the opened entry');
  const asideNow = (await b.journal.get(side.key))!;
  assert.equal(asideNow.passedBy, undefined, 'nor is the aside entry marked passedBy');
  // both land: the opened call is saved as if alone; the refused one then reads conflict (no 'double-landing' reason)
  net.landed.set('beef0301', 'SucceedEntirely'); net.landed.set('cafe0301', 'SucceedEntirely');
  const rows = await b.guard.reconcile();
  assert.deepEqual(rows.map((x) => [x.key === k('s1') ? 'slot' : 'aside', x.outcome, x.reason ?? null]), [['slot', 'stored', null], ['aside', 'conflict', null]]);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
});

await finish('portable over the real vault');
