// I200: requests on contracts without private state and backup: 'first', through the whole start path (the rest of it: test/backup-first.unit.ts; the
// guard's part: test/plain.unit.ts; the file's: test/portable.requests.ts).   node test/requests.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { openBox } from '../portable/index.ts';
import { ADDR, type Hooks } from './start.fixture.ts';
import { memoryWorld, sent, landed, block } from './deploy.fixture.ts';
import { Device, Person, edit, said, until } from './backup-first.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`);
const world = () => { const io = memoryWorld(), p = new Person(io); return { io, p, d: new Device(io) }; };
{ // I200: a contract without private state waits as any other: nothing but the entry of its request says that it went
  const PLAIN = { contractAddress: ADDR, compiledContract: {} }, plainly = async (s: any) => { const j = await s.join(PLAIN); assert.ok(j.ok); return j.contract.callTx; };
  const hooks: Hooks = {}, { io, p, d } = world(), s = await p.open(d, { hooks, more: { timing: { fileMs: 300, laterMs: 60 } } }), c = await plainly(s); assert.equal(said(await c.vote('a')), 'not-sent backup-first again'); assert.equal(sent(io).length, 0); assert.equal(d.life.steps.filter((x) => x.startsWith('calls')).length, 0, 'nothing was built or journaled'); await p.ready(s);
  for (const mode of ['silent', 'error', 'junk'] as const) { p.shelf.mode = mode; assert.equal(said(await c.vote('a')), 'not-sent backup-first again', `the first envelope of this device: ${mode}`); } assert.equal(sent(io).length, 0); p.shelf.mode = 'up';
  hooks.asked = () => { p.shelf.mode = 'error'; }; assert.equal(said(await c.vote('a')), 'not-sent backup-first again', 'the store went down while the wallet was asked'); assert.equal(sent(io).length, 0); hooks.asked = undefined; p.shelf.mode = 'up';
  assert.equal(said(await c.vote('a')), 'ok'); assert.equal(await p.allHeld(), 1); const requests = async () => (await openBox(p.shelf.text, [...p.codes][0])).payload.requests?.length ?? 0;
  await until('the envelope is written once more without it, its person knows', async () => await requests() === 0); await until('no notice', () => (s.notices.at(-1) ?? null) === null);
  // a later one does not go either (I248); two at once are both in it
  p.shelf.mode = 'silent'; const n = sent(io).length; assert.equal(said(await c.vote('b')), 'not-sent backup-first again'); assert.equal(sent(io).length, n); p.shelf.mode = 'up'; assert.equal(said(await c.vote('b')), 'ok'); p.went.length = 0; assert.deepEqual((await Promise.all([c.vote('c'), c.vote('d'), c.vote('e')])).map(said), ['ok', 'ok', 'ok']); assert.equal(await p.allHeld(), 3); s.stop();
  { // strict: false: it goes without its envelope after a while, and says so
    const w = world(), t = await w.p.open(w.d, { more: { timing: { fileMs: 300, laterMs: 60 } }, opts: { strict: false } }); await w.p.ready(t); const ct = await plainly(t); assert.equal(said(await ct.vote('a')), 'ok'); w.p.shelf.mode = 'silent'; assert.equal(said(await ct.vote('b')), 'ok behind'); w.p.shelf.mode = 'up'; await until('it caught up', async () => said(await ct.vote('b')) === 'ok'); t.stop();
  }
  // this device is lost while one is under way: another one (or this one, emptied) holds the same request once, and lets another one through
  for (const lands of [true, false]) for (const again of [false, true]) {
    const w = world(), a = await w.p.open(w.d, { more: { timing: { waitMs: 60 } } }), code = await w.p.ready(a), ac = await plainly(a); edit(w.io, (x) => { x.landOnSubmit = false; }); assert.equal(said(await ac.vote('x')), 'waiting checking'); assert.equal(await w.p.allHeld(), 1); a.stop(); if (lands) block(w.io); else edit(w.io, (x) => { x.mempool = {}; x.chainTime += 2 * 3_600_000; });
    edit(w.io, (x) => { x.landOnSubmit = true; }); const n = landed(w.io).length, b = await w.p.open(again ? w.d : new Device(w.io)), r = await b.restoreBackup(null, code); assert.ok(r.ok, r.advice.code); const bc = await plainly(b); assert.equal(said(await bc.vote('y')), 'ok', 'another request does not wait for it');
    const x1 = await bc.vote('x'); if (lands) { assert.equal(said(x1), 'already-done saved'); assert.equal(landed(w.io).length, n + 1); assert.equal(said(await bc.vote('x')), 'ok'); } else assert.equal(said(x1), 'ok'); assert.equal(landed(w.io).length, n + 2);
    // the same file once more: this device knows what became of it, and does not hold the request again
    const f = await b.makeBackup(); assert.equal(f.advice.code, 'state-missing', 'nothing is under way, and there is no state'); const back = await b.restoreBackup(w.p.went[0] ? new Blob([(w.p.shelf.puts.find((x) => x.ok) ?? { text: '' }).text]) : '', code); void back; assert.equal(said(await bc.vote('x')), 'ok'); b.stop();
  }
  { // I318: a request that was refused came here with a backup, and landed all the same; the other device heard of it and made the same one again. Told first here, and the next press restores
    const w = world(), h: Hooks = {}, a = await w.p.open(w.d, { hooks: h, more: { timing: { waitMs: 60 } } }), code = await w.p.ready(a), ac = await plainly(a); edit(w.io, (x) => { x.landOnSubmit = false; }); h.refuse = 'after-relay'; assert.match(said(await ac.vote('x')), /wallet-refused/); h.refuse = undefined; edit(w.io, (x) => { x.landOnSubmit = true; }); assert.equal(said(await ac.vote('y')), 'ok'); edit(w.io, (x) => { x.landOnSubmit = false; });
    const b = await w.p.open(new Device(w.io)), r = await b.restoreBackup(null, code); assert.ok(r.ok, r.advice.text); block(w.io); assert.ok((await b.recover()).some((x) => x.advice.code === 'refused-landed'));
    const t = await a.restoreBackup(null, code); assert.ok(t.ok, t.advice.text); for (const x of await a.recover()) await x.acknowledge?.(); assert.equal(said(await ac.vote('x')), 'waiting checking'); a.stop();
    const first = await b.restoreBackup(null, code); assert.deepEqual([first.ok, first.advice.code], [false, 'refused-landed'], first.advice.text); assert.match(first.advice.text, /restore/i); const next = await b.restoreBackup(null, code); assert.ok(next.ok, `the next press: ${next.advice.code} ${next.advice.text}`); block(w.io); assert.ok((await b.recover()).every((x) => x.advice.code === 'saved')); b.stop();
  }
  ok('I200: a contract without private state: its request waits for the set-up and is in the envelope before it goes; told, it is taken out again; lost with the device, the next one holds it once');
}
