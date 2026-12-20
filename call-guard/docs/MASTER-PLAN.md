# call-guard 단일 계획 (MASTER-PLAN)

작성: 조정자(Opus, 이 개발 스레드). 첫 판 2026-12-21 KST. 기준 커밋 `7133419`.
이 문서가 call-guard 남은 일의 **유일한 목록**이에요. 다른 문서(CRITERIA-V2-REVIEW, FABLE-4fbb9c4, FABLE-8229cb2, FAQ, FINAL-PLAN, WORK-TRACKS)는 근거이고, 번호와 순서는 여기 것을 따라요. 옛 번호는 7절 대응표에만 남겨요.

## 0. 규칙

1. **새 지시는 바로 끼어들지 않아요.** 6절 대기열에 한 줄로 넣고, 조정자가 Fable 판단을 받은 뒤 묶음에 붙여요. 진행 중인 갈래는 끝 기준까지 그대로 가요.
2. **파일 소유가 겹치지 않아요.** 남의 파일을 고쳐야 하면 고치지 않고 보고에 "누구 파일·어디·왜"를 적어요.
3. **`src/`는 두 주인으로 나눠요.** `src/journal/**`은 J, 나머지 `src/**`는 S. 둘 다 아닌 갈래는 `src/`를 고치지 않아요. 버그를 찾으면 재현만 S에게 넘겨요.
4. **`package.json`·`package-lock.json`·`.github/workflows/ci-call-guard.yml`은 조정자만 고쳐요**(W12 묶기 갈래가 뜨면 넘김). 갈래는 넣을 줄을 보고에 적어요.
5. **갈래는 각자 git worktree(`/home/user/wt/<갈래>`)에서 로컬 가지로 커밋하고 push하지 않아요.** 조정자가 `claude/project-thread-m2hx9r`로 합쳐 push해요. `git add <경로>`만, `git add -A` 금지.
6. **기존 시험 장치는 고치지 않아요:** `test/trials.ts`, `test/wallet-daemon.ts`, `test/rolling/`, `test/rolling.ts`, `test/vote.ts`, `test/logs/preview-*`(정정 문단 덧붙임만 D).
7. **Preview에는 D 단계 전까지 거래를 보내지 않아요.** 로컬 devnet은 갈래마다 다른 시험 지갑 씨앗을 써요.
8. **밖으로 나가는 일은 초안까지만**(npm 공개, #807·#810 댓글, 이슈, 공개 호스팅). 사용자 승인 뒤에만 보내요.
9. **합격선은 돌리기 전에 이 문서나 기준 문서에 적힌 숫자예요.** 결과를 보고 낮추지 않아요(R-2). 실제 환경 측정은 최종 tgz sha256으로만(R-1). 발견 먼저, 측정 나중(R-5).
10. **검토·채점은 Fable만 해요.** 만든 갈래끼리 서로 채점하지 않아요. Fable은 맥락 없이, 이전 점수를 못 본 채로 봐요.
11. **모델:** 실제 작업·설계는 Opus(정합성·`src/`는 effort xhigh), 반복 실행·가상 사용자·초벌 대조는 Sonnet·Haiku, 검토·판단은 Fable.
12. **끝나면 끝나요.** 갈래는 자기 끝 기준을 넘으면 멈추고 보고해요. 같은 측정을 결과가 뻔한데 다시 돌리지 않아요.

## 1. 순서 한눈에

```
A 정합성 0.1.1 (S, J, 문서 D) ──→ B 이음새 기능 (S) ──→ E2 Fable 코드 검토 ─┐
C 확장 묶음 (src 안 건드림, 지금부터 병렬) ─────────────────────────────────┤
                                                              판 고정(0.1.x tgz sha256)
                                                                            ↓
                                            D 측정 한 번 (D0 개발 관문 실행 → D1–D6)
                                                                            ↓
                                    E3 개발 종료 관문 → E5 제출 관문 → E6 문서·덱·영상
```

순서를 이렇게 둔 이유: A의 여덟 고침(I28–I35)은 모두 `settle`의 `ps.set` 둘레를 바꿔서 한 사람이 이어서 해야 해요(FABLE-8229cb2 4절). B도 같은 파일(`guard.ts`)을 건드려 A 뒤에 같은 주인이 해요. C는 공개 진입점만 import하므로 A·B와 겹치지 않아요. D는 판이 바뀌면 전부 다시 돌려야 해서 마지막에 한 번만 해요.

## 2. 묶음별 항목

표의 열: **소유**(고치는 파일), **의존**, **R/A/C/I**(5절 약어), **끝 기준**, **상태**(끝남 / 진행 / 대기 / 막힘 / 사용자).

### A. 정합성 0.1.1 (개발 종료 관문의 몸통)

| ID | 할 일 | 소유 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|---|
| A1 | I29: `decide.ts:50` `otherScope = e.scope !== scope`. 무표식 항목은 `scope` guard가 저장·삭제·`resolve`·`discard` 안 함(`foreign`). 안내 문구 2곳 | S 묶음 파일¹ | 없음 | R S · A 조정자 · C Fable | FABLE-4fbb9c4 W1 시험 목록의 I29 줄 전부 통과, 옛 기대값 2개 뒤집음 | 진행 |
| A2 | I28: `scopeNow` 옵션, `ps.set` 앞뒤 확인, `checkStoreScope`, 예제 저장소 계정 고정 | S | A1 | 같음 | W1 시험 (가)–(마) 통과 | 진행 |
| A3 | I30: `release` 오류는 결과를 덮지 않음, `GuardEvent.warning` | S | A2 | 같음 | 8229cb2 4절 I30 시험 | 진행 |
| A4 | I31: 저장됐고 일지 삭제만 실패 → **성공 반환 + `journal:'kept'`**(결정 D-1), `settleOrKeep` 고정 문장 삭제, `checkCleanupClaim` | S | A3 | 같음 | I31 시험, "kept라 했으면 일지에 그 id 있음" 런타임 검사 | 진행 |
| A5 | I33(가): `guard.ts:378` `.catch(() => null)` 삭제, 재조회 실패 = 그 항목 `offline` + 사건 1건 | S | A4 | 같음 | I33 시험 | 진행 |
| A6 | I32: `resolve`·`discard`에 **`seen` 필수**(결정 D-2), 결과에 `storedHash`, `StaleDecisionError`, `checkSeen` | S | A5 | 같음 | I32 시험(옛 id·같은 id 저장값 바뀜·seen 없음 거부), 시험 파일 `resolve(`/`discard(` 호출 고침 | 진행 |
| A7 | I34: `ps.set`·삭제 직전 `held()` 다시 봄. 최종 순서 held→scopeNow→set→I5→scopeNow→held→remove(try) | S | A6 | 같음 | I34 시험(`lost()`가 판정 뒤 참 → set 0, 삭제 0, `busy`) | 진행 |
| A8 | I35 + FAQ 6b: `wasNotSent(e)`와 `NotSentError` 한 설계로. 노드에 바이트가 간 오류는 `false` | S | A7 | 같음 | I35 시험, README 예제 분기와 맞음 | 진행 |
| A9 | 속성 모델·변이: 모델에 계정 전환(호출 중)·정리 실패·오래된 결정 추가, 3만 회, 변이 X22–X32 | S | A1–A8 | R S · C Fable | `npm test` 초록, 모델 3만 회 위반 0, 변이 전부 잡힘(이름 붙은 것 + 새 것), 0.1.1-rc1 | 진행 |
| A10 | 저장소 계약(옛 W7): "없음"과 "확인 실패"를 가름(I33 나), `file.ts` 해제 실패 토큰, IndexedDB `#id` 없음 처리, 새 `journal-contract.unit.ts` | J: `src/journal/**`, `test/journal*.unit.ts`, `test/idb.unit.ts` | 없음(A와 병렬, 시그니처 안 바뀜) | R J · A 조정자 · C Fable | 계약 시험 세 저장소 공통 통과, 확인 실패면 변경 0 | 진행 |
| A11 | 문서 정정(옛 W4 중 API와 무관한 것): INVARIANTS I28–I35 문장, I5·I9·I19·I22·I23·I27 고침, SUBMISSION 성공률 문장·27/27 과거 보고 표시, DESIGN 최대 잠김·`windowMs`·관문 칸, preview-RESULT 정정 문단, JOURNAL-FORMAT·DECISIONS의 무표식 줄 | D: 2절 A11 파일들 | 없음 | R D · C Fable | 8229cb2·4fbb9c4 W4 목록 줄마다 반영, 끝 grep 0건 | 진행 |
| A12 | README·README.en·ADOPT의 API 줄(`seen`, `journal:'kept'`, `wasNotSent`, `scopeNow`, 계정 이전 절차, "두 번 보내면 두 번 쌓임", 앱 올릴 때) | D | A9 | R D | W4 추가 목록 반영, 예제가 실제 API로 돌아감(pack smoke) | 대기 |
| A13 | Chromium 9–13(옛 W2): 계정 고정 `make(scope)`, `follow.ts` 음성 대조, 13번 오래된 결정 | BR: `test/browser/**` | A2, A6 | R BR(Opus) | 13/13, 단정은 계정별 값과 일지 수 | 대기 |
| A14 | devnet 투표 E2E 보강(옛 W3): `fetch-voting.sh mkdir -p`, 꾸러미 import 모드, `scope`, 두 번째 reconcile 빈 결과, 로그 머리에 커밋·sha256 | BR2: `test/browser-devnet/**`, `test/fetch-voting.sh`, `test/pack/build.mjs` | 장치는 지금, 실행은 D0 | R BR2(Opus) | 장치 커밋, 0.1.0 tgz로 A–E 사전 실행 1회 | 대기 |

¹ S 묶음 파일 = `src/**`(단 `src/journal/**` 제외), `test/settle.unit.ts`, `test/calltx.unit.ts`, `test/invariants.prop.ts`, `test/mutants.ts`, `test/journalable.unit.ts`, `test/hash.unit.ts`, `test/doctor.unit.ts`.

### B. 이음새 기능 (S가 A 바로 뒤에)

| ID | 할 일 | 소유 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|---|
| B1 | 자동 복구(FAQ 1): `callTx`가 남은 항목을 스스로 정리, `watch()` 자동 재확인, `reconcile({deadlineMs, signal})`로 시작 안 막힘 | S | A9 | R S · C FAQ 스레드, Fable | 새 불변 조건 없음 확인, 시험: 깜빡한 reconcile 뒤 callTx 성공, 20초 인덱서 지연에서 첫 화면 안 막힘 | 대기 |
| B2 | 호출 모양(FAQ 2·6a): `wrap(deployed)`, 회로 반환값 전달 | S | B1 | 같음 | 투표 DApp 예제가 `deployed.callTx.x()` 모양 그대로 감싸짐, 반환값 시험 | 대기 |
| B3 | 확장 쪽 요청 둘: `submitting` 단계 사건, `CallNotStoredError`에 풀리는 체인 시각 | S | B1 | R S · I C 갈래들 | 사건 순서 시험 | 대기 |
| B4 | 지갑 거절(F4, `Rejected`·`PermissionRejected`만, 기본 꺼짐) | S | **D6 Lace에서 승인 창이 어느 단계에 뜨는지 확인** | R S | Lace 기록으로 근거 | 사용자 |
| B5 | 값 범위 넓히기(`Map`·`Set`·`Date`·`undefined`) | S | C14 조사에서 실제 DApp이 걸릴 때만 | R S | 조사 결과에 따름 | 대기 |
| B6 | 일지 비밀번호 공급·바꾸기(F2) + S5 위협 모델 | S, D | B2 | R S | S5 기준 | 대기 |

### C. 확장 묶음 (`src/` 안 건드림, 공개 진입점만 import)

범위 근거는 FINAL-PLAN(비공개 상태 한살이: 기기에 있을 때·호출 중·옮길 때). 서명 키는 선택 옵션, 기본 안 넣음.

| ID | 할 일 | 소유 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|---|
| C1 | 전제 탐침(옛 W0): 인메모리+guard 새로고침, 공식 Level 저장소 Chromium 동작, bboard-ui 6.0.x 빌드, audit 대상 줄 목록 | P0: `docs/product/PROBE-W0.md`, `test/logs/probe-W0-*` | 없음 | R P0(Opus, 실행 Sonnet) | 네 질문에 로그로 답 | 진행 |
| C2 | 계약 고정(옛 W1): vault 레코드(세대·계보), 백업 형식, 가져오기 판정 10종, lab 장면 16개 이름, 화면 상태표 | P1: `docs/product/CONTRACTS.md` | 없음(C1 결과로 한 번 고침) | R P1(Opus) · C Fable 1회 | Fable 채택, 뒤 갈래가 이 문서만 보고 시작 | 진행 |
| C3 | audit 규칙(옛 W9a) | P2: `audit/**`, `test/audit.*`, `test/logs/audit-*` | 없음 | R P2(Opus 규칙, Sonnet 대조) | FINAL-PLAN A1·A2·A4 | 진행 |
| C4 | 명세 초안(옛 W11a): 판정표·가져오기 MUST/SHOULD, BACKUP-FORMAT 뼈대 | P3: `docs/spec/**` | C2 | R P3(Opus) | 조항 번호 | 대기 |
| C5 | vault(옛 W2) | `vault/**`, `test/vault.*` | C2 | R Opus | V1–V4 | 대기 |
| C6 | portable(옛 W3) | `portable/**`, `test/portable.*` | C2 | R Opus | P1, P3–P6 | 대기 |
| C7 | flow(옛 W4) | `flow/**`, `test/flow.*` | C2, **B2** | R Opus | F1–F4 | 대기 |
| C8 | lab 엔진·실행기(옛 W5) | `lab/engine/**`, `lab/runners/**`, `test/lab/**` | C2 | R Opus | L1, L2, L4 | 대기 |
| C9 | lab 보고서(옛 W6) | `lab/report/**` | C2 | R Sonnet | L6 | 대기 |
| C10 | ui 상태 기계(옛 W7) | `ui/core/**`, `test/ui/core.*` | C2 | R Opus | U1 | 대기 |
| C11 | ui React + 시연 화면(옛 W8) | `ui/react/**`, `playground/**` | C10, C5, C6 | R Sonnet·Opus | U2–U4 | 대기 |
| C12 | doctor 묶음(옛 W9b) | `support/**`, `test/support.*` | C2 | R Sonnet | A3 | 대기 |
| C13 | lab 대상 어댑터 다섯(일반 SDK, 직접 일지 C, 인메모리, call-guard, vault+guard+portable) | `lab/subjects/**` | C8, C5, C6, C7 | R Opus | 어댑터가 가짜 체인에서 16장면 1회씩 돎 | 대기 |
| C14 | DApp 상태 타입 조사(FAQ F1, 1시간) | P0 | 없음 | R P0 | DESIGN 6개 DApp의 비공개 상태 타입 표 → B5 판단 | 진행 |
| C15 | 두 번째 실제 DApp(M4, 누적형·코어 수정 0·맥락 없는 통합자) + 제3자 끼우기(옛 W13 bboard) | `test/thirdparty/**` | B2, 0.1.1 tgz | R Opus 새 맥락 | M4 조건(8229cb2 5절 조임) + V5 | 대기 |
| C16 | 문서 작은 것(FAQ F5·F6·F7 축소·F10·F11·6c·6d) | D | A12 | R D | FAQ 7절 4번 | 대기 |
| C17 | 묶기(옛 W12): exports·files·bin 하위 명령·CI 확장(옛 W6 추가: 계약 시험, 변이 X22–X32, 새 묶음 시험) | 조정자 → W12 | 각 갈래 `cli.ts` | R 조정자 | tgz 새 폴더 설치에서 진입점 전부 import, CI 초록 | 대기 |
| C18 | CI 첫 판(M5) | 조정자 | — | — | 5작업 초록(run 50659606630, 2cbf238) | **끝남** |
| C19 | Lace 준비(M6 준비): 시험 페이지, 점검표, 시험 지갑으로 9/9 | `test/lace/**`, `docs/LACE-CHECKLIST.md` | — | — | 커밋 7133419. Lace 실제 시험은 D6 | **끝남** |

### D. 측정 (판 고정 뒤 한 번)

판 고정 = A·B 끝 + E2 Fable 채택 + `npm pack` sha256 기록. 그 뒤 `src/`가 바뀌면 D 전체를 다시 돌려요(R-5).

| ID | 할 일 | 의존 | RACI | 끝 기준(합격선) | 상태 |
|---|---|---|---|---|---|
| D0 | 개발 종료 관문 실행: 같은 tgz로 Node·브라우저 복구 각 1회, devnet 투표 A–E 전체(A14 장치), 두 번째 reconcile 빈 결과, 남은 일지 0 | 판 고정 | R BR2 · A 조정자 | E3의 5-2·5-3 | 대기 |
| D1 | M1 Preview 40회 이상 + 끊김 없는 20회 (scope 넘김) | D0 | R Sonnet 실행 · Opus 해석 | CRITERIA-V2 4.1 M1 그대로 | 대기 |
| D2 | M2 브라우저: devnet 11/11 + Chromium·Preview 실제 탭 종료 12회 이상 | D0 | R BR | M2 그대로 | 대기 |
| D3 | M3 = lab 격자: 2앱 × 3구현 × 4상황 24칸, 갈리는 칸 양쪽 10회 이상, C 틀린 칸 ≥2·각 ≥80% | D0, C13 | R Sonnet 반복 · Opus | M3 + 8229cb2 5절. **뒤집는 조건 2·중단선에 걸리면 통과 수와 상관없이 사용자 카드** | 대기 |
| D4 | 가상 사용자: C-U3 2명(한 명은 scope 두 계정) + 옛 W14 | D0, A12 | R Sonnet 새 맥락 | 도움 0, 막힘 0 | 대기 |
| D5 | S4 덧붙는 시간 | D1, D2 | R Sonnet | S4 | 대기 |
| D6 | Lace 실제 시험(사용자 30–45분, 점검표) | 판 고정 권장, 사전 시험은 끝남 | R **사용자** · C 조정자 | LACE-CHECKLIST 1–5, 첫 확인은 "지갑 거절 뒤 TTL 동안 잠김" | 사용자 |

### E. 검토와 관문

| ID | 할 일 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|
| E1 | 2단 기준 문서 `docs/COMPLETION-CRITERIA-V2.md`(옛 W5): 1단 = Astra 5-1–5-4 + 5-5(I30–I35), 2단 = 필수 30(M1·M3·M4 조임) + 확장 묶음 ①③④ 끝 기준. 주장 범위 규칙. CRITERIA-V2의 "안쪽은 낮지 않다" 정정. `CODEX-ASTRA-TRIAGE-2.md` | D | R D · C Fable | 합격선 숫자가 D 전에 적힘 | 진행 |
| E2 | Fable 코드 검토 0.1.1(A·B 묶음) | B2 | R Fable · A 조정자 | 필수 0 | 대기 |
| E3 | 개발 종료 관문 판정 | E2, D0 | R Fable(독립) | 5-1–5-5 통과 → "#807 참고 구현과 시험" 주장 가능 | 대기 |
| E4 | 확장 묶음 Fable 검토(C2 계약 1회, 묶음 끝 1회씩) | 각 묶음 | R Fable | 묶음별 필수 0 | 대기 |
| E5 | 제출 관문 판정 | D1–D6, E4 | R Fable(독립 채점) | 필수 통과 수 보고, 미통과는 그대로 미통과 | 대기 |
| E6 | 문서·덱·영상(옛 W15, 덱 초안 15장 재작성) | E5 숫자 | R Opus 글 · Sonnet 숫자 대조 · Fable 검토 | 숫자마다 로그 경로, 쓰지 않을 표현 0건 | 대기 |

## 3. 결정 기록 (조정자가 정함, 되돌릴 수 있음)

- **D-1** 저장은 됐고 일지 삭제만 실패하면 성공 반환 + `journal:'kept'`(지금은 `CallNotStoredError('offline')`). 이유: 저장된 호출을 "저장 안 됨"이라 부르면 앱이 다시 보내게 유도해요. 공개 전이라 영향받는 사용자 0. (Fable 8229cb2 7절 권고)
- **D-2** `resolve`·`discard`에 `seen` 필수. 이유: 오래된 확인창이 후속 거래를 덮는 경로(1-4)를 막는 유일한 방법. 시험 71줄 고침은 S가 함.
- **D-3** 제출 관문에 확장 묶음 중 ①vault ③portable(내보내기·가져오기) ④lab을 넣고, ②flow ⑤ui ⑥audit은 가점·자르는 순서 대상으로 둬요. 이유: FINAL-PLAN이 ①③④를 "자르면 1차안 크기로 돌아감"으로 지정했고, 사용자 요구가 "범위가 작다"였어요.
- **D-4** `src/`를 S와 J 두 주인으로 나눔. 이유: Fable이 W7(저장소 계약)을 W1과 병렬 가능으로 판정, 파일이 안 겹침.
- **D-5** 갈래는 push하지 않고 조정자가 합쳐 push. 이유: 같은 가지에 여러 갈래가 동시에 push하면 거절·덮어쓰기가 생겨요.

## 4. 지금 도는 갈래 (첫 물결)

| 갈래 | 맡은 ID | 모델 | worktree |
|---|---|---|---|
| S | A1–A9 | Opus, effort xhigh | `/home/user/wt/s` |
| J | A10 | Opus, effort xhigh | `/home/user/wt/j` |
| D | A11, E1 | Opus | `/home/user/wt/d` |
| P0 | C1, C14 | Opus(실행은 내부에서 가볍게) | `/home/user/wt/p0` |
| P1 | C2 | Opus | `/home/user/wt/p1` |
| P2 | C3 | Opus | `/home/user/wt/p2` |

둘째 물결(C2 Fable 채택 뒤): C4, C5, C6, C8, C9, C10, C12. A9 뒤: A12, A13, A14 장치, B1→B2→B3.

## 5. RACI 약어와 사람·스레드

- **조정자**(이 스레드, Opus): 모든 항목의 A(책임). 합치기·push·이 문서·`package.json`·CI.
- **S / J / D / P0–P3 / BR / BR2**: 4절 갈래. 자기 줄의 R.
- **Fable**: 검토·채점만(C 또는 E 줄의 R). 고치지 않아요.
- **감시 스레드**(GPT 커밋 10분 확인): I. 새 GPT 커밋의 Fable 판단 문서를 6절 대기열에 넣어요.
- **적대적 FAQ 스레드**: B 줄의 C.
- **사용자**: D6 Lace, S1 사람 시험, 밖으로 나가는 일 승인, 뒤집는 조건·중단선 카드.

## 6. 대기열 (새 지시는 여기로)

| 받은 때 | 무엇 | 출처 | 처리 |
|---|---|---|---|
| 12/21 | Midnight 변경 점검 `MIDNIGHT-CHANGES.md`·`MIDNIGHT-ECOSYSTEM.md`(Preview 11/7 재시작 → 백업에 망 식별자 검사, 지갑 SDK `classifySubmissionFailure`, midnight-js 6.0.0 fallible 실패 때 상태 반환) | /mnt/project-files/call-guard-product-2026-12-21/ | C2 계약(P1)에 망 식별자 반영 지시함. 나머지는 Fable 판단 뒤 C7·B 줄에 붙임 |
| — | 감시 스레드의 다음 GPT 커밋 판단 | /mnt/project-files/krkrk-watch/ | 도착하면 한 줄 추가 |

## 7. 옛 번호 대응표

| 옛 번호 (출처) | 새 ID |
|---|---|
| M1 (CRITERIA-V2) | D1 |
| M2 | D2 (가)는 D0와 같이 |
| M3 | D3 (+ C13) |
| M4 | C15 |
| M5 | C18 끝남 |
| M6 | C19 준비 끝남, D6 실제 시험 |
| C-U1 / C-U3 / C-H2 / C-O1 | D0 / D4 / E6 / E5 직전 |
| S1–S5 (가점) | S1 사용자, S2 E5 뒤 승인, S3 C11, S4 D5, S5 B6 |
| W1 (FABLE-4fbb9c4 + 8229cb2) | A1–A9 |
| W2 | A13 |
| W3 | A14, D0 |
| W4 | A11, A12 |
| W5 | E1 |
| W6 | C18, C17 |
| W7 (8229cb2) | A10 |
| FAQ 1 자동 복구 | B1 |
| FAQ 2 호출 모양(6a·6b) | B2, A8 |
| FAQ 3 F1 | C14 → B5 |
| FAQ 4 문서·작은 것 | C16 |
| FAQ 5 F4 지갑 거절 | B4 |
| FAQ 6 F2 비밀번호 | B6 |
| FINAL-PLAN W0 / W1 / W9a / W11a | C1 / C2 / C3 / C4 |
| FINAL-PLAN W2 / W3 / W4 | C5 / C6 / C7 |
| FINAL-PLAN W5 / W6 / W7 / W8 | C8 / C9 / C10 / C11 |
| FINAL-PLAN W9b / W10 / W11b | C12 / C13·D3 / E6 직전(대응표 초안) |
| FINAL-PLAN W12 / W13 / W14 / W15 | C17 / C15 / D4 / E6 |
| WORK-TRACKS T1–T13 (1판) | 끝남(0.1.0 27/27), 이 문서로 대체 |
