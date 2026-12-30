// Two devices of one person, or two tabs of one, and a store that loses, delays or refuses (INVARIANTS I163, I195-I198): who goes on, who is
// told, and when the wallet is not asked at all. The random search over the same is test/backup-two.prop.ts.
// node test/backup-two.unit.ts [part of a name]: only those.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { openBox } from '../portable/index.ts';
import { Contracts, nameOf } from './authority.fixture.ts';
import { ADDR, PW, fakeChain, fakeFind, fakeProviders, fakeSdk, type Hooks } from './start.fixture.ts';
import { SPEC as DEPLOY, memoryWorld, pageLiveness, sent, type Device as Any } from './deploy.fixture.ts';
import { Bank, NIGHT, PayDevice } from './transfer.fixture.ts';
import { NAME, THREE, Together, room, said as told } from './together.fixture.ts';
import { Device, MARK, Paper, Person, QUICK, SPEC, SPEC2, after, edit, fresh, join, plain, said, state, until, wait, type Page } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const world = () => { const io = memoryWorld(), p = new Person(io), d = new Device(io); return { io, p, d }; };
const STOP = { gone: 'not-sent backup-first again', other: 'not-sent changed-elsewhere again' };
/** What was told is out of the envelope (I169): nothing is written any more by itself. */
const quiet = (p: Person, code: string) => until('quiet', async () => (await openBox(p.shelf.text, code)).payload.journal.length === 0);
const writer = async (p: Person, text = p.shelf.text) => { for (const c of p.codes) try { return (await openBox(text, c)).payload.writer; } catch { /* another code */ } return undefined; };
/** A, with a request made and quiet; B restored from the store and goes on (votes). */
async function two(o: { b?: boolean; a?: Parameters<Person['open']>[1] } = {}) {
  const w = world(), a = await w.p.open(w.d, o.a), code = await w.p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  await quiet(w.p, code);
  const B = new Device(w.io), b = await w.p.open(B); assert.ok((await b.restoreBackup(null, code)).ok); if (o.b !== false) assert.equal(said(await (await join(b)).vote('b')), 'ok'); await quiet(w.p, code); await wait(30);
  return { ...w, a, ca, code, B, b };
}
/** The same browser profile, copied while it is closed or running. */
async function copyOf(p: Person, d: Device): Promise<Device> {
  const c = new Device(d.io, d.made, d as Any); let rows: { type: 'put'; key: string; value: string }[] = [];
  for (let i = 0; ; i++) { try { rows = []; if (d.level.status !== 'open') await d.level.open(); for await (const [key, value] of d.level.iterator()) rows.push({ type: 'put', key, value }); break; } catch (e) { if (i > 20) throw e; await wait(2); } } // (as Device.died())
  await c.level.batch(rows); p.keys.set(c, p.keys.get(d) ?? null); return c;
}

for (const how of ['forgetBackup() on the new device', 'the store lost it'] as const) test(`1 taken over from, and then the envelope is gone (${how}): the old device still sends nothing, in a new page too`, async () => {
  const { io, p, d, a, ca, code, b, B } = await two(); if (how === 'the store lost it') assert.equal(said(await ca.vote('2')), STOP.other); a.stop();
  if (how !== 'the store lost it') { assert.equal((await b.forgetBackup()).code, 'backup-forgotten'); } else p.shelf.data.clear();
  b.stop(); const n = sent(io).length, a2 = await p.open(d), c2 = await join(a2), r = await c2.vote('2'); assert.match(said(r), /^not-sent (changed-elsewhere|backup-first) again$/); assert.equal(sent(io).length, n, 'nothing went out'); assert.equal(p.shelf.data.size, 0, 'and nothing was put there as if this were the device that goes on'); assert.ok(r.setUp); plain(r.advice.text);
  await until('the notice says it too', () => ['changed-elsewhere', 'backup-missing'].includes(a2.notices.at(-1)!));
  // taking over is not possible: nothing of the other device is there
  const t = await a2.takeOver(); assert.ok(!t.ok); plain(t.advice.text); assert.match(said(await c2.vote('2')), /^not-sent/); assert.equal(sent(io).length, n);
  if (how === 'the store lost it') { // it knows of the other device: that one's file by hand brings everything here, and it goes on
    assert.match(t.advice.text, /its backup is not where the backups go/); const b2 = await p.open(B), f = await b2.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; b2.stop();
    const back = await a2.restoreBackup(f.file, code); assert.ok(back.ok, back.advice.text); assert.deepEqual((await state(a2)).votes, 2); { const c2 = await join(a2); assert.equal(said(await after(() => c2.vote('3'))), 'ok'); } assert.equal((await state(a2)).votes, 3); assert.equal(await p.allHeld(), p.went.length);
    const b3 = await p.open(B); assert.equal(said(await (await join(b3)).vote('4')), STOP.other, 'and now the other one is the old one'); b3.stop();
  } else { // it does not know: whoever still presses the button after reading that goes on
    assert.ok((await a2.setUpBackup()).ok); assert.equal(said(await c2.vote('2')), 'ok'); await p.allHeld();
  }
  a2.stop();
});
test('1 the envelope is gone and no other device ever went on: told once, and one press puts it there again', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); a.stop(); p.shelf.data.clear();
  const a2 = await p.open(d); await until('at the start', () => a2.notices.at(-1) === 'backup-missing'); assert.match(plain(a2.texts.at(-1)!), /If you have gone on on another device meanwhile, use that one/); assert.equal(p.shelf.data.size, 0, 'not written by itself');
  const c2 = await join(a2); assert.equal(said(await c2.vote('2')), STOP.gone); assert.equal(sent(io).length, 1); const s = await a2.setUpBackup(); assert.ok(s.ok && s.code === code && s.confirmed); assert.equal(said(await c2.vote('2')), 'ok'); await p.allHeld(); await until('nothing is said', () => a2.notices.at(-1) === null);
  // it comes back by itself (another replica answered): no press is needed
  const keep = new Map(p.shelf.data); p.shelf.data.clear(); assert.equal(said(await c2.vote('3')), STOP.gone); p.shelf.data = keep; a2.stop(); const a3 = await p.open(d); await until('there after all', () => a3.notices.at(-1) === null || !a3.notices.length); await wait(20); assert.equal(said(await (await join(a3)).vote('3')), 'ok'); await p.allHeld(); a3.stop();
});
test('1 the first envelope of all, refused at once by the store: nothing of this device was ever there, so nobody is told that it is lost', async () => {
  const { p, d } = world(), a = await p.open(d); await p.ready(a); const c = await fresh(a), store = p.shelf; let bad = 1; store.during = () => { if (bad-- > 0) throw new Error('413'); };
  for (let i = 0, r; i < 3; i++) { r = await c.vote('1'); if (r.ok) break; assert.doesNotMatch(r.advice.text, /There is no backup of this device/); } assert.equal((await state(a)).votes, 1); a.stop();
});

test('I248 without a backup beside another device, and the file chosen before still takes writes: it stays "without", and the wallet is not asked in vain', async () => {
  const { io, p, d } = world(), paper = new Paper(); let asked = 0; const a = await p.open(d, { more: { autoFile: paper.file(d.life) }, hooks: { asked: () => { asked++; } } }), code = await p.ready(a, { with: 'store' }), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); assert.ok((await a.setUpBackup({ with: 'window' })).ok); assert.equal(said(await ca.vote('2')), 'ok');
  const b = await p.open(new Device(io)), one = await b.restoreBackup(null, code), two = await b.restoreBackup(null, code); assert.ok(two.ok, `${one.advice.text} / ${two.advice.text}`); const cb = await join(b); await after(() => cb.vote('3')); await wait(30); b.stop();
  for (let i = 0; i < 2 && (await a.continueWithout()).code !== 'backup-without'; i++); const t = await p.open(d, { more: { autoFile: paper.file(d.life) }, hooks: { asked: () => { asked++; } } }), ct = await join(t), n = asked, r = await ct.vote('4'); assert.deepEqual([said(r), asked - n], ['ok', 1]); a.stop(); t.stop();
});
test('2 continueWithout() on a device that was taken over from: told first, and only the second press goes on; the other device keeps its envelope', async () => {
  const { io, p, a, ca, b, d, code } = await two(); assert.equal(said(await ca.vote('2')), STOP.other); const n = sent(io).length;
  const one = await a.continueWithout(); assert.equal(one.code, 'changed-elsewhere'); assert.match(plain(one.text), /press the same button once more/); assert.equal(said(await ca.vote('2')), STOP.other, 'read, and nothing pressed'); assert.equal(sent(io).length, n);
  assert.equal((await a.continueWithout()).code, 'backup-without'); assert.equal(said(await ca.vote('2')), 'ok'); await quiet(p, code); await wait(30); const env = p.shelf.text; await until('said', () => a.notices.at(-1) === 'backup-without'); await wait(50); assert.equal(p.shelf.text, env, 'the envelope of the other device is left alone'); assert.notEqual((await writer(p))!.device, undefined);
  assert.equal(said(await (await join(b)).vote('3')), 'ok', 'which goes on as before'); a.stop(); const a2 = await p.open(d); assert.equal(said(await (await join(a2)).vote('4')), 'ok', 'decided: not asked again'); a2.stop(); b.stop();
});
test('2 without a backup since before the other device took over: stopped all the same, and told', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code);
  assert.equal((await a.continueWithout()).code, 'backup-without'); assert.equal(said(await ca.vote('2')), 'ok'); await wait(50);
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal(said(await (await join(b)).vote('b')), 'ok'); const n = sent(io).length;
  assert.equal(said(await ca.vote('3')), STOP.other); assert.equal(sent(io).length, n);
  p.shelf.mode = 'error'; assert.equal(said(await ca.vote('3')), STOP.other, 'kept, with the store down'); a.stop(); const a2 = await p.open(d); assert.equal(said(await (await join(a2)).vote('3')), STOP.other, 'and in a new page'); assert.equal(sent(io).length, n); a2.stop(); b.stop();
});
test('2 F30 "without a backup" was said, the store took nothing since, and another device took over: that device comes first, also in a page that has no store to ask', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(30);
  p.shelf.mode = 'error'; assert.equal((await a.continueWithout()).code, 'backup-without'); assert.equal(said(await ca.vote('2')), 'ok'); a.stop(); await wait(50); p.shelf.mode = 'up';
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal(said(await after(async () => (await join(b)).vote('b'))), 'ok'); const n = sent(io).length;
  const a2 = await p.open(d); assert.equal(said(await (await join(a2)).vote('3')), STOP.other); a2.stop(); const a3 = await p.open(d, { store: false }); assert.equal(said(await (await join(a3)).vote('3')), STOP.other); assert.equal(sent(io).length, n); a3.stop(); b.stop();
});
for (const way of ['store', 'window'] as const) test(`2 taking over with the same data here already (${way}): no file is spoken of, and who goes on has changed`, async () => {
  const { io, p, d } = world(), paper = way === 'window' ? { paper: new Paper() } : {}, says = (r: any) => { assert.ok(r.ok, r.advice.text); assert.doesNotMatch(r.advice.text, /file|changed/); return `${r.advice.code} ${/use this device only/.test(r.advice.text) ? 'taken' : 'kept'}`; };
  const a = await p.open(d, paper), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await wait(80); assert.equal(says(await a.takeOver()), 'backup-same kept', 'its own');
  const b = await p.open(new Device(io), paper); assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b); assert.equal(said(await ca.vote('2')), STOP.other); // the same on both, and b goes on
  assert.equal(says(await a.takeOver()), 'backup-same taken'); assert.equal(said(await cb.vote('2')), STOP.other, 'which stops the other one'); assert.equal(says(await b.setUpBackup()), 'backup-same taken', 'and the backup button says the same'); assert.equal(said(await ca.vote('2')), STOP.other);
  assert.equal(said(await cb.vote('2')), 'ok'); await wait(80); a.stop(); b.stop();
});
for (const way of ['file', 'window'] as const) for (const first of ['here', 'there'] as const) {
  /** Both go on from the same data, each with its backups where the other does not look by itself: whoever presses second is told before anything goes. */
  const second = async (a: Page, ca: Call, b: Page, cb: Call, io: WorldIo) => { const n = sent(io).length, [x, y] = first === 'here' ? [ca, cb] : [cb, ca]; await wait(60); let r = said(await after(() => x.vote('x'))), one = r === 'ok'; if (!one) assert.equal(r, STOP.other); await wait(60); r = said(await after(() => y.vote('y'))); if (one) assert.equal(r, STOP.other, 'it went from a state that lacks what the other one sent'); assert.equal(sent(io).length, n + (one || r === 'ok' ? 1 : 0)); void a; void b; };
  test(`2 taken over from and told, then a file of the other device restored by hand, and the backups moved to a ${way}; first presses ${first}: still one of the two at a time`, async () => {
    const paper = new Paper(), { io, a, ca, b, code } = await two({ a: { more: { autoFile: paper.file() } } }), cb = await join(b); assert.equal(said(await ca.vote('2')), STOP.other); assert.equal(said(await after(() => cb.vote('2'))), 'ok'); await wait(60);
    const f = await b.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; const r = await a.restoreBackup(f.file, code); assert.ok(r.ok, r.advice.text); assert.ok((await a.setUpBackup({ with: way })).ok); await second(a, ca, b, cb, io); a.stop(); b.stop();
  });
  test(`2 a new device restores a file by hand while the store is down, and its backups go to a ${way}; first presses ${first}: still one of the two at a time once the store answers`, async () => {
    const { io, p, d } = world(), a = await p.open(d, { more: QUICK }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await wait(60); const f = await a.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; await wait(30);
    const paper = new Paper(), e = new Device(io), b = await p.open(e, { opts: { backupStore: p.shelf.for(e.life) }, more: { ...QUICK, autoFile: paper.file() } }); p.shelf.mode = 'error'; const r = await b.restoreBackup(f.file, code); assert.ok(r.ok, r.advice.text); const s = await b.setUpBackup({ with: way }); assert.ok(s.ok, s.advice.text); const cb = await join(b);
    p.shelf.mode = 'up'; await second(b, cb, a, ca, io); a.stop(); b.stop();
  });
}
test('2 a new device came by a file while the store was down, and the first one went on since: its first press asks the store, before anything else did: still one of the two at a time', async () => {
  const { io, p, d } = world(), a = await p.open(d, { more: QUICK }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await wait(60); const f = await a.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; await wait(30);
  const paper = new Paper(), e = new Device(io), b = await p.open(e, { opts: { backupStore: p.shelf.for(e.life) }, more: { ...QUICK, autoFile: paper.file() } }); p.shelf.mode = 'error'; const r = await b.restoreBackup(f.file, code); assert.ok(r.ok, r.advice.text); assert.ok((await b.setUpBackup({ with: 'file' })).ok); const cb = await join(b); await wait(60);
  p.shelf.mode = 'up'; assert.equal(said(await after(() => ca.vote('x'))), 'ok'); const n = sent(io).length; assert.equal(said(await cb.vote('y')), STOP.other); assert.equal(sent(io).length, n); a.stop(); b.stop();
});
test('2 another place for the backups of a device that was taken over from: told first as well', async () => {
  for (const way of ['file', 'window'] as const) {
    const paper = new Paper(), { io, a, ca, b } = await two({ a: { more: { autoFile: paper.file() } } }), n = sent(io).length; const one = await a.setUpBackup({ with: way }); assert.ok(!one.ok); assert.equal(one.advice.code, 'changed-elsewhere'); assert.match(plain(one.advice.text), /once more/); assert.equal(paper.picked, 0);
    assert.equal(said(await ca.vote('2')), STOP.other); assert.equal(sent(io).length, n); assert.ok((await a.setUpBackup({ with: way })).ok); await wait(5); assert.equal(said(await ca.vote('2')), 'ok'); a.stop(); b.stop();
  }
});
test('2 moved to a file by hand while the store was down; the other device took over there: found out at the next request', async () => {
  const { io, p, d } = world(), a = await p.open(d, { more: QUICK }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code);
  p.shelf.mode = 'error'; assert.ok((await a.setUpBackup({ with: 'file' })).ok); await wait(5); assert.equal(said(await ca.vote('2')), 'ok'); p.shelf.mode = 'up'; const b = await p.open(new Device(io)), old = await b.restoreBackup(null, code); if (!old.ok) assert.match(old.advice.text, /is an old one/); assert.ok(old.ok || (await b.restoreBackup(null, code)).ok); { const cb = await join(b); assert.equal(said(await after(() => cb.vote('b'))), 'ok'); } const n = sent(io).length;
  assert.equal(said(await ca.vote('3')), STOP.other); assert.equal(sent(io).length, n); a.stop(); b.stop();
});

test('the backups of a device move out of the store and it goes on: what stays there says that it is an old one, to whoever takes it', async () => {
  for (const down of [false, true]) {
    const { io, p, d } = world(), a = await p.open(d, { more: QUICK }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(30); if (down) p.shelf.mode = 'error';
    assert.ok((await a.setUpBackup({ with: 'file' })).ok); await wait(5); if (!down) assert.equal((await writer(p))!.left, true); assert.equal(said(await ca.vote('2')), 'ok'); if (down) { assert.equal((await writer(p))!.left, undefined); p.shelf.mode = 'up'; assert.equal(said(await ca.vote('3')), 'ok'); await until('told once it can be', async () => (await writer(p))!.left === true); }
    const votes = (await state(a)).votes, f = await a.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; const puts = p.shelf.puts.length; await wait(60); assert.equal(p.shelf.puts.length, puts, 'once');
    // a new device with the code alone hears it, and brings the old one only when asked again
    const b = await p.open(new Device(io)), one = await b.restoreBackup(null, code); assert.ok(!one.ok); assert.match(plain(one.advice.text), /is an old one/); assert.equal((await b.join(SPEC)).ok, false, 'nothing was brought');
    // with the file it is up to date, and its own envelope takes the place of the old one: the first device finds out
    assert.ok((await b.restoreBackup(f.file, code)).ok); assert.equal((await state(b)).votes, votes); { const cb = await join(b); assert.equal(said(await after(() => cb.vote('b'))), 'ok'); } await quiet(p, code); const now = (await writer(p))!; assert.equal(now.left, undefined); const n = sent(io).length; assert.equal(said(await ca.vote('4')), STOP.other); assert.equal(sent(io).length, n); b.stop(); a.stop();
  }
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(30); assert.equal((await a.stopKeepingBackup()).code, 'auto-backup-off'); assert.equal((await writer(p))!.left, true); const b = await p.open(new Device(io)); assert.ok(!(await b.restoreBackup(null, code)).ok); const two = await b.restoreBackup(null, code); assert.ok(two.ok, two.advice.text); assert.equal((await state(b)).votes, 1); b.stop();
  await a.setUpBackup(); a.stop();
});

/** Two devices with one code that each wrote a file window, before the app had a store: A made `na` requests, B `nb`. */
/** What a request leads to names its device: two devices never come to the same value by themselves. */
const by = (who: string): Hooks => ({ nextState: (cur) => ({ ...cur, votes: cur.votes + 1, log: [...(cur.log ?? []), who] }) });
async function windows(na: number, nb: number) {
  const w = world(), B = new Device(w.io), pa = new Paper(), pb = new Paper(), a0 = await w.p.open(w.d, { paper: pa, hooks: by('a') }), code = await w.p.ready(a0), ca = await fresh(a0); for (let i = 0; i < na; i++) assert.equal(said(await ca.vote(`a${i}`)), 'ok');
  const f = await a0.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; await wait(20); a0.stop(); const b0 = await w.p.open(B, { paper: pb, hooks: by('b') }); assert.ok((await b0.restoreBackup(f.file, code)).ok); assert.ok((await b0.setUpBackup({ with: 'window' })).ok); const cb = await join(b0); for (let i = 0; i < nb; i++) assert.equal(said(await after(() => cb.vote(`b${i}`))), 'ok'); await wait(20); b0.stop();
  return { ...w, B, code };
}
for (const [na, nb] of [[1, 6], [6, 1]] as const) test(`3 the numbers of two devices are not compared (${na} and ${nb} requests before): the live envelope of the other device is not written over`, async () => {
  const { io, p, d, B, code } = await windows(na, nb), a = await p.open(d, { hooks: by('a') }); assert.ok((await a.setUpBackup({ with: 'store' })).ok); assert.equal(said(await (await join(a)).vote('a')), 'ok'); await quiet(p, code); await wait(30); const mine = (await writer(p))!, env = p.shelf.text, b = await p.open(B, { hooks: by('b') }), n = sent(io).length;
  const s = await b.setUpBackup({ with: 'store' }); assert.ok(!s.ok, `B is told it is ready, over the envelope of A: ${s.advice.code}`); assert.equal((await writer(p))!.device, mine.device); assert.equal(p.shelf.text, env); assert.match(said(await (await join(b)).vote('b')), /^not-sent/, 'two devices from one state: B is stopped, and told'); assert.equal(sent(io).length, n);
  assert.equal(said(await (await join(a)).vote('a')), 'ok', 'A goes on'); await p.allHeld(); a.stop(); b.stop();
});
test('3 an older envelope of the device it took over from comes back: written over; one that device wrote since: not', async () => {
  const { io, p, a, ca, d, code, b, B } = await two(); const [id] = [...p.shelf.data.keys()], old = p.shelf.puts.filter((x) => x.ok)[0].text; await quiet(p, code);
  p.shelf.data.set(id, { text: old, version: 'old' }); assert.equal(said(await (await join(b)).vote('c')), 'ok', 'the store went back in time'); await p.allHeld(); void a; void ca; a.stop(); b.stop();
  // A takes over again and writes: B sees a later one of A
  const a2 = await p.open(d); assert.ok((await a2.takeOver()).ok); const n = sent(io).length, b2 = await p.open(B); assert.equal(said(await (await join(b2)).vote('d')), STOP.other); assert.equal(sent(io).length, n); a2.stop(); b2.stop();
});
test('3 a copied browser profile has the same name and the same numbers: the copy is another device', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(20);
  const C = await copyOf(p, d); a.stop(); const c = await p.open(C); assert.equal(said(await (await join(c)).vote('c')), 'ok'); await quiet(p, code); await wait(30); const env = p.shelf.text, n = sent(io).length, a2 = await p.open(d);
  assert.equal(said(await (await join(a2)).vote('2')), STOP.other); assert.equal(p.shelf.text, env); assert.equal(sent(io).length, n); a2.stop(); c.stop();
});

test("4 two tabs: the envelope another tab writes between hold() and the hand-over holds this tab's request too", async () => {
  const { p, d } = world(), s1 = await p.open(d), s2 = await p.open(d); await p.ready(s1); const c1 = await fresh(s1), c2 = await fresh(s2, SPEC2); assert.equal(said(await c2.vote('w')), 'ok'); p.went.length = 0;
  const put = d.journal.put.bind(d.journal); let once = false; d.journal.put = async (e) => { if (e.phase === 'submitting' && e.contractAddress === ADDR && !once) { once = true; assert.equal(said(await c2.vote('y')), 'ok'); p.shelf.mode = 'error'; } return put(e); };
  assert.equal(said(await c1.vote('1')), 'ok'); assert.ok(once); assert.equal(await p.allHeld(), 2); s1.stop(); s2.stop();
});
test('4 the envelope with the request is replaced before the hand-over (another page put an earlier one there) and the store is down: it goes, and its result says so', async () => {
  let vault: any; const { p, d } = world(), s = await p.open(d, { more: { store: (v) => vault = v as any, timing: { backupMs: 100, fileMs: 500 } } }), code = await p.ready(s), c = await fresh(s); assert.equal(said(await c.vote('0')), 'ok'); await quiet(p, code); await wait(30);
  const [id] = [...p.shelf.data.keys()], old = p.shelf.data.get(id)!, was = await vault.record('backup'), put = d.journal.put.bind(d.journal); let once = false;
  d.journal.put = async (e) => { if (e.phase === 'submitting' && !once) { once = true; p.shelf.data.set(id, old); await vault.record('backup', (k: any) => ({ ...k, auto: was.auto, holds: was.holds })); p.shelf.mode = 'silent'; } return put(e); };
  assert.equal(said(await c.vote('1')), 'ok behind'); s.stop();
});
test('4 the envelope with a step is replaced before the hand-over (another page put an earlier one there) and the store is down: it goes, and its result says so, also where it has not landed yet', async () => { for (const lands of [true, false]) {
  let vault: any; const { io, p, d } = world(), s = await p.open(d, { more: { store: (v) => vault = v as any, timing: { backupMs: 100, fileMs: 500, ...(lands ? {} : { waitMs: 400 }) } } }), code = await p.ready(s), j: any = await s.joinAsNew(SPEC, { votes: 0, secret: MARK }), c = j.contract.callTx; assert.equal(said(await c.vote('0')), 'ok'); await quiet(p, code); await wait(30);
  const [id] = [...p.shelf.data.keys()], old = p.shelf.data.get(id)!, was = await vault.record('backup'), put = d.journal.put.bind(d.journal); let once = false;
  d.journal.put = async (e) => { if (e.phase === 'submitting' && !once) { once = true; p.shelf.data.set(id, old); await vault.record('backup', (k: any) => ({ ...k, auto: was.auto, holds: was.holds })); p.shelf.mode = 'silent'; } return put(e); };
  edit(io, (w) => { w.landOnSubmit = lands; }); const r: any = await j.contract.steps('one', { vote: (y: any) => y.callTx.vote('1') } as any); assert.equal(told(r), lands ? 'ok' : '1: waiting checking'); assert.equal(r.backup, 'behind', 'I187'); s.stop();
} });

test('a state with bigints and bytes in it, as contracts have them: every request goes, with its envelope, and comes back as it was', async () => {
  const { io, p, d } = world(), a = await p.open(d, { hooks: { nextState: (cur) => ({ ...cur, votes: cur.votes + 1 }) } }), code = await p.ready(a), own = { votes: 0, secret: MARK, big: 5n, raw: new Uint8Array([1, 2, 255]), deep: { list: [7n, { b: new Uint8Array(3) }] } };
  const j = await a.joinAsNew(SPEC, own); assert.ok(j.ok); const c = await join(a); for (const v of ['1', '2']) assert.equal(said(await c.vote(v)), 'ok'); await p.allHeld(); await quiet(p, code); a.stop();
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.deepEqual(await state(b), { ...own, votes: 2 }); b.stop();
});
test('5 no timer at 0 ms: a store that says nothing useful after a request is asked a few times a second at most', async () => {
  const { p, d } = world(), a = await p.open(d, { more: { timing: { retryMs: 1_000, tidyMs: 60 } } }); await p.ready(a); const c = await fresh(a); assert.equal(said(await c.vote('1')), 'ok'); p.shelf.mode = 'error'; await wait(300); const n = p.shelf.asked; await wait(1_000); assert.ok(p.shelf.asked - n <= 4, `asked ${p.shelf.asked - n} times in a second`);
  a.stop();
});

test("6 forgetBackup() on the device that was taken over from: the other device's envelope stays, and it is told whose it is", async () => {
  const { p, d, a, ca, b } = await two(), env = p.shelf.text; const f = await a.forgetBackup(); assert.equal(f.code, 'changed-elsewhere'); assert.match(plain(f.text), /was not deleted/); assert.equal(p.shelf.text, env); assert.equal(said(await ca.vote('2')), STOP.other); a.stop(); const a2 = await p.open(d); assert.equal((await a2.forgetBackup()).code, 'changed-elsewhere'); assert.equal(p.shelf.data.size, 1); a2.stop();
  await wait(20); assert.equal((await b.forgetBackup()).code, 'backup-forgotten'); assert.equal(p.shelf.data.size, 0); b.stop();
});
test('6 one tab deletes the backup while the other tab asks the store: its own press, so nobody is told that a backup was lost', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(30); const a2 = await p.open(d), c2 = await join(a2), n = sent(io).length;
  let vote: Promise<any> | undefined; p.shelf.deleted = async () => { p.shelf.deleted = undefined; vote = c2.vote('2'); await wait(40); };
  assert.equal((await a.forgetBackup()).code, 'backup-forgotten'); const r = await vote; assert.equal(said(r), STOP.gone); assert.doesNotMatch(plain(r.advice.text), /no backup of this device/); assert.equal(sent(io).length, n); await until('told', () => a2.notices.at(-1) === 'backup-missing'); assert.doesNotMatch(a2.texts.at(-1) ?? '', /no backup of this device/); a.stop(); a2.stop();
});
test('forgetBackup(): the notice says that there is no backup any more, but for what a saved file holds', async () => {
  const { p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(30); assert.equal((await a.forgetBackup()).code, 'backup-forgotten'); await until('told', () => a.notices.at(-1) === 'backup-missing'); plain(a.texts.at(-1)!);
  assert.ok((await a.setUpBackup()).ok); assert.ok((await a.makeBackup()).ok); await wait(50); assert.equal((await a.forgetBackup()).code, 'backup-forgotten'); await wait(100); assert.equal(a.notices.at(-1), null, 'the file has it'); a.stop();
});
test('6 the other device writes between the look and the delete: a store with versions deletes nothing', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(30);
  const b = await p.open(new Device(io)); p.shelf.deleting = async () => { p.shelf.deleting = undefined; assert.ok((await b.restoreBackup(null, code)).ok); }; const f = await a.forgetBackup(); assert.equal(f.code, 'changed-elsewhere'); assert.equal(p.shelf.data.size, 1); assert.equal(said(await (await join(b)).vote('b')), 'ok'); await p.allHeld(); a.stop(); b.stop();
});

const pays = (id: string) => ({ paymentId: id, outputs: [{ kind: 'unshielded' as const, type: NIGHT, value: 5n, recipient: 'mn_addr_undeployed1bobbobbob' }] });
async function payer(o: { land?: boolean } = {}) {
  const io = memoryWorld(), p = new Person(io), d = new PayDevice(new Bank(io)); if (!o.land) edit(io, (w) => { w.landOnSubmit = false; }); let key: any = null;
  const s = await d.pay({}, { keys: { get: async () => key, set: async (k: any) => { key = k; } }, timing: { fileMs: 500, laterMs: 60, retryMs: 40, tidyMs: 10 }, opts: { backup: 'first', onBackupNeeded: () => {}, backupStore: p.shelf.for(d.life) } as any });
  await p.ready(s as Page); return { io, p, d, s };
}
test('7 a payment whose record is in the envelope is sent on while the store is down', async () => {
  const { p, d, s } = await payer(); assert.match(said(await s.transfer(pays('1'))), /^waiting/); assert.equal(d.handed.length, 1); p.shelf.mode = 'error'; assert.match(said(await s.transfer(pays('1'))), /^waiting/); await until('sent on', () => d.handed.length === 2); assert.equal(d.asked, 1); assert.equal(new Set(d.handed).size, 1, 'the same transaction'); s.stop();
});
test('8 what is stopped for certain is stopped before the wallet: a new payment, with the store down and after another device took over', async () => {
  const { io, p, d, s } = await payer({ land: true }); assert.equal(said(await s.transfer(pays('1'))), 'ok'); assert.equal(d.asked, 1);
  for (const mode of ['error', 'silent'] as const) { p.shelf.mode = mode; assert.equal(said(await s.transfer(pays('2'))), STOP.gone); assert.equal(d.asked, 1, `the wallet's window did not open (${mode})`); } p.shelf.mode = 'up'; assert.equal(said(await s.transfer(pays('2'))), 'ok'); assert.equal(d.asked, 2);
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, [...p.codes][0])).ok); assert.equal(said(await s.transfer(pays('3'))), STOP.other); assert.equal(d.asked, 2); s.stop(); b.stop();
});
test('8 a first request, a deployment and a new signing key: with the store down nobody proves and no window opens', async () => {
  const { io, p, d } = world(); let asked = 0; const hooks: Hooks = { asked: () => { asked++; } }, chain = new Contracts(io), tools = chain.tools(); let replaced = 0, during: (() => void) | undefined; const s = await p.open(d, { hooks, more: { ...QUICK, authority: { ...tools, replace: async (...a) => { replaced++; during?.(); return tools.replace(...a); } } } }); await p.ready(s);
  p.shelf.mode = 'error'; const c = await fresh(s), made = d.made.length; assert.equal(said(await c.vote('1')), STOP.gone); assert.equal(asked, 0); assert.equal(said(await s.deploy(DEPLOY)), STOP.gone); assert.equal(asked, 0); assert.equal(d.made.length, made, 'no deployment was even made'); p.shelf.mode = 'up';
  assert.equal(said(await c.vote('1')), 'ok'); const x = await s.deploy(DEPLOY); assert.ok(x.ok); if (!x.ok) throw 0; await wait(30); const key = await s.vault.getSigningKey(x.contractAddress as any); chain.at.set(x.contractAddress, { key: nameOf(key as any), counter: 0n }); const press = () => s.replaceAuthority({ contractAddress: x.contractAddress, compiledContract: DEPLOY.compiledContract });
  p.shelf.mode = 'silent'; assert.equal(said(await press()), STOP.gone); assert.equal(replaced, 0); p.shelf.mode = 'up';
  // it goes down while the window is open: the new key is in no backup, so it is not handed over
  const at = chain.at.get(x.contractAddress)!.key; during = () => { p.shelf.mode = 'error'; }; assert.equal(said(await press()), STOP.gone); assert.equal(chain.at.get(x.contractAddress)!.key, at); during = undefined; p.shelf.mode = 'up';
  assert.equal(said(await press()), 'ok'); assert.equal(replaced, 2); s.stop();
});
test('8 taken over from, and this page has not heard: the first request already is stopped before the proof', async () => {
  const { a, ca, b, d } = await two(); let asked = 0; void asked; const n = d.life.steps.filter((x) => x.startsWith('calls put')).length; assert.equal(said(await ca.vote('2')), STOP.other); assert.equal(d.life.steps.filter((x) => x.startsWith('calls put')).length, n, 'nothing was built'); a.stop(); b.stop();
});
test('8 a store that takes no writes although it can be read: known from the last write, before the wallet', async () => {
  const { p, d } = world(); let asked = 0; const s = await p.open(d, { hooks: { asked: () => { asked++; } }, opts: { strict: true }, more: QUICK }); await p.ready(s); const c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await wait(30); p.shelf.during = () => { throw new Error('507'); };
  assert.equal(said(await c.vote('2')), STOP.gone); const n = asked; assert.equal(said(await c.vote('2')), STOP.gone); assert.equal(asked, n, 'not asked again for the same end'); p.shelf.during = undefined; assert.equal(said(await c.vote('2')), 'ok'); s.stop();
});
test('8 a signing key that came while the window of the wallet was open, and the store went down: it is in no backup, so the request does not go', async () => {
  const { io, p, d } = world(), hooks: Hooks = {}, a = await p.open(d, { hooks }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(30); const n = sent(io).length;
  let go = () => {}; hooks.balance = new Promise<void>((r) => { go = r; }); hooks.asked = () => { hooks.asked = undefined; void a.vault.getSigningKey(ADDR as any).then(() => a.vault.setSigningKey(ADDR as any, '7'.repeat(64) as any)).then(() => { p.shelf.mode = 'error'; go(); }); };
  const r = await ca.vote('2'); assert.match(said(r), /^not-sent backup-first/); assert.equal(sent(io).length, n); p.shelf.mode = 'up'; hooks.balance = undefined; assert.equal(said(await ca.vote('2')), 'ok'); a.stop();
});
test('8 a step on a contract without private data whose earlier call was refused, pressed with another value, is a new transaction: with the store down the wallet is not asked for it', async () => {
  let asked = 0; const w = new Together(), hooks: Hooks = { asked: () => { asked++; } }; w.more = { timing: { ...QUICK.timing, refusedSettleMs: 5 } }; const s = await w.open(undefined, { hooks }); await w.p.ready(s); const c = await room(s, { plain: true });
  hooks.refuse = 'before'; assert.equal(told(await c.steps(NAME, THREE)), '1: refused wallet-refused again'); await wait(20); hooks.refuse = undefined; const n = asked, other = Object.assign(Array.isArray(THREE) ? [...THREE] : { ...THREE }, { [Object.keys(THREE)[0]]: (x: any) => x.callTx.reveal(8n) }) as typeof THREE; assert.ok(n > 0);
  w.p.shelf.mode = 'error'; assert.equal(told(await c.steps(NAME, other)), '1: not-sent backup-first again'); assert.equal(asked, n, 'the wallet'); assert.deepEqual(w.a.times(), [0, 0, 0]);
  w.p.shelf.mode = 'up'; assert.equal(told(await c.steps(NAME, other)), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); s.stop();
});
test('4 steps on a contract without private data are all that knows what is done: none goes before its envelope, also when the store goes down while the window is open', async () => { for (const opts of [{}, { strict: false }]) {
  const w = new Together(), hooks: Hooks = {}; w.opts = opts; w.more = QUICK; const s = await w.open(undefined, { hooks }); await w.p.ready(s); const c = await room(s, { plain: true }); let n = 0; hooks.asked = () => { if (++n === 2) w.p.shelf.mode = 'error'; };
  const r = await c.steps(NAME, THREE); assert.equal(told(r), '2: not-sent backup-first again'); assert.deepEqual([n, ...w.a.times()], [2, 1, 0, 0]); w.p.shelf.mode = 'up'; assert.equal(told(await c.steps(NAME, THREE)), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); s.stop();
} });
test('4 steps on a contract with private data, the store down: none goes, whatever strict says (I600)', async () => { for (const opts of [{}, { strict: false }]) {
  const v = new Together(); v.opts = opts; v.more = QUICK; const y = await v.open(); await v.p.ready(y); const cy = await room(y, { fresh: true }); assert.equal(said(await cy.callTx.reveal(0n)), 'ok'); await wait(60); v.p.shelf.mode = 'error'; assert.equal(told(await cy.steps(NAME, THREE)), '1: not-sent backup-first again'); assert.deepEqual(v.a.times(), [1, 0, 0]);
  v.p.shelf.mode = 'up'; assert.equal(told(await cy.steps(NAME, THREE)), 'ok'); assert.deepEqual(v.a.times(), [2, 1, 1]); y.stop();
} });
test('8 replaceAuthority() while a deployment is open: that one does not open the gate', async () => {
  const { io, p, d } = world(), chain = new Contracts(io), tools = chain.tools(); let replaced = 0; const s = await p.open(d, { more: { ...QUICK, authority: { ...tools, now: async (a) => { replaced++; return tools.now(a); } } } }); await p.ready(s); const x = await s.deploy(DEPLOY); assert.ok(x.ok); if (!x.ok) throw 0; chain.at.set(x.contractAddress, { key: nameOf(await s.vault.getSigningKey(x.contractAddress as any) as any), counter: 0n });
  edit(io, (w) => { w.landOnSubmit = false; }); await s.deploy({ ...DEPLOY, privateStateId: 'second' }); await wait(30); assert.equal((await s.forgetBackup()).code, 'backup-forgotten'); replaced = 0; assert.equal(said(await s.replaceAuthority({ contractAddress: x.contractAddress, compiledContract: {} })), STOP.gone); assert.equal(replaced, 0, 'stopped before anything was read or drawn'); s.stop();
});

test('9 a look that starts while a request asks what is in no backup does not empty its answer: the first request of a contract does not go without its envelope', async () => {
  const { p, d } = world(), heard: (() => void)[] = [], g = globalThis as any, had = g.addEventListener; g.addEventListener = (n: string, f: () => void) => { if (n === 'online') heard.push(f); };
  try {
    let hook: (() => void) | undefined; const hooks: Hooks = {}, s = await p.open(d, { hooks, more: { timing: { fileMs: 300, laterMs: 60, retryMs: 60_000 }, store: (v) => new Proxy(v as any, { get: (t, k) => (k === 'signingKeyMeta' ? async (a: any) => { const r = await t.signingKeyMeta(a); hook?.(); return r; } : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }) } });
    assert.ok(heard.length); const code = await p.ready(s); p.shelf.during = () => { throw new Error('507'); }; const c = await fresh(s); await s.vault.getSigningKey(ADDR as any); await s.vault.removeSigningKey(ADDR as any); await wait(60);
    // the store takes no writes; right after what is stored was read for the envelope, another reading of it begins (the network came back)
    hooks.asked = () => { hook = () => { hook = undefined; for (const f of heard) f(); }; };
    const it = await c.vote('1'), inside = p.shelf.text && (await openBox(p.shelf.text, code)).payload.contracts.some((x: any) => JSON.stringify(x).toLowerCase().includes(ADDR.toLowerCase())); assert.ok(inside || said(it) === STOP.gone, `in no envelope yet, and the store is down: ${said(it)}`); s.stop();
  } finally { g.addEventListener = had; }
});

test('10 a write that was given up lands after forgetBackup(): taken away again', async () => {
  const { p, d } = world(); const a = await p.open(d, { more: { timing: { fileMs: 120, laterMs: 2_000, retryMs: 5_000 } } }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(20);
  let go = () => {}; p.shelf.hold = new Promise<void>((r) => { go = r; }); void ca.vote('4').catch(() => {}); await wait(250); p.shelf.hold = undefined; assert.equal((await a.forgetBackup()).code, 'backup-forgotten'); assert.equal(p.shelf.data.size, 0); go(); await wait(100); assert.equal(p.shelf.data.size, 0, 'it is not there again'); a.stop();
  // the very first one: nothing was there when it was sent, and nothing is there when it lands
  const w = world(), b = await w.p.open(w.d, { more: { timing: { fileMs: 120, laterMs: 2_000, retryMs: 5_000 } } }); await w.p.ready(b); w.p.shelf.hold = new Promise<void>((r) => { go = r; }); const cb = await fresh(b); void cb.vote('1').catch(() => {}); await wait(250); w.p.shelf.hold = undefined; await b.forgetBackup(); assert.equal(w.p.shelf.data.size, 0);
  go(); await until('it landed', () => w.p.shelf.puts.some((x) => x.ok)); await until('taken away again', () => w.p.shelf.data.size === 0, 2_000); b.stop();
});

test('I209 a store that cannot keep two devices apart is refused before a request of its own goes: no version, or one that put() does not heed', async () => {
  for (const [set, why, first] of [[(s: any) => { s.versions = false; }, /without its version/, true], [(s: any) => { s.deaf = 'null'; }, /ifVersion was null/, true], [(s: any) => { s.deaf = 'old'; }, /an older one/, true], [(s: any) => { s.deaf = 'old'; }, /an older one/, false]] as const) {
    const { io, p, d } = world(); set(p.shelf); const a = await p.open(d, first ? {} : { opts: { strict: false } });
    if (!/older/.test(why.source)) { // I256: found at the button already
      const s = await a.setUpBackup() as any; assert.deepEqual([s.ok, s.advice.code], [false, 'app-config']); assert.match(String(s.error), why); assert.equal(said(await (await fresh(a)).vote('1')), 'not-sent backup-first again'); assert.equal(sent(io).length, 0, 'nothing went'); a.stop(); continue;
    }
    await p.ready(a); const ca = await fresh(a), r = await ca.vote('1');
    // (the last one, strict: false: it shows only once something newer is there)
    if (first) { assert.equal(said(r), 'not-sent app-config'); assert.match(String(r.error), why); assert.equal(sent(io).length, 0, 'nothing went'); }
    else { await until('found out', () => a.notices.at(-1) === 'app-config', 4_000); }
    const n = sent(io).length, again = await ca.vote('2'); if (first) assert.equal(sent(io).length, n); else assert.ok(['ok behind', 'not-sent app-config'].includes(said(again)), said(again));
    await until('said on the page too', () => a.notices.at(-1) === 'app-config', 4_000); const s = await a.setUpBackup({ with: 'store' }) as any; assert.deepEqual([s.ok, s.advice.code], [false, 'app-config']); assert.match(String(s.error), why); a.stop();
  }
  // it gave versions, and does not any more (another server, a header that is gone): the page that is opened then writes nothing over what is there, as it could be another device's by now
  { const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a); assert.equal(said(await (await fresh(a)).vote('1')), 'ok'); await quiet(p, code); a.stop(); p.shelf.versions = false; const { text } = p.shelf, n = sent(io).length, b = await p.open(d), cb = await join(b);
    const r = await cb.vote('2'); assert.match(said(r), /^not-sent/); assert.equal(sent(io).length, n); assert.equal(p.shelf.text, text, 'written over, whoever wrote it'); const s = await b.setUpBackup() as any; assert.deepEqual([s.ok, s.advice.code], [false, 'app-config']); assert.match(String(s.error), /without its version/); b.stop(); }
  // what is in such a store still comes back: a person who lost a device is not stopped by it
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); a.stop(); p.shelf.versions = false;
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal((await state(b)).votes, 1); b.stop();
  // a put() that says no version, and a get() that does: that is enough
  const w = world(), shelf = w.p.shelf, make = shelf.for.bind(shelf); (shelf as any).for = (l: any) => { const s = make(l); return { ...s, put: async (...x: Parameters<typeof s.put>) => { const r = await s.put(...x); return r.ok ? { ok: true as const } : r; } }; };
  const c = await w.p.open(w.d); await w.p.ready(c); const cc = await fresh(c); assert.equal(said(await cc.vote('1')), 'ok'); assert.equal(said(await cc.vote('2')), 'ok'); c.stop();
  const h = world(); h.p.shelf.byText = (t) => `${t.length}-${t.slice(-40)}`; const e = await h.p.open(h.d); await h.p.ready(e); const ce = await fresh(e); for (const x of ['1', '2', '3']) assert.equal(said(await ce.vote(x)), 'ok', 'a version made from the text'); e.stop();
});

test('the folder window: a first request with the permission refused is told what to do, and before the wallet', async () => {
  const { p, d } = world(), paper = new Paper(); let asked = 0; const s = await p.open(d, { paper, hooks: { asked: () => { asked++; } } }); await p.ready(s); const c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await wait(30); const n = asked;
  paper.permission = 'prompt'; paper.onAsk = 'denied'; const c2 = await fresh(s, SPEC2), r = await c2.vote('1'); assert.equal(said(r), STOP.gone); assert.match(plain(r.advice.text), /does not allow writing/); assert.ok(r.setUp, 'the button is where it is allowed'); assert.equal(asked, n); s.stop();
});
test('the browser is not asked for a folder\'s permission by a press that is stopped anyway', async () => {
  const { p, d } = world(), paper = new Paper(), s = await p.open(d, { paper }), b = await s.setUpBackup(); assert.ok(b.ok); const c = await fresh(s); paper.permission = 'prompt'; const r = await c.vote('1'); assert.equal(said(r), STOP.gone); assert.match(r.advice.text, /wrote the recovery code down/); assert.equal(paper.asked, 0); s.stop();
});
test('the refused write says whose envelope is there: heard although the store does not answer the next question', async () => {
  const { io, p, a, ca, b, d } = await two({ b: false }); const n = sent(io).length; let gets = 0; p.shelf.getting = () => { if (++gets > 1) throw new Error('503'); };
  const r = await ca.vote('2'); assert.equal(said(r), STOP.other); assert.equal(sent(io).length, n); a.stop(); const a2 = await p.open(d); assert.equal(said(await (await join(a2)).vote('2')), STOP.other, 'and it is kept'); a2.stop(); b.stop();
});
test("the other device takes over while this one's window of the wallet is open: the refused write says so, although the store answers no further question", async () => {
  const { io, p, d } = world(), hooks: Hooks = {}, a = await p.open(d, { hooks }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await quiet(p, code); await wait(30); const b = await p.open(new Device(io)), n = sent(io).length;
  let go = () => {}; hooks.balance = new Promise<void>((r) => { go = r; }); let gets = 0; hooks.asked = () => { hooks.asked = undefined; void b.restoreBackup(null, code).then(() => { p.shelf.getting = () => { if (++gets > 1) throw new Error('503'); }; go(); }); };
  assert.equal(said(await ca.vote('2')), STOP.other); assert.equal(sent(io).length, n); a.stop(); b.stop();
});
test('I270: the store is silent, and the backups of this device go into a file: every request goes, with one question of the wallet each', async () => {
  const { io, p, d } = world(), paper = new Paper(), hooks: Hooks = {}; let asked = 0; hooks.asked = () => { asked++; };
  const a = await p.open(d, { hooks, more: { timing: { waitMs: 400, fileMs: 120, laterMs: 40, retryMs: 25, tidyMs: 5 }, autoFile: paper.file(d.life) } }); await p.ready(a); const c = await fresh(a); assert.equal(said(await c.vote('0')), 'ok');
  p.shelf.mode = 'lost answers'; assert.ok((await a.setUpBackup({ with: 'window' })).ok); p.shelf.mode = 'silent'; assert.equal((await a.setUpBackup({ with: 'store' })).advice.code, 'backup-store-unreachable'); await wait(300);
  asked = 0; const n = sent(io).length; for (let i = 1; i <= 4; i++) { assert.equal(said(await c.vote(`v${i}`)), 'ok', `press ${i}: the file takes everything`); assert.deepEqual([asked, sent(io).length - n], [i, i]); assert.ok(await p.holds(paper.text, sent(io).at(-1)!) , 'and it is in the file'); await wait(30); }
  a.stop();
});

const only = process.argv[2]; let bad = 0;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; const t = performance.now(); try { await fn(); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.message ?? e).split('\n').filter(Boolean).slice(0, 6).join(' | ').slice(0, 400)}\n    ${String((e as Error)?.stack).split('\n').find((l) => l.includes('backup-two')) ?? ''}`); } }
if (bad) { console.log(`${bad} of ${tests.length} red`); process.exit(1); }
process.exit(0);
