// Mutants of the rules that came from the real Lace, the devnet's node and Firefox (docs/fixes/y-real.md, docs/fixes/z-fix.md, INVARIANTS I250-I256), of I260-I266 (docs/fixes/w-core.md) I290-I295 (docs/fixes/f-folder.md) and I310-I314 (docs/fixes/h-core.md). Same harness and rules as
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

const G = 'src/guard.ts', NEVER = 'src/chain/never.ts', IX = 'src/chain/indexer.ts', CON = 'start/connect.ts', ACC = 'start/account.ts', NODE = 'start/nodesays.ts', B = 'start/backup.ts', P = 'start/place.ts', F = 'start/autofile.ts', S = 'start/index.ts', M = 'portable/import.ts', T = 'start/transfer.ts';
const one = (id: string, rule: string, name: string, tests: string[], file: string, from: string, to: string): Mutation => ({ id, rule, name, tests: tests.map((t) => `test/${t.includes('.') ? t : `${t}.unit`}.ts`), patches: [{ file, from, to }] });
const REPLICAS = ['replicas'], SHAPES = ['lace-shapes'], LATE = ['lace-late'], NEXT = ['next'], ASK = ['unanswered'], READY = ['ready'];
const STILL = ['still'], OLDER = ['older'], IN = 'src/chain/still.ts';
const CORE = ['core'], IDB = 'src/journal/indexeddb.ts';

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
  one('L23', 'I256', '아무것도 없는 기기에서 저장소에 써 보지 않음', READY, B, "(b ? undefined : whyNot ?? late) : await within(", "(b ? undefined : whyNot ?? late) : at === 'store' ? undefined : await within("),
  one('L24', 'I256', '써 본 글이 그대로 오는지 안 봄', READY, P, "if ((is === undefined || version === is) && x.text !== text) throw", "if (false) throw"),
  one('L25', 'I256', '써 본 글을 안 치움', READY, P, "if (del) await del(id, is).catch(() => {}); return; }", "void is; return; }"),
  one('L26', 'I256', '백업 자리에 써 봄 (새 기기가 빈 백업을 찾음)', READY, P, "id = letters(await sha(`call-guard store try 1:", "id = of; void letters(await sha(`call-guard store try 1:"),
  one('L27', 'I256', '고른 폴더에 써 보지 않음', READY, B, "(b ? undefined : whyNot ?? late) : await within(", "(b ? undefined : whyNot ?? late) : at === 'window' ? undefined : await within("),
  one('L28', 'I256', '폴더에 써 본 글을 남겨 둠', READY, F, "await h.removeEntry(name).catch(async (e) => { if (gone(e)) return; await note(name, true); throw e; });", "void name;"),
  one('L29', 'I256', '폴더에 쓴 것을 되읽지 않음', READY, F, "if (await f.read(own(id, by)) !== text) throw", "if (false as boolean) throw"),
  one('L30', 'I256', '못 쓴 폴더를 놓지 않음 (다른 폴더를 고를 수 없음)', READY, B, "if (was === at) broke = true; else await d.auto!.off();", "void was;"),
  one('L31', 'I256', '적어 둔 코드만으로 "준비됐어요"', READY, B, "      if (!now.place) return { ok: true, advice: say({ code: 'backup-first' }) }; // I256: written down, and nothing takes the backups yet\n", ""),
  one('L32', 'I256', '저장소가 왜 안 되는지 앱에 안 말함', READY, B, "if (!now?.other && !b && !f.unfit()) throw no;", "void no;"),
  // I203 in Node (F27)
  one('L33', 'I203', 'Node에서 인덱서가 말이 없으면 참여가 끝없이 기다림', ['node'], 'start/soon.ts', "else no(new NoAnswerError(what, ms));", "else void no;"),
  // I260: one press tells of one landing
  one('L40', 'I260', '남은 착지가 몇인지 안 말함', ['told'], G, "?? newest[0];\n    if (s && held()) {", "?? newest[0]; newest.length = 0;\n    if (s && held()) {"),
  // I280: the journal of the app before
  // I262, I263, I264: the pieces, and a folder that computers share
  one('L49', 'I262', 'scopeNow가 없는 것을 말하지 않음 (Node)', ['pieces'], 'src/index.ts', "  sayNoScopeNow(opts);\n", ""),
  one('L50', 'I262', 'scopeNow가 없는 것을 말하지 않음 (브라우저)', ['pieces'], 'src/browser.ts', "  sayNoScopeNow(opts);\n", ""),
  one('L51', 'I263', '오래 멈춘 살아 있는 프로세스의 잠금을 뺏음', ['pieces'], 'src/journal/file.ts', "(!frozen || surelyAlive(r))", "!frozen"),
  one('L52', 'I264', '다른 컴퓨터가 함께 쓰는 것을 말하지 않음', ['pieces'], 'start/filelocks.ts', "if (live) sayOther(dir, String(live[2]));", "void live;"),
  one('L53', 'I264', '꺼진 컴퓨터가 남긴 것도 쓰는 중이라고 함', ['pieces'], 'start/filelocks.ts', "moved(r) !== t && moved(r) !== 0);", "moved(r) !== 0 || t !== 0);"),
  one('L54', 'I264', '한 컴퓨터의 컨테이너 둘을 다른 컴퓨터로 봄', ['pieces'], 'start/filelocks.ts', "(w.boot && boot ? w.boot !== boot : w.host !== owner.host)", "w.host !== owner.host"),
  // I290: the folder of the backups, a file for each device
  one('L55', 'I290', '제 이름의 파일에 남의 것이 있어도 새 이름을 만들지 않음 (복사한 프로필)', ['folder'], B, "if (store.apart && w.device === k.device) await anew(); return 'other';", "return 'other';"),
  one('L56', 'I290', '동기화 프로그램이 만든 사본을 안 봄', ['folder'], F, "n.includes(id) && n.endsWith('.cgbackup')", "/-[0-9a-f]{8}\\.cgbackup$/.test(n) && n.includes(id)"),
  one('L60', 'I290', '파일 이름에 기기가 없음', ['folder'], F, "`${id}-${by}.cgbackup`", "`${id}${by && ''}.cgbackup`"),
  // I291: who went on from whom
  one('L61', 'I291', '이어받은 기기가 이어받았던 것을 잊음 (셋째 기기의 옛 파일에 멈춤)', ['folder'], P, "of [...Object.entries(w.past ?? {}), [w.device, w.n] as const]) out[d]", "of [[w.device, w.n] as const]) out[d]"),
  one('L62', 'I291', '정리하려고 다시 쓴 봉투가 다른 기기를 멈춤', ['folder'], P, "return (w.last ?? w.n) <= (me.past", "return w.n <= (me.past"),
  one('L63', 'I291', '새것을 담고도 새것이 없다고 적음', ['folder'], B, "&& r.open.every((id) => k!.open?.includes(id))); if (over) continue;", "&& r.open.every((id) => k!.open?.includes(id))); over = false; if (over) continue;"),
  one('L64', 'I291', '여럿 가운데 가장 뒤의 것을 고르지 않음', ['folder'], B, "all.filter((x) => !all.some((y) => y !== x", "all.filter((x) => all.some((y) => y !== x"),
  one('L65', 'I291', '다른 기기가 이어 쓴 것을 적어 두지 않음', ['folder'], B, "{ ...unheard(k, 'lost'), other: at === 'store' ? 'device' : 'folder' }", "(at === 'store' ? { ...k, other: 'device' } : undefined)"),
  // I292: a new device and the folder
  one('L67', 'I292', '백업이 없는 폴더를 놓지 않음 (다음 누름이 다시 묻지 않음)', ['folder'], B, "await letGo(); return no(k?.other", "return no(k?.other"),
  // I293: a file nobody can read
  one('L68', 'I293', '읽을 수 없는 파일을 옛것으로 봄', ['folder'], B, "return name === undefined ? anew() : 'unread';", "return name === undefined ? anew() : 'old';"),
  one('L69', 'I293', '읽을 수 없는 파일을 누를 때마다 물음', ['folder'], B, "() => UNREAD, (c) => ({ ...c, noted: odd })", "() => UNREAD, (c) => (answered.clear(), toldOf.clear(), c)"),
  one('L70', 'I293', '새 기기가 읽을 수 없는 파일을 말하지 않고 복구함', ['folder'], B, "if (there.unread && !itself /* (I760: nobody is there to ask. It goes on from what can be read; node.ts says so, and the first request stops for it: nearly()) */ && there.unread !== had?.noted && !toldOf.has(there.unread) && !await heardBefore(there.unread))", "if (false as boolean)"),
  // I294: the permission and the folder
  one('L71', 'I294', '허락이나 폴더가 없어도 지갑까지 감', ['folder', 'autofile'], B, "if (!shut && (!now.size", "if (shut || (!now.size"),
  one('L72', 'I294', '없어진 폴더를 그대로 씀 (다시 고르게 하지 않음)', ['folder'], F, "if (await answered(state(), 'the folder', 2_000).catch(() => 'lost') === 'on') return 'on'; // else", "return 'on'; // else"),
  // I295: leaving the folder
  one('L73', 'I295', '떠난 기기의 파일이 옛것이라고 적지 않음', ['folder'], B, "const b = await build(true, 'window'); if (b.ok && !await folder.write(b.text, b.n)) return;", ""),
  // I315: a folder that does not work, whatever the browser calls it
  one('L80', 'I315', '열 수 없는 폴더를 허락 문제로 봄', ['folder'], F, "return wrote ? 'lost' : 'on'; } catch { return 'lost'; }", "return wrote ? 'lost' : 'on'; } catch (e) { return gone(e) ? 'lost' : 'paused'; }"),
  one('L81', 'I315', '브라우저가 더 묻지 않는 허락을 또 청함', ['folder'], F, "if (h && may !== 'denied') {", "if (h && !another) {"),
  one('L82', 'I315', '저장이 안 되는 폴더인데 새로 고치라고 함', ['folder'], B, "place === 'window' && codeOfCause(error) !== 'storage-full'", "place === 'window' && !error"),
  one('L83', 'I315', '새 기기가 읽을 수 없는 폴더를 놓지 않음', ['folder'], B, "{ await letGo(); const { why } = (there.error", "{ const { why } = (there.error"),
  one('L84', 'I315', '답이 없는 폴더를 끝없이 기다림', ['folder'], F, "await answered(state(), 'the folder', 2_000).catch(() => 'lost') === 'on'", "await state() === 'on'"),
  // I316: a file that cannot be read just now
  one('L85', 'I316', '제 파일을 못 읽을 때마다 새 이름을 만듦', ['folder'], P, "if (d.store.apart && x.text === UNREAD) throw", "if (false as boolean) throw"),
  one('L86', 'I316', '바뀌는 사이에 읽던 파일을 다시 읽지 않음', ['folder'], F, "if (i < 5 && (gone(e)", "if (i < 1 && (gone(e)"),
  // I317: "it did not land" and a later one that did
  one('L87', 'I317', "상태 없는 계약을 다시 배포한 뒤에도 안 들어갔다고 함", ['accept', 'deploy'], S, "x.entry!.privateStateId === idOf(spec)); how = awayOf(r);", "x.entry!.privateStateId === (spec.privateStateId ?? '')); how = awayOf(r);"),
  one('L88', 'I317', "시작할 때 찾은 뒤의 요청이 앞 소식을 끝내지 않음", ['accept', 'deploy'], S, "...more].filter((x) => !overtaken(x, rs))", "...more].filter((x) => !!x || !overtaken(x, rs))"),
  one('L89', 'I317', "누름이 찾아낸 요청이 앞 소식을 끝내지 않음", ['accept', 'deploy'], S, "if (past?.outcome === 'stored') await keepNews([past]);", ""),
  one('L90', 'I317', "누름이 찾아낸 배포가 앞 소식을 끝내지 않음", ['accept', 'deploy'], S, "if (r.ok || r.advice.code === 'deployed')", "if (r.ok)"),
  // I318: what an import says and does in the place of what is there
  one('L91', 'I318', '깨진 값을 치우고도 아무것도 안 썼다고 함', ['portable.verdicts'], M, "if (x.damaged) { stays = true;", "if (x.damaged) {"),
  one('L92', 'I318', '깨진 값을 다른 키를 다시 보기 전에 치움', ['portable.verdicts'], M, "const m = await ctx.vault.meta(x.slot).catch(", "if (x.damaged) await ctx.vault.dropDamaged!(x.slot); const m = await ctx.vault.meta(x.slot).catch("),
  one('L93', 'I318', '끝난 요청을 기다리라고 함', ['portable.requests', 'requests'], M, "else if (there && !untold(there) && there.landed !== undefined) {", "else if (there && !untold(there) && !there) {"),
  one('L94', 'I318', '알려야 할 요청을 못 찾아 알렸다고 적지 않음 (막다른 길)', ['requests'], B, "map((r) => r.here ?? r.key!)", "map((r) => r.key!)"),
  one('L95', 'I84', '디스크가 옛 파일을 안 줄 때 간직한 값을 말없이 잃음', ['node.files.unit'], 'start/files.ts', "if (e?.name !== 'CopyDamagedError') throw e;", ""),
  // I319: a payment the wallet never had
  one('L96', 'I319', '지갑에 준 적 없는 결제를 확인 중이라고 함', ['transfer'], T, "adviceForPayment(never ? { outcome: 'pending', unsent: true } : {", "adviceForPayment({"),
  one('L97', 'I319', '지갑에 준 결제를 준 적 없다고 함', ['transfer'], T, "return { ...k, unsent: others, sent: {", "void others; return { ...k, sent: {"),
  one('L98', 'I319', '간다고 적지 못했는데 보냄', ['transfer'], T, "catch (e) { throw ended = new NotSentError('call-guard/start: that this", "catch (e) { if (e) return; throw ended = new NotSentError('call-guard/start: that this"),
  one('L99', 'I319', '다른 탭이 지금 보내는 결제를 안 보냈다고 함', ['transfer'], T, "&& await alone(r.key, async (lock) => !!lock);", ";"),
  one('L100', 'I319', '지갑에 닿기 전의 누름이 끝난 것으로 봄', ['transfer'], T, "over = true; await going?.catch(() => {});", "over = true;"),
  one('L101', 'I273', '백업을 만든 때를 다른 기기의 시계로 말함', ['gap'], B, "madeAt(report) : undefined", "report.createdAt : undefined"),
  one('L102', 'I291', '둘 중 나중 것을 기기의 시계로 고름', ['folder'], B, "Date.parse(b.anchor.chainTime) - Date.parse(a.anchor.chainTime) || ", ""),
  one('L103', 'I206', '백업을 못 만드는데 끝낼 때 계속 다시 해 봄', ['slow'], B, "if (unmade || (!failing", "if ((!failing"),
  one('L104', 'I298', '프로그램이 들은 말을 다음 프로세스가 모름', ['node'], B, "if (ctx.program) await keep", "if (false) await keep"),
  one('L105', 'I298', '다시 비워진 저장소를 알리지 않고 이어 감', ['node'], B, "{ ...unheard(k, 'gone'), other: 'gone' }", "{ ...k, other: 'gone' }"),
  one('L106', 'I273', '새로 뜬 페이지가 묻지 않고 보냄', ['gap'], B, "if (ctx.program) await keep", "await keep"),
  one('L107', 'I273', '프로세스마다 같은 것을 다시 물음', ['node'], B, " && (toldOf.has(what) || !(await read())?.heard?.includes(what))", ""),
  // I266: a damaged record that is only bookkeeping
  one('L57', 'I266', '깨진 백업 기록 때문에 성한 데이터를 치우라고 함', ['aside'], S, "{ anew: NOTES.includes(r) }", "{ anew: false }"),
  one('L58', 'I266', '두 번째 자리가 답하지 않을 뿐인데 새로 시작함', ['copies'], 'vault/vault.ts', "await askCopy(asideKey(row)) : null", "await askCopy(asideKey(row)).catch(() => null) : null"),
  one('L59', 'I266', '단계의 기록이 깨진 것도 말없이 지나감', ['aside'], S, "const NOTES = ['backup',", "const NOTES = ['steps', 'backup',"),
  // I310: what the wallet or the node answered while another tab had the lock
  one('K80', 'I310', '거절을 일지에 한 번만 적어 봄 (자물쇠가 바쁘면 잊음)', CORE, G, "more = () => r === BUSY && clock.wall() < until;", "more = () => false && clock.wall() < until;"),
  one('K81', 'I310', '적기를 기다리는 동안 호출 자물쇠를 쥐지 않음', CORE, G, "let mine = false; await takeLock(callLockOf(e.key), async () => { for (mine = true; more();) r = await retake(e.key, write); });", "let mine = false;"),
  one('K82', 'I310', '이미 받은 답을 적는 일을 이 호출의 것으로 두지 않음 (호출 자물쇠를 먼저 놓음)', CORE, G, "if (answered) past.rest = noted; }", "void noted; }"),
  one('K83', 'I310', '아무것도 못 적고 끝난 호출이 답을 버림', CORE, G, "let late = given !== undefined;", "let late = false;"),
  one('K84', 'I310', '보낼 수 있는 시간이 지나도 계속 적으려 함', CORE, G, "more = () => r === BUSY && clock.wall() < until;", "more = () => r === BUSY; void until;"),
  // I311: a damaged stored value and a call that a person has to decide
  one('K85', 'I311', '손상된 저장값을 읽다 난 오류를 그대로 던짐', CORE, G, "if (!isDamaged(err) || typeof e.prevHash !== 'string') throw err;", "throw err;"),
  one('K86', 'I311', '손상된 값을 이전 상태로 보여 줌 (그 사이 바뀌어도 모름)', CORE, G, "hash: e.prevHash, shown: DAMAGED } : g; }", "hash: e.prevHash } : g; }"),
  one('K87', 'I311', '"확인"이 두 번째 자리가 없으면 손상된 값 앞에서 멈춤', ['crossed'], 'start/closing.ts', "if (!isDamaged(e)) throw e; return { shape: await", "throw e; return { shape: await"),
  one('K102', 'I311', '결정할 때의 값이 손상됐는지 보지 않음', CORE, G, "const now = st.shown ?? st.hash; // I311", "const now = st.hash;"),
  one('K103', 'I35', '손을 넘기기를 기다린 뒤 거절된 호출을 다시 묻지 않음', CORE, G, "const open = await recheckAside(aside, held_, entry, began, request, past, !paid);", "const open = again < 3 ? [] : await recheckAside(aside, held_, entry, began, request, past, !paid);"),
  // I312: a lock file of another machine
  one('K88', 'I312', '이 컴퓨터가 켜진 때로 다른 컴퓨터의 자물쇠를 재봄', CORE, 'src/journal/file.ts', "return r.host === this.me.host && sameSpace(r) && r.at < now", "return sameSpace(r) && r.at < now"),
  // I313: what is sent is what was pressed
  one('K89', 'I313', '앱이 준 인자를 그대로 물고 있음', CORE, G, "args: asPressed(options.args) };", "args: options.args };"),
  one('K90', 'I313', '묶음 안의 인자는 겉만 복사함', CORE, G, "args: asPressed([...(c.args ?? [])]) }));", "args: [...(c.args ?? [])] }));"),
  one('K91', 'I313', 'open()이 받은 다음 상태를 그대로 물고 있음', CORE, G, "none ? undefined : decode(encode(spec.nextPrivateState))", "none ? undefined : spec.nextPrivateState"),
  one('K104', 'I313', '시작 길이 기다리는 동안 바뀐 인자를 보냄', ['start'], S, "{ const args = asPressed(given); /* I313", "{ const args = given; /* I313"),
  one('K105', 'I313', '시작 길이 기다리는 동안 바뀐 묶음을 보냄', ['start'], S, "{ args: asPressed(c.args) }", "{ args: c.args }"),
  one('K106', 'I313', 'join에 준 객체를 앱이 다시 쓰면 다른 계약에 보냄', ['start'], S, "spec = specNow(spec); /* I313", "/* I313"),
  one('K107', 'I313', '배포가 기다리는 동안 바뀐 인자와 첫 상태로 나감', ['copied'], S, "at = others.begin(deployId(given), deployId(given)), spec = specNow(given)", "at = others.begin(deployId(given), deployId(given)), spec = given"),
  one('K108', 'I313', '결제가 기다리는 동안 바뀐 받는 사람에게 나감', ['transfer'], S, "transfers.check(given); const spec = specNow(given)", "transfers.check(given); const spec = { ...given }"),
  one('K109', 'I313', '단계가 기다리는 동안 바뀐 인자를 보냄', ['steps'], 'start/steps.ts', "{ const args = asPressed(given); return one(", "{ const args = given; return one("),
  one('K110', 'I313', '처음 넣는 비공개 상태를 기다리는 동안 바뀐 것으로 저장함', ['start'], S, "initialPrivateState = asPressed(initialPrivateState); const open", "const open"),
  // I250 / I199 / I192 / I35: the last looks before the bytes go
  one('K92', 'I250', "open()이 'submitting'에 높이를 적지 않음", CORE, G, "...(phase === 'submitting' && Number.isSafeInteger(here.height) ? { since: here.height } : {}),", ""),
  one('K93', 'I199', '자물쇠를 기다린 뒤 다시 보지 않고 보냄', CORE, G, "if (old?.()) return false;", ""),
  one('K94', 'I199', 'open()이 기다린 뒤 계정을 다시 묻지 않음', CORE, G, "const now = await scopeHere('right before the app sends', 'hand-over'); if (!now.ok)", "const now = await scopeHere('right before the app sends', 'hand-over'); if (false as boolean)"),
  one('K95', 'I199', '붙들릴 때마다 끝없이 다시 봄', CORE, G, "for (let again = 3; ; again--) {", "for (let again = 3; ; again += 0) {"),
  // the coin of a call that may still land
  one('K96', 'coinCheck', '거절된 호출의 코인을 놓지 않음', CORE, G, "if (no && await journal.get(e.key).then((x) => x?.id !== e.id || (x.resent ?? 0) <= nth, () => false)) await freeCoins(e.id);", ""),
  one('K97', 'coinCheck', '아직 앉을 수 있는 호출의 코인을 놓음', CORE, G, "if (over || (answered && !answered.ok", "if (!over || (answered && !answered.ok"),
  // I314: the browser closed the journal's connection
  one('K98', 'I314', '닫힌 연결을 다시 열지 않음', CORE, IDB, "if ((err as Error)?.name !== 'InvalidStateError') throw err;", "throw err;"),
  one('K99', 'I314', '지우려는 다른 페이지를 막고 서 있음', CORE, IDB, "db.onversionchange = () => db.close(); return db;", "return db;"),
  one('K100', 'I314', '없어진 일지를 빈 것으로 새로 만듦', CORE, IDB, "made = true; r.transaction!.abort(); }; // nothing is made here", "r.result.createObjectStore(ENTRIES); r.result.createObjectStore(META); };"),
  one('K101', 'I314', '다른 페이지가 새로 만든 일지를 이어 씀', CORE, IDB, "if (salt !== this.salt) { db.close(); throw no('the journal database was cleared", "if (false as boolean) { db.close(); throw no('the journal database was cleared"),
  // I330: the network is made anew while a request is made
  one('K111', 'I330', '넘기기 전에 망을 보지 않음', STILL, G, "          await there;\n", ""),
  one('K112', 'I330', '증명하는 동안 망이 바뀌어도 끝내지 않음', STILL, G, "if (last || over) return; halted.add(entry); fail(e);", "void last; void fail;"),
  one('K113', 'I330', '답이 없는 인덱서를 끝까지 기다림', STILL, IN, "await Promise.race([look(), new Promise<void>((r) => { t = setTimeout(r, WAIT_MS); })]);", "await look(); void t;"),
  one('K114', 'I330', '답이 없으면 망이 바뀐 것으로 침', STILL, IN, "catch { if (mine >= at) known = false; }", "catch { moved(gone = new NetworkChangedError('?', '?')); }"),
  one('K115', 'I330', '블록 1이 아직 없는 인덱서를 다른 망으로 침', STILL, IN, "now.origin?.hash ? now.origin.hash === was.origin.hash : undefined)", "now.origin?.hash === was.origin.hash)"),
  one('K116', 'I330', '제네시스만 보고 같은 망이라고 함', STILL, IN, "!was.origin?.hash ? true :", "(true as boolean) ? true :"),
  one('K117', 'I330', '호출이 끝나도 망을 계속 물음', STILL, G, "over = true; chainStill.end(); done();", "over = true; done();"),
  one('K118', 'I330', '넘길 때마다 새로 묻고 기다림', STILL, IN, "if (!gone && (again || !known || now() - at > 2 * ASK_MS))", "if (!gone)"),
  one('K119', 'I330', '늦게 온 옛 답이 새 답을 덮음', STILL, IN, "if (mine >= at) { known", "if (true as boolean) { known"),
  one('K120', 'I330', '끝나지 않는 물음이 다음 물음을 막음', STILL, IN, "if (!busy || now() - asked > 2 * ASK_MS)", "if (!busy)"),
  one('K121', 'I330', 'open()이 기다린 뒤 망을 다시 보지 않음', STILL, G, "await chainStill.still().finally(chainStill.end); // I330", "chainStill.end();"),
  one('K122', 'I330', '다른 망이 된 것을 백업 탓으로 말함', STILL, G, "catch (err) { await before.still(true); throw err; }", "catch (err) { throw err; }"),
  one('K123', 'I330', '다른 망이 된 것을 지갑 탓으로 말함', STILL, G, "try { await before.still(true); } catch (moved) { err = moved; }", ""),
  one('K124', 'I330', '다른 망이 되었다는 문장이 없음', STILL, 'start/advice.ts', " || x.name === 'NetworkChangedError')", ")"),
  one('K125', 'I330', '새 키를 넘기기 전에 망을 보지 않음', STILL, 'start/authority.ts', "await there?.still(); rowIn(d.timing.stallMs ?? 60_000, true); /* I690: the wallet's row is over, and a file that a person saves can take minutes */ await d.hold?.(address, press); await there?.still(); await d.account", "await d.hold?.(address, press); await d.account"),
  one('K137', 'I330', '망을 묻는 사이의 그만두기가 지갑이 한 말을 덮음', STILL, G, "first ? first.err : new CallCancelledError(entry)", "void first ?? new CallCancelledError(entry)"),
  // I331: what a version before 0.2.0 left
  one('K126', 'I331', '예전 판의 저장소가 있어도 처음인 것처럼 시작함', OLDER, S, "if (older && !where) throw", "if (false as boolean) throw"),
  one('K127', 'I331', '정하기 전에 물어보는 것만으로 저장소를 만듦', OLDER, S, "where = older && !older.aside ? null :", "where ="),
  one('K128', 'I331', '이 판의 데이터가 있어도 예전 판 때문에 멈춤', OLDER, 'start/older.ts', "NAMES(name).some(has) && !has(`${first}-journal`)", "NAMES(name).some(has)"),
  one('K129', 'I331', '저장소 목록을 못 주는 브라우저에서 못 찾음', OLDER, 'start/older.ts', "(await isThere(idb, n) ? n : '')", "((await isThere(idb, n)) && false ? n : '')"),
  one('K130', 'I331', '있는지 보면서 저장소를 만듦', OLDER, 'start/older.ts', "there = false; r.transaction!.abort();", "there = false;"),
  one('K131', 'I331', 'Node에서 예전 판의 폴더를 찾지 않음', OLDER, 'start/node.ts', "const old = was ? undefined : olderFolders(", "const old = (true as boolean) ? undefined : olderFolders("),
  one('K132', 'I331', 'Node에서 아직 없는 dir 때문에 새로 시작하지 못함', OLDER, 'start/node.ts', "() => { mkdirSync(top, { recursive: true, mode: 0o700 }); return leave(aside, null).go(); }", "leave(aside, null).go"),
  one('K133', 'I331', '예전 판의 백업을 깨진 파일이라고 함', OLDER, 'portable/inner.ts', "form === 'older' || form === 'newer' ? { why: form } : {}", "{}"),
  one('K134', 'I331', '폴더에 있는 예전 판의 백업을 없다고 함', OLDER, B, "if (!there && await olderIn(at, code, keys))", "if (!there && (false as boolean))"),
  one('K135', 'I331', '예전 판의 저장소를 읽고 씀', OLDER, 'vault/vault.ts', "if (h && h.form !== 'cg2') throw", "if (false as boolean) throw"),
  one('K136', 'I331', '새 저장소에 형식 표시를 안 적음', OLDER, 'vault/vault.ts', "scope, form: 'cg2' }; //", "scope } as unknown as VaultHeader; //"),
  // I342-I347 (docs/fixes/k-start.md)
  one('Z1', 'I342', '앱이 준 값을 누른 때 복사하지 않음 (다 쓴 줄 알고 지운 키가 저장됨)', ['copied'], 'start/given.ts',
    'if (k in out) out[k] = asPressed(out[k]);', 'if (k in out) out[k] = out[k];'),
  one('Z2', 'I342', 'midnight-js가 돌려준 첫 상태를 앱의 객체 그대로 저장함', ['copied'], 'start/deploy.ts',
    'const first = asPressed(tx?.private?.initialPrivateState)', 'const first = tx?.private?.initialPrivateState as any'),
  one('Z3', 'I343', '배포: midnight-js가 거래를 만드는 동안 그만둘 길이 없음', ['noanswer'], 'start/deploy.ts',
    'tx = await (w ? w.or(build) : build);', 'tx = await build;'),
  one('Z4', 'I343', '앱이 만든 체인 읽기에 한도가 없음', ['noanswer'], 'src/guard.ts',
    'opts.chain ? limited(opts.chain, Math.max(lookupMs, CHAIN_MS))', 'opts.chain ? opts.chain'),
  one('Z5', 'I343', '앞에서 기다린 동안 줄이 안 옴', ['noanswer'], 'start/waits.ts',
    '}, d.stallMs); (t as', '}, 1e9); (t as'),
  one('Z9', 'I345', '단계 안에서 다른 계약을 부르는 것을 막지 않음', ['steps.two.unit'], 'start/steps.ts',
    'if (own || !turns.size) return null; if (inside)', 'if (own || turns.size >= 0) return null; if (inside)'),
  one('Z10', 'I346', '앱의 처리 함수가 거절한 Promise를 받지 않음', ['quiet'], 'start/soon.ts',
    'Promise.resolve(r).catch(() => {}); return r;', 'void 0; return r;'),
  one('Z11', 'I346', '적지 못한 소식을 다시 적지 않음', ['quiet'], 'start/index.ts',
    'const add: News[\'gone\'] = [...owedNews, ', 'const add: News[\'gone\'] = ['),
  one('Z12', 'I346', '참여가 읽기 실패를 문장 없이 던짐', ['quiet'], 'start/index.ts',
    'return await kept().catch((error): JoinResult => ({ ok: false, advice: joinAdvice(error), error })) ??', 'return await kept() ??'),
  one('Z14', 'I347', '파일의 비밀번호를 복구 코드의 오타라고 함', ['oldstore'], 'start/backup.ts',
    'own = drawn === null && !opened &&', 'own = false && drawn === null && !opened &&'),
  one('Z15', 'I388', '예전 저장소를 보고도 참여함', ['before'], 'start/index.ts',
    "if (!found?.here.length && !found?.unsure.length) return null;", 'return null;'),
  one('Z16', 'I388', 'joinAsNew()가 예전 저장소를 안 봄', ['before'], 'start/index.ts',
    'and would then begin beside the data of the app before */ })) { const no = await inOld(spec); if (no) return no; }', 'and would then begin beside the data of the app before */ })) { /* */ }'),
  one('Z17', 'I388', 'midnight-js가 스스로 쓰는 이름을 안 봄', ['before'], 'start/older.ts',
    '...new Set([MIDNIGHT, ...(o.oldStores ?? [])])', '...new Set([...(o.oldStores ?? [])])'),
  one('Z18', 'I389', 'startAsNewBeside에 무엇이든 있으면 다 지나감', ['before'], 'start/older.ts',
    '!o.startAsNewBeside?.includes(n)', '!o.startAsNewBeside?.length'),
  one('Z19', 'I389', '이름 목록이 아닌 값을 말없이 받음', ['before'], 'start/older.ts',
    "if (o[k] !== undefined && !(Array", "if (false && !(Array"),
  one('Z20', 'I390', '답이 없는 예전 저장소를 비었다고 봄', ['before'], 'start/older.ts',
    'timer = setTimeout(() => end(null), LOOK_MS)', 'timer = setTimeout(() => end([]), LOOK_MS)'),
  one('Z21', 'I390', '열리지 않는 예전 저장소를 비었다고 봄', ['before'], 'start/older.ts',
    'end(there ? null : [])', 'end([])'),
  one('Z22', 'I390', '보기만 한 사람도 막음 (암호의 메모를 데이터로 셈)', ['before'], 'start/older.ts',
    'if (NO_DATA.test(k)) continue;', 'if (NO_DATA.test(k)) return \'here\';'),
  one('Z23', 'I390', 'Node: 읽을 수 없는 폴더를 없다고 봄', ['before'], 'start/files.ts',
    "return e?.code !== 'ENOENT';", 'return false;'),
  one('Z24', 'I388', '다른 계약의 줄도 이 계약의 것으로 봄 (같은 주소의 다른 앱이 막음)', ['before'], 'start/older.ts',
    "|| m[2] === id) return 'here';", "|| m[2].endsWith(id ?? '')) return 'here';"),
  one('Z25', 'I390', '어느 계약의 것인지 모르는 줄을 없다고 봄', ['before'], 'start/older.ts',
    'unsure = true; continue;', 'continue;'),
  one('Z26', 'I388', '비공개 상태 없는 계약은 예전 저장소를 안 봄', ['before'], 'start/index.ts',
    'return await joinedPlain(spec.contractAddress) ? null : inOld(spec); // I56', 'return null; // I56'),
  one('Z27', 'I388', 'oldStores에 안 적은 이름은 안 봄', ['before'], 'start/older.ts',
    'others = all.filter((n) => n && !known', 'others = all.filter((n) => false && !known'),
  one('Z29', 'I490', '이름이 이 판의 것처럼 생긴 예전 저장소를 안 봄', ['before'], 'start/older.ts',
    "all.has(`call-guard-vault-secret:${m[1]}`) && all.has(`${m[1]}-journal`)", 'true'),
  one('Z30', 'I490', '같은 자리의 이 판의 다른 앱을 예전 데이터로 봄', ['before'], 'start/older.ts',
    '!own(n) && !otherSet(n, set)', '!own(n)'),
  one('Z31', 'I491', '이 판이 쓰던 비공개 상태 없는 계약을 예전 줄 하나로 막음', ['before'], 'start/index.ts',
    'if (j.ok) await joinedPlain(spec.contractAddress, true)', 'if (!j.ok) await joinedPlain(spec.contractAddress, true)'),
  one('Z32', 'I492', '예전 저장소에 키가 있는데 이 기기에 없다고 말함', ['before'], 'start/index.ts',
    'if (old) return { ...r, advice: old.advice, error: old.error };', ''),
  one('Z28', 'I390', 'Node: 복사본을 남김', ['before'], 'start/damage.ts',
    'finally { if (top) try { rmSync(top, { recursive: true, force: true }); } catch', 'finally { if (top) try { /* */ } catch'),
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
