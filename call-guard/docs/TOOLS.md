# 옆 도구들: vault, portable, flow, support, audit, lab, ui, doctor

> English: [TOOLS.en.md](TOOLS.en.md) · 처음이면 [README](../README.md)부터

시작 길만 쓰는 앱은 읽지 않아도 돼요. "한계 n"은 [LIMITS.md](LIMITS.md)의 번호예요.

## 다른 면들

call-guard 꾸러미 옆에 같은 저장소에서 만드는 도구들이에요. 다섯째 물결(`dfe54ef`)부터 꾸러미 안에 들어 있어요: 진입점 `./flow`·`./ui`·`./support/schema`·`./vault`·`./portable`, 명령 하나 `npx call-guard audit|lab|doctor [--bundle]`. `.` 진입점은 이것들을 불러오지 않아요(꾸러미 smoke가 확인). 꾸러미는 아직 npm에 올리지 않았어요(`private: true`).

**설치:** `./vault`·`./portable`은 선택 동료 의존성 `@midnightntwrk/midnight-js-level-private-state-provider@^6`이 있어야 해요. 쓰는 앱이 직접 설치해요(`npm i @midnightntwrk/midnight-js-level-private-state-provider@^6`. 아래 Node 예시는 `level`도 써요: `npm i level`). `memory-level` 3.x는 실행 의존성이라 꾸러미와 같이 깔려요(vault의 임시 저장소).

### flow: 오류 분류와 안전한 다시 하기

- call-guard 위에 얹는 작은 층(`flow/`)이에요. 오류·결과를 다시 해도 됨 / 기다림 / 사람이 정함 / 끝 넷으로 가르고, 다시 보내기는 언제나 `guard.callTx`로 가요. 자세한 표와 API는 [flow/README.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/flow/README.md)예요.
- 다시 보내는 것은 call-guard가 "안 보냄"(`wasNotSent`)이라 하거나 체인으로 `dropped`를 증명했을 때뿐이에요. 의도에는 비공개 상태 대신 그 해시만 적어요(일지의 `prevHash`와 같은 종류).
- **guard의 `onEvent`를 `flow.onEvent`로 이어 줘요**(`createCallGuard(providers, { …, onEvent: (e) => flow.onEvent(e) })`). flow는 이벤트로 자기 항목 id를 적어서, 끊긴 뒤 다시 켰을 때 자기 보내기를 알아봐요. 이어 주지 않아도 안전한 쪽은 같지만 사람에게 넘기는 일이 늘어요. 지갑 거절(S8)은 "안 보냄" 증거로 받지 않아요: 거절된 항목 id를 의도에 적고 사람에게 넘기며, 거절된 호출이 착지했으면(`RefusedCallLandedError`) 그 id가 이 의도의 것일 때만 끝으로 봐요.
- 시험(가짜 체인, `test/logs/flow-F1F2.txt`): 끊는 지점 9개 × 10회에서 flow는 90/90 체인 반영 = 기기 반영, 이중 반영 0이에요. 같은 격자에서 단순 백오프 재시도는 6개 지점 60칸에서 이중 반영됐어요.
- **정직한 상태:** 이중 반영을 막는 힘은 주로 `guard.callTx`의 자리 정리(B1)에서 와요. flow가 "안 보냄"을 거짓으로 믿게 해도(격자 확인 M1) guard를 거치는 한 0칸이었고, guard를 우회하면(M2) 20칸이 이중 반영됐어요. 실제 devnet·Lace로는 안 돌렸어요.

### support: `doctor --bundle`

- 지원 요청용 진단 묶음을 만들어요. Node는 `CALL_GUARD_PASSWORD=... node support/cli.ts --journal <dir> [--indexer <url>] [--out file.json]`, 브라우저는 저장소의 `support/browser.ts`에 있는 `browserBundle()`이에요(꾸러미의 공개 진입점이 아니에요, 한계 29). 둘 다 같은 스키마(`call-guard-support/1`, `support/schema.json`)를 써요.
- 일지를 읽기 전용으로 열고 `EntryInfo`(새 비공개 상태 없음)만 담아요. 비밀번호는 길이 등급만 적어요.
- 시험(`test/logs/support-unit.txt`): 24개 검사, 두 생산자 모두 스키마 통과, 표식 4개로 찾은 평문 0건.
- `npx call-guard doctor --bundle --journal <dir>`로도 돌아요(아래 "명령 하나").
- **정직한 상태:** Lace 시험 페이지의 내보내기를 새 꼴로 바꿨지만 실제 브라우저로는 안 돌렸어요.

### audit: DApp 소스에서 확인할 곳 찾기

- `node audit/cli.ts <폴더> [--json] [--include-tests] [--notes]`는 소스를 읽기만 하고, DAPP-SCAN(12개 저장소)에서 손으로 찾은 패턴을 파일:줄로 알려 줘요. 규칙과 거짓 양성·음성 예는 [audit/RULES.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/audit/RULES.md)예요.
- 결과는 **확인할 곳**이지 취약점 판정이 아니에요. 줄 단위 정규식 점검이라 문맥을 몰라요. 네트워크 호출은 0건이에요.
- **정직한 상태:** DAPP-SCAN 밖 앱 3개(midnight-examples)에서 정밀도는 13.6%(조정 전), 조정 뒤 31.3%(15/48)예요. 조정 뒤 숫자는 그 앱들을 보며 맞춘 것이라 낙관적이에요. 조정 중 안 본 투표 예제에서는 5곳을 알렸고 맞은 것은 0곳이었어요(`test/logs/audit-outside-midnight-examples.txt`). `npx call-guard audit <폴더>`로도 돌아요.

### vault: 공식 Level 저장소를 감싸는 얇은 층

- `@proof-kit/call-guard/vault`의 `createVault({ name, accountId, password, networkId, indexerUri, signingKeyDelegate })`는 공식 `levelPrivateStateProvider`(6.0.0)를 감싼 `PrivateStateProvider`를 돌려줘요. 암호화·계정 분리·비밀번호 교체는 **Level 것 그대로**이고 새 암호는 없어요. vault를 빼도 같은 이름·계정·비밀번호의 맨 Level이 앱 상태를 다 읽어요.
- 더하는 것: 쓰기마다 메타 표시로 끊긴 쓰기를 다음 접근에서 풀기, `update(addr, id, fn)`(Web Locks 안에서 읽고-고치고-쓰기, 두 탭이 동시에 써도 안 잃음), 처음 열 때 소금 경주 막기, 키마다 세대·계보(백업 판정용), 망 기준점, `environment()`.
- **다른 망의 저장소는 붙이지 않아요.** 저장소에 망 id, 제네시스(0번 블록), 1번 블록을 함께 적고, 다르면 `open()`·`create()`와 모든 쓰기가 `VaultNetworkError`(`storedNetwork`, `currentNetwork`)를 던져요. 아무것도 안 지우고, 맨 `get()`은 읽기가 되고, 원래 망으로 돌아가면 그대로 열려요. 같은 망 id와 제네시스로 다시 만든 devnet도 1번 블록으로 갈라요. 이 칸이 없는 옛 저장소는 그대로 열리고 다음에 망을 읽을 때 채워요. 옛 망의 상태를 치우고 새 망에서 시작하려면 `archive()` 뒤 `rebaseNetwork()`예요.
- guard와는 `privateStateProvider: vault`, `scope: vault.scope`로 묶어요. 쓰는 법과 한계 전부: [vault/README.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/vault/README.md).
- 시험(실제 Chromium 1243, `test/logs/vault-*.txt`): V1 새로고침·탭 닫기·렌더러 크래시·브라우저 강제 종료 × 20 = **80/80** 상태·서명 키 같음. V2 두 탭 `update()` 50회씩 → **3/3회** 100 반영·세대 +100(감싸지 않은 대조군은 3회 모두 쓰기를 잃음: 7개, 18개, 14개, `test/logs/vault-browser-v2.txt`). 소금 경주 상태·서명 키 각 **0/10**(대조군 10/10). V3 프로필 파일 전체 표식 **0건**(대조군은 찾힘). V4 본체 브라우저 시험이 vault 위에서 8종 8/8, 전체 **14/14**. 망 바뀜 Q4 20/20, "망 검사 빼기" 변이 20/20 빨강(`test/logs/vault-q4.txt`).
- **정직한 상태:** 가짜 체인 + 실제 Chromium이에요. 실제 devnet에서는 시작 길 안에서 Node로만 돌렸고(합격 시험 2회차), 브라우저 + devnet과 Lace로는 안 돌렸어요. 제3자 앱에 끼우기(V5, bboard)는 아직이에요. 서명 키 멤버 셋(`signingKeyMeta` 등)은 VAULT3(`ac0ff11`)에서 더했어요. 서명 키가 든 백업의 내보내기·가져오기는 Node + memory-level의 진짜 vault 위에서만 시험했어요(`test/logs/portable-realvault.txt`).

### portable: 백업 내보내기·가져오기

- `@proof-kit/call-guard/portable`의 `exportBackup({ password, vault: fromVault(vault), journal, networkId, indexerUri })`가 `.cgbackup` 파일(글자)을 만들고, `inspectBackup(file, ctx)`이 키마다 판정만, `importBackup(file, ctx, choices?)`가 쓰기까지 해요. 안은 공식 `PrivateStateExport`, 겉은 `call-guard/seal` 봉투라 새 암호가 없어요. 대기 중인 호출의 일지 항목도 실려서 가져온 기기가 체인에 물어 마저 정해요.
- **Node 앱에 백업 붙이기.** 시작 길은 브라우저용이에요. Node에서는 저장소를 vault로 감싸고 이 둘을 불러요. `providers`, `networkId`, `indexerUri`, `storeFolder`, `storePassword`, `compiledContract`, `say`는 앱 것이에요.

```ts
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { Level } from 'level';
import { findDeployedContract } from '@midnightntwrk/midnight-js-contracts';
import { createCallGuard, FileJournalStore } from '@proof-kit/call-guard';
import { createVault, memoryLocks } from '@proof-kit/call-guard/vault';
import { BackupIncompleteError, exportBackup, fromVault, importBackup } from '@proof-kit/call-guard/portable';

const vault = await createVault({ // 쓰던 Level 폴더를 그대로 줘요. 이미 있던 상태도 백업에 들어가요
  name: 'my-dapp', accountId: providers.walletProvider.getCoinPublicKey(), password: () => storePassword, networkId, indexerUri,
  levelFactory: () => new Level(storeFolder), locks: memoryLocks(), signingKeys: 'include', // signingKeys: 계약 관리용 서명 키도 vault에 두고 백업에 넣어요
});
const journal = new FileJournalStore('./call-guard-journal', storePassword);
const guard = createCallGuard({ ...providers, privateStateProvider: vault }, { journal, indexerUri, scope: vault.scope });
await guard.reconcile();
const UNFINISHED = './restore-unfinished'; // 쓰다가 끊긴 복구의 백업 파일 사본(암호로 잠긴 그대로)이에요. 다 쓰면 지워요
const unfinished = () => readFile(UNFINISHED, 'utf8').catch(() => null), tellUnfinished = () => { say('지난번 복구가 끝나지 않았어요. 그 백업 파일의 비밀번호로 복구를 마저 끝내 주세요.'); return null; };
if (await unfinished() !== null) tellUnfinished(); // 화면에는 비밀번호 칸과 restore(UNFINISHED, 비밀번호)를 부르는 단추를 둬요

async function join(contractAddress: string, privateStateId: string) { // findDeployedContract를 바로 부르지 말고 이것으로 붙어요. 상태가 없는 기기에서 바로 부르면 새 관리 서명 키가 생겨서, 뒤에 복구해도 진짜 키가 안 돌아와요
  if (await unfinished() !== null) return tellUnfinished(); // 반만 복구된 채로 붙으면 새 관리 키가 생겨요
  try { await vault.open(contractAddress, privateStateId); }
  catch (e) { if ((e as { code?: string }).code !== 'CALL_GUARD_VAULT_STATE_MISSING') throw e; say('이 기기에는 비공개 상태가 없어요. 백업 파일이 있으면 먼저 복구해 주세요.'); return null; }
  return findDeployedContract({ ...providers, privateStateProvider: vault }, { contractAddress, privateStateId, compiledContract });
}
async function backup(file: string, password: string) { // password: 저장소 비밀번호와 다른, 파일을 여는 비밀번호
  try { await writeFile(file, (await exportBackup({ password, vault: fromVault(vault), journal, networkId, indexerUri, includeSigningKeys: true })).file); }
  catch (e) { if (e instanceof BackupIncompleteError) return say(e.message); throw e; } // 담을 것이 없거나 일부만 담기면 파일을 만들지 않아요. e.skipped에 빠진 것
}
async function restore(file: string, password: string) {
  const text = await readFile(file, 'utf8'), left = await unfinished();
  if (left !== null && left !== text) return tellUnfinished(); // 다른 파일을 섞지 않아요
  const keep = async () => { await writeFile(`${UNFINISHED}.tmp`, text, { flush: true }); await rename(`${UNFINISHED}.tmp`, UNFINISHED); };
  const report = await importBackup(text, { password, vault: fromVault(vault), guard, networkId, indexerUri, beforeWrite: keep });
  if (report.applied === 'all' || (report.applied === 'none' && left === null)) await rm(UNFINISHED, { force: true }); // 아무것도 안 바뀌었으면(none) 이번에 남긴 표시만 지워요
  say(`${report.rows.filter((r) => r.changed).length}개를 썼어요 (${report.applied}).`); // 0개면 바뀐 것이 없어요. 'partial'이면 같은 파일로 한 번 더
  for (const r of report.rows) if (!r.changed && r.verdict !== 'same') say(`안 바꾼 것: ${r.key ?? '이 파일'} (${r.verdict}). ${r.detail}`); // signing-key:로 시작하면 관리 서명 키
  if (report.missing) say(`이 파일은 만들 때부터 ${report.missing}개가 빠져 있었어요.`); // partial: true로 만든 파일
  for (const r of await guard.reconcile()) say(`${r.entry?.circuitId ?? r.key}: ${r.outcome}`); // 요청 도중에 만든 파일이면 그 요청이 어떻게 됐는지. 'pending'이면 나중에 다시 물어요
}
```

- 끊긴 복구의 비밀번호를 끝내 모르면 `restore-unfinished`를 지워야 붙기와 다른 파일 복구가 풀려요. 이 기기는 반만 복구된 상태이니, **다른 백업 파일이 손에 있을 때만** 지우고 바로 그 파일로 복구해요.
- **빈 파일과 일부만 든 파일은 만들지 않아요.** 담을 것이 하나도 없거나, 진행 중인 호출 때문에 빠지는 키가 있으면 `BackupIncompleteError`(`code: 'CALL_GUARD_BACKUP_INCOMPLETE'`, `skipped`)예요. 빠진 것을 사람에게 말하고 그래도 만들려면 `partial: true`를 주세요. 시작 길의 `makeBackup()`은 문장으로 말해요.
- `skipped`의 까닭: `busy`(확인 중인 요청. `reconcile()` 뒤 다시), `no-scope`(`scope` 없이 만든 guard의 요청이 열려 있음. 전과 같은 guard로 `reconcile()`을 한 번 한 뒤 다시), `unreadable`(풀 수 없는 값. 기다려도 안 풀려요), `outside-range`(실을 수 없는 값). 풀 수 없는 값 하나는 저만 빠지고 나머지는 `partial: true`로 담겨요.
- **이미 `scope` 없이 쓰던 앱**이 위 예시로 바꿀 때는 먼저 [계정 이전 절차](REFERENCE.md#계정-이전-절차)를 따라요. 열린 요청이 남은 채 바꾸면 그 요청은 `foreign`이 되어 같은 상태의 호출과 백업이 막혀요.
- 앱이 쓰는 계약이 정해져 있으면 `importBackup`에 `contracts: [주소, …]`도 주세요. 다른 계약의 줄은 쓰지 않아요.
- 복구 결과에서 쓴 것은 `changed`가 참인 줄뿐이에요. `applied: 'all'`은 "쓰기로 정한 것을 다 썼다"는 뜻이라, 쓸 것이 없을 때도 `'all'`이에요.
- **상태가 없는 기기에서는 먼저 복구하고 그다음에 붙어요.** 공식 `findDeployedContract`는 관리 서명 키가 없으면 새로 만들어 저장해요. 요청이 실패해도 그 키는 남고, 그 뒤 복구는 키가 갈라졌다고 보고(`diverged`) 바꾸지 않아요. 위 `join()`이 상태부터 확인해서 이것을 막아요. 사람이 "처음 참여"를 골랐을 때만 `await vault.create(주소, 이름, 첫 상태)`를 부른 뒤 붙어요.
- 이미 그렇게 됐다면 그 줄의 `seen`을 들고 다시 복구해요: `importBackup(글자, 앞과 같은 것, { [r.key]: { take: 'backup', seen: r.seen } })`.
- 판정은 키마다 10가지(`unreadable`·`foreign`·`busy`·`same`·`fresh`·`newer`·`older`·`diverged`·`unknown`·`carried`). 오래된 백업(`older`)·갈라진 상태(`diverged`)·알 수 없음(`unknown`)은 덮지 않고, 사람이 그때 본 값(`seen`)을 들고 고를 때만 써요. 쓰기는 비교 후 쓰기 하나뿐이라 그 사이 바뀐 키는 `race`로 남아요.
- 형식 문서: [docs/BACKUP-FORMAT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/BACKUP-FORMAT.md). 규칙 원본: `docs/product/CONTRACTS.md` 2·3절.
- **지갑 거절(S8)과 옮기기:** 거절된 호출, 옆으로 옮긴 호출(`<자리>.r.<id>`), 거절된 호출을 지나간 호출(`passedBy`·`passedRefused`)은 싣지 않아요. 두 번 착지를 지키는 것이 원래 기기 일지의 옆 항목이라서, 반만 옮기지 않고 분명히 거부해요: 내보내기는 그 키를 `busy`로 빼고, 그런 표시가 든 파일은 `unreadable`, 옆 항목이 있는 기기로 가져오면 그 키는 정해질 때까지 `busy`예요(BACKUP-FORMAT 5절). 거절됐다던 호출이 착지해 저장까지 끝난 표식은 내보내기를 막지 않고 싣지도 않아요. 표식이 있는 기기로 가져오면 `busy`이고, 사용자에게 알리고 `acknowledge()`하라고 말해요.
- 시험(`test/logs/portable-*.txt`): P1 판정표 **28/28**(`test/logs/portable-P1-verdicts.txt`, 줄마다 "바뀐 것 없음" 또는 "정확히 이 키만"). P3 오래된 백업 덮기 **20/20** 거부·상태 해시 불변. P4 가져오기 도중 끊기 같은 프로세스 **87곳**(가져오기 7종)과 실제 SIGKILL **15/15**에서 잃은 상태 **0**. P5 백업 파일·사건·오류에 표식 **0건**, 디스크 임시 파일 0. P6 이름 붙은 변이 **5/5**, 덤 **48/48**를 시험이 잡음(`test/logs/portable-P6-mutants.txt`). 진짜 vault 위 **17/17**(S8 넷 포함)(서명 키 포함, `test/logs/portable-realvault.txt`).
- **정직한 상태:** Node + memory-level에서만 돌렸어요(브라우저 가져오기·실제 망 없음). 프로필 복사로 같은 vault id가 두 곳에 있으면 `newer`·`older`가 틀릴 수 있어요(vault 한계 8). 기기 이동 모드는 없어요.

### lab: 손실 시험기

- `npx call-guard lab`(저장소에서는 `node lab/cli.ts lab`)이 대상(DApp 구현)을 장면 25개(1–26, 22는 별칭; [lab/README.md](../lab/README.md))에 돌려 "체인에 착지한 호출을 기기가 잃는지"를 격자로 보여 줘요. 결과는 `report.json`·`report.html`·`runs.jsonl`. `--runner kill`은 자식 프로세스 SIGKILL, `--runner tab`은 Chromium 탭 닫기, `all`은 셋 다예요. **설치한 꾸러미에서는 `fake`와 `kill`만 돌아요**(한계 29). `--subject-module 내파일`로 내 대상을 붙여요. 자세한 것: [lab/README.md](../lab/README.md).
- **정직한 상태:** 가짜 체인만이에요(devnet·testkit 실행기는 아직). `@tab` 실행기는 내장 대상 둘만 돌려요.
- 격자는 세 벌이고 숫자가 서로 달라요(격자가 달라서예요). 셋 다 출처와 잰 것을 [EVIDENCE의 "격자 숫자 셋"](EVIDENCE.md#격자-숫자-셋)에 적었어요. 390/390 같은 통과 수는 자기 명세 적합 시험이고, 비교 우위가 아니에요.

### ui: 화면에 무엇을 보일지

- `@proof-kit/call-guard/ui`는 화면의 글과 단추를 정해 주는 함수예요(`stepCall`·`callView`·`importView`·`deviceView`). 화면 라이브러리와 무관해요. React 예시는 저장소의 `ui/react/`에 있고 꾸러미에는 없어요.
- 화면마다 문장 하나와, 많아야 하나의 권하는 단추예요. 문장은 무슨 일이 있었나, 반영됐나, 지금 할 일을 말해요. 권하는 단추는 아무것도 잃지 않는 것이에요.
- 값을 잃을 수 있는 고르기(`resolve`·`discard`, 백업 값으로 바꾸기)는 앱 운영자에게만 보여요(`operatorOnly: true`). React 예시는 이것을 "자세히" 뒤에 두고, 무엇이 없어지는지 말한 뒤 두 번에 나눠 눌러요.
- 백업을 가져올 때 이 기기의 값이 더 새것이거나 서로 갈라졌으면 묻지 않고 기기 값을 둬요.
- **정직한 상태:** 가짜 체인 위의 데모 페이지를 실제 Chromium에서만 봤어요. 일반 사용자에게 보여 준 적은 없어요.

### 명령 하나: `npx call-guard`

```sh
CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer <url>]                    # 일지 읽기만, 항목마다 한 줄
CALL_GUARD_PASSWORD=... npx call-guard doctor --bundle --journal <dir> [--indexer <url>] [--out f.json]  # 지원 묶음(support)
npx call-guard audit <폴더> [--json] [--include-tests] [--notes]                                     # 소스 읽기만(audit)
npx call-guard lab [--runner fake|kill] [--runs N] [--out DIR]                                       # 손실 시험기(lab)
```

`audit`·`lab`은 부를 때만 불러와서 `doctor`는 그 코드를 읽지 않아요. 꾸러미 smoke(`node test/pack/smoke.mjs`)가 설치한 꾸러미로 네 명령과 진입점 9개(`./start` 포함)를 돌려요.
