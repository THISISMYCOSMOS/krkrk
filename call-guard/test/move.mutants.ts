// Mutants of the 0.2.0 parts that move a person's data, send a payment once, and go on with steps (INVARIANTS I180-I189). Same harness
// and rules as test/once.mutants.ts: each one is applied to a TEMPORARY COPY and is caught when a test fails there.
//
//   node test/move.mutants.ts                          # copy the working tree
//   node test/move.mutants.ts --ref HEAD --log test/logs/move-mutants.txt
//   node test/move.mutants.ts --only M1,M3 | --check-sites | --jobs 1 | --all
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
const TESTS = ['test/adopt.unit.ts', 'test/transfer.unit.ts'];

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const A = 'start/adopt.ts', I = 'start/index.ts', T = 'start/transfer.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('M1', 'I180', "두 탭이 함께 예전 저장소에 물음", A,
    "{ mode: 'exclusive' }", "{ mode: 'shared' }"),
  one('M2', 'I180', "복구가 도는 동안에 옮김", A,
    "() => d.during(async (): Promise<Adoption> => {", "() => (<T>(f: () => Promise<T>) => f())(async (): Promise<Adoption> => {"),
  one('M3', 'I180', "끊긴 복구의 자리를 예전 값이 차지함", A,
    "if (await d.cut()) return 'cut';", ""),
  one('M4', 'I180', "앱이 지운 데이터의 자리를 있다고 말함", A,
    "return m.stateHash === ABSENT ? 'none' : 'there';", "return 'there';"),
  one('M5', 'I180', "읽기 실패를 데이터 없음으로 읽음 (처음 참여를 권함)", A,
    "return { advice: adoptFailed(d.ctx), error };", "void error; return 'none';"),
  one('M6', 'I180', "답이 없는 예전 저장소를 끝없이 기다림", A,
    "timer = setTimeout(() => no(", "timer = setTimeout(() => void (no, "),
  one('M7', 'I180', "계약이 그 주소에 있는지 모르는데 예전 저장소에 물음", I,
    "if (adopt || codeOfCause(other) === 'wrong-contract')", "if (codeOfCause(other) === 'wrong-contract')"),
  { id: 'M8', rule: 'I181', name: "상태가 먼저, 서명 키가 나중 (끊기면 키를 잃음)", patches: [
    { file: A, from: "    if (signingKey !== null && signingKey !== undefined) {\n", to: "    await vault.importRecord({ contractAddress: address, privateStateId }, state, point(H(state)), null, 'copy');\n    if (signingKey !== null && signingKey !== undefined) {\n" },
    { file: A, from: "    await vault.importRecord({ contractAddress: address, privateStateId }, state, point(H(state)), null, 'copy'); // null: only where nothing ever was\n", to: "" }] },
  one('M9', 'I181', "빠뜨린 서명 키를 없는 것으로 읽음", A,
    " || !('signingKey' in old)", ""),
  one('M10', 'I181', "정확히 담지 못하는 값을 그대로 옮김", A,
    "assertJournalable(state, 'the old private state'); ", ""),
  one('M11', 'I181', "이 기기의 서명 키를 묻지 않고 덮음", A,
    "(had.stateHash !== h && await better(address, signingKey))", "had.stateHash !== h"),
  one('M12', 'I181', "계약이 안 받는 키가 있어도 예전 키로 안 바꿈", A,
    " || (had.stateHash !== h && await better(address, signingKey))", ""),
  one('M13', 'I181', "두 키를 다 받는 계약에서도 바꿈", A,
    " && !keys.includes(await d.tools.nameOf(ours))", " && ours !== undefined"),
  one('M14', 'I182', "옮길 때마다 새 자리 (다시 옮기면 제 백업이 갈라진 것으로 보임)", A,
    "root: `adopted.${address}.${h}`, lineage: `adopted.${address}.${h}`", "root: crypto.randomUUID(), lineage: crypto.randomUUID()"),
  one('M15', 'I181', "잊은 서명 키의 자리에 예전 키를 안 적음", A,
    "had.stateHash === ABSENT || ", ""),
  one('M16', 'I183', "기록보다 먼저 넘김", T,
    "await (unprovenTx as Made).last(f); return p.midnightProvider.submitTx(f);", "const id = await p.midnightProvider.submitTx(f); await (unprovenTx as Made).last(f); return id;"),
  one('M17', 'I183', "자동 백업 파일보다 먼저 넘김", T,
    "await d.beforeHandOver(); ", ""),
  one('M18', 'I183', "그만둔 뒤 늦게 온 거래도 넘김", T,
    "if (over || H(p) !== H(was))", "if (H(p) !== H(was))"),
  one('M19', 'I183', "그 사이 바뀐 기록을 덮음", T,
    "if (over || H(p) !== H(was))", "if (over)"),
  one('M20', 'I184', "거절된 결제를 새 거래로 다시 만듦", T,
    "const on = open ? was : null;", "const on = open && !before.entry?.refused ? was : null;"),
  one('M21', 'I184', "답 없는 결제를 새 거래로 다시 만듦", T,
    "const hex = on ? on.going!.tx : String(", "const hex = on && on.going!.id === '' ? on.going!.tx : String("),
  one('M22', 'I184', "일부만 들어간 결제를 이어서 보냄", T,
    "if (open && (before.outcome !== 'pending' || ", "if (open && (before.outcome === 'offline' || "),
  one('M23', 'I184', "유효 시간을 못 읽은 거래를 보냄", T,
    "if (!info.txIds.length || !Number.isFinite(info.ttl)) throw", "if (!info.txIds.length) throw"),
  one('M24', 'I185', "누르지 않아도 저절로 다시 보냄", T,
    "inspect: (f) => ({ ...s.inspect(f), fallibleIn: segments.get(f) }),", "inspect: (f) => ({ ...s.inspect(f), fallibleIn: segments.get(f) }), ...(s.txBytes ? { txBytes: s.txBytes, fromBytes: s.fromBytes } : {}),"),
  one('M25', 'I186', "같은 번호로 받는 사람이나 금액이 달라도 보냄", T,
    "const fits = (p: Payment | null) => !p?.outputs || same(p.outputs, outputs),", "const fits = (_p: Payment | null) => true,"),
  one('M26', 'I186', "다른 결제인데 이미 보냈다고 말함", T,
    "if (now?.done !== undefined && fits(now)) return paid(now);", "if (now?.done !== undefined) return paid(now);"),
  one('M27', 'I186', "보낸 뒤 누구에게 얼마였는지 잊음", T,
    "return { ...rest, done: going?.txIds[0] ?? '' };", "return { v: 1, at: rest.at, done: going?.txIds[0] ?? '' };"),
  one('M28', 'I186', "순서만 다른 같은 결제를 다른 결제로 봄", T,
    "H(plain(a).map(H).sort()) === H(plain(b).map(H).sort())", "H(plain(a)) === H(plain(b))"),
  one('M29', 'I183', "지갑의 계정이 바뀐 것을 안 봄", T,
    "=== false) throw other();", "=== false && !d.wallet) throw other();"),
  one('M30', 'I183', "창이 열린 사이 바뀐 계정을 안 봄", T,
    "const last = async (f: object) => {\n        await accountHere();", "const last = async (f: object) => {"),
  one('M31', 'I184', "안 들어간 결제를 한 번만 말함", T,
    "await news((l) => (l.some((x) => x.id === e.id) ? l : [...l, { address: e.contractAddress, id: e.id }]));", ""),
  one('M32', 'I185', "아직 보낼 수 있는 결제를 안 들어갔다고 말함", T,
    " || e.phase === 'reserved' || e.phase === 'built') continue;", ") continue;"),
  one('M33', 'I183', "백업에 실려 온 결제를 말하지 않음", I,
    "...await transfers.carried().catch(() => [])", "...await transfers.settleAll().catch(() => [])"),
  one('M34', 'I183', "결제 기록을 평문 메모에만 둠 (백업에 안 실림)", T,
    "going: { id: entry.id, tx: info.hex, ...facts.get(f)! }", "going: { id: entry.id, tx: '', ...facts.get(f)! }"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-move-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of [...TESTS, 'test/adopt.cells.ts', 'test/transfer.fixture.ts', 'test/deploy.fixture.ts', 'test/start.fixture.ts', 'test/fast-kdf.ts']) cpSync(join(PKG, f), join(dir, f));
  }
  symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

interface Run { file: string; ok: boolean; timeout: boolean; ms: number; first: string }
function runOne(dir: string, file: string): Promise<Run> {
  return new Promise((res) => {
    const t = performance.now();
    const p = spawn(process.execPath, [file], { cwd: dir, env: { ...process.env, FORCE_COLOR: '0', ONLY: '', FC_FAST: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
  say(`call-guard moved data, payments and steps mutation check (I180-I189), ${new Date().toISOString()}`);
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
    say(`RESULT move mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
