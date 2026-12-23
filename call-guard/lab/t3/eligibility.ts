// T2b (criteria T2 "적격 확인"): a direct implementation counts as an arm (B5) only after a normal call and a reload, 5 runs each on
// devnet, with nothing lost. Does not involve call-guard, so it may run before the package is pinned.
//   node lab/t3/eligibility.ts plan > plan.jsonl
//   node lab/t3/devnet.ts run --plan plan.jsonl --out DIR
//   node lab/t3/eligibility.ts judge --dir DIR [--json FILE]     (reads the sealed checker's verdicts.jsonl)
// Eligible: in both scenes 5 counted runs, none of them lost / double / wrong-verdict. A void run (the cut point was not
// reached, ...) leaves the scene short: not eligible until it is run. stuck and person steps are printed, not judged here.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const T2B_SEED = 't2b/1'; // the order only; nothing is sampled
export const T2B_RUNS = 5;
export const T2B_ARMS = ['diy1', 'diy2', 'diy3', 'diy4', 'diy5'];
export const T2B_SCENES = ['E-normal', 'E-reload'];
const LOST = new Set(['lost', 'double', 'wrong-verdict']), VOID = new Set(['not-run', 'unverified', 'incomplete']);
const h = (s: string) => createHash('sha256').update(s).digest('hex');

export function eligibilityPlan() {
  const out: { subject: string; cell: string; run: number; of: number }[] = [];
  for (let run = 1; run <= T2B_RUNS; run++) for (const cell of T2B_SCENES)
    for (const subject of [...T2B_ARMS].sort((a, b) => h(`${T2B_SEED}|${cell}|${run}|${a}`).localeCompare(h(`${T2B_SEED}|${cell}|${run}|${b}`)))) out.push({ subject, cell, run, of: T2B_RUNS });
  return out;
}
export function judgeEligibility(verdicts: { subject: string; cell: string; verdict: string; interventions: number }[]) {
  return T2B_ARMS.map((subject) => {
    const scenes = Object.fromEntries(T2B_SCENES.map((cell) => {
      const l = verdicts.filter((v) => v.subject === subject && v.cell === cell); const n = l.filter((v) => !VOID.has(v.verdict));
      return [cell, { counted: n.length, lost: n.filter((v) => LOST.has(v.verdict)).length, stuck: n.filter((v) => v.verdict === 'stuck').length, interventionRuns: n.filter((v) => v.interventions > 0).length, void: l.length - n.length }];
    }));
    return { subject, scenes, eligible: Object.values(scenes).every((s) => s.counted >= T2B_RUNS && s.lost === 0) };
  });
}
if (process.argv[1] && import.meta.url === `file://${path.resolve(process.argv[1])}`) {
  const a = process.argv.slice(2); const get = (k: string) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : undefined; };
  if (a[0] === 'plan') process.stdout.write(eligibilityPlan().map((x) => JSON.stringify(x)).join('\n') + '\n');
  else if (a[0] === 'judge') {
    const r = judgeEligibility(readFileSync(path.join(get('--dir')!, 'verdicts.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)));
    for (const x of r) console.log(`${x.subject}: ${x.eligible ? 'eligible' : 'NOT eligible (기본 미달)'} — ${Object.entries(x.scenes).map(([k, s]) => `${k} counted ${s.counted}/${T2B_RUNS}, lost ${s.lost}, stuck ${s.stuck}, person ${s.interventionRuns}, void ${s.void}`).join('; ')}`);
    const f = get('--json'); if (f) writeFileSync(f, JSON.stringify({ runsPerScene: T2B_RUNS, arms: r, eligible: r.filter((x) => x.eligible).map((x) => x.subject) }, null, 1) + '\n');
  } else { console.error('eligibility: plan | judge --dir DIR [--json FILE]'); process.exitCode = 4; }
}
