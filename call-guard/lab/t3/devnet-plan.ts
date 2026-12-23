// Second T3, devnet sample (criteria v5 section 1): which cells run on the devnet, how often and in what order. At most 400
// runs. No cell is chosen by how CG or B4 did in this measurement:
//   base  5 runs of CG and 5 of B4 on each of 21 cells, sealed at the pin, before any run:
//         never   the 3 cells where rc2's bytes never reached the node (S3.refresh.backup-import, S3.offline.backup-import, CS3)
//                 + 3 drawn from the cells whose PLANNED cut (BENCH.md seed) is before the bytes in most of runs 1..5 and
//                 whose cut stops the submission (an indexer stop does not). At most 6 in all.
//         W, R    6 + 6 grid cells: W = any arm was wrong there in rc2's lab grid (test/logs/gate3-T3, committed; CG and B4
//                 were wrong in none, so W is where the plain arms lose), R = the rest
//         scenes  CS1, CS2, CS4 (CS3 is above)
//   T2    each implementation with cells it got wrong in THIS measurement's lab layer: at most 3 of them x 10 runs. Reads only
//         that implementation's own lab verdicts. A cell counts from 2 wrong runs of 10 (T2's own line); an implementation with
//         none of those falls back to 1 of 10. Order of choice: a cell already in the sample, then a cell more of the
//         implementations got wrong (it costs CG's and B4's 5 + 5 only once), then the seed. One cell per implementation in
//         turn, until 3 each or 400 runs. A new cell also gets CG 5 + B4 5. This rule and the seed are sealed, not the cells.
//   order rounds 1..10; in a round every cell once, shuffled by the seed; CG and B4 of one cell and run back to back, who goes
//         first drawn by the seed.
// Only grid cells and grid-shaped scenes (script `cell`) can run on the devnet; wrong cells of other shapes are listed as left out.
//   node lab/t3/devnet-plan.ts base > base-plan.jsonl
//   node lab/t3/devnet-plan.ts full --lab DIR[,DIR] --eligible FILE > plan.jsonl
//   node lab/t3/devnet-plan.ts t2 --lab DIR[,DIR] --eligible FILE > plan.jsonl     the lines of `full` on T2's cells only, same order
//                                                                                  (when the lab already failed a line: T3-PLAN-R2.md)
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { expand, plan as gridPlan, readGrid } from '../bench/spec.ts';
import { B4, CG, type PlanLine, type V } from './analyze.ts';
import { planOf, SCENES } from './sources.ts';

/** crypto.randomBytes(16), drawn 2026-12-23T04:37:41Z, before any lab or devnet measurement of the second T3. */
export const DEVNET_SEED = '37dd53c9cc5773b6da4fd11656fab463';
export const BUDGET = 400, PAIR_RUNS = 5, T2_CELLS = 3, T2_RUNS = 10;
const RC2_UNREACHED = ['S3.refresh.backup-import', 'S3.offline.backup-import', 'CS3'], EXTRA_UNREACHED = 3, PER_STRATUM = 6;
const RC2_GRID = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'test', 'logs', 'gate3-T3', 'lab-grid', 'verdicts.jsonl.gz');
const WRONG = new Set(['lost', 'double', 'wrong-verdict', 'stuck']);
const h = (...p: (string | number)[]) => createHash('sha256').update(p.join('|')).digest('hex');
const shuffled = <T>(a: T[], key: (x: T) => string, ...salt: string[]) => a.map((x) => [h(...salt, key(x)), x] as const).sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([, x]) => x);

export type Tier = 'never' | 'W' | 'R' | 'scenes' | 'T2';
export interface PlanCell { cell: string; tier: Tier }
export interface Base { cells: PlanCell[]; runs: PlanLine[]; pool: string[]; strata: { W: number; R: number } }

/** Cells whose planned cut is before the bytes in most of runs 1..5, with a cut that stops the submission. Plans only, no result. */
export function unreachedPool(): string[] {
  const g = readGrid(); const most = (points: (string | null)[]) => points.filter((p) => p === 'before-submit').length * 2 > points.length;
  const five = [1, 2, 3, 4, 5];
  return [
    ...expand(g).cells.filter((c) => c.stage === 'S3' && c.cut !== 'indexer-stop' && most(five.map((r) => gridPlan(g, c, r, 5).point))).map((c) => c.key),
    ...SCENES.filter((s) => s.script === 'cell' && s.source !== 'surveyed' && most(five.map((r) => planOf(s, r, 5, g.blockMs).point))).map((s) => s.key),
  ].filter((c) => !RC2_UNREACHED.includes(c));
}
function pairs(seed: string, cells: PlanCell[], rounds = PAIR_RUNS): PlanLine[] {
  return Array.from({ length: rounds }, (_, k) => k + 1).flatMap((run) => shuffled(cells, (c) => c.cell, seed, 'order', String(run)).flatMap(({ cell }) => pair(seed, cell, run)));
}
const pair = (seed: string, cell: string, run: number): PlanLine[] => shuffled([CG, B4], (a) => a, seed, 'first', cell, String(run)).map((subject) => ({ subject, cell, run, of: PAIR_RUNS }));

export function basePlan(seed = DEVNET_SEED): Base {
  const rc2 = gunzipSync(readFileSync(RC2_GRID)).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as V);
  const wrong = new Set(rc2.filter((v) => WRONG.has(v.verdict)).map((v) => v.cell));
  const pool = unreachedPool(); const never = [...RC2_UNREACHED, ...shuffled(pool, (c) => c, seed, 'never').slice(0, EXTRA_UNREACHED)];
  const rest = expand(readGrid()).cells.map((c) => c.key).filter((c) => !never.includes(c));
  const W = rest.filter((c) => wrong.has(c)), R = rest.filter((c) => !wrong.has(c));
  const draw = (l: string[], tier: Tier) => shuffled(l, (c) => c, seed, 'strata').slice(0, PER_STRATUM).map((cell) => ({ cell, tier }));
  const cells: PlanCell[] = [...never.map((cell) => ({ cell, tier: 'never' as const })), ...draw(W, 'W'), ...draw(R, 'R'), ...['CS1', 'CS2', 'CS4'].map((cell) => ({ cell, tier: 'scenes' as const }))];
  return { cells, runs: pairs(seed, cells), pool, strata: { W: W.length, R: R.length } };
}

export interface T2Layer { picked: Record<string, string[]>; added: string[]; leftOut: Record<string, string[]>; runs: number }
/** `wrong`: implementation -> the lab cells it got wrong (see wrongCells). */
export function t2Plan(seed: string, base: Base, wrong: Record<string, string[]>): T2Layer {
  const onDevnet = new Set([...expand(readGrid()).cells.map((c) => c.key), ...SCENES.filter((s) => s.script === 'cell').map((s) => s.key)]);
  const arms = Object.keys(wrong).sort(); const inPlan = new Set(base.cells.map((c) => c.cell)); const added: string[] = []; let runs = base.runs.length;
  const picked: Record<string, string[]> = Object.fromEntries(arms.map((a) => [a, []])); const by = (c: string) => arms.filter((a) => wrong[a].includes(c)).length;
  const armRuns = (a: string) => (a === B4 ? T2_RUNS - PAIR_RUNS : T2_RUNS); // B4 already runs 5 on every cell
  for (let turn = 0; turn < T2_CELLS; turn++) for (const a of shuffled(arms, (x) => x, seed, 't2-turn', String(turn))) {
    const open = shuffled(wrong[a].filter((c) => onDevnet.has(c) && !picked[a].includes(c)), (c) => c, seed, 't2').sort((x, y) => Number(inPlan.has(y)) - Number(inPlan.has(x)) || by(y) - by(x)); // sort is stable: the seed breaks ties
    const c = open.find((x) => runs + armRuns(a) + (inPlan.has(x) ? 0 : 2 * PAIR_RUNS) <= BUDGET); if (!c) continue;
    if (!inPlan.has(c)) { inPlan.add(c); added.push(c); runs += 2 * PAIR_RUNS; }
    picked[a].push(c); runs += armRuns(a);
  }
  return { picked, added, leftOut: Object.fromEntries(arms.map((a) => [a, wrong[a].filter((c) => !onDevnet.has(c))])), runs };
}

/** The whole plan in running order. */
export function order(seed: string, base: Base, t2: T2Layer): PlanLine[] {
  const cells = [...base.cells.map((c) => c.cell), ...t2.added];
  return Array.from({ length: T2_RUNS }, (_, k) => k + 1).flatMap((run) => {
    const blocks: PlanLine[][] = [
      ...(run <= PAIR_RUNS ? cells.map((cell) => pair(seed, cell, run)) : []),
      ...Object.entries(t2.picked).flatMap(([subject, l]) => (subject === B4 && run <= PAIR_RUNS ? [] : l.map((cell) => [{ subject, cell, run, of: T2_RUNS }]))),
    ];
    return shuffled(blocks, (b) => `${b.length}|${b.length === 1 ? b[0].subject : ''}|${b[0].cell}`, seed, 'order', String(run)).flat();
  });
}

/** Only what T2 needs: the implementations' runs and CG's and B4's runs on the same cells, in the order of the whole plan. */
export function onlyT2(all: PlanLine[], t2: T2Layer): PlanLine[] { const cells = new Set(Object.values(t2.picked).flat()); return all.filter((l) => cells.has(l.cell)); }

/** Per implementation (B4 is T2's sixth): its lab cells with >= 2 wrong runs, or, if it has none, with >= 1. Never looks at CG. */
export function wrongCells(lab: V[], eligible: string[]): Record<string, string[]> {
  return Object.fromEntries([B4, ...eligible.filter((a) => a !== B4)].map((arm) => {
    const n = new Map<string, number>(); for (const v of lab) if (v.subject === arm && WRONG.has(v.verdict)) n.set(v.cell, (n.get(v.cell) ?? 0) + 1);
    const from = (k: number) => [...n].filter(([, x]) => x >= k).map(([c]) => c); return [arm, from(2).length ? from(2) : from(1)];
  }));
}

if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const a = process.argv.slice(2); const get = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  const base = basePlan(); const put = (l: PlanLine[]) => process.stdout.write(l.map((x) => JSON.stringify(x) + '\n').join(''));
  const say = (s: string) => process.stderr.write(s + '\n');
  if (a[0] === 'base') { put(base.runs); say(`base: ${base.cells.length} cells, ${base.runs.length} runs, seed ${DEVNET_SEED}; pool of never-reached cells: ${base.pool.join(', ')}; strata W ${base.strata.W}, R ${base.strata.R}`); for (const t of ['never', 'W', 'R', 'scenes']) say(`  ${t}: ${base.cells.filter((c) => c.tier === t).map((c) => c.cell).join(', ')}`); }
  else if ((a[0] === 'full' || a[0] === 't2') && get('--lab') && get('--eligible')) {
    const lab = get('--lab')!.split(',').flatMap((d) => readFileSync(path.join(d, 'verdicts.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as V));
    const t2 = t2Plan(DEVNET_SEED, base, wrongCells(lab, JSON.parse(readFileSync(get('--eligible')!, 'utf8')).eligible)); const whole = order(DEVNET_SEED, base, t2), all = a[0] === 't2' ? onlyT2(whole, t2) : whole; put(all);
    say(`${a[0]}: ${all.length} runs (whole plan ${whole.length}, base ${base.runs.length}, T2 cells added ${t2.added.join(', ') || 'none'})`); for (const [arm, l] of Object.entries(t2.picked)) say(`  T2 ${arm}: ${l.join(', ') || 'none'}${t2.leftOut[arm].length ? `; wrong in the lab but not runnable on devnet: ${t2.leftOut[arm].join(', ')}` : ''}`);
  } else { console.error('devnet-plan: base | (full | t2) --lab DIR[,DIR] --eligible FILE'); process.exitCode = 4; }
}
