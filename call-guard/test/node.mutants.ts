// Mutants of the Node start path (start/node.ts, start/files.ts, start/filelocks.ts) and of the file locks under it (src/lock/*), I220-I226.
// Same harness and rules as test/deploy.mutants.ts: each one is applied to a TEMPORARY COPY and is caught when a test of its own fails there.
//
//   node test/node.mutants.ts                          # copy the working tree
//   node test/node.mutants.ts --ref HEAD --log test/logs/node-mutants.txt
//   node test/node.mutants.ts --only N1,N3 | --check-sites | --jobs 1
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
const ONLY = opt('--only')?.split(',').map((s) => s.trim());
const JOBS = Math.max(1, Number(opt('--jobs') ?? 2));
const TIMEOUT_MS = Number(opt('--timeout') ?? 120_000);

interface Patch { file: string; from: string; to: string }
/** tests: a file of test/, and the part of it that is asked (its first argument). Any of them that fails has caught it. */
interface Mutation { id: string; name: string; rule: string; tests: string[]; patches: Patch[]; note?: string }

const L = 'src/lock/lockfile.ts', O = 'src/lock/owner.ts', I = 'src/index.ts', N = 'start/node.ts', K = 'start/filelocks.ts', F = 'start/files.ts', V = 'vault/vault.ts';
const one = (id: string, rule: string, tests: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, tests: tests.split(', ').map((t) => t.replace(/^\S+/, (f) => `test/${f}.ts`)), patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('N1', 'I220', 'locks.unit', "죽은 잠금을 깰 권리를 먼저 얻지 않음", L,
    "  if (!linkNew(claim, mine, false)) {", "  if (!linkNew(claim, mine, false) && false) {"),
  one('N2', 'I220', 'locks.unit', "깰 권리를 얻은 뒤 잠금을 다시 보지 않음", L,
    "if (readOrNull(f) !== seen) return false; change();", "change();"),
  one('N3', 'I221', 'locks.unit', "같은 pid의 다른 실행을 모두 죽은 것으로 봄", O,
    "if (typeof o.start !== 'string' || !sameStart(o.start, START)) return 'gone';", "return 'gone';"),
  one('N4', 'I221', 'locks.unit', "죽은 워커를 알아보지 못함", O,
    "return threadGone(o) ? 'gone' :", "return"),
  one('N5', 'I221', 'locks.unit', "다시 쓰인 pid를 알아보지 못함", O,
    "if (now !== undefined && (`t${now}` !== o.start || threadGone(o))) return 'gone';", ""),
  { ...one('N6', 'I222', 'node.procs.unit first', "시작 길의 잠금이 한 프로세스 안에서만 보임", N,
    "own.locks ?? fileLocks(at('locks'))", "own.locks ?? memoryLocks()"), patches: [{ file: N, from: "own.locks ?? fileLocks(at('locks'))", to: "own.locks ?? memoryLocks()" }, { file: N, from: "import type { LockManagerLike, Vault } from '../vault/index.ts';", to: "import { memoryLocks, type LockManagerLike, type Vault } from '../vault/index.ts';" }] },
  one('N7', 'I222', 'filelocks.unit', "앞에 선 공유 잠금을 보지 않음", K,
    "&& !(x.mode === 'shared' && t.mode === 'shared'));", "&& x.mode !== 'shared');"),
  one('N8', 'I222', 'filelocks.unit', "망가진 파일을 남긴 죽은 주인이 잠금을 계속 쥠", K,
    "return code !== 'LEVEL_LOCKED' && (code !== 'LEVEL_IO_ERROR' || /: No such file or directory/.test(String(e.cause.message)));", "return !/lock/i.test(String(e?.cause?.message));"),
  one('N9', 'I222', 'filelocks.unit', "살아 있는 주인을 죽은 것으로 봄", K,
    "const code = e?.cause?.code; return code !== 'LEVEL_LOCKED' &&", "const code = e?.cause?.code; return code === 'LEVEL_LOCKED' ||"),
  one('N26', 'I222', 'filelocks.unit', "깨던 쪽이 죽은 것을 묻지 않음", K,
    "          await breakers(lock);", "          "),
  one('N27', 'I220', 'locks.unit', "코인 등록부의 잠금이 죽은 주인을 알아보지 못함", 'src/inflight.ts',
    "return ownerState(o) === 'gone' || Date.now()", "return Date.now()"),
  one('N10', 'I223', 'node.files.unit', "사본을 디스크에 적기 전에 이름을 바꿈", F,
    "try { writeAll(fd, text); fsyncSync(fd); } catch (e) { drop(tmp); throw e; }", "try { writeAll(fd, text); } catch (e) { drop(tmp); throw e; }"),
  one('N11', 'I223', 'node.files.unit', "Level의 쓰기를 기다리지 않음", F,
    "async _put(k: any, v: any, o: any) { return super._put(k, v, { ...o, sync: true }); }", "async _put(k: any, v: any, o: any) { return super._put(k, v, o); }"),
  one('N12', 'I223', 'node.files.unit', "Level 폴더를 차례 없이 엶", F,
    "      await this.#turn();\n", ""),
  one('N13', 'I223', 'node.files.unit', "사본 없는 vault가 말하지 않음", V,
    "  if (!opts.copies) oneCopy();\n", ""),
  one('N14', 'I224', 'node.files.unit', "백업 폴더가 읽은 판이 아니어도 덮음", 'start/autofile.ts',
    "if (ifVersion !== undefined && ifVersion !== version) return { ok: false, conflict: true };", ""),
  one('N15', 'I290', 'node.files.unit', "기기마다 파일 하나가 아니라 모두 한 파일에 씀", 'start/autofile.ts',
    "`${id}-${by}.cgbackup`", "`${id}${by && ''}.cgbackup`"),
  one('N16', 'I224', 'node.unit', "같은 디스크의 백업 폴더를 말하지 않음", N,
    "if (statSync(b).dev === statSync(path.resolve(dir)).dev)", "if (false)"),
  one('N17', 'I225', 'node.procs.unit newcut', "이어받다 끊긴 새 기계가 멈춤", N,
    "!!k?.other && k.confirmed === true;", "!!k?.other;"),
  one('N18', 'I225', 'node.unit', "쓰던 기계가 다른 기계의 것을 스스로 넘겨받음", N,
    "!!k?.other && k.confirmed === true;", "false;"),
  one('N19', 'I225', 'node.procs.unit machine', "새 기계의 두 프로세스가 함께 준비함", N,
    "(pieces.locks ?? locks).request('call-guard-node:prepare', {}, async () => {", "(async (fn: () => Promise<Advice | null>) => fn())(async () => {"),
  one('N20', 'I225', 'node.unit', "물을 사람도 코드도 없는데 시작함", N,
    "else if (first && typeof opts.onBackupNeeded !== 'function') throw no('noCode',", "else if (false) throw no('noCode',"),
  one('N21', 'I225', 'node.unit', "비밀번호의 한글 꼴을 맞추지 않음", N,
    "typed.normalize('NFC')", "typed"),
  one('N22', 'I225', 'node.unit', "쓸 수 없는 폴더를 시작할 때 말하지 않음", N,
    "throw no(e?.syscall === 'link' ? 'noLinks' : 'cannotWrite',", "if (0) throw no(e?.syscall === 'link' ? 'noLinks' : 'cannotWrite',"),
  one('N23', 'I226', 'journal-hold.unit', "hold() 없는 일지를 말없이 받음", I,
    "if (!opts.liveness && !oneProcess && opts.journal", "if (false && opts.journal"),
  one('N24', 'I226', 'journal-hold.unit', "일지 폴더가 다른 두 프로세스를 말하지 않음", I,
    "other = was !== null && was !== mine;", ""),
  one('N25', 'I222', 'node.unit, node.procs.unit end', "close()가 적고 있던 백업을 기다리지 않음", 'start/index.ts',
    "await backups.finish();", ""),
  one('N28', 'I282', 'node.host.unit wallet, node.host.unit cut', "시작 길의 일지가 제 잠금 파일도 만듦 (다른 호스트 이름으로 다시 켜면 막힘)", N,
    ", { lock: (key, fn) => locks.request(`journal:${x}:${key}`, {}, fn) });", ");"),
  one('N29', 'I282', 'node.host.unit line', "일지의 한 줄을 고칠 때 아무 잠금도 잡지 않음", N,
    "locks.request(`journal:${x}:${key}`, {}, fn) });", "fn() });"),
  one('N30', 'I290', 'node.unit', "제 봉투가 없어진 폴더를 다른 기기가 이어 쓴 것으로 봄", 'start/place.ts',
    "if (there && !d.store.apart)", "if (there)"),
  one('N31', 'I298', 'node.unit', "코드가 있는 Node에서도 준비하는 동안 사람이 먼저라고 함", N,
    "program: code && store ? WITH_CODE : PROGRAM,", "program: PROGRAM,"),
  one('N32', 'I298', 'node.unit', "Node의 setUpBackup()이 비밀의 코드로 스스로 확인하지 않음", N,
    "if (!r.ok || r.confirmed || !code) return r;", "return r;"),
  one('N33', 'I297', 'node.unit', "먼저 백업이 있어야 하는 답을 스스로 다시 불러도 된다고 함", 'start/advice.ts',
    "'backup-first': 'backup', 'backup-gap'", "'backup-gap'"),
  one('N34', 'I297', 'node.unit', "지금 쓰지 못한 백업에도 먼저 할 일이 있다고 함", 'start/advice.ts',
    "notWritten: undefined, ", ""),
  one('N35', 'I297', 'node.unit', "다른 기계가 이어 쓰는 것을 문장으로 가리지 않음", 'start/advice.ts',
    "...firstOf(a.code, what) }) as Advice;", "...firstOf(a.code) }) as Advice;"),
];

// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support', 'flow'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-node-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else { for (const d of [...COPIED, 'test', 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true, filter: (f) => !/[\\/]test[\\/]logs/.test(f) }); }
  symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

interface Run { file: string; ok: boolean; timeout: boolean; ms: number; first: string }
function runOne(dir: string, file: string): Promise<Run> {
  return new Promise((res) => {
    const t = performance.now();
    const p = spawn(process.execPath, file.split(' '), { cwd: dir, env: { ...process.env, FORCE_COLOR: '0', ONLY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
async function runSuite(dir: string, tests: string[]): Promise<Run[]> {
  const r: Run[] = [];
  for (const f of tests) { const x = await runOne(dir, f); r.push(x); if (!x.ok) break; }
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
  const TESTS = [...new Set(chosen.flatMap((m) => m.tests))];
  say(`call-guard Node start path mutation check (I220-I226), ${new Date().toISOString()}`);
  say(`source: ${src}; node ${process.version}; copies: ${JOBS}`);
  say(`tests (each mutant: those named with it): ${TESTS.map((t) => t.replace('test/', '')).join(', ')}`);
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
    say(`RESULT node mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
