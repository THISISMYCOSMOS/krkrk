// T3 (second measurement) harness, without the package under test and without a devnet:
//  A. lab/t3/analyze.ts: a synthetic measurement that passes every line; then each line failing ALONE; missing and void runs
//     never help CG; the scope file; the old G3 verdict; T2; the integrator lines.
//  B. lab/t3/devnet-plan.ts: <= 400 runs, >= 5 runs per cell for CG and B4, interleaved, the same seed gives the same plan.
//  C. lab/t3/device-clock.ts: a dead device's waits end at once, a live one's do not, nothing outside is touched.
//  D. lab/subjects/t3/diy.ts: the five adapters are wired (a normal call; export -> import on an empty device). Wiring only.
//   node test/lab/t3.unit.ts
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { analyze, integratorLines, inScope, labPlan, median, table, B4, CG, type CellId, type Input, type PlanLine, type Scope, type V } from '../../lab/t3/analyze.ts';

let n = 0; const ok = (name: string, f: () => void) => { f(); n++; console.log(`ok ${name}`); };

// ---------------------------------------------------------------- A. a small world: 3 lab cells per source, 2 devnet cells
const CELLS: CellId[] = [
  { source: 'grid', cell: 'S3.kill.reopen' }, { source: 'grid', cell: 'S4.refresh.reopen' }, { source: 'grid', cell: 'N.none.reopen' },
  { source: 'others', cell: 'BS1' }, { source: 'control-side', cell: 'CS1' }, { source: 'surveyed', cell: 'H14' },
];
const DEV = ['S3.kill.reopen', 'CS1', 'N.none.reopen'];
const ELIGIBLE = ['diy1', 'diy2'];
const SCOPE: Scope = { 'S3.*.reopen': { a: true, b: true }, 'S4.refresh.reopen': { a: true, b: false }, 'N.none.reopen': { a: true, b: true }, BS1: { a: false, b: false }, CS1: { a: false, b: true }, H14: { a: false, b: false } };
const v = (subject: string, c: CellId, run: number, o: Partial<V> = {}): V => ({ subject, source: c.source, cell: c.cell, run, verdict: 'ok', interventions: 0, nextChainMs: 20_000, ...o });
const src = (cell: string) => CELLS.find((c) => c.cell === cell)!;
type Edit = (x: V) => Partial<V> | null | void; // null = the run is missing
/** Everyone right everywhere, but diy1 and diy2 wrong in 3 of 10 runs of S3.kill.reopen (lab and devnet), so T2 passes too. */
function world(edit: { lab?: Edit; devnet?: Edit } = {}, more: Partial<Input> = {}): Input {
  const apply = (l: V[], e?: Edit) => l.flatMap((x) => { const r = e?.(x); return r === null ? [] : [{ ...x, ...(r ?? {}) }]; });
  const arms = [CG, B4, ...ELIGIBLE];
  const diyWrong = (a: string, cell: string, run: number): Partial<V> => (ELIGIBLE.includes(a) && cell === 'S3.kill.reopen' && run <= 3 ? { verdict: 'lost' } : {});
  const lab = CELLS.flatMap((c) => arms.flatMap((a) => Array.from({ length: 10 }, (_, k) => v(a, c, k + 1, diyWrong(a, c.cell, k + 1)))));
  const plan: PlanLine[] = [
    ...DEV.flatMap((cell) => [CG, B4].flatMap((subject) => Array.from({ length: 5 }, (_, k) => ({ subject, cell, run: k + 1, of: 5 })))),
    ...ELIGIBLE.flatMap((subject) => Array.from({ length: 10 }, (_, k) => ({ subject, cell: 'S3.kill.reopen', run: k + 1, of: 10 }))),
  ];
  const devnet = plan.map((p) => v(p.subject, src(p.cell), p.run, diyWrong(p.subject, p.cell, p.run)));
  return { lab: apply(lab, edit.lab), devnet: apply(devnet, edit.devnet), labCells: CELLS, plan, scope: SCOPE, eligible: ELIGIBLE, ...more };
}
const failing = (i: Input) => Object.entries(analyze(i).lines).filter(([, l]) => l.status !== 'pass').map(([k]) => k).join('');
const is = (a: string, cell: string, runs = 1): ((x: V) => boolean) => (x) => x.subject === a && x.cell === cell && x.run <= runs;

ok('every line passes on the clean world, and T2 with it', () => {
  const r = analyze(world()); assert.equal(failing(world()), ''); assert.equal(r.g3p, 'pass'); assert.equal(r.t2.status, 'pass'); assert.equal(r.t2.having, 2);
  assert.equal(r.oldG3.status, 'fail', 'no better cell: the old G3 fails on the same data'); assert.deepEqual(r.oldG3.worse, []);
});
ok('(가) alone: CG and B4 both wrong in one out-of-scope cell, an eligible B5 in none', () => {
  assert.equal(failing(world({ lab: (x) => (x.cell === 'BS1' && [CG, B4].includes(x.subject) && x.run === 1 ? { verdict: 'stuck', interventions: 1 } : undefined) })), '가');
});
ok('(나) alone: CG wrong where B4 is not, B4 and B5 wrong elsewhere in the same source, out of scope', () => {
  const cells: CellId[] = [...CELLS, { source: 'others', cell: 'BS5' }];
  const i = world(); i.labCells = cells; i.scope = { ...SCOPE, BS5: { a: false, b: false } };
  i.lab = i.lab.concat([CG, B4, ...ELIGIBLE].flatMap((a) => Array.from({ length: 10 }, (_, k) => v(a, cells[6], k + 1))));
  i.lab = i.lab.map((x) => (x.run === 1 && ((x.subject === CG && x.cell === 'BS1') || (x.subject !== CG && x.cell === 'BS5')) ? { ...x, verdict: 'lost' } : x));
  assert.equal(failing(i), '나');
});
ok('(다) alone: everyone wrong in a cell only one labeller calls in scope', () => {
  assert.equal(failing(world({ lab: (x) => (x.cell === 'CS1' && x.run === 1 ? { verdict: 'double' } : undefined) })), '다');
});
ok('(라) alone: one more intervention run than B4, lab or devnet; equal is fine; no exception for a cell where both are wrong', () => {
  assert.equal(failing(world({ lab: (x) => (is(CG, 'BS1')(x) ? { interventions: 1 } : undefined) })), '라');
  assert.equal(failing(world({ devnet: (x) => (is(CG, 'N.none.reopen')(x) ? { interventions: 1 } : undefined) })), '라');
  assert.equal(failing(world({ lab: (x) => (x.cell === 'BS1' && x.run === 1 ? { interventions: 1 } : undefined) })), '');
  const bothWrong = world({ lab: (x) => (x.cell === 'BS1' ? { verdict: 'lost', interventions: x.subject === CG ? 1 : 0 } : undefined) });
  assert.equal(failing(bothWrong), '라');
});
ok('(마) alone: 6 s passes, 6 s and 1 ms does not; a normal cell is not timed; the median, not one slow run', () => {
  const late = (ms: number, cell = 'S3.kill.reopen', runs = 5) => world({ devnet: (x) => (is(CG, cell, runs)(x) ? { nextChainMs: 20_000 + ms } : undefined) });
  assert.equal(failing(late(6_000)), ''); assert.equal(failing(late(6_001)), '마'); assert.equal(failing(late(90_000, 'N.none.reopen')), ''); assert.equal(failing(late(90_000, 'S3.kill.reopen', 2)), '');
  assert.equal(failing(world({ lab: (x) => (x.subject === CG ? { nextChainMs: 9e9 } : undefined) })), '', 'lab time is never judged');
  assert.ok(analyze(late(3_000)).oldG3.worse.includes('devnet S3.kill.reopen: time'), 'the old line (0 s) sees 3 s');
});
ok('missing or void CG runs never pass; missing B4 runs never help CG', () => {
  assert.equal(failing(world({ lab: (x) => (is(CG, 'S4.refresh.reopen')(x) ? null : undefined) })), '가나다라'); // one CG run missing in a grid cell where B4 has 0 wrong cells
  const b4 = analyze(world({ lab: (x) => (x.cell === 'BS1' && ((x.subject === B4 && x.run > 1) || (x.subject === CG && x.run === 1)) ? (x.subject === B4 ? null : { verdict: 'lost', interventions: 1 }) : undefined) }));
  for (const k of ['가', '나', '라']) assert.equal(b4.lines[k].status, 'fail', k); // B4 has 1 of 10 runs there: not read as wrong
});
ok('a void run in the place of a run counts like a missing one', () => {
  const a = analyze(world({ lab: (x) => (is(CG, 'S4.refresh.reopen')(x) ? null : undefined) })), b = analyze(world({ lab: (x) => (is(CG, 'S4.refresh.reopen')(x) ? { verdict: 'unverified' } : undefined) }));
  for (const k of ['가', '나', '다', '라', '마']) assert.equal(a.lines[k].status, b.lines[k].status, k);
});
ok('devnet: fewer than 5 counted runs of either arm fails (마); a call that never went through is an endless wait', () => {
  assert.ok(failing(world({ devnet: (x) => (is(B4, 'CS1')(x) ? null : undefined) })).includes('마'));
  assert.ok(failing(world({ devnet: (x) => (is(CG, 'CS1')(x) ? { verdict: 'incomplete' } : undefined) })).includes('마'));
  assert.ok(failing(world({ devnet: (x) => (is(CG, 'CS1', 3)(x) ? { verdict: 'stuck', nextChainMs: null } : undefined) })).includes('마'));
  assert.ok(!failing(world({ devnet: (x) => (is(CG, 'CS1', 2)(x) ? { nextChainMs: null } : undefined) })).includes('마'));
});
ok('an arm that did not run, no eligibility file and no scope file fail; no devnet yet is not a pass', () => {
  assert.ok(failing(world({ lab: (x) => (x.subject === 'diy2' ? null : undefined) })).includes('가'));
  assert.ok(failing(world({ lab: (x) => (x.subject === B4 && x.cell === 'CS1' ? null : undefined) })).includes('나'));
  assert.equal(analyze(world({}, { eligible: null })).lines['가'].status, 'fail'); assert.equal(analyze(world({}, { scope: null })).lines['다'].status, 'fail');
  const labOnly = analyze(world({}, { devnet: [] })); assert.equal(labOnly.g3p, 'not-measured'); assert.equal(labOnly.lines['가'].status, 'pass'); assert.equal(labOnly.lines['마'].status, 'not-measured'); assert.equal(labOnly.t2.status, 'not-measured');
});
ok('scope: either labeller is enough, patterns, and a cell nobody listed is in scope (and named)', () => {
  assert.deepEqual(inScope(SCOPE, 'S4.refresh.reopen'), { in: true, listed: true }); assert.deepEqual(inScope(SCOPE, 'S3.offline.reopen'), { in: true, listed: true }); assert.deepEqual(inScope(SCOPE, 'BS1'), { in: false, listed: true });
  const { H14: _h, ...rest } = SCOPE; assert.deepEqual(analyze(world({}, { scope: rest })).unlisted, ['H14']); assert.equal(inScope(rest, 'H14').in, true);
});
ok('the same run twice is an error', () => { assert.throws(() => table([v(CG, CELLS[0], 1), v(CG, CELLS[0], 1)]), /twice/); });
ok('old G3: 3 better cells (one from grid / others / control-side), 0 worse passes; surveyed cells do not count', () => {
  const worse = (cells: string[]) => { const e: Edit = (x) => (x.subject !== CG && cells.includes(x.cell) ? { verdict: 'lost' } : undefined); return analyze(world({ lab: e, devnet: e })); };
  const r = worse(['S3.kill.reopen', 'S4.refresh.reopen', 'BS1']); assert.equal(r.oldG3.status, 'pass'); assert.equal(r.oldG3.better.length, 3); assert.equal(r.g3p, 'pass');
  assert.equal(worse(['S3.kill.reopen', 'S4.refresh.reopen', 'H14']).oldG3.status, 'fail');
});
ok('T2: under half of the eligible implementations, 1 of 10, or CG wrong on the same cell does not pass; it does not touch G3\'', () => {
  const only = (arms: string[], runs: number) => analyze(world({ devnet: (x) => (ELIGIBLE.includes(x.subject) ? { verdict: arms.includes(x.subject) && x.run <= runs ? 'lost' : 'ok' } : undefined) }));
  assert.equal(only(['diy1'], 2).t2.status, 'fail', '1 of 3 (B4 is one of the six)'); assert.equal(only(ELIGIBLE, 1).t2.status, 'fail'); assert.equal(only(ELIGIBLE, 2).t2.status, 'pass'); assert.equal(only([], 0).g3p, 'pass');
  assert.equal(analyze(world({ devnet: (x) => (is(CG, 'S3.kill.reopen')(x) ? { verdict: 'lost' } : undefined) })).t2.status, 'fail');
});
ok('median', () => { assert.equal(median([3, 1, 2]), 2); assert.equal(median([1, 2, 3, 4]), 2.5); assert.equal(median([1, Infinity, Infinity]), Infinity); assert.equal(median([]), null); });
ok('(사)(아) and stop line 4\': each fails alone', () => {
  const base = { integrators: ['i1', 'i2', 'i3'].map((id) => ({ id, minutes: 15, appLines: { counter: 18, battleship: 20 }, help: 0, internalImports: 0, g1: { runs: 9, wrong: 0, void: 0 } })), direct: [40, 40, 40, 40, 40, 40].map((minutes, k) => ({ id: `d${k}`, minutes, lines: 300 })) };
  const st = (x: any) => Object.entries(integratorLines(x)).filter(([, l]) => l.status !== 'pass').map(([k]) => k).join('');
  const with1 = (o: any, k = 3) => ({ ...base, integrators: base.integrators.map((i, j) => (j < k ? { ...i, ...o } : i)) });
  assert.equal(st(base), ''); assert.equal(st(with1({ appLines: { counter: 21, battleship: 20 } })), '사'); assert.equal(st(with1({ appLines: { counter: 30, battleship: 20 } }, 1)), '', 'the median'); assert.equal(st(with1({ minutes: 21 })), '아');
  assert.equal(st(with1({ help: 1 }, 1)), '아'); assert.equal(st(with1({ internalImports: 1 }, 1)), '아'); assert.equal(st(with1({ g1: { runs: 9, wrong: 1, void: 0 } }, 1)), '아'); assert.equal(st(with1({ g1: { runs: 9, wrong: 0, void: 1 } }, 1)), '아');
  assert.equal(st({ ...base, direct: base.direct.map((d, k) => (k ? d : { ...d, lines: 20 })) }), "4'"); assert.equal(st({ ...base, integrators: base.integrators.slice(1) }), '사아');
});
ok('the lab plan: 146 grid cells and every scene once', () => { const p = labPlan(); assert.equal(p.filter((c) => c.source === 'grid').length, 146); assert.equal(new Set(p.map((c) => c.cell)).size, p.length); });

// ---------------------------------------------------------------- B. the devnet plan
const { basePlan, t2Plan, order: orderPlan, onlyT2, wrongCells, BUDGET } = await import('../../lab/t3/devnet-plan.ts');
ok('devnet plan: the base sample needs no result, is the same for the same seed, and gives CG and B4 5 paired runs per cell', () => {
  const p = basePlan('00'); assert.deepEqual(p, basePlan('00')); assert.notDeepEqual(p.cells, basePlan('01').cells);
  const by = new Map<string, number>(); for (const l of p.runs) by.set(`${l.subject}|${l.cell}`, (by.get(`${l.subject}|${l.cell}`) ?? 0) + 1);
  for (const c of p.cells) for (const a of [CG, B4]) assert.equal(by.get(`${a}|${c.cell}`), 5, c.cell);
  assert.ok(p.runs.length <= BUDGET);
  for (let k = 0; k < p.runs.length; k += 2) { const [a, b] = [p.runs[k], p.runs[k + 1]]; assert.ok(a.cell === b.cell && a.run === b.run && a.subject !== b.subject, 'CG and B4 back to back'); }
});
ok('devnet plan: the T2 layer reads only the arms\' own wrong lab cells, at most 3 each x 10, and the whole stays within 400', () => {
  const base = basePlan('00'); const grid = labPlan().filter((c) => c.source === 'grid').map((c) => c.cell);
  const wrong = Object.fromEntries(['diy1', 'diy2', 'diy3', 'diy4', 'diy5'].map((a, k) => [a, grid.slice(k * 20, k * 20 + 15)]));
  const t = t2Plan('00', base, wrong); const all = orderPlan('00', base, t);
  assert.ok(all.length <= BUDGET, `${all.length}`); assert.equal(new Set(all.map((l) => `${l.subject}|${l.cell}|${l.run}`)).size, all.length);
  const some = onlyT2(all, t); assert.ok(some.length < all.length); assert.deepEqual(some, all.filter((l) => some.includes(l))); assert.ok(Object.values(t.picked).every((l) => l.length >= 1), 'every implementation gets a cell');
  for (const [a, cells] of Object.entries(t.picked)) { assert.ok(cells.length <= 3); for (const c of cells) { assert.ok(wrong[a].includes(c)); assert.equal(all.filter((l) => l.subject === a && l.cell === c).length, 10); assert.ok(all.filter((l) => l.subject === CG && l.cell === c).length >= 5); assert.ok(all.filter((l) => l.subject === B4 && l.cell === c).length >= 5); } }
});

ok('devnet plan: what T2 reads of the lab: >= 2 wrong of 10, else >= 1, never CG; a scene that has no devnet form is left out', () => {
  const c = CELLS[0], d = CELLS[1]; const w = (a: string, x: CellId, k: number) => Array.from({ length: 10 }, (_, r) => v(a, x, r + 1, r < k ? { verdict: 'lost' } : {}));
  assert.deepEqual(wrongCells([...w('diy1', c, 2), ...w('diy1', d, 1), ...w('diy2', d, 1), ...w(CG, c, 9)], ['diy1', 'diy2']), { [B4]: [], diy1: [c.cell], diy2: [d.cell] });
  const t = t2Plan('00', basePlan('00'), { diy1: ['BS4', 'H14'] }); assert.deepEqual(t.picked, { diy1: ['H14'] }); assert.deepEqual(t.leftOut, { diy1: ['BS4'] });
});

// ---------------------------------------------------------------- C. the dead device's clock
const { DeviceClock, outsideDevice } = await import('../../lab/t3/device-clock.ts');
{
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)); const t0 = performance.now();
  const c = new DeviceClock(); const log: string[] = []; let outside = false;
  const poll = c.run(async () => { const from = Date.now(); while (Date.now() - from < 120_000) await wait(1_000); log.push('polled'); });
  const long = c.run(async () => { await wait(90_000); log.push('waited'); });
  const out = c.run(() => outsideDevice(() => wait(150).then(() => { outside = true; })));
  await wait(20); assert.deepEqual(log, []); c.die(); await Promise.all([poll, long]); assert.deepEqual(log, ['waited', 'polled']); assert.ok(performance.now() - t0 < 5_000); assert.equal(outside, false); await out;
  const e = new DeviceClock(); let ran = false; e.run(() => { setTimeout(() => { ran = true; }, 5); }); e.end(); await wait(20); assert.equal(ran, false);
  const l = new DeviceClock(); const t1 = performance.now(); await l.run(() => wait(60)); assert.ok(performance.now() - t1 >= 55); let cleared = true; l.run(() => { clearTimeout(setTimeout(() => { cleared = false; }, 5)); }); await wait(15); assert.ok(cleared);
  n++; console.log('ok a dead device\'s waits end at once, in due order; a live one\'s and the outside\'s are real');
}

// ---------------------------------------------------------------- D. the DIY adapters are wired
{
  const { stateHash } = await import('../../src/index.ts'); const { FakeChain, hex } = await import('../../lab/engine/fake-chain.ts'); const { InProcessHost } = await import('../../lab/runners/fake.ts'); const { DIYS, diySubject } = await import('../../lab/subjects/t3/diy.ts');
  const root = mkdtempSync(path.join(tmpdir(), 'cg-t3-unit-'));
  try {
    for (const name of DIYS) {
      const lab = { chain: new FakeChain(), marker: `LAB-MARKER-${hex(8)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: hex(32), privateStateId: 'lab-ps', circuitId: 'increment' }, root };
      const host = new InProcessHost(diySubject(name, { stateHash }), lab); const A = await host.open({ storage: host.newStorage('A') }), B = await host.open({ storage: host.newStorage('B') });
      assert.equal(await A.stateHash(), null); assert.deepEqual(await A.call(), { ok: true }); assert.deepEqual((await A.recover()).outcomes, []); assert.equal(lab.chain.landed(lab.contract.address, 'lab-ps'), 1);
      await B.importBackup!(await A.exportBackup!()); assert.equal(await B.stateHash(), await A.stateHash()); assert.notEqual(await B.stateHash(), null);
      n++; console.log(`ok ${name}: a normal call, export and import are wired`);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
}
console.log(`t3.unit: ${n} checks ok`);
process.exit(0);
