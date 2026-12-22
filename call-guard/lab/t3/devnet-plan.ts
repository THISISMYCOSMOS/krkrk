// T3 devnet plan: which cells run on the devnet and in what order (the run stops at a time limit; the order decides
// what fits, so it is fixed here before any devnet run is judged).
//   tier A  the cells where the lab shows CG's next call structurally later than B4's (the lab's time is not judged,
//           BENCH.md 8.13: only devnet decides G3+나): runs 1..5 (control-side CS3: 1..3), CG and B4 only;
//   tier B  grid cells, stratified: W = a cell where any arm was wrong (wrong verdict or stuck) in the lab, R = the
//           rest; each stratum in a seeded order (sha256(seed|cell)), taken W, R, W, R, …; per cell run 1 (paired with
//           lab run 1: same cut point) for cg-rc2, obr, plain-sdk, journal-c (journal-c+lock = journal-c in every lab
//           cell, not repeated on devnet);
//   tier C  the counter-shaped scene sources (control-side CS1 CS2 CS4, upstream S1 S5), run 1, the same four arms,
//           one every 4 tier-B cells.
// DEVNET_SEED f58ce204015e974bda12caeaf8bf3791 (crypto.randomBytes(16), 2026-12-22T00:36:30Z, after the lab grid and
// before any devnet cell run).
//   node lab/t3/devnet-plan.ts --lab-grid DIR > plan.jsonl
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

export const DEVNET_SEED = 'f58ce204015e974bda12caeaf8bf3791';
const FOUR = ['cg-rc2', 'obr', 'plain-sdk', 'journal-c'];
const order = (cells: string[]) => [...cells].sort((a, b) => createHash('sha256').update(`${DEVNET_SEED}|${a}`).digest('hex').localeCompare(createHash('sha256').update(`${DEVNET_SEED}|${b}`).digest('hex')));

export function devnetPlan(labGridDir: string) {
  const v = readFileSync(path.join(labGridDir, 'verdicts.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const wrongCell = new Set(v.filter((r) => ['lost', 'double', 'wrong-verdict', 'stuck'].includes(r.verdict)).map((r) => r.cell));
  const all = [...new Set(v.map((r) => r.cell))];
  const A: [string, number, string][] = [['S3.refresh.backup-import', 5, 'grid'], ['S3.offline.backup-import', 5, 'grid'], ['CS3', 3, 'control-side']];
  const inA = new Set(A.map((a) => a[0]));
  const W = order(all.filter((c) => wrongCell.has(c) && !inA.has(c))), R = order(all.filter((c) => !wrongCell.has(c) && !inA.has(c)));
  const C = ['CS1', 'CS2', 'CS4', 'S1', 'S5'];
  const out: any[] = [];
  for (const [cell, n] of A) for (let run = 1; run <= n; run++) for (const subject of ['cg-rc2', 'obr']) out.push({ tier: 'A', subject, cell, run, of: n });
  const B: string[] = []; for (let i = 0; i < Math.max(W.length, R.length); i++) { if (W[i]) B.push(W[i]); if (R[i]) B.push(R[i]); }
  let c = 0;
  B.forEach((cell, i) => {
    for (const subject of FOUR) out.push({ tier: 'B', stratum: wrongCell.has(cell) ? 'W' : 'R', subject, cell, run: 1, of: 1 });
    if (i % 4 === 3 && c < C.length) { const s = C[c++]; for (const subject of FOUR) out.push({ tier: 'C', subject, cell: s, run: 1, of: 1 }); }
  });
  return { out, W: W.length, R: R.length };
}

if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const i = process.argv.indexOf('--lab-grid');
  const r = devnetPlan(process.argv[i + 1]);
  process.stdout.write(r.out.map((x) => JSON.stringify(x)).join('\n') + '\n');
  process.stderr.write(`plan: ${r.out.length} runs; strata W ${r.W}, R ${r.R}\n`);
}
