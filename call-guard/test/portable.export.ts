// Export side of portable (CONTRACTS 2.3, 2.2.2, 7): what is skipped and why, the journal read before the state
// (2.3.2, V-I13, PROBE-Q1 X8), foreign-network -> archive only (2.3.4), offline / weak password refusals, tombstones,
// and the interop check of CONTRACTS 7: the inner export is a plain official PrivateStateExport that the bare official
// Level store imports.
//   node test/portable.export.ts
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { FakeNet, makeDevice, pendingCall, sk, test, finish, A1, A2, BPW, NETWORK_ID, backupOf, doImport, rowOf, openPayload, type Device } from './portable.fixture.ts';
import { keyOf } from './portable.src.ts';

const v = (n: number, tag = 'v') => ({ votes: BigInt(n), tag });

async function source() {
  const net = new FakeNet();
  const a = await makeDevice('A', net);
  await a.vault.forContract(A1).set('s1', v(1));
  await a.vault.forContract(A1).set('s2', v(2));
  await a.vault.forContract(A2).set('x', v(3));
  return { net, a };
}

test('2.3.1-2.3.3: skipped busy (built entry, unreadable entry, unscoped entry, entry of another network) and outside-range; submitting carried', async () => {
  const { net, a } = await source();
  const now = new Date(net.time).toISOString();
  const base = { circuitId: 'c', owner: { pid: 1, host: 'h', run: 'r' }, createdAt: now, updatedAt: now };
  const k1 = sk(a, A1, 's1'), k2 = sk(a, A1, 's2'), kx = sk(a, A2, 'x');
  // s1: a call still before submit (built)
  a.journal.m.set(k1, JSON.stringify({ ...base, key: k1, id: 'b1', contractAddress: A1, privateStateId: 's1', phase: 'built', scope: a.accountId }));
  // s2: an unreadable entry
  a.journal.m.set(k2, '{broken');
  // x: a submitted entry of another network (never carried, 2.2.2)
  a.journal.m.set(kx, JSON.stringify({ ...base, key: kx, id: 'n1', contractAddress: A2, privateStateId: 'x', phase: 'submitted', scope: a.accountId, network: 'cd'.repeat(32), txIds: ['ab'], ttl: now, prevHash: 'p', nextHash: 'n', nextPrivateState: null }));
  // y: outside I26 (Map), stored through the vault ('opaque')
  await a.vault.forContract(A2).set('y', new Map([['k', 1]]));
  // z: an unscoped call still open on the pair (I29)
  await a.vault.forContract(A2).set('z', v(4));
  const legacy = keyOf(A2, 'z');
  a.journal.m.set(legacy, JSON.stringify({ ...base, key: legacy, id: 'u1', contractAddress: A2, privateStateId: 'z', phase: 'submitted', txIds: ['ab'], ttl: now }));
  // w: a call submitting: carried
  await a.vault.forContract(A2).set('w', v(5));
  const pw = await pendingCall(a, A2, 'w', v(6));
  const r = await backupOf(a);
  const why = Object.fromEntries(r.skipped.map((s) => [s.key, s.reason]));
  assert.deepEqual(why, { [k1]: 'busy', [k2]: 'busy', [kx]: 'busy', [sk(a, A2, 'y')]: 'outside-range', [sk(a, A2, 'z')]: 'busy' });
  assert.equal(r.carried, 1);
  const p = await openPayload(r.file);
  assert.deepEqual(p.journal.map((e: any) => e.key), [pw.key]);
  assert.equal(p.journal[0].nextPrivateState.votes, 6n, 'the whole entry, next state included (2.3.3)');
  const ids = p.contracts.flatMap((c: any) => c.points.map((pt: any) => pt.privateStateId)).sort();
  assert.deepEqual(ids, ['w']);
});

test('2.3.2 / V-I13: per key the journal is read before the vault; a call settled in between is still carried (X8)', async () => {
  const { net, a } = await source();
  const p = await pendingCall(a, A1, 's1', v(10));
  const log: string[] = [];
  const journal = { ...a.journal, get: async (k: string) => { log.push(`journal:${k.slice(0, 6)}`); return a.journal.get(k); }, list: () => a.journal.list(), create: (e: any) => a.journal.create(e), put: (e: any) => a.journal.put(e), remove: (k: string, id?: string) => a.journal.remove(k, id) };
  let settledBetween = false;
  const port = {
    ...a.port,
    meta: async (slot: any) => {
      log.push(`meta:${slot.key.slice(0, 6)}`);
      // the call lands and the device saves it right after its entry was read and before its state is read
      if (slot.key === p.key && !settledBetween) {
        settledBetween = true;
        net.landed.set(p.tx, 'SucceedEntirely');
        const rs = await a.guard.reconcile();
        assert.equal(rs[0].outcome, 'stored');
      }
      return a.port.meta(slot);
    },
    read: async (slot: any) => { log.push(`read:${slot.key.slice(0, 6)}`); return a.port.read(slot); },
  };
  const r = await backupOf(a, { journal: journal as never, vault: port as never });
  for (const k of [sk(a, A1, 's1'), sk(a, A1, 's2'), sk(a, A2, 'x')]) {
    const t = k.slice(0, 6);
    const j = log.indexOf(`journal:${t}`), m = log.indexOf(`meta:${t}`);
    assert.ok(j >= 0 && m > j, `journal before vault for ${t}: ${log.join(' ')}`);
  }
  assert.equal(r.carried, 1, 'the entry read first is carried');
  const q = await openPayload(r.file);
  const pt = q.contracts.find((c: any) => c.contractAddress === A1).points.find((x: any) => x.privateStateId === 's1');
  assert.equal(pt.stateHash, q.journal[0].nextHash, 'the state read after it is the saved next state');
  // on a fresh device the carried entry finds it already saved: stored, nothing left
  const b = await makeDevice('B', net);
  const rep = await doImport(b, r.file);
  assert.equal(rowOf(rep, sk(b, A1, 's1')).outcome, 'stored');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(10));
  assert.equal((await b.guard.pending()).entries.length, 0);
});

test('2.3.4: a vault on another network makes only an archive, under the recorded network', async () => {
  const { a } = await source();
  const old = { networkId: NETWORK_ID, genesis: 'ee'.repeat(32) };
  await a.vault.recordNetwork(old);
  await assert.rejects(backupOf(a), { name: 'BackupExportError', message: /foreign-network/ });
  const r = await backupOf(a, { kind: 'archive' });
  const p = await openPayload(r.file);
  assert.equal(p.kind, 'archive'); assert.deepEqual(p.network, old);
  assert.equal(p.contracts.length, 2);
  await assert.rejects(backupOf(a, { kind: 'archive', keys: [{ contractAddress: A1, privateStateId: 's1' }] }), { name: 'BackupExportError' });
});

test('2.2.1 / 1.5.2: offline -> ExportOfflineError; a weak backup password -> BackupExportError; chosen keys', async () => {
  const { net, a } = await source();
  net.offline = true;
  await assert.rejects(backupOf(a), { name: 'ExportOfflineError' });
  net.offline = false;
  await assert.rejects(backupOf(a, { password: 'short-password' }), { name: 'BackupExportError', message: /policy/ });
  await assert.rejects(backupOf(a, { password: 'aaaaaaaaaaaaaaaaaaaaaaaa' }), { name: 'BackupExportError', message: /policy/ });
  const r = await backupOf(a, { keys: [{ contractAddress: A1.toUpperCase(), privateStateId: 's2' }] });
  const p = await openPayload(r.file);
  assert.deepEqual(p.contracts.map((c: any) => [c.contractAddress, c.points.map((x: any) => x.privateStateId)]), [[A1, ['s2']]]);
  await assert.rejects(backupOf(a, { keys: [{ contractAddress: A1, privateStateId: 'none' }] }), { name: 'BackupExportError', message: /no private state/ });
  assert.ok(!JSON.stringify(p).includes('cursor') && !JSON.stringify(p).includes('startIndex'), '0.9: no indexer ids or cursors');
  assert.deepEqual(Object.keys(p.anchor).sort(), ['blockHash', 'chainTime', 'height']);
});

test('tombstones: a deleted key travels as a point with a null export; the payload names the network and the account', async () => {
  const { net, a } = await source();
  await a.vault.forContract(A2).remove('x');
  const p = await openPayload((await backupOf(a)).file);
  const c2 = p.contracts.find((c: any) => c.contractAddress === A2);
  assert.equal(c2.export, null);
  assert.deepEqual(c2.points.map((x: any) => [x.privateStateId, x.tombstone, x.stateHash]), [['x', true, 'absent']]);
  assert.deepEqual(p.network, { networkId: NETWORK_ID, genesis: net.genesisHash });
  assert.equal(p.source.scope, a.accountId); assert.equal(p.source.vaultId, a.vault.vaultId);
  assert.equal(p.v, 2);
});

test('CONTRACTS 7 interop: the inner export is an official PrivateStateExport the bare official Level store imports', async () => {
  const { a } = await source();
  const p = await openPayload((await backupOf(a)).file);
  const c1 = p.contracts.find((c: any) => c.contractAddress === A1);
  assert.deepEqual(Object.keys(c1.export).sort(), ['encryptedPayload', 'format', 'salt']);
  const db = new MemoryLevel<string, string>();
  const bare = levelPrivateStateProvider<string, unknown>({ levelFactory: () => db as never, midnightDbName: 'bare', accountId: 'someone', privateStoragePasswordProvider: () => 'Bare-Store-Pass-6t&' });
  const res = await bare.forContract(A1).importPrivateStates(c1.export, { password: BPW });
  assert.equal(res.imported, 2);
  assert.deepEqual(await bare.forContract(A1).get('s1'), v(1));
  assert.deepEqual(await bare.forContract(A1).get('s2'), v(2));
  assert.equal(await bare.forContract(A1).get('cg~m~x'), null, 'no vault meta inside the app export (V-I6)');
});

await finish('portable export');
void (null as unknown as Device);
