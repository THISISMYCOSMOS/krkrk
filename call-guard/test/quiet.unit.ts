// I346: what fails beside a request does not end the page and takes nothing away: a handler of the app that is an async function and rejects, a read of this device
// that fails while the news of a payment is looked at, or while join() looks at what is kept.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ACTS, PayDevice, SPEC, codeOf, expire, sentence, wait } from './situations.fixture.ts';
import { X } from './situations.x.ts';
import { fakeFind } from './start.fixture.ts';
import { createGuardCore } from '../src/guard.ts';

let red = 0; const scene = async (run: () => Promise<void>) => { try { await run(); } catch (e) { red++; console.log(`RED ${String((e as Error).stack).split('\n').filter((l) => l.trim()).slice(0, 14).join('\n    ')}`); } };
let n = 0; const ok = (what: string) => { n++; console.log(`ok  ${what}`); };
const cell = () => ({ say() {}, also() {}, limit() {}, hits: 0 }) as any, act = (row: string) => ACTS.find((a) => a.row === row)!;
const alone: unknown[] = []; process.on('unhandledRejection', (e) => { alone.push(e); });
const broken = () => Object.assign(new Error('EIO: i/o error, read'), { syscall: 'read' });
/** The reads a, a+1, … (k of them) of the level fail; hit(): how many did. */
const fails = (d: any, a: number, k: number) => { const l = d.level, g = l._get; let i = 0, hit = 0; l._get = async (...x: any[]) => { const m = i++; if (m >= a && m < a + k) { hit++; throw broken(); } return g.apply(l, x); }; return { hit: () => hit, over: () => { l._get = g; } }; };

await scene(async () => {
  const x = new X(act('call'), cell()), { w } = x, called = new Set<string>(), bad = (name: string) => async () => { called.add(name); throw new Error(`the app's ${name}`); };
  x.p = await w.page(undefined, { timing: x.a.timing, opts: { onChange: bad('onChange'), onBackup: bad('onBackup'), onBackupNeeded: bad('onBackupNeeded') } } as any);
  const j: any = await x.p.s.joinAsNew(SPEC, { votes: 0, secret: 's' }); assert.ok(j.ok); assert.equal((await j.contract.callTx.vote('yes')).ok, false, 'the backup comes first');
  await x.p.s.setUpBackup({ with: 'code' } as any).catch(() => {}); await wait(3_000);
  assert.ok(called.has('onBackupNeeded') && called.size >= 2, [...called].join()); assert.deepEqual(alone.splice(0).map(String), []); w.stop();
  ok(`an async handler that rejects is nobody's unhandled rejection (${[...called].join(', ')})`);
});

for (const row of ['pay', 'call', 'deploy']) await scene(async () => {
  const lost: string[] = []; let many = 0; const pays = (rs: any[]) => rs.filter((r) => !!r.payment === (row === 'pay')).map((r) => r.outcome).join(',') || '-';
  for (const place of ['kept already', 'at the settling']) for (const k of [1, 3]) for (let a = 0; ; a++) {
    const x = new X(act(row), cell()), { w } = x; await x.start(); w.later(); await x.press(); await wait(10); x.p.s.stop(); x.p = await w.again(x.p, { timing: x.a.timing }); await x.p.s.recover(); expire(w.io, 3_600_000 + 5_000);
    if (place === 'kept already') assert.match(pays(await x.p.s.recover()), /dropped/);
    const f = fails(x.p.d, a, k); await x.p.s.recover(); f.over(); const heard = [pays(await x.p.s.recover())]; x.p.s.stop(); const q = await w.again(x.p, { timing: x.a.timing }); heard.push(pays([...q.s.recovered, ...await q.s.recover()])); w.stop();
    if (!f.hit()) break; many++; if (!heard.every((h) => h.includes('dropped'))) lost.push(`${place}, reads ${a}..+${k}: ${heard.join(' | ')}`);
  }
  assert.deepEqual(lost, []); ok(`${row}: the news that it did not land outlives a read that fails (${many} places)`);
});

await scene(async () => {
  const threw: string[] = []; let many = 0;
  for (const cut of [false, true]) for (const adopt of [false, true]) for (const k of [1, 3]) for (let a = 0; ; a++) {
    const x = new X(act('call'), cell()), { w } = x; await x.start(); await x.press(); await wait(3_000); x.p.s.stop(); let p = x.p;
    if (cut) { const d = new PayDevice(w.bank); w.disks.set(d, new Map()); p = await w.page(d); let i = 0; d.life.on = () => { if (++i === 10) { d.life.dead = true; throw new Error('killed'); } }; void p.s.restoreBackup(null, w.code).catch(() => {}); await wait(3_000); d.life.on = undefined; }
    const q = await w.again(p, { env: { find: fakeFind(undefined, { tag: 'schnorr', value: '99'.repeat(32) }) } } as any), f = fails(q.d, a, k); let r: any;
    try { r = await q.s.join({ ...SPEC } as any, adopt ? { adopt: async () => ({ state: { votes: 9 }, journal: null }) } : {}); } catch (e) { threw.push(`reads ${a}..+${k}${cut ? ', a restore cut off' : ''}${adopt ? ', adopt' : ''}: ${(e as Error).message}`); }
    f.over(); w.stop(); if (r && !r.ok) { sentence(r.advice); void codeOf; } if (!f.hit()) break; many++;
  }
  assert.deepEqual(threw, []); ok(`join() answers whatever read of this device fails (${many} places)`);
});

await wait(50); assert.deepEqual(alone.map(String), []); void createGuardCore;
console.log(red ? `quiet.unit: ${red} RED, ${n} passed` : `quiet.unit: ${n} passed`); process.exit(red ? 1 : 0);
