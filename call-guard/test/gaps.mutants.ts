// Mutants of the rules that closed the red cells of the situation table on the start path (docs/status/table.ts, INVARIANTS I199-I2xx), of I240-I247, and of I320-I325. Same harness and
// rules as test/more.mutants.ts; each mutation names the tests that are to catch it ("file arguments": only those cells of the table).
//
//   node test/gaps.mutants.ts [--ref HEAD] [--log test/logs/gaps-mutants.txt] [--only G1,G3 | --check-sites] [--jobs 1]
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

const B = 'start/backup.ts', S = 'start/index.ts', E = 'portable/export.ts', M = 'portable/import.ts', N = 'portable/inner.ts', G = 'src/guard.ts', A = 'start/authority.ts', V = 'vault/vault.ts';
const one = (id: string, rule: string, name: string, tests: string[], file: string, from: string, to: string): Mutation => ({ id, rule, name, tests, patches: [{ file, from, to }] });
const PLAIN = ['test/plain.unit.ts'], FIRST = ['test/requests.unit.ts'], REQ = ['test/portable.requests.ts'], KEY = ['test/authority.unit.ts'], COPIES = ['test/copies.unit.ts'], HAND = ['test/byhand.unit.ts'], BACK = ['test/returned.unit.ts'], D = 'start/deploy.ts', VAULT = ['test/vault.unit.ts'], SPARE = ['test/spare.unit.ts'], ACCOUNT = ['test/account.unit.ts'];
const P = 'start/place.ts', TWO = ['test/backup-two.unit.ts I209'], SAY = ['test/say.unit.ts'], AD = 'start/advice.ts', L = 'start/wallet.ts';
const TWO2 = ['test/backup-two.unit.ts still one'];
const SIDES = ['test/sides.unit.ts'], VERDICTS = ['test/portable.verdicts.ts'], RESTORES = ['test/start.backup.ts'];
const SAYS = (...c: string[]) => c.map((x) => `test/says.unit.ts ${x}`), OT = 'start/othertab.ts', RM = 'start/removed.ts';
const RACE = (...c: string[]) => c.map((x) => `test/race.unit.ts ${x}`);
const cells = (...c: string[]) => c.map((x) => `test/situations.unit.ts ${x}`);

const MUTATIONS: Mutation[] = [
  // I200: requests without private state are in the backup
  one('G1', 'I200', '파일에 비공개 데이터가 없는 요청을 안 실음', cells('b.plain.p-device'), E, "= o.keys ? [] : (first?.plain ?? []).filter(", "= o.keys ? [] : ([] as JournalEntry[]).filter("),
  one('G2', 'I200', '파일 속 요청을 검사하지 않음', REQ, N, "const fault = requestFault(e, p.source.scope, p.network.genesis);", "const fault = null;"),
  one('G3', 'I200', '반영됐지만 알리지 못한 요청을 안 실음', REQ, E, "!requestFault(e, scope, network.genesis));\n", "e.landed === undefined && !requestFault(e, scope, network.genesis));\n"),
  one('G4', 'I200', '읽지 못한 기록을 빼고도 말하지 않음', REQ, E, "if (!o.keys) for (const key of first?.bad", "if (false) for (const key of first?.bad"),
  one('G5', 'I200', '제 기기가 아는 요청을 다시 들임 (한 번 더 붙잡음)', REQ, M, "else if (here || head.ownFile || ctx.knows?.(row.key!))", "else if (here)"),
  one('G6', 'I200', '새 기기에서 누를 때 제 자리로 옮기지 않음 (같은 요청이 두 번 감)', PLAIN, G, "    if (privateStateId === '') await bringHere(key, contractAddress, request, held);\n", ""),
  one('G7', 'I200', '제 자리에 다른 호출이 있으면, 따라온 같은 요청 옆으로 보냄', PLAIN, G, "        if (privateStateId === '') await checkBrought(key, contractAddress, request);\n", ""),
  one('G8', 'I200', '옮기다 끊긴 사본을 치우지 않음', PLAIN, G, "        await journal.remove(s.key, s.id);\n      });\n      if (r === BUSY) throw new PendingCallError(e, 'this same", "      });\n      if (r === BUSY) throw new PendingCallError(e, 'this same"),
  one('G9', 'I200', '비켜 있던 거절 호출을 제 자리 옆으로 안 데려옴', PLAIN, G, "...(side ? { slot: key } : {}), updatedAt: iso() }))", "updatedAt: iso() }))"),
  one('G10', 'I200', '비공개 데이터가 없는 요청이 첫 백업을 안 기다림', FIRST, B, "(plain ? !(byItself ? k.auto : k.holds) : byItself", "(plain ? false : byItself"),
  one('G11', 'I200', '백업 준비를 묻지 않고 비공개 데이터가 없는 요청을 보냄', FIRST, S, "await backups.gate(slot ? {", "if (slot) await backups.gate(slot ? {"),
  { id: 'G12', rule: 'I200', name: '봉투에 그 요청이 없는데, 있는지 안 봄', tests: FIRST, patches: [{ file: B, from: "if (entry && !at.came) { going.set(", to: "if (entry && !at.came && !plain) { going.set(" }, { file: B, from: "(!plain || b.open.includes(entry!.id))", to: "true" }] },
  { id: 'G13', rule: 'I200', name: "봉투 없이 간 요청의 결과에 'behind'가 없음", tests: FIRST, patches: [{ file: B, from: "if (plain) plainBehind.set(entry!.id, entry!); else behind.add(slot!);", to: "if (!plain) behind.add(slot!);" }, { file: B, from: "if (e.privateStateId === '') plainBehind.set(e.id, e); else behind.add", to: "if (e.privateStateId === '') ; else behind.add" }] },
  one('G14', 'I169, I200', '알린 뒤에도 봉투에 남겨 둠', FIRST, B, "(r.held.length || (itself && k?.open?.length) ? null", "(r.held.length ? null"),
  one('G15', 'I161', '보내기 전에 기록을 못 읽었는데 "보냈는지 모름"이라 함', ['test/situations.unit.ts b.plain.s-fail'], S, "const error = begun ? thrown : unsent(thrown);", "const error = thrown;"),
  // I199: the account is asked again
  one('G17', 'I199', '지갑에 묻기 직전에 계정을 안 봄', ACCOUNT, G, "if (!acct.ok) throw otherAccount(acct, 'the wallet was not asked; not sent'); // I199", ""),
  one('G18', 'I199', '키 교체와 앱이 직접 쓰는 지갑에서 묻기 직전에 계정을 안 봄', ACCOUNT, S, "{ first: async () => { const left = connect.press(); try { return await account('wallet'); } finally { left(); } }, time:", "{ time:"),
  one('G19', 'I199', '키 교체를 넘기기 직전에 계정을 안 봄', cells('b.key.p-account'), A, " await d.account('hand-over');", ""),
  // I201-I204: the signing key
  one('G20', 'I201', '바꾼 키의 기록을 말하기 전에 지움 (지우지 못하면 바뀐 줄 모름)', cells('b.key.s-fail'), A, "last = await settle(address, until); if (last.is !== 'open' && last.is !== 'offline') tells(last);", "last = await settle(address, until); await drop(address, last.over);"),
  one('G21', 'I201', '이미 말한 교체를 다음 누름의 답으로 씀', KEY, A, "before.is === 'replaced' && !knows(address, before.hash, pressed)) {", "before.is === 'replaced') {"),
  one('G22', 'I201', '이미 말한 교체를 또 말함', KEY, A, "      if (s.is === 'replaced' && knows(address, s.hash)) { leave(address, s); continue; }\n", ""),
  one('G23', 'I202', '증명 서버가 말이 없어도 줄이 없음', cells('b.key.v-silent'), A, "if (!given && !over) end = d.waits(waits(), atHold);", ""),
  { id: 'G24', rule: 'I202', name: '그만둔 뒤 늦게 온 증명으로 넘김', tests: KEY, patches: [{ file: A, from: "{ cancelled(); quiet(); if (", to: "{ quiet(); if (" }, { file: A, from: "await d.account('hand-over'); cancelled();", to: "await d.account('hand-over');" }] },
  one('G25', 'I202', '그만두기가 지갑 줄을 안 놓음 (다음 누름이 끝없이 기다림)', cells('b.key.w-silent'), A, " void stopped.then(asked.stop);", ""),
  one('G26', 'I203', '인덱서가 말이 없으면 끝없이 기다림: 참여', ['test/situations.more.unit.ts b.first.t-over'], 'start/soon.ts', "else no(new NoAnswerError(what, ms));", "else void no;"),
  one('G27', 'I203', '인덱서가 말이 없으면 끝없이 기다림: 계약이 있는지', ['test/noanswer.unit.ts'], S, "await answered(reads.ask(async () => pdp.queryContractState(address)), 'whether the contract is there', reads.silent() ? 2_000 : t.startMs ?? 10_000);", "await pdp.queryContractState(address);"),
  one('G28', 'I204', '앱이 안 읽은 서명 키를 덮어씀', cells('b.key.a-over'), V, "{ await put(signingSlot(addrOf(a)), asPressed(k)); }", "{ await change(signingSlot(addrOf(a)), () => k); }"),
  one('G29', 'I204', '앱이 안 읽은 서명 키를 지움', COPIES, V, "{ over(signingSlot(addrOf(a)), { meta, state }); return null; }", "{ void state; void meta; return null; }"),
  one('G30', 'I204', '덮어쓰는 가져오기는 안 읽었어도 됨', COPIES, V, "if (o?.conflictStrategy === 'overwrite') over?.(slot, r);", "void r;"),
  one('G31', 'I204', '앱의 비우기가 우리 기록까지 지움', COPIES, V, "&& !own(e.privateStateId)) await change", ") await change"),
  one('G32', 'I204', '앱이 덮은 키를 다시 쓰지 않음', KEY, A, "if (!await takes(kept).catch(() => false)) return null;", "return null;"),
  // I205: files the person saves
  one('G33', 'I205', '손으로 받는 자리에서 배포·결제·단계가 파일보다 먼저 감', HAND, B, "if (!byItself && !must) return;", "if (!byItself) return;"),
  one('G34', 'I205', '받은 파일에 그 요청이 있는지 안 봄', HAND, B, "      if (await inIt(how)) return; // (else", "      return; // (else"),
  one('G35', 'I205', '그만두기가 듣지 않음', HAND, B, "cancel: () => end('no') }", "cancel: () => {} }"),
  one('G36', 'I205', '파일을 안 받아도 시간이 지나면 보냄', HAND, B, "if (how === 'no') {", "if (how === 'no') return; if (how === 'no') {"),
  one('G37', 'I205', '백업 버튼이 기다리는 요청이 없는 파일을 줌', HAND, B, "if (atHand) { // I205: the file that the request waits for", "if (null as typeof atHand) { // I205: the file that the request waits for"),
  // I206: told once the app has it
  one('G38', 'I206', '알렸다는 표시를 결과를 돌려주기 전에 지움', BACK, S, "holdUntold: true, tellLater: true,", "holdUntold: true,"),
  one('G39', 'I206', '멈춘 누름은 돌려주기 전에 지움', BACK, G, "past.told.push({ key: e.key, id: e.id }); return r;", "past.told.push({ key: e.key, id: e.id }); if (call !== e) void journal.remove(e.key, e.id); return r;"),
  one('G40', 'I206', '이 화면이 말한 것을 이 화면의 다음 누름이 또 말함', BACK, G, "      if (s?.id === l.id && toldOf(s) && (sameRequest(s, next) === false || !holdUntold || log.knew(s.id, past.pressed!))) { await clearMark(s, held); continue; } // I206 (I322: this press began when nobody knew: it is held below, as any other)\n", ""),
  one('G41', 'I206', '이미 말한 것이 recover()에 또 나옴', BACK, G, `            if (toldOf(cur)) { over = { outcome: 'stored', detail: 'it landed and its private state was saved; that was told before', journal: (isOver(cur) ? await clearMark(cur, held) : null)?.journal ?? 'unknown' }; return null; } // I206: not news here\n`, ""),
  one('G42', 'I206', '배포는 돌려주기 전에 지움', BACK, D, "    return mark ? telling(r, mark.key, mark.id) : r;", "    if (mark) await acknowledged(mark.key, mark.id); return r;"),
  one('G43', 'I206', '돌려준 뒤에도 표시를 안 지움', BACK, S, "{ left(); telling.add(clears(tells), stopped);", "{ left(); void tells;"),
  one('G44', 'I206', '다른 탭이 방금 말한 것을 이 탭이 "그 탭은 없다"며 말함', BACK, 'start/othertab.ts', "if (performance.now() - landed > 3 * d.toldMs) break; continue;", "break;"),
  // V-I20: what no backup can hold is refused at the write
  one('G45', 'V-I20', '첫 상태가 백업에 못 담는 값인데 받음', VAULT, V, "    carried(slot, initial, false);\n", ""),
  one('G46', 'V-I20', '앱이 쓰는 값이 백업에 못 담는 것인데 받음', VAULT, V, "      if (made !== state) carried(slot, next, landed);\n", ""),
  one('G47', 'V-I20', '들어간 호출의 결과일 수 있는데 거절함', VAULT, V, "if (!landed) throw bad;", "throw bad;"),
  one('G48', 'V-I20', '백업에 못 담는 값을 저장하고 말하지 않음', VAULT, V, "value = asGiven(value); carried(slot, value, true); // (set()", "value = asGiven(value); // (set()"),
  one('G49', 'V-I20', '백업에 못 담는 값을 가져옴', VAULT, V, "      carried(slot, state, false);\n", ""),
  // I207: the vault's own rows in the second place; I208: a value without its copy is said
  one('G50', 'I207', '백업 기록을 둘째 자리에 안 적음 (전원이 끊기면 다른 기기가 있다고 함)', [...COPIES, ...cells('b.call.power')], V, "        await copyRecord(name, n + 1, next);\n", ""),
  one('G51', 'I207', '옛 판이 적은 기록을 제 걸음으로 세지 않음', COPIES, V, "await copyRecord(name, n + 1, cur); await writeRow(ROW.n(name), n + 1); return { cur, n: n + 1 };", "await copyRecord(name, n, cur); return { cur, n };"),
  one('G52', 'I207', '저장소가 거절한 기록이 사본에 남음', COPIES, V, "catch (e) { await copyRecord(name, n, cur); throw e; }", "catch (e) { throw e; }"),
  one('G53', 'I207', '이름표를 둘째 자리에 안 적음 (새 키가 있는 줄 모름)', [...COPIES, ...cells('b.key.power')], V, "if (opts.copies) await copyAside(ROW.index, 1, idx);", ""),
  one('G54', 'I207', '다른 망의 기록을 가져옴', COPIES, V, "if (is === null || (c!.network && net && !sameNet(c!.network, net)))", "if (is === null)"),
  one('G55', 'I208', '사본이 없는 것을 말하지 않음', SPARE, B, "if (bare !== undefined && (code === null", "if (false && (code === null"),
  one('G56', 'I208', '못 쓴 사본을 다시 쓰지 않음', SPARE, V, "for (const again of [...lacking.values()]) await again().catch((e) => { refused = e; });", ""),
  one('G57', 'I208', '사본이 생겨도 없다고 셈', SPARE, V, "kept); lacking.delete(slot.metaRow); }", "kept); }"),
  // V-I21..V-I24: whose network, which password, which copy, which value
  one('G58', 'V-I21', '열기만 해도 그 망의 저장소가 됨', VAULT, V, "vaultId: globalThis.crypto.randomUUID(), scope, form: 'cg2' }; //", "vaultId: globalThis.crypto.randomUUID(), scope, form: 'cg2', networkId: opts.networkId, ...(current ? { network: current, networkSince: 'created' as const } : {}) }; //"),
  one('G59', 'V-I21', '쓰고도 망을 안 적음', VAULT, V, "    if (uses) await takeNetwork();\n", ""),
  one('G60', 'V-I21', '없는 것을 열어 본 것도 쓴 것으로 침', VAULT, V, "await assertNetwork(false); return settle(slot);", "await assertNetwork(); return settle(slot);"),
  one('G61', 'V-I22', '비밀번호의 다른 꼴을 안 해 봄', ['test/doors.unit.ts'], V, "forms = passwordForms(typed).map(", "forms = passwordForms(typed).slice(0, 1).map("),
  one('G62', 'V-I23', '앱의 쓰기에 임의 값을 안 남김', VAULT, V, "stepOf(h, id ?? globalThis.crypto.randomUUID())", "stepOf(h, id ?? '')"),
  one('G63', 'V-I23', '통째로 복사한 두 저장소를 가리지 않음', VAULT, 'portable/relation.ts', "  if (d.lineage === b.lineage && forked(d, b)) return 'diverged';\n", ""),
  one('G64', 'V-I24', '범위 밖 값이 밖에서 바뀐 것을 모름', VAULT, V, "|| (odd !== undefined && odd !== m.opaqueHash)", ""),
  one('G65', 'I35 8', '옮겨 온 호출이 지나간 거절된 호출을 안 적음', ['test/portable.realvault.ts', 'test/calltx.unit.ts'], G, "} else if (refused === undefined) { // I35 8", "} else if (false) { // I35 8"),
  one('G66', 'I35 8', '두 번 됐는데 "다른 곳에서 바뀌었다"고 함', cells('b.steps.w-lied-other'), 'src/core/decide.ts', "if (passed && o.storedHash !== e.prevHash) return twice(", "if (false) return twice("),
  one('G67', '한계 15', '인덱서가 준 글자를 그대로 실음', ['test/settle.unit.ts'], 'src/core/decide.ts', "const t = String(s); return (t.length > n ?", "const t = String(s); if (n) return t; return (t.length > n ?"),
  one('G68', '한계 15', '구간과 호출을 다 늘어놓음', ['test/settle.unit.ts'], G, "(all.length > 8 ?", "(all.length > 1e9 ?"),
  one('G69', 'I209', '버전 없는 저장소를 받음', TWO, P, "if (x.version === undefined) throw refuse(", "if (false) throw refuse("),
  one('G70', 'I209', '"아무것도 없을 때만"을 듣지 않는 저장소를 받음', TWO, P, "if (again?.ok) throw refuse(", "if (false) throw refuse("),
  one('G71', 'I209', '옛 버전을 듣지 않는 저장소를 받음', TWO, P, "if (x.ok) refuse('put() wrote although", "if (false) refuse('put() wrote although"),
  // I240-I247: what cannot pass by itself is not called fine to try again, and every stop has a way on
  one('G80', 'I240', 'Midnight 패키지의 오류를 표에서 안 읽음', ['test/sdk-errors.unit.ts'], AD, "const sdk = meansOf(x);", "const sdk = undefined as ReturnType<typeof meansOf>;"),
  one('G81', 'I241', '새 판의 인덱서를 "답 없음"으로 침', ['test/sdk-errors.unit.ts'], G, "...(fault ? { fault } : {}) }; } // I241", "}; void fault; } // I241"),
  one('G82', 'I241', '넘긴 뒤 새 판이 된 인덱서보다 먼저 들은 답을 말함 ("확인 중"이 끝없음)', cells('b.call.c-new'), G, "if (c.ok || !last?.ok || c.fault) last = c;", "if (c.ok || !last?.ok) last = c;"),
  one('G83', 'I241', '키 교체를 또 누르면 새 판의 인덱서를 연결 문제라고 함', cells('b.key.c-new'), A, "return before.outdated ? {", "return false ? {"),
  one('G84', 'I241', '새 판의 인덱서인데 결제를 또 누르라고 함', cells('b.pay.c-new'), 'start/transfer.ts', "sendAgain: before.outcome === 'offline' && said.advice.code === 'offline' }", "sendAgain: before.outcome === 'offline' }"),
  one('G85', 'I242', '깨진 값 자리에 백업을 안 들임 (막다른 길)', ['test/sdk-errors.unit.ts'], M, "if (!isDamaged(err) || !vault.dropDamaged ||", "if (true || !isDamaged(err) || !vault.dropDamaged ||"),
  one('G86', 'I243', '뒤진 "들어감" 표시를 그대로 둠 (가져온 요청의 상태가 말없이 안 들어옴)', ['test/sdk-errors.unit.ts'], M, "await ctx.guard.acknowledge?.(m.key, { id: m.id });", "void m;"),
  one('G87', 'I244', '체인에 못 물어 못 끝냈는데 다시 보이지 않음 (끝난 줄 앎)', SAY, 'start/closing.ts', "if (!forPerson(r)) return d.again(key, id);", "if (!forPerson(r)) return;"),
  one('G88', 'I244', '요청이 만든 값을 옆에 안 둠', SAY, 'start/closing.ts', "if (e && made !== undefined && made !== null) await put(", "if (false as boolean) await put("),
  one('G89', 'I244', '갈라진 백업을 한 번 더 복구해도 고르지 못함', SAY, B, "if (chosen && !held) {", "if (false as boolean) {"),
  one('G90', 'I245', '옆에 두기가 새 저장소로 안 감', ['test/aside.unit.ts'], 'start/aside.ts', "now: old === undefined ? next : Number(old)", "now: from"),
  one('G91', 'I246', '노드가 거절한 뒤 회로 키를 안 봄 (끝없이 "다시 만들어 보세요")', SAY, S, "said.advice.code === 'node-refused' ? await keysChanged(ofContract(given, own), press.contractAddress, circuits) : undefined", "undefined as Error | undefined"),
  one('G92', 'I247', 'Rejected로 온 잔액 부족을 사람의 거절로 읽음', SAY, L, "case 'Rejected': return wordsOf(x) ?? 'no';", "case 'Rejected': return 'no';"),
  one('G93', 'I247', 'InternalError의 말을 안 읽음', SAY, L, "default: return x && wordsOf(x);", "default: return undefined;"),
  // I270-I274: two devices that are apart, a file that requests went ahead of, the first reads
  one('J19', 'I187', "단계의 답에 'behind'가 없음", ['test/backup-two.unit.ts 4 the envelope with a step'], 'start/steps.ts', ", ...(r.backup ? { backup: r.backup } : {})", ""),
  one('G94', 'I270', '답하지 않는 저장소가 고른 파일의 쓰기도 붙잡음 (누를 때마다 지갑을 묻고 멈춤)', ['test/backup-two.unit.ts I270'], B, "${LOCK}:${at}", "${LOCK}:auto"),
  one('G95', 'I271', '백업 버튼으로 이 기기의 것을 고르지 못함 (막다른 길)', SIDES, B, "const chosen = side !== null && apart", "const chosen = side === 'backup' && apart"),
  one('G96', 'I271', '다른 계약의 요청이 안 끝났는데 고른 것을 반만 함', SIDES, B, "if (chosen && !held) {", "if (chosen) {"),
  one('G97', 'I271', '상대의 걸음을 지나온 것을 두 걸음부터 갈라졌다고 함', VERDICTS, 'portable/relation.ts', "  if (through(b, d)) return 'newer'; if (through(d, b)) return 'older';\n", ""),
  { id: 'G98', rule: 'I271', name: '같은 요청을 저마다 끝낸 두 기기를 갈라졌다고 함', tests: SIDES, patches: [{ file: M, from: " || oneStep(d, b)) return 'same';", to: ") return 'same';" }, { file: M, from: "on === 'diverged' && data && addsNothing(d, b)", to: 'false' }] }, // (either of the two is enough: I445)
  one('G99', 'I271', '이 기기가 멈춘 요청이 제 백업으로 "가고 있는 요청"이 되어 돌아옴', SIDES, B, "stopped: (id) => own_ && !!stopped?.includes(id), ", ""),
  one('G100', 'I271', '고르지 않은 쪽을 따로 두지 않음', SIDES, 'start/sides.ts', "if (x !== undefined && x !== null) await d.aside(at, id, x, v?.shape ?? 0);", "void x;"),
  one('G101', 'I272', '상대의 요청이 들어갔는데 이 기기가 새것이라고 함', SIDES, 'start/sides.ts', "outcome === 'pending' ? 'open' : 'landed'", "outcome === 'pending' ? 'open' : 'gone'"),
  one('G102', 'I273', '요청이 앞서간 파일로 복구하고도 다음 요청을 말없이 보냄', ['test/gap.unit.ts'], B, "await askOnce(gap, ", "if (false as boolean) await askOnce(gap, "),
  one('G103', 'I273', '언제 만든 백업인지 말하지 않음', ['test/gap.unit.ts'], B, "notes: [...(gap ? ['madeAt' as const] : []), ", "notes: ["),
  one('G104', 'I274', '시작할 때 읽을 때마다 새로 기다림 (30초)', ['test/first-read.unit.ts'], 'start/first-read.ts', "const left = o.ms - used - (open ? performance.now() - from : 0);", "const left = o.ms;"),
  one('G105', 'I274', '열린 뒤에도 "기다리고 있어요" 줄이 남음', ['test/first-read.unit.ts'], S, " else over(); }", " }"),
  one('G110', 'I270', '자리가 없는데 뒤에서 쓴 파일이 "백업 없이"를 지움 (지갑을 묻고 멈춤)', ['test/backup-two.unit.ts I248 without'], B, "...(c.confirmed && c.place ? ['without' as const] : [])), holds: b.holds", "...(c.confirmed ? ['without' as const] : [])), holds: b.holds"),
  one('G107', 'I273', '답하지 않은 기기가 만든 백업이 물음을 잃음 (다음 기기에서 말없이 두 번)', ['test/gap.unit.ts'], B, "...(k?.gap ? { gap: k.gap } : {}) };", "};"),
  one('G108', 'I273', '저장소에 있는 것이 이미 다 여기 있는데도 물음', ['test/gap.unit.ts'], B, "...(brings || known_ ? ['gap' as const] : [])", "...(brings ? ['gap' as const] : [])"),
  one('G109', 'I273', '복구한 파일 뒤로 몇 번 바뀌었는지 모르면서 숫자를 말함', ['test/gap.unit.ts'], B, "!holds[k].some((y) => y.startsWith('#'))) ? undefined :", "false as boolean) ? undefined :"),
  // I300-I306 (docs/fixes/g-start.md)
  one('G300', 'I300', '시작이 다시 보낸 요청의 블록을 기다림 (20초)', ['test/first-read.unit.ts'], S, "settleEvery({ wait: false })", "settleEvery()"),
  one('G301', 'I300', '다시 보낸 요청을 15초 뒤에야 다시 봄', ['test/first-read.unit.ts'], G, "Math.min(r.retryAfterMs ?? offlineMs, offlineMs / 5) : r.retryAfterMs", "r.retryAfterMs ?? offlineMs : r.retryAfterMs"),
  one('G302', 'I300', '넘기기 직전의 계정 확인에 시작의 한도가 없음', ['test/first-read.unit.ts'], S, "when === 'hand-over' ? reads.ask(() => asked(when)) : asked(when)", "asked(when)"),
  one('G303', 'I301', '답하지 않는 망에서 참여가 30초를 기다림', ['test/first-read.unit.ts'], S, "reads.silent() ? 2_000 : t.startMs ?? 10_000); }", "30_000); }"),
  one('G304', 'I302', '앱이 세션을 받기 전에 끊긴 요청의 끝을 말함 (recovered와 두 번)', ['test/node.unit.ts'], S, "if (early) { early.push(extra); return; }", ""),
  one('G305', 'I303', '결제가 끝나는 시각을 기기 시계로 셈', ['test/transfer.unit.ts'], 'start/transfer.ts', "minutes: minutesOf(r) }", "minutes: Math.max(1, Math.ceil((Date.parse(r.settlesAfter ?? '') - Date.now()) / 60_000)) }"),
  one('G306', 'I304', '소금 기록이 깨지면 다시 만들지 않음 (시작할 때마다 실패)', ['test/damage.unit.ts browser metadata'], V, "unfound = true; try", "try"),
  one('G307', 'I304', 'vault의 머리 기록이 깨지면 사본을 보지 않음', ['test/damage.unit.ts browser cg~vault'], V, ".catch((e) => ofCopy<VaultHeader>(ROW.header, e, null).then((is) => { torn = true; return is; }))", ""),
  one('G308', 'I304', '혼자 사라진 상태를 앱이 지운 것으로 셈', ['test/damage.unit.ts browser voter'], V, "if (out && h === ABSENT && opts.copies && !looked.has(slot.key)) {", "if (false as boolean) {"),
  one('G309', 'I304', '혼자 사라진 기록을 처음부터 없던 것으로 봄', ['test/damage.unit.ts browser cg~r~backup'], V, "if (at < n || (at === n && (cur !== null || is === null))) {", "if (at <= n) {"),
  one('G310', 'I305', 'LevelDB의 파일이 깨져도 사본에서 채우지 않음', ['test/damage.unit.ts node CURRENT'], 'start/node.ts', " mended(folder); }", " }"),
  one('G311', 'I305', '사본의 소금이 깨지면 다른 비밀번호라고 말함', ['test/damage.unit.ts node copies/salt'], 'start/node.ts', "if (!level.broken && await level.opens(password)) {", "if (false as boolean) {"),
  one('G312', 'I305', '쓰는 중인 폴더를 깨진 것으로 보고 옮김', ['test/damage.unit.ts node both'], 'start/damage.ts', "...(broken(e) ? { broken: e } : {}), opens", "broken: e, opens"),
  one('G313', 'I305', '서버에게 "이 페이지를 새로 고치세요"라고 말함', ['test/damage.unit.ts node both'], 'start/node.ts', ".catch((e) => { throw here(e); })", ""),
  one('G314', 'I305', '서버에게 "다른 탭을 닫고 확인을 누르세요"라고 말함', ['test/damage.unit.ts node journal'], S, "(asides.how?.entry ?? SAY.entryGone)[lang]", "SAY.entryGone[lang]"),
  one('G315', 'I306', '다른 탭이 끝낸 요청을 60초 뒤에야 앎', ['test/tabs.unit.ts'], G, "const deaf = journal.onRemoved?.(now);", "const deaf = undefined as (() => void) | undefined;"),
  one('G316', 'I306', '다른 탭이 끝낸 배포를 60초 뒤에야 앎', ['test/tabs.unit.ts'], 'start/again.ts', "...(inner.onRemoved ? { onRemoved: (fn: () => void) => inner.onRemoved!(fn) } : {}),", ""),
  one('G317', 'I300', '확인하는 중인 단계를 "세 개 중 하나를 마쳤어요, 다시 누르세요"와 나란히 "다시 보내지 마세요"로 말함', ['test/steps.unit.ts'], 'start/steps.ts', "(outcome === 'pending' || (outcome === 'dropped' && r.sendAgain)) && ids", "outcome === 'dropped' && r.sendAgain && ids"),
  // I320-I325 (docs/fixes/j-race.md): two situations on top of each other
  { id: 'G320', rule: 'I320', name: '다시 누른 배포가 봉투에 있는지를 기록의 이름으로만 봄 (거절된 옛 거래가 실림)', tests: RACE('I320'), note: 'I321도 같이 뺌 (하나만으로도 막혀요)', patches: [{ file: B, from: "(!entry || (at.came ? b.open.includes(entry.id) : Object.hasOwn(b.going, entry.id))) /*", to: "true /*" }, { file: E, from: "(e.refused ? [refusedOnly(e)] : isDeploymentState", to: "(isDeploymentState" }] },
  one('G321', 'I320', '봉투에 실을 때 지금 가는 거래인지 안 봄', RACE('I320'), B, " && (g.txIds ?? []).every((x) => e.txIds?.includes(x))) { going.delete", ") { going.delete"),
  one('G322', 'I320', '멈춘 배포를 "가지 않은 것"으로 적어 거절된 거래까지 잊음', RACE('I320'), B, "if (!entry || at.came || (at.deploy && await notGone(entry.id))) return;", "if (!entry || at.came) return;"),
  one('G323', 'I320', '다시 가다 멈춘 배포를 봉투가 계속 간다고 함', RACE('I320'), D, "      if (on) await d.notGone?.(on).catch(() => {});\n", ""),
  one('G324', 'I321', '거절된 요청을 다음 상태로 파일에 있다고 침 (다시 누른 것이 있는 줄 앎)', RACE('I321'), E, "(e.refused ? [refusedOnly(e)] : isDeploymentState", "(isDeploymentState"),
  one('G325', 'I321', '복구한 기기가 거절된 요청의 다음 상태를 백업에 있다고 셈', RACE('I321'), B, "...(r.carriedHash && !r.refusedOnly ? [r.carriedHash] : [])", "...(r.carriedHash ? [r.carriedHash] : [])"),
  one('G326', 'I322', '앱이 아직 못 들은 답의 표시를 다음 누름이 치움 (화면이 죽으면 아무도 모름)', RACE('I322'), G, "log.knew(s.id, past.pressed!))) { await clearMark", "true)) { await clearMark"),
  one('G327', 'I322', '누르는 사이에 알린 것을 그 누름에 말하지 않음 (표시가 이미 치워짐)', RACE('I322'), G, "    if (holdUntold) { // I322: it was told", "    if (false as boolean) { // I322: it was told"),
  one('G328', 'I322', '다른 탭이 방금 알린 것을 안 봄', RACE('I322'), 'src/told.ts', "((await store?.read()) ?? [])", "((await store?.read(), null as readonly ToldRow[] | null) ?? [])"),
  one('G329', 'I322', '키 교체: 누르는 사이에 알린 교체를 안 봄 (두 번 바꿈)', RACE('I322'), A, "if (since.length) return its(...since.map((e) => e.nextHash));", "void since;"),
  one('G330', 'I322', '배포: 누르는 사이에 알린 배포를 안 봄 (둘이 생김)', RACE('I322'), D, "if (since) return doneAt(since.contractAddress, sameAsked(since, asked) === false);", "void since;"),
  one('G331', 'I322', '누른 때를 누름이 기다린 뒤에 잼', RACE('I322'), S, "{ pressed = at; try { return f(...args); }", "{ pressed = told.press(); void at; try { return f(...args); }"),
  one('G332', 'I322', '알린 때를 못 적었는데 표시를 치움', RACE('I322'), G, "catch (err) { return { journal: 'kept', note: `; that it was told could not", "catch (err) { if (false as boolean) return { journal: 'kept', note: `; that it was told could not"),
  one('G333', 'I323', '끝난 키의 표지를 갈라진 상태로 봄 (빈 기기가 백업을 못 받음)', RACE('I323'), B, "&& d.isNote(r.target?.privateStateId ?? '')) out", "&& d.isNote('')) out"),
  one('G334', 'I323', '앱의 상태를 지운 백업도 묻지 않고 받음', RACE('I323'), S, "    isNote: (id) => id.startsWith(NEXT_KEY),", "    isNote: () => true,"),
  one('G335', 'I324', 'recover()가 못 읽은 것을 그대로 던짐', RACE('I324'), S, ".catch((error) => { failed(error); return []; }) };", ".catch((error) => { failed(error); throw error; }) };"),
  one('G336', 'I324', '못 읽은 것을 말하지 않음', RACE('I324'), S, ".catch((error) => { failed(error); return []; }) };", ".catch(() => { void failed; return []; }) };"),
  one('G337', 'I325', '일지가 안 받으면 제 요청도 못 그만둠 (끝없이 "한 번 더")', RACE('I325'), G, "catch (err) { if (!mine) throw err; }\n      if (mine)", "catch (err) { throw err; }\n      if (mine)"),
  one('G338', 'I325', '일지를 못 읽으면 제 요청도 못 그만둠', RACE('I325'), G, "catch (err) { if (!mine) throw err; halted.add(mine); return null; }", "catch (err) { void mine; throw err; }"),
  one('G339', 'I325', '그만둔 것을 일지에만 물음 (일지가 안 받은 그만둠 뒤에 나감)', ['test/cancel.unit.ts', ...RACE('I325')], G, "if (halted.has(e) || (s?.id === e.id && s.cancelled))", "if ((void halted, s?.id === e.id && s.cancelled))"),
  one('G340', 'I325', '넘긴 뒤에도 일지 없이 그만뒀다고 함', ['test/cancel.unit.ts', ...RACE('I325')], G, "if (patch.phase === 'submitting') built(e);", "void patch;"),
  one('G350', 'I327', '마지막 물음에 남은 한도만 줌 ("망에 닿지 않아요"가 거짓)', ['test/first-read.unit.ts'], S, "reads.silent() ? 2_000 : t.startMs ?? 10_000); }", "Math.max(1, Math.min(end - performance.now(), t.startMs ?? 10_000))); }"),
  one('G351', 'I327', '이 기기가 일한 시간도 망의 침묵으로 셈', ['test/first-read.unit.ts'], 'start/first-read.ts', "if (!open++) { from = performance.now();", "if (!open++) { from ||= performance.now(); used = performance.now() - from;"),
  one('G352', 'I327', '멈춰 있던 탭이 깨자마자 답이 없었다고 함', ['test/start.unit.ts'], 'start/soon.ts', "if (late) t =", "if (false as boolean) t ="),
  one('G353', 'I327', '보지도 않은 망을 끊겼다고 함', ['test/first-read.unit.ts'], 'start/advice.ts', "d.reason !== 'not-looked-at' && (d.fault === undefined ||", "((d.fault as unknown) !== 0 ||"),
  one('G354', 'I328', '이어받은 것을 "아무것도 바뀌지 않았어요"라고 함', ['test/backup-two.unit.ts'], 'start/backup.ts', "s.what = from.device === (await read())?.device ? 'sameKept' : 'sameTaken';", ";"),
  one('G355', 'I329', '맞지 않는 인자를 "다시 눌러 보세요"로 말함', ['test/sdk-errors.unit.ts'], 'start/sdk-errors.ts', "/^type error: |: expected \\d+ arguments? /", "/^never$/"),
  // two lanes put together (docs/fixes/l-merge.md)
  one('G356', 'I162', '봉투에 담고 나간 요청을 "아직 백업에 없어요"라고 함', ['test/slow.unit.ts'], B, "=> has(k.auto, e);", "=> (e.privateStateId === '' ? has(k.auto, e) : asRefused(k.auto, e) && !k.auto?.[lockKeyOf(e.key)]?.includes(e.nextHash!));"),
  one('G357', 'I322', '"확인"한 때를 다 적은 때로 셈 (바로 뒤의 새 누름을 "이미 됐어요"라고 함)', RACE('I322'), G, "log.told(e.id, said);", "log.told(e.id); void said;"),
  one('G358', 'I322', '제 페이지가 적는 중인 "확인"을 배포가 안 기다림', RACE('I322'), D, "await Promise.all(oks); let before", "let before"),
  one('G359', 'B1', '멈춘 페이지가 창의 알림을 계속 들음', ['test/race.unit.ts listens'], B, "clearTimeout(later); page.removeEventListener?.('online', again_);", "clearTimeout(later);"),
  one('G360', 'I163', '손으로 복구한 뒤 저장소에 다른 기기가 있을 수 있다는 것을 잊음 (두 기기가 한 상태에서 보냄)', TWO2, B, "!!stock && !!d.first && 'maybe' } : {})", "false } : {})"),
  one('G361', 'I163', '다른 기기가 있을 수 있는 저장소를 묻지 않음', TWO2, B, "(k.place === 'store' || near(k)) ? ['store' as const]", "(k.place === 'store' || isThere(k)) ? ['store' as const]"),
  one('G362', 'I198', '파일로 온 기기가 원래 기기에게 이어 간다고 알리지 않음', TWO2, B, "if (!stock || !k?.code || !near(k) ||", "if (!stock || !k?.code || !isThere(k) ||"),
  one('G363', 'I163', '다른 기기의 것이던 봉투를 이 기기의 것으로 셈 ("백업이 사라졌어요"로 막힘)', ['test/backup-two.unit.ts 1 taken'], B, "isThere(c) && (!c.other || c.other === 'folder') ? true", "isThere(c) && c.other !== 'gone' ? true"),
  one('G364', 'I322', '키 교체: 앱이 누를 때마다 새 키를 주면, 아무도 못 들은 교체를 다른 요청으로 봄 (두 번 바꿈)', RACE('I322'), A, "if (before.is === 'replaced' && !knows(address, before.hash, pressed)) {", "if (before.is === 'replaced' && !knows(address, before.hash, pressed) && (spec.signingKey === undefined || H(spec.signingKey) === before.hash)) {"),
  one('G365', 'I322', '키 교체: 준 키를 안 쓰고도 썼다고 답함', ['test/authority.unit.ts'], A, "hashes.includes(H(spec.signingKey)) ? yes() : other()", "hashes.length ? yes() : other()"),
  // I352-I360: what is said to a person is so, and the way on it gives does no harm
  one('G380', 'I352', '다른 탭 때문에 멈춘 누름이 처음 누른 때를 잊음 (다시 누르면 한 번 더 감)', SAYS('I352'), OT, "pressed = wishes.get(id) ?? d.told.press()", "pressed = d.told.press()"),
  one('G381', 'I352', '다른 탭에서 들어갔는데도 "다시 눌러 주세요"라고 함', SAYS('I352'), OT, "if (!over()) o.tell(e, e && o.same(e),", "if (!over()) o.tell(undefined, undefined,"),
  one('G382', 'I352', '한 페이지에서 두 번 누르면 다시 누르라고 함', SAYS('I352'), S, "if (at.here && of.request.text !== null) { said.advice", "if (false) { said.advice"),
  one('G383', 'I352', '알림을 듣고 "확인"을 눌렀는데 다음 누름을 새 요청으로 안 봄', SAYS('I352'), OT, "async () => { wishes.delete(o.id); }", "async () => {}"),
  one('G384', 'I354', '첫 데이터를 저장하고 실패한 참여가 저장했다고 말하지 않음', SAYS('I354: joinAsNew'), S, "return j.ok || !made ? j : {", "return true ? j : {"),
  { id: 'G385', rule: 'I354', name: '참여 실패의 문장이 다시 "비공개 데이터는 바뀌지 않았어요"라고 함', tests: SAYS('I354: joinAsNew'), patches: [{ file: AD, from: "잃은 데이터는 없으니 잠시 뒤 다시 해 주세요.", to: "비공개 데이터는 바뀌지 않았으니 잠시 뒤 다시 해 주세요." }, { file: AD, from: "Could not connect to the contract. No data was lost;", to: "Could not connect to the contract. Your private data did not change;" }] },
  one('G386', 'I355', '반쯤 복구한 뒤 못 읽은 것을 "아무것도 바꾸지 않았어요"로 끝냄', SAYS('I355'), B, "(newer.ok ? came(newer) : newer.report || newer.error === undefined || !came(r))", "(!newer.ok || came(newer))"),
  one('G387', 'I356', '앱이 지운 데이터를 되돌리는 "확인"을 안 줌', SAYS('I356'), RM, "(await vault.keptState(address, id)) !== null ? 'app' : null;", "null;"),
  one('G388', 'I356', '"확인"이 계약의 서명 키는 안 되돌림', SAYS('I356'), RM, "  await keyBack(vault, address); return vault", "  return vault"),
  one('G389', 'I356', '지운 데이터를 백업 복구가 안 되돌림 (이 기기가 더 새것이라고 함)', SAYS('I356'), RM, "  for (const r of its) if (await vault.putBack(r.target!.contractAddress, r.target!.privateStateId!, true)) put.add(r.key!); else take(r);\n", ""),
  one('G390', 'I356', '지운 뒤에 만든 백업에 데이터가 없다고 말하지 않음', SAYS('I356'), RM, ").length > 0 && (wanted.length ? wanted : its).every(no);", ").length < 0;"),
  one('G391', 'I357', '지나간 소식을 시계로만 가림', SAYS('I357'), S, "(x.before ? !x.before.includes(r.entry.id) : r.entry.createdAt > x.r.entry!.createdAt)", "(r.entry.createdAt > x.r.entry!.createdAt)"),
  one('G392', 'I357', '소식의 차례를 시계로만 정함', SAYS('I357'), S, "if (j > i) { out.splice(j + 1, 0, x); out.splice(i, 1); }", ""),
  one('G393', 'I358', '새로 참여하는 표시를 데이터보다 늦게 남김', SAYS('I358'), S, "await backups.startingAnew(spec.contractAddress, spec.privateStateId, initialPrivateState); ", ""),
  one('G394', 'I359', '끝까지 못 읽은 파일을 손상됐다고 함', SAYS('I359'), B, "catch (error) { return { unread: error }; }", "catch { return null; }"),
  one('G395', 'I359', '256 MB가 넘는 제 백업을 백업이 아니라고 함', SAYS('I359'), B, "if (typeof f?.text !== 'function' || typeof f.slice !== 'function') return null;", "if (typeof f?.text !== 'function' || typeof f.slice !== 'function' || (f.size ?? 0) > 256 * 1024 * 1024) return null;"),
  one('G396', 'I360', '문서의 비밀 레시피가 앞 요청의 비밀을 덮음', ['test/recipes.unit.ts secret-in-a-call'], 'docs/START-DETAILS.md', "bids: { ...s.bids, [String(sealed)]: next }", "bids: { [String(sealed)]: next }"),
  // I362-I366: what the stories of test/stress/chaos.ts found around a press (docs/fixes/p-press.md)
  one('G397', 'I362', '사람이 끝낸 충돌을 적지 않아, 그 전에 시작한 같은 누름이 한 번 더 감', ['test/race.unit.ts I362'], G, "log.told(e.id, knew); await log.keep(action === 'drop' ? { ...e, unsaved: true } : e);", "void knew;"),
  one('G398', 'I363', '거절됐다던 앞 요청을 기다리지 않고 patchState를 저장함', ['test/given.unit.ts I363'], G, "      await before.or(settled());\n", ""),
  one('G399', 'I364', '포기했던 단계의 호출이 백업으로 돌아왔는데 그 단계로 안 봄', ['test/together.unit.ts 6'], 'start/steps.ts', "for (const g of (x as Run).going) over.delete(g.id);", "void 0;"),
  one('RD1', 'I391', '포기했던 단계의 거래를 단계 기록에서만 듣고는 다시 보지 않음', ['test/stepsdone.unit.ts I391'], 'start/steps.ts', "(x as Run).going) over.delete(g.id);", "(x as Run).going) if (x.privateStateId !== undefined) over.delete(g.id);"),
  one('RD2', 'I392', '같은 다른 요청이 들어간 것을 단계가 모두 됐다고 말함', ['test/stepsdone.unit.ts I392'], 'start/steps.ts', "{ status: 'not-sent', sendAgain: true,", "{ sendAgain: true, status: 'already-done',"),
  one('RD3', 'I393', '두 기기의 같은 patchState를 서로 다른 걸음으로 적음', ['test/whole.unit.ts I393'], G, "keep: true, by: patchStep(was, stateHash(next)) }", "keep: true }"),
  one('RD4', 'I394', '들어올 수 없게 된 단계 때문에 갈라졌다고 물음', ['test/stepsdone.unit.ts I394'], 'start/steps.ts', "if (!ok(g) && !await never(g)) return false;", "if (!ok(g)) return false;"),
  one('RD5', 'I394', '아직 들어올 수 있는 단계를 끝난 것으로 봄', ['test/stepsdone.unit.ts I394'], 'start/steps.ts', "return !found && !pruned && time.getTime() > g.ttl + d.ttlMarginMs;", "return !found && !pruned && time.getTime() > 0;"),
  one('RD6', 'I372', '끝난 단계의 표시를 앱을 열 때 치우지 않음', ['test/stepsdone.unit.ts I372'], 'start/steps.ts', "await marks(run); if (run.told", "if (run.told"),
  one('G400', 'I365', '기기 시계가 늦은 것을 안 봄', ['test/wallet-late.unit.ts'], 'src/core/time.ts', "return x >= 60_000 ? x : 0;", "return x * 0 || 0;"),
  one('G401', 'I366', '장부가 거래 목록보다 앞선 때 바로 "다른 기기에서 했다"고 함', ['test/once.unit.ts'], 'start/once.ts', "!(Date.parse(r.chainTime ?? '') >= read)", "read < 0"),
  one('SF1', 'I395', '이 기기의 요청을 다 확인하지 못했는데 "다른 기기에서 했다면"이라고 함', ['test/once.unit.ts'], 'start/once.ts', "return !!r && notIt(r, read); })", "return true || (!!r && notIt(r, read)); })"),
  one('SF2', 'I396', '적지 못해 멈춘 요청의 줄이 지갑이 거절했다고 말함', ['test/steps.unit.ts'], AD, "saying(show('wallet-refused', c), 'refusedOrStopped', c)", "show('wallet-refused', c)"),
  one('TF1', 'I398', '보내기 전에 멈춘 단계를 다음 봉투가 보냈을 수도 있다고 말함', ['test/parted.unit.ts I398'], S, "await run?.stopped().catch(", "await Promise.resolve().catch("),
  one('TF2', 'I398', '페이지가 죽기 전에 안 간 단계를 봉투에 남겨 둠', ['test/parted.unit.ts I398'], 'start/steps.ts', "if (still !== was) was = await save(address, still);", "was = still;"),
  one('TF3', 'I399', '두 기기가 모두 아는 단계 때문에 갈라졌다고 물음', ['test/parted.unit.ts I399'], 'start/steps.ts', "all.going.some((x) => x.id === g.id && ", "all.going.some((x) => x.id === '' && "),
  one('TF4', 'I400', '두 기기가 만든 같은 단계를 둘 다 보냄', ['test/parted.unit.ts I400'], 'start/steps.ts', "if (both.length > 1) return stop(", "if (both.length > 9) return stop("),
  one('TF5', 'I401', '이 기기가 지나온 요청을 백업에만 있다고 봄', ['test/parted.unit.ts I401'], 'start/sides.ts', "!r.passedHashes?.includes(h) && ", ""),
  one('UF1', 'I404', '두 기기가 저마다 만든 결제를 두고 어느 쪽을 쓸지 물음', ['test/parted.unit.ts I404'], 'start/backup.ts', " || await d.both({ contractAddress: r.target!.contractAddress, privateStateId: id! }, s.device, s.backup, report.rows.some((x) => x.verdict === 'busy'))", ""),
  one('UF2', 'I404', '다른 기기의 결제가 들어올 수 있는데 이 기기의 것을 보냄', ['test/parted.unit.ts I404'], 'start/transfer.ts', "if (was?.also?.length) return no(", "if (was?.also?.length && false) return no("),
  one('UF3', 'I399', '결제가 끝난 것을 본 쪽이 가는 중이던 기록을 다 가졌다고 보지 않음', ['test/parted.unit.ts the other device saw'], 'start/transfer.ts', "sents(part).some((g) => g.txIds.includes(all.done!))", "false"),
  one('UF4', 'I403', '앞선 다른 요청이 들어갔다는 말을 이번 요청의 것처럼 함', ['test/say.unit.ts 6'], 'start/advice.ts', "e.settled.sameRequest === false ? saying(show('double-landing', c), 'twiceOther', c)", "false ? saying(show('double-landing', c), 'twiceOther', c)"),
  one('VF1', 'I405', '노드가 뒤 사본을 거절하면 앞 사본도 못 들어간다고 보고 새 거래를 만듦', ['test/noderefused.unit.ts I405', 'test/taken.unit.ts'], 'src/core/types.ts', "e.refusedBy === 'node' && !e.resent", "e.refusedBy === 'node'"),
  one('VF2', 'I406', '손으로 받은 파일 하나가 저장소를 대신하는 자리가 됨', ['test/strict.unit.ts I406'], 'start/backup.ts', '...(d.first && !stock && !c.place ?', '...(d.first && !c.place ?'),
  one('VJ1', 'I411', '제 것을 거둬들인 기기에게도 어느 쪽을 쓸지 물음', ['test/parted.unit.ts I411'], M, "data && r0 === 'diverged' ? further(d, b) : null", "data && false ? further(d, b) : null"),
  one('VJ2', 'I411', '값을 바꾸지 않은 요청을 아무 일도 없던 것으로 봄', ['test/parted.unit.ts I411'], 'portable/relation.ts', "l.every((v) => v.n <= from || v.n > to || v.written)", "true"),
  one('VJ3', 'I412', '앱의 판만 올린 것을 이 기기가 한 일로 봄', ['test/parted.unit.ts I412'], 'portable/relation.ts', "while (l[i]?.converted) i++;", ""),
  one('VJ4', 'I413', '옆으로 옮긴 뒤 들어간 요청의 걸음에 제 id를 안 적음', ['test/parted.unit.ts I413'], S, "return of.length > 1 ? null : of[0]?.id ??", "return"),
  one('XF1', 'I424', '백업에 실려 온 배포가 누르지 않아도 스스로 나감', ['test/stress.back.unit.ts I424'], M, '(txTtl ? {} : { carriedTx: bytes })', '(txTtl ? {} : { tx: bytes })'),
  // I428-I432: a lock or a wait whose other side has ended, is another program by now, or never answers
  one('AL1', 'I428', '맥·윈도에서 끝난 워커를 끝났다고 보지 않음 (잠금이 프로세스가 끝날 때까지 남음)', ['test/lockend.unit.ts I428'], 'src/lock/owner.ts', "return o.pid === process.pid && fileGone(own[1]);", "return false;"),
  one('AL2', 'I428', '한 프로세스의 두 스레드를 시작 시각이 1ms 달라서 남으로 봄 (열린 데이터베이스를 또 열어 봄)', ['test/lockend.unit.ts I428'], 'start/filelocks.ts', "sameStart(w.start, owner.start!)", "w.start === owner.start"),
  one('AL3', 'I429', '다른 프로그램이 받은 pid의 잠금을 끝까지 기다림', ['test/lockend.unit.ts I429'], 'src/journal/file.ts', "return !surelyAlive(r) && unwritten(seen, r.at, this.holdStaleMs) && this.watched(seen);", "return false;"),
  one('AL4', 'I429', '오래된 잠금을 지켜보지 않고 깸 (함께 잠들었다 깬 주인이 쓰는 중일 수 있음)', ['test/lockend.unit.ts I429'], 'src/journal/file.ts', " && this.watched(seen);", ";"),
  one('AL5', 'I430', '확인 파일이 없으면 아무 비밀번호나 받음', ['test/lockend.unit.ts I430'], 'start/files.ts', "if (no) throw notOurs(no);", ""),
  one('AL6', 'I430', '빈 폴더를 먼저 온 비밀번호로 잠금', ['test/lockend.unit.ts I430'], 'start/files.ts', "if (no) throw notOurs(no);", "if (no) throw notOurs(no); await mark(seals);"),
  one('AL7', 'I431', '백업을 준비하는 다른 프로세스를 끝없이 기다림', ['test/lockend.unit.ts I431'], 'start/node.ts', "if (performance.now() > end) return { kind: 'show'", "if (false) return { kind: 'show'"),
  one('AL8', 'I432', '답 없는 데이터베이스를 끝없이 기다림', ['test/lockend.unit.ts I432'], 'src/core/opening.ts', "if (++n < STEPS) return step();", "if (++n) return step();"),
  one('AL10', 'I432', '비공개 상태의 데이터베이스를 끝없이 기다림', ['test/lockend.unit.ts I432'], 'vault/vault.ts', "k === 'open' && level.type === 'browser-level' ? open :", "k === 'open' && false ? open :"),
  one('AL11', 'I432', '답 없는 저장소를 비밀번호 형식마다 다시 기다림', ['test/lockend.unit.ts I432'], 'vault/vault.ts', "catch (e) { if (shut || e === EMPTY) throw e; unfound = true;", "catch (e) { if (e === EMPTY) throw e; unfound = true;"),
  one('AL12', 'I432', '예전 저장소를 찾을 때 이름 목록을 끝없이 기다림', ['test/lockend.unit.ts I432'], 'start/older.ts', "return inTime(all.then((l) => l.map((x) => x.name ?? ''), () => null), 'list', () => {});", "return all.then((l) => l.map((x) => x.name ?? ''), () => null);"),
  one('AL9', 'I430', '깨진 소금을 잠금 밖에서 치움', ['test/lockend.unit.ts I430'], 'start/node.ts', "    for (const x of ['journal', 'deploys', 'payments']) freshSalt(at(x)); // (in here: one that waited must not take away the salt the one before it has just drawn)\n  });\n", "  });\n  for (const x of ['journal', 'deploys', 'payments']) freshSalt(at(x));\n"),
  one('ZD1', 'I424', '실려 온 요청을 눌렀을 때 새 누름이 거치는 관문을 거치지 않음', ['test/stress.back.unit.ts I424'], S, 'beforeCarried: (e: JournalEntry, press?: string) => backups.hold(e, {', 'beforeCarried: async (e: JournalEntry, press?: string) => void ({'),
  one('ZD2', 'I425', '만든 기기가 그만둔 요청을 계속 누르라고 함', ['test/stress.back.unit.ts I425'], B, 'if (whole && later && !inIt.has(e.id)) {', 'if (false) {'),
  one('ZD3', 'I426', '심판이 앱이 바꾼 값 때문에 들어오지 못하는 요청을 모름', ['test/found.unit.ts F48'], 'test/stress/sides.ts', '|| only(t))', '|| false)'),
  one('ZD4', 'I427', '누름이 준비만 한 값을 이 기기의 것으로 셈', ['test/parted.unit.ts I427'], M, "on === 'diverged' && data && addsNothing(d, b)", 'false'),
  // I445-I447
  one('FF1', 'I445', '두 기기가 저마다 저장한 같은 요청을 번호가 다르다고 다른 것으로 봄', ['test/parted.unit.ts I445'], 'portable/relation.ts', "v.n > from && its.includes(v.step)", "false && its.includes(v.step)"),
  one('FF2', 'I445', '그 요청 앞에 이 기기가 따로 한 일을 안 봄', ['test/parted.unit.ts I445'], 'portable/relation.ts', "return allIn({ ...x,", "return true || allIn({ ...x,"),
  one('FF3', 'I445', '데이터가 같고 다음 요청이 실려 오면 어느 쪽인지 물음', ['test/parted.unit.ts I445'], M, "on === 'diverged' && data && addsNothing(d, b)", "false"),
  one('FF4', 'I445', '한 번 한 요청을 두 번 들어갔을 수 있다고 말함', ['test/parted.unit.ts I445'], M, " && !addsNothing(d, b) && !addsNothing(b, d)", ""),
  one('FF5', 'I446', '값을 되돌린 요청을 앱이 거둬들인 것으로 봄', ['test/parted.unit.ts I446'], 'portable/relation.ts', "written: (hash === 'absent' && !kind) ||", "written: true ||"),
  // I470-I474 (docs/fixes/g4.md)
  one('GF1', 'I470', '기다리는 배포를 다른 배포의 누름으로 보냄', ['test/deploy-same.unit.ts'], 'start/deploy.ts', "if (known ?? await sameAgain(", "if (true || await sameAgain("),
  one('GF2', 'I470', '지문이 없는 예전 기록이면 견주지 않고 같다고 봄', ['test/deploy-same.unit.ts no fingerprint'], 'start/deploy.ts', "if (known ?? await sameAgain(", "if (known ?? true ?? await sameAgain("),
  one('GF3', 'I470', '백업에 배포의 지문을 싣지 않음', ['test/deploy-same.unit.ts I470 backup'], E, "...(req === undefined ? {} : { asked: req })", "...{}"),
  one('GF4', 'I470', '열쇠가 다른 배포를 같은 것으로 봄', ['test/deploy-same.unit.ts'], 'start/deploy.ts', "s.signingKey ?? null, s.version ?? 0]", "null, s.version ?? 0]"),
  one('GF5', 'I471', '일부만 들어간 결제를 처음 들은 누름에 "확인"이 없음', ['test/buttons.unit.ts I471 pay'], 'start/transfer.ts', "return no(adviceForPaymentError(e, ctx), error, undefined, settledOf(e));", "return no(adviceForPaymentError(e, ctx), error);"),
  one('GF6', 'I471', '그 결제를 다시 누른 답에 "확인"이 없음', ['test/buttons.unit.ts I471 pay'], 'start/transfer.ts', "nothing was sent`), undefined, before);", "nothing was sent`));"),
  one('GF7', 'I471', '일부만 들어간 배포를 처음 들은 누름에 "확인"이 없음', ['test/buttons.unit.ts I471 deploy'], 'start/deploy.ts', ", ...ending(settledOf(error)) };", " };"),
  one('GF8', 'I472', '요청이 지운 상태를 앱이 지운 것으로 셈', ['test/parted.unit.ts I472'], 'portable/relation.ts', "(hash === 'absent' && !kind) ||", "hash === 'absent' ||"),
  one('GF9', 'I472', '상태를 지운 요청을 그 걸음의 주인으로 못 알아봄', ['test/parted.unit.ts I472'], S, "const want = hash === 'absent' ? stateHash(null) : hash", "const want = hash"),
  one('GF10', 'I473', 'resolve()가 쓴 값을 앱이 쓴 것으로 적음', ['test/parted.unit.ts I473'], S, "by = guard.decided(key, want); if (by !== undefined) return by;", "by = undefined;"),
  one('GF11', 'I474', '값이 바뀐 채 들어간 요청의 줄에 거래 번호가 없음', ['test/buttons.unit.ts I474'], S, "(r.outcome === 'stored' || r.outcome === 'conflict' || r.reason === 'double-landing')", "r.outcome === 'stored'"),
  one('FF6', 'I447', '상대의 지점으로 돌아간 기기가 떠난 자리에 아직 서 있다고 봄', ['test/vault.unit.ts'], V, "after(d, appStep(h, 'back')), past, generation: Math.max(d.generation, point.generation) + 1", "after(d, appStep(h, 'back'))"),
  // I433-I437
  one('BF1', 'I433', '못 쓴 폴더에 빈 파일을 남겨 둠', ['test/folder.unit.ts I433'], 'start/autofile.ts', "if (fresh) try {", "if (false as boolean) try {"),
  one('BF2', 'I433', '전에 있던 빈 파일까지 치움', ['test/folder.unit.ts I433'], 'start/autofile.ts', "if (fresh) try {", "try {"),
  one('BF3', 'I434', '한 줄이 깨지면 environment()가 던짐', ['test/vault.unit.ts'], 'vault/vault.ts', "if (!isDamaged(x)) throw x; return null; }); /* I434", "throw x; }); /* I434"),
  one('BF4', 'I435', '답을 주기 전에, 아직 쓰는 동안 알린 것으로 셈: 호출', ['test/race.unit.ts I435: call'], S, "return fn(pressed); }); tells = result;", "return fn(pressed); }); tells = result; telling.add(clears(result));"),
  one('BF5', 'I435', '답을 주기 전에, 아직 쓰는 동안 알린 것으로 셈: 배포', ['test/race.unit.ts I435: deploy'], S, "const d = gave = await deploys.deploy(spec, at.pressed, w), r", "const d = gave = await deploys.deploy(spec, at.pressed, w), _told = deploys.said(d), r"),
  one('BF6', 'I436', '사람이 "확인"으로 끝낸 요청을 백업에만 있는 것으로 봄', ['test/parted.unit.ts I436'], S, "if (hash !== undefined) await backups.decided(hash)", "if (false as boolean) await backups.decided(hash!)"),
  one('BF7', 'I437', '심판: 한 값 위에 둘이 들어간 것을 갈라진 것으로 안 봄', ['test/parted.unit.ts I437'], 'test/stress/sides.ts', "held = two ? [] : next.filter(", "held = false ? [] : next.filter("),
  one('FA1', 'I440', '기다림의 끝을 지나서도 답 없는 인덱서를 10초씩 기다림', ['test/waitend.unit.ts'], G, "const next = await lookFor(e, end - performance.now()); silent", "const next = await look(e); silent"),
  one('FA2', 'I440', '답이 없던 기다림 뒤에 또 물음: "보내지 않았어요, 연결이 안 돼요"', ['test/waitend.unit.ts'], G, "throw await stillOpen(past, next) ?? err;", "throw err;"),
  one('FA3', 'I440', '답이 없는 것을 "체인에 없음"으로 읽음', ['test/waitend.unit.ts'], G, "?? { ok: false, why: 'no answer from the chain before the wait ended' };\n  const lookIn", "?? { ok: true, answer: { time: new Date(8.64e15), network: e.network, origin: { hash: e.origin }, found: null }, network: e.network } as any;\n  const lookIn"),
  one('FA4', 'I440', '기다린 누름 뒤의 원장 읽기에 처음부터 10초를 줌', ['test/waitend.unit.ts'], 'start/once.ts', ": Math.max(d.guard().until?.(error) ?? Infinity, performance.now() + 1_000)", ": Infinity"),
  one('FA5', 'I441', '열쇠 교체의 마지막 읽기가 기다림의 끝을 넘김', ['test/waitend.unit.ts'], A, "last = await settle(address, until);", "last = await settle(address);"),
  one('GB1', 'I460', '요금을 내는 서버가 보냈을 수 있는데 "보내지 않았어요"라고 함', ['test/balance.unit.ts the server sent'], G, "mayBalanceSend(providers.walletProvider) ? handToPayer : undefined", "mayBalanceSend(providers.walletProvider) ? undefined : undefined"),
  one('GB2', 'I460', '시작 길이 아무 balanceTx나 보내지 않는 것으로 봄', ['test/balance.unit.ts the page dies'], S, "walletTurn, onlyBalances: paid,", "walletTurn, onlyBalances: true,"),
  one('GB3', 'I460', '낼 돈이 모자란다는 답을 "보냈을 수도 있음"으로 읽음', ['test/balance.unit.ts a plain no'], G, "? new NotSentError(String((e as Error)?.message ?? e), { cause: e }) : e);", "? e : e);"),
  one('GB4', 'I460', '배포: 서버에 맡긴 뒤에야 적음', ['test/balance.unit.ts deploy()'], D, "const walletProvider = d.onlyBalances ? p.walletProvider : overlay(", "const walletProvider = true ? p.walletProvider : overlay("),
  one('GB5', 'I460', '열쇠 교체: 새 열쇠를 적기 전에 서버에 맡김', ['test/balance.unit.ts replaceAuthority()'], A, "if (!d.onlyBalances) await goes(a[0]);", ""),
  one('GB6', 'I460', '돌아온 거래의 바이트를 적지 않아 다시 보낼 수 없음', ['test/balance.unit.ts what comes back'], G, "if (how !== 'unpaid' && typeof sdk!.txBytes", "if (!how && typeof sdk!.txBytes"),
  one('GB7', 'I460', '지갑 연결도 보냈을 수 있다고 보아 끊긴 창 뒤에 못 누름', ['test/balance.unit.ts the wallet connector'], S, "balanceUnsealedTransaction === 'function' || !may", "balanceUnsealedTransaction === 'nothing' || !may"),
  one('GB8', 'I460', '채워져 돌아온 뒤 거절된 요청이 그 사이 들어갔는지 다시 안 물음', ['test/balance.unit.ts a request that was refused'], G, "const open = await recheckAside(aside, held_,", "const open = paid ? [] : await recheckAside(aside, held_,"),
  one('GB9', 'I460', '배포: 채워져 돌아온 뒤 비켜 둔 배포를 다시 안 물음', ['test/balance.unit.ts a request that was refused'], G, "          await own?.();\n", "          void own;\n"),
  one('GB10', 'I460', '채워져 돌아온 뒤에 멈춘 것을 "보내지 않았어요"라고 함', ['test/balance.unit.ts a request that was refused'], G, "} catch (err) { throw Object.assign(new Error(`call-guard: the transaction came back paid", "} catch (err) { throw new NotSentError(why(err)); throw Object.assign(new Error(`call-guard: the transaction came back paid"),
  one('GB11', 'I460', '내는 쪽이 늦춘 유효 시간을 안 읽음', ['test/balance.unit.ts whoever pays gives'], G, "new Date(Math.max(info.ttl, was, how", "new Date(Math.max(was || info.ttl, how"),
  one('GB12', 'I460', '누름이 끝난 뒤에 온 또렷한 거절을 안 씀', ['test/balance.unit.ts the person says no after'], G, "(!a.ok && a.payer && !cur.tx ?", "(!a.ok && a.payer && !cur.tx && (false as boolean) ?"),
  one('GB13', 'I460', '표시 없는 지갑의 개발자에게 onlyBalances를 말하지 않음', ['test/balance.unit.ts an answer that is no clear no'], S, "if (!paid) sayMaySend();", ""),
  // I515, I516 (docs/fixes/l1.md)
  one('LA1', 'I515', '장부를 읽은 때에 여유가 없음', ['test/once.unit.ts'], G, "chainAt: () => Date.parse(onChain.at())", "chainAt: () => Date.parse(onChain.at()) - 12_000"),
  one('LA2', 'I516', '체인에서 찾은 제 요청을 계속 다른 기기의 것이라고 함', ['test/once.unit.ts'], S, "if (r.outcome === 'stored' || r.outcome === 'conflict') once.landed(r.entry?.id);", ""),
  // I480, I521-I525 (docs/fixes/m1.md), I530-I532 (docs/fixes/n1.md)
  one('MA1', 'I480', 'join({ signingKey })로 준 키를 버리고 됐다고 함', ['test/signingkey.unit.ts'], S, "if (spec.signingKey !== undefined) await keepGiven(", "if (spec.signingKey === undefined) await keepGiven("),
  one('MA2', 'I480', '계약이 받는 키를 앱이 준 옛 키로 덮어씀', ['test/signingkey.unit.ts'], A, "if (!keys.includes(its!)) { if (!ours) sayNotStored(address, given); return; }", ""),
  one('MA3', 'I480, I524', '덮은 키를 남기지 않음', ['test/signingkey.unit.ts', 'test/authority.unit.ts I524'], A, "const v = of.forApp();", "const v = of;"),
  one('MA4', 'I521', '여럿이 관리하는 계약의 키를 바꾸러 감', ['test/authority.unit.ts I521'], A, "if (n.keys.length !== 1 || n.threshold !== 1) throw new SharedError(n);", ""),
  one('MA5', 'I521', '서명이 둘 필요한 것을 안 봄', ['test/authority.unit.ts I521: a contract'], A, "|| n.threshold !== 1)", ")"),
  one('MA6', 'I522', '본 것과 다른 번째로 서명한 거래를 보냄', ['test/authority.unit.ts I522'], A, "if (alone(its).counter !== now.counter) { raced = true; throw why('the contract was changed while this was made, or an indexer is behind; not sent'); } count = its.counter;", "alone(its); count = now.counter;"),
  one('MA7', 'I522', 'midnight-js가 읽은 것을 안 봄', ['test/authority.unit.ts I522: midnight-js'], A, "read(await nowOf(x)); return x;", "return x;"),
  one('MA11', 'I522', '그 사이에 앞의 누름이 들어간 것을 안 봄', ['test/authority.unit.ts I522: the block'], A, "if (!given && raced && !over)", "if (false)"),
  one('MA8', 'I523', '치우는 기록이 본 그대로인지 안 봄', ['test/authority.unit.ts I523'], A, "if (w === null || H(w) !== H(next)) throw OTHER;", ""),
  one('MA9', 'I525', '내는 쪽이 늘린 유효 시간을 키의 기록에 안 적음', ['test/balance.unit.ts I525'], A, "ttl: Math.max(info.ttl ?? 0, w.ttl), txIds", "ttl: w.ttl, txIds"),
  one('MA12', 'I530', '계약이 둘 다 안 받거나 물을 곳이 없으면 준 키로 덮음', ['test/signingkey.unit.ts I530'], A, "if (!keys.includes(its!)) { if (!ours) sayNotStored(address, given); return; }", "if (ours && !keys.includes(its!)) return;"),
  one('MA13', 'I530', '준 키를 저장하지 않고 말하지 않음', ['test/signingkey.unit.ts I530'], A, "if (!ours) sayNotStored(address, given); return;", "return;"),
  one('MA14', 'I531', '유효 시간이 지난 새 키를 지움', ['test/balance.unit.ts I531'], A, "({ ...x, stays: true })", "({ ...x, stays: false })"),
  one('MA15', 'I531', '말한 것을 또 말함', ['test/balance.unit.ts I531'], A, "for (const x of stay) now[at(address, x.id)] = H(x.next);", ""),
  one('MA16', 'I531', '횟수가 지난 새 키를 안 지움', ['test/balance.unit.ts I531: a note'], A, "[...mine.filter(passed), ...done", "[...done"),
  one('MA17', 'I532', '말한 키 때문에 못 읽는 체인을 또 말함', ['test/balance.unit.ts I532'], A, "(s.is === 'offline' && s.quiet)", "false"),
  one('MA18', 'I532', '말한 거래를 다시 찾음', ['test/balance.unit.ts I531: a note'], A, "had && H(had) !== told ? had : undefined;", "had;"),
  one('MA19', 'I532', '끝났다고 말한 뒤에 돌아온 거래를 보냄', ['test/balance.unit.ts I525'], A, "if (!isNext(w) || H(w) === told) throw gone;", "if (!isNext(w)) throw gone;"),
  one('MA10', 'I525', '키의 기록이 없어진 거래를 보냄', ['test/balance.unit.ts I525'], A, "if (e === gone || more) throw e;", "if (more && e !== gone) throw e;"),
  // I510 (docs/fixes/k1.md)
  one('KA1', 'I510', '내는 쪽이 유효 시간을 줄이면 바이트를 안 적음', ['test/balance.unit.ts I510: cut off'], G, "if (how !== 'unpaid' && typeof sdk!.txBytes", "if (how !== 'unpaid' && info.ttl >= was && typeof sdk!.txBytes"),
  one('KA2', 'I510', '줄어든 유효 시간을 안 적음', ['test/balance.unit.ts I510: cut off'], G, "{ tx, ...(info.ttl < was ? {", "{ tx, ...(info.ttl < was && (false as boolean) ? {"),
  one('KA3', 'I510', '바이트의 시간이 지난 뒤에도 보냄', ['test/balance.unit.ts I510: past'], G, "time.getTime() < bytesUntil(e)) || !held()) return null;", "time.getTime() < Date.parse(e.ttl!)) || !held()) return null;"),
  one('KA4', 'I510', '바이트의 시간이 지났는데 다시 누르면 이어 간다고 함', ['test/balance.unit.ts I510: the wallet says no'], G, "!(e.txTtl && time && time.getTime() >= bytesUntil(e))", "!(e.txTtl && time && (false as boolean))"),
  // I500-I507 (docs/fixes/j1.md)
  one('JA1', 'I500', '알린 요청을 못 치우면 아무도 못 들었다고 다시 말함', ['test/told.unit.ts'], G, "for (const id of past.stays ?? []) toldHere.add(id);", ""),
  one('JA2', 'I500', '알렸는데 못 치운 항목에 표시를 안 남김', ['test/told.unit.ts'], G, "&& !lost && rm.journal === 'kept') await update(", "&& !lost && rm.journal === 'kept' && (false as boolean)) await update("),
  one('JA3', 'I500', '확인을 누른 요청을 못 치우면 다시 말함', ['test/told.unit.ts'], G, "      if (rm && rm.journal !== 'removed') toldHere.add(e.id); // I500\n", ""),
  one('JA4', 'I500', '두 번째에도 못 치우면 들은 사람의 누름을 멈춤', ['test/told.unit.ts'], G, "if (isUntoldMark(other) && toldOf(other) && log.knew(", "if ((false as boolean) && log.knew("),
  one('JA5', 'I501', '거절된 지우기가 간직한 앞 값을 버림', COPIES, V, "had = asks ? await", "had = keep ? await"),
  one('JA6', 'I502', '줄에서 그만둔 것을 보냈는지 모른다고 함', ['test/wallet-window.unit.ts'], L, "e instanceof TurnOverError && gaveUp ? new TurnCancelledError() : e", "e instanceof TurnOverError ? new Error('ended') : e"),
  one('JA7', 'I503', '장부를 읽은 때를 기기 시계로 적음', ['test/once.unit.ts'], 'start/once.ts', "d.guard().chainAt?.() ?? Date.now()", "Date.now()"),
  one('JA8', 'I504', '지갑이 늦으면 노드에 5초를 새로 줌', ['test/wallet-window.unit.ts'], 'start/nodesays.ts', "ms: Math.max(0, end - performance.now())", "ms: NODE_MS"),
  one('JA9', 'I505', '거절된 때를 기기 시계로만 적음', ['test/settling.unit.ts', 'test/race.unit.ts I505'], 'src/core/time.ts', "new Date(Math.max(clock.wall(), reached() + FINAL_MS))", "new Date(clock.wall())"),
  one('JA10', 'I505', '블록이 보이기까지의 나이를 안 셈', ['test/settling.unit.ts'], 'src/core/time.ts', "reached() + FINAL_MS", "reached() - FINAL_MS"),
  one('JA11', 'I506', '호출을 적고도 아무것도 안 썼다고 함', VERDICTS, M, "x.row.carriedEntry === 'written' ? 'the calls", "(false as boolean) ? 'the calls"),
  one('JA12', 'I507', '정리를 못 하면 복구 보고를 잃음', VERDICTS, M, "    try { return await g.reconcile(); }\n    catch (err) {", "    try { return await g.reconcile(); }\n    catch (err) { if (rows.length) throw err;"),
  one('GW1', 'I440', '제 거래를 기다린 끝의 읽기에 1초가 아니라 7.5초를 줌', ['test/waitend.unit.ts'], G, "const c: Look = await lookFor(e, end - performance.now());", "const c: Look = await lookFor(e, end - performance.now() + REST_MS);"),
  one('GW2', 'I440', '기다림이 끝난 뒤 묻는 것마다 1초를 따로 줌', ['test/waitend.unit.ts'], G, "lookFor(e, past.until - performance.now(), 0)", "lookFor(e, past.until - performance.now())"),
  one('GS1', 'I461', '새로 만든 네트워크를 "연결이 안 돼요"라고 말함', ['test/stepsdone.unit.ts I461'], 'start/steps.ts', "await vault.checkNetwork(); // (I461", "try { await vault.checkNetwork(); } catch { left.add('offline'); continue; } // (I461"),
  one('GS2', 'I442', '이 기기의 기록을 못 읽은 것을 "연결이 안 돼요"라고 말함', ['test/stepsdone.unit.ts I442'], 'start/steps.ts', "{ left.add('unread'); continue; }", "{ left.add('offline'); continue; }"),
  one('GM1', 'I462', '몇 분을 가는 요청이 아니라 설정에서 셈', ['test/version.unit.ts I462'], 'start/sides.ts', "if (!sent.length) return o.usual;", "return o.usual;"),
  one('GM2', 'I462', '체인의 시계가 아니라 기기의 시계로 셈', ['test/version.unit.ts I462'], 'start/sides.ts', "(Number.isFinite(now) ? now : Date.now())", "Date.now()"),
  one('GM3', 'I462', '체인이 답하지 않는데 더 짧은 시간을 약속함', ['test/version.unit.ts I462'], 'start/sides.ts', ": Math.max(o.usual, left);", ": left;"),
  one('XF2', 'I416', '만들어졌는데 오류가 온 임시 파일을 치우지 않음', ['test/io.unit.ts'], 'src/lock/lockfile.ts', "catch (err) { quiet(tmp); throw err; } // (I416", "catch (err) { throw err; } // (I416"),
  one('XF3', 'I417', '준비하는 동안 끈 백업을 준비됐다거나 저장소가 답하지 않는다고 말함', ['test/strict.unit.ts'], B, "if (then && !then.other && !then.place) return off;", ""),
  one('XF4', 'I418', '제 것을 거둬들인 기기에게도 백업에 실린 요청을 두고 어느 쪽인지 물음', ['test/parted.unit.ts I418'], M, "r1 === 'older' && nothingSince(d, b)", "false"),
  one('XF5', 'I419', '이 기기의 일지에도 있는 비켜 둔 요청을 백업에만 있다고 봄', VERDICTS, M, "|| besideOn(pend, slot.key)?.some((x) => x.id === e.id))", ")"),
  one('BB1', 'I690', '파일을 기다리는 키 교체에 멈출 줄이 없음', ['test/byhand.unit.ts'], A, "rowIn(d.timing.stallMs ?? 60_000, true);", ''),
  one('BB2', 'I690', '파일을 기다리는 키 교체를 증명을 기다린다고 말함', ['test/byhand.unit.ts'], S, "held ? backups.waitsAtHand() : undefined", 'undefined'),
  one('BB3', 'I691', '그만둔 요청이 파일을 계속 기다림', ['test/byhand.unit.ts'], S, "else backups.letGo(pressIn(e.entry));", ''),
  one('BB4', 'I691', '그만둔 키 교체가 파일을 계속 기다림', ['test/byhand.unit.ts'], A, "if (over) d.letGo?.(press);", ''),
  one('BB5', 'I691', '그만둔 결제가 어느 것인지 모름', ['test/byhand.unit.ts'], 'start/transfer.ts', "await d.hold?.(address, pressIn(e));", "await d.hold?.(address, '');"),
  one('BB6', 'I691', '이미 그만둔 요청의 파일을 달라고 함', ['test/byhand.unit.ts'], B, "if (quit.has(id)) return 'no';", ''),
  one('GB14', 'I855', '그만둔 것을 누름이 아니라 요청으로 기억해서 다시 눌러도 안 감', ['test/byhand.unit.ts'], 'start/waits.ts', "=> `${e.id} ${e.createdAt}`;", "=> e.id;"),
  one('GB15', 'I855', '심판이 아무도 달라고 하지 않은 파일 때문에 끝난 것을 모름', ['test/found.unit.ts F855'], 'start/waits.ts', "=> `${e.id} ${e.createdAt}`;", "=> e.id;"),
  one('GB16', 'I856', '백업에 담겨 온 배포를 그만뒀는데 파일을 저장하면 나감', ['test/byhand.unit.ts'], D, "const w = sendsOn.get(e.id), press", "const w = undefined as Waits | undefined, press"),
  one('GB17', 'I856', '그만둔 배포가 파일을 계속 기다림', ['test/byhand.unit.ts'], D, "catch (error) { d.letGo?.(press); throw error; }", "catch (error) { throw error; }"),
  one('GB18', 'I856', '이미 지갑에 넘긴 배포에 "보내지 않기"가 남음', ['test/byhand.unit.ts'], D, "await w.or(held); w.take(); }", "await w.or(held); }"),
  one('GB19', 'I857', '스스로 치운 파일의 쪽지를 나중에 지움', ['test/node.files.unit.ts'], 'start/files.ts', "wrote?.drop(dir, name); /* I857: first, or a cut between the two leaves the word of a file that this device took away itself */ try { rmSync(f, { force: true }); syncDir(dir); }", "try { rmSync(f, { force: true }); syncDir(dir); wrote?.drop(dir, name); }"),
  one('GB20', 'I857', '쓰다 만 쪽지를 백업이 있던 것으로 봄', ['test/node.files.unit.ts'], 'start/files.ts', ".filter((x) => NOTE.test(x))", ""),
  one('GB21', 'I857', '못 치운 파일의 쪽지가 없음', ['test/node.files.unit.ts'], 'start/files.ts', "if (existsSync(f)) wrote?.add(dir, name); throw e;", "throw e;"),
  one('GB22', 'I857', '브라우저: 스스로 치운 파일의 쪽지를 나중에 지움', ['test/autofile.unit.ts'], 'start/autofile.ts', "await note(name, false); /* I857: first, as in Node */ await h.removeEntry(name).catch(async (e) => { if (gone(e)) return; await note(name, true); throw e; });", "await h.removeEntry(name).catch(async (e) => { if (gone(e)) return; throw e; }); await note(name, false);"),
  ...([['HA1', '첫 시작에 자리가 비어 있던 새 기계가 다음 시작에서 백업을 다시 안 봄', ' || await isNew()) {', ') {'], ['HA2', '제 데이터가 있어도 새 기계로 봄', ' || (await vault.held()).length) return false; const { entries, unreadable } = await vault.list(); if (entries.length || unreadable.length) return false;', ') return false;'],
    ['HA3', '안 나간 요청의 기록이 있어도 새 기계로 봄', '.every((l) => !l || !(l.entries.length + l.unreadable.length))', '.every(() => true)'], ['HA4', '다시 볼 때 처음 상태로 돌리지 않음', 'if (await isNew()) await vault.record<Notes>', 'if (false) await vault.record<Notes>'],
    ['HA5', '참여와 첫 요청 전에는 다시 안 봄', 'if (performance.now() - looked > 1_000 && await isNew())', 'if (false)'], ['HA6', '시작한 바로 뒤에 한 번 더 봄', 'performance.now() - looked > 1_000 && ', '']] as const).map(([id, name, from, to]) => one(id, 'I860', name, ['test/node.unit.ts I860'], 'start/node.ts', from, to)),
  one('HC1', 'I870', '다시 보내기 전의 쓰기가 실패했는데 항목을 다시 안 읽고 kept라고 함', ['test/takeback.unit.ts'], G, "    if (r?.fault) { const k = await readBack(other);", "    if (false) { const k = await readBack(other);"),
  one('HC2', 'I871', '이 기기로 계속한 뒤에도 앞의 물음이 남음', ['test/folder.unit.ts I871'], B, "=> { toldParted = null; const k = c.heard", "=> { const k = c.heard"),
  one('HC3', 'I871', '파일로 들은 물음은 폴더에 계속 써도 남음', ['test/folder.unit.ts I871'], B, " else if (toldParted || k?.heard?.some(isParted)) await keep(decided);", ""),
  one('HC4', 'I871', '프로그램이 앞 실행에서 들은 물음이 남음', ['test/node-calls.unit.ts I871'], B, "const k = c.heard?.some(isParted) ? { ...c, heard: c.heard.filter((x) => !isParted(x)) } : c;", "const k = c;"),
  one('IC1', 'I885', '결과가 저장됐는데 항목이 남은 순간의 파일을 한 세대 많게 셈', ['test/held.model.ts', 'test/folder.unit.ts I885'], E, "(e?.nextHash && !savedBy(point, e.id) ? 1 : 0)", "(e?.nextHash ? 1 : 0)"),
  one('IC2', 'I885', '값이 같으면 이미 저장된 것으로 봄 (값을 그대로 두는 요청이 가려짐)', ['test/held.model.ts'], E, "!savedBy(point, e.id) ? 1", "e.nextHash !== point.stateHash ? 1"),
  one('IC3', 'I885', '폴더의 파일에 다 있는지 볼 때는 여전히 한 세대 많게 셈', ['test/folder.unit.ts I885'], B, "(savedBy({ stateHash: x.hash, by: x.by }, e.id) ? 0 : 1)", "1"),
  one('IC4', 'I886', '이 기기에서 끝난 요청을 제 파일에서 다시 가져옴', ['test/held.model.ts', 'test/folder.unit.ts I886'], M, "if (entry && savedBy(d, entry.id)) entry = undefined;", ""),
  one('IC9', 'I886', '들어갔다는 표시만 남은 요청을 제 파일에서 다시 가져옴', ['test/held.model.ts', 'test/folder.unit.ts I886'], M, "(!open.has(slot.key) || open.get(slot.key)?.landed !== undefined)", "!open.has(slot.key)"),
  one('IC5', 'I886', '값이 같기만 하면 이 기기가 모르는 요청도 버림', ['test/held.model.ts'], M, "if (entry && savedBy(d, entry.id)) entry", "if (entry) entry"),
  one('IC6', 'I886', '거둬졌던 쪽의 단계까지 끝난 요청으로 봄', ['test/held.model.ts'], 'portable/format.ts', "=> stepHere(m) === stepOf(m.stateHash, id);", "=> [stepHere(m), ...((m as { past?: string[] }).past ?? [])].some((x) => x?.endsWith(` ${id}`));"),
  one('IC7', 'I887', '거절됐다던 요청이 들어간 것을, 표시가 먼저 치워지면 그냥 끊긴 요청으로 말함', ['test/told.unit.ts'], G, "throw e.refused ? new RefusedCallLandedError(e, x) : heldBack(e, x);", "throw heldBack(e, x);"),
  one('IC8', 'I887', '그 결과의 까닭이 항목과 다름', ['test/told.unit.ts'], G, "reason: e.refused ? 'refused-landed' : 'landed-untold', journal: 'removed'", "reason: 'landed-untold', journal: 'removed'"),
  one('BB7', 'I692', '심판이 기다리던 요청이 폴더로 옮긴 것을 모름', ['test/found.unit.ts F690'], 'test/stress/world.ts', "b.how === 'window') box.byHand = false;", "b.how === 'window') void 0;"),
  one('BB8', 'I692', '심판이 이어받은 기기가 폴더로 옮긴 것을 모름', ['test/found.unit.ts F691'], 'test/stress/story.ts', "if (tab.box.who.place === 'folder') tab.box.byHand = false; /* I692", "/* I692"),
  one('BB9', 'I692', '심판이 손 파일을 폴더의 백업으로 셈', ['test/found.unit.ts I692'], 'test/stress/story.ts', "?? [...tab.box.paper.files.values()]; const { codes } = who", "?? [...tab.box.paper.files.values(), ...who.files.map((y) => y.text)]; const { codes } = who"),
  one('YF1', 'I421', '같은 단계를 저마다 만든 두 기기에게 어느 쪽인지 물음', ['test/parted.unit.ts I421'], S, "privateStateId === STEPS && !held && steps.both(", "false && steps.both("),
  one('YF2', 'I422', '심판이 나간 적 없는 단계를 두고 물은 까닭을 모름', ['test/found.unit.ts F45'], 'test/stress/sides.ts', "left.length && left.every(still)", "false && left.every(still)"),
  one('YF3', 'I421', '이 기기의 요청이 복구를 붙들고 있는데도 상대의 호출을 담음', ['test/parted.unit.ts the store took'], S, "STEPS && !held && steps", "STEPS && steps"),
  one('BD2', 'I721', 'START가 다시 연 페이지에서 확인 중인데 버튼을 켜 둠', ['test/docs.run.unit.ts'], 'docs/START.md', "checking = cg.recovered.some((r) => r.advice.kind === 'auto');", ""),
  one('BD3', 'I721', '끊긴 배포를 확인하는 중인데 첫 onChange가 확인 중인 것이 없다고 함', ['test/reopened.unit.ts deploy'], S, "now.deploys = open.filter((r) => deploys.mine(r)); }", "}"),
  one('BD4', 'I722', '오류로 끝난 프로그램이 받은 결과를 들은 것으로 침 (두 번 보냄)', ['test/exits.unit.ts call, fails'], 'start/files.ts', "x.held || code === 0", "true"),
  one('BD5', 'I722', '멈췄다는 답을 듣고 오류로 끝난 프로그램이 영영 멈춤', ['test/exits.unit.ts call, fails'], 'start/files.ts', "x.held || code === 0", "code === 0"),
  one('BD6', 'I722', '끝난 프로세스가 적은 것을 호출이 안 봄', ['test/exits.unit.ts call, exit'], S, "toldLog: told, ...(env.toldBefore ? { toldBefore: env.toldBefore } : {}), beforeState", "toldLog: told, beforeState"),
  one('BD7', 'I722', '끝난 프로세스가 적은 것을 배포가 안 봄', ['test/exits.unit.ts deploy, exit'], S, "telling, told, ...(env.toldBefore ? { toldBefore: env.toldBefore } : {}), during", "telling, told, during"),
  // I760, I761
  one('CD1', 'I760', '새 기계가 못 읽는 파일 때문에 시작마다 멈춤', ['test/turns.unit.ts I760'], B, "&& !itself /* (I760: nobody", "/* (I760: nobody"),
  one('CD2', 'I760', '못 읽는 파일이 있는 채로 첫 요청이 말없이 나감', ['test/turns.unit.ts I760'], B, "(there.unread && !itself ? { noted", "(there.unread ? { noted"),
  one('CD3', 'I760', '떠난 기기의 백업에서 새 기계가 못 시작함', ['test/turns.unit.ts I760'], B, "if (goesOn) goesOn('left'); /* (the first request stops for that one too: `gap`) */ else {", "{"),
  one('CD4', 'I760', '못 읽는 파일을 시작할 때 말하지 않음', ['test/turns.unit.ts I760'], 'start/node.ts', "const x = await odd(); if (x.length)", "const x = await odd(); if (false)"),
  one('CD5', 'I761', '프로그램의 요청이 줄을 서지 않음', ['test/turns.unit.ts I761'], S, "const line = env.program ?", "const line = (undefined as any) ?"),
  one('CD6', 'I761', '돌려보낸 요청을 다시 불러도 된다고 말하지 않음', ['test/turns.unit.ts I761'], S, "if (line && !at.here && !error.sameRequest) said.sendAgain = true;", ""),
  one('CD7', 'I761', '단계가 끝으로 적히기 전에 차례를 넘김', ['test/turns.unit.ts I761'], 'start/steps.ts', "`steps ${address}`); } catch", "`steps ${address}`); leave(); leave = () => {}; } catch"),
  one('CD8', 'I761', '줄에 서 있던 요청을 물음의 답으로 침', ['test/turns.unit.ts I761'], B, "if (at.since === undefined || when < at.since) answered.add(x);", "answered.add(x);"),
  one('CD9', 'I761', '닫힌 뒤에도 줄에 서 있던 요청이 나감', ['test/turns.unit.ts I761'], 'start/turns.ts', "if (d.closed()) {", "if (false) {"),
  one('CD10', 'I761', '같은 요청이 자리를 함께 쓰지 않음', ['test/turns.unit.ts I761'], 'start/turns.ts', "let me = line.find((x) => x.id === id);", "let me = line.find((x) => false);"),
  one('CD11', 'I761', '아직 모르는 앞 요청 뒤의 다른 요청을 다시 불러도 된다고 말하지 않음', ['test/turns.unit.ts I761'], S, "error.settled?.sameRequest === false) said.sendAgain = true;", "error.settled?.sameRequest === false) said.sendAgain = false;"),
  // I810-I812 (docs/fixes/e1.md)
  { id: 'EA1', rule: 'I810', name: '차례를 기다리기 전에 본 것으로 단계를 부름', tests: ['test/turns.unit.ts I810'], patches: [{ file: 'start/steps.ts', from: "let leave = () => {}; if (d.turn &&", to: "const early = await stand(address, run).catch(() => null); let leave = () => {}; if (d.turn &&" }, { file: 'start/steps.ts', from: "try { s = await stand(address, run); } catch (error) { return no(", to: "try { s = early ?? await stand(address, run); } catch (error) { return no(" }] },
  one('EA2', 'I810', '다른 탭이 끝낸 단계의 호출을 한 번 더 만듦 (두 번 보냄)', ['test/steps.same.unit.ts'], 'start/steps.ts', "if (!es.some((x) => about(x, g)) && !await never(g)) throw", "if (false) throw"),
  one('EA3', 'I811', '다른 탭이 확인하는 중인 결제를 안 갔다고 함', ['test/says.unit.ts I811: pay'], 'start/transfer.ts', "if (left) return null;", ""),
  one('EA4', 'I811', '다른 탭이 확인하는 중인 키 교체를 끝났다고 함', ['test/says.unit.ts I811: key'], S, "else if ((await there.open()).length) {", "else if (false) {"),
  one('EA5', 'I812', '심판이 열린 채로 온 요청도 끝난 뒤의 것으로 봄', ['test/situations.node.unit.ts n.restore.t-both'], 'test/situations.more.unit.ts', "rows.some((y) => y.verdict === 'newer') && !rows.some((y) => y.verdict === 'carried')", "true"),
  one('EA6', 'I812', '백업으로 온 요청이 들어갔는데 다시 누르면 또 나감 (두 번 보냄)', ['test/situations.node.unit.ts n.restore.t-both'], S, "holdUntold: true, tellLater", "holdUntold: false, tellLater"),
  // I820, I821 (docs/fixes/e2.md)
  one('EB1', 'I820', '닫은 세션에서 부른 요청이 몇 번을 다시 불러도 안 나감', ['test/turns.unit.ts I820'], 'start/turns.ts', "if (!waited) return leave;", ""),
  one('EB2', 'I821', '저장소에 백업을 넣은 것을 "백업됐어요"라고 함', ['test/start.backup.ts'], 'start/advice.ts', "앱의 저장소에 지금 데이터의 백업은 넣었어요.", "지금 데이터는 앱의 저장소에 백업됐어요."),
  one('EB3', 'I821', '프로그램에게 데이터가 백업됐다고 함 (영어)', ['test/start.backup.ts'], 'start/program.ts', "A backup of the data as it is now is in the store.", "The data as it is now is backed up in the store."),
  one('YF4', 'I423', '심판이 백업에 맞는 열쇠가 있는데도 없다고 봄', ['test/found.unit.ts F46'], 'test/stress/sides.ts', "at.toLowerCase()) === key) return true", "at.toLowerCase()) === key) return false"),
  // I750-I752 (docs/fixes/c3.md)
  one('CJ1', 'I750', '처음 보는 값을 가져오고 색인에 안 올림', ['test/copies.unit.ts I750'], 'vault/vault.ts', "const slots = [...has, ...its.filter((x) => !has.some((y) => y.key === x.key))]", "const slots = [...has]"),
  one('CJ2', 'I750', '처음 보는 서명 키를 가져오고 색인에 안 올림', ['test/copies.unit.ts I750'], 'vault/vault.ts', "[...new Set([...(await readIndex()).signing, ...await importedInto(o, (p, x) => p.importSigningKeys(d, x))])]", "[...(await readIndex()).signing]"),
  one('CJ3', 'I750', '값을 쓴 뒤에야 색인에 올림 (도중에 끊기면 아무도 모름)', ['test/copies.unit.ts I750'], 'vault/vault.ts', "{ await slot.index(); await wrote(slot.metaRow); }", "{ await wrote(slot.metaRow); }"),
  one('CJ4', 'I751', '실려 온 호출을 상대 기기의 시계로 찾음', ['test/since.unit.ts I751 call'], 'portable/import.ts', "...(isSince(e.since) ? { since: e.since } : {}) /* I751", "/* I751"),
  one('CJ5', 'I751', '비공개 상태 없는 단계를 누를 때 상대 기기의 시계로 찾음', ['test/since.unit.ts I751 gone journal'], 'start/steps.ts', "...(isSince(e.since) ? { since: e.since } : {}) /* I751 */, ", ""),
  one('CJ6', 'I751', '결제의 기록에 높이를 안 적음 (두 번 냄)', ['test/since.unit.ts I751 pay', 'test/found.unit.ts F751'], 'start/transfer.ts', "...facts.get(f)!, ...(isSince(entry.since) ? { since: entry.since } : {})", "...facts.get(f)!"),
  one('CJ7', 'I751', '실려 온 결제의 높이를 안 넘김 (두 번 냄)', ['test/since.unit.ts I751 pay'], 'start/transfer.ts', "createdAt: p.at, ...(isSince(since) ? { since } : {}) });", "createdAt: p.at });"),
  one('CJ8', 'I751', '두 기기가 낸 결제에서 상대의 것을 상대의 시계로 찾음', ['test/since.unit.ts I751 a payment'], 'start/transfer.ts', "...(isSince(x.since) ? { since: x.since } : {}), createdAt", "createdAt"),
  one('CJ9', 'I751', '키 교체를 높이가 아니라 시계로 적음', ['test/since.unit.ts I751 key'], A, "height ?? new Date()", "new Date()"),
  one('CJA', 'I751', '받은 높이를 일지에 안 적음', ['test/since.unit.ts I751 guard.open'], G, "phase === 'submitted' && spec.since !== undefined ? { since: spec.since } : ", ""),
  one('CJB', 'I751', '두 기기의 배포를 합칠 때 늦은 쪽부터 찾음', ['test/since.unit.ts I751 one deployment'], 'portable/import.ts', "return Math.min(x, y);", "return Math.max(x, y);"),
  one('CJC', 'I752', '지우라고 한 뒤에도 치워 둔 값이 남음', ['test/recipes.unit.ts erase'], S, "await closing.forget(spec.contractAddress, spec.privateStateId);", ""),
  { id: 'CJD', rule: 'I752', name: '지우는 코드가 치워 둔 값을 안 지움', tests: ['test/recipes.unit.ts erase'], patches: ['docs/START-DETAILS.md', 'docs/START-DETAILS.en.md'].map((file) => ({ file, from: "  await cg.forgetPutAside({ contractAddress, privateStateId });", to: "" })) },
  // I700-I703
  one('BT1', 'I700', '백업을 읽는 동안 다른 탭이 쓴 단계의 기록을 두고 물음', ['test/parted.unit.ts I700'], 'start/steps.ts', "put = fits(p); return put ? merge(p, b!) : p!; }); return put", "put = fits(p) && H(p) === H(here); return put ? merge(p, b!) : p!; }); return put"),
  one('BT2', 'I700', '그사이 백업의 호출로 끝난 단계를 두고 물음', ['test/parted.unit.ts I700'], 'start/steps.ts', "return put || this.keeps(now, there);", "return put;"),
  one('BT3', 'I700', '백업을 읽는 동안 다른 탭이 쓴 결제의 기록을 두고 물음', ['test/parted.unit.ts I700'], 'start/transfer.ts', "put = fits(p); return put ? { ...p!, also", "put = fits(p) && H(p) === H(here); return put ? { ...p!, also"),
  one('BT4', 'I701', '다른 기기가 치운 것을 보고 저장소가 못 쓸 것이라고 함', ['test/ready.unit.ts'], 'start/place.ts', "if (again?.ok && more) return", "if (false) return"),
  one('BT5', 'I701', '두 기기가 한 자리에 써 보고 서로의 것을 치움', ['test/ready.unit.ts'], 'start/place.ts', "${d.store.apart ? '' : ` ${text}`}", ""),
  one('BT6', 'I702', 'Node: 잠깐 못 읽은 폴더를 예전 저장소라고 함', ['test/before.unit.ts I702'], 'start/files.ts', "if (notNow(e)) throw e; return e?.code !== 'ENOENT';", "return e?.code !== 'ENOENT';"),
  one('BT7', 'I702', 'Node: dir의 목록을 못 읽었는데 데이터가 없다고 함', ['test/before.unit.ts I702'], 'start/node.ts', "if (no && !found.here.length) throw", "if (false) throw"),
  one('BT8', 'I702', 'Node: 켠 곳에 있는 이름 모를 폴더 때문에 참여를 막음', ['test/before.unit.ts I702'], 'start/node.ts', "p === cwd && p !== top;", "false;"),
  one('BT9', 'I703', '심판이 일부만 들어간 요청을 두고 물은 까닭을 모름', ['test/found.unit.ts F703'], 'test/stress/story.ts', " ?? inPart(w, mine, x)", ""),
  one('BT10', 'I703', '심판이 온전히 들어간 요청을 두고 물은 것도 까닭이 있다고 봄', ['test/parted.unit.ts I703'], 'test/stress/sides.ts', "?.status === 'PARTIAL_SUCCESS' && !a.open", "?.status !== undefined && !a.open"),
  one('BC1', 'I710', '되돌리기가 요청이 없는지 보기만 하고 잠그지 않음 (요청에 넣은 값이 사라짐)', ['test/given.unit.ts I710'], S, "return await undisturbed(spec.contractAddress, spec.privateStateId, async () =>", "return await (async (_a: unknown, _b: unknown, fn: () => Promise<boolean>) => fn())(spec.contractAddress, spec.privateStateId, async () =>"),
  one('BC2', 'I710', '잠갔지만 열린 요청을 안 봄', ['test/given.unit.ts I710'], S, "await lock.alone(); lock.still(); return fn();", "lock.still(); return fn();"),
  one('BC3', 'I710', '지운 데이터를 이미 되돌린 자리에서 한 번 더 되돌림', ['test/copies.unit.ts'], 'vault/vault.ts', "if (gone && meta?.stateHash !== ABSENT) return false;", ""),
  one('BC4', 'I710', '옆에 둔 값을 열린 요청 곁에서 바꿔 넣음', ['test/copies.unit.ts'], 'start/closing.ts', "await d.undisturbed(address, id, async () => {", "await (async (fn: () => Promise<void>) => fn())(async () => {"),
  one('BC5', 'I711', '심판이 이 기기가 내보낸 결제의 "이 기기에서는 보내지 않았어요"를 못 봄', ['test/found.unit.ts I711'], 'test/stress/story.ts', "if (this.wentHere(tab, t)) w.wrong(`a row says of ${t.labels.join('+')} that this device", "if (0) w.wrong(`a row says of ${t.labels.join('+')} that this device"),
  one('BC6', 'I711', '심판이 아직 들어갈 수 있는 결제의 "다시 보내도 돼요"를 못 봄', ['test/found.unit.ts I711'], 'test/stress/story.ts', "|| this.open(x).length) w.wrong(`a row says of the payment", "|| false) w.wrong(`a row says of the payment"),
  one('BC7', 'I712', '심판이 배포 줄을 주소로 찾지 않음', ['test/found.unit.ts I712'], 'test/stress/story.ts', "&& t.address === r.deployment!.contractAddress);", ");"),
  one('CE1', 'I770', '다른 기기가 이어 쓰는지 듣기 전에 patchState의 값을 씀', ['test/whole.unit.ts I770'], G, "if (opts.beforePatch) await before.or(", "if (0 && opts.beforePatch) await before.or("),
  one('CE2', 'I771', '준비만 한 같은 값을 이 기기만의 것으로 셈', ['test/parted.unit.ts I771'], 'portable/relation.ts', "allIn(d, from, stepsOf(b)) || onlyPrepared(d, b, from, 'after')", "allIn(d, from, stepsOf(b))"),
  one('CE3', 'I771', '두 쪽 다 준비만 했는데 하나를 고름', ['test/parted.unit.ts I771'], 'portable/relation.ts', "(how === 'here' || k.slice(0, j).some((w) => !w.written))", "true"),
  one('CE4', 'I771', '앱이 쓴 값도 준비만 한 값으로 봄', ['test/parted.unit.ts I771'], 'portable/relation.ts', "split(' ')[1] === 'patch')) return false", "split(' ')[1] !== '')) return false"),
  one('CE5', 'I771', '백업의 요청이 바로 그 값에서 만들어졌는데 모름', ['test/parted.unit.ts I771'], 'portable/relation.ts', "|| onlyPrepared(d, b, from, 'here'))", ")"),
  one('CE6', 'I772', '요청의 백업만큼 큰 것이 안 들어가는데 준비됐다고 함', ['test/whole.unit.ts I772'], 'start/backup.ts', "b?.ok && b.text.length < size ?", "b?.ok && false ?"),
  one('CE7', 'I772', '큰 백업을 못 받는 저장소로 백업하는 곳을 옮김', ['test/whole.unit.ts I772'], 'start/backup.ts', "small = at === 'store'; if (was !== at)", "small = at === 'store'; if (false)"),
  one('CE8', 'I773', '앱의 화면이 던진 오류로 버튼이 말없이 끝남', ['test/whole.unit.ts I773'], 'start/backup.ts', "s.threw = { e }; return null;", "throw e;"),
  one('CE9', 'I773', '저장하지 못한 파일을 저장한 것으로 침', ['test/whole.unit.ts I773'], 'start/backup.ts', "if (sent === 'no') try { await o.saveFile?.(f.file); }", "if (sent === 'no') try { void Promise.resolve(o.saveFile?.(f.file)).catch(() => {}); }"),
  one('CEA', 'I774', '다른 배포였을 때 할 일을 말하지 않음', ['test/whole.unit.ts I774'], AD, " If this one was a different deployment, press again after that. If it was the same one,", " Please"),
  one('CEB', 'I775', '심판이 거절되지 않은 요청의 "값이 바뀌었어요"도 넘어감', ['test/found.unit.ts I775'], 'test/stress/story.ts', "&& !!(t as any).turned && t.handed", "&& t.handed"),
  one('BC8', 'I713', '심판이 쓰는 도중 꺼진 앱의 변경을 모름', ['test/found.unit.ts I713'], 'test/stress/story.ts', "if (!is) w.seen.add('undo');", "void is;"),
  // I730-I732: one contract is one slot, a clock that is set back, and a connection that closes
  one('CZ1', 'I730', '주소의 대소문자가 다르면 자리도 다름', ['test/address.unit.ts'], 'src/core/hash.ts', "hex ? hex[1].toLowerCase() : x", "hex ? hex[1] : x"),
  one('CZ2', 'I730', 'callTx가 주소를 받은 그대로 적고 넘김', ['test/address.unit.ts'], G, "options = { ...options, contractAddress }; // I730", "options = { ...options };"),
  one('CZ3', 'I730', 'open()이 주소를 받은 그대로 적음', ['test/address.unit.ts'], G, "contractAddress = addressOf(spec.contractAddress) /* I730 */", "contractAddress = spec.contractAddress"),
  one('CZ4', 'I730', '시작 길이 주소를 받은 그대로 씀', ['test/address.unit.ts'], 'start/given.ts', "out.contractAddress = addressOf(out.contractAddress); // I730", ""),
  one('CZ5', 'I730', '저장소가 0x 붙은 주소를 모름', ['test/address.unit.ts'], V, "lvl.forContract(addressOf(a));", "lvl.forContract(a);"),
  one('HB1', 'I865', '새 판의 앱을 열 때 들어간 요청을 알 수 없다고 말함', ['test/crossed.unit.ts a new version'], 'start/index.ts', "advice.code === 'landed-but-changed' || advice.code === 'double-landing' ? 'versionPerson'", "advice.code === 'double-landing' ? 'versionPerson'"),
  one('HB2', 'I865', '그 문장이 어느 요청인지 말하지 않음', ['test/crossed.unit.ts a new version'], 'start/index.ts', "'versionPersonPart'][lang] }, pressedAt, lang)", "'versionPersonPart'][lang] }, undefined, lang)"),
  one('IA1', 'I875', '누르는 사이 들어간 앞 요청을 이번 요청의 것처럼 말함', ['test/which.unit.ts two to tell'], 'start/advice.ts', "if (e instanceof PendingCallError && e.settled?.reason === 'double-landing')", "if (e instanceof PendingCallError && !(e instanceof RefusedCallLandedError) && e.settled?.reason === 'double-landing')"),
  one('IA2', 'I875', '문장이 어느 요청인지 말하지 않음', ['test/which.unit.ts I875 batch, part'], 'start/index.ts', "if (first && first.sameRequest !== true) said.advice = ", "if (0) said.advice = "),
  one('IA3', 'I875', '곁의 줄이 끝낼 요청이 아닌 다른 요청의 것', ['test/which.unit.ts two to tell'], 'start/index.ts', "beside(first ?? inWay ??", "beside(inWay ?? first ??"),
  one('IA4', 'I875', '들어간 앞 요청은 어느 것인지 말하지 않음', ['test/which.unit.ts I875 call, refused'], 'start/index.ts', "(past?.outcome === 'stored' || forPerson(past)) ? past", "forPerson(past) ? past"),
  one('KK1', 'I890', '복구가 보인 "확인하는 중"을 지켜보는 쪽이 이어 말하지 않음 (버튼이 안 돌아옴)', ['test/follow.unit.ts restore', 'test/found.unit.ts F890'], 'start/index.ts', 'await changed(k, rs); followed(rs, k); }', 'await changed(k, rs); }'),
  one('KK2', 'I890', 'recover()가 보인 것을 이어 말하지 않음', ['test/follow.unit.ts recover in'], 'start/index.ts', 'followed(rows.filter((r) => !r.authority && !r.payment)); return rows;', 'return rows;'),
  one('KK3', 'I890', '막힌 배포를 기다리다 보인 것을 이어 말하지 않음', ['test/follow.unit.ts turned away'], 'start/index.ts', 'await changed(\'deploys\', rs); followed(rs, \'deploys\');', 'await changed(\'deploys\', rs);'),
  one('KK4', 'I890', '결제를 이어 말하지 않음', ['test/follow.unit.ts payment'], 'start/transfer.ts', 'look(); if (waiting.length) void watch?.check({ tell: true });', 'look();'),
  one('KK5', 'I890', '다시 말하라는 말을 지켜보기가 듣지 않음', ['test/told.unit.ts'], 'src/guard.ts', 'if (o_?.tell) told = undefined;', ''),
  one('KK6', 'I891', '함께 누른 둘 가운데 하나만 백업에 있을 수 있다고 말함', ['test/stress.back.unit.ts I891'], 'start/backup.ts', 'if (!at.came) mayBe.add(no); throw no;', 'throw no;'),
  one('KK7', 'I892', '같은 결제가 두 번째로 못 들어간 것을 말하지 않음', ['test/transfer.unit.ts'], 'start/index.ts', '`${r.key} ${r.pressedAt ?? \'\'} ${r.advice.text}`', '`${r.key} ${r.advice.text}`'),
  one('KK8', 'I893', 'open()으로 들은 소식을 들은 것으로 치지 않음', ['test/told.unit.ts'], 'src/guard.ts', 'if (err instanceof PendingCallError) names(err.settled); throw notSent(err);', 'throw notSent(err);'),
  one('KK9', 'I893', '백업에서 옮겨 적은 것도 사람이 들은 것으로 침', ['test/told.unit.ts'], 'src/guard.ts', 'if (id === undefined || spec?.phase === \'submitted\' || !past', 'if (id === undefined || !past'),
  one('KK10', 'I894', '끊긴 rebaseNetwork()가 제 손으로 치운 것을 바뀐 것으로 봄', ['test/vault.unit.ts'], 'vault/vault.ts', 'let more = !h.archived.lines;', 'let more = true;'),
  one('KK11', 'I894', '보관 뒤에 적은 값도 지우고 넘어감', ['test/vault.unit.ts'], 'vault/vault.ts', 'more ||= meta.stateHash !== ABSENT && !held.has(line);', 'void held;'),
  one('KK12', 'I890', '심판이 꺼진 채 남은 버튼을 봄', ['test/found.unit.ts F890'], 'start/index.ts', "{ await changed(k, rs); followed(rs, k); }", "{ await changed(k, rs); }"),
  one('KL1', 'I897', '앱이 넣은 비밀이 다음 요청 전까지 백업에 안 들어감', ['test/appwrote.unit.ts'], 'start/index.ts', 'bare = appWrote = backups.look;', 'bare = backups.look;'),
  one('KL2', 'I897', 'create()로 넣은 것을 백업에 알리지 않음', ['test/appwrote.unit.ts'], 'vault/vault.ts', 'r = await after(createIn(a, id, x, mine(slot)));', 'r = await createIn(a, id, x, mine(slot));'),
  one('KL3', 'I897', 'update()·set()으로 넣은 것을 백업에 알리지 않음', ['test/appwrote.unit.ts'], 'vault/vault.ts', 'given?.landed?.() ?? false); wrote();', 'given?.landed?.() ?? false);'),
  one('KL4', 'I897', '공식 파일에서 가져온 것을 백업에 알리지 않음', ['test/appwrote.unit.ts'], 'vault/vault.ts', 'after(asGivenBy.importPrivateStates(d, o))', 'asGivenBy.importPrivateStates(d, o)'),
  // I900-I904 (docs/fixes/l2-next.md)
  one('LC1', 'I900', '다른 기기로 간 배포 기록이 늦춰진 유효 시간을 못 들음', ['test/found.unit.ts F900'], M, "&& (e.landed !== undefined || ends(e) <= ends(dev))", ""),
  one('LC2', 'I900', '비공개 상태 없는 요청의 늦춰진 유효 시간을 버림', ['test/portable.requests.ts'], M, "&& sameCall(here, e) && laterOf(here, e)", "&& false"),
  one('LC3', 'I900', 'open()이 나중에 들은 시각과 번호를 적지 않음', ['test/portable.requests.ts'], G, "if (!later && !more.length) return cur;", "return cur;"),
  one('LC4', 'I901', '앱의 표시가 함께 사라진 끝난 요청을 모른 채 다시 보냄', ['test/appnote.unit.ts'], 'src/told.ts', "r.mark && witness && ", "false && "),
  one('LC5', 'I901', '보통의 새로 고침 뒤에도 끝난 요청이라고 막음', ['test/appnote.unit.ts'], 'src/told.ts', "|| !witness.has(r.e.id))", "|| !older.has('') )"),
  one('LC6', 'I901', '한 번 말한 뒤 다음 페이지가 또 막음', ['test/appnote.unit.ts'], 'src/told.ts', "this.told(id); witness!.put(id);", "this.told(id);"),
  one('LC7', 'I902', '복사한 프로필이 같은 이름의 파일에 씀', ['test/folder.unit.ts I902'], B, "{ ...c, machine: at, device: globalThis.crypto.randomUUID(),", "{ ...c, machine: at,"),
  one('LC8', 'I902', '같은 기계에서도 열 때마다 이름을 바꿈', ['test/folder.unit.ts I902'], B, "(!c.device || c.machine === at ? undefined", "(!c.device ? undefined"),
  one('LC9', 'I903', '내는 쪽이 줄 수 있는 시간을 기다리지 않음', ['test/balance.unit.ts I903'], G, "how === 'unpaid' && opts.payerTtlMs ?", "false ?"),
  one('LC10', 'I903', '배포에는 그 시간을 전하지 않음', ['test/balance.unit.ts I903'], D, "...(d.payerTtlMs ? { payerTtlMs: d.payerTtlMs } : {}),", ""),
  one('LC11', 'I904', '누구의 것인지 모르는 옛 저장소를 개발자에게 말하지 않음', ['test/before.unit.ts I904'], S, "if (found?.odd?.length) sayOdd(found.odd); ", ""),
  one('LD1', 'I905', '옮겨 간 기기의 파일을 손으로 열면 저장소의 표시도 답한 것으로 침', ['test/backup-two.prop.ts'], 'start/backup.ts', "(at === 'store' && w.left && w.device !== k.device ?", "(false as boolean ?"),
  one('LD2', 'I906', '누름 안에서 끝난 배포를 알리지 않음', ['test/found.unit.ts F906'], S, "gone ||= now.deploys.length < were.length;", ""),
  one('LD3', 'I908', '장부를 보지 않고 다시 누르라고 말함', ['test/found.unit.ts F908'], S, "!e && await once.done(press).catch(() => false)", "false as boolean"),
  one('ID1', 'I889', '거절됐다던 배포가 들어갔는데 그 옆에서 "다시 눌러 주세요"라고도 함', ['test/found.unit.ts F889'], 'start/index.ts', "if (rs.some((r) => r.outcome === 'stored' && r.entry && there.same(r.entry as JournalEntry))) return true;", "void 0;"),
  one('HB3', 'I866', '옆으로 옮긴 표시를 안 봄', ['test/says.unit.ts I866'], 'start/othertab.ts', ", ...await o.aside?.() ?? []]", "]"),
  one('HB4', 'I866', '옆에 있는 다른 요청의 표시를 같은 요청으로 봄', ['test/says.unit.ts I866'], 'start/index.ts', "!guard.toldOf(x) && is(x) === true)", "!guard.toldOf(x))"),
  one('HB5', 'I865', '심판이 새 판의 문장을 체인과 견주지 않음', ['test/found.unit.ts I865'], 'test/stress/story.ts', "if (whole && !its.length)", "if (0)"),
  one('HB6', 'I867', '심판이 이 기기에서 들은 소식도 넘어감', ['test/found.unit.ts I867'], 'test/stress/story.ts', "x.heardOn?.has(tab.box)", "!x.heardOn"),
  one('IB1', 'I880', '늦게 끝난 넘겨받기가 그사이 바뀐 코드를 봐주지 않음', ['test/tabs-backup.unit.ts ready: takeOver | restore another'], B, "if (from && now_ && ((now_.code && now_.code !== from.began", "if (false && from && now_ && ((now_.code && now_.code !== from.began"),
  one('IB3', 'I880', '옛 코드의 파일에 새 코드를 함께 보여 줌', ['test/tabs-backup.unit.ts ready: setUp by hand | restore another'], B, "if (of !== undefined && k.code !== of) return no(MOVED);", ""),
  one('IB4', 'I880', '확인한 코드가 아닌 새 코드를 확인됐다고 적음', ['test/tabs-backup.unit.ts ready: confirm | restore another'], B, "if (now.code !== code) return { ok: false, advice: say(MOVED) };", ""),
  one('IB5', 'I880', '지우기가 그사이 바뀐 코드의 백업을 지움', ['test/tabs-backup.unit.ts ready: forget | restore another'], B, "await drop(await nameIn('store', code))", "await drop()"),
  one('IB6', 'I881', '누른 사이 나타난 다른 기기를 말하지 않고 지나감', ['test/tabs-backup.unit.ts ready: without | another'], B, "return (is && is !== was) || (of", "return (of"),
  one('IB7', 'I882', '아직 나가지 않은 단계만 있는 옛 파일을 갈라졌다고 물음', ["test/parted.unit.ts I882"], 'start/steps.ts', " || a.going.some((x) => !!x.txIds && same(a, b, x, g))", ""),
  one('IB8', 'I883', '그만둔 누름이 원장을 오래 물음', ['test/once.unit.ts'], 'start/once.ts', "error instanceof CallCancelledError ? performance.now() + STOPPED_MS : ", ""),
  one('HB8', 'I869', '심판이 끊긴 복구에 넣은 코드를 잊음', ['test/found.unit.ts I869'], 'test/stress/story.ts', "(box as any).typed = code", "void code"),
  one('HB7', 'I868', '심판이 노드에 간 거래도 넘어감', ['test/found.unit.ts I868'], 'test/stress/story.ts', "const no = (t: Tx) => !t.handed.length && !t.relayed.length;", "const no = (t: Tx) => !t.handed.length;"),
  one('CZ6', 'I731', '시계가 뒤로 간 만큼을 안 셈', ['test/clockback.unit.ts'], 'src/told.ts', "r.at + was >= p.at", "r.at >= p.at"),
  one('CZ7', 'I731', '누르기 전에 본 소식이 시계 때문에 계속 붙듦', ['test/clockback.unit.ts'], 'src/told.ts', "seen.get(r.e.id)! > p.n && ", ""),
  one('CZ8', 'I731', '잠든 기기의 시간도 뒤로 간 것으로 셈', ['test/clockback.unit.ts'], 'src/told.ts', "if (off - now > 20) { back += off - now; off = now; }", "if (Math.abs(off - now) > 20) { back += Math.abs(off - now); off = now; }"),
  one('CZ9', 'I732', '번호만으로 노드의 거절로 봄', ['test/noderefused.unit.ts'], G, " && fromPool(x, m, all)", ""),
  one('CZ10', 'I732', '닫힘 사건을 가리지 않음', ['test/noderefused.unit.ts'], G, "x.type !== 'close' && !('wasClean' in x) && ", ""),
  one('CZ11', 'I732', '연결이 끊긴 말을 가리지 않음', ['test/noderefused.unit.ts'], G, " && !TRANSPORT.test(`${said} ${typeof x.reason === 'string' ? x.reason : ''}`)", ""),
  one('CZ12', 'I732', '지갑 SDK가 싣는 번호를 안 읽음', ['test/noderefused.unit.ts'], G, " || all.some((y: any) => y?._tag === 'SubmissionError' && y.cause === x)", ""),
  one('CZ13', 'I731', '심판이 다른 탭에서 들어간 바로 그 요청을 다시 누르라는 말을 모름', ['test/found.unit.ts I731'], 'test/stress/story.ts', "if (code === 'previous-done' && row) {", "if (0) {"),
  one('BE1', 'I740', '넘기기 전에 끊긴 요청을 두고, 다른 기기가 보냈을 수 있는데 "안 들어갔어요"라고 함', ['test/found.unit.ts F740'], 'start/advice.ts', "d.reason === 'never-sent' ? saying(show('did-not-land', c), 'neverSent', c) : show('did-not-land', c)", "show('did-not-land', c)"),
  one('BE2', 'I740', '배포도 그렇게 함', ['test/found.unit.ts F740d'], 'start/advice.ts', "d.reason === 'never-sent' ? 'deployNeverSent' : 'deployGone'", "'deployGone'"),
  one('BE3', 'I740', '결제를 두고 "나간 것이 없으니 다시 결제해도 돼요"라고 함', ['test/found.unit.ts F740b'], 'start/transfer.ts', "adviceForPayment(never ? { outcome: 'pending', unsent: true } : {", "adviceForPayment(never ? { outcome: 'dropped' } : {"),
  one('BE4', 'I740', '심판이 다른 기기가 보낸 요청의 "안 들어갔어요"를 못 봄', ['test/found.unit.ts I740'], 'test/stress/story.ts', ": t.status === 'SUCCESS' || w.chain.live(t))));", ": false)));"),
  one('BE5', 'I741', '심판이 답을 들은 누름도 페이지가 닫힌 것으로 봄', ['test/found.unit.ts I741'], 'test/stress/story.ts', "(p as any).unheard && p.tab.dead", "p.tab"),
  one('BE6', 'I742', '심판이 폴더를 고르는 버튼의 답보다 먼저 나간 요청을 손 파일로 봄', ['test/found.unit.ts I742'], 'test/stress/story.ts', "if (!tab.box.byHand) texts = folder;", ""),
  one('DA1', 'I780', '심판이 Node에서 파일로 복구한 기기를 손으로 받는 기기로 봄', ['test/found.unit.ts I780'], 'test/stress/story.ts', "who.place === 'folder' && !this.w.node ", "who.place === 'folder' "),
  one('DA2', 'I781', '심판이 전원이 나가면 사라질 백업도 있는 것으로 셈', ['test/found.unit.ts I781'], 'test/stress/story.ts', "this.w.node?.kept(tab.box) ?? ", ""),
  one('DA3', 'I782', '새로 만든 데이터 폴더의 이름을 디스크에 내리지 않음', ['test/newfolder.unit.ts'], 'src/journal/file.ts', "try { syncDir(path.dirname(d)); } catch", "try { void 0; } catch"),
  one('DA4', 'I782', '새로 만든 백업 폴더의 이름을 디스크에 내리지 않음', ['test/newfolder.unit.ts'], 'start/node.ts', "fresh = true; try { syncDir(path.dirname(b)); }", "fresh = true; try { void 0; }"),
  one('BE7', 'I743', '심판이 다른 누름을 멈추는 버튼을 이 누름의 것으로 봄', ['test/found.unit.ts I743'], 'test/stress/story.ts', "y.cancel && (!y.pressedAt || Math.abs(Date.parse(y.pressedAt) - (p.at + (p as any).clock)) < 400)); }", "y.cancel); }"),
  one('BE8', 'I744', '심판이 앞 단계가 가는 중이던 시간을 멈출 길 없는 시간으로 셈', ['test/found.unit.ts F744'], 'test/stress/story.ts', "const began = x.f !== 'steps' ? P.at :", "const began = x.f ? P.at :"),
  one('BE10', 'I746', '다른 기기의 거래가 들어갈 수 있는데 다시 결제해도 된다고 함', ['test/parted.unit.ts I746'], 'start/transfer.ts', "if (fate === 'open') open.push(e); else if (fate !== 'gone') other = true; }", "}"),
  one('DB1', 'I790', '두 기기의 배포를 합칠 때 바이트의 시간을 안 적음', ['test/whole.unit.ts I790', 'test/found.unit.ts F790'], M, "&& !its.txTtl ? { txTtl: on.ttl } : {}", "&& !its.txTtl ? {} : {}"),
  one('DB2', 'I790', '바이트의 시간이 지났는데 눌러 달라고 함', ['test/whole.unit.ts I790'], G, "!(e.txTtl && time && bytesUntil(e) <= time.getTime()) /* (I790) */ && ", ""),
  one('DB3', 'I791', '누름은 막으면서 줄은 이어 보낸다고 함', ['test/parted.unit.ts I791'], 'start/transfer.ts', "|| (r.outcome === 'pending' && r.reason !== 'invariant')", ""),
  one('DB4', 'I791', '다른 기기의 결제를 기다리는 시간을 앱의 설정으로 말함', ['test/parted.unit.ts I791', 'test/found.unit.ts F791'], 'start/transfer.ts', "'payElsewhere', await d.minutes(was.also.map((x) => entryOf(address, was!, x))))", "'payElsewhere', ctx.minutes)"),
  one('DB5', 'I793', '심판이 거짓 시각도 기다려 줌', ['test/found.unit.ts I793'], 'test/stress/story.ts', "Math.abs(e - said) < 90_000", "e > 0"),
  one('DB6', 'I793', '심판이 이 기기가 만든 것도 다른 기기의 것으로 침', ['test/found.unit.ts I793'], 'test/stress/story.ts', "t.height === undefined && w.presses[t.press]?.tab.box !== box)", "t.height === undefined)"),
  one('DB7', 'I792', '심판이 프로그램의 문장을 따라가지 않음', ['test/found.unit.ts I792'], 'test/stress/story.ts', "|call cg\\.setUpBackup\\(\\) to go on with the older data of this one/", "/"),
  one('QP1', 'I372', '기다린 누름을 누른 시각이 아니라 항목을 만든 시각으로 말함', ['test/race.unit.ts I372'], G, "if (now !== undefined && now < Date.parse(entry.createdAt)) entry.pressedAt", "if (now !== undefined && now < 0) entry.pressedAt"),
  one('QP2', 'I373', '인덱서가 뒤처져 있어도 30초만 지나면 거절된 요청이 안 들어갔다고 봄', ['test/settling.unit.ts'], G, "needs > 0 && needs <= 5 * settleMs", "needs < 0 && needs <= 5 * settleMs"),
  one('GH1', 'I475', '끊긴 복구가 남긴 기록이, 그 기기가 나중에 쓴 백업을 영영 막음', RESTORES, B, "if (before && box) await afresh(before, box);", ""),
  one('GH2', 'I475', '끊긴 복구보다 앞선 파일로도 그 기록을 버림', RESTORES, B, "w.n > was.n : w.past", "w.n > -1 : w.past"),
  one('GH3', 'I475', '앞선 파일을 주면 "확인"을 누르라고 함: 그런 버튼이 없음', RESTORES, B, "{ s.code = 'restore-unfinished'; delete s.what; }", "{ }"),
  // I495-I497: what the documents and the messages say
  one('GE1', 'I495', '손으로 받는 자리에서 보통 호출도 파일을 기다림: 문서가 말하는 것과 다름', ['test/sentences.unit.ts'], B, "if (!byItself && !must) return;", ""),
  one('GE2', 'I495', '문서가 비공개 데이터가 없는 계약은 백업을 기다리지 않는다고 말함', ['test/sentences.unit.ts'], 'docs/START.md', "비공개 데이터가 없는 계약도 같아요.", "비공개 데이터가 없는 계약은 기다리지 않아요."),
  one('GE3', 'I495', '문서가 첫 요청은 그것을 담은 파일을 받아야 나간다고 말함', ['test/sentences.unit.ts'], 'docs/START.md', "보통 호출은 첫 호출도 누르기 전에 받은 파일만 있으면 나가요", "계약마다 첫 요청, 그리고 보통 호출은 그것을 담은 파일을 받아야 나가요"),
  one('GE4', 'I496', '지원 묶음에 인덱서 주소의 로그인이 들어감', ['test/support.unit.ts'], 'support/schema.ts', "{ indexer: plainAddresses(i.network.indexer) }", "{ indexer: i.network.indexer }"),
  one('GE5', 'I496', '지원 묶음의 오류 문장에 인덱서 주소의 로그인이 들어감', ['test/support.unit.ts'], 'support/bundle.ts', "plainAddresses(String((e as Error)?.message ?? e))", "String((e as Error)?.message ?? e)"),
  one('GE6', 'I496', '따옴표가 든 비밀번호를 묶음에서 못 찾음', ['test/support.unit.ts'], 'support/schema.ts', " || text.includes(JSON.stringify(s).slice(1, -1))", ""),
  one('GE7', 'I497', '다른 판이 쓴 일지를 비밀번호가 틀렸다고 말함', ['test/format.unit.ts a journal entry'], 'src/core/types.ts', "form = all.includes('written by another version of call-guard') || why.startsWith('codec: written')", "form = false as boolean"),
  one('GE8', 'I432', '답 없는 데이터베이스를 두고 시크릿 창이 아닌 창에서 열라고 함', ['test/lockend.unit.ts I432'], AD, "x?.silent === true", "x?.silent === 1"),
  // I800 (docs/fixes/d3.md)
  one('DC1', 'I800', '취소된 누름의 준비가 늦게 이어져 새 버전의 상태를 옛 코드에 줌', ['test/version.unit.ts I800', 'test/found.unit.ts F800'], G, "readUntil(all.privateStateProvider, () => before.over)", "readUntil(all.privateStateProvider, () => false)"),
  { id: 'DC2', rule: 'I802', name: '거절된 요청을 기다리기 전에 들은 답으로 patchState의 값을 씀', tests: ['test/whole.unit.ts I802'], patches: [{ file: G, from: "if (opts.beforePatch) await before.or(opts.beforePatch({ contractAddress, privateStateId, ...e })); // (after", to: "// (after" }, { file: G, from: "      await before.or(settled());\n", to: "      if (opts.beforePatch) await before.or(opts.beforePatch({ contractAddress, privateStateId, ...e }));\n      await before.or(settled());\n" }] },
  one('DC5', 'I804', '앱이 준 화면이 클래스의 객체이면 그 함수를 잃어버림', ['test/whole.unit.ts I804'], 'start/backup.ts', "= { o: ownScreen(o) }, { ask, showCode } = s.o;", "= { o: { ...o } }, { ask, showCode } = o;"),
  one('DC6', 'I804', 'Node에서 앱이 준 화면의 함수를 잃어버림', ['test/node.unit.ts'], 'start/node.ts', "ownScreen(screen as BackupScreen)", "(screen as BackupScreen)"),
  // I830-I833 (docs/fixes/e3.md)
  one('EC6', 'I833', '심판이 Node에서 줄을 선 시간을 답 없는 시간으로 셈', ['test/found.unit.ts I833'], 'test/stress/story.ts', "- Math.max(began, this.inLine(tab, x, P));", "- began;"),
  one('EC7', 'I833', '심판이 다른 상태의 요청도 앞에 선 것으로 봄', ['test/found.unit.ts I833'], 'test/stress/story.ts', " && this.wishes.get(y.wish)!.at === x.at && (y as any).over", " && (y as any).over"),
  // I840, I841 (docs/fixes/f1b.md): the judge. They took the place of BE9, BE11, DC3, DC4, DC7, DC8 and EC1-EC5
  one('FA10', 'I840', '심판이 줄의 요청을 누른 시각으로 짐작함', ['test/found.unit.ts I840'], 'test/stress/story.ts', ": this.w.pressOf(tab, r))", ": this.w.presses.filter((p) => !!r.pressedAt && Math.abs(Date.parse(r.pressedAt) - (p.at + (p as any).clock)) < 400))"),
  one('FA11', 'I840', '심판이 아무도 안 누른 요청의 줄을 넘어감', ['test/found.unit.ts I840'], 'test/stress/story.ts', "if (call && !its.some(", "if (!call && !its.some("),
  one('FA12', 'I840', '심판이 들어간 요청의 "안 갔어요"를 넘어감', ['test/found.unit.ts I840'], 'test/stress/story.ts', "if (lies.every((l) => l.length)) for", "if (lies.length > 1 && lies.every((l) => l.length)) for"),
  one('FA13', 'I840', '심판이 1밀리초 안에 누른 둘 가운데 하나만 맞아도 되는 줄을 거짓말로 봄', ['test/found.unit.ts I842'], 'test/stress/story.ts', "if (lies.every((l) => l.length)) for", "if (lies.some((l) => l.length)) for"),
  one('FA14', 'I841', '심판이 아무도 못 들은 이중 착지도 넘어감', ['test/found.unit.ts I745'], 'test/stress/story.ts', "if (told === 'double-landing' && (y as any).turned", "if ((y as any).turned"),
  one('FA15', 'I841', '심판이 지나간 요청이 결국 안 들어가면 이중 착지로 안 봄', ['test/found.unit.ts I841'], 'test/stress/story.ts', "=> z.status === 'SUCCESS' || ((z.height === undefined || z.height > y.height!) && z.ttl >= y.time!), crossed", "=> z.status === 'SUCCESS', crossed"),
  one('FA16', 'I841', '심판이 지나간 요청이 이미 끝났어도 넘어감', ['test/found.unit.ts I841'], 'test/stress/story.ts', "&& z.made! < y.time! && could(z, y));", "&& z.made! < y.time!);"),
  one('FA17', 'I831', '심판이 비운 뒤에 만든 요청도 비우기 전의 것으로 봄', ['test/found.unit.ts I831'], 'test/stress/story.ts', "&& z.made! < y.time! && could(z, y));", "&& could(z, y));"),
  one('FA18', 'I832', '심판이 아무도 못 들은 "값이 바뀌었어요"도 넘어감', ['test/found.unit.ts I832'], 'test/stress/story.ts', "else if (told === 'landed-but-changed' && this.writtenOver(y))", "else if (this.writtenOver(y))"),
  one('FA19', 'I832', '심판이 앱이 쓰지 않았어도 넘어감', ['test/found.unit.ts I832'], 'test/stress/story.ts', "=== 'landed-but-changed' && this.writtenOver(y))", "=== 'landed-but-changed')"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['README.md', 'README.en.md', 'src', 'portable', 'vault', 'start', 'support', 'docs/status', ...readdirSync(join(PKG, 'docs')).filter((x) => x.endsWith('.md')).map((x) => `docs/${x}`), 'bin', 'lab'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-gaps-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    mkdirSync(join(dir, 'docs'));
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of readdirSync(join(PKG, 'test')).filter((x) => x.endsWith('.ts'))) cpSync(join(PKG, 'test', f), join(dir, 'test', f));
    cpSync(join(PKG, 'test/stress'), join(dir, 'test/stress'), { recursive: true }); // (the stories of found.unit.ts)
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
  say(`call-guard mutation check: the gaps of the situation table (I199-), ${new Date().toISOString()}`);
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
    say(`RESULT more mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
