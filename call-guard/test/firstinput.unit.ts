// I640: one request under one name (requestId, a deployment), pressed again with other input. What goes, or went, is the transaction of the first press; the answer says so in words, in every
// way it can end, and says nothing of it where the input is the same or cannot be compared.
//   node test/firstinput.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Person, Device, SPEC as ONE, state } from './backup-first.fixture.ts';
import { memoryWorld } from './start.fixture.ts';
import { fingerprint, isFingerprint, otherInput, requestOf, sameRequest } from '../src/core/request.ts';
import { FINGERPRINT } from '../portable/format.ts';
import { PLAIN, PayDevice, SPEC, World, block, codeOf, until, wait, type Page } from './situations.fixture.ts';
import { SPEC as DEPLOY } from './deploy.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
/** What a page made after START shows: the sentence of the answer, and beside a success that of `earlier`. */
const shown = (r: any): string => (r.ok ? r.earlier?.advice.text ?? '' : r.advice.text), SAYS = /(바꾼 값은 보내지 않았어요|the changed one was not sent)/, says = (r: any, what: string, yes = true) => assert.equal(SAYS.test(shown(r)), yes, `${what}: ${r.ok ? 'ok' : codeOf(r)}: "${shown(r)}"`);
const ID = { requestId: 'deposit:room-7' }, put = (amount: bigint) => ({ ...ID, patchState: (x: any) => ({ ...x, amount }) });

/** A wallet that refuses the finished transaction, which can then be sent on (hooks.bytes). */
async function refusing(lang = 'ko') {
  const io = memoryWorld(), me = new Person(io), hooks: any = { bytes: true, nextState: (x: any) => x }; let d = new Device(io), s = await me.open(d, { hooks, opts: { lang } as any }); await me.ready(s); let c: any = (await s.joinAsNew(ONE, { amount: 0n } as any) as any).contract;
  const landed = () => Object.keys(io.read().landed).length;
  return { io, hooks, landed, get c() { return c; }, get s() { return s; }, amount: async () => (await state(s) as any).amount, no: async (f: () => Promise<any>) => { hooks.refuse = 'before'; const r = await f(); hooks.refuse = undefined; assert.equal(r.status, 'refused', codeOf(r)); assert.equal(landed(), 0); },
    reload: async () => { await s.stop(); s = await me.open(d = await d.died(), { hooks, opts: { lang } as any }); c = ((await s.join(ONE)) as any).contract; } };
}
for (const lang of ['ko', 'en']) for (const reload of [false, true]) test(`I640 refused, and pressed again with another amount${reload ? ' after a reload' : ''} (${lang}): the first one lands, and that is said`, async () => {
  const w = await refusing(lang); let n = 0; const press = (a: bigint) => w.c.callTxWith(put(a)).vote(`nonce-${++n}`); await w.no(() => press(500n)); if (reload) await w.reload();
  const r = await press(50n); assert.ok(r.ok, codeOf(r)); assert.deepEqual([await w.amount(), w.landed()], [500n, 1]); says(r, 'other'); assert.deepEqual([r.result.firstInput, r.earlier.firstInput, r.earlier.txId, r.earlier.outcome], [true, true, r.result.txId, 'stored']);
  const q = await press(50n); assert.ok(q.ok, codeOf(q)); assert.deepEqual([await w.amount(), w.landed(), q.earlier, q.result.firstInput], [50n, 2, undefined, undefined], 'and the next press goes with its own'); w.s.stop();
});
test('I640 the same input again says nothing; a value of patchState alone, with no other argument, does; so does an argument alone', async () => {
  for (const [what, first, then, yes] of [['the same', ['x', 1n], ['x', 1n], false], ['the same value put in', ['x', 5n], ['x', 5n], false], ['another value put in', ['x', 5n], ['x', 6n], true], ['another argument', ['x', 5n], ['y', 5n], true]] as const) {
    const w = await refusing(), press = ([arg, a]: readonly [string, bigint]) => w.c.callTxWith(put(a)).vote(arg); await w.no(() => press(first)); const r = await press(then); assert.ok(r.ok, codeOf(r)); assert.equal(w.landed(), 1); assert.equal(!!r.earlier, yes, what); says(r, what, yes); w.s.stop();
  }
  const w = await refusing(), patch = { patchState: (() => { let runs = 0; return (x: any) => { if (runs++ > 1) throw new Error('only once'); return { ...x, amount: 5n }; }; })() }; await w.no(() => w.c.callTxWith({ ...ID, ...patch }).vote('x'));
  const r = await w.c.callTxWith({ ...ID, ...patch }).vote('x'); assert.ok(r.ok && w.landed() === 1, 'a patch that throws now is no reason to make the request anew'); says(r, 'not comparable, and put in anew'); w.s.stop();
});
test('I640 in steps: the answer carries it on the step and on the whole', async () => {
  const w = await refusing(); let n = 0; const go = (a: bigint) => w.c.steps('deposit', { pay: (c: any) => c.callTxWith(put(a)).vote(`nonce-${++n}`) }); await w.no(() => go(500n));
  const r = await go(50n); assert.ok(r.ok, codeOf(r)); assert.deepEqual([await w.amount(), w.landed()], [500n, 1]); says(r, 'steps'); assert.ok(r.results[0].earlier.firstInput); w.s.stop();
});
test('I682 steps in two tabs with other values: the tab whose press did nothing is told that they are done, and that a changed value was not sent', async () => {
  const w = new World(), a = await w.page(); w.code = await w.p.ready(a.s); Object.assign(a.f, { nextState: (x: any) => ({ ...x, votes: x.votes + 1 }) }); const j: any = await a.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); const b = await w.page(a.d), k: any = await b.s.join(SPEC); assert.ok(k.ok); let go!: () => void; (a.f as any).prove = new Promise<void>((r) => { go = r; });
  const list = (x: string) => ({ one: (c: any) => c.callTx.reveal(x), two: (c: any) => c.callTx.claimItem(1n) }), first = j.contract.steps('s', list('500')); await wait(20); const n = b.s.rows.length; assert.equal((await k.contract.steps('s', list('50'))).ok, false); (a.f as any).prove = undefined; go(); assert.ok((await first).ok);
  await until('told', () => b.s.rows.slice(n).some((r: any) => /All 2 steps|모두 끝/.test(r.advice.text))); assert.match(b.s.rows.slice(n).map((r: any) => r.advice.text).join(' '), SAYS); w.stop();
});
test('I676 steps: a step that an earlier press did is not called again, and the answer says that a new value for it went nowhere; steps all done in one press say nothing', async () => {
  for (const cutAt of [0, 1]) {
    const w = await refusing(), sent: string[] = [], go = (a: string) => w.c.steps('pay', { one: (c: any) => c.callTx.vote(`one ${a}`), two: (c: any) => { if (cutAt === 1 && a === '500') throw new Error('the app stops here'); sent.push(a); return c.callTx.vote(`two ${a}`); } });
    if (cutAt === 0) { const r = await go('500'); assert.ok(r.ok, codeOf(r)); says(r, 'one press', false); assert.equal(r.earlier, undefined); }
    else { await assert.rejects(go('500')); assert.equal(w.landed(), 1); const r = await go('50'); assert.ok(r.ok, codeOf(r)); assert.deepEqual(sent, ['50']); says(r, 'the first was done before'); assert.equal(w.landed(), 2); } w.s.stop();
  }
});

const KEEP = { nextState: (x: any) => ({ ...x, votes: x.votes + 1 }) };
async function open(w = new World(), p?: Page) { const first = !p; p ??= await w.page(); if (first) w.code = await w.p.ready(p.s); Object.assign(p.f, KEEP); const j: any = first ? await p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }) : await p.s.join(SPEC), b: any = await p.s.join(PLAIN); assert.ok(j.ok && b.ok); return { w, p, c: j.contract, plain: b.contract }; }
type At = Awaited<ReturnType<typeof open>>;
const cut = async (p: Page, press: () => Promise<unknown>) => { const { life } = p.d; life.on = (what) => { if (what === 'answered') { life.dead = true; life.on = undefined; throw new Error('killed'); } }; void press().catch(() => {}); await until('it was cut', () => life.dead, 10_000); await wait(5); };
const elsewhere = async (a: At) => { a.p.s.stop(); a.p.closed = true; const d = await a.w.page(new PayDevice(a.w.bank)); a.w.disks.set(d.d, new Map()); assert.ok((await d.s.restoreBackup(null, a.w.code)).ok); return open(a.w, d); };
const WAYS: [string, (a: At, x: string) => Promise<any>][] = [
  ['a call', (a, x) => a.c.callTxWith(ID).reveal(x)], ['a call without private state', (a, x) => a.plain.callTxWith(ID).reveal(x)],
  ['a batch', (a, x) => a.c.batch([{ circuit: 'reveal', args: [x] }, { circuit: 'claimItem', args: [1n] }], ID)],
];
for (const [name, press] of WAYS) for (const device of [false, true]) test(`I640 ${name}: cut off after it landed, pressed again with another argument ${device ? 'on another device' : 'after a reload'}: stopped once, and the values are those of before`, async () => {
  for (const [x, yes] of [['50', true], ['500', false]] as const) { const a = await open(); await cut(a.p, () => press(a, '500')); const b = device ? await elsewhere(a) : await open(a.w, await a.w.again(a.p)), r = await press(b, x); assert.equal(r.status, 'already-done', codeOf(r)); says(r, x, yes); assert.equal(!!r.earlier.firstInput, yes); assert.ok((await press(b, x)).ok); a.w.stop(); }
});
test('I640 while it is on its way, on this page and in another tab, which then hears how it ended', async () => {
  const a = await open(), t = await open(a.w, await a.w.page(a.p.d)); let go!: () => void; (a.p.f as any).prove = new Promise<void>((r) => { go = r; }); const first = a.c.callTxWith(ID).reveal('500'); await wait(20);
  const here: any = await a.c.callTxWith(ID).reveal('50'), there: any = await t.c.callTxWith(ID).reveal('50'), same: any = await t.c.callTxWith(ID).reveal('500'); assert.deepEqual([here, there, same].map((r) => r.advice.code), Array(3).fill('previous-call-open')); says(here, 'here'); says(there, 'there'); says(same, 'the same', false);
  void t.c.callTxWith(ID).reveal('50'); await wait(5); (a.p.f as any).prove = undefined; go(); assert.ok((await first).ok); await until('the other tab says it', () => t.p.s.rows.some((r) => r.outcome === 'stored')); assert.match(t.p.s.rows.findLast((r) => r.outcome === 'stored')!.advice.text, SAYS); a.w.stop();
});
test('I640 not known to be other input: nothing is said. An argument that no text tells apart, and an entry of before', async () => {
  class Box { v: number; constructor(v: number) { this.v = v; } } const a = await open(); await cut(a.p, () => a.c.callTxWith(ID).reveal(new Box(1))); const b = await open(a.w, await a.w.again(a.p)), r = await b.c.callTxWith(ID).reveal(new Box(2)); assert.equal(r.status, 'already-done', codeOf(r)); says(r, 'a class', false); a.w.stop();
  const one = requestOf('c', [1n], 'n'), two = requestOf('c', [2n], 'n'), req = fingerprint(one)!, old = req.split('.').slice(0, 2).join('.'), e = (q: string) => ({ circuitId: 'c', req: q });
  assert.deepEqual([otherInput(e(req), one), otherInput(e(req), two), otherInput(e(old), two), otherInput(e(req), requestOf('c', undefined, 'n')), otherInput(e(req), requestOf('c', [2n], 'm'))], [false, true, false, false, false]); assert.equal(sameRequest(e(req), two), true);
  for (const q of [req, old]) assert.ok(isFingerprint(q) && FINGERPRINT.test(q)); assert.ok(!isFingerprint(`${req}.${'a'.repeat(64)}`)); assert.equal(fingerprint(requestOf('c', [1n]))!.split('.').length, 2, 'a request without a name is known by its arguments already');
  assert.equal(otherInput(e(fingerprint(requestOf('c', ['Zoë'], 'n'))!), requestOf('c', ['Zoe\u0308'], 'n')), false, 'one text in two Unicode forms');
});
test('I640 a deployment that landed unheard, pressed again with other arguments: the address is of the one before, and that is said', async () => {
  for (const [n, yes] of [[2, true], [1, false]] as const) {
    const a = await open(), spec = (k: number): any => ({ ...DEPLOY, privateStateId: 'owner', args: [k] }); await cut(a.p, () => a.p.s.deploy(spec(1))); const b = await open(a.w, await a.w.again(a.p)), r: any = await b.p.s.deploy(spec(n)); assert.equal(r.status, 'already-done', codeOf(r)); assert.ok(r.contractAddress);
    assert.equal(/(바꾼 값이 있으면 들어 있지 않아요|if you changed something this time, that is not in it)/.test(r.advice.text), yes, r.advice.text); a.w.stop();
  }
});
void block;

for (const [name, f] of tests) { try { await f(); } catch (e: any) { console.log(`RED ${name}\n   ${process.env.TRACE ? e.stack : e.message}`); process.exitCode = 1; continue; } console.log(`ok ${name}`); }
process.exit();
