// T3 analysis (COMPLETION-CRITERIA-V2 G3, G3+가–마): reads ONLY the sealed checker's outputs (verdicts.jsonl of each layer)
// and the run records' cut fields (which cells are interruption cells), and applies the pre-registered pass line literally:
//   better cell (vs an arm X): X wrong in >= 80 % of its counted runs AND CG wrong in 0, where wrong = a wrong verdict
//     (lost, double, wrong-verdict) OR stuck ("틀림은 틀린 판정이나 잠김이에요"); surveyed cells are not counted as better;
//   worse cell: CG has more wrong (rate), or more human interventions (rate of runs with one), or — interruption cells,
//     devnet only (BENCH.md 8.13) — a longer median time from the cut to the next successful call than X;
//   pass: better >= 3 with >= 1 from grid / others / control-side, and worse = 0 (vs B4 = obr).
// Effect sizes per arm and source: wrong cells / cells, pooled wrong rate with a Wilson 95 % interval.
// Lab / devnet disagreement: per (arm, cell) run on both layers, wrong-or-not differs (also per paired run).
//   node lab/t3/analyze.ts --lab DIR[,DIR] --devnet DIR[,DIR] --out FILE.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { wilson } from '../judge/check.ts';
import { SCENES } from './sources.ts';

const WRONG = new Set(['lost', 'double', 'wrong-verdict']);
const VOID = new Set(['not-run', 'unverified', 'incomplete']);
export const CG = 'cg-rc2';
export const ARMS = ['obr', 'journal-c', 'journal-c+lock', 'plain-sdk'] as const;
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const lines = (f: string) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));

export interface Agg { source: string; cell: string; subject: string; n: number; voids: number; g3: number; narrow: number; stuck: number; lostDouble: number; wrongVerdict: number; intRuns: number; intSum: number; med: number | null; times: number[]; runs: Record<number, { g3: boolean; verdict: string; t: number | null }> }
export function isInterruption(source: string, cell: string) {
  if (source === 'grid') return !cell.startsWith('N.');
  const s = SCENES.find((x) => x.key === cell); return !!s && s.cut !== 'none';
}
export function aggregate(dirs: string[]): Map<string, Agg> {
  const m = new Map<string, Agg>();
  for (const d of dirs) {
    const f = path.join(d, 'verdicts.jsonl'); if (!existsSync(f)) continue;
    for (const v of lines(f)) {
      const k = `${v.source}|${v.cell}|${v.subject}`;
      let a = m.get(k); if (!a) m.set(k, (a = { source: v.source, cell: v.cell, subject: v.subject, n: 0, voids: 0, g3: 0, narrow: 0, stuck: 0, lostDouble: 0, wrongVerdict: 0, intRuns: 0, intSum: 0, med: null, times: [], runs: {} }));
      if (VOID.has(v.verdict)) { a.voids++; continue; }
      a.n++;
      const w = WRONG.has(v.verdict), st = v.verdict === 'stuck';
      if (w) a.narrow++; if (st) a.stuck++; if (w || st) a.g3++;
      if (v.verdict === 'lost' || v.verdict === 'double') a.lostDouble++; if (v.verdict === 'wrong-verdict') a.wrongVerdict++;
      if (v.interventions > 0) a.intRuns++; a.intSum += v.interventions;
      if (typeof v.nextChainMs === 'number') a.times.push(v.nextChainMs);
      a.runs[v.run] = { g3: w || st, verdict: v.verdict, t: typeof v.nextChainMs === 'number' ? v.nextChainMs : null };
    }
  }
  for (const a of m.values()) a.med = median(a.times);
  return m;
}
export interface Cmp { source: string; cell: string; vs: string; better: boolean; worse: string[]; cg: Agg; x: Agg; timeLonger: boolean | null }
export function compare(m: Map<string, Agg>, vs: string, layer: 'lab' | 'devnet'): Cmp[] {
  const out: Cmp[] = [];
  for (const a of m.values()) {
    if (a.subject !== CG) continue;
    const x = m.get(`${a.source}|${a.cell}|${vs}`); if (!x || !x.n || !a.n) continue;
    const better = a.source !== 'surveyed' && x.g3 / x.n >= 0.8 && a.g3 === 0;
    const worse: string[] = [];
    if (a.g3 / a.n > x.g3 / x.n) worse.push('wrong');
    if (a.intRuns / a.n > x.intRuns / x.n) worse.push('interventions');
    const inter = isInterruption(a.source, a.cell);
    const timeLonger = inter ? (a.med === null ? x.med !== null : x.med !== null && a.med > x.med) : null;
    if (layer === 'devnet' && timeLonger) worse.push('time');
    out.push({ source: a.source, cell: a.cell, vs, better, worse, cg: a, x, timeLonger });
  }
  return out.sort((p, q) => (p.source + p.cell).localeCompare(q.source + q.cell));
}
export function effect(m: Map<string, Agg>) {
  const by = new Map<string, Agg[]>();
  for (const a of m.values()) { const k = `${a.source}|${a.subject}`; let l = by.get(k); if (!l) by.set(k, (l = [])); l.push(a); }
  return [...by].map(([k, l]) => {
    const [source, subject] = k.split('|'); const n = l.reduce((s, a) => s + a.n, 0);
    const g3 = l.reduce((s, a) => s + a.g3, 0), narrow = l.reduce((s, a) => s + a.narrow, 0);
    return { source, subject, cells: l.length, wrongCells: l.filter((a) => a.g3 > 0).length, narrowCells: l.filter((a) => a.narrow > 0).length, runs: n, g3, narrow, g3Rate: n ? g3 / n : 0, g3CI: wilson(g3, n), narrowRate: n ? narrow / n : 0, narrowCI: wilson(narrow, n), interventions: l.reduce((s, a) => s + a.intSum, 0), voids: l.reduce((s, a) => s + a.voids, 0) };
  }).sort((p, q) => (p.source + p.subject).localeCompare(q.source + q.subject));
}
export function disagreement(lab: Map<string, Agg>, dev: Map<string, Agg>) {
  const cells: { key: string; lab: boolean; devnet: boolean; labRate: number; devRate: number }[] = [];
  let runsCompared = 0, runsDiffer = 0; const runDiffs: string[] = [];
  for (const [k, d] of dev) {
    const l = lab.get(k); if (!l || !d.n || !l.n) continue;
    cells.push({ key: k, lab: l.g3 > 0, devnet: d.g3 > 0, labRate: l.g3 / l.n, devRate: d.g3 / d.n });
    for (const [r, dv] of Object.entries(d.runs)) { const lv = l.runs[Number(r)]; if (!lv) continue; runsCompared++; if (lv.g3 !== dv.g3) { runsDiffer++; runDiffs.push(`${k}#${r}: lab ${lv.verdict}, devnet ${dv.verdict}`); } }
  }
  const differ = cells.filter((c) => c.lab !== c.devnet);
  return { cellsCompared: cells.length, cellsDiffer: differ.length, cellRate: cells.length ? differ.length / cells.length : 0, differ, runsCompared, runsDiffer, runRate: runsCompared ? runsDiffer / runsCompared : 0, runDiffs };
}

function main(argv: string[]) {
  const get = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const labDirs = (get('--lab') ?? '').split(',').filter(Boolean), devDirs = (get('--devnet') ?? '').split(',').filter(Boolean);
  const lab = aggregate(labDirs), dev = aggregate(devDirs);
  const res: any = { lab: {}, devnet: {}, effect: { lab: effect(lab), devnet: effect(dev) }, disagreement: disagreement(lab, dev) };
  for (const [layer, m] of [['lab', lab], ['devnet', dev]] as const) for (const vs of ARMS) {
    const c = compare(m, vs, layer);
    res[layer][vs] = {
      compared: c.length,
      better: c.filter((x) => x.better).map((x) => ({ source: x.source, cell: x.cell, x: `${x.x.g3}/${x.x.n}`, cg: `${x.cg.g3}/${x.cg.n}` })),
      worse: c.filter((x) => x.worse.length).map((x) => ({ source: x.source, cell: x.cell, why: x.worse, cg: { g3: `${x.cg.g3}/${x.cg.n}`, int: `${x.cg.intRuns}/${x.cg.n}`, med: x.cg.med, times: x.cg.times }, x: { g3: `${x.x.g3}/${x.x.n}`, int: `${x.x.intRuns}/${x.x.n}`, med: x.x.med, times: x.x.times } })),
      timeLonger: c.filter((x) => x.timeLonger).map((x) => ({ source: x.source, cell: x.cell, cg: x.cg.med, x: x.x.med, n: [x.cg.times.length, x.x.times.length] })),
    };
  }
  const out = get('--out'); if (out) writeFileSync(out, JSON.stringify(res, null, 1) + '\n');
  const md = get('--md');
  if (md) {
    const pc = (x: number) => `${(100 * x).toFixed(1)} %`;
    const L: string[] = [];
    for (const layer of ['lab', 'devnet'] as const) {
      L.push(`### 효과 크기 (${layer})`, '', '| 출처 | 팔 | 틀린 칸 / 칸 (틀림 = 틀린 판정·잠김) | 틀린 판정 칸 | 합친 틀림률 [95 % 구간] | 틀린 판정 회차 | 잠김 회차 | 사람 개입 | 무효 회차 |', '|---|---|---|---|---|---|---|---|---|');
      for (const e of res.effect[layer]) L.push(`| ${e.source} | ${e.subject} | ${e.wrongCells} / ${e.cells} | ${e.narrowCells} | ${e.g3} / ${e.runs} = ${pc(e.g3Rate)} [${pc(e.g3CI[0])}, ${pc(e.g3CI[1])}] | ${e.narrow} | ${e.g3 - e.narrow} | ${e.interventions} | ${e.voids} |`);
      L.push('');
      for (const vs of ARMS) {
        const r = res[layer][vs];
        L.push(`#### ${layer}: CG 대 ${vs} — 견준 칸 ${r.compared}, 나은 칸 ${r.better.length}, 나쁜 칸 ${r.worse.length}${layer === 'lab' ? ' (lab 시간은 판정에 안 씀)' : ''}, CG 시간 중앙값이 긴 끊김 칸 ${r.timeLonger.length}`, '');
        const bySrc: Record<string, string[]> = {}; for (const b of r.better) (bySrc[b.source] ??= []).push(`${b.cell} (${vs} ${b.x}, CG ${b.cg})`);
        L.push(`- 나은 칸: ${r.better.length ? Object.entries(bySrc).map(([k, v]) => `**${k}** ${v.length}: ${v.join(', ')}`).join('; ') : '없음'}`);
        L.push(`- 나쁜 칸: ${r.worse.length ? r.worse.map((w: any) => `${w.source} ${w.cell} [${w.why.join('+')}] (CG 틀림 ${w.cg.g3}, 개입 ${w.cg.int}, 중앙값 ${w.cg.med ?? '-'} ms / ${vs} 틀림 ${w.x.g3}, 개입 ${w.x.int}, 중앙값 ${w.x.med ?? '-'} ms)`).join('; ') : '없음'}`);
        L.push('');
      }
    }
    writeFileSync(md, L.join('\n') + '\n');
  }
  const tsv = get('--cells-tsv');
  if (tsv) {
    const rows = ['layer\tsource\tcell\tarm\truns\tlost+double\twrong-verdict\tstuck\twrong(G3)\tintervention runs\tinterventions\tnext-call median ms\tnext-call ms (each run)\tvoid'];
    for (const [layer, m] of [['lab', lab], ['devnet', dev]] as const) for (const a of [...m.values()].sort((p, q) => (p.source + p.cell + p.subject).localeCompare(q.source + q.cell + q.subject)))
      rows.push([layer, a.source, a.cell, a.subject, a.n, a.lostDouble, a.wrongVerdict, a.stuck, a.g3, a.intRuns, a.intSum, a.med ?? '', a.times.join(','), a.voids].join('\t'));
    writeFileSync(tsv, rows.join('\n') + '\n');
  }
  for (const layer of ['lab', 'devnet'] as const) for (const vs of ARMS) { const r = res[layer][vs]; console.log(`${layer} vs ${vs}: compared ${r.compared}, better ${r.better.length}, worse ${r.worse.length}, CG median longer (interruption) ${r.timeLonger.length}`); }
  const d = res.disagreement; console.log(`lab/devnet disagreement: cells ${d.cellsDiffer}/${d.cellsCompared} (${(100 * d.cellRate).toFixed(1)} %), paired runs ${d.runsDiffer}/${d.runsCompared} (${(100 * d.runRate).toFixed(1)} %)`);
}
if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) main(process.argv.slice(2));
