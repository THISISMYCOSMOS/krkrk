// A deployment the wallet refused, pressed again (start/again.ts, INVARIANTS I73): the same contract in a transaction of its own, so a late
// landing of the refused one can never make a second contract. Fake chain with the ledger's rule: an address is created once
// (the real one: test/devnet/deploy-same.ts).
//   node test/again.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import type { StartSession } from '../start/index.ts';
import type { Hooks } from './start.fixture.ts';
import { sameDeploy, withEarlier } from '../start/again.ts';
import { Device, SPEC, chainOf, block, clean, edit, expire, held, landed, memoryWorld, sdkOf, sent, type Made, type More, type WorldIo } from './deploy.fixture.ts';

let passed = 0; const ok = (msg: string) => { passed++; console.log(`ok ${msg}`); };
const everything: unknown[] = [], all: Made[] = [];
/** A world whose deployments are the same for the same input, but for the drawn key and address. */
function world() {
  const io = memoryWorld(), d = new Device(io), carries = new Map<string, string>();
  const tx = (address: string, fresh: object = {}) => { const id = randomBytes(32).toString('hex'); carries.set(id, address); return { id, ttl: io.read().chainTime + 600_000, address, ...fresh }; };
  const buildDeploy = async (_p: any, o: any) => {
    const address = randomBytes(32).toString('hex'), key = o.signingKey ?? { tag: 'schnorr', value: randomBytes(32).toString('hex') }, state = 'initialPrivateState' in o ? { ...o.initialPrivateState } : undefined;
    const t = tx(address, { code: JSON.stringify([o.compiledContract, o.args ?? []]) }); const m = { address, key, state, tx: t.id }; d.made.push(m); all.push(m);
    return { era: 'v9', public: { contractAddress: address }, private: { signingKey: key, initialPrivateState: state, unprovenTx: t } };
  };
  const sameDeploy = async (was: any, address: string, built: any) => (was.address === address && was.code === built.code ? tx(address, { code: was.code }) : null);
  /** Landed in this order; the second transaction of an address fails. The best result of the asked ids, as the indexer reader gives it. */
  const order = () => Object.entries(io.read().landed).sort((a, b) => a[1] - b[1]).map(([id]) => id);
  const contracts = () => new Set(order().map((id) => carries.get(id)!));
  const status = (id: string) => (order().find((x) => carries.get(x) === carries.get(id)) === id ? 'SucceedEntirely' : 'FailFallible');
  const base = chainOf(io), chain = { ...base, observe: async (ids: string[]) => { const a = await base.observe(ids), mine = order().filter((x) => ids.includes(x)), best = mine.find((x) => status(x) === 'SucceedEntirely') ?? mine[0]; return { ...a, ...(self.lost ? { pruned: true as const } : {}), found: best ? { txId: best, status: status(best) as any, blockHeight: io.read().landed[best] } : null }; } };
  const open = (dev: Device, hooks: Hooks = {}, more: More = {}) => dev.open(hooks, { buildDeploy, sameDeploy, chain: chain as any, ...more });
  const self = { io, d, open, contracts, carries, lost: false }; return self;
}
const press = async (s: StartSession, spec: object = {}) => { const r: any = await s.deploy({ ...SPEC, ...spec } as any); everything.push(r); return r; };
const relay = (io: WorldIo, id: string) => edit(io, (w) => { w.landed[id] ??= Object.keys(w.landed).length + 1; });
const refusedFirst = async (w: ReturnType<typeof world>, hooks: Hooks, s: StartSession) => { hooks.refuse = 'before'; const r = await press(s); assert.deepEqual([r.status, r.advice.code, r.sendAgain], ['refused', 'wallet-refused', true]); delete hooks.refuse; return w.d.made[0]; };
const settled = async (s: StartSession) => { for (let i = 0; i < 3; i++) everything.push(await s.recover()); return s.recover(); };

for (const how of ['same page', 'opened again']) for (const late of ['never', 'after', 'before']) {
  const w = world(), hooks: Hooks = {}; let d = w.d, s = await w.open(d, hooks); const m = await refusedFirst(w, hooks, s);
  if (how === 'opened again') { s.stop(); d = await d.died(); s = await w.open(d, hooks); assert.equal(s.recovered[0].advice.code, 'wallet-refused'); }
  // 'before': the refused one gets on chain while the second is being handed over, ahead of it
  if (late === 'before') hooks.beforeSubmit = () => { relay(w.io, m.tx); delete hooks.beforeSubmit; };
  const r = await press(s); assert.ok(r.ok, r.advice?.text); assert.equal(r.contractAddress, m.address, 'the same contract');
  if (late === 'after') relay(w.io, m.tx);
  assert.deepEqual(await settled(s), [], 'nothing is left open, and nothing is a person\'s'); assert.equal(d.deploys.m.size, 0);
  assert.equal(w.contracts().size, 1); assert.equal(landed(w.io).length, late === 'never' ? 1 : 2);
  assert.deepEqual(await held(s, m.address), { key: m.key, state: m.state }, 'the key and state the contract was made with');
  assert.equal((await s.vault.listSigningKeys()).length, 1);
  const third = await press(s); assert.ok(third.ok); assert.notEqual(third.contractAddress, m.address, 'told: the next one is a new contract'); s.stop();
}
ok('refused and pressed again: the same address, key and first state in a second transaction; whether the refused one never lands, lands after it or before it, there is one contract and nothing is left open (also after a reload)');

{
  const w = world(), hooks: Hooks = {}, s = await w.open(w.d, hooks); const m = await refusedFirst(w, hooks, s);
  hooks.refuse = 'before'; const two = await press(s); assert.equal(two.advice.code, 'wallet-refused'); const [e] = (await w.d.deploys.list()).entries;
  assert.equal(w.d.deploys.m.size, 1, 'one deployment, one record'); assert.equal(e.txIds!.length, 2); assert.ok(e.txIds!.includes(m.tx)); assert.ok(e.refused);
  relay(w.io, m.tx); const r = await press(s); assert.deepEqual([r.status, r.advice.code, r.contractAddress], ['already-done', 'deployed', m.address]);
  assert.equal(w.contracts().size, 1); assert.deepEqual(await held(s, m.address), { key: m.key, state: m.state }); s.stop();
  ok('refused twice: one record that knows both transactions; the first of them landing is told as this contract, and nothing more is sent');
}
{ // it shows up while the settling window of this press runs: this one is not sent
  const w = world(), hooks: Hooks = {}, s = await w.open(w.d, hooks, { timing: { waitMs: 30, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 120 } }); const m = await refusedFirst(w, hooks, s);
  const p = press(s); await new Promise((r) => setTimeout(r, 40)); relay(w.io, m.tx); const r = await p;
  assert.deepEqual([r.status, r.advice.code, r.contractAddress], ['already-done', 'deployed', m.address]); assert.equal(sent(w.io).length, 1); assert.deepEqual(await held(s, m.address), { key: m.key, state: m.state }); s.stop();
  ok('the refused one lands during the settling window: nothing more is sent, its address is told, once');
}
for (const [what, spec] of [['another first private state', { initialPrivateState: { count: 42 } }], ['other arguments', { args: ['b'] }], ['other code', { compiledContract: { name: 'Other' } }], ['another key asked for', { signingKey: { tag: 'schnorr', value: 'aa'.repeat(32) } }]] as const) {
  const w = world(), hooks: Hooks = {}, s = await w.open(w.d, hooks); const m = await refusedFirst(w, hooks, s);
  const r = await press(s, spec); assert.ok(r.ok); assert.notEqual(r.contractAddress, m.address, what); relay(w.io, m.tx);
  assert.equal(w.contracts().size, 2, 'the control: a late landing beside a new deployment is a second contract'); s.stop();
}
ok('another first state, arguments, code or key: that is another contract, never replaced by the refused one (a late landing then gives two: LIMITS 31)');
{
  const w = world(), hooks: Hooks = {}, s = await w.open(w.d, hooks); const m = await refusedFirst(w, hooks, s);
  const as = async (want: string, r: any) => { assert.equal(r.advice.code, want); assert.equal(sent(w.io).length, 0); const [e] = (await w.d.deploys.list()).entries; assert.deepEqual([w.d.deploys.m.size, e.contractAddress, e.txIds, !!e.refused, e.phase], [1, m.address, [m.tx], true, 'submitting']); };
  hooks.prove = new Promise(() => {}); const p = press(s); await new Promise((r) => setTimeout(r, 40)); const [x] = (await w.d.deploys.list()).entries;
  await s.deployGuard!.cancel(x.key, { id: x.id }); await as('cancelled', await p); delete hooks.prove;
  hooks.asked = () => edit(w.io, (q) => { q.offline = true; }); await as('network-down', await press(s)); delete hooks.asked; edit(w.io, (q) => { q.offline = false; });
  w.lost = false; hooks.asked = () => { w.lost = true; }; await as('network-down', await press(s)); delete hooks.asked; w.lost = false; // an indexer that has just lost its history
  w.d.life.on = (what) => { if (what === 'deploys put submitting') throw new Error('disk full'); }; const full = await press(s); w.d.life.on = undefined; assert.equal(full.status, 'not-sent'); await as(full.advice.code, full);
  const r = await press(s); assert.ok(r.ok); assert.equal(r.contractAddress, m.address); s.stop();
  ok('cancelled, no network, or a full disk before the hand-over: nothing is sent and the refused deployment is as it was; pressed once more it goes on');
}
{ // the page dies before any one write, hand-over or answer of the second press; then either transaction lands late, or none
  let cuts = 0, kept = 0; const steps = new Set<string>();
  for (const late of ['refused', 'second', 'at once', 'none']) for (let at = 0; ; at++) {
    const w = world(), hooks: Hooks = {}, s = await w.open(w.d, hooks); const m = await refusedFirst(w, hooks, s); edit(w.io, (q) => { q.landOnSubmit = late === 'at once'; });
    const from = w.d.life.steps.length; w.d.life.at = from + at; await press(s).catch(() => {}); const cut = w.d.life.dead; s.stop(); if (cut) steps.add(w.d.life.steps.at(-1)!);
    const d = await w.d.died(), given = sent(w.io)[0]; if (late === 'refused') relay(w.io, m.tx); if (late === 'second' && given) relay(w.io, given);
    const s2 = await w.open(d); if (late === 'none') { expire(w.io); } else if (given) block(w.io); await settled(s2);
    const on = w.contracts(); assert.ok(on.size <= 1, 'one contract at most'); if (on.size) { assert.deepEqual([...on], [m.address]); assert.deepEqual(await held(s2, m.address), { key: m.key, state: m.state }, `${late} ${at}: its key and state are here`); kept++; }
    else assert.equal((await s2.vault.listSigningKeys()).length, 0);
    s2.stop(); if (!cut) break; cuts++;
  }
  assert.ok(cuts > 20 && kept > 12 && steps.has('hand over'), `${cuts} ${kept} ${[...steps]}`);
  ok(`${cuts} cuts, one before every write, hand-over and answer of the second press, then the refused, the second or no transaction lands: never two contracts, and what landed (${kept}) has its key and first state`);
}
{ // the real sameDeploy, on transactions of the real ledger: what may differ is the key and the nonce, nothing else
  const [L, { LedgerTransaction }, R] = await Promise.all([import('@midnightntwrk/ledger-v9'), import('@midnightntwrk/midnight-js-types'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime')]) as any[];
  const deployOf = (value: number, circuit = 'claim') => {
    const s = new L.ContractState(), b = R.CompactTypeBytes; s.data = new L.ChargedState(L.StateValue.newCell({ value: new b(1).toValue(new Uint8Array([value])), alignment: new b(1).alignment() })); s.setOperation(circuit, new L.ContractOperation());
    s.maintenanceAuthority = new L.ContractMaintenanceAuthority([L.signatureVerifyingKey(L.sampleSigningKey())], 1); return new L.ContractDeploy(s);
  };
  const txOf = (x: any, min = 10) => LedgerTransaction.seal('v9', 'Unproven', L.Transaction.fromParts('undeployed', undefined, undefined, L.Intent.new(new Date(Date.now() + min * 60_000)).addDeploy(x)));
  const at = (t: any) => [...t.deserialize({ v9: L.Transaction }).intents.values()].flatMap((i: any) => i.actions).map((a: any) => String(a.address));
  const was = deployOf(1), address = String(was.address), go = (built: any) => sameDeploy(txOf(was), address, built, 'undeployed');
  const again: any = await go(txOf(deployOf(1))); assert.deepEqual(at(again), [address]);
  assert.equal(await go(txOf(deployOf(2))), null, 'another first ledger'); assert.equal(await go(txOf(deployOf(1, 'other'))), null, 'another circuit');
  assert.deepEqual(at(await sameDeploy(txOf(was), address, txOf(deployOf(2)), 'undeployed', true)), [address], 'I586: the record says that it is the same request: its first ledger can have a text in another form'); assert.equal(await sameDeploy(txOf(was), address, txOf(deployOf(2, 'other')), 'undeployed', true), null, 'another circuit is another contract all the same');
  assert.equal(await sameDeploy(txOf(was), 'ab'.repeat(32), txOf(deployOf(1)), 'undeployed'), null, 'not the deployment the record names');
  const e = { ttl: new Date(600_000).toISOString(), txIds: ['aa', 'bb'] } as any;
  assert.deepEqual(withEarlier({ txIds: ['cc', '0xAA'], ttl: 600_000 }, e).txIds, ['cc', '0xAA', 'bb']); assert.throws(() => withEarlier({ txIds: ['cc'], ttl: 599_000 }, e), /less time/);
  ok('on transactions of the real ledger: the same address in a new one when code and first ledger are the same, otherwise none; one that would end before the refused one is not taken');
}
for (const x of everything) clean(x, all);
ok(`no signing key in ${everything.length} results`);
console.log(`${passed} passed`);
