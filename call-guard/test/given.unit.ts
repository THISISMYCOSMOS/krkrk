// What an app gives along with a request (INVARIANTS I230, I231): requestId, for a circuit whose arguments are new at every press, and patchState, for what
// the private state must hold for the request. Through the start path, with its vault, its backups and a second device; the rules of the guard alone (a store
// without update(), open()) at the end. Every request here has a new argument at every press, as a random nonce has.
//   node test/given.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { requestOf } from '../src/core/request.ts';
import { PatchStateError } from '../src/browser.ts';
import { nameOf as signerOf } from './authority.fixture.ts';
import type { Joined } from '../start/index.ts';
import { HOUR, OTHER, PLAIN, PayDevice, SPEC, World, block, codeOf, expire, rawVault, rejected, until, wait, type Page } from './situations.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const nonce = () => randomBytes(8).toString('hex'), keepAll = (cur: any) => ({ ...cur, votes: cur.votes + 1 }), KEEP = { nextState: keepAll };
const NAME = 'deposit:room-7';
interface At { w: World; p: Page; c: Joined; plain: Joined }
/** A page of a person whose backup is set up, with a contract that has private state and one that has none. */
async function open(w = new World(), p?: Page): Promise<At> {
  const first = !p; p ??= await w.page(); if (first) w.code = await w.p.ready(p.s); Object.assign(p.f, KEEP);
  const j = first ? await p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }) : await p.s.join(SPEC), b = await p.s.join(PLAIN); assert.ok(j.ok && b.ok, `join: ${(j as any).advice?.code} ${(b as any).advice?.code}`); return { w, p, c: j.contract, plain: b.contract };
}
const state = (p: Page): Promise<any> => rawVault(p.s.vault).forContract(SPEC.contractAddress).get(SPEC.privateStateId);
/** What is on the chain of this circuit, whatever its arguments were. */
const went = (w: World, circuit: string) => [...w.made].filter(([id, l]) => l.startsWith(`${circuit}(`) && w.io.read().landed[id] !== undefined).length;
const cut = async (w: World, p: Page, press: () => Promise<unknown>, at: 'hand over' | 'answered' = 'answered') => {
  const { life } = p.d; life.on = (what) => { if (what === at) { life.dead = true; life.on = undefined; throw new Error('killed'); } }; void press().catch(() => {}); await until('it was cut', () => life.dead, 10_000); await wait(5); void w;
};
const again = async (w: World, p: Page): Promise<At> => open(w, await w.again(p));

for (const kind of ['with private state', 'without'] as const) {
  const of = (a: At) => (kind === 'without' ? a.plain : a.c), name = kind === 'without' ? 'plain reveal' : 'reveal';
  test(`I230 a fresh argument at every press, ${kind}: cut off after it landed, the same requestId is held once, and then goes`, async () => {
    const a = await open(), press = (x: At, id = NAME) => of(x).callTxWith({ requestId: id }).reveal(nonce()); await cut(a.w, a.p, () => press(a)); const b = await again(a.w, a.p);
    const r: any = await press(b); assert.equal(r.status, 'already-done', codeOf(r)); assert.equal(went(a.w, name), 1, 'one deposit'); assert.ok((await press(b)).ok); assert.equal(went(a.w, name), 2); a.w.stop();
  });
  test(`I230 while the first one can still land, ${kind}: nothing else goes for that name, and another name is another request`, async () => {
    const a = await open(); a.w.later(); const press = (id: string) => of(a).callTxWith({ requestId: id }).reveal(nonce()), r: any = await press(NAME); assert.ok(!r.ok && !r.sendAgain, codeOf(r)); const n = a.w.all().length;
    const q: any = await press(NAME); assert.ok(!q.ok && !q.sendAgain, codeOf(q)); assert.equal(a.w.all().length, n, 'nothing new went'); if (kind === 'without') { await press('another'); assert.equal(a.w.all().length, n + 1, 'another name goes beside it'); } a.w.stop();
  });
}
test('I230 two tabs at the same moment, without private state: one of them goes; and one name is one place in the journal', async () => {
  for (let i = 0; i < 4; i++) {
    const a = await open(); a.w.later(); const b = await open(a.w, await a.w.page(a.p.d)); const rs: any[] = await Promise.all([a, b].map((x) => x.plain.callTxWith({ requestId: NAME }).reveal(nonce())));
    assert.equal(a.w.all().length, 1, rs.map(codeOf).join(' ')); const es = (await a.p.s.guard.pending()).entries; assert.equal(es.length, 1);
    if (!i) { // and the next deposit of that name, with another argument, has the same place
      a.w.later(false); block(a.w.io); const again = () => a.plain.callTxWith({ requestId: NAME }).reveal(nonce()); await until('it is told', async () => { const r: any = await again(); return r.ok || r.status === 'already-done'; }); a.w.later(); await again();
      const next = (await a.p.s.guard.pending()).entries.filter((e) => e.id !== es[0].id); assert.deepEqual(next.map((e) => e.key), [es[0].key]);
    }
    a.w.stop();
  }
});
test('I230 a batch, and the same circuits without a name', async () => {
  const a = await open(), calls = () => [{ circuit: 'reveal', args: [nonce()] }, { circuit: 'claimItem', args: [nonce()] }]; await cut(a.w, a.p, () => a.c.batch(calls(), { requestId: NAME })); const b = await again(a.w, a.p);
  const other: any = await b.c.batch(calls()); assert.ok(other.ok, 'one that has no name is another request'); const r: any = await b.c.batch(calls(), { requestId: NAME }); assert.equal(r.status, 'already-done', codeOf(r)); assert.equal(went(a.w, 'reveal+claimItem'), 2); a.w.stop();
});
for (const plain of [false, true]) test(`I230 in steps${plain ? ', without private state' : ''}: a step with a fresh argument goes on with its own call, here and on another device`, async () => {
  const of = (x: At) => (plain ? x.plain : x.c), go = (x: At) => of(x).steps('settle', { a: (c) => c.callTxWith({ requestId: 'a' }).reveal(nonce()), b: (c) => c.batch([{ circuit: 'claimItem', args: [nonce()] }, { circuit: 'claimProceeds', args: [] }], { requestId: 'b' }) }), n = (w: World) => [went(w, `${plain ? 'plain ' : ''}reveal`), went(w, `${plain ? 'plain ' : ''}claimItem+claimProceeds`)];
  const a = await open(); a.w.later(); const first: any = await go(a); assert.ok(!first.ok && !first.sendAgain, codeOf(first)); const sent = a.w.all().length;
  // the same page, then another device: its journal knows the call from the backup only
  const q: any = await go(a); assert.ok(!q.ok); assert.equal(a.w.all().length, sent, `pressed again with another nonce: ${codeOf(q)}`); a.p.s.stop(); a.p.closed = true; await wait(5);
  const d = await a.w.page(new PayDevice(a.w.bank)); a.w.disks.set(d.d, new Map()); assert.ok((await d.s.restoreBackup(null, a.w.code)).ok); const b = await open(a.w, d);
  const r: any = await go(b); assert.ok(!r.ok, codeOf(r)); assert.equal(a.w.all().length, sent, `on the other device: ${codeOf(r)}`); a.w.later(false); block(a.w.io); let last: any; for (let i = 0; i < 5 && !(last = await go(b)).ok; i++) await wait(5); assert.ok(last.ok, codeOf(last)); assert.deepEqual(n(a.w), [1, 1]); a.w.stop();
});
test('I230 the wallet refused it: said as for any request (that the same bytes go at the next press: test/takeback.unit.ts)', async () => {
  const a = await open(); a.w.settleMs = 60_000; const p = a.p; p.s.stop(); p.closed = true; const x = await open(a.w, await a.w.page(p.d)); let first = ''; x.p.f.submit = (id) => { first = id; throw rejected(); }; const press = () => x.c.callTxWith({ requestId: NAME }).reveal(nonce());
  // (the fake SDK of this world cannot write a transaction down, so nothing is sent on: the next one waits its time out)
  const r: any = await press(); assert.equal(r.status, 'refused', codeOf(r)); x.p.f.submit = undefined; assert.ok(first); assert.equal(went(a.w, 'reveal'), 0); a.w.stop();
});
test('I230 the other device after the first one is lost: it landed and nobody was told, so the name is held once there', async () => {
  for (const plain of [false, true]) {
    const of = (x: At) => (plain ? x.plain : x.c), a = await open(); await cut(a.w, a.p, () => of(a).callTxWith({ requestId: NAME }).reveal(nonce())); a.p.s.stop(); a.p.closed = true;
    const d = await a.w.page(new PayDevice(a.w.bank)); a.w.disks.set(d.d, new Map()); assert.ok((await d.s.restoreBackup(null, a.w.code)).ok); const b = await open(a.w, d), r: any = await of(b).callTxWith({ requestId: NAME }).reveal(nonce());
    assert.equal(r.status, 'already-done', `${plain}: ${codeOf(r)}`); assert.equal(went(a.w, `${plain ? 'plain ' : ''}reveal`), 1); a.w.stop();
  }
});
test('I230 a name is written down nowhere as it is, and is never taken for an argument', async () => {
  const a = await open(); a.w.later(); await a.c.callTxWith({ requestId: 'my-secret-name' }).reveal(nonce()); await a.plain.callTxWith({ requestId: 'my-secret-name' }).reveal(nonce());
  const es = (await a.p.s.guard.pending()).entries; assert.equal(es.length, 2); assert.ok(!JSON.stringify([es, a.p.s.rows, a.p.s.recovered]).includes('my-secret-name')); a.w.stop();
  const t = (...x: unknown[]) => (requestOf as any)(...x).text; assert.equal(new Set([t('c', ['x']), t('c', [], 'x'), t('c', [{ requestId: 'x' }]), t('c', undefined, 'c'), t('d', [], 'x'), t('#', [], 'x')]).size, 6);
  assert.equal(t('c', [1], 'Zoë'), t('c', [2], 'Zoe\u0308'), 'one name in two Unicode forms'); assert.notEqual(t('c', [], '\ud800'), t('c', [], '\udfff'));
});
test('I230, I231 what is wrong is the developer\'s, thrown before anything runs', async () => {
  const a = await open(); for (const requestId of ['', '  ', 'x'.repeat(201), 7, null] as any[]) { assert.throws(() => a.c.callTxWith({ requestId }), /requestId must be a text/); assert.throws(() => a.c.batch([{ circuit: 'reveal' }, { circuit: 'claimItem' }], { requestId }), /requestId must be a text/); }
  assert.throws(() => a.c.callTxWith({ patchState: {} as any }), /patchState must be a function/); assert.throws(() => a.plain.callTxWith({ patchState: (s) => s }), /without a privateStateId/); assert.throws(() => a.c.callTxWith({ requestID: 'x' } as any), /no option "requestID"/);
  await assert.rejects(a.p.s.guard.callTx({ ...PLAIN, circuitId: 'reveal', patchState: (s: any) => s }), /needs a privateStateId/); assert.equal(a.w.all().length, 0); a.w.stop();
});

test('I231 it runs on the stored value, and is in the state and in the backup before the request goes', async () => {
  const a = await open(); assert.ok((await a.c.callTx.reveal(1n)).ok); let got: any, there: any; a.p.f.submit = () => { there = a.w.there; };
  const r = await a.c.callTxWith({ patchState: (s) => { got = s; s.amount = 5n; return s; } }).reveal(2n); assert.ok(r.ok, codeOf(r)); assert.deepEqual(got, { votes: 1, secret: 's', amount: 5n }); assert.deepEqual(await state(a.p), { votes: 2, secret: 's', amount: 5n }); assert.ok(there);
  // the device is lost at the moment the wallet has the bytes: the new secret comes back with the code
  const secret = nonce(); await cut(a.w, a.p, () => a.c.callTxWith({ patchState: (s) => ({ ...s, own: s.own ?? secret }) }).reveal(3n)); a.p.s.stop(); a.p.closed = true;
  const d = await a.w.page(new PayDevice(a.w.bank)); a.w.disks.set(d.d, new Map()); assert.ok((await d.s.restoreBackup(null, a.w.code)).ok); assert.deepEqual(await state(d), { votes: 3, secret: 's', amount: 5n, own: secret }); a.w.stop();
});
test('I231 an earlier request is open: it does not run; when that one is settled it runs on what that one left', async () => {
  const a = await open(); a.w.later(); assert.ok(!(await a.c.callTx.reveal(1n)).ok); let runs = 0; const press = () => a.c.callTxWith({ patchState: (s) => { runs++; return { ...s, score: 700 }; } }).claimItem(1n);
  const r: any = await press(); assert.equal(r.advice.code, 'previous-call-open', codeOf(r)); assert.equal(runs, 0); assert.deepEqual(await state(a.p), { votes: 0, secret: 's' }); a.w.later(false); block(a.w.io);
  let q: any; for (let i = 0; i < 4 && !(q = await press()).ok; i++) await wait(5); assert.ok(q.ok, codeOf(q)); assert.deepEqual(await state(a.p), { votes: 2, secret: 's', score: 700 }, 'both are in the state'); a.w.stop();
});
test('I231 it is not sent: the patch stays, is not made twice, and can be taken back', async () => {
  const a = await open(), secret = nonce(), press = () => a.c.callTxWith({ patchState: (s) => ({ ...s, own: s.own ?? secret }) }).reveal(1n); a.p.f.window = Promise.reject(rejected()); (a.p.f.window as any).catch(() => {}); const r: any = await press(); assert.ok(!r.ok && r.sendAgain, codeOf(r));
  assert.equal((await state(a.p)).own, secret); const g = (await a.p.s.vault.meta(SPEC.contractAddress, SPEC.privateStateId!))!.generation; await press(); assert.equal((await a.p.s.vault.meta(SPEC.contractAddress, SPEC.privateStateId!))!.generation, g, 'nothing new was stored');
  assert.equal(await a.p.s.undoChange(SPEC), true); assert.deepEqual(await state(a.p), { votes: 0, secret: 's' }); a.p.f.window = undefined; assert.ok((await press()).ok); assert.deepEqual(await state(a.p), { votes: 1, secret: 's', own: secret }); a.w.stop();
});
test('I710 the app takes its last change back in the moment a request begins in another tab: what the request put into the private state stays', async () => {
  for (const at of ['before the patch is stored', 'after it']) {
    const a = await open(), v = a.p.s.vault.forContract(SPEC.contractAddress); await v.set(SPEC.privateStateId!, { ...await v.get(SPEC.privateStateId!) as any, note: 'n' }); const b = await open(a.w, await a.w.page(a.p.d)), secret = nonce(); let go!: () => void; b.p.f.window = new Promise<void>((r) => { go = r; });
    // the undo has looked whether a request is open, and has not written yet: now the other tab presses
    const g = a.p.s.guard as any, was = g.pending; let r: Promise<any> | undefined, reached!: () => void, on: Promise<void> = new Promise((x) => { reached = x; });
    g.pending = async (...x: unknown[]) => { const l = await was.apply(g, x); if (!r) { r = b.c.callTxWith({ patchState: async (s: any) => { if (at !== 'after it') reached(); return { ...s, own: secret }; } }).reveal(1n) as Promise<any>; if (at === 'after it') void until('the patch is stored', async () => (await state(b.p))?.own === secret, 10_000).then(reached); await on; } return l; };
    const undone = await a.p.s.undoChange(SPEC); g.pending = was; go(); const q = await r; assert.ok(q.ok, `${at}: ${codeOf(q)}`); assert.deepEqual(await state(b.p), { votes: 1, secret: 's', note: 'n', own: secret }, at); assert.equal(undone, false, at); a.w.stop();
  }
});
test('I710 the same, and the request is with the chain by then: nothing is taken back below it', async () => {
  const a = await open(), v = a.p.s.vault.forContract(SPEC.contractAddress); await v.set(SPEC.privateStateId!, { ...await v.get(SPEC.privateStateId!) as any, note: 'n' }); const b = await open(a.w, await a.w.page(a.p.d)), g = a.p.s.guard as any, was = g.pending; a.w.later(); let r: any;
  const press = () => b.c.callTxWith({ patchState: (s) => ({ ...s, own: 'mine' }) }).reveal(1n); g.pending = async (...x: unknown[]) => { const l = await was.apply(g, x); r ??= await press(); return l; };
  assert.equal(await a.p.s.undoChange(SPEC), false); g.pending = was; assert.equal(r.ok, false); assert.deepEqual(await state(b.p), { votes: 0, secret: 's', note: 'n', own: 'mine' });
  a.w.later(false); block(a.w.io); for (let i = 0; i < 4 && (await state(b.p)).votes < 1; i++) { await b.p.s.recover(); await wait(5); } assert.deepEqual(await state(b.p), { votes: 1, secret: 's', note: 'n', own: 'mine' }); a.w.stop();
});
test('I231 a patch that cannot be used: app-bug, nothing sent, nothing stored, and nothing is left in the way', async () => {
  const a = await open(); let n = 0; const bad: [string, (s: any) => unknown, RegExp][] = [['throws', () => { throw new RangeError('my-secret'); }, /threw RangeError/], ['rejects', async () => { throw new Error('x'); }, /threw Error/], ['nothing', (s) => { s.x = 1; }, /gave nothing back/], ['counts', (s) => ({ ...s, n: ++n }), /on its own result/], ['adds', (s) => ({ ...s, list: [...s.list ?? [], 1] }), /on its own result/], ['a function', (s) => ({ ...s, f: () => 1 }), /patchState\(\)/]];
  for (const [what, patchState, why] of bad) { const r: any = await a.c.callTxWith({ patchState }).reveal(1n); assert.equal(codeOf(r), 'not-sent app-bug', `${what}: ${codeOf(r)}`); assert.match(String(r.error.message), why); assert.ok(!String(r.error.message).includes('my-secret')); assert.deepEqual(await state(a.p), { votes: 0, secret: 's' }, what); }
  assert.equal((await a.p.s.guard.pending()).entries.length, 0); assert.ok((await a.c.callTx.reveal(1n)).ok); a.w.stop();
});
test('I231 the app writes while the patch runs: made once more on the new value, and neither is lost; reading the state in it does not hang', async () => {
  const a = await open(); let runs = 0; const r = await a.c.callTxWith({ patchState: async (s) => { if (!runs++) await a.p.s.vault.update<any>(SPEC.contractAddress, SPEC.privateStateId!, (x) => ({ ...x, note: 'mine' })); await a.p.s.vault.forContract(SPEC.contractAddress).get(SPEC.privateStateId!); return { ...s, score: 1 }; } }).reveal(1n);
  assert.ok(r.ok, codeOf(r)); assert.deepEqual(await state(a.p), { votes: 1, secret: 's', note: 'mine', score: 1 });
  let k = 0; const q: any = await a.c.callTxWith({ patchState: async (s) => { await a.p.s.vault.update<any>(SPEC.contractAddress, SPEC.privateStateId!, (x) => ({ ...x, k: ++k })); return { ...s, score: 2 }; } }).reveal(2n); assert.ok(!q.ok && q.status === 'not-sent', codeOf(q)); a.w.stop();
});
test('I363 the wallet said it refused the request before, and it lands while patchState waits: its result is saved, nothing was "changed elsewhere", and the next press goes', async () => {
  const a = await open(); a.w.settleMs = 3_000; a.p.s.stop(); a.p.closed = true; const x = await open(a.w, await a.w.page(a.p.d)); a.w.later(); x.p.f.relayed = () => { throw rejected(); }; const r: any = await x.c.callTx.reveal('one'); assert.equal(r.status, 'refused', codeOf(r)); x.p.f.relayed = undefined;
  const press = () => x.c.callTxWith({ patchState: (s: any) => ({ ...s, note: 'mine' }) }).claimItem('two'), two: Promise<any> = press(); await wait(500); assert.equal((await state(x.p)).note, undefined, 'nothing is written while the other one can be on its way'); a.w.later(false); block(a.w.io);
  const q = await two; assert.equal(q.advice?.code, 'refused-landed', codeOf(q)); assert.deepEqual([(await state(x.p)).votes, (await state(x.p)).note], [1, undefined]); const l: any = await press(); assert.ok(l.ok, codeOf(l)); assert.deepEqual([(await state(x.p)).votes, (await state(x.p)).note], [2, 'mine']); a.w.stop();
});
test('I231 a patch that does not end can be stopped', async () => {
  const w = new World(); w.stallMs = 10; const a = await open(w), p = a.c.callTxWith({ patchState: () => new Promise(() => {}) }).reveal(1n); let row: any; await until('a way to stop', () => !!(row = a.p.s.rows.findLast((r) => r.cancel))); await row.cancel(); const r: any = await p; assert.equal(codeOf(r), 'not-sent cancelled again', codeOf(r)); assert.ok((await a.c.callTx.reveal(1n)).ok); w.stop();
});
test('I231 two tabs at once: each patch is on the value the other one left', async () => {
  const a = await open(), t = await open(a.w, await a.w.page(a.p.d)), press = (x: At, k: string) => x.c.callTxWith({ patchState: (s) => ({ ...s, [k]: 1 }) }).reveal(k); const rs: any[] = await Promise.all([press(a, 'a'), press(t, 'b')]); for (const [i, k] of ['a', 'b'].entries()) for (let j = 0; !rs[i].ok && j < 6; j++) { await wait(5); rs[i] = await press(i ? t : a, k); if (rs[i].status === 'already-done') break; }
  assert.deepEqual(await state(a.p), { votes: 2, secret: 's', a: 1, b: 1 }); a.w.stop();
});
test('I231 in a step, and with a write of the app from a copy made before it', async () => {
  const a = await open(), old = await a.p.s.providers.privateStateProvider.forContract(SPEC.contractAddress).get(SPEC.privateStateId!); const r = await a.c.steps('one', { a: (c) => c.callTxWith({ patchState: (s) => ({ ...s, x: 1 }) }).reveal(1n), b: (c) => c.batch([{ circuit: 'claimItem', args: [1n] }, { circuit: 'claimProceeds' }], { patchState: (s) => ({ ...s, y: 2 }) }) }); assert.ok(r.ok, codeOf(r)); assert.deepEqual(await state(a.p), { votes: 2, secret: 's', x: 1, y: 2 });
  await assert.rejects(a.p.s.providers.privateStateProvider.forContract(SPEC.contractAddress).set(SPEC.privateStateId!, { ...old, z: 3 }), { name: 'VaultUnreadOverwriteError' }); a.w.stop();
});
/** The provider sets each step of a request was made with, by what it did; its own keys are told from the session's by name. */
const KEYS = (n: string) => ({ zkConfigProvider: { n }, proofProvider: { n, proveTx: async (tx: any) => tx } }), nameOf = (p: any) => `${p.zkConfigProvider?.n ?? 'session'}/${p.proofProvider?.n ?? 'session'}`;
async function watched(w: World) {
  const seen: string[] = [], f = new (await import('./situations.fixture.ts')).Fault(), e: any = w.env(w.d, f, w.hooksOf(w.d, f)), sdk = e.sdk;
  const env = { find: async (p: any, o: any) => { seen.push(`find ${nameOf(p)}`); assert.ok(p.privateStateProvider && p.walletProvider && p.midnightProvider, 'the rest is the session\'s'); return e.find(p, o); }, buildDeploy: async (p: any, o: any) => { seen.push(`make ${nameOf(p)}`); return e.buildDeploy(p, o); },
    sdk: { ...sdk, createUnprovenCallTx: async (p: any, o: any) => { seen.push(`build ${nameOf(p)}`); assert.ok(!('providers' in o), 'no option of midnight-js'); return sdk.createUnprovenCallTx(p, o); }, submitTxAsync: async (p: any, o: any) => { seen.push(`prove ${nameOf(p)}`); return sdk.submitTxAsync(p, o); } }, authority: { ...e.authority, replace: async (p: any, ...a: any[]) => { seen.push(`key ${nameOf(p)}`); return e.authority.replace(p, ...a); } } };
  return { p: await w.page(w.d, { f, env }), seen, took: () => seen.splice(0) };
}
test('I233 two kinds of contracts in one session: each is found, built and proved with its own keys, in a call, a batch, a step and a deployment and a new key; one backup holds both', async () => {
  const w = new World(), { p, took } = await watched(w), BID = KEYS('bid'), own = { ...SPEC, contractAddress: OTHER, providers: BID }; w.code = await w.p.ready(p.s); Object.assign(p.f, KEEP);
  const a = await p.s.joinAsNew(SPEC, { votes: 0, secret: 'a' }); assert.deepEqual(took(), ['find session/session']); const b = await p.s.joinAsNew(own, { votes: 0, secret: 'b' }); assert.ok(a.ok && b.ok, `${codeOf(a)} ${codeOf(b)} ${(b as any).error}`); assert.deepEqual(took(), ['find bid/bid']);
  const both = ['build bid/bid', 'prove bid/bid'], theirs = ['build session/session', 'prove session/session'];
  assert.ok((await b.contract.callTx.reveal(nonce())).ok); assert.deepEqual(took(), both); assert.ok((await b.contract.callTxWith({ requestId: 'x' }).reveal(nonce())).ok); assert.deepEqual(took(), both);
  assert.ok((await b.contract.batch([{ circuit: 'reveal', args: [1] }, { circuit: 'claimItem', args: [1] }])).ok); assert.deepEqual(took(), both); assert.ok((await b.contract.steps('s', { one: (c) => c.callTx.reveal(nonce()) })).ok); assert.deepEqual(took(), both);
  assert.ok((await a.contract.callTx.reveal(nonce())).ok); assert.deepEqual(took(), theirs, 'the other one keeps the session\'s');
  const half = await p.s.join({ ...own, providers: { zkConfigProvider: BID.zkConfigProvider } }); assert.ok(half.ok); assert.ok((await half.contract.callTx.reveal(nonce())).ok); assert.deepEqual(took(), ['find bid/session', 'build bid/session', 'prove bid/session'], 'a proof provider that serves both kinds');
  const d = await p.s.deploy({ compiledContract: SPEC.compiledContract, privateStateId: 'bid', initialPrivateState: { votes: 0, secret: 'c' }, providers: BID }); assert.ok(d.ok, codeOf(d)); assert.deepEqual(took(), ['make bid/bid', 'prove bid/bid', 'find bid/bid']); assert.ok((await d.contract.callTx.reveal(nonce())).ok); assert.deepEqual(took(), both);
  took(); w.keys.at.set(OTHER, { key: signerOf(await p.s.vault.getSigningKey(OTHER)), counter: 0n }); const k = await p.s.replaceAuthority({ contractAddress: OTHER, compiledContract: SPEC.compiledContract, providers: BID }); assert.ok(k.ok, codeOf(k)); assert.deepEqual(took(), ['key bid/bid']);
  // the other device: one code, both contracts
  p.s.stop(); p.closed = true; await wait(5); const q = await w.page(new PayDevice(w.bank)); w.disks.set(q.d, new Map()); assert.ok((await q.s.restoreBackup(null, w.code)).ok); assert.ok((await q.s.join(SPEC)).ok); assert.ok((await q.s.join(own)).ok); w.stop();
});
test('I233 what is wrong with them is the developer\'s, thrown before anything runs', async () => {
  const { w, p } = await open(), no = async (providers: any, re: RegExp) => { for (const f of [() => p.s.join({ ...SPEC, providers }), () => p.s.joinAsNew({ ...PLAIN, providers }, undefined), () => p.s.deploy({ compiledContract: SPEC.compiledContract, privateStateId: 'x', initialPrivateState: {}, providers }), () => p.s.replaceAuthority({ ...SPEC, providers })]) await assert.rejects(f(), re); };
  await no({ ...KEYS('x'), walletProvider: {} }, /walletProvider": the wallet, the chain and the store are those of the session/); await no({ privateStateProvider: {} }, /only zkConfigProvider and proofProvider/); await no(null, /must be an object/); await no({ zkConfigProvider: undefined }, /zkConfigProvider is not a provider/); await no({ proofProvider: {} }, /no proveTx/);
  await assert.rejects(p.s.guard.callTx({ ...SPEC, circuitId: 'reveal', providers: { walletProvider: {} } }), /only zkConfigProvider and proofProvider.*nothing was sent/); assert.equal(w.all().length, 0); w.stop();
});
test('PatchStateError says that nothing was sent', async () => { const e = new PatchStateError('threw'); assert.match(e.message, /not sent$/); void HOUR; void expire; });

for (const [name, f] of tests) { const t = performance.now(); try { await f(); } catch (e: any) { console.log(`RED ${name}\n   ${process.env.TRACE ? e.stack : e.message}`); process.exitCode = 1; continue; } console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); }
process.exit();
