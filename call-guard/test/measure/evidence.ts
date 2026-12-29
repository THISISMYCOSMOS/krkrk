// Criterion 7, the evidence run of docs/gate3/E1-PLAN.md: reads what the rig wrote (outside this repository) and counts it. It judges nothing: the labels are those of the judge that was sealed.
//   node test/measure/evidence.ts guarded|plain [--dir <folder>] [--smoke]          then `WITH {...}` and `= {...}`
// The folder: SEAL.sha256 (sha256sum lines: plan.json, the judge(s), cg-<app>.diff of the four apps, the package's tgz ...), runs.jsonl (raw), judged.jsonl (a line per run: id "<app>/<CG|B0>/<cut>/<n>",
// label ok|lost|double|stuck|incomplete|unverified, lost, double, stuck). This repository is public: of the plain arm only the sum is printed, never an app or a cut of it, as with the runs of 2026-12-22.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export const APPS = ['capacity-exchange', 'shielded-chips', 'battleship', 'sotto'], CUTS = ['reload', 'tab_close', 'browser_quit', 'offline_30s', 'popup_reject', 'process_kill'], DIR = process.env.EVIDENCE ?? '/home/user/evi/run', PLAN = 'docs/gate3/E1-PLAN.md';
export const ARMS = { guarded: { arm: 'CG', per: () => 10 }, /* two of each cell, a third one of every other cell: 15 of an app, 10 of a cut */ plain: { arm: 'B0', per: (a: number, c: number) => 2 + ((a + c + 1) % 2) } } as const;
const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
export interface Judged { id: string; label: string; lost: boolean; double: boolean; stuck: boolean }
/** The runs that the plan asks for. */
export const planned = (which: keyof typeof ARMS): string[] => APPS.flatMap((app, a) => CUTS.flatMap((cut, c) => Array.from({ length: ARMS[which].per(a, c) }, (_, n) => `${app}/${ARMS[which].arm}/${cut}/${n}`)));
/** What was counted, and what is not as the plan has it. */
export function count(which: keyof typeof ARMS, all: Judged[]): { counts: Record<string, number>; off: string[]; table: string[] } {
  const want = planned(which), mine = all.filter((j) => j.id.split('/')[1] === ARMS[which].arm), ids = mine.map((j) => j.id), off: string[] = [], part = (j: Judged, i: number) => j.id.split('/')[i], n = (l: Judged[], f: (j: Judged) => boolean) => l.filter(f).length;
  if (new Set(ids).size !== ids.length) off.push(`${ids.length - new Set(ids).size} runs are there twice: a run is never done again`); const none = want.filter((x) => !ids.includes(x)), more = ids.filter((x) => !want.includes(x)); if (none.length) off.push(`${none.length} runs of the plan are missing`); if (more.length) off.push(`${more.length} runs are not in the plan`);
  const odd = mine.filter((j) => !['ok', 'lost', 'double', 'stuck', 'incomplete', 'unverified'].includes(j.label) || (j.label === 'ok' && (j.lost || j.double || j.stuck)) || (j.label === 'lost' && !j.lost) || (j.label === 'double' && !j.double)); if (odd.length) off.push(`${odd.length} runs whose label is not what they say`);
  // a run that is both lost and double is one wrong run, and it counts in both rows; pct: of all runs, those that did not end included
  const wrong = (j: Judged) => j.lost || j.double, unfinished = (j: Judged) => ['incomplete', 'unverified'].includes(j.label), pct = (k: number) => (mine.length ? (100 * k) / mine.length : NaN), cells = APPS.flatMap((a) => CUTS.map((c) => mine.filter((j) => part(j, 0) === a && part(j, 2) === c).length));
  const counts = { runs: mine.length, apps: new Set(mine.map((j) => part(j, 0))).size, cuts: new Set(mine.map((j) => part(j, 2))).size, perCell: Math.min(...cells), wrong: n(mine, wrong), lost: n(mine, (j) => j.lost), double: n(mine, (j) => j.double), stuck: n(mine, (j) => j.stuck), incomplete: n(mine, unfinished), incompletePct: pct(n(mine, unfinished)), wrongPct: pct(n(mine, wrong)) };
  const table = which === 'plain' ? [] : [`${'app'.padEnd(20)}${CUTS.map((c) => c.padStart(14)).join('')}     (wrong/runs, +n that did not end)`, ...APPS.map((a) => a.padEnd(20) + CUTS.map((c) => { const l = mine.filter((j) => part(j, 0) === a && part(j, 2) === c), u = n(l, unfinished); return `${n(l, wrong)}/${l.length}${u ? `+${u}` : ''}`.padStart(14); }).join(''))];
  return { counts, off, table };
}
/** The seal: every file is as it was sealed, the four integrations and the package are in it, and the plan that is committed names it. */
export function sealed(dir: string, plan: string): { off: string[]; with: Record<string, string> } {
  const text = readFileSync(path.join(dir, 'SEAL.sha256'), 'utf8'), seal = sha(text), lines = [...text.matchAll(/^([0-9a-f]{64})\s+\*?(\S+)$/gm)].map((m) => ({ hash: m[1], file: m[2] })), off: string[] = [], at = (f: string) => lines.find((l) => path.basename(l.file) === f)?.hash;
  for (const l of lines) { const p = path.resolve(dir, l.file); if (!existsSync(p)) off.push(`${l.file} is sealed and not there`); else if (sha(readFileSync(p)) !== l.hash) off.push(`${l.file} was changed after the seal`); }
  const diffs = APPS.map((a) => at(`cg-${a}.diff`)), tgz = lines.find((l) => l.file.endsWith('.tgz'))?.hash; APPS.forEach((a, i) => { if (!diffs[i]) off.push(`the seal has no cg-${a}.diff`); }); if (!tgz) off.push('the seal has no package'); for (const f of ['plan.json']) if (!at(f)) off.push(`the seal has no ${f}`); if (!lines.some((l) => /judge[\w-]*\.mjs$/.test(l.file))) off.push('the seal has no judge');
  if (!plan.includes(seal)) off.push(`${PLAN} does not name this seal (${seal.slice(0, 12)})`); return { off, with: { seal, diff: diffs.map((d) => d?.slice(0, 12) ?? '-').join(' '), ...(tgz ? { tgz } : {}), raw: sha(readFileSync(path.join(dir, 'runs.jsonl'))) } };
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const PKG = path.resolve(import.meta.dirname, '..', '..'), i = process.argv.indexOf('--dir'), dir = i > 0 ? process.argv[i + 1] : DIR, which = process.argv[2] as keyof typeof ARMS; if (!ARMS[which]) throw new Error('guarded | plain');
  const { counts, off, table } = count(which, readFileSync(path.join(dir, 'judged.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Judged)), s = sealed(dir, readFileSync(path.join(PKG, PLAN), 'utf8')), planCommit = spawnSync('git', ['log', '-1', '--format=%H', '--', PLAN], { cwd: PKG, encoding: 'utf8' }).stdout.trim();
  for (const l of table) console.log(l); for (const o of [...off, ...s.off]) console.log(`OFF ${o}`); console.log(`WITH ${JSON.stringify({ planCommit, ...s.with })}\n= ${JSON.stringify(counts)}`); process.exit(off.length + s.off.length && !process.argv.includes('--smoke') ? 1 : 0);
}
