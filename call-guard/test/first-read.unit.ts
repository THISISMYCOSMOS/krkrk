// I274: startCallGuard() with an indexer that is silent or slow: one time limit for all it reads, a sentence meanwhile, and nothing of that sentence left afterwards.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { firstReads } from '../start/first-read.ts';
import { fakeProviders, memoryWorld } from './start.fixture.ts';
import { SAY, adviceForOutcome } from '../start/advice.ts';
import { block, chainOf } from './deploy.fixture.ts';
import { Device, Person, edit, join, fresh, said, SPEC, SPEC2, until, wait } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [], test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const SHIPPED = { waitMs: 120_000, pollMs: 1_000, watchMinMs: 1_000, accountMs: 10_000, startMs: 10_000, startSayMs: 2_000 };
const never = () => new Promise<never>(() => {});

/** A device whose reader of the chain can be made silent or slow; the rows onChange gave. */
async function world(o: { open?: boolean } = {}) {
  const io = memoryWorld(), p = new Person(io); let d = new Device(io); const a = await p.open(d); await p.ready(a); const c = await fresh(a); assert.equal(said(await c.vote('1')), 'ok'); await wait(20);
  if (o.open) { edit(io, (x) => { x.landOnSubmit = false; }); void c.vote('2'); await until('on its way', () => Object.keys(io.read().mempool).length === 1); } a.stop(); if (o.open) await cut();
  /** A real cut: nothing of that page goes on. */ async function cut() { const next = await d.died(); p.keys.set(next, p.keys.get(d) ?? null); d = next; }
  const rows: string[][] = [], reads: string[] = []; let how: 'silent' | number = 'silent';
  const again = (timing: Record<string, number>, opts = {}, there = false) => p.open(d, { opts: { ...opts, ...(there ? { providers: { ...fakeProviders(io), publicDataProvider: { queryContractState: () => (how === 'silent' ? never() : Promise.resolve({ data: 1 })) } } } : {}), onChange: (r: any[]) => { rows.push(r.map((x) => x.advice.text)); } }, more: { timing, chain: Object.fromEntries(['observe', 'genesis', 'identity', 'anchor'].filter((k) => typeof real[k] === 'function').map((k) => [k, async (...x: any[]) => { reads.push(k); if (how === 'silent') return never(); if (how) await wait(how); return real[k](...x); }])) } } as any), real = chainOf(io) as any;
  return { io, again, cut, rows, reads, went: () => p.went.length, set: (h: typeof how) => { how = h; } };
}
const SAYS = /Waiting for the network to answer/;

for (const open of [false, true]) test(`a silent indexer${open ? ', and a request that was under way' : ''}: open after one limit, said meanwhile, and the sentence is gone afterwards`, async () => {
  const w = await world({ open }), t = performance.now(), s = await w.again({ startMs: 400, startSayMs: 60 }), took = performance.now() - t; await wait(1);
  assert.ok(took >= 390 && took < 900, `${Math.round(took)} ms`); assert.equal(w.rows.filter((r) => r.some((x) => SAYS.test(x))).length, 1); assert.ok(SAYS.test(w.rows[0][0])); assert.ok(!w.rows.at(-1)!.some((x) => SAYS.test(x)), 'taken away');
  if (open) assert.equal(s.recovered[0]?.advice.code, 'offline'); s.stop();
});
test('a slow one: each answer comes in time and all of them together do not: the limit is one for all', async () => {
  const w = await world({ open: true }); w.set(180); const t = performance.now(), s = await w.again({ startMs: 300, startSayMs: 5_000 }), took = performance.now() - t; assert.ok(took < 700, `${Math.round(took)} ms`); assert.ok(!w.rows.flat().some((x) => SAYS.test(x))); s.stop();
});
test('one that answers: nothing is said, and what is the same for all is read once', async () => {
  const w = await world(); w.set(0); const s = await w.again({ startSayMs: 1_000 }); assert.ok(w.reads.filter((x) => x !== 'observe').length <= 1, w.reads.join()); assert.ok(!w.rows.flat().some((x) => SAYS.test(x))); s.stop();
});
test('it answers later: the page that opened without it goes on by itself', async () => {
  const w = await world(), s = await w.again({ startMs: 100, startSayMs: 5_000 }); w.set(0); assert.equal(said(await (await join(s)).vote('3')), 'ok'); s.stop();
});
for (const n of [1, 2]) test(`I300 cut right after the hand-over, and the network answers (${n} request${n > 1 ? 's' : ''}): the page is open at once, not after the next block; a press of the same is held until it is known, and the news comes by itself`, async () => {
  const w = await world({ open: true }); w.set(20); if (n > 1) { const s = await w.again(SHIPPED), c = await fresh(s, SPEC2); void c.vote('5'); await until('both on their way', () => Object.keys(w.io.read().mempool).length === 2); s.stop(); await w.cut(); w.rows.length = 0; }
  const t = performance.now(), s = await w.again(SHIPPED), took = performance.now() - t; assert.ok(took < 1_000, `${Math.round(took)} ms`);
  assert.deepEqual(s.recovered.map((r) => r.advice.code), Array(n).fill('checking')); assert.ok(!w.rows.flat().some((x) => SAYS.test(x)), 'the network answered'); await wait(1_500); assert.equal(w.rows.at(-1)?.length, n, 'the button stays off meanwhile');
  const went = w.went(), press = (await join(s)).vote('2'); await wait(10_000); assert.equal(w.went(), went, 'nothing more went'); block(w.io); const at = performance.now(); assert.equal(said(await press), 'already-done saved');
  if (n > 1) { await until('told', () => w.rows.at(-1)!.length === 1 && /is now saved/.test(w.rows.at(-1)![0])); assert.ok(performance.now() - at < 5_000, 'told a few seconds after its block'); } s.stop();
});
test('I300 nobody presses: the news of a request that was sent again comes a few seconds after its block', async () => {
  for (const ms of [1_000, 10_000, 40_000]) { const w = await world({ open: true }); w.set(20); const s = await w.again(SHIPPED); assert.equal(s.recovered[0].advice.code, 'checking'); await wait(ms); block(w.io); const at = performance.now(); await until('told', () => /is now saved/.test(w.rows.at(-1)?.[0] ?? '')); assert.ok(performance.now() - at < 5_000, `block after ${ms} ms: told ${Math.round(performance.now() - at)} ms later`); s.stop(); }
});
test('I300 a wallet that is silent while a request is sent again is under the same limit', async () => {
  const w = await world({ open: true }); w.set(20); let asked = 0; const t = performance.now(), s = await w.again({ ...SHIPPED, startMs: 2_000 }, { wallet: { getShieldedAddresses: () => { asked++; return never(); } } }); const took = performance.now() - t; assert.ok(asked && took < 2_500, `asked ${asked}, ${Math.round(took)} ms`); assert.equal(s.recovered[0].advice.code, 'checking'); s.stop();
});
for (const [what, stored] of [['the state is here', true], ['a new device', false]] as const) test(`I301 a silent indexer and a join (${what}): start and join end under one limit with a sentence that is so; it answers again: the same page joins`, async () => {
  const w = await world(), t = performance.now(), s = await w.again(SHIPPED, {}, true), opened = performance.now() - t, spec = stored ? SPEC : SPEC2; let j: any = await s.join(spec); const first = performance.now() - t;
  assert.ok(opened < 10_500 && first < 13_000, `opened after ${Math.round(opened)} ms, joined after ${Math.round(first)} ms`); assert.deepEqual([j.ok, j.advice.code], [false, 'network-down']); assert.deepEqual([j.advice.kind, j.advice.text], ['auto', SAY.joinWaits.en], 'I630');
  j = await s.joinAsNew(SPEC2, { votes: 0 }); assert.deepEqual([j.ok, j.advice.kind, j.advice.code, j.advice.text], [false, 'show', 'network-down', SAY.downNow.en], 'I630: join() again would not do what was pressed; I631'); assert.ok(performance.now() - t < 15_500, 'joinAsNew too');
  w.set(0); j = await s.join(spec); assert.equal(j.ok || j.advice.code, stored || 'state-missing'); w.set('silent'); const u = performance.now(); j = await s.join(spec); const late = performance.now() - u; assert.equal(j.advice.code, 'network-down'); assert.ok(late > 9_000 && late < 11_000, `one that answered before is waited for as long as at the start (${Math.round(late)} ms)`); s.stop();
});
test('I675, I681 an indexer that turns the app away: the third join in a row of one contract says so, joinAsNew too; other contracts count for themselves, and a join that works ends the count', async () => {
  const io = memoryWorld(), p = new Person(io), S3 = { ...SPEC, contractAddress: 'c3'.repeat(32) }, S4 = { ...SPEC, contractAddress: 'c4'.repeat(32) }; let bad = 0; const code = (j: any) => (j.ok ? 'ok' : `${j.advice.kind} ${j.advice.code}`), WAIT = 'auto network-down', SAYS_SO = 'show app-config';
  const s: any = await p.open(new Device(io), { opts: { lang: 'en', providers: { ...fakeProviders(io), publicDataProvider: { queryContractState: async () => { if (bad) throw Object.assign(new Error('indexer query failed'), { name: 'IndexerQueryError', code: 'MIDNIGHT_JS_PR_INDEXER_QUERY_FAILED', cause: { status: bad } }); return { data: 1 }; } } } } } as any);
  await p.ready(s); for (const x of [SPEC, SPEC2, S3]) await fresh(s, x); const times = async (n: number, f: () => Promise<any>) => { const l: string[] = []; for (let i = 0; i < n; i++) l.push(code(await f())); return l; };
  bad = 403; assert.deepEqual([code(await s.join(SPEC)), code(await s.join(SPEC2)), code(await s.join(S3))], [WAIT, WAIT, WAIT], 'one passing 403, three contracts'); bad = 0; await s.join(SPEC); bad = 403;
  assert.deepEqual((await Promise.all([1, 2, 3].map(() => s.join(SPEC)))).map(code), [WAIT, WAIT, WAIT], 'three at once are one trouble');
  assert.equal(code(await s.join(SPEC)), WAIT); bad = 0; assert.equal(code(await s.join(SPEC)), 'ok'); bad = 401; assert.deepEqual(await times(4, () => s.join(SPEC)), [WAIT, WAIT, SAYS_SO, SAYS_SO]);
  assert.deepEqual(await times(3, () => s.joinAsNew(S4, { votes: 0 })), ['show network-down', 'show network-down', SAYS_SO]);
  for (const x of [429, 503]) { bad = x; assert.deepEqual(await times(4, () => s.join(SPEC2)), Array(4).fill(WAIT), String(x)); } s.stop();
});
test('the reads themselves: no more wait once the limit is over, a failure is asked again, and after the start everything goes straight through', async () => {
  let n = 0, waited = 0; const chain: any = { observe: never, genesis: async () => { if (++n === 1) throw new Error('503'); return `g${n}`; } }, f = firstReads(chain, { ms: 80, sayMs: 20, wait: () => { waited++; } });
  await assert.rejects(f.chain.genesis(), /503/); assert.equal(await f.chain.genesis(), 'g2'); assert.equal(await f.chain.genesis(), 'g2'); assert.equal(f.chain.identity, undefined);
  await assert.rejects(f.chain.observe([]), /no answer in time/); const t = performance.now(); await assert.rejects(f.chain.observe([]), /no answer in time/); assert.ok(performance.now() - t < 20); assert.equal(waited, 1); f.done(); assert.equal(await f.chain.genesis(), 'g3');
});
for (const [ms, how] of [[5, 'join'], [180, 'joinAsNew'], [1_500, 'join']] as const) test(`I327 ${how}() to an address nobody deployed at, on a network that is well and takes ${ms} ms: asked for 30 seconds, and it is the address that is told, not the network`, async () => {
  const w = await world(); w.set(0); let asked = 0; const s = await w.again(SHIPPED, { providers: { ...fakeProviders(w.io), publicDataProvider: { queryContractState: async () => { asked++; await wait(ms); return null; } } } });
  const t = performance.now(), j: any = await (how === 'join' ? s.join(SPEC) : s.joinAsNew(SPEC2, { votes: 0 })), took = performance.now() - t; assert.deepEqual([j.ok, j.advice.code], [false, 'wrong-contract'], String(j.error)); assert.ok(took > 29_000 && took < 33_000 && asked >= 9, `${Math.round(took)} ms, asked ${asked} times`); s.stop();
});
test('I327 a device that works for long between two reads: that is not the silence of the network', async () => {
  let waited = 0; const chain: any = { observe: async () => { await wait(20); return 1; }, genesis: async () => { await wait(20); return 'g'; } }, f = firstReads(chain, { ms: 100, sayMs: 50, wait: () => { waited++; } });
  assert.equal(await f.chain.genesis(), 'g'); await wait(500); assert.equal(await f.chain.observe([]), 1); await wait(500); assert.deepEqual([f.silent(), waited], [false, 0]);
  // two at once are waited for once; and all of it together has the one limit
  await Promise.all([f.chain.observe([]), f.chain.observe([])]); assert.equal(waited, 1, 'said after 50 ms of waiting'); await f.chain.observe([]); await assert.rejects((async () => { for (;;) await f.chain.observe([]); })(), /no answer in time/); f.done();
});
test('I327 a request that could not be settled for another reason than the network: "checking", and "cannot be reached" only where it was asked', async () => {
  const c = { lang: 'en' as const, scope: 'me', recover: async () => {} }, code = (d: object) => adviceForOutcome('offline', 'me', c, d).advice.code;
  assert.deepEqual([{}, { fault: 'NoAnswerError' }, { fault: 'Error' }, { fault: 'InvalidStateError' }, { reason: 'not-looked-at' }, { fault: 'QuotaExceededError' }].map(code), ['offline', 'offline', 'checking', 'checking', 'checking', 'storage-full']);
  // seen in a page: the disk cannot be read once the request is with the chain
  const io = memoryWorld(), p = new Person(io), d = new Device(io), s = await p.open(d, { hooks: { afterSubmit: () => { (d.level as any)._get = async () => { throw new Error('the disk cannot be read'); }; } } }); await p.ready(s); const call = await fresh(s), r: any = await call.vote('1');
  assert.equal(said(r), 'waiting checking'); assert.doesNotMatch(r.advice.text, /cannot be reached|connection/); delete (d.level as any)._get; await until('settled', async () => (await s.recover()).every((x) => x.outcome === 'stored')); s.stop();
});

const only = process.argv[2]; let bad = 0;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; const t = performance.now(); try { await Promise.race([fn(), wait(60_000).then(() => { throw new Error('no end within 60 s'); })]); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.stack ?? e).split('\n').slice(0, 5).join(' | ').slice(0, 600)}`); } }
process.exit(bad ? 1 : 0);
