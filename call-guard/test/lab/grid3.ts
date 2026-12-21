// LAB3 grid: merges the raw runs of the `node lab/cli.ts lab` invocations of LAB3 into one report and writes the
// comparison the coordinator reads (stop line 2: call-guard against journal-c and against "C + rule" journal-c+lock):
//   test/logs/lab-grid3/fake/runs.jsonl   9 subjects × every scene @block (1–26 but 21, 22 = alias, 27 skipped) × 10 runs
//   test/logs/lab-grid3/kill/runs.jsonl   9 subjects × the LAB3 scenes (19–26 and the two aliases) @kill × 1 run
//   test/logs/lab-grid3/tab/runs.jsonl    the same @tab (Chromium) × 1 run
//   test/logs/lab-grid3/report.json, report.html, runs.jsonl   merged (lab/report: same schema /2 and renderer)
//   test/logs/lab-grid3-summary.txt       the tables below
// Only lab-made values are read and written (ids, results, counts, outcome words); no state, hash or marker (L6).
//   node test/lab/grid3.ts [logs-dir]
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CELL_RESULTS, SCENES, SCENE_ALIASES, SKIPPED_SCENES, type CellResult } from '../../lab/engine/contract.ts';
import type { CellRecord } from '../../lab/engine/scenes.ts';
import { buildReport, toJsonl } from '../../lab/report/report.ts';
import { renderHtml } from '../../lab/report/html.ts';
import { validate } from '../../lab/report/validate.ts';
import { subjects, SUBJECT_ORDER } from '../../lab/subjects/index.ts';
import { LAB_JOURNAL_PASSWORD } from '../../lab/engine/reference/node.ts';
import { LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD } from '../../lab/subjects/level-kv.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const LOGS = process.argv[2] ? path.resolve(process.argv[2]) : path.join(here, '../logs');
const DIR = path.join(LOGS, 'lab-grid3');
const PARTS = [{ dir: 'fake', log: 'lab-grid3-fake.txt', runner: 'fake' }, { dir: 'kill', log: 'lab-grid3-kill.txt', runner: 'node-kill' }, { dir: 'tab', log: 'lab-grid3-tab.txt', runner: 'chromium' }];

const cells: CellRecord[] = []; let durationMs = 0; const runners: string[] = []; const used: string[] = [];
for (const p of PARTS) {
  const f = path.join(DIR, p.dir, 'runs.jsonl');
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, 'utf8').split('\n')) if (line.trim()) cells.push(JSON.parse(line));
  const log = existsSync(path.join(LOGS, p.log)) ? readFileSync(path.join(LOGS, p.log), 'utf8') : '';
  const m = /exit \d+; ([\d.]+) s\n/.exec(log); if (m) durationMs += Number(m[1]) * 1000;
  runners.push(p.runner); used.push(`${p.dir}/runs.jsonl`);
}
if (!cells.length) { console.error('no runs.jsonl under test/logs/lab-grid3/: run the grid first'); process.exit(1); }
const methods = [...new Set(cells.map((c) => c.method).filter(Boolean))] as string[];
const report = buildReport({ cells, subjects: SUBJECT_ORDER.map((n) => subjects[n]), runners, methods, runs: Math.max(...cells.map((c) => c.run)), durationMs });
const schema = JSON.parse(readFileSync(path.join(here, '../../lab/report/schema.json'), 'utf8'));
const bad = validate(schema, JSON.parse(JSON.stringify(report))); if (bad.length) { console.error(`merged report does not validate: ${bad.slice(0, 5).join('; ')}`); process.exit(1); }
mkdirSync(DIR, { recursive: true });
writeFileSync(path.join(DIR, 'report.json'), JSON.stringify(report, null, 2) + '\n');
writeFileSync(path.join(DIR, 'report.html'), renderHtml(report));
writeFileSync(path.join(DIR, 'runs.jsonl'), toJsonl(cells));

// ---- helpers ----
const L: string[] = []; const say = (s = '') => { L.push(s); };
const where = (c: CellRecord) => c.id.slice(c.subject.length + 1);
const keys = [...new Set(cells.map(where))];
const idx = new Map<string, CellRecord[]>(); for (const c of cells) { const k = `${c.subject}/${where(c)}`; let l = idx.get(k); if (!l) idx.set(k, (l = [])); l.push(c); }
const of = (subject: string, w: string) => idx.get(`${subject}/${w}`) ?? [];
const SHORT: Record<CellResult, string> = { ok: 'ok', lost: 'lost', double: 'dbl', stuck: 'stuck', 'wrong-verdict': 'wv', 'not-run': 'NR', unverified: 'unv', incomplete: 'inc' };
const dist = (l: CellRecord[]) => { const m = new Map<CellResult, number>(); for (const c of l) m.set(c.result, (m.get(c.result) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
const ivOf = (l: CellRecord[]) => l.reduce((a, c) => a + (c.interventions ?? 0), 0);
const fmt = (l: CellRecord[]) => (l.length ? dist(l).map(([k, v]) => `${SHORT[k]}${v}`).join('/') + (ivOf(l) ? ` i${ivOf(l)}` : '') + (l.some((c) => c.red) ? '!' : '') : '—');
const fmtLong = (l: CellRecord[]) => (l.length ? dist(l).map(([k, v]) => `${k} ${v}`).join(', ') + `, interventions ${ivOf(l)}` : 'not run');
const sameDist = (a: CellRecord[], b: CellRecord[]) => a.length > 0 && b.length > 0 && dist(a).map(([k, v]) => `${k}${v}`).join() === dist(b).map(([k, v]) => `${k}${v}`).join();
const pad = (s: string, n: number) => s.padEnd(n);
const ABBR: Record<string, string> = { 'plain-sdk': 'plain-sdk', 'memory-sdk': 'memory-sdk', 'journal-c': 'journal-c', 'journal-c@level': 'jc@level', 'journal-c+lock': 'jc+lock', 'journal-c@own-reader': 'jc@own-reader', 'official-best': 'official-best', 'call-guard': 'call-guard', 'vault-guard-portable': 'vault-g-p' };
const sceneOf = (w: string) => SCENES.find((s) => w === s.name || w.startsWith(`${s.name}@`) || w.startsWith(`${s.name}#`));
const LAB3 = (w: string) => (sceneOf(w)?.n ?? 0) >= 19 || Object.values(SCENE_ALIASES).some((a) => a.target.split('#')[1] && w.startsWith(a.target.split('#')[0]) && w.endsWith(`#${a.target.split('#')[1]}`));

// ---- subject line counts (code lines: not blank, not a // comment line; diff against journal-c by LCS) ----
const SUBJ = path.join(here, '../../lab/subjects');
const code = (f: string) => readFileSync(path.join(SUBJ, f), 'utf8').split('\n').filter((l) => l.trim() && !l.trim().startsWith('//'));
const diff = (a: string[], b: string[]) => { const n = a.length, m = b.length; const d = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]); return { added: m - d[0][0], removed: n - d[0][0] }; };
const base = code('journal-c.ts');
const counts = [
  { name: 'journal-c', files: ['journal-c.ts'], mark: '' },
  { name: 'journal-c@level', files: ['journal-c-level.ts'], mark: '// @level' },
  { name: 'journal-c+lock', files: ['journal-c-lock.ts', 'journal-c-lock-node.ts'], mark: '// +lock' },
  { name: 'journal-c@own-reader', files: ['journal-c-own-reader.ts'], mark: '// @own-reader' },
].map((x) => { const main = code(x.files[0]); const extra = x.files.slice(1).reduce((a, f) => a + code(f).length, 0); const d = diff(base, main); return { ...x, lines: main.length, extra, ...d, marked: x.mark ? main.filter((l) => l.includes(x.mark)).length : 0 }; });

// ---- summary ----
const fakeRuns = Math.max(...cells.filter((c) => c.method !== 'kill' && c.method !== 'tab').map((c) => c.run));
say(`# lab grid 3 (LAB3, merged): ${used.join(' + ')}; ${cells.length} cell runs; @block ${fakeRuns} runs per cell, @kill / @tab 1 run per cell (LAB3 scenes only); chain fake; ${(durationMs / 1000).toFixed(0)} s of CLI time`);
say(`# generated by node test/lab/grid3.ts (${new Date().toISOString()}); report: test/logs/lab-grid3/report.json, report.html, runs.jsonl (schema ${report.schema}, validates)`);
say(`# scenes: ${SCENES.length} (1–26 but 22); aliases: ${Object.entries(SCENE_ALIASES).map(([n, a]) => `${a.n} ${n} = ${a.target}`).join('; ')}; skipped: ${SKIPPED_SCENES.map((s) => `${s.n} ${s.name} (${s.why})`).join('; ')}`);
say('# every scene makes the next call itself (no `next: true`, no stuck exemption); if it fails the lab acts as the person (resolve() E9) and calls once more (human.after).');
say('# interventions per cell run = max(person episodes, person actions, 1 if the next call failed); person episode = an opened device whose recover() / import shows conflict, undecidable, foreign, unreadable, recover-failed, or busy past TTL + margin + 30 s.');
say();
say('## 0. subjects: code lines (not blank, not a comment line), and the difference to journal-c');
for (const x of counts) say(`  ${pad(x.name, 22)}${x.lines} lines${x.extra ? ` + ${x.extra} (${x.files.slice(1).join(', ')})` : ''}${x.mark ? `; vs journal-c +${x.added} / −${x.removed} lines (marked ${x.mark}: ${x.marked})` : ' (the strong C, unchanged)'}`);
say();
say('## 1. subject × result (every cell run), interventions');
say('interventions = sum over cell runs; of the runs with one: shown = a person word was shown but the next call went through without a person (human.after null);');
say('acted = the lab acted as the person (resolve / discard / archive-rebase); no way = the next call failed and the subject has no resolve() (human.after none)');
say(`${pad('subject', 22)}${CELL_RESULTS.slice(0, 5).map((r) => pad(r, 14)).join('')}total  red  interventions  runs   shown  acted  no way  person actions`);
for (const n of SUBJECT_ORDER) {
  const s = report.summary.subjects[n]; if (!s) continue;
  const t = CELL_RESULTS.reduce((a, r) => a + s.byResult[r], 0);
  const mine = cells.filter((c) => c.subject === n && (c.interventions ?? 0) > 0);
  const shown = mine.filter((c) => c.human.after === null).length, acted = mine.filter((c) => c.human.actions.length > 0).length, none = mine.filter((c) => c.human.after === 'none').length;
  say(`${pad(n, 22)}${CELL_RESULTS.slice(0, 5).map((r) => pad(String(s.byResult[r]), 14)).join('')}${pad(String(t), 7)}${pad(String(s.red), 5)}${pad(String(s.interventions), 15)}${pad(String(s.interventionRuns), 7)}${pad(String(shown), 7)}${pad(String(acted), 7)}${pad(String(none), 8)}${s.personActions}`);
}
const rest = CELL_RESULTS.slice(5);
say(`${rest.join(' / ')}: ${rest.map((r) => report.summary.byResult[r]).join(' / ')} (every subject)`);
say(`all: red ${report.summary.red}${report.summary.red ? ` (${report.summary.redCells.join(' ')})` : ''}, not-run ${report.summary.notRun}, unverified ${report.summary.unverified}, incomplete ${report.summary.incomplete}; interventions ${report.summary.interventions}; exit code of the merged grid ${report.summary.exitCode}`);
say();
say('## 1b. interventions by part (sum over cell runs; @block = 10 runs per cell)');
for (const part of [{ name: '@block, baseline + scenes 1–18 (without the two alias cells)', f: (c: CellRecord) => c.method !== 'kill' && c.method !== 'tab' && !LAB3(where(c)) }, { name: '@block, LAB3 scenes 19–26 + aliases 22 / 23 (4#fail-entirely-relands, 4#fail-fallible)', f: (c: CellRecord) => c.method !== 'kill' && c.method !== 'tab' && LAB3(where(c)) }, { name: '@kill (the same, 1 run)', f: (c: CellRecord) => c.method === 'kill' }, { name: '@tab (the same, 1 run)', f: (c: CellRecord) => c.method === 'tab' }]) {
  say(`${part.name}: ${SUBJECT_ORDER.map((n) => { const l = cells.filter((c) => c.subject === n && part.f(c)); return `${ABBR[n]} ${l.length ? ivOf(l) : '—'}`; }).join(', ')}`);
}
say();
say('## 2. every cell: result per subject');
say('legend: ok / lost / dbl (double) / wv (wrong-verdict) / stuck, then the number of runs; iN = interventions summed over the runs; ! = red; — = not run');
const sections = [{ name: '@block (10 runs per cell)', f: (w: string) => !/@(kill|tab)\b/.test(w) }, { name: '@kill (1 run per cell)', f: (w: string) => /@kill\b/.test(w) }, { name: '@tab (1 run per cell)', f: (w: string) => /@tab\b/.test(w) }];
for (const sec of sections) {
  const ks = keys.filter(sec.f); if (!ks.length) continue;
  say(`### ${sec.name}`);
  say(`${pad('cell', 54)}${SUBJECT_ORDER.map((n) => pad(ABBR[n], 15)).join('')}`);
  for (const w of ks) say(`${pad(w, 54)}${SUBJECT_ORDER.map((n) => pad(fmt(of(n, w)), 15)).join('')}`);
}
say();
say('## 3. cells where call-guard differs (result distribution; interventions shown, not compared)');
for (const who of ['journal-c', 'journal-c+lock']) {
  const comparable = keys.filter((w) => of(who, w).length && of('call-guard', w).length);
  const d = comparable.filter((w) => !sameDist(of(who, w), of('call-guard', w)));
  const ivDiff = comparable.filter((w) => sameDist(of(who, w), of('call-guard', w)) && ivOf(of(who, w)) !== ivOf(of('call-guard', w)));
  say(`### call-guard vs ${who}: differ in ${d.length}/${comparable.length} cells`);
  for (const w of d) say(`  ${pad(w, 52)}call-guard ${fmtLong(of('call-guard', w))}  |  ${who} ${fmtLong(of(who, w))}`);
  say(`  same result, different interventions (${ivDiff.length}): ${ivDiff.map((w) => `${w} (call-guard ${ivOf(of('call-guard', w))} / ${who} ${ivOf(of(who, w))})`).join('; ') || '-'}`);
  const cgBetter = d.filter((w) => of('call-guard', w).every((c) => c.result === 'ok' || c.result === 'stuck') && of(who, w).some((c) => c.result === 'lost' || c.result === 'wrong-verdict' || c.result === 'double'));
  const cBetter = d.filter((w) => of(who, w).every((c) => c.result === 'ok') && of('call-guard', w).some((c) => c.result !== 'ok'));
  say(`  where ${who} loses or is wrong and call-guard keeps the count (ok or stuck for a person): ${cgBetter.length}: ${cgBetter.join(' ') || '-'}`);
  say(`  where ${who} is ok and call-guard is not: ${cBetter.length}: ${cBetter.join(' ') || '-'}`);
}
say();
say('## 4. call-guard / vault-guard-portable: cells ok before LAB3 (test/logs/lab-grid, test/logs/lab-chain-variants: @block, 10 runs) that change now');
const OLD = [path.join(LOGS, 'lab-grid/fake/runs.jsonl'), path.join(LOGS, 'lab-chain-variants/runs.jsonl')].filter(existsSync);
const old = new Map<string, CellRecord[]>();
for (const f of OLD) for (const line of readFileSync(f, 'utf8').split('\n')) if (line.trim()) { const c = JSON.parse(line) as CellRecord; if (c.subject !== 'call-guard' && c.subject !== 'vault-guard-portable') continue; let l = old.get(c.id); if (!l) old.set(c.id, (l = [])); l.push(c); }
for (const n of ['call-guard', 'vault-guard-portable']) {
  const ids = [...old.keys()].filter((id) => id.startsWith(`${n}/`));
  const wasOk = ids.filter((id) => old.get(id)!.every((c) => c.result === 'ok'));
  const changed = wasOk.filter((id) => (idx.get(id) ?? []).some((c) => c.result !== 'ok'));
  say(`${n}: ${wasOk.length} cells ok in every old run; ${changed.length} change: ${changed.map((id) => `${id.slice(n.length + 1)} (now ${fmtLong(idx.get(id)!)}; person after: ${[...new Set(idx.get(id)!.map((c) => c.human.after))].join('/')})`).join('; ') || '-'}`);
  const stillOk = wasOk.filter((id) => (idx.get(id) ?? []).length && idx.get(id)!.every((c) => c.result === 'ok')).length;
  say(`  still ok: ${stillOk}; not in this grid: ${wasOk.filter((id) => !(idx.get(id) ?? []).length).join(' ') || '-'}`);
}
say();
say('## 5. notes');
say('- 21 two-processes needs two processes or tabs: @kill and @tab only (no @block cell).');
say(`- @kill / @tab ran the LAB3 scenes (19–26) and the two aliases once; the old scenes @kill / @tab are in test/logs/lab-grid (LAB2), unchanged by LAB3 except where the strict next call applies (4#fail-fallible: the alias row 23 fail-fallible#cut here).`);
say('- journal-c+lock in Node is a lock file without an owner-alive check: a SIGKILLed holder leaves it behind, and every later call on that storage waits 5 s and is busy (@kill rows). In Chromium the Web Lock goes with the closed tab (@tab rows).');
say('- 25#other and 26 are beyond the assumption (Scene.beyond): comparison rows, never red. 4#indexer-stale-past-margin likewise.');
const pw = [LAB_JOURNAL_PASSWORD, LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD];
const hits = ['report.json', 'report.html', 'runs.jsonl'].filter((f) => pw.some((p) => readFileSync(path.join(DIR, f), 'utf8').includes(p)));
say(`plaintext: merged files hold a lab password: ${hits.length ? hits.join(', ') : 'none'} (marker / sk / state hashes: scanned by each CLI run, see the part logs)`);
writeFileSync(path.join(LOGS, 'lab-grid3-summary.txt'), L.join('\n') + '\n');
console.log(L.join('\n'));
if (hits.length) process.exit(3);
