// P1 (COMPLETION-CRITERIA-V2 4.3 ③, CONTRACTS 3, 7): the ten import verdicts, table-driven, and every hole
// FABLE-REVIEW-CONTRACTS named. Per row: the verdict, and "nothing changed" or "exactly this key changed" (V-I12),
// checked on a snapshot of the subject key, two bystander keys (one in the vault only, one in the backup), the index
// and every journal entry.
//   node test/portable.verdicts.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { decode, encode } from '../src/core/codec.ts';
import {
  FakeNet, makeDevice, cloneDb, pendingCall, snapshot, diff, sk, test, finish, A1, A2, BPW, NETWORK_ID, H, stateHash,
  backupOf, inspect, doImport, rowOf, forge, officialExport, openPayload, type Device,
} from './portable.fixture.ts';
import { keyOf, LEDGER_ERA, sideKey } from './portable.src.ts';
import { relation, type ImportChoice, type ImportReport, type PortMeta } from '../portable/index.ts';
import { stepOf } from '../portable/format.ts';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';

/** An official SigningKeyExport (Level 6.0.0) of the given keys, made outside portable. */
async function signingExport(keys: Record<string, unknown>) {
  const db = new MemoryLevel<string, string>();
  const p = levelPrivateStateProvider<string, unknown>({ levelFactory: () => db as never, midnightDbName: 'forge-signing', accountId: 'forge', privateStoragePasswordProvider: () => BPW });
  for (const [addr, k] of Object.entries(keys)) await p.setSigningKey(addr, k as never);
  const ex = await p.exportSigningKeys({ password: BPW });
  await p.invalidateEncryptionCache();
  return ex;
}

const S1 = { contractAddress: A1, privateStateId: 's1' }, S2 = { contractAddress: A1, privateStateId: 's2' }, X = { contractAddress: A2, privateStateId: 'x' };
const UNIVERSE = [S1, S2, X, { contractAddress: A1 }, { contractAddress: A2 }]; // three state keys and two signing keys
const v = (n: number, tag = 'v') => ({ votes: BigInt(n), tag, bytes: new Uint8Array([n & 255, 1]) });

/**
 * Run one import (or inspect) and check the subject row's verdict, then every row against the snapshot diff (V-I12):
 * a row with changed false left its key (state, meta, journal entry) as it was; a row with changed true moved its key;
 * nothing moved that no changed row names (the index only grows by a changed row's key).
 */
async function row(dev: Device, file: string, o: { key?: string; verdict: string; changed: boolean; choices?: Record<string, ImportChoice>; extra?: any; inspectOnly?: boolean }): Promise<ImportReport> {
  const before = await snapshot(dev, UNIVERSE);
  const rep = o.inspectOnly ? await inspect(dev, file, o.extra) : await doImport(dev, file, o.choices, o.extra);
  const r = rowOf(rep, o.key);
  assert.equal(r.verdict, o.verdict, `verdict (${r.detail})`);
  if (!o.inspectOnly) assert.equal(r.changed, o.changed, `changed (${r.detail})`);
  const d = diff(before, await snapshot(dev, UNIVERSE));
  const moved = new Set<string>();
  for (const x of rep.rows) {
    if (x.key === undefined) continue;
    const mine = [`slot:${x.key}`, `journal:${x.key}`];
    if (o.inspectOnly || !x.changed) assert.ok(!mine.some((k) => d.includes(k)), `row ${x.verdict} said nothing changed, but ${mine.filter((k) => d.includes(k)).join(', ')} moved`);
    else { assert.ok(mine.some((k) => d.includes(k)), `row ${x.verdict} said its key changed, but it did not`); mine.forEach((k) => moved.add(k)); moved.add('index'); }
  }
  assert.deepEqual(d.filter((k) => !moved.has(k)), [], 'nothing moved that no changed row names');
  if (!o.changed && rep.rows.every((x) => !x.changed)) assert.deepEqual(d, [], 'nothing changed');
  return rep;
}
/** Source device A with s1 (and s2 as a backup bystander), a backup of it, and a target device B. */
async function pair(net = new FakeNet()) {
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  await a.vault.forContract(A1).set('s1', v(1));
  await a.vault.forContract(A1).set('s2', v(50, 'bystander'));
  await b.vault.forContract(A2).set('x', v(9, 'device-only')); // bystander in B's vault, not in any backup
  return { net, a, b };
}

// ---------------------------------------------------------------- 1 unreadable
test('1 unreadable: wrong password, tampering, outer / envelope / inner versions, not JSON, extra outer field', async () => {
  const { a, b } = await pair();
  const { file } = await backupOf(a);
  const o = JSON.parse(file); const box = JSON.parse(o.box);
  const flip = (s: string) => s.slice(0, 20) + (s[20] === 'A' ? 'B' : 'A') + s.slice(21);
  const cases: Array<[string, string, any?]> = [
    ['wrong password', file, { password: 'Other-Pass-Word-8k$' }],
    ['tampered box', JSON.stringify({ ...o, box: JSON.stringify({ ...box, data: flip(box.data) }) })],
    ['tampered salt', JSON.stringify({ ...o, salt: (o.salt[0] === 'a' ? 'b' : 'a') + o.salt.slice(1) })],
    ['outer v 3', JSON.stringify({ ...o, v: 3 })],
    ['format', JSON.stringify({ ...o, format: 'other' })],
    ['extra outer field', JSON.stringify({ ...o, network: 'devnet' })],
    ['envelope v2', JSON.stringify({ ...o, box: JSON.stringify({ ...box, v: 2 }) })],
    ['not JSON', 'garbage'],
    ['inner v 1', await forge(file, (p) => { p.v = 1; })],
    ['inner kind', await forge(file, (p) => { p.kind = 'move'; })],
    ['no network', await forge(file, (p) => { delete p.network; })],
    ['opaque point', await forge(file, (p) => { p.contracts[0].points[0].stateHash = 'opaque'; })],
  ];
  for (const [name, f, extra] of cases) {
    const rep = await row(b, f, { verdict: 'unreadable', changed: false, extra });
    assert.equal(rep.rows.length, 1, name); assert.equal(rep.rows[0].key, undefined, `${name}: a whole-file row has no key`);
  }
});

test('1 unreadable (must-fix 1-3): export count, a point id missing from the export, a state not matching its point', async () => {
  const { a, b } = await pair();
  const { file } = await backupOf(a);
  const p = await openPayload(file);
  const s1 = v(1), s2 = v(50, 'bystander');
  const extraState = await officialExport(A1, { s1, s2, s3: v(3) });
  const missing = await officialExport(A1, { s1 });
  const swapped = await officialExport(A1, { s1: v(2), s2 });
  for (const [name, exp] of [['extra state in the export', extraState], ['point id not in the export', missing], ['state not matching its point', swapped]] as const) {
    assert.ok(p.contracts[0].export, 'live contract');
    await row(b, await forge(file, (q) => { q.contracts[0].export = exp; }), { verdict: 'unreadable', changed: false });
    void name;
  }
  // an export made with another password inside a box sealed with the backup password
  const otherPw = await officialExport(A1, { s1, s2 }, 'Inner-Pass-Word-5m%');
  await row(b, await forge(file, (q) => { q.contracts[0].export = otherPw; }), { verdict: 'unreadable', changed: false });
});

test('1 unreadable (must-fix 4-4): forged carried entries', async () => {
  const { a, b } = await pair();
  await pendingCall(a, A1, 's1', v(2));
  const { file } = await backupOf(a);
  const p = await openPayload(file);
  assert.equal(p.journal.length, 1);
  const e0 = p.journal[0];
  // (a Map cannot even be carried: the file's codec writes it as {}, I26; Infinity survives JSON.parse as 1e999)
  const forgeries: Array<[string, (e: any, q: any) => void]> = [
    ['planted under another key', (e) => { e.privateStateId = 's2'; }], // its key still names s1
    ['key of another account', (e) => { e.key = keyOf(A1, 's1', 'acct-other'); }],
    ['phase built', (e) => { e.phase = 'built'; }],
    ['no tx ids', (e) => { e.txIds = []; }],
    ['no TTL', (e) => { delete e.ttl; }],
    ['no prevHash', (e) => { delete e.prevHash; }],
    ['nextHash not matching', (e) => { e.nextPrivateState = v(99); }],
    ['next state outside I26 (Infinity)', (e) => { e.nextPrivateState = { n: 'INF-MARK' }; e.nextHash = stateHash({ n: null }); }],
    ['another scope', (e) => { e.scope = 'acct-other'; }],
    ['another network', (e) => { e.network = 'cd'.repeat(32); }],
    ['two entries on one key', (_e, q) => { q.journal.push({ ...e0, id: 'second' }); }],
    // I151: S8's marks are carried, but only as the guard writes them
    ['wallet-refused at no time (refused)', (e) => { e.refused = 'yesterday-ish'; }],
    ['taken by the wallet and refused at no time (noResend, I174)', (e) => { e.noResend = 'yesterday-ish'; }],
    ['refused by someone unknown (refusedBy)', (e) => { e.refused = '2026-12-20T00:00:00.000Z'; e.refusedBy = 'me'; }],
    ['moved aside under the slot\'s own key (slot)', (e) => { e.refused = '2026-12-20T00:00:00.000Z'; e.slot = e.key; }],
    ['landed and untold (landed)', (e) => { e.landed = { txHash: 'ab'.repeat(32), blockHeight: 5 }; }],
    ['passed by a later call (passedBy)', (e) => { e.passedBy = 'later'; }],
    ['went past something that is no id (passedRefused)', (e) => { e.passedRefused = [7]; }],
  ];
  for (const [name, f] of forgeries) {
    const forged = await forge(file, (q) => { f(q.journal[0], q); }, BPW, (t) => t.replace('"INF-MARK"', '1e999'));
    const rep = await inspect(b, forged);
    assert.equal(rep.rows[0].verdict, 'unreadable', `${name}: ${rep.rows[0].detail}`);
    await row(b, forged, { verdict: 'unreadable', changed: false });
    assert.match(rep.rows[0].detail, /entr/, name);
  }
});

// ---------------------------------------------------------------- 2 foreign
test('2 foreign: another genesis (restarted network), another networkId, another account', async () => {
  const { net, a, b } = await pair();
  const { file } = await backupOf(a);
  const c = await makeDevice('C', net, { accountId: 'acct-other' });
  await row(c, file, { verdict: 'foreign', changed: false });
  await row(b, file, { verdict: 'foreign', changed: false, extra: { networkId: 'preview' } });
  net.genesisHash = 'ef'.repeat(32); // the network was restarted
  const rep = await row(b, file, { verdict: 'foreign', changed: false });
  assert.match(rep.rows[0].detail, /another \(pre-restart\) network/);
});

// ---------------------------------------------------------------- 3 busy
test('3 busy: unsettled call, unreadable entry, unscoped entry, vault foreign-network, carried era, carried key without a point', async () => {
  const { net, a, b } = await pair();
  const { file } = await backupOf(a);
  const k = sk(b, A1, 's1');
  // (a) an unsettled call on the key on this device
  await pendingCall(b, A1, 's1', v(7));
  await row(b, file, { key: k, verdict: 'busy', changed: false });
  b.journal.m.clear();
  // (b) an unreadable entry on the key
  b.journal.m.set(k, '{not json');
  await row(b, file, { key: k, verdict: 'busy', changed: false });
  b.journal.m.clear();
  // (c) an unscoped (I29) entry on the pair
  const legacy = keyOf(A1, 's1');
  b.journal.m.set(legacy, encode({ key: legacy, id: 'old', contractAddress: A1, privateStateId: 's1', circuitId: 'x', phase: 'submitted', owner: { pid: 1, host: 'h', run: 'r' }, txIds: ['ab'], ttl: new Date(net.time).toISOString(), createdAt: 'x', updatedAt: 'x' }));
  await row(b, file, { key: k, verdict: 'busy', changed: false });
  b.journal.m.clear();
  // (d) the vault is on another network
  const c = await makeDevice('C', net);
  await c.vault.recordNetwork({ networkId: NETWORK_ID, genesis: 'ee'.repeat(32) });
  await row(c, file, { key: sk(c, A1, 's1'), verdict: 'busy', changed: false });
  // (e) a carried call of another ledger era (I37)
  const a10 = await makeDevice('A10', net, { era: 'v10' });
  await a10.vault.forContract(A1).set('s1', v(1));
  await pendingCall(a10, A1, 's1', v(2));
  const f10 = (await backupOf(a10)).file;
  const rep = await row(b, f10, { key: k, verdict: 'busy', changed: false });
  assert.match(rowOf(rep, k).detail, /ledger era v10/);
  assert.equal(LEDGER_ERA, 'v9');
  // (f) a carried entry whose key has no point (the export itself never carries one: it reads entries per vault key)
  const pn = await pendingCall(a, A1, 'nostate', v(3));
  const entry = await a.journal.get(pn.key);
  const plain = (await backupOf(a)).file;
  assert.equal((await openPayload(plain)).journal.length, 0, 'no point, no carried entry');
  const only = await forge(plain, (q) => { q.journal.push(entry); });
  const rep2 = await row(b, only, { key: sk(b, A1, 'nostate'), verdict: 'busy', changed: false });
  assert.match(rowOf(rep2, sk(b, A1, 'nostate')).detail, /holds no state/);
});

test('3 busy (I367): both stand on the very same point, and this device sent a request of its own that the backup knows nothing of -> busy, not "the same"', async () => {
  const { a, b } = await pair(), { file } = await backupOf(a, { keys: [S1] }), k = sk(b, A1, 's1'); await doImport(b, file); await row(b, file, { key: k, verdict: 'same', changed: false });
  await pendingCall(b, A1, 's1', v(7)); assert.equal(rowOf(await row(b, file, { key: k, verdict: 'busy', changed: false }), k).why, 'open-call');
});
test('3 busy exception (3.7): the device already holds the carried call (same id) -> carried, resumed', async () => {
  const { net, a, b } = await pair();
  const p = await pendingCall(a, A1, 's1', v(2));
  // s1 only: carried calls are written after the other keys (N3), so a cut at the first importRecord hits s1 after open()
  const { file } = await backupOf(a, { keys: [S1] });
  const k = sk(b, A1, 's1');
  // first import cut after guard.open(): only the journal entry is on B
  const cut = { ...b, port: { ...b.port, importRecord: async () => { throw Object.assign(new Error('cut'), { name: 'Crash' }); } } };
  await doImport(cut as Device, file).catch(() => {});
  assert.equal((await b.guard.pending()).entries.length, 1);
  net.landed.set(p.tx, 'SucceedEntirely');
  const rep = await row(b, file, { key: k, verdict: 'carried', changed: true });
  const r = rowOf(rep, k);
  assert.equal(r.carriedEntry, 'resumed'); assert.equal(r.outcome, 'stored');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
});

test('3 busy (I42 ①): the device holds the carried id but another call (tx id, next state, start state) -> busy; I900: the same call with a later TTL is that call, and is waited for as long, nothing changed', async () => {
  const { net, a, b } = await pair();
  const p = await pendingCall(a, A1, 's1', v(2));
  const { file } = await backupOf(a, { keys: [S1] }); // s1 only, as above
  const k = sk(b, A1, 's1');
  const cut = { ...b, port: { ...b.port, importRecord: async () => { throw Object.assign(new Error('cut'), { name: 'Crash' }); } } };
  await doImport(cut as Device, file).catch(() => {});
  const held = (await b.guard.pending()).entries;
  assert.equal(held.length, 1); assert.equal(held[0].id, p.id);
  // the same id carrying another call: each field alone makes it another call
  const forged: Array<[string, (e: any) => void]> = [
    ['tx id', (e) => { e.txIds = ['ee' + e.txIds[0].slice(2)]; }],
    ['next state', (e) => { e.nextPrivateState = v(3); e.nextHash = stateHash(v(3)); }],
    ['start state', (e) => { e.prevHash = stateHash(v(7)); }],
  ];
  for (const [what, change] of forged) {
    const other = await forge(file, (q) => { change(q.journal[0]); });
    const rep = await row(b, other, { key: k, verdict: 'busy', changed: false });
    assert.match(rowOf(rep, k).detail, /another call under the carried call's id/, what);
  }
  // I900: an earlier TTL takes nothing back, a later one is learnt, and nothing else of the entry changes
  const mine = async () => (await b.journal.list()).entries.find((e) => e.id === p.id)!, was = await mine(), ttl = Date.parse(was.ttl!);
  for (const [by, want] of [[-1000, ttl], [60_000, ttl + 60_000]] as const) {
    await doImport(cut as Device, await forge(file, (q) => { const e = q.journal[0] as any; e.ttl = new Date(ttl + by).toISOString(); })).catch(() => {});
    assert.deepEqual(await mine(), { ...was, ttl: new Date(want).toISOString() }, String(by));
  }
  // the device's own entry is untouched and still settles as itself
  assert.deepEqual((await b.guard.pending()).entries.map((e) => [e.id, e.txIds, e.nextHash]), held.map((e) => [e.id, e.txIds, e.nextHash]));
  net.landed.set(p.tx, 'SucceedEntirely');
  const rep = await row(b, file, { key: k, verdict: 'carried', changed: true });
  assert.equal(rowOf(rep, k).carriedEntry, 'resumed'); assert.equal(rowOf(rep, k).outcome, 'stored');
});

// ---------------------------------------------------------------- 4 same, 5 fresh, 6 newer
test('5 fresh (empty device, sourceMayContinue) then 4 same (imported again)', async () => {
  const { a, b } = await pair();
  const { file } = await backupOf(a);
  const k = sk(b, A1, 's1');
  const rep = await row(b, file, { key: k, verdict: 'fresh', changed: true });
  assert.equal(rowOf(rep, k).sourceMayContinue, true);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  await row(b, file, { key: k, verdict: 'same', changed: false });
});

test('6 newer: same lineage (source wrote on), and through the backup\'s ancestry (forked from the device)', async () => {
  const { a, b } = await pair();
  const f1 = (await backupOf(a)).file;
  await doImport(b, f1);
  await a.vault.forContract(A1).set('s1', v(2));
  const f2 = (await backupOf(a)).file;
  const k = sk(b, A1, 's1');
  await row(b, f2, { key: k, verdict: 'newer', changed: true });
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
  // B writes (forks from A's lineage), backs up; A imports: A's point is in B's ancestry -> newer
  await b.vault.forContract(A1).set('s1', v(3));
  const fb = (await backupOf(b)).file;
  const rep = await row(a, fb, { key: sk(a, A1, 's1'), verdict: 'newer', changed: true });
  assert.ok(rowOf(rep, sk(a, A1, 's1')).backup!.lineage.startsWith(b.vault.vaultId));
});

test('6 newer tombstone (must-fix 4-3): a deleting backup needs allowDelete with seen', async () => {
  const { a, b } = await pair();
  await doImport(b, (await backupOf(a)).file);
  await a.vault.forContract(A1).remove('s1');
  const ft = (await backupOf(a)).file;
  const k = sk(b, A1, 's1');
  const rep = await row(b, ft, { key: k, verdict: 'newer', changed: false });
  const r = rowOf(rep, k);
  assert.equal(r.needs, 'allowDelete'); assert.equal(r.outcome, 'refused');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  await row(b, ft, { key: k, verdict: 'newer', changed: true, choices: { [k]: { allowDelete: true, seen: r.seen! } } });
  assert.equal(await b.vault.forContract(A1).get('s1'), null);
});

// ---------------------------------------------------------------- 7 older
test('7 older, I419: a refused call that came with the same backup before, and lies beside the slot here as well, is not counted as one that only the backup knows', async () => {
  const { net, a, b } = await pair(), k = sk(a, A1, 's1'), p = await pendingCall(a, A1, 's1', v(2)), e = decode<any>(a.journal.m.get(k)!), side = sideKey(k, p.id);
  a.journal.m.delete(k); a.journal.m.set(side, encode({ ...e, key: side, slot: k, refused: new Date(net.time).toISOString() }));
  const { file } = await backupOf(a); assert.equal(rowOf(await doImport(b, file), k).carriedEntry, 'written'); await b.vault.forContract(A1).set('s1', v(3)); // this device went on, and not by that call
  const here = rowOf(await inspect(b, file), k); assert.deepEqual([here.verdict, here.asideHashes, here.passedHashes], ['older', [H(v(2))], [H(v(2))]]);
  b.journal.m.delete(side); const gone = rowOf(await inspect(b, file), k); assert.deepEqual([gone.verdict, gone.asideHashes, gone.passedHashes], ['older', [H(v(2))], undefined], 'one this device has no record of');
});
test('7 older: refused; allowRollback + reason + seen rolls back; afterwards the root\'s backups still relate (must-fix 4-2)', async () => {
  const { a, b } = await pair();
  const f1 = (await backupOf(a)).file;
  await doImport(b, f1);
  await b.vault.forContract(A1).set('s1', v(2));
  await b.vault.forContract(A1).set('s1', v(3));
  const k = sk(b, A1, 's1');
  const rep = await row(b, f1, { key: k, verdict: 'older', changed: false });
  const r = rowOf(rep, k);
  assert.equal(r.needs, 'allowRollback'); assert.equal(r.outcome, 'refused');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(3));
  const rb = await row(b, f1, { key: k, verdict: 'older', changed: true, choices: { [k]: { allowRollback: true, reason: 'test', seen: r.seen! } } });
  assert.match(rowOf(rb, k).detail, /chain may be ahead/);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  const m = await b.port.meta({ kind: 'state', key: k, contractAddress: A1, privateStateId: 's1' });
  assert.ok(m!.ancestry.length >= 2, 'rollback keeps the device and backup points as ancestors');
  await row(b, f1, { key: k, verdict: 'same', changed: false });
  await b.vault.forContract(A1).set('s1', v(4));
  await row(b, f1, { key: k, verdict: 'older', changed: false }); // not unknown
  await a.vault.forContract(A1).set('s1', v(5));
  const f5 = (await backupOf(a)).file;
  await row(b, f5, { key: k, verdict: 'diverged', changed: false }); // both wrote since: not unknown
});

// ---------------------------------------------------------------- 8 diverged
test('8 diverged (3.6): two devices restored from one backup and both wrote (a shared ancestor lineage) -> diverged, never unknown', async () => {
  const { net, a, b } = await pair();
  const c = await makeDevice('C', net);
  const f1 = (await backupOf(a)).file;
  const k = sk(b, A1, 's1');
  await row(b, f1, { key: k, verdict: 'fresh', changed: true });
  await row(c, f1, { key: sk(c, A1, 's1'), verdict: 'fresh', changed: true });
  await b.vault.forContract(A1).set('s1', v(11, 'b')); // B forks off A's lineage (1.2.3)
  await c.vault.forContract(A1).set('s1', v(12, 'c')); // so does C, separately
  const [mb, mc] = [await b.vault.meta(A1, 's1'), await c.vault.meta(A1, 's1')];
  assert.equal(mb!.root, mc!.root); assert.notEqual(mb!.lineage, mc!.lineage);
  assert.equal(mb!.ancestry[0].lineage, mc!.ancestry[0].lineage, 'both keep A\'s lineage as their ancestor');
  const fc = (await backupOf(c)).file;
  const rep = await row(b, fc, { key: k, verdict: 'diverged', changed: false });
  assert.equal(rowOf(rep, k).needs, 'take');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(11, 'b'));
});

test('3.5 R table (pure relation()): every row, top to bottom; \'opaque\' equals nothing, itself included', async () => {
  const P = (lineage: string, generation: number, stateHash: string, ancestry: Array<[string, number, string?]> = [], root = 'r'): PortMeta => ({ root, lineage, generation, stateHash, ancestry: ancestry.map(([l, g, to]) => ({ lineage: l, generation: g, ...(to ? { to } : {}) })) });
  const h1 = 'a'.repeat(64), h2 = 'b'.repeat(64), h3 = 'c'.repeat(64), R = 'request-r', S = 'request-s', T = 'request-t', h1R = stepOf(h1, R), h1S = stepOf(h1, S), h2S = stepOf(h2, S), h3T = stepOf(h3, T);
  const by = (p: PortMeta, id: string, ...past: string[]): PortMeta => ({ ...p, by: stepOf(p.stateHash, id), past });
  const rows: Array<[string, PortMeta | null, PortMeta, string]> = [
    ['no device meta', null, P('L', 1, h1), 'fresh'],
    ['same hash', P('L', 3, h1), P('M', 1, h1, [], 'other root'), 'same'],
    ['opaque on both sides', P('L', 2, 'opaque'), P('L', 2, 'opaque'), 'unknown'],
    ['opaque device, later backup', P('L', 2, 'opaque'), P('L', 3, 'opaque'), 'newer'],
    ['other root', P('L', 1, h1), P('L', 2, h2, [], 'r2'), 'diverged'],
    ['same lineage, backup later', P('L', 1, h1), P('L', 2, h2), 'newer'],
    ['same lineage, backup earlier', P('L', 3, h1), P('L', 2, h2), 'older'],
    ['same lineage, same generation, other hash (clone)', P('L', 2, h1), P('L', 2, h2), 'unknown'],
    ['device lineage in backup ancestry, device not past the fork', P('L', 2, h1), P('M', 3, h2, [['L', 2]]), 'newer'],
    ['device lineage in backup ancestry, device wrote past the fork', P('L', 3, h1), P('M', 4, h2, [['L', 2]]), 'diverged'],
    ['backup lineage in device ancestry, backup not past the fork', P('M', 4, h1, [['L', 2]]), P('L', 2, h2), 'older'],
    ['backup lineage in device ancestry, backup wrote past the fork', P('M', 4, h1, [['L', 2]]), P('L', 3, h2), 'diverged'],
    ['a shared ancestor lineage', P('M', 3, h1, [['L', 2]]), P('N', 3, h2, [['L', 2]]), 'diverged'],
    // I167: both settled the same request from the same state (to: the step the fork was left with), and one of them went on
    ['the device did the first step too, the backup went on', by(P('L', 3, h1), R), P('M', 5, h2, [['L', 2, h1R]]), 'newer'],
    ['the device came to the same value by another request', by(P('L', 3, h1), S), P('M', 5, h2, [['L', 2, h1R]]), 'diverged'],
    ['the device came to the same value by nothing that is known', P('L', 3, h1), P('M', 5, h2, [['L', 2, h1R]]), 'diverged'],
    ['the device did another first step', by(P('L', 3, h2), S), P('M', 5, h3, [['L', 2, h1R]]), 'diverged'],
    ['the device did the first step and one of its own', by(P('L', 4, h2), S, `3 ${h1R}`), by(P('M', 5, h3, [['L', 2, h1R]]), T, `4 ${stepOf(h2, 'request-u')}`, `3 ${h1R}`), 'diverged'],
    // I271: two steps settled by both, and more: the later one came through the very step the other one stands on
    ['the device did two steps too, the backup went on', by(P('L', 4, h2), S, `3 ${h1R}`), by(P('M', 5, h3, [['L', 2, h1R]]), T, `4 ${h2S}`, `3 ${h1R}`), 'newer'],
    ['the backup did two steps too, the device went on', by(P('M', 5, h3, [['L', 2, h1R]]), T, `4 ${h2S}`, `3 ${h1R}`), by(P('L', 4, h2), S, `3 ${h1R}`), 'older'],
    ['the same request at another number of the way', by(P('L', 4, h2), S, `3 ${h1R}`), by(P('M', 6, h3, [['L', 2, h1R]]), T, `5 ${h2S}`, `3 ${h1R}`), 'diverged'],
    ['the backup did the first step too, the device went on', P('M', 5, h2, [['L', 2, h1R]]), by(P('L', 3, h1), R), 'older'],
    ['the backup did the first step and one of its own', P('M', 5, h2, [['L', 2, h1R]]), by(P('L', 4, h3), S, `3 ${h1R}`), 'diverged'],
    ['the backup went on where it was, the device only settled that request', by(P('M', 3, h1, [['L', 2, h1R]]), R), by(P('L', 6, h3), S, `5 ${h2S}`, `3 ${h1R}`), 'newer'],
    ['the device went on where it was, the backup only settled that request', by(P('L', 6, h3), S, `3 ${h1R}`), by(P('M', 3, h1, [['L', 2, h1R]]), R), 'older'],
    ['the backup had the same value there by another request', by(P('M', 3, h1, [['L', 2, h1R]]), R), by(P('L', 6, h3), T, `3 ${h1S}`), 'diverged'],
    ['the backup had that request at another step', by(P('M', 3, h1, [['L', 2, h1R]]), R), by(P('L', 6, h3), T, `4 ${h1R}`), 'diverged'],
    ['the step it names is not that of its value', { ...by(P('L', 3, h1), R), stateHash: h3 }, P('M', 5, h2, [['L', 2, h1R]]), 'diverged'],
    ['both forked there, the device only did that step', by(P('M', 3, h1, [['L', 2, h1R]]), R), P('N', 5, h2, [['L', 2, h1R]]), 'newer'],
    ['both forked there, the backup only did that step', P('M', 5, h2, [['L', 2, h1R]]), by(P('N', 3, h1, [['L', 2, h1R]]), R), 'older'],
    ['both forked there and both went on', by(P('M', 4, h2, [['L', 2, h1R]]), S, `3 ${h1R}`), by(P('N', 4, h3, [['L', 2, h1R]]), T, `3 ${h1R}`), 'diverged'],
    ['forked at two points, the later one had settled that request before', by(P('M', 3, h1, [['L', 2, h1R]]), R), by(P('N', 5, h2, [['L', 4, h2S]]), S, `4 ${h3T}`, `3 ${h1R}`), 'newer'],
    ['forked at two points of one lineage', by(P('M', 3, h1, [['L', 2, h1R]]), R), by(P('N', 5, h2, [['L', 3, h2S]]), S, `4 ${h2S}`), 'diverged'],
    ['an ancestry that names no first step', by(P('L', 3, h1), R), P('M', 5, h2, [['L', 2]]), 'diverged'],
    ['same root, no relation within 16', P('M', 3, h1, [['K', 1]]), P('N', 3, h2, [['J', 1]]), 'unknown'],
  ];
  for (const [what, d, b, want] of rows) assert.equal(relation(d, b), want, what);
});

test('8 diverged: separate roots, and a pre-vault Level state is adopted, never fresh (must-fix 4-1)', async () => {
  const { net, a, b } = await pair();
  const f1 = (await backupOf(a)).file;
  await b.vault.forContract(A1).set('s1', v(7, 'b-own'));
  const k = sk(b, A1, 's1');
  const seenVerify: string[] = [];
  const rep = await row(b, f1, { key: k, verdict: 'diverged', changed: false, extra: { verify: (s: any, about: any) => { seenVerify.push(about.side); return { votes: String(s?.votes) }; } } });
  const r = rowOf(rep, k);
  assert.deepEqual(r.verify, { device: { votes: '7' }, backup: { votes: '1' } });
  assert.equal(r.needs, 'take');
  await row(b, f1, { key: k, verdict: 'diverged', changed: false, choices: { [k]: { take: 'device', seen: r.seen! } } });
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(7, 'b-own'));
  await row(b, f1, { key: k, verdict: 'diverged', changed: true, choices: { [k]: { take: 'backup', seen: r.seen! } } });
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  // a state written straight into Level before the vault existed (no meta): adopted at the verdict, so diverged
  const c = await makeDevice('C', net);
  await c.vault.level.forContract(A1).set('s1', v(8, 'pre-vault'));
  const kc = sk(c, A1, 's1');
  assert.equal((await c.vault.raw(S1)).meta, null, 'no meta before the import');
  const before = await snapshot(c, UNIVERSE);
  const rc = await inspect(c, f1);
  assert.equal(rowOf(rc, kc).verdict, 'diverged');
  const mid = await snapshot(c, UNIVERSE);
  assert.deepEqual(diff(before, mid).filter((x) => x !== `slot:${kc}` && x !== 'index'), [], 'only the adoption meta of that key');
  assert.deepEqual(await c.vault.level.forContract(A1).get('s1'), v(8, 'pre-vault'));
  const ri = await row(c, f1, { key: kc, verdict: 'diverged', changed: false });
  assert.equal(rowOf(ri, kc).outcome, 'refused');
  assert.deepEqual(await c.vault.level.forContract(A1).get('s1'), v(8, 'pre-vault'));
});

// ---------------------------------------------------------------- 9 unknown
test('9 unknown: a cloned vault (same vaultId in two places) and a history beyond 16 forks', async () => {
  const { net, a } = await pair();
  // clone: copy A's storage; both copies write once -> same lineage, same generation, other hash
  const db2 = await cloneDb(a.db);
  const a2 = await makeDevice('A-clone', net, { db: db2, name: 'vault-A-clone' });
  assert.equal(a2.vault.vaultId, a.vault.vaultId);
  await a.vault.forContract(A1).set('s1', v(2, 'original'));
  await a2.vault.forContract(A1).set('s1', v(2, 'clone'));
  const fc = (await backupOf(a2)).file;
  const k = sk(a, A1, 's1');
  const rep = await row(a, fc, { key: k, verdict: 'unknown', changed: false });
  const r = rowOf(rep, k);
  assert.equal(r.device!.lineage, r.backup!.lineage); assert.equal(r.device!.generation, r.backup!.generation);
  await row(a, fc, { key: k, verdict: 'unknown', changed: true, choices: { [k]: { take: 'backup', seen: r.seen! } } });
  // 17 forks between two devices push the first lineage out of the 16-point window
  const p = await makeDevice('P', net), q = await makeDevice('Q', net), c = await makeDevice('C', net);
  await p.vault.forContract(A1).set('s1', v(100));
  await doImport(c, (await backupOf(p, { keys: [S1] })).file); // C holds P's first point and never writes
  let from = p, to = q;
  for (let i = 0; i < 17; i++) {
    await doImport(to, (await backupOf(from, { keys: [S1] })).file);
    await to.vault.forContract(A1).set('s1', v(101 + i)); // fork
    [from, to] = [to, from];
  }
  const far = (await backupOf(from, { keys: [S1] })).file;
  const ru = await row(c, far, { key: sk(c, A1, 's1'), verdict: 'unknown', changed: false });
  assert.equal((await openPayload(far)).contracts[0].points[0].ancestry.length, 16);
  void ru;
});

// ---------------------------------------------------------------- 10 carried
test('10 carried: base fresh (landed -> stored), base newer, base same (not landed -> pending, entry kept)', async () => {
  const { net, a, b } = await pair();
  // base fresh, the call landed: stored on B
  const p1 = await pendingCall(a, A1, 's1', v(2));
  const f1 = (await backupOf(a)).file;
  net.landed.set(p1.tx, 'SucceedEntirely');
  const k = sk(b, A1, 's1');
  const r1 = rowOf(await row(b, f1, { key: k, verdict: 'carried', changed: true }), k);
  assert.equal(r1.base, 'fresh'); assert.equal(r1.outcome, 'stored'); assert.equal(r1.carriedEntry, 'written');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
  assert.equal((await b.guard.pending()).entries.length, 0);
  // base newer: B holds an older point, A (settled first) makes another call
  const { net: n2, a: a2, b: b2 } = await pair();
  await doImport(b2, (await backupOf(a2)).file);
  await a2.vault.forContract(A1).set('s1', v(3));
  const p2 = await pendingCall(a2, A1, 's1', v(4));
  const f2 = (await backupOf(a2)).file;
  n2.landed.set(p2.tx, 'SucceedEntirely');
  const k2 = sk(b2, A1, 's1');
  const r2 = rowOf(await row(b2, f2, { key: k2, verdict: 'carried', changed: true }), k2);
  assert.equal(r2.base, 'newer'); assert.equal(r2.outcome, 'stored');
  assert.deepEqual(await b2.vault.forContract(A1).get('s1'), v(4));
  // base same, not landed: pending, the entry stays on B for the guard to settle later
  const { a: a3, b: b3 } = await pair();
  await doImport(b3, (await backupOf(a3)).file);
  await pendingCall(a3, A1, 's1', v(5));
  const f3 = (await backupOf(a3)).file;
  const k3 = sk(b3, A1, 's1');
  const r3 = rowOf(await row(b3, f3, { key: k3, verdict: 'carried', changed: true }), k3);
  assert.equal(r3.base, 'same'); assert.equal(r3.outcome, 'pending');
  const left = (await b3.guard.pending()).entries;
  assert.equal(left.length, 1); assert.equal(left[0].key, k3); assert.equal(left[0].phase, 'submitted');
});

test('10 / 3.3.2: a carried call under older or diverged is not journaled; take backup journals it (3.7)', async () => {
  const { net, a, b } = await pair();
  await doImport(b, (await backupOf(a)).file);
  await a.vault.forContract(A1).set('s1', v(2));
  const p = await pendingCall(a, A1, 's1', v(3));
  const f = (await backupOf(a)).file;
  await b.vault.forContract(A1).set('s1', v(9, 'b-wrote')); // both wrote after the split: diverged
  const k = sk(b, A1, 's1');
  const r = rowOf(await row(b, f, { key: k, verdict: 'diverged', changed: false }), k);
  assert.equal(r.carriedEntry, 'not-written');
  net.landed.set(p.tx, 'SucceedEntirely');
  const r2 = rowOf(await row(b, f, { key: k, verdict: 'diverged', changed: true, choices: { [k]: { take: 'backup', seen: r.seen! } } }), k);
  assert.equal(r2.carriedEntry, 'written'); assert.equal(r2.outcome, 'stored');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(3));
  // older: B is ahead of the backup that carries the call
  const { a: a4, b: b4 } = await pair();
  await pendingCall(a4, A1, 's1', v(2));
  const f4 = (await backupOf(a4)).file;
  const fNoCall = await forge(f4, (q) => { q.journal = []; });
  await doImport(b4, fNoCall);
  await b4.vault.forContract(A1).set('s1', v(6));
  const k4 = sk(b4, A1, 's1');
  const r4 = rowOf(await row(b4, f4, { key: k4, verdict: 'older', changed: false }), k4);
  assert.equal(r4.carriedEntry, 'not-written');
});

test('10 / 7 (E2E f1): a carried backup replayed after the state went A -> B -> A is older, not carried (no silent rollback)', async () => {
  // A: s1 = v(1); call 1 (v1 -> v2) in flight when the backup is taken; it lands; call 2 (v2 -> v1) lands.
  // The device holds v(1) again, two generations past the backup's point: hashes equal, history not.
  const { net, a, b } = await pair();
  const c1 = await pendingCall(a, A1, 's1', v(2));
  const f1 = (await backupOf(a)).file;
  assert.equal((await openPayload(f1)).journal.length, 1, 'the backup carries call 1');
  net.landed.set(c1.tx, 'SucceedEntirely');
  await a.guard.reconcile();
  const c2 = await pendingCall(a, A1, 's1', v(1));
  net.landed.set(c2.tx, 'SucceedEntirely');
  await a.guard.reconcile();
  assert.deepEqual(await a.vault.forContract(A1).get('s1'), v(1));
  assert.equal((await a.guard.pending()).entries.length, 0);
  const ka = sk(a, A1, 's1');
  for (const inspectOnly of [true, false]) {
    const r = rowOf(await row(a, f1, { key: ka, verdict: 'older', changed: false, inspectOnly }), ka);
    assert.equal(r.needs, 'allowRollback'); assert.equal(r.carriedEntry, 'not-written'); assert.equal(r.base, undefined);
    if (!inspectOnly) assert.equal(r.outcome, 'refused');
  }
  assert.deepEqual(await a.vault.forContract(A1).get('s1'), v(1), 'call 2\'s state stands');
  assert.equal((await a.guard.pending()).entries.length, 0, 'call 1 is not journaled again');
  // a second device that took the backup (carried, landed -> v(2)) and then ran call 2 itself: also older
  const kb = sk(b, A1, 's1');
  assert.equal(rowOf(await doImport(b, f1), kb).outcome, 'stored');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(2));
  const c3 = await pendingCall(b, A1, 's1', v(1));
  net.landed.set(c3.tx, 'SucceedEntirely');
  await b.guard.reconcile();
  const rb = rowOf(await row(b, f1, { key: kb, verdict: 'older', changed: false }), kb);
  assert.equal(rb.needs, 'allowRollback'); assert.equal(rb.carriedEntry, 'not-written');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  // allowRollback answers it: the backup's own state goes back in, the old call is still not journaled (3.3.2)
  const rr = rowOf(await row(a, f1, { key: ka, verdict: 'older', changed: true, choices: { [ka]: { allowRollback: true, reason: 'test', seen: rowOf(await inspect(a, f1), ka).seen! } } }), ka);
  assert.equal(rr.carriedEntry, 'not-written');
  assert.deepEqual(await a.vault.forContract(A1).get('s1'), v(1));
  assert.equal((await a.guard.pending()).entries.length, 0);
});

// ---------------------------------------------------------------- the network is read, never assumed
test('3.2.1 / 0.10.1: the network cannot be read -> ImportOfflineError, nothing changed; opaque device state is never same', async () => {
  const { net, a, b } = await pair();
  const { file } = await backupOf(a);
  const before = await snapshot(b, UNIVERSE);
  net.offline = true;
  await assert.rejects(doImport(b, file), { name: 'ImportOfflineError' });
  net.offline = false;
  assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)), []);
  // a device state outside I26 hashes 'opaque': unequal even to itself, so never 'same' (0.4)
  const c = await makeDevice('C', net);
  await c.vault.forContract(A1).set('s1', { k: undefined });
  const m = await c.port.meta({ kind: 'state', key: sk(c, A1, 's1'), contractAddress: A1, privateStateId: 's1' });
  assert.equal(m!.stateHash, 'opaque');
  await row(c, file, { key: sk(c, A1, 's1'), verdict: 'diverged', changed: false });
  assert.equal(H({ k: undefined }), 'opaque');
});

test('3.3.3: signing keys use the same table (fresh, same, older) without journal / era / carried', async () => {
  const { a, b } = await pair();
  const key1 = { tag: 'schnorr', value: '11'.repeat(32) }, key2 = { tag: 'schnorr', value: '22'.repeat(32) };
  await a.vault.setSigningKey(A1, key1);
  const f1 = (await backupOf(a, { includeSigningKeys: true })).file;
  assert.equal((await backupOf(a)).file.includes('signingKeys'), false);
  const p = await openPayload(f1);
  assert.equal(p.signingKeys.points.length, 1); assert.equal(p.signingKeys.export.format, 'midnight-signing-key-export');
  const ks = `signing-key:${A1}`;
  let rep = await doImport(b, f1);
  assert.equal(rowOf(rep, ks).verdict, 'fresh'); assert.equal(rowOf(rep, ks).changed, true);
  assert.deepEqual(await b.vault.getSigningKey(A1), key1);
  rep = await doImport(b, f1);
  assert.equal(rowOf(rep, ks).verdict, 'same');
  await b.vault.setSigningKey(A1, key2);
  rep = await doImport(b, f1);
  assert.equal(rowOf(rep, ks).verdict, 'older'); assert.equal(rowOf(rep, ks).changed, false);
  assert.deepEqual(await b.vault.getSigningKey(A1), key2);
});

test('3.3.3: a removed signing key travels as a tombstone point next to a live one (as vault.archive() writes it); deleting needs allowDelete', async () => {
  const { a, b } = await pair();
  const key1 = { tag: 'schnorr', value: '11'.repeat(32) }, key2 = { tag: 'schnorr', value: '22'.repeat(32) };
  await a.vault.setSigningKey(A1, key1); await a.vault.setSigningKey(A2, key2);
  const f1 = (await backupOf(a, { includeSigningKeys: true })).file;
  await doImport(b, f1);
  assert.deepEqual(await b.vault.getSigningKey(A2), key2);
  await a.vault.removeSigningKey(A2);
  const m = await a.vault.signingKeyMeta(A2);
  assert.equal(m!.tombstone, true);
  // the file vault.archive() makes: the live key in the export, the removed one as a tombstone point
  const ks2 = `signing-key:${A2}`;
  const withTomb = await forge(f1, async (q) => {
    const pt = q.signingKeys.points.find((x: any) => x.contractAddress === A2);
    Object.assign(pt, { lineage: m!.lineage, generation: m!.generation, ancestry: m!.ancestry, stateHash: 'absent', tombstone: true });
    q.signingKeys.export = await signingExport({ [A1]: key1 });
  });
  let rep = await inspect(b, withTomb);
  assert.equal(rowOf(rep, ks2).verdict, 'newer'); assert.equal(rowOf(rep, ks2).needs, 'allowDelete');
  assert.equal(rowOf(rep, `signing-key:${A1}`).verdict, 'same');
  rep = await row(b, withTomb, { key: ks2, verdict: 'newer', changed: false });
  assert.equal(rowOf(rep, ks2).outcome, 'refused');
  assert.deepEqual(await b.vault.getSigningKey(A2), key2);
  const seen = rowOf(rep, ks2).seen!;
  rep = await row(b, withTomb, { key: ks2, verdict: 'newer', changed: true, choices: { [ks2]: { allowDelete: true, seen } } });
  assert.equal(await b.vault.getSigningKey(A2), null);
  // only tombstones under an export: unreadable
  const onlyTomb = await forge(withTomb, (q) => { for (const x of q.signingKeys.points) Object.assign(x, { stateHash: 'absent', tombstone: true }); });
  assert.equal(rowOf(await inspect(b, onlyTomb)).verdict, 'unreadable');
  // a tombstone point whose key is in the export: unreadable
  const keyed = await forge(withTomb, async (q) => { q.signingKeys.export = await signingExport({ [A1]: key1, [A2]: key2 }); });
  assert.equal(rowOf(await inspect(b, keyed)).verdict, 'unreadable');
});

// ---------------------------------------------------------------- N3 (FINDINGS H8: example-bboard's import writes the
// backup into the app's current slot whatever contract the backup was of, and stops halfway on a conflict)
const S3 = { contractAddress: A1, privateStateId: 's3' };
const slotOf = (dev: Device, s: { contractAddress: string; privateStateId: string }) => ({ kind: 'state' as const, key: sk(dev, s.contractAddress, s.privateStateId), contractAddress: s.contractAddress, privateStateId: s.privateStateId });
/** A vault port bound to one contract (as a provider with setContractAddress): it ignores the slot's address. */
function boundTo(dev: Device, addr: string) {
  const to = (slot: any) => slot.kind === 'state' ? { ...slot, contractAddress: addr, key: keyOf(addr, slot.privateStateId, dev.accountId) } : slot;
  return { ...dev.port, meta: (slot: any) => dev.port.meta(to(slot)), read: (slot: any) => dev.port.read(to(slot)), importRecord: (slot: any, ...rest: any[]) => (dev.port.importRecord as any)(to(slot), ...rest) };
}

test('N3 (가) H8: a row of a contract the app does not import into (ctx.contracts) is foreign for that key; the rest imports', async () => {
  const { a, b } = await pair();
  await a.vault.forContract(A2).set('x2', v(7, 'another contract'));
  const { file } = await backupOf(a);
  const k1 = sk(b, A1, 's1'), kx = sk(b, A2, 'x2');
  const ins = await inspect(b, file, { contracts: [A1] } as any);
  assert.equal(rowOf(ins, kx).verdict, 'foreign', 'inspect shows it before anything is written');
  const rep = await row(b, file, { key: kx, verdict: 'foreign', changed: false, extra: { contracts: ['0x' + A1.toUpperCase()] } });
  assert.match(rowOf(rep, kx).detail, /another contract/);
  assert.equal(rowOf(rep, k1).verdict, 'fresh'); assert.equal(rowOf(rep, k1).changed, true);
  assert.equal(await b.vault.forContract(A2).get('x2'), null, 'nothing written for the other contract');
  assert.equal((await b.port.meta(slotOf(b, { contractAddress: A2, privateStateId: 'x2' }))), null);
  // without ctx.contracts every row goes to the backup's own contract slot
  assert.equal(rowOf(await inspect(b, file), kx).verdict, 'fresh');
  // a contracts list that is not contract addresses is a programming error: thrown before anything is judged
  const before = await snapshot(b, UNIVERSE);
  await assert.rejects(doImport(b, file, {}, { contracts: ['nope'] } as any), /contracts/);
  await assert.rejects(doImport(b, file, {}, { contracts: A1 } as any), /contracts/);
  assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)), []);
});

test('N3 (가) H8: a vault port that answers for the app\'s current contract (ignores the backup\'s address) -> foreign, the current slot is not overwritten', async () => {
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  await a.vault.forContract(A2).set('s1', v(5, 'backup of another contract'));
  await b.vault.forContract(A1).set('s1', v(1, 'the current contract'));
  const { file } = await backupOf(a);
  const bound = boundTo(b, A1);
  const k = sk(b, A2, 's1');
  const ins = await inspect(b, file, { vault: bound as any });
  const r = rowOf(ins, k);
  assert.equal(r.verdict, 'foreign', `the port read another slot (${r.verdict}: ${r.detail})`);
  assert.equal(r.seen ?? null, null, 'no device value of another slot is offered to decide on');
  const slots = [{ contractAddress: A1, privateStateId: 's1' }, { contractAddress: A2, privateStateId: 's1' }];
  const before = await snapshot(b, slots);
  // a person who saw a diverged row and took the backup (the pre-fix screen) gets a stale choice, nothing written
  const seen = { generation: (await b.port.meta(slotOf(b, slots[0])))!.generation, stateHash: H(v(1, 'the current contract')) };
  await assert.rejects(doImport(b, file, { [k]: { take: 'backup', seen } }, { vault: bound as any }), (e: Error) => e.name === 'StaleImportChoiceError');
  const rep = await doImport(b, file, {}, { vault: bound as any });
  assert.equal(rowOf(rep, k).verdict, 'foreign'); assert.equal(rowOf(rep, k).changed, false);
  assert.deepEqual(diff(before, await snapshot(b, slots)), [], 'the current contract\'s state is untouched');
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1, 'the current contract'));
});

test('N3 (나) H8: a multi-key import that fails on its second write writes none (the first key is put back exactly); run again it imports all', async () => {
  const { a, b } = await pair();
  await a.vault.forContract(A1).set('s3', v(30));
  await doImport(b, (await backupOf(a)).file);
  await a.vault.forContract(A1).set('s1', v(2)); await a.vault.forContract(A1).set('s2', v(51)); await a.vault.forContract(A1).set('s3', v(31));
  const { file } = await backupOf(a);
  const U = [...UNIVERSE, S3];
  const before = await snapshot(b, U);
  let n = 0;
  const failing = { ...b.port, importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { if (++n === 2) throw new Error('disk full'); return b.port.importRecord(...args); } };
  const rep = await doImport(b, file, {}, { vault: failing });
  const rows = [S1, S2, S3].map((s) => rowOf(rep, sk(b, s.contractAddress, s.privateStateId)));
  assert.deepEqual(rows.map((r) => r.verdict), ['newer', 'newer', 'newer']);
  assert.deepEqual(rows.map((r) => r.outcome), ['undone', 'error', 'not-written']);
  assert.ok(rows.every((r) => !r.changed), rows.map((r) => r.detail).join(' | '));
  assert.equal((rep as any).applied, 'none');
  assert.deepEqual(diff(before, await snapshot(b, U)), [], 'nothing changed: states, metas, index, journal');
  const again = await doImport(b, file);
  assert.equal((again as any).applied, 'all');
  for (const [s, want] of [[S1, v(2)], [S2, v(51)], [S3, v(31)]] as const) assert.deepEqual(await b.vault.forContract(A1).get(s.privateStateId), want);
});

test('N3 (나) H8: the device changes after the verdict -> found before the first write, nothing written; a race during writes puts written keys back', async () => {
  // before the first write: every key's device value is read again
  {
    const { a, b } = await pair();
    await doImport(b, (await backupOf(a)).file);
    await a.vault.forContract(A1).set('s1', v(2)); await a.vault.forContract(A1).set('s2', v(51));
    const { file } = await backupOf(a);
    let writes = 0, raced = false;
    const port = { ...b.port,
      read: async (slot: any) => { if (!raced) { raced = true; await b.vault.forContract(A1).set('s2', v(99, 'racer')); } return b.port.read(slot); },
      importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { writes++; return b.port.importRecord(...args); } };
    const rep = await doImport(b, file, {}, { vault: port });
    assert.equal(writes, 0, 'no write was tried');
    assert.deepEqual([rowOf(rep, sk(b, A1, 's1')).outcome, rowOf(rep, sk(b, A1, 's2')).outcome], ['not-written', 'race']);
    assert.equal((rep as any).applied, 'none');
    assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
    assert.deepEqual(await b.vault.forContract(A1).get('s2'), v(99, 'racer'));
  }
  // during the writes (fresh keys): the written key is put back to no state (a tombstone point stays, reported)
  {
    const { a, b } = await pair();
    const { file } = await backupOf(a);
    let first = true;
    const port = { ...b.port, importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { if (first) { first = false; await b.vault.forContract(A1).set('s2', v(99, 'racer')); } return b.port.importRecord(...args); } };
    const rep = await doImport(b, file, {}, { vault: port });
    const r1 = rowOf(rep, sk(b, A1, 's1')), r2 = rowOf(rep, sk(b, A1, 's2'));
    assert.deepEqual([r1.outcome, r2.outcome], ['undone', 'race']);
    assert.equal(r1.changed, true, 'a tombstone point stays where the fresh key was put back');
    assert.match(r1.detail, /tombstone/);
    assert.equal((rep as any).applied, 'none');
    assert.equal(await b.vault.forContract(A1).get('s1'), null, 'the backup state did not stay');
    assert.deepEqual(await b.vault.forContract(A1).get('s2'), v(99, 'racer'));
  }
});

test('I318: a damaged value here makes room for the one of the backup only as that is written: "nothing written" is said only when it is still there', async () => {
  const run = async (what: string, on: { again?: (b: Device) => Promise<unknown>; write?: (b: Device, id: string) => Promise<unknown>; mends?: true }) => {
    const { a, b } = await pair(), { file } = await backupOf(a); let damaged = true, looks = 0;
    const its = (slot: any) => slot.privateStateId === 's1', bad = () => Object.assign(new Error('cannot be opened'), { name: 'PrivateStateDecryptionError', reason: 'malformed' });
    const port = { ...b.port,
      meta: async (slot: any) => { if (!its(slot) && ++looks === 2) await on.again?.(b); if (its(slot) && damaged && !(on.mends && looks)) throw bad(); return b.port.meta(slot); },
      dropDamaged: async (slot: any) => { assert.ok(its(slot)); const was = damaged; damaged = false; return was; },
      importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { const [slot] = args as any; assert.ok(!its(slot) || !damaged, 'written over a damaged value'); await on.write?.(b, slot.privateStateId); return b.port.importRecord(...args); } };
    if (on.mends) await b.vault.forContract(A1).set('s1', v(7, 'here'));
    const rep = await doImport(b, file, {}, { vault: port as any }); return { b, damaged, applied: (rep as any).applied, out: [rowOf(rep, sk(b, A1, 's1')).outcome, rowOf(rep, sk(b, A1, 's2')).outcome], detail: rowOf(rep, sk(b, A1, 's1')).detail, what };
  };
  const race = (b: Device) => b.vault.forContract(A1).set('s2', v(99, 'racer'));
  { const r = await run('all goes well', {}); assert.deepEqual([r.applied, r.out, r.damaged], ['all', ['written', 'written'], false]); assert.deepEqual(await r.b.vault.forContract(A1).get('s1'), v(1)); }
  { const r = await run('another key changed after the verdict', { again: race }); assert.deepEqual([r.applied, r.out, r.damaged], ['none', ['not-written', 'race'], true], r.what); }
  { const r = await run('another key changed after this one was written', { write: async (b, id) => { if (id === 's1') await race(b); } }); assert.deepEqual([r.applied, r.out, r.damaged], ['partial', ['undone', 'race'], false], r.what); }
  { const r = await run('the write failed', { write: async (_, id) => { if (id === 's1') throw new Error('no space'); } }); assert.deepEqual([r.applied, r.out, r.damaged], ['partial', ['error', 'not-written'], false], r.what); assert.match(r.detail, /the damaged value that was here was removed/); /* (I506) */ }
  { const r = await run('it can be read after all', { mends: true }); assert.deepEqual([r.applied, r.out, r.damaged], ['none', ['race', 'not-written'], true], r.what); assert.deepEqual(await r.b.vault.forContract(A1).get('s1'), v(7, 'here')); }
});

for (const how of ['the state cannot be written', 'the device changed', 'the guard cannot settle now'] as const) test(`I506, I507: a carried call is journaled, and then ${how}: the report comes, and says what was written`, async () => {
  const { a, b } = await pair(); await pendingCall(a, A1, 's1', v(2)); const { file } = await backupOf(a);
  const port = { ...b.port, importRecord: async (...x: Parameters<Device['port']['importRecord']>) => { const its = (x[0] as any).privateStateId === 's1'; if (its && how === 'the state cannot be written') throw new Error('no space'); if (its && how === 'the device changed') await b.vault.forContract(A1).set('s1', v(99, 'racer')); return b.port.importRecord(...x); } };
  const guard = how === 'the guard cannot settle now' ? { ...b.guard, reconcile: async () => { throw new Error('the journal does not answer'); } } : b.guard;
  const rep: any = await doImport(b, file, {}, { vault: port as any, guard: guard as any }), row = rowOf(rep, sk(b, A1, 's1')) as any;
  assert.equal(row.carriedEntry, 'written'); assert.equal(row.changed, true); assert.ok((await b.guard.pending()).entries.length, 'it is journaled here'); assert.doesNotMatch(row.detail, /nothing written/);
  if (how === 'the guard cannot settle now') { assert.equal(row.outcome, 'written'); assert.match(row.detail, /could not be asked now \(Error\)/); assert.equal(rep.applied, 'all'); } else { assert.match(row.detail, /the calls it carries are journaled here/); assert.equal(rep.applied, 'partial'); }
});

test('N3 (나): keys the device holds are written before fresh keys, so a failure there leaves no fresh key behind', async () => {
  const { a, b } = await pair();
  await doImport(b, (await backupOf(a, { keys: [S2] })).file);   // B holds s2 only
  await a.vault.forContract(A1).set('s2', v(51));
  const { file } = await backupOf(a);
  const p = await openPayload(file);
  assert.deepEqual(p.contracts[0].points.map((x: any) => x.privateStateId), ['s1', 's2'], 'the fresh key comes first in the file');
  const k2 = sk(b, A1, 's2');
  const failing = { ...b.port, importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { if (args[0].key === k2) throw new Error('disk full'); return b.port.importRecord(...args); } };
  const before = await snapshot(b, UNIVERSE);
  const rep = await doImport(b, file, {}, { vault: failing });
  assert.deepEqual([rowOf(rep, sk(b, A1, 's1')).outcome, rowOf(rep, k2).outcome], ['not-written', 'error']);
  assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)), [], 'the fresh key was never written (no tombstone)');
});

// ---------------------------------------------------------------- REPORT 2026-12-22 §2 라 / 사
test('REPORT §2 라: a carried backup on equal hashes but beside the device\'s own history is diverged, not carried (no silent re-apply)', async () => {
  // (a) the store was wiped and the app made its default state again: the same value, a root of the device's own
  {
    const { net, a } = await pair();
    const c = await pendingCall(a, A1, 's1', v(2));
    const f = (await backupOf(a)).file;
    net.landed.set(c.tx, 'SucceedEntirely');
    const n = await makeDevice('N', net);
    await n.vault.forContract(A1).set('s1', v(1));
    const k = sk(n, A1, 's1');
    for (const inspectOnly of [true, false]) {
      const r = rowOf(await row(n, f, { key: k, verdict: 'diverged', changed: false, inspectOnly }), k);
      assert.equal(r.needs, 'take'); assert.equal(r.carriedEntry, 'not-written'); assert.equal(r.base, undefined);
      if (!inspectOnly) assert.equal(r.outcome, 'refused');
    }
    assert.deepEqual(await n.vault.forContract(A1).get('s1'), v(1), 'the device\'s own state stands');
    assert.equal((await n.guard.pending()).entries.length, 0, 'the old call is not journaled');
    // the explicit way: take backup journals the carried call and the chain settles it (3.7)
    const seen = rowOf(await inspect(n, f), k).seen!;
    const r2 = rowOf(await row(n, f, { key: k, verdict: 'diverged', changed: true, choices: { [k]: { take: 'backup', seen } } }), k);
    assert.equal(r2.carriedEntry, 'written'); assert.equal(r2.outcome, 'stored');
    assert.deepEqual(await n.vault.forContract(A1).get('s1'), v(2));
  }
  // (b) two devices parted from one backup, each wrote on and came back to the same value
  {
    const { net, a, b } = await pair();
    await doImport(b, (await backupOf(a)).file);
    await a.vault.forContract(A1).set('s1', v(2)); await a.vault.forContract(A1).set('s1', v(1));
    const c = await pendingCall(a, A1, 's1', v(3));
    const f = (await backupOf(a)).file;
    net.landed.set(c.tx, 'SucceedEntirely');
    await b.vault.forContract(A1).set('s1', v(2, 'b wrote')); await b.vault.forContract(A1).set('s1', v(1));
    const k = sk(b, A1, 's1');
    const r = rowOf(await row(b, f, { key: k, verdict: 'diverged', changed: false }), k);
    assert.equal(r.needs, 'take'); assert.equal(r.carriedEntry, 'not-written');
    assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
    assert.equal((await b.guard.pending()).entries.length, 0);
  }
  // controls: on the device's very point, or a later point of its own history, the carried call is still carried
  {
    const { net, a, b } = await pair();
    await doImport(b, (await backupOf(a)).file);
    await a.vault.forContract(A1).set('s1', v(2)); await a.vault.forContract(A1).set('s1', v(1));  // A: later point, same value
    const c = await pendingCall(a, A1, 's1', v(3));
    const f = (await backupOf(a)).file;
    net.landed.set(c.tx, 'SucceedEntirely');
    const k = sk(b, A1, 's1');
    const r = rowOf(await row(b, f, { key: k, verdict: 'carried', changed: true }), k);
    assert.equal(r.base, 'same'); assert.equal(r.outcome, 'stored');
    assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(3));
  }
});

test('I286: what a failed import put back is in no backup of that device: restored there or on another one, the first file still finishes', async () => {
  const { net, a, b } = await pair(), c = await makeDevice('C', net);
  const { file } = await backupOf(a), k1 = sk(b, A1, 's1'); let n = 0;
  const rep = await doImport(b, file, {}, { vault: { ...b.port, importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { if (++n === 2) throw new Error('disk full'); return b.port.importRecord(...args); } } });
  assert.equal(rowOf(rep, k1).outcome, 'undone');
  const half = await backupOf(b); assert.ok(!half.held.some((h) => h.key === k1), 'a value that was never here is carried as deleted');
  for (const [d, what] of [[b, 'the same device'], [c, 'another one']] as const) {
    assert.equal((await doImport(d, half.file)).applied, 'all', what); const r = await doImport(d, file);
    assert.equal(rowOf(r, k1).verdict, 'fresh', what); assert.deepEqual(await d.vault.forContract(A1).get('s1'), await a.vault.forContract(A1).get('s1'), what);
  }
});

test('REPORT §2 사: a fresh key put back after a failed import is fresh again: the same backup imports plainly and finishes, applied all', async () => {
  const { a, b } = await pair();
  const { file } = await backupOf(a);
  const k1 = sk(b, A1, 's1'), k2 = sk(b, A1, 's2');
  const failAt = (nth: number) => { let n = 0; return { ...b.port, importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { if (++n === nth) throw new Error('disk full'); return b.port.importRecord(...args); } }; };
  const rep = await doImport(b, file, {}, { vault: failAt(2) });
  assert.deepEqual([rowOf(rep, k1).outcome, rowOf(rep, k2).outcome], ['undone', 'error']);
  assert.equal(rep.applied, 'none');
  assert.equal(await b.vault.forContract(A1).get('s1'), null);
  // judged as no record: fresh, not older
  const seen = await inspect(b, file);
  assert.deepEqual([rowOf(seen, k1).verdict, rowOf(seen, k2).verdict], ['fresh', 'fresh']);
  assert.equal(rowOf(seen, k1).needs, undefined);
  const m = await b.port.meta({ kind: 'state', key: k1, contractAddress: A1, privateStateId: 's1' });
  assert.equal(m!.tombstone, true); assert.equal(m!.undone, true, 'the put-back tombstone is marked');
  // the put-back of an undone key (a second failure) leaves it exactly as it was
  const before = await snapshot(b, UNIVERSE);
  const rep2 = await doImport(b, file, {}, { vault: failAt(2) });
  assert.deepEqual([rowOf(rep2, k1).outcome, rowOf(rep2, k1).changed, rowOf(rep2, k2).outcome], ['undone', false, 'error']);
  assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)), [], 'a second put-back changes nothing');
  // plain re-import finishes (BACKUP-FORMAT 88: import again and it finishes), and the report says so truthfully
  const again = await row(b, file, { key: k1, verdict: 'fresh', changed: true });
  assert.equal(again.applied, 'all');
  assert.ok(again.rows.every((r) => r.outcome === 'written'), again.rows.map((r) => `${r.verdict}/${r.outcome}`).join(' '));
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  assert.deepEqual(await b.vault.forContract(A1).get('s2'), v(50, 'bystander'));
  const m2 = await b.port.meta({ kind: 'state', key: k1, contractAddress: A1, privateStateId: 's1' });
  assert.equal(m2!.undone, undefined, 'the mark goes with the write');
  // a state the device later removes is not "never held": the same backup is older again (allowRollback to go back)
  await b.vault.forContract(A1).remove('s1');
  const r3 = rowOf(await row(b, file, { key: k1, verdict: 'older', changed: false }), k1);
  assert.equal(r3.needs, 'allowRollback');
});

test('beforeWrite: once, with the keys, after the file has opened and before the first write; not for a file that brings nothing or is only inspected; if it throws, nothing is written; ownFile only on the device that made the file', async () => {
  const { a, b } = await pair(); const { file } = await backupOf(a); const k1 = sk(b, A1, 's1'), k2 = sk(b, A1, 's2');
  const calls: string[][] = []; const beforeWrite = async (keys: string[]) => { calls.push(keys); assert.equal(await b.vault.forContract(A1).get('s1'), null, 'nothing written yet'); };
  await inspect(b, file, { beforeWrite }); await doImport(b, file, {}, { beforeWrite, password: 'Other-Pass-Word-8k$' }); assert.deepEqual(calls, []);
  const before = await snapshot(b, UNIVERSE); await assert.rejects(doImport(b, file, {}, { beforeWrite: async () => { throw new Error('no room for a mark'); } }), /no room for a mark/); assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)), []);
  const rep = await doImport(b, file, {}, { beforeWrite }); assert.deepEqual((calls as string[][]).map((x) => [...x].sort()), [[k1, k2].sort()]); assert.equal(rep.applied, 'all'); assert.equal(rep.ownFile, undefined);
  await doImport(b, file, {}, { beforeWrite }); assert.equal(calls.length, 1, 'the same file again: nothing to write'); assert.equal((await doImport(a, file)).ownFile, true);
});

await finish('portable P1 verdicts');
