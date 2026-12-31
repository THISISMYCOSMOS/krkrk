// Mutants of what an app may give along with a join or a request (start/given.ts, src/patch.ts and the rules around them), I230 and up.
// Same harness as test/node.mutants.ts: each one is applied to a TEMPORARY COPY and is caught when a test of its own fails there.
//
//   node test/given.mutants.ts                          # copy the working tree
//   node test/given.mutants.ts --ref HEAD --log test/logs/given-mutants.txt
//   node test/given.mutants.ts --only R1,P3 | --check-sites | --jobs 1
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

const G = 'src/guard.ts', Q = 'src/core/request.ts', P = 'src/patch.ts', X = 'start/index.ts', S = 'start/steps.ts';
const A = 'src/core/account.ts', E = 'portable/import.ts', C = 'src/core/decide.ts', D = 'start/deploy.ts', V = 'vault/vault.ts', N = 'start/version.ts', K = 'src/core/codec.ts';
const one = (id: string, rule: string, tests: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, tests: tests.split(', ').map((t) => t.replace(/^\S+/, (f) => `test/${f}.ts`)), patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('UC1', 'I650', 'copies.unit I801', "덮어쓴 가져오기가 앞의 상태를 안 남김", V,
    "finally { for (const slot of slots) await settle(slot, 'import', was.get(slot)); }    //", "finally { for (const slot of slots) await settle(slot, 'import'); }    //"),
  one('UC2', 'I650', 'copies.unit I801', "덮어쓴 가져오기가 앞의 서명 키를 안 남김", V,
    "await settle(slot, 'import', was.get(slot)); } // (I650)", "await settle(slot, 'import'); } // (I650)"),
  one('UC3', 'I651', 'wallet-window.unit', "참여한 손잡이에 앱의 지갑을 그대로 줌", X,
    "{ ...providers, walletProvider: lined().wallet /* I651", "{ ...providers /* I651"),
  one('UC4', 'I652', 'shapes.unit I652', "가드가 보낸 것을 앱이 보낸 것으로 적음", X,
    "if (!isOurs(a[0])) sentByApp = true;", "sentByApp = true;"),
  one('VF1', 'I670', 'copies.unit', "끝난 페이지의 가져오기가 덮은 값을 다른 탭이 안 챙김", V,
    "if (!kept && !lacking.has(slot.metaRow)", "if (false && !lacking.has(slot.metaRow)"),
  one('VF2', 'I671', 'idb.unit', "소금이 없어진 항목을 새 소금을 만든 탭만 앎", 'src/journal/indexeddb.ts',
    "if (some) m.put({ salt, boxes: lost }, LOST);", ""),
  one('VF3', 'I671', 'idb.unit', "상한 소금으로 열쇠를 만듦", 'src/journal/indexeddb.ts',
    "if (!isSalt(salt)) throw", "if (salt === undefined) throw"),
  one('VF4', 'I672', 'nohold.unit', "자기 거래를 보낸 누름에 앞 누름의 값이 나갔다고 함", 'src/guard.ts',
    "past.earlier?.firstInput && !(x instanceof Error)", "false && !(x instanceof Error)"),
  one('VF5', 'I673', 'earlier.unit', "파일로 된 백업이 있는데 '백업 없이'로 바꿈", 'start/backup.ts',
    "typed === '2' && !elsewhere ?", "typed === '2' ?"),
  one('VF6', 'I674', 'shapes.unit I652', "앱이 감싼 가드의 거래를 앱의 것으로 봄", X,
    "const b = bytesOf(tx); return b === undefined || [...ours].some((x) => bytesOf(x) === b);", "return false;"),
  one('VF7', 'I675', 'first-read.unit I675', "열쇠가 틀린 서버를 끝없이 다시 물음", X,
    "return n >= 3 && !j.ok", "return false && !j.ok"),
  one('VF10', 'I681', 'first-read.unit I675', "계약 여럿의 403을 한 줄로 셈", X,
    "const at = JSON.stringify([String(addressOf(spec?.contractAddress)).toLowerCase(), spec?.privateStateId]), began", "const at = '', began"),
  one('VF11', 'I681', 'first-read.unit I675', "붙은 뒤에도 앞의 403을 셈", X,
    "if (!n) turned.delete(at); else if", "if (!n) return j; else if"),
  one('VF13', 'I681', 'first-read.unit I675', "동시에 건 셋을 세 번 잇달아로 셈", X,
    "began < last.at ? last.n", "false ? last.n"),
  one('VF12', 'I682', 'firstinput.unit I682', "다른 탭이 끝낸 단계에 바꾼 값이 안 들어간 것을 말 안 함", S,
    "text: `${a.text} ${SAY.stepsBefore[ctx.lang]}`", "text: a.text"),
  one('VF8', 'I676', 'firstinput.unit I676', "앞서 끝난 단계에 바꾼 값을 넣어도 말 안 함", 'start/steps.ts',
    "?? (been ? doneBefore() : undefined)", ""),
  one('VF9', 'I677', 'docs.run.unit', "저절로 붙은 소식이 복구의 문장을 지움", 'docs/START.md',
    "if (next.ok && n === said)", "if (next.ok)"),
  one('OA1', 'I610', 'otheraccount.unit I610', "다른 지갑 계정의 데이터가 있어도 없다고 말함", X,
    "if (error instanceof VaultStateMissingError && await accounts.has(", "if (false && await accounts.has("),
  one('OA2', 'I610', 'otheraccount.unit I610', "다른 계약이나 다른 id의 줄도 이 자리의 것으로 봄", 'start/otheraccount.ts',
    " && m[2].replace(/^0x/, '') === slot", ""),
  one('OA3', 'I611', 'shapes.unit', "앱의 메서드를 앱의 객체가 아닌 것 위에서 돌림", 'src/core/overlay.ts',
    "k !== 'constructor' ? v.bind(app) : v", "false ? v.bind(app) : v"),
  one('OA4', 'I611', 'shapes.unit', "앱의 객체를 그대로 감쌈 (얼린 객체에서 멈춤)", 'src/core/overlay.ts',
    "return new Proxy({}, {", "return new Proxy(app, {"),
  one('OA5', 'I612', 'otheraccount.unit I612', "비워진 자리의 요청이 백업을 복구하라고 함", X,
    "if (none) said.advice = none.advice;", ""),
  one('R1', 'I230', 'given.unit I230', "요청 이름을 무시하고 인자로 같은 요청인지 봄", Q,
    "if (requestId !== undefined) { const its", "if (false && requestId !== undefined) { const its"),
  one('R2', 'I230', 'given.unit name', "요청 이름과 같은 글자의 인자를 같은 요청으로 봄", Q,
    "text: `#${text([circuitId, requestId], new Set(), NFC)}`", "text: `${text([circuitId, requestId], new Set(), NFC)}`"),
  one('R3', 'I230', 'given.unit moment', "개인 상태 없는 요청의 자리를 인자로 정함", G,
    "requestOf(options.circuitId, options.args, options.requestId), scope)", "requestOf(options.circuitId, options.args), scope)"),
  one('R4', 'I230', 'given.unit steps', "단계의 요청 이름을 다른 기기에서 온 요청과 견주지 않음", S,
    "const call = me.call = requestOf(circuitId, args, requestId);", "const call = me.call = requestOf(circuitId, args);"),
  one('R5', 'I230', 'takeback.unit', "요청 이름이 SDK의 옵션으로 새어 나감", G,
    "sdk.createUnprovenCallTx(reads, forSdk)", "sdk.createUnprovenCallTx(reads, options)"),
  one('P1', 'I231', 'given.unit I231', "patchState의 결과를 저장하지 않음", G,
    "if (patchState) await patchStored(entry, patchState, held, before, () => recheckAside(aside, held, entry, began, request, past));", "if (patchState) await patchOf(patchState, await ps(contractAddress).get(privateStateId));"),
  one('P2', 'I231', 'given.unit I231', "그사이 앱이 쓴 값을 덮음", G,
    "if (stateHash(now) !== was) { moved = true;", "if (false) { moved = true;"),
  one('P3', 'I231', 'given.unit I231', "두 번 돌리면 달라지는 patchState를 받음", P,
    "if (stateHash(await run(next)) !== stateHash(next))", "if (false)"),
  one('P4', 'I231', 'takeback.unit', "다른 입력으로 다시 누른 요청에 옛 거래를 그대로 보냄", G,
    "return stateHash(with_) === st.hash || ", "return true || "),
  one('P5', 'I231', 'takeback.unit', "저장된 값을 그대로 건네, 앱이 고치면 저장된 것도 바뀜", P,
    "r = await patch(decode(encode(x)));", "r = await patch(x);"),
  { id: 'P6', rule: 'I231', name: "잠금을 잃은 뒤에도 patchState의 결과를 씀", tests: ['test/invariants.prop.ts'], patches: [
    { file: G, from: "      still();\n", to: "" }, { file: G, from: "(now) => { still(); if", to: "(now) => { if" }] },
  one('S1', 'I281', 'spelling.unit writes', "저장소 이름에 지갑이 쓴 글자를 그대로 씀", X,
    "const accountId = accountText(spelled);", "const accountId = spelled;"),
  one('S2', 'I281', 'spelling.unit networks', "저장소 이름에 네트워크가 없음 (두 번째 네트워크가 막힘)", 'start/aside.ts',
    "-call-guard@${encodeURIComponent(networkId.toLowerCase())}$", "-call-guard$"),
  one('S4', 'I232', 'account.unit', "계정을 글자로 견줌", A,
    "x === undefined || y === undefined ? undefined : x === y;", "a === b;"),
  one('S5', 'I232', 'situations.unit b.call.p-spell', "다른 표기로 만든 백업을 다른 계정의 것으로 봄", E,
    "if (!sameScope(p.source.scope, scope))", "if (p.source.scope !== scope)"),
  one('S6', 'I232', 'situations.unit b.call.p-spell', "다른 표기로 만든 백업을 그 이름 그대로 넣음", E,
    "p = respelled(p, scope); c = await verifyContents(p, password, keys);", ""),
  one('S7', 'I232', 'situations.unit b.pay.p-spell', "결제의 자리 이름이 표기마다 다름", 'start/transfer.ts',
    "H(['call-guard payment', accountText(vault.scope),", "H(['call-guard payment', vault.scope,"),
  one('S8', 'I232', 'situations.unit b.steps.p-spell', "단계의 자리 이름이 표기마다 다름", S,
    "H(['call-guard steps', accountText(vault.scope),", "H(['call-guard steps', vault.scope,"),
  one('S9', 'I232', 'spelling.unit open', "비공개 상태 없는 요청을 표기가 다르다고 남의 것으로 봄", C,
    " && !(e.privateStateId === '' && sameScope(e.scope, scope))", ""),
  one('A1', 'I233', 'given.unit I233', "계약을 세션의 키로 찾음", X,
    "...ofContract({ ...providers, walletProvider: lined().wallet /* I651: what the handle itself sends (deployed.circuitMaintenanceTx) */ }, spec.providers),", "...providers, walletProvider: lined().wallet,"),
  one('A2', 'I233', 'given.unit I233', "요청을 세션의 키로 만듦", G,
    "sdk.createUnprovenCallTx(reads, forSdk)", "sdk.createUnprovenCallTx(providers, forSdk)"),
  one('A3', 'I233', 'given.unit I233', "증명은 세션의 것으로 만듦", G,
    "sdk.submitTxAsync({ ...all, walletProvider", "sdk.submitTxAsync({ ...providers, walletProvider"),
  one('A4', 'I233', 'given.unit I233', "묶음 요청만 세션의 것으로 감", X,
    "calls: given, ...own, ...its }", "calls: given, ...own }"),
  one('A5', 'I233', 'given.unit I233', "배포를 세션의 키로 만듦", D,
    "d.build(ofContract(d.providers, spec.providers), {", "d.build(d.providers, {"),
  one('A6', 'I233', 'given.unit I233', "배포 뒤에 연 계약은 세션의 키를 씀", D,
    "...(spec.providers ? { providers: spec.providers } : {}) }, spec.version).catch(", "}, spec.version).catch("),
  one('A7', 'I233', 'given.unit I233', "두 번째 지갑이나 저장소를 조용히 무시함", 'src/providers.ts',
    "if (odd !== undefined) return `providers takes", "if (false) return `providers takes"),
  one('A8', 'I233', 'given.unit I233', "서명 키 교체는 세션의 것으로 감", 'start/authority.ts',
    "...ofContract(d.providers, spec.providers), walletProvider", "...d.providers, walletProvider"),
  one('V1', 'I234', 'version.unit code', "낮은 번호의 페이지도 높은 번호의 상태를 씀", N,
    "if (from > to) throw outdated(from, to);", "if (from > to) return;"),
  one('V2', 'I234', 'version.unit refused', "아직 들어갈 수 있는 요청이 있어도 모양을 바꿈", N,
    "await lock.alone();", ""),
  one('V3', 'I234', 'version.unit before', "요청 앞에서는 모양을 보지 않음", G,
    "if (opts.beforeState && privateStateId !== '')", "if (false)"),
  one('V4', 'I234', 'version.unit code', "앱이 직접 쓰는 길은 막지 않음", V,
    "if (n === undefined || n === has || !meta", "if (true || !meta"),
  one('V5', 'I234', 'version.unit before', "백업이 번호를 잃음", 'portable/vault-port.ts',
    "...(m.shape ? { shape: m.shape } : {}), stateHash: m.stateHash, ...(m.tombstone ? {", "stateHash: m.stateHash, ...(m.tombstone ? {"),
  one('V6', 'I234', 'version.unit before', "복원이 번호를 잃음", V,
    "...(point.shape ? { shape: point.shape } : {}), stateHash: h, updatedAt: ''", "stateHash: h, updatedAt: ''"),
  one('V9', 'I234', 'version.unit devices', "두 기기의 같은 변경을 두 갈래로 봄", N,
    ", by: stepOf(hash, `version ${from} ${to}`)", ""),
  one('V10', 'I234', 'version.unit tabs', "바꾸는 사이에 쓴 것을 덮음", N,
    "if (mark(cur) !== was || now !== from)", "if (false)"),
  one('V11', 'I234', 'version.unit deployment', "배포의 첫 상태에 번호가 없음", D,
    "...(spec.version ? { shape: spec.version } : {})", ""),
  one('V12', 'I234', 'version.unit code', "예전 탭이 지난 값을 도로 넣음", X,
    "(await versions.behind(spec.contractAddress, spec.privateStateId!) ? false :", "(false ? false :"),
  one('V13', 'I234', 'version.unit first', "새로 만든 상태에 번호가 없음", X,
    "{ shape: versions.of(spec.contractAddress, spec.privateStateId) }", "{}"),
  one('V15', 'I234', 'version.unit middle', "열린 요청이 끝나기를 기다리지 않음", X,
    "if (performance.now() >= end) throw error; await new", "throw error; await new"),
  one('V16', 'I234', 'version.unit throws', "돌려준 것이 없어도 저장함", N,
    "if (next === null || next === undefined) throw", "if (false) throw"),
  one('V17', 'I283', 'format.unit later', "다음 버전이 만든 파일을 깨진 파일이라고 함", 'portable/format.ts',
    "if (Number.isSafeInteger(o.v) && (o.v as number) > 2) newer(", "if (false) newer("),
  one('V18', 'I283', 'format.unit store', "다른 형식의 저장소를 읽고 씀", V,
    "if (h && h.v !== 2) throw new VaultOutdatedError(", "if (false) throw new VaultOutdatedError("),
  one('V24', 'I283', 'format.unit store', "열려 있던 페이지의 기록이 다른 형식의 저장소에 들어감", V,
    "if (ours === undefined || lies !== ours) await readHeader(); } };", "} };"),
  one('V25', 'I283', 'format.unit entry, format.unit pieces', "다른 형식의 글을 짐작해서 읽음", K,
    "if (!text.startsWith(FORM)) throw", "if (!/^cg\\d:/.test(text)) throw"),
  // where I234 meets I240-I245 (test/crossed.unit.ts)
  one('V19', 'I234', 'crossed.unit version', "옆에 둔 값의 번호를 잊음 (옛 모양의 값을 새 번호로 도로 넣음)", 'start/closing.ts',
    "...(shape ? { shape } : {}), at:", "at:"),
  one('V20', 'I234', 'crossed.unit version', "나중 버전이 옆에 둔 값을 예전 페이지에 권함", 'start/closing.ts',
    "x.hash !== h && (x.shape ?? 0) <= d.shape(address, id)", "x.hash !== h"),
  one('V21', 'I234', 'crossed.unit waits', "사람을 기다리는 요청인데 기다렸다 새로 고치라고 함", X,
    "const mine = await waitsForPerson(at, id); if (mine) return", "const mine = await waitsForPerson(at, id); if (mine && (false as boolean)) return"),
  one('V22', 'I234', 'crossed.unit meanings', "새 판이 쓴 저장소를 '시작하지 못했어요'라고 함", 'start/advice.ts',
    "if (x.name === 'VaultOutdatedError') return { code: 'app-outdated', say: 'pageOld' };", ""),
  one('V23', 'I242', 'crossed.unit record', "옆에 둔 기록이 깨진 것을 시작할 때 안 봄 (\"확인\"이 끝없이 안 먹음)", X,
    "'fresh', 'closed', 'told', 'plain'];", "'fresh', 'told', 'plain'];"),
  one('A9', 'I233', 'crossed.unit providers', "노드가 거절한 뒤 세션의 회로 키를 봄", X,
    "keysChanged(ofContract(given, own),", "keysChanged(given,"),
  one('W1', 'I235', 'values.unit hand', "Map을 예전처럼 빈 객체로 적음", K,
    "  if (needsTag(x)) {\n    if (x instanceof Map)", "  if (needsTag(x) && !(x instanceof Map)) {\n    if (x instanceof Map)"),
  one('W3', 'I235', 'values.unit hand', "해시가 Map의 순서를 보지 않음", K,
    "`[${canonical(k)},${canonical(v)}]`).join(',')}]`;", "`[${canonical(k)},${canonical(v)}]`).sort().join(',')}]`;"),
  one('W4', 'I235', 'values.unit hand', "앱의 { $m: … }를 Map으로 읽음", K,
    "return names.length === 1 && names[0].startsWith('$') ? { $o: o } : o;", "return o;"),
  one('W5', 'I235', 'values.unit hand', "Map에 따로 붙은 속성을 말없이 버림", K,
    "if (Reflect.ownKeys(x).length !== (x instanceof RegExp ? 1 : 0) ||", "if ("),
  one('W8', 'I235', 'values.unit Buffer', "저장소의 Buffer를 쓰지 않음", K,
    "const u = fromHex(v), c = BufferOf ?? ", "const u = fromHex(v), c = "),
  one('W9', 'I235', 'values.unit hand', "실수 배열을 바이트로 견줌", K,
    "return `${VIEWS.get(Object.getPrototypeOf(x))!.name}(${itemsOf(x)})`;", "return `${VIEWS.get(Object.getPrototypeOf(x))!.name}(${toHex(new Uint8Array(x.buffer, x.byteOffset, x.byteLength))})`;"),
  // ---- I630, I631: opened while the network cannot be reached
  one('UA1', 'I630', 'first-read.unit, docs.run.unit', "연결이 없어 끝난 join()이 다시 'show'", 'start/advice.ts', "(reached(whyOf(err)) ? saying(", "(false ? saying("),
  one('UA2', 'I630', 'docs.run.unit', "다시 붙기가 그사이 끝난 복구를 덮음", 'docs/START.md', "if (voting !== j) return;", ""),
  one('UA3', 'I631', 'first-read.unit', "요청이 아닌 것에도 '아무것도 보내지 않았어요'", 'start/advice.ts', "  if (reached(why)) return", "  if (false) return"),
  one('UA4', 'I630', 'first-read.unit', "저장 전의 joinAsNew()가 저절로 이어진다고 말함", X, "(asNew ? adviceForFailure", "(false ? adviceForFailure"),
  one('UA5', 'I630', 'docs.run.unit', "연결이 없어 못 한 '처음 참여'가 다시 붙기를 끝냄", 'docs/START.en.md', "if (j.ok || j.advice.kind === 'auto') void attached(j);", "void attached(j);"),
  one('UA6', 'I630', 'docs.run.unit', "README의 코드가 한 번만 붙음", 'README.md', "while (!voting.ok &&", "while (Date.now() < 0 && !voting.ok &&"),
  one('UA7', 'I630', 'docs.node.unit', "Node 예시가 한 번만 붙음", 'docs/START-NODE.md', "while (!voting.ok &&", "while (Date.now() < 0 && !voting.ok &&"),
];

// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support', 'flow', 'docs/START.md', 'docs/START.en.md', 'docs/START-DETAILS.md', 'docs/START-DETAILS.en.md', 'docs/START-NODE.md', 'docs/START-NODE.en.md', 'docs/REFERENCE.md', 'docs/REFERENCE.en.md', 'README.md', 'README.en.md', 'docs/status', 'examples'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-given-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else { for (const d of [...COPIED, 'test', 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true, filter: (f) => !/[\\/]test[\\/]logs/.test(f) }); }
  symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

interface Run { file: string; ok: boolean; timeout: boolean; ms: number; first: string }
function runOne(dir: string, file: string): Promise<Run> {
  return new Promise((res) => {
    const t = performance.now();
    const p = spawn(process.execPath, file.split(' '), { cwd: dir, env: { ...process.env, FORCE_COLOR: '0', ONLY: '', MUTANT: '1', FC_RUNS: process.env.FC_RUNS ?? '60' }, stdio: ['ignore', 'pipe', 'pipe'] });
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
  say(`call-guard mutation check: what an app gives along (I230 and up), ${new Date().toISOString()}`);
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
