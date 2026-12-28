// I342: what the app hands in (a signing key, a first state, what adopt() and migrate() give, a value for its own store) is what it was at the press, whatever the app
// does with its object while the press waits: it may wipe a key, or go on with the same object. Each scene is run once for every moment at which this device writes something.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Device, SPEC, buildDeploy, held, landed, memoryWorld } from './deploy.fixture.ts';
import { Contracts, drawKey, nameOf } from './authority.fixture.ts';
import { ADDR } from './start.fixture.ts';
import { asPressed } from '../src/core/request.ts';

/** One failure does not hide the next. */
let red = 0; const scene = async (run: () => Promise<void>) => { try { await run(); } catch (e) { red++; console.log(`RED ${String((e as Error).stack).split('\n').filter((l) => l.trim()).slice(0, 14).join('\n    ')}`); } };
let n = 0; const ok = (what: string) => { n++; console.log(`ok  ${what}`); };
const T = { waitMs: 60, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 1 }, J: any = { contractAddress: ADDR, privateStateId: 'voter', compiledContract: {} };
const ONE = '11'.repeat(32), ZERO = '00'.repeat(32), key = () => ({ tag: 'schnorr', value: ONE });
/** act() with an object that is changed right after the press (at 0) and before the i-th step of the device; seen(): what was kept. */
async function everywhere(act: (d: Device, spoil: (f: () => void) => void) => Promise<unknown>, prepare?: (d: Device) => Promise<unknown>): Promise<number> {
  for (let at = 0; ; at++) {
    const d = new Device(memoryWorld()); await prepare?.(d); d.life.steps = []; let f = () => {}, i = 0; d.life.on = () => { if (++i === at) f(); };
    await act(d, (g) => { f = g; if (at === 0) g(); }); d.life.on = undefined; if (at > i) return at;
  }
}

await scene(async () => { const many = await everywhere(async (d, spoil) => {
  const s = await d.open(), k = key(), first: any = { count: 41, tags: new Map([['a', new Set([1])]]) }, press = s.deploy({ ...SPEC, signingKey: k, initialPrivateState: first });
  spoil(() => { k.value = ZERO; first.count = 0; first.tags.get('a').add(2); first.tags.clear(); });
  const r = await press; assert.ok(r.ok, r.ok ? '' : r.advice.text); const h = await held(s, r.contractAddress);
  assert.deepEqual([d.made[0].key.value, h.key.value, h.state.count, h.state.tags], [ONE, ONE, 41, new Map([['a', new Set([1])]])]); s.stop();
}); ok(`deploy(): the signing key and the first state are those of the press, changed at any of ${many} moments`); });

await scene(async () => { const many = await everywhere(async (d, spoil) => { // a constructor that gives back the app's own object
  const own: any = { count: 41 }, build = buildDeploy(d.io, d.made), s = await d.open({}, { buildDeploy: async (p: any, o: any) => { const r: any = await build(p, o); r.private.initialPrivateState = own; return r; } }), press = s.deploy(SPEC);
  spoil(() => { if (d.made.length) own.count = 0; }); const r = await press; assert.ok(r.ok); assert.equal((await held(s, r.contractAddress)).state.count, 41); s.stop();
}); ok(`deploy(): what the constructor gave is kept as it was, changed at any of ${many} moments`); });

await scene(async () => { const io = memoryWorld(), chain = new Contracts(io), d = new Device(io); let wipe = () => {};
  const s = await d.open({}, { authority: chain.tools({ prove: async () => wipe() }), timing: T }), r = await s.deploy(SPEC); assert.ok(r.ok);
  for (const when of ['at once', 'while it is proved'] as const) {
    chain.at.set(r.contractAddress, { key: nameOf(await s.vault.getSigningKey(r.contractAddress as any)), counter: 0n }); const mine = drawKey(), pub = nameOf(mine); wipe = () => { if (when !== 'at once') mine.value = ZERO; };
    const press = s.replaceAuthority({ compiledContract: SPEC.compiledContract, contractAddress: r.contractAddress, signingKey: mine }); if (when === 'at once') mine.value = ZERO;
    const x = await press; assert.ok(x.ok, x.advice.text); assert.deepEqual([chain.now(r.contractAddress).key, nameOf(await s.vault.getSigningKey(r.contractAddress as any))], [pub, pub], when);
  }
  s.stop(); ok('replaceAuthority(): the contract takes the key of the press, and this device has it, also when the app wipes its object'); });

await scene(async () => { const many = await everywhere(async (d, spoil) => {
  const s = await d.open(), old: any = { state: { votes: 2, at: new Date(5) }, signingKey: key(), journal: null };
  const r = await s.join(J, { adopt: async () => { setTimeout(() => spoil(() => { old.state.votes = 99; old.state.at.setTime(9); old.signingKey.value = ZERO; }), 0); return old; } }); assert.ok(r.ok, r.ok ? '' : r.advice.text);
  assert.deepEqual([await s.vault.forContract(ADDR).get('voter'), ((await s.vault.getSigningKey(ADDR as any)) as any).value], [{ votes: 2, at: new Date(5) }, ONE]); s.stop();
}); ok(`join({ adopt }): the old data as the app gave it (${many} moments)`); });

await scene(async () => { const many = await everywhere(async (d, spoil) => {
  const s = await d.open(), next: any = { n: 1 };
  const r = await s.join(J, { version: 1, migrate: () => { setTimeout(() => spoil(() => { next.n = 99; }), 0); return next; } }); assert.ok(r.ok, r.ok ? '' : r.advice.text);
  assert.deepEqual(await s.vault.forContract(ADDR).get('voter'), { n: 1 }); s.stop();
}, async (d) => { const s = await d.open(); assert.ok((await s.joinAsNew(J, { votes: 0 })).ok); s.stop(); }); ok(`migrate(): the state it gave (${many} moments)`); });

await scene(async () => { const many = await everywhere(async (d, spoil) => {
  const s = await d.open(), first: any = { votes: 0, m: new Map([['k', 1]]) }, spec = { ...J }, press = s.joinAsNew(spec, first); spoil(() => { first.votes = 9; first.m.set('k', 9); spec.contractAddress = 'ff'.repeat(32); });
  assert.ok((await press).ok); assert.deepEqual(await s.vault.forContract(ADDR).get('voter'), { votes: 0, m: new Map([['k', 1]]) }); s.stop();
}); ok(`joinAsNew(): the first state of the press, a Map in it too (${many} moments)`); });

for (const what of ['state', 'key'] as const) await scene(async () => {
  const many = await everywhere(async (d, spoil) => {
    const s = await d.open(), at = s.providers.privateStateProvider, v: any = what === 'state' ? { n: 1 } : key(); await at.forContract(ADDR).get('own'); await at.getSigningKey(ADDR);
    const press = what === 'state' ? at.forContract(ADDR).set('own', v) : at.setSigningKey(ADDR, v); spoil(() => { if (what === 'state') v.n = 9; else v.value = ZERO; }); await press; s.stop();
    const again = await (await d.died()).open(), got: any = what === 'state' ? await again.vault.forContract(ADDR).get('own') : await again.vault.getSigningKey(ADDR as any); assert.deepEqual(got, what === 'state' ? { n: 1 } : key()); again.stop();
  }); ok(`the app's own ${what === 'state' ? 'set()' : 'setSigningKey()'}: the value of the call (${many} moments)`);
});

await scene(async () => { const hole = [1, , 3], hidden = Object.defineProperty({ a: 1 }, 'b', { value: 2, enumerable: false }), inside: any = { d: new Date(1), u: new URL('http://a.test/x'), b: Buffer.from('ab') }; inside.me = inside;
  assert.equal(asPressed(hole), hole); assert.equal(asPressed(hidden), hidden); const c = asPressed(inside); assert.ok(c !== inside && c.me === c && c.d !== inside.d && +c.d === 1 && c.u.href === inside.u.href && Buffer.isBuffer(c.b)); class K { x = 1; } const k = new K(); assert.equal(asPressed(k), k);
  ok('what a copy would leave out in silence (a hole, a hidden property) stays the app\'s own value, and is refused where it matters'); });
void landed; if (red) process.exitCode = 1; console.log(red ? `copied.unit: ${red} RED, ${n} passed` : `copied.unit: all ${n} passed`);
