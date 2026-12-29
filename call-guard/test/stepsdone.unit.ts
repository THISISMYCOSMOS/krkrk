// steps() says "done" only when every one of the steps is (INVARIANTS I391-I394, docs/fixes/r-dev.md). Found by test/stress/chaos.ts (test/stress/found.json F25-F27).      node test/stepsdone.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { edit, sent } from './deploy.fixture.ts';
import type { Hooks } from './start.fixture.ts';
import { NAME, THREE, Together, room, said } from './together.fixture.ts';
import { QUICK, after, until, wait } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [], test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };

test('I391 a page that let go of a step\'s call which had not gone hears of its transaction from the backup: it is that step, and the steps go on after it', async () => {
  for (const plain of [true, false]) {
    const w = new Together(); w.more = QUICK; const hooks: Hooks = {}, a = await w.open(undefined, { hooks }), code = await w.p.ready(a), ca = await room(a, { fresh: true, plain }); await wait(40);
    let go!: () => void; w.d.life.on = (x) => { if (x === 'hand over') { w.d.life.on = undefined; hooks.balance = new Promise<void>((r) => { go = r; }); } }; const first = ca.steps(NAME, THREE); await until('the second one is made', () => !!go && sent(w.io).length === 1); await wait(300);
    const b = await w.other(code); assert.ok(b.r.ok, b.r.advice.text); await b.s.recover(); // (it has the record with a call that has no transaction yet)
    go(); assert.match(said(await first as any), /^2: not-sent changed-elsewhere/); const back = await a.takeOver(); assert.ok(back.ok, back.advice.text); // (its own record says which transaction that call was)
    await wait(300); a.stop(); assert.equal(sent(w.io).length, 1);
    const t = await b.s.takeOver(); assert.ok(t.ok, t.advice.text); const r = await after(async () => (await room(b.s, { plain })).steps(NAME, THREE)); assert.equal(said(r as any), 'ok', `plain ${plain}`); assert.deepEqual(w.a.times(), [1, 1, 1]); b.s.stop();
  }
});
test('I392 a request that is the same as the next step, of other work, had landed and nobody was told: that is no word that these steps are done', async () => {
  for (const plain of [true, false]) {
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const a = await w.open(), ca = await room(a, { fresh: true, plain }); await w.p.ready(a);
    assert.equal(said(await ca.steps('other', THREE)), '1: waiting checking'); w.lands(); const r: any = await ca.steps(NAME, THREE); assert.equal(said(r), '1: not-sent steps-left again', r.advice.text); assert.match(r.advice.text, /0 of 3 steps/); assert.deepEqual(w.a.times(), [1, 0, 0]);
    assert.equal(said(await ca.steps(NAME, THREE)), 'ok'); assert.deepEqual(w.a.times(), [2, 1, 1]); assert.equal(said(await ca.steps('other', THREE)), 'ok'); assert.deepEqual(w.a.times(), [2, 2, 2], 'and the other work goes on from its own first step'); a.stop();
  }
});

test('I392 this step\'s own call, that the wallet said it refused, lands while the step is made anew: the step is done by it, and the same press goes on', async () => {
  for (const plain of [true, false]) {
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, refusedSettleMs: 0 } }; const hooks: Hooks = { refuse: 'after-relay' }, a = await w.open(undefined, { hooks }), ca = await room(a, { fresh: true, plain }); await w.p.ready(a);
    assert.equal(said(await ca.steps(NAME, THREE)), '1: refused wallet-refused again'); hooks.refuse = undefined; await wait(100); let on = false; Object.defineProperty(hooks, 'balance', { get: () => { if (!on) { on = true; w.lands(); } return undefined; } });
    const r: any = await after(() => ca.steps(NAME, THREE)); assert.ok(on, 'it was made anew'); assert.equal(said(r), 'ok', `plain ${plain}: ${r.advice?.text}`); assert.deepEqual(w.a.times(), [1, 1, 1]); a.stop();
  }
});
test('I372 the page dies when the last step is written down as done and the guard\'s mark of its call is still there: the next request of another button is not told of an earlier one that nobody pressed', async () => {
  for (const plain of [true, false]) {
    const w = new Together(); w.more = QUICK; const a = await w.open(), ca = await room(a, { fresh: true, plain }); await w.p.ready(a); let n = 0; w.d.life.on = (x) => { if (x === 'calls remove' && ++n === 3) { w.d.life.dead = true; throw new Error('killed'); } }; void ca.steps(NAME, THREE).catch(() => {}); await until('it is dead', () => w.d.life.dead); a.stop(); assert.deepEqual(w.a.times(), [1, 1, 1]);
    const t = await w.again(); await wait(50); const r: any = await after(async () => (await room(t, { plain })).callTx.reveal(9n)); assert.ok(r.ok, r.advice?.text); assert.equal(r.earlier, undefined, `plain ${plain}: ${r.earlier?.advice.text}`); assert.deepEqual(w.a.times(), [2, 1, 1]); t.stop();
  }
});
test('I461 the network under this device\'s data was made anew while a step was under way: that is said, and not "the network cannot be reached, it goes on by itself"', async () => {
  for (const plain of [true, false]) {
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const a = await w.open(), ca = await room(a, { fresh: true, plain }); await w.p.ready(a); assert.equal(said(await ca.steps(NAME, THREE)), '1: waiting checking'); w.d.journal.m.clear(); await wait(50);
    const n = sent(w.io).length; edit(w.io, (x) => { x.offline = true; }); assert.match(said(await ca.steps(NAME, THREE)), /^1: waiting offline$/, 'the chain is away: that is said as before'); edit(w.io, (x) => { x.offline = false; x.genesis = 'f'.repeat(64); });
    const r: any = await ca.steps(NAME, THREE); assert.equal(said(r), '1: not-sent store-other-network', `plain ${plain}: ${r.advice.text}`); await a.recover(); assert.equal(sent(w.io).length, n); a.stop();
  }
});
test('I442 this device cannot read its journal at this moment: "checking", and not "the network is away"; nothing is sent, and it goes on once it can be read', async () => {
  const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const a = await w.open(), ca = await room(a, { fresh: true, plain: true }); await w.p.ready(a); assert.equal(said(await ca.steps(NAME, THREE)), '1: waiting checking');
  const j = w.d.journal, list = j.list.bind(j), n = sent(w.io).length; j.list = async () => { const l = await list(); return { entries: [], unreadable: l.entries.map((e) => ({ key: e.key, error: 'EIO', retry: true as const })) }; };
  const r: any = await ca.steps(NAME, THREE); assert.equal(said(r), '1: waiting checking', r.advice.text); assert.equal(sent(w.io).length, n); j.list = list; w.lands(); assert.equal(said(await ca.steps(NAME, THREE)), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); a.stop();
});
test('I394 the wallet refused a step, and each of two devices made it anew without the other one: once the chain says that none of them can land, nobody is asked which side goes on; while one still can, it is asked where there is a private state, and without one both are known here (I421)', async () => {
  for (const plain of [true, false]) for (const refuse of ['before', undefined] as const) for (const late of [true, false]) {
    const w = new Together(), what = `plain ${plain}, ${refuse ?? 'taken'}, late ${late}`; w.opts = { strict: false }; w.more = { timing: { ...QUICK.timing, waitMs: 60, refusedSettleMs: 0 } }; const hooks: Hooks = {}, a = await w.open(undefined, { hooks }), code = await w.p.ready(a), ca = await room(a, { fresh: true, plain }); await wait(40);
    const press = async (s: typeof a) => said(await after(async () => (await room(s, { plain })).steps(NAME, THREE)) as any), { data } = w.p.shelf, put = (l: [string, any][]) => { data.clear(); for (const [k, v] of l) data.set(k, v); };
    w.later(); hooks.refuse = 'before'; assert.equal(said(await after(() => ca.steps(NAME, THREE)) as any), '1: refused wallet-refused again'); await wait(200); hooks.refuse = refuse;
    const b = await w.other(code, { hooks: { refuse } }); assert.ok(b.r.ok); await wait(200); const before = [...data]; await press(b.s); await wait(200); const theirs = [...data];
    put(before); assert.ok((await a.takeOver()).ok, what); await press(a); await wait(200); put(theirs); // (a store that shows each device the other one's envelope late)
    if (late) edit(w.io, (x) => { x.mempool = {}; x.chainTime += 7_200_000; }); const t = await a.takeOver(); assert.equal(t.ok, late || plain, `${what}: ${t.advice.code}`);
    if (late) { hooks.refuse = undefined; w.later(false); assert.equal(await press(a), 'ok', what); assert.deepEqual(w.a.times(), [1, 1, 1], what); } a.stop(); b.s.stop();
  }
});

let failed = 0; for (const [name, fn] of tests) if (!process.argv[2] || name.includes(process.argv[2])) try { await fn(); console.log(`ok ${name}`); } catch (e: any) { failed++; console.log(`RED ${name}: ${String(e?.stack ?? e).slice(0, 700)}`); }
console.log(`stepsdone unit: ${failed ? `${failed} RED` : 'all ok'}`); process.exit(failed ? 1 : 0);
