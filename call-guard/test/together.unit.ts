// The features of 0.2.0 together, with backup: 'first' (I160-I166 with I171-I173, I180-I189): a payment, steps, adopted data, a deployment and a key change whose
// envelope has to be in its place before the wallet has the bytes. What is asked every time: did anything go that was in no envelope, did anybody get a thing
// twice, and does a sentence say more than what happened? Scene by scene, then the process killed before every one of its writes with the device lost after it.
//   node test/together.unit.ts [<n> | <from>-<to>]   (some of the scenes; npm test runs the last two, which cut at every write, in processes of their own)
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ADVICE_CODES } from '../start/advice.ts';
import { NEXT_KEY } from '../start/authority.ts';
import { PAYMENT } from '../start/transfer.ts';
import { STEPS as RECORD } from '../start/steps.ts';
import type { Recovery } from '../start/index.ts';
import { Contracts, nameOf } from './authority.fixture.ts';
import type { Ways } from './transfer.fixture.ts';
import { after, QUICK, Shelf, until, wait } from './backup-first.fixture.ts';
import { SPEC as DEPLOY, sent } from './deploy.fixture.ts';
import { cutAt, POINTS } from './steps.fixture.ts';
import { NAME, ORDER, Paper, SPEC, STEPS, THREE, Together, Windows, each, edit, out, pay, record, room, said, type Opened } from './together.fixture.ts';

let passed = 0, at = 0; const [from, to = from] = (process.argv[2] ?? '1-99').split('-').map(Number);
const scene = async (f: () => Promise<string>) => { at++; if (at < from || at > to) return; const t = performance.now(), m = await f(); passed++; console.log(`ok ${m} (${((performance.now() - t) / 1000).toFixed(1)} s)`); };
const plain = (r: any) => { assert.ok(ADVICE_CODES.includes(r.advice.code)); assert.ok(r.advice.text.length > 10 && !/[\n{}]/.test(r.advice.text), r.advice.text); return r; };
const HOUR = 3_600_000, down = ['silent', 'error', 'junk'] as const, STOPPED = 'not-sent backup-first again', ELSEWHERE = 'not-sent changed-elsewhere again';
const about = (rs: readonly Recovery[]) => rs.filter((r) => r.payment || r.steps).map((r) => `${r.outcome} ${r.advice.code}`);

// ---- 1. a payment waits for the backup, and the envelope that is there when it goes is worth something on another device
await scene(async () => {
  for (const paper of [false, true]) for (const lands of [true, false]) {
    const w = new Together({ paper, later: true }); w.more = { timing: { waitMs: 60 } }; const s = await w.open(), r = plain(await pay(s)); assert.equal(said(r), STOPPED); assert.deepEqual([w.d.asked, w.d.pays.m.size, await record(s, PAYMENT)], [0, 0, null], 'the wallet was not asked, and nothing of it is kept');
    assert.equal(typeof r.setUp, 'function'); await wait(2); assert.equal(s.needs.length, 1); r.setUp(); assert.equal(s.needs.length, 2); assert.equal(s.needs[1].advice.text, r.advice.text);
    const code = await w.p.ready(s); assert.equal(said(await pay(s)), 'waiting checking again'); assert.equal(w.went.length, 1); const [{ text, id }] = w.went; assert.ok(text, 'an envelope was there'); s.stop(); if (lands) w.lands(); else edit(w.io, (x) => { x.mempool = {}; });
    // this device is lost, and what is there is what was there at the hand-over
    if (!paper) w.p.shelf.data.set([...w.p.shelf.data.keys()][0], { text, version: 'then' }); const { s: b, d, r: back } = await w.other(code, { text: paper ? text : undefined }); assert.ok(back.ok, back.advice.text); assert.deepEqual(about(b.rows).at(-1), lands ? 'stored saved' : 'pending checking'); w.later(false);
    const x: any = await pay(b); if (lands) { assert.equal(said(x), 'already-done saved'); assert.deepEqual([x.txId, d.handed], [id, []]); } else { assert.equal(said(x), 'ok'); assert.deepEqual([x.txId, d.handed], [id, [id]], 'the very same bytes'); }
    assert.deepEqual([w.bob(), d.asked], [5n, 0]); assert.equal(said(await pay(b)), 'already-done saved'); b.stop();
  }
  return 'a payment without a backup: stopped before the wallet is asked, with setUp; with a store or a file the envelope at the hand-over holds it: another device says already-done, or sends the very same bytes';
});

// ---- 2. the envelope cannot be written
await scene(async () => {
  for (const mode of down) for (const presses of [1, 2]) {
    const w = new Together(); w.more = QUICK; if (presses === 1) w.opts = { strict: false }; // (a payment waits either way)
    const s = await w.open(); await w.p.ready(s); w.p.shelf.mode = mode; const nothing = async (x: Opened, when: string) => { await wait(15); assert.deepEqual(x.told(), [], when); assert.deepEqual((await w.d.pays.list()).entries.length, 0, when); assert.deepEqual(about(await x.recover()), [], when); };
    // down before the press: the wallet is not even asked. Down while its window is open (or: up at the look, and taking nothing): one transaction was made
    assert.equal(said(await pay(s)), STOPPED); assert.deepEqual([w.d.asked, w.d.handed.length], [0, 0], mode); await nothing(s, `${mode}: not asked`); w.p.shelf.mode = 'up'; w.d.life.on = (what) => { if (what === 'wallet asked') w.p.shelf.mode = mode; };
    for (let i = 0; i < presses; i++) { const r = plain(await pay(s)); assert.equal(said(r), STOPPED, mode); assert.match(r.advice.text, /was not sent, because the backup could not be saved first/); assert.equal(typeof r.setUp, 'function'); await nothing(s, `${mode}: nothing claims that it went`); }
    assert.deepEqual([w.d.asked, w.d.handed.length], [1, 0], 'one transaction was made, and nobody has it'); assert.ok((await record(s, PAYMENT)).going); s.stop();
    const t = await w.again(); assert.deepEqual(about(t.recovered), [], 'nor after a reload'); await nothing(t, 'reload'); assert.equal((await t.setUpBackup()).ok, false); w.p.shelf.mode = 'up'; assert.ok((await t.setUpBackup()).ok); await nothing(t, 'nor after the backup screen');
    assert.equal(said(await pay(t)), 'ok'); assert.deepEqual([w.d.asked, w.d.handed.length, w.bob()], [1, 1, 5n], 'the same transaction, once'); assert.equal(said(await pay(t)), 'already-done saved'); t.stop();
  }
  { // its time is over before it ever went: said by nobody; the next press makes a new one. And one that came too late: the envelope is there, the payment is not
    const w = new Together(); w.more = QUICK; const s = await w.open(), code = await w.p.ready(s); w.d.life.on = (what) => { if (what === 'wallet asked') w.p.shelf.mode = 'error'; }; assert.equal(said(await pay(s)), STOPPED); w.d.life.on = undefined; edit(w.io, (x) => { x.chainTime += 2 * HOUR; }); assert.deepEqual(about(await s.recover()), []); w.p.shelf.mode = 'up'; assert.equal(said(await pay(s)), 'ok'); assert.deepEqual([w.d.asked, w.d.handed.length, w.bob()], [2, 1, 5n]); s.stop(); void code;
    const v = new Together(); v.more = QUICK; const t = await v.open(), c = await v.p.ready(t); v.d.life.on = (what) => { if (what === 'store put') v.p.shelf.slowMs = 700; }; assert.equal(said(await pay(t)), STOPPED); await until('it arrives', () => !!v.p.shelf.text); v.d.life.on = undefined; v.p.shelf.slowMs = 0; t.stop(); const { s: b, d, r } = await v.other(c); assert.ok(r.ok); assert.equal(v.bob(), 0n); assert.equal(said(await pay(b)), 'ok'); assert.deepEqual([d.asked, v.bob()], [0, 5n]); b.stop();
  }
  return 'its envelope cannot be written (silent, failing, junk): not sent, said so; no row, no journal entry and no recovery says it is on its way, now, after a reload or after the backup screen; pressed again the one transaction goes once';
});

// ---- 3. under way, and the backup got lost
await scene(async () => {
  for (const how of ['forgotten', 'store away', 'elsewhere'] as const) {
    const w = new Together({ later: true }); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const s = await w.open(), code = await w.p.ready(s); assert.equal(said(await pay(s)), 'waiting checking again'); const b = how === 'elsewhere' ? await w.other(code) : undefined;
    if (how === 'forgotten') await s.forgetBackup(); if (how === 'store away') w.p.shelf.mode = 'error';
    assert.equal(said(await pay(s)), 'waiting checking again', `${how}: it goes on`); assert.deepEqual([w.d.asked, new Set(w.d.handed).size, w.d.handed.length], [1, 1, 2], how);
    const other = plain(await pay(s, 'order-1')); assert.equal(said(other), how === 'elsewhere' ? ELSEWHERE : STOPPED); assert.equal(w.d.asked, 1, 'a new one: the wallet is not even asked'); assert.equal(w.d.handed.length, 2);
    // that one never lands: the next press would be a new payment
    edit(w.io, (x) => { x.mempool = {}; x.chainTime += 2 * HOUR; }); const n = w.d.asked; assert.equal(said(await pay(s)), how === 'elsewhere' ? ELSEWHERE : STOPPED, how); assert.equal(w.d.asked - n, 0, `${how}: stopped before the wallet is asked`); assert.equal(w.d.handed.length, 2); s.stop(); b?.s.stop();
  }
  { // steps without private state alike: the one under way is asked after, the next one waits
    const w = new Together(); w.more = { timing: { ...QUICK.timing, waitMs: 60 } }; const s = await w.open(); await w.p.ready(s); const c = await room(s, { plain: true }); w.later(); assert.equal(said(await c.steps(NAME, THREE)), '1: waiting checking'); await s.forgetBackup(); assert.equal(said(await c.steps(NAME, THREE)), '1: waiting checking', 'it is on its way, whatever became of the backup'); w.lands(); assert.equal(said(plain(await c.steps(NAME, THREE))), `2: ${STOPPED}`); assert.deepEqual(w.a.times(), [1, 0, 0]); s.stop();
  }
  return 'a payment that was with the wallet goes on when the backup was deleted, cannot be reached or belongs to another device by now: the same bytes; a new payment, or a new transaction for one that never landed, waits for the backup';
});

// ---- 4. stopped by the person while the envelope is being written
await scene(async () => {
  for (const what of ['payment', 'payment, reloaded', 'call', 'steps'] as const) {
    const w = new Together(), paid = what.startsWith('payment'); w.more = { timing: { stallMs: 10 } }; let s = await w.open(); await w.p.ready(s); const c = await room(s, { fresh: true }); await wait(40); w.p.shelf.slowMs = 250; const n = w.p.shelf.asked, press = (): Promise<any> => (paid ? pay(s) : what === 'call' ? c.callTx.reveal(1n) : c.steps(NAME, THREE));
    const p = press(); await until('the envelope is on its way', () => w.p.shelf.asked > n); let row: Recovery | undefined; await until('a way to stop', () => !!(row = s.rows.findLast((x) => x.cancel))); await row!.cancel!(); const r = plain(await p); assert.equal(said(r).replace(/^1: /, ''), 'not-sent cancelled again', what);
    w.p.shelf.slowMs = 0; await wait(300); assert.equal(sent(w.io).length + w.d.handed.length, 0, `${what}: the envelope came, and nothing goes`); assert.deepEqual([...s.told(), ...about(await s.recover())], [], what); if (what === 'payment, reloaded') { s.stop(); s = await w.again(); assert.deepEqual(about(s.recovered), [], 'nor by the next page'); assert.ok((await s.setUpBackup()).ok); assert.deepEqual(s.told(), [], 'nor by the backup screen'); }
    const again = await press(); assert.equal(said(again), 'ok'); assert.deepEqual(paid ? [w.bob(), w.d.asked, w.d.handed.length] : [w.a.times().join()], paid ? [5n, 1, 1] : [what === 'call' ? '1,0,0' : '1,1,1']); s.stop();
  }
  return 'cancelled while the envelope is being written: a payment, a call, a step are not sent, also when the envelope is there after all; pressed again each goes once';
});

// ---- 5. files the person saves
await scene(async () => {
  const w = new Together(), s = await w.open(undefined, { store: false }); assert.equal(said(await pay(s)), STOPPED); const b = await s.setUpBackup(); assert.ok(b.ok); if (!b.ok) throw 0; assert.equal(b.how, 'file'); assert.equal(said(await pay(s)), STOPPED, 'the code was not asked back'); assert.ok((await s.confirmCode(b.code)).ok);
  assert.equal(said(await pay(s)), 'ok', 'its file is made in the press'); assert.equal(w.p.files.length, 1); assert.equal(w.went[0].text, w.p.files[0]);
  const o = await w.other(b.code, { store: false, text: w.p.files[0] }); assert.ok(o.r.ok); assert.equal(said(await pay(o.s)), 'already-done saved'); assert.equal(w.bob(), 5n); o.s.stop();
  // steps of a contract without private state alike; with private state the file has to hold it first
  const c = await room(s, { plain: true }); assert.equal(said(await c.steps(NAME, THREE)), 'ok'); assert.equal(w.p.files.length, 4, 'one for each step'); const v = await room(s, { fresh: true }); const r = plain(await v.steps('b', THREE)); assert.equal(said(r), `1: ${STOPPED}`); assert.equal(typeof r.setUp, 'function', 'steps give the button too'); assert.match(r.advice.text, /in no backup file yet/); s.stop();
  { // the file window, whose permission ended with the last tab: the press asks for it, and a "no" costs no second transaction
    const v = new Together({ paper: true }), p = v.paper!; v.more = QUICK; const t = await v.open(); await v.p.ready(t); t.stop(); p.permission = 'prompt'; p.onAsk = 'denied'; const u = await v.again(); assert.equal(said(await pay(u)), STOPPED); assert.deepEqual([p.asked, v.d.asked, v.d.handed.length], [1, 0, 0]); p.permission = 'prompt'; p.onAsk = 'granted'; assert.equal(said(await pay(u)), 'ok'); assert.deepEqual([p.asked, v.d.asked, v.d.handed.length, v.bob()], [2, 1, 1, 5n]); u.stop();
  }
  return 'files saved by hand: a payment and each step go once the file that holds them is saved, and that file knows the payment; a file window whose permission ended is asked for by the press of a payment too';
});

// ---- 5b. a call of a step that this device had given up comes back with a backup (I364)
await scene(async () => {
  { // the page died between the envelope and the journal, and this one hears of that transaction again by takeOver()
    const plainly = false, w = new Together(), s = await w.open(), code = await w.p.ready(s), c = await room(s, { fresh: true, plain: plainly }); await wait(40); w.d.life.on = (x) => { if (x === 'calls put submitting') { w.d.life.on = undefined; w.d.life.dead = true; throw new Error('killed'); } }; await c.steps(NAME, THREE); assert.ok(w.d.life.dead); s.stop();
    const b = await w.other(code); assert.ok(b.r.ok); const t = await w.again(), tc = await room(t, { plain: plainly }); assert.equal(said(await pay(b.s)), 'ok'); assert.match(said(await tc.steps(NAME, THREE)), new RegExp(ELSEWHERE)); const back = await t.takeOver(); assert.ok(back.ok, back.advice.code);
    const x: any = await (await room(t, { plain: plainly })).steps(NAME, THREE); assert.equal(said(x), 'ok', `plain ${plainly}`); assert.deepEqual(w.a.times(), [1, 1, 1]); t.stop(); b.s.stop();
  }
  return 'I364: a call of a step that never went from here, and comes back with a backup, is that step: the steps go on after it, and nobody hears that all of them are done';
});

// ---- 6. two devices
await scene(async () => {
  { // the same payment on both, and another one
    for (const same of [true, false]) {
      const w = new Together(), ways: Ways = {}, s = await w.open(undefined, { ways }), code = await w.p.ready(s); await room(s, { fresh: true }); await until('there', () => w.puts > 0); await wait(30); let b!: Awaited<ReturnType<Together['other']>>;
      // the other device takes over and pays while the wallet of this one asks: its transaction is made, and never sent
      w.d.life.on = (what) => { if (what === 'wallet asked') { w.d.life.on = undefined; ways.window = (async () => { b = await w.other(code, { ways: {} }); assert.ok(b.r.ok, b.r.advice.text); assert.equal(said(await pay(b.s, same ? ORDER : 'theirs')), 'ok'); })(); } };
      const r = plain(await pay(s)); assert.equal(said(r), ELSEWHERE); assert.equal(typeof r.setUp, 'function'); assert.equal(w.d.handed.length, 0); await wait(10); assert.deepEqual(s.told(), []); assert.equal(said(await pay(s)), ELSEWHERE); assert.equal(w.d.asked, 1, 'the wallet is not asked again');
      const back = await s.takeOver(); assert.ok(back.ok, `${back.advice.code}: what was never sent does not make two histories`); assert.ok(back.report!.rows.every((x) => !('verify' in x)), 'and the report holds nothing of what was compared'); await wait(10); assert.deepEqual(s.told().filter((x) => x.startsWith('pending')), [], 'and is not said to be on its way'); assert.equal(said(await pay(s)), same ? 'already-done saved' : 'ok'); assert.deepEqual([w.bob(), w.d.handed.length], same ? [5n, 0] : [10n, 1]);
      assert.equal(said(await pay(b.s, 'third')), ELSEWHERE, 'now the other one is behind'); s.stop(); b.s.stop();
    }
  }
  { // the page died at the wallet, or right after the payment was written down; the other device then paid it
    for (const step of ['wallet asked', 'calls', 'store'] as const) {
      const w = new Together(), s = await w.open(), code = await w.p.ready(s); await room(s, { fresh: true }); await wait(40); let seen = false; w.d.life.on = (x) => { if (x === 'wallet asked') seen = true; if (seen && (x === step || (step === 'calls' && x === 'store put'))) { w.d.life.dead = true; throw new Error('killed'); } }; await pay(s); assert.ok(w.d.life.dead, step); s.stop();
      const b = await w.other(code); assert.equal(said(await pay(b.s)), 'ok'); const t = await w.again(); assert.deepEqual(about(t.recovered), []); const back = await t.takeOver(); assert.ok(back.ok, `${step}: ${back.advice.code}`); assert.equal(said(await pay(t)), 'already-done saved'); assert.equal(w.bob(), 5n); t.stop(); b.s.stop();
    }
  }
  for (const plainly of [false, true]) for (const cut of [false, true]) { // steps: this device did the first, the other one the second
    const w = new Together(), s = await w.open(), code = await w.p.ready(s), c = await room(s, { fresh: true, plain: plainly }), upTo = (n: number) => each((x) => (y) => { if (STEPS.indexOf(x as any) >= n) throw new Error('the app stops here'); return y.callTx[x](7n); });
    await assert.rejects(c.steps(NAME, upTo(1))); if (cut) { let on = false; w.d.life.on = (x) => { if (x === 'store put' && on) { w.d.life.dead = true; throw new Error('killed'); } }; await wait(30); on = true; await c.steps(NAME, THREE); assert.ok(w.d.life.dead); s.stop(); } await wait(30);
    const b = await w.other(code); assert.ok(b.r.ok); const bc = await room(b.s, { plain: plainly }); await assert.rejects(bc.steps(NAME, upTo(2))); assert.deepEqual(w.a.times(), [1, 1, 0]);
    const a = cut ? await w.again() : s, r = plain(await (cut ? await room(a, { plain: plainly }) : c).steps(NAME, THREE)); assert.equal(said(r), `2: ${ELSEWHERE}`, `plain ${plainly}, cut ${cut}`); assert.equal(typeof r.setUp, 'function'); assert.deepEqual(w.a.times(), [1, 1, 0]); a.told();
    const back = await a.takeOver(); assert.ok(back.ok, `${back.advice.code}, plain ${plainly}, cut ${cut}`); assert.ok(a.told().includes('stored steps-left'), 'how far they are, from the other device'); const x: any = await (await room(a, { plain: plainly })).steps(NAME, THREE); assert.equal(said(x), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); assert.deepEqual(x.results.map((y: any) => y.result), STEPS.map((y) => `${y}(7)`)); a.stop(); b.s.stop();
  }
  { // what did go on both sides (strict: false) is still two histories: said, and nothing is taken away
    const w = new Together(); w.opts = { strict: false }; w.more = { timing: { ...QUICK.timing, fileMs: 300 } }; const s = await w.open(), code = await w.p.ready(s), c = await room(s, { fresh: true }); await assert.rejects(c.steps(NAME, { ...THREE, claimItem: async () => { throw new Error('stop'); } })); await wait(40); const b = await w.other(code, { hooks: { nextState: (x: any) => ({ ...x, votes: x.votes + 1, by: 'the other one' }) } }), bc = await room(b.s);
    w.p.shelf.mode = 'silent'; const list = { ...THREE, claimProceeds: async () => { throw new Error('stop'); } }; await assert.rejects(c.steps(NAME, list)); w.p.shelf.mode = 'up'; await assert.rejects(bc.steps(NAME, { ...THREE, claimItem: async () => { throw new Error('stop'); } })); assert.equal(said(await bc.callTx.claimProceeds(1n)), 'ok'); const back = await s.takeOver(); assert.ok(!back.ok); assert.equal(back.advice.code, 'backup-parted'); assert.ok(back.report!.rows.every((x) => !('verify' in x))); assert.equal((await record(s, RECORD)).done.length, 2, 'what is done here stays known'); s.stop(); b.s.stop();
    // steps that went from both, and a payment that went from both (files saved by hand: no place that both write to)
    const v = new Together(); v.opts = { strict: false }; const a = await v.open(undefined, { more: { timing: { ...QUICK.timing, fileMs: 300, waitMs: 60 } } }), vcode = await v.p.ready(a), ac = await room(a, { fresh: true }); await assert.rejects(ac.steps(NAME, { ...THREE, claimItem: async () => { throw new Error('stop'); } })); await wait(40); const o = await v.other(vcode, { more: { timing: { waitMs: 60 } } }), oc = await room(o.s); v.later(); v.p.shelf.mode = 'silent'; const waits: any = await ac.steps(NAME, THREE); assert.equal(said(waits), '2: waiting checking'); assert.equal(waits.backup, 'behind', 'and that no backup knows it'); v.p.shelf.mode = 'up'; assert.equal(said(await oc.steps(NAME, THREE)), '2: waiting checking'); const mine = (await record(a, RECORD)).going[0].id, over = await a.takeOver(); assert.ok(!over.ok); assert.equal((await record(a, RECORD)).going[0].id, mine, 'the one that went from here is looked for on'); a.stop(); o.s.stop();
    for (const ahead of [false, true]) { // without private state nothing but the record can part. ahead: here the second step is done, there it is under way
      const w = new Together(), quick = { more: { timing: { waitMs: 60 } }, store: false }, x = await w.open(undefined, quick), code = await w.p.ready(x), xc = await room(x, { plain: true }); await room(x, { fresh: true }); await assert.rejects(xc.steps(NAME, { ...THREE, claimItem: async () => { throw new Error('stop'); } })); const f = await x.makeBackup(); if (!f.ok) throw f.advice; const y = await w.other(code, { ...quick, text: await f.file.text() }); assert.ok(y.r.ok); const yc = await room(y.s, { plain: true });
      if (ahead) await assert.rejects(xc.steps(NAME, { ...THREE, claimProceeds: async () => { throw new Error('stop'); } })); w.later(); if (!ahead) assert.equal(said(await xc.steps(NAME, THREE)), '2: waiting checking'); assert.equal(said(await after(() => yc.steps(NAME, THREE))), '2: waiting checking'); const g = await y.s.makeBackup(); if (!g.ok) throw g.advice; const was = await record(x, RECORD), r = await x.restoreBackup(g.file, code); assert.equal(r.advice.code, 'backup-parted', `ahead ${ahead}`); const is = await record(x, RECORD); assert.deepEqual([is.done, is.going.map((z: any) => z.id)], [was.done, was.going.map((z: any) => z.id)]); x.stop(); y.s.stop();
    }
    const f = new Together({ later: true }), hand = { store: false, more: { timing: { waitMs: 60 } } }, x = await f.open(undefined, hand), fcode = await f.p.ready(x); await room(x, { fresh: true }); const first = await x.makeBackup(); if (!first.ok) throw 0; const y = await f.other(fcode, { ...hand, text: await first.file.text() }); assert.ok(y.r.ok); for (const z of [x, y.s]) assert.equal(said(await after(() => pay(z))), 'waiting checking again'); const theirs = await y.s.makeBackup(); if (!theirs.ok) throw 0; const id = (await record(x, PAYMENT)).going.id, r = await x.restoreBackup(theirs.file, fcode); assert.ok(r.ok, r.advice.code); const its = await record(x, PAYMENT); assert.deepEqual([its.going.id, its.also?.length], [id, 1], 'I404: nothing to choose: the other one is known here, and nothing goes while it can land'); x.stop(); y.s.stop();
  }
  return 'two devices: the one that was left behind finds out before a payment or a step goes; takeOver() then brings the other one\'s, also where this one had made (or begun) the same thing without sending it; what really went on both stays "parted"';
});

// ---- 7. steps, one write for each request, and what is in it
await scene(async () => {
  const counts: string[] = [];
  for (const plainly of [false, true]) {
    const w = new Together(), s = await w.open(), code = await w.p.ready(s), c = await room(s, { fresh: true, plain: plainly }); await wait(60); const before = w.puts, begun: number[] = []; w.went.length = 0;
    const r = await c.steps(NAME, each((x) => async (y) => { await wait(40); begun.push(w.puts); return y.callTx[x](7n); })); assert.equal(said(r), 'ok'); assert.deepEqual(w.went.map((x, i) => x.puts - begun[i]), [1, 1, 1], 'one envelope between the press and the hand-over'); await wait(60); counts.push(`${w.puts - before}`); assert.ok(w.puts - before <= 6, `${w.puts - before} in all`); s.stop();
    for (const [i, x] of [...w.went].entries()) { // the envelope at each hand-over: which step is under way, and which transaction that is
      const id = [...w.p.shelf.data.keys()][0]; w.p.shelf = new Shelf(); w.p.shelf.data.set(id, { text: x.text, version: `v${i}` }); const b = await w.other(code); assert.ok(b.r.ok, `${b.r.advice.code} ${String(b.r.error)}`); const run = await record(b.s, RECORD); assert.ok(run.done.length + run.going.length > i, `step ${i + 1}`); b.s.told(); const y = await (await room(b.s, { plain: plainly })).steps(NAME, THREE); assert.equal(said(y), 'ok');
      assert.deepEqual(w.a.times(), [[1, 2, 2], [1, 2, 3], [1, 2, 3]][i], `from the envelope of step ${i + 1}: only the steps after it are done (each device does them again: this chain takes whatever comes)`); b.s.stop();
    }
  }
  { const w = new Together(), s = await w.open(); await w.p.ready(s); const n = w.puts; assert.equal(said(await pay(s)), 'ok'); assert.equal(w.went[0].puts - n, 1); await wait(60); assert.ok(w.puts - n <= 2, `${w.puts - n}`); counts.push(`${w.puts - n}`); s.stop(); }
  return `one envelope between a press and its hand-over, for each of three steps and for a payment, with and without private state; it says which step is under way (in all, with what is written after: steps ${counts[0]} and ${counts[1]}, a payment ${counts[2]})`;
});

// ---- 8. steps when the store is away
await scene(async () => {
  for (const [plainly, opts] of [[false, {}], [false, { strict: false }], [true, {}], [true, { strict: false }]] as const) for (const mode of down) {
    const w = new Together(); w.more = QUICK; w.opts = opts; const s = await w.open(); await w.p.ready(s); const c = await room(s, { fresh: true, plain: plainly }); await wait(30); if (!plainly) assert.equal(said(await c.callTx.reveal(0n)), 'ok'); await wait(30); const n = w.a.times()[0]; w.p.shelf.mode = mode;
    const r: any = await c.steps(NAME, THREE); // with private state and strict: false: the contract is in an envelope already, so its later requests go and say so
    if (plainly || !('strict' in opts)) { plain(r); assert.equal(said(r), `1: ${STOPPED}`, mode); assert.deepEqual(w.a.times(), [n, 0, 0]); assert.equal(said(await c.steps(NAME, THREE)), `1: ${STOPPED}`); w.p.shelf.mode = 'up'; assert.equal(said(await c.steps(NAME, THREE)), 'ok'); assert.deepEqual(w.a.times(), [n + 1, 1, 1]); }
    else { assert.equal(said(r), 'ok'); assert.deepEqual(w.a.times(), [n + 1, 1, 1]); await until('it says so', () => s.notices.at(-1) === 'backup-behind'); w.p.shelf.mode = 'up'; await until('and catches up', () => s.notices.at(-1) === null, 4_000); }
    s.stop();
    // stopped, reloaded, and the store back: nothing is taken for a step that is on its way
    if (!plainly) continue; const v = new Together(); v.more = QUICK; const t = await v.open(); await v.p.ready(t); v.p.shelf.mode = mode; const vc = await room(t, { plain: true }); assert.equal(said(await vc.steps(NAME, THREE)), `1: ${STOPPED}`); t.stop(); v.p.shelf.mode = 'up'; const u = await v.again(); assert.deepEqual(about(u.recovered), []); assert.equal(said(await (await room(u, { plain: true })).steps(NAME, THREE)), 'ok'); assert.deepEqual(v.a.times(), [1, 1, 1]); u.stop();
  }
  { // no backup at all: stopped at the press, before anything is built
    const w = new Together(), s = await w.open(), c = await room(s, { plain: true }), calls = () => w.d.life.steps.filter((x) => x.startsWith('calls')).length, n = calls(), r = plain(await c.steps(NAME, THREE)); assert.equal(said(r), `1: ${STOPPED}`); assert.equal(typeof r.setUp, 'function'); assert.equal(calls(), n); s.stop();
  }
  return 'steps while the store does not answer: the first one is not sent and is not taken for one that is on its way; with private state and strict: false they go as any later request does, and the notice says what is missing';
});

// ---- 9. data moved from the store the app used before, then the first call
await scene(async () => {
  const w = new Together(), s = await w.open(), key = { tag: 'schnorr', value: 'ab'.repeat(32) }; let asked = 0; const j = await s.join(SPEC, { adopt: async () => { asked++; return { state: { votes: 41, secret: 'old' }, signingKey: key, journal: null }; } }); assert.ok(j.ok); if (!j.ok) throw 0; await until('the notice', () => s.notices.at(-1) === 'backup-missing');
  const c = j.contract, r = plain(await c.callTx.reveal(1n)); assert.equal(said(r), STOPPED); assert.equal(sent(w.io).length, 0); const code = await w.p.ready(s); assert.equal(said(await c.callTx.reveal(1n)), 'ok'); const [{ text }] = w.went; s.stop();
  w.p.shelf.data.set([...w.p.shelf.data.keys()][0], { text, version: 'then' }); const b = await w.other(code); assert.ok(b.r.ok); const bs: any = await b.s.vault.forContract(SPEC.contractAddress).get(SPEC.privateStateId); assert.deepEqual([bs.votes, bs.secret, asked], [42, 'old', 2], 'asked at the join, and once by the press that went (I344)'); assert.deepEqual(await b.s.vault.getSigningKey(SPEC.contractAddress as any), key); b.s.stop();
  // moved on two devices, each from the old store: one history
  const v = new Together(), adopt = async () => ({ state: { votes: 7, secret: 'x' }, signingKey: key, journal: null }), one = await v.open(), c1 = await one.join(SPEC, { adopt }), vcode = await v.p.ready(one); assert.ok(c1.ok); if (!c1.ok) throw 0; assert.equal(said(await c1.contract.callTx.reveal(1n)), 'ok'); await wait(30); const two = await v.open(new (v.d.constructor as any)(v.bank)); assert.ok((await two.join(SPEC, { adopt })).ok); const back = await two.restoreBackup(null, vcode); assert.ok(back.ok, back.advice.code); assert.equal(((await two.vault.forContract(SPEC.contractAddress).get(SPEC.privateStateId)) as any).votes, 8); one.stop(); two.stop();
  return 'data that was moved in: the first call waits for its backup, and the envelope brings the moved state and signing key to another device; moved on two devices, the backup of the one that went on is newer';
});

// ---- 10. the wallet's one line, with everything in it
await scene(async () => {
  for (const [mode, all5] of [['up', true], ['goes away', true], ['away', true], ['goes away', false], ['away', false]] as const) { // goes away: while the first window is open; all5: every one waits for its envelope, else (strict: false) the call goes
    const w = new Together(); if (!all5) w.opts = { strict: false }; w.more = { timing: { ...QUICK.timing, waitMs: 3_000, fileMs: 3_000 } }; const keys = new Contracts(w.io), signing = { tag: 'schnorr', value: 'fe'.repeat(32) }; keys.at.set(SPEC.contractAddress, { key: nameOf(signing), counter: 0n }); const windows = new Windows();
    const s = await w.open(undefined, { windows, more: { authority: keys.tools() } }); await w.p.ready(s); const c = await room(s, { fresh: true }); await wait(50);
    if (mode !== 'up') { assert.equal(said(await c.callTx.reveal(9n)), 'ok'); await wait(50); } windows.order.length = 0; if (mode === 'away') w.p.shelf.mode = 'error';
    if (mode === 'goes away') { const ask = windows.ask.bind(windows); windows.ask = async (who) => { await ask(who); if (windows.order.length === 1) { await wait(300); w.p.shelf.mode = 'error'; } }; }
    const all = [pay(s), c.callTx.reveal(1n), s.deploy(DEPLOY), s.replaceAuthority({ contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract }), pay(s, 'order-2')] as Promise<any>[], rs = await Promise.all(all); assert.equal(windows.most, 1, `never two windows at once: ${windows.order}`); assert.deepEqual([...windows.order].sort(), mode === 'away' ? (all5 ? [] : ['balance']) : ['balance', 'balance', 'balance', 'payment', 'payment'], mode);
    if (mode === 'up') { rs.forEach((r, i) => assert.ok(r.ok, `${i}: ${said(r)} ${String(r.error)}`)); assert.equal(w.bob(), 10n); }
    else { // the hold of four of them throws, one after the other: the line goes on, and nothing of them went
      for (const i of all5 ? [0, 1, 2, 3, 4] : [0, 2, 3, 4]) assert.equal(said(rs[i]), STOPPED, `${i}`); if (!all5) { assert.ok(rs[1].ok); assert.equal(rs[1].backup, 'behind'); } assert.equal(w.d.handed.length, 0); w.p.shelf.mode = 'up'; for (const f of [() => pay(s), () => s.deploy(DEPLOY), () => s.replaceAuthority({ contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract }), () => pay(s, 'order-2')]) { const r: any = await f(); assert.ok(r.ok, said(r)); } assert.equal(w.bob(), 10n);
    }
    s.stop();
  }
  return 'a payment, a call, a deployment, a key change and another payment pressed at once: one window at a time, all five go; when the store goes away meanwhile all five (strict: false: all but the call) end at their envelope, the line goes on, and each goes when it is pressed again; away before: those open no window';
});

// ---- 11. which sentence comes first: the backup, then the wallet
await scene(async () => {
  for (const what of ['call', 'deploy'] as const) {
    const w = new Together(); let dust = 0n, asked = 0, built = 0; const wallet = { getConnectionStatus: async () => ({ status: 'connected', networkId: 'undeployed' }), getDustBalance: async () => { asked++; return { balance: dust, cap: dust }; } }; const s = await w.open(undefined, { opts: { wallet: wallet as any }, hooks: { nextState: (x: any) => { built++; return { ...x, votes: x.votes + 1 }; } } }), c = await room(s, { fresh: true }), press = (): Promise<any> => (what === 'call' ? c.callTx.reveal(1n) : s.deploy(DEPLOY)), n = w.a.made.size;
    const first = plain(await press()); assert.equal(said(first), STOPPED, `${what}: what the person has to do in any case, asked for while the press is fresh`); assert.equal(asked, 0); assert.ok(first.setUp); await w.p.ready(s); const puts = w.puts;
    const second = plain(await press()); assert.equal(said(second), 'not-sent not-enough-funds again', what); assert.equal(second.setUp, undefined, 'no button for a backup that is there'); assert.deepEqual([built, w.a.made.size - n, w.d.made.length, sent(w.io).length], [0, 0, 0, 0], 'said before the proof'); await wait(20); assert.ok(w.puts <= puts + 1); dust = 5n; const third = await press(); assert.ok(third.ok, said(third)); s.stop();
  }
  return 'no backup and no DUST: a call and a deployment say first that a backup is needed, with its button, then (before the proof) that the wallet has no DUST, and then go; never both, and never the button for what the wallet lacks';
});

// ---- 12. the signing key of a contract
await scene(async () => {
  const w = new Together(); w.more = QUICK; const keys = new Contracts(w.io), signing = { tag: 'schnorr', value: 'fe'.repeat(32) }; keys.at.set(SPEC.contractAddress, { key: nameOf(signing), counter: 0n }); const s = await w.open(undefined, { more: { authority: keys.tools() } }), spec = { contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract }; await room(s, { fresh: true });
  const first = plain(await s.replaceAuthority(spec)); assert.equal(said(first), STOPPED); assert.ok(first.setUp); assert.equal(keys.made.size, 0, 'nothing was made'); const code = await w.p.ready(s); await wait(30); const nexts = async () => (await s.vault.list()).entries.filter((e) => e.privateStateId.startsWith(NEXT_KEY)).length;
  for (const mode of down) { w.p.shelf.mode = mode; assert.equal(said(await s.replaceAuthority(spec)), STOPPED, mode); assert.equal(sent(w.io).length, 0); assert.deepEqual((await s.recover()).filter((r) => r.authority), [], 'no key is said to be on its way'); } w.p.shelf.mode = 'up'; await wait(30);
  w.later(); let there = ''; const hooks = w.went.length; const p = s.replaceAuthority(spec); await until('handed over', () => w.went.length > hooks); there = w.went.at(-1)!.text; w.lands(); assert.ok((await p).ok); s.stop(); void nexts;
  w.p.shelf.data.set([...w.p.shelf.data.keys()][0], { text: there, version: 'then' }); const b = await w.other(code, { more: { authority: keys.tools() } }); assert.ok(b.r.ok); await b.s.recover(); assert.equal(nameOf(await b.s.vault.getSigningKey(SPEC.contractAddress as any)), keys.now(SPEC.contractAddress).key, 'the envelope at the hand-over holds the key the contract has now'); b.s.stop();
  return 'replaceAuthority(): stopped without a backup, not sent while the store is away and nothing said to be on its way; the envelope at the hand-over brings the new key to another device';
});

// ---- 13. a payment and steps under way, taken over
await scene(async () => {
  for (const plainly of [false, true]) for (const lands of [true, false]) {
    const w = new Together(); const s = await w.open(undefined, { more: { timing: { waitMs: 60 } } }), code = await w.p.ready(s), c = await room(s, { fresh: true, plain: plainly }); await assert.rejects(c.steps(NAME, { ...THREE, claimItem: async () => { throw new Error('stop'); } })); w.later(); assert.equal(said(await pay(s)), 'waiting checking again'); assert.equal(said(await c.steps(NAME, THREE)), '2: waiting checking'); await wait(40); s.stop();
    if (lands) w.lands(); const b = await w.other(code); assert.ok(b.r.ok); const told = new Set(b.s.told()); assert.ok(told.has(lands ? 'stored saved' : 'pending checking'), `the payment: ${[...told]}`); if (lands) assert.ok(told.has('stored steps-left'), `the steps: ${[...told]}`); w.lands();
    const x = await pay(b.s); assert.ok(x.ok || x.status === 'already-done', said(x)); assert.equal(said(await (await room(b.s, { plain: plainly })).steps(NAME, THREE)), 'ok'); assert.deepEqual([w.bob(), b.d.asked, ...w.a.times()], [5n, 0, 1, 1, 1]);
    // and back again: the first device takes over what the second one did
    const a = await w.again(); await until('it is told', () => a.notices.at(-1) === 'changed-elsewhere'); const back = await a.takeOver(); assert.ok(back.ok, back.advice.code); assert.equal(said(await pay(a)), 'already-done saved'); assert.equal(said(await (await room(a, { plain: plainly })).steps(NAME, THREE)), 'ok'); assert.deepEqual([w.bob(), ...w.a.times()], [5n, 1, 1, 1]); assert.equal(said(await pay(a, 'order-2')), 'ok'); a.stop(); b.s.stop();
  }
  { // setUpBackup() takes over too, and tells the same; a backup of which only a part came in tells of that part
    const w = new Together({ later: true }), s = await w.open(undefined, { more: { timing: { waitMs: 60 } } }), code = await w.p.ready(s); await room(s, { fresh: true }); await wait(40); const b = await w.other(code, { more: { timing: { waitMs: 60 } } }); assert.equal(said(await pay(b.s)), 'waiting checking again'); assert.equal(said(await pay(s, 'x')), ELSEWHERE); s.told(); const up = await s.setUpBackup(); assert.ok(up.ok, up.advice.text); assert.ok(s.told().includes('pending checking'), 'the payment the other device has under way'); w.lands(); assert.equal(said(await pay(s)), 'already-done saved'); assert.equal(w.bob(), 5n); s.stop(); b.s.stop();
    const v = new Together({ later: true }), a = await v.open(undefined, { more: { timing: { waitMs: 60 } } }), vcode = await v.p.ready(a); await room(a, { fresh: true }); assert.equal(said(await pay(a)), 'waiting checking again'); const f = await a.makeBackup(); if (!f.ok) throw 0; a.stop(); const d = new (v.d.constructor as any)(v.bank), t = await v.open(d, { store: false, more: { timing: { waitMs: 60 } } }), tc = await room(t, { fresh: true }); v.later(false); await t.continueWithout(); assert.equal(said(await tc.callTx.reveal(3n)), 'ok'); v.later(); t.told();
    const r = await t.restoreBackup(f.file, vcode); assert.ok(!r.ok); assert.equal(r.advice.code, 'backup-parted'); assert.ok(t.told().includes('pending checking'), 'the state parted; the payment came in and is under way here'); v.lands(); assert.equal(said(await pay(t)), 'already-done saved'); assert.equal(v.bob(), 5n); t.stop();
  }
  return 'a payment and steps under way: the device that goes on tells of both and finishes each once, and so does the first one when it takes over again; also through setUpBackup(), and when only a part of a backup came in';
});

// ---- 14. killed before every one of its writes, and the device is lost
await scene(async () => {
  const lines: string[] = [];
  for (const paper of [false, true]) for (const when of ['now', 'never'] as const) {
    let cuts = 0, back = 0, handed = 0;
    for (let cut = 0; ; cut++) {
      const w = new Together({ paper, later: when === 'never' }); w.more = { timing: { waitMs: when === 'now' ? 1_000 : 40, laterMs: 1_000 } }; const s = await w.open(), code = await w.p.ready(s); await room(s, { fresh: true }); if (paper) { assert.ok((await s.setUpBackup()).ok); } await wait(5); const life = w.d.life; life.at = life.steps.length + cut; await pay(s); const dead = life.dead; s.stop(); await wait(1); const what = `${paper ? 'file' : 'store'}, ${when}, cut ${cut} (${life.steps.at(-1)})`;
      edit(w.io, (x) => { x.mempool = {}; x.landOnSubmit = true; }); w.more = { timing: { waitMs: 1_000 } }; const first = new Set(w.d.handed); handed += first.size;
      const text = w.there; if (text) { const b = await w.other(code); assert.ok(b.r.ok, `${what}: ${b.r.advice.text}`); assert.ok(!b.s.rows.some((r) => r.payment && r.outcome === 'dropped'), what); const r = await pay(b.s); assert.ok(r.ok || r.status === 'already-done', `${what}: ${said(r)}`); for (const id of first) assert.deepEqual([...new Set([...b.d.handed, id])], [id], `${what}: what went from the lost device is in the envelope: no other one is made`); assert.equal(w.bob(), 5n, what); b.s.stop(); back++; }
      else assert.equal(first.size, 0, `${what}: nothing went without an envelope`);
      if (!dead) break; cuts++;
      // the same cut, and the device is not lost
      const v = new Together({ paper, later: when === 'never' }); v.more = { timing: { waitMs: when === 'now' ? 1_000 : 40, laterMs: 1_000 } }; const t = await v.open(); await v.p.ready(t); await room(t, { fresh: true }); await wait(5); v.d.life.at = v.d.life.steps.length + cut; await pay(t); t.stop(); v.more = {}; edit(v.io, (x) => { x.mempool = {}; x.landOnSubmit = true; }); const went = v.d.handed.length, u = await v.again(); if (!went) assert.deepEqual(about(u.recovered).filter((x) => x.startsWith('stored')), [], what); const r = await pay(u); assert.ok(r.ok || r.status === 'already-done', `${what}, opened again: ${said(r)}`); assert.equal(v.bob(), 5n, what); assert.equal(new Set(v.d.handed).size, 1, what); u.stop();
    }
    assert.ok(cuts > 15 && handed > 0, `${cuts} ${handed}`); lines.push(`${paper ? 'file' : 'store'}, ${when}: ${cuts} cuts, ${back} brought back`);
  }
  return `a payment, killed before each of its writes: what went is in the envelope, a new device with the code pays it once or says already-done, and the same device goes on (${lines.join('; ')})`;
});
await scene(async () => {
  const lines: string[] = [];
  for (const plainly of [false, true]) for (const when of ['now', 'never'] as const) {
    let cuts = 0, twice = 0;
    for (let cut = 0; ; cut++) {
      const w = new Together({ later: when === 'never' }); w.more = { timing: { waitMs: when === 'now' ? 1_000 : 40, laterMs: 1_000 } }; const s = await w.open(), code = await w.p.ready(s), c = await room(s, { fresh: true, plain: plainly }); if (plainly) await s.vault.forContract(SPEC.contractAddress).get('x'); await wait(5); const life = w.d.life; life.at = life.steps.length + cut; let ended = false; const p = c.steps(NAME, THREE).catch(() => null).then(() => { ended = true; }); await until('it ended or died', () => ended || life.dead, 20_000); void p; const dead = life.dead; await wait(2); s.stop(); const what = `${plainly ? 'no private state, ' : ''}${when}, cut ${cut} (${life.steps.at(-1)})`;
      if (when === 'never') w.lands(); w.later(false); w.more = {}; const landed = w.a.times();
      const text = w.there; if (!text) assert.deepEqual(landed, [0, 0, 0], `${what}: nothing went without an envelope`);
      else { const b = await w.other(code); assert.ok(b.r.ok, `${what}: ${b.r.advice.text}`); const bc = plainly ? await room(b.s, { plain: true }) : await room(b.s); for (const r of b.s.recovered) await r.acknowledge?.(); let r = await bc.steps(NAME, THREE); if (!r.ok && r.sendAgain) { twice++; r = await bc.steps(NAME, THREE); } assert.equal(said(r), 'ok', what); assert.deepEqual(w.a.times(), [1, 1, 1], what); b.s.stop(); }
      if (plainly || cut % 4 === 0) { // the same cut, and the device is not lost: what it wrote for itself alone is there too
        const v = new Together({ later: when === 'never' }); v.more = { timing: { waitMs: when === 'now' ? 1_000 : 40, laterMs: 1_000 } }; const t = await v.open(); await v.p.ready(t); const tc = await room(t, { fresh: true, plain: plainly }); if (plainly) await t.vault.forContract(SPEC.contractAddress).get('x'); await wait(5); const l = v.d.life; l.at = l.steps.length + cut; let over = false; tc.steps(NAME, THREE).catch(() => null).then(() => { over = true; }); await until('it ended or died', () => over || l.dead, 20_000); await wait(2); t.stop(); if (when === 'never') v.lands(); v.later(false); v.more = {};
        const u = await v.again(), uc = await room(u, plainly ? { plain: true } : {}); for (const r of u.recovered) await r.acknowledge?.(); let r = await uc.steps(NAME, THREE); if (!r.ok && r.sendAgain) r = await uc.steps(NAME, THREE); assert.equal(said(r), 'ok', `${what}, opened again`); assert.deepEqual(v.a.times(), [1, 1, 1], `${what}, opened again`); u.stop();
      }
      if (!dead) break; cuts++;
    }
    assert.ok(cuts > 15, `${cuts}`); lines.push(`${plainly ? 'no private state' : 'private state'}, ${when}: ${cuts} cuts${twice ? `, ${twice} took a second press` : ''}`);
  }
  // the nine points of steps.fixture.ts, on another device each
  for (const plainly of [false, true]) for (const point of POINTS) { const w = new Together(), s = await w.open(), code = await w.p.ready(s), c = await room(s, { fresh: true, plain: plainly }); await wait(5); await cutAt(w.d, w.a, point, () => c.steps(NAME, THREE)); s.stop(); w.lands(); const b = await w.other(code); assert.ok(b.r.ok); assert.equal(said(await (await room(b.s, { plain: plainly })).steps(NAME, THREE)), 'ok', point.name); assert.deepEqual(w.a.times(), [1, 1, 1], point.name); b.s.stop(); }
  return `three steps, killed before each write or at nine points, and gone on with on another device with the code, or by the same one: each step landed once (${lines.join('; ')})`;
});
console.log(`together unit: ${passed} ok`);
