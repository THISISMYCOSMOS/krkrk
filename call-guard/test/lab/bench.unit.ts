// LAB4 bench grid + checker (docs/gate3/BENCH.md, TEST-DESIGN 2.1–2.2):
//  1. the sealed grid block expands to 146 cells (168 − 26 excluded + 4 normal) and the BENCH.md tables say the same
//  2. cut times are uniform from the seed, paired across subjects (no subject in the hash), in the stage's sub-points
//  3. a small bench through the lab CLI: runs.jsonl has one bench/1 record per run, the checker judges it (in process and
//     as a separate `node lab/judge/check.ts` reading the file alone, same verdicts), no plaintext, exit 0
//  3b. the same bench with real child processes (--runner kill): a killed child had no time to say that it reached its cut, so
//     every such run was void, also call-guard's (900 of 1460): no void, and the verdicts of the fake runner, run for run
//  4. the checker reads only node:fs / node:path / node:url (it cannot call the runner)
//  5. on fresh scene runs (obs scene/1) the checker's verdict equals the inline judge's `result`, run for run
//   node test/lab/bench.unit.ts [--log test/logs/lab-bench.txt]
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { main } from '../../lab/cli.ts';
import { readGrid, expand, uOf, pointOf, plan, selectCells, BENCH_MD } from '../../lab/bench/spec.ts';
import { readRuns, judgeRecord } from '../../lab/judge/check.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const out: string[] = []; const say = (s: string) => { out.push(s); console.log(s); };
const tmp = mkdtempSync(path.join(tmpdir(), 'cg-lab-bench-unit-'));
const quiet = async (argv: string[]) => { const log = console.log; const lines: string[] = []; console.log = (...a: unknown[]) => { lines.push(a.join(' ')); }; try { return { code: await main(argv), lines }; } finally { console.log = log; } };
try {
  // 1. the grid
  const md = readFileSync(BENCH_MD, 'utf8');
  const g = readGrid(md);
  const { cells, excluded } = expand(g);
  assert.equal(g.stages.length * g.cuts.length * g.follows.length, 168);
  assert.equal(excluded.length, 26); assert.equal(cells.length, 146); assert.equal(cells.filter((c) => c.cut === 'none').length, 4);
  assert.equal(new Set(cells.map((c) => c.key)).size, cells.length);
  // the id table of section 1 lists the same ids in the same order as the block
  const sec = (n: number) => md.split(/\n## /).find((s) => s.startsWith(`${n}. `))!;
  const idRows = sec(1).split('\n').filter((l) => /^\| (S\d \||\|)/.test(l) && !/^\|---/.test(l)).map((l) => l.split('|').slice(1, -1).map((x) => x.trim()));
  const col = (i: number) => idRows.map((r) => r[i]).filter(Boolean);
  assert.deepEqual(col(0), g.stages.map((s) => s.id)); assert.deepEqual(col(2), g.cuts.map((c) => c.id)); assert.deepEqual(col(4), g.follows.map((f) => f.id));
  // the excluded table of section 2 adds up to the block's exclusions, and the text says 146 / 142
  const exRows = sec(2).split('\n').filter((l) => /^\| .+ \| \d+ \|/.test(l));
  assert.equal(exRows.reduce((a, l) => a + Number(l.split('|')[2]), 0), excluded.length);
  for (const e of g.excluded) assert.ok(e.why.length > 10, `excluded ${e.stage}.${e.cut}.${e.follow} has no reason`);
  assert.match(sec(1), /\*\*142칸\*\*/); assert.match(sec(1), /\*\*146칸\*\*/);
  assert.ok(sec(3).includes(g.seed), 'section 3 states the seed of the block');
  assert.equal(g.runsPerCell, 10);
  say(`ok BENCH.md grid: 6 × 7 × 4 = 168, ${excluded.length} excluded (wallet-reject outside S3: 20, browser-exit × other-tab: 6), + 4 normal = ${cells.length} cells; tables of sections 1–3 match the sealed block (seed ${g.seed})`);

  // 2. cut times
  const us = cells.filter((c) => c.cut !== 'none').flatMap((c) => Array.from({ length: 10 }, (_, i) => uOf(g.seed, c.key, i + 1)));
  assert.ok(us.every((u) => u >= 0 && u < 1));
  const mean = us.reduce((a, b) => a + b, 0) / us.length;
  assert.ok(Math.abs(mean - 0.5) < 0.03, `mean u ${mean}`);
  const deciles = Array.from({ length: 10 }, (_, d) => us.filter((u) => Math.floor(u * 10) === d).length);
  assert.ok(deciles.every((n) => Math.abs(n - us.length / 10) < us.length / 10 * 0.25), `deciles ${deciles}`);
  assert.equal(uOf(g.seed, 'S3.kill.reopen', 1), uOf(g.seed, 'S3.kill.reopen', 1)); assert.notEqual(uOf(g.seed, 'S3.kill.reopen', 1), uOf(g.seed, 'S3.kill.reopen', 2));
  assert.deepEqual(pointOf(g, 'S3', 'kill', 0.1), { point: 'wallet-entry' }); assert.deepEqual(pointOf(g, 'S3', 'kill', 0.9), { point: 'after-submit' });
  assert.deepEqual(pointOf(g, 'S3', 'wallet-reject', 0.9), { point: 'before-submit' }); assert.deepEqual(pointOf(g, 'S4', 'kill', 0.5), { point: 'in-block-wait', offsetMs: 3000 });
  const p = plan(g, cells.find((c) => c.key === 'S2.offline.reopen')!, 3, 10);
  assert.equal(p.point, 'during-prove'); assert.equal(p.u, uOf(g.seed, 'S2.offline.reopen', 3));
  assert.deepEqual(selectCells(cells, ['S4.*.reopen']).map((c) => c.cut), ['refresh', 'tab-close', 'browser-exit', 'kill', 'offline', 'indexer-stop']);
  say(`ok cut times: ${us.length} u values in [0, 1), mean ${mean.toFixed(3)}, deciles ${deciles.join('/')}; same cell + run = same u for every subject; sub-points by u as in section 3`);

  // 3. a small bench through the CLI, and the checker as a separate process on the file alone
  const pick = ['N.none.reopen', 'S5.kill.reopen', 'S3.wallet-reject.reopen', 'S4.offline.other-device', 'S6.indexer-stop.backup-import', 'S2.refresh.other-tab'];
  const d = path.join(tmp, 'bench');
  const r = await quiet(['lab', '--bench', '--bench-cells', pick.join(','), '--subjects', 'plain-sdk,call-guard', '--runs', '2', '--out', d, '--quiet']);
  assert.equal(r.code, 0, r.lines.join('\n'));
  const recs = readRuns([path.join(d, 'runs.jsonl')]);
  assert.equal(recs.length, 2 * pick.length * 2);
  for (const x of recs) { assert.equal(x.kind, 'bench/1'); assert.equal(x.source, 'grid'); assert.ok(x.obs && 'intents' in x.obs && 'chain' in x.obs && 'devices' in x.obs && 'journalFiles' in x.obs && 'next' in x.obs); }
  const inproc = readFileSync(path.join(d, 'verdicts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const v = (s: string, c: string) => inproc.filter((x) => x.subject === s && x.cell === c).map((x) => x.verdict);
  assert.deepEqual(v('call-guard', 'N.none.reopen'), ['ok', 'ok']); assert.deepEqual(v('plain-sdk', 'N.none.reopen'), ['ok', 'ok']);
  assert.deepEqual(v('plain-sdk', 'S5.kill.reopen'), ['lost', 'lost'], 'plain SDK: the tx landed, the device died before its store write');
  assert.deepEqual(v('call-guard', 'S5.kill.reopen'), ['ok', 'ok']);
  assert.deepEqual(v('call-guard', 'S6.indexer-stop.backup-import'), ['lost', 'lost'], 'call-guard has no backup: B starts empty (caps out)');
  assert.ok(inproc.every((x) => !x.red));
  const d2 = path.join(tmp, 'check2');
  execFileSync(process.execPath, [path.join(root, 'lab/judge/check.ts'), path.join(d, 'runs.jsonl'), '--out', d2, '--quiet'], { stdio: 'pipe' });
  const sep = readFileSync(path.join(d2, 'verdicts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(sep, inproc);
  const cellsJ = JSON.parse(readFileSync(path.join(d, 'cells.json'), 'utf8'));
  assert.equal(cellsJ.length, 2 * pick.length);
  assert.equal(cellsJ.find((c: any) => c.id === 'plain-sdk/S5.kill.reopen@block').status, 'wrong');
  assert.match(readFileSync(path.join(d, 'summary.txt'), 'utf8'), /## source: grid/);
  say(`ok lab --bench: ${recs.length} bench/1 records (2 subjects × ${pick.length} cells × 2 runs), plain-sdk S5.kill.reopen lost 2/2, call-guard ok 2/2; node lab/judge/check.ts on runs.jsonl alone gives the same ${sep.length} verdicts; exit 0, no plaintext`);

  // 3b. real processes: every cut is judged
  const cut = ['N.none.reopen', 'S1.kill.reopen', 'S2.refresh.other-tab', 'S3.kill.reopen', 'S4.offline.reopen', 'S5.kill.reopen', 'S6.tab-close.reopen', 'S6.kill.reopen'];
  const by = async (runner: string) => {
    const dir = path.join(tmp, `runner-${runner}`);
    const x = await quiet(['lab', '--bench', '--bench-cells', cut.join(','), '--runner', runner, '--subjects', 'plain-sdk,call-guard', '--runs', '1', '--out', dir, '--quiet']);
    assert.equal(x.code, 0, x.lines.join('\n'));
    return readFileSync(path.join(dir, 'verdicts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).map((y) => `${y.subject} ${y.cell} ${y.verdict}`).sort();
  };
  const killed = await by('kill');
  assert.equal(killed.length, 2 * cut.length);
  assert.deepEqual(killed.filter((x) => x.endsWith(' void')), [], 'a cut that killed the process was not judged');
  assert.deepEqual(killed, await by('fake'));
  say(`ok lab --bench --runner kill: ${killed.length} runs in real processes, 0 void, each verdict the same as with the fake runner`);

  // 4. the checker stands alone
  const src = readFileSync(path.join(root, 'lab/judge/check.ts'), 'utf8');
  const imports = [...src.matchAll(/^import .* from '([^']+)';/gm)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ['node:fs', 'node:path', 'node:url']);
  assert.doesNotMatch(src, /import\(/);
  say(`ok lab/judge/check.ts imports only ${imports.join(', ')} (no lab, runner or subject code)`);

  // 5. checker = inline judge on fresh scene runs (records with obs scene/1)
  const d3 = path.join(tmp, 'scenes');
  const r3 = await quiet(['lab', '--out', d3, '--quiet', '--subjects', 'plain-sdk,memory-sdk,journal-c,call-guard']);
  assert.equal(r3.code, 0, r3.lines.join('\n'));
  const srecs = readRuns([path.join(d3, 'runs.jsonl')]);
  let same = 0; const diff: string[] = []; const seen = new Set<string>();
  for (const x of srecs) { assert.equal(x.obs?.v, 'scene/1'); const j = judgeRecord(x); seen.add(String(x.result)); if (j.verdict === x.result) same++; else diff.push(`${x.id}: inline ${x.result} checker ${j.verdict}`); }
  assert.deepEqual(diff, []);
  assert.ok(seen.has('lost') && seen.has('ok'), `verdicts seen: ${[...seen]}`);
  say(`ok checker on ${srecs.length} fresh scene records (4 subjects, @block): ${same}/${srecs.length} equal to the inline judge (verdicts seen: ${[...seen].sort().join(', ')})`);
} finally { rmSync(tmp, { recursive: true, force: true }); }
const i = process.argv.indexOf('--log');
if (i > 0) { mkdirSync(path.dirname(process.argv[i + 1]), { recursive: true }); writeFileSync(process.argv[i + 1], `# node test/lab/bench.unit.ts (${new Date().toISOString()}, node ${process.version})\n${out.join('\n')}\n`); }
