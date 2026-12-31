// What test/stress/chaos.ts found around the backup, each as short as it gets (INVARIANTS I367-I371, I850, I851). The stories themselves: test/stress/found.json.
// node test/stress.back.unit.ts [part of a name]: only those.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { createCallGuard, MemoryJournalStore, keyOf, stateHash } from '../src/index.ts';
import type { Recovery } from '../start/index.ts';
import { SPEC as DEPLOY, block, memoryWorld, sent } from './deploy.fixture.ts';
import { pay, PayDevice, room, Together } from './together.fixture.ts';
import { openBox } from '../portable/index.ts';
import { Device, Person, QUICK, SPEC, SPEC2, Paper, after, edit, fresh, join, plain, said, state, until, wait } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const world = () => { const io = memoryWorld(), p = new Person(io), d = new Device(io); return { io, p, d }; };
const here = () => ({ more: QUICK, hooks: { bytes: true as const } }); // (open() adds to its hooks)
const rows: Recovery[] = [], QUICK_ROWS = { opts: { onChange: (l: Recovery[]) => { rows.push(...l); } } };
const ids = (io: ReturnType<typeof memoryWorld>) => new Set(sent(io)).size;

test('I367 the store took the envelope and its answer was lost: "not sent" says where to look, another device sends that request on, and pressed here again it is that same one', async () => {
  const { io, p, d } = world(), a = await p.open(d, here()), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  p.shelf.mode = 'lost answers'; const no = await ca.vote('2'); assert.equal(said(no), 'not-sent backup-first again'); assert.match(plain(no.advice.text), /if you opened the backup on another device meanwhile, look there first/); a.stop(); p.shelf.mode = 'up';
  const b = await p.open(new Device(io), here()); assert.ok((await b.restoreBackup(null, code)).ok); edit(io, (w) => { w.landOnSubmit = false; }); const r = (await join(b)).vote('2'); await until('it goes from there', () => ids(io) === 2);
  const a2 = await p.open(d, here()), c2 = await join(a2); assert.match(said(await c2.vote('2')), /^not-sent changed-elsewhere/); const t = await a2.takeOver(); assert.ok(t.ok, t.advice.text); assert.equal(t.advice.code, 'restored', 'it is not said that everything is here');
  const again = c2.vote('2'); await wait(50); edit(io, (w) => { w.landOnSubmit = true; for (const id of sent(io)) w.landed[id] ??= 900; }); await Promise.all([r, again]); await a2.recover(); assert.equal(ids(io), 2, 'the same request went twice'); assert.equal((await state(a2)).votes, 2); a2.stop(); b.stop();
});
test('I891 two requests at once, and the answer of the store was lost: each "not sent" says where to look', async () => {
  for (const pair of [['deploy', 'pay'], ['deploy', 'call'], ['pay', 'call']]) {
    const w = new Together(), s = await w.open(); await w.p.ready(s); const c: any = await room(s, { plain: true }); await c.callTx.claimItem(1n); await wait(300); w.p.shelf.mode = 'lost answers';
    const press = (k: string): Promise<any> => (k === 'deploy' ? s.deploy(DEPLOY) : k === 'pay' ? pay(s) : c.callTx.claimProceeds(1n));
    for (const [i, r] of (await Promise.all(pair.map(press))).entries()) { assert.equal(r.status, 'not-sent'); assert.match(plain(r.advice.text), /look there first/, `${pair[i]} beside ${pair[1 - i]}`); } s.stop();
  }
});
test('I367 the device that made it gave it up and wrote that into the store: the other one takes that over first, and only then sends it on', async () => {
  const { io, p, d } = world(), a = await p.open(d, here()), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  p.shelf.mode = 'lost answers'; assert.equal(said(await ca.vote('2')), 'not-sent backup-first again'); a.stop(); p.shelf.mode = 'up'; const old = [...p.shelf.data][0];
  const a2 = await p.open(d, here()); await until('without it', () => p.shelf.text !== old[1].text); await wait(50); const now = { ...p.shelf.data.get(old[0])! };
  // B restores what was there before, and does not reach the store when it would have put its own there
  p.shelf.data.set(old[0], old[1]); const b = await p.open(new Device(io), here()); p.shelf.during = () => { p.shelf.during = undefined; p.shelf.data.set(old[0], now); throw new Error('503'); }; assert.ok((await b.restoreBackup(null, code)).ok); await wait(200); p.shelf.data.set(old[0], now);
  const cb = await join(b), r = await cb.vote('2'); if (!r.ok) { assert.equal(said(r), 'not-sent changed-elsewhere again'); assert.equal(ids(io), 1); const t = await b.takeOver(); assert.ok(t.ok, `the two are the same but for that request: ${t.advice.text}`); await after(() => cb.vote('2')); }
  assert.equal(ids(io), 2); await p.allHeld(); assert.match(said(await (await join(a2)).vote('2')), /^not-sent changed-elsewhere/, 'and the first device hears of it before it makes it anew'); a2.stop(); b.stop();
});
test('I415 a deployment that came with the backup waits for this device to write its own envelope as well: the device that made it had given it up, and the store says so', async () => {
  const { io, p, d } = world(), a = await p.open(d, here()), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  p.shelf.mode = 'lost answers'; assert.equal(said(await a.deploy(DEPLOY)), 'not-sent backup-first again'); a.stop(); p.shelf.mode = 'up'; const old = [...p.shelf.data][0], n = ids(io);
  const a2 = await p.open(d, here()); await until('without it', () => p.shelf.text !== old[1].text); await wait(50); const now = { ...p.shelf.data.get(old[0])! };
  p.shelf.data.set(old[0], old[1]); const b = await p.open(new Device(io), here()); p.shelf.during = () => { p.shelf.during = undefined; p.shelf.data.set(old[0], now); throw new Error('503'); }; assert.ok((await b.restoreBackup(null, code)).ok); await wait(200); p.shelf.data.set(old[0], now);
  const r = await b.deploy(DEPLOY); assert.match(said(r), /^waiting previous-call-open|^not-sent changed-elsewhere/); assert.equal(ids(io), n, 'it went, and no backup holds it'); let t = await b.takeOver(); for (let i = 0; i < 3 && !t.ok; i++) t = await b.takeOver(); assert.ok(t.ok, t.advice.text);
  let x = await b.deploy(DEPLOY); for (let i = 0; i < 12 && !/deployed|^ok/.test(said(x)); i++) { await wait(5_000); x = await b.deploy(DEPLOY); } assert.match(said(x), /^ok|deployed/); assert.equal(ids(io), n + 1, 'one deployment'); await p.allHeld(); a2.stop(); b.stop();
});
test('I424 a file restored by hand, with a deployment that was made anew on the other device since: it does not go by itself, and pressed here it is stopped, for the store says so', async () => {
  const { io, p, d } = world(), a = await p.open(d, here()), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  p.shelf.mode = 'lost answers'; assert.equal(said(await a.deploy(DEPLOY)), 'not-sent backup-first again'); a.stop(); p.shelf.mode = 'up'; const old = [...p.shelf.data][0][1].text;
  const a2 = await p.open(d, here()); await until('without it', () => p.shelf.text !== old); await wait(50); let x = await a2.deploy(DEPLOY); for (let i = 0; i < 3 && !x.ok; i++) { await wait(500); x = await a2.deploy(DEPLOY); } assert.ok(x.ok); await p.allHeld(); await wait(200); const n = ids(io);
  // B: the store is not reached, so it knows only what the file says
  const b = await p.open(new Device(io), here()); p.shelf.mode = 'error'; assert.ok((await b.restoreBackup(new File([old], 'old.cgbackup'), code)).ok); for (let i = 0; i < 6; i++) { await wait(3_000); await b.recover(); } assert.equal(ids(io), n, 'it went, and nobody pressed anything');
  const row = (await b.recover()).find((r) => r.deployment)!; assert.equal(row.reason, 'carried-unsent'); assert.equal(row.sendAgain, true); assert.equal(row.advice.kind, 'show'); assert.match(plain(row.advice.text), /not known whether .* went.*press deploy again on this device/i);
  assert.match(said(await b.deploy(DEPLOY)), /^not-sent backup-/); assert.equal(ids(io), n, 'it went without the store'); p.shelf.mode = 'up'; const r = await b.deploy(DEPLOY); assert.match(said(r), /^not-sent (changed-elsewhere|backup-first)/); assert.equal(ids(io), n, 'two deployments of one press');
  const t = await b.restoreBackup(null, code); assert.ok(t.ok, t.advice.text); assert.equal((await b.recover()).filter((r) => r.deployment).length, 0, 'I425: it asks for a press of what was given up'); a2.stop(); b.stop();
});
test('I425 the file by hand and the store at once: what the device of the file gave up since goes no more from here, and no sentence waits for it', async () => {
  const { io, p, d } = world(), a = await p.open(d, here()), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  p.shelf.mode = 'lost answers'; assert.equal(said(await a.deploy(DEPLOY)), 'not-sent backup-first again'); a.stop(); p.shelf.mode = 'up'; const old = [...p.shelf.data][0][1].text, n = ids(io);
  const a2 = await p.open(d, here()); await until('without it', () => p.shelf.text !== old); await wait(50); await p.allHeld();
  const b = await p.open(new Device(io), here()), r = await b.restoreBackup(new File([old], 'old.cgbackup'), code); assert.ok(r.ok, r.advice.text); assert.doesNotMatch(plain(r.advice.text), /under way/); assert.equal((await b.recover()).filter((x) => x.deployment).length, 0);
  const x = await b.deploy(DEPLOY); assert.equal(said(x), 'ok', 'it waits for what will never come'); assert.equal(ids(io), n + 1); a2.stop(); b.stop();
});
test('I424 the device that made a deployment is gone: where its backup was restored the deployment waits for its person, and pressed there that same one goes, once', async () => {
  const { io, p, d } = world(), a = await p.open(d, here()), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  p.shelf.mode = 'lost answers'; assert.equal(said(await a.deploy(DEPLOY)), 'not-sent backup-first again'); a.stop(); d.life.dead = true; /* (gone before it can write into the store that it gave the deployment up) */ p.shelf.mode = 'up'; const n = ids(io);
  const b = await p.open(new Device(io), here()); assert.ok((await b.restoreBackup(null, code)).ok); for (let i = 0; i < 6; i++) { await wait(3_000); await b.recover(); } assert.equal(ids(io), n, 'it went by itself');
  const row = (await b.recover()).find((r) => r.deployment)!, r = await b.deploy(DEPLOY); assert.equal(said(r), 'ok'); assert.equal(r.contractAddress, row.deployment!.contractAddress, 'another contract'); assert.equal(ids(io), n + 1); await p.allHeld(); b.stop();
});
test('I424 a payment too: pressed where a file with it was restored by hand, it goes only once the store was asked and has the envelope of this device; and it is that same transaction', async () => {
  const w = new Together({ later: true }), { p } = w, a = await w.open(), code = await p.ready(a), handed = () => w.went.filter((x) => x.what === 'payment').map((x) => x.id); assert.match(said(await pay(a) as any), /^waiting/); await wait(50); const old = p.shelf.text, went = handed(); assert.equal(went.length, 1); a.stop();
  const b = await w.open(new PayDevice(w.bank)); p.shelf.mode = 'error'; assert.ok((await b.restoreBackup(new File([old], 'old.cgbackup'), code)).ok); const no = await pay(b); assert.match(said(no as any), /^not-sent backup-/, 'the store was not asked'); assert.equal(handed().length, 1);
  p.shelf.mode = 'up'; let r = await pay(b); for (let i = 0; i < 3 && /^not-sent/.test(said(r as any)); i++) { const t = await b.restoreBackup(null, code); assert.ok(t.ok, t.advice.text); r = await pay(b); } assert.match(said(r as any), /^waiting/); assert.deepEqual(handed(), [went[0], went[0]], 'another transaction');
  p.shelf.mode = 'error'; await pay(b); assert.equal(handed().length, 3, 'what went from here before waits for no backup'); p.shelf.mode = 'up'; b.stop();
});
test('I368 a file is restored, and the store has something that went another way: restored once more, it switches, as the sentence says', async () => {
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await until('quiet', async () => (await a.makeBackup()).ok); const f = await a.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; await wait(50);
  // the device of the file goes on without a backup, and the one from the store goes on with it
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal(said(await after(async () => (await join(b)).vote('b'))), 'ok'); await wait(50);
  for (let i = 0; i < 3 && (await a.continueWithout()).code !== 'backup-without'; i++); assert.equal(said(await ca.vote('a')), 'ok'); assert.equal(said(await ca.vote('a2')), 'ok'); const g = await a.makeBackup(); assert.ok(g.ok); if (!g.ok) throw 0; a.stop();
  const c = await p.open(new Device(io)), one = await c.restoreBackup(g.file, code); assert.equal(one.advice.code, 'backup-parted', one.advice.text); assert.match(one.advice.text, /restore it once more/); assert.equal((await state(c)).votes, 3);
  const two = await c.restoreBackup(g.file, code); assert.ok(two.ok, two.advice.text); plain(two.advice.text); assert.equal((await state(c)).votes, 2, 'the data of the store'); assert.match(said(await after(async () => (await join(c)).vote('c'))), /^ok/); b.stop(); c.stop();
});
test('I369 a request that ends only with the OK of its person: takeOver() says so, shows its row once more, and names no time that slides on', async () => {
  const { io, p, d } = world(), a = await p.open(d, QUICK_ROWS), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal(said(await after(async () => (await join(b)).vote('b'))), 'ok'); await wait(50); for (let i = 0; i < 3 && (await a.continueWithout()).code !== 'backup-without'; i++);
  edit(io, (w) => { w.landOnSubmit = false; }); const r = await ca.vote('2'); assert.match(said(r), /^waiting/);
  await a.vault.forContract(SPEC.contractAddress).get(SPEC.privateStateId!); await a.vault.forContract(SPEC.contractAddress).set(SPEC.privateStateId!, { votes: 70, secret: 's' } as any); block(io); edit(io, (w) => { w.landOnSubmit = true; }); await a.recover(); await wait(30); const n = rows.length;
  const t = await a.takeOver(); assert.ok(!t.ok); assert.match(plain(t.advice.text), /waits for your answer.*press "OK" there/); assert.doesNotMatch(t.advice.text, /minutes/); await until('its row is there again', () => rows.slice(n).some((x) => x.acknowledge));
  for (let i = 0, ok = false; !ok; i++) { assert.ok(i < 4, 'no way on'); await rows.filter((x) => x.acknowledge).at(-1)!.acknowledge!(); ok = (await a.takeOver()).ok; } assert.match(said(await after(() => ca.vote('3'))), /ok|saved/); a.stop(); b.stop();
});
test('I370 a request waits for its file, and the backup button finds another device in the folder: the request ends as not sent, and the button does its work', async () => {
  const { io, p, d } = world(), pa = new Paper(), a = await p.open(d, { paper: pa }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); await wait(50); const f = await a.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; assert.equal(said(await ca.vote('2')), 'ok'); await wait(50); a.stop();
  p.saves = false; const b = await p.open(new Device(io), { paper: pa }); assert.ok((await b.restoreBackup(f.file, code)).ok); const deploy = () => b.deploy(DEPLOY); let r: any = null, q = deploy().then((x) => { r = x; }); await wait(300); if (r) { r = null; q = deploy().then((x) => { r = x; }); }
  await until('it waits for its file', () => b.needs.some((x) => x.cancel)); const n = sent(io).length, t = performance.now(), s = await b.setUpBackup(); assert.ok(s.ok, s.advice.text); await q; assert.ok(performance.now() - t < 20_000, 'they waited for each other');
  assert.equal(said(r), 'not-sent backup-first again'); assert.equal(sent(io).length, n); r = await deploy(); if (!r.ok) r = await deploy(); assert.ok(r.ok, r.advice?.text); b.stop();
});
test('I371 many open records: the chain is asked about several at once, each still settled for itself', async () => {
  const T0 = Date.UTC(2026, 0, 1, 12), N = 60, box = new Map<string, unknown>(), j = new MemoryJournalStore(); let now = 0, most = 0, asked = 0; const v = { votes: 1 }, next = { votes: 2 };
  const chain = { genesis: async () => 'g', observe: async (ids: string[]) => { asked++; most = Math.max(most, ++now); await wait(30); now--; const n = Number.parseInt(ids[0].slice(2), 16); return { time: new Date(T0), network: 'g', found: n % 2 ? { txId: ids[0], status: 'SucceedEntirely' as const, blockHeight: 4 } : null }; } };
  const g = createCallGuard({ privateStateProvider: { forContract: () => ({ get: async (k: string) => box.get(k) ?? null, set: async (k: string, x: unknown) => { box.set(k, x); } }) } } as any, { journal: j, chain: chain as any, sdk: {} as any });
  for (let i = 0; i < N; i++) { const id = `p${i}`; box.set(id, v); await j.put({ key: keyOf('ch', id), id, contractAddress: 'ch', privateStateId: id, circuitId: 'x', phase: 'submitted', owner: { pid: 1, host: 'h', run: 'gone' }, prevHash: stateHash(v), nextHash: stateHash(next), nextPrivateState: next, txIds: [`aa${i.toString(16).padStart(4, '0')}`], ttl: new Date(T0 + 3_600_000).toISOString(), network: 'g', createdAt: new Date(T0).toISOString(), updatedAt: new Date(T0).toISOString() } as any); }
  const t = performance.now(), r = await g.reconcile(), ms = performance.now() - t; assert.deepEqual([r.filter((x) => x.outcome === 'stored').length, r.filter((x) => x.outcome === 'pending').length], [N / 2, N / 2]); assert.equal(asked, N, 'asked once for each'); assert.ok(most > 1 && most <= 8, `${most} at once`); assert.ok(ms < N * 30 / 3, `${Math.round(ms)} ms, as one after the other`);
  for (let i = 0; i < N; i++) assert.deepEqual(box.get(`p${i}`), i % 2 ? next : v);
});
test('I371 payments that are made cost the later presses nothing, and are paid once all the same: in this page, the next one and another device', async () => {
  const w = new Together(); let opened = 0; const s = await w.open(w.d, { more: { levelFactory: () => { opened++; return w.d.level; } } as any }), code = await w.p.ready(s, { with: 'store' }), c = await fresh(s);
  const cost = async (n: string) => { const l: number[] = []; for (let i = 0; i < 3; i++) { await wait(400); opened = 0; assert.equal(said(await c.reveal(`${n}${i}`)), 'ok'); l.push(opened); } return Math.min(...l); };
  assert.equal(said(await pay(s, `p${0}`)), 'ok'); const few = await cost('a'); for (let i = 1; i < 13; i++) assert.equal(said(await pay(s, `p${i}`)), 'ok'); await cost('b'); const many = await cost('c'); assert.ok(many <= few + 13, `the store is opened ${many} times for a press beside 13 payments, ${few} beside one`);
  assert.equal(said(await pay(s, `p${3}`)), 'already-done saved'); s.stop(); const t = await w.again(); await join(t); for (const i of [0, 7, 12]) assert.equal(said(await pay(t, `p${i}`)), 'already-done saved'); t.stop();
  const { s: b, r: back } = await w.other(code); assert.ok(back.ok); for (const i of [0, 7, 12]) { let r = await pay(b, `p${i}`); if (r.advice?.code === 'backup-gap') r = await pay(b, `p${i}`); assert.equal(said(r), 'already-done saved', 'the envelope has them all'); } b.stop();
});
test('I371 steps that are done cost the later presses nothing, and are done once all the same: in this page and in the next one', async () => {
  const w = new Together(); let opened = 0; const s = await w.open(w.d, { more: { levelFactory: () => { opened++; return w.d.level; } } as any }); await w.p.ready(s, { with: 'store' }); const c: any = await fresh(s, SPEC, true as any).then(() => s.join(SPEC)).then((j: any) => j.contract);
  const job = (on: any, i: number) => on.steps(`job ${i}`, { one: (x: any) => x.callTx.reveal(`j${i}`) }), cost = async (n: string) => { const l: number[] = []; for (let i = 0; i < 3; i++) { await wait(400); opened = 0; assert.equal(said(await c.callTx.reveal(`${n}${i}`)), 'ok'); l.push(opened); } return Math.min(...l); };
  assert.ok((await job(c, 0)).ok); const few = await cost('a'); for (let i = 1; i < 13; i++) assert.ok((await job(c, i)).ok); await cost('b'); const many = await cost('c'); assert.ok(many <= few + 13, `the store is opened ${many} times for a press beside 13 jobs, ${few} beside one`);
  const n = sent(w.io).length; assert.ok((await job(c, 3)).ok); s.stop(); const t = await w.again(), j: any = await t.join(SPEC); for (const i of [0, 7, 12]) assert.ok((await job(j.contract, i)).ok); assert.equal(sent(w.io).length, n, 'nothing went twice'); t.stop();
});
test('I371 contracts that were joined cost the later presses nothing', async () => {
  const w = new Together(); let opened = 0; const s: any = await w.open(w.d, { more: { levelFactory: () => { opened++; return w.d.level; } } as any }); await w.p.ready(s, { with: 'store' }); const c = await fresh(s);
  const cost = async (n: string) => { const l: number[] = []; for (let i = 0; i < 3; i++) { await wait(400); opened = 0; assert.equal(said(await c.reveal(`${n}${i}`)), 'ok'); l.push(opened); } return Math.min(...l); };
  const few = await cost('a'); for (let i = 0; i < 8; i++) assert.ok((await s.joinAsNew({ ...SPEC, contractAddress: (0xd00 + i).toString(16).padStart(64, '0') }, { votes: 0 })).ok); const many = await cost('b'); assert.ok(many <= few + 8, `the store is opened ${many} times for a press beside 8 other contracts, ${few} beside none`); s.stop();
});

/** Two tabs of one device; tab 1 makes a backup, and between two of its reads (at) a request of tab 2 lands, is saved and is told. */
const crossed = async (which: 'hand' | 'auto', at: 'list' | 'journal', twice = false) => {
  const { io, p, d } = world(), hand = which === 'hand', o: any = hand ? { store: false, opts: { backup: 'remind' } } : {}; let v: any; const a = await p.open(d, { ...o, more: { store: (x: any) => (v = x) } as any }), b = await p.open(d, o);
  let code = hand ? '' : await p.ready(a); const ca = await fresh(a), cb = await fresh(b, SPEC2); assert.equal(said(await cb.vote('w')), 'ok'); assert.equal(said(await ca.vote('0')), 'ok'); await wait(1_500);
  edit(io, (w) => { w.landOnSubmit = false; }); const r = cb.vote('y'); await until('with the node', () => Object.keys(io.read().mempool).length === 1); await wait(30);
  const f0 = await a.makeBackup(); assert.ok(f0.ok); if (!f0.ok) throw 0; code ||= f0.code; await wait(30);
  let hit = 0; const inExport = () => /exportBackup/.test(new Error().stack ?? ''), lands = async () => { if (++hit === 1) { block(io); assert.equal(said(await r), 'ok'); if (twice) await v.held(); /* (as the notice does: tab 1 remembers the new one) */ } else { edit(io, (w) => { w.landOnSubmit = true; }); assert.equal(said(await cb.vote('z')), 'ok'); } };
  const list = v.list, known = v.known, get = d.journal.get.bind(d.journal); let armed = false;
  v.list = async () => { const l = await list(); if (at === 'list' && armed && !hit && inExport()) await lands(); return l; };
  if (twice) v.known = async () => { if (armed && !hit && inExport()) await lands(); return known(); }; // (the first of the two: when all was read, and the page looks whether it still stands)
  d.journal.get = async (k: string) => { if (at === 'journal' && armed && hit === (twice ? 1 : 0) && inExport() && k === v.keyOf_) await lands(); return get(k); }; v.keyOf_ = keyOf(SPEC2.contractAddress, SPEC2.privateStateId!, v.scope);
  let text = ''; armed = true;
  if (hand) { const f = await a.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; assert.equal(f.advice.code, 'backup-made'); text = await f.file.text(); }
  else { edit(io, (w) => { w.landOnSubmit = true; }); const put = d.journal.put.bind(d.journal); d.journal.put = async (e: any) => { const x = await put(e); if (e.phase === 'submitting' && e.contractAddress === SPEC.contractAddress) text ||= p.shelf.text; return x; }; assert.equal(said(await ca.vote('1')), 'ok'); d.journal.put = put; }
  armed = false; assert.equal(hit, twice ? 2 : 1, 'the moment did not come'); assert.ok(text); v.list = list; v.known = known; d.journal.get = get; const { payload } = await openBox(text, code), votes = (await state(b, SPEC2)).votes; a.stop(); b.stop(); assert.equal(votes, twice ? 3 : 2);
  const c = await p.open(new Device(io), o); if (!hand) for (const x of p.shelf.data.values()) x.text = text; assert.ok((await c.restoreBackup(hand ? new Blob([text]) as any : null, code)).ok); await wait(2_000);
  assert.equal((await state(c, SPEC2))?.votes, votes, `the backup has the state from before the request, and ${payload.journal.length} requests`); c.stop();
};
for (const which of ['hand', 'auto'] as const) for (const at of ['list', 'journal'] as const) test(`I850 a request of another tab lands and is told while this one makes a backup (${which}, at its read of the ${at}): it is in the file, as a state or as a request`, () => crossed(which, at));
test('I850 another request of that tab lands and is told while the same key is read once more: that one is in the file, too', () => crossed('hand', 'journal', true));
test('I851 a deployment of another tab lands and is told while this one makes a backup: the first state of the contract is in the file', async () => {
  const { io, p, d } = world(), o: any = { store: false, opts: { backup: 'remind' } }; let v: any; const a = await p.open(d, { ...o, more: { store: (x: any) => (v = x) } as any }), b = await p.open(d, o); assert.equal(said(await (await fresh(a)).vote('0')), 'ok');
  edit(io, (w) => { w.landOnSubmit = false; }); const r = b.deploy(DEPLOY); await until('with the node', () => Object.keys(io.read().mempool).length === 1); await wait(30); let hit = 0, at = '';
  const list = v.list; v.list = async () => { const l = await list(); if (!hit && /exportBackup/.test(new Error().stack ?? '')) { hit++; block(io); const x: any = await r; assert.ok(x.ok); at = x.contractAddress; await until('told', async () => !(await d.deploys.list()).entries.length); } return l; };
  const f = await a.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; assert.equal(hit, 1); const { payload } = await openBox(await f.file.text(), f.code); a.stop(); b.stop();
  assert.ok(payload.contracts.some((c) => c.contractAddress === at) || payload.deployments?.some((e) => e.contractAddress === at), 'neither the state nor the deployment');
});

const only = process.argv[2]; let bad = 0;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; try { await fn(); console.log(`ok ${name}`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.stack ?? e).split('\n').filter(Boolean).slice(0, 9).join(' | ').slice(0, 1200)}`); } }
process.exit(bad ? 1 : 0);
