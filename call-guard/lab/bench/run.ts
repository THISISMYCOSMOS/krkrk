// LAB4 bench runner: subjects × runs × cells of BENCH.md (lab/bench/spec.ts) on one method's host. Writes raw run
// records only; verdicts are the checker's (lab/judge/check.ts reads the runs.jsonl this produces).
import type { LabSubject, Method } from '../engine/contract.ts';
import type { Host, LabRun } from '../engine/host.ts';
import { runBenchCell, type BenchRecord } from './cell.ts';
import { plan, type BenchCell, type BenchGrid } from './spec.ts';

export interface BenchRunOptions {
  grid: BenchGrid; cells: BenchCell[]; subjects: LabSubject[]; runs: number; method: Method;
  lab: LabRun; table: Map<string, number>;
  host(method: Method, subject: LabSubject): Promise<Host>;
  onRun?(r: BenchRecord): void;
}

export async function runBench(o: BenchRunOptions): Promise<BenchRecord[]> {
  const out: BenchRecord[] = [];
  for (const subject of o.subjects) {
    const host = await o.host(o.method, subject);
    try {
      for (let run = 1; run <= o.runs; run++) for (const cell of o.cells) {
        const r = await runBenchCell({ lab: o.lab, host, subject, table: o.table, grid: o.grid, plan: plan(o.grid, cell, run, o.runs), method: o.method });
        out.push(r); o.onRun?.(r);
      }
    } finally { await host.dispose().catch(() => {}); }
  }
  return out;
}
