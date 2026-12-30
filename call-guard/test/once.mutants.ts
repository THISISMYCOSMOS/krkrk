// Mutants of once() on the JS side (start/once.ts, I70-I72) and of a refused deployment pressed again (start/again.ts and start/deploy.ts,
// I73). The rule in the contract itself (compact/once.compact) is tried on a devnet only: test/devnet/once.ts. Same harness and rules
// as test/deploy.mutants.ts: each one is applied to a TEMPORARY COPY and is caught when a test fails there.
//
//   node test/once.mutants.ts                          # copy the working tree
//   node test/once.mutants.ts --ref HEAD --log test/logs/once-mutants.txt
//   node test/once.mutants.ts --only O1,O3 | --check-sites | --jobs 1 | --all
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
const TIMEOUT_MS = Number(opt('--timeout') ?? 120_000);

// fastest first
const TESTS = ['test/once.unit.ts', 'test/again.unit.ts'];

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const O = 'start/once.ts', S = 'start/deploy.ts', G = 'start/again.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('O1', 'I70', "아이디에 계약 주소가 들어가지 않음", O,
    "Uint8Array.from(contractAddress.match(/../g)!, (x) => parseInt(x, 16))", "new Uint8Array(32)"),
  one('O2', 'I70', "32바이트가 아닌 비밀을 받음", O,
    "  bytes(secret, 'the secret');", "  if (false) bytes(secret, 'the secret');"),
  one('O3', 'I70', "회로가 적는 아이디와 페이지가 말한 아이디가 달라도 보냄", O,
    "!has(w.s, next, id)) throw", "false) throw"),
  one('O4', 'I71', "증명하기 전에 원장을 보지 않음", O,
    "if (await used(w.s, o.contractAddress, id) === true) throw new OnceUsedError();", "if (false) throw new OnceUsedError();"),
  one('O5', 'I71', "실패한 호출 뒤에 원장을 보지 않고 다른 기기가 했다고 말함", O,
    "if (done !== true) return false;", ""),
  one('O6', 'I71', "이 기기의 거래가 적은 것인지 묻지 않고 다른 기기가 했다고 말함", O,
    "if (own === undefined) return found(c, by);", "return 'sure';"),
  one('O7', 'I71', "진 거래의 기록을 치우지 않음 (사람 몫으로 남음)", O,
    "      await d.guard().resolve(r.key, 'drop', { id: own, storedHash: r.storedHash });\n", ""),
  one('O8', 'I71', "넘기기가 실패한 뒤 원장을 한 번만 봄 (다른 기기의 것이 아직 안 보임)", O,
    "for (const end = Math.min(by, performance.now() + (d.settleMs ?? 30_000)); done !== true && performance.now() < end;)", "for (; false;)"),
  one('O9', 'I71', "다른 기기가 했다고 말한 뒤에 다시 해도 된다고 말함", O,
    "lost.get(id)?.plain", "undefined"),
  one('O10', 'I71', "진 기기에서 또 누르면 진 거래를 한 번 더 넘김", O,
    "some((x) => x.id === id)", "some((x) => x.id === id && (false as boolean))"),
  one('O11', 'I72', "못 읽은 원장을 끝난 것으로 읽음", O,
    "catch { return null; } finally { clearTimeout(timer); }", "catch { return true; } finally { clearTimeout(timer); }"),
  one('O12', 'I72', "못 읽은 원장이 요청을 막음", O,
    "catch { return null; } finally { clearTimeout(timer); }", "catch { throw new OnceConfigError('the ledger cannot be read'); } finally { clearTimeout(timer); }"),
  one('O13', 'I72', "앱 함수의 오류 문장을 그대로 내보냄 (비밀이 샐 수 있음)", O,
    "String((error as Error | undefined)?.name ?? typeof error).slice(0, 40)", "String(error)"),
  one('O14', 'I73', "거절된 배포를 다시 눌러도 새 계약을 만듦", S,
    "const again = refused.length ? await", "const again = false ? await"),
  one('O15', 'I73', "코드나 첫 원장이 다른 배포도 앞 계약으로 이어 감", G,
    "if (a.length !== b.length || a.some((x, i) => x !== b[i])) return null;", ""),
  one('O16', 'I73', "첫 비공개 데이터가 다른데도 앞 배포로 이어 감", S,
    "H(its.state) !== H(ours.state) || ", ""),
  one('O17', 'I73', "다른 서명 키를 달라고 했는데 앞 배포로 이어 감", S,
    " || (spec.signingKey !== undefined && H(spec.signingKey) !== H(its.signingKey))", ""),
  one('O18', 'I73', "이어 간 기록에 앞 거래의 번호가 없음", G,
    "txIds: [...info.txIds, ...e.txIds!.filter((x) => !has.has(x))]", "txIds: info.txIds"),
  one('O19', 'I73', "앞 거래보다 먼저 끝나는 거래를 받음", G,
    "if (info.ttl !== undefined && !(info.ttl >= Date.parse(e.ttl!))) throw", "if (false) throw"),
  one('O20', 'I73', "새 거래가 적히기 전에 앞 기록을 덮음", G,
    "on.delete(e.key); } else x.now = copy(e);", "on.delete(e.key); } else { x.now = copy(e); await inner.put(e); }"),
  one('O21', 'I73', "보내기 바로 전에 앞 거래가 들어갔는지 보지 않음", S,
    "if (a?.found?.status === 'SucceedEntirely') throw new LandedAfterAll(was.contractAddress);", ""),
  one('O22', 'I73', "기록을 잃은 인덱서의 '없음'을 듣고 거절된 배포를 이어 감", S,
    "(a.pruned && !a.found ? null : a)", "a"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-once-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of [...TESTS, 'test/deploy.fixture.ts', 'test/start.fixture.ts', 'test/fast-kdf.ts', 'test/virtual-clock.ts', 'test/virtual-level.ts']) cpSync(join(PKG, f), join(dir, f));
  }
  symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

interface Run { file: string; ok: boolean; timeout: boolean; ms: number; first: string }
function runOne(dir: string, file: string): Promise<Run> {
  return new Promise((res) => {
    const t = performance.now();
    const p = spawn(process.execPath, [file], { cwd: dir, env: { ...process.env, FORCE_COLOR: '0', ONLY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
  say(`call-guard once() and repeated deployment mutation check (I70-I73), ${new Date().toISOString()}`);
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
    say(`RESULT once mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
