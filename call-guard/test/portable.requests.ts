// I200: calls on contracts without private state travel in a backup (BackupPayload.requests). Was: the file said nothing of them, and the device that
// was restored from it sent the same request a second time. What a press does with one that was brought here is in test/plain.unit.ts.
//   node test/portable.requests.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { FakeNet, makeDevice, test, finish, A1, A2, backupOf, doImport, forge, inspect, openPayload, rowOf, type Device } from './portable.fixture.ts';
import { BackupIncompleteError, exportBackup, requestKey } from '../portable/index.ts';
import { ctxOf, BPW, NETWORK_ID } from './portable.fixture.ts';

let n = 0;
/** A request that is with the wallet: as the guard journals one. */
const ask = async (d: Device, args: unknown[] = ['x'], more: Record<string, unknown> = {}) => { const tx = `cd${(n++).toString(16).padStart(4, '0')}`, r = await d.guard.open({ contractAddress: A1, circuitId: 'post', args, txIds: [tx], ttl: new Date(d.net.time + 600_000), ...more }); return { tx, key: r.key, id: r.entry.id, row: requestKey(r.entry.id) }; };
const entries = async (d: Device) => (await d.journal.list()).entries;

test('an open request is in the file with what tells it again, and nothing of its arguments; the other device settles it', async () => {
  const net = new FakeNet(), a = await makeDevice('A', net), b = await makeDevice('B', net), x = await ask(a, ['SECRET-ARG']), y = await ask(a, ['other']);
  const f = await exportBackup({ password: BPW, vault: a.port, journal: a.journal, networkId: NETWORK_ID, anchor: net }); // (not partial: a file with requests alone is not an empty one)
  assert.equal(f.carried, 2); assert.deepEqual(f.open.sort(), [x.id, y.id].sort()); assert.deepEqual(f.held.map((h) => h.key).sort(), [x.row, y.row].sort());
  const p = await openPayload(f.file); assert.deepEqual([p.contracts, p.journal, p.requests.length], [[], [], 2]); assert.ok(!JSON.stringify(p).includes('SECRET-ARG'));
  const looked = await inspect(b, f.file); assert.deepEqual(looked.rows.map((r) => [r.verdict, r.changed, r.target!.request]), [['carried', false, true], ['carried', false, true]]); assert.equal((await entries(b)).length, 0);
  net.landed.set(x.tx, 'SucceedEntirely'); const keys: string[][] = [], r = await doImport(b, f.file, {}, { beforeWrite: async (k) => { keys.push(k); } });
  assert.equal(r.applied, 'all'); assert.deepEqual(keys.map((k) => k.sort()), [[x.row, y.row].sort()]); assert.deepEqual([rowOf(r, x.row).outcome, rowOf(r, x.row).carriedEntry, rowOf(r, y.row).outcome], ['stored', 'written', 'pending']);
  const [left] = await entries(b); assert.deepEqual([left.id, left.req, left.txIds, left.privateStateId], [y.id, (await entries(a)).find((e) => e.id === y.id)!.req, [y.tx], '']);
  const again = await doImport(b, f.file); assert.equal(rowOf(again, y.row).verdict, 'same', 'the same file once more');
  assert.equal(rowOf(await doImport(b, f.file, {}, { knows: (k) => k === x.row }), x.row).verdict, 'same', 'over, and this device knows');
});
test('one that landed and nobody was told of is in it too, and is told on the other device', async () => {
  const net = new FakeNet(), a = await makeDevice('A', net), b = await makeDevice('B', net), x = await ask(a); net.landed.set(x.tx, 'SucceedEntirely');
  await a.journal.put({ ...(await entries(a))[0], phase: 'submitted', landed: new Date().toISOString(), refused: '', tx: 'ab' } as never);
  const f = await backupOf(a), p = await openPayload(f.file); assert.equal(p.requests.length, 1); assert.ok(p.requests[0].landed && p.requests[0].tx === undefined);
  const r = rowOf(await doImport(b, f.file), x.row); assert.deepEqual([r.verdict, r.outcome, r.refusedOnly], ['carried', 'stored', undefined]);
});
test('refused by the wallet, and one that went past it: with their marks, in the order the guard needs', async () => {
  const net = new FakeNet(), a = await makeDevice('A', net), b = await makeDevice('B', net), x = await ask(a), at = new Date(net.time).toISOString(), [e] = await entries(a);
  await a.journal.remove(e.key, e.id); await a.journal.create({ ...e, phase: 'submitted', key: `${e.key}.r.${e.id}`, slot: e.key, refused: at, passedBy: 'later' }); await a.journal.create({ ...e, id: 'later', phase: 'submitted', txIds: ['cdffff'], passedRefused: [e.id] });
  const f = await backupOf(a), r = await doImport(b, f.file); assert.equal(r.applied, 'all'); assert.deepEqual(r.rows.map((q) => [q.key, q.refusedOnly]), [[x.row, true], [requestKey('later'), undefined]]);
  const there = await entries(b); assert.deepEqual(there.map((q) => [q.id, q.refused, q.passedBy, q.passedRefused, q.slot]).sort(), [[e.id, at, 'later', undefined, e.key], ['later', undefined, undefined, [e.id], undefined]].sort());
});
test('what may be one and cannot be read is said; one that handed nothing over yet, another account\'s, and chosen keys: nothing to carry', async () => {
  const net = new FakeNet(), a = await makeDevice('A', net); await a.vault.forContract(A1).set('s1', { votes: 1n }); await ask(a);
  a.journal.m.set('ee'.repeat(32), 'not an entry'); await assert.rejects(backupOf(a, { partial: false }), (e: unknown) => e instanceof BackupIncompleteError && e.skipped.some((s) => s.key === 'ee'.repeat(32) && s.reason === 'unreadable')); assert.equal((await backupOf(a)).carried, 1); a.journal.m.delete('ee'.repeat(32));
  const [e] = await entries(a); await a.journal.create({ ...e, id: 'r', key: 'aa'.repeat(32), phase: 'reserved', txIds: undefined, ttl: undefined }); await a.journal.create({ ...e, id: 'o', key: 'bb'.repeat(32), scope: 'another' });
  assert.equal((await backupOf(a, { partial: false })).carried, 1); assert.equal((await backupOf(a, { keys: [{ contractAddress: A1, privateStateId: 's1' }] })).carried, 0);
  const none = await makeDevice('N', net); await assert.rejects(backupOf(none, { partial: false }), (x: unknown) => x instanceof BackupIncompleteError);
});
test('where it cannot come in, the row says why and nothing else is held up', async () => {
  const net = new FakeNet(), a = await makeDevice('A', net), x = await ask(a), f = (await backupOf(a)).file; await a.vault.forContract(A2).set('s', { v: 1n }); const both = (await backupOf(a)).file;
  assert.equal(rowOf(await doImport(a, f), x.row).verdict, 'same', 'the very device'); const [e] = await entries(a); await a.journal.remove(e.key, e.id); assert.equal(rowOf(await doImport(a, f), x.row).verdict, 'same', 'its own file: it knows what became of it'); assert.equal((await entries(a)).length, 0);
  const why = async (d: Device, more = {}) => { const r = rowOf(await doImport(d, both, {}, more), x.row); return `${r.verdict} ${r.why}`; }, b = await makeDevice('B', net);
  assert.equal(await why(b, { contracts: [A2] }), 'foreign contract'); assert.deepEqual(await b.vault.forContract(A2).get('s'), { v: 1n }, 'the state came in'); assert.equal(await why(await makeDevice('C', net), { era: 'another' }), 'busy era');
  const c = await makeDevice('C', net); await c.journal.create({ ...e, id: 'another', txIds: ['ab99'] }); assert.equal(await why(c), 'busy open-call'); const u = await makeDevice('U', net); u.journal.m.set(e.key, 'broken'); assert.equal(await why(u), 'busy entry-unreadable');
  const g = await makeDevice('G', net), open = g.guard.open; const r = await doImport(g, both, {}, { guard: { ...ctxOf(g).guard, open: async (s: any) => { if (s.slot) throw new Error('the disk is full'); return (open as any)(s); } } }); assert.deepEqual([rowOf(r, x.row).outcome, r.applied, await g.vault.forContract(A2).get('s')], ['error', 'none', null], 'all or nothing');
});
test('I318: in its place a call the wallet refused and that landed after all: its person is told of that first, by the name it has here; nobody has to wait for anything', async () => {
  const net = new FakeNet(), a = await makeDevice('A', net), b = await makeDevice('B', net), x = await ask(a), f = (await backupOf(a)).file, [e] = await entries(a), at = new Date(net.time).toISOString();
  await b.journal.create({ ...e, id: 'refused', txIds: ['ab98'], phase: 'submitted', refused: at, landed: at }); const r = rowOf(await doImport(b, f), x.row); assert.deepEqual([r.verdict, r.why, r.here], ['busy', 'tell-first', e.key]);
  await b.guard.acknowledge(e.key, { id: 'refused' }); assert.equal(rowOf(await doImport(b, f), x.row).verdict, 'carried'); assert.deepEqual((await entries(b)).map((y) => y.id), [x.id]);
});
test('I900: whoever paid moved its time (or gave it one more name) after another device had taken the record over: the next file from there says so, and that device waits as long', async () => {
  const net = new FakeNet(), a = await makeDevice('A', net), b = await makeDevice('B', net), x = await ask(a); assert.equal(rowOf(await doImport(b, (await backupOf(a)).file), x.row).carriedEntry, 'written');
  const [e] = await entries(a), later = new Date(net.time + 3_600_000).toISOString(); a.journal.m.delete(e.key); await a.journal.create({ ...e, ttl: later, txIds: [x.tx, 'cdaaaa'] }); const f = (await backupOf(a)).file, [was] = await entries(b); assert.notEqual(was.ttl, later);
  await doImport(b, f); const [now] = await entries(b); assert.deepEqual([now.id, now.ttl, now.txIds], [e.id, later, [x.tx, 'cdaaaa']]); assert.deepEqual({ ...now, ttl: 0, txIds: 0 }, { ...was, ttl: 0, txIds: 0 }, 'nothing else of it changed'); assert.equal(rowOf(await doImport(b, f), x.row).verdict, 'same', 'the same file once more');
  const old = await makeDevice('O', net); await doImport(old, f); await doImport(b, (await backupOf(old)).file); net.time += 30 * 60_000; assert.deepEqual((await b.guard.reconcile()).map((r) => r.outcome), ['pending'], 'the time it had before is over, and it can still land');
  // the other way round: what comes knows less. Nothing is taken back
  const c = await makeDevice('C', net); await doImport(c, f); await c.guard.open({ id: e.id, slot: e.key, contractAddress: A1, circuitId: 'post', txIds: [x.tx], ttl: new Date(Date.parse(e.ttl!)), phase: 'submitted', createdAt: e.createdAt, req: e.req! } as never); assert.deepEqual((await entries(c)).map((y) => [y.ttl, y.txIds]), [[later, [x.tx, 'cdaaaa']]]);
  // with private state, and not the same call: another next state, or no name in common
  const d = await makeDevice('D', net), at = net.time + 600_000, st = { id: 'k', contractAddress: A1, privateStateId: 's1', circuitId: 'vote', phase: 'submitted' as const, createdAt: new Date(net.time).toISOString(), prevPrivateState: { votes: 0n }, nextPrivateState: { votes: 1n } };
  await d.guard.open({ ...st, txIds: ['cd01'], ttl: new Date(at) }); await d.guard.open({ ...st, txIds: ['cd01'], ttl: new Date(at + 60_000) }); assert.deepEqual((await entries(d)).map((y) => y.ttl), [new Date(at + 60_000).toISOString()]);
  for (const no of [{ nextPrivateState: { votes: 2n }, txIds: ['cd01'] }, { txIds: ['cd02'] }]) await assert.rejects(d.guard.open({ ...st, ...no, ttl: new Date(at + 120_000) })); assert.deepEqual((await entries(d)).map((y) => [y.ttl, y.txIds]), [[new Date(at + 60_000).toISOString(), ['cd01']]]);
});
test('a file that was made up: a request that breaks the form is no backup', async () => {
  const net = new FakeNet(), a = await makeDevice('A', net), b = await makeDevice('B', net); await ask(a); const f = (await backupOf(a)).file;
  const bad: [string, (e: any, p: any) => void][] = [['id', (e) => { e.id = ''; }], ['private state', (e) => { e.privateStateId = 's'; }], ['address', (e) => { e.contractAddress = 'C'; }], ['slot name', (e) => { e.key = 'k'; }], ['phase', (e) => { e.phase = 'built'; }], ['account', (e) => { e.scope = 'other'; }], ['network', (e) => { e.network = 'ff'; }], ['no transaction', (e) => { e.txIds = []; }], ['fingerprint', (e) => { e.req = 'x'; }], ['landed with bytes', (e) => { e.landed = 'now'; e.tx = 'ab'; }], ['a state', (e) => { e.nextPrivateState = { a: 1n }; }], ['twice', (e, p) => { p.requests.push({ ...e }); }], ['no list', (_e, p) => { p.requests = {}; }]];
  for (const [what, change] of bad) { const r = await doImport(b, await forge(f, (p) => { change(p.requests[0], p); })); assert.equal(r.rows[0].verdict, 'unreadable', what); assert.equal(r.applied, 'none'); } assert.equal((await entries(b)).length, 0);
});
await finish('portable requests (I200)');
