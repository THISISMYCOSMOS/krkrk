// Mutants of backup: 'first' (start/backup.ts, start/place.ts and what start/index.ts, start/authority.ts, portable and vault do for it; INVARIANTS
// I160-I169). Same harness and rules as test/more.mutants.ts. The relation of two devices (I167) is mutated in test/portable.mutants.ts (X64-X68).
//
//   node test/backup-first.mutants.ts [--ref HEAD] [--log test/logs/backup-first-mutants.txt] [--only F1,F3 | --check-sites] [--jobs 1]
import { mkdtempSync, cpSync, readFileSync, writeFileSync, symlinkSync, rmSync, mkdirSync } from 'node:fs';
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
const JOBS = Math.max(1, Number(opt('--jobs') ?? 2));
const TIMEOUT_MS = Number(opt('--timeout') ?? 240_000);

// fastest first
const TESTS = ['test/backup-first.unit.ts'];

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const B = 'start/backup.ts', P = 'start/place.ts', S = 'start/index.ts', A = 'start/authority.ts', E = 'portable/export.ts', G = 'src/guard.ts', V = 'vault/vault.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('F1', 'I160', "계정의 열쇠를 두지 않고 쓸 때마다 새로 만듦", B, "if (sealing?.id === id) return sealing;\n    if (drawing?.id !== id) { const key = d.keys.get().catch(() => null).then(async (k) => (k?.id === id ?", "if (drawing?.id !== id) { const key = d.keys.get().catch(() => null).then(async (k) => (false ?"),
  one('F2', 'I161', "백업이 준비되지 않아도 요청을 보냄", B, "    if (!d.first) return;\n    await adopt();", "    return;\n    await adopt();"),
  one('F3', 'I161', "코드를 확인하지 않아도 준비됐다고 봄", B, "if (!k.confirmed) return { code: 'backup-first', what: 'confirmFirst' };", ""),
  one('F4', 'I161', "열린 요청을 이어 가는 누름까지 막음", B, "if (!open) throw stop(why);", "throw stop(why);"),
  one('F5', 'I162', "첫 봉투가 안 쓰였는데도 보냄", B, "const must = d.strict || fresh || lacks(", "const must = d.strict || false && lacks("),
  one('F6', 'I162', "strict인데도 뒤의 요청을 봉투 없이 보냄", B, "const must = d.strict || fresh", "const must = fresh"),
  one('F7', 'I162', "쓰인 봉투에 그 요청이 있는지 보지 않음", B, "if (entry) going.set(entry.id, entry);", ""),
  one('F8', 'I162', "넘기기 바로 전에 기다리지 않음", S, "beforeHandOver: (e: JournalEntry) => backups.hold(", "beforeHandOver: async (e: JournalEntry) => void backups.hold("),
  one('F9', 'I162', "새 서명 키를 봉투 없이 넘김", A, "await d.hold?.(address);", ""),
  one('F10', 'I162', "봉투 없이 간 요청의 결과에 'behind'를 적지 않음", B, "behind.has(slot) ? { backup: 'behind' } : {}", "false ? { backup: 'behind' } : {}"),
  one('F11', 'I163', "다른 기기가 쓴 봉투를 제 것으로 봄 (덮어씀)", B, "!w || w.place !== await placeOf(k.code) || w.device === k.device ||", "true || !w || w.place !== await placeOf(k.code) || w.device === k.device ||"),
  one('F12', 'I163', "버전을 비교하지 않고 씀", P, "await at.put(id, text, version)", "await at.put(id, text, undefined)"),
  one('F13', 'I163', "다른 기기가 이어 하는 것을 알고도 보냄", B, "if (elsewhere && k?.place === 'store') return { code: 'changed-elsewhere', what: 'otherDevice' };", ""),
  one('F14', 'I163', "뒤 판이 만든 봉투를 덮어씀", B, "if (o?.format === 'call-guard-backup' && o.v !== 2) return 'other';", ""),
  one('F15', 'I163', "돌아온 옛 봉투를 지금 것으로 봄", P, "state: await d.known() === h ? 'on' : 'empty'", "state: 'on'"),
  one('F16', 'I164', "그 자리에 쓴 것이 아닌 봉투를 복구함", B, "if (w?.place !== id) return", "if (false) return"),
  one('F17', 'I164', "저장소에서 복구한 뒤 제 봉투를 두지 않음", B, "await within(writeAuto(), () => null); told = '\\0'; look();\n    // the other", "told = '\\0'; look();\n    // the other"),
  one('F18', 'I165', "일곱째 묶음도 물음 (검사용 글자)", B, "[0] % 6; while", "[0] % 7; while"),
  one('F19', 'I165', "아무 글자나 확인으로 받음", B, "&& !(group !== null && part === code.split('-')[group - 1])", "&& !(group !== null && part)"),
  one('F20', 'I165', "창을 닫아도 확인했다고 봄", B, "if (typed === null) return { ...b, advice", "if (typed === null) return { ...b, confirmed: true, advice"),
  one('F21', 'I165', "틀린 답 셋 뒤에 코드를 다시 보이지 않음", B, "if (++wrong >= 3)", "if (++wrong >= 99)"),
  one('F22', 'I166', "옛 판의 백업을 백업으로 치지 않음", B, "...(had && c.code ? { place: had,", "...(false && c.code ? { place: had!,"),
  one('F23', 'I166', "빠진 계약이 있는 옛 파일도 백업으로 침", B, "k.holds && !lacks(k.holds, now) ? 'hand'", "k.holds ? 'hand'"),
  one('F24', 'I168', "들어간 배포와 요청이 함께 있으면 봉투를 못 만듦", E, "for (let i = deployments.length; i--;) if (", "for (let i = deployments.length; i--;) if (false && "),
  one('F25', 'I169', "끝난 요청을 봉투에서 빼지 않음", B, "return k.open.some((id) => !now.has(id));", "return false;"),
  one('F26', 'I169', "빼는 쓰기가 늦으면 백업이 밀렸다고 말함", B, "const tidy = code === null && ", "if (code === null && await leftover(k)) code = 'backup-stale';\n          const tidy = false && "),
  one('F27', 'I163', "읽는 사이 다른 기기가 쓴 것을 가져오지 않음", B, "if (elsewhere && turn < 3)", "if (false)"),
  one('F28', 'I167', "vault가 어느 요청에서 온 값인지 적지 않음", V, "id && stepOf(h, id)", "undefined"),
  one('F29', 'I160', "멈춘 화면이 계속 저장소를 읽음 (다음 화면의 열쇠를 자꾸 밀어냄)", B, "stored(() => stopped)", "stored()"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support', 'docs/TOOLS.md', 'docs/TOOLS.en.md']; // (accept.unit runs the Node example of TOOLS)
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-first-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    mkdirSync(join(dir, 'docs'));
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of [...TESTS, 'test/backup-first.fixture.ts', 'test/rc5.ts', 'test/deploy.fixture.ts', 'test/authority.fixture.ts', 'test/start.fixture.ts', 'test/fast-kdf.ts']) cpSync(join(PKG, f), join(dir, f));
  }
  symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

interface Run { file: string; ok: boolean; timeout: boolean; ms: number; first: string }
function runOne(dir: string, file: string): Promise<Run> {
  return new Promise((res) => {
    const t = performance.now();
    const p = spawn(process.execPath, [file], { cwd: dir, env: { ...process.env, FORCE_COLOR: '0', ONLY: '', UPGRADE_GIT_DIR: join(PKG, 'test') }, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    p.stdout.on('data', (d) => { buf += d; }); p.stderr.on('data', (d) => { buf += d; });
    let timeout = false;
    const timer = setTimeout(() => { timeout = true; p.kill('SIGKILL'); }, TIMEOUT_MS);
    p.on('close', (code) => {
      clearTimeout(timer);
      const ok = code === 0 && !timeout;
      const lines = buf.split('\n').map((l) => l.trim()).filter(Boolean);
      const failAt = lines.findIndex((l) => /^FAIL\b/.test(l));
      const first = ok ? '' : failAt >= 0 ? `${lines[failAt]} :: ${(lines.slice(failAt + 1).find((l) => /Error|assert|expected|!==|deepEqual/i.test(l)) ?? lines[failAt + 1] ?? '').slice(0, 220)}` : (lines.filter((l) => /Error\b/.test(l)).at(0) ?? lines.at(-1) ?? `exit ${code}`).slice(0, 260);
      res({ file, ok, timeout, ms: performance.now() - t, first: timeout ? `timeout after ${TIMEOUT_MS} ms` : first });
    });
  });
}
async function runSuite(dir: string): Promise<Run[]> {
  const r: Run[] = [];
  for (const f of TESTS) { const x = await runOne(dir, f); r.push(x); if (!x.ok && !ALL) break; }
  return r;
}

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
  const dirty = git('status', '--porcelain', '--', ...COPIED, 'test').length > 0;
  const src = REF ? `git ${REF} (${git('rev-parse', '--short', REF)})` : `working tree at ${head}${dirty ? ' (uncommitted changes)' : ' (clean)'}`;
  const chosen = MUTATIONS.filter((m) => !ONLY || ONLY.includes(m.id));
  say(`call-guard mutation check: backup first (I160-I169), ${new Date().toISOString()}`);
  say(`source: ${src}; node ${process.version}; copies: ${JOBS}; ${ALL ? 'every test file runs' : 'stop at the first failing file'}`);
  say(`tests (in this order): ${TESTS.map((t) => t.replace('test/', '')).join(', ')}`);
  const dirs = Array.from({ length: SITES_ONLY ? 1 : Math.min(JOBS, Math.max(1, chosen.length)) }, makeCopy);
  say(`copies: ${dirs.join(', ')} (the real sources untouched)`);
  say();
  let exitCode = 0;
  try {
    if (SITES_ONLY) {
      let bad = 0;
      for (const m of chosen) { const a = apply(dirs[0], m); a.restore(); if (a.error) bad++; say(`${m.id}: ${a.error ? `ERROR ${a.error}` : 'ok'}`); }
      say(`patch sites: ${bad ? `${bad} not found` : `all ${chosen.length} found`}`); exitCode = bad ? 1 : 0; return;
    }
    const base = await pool(TESTS, JOBS, (f) => runOne(dirs[0], f));
    say(`baseline (unmutated copy): ${base.map((r) => `${r.file.replace('test/', '')} ${r.ok ? 'ok' : 'FAIL'} ${(r.ms / 1000).toFixed(0)}s`).join(', ')}`);
    if (base.some((r) => !r.ok)) {
      for (const r of base.filter((r) => !r.ok)) say(`  baseline failure ${r.file}: ${r.first}`);
      say('ERROR: the unmutated copy does not pass; no mutation result would mean anything.');
      exitCode = 2; return;
    }
    say();
    type Res = { m: Mutation; status: 'caught' | 'SURVIVED' | 'ERROR'; runs?: Run[]; error?: string };
    const res = await pool(chosen, dirs.length, async (m, w): Promise<Res> => {
      const a = apply(dirs[w], m);
      let r: Res;
      if (a.error) r = { m, status: 'ERROR', error: a.error };
      else {
        let runs: Run[];
        try { runs = await runSuite(dirs[w]); } finally { a.restore(); }
        r = { m, status: runs.some((x) => !x.ok) ? 'caught' : 'SURVIVED', runs };
      }
      const failed = (r.runs ?? []).filter((x) => !x.ok);
      console.log(`  … ${m.id} ${r.status}${failed.length ? ` by ${failed.map((x) => x.file.replace('test/', '')).join(', ')}` : ''}`);
      return r;
    });
    for (const r of res) {
      const failed = (r.runs ?? []).filter((x) => !x.ok);
      say(`${r.m.id} [${r.m.rule}] ${r.m.name}: ${r.status === 'ERROR' ? `ERROR ${r.error}` : r.status}${failed.length ? ` by ${failed.map((x) => x.file.replace('test/', '') + (x.timeout ? '(timeout)' : '')).join(', ')}` : ''}${r.status === 'SURVIVED' ? ` (ran ${r.runs!.map((x) => x.file.replace('test/', '')).join(', ')})` : ''}${r.m.note ? `  (${r.m.note})` : ''}`);
      for (const x of failed) say(`    ${x.file.replace('test/', '')} (${(x.ms / 1000).toFixed(0)}s): ${x.first}`);
    }
    // every copy is back to the source, byte for byte
    const touched = [...new Set(MUTATIONS.flatMap((m) => m.patches.map((p) => p.file)))];
    const srcOf = (f: string) => REF ? execFileSync('git', ['show', `${REF}:./${f}`], { cwd: PKG, encoding: 'utf8' }) : readFileSync(join(PKG, f), 'utf8');
    const drift = dirs.flatMap((d) => touched.filter((f) => readFileSync(join(d, f), 'utf8') !== srcOf(f)).map((f) => `${d}/${f}`));
    say();
    say(`after restoring the copies: ${drift.length ? `DIFFERENT ${drift.join(', ')}` : `${touched.length} patched files equal the source in every copy`}`);
    const left = res.filter((r) => r.status !== 'caught');
    say(`RESULT more mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
