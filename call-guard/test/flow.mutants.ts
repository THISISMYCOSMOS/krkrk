// flow mutants (REPORT 2026-12-22 §3 / §7.2: "flow has no mutation test"). Modeled on test/portable.mutants.ts: each
// mutant is applied to a TEMPORARY COPY of src/ + ui/ + flow/ + lab/ + test/flow.*.ts, the flow tests run in the copy,
// and a mutant is caught when a test fails. The real flow/ is never touched.
//
//   node test/flow.mutants.ts                        # copy the working tree, 3 copies in parallel
//   node test/flow.mutants.ts --ref HEAD             # copy as committed at a git ref
//   node test/flow.mutants.ts --log test/logs/flow-mutants.txt
//   node test/flow.mutants.ts --only F1,F10          # a subset
//   node test/flow.mutants.ts --check-sites          # only check that every patch site is found (no test runs)
//   node test/flow.mutants.ts --jobs 1 --all         # one copy; run every test even after one failed
//
// Rules (as test/portable.mutants.ts):
//  - A mutant is a list of exact text replacements. A replacement whose text is not found EXACTLY ONCE is an ERROR (not
//    counted as caught), so a moved line can never pass as "caught".
//  - A mutant must still type-check (tsc -p flow/tsconfig.json in the copy); one that does not is INVALID (not counted
//    as caught: a crash is no catch, REPORT §3 X10).
//  - The unmutated copy must pass first (baseline); otherwise the run stops.
//  - The tests run fastest first and, unless --all, stop at the first failure (that test is the catcher).
//  - A test that times out counts as a failure (caught) and is marked "timeout".
//  - After the run, every patched file in every copy must equal the source again, byte for byte.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, symlinkSync, rmSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';

const PKG = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const REF = opt('--ref');
const LOG = opt('--log');
const SITES_ONLY = args.includes('--check-sites');
const ALL = args.includes('--all');
const ONLY = opt('--only')?.split(',').map((s) => s.trim());
const JOBS = Math.max(1, Number(opt('--jobs') ?? 3));
const TIMEOUT_MS = Number(opt('--timeout') ?? 300_000);

// fastest first: table ~1 s, run ~1 s, grid with 2 runs per cell ~8 s
const TESTS: string[][] = [['test/flow.table.ts'], ['test/flow.run.ts'], ['test/flow.grid.ts', '--runs', '2']];
const name = (t: string[]) => t.join(' ').replace('test/', '');

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const R = 'flow/run.ts', T = 'flow/table.ts';
const SEND_FENCE = "if (!(await put(h, (c) => { const n: Intent = { ...c, sent: 'maybe' }; delete n.entryId; delete n.txIds; return n; }))) return lost();";

const MUTATIONS: Mutation[] = [
  // ------------------------------------------------ evidence: whose row (REPORT §2 가 / 다)
  { id: 'F1', name: '아무 항목의 줄이나 이 의도의 것으로 봄 (적어 둔 entryId를 안 견줌)', rule: '§2 가·다', patches: [
    { file: R, from: 'const mine = id !== undefined && it.entryId !== undefined && id === it.entryId;', to: 'const mine = id !== undefined;' }] },
  { id: 'F2', name: '예전 규칙으로 되돌림: 의도보다 뒤에 적힌 항목이면 이 의도의 것 (createdAt 비교)', rule: '§2 가·다', patches: [
    { file: R, from: 'const mine = id !== undefined && it.entryId !== undefined && id === it.entryId;', to: "const mine = id !== undefined && !(Date.parse((row?.entry as any)?.createdAt ?? '') < Date.parse(it.createdAt));" }] },
  { id: 'F3', name: '다른 항목의 끝난 줄(stored·dropped)을 그 줄대로 판정 (거짓 완료)', rule: '§2 다', patches: [
    { file: R, from: 'const d = row && !gone ? classifyResult(row) : noEntry(it);', to: 'const d = row ? classifyResult(row) : noEntry(it);' }] },
  { id: 'KK13', name: '적어 두지 않은 거절된 항목을 이 의도의 것으로 보고 스스로 다시 보냄', rule: 'I895', patches: [
    { file: R, from: " || (row.reason === 'refused-until-ttl' && !ids.includes(id))", to: '' }] },
  { id: 'F4', name: '"안 보냄"(wasNotSent)을 sent: no로 안 적음', rule: '증거 (I35)', patches: [
    { file: R, from: "missed = !refusedLate && (wasNotSent(err) || d.state === 'dropped');", to: "missed = !refusedLate && d.state === 'dropped';" }] },
  { id: 'F5', name: '전달을 본 뒤의 "안 보냄"도 증거로 받음', rule: '§1 (flow 쪽)', patches: [
    { file: R, from: 'const refusedLate = s.handed === true && wasNotSent(err);', to: 'const refusedLate = false;' }] },
  { id: 'F6', name: '보내기 시작 전에 만들어진 항목의 이벤트도 이 보내기의 것으로 받음', rule: '§2 가 (이벤트)', patches: [
    { file: R, from: "      if (!(Date.parse(en.createdAt ?? '') >= s.startedMs)) return;\n", to: '' }] },
  { id: 'F7', name: '한 보내기 동안 항목이 둘이어도 첫 것을 적음', rule: '§2 가 (이벤트)', patches: [
    { file: R, from: '      if (s.entryId !== undefined && s.entryId !== en.id) s.ambiguous = true; // two entries in one send: name none\n', to: '' }] },
  { id: 'F8', name: '"안 보냄"이어도 이벤트로 적은 항목 id를 남김 (PendingCallError의 남의 항목)', rule: '§2 다', patches: [
    { file: R, from: 'if ((wasNotSent(err) && !refusedLate) || own) {', to: 'if (own) {' }] },
  { id: 'F9', name: 'CallNotStoredError가 가리킨 자기 항목을 안 적음', rule: '§2 가 (증거)', patches: [
    { file: R, from: ' if (own) { n.entryId = own.id; if (own.txIds?.length) n.txIds = own.txIds; }', to: '' }] },
  // ------------------------------------------------ claim (REPORT §2 나)
  { id: 'F10', name: '임차 무시 (다른 탭이 잡고 있어도 잡음)', rule: '§2 나', patches: [
    { file: R, from: 'if (lease && left > 0) {', to: 'if (false) {' }] },
  { id: 'F11', name: 'Web Locks 무시', rule: '§2 나', patches: [
    { file: R, from: 'if (!locks) return f();', to: 'if (!locks || o.locks !== null) return f();' }] },
  { id: 'F12', name: '보내기 직전 쓰기가 실패(임차를 잃음)해도 보냄', rule: '§2 나 (울타리)', patches: [
    { file: R, from: SEND_FENCE, to: "await put(h, (c) => { const n: Intent = { ...c, sent: 'maybe' }; delete n.entryId; delete n.txIds; return n; });" }] },
  { id: 'F13', name: 'compareAndSet 대신 그냥 덮어씀', rule: '§2 나 (울타리)', patches: [
    { file: R, from: 'if (cas) { if (!(await intents.compareAndSet!(h.key, h.it, next))) { h.lost = true; return false; } }', to: 'if (false) { if (!(await intents.compareAndSet!(h.key, h.it, next))) { h.lost = true; return false; } }' }] },
  { id: 'F14', name: 'call()의 의도 만들기가 원자적이지 않음 (두 탭이 동시에 누름)', rule: '§2 나', patches: [
    { file: R, from: 'if (cas) { if (!(await intents.compareAndSet!(key, null, it)))', to: 'if (false) { if (!(await intents.compareAndSet!(key, null, it)))' }] },
  { id: 'F15', name: '도는 동안 임차를 갱신하지 않음', rule: '§2 나 (임차)', patches: [
    { file: R, from: 'function renewing(h: Hold) {\n    if (!lease) return;', to: 'function renewing(h: Hold) {\n    return;' }] },
  { id: 'F16', name: '끝난 드라이브가 임차를 풀지 않음', rule: '§2 나 (임차)', patches: [
    { file: R, from: 'if (lease && !h.lost && !h.gone) await put(', to: 'if (false) await put(' }] },
  // ------------------------------------------------ done / no-entry
  { id: 'F17', name: 'done인데 의도를 안 지움', rule: '끝', patches: [
    { file: R, from: "case 'done': await finish(h); await acknowledge(marker); return", to: "case 'done': return" }] },
  { id: 'F18', name: 'sent 필드가 없는 예전 의도를 "안 보냄"으로 봄', rule: '항목 없음', patches: [
    { file: R, from: "if (it.sent === 'no') return { verdict: 'retry'", to: "if (it.sent !== 'maybe') return { verdict: 'retry'" }] },
  { id: 'F19', name: "항목 없음 + sent: 'maybe'도 다시 보냄", rule: '항목 없음 (f1)', patches: [
    { file: R, from: "if (it.sent === 'no') return { verdict: 'retry'", to: "if (it.sent === 'no' || it.sent === 'maybe') return { verdict: 'retry'" }] },
  // ------------------------------------------------ retry gating
  { id: 'F20', name: '사람에게 넘긴 의도를 resume()이 스스로 보냄', rule: '다시 보내기 문턱', patches: [
    { file: R, from: 'if (!allowSend) {', to: 'if (false) {' }] },
  { id: 'F21', name: '보내기 예산 하나 더 (maxRetries + 1)', rule: '다시 보내기 문턱', patches: [
    { file: R, from: 'if (sends >= budget)', to: 'if (sends > budget)' }] },
  { id: 'F22', name: '기다림 뒤에 묻지 않고 보냄', rule: '다시 보내기 문턱', patches: [
    { file: R, from: "mode = 'check'; continue;", to: "mode = 'send'; continue;" }] },
  { id: 'F23', name: '표: pending을 다시 보내기로', rule: '다시 보내기 문턱 (I35)', patches: [
    { file: T, from: "{ row: 'pending', verdict: 'wait'", to: "{ row: 'pending', verdict: 'retry'" }] },
  { id: 'F24', name: '표: 전달을 본 뒤의 "안 보냄"을 다시 보내기로', rule: '§1 (flow 쪽)', patches: [
    { file: R, from: "d = { verdict: 'wait', row: 'checking.handed-over'", to: "d = { verdict: 'retry', row: 'checking.handed-over'" }] },
  // ------------------------------------------------ S8: wallet refusal (I35 S8 / I47, FIX12)
  { id: 'F25', name: '지갑 거절(WalletRefusedError)을 "안 보냄" 증거로 받음 (sent: no)', rule: 'I35 S8', patches: [
    { file: R, from: "missed = !refusedLate && (wasNotSent(err) || d.state === 'dropped');", to: "missed = !refusedLate && (wasNotSent(err) || walletRefusal(err) || d.state === 'dropped');" }] },
  { id: 'F26', name: '다른 호출의 거절 착지(RefusedCallLandedError)도 이 의도의 완료로 받음', rule: 'I35 S8', patches: [
    { file: R, from: "d.row === 'done.refused-landed' && !(isObj(err)", to: "false && d.row === 'done.refused-landed' && !(isObj(err)" }] },
  { id: 'F27', name: '거절된 항목 id를 의도에 안 적음 (refusedIds)', rule: 'I35 S8', patches: [
    { file: R, from: 'if (refused && own && !(c.refusedIds ?? []).includes(own.id)) n.refusedIds', to: 'if (refused && own && (c.refusedIds ?? []).includes(own.id)) n.refusedIds' }] },
  { id: 'F28', name: '옆 항목(<key>.r.<id>)의 두 번 착지 줄을 안 봄', rule: 'I35 8', patches: [
    { file: R, from: 'const asideRow = rows.find((r) => r.key !== it.key', to: 'const asideRow = rows.find((r) => false && r.key !== it.key' }] },
  { id: 'F30', name: '들어간 거절 요청의 표시를 확인(acknowledge)하지 않음', rule: 'I35 (RC3 #1)', patches: [
    { file: R, from: 'await finish(h); await acknowledge(marker); return', to: 'await finish(h); return' }] },
  { id: 'F31', name: '옆으로 옮긴 거절 항목이 들어간 표시를 안 봄', rule: 'I35 (RC3 #1)', patches: [
    { file: R, from: " || (r.outcome === 'stored' && r.reason === 'refused-landed')));", to: '));' }] },
  { id: 'F29', name: '표: 지갑 거절을 다시 보내기로', rule: 'I35 S8', patches: [
    { file: T, from: "{ row: 'not-sent.wallet-refused', verdict: 'human'", to: "{ row: 'not-sent.wallet-refused', verdict: 'retry'" }] },
  { id: 'F32', name: '멈춘 누름(앞서 누른 같은 요청이 들어감)을 이 의도의 완료로 받음', rule: 'I50', patches: [
    { file: R, from: "if (d.row === 'done.landed-untold' || d.row", to: "if (d.row" }] },
  { id: 'F33', name: '이 의도의 "안 알림" 표시를 확인(acknowledge)하지 않음 (다음 같은 의도가 멈춤)', rule: 'I50', patches: [
    { file: R, from: "(d.row === 'done.refused-landed' || d.row === 'done.landed-untold') ? { landed", to: "d.row === 'done.refused-landed' ? { landed" }] },
];

// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'ui', 'flow', 'lab'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-flow-mutants-'));
  if (REF) {
    const tar = execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test'], { cwd: PKG, maxBuffer: 1 << 30 });
    execFileSync('tar', ['-x', '--wildcards', '-C', dir, ...COPIED, 'test/flow.*'], { input: tar });
  } else {
    for (const d of COPIED) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of readdirSync(join(PKG, 'test')).filter((f) => /^flow\..*\.ts$/.test(f))) cpSync(join(PKG, 'test', f), join(dir, 'test', f));
  }
  for (const f of ['package.json']) if (existsSync(join(PKG, f))) cpSync(join(PKG, f), join(dir, f));
  symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

interface Run { file: string; ok: boolean; timeout: boolean; ms: number; first: string }
function runOne(dir: string, cmd: string[], label = name(cmd)): Promise<Run> {
  return new Promise((res) => {
    const t = performance.now();
    const p = spawn(cmd[0] === 'tsc' ? join(dir, 'node_modules', '.bin', 'tsc') : process.execPath, cmd[0] === 'tsc' ? cmd.slice(1) : cmd, { cwd: dir, env: { ...process.env, FORCE_COLOR: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    p.stdout.on('data', (d) => { buf += d; }); p.stderr.on('data', (d) => { buf += d; });
    let timeout = false;
    const timer = setTimeout(() => { timeout = true; p.kill('SIGKILL'); }, TIMEOUT_MS);
    p.on('close', (code) => {
      clearTimeout(timer);
      const ok = code === 0 && !timeout;
      const lines = buf.split('\n').map((l) => l.trim()).filter(Boolean);
      const failAt = lines.findIndex((l) => /^FAIL\b/.test(l));
      const first = ok ? '' : failAt >= 0 ? `${lines[failAt]} :: ${(lines[failAt + 1] ?? '').slice(0, 200)}` : (lines.filter((l) => /Error\b|error TS/.test(l)).at(0) ?? lines.at(-1) ?? `exit ${code}`).slice(0, 260);
      res({ file: label, ok, timeout, ms: performance.now() - t, first: timeout ? `timeout after ${TIMEOUT_MS} ms` : first });
    });
  });
}
async function runSuite(dir: string): Promise<Run[]> {
  const r: Run[] = [];
  for (const f of TESTS) { const x = await runOne(dir, f); r.push(x); if (!x.ok && !ALL) break; }
  return r;
}
const typeCheck = (dir: string) => runOne(dir, ['tsc', '-p', 'flow/tsconfig.json'], 'tsc -p flow/tsconfig.json');

function apply(dir: string, m: Mutation): { restore: () => void; error?: string } {
  const orig = new Map<string, string>();
  const restore = () => { for (const [f, s] of orig) writeFileSync(join(dir, f), s); };
  for (const p of m.patches) {
    const path = join(dir, p.file);
    if (!orig.has(p.file)) orig.set(p.file, readFileSync(path, 'utf8'));
    const cur = readFileSync(path, 'utf8');
    const n = cur.split(p.from).length - 1;
    if (n !== 1) { restore(); return { restore, error: `patch site found ${n} times in ${p.file}: ${JSON.stringify(p.from.slice(0, 90))}` }; }
    writeFileSync(path, cur.replace(p.from, () => p.to));
  }
  return { restore };
}

async function pool<T, U>(items: T[], n: number, fn: (x: T, worker: number) => Promise<U>): Promise<U[]> {
  const res: U[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async (_, w) => { while (next < items.length) { const i = next++; res[i] = await fn(items[i], w); } }));
  return res;
}

async function main() {
  const head = git('rev-parse', '--short', 'HEAD');
  const dirty = git('status', '--porcelain', '--', 'src', 'ui', 'flow', 'lab', 'test').length > 0;
  const src = REF ? `git ${REF} (${git('rev-parse', '--short', REF)})` : `working tree at ${head}${dirty ? ' (uncommitted changes in src/, ui/, flow/, lab/ or test/)' : ' (clean)'}`;
  const chosen = MUTATIONS.filter((m) => !ONLY || ONLY.includes(m.id));
  say(`call-guard flow mutation check, ${new Date().toISOString()}`);
  say(`source: ${src}; node ${process.version}; copies: ${JOBS}; ${ALL ? 'every test runs' : 'stop at the first failing test'}`);
  say(`tests (in this order): ${TESTS.map(name).join(', ')}; each mutant must type-check first (tsc -p flow/tsconfig.json)`);
  const dirs = Array.from({ length: SITES_ONLY ? 1 : Math.min(JOBS, Math.max(1, chosen.length)) }, makeCopy);
  say(`copies: ${dirs.join(', ')} (real flow/ untouched)`);
  say();
  let exitCode = 0;
  try {
    if (SITES_ONLY) {
      let bad = 0;
      for (const m of chosen) { const a = apply(dirs[0], m); a.restore(); if (a.error) bad++; say(`${m.id}: ${a.error ? `ERROR ${a.error}` : 'ok'}`); }
      say(`patch sites: ${bad ? `${bad} not found` : `all ${chosen.length} found`}`); exitCode = bad ? 1 : 0; return;
    }
    const base = [await typeCheck(dirs[0]), ...(await pool(TESTS, JOBS, (f) => runOne(dirs[0], f)))];
    say(`baseline (unmutated copy): ${base.map((r) => `${r.file} ${r.ok ? 'ok' : 'FAIL'} ${(r.ms / 1000).toFixed(0)}s`).join(', ')}`);
    if (base.some((r) => !r.ok)) {
      for (const r of base.filter((r) => !r.ok)) say(`  baseline failure ${r.file}: ${r.first}`);
      say('ERROR: the unmutated copy does not pass; no mutation result would mean anything.');
      exitCode = 2; return;
    }
    say();
    type Res = { m: Mutation; status: 'caught' | 'SURVIVED' | 'ERROR' | 'INVALID'; runs?: Run[]; error?: string };
    const res = await pool(chosen, dirs.length, async (m, w): Promise<Res> => {
      const a = apply(dirs[w], m);
      let r: Res;
      if (a.error) r = { m, status: 'ERROR', error: a.error };
      else {
        try {
          const tc = await typeCheck(dirs[w]);
          if (!tc.ok) r = { m, status: 'INVALID', error: tc.first };
          else { const runs = await runSuite(dirs[w]); r = { m, status: runs.some((x) => !x.ok) ? 'caught' : 'SURVIVED', runs }; }
        } finally { a.restore(); }
      }
      const failed = (r.runs ?? []).filter((x) => !x.ok);
      console.log(`  … ${m.id} ${r.status}${failed.length ? ` by ${failed.map((x) => x.file).join(', ')}` : ''}`);
      return r;
    });
    for (const r of res) {
      const failed = (r.runs ?? []).filter((x) => !x.ok);
      say(`${r.m.id} [${r.m.rule}] ${r.m.name}: ${r.status === 'ERROR' || r.status === 'INVALID' ? `${r.status} ${r.error}` : r.status}${failed.length ? ` by ${failed.map((x) => x.file + (x.timeout ? '(timeout)' : '')).join(', ')}` : ''}${r.status === 'SURVIVED' ? ` (ran ${r.runs!.map((x) => x.file).join(', ')})` : ''}${r.m.note ? `  (${r.m.note})` : ''}`);
      for (const x of failed) say(`    ${x.file} (${(x.ms / 1000).toFixed(0)}s): ${x.first}`);
    }
    const touched = [...new Set(MUTATIONS.flatMap((m) => m.patches.map((p) => p.file)))];
    const srcOf = (f: string) => REF ? execFileSync('git', ['show', `${REF}:./${f}`], { cwd: PKG, encoding: 'utf8' }) : readFileSync(join(PKG, f), 'utf8');
    const drift = dirs.flatMap((d) => touched.filter((f) => readFileSync(join(d, f), 'utf8') !== srcOf(f)).map((f) => `${d}/${f}`));
    say();
    say(`after restoring the copies: ${drift.length ? `DIFFERENT ${drift.join(', ')}` : `${touched.length} patched files equal the source in every copy`}`);
    const caught = res.filter((r) => r.status === 'caught').length;
    say(`RESULT flow mutants: ${caught}/${res.length} caught${res.some((r) => r.status !== 'caught') ? ` (not caught: ${res.filter((r) => r.status !== 'caught').map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
