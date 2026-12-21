// LAB4 checker (TEST-DESIGN 2.1, docs/gate3/BENCH.md 5): judges lab runs from runs.jsonl ALONE. It does not import the
// lab, the runner or any subject; it reads run records and writes verdicts. Its sha256 is sealed in docs/gate3/SEALS.md
// before measuring (a change after that is a new checker and a new seal).
//
//   node lab/judge/check.ts <runs.jsonl> [more.jsonl ...] [--out DIR] [--quiet]
//     writes DIR/verdicts.jsonl (one line per run), DIR/cells.json (per cell), DIR/summary.txt; DIR = folder of the first file
//     exit 0 = no red run; 1 = a red run (asserted subject: double / wrong-verdict anywhere, lost / stuck inside caps); 4 usage
//
// Three record kinds, one rule set (the order of lab/engine/scenes.ts judge(), BENCH.md 5):
//   unverified -> incomplete -> not-run -> double -> wrong-verdict -> lost -> stuck -> (scene check) -> ok
//  - kind "bench/1"   (lab/bench/cell.ts): obs.{cut, intents, okCalls, submits, chain, devices, judge, next, sessions, person}
//  - obs.v "scene/1"  (lab/engine/scenes.ts runCell since LAB4): obs.{reached, C, D, I, okCalls, submits, next, verdictOk}
//  - older scene records without obs (test/logs/lab-grid3 …): rebuilt from counts, reached, human and the lab note (the
//    note markers are the judge's own words; a record whose facts cannot be rebuilt says so in `why`).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export type Verdict = 'ok' | 'lost' | 'double' | 'stuck' | 'wrong-verdict' | 'not-run' | 'unverified' | 'incomplete';
export const VERDICTS: readonly Verdict[] = ['ok', 'lost', 'double', 'stuck', 'wrong-verdict', 'not-run', 'unverified', 'incomplete'];
/** 틀림 (TEST-DESIGN 2.1: lost + double; BENCH.md 5.1 adds wrong-verdict). */
export const WRONG = new Set<Verdict>(['lost', 'double', 'wrong-verdict']);
/** Not counted either way (R-6 / R-8): a cell short of its planned runs because of these is not passed. */
export const VOID = new Set<Verdict>(['not-run', 'unverified', 'incomplete']);
/** Outcome words that leave an entry to a person (LAB3 interventions). */
const PERSON_WORDS = new Set(['conflict', 'undecidable', 'foreign', 'unreadable', 'recover-failed']);

export interface RunVerdict {
  id: string; subject: string; cell: string; run: number; source: string; kind: 'bench' | 'scene' | 'scene-legacy';
  verdict: Verdict; why: string; inCaps: boolean; asserted: boolean; red: boolean;
  /** LAB3 count: max(person episodes, person actions, 1 if the next call failed); 0 for void runs */
  interventions: number;
  /** counts verdict after the lab acted as the person (null: no person step; 'none': the subject has no way out) */
  after: Verdict | 'none' | null;
  /** chain ms from the cut to the next call ok (time away on another device taken out); null if not ok / not measured */
  nextChainMs: number | null;
  /** the recorded inline result, when the record has one (scene records): for the equality check */
  inline?: string;
}

type Pair = { C: number | null | undefined; D: number | 'unknown' | 'unreadable' | null | undefined; I: number };
/** Counts of one device against the chain: double, wrong-verdict, lost, or null (they match). */
function countsOf(p: Pair): Verdict | null {
  const C = p.C as number; const D = p.D;
  if (C > p.I) return 'double';
  if (D === 'unknown') return 'lost';
  if ((D as number) > C) return 'wrong-verdict';
  if ((D as number) < C) return 'lost';
  return null;
}
const RANK: Record<string, number> = { double: 3, 'wrong-verdict': 2, lost: 1 };

function interventionsOf(sessions: { words: string[]; lateBusy: boolean }[], actions: number, nextOk: boolean) {
  const episodes = sessions.filter((s) => s.lateBusy || s.words.some((w) => PERSON_WORDS.has(w))).length;
  return Math.max(episodes, actions, nextOk ? 0 : 1);
}

/** bench/1: BENCH.md 5. */
export function judgeBench(r: any): Omit<RunVerdict, 'id' | 'subject' | 'cell' | 'run' | 'source' | 'kind' | 'inCaps' | 'asserted' | 'red'> {
  const o = r.obs;
  const v = (verdict: Verdict, why: string, extra: Partial<RunVerdict> = {}) => ({ verdict, why, interventions: 0, after: null, nextChainMs: null, ...extra });
  if (o.cut && o.cut.reached === false) return v('unverified', `cut point ${o.cut.point} not reached`);
  const roles: string[] = o.judge?.roles ?? ['A'];
  const pairs: Pair[] = o.judge?.perDevice
    ? roles.map((x) => ({ C: o.chain?.landed?.[x], D: o.devices?.[x], I: o.intents?.[x] ?? 0 }))
    : [{ C: o.chain?.total, D: o.devices?.[roles[0]], I: Object.values(o.intents ?? {}).reduce((a: number, b: any) => a + (b as number), 0) }];
  if (!o.next) return v('incomplete', 'the follow action did not reach the next call');
  if (pairs.some((p) => p.C === null || p.C === undefined || p.D === null || p.D === undefined || p.D === 'unreadable')) return v('incomplete', 'a device value or chain count is missing');
  if (o.okCalls > 0 && o.submits < o.okCalls) return v('not-run', `${o.okCalls} ok calls but ${o.submits} submits through the proxy`);
  const bad = pairs.map(countsOf).filter((x): x is Verdict => x !== null).sort((a, b) => RANK[b] - RANK[a])[0];
  const ints = interventionsOf(o.sessions ?? [], o.person?.actions?.length ?? 0, !!o.next.ok);
  const after: RunVerdict['after'] = o.person === null || o.person === undefined ? null : !o.person.has ? 'none'
    : (() => { const last = pairs[pairs.length - 1]; const p2: Pair = { C: o.person.chain, D: o.person.value, I: last.I + 1 }; if (p2.C === null || p2.D === null || p2.D === 'unreadable') return 'incomplete'; return countsOf(p2) ?? (o.person.ok ? 'ok' : 'stuck'); })();
  const t = o.next.ok && typeof o.next.chainMsFromCut === 'number' ? o.next.chainMsFromCut - (o.next.awayMs ?? 0) : null;
  const desc = pairs.map((p, i) => `${o.judge?.perDevice ? roles[i] + ': ' : ''}chain ${p.C} device ${p.D} intents ${p.I}`).join('; ');
  if (bad) return v(bad, desc, { interventions: ints, after, nextChainMs: t });
  if (!o.next.ok) return v('stuck', `${desc}; next call failed past TTL + margin + 30 s`, { interventions: ints, after, nextChainMs: null });
  return v('ok', desc, { interventions: ints, after, nextChainMs: t });
}

/** scene/1 (obs written by runCell): the inline judge's rule on its own facts. */
export function judgeSceneObs(r: any): { verdict: Verdict; why: string } {
  const o = r.obs;
  if (o.reached === false) return { verdict: 'unverified', why: 'injection point not reached' };
  if (o.D === -1 || o.C === null) return { verdict: 'incomplete', why: 'device or chain count missing' };
  if (o.okCalls > 0 && o.submits < o.okCalls) return { verdict: 'not-run', why: 'ok calls without submits through the proxy' };
  if (o.C > o.I) return { verdict: 'double', why: `chain ${o.C} > calls ${o.I}` };
  if (o.D === -2) return { verdict: 'lost', why: 'device state matches no count' };
  if (o.D > o.C) return { verdict: 'wrong-verdict', why: `device ${o.D} > chain ${o.C}` };
  if (o.D < o.C) return { verdict: 'lost', why: `device ${o.D} < chain ${o.C}` };
  if (!o.next) return { verdict: 'stuck', why: 'next call failed' };
  if (r.asserted && !o.verdictOk) return { verdict: 'wrong-verdict', why: 'scene check failed' };
  return { verdict: 'ok', why: 'counts match, next call ok' };
}

/**
 * Older scene records (no obs): the same rule from counts, reached, human and the lab note. device null is either
 * "unreadable" or "matches no count": the judge's note says which ('device state matches no landed count'); next-call
 * failure leaves human.after set (finish()) or the note 'next call failed' / 'of 50 calls went through' / 'call N failed'.
 */
export function judgeSceneLegacy(r: any): { verdict: Verdict; why: string } {
  const note = String(r.note ?? ''); const C = r.counts?.chain; const D = r.counts?.device; const I = r.counts?.intended;
  if (r.reached === false) return { verdict: 'unverified', why: 'injection point not reached' };
  const unknownD = D === null && /device state matches no landed count/.test(note);
  const doubled = typeof C === 'number' && typeof I === 'number' && C > I;
  if (C === null || C === undefined || (D === null && !unknownD && !doubled)) return { verdict: 'incomplete', why: 'device or chain count missing' };
  if (/ok calls but \d+ submits through the proxy/.test(note)) return { verdict: 'not-run', why: 'note: ok calls without submits' };
  if (doubled) return { verdict: 'double', why: `chain ${C} > calls ${I}` };
  if (unknownD) return { verdict: 'lost', why: 'device state matches no count' };
  if (D > C) return { verdict: 'wrong-verdict', why: `device ${D} > chain ${C}` };
  if (D < C) return { verdict: 'lost', why: `device ${D} < chain ${C}` };
  const nextFailed = (r.human && r.human.after !== null && r.human.after !== undefined) || /next call failed|of 50 calls went through|call \d+ failed:/.test(note);
  if (nextFailed) return { verdict: 'stuck', why: 'next call failed' };
  if (r.asserted && /(^|; )verdict: /.test(note)) return { verdict: 'wrong-verdict', why: 'note: scene check failed' };
  return { verdict: 'ok', why: 'counts match, next call ok' };
}

export function isRed(v: Verdict, asserted: boolean, inCaps: boolean) {
  if (v === 'not-run') return true;
  if (!asserted) return false;
  if (v === 'double' || v === 'wrong-verdict') return true;
  return inCaps && (v === 'lost' || v === 'stuck');
}

export function judgeRecord(r: any): RunVerdict {
  const base = { id: String(r.id), subject: String(r.subject), run: Number(r.run), inCaps: r.inCaps !== false, asserted: !!r.asserted };
  if (r.kind === 'bench/1') {
    const j = judgeBench(r);
    return { ...base, cell: String(r.cell), source: String(r.source ?? 'grid'), kind: 'bench', ...j, red: isRed(j.verdict, base.asserted, base.inCaps) };
  }
  const cell = base.id.slice(base.subject.length + 1);
  const j = r.obs?.v === 'scene/1' ? judgeSceneObs(r) : judgeSceneLegacy(r);
  const after = r.human?.after ?? null;
  return { ...base, cell, source: 'scenes', kind: r.obs ? 'scene' : 'scene-legacy', ...j, red: isRed(j.verdict, base.asserted, base.inCaps), interventions: typeof r.interventions === 'number' ? r.interventions : 0, after, nextChainMs: null, inline: r.result };
}

// ---- per cell ----
export interface CellVerdict {
  id: string; subject: string; cell: string; source: string; runs: number; planned: number; inCaps: boolean; asserted: boolean;
  byVerdict: Record<Verdict, number>;
  /** wrong: a 틀림 run; stuck: a stuck run (no 틀림); open: fewer countable runs than planned; ok */
  status: 'wrong' | 'stuck' | 'open' | 'ok';
  stuckRate: number; interventionRate: number; personCleared: number;
  nextChainMsMedian: number | null;
  red: number;
}
const zero = () => Object.fromEntries(VERDICTS.map((v) => [v, 0])) as Record<Verdict, number>;
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function cellsOf(runs: RunVerdict[], plannedOf: (id: string) => number): CellVerdict[] {
  const by = new Map<string, RunVerdict[]>();
  for (const r of runs) { let l = by.get(r.id); if (!l) by.set(r.id, (l = [])); l.push(r); }
  const out: CellVerdict[] = [];
  for (const [id, l] of by) {
    const bv = zero(); for (const r of l) bv[r.verdict]++;
    const counted = l.filter((r) => !VOID.has(r.verdict));
    const planned = plannedOf(id);
    const status = l.some((r) => WRONG.has(r.verdict)) ? 'wrong' : bv.stuck ? 'stuck' : counted.length < planned ? 'open' : 'ok';
    out.push({
      id, subject: l[0].subject, cell: l[0].cell, source: l[0].source, runs: l.length, planned, inCaps: l[0].inCaps, asserted: l[0].asserted, byVerdict: bv, status,
      stuckRate: counted.length ? bv.stuck / counted.length : 0,
      interventionRate: counted.length ? counted.filter((r) => r.interventions > 0).length / counted.length : 0,
      personCleared: l.filter((r) => r.verdict === 'stuck' && r.after === 'ok').length,
      nextChainMsMedian: median(l.map((r) => r.nextChainMs).filter((x): x is number => typeof x === 'number')),
      red: l.filter((r) => r.red).length,
    });
  }
  return out;
}

/** Wilson 95% interval for k of n. */
export function wilson(k: number, n: number): [number, number] {
  if (!n) return [0, 1];
  const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), w = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - w) / d), Math.min(1, (c + w) / d)];
}

export function readRuns(files: string[]): any[] {
  const out: any[] = [];
  for (const f of files) for (const line of readFileSync(f, 'utf8').split('\n')) if (line.trim()) out.push(JSON.parse(line));
  return out;
}

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
export function summaryText(runs: RunVerdict[], cells: CellVerdict[]): string {
  const L: string[] = [];
  const sources = [...new Set(cells.map((c) => c.source))];
  L.push(`# lab checker (lab/judge/check.ts): ${runs.length} runs, ${cells.length} cells; sources: ${sources.join(', ')} (reported apart, never merged)`);
  L.push('# run verdict order: unverified, incomplete, not-run, double, wrong-verdict, lost, stuck, ok. 틀림 = lost + double + wrong-verdict.');
  L.push('# cell status: wrong (a 틀림 run) / stuck (a stuck run, no 틀림) / open (countable runs < planned) / ok');
  for (const src of sources) {
    L.push('', `## source: ${src}`);
    const subs = [...new Set(cells.filter((c) => c.source === src).map((c) => c.subject))];
    L.push(`${'subject'.padEnd(22)}cells  wrong  stuck  open  ok    | in-caps: cells wrong stuck | runs  틀림  rate [95% CI]        stuck runs  interventions  red`);
    for (const s of subs) {
      const cs = cells.filter((c) => c.source === src && c.subject === s); const ic = cs.filter((c) => c.inCaps);
      const rs = runs.filter((r) => r.source === src && r.subject === s && !VOID.has(r.verdict));
      const k = rs.filter((r) => WRONG.has(r.verdict)).length; const [lo, hi] = wilson(k, rs.length);
      const n = (st: string, l: CellVerdict[]) => l.filter((c) => c.status === st).length;
      L.push(`${s.padEnd(22)}${String(cs.length).padEnd(7)}${String(n('wrong', cs)).padEnd(7)}${String(n('stuck', cs)).padEnd(7)}${String(n('open', cs)).padEnd(6)}${String(n('ok', cs)).padEnd(6)}| ${String(ic.length).padEnd(6)}${String(n('wrong', ic)).padEnd(6)}${String(n('stuck', ic)).padEnd(6)}| ${String(rs.length).padEnd(6)}${String(k).padEnd(6)}${pct(rs.length ? k / rs.length : 0).padEnd(6)} [${pct(lo)}, ${pct(hi)}]`.padEnd(140) + `${String(rs.filter((r) => r.verdict === 'stuck').length).padEnd(12)}${String(rs.reduce((a, r) => a + r.interventions, 0)).padEnd(15)}${cs.reduce((a, c) => a + c.red, 0)}`);
    }
    const voids = runs.filter((r) => r.source === src && VOID.has(r.verdict));
    L.push(`void runs (not counted): ${voids.length}${voids.length ? ` — ${[...new Set(voids.map((r) => `${r.id} ${r.verdict}`))].slice(0, 12).join('; ')}` : ''}`);
  }
  return L.join('\n') + '\n';
}

export function check(files: string[], o: { out?: string; quiet?: boolean } = {}) {
  const recs = readRuns(files);
  const runs = recs.map(judgeRecord);
  const planned = new Map<string, number>();
  for (const r of recs) planned.set(String(r.id), Math.max(planned.get(String(r.id)) ?? 0, Number(r.of ?? 0) || 0));
  const maxRun = new Map<string, number>(); for (const r of runs) maxRun.set(r.id, Math.max(maxRun.get(r.id) ?? 0, r.run));
  const cells = cellsOf(runs, (id) => planned.get(id) || maxRun.get(id) || 1);
  const out = o.out ?? path.dirname(path.resolve(files[0]));
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, 'verdicts.jsonl'), runs.map((r) => JSON.stringify(r)).join('\n') + '\n');
  writeFileSync(path.join(out, 'cells.json'), JSON.stringify(cells, null, 1) + '\n');
  const text = summaryText(runs, cells);
  writeFileSync(path.join(out, 'summary.txt'), text);
  if (!o.quiet) process.stdout.write(text);
  return { runs, cells, red: runs.filter((r) => r.red).length, text };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const a = process.argv.slice(2); const files: string[] = []; let out: string | undefined; let quiet = false;
  for (let i = 0; i < a.length; i++) { if (a[i] === '--out') out = a[++i]; else if (a[i] === '--quiet') quiet = true; else files.push(a[i]); }
  if (!files.length) { console.error('usage: node lab/judge/check.ts <runs.jsonl> [more.jsonl ...] [--out DIR] [--quiet]'); process.exitCode = 4; }
  else { const r = check(files, { out, quiet }); process.exitCode = r.red ? 1 : 0; }
}
