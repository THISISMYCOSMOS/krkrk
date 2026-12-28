// Criterion 16, the machine eye: two situations of the table on top of each other, drawn with seeds that nobody knew before the freeze (out of the commit).   node test/measure/c16.ts [--part 1/3] [--smoke]
// No devnet, one process each, beside anything. The rounds of the three eyes, the planted copies and the finders are other sessions' (docs/status/MEASURE.md).
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { PKG, measure, num } from './lib.ts';
const HEAD = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: PKG, encoding: 'utf8' }).stdout.trim(), seed = (i: number) => parseInt(createHash('sha256').update(`${HEAD} pairs ${i}`).digest('hex').slice(0, 7), 16);
await measure(16, 'test/measure/c16.ts', [{ run: 'machine-eye', scripts: ['test/measure/pairs.ts'], zero: 'blocking', with: () => ({ seed: `${seed(0)} and 21 more (the last two on the start path of Node), sha256("<commit> pairs <n>")` }),
  steps: (smoke) => Array.from({ length: smoke ? 1 : 22 }, (_, i) => ({ id: `seed-${i}`, cmd: ['node', 'test/measure/pairs.ts', '--stories', smoke ? '100' : i < 20 ? '1500' : '600', '--seed', String(seed(i)), ...(i < 20 ? [] : ['--node'])], minutes: 30, read: (out: string) => { const red = [...out.matchAll(/^RED .*$/gm)].map((m) => m[0]); return { counts: { stories: num(/^pairs(?: \(Node\))?: (\d+) stories/m, out), blocking: red.length }, ...(red.length ? { red: `${red.length}: ${red[0].slice(0, 260)}` } : {}) }; } })),
  sum: (rows) => ({ pairs: new Set(rows.flatMap((r) => [...(/^PAIRS (.*)$/m.exec(r.out)?.[1] ?? '').matchAll(/(\S+)=\d+/g)].map((m) => m[1]))).size }) }]);
