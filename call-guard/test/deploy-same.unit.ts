// I470: a deployment that waits for its press (the wallet refused its last hand-over, or it came with a backup) goes with the press of the SAME deploy() only.
//      node test/deploy-same.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { deploymentWaits, SAY } from '../start/advice.ts';
import type { StartSession } from '../start/index.ts';
import { Device, SPEC, edit, memoryWorld, sent } from './deploy.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const nap = (ms: number) => new Promise((r) => setTimeout(r, ms)), K = (n: string) => ({ tag: 'schnorr', value: n.repeat(32) });
const STATE = { ...SPEC, args: ['proposal A', 1n], initialPrivateState: { who: 'first' }, signingKey: K('11') } as any, PLAIN = { compiledContract: SPEC.compiledContract, kind: 'poll', args: ['no state', 'A'], signingKey: K('11') } as any;
/** The first press left a transaction nobody has, and `how` it waits; the next page is on `dev`. strip: as a version before this one wrote it, with no fingerprint. */
async function waiting(first: any, how: 'refused' | 'backup', o: { strip?: true; same?: any; lang?: 'ko' | 'en' } = {}): Promise<{ io: ReturnType<typeof memoryWorld>; s: StartSession; dev: Device; builds: () => number; id: string }> {
  const io = memoryWorld(); edit(io, (w) => { w.landOnSubmit = false; }); const d = new Device(io); let s = await d.open({}, { opts: { lang: 'en' } }), lock = true, dev = d; const r = await s.deploy(first); assert.ok(!r.ok); const gone = () => edit(io, (w: any) => { w.mempool = {}; });
  assert.equal(d.deploys.m.size, 1); const strip = async () => { const { entries } = await dev.deploys.list(); assert.equal(entries.length, 1); const e: any = await dev.deploys.get(entries[0].key); assert.ok(e.req, 'it has one'); delete e.req; await dev.deploys.put(e); };
  const hooks: any = { beforeSubmit: () => { if (lock) throw Object.assign(new Error('User rejected the request'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'locked' }); } }, more = { opts: { lang: o.lang ?? 'en' }, ...(o.same ? { sameDeploy: o.same } : {}) } as any;
  if (how === 'refused') { s.stop(); gone(); dev = await d.died(); if (o.strip) await strip(); s = await dev.open(hooks, more); }
  else { const b: any = await s.makeBackup(); s.stop(); gone(); dev = new Device(io, d.made); s = await dev.open(hooks, more); assert.ok((await s.restoreBackup(b.file, b.code)).ok); if (o.strip) await strip(); }
  await nap(50); const [row] = await s.recover(); assert.equal(row.reason, how === 'refused' ? 'hand-over-refused' : 'carried-unsent'); assert.ok(row.sendAgain); lock = false; edit(io, (w) => { w.landOnSubmit = true; }); const n = d.made.length;
  return { io, s, dev, builds: () => d.made.length - n, id: d.made[0].address };
}
for (const how of ['refused', 'backup'] as const) for (const [kind, first, others] of [
  ['with a private state', STATE, { args: { args: ['proposal B', 1n] }, 'one argument fewer': { args: ['proposal A'] }, 'first state': { initialPrivateState: { who: 'second' } }, key: { signingKey: K('22') }, 'no key given': { signingKey: undefined } }],
  ['without one', PLAIN, { args: { args: ['no state', 'B'] }, key: { signingKey: K('22') } }],
] as [string, any, Record<string, any>][]) {
  test(`I470 ${how}, ${kind}: the same deploy() sends that very one on, and makes no other`, async () => {
    const { io, s, builds, id } = await waiting(first, how), r = await s.deploy({ ...first }); assert.ok(r.ok, r.ok ? '' : r.advice.text); assert.equal(r.contractAddress, id); assert.equal(builds(), 0); assert.equal(new Set(sent(io)).size, 1); s.stop();
  });
  for (const [what, x] of Object.entries(others)) test(`I470 ${how}, ${kind}, another ${what}: it is told of the one that waits, and nothing goes; the same press then sends that one`, async () => {
    const { io, s, builds, id } = await waiting(first, how), was = sent(io).length;
    for (let i = 0; i < 2; i++) { const r = await s.deploy({ ...first, ...x }); assert.ok(!r.ok, 'ok:true for a contract nobody asked for with this press'); assert.deepEqual([r.status, r.advice.code, r.sendAgain], ['waiting', 'previous-call-open', false]); assert.ok(r.advice.text.startsWith(SAY.deployWaits.en.split('{')[0]), r.advice.text); }
    assert.equal(sent(io).length, was); assert.equal(builds(), 0, 'and nothing was made for it'); const r = await s.deploy(first); assert.ok(r.ok && r.contractAddress === id); s.stop();
  });
}
for (const how of ['refused', 'backup'] as const) test(`I470 ${how}, one of an earlier version, with no fingerprint: what this press would make is compared with it; it goes only when the two are the same, else it is told and nothing goes`, async () => {
  for (const alike of [false, true]) for (const first of alike ? [PLAIN] : [PLAIN, STATE]) {
    let asked = 0; const a = await waiting(first, how, { strip: true, same: async (tx: unknown) => { asked++; return alike ? tx : null; } }), was = sent(a.io).length, r = await a.s.deploy(first), [e] = (await a.dev.deploys.list()).entries as any[]; if (first === PLAIN) assert.ok(asked, 'nobody compared the two');
    if (alike) { assert.ok(r.ok, r.ok ? '' : r.advice.text); assert.equal(r.contractAddress, a.id); assert.equal(new Set(sent(a.io)).size, 1); }
    else { assert.ok(!r.ok); assert.deepEqual([r.advice.code, r.sendAgain], ['previous-call-open', false]); assert.equal(sent(a.io).length, was); assert.ok(e, 'the one that waits is still there'); assert.equal(e.req, undefined); } a.s.stop();
  }
});
test('I470 the sentence is one a person can use, in both languages', async () => { for (const lang of ['ko', 'en'] as const) { const { s } = await waiting(STATE, 'refused', { lang }), r = await s.deploy({ ...STATE, args: [] }); assert.ok(!r.ok); assert.ok(!/[{}]|undefined|NaN/.test(r.advice.text), r.advice.text); console.log(`   ${r.advice.text}`); s.stop(); } assert.equal(typeof deploymentWaits, 'function'); });
let bad = 0; for (const [name, f] of tests) try { await f(); console.log(`ok ${name}`); } catch (e) { bad++; console.log(`FAILED ${name}\n${(e as Error).stack?.split('\n').slice(0, 8).join('\n')}`); }
console.log(bad ? `deploy-same unit: ${bad} of ${tests.length} FAILED` : `deploy-same unit: all ok (${tests.length})`); process.exit(bad ? 1 : 0);
