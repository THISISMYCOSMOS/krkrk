// P6 (COMPLETION-CRITERIA-V2 4.3 ③, CONTRACTS 7): mutants of portable/. Each one is applied to a TEMPORARY COPY of
// src/ + portable/ + test/portable.*.ts, the portable tests run in the copy, and a mutant is caught when a test fails.
// The real portable/ is never touched. P1–P5 are 5 named mutants (the five of P6); X1… are extra probes, reported apart.
//
//   node test/portable.mutants.ts                        # copy the working tree, 2 copies in parallel
//   node test/portable.mutants.ts --ref HEAD             # copy src/ + portable/ + test/ as committed at a git ref
//   node test/portable.mutants.ts --log test/logs/portable-P6-mutants.txt
//   node test/portable.mutants.ts --only P1,X3           # a subset
//   node test/portable.mutants.ts --check-sites          # only check that every patch site is found (no test runs)
//   node test/portable.mutants.ts --jobs 1 --all         # one copy; run every test file even after one failed
//
// Rules (as test/mutants.ts):
//  - A mutant is a list of exact text replacements. A replacement whose text is not found EXACTLY ONCE is an ERROR (not
//    counted as caught), so a moved line can never pass as "caught".
//  - The unmutated copy must pass first (baseline); otherwise the run stops.
//  - The test files run fastest first and, unless --all, stop at the first failure (that file is the catcher).
//  - A test that times out counts as a failure (caught) and is marked "timeout".
//  - After the run, every patched file in every copy must equal the source again, byte for byte.
import { mkdtempSync, cpSync, readFileSync, writeFileSync, symlinkSync, rmSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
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
const TIMEOUT_MS = Number(opt('--timeout') ?? 600_000);

// fastest first (seconds on the reference machine: export 8, plaintext 10, stale 32, verdicts 80, realvault 60, kill 76, crash 236)
const TESTS = ['test/portable.export.ts', 'test/portable.plaintext.ts', 'test/portable.stale.ts', 'test/portable.verdicts.ts', 'test/portable.realvault.ts', 'test/portable.kill.ts', 'test/portable.crash.ts'];

interface Patch { file: string; from: string; to: string }
interface Mutation { id: string; name: string; rule: string; patches: Patch[]; note?: string }

const I = 'portable/import.ts', E = 'portable/export.ts', R = 'portable/relation.ts', F = 'portable/format.ts', N = 'portable/inner.ts', S = 'portable/staging.ts';

const MUTATIONS: Mutation[] = [
  // ---------------------------------------------------------------- the five of P6
  { id: 'P1', name: '세대 비교 뒤집기 (같은 계보에서 세대가 큰 쪽을 older로)', rule: '3.5 R, P3', patches: [
    { file: R, from: "return b.generation > d.generation ? 'newer' : b.generation < d.generation ? 'older' : 'unknown';", to: "return b.generation < d.generation ? 'newer' : b.generation > d.generation ? 'older' : 'unknown';" }] },
  { id: 'P2', name: '계보 검사 빼기 (계보가 달라도 같은 계보처럼 세대만 비교)', rule: '3.5 R, 3.6', patches: [
    { file: R, from: '  if (d.lineage === b.lineage) return', to: '  if (true) return' }] },
  { id: 'P3', name: '일지 싣기 빼기 (대기 중인 submitting·submitted 항목을 백업에 안 실음)', rule: '2.3.3, V-I13', patches: [
    { file: E, from: "    if (entry) journal.push(entry); // with its req (I144): the restored device knows the same request again, and lets another one through\n", to: '' }] },
  { id: 'P4', name: '순서 바꾸기 (실린 호출: 상태를 먼저 쓰고 guard.open은 그 뒤)', rule: '3.7, V-I13', patches: [
    { file: I, from: "    let wrote = false;\n    for (const e of [", to: "    if (writeState) await write(x, expect, 'copy');\n    let wrote = false;\n    for (const e of [" },
    { file: I, from: "    if (writeState) await write(x, expect, 'copy');\n  };", to: '  };' }] },
  { id: 'P5', name: '망 검사 빼기 (백업의 제네시스를 지금 망과 비교하지 않음)', rule: '0.5, 3.3 row 2, V-I14', patches: [
    { file: I, from: "  if (genesis !== p.network.genesis) return wholeFile('foreign',", to: "  if (false) return wholeFile('foreign'," }] },

  // ---------------------------------------------------------------- extra probes: network and account
  { id: 'X1', name: 'networkId 검사 빼기 (다른 networkId의 백업을 받음)', rule: '3.3 row 2', patches: [
    { file: I, from: '  if (p.network.networkId !== ctx.networkId) return', to: '  if (false) return' }] },
  { id: 'X2', name: '계정 검사 빼기 (다른 scope의 백업을 받음)', rule: '3.3 row 2', patches: [
    { file: I, from: "  if (!sameScope(p.source.scope, scope)) return wholeFile('foreign',", to: "  if (false) return wholeFile('foreign'," }] },
  { id: 'X3', name: '망을 못 읽어도 백업의 망으로 진행 (ImportOfflineError 없음)', rule: '3.2.1, 0.10.1', patches: [
    { file: I, from: 'genesis = normGenesis(a.genesis); origin = a.origin; } catch (err) { throw new ImportOfflineError(String((err as Error)?.message ?? err), err); }', to: 'genesis = normGenesis(a.genesis); origin = a.origin; } catch { genesis = p.network.genesis; }' }] },
  { id: 'X4', name: 'vault foreign-network를 busy로 안 봄', rule: '3.3 row 3', patches: [
    { file: I, from: "    if (away) return ['other-network', 'this vault holds another network\\'s states (foreign-network): archive() first'];\n", to: '' }] },
  { id: 'X5', name: '다른 망 vault에서 backup(아카이브 아님)을 만듦', rule: '2.3.4', patches: [
    { file: E, from: "  if (away && kind !== 'archive') throw new BackupExportError(", to: "  if (false) throw new BackupExportError(" }] },
  { id: 'X6', name: '실린 항목의 망 검사 빼기', rule: '2.2.2', patches: [
    { file: F, from: "  if (normGenesis(x.network) !== genesis || !genesis) return 'an entry was written on another network';\n", to: '' }] },
  { id: 'X7', name: '실린 항목의 계정 검사 빼기', rule: '2.2.2', patches: [
    { file: F, from: "  if (x.scope !== scope) return 'an entry was written for another account';\n", to: '' }] },

  // ---------------------------------------------------------------- extra probes: verdicts
  { id: 'X8', name: "'opaque'를 자기 자신과 같다고 봄", rule: '0.4, 3.5', patches: [
    { file: F, from: "export const sameHash = (a: string, b: string) => a === b && a !== 'opaque';", to: 'export const sameHash = (a: string, b: string) => a === b;' }] },
  { id: 'X9', name: '루트 검사 빼기 (root가 달라도 diverged 아님)', rule: '3.5 R', patches: [
    { file: R, from: "  if (d.root !== b.root) return 'diverged';\n", to: '' }] },
  { id: 'X10', name: "B.ancestry 경계 (D.gen = g를 diverged로)", rule: '3.5 R', patches: [
    { file: R, from: "m.generation <= p.generation || (p.to", to: "m.generation < p.generation || (p.to" }] },
  { id: 'X11', name: 'D.ancestry에 있는 백업을 newer로 (되돌리기 뒤의 옛 백업이 덮음)', rule: '3.5 R, must-fix 4-2', patches: [
    { file: R, from: "return along(b, inD) ? 'older'", to: "return along(b, inD) ? 'newer'" }] },
  { id: 'X12', name: '두 ancestry의 같은 계보를 diverged로 안 봄 (unknown으로 떨어짐)', rule: '3.5 R', patches: [
    { file: R, from: "    return passed(b, d, ofD) ? 'newer' : passed(d, b, ofB) ? 'older' : 'diverged';", to: "    return passed(b, d, ofD) ? 'newer' : passed(d, b, ofB) ? 'older' : 'unknown';" }] },
  { id: 'X13', name: '기기의 미정 호출을 busy로 안 봄', rule: '3.3 row 3', patches: [
    { file: I, from: "      else if (!entry || dev.id !== entry.id) return ['open-call', 'this device has an unsettled call on this key: reconcile() first'];\n", to: '' }] },
  { id: 'X14', name: '같은 id면 다른 호출이어도 이어 하기 (I42 ①)', rule: '3.3 row 3, 3.7', patches: [
    { file: I, from: '      else if (!sameCall(dev, entry)) return', to: '      else if (false) return' }] },
  { id: 'X15', name: '시대 검사 빼기 (다른 ledger 시대의 실린 호출을 받음)', rule: '3.3 row 3, I37', patches: [
    { file: I, from: '    if (alien) return', to: '    if (false) return' }] },
  { id: 'X16', name: 'older·diverged·unknown에서도 일지를 씀', rule: '3.3.2', patches: [
    { file: I, from: "    const verdict: Verdict = busy ? 'busy' : calls && ACCEPTED.has(r) ? 'carried' : r;", to: "    const verdict: Verdict = busy ? 'busy' : calls ? 'carried' : r;" }] },
  { id: 'X17', name: '지움 표시 newer를 allowDelete 없이 씀', rule: '3.3 row 6, must-fix 4-3', patches: [
    { file: I, from: "        if (x.row.needs === 'allowDelete' && !ch) { x.row.outcome = 'refused'; break; }\n", to: '' }] },
  { id: 'X32', name: '실린 백업의 위치 검사 빼기 (A→B→A로 해시만 같은 옛 점을 carried로, allowRollback 없이 되돌림)', rule: '3.3 row 7/10, E2E f1', patches: [
    { file: I, from: "const on = (entry || asides.length) && r0 === 'same' ? carriedOnSame(d, b) : null", to: 'const on = null as Relation | null' }] },
  { id: 'X40', name: '같은 해시 + 실린 호출에서 diverged를 carried로 (고치기 전: older만 뺌, 자기 이력이 있는 기기를 되돌림)', rule: '3.3 row 8/10, REPORT 2026-12-22 §2 라', patches: [
    { file: I, from: "  return at === 'newer' ? 'same' : at;", to: "  return at === 'newer' || at === 'diverged' || at === 'unknown' ? 'same' : at;" }] },
  { id: 'X18', name: '끝의 guard.reconcile() 빼기', rule: '3.7 ③', patches: [
    { file: I, from: '  if (carried.length || requests.length) {\n    const rs = await settled(ctx.guard, ', to: '  if (false) {\n    const rs = await settled(ctx.guard, ' }] },

  // ---------------------------------------------------------------- extra probes: N3 (FINDINGS H8) target slot, all or nothing
  { id: 'X33', name: 'ctx.contracts 검사 빼기 (앱이 가져오지 않는 계약의 줄도 씀)', rule: 'N3 (가), 3.3 row 2', patches: [
    { file: I, from: '    const other = allowed && !allowed.has(slot.contractAddress) ?', to: '    const other = false ?' }] },
  { id: 'X34', name: 'vault가 읽은 칸의 key 검사 빼기 (한 계약에 묶인 port가 지금 칸에 씀)', rule: 'N3 (가), 3.3 row 2', patches: [
    { file: I, from: "      : slot.kind === 'state' && d && typeof d.key === 'string' && d.key !== slot.key ?", to: '      : false ?' }] },
  { id: 'X35', name: 'fromVault가 vault의 key를 버림 (칸 검사가 볼 것이 없음)', rule: 'N3 (가), 1.3', patches: [
    { file: 'portable/vault-port.ts', from: "  ...(keyed && typeof m.key === 'string' ? { key: m.key } : {}),\n", to: '' }] },
  { id: 'X36', name: '되돌리기 빼기 (실패 전에 쓴 키를 그대로 둠)', rule: 'N3 (나)', patches: [
    { file: I, from: '  if (failed || lost) {\n    for (const x of done.reverse()) {', to: '  if (false) {\n    for (const x of done.reverse()) {' }] },
  { id: 'X37', name: '첫 실패 뒤에도 나머지 키를 씀', rule: 'N3 (나)', patches: [
    { file: I, from: '    if (failed || lost) { skip(t); continue; }\n', to: '' }] },
  { id: 'X38', name: '쓰기 전 기기 값 다시 읽기 빼기 (판정 뒤 바뀐 기기를 쓰다가 알게 됨)', rule: 'N3 (나), V-I10', patches: [
    { file: I, from: "      if (!same) { x.row.outcome = 'race';", to: "      if (false) { x.row.outcome = 'race';" }] },
  { id: 'X39', name: '쓰는 순서 빼기 (파일 순서대로: 새 키를 먼저 써서 실패 뒤 지움 표시가 남음)', rule: 'N3 (나)', patches: [
    { file: I, from: '  for (const t of [...todo].sort((p, q) => rank(p) - rank(q))) {', to: '  for (const t of todo) {' }] },
  { id: 'X41', name: '되돌린 지움 표시(undone)를 기록으로 봄 (같은 백업이 older: 다시 가져와도 안 끝남)', rule: '3.3.6 ③, REPORT 2026-12-22 §2 사', patches: [
    { file: R, from: "  if (d === null || (d.tombstone === true && d.undone === true)) return 'fresh';", to: "  if (d === null) return 'fresh';" }] },
  { id: 'X42', name: '새 키를 되돌릴 때 undone 표시를 안 함', rule: '3.3.6 ③, REPORT 2026-12-22 §2 사', patches: [
    { file: I, from: "stateHash: 'absent', tombstone: true, undone: true };", to: "stateHash: 'absent', tombstone: true };" }] },
  { id: 'X43', name: "fresh 쓰기를 expect null로 (되돌린 지움 표시 위에서 race)", rule: '1.3.2, REPORT 2026-12-22 §2 사', patches: [
    { file: I, from: "      case 'fresh': todo.push({ x, act: 'copy', expect: expectOf(x.d), writeState: true }); break;", to: "      case 'fresh': todo.push({ x, act: 'copy', expect: null, writeState: true }); break;" }] },
  { id: 'X44', name: 'fromVault가 vault 메타의 undone을 버림', rule: '1.3, REPORT 2026-12-22 §2 사', patches: [
    { file: 'portable/vault-port.ts', from: " ...(m.tombstone === true && m.undone === true ? { undone: true as const } : {}),", to: '' }] },
  { id: 'X45', name: 'fromVault가 importRecord에 undone을 안 넘김', rule: '1.3.2, REPORT 2026-12-22 §2 사', patches: [
    { file: 'portable/vault-port.ts', from: " ...(p.tombstone && p.undone ? { undone: true } : {}),", to: '' }] },
  { id: 'X69', name: '되돌린 지움 표시를 그 기기의 백업에 실음 (먼저 것이 older가 됨)', rule: 'I286', patches: [
    { file: 'portable/export.ts', from: "if (m1 === null || (m1.tombstone && m1.undone)) return null;", to: "if (m1 === null) return null;" }] },

  // ---------------------------------------------------------------- extra probes: stale choices (0.10)
  { id: 'X19', name: '고를 때 본 기기 값(seen) 검사 빼기', rule: '0.10, 3.3.1, V-I15', patches: [
    { file: I, from: "    if (!x.d || x.d.generation !== ch.seen.generation || x.d.stateHash !== ch.seen.stateHash) throw new StaleImportChoiceError(key, 'the device value changed');\n", to: '' }] },
  { id: 'X20', name: '선택이 지금 판정에 답하는지 검사 빼기', rule: '0.10', patches: [
    { file: I, from: '    if (!answers(ch, x.row)) throw new StaleImportChoiceError(key,', to: '    if (false) throw new StaleImportChoiceError(key,' }] },

  // ---------------------------------------------------------------- extra probes: file checks (2.1.2, 2.2.2)
  { id: 'X21', name: '겉에 다른 칸이 있어도 받음', rule: '2.1.1', patches: [
    { file: F, from: '  if (extra.length) notFile(', to: '  if (false) notFile(' }] },
  { id: 'X22', name: '안쪽 v와 겉 v 비교 빼기', rule: '2.1.2', patches: [
    { file: F, from: "  if (p.v !== outerV) bad('inner v differs from outer v');\n", to: '' }] },
  { id: 'X23', name: '공식 가져오기 개수 = points 수 검사 빼기', rule: '2.2.2, must-fix 1-3', patches: [
    { file: N, from: '      if (held.size !== want) throw new Unreadable(', to: '      if (false) throw new Unreadable(' }] },
  { id: 'X24', name: '상태 해시 = point.stateHash 검사 빼기', rule: '2.2.2', patches: [
    { file: N, from: '      if (H(v) !== pt.stateHash) throw new Unreadable(', to: '      if (false) throw new Unreadable(' }] },
  { id: 'X25', name: '가져올 때 실린 항목 검사 빼기 (조작된 항목을 받음)', rule: '2.2.2, must-fix 4-4', patches: [
    { file: N, from: '    const fault = entryFault(e, p.source.scope, p.network.genesis);', to: '    const fault = null;' }] },
  { id: 'X26', name: '실린 항목의 nextHash 검사 빼기', rule: '2.2.2', patches: [
    { file: F, from: "  if (x.nextHash !== stateHash(x.nextPrivateState)) return 'an entry nextHash does not match its next state';\n", to: '' }] },
  { id: 'X46', name: '실린 항목의 S8 표시(refused·slot·passedBy·passedRefused) 검사 빼기', rule: '2.2.2, I35 S8, I151', patches: [
    { file: F, from: '  if (x.refused === undefined ? beside || x.passedBy !== undefined : typeof', to: '  if (false) return \'\'; if (x.refused === undefined ? false : false && typeof' },
    { file: F, from: "  if ((x.refusedBy !== undefined && x.refusedBy !== 'node') ||", to: "  if (false && (x.refusedBy !== undefined && x.refusedBy !== 'node') || false &&" }] },
  { id: 'X63', name: '실려 온 호출의 바이트를 새 기기의 일지에 안 넘김', rule: 'I152', patches: [{ file: I, from: "...(!e.refused && e.refusedBy === undefined && !e.txTtl /* (I510: with less time than the request: only the device that has them sends them) */ && HEX_BYTES.test(e.tx || e.carriedTx || '') ? { tx: e.tx || e.carriedTx } : {}),", to: '' }] },
  { id: 'X57', name: '거절된 호출을 옮길 때 거절 표시를 안 실음', rule: 'I151', patches: [
    { file: I, from: '...(e.refused ? { refused: e.refused,', to: '...(false ? { refused: e.refused,' }, { file: I, from: '...(e.slot !== undefined ? { aside:', to: '...(false ? { aside:' }] },
  { id: 'X64', name: '지갑이 받았던 거절 호출을 옮길 때 그 말을 안 실음 (새 기기가 같은 요청을 새로 만듦)', rule: 'I174, I151', patches: [{ file: I, from: 'wasTaken(e) ? { taken: true as const } : ', to: '' }] },
  { id: 'X58', name: '자리 옆으로 비킨 거절 호출을 백업에 안 넣고 말도 안 함', rule: 'I151', patches: [{ file: E, from: '    journal.push(...beside);\n', to: '' }] },
  { id: 'X59', name: '이 기기에만 있는 거절 호출을 못 본 척하고 들여옴', rule: 'I151, I35 S8', patches: [{ file: I, from: 'if (aside.has(key) && !allCarried(besideOn(pend, key), asides))', to: 'if (false)' }, { file: I, from: '    if (!clear) {', to: '    if (false) {' }] },
  { id: 'X60', name: '거절된 호출을 지나간 호출의 표시(passedRefused)를 안 실음', rule: 'I151', patches: [{ file: I, from: '...(e.passedRefused?.length ? { passedRefused: e.passedRefused } : {}),', to: '' }] },
  { id: 'X61', name: '이 기기의 다른 호출이 자리에 있어도 거절된 호출을 옆에 둠', rule: 'I151', patches: [{ file: 'src/guard.ts', from: 'if (inSlot && inSlot.landed === undefined && inSlot.id !== beside.passedBy', to: 'if (false && inSlot && inSlot.landed === undefined && inSlot.id !== beside.passedBy' }] },
  { id: 'X62', name: '읽는 사이에 비켜서 착지한 거절 호출을 못 본 척하고 파일이 다 담았다고 함', rule: 'I151', patches: [{ file: E, from: 'key === k && !seenLanded.has(id)', to: 'false && key === k && !seenLanded.has(id)' }] },

  // ---------------------------------------------------------------- extra probes: export
  { id: 'X27', name: '내보낼 때 상태를 먼저 읽고 일지는 그 뒤 (PROBE-Q1 X8)', rule: '2.3.2, V-I13', patches: [
    { file: E, from: '    let entry: JournalEntry | null, legacy: JournalEntry | null;\n', to: "    const got0 = await pointAndState(vault, { kind: 'state' as const, key: t.key, contractAddress: t.contractAddress, privateStateId: t.privateStateId });\n    let entry: JournalEntry | null, legacy: JournalEntry | null;\n" },
    { file: E, from: '    const got = await pointAndState(vault, slot).catch(unreadable);', to: '    const got = got0;' }] },
  { id: 'X28', name: "'opaque' 키를 outside-range로 빼지 않음", rule: '2.3.1', patches: [
    { file: E, from: "    if (got.meta.stateHash === 'opaque') { skipped.push({ key: t.key, reason: 'outside-range' }); continue; }\n", to: '' }] },
  { id: 'X29', name: '백업 비밀번호 정책 검사 빼기', rule: '1.5.2', patches: [
    { file: E, from: '  if (!await passwordOk(o.password)) throw', to: '  if (false) throw' }] },

  // ---------------------------------------------------------------- extra probes: secrets (V-I16)
  { id: 'X30', name: '임시 저장소의 유도 키 캐시를 비우지 않음', rule: '1.3.4, V-I16, must-fix 8', patches: [
    { file: S, from: '    try { await p.invalidateEncryptionCache(); counters.invalidated++; } catch { /* nothing cached */ }', to: '    try { /* cache kept */ } catch { /* nothing cached */ }' }],
    note: 'P5 시험은 staging.ts의 셈으로 확인(Level의 모듈 안 캐시는 공개 면이 없음)' },
  { id: 'X31', name: '오류 문구에 비밀번호를 실음', rule: 'V-I16', patches: [
    { file: E, from: "throw new BackupExportError('the backup password does not meet the storage password policy (16+ characters, 3 of 4 character kinds, no runs)', { cause: 'PasswordValidationError' });", to: "throw new BackupExportError(`the backup password ${o.password} does not meet the storage password policy`);" }] },
  { id: 'X47', name: '알리지 않은 거절 표식(landed)이 있는 키를 백업에서 뺌 (자리·옆으로 옮긴 것)', rule: 'I35, ACCEPT-R3A', patches: [
    { file: E, from: '    if (entry?.landed !== undefined) { landed.add(t.key); seenLanded.add(entry.id); entry = null; }', to: '    if (false) entry = null;' },
    { file: E, from: 'if (e.landed !== undefined) told.set(e.id, lockKeyOf(e.key)); else if (', to: 'if (e.landed !== undefined) told.set(e.id, lockKeyOf(e.key)); if (' }] },
  { id: 'X48', name: '표식이 있는 기기로 가져올 때 "알린 뒤 acknowledge()" 대신 "먼저 reconcile()"이라고 함', rule: 'I35, ACCEPT-R3A', patches: [
    { file: I, from: "      if (dev.landed !== undefined && !untold(dev)) return ['tell-first', TELL_FIRST];\n", to: '' }, { file: I, from: '    if (toldAside.has(key)) return [', to: '    if (false) return [' }] },
  { id: 'X49', name: '요청 지문(req)을 백업에서 뺌', rule: 'I144', patches: [
    { file: E, from: 'if (entry) journal.push(entry);', to: 'if (entry) { const { req: _req, ...rest } = entry; journal.push(rest); }' }] },
  { id: 'X50', name: '아무도 거절하지 않은 "안 알림" 표식이 자리에 있으면 가져오기를 막음', rule: 'I50', patches: [
    { file: I, from: '      if (untold(dev)) { /* settled here', to: '      if (false) { /* settled here' }] },
  { id: 'X51', name: '옆에 있는 "안 알림" 표식을 아직 안 정해진 거절로 봐 가져오기를 막음', rule: 'I50', patches: [
    { file: I, from: '...list.entries.filter((e) => !untold(e) && (', to: '...list.entries.filter((e) => (' },
    // I151 reads the calls beside a slot a second time: with one of the two left whole this is no fault
    { file: I, from: '? null : list.entries.filter((e) => !untold(e) && isSideKey(e.key)', to: '? null : list.entries.filter((e) => isSideKey(e.key)' }] },
  { id: 'X52', name: '아무도 못 들은 요청이 든 키를 파일에 적지 않음 (새 기기가 말할 수 없음)', rule: '2.3.5, I50', patches: [
    { file: E, from: '...(taken.some((t) => landed.has(t.slot.key)) ?', to: '...(false ?' }] },
  { id: 'X53', name: '가져온 쪽 보고에 "아무도 못 들음"을 싣지 않음', rule: '2.3.5, I50', patches: [
    { file: I, from: '  for (const r of rows) if (untoldKeys.has(r.key!)) r.untold = true;\n', to: '' }] },
  { id: 'X54', name: '쓸 것이 없어도, 파일이 열리기만 하면 beforeWrite를 부름', rule: '3.7, I53', patches: [
    { file: I, from: '  if (todo.length || deployed.length || asked.length) await ctx.beforeWrite?.(', to: '  await ctx.beforeWrite?.(' }] },
  { id: 'X55', name: 'beforeWrite의 실패를 삼키고 씀 (표시 없이 복구가 시작됨)', rule: '3.7, I53', patches: [
    { file: I, from: '...[...deployed, ...asked].map((x) => x.row.key!)]);', to: '...[...deployed, ...asked].map((x) => x.row.key!)]).catch(() => {});' }] },
  { id: 'X56', name: '남의 기기가 만든 파일도 제 파일이라 함', rule: 'I53', patches: [
    { file: I, from: '...(p.source.vaultId === ctx.vault.vaultId ? { ownFile', to: '...(true ? { ownFile' }] },
  { id: 'X64', name: '값만 같으면 같은 요청으로 봄 (두 기기가 따로 한 요청 하나를 잃음)', rule: 'I167', patches: [
    { file: R, from: 'stepHere(m) === p.to', to: "m.stateHash.slice(0, 22) === p.to.split(' ')[0]" }] },
  { id: 'X65', name: '같은 요청을 끝낸 두 기기를 갈라졌다고 함', rule: 'I167', patches: [
    { file: R, from: '|| (p.to !== undefined && m.generation === p.generation + 1', to: '|| (false && m.generation === p.generation + 1' }] },
  { id: 'X66', name: '제자리에서 더 간 기기와, 그 요청만 끝낸 기기를 갈라졌다고 함', rule: 'I167', patches: [
    { file: R, from: 'p.to !== undefined && x.generation === p.generation + 1 &&', to: 'false && x.generation === p.generation + 1 &&' }] },
  { id: 'X67', name: '그 요청 뒤에 제 요청을 더 한 기기도 뒤처졌다고 함 (새 데이터를 덮음)', rule: 'I167', patches: [
    { file: R, from: 'p.to !== undefined && x.generation === p.generation + 1 &&', to: 'p.to !== undefined &&' }, { file: R, from: '`${x.generation} ${p.to}`', to: '`${p.generation + 1} ${p.to}`' }] },
  { id: 'X68', name: '옛 판이 남겨 둔 요청 이름을 지금 값의 것으로 믿음', rule: 'I167', patches: [
    { file: 'portable/format.ts', from: "m.by.startsWith(`${m.stateHash.slice(0, 22)} `)", to: 'true' }] },
];

// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };
function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

const COPIED = ['src', 'portable', 'vault'];
function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-portable-mutants-'));
  if (REF) {
    const tar = execFileSync('git', ['archive', '--format=tar', REF, '--', ...COPIED, 'test'], { cwd: PKG, maxBuffer: 1 << 30 });
    execFileSync('tar', ['-x', '--wildcards', '-C', dir, 'src', 'portable', 'vault', 'test/portable.*', 'test/virtual-clock.ts', 'test/fast-kdf.ts'], { input: tar });
  } else {
    for (const d of COPIED) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    mkdirSync(join(dir, 'test'));
    for (const f of readdirSync(join(PKG, 'test')).filter((f) => /^(portable\..*|fast-kdf|virtual-clock)\.ts$/.test(f))) cpSync(join(PKG, 'test', f), join(dir, 'test', f));
  }
  for (const f of ['package.json']) if (existsSync(join(PKG, f))) cpSync(join(PKG, f), join(dir, f));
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
  const dirty = git('status', '--porcelain', '--', 'src', 'portable', 'test').length > 0;
  const src = REF ? `git ${REF} (${git('rev-parse', '--short', REF)})` : `working tree at ${head}${dirty ? ' (uncommitted changes in src/, portable/ or test/)' : ' (clean)'}`;
  const chosen = MUTATIONS.filter((m) => !ONLY || ONLY.includes(m.id));
  say(`call-guard portable mutation check (P6), ${new Date().toISOString()}`);
  say(`source: ${src}; node ${process.version}; copies: ${JOBS}; ${ALL ? 'every test file runs' : 'stop at the first failing file'}`);
  say(`tests (in this order): ${TESTS.map((t) => t.replace('test/', '')).join(', ')}`);
  const dirs = Array.from({ length: SITES_ONLY ? 1 : Math.min(JOBS, Math.max(1, chosen.length)) }, makeCopy);
  say(`copies: ${dirs.join(', ')} (real portable/ untouched)`);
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
    const named = res.filter((r) => r.m.id.startsWith('P')), extra = res.filter((r) => r.m.id.startsWith('X'));
    const count = (l: Res[]) => `${l.filter((r) => r.status === 'caught').length}/${l.length} caught` + (l.some((r) => r.status !== 'caught') ? ` (not caught: ${l.filter((r) => r.status !== 'caught').map((r) => `${r.m.id} ${r.status}`).join(', ')})` : '');
    if (named.length) say(`RESULT P6 named (COMPLETION-CRITERIA-V2, 5): ${count(named)}`);
    if (extra.length) say(`RESULT extra probes: ${count(extra)}`);
    if (res.some((r) => r.status !== 'caught') || drift.length) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
