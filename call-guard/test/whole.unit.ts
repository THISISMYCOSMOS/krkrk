// A device writes over a backup, and says that it has everything, only when it has everything that is in it: one rule for the app's store, the folder and a file given by hand (INVARIANTS I380-I384,
// docs/fixes/q-dev.md). Most of it was found by test/stress/chaos.ts (test/stress/found.json F6, F13, F14).      node test/whole.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import type { Recovery } from '../start/index.ts';
import { sayOfReport } from '../start/backup.ts';
import { openBox } from '../portable/index.ts';
import { bothOf } from '../portable/import.ts';
import { checkResend } from '../src/core/invariants.ts';
import { Contracts, drawKey, nameOf } from './authority.fixture.ts';
import { SPEC as DEPLOY, block, held, memoryWorld, sent } from './deploy.fixture.ts';
import { Together, room, said as told } from './together.fixture.ts';
import { THREE } from './steps.fixture.ts';
import { Device, Person, QUICK, SPEC, SPEC2, Paper, after, edit, fresh, join, plain, said, state, until, wait } from './backup-first.fixture.ts';
import type { Hooks } from './start.fixture.ts';
import { textCode } from './situations.fixture.ts';

const tests: [string, () => Promise<void>][] = [], test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const world = () => { const io = memoryWorld(); return { io, p: new Person(io), d: new Device(io) }; };
const bare = { contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract };

test('I380 a file saved while a request was being made lacks what the store has: restored by hand on another device, it does not make that device the one that has everything', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); await fresh(a, SPEC2); assert.equal(said(await ca.vote('1')), 'ok'); await wait(50);
  const hooks: Hooks = {}, b = await p.open(new Device(io), { hooks }); assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b);
  hooks.refuse = 'after-relay'; edit(io, (w) => { w.landOnSubmit = false; }); assert.equal((await after(() => cb.vote('b'))).status, 'refused'); hooks.refuse = undefined; // it may still get into a block, and the envelope has it
  let go!: () => void; hooks.balance = new Promise<void>((r) => { go = r; }); const second = cb.vote('c'); await wait(50); const f = await b.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; assert.equal(f.advice.code, 'backup-partial', f.advice.text);
  const { payload } = await openBox(await f.file.text(), code); assert.ok(payload.missing! > 0); await a.restoreBackup(f.file, code); await wait(50); const n = sent(io).length;
  const r = await after(() => ca.vote('a')); assert.match(said(r), /^not-sent changed-elsewhere/, 'it wrote over the envelope that has the refused request'); assert.equal(sent(io).length, n); go(); await second; a.stop(); b.stop();
});
test('I380 the same of a request without private state: a file made while its envelope is on the way to the store does not hold it, and says so', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await wait(50);
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b, bare as any); await wait(50); edit(io, (w) => { w.landOnSubmit = false; });
  let go!: () => void; const puts = p.shelf.puts.length; const near = until('its envelope goes', () => !!p.shelf.hold && p.shelf.asked > 0); p.shelf.hold = new Promise<void>((r) => { go = r; }); const second = after(() => cb.vote('b')); await near; await wait(300);
  const f = await b.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; p.shelf.hold = undefined; go(); await until('it went', () => sent(io).length === 2); assert.ok(p.shelf.puts.length > puts);
  await a.restoreBackup(f.file, code); await wait(50); const r = await after(() => ca.vote('a')); assert.match(said(r), /^not-sent changed-elsewhere/, 'it wrote over the only copy of that request'); block(io); await second; a.stop(); b.stop();
});
test('I381 a refused deployment is made once more on one device, and another one knows the first transaction only: it learns the second one, and the contract, its key and its state are there', async () => {
  const { io, p, d } = world(), hooks: Hooks = { bytes: true, refuse: 'before' }, tx = () => ({ id: drawKey().value, ttl: io.read().chainTime + 600_000 }),
    more: any = { ...QUICK, buildDeploy: async (_: any, o: any) => ({ era: 'v9', public: { contractAddress: drawKey().value }, private: { signingKey: drawKey(), initialPrivateState: { ...o.initialPrivateState }, unprovenTx: tx() } }), sameDeploy: async () => tx() }, a = await p.open(d, { hooks, more }), code = await p.ready(a);
  const one = await a.deploy(DEPLOY); assert.ok(!one.ok); assert.equal((one as any).status, 'refused', JSON.stringify((one as any).advice)); const at = (await d.deploys.list()).entries[0];
  edit(io, (w) => { w.landOnSubmit = false; }); const e = new Device(io), b = await p.open(e, { more }); assert.ok((await b.restoreBackup(null, code)).ok); assert.deepEqual((await e.deploys.list()).entries.map((x) => x.txIds), [at.txIds]);
  hooks.refuse = undefined; assert.ok((await a.takeOver()).ok); void a.deploy(DEPLOY); await until('it went', async () => (await d.deploys.list()).entries[0].txIds!.length === 2 && sent(io).includes((await d.deploys.list()).entries[0].txIds![0])); await wait(50); const now = (await d.deploys.list()).entries[0]; assert.equal(now.id, at.id, 'one record');
  const t = await b.takeOver(); assert.ok(t.ok, t.advice.text); assert.equal(t.advice.code, 'restored', 'it is not said that everything is here already'); assert.deepEqual([...(await e.deploys.list()).entries[0].txIds!].sort(), [...now.txIds!].sort());
  a.stop(); edit(io, (w) => { delete w.mempool[at.txIds![0]]; }); block(io); /* only the second one */ await b.recover(); assert.ok(await b.vault.getSigningKey(at.contractAddress as any), 'the signing key of the deployed contract'); assert.ok(await b.vault.forContract(at.contractAddress).get(DEPLOY.privateStateId)); b.stop();
});
test('I790 one deployment with the transactions of two devices: the bytes that are kept go on with the time they were made with, a press sends them, and past that time nobody is told to press for them', async () => {
  const at = (m: number) => new Date(Date.UTC(2026, 0, 1, 0, m)).toISOString(), e = (id: string, ttl: string, more: object) => ({ key: 'k', id: 'x', phase: 'submitting', contractAddress: 'ab'.repeat(32), txIds: [id], ttl, createdAt: at(0), ...more }) as any;
  const mine = e('aa', at(10), { carriedTx: '0a' }), refused = e('bb', at(20), { tx: '0b', refused: at(1), refusedBy: 'node' });
  for (const [dev, its, bytes] of [[mine, refused, '0a'], [refused, e('aa', at(10), { tx: '0a' }), '0a'], [e('aa', at(10), { tx: '0a' }), refused, '0a']] as const) { const x = bothOf(dev, its)!; assert.deepEqual([x.ttl, x.txTtl, x.tx ?? x.carriedTx, [...x.txIds!].sort()], [at(20), at(10), bytes, ['aa', 'bb']]); checkResend(x, { txIds: ['aa'], ttl: Date.parse(at(10)) }, bytes, { press: true, refusedLast: true, max: 3 }); }
  const later = bothOf(e('aa', at(30), { tx: '0a' }), refused)!; assert.deepEqual([later.ttl, later.txTtl], [at(30), undefined], 'its own time is the later one'); assert.equal(bothOf(e('aa', at(10), { refused: at(1), tx: '0a' }), refused)!.txTtl, undefined, 'both refused: the later one, whole');

  const { io, p, d } = world(), hooks: Hooks = { bytes: true, refuse: 'before' }, tx = () => ({ id: drawKey().value, ttl: io.read().chainTime + 600_000 }),
    more: any = { ...QUICK, buildDeploy: async (_: any, o: any) => ({ era: 'v9', public: { contractAddress: drawKey().value }, private: { signingKey: drawKey(), initialPrivateState: { ...o.initialPrivateState }, unprovenTx: tx() } }), sameDeploy: async () => tx() }, a = await p.open(d, { hooks, more }), code = await p.ready(a);
  assert.ok(!(await a.deploy(DEPLOY)).ok); a.stop(); const f = new Device(io), b = await p.open(f, { hooks: { bytes: true }, more }); assert.ok((await b.restoreBackup(null, code)).ok);
  const { refused: _r, refusedBy: _b, noResend: _n, tx: _t, carriedTx: _c, ...was } = (await f.deploys.list()).entries[0], bytes = _t ?? _c, ends = Date.parse(was.ttl!); assert.ok(bytes); await f.deploys.put({ ...was, carriedTx: bytes, txTtl: was.ttl, ttl: new Date(ends + 1_200_000).toISOString() } as any);
  const row = async () => (await b.recover()).find((r) => r.deployment); assert.equal((await row())?.reason, 'carried-unsent'); edit(io, (w) => { w.chainTime = ends + 1_000; }); const old = await row(); assert.equal(old?.outcome, 'pending'); assert.notEqual(old?.reason, 'carried-unsent', 'told to press, and no press sends it'); b.stop();
});
/** a and b each have another signing key for the contract, over one store. */
const twoKeys = async (says: boolean) => {
  const { io, p, d } = world(), chain = new Contracts(io), at = SPEC.contractAddress, more = says ? { authority: chain.tools() } : {}, a = await p.open(d, { more }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await wait(50);
  const b = await p.open(new Device(io), { more }); assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b), kb = drawKey(), ka = drawKey(); await b.vault.getSigningKey(at as any); await b.vault.setSigningKey(at as any, kb as any); assert.equal(said(await after(() => cb.vote('b'))), 'ok'); await wait(50); await a.vault.getSigningKey(at as any); await a.vault.setSigningKey(at as any, ka as any);
  return { io, p, chain, at, a, b, code, ka, kb, ca, inStore: async () => { const f = new Device(io), s = await p.open(f); assert.ok((await s.restoreBackup(null, code)).ok); const k = await s.vault.getSigningKey(at as any); s.stop(); return k; } };
};
test('I382 the two devices have different signing keys for one contract: the one that the contract takes is what goes on, whichever device takes over', async () => {
  for (const right of ['ka', 'kb'] as const) { const w = await twoKeys(true); w.chain.at.set(w.at, { key: nameOf(w[right]), counter: 0n }); const t = await w.a.takeOver(); assert.ok(t.ok, t.advice.text); plain(t.advice.text); assert.deepEqual(await w.a.vault.getSigningKey(w.at as any), w[right]); await wait(50); w.b.stop(); w.a.stop(); assert.deepEqual(await w.inStore(), w[right]); }
});
test('I382 which key it is cannot be asked: the one in the store is not written over before the person chose', async () => {
  const w = await twoKeys(false), t = await w.a.takeOver(); assert.ok(!t.ok, `"${t.advice.text}"`); assert.equal(t.advice.code, 'backup-parted'); plain(t.advice.text); await wait(50); assert.deepEqual(await w.inStore(), w.kb); w.a.stop(); w.b.stop();
});
test('I383 steps without private state, and the page dies between their envelope and the journal: another device goes on, and the first one takes over again without being asked anything', async () => {
  for (const more of [false, true]) for (const nth of [1, 2]) for (const what of ['calls put submitting', 'store put answered']) {
    let n = 0;
    const w = new Together(); w.more = QUICK; let s = await w.open(); const code = await w.p.ready(s), c = await room(s, { plain: true }); await wait(40);
    w.d.life.on = (x) => { if (x === what && (what === 'store put answered' ? sent(w.io).length === nth - 1 /* (the envelope of that step, however many there were before) */ : ++n === nth)) { w.d.life.on = undefined; w.d.life.dead = true; throw new Error('killed'); } }; void c.steps('settle', THREE).catch(() => {}); await until('it is dead', () => w.d.life.dead); await wait(50); assert.equal(sent(w.io).length, nth - 1);
    const o = await w.other(code); assert.ok(o.r.ok, o.r.advice.text); const oc = await room(o.s, { plain: true });
    if (more) { let r = await oc.steps('settle', THREE); if (!r.ok && r.advice.code === 'backup-gap') r = await oc.steps('settle', THREE); assert.equal(told(r), 'ok'); } else { w.later(); let r = await oc.steps('settle', THREE); if (!r.ok && r.advice.code === 'backup-gap') r = await oc.steps('settle', THREE); assert.ok(!r.ok); }
    await wait(50); s = await w.again(); const t = await s.takeOver(); assert.ok(t.ok, `${what} ${nth} ${more}: ${t.advice.code} ${t.advice.text}`); if (!more) { w.lands(); await s.recover(); }
    const sc = await room(s, { plain: true }); let r = await sc.steps('settle', THREE); for (let i = 0; i < 3 && !r.ok; i++) r = await sc.steps('settle', THREE); assert.equal(told(r), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); s.stop(); o.s.stop();
  }
});

test('I383 the same, and it presses once more before it takes over; and a device that is still at its steps while the other one goes on with them: neither is asked which side counts', async () => {
  { const w = new Together(); w.more = QUICK; let s = await w.open(); const code = await w.p.ready(s), c = await room(s, { plain: true }); await wait(40);
    w.d.life.on = (x) => { if (x === 'calls put submitting') { w.d.life.on = undefined; w.d.life.dead = true; throw new Error('killed'); } }; void c.steps('settle', THREE).catch(() => {}); await until('it is dead', () => w.d.life.dead); await wait(50);
    const o = await w.other(code); assert.ok(o.r.ok, o.r.advice.text); await wait(100); s = await w.again(); const sc = await room(s, { plain: true }); assert.match(told(await sc.steps('settle', THREE)), /changed-elsewhere/);
    const t = await s.takeOver(); assert.ok(t.ok, `${t.advice.code} ${t.advice.text}`); let r = await sc.steps('settle', THREE); for (let i = 0; i < 3 && !r.ok; i++) r = await sc.steps('settle', THREE); assert.equal(told(r), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); s.stop(); o.s.stop(); }
  { const w = new Together(); w.more = { ...QUICK, timing: { ...QUICK.timing, waitMs: 5_000 } }; const s = await w.open(), code = await w.p.ready(s), c = await room(s, { plain: true }); await wait(40); let n = 0; w.d.life.on = (x) => { if (x === 'hand over' && ++n === 2) w.later(); };
    const first = c.steps('settle', THREE); await until('the second one is on its way', () => sent(w.io).length === 2); w.d.life.on = undefined; const o = await w.other(code); assert.ok(o.r.ok, o.r.advice.text); const oc = await room(o.s, { plain: true }), theirs = oc.steps('settle', THREE); await wait(300); w.lands();
    const mine = await first; void (await theirs); const t = await s.takeOver(); assert.ok(t.ok, `${told(mine)}, ${t.advice.code} ${t.advice.text}`); let r = await c.steps('settle', THREE); for (let i = 0; i < 3 && !r.ok; i++) r = await c.steps('settle', THREE); assert.equal(told(r), 'ok'); assert.deepEqual(w.a.times(), [1, 1, 1]); s.stop(); o.s.stop(); }
});
test('I393 the same patchState on two devices, the other one while this one prepares its request: it takes over without being asked which side goes on; another patch there is asked about as before', async () => {
  for (const same of [true, false]) {
    const { io, p, d } = world(), hooks: Hooks = {}, a = await p.open(d, { hooks }), code = await p.ready(a), v = await fresh(a); assert.equal(said(await v.vote('1')), 'ok'); await wait(50);
    const b = await p.open(new Device(io)), full = async (s: any) => { const j = await s.join(SPEC); assert.ok(j.ok); return j.contract; }, ca = await full(a), patch = (votes: number) => ({ patchState: (s: any) => ({ ...s, votes }) }), get = async () => (await a.vault.forContract(SPEC.contractAddress).get(SPEC.privateStateId!) as any).votes; edit(io, (w) => { w.landOnSubmit = false; });
    let go!: () => void; hooks.balance = new Promise<void>((r) => { go = r; }); const mine = after(() => ca.callTxWith(patch(same ? 41 : 42)).vote('x')); for (let i = 0; i < 200 && await get() !== (same ? 41 : 42); i++) await wait(10); await wait(100); // (it stands at the wallet here; the store was asked before that)
    assert.ok((await b.restoreBackup(null, code)).ok); const cb = await full(b), one = after(() => cb.callTxWith(patch(41)).vote('x')); await until('it went', () => sent(io).length === 2); go(); assert.match(said(await mine), /^not-sent changed-elsewhere/);
    const t = await a.takeOver(); assert.equal(t.ok ? 'ok' : t.advice.code, same ? 'ok' : 'backup-parted', t.advice.text); assert.equal(sent(io).length, 2); block(io); await one; a.stop(); b.stop();
  }
});
test('I770 another device went on: a press here with patchState ends as "not sent" and has changed nothing, so nobody is asked which side goes on, whatever value it was; in a batch and for the first of the steps too', async () => {
  for (const how of ['call', 'batch', 'steps'] as const) for (const votes of [41, 42]) {
    const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), v = await fresh(a); assert.equal(said(await v.vote('1')), 'ok'); await wait(50);
    const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); const full = async (s: any) => { const j = await s.join(SPEC); assert.ok(j.ok); return j.contract; }, cb = await full(b), ca = await full(a), patch = (n: number) => ({ patchState: (s: any) => ({ ...s, votes: n }) }), get = async () => a.vault.forContract(SPEC.contractAddress).get(SPEC.privateStateId!), was = await get();
    assert.equal(said(await cb.callTxWith(patch(41)).vote('x')), 'ok'); await wait(50);
    const r = how === 'call' ? await ca.callTxWith(patch(votes)).vote('y') : how === 'batch' ? await ca.batch([{ circuit: 'vote', args: ['y'] }, { circuit: 'vote', args: ['z'] }], patch(votes)) : await ca.steps('work', { one: (c: any) => c.callTxWith(patch(votes)).vote('y') });
    assert.match(said(r), /^not-sent changed-elsewhere/, how); assert.deepEqual(await get(), was, `${how}: a press that sent nothing has changed the data`); const t = await a.takeOver(); assert.ok(t.ok, `${how} ${votes}: ${t.advice.code}`); assert.equal(sent(io).length, 2); assert.equal(said(await ca.callTxWith(patch(votes)).vote('y')), 'ok'); assert.equal(sent(io).length, 3); a.stop(); b.stop();
  }
});
test('I802 the same, where the press first waits out a request that the wallet refused (I363): what the store said before that wait is old, and it is asked right before the patch is written', async () => {
  const { io, p, d } = world(), hooks: Hooks = {}, a = await p.open(d, { hooks, more: { timing: { refusedSettleMs: 2_000, laterMs: 300 } } }), code = await p.ready(a), v = await fresh(a); assert.equal(said(await v.vote('1')), 'ok'); await wait(50);
  const b = await p.open(new Device(io)), full = async (s: any) => { const j = await s.join(SPEC); assert.ok(j.ok); return j.contract; }, ca = await full(a), patch = (n: number) => ({ patchState: (s: any) => ({ ...s, votes: n }) }), get = async () => a.vault.forContract(SPEC.contractAddress).get(SPEC.privateStateId!), was = await get();
  hooks.refuse = 'before'; assert.equal((await ca.callTx.vote('no')).status, 'refused'); hooks.refuse = undefined; await wait(100); const n = sent(io).length, one = after(() => ca.callTxWith(patch(42)).vote('y')); await wait(700); assert.deepEqual(await get(), was, 'it waits');
  assert.ok((await b.restoreBackup(null, code)).ok); const cb = await full(b); await b.setUpBackup(); await wait(100); assert.match(said(await one), /^not-sent changed-elsewhere/); assert.deepEqual(await get(), was, 'a press that sent nothing has changed the data'); assert.equal(sent(io).length, n); a.stop(); b.stop(); void cb;
});
/** A store that takes nothing longer than limit.max, as a server with a size limit. A request needs a longer envelope than the button (its own state is in it twice more). */
const LONG = (x: any) => ({ votes: (x?.votes ?? 0) + 1, secret: 's', notes: 'x'.repeat(20_000) }), limited = async (more: object = {}) => {
  const { io, p, d } = world(), limit = { max: Infinity, no: 0 }, make = p.shelf.data.set.bind(p.shelf.data); p.shelf.data.set = ((id: string, x: any) => { if (x.text.length > limit.max) { limit.no++; throw new Error('413'); } return make(id, x); }) as any;
  const a = await p.open(d, { ...more, hooks: { nextState: LONG } }), code = await p.ready(a), v = await fresh(a); assert.equal(said(await v.vote('1')), 'ok'); await wait(1_500); limit.max = p.shelf.text.length + 2_000; return { io, p, d, a, v, code, limit };
};
test('I772 a store that takes the backup of what is here and not the larger one of a request: the button says so and offers the other ways, each of them leads on, and once the store takes it the button is ready again', async () => {
  for (const way of ['file', 'without', 'closed', 'no screen', 'more room'] as const) {
    const { io, p, a, v, limit } = await limited(), asked: string[] = [], n = sent(io).length, screen = (typed: string | null) => ({ showCode: async () => {}, saveFile: async () => {}, ask: async (q: string) => { asked.push(q); return typed; } });
    assert.match(said(await v.vote('2')), /^not-sent backup-first/); assert.equal(sent(io).length, n); const file = JSON.stringify([...p.shelf.data]);
    if (way === 'more room') { limit.max = Infinity; const r = await a.setUpBackup(screen(null)); assert.ok(r.ok, r.advice.text); assert.deepEqual(asked, []); assert.equal(said(await v.vote('2')), 'ok'); const t = p.shelf.tries; assert.ok((await a.setUpBackup(screen(null))).ok); assert.equal(p.shelf.tries, t, 'it is tried once'); a.stop(); continue; }
    const r = await a.setUpBackup(way === 'no screen' ? {} : screen(way === 'file' ? '1' : way === 'without' ? '2' : null)); assert.ok(p.shelf.data.size === JSON.parse(file).length, 'the try is taken away');
    if (way !== 'no screen') assert.deepEqual(asked.map(textCode), ['storeSmallWays'], way); else assert.deepEqual([r.ok, textCode(r.advice.text)], [false, 'storeSmall']);
    if (way === 'closed') { assert.deepEqual([r.ok, textCode(r.advice.text)], [false, 'storeSmall']); const again = await a.setUpBackup(screen('1')); assert.ok(again.ok, 'it is asked again'); }
    if (way === 'no screen') assert.ok((await a.setUpBackup({ with: 'file' })).ok); if (way === 'file') { assert.ok(r.ok, r.advice.text); const back = await a.setUpBackup(screen(null)); assert.equal(textCode(back.advice.text), 'storeSmallElse', 'the file goes on being the backup'); }
    await wait(20); assert.equal(said(await v.vote('2')), 'ok', way); assert.equal(sent(io).length, n + 1); a.stop();
  }
});
test('I772 the same in a folder: another one is asked for, and there it goes on', async () => {
  const { io, p, d } = world(), paper = new Paper(), h = paper.handle.bind(paper); let max = Infinity;
  paper.handle = () => { const x = h(), nth = paper.picked, get = x.getFileHandle.bind(x); return Object.assign(x, { getFileHandle: async (name: string, o: any) => { const f = await get(name, o), open = f.createWritable.bind(f); return Object.assign(f, { createWritable: async () => { const w = await open(), write = w.write.bind(w); return Object.assign(w, { write: async (t: any) => { if (nth <= 1 && String(t).length > max) throw Object.assign(new Error('no'), { name: 'NoModificationAllowedError' }); return write(t); } }); } }); } }); };
  const a = await p.open(d, { paper, hooks: { nextState: LONG } }); await p.ready(a); const v = await fresh(a); assert.equal(said(await v.vote('1')), 'ok'); await wait(1_500); max = paper.text.length + 2_000; const n = sent(io).length, { picked } = paper;
  assert.match(said(await v.vote('2')), /^not-sent backup-first/); assert.equal(sent(io).length, n); const r = await a.setUpBackup(); assert.deepEqual([r.ok, textCode(r.advice.text)], [false, 'folderSmall'], r.advice.text);
  assert.ok((await a.setUpBackup()).ok); assert.equal(paper.picked, picked + 1, 'the window opens'); assert.equal(said(await v.vote('2')), 'ok'); assert.equal(sent(io).length, n + 1); a.stop();
});
test('I773 what the screen of the app throws is no silent button: a sentence comes, the error is in the answer, a file that was not saved counts for nothing, and the next press is as good as the first', async () => {
  const no = () => { throw new Error('the app'); }, shown = { c: '' }, good = (s: any) => ({ showCode: async (c: string) => { shown.c = c; }, saveFile: async () => {}, ask: async () => shown.c.split('-')[s.codeQuestion().group - 1] });
  for (const what of ['showCode', 'ask', 'saveFile'] as const) for (const later of [false, true]) {
    const { p, d } = world(), a = await p.open(d, { store: false }), v = await fresh(a), r: any = await a.setUpBackup({ ...good(a), ask: async () => null, [what]: later ? async () => no() : no } as any);
    assert.deepEqual([r.ok, r.advice.code, r.error?.message], what === 'saveFile' ? [false, 'backup-failed', 'the app'] : [true, 'backup-code-unconfirmed', 'the app'], what); if (what === 'saveFile') assert.equal(textCode(r.advice.text), 'fileUnsaved');
    await wait(20); assert.match(said(await v.vote('1')), /^not-sent backup-first/, 'the file is taken for saved'); let group = 0; const s = await a.setUpBackup({ showCode: async (c) => { shown.c = c; }, saveFile: async () => {}, ask: async (q) => { group = 1 + ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].findIndex((x) => q.includes(x)); return shown.c.split('-')[group - 1] ?? null; } });
    assert.deepEqual([s.ok, s.advice.code], [true, 'backup-ready'], s.advice.text); await wait(20); if (what !== 'saveFile') assert.equal(said(await v.vote('1')), 'ok'); a.stop();
  }
});
test('I804 the screen is an object of a class (its functions are on the prototype, and they use its #private fields), frozen or not: the file is saved, also after the store was not reached and the person chose the file; what its saveFile throws is still heard', async () => {
  for (const how of ['file', 'way on', 'throws'] as const) for (const frozen of [false, true]) {
    class Screen { #files: File[]; #n = { asked: 0, shown: 0 }; #no: boolean; constructor(files: File[], no: boolean) { this.#files = files; this.#no = no; } showCode() { this.#n.shown++; return Promise.resolve(); } ask() { this.#n.asked++; return Promise.resolve(how === 'way on' && this.#n.asked === 1 ? '1' : null); } saveFile(f: File) { if (this.#no) throw new Error('the app'); this.#files.push(f); } }
    const { p, d } = world(), files: File[] = [], a = await p.open(d, { store: how === 'way on' }), v = await fresh(a), screen = new Screen(files, how === 'throws'); void v; if (how === 'way on') p.shelf.mode = 'error';
    const r: any = await a.setUpBackup((frozen ? Object.freeze(screen) : screen) as any); if (how === 'throws') { assert.deepEqual([r.ok, r.advice.code, r.error?.message], [false, 'backup-failed', 'the app']); } else { assert.deepEqual([r.ok, r.how], [true, 'file'], r.advice.text); assert.equal(files.length, 1, `${how}: "saved", and the app was never given the file`); } a.stop();
  }
});
test('I774 a second, different deployment under the same name while the first one is at work, or is still being checked: it says that a different one is pressed again after that; done so, it goes', async () => {
  for (const open of [false, true]) {
    const { io, p, d } = world(), a = await p.open(d); await p.ready(a); let one: Promise<any>, two: any; const other = { ...DEPLOY, initialPrivateState: { votes: 7 } } as any;
    if (open) { edit(io, (w) => { w.landOnSubmit = false; }); assert.match(said(await after(() => a.deploy(DEPLOY))), /^waiting/); one = Promise.resolve(); two = await after(() => a.deploy(other)); } else { one = a.deploy(DEPLOY); two = await a.deploy(other); }
    assert.equal(said(two), 'waiting previous-call-open'); assert.equal(textCode(two.advice.text), open ? 'deployOpen' : 'deployRunning'); assert.match(plain(two.advice.text), /If this one was a different deployment, press again after that\./); await one;
    if (!open) { const n = sent(io).length; assert.equal(said(await a.deploy(other)), 'ok'); assert.equal(sent(io).length, n + 1); } a.stop();
  }
});
test('I384 a program carries the backup folder late, and the same request was made on both devices: when the files meet it is said, before or after the other one is decided', async () => {
  for (const early of [false, true]) {
    const { io, p, d } = world(), pa = new Paper(), pb = new Paper(), carry = (x: Paper, y: Paper) => { for (const [n, t] of x.files) y.files.set(n, t); }, a = await p.open(d, { paper: pa }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await wait(50); carry(pa, pb); const own = new Set(pa.files.keys());
    const b = await p.open(new Device(io), { paper: pb }); assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b); if (early) edit(io, (w) => { w.landOnSubmit = false; });
    const theirs = after(() => cb.vote('x')); if (early) { await until('it is on its way', () => sent(io).length === 2); carry(pb, pa); block(io); edit(io, (w) => { w.landOnSubmit = true; }); await theirs; } else assert.equal(said(await theirs), 'ok');
    const old = new Map(pa.files); if (early) for (const n of pb.files.keys()) if (!own.has(n)) pa.files.delete(n); /* (the file of the other one alone: a folder with nothing in it at all is one that is away, I585) */ assert.match(said(await ca.vote('x')), /^ok/, 'nothing here knows of the other one'); assert.equal(sent(io).length, 3); if (early) { for (const [n, t] of old) if (!pa.files.has(n)) pa.files.set(n, t); } else { await wait(50); carry(pb, pa); }
    assert.match(said(await ca.vote('y')), /^not-sent changed-elsewhere/); const t = await a.takeOver(); assert.ok(t.ok, t.advice.text); assert.match(plain(t.advice.text), /If you made the same request on both, it went through twice/); assert.match(said(await ca.vote('y')), /^ok/); a.stop(); b.stop();
  }
});

const only = process.argv[2]; let bad = 0;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; try { await fn(); console.log(`ok ${name}`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.stack ?? e).split('\n').filter(Boolean).slice(0, 9).join(' | ').slice(0, 1200)}`); } }
process.exit(bad ? 1 : 0);
