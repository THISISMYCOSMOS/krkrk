// npm run done: how many of the 16 criteria (docs/COMPLETION-CRITERIA-V7.md, thresholds of docs/COMPLETION-CRITERIA-V6.md) hold for the code that is here now.
// It only matches record files with the commit. It never judges and never measures: what was measured is written in docs/status/records/<criterion>.json, and no record means 안 참.
//
//   node test/done.ts                       prints commit, n/16, and per criterion 참 or 안 참 with the reason. Exit 0 only at 16/16
//   node test/done.ts --json                the same as JSON
//   node test/done.ts record <criterion> <run> --log <file> --command "<what was run>" [--voids n --void-why "…"] [--with k=v]… [--list name=a,b]… key=number…
//                                           writes the run into the record file (commit, hash of the log, hash of the files it covers). Refuses when a covered file is not committed.
//   node test/done.ts needs [criterion]     prints what each criterion asks for
//
// A run counts when: its commit is known; the files the criterion depends on are the same now as at that commit (so a change of documents only ends the runs of the documents'
// criteria, and a change of the examples in them those that run the examples); its log is there and has the hash that was written; what it counted meets the threshold; a void round has its reason. Files a criterion depends on: `deps` below, and
// the test scripts named in the command with everything they import.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CellRow } from '../docs/status/make.ts';
import type { Item } from '../docs/status/not-done.ts';

export interface Run { run: string; command: string; commit: string; covers: string; log: string; sha256: string; counts: Record<string, number>; voids: number; voidWhy?: string; with?: Record<string, string>; list?: Record<string, string[]> }
export interface RecordFile { criterion: number; runs: Run[] }
/** One thing a criterion asks for. `run`: the name in the record file (`app:` = any name that begins so, `many` of them). `want`: `early=0`, `requests>=40`, `restored=requests`. */
export interface Need { run: string; many?: number; want: string[]; with?: string[]; deps?: string[]; noVoids?: true }
export interface Criterion { n: number; name: string; deps: string[]; needs: Need[]; own?: (w: Where) => string[] }

// What the library is made of, and what people read. A name that ends in / is a folder. package.json counts by what a user gets of it, not by its scripts.
/** What reads a record and never makes one: the judge, and the hand-written list it reads. The scripts that measure import them, but a change of these changes no number that was counted; the thresholds are asked again each time. (Where a criterion names one of them, its change counts.) */
const JUDGE = ['test/done.ts', 'docs/status/not-done.ts'];
const PRODUCT = ['src/', 'start/', 'portable/', 'vault/', 'flow/', 'ui/', 'support/', 'audit/', 'lab/', 'compact/', 'bin/', 'package.json', '!README', '!lab/README', '!.md'], STATUS = ['docs/status/not-done.ts'];
const START = ['README.md', 'README.en.md', 'docs/START.md', 'docs/START.en.md', 'docs/START-NODE.md', 'docs/START-NODE.en.md', 'docs/START-DETAILS.md', 'docs/START-DETAILS.en.md', 'docs/BACKUP-STORE.md', 'docs/BACKUP-STORE.en.md', 'examples/'];
const DOCS = [...START, 'DESIGN.md', 'docs/LIMITS.md', 'docs/LIMITS.en.md', 'docs/REFERENCE.md', 'docs/REFERENCE.en.md', 'docs/EVIDENCE.md', 'docs/EVIDENCE.en.md', 'docs/TOOLS.md', 'docs/TOOLS.en.md', 'docs/TRY.md', 'docs/TRY.en.md', 'docs/WHEN-NOT.md', 'docs/INVARIANTS.md', 'docs/DECISIONS.md', 'docs/BACKUP-FORMAT.md', 'docs/JOURNAL-FORMAT.md', 'docs/CHANGES.md', 'vault/README.md', 'flow/README.md', 'lab/README.md', 'audit/RULES.md'];
/** The tests of the situation table run the examples of these pages: `code:` counts only what stands in their code blocks. */
const EXAMPLES = ['code:README.md', 'code:docs/START.md', 'code:docs/START-DETAILS.md', 'code:docs/TOOLS.md', 'code:docs/REFERENCE.md'], cellDeps = (test: string) => (['test/docs.check.ts', 'test/docs.run.unit.ts'].includes(test) ? [...PRODUCT, ...DOCS] : [...PRODUCT, ...EXAMPLES]);
/** The machine's part of 13 and 16 (V7, amended 2026-12-30): every cell of test/stress/grid.ts once, then 30,000 random stories once. A cell whose fault never came is not green: its share is written down. */
const MACHINE: Need[] = [{ run: 'grid', want: ['sets=11', 'cells>=1', 'told=cells', 'red=0', 'lost=0', 'double=0', 'falseSentence=0', 'deadEnd=0', 'notReached>=0', 'notReachedPct>=0'] }, { run: 'random', want: ['stories>=30000', 'nodeStories>=1200', 'blocking=0'], with: ['seed'] }];
const EYES = ['break', 'accept', 'review'] as const, FEATURES = ['wallet-window', 'precheck', 'transfer', 'steps'];

export const CRITERIA: Criterion[] = [
  { n: 1, name: '백업이 먼저 있다', deps: PRODUCT, needs: [
    ...['store', 'file'].map((run) => ({ run, want: ['requests>=40', 'firstCalls>=20', 'firstDeploys>=20', 'killed>=20', 'early=0', 'restored=requests'], with: ['browser'] })),
    { run: 'by-hand', want: ['requests>=20', 'early=0'], with: ['browser'] }, { run: 'no-screen', want: ['starts>=1', 'startedAnyway=0'] }] },
  { n: 2, name: '백업이 늦추지 않는다', deps: PRODUCT, needs: [{ run: 'added-time', want: ['on>=30', 'off>=30', 'medianMs<=500', 'p95Ms<=1500'] }, { run: 'slow-cpu', want: ['on>=30', 'off>=30', 'p95Ms<=3000'], with: ['throttle'] }, { run: 'key-derivation', want: ['restores>=1', 'perRestore=1'] }] },
  { n: 3, name: '저장소가 나쁘게 굴어도, 기기가 둘이어도', deps: PRODUCT, needs: [{ run: 'store-table', want: ['rows>=5', 'perRow>=1', 'wrong=0'] }, { run: 'bad-envelopes', want: ['kinds>=7', 'overwritten=0'] },
    { run: 'plaintext', want: ['found=0', 'foundWithoutEncryption>=1'] }, { run: 'old-device', want: ['tries>=20', 'sent=0'] }] },
  { n: 4, name: '느린 두 칸', deps: PRODUCT, needs: [{ run: 't3-time', want: ['perCell>=5', 'refuseOverMs<=6000', 'importOverMs<=6000', 'otherCells>=19', 'newlyOver=0', 'causesWritten=2'] }] },
  { n: 5, name: '새 기능마다 끊김 표가 맞다', deps: PRODUCT, needs: [...FEATURES.map((f) => ({ run: `feature:${f}`, want: ['rows>=1', 'perRow>=10', 'wrong=0'] })), { run: 'mutants', want: ['planted>=1', 'survived=0'] }] },
  { n: 6, name: '실제 브라우저, 실제 Lace', deps: PRODUCT, needs: [{ run: 'lace', want: ['scenes>=8', 'perScene>=5', 'rounds>=40', 'lost=0', 'twice=0', 'silent=0', 'falseRefusal=0'], with: ['lace', 'tgz'] }] },
  { n: 7, name: '우리 장면이 아닌 곳에서도', deps: [...PRODUCT, 'docs/gate3/E1-PLAN.md'], needs: [ // the evidence run (docs/gate3/E1-PLAN.md). stuck=0 is the old "the next call succeeds"
    { run: 'guarded', want: ['runs=240', 'apps=4', 'cuts=6', 'perCell=10', 'lost=0', 'double=0', 'stuck=0', 'incompletePct<=5', 'offPlan=0'], with: ['planCommit', 'seal', 'diff', 'raw', 'tgz'] },
    { run: 'plain', want: ['runs=60', 'apps=4', 'cuts=6', 'wrongPct>=30', 'incompletePct<=5', 'offPlan=0'], with: ['planCommit', 'seal', 'raw'] }], own: (w) => (new Set(['guarded', 'plain'].flatMap((r) => { const x = w.record(7)?.runs.find((y) => y.run === r)?.with; return x ? [`${x.seal} ${x.raw}`] : []; })).size > 1 ? ['두 팔이 한 번의 실행에서 나온 것이 아니에요(봉인이나 원자료의 해시가 달라요)'] : []) },
  { n: 8, name: '처음 쓰는 개발자(대리)', deps: [...PRODUCT, ...START], needs: [{ run: 'developers', want: ['developers>=5', 'alone=developers', 'inEvidence=4', 'hiddenChecks=3', 'passedAll=developers', 'medianMinutes<=60', 'internalImports=0', 'stuckOpen=0'], with: ['diff'] }], own: (w) => { // four of the five put it into the apps of the evidence run: its cuts are their hidden check
    const mine = w.record(8)?.runs.find((r) => r.run === 'developers')?.with?.diff, theirs = w.record(7)?.runs.find((r) => r.run === 'guarded')?.with?.diff; return [...(measured(w, ['7:guarded']) ? [] : ['넷의 숨긴 확인인 7번의 끊김(guarded)이 안 찼어요']), ...(mine && theirs && mine !== theirs ? ['개발자들이 끼운 코드와 7번이 잰 코드의 해시가 달라요'] : [])]; } },
  { n: 9, name: '문서가 정직하다', deps: DOCS, needs: [{ run: 'numbers', want: ['claims>=1', 'mismatch=0', 'withoutLog=0', 't3Missing=0', 'limitsWithoutTag=0'] }, { run: 'reader', want: ['claims>=30', 'tooStrong=0'] }] },
  { n: 10, name: '독립 인수', deps: [...PRODUCT, ...DOCS], needs: [{ run: 'acceptance', want: ['scenes>=1', 'lost=0', 'twice=0', 'exampleDefects=0', 'deadEnds=0', 'accepted=1'], with: ['scenesWrittenBefore'] }] },
  { n: 11, name: '전체 회귀, 한 번', deps: PRODUCT, needs: [{ run: 'npm-test', want: ['ok>=1', 'failed=0'] }, { run: 'mutants', want: ['planted>=1', 'survived=0'] }, { run: 'long-properties', want: ['stories>=1', 'failed=0'] },
    { run: 't3', want: ['ga=1', 'na=1', 'da=1', 'ma=1', 'raNewRounds>=10', 'raNewOk=raNewRounds', 'raOriginal>=0'], with: ['planCommit', 'tgz'] }] },
  { n: 12, name: '꾸러미가 그대로 쓰인다', deps: [...PRODUCT, ...START], needs: [{ run: 'install', want: ['call=1', 'cut=1', 'restore=1'], with: ['tgz'] }, { run: 'upgrade', want: ['rows>=17', 'perRow>=1', 'wrong=0'] }], own: (w) => {
    const of = (c: number, r: string) => w.record(c)?.runs.find((x) => x.run === r)?.with?.tgz, all = [of(6, 'lace'), of(7, 'guarded'), of(11, 't3'), of(12, 'install')]; return new Set(all.filter(Boolean)).size > 1 ? ['6, 7, 11, 12번이 잰 꾸러미의 해시가 서로 달라요'] : []; } },
  { n: 13, name: '상황표에 빈칸이 없다', deps: PRODUCT, needs: [], own: cellsHold },
  { n: 14, name: '알고도 넘긴 것이 없다', deps: STATUS, needs: [], own: listHolds },
  { n: 15, name: '고친 것마다 옆을 봤다', deps: PRODUCT, needs: [], own: fixesHold },
  { n: 16, name: '두 번 잇달아 봐도 새로 나오는 것이 없다', deps: PRODUCT, needs: [], own: roundsHold },
];

const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex'), few = (a: string[], n = 3) => a.slice(0, n).join(', ') + (a.length > n ? ` 외 ${a.length - n}개` : '');
/** The package folder: its files now and at any commit, its records. */
export class Where {
  readonly root: string; #trees = new Map<string, Map<string, string>>(); #texts = new Map<string, string | null>(); #covers = new Map<string, { hash: string; files: Map<string, string> }>(); #knows = new Map<string, boolean>(); #head: string | null = null; #dirty: string[] | null = null;
  constructor(root: string) { this.root = resolve(root); }
  git(...a: string[]): string | null { try { return execFileSync('git', a, { cwd: this.root, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } }
  get head(): string { return this.#head ??= this.git('rev-parse', 'HEAD')?.trim() ?? ''; }
  knows(commit: string): boolean { let k = this.#knows.get(commit); if (k === undefined) this.#knows.set(commit, k = /^[0-9a-f]{40}$/.test(commit) && this.git('cat-file', '-e', `${commit}^{commit}`) !== null); return k; }
  /** Files that are not as committed (the records themselves aside). */
  dirty(): string[] { return this.#dirty ??= [...new Set([...(this.git('diff', '--name-only', '--relative', 'HEAD') ?? '').split('\n'), ...(this.git('ls-files', '-o', '--exclude-standard') ?? '').split('\n')])].filter((f) => f && !f.startsWith('docs/status/records/') && !f.startsWith('node_modules')); }
  /** path -> blob. rev '' = the files as they lie here now. */
  tree(rev: string): Map<string, string> {
    let t = this.#trees.get(rev); if (t) return t; t = new Map();
    for (const l of (this.git('ls-tree', '-r', rev || 'HEAD') ?? '').split('\n')) { const m = /^\d+ blob ([0-9a-f]+)\t(.+)$/.exec(l); if (m) t.set(m[2], m[1]); }
    if (!rev) for (const f of this.dirty()) if (existsSync(join(this.root, f))) t.set(f, this.git('hash-object', f)?.trim() ?? '?'); else t.delete(f);
    this.#trees.set(rev, t); return t;
  }
  text(path: string, rev = ''): string | null {
    const k = `${rev}:${path}`; if (this.#texts.has(k)) return this.#texts.get(k)!;
    const blob = rev && this.tree(rev).get(path), s = blob && blob !== this.tree('').get(path) ? this.git('show', `${rev}:./${path}`) : rev && !blob ? null : existsSync(join(this.root, path)) ? readFileSync(join(this.root, path), 'utf8') : null; this.#texts.set(k, s); return s;
  }
  /** The files `deps` names and the scripts of `command` with all they import, and one hash over them. */
  covers(deps: string[], command: string, rev = ''): { hash: string; files: Map<string, string> } {
    const key = `${rev}\n${deps.join()}\n${command}`, had = this.#covers.get(key); if (had) return had;
    const tree = this.tree(rev), files = new Map<string, string>(), no = deps.filter((d) => d.startsWith('!')).map((d) => d.slice(1)), yes = deps.filter((d) => !d.startsWith('!'));
    for (const [f, blob] of tree) if (yes.some((d) => (d.endsWith('/') ? f.startsWith(d) && !no.some((x) => (x.startsWith('.') ? f.endsWith(x) : f.startsWith(x))) : f === d))) files.set(f, blob);
    for (const d of yes) if (d.startsWith('code:') && tree.has(d.slice(5))) files.set(`${d.slice(5)} (예시 코드)`, sha([...(this.text(d.slice(5), rev) ?? '').matchAll(/^```.*\n([\s\S]*?)^```/gm)].map((m) => m[1]).join('\0')));
    const queue = [...command.matchAll(/(?:^|[\s"'=])((?:test|lab|docs\/status)\/[\w./-]+\.(?:ts|mjs|cjs|js|sh))/g)].map((m) => m[1]);
    for (let f = queue.pop(); f !== undefined; f = queue.pop()) {
      if (files.has(f) || !tree.has(f)) continue; files.set(f, tree.get(f)!);
      for (const m of (this.text(f, rev) ?? '').matchAll(/(?:from\s+|import\(\s*|import\s+|require\(\s*)(['"])(\.\.?\/[^'"]+)\1/g)) queue.push(posix.join(posix.dirname(f), m[2]));
    }
    if (files.has('package.json')) { const { version, dependencies, peerDependencies, exports, files: packed, bin } = JSON.parse(this.text('package.json', rev) ?? '{}'); files.set('package.json', sha(JSON.stringify({ version, dependencies, peerDependencies, exports, packed, bin }))); }
    const out = { files, hash: sha([...files].map(([f, b]) => `${f} ${b}\n`).sort().join('')) }; this.#covers.set(key, out); return out;
  }
  record(n: number): RecordFile | null { const s = this.text(`docs/status/records/${n}.json`); if (s === null) return null; try { const r = JSON.parse(s) as RecordFile; return r.criterion === n && Array.isArray(r.runs) ? r : { criterion: n, runs: [] }; } catch { return { criterion: n, runs: [] }; } }
  /** Why this run does not count for the code that is here now. Empty: it counts. */
  stale(run: Run, deps: string[], noVoids = false): string[] {
    const out: string[] = [], said = (s: string) => out.push(`${run.run}: ${s}`);
    if (!this.knows(run.commit)) said(`모르는 커밋 ${String(run.commit).slice(0, 7)}의 기록`);
    else {
      const then = this.covers(deps, run.command, run.commit), now = this.covers(deps, run.command);
      if (then.hash !== run.covers) said('적힌 파일 해시가 그 커밋의 것이 아니에요');
      else { const off = [...new Set([...then.files.keys(), ...now.files.keys()])].filter((f) => then.files.get(f) !== now.files.get(f) && !(JUDGE.includes(f) && !deps.includes(f))).sort(); if (off.length) said(`잰 뒤에 바뀐 파일: ${few(off)}`); }
    }
    const log = run.log && !run.log.includes('..') ? join(this.root, run.log) : '';
    if (!log || !existsSync(log)) said(`로그가 없어요(${run.log || '안 적힘'})`); else if (sha(readFileSync(log)) !== run.sha256) said(`로그가 적힌 뒤에 바뀌었어요(${run.log})`);
    if (!Number.isInteger(run.voids) || run.voids < 0) said('무효 회차 수가 없어요'); else if (run.voids > 0 && noVoids) said(`무효 회차 ${run.voids}`); else if (run.voids > 0 && !run.voidWhy) said(`무효 회차 ${run.voids}의 까닭이 없어요`);
    return out;
  }
  log(run: Run): string { try { return readFileSync(join(this.root, run.log), 'utf8'); } catch { return ''; } }
}
/** `restored=requests` over what a run counted: what is not met. */
export function unmet(want: string[], counts: Record<string, number> = {}): string[] {
  return want.flatMap((w) => { const m = /^(\w+)(>=|<=|=)(\w+)$/.exec(w)!, a = counts[m[1]], b = /^\d+$/.test(m[3]) ? Number(m[3]) : counts[m[3]]; return typeof a !== 'number' || typeof b !== 'number' ? [`${m[1]} 안 적힘`] : (m[2] === '=' ? a === b : m[2] === '>=' ? a >= b : a <= b) ? [] : [`${m[1]} ${a}(필요 ${m[2]}${m[3]})`]; });
}
/** What is missing of the needs of one criterion. */
export function missing(w: Where, c: Criterion, needs = c.needs): string[] {
  const runs = w.record(c.n)?.runs ?? [], out: string[] = [], none: string[] = [];
  for (const need of needs) {
    const mine = runs.filter((r) => (need.run.endsWith(':') ? r.run.startsWith(need.run) : r.run === need.run)); if (mine.length < (need.many ?? 1)) { none.push(need.many ? `${need.run}…(${mine.length}/${need.many})` : need.run); continue; }
    for (const r of mine) { out.push(...w.stale(r, need.deps ?? c.deps, need.noVoids)); const bad = [...unmet(need.want, r.counts), ...(need.with ?? []).filter((k) => !r.with?.[k]).map((k) => `${k} 안 적힘`)]; if (bad.length) out.push(`${r.run}: ${bad.join(', ')}`); }
  }
  return [...(none.length ? [`기록 없음: ${none.join(', ')}`] : []), ...out];
}

const read = <T>(w: Where, f: string): T | null => { try { return JSON.parse(w.text(f)!) as T; } catch { return null; } };
let LIST: { ITEMS: readonly Item[]; LIMIT_OF: Record<string, string[]>; faults(items?: readonly Item[]): string[] } | null = null;
/** `9:reader`: this run of that criterion is there and holds for the code that is here now. */
export function measured(w: Where, by: string[] = []): boolean { return by.length > 0 && by.every((b) => { const i = b.indexOf(':'), c = CRITERIA.find((x) => x.n === Number(b.slice(0, i))), need = [...(c?.needs ?? []), ...(c?.n === 16 ? MACHINE : [])].find((x) => x.run === b.slice(i + 1)); /* 16 has its needs in roundsHold: without this the random stories waited for the grid for ever */ return !!need && !missing(w, c!, [need]).length; }); }
/** 13: the grid and the random stories of 16 hold; every cell of docs/status/cells.json is kept, cannot happen, or is a limit that was approved; each named line is in the recorded run, its situation really occurred, and some mutant turns it red. */
function cellsHold(w: Where): string[] {
  const table = read<{ cells: Record<string, CellRow> }>(w, 'docs/status/cells.json'); if (!table) return ['docs/status/cells.json이 없어요'];
  const cells = Object.entries(table.cells), of = (s: string) => cells.filter(([, x]) => x.status === s && !(s === 'blank' && measured(w, x.by))).map(([id]) => id), out: string[] = [], runs = w.record(13)?.runs ?? [];
  if (!cells.length) return ['상황표가 비어 있어요'];
  for (const [s, name] of [['blank', '빈칸'], ['unmeasured', '안 잼'], ['red', '빨강']]) if (of(s).length) out.push(`${name} ${of(s).length}: ${few(of(s))}`);
  const tests = [...new Set(cells.flatMap(([, x]) => (x.test ? [x.test] : [])))], none = tests.filter((t) => !runs.some((r) => r.run === t)); if (none.length) out.push(`기록 없음: ${few(none)}`);
  for (const t of tests) { const run = runs.find((r) => r.run === t); if (!run) continue;
    out.push(...w.stale(run, cellDeps(t), true)); const bad = unmet(['failed=0'], run.counts); if (bad.length) out.push(`${t}: ${bad.join()}`);
    const seen = new Map([...w.log(run).matchAll(/^(ok|RED|LIMIT .+?) \[([\w.-]+)\] hits=(\d+)/gm)].map((m) => [m[2], { how: m[1] === 'ok' ? 'kept' : m[1] === 'RED' ? 'red' : 'limit', hits: Number(m[3]) }]));
    const mine = cells.filter(([id, x]) => x.test === t && !x.same && /^[bn]\./.test(id)), gone = mine.filter(([id, x]) => seen.get(id)?.how !== x.status).map(([id]) => id), idle = mine.filter(([id]) => seen.get(id)?.hits === 0).map(([id]) => id);
    if (gone.length) out.push(`${t}: 기록에 이 결과가 없는 칸 ${gone.length}: ${few(gone)}`); if (idle.length) out.push(`${t}: 상황이 걸리지 않은 칸 ${idle.length}: ${few(idle)}`); }
  const never = runs.find((r) => r.run === 'never-review'), nots = of('never'), denied = nots.filter((id) => !never?.list?.upheld?.includes(id)); if (never) out.push(...w.stale(never, ['docs/status/cells.json'])); if (denied.length) out.push(`"일어날 수 없음"을 다른 세션이 반박해 보지 않은 칸 ${denied.length}`);
  const mut = runs.find((r) => r.run === 'mutants'), red = new Set(mut ? [...w.log(mut).matchAll(/^REDDENS \S+ ([\w.-]+)$/gm)].map((m) => m[1]) : []), held = cells.filter(([id, x]) => x.status === 'kept' && !x.same && /^[bn]\./.test(id) && !red.has(id)).map(([id]) => id);
  if (mut) out.push(...w.stale(mut, cellDeps(''), true)); else out.push('고장 시험 기록 없음: mutants'); if (mut && held.length) out.push(`판정 코드를 고장 내도 빨개진 적이 없는 칸 ${held.length}`);
  out.push(...missing(w, CRITERIA[15], MACHINE).map((s) => `16번의 기계 시험: ${s}`));
  const ok = approved(w), limits = new Set(cells.flatMap(([, x]) => (x.status === 'limit' ? LIST?.LIMIT_OF[x.limit!] ?? [`${x.limit}`] : []))), open = [...limits].filter((id) => !ok.has(id)); if (open.length) out.push(`"안 지킴" ${of('limit').length}칸의 까닭이 승인되지 않았어요: ${few(open, 8)}`);
  return out;
}
/** Items of the list that were settled: "이번 판에 안 넣음" approved by the user, "원리로 안 됨" upheld by a session that did not write it. */
function approved(w: Where): Set<string> { const runs = (w.record(14)?.runs ?? []).filter((r) => !w.stale(r, STATUS).length), a = (n: string, l: string) => runs.find((r) => r.run === n)?.list?.[l] ?? [], items = LIST?.ITEMS ?? []; return new Set(items.filter((i) => (i.cls === 'later' && a('user-approval', 'approved').includes(i.id)) || (i.cls === 'no' && a('refutation', 'upheld').includes(i.id))).map((i) => i.id)); }
/** 14: nothing left to fix or to measure, the rest approved, and two finders came back with nothing open. */
function listHolds(w: Where): string[] {
  const c = CRITERIA[13], items = LIST?.ITEMS; if (!items?.length) return ['docs/status/not-done.ts가 없어요']; const out = LIST!.faults().map((f) => `목록이 틀렸어요: ${f}`), of = (cls: string) => items.filter((i) => i.cls === cls).map((i) => i.id), ok = approved(w);
  if (of('fix').length) out.push(`고칠 것 ${of('fix').length}`); const open = items.filter((i) => i.cls === 'measure' && !measured(w, i.by)).map((i) => i.id); if (open.length) out.push(`재지 않은 것 ${open.length}: ${few(open, 8)}`);
  const asked = items.filter((i) => i.userApproved === false).map((i) => i.id); if (asked.length) out.push(`될 수 있는 일인데 이번 판에 안 넣기로 한 것을 사용자가 아직 정하지 않았어요: ${few(asked, 8)}`);
  for (const [cls, run, name] of [['no', 'refutation', '"원리로 안 됨"을 반박해 보지 않은 것'], ['later', 'user-approval', '"이번 판에 안 넣음"을 사용자가 승인하지 않은 것']]) { const left = of(cls).filter((id) => !ok.has(id)); if (left.length) out.push(`${name} ${left.length}`); out.push(...missing(w, c, [{ run, want: [], with: ['where'] }]).filter((s) => !s.startsWith('기록 없음') || !left.length)); }
  return [...out, ...missing(w, c, ['finder:app', 'finder:sdk'].map((run) => ({ run, want: ['open=0'], deps: [...PRODUCT, ...DOCS] })))];
}
/** 15: every section of docs/fixes/*.md has the four lines, and another session tried the neighbours of each. */
const LINES: [string, RegExp][] = [['원인', /원인/], ['옆자리', /옆자리/], ['먼저 빨개지는 시험', /빨개지는 시험/], ['새로 만들 수 있는 문제', /새로 만들 수 있는 문제/]];
export function fixFaults(name: string, md: string): { fixes: number; out: string[] } {
  const parts = md.split(/^#{2,3} /m).slice(1).filter((p) => LINES.some(([, re]) => re.test(p))), out = parts.flatMap((p) => { const no = LINES.filter(([, re]) => !p.split('\n').slice(1).some((l) => { const i = l.search(/[:：]/); return i > 0 && re.test(l.slice(0, i)) && l.slice(i + 1).replace(/[*\s|]/g, '').length > 3; })).map(([n]) => n); return no.length ? [`${name} "${p.split('\n')[0].slice(0, 30)}": ${no.join(', ')} 없음`] : []; });
  return { fixes: parts.length, out };
}
function fixesHold(w: Where): string[] {
  const dir = join(w.root, 'docs/fixes'), files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')).sort() : []; if (!files.length) return ['docs/fixes/에 적힌 고침이 없어요', ...missing(w, CRITERIA[14], [{ run: 'neighbours', want: [] }])];
  const all = files.map((f) => fixFaults(f, readFileSync(join(dir, f), 'utf8'))), n = all.reduce((a, x) => a + x.fixes, 0), out = all.flatMap((x) => x.out), run = w.record(15)?.runs.find((r) => r.run === 'neighbours');
  return [...(out.length ? [`네 줄이 덜 찬 고침 ${out.length}: ${few(out, 2)}`] : []), ...missing(w, CRITERIA[14], [{ run: 'neighbours', want: ['fixes>=1', 'reviewed=fixes', 'open=0'] }]), ...(run && run.counts?.fixes !== n ? [`적힌 고침은 ${n}개인데 옆자리를 본 기록은 ${run.counts?.fixes ?? 0}개예요`] : [])];
}
/** 16: the last two rounds of three eyes found nothing that blocks, on one commit, and the eyes were shown to see. */
function roundsHold(w: Where): string[] {
  const c = CRITERIA[15], runs = w.record(16)?.runs ?? [], rounds = [...new Set(runs.flatMap((r) => { const m = /^round:(\d+):/.exec(r.run); return m ? [Number(m[1])] : []; }))].sort((a, b) => a - b), last = rounds.slice(-2), out: string[] = [];
  if (rounds.length > 5) out.push(`둘러보기 ${rounds.length}번(다섯 번까지)`); if (last.length < 2 || last[1] !== last[0] + 1) out.push(`잇달아 두 번 둘러본 기록이 없어요(${rounds.length}번)`);
  for (const r of last) out.push(...missing(w, c, [...EYES.map((e) => ({ run: `round:${r}:${e}`, want: ['blocking=0'], with: ['session', ...(e === 'review' ? ['company'] : [])], ...(e === 'accept' ? { deps: [...PRODUCT, ...DOCS] } : {}) })), { run: `round:${r}:planted`, want: ['planted=6', 'old=3', 'fresh=3', 'byBreak>=4', 'byReview>=4', 'together>=5'] }]));
  const commits = new Set(runs.filter((r) => last.some((n) => r.run.startsWith(`round:${n}:`) && !r.run.endsWith(':accept'))).map((r) => w.covers(PRODUCT, '', w.knows(r.commit) ? r.commit : 'HEAD').hash)); if (commits.size > 1) out.push('두 둘러보기가 본 코드가 서로 달라요');
  return [...out, ...missing(w, c, [...MACHINE, { run: 'finders', want: ['finders>=2', 'new=0'], deps: [...PRODUCT, ...DOCS] }])];
}

export interface Verdict { n: number; name: string; holds: boolean; why: string[]; from: string[] }
export async function judge(root: string): Promise<{ commit: string; dirty: string[]; n: number; verdicts: Verdict[] }> {
  const w = new Where(root), list = join(w.root, 'docs/status/not-done.ts'); LIST = existsSync(list) ? await import(`${list}?${sha(readFileSync(list)).slice(0, 12)}`) : null;
  const verdicts = CRITERIA.map((c) => { const why = [...missing(w, c), ...(c.own?.(w) ?? [])], from = [...new Set((w.record(c.n)?.runs ?? []).map((r) => r.commit))].filter((x) => x !== w.head); return { n: c.n, name: c.name, holds: !why.length && !!w.head, why, from }; });
  return { commit: w.head, dirty: w.dirty(), n: verdicts.filter((v) => v.holds).length, verdicts };
}
/** Writes one run into docs/status/records/<criterion>.json. */
export function record(root: string, n: number, run: string, o: { log: string; command: string; counts?: Record<string, number>; voids?: number; voidWhy?: string; with?: Record<string, string>; list?: Record<string, string[]> }): Run {
  const w = new Where(root), c = CRITERIA.find((x) => x.n === n); if (!c) throw new Error(`기준 ${n}은 없어요`);
  if (!existsSync(join(w.root, o.log))) throw new Error(`로그가 없어요: ${o.log}`);
  const deps = depsOf(c, run), here = w.covers(deps, o.command), committed = w.covers(deps, o.command, w.head), off = [...here.files].filter(([f, b]) => committed.files.get(f) !== b).map(([f]) => f); if (here.hash !== committed.hash) throw new Error(`커밋 안 된 파일이 있어요: ${few(off) || '지운 파일'}`);
  const made: Run = { run, command: o.command, commit: w.head, covers: here.hash, log: o.log, sha256: sha(readFileSync(join(w.root, o.log))), counts: o.counts ?? {}, voids: o.voids ?? 0, ...(o.voidWhy ? { voidWhy: o.voidWhy } : {}), ...(o.with ? { with: o.with } : {}), ...(o.list ? { list: o.list } : {}) };
  const file = join(w.root, `docs/status/records/${n}.json`), old = w.record(n)?.runs ?? []; mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, `${JSON.stringify({ criterion: n, runs: [...old.filter((r) => r.run !== run), made] } satisfies RecordFile, null, 1)}\n`); return made;
}
/** The files a run of this name answers for. */
export function depsOf(c: Criterion, run: string): string[] {
  if (c.n === 13) return run === 'never-review' ? ['docs/status/cells.json'] : cellDeps(run); if ((c.n === 14 && run.startsWith('finder:')) || (c.n === 16 && (run.endsWith(':accept') || run === 'finders'))) return [...PRODUCT, ...DOCS];
  return c.needs.find((x) => (x.run.endsWith(':') ? run.startsWith(x.run) : x.run === run))?.deps ?? c.deps;
}

const HERE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...a] = process.argv.slice(2);
  if (cmd === 'record') {
    const [n, run, ...rest] = a, o = { log: '', command: '', counts: {} as Record<string, number>, voids: 0, with: {} as Record<string, string>, list: {} as Record<string, string[]> } as Parameters<typeof record>[3] & { counts: Record<string, number>; with: Record<string, string>; list: Record<string, string[]> };
    for (let i = 0; i < rest.length; i++) { const k = rest[i], kv = (s: string) => [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)];
      if (k === '--log') o.log = rest[++i]; else if (k === '--command') o.command = rest[++i]; else if (k === '--voids') o.voids = Number(rest[++i]); else if (k === '--void-why') o.voidWhy = rest[++i]; else if (k === '--with') { const [x, y] = kv(rest[++i]); o.with[x] = y; } else if (k === '--list') { const [x, y] = kv(rest[++i]); o.list[x] = y.split(',').filter(Boolean); }
      else { const [x, y] = kv(k); if (!/^\w+$/.test(x) || !Number.isFinite(Number(y)) || y === '') throw new Error(`이름=숫자가 아니에요: ${k}`); o.counts[x] = Number(y); } }
    const r = record(HERE, Number(n), run, o); console.log(`적었어요: 기준 ${n} ${r.run}, 커밋 ${r.commit.slice(0, 7)}, 로그 ${r.log}`);
  } else if (cmd === 'needs') { for (const c of CRITERIA) if (!a[0] || Number(a[0]) === c.n) { console.log(`${c.n} ${c.name}`); for (const x of c.needs) console.log(`   ${x.run}${x.many ? ` ×${x.many}` : ''}: ${[...x.want, ...(x.with ?? []).map((k) => `--with ${k}=…`)].join(' ')}`); if (c.own) console.log(`   ${{ 7: '두 팔의 seal과 raw가 같음', 8: '7번의 guarded가 참이고 diff가 같음', 12: '꾸러미 해시가 6, 7, 11, 12번에서 같음', 13: '상황표의 시험 파일마다 failed=0(이름은 시험 경로), never-review --list upheld=칸들, mutants(로그에 "REDDENS <고장> <칸>"), 16번의 grid와 random', 14: 'user-approval --list approved=… --with where=…, refutation --list upheld=… --with where=…, finder:app과 finder:sdk open=0', 15: 'neighbours fixes=… reviewed=… open=0, docs/fixes/*.md의 네 줄', 16: 'round:<번호>:break|accept|review blocking=0 --with session=…(review는 company도), round:<번호>:planted planted=6 old=3 fresh=3 byBreak byReview together, grid(칸마다 한 번, 빨강 0, 못 닿은 비율), random(30,000개 한 번) blocking=0 --with seed=…, finders finders=2 new=0' }[c.n]}`); } }
  else {
    const r = await judge(HERE); if (cmd === '--json') console.log(JSON.stringify(r, null, 1)); else {
      console.log(`커밋 ${r.commit}${r.dirty.length ? ` (커밋 안 된 파일 ${r.dirty.length}개: ${few(r.dirty)})` : ''}\n${r.n}/16`);
      for (const v of r.verdicts) console.log(`${String(v.n).padStart(2)} ${v.holds ? '참   ' : '안 참'} ${v.name}${v.holds ? (v.from.length ? ` (잰 커밋 ${v.from.map((x) => x.slice(0, 7)).join(', ')}, 그 뒤로 이 기준의 파일은 그대로)` : '') : `: ${few(v.why, 4)}`}`);
      console.log(r.n === 16 ? '16개가 다 찼어요. 사용자만 볼 수 있는 것(6판의 가~라)은 이 검사기가 모르니 따로 적어 주세요.' : `16개 가운데 ${r.n}개. 남은 것은 ${r.verdicts.filter((v) => !v.holds).map((v) => v.n).join(', ')}번.`);
    }
    process.exitCode = r.n === 16 ? 0 : 1;
  }
}
