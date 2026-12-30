// Criterion 16 (and 13), the machine: every cell of the grid once, and when that is 0, 30,000 random stories once, with seeds that nobody knew before the freeze (out of the commit).
//   node test/measure/c16.ts [grid|random] [--part 1/3] [--smoke]        no devnet, one process each, beside anything
// random: the start path in a browser. The 1,200 stories of Node that this criterion had before go on beside them (test/measure/pairs.ts --node): the grid has no Node.
// The rounds of the three eyes, the planted copies and the finders are other sessions' (docs/status/MEASURE.md).
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { measured, Where } from '../done.ts';
import { PKG, measure, num, type Counts, type Step } from './lib.ts';
const HEAD = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: PKG, encoding: 'utf8' }).stdout.trim(), seed = (what: string) => parseInt(createHash('sha256').update(`${HEAD} ${what}`).digest('hex').slice(0, 7), 16);
/** Every set of the grid, in parts of about 400 cells: a process that has told some thousands is slow and holds gigabytes. */
const SETS = { G1: 29, G2: 11, G3: 35, G4: 26, G5: 20, G6: 8, G7: 15, G8: 9, G9: 15, G10: 4, G11: 4 } as const;
const grid = (smoke: boolean): Step[] => Object.entries(SETS).flatMap(([set, n]) => Array.from({ length: smoke ? 1 : n }, (_, i) => ({ id: `${set} ${i + 1}/${n}`, cmd: ['node', 'test/measure/grid-part.ts', set, `${i + 1}/${n}`, ...(smoke ? ['--sample', '40'] : [])], minutes: 90,
  read: (out: string) => { const m = /^= (\{.*\})$/m.exec(out); if (!m) throw new Error(`it did not come to its end: ${out.trim().split('\n').at(-1)?.slice(0, 200)}`); const counts = JSON.parse(m[1]) as Counts, red = [...out.matchAll(/^RED .*$/gm)].map((x) => x[0]); return { counts, ...(red.length ? { red: `${red.length}: ${red[0].slice(0, 260)}` } : {}) }; } })));
const reds = (out: string) => { const red = [...out.matchAll(/^RED .*$/gm)].map((m) => m[0]); return { blocking: red.length, more: red.length ? { red: `${red.length}: ${red[0].slice(0, 260)}` } : {} }; };
const random = (smoke: boolean): Step[] => { const early = () => (smoke || measured(new Where(PKG), ['16:grid']) ? undefined : 'the grid comes first, and has to be 0'); return [
  ...Array.from({ length: smoke ? 1 : 30 }, (_, i): Step => ({ id: `random-${i}`, cmd: ['node', '--max-semi-space-size=64', 'test/stress/chaos.ts', '--stories', smoke ? '30' : '1000', '--seed', String(seed(`random ${i}`)), '--strict'], minutes: 120, early, read: (out) => { const { blocking, more } = reds(out); return { counts: { stories: num(/^chaos(?: \(Node\))?: (\d+) stories/m, out), blocking }, ...more }; } })),
  ...Array.from({ length: smoke ? 1 : 2 }, (_, i): Step => ({ id: `node-${i}`, cmd: ['node', 'test/measure/pairs.ts', '--stories', smoke ? '20' : '600', '--seed', String(seed(`node ${i}`)), '--node'], minutes: 60, early, read: (out) => { const { blocking, more } = reds(out); return { counts: { nodeStories: num(/^pairs(?: \(Node\))?: (\d+) stories/m, out), blocking }, ...more }; } }))]; };
await measure(16, 'test/measure/c16.ts', [
  { run: 'grid', scripts: ['test/measure/grid-part.ts', 'test/stress/grid.ts'], zero: 'red', steps: grid, join: Object.fromEntries(Object.keys(SETS).map((s) => [`cells${s}`, 'same' as const])),
    sum: (rows) => { const add = (k: string) => rows.reduce((a, r) => a + (r.counts[k] ?? 0), 0), sets = Object.keys(SETS).map((s) => rows.find((r) => r.counts[`cells${s}`] !== undefined)?.counts[`cells${s}`] ?? NaN); return { sets: sets.filter((n) => n > 0).length, cells: sets.reduce((a, n) => a + n, 0), notReachedPct: Math.round((1000 * add('notReached')) / add('told')) / 10 }; } },
  { run: 'random', scripts: ['test/stress/chaos.ts', 'test/measure/pairs.ts'], zero: 'blocking', steps: random, with: () => ({ seed: `${seed('random 0')} and 29 more, sha256("<commit> random <n>"); Node ${seed('node 0')} and ${seed('node 1')}` }) }]);
