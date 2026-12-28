// What a sentence says has to be true, and what it asks for must not harm: the same request pressed in two tabs (I352), every sentence that says "press again" (I353), every sentence that says
// that nothing was sent or changed (I354, I355), the way back after the app itself removed the private state (I356), a clock that was set back (I357), a first press of "I am new" that was cut off (I358).
//      node test/says.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ACTS, SPEC, codeOf, sentence, until, wait, type Act, type Page } from './situations.fixture.ts';
import { SAY } from '../start/advice.ts';
import { X } from './situations.x.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const act = (row: string): Act => ACTS.find((a) => a.row === row)!, cell = () => ({ say() {}, also() {}, limit() {}, hits: 0 }) as any;
const begin = async (row: string) => { const x = new X(act(row), cell()); await x.start(); return x; };
const tab = async (x: X): Promise<Page> => { const p = await x.w.page(x.p.d, { timing: x.a.timing }); await x.a.prep(x.w, p, false); return p; };
/** Does this sentence, as it stands, ask for another press of the request it is about? ("only if you want one more" is a wish of its own.) */
const asksAgain = (r: any) => r.sendAgain === true;
const its = (p: Page, n: number) => p.s.rows.slice(n).filter((r) => r.advice.kind === 'show');

// ---------------------------------------------------------------- I352
for (const row of ['call', 'plain', 'batch', 'deploy', 'key']) for (const at of ['prove', 'window'] as const) for (const gap of [1, 6_000]) test(`I352: ${row}, the same in a second tab while the first ${at === 'prove' ? 'proves' : 'waits for the wallet'} (${gap} ms): it hears that it went in, and doing what is said there does not do it twice`, async () => {
  const x = await begin(row), b = await tab(x); let go!: () => void; x.f[at] = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(gap);
  const n = b.s.rows.length, r = await x.press(b, 1, { alone: false }); assert.equal(r.ok, false); assert.equal(r.status, 'waiting', codeOf(r)); assert.equal(asksAgain(r), false); go(); x.f[at] = undefined; assert.ok((await first).ok);
  await until('the second tab hears how it ended', () => its(b, n).length > 0, 8_000); const [said, ...more] = its(b, n); sentence(said.advice); assert.equal(more.length, 0, 'once'); assert.equal(said.sendAgain, false, said.advice.text); assert.equal(said.outcome, 'stored'); assert.notEqual(said.advice.code, 'previous-done');
  // pressed at once all the same: nobody knows whether that sentence was read, so this press is told as well, and only the one after it is a wish of its own
  const again = await x.press(b, 1, { alone: false }); assert.ok(row === 'key' || again.status === 'already-done', codeOf(again)); await x.end(b); const once = await x.a.press(x.w, b, 1); assert.ok(once.ok, codeOf(once)); assert.equal(x.sum(), 2 * x.a.labels(1).length); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy']) test(`I352: ${row}: the second tab was told, and its person says OK to it: the next press there is a wish of its own`, async () => {
  const x = await begin(row), b = await tab(x); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(50); const n = b.s.rows.length; await x.press(b, 1, { alone: false }); go(); x.f.prove = undefined; await first;
  await until('told', () => its(b, n).length > 0, 8_000); await (its(b, n)[0] as any).acknowledge(); assert.ok((await x.a.press(x.w, b, 1)).ok); assert.equal(x.sum(), 2 * x.a.labels(1).length); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy']) test(`I352: ${row}: pressed in the second tab before it hears anything: nothing goes`, async () => {
  const x = await begin(row), b = await tab(x); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(50); await x.press(b, 1, { alone: false }); go(); x.f.prove = undefined; assert.ok((await first).ok); await wait(150);
  const r = await x.press(b, 1, { alone: false }); assert.equal(r.ok, false, codeOf(r)); await wait(3_000); await x.end(b); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy']) test(`I352: ${row}: the first tab's request was not sent after all: the second tab hears that it may press, and that press goes`, async () => {
  const x = await begin(row), b = await tab(x); let no!: (e: Error) => void; x.f.prove = new Promise<void>((_, r) => { no = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(50); const n = b.s.rows.length; await x.press(b, 1, { alone: false }); no(new Error('the proof server is gone')); assert.equal((await first).ok, false); x.f.prove = undefined;
  await until('told', () => its(b, n).length > 0, 8_000); const [said] = its(b, n); assert.deepEqual([said.advice.code, said.sendAgain], ['previous-done', true]); assert.ok((await x.press(b, 1, { alone: false })).ok); await x.end(b); x.w.stop();
});
for (const row of ['call', 'batch']) test(`I352: ${row}: another request in the first tab: the second hears that it may press, as before`, async () => {
  const x = await begin(row), b = await tab(x); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 2, { alone: false }); await wait(50); const n = b.s.rows.length; await x.press(b, 1, { alone: false }); go(); x.f.prove = undefined; assert.ok((await first).ok);
  await until('told', () => its(b, n).length > 0, 8_000); assert.equal(its(b, n)[0].advice.code, 'previous-done'); assert.ok((await x.press(b, 1, { alone: false })).ok); await x.end(b, 1, 2); x.w.stop();
});
for (const row of ['call', 'plain', 'batch', 'deploy']) test(`I352: ${row}: pressed twice on one page: the second press is not told to press again, and a press after the first one's result is a wish of its own`, async () => {
  const x = await begin(row); let go!: () => void; x.f.prove = new Promise<void>((r) => { go = r; }); const first = x.press(x.p, 1, { alone: false }); await wait(50); const r = await x.press(x.p, 1, { alone: false }); assert.equal(r.status, 'waiting');
  assert.ok(row === 'deploy' || [SAY.sameOpen.ko, SAY.sameOpen.en].includes(r.advice.text), r.advice.text); go(); x.f.prove = undefined; assert.ok((await first).ok); await wait(500); await x.end(); assert.ok((await x.a.press(x.w, x.p, 1)).ok); assert.equal(x.sum(), 2 * x.a.labels(1).length); x.w.stop();
});

let failed = 0; for (const [name, f] of tests) try { await f(); console.log(`ok   ${name}`); } catch (e: any) { failed++; console.log(`FAIL ${name}\n     ${String(e.message ?? e).split('\n').slice(0, 12).join('\n     ')}`); if (process.env.TRACE) console.log(e.stack, e.cause?.stack ?? ''); }
console.log(`says: ${tests.length - failed} of ${tests.length}`); process.exit(failed || !tests.length ? 1 : 0);
