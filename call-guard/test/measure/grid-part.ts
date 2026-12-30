// One part of one set of the grid (test/stress/grid.ts), each cell once, counted out of its log.      node test/measure/grid-part.ts G1 1/12 [--sample 20]
// The log has a line per cell and lies in MEASURE_WORK (some 10 MB in all): here are its hash, what was red with its story, and how often a fault never came. A part that was stopped goes on.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const [set, part, ...more] = process.argv.slice(2), PKG = path.resolve(import.meta.dirname, '..', '..'), git = (...a: string[]) => spawnSync('git', a, { cwd: PKG, encoding: 'utf8' }).stdout, WORK = path.join(process.env.MEASURE_WORK ?? '/home/user/measure-work', 'grid');
// a log is of one code: the commit, and what is changed beside it
const state = createHash('sha256').update(git('rev-parse', 'HEAD') + git('diff', 'HEAD', '--', 'src', 'start', 'portable', 'vault', 'support', 'test/stress')).digest('hex').slice(0, 10), log = path.join(WORK, `${state}-${set}-${part.replace('/', 'of')}${more.length ? '-some' : ''}.jsonl`); mkdirSync(WORK, { recursive: true });
const p = spawnSync(process.execPath, ['--max-semi-space-size=64', 'test/stress/grid.ts', '--set', set, '--part', part, '--log', log, ...more], { cwd: PKG, encoding: 'utf8', maxBuffer: 1 << 28 }), head = /^G\d+: (\d+) cells(?:, (\d+) of them here)?;.*$/m.exec(p.stdout ?? ''); if (!head || ![0, 1].includes(p.status ?? -1) || !existsSync(log)) { console.log(p.stdout, p.stderr); throw new Error(`grid.ts ended with ${p.status ?? p.signal}`); }
interface Line { cell: string; outcome: string; class?: string; said?: string[]; reached: boolean; missing?: string[]; story?: unknown }
const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Line), red = lines.filter((l) => l.outcome === 'red'), of = (c: string) => red.filter((l) => l.class === c).length, not = lines.filter((l) => !l.reached), here = Number(head[2] ?? head[1]);
if (new Set(lines.map((l) => l.cell)).size !== lines.length || lines.length !== here) throw new Error(`${lines.length} lines for ${here} cells`);
for (const l of red) console.log(`RED ${l.cell} [${l.class}]: ${l.said?.[0]}\n    ${JSON.stringify(l.story)}`); const why = new Map<string, number>(); for (const l of not) { const k = l.missing?.join(' + ') ?? ''; why.set(k, (why.get(k) ?? 0) + 1); }
console.log(`${head[0].slice(0, 600)}\nnot reached: ${[...why].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}\nLOG ${createHash('sha256').update(readFileSync(log)).digest('hex')} ${path.basename(log)}`);
console.log(`= ${JSON.stringify({ [`cells${set}`]: Number(head[1]), told: lines.length, red: red.length, lost: of('lost'), double: of('double'), falseSentence: of('false sentence'), deadEnd: of('dead end'), notReached: not.length, needless: lines.filter((l) => l.outcome === 'needless').length })}`);
