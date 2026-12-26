// T3 harness smoke, BLIND: runs a few lab cells once per arm and prints ONLY harness facts, so that nothing about how an arm
// did (verdict, device value, interventions, next call, times) is seen before the package is pinned (criteria v5, T3-PLAN-R2).
//   node lab/t3/smoke.ts --subjects a,b [--cells k1,k2] [--scenes k1,k2] [--runs 1] [--module lab/subjects/t3/index-020.ts]
// Printed per run: `ok` when the harness did its job (the warm-up call went through, the cut point fired, the script reached
// the next call, every ok call went through the lab's proxy, no lab error), else which of these did not, and wiring errors
// (TypeError, ReferenceError, "is not a function", "Cannot read ...", export / import / join that threw). The records are not
// written anywhere. Wall seconds are printed per arm as a sum only (for the plan's hours); --slow also names runs over 10 wall
// seconds (an adapter that makes the lab wait by the wall clock is a harness problem).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stateHash } from '../../src/index.ts';
import { FakeChain, hex } from '../engine/fake-chain.ts';
import { hashTable } from '../engine/scenes.ts';
import { InProcessHost } from '../runners/fake.ts';
import { runBenchCell } from '../bench/cell.ts';
import { readGrid, expand, selectCells, plan as gridPlan } from '../bench/spec.ts';
import type { LabRun } from '../engine/host.ts';
import { SCENES, planOf, runScript } from './sources.ts';

const WIRING = /TypeError|ReferenceError|SyntaxError|is not a function|Cannot (read|access|find)|is not defined|lab error|(export|import) failed|app join:|warm-up|not reached|devnet:|cannot import/;
/** The harness facts of one run record; [] = the harness did its job. Never says how the arm did. */
export function harnessFacts(r: any): string[] {
  const o = r.obs; const out: string[] = [];
  if (o.cut && o.cut.reached === false) out.push('cut point not reached');
  if (!o.next) out.push('the script did not reach the next call');
  if (o.okCalls > 0 && o.submits < o.okCalls) out.push('a call went around the proxy');
  for (const n of o.notes ?? []) if (WIRING.test(n)) out.push(n);
  for (const e of [o.cutCall?.error, o.next?.error]) if (e && /TypeError|ReferenceError|is not a function|Cannot (read|access)|is not defined/.test(e)) out.push(e);
  return out;
}

async function main(argv: string[]) {
  let module = path.join('lab', 'subjects', 't3', 'index.ts'), names: string[] = [], cells: string[] = [], scenes: string[] = [], runs = 1, slow = false;
  for (let i = 0; i < argv.length; i++) { const k = argv[i]; if (k === '--subjects') names = argv[++i].split(','); else if (k === '--module') module = argv[++i]; else if (k === '--cells') cells = argv[++i].split(','); else if (k === '--scenes') scenes = argv[++i].split(','); else if (k === '--runs') runs = Number(argv[++i]); else if (k === '--slow') slow = true; }
  const m = await import(pathToFileURL(path.resolve(module === path.join('lab', 'subjects', 't3', 'index.ts') ? fileURLToPath(new URL('../subjects/t3/index.ts', import.meta.url)) : module)).href); const grid = readGrid();
  const picked = cells.length ? selectCells(expand(grid).cells, cells) : []; const defs = scenes.length ? SCENES.filter((d) => scenes.includes(d.key) || scenes.includes('all')) : [];
  const root = mkdtempSync(path.join(tmpdir(), 'cg-t3-smoke-'));
  const lab: LabRun = { chain: new FakeChain(), marker: `LAB-MARKER-${hex(12)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: `02${hex(32)}`, privateStateId: 'lab-ps', circuitId: 'increment' }, root };
  const table = hashTable(lab.marker, stateHash); let bad = 0;
  try {
    for (const n of names) {
      const subject = m.subjects[n]; if (!subject) throw new Error(`no subject ${n}`);
      const host = new InProcessHost(subject, lab); const t0 = performance.now(); let k = 0;
      const say = (r: any) => { k++; const f = harnessFacts(r); if (slow && r.ms > 10_000) console.log(`${n} ${r.cell} #${r.run}: ${Math.round(r.ms / 1000)} s of wall time`); if (f.length) { bad++; console.log(`${n} ${r.cell} #${r.run}: HARNESS ${f.join(' | ')}`); } };
      for (let run = 1; run <= runs; run++) {
        for (const cell of picked) say(await runBenchCell({ lab, host, subject, table, grid, plan: gridPlan(grid, cell, run, runs), method: 'block' }));
        for (const def of defs) { const plan = planOf(def, run, runs, grid.blockMs); say(def.script === 'cell' ? await runBenchCell({ lab, host, subject, table, grid, plan, method: 'block', source: def.source }) : await runScript({ lab, host, subject, table, def, plan, outageCalls: grid.outageCalls, outageMs: grid.outageMs })); }
      }
      await host.dispose().catch(() => {});
      console.log(`${n}: ${k} runs, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
  console.log(bad ? `smoke: ${bad} run(s) with a harness fact` : 'smoke: the harness did its job in every run');
  process.exit(bad ? 1 : 0);
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv.slice(2)).catch((e) => { console.error(e); process.exit(2); });
