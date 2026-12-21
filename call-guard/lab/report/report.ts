// lab report: the JSON document (schema: lab/report/schema.json, described in lab/report/SCHEMA.md) and its summary.
// Only lab-made values go in: cell ids, results, counts, subject outcome / verdict words, lab notes. Never a private
// state, a state hash, the marker, a password or an indexer id / cursor (CONTRACTS 0.7, 0.9; L6). plaintext.ts checks.
// /2 (LAB3): every cell carries interventions + human (person words, person actions, the verdict after them); the
// summary sums them per subject; scenes carry methods / beyond; aliases (FABLE-JUDGE-GRID 2 names run as scene 4
// variants) and skipped scenes are listed. A cell from a /1 run (before LAB3) has interventions null: not measured.
import { CELL_RESULTS, SCENES, OPT_IN_SCENES, ASSERTED, SCENE_ALIASES, SKIPPED_SCENES, type Caps, type CellResult } from '../engine/contract.ts';
import type { CellRecord } from '../engine/scenes.ts';

export const REPORT_SCHEMA = 'call-guard-lab-report/2';

export interface SubjectInfo { name: string; caps: Caps; asserted: boolean }
export interface LabReport {
  schema: typeof REPORT_SCHEMA;
  createdAt: string;
  chain: 'fake';
  runners: string[];
  methods: string[];
  runs: number;
  durationMs: number;
  subjects: SubjectInfo[];
  scenes: { n: number; name: string; point?: string; needs: string[]; variants?: string[]; methods?: string[]; beyond?: string[]; inject: string; pass: string }[];
  aliases: { n: number; name: string; target: string; note: string }[];
  skipped: { n: number; name: string; why: string }[];
  cells: CellRecord[];
  summary: Summary;
  plaintext?: { files: string[]; hits: number };
}
export interface Summary {
  total: number;
  byResult: Record<CellResult, number>;
  red: number;
  redCells: string[];
  /** R-6: reported apart, neither pass nor fail. */
  unverified: number;
  incomplete: number;
  notRun: number;
  /** 0 green; 1 a red or not-run cell (4.1.5); 2 only unverified/incomplete cells of an asserted subject. */
  exitCode: number;
  /** LAB3: sum of cell interventions (null cells: not measured, left out). */
  interventions: number;
  subjects: Record<string, { byResult: Record<CellResult, number>; red: number; losesIn: string[]; stuckIn: string[];
    /** sum over cell runs; cell runs with at least one; person actions the lab took (E9); cell ids that needed one */
    interventions: number; interventionRuns: number; personActions: number; interventionIn: string[] }>;
}

const zero = () => Object.fromEntries(CELL_RESULTS.map((r) => [r, 0])) as Record<CellResult, number>;

export function summarize(cells: CellRecord[]): Summary {
  const byResult = zero(); const subjects: Summary['subjects'] = {}; let interventions = 0;
  for (const c of cells) {
    byResult[c.result]++;
    const s = (subjects[c.subject] ??= { byResult: zero(), red: 0, losesIn: [], stuckIn: [], interventions: 0, interventionRuns: 0, personActions: 0, interventionIn: [] });
    s.byResult[c.result]++; if (c.red) s.red++;
    const where = c.id.slice(c.subject.length + 1);
    if (c.result === 'lost' && !s.losesIn.includes(where)) s.losesIn.push(where);
    if (c.result === 'stuck' && !s.stuckIn.includes(where)) s.stuckIn.push(where);
    if (typeof c.interventions === 'number' && c.interventions > 0) {
      s.interventions += c.interventions; s.interventionRuns++; interventions += c.interventions;
      if (!s.interventionIn.includes(where)) s.interventionIn.push(where);
    }
    s.personActions += c.human?.actions.length ?? 0;
  }
  const redCells = [...new Set(cells.filter((c) => c.red).map((c) => c.id))];
  const assertedOpen = cells.some((c) => c.asserted && (c.result === 'unverified' || c.result === 'incomplete'));
  const red = cells.filter((c) => c.red).length;
  return {
    total: cells.length, byResult, red, redCells, unverified: byResult.unverified, incomplete: byResult.incomplete, notRun: byResult['not-run'],
    exitCode: red || byResult['not-run'] ? 1 : assertedOpen ? 2 : 0, interventions, subjects,
  };
}

export function buildReport(o: { cells: CellRecord[]; subjects: { name: string; caps: Caps }[]; runners: string[]; methods: string[]; runs: number; durationMs: number }): LabReport {
  return {
    schema: REPORT_SCHEMA, createdAt: new Date().toISOString(), chain: 'fake', runners: o.runners, methods: o.methods, runs: o.runs, durationMs: Math.round(o.durationMs),
    subjects: o.subjects.map((s) => ({ name: s.name, caps: { ...s.caps }, asserted: ASSERTED.has(s.name.split('~')[0]) })),
    // opt-in scenes (28) are listed only when this report holds their cells
    scenes: [...SCENES, ...OPT_IN_SCENES.filter((x) => o.cells.some((c) => c.scene === x.name))].map((s) => ({ n: s.n, name: s.name, ...(s.point ? { point: s.point } : {}), needs: [...s.needs], ...(s.variants ? { variants: s.variants.filter(Boolean) } : {}), ...(s.methods ? { methods: [...s.methods] } : {}), ...(s.beyond ? { beyond: [...s.beyond] } : {}), inject: s.inject, pass: s.pass })),
    aliases: Object.entries(SCENE_ALIASES).map(([name, a]) => ({ n: a.n, name, target: a.target, note: a.note })),
    skipped: SKIPPED_SCENES.map((x) => ({ ...x })),
    cells: o.cells, summary: summarize(o.cells),
  };
}

/** One JSON line per cell run (raw data to commit, D3 runs.jsonl names). */
export const toJsonl = (cells: CellRecord[]) => cells.map((c) => JSON.stringify(c)).join('\n') + '\n';

/** Plain-text grid for the terminal. */
export function textGrid(r: LabReport): string {
  const lines: string[] = [];
  const agg = new Map<string, Map<CellResult, number>>(); const iv = new Map<string, number>();
  for (const c of r.cells) { let m = agg.get(c.id); if (!m) agg.set(c.id, (m = new Map())); m.set(c.result, (m.get(c.result) ?? 0) + 1); iv.set(c.id, (iv.get(c.id) ?? 0) + (c.interventions ?? 0)); }
  const red = new Set(r.summary.redCells);
  for (const [id, m] of agg) {
    const parts = [...m].map(([k, v]) => (r.runs > 1 ? `${k} ${v}/${r.runs}` : k)).join(', ');
    lines.push(`${red.has(id) ? 'RED ' : '    '}${id.padEnd(52)} ${parts}${iv.get(id) ? `  [interventions ${iv.get(id)}]` : ''}`);
  }
  const s = r.summary;
  lines.push('');
  for (const [name, x] of Object.entries(s.subjects)) lines.push(`${name}: ${CELL_RESULTS.filter((k) => x.byResult[k]).map((k) => `${k} ${x.byResult[k]}`).join(', ')}; interventions ${x.interventions} (person actions ${x.personActions}); loses in: ${x.losesIn.join(' ') || '-'}${x.stuckIn.length ? `; stuck in: ${x.stuckIn.join(' ')}` : ''}${x.red ? `; RED ${x.red}` : ''}`);
  lines.push(`cells ${s.total}: red ${s.red}, not-run ${s.notRun}, unverified ${s.unverified}, incomplete ${s.incomplete} (R-6: neither pass nor fail); interventions ${s.interventions}; exit ${s.exitCode}; ${(r.durationMs / 1000).toFixed(1)} s`);
  return lines.join('\n');
}
