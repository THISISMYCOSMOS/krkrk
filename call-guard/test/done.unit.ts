// The checker of "done" (test/done.ts) itself: a small package in which all 16 criteria hold, then one thing broken at a time. Each must make exactly the criterion it belongs to say 안 참,
// with a reason a person can act on. Run: node test/done.unit.ts
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { CRITERIA, Where, fixFaults, judge, measured, record, unmet } from './done.ts';

const TMP = mkdtempSync(join(tmpdir(), 'cg-done-')); process.on('exit', () => rmSync(TMP, { recursive: true, force: true }));
let n = 0; const ok = (s: string) => { console.log(`ok ${s}`); n++; };
class Pkg {
  root: string; constructor(root: string) { this.root = root; }
  git(...a: string[]) { return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: this.root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
  put(f: string, s: string) { mkdirSync(dirname(join(this.root, f)), { recursive: true }); writeFileSync(join(this.root, f), s); }
  add(f: string, s: string) { appendFileSync(join(this.root, f), s); }
  commit(m = 'x') { this.git('add', '-A'); this.git('commit', '-qm', m); return this.git('rev-parse', 'HEAD'); }
  json(f: string, change: (x: any) => void) { const x = JSON.parse(readFileSync(join(this.root, f), 'utf8')); change(x); this.put(f, JSON.stringify(x)); }
  /** One run of a record, changed by hand. */
  run(c: number, run: string, change: (r: any) => void) { this.json(`docs/status/records/${c}.json`, (x) => { const r = x.runs.find((y: any) => y.run === run); assert(r, `${c} ${run}`); change(r); }); }
  measure(c: number, run: string, counts: Record<string, number>, o: { log?: string; command?: string; with?: Record<string, string>; list?: Record<string, string[]> } = {}) { const log = `test/logs/${c}-${run.replaceAll(/[:/]/g, '-')}.txt`; this.put(log, o.log ?? `${run} ran\n`); return record(this.root, c, run, { log, command: o.command ?? 'node test/m.unit.ts', counts, with: o.with, list: o.list }); }
}
const LINES = ['- 원인: 순서가 바뀌어 있었어요', '- 옆자리: 같은 순서를 쓰는 세 곳을 봤고 하나를 더 고쳤어요', '- 먼저 빨개지는 시험: test/m.unit.ts "x"', '- 이 수정이 새로 만들 수 있는 문제: 한 번 더 기다려요'];
const CELLS = { cells: { 'b.call.w-refuse': { status: 'kept', test: 'test/cells.unit.ts' }, 'b.call.p-tab': { status: 'limit', test: 'test/cells.unit.ts', limit: '9' }, 'b.first.v-dust': { status: 'never', why: '-', at: '-' }, 'x.docs.run': { status: 'kept', test: 'test/m.unit.ts' } } };
const LIST = `export const ITEMS = [{ id: 'P1', cls: 'no' }, { id: 'S1', cls: 'later' }];\nexport const LIMIT_OF = { 9: ['P1'] };\nexport const faults = () => [];\n`;
const CELL_LOG = 'ok [b.call.w-refuse] hits=1 says=wallet-refused\nLIMIT 9 [b.call.p-tab] hits=2 says=saved\n';
const GRID = { sets: 11, cells: 9, told: 9, red: 0, lost: 0, double: 0, falseSentence: 0, deadEnd: 0, notReached: 1, notReachedPct: 11.1 };
/** Everything holds. */
function whole(name: string): Pkg {
  const p = new Pkg(join(TMP, name)); mkdirSync(p.root, { recursive: true }); p.git('init', '-q');
  p.put('src/a.ts', 'export const a = 1;\n'); p.put('package.json', '{"name":"x","type":"module","version":"1.0.0","scripts":{"test":"a"}}\n'); p.put('README.md', 'words\n\n```ts\nrun();\n```\n'); p.put('docs/LIMITS.md', '1. a\n'); p.put('docs/gate3/E1-PLAN.md', 'plan\n');
  p.put('test/fix.ts', 'export const f = 1;\n'); p.put('test/m.unit.ts', "import { f } from './fix.ts';\nvoid f;\n"); p.put('test/cells.unit.ts', "import './fix.ts';\n"); copyFileSync(new URL('./done.ts', import.meta.url), join(p.root, 'test/done.ts'));
  p.put('docs/status/cells.json', JSON.stringify(CELLS)); p.put('docs/status/not-done.ts', LIST); p.put('docs/fixes/lane.md', `# 고침\n\n## 하나\n${LINES.join('\n')}\n`); p.commit();
  const w = { browser: '1', throttle: '4', lace: '2', tgz: 'h', seal: 'e', raw: 'r', seed: 's', diff: 'd', scenesWrittenBefore: 'x', planCommit: 'c' };
  for (const c of CRITERIA) for (const need of c.needs) for (let i = 0; i < (need.many ?? 1); i++) { // the smallest numbers that meet the threshold
    const counts: Record<string, number> = {}; for (const rule of need.want) { const [, k, , v] = /^(\w+)(>=|<=|=)(\w+)$/.exec(rule)!; counts[k] = /^\d+$/.test(v) ? Number(v) : counts[v]; }
    p.measure(c.n, need.run.endsWith(':') ? `${need.run}${i}` : need.run, counts, { with: w });
  }
  p.measure(13, 'test/cells.unit.ts', { failed: 0 }, { log: CELL_LOG, command: 'node test/cells.unit.ts' }); p.measure(13, 'test/m.unit.ts', { failed: 0 }); p.measure(13, 'never-review', {}, { list: { upheld: ['b.first.v-dust'] } }); p.measure(13, 'mutants', {}, { log: 'REDDENS M1 b.call.w-refuse\n' });
  p.measure(14, 'user-approval', {}, { list: { approved: ['S1'] }, with: { where: 'chat' } }); p.measure(14, 'refutation', {}, { list: { upheld: ['P1'] }, with: { where: 'log' } }); for (const f of ['app', 'sdk']) p.measure(14, `finder:${f}`, { open: 0 });
  p.measure(15, 'neighbours', { fixes: 1, reviewed: 1, open: 0 });
  for (const r of [1, 2]) { for (const e of ['break', 'accept', 'review']) p.measure(16, `round:${r}:${e}`, { blocking: 0 }, { with: { session: 's', company: 'o' } }); p.measure(16, `round:${r}:planted`, { planted: 6, old: 3, fresh: 3, byBreak: 4, byReview: 4, together: 5 }); }
  p.measure(16, 'grid', GRID); p.measure(16, 'random', { stories: 30_000, nodeStories: 1_200, blocking: 0 }, { with: { seed: '1' } }); p.measure(16, 'finders', { finders: 2, new: 0 }); p.commit('records'); return p;
}
const base = whole('base');
{ const r = await judge(base.root); assert.deepEqual(r.verdicts.filter((v) => !v.holds), []); assert.equal(r.n, 16); const c = spawnSync('node', ['test/done.ts'], { cwd: base.root, encoding: 'utf8' }); assert.equal(c.status, 0, c.stdout + c.stderr); assert.match(c.stdout, new RegExp(`^커밋 ${base.git('rev-parse', 'HEAD')}\n16/16`)); assert.match(c.stdout, /16개가 다 찼어요/); ok('all 16 hold on a package with every record: 16/16, exit 0'); }
{ const p = new Pkg(join(TMP, 'none')); cpSync(base.root, p.root, { recursive: true }); rmSync(join(p.root, 'docs/status/records'), { recursive: true }); const r = await judge(p.root); assert.equal(r.n, 0); assert(r.verdicts.every((v) => v.why.length)); const c = spawnSync('node', ['test/done.ts'], { cwd: p.root, encoding: 'utf8' }); assert.equal(c.status, 1); assert.match(c.stdout, /\n0\/16\n/); ok('no records: 0/16, a reason for each, exit 1'); }

let k = 0;
/** Breaks one thing in a copy where all 16 hold; `not` = the criteria that must no longer hold, `why` = what the first of them says. */
async function broken(what: string, not: number[], why: RegExp, change: (p: Pkg) => void) {
  const p = new Pkg(join(TMP, `c${k++}`)); cpSync(base.root, p.root, { recursive: true }); change(p); const r = await judge(p.root), no = r.verdicts.filter((v) => !v.holds);
  assert.deepEqual(no.map((v) => v.n), not, `${what}: ${JSON.stringify(no)}`); if (not.length) assert.match(no.find((v) => v.n === not[0])!.why.join('\n'), why, what); ok(what); rmSync(p.root, { recursive: true, force: true });
}
const CODE = CRITERIA.map((c) => c.n).filter((x) => x !== 9);
// what the record covers
await broken('a record of another commit, product code changed since: every criterion that depends on it says 안 참', CODE, /잰 뒤에 바뀐 파일: src\/a\.ts/, (p) => { p.add('src/a.ts', '// x\n'); p.commit(); });
await broken('product code changed and not committed: the same', CODE, /src\/a\.ts/, (p) => p.add('src/a.ts', '// x\n'));
await broken('a new product file, not committed: the same', CODE, /src\/b\.ts/, (p) => p.put('src/b.ts', ''));
await broken('only a page changed: only the criteria of documents', [9, 10, 14, 16], /docs\/LIMITS\.md/, (p) => { p.add('docs/LIMITS.md', '2. b\n'); p.commit(); });
await broken('README words changed: also the two that follow START; the situation table keeps (its examples are the same)', [8, 9, 10, 12, 14, 16], /README\.md/, (p) => { p.put('README.md', 'other words\n\n```ts\nrun();\n```\n'); p.commit(); });
await broken('an example in README changed: the situation table too', [8, 9, 10, 12, 13, 14, 16], /README\.md/, (p) => { p.put('README.md', 'words\n\n```ts\nwalk();\n```\n'); p.commit(); });
await broken('a page nothing depends on, a script name in package.json: nothing', [], /x/, (p) => { p.put('docs/NOTES.md', 'x'); p.json('package.json', (x) => { x.scripts.more = 'b'; }); p.commit(); });
await broken('the version in package.json', CODE, /package\.json/, (p) => { p.json('package.json', (x) => { x.version = '2.0.0'; }); p.commit(); });
await broken('the measuring script changed: what it measured no longer counts', CRITERIA.map((c) => c.n), /test\/m\.unit\.ts/, (p) => { p.add('test/m.unit.ts', '// x\n'); p.commit(); });
{ const p = whole('judge'); p.add('test/fix.ts', "import './done.ts';\n"); p.commit(); p.measure(16, 'grid', GRID); p.commit('r'); const at = () => { const w = new Where(p.root); return w.stale(w.record(16)!.runs.find((r) => r.run === 'grid')!, CRITERIA[15].deps); }; assert.deepEqual(at(), []); p.add('test/done.ts', '// x\n'); p.commit(); assert.deepEqual(at(), [], 'the judge changed, not what was measured'); p.add('test/fix.ts', '// x\n'); p.commit(); assert.match(at().join(), /test\/fix\.ts/); console.log('ok a changed judge ends no record, a changed script does'); }
await broken('a file the measuring script imports changed', CRITERIA.map((c) => c.n), /test\/fix\.ts/, (p) => { p.add('test/fix.ts', '// x\n'); p.commit(); });
await broken('a commit nobody has', [2], /모르는 커밋 1111111/, (p) => p.run(2, 'slow-cpu', (r) => { r.commit = '1'.repeat(40); }));
await broken('a short commit number', [2], /모르는 커밋/, (p) => p.run(2, 'slow-cpu', (r) => { r.commit = r.commit.slice(0, 7); }));
await broken('a hash of files that is not of that commit', [2], /그 커밋의 것이 아니에요/, (p) => p.run(2, 'slow-cpu', (r) => { r.covers = '0'.repeat(64); }));
// the log
await broken('the log is gone', [6], /로그가 없어요\(test\/logs\/6-lace\.txt\)/, (p) => unlinkSync(join(p.root, 'test/logs/6-lace.txt')));
await broken('the log was changed after the record', [6], /로그가 적힌 뒤에 바뀌었어요/, (p) => p.add('test/logs/6-lace.txt', 'one more line\n'));
await broken('no log written', [6], /로그가 없어요/, (p) => p.run(6, 'lace', (r) => { delete r.log; }));
await broken('a log outside the package', [6], /로그가 없어요/, (p) => p.run(6, 'lace', (r) => { r.log = '../x.txt'; }));
// what was counted
await broken('one round lost', [6], /lost 1\(필요 =0\)/, (p) => p.run(6, 'lace', (r) => { r.counts.lost = 1; }));
await broken('one round short', [6], /rounds 39/, (p) => p.run(6, 'lace', (r) => { r.counts.rounds = 39; }));
await broken('a number left out', [6], /twice 안 적힘/, (p) => p.run(6, 'lace', (r) => { delete r.counts.twice; }));
await broken('not as many restored as asked', [1], /restored 39/, (p) => p.run(1, 'store', (r) => { r.counts.restored = 39; }));
await broken('the wallet version left out', [6], /lace 안 적힘/, (p) => p.run(6, 'lace', (r) => { delete r.with.lace; }));
// 7 and 8: the evidence run
await broken('7: no plain arm', [7], /기록 없음: plain/, (p) => p.json('docs/status/records/7.json', (x) => { x.runs = x.runs.filter((r: any) => r.run !== 'plain'); }));
for (const k of ['lost', 'double', 'stuck', 'offPlan']) await broken(`7: one guarded run with ${k}: also the hidden check of the four developers`, [7, 8], new RegExp(`${k} 1`), (p) => p.run(7, 'guarded', (r) => { r.counts[k] = 1; }));
await broken('7: 239 guarded runs', [7, 8], /runs 239/, (p) => p.run(7, 'guarded', (r) => { r.counts.runs = 239; }));
await broken('7: more than one in twenty did not end', [7, 8], /incompletePct 5\.4/, (p) => p.run(7, 'guarded', (r) => { r.counts.incompletePct = 5.4; }));
await broken('7: the apps as they are went wrong in less than 30 %: the rig is not that of before', [7], /wrongPct 28\.3/, (p) => p.run(7, 'plain', (r) => { r.counts.wrongPct = 28.3; }));
await broken('7: the arms are of two runs of the rig', [7], /한 번의 실행에서 나온 것이 아니에요/, (p) => p.run(7, 'plain', (r) => { r.with.raw = 'other'; }));
await broken('7: another package than the others measured', [12], /꾸러미의 해시가 서로 달라요/, (p) => p.run(7, 'guarded', (r) => { r.with.tgz = 'other'; }));
await broken('7: the plan changed after the run', [7, 8], /E1-PLAN\.md/, (p) => { p.put('docs/gate3/E1-PLAN.md', 'another plan'); p.commit(); });
await broken('8: what was measured is not what the developers put in', [8], /해시가 달라요/, (p) => p.run(8, 'developers', (r) => { r.with.diff = 'other'; }));
await broken('one run missing', [3], /기록 없음: plaintext/, (p) => p.json('docs/status/records/3.json', (x) => { x.runs = x.runs.filter((r: any) => r.run !== 'plaintext'); }));
await broken('a void round without its reason', [4], /무효 회차 1의 까닭/, (p) => p.run(4, 't3-time', (r) => { r.voids = 1; }));
await broken('a void round with its reason', [], /x/, (p) => p.run(4, 't3-time', (r) => { r.voids = 1; r.voidWhy = 'the node did not start'; }));
await broken('no number of void rounds', [4], /무효 회차 수가 없어요/, (p) => p.run(4, 't3-time', (r) => { delete r.voids; }));
await broken('three measurements of two packages', [12], /꾸러미의 해시가 서로 달라요/, (p) => p.run(6, 'lace', (r) => { r.with.tgz = 'other'; }));
await broken('a record file that is no JSON', [5], /기록 없음/, (p) => p.put('docs/status/records/5.json', '{'));
await broken('the record of another criterion', [5], /기록 없음/, (p) => p.put('docs/status/records/5.json', readFileSync(join(p.root, 'docs/status/records/2.json'), 'utf8')));
// 13
const cell = (id: string, x: object) => (p: Pkg) => p.json('docs/status/cells.json', (t) => { t.cells[id] = x; }), T = 'test/cells.unit.ts';
await broken('13: a blank cell', [13], /빈칸 1: b\.call\.power/, cell('b.call.power', { status: 'blank' }));
await broken('13: a cell not measured', [13], /안 잼 1/, cell('b.call.power', { status: 'unmeasured' }));
await broken('13: a red cell', [13], /빨강 1/, cell('b.call.power', { status: 'red' }));
await broken('13: a cell the recorded run did not print', [13], /기록에 이 결과가 없는 칸 1: b\.call\.power/, cell('b.call.power', { status: 'kept', test: T }));
await broken('13: a cell of a test that has no record', [13], /기록 없음: test\/other/, cell('b.call.power', { status: 'kept', test: 'test/other.unit.ts' }));
await broken('13: a cell nobody tried to refute', [13], /반박해 보지 않은 칸 1/, cell('b.call.power', { status: 'never' }));
await broken('13: a limit that is on no list', [13], /승인되지 않았어요: 77/, (p) => { cell('b.call.p-tab', { status: 'limit', test: T, limit: '77' })(p); });
const relog = (s: string) => (p: Pkg) => { p.put('test/logs/13-test-cells.unit.ts.txt', s); record(p.root, 13, T, { log: 'test/logs/13-test-cells.unit.ts.txt', command: `node ${T}`, counts: { failed: 0 } }); };
await broken('13: the situation never occurred (hits=0)', [13], /걸리지 않은 칸 1: b\.call\.w-refuse/, relog(CELL_LOG.replace('hits=1', 'hits=0')));
await broken('13: red in the recorded run', [13], /이 결과가 없는 칸 1/, relog(CELL_LOG.replace('ok [', 'RED [')));
await broken('13: a void round, reason or not', [13], /무효 회차 1/, (p) => p.run(13, T, (r) => { r.voids = 1; r.voidWhy = 'x'; }));
await broken('13: a failed line', [13], /failed 1/, (p) => p.run(13, 'test/m.unit.ts', (r) => { r.counts.failed = 1; }));
await broken('13: no mutant reddens a kept cell', [13], /빨개진 적이 없는 칸 1/, (p) => p.measure(13, 'mutants', {}, { log: 'REDDENS M1 b.call.other\n' }));
await broken('13: no table', [13], /cells\.json이 없어요/, (p) => unlinkSync(join(p.root, 'docs/status/cells.json')));
// 14
await broken('14: something left to fix; what was approved for the old list no longer counts', [13, 14], /./, (p) => { p.put('docs/status/not-done.ts', LIST.replace('];', ", { id: 'F1', cls: 'fix' }];")); p.commit(); });
await broken('14: what can happen is put off, and the user has not answered', [14], /아직 정하지 않았어요: S1/, (p) => { p.put('docs/status/not-done.ts', LIST.replace("cls: 'later' }", "cls: 'later', risk: 'told', userApproved: false }")); p.commit(); p.measure(14, 'user-approval', {}, { list: { approved: ['S1'] }, with: { where: 'chat' } }); p.measure(14, 'refutation', {}, { list: { upheld: ['P1'] }, with: { where: 'log' } }); });
await broken('14: something left to measure', [14], /재지 않은 것 1/, (p) => { p.put('docs/status/not-done.ts', LIST.replace('];', ", { id: 'M1', cls: 'measure' }];")); p.commit(); p.measure(14, 'user-approval', {}, { list: { approved: ['S1'] }, with: { where: 'chat' } }); p.measure(14, 'refutation', {}, { list: { upheld: ['P1'] }, with: { where: 'log' } }); });
const settled = (p: Pkg, by: string) => { p.put('docs/status/not-done.ts', LIST.replace('];', `, { id: 'M1', cls: 'measure', by: ['${by}'] }];`)); p.commit(); p.measure(14, 'user-approval', {}, { list: { approved: ['S1'] }, with: { where: 'chat' } }); p.measure(14, 'refutation', {}, { list: { upheld: ['P1'] }, with: { where: 'log' } }); };
await broken('14: what a run of another criterion measures, and its record holds: measured, and the list is not touched', [], /x/, (p) => settled(p, '9:reader'));
await broken('14: the same, and that record says too little', [9, 14], /재지 않은 것 1: M1|tooStrong/, (p) => { settled(p, '9:reader'); p.run(9, 'reader', (r) => { r.counts.tooStrong = 1; }); });
await broken('14: a run no criterion asks for measures nothing', [14], /재지 않은 것 1: M1/, (p) => settled(p, '9:nobody'));
const brag = (p: Pkg) => { cell('x.docs.brag', { status: 'blank', by: ['9:reader'] })(p); p.commit(); p.measure(13, 'never-review', {}, { list: { upheld: ['b.first.v-dust'] } }); };
await broken('13: a blank that the reader of 9 fills', [], /x/, brag);
await broken('13: the same, and nobody has read', [9, 13], /빈칸 1: x\.docs\.brag|tooStrong/, (p) => { brag(p); p.run(9, 'reader', (r) => { r.counts.tooStrong = 1; }); });
await broken('14: one item the user did not approve', [14], /사용자가 승인하지 않은 것 1/, (p) => p.run(14, 'user-approval', (r) => { r.list.approved = []; }));
await broken('14: one "impossible" nobody refuted, and the limit cell that leans on it', [13, 14], /./, (p) => p.run(14, 'refutation', (r) => { r.list.upheld = []; }));
await broken('14: an approval that says "이번 판에 안 넣음" for what is "원리로 안 됨"', [13, 14], /./, (p) => { p.run(14, 'user-approval', (r) => { r.list.approved = ['S1', 'P1']; }); p.run(14, 'refutation', (r) => { r.list.upheld = []; }); });
await broken('14: a finder left something open', [14], /open 2/, (p) => p.run(14, 'finder:sdk', (r) => { r.counts.open = 2; }));
// 15
await broken('15: a fix with three of the four lines', [15], /옆자리 없음/, (p) => p.put('docs/fixes/lane.md', `## 하나\n${LINES.filter((l) => !l.includes('옆자리')).join('\n')}\n`));
await broken('15: a line with nothing after it', [15], /원인 없음/, (p) => p.put('docs/fixes/lane.md', `## 하나\n- 원인:\n${LINES.slice(1).join('\n')}\n`));
await broken('15: a fix whose neighbours nobody tried', [15], /적힌 고침은 2개인데 옆자리를 본 기록은 1개/, (p) => p.add('docs/fixes/lane.md', `\n## 둘\n${LINES.join('\n')}\n`));
assert.deepEqual(fixFaults('f', `# t\n\n### a\n**원인:** 한 문장이에요\n**옆자리:** 두 곳 봤어요\n**먼저 빨개지는 시험:** test/a.ts\n**이 수정이 새로 만들 수 있는 문제:** 없어 보여요\n\n## 그 밖\n글\n`), { fixes: 1, out: [] }); ok('15: the four lines in bold, a section that is no fix is left alone');
// 16
const drop = (re: RegExp) => (p: Pkg) => p.json('docs/status/records/16.json', (x) => { x.runs = x.runs.filter((r: any) => !re.test(r.run)); });
await broken('16: one round only', [16], /잇달아 두 번 둘러본 기록이 없어요\(1번\)/, drop(/^round:2:/));
await broken('16: a blocking problem in the last round', [16], /round:2:review: blocking 1/, (p) => p.run(16, 'round:2:review', (r) => { r.counts.blocking = 1; }));
await broken('16: the eyes missed too many planted defects', [16], /byBreak 3\(필요 >=4\)/, (p) => p.run(16, 'round:1:planted', (r) => { r.counts.byBreak = 3; }));
await broken('16: an eye missing', [16], /기록 없음: round:2:accept/, drop(/^round:2:accept/));
await broken('16: which company looked is not written', [16], /company 안 적힘/, (p) => p.run(16, 'round:2:review', (r) => { delete r.with.company; }));
await broken('16: six rounds', [16], /둘러보기 6번/, (p) => p.json('docs/status/records/16.json', (x) => { const old = x.runs.filter((r: any) => r.run.startsWith('round:2:')); for (const i of [3, 4, 5, 6]) x.runs.push(...old.map((r: any) => ({ ...r, run: r.run.replace(':2:', `:${i}:`) }))); }));
for (const k of ['red', 'lost', 'double', 'falseSentence', 'deadEnd']) await broken(`13, 16: the grid with one ${k}`, [13, 16], new RegExp(`${k} 1`), (p) => p.run(16, 'grid', (r) => { r.counts[k] = 1; }));
await broken('13, 16: a cell of the grid that was not told', [13, 16], /told 8/, (p) => p.run(16, 'grid', (r) => { r.counts.told = 8; }));
{ const p = whole('measured'), w = () => new Where(p.root); assert.equal(measured(w(), ['16:grid', '16:random']), true, 'the machine runs of 16 count as measured: the random stories wait for the grid'); p.run(16, 'grid', (r) => { r.counts.red = 1; }); assert.equal(measured(w(), ['16:grid']), false); }
await broken('13, 16: how much of the grid was not reached is not written', [13, 16], /notReachedPct 안 적힘/, (p) => p.run(16, 'grid', (r) => { delete r.counts.notReachedPct; }));
await broken('13, 16: too few random stories', [13, 16], /stories 29999/, (p) => p.run(16, 'random', (r) => { r.counts.stories = 29_999; }));
await broken('13, 16: no random stories', [13, 16], /기록 없음: random/, drop(/^random$/));
// the writer
{ const p = new Pkg(join(TMP, 'w')); cpSync(base.root, p.root, { recursive: true }); p.add('src/a.ts', '// x\n'); p.put('test/logs/n.txt', 'x\n'); assert.throws(() => record(p.root, 6, 'lace', { log: 'test/logs/n.txt', command: 'x' }), /커밋 안 된 파일이 있어요: src\/a\.ts/); assert.throws(() => record(p.root, 6, 'lace', { log: 'test/logs/none.txt', command: 'x' }), /로그가 없어요/); p.commit();
  const c = spawnSync('node', ['test/done.ts', 'record', '2', 'key-derivation', '--log', 'test/logs/n.txt', '--command', 'node test/m.unit.ts', '--with', 'a=b=c', 'restores=3', 'perRestore=1'], { cwd: p.root, encoding: 'utf8' }); assert.equal(c.status, 0, c.stderr); const r = JSON.parse(readFileSync(join(p.root, 'docs/status/records/2.json'), 'utf8')).runs; assert.equal(r.length, 3); const m = r.find((x: any) => x.run === 'key-derivation'); assert.deepEqual([m.counts, m.with, m.voids, m.commit], [{ restores: 3, perRestore: 1 }, { a: 'b=c' }, 0, p.git('rev-parse', 'HEAD')]);
  const v = (await judge(p.root)).verdicts[1]; assert(!v.why.some((x) => x.startsWith('key-derivation'))); assert(v.why.some((x) => x.startsWith('slow-cpu'))); const bad = spawnSync('node', ['test/done.ts', 'record', '2', 'slow-cpu', '--log', 'test/logs/n.txt', 'p95Ms='], { cwd: p.root, encoding: 'utf8' }); assert.notEqual(bad.status, 0); ok('record: writes the run of this commit, keeps the others, refuses uncommitted files, a missing log and a number that is none'); }
assert.deepEqual(unmet(['a=b', 'c<=2', 'd>=1'], { a: 1, b: 1, c: 2, d: 1 }), []); assert.equal(unmet(['a=b', 'c<=2', 'd>=1'], { a: 1, b: 2, c: 3, d: 0 }).length, 3); assert.equal(unmet(['a=0'], { a: Number.NaN }).length, 1); ok('thresholds: =, <=, >=, a number that is none');
console.log(`${n} ok`);
