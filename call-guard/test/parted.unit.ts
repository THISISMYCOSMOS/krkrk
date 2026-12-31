// Two devices "parted" only when each has something the other one lacks (INVARIANTS I398-I401, docs/fixes/t-fix.md). Found by test/stress/chaos.ts (test/stress/found.json F30-F32).      node test/parted.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { edit, sent } from './deploy.fixture.ts';
import type { Hooks } from './start.fixture.ts';
import { NAME, THREE, Together, pay, record, room, said, SPEC, type Opened } from './together.fixture.ts';
import { apart, inPart } from './stress/sides.ts';
import { createSteps } from '../start/steps.ts';
import { createTransfers } from '../start/transfer.ts';
import { addsNothing, further, nothingSince, onlyConverted } from '../portable/relation.ts';
import { judged } from '../portable/import.ts';
import { QUICK, after, wait } from './backup-first.fixture.ts';
import { ACTS, World, block as blockOf, codeOf, rawVault } from './situations.fixture.ts';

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
/** Both devices made the first step before they knew of one another. The one of a went and got lost on its way (as far as anybody knows it can still land), the one of b is on its way. */
async function twoSteps() {
  const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const hooks: Hooks = { bytes: true }, a = await w.open(undefined, { hooks }), code = await w.p.ready(a); await room(a, { fresh: true }); await wait(100); const { data } = w.p.shelf, put = (l: [string, any][]) => { data.clear(); for (const [k, v] of l) data.set(k, v); };
  const o = await w.other(code, { hooks: { bytes: true } }), b = o.s; assert.ok(o.r.ok); await wait(200); const before = [...data], press = async (s: Opened) => said(await after(async () => (await room(s, { plain: true })).steps(NAME, THREE)) as any);
  assert.match(await press(b), /^1: waiting/); await wait(200); const theirs = [...data]; put(before); assert.ok((await a.takeOver()).ok); await wait(100); assert.match(await press(a), /^1: waiting/); await wait(200);
  return { w, a, b, press, theirs: () => put(theirs) };
}
test('I421 two devices each made a call for the same step: nobody is asked for a side, the record here knows of both, and nothing goes while either can land', async () => {
  const { w, a, b, press, theirs } = await twoSteps(); theirs(); const n = sent(w.io).length, t = await a.takeOver(); assert.ok(t.ok, t.advice.code); assert.equal((await going(a)).length, 2, 'it knows of both');
  for (let i = 0; i < 3; i++) { assert.match(await press(a), /^1: waiting previous-call-open/); await wait(100); } assert.equal(sent(w.io).length, n, 'a third one went');
  edit(w.io, (x) => { x.mempool = {}; x.chainTime += 7_200_000; }); w.later(false); let r = ''; for (let i = 0; i < 8 && r !== 'ok'; i++) { r = await press(a); await wait(100); } assert.equal(r, 'ok', 'both are over'); assert.deepEqual(w.a.times(), [1, 1, 1]); a.stop(); b.stop();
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
test('I746 the transaction of this device can never land, and the one of the other device still can: the row does not say to pay again; both over: it does', async () => {
  const { w, a, b } = await twoPay(); assert.ok((await a.takeOver()).ok); await wait(200); const p = await record(a, '(payment)') as any, ids: string[] = p.going.txIds; assert.equal(p.also?.length, 1);
  await rawVault(a.vault).update((await rawVault(a.vault).list()).entries.find((e: any) => e.privateStateId === '(payment)')!.contractAddress as any, '(payment)', (x: any) => ({ ...x, also: x.also.map((y: any) => ({ ...y, ttl: y.ttl + 86_400_000 })) }));
  edit(w.io, (x) => { for (const id of ids) delete (x.mempool as any)[id]; x.chainTime += 7_200_000; }); w.later(true); const rows = async () => { let l = (await a.recover()).filter((r) => r.payment); for (let i = 0; i < 5 && !l.some((r) => r.outcome === 'dropped'); i++) { await wait(200); l = (await a.recover()).filter((r) => r.payment); } return l; };
  const [r] = await rows(); assert.equal(r?.outcome, 'dropped'); assert.equal(r.advice.code, 'checking', r.advice.text); assert.match(r.advice.text, /다른 기기|Another device/); const [again] = await rows(); assert.equal(again.advice.code, 'checking', 'told once more, from what is kept');
  edit(w.io, (x) => { x.mempool = {}; x.chainTime += 2 * 86_400_000; }); await wait(200); const [end] = await rows(); assert.equal(end.advice.code, 'did-not-land'); a.stop(); b.stop();
});
test('I791 while the one of the other device can still land, the press and the row say one thing, until when; from then on a press goes', async () => {
  const { w, a, b, press } = await twoPay(); assert.ok((await a.takeOver()).ok); assert.equal(await press(a), 'waiting previous-call-open'); const p = await record(a, '(payment)') as any; assert.equal(p.also?.length, 1);
  const r = await after(() => pay(a)) as any, [row] = (await a.recover()).filter((x) => x.payment), left = Math.ceil((p.also[0].ttl - w.io.read().chainTime) / 60_000);
  const minutes = (t: string) => Number(/(\d+)분쯤 뒤\(\d\d:\d\d\)|in about (\d+) minutes \(at \d\d:\d\d\)/.exec(t)?.slice(1).find((x) => x) ?? NaN); assert.equal(row.outcome, 'pending', 'its own can land too'); assert.equal(row.advice.code, 'checking', row.advice.text);
  for (const t of [r.advice.text, row.advice.text]) { assert.match(t, /다른 기기|Another device/); assert.ok(Math.abs(minutes(t) - left) <= 3, `${minutes(t)}, not about ${left}: ${t}`); }
  edit(w.io, (x) => { x.mempool = {}; x.chainTime += minutes(r.advice.text) * 60_000; }); w.later(false); let s = ''; for (let i = 0; i < 4 && s !== 'ok'; i++) { s = await press(a); await wait(100); } assert.equal(s, 'ok'); assert.equal(w.bob(), 5n); a.stop(); b.stop();
});
test('I399, I404 the other device saw its transaction for that payment land: this one, which knew of it, takes that over and nobody is asked', async () => {
  const { w, a, b, press, back } = await twoPay(); assert.ok((await a.takeOver()).ok); await wait(200); back(); w.lands(); await b.recover(); await wait(300); assert.ok((await record(b, '(payment)') as any).done, 'it saw it'); const t = await a.takeOver(); assert.ok(t.ok, t.advice.code);
  assert.ok((await record(a, '(payment)') as any).done); assert.match(await press(a), /^already-done/); assert.equal(w.bob(), 5n); a.stop(); b.stop();
});

/** Two devices with one contract; a writes something of its own there (the app does), and b makes a request that lands. back: a takes its own back again. */
async function apartAt(back: boolean) {
  const w = new Together(); w.more = QUICK; const a = await w.open(undefined, { hooks: { bytes: true } }), code = await w.p.ready(a); await room(a, { fresh: true }); await wait(100); const b = (await w.other(code, { hooks: { bytes: true } })).s; assert.ok((await a.takeOver()).ok); await wait(100);
  const at = SPEC.contractAddress, id = SPEC.privateStateId!, get = async (s: Opened) => (await s.vault.forContract(at).get(id)) as any; await b.takeOver(); assert.equal(said(await (await room(b)).callTx.reveal(9n) as any), 'ok'); await wait(100);
  const was = await get(a); await a.vault.forContract(at).set(id, { ...was, note: 'mine' }); if (back) await a.vault.forContract(at).set(id, was); /* (what undoChange() does; it needs a second copy, which this device has not) */ return { a, b, get };
}
test('I411 what the app wrote here was taken back: this device has nothing of its own, the other one went on, and nobody is asked', async () => {
  const { a, b, get } = await apartAt(true), t = await a.takeOver(); assert.ok(t.ok, t.advice.code); assert.deepEqual(await get(a), await get(b)); assert.equal((await get(a)).votes, 1); a.stop(); b.stop();
});
test('I411 what the app wrote here is still here: a person is asked, and either answer keeps both', async () => {
  for (const pick of ['here', 'backup'] as const) { const { a, b, get } = await apartAt(false), t = await a.takeOver(); assert.equal(t.advice.code, 'backup-parted'); assert.equal((await get(a)).note, 'mine');
    const r: any = pick === 'here' ? await a.setUpBackup() : await a.takeOver(); assert.ok(r.ok, r.advice.code); const kept = Object.values((await record(a, 'closed') as any ?? (await (a.vault as any).record('closed')))?.by ?? {}).flat().map((x: any) => x.value); const [now, aside] = [await get(a), kept[0] as any]; assert.deepEqual([now.note, now.votes], pick === 'here' ? ['mine', 0] : [undefined, 1]); assert.deepEqual([aside.note, aside.votes], pick === 'here' ? [undefined, 1] : ['mine', 0]); a.stop(); b.stop(); }
});
test('I411, I412 the rule by itself: when one of two has nothing of its own, and when nobody can know', () => {
  const h = (c: string) => c.repeat(64), by = (c: string, id: string) => `${c.repeat(22)} ${id}`, m = (lineage: string, l: [string, string][], from?: [string, number]): any => { const [last, ...past] = l.map(([c, id], i) => ({ n: i + 1, c, id })).reverse(); return { root: 'r', lineage, generation: last.n, stateHash: h(last.c), by: by(last.c, last.id), past: past.map((x) => `${x.n} ${by(x.c, x.id)}`), ancestry: from ? [{ lineage: from[0], generation: from[1] }] : [] }; };
  const both = (x: any, y: any) => [further(x, y), further(y, x)], on = m('B', [['a', ''], ['b', 'q1']], ['A', 1]), one: [string, string][] = [['a', '']];
  assert.deepEqual(both(m('A', [...one, ['c', 'app x'], ['a', 'app y']]), on), ['newer', 'older'], 'taken back'); assert.deepEqual(both(m('A', [...one, ['c', 'version 0 1']]), on), ['newer', 'older'], 'only the version'); assert.deepEqual(both(m('A', [...one, ['c', 'app x'], ['a', 'app y'], ['d', 'version 0 1']]), on), ['newer', 'older'], 'both');
  assert.deepEqual(both(m('A', [...one, ['c', 'x']]), on), [null, null], 'it has something'); assert.deepEqual(both(m('A', [...one, ['a', 'x']]), on), [null, null], 'a request that left the data as it was'); assert.deepEqual(both(m('A', [...one, ['b', 'x']]), m('B', [...one, ['b', 'q1'], ['c', 'q2']], ['A', 1])), [null, null], 'two requests that came to one value (I167)');
  assert.deepEqual(both(m('A', [...one, ['c', 'app x'], ['a', 'app y']]), m('B', [...one, ['d', 'app x'], ['a', 'app y']], ['A', 1])), ['older', 'older'], 'neither has anything: each stays as it is (I418)'); const far = m('A', [...one, ['c', 'app x'], ['a', 'app y']]); far.past = far.past.slice(0, 1); far.past[0] = `1 ${by('a', '')}`; assert.equal(further(far, on), null, 'a step is not known');
  const same: [string, string][] = [...one, ['b', 'q1'], ['c', 'q2']]; assert.deepEqual(both(m('A', [...same, ['d', 'version 0 1']]), m('B', [...same, ['e', 'q3']], ['A', 1])), ['newer', 'older'], 'the last step both went through is where they parted');
  const was = m('A', [...one, ['b', 'q1']]), conv = m('A', [...one, ['b', 'q1'], ['c', 'version 0 1']]); assert.equal(onlyConverted(conv, was), true); assert.equal(onlyConverted(m('A', [...one, ['b', 'q1'], ['c', 'q2']]), was), false); assert.equal(onlyConverted(was, was), false);
  return Promise.resolve();
});
test('I427 the rule by itself: a value that a press only prepared (patchState) and that never went is nothing of its own, where the rest was taken back; what a request did is', () => {
  const h = (c: string) => c.repeat(64), m = (lineage: string, l: [string, string][], from?: number): any => { const all = l.map(([c, id], i) => ({ n: i + 1, by: `${c.repeat(22)} ${id}` })).reverse(), [last, ...past] = all; return { root: 'r', lineage, generation: last.n, stateHash: h(l.at(-1)![0]), by: last.by, past: past.map((x) => `${x.n} ${x.by}`), ancestry: from === undefined ? [] : [{ lineage: 'A', generation: from }] }; };
  const b = m('B', [['a', ''], ['p', 'patch q9']], 1); assert.equal(addsNothing(m('A', [['a', ''], ['n', 'app x'], ['a', 'app y'], ['p', 'patch q9']]), b), true);
  assert.equal(addsNothing(m('A', [['a', ''], ['n', 'q1'], ['p', 'patch q9']]), b), false, 'it did not come back'); assert.equal(addsNothing(m('A', [['a', ''], ['n', 'app x'], ['a', 'app y'], ['p', 'q3']]), b), false, 'a request made it'); assert.equal(addsNothing(m('A', [['a', ''], ['n', 'app x'], ['a', 'app y'], ['z', 'patch q8']]), b), false, 'another value');
  const far = m('A', [['a', ''], ['n', 'app x'], ['a', 'app y'], ['p', 'patch q9']]); far.past = []; assert.equal(addsNothing(far, b), false, 'the steps are not known'); assert.equal(judged(m('A', [['a', ''], ['n', 'app x'], ['a', 'app y'], ['p', 'patch q9']]), b, true, { id: 'q9', nextHash: h('q'), nextPrivateState: {} }), 'same', 'so the request of the backup is taken'); return Promise.resolve();
});
test('I426 the judge: a request that landed and cannot come into a value the app changed meanwhile is something the other side has; where the value stayed, it is nothing', () => {
  const at = 'aa me', tx = { labels: ['claim(w)'], who: '1', at: 'aa', height: 3, status: 'SUCCESS' }, w: any = { chain: { txs: new Map([['t1', tx]]), live: () => false, landed: () => [tx], now: () => 0 }, presses: [] };
  const side = (note: string, leads: boolean): any => ({ states: new Map([[at, { log: [], note, secret: 's' }]]), open: new Map([[at, ['t1']]]), leads: new Map(leads ? [[at, ['t1']]] : []), keys: new Map() });
  assert.equal(apart(w, side('n', false), side('', true)).length, 1, 'the note here, the request there'); assert.deepEqual(apart(w, side('', true), side('', true)), []); assert.deepEqual(apart(w, side('', false), side('', true)), [], 'one side has all'); return Promise.resolve();
});
test('I418 the rule by itself: what this device did since the backup was taken back, so the request that the backup carries is all there is', () => {
  const h = (c: string) => c.repeat(64), m = (l: [string, string][]): any => { const all = l.map(([c, id], i) => ({ n: i + 1, by: `${c.repeat(22)} ${id}` })).reverse(), [last, ...past] = all; return { root: 'r', lineage: 'A', generation: last.n, stateHash: h(l.at(-1)![0]), by: last.by, past: past.map((x) => `${x.n} ${x.by}`), ancestry: [] }; };
  const b = m([['a', ''], ['b', 'q1']]), on = (...l: [string, string][]) => m([['a', ''], ['b', 'q1'], ...l]);
  assert.equal(nothingSince(on(['c', 'app x'], ['b', 'app y']), b), true, 'taken back'); assert.equal(nothingSince(on(['c', 'version 0 1'], ['d', 'app x'], ['c', 'app y']), b), true, 'back to the same data in the later shape'); assert.equal(nothingSince(on(['c', 'version 0 1']), b), true, 'only the version (I412)');
  assert.equal(nothingSince(on(['c', 'x']), b), false, 'it has something'); assert.equal(nothingSince(on(['b', 'x']), b), false, 'a request that left the data as it was'); assert.equal(nothingSince(on(['c', 'x'], ['c', 'y']), b), false); assert.equal(nothingSince(b, b), false);
  const far = on(['c', 'app x'], ['b', 'app y']); far.past = far.past.slice(0, 1); assert.equal(nothingSince(far, b), false, 'a step is not known'); return Promise.resolve();
});
test('I418 the backup was made while a request was under way, which landed; what this device did since was taken back: nobody is asked, and it has the request', async () => {
  for (const back of [true, false]) {
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const a = await w.open(undefined, { hooks: { bytes: true } }), code = await w.p.ready(a); await room(a, { fresh: true }); await wait(100); const b = (await w.other(code, { hooks: { bytes: true } })).s; assert.ok((await a.takeOver()).ok); await wait(100); await b.takeOver();
    assert.match(said(await (await room(b)).callTx.reveal(9n) as any), /^waiting/); await wait(200); b.stop(); w.lands(); await wait(50);
    const at = a.vault.forContract(SPEC.contractAddress), id = SPEC.privateStateId!, was: any = await at.get(id); await at.set(id, { ...was, note: 'mine' }); if (back) await at.set(id, was);
    const t = await a.takeOver(); await a.recover(); await wait(100); if (back) { assert.ok(t.ok, t.advice.code); assert.equal((await at.get(id) as any).votes, 1); } else { assert.equal(t.advice.code, 'backup-parted'); assert.equal((await at.get(id) as any).note, 'mine'); } a.stop();
  }
});
/** The points of a device by hand: each value with the request (or the write of the app) that led to it. from: the lineage and the point it left. */
const pointOf = (lineage: string, l: [string, string][], from?: [string, number]): any => { const all = l.map(([c, id], i) => ({ n: i + 1, by: `${c.repeat(22)} ${id}` })).reverse(), [last, ...past] = all; return { root: 'r', lineage, generation: last.n, stateHash: l.at(-1)![0].repeat(64), by: last.by, past: past.map((x) => `${x.n} ${x.by}`), ancestry: from ? [{ lineage: from[0], generation: from[1] }] : [] }; };
test('I445 the rule by itself: a request that both saved is one step, whatever its number on each; anything else that a device did still counts', () => {
  const both = (x: any, y: any) => [further(x, y), further(y, x)], on = pointOf('A', [['a', ''], ['n', 'app x'], ['a', 'app y'], ['b', 'q1'], ['c', 'q2']]), m = (...l: [string, string][]) => pointOf('B', [['a', ''], ...l], ['A', 1]);
  assert.deepEqual(both(m(['b', 'q1']), on), ['newer', 'older'], 'the other one wrote something and took it back before that request'); assert.deepEqual(both(m(['b', 'q1'], ['n', 'app z'], ['b', 'app w']), on), ['newer', 'older'], 'and this one after it'); assert.deepEqual(both(m(['b', 'q1'], ['c', 'q2'], ['d', 'q3']), on), ['older', 'newer'], 'two of them, and one more here');
  assert.deepEqual(both(m(['b', 'q9']), on), [null, null], 'the same value by another request (I167)'); assert.deepEqual(both(m(['b', 'q1'], ['n', 'app z']), on), [null, null], 'a note is still here'); assert.deepEqual(both(m(['a', 'q8'], ['b', 'q1']), on), [null, null], 'a request of its own before it, which left the value as it was');
  assert.deepEqual(both(m(['d', 'q7'], ['e', 'q6'], ['a', 'q8'], ['b', 'q1']), on), [null, null], 'some of its own before it, which brought the value back'); assert.deepEqual(both(m(['n', 'app z'], ['b', 'q1']), on), [null, null], 'a note that was not taken back before it');
  const far = m(['n', 'app z'], ['a', 'app w'], ['n', 'app v'], ['a', 'app u'], ['b', 'q1']); assert.deepEqual(both(far, on), ['newer', 'older']); far.past = far.past.slice(0, 1); assert.deepEqual(both(far, on), [null, null], 'a step before it is not known'); assert.equal(addsNothing(on, on), false); return Promise.resolve();
});
test('I771 the rule by itself: a value that presses here only prepared, and that the other one had too before a request of its own, is nothing this device alone has; anything else is asked about', () => {
  const both = (x: any, y: any) => [further(x, y), further(y, x)], x = (...l: [string, string][]) => pointOf('A', [['a', ''], ...l]), y = (...l: [string, string][]) => pointOf('B', [['a', ''], ...l], ['A', 1]), on = y(['c', 'patch a'], ['b', 'patch c'], ['d', 'q1']);
  assert.deepEqual(both(x(['b', 'patch a']), on), ['newer', 'older']); assert.deepEqual(both(x(['e', 'patch a'], ['b', 'patch e']), on), ['newer', 'older'], 'by two presses');
  assert.deepEqual(both(x(['e', 'patch a']), on), [null, null], 'another value'); assert.deepEqual(both(x(['b', 'app z']), on), [null, null], 'the app wrote it'); assert.deepEqual(both(x(['e', 'q7'], ['b', 'patch e']), on), [null, null], 'a request of its own before it');
  assert.deepEqual(both(x(['b', 'patch a']), y(['c', 'patch a'], ['b', 'patch c'], ['e', 'patch b'])), [null, null], 'both only prepared something: which wish was the later one nobody knows'); const far = x(['e', 'patch a'], ['b', 'patch e']); far.past = far.past.slice(0, 1); assert.deepEqual(both(far, on), [null, null], 'a step is not known');
  assert.equal(addsNothing(x(['b', 'patch a']), y(['c', 'patch a'], ['b', 'patch c'])), true, 'the backup carries a request made on that very value'); assert.equal(addsNothing(x(['b', 'q7']), y(['c', 'patch a'], ['b', 'patch c'])), false, 'a request made it here'); return Promise.resolve();
});
test('I446 the rule by itself: only what the app wrote can be taken back; a request that left the value as it was, or two that brought it back, are something this device did', () => {
  const on = pointOf('B', [['a', ''], ['b', 'q1']], ['A', 1]), b = pointOf('A', [['a', '']]), m = (...l: [string, string][]) => pointOf('A', [['a', ''], ...l]);
  for (const [l, back] of [[[['n', 'app x'], ['a', 'app y']], true], [[['a', 'app x']], true], [[['n', 'app x'], ['a', 'app y'], ['a', 'q5']], false], [[['c', 'q5'], ['a', 'q6']], false], [[['c', 'q5'], ['a', 'app y']], false], [[['n', 'app x'], ['a', '']], false]] as [[string, string][], boolean][]) { assert.equal(further(m(...l), on), back ? 'newer' : null, `${l}`); assert.equal(nothingSince(m(...l), b), back, `since: ${l}`); }
  return Promise.resolve();
});
test('I472 the rule by itself: a request that removed the private state is a step of this device, as any other request; only what the app removed itself can be taken back', () => {
  const on = pointOf('B', [['a', ''], ['b', 'q1']], ['A', 1]), m = (id: string): any => { const x = pointOf('A', [['a', ''], ['z', id], ['a', 'app y']]); return { ...x, past: x.past.map((p: string) => p.replace('z'.repeat(22), 'absent')) }; };
  assert.equal(further(m('app x'), on), 'newer'); assert.equal(further(m(''), on), 'newer', 'nobody is named: what the app did, as before'); assert.equal(further(m('q7'), on), null, 'the request of this device is counted as nothing'); assert.equal(nothingSince(m('q7'), pointOf('A', [['a', '']])), false); return Promise.resolve();
});
for (const what of ['removes the state (I472)', 'is settled by resolve({ set }) (I473)'] as const) test(`I472 I473 a request that ${what}: the step is that of the request, so that the old value written back later by the app is not "nothing happened here"`, async () => {
  const a = ACTS[0], w = new World(), p = await w.page(undefined, { opts: { lang: 'en' } }); w.code = await w.p.ready(p.s); await a.prep(w, p, true); const at = SPEC.contractAddress, id = SPEC.privateStateId!, states = p.s.vault.forContract(at as any) as any, old = await states.get(id), first = (await p.s.vault.meta(at, id))!; let of = '';
  if (what.startsWith('removes')) { p.f.nextState = () => null as any; const r = await a.press(w, p, 1); assert.ok(r.ok); assert.equal(await states.get(id), null); }
  else {
    edit(w.io, (x) => { x.landOnSubmit = false; }); assert.equal(codeOf(await a.press(w, p, 1)), 'waiting checking'); await rawVault(p.s.vault).update(at, id, (x: any) => ({ ...x, note: 'mine' })); blockOf(w.io); assert.match(codeOf(await a.press(w, p, 1)), /landed-but-changed/);
    const r: any = (await p.s.guard.reconcile()).find((x) => x.outcome === 'conflict'); of = r.entry.id; await p.s.guard.resolve(r.key, { set: { ...old, merged: 1 } }, { id: of, storedHash: r.storedHash }); assert.equal((await states.get(id)).merged, 1);
  }
  const by = (await p.s.vault.meta(at, id))!.by!; assert.ok(!/ app /.test(by), `written down as what the app wrote: ${by}`); if (of) assert.ok(by.endsWith(` ${of}`), by);
  await p.s.vault.update(at, id, () => old); const now = (await p.s.vault.meta(at, id))!;
  assert.equal(now.stateHash, first.stateHash, 'the old value is back'); assert.equal(nothingSince(now as any, first as any), false); w.stop();
});
test('I445 a took something back before its request, and b had taken that request over without it: then a goes on, and b is not asked for a side; with a note of its own it is', async () => {
  for (const [mine, going] of [[false, false], [true, false], [false, true], [true, true]]) { // going: the next request of a is still under way when b takes the envelope over: the data of the two is equal
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const a = await w.open(undefined, { hooks: { bytes: true } }), code = await w.p.ready(a), ca = await room(a, { fresh: true }); await wait(100); const b = (await w.other(code, { hooks: { bytes: true } })).s; assert.ok((await a.takeOver()).ok); await wait(100);
    const at = SPEC.contractAddress, id = SPEC.privateStateId!, va = a.vault.forContract(at), vb = b.vault.forContract(at), was: any = await va.get(id); await va.set(id, { ...was, note: 'x' }); await va.set(id, was);
    assert.match(said(await ca.callTx.reveal(1n) as any), /^waiting/); await wait(200); assert.ok((await b.takeOver()).ok); w.lands(); await a.recover(); await b.recover(); await wait(200); w.later(false); const n = async (s: Opened) => ((await s.vault.meta(at, id)) as any).generation; assert.notEqual(await n(a), await n(b), 'the same request has two numbers'); assert.equal((await vb.get(id) as any).votes, 1);
    await a.takeOver(); { const t = await b.takeOver(); assert.ok(t.ok, t.advice.code); await wait(200); assert.doesNotMatch(t.advice.text, /두 번 들어간|went through twice/, 'nobody says that it may have gone in twice (I384)'); }
    await a.takeOver(); w.later(going); assert.match(said(await ca.callTx.reveal(2n) as any), going ? /^waiting/ : /^ok/); await wait(200); if (mine) await vb.set(id, { ...(await vb.get(id) as any), note: 'mine' });
    if (going && mine) w.lands(); const t = await b.takeOver(); assert.equal(t.advice.code, mine ? 'backup-parted' : 'restored', `going ${going}`); if (going && !mine) { w.lands(); await b.recover(); await wait(200); } assert.deepEqual([(await vb.get(id) as any).votes, (await vb.get(id) as any).note], mine ? [1, 'mine'] : [2, was.note]); a.stop(); b.stop();
  }
});
test('I413 a request that the wallet refused, that another press went past, and that landed all the same is that request on every device: its step has its id', async () => {
  const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const hooks: Hooks = { bytes: true, refuse: 'after-relay' }, a = await w.open(undefined, { hooks }), code = await w.p.ready(a), ca = await room(a, { fresh: true }); await wait(40);
  assert.match(said(await ca.callTx.reveal(1n) as any), /^refused/); const id = (await a.guard.pending()).entries[0].id; await wait(100); hooks.refuse = undefined; const b = (await w.other(code, { hooks: { bytes: true } })).s; assert.ok((await a.takeOver()).ok); await wait(100);
  let go!: () => void; hooks.balance = new Promise<void>((r) => { go = r; }); setTimeout(async () => { await b.takeOver(); hooks.balance = undefined; go(); }, 200); assert.match(said(await ca.callTx.reveal(2n) as any), /changed-elsewhere/); assert.ok((await a.guard.pending()).entries.every((e) => e.key.includes('.r.')), 'it is beside the slot');
  w.lands(); await a.recover(); await wait(200); const m = await a.vault.meta(SPEC.contractAddress, SPEC.privateStateId!) as any; assert.ok(m.by?.endsWith(` ${id}`), `${m.by} is not ${id}`); a.stop(); b.stop();
});
test('I436 a refused request landed beside the one after it, and its person said OK to that here: a backup from before that, which another device took over, has nothing else, and nobody is asked; without the OK it is still beside the slot, and is told there', async () => {
  for (const ok of [true, false]) {
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const hooks: Hooks = { bytes: true, refuse: 'after-relay', nextState: (cur) => ({ ...cur, votes: cur.votes + 1, note: 'one' }) }, a = await w.open(undefined, { hooks }), code = await w.p.ready(a), ca = await room(a, { fresh: true }); await wait(40);
    assert.match(said(await ca.callTx.reveal(1n) as any), /^refused/); hooks.refuse = undefined; hooks.nextState = (cur) => ({ ...cur, votes: cur.votes + 1, note: 'two' }); assert.match(said(await ca.callTx.reveal(2n) as any), /^waiting/); await wait(200); const b = (await w.other(code, { hooks: { bytes: true } })).s; await wait(100); b.stop(); w.lands();
    const row = (await a.recover()).find((r) => r.advice.code === 'double-landing')!; assert.ok(row, 'both landed'); if (ok) await row.acknowledge!(); await wait(100); const at = a.vault.forContract(SPEC.contractAddress), was = await at.get(SPEC.privateStateId!);
    const t = await a.takeOver(); assert.ok(t.ok || (!ok && t.advice.code === 'previous-call-open'), t.advice.code); assert.deepEqual(await at.get(SPEC.privateStateId!), was); a.stop();
  }
});
test('I437 the judge: two requests that landed on one value, and one side has the result of one of them: the other side can come to either, so the two are apart; with one of them, or one that did not land, they are not', () => {
  const at = 'aa me', tx = (l: string, status?: string) => ({ labels: [l], who: '1', at: 'aa', ttl: 1e15, handed: [0], ...(status ? { height: 3, status } : {}) });
  for (const [ids, second, n] of [[['t1', 't2'], 'SUCCESS', 1], [['t1'], 'SUCCESS', 0], [['t1', 't2'], undefined, 0]] as const) {
    const txs = new Map([['t1', tx('a', 'SUCCESS')], ['t2', tx('b', second)]]), w: any = { chain: { txs, live: () => false, landed: (f: any) => [...txs.values()].filter((t: any) => t.height !== undefined && f(t)), now: () => 0 }, presses: [] };
    const side = (log: string[], open: readonly string[]): any => ({ states: new Map([[at, { log, note: '', secret: 's' }]]), open: new Map([[at, [...open]]]), leads: new Map([[at, [...open]]]), keys: new Map() });
    assert.equal(apart(w, side(['a'], []), side([], ids)).length, n, `${ids} ${second}`);
  }
  return Promise.resolve();
});

test('I700 another tab wrote the record of these steps, or of this payment, while the backup was read: it takes the other device\'s in all the same, or has it already; one that is done by something else is still asked about', async () => {
  const run = (done: string[], going: string[]): any => ({ v: 1, name: 's', contractAddress: 'aa', of: 3, at: 't', told: 0, done: done.map((id) => ({ id, txId: `x${id}` })), going: going.map((id) => ({ id, txIds: [`x${id}`], ttl: 1 })) });
  const pay = (id: string, also: string[] = [], done?: string): any => ({ v: 1, paymentId: 'p', at: 't', outputs: [{ kind: 'unshielded', type: 't', value: 5n, recipient: 'r' }], ...(done ? { done } : { going: { id, txIds: [`x${id}`], ttl: 1, tx: '00', era: 'v9' } }), ...(also.length ? { also: also.map((x) => ({ id: x, txIds: [`x${x}`], ttl: 1, era: 'v9' })) } : {}) });
  const over = (make: (d: any) => any) => async (read: any, now: any, there: any) => { let is = now; const vault = { scope: {}, update: async (_a: string, _i: string, f: (p: any) => any) => (is = await f(is)), checkNetwork: async () => {} }, d = { name: 'n', vault, ctx: { lang: 'en' }, chain: { observe: async () => ({ found: null, time: new Date(0) }) }, ttlMarginMs: 0, entries: async () => [], timing: {}, providers: {} }; return [await make(d).both('aa', read, there), is] as const; };
  const steps = over((d) => createSteps(d)), pays = over((d) => createTransfers(d)), ids = (r: any) => r.going.map((g: any) => g.id).sort();
  for (const [now, want] of [[['a'], ['a', 'b']], [['a', 'b'], ['a', 'b']], [['a', 'c'], ['a', 'b', 'c']]] as const) { const [ok, is] = await steps(run([], ['a']), run([], [...now]), run([], ['b'])); assert.ok(ok, `${now}`); assert.deepEqual(ids(is), want); }
  { const [ok, is] = await steps(run([], ['a']), run(['b'], []), run([], ['b'])); assert.ok(ok, 'the step is done by the very call of the backup'); assert.equal(is.done.length, 1); }
  { const [ok, is] = await steps(run([], ['a']), run(['a'], []), run([], ['b'])); assert.ok(!ok, 'done by another call: I422'); assert.deepEqual(is, run(['a'], [])); }
  { const [ok, is] = await pays(pay('a'), pay('a', ['c']), pay('b')); assert.ok(ok); assert.deepEqual(is.also.map((x: any) => x.id), ['c', 'b']); }
  { const [ok, is] = await pays(pay('a'), pay('a', ['b']), pay('b')); assert.ok(ok); assert.deepEqual(is.also.map((x: any) => x.id), ['b'], 'not twice'); }
  { const [ok] = await pays(pay('a'), pay('', [], 'xb'), pay('b')); assert.ok(ok, 'paid by the very transaction of the backup'); } { const [ok] = await pays(pay('a'), pay('', [], 'xa'), pay('b')); assert.ok(!ok, 'paid by another one'); }
});
test('I703 the judge: a question about a request of the backup that landed in part has a reason; about one that landed whole, or did nothing, or that this device has too, it has none', () => {
  const at = 'aa me'; for (const [status, mine, yes] of [['PARTIAL_SUCCESS', [], true], ['PARTIAL_SUCCESS', ['t'], false], ['SUCCESS', [], false], ['FAILURE', [], false], [undefined, [], false]] as const) {
    const w: any = { chain: { txs: new Map([['t', { labels: ['a'], status }]]) } }, side = (open: readonly string[]): any => ({ states: new Map([[at, { log: [] }]]), open: new Map([[at, [...open]]]), leads: new Map([[at, [...open]]]), keys: new Map() });
    assert.equal(inPart(w, side(mine), side(['t'])) !== undefined, yes, `${status} ${mine}`);
  }
  return Promise.resolve();
});
test('I882 an old file of a device that had only begun to make a step, while a call of this device for that step is on its way: the file brings nothing, and nobody is asked; a call that went from there is still a side', async () => {
  const run = (going: any[], done: any[] = []): any => ({ v: 1, name: 's', contractAddress: 'aa', privateStateId: 'me', of: 3, at: 't', told: 0, done, going }), went = (id: string, step = 'a') => ({ id, step, txIds: [`x${id}`], ttl: 1 }), only = (id: string, step = 'a') => ({ id, step });
  const steps = createSteps({ name: 'n', vault: { scope: {}, checkNetwork: async () => {} }, ctx: { lang: 'en' }, chain: { observe: async () => ({ found: null, time: new Date(0) }) }, ttlMarginMs: 0, entries: async () => [], timing: {}, providers: {} } as any);
  assert.equal(await steps.keeps(run([went('a')]), run([only('b')])), true); assert.equal(await steps.keeps(run([went('a')]), run([went('b')])), false, 'it went: both can land');
  assert.equal(await steps.keeps(run([only('a')]), run([only('b')])), false, 'nothing went here either: not said by this rule'); assert.equal(await steps.keeps(run([went('a', 'other')]), run([only('b')])), false, 'another step');
});

let failed = 0; for (const [name, fn] of tests) if (!process.argv[2] || name.includes(process.argv[2])) try { await fn(); console.log(`ok ${name}`); } catch (e: any) { failed++; console.log(`RED ${name}: ${String(e?.stack ?? e).slice(0, 700)}`); }
console.log(`parted unit: ${failed ? `${failed} RED` : 'all ok'}`); process.exit(failed ? 1 : 0);
