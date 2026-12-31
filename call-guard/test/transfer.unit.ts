// start/transfer.ts (I183-I186): transfer() over a fake wallet that takes the connector's steps (test/transfer.fixture.ts) and the fake
// chain. What is asked every time: how much did the recipient get? First scene by scene (every row of the table in
// docs/product/NEXT-FEATURES.md, 4), then the process killed before every one of its writes, then random histories.
//   node test/transfer.unit.ts          FC_RUNS=1000 FC_SEED=1 node test/transfer.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { Paper } from './backup-first.fixture.ts';
import { addressBegins } from '../start/account.ts';
import { ADVICE_CODES, SAY, type Advice } from '../start/advice.ts';
import { PAYMENT, transferTools, type TransferOutcome, type TransferOutput } from '../start/transfer.ts';
import type { Recovery, StartSession } from '../start/index.ts';
import { ACCOUNT, block, chainOf, edit, expire, memoryWorld, sent, statuses } from './deploy.fixture.ts';
import { rawVault } from './start.fixture.ts';
import { Bank, HOUR, NIGHT, PayDevice, disk, type Ways } from './transfer.fixture.ts';

let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const BOB = 'mn_addr_undeployed1bobbobbob', EVE = 'mn_addr_undeployed1eveeveeve', ORDER = 'order-7731';
const out = (value = 5n, recipient = BOB, type = NIGHT): TransferOutput => ({ kind: 'unshielded', type, value, recipient });
const SPEC = { paymentId: ORDER, outputs: [out()] };
const everything: unknown[] = []; // all that ever left the start path
const oneSentence = (a: Advice) => { assert.ok(ADVICE_CODES.includes(a.code)); assert.ok(a.text.length > 10 && !/[\n{}]/.test(a.text), a.text); };
type No = Extract<TransferOutcome, { ok: false }>;
const no = (r: TransferOutcome) => { assert.equal(r.ok, false, JSON.stringify(r)); return r as No; };
const said = (r: TransferOutcome) => { const x = no(r); return [x.status, x.advice.code, x.sendAgain]; };
const yes = (r: TransferOutcome) => { assert.ok(r.ok, r.ok ? '' : `${r.advice.code}: ${String((r.error as any)?.stack)}`); return r as Extract<TransferOutcome, { ok: true }>; };
const why = (r: TransferOutcome) => (r.ok ? 'ok' : `${r.advice.code} ${(r.error as any)?.stack}`);
const until = async (f: () => boolean | Promise<boolean>, what = 'it never came') => { for (let i = 0; i < 400; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail(what); };
const rest = (ms = 25) => new Promise((r) => setTimeout(r, ms));
/** One world with one device in it. later: what is handed over waits in the mempool until block(). */
function world(later = false) {
  const io = memoryWorld(), bank = new Bank(io), rows: Recovery[] = []; if (later) edit(io, (w) => { w.landOnSubmit = false; });
  const w = {
    io, bank, rows, ways: {} as Ways, d: new PayDevice(bank), bob: () => bank.got(BOB),
    open: async (more: Parameters<PayDevice['pay']>[1] = {}, ways: Ways = w.ways, d = w.d) => { const s = await d.pay(ways, { ...more, opts: { onChange: (rs) => { everything.push(rs); for (const r of rs) if (r.payment) rows.push(r); }, ...more.opts } }); everything.push(s.recovered); return s; },
    again: async (more: Parameters<PayDevice['pay']>[1] = {}) => { w.d = await w.d.died(); return w.open(more); },
  };
  return w;
}
const pay = async (s: StartSession, spec: object = {}) => { const r = await s.transfer({ ...SPEC, ...spec } as any); everything.push(r); if (!r.ok) oneSentence(r.advice); return r; };
const line = (rs: readonly Recovery[]) => rs.filter((r) => r.payment).map((r) => { oneSentence(r.advice); return [r.outcome, r.advice.code, r.sendAgain, r.payment!.paymentId]; });
const record = async (s: StartSession) => { for (const e of (await s.vault.list()).entries) if (e.privateStateId === PAYMENT) return s.vault.forContract(e.contractAddress).get(PAYMENT) as Promise<any>; return null; };

// ---- 1. the whole way, and what is on the device at the moment the bytes go (I183)
{
  const w = world(), s = await w.open(); let then: Promise<void> | undefined, wrong: unknown; assert.deepEqual(line(s.recovered), []);
  w.ways.handing = () => (then = (async () => {
    const p = await record(s), [e] = (await w.d.pays.list()).entries;
    assert.deepEqual([p.paymentId, p.outputs, p.going.id, p.going.txIds, p.done], [ORDER, SPEC.outputs, e.id, [w.d.handed[0]], undefined]); assert.equal(JSON.parse(Buffer.from(p.going.tx, 'hex').toString()).id, w.d.handed[0]);
    assert.deepEqual([e.phase, e.circuitId, e.txIds, e.scope, (e as any).args, e.fallibleIn], ['submitting', PAYMENT, [w.d.handed[0]], ACCOUNT, undefined, [1]]); assert.equal(p.going.ttl, Date.parse(e.ttl!));
    const raw = await disk(w.d); for (const x of [ORDER, BOB, p.going.tx.slice(0, 60)]) assert.ok(!raw.includes(x), 'who was paid, and for what, is not readable on the disk');
  })()).catch((e) => { wrong = e; });
  const r = yes(await pay(s)); await then; if (wrong) throw wrong; assert.ok(then); assert.deepEqual([r.paymentId, r.txId, w.bob()], [ORDER, w.d.handed[0], 5n]);
  const p = await record(s); assert.deepEqual([p.done, p.going, p.outputs], [r.txId, undefined, SPEC.outputs]); assert.equal(w.d.pays.m.size, 0, 'nothing is left in the journal');
  const twice = await pay(s); assert.deepEqual([...said(twice), no(twice).txId], ['already-done', 'saved', false, r.txId]); assert.equal(no(twice).advice.text, SAY.payAlready.en);
  s.stop(); const t = await w.again({ opts: { lang: 'ko' } }); assert.deepEqual(line(t.recovered), []); edit(w.io, (x) => { x.chainTime += 40 * 24 * HOUR; });
  const late = await pay(t); assert.deepEqual([...said(late), no(late).txId], ['already-done', 'saved', false, r.txId]); assert.equal(no(late).advice.text, SAY.payAlready.ko);
  assert.deepEqual([w.bob(), w.d.asked, w.d.handed.length], [5n, 1, 1]); yes(await pay(t, { paymentId: 'order-7732' })); assert.equal(w.bob(), 10n, 'another paymentId is another payment'); t.stop();
  ok('I183: who gets what and the transaction are in the vault, not readable, before the bytes go; paid: its txId; pressed again, opened again, 40 days later: already-done with that txId, and nothing is sent; another paymentId is paid');
}

// ---- 1a. I313: who is paid, and how much, is what was pressed
{
  const w = world(), s = await w.open(), one = out(), outputs = [one], p = s.transfer({ paymentId: ORDER, outputs }); (one as any).value = 500n; (one as any).recipient = 'mn_addr_somebody_else'; outputs.push(out(7n)); yes(await p);
  assert.deepEqual([w.bob(), (await record(s)).outputs], [5n, [out()]]); s.stop();
  ok('I313: the outputs are the ones of the moment transfer() was called');
}

// ---- 2. row 1: before there is a transaction
{
  const w = world(), s = await w.open(); w.ways.window = 'refused';
  assert.deepEqual(said(await pay(s)), ['not-sent', 'wallet-refused', true]); assert.equal(await record(s), null); assert.equal(w.d.pays.m.size, 0);
  w.ways.window = new Promise(() => {}); void pay(s); await until(() => w.d.asked === 2); s.stop(); const t = await (async () => { w.ways = {}; return w.again(); })(); // the page dies at the wallet's window
  assert.deepEqual(line(t.recovered), [], 'nothing of it was sent: nothing to say'); yes(await pay(t)); assert.deepEqual([w.bob(), w.d.handed.length], [5n, 1]); t.stop();
  const bad = world(), b = await bad.open({ tools: {} }, { ttlMs: NaN }); assert.deepEqual(said(await pay(b)).slice(1), ['not-sent', true]); assert.equal(bad.d.handed.length, 0, 'no TTL can be read: not sent, since "it did not land" could never be said'); assert.equal(await record(b), null); b.stop();
  ok('refused in the wallet\'s window, or the page died there: nothing is sent, nothing is kept, and the next press pays; a transaction without a TTL is not sent');
}

// ---- 3. row 2 and 3: handed over (or not), no answer
for (const lang of ['ko', 'en'] as const) {
  const w = world(true), s = await w.open({ opts: { lang } }), r = await pay(s); assert.deepEqual(said(r), ['waiting', 'checking', true]); assert.equal(no(r).advice.text, SAY.paySendOn[lang]);
  s.stop(); const t = await w.again({ opts: { lang } }); assert.deepEqual(line(t.recovered), [['pending', 'checking', true, ORDER]]); await rest(); assert.equal(w.d.handed.length, 1, 'I185: nothing goes by itself');
  assert.deepEqual(said(await pay(t)), ['waiting', 'checking', true]); assert.deepEqual([w.d.asked, new Set(w.d.handed).size, w.d.handed.length], [1, 1, 2], 'I184: the same transaction again'); block(w.io); w.rows.length = 0;
  const [row] = (await t.recover()).filter((x) => x.payment); assert.deepEqual([...line([row])[0], row.advice.text, row.payment!.txId], ['stored', 'saved', false, ORDER, SAY.payLanded[lang], w.d.handed[0]]); await row.acknowledge!(); assert.deepEqual(line(await t.recover()), [], 'the person knows');
  const x = await pay(t); assert.deepEqual([...said(x), no(x).txId], ['already-done', 'saved', false, w.d.handed[0]]); assert.equal(w.bob(), 5n); t.stop();
}
ok('I184, I185: handed over and not on chain: opened again it is told and nothing goes by itself; pressed again the same transaction goes; landed: told once with its txId, and a press says already-done');
{ // landed, and the page died before anybody was told
  const w = world(true), s = await w.open(); await pay(s); s.stop(); block(w.io); const t = await w.again(); assert.deepEqual(line(t.recovered), [['stored', 'saved', false, ORDER]]); assert.equal(typeof t.recovered[0].acknowledge, 'function'); t.stop();
  const u = await w.again(); assert.deepEqual(line(u.recovered), [['stored', 'saved', false, ORDER]], 'nobody said it was seen: told again'); assert.equal(said(await pay(u))[0], 'already-done'); u.stop(); const v = await w.again(); assert.deepEqual(line(v.recovered), [], 'the press said it'); assert.equal(w.bob(), 5n); v.stop();
  // the wallet hangs with the bytes: the chain answers in its place
  const h = world(), hs = await h.open({}, { submit: new Promise(() => {}) }); yes(await pay(hs)); assert.equal(h.bob(), 5n); hs.stop();
  ok('landed while nobody looked: told at every start until it was seen or a press said it; the wallet never answers: the chain does');
}
{ // its TTL is over
  const w = world(true), s = await w.open(); await pay(s); edit(w.io, (x) => { x.mempool = {}; x.chainTime += HOUR + 500; }); assert.deepEqual(line(await s.recover()), [['pending', 'checking', true, ORDER]], 'within the margin it could still land');
  assert.deepEqual(said(await pay(s)), ['waiting', 'checking', true]); assert.equal(w.d.asked, 1); expire(w.io); s.stop(); const t = await w.again(); assert.deepEqual(line(t.recovered), [['dropped', 'did-not-land', true, ORDER]]); assert.equal(t.recovered[0].advice.text, SAY.payGone.en); t.stop();
  const u = await w.again(); assert.deepEqual(line(u.recovered), [['dropped', 'did-not-land', true, ORDER]], 'told until it was seen'); await u.recovered[0].acknowledge!(); assert.deepEqual(line(await u.recover()), []);
  edit(w.io, (x) => { x.landOnSubmit = true; }); yes(await pay(u)); assert.deepEqual([w.bob(), w.d.asked, new Set(w.d.handed).size], [5n, 2, 2]); assert.deepEqual(line(await u.recover()), []); u.stop();
  // not acknowledged, and paid anew: the old notice is gone with it
  const v = world(true), vs = await v.open(); await pay(vs); expire(v.io, HOUR + 5_000); await vs.recover(); edit(v.io, (x) => { x.landOnSubmit = true; }); yes(await pay(vs)); assert.deepEqual(line(await vs.recover()), []); assert.equal(v.bob(), 5n); vs.stop();
  ok('I184: only when its TTL and the margin are over is it said not to have landed, until that was seen; the next press then asks the wallet for a new one');
}

// ---- 4. refused after there is a transaction
{
  for (const submit of ['refused', 'relayed and refused', 'node'] as const) {
    const w = world(true); w.ways.submit = submit; const s = await w.open(), r = await pay(s), code = submit === 'node' ? 'node-refused' : 'wallet-refused'; assert.deepEqual(said(r), ['refused', code, true], submit);
    await rest(60); assert.deepEqual(said(await pay(s)), ['refused', code, true], `${submit}: long after`); await s.recover(); s.stop(); const t = await w.again(); assert.deepEqual(line(t.recovered), [['pending', code, true, ORDER]]);
    w.ways.submit = undefined; await pay(t); assert.deepEqual([w.d.asked, new Set(w.d.handed).size, w.d.handed.length], [1, 1, 3], `${submit}: the same transaction every time`); block(w.io); assert.equal(said(await pay(t))[0], 'already-done'); assert.equal(w.bob(), 5n); t.stop();
  }
  { // I303: "in about N minutes" goes by the chain's clock: this device's is five days ahead of the chain of these tests
    const w = world(true); w.ways.submit = 'node'; const s = await w.open(), says = async (t: string, min: number) => assert.match(t, new RegExp(`in about ${min} minutes`)); await says(no(await pay(s)).advice.text, 61); edit(w.io, (x) => { x.chainTime += HOUR / 2; });
    await says((await s.recover()).find((r) => r.payment)!.advice.text, 31); await says(no(await pay(s)).advice.text, 31); s.stop();
  }
  ok('I184: refused by a locked wallet, refused after it was relayed, refused by the node: every press sends the same transaction, and it is paid once');
}

// ---- 5. row 4: the same paymentId for something else (I186)
{
  const others: [string, TransferOutput[]][] = [['another amount', [out(6n)]], ['another recipient', [out(5n, EVE)]], ['another token', [out(5n, BOB, 'ab'.repeat(32))]], ['another kind', [{ ...out(), kind: 'shielded' }]], ['one more output', [out(), out()]]];
  const w = world(true), s = await w.open({ opts: { lang: 'ko' } }); await pay(s);
  const refuse = async (x: StartSession, when: string) => { for (const [what, outputs] of others) { const n = w.d.handed.length, r = await pay(x, { outputs }); assert.deepEqual([...said(r), w.d.handed.length - n, w.d.asked], ['not-sent', 'app-bug', false, 0, 1], `${what}, ${when}`); assert.equal(no(r).advice.text, SAY.payMismatch.ko); } };
  await refuse(s, 'on its way'); s.stop(); const t = await w.again({ opts: { lang: 'ko' } }); await refuse(t, 'opened again'); block(w.io); await refuse(t, 'paid'); await pay(t); await refuse(t, 'said to be paid'); assert.deepEqual([w.bob(), w.bank.got(EVE)], [5n, 0n]); t.stop();
  // the same thing written another way is the same payment
  const v = world(true), vs = await v.open(), AB = 'ab'.repeat(32); await pay(vs, { outputs: [out(1n), out(2n, EVE, AB)] }); block(v.io); assert.equal(said(await pay(vs, { outputs: [out(2n, ` ${EVE} `, `0x${AB.toUpperCase()}`), out(1n)] }))[0], 'already-done'); vs.stop();
  // and after one that never landed too: the app's number still names that payment
  const g = world(true), gs = await g.open(); await pay(gs); expire(g.io, HOUR + 5_000); assert.deepEqual(said(await pay(gs, { outputs: [out(9n)] })).slice(1), ['app-bug', false]); assert.equal(g.d.asked, 1); gs.stop();
  ok('I186: a paymentId used for another amount, recipient, token, kind or number of outputs is never sent, on its way, paid or gone; the same outputs in another order or spelling are the same payment');
}

// ---- 6. two presses at once, in one page and in two tabs
{
  const w = world(), s = await w.open(), t = await w.open({}, w.ways, w.d); let let1 = (_: unknown) => {}; w.ways.window = new Promise((r) => { let1 = r; });
  const first = pay(s); await until(() => w.d.asked === 1); assert.deepEqual(said(await pay(s)), ['waiting', 'previous-call-open', false], 'the same page'); const o = await pay(t); assert.deepEqual(said(o), ['waiting', 'previous-call-open', false], 'another tab'); assert.equal(no(o).advice.text, SAY.payOpen.en);
  assert.deepEqual(line(await t.recover()), [], 'the press in the other tab says how it ends'); const other = pay(t, { paymentId: 'order-1' }); let1(0); yes(await first); yes(await other); assert.deepEqual([w.bob(), w.d.asked], [10n, 2]); assert.equal(said(await pay(t))[0], 'already-done');
  s.stop(); t.stop(); ok('two presses at once, in one page or in two tabs: one goes; another paymentId is not held up');
}

// ---- 7. row 5: another device
{
  const w = world(), s = await w.open(); yes(await pay(s, { paymentId: 'order-1', outputs: [out(1n, EVE)] })); edit(w.io, (x) => { x.landOnSubmit = false; }); const before = await s.makeBackup(); await pay(s); const on = await s.makeBackup(); block(w.io); await s.recover(); const after = await s.makeBackup(); if (!before.ok || !on.ok || !after.ok) throw new Error('no backup'); s.stop();
  for (const [what, b] of [['on its way when it was made', on], ['paid when it was made', after]] as const) {
    const d = new PayDevice(w.bank), t = await w.open({}, {}, d); assert.ok((await t.restoreBackup(b.file, b.code)).ok); const n = await pay(t); assert.deepEqual([...said(n), no(n).txId, d.asked, d.handed.length], ['already-done', 'saved', false, w.d.handed[1], 0, 0], what);
    assert.deepEqual(said(await pay(t, { outputs: [out(6n)] })), ['not-sent', 'app-bug', false]); t.stop();
  }
  const v = world(true), a = await v.open(); await pay(a); const mid = await a.makeBackup(); if (!mid.ok) throw 0; a.stop(); // not landed yet: the other device sends the very same one
  const d = new PayDevice(v.bank), t = await v.open({}, {}, d); v.rows.length = 0; assert.ok((await t.restoreBackup(mid.file, mid.code)).ok); assert.deepEqual(line(v.rows).at(-1), ['pending', 'checking', true, ORDER], 'onChange says so');
  assert.deepEqual(said(await pay(t)), ['waiting', 'checking', true]); assert.deepEqual([d.asked, d.handed], [0, v.d.handed]); const first = await v.again(); await pay(first); block(v.io); assert.equal(said(await pay(t))[0], 'already-done'); assert.equal(said(await pay(first))[0], 'already-done'); assert.equal(v.bob(), 5n); t.stop(); first.stop();
  // I328: a page that opens on a payment that is not over says so once: in `recovered`, or by onChange to an app that does not read that; what ends it is said as well
  for (const reads of [true, false]) {
    const u = world(true), one = await u.open(), rows: Recovery[] = []; await pay(one); one.stop(); u.d = await u.d.died(); const s = await u.d.pay(u.ways, { opts: { onChange: (rs) => { rows.push(...rs); } } }); if (reads) assert.deepEqual(line(s.recovered), [['pending', 'checking', true, ORDER]]);
    await rest(80); await s.recover(); await rest(); assert.deepEqual(line(rows), reads ? [] : [['pending', 'checking', true, ORDER]], `recovered was ${reads ? '' : 'not '}read`); s.stop();
  }
  // I892: the same payment made anew on this page that does not land either is told too, with the same words
  for (const reads of [true, false]) {
    const u = world(true), one = await u.open(), rows: Recovery[] = []; await pay(one); expire(u.io, 2 * HOUR); one.stop(); u.d = await u.d.died(); const s = await u.d.pay(u.ways, { opts: { onChange: (rs) => { rows.push(...rs); } } }), gone = () => line(rows).filter((x) => x[1] === 'did-not-land').length; if (reads) assert.equal(line(s.recovered)[0][1], 'did-not-land');
    await rest(100); assert.equal(gone(), reads ? 0 : 1); rows.length = 0; await rest(5); assert.deepEqual(said(await pay(s)), ['waiting', 'checking', true]); expire(u.io, 2 * HOUR); await rest(100); await s.recover(); await rest(100); assert.equal(gone(), 1, `I892: recovered was ${reads ? '' : 'not '}read: ${JSON.stringify(line(rows))}`); s.stop();
  }
  // a file made before this payment cannot know it, on a device that does: nothing is lost
  const x = await w.again(); await x.restoreBackup(before.file, before.code); assert.equal(said(await pay(x))[0], 'already-done'); assert.equal(w.bob(), 5n); x.stop();
  ok('another device with the backup knows the payment: on its way it sends the very same transaction, paid it says already-done; an older file takes nothing away');
}

{ // an older file on a device that has gone on: its first transaction is over, and a second one is on its way or paid
  for (const paid of [false, true]) {
    const w = world(true), s = await w.open(); await pay(s); const b = await s.makeBackup(); if (!b.ok) throw 0; expire(w.io, HOUR + 5_000); await pay(s); if (paid) { block(w.io); await s.recover(); }
    await s.restoreBackup(b.file, b.code); await pay(s); block(w.io); const r = await pay(s); assert.deepEqual([said(r)[0], no(r).txId, w.d.asked, w.bob()], ['already-done', w.d.handed[1], 2, 5n], `paid ${paid}`); s.stop();
  }
  // the file that is written by itself (I91) holds the payment when the bytes go: from it another device goes on
  let there = ''; const folder = new Paper(), w = world(true), s = await w.open({ autoFile: folder.file() }); edit(w.io, (x) => { x.landOnSubmit = true; }); yes(await pay(s, { paymentId: 'order-1', outputs: [out(1n, EVE)] })); edit(w.io, (x) => { x.landOnSubmit = false; });
  const k = await s.setUpBackup({ with: 'window' }); assert.ok(k.ok, k.advice.text); if (!k.ok) throw 0; w.ways.handing = () => { there = folder.text; }; await pay(s); for (let i = 0; !there && i < 400; i++) await new Promise((r) => setTimeout(r, 5)); s.stop(); // (a loaded machine: the press stopped waiting while the file was still being written)
  const d = new PayDevice(w.bank), t = await w.open({}, {}, d); assert.ok((await t.restoreBackup(there, k.code)).ok); assert.deepEqual(said(await pay(t)), ['waiting', 'checking', true]); assert.deepEqual([d.asked, d.handed[0]], [0, w.d.handed[1]]); block(w.io); assert.equal(w.bob(), 5n); t.stop();
  ok('an older file restored over a newer payment changes nothing; the file that is written by itself holds the payment before the wallet has the bytes');
}

// ---- 8. cancel, and an answer of the wallet that comes too late (I183: what is not in the record is not handed over)
{
  const w = world(); let late = (_: unknown) => {}; w.ways.window = new Promise((r) => { late = r; }); const s = await w.open({ timing: { stallMs: 20 } }), p = pay(s); await until(() => w.rows.length === 0 && w.d.asked === 1);
  let row: Recovery | undefined; await until(async () => { row = everything.flat(2).find((x: any) => x?.cancel) as Recovery; return !!row; }); assert.equal(row!.outcome, 'busy'); await row!.cancel!(); const r = await p; assert.deepEqual(said(r).slice(1), ['cancelled', true]);
  // the first window answers while the second press waits at its own
  const l = late; w.ways.window = new Promise((r) => { late = r; }); const q2 = pay(s); await until(() => w.d.asked === 2); l(0); await rest(); assert.equal(await record(s), null); assert.equal(w.d.handed.length, 0); late(0); yes(await q2); assert.deepEqual([w.bob(), w.d.handed.length, w.d.asked], [5n, 1, 2]); assert.equal(w.d.pays.m.size, 0); s.stop();
  // the record changed while the window was open (nothing in here does that): what is there counts
  const c = world(), cs = await c.open(); c.ways.window = new Promise((r) => { late = r; }); const cp = pay(cs); await until(() => c.d.asked === 1); const [slot] = (await c.d.pays.list()).entries, theirs = { v: 1, paymentId: ORDER, outputs: SPEC.outputs, at: 'then', done: 'ab'.repeat(32) };
  await rawVault(cs.vault).forContract(slot.contractAddress).set(PAYMENT, theirs); late(0); assert.equal(said(await cp)[0], 'already-done'); assert.equal(c.d.handed.length, 0); assert.deepEqual(await record(cs), theirs); cs.stop();
  const v = world(); v.ways.window = new Promise((r) => { late = r; }); const vs = await v.open(), q = pay(vs); await until(() => v.d.asked === 1); v.ways.account = 'ee'.repeat(32); late(0); assert.deepEqual(said(await q), ['not-sent', 'other-account', true]); assert.equal(v.d.handed.length, 0, 'another account by the time the wallet answered'); assert.equal(await record(vs), null); vs.stop();
  ok('stopped at the wallet\'s window: a transaction it gives after that is never handed over, and the next press pays once; the account changed in the meantime: not sent');
}

// ---- 9. the account, the network, the app
{
  const w = world(); w.ways.account = 'ee'.repeat(32); const s = await w.open(), r = await pay(s); assert.deepEqual([...said(r), w.d.asked], ['not-sent', 'other-account', true, 0]); assert.equal(no(r).advice.text, SAY.accountChanged.en.replace('{account}', addressBegins(ACCOUNT, 'undeployed'))); w.ways.account = undefined; s.stop();
  let coin = ACCOUNT; const t = await w.again({ coin: () => coin }); coin = 'dd'.repeat(32); assert.deepEqual([...said(await pay(t)), w.d.asked], ['not-sent', 'other-account', true, 0]); coin = ACCOUNT;
  edit(w.io, (x) => { x.offline = true; }); assert.deepEqual([...said(await pay(t)), w.d.handed.length].slice(1), ['network-down', true, 0]); edit(w.io, (x) => { x.offline = false; x.landOnSubmit = false; }); await pay(t);
  edit(w.io, (x) => { x.offline = true; }); assert.deepEqual([...said(await pay(t)), w.d.handed.length].slice(1), ['network-down', true, 1], 'whether it landed cannot be told: not sent'); edit(w.io, (x) => { x.offline = false; });
  edit(w.io, (x) => { x.genesis = 'cd'.repeat(32); }); const n = await pay(t); assert.equal(no(n).sendAgain, false); assert.equal(w.d.handed.length, 1, 'another network'); t.stop();
  const v = world(), vs = await v.open(); for (const bad of [{}, { paymentId: ' ', outputs: [out()] }, { paymentId: 'a', outputs: [] }, { paymentId: 'a', outputs: [{ ...out(), value: 5 }] }, { paymentId: 'a', outputs: [out(0n)] }, { paymentId: 'a', outputs: [out(1n, '')] }, { paymentId: 'a', outputs: [{ ...out(), kind: 'x' }] }]) await assert.rejects(vs.transfer(bad as any), /call-guard\/start: transfer/);
  vs.stop(); const nw = await v.open({ opts: { wallet: undefined } }); await assert.rejects(nw.transfer(SPEC), /startCallGuard\(\{ wallet \}\)/); nw.stop(); const nj = await v.open({ transferJournal: undefined }); assert.deepEqual([...said(await pay(nj)).slice(1), v.d.asked], ['app-config', false, 0]); nj.stop();
  ok('another account (asked of the providers and of the connector), no network, another network, a wrong spec, no wallet, no journal: nothing is sent');
}

// ---- 10. what the block says of it
{
  const w = world(true), s = await w.open({ opts: { lang: 'ko' } }); await pay(s); statuses.set(w.d.handed[0], 'FailEntirely'); block(w.io); assert.deepEqual(line(await s.recover()).map((x) => x.slice(0, 3)), [['pending', 'checking', true]], 'failed whole: it is still valid until its TTL');
  expire(w.io, HOUR + 5_000); assert.deepEqual(line(await s.recover()).map((x) => x.slice(0, 3)), [['dropped', 'did-not-land', true]]); s.stop();
  // applied in part. The whole payment was in the segment that failed: nothing of it is there, and a new one can go at once. It was not, or that is not known: never again
  for (const [paidIn, failed, none] of [[[1], [1], true], [[1, 3], [1], false], [undefined, [1], false], [[1], [2], false]] as const) {
    const v = world(true), segments = [1, 2, 3].map((id) => ({ id, success: !(failed as readonly number[]).includes(id) })), chain = { ...chainOf(v.io) }, observe = chain.observe; chain.observe = async (ids: string[]) => { const x = await observe(ids); return x.found ? { ...x, found: { ...x.found, segments } } : x; };
    const vs = await v.open({ chain: chain as any, tools: { paidIn: async () => paidIn && [...paidIn] } }); await pay(vs); statuses.set(v.d.handed[0], 'FailFallible'); block(v.io); edit(v.io, (x) => { x.landOnSubmit = true; });
    if (none) { assert.deepEqual(line(await vs.recover()).map((x) => x.slice(0, 3)), [['dropped', 'did-not-land', true]]); yes(await pay(vs)); assert.equal(v.d.asked, 2); vs.stop(); continue; }
    for (const ms of [0, 2 * HOUR]) { expire(v.io, ms); const x = await pay(vs); assert.deepEqual([said(x)[1], no(x).sendAgain, v.d.handed.length, v.d.asked], ['partly-landed', false, 1, 1], `${paidIn} ${failed}`); }
    { const row = (await vs.recover())[0]; assert.equal(row.advice.code, 'partly-landed'); await row.acknowledge!(); assert.deepEqual(await vs.recover(), [], 'I244: seen, and not said at every start any more'); const x = await pay(vs); assert.deepEqual([said(x)[1], no(x).sendAgain, v.d.handed.length, v.d.asked], ['partly-landed', false, 1, 1], 'and never sent again'); } vs.stop();
  }
  statuses.clear();
  ok('applied in part: never sent again, and the person is told to ask the app; failed as a whole: held until its TTL is over');
}

// ---- 11. the vault and the journal do not say the same
{
  const w = world(true), s = await w.open(); await pay(s); const v = rawVault(s.vault), [e] = (await s.vault.list()).entries.filter((x) => x.privateStateId === PAYMENT); await v.forContract(e.contractAddress).remove(PAYMENT);
  const r = await pay(s); assert.equal(no(r).sendAgain, false); assert.equal(w.d.handed.length, 1, 'the record is gone and the entry is not: nothing else goes'); block(w.io); assert.equal(said(await pay(s))[0], 'already-done'); assert.equal(w.bob(), 5n); s.stop();
  const x = world(true), xs = await x.open(); await pay(xs); x.d.pays.m.clear(); xs.stop(); const t = await x.again(); assert.deepEqual(said(await pay(t)), ['waiting', 'checking', true], 'the journal is gone and the record is not'); assert.deepEqual([x.d.asked, new Set(x.d.handed).size], [1, 1]); block(x.io); assert.equal(said(await pay(t))[0], 'already-done'); assert.equal(x.bob(), 5n); t.stop();
  ok('one of the two places was cleared: the other one still holds the payment, and it goes once');
}

// ---- 12. killed before every one of its writes and hand-overs
{
  let cuts = 0, never = 0; const at: string[] = [];
  for (const when of ['now', 'later', 'never'] as const) for (let cut = 0; ; cut++) {
    const w = world(when !== 'now'), s = await w.open(), life = w.d.life; life.at = life.steps.length + cut; const p = pay(s); if (when === 'later') await until(() => life.dead || (Object.keys(w.io.read().mempool).length > 0 && (block(w.io), true)));
    await p; const dead = life.dead; if (dead && when === 'now') at.push(life.steps.at(-1)!); s.stop(); const t = await w.again(), rows = t.recovered.map((r) => r.advice.code); assert.ok(t.recovered.every((r) => r.payment));
    // I319: what the wallet never had is said to be not made; what it may have had is not said to be over
    if (w.d.handed.length || life.steps.slice(-2).join() === 'pays put submitting,store' /* written down that it goes now, and it did not: nobody can tell */) assert.ok(!rows.includes('not-sent') && !rows.includes('did-not-land'), `${when}, cut ${cut}: ${rows}`); else { assert.ok(t.recovered.every((r) => r.advice.code === 'not-sent' && r.sendAgain && r.advice.text === SAY.payUnsent.en) /* I740: another device may have it from the backup */, `${when}, cut ${cut}, at ${life.steps.at(-1)}: ${rows}`); never += rows.length; }
    edit(w.io, (x) => { x.landOnSubmit = true; });
    const r = await pay(t); assert.ok(r.ok || r.status === 'already-done', `${when}, cut ${cut}: one press after it is enough: ${why(r)}`); assert.equal(w.bob(), 5n, `${when}, cut ${cut}`); assert.ok(new Set(w.d.handed).size <= 1, `${when}, cut ${cut}: one transaction`);
    assert.equal(said(await pay(t))[0], 'already-done'); assert.equal(sent(w.io).length, 1); t.stop(); if (!dead) break; cuts++;
  }
  { // that it goes now could not be written down: then it does not go, and the next press takes the same transaction up
    const w = world(), s = await w.open(), life = w.d.life; let next = false; life.on = (x) => { if (x === 'pays put submitting') next = true; else if (next && x === 'store') { next = false; throw new Error('the disk is full'); } };
    assert.deepEqual(said(await pay(s)), ['not-sent', 'not-sent', true]); assert.deepEqual([w.d.handed.length, w.bob(), w.d.pays.m.size], [0, 0n, 0]); await rest(); assert.deepEqual(line(w.rows), [], 'its press said it'); life.on = undefined; yes(await pay(s)); assert.deepEqual([w.d.asked, w.d.handed.length, w.bob()], [1, 1, 5n]); s.stop();
  }
  { // the backup folder is slow at that very moment: the press has not ended and no other tab says that it was not made, until the wallet has it; and it stays journaled
    const folder = new Paper(), w = world(true), s = await w.open({ autoFile: folder.file(), timing: { waitMs: 30, backupMs: 400 } }); assert.ok((await s.setUpBackup({ with: 'window' })).ok); const t = await w.open({}, w.ways, w.d);
    w.d.life.on = (x) => { if (x === 'pays put submitting') folder.broken = 'hangs'; };
    let over = false; const p = pay(s).then((r) => { over = true; return r; }); await until(() => folder.broken === 'hangs'); await rest(150); assert.deepEqual([over, w.d.handed.length], [false, 0]); assert.ok(line(await t.recover()).every((x) => x[1] !== 'did-not-land' && x[1] !== 'not-sent'), 'the other tab');
    assert.equal(w.d.handed.length, 0); assert.deepEqual(said(await p), ['waiting', 'checking', true]); assert.deepEqual([w.d.handed.length, w.d.pays.m.size], [1, 1]); block(w.io); assert.equal(said(await pay(t))[0], 'already-done'); assert.equal(w.bob(), 5n); s.stop(); t.stop();
  }
  assert.ok(cuts > 20 && at.includes('hand over') && never === 3, `${cuts} ${never} ${at}`); ok(`killed before each of its writes and hand-overs (${cuts} cuts), landed or not: one press more, and the recipient got it exactly once; once in each round it was written down as going and the wallet never had it: the next start said so (I319)`);
}

// ---- 13. what is read of the wallet's transaction and of the account
{
  const HEX = '3f'.repeat(32), B32 = (() => { const C = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'; let bits = 0, n = 0, o = ''; for (const b of Buffer.from(HEX, 'hex')) { bits = (bits << 8) | b; n += 8; while (n >= 5) { n -= 5; o += C[(bits >> n) & 31]; } bits &= 31; } if (n) o += C[(bits << (5 - n)) & 31]; return `mn_shield-cpk_undeployed1${o}qqqqqq`; })();
  assert.deepEqual([transferTools.sameAccount(HEX, B32), transferTools.sameAccount(B32, B32.toUpperCase()), transferTools.sameAccount(`0x${HEX}`, HEX), transferTools.sameAccount(HEX, 'ee'.repeat(32)), transferTools.sameAccount(HEX, 'who knows')], [true, true, true, false, undefined]);
  const tx = (x: object) => ({ deserialize: () => x }), intent = (a: unknown, b: unknown) => ({ guaranteedUnshieldedOffer: a, fallibleUnshieldedOffer: b });
  assert.deepEqual(await transferTools.paidIn(tx({ intents: new Map([[1, intent(undefined, {})], [2, intent(undefined, undefined)]]) })), [1]); for (const x of [{ guaranteedOffer: {} }, { fallibleOffer: new Map([[1, {}]]) }, { intents: new Map([[1, intent({}, {})]]) }, { intents: new Map([[1, intent(undefined, undefined)]]) }]) assert.equal(await transferTools.paidIn(tx(x)), undefined);
  ok('the account as hex or bech32m; which segments hold all of the payment');
}

// ---- 14. random histories of one device and one that has its backups
type Op = { t: 'press'; id: 0 | 1; window: 'yes' | 'no'; submit: 'answers' | 'refused' | 'relayed and refused' | 'node'; when: 'now' | 'later'; cut: number | null } | { t: 'block' | 'expire' | 'offline' | 'again' } | { t: 'recover'; cut: number | null } | { t: 'move' };
const cut = fc.oneof({ weight: 2, arbitrary: fc.constant(null) }, { weight: 1, arbitrary: fc.nat(24) });
const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 7, arbitrary: fc.record({ t: fc.constant('press' as const), id: fc.constantFrom(0 as const, 0 as const, 1 as const), window: fc.constantFrom('yes' as const, 'yes' as const, 'yes' as const, 'no' as const), submit: fc.constantFrom('answers' as const, 'answers' as const, 'refused' as const, 'relayed and refused' as const, 'node' as const), when: fc.constantFrom('now' as const, 'later' as const), cut }) },
  { weight: 4, arbitrary: fc.record({ t: fc.constantFrom('block' as const, 'block' as const, 'expire' as const, 'offline' as const, 'again' as const) }) }, { weight: 2, arbitrary: fc.record({ t: fc.constant('recover' as const), cut }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('move' as const) }) });
const seen = new Map<string, number>(), count = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);
async function run(ops: Op[]) {
  const w = world(true), who = ['one@', 'two@'], ids = ['order-a', 'order-b'], T = { timing: { waitMs: 12, pollMs: 2 } }; let s = await w.open(T); const told = [false, false];
  const check = (what: string) => who.forEach((x, i) => { const n = w.bank.got(x); assert.ok(n === 0n || n === 5n, `${what}: ${x} got ${n}`); if (told[i]) assert.equal(n, 5n, `${what}: said to be paid`); });
  const press = async (i: number) => { const r = await pay(s, { paymentId: ids[i], outputs: [out(5n, who[i])] }); if (!w.d.life.dead) { if (r.ok || r.status === 'already-done') { told[i] = true; assert.ok(r.txId && w.io.read().landed[r.txId] !== undefined, 'its txId is on the chain'); } count(r.ok ? 'paid' : r.status === 'already-done' ? 'already-done' : r.advice.code); } return r; };
  try {
    for (const [n, o] of ops.entries()) {
      const what = `step ${n} ${JSON.stringify(o)}`, life = w.d.life;
      if (o.t === 'block') block(w.io); else if (o.t === 'expire') expire(w.io, HOUR + 5_000); else if (o.t === 'offline') edit(w.io, (x) => { x.offline = !x.offline; });
      else if (o.t === 'move') { const b = await s.makeBackup(); if (b.ok) { s.stop(); w.d = new PayDevice(w.bank); s = await w.open(T); const r = await s.restoreBackup(b.file, b.code); count(`moved ${r.ok}`); if (!r.ok) { assert.ok(w.io.read().offline, `${what}: ${r.advice.code}`); edit(w.io, (x) => { x.offline = false; }); assert.ok((await s.restoreBackup(b.file, b.code)).ok); } } }
      else {
        life.at = 'cut' in o && o.cut !== null ? life.steps.length + o.cut : Infinity;
        if (o.t === 'press') { w.ways.window = o.window === 'no' ? 'refused' : undefined; w.ways.submit = o.submit === 'answers' ? undefined : o.submit; edit(w.io, (x) => { x.landOnSubmit = o.when === 'now'; }); await press(o.id); }
        else if (o.t === 'recover') { const rs = await s.recover().catch((e) => { if (!life.dead) throw e; return []; }); if (!life.dead) for (const r of rs) if (r.payment) count(`row ${r.advice.code}`); }
        if (life.dead || o.t === 'again') { s.stop(); s = await w.again(T); if (o.t !== 'again') count('killed'); } else life.at = Infinity;
      }
      check(what);
    }
    w.ways.window = w.ways.submit = undefined; edit(w.io, (x) => { x.offline = false; x.landOnSubmit = true; }); if (ops.length % 2) block(w.io);
    for (const i of [0, 1]) { const r = await press(i); assert.ok(r.ok || r.status === 'already-done', `the end: ${why(r)}`); } block(w.io); check('the end');
  } finally { s.stop(); }
}
const RUNS = Number(process.env.FC_RUNS ?? 60), SEED = process.env.FC_SEED ? Number(process.env.FC_SEED) : (Date.now() ^ (process.pid << 8)) >>> 0;
await fc.assert(fc.asyncProperty(fc.array(op, { minLength: 1, maxLength: 14, size: 'max' }), run), { numRuns: RUNS, seed: SEED, endOnFailure: !!process.env.FC_FAST });
ok(`${RUNS} random histories (seed ${SEED}): nobody was paid twice, and one press at the end is enough: ${[...seen].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);

{ // everything that left the start path: rows, results, errors. The recipient is in none of it, and neither are the bytes
  const been = new Set<unknown>(), parts: string[] = []; const walk = (x: unknown) => { if (typeof x === 'string') parts.push(x); if (typeof x !== 'object' || x === null || been.has(x)) return; been.add(x); for (const k of new Set([...Object.keys(x), ...(x instanceof Error ? ['message', 'stack', 'cause'] : [])])) walk((x as any)[k]); };
  walk(everything); const all = parts.join('\n'); for (const x of [BOB, EVE, 'one@', Buffer.from(BOB).toString('hex')]) assert.ok(!all.includes(x), 'a recipient got out'); assert.ok(parts.length > 1000);
  ok(`no recipient and no transaction bytes in any result, row or error (${parts.length} strings)`);
}
console.log(`transfer unit: ${passed} ok`);
process.exit(0); // (the turn of a wallet that never answers is still held: start/wallet.ts HOLD_MS)
