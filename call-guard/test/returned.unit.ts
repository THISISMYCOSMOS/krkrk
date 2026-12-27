// I206: "the person was told" is written down after the app has the result, not before. A page that dies at the very moment its press gives an
// answer (the app had no time to show it) says so once more at the next press of the same request, and sends nothing. For a call with and
// without private state, a batch, a deployment, and for the press that is held because the request landed before.
//   node test/returned.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import type { Joined, StartSession } from '../start/index.ts';
import { Device, SPEC as DEPLOY, edit, memoryWorld, block } from './deploy.fixture.ts';
import type { Hooks } from './start.fixture.ts';
import { Auction, SPEC, TIMING, openOn, room } from './steps.fixture.ts';

let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const PLAIN = { contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract }, rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Page = { s: StartSession; c: Joined };
function world(plain = false, toldMs = 60) {
  const io = memoryWorld(), w = { io, a: new Auction(io, false), d: new Device(io), hooks: {} as Hooks, rows: [] as any[],
    async page(fresh = false): Promise<Page> { const s = await openOn(w.d, w.a, w.hooks, { timing: { ...TIMING, toldMs }, opts: { onChange: (rs) => { w.rows.push(...rs); } } }); const j = plain ? await s.join(PLAIN) : null; if (j && !j.ok) throw j.error; return { s, c: j?.ok ? j.contract : await room(s, fresh) }; },
    /** The process ends right now; the same device opened again. */
    async again(): Promise<Page> { w.d = await w.d.died(); return w.page(); },
    landed: () => Object.keys(io.read().landed).length };
  return w;
}
const code = (r: any) => (r.ok ? 'ok' : `${r.status} ${r.advice.code}`);
const PRESS: Record<string, [press: (p: Page) => Promise<any>, held: string, plain?: true]> = {
  'a call': [(p) => p.c.callTx.reveal(7n), 'already-done saved'],
  'a call without private state': [(p) => p.c.callTx.reveal(7n), 'already-done already-done', true],
  'a batch': [(p) => p.c.batch([{ circuit: 'reveal', args: [1n] }, { circuit: 'claimItem', args: [2n] }]), 'already-done saved'],
  'a deployment': [(p) => p.s.deploy(DEPLOY), 'already-done deployed'],
};

for (const [what, [press, held, plain]] of Object.entries(PRESS)) {
  { const w = world(!!plain), p = await w.page(true); assert.equal(code(await press(p)), 'ok', what); const q = await w.again(); // it died the moment the press gave its answer
    const r = await press(q); assert.equal(r.ok, false, `${what}: sent once more, and nobody was told of the first`); assert.equal(r.status, 'already-done', `${what}: ${code(r)}`); assert.equal(w.landed(), 1, what);
    void held; const t = await w.again(); assert.equal((await press(t)).status, 'already-done', `${what}: that answer was not heard either`); assert.equal(w.landed(), 1, what);
    await rest(90); const u = await w.again(); assert.equal(code(await press(u)), 'ok', `${what}: told: the next press is a new wish`); assert.equal(w.landed(), 2, what); u.s.stop(); }
  // cut off, landed while the page was closed: the press that is held says it, and dies
  if (what !== 'a deployment') { const w = world(!!plain), p = await w.page(true); edit(w.io, (x) => { x.landOnSubmit = false; }); void press(p).catch(() => {}); for (let i = 0; i < 400 && !Object.keys(w.io.read().mempool).length; i++) await rest(2);
    let q = await w.again(); block(w.io); edit(w.io, (x) => { x.landOnSubmit = true; }); for (let i = 0; i < 2; i++) { assert.equal((await press(q)).status, 'already-done', `${what}: held, answer ${i + 1}`); q = await w.again(); }
    assert.equal(w.landed(), 1, what); assert.equal((await press(q)).status, 'already-done'); assert.equal(code(await press(q)), 'ok', `${what}: in the page that was told the next press goes at once`); assert.equal(w.landed(), 2); q.s.stop(); }
}
ok('died at the moment of the answer: the same request is held once more and not sent (a call, one without private state, a batch, a deployment; also when the answer was "it landed before")');

for (const [what, [press, , plain]] of Object.entries(PRESS)) {
  const w = world(!!plain, 40), { s, c } = await w.page(true); const p = { s, c }; w.rows.length = 0;
  for (let i = 1; i <= 3; i++) { assert.equal(code(await press(p)), 'ok', `${what}, press ${i}`); assert.equal((await s.guard.pending()).entries.length, 0, `${what}: nothing is open`); assert.equal(w.landed(), i, what); }
  assert.equal((await press(p)).ok, true); const rs = await s.recover(); assert.deepEqual(rs.map((r) => r.advice.code), [], `${what}: said already`);
  await press(p); if (what !== 'a deployment') { const b: any = await s.makeBackup(); assert.ok(b.advice.code !== 'backup-made' || !/has not been told|아직/.test(b.advice.text), b.advice.text); }
  await rest(70); assert.deepEqual([w.d.journal.m.size, w.d.deploys.m.size], [0, 0], `${what}: a moment later nothing is left in the journal`);
  assert.deepEqual(w.rows.map((r) => r.advice.code), [], `${what}: no row for what the press said itself`); s.stop();
}
ok('in the page that was told nothing changes: the same press again goes at once, pending() and recover() are empty, no row comes, and a moment later the journal is empty');

// the marker cannot be taken out (the store fails, another tab holds the lock): the page goes on; the next look takes it
{ const w = world(), { s, c } = await w.page(true), j = w.d.journal, rm = j.remove.bind(j); j.remove = async () => { throw new Error('the disk is full'); };
  assert.equal(code(await c.callTx.reveal(7n)), 'ok'); await rest(90); assert.equal(j.m.size, 1); assert.equal((await s.guard.pending()).entries.length, 0); j.remove = rm;
  assert.equal(code(await c.callTx.claimItem(7n)), 'ok'); assert.equal(code(await c.callTx.reveal(7n)), 'ok'); assert.equal(w.landed(), 3); await rest(90); assert.equal(j.m.size, 0); s.stop(); }
ok('a marker that could not be taken out holds nobody in this page, and goes with the next request');

// two tabs: the one whose request was turned away hears that the other is over, not that it is gone
{ const w = world(false, 300), a = await w.page(true), bRows: any[] = [], b = await openOn(w.d, w.a, w.hooks, { timing: { ...TIMING, toldMs: 300, waitMs: 2_000 }, opts: { onChange: (rs) => { bRows.push(...rs); } } }), bc = await room(b);
  edit(w.io, (x) => { x.landOnSubmit = false; }); const one = a.c.callTx.reveal(7n); for (let i = 0; i < 400 && !Object.keys(w.io.read().mempool).length; i++) await rest(2);
  const turned: any = await bc.callTx.claimItem(7n); assert.equal(turned.ok, false); block(w.io); edit(w.io, (x) => { x.landOnSubmit = true; }); assert.equal(code(await one), 'ok');
  for (let i = 0; i < 200 && !bRows.some((r) => r.advice.code === 'previous-done'); i++) await rest(10); assert.ok(bRows.some((r) => r.advice.code === 'previous-done'), JSON.stringify(bRows.map((r) => r.advice.code))); assert.ok(!bRows.some((r) => r.reason === 'landed-untold'), 'the other tab was told'); a.s.stop(); b.stop(); }
ok('another tab that waits for it hears that it is over and that its own was not sent');
console.log(`returned unit: ${passed} ok`);
