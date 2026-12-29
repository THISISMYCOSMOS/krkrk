// Mutants of the start path's backup (start/backup.ts, start/code.ts and what start/index.ts, start/advice.ts and
// vault.record do for it; INVARIANTS I51-I53). Each one is applied to a TEMPORARY COPY of the package's sources, the tests
// below run in the copy, and a mutant is caught when a test fails. The real start/ is never touched. Same rules as
// test/portable.mutants.ts (a patch site must be found exactly once; the unmutated copy must pass first; every copy equals
// the source again afterwards); how portable itself refuses to overwrite is mutated there.
//
//   node test/start.backup.mutants.ts                          # copy the working tree
//   node test/start.backup.mutants.ts --ref HEAD --log test/logs/start-backup-mutants.txt
//   node test/start.backup.mutants.ts --only B1,B3 | --check-sites | --jobs 1 | --all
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

// fastest first (4 s and 15 s)
const TESTS = ['test/start.backup.ts', 'test/start.backup.prop.ts'];
process.env.FC_RUNS ??= '80';

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const S = 'start/backup.ts', C = 'start/code.ts', X = 'start/index.ts', A = 'start/advice.ts', V = 'vault/vault.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  // ---- I52: one code per device and wallet account
  { id: 'B1', rule: 'I52', name: "파일마다 새 코드를 만듦", patches: [
    { file: S, from: "code = k?.code ?? k?.restoring?.code ?? (code || (d.code ?? await drawCode()));", to: "code = await drawCode();" },
    { file: S, from: "((c.code && c.code !== code) || (c.device", to: "(false || (c.device" }] },
  one('B2', 'I52', "두 탭이 동시에 첫 파일을 만들면 저장된 코드와 다른 코드를 내줌", S,
    "} while (over || k!.code !== code || k!.device !== device);",
    "} while (over);"),
  one('B3', 'I52', "파일이 안 만들어졌는데도 코드를 저장함 (사람이 본 적 없는 코드가 기기의 코드가 됨)", S,
    "          left = r.skipped.length ?",
    "          k = await keep((c) => ({ ...c, code: c.code ?? code }));\n          left = r.skipped.length ?"),
  one('B4', 'I52', "복구에 쓴 코드를 새 기기가 이어 쓰지 않음", S,
    "...(its === undefined ? {} : { code: its }),",
    "...(c.code ? { code: c.code } : {}),"),
  one('B5', 'I52', "이미 제 코드가 있는 기기의 코드를 복구한 파일의 코드로 바꿈", S,
    "const its = over ? code : c.code ?? (own ? undefined : code);",
    "const its = own ? c.code : code;"),
  one('B6', 'I52', "끊긴 복구의 코드를 잊고 새 코드를 뽑음", S,
    "k?.code ?? k?.restoring?.code ?? (code",
    "k?.code ?? (code"),
  one('B7', 'I52', "제 코드를 계속 쓴다는 말을 안 함 (코드가 둘인 줄 모름)", S,
    "? ['ownCode' as const] : [])",
    "? [] : [])"),
  one('B8', 'I52', "오타 검사를 안 함 (틀린 코드와 손상된 파일이 같은 말)", C,
    "return (await checkOf(s.slice(0, RANDOM))) === s.slice(RANDOM) ? grouped(s) : null;",
    "return grouped(s);"),
  one('B9', 'I52', "소문자로 친 코드를 안 받음", C,
    ".normalize('NFKC').toUpperCase()",
    ".normalize('NFKC')"),
  one('B10', 'I52', "O와 0을 다르게 봄", C,
    ".replace(/O/g, '0')",
    ""),
  one('B11', 'I52', "코드가 문장에 섞여 나감", S,
    "if (!s.ok && !brought) return { ok: false, advice: say(s), report };",
    "if (!s.ok && !brought) return { ok: false, advice: { ...say(s), text: `${say(s).text} (${code})` }, report };"),
  one('B12', 'I52', "코드가 파일 이름에 들어감", S,
    "fileName(d.name, await labelOf(b.code), new Date())",
    "fileName(`${d.name}-${b.code}`, await labelOf(b.code), new Date())"),
  one('B13', 'I52', "코드를 로그에 적음", S,
    "=> new File([b.text]",
    "=> (console.debug('backup', b.code), 0) || new File([b.text]"),
  one('B14', 'I52', "코드가 저장소의 (암호화되지 않는) 키 이름에 들어감", V,
    "if (!copies) { await writeRow(ROW.r(name), next); return next; }",
    "if (!copies) { await writeRow(ROW.r(name), next); await writeRow(`${ROW.r(name)}~${JSON.stringify(next)}`, 1); return next; }"),
  // ---- I51: what a file holds, and what is said about it
  one('B15', 'I51', "서명 키를 빼고 만듦", S,
    "includeSigningKeys: true",
    "includeSigningKeys: false"),
  one('B16', 'I51', "일부만 담은 파일을 다 담은 것처럼 말함", S,
    "code: b.left ? 'backup-partial' : 'backup-made'",
    "code: 'backup-made'"),
  one('B17', 'I51', "비공개 상태가 하나도 없는 파일도 내줌", S,
    "if (!r.held.some((h) => !h.key.startsWith('signing-key:'))) {",
    "if (false) {"),
  one('B18', 'I51', "못 담은 것까지 담았다고 적음 (백업 알림이 꺼짐)", S,
    "if (f.ok) handedOut(f.b.code, f.b.holds, f.b.was)",
    "if (f.ok) handedOut(f.b.code, Object.fromEntries([...await stored()].map(([key, h]) => [key, [h]])), f.b.was)"),
  one('B19', 'I51', "실린 요청이 끝난 상태를 파일이 못 되찾는 것으로 침 (까닭 없는 알림)", S,
    "[...h.hashes, ...(",
    "[...h.hashes.slice(0, 1), ...("),
  one('B20', 'I51', "파일이 하나도 없는데 알리지 않음", S,
    "!holds ? 'backup-missing'",
    "!holds ? null"),
  one('B21', 'I51', "바뀐 뒤에도 알리지 않음 (키만 비교)", S,
    "(Object.hasOwn(holds, k) && holds[k].includes(x.hash) && covers(holds, k, x.n))",
    "Object.hasOwn(holds, k)"),
  one('B22', 'I51', "호출 뒤에 다시 보지 않음", X,
    "the same request pressed meanwhile is the same wish */ at.end(how); backups.look(); }",
    "the same request pressed meanwhile is the same wish */ at.end(how); }"),
  one('B23', 'I51', "같은 알림을 볼 때마다 되풀이함", S,
    "if (sig !== told && !stopped) {",
    "if (!stopped) {"),
  one('B24', 'I51', "파일을 만든 뒤에도 알림이 남음", S,
    "? { ...c, holds, file: holds, ...(d.first",
    "? { ...c, ...(d.first"),
  one('B25', 'I51', "오래된 파일을 복구해 보면 새 파일의 기록을 지움", S,
    "holds: !c.holds || holdsAll(holds, now) ? holds : c.holds",
    "holds"),
  one('B26', 'I51', "복구한 파일을 이 기기의 백업으로 안 침 (복구하자마자 \"파일이 없어요\")", S,
    "...(own ? {} : { holds: !c.holds || holdsAll(holds, now) ? holds : c.holds }),",
    "...(c.holds ? { holds: c.holds } : {}),"),
  one('B27', 'I51', "아무도 못 들은 요청이 파일에 있다는 말을 안 함", S,
    "b.held.includes(lockKeyOf(e.key))) ? ['untold' as const] : [];",
    "false) ? ['untold' as const] : [];"),
  one('B28', 'I51', "못 담은 까닭을 안 가름 (못 읽는 기록·다른 망도 \"몇 분 뒤에\")", S,
    "'') !== here)) return { code: 'other-network', forGood: true };",
    "'') !== here)) return { code: 'previous-call-open', what: 'backupHeld', forGood: false };"),
  // ---- I53: restore
  one('B29', 'I53', "호출이 가는 중에도 복구함", S,
    "{ mode: 'exclusive', ifAvailable: true }",
    "{ mode: 'shared', ifAvailable: true }"),
  one('B30', 'I53', "호출이 복구를 기다리지 않음", S,
    "=> locks.request(LOCK, { mode: 'shared' }, fn),",
    "=> fn(),"),
  one('B31', 'I53', "복구 중이라는 표시를 안 남김 (끊겨도 모름)", S,
    "await keep((k) => ({ ...k, restoring: { code: under, keys, ...(w ? { of: { device: w.device, n: w.n, ...(w.place ? { place: w.place } : {}), ids: box!.journal.map((e) => e.id) } } : {}) } })); ",
    ""),
  one('B32', 'I53', "일부만 복구되고도 표시를 지움", S,
    "if (mark !== 'stays') await keep(",
    "if (true) await keep("),
  one('B33', 'I53', "아무 일도 못 한 파일이 앞의 끊긴 복구를 잊게 함", S,
    "...(mark === 'before' && before ? { restoring: before } : {})",
    ""),
  one('B34', 'I53', "끝난 복구를 끊긴 복구로 남김", S,
    "          mark = s.mark; toldParted",
    "          toldParted"),
  one('B35', 'I53', "갈라진 데이터를 복구했다고 말함", 'start/sides.ts',
    "if (r.verdict === 'diverged' ||",
    "if ((false && r.verdict === 'diverged') ||"),
  one('B36', 'I53', "옛 파일이 새 데이터를 덮음 (사람 대신 고름)", S,
    "          const s: ReturnType<typeof sayOfReport> =",
    "          { const older = report.rows.filter((r) => r.needs === 'allowRollback' && r.key); if (older.length) await importBackup(text, { password: code, vault: port, guard: d.guard, networkId: d.networkId, ...d.anchor, ...(d.era ? { era: d.era } : {}) }, Object.fromEntries(older.map((r) => [r.key!, { allowRollback: true, reason: 'x', seen: r.seen! }])) as any); }\n          const s: ReturnType<typeof sayOfReport> ="),
  one('B37', 'I53', "다른 서명 키를 안 바꿨다는 말을 안 함", S,
    "? ['otherKey' as const] : [])",
    "? [] : [])"),
  one('B38', 'I53', "요청을 이어서 확인한다는 말을 안 함", S,
    "? ['underWay' as const] : [])",
    "? [] : [])"),
  one('B39', 'I53', "거절됐다던 요청을 알린 뒤에도 알린 것으로 안 적음 (끝없이 멈춤)", S,
    "if (s.what === 'refusedLandedFirst') await d.tell(",
    "if (false) await d.tell("),
  one('B40', 'I53', "끊긴 복구 뒤의 join이 \"처음이면 새로 참여\"를 권함", X,
    "if (await backups.cut()) return { ok: false, advice: show('restore-unfinished'), error };",
    ""),
  one('B41', 'I53', "끊긴 복구가 남긴 요청을 \"값이 바뀌었다\"로 말함", X,
    "backups.unfinished(r.key) ?",
    "false ?"),
  one('B42', 'I53', "새로 참여해도 끊긴 복구 알림이 끝나지 않음", X,
    "try { await backups.goOn(); }",
    "try { /* */ }"),
  one('B43', 'I53', "다른 계정의 파일을 손상된 파일이라 말함", S,
    "case 'account': return no('backup-other-account');",
    ""),
  one('B44', 'I53', "다시 시작한 망의 옛 파일에 \"망을 바꾸라\"고 말함", S,
    "return no('backup-other-network', 'networkRestarted');",
    "return no('backup-other-network');"),
  one('B45', 'I53', "고른 파일이 무엇이든 통째로 읽음 (3GB 영화)", S,
    "(await f.slice(0, 300).text()).includes(HEAD) ? await f.text() : null",
    "await f.text()"),
  one('B46', 'I53', "비공개 데이터가 없는 기기에 새 참여를 먼저 권함", A,
    "If you have taken part before, restore your backup first, with the file or the recovery code; join as new only if this is really your first time.",
    "Join as new, or restore your backup file."),
  one('B47', 'I53', "가는 중인 요청에 걸려 못 넣은 것이 있어도 복구했다고 말함", S,
    "if (busy.length) return no('previous-call-open', 'restoreWaits');",
    ""),
  one('B48', 'I53', "끊긴 복구 뒤에 백업 파일을 만들면 끊긴 복구를 잊음", S,
    "{ ...c, code, device })); // the code is kept",
    "{ ...without(c, 'restoring'), code, device })); // the code is kept"),
  one('B49', 'I53', "다른 계약의 파일을 넣고도 이 앱의 데이터를 복구한 것처럼 말함", S,
    "s.what = 'restoredOther';",
    ";"),
  // ---- the independent review of 2026-12-23 (R10)
  one('B50', 'I52', "파일 이름에 코드를 가르는 네 글자가 없음 (계정이 둘이면 어느 파일인지 모름)", S,
    "`${name}-${label}-${d.getFullYear()}",
    "`${name}-${d.getFullYear()}"),
  one('B51', 'I52', "네 글자를 코드가 아니라 지갑 계정에서 만듦 (파일 이름이 계정을 알려 줌)", S,
    "await labelOf(b.code), new Date()",
    "await labelOf(vault.scope), new Date()"),
  one('B52', 'I53', "옛 파일에 이 기기가 모르는 요청이 실려 있어도 \"이 기기가 더 새것, 그대로 쓰세요\"", 'start/sides.ts',
    "(report.ownFile || r.verdict !== 'older' ?",
    "(true ?"),
  one('B53', 'I53', "전에 복구로 가져와 이 기기가 끝낸 요청도 모르는 요청이라 말함", 'start/sides.ts',
    " && !took(h)",
    ""),
  one('B63', 'I151', "옛 파일에 거절된 요청만 실려 있으면 그냥 \"이 기기가 더 새것\"이라 말함", 'start/sides.ts',
    ", ...(r.asideHashes ?? [])]",
    "]"),
  one('B54', 'I53', "제가 만든 옛 파일에 실린 제 요청도 모르는 요청이라 말함", 'start/sides.ts',
    "(report.ownFile || r.verdict !== 'older' ?",
    "(r.verdict !== 'older' ?"),
  one('B55', 'I53', "끊긴 복구가 있으면 다른 키의 conflict까지 \"복구가 덜 끝남\"이라 말함", S,
    "cutNow !== null && cutNow.keys.includes(key)",
    "cutNow !== null"),
  one('B56', 'I53', "파일이 열리기 전에 복구 중이라 적고 친 코드를 저장함", S,
    "          let report = await importBackup(text, context);",
    "          await keep((k) => ({ ...k, restoring: { code, keys: [] } }));\n          let report = await importBackup(text, context);"),
  one('B57', 'I53', "일부는 복구하고 일부는 갈라졌는데, 복구한 것을 말하지 않음", S,
    "notes = ['restRestored', ...about",
    "notes = [...about"),
  one('B58', 'I53', "일부만 들어온 복구의 코드와 담긴 것을 적지 않음", S,
    "if (!s.ok && !brought) return",
    "if (!s.ok) return"),
  one('B59', 'I51', "담긴 것을 파일을 건네기 전에 적음 (그 사이에 죽으면 파일 없이 알림만 꺼짐)", S,
    "    setTimeout(() => void keep(",
    "    ((f: () => void, _ms: number) => f())(() => void keep("),
  one('B60', 'I53', "아무도 못 들은 요청이 실려 왔다는 말을 새 기기에서 안 함", S,
    "? ['untoldThere' as const] : [])",
    "? [] : [])"),
  one('B62', 'I51', "담긴 것을 적는 사이에 다른 탭이나 복구가 적은 것을 덮음", S,
    "(c.code === code && JSON.stringify(c.holds) === JSON.stringify(was) ?",
    "(true ?"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-start-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of [...TESTS, 'test/start.fixture.ts', 'test/fast-kdf.ts', 'test/virtual-clock.ts', 'test/virtual-level.ts']) cpSync(join(PKG, f), join(dir, f));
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
  say(`call-guard start backup mutation check (I51-I53), ${new Date().toISOString()}`);
  say(`source: ${src}; node ${process.version}; copies: ${JOBS}; ${ALL ? 'every test file runs' : 'stop at the first failing file'}`);
  say(`tests (in this order): ${TESTS.map((t) => t.replace('test/', '')).join(', ')}`);
  const dirs = Array.from({ length: SITES_ONLY ? 1 : Math.min(JOBS, Math.max(1, chosen.length)) }, makeCopy);
  say(`copies: ${dirs.join(', ')} (the real start/ untouched)`);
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
    say(`RESULT start backup mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
