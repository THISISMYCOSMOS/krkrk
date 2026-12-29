// start/steps.ts (I187-I189): contract.steps() over the fake world of test/steps.fixture.ts. What is asked every time: how often did
// each call land, and how many presses did it take? The contract takes whatever comes ('open') unless a scene says otherwise, so
// that a call made twice shows. First scene by scene, then the page killed before every one of its writes, then random histories.
//   node test/steps.unit.ts          FC_RUNS=1000 FC_SEED=1 node test/steps.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { ADVICE_CODES, SAY, textOf, type Advice } from '../start/advice.ts';
import { STEPS as RECORD, type Step, type StepsOutcome } from '../start/steps.ts';
import type { Recovery, StartSession } from '../start/index.ts';
import { edit, expire, statuses, type More } from './deploy.fixture.ts';
import { rawVault, type Hooks } from './start.fixture.ts';
import { Auction, Device, POINTS, SHORT, SPEC, STEPS, THREE, TIMING, cutAt, each, lands, memoryWorld, named, openOn, room } from './steps.fixture.ts';

let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const NAME = 'settle:77', PLAIN = { contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract };
const everything: unknown[] = []; const oneSentence = (a: Advice) => { assert.ok(ADVICE_CODES.includes(a.code)); assert.ok(a.text.length > 10 && !/[\n{}]/.test(a.text), a.text); };
type No = Extract<StepsOutcome, { ok: false }>;
const no = (r: StepsOutcome) => { assert.equal(r.ok, false, JSON.stringify(r, (_k, v) => (typeof v === 'bigint' ? String(v) : v))); oneSentence((r as No).advice); return r as No; };
const why = (r: StepsOutcome) => (r.ok ? 'ok' : `step ${r.step}: ${r.advice.code} ${(r.error as any)?.stack}`);
const yes = (r: StepsOutcome) => { assert.ok(r.ok, why(r)); return r as Extract<StepsOutcome, { ok: true }>; };
const said = (r: StepsOutcome) => { const x = no(r); return [x.step, x.of, x.status, x.advice.code, x.sendAgain]; };
const until = async (f: () => boolean | Promise<boolean>, what = 'it never came') => { for (let i = 0; i < 400; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail(what); };
const rest = (ms = 25) => new Promise((r) => setTimeout(r, ms));
const line = (rs: readonly Recovery[]) => rs.map((r) => { oneSentence(r.advice); return r.steps ? `${r.advice.code} ${r.steps.done}/${r.steps.of} ${r.sendAgain}` : r.advice.code; });
function world(o: { later?: boolean; guarded?: boolean; plain?: boolean } = {}) {
  const io = memoryWorld(), a = new Auction(io, o.guarded ?? false), rows: Recovery[] = []; if (o.later) edit(io, (w) => { w.landOnSubmit = false; });
  const w = { io, a, rows, d: new Device(io), hooks: {} as Hooks,
    /** A page: the session and the contract. */
    async page(fresh = false, more: More = {}, d: Device = w.d) { const s = await openOn(d, a, w.hooks, { timing: o.later ? SHORT : TIMING, ...more, opts: { onChange: (rs) => { rows.push(...rs); everything.push(rs); }, ...more.opts } }); everything.push(s.recovered); const j = o.plain ? await s.join(PLAIN) : null; if (j && !j.ok) throw j.error; return { s, c: j?.ok ? j.contract : await room(s, fresh) }; },
    async again(more: More = {}) { w.d = await w.d.died(); return w.page(false, more); } };
  return w;
}
const record = async (s: StartSession) => { for (const e of (await s.vault.list()).entries) if (e.privateStateId === RECORD) return s.vault.forContract(e.contractAddress).get(RECORD) as Promise<any>; return null; };

// ---- 1. the whole way, and what is written down when the bytes of each step go (I187)
for (const plain of [false, true]) {
  let written: any = null; const at: any[] = [], store = (v: any) => new Proxy(v, { get: (o, n) => (n === 'update' ? async (a: string, id: string, f: any) => { const x = await o.update(a, id, f); if (id === RECORD) written = await o.forContract(a).get(id); return x; } : typeof o[n] === 'function' ? o[n].bind(o) : o[n]) });
  const w = world({ plain }), { s, c } = await w.page(true, { store }); w.hooks.beforeSubmit = () => { at.push(written); }; assert.equal(await record(s), null);
  const r = yes(await c.steps(NAME, THREE)); w.hooks.beforeSubmit = undefined; assert.deepEqual(w.a.times(), [1, 1, 1]); assert.deepEqual(r.results.map((x) => x.result), STEPS.map((x) => `${x}(7)`)); assert.ok(r.results.every((x) => x.txId && w.io.read().landed[x.txId]));
  at.forEach((p, i) => { assert.deepEqual([p.name, p.of, p.done.length, p.going.length], [NAME, 3, i, 1]); assert.equal(p.going[0].txIds[0], r.results[i].txId); assert.deepEqual(p.going[0].result, { value: `${STEPS[i]}(7)` }); }); assert.equal(at.length, 3);
  const more = yes(await c.steps(NAME, THREE)); assert.deepEqual(more.results, r.results); s.stop(); const t = await w.again(); assert.deepEqual(line(t.s.recovered), []); let called = 0;
  assert.deepEqual(yes(await t.c.steps(NAME, each((x) => (y) => { called++; return y.callTx[x](7n); }))).results, r.results); assert.equal(called, 0); assert.deepEqual(w.a.times(), [1, 1, 1], 'pressed again and opened again: nothing is called');
  yes(await t.c.steps('settle:78', THREE)); assert.deepEqual(w.a.times(), [2, 2, 2], 'another name is other work'); t.s.stop();
}
ok('I187: each step is written down before its bytes go; done once: the same results again without a call, also when opened again; another name is other work; with and without private state');

// ---- 2. the nine points of docs/product/NEXT-FEATURES.md 5
for (const plain of [false, true]) for (const guarded of [true, false]) for (const point of POINTS) {
  const w = world({ guarded, plain }), what = `${point.name}${plain ? ', no private state' : ''}${guarded ? ', guarded' : ''}`, { s, c } = await w.page(true); await cutAt(w.d, w.a, point, () => c.steps(NAME, THREE)); s.stop(); lands(w.io);
  const t = await w.again(), n = point.step + 1; assert.deepEqual(line(t.s.recovered), [n < 3 ? `steps-left ${n}/3 true` : 'saved 3/3 false'], what); await rest(5); assert.equal(w.a.times().slice(n).join(''), '0'.repeat(3 - n), `${what}: I189: nothing goes by itself`);
  const r = yes(await t.c.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [1, 1, 1], what); assert.deepEqual(r.results.map((x) => x.result), STEPS.map((x) => `${x}(7)`), `${what}: the results too`); t.s.stop(); const u = await w.again(); assert.deepEqual(line(u.s.recovered), [], what); u.s.stop();
}
ok(`cut at each of nine points: opened again it says how far they are, one press finishes them, each landed once, and every result is there (${POINTS.length * 4} cuts)`);

// ---- 3. a step that fails stops the ones after it, and only that one goes again (I188, I189)
{
  const w = world({ guarded: true }), { s, c } = await w.page(true); w.a.made.clear(); let refuse = 'claimItem'; const list = each((x) => (y) => { w.hooks.refuse = x === refuse ? 'before' : undefined; return y.callTx[x](7n); });
  const r = no(await c.steps(NAME, list)); assert.deepEqual(said(r), [2, 3, 'refused', 'wallet-refused', true]); assert.deepEqual(r.results.map((x) => x.result), ['reveal(7)']); assert.deepEqual(w.a.times(), [1, 0, 0]);
  assert.deepEqual(line(await s.recover()), ['wallet-refused']); refuse = ''; yes(await c.steps(NAME, list)); assert.deepEqual(w.a.times(), [1, 1, 1]); s.stop();
  const v = world({ guarded: true }), p = await v.page(true); const bad = no(await p.c.steps(NAME, { reveal: THREE.reveal, claimProceeds: THREE.claimProceeds, claimItem: THREE.claimItem })); assert.deepEqual(said(bad).slice(0, 4), [2, 3, 'not-sent', 'contract-refused']); assert.deepEqual(line(await p.s.recover()), ['steps-left 1/3 true']); yes(await p.c.steps(NAME, THREE)); assert.deepEqual(v.a.times(), [1, 1, 1]); p.s.stop();
  // stopped by the person at the wallet or the proof
  const z = world(), q = await z.page(true, { timing: { ...TIMING, stallMs: 15 } }); let n = 0; const slow = each((x) => (y) => { z.hooks.prove = n++ === 1 ? new Promise(() => {}) : undefined; return y.callTx[x](7n); });
  const run = q.c.steps(NAME, slow); await until(() => z.rows.some((x) => x.cancel)); await z.rows.find((x) => x.cancel)!.cancel!(); assert.deepEqual(said(await run), [2, 3, 'not-sent', 'cancelled', true]); z.hooks.prove = undefined; yes(await q.c.steps(NAME, THREE)); assert.deepEqual(z.a.times(), [1, 1, 1]); q.s.stop();
  ok('I188, I189: refused by the wallet, by the contract, or stopped by the person: `step` says which one, those after it are not called, and the next press goes on from there');
}

// ---- 4. a step that is on its way: nothing after it is called
for (const plain of [false, true]) {
  const w = world({ later: true, plain }), { s, c } = await w.page(true), r = no(await c.steps(NAME, THREE)); assert.deepEqual([r.step, r.advice.code, r.sendAgain], [1, 'checking', false]);
  for (let i = 0; i < 2; i++) { const x = no(await c.steps(NAME, THREE)); assert.deepEqual([x.step, x.status], [1, 'waiting'], x.advice.code); } assert.deepEqual([...w.a.made.values()].filter((x) => x !== 'reveal'), [], 'I188: nothing after it was even made');
  // pressed with other arguments (without private state the guard would let both go)
  const o = no(await c.steps(NAME, each((x) => (y) => y.callTx[x](8n)))); assert.deepEqual([o.step, o.advice.code], [1, 'previous-call-open']); assert.equal(Object.keys(w.io.read().mempool).length, 1, 'the same one, and no other');
  s.stop(); const t = await w.again(); assert.deepEqual(line(t.s.recovered), ['checking']); w.rows.length = 0; lands(w.io); assert.deepEqual(line(await t.s.recover()), ['steps-left 1/3 true'], 'one row for it, not two'); edit(w.io, (x) => { x.landOnSubmit = true; }); yes(await t.c.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [1, 1, 1]); t.s.stop();
  // it never landed: its time is over
  const v = world({ later: true, plain }), p = await v.page(true); await p.c.steps(NAME, THREE); expire(v.io); edit(v.io, (x) => { x.landOnSubmit = true; }); assert.deepEqual(line(await p.s.recover()), ['did-not-land']); yes(await p.c.steps(NAME, THREE)); assert.deepEqual(v.a.times(), [1, 1, 1]); p.s.stop();
}
ok('I188: while a step is on its way nothing after it is called, nor the same step with other arguments; landed: "1 of 3" in one row; its time over: it goes again');

// ---- 5. what a person is told
{
  const w = world(), { s, c } = await w.page(true, { opts: { lang: 'ko' } }); await cutAt(w.d, w.a, POINTS[2], () => c.steps(NAME, THREE)); s.stop(); const t = await w.again({ opts: { lang: 'ko' } }), [row] = t.s.recovered;
  assert.equal(row.advice.text, '3단계 가운데 1단계까지 됐어요. 같은 버튼을 다시 누르면 다음 단계부터 이어서 해요.'); assert.deepEqual([row.outcome, row.steps], ['stored', { name: NAME, contractAddress: SPEC.contractAddress, privateStateId: SPEC.privateStateId, done: 1, of: 3 }]); assert.ok(Date.parse(row.pressedAt!));
  t.s.stop(); const u = await w.again(); assert.equal(u.s.recovered[0].advice.text, textOf('steps-left', 'en').replace('{done}', '1').replaceAll('{of}', '3'), 'until it was seen'); await u.s.recovered[0].acknowledge!(); assert.deepEqual(line(await u.s.recover()), []); u.s.stop(); const x = await w.again(); assert.deepEqual(line(x.s.recovered), [], 'seen'); yes(await x.c.steps(NAME, THREE)); x.s.stop();
  // the last one lands while the page is open and its press has stopped waiting
  const wake: (() => void)[] = []; (globalThis as any).addEventListener = (t: string, f: () => void) => { if (t === 'online') wake.push(f); }; // the watch asks again after some seconds; 'online' makes it ask now
  const v = world(), p = await v.page(true, { timing: { ...SHORT, watchMinMs: 5 }, opts: { lang: 'ko' } }); delete (globalThis as any).addEventListener; const r = no(await p.c.steps(NAME, each((q) => (y) => { edit(v.io, (k) => { k.landOnSubmit = q !== 'claimProceeds'; }); return y.callTx[q](7n); }))); assert.deepEqual([r.step, r.advice.code], [3, 'checking']);
  v.rows.length = 0; lands(v.io); await until(() => { wake.forEach((f) => f()); return v.rows.some((y) => y.steps); }); await rest(60); const told = v.rows.filter((y) => y.advice.kind === 'show'); assert.deepEqual(line(told), ['saved 3/3 false'], 'onChange says it once, and the call has no row of its own'); assert.equal(told[0].advice.text, SAY.stepsDone.ko.replace('{of}', '3')); yes(await p.c.steps(NAME, THREE)); assert.deepEqual(line(await p.s.recover()), []); assert.deepEqual(v.a.times(), [1, 1, 1]); p.s.stop();
  ok('told: "1 of 3 steps are done" until it was seen or gone on with; the last one landing while the page is open: "all 3 steps are done", once');
}

// ---- 6. wrong use, and what a function of the app throws
{
  const w = world(), { s, c } = await w.page(true); for (const [n, l] of [['', THREE], [' ', THREE], [1, THREE], [NAME, {}], [NAME, { a: 1 }], [NAME, undefined], [NAME, null], [NAME, Object.values(THREE)], [NAME, { 1: THREE.reveal }]] as any) await assert.rejects(c.steps(n, l), /call-guard\/start: steps\(name/);
  await assert.rejects(c.steps(NAME, { none: async () => undefined as any }), /made no call/); await assert.rejects(c.steps('two', { both: async (y) => { await y.callTx.reveal(7n); return y.callTx.claimItem(7n); } }), /one call in each step/); assert.deepEqual(w.a.times(), [1, 0, 0]);
  // what was done is written down all the same
  let called = 0; yes(await c.steps('two', { both: (y) => { called++; return y.callTx.reveal(7n); } })); assert.equal(called, 0); await assert.rejects(c.steps('mine', named('a b', THREE.reveal, async () => { throw new Error('the app itself'); })), /the app itself/); await assert.rejects(c.steps('after', { first: async (y) => { await y.callTx.reveal(7n); throw new Error('after it'); }, claimItem: THREE.claimItem }), /after it/); assert.deepEqual(w.a.times(), [3, 0, 0]);
  yes(await c.steps('after', { first: THREE.reveal, claimItem: THREE.claimItem })); assert.deepEqual(w.a.times(), [3, 1, 0]);
  const r = no(await c.steps('after', THREE)); assert.deepEqual(said(r).slice(2), ['not-sent', 'app-bug', false]); assert.equal(r.advice.text, SAY.stepsChanged.en); assert.deepEqual(w.a.times(), [3, 1, 0], 'the same name, and what is done has another one'); s.stop();
  ok('a wrong name or list, a step without a call or with two, and what the app itself throws come through, with what is done written down; the same name with another number of steps is not gone on with');
}

// ---- 7. results
{
  const w = world(), RET: Record<string, unknown> = { reveal: 10n ** 30n, claimItem: { id: new Uint8Array([1, 2]), of: ['a', null] }, claimProceeds: () => 1 }; w.hooks.returns = { value: 0 };
  const list = each((x) => (y) => y.callTx[x](7n)), sdk = (await import('./steps.fixture.ts')).sdkFor(w.a, w.hooks), as = { ...sdk, async createUnprovenCallTx(p: any, o: any) { const r = await sdk.createUnprovenCallTx(p, o); return { ...r, private: { ...r.private, result: RET[o.circuitId] } }; } };
  const { s, c } = await w.page(true, { sdk: as as any }), r = yes(await c.steps(NAME, list)); assert.deepEqual(r.results.map(({ txId: _, ...x }) => x), [{ result: RET.reveal }, { result: RET.claimItem }, { resultMissing: 'not-encodable' }]); s.stop();
  const t = await w.again(); assert.deepEqual(yes(await t.c.steps(NAME, list)).results, r.results); t.s.stop(); ok('results: big numbers and bytes as they were, also from the record; one that cannot be kept is said to be missing, and the step is done all the same');
}

// ---- 8. two presses, two tabs, and equal steps
{
  const w = world(), { s, c } = await w.page(true), t = await w.page(), rs = await Promise.all([c.steps(NAME, THREE), c.steps(NAME, THREE), t.c.steps(NAME, THREE)]); assert.equal(rs.filter((r) => r.ok).length, 1); for (const r of rs) if (!r.ok) assert.deepEqual([r.advice.code, r.sendAgain], ['previous-call-open', false]); assert.deepEqual(w.a.times(), [1, 1, 1]); yes(await t.c.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [1, 1, 1]); s.stop(); t.s.stop();
  // three equal calls are three steps, wherever it is cut
  for (const plain of [false, true]) for (const point of POINTS) { const v = world({ plain }), p = await v.page(true), equal = named('a b c', THREE.reveal, THREE.reveal, THREE.reveal); await cutAt(v.d, v.a, point, () => p.c.steps(NAME, equal)); p.s.stop(); lands(v.io); const q = await v.again(); yes(await q.c.steps(NAME, equal)); assert.deepEqual(v.a.times(), [3, 0, 0], `${point.name} ${plain}`); q.s.stop(); }
  ok('pressed twice at once, in one page or two tabs: once; three equal calls as three steps land three times, at each of nine cuts');
}

// ---- 9. other requests on the same private state
{
  // a request of another button landed with nobody looking: told by this press, not taken for a step
  const w = world({ later: true }), { s, c } = await w.page(true); await c.callTx.reveal(1n); lands(w.io); edit(w.io, (x) => { x.landOnSubmit = true; }); s.stop(); const t = await w.again(); assert.deepEqual(line(t.s.recovered), ['saved']); const r = yes(await t.c.steps(NAME, THREE)); assert.equal(r.results[0].earlier?.outcome, 'stored'); assert.deepEqual(w.a.times(), [2, 1, 1]); t.s.stop();
  // the very same request as the first step: it is that step (nobody was told of it), done once
  const v = world({ later: true }), p = await v.page(true); await p.c.callTx.reveal(7n); lands(v.io); edit(v.io, (x) => { x.landOnSubmit = true; }); p.s.stop(); const q = await v.again(); assert.equal(yes(await q.c.steps(NAME, THREE)).results[0].result, 'reveal(7)'); assert.deepEqual(v.a.times(), [1, 1, 1]); q.s.stop();
  // one the wallet had refused, another one, landed late: said, and the steps go on at the next press
  const z = world({ later: true }), y = await z.page(true); z.hooks.refuse = 'after-relay'; await y.c.callTx.claimItem(1n); z.hooks.refuse = undefined; lands(z.io); edit(z.io, (x) => { x.landOnSubmit = true; }); const f = no(await y.c.steps(NAME, THREE)); assert.deepEqual([f.step, f.sendAgain, f.advice.code], [1, true, 'refused-landed']); yes(await y.c.steps(NAME, THREE)); assert.deepEqual(z.a.times(), [1, 2, 1]); y.s.stop();
  ok('another request on the same private state: told beside the first step or before it, never taken for a step; the very same request, cut off and not told, is the step');
}

// ---- 10. a refused step that landed all the same
for (const refuse of ['before', 'after-relay'] as const) {
  const w = world({ later: true }), { s, c } = await w.page(true); w.hooks.refuse = refuse; const r = no(await c.steps(NAME, THREE)); assert.deepEqual([r.step, r.advice.code, r.sendAgain], [1, 'wallet-refused', true]); w.hooks.refuse = undefined; lands(w.io); edit(w.io, (x) => { x.landOnSubmit = true; });
  const x = yes(await c.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [1, 1, 1], refuse); assert.equal(x.results[0].result, 'reveal(7)'); s.stop();
}
ok('refused by the wallet, relayed all the same or not: the next press finds out, and the step is done once');

// ---- 11. another device
for (const when of ['landed', 'not yet'] as const) for (const plain of [false, true]) {
  const w = world({ plain }), { s, c } = await w.page(true, { timing: SHORT }); yes(await c.steps('before', { reveal: (y) => y.callTx.reveal(0n) })); w.a.made.clear(); const late = each((x) => (y) => { edit(w.io, (k) => { k.landOnSubmit = x !== 'claimItem'; }); return y.callTx[x](7n); });
  const r = no(await c.steps(NAME, late)); assert.deepEqual([r.step, r.advice.code], [2, 'checking']); const mid = await s.makeBackup(); if (!mid.ok) throw 0; s.stop(); if (when === 'landed') { lands(w.io); edit(w.io, (x) => { x.landOnSubmit = true; }); }
  const d = new Device(w.io); w.rows.length = 0; const b = await openOn(d, w.a, {}, { timing: when === 'landed' ? TIMING : SHORT, opts: { onChange: (rs) => { w.rows.push(...rs); } } }); assert.ok((await b.restoreBackup(mid.file, mid.code)).ok);
  assert.ok(line(w.rows).includes(when === 'landed' ? 'steps-left 2/3 true' : 'checking'), `${when}, plain ${plain}: ${line(w.rows)}`); const j = plain ? await b.join(PLAIN) : null, bc = j?.ok ? j.contract : await room(b);
  if (when === 'not yet') { const x = no(await bc.steps(NAME, THREE)); assert.equal(x.step, 2); assert.equal([...w.a.made.values()].filter((y) => y !== 'reveal' && y !== 'claimItem').length, 0); assert.equal(Object.keys(w.io.read().mempool).length, 1, 'the very same transaction'); lands(w.io); edit(w.io, (k) => { k.landOnSubmit = true; }); }
  const y = yes(await bc.steps(NAME, THREE)); assert.deepEqual(y.results.map((x) => x.result), STEPS.map((x) => `${x}(7)`)); assert.deepEqual(w.a.times(), [1, 1, 1], when);
  assert.equal((await b.restoreBackup(mid.file, mid.code)).advice.code, 'backup-older'); yes(await bc.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [1, 1, 1], 'an older file takes nothing away'); b.stop();
}
ok('I187: another device with the backup knows the steps that are done, says how far they are, and settles the one that was on its way; an older file takes nothing away');

// ---- 11b. without private state the guard of the new device is given the call by the record; and a call that another request went past
{
  const move = async (w: ReturnType<typeof world>, s: StartSession, more: More = {}) => { const f = await s.makeBackup(); if (!f.ok) throw f.advice; s.stop(); w.d = new Device(w.io); const b = await openOn(w.d, w.a); assert.ok((await b.restoreBackup(f.file, f.code)).ok); b.stop(); return w.again(more); };
  const now = (w: ReturnType<typeof world>, on = true) => edit(w.io, (x) => { x.landOnSubmit = on; });
  // refused twice. Pressed again at once the same transaction goes (I170): one refused call. Once the refusal is older than its window the press makes a new one: two of them
  for (const calls of [1, 2]) {
    const refused = async (w: ReturnType<typeof world>, how: Hooks['refuse']) => { const { s, c } = await w.page(true, { timing: { ...TIMING, refusedSettleMs: calls === 1 ? 600_000 : 5 } }); w.hooks.refuse = how; for (let i = 0; i < 2; i++) { assert.equal(no(await c.steps(NAME, THREE)).advice.code, 'wallet-refused'); if (calls === 2) await rest(); } w.hooks.refuse = undefined; assert.equal(w.a.made.size, calls); return s; };
    const w = world({ plain: true }), t = await move(w, await refused(w, 'before')); await rest(); yes(await t.c.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [1, 1, 1], `refused there, twice (${calls}): goes here at the first press`); assert.deepEqual((await w.d.journal.list()).entries.filter((e) => !t.s.guard.toldOf(e)).map((e) => [!!e.slot, !!e.refused, e.noResend]), Array(calls).fill([true, true, undefined]), 'and this guard still looks out for each of them'); t.s.stop();
    // and the node has them all; one lands: it is the step, which is not called once more
    const z = world({ plain: true }); now(z, false); const m = await move(z, await refused(z, 'after-relay')), first = [...z.a.made.keys()][0];
    edit(z.io, (x) => { delete x.mempool[first]; x.landed[first] = 1; x.landOnSubmit = true; }); yes(await m.c.steps(NAME, THREE)); assert.deepEqual(z.a.times(), [1, 1, 1]); assert.equal(z.a.made.size, calls + 2); m.s.stop();
  }
  const v = world({ plain: true, later: true }), p = await v.page(true); await p.c.steps(NAME, THREE); const q = await move(v, p.s, { timing: SHORT }); const o = no(await q.c.steps(NAME, each((x) => (k) => k.callTx[x](8n)))); assert.deepEqual([o.step, o.advice.code], [1, 'previous-call-open'], 'other arguments'); assert.equal(v.a.made.size, 1);
  for (let i = 0; i < 2; i++) assert.equal(no(await q.c.steps(NAME, THREE)).status, 'waiting'); assert.equal(v.a.made.size, 1); lands(v.io); now(v); assert.deepEqual(yes(await q.c.steps(NAME, THREE)).results.map((x) => x.result), STEPS.map((x) => `${x}(7)`)); assert.deepEqual(v.a.times(), [1, 1, 1]); q.s.stop();
  // the wallet took it, then would not send it once more, and another request went past it (I174). That one was refused too: the step's own
  // bytes go once more. It landed: the step is held, and says until when. Either way it is not made anew while the first one can land
  for (const other of ['refused', 'landed'] as const) {
    const g = world({ later: true }), h = await g.page(true); no(await h.c.steps(NAME, THREE)); g.hooks.refuse = 'before'; await h.s.recover(); const reveal = [...g.a.made.keys()][0]; assert.ok((await g.d.journal.list()).entries[0].noResend);
    if (other === 'landed') { g.hooks.refuse = undefined; now(g); } assert.equal((await h.c.callTx.claimItem(1n)).ok, other === 'landed'); now(g, false); g.hooks.refuse = undefined;
    assert.equal((await g.d.journal.list()).entries.filter((e) => e.slot && e.circuitId === 'reveal').length, 1, 'another request went past it');
    { const r = no(await h.c.steps(NAME, each((x) => (k) => k.callTx[x](8n)))); assert.deepEqual([r.step, r.advice.code], [1, 'previous-call-open'], 'nor with other arguments'); }
    for (let i = 0; i < 2; i++) { const r = no(await h.c.steps(NAME, THREE)); assert.deepEqual([r.step, r.status, r.advice.code, r.sendAgain], [1, 'waiting', other === 'landed' || i ? 'previous-call-open' : 'checking', false], why(r)); if (other === 'landed' || !i) assert.match(r.advice.text, other === 'landed' ? /took this same request before and refused it later.*about \d+ minutes at most/ : /of this same request, made before, is being sent on/); }
    assert.equal([...g.a.made.values()].filter((x) => x === 'reveal').length, 1, other); const n = other === 'landed' ? 1 : 0; // (the item of that other request)
    if (other === 'landed') { expire(g.io); now(g); yes(await h.c.steps(NAME, THREE)); } else { lands(g.io); now(g); yes(await h.c.steps(NAME, THREE)); assert.ok(g.io.read().landed[reveal], 'the very same transaction'); }
    assert.deepEqual(g.a.times(), [1, 1 + n, 1]); h.s.stop();
  }
  // the same, but the other request never got a transaction of its own (its proof failed): the step's own bytes go once more, and that is the step (I174)
  { const u = world({ later: true }), k = await u.page(true); no(await k.c.steps(NAME, THREE)); u.hooks.refuse = 'before'; await k.s.recover(); const [e] = (await u.d.journal.list()).entries; assert.ok(e.noResend && !e.refused, 'refused when it was sent again');
    u.hooks.refuse = undefined; u.hooks.prove = Promise.reject(new Error('the proof server is gone')); u.hooks.prove.catch(() => {}); assert.equal((await k.c.callTx.claimItem(1n)).ok, false); u.hooks.prove = undefined; assert.deepEqual((await u.d.journal.list()).entries.map((x) => [x.id === e.id, !!x.slot, !!x.refused]), [[true, true, true]], 'it stepped aside');
    lands(u.io); now(u); yes(await k.c.steps(NAME, THREE)); assert.deepEqual(u.a.times(), [1, 1, 1]); assert.equal([...u.a.made.values()].filter((x) => x === 'reveal').length, 1); k.s.stop(); }
  ok('I188: a call without private state goes on at the new device as it would have at the old one; a call the wallet had taken is waited for also when another request went past it');
}

// ---- 12. the record and the journal do not say the same
{
  const w = world({ later: true }), { s, c } = await w.page(true); await c.steps(NAME, THREE); s.stop(); w.d.journal.m.clear(); // the journal is gone; the transaction can still land
  const t = await w.again(); assert.deepEqual([no(await t.c.steps(NAME, THREE)).step, no(await t.c.steps(NAME, THREE)).status], [1, 'waiting']); assert.equal(w.a.made.size, 1, 'I188: not called again while the chain could still take the first one'); edit(w.io, (x) => { x.offline = true; }); assert.deepEqual(no(await t.c.steps(NAME, THREE)).sendAgain, false); edit(w.io, (x) => { x.offline = false; x.landOnSubmit = true; }); lands(w.io); yes(await t.c.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [1, 1, 1]); t.s.stop();
  const v = world({ later: true }), p = await v.page(true); await p.c.steps(NAME, THREE); p.s.stop(); v.d.journal.m.clear(); expire(v.io); edit(v.io, (x) => { x.landOnSubmit = true; }); const q = await v.again(); yes(await q.c.steps(NAME, THREE)); assert.deepEqual(v.a.times(), [1, 1, 1], 'its time is over'); q.s.stop();
  // the record is gone: the guard still holds the step that nobody was told of
  const z = world(), y = await z.page(true); await cutAt(z.d, z.a, POINTS[2], () => y.c.steps(NAME, THREE)); y.s.stop(); const u = await z.again(), at = (await u.s.vault.list()).entries.find((e) => e.privateStateId === RECORD)!; await rawVault(u.s.vault).forContract(at.contractAddress).remove(RECORD); u.s.stop(); const f = await z.again(); yes(await f.c.steps('other', { claimItem: THREE.claimItem })); f.s.stop();
  // the vault takes no record (a full disk): nothing is sent that is not written down; once there is room it goes on
  let full = 0; const k = world(), store = (v: any) => new Proxy(v, { get: (o, n) => (n === 'update' ? (a: string, id: string, f: any) => (id === RECORD && --full === 0 ? Promise.reject(new Error('full')) : o.update(a, id, f)) : typeof o[n] === 'function' ? o[n].bind(o) : o[n]) }), g = await k.page(true, { store });
  for (let at = 1, stopped = 0; ; at++) { full = at; const r = await g.c.steps(`full ${at}`, THREE), over = full > 0; full = 0; if (!r.ok) { stopped++; assert.ok(['not-sent', 'refused' /* its journal entry was there already: kept, and the chain is asked first */].includes(r.status!) && r.sendAgain && r.advice.code !== 'wallet-refused', `write ${at}: ${why(r)}`); assert.deepEqual(k.a.times(), STEPS.map((_, i) => at - 1 + Number(i < r.step - 1)), `write ${at}: the step it stopped at was not sent`); for (const x of await g.s.recover()) assert.ok(!x.advice.text.startsWith(textOf('wallet-refused', 'en')) && !x.advice.text.startsWith(textOf('wallet-refused', 'ko')), `write ${at}: nobody refused it (I396)`); yes(await g.c.steps(`full ${at}`, THREE)); } assert.deepEqual(k.a.times(), [at, at, at], `write ${at} failed`); if (over) { assert.ok(at > 9 && stopped === 6, `${at} ${stopped}`); break; } }
  g.s.stop();
  ok('one of the two places is gone: with the record alone the chain is asked with its transaction ids, and nothing is called while it could still land; a step that cannot be written down is not sent');
}

// ---- 13. applied in part
{
  const w = world({ later: true }), { s, c } = await w.page(true); await c.steps(NAME, THREE); for (const id of w.a.made.keys()) statuses.set(id, 'FailFallible'); lands(w.io); edit(w.io, (x) => { x.landOnSubmit = true; }); for (let i = 0; i < 2; i++) { const r = no(await c.steps(NAME, THREE)); assert.deepEqual([r.step, r.advice.code, r.sendAgain], [1, 'partly-landed', false]); } assert.equal(w.a.made.size, 1);
  s.stop(); w.d.journal.m.clear(); const t = await w.again(), g = no(await t.c.steps(NAME, THREE)); assert.deepEqual([g.step, g.advice.code, g.sendAgain], [1, 'partly-landed', false], 'known from the chain alone too'); assert.equal(w.a.made.size, 1); t.s.stop(); statuses.clear();
  // without private state, on another device
  const v = world({ later: true, plain: true }), p = await v.page(true); await p.c.steps(NAME, THREE); const f = await p.s.makeBackup(); if (!f.ok) throw 0; p.s.stop(); for (const id of v.a.made.keys()) statuses.set(id, 'FailFallible'); lands(v.io); edit(v.io, (x) => { x.landOnSubmit = true; });
  v.d = new Device(v.io); const b = await openOn(v.d, v.a); assert.ok((await b.restoreBackup(f.file, f.code)).ok); b.stop(); const q = await v.again(); for (let i = 0; i < 2; i++) { const r = no(await q.c.steps(NAME, THREE)); assert.deepEqual([r.step, r.advice.code, r.sendAgain], [1, 'partly-landed', false]); } assert.equal(v.a.made.size, 1); statuses.clear(); q.s.stop();
  // I244: the person ends it ("OK"): the step is made anew at the next press, once. Where the guard has it, where only the record of the steps does, and without private state
  for (const how of ['row', 'press', 'record', 'plain'] as const) {
    const y = world({ later: true, ...(how === 'plain' ? { plain: true } : {}) }), one = await y.page(true); await one.c.steps(NAME, THREE); for (const id of y.a.made.keys()) statuses.set(id, 'FailFallible'); lands(y.io); edit(y.io, (x) => { x.landOnSubmit = true; });
    let page = one; if (how === 'record') { one.s.stop(); y.d.journal.m.clear(); page = await y.again(); }
    const r = no(await page.c.steps(NAME, THREE)); assert.deepEqual([r.advice.code, typeof r.acknowledge], ['partly-landed', 'function'], how); const row = (await page.s.recover()).find((x) => x.advice.code === 'partly-landed'); assert.equal(!!row, how !== 'record', how);
    await (how === 'row' ? row!.acknowledge! : r.acknowledge!)(); assert.deepEqual((await page.s.recover()).map((x) => x.advice.code), [], how); assert.equal(y.a.made.size, 1); const all = await page.c.steps(NAME, THREE); assert.ok(all.ok, `${how}: ${(all as any).advice?.code} ${(all as any).error}`); assert.equal(y.a.made.size, 4, how); page.s.stop(); statuses.clear();
  }
  ok('a step that landed in part stops there, and nothing after it is called; also where only the record of the steps knows it');
}

// ---- 14. batch and callTxWith as steps
{
  const w = world(), { s, c } = await w.page(true), keys = new Map([['aa'.repeat(32), 'bb'.repeat(32)]]); yes(await c.steps(NAME, { reveal: (y) => y.callTxWith({ additionalCoinEncPublicKeyMappings: keys }).reveal(7n), claimItem: THREE.claimItem })); assert.deepEqual(w.a.times(), [1, 1, 0]); await assert.rejects(c.steps('b', { two: (y) => y.batch([{ circuit: 'nope' }, { circuit: 'reveal' }]) }), /no circuit "nope"/); s.stop();
  { const got: unknown[] = [], v = world(), T: More = {}; const inner = (await import('./steps.fixture.ts')).sdkFor(v.a, v.hooks); T.sdk = { ...inner, async createUnprovenCallTx(p: any, o: any) { got.push(o.args); return inner.createUnprovenCallTx(p, o); } } as any; const x = await v.page(true, T), row = [1n];
    yes(await x.c.steps(NAME, { reveal: (y) => { const r = y.callTx.reveal(row as any); row[0] = 2n; return r; }, claimItem: THREE.claimItem })); assert.deepEqual(got[0], [[1n]]); x.s.stop(); } // I313
  ok('callTxWith() is a step; a wrong batch() comes through; I313: a step sends the arguments of the moment it was called with');
}

// ---- 15. killed before every one of its writes and hand-overs
{
  let cuts = 0;
  for (const plain of [false, true]) for (const when of ['now', 'never'] as const) for (let cut = 0; ; cut++) {
    const w = world({ plain }), { s, c } = await w.page(true, { timing: when === 'now' ? TIMING : { ...SHORT, waitMs: 30 } }), life = w.d.life; if (when === 'never') edit(w.io, (x) => { x.landOnSubmit = false; }); life.at = life.steps.length + cut; const p = c.steps(NAME, THREE).catch(() => null); if (when === 'never') await Promise.race([p, until(() => life.dead)]); await p; const dead = life.dead; s.stop(); if (when === 'never') expire(w.io); edit(w.io, (x) => { x.landOnSubmit = true; });
    const t = await w.again(), what = `${when}${plain ? ', no private state' : ''}, cut ${cut} (${life.steps.at(-1)})`; await rest(1); const before = w.a.times(); for (const x of t.s.recovered) await x.acknowledge?.(); // (what the person was told of and put away takes no step with it)
    const r = await t.c.steps(NAME, THREE); assert.ok(r.ok, `${what}: one press is enough: ${why(r)}`); assert.deepEqual(w.a.times(), [1, 1, 1], `${what}, ${before} when opened`); assert.deepEqual(r.results.map((x) => x.result), STEPS.map((x) => `${x}(7)`), what); t.s.stop(); if (!dead) break; cuts++;
  }
  assert.ok(cuts > 60, `${cuts}`); ok(`killed before each of its writes and hand-overs (${cuts} cuts), landed or not: one press more, and each step landed exactly once with its result`);
}

// ---- 15a. equal steps cut before every write; what another tab has done since; the very same call of other steps that is still on its way
{
  const equal = named('a b c', THREE.reveal, THREE.reveal, THREE.reveal); let cuts = 0;
  for (let cut = 0; ; cut++) {
    const w = world(), { s, c } = await w.page(true), life = w.d.life; life.at = life.steps.length + cut; await c.steps(NAME, equal).catch(() => null); const dead = life.dead; s.stop(); const t = await w.again();
    const rows = line(t.s.recovered); if (rows.some((x) => x.startsWith('steps-left'))) assert.equal(rows.length, 1, `cut ${cut}: one row, not "it did not land" beside it: ${rows}`); const r = await t.c.steps(NAME, equal); assert.ok(r.ok, `cut ${cut}: one press is enough: ${why(r)}`); assert.deepEqual(w.a.times(), [3, 0, 0], `cut ${cut}`); t.s.stop(); if (!dead) break; cuts++;
  }
  const w = world(), a = await w.page(true), b = await w.page(); w.hooks.refuse = 'before'; no(await a.c.steps(NAME, THREE)); w.hooks.refuse = undefined; yes(await b.c.steps(NAME, THREE)); let called = 0; yes(await a.c.steps(NAME, each((x) => (y) => { called++; return y.callTx[x](7n); }))); assert.equal(called, 0, 'the other tab went on to the end'); assert.deepEqual(w.a.times(), [1, 1, 1]); a.s.stop(); b.s.stop();
  // the same, where this tab had no room to write what it had done
  let full = false; const f = world(), store = (v: any) => new Proxy(v, { get: (o, n) => (n === 'update' ? (x: string, id: string, g: any) => (id === RECORD && full ? Promise.reject(new Error('full')) : o.update(x, id, g)) : typeof o[n] === 'function' ? o[n].bind(o) : o[n]) }), g = await f.page(true, { store }), h = await f.page();
  f.hooks.afterSubmit = () => { full = true; }; assert.equal(no(await g.c.steps(NAME, THREE)).step, 2); f.hooks.afterSubmit = undefined; assert.deepEqual(f.a.times(), [1, 0, 0]); yes(await h.c.steps(NAME, THREE)); full = false; yes(await g.c.steps(NAME, THREE)); assert.deepEqual(f.a.times(), [1, 1, 1], 'an older record in this tab takes nothing away'); g.s.stop(); h.s.stop();
  // two tabs at once: one of them does it, and the functions of the other are not even called
  for (let i = 0; i < 6; i++) { const t = world(), x = await t.page(true), y = await t.page(); let n = 0; const one: Step = (z) => { n++; return THREE.reveal(z); }, list = named('a b c', one, one, one), rs = await Promise.all([x.c.steps(NAME, list), new Promise((r) => setTimeout(r, i * 4)).then(() => y.c.steps(NAME, list))]); assert.ok(rs.some((r) => r.ok)); assert.deepEqual([n, ...t.a.times()], [3, 3, 0, 0], `two tabs, ${i * 4} ms apart`); x.s.stop(); y.s.stop(); }
  // cut once more while it is being opened, when a step had landed and nobody was told
  let twice = 0; for (let cut = 0; ; cut++) {
    const t = world(), x = await t.page(true); await cutAt(t.d, t.a, POINTS[2], () => x.c.steps(NAME, equal)); x.s.stop(); t.d = await t.d.died(); const life = t.d.life; life.at = cut; const y = await openOn(t.d, t.a).catch(() => null); const dead = life.dead; y?.stop(); const z = await t.again(), r = await z.c.steps(NAME, equal);
    assert.ok(r.ok, `cut ${cut} while opening: ${why(r)}`); assert.deepEqual(t.a.times(), [3, 0, 0], `cut ${cut} while opening`); z.s.stop(); if (!dead) break; twice++;
  } assert.ok(twice > 2, String(twice));
  for (const together of [true, false]) for (const plain of [false, true]) {
    const v = world({ later: true, plain }), { s, c } = await v.page(true), one = () => c.steps(NAME, { reveal: THREE.reveal }), two = () => c.steps('settle:78', { reveal: THREE.reveal }); if (together) await Promise.all([one(), two()]); else { no(await one()); no(await two()); }
    lands(v.io); edit(v.io, (x) => { x.landOnSubmit = true; }); for (const go of [two, one]) { let r = await go(); if (!r.ok && r.sendAgain) r = await go(); yes(r); } assert.deepEqual(v.a.times(), [2, 0, 0], `two pieces of work, two calls (${together ? 'pressed together' : 'one after the other'}, ${plain})`); s.stop();
  }
  // pressed together, the second still looking at the journal when the first one goes, and the page dies when that is in a block: it is of one of them only
  for (const plain of [false, true]) {
    const v = world({ plain }), { s, c } = await v.page(true); const j = v.d.journal, list = j.list.bind(j); let looks = 0; j.list = async () => { if (n === 2 && ++looks === 2) await rest(60); return list(); }; let n = 0; await cutAt(v.d, v.a, POINTS[2], () => { let both!: () => void; const met = new Promise<void>((r) => { both = r; }), step: Step = async (y) => { if (++n === 2) both(); await met; return y.callTx.reveal(7n); }; return Promise.all([c.steps(NAME, { reveal: step }), c.steps('settle:78', { reveal: step })]); }); s.stop(); const t = await v.again();
    for (const n of [NAME, 'settle:78']) { let r = await t.c.steps(n, { reveal: THREE.reveal }); if (!r.ok && r.sendAgain) r = await t.c.steps(n, { reveal: THREE.reveal }); yes(r); } assert.deepEqual(v.a.times(), [2, 0, 0], `two pieces of work, cut together (${plain})`); t.s.stop();
  }
  ok(`three equal steps cut before every write (${cuts} cuts): one press more, three landings, one row; what another tab did is not done again; the same call of other work that is on its way is not taken for this one`);
}

// ---- 15b. cut twice; and other steps that make the very same calls
{
  let n = 0;
  for (let one = 12; one < 40; one++) for (let two = 0; two < 12; two++) {
    const w = world(), what = `cut at ${one}, then at ${two}`; let { s, c } = await w.page(true); w.d.life.at = w.d.life.steps.length + one; await c.steps(NAME, THREE).catch(() => null); s.stop(); ({ s, c } = await w.again());
    w.d.life.at = w.d.life.steps.length + two; await c.steps(NAME, THREE).catch(() => null); const dead = w.d.life.dead; s.stop(); ({ s, c } = await w.again()); yes(await c.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [1, 1, 1], what); s.stop(); n++; if (!dead) break;
  }
  for (const plain of [false, true]) for (const point of POINTS) {
    const w = world({ plain }), { s, c } = await w.page(true); await cutAt(w.d, w.a, point, () => c.steps(NAME, THREE)); s.stop(); lands(w.io); const t = await w.again(); let r = await t.c.steps('settle:78', THREE); if (!r.ok && r.sendAgain) r = await t.c.steps('settle:78', THREE);
    yes(r); yes(await t.c.steps(NAME, THREE)); assert.deepEqual(w.a.times(), [2, 2, 2], `${point.name} ${plain}`); t.s.stop();
  }
  const w = world(), { s, c } = await w.page(true); for (let i = 0; i < 4; i++) await Promise.all([c.steps(NAME, THREE), c.steps('settle:78', THREE)]); yes(await c.steps(NAME, THREE)); yes(await c.steps('settle:78', THREE)); assert.deepEqual(w.a.times(), [2, 2, 2]); s.stop();
  ok(`cut twice (${n} pairs): each step landed once; two pieces of work that make the very same calls, one of them cut off, or pressed at the same moment: each has its own three`);
}

// ---- 16. random histories of one device at a time, moved with backups
type Op = { t: 'press'; n: 0 | 1; wallet: 'answers' | 'refuses' | 'relays and refuses'; when: 'now' | 'later'; cut: number | null } | { t: 'block' | 'expire' | 'offline' | 'again' | 'move' } | { t: 'recover' | 'other'; cut: number | null };
const cut = fc.oneof({ weight: 2, arbitrary: fc.constant(null) }, { weight: 1, arbitrary: fc.nat(60) });
const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 7, arbitrary: fc.record({ t: fc.constant('press' as const), n: fc.constantFrom(0 as const, 0 as const, 1 as const), wallet: fc.constantFrom('answers' as const, 'answers' as const, 'answers' as const, 'refuses' as const, 'relays and refuses' as const), when: fc.constantFrom('now' as const, 'now' as const, 'later' as const), cut }) },
  { weight: 4, arbitrary: fc.record({ t: fc.constantFrom('block' as const, 'block' as const, 'expire' as const, 'offline' as const, 'again' as const, 'move' as const) }) }, { weight: 2, arbitrary: fc.record({ t: fc.constantFrom('recover' as const, 'other' as const), cut }) });
const seen = new Map<string, number>(), count = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);
async function run(ops: Op[], plain: boolean) {
  const w = world({ plain }), NAMES = ['one', 'two'], T: More = { timing: { ...SHORT, waitMs: 25 } }; let { s, c } = await w.page(true, T); const total = [0, 0];
  // each of the two pieces of work has arguments of its own, so the chain can tell their calls apart
  const args = new Map<string, string>(), inner = (await import('./steps.fixture.ts')).sdkFor(w.a, w.hooks); T.sdk = { ...inner, async createUnprovenCallTx(p: any, o: any) { const r = await inner.createUnprovenCallTx(p, o); args.set((r.private.unprovenTx as any).id, `${o.circuitId}(${o.args.join()})`); return r; } } as any; s.stop(); ({ s, c } = await w.again(T));
  // lied: the wallet said it refused these, and the node has them. The next press goes past one (the guard's rule, I35), so it can land beside the call that did the step; any other lands once
  const lied = new Set<string>(); w.hooks.afterSubmit = (id) => { if (w.hooks.refuse === 'after-relay') lied.add(id); };
  const landings = (i: number) => STEPS.map((x) => Object.keys(w.io.read().landed).filter((id) => args.get(id) === `${x}(${i})`)), times = (i: number) => landings(i).map((ids) => (ids.length ? Math.max(1, ids.filter((id) => !lied.has(id)).length) : 0)), list = (i: number) => each((x) => (y) => y.callTx[x](BigInt(i)));
  const check = (what: string) => { for (const i of [0, 1]) { const n = times(i); assert.ok(n.every((x, k) => x <= 1 && (k === 0 || x <= n[k - 1])), `${what}: ${NAMES[i]} landed ${n}`); assert.ok(n.reduce((a, b) => a + b) >= total[i], what); } };
  const press = async (i: number) => { const r = await c.steps(NAMES[i], list(i)); everything.push(r); if (!w.d.life.dead) { const n = r.ok ? 3 : r.results.length; assert.ok(times(i).slice(0, n).every((x) => x === 1), `said ${n} are done, landed ${times(i)}`); total[i] = Math.max(total[i], n); count(r.ok ? 'done' : `${r.advice.code} at ${r.step}`); } return r; };
  try {
    for (const [n, o] of ops.entries()) {
      const what = `step ${n} ${JSON.stringify(o)}`, life = w.d.life;
      if (o.t === 'block') lands(w.io); else if (o.t === 'expire') expire(w.io); else if (o.t === 'offline') edit(w.io, (x) => { x.offline = !x.offline; });
      else if (o.t === 'move') { edit(w.io, (x) => { x.offline = false; }); const b = await s.makeBackup(); if (b.ok) { s.stop(); w.d = new Device(w.io); const g = await openOn(w.d, w.a, w.hooks, T); const r = await g.restoreBackup(b.file, b.code); assert.ok(r.ok, `${what}: ${r.advice.code}`); g.stop(); ({ s, c } = await w.again(T)); count('moved'); } }
      else {
        life.at = 'cut' in o && o.cut !== null ? life.steps.length + o.cut : Infinity;
        if (o.t === 'press') { w.hooks.refuse = o.wallet === 'refuses' ? 'before' : o.wallet === 'answers' ? undefined : 'after-relay'; edit(w.io, (x) => { x.landOnSubmit = o.when === 'now'; }); await press(o.n).catch((e) => { if (!life.dead) throw e; }); }
        else if (o.t === 'other') { w.hooks.refuse = undefined; await c.callTx.reveal(99n); } else if (o.t === 'recover') { const rs = await s.recover().catch((e) => { if (!life.dead) throw e; return []; }); if (!life.dead) for (const r of rs) if (r.steps) { const i = NAMES.indexOf(r.steps.name); assert.ok(times(i).slice(0, r.steps.done).every((x) => x === 1), `${what}: a row said ${r.steps.done}, landed ${times(i)}`); count(`row ${r.steps.done}/3`); } }
        if (life.dead || o.t === 'again') { s.stop(); const off = w.io.read().offline; edit(w.io, (x) => { x.offline = false; }); ({ s, c } = await w.again(T)); edit(w.io, (x) => { x.offline = off; }); if (o.t !== 'again') count('killed'); } else life.at = Infinity;
      }
      check(what);
    }
    w.hooks.refuse = undefined; edit(w.io, (x) => { x.offline = false; x.landOnSubmit = true; }); lands(w.io); s.stop(); T.timing = TIMING; ({ s, c } = await w.again(T));
    // (one that the wallet had, and refused to send once more, is waited for once another request went past it: until its time is over)
    // (a call that the wallet had refused lands all the same, after a later one: what is saved is for the person to decide, as with any call)
    for (const i of [0, 1]) { let r = await press(i); for (let n = 0; n < 2 && !r.ok && r.sendAgain; n++) r = await press(i); if (!r.ok && ['checking', 'previous-call-open'].includes(r.advice.code) && ops.some((o) => o.t === 'press' && o.wallet !== 'answers')) { count('the end: its time first'); expire(w.io); r = await press(i); } if (!r.ok && ['landed-but-changed', 'double-landing'].includes(r.advice.code) && ops.some((o) => o.t === 'press' && o.wallet !== 'answers')) { count('the end: to decide'); break; } assert.ok(r.ok, `the end: ${why(r)}`); assert.deepEqual(times(i), [1, 1, 1], 'the end'); } check('the end'); for (const i of [0, 1]) if (landings(i).some((ids) => ids.length > 1)) count('beside a refused one');
  } finally { s.stop(); }
}
const RUNS = Number(process.env.FC_RUNS ?? 60), SEED = process.env.FC_SEED ? Number(process.env.FC_SEED) : (Date.now() ^ (process.pid << 8)) >>> 0;
await fc.assert(fc.asyncProperty(fc.array(op, { minLength: 1, maxLength: 12, size: 'max' }), fc.boolean(), run), { numRuns: RUNS, seed: SEED, endOnFailure: !!process.env.FC_FAST });
ok(`${RUNS} random histories (seed ${SEED}): no step landed twice (but for one the wallet had said it refused) or before the one ahead of it, and what was said to be done is on the chain: ${[...seen].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, n]) => `${k} ${n}`).join(', ')}`);
console.log(`steps unit: ${passed} ok`);
