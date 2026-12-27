// Mutants of the rules that came from the real Lace, the devnet's node and Firefox (docs/fixes/y-real.md, docs/fixes/z-fix.md, INVARIANTS I250-I256), and of I260-I266 (docs/fixes/w-core.md). Same harness and rules as
// test/more.mutants.ts; each mutation names the tests that are to catch it.
//
//   node test/real.mutants.ts [--ref HEAD] [--log test/logs/real-mutants.txt] [--only L1,L3 | --check-sites] [--jobs 1]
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

const G = 'src/guard.ts', NEVER = 'src/chain/never.ts', IX = 'src/chain/indexer.ts', CON = 'start/connect.ts', ACC = 'start/account.ts', NODE = 'start/nodesays.ts', B = 'start/backup.ts', P = 'start/place.ts', F = 'start/autofile.ts', S = 'start/index.ts';
const one = (id: string, rule: string, name: string, tests: string[], file: string, from: string, to: string): Mutation => ({ id, rule, name, tests: tests.map((t) => `test/${t}.unit.ts`), patches: [{ file, from, to }] });
const REPLICAS = ['replicas'], SHAPES = ['lace-shapes'], LATE = ['lace-late'], NEXT = ['next'], ASK = ['unanswered'], READY = ['ready'], OLDJ = ['oldjournal'], AD = 'start/adopt.ts';

const MUTATIONS: Mutation[] = [
  // I250: "it never landed"
  one('L1', 'I250', '블록을 보지 않고 빈 답만으로 "안 들어감"', REPLICAS, IX, "const at = await never(ids, over, head, answer.origin?.hash);", "const at = null as number | null; void never;"),
  one('L2', 'I250', '안 보여 준 블록을 비어 있는 것으로 침', REPLICAS, NEVER, "      if (!got.length) throw behind(h);\n", "      if (!got.length) return null;\n"),
  one('L3', 'I250', '거래 목록이 없는 블록을 비어 있는 것으로 침', REPLICAS, NEVER, "        if (!Array.isArray(b.transactions)) throw new Error(`the indexer gave block ${h} without its transactions: no answer`);\n        if (b.transactions.some(", "        if (((b.transactions ?? []) as any[]).some("),
  one('L4', 'I250', '블록에 있는데 찾기가 못 보면 없는 것으로 침', REPLICAS, IX, "      if (!landed(again)) throw new Error(", "      if (false) throw new Error("),
  one('L5', 'I250', '다시 누른 뒤에는 나중 누름의 높이부터만 봄', REPLICAS, 'start/again.ts', "      e.since = x.was.since ?? x.was.createdAt;", "      void x.was.since;"),
  one('L5b', 'I284', '만든 때를 모르는 요청을 처음 두 시간만 보고 "안 들어감"', REPLICAS, NEVER, "if (!known && !Number.isFinite(time)) throw new Error('when", "if (!known && !Number.isFinite(time)) return null; if (false as boolean) throw new Error('when"),
  // I251: nested errors
  one('L6', 'I251', '지갑이 데이터로 준 안쪽 오류를 안 봄', SHAPES, 'src/core/errors.ts', "x._tag === 'Fail' ? [x.error ?? x.failure] :", "x._tag === 'Fail' ? [] :"),
  one('L7', 'I251', '둘로 갈라진 안쪽 오류를 안 봄', SHAPES, 'src/core/errors.ts', "[x.left, x.right] : [];", "[] : [];"),
  // I252: a wallet that has forgotten the page
  one('L8', 'I252', '넘길 때 잊은 지갑에 다시 연결하지 않음', LATE, NODE, "walletSaid(e) !== 'lost' || !await d.connect()", "true as boolean"),
  one('L8b', 'I285', '다시 연결한 지갑이 어느 계정인지 묻기 전에 같은 거래를 또 넘김', LATE, NODE, "await d.account(); return send()", "return send()"),
  one('L8c', 'I285', '다른 계정이라 안 넘긴 것을 "지갑이 거절했어요"라고 말함', LATE, 'start/advice.ts', "return x === undefined ? undefined : {", "return x === undefined || (true as boolean) ? undefined : {"),
  one('L9', 'I252', '계정을 물을 때 다시 연결하지 않음', LATE, ACC, "if (!d.connect || (how !== 'lost' && how !== 'disconnected')) throw error;", "if (how !== undefined || !d.connect) throw error;"),
  one('L10', 'I252', '다시 연결한 뒤 어느 계정인지 안 물음', ['account'], ACC, "waits(false); return get(); }", "waits(false); return d.scope; }"),
  one('L11', 'I252', '아무도 누르지 않았는데 연결함', LATE, CON, "if (!on) return false; ", ""),
  one('L12', 'I252', '지갑이 여럿이면 아무 지갑에나 연결함', LATE, CON, ".size === 1 ? found[0]", ".size >= 1 ? found[0]"),
  // I253: the node is asked why
  one('L13', 'I253', '노드가 답을 안 했는데 거절로 봄', LATE, NODE, "throw n === undefined ? e : nodeRefused(n, e);", "throw nodeRefused(n ?? 1, e);"),
  one('L14', 'I253', '답을 아는 물음을 함께 묻지 않음 (다른 판의 노드)', LATE, NODE, "none !== undefined && ours !== none && ", ""),
  one('L15', 'I253', '뒤처진 노드의 거절을 믿음', LATE, NODE, "Number(head.number) >= height && ", ""),
  one('L16', 'I253', '"이미 블록에 있음"을 거절로 봄', LATE, NODE, " && parseInt(ours, 16) !== THERE ?", " ?"),
  // I254: what the page itself is doing with the private state
  one('L17', 'I254', '제 화면의 일을 기다리지 않고 거절함', NEXT, G, "if (r !== BUSY || mine || !(before.length || work.has(lock)) || clock.mono() >= end) return r;", "return r;"),
  one('L18', 'I254', '화면의 다른 guard가 하는 일을 모름', NEXT, G, "let p = PAGES.get(live); if (!p) PAGES.set(live, p = { work: new Map(), calls: new Set() }); return p;", "const p: OwnLocks = { work: new Map(), calls: new Set() }; PAGES.set(live, p); return p;"),
  one('L19', 'I254', '가고 있는 제 호출을 기다렸다가 보냄', ['busy', 'pressed', 'calltx'], G, "await afterOwn(key, end); if (calls.has(lock)) return BUSY;", "await afterOwn(key, end); while (calls.has(lock)) await clock.sleep(5);"),
  // I255: questions nobody may answer
  one('L20', 'I255', '"저장을 허용할까요?"의 답을 기다림', ASK, 'vault/vault.ts', "  void (async () => { await (globalThis as any).navigator?.storage?.persist?.(); })().catch(() => {});", "  await (async () => { await (globalThis as any).navigator?.storage?.persist?.(); })().catch(() => {});"),
  one('L21', 'I255', '백업 파일의 허락을 끝없이 기다림', ASK, B, "await within(d.auto.ask().catch(() => {}), () => {}, d.askMs ?? 60_000);", "await d.auto.ask().catch(() => {});"),
  one('L22', 'I255', '공유 창의 답을 끝없이 기다림', ASK, B, "within(d.share.send(file), () => 'no' as const, d.handMs ?? 300_000)", "d.share.send(file)"),
  // I256: ready after one write that was read back
  one('L23', 'I256', '아무것도 없는 기기에서 저장소에 써 보지 않음', READY, B, "await within(alone(() => stock!.tries()).then(() => undefined, (e: unknown) => e), () => late);", "undefined;"),
  one('L24', 'I256', '써 본 글이 그대로 오는지 안 봄', READY, P, "if ((is === undefined || version === is) && x.text !== text) throw", "if (false) throw"),
  one('L25', 'I256', '써 본 글을 안 치움', READY, P, "if (del) await del(id, is).catch(() => {}); return; }", "void is; return; }"),
  one('L26', 'I256', '백업 자리에 써 봄 (새 기기가 빈 백업을 찾음)', READY, P, "const id = letters(await sha(`call-guard store try 1:${of}`)), text", "const id = of, text"),
  one('L27', 'I256', '고른 파일에 써 보지 않음', READY, B, "s === 'empty' && d.auto.tries ?", "s === 'empty' && !d.auto.tries ?"),
  one('L28', 'I256', '파일에 써 본 글을 남겨 둠', READY, F, "      await file.write('');\n", ""),
  one('L29', 'I256', '파일을 되읽지 않음 (저장된 것이 있을 때)', READY, B, "return b && is === 'on' ?", "return b && (is || true) ?"),
  one('L30', 'I256', '못 쓴 파일을 놓지 않음 (다른 파일을 고를 수 없음)', READY, B, "gone = c.place !== 'window' || lost || !c.auto;", "gone = false;"),
  one('L31', 'I256', '적어 둔 코드만으로 "준비됐어요"', READY, B, "      if (!now.place) return { ok: true, advice: say({ code: 'backup-first' }) }; // I256: written down, and nothing takes the backups yet\n", ""),
  one('L32', 'I256', '저장소가 왜 안 되는지 앱에 안 말함', READY, B, "if (!now?.other && !b && !stock?.unfit() && no instanceof StoreError) throw no;", "void no;"),
  one('L34', 'I256', '파일에 전부터 있던 봉투를 방금 쓴 것으로 침', ['autofile'], B, "came = !gone && (!from?.auto || c.of !== from.of);", "came = !gone;"),
  // I203 in Node (F27)
  one('L33', 'I203', 'Node에서 인덱서가 말이 없으면 참여가 끝없이 기다림', ['node'], 'start/soon.ts', "t = setTimeout(() => no(new NoAnswerError(what, ms)), ms);", "void no; void ms;"),
  // I260: one press tells of one landing
  one('L40', 'I260', '남은 착지가 몇인지 안 말함', ['told'], G, "?? newest[0];\n    if (s && held()) {", "?? newest[0]; newest.length = 0;\n    if (s && held()) {"),
  // I280: the journal of the app before
  one('L41', 'I280', '옛 일지를 빠뜨린 것을 그냥 지나감', OLDJ, AD, "if (!('journal' in old) || (", "if ('journal' in old && ("),
  one('L42', 'I280', '못 읽는 옛 항목을 지나감', OLDJ, AD, "if (!n && !bad) return null;", "if (!n) return null;"),
  one('L43', 'I280', '다른 이름(scope)으로 적힌 옛 요청을 말없이 지나감', OLDJ, AD, "l.entries.filter((e) => e.contractAddress.toLowerCase() === address)", "l.entries.filter((e) => e.contractAddress.toLowerCase() === address && (e.scope === undefined || d.accountIds.includes(e.scope)))"),
  one('L44', 'I280', '데이터를 옮긴 다음에야 옛 요청을 봄', OLDJ, AD, "const no = none && !old.journal ? null : await inTheWay(d, address, old, d.waitMs); if (no) return no;", ""),
  one('L45', 'I280', '옛 일지를 못 읽었는데 비었다고 봄', OLDJ, AD, "return gone ? null : no(true, 'the old journal cannot be read', error);", "void gone; void error; return null;"),
  one('L46', 'I280', '옛 요청이 남았는데 "처음 참여"로 지나감', OLDJ, S, "      const open = untaken.get(whose(spec)) ?? await deploying(spec); if (open) return open;\n      if (spec.privateStateId === undefined) {", "      const open = await deploying(spec); if (open) return open;\n      if (spec.privateStateId === undefined) {"),
  one('L47', 'I280', '비공개 상태 없는 계약의 옛 요청을 안 봄', OLDJ, S, "if (spec.privateStateId === undefined) { const no = await inOld(); if (no) return no;", "if (spec.privateStateId === undefined) {"),
  one('L48', 'I280', '다음에 열 때는 옛 일지를 안 봄 (그사이 예전 앱을 썼어도)', OLDJ, S, "      { const no = await inOld(); if (no) return no; }\n", ""),
  // I262, I263, I264: the pieces, and a folder that computers share
  one('L49', 'I262', 'scopeNow가 없는 것을 말하지 않음 (Node)', ['pieces'], 'src/index.ts', "  sayNoScopeNow(opts);\n", ""),
  one('L50', 'I262', 'scopeNow가 없는 것을 말하지 않음 (브라우저)', ['pieces'], 'src/browser.ts', "  sayNoScopeNow(opts);\n", ""),
  one('L51', 'I263', '오래 멈춘 살아 있는 프로세스의 잠금을 뺏음', ['pieces'], 'src/journal/file.ts', "(!frozen || surelyAlive(r))", "!frozen"),
  one('L52', 'I264', '다른 컴퓨터가 함께 쓰는 것을 말하지 않음', ['pieces'], 'start/filelocks.ts', "if (live) sayOther(dir, String(live[2]));", "void live;"),
  one('L53', 'I264', '꺼진 컴퓨터가 남긴 것도 쓰는 중이라고 함', ['pieces'], 'start/filelocks.ts', "moved(r) !== t && moved(r) !== 0);", "moved(r) !== 0 || t !== 0);"),
  one('L54', 'I264', '한 컴퓨터의 컨테이너 둘을 다른 컴퓨터로 봄', ['pieces'], 'start/filelocks.ts', "(w.boot && boot ? w.boot !== boot : w.host !== owner.host)", "w.host !== owner.host"),
  // I265: the backup file of a synchronised folder
  one('L55', 'I265', '바꿔 넣기 직전에 다시 안 봄', ['autofile'], F, "if (is !== now && !(await store.get())?.wrote.includes(is)) {", "if (false as boolean) {"),
  one('L56', 'I265', '쓴 뒤에 되읽지 않음', ['autofile'], F, "return is === next.wrote[0] || !!(await store.get())?.wrote.includes(is);", "void is; return true;"),
  // I266: a damaged record that is only bookkeeping
  one('L57', 'I266', '깨진 백업 기록 때문에 성한 데이터를 치우라고 함', ['aside'], S, "{ anew: NOTES.includes(r) }", "{ anew: false }"),
  one('L58', 'I266', '두 번째 자리가 답하지 않을 뿐인데 새로 시작함', ['copies'], 'vault/vault.ts', "if (silent(y)) throw y;", "void y; void silent;"),
  one('L59', 'I266', '단계의 기록이 깨진 것도 말없이 지나감', ['aside'], S, "const NOTES = ['backup',", "const NOTES = ['steps', 'backup',"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'lab/engine', 'portable', 'vault', 'start', 'support', 'docs/status', ...readdirSync(join(PKG, 'docs')).filter((x) => x.endsWith('.md')).map((x) => `docs/${x}`)];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-real-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    mkdirSync(join(dir, 'docs')); mkdirSync(join(dir, 'lab'));
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of readdirSync(join(PKG, 'test')).filter((x) => x.endsWith('.ts'))) cpSync(join(PKG, 'test', f), join(dir, 'test', f));
    symlinkSync(join(PKG, 'test/lace'), join(dir, 'test/lace'), 'dir'); // (real circuit keys: say.unit.ts)
  }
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
  say(`call-guard mutation check: the rules that the real wallet, node and browser taught (I250-I256), ${new Date().toISOString()}`);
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
    say(`RESULT real mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
