// I661-I665: sentences about what was done earlier, on another device or in another page. They say what this device can know, and a time only where there is one.
//   node test/earlier.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ADVICE_CODES, SAY, textOf } from '../start/advice.ts';
import { Device, Person, fresh, said, wait } from './backup-first.fixture.ts';
import { memoryWorld } from './deploy.fixture.ts';
import { node196 } from './transfer.fixture.ts';
import { PayDevice, SPEC, World, codeOf, joined, pay, rejected, sentence, textCode, until } from './situations.fixture.ts';

let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const out = [{ kind: 'unshielded' as const, type: '0'.repeat(64), value: 5n, recipient: 'mn_addr_undeployed1bob' }];
const code = (text: string) => textCode(text) ?? text;

{ // I661: device B was told ok: true, and is restored elsewhere before a later envelope leaves that request out. This device cannot know that B heard it
  const io = memoryWorld(), p = new Person(io), a = new Device(io), timing = { tidyMs: 60_000 }, s = await p.open(a, { more: { timing } }), key = await p.ready(s), c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await wait(200); s.stop();
  const rows: any[] = [], t = await p.open(new Device(io), { opts: { onChange: (rs) => { rows.push(...rs); } } }), r = await t.restoreBackup(null, key); assert.ok(r.ok, r.advice.text); await wait(20);
  const news = rows.filter((x) => x.advice.code === 'saved'); assert.equal(news.length, 1); assert.match(news[0].advice.text, /^A request made earlier reached the chain/); t.stop();
  const all = [...ADVICE_CODES.map((k) => [textOf(k, 'ko'), textOf(k, 'en')]), ...Object.values(SAY).map((x) => [x.ko, x.en])]; for (const [ko, en] of all) { assert.doesNotMatch(ko, /끊겼던/); assert.doesNotMatch(en, /interrupted/i); }
  ok('I661: a request that another device finished normally is told after a restore as one that was made earlier; no sentence calls a request, a payment or a deployment "interrupted"');
}
{ // I662: the store is down, and the backup of this device is a file that the person has
  const io = memoryWorld(), p = new Person(io), s = await p.open(new Device(io)), c = await fresh(s); let shown = '';
  /** The question about the store is answered so; the one about the code with the part it asks for. */
  const press = (typed: string | null) => s.setUpBackup({ showCode: async (x) => { shown = x; }, saveFile: async () => {}, ask: async (q) => (q === SAY.storeWays.en ? typed : shown.split('-')[s.codeQuestion().group - 1]) });
  p.shelf.mode = 'error'; const none = await press(null); assert.equal(code(none.advice.text), 'backup-store-unreachable', 'nothing is ready yet, and it says so');
  const made = await press('1'); assert.ok(made.ok, made.advice.text); assert.equal(said(await c.vote('1')), 'ok');
  for (const r of [await press(null), await s.setUpBackup(), await s.setUpBackup({ with: 'store' })]) { assert.deepEqual([r.ok, r.advice.code, code(r.advice.text)], [false, 'backup-store-unreachable', 'storeOutElse']); }
  { const r = await press('2'); assert.equal(code(r.advice.text), 'storeOutElse', 'I673: "without a backup" gives up none that the person has'); assert.notEqual((await s.setUpBackup()).advice.code, 'backup-without'); }
  assert.equal(said(await c.vote('2')), 'ok', 'it is ready: requests go'); assert.equal((await s.continueWithout()).code, 'backup-without'); assert.notEqual(code((await press(null)).advice.text), 'storeOutElse', 'without a backup there is none'); s.stop();
  ok('I662: the store does not answer and the question is closed: with a file saved before, it says that the backup is still there; without one, that it is not ready');
}
for (const [what, refuse] of [['the wallet', rejected], ['the node', node196]] as const) { // I663
  const w = new World(), a = await w.page(); w.code = await w.p.ready(a.s); a.f.submit = () => { throw refuse(); }; assert.ok(!(await pay(a.s, 'order-1', out)).ok); await wait(30); const file: any = await a.s.makeBackup(); assert.ok(file.ok, file.advice.text); a.s.stop(); a.closed = true;
  const b = await w.page(new PayDevice(w.bank)), r = await b.s.restoreBackup(file.file, w.code); assert.ok(r.ok, r.advice.text); assert.ok(r.advice.text.endsWith(SAY.payCarried.en), r.advice.text); assert.doesNotMatch(r.advice.text, /wait/); assert.equal(w.all().length, 0);
  w.later(); const q = await pay(b.s, 'order-1', out); assert.ok(!q.ok); w.later(false); assert.equal(w.all().length, 1); const rows = await b.s.recover(); assert.equal(code(rows.find((x) => x.payment)!.advice.text), 'paySendOn', 'given to the wallet from here: waiting helps'); w.stop();
  ok(`I663: a payment that ${what} refused on the old device: after the restore nobody is told to wait for it; pressed there it is the same transaction, and then it is waited for`);
}
{ // I664: the wallet refused one request (it had the bytes: it can land until its time is over), and another one stands at the proof server
  const w = new World(); w.stallMs = 20; const p = await w.page(); w.code = await w.p.ready(p.s); await joined(p, true); p.f.submit = () => { throw rejected(); }; assert.ok(!(await p.c!.callTx.reveal(1n)).ok); p.f.calm(); await wait(20);
  const version = { version: 1, migrate: (s: any) => ({ ...s, v: 1 }) }, look = async () => { const q = await w.page(p.d, { timing: { contractWaitMs: 60 } }), j = await q.s.join(SPEC, version); q.s.stop(); q.closed = true; assert.ok(!j.ok); sentence(j.advice); return j.advice.text; };
  assert.match(await look(), /minutes at most/, 'the refused one alone: there is a time'); const hits = w.hits; p.f.prove = w.never('no proof'); const press = p.c!.callTx.reveal(2n); await until('it is proved', () => w.hits > hits);
  const open = (await p.s.guard.pending()).entries.map((e) => (e.phase === 'reserved' || e.phase === 'built' ? 'here' : 'sent')); assert.deepEqual(open.sort(), ['here', 'sent']);
  assert.equal(code(await look()), 'versionHeld'); await until('a cancel', () => p.s.rows.some((r) => r.cancel)); await p.s.rows.findLast((r) => r.cancel)!.cancel!(); codeOf(await press); w.stop();
  ok('I664: a sent request and one that nobody has yet block a new version together: no time is promised, as the second one has none');
}
{ // I665: as shipped
  Device.asShipped = true; const io = memoryWorld(), p = new Person(io), s = await p.open(new Device(io), { opts: { strict: false } }); await p.ready(s); const c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await wait(1_000); p.shelf.mode = 'silent';
  for (let i = 0; i < 2; i++) { const t = performance.now(), r = await c.vote('2'), ms = performance.now() - t; assert.equal(said(r), 'ok behind'); assert.ok(ms <= 4_200, `${Math.round(ms)} ms`); } s.stop(); Device.asShipped = false;
  ok('I665: strict: false and a store that says nothing: the request goes within the 4 seconds that START names');
}
console.log(`${passed} earlier checks passed`); process.exit(0);
