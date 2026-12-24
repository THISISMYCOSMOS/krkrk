// Export side of portable (CONTRACTS 2.3, 2.2.2, 7): what is skipped and why, the journal read before the state
// (2.3.2, V-I13, PROBE-Q1 X8), foreign-network -> archive only (2.3.4), offline / weak password refusals, tombstones,
// and the interop check of CONTRACTS 7: the inner export is a plain official PrivateStateExport that the bare official
// Level store imports.
//   node test/portable.export.ts
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { FakeNet, makeDevice, pendingCall, sk, test, finish, A1, A2, BPW, NETWORK_ID, backupOf, doImport, rowOf, openPayload, forge, type Device } from './portable.fixture.ts';
import { keyOf, sideKey, stateHash } from './portable.src.ts';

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
  assert.deepEqual(why, { [k1]: 'busy', [k2]: 'busy', [kx]: 'busy', [sk(a, A2, 'y')]: 'outside-range', [sk(a, A2, 'z')]: 'no-scope' });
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

// ACCEPT-R3A (accept-r3a/probes/portable-marker.ts): a wallet-refused call that landed and was saved leaves a marker
// (JournalEntry.landed) until the app has told its user. Its state is saved and nothing is open, so the key is exported
// (it was skipped 'busy' until acknowledge()); on import the marker still blocks its key, with the way out named.
test('I35: a landed marker (in the slot, moved aside, unscoped) does not keep a key out of the backup and is not carried; a refused call not seen landed still does', async () => {
  const { net, a } = await source();
  const at = new Date(net.time).toISOString();
  const mark = (key: string, psid: string, addr: string, st: unknown, over: object = {}) => a.journal.m.set(key, JSON.stringify({ circuitId: 'c', owner: { pid: 1, host: 'h', run: 'r' }, createdAt: at, updatedAt: at, key, id: `m-${psid}`,
    contractAddress: addr, privateStateId: psid, phase: 'submitted', scope: a.accountId, network: net.genesisHash, txIds: ['ab'], ttl: at, prevHash: 'p', nextHash: stateHash(st), nextPrivateState: null, refused: 'User rejected', landed: at, ...over }));
  const k1 = sk(a, A1, 's1'), k2 = sk(a, A1, 's2'), kx = sk(a, A2, 'x');
  mark(k1, 's1', A1, v(1));                                                                   // in its slot
  mark(sideKey(k2, 'm-s2'), 's2', A1, v(2), { slot: k2 });                                    // moved aside by a later call
  mark(keyOf(A2, 'x'), 'x', A2, v(3), { scope: undefined });                                  // journaled without a scope
  const r = await backupOf(a);
  assert.deepEqual(r.skipped, []); assert.equal(r.carried, 0);
  const p = await openPayload(r.file); assert.deepEqual(p.journal, []);
  assert.deepEqual(p.contracts.flatMap((c: any) => c.points.map((pt: any) => pt.privateStateId)).sort(), ['s1', 's2', 'x']);
  // the marker stays here, but the file names the keys (2.3.5): the device that imports them cannot know it otherwise
  assert.deepEqual(p.untold.sort(), [k1, k2, kx].sort());
  const b = await makeDevice('B', net); const got = await doImport(b, r.file); assert.deepEqual(got.rows.filter((x) => x.untold).map((x) => x.key).sort(), [k1, k2, kx].sort()); assert.equal(b.journal.m.size, 0, 'no marker is made there');
  assert.equal((await openPayload((await backupOf((await source()).a)).file)).untold, undefined, 'absent when there is none');
  for (const bad of ['x', [1], {}]) assert.equal(rowOf(await doImport(b, await forge(r.file, (q) => { q.untold = bad; }))).verdict, 'unreadable', JSON.stringify(bad));
  // the same three without `landed`: refused, maybe still landing -> skipped as before
  mark(k1, 's1', A1, v(1), { landed: undefined }); mark(sideKey(k2, 'm-s2'), 's2', A1, v(2), { slot: k2, landed: undefined }); mark(keyOf(A2, 'x'), 'x', A2, v(3), { scope: undefined, landed: undefined });
  assert.deepEqual((await backupOf(a)).skipped.map((x) => [x.key, x.reason]).sort(), [[k1, 'busy'], [k2, 'busy'], [kx, 'no-scope']].sort());
});
test('I35: importing onto a key with a landed marker (in the slot or moved aside) is busy, says to tell the user and acknowledge(), never "reconcile() it"; after acknowledge() it imports', async () => {
  const net = new FakeNet(); const src = await makeDevice('S', net); await src.vault.forContract(A1).set('s1', v(5)); const { file } = await backupOf(src);
  for (const where of ['slot', 'aside']) {
    const b = await makeDevice(`B-${where}`, net); const key = sk(b, A1, 's1'); const at = new Date(net.time).toISOString();
    const e = { circuitId: 'c', owner: { pid: 1, host: 'h', run: 'r' }, createdAt: at, updatedAt: at, id: 'mk1', contractAddress: A1, privateStateId: 's1', phase: 'submitted', scope: b.accountId, network: net.genesisHash, txIds: ['ab'], ttl: at, prevHash: 'p', nextHash: 'n', nextPrivateState: null, refused: 'User rejected', landed: at };
    const at2 = where === 'slot' ? key : sideKey(key, 'mk1');
    b.journal.m.set(at2, JSON.stringify({ ...e, key: at2, ...(where === 'aside' ? { slot: key } : {}) }));
    const r = rowOf(await doImport(b, file), key);
    assert.equal(r.verdict, 'busy', where); assert.match(r.detail, /landed after all.*guard\.acknowledge\(\)/); assert.doesNotMatch(r.detail, /reconcile\(\)/); assert.equal(r.changed, false);
    assert.equal(await b.vault.forContract(A1).get('s1'), null, `${where}: nothing written`);
    assert.equal((await b.guard.acknowledge(key, { id: 'mk1' }))?.action, 'acknowledge');
    assert.equal(rowOf(await doImport(b, file), key).verdict, 'fresh', where); assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(5));
  }
});

test('I50: a marker of a call nobody refused (in the slot or aside) holds up no import, also of a carried call; the request fingerprint is carried with it (I144), inside the seal', async () => {
  const net = new FakeNet(); const src = await makeDevice('S', net); await src.vault.forContract(A1).set('s1', v(5));
  const p = await pendingCall(src, A1, 's1', v(6)); const k = sk(src, A1, 's1'); src.journal.m.set(k, JSON.stringify({ ...JSON.parse(src.journal.m.get(k)!), req: `${'5a'.repeat(32)}.${'c3'.repeat(32)}` }));
  const { file, carried } = await backupOf(src); assert.equal(carried, 1);
  const pay = await openPayload(file); assert.equal(pay.journal[0].req, `${'5a'.repeat(32)}.${'c3'.repeat(32)}`); assert.ok(!file.includes('c3'.repeat(32)));
  for (const where of ['slot', 'aside']) {
    const b = await makeDevice(`M-${where}`, net); const key = sk(b, A1, 's1'); const at = new Date(net.time).toISOString(); const at2 = where === 'slot' ? key : sideKey(key, 'mk1');
    b.journal.m.set(at2, JSON.stringify({ key: at2, ...(where === 'aside' ? { slot: key } : {}), circuitId: 'c', owner: { pid: 1, host: 'h', run: 'r' }, createdAt: at, updatedAt: at, id: 'mk1', contractAddress: A1, privateStateId: 's1', phase: 'submitted', scope: b.accountId, network: net.genesisHash, txIds: ['ab'], ttl: at, prevHash: 'p', nextHash: 'n', refused: '', landed: at }));
    const r = rowOf(await doImport(b, file), key);
    assert.deepEqual([r.verdict, r.carriedEntry, r.changed], ['carried', 'written', true], `${where}: ${r.detail}`);
    const left = (await b.guard.pending()).entries.map((e) => [e.id, e.key, e.landed !== undefined]).sort();
    assert.deepEqual(left, [['mk1', sideKey(key, 'mk1'), true], [p.id, key, false]].sort(), 'the carried call has the slot, the marker is beside it');
  }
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
