// LAB4 bench grid summary (docs/gate3/BENCH.md): merge the runs.jsonl of parallel `lab --bench` processes, judge them with
// the sealed checker (lab/judge/check.ts, runs.jsonl alone), and write the headline table per subject.
//   node test/lab/gate3-bench.ts --out test/logs/gate3-bench-fake --summary test/logs/gate3-bench-fake-summary.txt <runs.jsonl ...>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { check, wilson, WRONG, VOID, type RunVerdict, type CellVerdict } from '../../lab/judge/check.ts';

const a = process.argv.slice(2); const files: string[] = []; let out = 'test/logs/gate3-bench-fake'; let sum = 'test/logs/gate3-bench-fake-summary.txt'; const notes: string[] = [];
for (let i = 0; i < a.length; i++) { if (a[i] === '--out') out = a[++i]; else if (a[i] === '--summary') sum = a[++i]; else if (a[i] === '--note') notes.push(a[++i]); else files.push(a[i]); }
mkdirSync(out, { recursive: true });
const merged = path.join(out, 'runs.jsonl');
const text = files.map((f) => readFileSync(f, 'utf8').trim()).filter(Boolean).join('\n') + '\n';
writeFileSync(merged, text);
const r = check([merged], { out, quiet: true });
const L: string[] = [];
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const med = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((p, q) => p - q); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
L.push(`# LAB4 bench grid, fake chain @block (docs/gate3/BENCH.md bench/1, seed in BENCH.md 3), ${new Date().toISOString()}`);
for (const n of notes) L.push(`# ${n}`);
L.push(`# ${r.runs.length} runs, ${r.cells.length} subject-cells; judged by lab/judge/check.ts from ${path.basename(merged)} alone; red runs ${r.red}`);
L.push('# 틀림 = lost + double + wrong-verdict (BENCH.md 5). in-caps = the cell needs only what the subject claims (caps). time = chain ms from the cut to the next call ok (lab clock, BENCH.md 8.13).');
L.push('');
const subs = [...new Set(r.cells.map((c) => c.subject))];
L.push(`${'subject'.padEnd(22)}${'cells'.padEnd(6)}${'wrong'.padEnd(6)}${'stuck'.padEnd(6)}${'open'.padEnd(5)}${'ok'.padEnd(5)}| ${'in-caps cells/wrong/stuck'.padEnd(26)}| ${'runs'.padEnd(6)}${'틀림'.padEnd(6)}${'rate [95% CI]'.padEnd(24)}| ${'time median'.padEnd(12)}${'cells med>60s'.padEnd(14)}${'interv.'.padEnd(8)}red`);
for (const s of subs) {
  const cs = r.cells.filter((c) => c.subject === s); const ic = cs.filter((c) => c.inCaps);
  const rs = r.runs.filter((x) => x.subject === s && !VOID.has(x.verdict)); const k = rs.filter((x) => WRONG.has(x.verdict)).length; const [lo, hi] = wilson(k, rs.length);
  const n = (st: string, l: CellVerdict[]) => l.filter((c) => c.status === st).length;
  const times = rs.filter((x) => !x.cell.startsWith('N.')).map((x) => x.nextChainMs).filter((x): x is number => typeof x === 'number');
  const slow = cs.filter((c) => !c.cell.startsWith('N.') && (c.nextChainMsMedian ?? 0) > 60_000).length;
  L.push(`${s.padEnd(22)}${String(cs.length).padEnd(6)}${String(n('wrong', cs)).padEnd(6)}${String(n('stuck', cs)).padEnd(6)}${String(n('open', cs)).padEnd(5)}${String(n('ok', cs)).padEnd(5)}| ${`${ic.length}/${n('wrong', ic)}/${n('stuck', ic)}`.padEnd(26)}| ${String(rs.length).padEnd(6)}${String(k).padEnd(6)}${`${pct(rs.length ? k / rs.length : 0)} [${pct(lo)}, ${pct(hi)}]`.padEnd(24)}| ${`${((med(times) ?? 0) / 1000).toFixed(0)} s`.padEnd(12)}${String(slow).padEnd(14)}${String(rs.reduce((p, x) => p + x.interventions, 0)).padEnd(8)}${cs.reduce((p, c) => p + c.red, 0)}`);
}
// where the wrong cells are, per subject: by follow action and by cut kind
L.push('', '## wrong cells by follow action / cut kind (cells with a 틀림 run)');
const by = (c: CellVerdict, i: number) => c.cell.split('.')[i];
for (const s of subs) {
  const w = r.cells.filter((c) => c.subject === s && c.status === 'wrong');
  const f = (i: number) => { const m = new Map<string, number>(); for (const c of w) m.set(by(c, i), (m.get(by(c, i)) ?? 0) + 1); return [...m].map(([k, v]) => `${k} ${v}`).join(', ') || '-'; };
  L.push(`${s.padEnd(22)}follow: ${f(2).padEnd(60)} cut: ${f(1)}`);
}
// journal-c (the strong hand-written control) against call-guard: where the counts differ, and where the time differs
const pair = (x: string, y: string) => {
  if (!subs.includes(x) || !subs.includes(y)) return;
  L.push('', `## ${x} vs ${y}, cell by cell`);
  const cx = new Map(r.cells.filter((c) => c.subject === x).map((c) => [c.cell, c])); const cy = new Map(r.cells.filter((c) => c.subject === y).map((c) => [c.cell, c]));
  const diff = [...cx.keys()].filter((k) => cy.has(k) && cx.get(k)!.status !== cy.get(k)!.status);
  L.push(`status differs in ${diff.length} cells${diff.length ? `: ${diff.slice(0, 20).map((k) => `${k} (${cx.get(k)!.status}/${cy.get(k)!.status})`).join(', ')}` : ''}`);
  const slow = [...cx.keys()].filter((k) => cy.has(k) && (cx.get(k)!.nextChainMsMedian ?? 0) > 60_000 && (cy.get(k)!.nextChainMsMedian ?? 0) <= 60_000);
  L.push(`next call > 60 s (median) for ${x} but not ${y}: ${slow.length} cells${slow.length ? `: ${slow.slice(0, 20).map((k) => `${k} ${((cx.get(k)!.nextChainMsMedian ?? 0) / 1000).toFixed(0)}/${((cy.get(k)!.nextChainMsMedian ?? 0) / 1000).toFixed(0)} s`).join(', ')}` : ''}`);
  const slow2 = [...cy.keys()].filter((k) => cx.has(k) && (cy.get(k)!.nextChainMsMedian ?? 0) > 60_000 && (cx.get(k)!.nextChainMsMedian ?? 0) <= 60_000);
  L.push(`next call > 60 s (median) for ${y} but not ${x}: ${slow2.length} cells${slow2.length ? `: ${slow2.slice(0, 20).map((k) => `${k} ${((cy.get(k)!.nextChainMsMedian ?? 0) / 1000).toFixed(0)}/${((cx.get(k)!.nextChainMsMedian ?? 0) / 1000).toFixed(0)} s`).join(', ')}` : ''}`);
};
pair('journal-c', 'call-guard'); pair('call-guard', 'vault-guard-portable');
// the void runs and what they are
const voids = r.runs.filter((x: RunVerdict) => VOID.has(x.verdict));
L.push('', `## void runs (not counted): ${voids.length}${voids.length ? ` — ${[...new Set(voids.map((x) => `${x.id} ${x.verdict}`))].slice(0, 20).join('; ')}` : ''}`);
L.push('', '## checker summary (per source, per subject)', r.text.trim());
writeFileSync(sum, L.join('\n') + '\n');
console.log(L.slice(0, 16).join('\n'));
