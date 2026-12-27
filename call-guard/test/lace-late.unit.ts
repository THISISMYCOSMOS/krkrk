// What the real Lace 2.5.3 answers late or without saying why (test/lace/real/shapes.json, word for word), in every kind of request of the start path:
//   I252  its worker was stopped by the browser and it has forgotten this page: connected again within the press, and the account asked for again
//   I251  no DUST, inside effect's Cause as plain data
//   I253  "Transaction submission failed": what the node says of these bytes, and when that counts
//   node test/lace-late.unit.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SAY } from '../start/advice.ts';
import { connector, onlyWallet } from '../start/connect.ts';
import { extrinsic, nodeRefuses } from '../start/nodesays.ts';
import { ACTS, ACCOUNT, block, codeOf, Fault, online, sentence, wait, World, type Act, type Page } from './situations.fixture.ts';
import { X } from './situations.x.ts';

let passed = 0; const ok = (what: string) => { passed++; console.log(`ok ${what}`); }, cell: any = { say() {}, also() {}, limit() {} }, OTHER = 'c1'.repeat(32);
const { shapes } = JSON.parse(fs.readFileSync(new URL('./lace/real/shapes.json', import.meta.url), 'utf8')) as { shapes: any[] };
const errorOf = (x: any): any => { const { error, cause, ...own } = x, e: any = error === true ? new Error(own.message) : { ...(error === undefined ? {} : { error }) }; Object.assign(e, own); if (cause) e.cause = errorOf(cause); return e; };
const said = (scene: string, method: string) => errorOf(shapes.find((s) => s.scene === scene && s.method === method && s.throws).throws);
const LOST = () => said('worker-restarted, unlocked', 'getShieldedAddresses'), REMOVED = () => said('site removed', 'getShieldedAddresses'), NO_DUST = () => said('no-dust', 'balanceUnsealedTransaction'), FAILED = () => said('submit, one byte changed', 'submitTransaction');

/** Lace as this site sees it: one connection for all its pages. */
class Lace {
  connects = 0; state: 'on' | 'forgot' | 'removed' = 'on'; /** The account it gives after connecting again. */ then?: string; answer: 'yes' | 'no' | 'never' = 'yes'; f!: Fault;
  injected = { rdns: 'io.lace.wallet', name: 'lace', connect: async () => { this.connects++; await wait(2); if (this.answer === 'never') await new Promise(() => {}); if (this.answer === 'no') throw said('connect, refused by the person', 'connect'); this.state = 'on'; if (this.then) this.f.account = this.then; return {}; } };
  api(inner: any) { return new Proxy(inner, { get: (o, k) => (typeof o[k] !== 'function' || k === 'getConnectionStatus' || k === 'getConfiguration' ? o[k] : async (...a: unknown[]) => { await wait(0); if (this.state === 'forgot') throw LOST(); if (this.state === 'removed') throw REMOVED(); return o[k](...a); }) }); }
}
const wallets = (...w: unknown[]) => { (globalThis as any).midnight = Object.fromEntries(w.map((x, i) => [`w${i}`, x])); };
async function begin(a: Act, o: { env?: any; more?: any } = {}) {
  const x = new X(a, cell), l = new Lace(), f = l.f = new Fault(); wallets(l.injected);
  x.p = await x.w.page(undefined, { f, env: { coin: () => ACCOUNT, ...o.env?.(x.w, f) }, opts: { wallet: { ...l.api(x.w.connected(x.w.d, f)), ...Object.fromEntries(['getConnectionStatus', 'getDustBalance', 'getShieldedAddresses', 'makeTransfer', 'submitTransaction'].map((k) => [k, (l.api(x.w.connected(x.w.d, f)) as any)[k]])), ...o.more } }, timing: { ...a.timing, connectMs: 40 } as any });
  await x.w.p.ready(x.p.s); await a.prep(x.w, x.p, true); await wait(5); return { x, l, f };
}
const told = (r: any, key: keyof typeof SAY) => { sentence(r.advice); assert.equal(r.advice.text, SAY[key].en); };

for (const a of ACTS) { // I252: the press itself connects again, without a word
  const { x, l, f } = await begin(a); l.state = 'forgot';
  const r = await x.press(); assert.ok(r.ok, `${a.row}: ${codeOf(r)}`); assert.equal(l.connects, 1, `${a.row}: connected ${l.connects} times`); await x.end();
  // the account is asked for again: another one was picked in the window. Nothing goes; with the right one it does
  l.state = 'forgot'; l.then = OTHER; const all = x.w.all().length, w = await x.press(x.p, 2); assert.deepEqual([w.status, w.advice.code, w.sendAgain], ['not-sent', 'other-account', true], `${a.row}: ${codeOf(w)}`); assert.equal(x.w.all().length, all, `${a.row}: it went for another account`);
  l.then = undefined; f.account = ACCOUNT; const q = await x.press(x.p, 2); assert.ok(q.ok, `${a.row}: ${codeOf(q)}`); x.w.stop();
}
ok('a wallet that has forgotten the page: every kind of request connects it again, once, and asks which account it has now');

for (const a of ACTS) for (const how of ['no', 'never', 'two wallets', 'none', 'removed'] as const) { // the sentence says what helps, and nothing was proved for it
  const { x, l, f } = await begin(a); l.state = how === 'removed' ? 'removed' : 'forgot'; if (how === 'no' || how === 'never') l.answer = how; if (how === 'two wallets') wallets(l.injected, { rdns: 'org.other', connect: async () => assert.fail('asked the other wallet') }); if (how === 'none') wallets();
  let proofs = 0; f.prove = { then: (y: any, z: any) => { proofs++; return Promise.resolve().then(y, z); } }; const all = x.w.all().length, r = await x.press();
  assert.equal(r.status, 'not-sent', `${a.row}, ${how}: ${codeOf(r)}`); assert.equal(r.advice.code, how === 'removed' ? 'wallet-permission' : 'wallet-disconnected', `${a.row}, ${how}: ${codeOf(r)}`); told(r, how === 'removed' ? 'siteRemoved' : 'connectAgain');
  if (a.row !== 'key') assert.equal(proofs, 0, `${a.row}, ${how}: proved in vain`); /* (a key change has no proof of its own) */ assert.equal(x.w.all().length, all); if (how !== 'no' && how !== 'never') assert.equal(l.connects, 0, `${a.row}, ${how}: connected`);
  l.state = 'on'; x.calm(); const q = await x.press(); assert.ok(q.ok, `${a.row}, ${how}, connected by the person: ${codeOf(q)}`); x.w.stop();
}
ok('where it cannot be connected from here (the person said no, no answer, two wallets, none, the site was taken off): not proved, not sent, and the sentence says to connect again');

{ // never without a press; and once for two presses
  const { x, l } = await begin(ACTS[0]); x.w.waitMs = 40; x.w.later(); const r = await x.press(); assert.ok(!r.ok); l.state = 'forgot'; await x.p.s.recover(); online(); await wait(60); assert.equal(l.connects, 0, 'a look of the watch connected the wallet'); x.w.stop();
  const y = await begin(ACTS[1]); y.l.state = 'forgot'; const rs = await Promise.all([y.x.press(y.x.p, 1, { alone: false }), y.x.press(y.x.p, 2, { alone: false })]); assert.ok(rs.every((q) => q.ok), rs.map(codeOf).join()); assert.equal(y.l.connects, 1, 'two presses, two windows'); y.x.w.stop();
  let n = 0; const c = connector('x', { wallet: () => ({ connect: async () => { n++; await wait(1); } }) }), one = c.again; assert.equal(await one(), false, 'nobody pressed'); const left = c.press(); assert.deepEqual(await Promise.all([one(), one()]), [true, true]); assert.equal(n, 1); assert.equal(await one(), true); assert.equal(n, 2); left(); left(); assert.equal(await one(), false); c.press(); assert.equal(await one(), true, 'the end of one press ended another'); const none = connector('x', { wallet: () => undefined }); none.press(); assert.equal(await none.again(), false);
  assert.equal(onlyWallet({ mnLace: { rdns: 'a', connect() {} }, uuid: { rdns: 'a', connect() {} } })?.rdns, 'a', 'one wallet under two names'); assert.equal(onlyWallet({ a: { rdns: 'a', connect() {} }, b: { rdns: 'b', connect() {} } }), undefined); for (const no of [null, 'x', {}, { a: null }, { a: {} }]) assert.equal(onlyWallet(no), undefined);
  ok('only for a press, and once for two of them');
}
for (const a of ACTS) { // it forgot the page between the last question and the hand-over: the same bytes once more
  const { x, l, f } = await begin(a); const ids: string[] = []; let once = true; f.submit = (id) => { ids.push(id); if (once) { once = false; l.state = 'forgot'; throw LOST(); } };
  const r = await x.press(); assert.ok(r.ok, `${a.row}: ${codeOf(r)}`); assert.equal(l.connects, 1); assert.equal(ids[0], ids[1], 'another transaction'); await x.end(); x.w.stop();
}
ok('forgotten right before the hand-over: connected again, and the very same transaction goes');
for (const a of ACTS) { // I285: and another account was picked in that window: these bytes were made for the one before. Its wallet does not get them
  const { x, l, f } = await begin(a); const ids: string[] = []; let once = true; f.submit = (id) => { ids.push(id); if (once) { once = false; l.state = 'forgot'; l.then = OTHER; throw LOST(); } };
  const all = x.w.all().length, r = await x.press(); assert.equal(ids.length, 1, `${a.row}: handed to the wallet of another account: ${codeOf(r)}`); assert.equal(x.w.all().length, all); assert.ok(!r.ok); assert.equal(r.advice.code, 'other-account', `${a.row}: ${codeOf(r)}`); sentence(r.advice);
  l.then = undefined; f.account = ACCOUNT; await wait(8); await x.follow(); x.w.stop();
}
ok('forgotten right before the hand-over, and connected again with another account: it is not handed over');

for (const a of ACTS) { // I251
  const { x, f } = await begin(a); f.window = { then: (_: any, no: any) => Promise.reject(NO_DUST()).then(undefined, no) }; if (a.row === 'pay') { /* (its window is makeTransfer's) */ }
  const r = await x.press(); if (a.row === 'key' && !r.ok) { assert.equal(r.advice.code, 'not-enough-funds', codeOf(r)); } else assert.deepEqual([r.status, r.advice.code, r.sendAgain], ['not-sent', 'not-enough-funds', true], `${a.row}: ${codeOf(r)}`); f.window = undefined; const q = await x.press(); assert.ok(q.ok, codeOf(q)); await x.end(); x.w.stop();
}
ok('"no DUST" as Lace says it: every kind of request says so');

// ---- I253. The node, as the devnet answers: test/lace/real/nodesays.cjs asks the real one the same
Object.defineProperty(Object.prototype, 'serialize', { configurable: true, value(this: any) { return new TextEncoder().encode(JSON.stringify({ id: this.id })); } }); // (the transactions of this world are plain objects)
class Node { says: 'valid' | number | 'undecided' = 'valid'; none: number | 'valid' = 1; height = 100; at = `0x${'ab'.repeat(32)}`; mode: 'up' | 'down' | 'silent' | 'html' | 'error' = 'up'; asked: any[] = [];
  answer = (n: 'valid' | 'undecided' | number) => (n === 'valid' ? `0x00${'00'.repeat(20)}` : n === 'undecided' ? '0x010101' : `0x010007${n.toString(16).padStart(2, '0')}`);
  fetch = async (_: string, o: any): Promise<any> => { const { method, params } = JSON.parse(o.body); this.asked.push([method, params]); if (this.mode === 'down') throw new TypeError('Failed to fetch'); if (this.mode === 'silent') return new Promise(() => {}); if (this.mode === 'html') return new Response('<html>'); if (this.mode === 'error') return Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32601, message: 'Method not found' } });
    return Response.json({ jsonrpc: '2.0', id: 1, result: method === 'chain_getBlockHash' ? this.at : method === 'chain_getHeader' ? { number: `0x${this.height.toString(16)}` } : this.answer(params[1].slice(4, -64) === extrinsic('00') ? this.none : this.says) }); };
}
const ask = (n: Node, o: any = {}) => nodeRefuses({ uri: 'http://node.test', tx: 'aabb', height: async () => 100, fetch: n.fetch as any, ms: 60, ...o }), set = (x: Partial<Node>) => Object.assign(new Node(), x);
{
  assert.equal(await ask(set({ says: 196 })), 196); assert.equal(await ask(set({ says: 196 }), { uri: 'wss://node.test/rpc' }), 196); assert.equal(await ask(set({ says: 196 }), { tx: new Uint8Array([0xaa, 0xbb]) }), 196);
  const n = set({ says: 196 }); await ask(n); assert.ok(n.asked.filter(([m]) => m !== 'chain_getBlockHash').every(([, p]) => p.at(-1) === n.at), 'all of one block'); assert.ok(n.asked.every(([m]) => ['chain_getBlockHash', 'chain_getHeader', 'state_call'].includes(m)), 'it only asks');
  for (const [what, x, o] of [['valid', { says: 'valid' }], ['on the chain already', { says: 244 }], ['another kind of "invalid"', { says: 'undecided' }], ['down', { says: 196, mode: 'down' }], ['silent', { says: 196, mode: 'silent' }], ['a page of a proxy', { says: 196, mode: 'html' }], ['no such method', { says: 196, mode: 'error' }],
    ['behind the indexer', { says: 196, height: 99 }], ['no height known', { says: 196 }, { height: async () => undefined }], ['no indexer', { says: 196 }, { height: async () => { throw new Error('down'); } }], ['every question gets the same answer', { says: 1 }], ['what is no transaction is fine for it', { says: 196, none: 'valid' }], ['no hash', { says: 196, at: '0x' }], ['no address', { says: 196 }, { uri: undefined }], ['no bytes', { says: 196 }, { tx: undefined }]] as [string, any, any?][]) assert.equal(await ask(set(x), o), undefined, what);
  assert.equal(extrinsic('00'.repeat(4996)).slice(0, 18), '254e040500114e0000'); ok('only an explicit refusal, on a block the indexer has not passed, that a wrong question does not get too: 15 others say nothing'); // (the first bytes of a real one on the devnet)
}
const NODE = 'http://node.test/', real = globalThis.fetch; let node = new Node(); globalThis.fetch = (async (u: any, o: any) => (String(u).startsWith(NODE) ? node.fetch(String(u), o) : real(u, o))) as any;
const asking = { more: { getConfiguration: async () => ({ networkId: 'undeployed', substrateNodeUri: NODE }) }, env: (w: World, f: Fault) => { const chain: any = w.env(w.d, f, w.hooksOf(w.d, f)).chain; return { chain: { ...chain, identity: async () => ({ network: await chain.genesis(), height: 100 }) } }; } };
for (const a of ACTS) {
  node = set({ says: 196 }); const { x, f } = await begin(a, asking); f.submit = () => { throw FAILED(); }; const t = performance.now(), r = await x.press(); // the node refused it, and nothing went
  if (a.row === 'key') assert.equal(r.advice.code, 'authority-refused', codeOf(r)); else assert.ok(r.advice.code === 'node-refused' || (a.row === 'pay' && /did not accept the payment/.test(r.advice.text)) || (a.row === 'deploy' && r.sendAgain), `${a.row}: ${codeOf(r)} ${r.advice.text}`); assert.ok(performance.now() - t < 5_000);
  f.submit = undefined; await wait(8); await x.follow(); x.w.stop();
  // the connection broke, and the transaction is on its way: the node finds nothing wrong with it. Never a refusal, and once
  for (const says of ['valid', 244] as const) { node = set({ says }); const { x: y, f: g } = await begin(a, asking); y.w.waitMs = 60; let broke = true; g.relayed = () => { if (broke) { broke = false; throw FAILED(); } }; y.w.later(); const q = await y.press(); assert.ok(!q.ok && q.advice.code !== 'node-refused' && !(a.row !== 'key' && a.row !== 'deploy' && a.row !== 'pay' && q.sendAgain), `${a.row}, ${says}: ${codeOf(q)}`); y.calm(); await y.follow(); y.w.stop(); }
  // it says no to a transaction that lands all the same (it was asked late, or another node has it): the next press asks the chain first
  node = set({ says: 228 }); const { x: z, f: h } = await begin(a, asking); h.relayed = () => { throw FAILED(); }; z.w.waitMs = 60; z.w.later(); const u = await z.press(); assert.ok(!u.ok); z.calm(); block(z.w.io); await wait(8); await z.follow(); z.w.stop();
}
globalThis.fetch = real; delete (Object.prototype as any).serialize;
ok('"Transaction submission failed": what the node refuses is told at once and can be pressed again; what is on its way is waited for; nothing is done twice either way');
console.log(`lace-late: ${passed} ok`); process.exit(0);
