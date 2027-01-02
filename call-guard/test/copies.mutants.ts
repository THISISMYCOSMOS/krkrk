// Mutants of the copies and the app's view (vault/vault.ts, start/copies.ts, I80-I84) and of the backup file that is written by itself
// (start/autofile.ts, start/backup.ts, start/index.ts, I90-I93; I290-I295: test/real.mutants.ts), and of what a wallet or a disk is short of (start/advice.ts). Same harness
// and rules as test/deploy.mutants.ts: each one is applied to a TEMPORARY COPY and is caught when a test fails there.
//
//   node test/copies.mutants.ts                          # copy the working tree
//   node test/copies.mutants.ts --ref HEAD --log test/logs/copies-mutants.txt
//   node test/copies.mutants.ts --only C1,C3 | --check-sites | --jobs 1 | --all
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
const TIMEOUT_MS = Number(opt('--timeout') ?? 120_000);

// fastest first
const TESTS = ['test/copies.unit.ts', 'test/autofile.unit.ts', 'test/vault.h13.ts'];

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const V = 'vault/vault.ts', A = 'start/autofile.ts', B = 'start/backup.ts', X = 'start/index.ts', T = 'start/advice.ts', P = 'start/place.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('C1', 'I80', "사본을 쓰지 않음", V,
    "    try { await copies!.put(copyKey(slot), copyOf(meta, value), kept); lacking.delete(slot.metaRow); }", "    try { }"),
  one('C2', 'I80', "거부된 쓰기의 사본을 되돌리지 않음", V,
    "await putCopy(slot, base ?? { ...next, stateHash: ABSENT, tombstone: true }, s, had);", ""),
  one('C3', 'I80', "사본을 못 쓰면 쓰기도 실패함", V,
    "    catch (e) { lacks(slot.metaRow, e,", "    catch (e) { throw e; lacks(slot.metaRow, e,"),
  one('C4', 'I81', "뒤로 간 저장소를 되돌리지 않음", V,
    "was.meta ? behind(was.meta, c.meta) : c.meta.stateHash !== ABSENT;", "false;"),
  one('C5', 'I81', "해시가 다르기만 하면 사본으로 덮음 (옛 판의 탭이 쓴 값을 잃음)", V,
    "was.meta ? behind(was.meta, c.meta) :", "was.meta ? was.meta.stateHash !== c.meta.stateHash :"),
  one('C6', 'I81', "다른 망의 사본을 가져옴", V,
    "(net && c.network && !sameNet(c.network, net))", "false"),
  one('C7', 'I81', "망을 모르는 동안 본 것을 다시 보지 않음", V,
    "unjudged.set(slot.key, c); return was;", "unjudged.set(slot.key, c); looked.add(slot.key); return was;"),
  one('C8', 'I82', "판정 못 한 사본을 첫 값이 지움", V,
    "waits ?? (gone", "(gone"),
  one('C9', 'I83', "앱이 안 읽은 상태를 덮어씀", V,
    "throw new VaultUnreadOverwriteError(slot.key); };", "; };"),
  one('C10', 'I83', "해시 없는 값은 안 읽었어도 덮어씀", V,
    "=> `${H(v)} ${m?.lineage} ${m?.generation}`;", "=> H(v);"),
  one('C11', 'I84', "앱이 바꾼 앞 값을 남기지 않음", V,
    "{ ...o, keep: true, ...(n", "{ ...o, ...(n"),
  one('C12', 'I84', "거부된 쓰기가 남긴 값을 바꿈", V,
    "tombstone: true }, s, had);", "tombstone: true }, s);"),
  one('C13', 'I84', "착지한 호출 아래로 되돌림", V,
    "!meta || meta.generation !== k.meta.generation + 1 ||", "!meta || false &&"),
  one('C14', 'I90', "저장된 것이 바뀌어도 파일을 다시 쓰지 않음", B,
    "(code !== null || (tidy && Date.now() >= due)) && !wrote)", "false)"),
  one('C15', 'I90', "빠진 요청이 있어도 말하지 않음", B,
    "(auto === 'off' || await holdsCalls(holds, now))", "true"),
  one('C16', 'I90', "답 없는 파일을 끝없이 기다림", B,
    "const r = await within(w, () => 'stuck' as const);", "const r = await w as any;"),
  one('C17', 'I90', "읽을 수 없는 자동 백업 기록이 보통 알림을 끔", B,
    ".catch(() => 'stuck' as const)", ""),
  one('C18', 'I91', "넘기기 전에 파일을 쓰지 않음", X,
    "const file = () => backups.beforeHandOver(t.backupMs ?? 1500);", "const file = async () => {};"),
  one('C19', 'I91', "느린 파일을 끝까지 기다림", B,
    "new Promise<false>((r) => { t = setTimeout(() => r(false), ms); })]);", "new Promise<false>(() => { t = setTimeout(() => {}, ms); })]);"),
  one('C20', 'I91', "다른 요청이 증명 중이면 파일을 못 씀", B,
    "b = await build(true, undefined, ", "b = await build(false, undefined, "),
  one('C21', 'I290', "제 이름의 파일이면 무엇이 들었든 덮어씀", B,
    "name !== undefined || (ours && answers(at, k, w, hash)) ? 'old' : anew();", "true ? 'old' : anew();"),
  { id: 'C22', rule: 'I290', name: "쓰다 죽으면 제 파일을 남의 것으로 봄", patches: [{ file: P, from: "        await d.sending(h, n);\n", to: "" }, { file: P, from: "if (!r.ok) continue;", to: "if (!r.ok) continue; await d.sending(h, n);" }] },
  one('C24', 'I294', "다른 탭이 고른 폴더를 모름", A,
    "if (anew || !known) known = await store.get();", "if (!known) known = await store.get();"),
  one('C25', 'I93', "누르지 않았는데 허락을 물음", A,
    "if (!(await allowed(h))) return 'paused';", "if (!(await allowed(h)) && await h.requestPermission?.(MODE) !== 'granted') return 'paused';"),
  one('C26', 'I93', "허락이 없는 것을 모름", A,
    "if (!(await allowed(h))) return 'paused';", ""),
  one('C28', 'S5', "잔액 부족을 그냥 못 보냄으로 말함", T,
    "return { code: 'not-enough-funds' }; // the wallet SDK's tag", "; // the wallet SDK's tag"),
  one('C29', 'S5', "공간 부족으로 못 보낸 것을 보내지 않았다고 말하지 않음", T,
    "say = why === 'storage-full' ? 'fullNotSent' : why", "say = why"),
  one('C30', 'I90', "돌아온 값을 파일에 든 것으로 봄 (A → B → A)", B,
    "g === undefined || n <= Number(g.slice(1))", "true"),
  one('C31', 'I90', "못 쓴 파일을 스스로 다시 쓰지 않음", B,
    "later = setTimeout(() => { stock?.again(); look(); }, wait = Math.max(wait, first)); wait", "wait"),
  one('C32', 'I84', "같은 값을 또 쓰면 앞 값을 잃음", V,
    "if (o?.keep && meta && meta.stateHash !== OPAQUE", "if (false && meta && meta.stateHash !== OPAQUE"),
  one('C33', 'I84', "간직한 값을 못 읽은 것을 없는 것으로 봄 (거절된 쓰기가 지움)", V,
    "await copies.kept(copyKey(slot)).catch(() => undefined) : undefined, blind", "await copies.kept(copyKey(slot)).catch(() => null) : undefined, blind"),
  one('C34', 'I84', "간직한 값을 못 읽은 채 쓰고 앞 값을 남기지 않음", V,
    "if (blind && now !== undefined) await putCopy(slot, m, value, now); return m;", "return m;"),
  one('C35', 'I304', "둘째 자리가 잠깐 답하지 않으면 값이 없다고 함", V,
    "if (none(e)) return null; throw e; });", "return null; });"),
  one('C36', 'I81', "둘째 자리가 잠깐 답하지 않으면 옛 값을 다시 보지 않음", V,
    "return again(() => opts.copies!.get(key), none).catch(", "return opts.copies!.get(key).catch("),
  one('C37', 'I242', "답하지 않는 둘째 자리에 있을 값을 백업으로 덮음", V,
    "const c = copies ? await askCopy(copyKey(slot)) : null, net", "const c = copies ? await askCopy(copyKey(slot)).catch(() => null) : null, net"),
];

// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-copies-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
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
  say(`call-guard copies, app view and automatic backup mutation check (I80-I84, I90-I93), ${new Date().toISOString()}`);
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
    say(`RESULT copies mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
