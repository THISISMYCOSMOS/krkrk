// I274: startCallGuard() with an indexer that is silent or slow: one time limit for all it reads, a sentence meanwhile, and nothing of that sentence left afterwards.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { firstReads } from '../start/first-read.ts';
import { memoryWorld } from './start.fixture.ts';
import { block, chainOf } from './deploy.fixture.ts';
import { Device, Person, edit, join, fresh, said, SPEC2, until, wait } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [], test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const SHIPPED = { waitMs: 120_000, pollMs: 1_000, watchMinMs: 1_000, accountMs: 10_000, startMs: 10_000, startSayMs: 2_000 };
const never = () => new Promise<never>(() => {});

/** A device whose reader of the chain can be made silent or slow; the rows onChange gave. */
async function world(o: { open?: boolean } = {}) {
  const io = memoryWorld(), p = new Person(io); let d = new Device(io); const a = await p.open(d); await p.ready(a); const c = await fresh(a); assert.equal(said(await c.vote('1')), 'ok'); await wait(20);
  if (o.open) { edit(io, (x) => { x.landOnSubmit = false; }); void c.vote('2'); await until('on its way', () => Object.keys(io.read().mempool).length === 1); } a.stop(); if (o.open) await cut();
  /** A real cut: nothing of that page goes on. */ async function cut() { const next = await d.died(); p.keys.set(next, p.keys.get(d) ?? null); d = next; }
  const rows: string[][] = [], reads: string[] = []; let how: 'silent' | number = 'silent';
  const again = (timing: Record<string, number>, opts = {}) => p.open(d, { opts: { ...opts, onChange: (r: any[]) => { rows.push(r.map((x) => x.advice.text)); } }, more: { timing, chain: Object.fromEntries(['observe', 'genesis', 'identity', 'anchor'].filter((k) => typeof real[k] === 'function').map((k) => [k, async (...x: any[]) => { reads.push(k); if (how === 'silent') return never(); if (how) await wait(how); return real[k](...x); }])) } } as any), real = chainOf(io) as any;
  return { io, again, cut, rows, reads, went: () => p.went.length, set: (h: typeof how) => { how = h; } };
}
const SAYS = /Waiting for the network to answer/;

for (const open of [false, true]) test(`a silent indexer${open ? ', and a request that was under way' : ''}: open after one limit, said meanwhile, and the sentence is gone afterwards`, async () => {
  const w = await world({ open }), t = performance.now(), s = await w.again({ startMs: 400, startSayMs: 60 }), took = performance.now() - t;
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
test('I300 a wallet that is silent while a request is sent again is under the same limit', async () => {
  const w = await world({ open: true }); w.set(20); let asked = 0; const t = performance.now(), s = await w.again({ ...SHIPPED, startMs: 2_000 }, { wallet: { getShieldedAddresses: () => { asked++; return never(); } } }); const took = performance.now() - t; assert.ok(asked && took < 2_500, `asked ${asked}, ${Math.round(took)} ms`); assert.equal(s.recovered[0].advice.code, 'checking'); s.stop();
});
test('the reads themselves: no more wait once the limit is over, a failure is asked again, and after the start everything goes straight through', async () => {
  let n = 0, waited = 0; const chain: any = { observe: never, genesis: async () => { if (++n === 1) throw new Error('503'); return `g${n}`; } }, f = firstReads(chain, { ms: 80, sayMs: 20, wait: () => { waited++; } });
  await assert.rejects(f.chain.genesis(), /503/); assert.equal(await f.chain.genesis(), 'g2'); assert.equal(await f.chain.genesis(), 'g2'); assert.equal(f.chain.identity, undefined);
  await assert.rejects(f.chain.observe([]), /no answer in time/); const t = performance.now(); await assert.rejects(f.chain.observe([]), /no answer in time/); assert.ok(performance.now() - t < 20); assert.equal(waited, 1); f.done(); assert.equal(await f.chain.genesis(), 'g3');
});

const only = process.argv[2]; let bad = 0;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; const t = performance.now(); try { await Promise.race([fn(), wait(60_000).then(() => { throw new Error('no end within 60 s'); })]); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.stack ?? e).split('\n').slice(0, 5).join(' | ').slice(0, 600)}`); } }
process.exit(bad ? 1 : 0);
