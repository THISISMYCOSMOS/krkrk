// Two devices "parted" only when each has something the other one lacks (INVARIANTS I398-I401, docs/fixes/t-fix.md). Found by test/stress/chaos.ts (test/stress/found.json F30-F32).      node test/parted.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { edit, sent } from './deploy.fixture.ts';
import type { Hooks } from './start.fixture.ts';
import { NAME, THREE, Together, pay, record, room, said, SPEC, type Opened } from './together.fixture.ts';
import { QUICK, after, wait } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [], test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const going = async (s: Opened): Promise<unknown[]> => ((await record(s, '(steps)')) as any)?.going ?? [];

/** A first device with a code and a state, whose steps have no private state; stopped(): it presses them, and another device takes the envelope over before the call goes. */
async function pair() {
  const w = new Together(); w.more = QUICK; const hooks: Hooks = { bytes: true }, a = await w.open(undefined, { hooks }), code = await w.p.ready(a); await room(a, { fresh: true }); await wait(40);
  const press = async (s: Opened) => said(await after(async () => (await room(s, { plain: true })).steps(NAME, THREE)) as any), b = await w.other(code, { hooks: { bytes: true } }); assert.ok(b.r.ok); assert.ok((await a.takeOver()).ok); await wait(100);
  const stopped = async () => { let go!: () => void; hooks.balance = new Promise<void>((r) => { go = r; }); setTimeout(async () => { await b.s.takeOver(); hooks.balance = undefined; go(); }, 200); const r = await press(a); assert.match(r, /^1: not-sent changed-elsewhere/); };
  return { w, a, b: b.s, press, stopped };
}

test('I398 a step that was stopped right before it went is in no later envelope: the other device is not told of a request that can never land, and nobody is asked which side goes on', async () => {
  const { w, a, b, press, stopped } = await pair();
  for (let i = 0; i < 3; i++) { await stopped(); assert.deepEqual(await going(a), [], 'its record knows at once that it never went'); const t = await a.takeOver(); assert.ok(t.ok, t.advice.text); await wait(100); }
  const t = await b.takeOver(); assert.ok(t.ok, t.advice.code); assert.deepEqual(await going(b), []); await wait(100); assert.equal(sent(w.io).length, 0);
  assert.equal(await press(b), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); a.stop(); b.stop();
});
test('I398 the page died before that was written: the next look at the steps writes it', async () => {
  const { w, a, b, press } = await pair(); w.d.life.on = (x) => { if (x === 'store put') { w.d.life.dead = true; throw new Error('killed'); } }; void press(a).catch(() => {}); await wait(3_000); a.stop(); assert.ok(w.d.life.dead);
  const a2 = await w.again({ hooks: { bytes: true } }); await a2.recover(); await wait(100); assert.deepEqual(await going(a2), []); assert.equal(sent(w.io).length, 0); assert.equal(await press(a2), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); a2.stop(); b.stop();
});
test('I398 the store took the envelope with the step and its answer was lost: whichever device goes on, the step goes in once', async () => {
  for (const first of ['b', 'a', 'both'] as const) {
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const hooks: Hooks = { bytes: true }, a = await w.open(undefined, { hooks }), code = await w.p.ready(a), { shelf } = w.p; await room(a, { fresh: true }); await wait(40);
    const press = async (s: Opened) => said(await after(async () => (await room(s, { plain: true })).steps(NAME, THREE)) as any); let go!: () => void, text: [string, any][] = []; hooks.balance = new Promise<void>((r) => { go = r; }); setTimeout(() => { shelf.mode = 'lost answers'; hooks.balance = undefined; go(); }, 200);
    assert.match(await press(a), /^1: not-sent backup-first/); text = [...shelf.data]; shelf.mode = 'up'; await wait(1_000); const now = [...shelf.data];
    // the other device restores what was there before, and that is what it has when it writes
    shelf.data.clear(); for (const [k, v] of text) shelf.data.set(k, v); const b = (await w.other(code, { hooks: { bytes: true } })).s; assert.equal((await going(b)).length, 1, 'it may have gone, as far as that envelope says'); if (first === 'a') { shelf.data.clear(); for (const [k, v] of now) shelf.data.set(k, v); }
    if (first === 'both') await Promise.all([press(a), press(b)]); else await press(first === 'a' ? a : b); for (let i = 0; i < 3; i++) for (const s of [a, b]) { await s.takeOver(); await wait(100); await press(s); }
    assert.equal(sent(w.io).length, 1, `${first} first: it went twice`); w.lands(); await wait(300); for (let i = 0; i < 4 && await press(b) !== 'ok'; i++) await b.takeOver(); assert.deepEqual(w.a.times(), [1, 1, 1], first); a.stop(); b.stop();
  }
});
test('I399 a step that the wallet refused is known to both devices, and one of them went on: the other one has nothing that is not there, and nobody is asked', async () => {
  for (const plain of [true, false]) {
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60, refusedSettleMs: 0 } }; const hooks: Hooks = { bytes: true, refuse: 'before' }, a = await w.open(undefined, { hooks }), code = await w.p.ready(a); await room(a, { fresh: true }); await wait(40);
    const press = async (s: Opened) => said(await after(async () => (await room(s, { plain })).steps(NAME, THREE)) as any); assert.equal(await press(a), '1: refused wallet-refused again'); await wait(200); hooks.refuse = undefined;
    const b = (await w.other(code, { hooks: { bytes: true } })).s; assert.ok((await a.takeOver()).ok); await wait(100); let go!: () => void, theirs = ''; hooks.balance = new Promise<void>((r) => { go = r; }); setTimeout(async () => { await b.takeOver(); theirs = await press(b); hooks.balance = undefined; go(); }, 200);
    assert.match(await press(a), /^1: not-sent changed-elsewhere/, `plain ${plain}`); assert.match(theirs, /^1: waiting/); const t = await a.takeOver(); assert.ok(t.ok, `plain ${plain}: ${t.advice.code}`);
    w.lands(); await wait(300); for (let i = 0; i < 4 && await press(a) !== 'ok'; i++) await a.takeOver(); assert.deepEqual(w.a.times(), [1, 1, 1], `plain ${plain}`); a.stop(); b.stop();
  }
});
test('I400 each of two devices has a call for the same step that may have gone: however often the person presses and takes over, the step goes in once', async () => {
  const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const hooks: Hooks = { bytes: true }, a = await w.open(undefined, { hooks }), code = await w.p.ready(a), { shelf } = w.p; await room(a, { fresh: true }); await wait(40);
  const press = async (s: Opened) => said(await after(async () => (await room(s, { plain: true })).steps(NAME, THREE)) as any), put = (l: [string, any][]) => { shelf.data.clear(); for (const [k, v] of l) shelf.data.set(k, v); };
  let go!: () => void; hooks.balance = new Promise<void>((r) => { go = r; }); setTimeout(() => { shelf.mode = 'lost answers'; hooks.balance = undefined; go(); }, 200); assert.match(await press(a), /^1: not-sent backup-first/); const text = [...shelf.data]; shelf.mode = 'up'; await wait(1_000); const now = [...shelf.data];
  put(text); const b = (await w.other(code, { hooks: { bytes: true } })).s; await wait(200); assert.equal((await going(b)).length, 1); put(now); assert.match(await press(a), /^1: waiting/); assert.equal(sent(w.io).length, 1); await wait(200);
  for (let i = 0; i < 4; i++) { const t = await b.takeOver(); await wait(100); const r = await press(b); assert.equal(sent(w.io).length, 1, `it went twice: ${t.advice.code}, ${r}`); }
  w.lands(); await wait(300); let r = ''; for (let i = 0; i < 8 && r !== 'ok'; i++) { await b.takeOver(); if (i === 4) edit(w.io, (x) => { x.mempool = {}; x.chainTime += 7_200_000; }); r = await press(b); await wait(100); } assert.equal(r, 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); a.stop(); b.stop();
});
test('I401 a request of this device is saved here, and the app wrote the state since; another device took the envelope in which it was under way: this device has it all, and nobody is asked', async () => {
  const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const a = await w.open(undefined, { hooks: { bytes: true } }), code = await w.p.ready(a), ca = await room(a, { fresh: true }); await wait(40);
  assert.match(said(await ca.callTx.reveal(9n) as any), /^waiting/); await wait(100); const b = (await w.other(code, { hooks: { bytes: true } })); assert.ok(b.r.ok); b.s.stop(); w.lands(); await a.recover(); await wait(100);
  const at = a.vault.forContract(SPEC.contractAddress), id = SPEC.privateStateId!, x: any = await at.get(id); assert.equal(x.votes, 1); await at.set(id, { ...x, note: 'mine' }); const t = await a.takeOver(); assert.ok(t.ok, t.advice.code); assert.equal((await at.get(id) as any).note, 'mine'); a.stop();
});
/** One payment, pressed on two devices that did not know of one another; the wallet of the first refused its transaction. */
async function twoPay() {
  const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const ways: any = {}, a = await w.open(undefined, { ways }), code = await w.p.ready(a); await room(a, { fresh: true }); await wait(100); const { data } = w.p.shelf, put = (l: [string, any][]) => { data.clear(); for (const [k, v] of l) data.set(k, v); };
  const o = await w.other(code, { ways: {} }), b = o.s; assert.ok(o.r.ok); await wait(200); const before = [...data], press = async (s: Opened) => said(await after(() => pay(s)) as any);
  assert.match(await press(b), /^waiting/); await wait(200); const theirs = [...data]; put(before); assert.ok((await a.takeOver()).ok); await wait(100);
  ways.submit = 'refused'; assert.match(await press(a), /^refused/); ways.submit = undefined; await wait(200); put(theirs);
  return { w, a, b, press, back: () => put(theirs) };
}
test('I404 two devices each made a transaction for the same payment: nobody is asked for a side, nothing goes while the other one can land, and it is paid once', async () => {
  const { w, a, b, press } = await twoPay(), t = await a.takeOver(); assert.ok(t.ok, t.advice.code); const n = w.d.handed.length;
  for (let i = 0; i < 3; i++) { assert.equal(await press(a), 'waiting previous-call-open'); await wait(100); } assert.equal(w.d.handed.length, n, 'it went beside the other one');
  w.lands(); await wait(300); assert.match(await press(a), /^already-done/); assert.equal(w.bob(), 5n, 'paid twice'); a.stop(); b.stop();
});
test('I404 the other one can never land any more: this device pays, once', async () => {
  const { w, a, b, press } = await twoPay(); assert.ok((await a.takeOver()).ok); assert.equal(await press(a), 'waiting previous-call-open');
  edit(w.io, (x) => { x.mempool = {}; x.chainTime += 7_200_000; }); w.later(false); let r = ''; for (let i = 0; i < 4 && r !== 'ok'; i++) { r = await press(a); await wait(100); } assert.equal(r, 'ok'); assert.equal(w.bob(), 5n); a.stop(); b.stop();
});
test('I399, I404 the other device saw its transaction for that payment land: this one, which knew of it, takes that over and nobody is asked', async () => {
  const { w, a, b, press, back } = await twoPay(); assert.ok((await a.takeOver()).ok); await wait(200); back(); w.lands(); await b.recover(); await wait(300); assert.ok((await record(b, '(payment)') as any).done, 'it saw it'); const t = await a.takeOver(); assert.ok(t.ok, t.advice.code);
  assert.ok((await record(a, '(payment)') as any).done); assert.match(await press(a), /^already-done/); assert.equal(w.bob(), 5n); a.stop(); b.stop();
});

let failed = 0; for (const [name, fn] of tests) if (!process.argv[2] || name.includes(process.argv[2])) try { await fn(); console.log(`ok ${name}`); } catch (e: any) { failed++; console.log(`RED ${name}: ${String(e?.stack ?? e).slice(0, 700)}`); }
console.log(`parted unit: ${failed ? `${failed} RED` : 'all ok'}`); process.exit(failed ? 1 : 0);
