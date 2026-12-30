// I731: the clock of the device is set back while two tabs are open. Which came first, the press in this tab or the word in the other one, is not read off that clock alone: a request that landed and was told
// after the press began holds it, and one that was told before it does not hold it for as long as the clock was set back.   node test/clockback.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { toldLog, setBack, type ToldRow } from '../src/told.ts';
import type { JournalEntry } from '../src/core/types.ts';
import { Browser } from './aside.fixture.ts';
import { ADDR, PSID, memoryWorld } from './start.fixture.ts';

const ok = (m: string) => console.log(`ok I731 ${m}`), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), HOUR = 3_600_000;
const Was = Date; let off = 0; globalThis.Date = new Proxy(Was, { construct: (D, a) => (a.length ? Reflect.construct(D, a) : new D(D.now() + off)), get: (D, k) => (k === 'now' ? () => D.now() + off : Reflect.get(D, k)) });
const any = () => true, entry = (id: string) => ({ id, key: 'k', createdAt: new Date().toISOString() }) as JournalEntry;
const tabs = (n = 2) => { const rows: ToldRow[] = [], store = { read: async () => [...rows], add: async (r: ToldRow) => { rows.unshift(r); } }; return Array.from({ length: n }, () => toldLog(store)); };
const ids = async (t: ReturnType<typeof toldLog>, p: ReturnType<typeof t.press>) => (await t.since(p, any)).map((e) => e.id);

{ const at = Date.now(); off = -HOUR; assert.ok(Date.now() < at - HOUR + 1_000 && new Date().getTime() < at - HOUR + 1_000, 'the clock of this test is set'); off = 0; }
{ // the measure itself: only what is set back counts, not what a sleeping device loses, nor how coarsely a browser tells the time
  let wall = 1e12, mono = 0; const back = setBack(() => wall, () => mono), go = (w: number, m = w) => { wall += w; mono += m; return back(); };
const near = (x: number, y: number) => assert.ok(Math.abs(x - y) <= 20, `${x}, not ${y}`);
  for (const [w, m, is] of [[1_000, 1_000, 0], [1_010, 1_000, 0], [990, 1_000, 0]]) assert.equal(go(w, m), is); near(go(-4_000, 1_000), 5_000); near(go(1_000), 5_000); near(go(HOUR, 0), 5_000); /* asleep, or set forward */ near(go(-HOUR, 0), 5_000 + HOUR);
  for (let i = 0; i < 1_000; i++) go(i % 2 ? 995 : 1_005, 1_000); near(back(), 5_000 + HOUR); // no sum of small things
}
for (const by of [0, 50, 5_000, HOUR]) {
  off = 0; const [a, b] = tabs(), p = b.press(); await sleep(20); off = -by; a.told('x'); await a.keep(entry('x')); assert.deepEqual(await ids(b, p), ['x'], `told after the press, the clock ${by} ms back`);
  off += 2 * HOUR; await sleep(20); assert.deepEqual(await ids(b, p), ['x'], 'and set forward later: still after that press'); await sleep(20);
  assert.deepEqual(await ids(b, b.press()), [], 'a new press of somebody who was told');
}
for (const by of [0, 5_000, HOUR]) { // told, then the clock is set back, then a press that means it once more
  off = 0; const [a, b] = tabs(); a.told('x'); await a.keep(entry('x')); await sleep(20); off = -by; const first = await ids(b, b.press()); assert.ok(first.length <= (by ? 1 : 0), 'where nobody can say, it is held'); await sleep(20);
  assert.deepEqual(await ids(b, b.press()), [], `once, not for the ${by} ms`);
}
{ // the same while this page looks for another press of its own: a look that began before the row was there does not hide it from the press it is for
  off = 0; const [a, b] = tabs(), p = b.press(); await sleep(10); assert.deepEqual(await ids(b, p), []); off = -5_000; a.told('x'); await a.keep(entry('x')); assert.deepEqual(await ids(b, p), ['x']); assert.deepEqual(await ids(b, p), ['x'], 'and the next look for the same wish');
}
ok('two tabs and one log: after the press is after it, however the clock is set; before it holds a press once at the most');

for (const plain of [false, true]) for (const by of [0, 5_000]) for (const wait of [150, 1_500]) {
  off = 0; const io = memoryWorld(), b = new Browser(io); b.timing = { waitMs: 5_000 }; b.hooks = { bytes: true } as any; const says: string[] = [], landed = () => Object.keys(io.read().landed).length;
  const spec = { contractAddress: ADDR, ...(plain ? {} : { privateStateId: PSID }), compiledContract: { name: 'Voting' } } as any;
  const s1 = await b.start(); await b.ready(s1); const j1: any = await s1.joinAsNew(spec, (plain ? undefined : { votes: 0, secret: 's' }) as any); assert.ok(j1.ok);
  const s2 = await b.start({ onChange: (rows: any[]) => { for (const r of rows) says.push(r.advice.text); } } as any), j2: any = await s2.join(spec); assert.ok(j2.ok);
  let go!: () => void; b.hooks.answer = new Promise<void>((r) => { go = r; }); const p1 = j1.contract.callTx.vote(1n); while (!landed()) await sleep(2);
  const first: any = await j2.contract.callTx.vote(1n); assert.equal(first.advice.code, 'previous-call-open'); off = -by; go(); b.hooks.answer = undefined; assert.ok((await p1).ok); await sleep(wait);
  if (wait > 1_000) assert.ok(says.some((x) => /The same request went in from another tab/.test(x)) && !says.some((x) => /please press again/.test(x)), `${by}: ${says.join(' / ')}`);
  const again: any = await j2.contract.callTx.vote(1n); assert.equal(again.advice?.code, 'saved', `the clock ${by} ms back, ${wait} ms later: ${again.ok ? 'sent' : again.advice.text}`); assert.equal(again.ok, false); assert.equal(landed(), 1);
  assert.ok((await j2.contract.callTx.vote(1n)).ok, 'heard, and meant once more'); assert.equal(landed(), 2); await s1.stop(); await s2.stop();
}
ok('the start path: the request that another tab was told of is not sent a second time, and this tab says that it went in');
process.exit(0);
