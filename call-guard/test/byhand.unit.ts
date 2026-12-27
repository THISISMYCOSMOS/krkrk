// I205: where the person saves the backup files (no store of the app, no file the page can write): what nothing else could bring back waits, after the wallet
// and before its hand-over, for the file that holds it. One press for each. What is asked: did anything go that is in no file, and what is that file worth
// on a device that has nothing?   node test/byhand.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Contracts, nameOf } from './authority.fixture.ts';
import { PSID, SPEC as DEPLOY, block, sent } from './deploy.fixture.ts';
import { ADDR } from './start.fixture.ts';
import { plain, until, wait } from './backup-first.fixture.ts';
import { NAME, THREE, Together, pay, room, said, type Opened } from './together.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`);
const HAND = { store: false }, STOPPED = 'not-sent backup-first again';
/** Set up, with a file that holds what is there. */
async function world(o: Parameters<Together['open']>[1] = {}, later = false) { const w = new Together({ later }), s = await w.open(undefined, { ...HAND, ...o }), code = await w.p.ready(s); await room(s, { fresh: true }); assert.ok((await s.makeBackup()).ok); await wait(5); s.needs.length = 0; return { w, s, code }; }
const save = (w: Together, s: Opened) => s.setUpBackup({ saveFile: async (f) => { w.p.files.push(await f.text()); } });
const flying = (w: Together) => sent(w.io).length + w.d.handed.length;

{ // a deployment, and the device is lost right after its hand-over
  const { w, s, code } = await world({ more: { timing: { waitMs: 60 } } }, true); w.p.saves = false; const p = s.deploy(DEPLOY); await until('it waits', () => s.needs.length === 1); const [need] = s.needs; assert.equal(need.advice.code, 'backup-first'); assert.match(plain(need.advice.text), /nothing is sent before/); await wait(60); assert.equal(flying(w), 0, 'nothing goes before');
  const f = await save(w, s); assert.ok(f.ok && f.confirmed && f.how === 'file'); assert.equal(f.advice.code, 'backup-made'); assert.match(plain(f.advice.text), /request is sent/); const r = await p; assert.ok(!r.ok); assert.equal(r.advice.code, 'checking'); assert.equal(sent(w.io).length, 1); assert.equal(s.needs.length, 1); s.stop(); block(w.io);
  const { s: b, r: back } = await w.other(code, { ...HAND, text: w.p.files.at(-1) }); assert.ok(back.ok, back.advice.text); assert.ok([...back.report!.rows].length); const m = w.d.made.at(-1)!; assert.ok(await b.vault.getSigningKey(m.address as any), 'the key of the new contract'); assert.ok(await b.vault.forContract(m.address).get(PSID), 'and its first state'); b.stop();
  ok('a deployment waits for the file that holds it: one press, then it goes; lost right after, the file brings the contract, its key and its state');
}
{ // the person does not want it after all, or is not there
  const { w, s } = await world({ more: { timing: { handMs: 40 } } }), let_go: unknown[] = []; w.p.saves = false; const t = performance.now(), late = await pay(s); assert.equal(said(late), STOPPED); assert.ok(performance.now() - t < 2_000); assert.match(plain((late as any).advice.text), /was not saved/); assert.equal((late as any).setUp, undefined); void let_go; s.stop();
  const u = await w.again(HAND); await room(u); const q = u.deploy(DEPLOY); await until('it waits', () => u.needs.length === 1); u.needs[0].cancel!(); const r = await q; assert.equal(said(r), STOPPED); assert.equal(flying(w), 0); u.needs[0].cancel!(); assert.ok((await save(w, u)).ok, 'a file as ever'); await wait(20); assert.equal(flying(w), 0, 'saved later: nothing goes by itself');
  w.p.saves = true; assert.equal(said(await pay(u)), 'ok'); assert.equal(w.bob(), 5n); assert.ok((await u.deploy(DEPLOY)).ok); u.stop(); ok('not saved, or cancelled: not sent, and it can be pressed again');
}
{ // two at once: both are in what one press saves, or each in its own; makeBackup() is such a press too
  const { w, s } = await world(); w.p.saves = false; const both = Promise.all([pay(s), s.deploy(DEPLOY)]); await until('both wait', () => s.needs.length === 2); const f = await s.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; assert.match(plain(f.advice.text), /request is sent/); w.p.files.push(await f.file.text());
  const [a, b] = await both; assert.equal(said(a), 'ok'); assert.ok(b.ok); assert.equal(s.needs.length, 2, 'one file'); assert.equal(w.went.length, 2); for (const x of w.went) assert.equal(x.text, w.p.files.at(-1)); const { s: o, r } = await w.other((f as any).code, { ...HAND, text: w.p.files.at(-1) }); assert.ok(r.ok); assert.equal(said(await pay(o)), 'already-done saved'); assert.equal(w.bob(), 5n); o.stop(); s.stop();
  // one that comes while the first one's file is being saved is not in that file: it waits for one of its own
  const v = await world(); v.w.p.saves = false; const p1 = pay(v.s); await until('it waits', () => v.s.needs.length === 1); let p2: any; const g = await v.s.setUpBackup({ saveFile: async (x) => { v.w.p.files.push(await x.text()); p2 = v.s.deploy(DEPLOY); await until('the other one waits', () => v.s.needs.length === 2); } }); assert.ok(g.ok); assert.equal(said(await p1), 'ok');
  await until('asked once more', () => v.s.needs.length === 3); await wait(20); assert.deepEqual(v.w.went.map((x) => x.what), ['payment'], 'the deployment is in no file yet'); await save(v.w, v.s); assert.ok((await p2).ok); assert.equal(v.w.went.at(-1)!.text, v.w.p.files.at(-1)); v.s.stop();
  ok('two at once: one press saves a file that holds both, and both go');
}
{ // every step, a new signing key; the calls of a contract go on as they did, a first request without private state waits for the first file there is
  const chain = { on: undefined as Contracts | undefined }, w = new Together(); chain.on = new Contracts(w.io); const s = await w.open(undefined, { ...HAND, more: { authority: chain.on.tools() } }); const code = await w.p.ready(s); const c = await room(s, { plain: true }); const n = () => w.p.files.length;
  assert.ok((await (c.callTx as any).claimItem(1n)).ok); assert.equal(n(), 1, 'nothing was in any file yet'); assert.ok((await (c.callTx as any).claimProceeds(1n)).ok); assert.equal(n(), 1); assert.equal(said(await c.steps(NAME, { claimItem: THREE.claimItem })), 'ok'); assert.equal(n(), 2);
  const dep = await s.deploy(DEPLOY); assert.ok(dep.ok); if (!dep.ok) throw 0; assert.equal(n(), 3); const at = dep.contractAddress!; chain.on.at.set(at, { key: nameOf(await s.vault.getSigningKey(at as any)), counter: 0n }); const k = await s.replaceAuthority({ contractAddress: at, compiledContract: DEPLOY.compiledContract }); assert.ok(k.ok, k.advice.text); assert.equal(n(), 4); s.stop();
  const { s: b, r } = await w.other(code, { ...HAND, text: w.p.files.at(-1), more: { authority: chain.on.tools() } }); assert.ok(r.ok); await until('the new key', async () => nameOf(await b.vault.getSigningKey(at as any)) === chain.on!.now(at).key); b.stop(); void ADDR;
  ok('steps and a new signing key wait for their file; calls do not (the notice counts them), but for the very first one without private state');
}
{ // the person chooses the store of the app instead, while it waits
  const w = new Together(), s = await w.open(); assert.ok((await s.setUpBackup({ with: 'file' })).ok); const b: any = await s.setUpBackup({ with: 'file' }); assert.ok((await s.confirmCode(b.code)).ok); w.p.codes.add(b.code); w.p.saves = false; const p = s.deploy(DEPLOY); await until('it waits', () => s.needs.some((x) => x.cancel)); assert.ok((await s.setUpBackup()).ok);
  assert.ok((await p).ok); assert.equal(await w.p.allHeld(), 1, 'in the envelope of the store'); s.stop(); ok('another place chosen while it waits: it goes once it is there');
}
