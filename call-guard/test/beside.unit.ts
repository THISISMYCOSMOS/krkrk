// I344: the app as it was before (createCallGuard, a store and a journal of its own) is open in another tab after this page has joined with join(spec, { adopt }).
// The same press does not go out twice, whichever row of the start path it goes by and at whatever moment the old app sends.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Device, landed, memoryWorld } from './deploy.fixture.ts';
import { ADDR, edit } from './start.fixture.ts';
import { OF, oldApp } from './oldapp.fixture.ts';

let red = 0; const scene = async (run: () => Promise<void>) => { try { await run(); } catch (e) { red++; console.log(`RED ${String((e as Error).stack).split('\n').filter((l) => l.trim()).slice(0, 12).join('\n    ')}`); } };
let n = 0; const ok = (what: string) => { n++; console.log(`ok  ${what}`); }, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PLAIN = { contractAddress: ADDR, compiledContract: {} } as any;
const ROWS: Record<string, (c: any) => Promise<any>> = { call: (c) => c.callTx.vote(1n), plain: (c) => c.callTx.vote(1n), batch: (c) => c.batch([{ circuit: 'vote', args: [1n] }, { circuit: 'reveal', args: [1n] }]), steps: (c) => c.steps('x', { a: (q: any) => q.callTx.vote(1n) }) };
const start = async (row: string, faults: any = {}, o: any = {}) => { const io = memoryWorld(), d = new Device(io), old = oldApp(io, { plain: row === 'plain', locks: d.locks, ...o }), s: any = await d.open(faults), j = await s.join(row === 'plain' ? PLAIN : OF, { adopt: old.adopt }); assert.ok(j.ok, j.advice?.text); return { io, d, old, s, c: j.contract }; };
/** Its request is over, and it was told. */
const over = async (o: any) => { await o.guard.reconcile(); for (const e of (await o.journal.list()).entries) await o.guard.acknowledge(e.key, { id: e.id }); assert.equal(await mine(o), 0); };
const mine = async (o: any) => (await o.journal.list()).entries.length;
/** The bytes are with the node and the page of the old app hears nothing. */
const silent = async (io: any, run: () => Promise<unknown>) => { edit(io, (w: any) => { w.landOnSubmit = false; }); await run().catch(() => {}); edit(io, (w: any) => { w.landOnSubmit = true; for (const id of Object.keys(w.mempool)) w.landed[id] = 9; w.mempool = {}; }); };

for (const [row, press] of Object.entries(ROWS)) await scene(async () => {
  const { io, old, s, c } = await start(row); await silent(io, () => old.call('vote', [1n])); assert.equal(await mine(old), 1);
  const r = await press(c); assert.equal(r.ok, false, `${row}: went a second time`); assert.equal(landed(io).length, 1); assert.equal(r.advice.code, 'previous-call-open'); assert.match(r.advice.text, /older version|예전 버전/);
  assert.ok((await s.recover()).some((x: any) => /older version|예전 버전/.test(x.advice.text)), 'recover() says so too');
  await over(old); const again = await press(c);
  if (row === 'plain') assert.ok(again.ok, again.advice?.text); /* (nothing says any more that it was done: docs/LIMITS.md) */ else { assert.equal(again.advice?.code, 'changed-elsewhere', 'its data went on by itself'); assert.equal(landed(io).length, 1); const j = await s.join(OF, { adopt: old.adopt }); assert.equal(typeof j.choose, 'function'); assert.ok((await j.choose('old')).ok); assert.ok((await (await s.join(OF, { adopt: old.adopt })).contract.callTx.vote(2n)).ok); }
  s.stop(); ok(`${row}: sent by the old app after the join: not sent once more, and goes on once that is over`);
});

for (const row of ['call', 'plain', 'batch', 'steps']) for (const at of ['proving', 'wallet'] as const) for (const locks of [true, false, 'files'] as const) await scene(async () => {
  let go: (() => Promise<unknown>) | undefined; const hooks: any = { [at === 'proving' ? 'proved' : 'asked']: () => { const f = go; go = undefined; if (f) hooks.balance = f(); } };
  const x = await start(row, hooks, locks === true ? {} : locks ? { locks: undefined, files: true } : { locks: undefined, scope: 'some name of its own' }); go = () => silent(x.io, () => x.old.call('vote', [1n]));
  const r = await ROWS[row](x.c); assert.equal(go, undefined, 'the fault was not hit'); assert.equal(landed(x.io).length, 1, `${landed(x.io).length} transactions of one request`);
  assert.equal(r.ok, !!locks, `${r.advice?.text}`); assert.equal(await mine(x.old), locks ? 0 : 1); x.s.stop();
  ok(`${row}: the old app sends while this one waits (${at}): ${locks ? `it is turned away by its own lock${locks === true ? '' : ' (files)'}` : 'its lock is not known, and the last look finds it'}`);
});

await scene(async () => { // the old app is in the middle of a call (not even journaled yet)
  let free = () => {}; const { io, old, s, c } = await start('call', {}, { faults: { balance: new Promise<void>((r) => { free = r; }) } }); const its = old.call('vote', [1n]).catch((e: unknown) => e); await wait(20);
  const r = await c.callTx.vote(1n); assert.equal(r.ok, false); free(); const x: any = await its; assert.ok(x?.txId ?? x?.public, String(x)); assert.equal(landed(io).length, 1); s.stop(); ok('the old app waits for its wallet: a press here waits for it');
});

await scene(async () => { // several tabs of this version, and presses side by side, do not stop each other
  const { io, d, old, s, c } = await start('call'), t: any = await d.open(), k = await t.join(OF, { adopt: old.adopt }); assert.ok(k.ok); const p: any = await s.join(PLAIN, { adopt: async () => ({ journal: old.journal }) }), q: any = await t.join(PLAIN, { adopt: async () => ({ journal: old.journal }) });
  const rs = await Promise.all([c.callTx.vote(1n), p.contract.callTx.vote(1n), p.contract.callTx.vote(2n), q.contract.callTx.vote(3n)]); assert.ok(rs.every((r) => r.ok), rs.map((r) => r.advice?.text).join()); assert.equal(landed(io).length, 4); s.stop(); t.stop(); ok('tabs of this version do not take each other for the old app');
});

await scene(async () => { // what the app gave at the join is closed since, or cannot be read: asked for once more, and then the press goes
  const { io, old, s } = await start('call'); let gave = 0, dead = false; const list = old.journal.list.bind(old.journal), j = await s.join(OF, { adopt: async () => { gave++; const x = await old.adopt(), own = { list: async () => { if (dead || own.closed) throw new Error('closed'); return list(); }, closed: false }; if (gave === 1) setTimeout(() => { own.closed = true; }, 50); return { ...x, journal: own }; } }); assert.ok(j.ok, j.advice?.text);
  await wait(100); await silent(io, () => old.call('vote', [1n])); assert.equal((await j.contract.callTx.vote(1n)).ok, false); await over(old); old.state = { votes: 0, secret: 's' }; dead = true; const r = await j.contract.callTx.vote(2n); assert.ok(r.ok, r.advice?.text); s.stop(); ok('a journal that was closed is asked for again; one that is gone stops nothing');
});
console.log(red ? `beside.unit: ${red} RED, ${n} passed` : `beside.unit: ${n} passed`); process.exit(red ? 1 : 0);
