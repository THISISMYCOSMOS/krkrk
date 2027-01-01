// I273: a device that goes on from a backup which need not hold everything its device did (a file saved by hand; an envelope its device has left): the restore says when it was
// made, and the first new request after it is held once, before the wallet: the same one may be on chain already, and nobody here knows. node test/gap.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { NOTE, textOf } from '../start/advice.ts';
import { memoryWorld, type Hooks } from './start.fixture.ts';
import { Together, NAME, THREE, pay, room, said as told } from './together.fixture.ts';
import { Device, Paper, Person, SPEC2, edit, fresh, join, plain, said, state, until, wait, type Page } from './backup-first.fixture.ts';
import { sent } from './deploy.fixture.ts';
import { forge, openPayload } from './portable.fixture.ts';

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const T = { waitMs: 300, fileMs: 300, laterMs: 60, retryMs: 25, tidyMs: 5, backupMs: 80 }, hand = { store: false as const, more: { timing: T } };
const HELD = 'not-sent backup-gap', DATE = /[A-Z][a-z]{2} \d{1,2}(?: \d{4})?, \d\d:\d\d/;
/** A person whose browser has no file window and whose app has no store: one file saved, and `more` requests after it. Then the device is lost. */
async function lost(more = 3, o: any = hand) {
  const io = memoryWorld(), p = new Person(io), d = new Device(io), s = await p.open(d, o), c = await fresh(s), code = await p.ready(s, { saveFile: async (f: File) => { p.files.push(await f.text()); } });
  for (let i = 1; i <= more; i++) assert.equal(said(await c.vote(`v${i}`)), 'ok'); s.stop(); return { io, p, code, file: p.files.at(-1)! };
}
const newer = async (w: { p: Person; io: any }, o: any = hand) => { let asked = 0; const hooks: Hooks = { asked: () => { asked++; } }, s = await w.p.open(new Device(w.io), { ...o, hooks }); return { s, asked: () => asked }; };

test('a file by hand: the restore says when it was made; the first press is held before the wallet, and is no "send again" for the app; the next press is the answer, and only once', async () => {
  const w = await lost(), { s, asked } = await newer(w), r = await s.restoreBackup(w.file, w.code); assert.ok(r.ok); assert.equal(r.advice.code, 'restored'); assert.match(plain(r.advice.text), DATE); assert.match(r.advice.text, /requests made after that may be missing from it/);
  const c = await join(s), n = sent(w.io).length, one = await c.vote('v2'); assert.equal(said(one), HELD); assert.equal(one.sendAgain, false); assert.equal(one.setUp, undefined, 'no backup screen: nothing is wrong with the backup'); assert.match(plain(one.advice.text), DATE); assert.match(one.advice.text, /go in twice.*press again/); assert.deepEqual([asked(), sent(w.io).length], [0, n]);
  assert.equal(said(await c.vote('v2')), 'ok'); assert.equal(said(await c.vote('v3')), 'ok', 'asked once'); assert.equal(sent(w.io).length, n + 2); s.stop();
});
test('how often it changed since the file is told only where it is known: a restored file does not say at which change it was made', async () => {
  const w = await lost(4), s = await w.p.open(new Device(w.io), hand);
  assert.ok((await s.restoreBackup(w.file, w.code)).ok); const c = await join(s); assert.equal(said(await c.vote('n')), HELD); assert.equal(said(await c.vote('n')), 'ok');
  await until('stale', () => s.notices.at(-1) === 'backup-stale'); assert.doesNotMatch(s.texts.at(-1)!, /Changes since that file/, 'one change, and it said two'); s.stop();
});
test('the time that is said is the one of the chain, whatever the clock of the other device says', async () => {
  const w = await lost(2), at = await openPayload(w.file, w.code), far = new Date(Date.parse(at.createdAt) + 400 * 86_400_000).toISOString(); assert.ok(at.anchor.chainTime);
  const wrong = await forge(w.file, (p) => { p.createdAt = far; }, w.code), s = await w.p.open(new Device(w.io), hand), r = await s.restoreBackup(wrong, w.code); assert.ok(r.ok, r.advice.text);
  const no = await (await join(s)).vote('x'); assert.equal(said(no), HELD); const day = (iso: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(iso)); assert.notEqual(day(far), day(at.anchor.chainTime)); assert.ok(no.advice.text.includes(day(at.anchor.chainTime)), no.advice.text); s.stop();
});
test('a page that is loaded again before the answer asks again; another contract is no other question', async () => {
  const w = await lost(1), d = new Device(w.io), s = await w.p.open(d, hand); assert.ok((await s.restoreBackup(w.file, w.code)).ok); assert.equal(said(await (await join(s)).vote('x')), HELD); s.stop();
  const t = await w.p.open(d, hand), c = await join(t); assert.equal(said(await c.vote('x')), HELD); const other = await fresh(t, SPEC2); const r = await other.vote('1'); assert.notEqual(said(r), HELD); assert.equal(said(await c.vote('x')), 'ok'); t.stop();
});
test('a request that is under way in the file is not held: a press on it only asks the chain. What comes after it is', async () => {
  const io = memoryWorld(), p = new Person(io), s = await p.open(new Device(io), hand), c = await fresh(s), code = await p.ready(s); await s.makeBackup(); await wait(20); edit(io, (x) => { x.landOnSubmit = false; }); void c.vote('1'); await until('on its way', () => Object.keys(io.read().mempool).length === 1); const f = await s.makeBackup(); assert.ok(f.ok); s.stop();
  const { s: b, asked } = await newer({ p, io }); assert.ok((await b.restoreBackup(f.file, code)).ok); const cb = await join(b), r = await cb.vote('1'); assert.equal(r.advice.code, 'checking', 'its own sentence, not the question'); assert.equal(asked(), 0);
  edit(io, (x) => { for (const id of Object.keys(x.mempool)) x.landed[id] = 9; x.mempool = {}; x.landOnSubmit = true; }); await b.recover(); assert.equal((await state(b)).votes, 1); let q = await cb.vote('2'); if (q.status === 'already-done') q = await cb.vote('2'); assert.equal(said(q), HELD); assert.equal(said(await cb.vote('2')), 'ok'); b.stop();
});
test('the newest envelope of the store holds everything: nothing is asked. One its device has left does not: it is', async () => {
  const io = memoryWorld(), p = new Person(io), paper = new Paper(), d = new Device(io), s = await p.open(d, { more: { timing: T, autoFile: paper.file(d.life) } }), c = await fresh(s), code = await p.ready(s); assert.equal(said(await c.vote('1')), 'ok'); await wait(40);
  const b = await p.open(new Device(io), { more: { timing: T } }), r = await b.restoreBackup(null, code); assert.ok(r.ok); assert.ok(!DATE.test(r.advice.text), r.advice.text); assert.equal(said(await (await join(b)).vote('2')), 'ok'); await wait(40); b.stop();
  assert.ok((await s.takeOver()).ok); assert.ok((await s.setUpBackup({ with: 'window' })).ok); assert.equal(said(await c.vote('3')), 'ok'); s.stop();
  const e = await p.open(new Device(io), { more: { timing: T } }); assert.equal((await e.restoreBackup(null, code)).advice.code, 'backup-older'); const old = await e.restoreBackup(null, code); assert.ok(old.ok); assert.match(old.advice.text, DATE); const ce = await join(e); assert.equal(said(await ce.vote('3')), HELD); assert.equal(said(await ce.vote('4')), 'ok');
  // the chosen file is written before every request: whoever has it has everything
  const f = await p.open(new Device(io), hand), whole = await f.restoreBackup(paper.text, code); assert.ok(whole.ok); assert.ok(!DATE.test(whole.advice.text), whole.advice.text); await f.makeBackup(); await wait(20); assert.equal(said(await (await join(f)).vote('5')), 'ok'); e.stop(); f.stop();
});
test('strict: false lets requests go ahead of the chosen file, so a device that comes from it is asked', async () => {
  const io = memoryWorld(), p = new Person(io), paper = new Paper(), s = await p.open(new Device(io), { paper, opts: { strict: false }, more: { timing: T } }), b0 = await s.setUpBackup(); assert.ok(b0.ok); await s.confirmCode(b0.code); p.codes.add(b0.code); const c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await wait(40); const text = paper.text; s.stop();
  const { s: b } = await newer({ p, io }), r = await b.restoreBackup(text, b0.code); assert.ok(r.ok); assert.match(r.advice.text, DATE); assert.equal(said(await (await join(b)).vote('2')), HELD); b.stop();
});
test('a newer backup brought in after the question ends it when it holds everything, and asks with its own time when it does not', async () => {
  const io = memoryWorld(), p = new Person(io), s = await p.open(new Device(io), hand), c = await fresh(s), code = await p.ready(s), one = await s.makeBackup(); await wait(20); assert.equal(said(await c.vote('1')), 'ok'); const two = await s.makeBackup(); assert.ok(one.ok && two.ok); if (!one.ok || !two.ok) return; s.stop();
  const { s: b } = await newer({ p, io }); assert.ok((await b.restoreBackup(one.file, code)).ok); const cb = await join(b); assert.equal(said(await cb.vote('1')), HELD); const r = await b.restoreBackup(two.file, code); assert.equal(r.advice.code, 'restored'); assert.match(r.advice.text, DATE); assert.equal(said(await cb.vote('2')), HELD, 'another file, another time'); assert.equal(said(await cb.vote('2')), 'ok');
  assert.ok((await b.restoreBackup(two.file, code)).ok); assert.equal(said(await cb.vote('3')), 'ok', 'nothing came in: nothing to ask'); b.stop();
});
test('the question goes on with the data until somebody answers it: the envelope and the file of a device that has not answered ask the next device with the first time; those of one that has do not', async () => {
  const stored = { more: { timing: T } }; for (const by of ['store', 'file'] as const) {
    const w = await lost(2), b = await w.p.open(new Device(w.io), by === 'store' ? stored : hand); assert.ok((await b.restoreBackup(w.file, w.code)).ok); assert.equal(said(await (await join(b)).vote('v1')), HELD); const when = (t: string) => DATE.exec(t)![0];
    if (by === 'store') { const u = await b.setUpBackup({ with: 'store' }); assert.ok(u.ok, u.advice.text); await wait(40); } const f = by === 'file' ? await b.makeBackup() : null; b.stop();
    const { s: c, asked } = await newer(w, by === 'store' ? stored : hand), r = await c.restoreBackup(f?.ok ? f.file : null, w.code); assert.ok(r.ok, r.advice.text); assert.match(r.advice.text, DATE); const cc = await join(c), q = await cc.vote('v1'); assert.equal(said(q), HELD, by); assert.equal(when(q.advice.text), when(r.advice.text)); assert.equal(asked(), 0);
    assert.equal(said(await cc.vote('v1')), 'ok'); await wait(40); c.stop(); if (by === 'file') continue;
    const e = await w.p.open(new Device(w.io), stored), z = await e.restoreBackup(null, w.code); assert.ok(z.ok); assert.ok(!DATE.test(z.advice.text), z.advice.text); assert.equal(said(await (await join(e)).vote('v9')), 'ok'); e.stop();
  }
});
test('what is in the store says that this device has it all: the question of the file before it is over, though nothing came in', async () => {
  const io = memoryWorld(), p = new Person(io), paper = new Paper(), d = new Device(io), a = await p.open(d, { more: { timing: T, autoFile: paper.file(d.life) } }), c = await fresh(a), code = await p.ready(a); assert.equal(said(await c.vote('1')), 'ok'); assert.ok((await a.setUpBackup({ with: 'window' })).ok);
  const b = await p.open(new Device(io), { more: { timing: T } }); await b.restoreBackup(null, code); assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b); assert.equal(said(await cb.vote('2')), HELD); assert.equal(said(await cb.vote('2')), 'ok'); await wait(40);
  const f = await b.makeBackup(); assert.ok(f.ok); if (!f.ok) return; const r = await a.restoreBackup(f.file, code); assert.ok(r.ok); assert.match(r.advice.text, DATE); const t = await a.takeOver(); assert.equal(t.advice.code, 'backup-same', t.advice.text); assert.equal(said(await c.vote('3')), 'ok'); a.stop(); b.stop();
});
test('two presses at once: the second one is no answer to a question it did not hear', async () => {
  const w = await lost(1), { s, asked } = await newer(w); assert.ok((await s.restoreBackup(w.file, w.code)).ok); const c = await join(s), d = await fresh(s, SPEC2).catch(() => null); assert.ok(d); await s.makeBackup(); await wait(20); const [x, y] = await Promise.all([c.vote('1'), d.vote('1')]); assert.deepEqual([said(x), said(y)], [HELD, HELD]); assert.equal(asked(), 0); assert.equal(said(await c.vote('1')), 'ok'); assert.equal(said(await d.vote('1')), 'ok'); s.stop();
});
test("backup: 'remind' holds nothing back, and says it all the same", async () => {
  const o = { ...hand, opts: { backup: 'remind' as const } }, io = memoryWorld(), p = new Person(io), s = await p.open(new Device(io), o), c = await fresh(s), f = await s.makeBackup(); assert.ok(f.ok); assert.equal(said(await c.vote('1')), 'ok'); s.stop(); const { s: b } = await newer({ p, io }, o), r = await b.restoreBackup(f.file, f.code); assert.ok(r.ok); assert.match(r.advice.text, DATE); assert.equal(said(await (await join(b)).vote('1')), 'ok'); b.stop();
});

test('a payment and steps that the file does not hold are held as well: nothing is paid twice by one press', async () => {
  const v = new Together(), s = await v.open(undefined, { store: false }), code = await v.p.ready(s); let f = await s.makeBackup(); await room(s, { fresh: true }); f = await s.makeBackup(); assert.ok(f.ok); if (!f.ok) return; await wait(20); assert.equal(told(await pay(s)), 'ok'); assert.equal(v.bob(), 5n); s.stop();
  const o = await v.other(code, { store: false, text: await f.file.text() }); assert.ok(o.r.ok); assert.match(o.r.advice.text, DATE); assert.equal(told(await pay(o.s)), HELD); assert.equal(told(await pay(o.s)), 'ok', 'and the person who says they did not is believed'); o.s.stop();
  const w = new Together(), t = await w.open(undefined, { store: false }), wcode = await w.p.ready(t), c = await room(t, { fresh: true }), g = await t.makeBackup(); assert.ok(g.ok); if (!g.ok) return; await wait(20); assert.equal(told(await c.steps(NAME, THREE)), 'ok'); t.stop();
  const q = await w.other(wcode, { store: false, text: await g.file.text() }); assert.ok(q.r.ok); const qc = await room(q.s), n = w.sent(w.went.map((x) => x.id)), r = await qc.steps(NAME, THREE); assert.match(told(r), /backup-gap/); assert.equal(w.sent(w.went.map((x) => x.id)), n); q.s.stop();
});

const only = process.argv[2]; let bad = 0, n = 0;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; n++; const t = performance.now(); try { await fn(); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.message ?? e).split('\n').filter(Boolean).slice(0, 6).join(' | ').slice(0, 500)}\n    ${String((e as Error)?.stack).split('\n').find((l) => l.includes('gap.unit')) ?? ''}`); } }
if (bad) { console.log(`${bad} of ${n} red`); process.exit(1); }
process.exit(0);
