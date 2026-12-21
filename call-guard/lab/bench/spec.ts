// LAB4 bench grid (docs/gate3/BENCH.md, TEST-DESIGN 2.2): reads the sealed `bench-grid` block of BENCH.md and expands it
// into cells (stage × cut × follow, minus the excluded combinations, plus the normal cells) and per-run cut times.
// The cut time of a run is uniform in [0, 1) from sha256("bench/1|<seed>|<cell>|<run>"): the same for every subject
// (paired), never chosen by hand. A stage's u is mapped onto the lab's sub-points of that stage (BENCH.md 3).
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Caps } from '../engine/contract.ts';
import type { BenchKind, BenchPoint } from '../engine/proxy.ts';

export const BENCH_MD = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'gate3', 'BENCH.md');

export interface BenchStage { id: string; ko: string; points?: [BenchPoint, number][]; pointsFor?: Record<string, [BenchPoint, number][]>; time?: 'in-block-wait' }
export interface BenchCutKind { id: BenchKind; ko: string; dead: boolean }
export interface BenchFollow { id: Follow; ko: string; needs: (keyof Caps)[] }
export type Follow = 'reopen' | 'other-tab' | 'backup-import' | 'other-device';
export interface BenchGrid {
  version: 'bench/1'; seed: string; runsPerCell: number; blockMs: number; outageCalls: number; outageMs: number;
  stages: BenchStage[]; cuts: BenchCutKind[]; follows: BenchFollow[]; stageNeeds: Record<string, (keyof Caps)[]>;
  normal: { id: string; ko: string; follows: Follow[] };
  excluded: { stage: string; cut: string; follow: string; why: string }[];
}
export interface BenchCell {
  /** <stage>.<cut>.<follow>; normal cells N.none.<follow> */
  key: string; stage: string; cut: BenchKind | 'none'; follow: Follow; needs: (keyof Caps)[];
}
export interface BenchRunPlan { cell: BenchCell; run: number; of: number; u: number | null; point: BenchPoint | null; offsetMs?: number }

/** The `bench-grid` block of BENCH.md (or of the text given). */
export function readGrid(text = readFileSync(BENCH_MD, 'utf8')): BenchGrid {
  const m = /```bench-grid\n([\s\S]*?)\n```/.exec(text);
  if (!m) throw new Error('BENCH.md has no ```bench-grid block');
  const g = JSON.parse(m[1]) as BenchGrid;
  if (g.version !== 'bench/1') throw new Error(`BENCH.md grid version ${g.version}, this generator reads bench/1`);
  return g;
}

const match = (pat: string, v: string) => pat === '*' || pat === v;
export function excludedBy(g: BenchGrid, stage: string, cut: string, follow: string) {
  return g.excluded.find((x) => match(x.stage, stage) && match(x.cut, cut) && match(x.follow, follow));
}

/** Every cell of the grid, in a fixed order: the normal cells first, then stage × cut × follow. */
export function expand(g: BenchGrid): { cells: BenchCell[]; excluded: { key: string; why: string }[] } {
  const cells: BenchCell[] = []; const excluded: { key: string; why: string }[] = [];
  const fNeeds = (f: string) => g.follows.find((x) => x.id === f)!.needs;
  for (const f of g.normal.follows) cells.push({ key: `${g.normal.id}.none.${f}`, stage: g.normal.id, cut: 'none', follow: f, needs: [...fNeeds(f)] });
  for (const s of g.stages) for (const c of g.cuts) for (const f of g.follows) {
    const key = `${s.id}.${c.id}.${f.id}`;
    const x = excludedBy(g, s.id, c.id, f.id);
    if (x) { excluded.push({ key, why: x.why }); continue; }
    cells.push({ key, stage: s.id, cut: c.id, follow: f.id, needs: [...new Set([...(g.stageNeeds[s.id] ?? []), ...f.needs])] });
  }
  return { cells, excluded };
}

/** The run's uniform number in [0, 1): first 13 hex digits of sha256("bench/1|<seed>|<cell>|<run>") / 16^13. */
export function uOf(seed: string, key: string, run: number): number {
  const h = createHash('sha256').update(`bench/1|${seed}|${key}|${run}`).digest('hex');
  return parseInt(h.slice(0, 13), 16) / 16 ** 13;
}

/** A stage's sub-point for u (BENCH.md 3): weighted intervals in order; S4 is chain time (offset = u × blockMs). */
export function pointOf(g: BenchGrid, stage: string, cut: string, u: number): { point: BenchPoint; offsetMs?: number } {
  const s = g.stages.find((x) => x.id === stage);
  if (!s) throw new Error(`bench: no stage ${stage}`);
  if (s.time) return { point: s.time, offsetMs: Math.floor(u * g.blockMs) };
  const pts = s.pointsFor?.[cut] ?? s.points!;
  const total = pts.reduce((a, [, w]) => a + w, 0);
  let acc = 0;
  for (const [p, w] of pts) { acc += w / total; if (u < acc) return { point: p }; }
  return { point: pts[pts.length - 1][0] };
}

export function plan(g: BenchGrid, cell: BenchCell, run: number, of: number): BenchRunPlan {
  if (cell.cut === 'none') return { cell, run, of, u: null, point: null };
  const u = uOf(g.seed, cell.key, run);
  const p = pointOf(g, cell.stage, cell.cut, u);
  return { cell, run, of, u, point: p.point, ...(p.offsetMs !== undefined ? { offsetMs: p.offsetMs } : {}) };
}

/** `--bench-cells` filter: exact keys, or patterns with * per part (S4.*.reopen, N.*.*). */
export function selectCells(cells: BenchCell[], filter?: string[]): BenchCell[] {
  if (!filter?.length) return cells;
  const ok = (key: string, pat: string) => { const a = key.split('.'), b = pat.split('.'); return b.length === 3 && b.every((x, i) => x === '*' || x === a[i]); };
  return cells.filter((c) => filter.some((p) => p === c.key || ok(c.key, p)));
}
