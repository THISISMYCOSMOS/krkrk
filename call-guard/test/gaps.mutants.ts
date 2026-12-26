// Mutants of the rules that closed the red cells of the situation table on the start path (docs/status/table.ts, INVARIANTS I199-I2xx). Same harness and
// rules as test/more.mutants.ts; each mutation names the tests that are to catch it ("file arguments": only those cells of the table).
//
//   node test/gaps.mutants.ts [--ref HEAD] [--log test/logs/gaps-mutants.txt] [--only G1,G3 | --check-sites] [--jobs 1]
import { mkdtempSync, cpSync, readdirSync, readFileSync, writeFileSync, symlinkSync, rmSync, mkdirSync } from 'node:fs';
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

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; tests: string[]; note?: string }

const B = 'start/backup.ts', S = 'start/index.ts', E = 'portable/export.ts', M = 'portable/import.ts', N = 'portable/inner.ts', G = 'src/guard.ts';
const one = (id: string, rule: string, name: string, tests: string[], file: string, from: string, to: string): Mutation => ({ id, rule, name, tests, patches: [{ file, from, to }] });
const PLAIN = ['test/plain.unit.ts'], FIRST = ['test/requests.unit.ts'], REQ = ['test/portable.requests.ts'];
const cells = (...c: string[]) => c.map((x) => `test/situations.unit.ts ${x}`);

const MUTATIONS: Mutation[] = [
  // I200: requests without private state are in the backup
  one('G1', 'I200', '파일에 비공개 데이터가 없는 요청을 안 실음', cells('b.plain.p-device'), E, "(first?.plain ?? []).filter(", "([] as JournalEntry[]).filter("),
  one('G2', 'I200', '파일 속 요청을 검사하지 않음', REQ, N, "const fault = requestFault(e, p.source.scope, p.network.genesis);", "const fault = null;"),
  one('G3', 'I200', '반영됐지만 알리지 못한 요청을 안 실음', REQ, E, "!requestFault(e, scope, network.genesis));\n", "e.landed === undefined && !requestFault(e, scope, network.genesis));\n"),
  one('G4', 'I200', '읽지 못한 기록을 빼고도 말하지 않음', REQ, E, "if (!o.keys) for (const key of first?.bad", "if (false) for (const key of first?.bad"),
  one('G5', 'I200', '제 기기가 아는 요청을 다시 들임 (한 번 더 붙잡음)', REQ, M, "else if (here || head.ownFile || ctx.knows?.(row.key!))", "else if (here)"),
  one('G6', 'I200', '새 기기에서 누를 때 제 자리로 옮기지 않음 (같은 요청이 두 번 감)', PLAIN, G, "    if (privateStateId === '') await bringHere(key, contractAddress, request, held);\n", ""),
  one('G7', 'I200', '제 자리에 다른 호출이 있으면, 따라온 같은 요청 옆으로 보냄', PLAIN, G, "        if (privateStateId === '') await checkBrought(key, contractAddress, request);\n", ""),
  one('G8', 'I200', '옮기다 끊긴 사본을 치우지 않음', PLAIN, G, "        await journal.remove(s.key, s.id);\n      });\n      if (r === BUSY) throw new PendingCallError(e, 'this same", "      });\n      if (r === BUSY) throw new PendingCallError(e, 'this same"),
  one('G9', 'I200', '비켜 있던 거절 호출을 제 자리 옆으로 안 데려옴', PLAIN, G, "...(side ? { slot: key } : {}), updatedAt: iso() }))", "updatedAt: iso() }))"),
  one('G10', 'I200', '비공개 데이터가 없는 요청이 첫 백업을 안 기다림', FIRST, B, "(plain ? !k.auto : lacks(", "(plain ? false : lacks("),
  one('G11', 'I200', '백업 준비를 묻지 않고 비공개 데이터가 없는 요청을 보냄', FIRST, S, "await backups.gate(slot ? {", "if (slot) await backups.gate(slot ? {"),
  { id: 'G12', rule: 'I200', name: '봉투에 그 요청이 없는데, 있는지 안 봄', tests: FIRST, patches: [{ file: B, from: "if (entry) going.set(entry.id, entry);", to: "if (entry && !plain) going.set(entry.id, entry);" }, { file: B, from: "(!plain || b.open.includes(entry!.id))", to: "true" }] },
  { id: 'G13', rule: 'I200', name: "봉투 없이 간 요청의 결과에 'behind'가 없음", tests: FIRST, patches: [{ file: B, from: "if (plain) plainBehind.set(entry!.id, entry!); else behind.add(slot!);", to: "if (!plain) behind.add(slot!);" }, { file: B, from: "plainBehind.set(e.id, e); }", to: "; }" }] },
  one('G14', 'I169, I200', '알린 뒤에도 봉투에 남겨 둠', FIRST, B, "(r.held.length || (itself && k?.open?.length) ? null", "(r.held.length ? null"),
  one('G15', 'I161', '보내기 전에 기록을 못 읽었는데 "보냈는지 모름"이라 함', ['test/situations.unit.ts b.plain.s-fail'], S, "const error = begun ? thrown : unsent(thrown);", "const error = thrown;"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support', 'docs/status', ...readdirSync(join(PKG, 'docs')).filter((x) => x.endsWith('.md')).map((x) => `docs/${x}`)];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-gaps-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    mkdirSync(join(dir, 'docs'));
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of readdirSync(join(PKG, 'test')).filter((x) => x.endsWith('.ts'))) cpSync(join(PKG, 'test', f), join(dir, 'test', f));
  }
  symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

interface Run { file: string; ok: boolean; timeout: boolean; ms: number; first: string }
function runOne(dir: string, file: string): Promise<Run> {
  return new Promise((res) => {
    const t = performance.now();
    const p = spawn(process.execPath, file.split(' '), { cwd: dir, env: { ...process.env, FORCE_COLOR: '0', ONLY: '', UPGRADE_GIT_DIR: join(PKG, 'test') }, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    p.stdout.on('data', (d) => { buf += d; }); p.stderr.on('data', (d) => { buf += d; });
    let timeout = false;
    const timer = setTimeout(() => { timeout = true; p.kill('SIGKILL'); }, TIMEOUT_MS);
    p.on('close', (code) => {
      clearTimeout(timer);
      const ok = code === 0 && !timeout;
      const lines = buf.split('\n').map((l) => l.trim()).filter(Boolean);
      const failAt = lines.findIndex((l) => /^(FAIL|RED)\b/.test(l));
      const first = ok ? '' : failAt >= 0 ? `${lines[failAt]} :: ${(lines.slice(failAt + 1).find((l) => /Error|assert|expected|!==|deepEqual/i.test(l)) ?? lines[failAt + 1] ?? '').slice(0, 220)}` : (lines.filter((l) => /Error\b/.test(l)).at(0) ?? lines.at(-1) ?? `exit ${code}`).slice(0, 260);
      res({ file, ok, timeout, ms: performance.now() - t, first: timeout ? `timeout after ${TIMEOUT_MS} ms` : first });
    });
  });
}
async function runSuite(dir: string, tests: string[]): Promise<Run[]> {
  const r: Run[] = [];
  for (const f of tests) { const x = await runOne(dir, f); r.push(x); if (!x.ok && !ALL) break; }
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
  say(`call-guard mutation check: the gaps of the situation table (I199-), ${new Date().toISOString()}`);
  say(`source: ${src}; node ${process.version}; copies: ${JOBS}; ${ALL ? 'every test file runs' : 'stop at the first failing file'}`);
  const TESTS = [...new Set(chosen.flatMap((m) => m.tests))];
  say(`tests (each mutation has its own): ${TESTS.map((t) => t.replace('test/', '')).join(', ')}`);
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
        try { runs = await runSuite(dirs[w], m.tests); } finally { a.restore(); }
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
