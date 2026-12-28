// Where the parts of T3 for 0.2.0 are, and the steps that criteria 4 (devnet) and 11 (lab, and the lines over all of it) are made of. One package: test/measure/pin.ts.
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pin } from './pin.ts';
import { DEVNET_ENV, PKG, WORK, type Step } from './lib.ts';
import { PLAN } from './t3-plan.ts';
import { expand, readGrid } from '../../lab/bench/spec.ts';
import { SCENES } from '../../lab/t3/sources.ts';

export const CELLS = [...new Set(readFileSync(PLAN, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).cell as string))];
/** The folder is named after the package's hash: what another package did is never read for this one. */
export const home = async (smoke: boolean) => { const p = await pin(); return { ...p, dir: path.join(smoke ? path.join(WORK, 'smoke') : path.join(PKG, 'test/logs/measure'), `t3-${p.sha.slice(0, 8)}`) }; };
const lines = (f: string): any[] => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

/** Three wallets, three steps at a time (--part 1/3 ...): the seed is the step's place in the list modulo 3, so that no two of them use one wallet. */
export async function devnetSteps(smoke: boolean): Promise<Step[]> {
  const { dir, dist } = await home(smoke), few = smoke ? ['S3.wallet-reject.reopen', 'S5.offline.backup-import'] : CELLS;
  return few.map((cell, i) => ({ id: cell, minutes: smoke ? 15 : 60, cmd: ['node', 'test/measure/t3-devnet.ts', '--cell', cell, '--out', path.join(dir, 'devnet', cell), ...(smoke ? ['--runs', '1'] : [])],
    env: { ...DEVNET_ENV, CG_020_DIST: dist, T3_WORK: path.join(WORK, `t3-${process.env.MEASURE_DEVNET === 'shared' ? 's' : 'o'}-${(i % 3) + 1}`), T3_APP: process.env.T3_APP ?? '/home/user/t3-work/apps/counter/dist', T3_SEED_NO: String((i % 3) + 1) }, read: (out) => {
      const m = /^= (\{.*\})$/m.exec(out); if (!m) throw new Error('it did not come to its end'); const { runs, voids } = JSON.parse(m[1]) as Record<string, number>;
      const bad = [...out.matchAll(/^verdict cg-start-020 (\S+ #\d+) (\S+) interventions (\d+)/gm)].filter((x) => x[2] !== 'ok').map((x) => `${x[1]} ${x[2]}`);
      return { counts: { lines: runs, warmupVoids: voids, wrongRuns: bad.length } }; } }));
}
/** The lab layer: this package only. The other arms' 13,200 runs are those of test/logs/gate3-T3-R3 (docs/gate3/T3-RESULT-R4-LAB.md did the same): their code and the judge are as they were. */
export async function labSteps(smoke: boolean): Promise<Step[]> {
  const { dir, dist } = await home(smoke), grid = expand(readGrid()).cells.map((c) => c.key), n = smoke ? 3 : 10, runs = smoke ? '1' : '10', scenes = SCENES.map((s) => s.key), common = ['--subject-module', 'lab/subjects/t3/index-020.ts', '--subjects', 'cg-start-020'];
  const read = (out: string, exit: number, want: number, d: string) => { const v = lines(path.join(d, 'verdicts.jsonl')); if (v.length !== want) throw new Error(`${v.length} runs instead of ${want} (exit ${exit})`); return { counts: { labRuns: v.length, labWrong: v.filter((x) => x.verdict !== 'ok').length } }; };
  const chunk = (keys: string[], each: number) => Array.from({ length: Math.ceil(keys.length / each) }, (_, i) => keys.slice(i * each, (i + 1) * each)), one = (id: string, cmd: string[], count: number): Step => { const d = path.join(dir, id.replace(' ', '-')); return { id, cmd: [...cmd, ...common, '--runs', runs, '--out', d], env: { CG_020_DIST: dist }, minutes: 45, read: (out, exit) => read(out, exit, count * Number(runs), d) }; };
  return [...chunk(smoke ? grid.slice(0, n) : grid, 12).map((k, i) => one(`grid ${i + 1}`, ['node', 'lab/cli.ts', 'lab', '--bench', '--bench-cells', k.join(',')], k.length)), ...chunk(smoke ? ['BS4', 'CS3'] : scenes, 4).map((k, i) => one(`scenes ${i + 1}`, ['node', 'lab/t3/sources.ts', '--scenes', k.join(',')], k.length))];
}
export const clean = (dir: string) => rmSync(dir, { recursive: true, force: true });
