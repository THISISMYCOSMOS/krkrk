// Mutants of the rule that one read or write that failed, or did less than it was asked, never becomes a verdict (I332-I338).
// Same harness as test/node.mutants.ts: each one is applied to a TEMPORARY COPY and is caught when a test of its own fails there.
//
//   node test/io.mutants.ts                          # copy the working tree
//   node test/io.mutants.ts --ref HEAD --log test/logs/io-mutants.txt
//   node test/io.mutants.ts --only W1,K2 | --check-sites | --jobs 1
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

const C = 'src/inflight.ts', L = 'src/lock/lockfile.ts', V = 'vault/vault.ts', B = 'start/backup.ts', K = 'start/filelocks.ts', I = 'start/index.ts', O = 'start/othertab.ts';
const one = (id: string, rule: string, tests: string, name: string, file: string, from: string, to: string): Mutation => ({ id, rule, name, tests: tests.split(', ').map((t) => t.replace(/^\S+/, (f) => `test/${f}.ts`)), patches: [{ file, from, to }] });

const MUTATIONS: Mutation[] = [
  one('GA1', 'I850', 'stress.back.unit I850', '백업이 기억한 값이 일지보다 옛것인지 다시 보지 않음', B, "point(of(slot)) !== was", 'false'),
  one('GA2', 'I850', 'stress.back.unit I850', '다시 읽을 때도 기억한 값을 씀', B, 'for (const k of out) late.add(k);', ''),
  one('GA3', 'I850', 'stress.back.unit I850', '바뀐 자리를 다시 담지 않음', 'portable/export.ts', 'await take(targets.filter((t) => late.has(t.key)', 'await take(targets.filter((t) => false && late.has(t.key)'),
  { id: 'GA4', rule: 'I851', name: '배포 기록보다 먼저 저장된 것의 목록을 읽음', tests: ['test/stress.back.unit.ts I851'], patches: [{ file: 'portable/export.ts', from: "  const skipped: ExportResult['skipped'] = [];", to: "  const skipped: ExportResult['skipped'] = [], early = await vault.list();" }, { file: 'portable/export.ts', from: 'const l = await vault.list();', to: 'const l = early;' }] },
  one('GA5', 'I371', 'stress.back.unit I371', '백업마다 모든 값을 다시 읽음', B, "point(of(slot)) !== was", 'true'),
  one('SB2', 'I368', 'stress.back.unit I368', '파일을 다시 복구하면 저장소에 대한 물음을 잊음', B, "if (r.ok && asked_?.what === 'store') toldParted ??= asked_;", ''),
  one('SB3', 'I369', 'stress.back.unit I369', '확인을 기다리는 요청에도 시각을 말함', B, "if (when) Object.assign(s, { what: 'restoreAsks', when });", ''),
  one('SB4', 'I370', 'stress.back.unit I370', '파일을 기다리는 요청과 백업 단추가 서로 기다림', B, "if (atHand) { for (const f of [...atHand.ends]) f('no');", "if (atHand) {"),
  one('SB5', 'I371', 'stress.back.unit I371', '열린 기록을 하나씩 차례로 물음', 'src/guard.ts', 'const ASK_AHEAD = 8,', 'const ASK_AHEAD = 1,'),
  one('SB6', 'I371', 'stress.back.unit I371', '저장된 값을 누를 때마다 모두 다시 읽음', 'vault/vault.ts', 'const READ_MS = 300_000,', 'const READ_MS = 0,'),
  one('SBS', 'I371', 'vault.unit I371', '다른 탭이 쓴 값을 옛것으로 알고 있음', 'vault/vault.ts', 'if (!told && isValue(r)) await wrote(r);', ''),
  one('SBT', 'I371', 'vault.unit I371', '밀려난 줄을 안 바뀐 것으로 봄', 'vault/vault.ts', 'x.n + 1 >= first', 'true'),
  one('SBV', 'I371', 'vault.unit I371', '공식 가져오기가 적기 전에 값을 씀', 'vault/vault.ts', '{ await slot.index(); await wrote(slot.metaRow); }', '{ await slot.index(); }'),
  one('SBW', 'I371', 'vault.unit I371', '서명 열쇠 가져오기가 적기 전에 값을 씀', 'vault/vault.ts', "was.set(slot, await settle(slot));\n        await beforeImport(slots);", "was.set(slot, await settle(slot));"),
  one('SBU', 'I371', 'vault.unit I371', '값을 쓴 뒤에야 쓴 것을 적음', 'vault/vault.ts', 'if (!told && isValue(r)) await wrote(r); return whole(metaView.set(r, v)); };', 'await whole(metaView.set(r, v)); if (told && isValue(r)) await wrote(r); };'),
  one('QD1', 'I380', 'whole.unit I380 a file saved', '빠진 것이 있는 파일도 그 기기가 가진 것 전부로 침', B, "(!!from || (!report.missing && !s.notes?.includes('otherKey')))", '(!!from || !!report)'),
  one('QD2', 'I380', 'whole.unit I380 the same of', '비공개 상태가 없는, 막 시작한 요청이 파일에 없다고 세지 않음', 'portable/export.ts', "(e.phase === 'reserved' || e.phase === 'built')).length", 'false).length'),
  one('QD3', 'I381', 'whole.unit I381', '다시 만든 배포의 새 거래를 이미 있는 것으로 봄', 'portable/import.ts', 'const both = dev ? bothOf(dev, e) : null;', 'const both = null as JournalEntry | null;'),
  one('QD4', 'I382', 'whole.unit I382', '봉투의 서명 키가 달라도 묻지 않고 덮음', B, 'settled, fate, !!from);', 'settled, fate);'),
  one('QD7', 'I383', 'found.unit F21b', '더 많이 한 이 기기의 단계 기록도 사람에게 물음', B, 'd.keeps(id!, s.device, s.backup)', 'false'),
  one('QD5', 'I384', 'whole.unit I384', '두 기기에서 한 같은 요청을 말하지 않음', 'portable/import.ts', 'row.sideBySide = true;', ''),
  one('SB1', 'I367', 'stress.back.unit I367', '다른 기기가 이어받은 봉투에서도 이 기기가 멈춘 요청을 빼고 들임', B, 'stopped: (id) => own_ && ', 'stopped: (id) => '),
  one('SB7', 'I367', 'portable.verdicts', '이 기기에서 이미 나갔고 백업이 모르는 요청도 같은 기록으로 봄', 'portable/import.ts', '(open.get(slot.key)!.carried || asides.some((e) => e.id === open.get(slot.key)!.id)) && ', ''),
  one('W1', 'I332', 'io.unit', "디스크가 일부만 받았는데 다 적은 것으로 침", L, "'write' }); i += n; }", "'write' }); break; }"),
  one('W2', 'I332', 'io.unit', "디스크가 하나도 안 받았는데 적은 것으로 침", L, "if (!(n > 0)) throw", "if (!(n > 0)) return; if (0) throw"),
  one('W3', 'I332', 'io.unit', "동전 목록을 못 읽으면 빈 목록으로 봄", 'src/inflight.ts', "const raw = readOrNull(this.file); if (raw === null) return [];", "let raw: string | null = null; try { raw = readOrNull(this.file); } catch { /* */ } if (raw === null) return [];"),
  one('PC1', 'I560', 'password.unit I560', "저장소만 바꾼다는 말 없이도 비밀번호를 바꿈", V, "if (o?.onlyStore !== true) throw keeps(", "if (0) throw keeps("),
  one('PC2', 'I560', 'password.unit I560', "시작 길에서 비밀번호를 바꿈", V, "changePassword: { value: async () => { throw keeps('changePassword'); } }, ", ''),
  one('PC3', 'I561', 'inflight.unit I561', "받은 목록 파일의 권한을 바꿈", C, "chmodSync(tmp, is.mode & 0o777);", ''),
  one('PC4', 'I562', 'doors.unit', "친 꼴 그대로만 열어 봄", V, "const forms = passwordForms(o?.password ?? await opts.password()), no", "const forms = [o?.password ?? await opts.password()], no"),
  one('PC5', 'I563', 'password.unit I563', "소금이 없어진 것을 말하지 않음", 'src/journal/file.ts', "&& lost && (this.lost = new Map(names.map((f) => [f.slice(0, -6), readOrNull(path.join(dir, f)) ?? ''])))) process", "&& 0) process"),
  one('PC6', 'I564', 'password.unit I564', "지키지 못하는 payFees를 말없이 버림", 'start/transfer.ts', "if ('payFees' in spec &&", "if (0 && 'payFees' in spec &&"),
  one('QA1', 'I570', 'told.unit', "앞서 말한 항목이면 약속한 settled 사건을 안 보냄", 'src/guard.ts', "if (v === null || v === BUSY || !joined) emit(", "if (v !== null && v !== BUSY && !joined) emit("),
  one('QA2', 'I570', 'told.unit', "없어진 항목을 들어갔다고 말함", 'src/guard.ts', "?? { outcome: 'busy', detail: 'another call, tab", "?? { outcome: 'stored', detail: 'another call, tab"),
  one('QA3', 'I571', 'form-read.unit I571', "못 읽은 자리에 첫 데이터를 만듦", I, "if (e instanceof VaultStateMissingError) return true; throw e;", "return e instanceof VaultStateMissingError;"),
  one('QA4', 'I572', 'form-read.unit I572', "배포의 두 유니코드 꼴을 두 배포로 봄", 'start/deploy.ts', "[...new Set(inForms(x).map(H))]", "[H(x)]"),
  one('QA5', 'I572', 'form-read.unit I572', "거절된 배포를 그때의 꼴로 견주지 않음", 'start/deploy.ts', "if (!again && refused.length && asked.length > 1)", "if (false)"),
  one('QA6', 'I572', 'form-read.unit I572', "앞 판이 적은 kind의 꼴을 안 봄", 'start/deploy.ts', "|| (hasNoState(id) && sameName(e.privateStateId, id))", ""),
  one('QA7', 'I573', 'form-read.unit I573', "잘린 파일을 다른 비밀번호라고 함", 'start/files.ts', "?.name === 'OperationError'", " !== undefined"),
  one('QA8', 'I573', 'form-read.unit I573', "다른 판의 check를 지움", 'start/files.ts', "if (bad && !any && noBox(was!))", "if (bad && !any)"),
  one('QA9', 'I574', 'form-read.unit I574', "못 읽은 일지를 없는 것으로 읽음", 'start/transfer.ts', "going !== undefined || onward /*", "null /*"),
  one('QA10', 'I551', 'found.unit F63', "참여하는 사이에 요청이 비운 자리를 처음 온 사람의 빈자리로 말함", I, "if (j.ok || j.advice.code !== 'state-missing' || spec", "if (true || spec"),
  one('PC7', 'I565', 'support.unit', "진단 묶음에서 칸을 말없이 뺌", 'support/schema.ts', "cancelled: str, carried: { type: 'boolean' },", ''),
  one('MB1', 'I527', 'inflight.unit I527', "남이 심은 폴더를 제 것으로 씀", C, "(s.uid !== me || (s.mode & 0o022))", "false"),
  one('MB2', 'I527', 'inflight.unit I527', "목록이 아닌 파일을 빈 목록으로 봄", C, "if (!Array.isArray(all)) throw new Error('it holds no list'); return all;", "return Array.isArray(all) ? all : [];"),
  one('MB3', 'I527', 'inflight.unit I527', "못 읽는 기록이 있는데 겹침이 없다고 함", C, "known.length === others.length", "true"),
  one('MB4', 'I527', 'inflight.unit I527', "코인을 알 수 없는 기록을 읽은 것으로 침", C, "&& names(e.zswap) && names(e.dust)", ""),
  one('MB5', 'I527', 'inflight.unit I527', "프로세스마다 다른 파일이 될 경로를 받음", C, "if (!path.isAbsolute(this.given))", "if (0)"),
  one('MB6', 'I528', 'inflight.unit I528', "같은 호출이 제 코인과 겹친다고 함", C, "others = all.filter((e) => e !== mine)", "others = all"),
  one('MB7', 'I528', 'inflight.unit I528', "돌아온 거래가 겹치면 그 코인과 늦은 기한을 안 적음", C, "if (clear || mine)", "if (clear)"),
  one('MB8', 'I528', 'inflight.unit I528', "다시 보내는 바이트의 코인을 안 잡음", 'src/guard.ts', "try { await claimCoins(e, info, Date.parse(e.ttl!), time.getTime()); }", "try { /* */ }"),
  one('MB9', 'I528', 'inflight.unit I528', "아직 갈 수 있는 항목의 코인을 놓음", 'src/guard.ts', "const mine = !sent.handed && ownErr ? ownErr.err : undefined;", "await freeCoins(entry.id); const mine = !sent.handed && ownErr ? ownErr.err : undefined;"),
  one('MB10', 'I528', 'inflight.unit I528', "돌아온 거래의 늦은 기한을 일지에 안 적음", 'src/guard.ts', "if (more) await update(entry, { txIds: info.txIds, ttl });", ""),
  one('MB11', 'I529', 'inflight.unit I529', "기기 시계로 코인을 풂", 'src/guard.ts', "here.time ? here.time.getTime() + clock.mono() - hereAt :", "0 ? 0 : here.time ? clock.wall() :"),
  one('MB12', 'I529', 'inflight.unit I529', "코인이 영영 안 풀림", C, "e.ttl >= 1e12 && e.ttl <= now", "false"),
  one('MB13', 'I529', 'inflight.unit I529', "시계가 뒤로 가면 잠금을 그만큼 기다림", C, "if (performance.now() - first > STALE_MS) return true;", ""),
  one('MB14', 'I529', 'inflight.unit I529', "시계가 앞으로 가면 일하는 쪽의 잠금을 깸", C, "(is === 'unknown' && Date.now()", "(Date.now()"),
  one('MB15', 'I529', 'inflight.unit I529', "그만둔 죽은 호출의 코인이 기한까지 잡혀 있음", 'src/guard.ts', "await journal.remove(key, seen.id); await freeCoins(seen.id);", "await journal.remove(key, seen.id);"),
  one('NB1', 'I535', 'inflight.unit I535', "이어 갈 거래를 지금 못 보내면 새 거래를 만듦", 'src/guard.ts', "if (!r?.sent) throw heldRefused(other, was, r);", "if (!r?.sent) return false;"),
  one('NB2', 'I535', 'inflight.unit I535', "계정을 잠깐 못 물으면 새 거래를 만듦", 'src/guard.ts', "if (!st.ok) throw otherAccount(st, 'not sent');", "if (!st.ok) return false;"),
  one('NB3', 'I536', 'balance.unit I536', "늦게 온 '모자라요'를 거절로 안 적음", 'src/guard.ts', "...(walletRefused(payerErr(no)) ? { payer: true }", "...(walletRefused(no) ? { payer: true }"),
  one('NB4', 'I537', 'inflight.unit I537', "identity()가 없으면 기기 시계로 코인을 풂", 'src/guard.ts', ": await seenTime({ ...entry, txIds: info.txIds, ttl })", ": clock.wall()"),
  one('PA1', 'I540', 'identity.unit I540', "두 유니코드 꼴의 인자를 다른 요청으로 봄", 'src/core/request.ts', "const t = of(NFC), before", "const t = given, before"),
  one('PA2', 'I540', 'identity.unit the identity', "전 판이 적은 항목의 글자 꼴을 안 봄", 'src/core/request.ts', "[r.text, ...(r.before ?? [])].some", "[r.text].some"),
  one('PA3', 'I540', 'identity.unit a payment', "결제 이름의 두 꼴을 두 결제로 봄", 'start/transfer.ts', "= spellings(paymentId).map(", "= [paymentId].map("),
  one('PA4', 'I540', 'identity.unit their name', "단계 이름의 두 꼴을 두 묶음으로 봄", 'start/steps.ts', "const all = spellings(name).map(", "const all = [name].map("),
  one('PA5', 'I540', 'inflight.unit I540', "patchState가 넣은 글자의 꼴이 다르면 새 거래를 만듦", 'src/guard.ts', " || canonical(with_).normalize('NFC') === canonical(now).normalize('NFC') /* I540 */", ""),
  one('PA6', 'I541', 'identity.unit I541', "거절된 요청이 안 들어갔는데도 둘 다 들어갔을 수 있다고 함", 'src/core/decide.ts', "&& o.pastLanded === true", ""),
  one('PA7', 'I541', 'calltx.unit', "둘 다 들어갔는데 말하지 않음", 'src/core/decide.ts', "&& o.pastLanded === true", "&& false"),
  one('PA8', 'I541, I582', 'keep.unit I582', "사람이 정한 거절된 요청이 들어갔던 것을 잊음", 'src/guard.ts', "if (s?.id !== id) return true;", "if (s?.id !== id) continue;"),
  one('PA9', 'I542', 'inflight.unit I542', "첫 넘김에 늦게 온 거절이 둘째 넘김의 코인을 풂", 'src/guard.ts', "if (no && await journal.get(e.key).then((x) => x?.id !== e.id || (x.resent ?? 0) <= nth, () => false))", "if (no)"),
  one('PA10', 'I542', 'identity.unit I542', "잠깐 못 이은 요청에 몇 분을 기다리라고 함", 'start/advice.ts', "const now = !!s.sameRequest && !!s.entry && !wasTaken(s.entry);", "const now = false;"),
  one('PA11', 'I543', 'identity.unit I543', "다른 판의 봉투를 틀린 비밀번호라고 함", 'src/core/types.ts', "const envelope = !form && ", "const envelope = false && "),
  one('PA12', 'I544', 'identity.unit I544', "다른 pid 공간의 주인을 죽었다고 함", 'src/lock/owner.ts', "if (!sameSpace(o)) return 'unknown';", ""),
  one('PB1', 'I550', 'unread-once.unit I550', "같은 배포인지 못 재면 새 계약을 만듦", 'start/deploy.ts', "catch (cause) { throw new Stopped(no({ advice: deploymentUnread", "catch (cause) { continue; throw new Stopped(no({ advice: deploymentUnread"),
  one('PB2', 'I552', 'unread-once.unit I552', "기다리는 배포가 둘일 때 가장 새것의 시각만 말함", 'start/deploy.ts', "Math.max(...waits.map((r) => minutesOf(r) ?? ctx.minutes ?? 12))", "minutesOf(waits[0])"),
  one('PB3', 'I551', 'says.unit I551', "요청이 비운 데이터를 앱이 지운 것으로 읽음", 'start/removed.ts', "=== ABSENT && !r.device.ended;", "=== ABSENT;"),
  { ...one('PB4', 'I553', 'authority.unit I553', "기다린 끝을 넘겨 하나씩 물음", 'start/authority.ts', "Math.max(0, end - performance.now())", "Math.max(1_000, by - performance.now())"), patches: [{ file: 'start/authority.ts', from: "Math.max(0, end - performance.now())", to: "Math.max(1_000, by - performance.now())" }, { file: 'start/authority.ts', from: "await Promise.all(fresh.map(async ({ next: x }) => { seen.set(x, await read(d.chain.observe(x.txIds, { until: x.ttl + margin, since: x.since }))); }));", to: "for (const { next: x } of fresh) seen.set(x, await read(d.chain.observe(x.txIds, { until: x.ttl + margin, since: x.since })));" }] },
  one('PB5', 'I554', 'version.unit I554', "다른 탭에 서 있는 요청에 시각을 약속함", I, "held ? versionHeld(ctx) : ", ""),
  one('PB6', 'I554', 'version.unit I554', "다른 탭의 안 보낸 배포를 확인 중이라고 함", 'start/deploy.ts', "...(unsent(r) ? { unsent: true } : {})", ""),
  one('PB7', 'I555', 'node-calls.unit I555', "한 번 부르고 끝나는 프로그램이 들은 것을 잊음", B, "const hearNow = async (what: string) => { if (!itself) await hear(what); }", "const hearNow = async (_: string) => {}"),
  one('PB8', 'I555', 'node-calls.unit I555', "다음번에는 다시 말하지 않음", B, "{ ...unheard(k, 'lost'), other: at === 'store' ? 'device' : 'folder' }", "{ ...k, heard: ['lost'], other: at === 'store' ? 'device' : 'folder' }"),
  one('PB9', 'I556', 'node-calls.unit I556', "공유 폴더 자리에 윗폴더까지 만듦", 'start/node.ts', "mkdirSync(b, { mode: 0o700 })", "mkdirSync(b, { recursive: true, mode: 0o700 })"),
  one('PB10', 'I556', 'node-calls.unit I556', "공유가 돌아와도 다시 안 봄", 'start/node.ts', "store = folderStore(b, ready, wrote);", "{ const gone = !existsSync(b); store = folderStore(b, () => { if (gone) throw new Error('away'); }, wrote); }"),
  one('RA1', 'I580', 'lockend.unit I428, keep.unit I580', "공간이 없는 기록을 다른 공간의 것으로 봄", 'src/lock/owner.ts', "!o.space || o.space === SPACE", "o.space === undefined || o.space === SPACE"),
  one('RA2', 'I581', 'keep.unit I581', "다른 컨테이너의 쥠을 이 컨테이너가 켜진 때로 잼", 'src/journal/file.ts', "&& sameSpace(r) && r.at", "&& r.at"),
  one('RA3', 'I582', 'keep.unit I582', "안 들어간 거절된 요청을 지나간 요청의 목록에서 안 뺌", 'src/guard.ts', "try { await strike(e); }", "try { /* */ }"),
  one('RA4', 'I582', 'keep.unit I582', "못 뺐는데도 거절된 요청의 항목을 지움", 'src/guard.ts', "const rm = unstruck ?", "const rm = false ?"),
  one('RA5', 'I582', 'keep.unit I582', "다른 탭이 뺀 것을 나중의 쓰기가 되살림", 'src/guard.ts', "struck = e.passedRefused.filter((x) => !now.passedRefused?.includes(x));", ";"),
  one('RA6', 'I582', 'keep.unit I582', "못 읽은 항목을 없는 것으로 봄", 'src/guard.ts', "let s = await journal.get(sideKey(slot, id)); if", "let s = await journal.get(sideKey(slot, id)).catch(() => null); if"),
  one('RA7', 'I583', 'keep.unit I583', "횟수가 없는 다른 판의 봉투를 손상이라고 함", 'src/core/seal.ts', "(o.kdf === 'pbkdf2-sha256' && (!Number", "(true && (!Number"),
  one('RA8', 'I584', 'node-calls.unit I556', "빈 자리에 백업 폴더를 새로 만들고 씀", 'start/node.ts', "if (gone) { if (!away)", "if (false) { if (!away)"),
  one('RA9', 'I584', 'node-calls.unit I556', "돌아가는 동안 자리가 비워진 것을 안 봄", 'start/node.ts', "const has = backupsIn(b); let fresh", "if (seen) return; const has = backupsIn(b); let fresh"),
  one('RA10', 'I584', 'node-calls.unit I556', "앞 판의 dir에서 백업이 있었던 것을 안 물음", 'start/node.ts', "if (k?.there !== true) return false;", "return false;"),
  one('RA11', 'I585', 'keep.unit I585', "고른 폴더가 비어 돌아온 것을 '아직 안 씀'으로 봄", 'start/autofile.ts', "return wrote ? 'lost' : 'on'; }", "return 'on'; }"),
  one('RA12', 'I585', 'keep.unit I585', "비어 돌아온 폴더에 씀", 'start/autofile.ts', "if (!some && known?.wrote?.length) throw", "if (false) throw"),
  one('RA13', 'I586', 'form-read.unit I586', "비공개 데이터를 친 꼴 그대로 견줌", 'start/deploy.ts', "H(asked ? inForms(x)[0] : x)", "H(x)"),
  one('RA14', 'I586', 'again.unit', "첫 원장의 글자 꼴이 다르면 새 계약을 만듦", 'start/again.ts', "if (asked) s.data = new ContractState().data;", ""),
  one('SA1', 'I590', 'doors.unit', "비밀번호의 길이를 친 꼴로 셈", 'src/core/password.ts', "passwordForm(typed).length < 12", "typed.length < 12"),
  one('SA2', 'I590', 'doors.unit', "공식 내보내기를 친 꼴로 봉함", V, "return go({ ...o, password: passwordForm(o.password) });", "return go(o);"),
  one('SA3', 'I590', 'doors.unit', "바꾼 비밀번호를 친 꼴로 둠", V, "lvl.changePassword(asStored(oldP), async () => passwordForm(await newP()), o)", "lvl.changePassword(asStored(oldP), newP, o)"),
  one('SA4', 'I590', 'doors.unit', "꼴을 찾는 동안 빈 저장소를 시작함", V, "if (probing && k === OWN", "if (0 && k === OWN"),
  one('SA5', 'I590', 'doors.unit', "보관 파일을 친 꼴로 봉함", V, "const password = passwordForm(typeof o.password === 'function' ? await o.password() : o.password);", "const password = typeof o.password === 'function' ? await o.password() : o.password;"),
  one('SA6', 'I590', 'doors.unit', "옮기는 파일을 친 꼴로 봉함", 'portable/export.ts', "  o = { ...o, password: passwordForm(o.password) }; // I590\n", ""),
  one('SA7', 'I591', 'keep.unit I591', "소금이 아닌 것을 소금으로 씀", 'src/journal/file.ts', "return isSalt(s) ? s : null;", "return s ?? null;"),
  one('SA8', 'I591', 'keep.unit I591', "소금이 없어진 사본에 새 소금을 말없이 만듦", 'start/files.ts', "if (readdirSync(dir).some((x) => x === 'check'", "if (0 && readdirSync(dir).some((x) => x === 'check'"),
  one('SA9', 'I592', 'keep.unit I592', "쓰기 앞의 못 읽은 것을 '없음'으로 봄", 'src/guard.ts', "const now = await journal.get(e.key); /* I592", "const now = await journal.get(e.key).catch(() => null); /* I592"),
  one('SA10', 'I593', 'keep.unit I593', "뒤로 맞춘 시계를 끝없이 믿음", 'src/lock/owner.ts', "return mono - first > ms; }", "return false; }"),
  one('SA11', 'I594', 'keep.unit I594', "주인이 없는 항목에서 넘어짐", 'src/lock/owner.ts', "  if (!o || typeof o !== 'object') return 'unknown';", ""),
  one('SC1', 'I620', 'shapes.unit', "앱이 갈아 끼운 submitTx를 요청이 안 거침", I, "return v(...a); } : v));", "return given.midnightProvider.submitTx.call(given.midnightProvider, ...a); } : v));"),
  one('SC2', 'I621', 'keep.unit I621', "처음 본 때를 한꺼번에 잊음", 'src/lock/owner.ts', "SEEN.delete(SEEN.keys().next().value!);", "SEEN.clear();"),
  one('SC3', 'I622', 'keep.unit I622', "되돌리는 중인 소금을 상한 것으로 봄", 'src/journal/file.ts', "  settled(f);\n", ""),
  one('SC4', 'I622', 'keep.unit I622', "앞서 치운 소금을 덮음", 'src/journal/file.ts', "for (let i = 2; existsSync(n); i++)", "for (let i = 2; false; i++)"),
  one("UB1", "I640", "firstinput.unit I640", "인자의 지문을 안 적음", "src/core/request.ts", "${r.args === undefined ? '' : `.${mac(key, r.args)}`}", ""),
  one("UB2", "I640", "firstinput.unit I640", "이어 보낸 것이 앞의 값이라고 안 함", "src/guard.ts", "const first = otherInput(e, request, past.other === true) ?", "const first = false ?"),
  one("UB3", "I640", "firstinput.unit I640", "patchState만 다른 것을 못 봄", "src/guard.ts", "past.other = !(await same().catch(() => false));", "await same().catch(() => false);"),
  one("UB4", "I640", "firstinput.unit I640", "멈춘 답이 말하지 않음", "start/advice.ts", "return x?.settled?.firstInput || x?.firstInput ?", "return x?.firstInput ?"),
  one("UB5", "I640", "firstinput.unit I640", "견줄 수 없는데 다르다고 함", "src/core/request.ts", "m![3] !== undefined && r.args !== undefined && mac(m![1], r.args) !== m![3]", "mac(m![1], r.args ?? '') !== m![3]"),
  one("UB6", "I640", "firstinput.unit I640", "단계의 답에 안 실림", "start/steps.ts", "...(first ? { earlier: first } : {})", ""),
  one("UB7", "I640", "firstinput.unit I640", "다른 값의 배포를 말하지 않음", "start/deploy.ts", "e?.id === landed.entry!.id && sameAsked(e, asked) === false", "false"),
  one("UB8", "I641", "support.unit", "Node의 큰 번호만 봄", "support/bundle.ts", "major > 22 || (major === 22 && minor >= 18)", "major >= 22"),
  one("UB9", "I642", "support.unit", "못 읽은 폴더를 없다고 함", "src/journal/file.ts", "if (err?.code === 'ENOENT' || err?.code === 'ENOTDIR') return 'missing'; throw err;", "return 'missing';"),
  one("UB10", "I642", "support.unit", "안 읽은 목록을 말하지 않음", "support/bundle.ts", "...(notRead === undefined ? {} : { entriesNotRead: notRead }), ", ""),
  one("UB11", "I643", "keep.unit I643", "날짜가 안 되는 시각을 받음", "src/chain/never.ts", "if (Number.isNaN(at.getTime()))", "if (false)"),
  one("UB12", "I644", "keep.unit I644", "IndexedDB에서 앞서 치운 소금을 덮음", "src/core/opening.ts", "for (let i = 2; await there(n); i++)", "for (let i = 2; false; i++)"),
  one("UB13", "I645", "keep.unit I644", "IndexedDB 일지가 소금이 없어진 것을 말하지 않음", "src/journal/indexeddb.ts", "if (some) { warn(", "if (some) { void ("),
  one("UB14", "I645", "keep.unit I644", "소금 탓을 비밀번호 탓이라고 함", "src/core/types.ts", "all.includes(SALT_LOST) ?", "false ?"),
  one("UB15", "I646", "keep.unit I646", "지켜본 시간을 한꺼번에 잊음", "src/journal/file.ts", "WATCHED.delete(WATCHED.keys().next().value!);", "WATCHED.clear();"),
  one('SB1', 'I600', 'held.unit table:', "비공개 데이터가 있는 계약의 단계가 백업보다 먼저 감", B, "!!at.steps || !!at.step || (plain", "!!at.steps || (plain"),
  one('SB2', 'I600', 'held.unit table:', "그 단계가 지갑 창 뒤에야 멈춤", I, "&& await isStep(o) ? { deploy: true as const } : {}) });", "&& await isStep(o) ? {} : {}) });"),
  one('SB3', 'I600', 'held.unit table:', "strict: true인 손 파일에서 단계마다 새 파일과 새 누름이 듦", I, "? { plain: true as const } : {}) /* (I600", "? {} : {}) /* (I600"),
  one('SB4', 'I602', 'held.unit I602', "복구의 문장이 누르라는 말을 덮음", I, "return withAsks(r, await afterRestore(r.ok || !!r.report?.rows.some((x) => x.changed)));", "await afterRestore(r.ok || !!r.report?.rows.some((x) => x.changed)); return r;"),
  one('SB5', 'I603', 'held.unit I603', "아직 안 보낸 요청에 끝나는 시각을 약속함", B, "if (on.some(unsent)) return { code: 'previous-call-open', what: 'backupHeldUnsent', forGood: false };", ""),
  one('SB6', 'I603', 'held.unit I603', "일부만 담은 파일에서는 시각을 약속함", B, "...(b.left?.what === 'backupHeldUnsent' ? { what: 'partialUnsent' as const } : {}), ", ""),
  one('SB9', 'I604', 'held.unit I604', "백업의 시각을 파일 이름과 다르게 말함", B, "< 120_000) ? new Date(", "< 0) ? new Date("),
  one('SB8', 'I604', 'held.unit I604', "시계가 틀린 기기의 시각을 말함", B, "< 120_000) ? new Date(", ">= 0) ? new Date("),
  one('BD1', 'I720', 'held.unit I720', "멈춘 체인의 시각을 만든 시각이라고 함", 'start/advice.ts', "/:\\d\\dZ$/.test(num.when) ? OR_LATER", "0 ? OR_LATER"),
  one('W4', 'I332', 'io.unit', "못 읽은 것을 한 번만 물음", 'src/core/again.ts', "if (i === 2 || no(err)) throw err;", "throw err;"),
  one('J1', 'I334', 'io.unit', "지금 못 읽은 기록을 손상이라고 함", 'src/core/types.ts', "err instanceof JournalUnreadableError ? {} : { retry: true as const }", "{}"),
  one('J2', 'I334', 'io.unit', "못 읽은 기록이 있는 목록을 다 읽은 것으로 봄", 'src/core/again.ts', "if (u) throw new JournalNotReadError", "if (0) throw new JournalNotReadError"),
  one('J3', 'I334', 'faultsweep.unit browser open call | journal read', "다시 볼 때 못 읽은 기록을 손상이라고 알림", 'src/guard.ts', "const x = u.retry ? {", "const x = 0 ? {"),
  one('V1', 'I333', 'io.unit', "둘째 자리가 답하지 않으면 옛 기록을 줌", V, "const c = await askCopy(asideKey(ROW.r(name)))", "const c = await askCopy(asideKey(ROW.r(name))).catch(() => null)"),
  one('V2', 'I333', 'io.unit', "둘째 자리가 답하지 않으면 옛 값 위에 씀", V, "const c = await askCopy(copyKey(slot));\n    if (!c)", "const c = await askCopy(copyKey(slot)).catch(() => null);\n    if (!c)"),
  one('V3', 'I333', 'faultsweep.unit browser undoChange | store', "거절한 쓰기의 사본을 되돌리지 못하면 그대로 둠", V, "if (undo) { await undo(was);", "if (undo) {"),
  one('V4', 'I337', 'io.unit', "vault에 준 값을 앱의 객체 그대로 씀", V, "): T => (v === null || v === undefined || uncarried(v) ? asPressed(v) : decode<T>(encode(v)));", "): T => v;"),
  one('B1', 'I335', 'faultsweep.unit browser join after a restore that was cut off | store read while', "끊긴 복구의 표시를 못 읽으면 없다고 봄", B, "const mark = (await read())?.restoring; cutNow", "const mark = (await read().catch(() => null))?.restoring; cutNow"),
  one('B2', 'I335', 'faultsweep.unit browser restore from the store | store read while, faultsweep.unit browser takeOver | store read while', "이 기기의 저장소를 못 읽었는데 앱의 저장소가 답하지 않는다고 함", B, "if (!(error instanceof StoreError)) throw error; /* (I335", "/* (I335"),
  one('B3', 'I335', 'faultsweep.unit browser setUpBackup | store', "백업을 준비하다 이 기기에 못 적은 것을 앱의 저장소 탓으로 말함", B, "if (e instanceof StoreError) return not(); throw e;", "return not();"),
  one('B4', 'I335', 'faultsweep.unit browser forgetBackup | store', "백업을 지운 뒤 이 기기에 못 적었는데 못 지웠다고 함", B, "error instanceof StoreError ? say({ code: 'backup-store-unreachable', what: 'notForgotten' }) : unreadStore(error, ctx.lang)", "say({ code: 'backup-store-unreachable', what: 'notForgotten' })"),
  one('B5', 'I335', 'faultsweep.unit browser forgetBackup | store read while', "백업 기록을 못 읽으면 백업이 없었다고 함", B, "try { k = await read(); } catch (error) { return unreadStore(error, ctx.lang); } const drop", "k = await read().catch(() => null); const drop"),
  one('P1', 'I336', 'io.unit', "못 적은 결제 소식을 버림", 'start/transfer.ts', "return k?.gone ?? []; } catch { return all([]); }", "return k?.gone ?? []; } catch { owed = []; return []; }"),
  one('K1', 'I338', 'io.unit', "못 치운 잠금 파일을 다시 치우지 않음", K, "owed.set(owes(f, holds), [f, holds]);", "if (0) owed.set(owes(f, holds), [f, holds]);"),
  one('K2', 'I338', 'io.unit', "제가 못 치운 줄 뒤에 섬", K, ".filter((f) => !owed.has(owes(path.join(q, f))))", ""),
  one('K3', 'I338', 'io.unit', "제가 못 치운 문 앞에서 끝없이 기다림", K, "dark = undefined; else stuck(owing); }", "dark = undefined; }"),
  one('K4', 'I338', 'io.unit', "다른 실패가 치울 파일을 잊게 함", K, "`${f}\\n${holds}`", "f"),
  one('K5', 'I338', 'io.unit', "만들어졌는데 오류만 온 잠금을 모르는 채 둠", L, "if (data !== '' && readFileSync(final, 'utf8') === data) return true;", ""),
  one('N1', 'I335', 'faultsweep.unit node joinAsNew | store write, faultsweep.unit node open call | other', "디스크 오류를 권한 문제라고 말함", 'start/node.ts', "NOT_OURS.has(e?.code) ? no(", "true ? no("),
  // what the three lanes only do together (docs/fixes/merge3.md)
  one('Y2', 'I352', 'faultsweep.unit browser two tabs call | list read on | 15', "두 번째 탭이 디스크가 한 번 답하지 않으면 기다리기를 그만둠", O, "catch { await tick(); if (over()) return undefined; } } };", "catch { return undefined; } } };"),
  one('Y3', 'I352', 'faultsweep.unit node two tabs pay | locks write on | 495', "\"지금은 모름\"을 다른 탭이 끝난 것으로 봄 (결제·단계)", I, "if (!r || r.outcome === 'offline') {", "if (!r) {"),
  one('Y4', 'I352', 'faultsweep.unit node two tabs call | locks write on | 1125', "\"확인 중\"을 다른 탭이 끝난 것으로 봄 (호출)", I, "(its.some((r) => view(r).advice.kind === 'show') || 'open')", "true"),
  one('Y5', 'I352', 'faultsweep.unit node two tabs call | store read while | 1', "안 보내고 \"다시 눌러 주세요\"라고 한 누름 뒤의 누름을 새 바람으로 봄", I, "else if (asksOn({ ok: false, ...said })) how = 'away';", ""),
  one('Y6', 'I361', 'steps.unit', "단계의 거래를 못 적었는데 보냄", 'start/steps.ts', "if (me.run.going.some((g) => !g.txIds)) throw new NotNotedError(cause);", ""),
  one('Y7', 'I361', 'faultsweep.unit browser press steps | store write on | 50', "적지 못해 멈춘 단계를 지갑이 거절했다고 말함", 'start/advice.ts', " || y instanceof NotNotedError); return x", "); return x"),
  one('Y8', 'I356', 'faultsweep.unit browser bring back by the button | store write', "지운 데이터를 서명 키보다 먼저 되돌림", 'start/removed.ts', "await keyBack(vault, address); return vault.putBack(address, id, true);", "const r = await vault.putBack(address, id, true); await keyBack(vault, address); return r;"),
];

// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault', 'start', 'support', 'flow', 'docs/START.md', 'docs/START.en.md', 'docs/START-NODE.md', 'docs/status', 'examples', 'bin'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-io-mutants-'));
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
  say(`call-guard mutation check: one read or write that failed (I332-I338), ${new Date().toISOString()}`);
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
    say(`RESULT io mutants: ${res.length - left.length}/${res.length} caught${left.length ? ` (not caught: ${left.map((r) => `${r.m.id} ${r.status}`).join(', ')})` : ''}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
