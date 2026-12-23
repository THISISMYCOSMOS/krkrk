// T3 analysis, second T3 (criteria v5, docs/gate3/CRITERIA-V5-PROPOSAL.md; the block at its very top, fixed 2026-12-23, wins).
// Reads ONLY the sealed checker's outputs (verdicts.jsonl of each layer), the scope file, the T2b eligibility file and the
// devnet plan, and applies the lines literally. Sealed (sha256) when the package is pinned; nothing here may change after.
//
//   wrong run   = lost / double / wrong-verdict / stuck (the wide verdict + stuck). wrong cell = at least 1 wrong run.
//   G3' lines (CG = cg-start, B4 = obr, B5 = each eligible direct implementation):
//   (가) each source, lab: CG's wrong cells <= the smallest of B4's and EACH eligible B5's wrong cells
//   (나) cells where CG is wrong and B4 has 0 wrong runs: 0                                   (lab and devnet)
//   (다) wrong CG runs in scope cells: 0. In scope = either labeller says so (T3-SCOPE.json)     (lab and devnet)
//   (라) cells where CG has more intervention runs than B4, even 1 more, no exception: 0       (lab and devnet)
//   (마) every devnet interruption cell, >= 5 runs per arm: CG's median next call <= B4's + 6 s
//        (looser than the 4th edition's 0 s; the output says so)
//   (바) dropped.
//   Missing or void never helps CG: a CG run that is planned and not counted (missing, unverified, incomplete, not-run) makes
//   its cell wrong in (가)(나)(다), counts as an intervention run in (라) and as an endless wait in (마); a missing B4 / B5
//   run counts as not wrong, no intervention, and is left out of its median; fewer than 5 counted runs of either arm fail
//   (마) for that cell; an arm with no run at all on a planned cell, or no scope file, fails the line.
//   Old G3 (3판/4판 text, printed beside, NOT counted): better cell = B4 wrong in >= 80 % and CG 0 (surveyed not counted);
//   worse = more wrong, more interventions, or (devnet interruption cells) any longer median. Pass: better >= 3 with >= 1
//   from grid / others / control-side, and worse 0.
//   T2: at least half of the eligible implementations (B4 is one of the six) have >= 1 devnet cell wrong in >= 2 of 10, and CG
//   has 0 wrong runs on those cells. Not a stop line.
//   (사)(아): read from --integrators (docs/gate3/T3-INTEGRATOR-TASK.md says how it is measured).
//   node lab/t3/analyze.ts --lab DIR[,DIR] [--devnet DIR[,DIR] --plan FILE] --scope FILE --eligible FILE
//                          [--integrators FILE] [--out FILE.json] [--md FILE.md] [--cells-tsv FILE.tsv]
//   Exit: 0 every line passes; 1 a line fails; 2 none fails but something is not measured yet; 4 usage.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { wilson } from '../judge/check.ts';
import { readGrid, expand } from '../bench/spec.ts';
import { SCENES } from './sources.ts';

export const CG = 'cg-start', B4 = 'obr', B0 = 'plain-sdk', B3 = 'journal-c';
export const LAB_RUNS = 10, DEVNET_MIN = 5, T2_RUNS = 10, T2_WRONG = 2, MARGIN_MS = 6_000;
const WRONG = new Set(['lost', 'double', 'wrong-verdict', 'stuck']), VOID = new Set(['not-run', 'unverified', 'incomplete']);
const OWN_SOURCES = new Set(['grid', 'others', 'control-side']);

export interface V { subject: string; source: string; cell: string; run: number; verdict: string; interventions: number; nextChainMs: number | null }
export interface CellId { source: string; cell: string }
export interface PlanLine { subject: string; cell: string; run: number; of: number }
export type Scope = Record<string, { a: boolean; b: boolean }>;
export type Status = 'pass' | 'fail' | 'not-measured';
export interface Line { status: Status; text: string; why: string[] }
export interface Input { lab: V[]; devnet: V[]; labCells: CellId[]; labRuns?: number; plan: PlanLine[] | null; scope: Scope | null; eligible: string[] | null; integrators?: Integrators | null }

export function sourceOf(cell: string) { return SCENES.find((s) => s.key === cell)?.source ?? 'grid'; }
export function isInterruption(cell: string) { const s = SCENES.find((x) => x.key === cell); return s ? s.cut !== 'none' : !cell.startsWith('N.'); }
/** Every cell the lab layer runs for every arm: the grid (146) and the scenes of ./sources.ts. */
export function labPlan(): CellId[] { return [...expand(readGrid()).cells.map((c) => ({ source: 'grid', cell: c.key })), ...SCENES.map((s) => ({ source: s.source as string, cell: s.key }))]; }
export function median(a: number[]) { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : s[m - 1] === s[m] ? s[m] : (s[m - 1] + s[m]) / 2; }

export interface Agg { n: number; voids: number; wrong: number; narrow: number; ints: number; times: number[]; noNext: number }
const NOTHING: Agg = { n: 0, voids: 0, wrong: 0, narrow: 0, ints: 0, times: [], noNext: 0 };
/** arm -> cell -> counts. The same (arm, cell, run) twice is an error: nobody picks between two runs afterwards. */
export function table(vs: V[]) {
  const m = new Map<string, Map<string, Agg>>(); const seen = new Set<string>();
  for (const v of vs) {
    const id = `${v.subject}|${v.cell}|${v.run}`; if (seen.has(id)) throw new Error(`analyze: run ${id} appears twice`); seen.add(id);
    let a = m.get(v.subject); if (!a) m.set(v.subject, (a = new Map()));
    let c = a.get(v.cell); if (!c) a.set(v.cell, (c = { ...NOTHING, times: [] }));
    if (VOID.has(v.verdict)) { c.voids++; continue; }
    c.n++; if (WRONG.has(v.verdict)) { c.wrong++; if (v.verdict !== 'stuck') c.narrow++; }
    if (v.interventions > 0) c.ints++;
    if (typeof v.nextChainMs === 'number') c.times.push(v.nextChainMs); else c.noNext++;
  }
  return (arm: string, cell: string): Agg => m.get(arm)?.get(cell) ?? NOTHING;
}
export function inScope(scope: Scope, cell: string): { in: boolean; listed: boolean } {
  const parts = cell.split('.');
  const hit = Object.entries(scope).filter(([k]) => { if (k === cell) return true; const p = k.split('.'); return k.includes('*') && p.length === parts.length && p.every((x, i) => x === '*' || x === parts[i]); });
  return hit.length ? { in: hit.some(([, s]) => s.a || s.b), listed: true } : { in: true, listed: false }; // not listed: the strict reading
}
const line = (text: string, why: string[], measured = true): Line => ({ status: why.length ? 'fail' : measured ? 'pass' : 'not-measured', text, why });

export function analyze(i: Input) {
  const runs = i.labRuns ?? LAB_RUNS;
  const hasLab = i.lab.length > 0, hasDev = i.devnet.length > 0;
  const planned = new Map<string, number>(); for (const p of i.plan ?? []) { const k = `${p.subject}|${p.cell}`; planned.set(k, (planned.get(k) ?? 0) + 1); }
  // CG against B4 on devnet: only the runs both were due (B4 may have 5 more on a T2 cell); T2 reads every run
  const both = (cell: string) => Math.min(planned.get(`${CG}|${cell}`) ?? 0, planned.get(`${B4}|${cell}`) ?? 0);
  const L = table(i.lab), All = table(i.devnet), D = table(i.devnet.filter((v) => (v.subject !== CG && v.subject !== B4) || !i.plan || v.run <= both(v.cell)));
  const devCells = [...new Set((i.plan ?? []).map((p) => p.cell))];
  const want = (layer: 'lab' | 'devnet', arm: string, cell: string) => (layer === 'lab' ? runs : Math.max(DEVNET_MIN, arm === CG || arm === B4 ? both(cell) : planned.get(`${arm}|${cell}`) ?? 0));
  const layers = [...(hasLab ? [{ layer: 'lab' as const, T: L, cells: i.labCells }] : []), ...(hasDev ? [{ layer: 'devnet' as const, T: D, cells: devCells.map((cell) => ({ source: sourceOf(cell), cell })) }] : [])];
  const cgWrong = (layer: 'lab' | 'devnet', T: typeof L, cell: string) => { const c = T(CG, cell); return c.wrong + Math.max(0, want(layer, CG, cell) - c.n); };
  const rate = (a: Agg) => `${a.wrong}/${a.n}${a.voids ? ` (+${a.voids} void)` : ''}`;

  // (가)
  const ga: string[] = []; const arms = i.eligible ? [B4, ...i.eligible.filter((x) => x !== B4)] : [B4];
  const bySource = [...new Set(i.labCells.map((c) => c.source))].map((source) => {
    const cells = i.labCells.filter((c) => c.source === source);
    const cg = cells.filter((c) => cgWrong('lab', L, c.cell) > 0).length;
    const others = Object.fromEntries(arms.map((a) => [a, cells.filter((c) => L(a, c.cell).wrong > 0).length]));
    if (hasLab) {
      for (const a of arms) { const none = cells.filter((c) => !L(a, c.cell).n).length; if (none) ga.push(`${source}: ${a} has no counted run in ${none} of ${cells.length} cells, not comparable`); }
      const min = Math.min(...Object.values(others)); if (cg > min) ga.push(`${source}: CG ${cg} wrong cells > ${min} (${Object.entries(others).map(([a, n]) => `${a} ${n}`).join(', ')}) of ${cells.length}`);
    }
    return { source, cells: cells.length, cg, others };
  });
  if (hasLab && !i.eligible) ga.push('no eligibility file: B5 is unknown');
  // (나) (다) (라)
  const na: string[] = [], da: string[] = [], ra: string[] = []; const unlisted = new Set<string>();
  for (const { layer, T, cells } of layers) for (const { source, cell } of cells) {
    const c = T(CG, cell), b = T(B4, cell); const w = cgWrong(layer, T, cell); const short = want(layer, CG, cell) - c.n; const at = `${layer} ${source} ${cell}`;
    const note = short > 0 ? `, ${short} CG run(s) missing or void` : '';
    if (!b.n) na.push(`${at}: B4 has no counted run`); else if (w > 0 && b.wrong === 0) na.push(`${at}: CG ${rate(c)}, B4 ${rate(b)}${note}`);
    if (i.scope) { const s = inScope(i.scope, cell); if (!s.listed) unlisted.add(cell); if (s.in && w > 0) da.push(`${at}: CG ${rate(c)}${note}`); }
    if (!b.n) ra.push(`${at}: B4 has no counted run`); else if (c.ints + Math.max(0, short) > b.ints) ra.push(`${at}: CG ${c.ints}/${c.n}, B4 ${b.ints}/${b.n}${note}`);
  }
  if (!i.scope && layers.length) da.push('no scope file');
  // (마)
  const ma: string[] = []; const times: { cell: string; cg: number | null; b4: number | null; n: [number, number]; ok: boolean }[] = [];
  if (hasDev) for (const cell of devCells.filter(isInterruption)) {
    const c = D(CG, cell), b = D(B4, cell); const missing = c.noNext + Math.max(0, want('devnet', CG, cell) - c.n);
    const mc = median([...c.times, ...Array<number>(missing).fill(Infinity)]), mb = median(b.times);
    const ok = c.n >= DEVNET_MIN && b.n >= DEVNET_MIN && mc !== null && mb !== null && mc <= mb + MARGIN_MS;
    times.push({ cell, cg: mc, b4: mb, n: [c.n, b.n], ok });
    if (!ok) ma.push(c.n < DEVNET_MIN || b.n < DEVNET_MIN ? `${cell}: fewer than ${DEVNET_MIN} counted runs (CG ${c.n}, B4 ${b.n})` : `${cell}: CG ${mc} ms > B4 ${mb} ms + ${MARGIN_MS} ms`);
  }
  if (hasDev && !i.plan) ma.push('no devnet plan: which cells were due is unknown');
  if (hasDev && i.plan && !devCells.some(isInterruption)) ma.push('the plan has no interruption cell');

  const lines: Record<string, Line> = {
    '가': line('each source (lab): CG wrong cells <= the smallest of B4 and each eligible B5', ga, hasLab),
    '나': line('cells wrong for CG only (B4 0 wrong): 0', na, hasLab && hasDev),
    '다': line('wrong CG runs in scope cells: 0', da, hasLab && hasDev),
    '라': line('cells with more CG than B4 intervention runs: 0, no exception', ra, hasLab && hasDev),
    '마': line(`devnet interruption cells: CG median next call <= B4 median + ${MARGIN_MS / 1000} s (looser than the 4th edition's 0 s)`, ma, hasDev),
  };
  const g3p: Status = Object.values(lines).some((l) => l.status === 'fail') ? 'fail' : Object.values(lines).every((l) => l.status === 'pass') ? 'pass' : 'not-measured';

  // old G3, vs B4
  const better = new Map<string, string>(); const worse: string[] = [];
  for (const { layer, T, cells } of layers) for (const { source, cell } of cells) {
    const c = T(CG, cell), b = T(B4, cell); if (!c.n || !b.n) { worse.push(`${layer} ${cell}: not comparable (a side has no counted run)`); continue; }
    if (source !== 'surveyed' && b.wrong / b.n >= 0.8 && c.wrong === 0) better.set(cell, source);
    const why = [...(c.wrong / c.n > b.wrong / b.n ? ['wrong'] : []), ...(c.ints / c.n > b.ints / b.n ? ['interventions'] : [])];
    if (layer === 'devnet' && isInterruption(cell)) { const mc = median(c.times), mb = median(b.times); if (mb !== null && (mc === null || mc > mb)) why.push('time'); }
    if (why.length) worse.push(`${layer} ${cell}: ${why.join('+')}`);
  }
  const betterOwn = [...better.values()].filter((s) => OWN_SOURCES.has(s)).length;
  const oldG3 = { better: [...better.keys()], betterOwn, worse, status: (better.size >= 3 && betterOwn >= 1 && !worse.length ? (hasLab && hasDev ? 'pass' : 'not-measured') : 'fail') as Status };

  // T2
  const six = i.eligible ? [B4, ...i.eligible.filter((x) => x !== B4)] : [];
  const t2arms = six.map((arm) => ({ arm, cells: devCells.filter((cell) => { const a = All(arm, cell); return a.n >= T2_RUNS && a.wrong >= T2_WRONG; }).map((cell) => ({ cell, wrong: rate(All(arm, cell)), cg: rate(All(CG, cell)), cgWrong: All(CG, cell).wrong + cgWrong('devnet', D, cell) })) }));
  const having = t2arms.filter((a) => a.cells.length).length; const cgBad = t2arms.flatMap((a) => a.cells.filter((c) => c.cgWrong > 0).map((c) => c.cell));
  const t2 = { eligible: six.length, having, cgBad: [...new Set(cgBad)], arms: t2arms, status: (!hasDev || !i.eligible ? 'not-measured' : six.length > 0 && having * 2 >= six.length && !cgBad.length ? 'pass' : 'fail') as Status };

  const used = [...new Set([...i.lab, ...i.devnet].map((v) => v.subject))];
  const effect = layers.flatMap(({ layer, T, cells }) => [...new Set(cells.map((c) => c.source))].flatMap((source) => used.map((arm) => {
    const l = cells.filter((c) => c.source === source).map((c) => T(arm, c.cell)).filter((a) => a.n || a.voids); const n = l.reduce((s, a) => s + a.n, 0), w = l.reduce((s, a) => s + a.wrong, 0);
    return { layer, source, arm, cells: l.length, wrongCells: l.filter((a) => a.wrong).length, runs: n, wrong: w, narrow: l.reduce((s, a) => s + a.narrow, 0), ci: wilson(w, n), interventionRuns: l.reduce((s, a) => s + a.ints, 0), voids: l.reduce((s, a) => s + a.voids, 0) };
  }).filter((e) => e.cells)));
  const cmp = hasLab && hasDev ? used.flatMap((arm) => devCells.filter((c) => L(arm, c).n && All(arm, c).n).map((cell) => ({ arm, cell, lab: L(arm, cell).wrong > 0, devnet: All(arm, cell).wrong > 0 }))) : [];
  return { lines, g3p, bySource, times, oldG3, t2, effect, unlisted: [...unlisted], disagreement: { compared: cmp.length, differ: cmp.filter((x) => x.lab !== x.devnet) }, integrators: i.integrators ? integratorLines(i.integrators) : null };
}

// ---- (사)(아) and stop line 4' on lines of code (docs/gate3/T3-INTEGRATOR-TASK.md) ----
export interface Integrators {
  integrators: { id: string; minutes: number; appLines: { counter: number; battleship: number }; help: number; internalImports: number; g1: { runs: number; wrong: number; void: number } }[];
  /** the six direct implementations: minutes from each TIMELOG.md / SEAL.md, lines = source + app side */
  direct: { id: string; minutes: number; lines: number }[];
}
export function integratorLines(x: Integrators): Record<string, Line> {
  const three = x.integrators.length === 3 ? [] : [`${x.integrators.length} integrators, not 3`];
  const med = (f: (i: Integrators['integrators'][number]) => number) => median(x.integrators.map(f)) ?? Infinity;
  const c = med((i) => i.appLines.counter), b = med((i) => i.appLines.battleship), t = med((i) => i.minutes), half = (median(x.direct.map((d) => d.minutes)) ?? 0) / 2;
  const cgMost = Math.max(c, b);
  return {
    '사': line('median added app-side lines <= 20 in each of the two apps', [...three, ...(c > 20 ? [`example-counter ${c}`] : []), ...(b > 20 ? [`battleship ${b}`] : [])]),
    '아': line('median time <= half of the direct implementations\' median; help 0; internal imports 0; 9 devnet G1 runs each, 0 wrong', [...three, ...(x.direct.length === 6 ? [] : [`${x.direct.length} direct implementations, not 6`]), ...(t > half ? [`time ${t} min > ${half} min`] : []),
      ...x.integrators.flatMap((i) => [...(i.help ? [`${i.id}: help ${i.help}`] : []), ...(i.internalImports ? [`${i.id}: internal imports ${i.internalImports}`] : []), ...(i.g1.wrong ? [`${i.id}: ${i.g1.wrong} wrong of ${i.g1.runs}`] : []), ...(i.g1.runs - i.g1.void < 9 ? [`${i.id}: ${i.g1.runs - i.g1.void} counted G1 runs, not 9`] : [])])]),
    "4'": line('no direct implementation is as short as CG\'s app side', x.direct.filter((d) => d.lines <= cgMost).map((d) => `${d.id}: ${d.lines} lines <= CG ${cgMost}`)),
  };
}

export function report(r: ReturnType<typeof analyze>): string {
  const P: string[] = []; const word = { pass: '통과', fail: '못 넘음', 'not-measured': '아직 다 안 잼' } as const; const pc = (x: number) => `${(100 * x).toFixed(1)} %`;
  P.push(`## G3′ (5판, 셈에 들어가는 줄): ${word[r.g3p]}`, '', '| 줄 | 합격선 | 결과 | 걸린 것 |', '|---|---|---|---|');
  const row = (k: string, l: Line) => P.push(`| (${k}) | ${l.text} | ${word[l.status]} | ${l.why.length ? `${l.why.length}: ${l.why.slice(0, 60).join('; ')}${l.why.length > 60 ? ' …' : ''}` : '-'} |`);
  for (const [k, l] of Object.entries(r.lines)) row(k, l);
  if (r.integrators) for (const [k, l] of Object.entries(r.integrators)) row(k, l);
  P.push('', '(마)의 6초는 4판의 0초보다 느슨해요. (바)는 없어요. 빠지거나 무효인 회차는 CG 통과로 세지 않았어요.');
  if (r.unlisted.length) P.push('', `주장 범위 파일에 없어서 범위 안으로 센 칸 ${r.unlisted.length}: ${r.unlisted.slice(0, 40).join(', ')}`);
  P.push('', '### 출처마다 틀린 칸 (lab)', '', '| 출처 | 칸 | CG | 다른 팔 |', '|---|---|---|---|', ...r.bySource.map((s) => `| ${s.source} | ${s.cells} | ${s.cg} | ${Object.entries(s.others).map(([a, n]) => `${a} ${n}`).join(', ')} |`));
  if (r.times.length) P.push('', '### 끊김 칸의 다음 호출 중앙값 (devnet, ms)', '', '| 칸 | CG | B4 | 센 회차 (CG, B4) | (마) |', '|---|---|---|---|---|', ...r.times.map((t) => `| ${t.cell} | ${t.cg} | ${t.b4} | ${t.n.join(', ')} | ${t.ok ? '안' : '밖'} |`));
  P.push('', `## 옛 G3 (3판·4판 글, 셈 밖): ${word[r.oldG3.status]}`, '', `나은 칸 ${r.oldG3.better.length} (격자·남·대조군 편 ${r.oldG3.betterOwn}): ${r.oldG3.better.join(', ') || '없음'}`, '', `나쁜 칸 ${r.oldG3.worse.length}: ${r.oldG3.worse.slice(0, 60).join('; ') || '없음'}`);
  P.push('', `## T2: ${word[r.t2.status]} (멈추는 선 아님)`, '', `적격 ${r.t2.eligible}개 중 ${r.t2.having}개가 devnet에서 10회 중 2회 이상 틀린 칸이 있어요. 그 칸에서 CG가 틀린 칸: ${r.t2.cgBad.join(', ') || '0'}`, ...r.t2.arms.map((a) => `- ${a.arm}: ${a.cells.map((c) => `${c.cell} ${c.wrong} (CG ${c.cg})`).join('; ') || '없음'}`));
  P.push('', '## 효과 크기', '', '| 층 | 출처 | 팔 | 틀린 칸 / 칸 | 틀린 회차 / 회차 [95 %] | 넓은 틀린 판정 | 개입 회차 | 무효 |', '|---|---|---|---|---|---|---|---|', ...r.effect.map((e) => `| ${e.layer} | ${e.source} | ${e.arm} | ${e.wrongCells} / ${e.cells} | ${e.wrong} / ${e.runs} [${pc(e.ci[0])}, ${pc(e.ci[1])}] | ${e.narrow} | ${e.interventionRuns} | ${e.voids} |`));
  const d = r.disagreement; if (d.compared) P.push('', `lab과 devnet이 갈린 칸: ${d.differ.length} / ${d.compared} (${pc(d.differ.length / d.compared)}): ${d.differ.map((x) => `${x.arm} ${x.cell} (lab ${x.lab ? '틀림' : '맞음'})`).join(', ') || '없음'}`);
  return P.join('\n') + '\n';
}

function main(argv: string[]): number {
  const get = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const dirs = (k: string) => (get(k) ?? '').split(',').filter(Boolean);
  if (!dirs('--lab').length) { console.error('analyze: --lab DIR[,DIR] is required (see the header)'); return 4; }
  const jsonl = (f: string) => readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const verdicts = (ds: string[]): V[] => ds.flatMap((d) => jsonl(path.join(d, 'verdicts.jsonl')));
  const json = (k: string) => { const f = get(k); if (!f) return null; if (!existsSync(f)) throw new Error(`analyze: ${k} ${f} is not there`); return JSON.parse(readFileSync(f, 'utf8')); };
  const plan = get('--plan') ? jsonl(get('--plan')!) as PlanLine[] : null;
  const lab = verdicts(dirs('--lab')), devnet = verdicts(dirs('--devnet'));
  const cells = labPlan(); const known = new Set(cells.map((c) => c.cell)); const strange = lab.find((v) => !known.has(v.cell)); if (strange) throw new Error(`analyze: ${strange.cell} is not a cell of the plan`);
  const r = analyze({ lab, devnet, labCells: cells, plan, scope: json('--scope'), eligible: json('--eligible')?.eligible ?? null, integrators: json('--integrators') });
  const text = report(r); process.stdout.write(text);
  if (get('--out')) writeFileSync(get('--out')!, JSON.stringify(r, (_k, v) => (v === Infinity ? 'no next call' : v), 1) + '\n');
  if (get('--md')) writeFileSync(get('--md')!, text);
  if (get('--cells-tsv')) {
    const rows = ['layer\tsource\tcell\tarm\tcounted\tvoid\twrong\tlost+double+wrong-verdict\tintervention runs\tnext-call ms (each run)'];
    for (const [layer, vs] of [['lab', lab], ['devnet', devnet]] as const) { const T = table(vs); for (const k of [...new Set(vs.map((v) => `${v.source}\t${v.cell}\t${v.subject}`))].sort()) { const [s, c, a] = k.split('\t'); const x = T(a, c); rows.push([layer, s, c, a, x.n, x.voids, x.wrong, x.narrow, x.ints, x.times.join(',')].join('\t')); } }
    writeFileSync(get('--cells-tsv')!, rows.join('\n') + '\n');
  }
  const all = [r.g3p, ...(r.integrators ? Object.values(r.integrators).map((l) => l.status) : ['not-measured' as Status])];
  return all.includes('fail') ? 1 : all.every((s) => s === 'pass') ? 0 : 2;
}
if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) process.exitCode = main(process.argv.slice(2));
