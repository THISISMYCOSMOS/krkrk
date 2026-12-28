// I345: a goal over two contracts. A step makes its one call by the contract it is given; a call its function makes another way (another joined contract, the contract's own
// callTx, a deployment, a payment, other steps) is not sent, at any press, and the developer is told how it is written: one steps() for each contract, one after the other.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Device, Person, SPEC, SPEC2 } from './backup-first.fixture.ts';
import { memoryWorld } from './start.fixture.ts';

let red = 0, n = 0; const scene = async (what: string, run: () => Promise<void>) => { try { await run(); n++; console.log(`ok  ${what}`); } catch (e) { red++; console.log(`RED ${what}: ${String((e as Error).stack).split('\n').slice(0, 5).join(' | ')}`); } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const world = async () => { const io = memoryWorld(), me = new Person(io), d = new Device(io), s: any = await me.open(d); await me.ready(s); const t: any = await s.joinAsNew(SPEC, { votes: 0, secret: 's' }), g: any = await s.joinAsNew(SPEC2, { votes: 0, secret: 's' }); assert.ok(t.ok && g.ok); return { io, me, d, s, token: t.contract, game: g.contract, landed: () => { const w = io.read(); return Object.keys(w.landed).length + Object.keys(w.mempool).length; } }; };
type W = Awaited<ReturnType<typeof world>>;
const WAYS: Record<string, (w: W) => Promise<any>> = {
  'another contract': (w) => w.token.callTx.vote('mint'), 'another contract, a moment later': async (w) => { await wait(200); return w.token.callTx.vote('mint'); }, 'its batch()': (w) => w.token.batch([{ circuit: 'vote', args: ['mint'] }, { circuit: 'reveal', args: ['mint'] }]),
  'its steps()': (w) => w.token.steps('mint', { one: (c: any) => c.callTx.vote('mint') }), 'the contract itself, not the one it is given': (w) => w.game.callTx.vote('mint'), 'a deployment': (w) => w.s.deploy({ compiledContract: {}, privateStateId: 'owner', initialPrivateState: { secret: 'x' } }),
};
for (const [what, go] of Object.entries(WAYS)) await scene(`a step that calls ${what}: nothing is sent, however often it is pressed`, async () => {
  const w = await world(); let said: any;
  for (let i = 0; i < 3; i++) { await assert.rejects(w.game.steps('play:7', { mint: async () => (said = await go(w)), join: (c: any) => c.callTx.vote('join') }), /made no call|one steps\(\) for each/); assert.equal(w.landed(), 0, 'it was sent'); assert.equal(said.ok, false); assert.match(String(said.error), /one steps\(\) for each/); }
  assert.ok((await w.token.callTx.vote('mint')).ok, 'outside of steps it goes'); w.s.stop();
});
await scene('one steps() for each contract, one after the other: a page that dies in between goes on, each call once', async () => {
  const w = await world(), play = async (token: any, game: any) => { const a = await token.steps('play:7', { mint: (c: any) => c.callTx.vote('mint') }); return a.ok ? game.steps('play:7', { join: (c: any) => c.callTx.vote('join') }) : a; };
  assert.ok((await play(w.token, { steps: async () => ({ ok: true }) })).ok); w.s.stop(); const s: any = await w.me.open(await w.d.died()), t = await s.join(SPEC), g = await s.join(SPEC2);
  const r = await play(t.contract, g.contract); assert.ok(r.ok, r.advice?.text); s.stop(); console.log(`    (${w.landed()} transactions)`);
});
await scene('another button while a step of these waits for something else: it goes when the step has made its call, or is told to press again', async () => {
  const w = await world(); const a = w.game.steps('play:7', { join: async (c: any) => { await wait(1_000); return c.callTx.vote('join'); } }); await wait(10); const b = await w.token.callTx.vote('x'); assert.ok(b.ok, b.advice?.text); assert.ok((await a).ok);
  const c = w.game.steps('play:8', { join: async (x: any) => { await wait(9_000); return x.callTx.vote('join8'); } }); await wait(10); const no = await w.token.callTx.vote('y'); assert.equal(no.ok, false); assert.deepEqual([no.advice.code, no.sendAgain], ['not-sent', true]); assert.ok((await c).ok); assert.ok((await w.token.callTx.vote('y')).ok); assert.equal(w.landed(), 4);
  const two = await Promise.all([w.game.steps('a', { one: (x: any) => x.callTx.vote('a') }), w.token.steps('b', { one: (x: any) => x.callTx.vote('b') })]); assert.ok(two.every((r: any) => r.ok), two.map((r: any) => r.advice?.text).join()); w.s.stop();
});
await scene('a function that calls once more after its step is over: that call is nobody\'s', async () => {
  const w = await world(); let late: any; const r = await w.game.steps('play:9', { a: async (c: any) => { const x = await c.callTx.vote('a'); setTimeout(() => { try { late = c.callTx.vote('late'); late?.catch?.(() => {}); } catch (e) { late = e; } }, 0); return x; }, b: async (c: any) => { await wait(100); return c.callTx.vote('b'); } });
  assert.ok(r.ok, r.advice?.text); assert.ok(late instanceof Error); assert.equal(w.landed(), 2); w.s.stop();
});
console.log(red ? `steps.two.unit: ${red} RED, ${n} passed` : `steps.two.unit: ${n} passed`); process.exit(red ? 1 : 0);
