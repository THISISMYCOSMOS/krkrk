// Mutation check (C-A3): apply each sabotage listed in docs/INVARIANTS.md ("무작위 시나리오" section) to a TEMPORARY
// COPY of src/ + test/ (+ portable/, which imports only src/), run the test suite in the copy, and count how many are caught (some test fails).
// The real src/ is never touched.
//
//   node test/mutants.ts                 # copy the working tree
//   node test/mutants.ts --ref HEAD      # copy src/ + test/ (+ portable/) as committed at a git ref (reproducible while src/ is being edited)
//   node test/mutants.ts --log test/logs/mutants.txt   # also write the report there
//   node test/mutants.ts --only M3,M7    # run a subset
//   node test/mutants.ts --jobs 1 --all  # one copy at a time; run every test even after one failed (names every catcher)
//   node test/mutants.ts --check-sites   # only check that every patch site is found (no test runs)
//
// Rules:
//  - Each mutation is a list of exact text replacements. A replacement whose text is not found EXACTLY ONCE is an ERROR
//    (the mutation is not counted as caught), so a moved line can never pass as "caught".
//  - As in INVARIANTS.md, the runtime decision check is switched off for every mutation (its CALL in guard.ts is removed;
//    checkDecision itself stays, so its own prop test still passes). Otherwise the runtime check, not the tests, would
//    stop most of these. Other runtime checks stay unless the mutation itself removes them (noted per mutation).
//  - The unmutated copy must pass first (baseline); otherwise the run stops with an error.
//  - A test that times out counts as a failure (caught), and is marked "timeout".
//  - The tests run in the order of TESTS and, unless --all, stop at the first failure: that test is the catcher. --jobs copies
//    run side by side (default 3). A probe of start/ names its own tests (Mutation.tests).
//  - M1–M12 are the twelve named in INVARIANTS.md; C-A3 counts only those. the X ones are extra probes (reported apart).
import { mkdtempSync, cpSync, readFileSync, writeFileSync, symlinkSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';

const PKG = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const REF = opt('--ref');
const LOG = opt('--log');
const SITES_ONLY = args.includes('--check-sites'); // only check that every patch site is found (no test runs)
const ONLY = opt('--only')?.split(',').map((s) => s.trim());
const TIMEOUT_MS = Number(opt('--timeout') ?? 180_000);
const JOBS = Math.max(1, Number(opt('--jobs') ?? 3));
const ALL = args.includes('--all');

// The behavioural part of `npm test` (browser-bundle.check and tsc check bundling/types, not behaviour).
const TESTS = ['test/hash.unit.ts', 'test/journalable.unit.ts', 'test/settle.unit.ts', 'test/journal.unit.ts', 'test/journal-xproc.unit.ts', 'test/twoproc/repro-stale-remove.ts', 'test/idb.unit.ts', 'test/journal-contract.unit.ts', 'test/calltx.unit.ts', 'test/refused.unit.ts', 'test/settling.unit.ts', 'test/busy.unit.ts', 'test/silent.unit.ts', 'test/cancel.unit.ts', 'test/result.unit.ts', 'test/plain.unit.ts', 'test/told.unit.ts', 'test/pressed.unit.ts', 'test/invariants.prop.ts'];

interface Patch { file: string; from: string; to: string }
// alt: other patch sets for the SAME sabotage when the code around it changed (tried in order if `patches` does not fit).
// tests: other tests than TESTS (a probe outside src/, e.g. of start/).
interface Mutation { id: string; name: string; inv: string; patches: Patch[]; alt?: Patch[][]; note?: string; tests?: string[] }

const G = 'src/guard.ts', D = 'src/core/decide.ts', RQ = 'src/core/request.ts', SI = 'start/index.ts', SA = 'start/advice.ts';
const START_TESTS = ['test/start.unit.ts'];
/** What start/ needs beside src/ and test/ (its docs are type-checked by its test). */
const START_DIRS = ['start', 'vault', 'support', 'docs/START.md', 'docs/START.en.md', 'docs/START-DETAILS.md', 'docs/START-DETAILS.en.md', 'docs/TOOLS.md', 'docs/TOOLS.en.md', 'docs/BACKUP-STORE.md', 'docs/BACKUP-STORE.en.md'];
/** I50: the runtime check right before the bytes go, off (else it stops the sabotage before a test does). */
const NO_CHECK_TOLD: Patch = { file: 'src/core/invariants.ts', from: "  invariant(!m, 'I50',", to: "  invariant(!m || true, 'I50'," };
/** I54: the runtime checks of a cancelled call, off (else they stop the sabotage before a test does). */
const NO_CHECK_CANCELLED: Patch[] = [
  { file: 'src/core/invariants.ts', from: "  invariant(!to.cancelled || (!!to.mayCancel && RANK[to.phase] < RANK.submitting), 'I54',", to: "  invariant(true, 'I54'," },
  { file: 'src/core/invariants.ts', from: "  invariant(!from.cancelled || from.cancelled === to.cancelled, 'I54',", to: "  invariant(true, 'I54'," },
  { file: 'src/core/invariants.ts', from: "  invariant(!durable.cancelled, 'I54',", to: "  invariant(true, 'I54'," }];
const RS = 'src/core/result.ts', RESULT_TESTS = ['test/result.unit.ts'];
const EMPTY_TESTS = ['test/empty.unit.ts', 'test/invariants.prop.ts'];
const PLAIN_TESTS = ['test/plain.unit.ts'];
const CANCEL_TESTS = ['test/cancel.unit.ts', 'test/invariants.prop.ts'];
const NO_CHECK_DECISION: Patch = { file: G, from: '    checkDecision(e, o, d, margin);\n', to: '' };

const MUTATIONS: Mutation[] = [
  { id: 'M1', name: 'TTL 전에 버리기 (빈 답이면 시간과 상관없이 버림)', inv: 'I1', patches: [
    { file: D, from: '  if (late) {\n    return { outcome: \'dropped\'', to: '  if (true) {\n    return { outcome: \'dropped\'' }] },
  { id: 'M2', name: '여유 0 (TTL + 0으로 판정)', inv: 'I1', patches: [
    { file: D, from: 'const deadline = new Date(e.ttl).getTime() + marginMs;', to: 'const deadline = new Date(e.ttl).getTime() + 0;' }] },
  { id: 'M3', name: '덮어쓰기 (저장 상태가 바뀌었어도 conflict 없이 저장)', inv: 'I2', patches: [
    { file: D, from: 'if (o.storedHash !== e.prevHash) return { outcome: \'conflict\'', to: 'if (false) return { outcome: \'conflict\'' }] },
  { id: 'M4', name: '답 없을 때 버리기 (체인 무응답 = dropped)', inv: 'I7', patches: [
    { file: D, from: 'if (!o.chain.ok) return { outcome: \'offline\', action: \'none\',', to: 'if (!o.chain.ok) return { outcome: \'dropped\', action: \'delete\',' }] },
  { id: 'M5', name: 'FailFallible·FailEntirely 저장', inv: 'I8', patches: [
    { file: D, from: 'if (found.status === \'FailEntirely\') {', to: 'if (found.status === \'FailEntirely\' && false) {' },
    { file: D, from: 'if (found.status === \'FailFallible\') return { outcome: \'undecidable\', action: \'none\',', to: 'if (found.status === \'FailFallible\' && false) return { outcome: \'undecidable\', action: \'none\',' },
    // storedHash is read only for SucceedEntirely; read it for every found status so the save path is reached as written
    { file: G, from: "storedHash: c.ok && c.answer.found?.status === 'SucceedEntirely' ?", to: 'storedHash: c.ok && c.answer.found ?' }],
    // F2 (I26): the stored state is read in a block that first checks the journalable range
    alt: [[
      { file: D, from: 'if (found.status === \'FailEntirely\') {', to: 'if (found.status === \'FailEntirely\' && false) {' },
      { file: D, from: 'if (found.status === \'FailFallible\') return { outcome: \'undecidable\', action: \'none\',', to: 'if (found.status === \'FailFallible\' && false) return { outcome: \'undecidable\', action: \'none\',' },
      { file: G, from: "if (c.ok && c.answer.found?.status === 'SucceedEntirely') {", to: 'if (c.ok && c.answer.found) {' }]],
    note: 'FailEntirely·FailFallible이 SucceedEntirely와 같은 길(저장)로 감' },
  { id: 'M6', name: '다른 망 버리기 (망 비교 없앰)', inv: 'I14', patches: [
    { file: D, from: 'if (e.network && o.chain.network && e.network !== o.chain.network) {', to: 'if (false) {' }] },
  { id: 'M7', name: '저장 전 삭제 (일지 지운 뒤 저장)', inv: 'I5', patches: [
    { file: G,
      from: "    if (d.action === 'save') {\n      await ps(e.contractAddress).set(e.privateStateId, e.nextPrivateState);\n      invariant(stateHash(await ps(e.contractAddress).get(e.privateStateId)) === e.nextHash, 'I5', 'private state not saved, journal entry kept');\n    }\n    if (d.action !== 'none') await journal.remove(e.key, e.id);\n",
      to: "    if (d.action !== 'none') await journal.remove(e.key, e.id);\n    if (d.action === 'save') {\n      await ps(e.contractAddress).set(e.privateStateId, e.nextPrivateState);\n      invariant(stateHash(await ps(e.contractAddress).get(e.privateStateId)) === e.nextHash, 'I5', 'private state not saved, journal entry kept');\n    }\n" }],
    // 0.1.1 (I28 and later checks around the write): the journal entry is removed first thing in the save branch
    alt: [[{ file: G, from: "    if (d.action === 'save') {\n      const gate = await scopeHere('before saving its private state');", to: "    if (d.action === 'save') {\n      await journal.remove(e.key, e.id);\n      const gate = await scopeHere('before saving its private state');" }],
      // 0.1.1 (I34): the save branch starts with the held() check
      [{ file: G, from: "    if (d.action === 'save') {\n      if (!held()) return lostHold('before saving its private state'); // I34\n", to: "    if (d.action === 'save') {\n      await journal.remove(e.key, e.id);\n      if (!held()) return lostHold('before saving its private state'); // I34\n" }]] },
  { id: 'M8', name: 'submitting 쓰기 빼기 (메모리만 바꾸고 노드로 보냄)', inv: 'I3', patches: [
    { file: G,
      from: "        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n",
      to: "        Object.assign(entry, { phase: 'submitting', txIds: info.txIds, ttl });\n" }],
    note: '제출 직전 runtime 검사(checkSubmittable) 호출도 같이 뺌',
    // S8 (2026-12-22): the code around it changed (tx bytes journaled, I47 resend, pruned answers)
    alt: [[{ file: G, from: "        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}) });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n", to: "        Object.assign(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}) });\n" }],
      // S8 (passedRefused): the refused calls it went past are journaled with the same write
      [{ file: G, from: "        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}), ...(past.length ? { passedRefused: past } : {}) });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n", to: "        Object.assign(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}), ...(past.length ? { passedRefused: past } : {}) });\n" }],
      // I54: the write asks first whether the call was cancelled (stepOn)
      [{ file: G, from: "        await stepOn(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}), ...(info.fallibleIn?.length ? { fallibleIn: [...info.fallibleIn] } : {}) }, cleanup, async () => {\n          const past = open.length ? await markPassed(open, entry, held) : [];\n          return past.length ? { passedRefused: past } : {};\n        });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n", to: "        const past = open.length ? await markPassed(open, entry, held) : [];\n        Object.assign(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}), ...(past.length ? { passedRefused: past } : {}) });\n" }],
      // I160 (backup: 'first'): what the write says is put together before it (goes)
      [{ file: G, from: "        await stepOn(entry, goes, cleanup, async () => {\n          const past = open.length ? await markPassed(open, entry, held) : [];\n          return past.length ? { passedRefused: past } : {};\n        });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n", to: "        const past = open.length ? await markPassed(open, entry, held) : [];\n        Object.assign(entry, goes, past.length ? { passedRefused: past } : {});\n" }],
      // I199: the last looks and the write are in a loop now
      [{ file: G, from: "          if (await stepOn(entry, goes, cleanup, async () => {\n            const past = open.length ? await markPassed(open, entry, held_) : [];\n            return past.length ? { passedRefused: [...new Set([...(entry.passedRefused ?? []), ...past])] } : {};\n          }, () => clock.mono() - looked > LOOK_MS)) break;\n", to: "          const past = open.length ? await markPassed(open, entry, held_) : [];\n          Object.assign(entry, goes, past.length ? { passedRefused: [...new Set([...(entry.passedRefused ?? []), ...past])] } : {}); void looked; break;\n" },
        { file: G, from: "        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n", to: '' }]] },
  { id: 'M9', name: '전송 오류 뒤 버리기 (제출 호출이 던지면 바로 지움)', inv: 'I1', patches: [
    { file: G, from: 'if (isPreSubmit(entry) || (rejected && fastDrop)) {', to: 'if (true) {' }],
    // 0.1.1-rc3 (ACCEPTANCE-RC3 #4): fastDrop is gone
    alt: [[{ file: G, from: '      if (isPreSubmit(entry)) { await journal.remove(key, entry.id)', to: '      if (true) { await journal.remove(key, entry.id)' }],
      // I49 (ACCEPTANCE-RC3-R2): the wallet's answer is read after the hand-over
      [{ file: G, from: "          let refusal = '';\n", to: "          let refusal = '';\n          if (failed && !walletRefused(failed.err)) { await journal.remove(key, entry.id); throw notSent(failed.err); }\n" }]] },
  { id: 'M10', name: 'update 순서 되돌리기 (메모리 먼저, 일지 쓰기 나중)', inv: 'I19', patches: [
    { file: G, from: '    await journal.put(next);\n    Object.assign(e, next);\n', to: '    Object.assign(e, next);\n    await journal.put(next);\n' }] },
  { id: 'M11', name: '착지 안 한 resolve (체인 상태 검사 없앰)', inv: 'I11', patches: [
    { file: G, from: "if (s !== 'SucceedEntirely' && s !== 'FailFallible') throw", to: 'if (false) throw' }] },
  { id: 'M12', name: '같은 망 discard (망 검사 없앰)', inv: 'I14', patches: [
    { file: G, from: 'if (!e.network || e.network === here) throw', to: 'if (false) throw' }],
    // after discard(key, { force }) was added (T10): the foreign-network branch is taken for every readable entry
    alt: [[{ file: G, from: '    if (e.network && e.network !== here) {\n      await journal.remove(key, e.id);', to: '    if (true) {\n      await journal.remove(key, e.id);' }],
      // 0.1.1 (I32): the branch first checks that the entry is the one shown
      [{ file: G, from: "    if (e.network && e.network !== here) {\n      checkSeen(e, undefined, { id: seenId }, 'discard');\n", to: "    if (true) {\n      checkSeen(e, undefined, { id: seenId }, 'discard');\n" }],
      // 0.1.1-rc2 (FABLE-REVIEW-G): checkSeen also gets the optional storedHash
      [{ file: G, from: "    if (e.network && e.network !== here) {\n      checkSeen(e, shownNow, seenNow, 'discard');\n", to: "    if (true) {\n      checkSeen(e, shownNow, seenNow, 'discard');\n" }]] },

  // Extra probes (not part of the 12).
  { id: 'X1', name: 'id 조건 없는 remove (MemoryJournalStore가 남의 항목도 지움)', inv: 'I9', patches: [
    { file: 'src/journal/memory.ts', from: 'if (id !== undefined) {', to: 'if (false) {' }] },
  { id: 'X2', name: '16진수 아닌 거래 번호 받기', inv: 'I21', patches: [
    { file: G, from: 'const txIds = (info.txIds ?? []).map(normTxId);', to: 'const txIds = (info.txIds ?? []).map((t: any) => (t == null ? null : String(t)));' },
    { file: 'src/core/invariants.ts', from: "  invariant(txIds.every((t) => normTxId(t) === t), 'I21',", to: "  invariant(true, 'I21'," }],
    note: 'runtime I21 검사도 같이 끔' },
  { id: 'X3', name: '사건·오류에 nextPrivateState 흘림', inv: 'I25', patches: [
    { file: 'src/core/types.ts', from: "'createdAt', 'pressedAt', 'updatedAt'] as const", to: "'createdAt', 'pressedAt', 'updatedAt', 'nextPrivateState'] as const" }] },
  { id: 'X4', name: 'resolve 저장 뒤 다시 읽기 빼기', inv: 'I5', patches: [
    { file: G, from: "      invariant(stateHash(await ps(e.contractAddress).get(e.privateStateId)) === want, 'I5', 'resolve: private state not saved, journal entry kept');\n", to: '' }],
    alt: [[{ file: G, from: "      invariant(stateHash(back) === want, 'I5', 'resolve: private state not saved, journal entry kept');\n", to: '' }]] },
  { id: 'X5', name: '답에 망이 없어도 받기 (look의 망 검사 없앰)', inv: 'I14', patches: [
    { file: G, from: "      if (e.network && !answer.network) return { ok: false, why: 'the chain reader gave no network (genesis hash) with its answer' };\n", to: '' }] },
  { id: 'X6', name: '한 키에 두 정리자 (Node 프로세스 안 잠금 없앰)', inv: 'I18', patches: [
    { file: 'src/lock/owner.ts', from: '      if (HELD.has(key)) return BUSY;\n', to: '' }] },
  { id: 'X7', name: 'H2 ≥ H1 무시', inv: 'I1', patches: [
    { file: 'src/chain/indexer.ts', from: 'if (!Number.isSafeInteger(h2) || h2 < h1) throw', to: 'if (false) throw' }] },
  { id: 'X8', name: 'H1 블록 해시 비교 무시', inv: 'I1/I14', patches: [
    { file: 'src/chain/indexer.ts', from: 'if (hashOf(d.at, `block ${h1}`) !== hash1) throw', to: 'if (false) throw' }] },
  { id: 'X9', name: '시간을 R2(조회와 같은 요청) 뒤에 읽기', inv: 'I1', patches: [
    // re-read R1 after R2, so the time comes from a head at least as new as the lookups' (the old single-request bug)
    { file: 'src/chain/indexer.ts', from: '      return { time, found, network };', to: "      const d3 = await post('{ block { height timestamp hash } }'); const ts3 = d3?.block?.timestamp;\n      return { time: typeof ts3 === 'number' ? new Date(ts3 < 1e12 ? ts3 * 1000 : ts3) : time, found, network };" }],
    // S7 (2026-12-21): the answer carries block 1 (origin, I14 / B1)
    // I250: the answer is given with the head it was read at
    alt: [[{ file: 'src/chain/indexer.ts', from: '    return { head: h1, answer: { time, found,', to: "    const d3 = await post('{ block { height timestamp hash } }'); const ts3 = d3?.block?.timestamp;\n    return { head: h1, answer: { time: typeof ts3 === 'number' ? new Date(ts3 < 1e12 ? ts3 * 1000 : ts3) : time, found," }], [{ file: 'src/chain/indexer.ts', from: "      return { time, found, network, ...(origin !== undefined ? { origin } : {}), ...(pruned ? { pruned: true as const } : {}) };", to: "      const d3 = await post('{ block { height timestamp hash } }'); const ts3 = d3?.block?.timestamp;\n      return { time: typeof ts3 === 'number' ? new Date(ts3 < 1e12 ? ts3 * 1000 : ts3) : time, found, network, ...(origin !== undefined ? { origin } : {}), ...(pruned ? { pruned: true as const } : {}) };" }], [{ file: 'src/chain/indexer.ts', from: '      return { time, found, network, ...(origin !== undefined ? { origin } : {}) };', to: "      const d3 = await post('{ block { height timestamp hash } }'); const ts3 = d3?.block?.timestamp;\n      return { time: typeof ts3 === 'number' ? new Date(ts3 < 1e12 ? ts3 * 1000 : ts3) : time, found, network, ...(origin !== undefined ? { origin } : {}) };" }]] },
  // T10 round 2: the cross-process file journal (T3 bugs 1 and 2) and the guard's cross-process hold (I18).
  { id: 'X10', name: 'callTx가 빈 일지 파일을 id 없이 지움 (T3 버그 1의 guard 쪽)', inv: 'I6/I9', patches: [
    { file: G, from: 'if (!other) { if (attempt < 3) continue; throw', to: 'if (!other) { await journal.remove(entry.key); continue; } if (!other) { throw' }] },
  { id: 'X11', name: 'remove의 잠금 안 id 재확인 없앰 (T3 버그 2)', inv: 'I9', patches: [
    { file: 'src/journal/file.ts', from: '      if (id !== undefined) { const cur = await this.read(key).catch(() => undefined); if (cur && cur.id !== id) return; }\n', to: '' }],
    // A10 (I33 나): the check under the lock reads current() and fails closed
    alt: [[{ file: 'src/journal/file.ts', from: "      if (id !== undefined) { const cur = await this.current(key); if (cur.kind !== 'entry' || cur.e.id !== id) return; }\n", to: '' }]] },
  { id: 'X12', name: 'create를 O_EXCL 열기 + 쓰기로 되돌림 (빈 파일이 보임, T3 버그 1의 저장소 쪽)', inv: 'I6', patches: [
    { file: 'src/journal/file.ts', from: '    if (!linkNew(this.file(e.key), box, true)) return false;\n    syncDir(this.dir); return true;', to: "      { let fd = -1; try { fd = openSync(this.file(e.key), 'wx'); } catch (err: any) { if (err?.code !== 'EEXIST') throw err; } if (fd >= 0) { try { writeSync(fd, box); fsyncSync(fd); } finally { closeSync(fd); } syncDir(this.dir); return true; } return false; }" }] },
  { id: 'X13', name: 'guard가 일지의 프로세스 간 잠금(hold)을 잡지 않음', inv: 'I18', patches: [
    { file: G, from: '    const release = journal.hold ? await journal.hold(key) : null;\n    if (journal.hold && !release) return BUSY;\n', to: '    const release = null as (null | (() => Promise<void>));\n' }] },
  // F2: I26 (Fable F must-fix 1): values the journal cannot carry exactly (Map, Set, Date, class instances, ...).
  { id: 'X14', name: 'callTx가 값 범위 검사를 하지 않음 (Map·Set·Date가 든 상태를 일지에 적고 보냄)', inv: 'I26', patches: [
    { file: G, from: "      assertJournalable(prev, 'stored private state');\n", to: '' },
    { file: G, from: "      assertJournalable(made, 'nextPrivateState');\n", to: '' }] },
  { id: 'X15', name: 'settle이 범위 밖 저장 상태도 해시로 판정 (Map이 든 저장 상태를 {}로 비교)', inv: 'I26/I2', patches: [
    { file: G, from: "        try { assertJournalable(stored, 'stored private state'); storedHash = stateHash(stored); }", to: "        try { storedHash = stateHash(stored); }" }],
    // 0.1.1 (I28/I32): the stored state is read in readStored(), shared by settle and resolve
    alt: [[{ file: G, from: "    try { assertJournalable(stored, 'stored private state'); return { ok: true, hash: stateHash(stored) }; }", to: "    try { return { ok: true, hash: stateHash(stored) }; }" }]] },
  // rc3 (Fable F2 recommendations 1 and 3).
  { id: 'X16', name: "resolve('store')가 일지의 nextHash와 비교 (rc1 항목에서 저장 뒤 거짓 I5)", inv: 'I5', patches: [
    { file: G, from: '      const want = stateHash(value);\n', to: "      const want = action === 'store' ? e.nextHash ?? stateHash(value) : stateHash(value);\n" }] },
  { id: 'X17', name: '빼앗긴 hold를 제출 직전에 보지 않음 (다른 프로세스가 잡은 뒤에도 보냄)', inv: 'I18', patches: [
    { file: G, from: "        if (!held_()) throw new PendingCallError(entry, 'the cross", to: "        if (false) throw new PendingCallError(entry, 'the cross" }] },
  // rc4 (Fable triage A11): account scope.
  { id: 'X18', name: '계정 범위 검사 빼기 (다른 계정 항목도 판정해 이 계정 저장소에 저장·삭제)', inv: 'I27', patches: [
    { file: D, from: "    if (o.pre !== true) throw new Error('decide: pre-submit entry needs an owner observation');\n    if (otherScope(e, o.scope)) return foreignScope(e, o);\n", to: "    if (o.pre !== true) throw new Error('decide: pre-submit entry needs an owner observation');\n" },
    { file: D, from: "  if (o.pre !== false) throw new Error('decide: submitted entry needs a chain observation');\n  if (otherScope(e, o.scope)) return foreignScope(e, o);\n", to: "  if (o.pre !== false) throw new Error('decide: submitted entry needs a chain observation');\n" },
    { file: G, from: "      const c = other ? { ok: false as const, why: 'entry of another account' } :", to: "      const c = false ? { ok: false as const, why: 'entry of another account' } :" }],
    note: 'decide의 두 범위 검사와 settle의 다른 계정 조회 생략을 같이 뺌(resolve·discard 거부는 그대로)' },
  // rc5 (Fable F4 must-fix 1, recommendations 2 and 3).
  { id: 'X19', name: '올림 검사가 옛 항목 읽기 실패를 "없음"으로 삼킴 (rc4의 .catch(() => null))', inv: 'I6/I27', patches: [
    { file: G, from: '      const legacy = await journal.get(keyOf(contractAddress, privateStateId)); // throws: blocked until fixed or discarded', to: '      const legacy = await journal.get(keyOf(contractAddress, privateStateId)).catch(() => null);' }],
    alt: [[{ file: G, from: '      const legacy = await journal.get(await slotOf(contractAddress, privateStateId, request, undefined));', to: '      const legacy = await journal.get(await slotOf(contractAddress, privateStateId, request, undefined)).catch(() => null);' }]] },
  { id: 'X20', name: 'callInfo가 깨진 세부 정보에서 던짐 (rc4 꼴: 저장됐는데 offline으로 알림)', inv: 'I19', patches: [
    { file: G, from: '    } catch { return \'\'; }\n  }\n', to: '    } catch (err) { throw err; }\n  }\n' },
    { file: G, from: "      const segs = Array.isArray(f.segments) ? f.segments.filter((g: any) => g && typeof g === 'object' && (typeof g.id === 'number' || typeof g.id === 'string') && typeof g.success === 'boolean') : [];", to: "      const segs: any[] = (f.segments as any) ?? [];" },
    { file: G, from: "      const cls = Array.isArray(f.calls) ? f.calls.filter((c: any) => c && typeof c === 'object' && typeof c.address === 'string' && c.address) : [];", to: "      const cls: any[] = (f.calls as any) ?? [];" }] },
  { id: 'X21', name: 'force만으로 다른 계정 항목을 지움 (allowOtherScope 확인 빼기)', inv: 'I27', patches: [
    { file: G, from: '    if (otherScope(e, scope) && !(opts?.force && opts.allowOtherScope === true)) throw', to: '    if (otherScope(e, scope) && !opts?.force) throw' }] },
  // 0.1.1 (Fable 4fbb9c4 W1, 8229cb2 W1): I28-I35.
  { id: 'X22', name: 'otherScope를 옛 정의로 (scope 없는 항목을 scope guard가 "예전처럼" 정리)', inv: 'I29', patches: [
    { file: D, from: '=> e.scope !== scope && !(e.privateStateId', to: '=> e.scope !== undefined && e.scope !== scope && !(e.privateStateId' }] },
  { id: 'X23', name: 'ps.set 직전 scopeNow 확인 빼기 (읽은 뒤 계정이 바뀌어도 씀)', inv: 'I28', patches: [
    { file: G, from: "      const gate = await scopeHere('before saving its private state'); if (!gate.ok) return keep(gate);\n", to: '' }] },
  { id: 'X24', name: 'ps.set 뒤 scopeNow 확인 빼기 (쓰는 도중 바뀌어도 일지를 지움)', inv: 'I28', patches: [
    { file: G, from: "      const w1 = await scopeAfterWrite('saved its private state'); if (w1) return keep(w1);\n", to: '' },
    { file: G, from: "      const w2 = await scopeAfterWrite('saved and read back its private state'); if (w2) return keep(w2); // a switch during the read-back is I28, not I5\n", to: '' }],
    note: 'I5 다시 읽기 앞뒤의 두 확인(checkStoreScope 호출)을 같이 뺌' },
  { id: 'X25', name: '잠금 해제 오류가 결과를 덮음 (0.1.0의 finally: stored·pending 대신 맨 Error)', inv: 'I30', patches: [
    { file: G, from: "        cleanup?.push(detail); emit({ kind: 'warning', key, code: 'hold-release-failed', detail });\n", to: "        cleanup?.push(detail); emit({ kind: 'warning', key, code: 'hold-release-failed', detail }); throw err;\n" }],
    alt: [[{ file: G, from: "        if (!cleanup?.includes(detail)) { cleanup?.push(detail); emit({ kind: 'warning', key, code: 'hold-release-failed', detail }); } // once per call (it takes its locks more than once, I49)\n", to: "        if (!cleanup?.includes(detail)) { cleanup?.push(detail); emit({ kind: 'warning', key, code: 'hold-release-failed', detail }); } // once per call (it takes its locks more than once, I49)\n        throw err;\n" }]] },
  { id: 'X26', name: "삭제 실패를 확인 없이 'kept'라고 말함", inv: 'I31', patches: [
    { file: G, from: "      const said: JournalState = back?.id === e.id ? 'kept' : 'unknown';\n      checkCleanupClaim(said, back, e.id);\n", to: "      const said: JournalState = 'kept';\n" }],
    note: 'runtime checkCleanupClaim 호출도 같이 뺌',
    // S8 (2026-12-22): the code around it changed (tx bytes journaled, I47 resend, pruned answers)
    alt: [[{ file: G, from: "      const said: JournalState = back?.id === e.id && gone === null ? 'kept' : 'unknown';\n      checkCleanupClaim(said, back, e.id);\n", to: "      const said: JournalState = 'kept';\n" }]] },
  { id: 'X27', name: '사람의 결정에서 seen.id 확인 빼기 (옛 확인창이 다른 호출의 항목을 지우거나 덮음)', inv: 'I32', patches: [
    { file: G, from: '    if (!e || e.id !== seen.id) throw new StaleDecisionError(key, seen,', to: '    if (!e) throw new StaleDecisionError(key, seen,' },
    { file: G, from: "    checkSeen(e, now, seen, typeof action === 'string' ? action : 'set');\n", to: '' },
    { file: G, from: '    if (seenId === undefined) throw new StaleDecisionError(key, {}, { id: e.id },', to: '    if (false) throw new StaleDecisionError(key, {}, { id: e.id },' },
    { file: G, from: '    if (e.id !== seenId) throw new StaleDecisionError(key, { id: seenId },', to: '    if (false) throw new StaleDecisionError(key, { id: seenId },' },
    { file: G, from: "      checkSeen(e, undefined, { id: seenId }, 'discard');\n", to: '' },
    { file: G, from: "    checkSeen(e, undefined, { id: seenId }, 'discard');\n    stillHeld();\n", to: '    stillHeld();\n' }],
    // 0.1.1-rc1 (FABLE-81654d1 I32 조임): checkSeen in resolve also gets the chain status
    alt: [[
      { file: G, from: '    if (!e || e.id !== seen.id) throw new StaleDecisionError(key, seen,', to: '    if (!e) throw new StaleDecisionError(key, seen,' },
      { file: G, from: "    checkSeen(e, now, seen, typeof action === 'string' ? action : 'set', s, both);\n", to: '' },
      { file: G, from: '    if (seenId === undefined) throw new StaleDecisionError(key, {}, { id: e.id },', to: '    if (false) throw new StaleDecisionError(key, {}, { id: e.id },' },
      { file: G, from: '    if (e.id !== seenId) throw new StaleDecisionError(key, { id: seenId },', to: '    if (false) throw new StaleDecisionError(key, { id: seenId },' },
      { file: G, from: "      checkSeen(e, undefined, { id: seenId }, 'discard');\n", to: '' },
      { file: G, from: "    checkSeen(e, undefined, { id: seenId }, 'discard');\n    stillHeld();\n", to: '    stillHeld();\n' }],
      // 0.1.1-rc2 (FABLE-REVIEW-G): discard's checkSeen gets the optional storedHash (and the force path checks I38 after it)
      [
      { file: G, from: '    if (!e || e.id !== seen.id) throw new StaleDecisionError(key, seen,', to: '    if (!e) throw new StaleDecisionError(key, seen,' },
      { file: G, from: "    checkSeen(e, now, seen, typeof action === 'string' ? action : 'set', s, both);\n", to: '' },
      { file: G, from: '    if (seenId === undefined) throw new StaleDecisionError(key, {}, { id: e.id },', to: '    if (false) throw new StaleDecisionError(key, {}, { id: e.id },' },
      { file: G, from: '    if (e.id !== seenId) throw new StaleDecisionError(key, { id: seenId },', to: '    if (false) throw new StaleDecisionError(key, { id: seenId },' },
      { file: G, from: "      checkSeen(e, shownNow, seenNow, 'discard');\n", to: '' },
      { file: G, from: "    checkSeen(e, shownNow, seenNow, 'discard');\n    checkForce(", to: '    checkForce(' }],
      // S7 (2026-12-21): discard() has a second foreign branch (another instance of the network, I14 / B1)
      [
      { file: G, from: '    if (!e || e.id !== seen.id) throw new StaleDecisionError(key, seen,', to: '    if (!e) throw new StaleDecisionError(key, seen,' },
      { file: G, from: "    checkSeen(e, now, seen, typeof action === 'string' ? action : 'set', s, both);\n", to: '' },
      { file: G, from: '    if (seenId === undefined) throw new StaleDecisionError(key, {}, { id: e.id },', to: '    if (false) throw new StaleDecisionError(key, {}, { id: e.id },' },
      { file: G, from: '    if (e.id !== seenId) throw new StaleDecisionError(key, { id: seenId },', to: '    if (false) throw new StaleDecisionError(key, { id: seenId },' },
      { file: G, from: "      checkSeen(e, shownNow, seenNow, 'discard');\n      stillHeld();\n      await journal.remove(key, e.id); await freeCoins(e.id);\n      return done({ key, action: 'discard', entry: entryInfo(e), detail: `written on another network", to: "      stillHeld();\n      await journal.remove(key, e.id); await freeCoins(e.id);\n      return done({ key, action: 'discard', entry: entryInfo(e), detail: `written on another network" },
      { file: G, from: "      checkSeen(e, shownNow, seenNow, 'discard');\n      stillHeld();\n      await journal.remove(key, e.id); await freeCoins(e.id);\n      return done({ key, action: 'discard', entry: entryInfo(e), detail: `${elsewhere", to: "      stillHeld();\n      await journal.remove(key, e.id); await freeCoins(e.id);\n      return done({ key, action: 'discard', entry: entryInfo(e), detail: `${elsewhere" },
      { file: G, from: "    checkSeen(e, shownNow, seenNow, 'discard');\n    checkForce(", to: '    checkForce(' }]],
    note: 'resolve·discard 둘 다; runtime checkSeen 호출도 같이 뺌' },
  { id: 'X28', name: "사람의 결정에서 storedHash 확인 빼기 (확인창 뒤 바뀐 저장값을 'store'가 덮음)", inv: 'I32', patches: [
    { file: G, from: '      if (now !== seen.storedHash) throw new StaleDecisionError(', to: '      if (false) throw new StaleDecisionError(' },
    { file: G, from: "    checkSeen(e, now, seen, typeof action === 'string' ? action : 'set');\n", to: '' }],
    // 0.1.1-rc1 (I32 가): the stored state is compared for every action
    alt: [[{ file: G, from: '    if (now !== seen.storedHash) throw new StaleDecisionError(', to: '    if (false) throw new StaleDecisionError(' },
      { file: G, from: "    checkSeen(e, now, seen, typeof action === 'string' ? action : 'set', s, both);\n", to: '' }]],
    note: 'runtime checkSeen 호출도 같이 뺌' },
  { id: 'X29', name: 'reconcile의 잠금 안 재조회 오류를 "없음"으로 (.catch(() => null))', inv: 'I33', patches: [
    // S8 (2026-12-22): the main loop's read passes mayResend (I47); the same text without it is now the re-settle loop
    // (I32 S8). Both reads swallow the error. The S8 full run on 784ed57 reported SURVIVED: the old single patch matched
    // only the re-settle loop's read, so the main loop was never broken.
    { file: G, from: "const cur = await journal.get(e.key); return cur?.id === e.id ? settle(cur, held, undefined, true) : null;", to: "const cur = await journal.get(e.key).catch(() => null); return cur?.id === e.id ? settle(cur, held, undefined, true) : null;" },
    { file: G, from: 'const cur = await journal.get(e.key); return cur?.id === e.id ? settle(cur, held) : null;', to: 'const cur = await journal.get(e.key).catch(() => null); return cur?.id === e.id ? settle(cur, held) : null;' }],
    // ACCEPTANCE-RC3 #1 (2026-12-22): the reads are now followed by a try (the result shows the entry as it was left)
    alt: [[{ file: G, from: 'const cur = await journal.get(e.key); if (cur?.id !== e.id) return null;\n', to: 'const cur = await journal.get(e.key).catch(() => null); if (cur?.id !== e.id) return null;\n' },
      { file: G, from: 'const cur = await journal.get(e.key); if (cur?.id !== e.id) return null; try {', to: 'const cur = await journal.get(e.key).catch(() => null); if (cur?.id !== e.id) return null; try {' }],
      // ACCEPTANCE-RC3 #7: the read is noted (read = true)
      [{ file: G, from: 'const cur = await journal.get(e.key); if (cur?.id !== e.id) return null; read = true;\n', to: 'const cur = await journal.get(e.key).catch(() => null); if (cur?.id !== e.id) return null; read = true;\n' },
      { file: G, from: 'const cur = await journal.get(e.key); if (cur?.id !== e.id) return null; read = true; try {', to: 'const cur = await journal.get(e.key).catch(() => null); if (cur?.id !== e.id) return null; read = true; try {' }]] },
  // X30a-i (A10, I33 나 / I30 / I31 in the journal stores, lane J's contract): put / remove(key, id) must not treat an entry
  // whose id cannot be read as "none" or as this call's; a lock whose release failed is abandoned; a remove that unlinked but
  // could not sync says removed: true.
  { id: 'X30a', name: 'FileJournalStore.put: id를 못 읽는 항목을 이 호출의 것으로 보고 덮어씀 (current() 실패를 entry로)', inv: 'I33/I9', patches: [
    { file: 'src/journal/file.ts', from: '      const cur = await this.current(e.key); // I33 (나): a file whose id cannot be read throws here, nothing written\n', to: "      const cur: Current = await this.current(e.key).catch(() => ({ kind: 'entry', e }));\n" }] },
  { id: 'X30b', name: 'FileJournalStore.remove(key, id): id를 못 읽는 항목을 이 호출의 것으로 보고 지움', inv: 'I33/I9', patches: [
    { file: 'src/journal/file.ts', from: "      if (id !== undefined) { const cur = await this.current(key); if (cur.kind !== 'entry' || cur.e.id !== id) return; }\n", to: "      if (id !== undefined) { const cur: Current = await this.current(key).catch(() => ({ kind: 'entry', e: { id } as JournalEntry })); if (cur.kind !== 'entry' || cur.e.id !== id) return; }\n" }] },
  { id: 'X30c', name: 'MemoryJournalStore: put·remove(key, id)의 읽기 실패를 삼킴 (put은 덮어쓰고 remove는 지움)', inv: 'I33/I9', patches: [
    { file: 'src/journal/memory.ts', from: '    const cur = await this.get(e.key); // I33 (나): unreadable or a failed read throws here, nothing written\n', to: '    const cur = await this.get(e.key).catch(() => null);\n' },
    { file: 'src/journal/memory.ts', from: '    if (id !== undefined) { const cur = await this.get(key); if (!cur || cur.id !== id) return; }', to: '    if (id !== undefined) { const cur = await this.get(key).catch(() => ({ id }) as JournalEntry); if (!cur || cur.id !== id) return; }' }] },
  { id: 'X30d', name: 'IndexedDbJournalStore: #id 없는 상자를 이 호출의 것으로 봄 (put이 덮고 remove가 지움)', inv: 'I33/I9', patches: [
    { file: 'src/journal/indexeddb.ts', from: '    if (cur.present && cur.id === undefined) { abort(t); throw noId(e.key); }\n', to: '    if (cur.present && cur.id === undefined) cur = { present: true, id: e.id };\n' },
    { file: 'src/journal/indexeddb.ts', from: '      if (cur.id === undefined) { abort(t); throw noId(key); }\n', to: '      if (cur.id === undefined) cur = { present: true, id };\n' }] },
  { id: 'X30f', name: '해제 실패한 자기 잠금을 버려진 것으로 보지 않음 (ABANDONED 확인 빼기)', inv: 'I30', patches: [
    { file: 'src/journal/file.ts', from: '    if (ABANDONED.has(seen)) return true; // our own, its release failed (I30)\n', to: '' }] },
  { id: 'X30g', name: 'hold 해제 실패 때 토큰을 ABANDONED에 넣지 않음', inv: 'I30', patches: [
    { file: 'src/journal/file.ts', from: '      try { this.unlock(f, token!); } catch (err) { ABANDONED.add(token!); throw err; }\n', to: '      try { this.unlock(f, token!); } catch (err) { throw err; }\n' }] },
  { id: 'X30h', name: '작업 잠금 해제 실패 때 토큰을 ABANDONED에 넣지 않음', inv: 'I30', patches: [
    { file: 'src/journal/file.ts', from: '    const unlock = () => { try { this.unlock(f, token!); } catch { ABANDONED.add(token!); } };\n', to: '    const unlock = () => { try { this.unlock(f, token!); } catch { /* ignored */ } };\n' }] },
  { id: 'X30i', name: 'remove가 지운 뒤 폴더 동기화 실패를 removed 표시 없이 던짐', inv: 'I31', patches: [
    { file: 'src/journal/file.ts', from: '      try { syncDir(this.dir); } catch (err) { throw removedNotSynced(err); }\n', to: '      syncDir(this.dir);\n' }] },
  { id: 'X31', name: 'ps.set 직전 held() 빼기 (잠금을 잃은 프로세스가 옛 후보를 씀)', inv: 'I34', patches: [
    { file: G, from: "      if (!held()) return lostHold('before saving its private state'); // I34\n", to: '' }] },
  { id: 'X32', name: "제출 뒤 오류에도 wasNotSent (넘긴 뒤의 CallNotStoredError까지 '보내지 않음'으로 표식)", inv: 'I35', patches: [
    { file: G, from: '      throw sent.handed ? err : notSent(err);\n    }', to: '      throw notSent(err);\n    }' },
    { file: G, from: ' || err instanceof InvariantError || err instanceof CallNotStoredError) return err;', to: ' || err instanceof InvariantError) return err;' }],
    alt: [[
      { file: G, from: "      throw withEarlier(sent.handed || again ? err : notSent(err));", to: '      throw withEarlier(notSent(err));' },
      { file: G, from: ' || err instanceof InvariantError || err instanceof CallNotStoredError) return err;', to: ' || err instanceof InvariantError) return err;' }], [
      { file: G, from: '    catch (err) { throw sent.handed ? err : notSent(err); }', to: '    catch (err) { throw notSent(err); }' },
      { file: G, from: ' || err instanceof InvariantError || err instanceof CallNotStoredError) return err;', to: ' || err instanceof InvariantError) return err;' }]] },
  // 0.1.1-rc1 (FABLE-81654d1): I32 조임 (가)(나), I28-1b.
  { id: 'X33', name: "resolve('drop')의 storedHash 확인 빼기 (옛 확인창의 drop이 바뀐 저장값 위에서 후보를 지움)", inv: 'I32', patches: [
    { file: G, from: '    if (now !== seen.storedHash) throw new StaleDecisionError(', to: "    if (action !== 'drop' && now !== seen.storedHash) throw new StaleDecisionError(" },
    { file: 'src/core/invariants.ts', from: "  invariant(storedHash !== undefined && storedHash === seen.storedHash, 'I32',", to: "  invariant(action === 'drop' || (storedHash !== undefined && storedHash === seen.storedHash), 'I32'," }],
    note: 'runtime checkSeen의 drop 저장값 비교도 같이 뺌' },
  { id: 'X34', name: 'resolve의 재판정 빼기 (reconcile이 스스로 정리할 호출에도 사람의 결정을 받음)', inv: 'I32', patches: [
    { file: G, from: "    if (d.outcome !== 'conflict' && d.outcome !== 'undecidable') throw new StaleDecisionError(", to: '    if (false) throw new StaleDecisionError(' },
    { file: 'src/core/invariants.ts', from: "  invariant((status === 'SucceedEntirely' || status === 'FailFallible') && !settles, 'I32',", to: "  invariant(status === 'SucceedEntirely' || status === 'FailFallible', 'I32'," }],
    note: 'runtime checkSeen의 (나) 조건도 같이 뺌' },
  { id: 'X35', name: '제출 직전 scopeNow 확인 빼기 (증명 중 계정이 바뀌면 A의 호출이 B의 제출자로 나감)', inv: 'I28', patches: [
    { file: G, from: '        if (!acctNow.ok) throw otherAccount(', to: '        if (false) throw otherAccount(' }] },
  // 0.1.1 B bundle: B1 callTx settles its slot first, reconcile({ deadlineMs, signal }), watch(); B3 beforeSubmit; B7 open(); B8 era (I37).
  { id: 'X36', name: '자리의 이전 항목을 판정 없이 지우고 새 호출 진행 (착지한 이전 호출의 후보 상태를 잃음)', inv: 'I1/B1', patches: [
    { file: G, from: '        const r = await settleOrKeep(other, () => settle(other, held));\n        healed = resultOf(other, r, performance.now() - t);', to: "        await journal.remove(entry.key, other.id); const r: Settled = { outcome: 'dropped', detail: 'removed', journal: 'removed' };\n        healed = resultOf(other, r, performance.now() - t);" }],
    // S8 (2026-12-22): the code around it changed (tx bytes journaled, I47 resend, pruned answers)
    alt: [[{ file: G, from: "        const r = await settleOrKeep(other, () => settle(other, held, undefined, true));\n        healed = resultOf(other, r, performance.now() - t);", to: "        await journal.remove(entry.key, other.id); const r: Settled = { outcome: 'dropped', detail: 'removed', journal: 'removed' };\n        healed = resultOf(other, r, performance.now() - t);" }],
      [{ file: G, from: "        const r = await settleOrKeep(other, () => settle(other, held, undefined, true, true));", to: "        await journal.remove(entry.key, other.id); const r: Settled = { outcome: 'dropped', detail: 'removed', journal: 'removed' };" }],
      [{ file: G, from: "        const r = await reopened(other, await settleOrKeep(other, async () => { // told: a refused one that landed stops this call below\n          return again ? afterResend(await settle(other, held, again.ans, false, true), again.note()) : settle(other, held, undefined, 'call', true);\n        }));\n", to: "        void again; await journal.remove(entry.key, other.id); const r: Settled = { outcome: 'dropped', detail: 'removed', journal: 'removed' };\n" }],
      // R7 (I50): told is worked out before the settle
      [{ file: G, from: "        const r = await reopened(other, await settleOrKeep(other, async () => {\n          return again ? afterResend(await settle(other, held, again.ans, false, told && !past.told), again.note()) : settle(other, held, () => lookIn(other, past), same === true ? 'press' : 'call', told && !past.told);\n        }));\n", to: "        void again; void told; await journal.remove(entry.key, other.id); const r: Settled = { outcome: 'dropped', detail: 'removed', journal: 'removed' };\n" }],
      [{ file: G, from: "        const r = await reopened(other, await settleOrKeep(other, () => settle(other, held, undefined, true, true)));", to: "        await journal.remove(entry.key, other.id); const r: Settled = { outcome: 'dropped', detail: 'removed', journal: 'removed' };" }]] },
  { id: 'X37', name: '자리 정리 판정이 잠금 상실을 보지 않음 (다른 프로세스가 잡은 뒤에도 저장·삭제)', inv: 'I34/B1', patches: [
    { file: G, from: 'settleOrKeep(other, () => settle(other, held))', to: 'settleOrKeep(other, () => settle(other, () => true))' }],
    // S8 (2026-12-22): the code around it changed (tx bytes journaled, I47 resend, pruned answers)
    alt: [[{ file: G, from: "settleOrKeep(other, () => settle(other, held, undefined, true))", to: "settleOrKeep(other, () => settle(other, () => true, undefined, true))" }],
      [{ file: G, from: "settleOrKeep(other, () => settle(other, held, undefined, true, true))", to: "settleOrKeep(other, () => settle(other, () => true, undefined, true, true))" }],
      [{ file: G, from: "await settle(other, held, again.ans, false, true)", to: "await settle(other, () => true, again.ans, false, true)" }, { file: G, from: ": settle(other, held, undefined, 'call', true);", to: ": settle(other, () => true, undefined, 'call', true);" }],
      [{ file: G, from: "await settle(other, held, again.ans, false, told && !past.told)", to: "await settle(other, () => true, again.ans, false, told && !past.told)" }, { file: G, from: ": settle(other, held, () => lookIn(other, past), same === true", to: ": settle(other, () => true, () => lookIn(other, past), same === true" }]] },
  { id: 'X38', name: '자리를 정리한 뒤 잠금 확인 빼기 (잠금을 잃은 뒤에 새 항목을 만듦)', inv: 'I34/B1', patches: [
    { file: G, from: '          if (!held()) throw new PendingCallError(other, `${LOST} after the earlier call was settled; not sent (I34)`, healed);\n', to: '' }] },
  { id: 'X39', name: 'reconcile이 멈춘 뒤에도 남은 항목을 판정 (보지 않은 항목도 백그라운드 판정, offline 아님)', inv: 'I23/B1', patches: [
    { file: G, from: '        if (late !== null) { // B1: not looked at', to: '        if (false) { // B1: not looked at' }],
    alt: [[{ file: G, from: '        if (late !== null) { // B1 / I40: not looked at', to: '        if (false) { // B1 / I40: not looked at' }]] },
  { id: 'X40', name: "멈출 때 판정 중이던 항목을 journal 'kept'로 보고 (백그라운드에서 지워질 수 있는데)", inv: 'I31/B1', patches: [
    { file: G, from: "sends its own 'settled' event`, ms: performance.now() - t, journal: 'unknown'", to: "sends its own 'settled' event`, ms: performance.now() - t, journal: 'kept'" }] },
  { id: 'X41', name: "멈춘 뒤 백그라운드 판정이 끝나도 'settled' 사건 없음", inv: 'I22/B1', patches: [
    { file: G, from: `          run.then((v) => { if (v === null || v === BUSY || !joined) emit(settledEvent(resultOf(e, (v === BUSY ? null : v ?? over) ?? { outcome: 'busy', detail: 'another call, tab or process has this entry or has settled it meanwhile; reconcile() shows whether it is still there', journal: 'unknown' }, performance.now() - t))); },`, to: '          run.then(() => {},' }],
    alt: [[{ file: G, from: '          run.then((v) => { if (v !== null && v !== BUSY && !joined) emit(settledEvent(resultOf(e, v, performance.now() - t))); },', to: '          run.then(() => {},' }]] },
  { id: 'X42', name: '다른 원장 시대의 빈 답·FailEntirely로 삭제 (시대를 넘은 답을 착지 안 함의 증거로 씀)', inv: 'I37', patches: [
    { file: D, from: '  if (late && cross) return crossEra(', to: '  if (false) return crossEra(' },
    { file: D, from: '      if (cross && late) return crossEra(', to: '      if (false) return crossEra(' },
    { file: D, from: '      if (late && !cross) return', to: '      if (late) return' }],
    note: 'runtime checkDecision의 I37도 (모든 변이처럼) 호출째 꺼짐' },
  { id: 'X43', name: 'open()이 자리를 잡지 않고 있던 항목을 지운 뒤 씀', inv: 'I6/I9/B7', patches: [
    { file: G, from: '        const took = await takeSlot(entry, held, (other) => spec.id !== undefined && other.id === spec.id);', to: "        await journal.remove(key); await journal.create(entry); const took = 'created' as 'created' | 'same';" }],
    // 0.1.1-rc2 (FABLE-REVIEW-G must-fix 1): the "same call" predicate is named
    alt: [[{ file: G, from: "        const took = await takeSlot(entry, held, past, next, same, aside);", to: "        await journal.remove(key); await journal.create(entry); const took = 'created' as 'created' | 'same' | 'wait';" }], [{ file: G, from: "        const took = await takeSlot(entry, held, past, same, aside);", to: "        await journal.remove(key); await journal.create(entry); const took = 'created' as 'created' | 'same' | 'wait';" }], [{ file: G, from: "        const took = await takeSlot(entry, held, same, aside);", to: "        await journal.remove(key); await journal.create(entry); const took = 'created' as 'created' | 'same';" }], [{ file: G, from: '        const took = await takeSlot(entry, held, same);', to: "        await journal.remove(key); await journal.create(entry); const took = 'created' as 'created' | 'same';" }]] },
  { id: 'X44', name: "beforeSubmit을 'submitting' 기록 전에 보냄", inv: 'I22/B3', patches: [
    { file: G, from: "        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });", to: "        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });\n        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);" }],
    // S8 (2026-12-22): the code around it changed (tx bytes journaled, I47 resend, pruned answers)
    alt: [[{ file: G, from: "        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}) });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });", to: "        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });\n        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}) });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);" }],
      [{ file: G, from: "        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}), ...(past.length ? { passedRefused: past } : {}) });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });", to: "        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });\n        await update(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}), ...(past.length ? { passedRefused: past } : {}) });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);" }],
      [{ file: G, from: "        await stepOn(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}), ...(info.fallibleIn?.length ? { fallibleIn: [...info.fallibleIn] } : {}) }, cleanup, async () => {\n          const past = open.length ? await markPassed(open, entry, held) : [];\n          return past.length ? { passedRefused: past } : {};\n        });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });", to: "        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });\n        await stepOn(entry, { phase: 'submitting', txIds: info.txIds, ttl, ...(tx !== undefined ? { tx } : {}), ...(info.fallibleIn?.length ? { fallibleIn: [...info.fallibleIn] } : {}) }, cleanup, async () => {\n          const past = open.length ? await markPassed(open, entry, held) : [];\n          return past.length ? { passedRefused: past } : {};\n        });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);" }],
      [{ file: G, from: "        await stepOn(entry, goes, cleanup, async () => {\n          const past = open.length ? await markPassed(open, entry, held) : [];\n          return past.length ? { passedRefused: past } : {};\n        });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });", to: "        emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });\n        await stepOn(entry, goes, cleanup, async () => {\n          const past = open.length ? await markPassed(open, entry, held) : [];\n          return past.length ? { passedRefused: past } : {};\n        });\n        checkSubmittable(await journal.get(key), entry.id, info.txIds, ttl);\n" }],
      [{ file: G, from: "          if (await stepOn(entry, goes, cleanup, async () => {\n            const past = open.length ? await markPassed(open, entry, held_) : [];\n            return past.length ? { passedRefused: [...new Set([...(entry.passedRefused ?? []), ...past])] } : {};\n          }, () => clock.mono() - looked > LOOK_MS)) break;\n", to: "          emit({ kind: 'beforeSubmit', entry: entryInfo(entry) });\n          if (await stepOn(entry, goes, cleanup, async () => {\n            const past = open.length ? await markPassed(open, entry, held_) : [];\n            return past.length ? { passedRefused: [...new Set([...(entry.passedRefused ?? []), ...past])] } : {};\n          }, () => clock.mono() - looked > LOOK_MS)) break;\n" },
        { file: G, from: "        if (!paid) emit({ kind: 'beforeSubmit', entry: entryInfo(entry) }); // B3", to: "        // B3" }]] },
  { id: 'X45', name: 'watch가 pending 항목을 다시 묻지 않음', inv: 'B1', patches: [
    { file: G, from: "        if (r.outcome === 'pending') at(clamp(r.retryAfterMs ?? offlineMs));", to: "        if (r.outcome === 'pending') continue;" }],
    alt: [[{ file: G, from: "        if (r.outcome === 'pending') at(clamp(r.reason === 'resent' ?", to: "        if (r.outcome === 'pending') continue;\n        if (r.outcome === 'pending') at(clamp(r.reason === 'resent' ?" }]] },
  { id: 'X46', name: '새 항목에 원장 시대를 적지 않음 (v10으로 만든 항목이 v9로 읽힘)', inv: 'B8/I37', patches: [
    { file: G, from: '      ...(scope !== undefined ? { scope } : {}), era: eraNow(), ...(req !== undefined ? { req } : {}), owner: live.me(), createdAt: iso(), updatedAt: iso(),', to: '      ...(scope !== undefined ? { scope } : {}), ...(req !== undefined ? { req } : {}), owner: live.me(), createdAt: iso(), updatedAt: iso(),' }],
    alt: [[{ file: G, from: '      ...(scope !== undefined ? { scope } : {}), era: eraNow(), ...(req !== undefined ? { req } : {}), mayCancel: true, owner: live.me(), createdAt: iso(), updatedAt: iso(),', to: '      ...(scope !== undefined ? { scope } : {}), ...(req !== undefined ? { req } : {}), mayCancel: true, owner: live.me(), createdAt: iso(), updatedAt: iso(),' }]] },
  { id: 'X47', name: "자리를 정리할 때 'settled' 사건 없음 (조용한 삭제)", inv: 'I22/B1', patches: [
    { file: G, from: '        emit(settledEvent(healed));\n', to: '' }] },
  { id: 'X48', name: '첫 create 전 잠금 확인 빼기 (잠금을 잃은 뒤 예약을 씀)', inv: 'I34', patches: [
    { file: G, from: '    if (!held()) throw new PendingCallError(entry, `${LOST}; nothing journaled, not sent (I34)`);\n', to: '' }] },
  // 0.1.1-rc2: FABLE-REVIEW-G must-fix 1-4 (X49-X52), its recommendations (X53-X62) and the new reason field (X63-X65).
  { id: 'X49', name: 'open({ id })이 id만 같으면 같은 호출로 받음 (다른 거래가 일지 없이 나감, 필수 1)', inv: 'I42/I3/I4', patches: [
    { file: G, from: "        const same = (other: JournalEntry) => spec.id !== undefined && other.id === spec.id && !isPreSubmit(other)\n", to: "        const same = (other: JournalEntry) => spec.id !== undefined && other.id === spec.id; const unused = (other: JournalEntry) => !isPreSubmit(other)\n" },
    { file: G, from: '          checkOpened(cur, want); // I42 ①\n', to: '' }],
    note: "runtime checkOpened('same' 길) 호출도 같이 뺌" },
  { id: 'X50', name: "open({ phase: 'submitted' })을 바탕 없이 받음 (지금 저장값을 바탕으로, 필수 2)", inv: 'I42/I2', patches: [
    { file: G, from: "      if (phase === 'submitted' && spec.prevHash === undefined && !('prevPrivateState' in spec)) throw new Error(", to: "      if (false) throw new Error(" }],
    alt: [[{ file: G, from: "      if (!none && phase === 'submitted' && spec.prevHash === undefined && !('prevPrivateState' in spec)) throw new Error(", to: "      if (false) throw new Error(" }]] },
  { id: 'X51', name: 'era만 다른 멀쩡한 항목을 TTL+여유 전에 force로 지움 (필수 3)', inv: 'I38/I21', patches: [
    { file: G, from: '      if (broken === null && !(a.time instanceof Date && a.time.getTime() > Date.parse(e.ttl!) + margin)) throw new Error(', to: '      if (false) throw new Error(' },
    { file: G, from: '    checkForce(e, eraNow(), a, margin); // I38\n', to: '' }],
    note: 'runtime checkForce 호출도 같이 뺌' },
  { id: 'X52', name: "기한에 걸려 안 본 항목을 journal 'kept'라고 함 (필수 4)", inv: 'I40/I31', patches: [
    { file: G, from: "nothing read or written for it, reconcile() later`, ms: 0, journal: 'unknown',", to: "nothing read or written for it, reconcile() later`, ms: 0, journal: 'kept'," }] },
  { id: 'X53', name: 'open()이 초 단위 TTL을 받음 (1970년으로 읽혀 바로 dropped)', inv: 'I42', patches: [
    { file: G, from: '      if (ttlMs < 1e12) throw new Error(', to: '      if (false) throw new Error(' }] },
  { id: 'X54', name: 'stored 뒤 결과 조립이 undefined 후보에서 던짐 (decode(encode(undefined)))', inv: 'I44/I31', patches: [
    { file: G, from: '        private: { result: built?.result, nextPrivateState: copyNext() },', to: '        private: { result: built?.result, nextPrivateState: decode(encode(built?.next)) },' }] },
  { id: 'X55', name: 'wrap()이 다른 era 핸들을 받음', inv: 'I43', patches: [
    { file: G, from: '    if (deployed.era !== undefined && deployed.era !== eraNow()) throw new Error(', to: '    if (false) throw new Error(' }] },
  { id: 'X56', name: 'wrap()이 circuitIds 밖 회로도 보냄', inv: 'I43', patches: [
    { file: G, from: '        if (checked && !checked.has(circuitId)) throw new NotSentError(', to: '        if (false) throw new NotSentError(' }] },
  { id: 'X57', name: 'open()이 옮겨 온 era를 버리고 guard의 era로 적음', inv: 'B8/I37', patches: [
    { file: G, from: '      const era = spec.era ?? eraNow();', to: '      const era = eraNow();' }] },
  { id: 'X58', name: 'eraNow가 SDK의 era를 그때그때 읽음 (만든 뒤 바뀐 era로 적고 판정)', inv: 'I46', patches: [
    { file: G, from: '  const eraNow = () => ERA;', to: "  const eraNow = () => (typeof sdk?.era === 'string' && sdk.era ? sdk.era : LEDGER_ERA);" }] },
  { id: 'X59', name: 'SDK의 두 번째 submitTx를 받음 (beforeSubmit 두 번, 두 번 보냄)', inv: 'I45', patches: [
    { file: G, from: "        if (sent.handed && (!asked || asked.gone)) throw new Error('call-guard: submitTx was called a second time", to: "        if (false) throw new Error('call-guard: submitTx was called a second time" }] },
  { id: 'X60', name: '이 실행 자신의 제출 전 잔여물을 살아 있다고 봄 (maxBuildMs 동안 busy)', inv: 'I20', patches: [
    { file: G, from: 'ownerAlive: !ownRun(e.owner) && live.alive(e.owner, e.updatedAt)', to: 'ownerAlive: live.alive(e.owner, e.updatedAt)' }] },
  { id: 'X61', name: "기한 뒤 백그라운드 InvariantError를 offline 사건으로만 냄 (warning·onError 없음)", inv: 'I40', patches: [
    { file: G, from: "              if (err instanceof InvariantError) { emit({ kind: 'warning', key: e.key, code: 'invariant', detail: err.message }); fail(err); }\n", to: '' }] },
  { id: 'X62', name: 'discard({ storedHash })를 비교하지 않음', inv: 'I32', patches: [
    { file: G, from: '      if (shownNow !== opts.storedHash) throw new StaleDecisionError(', to: '      if (false) throw new StaleDecisionError(' },
    { file: 'src/core/invariants.ts', from: "invariant(seen.storedHash === undefined || storedHash === seen.storedHash, 'I32',", to: "invariant(true, 'I32'," }],
    note: 'runtime checkSeen의 discard 저장값 비교도 같이 뺌' },
  { id: 'X63', name: "TTL 전 FailEntirely에 reason 'not-on-chain' (화면이 실패를 '아직 안 보임'으로 앎)", inv: 'reason', patches: [
    { file: D, from: "retryAfterMs: deadline - time.getTime(), reason: 'fail-entirely-until-ttl' };", to: "retryAfterMs: deadline - time.getTime(), reason: 'not-on-chain' };" }] },
  { id: 'X64', name: "era undecidable에 PendingCallError가 'resolve()로 정하라'고 안내", inv: 'B1/I38', patches: [
    { file: G, from: "    if (x.reason === 'cross-era' || x.reason === 'no-tx-ids-or-ttl') return", to: "    if (false) return" }] },
  { id: 'X65', name: 'reconcile이 InvariantError로 끝나면 watch가 다른 결과를 onChange에 안 줌', inv: 'B1/I40', patches: [
    { file: G, from: '            if (rs) { told = ', to: '            if (false) { told = ' }] },
  // A16 / ui React lane (2026-12-21): a 'drop' over a landed call needs the person's allowLanded (I32 다, I36); an idle
  // watch is woken by a busy PendingCallError and by a reconcile() the app calls itself (B1).
  { id: 'X66', name: "resolve('drop')가 착지한(SucceedEntirely) 호출의 후보를 allowLanded 없이 지움 (A16-U3b: 이전한 시작값을 두고 착지한 호출 1회분을 잃음)", inv: 'I32/I36', patches: [
    { file: G, from: '    if (droppedLanded && !allowLanded) throw new Error(', to: '    if (false) throw new Error(' },
    { file: 'src/core/invariants.ts', from: "  invariant(action !== 'drop' || status !== 'SucceedEntirely' || allowLanded === true, 'I32',", to: "  invariant(true, 'I32'," }],
    note: 'runtime checkLandedDrop도 같이 뺌' },
  { id: 'X67', name: '잠금이 바빠 거절된 callTx(settled 없는 PendingCallError)가 watch를 깨우지 않음 (다른 탭이 남긴 항목을 아무도 안 봄)', inv: 'B1/I41', patches: [
    { file: G, from: "      poke('busy'); // B1: the holder may leave an entry behind", to: '      // B1: the holder may leave an entry behind' }] },
  { id: 'X68', name: '호출 안에서 난 settled 없는 PendingCallError(자리를 다른 프로세스가 쓰는 중)가 watch를 깨우지 않음', inv: 'B1/I41', patches: [
    { file: G, from: "      if (err instanceof PendingCallError) poke(err.settled ? (err.settled.retryAfterMs ?? 0) : 'busy');", to: '      if (err instanceof PendingCallError && err.settled) poke(err.settled.retryAfterMs ?? 0);' }] },
  { id: 'X69', name: '앱이 직접 부른 reconcile()(portable importBackup)의 열린 결과가 쉬는 watch를 깨우지 않음', inv: 'B1/I41', patches: [
    { file: G, from: '      saw(out, from);\n', to: '' }] },
  // S7 (adversarial E2E 2026-12-21): F1 a wallet refusal inside submitTx, F2 a false 'kept' after a failed journal write,
  // B1 a re-created network with the same genesis (block 1 as the chain instance, I14).
  { id: 'X70', name: "지갑이 submitTx 안에서 거절(Rejected)해도 '안 보냄'으로 읽지 않음 (F1; S8: 거절 표시·보관도 없이 보낸 호출처럼 정리)", inv: 'I35', patches: [
    { file: G, from: "          if (failed && walletRefused(failed.err)) {\n", to: "          if (failed && (false as boolean)) {\n" }] },
  { id: 'X71', name: "지갑 오류의 code가 무엇이든 거절로 읽음 (Disconnected: 넘겼을 수 있는데 '안 보냄')", inv: 'I35/I1', patches: [
    { file: G, from: "WALLET_REFUSED.has(e.code) && e.type === 'DAppConnectorAPIError');", to: "typeof e.code === 'string' && e.type === 'DAppConnectorAPIError');" }] },
  { id: 'X72', name: "callTx가 일지 항목을 다시 읽지 않고 'kept'라고 말함 (폴더가 지워져 항목이 없는데, F2)", inv: 'I31', patches: [
    { file: G, from: "    if (r.journal !== 'kept') return r;\n    let now: JournalEntry | null | undefined;", to: "    if (true) return r;\n    let now: JournalEntry | null | undefined;" }] },
  { id: 'X73', name: '같은 제네시스의 다른 체인 인스턴스(block 1이 다름)를 같은 체인으로 판정 (B1: 옛 체인에 착지한 후보를 dropped로 지움)', inv: 'I14', patches: [
    { file: D, from: "  if (elsewhere !== null) return { outcome: 'foreign', action: 'none', detail: elsewhere };", to: "  if (false) return { outcome: 'foreign', action: 'none', detail: elsewhere };" }] },
  { id: 'X74', name: 'block 1을 주지 않은 답으로 block 1을 적은 항목을 판정 (체인 인스턴스를 확인 못 했는데 dropped)', inv: 'I14', patches: [
    { file: D, from: "  if (e.origin && o.chain.answer.origin == null) return { outcome: 'offline'", to: "  if (false) return { outcome: 'offline'" }],
    // S8 (2026-12-22): the code around it changed (tx bytes journaled, I47 resend, pruned answers)
    alt: [[{ file: D, from: "  if (e.origin && o.chain.answer.origin == null && !o.chain.answer.pruned) return { outcome: 'offline'", to: "  if (false) return { outcome: 'offline'" }]] },
  { id: 'X75', name: 'callTx가 새 항목에 block 1(origin)을 적지 않음', inv: 'I14', patches: [
    { file: G, from: "phase: 'reserved', network, ...originField(here),", to: "phase: 'reserved', network," }] },
  { id: 'X76', name: 'origin 없는 옛 항목에 block 1 시각 규칙을 쓰지 않음 (TTL+여유 뒤에 생긴 체인에서 dropped)', inv: 'I14 올리는 길', patches: [
    { file: D, from: '  if (Number.isFinite(t) && validTtl(e.ttl) && t > Date.parse(e.ttl) + marginMs) return', to: '  if (false) return' }] },
  { id: 'X77', name: 'R2가 block 1을 묻지 않음 (답에 origin 없음: origin 있는 항목이 끝내 offline)', inv: 'I14/I24', patches: [
    { file: 'src/chain/indexer.ts', from: ' g: block(offset: { height: 0 }) { hash } b1: block(offset: { height: 1 }) { hash timestamp } ${fields', to: ' g: block(offset: { height: 0 }) { hash } ${fields' }] },
  { id: 'X78', name: 'discard()가 다른 체인 인스턴스의 항목을 지우지 못함 (나갈 길 없음)', inv: 'I14/I21', patches: [
    { file: G, from: "    if (elsewhere !== null) {\n      checkSeen(e, shownNow, seenNow, 'discard');", to: "    if (false) {\n      checkSeen(e, shownNow, seenNow, 'discard');" }] },
  { id: 'X80', name: 'block 1이 아직 없는 답(같은 체인의 인덱서가 0번부터 다시 맞추는 중)을 다른 체인 인스턴스로 봄 (foreign: discard·force가 이 체인에서 정할 수 있는 항목을 지움)', inv: 'I14/I21', patches: [
    { file: D, from: "  if (e.origin && o.chain.answer.origin == null) return { outcome: 'offline'", to: "  if (e.origin && o.chain.answer.origin === undefined) return { outcome: 'offline'" },
    { file: D, from: '  if (now === undefined || now === null) return null;', to: '  if (now === undefined) return null;' },
    { file: D, from: '  if (e.origin) return now.hash === e.origin ? null', to: '  if (e.origin) return now?.hash === e.origin ? null' },
    { file: D, from: 'now ${short(now.hash)}): ${again}`;', to: "now ${now ? short(now.hash) : 'none'}): ${again}`;" },
    { file: D, from: '  const t = now.time instanceof Date', to: '  const t = now?.time instanceof Date' }],
    // S8 (2026-12-22): the origin check now leaves a pruned answer to the rule before it (REPORT §2 아)
    alt: [[
    { file: D, from: "  if (e.origin && o.chain.answer.origin == null && !o.chain.answer.pruned) return { outcome: 'offline'", to: "  if (e.origin && o.chain.answer.origin === undefined && !o.chain.answer.pruned) return { outcome: 'offline'" },
    { file: D, from: '  if (now === undefined || now === null) return null;', to: '  if (now === undefined) return null;' },
    { file: D, from: '  if (e.origin) return now.hash === e.origin ? null', to: '  if (e.origin) return now?.hash === e.origin ? null' },
    { file: D, from: 'now ${short(now.hash)}): ${again}`;', to: "now ${now ? short(now.hash) : 'none'}): ${again}`;" },
    { file: D, from: '  const t = now.time instanceof Date', to: '  const t = now?.time instanceof Date' }]] },
  { id: 'X79', name: "보냈을 수 있는 submit 오류(Disconnected 등)가 CallNotStoredError의 cause에 없음 (F1: 앱이 이유를 못 보임)", inv: 'I35', patches: [
    { file: G, from: "...times(entry, r), ...reasonOf(r), ...(cause ? { cause } : {}) });", to: '...times(entry, r), ...reasonOf(r) });' }] },
  // S8 (adversarial review 2026-12-22, REPORT §1 / §2 마 / §2 아 / §3, T3-RESULT): a refusal keeps its entry and the next call
  // asks the chain about it first; the journaled bytes are sent again before TTL; 'kept' only for a journal a restart reads;
  // an indexer without block 1 below its head; TTL in seconds from an app's inspect; real ledger txs through loadSdk().inspect.
  { id: 'X81', name: "REPORT §1: 지갑이 거절하면 항목을 지우고 '안 보냄' (넘긴 뒤 거절이면 다음 호출과 둘 다 착지)", inv: 'I35', patches: [
    { file: G, from: '    // I34: the lock was taken over: nothing is written; the new holder settles it as any sent call\n    if (!held()) return { unmarked:', to: "    if (held()) { await journal.remove(entry.key, entry.id).catch(() => {}); return { refused: new WalletRefusedError(err, entry, 'removed', undefined, '') }; }\n    if (!held()) return { unmarked:" }] },
  { id: 'X82', name: 'REPORT §1: 거절된 호출이 자리에서 착지(stored)로 정리돼도 다음 호출을 보냄 (같은 동작 두 번)', inv: 'I35', patches: [
    { file: G, from: "        if (other.refused && r.outcome === 'stored') throw new RefusedCallLandedError(other, healed);", to: '' }] },
  { id: 'X83', name: 'REPORT §1: 옆으로 옮긴 거절 호출을 다음 callTx가 먼저 묻지 않음', inv: 'I35', patches: [
    { file: G, from: '    const aside = await checkAside(key, held, entry, request, past, past.wait?.mine ? past.wait.entry.id : undefined);', to: '    const aside: string[] = [];' }] },
  { id: 'X84', name: 'REPORT §1: 보내기 직전에 옆으로 옮긴 거절 호출을 다시 묻지 않음 (빌드 중 착지해도 보냄)', inv: 'I35', patches: [
    { file: G, from: '        await recheckAside(aside, held);\n', to: '' }],
    alt: [[{ file: G, from: '        const open = await recheckAside(aside, held);\n', to: '        const open = [...aside];\n' }],
      [{ file: G, from: '        const open = await recheckAside(aside, held, entry, began, request);\n', to: '        const open = [...aside];\n' }],
      [{ file: G, from: '        const open = await recheckAside(aside, held_, entry, began, request, past, !paid);\n', to: '        const open = [...aside];\n' }]] },
  { id: 'X85', name: "REPORT §1: 착지 안 보인 거절 호출을 옆으로 옮기지 않고 지움 (TTL 전에 늦게 착지하면 아무도 안 봄)", inv: 'I35/I1', patches: [
    { file: G, from: '    if (!(await journal.create(side))) {\n      const there = await journal.get(side.key);', to: '    if (false) {\n      const there = await journal.get(side.key);' }] },
  { id: 'X86', name: 'REPORT §1: "Invalid Transaction"·"1010:" 이 아닌 1010(시간 초과 1010 ms)도 노드 거절로 읽음 (오류가 "노드가 거절"이라고 잘못 말함)', inv: 'I35/I1', patches: [
    { file: G, from: "    if (/Invalid Transaction|(?:^|[\\s([\"'`])1010\\s*:/i.test(m) && !/ECONN|ETIMEDOUT|socket|network|timed? ?out|timeout|disconnect/i.test(m)) return true;", to: '    if (/Invalid Transaction|1010/i.test(m)) return true;' }] },
  { id: 'X87', name: 'T3-RESULT: 일지에 적은 바이트를 TTL 전에 다시 보내지 않음 (끊긴 호출이 앱이 짜지 않으면 착지 못 함)', inv: 'I47', patches: [
    { file: G, from: "    if (typeof bytes !== 'string' || !bytes || (e.refused && !back) ||", to: "    if (true || typeof bytes !== 'string' || !bytes || (e.refused && !back) ||" }] },
  { id: 'X88', name: 'T3-RESULT: 지갑이 거절한 호출도 다시 보냄 (사람이 거절한 거래를 몰래 보냄)', inv: 'I47/I35', patches: [
    { file: G, from: "    if (typeof bytes !== 'string' || !bytes || (e.refused && !back) ||", to: "    if (typeof bytes !== 'string' || !bytes ||" },
    { file: 'src/core/invariants.ts', from: "  invariant((!e.refused || !!by.back) && !e.landed, 'I47', 'send again of a call the wallet refused to send, or that landed');\n", to: '' },
    // S8 (784ed57 full run: SURVIVED): a refused call is settled 'refused-until-ttl', never 'not-on-chain', so settle()
    // never offers it to resend() and the two lines above were a second fence only. The sabotage opens the first too.
    { file: G, from: "if (mayResend && d.outcome === 'pending' && d.reason === 'not-on-chain' &&", to: "if (mayResend && d.outcome === 'pending' && (d.reason === 'not-on-chain' || d.reason === 'refused-until-ttl') &&" }],
    note: 'runtime checkResend의 거절 줄도 같이 뺌; S8: settle의 다시 보내기 문도 거절된 항목에 엶' },
  { id: 'X89', name: 'T3-RESULT: 다시 보내기 횟수 한도(RESEND_MAX) 없음', inv: 'I47', patches: [
    { file: G, from: ' || (e.resent ?? 0) >= RESEND_MAX ||', to: ' ||' }],
    alt: [[{ file: G, from: '    if ((e.resent ?? 0) >= RESEND_MAX) return null;\n', to: '' }], [{ file: G, from: '    if ((e.resent ?? 0) >= RESEND_MAX && !asked) return null;\n', to: '' },
      { file: 'src/core/invariants.ts', from: "  invariant((e.resent ?? 0) < by.max || (by.press && by.refusedLast),", to: '  invariant(true,' }]] },
  { id: 'X90', name: 'T3-RESULT: 다시 보낼 바이트를 확인하지 않음 (일지의 바이트·id·TTL과 다른 거래도 보냄)', inv: 'I47', patches: [
    { file: G, from: "    try { checkResend(e, info, again, { press: by === 'press', refusedLast: no, max: RESEND_MAX, back }); }", to: '    try { /* not looked at */ }' }] },
  { id: 'X91', name: "REPORT §2 마: 재시작 뒤 못 여는 일지(salt 파일이 없어지거나 바뀜)도 'kept'", inv: 'I31', patches: [
    { file: G, from: '    if (typeof journal.reopenable !== \'function\') return null;', to: '    if (true) return null;' }] },
  { id: 'X92', name: "REPORT §2 마: 일지에 이 호출의 옛 사본(reserved·built)이 있어도 'kept' (reconcile이 안 보낸 것으로 지움)", inv: 'I31', patches: [
    { file: G, from: '    const notKept = there ? (isPreSubmit(now!) && !isPreSubmit(e) ?', to: '    const notKept = there ? (false ?' }] },
  { id: 'X93', name: 'REPORT §2 아: block 1 없는 인덱서(머리는 500)로도 callTx가 보냄 (착지해도 찾을 수 없음)', inv: 'I14', patches: [
    { file: G, from: '    if (forCall && id.pruned) throw new NotSentError(', to: '    if (false) throw new NotSentError(' }] },
  { id: 'X94', name: 'REPORT §2 아: block 1 없는 인덱서의 빈 답으로 TTL 뒤에 dropped (기록이 잘린 인덱서는 착지를 못 보여 줌)', inv: 'I14/I1', patches: [
    { file: D, from: "  if (o.chain.answer.pruned && !shownLanded) return { outcome: 'offline'", to: "  if (false) return { outcome: 'offline'" },
    { file: 'src/core/invariants.ts', from: "  invariant(!o.chain.answer.pruned || none || (found?.status === 'SucceedEntirely' && o.storedHash === e.nextHash), 'I1',", to: "  invariant(true, 'I1'," }],
    note: 'runtime checkDecision은 이미 꺼짐; 같은 줄도 같이 뺌' },
  { id: 'X95', name: 'REPORT §2 아: block 1 없는 인덱서에서 force discard 길이 없음 (영원히 offline, 나갈 길 없음)', inv: 'I14/I38', patches: [
    { file: G, from: "      ?? (!isPreSubmit(e) && chainNow.pruned ?", to: '      ?? (false ?' }] },
  { id: 'X96', name: 'REPORT §2: 앱의 inspect가 TTL을 초 단위로 주면 1970년으로 적음 (첫 정리에서 착지할 수 있는 호출을 지움)', inv: 'I42/I1', patches: [
    { file: G, from: ' && info.ttl >= 1e12)) throw new Error(`call-guard: transaction TTL ', to: ' && info.ttl >= 0)) throw new Error(`call-guard: transaction TTL ' }] },
  { id: 'X102', name: 'REPORT §1 + I37: 다른 원장 시대의 거절된 호출도 빈 답으로 옆으로 옮기고 다음 호출을 보냄 (그 시대의 거래를 못 보는 인덱서)', inv: 'I35/I37', patches: [
    { file: D, from: '  if (e.refused && !cross) return', to: '  if (e.refused) return' },
    { file: G, from: "      if (r.outcome === 'pending' && eraOf(s) === ERA && (", to: "      if (r.outcome === 'pending' && (" },
    { file: G, from: 'const waits = mine && !!aside && eraOf(other) === ERA && healed!', to: 'const waits = mine && !!aside && healed!' }] },
  { id: 'X103', name: 'REPORT §1 + I32: 한 reconcile에서 자리와 옆 항목이 같은 비공개 상태인데, 뒤의 저장이 앞 결과의 storedHash를 낡게 해도 다시 정리하지 않음', inv: 'I32/I35', patches: [
    { file: G, from: '        if (out[at].storedHash === undefined) continue;', to: '        if (true) continue;' }] },
  { id: 'X97', name: 'REPORT §3 H1: loadSdk().inspect가 진짜 원장 tx의 TTL을 초로 줌', inv: 'I42/I21', patches: [
    { file: G, from: 'map((i: any) => i.ttl.getTime());', to: 'map((i: any) => i.ttl.getTime() / 1000);' }] },
  { id: 'X98', name: 'REPORT §3 H8: loadSdk().inspect가 첫 tx id만 적음 (나머지 id로 착지하면 못 찾음)', inv: 'I21', patches: [
    { file: G, from: 'txIds: [...tx.identifiers()].map(String)', to: 'txIds: [...tx.identifiers()].slice(0, 1).map(String)' }] },
  { id: 'X99', name: 'REPORT §3 H9: callTx가 노드가 돌려준 tx id를 적지 않음 (inspect가 준 것만)', inv: 'I21', patches: [
    { file: G, from: 'nid === null || entry.txIds!.includes(nid) ? entry.txIds : [nid, ...entry.txIds!]', to: 'entry.txIds' }] },
  { id: 'X100', name: 'REPORT §3 H6: 착지 기다리기에서 나중의 실패한 조회가 마지막 분명한 답을 덮음', inv: 'I7/I17', patches: [
    { file: G, from: 'if (c.ok || !last?.ok || c.fault) last = c;', to: 'last = c;' }] },
  { id: 'X101', name: "REPORT §3 H5b: confirmKept가 id를 비교하지 않음 (다른 호출의 항목도 'kept'; 런타임 검사도 뺌)", inv: 'I31', patches: [
    { file: G, from: 'now.id === e.id;\n    const wrote', to: 'true;\n    const wrote' },
    { file: G, from: "if (there) { checkCleanupClaim('kept', now, e.id); return wrote", to: 'if (there) { return wrote' }],
    note: 'regress/hand-mutants.mjs H5b와 같은 패치' },
  // S8 (2026-12-22, the acceptance probe 2 / s4-refusal-shapes rerun): a relayed refused call and the next call with an equal candidate
  { id: 'X104', name: "REPORT §1 + I35: 다음 호출이 지나간 거절된 호출이 착지했는데 저장 상태가 그 후보와 같으면 '이미 저장됨'으로 지움 (같은 후보의 이중 착지가 조용히 지나감)", inv: 'I35/I1', patches: [
    { file: D, from: '\n      if (passed) return twice(', to: '\n      if (false) return twice(' }] },
  { id: 'X105', name: "REPORT §1 + I35: 거절된 호출을 지나간 호출의 '이미 저장됨'을 그대로 믿음 (거절된 호출이 사람 손으로 같은 후보를 저장한 뒤)", inv: 'I35/I1', patches: [
    { file: D, from: '      if (past) return twice(', to: '      if (false) return twice(' }] },
  { id: 'X106', name: 'REPORT §1 + I35: 다음 호출이 지나간 거절된 호출이 시작 상태 위에 착지하면 혼자 저장함 (다음 호출도 착지할 수 있음)', inv: 'I35/I2', patches: [
    { file: D, from: '\n    if (passed) return twice(', to: '\n    if (false) return twice(' }] },
  { id: 'X107', name: 'REPORT §1 + I35: callTx가 바이트를 보내기 전에 열린 거절된 호출에 passedBy를, 자기 항목에 passedRefused를 적지 않음', inv: 'I35', patches: [
    { file: G, from: 'const past = open.length ? await markPassed(open, entry, held_) : [];', to: 'const past: string[] = [];' }] },
  { id: 'X108', name: 'REPORT §1 + I35: open()이 돌려주기 전에 옆의 거절된 호출과 자기 항목에 표시하지 않음 (앱이 곧 보냄)', inv: 'I35/B7', patches: [
    { file: G, from: "passed = open.length ? await markPassed(open, entry, held) : []; // RC3 #2", to: 'passed: string[] = []; // RC3 #2' }] },
  { id: 'X109', name: 'I47 + I35: 옆의 거절된 호출이 착지한 것으로 보여도 자리 항목의 저널 바이트를 다시 보냄', inv: 'I47/I35', patches: [
    { file: G, from: '    const stop = await asideStops(e.key);', to: '    const stop = null as string | null;' }] },
  { id: 'X110', name: "I32 + I35: resolve의 런타임 검사가 'double-landing' 충돌도 reconcile이 혼자 정리한다고 봄 (사람이 못 고름)", inv: 'I32/I35', patches: [
    { file: 'src/core/invariants.ts', from: '(storedHash === e.nextHash ? !touched : storedHash === e.prevHash && !e.passedBy)', to: '(storedHash === e.prevHash || storedHash === e.nextHash)' }] },
  // 0.1.1-rc3 (ACCEPTANCE-RC3, the independent acceptance of 0.1.1-rc3)
  { id: 'X111', name: "ACCEPTANCE-RC3 #4: 노드의 1010(244 = 이미 착지한 거래의 사본)에 체인을 묻지 않고 항목을 지우고 '안 보냄' (옛 fastDrop)", inv: 'I1/I35', patches: [
    { file: G, from: "          let refusal = '';\n", to: "          let refusal = '';\n          if (failed && isNodeRejection(failed.err)) { await journal.remove(key, entry.id); throw notSent(failed.err); }\n" }] },
  { id: 'X112', name: 'ACCEPTANCE-RC3 #4: 없앤 fastDrop 옵션을 조용히 무시함', inv: 'I1', patches: [
    { file: G, from: '  if ((opts as { fastDrop?: unknown }).fastDrop !== undefined) throw', to: '  if (false) throw' }] },
  { id: 'X113', name: "ACCEPTANCE-RC3 #3: 지갑이 바이트를 받은 뒤 거절한 호출(WalletRefusedError)도 wasNotSent 참", inv: 'I35', patches: [
    { file: G, from: 'export class WalletRefusedError extends Error {', to: 'export class WalletRefusedError extends NotSentError {' }] },
  // ACCEPTANCE-RC3 #1: a refused call that landed is told before its entry goes
  { id: 'X114', name: 'ACCEPTANCE-RC3 #1: 거절됐다던 호출이 들어가 저장되면 알리지 않고 항목을 지움 (다시 누르면 두 번 들어감)', inv: 'I35', patches: [
    { file: G, from: "    const mark = d.outcome === 'stored' && !told && (after || holdUntold);\n", to: "    const mark = d.outcome === 'stored' && !told && !after && holdUntold;\n" }] },
  { id: 'X115', name: 'ACCEPTANCE-RC3 #1: 다음 호출이 표시(landed)를 알리고도 지우지 않음 (누를 때마다 막힘, 한 번이 아님)', inv: 'I35', patches: [
    { file: G, from: '      const m = told ? await clearMark(e, held) : await landedKept(e);\n', to: '      const m = await landedKept(e);\n' }] },
  { id: 'X116', name: 'ACCEPTANCE-RC3 #1: acknowledge()가 아직 안 들어간 거절 항목도 지움 (늦게 들어가면 상태를 잃음)', inv: 'I35/I1', patches: [
    { file: G, from: '      if (!isLandedMark(e)) throw new Error(`call-guard: this call is not one that landed', to: '      if (false) throw new Error(`call-guard: this call is not one that landed' }] },
  { id: 'X117', name: 'ACCEPTANCE-RC3 #1: 표시를 봐도 다음 호출을 막지 않고 지우고 보냄', inv: 'I35', patches: [
    { file: G, from: "        if (other.refused && r.outcome === 'stored') throw", to: "        if (other.refused && r.outcome === 'stored' && r.journal !== 'removed') throw" }] },
  { id: 'X118', name: 'ACCEPTANCE-RC3 #1: 옆 항목의 표시를 자리 항목을 다시 보낼 때 안 봄 (거절된 호출이 들어간 줄 모르는 사이 저절로 한 번 더)', inv: 'I35/I47', patches: [
    { file: G, from: "      if (isLandedMark(l)) return 'a call", to: "      if (isLandedMark(l)) continue;\n      if (isLandedMark(l)) return 'a call" }] },
  // ACCEPTANCE-RC3 #2: the settling window of a refused call
  { id: 'X119', name: 'ACCEPTANCE-RC3 #2: 거절 뒤 정착 창을 기다리지 않고 한 번만 묻고 보냄 (mempool에 있던 앞 호출과 둘 다 착지)', inv: 'I35', patches: [
    { file: G, from: '      if (left <= 0) {\n', to: '      if (left <= 0 || true) {\n' }] },
  { id: 'X120', name: 'ACCEPTANCE-RC3 #2: 다른 탭의 거절은 기기 시계만으로 잼 (시계가 앞으로 뛰면 창이 바로 끝남)', inv: 'I35', patches: [
    { file: G, from: 'Math.min(wall, chainMs) - refused', to: 'wall - refused' }] },
  { id: 'X121', name: 'ACCEPTANCE-RC3 #2: 창이 끝날 때 체인이 답하지 않아도 보냄', inv: 'I35', patches: [
    { file: G, from: '        if (noAnswer !== undefined) throw new NotSentError(', to: '        if (false) throw new NotSentError(' }] },
  { id: 'X122', name: 'ACCEPTANCE-RC3 #2: open()은 정착 창을 기다리지 않음 (앱이 바로 보내 둘 다 착지)', inv: 'I35', patches: [
    { file: G, from: 'const open = aside.length ? await recheckAside(aside, held, entry, began, next, past) : [], passed', to: 'const open = aside, passed' }] },
  // ACCEPTANCE-RC3 #7: 'kept' only for an entry a reload can read back
  { id: 'X126', name: 'ACCEPTANCE-RC3 #2: 보내기 전에 InvariantError로 끝난 호출이 예약을 남김 (다른 탭이 끝난 호출을 기다림)', inv: 'I20', patches: [
    { file: G, from: "      if (!sent.handed && isPreSubmit(entry)) { await journal.remove(key, entry.id).catch(() => {}); await freeCoins(entry.id); await coins.free(); throw mine instanceof InvariantError ? mine : notSent(mine ?? (walletErr && typeof walletErr.err === 'object' && walletErr.err !== null && !wasNotSent(err) ? walletErr.err : err)); }\n", to: "      if (!sent.handed && isPreSubmit(entry)) { if (!(err instanceof InvariantError) && !(mine instanceof InvariantError)) await journal.remove(key, entry.id).catch(() => {}); throw mine instanceof InvariantError ? mine : notSent(mine ?? (walletErr && typeof walletErr.err === 'object' && walletErr.err !== null && !wasNotSent(err) ? walletErr.err : err)); }\n" }] },
  { id: 'X123', name: "ACCEPTANCE-RC3 #7: IndexedDB의 salt가 지워지거나 바뀌어도 다시 열 수 있다고 함 ('kept'인데 새로 고치면 못 읽음)", inv: 'I31', patches: [
    { file: 'src/journal/indexeddb.ts', from: "      if (!salt) return 'the journal", to: "      if (!salt) return null;\n      if (!salt) return 'the journal" },
    { file: 'src/journal/indexeddb.ts', from: '      if (salt !== this.salt) return', to: '      if (false) return' }] },
  { id: 'X124', name: "ACCEPTANCE-RC3 #7: reconcile()의 'kept'는 재시작 뒤 읽히는지 안 봄", inv: 'I31', patches: [
    { file: G, from: "    const gone = r.journal === 'kept' ? await afterRestart(e) : null;\n    return gone === null ? r : { ...r,", to: "    const gone = null;\n    return gone === null ? r : { ...(r as Settled)," }] },
  { id: 'X125', name: "ACCEPTANCE-RC3 #7: 읽지 못한 항목(unreadable, 읽기 오류)도 'kept'", inv: 'I31', patches: [
    { file: G, from: "journal: read ? 'kept' : 'unknown'", to: "journal: 'kept'" }] },
  // ACCEPTANCE-RC3 caution 2: this guard's own settle is not someone else's 'busy'; no lock is held while bytes sent again land
  { id: 'X127', name: "ACCEPTANCE-RC3 주의 2: 이 세션 자신의 watch()가 정리 중인 것도 'busy' (다시 연 화면이 계속 busy, 누름도 거절)", inv: 'I18', patches: [
    { file: G, from: '    settling.set(key, mine);\n', to: '' }] },
  { id: 'X128', name: 'ACCEPTANCE-RC3 주의 2: 다시 보낸 뒤 블록을 기다리는 동안 잠금을 쥠 (waitMs 동안 busy)', inv: 'I47', patches: [
    { file: G, from: "      const again = await resend(e, held, o.chain.answer.time, mayResend);\n", to: "      const again = await resend(e, held, o.chain.answer.time, mayResend);\n      if (again?.sent) await waitFor(e, again.left);\n" }] },
  { id: 'X129', name: 'ACCEPTANCE-RC3 주의 2: 방금 다시 보낸 호출도 바로 또 보냄 (몇 초 만에 RESEND_MAX를 다 씀)', inv: 'I47', patches: [
    { file: G, from: 'if (ago >= 0 && ago < RESEND_GAP_MS) return', to: 'if (false as boolean) return' }] },
  { id: 'X130', name: 'ACCEPTANCE-RC3 주의 2: 이 guard 자신의 정리를 기다리는 데 한도가 없음 (답 없는 인덱서면 누름이 끝나지 않음)', inv: 'I18', patches: [
    { file: G, from: 'own && clock.mono() < end; own', to: 'own; own' }] },
  // ACCEPTANCE-RC3: the advice that was missing, and #9 (the start side)
  { id: 'X131', name: 'ACCEPTANCE-RC3: 지갑이 잠겨도 권고 없이 그대로 던짐 (계정 이름 "undefined"로도 시작)', inv: '시작 길', tests: START_TESTS, patches: [
    { file: SI, from: "  const spelled = await stage('wallet-locked', async () => {\n    const k = await answered(Promise.resolve(wallet.getCoinPublicKey()), 'the account of the wallet', Math.max(env.timing?.accountMs ?? 0, 10_000)); // I343\n    if (k === undefined || k === null || String(k).trim() === '') throw new Error('the wallet gave no coin public key');\n    return String(k);\n  });", to: '  const spelled = String(await wallet.getCoinPublicKey());' }] },
  { id: 'X132', name: 'ACCEPTANCE-RC3: 저장소의 오류 종류를 안 가름 (설정 오류·틀린 주소·바뀐 비밀도 "잠시 뒤 다시")', inv: '시작 길', tests: START_TESTS, patches: [
    { file: SA, from: "export function codeOfCause(err: unknown): AdviceCode | undefined { const why = whyOf(err); return why === 'again' ? undefined : why?.code; }", to: 'export function codeOfCause(err: unknown): AdviceCode | undefined { return undefined; }' }] },
  { id: 'X133', name: 'ACCEPTANCE-RC3 #9: 다른 망의 저장소라 저장 못 한 호출도 "연결이 돌아오면 저절로" (offline)', inv: '시작 길', tests: START_TESTS, patches: [
    { file: SA, from: "if (fault !== undefined && fault !== 'again' && STAYS.has(fault.code)) return { advice: fault.code === 'app-outdated'", to: "if (false as boolean && fault !== undefined && fault !== 'again') return { advice: fault.code === 'app-outdated'" }] },
  { id: 'X134', name: 'ACCEPTANCE-RC3 #9: 정리가 던진 오류의 이름을 결과에 안 실음 (앱이 까닭을 모름)', inv: '시작 길', tests: START_TESTS, patches: [
    { file: G, from: "journal: 'kept', ...faultOf(err) };", to: "journal: 'kept' };" }] },
  { id: 'X135', name: 'ACCEPTANCE-RC3: 없는 계약 주소를 먼저 묻지 않음 (join()이 끝없이 기다리거나 백업을 찾으라 함)', inv: '시작 길', tests: START_TESTS, patches: [
    { file: SI, from: "    if (typeof pdp?.queryContractState !== 'function') return;", to: '    if (true as boolean) return;' }] },
  // R4 (0.1.1-rc3): the seams between the two lanes that fixed ACCEPTANCE-RC3
  { id: 'X136', name: 'callTx가 저장소의 망을 안 물음 (연 뒤 망이 바뀐 화면이 저장 못 할 호출을 증명해 보냄)', inv: 'I48', patches: [
    { file: G, from: '    await storeNetwork(); // before anything is reserved, built or proved', to: '    // not asked: before anything is reserved, built or proved' }],
    alt: [[{ file: G, from: "    if (privateStateId !== '') await storeNetwork(); // before", to: "    if (privateStateId !== '') { /* not asked */ } // before" }]] },
  { id: 'X137', name: 'open()이 저장소의 망을 안 물음 (앱이 저장 못 할 호출을 보냄)', inv: 'I48', patches: [
    { file: G, from: '        await storeNetwork(); // as callTx', to: '        // not asked: as callTx' }],
    alt: [[{ file: G, from: '        if (none) await allReadable(); else await storeNetwork();', to: '        if (none) await allReadable();' }]] },
  { id: 'X138', name: '끊긴 호출을 다시 보내기 전에 저장소의 망을 안 물음', inv: 'I47/I48', patches: [
    { file: G, from: '    try { await storeNetwork(); } // the store cannot save it', to: '    try { /* not asked */ } // the store cannot save it' }],
    alt: [[{ file: G, from: '    try { if (!stateless(e)) await storeNetwork(); }', to: '    try { /* not asked */ }' }]] },
  { id: 'X139', name: 'JournalValueError가 비공개 상태의 키 이름을 문구에 실음', inv: 'I25/I26', patches: [
    { file: 'src/core/codec.ts', from: 'const k = names[i], at = nth(path, i);', to: 'const k = names[i], at = `${path}.${k}`;' }] },
  { id: 'X140', name: '일지 비밀번호를 친 그대로만 씀 (NFC로 만든 일지가 NFD 입력으로 안 열림)', inv: '일지 비밀번호', tests: ['test/doors.unit.ts'], patches: [
    { file: 'src/core/password.ts', from: "[...new Set([passwordForm(typed), typed, typed.normalize('NFD')])]", to: '[typed]' }] },
  { id: 'X141', name: 'I590: 친 꼴 그대로 봉함', inv: 'I590', tests: ['test/doors.unit.ts'], patches: [
    { file: 'src/core/seal.ts', from: 'return deriveExact(passwordForm(password), saltHex, iterations);', to: 'return deriveExact(password, saltHex, iterations);' }] },
  { id: 'X142', name: '봉투의 kdf·it 형식 검사 빼기 (다른 방식이라 적힌 상자를 그대로 엶)', inv: 'I6', patches: [
    { file: 'src/core/seal.ts', from: "if (o.kdf !== 'pbkdf2-sha256') throw", to: 'if (false as boolean) throw' }] },
  { id: 'X143', name: '봉투의 반복 횟수를 일지의 횟수와 안 견줌', inv: 'I6', patches: [
    { file: 'src/core/seal.ts', from: 'if (iterations !== undefined && o.it !== iterations) throw', to: 'if (false as boolean) throw' }] },
  { id: 'X144', name: '다시 보낼 수 있는 새 호출에도 retryAfterMs가 TTL + 여유(약 12분)', inv: 'I17', patches: [
    { file: G, from: '? Math.min(ms, SHOWN_BY_MS) : ms;', to: '? ms : ms;' }] },
  { id: 'X145', name: '다시 보낼 수 없는 호출(일지에 바이트 없음)에도 30초 뒤 물으라 함', inv: 'I17', patches: [
    { file: G, from: "ms !== undefined && !!(e.tx || e.carriedTx) && !e.refused", to: 'ms !== undefined && !e.refused' }] },
  { id: 'X146', name: 'CallNotStoredError의 이름이 "Error"', inv: '오류 이름', patches: [
    { file: G, from: "    this.name = 'CallNotStoredError';\n", to: '' }] },
  { id: 'X147', name: '보내기 전에 InvariantError로 끝난 open()이 제 항목을 남김 (안 보낸 호출을 TTL까지 지켜봄)', inv: 'I20', patches: [
    { file: G, from: "or it would be watched to its TTL as if it had been (I20)\n            if (held()) await", to: "or it would be watched to its TTL as if it had been (I20)\n            if (held() && !(err instanceof InvariantError)) await" }] },
  { id: 'X148', name: '옆으로 옮기다 죽어 둘이 된 거절된 호출의 표시를 하나만 지움 (사람에게 또 알림)', inv: 'I35', patches: [
    { file: G, from: 'const copy = twin?.id === e.id ? await removeEntry(twin) : null;', to: 'const copy = null as Awaited<ReturnType<typeof removeEntry>> | null; void twin;' }] },
  // I49 (ACCEPTANCE-RC3-R2 N1, CE1, CE1b): a wallet that never answers, its late answer, the refusal of a send again
  { id: 'X149', name: "I49: callTx가 지갑의 답만 기다림 (답하지 않는 지갑이면 착지한 호출도 새로 고칠 때까지 끝나지 않음, N1)", inv: 'I49', patches: [
    { file: G, from: "      await within(first ? Math.min(pollMs, waitMs) : pollMs, told ? never : heard);\n", to: "      await (told ? within(pollMs, never) : heard);\n" }] },
  { id: 'X150', name: "I49: 지갑과 블록을 기다리는 동안 비공개 상태의 잠금을 쥠 (다른 탭이 모두 busy)", inv: 'I49/I18', patches: [
    { file: G, from: "(held) => callTxLocked(options, key, held, heldCall, cleanup, sent, past), cleanup,", to: "async (held) => { const n = await callTxLocked(options, key, held, heldCall, cleanup, sent, past); if (n === 'wait') return n; const v = await n(); return async () => v; }, cleanup," }, { file: G, from: "        checkWaiting(held()); // I49: the hold this call was handed over under is over\n", to: "" }], note: "runtime checkWaiting 호출도 같이 뺌" },
  { id: 'X151', name: "I49: 런타임 검사 checkWaiting이 아무것도 안 봄", inv: 'I49', patches: [
    { file: 'src/core/invariants.ts', from: "  invariant(!held, 'I49',", to: "  invariant(!held || true, 'I49'," }] },
  { id: 'X152', name: "I49: 다시 보낸 뒤 지갑의 답을 잠금을 쥔 채 기다림 (답하지 않으면 reconcile()이 끝나지 않음)", inv: 'I49/I47', patches: [
    { file: G, from: "    AGAIN.set(e.id, noted); void noted.finally(", to: "    AGAIN.set(e.id, noted); await noted; void noted.finally(" }] },
  { id: 'X153', name: "I49: 기다리는 한도가 waitMs의 20배 (지갑이 답하지 않는 호출이 약속한 시간에 끝나지 않음)", inv: 'I49', patches: [
    { file: G, from: "    let end = performance.now() + waitMs;\n", to: "    let end = performance.now() + waitMs * 20;\n" }] },
  { id: 'X154', name: "I49: callTx가 아직 도는 호출의 바이트를 다른 탭이 또 보냄", inv: 'I49/I47', patches: [
    { file: G, from: "    if (by === 'after' && await callRunning(e.key)) return null;\n", to: "" }] },
  { id: 'X155', name: "I35: 늦은 거절·다시 보내기의 거절을 사람에게 알린 거절(refused)로 적음 (다음 새 호출이 한 번 멈춤, CE1)", inv: 'I35', patches: [
    { file: G, from: ": { noResend: heard }) :", to: ": { refused: heard }) :" }, { file: 'src/core/invariants.ts', from: "  invariant(!to.refused || !!from.refused || !(to.resent || to.noResend) || to.refused === to.noResend || toldAgain, 'I35',", to: "  invariant(true, 'I35'," }], note: "runtime checkTransition의 그 줄도 같이 뺌" },
  { id: 'X156', name: "I35: 다시 보내기의 거절을 일지에 안 적음 (새로 고치면 지갑이 거절한 거래를 또 보냄)", inv: 'I35/I47', patches: [
    { file: G, from: "    if (!no && (id === null || e.txIds?.includes(id))) return;\n", to: "    if (no || id === null || e.txIds?.includes(id)) return;\n" }] },
  { id: 'X157', name: "I47: 일지의 noResend 표시를 안 봄 (지갑이 거절한 호출을 새로고침 뒤 누르지도 않았는데 또 보냄)", inv: 'I47', patches: [
    { file: G, from: "const refusedLast = (e: JournalEntry) => !!e.noResend || refusedHere(e);", to: "const refusedLast = (e: JournalEntry) => refusedHere(e);" }, { file: 'src/core/invariants.ts', from: "!(e.noResend || by.refusedLast), 'I47'", to: "!by.refusedLast, 'I47'" }], note: "runtime checkResend의 noResend 조건도 같이 뺌" },
  { id: 'X158', name: "I49: 늦은 답이 이미 정리된 항목을 되살림", inv: 'I49/I9', patches: [
    { file: G, from: "        if (!cur || cur.id !== e.id || isPreSubmit(cur) ||", to: "        if (!cur) { await journal.put({ ...(e as JournalEntry), noResend: iso() }); return; }\n        if (cur.id !== e.id || isPreSubmit(cur) ||" }] },
  { id: 'X159', name: "I49: 늦은 답을 일지에 못 적으면 처리 안 된 거부(unhandledRejection)가 남음", inv: 'I49', patches: [
    { file: G, from: "    } catch (err) { if (err instanceof InvariantError) { emit({ kind: 'warning', key: e.key, code: 'invariant', detail: err.message }); fail(err); } }\n", to: "    } catch (err) { throw err; }\n" }] },
  { id: 'X160', name: "I49: 호출 잠금을 잃고 항목도 사라졌는데 착지한 후보를 저장함 (그 뒤의 호출을 덮음)", inv: 'I34/I49', patches: [
    { file: G, from: "          const held = here === false && !aside && !heldCall() ? () => false : locked;\n", to: "          const held = locked;\n" }] },
  { id: 'X161', name: "I49: 도는 호출 옆에서 사람의 결정(resolve·discard·acknowledge)을 받음", inv: 'I49/I32', patches: [
    { file: G, from: "(calls.has(callLockOf(key)) ? (got(), Promise.resolve(BUSY)) : lockAfterOwn<T | typeof BUSY>", to: "(false ? (got(), Promise.resolve(BUSY)) : lockAfterOwn<T | typeof BUSY>" },
    { file: G, from: "return (await callRunning(key)) ? BUSY : fn(held); }", to: "return fn(held); }" }] },
  { id: 'X162', name: "I49: 이 guard 자신의 watch()가 callTx가 기다리는 항목을 먼저 정리함 (한 호출에 'settled'가 둘)", inv: 'I49/I22', patches: [
    { file: G, from: "          if (inFlight.has(e.id)) return BUSY; // I49", to: "          // I49" }] },
  { id: 'X163', name: "I49: 답 없는 지갑의 호출이 그 까닭('no-wallet-answer')을 안 말함", inv: 'I49', patches: [
    { file: G, from: "          if (silent && r.outcome === 'pending' && r.reason === 'not-on-chain') r.reason = 'no-wallet-answer';\n", to: "" }] },
  { id: 'X164', name: "CE1b: 앞 호출이 착지해 저장됐는데 새 호출의 결과가 말하지 않음 (한 번 누른 줄 아는데 둘)", inv: 'I22', patches: [
    { file: G, from: "      if (past.earlier && typeof x === 'object' && x !== null) {", to: "      if ((false as boolean) && typeof x === 'object' && x !== null) {" }] },
  { id: 'X165', name: "CE1b: 기다리는 사이 다른 탭이 정리한 앞 호출은 말하지 않음", inv: 'I22/I49', patches: [
    { file: G, from: "    if (w?.ans && !past.earlier) {", to: "    if (w?.ans && (false as boolean)) {" }] },
  { id: 'X166', name: "I14: block 1이 없는 망에도 보냄 (다시 만든 망의 호출과 구별할 수 없는 항목이 생김)", inv: 'I14', patches: [
    { file: G, from: "    if (forCall && id.origin === null && !id.pruned) throw", to: "    if (false as boolean) throw" }] },
  { id: 'X169', name: '기다리는 사이 지워진(사이트 데이터 삭제) 항목을 다시 쓰지 않음 (착지해도 아무도 저장하지 못함)', inv: 'I31/I49', patches: [
    { file: G, from: "          if (here === false && !aside && !journalFault && locked() && heldCall()) {\n", to: "          if (false as boolean) {\n" }] },
  { id: 'X170', name: '다시 보낸 뒤 기다리기에서 나중의 실패한 조회가 마지막 분명한 답을 덮음 (X100의 다른 고리)', inv: 'I7/I47', patches: [
    { file: G, from: 'if (next.ok || !last.ok) last = next;', to: 'last = next;' }] },
  { id: 'X167', name: "CE1b: 시작 길이 \"다시 누르지 마세요\"라 한 요청이 착지해도 같은 버튼의 다음 누름을 그대로 보냄", inv: '시작 길', tests: START_TESTS, patches: [
    { file: SI, from: "    holdUntold: true, tellLater: true, toldLog: told, beforeState", to: "    holdUntold: false, toldLog: told, beforeState" }] },
  { id: 'X168', name: "CE1b: 시작 길이 onChange로 넘긴 것만으로 알린 것으로 침 (아무도 안 들었어도 다음 누름이 그대로 나감)", inv: '시작 길', tests: START_TESTS, patches: [
    { file: SI, from: "try { opts.onChange?.(rows.map((x) => x.r));", to: "try { const v = rows.map((x) => x.r); opts.onChange?.(v); for (const x of v) void x.acknowledge?.();" }],
    // I54: a request that is not sent yet is a row of its own
    alt: [[{ file: SI, from: "try { opts.onChange?.([...rows.map((x) => x.r), ...stalled.values(), ...extra]);", to: "try { const v = rows.map((x) => x.r); opts.onChange?.([...v, ...stalled.values(), ...extra]); for (const x of v) void x.acknowledge?.();" }],
      // I183: and the payments that are under way
      [{ file: SI, from: "try { opts.onChange?.([...rows.map((x) => x.r), ...stalled.values(), ...paying,", to: "try { for (const x of rows) void x.r.acknowledge?.(); opts.onChange?.([...rows.map((x) => x.r), ...stalled.values(), ...paying," }],
      // I328: a sentence of a payment comes once as well
      [{ file: SI, from: "try { opts.onChange?.([...rows.map((x) => x.r), ...stalled.values(), ...[...paying,", to: "try { for (const x of rows) void x.r.acknowledge?.(); opts.onChange?.([...rows.map((x) => x.r), ...stalled.values(), ...[...paying," }]] },
  // R7 (2026-12-23): I50 the same request twice after a reload; I47 a refusal is not for good; the review's small ones
  { id: 'X171', name: 'I50: 인자를 비교하지 않음 (같은 회로면 다른 요청도 멈춤)', inv: 'I50', patches: [
    { file: RQ, from: 'undefined : [r.text, ...(r.before ?? [])].some((t) => mac(m[1], t) === m[2]);', to: 'undefined : undefined;' }] },
  { id: 'X172', name: 'I50: 지문의 열쇠가 항목마다 같음 (두 항목의 요청이 같았는지 보임)', inv: 'I50', patches: [
    { file: RQ, from: 'toHex(globalThis.crypto.getRandomValues(new Uint8Array(32)))', to: "'0'.repeat(64)" }] },
  { id: 'X173', name: 'I50: 지문을 사건·오류·결과에 실음 (EntryInfo)', inv: 'I50', patches: [
    { file: 'src/core/types.ts', from: "'circuitId', 'phase', 'prevHash',", to: "'circuitId', 'req' as 'phase', 'phase', 'prevHash'," }] },
  { id: 'X174', name: 'I50: 비교할 수 없는 인자(클래스 인스턴스)를 보이는 필드만으로 다르다고 함', inv: 'I50', patches: [
    { file: RQ, from: 'if (proto !== null && Object.getPrototypeOf(proto) !== null) throw new NoText();', to: '' }] },
  { id: 'X175', name: 'I50: 다시 연 뒤 표식을 보고도 같은 요청을 보냄', inv: 'I50', patches: [
    { file: G, from: 'if (isUntoldMark(s)) { if (holdUntold && sameRequest(s, next) !== false) repeats.push(s); continue; }', to: 'if (isUntoldMark(s)) continue;' }, NO_CHECK_TOLD], note: 'runtime checkTold 호출도 같이 뺌' },
  { id: 'X176', name: 'I50: 아무에게도 안 알린 착지를 표식 없이 지움', inv: 'I50', patches: [
    { file: G, from: '!told && (after || holdUntold);', to: '!told && after;' }] },
  { id: 'X177', name: 'I50: 누른 자리에서 정리된 같은 요청을 한 번 멈추지 않고 보냄', inv: 'I50', patches: [
    { file: G, from: '      if (holdUntold && x.sameRequest !== false) throw heldBack(other, x);\n', to: '' }, NO_CHECK_TOLD], note: 'runtime checkTold 호출도 같이 뺌' },
  { id: 'X178', name: 'I50: 자기 callTx가 돌려준 결과도 "안 알림"으로 남김 (다음 누름이 까닭 없이 멈춤)', inv: 'I50', patches: [
    { file: G, from: 'settle(mine, held, seen, false, options.untold !== true && !past.told)), journalFault)', to: 'settle(mine, held, seen, false, false)), journalFault)' }] },
  { id: 'X179', name: 'I50: 인자를 모르는 옛 항목의 같은 회로를 안 멈춤 (같은 요청일 수 있는데 보냄)', inv: 'I50', patches: [
    { file: G, from: 'if (holdUntold && sameRequest(s, next) !== false) repeats.push(s);', to: 'if (holdUntold && sameRequest(s, next) === true) repeats.push(s);' }, NO_CHECK_TOLD], note: 'runtime checkTold 호출도 같이 뺌' },
  { id: 'X180', name: 'I50: 다른 요청이 지나갈 때 앞 요청의 표식을 지움 (그 요청을 다시 누르면 두 번)', inv: 'I50', patches: [
    { file: G, from: '          await moveAside(other, held);\n          if (!held()) throw new PendingCallError(other, `${LOST} after an earlier call was moved aside', to: '          await journal.remove(other.key, other.id);\n          if (!held()) throw new PendingCallError(other, `${LOST} after an earlier call was moved aside' }] },
  { id: 'X181', name: 'I50: 다른 요청의 누름이 앞 요청을 "알림"으로 정리함 (그 요청을 다시 누르면 두 번)', inv: 'I50', patches: [
    { file: G, from: 'const told = !!other.refused || (holdUntold && next !== null && same !== false);', to: 'const told = true;' }] },
  { id: 'X182', name: 'I50: 표식을 지운 뒤 잠금을 잃으면 말하지 않음 (알린 적 없이 다음 누름이 나감)', inv: 'I50', patches: [
    { file: G, from: "if (x.outcome === 'stored') throw heldBack(", to: "if (x.outcome === 'stored' && !held()) return keys;\n      if (x.outcome === 'stored') throw heldBack(" }] },
  { id: 'X183', name: "I50: 기다리던 호출이 다른 탭이 남긴 표식 위에 'submitted'를 씀", inv: 'I50/I13', patches: [
    { file: G, from: '        if (!c || isLandedMark(c)) return; // (I50', to: '        if (!c) return; // (I50' }, { file: G, from: 'if (w.answer?.ok && here && !mark && !journalFault)', to: 'if (w.answer?.ok && here && !journalFault)' }] },
  { id: 'X184', name: 'I50: 표식에 후보 상태와 거래 바이트를 남김', inv: 'I50', patches: [
    { file: G, from: "{ refused: '', tx: undefined, txTtl: undefined, carriedTx: undefined, nextPrivateState: undefined }", to: "{ refused: '' }" }] },
  { id: 'X185', name: "I50: 표식을 못 적었는데 'landed-untold'라고 함", inv: 'I50/I31', patches: [
    { file: G, from: "mark && isUntoldMark(e) ? 'landed-untold' as const", to: "mark ? 'landed-untold' as const" }] },
  { id: 'X186', name: 'I50: open({ id })이 표식의 id를 다시 쓰게 둠 (둘째 호출을 지켜볼 항목이 없음)', inv: 'I50/I1', patches: [
    { file: G, from: '        if (other && (twin || isUntoldMark(other))) throw new NotSentError(', to: '        if (other && (false as boolean)) throw new NotSentError(' }, { file: G, from: '          if (other.id === entry.id) throw new NotSentError(', to: '          if (false as boolean) throw new NotSentError(' }] },
  { id: 'X199', name: 'I50: 비교할 수 없는 누름이 하나만 알리고 표식을 모두 지움 (안 알린 요청이 두 번 들어감)', inv: 'I50', patches: [
    { file: G, from: '    if (s && held()) {\n      const t', to: '    for (const o of newest) if (o !== s) await clearMark(o, held);\n    if (s && held()) {\n      const t' }] },
  { id: 'X187', name: 'I50: 범위 없이 적힌 같은 요청의 표식을 지나감', inv: 'I50/I29', patches: [
    { file: G, from: '        if (!holdUntold || next === null || sameRequest(legacy, next) === false) return;\n', to: '        if (legacy) return;\n' }] },
  { id: 'X188', name: 'I50: 다른 요청의 표식이 다음 호출의 다시 보내기를 막음', inv: 'I50/I47', patches: [
    { file: G, from: '      if (isUntoldMark(l)) continue; // I50: another request', to: '      // I50: another request' }] },
  { id: 'X189', name: '실행 중 검사 checkTold가 아무것도 막지 않음', inv: 'I50', patches: [
    { file: 'src/core/invariants.ts', from: "  invariant(!m, 'I50',", to: "  invariant(!m || true, 'I50'," }] },
  { id: 'X190', name: 'I47: 지갑이 잠겨 거절된 뒤 잠금을 풀고 눌러도 다시 보내지 않음', inv: 'I47', patches: [
    { file: G, from: "const asked = waits && by === 'press' && !byNode(e);", to: 'const asked = false as boolean;' }] },
  { id: 'X191', name: 'I47: 사람이 거절한 호출을 reconcile()이 스스로 다시 보냄', inv: 'I47', patches: [
    { file: G, from: "asked = waits && by === 'press' && !byNode(e);", to: "asked = waits && by !== 'call';" }, { file: 'src/core/invariants.ts', from: '  invariant(by.press || !(e.noResend || by.refusedLast),', to: '  invariant(true,' }], note: 'runtime checkResend의 그 줄도 같이 뺌' },
  { id: 'X192', name: 'I47: 다시 보낸 뒤에도 앞 거절 표시가 남음 (누를 때마다 또 보냄)', inv: 'I47/I13', patches: [
    { file: G, from: 'resent: (e.resent ?? 0) + 1, noResend: undefined, tx', to: 'resent: (e.resent ?? 0) + 1, tx' }] },
  { id: 'X193', name: 'I47: 앞 전달에 온 늦은 거절을 마지막 전달의 답으로 봄', inv: 'I47', patches: [
    { file: G, from: 'HAND_OVER_REFUSED.get(e.id) === (e.resent ?? 0);', to: 'HAND_OVER_REFUSED.has(e.id);' }, { file: G, from: '!cur.noResend && (cur.resent ?? 0) === nth', to: '!cur.noResend' }] },
  { id: 'X194', name: "I47: 지갑이 거절한 다시 보내기를 말하지 않음 ('hand-over-refused' 없음: 지갑을 열라는 말이 안 나옴)", inv: 'I47', patches: [
    { file: G, from: "eraOf(e) === ERA && known(e) ? 'hand-over-refused'", to: 'eraOf(e) === ERA && known(e) ? d.reason' }] },
  { id: 'X195', name: 'I18 R5: 옛 판 탭이 옆으로 옮긴 자기 항목이 있는데 자리에 하나 더 만듦', inv: 'I18/I35', patches: [
    { file: G, from: 'mine = await movedAside(entry) ?? entry;', to: 'mine = entry;' }] },
  { id: 'X196', name: "기다리는 사이 사라졌고 아직 안 보이는 앞 호출을 '버려짐'이라 하고 새 호출을 보냄", inv: 'I1/I22', patches: [
    { file: G, from: '        else if (there === null && held()) await journal.create({ ...w.entry });\n        else say(d,', to: "        else say({ outcome: 'dropped' }," }] },
  { id: 'X197', name: 'I50: 시작할 때 돌려준 recovered만으로 알린 것으로 침', inv: '시작 길', tests: START_TESTS, patches: [
    { file: SI, from: '  const recovered = [...firstKeys, ...first.map((r) => view(r))];\n', to: '  const recovered = [...firstKeys, ...first.map((r) => view(r))]; for (const x of recovered) await x.acknowledge?.();\n' }],
    alt: [[{ file: SI, from: '  const recovered = [...firstKeys, ...first.map((r) => view(r)), ...far];\n', to: '  const recovered = [...firstKeys, ...first.map((r) => view(r)), ...far]; for (const x of recovered) await x.acknowledge?.();\n' }]] },
  { id: 'X198', name: 'I50: 앞 호출이 같은 요청이었는지 말하지 않음 (earlier.sameRequest)', inv: 'I50/I22', patches: [
    { file: G, from: 'return same === undefined ? x : { ...x, sameRequest: same };', to: 'return same === undefined ? x : { ...x };' }],
    alt: [[{ file: G, from: 'return same === undefined ? x : alike({ ...x, sameRequest: same }, x);', to: 'return x;' }]] },
  // R10 (independent review 2026-12-23): who may cause bytes the wallet refused to go again, and what another request does with them
  { id: 'X200', name: 'I47: 다른 요청을 눌러도 지갑이 거절한 앞 호출의 바이트를 다시 보냄 (거절한 것이 들어감)', inv: 'I47', patches: [
    { file: G, from: "same === true ? 'press' : 'call', told && !past.told);", to: "'press', told && !past.told);" }] },
  { id: 'X201', name: 'I47: 같은 요청인지 모르는 누름(옛 항목, open()에 args 없음)이 거절된 바이트를 다시 보냄', inv: 'I47', patches: [
    { file: G, from: "same === true ? 'press' : 'call', told && !past.told);", to: "same !== false ? 'press' : 'call', told && !past.told);" }] },
  { id: 'X202', name: 'I47: 다시 보내기가 거절됐으면 reconcile()이 스스로 또 보냄 (아무도 누르지 않은 지갑 창)', inv: 'I47', patches: [
    { file: G, from: "    if (waits && !asked) return null;\n", to: "    if (waits && !asked && !(e.resent && by === 'after')) return null;\n" }, { file: G, from: "    if (!asked && refusedLast(e)) return null; // (it came while this was being prepared)\n", to: '' }, { file: 'src/core/invariants.ts', from: '  invariant(by.press || !(e.noResend || by.refusedLast),', to: '  invariant(true,' }], note: 'runtime checkResend의 그 줄도 같이 뺌' },
  { id: 'X203', name: 'I47: 늦게 거절된 앞 호출이 다른 요청을 TTL + 여유까지 막음 (옆으로 비키지 않음)', inv: 'I47', patches: [
    { file: G, from: "const waits = mine && !!aside &&", to: "const waits = mine && (!!other.refused || !refusedLast(other)) && !!aside &&" }] },
  { id: 'X204', name: 'I35: 모르는 요청이 늦게 거절된 앞 호출을 지나감 (같은 일이면 두 번)', inv: 'I35/I47', patches: [
    { file: G, from: "(outside(other) || healed!.sameRequest === false) &&", to: "(outside(other) || healed!.sameRequest !== true) &&" }] },
  { id: 'X205', name: 'I35: 지나간 호출의 거절 시각을 지금으로 적음 / 정착 창이 마지막 거절이 아니라 처음 안 거절부터', inv: 'I35', patches: [
    { file: G, from: "here !== undefined && here.nth === (s.resent ?? 0) && here.at <= at", to: "here !== undefined && here.at <= at" }, { file: G, from: "    noteRefused(id, clock.mono(), nth); HAND", to: "    if (!REFUSED_AT.has(id)) noteRefused(id, clock.mono(), nth); HAND" }] },
  { id: 'X206', name: "I35: 지나간 호출을 'refused'로 적지 않고 옆으로 옮김 (정착 창과 double-landing이 지켜보지 않음)", inv: 'I35/I47', patches: [
    { file: G, from: "    await update(other, { refused: at, noResend: at, ...(byNode(other) ? { refusedBy: 'node' as const } : {}) });\n", to: "    void at;\n" }] },
  { id: 'X207', name: 'CE1b: 지나간 호출을 새 호출의 결과(earlier)가 말하지 않음', inv: 'I22/I47', patches: [
    { file: G, from: "        if (healed!.sameRequest !== true) past.earlier = { ...was, key: sideKey(", to: "        past.earlier = (false as boolean) as never; void { ...was, key: sideKey(" }] },
  { id: 'X208', name: 'I47: 거절을 일지에 못 적은 호출(CallNotStoredError)을 같은 페이지의 reconcile()이 다시 보냄', inv: 'I47', patches: [
    { file: G, from: "            if (!mark) { noteNo(entry.id, 0); late = true; }\n", to: '' }] },
  { id: 'X209', name: 'watch(): 기다리라고 한 누름 뒤에도 달라진 것이 없으면 onChange를 부르지 않음 (꺼진 버튼이 돌아오지 않음)', inv: 'I47', patches: [
    { file: G, from: "poke: (ms) => { told = undefined; schedule(", to: "poke: (ms) => { schedule(" }] },
  { id: 'X210', name: "watch(): 늦은 거절을 onChange가 말하지 않음 ('다시 눌러 주세요'가 안 보임)", inv: 'I47', patches: [
    { file: G, from: "r.journal, r.reason === 'hand-over-refused' || r.reason === 'carried-unsent']).sort()", to: "r.journal]).sort()" }] },
  { id: 'X211', name: "'hand-over-refused'(같은 것을 다시 누르세요)를 누름으로 이어 보낼 수 없는 옛 항목에도 말함", inv: 'I47', patches: [
    { file: G, from: "eraOf(e) === ERA && known(e) ? 'hand-over-refused'", to: "eraOf(e) === ERA ? 'hand-over-refused'" }] },
  // start/: what START.md's 20 lines show of it
  { id: 'X212', name: '시작 길: onChange가 이미 말한 결과를 되풀이함 (새 요청 위에 옛 결과가 마지막 말로 남음)', inv: 'I50', tests: START_TESTS, patches: [
    { file: SI, from: "r.advice.kind === 'auto' || !heard.has(name)", to: "true || !heard.has(name)" }] },
  { id: 'X213', name: '시작 길: 옆으로 옮긴 거절된 요청을 onChange가 "확인 중"으로 줌 (버튼이 12분 동안 안 돌아옴)', inv: 'I47', tests: START_TESTS, patches: [
    { file: SI, from: "&& !(x.outcome === 'pending' && isSideKey(x.key))", to: "" }] },
  { id: 'X214', name: '시작 길: 까닭 모를 오류 뒤에 onChange가 안 와서 버튼이 꺼진 채로 남음', inv: 'I50', tests: START_TESTS, patches: [
    { file: SI, from: "if (said.advice.code === 'unknown') void", to: "if (false) void" }] },
  { id: 'X215', name: '시작 길: 다른 요청 때문에 그만둔 거절된 요청을 "확인 중"이라 말함', inv: 'I47', tests: START_TESTS, patches: [
    { file: SA, from: "  : givenUp ? {", to: "  : false ? {" }] },
  { id: 'X216', name: '시작 길: 거절됐다던 앞 요청이 들어가서 안 보낸 다른 요청을 "이미 반영됐다"고 말함', inv: 'I35', tests: START_TESTS, patches: [
    { file: SA, from: "if (s?.outcome === 'stored' && s.sameRequest === false) return", to: "if (false) return" }] },
  { id: 'X217', name: '시작 길: cg.recovered로 보인 것을 onChange가 한 번 더 말함', inv: 'I50', tests: START_TESTS, patches: [
    { file: SI, from: "first.forEach((x, i) => heard.add(nameOf(recovered[firstKeys.length + i], x))); ", to: "" }] },
  { id: 'X218', name: 'reconcile({ signal, deadlineMs })이 사람 몫의 결과를 한 번 더 정리하는 동안에는 멈추지 않음 (저장소가 답하지 않으면 끝나지 않음)', inv: 'I18', patches: [
    { file: G, from: 'await Promise.race([took, stop.at.then(() => null)]);', to: 'await took as Awaited<typeof took> | null;' }] },
  { id: 'X219', name: '백업에 실려 온 호출을 누르지 않아도 스스로 보냄', inv: 'I152', tests: ['test/pressed.unit.ts'], patches: [
    { file: G, from: 'const no = refusedLast(e) || back, waits = no || !e.tx;', to: 'const no = refusedLast(e) || back, waits = no;' }, { file: 'src/core/invariants.ts', from: "invariant(by.press || !e.carriedTx, 'I152'", to: "invariant(true, 'I152'" }] },
  { id: 'X220', name: '실려 온 호출을 보내고도 표시를 남김', inv: 'I152', tests: ['test/pressed.unit.ts'], patches: [
    { file: G, from: 'noResend: undefined, tx: bytes, carriedTx: undefined, ...(back', to: 'noResend: undefined, ...(back' }] },
  { id: 'X221', name: "실려 온 호출이 누르기를 기다린다고 말하지 않음 ('carried-unsent' 없음)", inv: 'I152', tests: ['test/pressed.unit.ts'], patches: [
    { file: G, from: "canCarryOn(e) ? 'carried-unsent' : d.reason;", to: 'canCarryOn(e) ? d.reason : d.reason;' }] },
  { id: 'X222', name: 'holdUntold을 끈 guard도 실려 온 호출을 보냄: 한 번 눌러 두 번 들어감', inv: 'I152', tests: ['test/pressed.unit.ts'], patches: [
    { file: G, from: '=> holdUntold && !noUse.has(e.id)', to: '=> !noUse.has(e.id)' }] },
  { id: 'X223', name: '다른 탭의 감시가 실려 온 호출이 이어서 나간 것을 말하지 않음', inv: 'I152', tests: ['test/pressed.unit.ts'], patches: [
    { file: G, from: " || r.reason === 'carried-unsent']).sort()", to: ']).sort()' }] },
  // X2 (2026-12-24): I54 a call that has handed nothing over yet can be cancelled; X300-X339 are this lane's
  { id: 'X300', name: 'I54: 단계를 넘어가기 직전에 그만둠 표시를 안 봄 (그만뒀다고 한 요청이 나감)', inv: 'I54', tests: CANCEL_TESTS, note: 'runtime 검사도 같이 뺌', patches: [
    { file: G, from: "      if (halted.has(e) || (s?.id === e.id && s.cancelled)) throw", to: "      if (halted.has({} as JournalEntry)) throw" }, ...NO_CHECK_CANCELLED] },
  { id: 'X301', name: 'I54: 결정 잠금 없이 정함 (그만두기와 넘기기가 둘 다 이김)', inv: 'I54', tests: CANCEL_TESTS, note: 'runtime 검사도 같이 뺌', patches: [
    { file: G, from: "      const r = await withLock(goLockOf(key), fn, cleanup);", to: "      const r = (void goLockOf, void cleanup, await fn()) as T | typeof BUSY;" }, ...NO_CHECK_CANCELLED] },
  { id: 'X302', name: 'I54: 그만둔 뒤 늦게 온 답을 submitTx가 첫 줄에서 거부하지 않음 (끝난 호출이 코인을 다시 잡음)', inv: 'I54', tests: CANCEL_TESTS, patches: [
    { file: G, from: "        if (before.over) throw new NotSentError('call-guard: this call has ended", to: "        if (false) throw new NotSentError('call-guard: this call has ended" }] },
  { id: 'X303', name: 'I54: 이미 넘긴 호출도 그만뒀다고 함', inv: 'I54', tests: CANCEL_TESTS, note: 'runtime 검사도 같이 뺌', patches: [
    { file: G, from: "      if (!isPreSubmit(s)) return no('handed-over',", to: "      if (false) return no('handed-over'," }, ...NO_CHECK_CANCELLED] },
  { id: 'X304', name: 'I54: 그만둠 표시를 안 보는 호출(옛 판, open())도 그만뒀다고 함', inv: 'I54', tests: CANCEL_TESTS, note: 'runtime 검사도 같이 뺌', patches: [
    { file: G, from: "      if (!s.mayCancel) return no(", to: "      if (false) return no(" }, ...NO_CHECK_CANCELLED] },
  { id: 'X305', name: 'I54: 그만둬도 증명·지갑의 답을 계속 기다림 (자리가 안 비어 다음 요청이 막힘)', inv: 'I54', tests: CANCEL_TESTS, patches: [
    { file: G, from: "await before.or(Promise.race([handed, rest]));", to: "await Promise.race([handed, rest]);" }] },
  { id: 'X306', name: 'I54: 기다리는 동안 일지를 안 봄 (다른 탭이 그만둬도 자리가 안 빔)', inv: 'I54', tests: CANCEL_TESTS, patches: [
    { file: G, from: "      if (asking) return; asking = true;", to: "      if (asking || !asking) return; asking = true;" }] },
  { id: 'X307', name: 'I54: 넘기기 전에 사라진 항목을 다시 만들어 보냄', inv: 'I54', tests: CANCEL_TESTS, patches: [
    { file: G, from: "      if (s?.id !== e.id) throw new NotSentError(\"call-guard: this call's journal entry is gone", to: "      if (s && s.id !== e.id) throw new NotSentError(\"call-guard: this call's journal entry is gone" }] },
  { id: 'X308', name: 'I54/I35: 그만둔 호출도 옆의 거절된 호출을 지나갔다고 적음', inv: 'I54', tests: CANCEL_TESTS, patches: [
    { file: G, from: "          if (await stepOn(entry, goes, cleanup, async () => {\n            const past = open.length ? await markPassed(open, entry, held_) : [];", to: "          const past = open.length ? await markPassed(open, entry, held_) : [];\n          if (await stepOn(entry, goes, cleanup, async () => {" }] },
  { id: 'X309', name: 'I54: 그만둔 항목을 정리하지 않음 (주인이 살아 있으면 남김)', inv: 'I54', tests: CANCEL_TESTS, patches: [
    { file: D, from: "if (e.cancelled) return", to: "if (e.cancelled && false) return" }] },
  { id: 'X310', name: 'I54: 일지가 답하지 않아도 그만뒀다고 함', inv: 'I54', tests: CANCEL_TESTS, patches: [
    { file: G, from: "try { await update(s, { cancelled: iso() }); } catch (err) { if (!mine) throw err; }", to: "await update(s, { cancelled: iso() }).catch(() => {});" }] },
  { id: 'X311', name: 'I54: 답이 없다는 말을 안 함 (stalled 사건 없음)', inv: 'I54', tests: CANCEL_TESTS, patches: [
    { file: G, from: "setTimeout(() => { told = true; tell(); }, ms)", to: "setTimeout(() => { told = true; }, ms)" }] },
  { id: 'X312', name: '시작 길: 넘긴 뒤에도 그만두기 버튼이 남음', inv: 'I54', tests: START_TESTS, patches: [
    { file: SI, from: "else if (e.kind === 'stall-over') { if (stalled.delete(e.entry.id)) tellRows(); }", to: "else if (e.kind === 'stall-over') { /* left */ }" }] },
  { id: 'X313', name: '시작 길: 너무 늦은 그만두기를 말하지 않음', inv: 'I54', tests: START_TESTS, patches: [
    { file: SI, from: "tellRows([late]); }", to: "void late; }" }] },
  { id: 'X339', name: 'I54: 그만둔 뒤 늦게 온 증명으로 지갑 창을 띄움', inv: 'I54', tests: START_TESTS, patches: [
    { file: G, from: "if (before.over) throw new NotSentError('call-guard: this call was cancelled", to: "if (false) throw new NotSentError('call-guard: this call was cancelled" }] },
  // I55: what the circuit returned
  { id: 'X314', name: 'I55: 회로가 돌려준 값을 적지 않음', inv: 'I55', tests: RESULT_TESTS, patches: [
    { file: G, from: ", result: recordResult(unproven.private.result) }, cleanup);", to: " }, cleanup);" }] },
  { id: 'X315', name: 'I55: 일지가 못 담는 값이면 호출을 멈춤', inv: 'I55', tests: RESULT_TESTS, patches: [
    { file: RS, from: "  try { assertJournalable(value, 'result'); return { value: decode(encode(value)) }; }\n  catch (err) {", to: "  assertJournalable(value, 'result'); try { return { value: decode(encode(value)) }; }\n  catch (err) {" }] },
  { id: 'X316', name: 'I55: 못 담는 값을 확인하지 않고 적음 (Map이 {}로 돌아옴)', inv: 'I55', tests: RESULT_TESTS, patches: [
    { file: RS, from: "  try { assertJournalable(value, 'result'); return", to: "  try { return" }] },
  { id: 'X317', name: 'I55: 없는 값을 "아무것도 안 돌려줌"으로 말함 (옛 항목)', inv: 'I55', tests: RESULT_TESTS, patches: [
    { file: RS, from: "  if (!r || typeof r !== 'object') return { known: false,", to: "  if (!r || typeof r !== 'object') return { known: true, value: undefined } as CircuitResult; if (false) return { known: false," }] },
  { id: 'X318', name: 'I55: 값이 결과 객체에 붙어 오류·로그로 나감', inv: 'I55', tests: RESULT_TESTS, patches: [
    { file: G, from: "    if (r.outcome === 'stored') returned.set(x, e.result); // I55\n", to: "    if (r.outcome === 'stored') { returned.set(x, e.result); Object.assign(x, { result: e.result }); }\n" }] },
  { id: 'X319', name: 'I55: 저장 안 된 호출의 값도 줌', inv: 'I55', tests: RESULT_TESTS, patches: [
    { file: G, from: "    if (r.outcome === 'stored') returned.set(x, e.result); // I55\n", to: "    returned.set(x, e.result);\n" }, { file: G, from: "if (typeof x !== 'object' || x === null || x.outcome !== 'stored') return", to: "if (typeof x !== 'object' || x === null) return" }] },
  { id: 'X320', name: 'I55: 알린 누름의 결과에 값이 안 따라옴', inv: 'I55', tests: RESULT_TESTS, patches: [
    { file: G, from: "const alike = (copy: SettleResult, of: SettleResult): SettleResult => { if (returned.has(of)) returned.set(copy, returned.get(of)); return copy; };", to: "const alike = (copy: SettleResult, of: SettleResult): SettleResult => { void of; return copy; };" }] },
  { id: 'X321', name: '시작 길: 값이 열거되는 칸이라 줄을 로그에 남기면 나감', inv: 'I55', tests: START_TESTS, patches: [
    { file: SI, from: "{ value: x.value, enumerable: false, writable: true, configurable: true }", to: "{ value: x.value, enumerable: true, writable: true, configurable: true }" }] },
  { id: 'X322', name: 'I55: 돌려준 값이 일지의 것 자체 (앱이 고치면 다음에 달라짐)', inv: 'I55', tests: RESULT_TESTS, patches: [
    { file: RS, from: "r.value === undefined ? undefined : decode(encode(r.value))", to: "r.value" }] },
  { id: 'X323', name: 'I56: 비공개 상태 없는 요청이 계약마다 한 자리 (다른 요청이 서로 막음)', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: RQ, from: 'r.circuitId, perRequest ? r.text : null])}`;', to: "'', null])}`;" }] },
  { id: 'X324', name: 'I56: 자리 이름을 일지 비밀번호 없이 만듦 (인자를 파일 이름에서 맞혀 볼 수 있음)', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: 'const t = await journal.tag(slotText(of, contractAddress, r, true));', to: 'const t = sha256hex(slotText(of, contractAddress, r, true));' }] },
  { id: 'X325', name: 'I56: 같은 요청이 매번 다른 자리 (끊긴 요청을 못 찾아 두 번 나감)', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: 'const t = await journal.tag(slotText(of, contractAddress, r, true));', to: 'const t = await journal.tag(slotText(of, contractAddress, r, true) + Math.random());' }] },
  { id: 'X326', name: 'I56: 읽을 수 없는 항목이 있어도 보냄 (비밀번호가 바뀐 일지에서 같은 요청이 두 번 나감)', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: '    else await allReadable();', to: '' }] },
  { id: 'X327', name: 'I56: 비공개 상태 없는 호출을 정리하며 저장소를 읽음', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: '    if (stateless(e)) return { ok: true, hash: NO_STATE };', to: '' }] },
  { id: 'X328', name: 'I56: 비공개 상태 없는 호출도 저장소의 망을 물음', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: "    if (privateStateId !== '') await storeNetwork(); // before anything is reserved, built or proved: a store of another network sends nothing\n    else await allReadable();", to: '    await storeNetwork(); await allReadable();' }] },
  { id: 'X329', name: 'I56: 거절된 호출이 늦게 들어가면 고를 것이 없는데 사람에게 넘김 (conflict)', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: D, from: "    if (stateless(e)) return { outcome: 'stored',", to: "    if (false) return { outcome: 'stored'," }] },
  { id: 'X330', name: 'I56: 저장할 곳이 없는 비공개 상태가 생겨도 보냄 (상태를 잃음)', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: "      if (privateStateId === '' && made !== undefined && made !== null) throw new PrivateStateIdMissingError(circuitId); // I56\n", to: '' }] },
  { id: 'X331', name: 'I56: scope 없이 만든 같은 요청을 안 찾음', inv: 'I56/I29', tests: PLAIN_TESTS, patches: [
    { file: G, from: 'await slotOf(contractAddress, privateStateId, request, undefined)', to: 'await slotOf(contractAddress, privateStateId, request, scope)' }] },
  { id: 'X332', name: 'I56: 자리 이름의 열쇠가 비밀번호를 친 꼴마다 다름 (NFC/NFD)', inv: 'I56', tests: ['test/doors.unit.ts'], patches: [
    { file: 'src/core/seal.ts', from: 'new TextEncoder().encode(passwordForm(password))', to: 'new TextEncoder().encode(password)' }] },
  { id: 'X333', name: "I56: resolve('store')가 비공개 상태 없는 호출의 값을 씀", inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: '      if (stateless(e)) throw new Error(`call-guard: this call has no private state,', to: '      if (false) throw new Error(`call-guard: this call has no private state,' }] },
  { id: 'X334', name: 'I56: tag() 없는 일지에서 인자의 맨 해시를 이름으로 씀', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: 'return sha256hex(slotText(of, contractAddress, r, false));', to: 'return sha256hex(slotText(of, contractAddress, r, true));' }] },
  { id: 'X335', name: '시작 길: 비공개 상태 없는 계약에 들어가며 서명 열쇠를 만들어 저장함 (백업하라는 말이 나옴)', inv: 'I56', tests: START_TESTS, patches: [
    { file: SI, from: '{ privateStateProvider: noNewKey }', to: '{}' }] },
  { id: 'X336', name: '시작 길: 비공개 상태 없는 요청에도 "이 기기에 저장했어요"라고 말함', inv: 'I56', tests: START_TESTS, patches: [
    { file: SA, from: "  ...(r.entry?.privateStateId === '' ? { plain: true } : {}),\n", to: '' }] },
  { id: 'X338', name: 'I56: open()이 같은 요청의 자리를 안 씀 (회로마다 한 자리)', inv: 'I56', tests: PLAIN_TESTS, patches: [
    { file: G, from: 'slotOf(contractAddress, privateStateId, known, scope);', to: 'slotOf(contractAddress, privateStateId, { circuitId, text: null }, scope);' }] },
  // I150: recorded as failed whole
  { id: 'X340', name: 'I150: 앞부분(guaranteed)이 있는 호출도 통째로 실패할 수 있다고 적음', inv: 'I150', tests: EMPTY_TESTS, patches: [
    { file: 'src/core/nullifiers.ts', from: "a.fallibleTranscript && a.guaranteedTranscript === undefined && 'guaranteedTranscript' in a", to: 'a.fallibleTranscript' }] },
  { id: 'X341', name: 'I150: 조각 하나만 실패해도 통째로 실패로 봄', inv: 'I150', tests: EMPTY_TESTS, patches: [
    { file: D, from: 'e.fallibleIn.every((id) => {', to: 'e.fallibleIn.some((id) => {' }] },
  { id: 'X342', name: 'I150: 인덱서가 조각을 말하지 않아도 통째로 실패로 봄', inv: 'I150', tests: EMPTY_TESTS, patches: [
    { file: D, from: 's.length === 1 && s[0].success === false', to: 's.every((x) => x.success === false)' }] },
  { id: 'X343', name: 'I150: 통째로 실패한 호출도 사람에게 넘김 (rc3의 동작)', inv: 'I150', tests: EMPTY_TESTS, patches: [
    { file: D, from: 'if (noEffect(e, found) && !cross) return', to: 'if (false) return' }] },
];

// ---------------------------------------------------------------------------------------------------------------

const out: string[] = [];
const say = (s = '') => { out.push(s); console.log(s); };

function git(...a: string[]) { return execFileSync('git', a, { cwd: PKG, encoding: 'utf8' }).trim(); }

function makeCopy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'call-guard-mutants-'));
  if (REF) {
    // git archive of src/ and test/ at REF (paths relative to the package dir); portable/ too where REF has it
    // (calltx.unit.ts 30 (d) runs the real portable importBackup; portable/ imports only ../src/)
    const hasPortable = execFileSync('git', ['ls-tree', '--name-only', REF, '--', 'portable'], { cwd: PKG, encoding: 'utf8' }).trim() === 'portable';
    const hasStart = execFileSync('git', ['ls-tree', '--name-only', REF, '--', ...START_DIRS], { cwd: PKG, encoding: 'utf8' }).trim().split('\n').length === START_DIRS.length;
    const tar = execFileSync('git', ['archive', '--format=tar', REF, '--', 'src', 'test', ...(hasPortable ? ['portable'] : []), ...(hasStart ? START_DIRS : [])], { cwd: PKG, maxBuffer: 1 << 30 });
    execFileSync('tar', ['-x', '--exclude=test/devnet', '--exclude=test/voting', '--exclude=test/logs', '-C', dir], { input: tar });
  } else {
    cpSync(join(PKG, 'src'), join(dir, 'src'), { recursive: true });
    if (existsSync(join(PKG, 'portable'))) cpSync(join(PKG, 'portable'), join(dir, 'portable'), { recursive: true });
    for (const d of START_DIRS) if (existsSync(join(PKG, d))) cpSync(join(PKG, d), join(dir, d), { recursive: true });
    cpSync(join(PKG, 'test'), join(dir, 'test'), { recursive: true, filter: (p) => !/\/test\/(devnet|voting|logs)(\/|$)|node_modules/.test(p) });
  }
  for (const f of ['package.json', 'tsconfig.core.json']) if (existsSync(join(PKG, f))) cpSync(join(PKG, f), join(dir, f));
  symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir');
  return dir;
}

interface Run { file: string; ok: boolean; timeout: boolean; ms: number; first: string }

function runOne(dir: string, file: string): Promise<Run> {
  return new Promise((res) => {
    const t = performance.now();
    const p = spawn(process.execPath, [file], { cwd: dir, env: { ...process.env, FORCE_COLOR: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    let buf = '';
    p.stdout.on('data', (d) => { buf += d; }); p.stderr.on('data', (d) => { buf += d; });
    let timeout = false;
    const timer = setTimeout(() => { timeout = true; p.kill('SIGKILL'); }, TIMEOUT_MS);
    p.on('close', (code) => {
      clearTimeout(timer);
      const ok = code === 0 && !timeout;
      const lines = buf.split('\n').map((l) => l.trim()).filter(Boolean);
      // the first line that tells why: "not ok", an Error, an invariant name; else the last line
      // ("ok ..." lines are passing tests, even when their title contains a word like "failed")
      const bad = lines.filter((l) => !/^ok\b/.test(l) && !/^seen:|^at |^\^|^node:internal/.test(l));
      const first = ok ? '' : (bad.find((l) => /^not ok|^FAIL|Error\b|violated|counterexample|Property failed/i.test(l)) ?? bad.at(-1) ?? lines.at(-1) ?? `exit ${code}`);
      const idx = lines.indexOf(first), lastOk = lines.slice(0, idx < 0 ? lines.length : idx).filter((l) => /^ok\b/.test(l)).at(-1);
      const seed = lines.find((l) => /^\{ seed: /.test(l)); // fast-check: what replays it
      const why = `${first.slice(0, 200)}${seed ? ` ${seed.slice(0, 120)}` : ''}${lastOk ? `  [last passing: ${lastOk.slice(0, 90)}]` : ''}`;
      res({ file, ok, timeout, ms: performance.now() - t, first: timeout ? `timeout after ${TIMEOUT_MS} ms` : why });
    });
  });
}

async function runSuite(dir: string, tests: readonly string[], all = true) { const r: Run[] = []; for (const f of tests) { r.push(await runOne(dir, f)); if (!all && !r.at(-1)!.ok) break; } return r; }
/** `jobs` workers over `items`, results in order; w: which worker (its own copy). */
async function pool<T, R>(items: readonly T[], jobs: number, f: (x: T, w: number) => Promise<R>): Promise<R[]> {
  const res: R[] = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs, items.length) }, async (_, w) => { while (next < items.length) { const i = next++; res[i] = await f(items[i], w); } }));
  return res;
}

function apply(dir: string, m: Mutation): { restore: () => void; error?: string; variant?: number } {
  const sets = [m.patches, ...(m.alt ?? [])];
  let first: { restore: () => void; error?: string } | undefined;
  for (let i = 0; i < sets.length; i++) {
    const r = applySet(dir, sets[i]);
    if (!r.error) return { ...r, variant: i };
    first ??= r;
  }
  return first!;
}

function applySet(dir: string, patches: Patch[]): { restore: () => void; error?: string } {
  const orig = new Map<string, string>();
  const restore = () => { for (const [f, s] of orig) writeFileSync(join(dir, f), s); };
  for (const p of [NO_CHECK_DECISION, ...patches]) {
    const path = join(dir, p.file);
    if (!orig.has(p.file)) orig.set(p.file, readFileSync(path, 'utf8'));
    const cur = readFileSync(path, 'utf8');
    const n = cur.split(p.from).length - 1;
    if (n !== 1) { restore(); return { restore, error: `patch site found ${n} times in ${p.file}: ${JSON.stringify(p.from.slice(0, 80))}` }; }
    writeFileSync(path, cur.replace(p.from, () => p.to));
  }
  return { restore };
}

async function main() {
  const head = git('rev-parse', '--short', 'HEAD');
  const src = REF ? `git ${REF} (${git('rev-parse', '--short', REF)})` : `working tree at ${head}${git('status', '--porcelain', '--', 'src', 'test').length ? ' (uncommitted changes in src/ or test/)' : ' (clean)'}`;
  say(`call-guard mutation check (C-A3), ${new Date().toISOString()}`);
  say(`source: ${src}; node ${process.version}; tests: ${TESTS.map((t) => t.replace('test/', '')).join(', ')}`);
  say(`every mutation also removes the checkDecision(...) call in src/guard.ts (runtime check off, as in INVARIANTS.md)`);
  const chosen = MUTATIONS.filter((m) => !ONLY || ONLY.includes(m.id));
  const dirs = Array.from({ length: SITES_ONLY ? 1 : Math.min(JOBS, Math.max(1, chosen.length)) }, makeCopy); const dir = dirs[0];
  const every = [...new Set([...TESTS, ...chosen.flatMap((m) => m.tests ?? [])])];
  say(`copies: ${dirs.join(', ')} (real src/ untouched)`);
  say();
  let exitCode = 0;
  try {
    if (SITES_ONLY) {
      let bad = 0;
      for (const m of chosen) { const a = apply(dir, m); a.restore(); if (a.error) bad++; say(`${m.id}: ${a.error ? `ERROR ${a.error}` : `ok${a.variant ? ` (alt ${a.variant})` : ''}`}`); }
      say(`patch sites: ${bad ? `${bad} not found` : 'all found'}`); exitCode = bad ? 1 : 0; return;
    }
    const base = await runSuite(dir, every);
    say(`baseline (unmutated copy): ${base.map((r) => `${r.file.replace('test/', '')} ${r.ok ? 'ok' : 'FAIL'} ${(r.ms / 1000).toFixed(1)}s`).join(', ')}`);
    if (base.some((r) => !r.ok)) {
      for (const r of base.filter((r) => !r.ok)) say(`  baseline failure ${r.file}: ${r.first}`);
      say('ERROR: the unmutated copy does not pass; no mutation result would mean anything.');
      exitCode = 2; return;
    }
    say();
    const res = await pool(chosen, dirs.length, async (m, w): Promise<{ m: Mutation; status: 'caught' | 'SURVIVED' | 'ERROR'; runs?: Run[]; error?: string }> => {
      const a = apply(dirs[w], m);
      if (a.error) { say(`${m.id} [${m.inv}] ${m.name}: ERROR ${a.error}`); return { m, status: 'ERROR', error: a.error }; }
      let runs: Run[];
      try { runs = await runSuite(dirs[w], m.tests ?? TESTS, ALL); } finally { a.restore(); }
      const failed = runs.filter((r) => !r.ok);
      const status = failed.length ? 'caught' : 'SURVIVED';
      say(`${m.id} [${m.inv}] ${m.name}${a.variant ? ` (patch site: alt ${a.variant})` : ''}: ${status}${failed.length ? ` by ${failed.map((r) => r.file.replace('test/', '') + (r.timeout ? '(timeout)' : '')).join(', ')}` : ''}${m.note ? `  (${m.note})` : ''}`);
      for (const r of failed) say(`    ${r.file.replace('test/', '')}: ${r.first}`);
      return { m, status, runs };
    });
    // the copies must be back to the baseline after all patches were undone
    const after = (await Promise.all(dirs.map((d) => runSuite(d, every)))).flat();
    say();
    say(`after restoring the copies: ${after.every((r) => r.ok) ? 'all pass' : 'FAIL ' + after.filter((r) => !r.ok).map((r) => r.file).join(', ')}`);
    for (const r of after.filter((r) => !r.ok)) say(`  ${r.file}: ${r.first}`); // a random counterexample is a finding: say which
    const named = res.filter((r) => r.m.id.startsWith('M')), extra = res.filter((r) => r.m.id.startsWith('X'));
    const count = (l: typeof res) => `${l.filter((r) => r.status === 'caught').length}/${l.length} caught` + (l.some((r) => r.status !== 'caught') ? ` (not caught: ${l.filter((r) => r.status !== 'caught').map((r) => `${r.m.id} ${r.status}`).join(', ')})` : '');
    say(`RESULT named (INVARIANTS.md, 12): ${count(named)}`);
    if (extra.length) say(`RESULT extra probes: ${count(extra)}`);
    if (res.some((r) => r.status !== 'caught') || !after.every((r) => r.ok)) exitCode = 1;
  } finally {
    for (const d of dirs) rmSync(d, { recursive: true, force: true });
    if (LOG) { mkdirSync(dirname(resolve(PKG, LOG)), { recursive: true }); writeFileSync(resolve(PKG, LOG), out.join('\n') + '\n'); }
    process.exitCode = exitCode;
  }
}

await main();
