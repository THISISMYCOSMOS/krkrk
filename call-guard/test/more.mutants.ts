// Mutants of what was added last: replacing a contract's signing key (start/authority.ts, I100-I103), a refusal by the node (I110),
// releaseUnsent (I120), batch (I130), and what the acceptance round of 2026-12-24 found (I50 default, I140-I142, I144, I145, V-I19), and the wallet lane of 0.2.0 (I170-I173). Same harness and rules as test/deploy.mutants.ts: each one is applied to a TEMPORARY COPY
// and is caught when a test fails there.
//
//   node test/more.mutants.ts                          # copy the working tree
//   node test/more.mutants.ts --ref HEAD --log test/logs/more-mutants.txt
//   node test/more.mutants.ts --only N1,B3 | --check-sites | --jobs 1 | --all | --tests a.unit,b.unit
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
const TESTS = opt('--tests')?.split(',').map((x) => `test/${x}.ts`) ?? ['test/batch.unit.ts', 'test/release.unit.ts', 'test/noderefused.unit.ts', 'test/accept.unit.ts', 'test/authority.unit.ts', 'test/precheck.unit.ts', 'test/takeback.unit.ts', 'test/taken.unit.ts', 'test/wallet-window.unit.ts', 'test/wallet-late.unit.ts'];

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const S = 'start/index.ts', V = 'start/advice.ts', E = 'portable/export.ts', I = 'portable/import.ts', D = 'start/deploy.ts', W = 'vault/vault.ts';
const A = 'start/authority.ts', G = 'src/guard.ts', B = 'src/batch.ts', L = 'start/wallet.ts', P = 'start/precheck.ts', K = 'src/core/time.ts';
const one = (id: string, rule: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, patches: [{ file, from, to }] });

/** I174: the runtime check right before the bytes go, off (else it stops the sabotage before a test does). */
const NO_CHECK_TAKEN: Patch = { file: 'src/core/invariants.ts', from: "  invariant(!m, 'I174',", to: "  invariant(!m || true, 'I174'," };

const MUTATIONS: Mutation[] = [
  one("A1", "I100", "넘기기 전에 새 키를 저장하지 않음", A,
    "          await vault.update<Next>(address, id,", "          if (false) await vault.update<Next>(address, id,"),
  one("A2", "I101", "체인이 받지 않는 키를 저장함", A,
    "if (!now.keys.includes(await d.tools.nameOf(x.next.signingKey))) continue;", ""),
  one("A3", "I102", "유효 시간 뒤 여유를 기다리지 않고 키를 버림", A,
    "a.time.getTime() > x.ttl + margin", "a.time.getTime() > 0"),
  one("A4", "I103", "이 기기의 키를 계약이 받지 않아도 보냄", A,
    "if (key === null) return no('authority-elsewhere'", "if (false) return no('authority-elsewhere'"),
  one("A5", "I100", "다시 누르면 앞서 보낸 새 키 대신 또 새로 뽑음", A,
    "open[0]?.next.signingKey ?? ", ""),
  one("N1", "I110", "이미 블록에 있는 거래의 사본(244)도 거절로 봄", G,
    "/custom error:?\\s*244\\b/i.test(", "/custom error:?\\s*9999\\b/i.test("),
  one("N2", "I110", "노드가 거절해도 거절로 적지 않음", G,
    "if (failed && !mark && here && turnedAway(failed.err)", "if (false && failed && !mark && here && turnedAway(failed.err)"),
  // (the first patch alone changes nothing a person sees: checkTransition stops the send again, and the press goes past it all the same)
  { id: 'N3', rule: 'I110', name: '노드가 거절한 바이트를 같은 요청의 누름이 다시 보냄 (실행 중 검사도 뺌)', patches: [
    { file: G, from: " && by === 'press' && !byNode(e);", to: " && by === 'press';" },
    { file: 'src/core/invariants.ts', from: "from.refusedBy !== 'node' || (to.resent", to: "true || (to.resent" }] },
  one("N4", "I110", "늦게 온 노드의 거절을 지갑의 거절로 적음", G,
    "node ? { noResend: heard, refusedBy: 'node', ...(opts.nodeRefusalTold ? { refused: heard } : {}) } : no ?", "no ?"),
  one("N5", "I110", "노드의 거절이 같은 요청은 지나가지 못하게 함", G,
    "(byNode(other) || healed!.sameRequest === false)", "healed!.sameRequest === false"),
  one("N6", "I110", "감싼 오류 안의 번호를 읽지 않음", 'src/core/errors.ts',
    "Symbol.for('effect/Runtime/FiberFailure/Cause')", "Symbol.for('nothing')"),
  one("R1", "I120", "안 보낸 거래를 지갑에 알리지 않음", G,
    "await coins.free(); throw", "throw"),
  one("R2", "I120", "일지 항목이 남아 있어도 코인을 풂", G,
    "      if (left?.id === entry.id) return;\n      for (const tx", "      left = null;\n      for (const tx"),
  one("R3", "I120", "일지를 읽지 못해도 코인을 풂", G,
    "catch { return; } // cannot be told", "catch { left = null; } // cannot be told"),
  one("R4", "I120", "취소한 뒤 늦게 답한 지갑의 코인을 풀지 않음", G,
    "txs.push(tx); if (ended) void free();", "txs.push(tx);"),
  one("R5", "I120", "지갑이 던진 오류가 호출의 결과를 바꿈", G,
    "catch (err) { emit({ kind: 'warning', key: entry.key, code: 'release-unsent-failed'", "catch (err) { throw err; emit({ kind: 'warning', key: entry.key, code: 'release-unsent-failed'"),
  one("R6", "I120", "답 없는 지갑을 끝없이 기다림", G,
    "const late = setTimeout(r, 2_000);", "const late = setTimeout(() => {}, 2_000);"),
  one("B1", "I130", "순서를 바로잡지 않음", B,
    "if (sorted.some((s, k) => s !== segments[k]))", "if (false)"),
  one("B2", "I130", "따로 실패할 수 있는 호출을 묶어 보냄", B,
    "if (tx.fallibleOffer?.size ||", "if (false && tx.fallibleOffer?.size && "),
  one("B3", "I130", "번호가 겹쳐도 그대로 보냄", B,
    "if (new Set(segments).size !== calls.length ||", "if (false && new Set(segments).size !== calls.length &&"),
  one("B4", "I130", "마지막 회로의 값만 돌려줌", B,
    "{ ...last.private, result: results, unprovenTx", "{ ...last.private, unprovenTx"),
  one("B5", "I130", "같은 요청을 회로만 보고 정함", B,
    "calls.map((c) => [c.circuitId, ...(c.args ?? [])])", "calls.map(() => 0)"),
  one("B6", "I130", "호출 하나짜리 묶음을 받음", B,
    "calls.length < 2", "calls.length < 1"),
  one("T1", "I50", "createCallGuard가 기본으로는 결과를 못 들은 같은 요청을 보냄", G, "opts.holdUntold ?? true", "opts.holdUntold ?? false"),
  one("T2", "I140", "담을 것이 없어도 조용히 빈 파일을 만듦", E, "if (!taken.length && !signing.length && !deployments.length && !requests.length) throw", "if (false) throw"),
  one("T3", "I140", "빠진 값이 있어도 말하지 않고 파일을 만듦", E, "if (skipped.length) throw", "if (false) throw"),
  one("T4", "I140", "빈 파일을 복구하고 다 됐다고 함", I, "!report.rows.length ? 'none'", "!report.rows.length ? 'all'"),
  one("T5", "V-I19", "vault를 쓰기 전부터 있던 값을 색인에 올리지 않음", W, "if (slot) await withKey(slot,", "if (false && slot) await withKey(slot,"),
  one("T6", "I141", "끊긴 요청의 소식을 누른 순서로 주지 않음 (새것이 먼저)", S, "Date.parse(a.entry?.createdAt ?? '') - Date.parse(b.entry?.createdAt ?? '')", "Date.parse(b.entry?.createdAt ?? '') - Date.parse(a.entry?.createdAt ?? '')"),
  one("T7", "I141", "다른 탭의 요청이 끝난 것을 말하지 않음", S, "error.settled === undefined && said.advice.code === 'previous-call-open'", "false && said.advice.code === 'previous-call-open'"),
  one("T8", "I142", "회로가 막은 요청을 다시 보내도 된다고 함", V, "/\\bfailed assert\\b/i.test(words)", "false"),
  { id: 'T9', rule: 'I63', name: '둘째 배포 누름에 주소를 안 줌 (midnight-js가 감싼 오류를 못 알아봄)', patches: [
    { file: D, from: "if (ended instanceof Stopped)", to: "if (error instanceof Stopped)" }, { file: D, from: "if (ended instanceof LandedAfterAll)", to: "if (error instanceof LandedAfterAll)" }] },
  one("T11", "I144", "가져온 요청이 어느 요청이었는지 잊음 (다른 요청까지 멈춤)", I, "FINGERPRINT.test(e.req ?? '')", "false"),
  one("T12", "I144", "가져온 요청의 누른 시각이 복구한 시각이 됨", I, "Number.isFinite(Date.parse(e.createdAt))", "false"),
  one("T13", "I144", "비교할 수 없는 요청을 같은 요청이라고 말함", V, "s.sameRequest === true ? 'earlierLandedHeld' : 'earlierLandedUnknown'", "'earlierLandedHeld'"),
  one("T14", "I144", "복구가 끝나도 실려 온 요청을 확인 중이라고 말하지 않음 (버튼이 켜짐)", S, "if (rs?.length) await changed(k, rs);", ""),
  one("T15", "I144", "풀 수 없는 값 하나가 백업 전체를 막음", E, "if ((err as Error)?.name === 'PrivateStateDecryptionError') return 'unreadable';", ""),
  one("T16", "I144", "일부만 담은 파일이라는 것을 파일에 적지 않음", E, "...(skipped.length ? { missing: skipped.length } : {}),", ""),
  one("T17", "I145", "안 들어갔다는 소식을 한 번만 말함", S, "inOrder([...rs, ...(await keepNews(rs))", "inOrder([...rs, ...((await keepNews(rs)), [] as News['gone'])"),
  one("T18", "I145", "확인을 눌러도 안 들어갔다는 소식이 계속 옴", S, "acknowledge: () => dropNews((x) => x.entry!.id === id)", "acknowledge: async () => {}"),
  one("T19", "I145", "다른 계약의 요청이 들어가도 안 들어갔다는 소식을 지움", S, "x.entry!.contractAddress.toLowerCase() === press.contractAddress.toLowerCase() && ", ""),
  one("T20", "I145", "다시 배포하는 동안 앞 거절 문장이 다시 옴", D, "(running > 0 && givenUp(r))", "false"),
  one("T21", "I146", "복구하면서 끝난 요청의 안 들어갔다는 소식을 남기지 않음", S, "const rs = await settleAll(); await keepNews(rs); restoredWith.calls = rs;", "const rs = await settleAll();"),
  one("T22", "I144", "손상된 관리 키 하나가 서명 키 목록 전체를 막음", W, "} catch (x) { if (!isDamaged(x)) throw x; /* named all the same, signingKeyMeta() says why */ }", "} catch (e) { throw e; }"),
  one("Y1", "I170", "결과를 못 들어도 그대로 두는 guard(holdUntold 끔)가 같은 바이트를 다시 보냄", G,
    "past.began === undefined || !holdUntold || !other.tx || was.reason", "past.began === undefined || !other.tx || was.reason"),
  one("Y2", "I170", "같은 요청인지 알 수 없어도 같은 바이트를 다시 보냄", G,
    "was.sameRequest !== true || byNode(other) || (!hasResult(other)", "was.sameRequest === false || byNode(other) || (!hasResult(other)"),
  one("Y3", "I170", "지켜보는 시간이 지난 뒤에도 같은 바이트를 고집함 (지갑이 끝내 안 받으면 영영 못 보냄)", G,
    "    if (!tookOnce(other) && refusedSettleMs - waitedSince(other, past.began, clock.mono(), clock.wall(), new Date(was.chainTime ?? NaN).getTime()) <= 0) return false;\n", ""),
  one("Y4", "I170", "저장된 상태가 그사이 바뀌었어도 옛 상태로 만든 바이트를 보냄", G,
    "if (!st.ok || st.shown !== undefined || st.hash !== other.prevHash) return false;", "if (!st.ok) return false;"),
  one("Y5", "I170", "결과를 일지에 못 담는 요청도 이어 보냄 (누름이 값을 못 줌)", G,
    " || (!hasResult(other) && !tookOnce(other))) return false;", ") return false;"),
  one("Y6", "I170", "이어 보낸 누름의 결과에 공개 값이 빠짐", G,
    "REFUSED_PUB.set(entry.id, built?.pub ?? {});", ""),
  one("Y7", "I170", "다시 넘긴 뒤 계정이 바뀌어 멈춘 누름을 \"보내지 않음\"이라고 말함", G,
    "const again = !sent.handed && (past.wait?.mine || past.wait?.took) ? past.wait.entry : undefined;", "const again = undefined as JournalEntry | undefined;"),
  { id: 'H1', rule: 'I174', name: '지갑이 받았던 같은 요청을 다른 요청이 지나간 뒤 새 거래로 또 보냄 (실행 중 검사도 뺌)', patches: [
    { file: G, from: "const tookOnce = (e: JournalEntry) => wasTaken(e) && !byNode(e);", to: "const tookOnce = (e: JournalEntry) => false && wasTaken(e) && !byNode(e);" }, NO_CHECK_TAKEN] },
  { id: 'H2', rule: 'I174', name: '같은 요청인지 알 수 없으면 새 거래로 보냄 (실행 중 검사도 뺌)', patches: [
    { file: G, from: "if (!tookOnce(s) || x.sameRequest === false) keys.push(s.key);", to: "if (!tookOnce(s) || x.sameRequest !== true) keys.push(s.key);" }, NO_CHECK_TAKEN] },
  one("H3", "I174", "저장된 상태가 그대로여도 같은 바이트를 넘기지 않고 붙들어 둠", G,
    "if (!(await canTakeBack(s, x, past))) throw canStillLand(s, x);", "if (true) throw canStillLand(s, x);"),
  one("H4", "I174", "넘길 때마다 거절됐다고 알린 요청도 지갑이 받았던 것으로 봄 (새 거래가 유효 시간까지 못 나감)", G,
    "await update(e, { refused: e.noResend, noResend: undefined });", "await update(e, { refused: e.noResend });"),
  one("H5", "I174", "일지에 두 벌이면 옆에 있는 옛 것이 대신 말함", G,
    "if (isSideKey(s.key) && !isLandedMark(s) && slotId === s.id)", "if (false)"),
  one("H6", "I174, I35", "되돌아가며 옆에 있는 거절된 요청에 표시하지 않음 (둘 다 착지해도 조용함)", G,
    "const ids = await markPassed([...aside, ...more.map((m) => m.s.key)], s, held);", "const ids: string[] = [];"),
  one("H7", "I174", "실행 중 검사가 지갑이 받았던 같은 요청을 못 알아봄", 'src/core/invariants.ts',
    "open.find((x) => wasTaken(x) && x.same !== false)", "open.find((x) => wasTaken(x) && x.same === true)"),
  one("H8", "I174", "언제까지 들어갈 수 있는지 화면이 말하지 않음", V,
    "s.reason === 'refused-until-ttl' && s.sameRequest !== false", "s.reason === 'refused-until-ttl' && false"),
  one("L1", "I171", "줄을 세우지 않음 (창 둘이 겹치면 Lace는 앞 요청에 답하지 않음)", S,
    "walletLine(env.locks ?? webLocks(), ", "walletLine(undefined, "),
  one("L2", "I171", "답하지 않는 지갑이 줄을 끝없이 쥠", L,
    "within(holdMs - (performance.now() - since), true, answered, gone, passed)", "within(2 ** 31 - 1, true, answered, gone, passed)"),
  one("L3", "I171", "그만둔 요청이 줄을 계속 쥠", L,
    "true, answered, gone, passed)", "true, answered, passed)"),
  // (either look alone is enough: both go)
  { id: 'L4', rule: 'I171', name: '기다리다 그만둔 요청을 차례가 오면 지갑에 물음', patches: [
    { file: L, from: "if (asked || over) return; asked = true;", to: "if (asked) return; asked = true;" },
    { file: L, from: "const mine = async () => { if (!over) await open();", to: "const mine = async () => { await open();" },
    { file: L, from: "while (!asked && !over)", to: "while (!asked)" }, { file: L, from: "if (other || asked || over)", to: "if (other || asked)" }] },
  one("L5", "I171", "잠금이 실패하면 지갑에 묻지 않음 (요청이 영영 멈춤)", L,
    "})().catch(go);", "})().catch(() => {});"),
  one("L6", "I171", "줄이 움직이지 않으면 끝없이 기다림", L,
    " later(waitMs, () => { void open().catch(go); });", ""),
  one("L7", "I171", "줄에서 스쳐 가는 요청도 기다린다고 말함", L,
    "t.tellMs ?? TELL_MS", "t.tellMs ?? 0"),
  one("L8", "I171", "배포는 줄에 서지 않음", D,
    ", ...(d.walletTurn ? { walletTurn: d.walletTurn } : {})", ""),
  one("L9", "I171", "키 교체는 줄에 서지 않음", S,
    "wallet: () => lined(timing()),", "wallet: () => ({ wallet: given.walletProvider, said: () => undefined, stop: () => {} }),"),
  one("L10", "I171", "cg.providers로 직접 부른 배포는 줄에 서지 않음", S,
    "providers: { ...providers, walletProvider: lined().wallet, ", "providers: { ...providers, "),
  one("L11", "I171", "다른 창을 기다린다고 말하지 않음", V,
    "stage === 'turn' ? saying(a, 'walletTurn', c) : ", ""),
  one("L12", "I171", "차례가 와서 물은 뒤에도 기다린다는 줄이 남음", L,
    "if (told) turn.waits(false);", ""),
  one("L13", "I120", "지갑에 물은 뒤 그만두면 늦게 온 답을 버림 (잡아 둔 코인을 풀지 않음)", L,
    "if (!asked) no(new Error('call-guard/start: this request ended", "no(new Error('call-guard/start: this request ended"),
  one("L14", "I171", "기다릴 만큼 기다린 요청이 새 창 위에 또 물음", L,
    "other = all.find((x) => timeOf(x) > 0);", "other = undefined as string | undefined;"),
  one("L15", "I171", "창을 넘겨준 요청에게 말하지 않음", L,
    "{ lost(); turn.passed?.(); }", "{ lost(); }"),
  one("L16", "I171, I192", "줄에서 기다리는 시간이 거래의 유효 시간과 같음", L,
    "Math.min(WAIT_MS, (t.ttlMs ?? Infinity) / 2)", "(t.ttlMs ?? Infinity)"),
  one("L17", "I120", "그만둔 키 교체가 늦게 받은 거래를 풀지 않음", L,
    "void answer?.then((tx) => o.release?.(tx)).catch(() => {}); ", ""),
  one("L18", "I171", "창을 넘겨준 요청의 문장이 그대로임", V,
    "stage === 'passed' ? saying(a, 'walletPassed', c) : ", ""),
  one("K1", "I192", "유효 시간이 거의 지난 거래의 승인을 받음", K,
    "check('wallet'); asked = true;", "asked = true;"),
  one("K2", "I192", "유효 시간이 거의 지난 거래를 넘김", G,
    "time.check('hand-over'); // I192", "// I192"),
  one("K3", "I192", "줄에서 기다리다 유효 시간이 다 돼도 차례가 올 때까지 말하지 않음", K,
    "if (!asked) no(new TooLateError(left(), 'wallet'));", ""),
  one("K4", "I192", "지갑이 준 거래의 더 짧은 유효 시간을 보지 않음", K,
    "life = Math.min(life!, own);", "life = life!;"),
  one("K5", "I192", "기기가 잠들어 멈춘 시계만 봄", K,
    "Math.max(now.mono - began.mono, now.wall - began.wall)", "(now.mono - began.mono)"),
  one("K6", "I192", "늦어서 안 보낸 까닭을 말하지 않음", V,
    "if (e instanceof TooLateError) return", "if (false) return"),
  one("E1", "I172", "midnight-js가 번호를 뺀 오류로 말함 (거절이 그냥 \"보내지 않았어요\")", G,
    "notSent(mine ?? (walletErr && typeof walletErr.err === 'object' && walletErr.err !== null && !wasNotSent(err) ? walletErr.err : err))", "notSent(mine ?? err)"),
  one("E2", "I172", "제출 단계의 거절을 \"보내지 않았어요\"라고 말함", V,
    "if (wasRefused(e)) return adviceForWallet(e, c, true) ?? pick({ advice: show('wallet-refused', c), sendAgain: true });", "if (wasRefused(e)) return adviceForWallet(e, c) ?? pick({ advice: show('wallet-refused', c), sendAgain: true });"),
  one("E3", "I172", "잠긴 지갑의 거절을 사람의 거절로 말함", L,
    "  ['locked', /\\b(un)?lock(ed)?\\b/i],\n", ""),
  one("E4", "I172", "\"blocked\"를 잠김으로 읽음", L,
    "/\\b(un)?lock(ed)?\\b/i", "/lock/i"),
  one("E5", "I172", "사이트를 허용하지 않는데 다시 누르라고 함", V,
    "case 'not-allowed': return a('not-sent', 'wallet-permission', false);", "case 'not-allowed': return a('not-sent', 'wallet-permission', true);"),
  one("E6", "I172", "제출 단계의 InvalidRequest가 앱의 잘못이라고 말하지 않음", V,
    "walletSaid(e) === 'invalid') return", "walletSaid(e) === 'no') return"),
  one("E7", "I172", "끊긴 지갑을 잠겼다고 말함", V,
    "case 'disconnected': return a('not-sent', 'wallet-disconnected', true);", ""),
  one("E8", "I172", "넘기지 않은 키 교체를 보내지 않았다고 말하지 않음", A,
    "...adviceForError(error instanceof NotSentError ? error : new NotSentError(String((error as Error)?.message ?? error), { cause: error }), ctx), error });", "...adviceForError(error, ctx), error });"),
  one("C1", "I173", "늘어날 DUST가 있어도 막음", P,
    "!zero(s.balance) || !zero(s.cap)", "!zero(s.balance)"),
  one("C2", "I173", "답하지 않는 지갑을 끝없이 기다림", P,
    "Promise.race([late, (async", "Promise.race([(async"),
  one("C3", "I173", "까닭을 모르는 오류도 연결이 끊긴 것으로 봄", P,
    "connectorError(e)?.code === 'Disconnected'", "true"),
  one("C4", "I173", "앞 요청이 열려 있어도 막음 (앞 결과를 못 듣고 이어 보내지도 못함)", S,
    "return stop && !open ?", "return stop ?"),
  one("C5", "I173", "배포는 점검하지 않음", S,
    "const no = await gated({ deploy: true }) ?? await stoppedFirst(deploys.guard, () => true); if (no) return no; ", "const no = await gated({ deploy: true }); if (no) return no; "),
  one("C6", "I173", "같은 네트워크를 대소문자가 달라 막음", P,
    ".toLowerCase() !== d.networkId.trim().toLowerCase()", " !== d.networkId"),
  one("C7", "I173", "증명 서버에 못 닿은 것을 증명 서버라고 말하지 않음", V,
    "why === 'network-down' && atProver(e)", "false"),
  one("C8", "I173", "0이라고 답하는 지갑이면 영영 못 보냄", P,
    "if (t - since < ms) return true;", "return true;"),
  one("C9", "I173", "0이라던 지갑으로 나간 뒤에도 0을 믿음", P,
    "if (let1) wrong = true;", ""),
  one("C10", "I173", "나간 것을 점검에 알리지 않음", S,
    "if (e.kind === 'beforeSubmit') dust.went();", ""),
  one("C11", "I173", "있다고 답한 뒤에도 앞서 센 시간을 이어 셈", P,
    "some(): void { since = undefined; let1 = false; }", "some(): void { let1 = false; }"),
  one("T10", "I141", "소식이 어느 누름인지 말하지 않음", V, "a.kind !== 'show' || Number.isNaN(d.getTime())", "true"),
];


// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-more-mutants-'));
  if (REF) execFileSync('tar', ['-x', '-C', dir], { input: execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test', 'package.json'], { cwd: PKG, maxBuffer: 1 << 30 }) });
  else {
    mkdirSync(join(dir, 'docs'));
    for (const d of [...COPIED, 'package.json']) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of [...TESTS, 'test/deploy.fixture.ts', 'test/authority.fixture.ts', 'test/start.fixture.ts', 'test/fast-kdf.ts', 'test/virtual-clock.ts', 'test/virtual-level.ts']) cpSync(join(PKG, f), join(dir, f));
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
  say(`call-guard mutation check: key replacement, node refusal, releaseUnsent, batch (I100-I130), ${new Date().toISOString()}`);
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
