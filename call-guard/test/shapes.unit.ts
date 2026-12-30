// I611: what an app gives may be any object that midnight-js takes: a class with #private fields, a frozen object, one with getters, a Proxy. Everything the start path derives from it reads the app's own object.
// Every provider in every shape, through a call, a batch, a step, a deployment, a new key and the app's own use of cg.providers; the era check of midnight-js itself (it reads supportedEras) stands before the fake chain.
//   node test/shapes.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { assertProvidersSupportEra } from '@midnightntwrk/midnight-js-types';
import { overlay } from '../src/core/overlay.ts';
import { onlyBalances } from '../src/providers.ts';
import { fakeProviders } from './start.fixture.ts';
import { DEPLOY, Fault, SPEC, World, codeOf, pay } from './situations.fixture.ts';

const only = process.argv[2]; const tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
/** The same members, held another way. Each shape throws where a method or a getter does not run on the object itself. */
export const SHAPES: Record<string, (x: Record<string, any>) => any> = {
  plain: (x) => x,
  'a class with #private fields': (x) => {
    class Own { #in: Record<string, any>; constructor(i: Record<string, any>) { this.#in = i; } static { for (const k of Object.keys(x)) Object.defineProperty(Own.prototype, k, typeof x[k] === 'function' ? { configurable: true, writable: true, value(this: Own, ...a: unknown[]) { return this.#in[k](...a); } } : { configurable: true, get(this: Own) { return this.#in[k]; } }); } }
    return new Own(x);
  },
  frozen: (x) => Object.freeze({ ...x }),
  getters: (x) => { const o = {}; for (const k of Object.keys(x)) Object.defineProperty(o, k, { enumerable: true, get(this: unknown) { if (this !== o) throw new TypeError(`${k} was read on another object`); return x[k]; } }); return o; },
  'a Proxy': (x) => { const p: any = new Proxy({}, { get: (_, k, on) => { if (on !== p) throw new TypeError(`${String(k)} was read on another object`); return x[k as string]; }, has: (_, k) => k in x, set: () => false, defineProperty: () => false }); return p; },
};
const NAMES = ['proofProvider', 'walletProvider', 'midnightProvider', 'publicDataProvider', 'zkConfigProvider', 'privateStateProvider'];
for (const [shape, make] of Object.entries(SHAPES)) for (const name of [...NAMES, 'all of them']) test(`I611 ${name}: ${shape}`, async () => {
  const w = new World(), hooks = w.hooksOf(w.d, new Fault()), p: any = fakeProviders(w.io, hooks), eras = ['v9']; let asked = 0;
  Object.assign(p, { publicDataProvider: { queryContractState: async () => { asked++; return { is: 'there' }; } }, zkConfigProvider: { getVerifierKeys: async () => [] }, privateStateProvider: { get: async () => { throw new Error('the app store is not asked'); } } });
  for (const n of NAMES) { p[n].supportedEras = eras; if (name === n || name === 'all of them') p[n] = make(p[n]); }
  (assertProvidersSupportEra as any)('v9', p); // (plain midnight-js takes them)
  const env = w.env(w.d, new Fault(), hooks) as any, check = (q: any) => { (assertProvidersSupportEra as any)('v9', q); assert.equal(q.walletProvider.getCoinPublicKey(), p.walletProvider.getCoinPublicKey()); }, { sdk, authority } = env;
  const page = await w.page(w.d, { opts: { providers: p }, env: { sdk: { ...sdk, submitTxAsync: async (q: any, o: any) => { check(q); return sdk.submitTxAsync(q, o); } }, authority: { ...authority, replace: async (q: any, ...a: any[]) => { check(q); return authority.replace(q, ...a); } } } }), { s } = page; w.code = await w.p.ready(s);
  const j = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok, codeOf({ status: '', ...j })); const ok = (what: string, r: any) => assert.ok(r.ok, `${what}: ${codeOf(r)} ${r.error?.message} ${r.error?.cause?.message ?? ''}`);
  ok('callTx', await j.contract.callTx.reveal(1n)); ok('batch', await j.contract.batch([{ circuit: 'reveal', args: [2n] }, { circuit: 'claimItem', args: [2n] }])); ok('steps', await j.contract.steps('s', { one: (c) => c.callTx.reveal(3n) }));
  ok('deploy', await s.deploy({ ...DEPLOY, privateStateId: 'owner1' })); ok('replaceAuthority', await s.replaceAuthority({ contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract })); assert.ok(asked > 0);
  // what the app does by itself with cg.providers
  check(s.providers); const n = w.all().length, id = await s.providers.midnightProvider.submitTx(await s.providers.walletProvider.balanceTx({ id: 'ab'.repeat(32) })); assert.equal(id, 'ab'.repeat(32)); assert.equal(w.all().length, n + 1); w.stop();
});
for (const [shape, make] of Object.entries(SHAPES)) test(`I611 backupStore and wallet: ${shape}`, async () => {
  const w = new World(), f = new Fault(), store = w.p.shelf.for(w.d.life) as Record<string, any>, { s } = await w.page(w.d, { f, opts: { backupStore: make(store), wallet: make(w.connected(w.d, f)) } }); w.code = await w.p.ready(s);
  const j = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); assert.ok((await j.contract.callTx.reveal(1n)).ok); const p = await pay(s); assert.ok(p.ok, codeOf(p)); const g = await s.forgetBackup(); assert.equal(g.code, 'backup-forgotten'); w.stop();
});
test('I611 overlay(): what is written stays in it, or goes to the app where it is the app\'s to write; what is replaced is seen in every way of looking', async () => {
  const app: any = { a: 1, f() { return this; } }, x = overlay(app, { b: 2 }); x.a = 5; assert.equal(app.a, 1); assert.equal(x.a, 5); assert.equal(x.f(), app); assert.ok('b' in x && 'f' in x && !('c' in x)); assert.deepEqual(Object.keys({ ...x }).sort(), ['a', 'b', 'f']); delete (x as any).a; assert.equal(x.a, 1);
  const y = overlay(app, { b: 2 }, true); y.a = 7; y.b = 3; assert.deepEqual([app.a, app.b, y.b], [7, undefined, 3]); assert.throws(() => { 'use strict'; overlay(Object.freeze({ a: 1 }), {}, true).a = 2; }, TypeError);
  class K {} assert.ok(overlay(new K()) instanceof K); const none = overlay(null); none.submitTx = 1; assert.equal(none.submitTx, 1); assert.equal(overlay({ g: onlyBalances(() => 1) }).g(), 1);
});

test('I620 the app puts its own submitTx into cg.providers.midnightProvider: the requests go through it, also where it calls the one that was there', async () => {
  const w = new World(), { s } = await w.page(); w.code = await w.p.ready(s); const j = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); const mp: any = s.providers.midnightProvider, was = mp.submitTx; let mine = 0;
  mp.submitTx = async (tx: unknown) => { mine++; return was(tx); }; assert.ok((await j.contract.callTx.reveal(1n)).ok); assert.equal(mine, 1);
  mp.submitTx = async () => { mine++; throw new Error('the app says no'); }; assert.equal((await j.contract.callTx.reveal(2n)).ok, false); assert.equal(mine, 2); w.stop();
});

test('I652 the guard\'s own request through a submitTx of the app that calls the one before it is no transaction of the app: a value no backup can hold is still refused, until the app sends one', async () => {
  const w = new World(), { s } = await w.page(); w.code = await w.p.ready(s); const j = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); const mp: any = s.providers.midnightProvider, was = mp.submitTx; const v = s.vault.forContract(SPEC.contractAddress), odd = { m: { a: undefined } };
  for (const wrap of [(tx: any) => tx, (tx: any) => new Proxy(tx, {}), (tx: any) => Object.assign(Object.create(Object.getPrototypeOf(tx)), tx)]) { /* I674: also an object of the app's own around it */ mp.submitTx = async (tx: unknown) => was(wrap(tx)); assert.ok((await j.contract.callTx.reveal(1n)).ok); await v.get(SPEC.privateStateId!); await assert.rejects(v.set(SPEC.privateStateId!, odd), { name: 'JournalValueError' }); }
  await mp.submitTx({ id: 'ab'.repeat(32) }); await v.set(SPEC.privateStateId!, odd); w.stop();
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); } catch (e: any) { console.log(`RED ${name}\n   ${process.env.TRACE ? e.stack : e.message}`); process.exitCode = 1; continue; } console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); }
process.exit();
