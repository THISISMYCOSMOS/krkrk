// A device writes over a backup, and says that it has everything, only when it has everything that is in it: one rule for the app's store, the folder and a file given by hand (INVARIANTS I380-I384,
// docs/fixes/q-dev.md). Most of it was found by test/stress/chaos.ts (test/stress/found.json F6, F13, F14).      node test/whole.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import type { Recovery } from '../start/index.ts';
import { sayOfReport } from '../start/backup.ts';
import { openBox } from '../portable/index.ts';
import { Contracts, drawKey, nameOf } from './authority.fixture.ts';
import { SPEC as DEPLOY, block, held, memoryWorld, sent } from './deploy.fixture.ts';
import { Together, room, said as told } from './together.fixture.ts';
import { THREE } from './steps.fixture.ts';
import { Device, Person, QUICK, SPEC, SPEC2, Paper, after, edit, fresh, join, plain, said, state, until, wait } from './backup-first.fixture.ts';
import type { Hooks } from './start.fixture.ts';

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
test('I393 the same patchState on two devices, and the later one is stopped for the backup: it takes over without being asked which side goes on; another patch there is asked about as before', async () => {
  for (const same of [true, false]) {
    const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), v = await fresh(a); assert.equal(said(await v.vote('1')), 'ok'); await wait(50);
    const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); const full = async (s: any) => { const j = await s.join(SPEC); assert.ok(j.ok); return j.contract; }, cb = await full(b), ca = await full(a), patch = (votes: number) => ({ patchState: (s: any) => ({ ...s, votes }) }); edit(io, (w) => { w.landOnSubmit = false; });
    const one = after(() => cb.callTxWith(patch(41)).vote('x')); await until('it went', () => sent(io).length === 2); assert.match(said(await after(() => ca.callTxWith(patch(same ? 41 : 42)).vote('x'))), /^not-sent changed-elsewhere/);
    const t = await a.takeOver(); assert.equal(t.ok ? 'ok' : t.advice.code, same ? 'ok' : 'backup-parted', t.advice.text); assert.equal(sent(io).length, 2); block(io); await one; a.stop(); b.stop();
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
