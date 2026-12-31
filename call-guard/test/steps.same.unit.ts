// start/steps.ts (I187, I190, I191): is it still the same step at the next press? Between two presses the person closes an old row, another
// tab goes on, the app draws a new salt (other arguments), or a new version of the app has other steps. What is asked every time is read
// off the chain: did each step land once, in this order? The contract takes whatever comes, so a call made twice shows.
//   node test/steps.same.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { STEPS as RECORD, type Step, type StepsOutcome } from '../start/steps.ts';
import { SAY } from '../start/advice.ts';
import type { Joined, Recovery, StartSession } from '../start/index.ts';
import { edit, expire, statuses, type More } from './deploy.fixture.ts';
import { rawVault, type Hooks } from './start.fixture.ts';
import { Auction, Device, POINTS, SHORT, SPEC, THREE, chainOf, cutAt, each, lands, memoryWorld, named, openOn, room } from './steps.fixture.ts';
import { Together, room as inRoom } from './together.fixture.ts';

let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const NAME = 'settle:77', PLAIN = { contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract };
const code = (r: StepsOutcome) => (r.ok ? 'ok' : `${r.step}/${r.of} ${r.advice.code} ${r.sendAgain}`), why = (r: StepsOutcome) => (r.ok ? 'ok' : `${code(r)}: ${(r.error as Error)?.stack}`);
const rest = (ms = 25) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => boolean, what: string) => { for (let i = 0; i < 400; i++) { if (f()) return; await rest(5); } assert.fail(what); };
/** The app draws something new at every press: the arguments differ, and the contract cannot tell that it is the same step. */
let salt = 1n; const SALTED = each((x) => (c) => c.callTx[x](salt++));
class World {
  io = memoryWorld(); a = new Auction(this.io, false); d = new Device(this.io); hooks: Hooks = {}; rows: Recovery[] = []; plain: boolean;
  constructor(plain: boolean, later = false) { this.plain = plain; this.later(later); }
  later(on: boolean) { edit(this.io, (w) => { w.landOnSubmit = !on; }); }
  async page(fresh = false, more: More = {}, d = this.d): Promise<{ s: StartSession; c: Joined }> { const s = await openOn(d, this.a, this.hooks, { timing: SHORT, ...more, opts: { onChange: (rs) => { this.rows.push(...rs); }, ...more.opts } }); const j = this.plain ? await s.join(PLAIN) : null; if (j && !j.ok) throw j.error; return { s, c: j?.ok ? j.contract : await room(s, fresh) }; }
  async again(more: More = {}) { this.d = await this.d.died(); return this.page(false, more); }
}
const saved = async (s: StartSession) => { for (const e of (await s.vault.list()).entries) if (e.privateStateId === RECORD) return { at: e.contractAddress, run: await s.vault.forContract(e.contractAddress).get(RECORD) as any }; throw new Error('no record'); };
const oneTwoThree = (w: World, what: string) => assert.deepEqual(w.a.times(), [1, 1, 1], what);

// ---- 1. a row of the past is closed: only what the person knows of is written, nothing else (I187)
for (const plain of [false, true]) for (const list of [THREE, SALTED]) {
  const what = `${plain ? 'no' : 'with'} private state, ${list === SALTED ? 'new arguments at every press' : 'the same arguments'}`;
  const w = new World(plain), one = await w.page(true); await cutAt(w.d, w.a, POINTS[2], () => one.c.steps(NAME, list)); one.s.stop(); lands(w.io);
  const { s, c } = await w.again(), row = s.recovered.find((r) => r.steps)!; assert.equal(row.steps!.done, 1); w.later(true);
  assert.equal(code(await c.steps(NAME, list)), '2/3 checking false'); const before = (await saved(s)).run; assert.equal(before.going.length, 1);
  await row.acknowledge!(); const { run } = await saved(s); assert.deepEqual([run.going, run.done, run.told], [before.going, before.done, 1], `${what}: the call under way is still known`);
  assert.equal((await c.steps(NAME, list)).ok, false, 'it is still under way'); lands(w.io); w.later(false);
  let r = await c.steps(NAME, list); if (!r.ok) r = await c.steps(NAME, list); assert.ok(r.ok, `${what}: ${why(r)}`); oneTwoThree(w, what);
  await row.acknowledge!(); assert.deepEqual([(await saved(s)).run.done.length, (await saved(s)).run.told], [3, 3], 'and it takes back nothing that is done or told since'); s.stop();
}
{ // the row says "1 of 3"; what is done after it is told by a row of its own
  const w = new World(false), one = await w.page(true); await cutAt(w.d, w.a, POINTS[2], () => one.c.steps(NAME, THREE)); one.s.stop(); const two = await w.again(), row = two.s.recovered.find((r) => r.steps)!;
  await cutAt(w.d, w.a, { step: 0, at: 'landed', name: 'the second' }, () => two.c.steps(NAME, THREE)); two.s.stop(); const three = await w.again(); await rest(); await row.acknowledge!().catch(() => {});
  assert.deepEqual(three.s.recovered.filter((r) => r.steps).map((r) => [r.steps!.done, r.steps!.of]), [[2, 3]]); assert.ok((await three.c.steps(NAME, THREE)).ok); oneTwoThree(w, 'closed late'); three.s.stop();
}
ok('I187: an old "1 of 3 are done" row closed while the second step is under way: that call is still known, and each step lands once, also when the app gives other arguments at every press');

// ---- 2. a write of the record that failed in this tab does not win over what another tab wrote after it (I187)
for (const list of [THREE, SALTED]) {
  const w = new World(true); let full = false; const store = (v: any) => new Proxy(v, { get: (o, n) => (n === 'update' ? async (a: string, id: string, f: any) => { if (full && id === RECORD) throw new Error('QuotaExceededError'); return o.update(a, id, f); } : typeof o[n] === 'function' ? o[n].bind(o) : o[n]) });
  const x = await w.page(true, { store }), y = await w.page(); w.hooks.afterSubmit = () => { full = true; }; const r1 = await x.c.steps(NAME, list); assert.ok(!r1.ok && r1.step === 2, why(r1)); w.hooks.afterSubmit = undefined; assert.deepEqual(w.a.times(), [1, 0, 0]);
  w.later(true); assert.equal(code(await y.c.steps(NAME, list)), '2/3 checking false'); full = false; // the other tab has step 2 under way
  const r2 = await x.c.steps(NAME, list); assert.equal(r2.ok, false); assert.equal([...w.a.made.values()].filter((v) => v === 'claimItem').length, 1, 'this tab, with its older copy, does not make step 2 once more');
  lands(w.io); w.later(false); let r = await x.c.steps(NAME, list); if (!r.ok) r = await x.c.steps(NAME, list); assert.ok(r.ok, why(r)); oneTwoThree(w, 'a copy that could not be written'); x.s.stop(); y.s.stop();
}
ok('I187: what this tab could not write down does not hide the call another tab has under way since');

// ---- 2b. I810: while the function of a step still waits for something, another tab settles the call of it that the wallet had refused, and the person closes that: the step is done by it
for (const plain of [false, true]) for (const list of [THREE, SALTED]) {
  const what = `${plain ? 'no' : 'with'} private state, ${list === SALTED ? 'new arguments' : 'the same arguments'}`, w = new World(plain), x = await w.page(true), y = await w.page(); w.later(true); w.hooks.refuse = 'after-relay'; const r0 = await x.c.steps(NAME, list); assert.ok(!r0.ok && r0.advice.code === 'wallet-refused', why(r0)); w.hooks.refuse = undefined;
  let go!: () => void, asked = false; const slow = new Promise<void>((r) => { go = r; }), r1 = x.c.steps(NAME, { ...list, reveal: async (c) => { asked = true; await slow; return list.reveal(c); } }); await until(() => asked, 'the step waits');
  lands(w.io); w.later(false); for (const r of await y.s.recover()) await r.acknowledge?.(); await rest(50); go(); let r = await r1; for (let i = 0; i < 3 && !r.ok && r.sendAgain; i++) r = await x.c.steps(NAME, list); assert.ok(r.ok, `${what}: ${why(r)}`); oneTwoThree(w, `settled in another tab, ${what}`); x.s.stop(); y.s.stop();
}
ok('I810: a call of a step that another tab settled and told while the function of that step was still at work is not made once more');

// ---- 3. a new version of the app: its list goes on where what is done is what it begins with (I191)
const begun = async (plain = false, list = THREE as Record<string, Step>) => { const w = new World(plain), one = await w.page(true); await cutAt(w.d, w.a, POINTS[2], () => one.c.steps(NAME, list)); one.s.stop(); lands(w.io); return { w, ...await w.again() }; };
{
  let called: string[] = []; const say = (n: string): Step => (y) => { called.push(n); return y.callTx[n](7n); }, of = (names: string) => named(names, ...names.split(' ').map(say));
  // each: the list of the new version, then what landed and what it says
  for (const [names, landed, said] of [
    ['claimItem reveal claimProceeds', [1, 0, 0], '2/3 app-bug false'], // another order: nothing is called
    ['claimItem claimProceeds', [1, 0, 0], '2/3 app-bug false'],        // the one that is done is gone from it
    ['reveal claimProceeds claimItem', [1, 1, 1], 'ok'],                // another order of what is not done yet
    ['reveal claimItem', [1, 1, 0], 'ok'], ['reveal', [1, 0, 0], 'ok'],  // fewer
  ] as const) {
    const { w, s, c } = await begun(); called = []; const r = await c.steps(NAME, of(names)); assert.equal(code(r).replace('2/2', '2/3'), said, `${names}: ${why(r)}`); assert.deepEqual(w.a.times(), landed, names);
    if (r.ok) { assert.deepEqual(called, names.split(' ').slice(1), 'only what is not done'); assert.deepEqual(r.results.map((x) => x.result), names.split(' ').map((n) => `${n}(7)`)); }
    else { assert.deepEqual(called, []); assert.equal(r.advice.text, SAY.stepsChanged.en); assert.deepEqual([(r.error as any).name, (r.error as any).done], ['StepsChangedError', ['reveal']]); assert.match((r.error as Error).message, /done already: reveal; called with claimItem/); const back = await c.steps(NAME, THREE); assert.ok(back.ok, 'the list as it was goes on'); oneTwoThree(w, names); }
    s.stop();
  }
  { // a list shorter than what is done: all of it is done, so there is nothing to call and nothing to stop; in another order it is another list
    const { w, s, c } = await begun(); assert.ok((await c.steps(NAME, THREE)).ok); called = [];
    for (const names of ['reveal claimItem', 'reveal']) { const r = await c.steps(NAME, of(names)); assert.ok(r.ok, why(r)); assert.equal(r.results.length, names.split(' ').length); }
    assert.equal(code(await c.steps(NAME, of('claimItem'))), '3/3 app-bug false'); assert.deepEqual(called, []); oneTwoThree(w, 'a shorter list'); s.stop();
  }
  // one step more, at the end and in the middle; and one more after all were done
  for (const at of ['end', 'middle'] as const) {
    const { w, s, c } = await begun(); const more = at === 'end' ? { ...THREE, thanks: say('reveal') } : { reveal: THREE.reveal, check: say('claimProceeds'), claimItem: THREE.claimItem, claimProceeds: THREE.claimProceeds };
    const r = await c.steps(NAME, more); assert.ok(r.ok, `${at}: ${why(r)}`); assert.equal(r.results.length, 4); assert.deepEqual(w.a.times(), at === 'end' ? [2, 1, 1] : [1, 1, 2]);
    called = []; const five = await c.steps(NAME, { ...more, five: say('claimItem') }); assert.ok(five.ok); assert.deepEqual(called, ['claimItem'], 'all done, and the new version has one more'); s.stop();
  }
}
{ // the call under way is of a step that has another place now: waited for, then it is known where it goes on
  for (const plain of [false, true]) for (const ends of ['lands', 'never lands'] as const) {
    const { w, s, c } = await begun(plain); w.later(true); assert.equal(code(await c.steps(NAME, THREE)), '2/3 checking false'); const next = { reveal: THREE.reveal, claimProceeds: THREE.claimProceeds, claimItem: THREE.claimItem }, what = `${ends}, plain ${plain}`;
    const wait = await c.steps(NAME, next); assert.deepEqual([code(wait), (wait as any).error.name], ['2/3 checking false', 'StepsOpenError'], what); assert.deepEqual([...w.a.made.values()].filter((v) => v !== 'reveal'), ['claimItem'], `${what}: nothing is made beside it`);
    if (ends === 'lands') { lands(w.io); w.later(false); const r = await c.steps(NAME, next); assert.equal(code(r), '3/3 app-bug false', what); assert.deepEqual((r as any).error.done, ['reveal', 'claimItem']); assert.ok((await c.steps(NAME, THREE)).ok); }
    else { expire(w.io); w.later(false); const r = await c.steps(NAME, next); assert.ok(r.ok, `${what}: ${why(r)}`); }
    oneTwoThree(w, what); s.stop();
  }
}
{ // refused by the wallet, and then another list: the refused one is looked for as always, and counts as what it was
  for (const relayed of [false, true]) { const { w, s, c } = await begun(true); w.hooks.refuse = relayed ? 'after-relay' : 'before'; w.later(true); assert.equal(code(await c.steps(NAME, THREE)), '2/3 wallet-refused true'); w.hooks.refuse = undefined; lands(w.io); w.later(false);
    const next = { reveal: THREE.reveal, claimProceeds: THREE.claimProceeds, claimItem: THREE.claimItem }; const r = await c.steps(NAME, next); assert.equal(code(r), relayed ? '3/3 app-bug false' : 'ok', why(r)); if (!r.ok) assert.ok((await c.steps(NAME, THREE)).ok); oneTwoThree(w, `refused, relayed ${relayed}`); s.stop(); }
}
{ // a record from before the names: a list as long as it was goes on by place, as it did; another one does not
  const strip = async (s: StartSession) => { const { at, run } = await saved(s), bare = ({ step: _, ...x }: any) => x; await rawVault(s.vault).forContract(at).set(RECORD, { ...run, done: run.done.map(bare), going: run.going.map(bare) }); };
  { const { w, s, c } = await begun(); await strip(s); const r = await c.steps(NAME, THREE); assert.ok(r.ok, why(r)); oneTwoThree(w, 'as long as it was'); assert.deepEqual((await saved(s)).run.done.map((x: any) => x.step), [undefined, 'claimItem', 'claimProceeds']); s.stop(); }
  { const { w, s, c } = await begun(); await strip(s); const r = await c.steps(NAME, { ...THREE, more: THREE.reveal }); assert.equal(code(r), '2/3 app-bug false'); assert.deepEqual(w.a.times(), [1, 0, 0]); assert.match((r as any).error.message, /done already: \(step 1\) \(of 3\)/); s.stop(); }
}
ok('I191: known by name: another order, a step more, less or in the middle goes on when it begins with what is done; else nothing is called, and the error names what is done; a call of the old list is waited for first; a record without names goes on by place when the list is as long as it was');

// ---- 4. refused by the wallet and pressed again with other arguments: not passed before it had the time to show up (I190)
const slow = { timing: { ...SHORT, refusedSettleMs: 700, waitMs: 1_000 } };
for (const plain of [false, true]) {
  { // relayed all the same, and in a block while the next press waits
    const w = new World(plain, true), { s, c } = await w.page(true, slow); w.hooks.refuse = 'after-relay'; assert.equal(code(await c.steps(NAME, SALTED)), '1/3 wallet-refused true'); w.hooks.refuse = undefined;
    setTimeout(() => { lands(w.io); w.later(false); }, 250); let r = await c.steps(NAME, SALTED); if (!r.ok) { assert.equal(r.sendAgain, true, why(r)); r = await c.steps(NAME, SALTED); } assert.ok(r.ok, why(r)); lands(w.io); await rest(); oneTwoThree(w, `plain ${plain}: relayed`); assert.deepEqual((await s.recover()).map((x) => x.advice.code), [], 'and nobody is told of it once more'); s.stop();
  }
  { // it never went: the next press goes once that time is over, and not before
    const w = new World(plain), { s, c } = await w.page(true, slow); w.hooks.refuse = 'before'; assert.equal(code(await c.steps(NAME, SALTED)), '1/3 wallet-refused true'); w.hooks.refuse = undefined; const t = performance.now(); let went = 0; w.hooks.beforeSubmit = () => { went ||= performance.now() - t; };
    const r = await c.steps(NAME, SALTED); assert.ok(r.ok, why(r)); assert.ok(went > 500 && went < 1_500, `plain ${plain}: after ${Math.round(went)} ms`); oneTwoThree(w, 'never went'); s.stop();
  }
}
{ // the chain gives no answer: not sent, and it can be pressed again. Stopped while it waits: not sent, nothing left behind
  const w = new World(true), { s, c } = await w.page(true, { timing: { ...slow.timing, refusedSettleMs: 60 } }); w.hooks.refuse = 'before'; await c.steps(NAME, SALTED); w.hooks.refuse = undefined;
  w.hooks.asked = () => { edit(w.io, (x) => { x.offline = true; }); }; const r = await c.steps(NAME, SALTED); w.hooks.asked = undefined; edit(w.io, (x) => { x.offline = false; });
  assert.ok(!r.ok && r.status === 'not-sent' && r.sendAgain, why(r)); assert.deepEqual(w.a.times(), [0, 0, 0]); const next = await c.steps(NAME, SALTED); assert.ok(next.ok, why(next)); oneTwoThree(w, 'no answer from the chain'); s.stop();
  { // an indexer that has just lost its history: "not there" says nothing
    const x = new World(true), real = chainOf(x.io); let lost = false; const { s, c } = await x.page(true, { timing: { ...slow.timing, refusedSettleMs: 60 }, chain: { ...real, observe: async (ids: string[]) => { const a = await real.observe(ids); return lost ? { ...a, pruned: true } : a; } } as any });
    x.hooks.refuse = 'before'; await c.steps(NAME, SALTED); x.hooks.refuse = undefined; x.hooks.asked = () => { lost = true; }; const r = await c.steps(NAME, SALTED); assert.ok(!r.ok && r.status === 'not-sent' && r.sendAgain, why(r)); assert.deepEqual(x.a.times(), [0, 0, 0]); s.stop();
  }
  const v = new World(true), p = await v.page(true, { timing: { ...slow.timing, refusedSettleMs: 60_000, stallMs: 20 } }); v.hooks.refuse = 'before'; await p.c.steps(NAME, SALTED); v.hooks.refuse = undefined; v.rows.length = 0; const run = p.c.steps(NAME, SALTED);
  await until(() => v.rows.some((x) => x.cancel), 'it waits, and says so'); await v.rows.find((x) => x.cancel)!.cancel!(); const q = await run; assert.equal(code(q), '1/3 cancelled true'); await rest(); assert.equal(Object.keys(v.io.read().landed).length + Object.keys(v.io.read().mempool).length, 0); p.s.stop();
}
ok('I190: a step the wallet refused, pressed again with other arguments: held until it had its time to show up, with and without private state; landed: that is the step, done once; no answer from the chain, or stopped meanwhile: nothing goes');

// ---- 5. only the record of the steps knows of a call (the journal is gone): "it can never land" is said as the guard says it
{
  const lost = async () => { const w = new World(false, true), { s, c } = await w.page(true); assert.equal(code(await c.steps(NAME, THREE)), '1/3 checking false'); s.stop(); w.d.journal.m.clear(); return w; }, made = (w: World) => w.a.made.size;
  // in a block, and nothing of it applied: the very same bytes can still land until their time is over
  const w = await lost(); for (const id of w.a.made.keys()) statuses.set(id, 'FailEntirely'); lands(w.io); w.later(false); const { s, c } = await w.again(), r = await c.steps(NAME, THREE); assert.equal(code(r), '1/3 checking false', why(r)); assert.equal(made(w), 1);
  expire(w.io); const next = await c.steps(NAME, THREE); assert.ok(next.ok, why(next)); statuses.clear(); s.stop();
  // an indexer that has lost its history says "not there" of everything
  const v = await lost(); expire(v.io); v.later(false); const real = chainOf(v.io), p = await v.again({ chain: { ...real, observe: async (ids: string[]) => ({ ...await real.observe(ids), pruned: true }) } } as any), q = await p.c.steps(NAME, THREE); assert.equal(q.ok, false); assert.equal((q as any).error.name, 'StepsOpenError', why(q)); assert.equal(made(v), 1); p.s.stop();
}
ok('I188: a call only the record knows of: in a block with nothing applied, or an indexer without its history: not called again on that');

// ---- 6. the same work gone on with on another device, by another version of the app: it counts when it begins with what is done here (I191)
{
  const stop = async () => { throw new Error('stop'); }, first = { ...THREE, claimItem: stop };
  for (const plain of [false, true]) for (const [what, there, landed] of [['one step more', { ...THREE, thanks: THREE.reveal }, [2, 1, 1]], ['one step less', { reveal: THREE.reveal, claimItem: THREE.claimItem }, [1, 1, 0]]] as const) {
    const w = new Together(), s = await w.open(), pass = await w.p.ready(s), c = await inRoom(s, { fresh: true, plain }); await assert.rejects(c.steps(NAME, first)); let on = false;
    w.d.life.on = (x) => { if (x === 'store put' && on) { w.d.life.dead = true; throw new Error('killed'); } }; await rest(30); on = true; await c.steps(NAME, THREE); assert.ok(w.d.life.dead); s.stop(); await rest(30); // (the second step is begun here, and never went)
    const b = await w.other(pass); assert.ok(b.r.ok); const r = await (await inRoom(b.s, { plain })).steps(NAME, there); assert.ok(r.ok, why(r)); assert.deepEqual(w.a.times(), landed);
    const a = await w.again(), back = await a.takeOver(); assert.ok(back.ok, `${what}, plain ${plain}: ${back.advice.code}`); const x = await (await inRoom(a, { plain })).steps(NAME, there); assert.ok(x.ok, why(x)); assert.deepEqual(w.a.times(), landed, `${what}: nothing is done again`); a.stop(); b.s.stop();
  }
}
ok('I191: the device that is behind takes over what a newer version of the app did on the other one, with a step more or less: nothing is done again');
console.log(`steps.same unit: ${passed} ok`);
