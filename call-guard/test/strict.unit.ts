// I248, I249: as it comes, a request goes only once the place of the backups has taken the envelope that holds it, also the hundredth on one contract. What it costs, what
// a person reads and presses when the place takes nothing, and that nobody is stopped for a reason that is not one. (strict: false, the store down in each step: backup-first.unit.ts M4,
// together.unit.ts 8 and 10; random histories: backup-two.prop.ts g.)
//   node test/strict.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ADVICE_CODES, SAY } from '../start/advice.ts';
import { sent } from './deploy.fixture.ts';
import { ADDR, memoryWorld, type Hooks } from './start.fixture.ts';
import { Device, Paper, Person, QUICK, fresh, join, said, until, wait, type Page } from './backup-first.fixture.ts';

let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const world = () => { const io = memoryWorld(); return { io, p: new Person(io), d: new Device(io) }; };
/** The person at the screen of docs/START.md: reads each question, and types what `types` says; every file is saved. */
const screen = (p: Person, types: (question: string) => string | null) => { const asked: string[] = []; return { asked, showCode: async (code: string) => { p.codes.add(code); }, ask: async (q: string) => { asked.push(q); return types(q); }, saveFile: async (f: File) => { p.files.push(await f.text()); } }; };
const STOPPED = 'not-sent backup-first again';

{ // what waiting for it costs (criterion 2: 0.5 s in the middle, 1.5 s at the worst; a store that needs 1.5 s for one answer cannot do that, and must not get slower than the old 3 s + 0.5 s)
  const press = async (slowMs: number, n: number, opts = {}) => {
    const { io, p, d } = world(), s = await p.open(d, { opts, more: { timing: { retryMs: 30_000, tidyMs: 5_000 } } }), t: number[] = []; if (!('backup' in opts)) await p.ready(s); const c = await fresh(s); await c.vote('0'); p.shelf.slowMs = slowMs;
    for (let i = 0; i < n; i++) { const t0 = performance.now(); assert.equal(said(await c.vote(`${i + 1}`)), 'ok'); t.push(performance.now() - t0); await wait(slowMs * 2 + 20); }
    if (!('backup' in opts)) await p.allHeld(); assert.equal(sent(io).length, n + 1); s.stop(); t.sort((a, b) => a - b); return { middle: t[n >> 1], worst: t[n - 1] };
  };
  const bare = await press(0, 9, { backup: 'remind' }), near = await press(0, 9), far = await press(150, 9), slow = await press(1_500, 3), added = [near, far, slow].map((x) => [Math.round(x.middle - bare.middle), Math.round(x.worst - bare.middle)]);
  assert.ok(added[0][0] <= 500 && added[1][0] <= 500, `in the middle: ${added}`); assert.ok(added[0][1] <= 1_500 && added[1][1] <= 1_500, `at the worst: ${added}`); assert.ok(added[2][1] <= 3_500, `${added}`);
  ok(`what a press waits longer, in the middle and at the worst: a store that answers at once ${added[0].join(' and ')} ms, in 150 ms ${added[1].join(' and ')} ms, in 1.5 s ${added[2].join(' and ')} ms; every request was in its envelope`);
}
const ready = async (opts = {}, timing: Record<string, number> = { ...QUICK.timing, retryMs: 40 }) => { const w = world(), hooks: Hooks & { n: number } = { n: 0 }; hooks.asked = () => { hooks.n++; }; const s = await w.p.open(w.d, { more: { timing }, hooks, opts }); await w.p.ready(s); const c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); await until('quiet', () => (s.notices.at(-1) ?? null) === null); return { ...w, s, c, hooks }; };
/** Pressed while the store is down: not sent, the wallet was not asked, and the button of the sentence is offered. */
const stopped = async (w: Awaited<ReturnType<typeof ready>>, lang: 'ko' | 'en' = 'en') => {
  const n = sent(w.io).length, asked = w.hooks.n, needs = w.s.needs.length, r = await w.c.vote('2'); assert.equal(said(r), STOPPED); assert.ok(r.advice.text.startsWith(SAY.notWritten[lang])); assert.match(r.advice.text, lang === 'en' ? /If this goes on, press the backup button and choose another way/ : /계속 이러면 백업 버튼을 눌러 다른 방법을/);
  assert.deepEqual([sent(w.io).length, w.hooks.n], [n, asked]); assert.equal(typeof r.setUp, 'function'); await until('the button is offered', () => w.s.needs.length === needs + 1); assert.deepEqual((await w.s.guard.pending()).entries, []); return r;
};
for (const mode of ['silent', 'error', 'junk'] as const) { // the way on, from the button that is there
  for (const types of ['1', '2', '\uFF12.', 'later', null] as const) {
    const w = await ready(); w.p.shelf.mode = mode; await stopped(w); const sc = screen(w.p, () => types), t0 = performance.now(), b = await w.s.setUpBackup(sc); const ms = performance.now() - t0; assert.ok(ADVICE_CODES.includes(b.advice.code));
    assert.equal(sc.asked[0], SAY.storeWays.en); assert.ok(ms < 4_000, `${mode} ${types}: ${ms} ms`);
    if (types === '1') { assert.ok(b.ok && b.how === 'file' && b.confirmed); assert.equal(w.p.files.length, 1); assert.equal(said(await w.c.vote('2')), 'ok'); w.p.shelf.mode = 'up'; const [code] = w.p.codes; const o = await w.p.open(new Device(w.io)); const x = await o.restoreBackup(w.p.files[0], code); assert.ok(x.ok, `${x.advice.code}: ${x.advice.text} ${String((x as any).error)}`); o.stop(); }
    else if (types === '2' || types === '\uFF12.') { // for as long as it is away: when the store is back the backup goes on by itself, and nobody has to press for that
      assert.deepEqual([b.ok, b.advice.code], [false, 'backup-without']); assert.equal(said(await w.c.vote('2')), 'ok'); await until('it is said', () => w.s.notices.at(-1) === 'backup-without'); w.p.shelf.mode = 'up'; await until('over', () => w.s.notices.at(-1) === null, 4_000); w.p.went.length = 0; assert.equal(said(await w.c.vote('3')), 'ok'); assert.equal(await w.p.allHeld(), 1, 'in its envelope again');
      w.p.shelf.mode = mode; assert.equal(said(await w.c.vote('4')), STOPPED, 'and the next time it is away it stops again');
    } else { assert.deepEqual([b.ok, b.advice.code], [false, 'backup-store-unreachable']); assert.equal(w.p.files.length, 0); await stopped(w); w.p.shelf.mode = 'up'; assert.equal(said(await w.c.vote('2')), 'ok', 'waited: it goes as before'); assert.equal(await w.p.allHeld(), 2); }
    w.s.stop();
  }
}
ok('the store away (silent, failing, junk): not sent, before the wallet is asked; the button beside the sentence asks once: a file (goes, and the file brings it all back), without (goes, says so, and ends by itself when the store is back), or closed: nothing changed, and pressed again when the store is back it goes');
for (const types of ['1', '2']) { // a store that says nothing for as long as it is waited for: waited for once, before the question, and not once more after the answer
  const { io, p, d } = world(), s = await p.open(d, { more: { timing: { fileMs: 3_000, laterMs: 100, retryMs: 60_000 } } }); await p.ready(s); const c = await fresh(s); assert.equal(said(await c.vote('1')), 'ok'); p.shelf.mode = 'silent'; let answered = 0;
  const b = await s.setUpBackup(screen(p, () => { answered = performance.now(); return types; })), after = performance.now() - answered; assert.equal(b.ok, types === '1'); assert.ok(after < 1_800, `${types}: ${after} ms`); void io; s.stop();
}
{ // a screen that can save no file is not offered one; without a screen the result says it, and continueWithout() is there
  const w = await ready({ lang: 'ko' }); w.p.shelf.mode = 'error'; await stopped(w, 'ko'); const { saveFile, ...sc } = screen(w.p, () => '1'); void saveFile; const b = await w.s.setUpBackup(sc); assert.equal(sc.asked[0], SAY.storeWait.ko); assert.deepEqual([b.ok, b.advice.code], [false, 'backup-store-unreachable'], '1 was not offered');
  assert.equal((await w.s.setUpBackup()).advice.code, 'backup-store-unreachable'); assert.equal((await w.s.setUpBackup({ ...sc, with: 'store' })).advice.code, 'backup-store-unreachable', 'the app chose the place: no question'); assert.equal((await w.s.continueWithout()).code, 'backup-without'); assert.equal(said(await w.c.vote('2')), 'ok'); w.s.stop();
  // who never confirmed the code is not brought back to that question by a store that is back
  const v = world(), s = await v.p.open(v.d, { more: { timing: { ...QUICK.timing, retryMs: 40 } } }), b2 = await s.setUpBackup(); assert.ok(b2.ok && !b2.confirmed); const c = await fresh(s); assert.equal(said(await c.vote('1')), STOPPED); assert.equal((await s.continueWithout()).code, 'backup-without'); assert.equal(said(await c.vote('1')), 'ok'); await wait(150); assert.equal(said(await c.vote('2')), 'ok'); assert.equal(s.notices.at(-1), 'backup-without'); s.stop();
  ok('no field for a file: only waiting or going on without; the app that opened "without" by itself; and without a confirmed code "without" stays until the person sets a backup up');
}
const newKey = async (s: Page, key: string) => { await s.vault.getSigningKey(ADDR as any); await s.vault.setSigningKey(ADDR as any, key as any).catch(() => {}); };
{ // I249: something new of the same contract comes while the envelope is being written (a key change pressed at the same moment). It was written, and lacks that: once more, and not "could not be saved"
  for (const strict of [undefined, true, false]) {
    const w = await ready(strict === undefined ? {} : { strict }, { ...QUICK.timing, retryMs: 40, laterMs: 3_000 }); /* (how fast this machine writes is not the question) */ let k = 0; w.p.shelf.during = () => { if (++k === 1) void newKey(w.s, '7'.repeat(64)); }; w.hooks.asked = () => { w.hooks.n++; k = 0; };
    const r = await w.c.vote('2'); assert.equal(said(r), 'ok', `strict: ${strict}`); assert.ok(w.p.shelf.puts.length < 12, `${w.p.shelf.puts.length} writes`); await w.p.allHeld(); w.s.stop();
    // it never ends: a few times, and then it is said. No timer at work without a pause
    const v = await ready(strict === undefined ? {} : { strict }, { fileMs: 3_000, laterMs: 3_000, retryMs: 60_000 }); let i = 0; Object.defineProperty(v.p.shelf, 'hold', { configurable: true, get: () => ({ then: (r: () => void) => { void newKey(v.s, (++i).toString(16).padStart(64, '0')).then(r); } }) });
    const n = v.p.shelf.puts.length, q = await v.c.vote('2'); const at = v.p.shelf.puts.length - n; assert.equal(said(q), strict === false ? 'ok behind' : STOPPED); assert.ok(at >= 5 && at <= 12, `${at} writes`); v.s.stop();
  }
  ok('what comes in while the envelope is written: written once more, and the request goes; a few times at most');
}
{ // the chosen file: one that cannot be written stops the request as well, and the button leads on
  const { io, p, d } = world(), paper = new Paper(), s: Page = await p.open(d, { paper, more: QUICK }), c = await fresh(s); await p.ready(s); assert.equal(said(await c.vote('1')), 'ok'); await wait(30); paper.delay = 2_000; const n = sent(io).length, r = await c.vote('2'); assert.equal(said(r), STOPPED); assert.match(r.advice.text, /choose another way/); assert.ok(r.setUp); assert.equal(sent(io).length, n);
  paper.delay = 0; await until('that write came to its end', async () => said(await c.vote('2')) === 'ok', 5_000); await p.allHeld(); s.stop(); const t = await p.open(d, { paper, more: QUICK, opts: { strict: false } }), ct = await join(t); paper.delay = 2_000; assert.equal(said(await ct.vote('3')), 'ok behind'); t.stop();
  ok('the chosen file that takes too long: not sent; strict: false: it goes, and says so');
}
{ // I406 (seed 662944): the app has a store, and this device has not set its backups up yet (it came here with a file). A file made with makeBackup() is only a file: the store stays the place, and nothing goes without its envelope
  for (const mode of ['error', 'silent'] as const) {
    const w = await ready(), f = await w.s.makeBackup(); assert.ok(f.ok); w.s.stop(); const file = await f.file.text(), code = f.code;
    const d = new Device(w.io), s = await w.p.open(d, { more: { timing: { ...QUICK.timing, retryMs: 40 } } }); w.p.shelf.mode = mode; assert.ok((await s.restoreBackup(file, code)).ok); const c = await join(s), n = sent(w.io).length;
    assert.equal(said(await c.vote('2')).slice(0, 21), 'not-sent backup-first'); const g = await s.makeBackup(); assert.ok(g.ok, g.advice.code); await wait(50);
    assert.equal(said(await c.vote('2')).slice(0, 21), 'not-sent backup-first', `${mode}: it went, and no backup holds it`); assert.equal(sent(w.io).length, n);
    w.p.shelf.mode = 'up'; await w.p.ready(s); assert.ok((await s.restoreBackup(null, code)).ok); w.p.went.length = 0; if (said(await c.vote('2')) !== 'ok') assert.equal(said(await c.vote('2')), 'ok'); /* (asked once about what was made after that file) */ assert.equal(await w.p.allHeld(), 1); s.stop();
  }
  ok('I406: a file made by hand does not take the place of the store: nothing goes until the store has its envelope');
}

// ---------------------------------------------------------------- I417: turned off while it was being set up
for (const ms of [0, 30, 90]) {
  const { p, d } = world(), a = await p.open(d), code = await p.ready(a); assert.equal(said(await (await fresh(a)).vote('1')), 'ok'); await wait(50); p.shelf.slowMs = 60; const on = a.setUpBackup(); await wait(ms); assert.equal((await a.stopKeepingBackup()).code, 'auto-backup-off');
  const r = await on; assert.equal(r.advice.code, 'auto-backup-off', `turned off after ${ms} ms: ${r.advice.text}`); p.shelf.slowMs = 0; const again = await a.setUpBackup(); assert.ok(again.ok, again.ok ? '' : again.advice.text); assert.equal(again.ok && again.code, code); assert.equal(said(await (await join(a)).vote('2')), 'ok'); a.stop();
}
ok('I417: the backup is turned off while it is being set up: that is what is said, not that it is ready or that the store failed');

console.log(`strict unit: ${passed} ok`);
process.exit(0); // (a store that never answers is still being waited for)
