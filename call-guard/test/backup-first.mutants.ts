// Mutants of backup: 'first' (start/backup.ts, start/place.ts and what start/index.ts, start/authority.ts, portable and vault do for it; INVARIANTS
// I160-I169, I195-I198, I296). Same harness and rules as test/more.mutants.ts. The relation of two devices (I167) is mutated in test/portable.mutants.ts (X64-X68).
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
const TESTS = ['test/press-cost.unit.ts', 'test/strict.unit.ts', 'test/slow.unit.ts', 'test/backup-two.unit.ts', 'test/backup-first.unit.ts'];

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const B = 'start/backup.ts', P = 'start/place.ts', S = 'start/index.ts', A = 'start/authority.ts', E = 'portable/export.ts', G = 'src/guard.ts', V = 'vault/vault.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('F1', 'I160', "계정의 열쇠를 두지 않고 쓸 때마다 새로 만듦", B, "if (sealing?.id === id) return sealing;\n    if (drawing?.id !== id) { const key = d.keys.get().catch(() => null).then(async (k) => (k?.id === id ?", "if (drawing?.id !== id) { const key = d.keys.get().catch(() => null).then(async (k) => (false ?"),
  one('F2', 'I161', "백업이 준비되지 않아도 요청을 보냄", B, "    if (!d.first) return;\n    const k = await read(), why = await notReady(at.address, !!at.deploy || !!at.plain, k);\n", "    return;\n    const k = await read(), why = await notReady(at.address, !!at.deploy || !!at.plain, k);\n"),
  one('F3', 'I161', "코드를 확인하지 않아도 준비됐다고 봄", B, "if (!k.confirmed) return { code: 'backup-first', what: 'confirmFirst' };", ""),
  one('F4', 'I161', "열린 요청을 이어 가는 누름까지 막음", B, "if (!open) throw stop(why, why.what !== 'notWritten');", "throw stop(why, why.what !== 'notWritten');"),
  one('F5', 'I162', "첫 봉투가 안 쓰였는데도 보냄", B, "(byItself ? d.strict !== false : !!d.strict) || fresh || !!at.steps || !!at.step || (plain ? !(byItself ? k.auto : k.holds) : byItself && lacks(k.auto, await stored(), at.address))", "d.strict !== false"),
  one('F6', 'I162', "뒤의 요청을 봉투 없이 보냄", B, "must = (byItself ? d.strict !== false : !!d.strict) || fresh", "must = fresh"),
  one('F7', 'I162', "쓰인 봉투에 그 요청이 있는지 보지 않음", B, "if (entry && !at.came) { going.set(entry.id, entry); unheld.add(entry.id); }", ""),
  one('F8', 'I162', "넘기기 바로 전에 기다리지 않음", S, "await backups.hold(e, { address: (own", "void backups.hold(e, { address: (own"),
  one('F9', 'I162', "새 서명 키를 봉투 없이 넘김", A, "await d.hold?.(address, press);", ""),
  one('F10', 'I162', "봉투 없이 간 요청의 결과에 'behind'를 적지 않음", B, "const late = behind.has(slot) ||", "const late ="),
  one('F11', 'I163', "다른 기기가 쓴 봉투를 제 것으로 봄 (덮어씀)", B, "if (ours && !knows(k, w, hash) && (d.first || !store.apart)) {", "if (false as boolean) {"),
  one('F12', 'I163', "버전을 비교하지 않고 씀", P, "await at.put(id, text, version, ", "await at.put(id, text, undefined, "),
  one('F13', 'I163', "다른 기기가 이어 하는 것을 알고도 보냄", B, "if (k?.other) { if (k.other === 'gone') await heardGone(); return elsewhere(k); }", ""),
  one('F14', 'I163', "뒤 판이 만든 봉투를 덮어씀", B, "if (o?.format === 'call-guard-backup' && o.v !== 2) return 'other';", ""),
  one('F15', 'I163', "돌아온 옛 봉투를 지금 것으로 봄", P, "state: mine && known === mine ? 'on' : 'empty'", "state: 'on'"),
  one('F16', 'I164', "그 자리에 쓴 것이 아닌 봉투를 복구함", B, "if (o.writer?.place !== id) throw new StoreError(", "if (false as boolean) throw new StoreError("),
  one('F17', 'I164', "저장소에서 복구한 뒤 제 봉투를 두지 않음", B, "await written(at); told = '\\0'; look();\n    // the other", "told = '\\0'; look();\n    // the other"),
  one('F18', 'I165', "일곱째 묶음도 물음 (검사용 글자)", B, "[0] % 6; while", "[0] % 7; while"),
  one('F19', 'I165', "아무 글자나 확인으로 받음", B, "&& !(group !== null && part === code.split('-')[group - 1])", "&& !(group !== null && part)"),
  one('F20', 'I165', "창을 닫아도 확인했다고 봄", B, "if (typed === null) return { ...b, advice", "if (typed === null) return { ...b, confirmed: true, advice"),
  one('F21', 'I165', "틀린 답 셋 뒤에 코드를 다시 보이지 않음", B, "if (++wrong >= 3)", "if (++wrong >= 99)"),
  one('F24', 'I168', "들어간 배포와 요청이 함께 있으면 봉투를 못 만듦", E, "for (let i = deployments.length; i--;) if (", "for (let i = deployments.length; i--;) if (false && "),
  one('F25', 'I169', "끝난 요청을 봉투에서 빼지 않음", B, "return k.open.some((id) => !now.has(id));", "return false;"),
  one('F26', 'I169', "빼는 쓰기가 늦으면 백업이 밀렸다고 말함", B, "const tidy = code === null && ", "if (code === null && await leftover(k)) code = 'backup-stale';\n          const tidy = false && "),
  one('F27', 'I163', "읽는 사이 다른 기기가 쓴 것을 가져오지 않음", B, "if ((await read())?.other === its && turn <", "if ((false as boolean) && turn <"),
  one('F28', 'I167', "vault가 어느 요청에서 온 값인지 적지 않음", V, "id === undefined ? undefined : stepOf(h, id ??", "true ? undefined : stepOf(h, id ??"),
  one('F29', 'I160', "멈춘 화면이 계속 저장소를 읽음 (다음 화면의 열쇠를 자꾸 밀어냄)", B, "stored(() => stopped)", "stored()"),
  // two devices, two tabs, a store that loses things (I195-I198)
  one('F30', 'I195', "'백업 없이 계속'이 다른 기기가 이어 쓰는 것보다 먼저임", B, "if (k?.other) { if (k.other === 'gone') await heardGone(); return", "if (k?.other && !k.without) { if (k.other === 'gone') await heardGone(); return"),
  one('F31', 'I195', "없어진 백업을 적어 두지 않음", B, "if (s === 'gone') return k.other || !isThere(k) ? undefined : { ...unheard(k, 'gone'), other: 'gone' };", "if (s === 'gone') return undefined;"),
  one('F32', 'I195', "첫 누름이 말없이 다른 기기 곁에서 이어 감", B, "if (!is || warned === is || (is === 'gone' && k.heard?.includes(is)) || (lost && await heardBefore('lost'))) return null;", "return null;"),
  one('F33', 'I195', "다른 기기의 번호를 제 번호와 비교함", P, "return (w.last ?? w.n) <= (me.past?.[w.device] ?? 0);", "return w.n <= Math.max(0, ...sent.map(numberIn));"),
  one('F34', 'I195', "이름이 같으면 제 봉투로 봄 (복사한 브라우저)", P, "return sent.length >= SENT && own.length > 0 && w.n < Math.min(...own);", "void own; return true;"),
  one('F35', 'I196', "다른 탭이 막 넘기려는 요청을 봉투에 넣지 않음", B, "if (!e || (!going.has(e.id) && !shared[e.id])) return e;", "if (!e || !going.has(e.id)) return e;"),
  one('F36', 'I196', "넘기기 바로 전에 봉투에서 빠진 요청의 결과에 'behind'를 적지 않음", B, "behind.add(lockKeyOf(e.key));", "void 0;"),
  one('F37', 'I162', "조용한 쓰기가 닿지 않는 저장소에 쉬지 않고 물음", B, "if (tidy && !wrote && soon > 0) later = setTimeout(look, soon);", "if (tidy) later = setTimeout(() => { stock?.again(); look(); }, Math.max(0, soon));"),
  one('F38', 'I195', "그사이 다른 기기가 쓴 봉투를 지움", P, "await del(id, now.version)", "await del(id, undefined)"),
  { id: 'F39', rule: 'I195', name: "누구의 봉투인지 보지 않고 지움", patches: [{ file: P, from: "return now === 'off' ? true : now;\n        seen = null; if", to: "{ await del(id, undefined); return true; }\n        seen = null; if" }, { file: B, from: "if (k.other === 'device') return say({ code: 'changed-elsewhere', what: 'notYours' });", to: "" }] },
  one('F40', 'I197', "첫 요청이 증명과 지갑 창 뒤에야 멈춤", S, "const heard = o?.privateStateId !== undefined ? await backups.nearly({ address: o.contractAddress, ...(steps.at(o.contractAddress, o.privateStateId) && await isStep(o) ? { deploy: true as const } : {}) }) : ", "const heard = o?.privateStateId !== undefined ? undefined : "),
  one('F41', 'I197', "배포가 증명과 지갑 창 뒤에야 멈춤", S, "if (backupFirst) await backups.sure({ deploy: true }); return (env.buildDeploy", "return (env.buildDeploy"),
  one('F42', 'I197', "서명 키 바꾸기가 지갑 창 뒤에야 멈춤", S, ", ...(backupFirst ? { sure: (address: string) => backups.sure({ address, deploy: true }) } : {}),", ","),
  one('F43', 'I197', "이체가 지갑 창 뒤에야 멈춤", S, "await backups.gate({ deploy: true, again: true }); await backups.sure({ deploy: true });", "await backups.gate({ deploy: true, again: true });"),
  one('F44', 'I197', "쓰기를 안 받는 저장소를 지갑 창 뒤에야 앎", B, "(!failing && !none)", "!none"),
  one('F45', 'I197', "열린 배포가 있으면 서명 키 바꾸기가 백업 없이 지나감", S, ", open: () => authority.begun(spec.contractAddress) }", " }"),
  one('F46', 'I195', "포기한 쓰기가 늦게 도착한 것을 다시 보지 않음", P, "() => d.late()", "undefined"),
  one('F47', 'I195', "지운 뒤에 도착한 쓰기를 치우지 않음", B, "if (stock!.drop && over(", "if (false && over("),
  one('F49', 'I198', "저장소를 떠나면서 남긴 봉투가 옛것이라고 적지 않음", B, "const b = await build(true, 'store'); if (!b.ok) return;", "return; const b = await build(true, 'store'); if (!b.ok) return;"),
  one('F50', 'I198', "옛것이라고 적힌 봉투를 말없이 가져옴", B, "if (w.left && w.device !== mine?.device && toldLeft !== text && !hadFile && !await heardBefore(`left ${hash}`))", "if (false)"),
  one('F51', 'I195', "답을 못 받은 첫 쓰기를 '있었다'고 적음 (없어졌다고 잘못 말함)", B, "await keep((k) => ({ ...k, sent: [`${h} ${n}`", "await keep((k) => ({ ...k, there: true, sent: [`${h} ${n}`"),
  one('F53', 'I195', "폴더를 고르면 말없이 다른 기기 곁에서 이어 감", B, "const first = here?.other === 'folder' ? null : await warn(await known(1_000)), not", "const first = null, not"),
  one('F54', 'I195', "파일로 백업하면 말없이 다른 기기 곁에서 이어 감", B, "if (first) return no(first); // another place", "// another place"),
  one('F55', 'I195', "'백업 없이 계속'이 말없이 다른 기기 곁에서 이어 감", B, "if (first) return say(first); // I163", "// I163"),
  one('F56', 'I195', "백업을 옮긴 기기는 저장소에 다시 묻지 않음", B, "(stock && (k.place === 'store' || near(k)) ?", "(stock && k.place === 'store' ?"),
  one('F57', 'I195', "돌아온 제 봉투를 보고도 없어졌다고 함", B, "return k.other === 'gone' && isThere(k) ? without(k, 'other') : undefined;", "return undefined;"),
  one('F58', 'I195', "거절된 쓰기가 본 것을 적어 두지 않음", B, "if (put !== true) { if (put) await verdict(put, at); return null; }", "if (put !== true) return null;"),
  one('F59', 'I195', "다른 탭이 쓰는 사이의 빈자리를 없어진 백업으로 봄", B, "if (s === 'gone') return alone(async () => { const now = await ask(); await verdict(now, at); return now; }, at);", ""),
  one('F60', 'I51', "지운 백업에 다 들어 있다고 봄", B, "'left', 'place', 'holds'), ...(k.file ? { holds: k.file } : {}) }", "'left', 'place') }"),
  one('F61', 'I162', "비공개 데이터가 없는 단계가 백업보다 먼저 감", B, "!!d.strict) || fresh || !!at.steps || !!at.step || (plain", "!!d.strict) || fresh || !!at.step || (plain"),
  one('F62', 'I197', "다시 누른 단계의 새 거래가 지갑 창 뒤에야 멈춤", S, " : openStep ? await backups.nearly({ deploy: true }) : undefined;", " : undefined;"),
  one('F63', 'I162', "단계의 결과가 백업이 밀렸다고 말하지 않음", S, "return r.ok && last?.backup ? { ...r, backup: last.backup } : r;", "return r;"),
  // a request waits for its envelope unless the app says strict: false (I248, I249)
  one('F65', 'I248', "저장소가 없어도 지갑에 먼저 물음", B, "must = itself && (d.strict !== false || !!at.deploy || none);", "must = itself && (!!d.strict || !!at.deploy || none);"),
  one('F66', 'I248', "저장소가 답하지 않으면 다른 길을 묻지 않음", B, "return b.advice.code === 'backup-store-unreachable' && !o.with && o.ask ? wayOn(b, o, elsewhere) : b;", "return b;"),
  one('F67', 'I248', "저장소가 돌아와도 '백업 없이'가 끝나지 않음", B, "...(c.confirmed && c.place ? ['without' as const] : [])", ""),
  one('F68', 'I248', "코드를 확인하지 않은 사람의 '백업 없이'를 끝냄", B, "...(c.confirmed && c.place ? ['without' as const] : [])", "...(c.place ? ['without' as const] : [])"),
  one('F69', 'I248', "멈춘 요청에 백업 버튼이 없음", B, "notes: ['otherWay'] });", "notes: ['otherWay'] }, false);"),
  one('F70', 'I248', "못 쓰는 저장소를 알림이 말하지 않음", B, "now.size && stock?.unfit()) return { code: 'app-config' };", "false) return { code: 'app-config' };"),
  one('F71', 'I248', "묻는 창 뒤의 버튼이 저장소를 또 오래 기다림", B, "performance.now() - dark < 300_000 ? Math.min(ms, 1_000) : ms", "ms"),
  one('F72', 'I249', "봉투를 쓰는 사이 새것이 들어오면 저장하지 못했다고 함", B, "|| round === 4 ||", "|| round === 0 ||"),
  one('F73', 'I249', "새것이 자꾸 들어오면 쉬지 않고 씀", B, "|| round === 4 ||", "||"),
  one('F74', 'I198', "방금 파일로 복구한 사람에게 파일을 찾으라고 함", B, "toldLeft !== text && !hadFile && !await heardBefore(`left ${hash}`))", "toldLeft !== text)"),
  one('F64', 'I162', "큰 정수나 바이트가 든 요청을 봉투에 적지 못함", B, "encode(v) !== encode(was)", "JSON.stringify(v) !== JSON.stringify(was)"),
  // a slow device (I296)
  one('F90', 'I296', "what the device works itself counts as the place's silence", B, "ms - (quiet(x) - was[i])", "ms - (performance.now() - from)"),
  one('F91', 'I296', 'a place that says nothing is waited for without end', B, "return m.silent + (m.out ? performance.now() - m.askedAt : 0);", "return 0 * m.silent;"),
  one('F92', 'I296', 'a step of the device that never ends is waited for without end', B, "Math.max(step, from) + OWN_MS - performance.now()", "Infinity"),
  one('F93', 'I296', 'an answer nobody waits for any more counts for ever', B, "within(p, () => undefined).catch(() => {}).finally", "p.then(() => {}, () => {}).finally"),
  one('F94', 'I296', 'the silence of the old store counts as the folder\'s', B, "{ store: meter(), window: meter() }", "((one) => ({ store: one, window: one }))(meter())"),
  one('F95', 'I206', 'close() goes round for ever while a place answers and takes nothing', B, "last = performance.now() >= end;", "last = end < 0;"),
  one('F96', 'I165', 'the backup button does not show the code again', B, "if (b.confirmed && !w && !other) await o.showCode?.", "if (b.confirmed && !b) await o.showCode?."),
  // what a press costs (I326)
  one('F97', 'I326', 'the record of the store is read in a visit of its own at every look', V, "if (ours === undefined || lies !== ours) await readHeader(); } };", "await readHeader(); } };"),
  one('F98', 'I197', 'the proof does not wait for what the store says', S, "await heard().catch((e) => { no = { e }; throw e; }); return", "return"),
  one('F99', 'I326', 'the call is not worked out before the store has answered', B, "if (its.length && !stores.store!.apart && !none && !failing) {", "if (false as boolean) {"),
  one('F100', 'I326', 'a look that began before a write says what is there after it', P, "if (began === turn) seen = x;", "seen = x;"),
  one('F101', 'I91', 'right before the wallet: nobody looks whether the envelope has this request', B, "goes.every((e) => k?.open?.includes(e.id) && inAuto(k, e))", "goes.length > 0"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-first-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    mkdirSync(join(dir, 'docs'));
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of [...TESTS, ...['backup-first', 'together', 'steps', 'transfer', 'deploy', 'authority', 'start'].map((x) => `test/${x}.fixture.ts`), 'test/fast-kdf.ts', 'test/virtual-clock.ts', 'test/virtual-level.ts']) cpSync(join(PKG, f), join(dir, f));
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
      const failAt = lines.findIndex((l) => /^(FAIL|RED)\b/.test(l));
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
  say(`call-guard mutation check: backup first (I160-I169, I195-I198), ${new Date().toISOString()}`);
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
