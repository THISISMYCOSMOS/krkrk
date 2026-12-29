// What test/stress/chaos.ts found around the backup, each as short as it gets (INVARIANTS I367-I371). The stories themselves: test/stress/found.json.
// node test/stress.back.unit.ts [part of a name]: only those.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { memoryWorld, sent } from './deploy.fixture.ts';
import { Device, Person, QUICK, after, edit, fresh, join, plain, said, state, until, wait } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const world = () => { const io = memoryWorld(), p = new Person(io), d = new Device(io); return { io, p, d }; };
const here = () => ({ more: QUICK, hooks: { bytes: true as const } }); // (open() adds to its hooks)
const ids = (io: ReturnType<typeof memoryWorld>) => new Set(sent(io)).size;

test('I367 the store took the envelope and its answer was lost: "not sent" says where to look, another device sends that request on, and pressed here again it is that same one', async () => {
  const { io, p, d } = world(), a = await p.open(d, here()), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  p.shelf.mode = 'lost answers'; const no = await ca.vote('2'); assert.equal(said(no), 'not-sent backup-first again'); assert.match(plain(no.advice.text), /if you opened the backup on another device meanwhile, look there first/); a.stop(); p.shelf.mode = 'up';
  const b = await p.open(new Device(io), here()); assert.ok((await b.restoreBackup(null, code)).ok); edit(io, (w) => { w.landOnSubmit = false; }); const r = (await join(b)).vote('2'); await until('it goes from there', () => ids(io) === 2);
  const a2 = await p.open(d, here()), c2 = await join(a2); assert.match(said(await c2.vote('2')), /^not-sent changed-elsewhere/); const t = await a2.takeOver(); assert.ok(t.ok, t.advice.text); assert.equal(t.advice.code, 'restored', 'it is not said that everything is here');
  const again = c2.vote('2'); await wait(50); edit(io, (w) => { w.landOnSubmit = true; for (const id of sent(io)) w.landed[id] ??= 900; }); await Promise.all([r, again]); await a2.recover(); assert.equal(ids(io), 2, 'the same request went twice'); assert.equal((await state(a2)).votes, 2); a2.stop(); b.stop();
});
test('I367 the device that made it gave it up and wrote that into the store: the other one takes that over first, and only then sends it on', async () => {
  const { io, p, d } = world(), a = await p.open(d, here()), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  p.shelf.mode = 'lost answers'; assert.equal(said(await ca.vote('2')), 'not-sent backup-first again'); a.stop(); p.shelf.mode = 'up'; const old = [...p.shelf.data][0];
  const a2 = await p.open(d, here()); await until('without it', () => p.shelf.text !== old[1].text); await wait(50); const now = { ...p.shelf.data.get(old[0])! };
  // B restores what was there before, and does not reach the store when it would have put its own there
  p.shelf.data.set(old[0], old[1]); const b = await p.open(new Device(io), here()); p.shelf.during = () => { p.shelf.during = undefined; p.shelf.data.set(old[0], now); throw new Error('503'); }; assert.ok((await b.restoreBackup(null, code)).ok); await wait(200); p.shelf.data.set(old[0], now);
  const cb = await join(b), r = await cb.vote('2'); if (!r.ok) { assert.equal(said(r), 'not-sent changed-elsewhere again'); assert.equal(ids(io), 1); const t = await b.takeOver(); assert.ok(t.ok, `the two are the same but for that request: ${t.advice.text}`); await after(() => cb.vote('2')); }
  assert.equal(ids(io), 2); await p.allHeld(); assert.match(said(await (await join(a2)).vote('2')), /^not-sent changed-elsewhere/, 'and the first device hears of it before it makes it anew'); a2.stop(); b.stop();
});
test('I368 a file is restored, and the store has something that went another way: restored once more, it switches, as the sentence says', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await until('quiet', async () => (await a.makeBackup()).ok); const f = await a.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; await wait(50);
  // the device of the file goes on without a backup, and the one from the store goes on with it
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal(said(await after(async () => (await join(b)).vote('b'))), 'ok'); await wait(50);
  for (let i = 0; i < 3 && (await a.continueWithout()).code !== 'backup-without'; i++); assert.equal(said(await ca.vote('a')), 'ok'); assert.equal(said(await ca.vote('a2')), 'ok'); const g = await a.makeBackup(); assert.ok(g.ok); if (!g.ok) throw 0; a.stop();
  const c = await p.open(new Device(io)), one = await c.restoreBackup(g.file, code); assert.equal(one.advice.code, 'backup-parted', one.advice.text); assert.match(one.advice.text, /restore it once more/); assert.equal((await state(c)).votes, 3);
  const two = await c.restoreBackup(g.file, code); assert.ok(two.ok, two.advice.text); plain(two.advice.text); assert.equal((await state(c)).votes, 2, 'the data of the store'); assert.match(said(await after(async () => (await join(c)).vote('c'))), /^ok/); b.stop(); c.stop();
});

const only = process.argv[2]; let bad = 0;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; try { await fn(); console.log(`ok ${name}`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.stack ?? e).split('\n').filter(Boolean).slice(0, 9).join(' | ').slice(0, 1200)}`); } }
process.exit(bad ? 1 : 0);
