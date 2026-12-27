// P3 (COMPLETION-CRITERIA-V2 4.3 ③): 20 attempts to overwrite a device with an older backup, every one refused and
// the device's state hash unchanged. And CONTRACTS 0.10 / 3.3.1 for portable's three person-choices (allowRollback,
// take, allowDelete): a stale seen or a verdict that moved -> StaleImportChoiceError with nothing changed; a write
// raced inside the vault (V-I10) -> that key 'race', nothing written for it.
//   node test/portable.stale.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { FakeNet, makeDevice, snapshot, diff, sk, test, finish, A1, A2, H, backupOf, inspect, doImport, rowOf, type Device } from './portable.fixture.ts';
import type { Slot } from '../portable/index.ts';

const v = (n: number, tag = 'v') => ({ votes: BigInt(n), tag });
const UNIVERSE = [{ contractAddress: A1, privateStateId: 's1' }, { contractAddress: A2, privateStateId: 'x' }];
const slot = (d: Device): Slot => ({ kind: 'state', key: sk(d, A1, 's1'), contractAddress: A1, privateStateId: 's1' });
const deviceHash = async (d: Device) => ({ h: H(await d.vault.forContract(A1).get('s1')), m: await d.port.meta(slot(d)) });

test('P3: 20 older backups, each refused, state hash unchanged after every attempt', async () => {
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  const files: string[] = [];
  for (let g = 1; g <= 20; g++) { await a.vault.forContract(A1).set('s1', v(g)); files.push((await backupOf(a, { keys: [{ contractAddress: A1, privateStateId: 's1' }] })).file); }
  await doImport(b, files[19]);                      // B takes the newest
  await b.vault.forContract(A1).set('s1', v(21, 'b')); // and goes on (forks)
  await b.vault.forContract(A2).set('x', v(1, 'bystander'));
  const start = await deviceHash(b);
  const lines: string[] = [];
  let refused = 0;
  // newest first down to the oldest
  const order = [...files.keys()].reverse();
  for (const i of order) {
    const before = await snapshot(b, UNIVERSE);
    const rep = await doImport(b, files[i]);
    const r = rowOf(rep, sk(b, A1, 's1'));
    const after = await deviceHash(b);
    const ok = r.verdict === 'older' && r.changed === false && r.outcome === 'refused' && after.h === start.h && after.m!.generation === start.m!.generation && diff(before, await snapshot(b, UNIVERSE)).length === 0;
    if (ok) refused++;
    lines.push(`attempt ${String(order.indexOf(i) + 1).padStart(2)}: backup gen ${String(i + 1).padStart(2)} -> ${r.verdict}/${r.outcome}, device hash ${after.h === start.h ? 'unchanged' : 'CHANGED'}, gen ${after.m!.generation}`);
  }
  console.log(lines.map((l) => `     ${l}`).join('\n'));
  console.log(`     P3: ${refused}/20 refused with the state hash unchanged (threshold 20/20)`);
  assert.equal(refused, 20);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(21, 'b'));
});

test('0.10 allowRollback: stale seen, moved verdict and a bad choice are refused with nothing changed; the right seen applies', async () => {
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  await a.vault.forContract(A1).set('s1', v(1));
  const f = (await backupOf(a)).file;
  await doImport(b, f);
  await b.vault.forContract(A1).set('s1', v(2));
  const k = sk(b, A1, 's1');
  const shown = rowOf(await inspect(b, f), k);
  assert.equal(shown.verdict, 'older');
  // the device moves on after the person looked: stale seen
  await b.vault.forContract(A1).set('s1', v(3));
  let before = await snapshot(b, UNIVERSE);
  await assert.rejects(doImport(b, f, { [k]: { allowRollback: true, reason: 'r', seen: shown.seen! } }), { name: 'StaleImportChoiceError', message: /device value changed/ });
  assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)), []);
  // a choice that answers another verdict (take on an older row)
  const now = rowOf(await inspect(b, f), k);
  await assert.rejects(doImport(b, f, { [k]: { take: 'backup', seen: now.seen! } }), { name: 'StaleImportChoiceError', message: /verdict is older/ });
  // no reason / unknown key
  await assert.rejects(doImport(b, f, { [k]: { allowRollback: true, reason: '', seen: now.seen! } as never }), /not \{ allowRollback/);
  await assert.rejects(doImport(b, f, { nope: { allowRollback: true, reason: 'r', seen: now.seen! } }), { name: 'StaleImportChoiceError' });
  assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)).filter((x) => x !== `slot:${k}`), []);
  before = await snapshot(b, UNIVERSE);
  const ok = rowOf(await doImport(b, f, { [k]: { allowRollback: true, reason: 'r', seen: now.seen! } }), k);
  assert.equal(ok.changed, true);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)), [`slot:${k}`]);
});

test('0.10 take: the verdict moved (diverged -> same) or the device moved -> StaleImportChoiceError, nothing changed', async () => {
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  await a.vault.forContract(A1).set('s1', v(1));
  await b.vault.forContract(A1).set('s1', v(9, 'b'));
  const f = (await backupOf(a)).file;
  const k = sk(b, A1, 's1');
  const shown = rowOf(await inspect(b, f), k);
  assert.equal(shown.verdict, 'diverged');
  await b.vault.forContract(A1).set('s1', v(10, 'b'));
  await assert.rejects(doImport(b, f, { [k]: { take: 'backup', seen: shown.seen! } }), { name: 'StaleImportChoiceError' });
  await b.vault.forContract(A1).set('s1', v(1)); // now holds exactly the backup's value: same
  const before = await snapshot(b, UNIVERSE);
  const again = rowOf(await inspect(b, f), k);
  assert.equal(again.verdict, 'same');
  await assert.rejects(doImport(b, f, { [k]: { take: 'backup', seen: again.seen! } }), { name: 'StaleImportChoiceError', message: /verdict is same/ });
  assert.deepEqual(diff(before, await snapshot(b, UNIVERSE)), []);
});

test('0.10 allowDelete: a stale seen on a deleting newer backup is refused; the right one deletes', async () => {
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  await a.vault.forContract(A1).set('s1', v(1));
  await doImport(b, (await backupOf(a)).file);
  await a.vault.forContract(A1).remove('s1');
  const f = (await backupOf(a)).file;
  const k = sk(b, A1, 's1');
  const shown = rowOf(await inspect(b, f), k);
  assert.equal(shown.needs, 'allowDelete');
  await assert.rejects(doImport(b, f, { [k]: { allowDelete: true, seen: { ...shown.seen!, generation: shown.seen!.generation + 1 } } }), { name: 'StaleImportChoiceError' });
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(1));
  // allowDelete on a row that deletes nothing (fresh device) answers no verdict
  const c = await makeDevice('C', net);
  await assert.rejects(doImport(c, f, { [sk(c, A1, 's1')]: { allowDelete: true, seen: { generation: 1, stateHash: 'absent' } } }), { name: 'StaleImportChoiceError' });
  assert.equal(rowOf(await doImport(b, f, { [k]: { allowDelete: true, seen: shown.seen! } }), k).changed, true);
  assert.equal(await b.vault.forContract(A1).get('s1'), null);
});

test('V-I10: a write that slips in between the verdict and importRecord -> that key race, nothing written for it', async () => {
  const net = new FakeNet();
  const a = await makeDevice('A', net), b = await makeDevice('B', net);
  await a.vault.forContract(A1).set('s1', v(1));
  const f1 = (await backupOf(a)).file;
  await doImport(b, f1);
  await a.vault.forContract(A1).set('s1', v(2));
  const f2 = (await backupOf(a)).file;
  const racing = { ...b, port: { ...b.port, importRecord: async (...args: Parameters<Device['port']['importRecord']>) => { await b.vault.forContract(A1).set('s1', v(7, 'app')); return b.port.importRecord(...args); } } };
  const r = rowOf(await doImport(racing as Device, f2), sk(b, A1, 's1'));
  assert.equal(r.verdict, 'newer'); assert.equal(r.outcome, 'race'); assert.equal(r.changed, false);
  assert.deepEqual(await b.vault.forContract(A1).get('s1'), v(7, 'app'), 'the app\'s write stands');
});

await finish('portable P3 + stale decisions');
