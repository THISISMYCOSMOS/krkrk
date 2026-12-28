// The devnet layer of T3 for 0.2.0: the arms cg-start-020 (backup: 'remind', the old behaviour) and obr on one bench cell, five times each, one after the other,
// over the sealed runner's own parts (lab/t3/devnet.ts: providers, chain, host, cell script, judge; docs/gate3/SEALS.md, nothing of it is changed). That file's list of
// arms has the pinned 0.1.1 only, so its loop is repeated here with the new arm. The plan is docs/gate3's: test/logs/gate3-T3-R4/devnet-plan.jsonl with the arm renamed.
//   node test/measure/t3-devnet.ts --cell CS3 --out DIR [--runs 5] [--arms cg-start-020,obr]    env: T3_WORK (one per process), T3_APP, T3_SEED_NO, CG_020_DIST
// Resumable: a plan line that is in DIR/runs.jsonl is not run again. A warm-up that failed before any cut is void (DIR/voided.jsonl), twice at most.
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { inspect } from 'node:util';
import { DEVNET, DevnetChain, DevnetHost, INDEXER, PSID, WORK, compiled, counterTable, deploy, devnetSdk, devnetSubjects, planFor, realProviders, type PlanLine } from '../../lab/t3/devnet.ts';
import { runDevnetCell } from '../../lab/t3/devnet-cell.ts';
import { cgStart020Subject, CG_020_FROM } from '../../lab/subjects/t3/cg-start-020.ts';
import { readGrid } from '../../lab/bench/spec.ts';
import { check } from '../../lab/judge/check.ts';
import { stateHash } from '../../src/index.ts';
import type { LabRun } from '../../lab/engine/host.ts';

export const PLAN = path.join(import.meta.dirname, '../logs/gate3-T3-R4/devnet-plan.jsonl');
/** The lines of one cell, or of all of them, with the arm's name of this version. */
export const planLines = (cell?: string): PlanLine[] => readFileSync(PLAN, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as PlanLine).filter((l) => !cell || l.cell === cell).map((l) => ({ ...l, subject: l.subject === 'cg-start' ? 'cg-start-020' : l.subject }));

if (import.meta.main) {
  const arg = (k: string, d?: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; }, cell = arg('--cell')!, out = arg('--out')!, arms = arg('--arms', 'cg-start-020,obr')!.split(','), most = Number(arg('--runs', '5'));
  mkdirSync(out, { recursive: true }); mkdirSync(WORK, { recursive: true });
  const initial = { privateCounter: 0 }, runs = path.join(out, 'runs.jsonl'), read = (f: string): any[] => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []), lines = planLines(cell).filter((l) => arms.includes(l.subject) && l.run <= most);
  if (!lines.length) throw new Error(`the plan has no ${cell}`);
  let seedNo = Number(process.env.T3_SEED_NO ?? 1), real = await realProviders(seedNo); const other = async () => { seedNo = (seedNo % 3) + 1; await real.wallet.stop().catch(() => {}); real = await realProviders(seedNo); };
  for (let n = 0; !real.address; n++) try { real.address = await deploy(real); console.log(`deployed ${real.address}`); } catch (e: any) { if (n === 5 || !inspect(e, { depth: 8 }).includes('Custom error: 196')) throw e; console.log(`the deployment: seed ${seedNo} in use, the next one`); await other(); }
  const subs: Record<string, any> = { ...devnetSubjects(), 'cg-start-020': cgStart020Subject({ stateHash, devnet: { compiledContract: compiled, initial, indexerUri: INDEXER } }) }, grid = readGrid(), table = counterTable(), sdk = devnetSdk(); let voids = 0;
  console.log(`package: ${CG_020_FROM.href}`);
  for (const [i, line] of lines.entries()) {
    if (read(runs).some((r) => r.subject === line.subject && r.run === line.run && r.cell === line.cell)) { console.log(`had ${line.subject} ${cell} #${line.run}`); continue; }
    const { plan, source } = planFor(line, grid), t = Date.now(); let rec: any;
    for (let attempt = 0; ; attempt++) {
      const chain = new DevnetChain(real), lab: LabRun = { chain: null as any, marker: 'devnet-counter', scope: real.coin, timing: { waitMs: DEVNET.waitMs, pollMs: DEVNET.pollMs, ttlMarginMs: DEVNET.ttlMarginMs }, contract: { address: real.address, privateStateId: PSID, circuitId: 'increment' }, root: path.join(WORK, 'runs') };
      const host = new DevnetHost(subs[line.subject], lab, real, chain, sdk, path.join(lab.root, `${process.pid}-${i}-${attempt}`));
      rec = await runDevnetCell({ lab, chain, host, subject: subs[line.subject], table, grid, plan, method: 'block', source, timeoutMs: DEVNET.callTimeoutMs, initial }); Object.assign(rec, { plan: i, seedNo, attempt, package: CG_020_FROM.href }); await host.dispose();
      const failed = !rec.obs.cutCall && (rec.obs.notes ?? []).some((n: string) => /warm-up call failed|lab error/.test(n)); if (!failed || attempt === 2) break;
      voids++; appendFileSync(path.join(out, 'voided.jsonl'), `${JSON.stringify(rec)}\n`); console.log(`void: ${line.subject} ${cell} #${line.run}: ${rec.obs.notes.slice(-1)}`);
      if (JSON.stringify(rec.obs).includes('Custom error: 196')) await other();
    }
    appendFileSync(runs, `${JSON.stringify(rec)}\n`); console.log(`ran ${line.subject} ${cell} #${line.run} in ${Math.round((Date.now() - t) / 1000)} s`);
  }
  check([runs], { out, quiet: true }); await real.wallet.stop().catch(() => {}); rmSync(path.join(WORK, 'runs'), { recursive: true, force: true });
  const vs = read(path.join(out, 'verdicts.jsonl')); for (const v of vs) console.log(`verdict ${v.subject} ${v.cell} #${v.run} ${v.verdict} interventions ${v.interventions} next ${v.nextChainMs}`);
  console.log(`= {"runs":${vs.length},"voids":${voids}}`); process.exit(0);
}
