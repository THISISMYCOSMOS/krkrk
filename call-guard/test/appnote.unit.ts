// I901: what the app noted of a finished request in localStorage went with a crash, and ours with it: the same press is held once, and says that it is done. node test/appnote.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { inLocalStorage, toldLog, type ToldRow, type Witness } from '../src/told.ts';
import { fresh, join, said } from './backup-first.fixture.ts';
import { Device, landed, memoryWorld } from './deploy.fixture.ts';

const any = () => true, e = (id: string) => ({ id, createdAt: '2027-01-01T00:00:00.000Z' }) as any;
const storage = (m = new Map<string, string>()) => new Proxy({} as any, { get: (_, k: string) => ({ setItem: (a: string, b: string) => void m.set(a, b), getItem: (a: string) => m.get(a) ?? null, removeItem: (a: string) => void m.delete(a) } as any)[k], ownKeys: () => [...m.keys()], getOwnPropertyDescriptor: (_, k: string) => (m.has(k) ? { enumerable: true, configurable: true, value: m.get(k) } : undefined) }) as Storage;

{ // ---- the log: told before this page, and the mark is there: nobody is stopped. It is gone: once, and from the next press on not any more
  const rows: ToldRow[] = [], store = { read: async () => [...rows], add: async (r: ToldRow) => { rows.unshift(r); } }, m = new Map<string, string>(), w = (): Witness => inLocalStorage('n', rows, () => storage(m));
  const a = toldLog(store, [], w()); a.press(); a.told('x'); await a.keep(e('x')); assert.equal(rows[0].mark, true); assert.equal(m.size, 1);
  const b = toldLog(store, [...rows], w()); assert.deepEqual(await b.since(b.press(), any), [], 'an ordinary reload');
  m.clear(); const c = toldLog(store, [...rows], w()), p = c.press(); assert.deepEqual((await c.since(p, any)).map((x) => x.id), ['x']); assert.deepEqual((await c.since(p, () => false)), []); assert.deepEqual(await c.since(c.press(), any), [], 'the next press knows'); assert.equal(m.size, 1);
  const d = toldLog(store, [...rows], w()); assert.deepEqual(await d.since(d.press(), any), [], 'and so does the next page');
  m.clear(); const f = toldLog(store, [...rows], w()); assert.deepEqual(await f.since(f.press(), () => false), []); assert.deepEqual((await f.since(f.press(), any)).map((x) => x.id), ['x'], 'another request takes nothing away from it');
  // no place for the mark (a private window, storage that is full): noted without one, and nobody is stopped for it
  const none = toldLog(store, [], inLocalStorage('n', [], () => { throw new Error('no'); })); none.told('y'); await none.keep(e('y')); assert.equal(rows[0].mark, undefined); const g = toldLog(store, [...rows], w()); assert.ok(!(await g.since(g.press(), any)).some((x) => x.id === 'y'));
  // cleaned after a day, others' left alone
  m.set('call-guard told n old', String(Date.now() - 90_000_000)); m.set('call-guard told n new', String(Date.now())); m.set('call-guard told other old', '1'); m.set('app', '1'); w(); assert.deepEqual([...m.keys()].filter((k) => !k.endsWith(' x')).sort(), ['app', 'call-guard told n new', 'call-guard told other old']);
}
{ // ---- the start path: a call and a deployment, done and told, and the page dies with the notes of the app
  const m = new Map<string, string>(), io = memoryWorld(); let d = new Device(io); const witness = { put: (id: string) => { m.set(id, '1'); return true; }, has: (id: string) => m.has(id) };
  let s: any = await d.open({}, { witness } as any), c = await fresh(s); assert.equal(said(await c.vote(1n)), 'ok'); const wait = (ms: number) => new Promise((r) => setTimeout(r, ms)); /** told, and noted as told */ const over = async (k: number) => { for (let i = 0; i < 1000 && (m.size < k || (await d.journal.list()).entries.length); i++) await wait(5); assert.equal(m.size, k); assert.equal((await d.journal.list()).entries.length, 0); }; await over(1);
  d = await d.died(); s = await d.open({}, { witness } as any); c = await join(s); m.clear(); const n = landed(io).length, r = await c.vote(1n); assert.equal(r.ok, false); assert.equal(r.status, 'already-done', r.advice.text); assert.equal(landed(io).length, n, 'nothing went');
  const two = await c.vote(1n); assert.equal(said(two), 'ok', 'whoever presses after that means another one'); assert.equal(landed(io).length, n + 1); await over(2);
  d = await d.died(); s = await d.open({}, { witness } as any); c = await join(s); assert.equal(said(await c.vote(1n)), 'ok', 'the mark is there: an ordinary reload stops nobody'); s.stop();
}
console.log('ok I901: a finished request is held once where what the app noted was lost with the crash'); process.exit(0);
