// call-guard lab: the loss tester. Runs subjects through the scenes (1–21, 23–26; 22 = a scene 4 variant) on a fake chain and writes the grid.
//
//   node lab/cli.ts [lab] [options]            (npx call-guard lab, once bin/call-guard.ts dispatches "lab" here)
//     --runner fake|kill|tab|all   fake (default) = scenes 1–9 and 19–26 @block in-process; kill = @kill (child processes);
//                                  tab = @tab (Chromium, needs Playwright: PLAYWRIGHT_PATH); all = the three
//     --subjects a,b               built-in: plain-sdk, call-guard (default both); registered (lab/subjects): memory-sdk,
//                                  journal-c, official-best, vault-guard-portable; every runner (fake, kill, tab) runs them
//     --subject-module <file>      also load subjects from a module (default export LabSubject or `subjects` record; in-process and kill runners)
//     --subject-page <file>        the browser binding of those subjects for --runner tab (same export shape, bundled into the tab page)
//     --scenes x,y                 scene names (and/or baseline); name#variant for one variant, name# for none; default all
//     --runs N                     runs per cell (default 1)
//     --out DIR                    report folder (default ./lab-report): report.json, report.html, runs.jsonl
//     --mutants [M1,M3,...]        L4: run the grid on broken guards (copies of src/ with test/mutants.ts patches)
//     --bench                      LAB4: the bench grid of docs/gate3/BENCH.md (stage × cut × follow + normal cells, seeded cut
//                                  times) instead of the scenes; raw runs.jsonl, then the separate checker (lab/judge/check.ts)
//                                  reads it back and writes verdicts.jsonl, cells.json, summary.txt. --runs default: BENCH.md's
//     From the installed package only --runner fake and kill work; tab, all, --bench and --mutants need the repository.
//     --bench-cells a,b            only these bench cells (S4.kill.reopen, patterns with * per part: S4.*.*, N.*.*)
//     --quiet                      only the summary line
// Exit: 0 green; 1 a red or not-run cell (4.1.5) / a mutant without a red cell; 2 only unverified/incomplete cells
// of an asserted subject (R-6); 3 a report file holds a secret (L6); 4 usage.
import { existsSync, realpathSync, mkdirSync, writeFileSync, mkdtempSync, rmSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stateHash } from '../src/index.ts';
import { FakeChain, hex } from './engine/fake-chain.ts';
import { runGrid } from './engine/grid.ts';
import { hashTable } from './engine/scenes.ts';
import { builtinSubjects, nodeGuardEnv, LAB_JOURNAL_PASSWORD } from './engine/reference/node.ts';
import { callGuardSubject } from './engine/reference/call-guard.ts';
import { LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD } from './subjects/passwords.ts';
import { LAB_MUTANTS, loadGuardCopy } from './engine/mutants.ts';
import { InProcessHost } from './runners/fake.ts';
import { NodeKillHost } from './runners/node-kill.ts';
import { SCENE_ALIASES, sceneByName, type LabSubject, type Method } from './engine/contract.ts';
import type { LabRun, Host } from './engine/host.ts';
import type { CellRecord } from './engine/scenes.ts';
import { buildReport, textGrid, toJsonl, type LabReport } from './report/report.ts';
import { renderHtml } from './report/html.ts';
import { secretsOf, scanFiles, scanText } from './report/plaintext.ts';

/** This file. Set before main() runs below: `node lab/cli.ts lab` reads it at once (repoOnly). */
export const LAB_CLI = fileURLToPath(import.meta.url);
const USAGE = 'usage: call-guard lab [--runner fake|kill|tab|all] [--subjects plain-sdk,call-guard,...] [--subject-module file] [--subject-page file] [--scenes a,b[#variant]] [--runs N] [--out DIR] [--mutants [ids]] [--bench [--bench-cells a,b]] [--quiet]';
const RUNNERS: Record<string, Method[]> = { fake: ['block'], kill: ['kill'], tab: ['tab'], all: ['block', 'kill', 'tab'] };

export interface LabOptions { runner: string; subjects?: string[]; subjectModule?: string; subjectPage?: string; scenes?: string[]; runs: number; runsGiven?: boolean; out: string; mutants?: string[] | true; quiet: boolean; bench?: boolean; benchCells?: string[] }

export function parseArgs(argv: string[]): LabOptions | string {
  const a = argv[0] === 'lab' ? argv.slice(1) : argv.slice();
  const o: LabOptions = { runner: 'fake', runs: 1, out: 'lab-report', quiet: false };
  for (let i = 0; i < a.length; i++) {
    const k = a[i]; const v = () => { const x = a[++i]; if (x === undefined || x.startsWith('--')) throw new Error(`${k} needs a value`); return x; };
    try {
      if (k === '--runner') { o.runner = v(); if (!RUNNERS[o.runner]) return `unknown runner ${o.runner}`; }
      else if (k === '--subjects') o.subjects = v().split(',').map((s) => s.trim()).filter(Boolean);
      else if (k === '--subject-module') o.subjectModule = path.resolve(v());
      else if (k === '--subject-page') o.subjectPage = path.resolve(v());
      else if (k === '--scenes') o.scenes = v().split(',').map((s) => s.trim()).filter(Boolean);
      else if (k === '--runs') { o.runs = Number(v()); o.runsGiven = true; if (!Number.isInteger(o.runs) || o.runs < 1) return '--runs must be a whole number >= 1'; }
      else if (k === '--bench') o.bench = true;
      else if (k === '--bench-cells') o.benchCells = v().split(',').map((s) => s.trim()).filter(Boolean);
      else if (k === '--out') o.out = v();
      else if (k === '--mutants') { const x = a[i + 1]; if (x && !x.startsWith('--')) { o.mutants = x.split(','); i++; } else o.mutants = true; }
      else if (k === '--quiet') o.quiet = true;
      else if (k === '--help' || k === '-h') return 'help';
      else return `unknown option ${k}`;
    } catch (e: any) { return e.message; }
  }
  // FABLE-JUDGE-GRID 2 names that LAB2 already runs as scene 4 chain variants (22, 23's cut half)
  if (o.scenes) o.scenes = o.scenes.map((s) => SCENE_ALIASES[s]?.target ?? s);
  for (const s of o.scenes ?? []) {
    if (s === 'baseline') continue;
    const [n, v] = s.split('#'); const sc = sceneByName(n); // opt-in scenes (28) only by name
    if (!sc) return `unknown scene ${s}`;
    if (v !== undefined && !(sc.variants ?? ['']).includes(v)) return `unknown variant ${s} (have: ${(sc.variants ?? ['']).map((x) => `${n}#${x}`).join(', ')})`;
  }
  return o;
}

function newLab(root: string): LabRun {
  return { chain: new FakeChain(), marker: `LAB-MARKER-${hex(12)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: `02${hex(32)}`, privateStateId: 'lab-ps', circuitId: 'increment' }, root };
}

async function hostFor(method: Method, subject: LabSubject, lab: LabRun, o: LabOptions): Promise<Host> {
  if (method === 'block') return new InProcessHost(subject, lab);
  if (method === 'kill') return new NodeKillHost(subject.name, lab, { subjectModule: o.subjectModule });
  const { ChromiumHost } = await import('./runners/chromium.ts');
  return ChromiumHost.start(subject.name, lab, { subjectPage: o.subjectPage });
}

async function loadSubjects(o: LabOptions): Promise<LabSubject[]> {
  const all: Record<string, LabSubject> = { ...builtinSubjects() };
  // the registered subjects (lab/subjects/index.ts) load only when asked for: they pull the official Level provider
  if ((o.subjects ?? []).some((n) => !all[n])) Object.assign(all, (await import('./subjects/index.ts')).subjects);
  if (o.subjectModule) {
    const m = await import(pathToFileURL(o.subjectModule).href);
    const list: LabSubject[] = m.default?.open ? [m.default] : Object.values(m.subjects ?? m).filter((s: any) => s?.open) as LabSubject[];
    for (const s of list) all[s.name] = s;
  }
  const names = o.subjects ?? Object.keys(all);
  return names.map((n) => { const s = all[n]; if (!s) throw new Error(`no subject ${n} (have: ${Object.keys(all).join(', ')})`); return s; });
}

function writeReport(r: LabReport, out: string, secrets: ReturnType<typeof secretsOf>, extraText = ''): number {
  mkdirSync(out, { recursive: true });
  const files = { json: path.join(out, 'report.json'), html: path.join(out, 'report.html'), jsonl: path.join(out, 'runs.jsonl') };
  writeFileSync(files.jsonl, toJsonl(r.cells));
  const scanned = [files.json, files.html, files.jsonl].map((f) => path.basename(f));
  r.plaintext = { files: scanned, hits: 0 };
  writeFileSync(files.json, JSON.stringify(r, null, 2) + '\n');
  writeFileSync(files.html, renderHtml(r));
  const hits = scanFiles(Object.values(files), secrets).filter((x) => x.hits.length);
  const textHits = scanText(extraText, secrets);
  r.plaintext.hits = hits.reduce((n, x) => n + x.hits.length, 0) + textHits.length;
  writeFileSync(files.json, JSON.stringify(r, null, 2) + '\n');
  for (const h of hits) console.error(`lab: PLAINTEXT ${path.basename(h.file)} holds: ${h.hits.join(', ')}`);
  if (textHits.length) console.error(`lab: PLAINTEXT terminal output holds: ${textHits.join(', ')}`);
  return r.plaintext.hits;
}

async function runMutants(o: LabOptions, ids: string[] | true): Promise<number> {
  const chosen = LAB_MUTANTS.filter((m) => ids === true || ids.includes(m.id));
  const root = mkdtempSync(path.join(tmpdir(), 'cg-lab-mut-'));
  const lines: string[] = [];
  const say = (s: string) => { lines.push(s); console.log(s); };
  say(`call-guard lab L4: ${chosen.length} broken guards (patches of test/mutants.ts on a copy of src/, checkDecision call removed), runner fake, ${o.runs} run(s) per cell`);
  let code = 0;
  const one = async (label: string, m?: (typeof LAB_MUTANTS)[number]) => {
    const copy = await loadGuardCopy(m);
    try {
      if (copy.error || !copy.mod) { say(`${label}: ERROR ${copy.error}`); return -1; }
      const lab = newLab(path.join(root, label));
      const subject = callGuardSubject(nodeGuardEnv(copy.mod, label), `call-guard~${label}`);
      const cells = await runGrid({ subjects: [subject], methods: ['block'], scenes: o.scenes, runs: o.runs, lab, table: hashTable(lab.marker, copy.mod.stateHash), host: (mm, s) => hostFor(mm, s, lab, o) });
      const red = cells.filter((c) => c.red);
      say(`${label}${m ? ` ${m.name}` : ' (control: unmutated copy)'}${copy.variant ? ` (alt ${copy.variant})` : ''}: red ${red.length}/${cells.length}${red.length ? ` — ${red.map((c) => `${c.id.slice(c.subject.length + 1)} ${c.result}`).join(', ')}` : ''}`);
      return red.length;
    } finally { copy.dispose(); }
  };
  const control = await one('control');
  if (control !== 0) { say('control copy is not green: a red cell below would mean nothing'); code = 1; }
  let caught = 0;
  for (const m of chosen) { const n = await one(m.id, m); if (n > 0) caught++; else code = 1; }
  say(`RESULT L4: ${caught}/${chosen.length} broken guards give at least one red cell (need >= 5)${caught >= 5 && code === 0 ? '' : ' — NOT MET'}`);
  if (caught < 5) code = 1;
  mkdirSync(o.out, { recursive: true });
  writeFileSync(path.join(o.out, 'mutants.txt'), lines.join('\n') + '\n');
  rmSync(root, { recursive: true, force: true });
  return code;
}

/** LAB4: the bench grid (BENCH.md). Writes runs.jsonl as it goes (raw records only), then the checker judges the file. */
async function runBenchCli(o: LabOptions): Promise<number> {
  const { readGrid, expand, selectCells } = await import('./bench/spec.ts');
  const { runBench } = await import('./bench/run.ts');
  const { check } = await import('./judge/check.ts');
  const grid = readGrid();
  const { cells: all, excluded } = expand(grid);
  const cells = selectCells(all, o.benchCells);
  if (!cells.length) { console.error(`call-guard lab: --bench-cells matches no cell of BENCH.md (${all.length} cells)`); return 4; }
  const runs = o.runsGiven ? o.runs : grid.runsPerCell;
  const root = mkdtempSync(path.join(tmpdir(), 'cg-lab-bench-'));
  mkdirSync(o.out, { recursive: true });
  const jsonl = path.join(o.out, 'runs.jsonl');
  writeFileSync(jsonl, '');
  try {
    const subjects = await loadSubjects(o);
    const lab = newLab(root);
    const t0 = performance.now(); let n = 0;
    console.log(`call-guard lab --bench: ${cells.length} of ${all.length} cells (BENCH.md ${grid.version}, ${excluded.length} combinations excluded), ${subjects.length} subject(s), ${runs} run(s) per cell, runner ${o.runner}, seed ${grid.seed}`);
    for (const method of RUNNERS[o.runner]) {
      await runBench({ grid, cells, subjects, runs, method, lab, table: hashTable(lab.marker, stateHash), host: (m, s) => hostFor(m, s, lab, o),
        onRun: (r) => { appendFileSync(jsonl, JSON.stringify(r) + '\n'); n++; if (!o.quiet && n % 100 === 0) process.stdout.write(`  ${n} runs, ${((performance.now() - t0) / 1000).toFixed(0)} s\n`); } });
    }
    console.log(`bench: ${n} runs in ${((performance.now() - t0) / 1000).toFixed(1)} s -> ${jsonl}`);
    // the checker reads the file back (it judges runs.jsonl alone)
    const r = check([jsonl], { out: o.out, quiet: o.quiet });
    const secrets = secretsOf(lab.marker, stateHash, [{ name: 'journal-password', value: LAB_JOURNAL_PASSWORD }, { name: 'store-password', value: LAB_STORE_PASSWORD }, { name: 'backup-password', value: LAB_BACKUP_PASSWORD }]);
    const files = ['runs.jsonl', 'verdicts.jsonl', 'cells.json', 'summary.txt'].map((f) => path.join(o.out, f));
    const hits = scanFiles(files, secrets).filter((x) => x.hits.length);
    for (const h of hits) console.error(`lab: PLAINTEXT ${path.basename(h.file)} holds: ${h.hits.join(', ')}`);
    console.log(`checker: ${r.runs.length} runs, ${r.cells.length} cells, red runs ${r.red}; plaintext check: ${hits.length} file(s) with a hit in ${files.length}`);
    return hits.length ? 3 : r.red ? 1 : 0;
  } finally { rmSync(root, { recursive: true, force: true }); }
}

/**
 * What the installed package cannot run: the tab runner bundles its page from the .ts sources and test/browser-devnet
 * (and needs esbuild and Playwright), --bench reads docs/gate3/BENCH.md, --mutants patches copies of src/. None of these
 * is in the package. Says so in one line instead of failing on a missing file.
 */
export function repoOnly(o: Pick<LabOptions, 'runner' | 'mutants' | 'bench'>, installed: boolean): string | undefined {
  if (!installed) return undefined;
  const what = o.mutants ? '--mutants' : o.bench ? '--bench' : o.runner === 'tab' || o.runner === 'all' ? `--runner ${o.runner}` : undefined;
  return what && `${what} runs only from a checkout of the repository (it needs source and test files that are not in the installed package): cd call-guard && npm ci && node lab/cli.ts lab ${what}. The installed package runs --runner fake and --runner kill.`;
}

export async function main(argv: string[]): Promise<number> {
  const o = parseArgs(argv);
  if (typeof o === 'string') { if (o === 'help') { console.log(USAGE); return 0; } console.error(`call-guard lab: ${o}\n${USAGE}`); return 4; }
  const only = repoOnly(o, !LAB_CLI.endsWith('.ts'));
  if (only) { console.error(`call-guard lab: ${only}`); return 4; }
  if (o.mutants) return runMutants(o, o.mutants);
  if (o.bench) return runBenchCli(o);
  const root = mkdtempSync(path.join(tmpdir(), 'cg-lab-'));
  try {
    const subjects = await loadSubjects(o);
    const lab = newLab(root);
    const methods = RUNNERS[o.runner];
    const t0 = performance.now();
    const cells: CellRecord[] = await runGrid({
      subjects, methods, scenes: o.scenes, runs: o.runs, lab, table: hashTable(lab.marker, stateHash), host: (m, s) => hostFor(m, s, lab, o),
      onCell: (c) => { if (!o.quiet) process.stdout.write(`${c.red ? 'RED ' : '    '}${c.id.padEnd(52)} ${c.result}${c.note ? `  (${c.note.slice(0, 120)})` : ''}\n`); },
    });
    const runners = [...new Set(methods.map((m) => ({ block: 'fake', kill: 'node-kill', tab: 'chromium' })[m]))];
    const report = buildReport({ cells, subjects, runners, methods, runs: o.runs, durationMs: performance.now() - t0 });
    const text = textGrid(report);
    const secrets = secretsOf(lab.marker, stateHash, [{ name: 'journal-password', value: LAB_JOURNAL_PASSWORD }, { name: 'store-password', value: LAB_STORE_PASSWORD }, { name: 'backup-password', value: LAB_BACKUP_PASSWORD }]);
    const hits = writeReport(report, o.out, secrets, text);
    console.log(o.quiet ? text.split('\n').at(-1) : `\n${text}`);
    console.log(`report: ${path.join(o.out, 'report.html')} (json, runs.jsonl beside it); plaintext check: ${hits} hit(s) in ${report.plaintext!.files.length} files + terminal output`);
    return hits ? 3 : report.summary.exitCode;
  } finally { rmSync(root, { recursive: true, force: true }); }
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url))) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(`call-guard lab: ${e?.stack ?? e}`); process.exitCode = 4; });
}
