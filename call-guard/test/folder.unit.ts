// The folder of the backups (INVARIANTS I290-I295): each device has a file of its own in it, and reads those of the others. Several devices, accounts and apps in one folder, a synchronising
// program between two of them, copies that such a program or a person makes, and files nobody can read. One device alone: test/autofile.unit.ts; the random search: test/backup-two.prop.ts.
// node test/folder.unit.ts [part of a name]: only those.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { openBox } from '../portable/index.ts';
import { ADVICE_CODES } from '../start/advice.ts';
import type { Hooks } from './start.fixture.ts';
import { memoryWorld, sent, type Device as Any } from './deploy.fixture.ts';
import { forge } from './portable.fixture.ts';
import { Device, Paper, Person, SPEC, SPEC2, after, fresh, join, plain, said, state, until, wait, type Page } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const STOP = { gone: 'not-sent backup-first again', other: 'not-sent changed-elsewhere again', gap: 'not-sent backup-gap' };
const by = (who: string): Hooks => ({ nextState: (cur) => ({ ...cur, votes: cur.votes + 1, log: [...(cur.log ?? []), who] }) });
const log = async (s: Page) => (await state(s)).log as string[];
const show = (r: { ok: boolean; advice: { code: string } }) => `${r.ok} ${r.advice.code}`;
/** What a synchronising program does: these files of one folder (none: all) are in the other one as well, over what has the same name there. */
const sync = (from: Paper, to: Paper, names = [...from.files.keys()]) => { for (const n of names) { const t = from.files.get(n); if (t !== undefined) to.files.set(n, t); } };
const both = (a: Paper, b: Paper) => { sync(a, b); sync(b, a); };
const boxOf = async (text: string, code: string) => (await openBox(text, code)).payload;
/** The files of a folder, each with the device that wrote it, its log and whether it says that its device left. */
const lies = async (f: Paper, code: string) => Promise.all([...f.files].map(async ([name, text]) => { const p = await boxOf(text, code); return { name, text, by: p.writer!.device, left: !!p.writer!.left }; }));
/** What was told is out of the file that was written last (I169): nothing is written any more by itself. */
const quiet = async (p: Person, f: Paper) => { await until('quiet', async () => { for (const c of p.codes) try { return (await boxOf(f.text, c)).journal.length === 0; } catch { /* another code */ } return false; }, 10_000); await wait(20); };

/** A made a request with the folder pa; B took it over from pb (no pb: one folder for both) and made one. The program has brought everything there and back (b: false: not yet back). */
async function two(o: { apart?: boolean; b?: boolean } = {}) {
  const io = memoryWorld(), p = new Person(io), A = new Device(io), B = new Device(io), pa = new Paper(), pb = o.apart ? new Paper() : pa;
  const a = await p.open(A, { paper: pa, hooks: by('a') }), code = await p.ready(a), ca = await fresh(a, undefined, { votes: 0, log: [] }); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, pa); if (o.apart) both(pa, pb);
  const b = await p.open(B, { paper: pb, hooks: by('b') }), r = await b.restoreBackup(null, code); assert.equal(show(r), 'true restored', r.advice.text); assert.ok((await b.setUpBackup()).ok); const cb = await join(b); if (o.b !== false) assert.equal(said(await after(() => cb.vote('2'))), 'ok'); await quiet(p, pb); if (o.apart && o.b !== false) both(pa, pb);
  return { io, p, A, B, pa, pb, a, b, ca, cb, code };
}
/** The same browser profile, copied. */
async function copyOf(p: Person, d: Device): Promise<Device> {
  const c = new Device(d.io, [...d.made], d as Any), rows: { type: 'put'; key: string; value: string }[] = []; if (d.level.status !== 'open') await d.level.open(); for await (const [key, value] of d.level.iterator()) rows.push({ type: 'put', key, value });
  await c.level.batch(rows); p.keys.set(c, p.keys.get(d) ?? null); return c;
}

test('I291: of two that both went on, the later one is told by the clock of the chain, not by that of a device', async () => {
  const { io, p, pa, pb, a, b, ca, cb, code } = await two({ apart: true, b: false }); assert.equal(said(await ca.vote('2')), 'ok'); await quiet(p, pa); a.stop();
  io.write({ ...io.read(), chainTime: io.read().chainTime + 3_600_000 }); assert.equal(said(await after(() => cb.vote('2'))), 'ok'); await quiet(p, pb); b.stop();
  pa.files.set(pa.last, await forge(pa.text, (x) => { x.createdAt = '2031-01-01T00:00:00.000Z'; }, code)); sync(pb, pa, [pb.last]);
  const c = await p.open(new Device(io), { paper: pa }); const r = await c.restoreBackup(null, code); assert.equal(show(r), 'false backup-parted', r.advice.text); assert.deepEqual(await log(c), ['a', 'b'], 'it has the later one, and the person is asked about the other: the device whose clock is years ahead went on earlier'); c.stop();
});
for (const apart of [false, true]) test(`I290: two devices, ${apart ? 'a program that brings the files from one folder to the other' : 'one folder'}: each has its own file, the one that went on is heard, and taking over goes back and forth`, async () => {
  const { io, p, A, pa, pb, a, b, ca, cb, code } = await two({ apart }); assert.deepEqual([pa.files.size, pb.files.size], [2, 2]); assert.equal(new Set((await lies(pa, code)).map((x) => x.by)).size, 2);
  for (const name of pa.files.keys()) { assert.match(name, /^unit-dapp-[0-9A-HJKMNP-TV-Z]{4}-[0-9a-z]{12}-[0-9a-f]{8}\.cgbackup$/); assert.ok(!code.replaceAll('-', '').toLowerCase().includes(name.split('-').at(-2)!)); }
  let n = sent(io).length; const before = new Map(pa.files), r = await ca.vote('x'); assert.equal(said(r), STOP.other); assert.match(plain(r.advice.text), /Another device goes on/); assert.equal(sent(io).length, n); assert.deepEqual(pa.files, before, 'a device that is stopped writes nothing');
  a.stop(); const a2 = await p.open(A, { paper: pa, hooks: by('a') }), c2 = await join(a2); await until('said at the start', () => a2.notices.at(-1) === 'changed-elsewhere'); assert.equal(said(await c2.vote('x')), STOP.other);
  const t = await a2.takeOver(); assert.equal(show(t), 'true restored', t.advice.text); assert.deepEqual(await log(a2), ['a', 'b']); assert.equal(said(await after(() => c2.vote('3'))), 'ok'); await quiet(p, pa); if (apart) both(pa, pb);
  n = sent(io).length; assert.equal(said(await cb.vote('x')), STOP.other); assert.equal(sent(io).length, n); { const codes: string[] = [], button = () => b.setUpBackup({ showCode: async (x) => { codes.push(x); }, ask: async () => { throw new Error('nothing to ask'); } }); assert.ok((await button()).ok, 'the backup button does it as well'); assert.deepEqual(codes, [], 'its sentence is what it brought, not the code'); assert.ok((await button()).ok); assert.deepEqual(codes, [code], 'pressed for nothing else: the code'); } assert.deepEqual(await log(b), ['a', 'b', 'a']); assert.equal(said(await after(() => cb.vote('4'))), 'ok');
  assert.deepEqual([pa.files.size, pb.files.size], [2, 2]); assert.ok(await p.allHeld() > 3); a2.stop(); b.stop();
});
for (const how of ['half of it', 'no file at all', 'only the one it was given', 'a file by hand', 'without a backup'] as const) test(`I871: told that the two are apart, a person goes on with this device while of the other one there is ${['a file by hand', 'without a backup'].includes(how) ? `its file there (${how})` : how}: what that one does later is asked about anew`, async () => {
  const { io, p, pa, pb, a, b, ca, cb, code } = await two({ apart: true, b: false }); assert.equal(said(await ca.vote('2')), 'ok'); await quiet(p, pa); assert.equal(said(await after(() => cb.vote('2'))), 'ok'); await quiet(p, pb);
  const given = how === 'only the one it was given'; if (!given) { sync(pa, pb, [pa.last]); assert.equal(said(await cb.vote('x')), STOP.other); } const t = await (given ? b.restoreBackup(pa.text, code) : b.takeOver()); assert.equal(show(t), 'false backup-parted', t.advice.text); assert.deepEqual(await log(b), ['a', 'b']);
  if (how === 'half of it') pb.files.set(pa.last, pa.text.slice(0, pa.text.length >> 1)); else if (how === 'no file at all') pb.files.delete(pa.last);
  const on = how === 'without a backup' ? null : await b.setUpBackup(how === 'a file by hand' ? { with: 'file' } : {}); if (on) assert.ok(on.ok, on.advice.text); else await b.continueWithout();
  if (how === 'half of it') { const n = sent(io).length; assert.equal(said(await cb.vote('x')), STOP.gap, 'what cannot be read is told of, and is no "nothing there"'); assert.equal(sent(io).length, n); }
  assert.equal(said(await ca.vote('3')), 'ok'); await quiet(p, pa); sync(pa, pb, [pa.last]); if (how !== 'a file by hand' && how !== 'without a backup') assert.equal(said(await cb.vote('x')), STOP.other);
  const again = await b.setUpBackup(); assert.equal(show(again), 'false backup-parted', again.advice.text); assert.deepEqual(await log(b), ['a', 'b'], 'nothing changed');
  const yes = await b.setUpBackup(); assert.equal(show(yes), 'true backup-older', yes.advice.text); assert.match(yes.advice.text, /goes on with its own data now/); assert.deepEqual(await log(b), ['a', 'b']); assert.ok((await b.takeOver()).ok); a.stop(); b.stop();
});
for (const anew of [false, true]) test(`I886: one device, and a file it made itself while the result of its request was saved and the entry not yet taken out${anew ? ', given to its page loaded anew at once (the mark that it landed is still there)' : ''}: nothing in it is new, and "restored" is not said`, async () => {
  const io = memoryWorld(), p = new Person(io), A = new Device(io), pa = new Paper(), a = await p.open(A, { paper: pa, hooks: by('a') }), code = await p.ready(a), ca = await fresh(a, undefined, { votes: 0, log: [] }); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, pa);
  let text = ''; const once = async () => { if (text || (await log(a)).length < 2) return; const l = (await A.journal.list()).entries; if (!l.some((x) => x.phase === 'submitted' || x.phase === 'submitting') || l.some((x) => x.landed)) return; const r = await a.makeBackup(); if (r.ok) text = typeof r.file === 'string' ? r.file : await (r.file as Blob).text(); };
  const { put, remove } = { put: A.journal.put.bind(A.journal), remove: A.journal.remove.bind(A.journal) }; A.journal.put = async (e) => { await once(); return put(e); }; A.journal.remove = async (k, id) => { await once(); return remove(k, id); };
  assert.equal(said(await ca.vote('2')), 'ok'); A.journal.put = put; A.journal.remove = remove; assert.ok(text, 'a file was made at that moment'); { const x = await boxOf(text, code); assert.equal(x.journal.length, 1); assert.equal(x.contracts[0].points[0].stateHash, x.journal[0].nextHash, 'its request is saved, and its entry is still there'); }
  let y = a, c = ca; if (anew) { a.stop(); assert.equal((await A.journal.list()).entries.filter((e) => e.landed).length, 1, 'its mark is there'); y = await p.open(A, { paper: pa, hooks: by('a') }); } else await quiet(p, pa); const n = sent(io).length, r = await y.restoreBackup(text, code); assert.equal(show(r), 'true backup-same', r.advice.text); assert.doesNotMatch(r.advice.text, /restored/); assert.deepEqual(await log(y), ['a', 'a']); assert.equal((await A.journal.list()).entries.filter((e) => !e.landed).length, 0); if (anew) c = await join(y);
  assert.equal(said(await after(() => c.vote('3'))), 'ok'); assert.equal(sent(io).length, n + 1); y.stop();
});
test('I885: one device, and the backup button is pressed while a request that is saved still has its entry: the envelope from before it went has all of it, so none after that says it holds something new', async () => {
  const io = memoryWorld(), p = new Person(io), A = new Device(io), pa = new Paper(), a = await p.open(A, { paper: pa, hooks: by('a') }), code = await p.ready(a), ca = await fresh(a, undefined, { votes: 0, log: [] }); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, pa);
  const put = A.journal.put.bind(A.journal), remove = A.journal.remove.bind(A.journal), wrote: { last?: number; open: number; saved: boolean }[] = []; let held = false;
  let before = 0; const look = async () => { const x = await boxOf(pa.text, code); wrote.push({ last: x.writer!.last, open: x.journal.length, saved: x.contracts[0].points[0].stateHash === x.journal[0]?.nextHash }); };
  const stay = async () => { if (held || (await log(a)).length < 2) return; held = true; before = (await boxOf(pa.text, code)).writer!.last!; for (let i = 0; i < 3; i++) { await a.setUpBackup(); await look(); await wait(150); await look(); } }; A.journal.put = async (e) => { await stay(); return put(e); }; A.journal.remove = async (k, id) => { await stay(); return remove(k, id); };
  assert.equal(said(await ca.vote('2')), 'ok'); A.journal.put = put; A.journal.remove = remove; await quiet(p, pa); await look();
  assert.ok(wrote.some((x) => x.saved), 'an envelope was written at that moment'); assert.deepEqual([...new Set(wrote.map((x) => x.last))], [before], JSON.stringify(wrote)); a.stop();
});
test('I290: both went on before the program brought anything: neither file is lost, both devices are stopped, and the person says which one goes on', async () => {
  const { io, p, pa, pb, a, b, ca, cb, code } = await two({ apart: true, b: false }); assert.equal(said(await ca.vote('2')), 'ok'); await quiet(p, pa);
  assert.equal(said(await after(() => cb.vote('2'))), 'ok', 'nothing here says that the other one went on'); await quiet(p, pb); const mine = await lies(pa, code), theirs = await lies(pb, code);
  // each brings its own, in any order and twice: each name has one writer
  for (const [f, t] of [[pb, pa], [pa, pb], [pb, pa]]) sync(f, t, [f.last]); const now = await lies(pa, code); for (const x of [mine.find((x) => x.text === pa.text), theirs.find((x) => x.text === pb.text)]) assert.ok(now.some((y) => y.text === x!.text), 'one of them is gone');
  const n = sent(io).length; assert.equal(said(await ca.vote('x')), STOP.other); assert.equal(said(await cb.vote('x')), STOP.other); assert.equal(sent(io).length, n);
  const q = await a.takeOver(); assert.equal(show(q), 'false backup-parted', q.advice.text); plain(q.advice.text); const t = await a.takeOver(); assert.ok(t.ok, t.advice.text); assert.deepEqual(await log(a), ['a', 'b']); assert.equal(said(await after(() => ca.vote('3'))), 'ok'); await quiet(p, pa); sync(pa, pb, [pa.last]);
  assert.equal(said(await cb.vote('x')), STOP.other); await p.allHeld(); a.stop(); b.stop();
});
test('I291: a third device: who took over from B has what B had from A, so an old file of A stops nobody, and a new one does', async () => {
  const { io, p, a, b, ca, code, pa } = await two(), C = new Device(io), c = await p.open(C, { paper: pa, hooks: by('c') }); assert.ok((await c.restoreBackup(null, code)).ok); assert.deepEqual(await log(c), ['a', 'b'], 'of two files the one that went on'); assert.ok((await c.setUpBackup()).ok);
  const cc = await join(c); assert.equal(said(await after(() => cc.vote('3'))), 'ok'); assert.equal(said(await cc.vote('4')), 'ok', 'and the file of A, which C never read as its own, is not in the way'); await quiet(p, pa); assert.equal(pa.files.size, 3); assert.equal(said(await ca.vote('x')), STOP.other);
  assert.ok((await a.takeOver()).ok); assert.deepEqual(await log(a), ['a', 'b', 'c', 'c'], 'A takes the newest of the two others'); assert.equal(said(await after(() => ca.vote('5'))), 'ok'); assert.equal(said(await cc.vote('x')), STOP.other); await p.allHeld(); a.stop(); b.stop(); c.stop();
});
test('I291: a file that is written again with nothing new in it (what was told is taken out, or its device left) stops nobody who has what was in it', async () => {
  const { io, p, pa, pb, a, b, ca, cb } = await two({ apart: true }); assert.ok((await a.takeOver()).ok); assert.equal(said(await after(() => ca.vote('3'))), 'ok'); const early = pa.text; sync(pa, pb, [pa.last]); assert.ok((await b.takeOver()).ok); assert.deepEqual(await log(b), ['a', 'b', 'a']);
  await quiet(p, pa); assert.notEqual(pa.text, early); sync(pa, pb, [pa.last]); assert.equal(said(await after(() => cb.vote('4'))), 'ok'); const left = pa.text; await a.stopKeepingBackup(); await until('it says that it left', () => pa.text !== left); sync(pa, pb, [pa.last]); assert.equal(said(await cb.vote('5')), 'ok');
  // but what came in since its last file is news, also when only the last word of a device that leaves has it
  assert.ok((await a.setUpBackup()).ok); sync(pb, pa, [pb.last]); assert.ok((await a.takeOver()).ok); await quiet(p, pa); sync(pa, pb, [pa.last]); assert.ok((await b.takeOver()).ok); assert.equal(said(await after(() => cb.vote('6'))), 'ok');
  pa.broken = 'write'; const at = a.vault.forContract(SPEC.contractAddress), is = await at.get(SPEC.privateStateId!) as Record<string, unknown>; await at.set(SPEC.privateStateId!, { ...is, note: 'of the app' }); await wait(100); pa.broken = undefined; const was = pa.text; await a.stopKeepingBackup(); await until('it left', () => pa.text !== was); sync(pa, pb, [pa.last]);
  const n = sent(io).length; assert.equal(said(await cb.vote('x')), STOP.other); assert.equal(sent(io).length, n); a.stop(); b.stop();
});
test('I290: a copy of the browser profile has the same name for its file: seen before its next request, and what the other one wrote stays', async () => {
  for (const apart of [false, true]) {
    const io = memoryWorld(), p = new Person(io), A = new Device(io), pa = new Paper(), a = await p.open(A, { paper: pa, hooks: by('a') }), code = await p.ready(a), ca = await fresh(a, undefined, { votes: 0, log: [] }); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, pa); a.stop();
    const C = await copyOf(p, A), pc = apart ? new Paper() : pa; if (apart) sync(pa, pc); pc.records.set(C.made, { id: 'c', handle: pc.handle() });
    const c = await p.open(C, { paper: pc, hooks: by('c') }), a2 = await p.open(A, { paper: pa, hooks: by('a') }), cc = await join(c), c2 = await join(a2); assert.equal(said(await cc.vote('2')), 'ok'); await quiet(p, pc); const its = pc.text; if (apart) sync(pc, pa); const n = sent(io).length;
    assert.equal(said(await c2.vote('x')), STOP.other, 'the file of this device holds what it did not write'); assert.equal(sent(io).length, n); assert.ok([...pa.files.values()].includes(its), 'and that is still there'); const t = await a2.takeOver(); assert.ok(t.ok, t.advice.text); assert.deepEqual(await log(a2), ['a', 'c']);
    assert.equal(said(await after(() => c2.vote('3'))), 'ok'); await quiet(p, pa); const all = await lies(pa, code); assert.equal(all.length, 2, 'from now on they are two'); assert.equal(new Set(all.map((x) => x.by)).size, 2); assert.ok(all.some((x) => x.text === its)); if (apart) both(pa, pc); assert.equal(said(await cc.vote('x')), STOP.other); await p.allHeld(); c.stop(); a2.stop();
  }
});
test('I902: a copy of the browser profile on another machine writes a file of its own from its first write on: two first writes in one moment, and a program that brings the folders together, lose neither; on the same machine the name stays', async () => {
  const at = (x: string) => ({ more: { machine: () => x } }); const io = memoryWorld(), p = new Person(io), A = new Device(io), pa = new Paper(), a = await p.open(A, { paper: pa, hooks: by('a'), ...at('one') } as any), code = await p.ready(a), ca = await fresh(a, undefined, { votes: 0, log: [] }); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, pa); a.stop(); const name = pa.last;
  const C = await copyOf(p, A), pc = new Paper(); sync(pa, pc); pc.records.set(C.made, { id: 'c', handle: pc.handle() });
  const c = await p.open(C, { paper: pc, hooks: by('c'), ...at('two') } as any), a2 = await p.open(A, { paper: pa, hooks: by('a'), ...at('one') } as any), cc = await join(c), c2 = await join(a2);
  assert.equal(said(await cc.vote('2')), 'ok'); assert.equal(said(await after(() => c2.vote('2'))), 'ok'); await quiet(p, pc); await quiet(p, pa); assert.equal(pa.last, name, 'the same machine: the same file'); assert.notEqual(pc.last, name);
  const its = pc.text, mine = pa.text; both(pa, pc); for (const f of [pa, pc]) for (const x of [its, mine]) assert.ok([...f.files.values()].includes(x), 'both are there');
  const n = sent(io).length; assert.equal(said(await c2.vote('x')), STOP.other); assert.equal(said(await cc.vote('x')), STOP.other); assert.equal(sent(io).length, n); c.stop(); a2.stop();
});
test('several accounts, networks and apps in one folder: each finds its own, and nobody else is in its way', async () => {
  const f = new Paper(), all: { p: Person; code: string; who: string; d: Device; s: Page }[] = [];
  for (const who of ['x', 'y', 'z']) { const io = memoryWorld(), p = new Person(io), d = new Device(io), s = await p.open(d, { paper: f, hooks: by(who), ...(who === 'z' ? { opts: { name: 'other-dapp' } } : {}) }), code = await p.ready(s); assert.equal(said(await (await fresh(s, undefined, { votes: 0, log: [] })).vote('1')), 'ok'); all.push({ p, code, who, d, s }); await quiet(p, f); }
  f.files.set('holiday.jpg', 'x'); f.files.set('unit-dapp-ABCD-2026-01-01-1200.cgbackup', 'a file by hand of somebody'); assert.equal([...f.files.keys()].filter((n) => /-[0-9a-f]{8}\.cgbackup$/.test(n)).length, 3); const was = new Map(f.files);
  for (const { p, code, who, s } of all) {
    const c = await join(s); assert.equal(said(await c.vote('2')), 'ok'); const n = await p.open(new Device(p.io), { paper: f, ...(who === 'z' ? { opts: { name: 'other-dapp' } } : {}) }); assert.ok((await n.restoreBackup(null, code)).ok); assert.deepEqual(await log(n), [who, who]); n.stop(); await quiet(p, f);
  }
  // the code of another account, and the same code in another app
  const s = await all[0].p.open(new Device(all[0].p.io), { paper: f, opts: { name: 'other-dapp' } }), r = await s.restoreBackup(null, all[0].code); assert.equal(show(r), 'false backup-not-found'); assert.match(plain(r.advice.text), /in the folder you chose/); s.stop();
  for (const [name, text] of was) if (!/-[0-9a-f]{8}\.cgbackup$/.test(name)) assert.equal(f.files.get(name), text); for (const x of all) { await x.p.allHeld(); x.s.stop(); }
});
test('I291: the copies that such programs and people make: an old one stops nobody, one that holds something newer is heard', async () => {
  const { io, p, a, b, ca, cb, code, pa } = await two({ b: false }), [name] = (await lies(pa, code)).filter((x) => x.text === pa.text).map((x) => x.name), old = pa.files.get(name)!; assert.equal(said(await after(() => cb.vote('2'))), 'ok'); await quiet(p, pa);
  pa.files.set(name.replace('.cgbackup', ' (1).cgbackup'), old); pa.files.set(name.replace('.cgbackup', " (Bob's conflicted copy 2026-12-27).cgbackup"), old); assert.equal(said(await cb.vote('3')), 'ok', 'an old text of its own, twice'); await quiet(p, pa);
  // the other device's newest is only in such a copy: its own name was lost to an older one
  assert.ok((await a.takeOver()).ok); assert.equal(said(await after(() => ca.vote('4'))), 'ok'); await quiet(p, pa); const its = pa.last, text = pa.text; pa.files.set(`${its.slice(0, -9)}-conflict-1.cgbackup`, text); pa.files.set(its, [...pa.files.values()][0]);
  const n = sent(io).length; assert.equal(said(await cb.vote('x')), STOP.other); assert.equal(sent(io).length, n); assert.ok((await b.takeOver()).ok); assert.deepEqual(await log(b), ['a', 'b', 'b', 'a']); await p.allHeld(); a.stop(); b.stop();
});
for (const how of ['half of it', 'nothing yet', 'locked', 'of a later version'] as const) test(`I293: a file of another device that cannot be read (${how}): said once, before the wallet, never called old, and the next press is the answer`, async () => {
  const { io, p, a, b, ca, cb, code, pa } = await two(), its = (await lies(pa, code)).find((x) => x.text !== pa.text)!; let asked = 0; b.stop(); const hooks = { ...by('b'), asked: () => { asked++; } }; void cb; void ca; a.stop();
  const B2 = new Device(io), s = await p.open(B2, { paper: pa, hooks }), whole = pa.text; // a new device: one file is whole, the other one is not
  if (how === 'locked') pa.locked.add(its.name); else pa.files.set(its.name, how === 'half of it' ? its.text.slice(0, 700) : how === 'nothing yet' ? '' : JSON.stringify({ format: 'call-guard-backup', v: 3, x: 1 })); const bad = pa.files.get(its.name);
  const r = await s.restoreBackup(null, code); assert.equal(show(r), 'false backup-gap', r.advice.text); assert.match(plain(r.advice.text), /cannot be read now.*can be a newer backup of another device/s); assert.doesNotMatch(r.advice.text, /\bold|earlier/); assert.equal((await s.vault.list()).entries.length, 0);
  assert.equal(show(await s.restoreBackup(null, code)), 'true restored'); assert.ok((await s.setUpBackup()).ok); const c = await join(s), n = sent(io).length;
  assert.equal(said(await after(() => c.vote('3'))), 'ok', 'the person said so already');
  { // another one that cannot be read, while this device goes on: asked once, and before the wallet
    const m = asked; pa.files.set(its.name.replace('.cgbackup', '-2.cgbackup'), 'x'); const q = await c.vote('4'); assert.equal(said(q), STOP.gap); assert.equal(asked, m, 'the wallet was not asked'); assert.equal(said(await c.vote('4')), 'ok'); assert.equal(said(await c.vote('5')), 'ok', 'once'); assert.equal(sent(io).length, n + 3);
    assert.equal(pa.files.get(its.name), bad, 'nobody writes over it or takes it away'); pa.locked.clear(); pa.files.set(its.name, its.text); pa.files.delete(its.name.replace('.cgbackup', '-2.cgbackup')); assert.equal(said(await c.vote('6')), 'ok', 'there it is, and it was an old one'); await p.allHeld();
  }
  void whole; s.stop();
});
test('I433: a write that failed leaves no empty file: another device hears nothing of a file it cannot read, and what was there stays', async () => {
  for (const broken of ['full', 'dies'] as const) {
    const io = memoryWorld(), p = new Person(io), A = new Device(io), f = new Paper(), a = await p.open(A, { paper: f }); f.broken = broken; const r = await a.setUpBackup(); void r; const c = await fresh(a); await c.vote('1'); const b = await a.setUpBackup(); assert.ok(!b.ok, broken); assert.deepEqual([...f.files], [], broken);
    f.broken = undefined; const code = await p.ready(a); assert.equal(said(await c.vote('1')), 'ok'); await quiet(p, f); const was = [...f.files]; assert.equal(was.length, 1); f.broken = broken; await c.vote('2'); assert.deepEqual([...f.files], was, `${broken}: the good one stays`);
    const n = await p.open(new Device(io), { paper: f }); assert.equal(show(await n.restoreBackup(null, code)), 'true restored', broken); n.stop(); a.stop();
    f.files.set(was[0][0], ''); const b2 = await p.open(A, { paper: f }); const c2 = await join(b2); await c2.vote('3'); assert.ok(f.files.has(was[0][0]), `${broken}: an empty file that was there before is not taken away`); b2.stop();
  }
});
test('I293: the unread file turns out to be newer: heard at the next request', async () => {
  const { io, p, a, b, ca, cb, pa, pb } = await two({ apart: true }); assert.ok((await a.takeOver()).ok); assert.equal(said(await after(() => ca.vote('3'))), 'ok'); await quiet(p, pa); const its = pa.last, text = pa.text; a.stop(); pb.files.set(its, text.slice(0, 900)); // (a folder each: in one folder B may see it while it is whole)
  assert.equal(said(await cb.vote('x')), STOP.gap); assert.equal(said(await cb.vote('4')), 'ok', 'the person goes on without it'); const n = sent(io).length; pb.files.set(its, text); assert.equal(said(await cb.vote('x')), STOP.other); assert.equal(sent(io).length, n); b.stop();
});
test('I294: the folder is gone: said at the start and at a press, before the wallet; the button asks for a folder, and everything is in it', async () => {
  const io = memoryWorld(), p = new Person(io), A = new Device(io), f = new Paper(); let asked = 0, s = await p.open(A, { paper: f }); await p.ready(s); let c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await quiet(p, f); s.stop(); f.away = true;
  s = await p.open(A, { paper: f, hooks: { asked: () => { asked++; } } }); await until('said', () => s.notices.at(-1) === 'auto-backup-lost'); plain(s.texts.at(-1)!); assert.equal(await s.autoBackup(), 'lost'); c = await join(s); const r = await c.vote('x'); assert.equal(said(r), STOP.gone); assert.match(plain(r.advice.text), /cannot be opened.*choose a folder/s); assert.ok(r.setUp); assert.equal(asked, 0);
  const n = f.picked; f.closed = true; assert.equal((await s.setUpBackup()).advice.code, 'backup-first'); f.closed = false; f.away = false; const its = new Map(f.files); f.files.clear(); f.closed = true; assert.equal((await s.setUpBackup()).advice.code, 'backup-first', 'I585: it came back empty: a window'); assert.equal(f.files.size, 0); f.closed = false; for (const [k, v] of its) f.files.set(k, v); const g = await s.setUpBackup(); assert.ok(g.ok, g.advice.text); assert.equal(f.picked, n + 2, 'the folder is there again: no window'); assert.equal(f.files.size, 1); assert.equal(said(await c.vote('2')), 'ok'); await p.allHeld(); s.stop();
});
/** One device whose backups are in a folder, with one request in it. */
async function alone() { const io = memoryWorld(), p = new Person(io), A = new Device(io), f = new Paper(), s = await p.open(A, { paper: f }); await p.ready(s); const c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await quiet(p, f); return { io, p, A, f, s, c }; }
const ODD = ['NotReadableError', 'NoModificationAllowedError', 'InvalidStateError', 'SecurityError', 'AbortError', 'QuotaExceededError', 'TypeMismatchError', 'UnknownError', 'NotAllowedError'];
test('I315: a folder that cannot be opened, whatever the browser calls it, is not a permission: the press says so, and the button asks for a folder in the same press', async () => {
  for (const name of ODD) {
    const { io, p, f, s, c } = await alone(), n = sent(io).length; f.odd = { at: 'values', name, upTo: f.picked }; const from = f.picked;
    const r = await c.vote('2'); assert.equal(said(r), STOP.gone, name); assert.match(plain(r.advice.text), /cannot be opened.*choose a folder/s, name); assert.equal(await s.autoBackup(), 'lost', name); assert.equal(sent(io).length, n);
    const b = await s.setUpBackup(); assert.ok(b.ok, `${name}: ${b.advice.text}`); assert.equal(f.picked, from + 1, `${name}: a window`); assert.equal(said(await c.vote('2')), 'ok', name); await p.allHeld(); s.stop();
  }
});
test('I315: a file there that cannot be written or read back: the button says that the next press asks for another folder, also after a reload, and it does', async () => {
  for (const at of ['createWritable', 'close', 'getFile'] as const) for (const name of ODD) {
    const w = await alone(); let { s, c } = w; const { p, A, f } = w; f.odd = { at, name, upTo: f.picked }; const from = f.picked, what = `${at} ${name}`; assert.match(said(await c.vote('2')), /^not-sent backup-first/, what);
    for (const again of [false, true]) { if (again) { s.stop(); s = await p.open(A, { paper: f }); c = await join(s); }
      const b = await s.setUpBackup(); const full = name === 'QuotaExceededError' && at !== 'getFile'; assert.equal(show(b), full ? 'false storage-full' : 'false backup-failed', what); if (!full) assert.match(plain(b.advice.text), /press the same button once more and choose another folder/, what); assert.equal(f.picked, from, what); }
    const b = await s.setUpBackup(); assert.ok(b.ok, `${what}: ${b.advice.text}`); assert.equal(f.picked, from + 1, what); assert.equal(said(await c.vote('2')), 'ok', what); await p.allHeld(); s.stop();
  }
});
test('I315: a permission the browser does not ask for any more: the button after that opens the window for a folder', async () => {
  const { p, f, s, c } = await alone(), pick = f.handle.bind(f); f.handle = () => { f.permission = 'granted'; return pick(); }; f.permission = 'prompt'; f.onAsk = 'denied'; const from = f.picked;
  const r = await c.vote('2'); assert.equal(said(r), STOP.gone); assert.match(plain(r.advice.text), /does not allow/); const b = await s.setUpBackup(); assert.ok(b.ok, b.advice.text); assert.equal(f.picked, from + 1); assert.equal(said(await c.vote('2')), 'ok'); await p.allHeld(); s.stop();
});
test('I315: a folder that does not answer (a share that is gone): the button opens the window for another one all the same', async () => {
  const { p, f, s, c } = await alone(); f.odd = { at: 'values', name: 'never', upTo: f.picked }; const from = f.picked; assert.match(said(await c.vote('2')), /^not-sent backup-first/);
  const b = await Promise.race([s.setUpBackup(), wait(20_000)]); assert.ok(b?.ok, b ? b.advice.text : 'the button never says how it ended'); assert.equal(f.picked, from + 1); assert.equal(said(await c.vote('2')), 'ok'); await p.allHeld(); s.stop();
});
test('I315: a new device whose folder cannot be read lets go of it: the next press asks for a folder', async () => {
  const { io, p, a, b, code, pa } = await two(); a.stop(); b.stop(); const s = await p.open(new Device(io), { paper: pa }); for (const n of pa.files.keys()) pa.locked.add(n); const from = pa.picked;
  for (const i of [1, 2]) { assert.equal(show(await s.restoreBackup(null, code)), 'false backup-unreadable'); assert.equal(pa.picked, from + i); assert.equal(await s.autoBackup(), 'off'); } pa.locked.clear(); assert.equal(show(await s.restoreBackup(null, code)), 'true restored'); s.stop();
});
test('I316: the own file of a device cannot be read for a while: nothing of it is taken for another device\'s, no second file is made, and then it goes on in the same one', async () => {
  const { io, p, f, s, c } = await alone(), n = sent(io).length, name = f.last; f.locked.add(name);
  for (let i = 0; i < 4; i++) { const r = await c.vote('2'); assert.equal(said(r), STOP.gone); assert.match(plain(r.advice.text), /could not be saved first/); } await wait(3_000); assert.deepEqual([...f.files.keys()], [name]); assert.equal(sent(io).length, n);
  f.locked.clear(); assert.equal(said(await c.vote('2')), 'ok'); await quiet(p, f); assert.deepEqual([...f.files.keys()], [name]); await p.allHeld(); s.stop();
});
for (const name of ['NotReadableError', 'NotFoundError']) test(`I316: a file is replaced while it is read (Chromium: ${name}): it is read again, and what is in it counts`, async () => {
  const { io, a, b, ca, cb, pa } = await two(), n = sent(io).length; pa.odd = { at: 'text', name, times: 2, of: pa.last }; assert.equal(said(await ca.vote('x')), STOP.other, 'the other device went on'); assert.equal(pa.odd.times, 0); assert.equal(sent(io).length, n);
  pa.odd = { at: 'text', name, times: 2 }; assert.equal(said(await cb.vote('3')), 'ok'); assert.equal(pa.files.size, 2); a.stop(); b.stop();
});
test('I292: a new device: the folder picked with the code, one file picked with it, the window closed, a folder without a backup of it', async () => {
  const { io, p, a, b, code, pa } = await two(); a.stop(); b.stop();
  const one = await p.open(new Device(io), { paper: pa }); assert.equal(show(await one.restoreBackup(pa.text, code)), 'true restored'); assert.deepEqual(await log(one), ['a', 'b']); assert.equal(pa.picked, 2, 'one file: no window'); one.stop();
  const s = await p.open(new Device(io), { paper: pa }); pa.closed = true; assert.match(plain((await s.restoreBackup(null, code)).advice.text), /No folder was chosen/); pa.closed = false; assert.equal(show(await s.restoreBackup(null, code.replace(/.$/, (x) => (x === '7' ? '8' : '7')))), 'false backup-code-typo');
  const empty = new Paper(), e = await p.open(new Device(io), { paper: empty }), no = await e.restoreBackup(null, code); assert.equal(show(no), 'false backup-not-found'); assert.match(plain(no.advice.text), /in the folder you chose/); assert.equal(await e.autoBackup(), 'off', 'and it is let go: the next press asks again'); Object.assign(empty, { files: pa.files, last: pa.last }); assert.ok((await e.restoreBackup(null, code)).ok); assert.equal(empty.picked, 2); assert.deepEqual(await log(e), ['a', 'b']); e.stop();
  assert.ok((await s.restoreBackup(null, code)).ok); assert.ok((await s.setUpBackup()).ok); assert.equal(said(await after(async () => (await join(s)).vote('3'))), 'ok'); s.stop();
});
test('I295: the files of devices that are given up stay: nothing here takes one away; and a device whose backups go somewhere else says so in its own', async () => {
  const { io, p, A, a, b, cb, code, pa } = await two(); for (const x of ['3', '4']) assert.equal(said(await cb.vote(x)), 'ok'); await b.forgetBackup(); await b.stopKeepingBackup(); assert.equal(pa.files.size, 2); const all = await lies(pa, code); assert.deepEqual(all.map((x) => x.left).sort(), [false, true]); assert.equal(await b.autoBackup(), 'off'); b.stop(); void A;
  // who takes that one is told that it is an old one
  const t = await a.takeOver(); assert.equal(show(t), 'false backup-older', t.advice.text); assert.match(plain(t.advice.text), /does not back up there any more/); assert.ok((await a.takeOver()).ok); assert.deepEqual(await log(a), ['a', 'b', 'b', 'b']); a.stop();
  const c = await p.open(new Device(io), { paper: pa }), u = await c.restoreBackup(null, code); assert.equal(show(u), 'true restored', 'nobody asks about the old one: somebody went on from it'); assert.deepEqual(await log(c), ['a', 'b', 'b', 'b']); c.stop();
});
test('the folder of a second contract and a second tab: one device, one file', async () => {
  const io = memoryWorld(), p = new Person(io), A = new Device(io), f = new Paper(), a = await p.open(A, { paper: f }); await p.ready(a); const b = await p.open(A, { paper: f }), c = await fresh(a), d = await fresh(b, SPEC2);
  for (const x of ['1', '2', '3']) { const r = await Promise.all([c.vote(x), d.vote(x)]); assert.deepEqual(r.map(said), ['ok', 'ok']); } await quiet(p, f); assert.equal(f.files.size, 1); assert.ok(![...a.notices, ...b.notices].includes('changed-elsewhere')); await p.allHeld(); a.stop(); b.stop();
});

const only = process.argv[2]; let bad = 0; void ADVICE_CODES;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; const t = performance.now(); try { await fn(); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.message ?? e).split('\n').filter(Boolean).slice(0, 6).join(' | ').slice(0, 400)}\n    ${String((e as Error)?.stack).split('\n').find((l) => l.includes('folder.unit')) ?? ''}`); } }
if (bad) console.log(`${bad} red`); process.exit(bad ? 1 : 0);
