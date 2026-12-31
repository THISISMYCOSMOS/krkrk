// Mutants of what joins the 0.2.0 parts under backup: 'first' (start/index.ts and what transfer.ts, steps.ts and backup.ts do for each
// other: I161, I162, I171, I173, I183, I187-I189). Same harness and rules as test/move.mutants.ts: each one is applied to a TEMPORARY COPY
// and is caught when a test fails there.
//
//   node test/inter.mutants.ts                          # copy the working tree
//   node test/inter.mutants.ts --ref HEAD --log test/logs/inter-mutants.txt
//   node test/inter.mutants.ts --only J1,J3 | --check-sites | --jobs 1 | --all | --tests a.unit,b.unit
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

// the one that is about this first
const TESTS = opt('--tests')?.split(',').map((x) => `test/${x}.ts`) ?? ['test/together.unit.ts', 'test/precheck.unit.ts', 'test/backup-first.unit.ts', 'test/autofile.unit.ts', 'test/parted.unit.ts'];

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const P = 'start/precheck.ts', B = 'start/backup.ts', I = 'start/index.ts', T = 'start/transfer.ts', S = 'start/steps.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('J1', 'I161', "백업이 없어도 결제의 거래를 지갑에 만들게 함", T,
    "else await or(d.ready?.());", "else void 0;"),
  one('J2', 'I162', "결제를 봉투 없이 넘김", T,
    "!== id) await d.hold?.(address, pressIn(e));", "!== id) await 0;"),
  one('J3', 'I161', "가는 중인 결제도 백업이 없다고 세움", T,
    "if (k?.unsent?.[address] === id || k?.sent?.[address] !== id) await d.hold?.(address, pressIn(e));", "await d.hold?.(address, pressIn(e)); void id;"),
  one('J4', 'I183', "안 나간 결제라고 적지 않음 (봉투를 못 쓰면 보낸 것으로 알림)", T,
    "if (!on) await unsent(address, entry.id);", ""),
  one('J5', 'I183', "안 나간 결제의 일지를 남겨 '확인하는 중'으로 알림", T,
    "await journal.remove(key, p.going.id).catch(() => {});", "{}"),
  one('J6', 'I183', "다시 열면 안 나간 결제를 가는 중으로 알림", T,
    "if (p?.going && await unsentAt(e.contractAddress) !== p.going.id)", "if (p?.going)"),
  one('J7', 'I161', "한 번 누르면 파일 권한을 두 번 물음", I,
    "backups.gate({ deploy: true, again: true })", "backups.gate({ deploy: true })"),
  one('J8', 'I189', "이 기기에서 나간 결제를 다른 기기의 기록으로 덮음", T,
    " && p.going !== undefined && await unsentAt(address) === p.going.id", ""),
  one('J9', 'I183', "그만둔 결제를 나간 것으로 적음", T,
    "!== id) await d.hold?.(address, pressIn(e));", "!== id) { await unsent(address); await d.hold?.(address, pressIn(e)); }"),
  one('J10', 'I161', "단계의 결제·호출이 백업 문을 안 지남 (비공개 데이터가 없는 계약)", S,
    "me.run.privateStateId === undefined ? await d.gate?.(open) : null", "null"),
  one('J11', 'I161', "이미 가는 중인 단계도 백업이 없다고 세움", I,
    "open: async () => open,", "open: async () => false,"),
  one('J12', 'I162', "비공개 데이터가 없는 계약의 단계를 봉투 없이 넘김", B,
    "    if (!d.first) return;\n    const plain", "    if (!d.first || (at.steps && entry?.privateStateId === '')) return;\n    const plain"),
  one('J13', 'I187', "봉투에 단계의 거래 번호가 없음 (비공개 데이터가 없는 계약)", S,
    "me.run = await save(me.address, await filled(me.run, next));", "void filled;"),
  one('J14', 'I187', "봉투를 쓰다 끊긴 단계를 봉투 없이 다시 보냄", S,
    "const call = me.call; await mark(me.address, next.id);", "const call = me.call;"),
  one('J15', 'I187', "나간 단계를 안 나간 것으로 읽음 (두 번 함)", I,
    " await run?.goes();", ""),
  one('J16', 'I187', "다시 열 때 안 나간 단계를 가려내지 않음", S,
    "const still = await went(address, was);", "const still = was;"),
  one('J17', 'I187', "한 요청에 봉투를 두 번 씀", I,
    "if (backupFirst) await file();\n      await steps.handing(); if (!backupFirst) await file();", "await steps.handing(); await file();"),
  one('J18', 'I187', "단계의 답에 백업을 정하는 버튼이 없음", S,
    ", ...(r.setUp ? { setUp: r.setUp } : {})", ""),
  one('J20', 'I189', "이 기기가 더 간 단계를 다른 기기의 기록으로 덮음", S,
    "part.done.length <= all.done.length && part.done.every((x, i) => same(all, part, x, all.done[i]))", "part.done.every((x, i) => !all.done[i] || same(all, part, x, all.done[i]))"),
  one('J21', 'I189', "이 기기에서 나간 단계를 다른 기기의 기록으로 덮음", S,
    "(g, next) => !!(next && same(b, a, g, next)) || (!g.txIds && !es.some((e) => e.id === g.id && e.txIds?.length))", "() => true"),
  one('J22', 'I189', "두 기기에서 시작한 결제가 끝내 갈라짐", I,
    "(privateStateId === PAYMENT ? transfers.yields(contractAddress, here, there) :", "(privateStateId === PAYMENT ? Promise.resolve(false) :"),
  one('J23', 'I189', "두 기기에서 시작한 단계가 끝내 갈라짐", I,
    ": steps.yields(contractAddress, here, there))", ": Promise.resolve(false))"),
  one('J24', 'I189', "갈라진 기록을 보지 않고 다른 기기의 것으로 덮음", B,
    " && await d.yields({ contractAddress: r.target!.contractAddress, privateStateId: id! }, s.device, s.backup)", ""),
  one('J25', 'I52', "복원 결과에 결제·단계의 내용이 남음", B,
    "for (const r of report.rows) delete r.verify;", ""),
  one('J26', 'I183', "백업이 일부만 들어오면 그 안의 결제를 알리지 않음", I,
    "await afterRestore(r.ok || !!r.report?.rows.some((x) => x.changed))", "await afterRestore(r.ok)"),
  one('J27', 'I171', "결제가 지갑 창의 줄에 서지 않음", T,
    "...(d.walletTurn ? { walletTurn: d.walletTurn } : {}), ", ""),
  one('J28', 'I173', "배포에서 DUST를 백업보다 먼저 말함", I,
    "const no = await gated({ deploy: true }) ?? await stoppedFirst(deploys.guard, () => true); if (no) { how = 'away'; return no; } const d", "const no = await stoppedFirst(deploys.guard, () => true) ?? await gated({ deploy: true }); if (no) { how = 'away'; return no; } const d"),
  one('J29', 'I173', "배포가 될 수 없는데 증명까지 함", I,
    " ?? await stoppedFirst(deploys.guard, () => true); if (no) { how = 'away'; return no; } const d", "; if (no) { how = 'away'; return no; } const d"),
  one('J35', 'I173', "잠긴 지갑을 증명한 뒤에야 말함", P,
    "{ locked: ['locked', 'the wallet says it is locked'], lost:", "{ lost:"),
  one('J30', 'I162', "넘기기 바로 전에 봉투를 기다리지 않음 (backup-first.mutants F8 자리)", I,
    "await backups.hold(e, { address: (own", "void backups.hold(e, { address: (own"),
  one('J31', 'I162', "쓰인 봉투에 그 요청이 있는지 보지 않음 (backup-first.mutants F7 자리)", B,
    "if (entry && !at.came) { going.set(entry.id, entry); unheld.add(entry.id); }", ""),
  one('J32', 'I91', "넘기기 전에 파일을 쓰지 않음 (copies.mutants C18 자리)", I,
    "if (!backupFirst) await file();", ""),
  one('J33', 'I183', "백업이 준비 안 됐는데 결제의 누르기를 받음", I,
    "const no = await gated({ deploy: true, open: () => transfers.begun(spec.paymentId) }); if (no)", "const no = null as any; if (no)"),
  one('J34', 'I183', "낸 결제인데 백업이 없다고 세움", I,
    "open: () => transfers.begun(spec.paymentId) }); if (no)", "open: async () => false }); if (no)"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-inter-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, ...readdirSync(join(PKG, 'docs')).filter((x) => x.endsWith('.md')).map((x) => `docs/${x}`), 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of readdirSync(join(PKG, 'test')).filter((x) => x.endsWith('.ts'))) cpSync(join(PKG, 'test', f), join(dir, 'test', f));
    cpSync(join(PKG, 'test/stress'), join(dir, 'test/stress'), { recursive: true }); mkdirSync(join(dir, 'docs')); for (const f of readdirSync(join(PKG, 'docs')).filter((x) => x.endsWith('.md'))) cpSync(join(PKG, 'docs', f), join(dir, 'docs', f)); // (parted.unit.ts asks the judge of the stories, and START.md)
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
  say(`call-guard mutation check of the parts together under backup: 'first', ${new Date().toISOString()}`);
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
    say(`RESULT inter mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
