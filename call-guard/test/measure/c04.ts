// Criterion 4: the two slow cells of T3's line (마), and the other 19, on the devnet: 21 cells, call-guard and the best of the others five times each, one after the
// other in one process. The best wall time is three processes, one per wallet:   node test/measure/c04.ts --part 1/3 | 2/3 | 3/3   [--smoke]
// Every cell pairs both arms back to back, so what else runs on the machine slows both. (The line is a difference: call-guard's median less the other's.)
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { PKG, measure, sh } from './lib.ts';
import { devnetSteps, home } from './t3-steps.ts';

/** "두 칸 모두 느렸던 원인이 측정으로 적혀 있음": a passage that names the cell, says what it waited for, and gives a measured time. */
export const causes = (): number => { const all = ['docs/INVARIANTS.md', 'docs/BENCHMARK.md', 'docs/LATE-DEFECTS.md', 'docs/DECISIONS.md'].flatMap((f) => { try { return readFileSync(path.join(PKG, f), 'utf8').split(/^#{2,3} /m); } catch { return []; } }); return ['S3.wallet-reject.reopen', 'S5.offline.backup-import'].filter((c) => all.some((s) => s.includes(c) && /측정/.test(s) && /원인|무엇을 기다렸나|까닭/.test(s) && /\d초/.test(s))).length; };
let lines: Record<string, number> = {}; const smoke = process.argv.includes('--smoke');
await measure(4, 'test/measure/c04.ts', [{ run: 't3-time', scripts: ['test/measure/t3-devnet.ts', 'test/measure/t3-lines.ts', 'test/measure/t3-steps.ts'], zero: 'newlyOver', steps: devnetSteps, sum: () => lines, with: async () => ({ tgz: (await home(smoke)).sha }) }], async () => {
  const { dir } = await home(smoke), { out } = await sh(['node', 'test/measure/t3-lines.ts', dir, '--no-lab'], { quiet: true }), m = /^= (\{.*\})$/m.exec(out); if (!m) throw new Error(out); console.log(out);
  const { perCell, refuseOverMs, importOverMs, otherCells, newlyOver } = JSON.parse(m[1]); lines = { perCell, refuseOverMs, importOverMs, otherCells, newlyOver, causesWritten: causes() };
});
