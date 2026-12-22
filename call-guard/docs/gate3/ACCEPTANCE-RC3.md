# 0.1.1-rc3 독립 합격 시험 (ACCEPT, 2026-12-22)

고친 코드를 쓰지 않은 쪽이 돌렸어요. 제품 코드는 고치지 않았어요. 대상은 `3fb37f2`를 한 번 묶은 꾸러미예요.

**결론: 불합격이에요.** A2와 A3은 통과했어요. A1, A4, A5는 적힌 그대로는 못 넘어요. 가장 무거운 것은 시작 길에서 조용히 두 번 착지하는 일이에요(F1).

- 뒤 꾸러미: `proof-kit-call-guard-0.1.1-rc3.tgz`, sha256 `84fc1f544ac3300d2083b1a0528dbfb6511ed4da52a5f61ab44fbcb8eeeac89d` (사본 `/mnt/project-files/call-guard-gate3-seals/accept/`)
- 앞 꾸러미: rc2, sha256 `1cbcee7ef4cefb204bc20f474e0a3a5916a4a74769ecb8b6309292b1a20dd182` (고정본과 같음)
- 원시 기록: [accept-rc3/](accept-rc3/)

## 실패 먼저

| # | 무엇 | 잰 것 | 문서에 적혀 있나 |
|---|---|---|---|
| F1 | **거절 뒤 착지한 호출을 `watch()`나 `reconcile()`이 먼저 정리하면, 사람이 다시 누를 때 한 번 더 보내요.** 거절 기록이 정리와 함께 사라져서 다음 `callTx`가 물을 것이 없어요. 시작 길은 `watch`가 늘 켜져 있고 문구는 "들어갔으면 두 번 보내지 않아요"예요. START.md 예시에는 `onChange`가 없어서 사람은 아무 말도 못 들어요 | 시작 길: 3초 뒤 다시 누름 20/20 체인 2 / 저장 2(0초 뒤는 10/10 체인 1). 실제 devnet(`reconcile` 뒤 다시 누름) 3/3 체인 +2 / 기기 +2. 상태는 안 잃지만 의도 하나가 두 번 들어가요 | 아니요. START.md "지키는 것" 7번과 어긋나요 |
| F2 | **거절됐다는 거래가 아직 mempool에 있을 때 바로 다시 누르면 둘 다 착지해요** | 실제 devnet 5/5 체인 +2 / 기기 +1. 둘째 호출은 "성공"이라고 답하고, 다음 `reconcile`이 `conflict`(`double-landing`)로 알려요 | README 한계 24. 블록에 들어가기까지 15~20초 내내 열린 창이에요 |
| F3 | **이미 체인에 있는 거래에 `wasNotSent=true`** | 가짜 체인 d1 40/40, s4-retrying-submitter 20/20. A1의 "착지했는데 wasNotSent=true 0"을 글자 그대로 어겨요 | 일부러 그렇게 정함(S8) |
| F4 | **`fastDrop: true`면 착지한 상태를 잃어요.** 같은 바이트를 다시 내는 submitter에 실제 노드가 `1010 … Custom error: 244`로 답하면, 체인을 안 보고 항목을 지워요 | 실제 devnet 3/3 체인 +1 / 기기 0, `NotSentError`. `fastDrop: false`는 3/3 저장 | `src/guard.ts:336` 주석에만. 기본값은 꺼짐 |
| F5 | **README 설치 줄이 또 틀려요.** 제목은 rc3인데 설치 줄은 `…-0.1.1-rc2.tgz`라 파일이 없어요 | README.md 50–51행, README.en.md 51–52행. `package-lock.json`은 아직 rc1 | - |
| F6 | **`npm run test:lab`이 깨끗한 사본에서 exit 2예요.** 시험 줄은 통과하고 끝의 `tsc -p lab/tsconfig.json`이 실패해요(`lab/subjects/t3/cg.ts`, `lab/t3/devnet.ts`: 저장소에 없는 꾸러미 폴더, `ws` 타입) | 1/1, CI(`ci-call-guard.yml` 91행)도 같은 명령이에요 | 아니요 |
| F7 | **IndexedDB가 비거나 `salt`가 지워져도 `kept`라고 답하고 상태를 잃어요** | `s5-idb-faults` 2가지, 앞뒤 같음 | - |
| F8 | **주장 범위 안의 다른 출처 장면 H13에서 잃어요**(새로고침 뒤 앱이 비공개 상태에 새 값을 덮어씀) | 10/10. call-guard를 직접 붙인 대상도 10/10 | T3-RESULT에 있음. A4의 "주장 범위 틀림 0"은 못 넘어요 |
| F9 | **다른 망에서 만든 저장소에 `join()`이 붙고, 호출이 체인에 들어간 뒤 저장을 못 해요.** 권고는 `offline`("연결이 돌아오면 저절로")인데 저절로 풀리지 않아요 | 가짜 체인 1회. 같은 계약 주소가 두 망에 있어야 해서 드물어요 | 아니요 |

## 스크립트의 기대가 낡은 것 (통과로 세지 않았어요)

| 스크립트 | 출력 | 왜 낡았나 | 체인 / 저장 |
|---|---|---|---|
| `d1-rejected-after-relay` 셋째 경우(`type` 없음) | 20/20 `TypeError`로 멈춤 | 이제 던지지 않고 저장된 값을 돌려줘요. 스크립트는 오류를 기대해요. 뒤의 flow 부분은 못 돌아서 P2로 대신했어요 | P2: 6/6에서 1 / 1 |
| `d1` 첫·둘째 경우 | "ok" | 기기와 체인만 견주고 의도 수는 안 봐요. **ok지만 두 번 착지예요(F1)** | 2 / 2 |
| `s4-retrying-submitter` | 20/20 BROKEN "first private state lost" | 잃는다는 문장은 이제 틀려요. 두 번 착지와 `wasNotSent=true`는 맞아서 **여전히 실패예요** | 2 / 2 |
| `s4-refusal-shapes` 2줄 | "DOUBLE SEND" | 조용하지는 않아요. `conflict`(`double-landing`)로 알려요. 두 번 착지는 맞아요(F2) | 2 / 1 |
| `core/f1-wallet-reject`, `around/f2-wallet-reject-at-submit` | BROKEN (rc2는 통과) | `type` 없는 `{ code: 'Rejected' }`는 이제 거절로 안 읽어요(한계 26). 약 721초 잠겨요. 정말 안 보낸 경우에는 불편이 늘어요 | 1 / 1 |

## 표

### A1 거절

| 항목 | 앞(rc2) | 뒤(rc3) | 판정 |
|---|---|---|---|
| d1 거절 뒤 착지, 20회 | 60/60 두 번 보냄, 체인 2 / 저장 1 | 위 표. 항목은 남고 상태는 안 잃음 | **불합격**(F1, F3) |
| s4-retrying-submitter, 20회 | 20/20 체인 2 / 저장 1 | 20/20 체인 2 / 저장 2 | **불합격**(F1, F3) |
| devnet 거절 뒤 바로 다음 호출(지갑이 블록까지 기다림) | 2/2 체인 +2 / 기기 +1 | 5/5 체인 +1 / 기기 +1 | 고침 |
| devnet 같은 장면, mempool에 있을 때 | 1/1 체인 +2 / 기기 +1, 조용함 | 5/5 체인 +2 / 기기 +1, `conflict` | **불합격**(F2) |
| devnet `reconcile` 뒤 다시 누름 | 안 잼 | 3/3 체인 +2 / 기기 +2 | **불합격**(F1) |
| d2-shapes | 2가지 모양 분실 | 모두 저장 | 고침 |
| d3 `fastDrop` 전송 오류 글자 | 3가지 분실 | 저장 | 고침(실제 1010은 F4) |
| d4 거절 + 삭제 실패 | 잠김 | 다음 호출 됨 | 고침 |

### I47 같은 바이트 다시 보내기 (실제 노드에서 처음 잼)

| 장면 | 결과 | 판정 |
|---|---|---|
| 노드에 닿기 전에 죽임 → 새 프로세스 `reconcile` 1번 | 끊김부터 저장까지 21.9, 17.4, 18.6초(지갑), 16.6초(RPC 직접). 4/4 체인 +1 / 기기 +1 | 통과 |
| mempool에 있을 때 다시 냄 | 노드 답은 `1013: Transaction Already Imported`. 16.6~17.7초 뒤 저장. 5/5 체인 +1 / 기기 +1 | 통과 |
| 블록에 들어간 뒤 다시 냄(인덱서만 늦음) | 노드 답은 `1010: Invalid Transaction: Custom error: 244`. `pending`으로 읽고 지우지 않음, 인덱서가 보이면 저장. 2/2 체인 +1 / 기기 +1 | 통과 |

그래서 중복 제출에 노드가 1010을 주는 것은 **블록에 들어간 뒤**예요. ACCEPT-S8의 "실제 노드에서 안 잼"은 이 표로 채워요. devnet 전체에서 시드 01만 썼고 오류 196은 안 나왔어요.

### A2 flow (20회씩)

| 스크립트 | 앞 | 뒤 | 판정 |
|---|---|---|---|
| 가 s1-foreign-dropped-resend | 20/20 BROKEN | 20/20 HELD, 다시 보냄 0 | 고침 |
| 나 s1-shared-store-two-resumes | 20/20 BROKEN, 노드 2 | 20/20 HELD, 노드 1 | 고침 |
| 다 s2-false-done (두 가지) | 40/40 BROKEN | 40/40 HELD, 노드 2 / 표 2 | 고침 |

### A3 시험

| 항목 | 결과 | 판정 |
|---|---|---|
| 실제 ledger `inspect` 시험 | `npm test` 안에 있음(`test/calltx.unit.ts` 1215–1244행) | 통과 |
| 손 변이 | 5/5 잡힘(H1 H8 H5b H6 H9). `hand-mutants.mjs`가 찍는 이유 줄은 믿을 수 없어서 실패한 단언을 따로 확인했어요 | 통과 |
| flow 변이 | 29/29. 가 F1 F2 F6 F7 F9, 나 F10–F16, 다 F1 F2 F3 F8 | 통과 |

### A4 시작 길

| 항목 | 결과 | 판정 |
|---|---|---|
| START.md 20줄 이하 | 코드 19줄. 문서 전체는 83줄 | 코드 기준 통과 |
| 고를 옵션 0 | 필수 3개(`providers`, `name`, `indexerUri`). `onChange`, `lang`은 빼도 됨 | 통과. 다만 `onChange`를 빼면 F1이 조용해요 |
| 설치 줄 = 판 번호 | 틀림(F5) | **불합격** |
| 결과마다 기본 권고 하나 | API: 아홉 결과와 `callTx` 오류 클래스 11개에 코드가 있음(코드 21개, 두 언어) | API는 통과, 빠진 것은 아래 |
| README 표 | 시작 길 권고 코드 표가 없음. 결과표의 `conflict`, `undecidable`, `foreign`, `unreadable`은 여전히 사람이 고름 | **불합격** |
| a4-two-vaults 20회 | 앞 20/20 분실 → 뒤 0/20(세 잣대 모두) | 고침 |
| lab 격자, 기본 권고만 따르는 사용자, 146칸 × 10회 | 주장 범위 108칸 틀림 0. **막힘 1회**(`S4.refresh.reopen` 1/10). 범위 밖 38칸은 모두 `*.backup-import`이고 380/380 분실 표시(시작 길에 백업 없음) | 틀림 0은 통과, 막힘은 아래 |
| 다른 출처 12장면 × 10회 | 주장 범위 10장면 중 H13 틀림(F8). 범위 밖 CS4, BS4도 틀림 | **불합격** |

**권고가 없거나 맞지 않는 결과:**
- `startCallGuard()` 자체가 던질 때는 권고가 없어요: 지갑이 잠김, 기기 비밀이 바뀜(`PrivateStateDecryptionError`).
- `join()`의 `VaultStateMismatchError`, `VaultRaceError`, `VaultOfflineError`, `VaultConfigError`, `VaultSigningKeysOffError`, 틀린 계약 주소는 모두 `join-failed`("잠시 뒤 다시") 하나로 뭉쳐요. 설정 오류와 틀린 주소는 다시 해도 안 풀려요.
- 다른 망의 저장소에 붙은 뒤의 호출은 `offline`이에요(F9).

**막힘 1회:** 다시 연 세션이 계속 `busy`라고 답했어요. 같은 네 칸을 다시 돌리니 막힘은 0/40이고, 긴 `busy`는 6/40이었어요. 다시 연 세션의 `watch`를 끄면 긴 `busy`가 0/80, 처음(끊긴) 세션의 것만 끄면 10/80이에요. 그래서 원인은 **다시 연 세션 자신의 `watch`가 앱의 `recover()`와 겹치는 것**이에요. 쥐고 있는 까닭은 못 밝혔어요. lab은 가짜 시계가 빨리 가서 실제보다 길게 보일 수 있고, 따로 잰 P6에서는 120번 중 0~1번만 `busy`였어요.

어댑터는 `lab/subjects/start-default.ts`(시험 코드)예요. `watch`를 60초 간격으로 늦췄기 때문에 F1은 이 격자에 안 나와요. 격자 초록을 F1의 반증으로 읽으면 안 돼요.

### A5 나머지 묶음

| 항목 | 결과 | 판정 |
|---|---|---|
| `npm test` | exit 0, ok 469, not ok 0 | 통과 |
| `FC_RUNS=30000 node test/invariants.prop.ts` | exit 0, 위반 0 | 통과 |
| `test:lab` | exit 2 | **불합격**(F6) |
| `test:portable`, `test:browser`(14), `test:browser-plaintext`, `test:vault-browser`(14/14), `test:upgrade`, `test:twoproc`, 꾸러미 smoke | 모두 exit 0 | 통과 |
| `test/mutants.ts`, `test:ui-react` | 다른 갈래가 돌림 | **따로 제출** |
| E2E 1 `f1-flow-noentry` | 앞뒤 PASS | 통과 |
| E2E 2 `f5-flow-false-done` | 앞뒤 PASS | 통과 |
| E2E 3 `f1-carried-replay` | 앞뒤 PASS | 통과 |
| E2E 4 지갑 거절 두 스크립트 | PASS → BROKEN | 원래 스크립트 기준 **불합격**(기대가 낡음, 위) |
| E2E 5 `f2-folder-deleted-kept` | PASS(`journal=unknown`). 착지한 상태는 여전히 잃음(체인 1 / 기기 없음) | 문구만 고침 |
| E2E 6 devnet 다시 만들기 | 안 돌림 | devnet을 초기화하면 안 돼서 |

### REPORT §1·§2

| 항목 | 앞 | 뒤 | 판정 |
|---|---|---|---|
| §1 거절이면 묻지 않고 지움 | 두 번 + 분실 | 지우지 않음. 두 번 착지는 남음 | **일부만 고침**(F1, F2) |
| 가, 나, 다 | 깨짐 | HELD | 고침 |
| 라 갈라진 백업이 되돌림 | 2가지 되돌림 | HELD | 고침 |
| 마 열 수 없는 항목에 `kept` | 4가지 거짓 `kept` | `unknown`. 상태는 여전히 잃음 | 파일 일지는 문구 고침, IndexedDB는 안 고침(F7) |
| 바 vault 둘 | 20/20 분실 | 0/20 | 고침 |
| 사 가져오기 중 죽임 | 2곳 복구 안 됨 | 모두 복구 | 고침 |
| 아 블록 1 없음 | 영영 `offline` | 저장, 다음 호출 됨 | 고침. 블록 1이 서로 다른 인덱서를 오가면 여전히 `foreign`에서 못 나옴 |

### "그대로 남은 것"

| 항목 | 앞 | 뒤 | 판정 |
|---|---|---|---|
| 초 단위 TTL | 두 번 | PASS | 고침 |
| IndexedDB 지워진 뒤 재시도(실제 Chromium) | "다시 해도 괜찮아요" 반복 | "확인 중"(`pending-call`), 새로 고치면 됨 | 고침. 새로 고칠 때까지는 잠김 |
| audit example-bboard 오탐 | 있음 | 있음 | 안 고침(RULES.md 156행은 실제 예로 듦) |
| 비밀번호 NFC/NFD | 다름 | 다름 | 안 고침 |
| 오류 경로의 비밀 열쇠 이름 | 샘 | 샘 | 안 고침 |
| 봉투 `kdf`, `it` | 안 봄 | 안 봄 | 안 고침 |
| 오류 `name`이 `'Error'` | 전부 | `CallNotStoredError`, `PendingCallError`는 그대로, `WalletRefusedError`는 이름 있음 | 거의 안 고침 |
| 갓 보낸 `pending`의 `retryAfterMs` 약 12분 | 약 720초 | 720초 | 안 고침 |

### §3

| 항목 | 뒤 | 판정 |
|---|---|---|
| 손 변이 5개 | 5/5 잡힘 | 고침 |
| 변이 X10의 선언 안 된 `key` | 그대로(`TS2304: Cannot find name 'key'`) | 안 고침 |
| audit A-silent-fresh | 20개 중 4개 잡음. 선언과 읽기가 다른 줄인 `s ??= fresh()`도 놓침. RULES.md는 `v ??= 새것`을 잡는다고 적음 | 안 고침 |
| flow 변이 없음 | 29개 | 고침 |

### §4 문서

| 항목 | 뒤 | 판정 |
|---|---|---|
| 제목과 설치 줄 | 제목만 rc3 | **안 고침**(F5) |
| "39칸 중 38칸" 숫자 셋 | 격자 이름과 함께 셋을 나란히 적음 | 고침 |
| README의 변이, `npm test`, portable 숫자 | 88/88, 469, 28/28로 바뀜 | 고침(변이 숫자는 여기서 확인 안 함) |
| DESIGN.md의 숫자 | 21/21, 325줄 그대로 | 안 고침 |
| SUBMISSION의 "CI가 안 돌림" | 44, 94행 그대로 | 안 고침 |
| 설치본 `lab --runner tab` | 빌드 실패(없는 파일, `events`) | 안 고침. README에 한계로 안 적힘 |
| 설치본 `lab --bench` | `BENCH.md`가 없어 실패 | 안 고침 |
| `browserBundle()` | 공개 경로 없음 | 안 고침 |
| lab README의 `--subject-module lab/subjects/…` | 꾸러미에 없는 경로. 내 파일을 주면 됨 | 안 고침 |
| 꾸러미에 없는 README 경로 | 검토 때 72곳, 지금 README.md에서 88곳. 새로 깨진 링크 `docs/gate3/ACCEPT-S8.md`(README 370행, en 246행) | 안 고침. README 584행이 `test/`는 꾸러미에 없다고 적음 |
| "공식 안내가 복구는 수동" | "언급이 없어요"로 바꿈(456행) | 고침 |

## 안 돌린 것

- devnet 다시 만들기(E2E 6): 초기화 금지.
- `test/mutants.ts`, `test:ui-react`: 다른 갈래가 따로 내요.
- 실제 Lace와 DApp 연결기, Preview: 거절 오류는 시험용 감싸개가 만들었어요. 실제 지갑이 전달 뒤 "거절"이라고 답하는지는 여전히 몰라요.
- 시작 길을 실제 브라우저와 devnet에서 처음부터 끝까지: F1의 시작 길 수치는 가짜 체인이고, devnet 수치는 guard를 직접 쓴 것이에요.
- lab `@kill`, `@tab` 방식의 시작 길 격자: `@block`만 돌렸어요.
- `p-doctor.mjs`는 앞뒤 모두 exit 1이에요. 까닭은 안 봤어요.

## 명령

스크립트는 원본을 복사해 새 폴더에 설치한 꾸러미로 돌렸고, 사본에서 바꾼 것은 경로와 브라우저 실행 파일 위치뿐이에요. `f6`의 `web/`은 원본 폴더에 없어서 2026-12-22 검토의 `rerun/web`을 썼어요.

```
npm pack && npm install <tgz>                       # 새 폴더, 앞·뒤 하나씩
accept-rc3/review/run20.sh                          # A1, A2 20회
accept-rc3/devnet/a1.sh after 1 send-reject now     # 방식: send-reject | race, 간격: now | rec
accept-rc3/devnet/i47.sh cut-before raw 1           # 방식: cut-before | cut-raw
node accept-rc3/probes/p1-start-refused-watch.mjs   # F1 (꾸러미를 깐 폴더에서)
node lab/cli.ts lab --bench --subject-module lab/subjects/start-default.ts --subjects start-default --runs 10 --out DIR
node lab/t3/sources.ts --subject-module lab/subjects/start-default.ts --subjects start-default,start-new,call-guard --runs 10 --out DIR
FC_RUNS=30000 node test/invariants.prop.ts
```
