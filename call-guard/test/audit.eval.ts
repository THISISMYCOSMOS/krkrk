// FINAL-PLAN ⑥ A1 / A2 / A4 for `call-guard audit`. Reads only; never installs or runs the scanned code.
//   node test/audit.eval.ts <dir with the 12 DAPP-SCAN repos at their pinned commits> [example-counter dir]
// Writes test/logs/audit-A1.txt, audit-A2.txt, audit-A4.txt and audit-runs.txt.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { audit, type AuditReport } from '../audit/scan.ts';
import { formatText } from '../audit/cli.ts';

const here = path.dirname(new URL(import.meta.url).pathname);
const logs = path.join(here, 'logs');
const reposDir = process.argv[2];
if (!reposDir) { console.error('usage: node test/audit.eval.ts <repos dir> [example-counter dir]'); process.exit(2); }
const PINS: Record<string, string> = {
  sereno: '630fcba', 'midnight-passport-sdk': '9435319', 'capacity-exchange': '9876662', 'example-bboard': '28b5603',
  'example-counter': '273f083', blindcartel: 'b708d86', 'midnight-sealed-bid-marketplace': 'b6b56d2', sotto: '42dde8e',
  'midnight-seabattle': '77d7b15', 'midnight-sea-battle-hackathon': '3fb6e41', shadowvault: 'a021cc9', 'zip-midnight-mlh-202605-hack': 'fb284f9',
};
const head = (d: string) => { try { return execFileSync('git', ['-C', d, 'rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return '?'; } };
const stamp = `${new Date().toISOString()} node ${process.version}`;

// A4: all 12 in one timed pass.
const reports: Record<string, AuditReport> = {};
const pinLines: string[] = [];
const t0 = performance.now();
for (const repo of Object.keys(PINS)) {
  const d = path.join(reposDir, repo);
  reports[repo] = audit(d);
}
const totalMs = performance.now() - t0;
for (const repo of Object.keys(PINS)) {
  const h = head(path.join(reposDir, repo));
  pinLines.push(`${repo} pinned ${PINS[repo]} checked-out ${h} ${h === PINS[repo] ? 'ok' : 'MISMATCH'}`);
}
const a4 = [
  `# A4: audit over all 12 DAPP-SCAN repos in one pass (limit 60 s). ${stamp}`,
  ...pinLines,
  '',
  ...Object.entries(reports).map(([r, x]) => `${r}: files ${x.filesScanned}, skipped ${x.skipped.length}, places ${x.findings.filter((f) => !f.info).length}, notes ${x.findings.filter((f) => f.info).length}, ${x.ms.toFixed(0)} ms`),
  '',
  `total ${(totalMs / 1000).toFixed(2)} s for ${Object.keys(reports).length} repos, files ${Object.values(reports).reduce((a, x) => a + x.filesScanned, 0)}, skipped ${Object.values(reports).reduce((a, x) => a + x.skipped.length, 0)}`,
  `A4 ${totalMs < 60_000 && pinLines.every((l) => l.endsWith('ok')) ? 'PASS' : 'FAIL'}`,
];
writeFileSync(path.join(logs, 'audit-A4.txt'), a4.join('\n') + '\n');
writeFileSync(path.join(logs, 'audit-runs.txt'), `# full audit output for each of the 12 repos. ${stamp}\n\n` + Object.values(reports).map((x) => formatText(x, true)).join('\n\n' + '='.repeat(80) + '\n\n') + '\n');

// A1: target lines (A·B·H rows) found in the same file by an A·B·H rule.
const ranges = (s: string) => s.split(',').map((p) => { const [a, b] = p.split('-').map(Number); return [a, b ?? a] as const; });
const targets = readFileSync(path.join(logs, 'audit-targets.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => {
  const [repo, file, lines, cats, kind] = l.split('\t');
  return { repo, file, lines, cats, kind };
});
const a1: string[] = [`# A1: DAPP-SCAN A·B·H target lines found by an A·B·H rule in the same file. ${stamp}`, '# file = same file (the A1 criterion); line = a finding inside the cited range ±3 (stricter, for information)', ''];
let gapN = 0, gapFile = 0, gapLine = 0, posFile = 0, posLine = 0;
for (const t of targets) {
  const r = reports[t.repo];
  const inFile = r.findings.filter((f) => f.file === t.file && ['A', 'B', 'H'].includes(f.category) && (t.kind === 'positive' ? true : !f.info));
  const inLine = inFile.filter((f) => ranges(t.lines).some(([a, b]) => f.line >= a - 3 && f.line <= b + 3));
  if (t.kind === 'gap') { gapN++; if (inFile.length) gapFile++; if (inLine.length) gapLine++; } else { if (inFile.length) posFile++; if (inLine.length) posLine++; }
  a1.push(`${inFile.length ? 'FOUND' : 'MISSED'} file / ${inLine.length ? 'FOUND' : 'MISSED'} line  [${t.kind}] ${t.repo} ${t.file}:${t.lines} (${t.cats})`);
  for (const f of inFile) a1.push(`    ${f.file}:${f.line} ${f.rule}${f.info ? ' (note)' : ''}`);
}
const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`;
const all = targets.length, allFile = gapFile + posFile, allLine = gapLine + posLine;
a1.push('', `all targets ${all}: same file ${allFile}/${all} (${pct(allFile, all)}), within range ${allLine}/${all} (${pct(allLine, all)})`);
a1.push(`  gap targets ${gapN}: same file ${gapFile}/${gapN}, within range ${gapLine}/${gapN}`);
a1.push(`  positive targets (tab lock present, found as a note): same file ${posFile}/${all - gapN}, within range ${posLine}/${all - gapN}`);
a1.push(`A1 ${allFile / all >= 0.8 ? 'PASS' : 'FAIL'} (needs >= 80% of all ${all} in the same file)`);
writeFileSync(path.join(logs, 'audit-A1.txt'), a1.join('\n') + '\n');

// A2: zero A·B places on three controls.
const counterDir = process.argv[3] ?? path.join(reposDir, 'example-counter');
const controls: [string, string][] = [
  ['call-guard voting DApp in the browser (test/browser-devnet; test/voting is not fetched in this worktree)', path.join(here, 'browser-devnet')],
  ['example-counter CLI @273f083 (counter-cli)', path.join(counterDir, 'counter-cli')],
  ['contract with no private state (audit/fixtures/no-private-state)', path.join(here, '..', 'audit', 'fixtures', 'no-private-state')],
];
if (existsSync(path.join(here, 'voting'))) controls.unshift(['call-guard voting DApp (test/voting)', path.join(here, 'voting')]);
const a2: string[] = [`# A2: A·B places on the controls must be 0. ${stamp}`, ''];
let a2ok = true;
for (const [name, dir] of controls) {
  const r = audit(dir);
  const ab = r.findings.filter((f) => !f.info && (f.category === 'A' || f.category === 'B'));
  if (ab.length) a2ok = false;
  a2.push(`## ${name}: A·B ${ab.length}, other places ${r.findings.filter((f) => !f.info).length - ab.length}, verdict ${r.notNeeded ? '필요 없음 (docs/WHEN-NOT.md)' : 'private state on device'}`);
  a2.push(formatText(r, true).split('\n').map((l) => '    ' + l).join('\n').replace(r.root, r.root.startsWith(path.resolve(here, '..')) ? path.relative(path.resolve(here, '..'), r.root) : r.root), '');
}
a2.push(`A2 ${a2ok ? 'PASS' : 'FAIL'}`);
writeFileSync(path.join(logs, 'audit-A2.txt'), a2.join('\n') + '\n');
console.log([a1.slice(-3).join('\n'), a2.at(-1), a4.slice(-2).join('\n')].join('\n'));
