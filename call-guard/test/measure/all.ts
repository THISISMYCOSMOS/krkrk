// Everything of docs/status/MEASURE.md that a machine can measure, in lanes that do not get into each other's way.
//   node test/measure/all.ts [--smoke] [--list] [lane ...]        lanes: quiet, then wallet1 wallet2 wallet3 lace cpu1 cpu2 cpu3 at once, then random1 random2 random3, then last. Resumable: what is counted is not run again.
//   quiet     alone on the machine: criterion 2 is times                    wallet1-3 one test wallet each on the devnet of our own (19944), which they share
//   lace      criterion 6 (Lace's rows of 5 go last in wallet1: the test wallet that hands Lace its transactions is seed 1)
//   cpu1-3    no devnet: a third of the steps each                          random1-3 criterion 16's random stories: only when all of the grid is told and is 0
//   last      what reads what the others wrote, and what the rig of the evidence run wrote (criterion 7: it takes 10 to 15 hours of its own, docs/status/MEASURE.md)
// Each lane writes MEASURE_WORK/all-<lane>.log. A red step stops nothing. node test/measure/lace.ts down is yours to say, afterwards.
import { createWriteStream, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { PKG, WORK } from './lib.ts';
const args = process.argv.slice(2), smoke = args.includes('--smoke'), only = args.filter((a) => !a.startsWith('--')), part = (k: number) => ['--part', `${k}/3`];
const m = (n: string, ...a: string[]) => [`test/measure/c${n}.ts`, ...a, ...(smoke ? ['--smoke'] : [])];
const wallet = (k: number, more: string[][]) => [m('04', ...part(k)), m('05', 'feature:transfer', 'feature:steps', ...part(k)), ...more], cpu = (k: number, more: string[][]) => [...more, m('11', 'npm-test', ...part(k)), m('13', ...part(k)), m('16', 'grid', ...part(k)), m('11', 't3', ...part(k)), m('11', 'long-properties', ...part(k)), m('05', 'mutants', ...part(k)), m('11', 'mutants', ...part(k))];
const LANES: Record<string, { seed?: string; steps: string[][] }> = {
  quiet: { steps: [m('02')] },
  wallet1: { seed: '1', steps: wallet(1, [m('12', 'install'), ['test/measure/lace.ts', 'empty'], m('05', 'feature:wallet-window', 'feature:precheck')]) }, wallet2: { seed: '2', steps: wallet(2, []) }, wallet3: { seed: '3', steps: wallet(3, []) },
  lace: { steps: [m('06')] },
  cpu1: { steps: cpu(1, [m('01')]) }, cpu2: { steps: cpu(2, [m('03')]) }, cpu3: { steps: cpu(3, [m('12', 'upgrade')]) },
  random1: { steps: [m('16', 'random', ...part(1))] }, random2: { steps: [m('16', 'random', ...part(2))] }, random3: { steps: [m('16', 'random', ...part(3))] },
  last: { steps: [m('07'), m('11', 't3'), m('09'), ['test/measure/results.ts'], ['test/done.ts']] },
};
const say = (s: string) => console.log(`${new Date().toISOString().slice(11, 19)} ${s}`);
async function lane(name: string): Promise<void> {
  const { seed, steps } = LANES[name]; mkdirSync(WORK, { recursive: true }); const log = createWriteStream(path.join(WORK, `all-${name}.log`), { flags: 'a' });
  for (const s of steps) { if (args.includes('--list')) { console.log(`${name}: ${seed ? `SEED_NO=${seed} ` : ''}node ${s.join(' ')}`); continue; } const t = Date.now(), code = await new Promise((r) => { const p = spawn(process.execPath, s, { cwd: PKG, env: { ...process.env, ...(seed ? { SEED_NO: seed } : {}) }, stdio: ['ignore', 'pipe', 'pipe'] }); let tail = ''; for (const o of [p.stdout, p.stderr]) o.on('data', (d) => { log.write(d); tail = (tail + d).slice(-4_000); }); p.on('close', (c) => { for (const l of tail.split('\n').filter((x) => /^\d+ \S+: \d+ of|record written|NOT MET|^\s+red:|done:|\/16/.test(x))) say(`${name}   ${l.trim().slice(0, 220)}`); r(c); }); }); say(`${name} ${s.join(' ')}: exit ${code}, ${Math.round((Date.now() - t) / 6_000) / 10} min`); }
}
const bad = only.filter((l) => !LANES[l]); if (bad.length) throw new Error(`${bad}: one of ${Object.keys(LANES).join(' ')}`);
const go = (names: string[]) => Promise.all(names.filter((n) => !only.length || only.includes(n)).map(lane)); await go(['quiet']); const late = Object.keys(LANES).filter((n) => n.startsWith('random')); await go(Object.keys(LANES).filter((n) => !['quiet', 'last', ...late].includes(n))); await go(late); await go(['last']);
