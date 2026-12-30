// Mutants of the contract deployments of the start path (start/deploy.ts and what start/index.ts, start/advice.ts, src/guard.ts
// and portable/ do for it; INVARIANTS I60-I65). Each one is applied to a TEMPORARY COPY of the package's sources, the tests below
// run in the copy, and a mutant is caught when a test fails. The real sources are never touched. Same harness and rules as
// test/start.backup.mutants.ts.
//
//   node test/deploy.mutants.ts                          # copy the working tree
//   node test/deploy.mutants.ts --ref HEAD --log test/logs/deploy-mutants.txt
//   node test/deploy.mutants.ts --only D1,D3 | --check-sites | --jobs 1 | --all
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
const TESTS = ['test/deploy.idb.ts', 'test/deploy.backup.ts', 'test/deploy.unit.ts', 'test/deploy.prop.ts'];
process.env.FC_RUNS ??= '60';

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const S = 'start/deploy.ts', X = 'start/index.ts', A = 'start/advice.ts', G = 'src/guard.ts', E = 'portable/export.ts', M = 'portable/import.ts', F = 'portable/format.ts', N = 'portable/inner.ts', B = 'start/backup.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  // ---- I60: written before it is sent
  one('D1', 'I60', "저장소가 못 쓰는데도 보냄 (넘기기 바로 전의 쓰기 확인이 없음)", S,
    "        await vault.record<Kept>('deploys', (k) =>", "        void vault.record<Kept>('deploys', (k) =>"),
  one('D2', 'I60', "넘기기 바로 전의 확인(last)을 하지 않음", S,
    "if (proven === undefined) await last(finalized); else", "if (proven !== undefined)"),
  one('D3', 'I60', "서명 키가 없는 배포도 보냄", S,
    "      if (!isDeploymentState(ours)) throw", "      if (false) throw"),
  { id: 'D4', rule: 'I60', name: "생성자가 비공개 상태를 안 준 배포도 보냄", patches: [
    { file: S, from: "      if (plain !== (first === undefined || first === null)) throw", to: "      if (false) throw" },
    { file: S, from: "      if (!isDeploymentState(ours)) throw", to: "      if (!ours.signingKey) throw" }] },
  one('D5', 'I60', "주소 모양을 보지 않음", S,
    "      if (typeof at !== 'string' || !/^[0-9a-f]{64}$/.test(at)) throw", "      if (false) throw"),
  one('D6', 'I60', "배포 기록을 둘 곳이 없는데 부른 쪽에 말하지 않음", S,
    "        if (!journal) throw named(", "        if (!journal) return notSent(null); if (false) throw named("),
  one('D7', 'I60', "호출 일지에 배포를 섞음 (옛 판이 읽는 데이터베이스)", X,
    "const deploysName = `${base}-deploys`;", "const deploysName = `${base}-journal`;"),
  one('D8', 'I60', "배포한 적 없는 앱에도 배포 데이터베이스를 만듦", X,
    "?.includes(db) ?? true; }", "?.some(() => true) ?? true; }"),
  one('D9', 'I60', "데이터베이스 목록을 못 읽는 브라우저에서 배포 기록을 안 봄", X,
    "?? true; } catch { return true; } // not to be told", "?? false; } catch { return false; } // not to be told"),
  // ---- I61: a landed one is kept whole, nothing is overwritten
  one('D10', 'I61', "그 주소에 이미 있는 값을 덮어씀", S,
    "{ if (m.stateHash === h || kept) return; throw named('DeploymentConflictError', 'something else is stored for this contract; it was not replaced'); }", "{ if (m.stateHash === h || kept) return; }"),
  one('D11', 'I61', "다른 것이 저장돼 있는데 비었다고 읽음", S,
    "(state === null || H(state) === H(ours.state)) ? null : OTHER;", "(state === null || H(state) === H(ours.state)) ? null : null;"),
  one('D12', 'I61', "서명 키를 저장하지 않음", S,
    "      await first(await vault.signingKeyMeta(address), next.signingKey,", "      if (false) await first(await vault.signingKeyMeta(address), next.signingKey,"),
  one('D13', 'I61', "첫 상태를 저장하지 않음", S,
    "      if ('state' in next) await first(await vault.meta(address, id), next.state,", "      if (false) await first(await vault.meta(address, id), next.state,"),
  { id: 'D14', rule: 'I61', name: "키를 상태보다 먼저 저장함 (키만 있으면 끝난 것으로 읽힘)", patches: [
    { file: S, from: "      const mine = key !== null && H(key) === H(ours.signingKey);\n      if (mine && state !== null) return ours;", to: "      const mine = key !== null && H(key) === H(ours.signingKey);\n      if (mine) return ours;" },
    { file: S, from: "      if ('state' in next) await first(await vault.meta(address, id), next.state,", to: "      await first(await vault.signingKeyMeta(address), next.signingKey, (h, expect) => vault.importSigningKeyRecord(address, next.signingKey, point(h), expect, 'copy'));\n      if ('state' in next) await first(await vault.meta(address, id), next.state," }] },
  one('D15', 'I61', "호출로 상태가 바뀐 뒤에는 배포 기록을 충돌로 읽음", S,
    "      if (mine && state !== null) return ours; //", "      if (mine && state !== null && H(state) === H(ours.state)) return ours; //"),
  one('D16', 'I61', "두 기기가 끝맺은 같은 배포가 서로 남남이 됨 (다음 백업이 안 들어감)", S,
    "root: `deployment.${address}`, lineage: `deployment.${address}`", "root: `${vault.vaultId}.d`, lineage: `${vault.vaultId}.${globalThis.crypto.randomUUID()}`"),
  // ---- I62: nothing in the vault before it is on chain
  one('D17', 'I62', "보내기 전에 서명 키를 보관함에 넣음 (안 올라간 배포의 키가 남음)", S,
    "      address = at;\n", "      await vault.setSigningKey(at as any, ours.signingKey as any);\n      address = at;\n"),
  one('D18', 'I62', "보내기 전에 첫 상태를 보관함에 넣음", S,
    "      address = at;\n", "      await vault.forContract(at).set(id, ours.state);\n      address = at;\n"),
  // ---- I63: none while an earlier one is unheard
  one('D19', 'I63', "앞 배포를 보지 않고 보냄", S,
    "      if (way) return way;", "      if (way) void way;"),
  one('D20', 'I63', "들은 적 없는 배포가 올라가 있어도 한 번 멈추지 않음", S,
    "    if (landed) { // told here", "    if (false) { // told here"),
  one('D21', 'I63', "한 번 멈춘 뒤에도 계속 멈춤 (알렸다는 표시를 지우지 않음)", S,
    "return telling(doneAt(landed.entry!.contractAddress, e?.id === landed.entry!.id && sameAsked(e, asked) === false), landed.key, landed.entry!.id);", "return doneAt(landed.entry!.contractAddress);"),
  one('D22', 'I63', "두 탭이 동시에 배포함 (잠금이 없음)", S,
    "{ mode: 'exclusive', ifAvailable: true }, (lock) => (lock ? run(", "{ mode: 'shared' }, (lock) => (lock ? run("),
  one('D23', 'I63', "거절된 배포가 올라갈 시간을 기다리지 않음", S,
    "        for (; past.size;) {", "        for (; false;) {"),
  one('D24', 'I63', "거절된 배포를 물을 수 없는데 보냄", S,
    "            if (answers.every((a) => a) && rs.every((r) => r.outcome === 'dropped' || givenUp(r))) break;", "            break;"),
  one('D25', 'I63', "받아 간 적 있는 배포를 다시 넘길 때 거절당하면 새 배포를 보냄", S,
    "r.outcome === 'pending' && !!r.entry?.refused;", "r.outcome === 'pending' && (!!r.entry?.refused || r.reason === 'hand-over-refused');"),
  one('D26', 'I63', "못 읽는 배포 기록이 있어도 보냄", S,
    "    if (lost) return no(", "    if (false) return no("),
  one('D27', 'I63', "거절된 뒤 다른 배포가 지나간 것을 새로 고친 뒤 잊음 (다시 배포하라고 말함)", S,
    "passed: [...new Set([...past, ...(k?.passed ?? [])])].slice(0, 64)", "passed: []"),
  one('D28', 'I63', "다른 비공개 상태 id의 배포까지 막음", S,
    "own(r.entry) && sameKind(r.entry!, id)), newest", "own(r.entry)), newest"),
  one('D29', 'I199', "준비하는 동안 지갑 계정이 바뀌어도 보냄", S,
    "scope: vault.scope, scopeNow: d.account,", "scope: vault.scope, scopeNow: () => vault.scope,"),
  one('D30', 'I63', "다른 계정이 하던 배포에 막힘", S,
    "const own = (e: { scope?: string } | undefined) => e?.scope === vault.scope;", "const own = (_e: { scope?: string } | undefined) => true;"),
  // ---- I64: a backup carries it
  one('D31', 'I64', "백업에 배포를 담지 않고 말하지도 않음", E,
    "  if (o.deploys && !o.keys) {", "  if (false) {"),
  one('D32', 'I64', "못 담은 배포(만드는 중, 다른 네트워크)를 말하지 않음", E,
    "      else skipped.push({ key: e.key, reason: 'busy', deployment:", "      else if (false) skipped.push({ key: e.key, reason: 'busy', deployment:"),
  one('D33', 'I64', "못 읽는 배포 기록을 말하지 않음", E,
    "    for (const u of jl.unreadable) skipped.push({ key: u.key, reason: 'busy', ...(u.retry ? { retry: true } : { deployment: 'unreadable' }) });", ""),
  one('D34', 'I64', "다른 계정의 배포를 이 계정의 파일에 담음", E,
    "      if (e.scope !== scope) continue; // another account's", "      if (false) continue; // another account's"),
  one('D35', 'I64', "올라간 배포의 표시를 나머지보다 먼저 씀 (끊기면 없는 키를 있다고 말함)", M,
    "  await place(deployed.filter((x) => x.entry.landed === undefined));", "  await place(deployed);"),
  one('D36', 'I64', "끊긴 복구를 다시 해도 올라간 배포를 알리지 않음", B,
    "unfinished: (key) => !!before?.keys.includes(key)", "unfinished: () => false"),
  one('D37', 'I64', "못 쓴 복구에서 배포 기록을 되돌리지 않음", M,
    "  if (failed || lost) for (const x of written) {", "  if (false) for (const x of written) {"),
  one('D38', 'I64', "배포 기록을 못 쓴 복구에서 나머지를 되돌리지 않음", M,
    "  if (failed || lost) {\n    for (const x of done.reverse()) {", "  if (failed) {\n    for (const x of done.reverse()) {"),
  one('D39', 'I64', "이미 끝맺은 배포를 같은 파일이 다시 살려 냄", M,
    "    if (dev || settled) {", "    if (dev) {"),
  one('D40', 'I64', "파일 속 배포를 검사하지 않음", N,
    "    if (fault) throw new Unreadable(fault);\n    if (had.has(e.key) || carried", "    if (had.has(e.key) || carried"),
  one('D41', 'I64', "복구한 배포를 바로 체인에 묻지 않음", M,
    "  if (written.length && !failed && !lost) {", "  if (false) {"),
  one('D42', 'I64', "파일에 담긴 배포가 올라가면 백업이 낡았다고 알림", E,
    "  for (const h of deployments.flatMap(leadsTo)) if", "  for (const h of [] as ReturnType<typeof leadsTo>) if"),
  one('D43', 'I64', "올라간 배포의 표시에 키나 거래가 든 파일을 받음", F,
    "  if (landed !== undefined && (x.nextPrivateState !== undefined || x.tx !== undefined)) return", "  if (false) return"),
  // ---- I65: what is said
  one('D44', 'I65', "체인에 보이기 전에 주소를 배포된 계약으로 줌", S,
    "return { ok: false, ...adviceForDeployError(error, ctx, address), error, ...((error as { outcome?: string } | null)?.outcome === 'conflict' ? { contractAddress: address } : {}), ...ending(settledOf(error)) };", "return { ok: false, ...adviceForDeployError(error, ctx, address), error, contractAddress: address, ...ending(settledOf(error)) };"),
  one('D45', 'I65', "끝나지 않은 배포의 주소에 join() 하면 midnight-js가 틀린 키를 만들어 저장함", X,
    "try { const r = await deploys.before(spec.contractAddress); return r && { ok: false, ...r }; }", "try { return null; }"),
  one('D46', 'I65', "결과를 돌려주기 전에 알렸다고 적음 (그 사이 끊기면 아무도 모름)", G,
    "settle(mine, held, seen, false, options.untold !== true && !past.told)", "settle(mine, held, seen, false, true)"),
  one('D47', 'I65', "성공을 돌려준 뒤에도 다음 배포를 막음", S,
    "    return mark ? telling(r, mark.key, mark.id) : r;", "    return r;"),
  one('D48', 'I65', "진행 중인 배포를 \"다시 해도 된다\"고 말함", A,
    "    return say('checking', d.reason === 'no-wallet-answer' ? 'walletSilent' : 'deployChecking');", "    return say('did-not-land', 'deployGone', true);"),
  one('D49', 'I65', "없어진 배포를 다시 해도 된다고 말하지 않음", A,
    ": say('did-not-land', 'deployGone', true);", ": say('did-not-land', 'deployGone', false);"),
  one('D50', 'I65', "이 페이지가 지금 하고 있는 배포를 onChange로도 알림", S,
    "(r.entry !== undefined && (making.has(r.entry.key) || sending.has(r.entry.key))) || ", ""),
  one('D51', 'I65', "거절이라고 했는데 올라간 배포를 그냥 배포라고만 말함", A,
    "d.refused || d.reason === 'refused-landed' ? 'deployRefusedLanded' : undefined", "undefined"),
  one('D52', 'I54', "멈춘 배포를 말하지 않음 (그만둘 수 없음)", X,
    "onEvent: (e) => seen(deploys.guard!, e),", "onEvent: () => {},"),
  one('D53', 'I61', "비공개 상태 없는 계약: 다른 서명 키가 있어도 제 것이라 봄", S,
    "return mine ? ours : key === null ? null : OTHER;", "return key === null ? null : ours;"),
  one('D54', 'I60', "비공개 상태를 저장할 이름이 없는데도 보냄", S,
    "if (plain !== (first === undefined || first === null)) throw", "if (!plain && (first === undefined || first === null)) throw"),
  one('D55', 'I63', "비공개 상태 없는 계약을 종류와 상관없이 하나로 봄 (다른 계약의 주소를 줌)", S,
    "s.privateStateId ?? NO_STATE_ID + String(s.kind).normalize('NFC');", "s.privateStateId ?? NO_STATE_ID + 'x';"),
  one('D56', 'I63', "그만둔 배포가 거절된 앞 배포를 지나갔다고 적음", S,
    "goesPast.set(finalized, past);", "await vault.record<Kept>('deploys', () => ({ v: 1, passed: [...past] }));"),
  one('D57', 'I23', "정리된 요청을 onChange가 다시 확인 중이라 함", X,
    "last = last.filter(open); now.calls", "now.calls"),
  one('D58', 'I66', "서명 키가 안 온 채 끊긴 복구 뒤에 그냥 참여함", X,
    "if (await backups.keyToCome(spec.contractAddress)) return", "if (false) return"),
  one('D59', 'I63', "거절된 배포가 들어갔고 다른 탭이 알려 기록이 없으면 새 배포를 보냄", S,
    "if (there >= 0) throw new LandedAfterAll(", "if (false) throw new LandedAfterAll("),
  one('D60', 'I63', "기록이 없는 거절된 배포가 들어갔는데 보내지 못했다고만 말함", S,
    " ?? doneAt(ended.at);", " ?? notSent(error);"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-deploy-mutants-'));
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
  say(`call-guard deployment mutation check (I60-I65), ${new Date().toISOString()}`);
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
    say(`RESULT deployment mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
