// I751: a request that came with a backup is looked for on the chain from the height that the device it was made on saw before it, not from that device's clock. "It never landed" is only as
// good as the block the look begins at (I250): with a clock two hours ahead the walk began after the block the payment was in, and it was made a second time (F2 of the review of 1f252a6).
// Every kind of request, asked at the one place all of them go through: what the second device hands to ChainReader.observe().      node test/since.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ACTS, PayDevice, World, online, until, wait, type Act } from './situations.fixture.ts';
import { X } from './situations.x.ts';
import { createCallGuard } from '../src/index.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { sinceOf } from '../portable/import.ts';
import { GENESIS } from './start.fixture.ts';

const only = process.argv.slice(2).join(' '); let n = 0;
const part = async (name: string, f: () => Promise<void>) => { if (only && !name.includes(only)) return; await f(); n++; console.log(`ok ${name}`); };
const cell = () => ({ say() {}, also() {}, limit() {}, hits: 0 }) as any, HERE = 777, THERE = 900;
/** The chain says how high it is, and everybody's questions about a transaction are written down. */
const heights = (w: World, height: { now?: number }) => {
  const env = w.env.bind(w), asked: { d: PayDevice; ids: string[]; since: unknown }[] = [];
  w.env = ((d: PayDevice, f: any, h: any) => { const e: any = env(d, f, h), { observe } = e.chain; return { ...e, chain: { ...e.chain, identity: async () => ({ network: await e.chain.genesis(), ...(height.now === undefined ? {} : { height: height.now }) }), observe: async (ids: string[], over?: { since?: unknown }) => { if (over) asked.push({ d, ids, since: over.since }); return observe(ids); } } }; }) as any;
  return asked;
};
const pays = ACTS.find((a) => a.row === 'pay')!, plain = ACTS.find((a) => a.row === 'plain')!;
const PLAIN_STEPS: Act = { ...plain, row: 'steps without a private state', press: (_w, p, k = 1) => p.plain!.steps(`s:${k}`, { a: (c: any) => c.callTx.reveal(BigInt(k)) }) };
for (const a of [...ACTS, PLAIN_STEPS]) for (const known of [true, false]) await part(`I751 ${a.row} under way when its device is lost, ${known ? 'made at a known height: the next device looks from there' : 'no height was known: by the time it was made, as before'}`, async () => {
  const x = new X(a, cell()), height: { now?: number } = known ? { now: HERE } : {}, asked = heights(x.w, height); await x.start();
  const { life } = x.p.d; let seen = 0; life.on = (what) => { if (what === 'hand over' && ++seen === a.nth) x.w.later(); else if (what === 'answered' && seen === a.nth) { life.dead = true; life.on = undefined; throw new Error('killed'); } };
  void a.press(x.w, x.p, 1).catch(() => {}); await until('it was cut', () => life.dead); await wait(5); const id = Object.keys(x.w.io.read().mempool)[0]; assert.ok(id); x.p.s.stop();
  height.now = THERE; const d = new PayDevice(x.w.bank), b = await x.w.page(d, { timing: a.timing }), r = await b.s.restoreBackup(null, x.w.code); assert.ok(r.ok, r.advice.code); online(); await a.prep(x.w, b, false).catch(() => {}); await a.press(x.w, b, 1).catch(() => {}); await b.s.recover();
  const its = asked.filter((q) => q.d === d && q.ids.includes(id)); assert.ok(its.length, 'nobody asked for it'); for (const q of its) if (known) assert.equal(q.since, HERE); else assert.ok(typeof q.since === 'string' && Number.isFinite(Date.parse(q.since)), String(q.since));
  x.w.stop(); b.s.stop();
});
await part('I751 gone journal: the steps of a contract without a private state, whose journal the next device lost after the restore: what the record of the steps still has goes back in with the height', async () => {
  const a = PLAIN_STEPS, x = new X(a, cell()), height: { now?: number } = { now: HERE }; heights(x.w, height); await x.start();
  const { life } = x.p.d; let seen = 0; life.on = (what) => { if (what === 'hand over' && ++seen === a.nth) x.w.later(); else if (what === 'answered' && seen === a.nth) { life.dead = true; life.on = undefined; throw new Error('killed'); } };
  void a.press(x.w, x.p, 1).catch(() => {}); await until('it was cut', () => life.dead); await wait(5); const id = Object.keys(x.w.io.read().mempool)[0]; assert.ok(id); x.p.s.stop();
  height.now = THERE; const d = new PayDevice(x.w.bank), b = await x.w.page(d, { timing: a.timing }); assert.ok((await b.s.restoreBackup(null, x.w.code)).ok); online(); await a.prep(x.w, b, false).catch(() => {});
  const mine = async () => (await d.journal.list()).entries.filter((e: any) => e.txIds?.includes(id)); const was = await mine(); assert.equal(was.length, 1); for (const e of was) await d.journal.remove(e.key, e.id);
  await a.press(x.w, b, 1).catch(() => {}); const now = await mine(); assert.equal(now.length, 1, 'it was not put back'); assert.equal(now[0].since, HERE); x.w.stop(); b.s.stop();
});
await part('I751 a payment that two devices made before either knew of the other: the one of the other device is asked for from that device\'s height', async () => {
  const x = new X(pays, cell()), height: { now?: number } = { now: HERE }, asked = heights(x.w, height); await x.start(); x.w.later(); assert.ok(!(await pays.press(x.w, x.p, 1)).ok); const [theirs] = Object.keys(x.w.io.read().mempool), file: any = await x.p.s.makeBackup(); assert.ok(file.ok); x.p.s.stop();
  height.now = THERE; const d = new PayDevice(x.w.bank), b = await x.w.page(d, { timing: pays.timing, store: false, opts: { backup: 'remind' } }); assert.ok(!(await pays.press(x.w, b, 1)).ok); assert.equal(Object.keys(x.w.io.read().mempool).length, 2);
  await b.s.restoreBackup(file.file, file.code); await pays.press(x.w, b, 1); const its = asked.filter((q) => q.d === d && q.ids.includes(theirs)); assert.ok(its.length, 'nobody asked for it'); for (const q of its) assert.equal(q.since, HERE); x.w.stop(); b.s.stop();
});
await part('I751 one deployment with the transactions of two devices: from the earlier of the two; a height and a time cannot be compared, then from the earliest time there is', async () => {
  const at = (h: number) => new Date(Date.UTC(2026, 0, 1, h)).toISOString(), e = (createdAt: string, since?: number | string) => ({ createdAt, ...(since === undefined ? {} : { since }) }) as any;
  for (const [a, b, want] of [[e(at(5), 900), e(at(9), 777), 777], [e(at(5), 90), e(at(9), 777), 90], [e(at(5)), e(at(9)), at(5)], [e(at(5), 900), e(at(9)), at(5)], [e(at(9), 900), e(at(5)), at(5)], [e(at(9), at(2)), e(at(5), 900), at(2)]] as const) { assert.equal(sinceOf(a, b), want); assert.equal(sinceOf(b, a), want); }
});
await part('I751 guard.open(): the height of a carried entry is kept, a wrong one is refused, and one that is about to be sent has its own', async () => {
  const spec = { contractAddress: 'ab'.repeat(32), privateStateId: 'me', circuitId: 'c', txIds: ['aa01'], ttl: new Date(Date.now() + 600_000).toISOString(), nextPrivateState: { n: 1 }, prevPrivateState: null, id: 'x', phase: 'submitted' as const, createdAt: new Date().toISOString() };
  const make = () => { const journal = new MemoryJournalStore(); return { journal, g: createCallGuard({ privateStateProvider: { forContract: () => ({ get: async () => null, set: async () => {} }) } } as any, { journal, chain: { genesis: async () => GENESIS, identity: async () => ({ network: GENESIS, height: THERE }), observe: async () => { throw new Error('offline'); } } as any, sdk: {} as any }) }; };
  for (const since of [HERE, 0, '2026-01-01T00:00:00.000Z']) { const { g, journal } = make(), r = await g.open({ ...spec, since }); assert.equal((await journal.get(r.key))!.since, since); }
  for (const since of [-1, 1.5, NaN, 'long ago', null as any]) { const { g, journal } = make(); await assert.rejects(g.open({ ...spec, since }), /since/); assert.equal((await journal.list()).entries.length, 0); }
  const { g } = make(); await assert.rejects(g.open({ ...spec, phase: 'submitting', createdAt: undefined, since: HERE }), /since/);
});
console.log(`since unit: ${n} ok`); process.exit(0);
