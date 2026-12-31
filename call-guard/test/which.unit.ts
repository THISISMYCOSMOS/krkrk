// I875: an earlier request (A) went in after all, or in part, and this device cannot just go on; then something else is pressed (B). Whoever hears that must hear WHICH request it was: the
// sentence beside an "OK" names it by when it was pressed, and no "OK" ends a request whose landing nobody was told. One table: every kind of A that has the private state, every way it can
// end, and every kind of B and every other way to meet it. A kind that is missing here is an error (the last test).
//   node test/which.unit.ts [--node] [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ACTS, DEPLOY, DOCS, PayDevice, SPEC, World, block, codeOf, rawVault, rejected, statuses, wait, type Page } from './situations.fixture.ts';
import { newOnceSecret } from '../start/once.ts';
if (process.argv.includes('--node')) await import('./situations.node.fixture.ts');

const only = process.argv.slice(2).filter((x) => !x.startsWith('--')).join(' '), tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const SECRET = newOnceSecret(), ONCE = { ledger: () => ({ onceUsed: { member: () => false } }), circuits: { claimItem: () => ({ secret: SECRET, name: 'claim' }) } };
const act = (row: string) => ACTS.find((a) => a.row === row)!, step = (p: Page, n: number, names: string[]) => p.c!.steps(`settle:${n}`, Object.fromEntries(names.map((x) => [x, (c: any) => c.callTx[x](BigInt(n))])));
const STEPS = ['reveal', 'claimItem', 'claimProceeds'];
interface Kind { row: string; /** Before A: what B needs. */ prep?(w: World, p: Page, n: number): Promise<unknown>; press(w: World, p: Page, n: number): Promise<any> }
const upTo = async (p: Page, n: number) => { let k = 0; p.f.prove = { then: (a: any, b: any) => (++k > 1 ? Promise.reject(new Error('the prover is away')) : Promise.resolve()).then(a, b) }; const r = await step(p, n, STEPS); assert.ok(!r.ok && r.step === 2, codeOf(r)); p.f.calm(); };
const KINDS: Kind[] = [
  ...['call', 'plain', 'batch', 'pay', 'deploy', 'key'].map((row): Kind => ({ row, press: (w, p, n) => act(row).press(w, p, row === 'key' ? 1 : n) })),
  { row: 'patch', press: (_w, p, n) => p.c!.callTxWith({ requestId: `r${n}`, patchState: (x: any) => ({ ...x, note: n }) }).reveal(BigInt(n)) },
  { row: 'once', press: async (_w, p) => { const j = await p.s.join({ ...SPEC, once: ONCE } as any); return j.ok ? j.contract.callTx.claimItem(77n) : j; } },
  { row: 'steps', press: (_w, p, n) => step(p, n, STEPS) },
  { row: 'steps, a later one', prep: (_w, p, n) => upTo(p, n), press: (_w, p, n) => step(p, n, STEPS) },
];
/** Kinds with a private state: what stays open of these is in the way of the others. */
const HOLD = KINDS.filter((k) => !['plain', 'pay', 'deploy', 'key'].includes(k.row));
const HOW = ['refused', 'refused, and in during the press', 'two', 'two, and in during the press', 'changed', 'part'] as const;
type How = (typeof HOW)[number];

const hms = (t: number) => { const d = new Date(t); return [d.getHours(), d.getMinutes(), d.getSeconds()].map((x) => String(x).padStart(2, '0')).join(':'); };
/** It speaks of a request that went in (whole or in part), and of no other than A: with its time. */
const LANDED = new Set(['deployed', 'authority-replaced', 'double-landing', 'landed-but-changed', 'partly-landed', 'refused-landed', 'saved', 'steps-left']);
class Told {
  from = 0; to = 0; id = ''; heard = false; steps = ''; /** A kind with a record of its own is named by that, not by a time. */ own?: (x: any) => boolean;
  names(text: string) { for (let t = this.from - 1_000; t <= this.to + 1_000; t += 1_000) if (text.includes(hms(t))) return true; return false; }
  /** An answer or a row. */
  hear(x: any): void { if (!x?.advice) return; if ((LANDED.has(x.advice.code) || x.outcome === 'stored') && (this.names(x.advice.text) || (this.steps && x.steps?.name === this.steps) || this.own?.(x))) this.heard = true; if (x.earlier) this.hear(x.earlier); }
}
async function scene(a: Kind, how: How, b?: Kind, /** The page ends right after the request in between is answered. */ cut = false) {
  const w = new World(), p = await w.page(), told = new Told(); w.code = await w.p.ready(p.s); await act('key').prep(w, p, true); await act('plain').prep(w, p, true);
  await a.prep?.(w, p, 1); if (b) await b.prep?.(w, p, 3); await wait(5_000);
  let its = ''; w.later(); p.f.submit = (id) => { its ||= id; }; if (how.startsWith('refused') || how.startsWith('two')) p.f.relayed = () => { throw rejected(); };
  told.from = Date.now(); const r = await a.press(w, p, 1); told.to = Date.now(); assert.ok(!r.ok, codeOf(r)); assert.ok(its, `nothing went: ${codeOf(r)} ${r.error}`); p.f.calm(); if (a.row.startsWith('steps')) told.steps = 'settle:1';
  await wait(5_000);
  if (how === 'changed') await rawVault(p.s.vault).update(SPEC.contractAddress, SPEC.privateStateId!, (x: any) => ({ ...x, note: 'mine' })); if (how === 'part') statuses.set(its, 'FailFallible');
  if (how.startsWith('two')) { w.later(false); const m = await p.c!.callTx.reveal(2n); assert.ok(m.ok, codeOf(m)); w.later(); if (!cut) await wait(5_000); }
  const late = how.endsWith('during the press'); if (!late) { block(w.io); w.later(false); }
  /** A is in a block from now on. */ const lands = () => { block(w.io); w.later(false); };
  return { w, p, told, late, lands, its };
}
type Scene = Awaited<ReturnType<typeof scene>>;
/** The person: hears an answer, and presses "OK" where there is one. Beside an "OK" of A the sentence itself names A: an app shows that, and may show nothing else. */
async function answer({ told }: Scene, r: any, own: boolean): Promise<void> {
  told.hear(r); if (r.ok || !r.advice) return; const { code, text } = r.advice; for (const x of [r, r.earlier]) if (x?.advice) assert.doesNotMatch(x.advice.text, /undefined|NaN|[{}]/);
  const of = r.error?.settled?.entry; if (own || !of || !LANDED.has(code) || r.error.settled.sameRequest === true) return;
  const at = hms(Date.parse(of.pressedAt ?? of.createdAt)); assert.ok(text.includes(at), `"${text}" does not say which request (${at})`); assert.doesNotMatch(text, /^This request got onto/, 'it says that of the one that was pressed');
}
async function ends(x: Scene, p: Page, r: any): Promise<void> {
  for (const y of [r, r.earlier]) if (y?.acknowledge && LANDED.has(y.advice.code)) { await y.acknowledge(); }
  await wait(3_000); for (const row of await p.s.recover()) x.told.hear(row);
}
const rows = (x: Scene, p: Page) => { for (const r of [...p.s.recovered, ...p.s.rows]) x.told.hear(r); };
/** However it was met: at the end the person has heard that A went in. */
const all = async (x: Scene, p: Page, last?: any) => { rows(x, p); if (last) await ends(x, p, last); rows(x, p); assert.ok(x.told.heard, `nobody was told that the request of ${hms(x.told.from)} went in; rows: ${JSON.stringify([...p.s.recovered, ...p.s.rows].map((r) => `${r.advice.code} ${r.advice.text.slice(-40)}`))}`); x.w.stop(); };

for (const a of HOLD) for (const how of HOW) {
  if (how === 'changed' && a.row === 'patch') continue; // (as a call; its value is another one)
  for (const b of KINDS) if (a.row !== 'once' || b !== a /* (that is the very same) */) test(`I875 ${a.row}, ${how}; pressed: ${b.row}`, async () => {
    const x = await scene(a, how, b), { p, w } = x; let once = false; if (x.late) p.f.prove = { then: (y: any, n: any) => { if (!once) { once = true; x.lands(); } return Promise.resolve().then(y, n); } };
    const r = await b.press(w, p, 3); p.f.calm(); if (x.late && !once) x.lands(); await answer(x, r, false); await all(x, p, r);
  });
  test(`I875 ${a.row}, ${how}; the very same pressed again`, async () => { const x = await scene(a, how); if (x.late) x.lands(); const r = await a.press(x.w, x.p, 1); if (r.ok || r.status === 'already-done' || LANDED.has(r.advice.code)) x.told.heard = true; await all(x, x.p, r); });
  if (how.endsWith('during the press')) continue;
  test(`I875 ${a.row}, ${how}; only the rows are read`, async () => { const x = await scene(a, how); for (const r of await x.p.s.recover()) { x.told.hear(r); await r.acknowledge?.(); } await all(x, x.p); });
  for (const b of HOLD) test(`I875 ${a.row}, ${how}; another tab presses: ${b.row}`, async () => { const x = await scene(a, how, b), q = await x.w.page(x.p.d); rows(x, q); x.told.heard = false; await act('call').prep(x.w, q, false); const r = await b.press(x.w, q, 3); await answer(x, r, false); rows(x, x.p); await all(x, q, r); });
  test(`I875 ${a.row}, ${how}; a new version is opened`, async () => {
    const x = await scene(a, how), { w } = x; x.p.s.stop(); x.p.closed = true; const q = await w.page(x.p.d), spec: any = { ...SPEC, version: 2, migrate: (s: any) => ({ ...s, n: 2 }) }, j: any = await q.s.join(spec);
    if (!j.ok) { assert.ok(x.told.names(j.advice.text), j.advice.text); x.told.heard = true; await j.acknowledge?.(); } await all(x, q);
  });
  test(`I875 ${a.row}, ${how}; brought to another device`, async () => {
    const x = await scene(a, how), { w } = x; await wait(3_000); x.p.s.stop(); x.p.closed = true; const q = await w.page(new PayDevice(w.bank, w.deploys)), b: any = await q.s.restoreBackup(null, w.code); assert.ok(b.ok, b.advice.text); x.told.hear(b); for (const r of b.recovered ?? []) x.told.hear(r);
    const j = await q.s.join(SPEC); assert.ok(j.ok, (j as any).advice?.text); q.c = j.contract; const r = await KINDS[0].press(w, q, 3); await answer(x, r, false); await all(x, q, r);
  });
}
// The story of seed 103935102: the page was closed before it noted that the request in between was told, so the next press meets two. The one that is named, with its "OK", is the one that is ended; the other has its row
for (const b of HOLD) test(`I875 two to tell; pressed: ${b.row}`, async () => {
  const x = await scene(KINDS[0], 'two, and in during the press', b, true), { w } = x, q = await w.again(x.p); assert.ok(q.s.recovered.some((r) => r.advice.code === 'saved'), 'the one in between is still to be told'); await act('call').prep(w, q, false);
  let once = false; q.f.prove = { then: (y: any, n: any) => { if (!once) { once = true; x.lands(); } return Promise.resolve().then(y, n); } }; const r = await b.press(w, q, 3); q.f.calm();
  assert.equal(r.advice?.code, 'double-landing', codeOf(r)); assert.match(r.advice.text, /^This request was not sent/); await answer(x, r, false); x.told.hear({ advice: r.advice }); assert.ok(x.told.heard, r.advice.text); assert.ok(x.told.names(r.earlier.advice.text), `beside it: ${r.earlier.advice.text}`); await all(x, q, r);
});
// Those that keep a record of their own hold nothing else: another one of the same kind goes beside it, or is told; and the earlier one has its row, which says which it was
const OWN: Record<string, { other: Kind['press']; is: (x: any, w: World) => boolean }> = {
  plain: { other: (w, p) => act('plain').press(w, p, 3), is: () => false }, pay: { other: (w, p) => act('pay').press(w, p, 3), is: (x) => x.payment?.paymentId === 'order-1' },
  deploy: { other: (w, p) => p.s.deploy({ ...DEPLOY, privateStateId: 'owner1', args: ['another'] } as any), is: (x, w) => x.deployment?.contractAddress === w.deploys[0].address || x.advice.text.includes(w.deploys[0].address) },
  key: { other: (_w, p) => p.s.replaceAuthority({ contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract, signingKey: { tag: 'schnorr', value: 'ab'.repeat(32) } } as any), is: (x) => (x.authority?.contractAddress ?? x.contractAddress) === SPEC.contractAddress },
};
for (const [row, { other, is }] of Object.entries(OWN)) for (const how of ['refused', 'refused, and in during the press', 'part'] as const) for (const way of ['another of its kind', 'a call', 'only the rows', 'opened again'] as const) {
  if (row === 'key' && how === 'part') continue; // (one transaction, one part)
  test(`I875 ${row}, ${how}; ${way}`, async () => {
    const x = await scene(KINDS.find((k) => k.row === row)!, how), { w } = x; let { p } = x, once = false, r: any; x.told.own = (y) => is(y, w);
    if (way === 'opened again') { p = await w.again(p); await act('key').prep(w, p, false); await act('plain').prep(w, p, false); } if (x.late) p.f.prove = { then: (y: any, n: any) => { if (!once) { once = true; x.lands(); } return Promise.resolve().then(y, n); } };
    if (way === 'another of its kind') r = await other(w, p, 3); if (way === 'a call') r = await KINDS[0].press(w, p, 3); p.f.calm(); if (x.late && !once) x.lands(); if (r) x.told.hear(r); for (const y of await p.s.recover()) { x.told.hear(y); await y.acknowledge?.(); } await all(x, p, r);
  });
}
test('I875 every kind of request that can be pressed is in the table', async () => assert.deepEqual([...ACTS, DOCS].map((a) => a.row).filter((r) => r !== DOCS.row && !KINDS.some((k) => k.row === r)), []));

let bad = 0; for (const [name, f] of tests) try { await f(); if (process.env.V) console.log(`ok ${name}`); } catch (e) { bad++; console.log(`FAILED ${name}\n   ${(e as Error).message.split('\n')[0].slice(0, 420)}${process.env.V ? (e as Error).stack : ''}`); }
console.log(bad ? `which unit: ${bad} of ${tests.length} FAILED` : `which unit: all ok (${tests.length})`); process.exit(bad ? 1 : 0);
