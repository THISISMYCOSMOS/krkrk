# call-guard 단일 계획 (MASTER-PLAN)

**판 고정 2026-12-21 23:47 UTC:** 0.1.1-rc2 tgz `1cbcee7ef4cefb204bc20f474e0a3a5916a4a74769ecb8b6309292b1a20dd182`(docs/gate3/SEALS.md). 이 판의 T3는 **FAIL**이었어요(나은 칸 0, `docs/gate3/T3-RESULT.md`).

**지금(2026-12-23):** 0.1.1-rc3 후보(`70ac09b`)는 판 고정 전이고, 독립 합격 시험 2회차에서 표 전체는 통과하지 못했어요(`docs/gate3/ACCEPTANCE-RC3-R2.md`: 답 없는 제출 N1, H13, E2E 일부). N1은 그 뒤 R5에서 고쳤고(I49) 고친 쪽만 확인했어요(독립 회차 아님). T1은 480회를 채웠고 통과예요. 기준 5판(`docs/gate3/CRITERIA-V5-PROPOSAL.md`)의 T3는 아직 안 쟀어요. T3에 쓸 줄은 2026-12-23에 사용자가 정했어요: (라) 사람 개입은 예외 없이 엄하게, (마) 시간 여유 6초, (바) 없음(그 문서 머리). 1절의 순서와 4절 "지금 도는 갈래"는 12-21 때의 기록이에요.

**사용자가 2026-12-23에 정한 것 둘(이 문서의 옛 글보다 앞서요):**
1. **두 번 보냄을 상태 분실과 같은 무게로 봐요.** 판 고정 전 마지막 제품 변경(R7)으로 시작 길이 새로 고친 뒤의 같은 요청을 한 번 멈추고 알려요(I50, [INVARIANTS.md](INVARIANTS.md)). 지금부터 결과 표에는 "잃음" 옆에 "두 번 착지"를 따로 적어요(기준 문서 두 곳의 2026-12-23 메모). 합격선은 그대로예요.
2. **주장의 대상은 "공식 안내대로만 만든 앱"이에요.** "초심자"라고 쓴 곳은 그렇게 읽어요. 평범한 과제만 받은 AI 개발자의 앱은 첫 연구에서 8개 중 0개가 상태를 잃었고, 사람 개발자는 재지 않았어요.

작성: 조정자(Opus, 이 개발 스레드). 첫 판 2026-12-21 KST. 기준 커밋 `7133419`.
둘째 판 2026-12-21: 첫 물결 결과, `FABLE-81654d1`(Astra 81654d1 판단, MASTER-PLAN `b4bc291` 기준), `FABLE-MIDNIGHT-QUEUE`(FINAL-PLAN 수정 M1–M7, 대기 줄 Q1–Q12), 탐침 PROBE-W0 결과를 넣음. 기준 커밋 `8f86f24`.
상태 갱신 2026-12-20(D4 갈래, 셋째 물결을 합친 `0fdcda5` 기준): 2절 상태 칸, 3절 D-10–D-12, 4절 넷째 물결. 구조는 그대로예요.
상태 갱신 2026-12-21(D5 갈래, 다섯째 물결 1부를 합친 `e1bf292` 기준): 2절 상태 칸(E2·C2·C5–C10·C12·C17), 3절 D-13, 4절 다섯째 물결. 구조는 그대로예요.
상태 갱신 2026-12-21(D6 갈래, 다섯째 물결을 합친 `dfe54ef` 기준): 2절 상태 칸(C5·C6·C17·C23·E2 끝남, A15·A16·C11·C13·C26 진행), 3절 D-14, 4절 여섯째 물결, 6절 완료 기준 재설정 줄. 구조는 그대로예요.
상태 갱신 2026-12-21(D7 갈래, 여섯째 물결을 합친 `db4f162` 기준): 2절 상태 칸(C13·C26·C11·A15·A16 끝남, C5 VAULT3 추가), 4절 일곱째 물결, 6절 뒤집는 조건 2 줄. 구조는 그대로예요.
셋째 판 2026-12-21(CRIT3 갈래, 일곱째 물결을 합친 `ab377d2`와 G1 규칙 봉인 `6b1648f` 기준): 완료 기준 3판(사용자 승인 "권고안: 가치 필수 6개")을 넣음. 규칙 10(3단 채점은 Fable과 Codex), 2절 **G 묶음 새로**(G1–G9와 준비 일), C 묶음 자르는 순서 적용, D3·D5·C15 옮김 표시, E7 새로, 3절 D-15·D-16, 4절 여덟째 물결, 5절 Codex, 6절 대기열 처리, 7절 대응표.
넷째 판 2026-12-21(CRIT4 갈래, 아홉째 물결과 T2 봉인을 합친 `ba482d2` 기준): 사용자 승인 두 장("권고안 전체 적용" = 프로젝트 파일 `call-guard-test-validity-2026-12-21/REVIEW.md` P1–P9, "설계 전체(T0~T6)" = 같은 폴더 `TEST-DESIGN.md` 2판)을 넣음. 규칙 13(판 고정 전 누수), 1절 3단 순서를 TEST-DESIGN 4절로, 2절 G 묶음 상태 칸(git으로 확인), 2절 **T 묶음 새로**(T0–T6, BENCH, 검사기, 장면 쓰기, P5 표), 3절 D-17–D-19, 4절 아홉째 물결 합침·열째 물결, 6절 대기열, 7절 대응표. 기준 문장은 COMPLETION-CRITERIA-V2 4판(R-11–R-13, 멈추는 선 6·7, 5절 끝 T0–T6)이에요.

이 문서가 call-guard 남은 일의 **유일한 목록**이에요. 다른 문서(CRITERIA-V2-REVIEW, FABLE-4fbb9c4, FABLE-8229cb2, FABLE-81654d1, FABLE-MIDNIGHT-QUEUE, FAQ, FINAL-PLAN, WORK-TRACKS, CRITERIA-V3-PROPOSAL, FABLE-JUDGE-GRID)는 근거이고, 번호와 순서는 여기 것을 따라요. 옛 번호는 7절 대응표에만 남겨요.

## 0. 규칙

1. **새 지시는 바로 끼어들지 않아요.** 6절 대기열에 한 줄로 넣고, 조정자가 Fable 판단을 받은 뒤 묶음에 붙여요. 진행 중인 갈래는 끝 기준까지 그대로 가요.
2. **파일 소유가 겹치지 않아요.** 남의 파일을 고쳐야 하면 고치지 않고 보고에 "누구 파일·어디·왜"를 적어요.
3. **`src/`는 두 주인으로 나눠요.** `src/journal/**`은 J, 나머지 `src/**`는 S. 둘 다 아닌 갈래는 `src/`를 고치지 않아요. 버그를 찾으면 재현만 S에게 넘겨요.
4. **`package.json`·`package-lock.json`·`.github/workflows/ci-call-guard.yml`은 조정자만 고쳐요**(W12 묶기 갈래가 뜨면 넘김). 갈래는 넣을 줄을 보고에 적어요.
5. **갈래는 각자 git worktree(`/home/user/wt/<갈래>`)에서 로컬 가지로 커밋하고 push하지 않아요.** 조정자가 `claude/project-thread-m2hx9r`로 합쳐 push해요. `git add <경로>`만, `git add -A` 금지.
6. **기존 시험 장치는 고치지 않아요:** `test/trials.ts`, `test/wallet-daemon.ts`, `test/rolling/`, `test/rolling.ts`, `test/vote.ts`, `test/logs/preview-*`(정정 문단 덧붙임만 D).
   **예외 하나:** `test/rolling.ts:42`·`test/trials.ts:25`(와 같은 고침에 딸린 줄)는 **D0a에서 한 번만** 고쳐요(BR2). 고친 뒤 판 고정 전까지 다시 안 고쳐요. (FABLE-81654d1 1절 4절)
7. **Preview에는 D 단계 전까지 거래를 보내지 않아요.** 로컬 devnet은 갈래마다 다른 시험 지갑 씨앗을 써요.
8. **밖으로 나가는 일은 초안까지만**(npm 공개, #807·#810 댓글, 이슈, 공개 호스팅, #1746 메모, mnkit 템플릿 변경 PR, skill 상류 제출, G4 모집 글, G8 메모). 사용자 승인 뒤에만 보내요.
9. **합격선은 돌리기 전에 이 문서나 기준 문서에 적힌 숫자예요.** 결과를 보고 낮추지 않아요(R-2). 실제 환경 측정은 최종 tgz sha256으로만(R-1). 발견 먼저, 측정 나중(R-5).
   **R-6:** 측정 장치가 판정에 쓰는 값(일지 수, 체인 값, 기기 값)이 없거나 읽기 실패면 그 회차는 **미완료**예요. 통과로도 실패로도 세지 않고 수를 따로 보고해요. 중단 지점에 도달하지 못한 회차는 **미검증**이에요. 측정 장치는 판 고정 전에 devnet에서 한 바퀴 돌려 둬요.
10. **검토와 1·2단 판정은 Fable이 해요. 3단 가치 관문 채점은 Fable과 Codex가 따로 하고, 줄마다 낮은 쪽을 써요**(COMPLETION-CRITERIA-V2 R-10). Codex는 사용자 손으로 돌려요. 우리는 채점 묶음([gate3/SCORING-PACKET.md](gate3/SCORING-PACKET.md))만 준비해요. G2 이름표도 같은 둘이 따로 붙여요. 만든 갈래끼리 서로 채점하지 않아요. 채점자는 맥락 없이, 이전 점수와 다른 채점자의 결과를 못 본 채로 봐요. (옛 문장: ~~검토·채점은 Fable만 해요.~~ 3판에서 바꿨어요. 이유는 기획 문서를 쓴 쪽과 채점하는 쪽이 같다는 반론(3판 K13)이에요.)
11. **모델:** 실제 작업·설계는 Opus(정합성·`src/`는 effort xhigh), 반복 실행·가상 사용자·초벌 대조는 Sonnet·Haiku, 검토·판단은 Fable.
12. **끝나면 끝나요.** 갈래는 자기 끝 기준을 넘으면 멈추고 보고해요. 같은 측정을 결과가 뻔한데 다시 돌리지 않아요.
13. **(4판) 판 고정 전 누수를 막아요**(COMPLETION-CRITERIA-V2 R-12, REVIEW P5). (가) 탐침 커밋(`1d24eaa`, 합침 `78180c8`) 뒤 `src/`·`vault/`·`portable/`을 바꾸는 커밋은 메시지에 출처(적대적 E2E 발견 번호, 불변 조건 번호)를 적고, 조정자가 2절 T 묶음 P5 표에 한 줄씩 더해요. 출처가 G1 앱이면 그 앱은 "개발용"으로 내려요. (나) 판 고정 전에는 G1 앱에 call-guard를 끼우지 않아요. (다) 개발 갈래 지시문에는 "`docs/gate3/g3-control/`, `docs/gate3/t2-diy/`, 격리 갈래의 앱별 원자료를 읽지 않아요" 한 줄을 넣어요. (라) 옮긴 앱은 봉인한 이식 diff(`docs/gate3/SEALS.md`)로만 써요. 격리 갈래(T1, SCN-APP, SCN-CTRL, B1·B4를 앱에 붙이는 세션)는 call-guard 문서·불변 조건·시험 목록을 받지 않고, 결과는 합격 여부와 합친 숫자, 원자료 해시만 개발 쪽에 넘겨요.

## 1. 순서 한눈에

```
A 정합성 0.1.1 (S, J, 문서 D) ──→ B 이음새 기능 (S) ──→ E2 Fable 코드 검토 ─┐
C 확장 묶음 (src 안 건드림, 지금부터 병렬) ─────────────────────────────────┤
                                                              판 고정(0.1.x tgz sha256)
                                                                            ↓
                              D 측정 한 번 (D0a 장치 고침은 미리 → D0 개발 관문 실행 + D0b 독립 설치 → D1–D6)
                                                                            ↓
                       E3 개발 종료 관문 → E5 제출 관문 + E7 가치 관문(G 측정 뒤) → E6 문서·덱·영상
```

**3단 순서(4판, TEST-DESIGN 4절·REVIEW P1, D-17):**

1. 판 고정 전(지금): G1 규칙 봉인(끝남), 빌드 탐침(끝남), 이식 diff 고정(끝남), G3 대조군 봉인(끝남)과 적격 확인 남은 회차, T2 직접 구현 쓰기(끝남), G6 장면 봉인(끝남), G2 묶음 목록(끝남)과 이름표 봉인, `BENCH.md`·검사기·T0(LAB4), 남이 쓴 장면(SCN-APP)·대조군 편 장면(SCN-CTRL) 봉인, T1(B0·B1), G2 새 저장소 검색 규칙 봉인, G4 모집 초안(끝남, 보내지 않음).
2. **고정 전 관문: T0, T1 판정.** T1 미통과면 멈추는 선 6, 그 뒤는 안 돌려요.
3. 판 고정(E2E 6건 수정 끝 + tgz 해시 + 탐침 뒤 코어 커밋 출처 표).
4. **고정 뒤 1: T3(= G3)**, M3(D3)와 같은 실행. 미통과면 멈추는 선 7, 그 뒤는 안 돌려요.
5. 고정 뒤 2: T2 측정, T4.
6. 고정 뒤 3: T5(G1·G2·G6), T6(G7·G9), 적대적 E2E 한 번.
7. 3단 채점(E7, Fable과 Codex). 채점 묶음에 BENCH, 검사기, 직접 구현 봉인, T0–T2 원자료를 더해요.

(옛 3판 순서: ~~4. G1·G3·G6·G9 측정(D 단계와 같이) 5. G7 측정~~. G3를 G1과 한데 묶으면 주제를 가르는 시험이 가장 비싼 시험 뒤에 와서 바꿨어요.)

순서를 이렇게 둔 이유: A의 여덟 고침(I28–I35)은 모두 `settle`의 `ps.set` 둘레를 바꿔서 한 사람이 이어서 해야 해요(FABLE-8229cb2 4절). B도 같은 파일(`guard.ts`)을 건드려 A 뒤에 같은 주인이 해요. C는 공개 진입점만 import하므로 A·B와 겹치지 않아요. D는 판이 바뀌면 전부 다시 돌려야 해서 마지막에 한 번만 해요.

## 2. 묶음별 항목

표의 열: **소유**(고치는 파일), **의존**, **R/A/C/I**(5절 약어), **끝 기준**, **상태**(끝남 / 진행 / 대기 / 막힘 / 사용자). "끝남 · 조임 대기"는 원래 끝 기준은 통과했고, 둘째 판에서 더한 조임만 남았다는 뜻이에요.

### A. 정합성 0.1.1 (개발 종료 관문의 몸통)

| ID | 할 일 | 소유 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|---|
| A1 | I29: `decide.ts:50` `otherScope = e.scope !== scope`. 무표식 항목은 `scope` guard가 저장·삭제·`resolve`·`discard` 안 함(`foreign`). 안내 문구 2곳 | S 묶음 파일¹ | 없음 | R S · A 조정자 · C Fable | FABLE-4fbb9c4 W1 시험 목록의 I29 줄 전부 통과, 옛 기대값 2개 뒤집음 | 끝남² |
| A2 | I28: `scopeNow` 옵션, `ps.set` 앞뒤 확인, `checkStoreScope`, 예제 저장소 계정 고정. **조임 I28-1b**(FABLE-81654d1 3절): `scopeNow`가 있으면 감싼 `submitTx` 안 `held()` 확인 옆에서 `now ≠ s`면 던짐(제출 전이라 항목 지움, `wasNotSent = true`), `scopeNow`가 던져도 제출 안 함. 전제 문장 "providers(지갑·**제출자**·비공개 저장소)는 guard를 만든 계정에 고정" | S | A1 | 같음 | W1 시험 (가)–(마) 통과. **(바)** 증명 중 전환 + `scopeNow` → 제출 0, 일지 0, `wasNotSent`. 음성 대조: `scopeNow` 없이 제출자가 따라가면 `submittedBy=B`(지금 동작 재현으로 남김) | 끝남² · I28-1b 끝남(7896d92) |
| A3 | I30: `release` 오류는 결과를 덮지 않음, `GuardEvent.warning` | S | A2 | 같음 | 8229cb2 4절 I30 시험 | 끝남² |
| A4 | I31: 저장됐고 일지 삭제만 실패 → **성공 반환 + `journal:'kept'`**(결정 D-1), `settleOrKeep` 고정 문장 삭제, `checkCleanupClaim` | S | A3 | 같음 | I31 시험, "kept라 했으면 일지에 그 id 있음" 런타임 검사 | 끝남² |
| A5 | I33(가): `guard.ts:378` `.catch(() => null)` 삭제, 재조회 실패 = 그 항목 `offline` + 사건 1건 | S | A4 | 같음 | I33 시험 | 끝남² |
| A6 | I32: `resolve`·`discard`에 **`seen` 필수**(결정 D-2), 결과에 `storedHash`, `StaleDecisionError`, `checkSeen`. **조임**(FABLE-81654d1 3절, 8229cb2의 "`drop`은 id만" 정정): (가) `seen.storedHash` 비교를 **세 행동 모두**(`drop` 포함) (나) `resolve`는 잠금 안에서 `settle`과 같은 관측으로 `decide()`를 다시 돌려 `conflict`·`undecidable`일 때만 진행, 아니면 읽기·쓰기 없이 "`reconcile()`이 처리" 거부. `checkSeen`에 (나) 조건 | S | A5 | 같음 | I32 시험(옛 id·같은 id 저장값 바뀜·seen 없음 거부), 시험 파일 `resolve(`/`discard(` 호출 고침. **조임 시험:** stale-drop 재현을 뒤집어 옮김(`drop` 거부 → `reconcile` → 4 한 번 저장), 꾸민 `seen`으로 자동 저장 가능한 항목에 `drop`·`{ set }` → 거부, "`drop`은 id만 맞으면 통과" 시험 줄 지움 | 끝남² · 조임 끝남(7896d92) |
| A7 | I34: `ps.set`·삭제 직전 `held()` 다시 봄. 최종 순서 held→scopeNow→set→I5→scopeNow→held→remove(try) | S | A6 | 같음 | I34 시험(`lost()`가 판정 뒤 참 → set 0, 삭제 0, `busy`) | 끝남² |
| A8 | I35 + FAQ 6b: `wasNotSent(e)`와 `NotSentError` 한 설계로. 노드에 바이트가 간 오류는 `false` | S | A7 | 같음 | I35 시험, README 예제 분기와 맞음 | 끝남² |
| A9 | 속성 모델·변이: 모델에 계정 전환(호출 중)·정리 실패·오래된 결정 추가, 3만 회, 변이 X22–X32. **조임:** 변이 X33(`drop`의 `storedHash` 확인 뺌), X34(`resolve`의 재판정 뺌), X35(제출 직전 `scopeNow` 뺌). 모델 새 검사: 착지한 호출의 후보가 `resolve` 뒤 사라졌으면 그 순간 판정이 `conflict`·`undecidable`이었음. J(A10) 합친 뒤 `settle.unit` I33 통합 깨짐 고침 | S | A1–A8, A2·A6 조임 | R S · C Fable | `npm test` 초록, 모델 3만 회 위반 0, 변이 전부 잡힘(이름 붙은 것 X22–X35 + 새 것), 0.1.1-rc1 | 끝남(f34127f; 모델 3만 회 위반 0, 변이 X22–X35 포함) |
| A10 | 저장소 계약(옛 W7): "없음"과 "확인 실패"를 가름(I33 나), `file.ts` 해제 실패 토큰, IndexedDB `#id` 없음 처리, 새 `journal-contract.unit.ts` | J: `src/journal/**`, `test/journal*.unit.ts`, `test/idb.unit.ts` | 없음(A와 병렬, 시그니처 안 바뀜) | R J · A 조정자 · C Fable | 계약 시험 세 저장소 공통 통과, 확인 실패면 변경 0. **조임:** 읽기 실패 주입은 파일 시스템 층에서(공개 `get`을 덮는 하위 클래스로는 통과로 세지 않음), 실패 전후 파일 바이트 일치, 다른 id 보호 | 끝남(828942e) · 조임 대기(J 다음 물결, A15와 함께) |
| A11 | 문서 정정(옛 W4 중 API와 무관한 것): INVARIANTS I28–I35 문장, I5·I9·I19·I22·I23·I27 고침, SUBMISSION 성공률 문장·27/27 과거 보고 표시, DESIGN 최대 잠김·`windowMs`·관문 칸, preview-RESULT 정정 문단, JOURNAL-FORMAT·DECISIONS의 무표식 줄. **조임:** INVARIANTS에 I36, I28 전제 문장(제출자), I32 조임, R-6. README 한계에 I36 남은 틈 한 줄 | D: 2절 A11 파일들 | 없음 | R D · C Fable | 8229cb2·4fbb9c4 W4 목록 줄마다 반영, 끝 grep 0건. 조임: 81654d1 4절 A11 줄 반영 | 끝남(b9ff28c) · 조임 대기(D 다음 물결) |
| A12 | README·README.en·ADOPT의 API 줄(`seen`, `journal:'kept'`, `wasNotSent`, `scopeNow`, 계정 이전 절차, "두 번 보내면 두 번 쌓임", 앱 올릴 때). **조임:** "계정 이전 절차"에 네 문장(옛 위치의 저장소로 `scope` 없는 guard를 만듦 / 구판·신판 동시 실행 안 함 / 새 위치로 옮겼으면 읽기 검증 뒤 전환 / 확인 불가·읽기 실패면 원본을 두고 중단), 강제 삭제는 번호 절차 밖 "마지막 수단" 문단. "앱을 올릴 때"에 I36 ①③. 연결 예제를 계정 하나로 scope·지갑·제출자·저장소를 함께 만드는 함수 하나로 | D | A9 | R D | W4 추가 목록 + 81654d1 4절 A12 줄 반영, 예제가 실제 API로 돌아감(pack smoke) | 끝남(b7c22ae, c4ba687, c3586d3) |
| A13 | Chromium 9–13(옛 W2): 계정 고정 `make(scope)`, `follow.ts` 음성 대조, 13번 오래된 결정. **조임:** 시험 페이지가 제출자 계정을 기록하고 단정에 씀(`page.ts:38` `account()`의 0 써넣기를 분리), 초기화 쓰기와 복구 쓰기를 따로 셈, **14번** 증명 중 전환(I28-1b), 연결 예제 묶음 사용 | BR: `test/browser/**` | A2, A6(조임 포함) | R BR(Opus) | 14/14, 단정은 계정별 값·제출자 계정·일지 수 | 끝남(7cedc22; Chromium 14/14, `test/logs/browser-A13.txt`) |
| A14 | devnet 투표 E2E 보강(옛 W3): `fetch-voting.sh mkdir -p`, 꾸러미 import 모드, `scope`, 두 번째 reconcile 빈 결과, 로그 머리에 커밋·sha256. **조임:** 저장소·일지 이름에 계정을 넣음(`page.ts:46,54`의 `device`만으로 안 고름), 연결 예제 묶음 사용 | BR2: `test/browser-devnet/**`, `test/fetch-voting.sh`, `test/pack/build.mjs` | 장치는 지금, 실행은 D0 | R BR2(Opus) | 장치 커밋, 0.1.0 tgz로 A–E 사전 실행 1회 | 장치 끝남(bcec2a7; 사전 실행 20/20). D0 실행은 아직 |
| A15 | 멈춘 프로세스 실제 시험(I34, 새 불변 조건 없음): A가 판정 뒤 `ps.set` 앞에서 SIGSTOP, `holdStaleMs`(시험용 짧은 값) 지남, B가 같은 키를 정리하고 새 호출까지 저장, A를 SIGCONT | J: `test/twoproc/repro-resume.ts` | A7, A10 | R J · C Fable | A의 추가 쓰기 0·삭제 0, B의 값과 새 항목 유지, B의 `.hold` 내용 그대로. 멈춘 지점이 `held()` 재확인 **뒤**(저장소 쓰기 안)인 변형은 통과로 세지 않고 "지원 범위 밖 잔여 창"으로 그대로 적음 | 끝남 (`7fbb729`, `47ed70e`: 지원 범위 안 저장소마다 20/20; 범위 밖 `ps.set` 창은 5/5 재현, Level p99 6.8–8.7 ms) |
| A16 | 올림 시험표(I36): 옛 판이 남긴 항목 둘(미저장 / 저장 후 미삭제) × 새 판 셋(호환 / 형식 바뀜·정리 먼저 / 형식 바뀜·이전 먼저) | J: `test/upgrade.unit.ts`(`src/` 변경 0, 공개 진입점만) | A9 | R J · C Fable | 호환: 추가 저장 1·0회, 후속 호출 성공. 정리 먼저: 추가 저장 1·0회 뒤 이전 1회, 후속 호출 성공, 값이 새 단위. 이전 먼저(형식 번호 있음): 쓰기·삭제·제출 0, `conflict`, `resolve(…, seen)`로 풀림. 일지 이름을 바꾼 판: 시작 함수가 옛 일지를 찾아 멈춤 | 끝남 (`58e5bdd`: 25행이 기대대로; 시험 중 drop 권고 유실을 찾음 → S6). S6 고침 끝남(`b74c489`, `e191bc3`, 합침 `2db15fd`): 착지한 호출 위의 `resolve(…, 'drop', seen)`은 `allowLanded` 없이는 거부(I32 다, `checkLandedDrop`), README "앱을 올릴 때"는 `resolve('store', seen)` 뒤 다시 이전, 올림 표 모든 행이 v2 5000, 변이 X66–X69 |

¹ S 묶음 파일 = `src/**`(단 `src/journal/**` 제외), `test/settle.unit.ts`, `test/calltx.unit.ts`, `test/invariants.prop.ts`, `test/mutants.ts`, `test/journalable.unit.ts`, `test/hash.unit.ts`, `test/doctor.unit.ts`.
² A1–A8 커밋(S 갈래, 여덟 항목을 여섯 커밋에): `b253bd9`, `43ccd86`, `5e6dae5`, `7ee4802`, `ed044d0`, `3dabf98`.

**I36 (새 전제, 코어 옵션 없음, FABLE-81654d1 3절):** 형식이 바뀐 상태 위에 옛 후보를 쓰지 않아요. 앱 전제 ① 비공개 상태 안에 형식 번호 칸 ② 올린 뒤 시작 순서 `reconcile()` → `pending()` 빔 확인 → 이전 ③ 올릴 때 일지 저장소 이름·비밀번호·`privateStateId`를 바꿔 옛 일지를 숨기지 않음. ①이면 순서를 틀려도 `conflict`(I2). 검사는 A16과 예제 시작 함수. guard 안에는 넣지 않아요. FABLE-8229cb2 6절의 "`stateVersion` 옵션 안 넣음"은 그대로예요.

### B. 이음새 기능 (S가 A 바로 뒤에)

| ID | 할 일 | 소유 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|---|
| B1 | 자동 복구(FAQ 1): `callTx`가 남은 항목을 스스로 정리, `watch()` 자동 재확인, `reconcile({deadlineMs, signal})`로 시작 안 막힘 | S | A9 | R S · C FAQ 스레드, Fable | 새 불변 조건 없음 확인, 시험: 깜빡한 reconcile 뒤 callTx 성공, 20초 인덱서 지연에서 첫 화면 안 막힘 | 끝남(3d364e0, 7254dbe). `watch()` 깨우기 더함(S6, `b74c489`·`42edfa8`, 합침 `2db15fd`): 바쁨 `PendingCallError`와 watch 밖의 `reconcile()`(진짜 portable `importBackup` 포함, calltx 30 d)이 다음 확인을 앞당김 |
| B2 | 호출 모양(FAQ 2·6a): `wrap(deployed)`, 회로 반환값 전달 | S | B1 | 같음 | 투표 DApp 예제가 `deployed.callTx.x()` 모양 그대로 감싸짐, 반환값 시험 | 끝남(3d364e0, 7254dbe) |
| B3 | 확장 쪽 요청 둘(FINAL-PLAN (가)(나)): `submitting` 단계 사건, `CallNotStoredError`에 풀리는 체인 시각 | S | B1 | R S · I C 갈래들 | 사건 순서 시험 | 끝남(3d364e0, 7254dbe; 사건 이름은 `beforeSubmit`) |
| B4 | 지갑 거절(F4, `Rejected`·`PermissionRejected`만, 기본 꺼짐) | S | **D6 Lace에서 승인 창이 어느 단계에 뜨는지 확인** | R S | Lace 기록으로 근거 | 사용자 · **4판 메모:** `3eb04c8`(S7, 적대적 E2E 깨짐 4)이 지갑의 명시적 거절(`Rejected`·`PermissionRejected`, 앱의 `NotSentError`)을 `NotSentError`로 바꾸고 항목을 지우게 했어요(`src/guard.ts:341` `WALLET_REFUSED`, 옵션 없이 늘 켜짐). 이 줄의 "기본 꺼짐"·"D6 Lace 확인 뒤"와 달라요. Lace가 제출 단계에서 거절하는지는 여전히 D6에서 확인해요. 이 줄을 끝남으로 볼지는 조정자가 정해요 |
| B5 | 값 범위 넓히기. C14 결과: 6개 DApp 중 3개가 I26에 걸림(Zktrader `Map`·`Buffer`, ShadowMarket `Map`, naval-battle `Buffer`). **`Buffer`와 `Map`을 먼저** 봐요. `Date`·`Set`·명시적 `undefined`·클래스 인스턴스는 0개라 뒤로 | S | A9 (C14 끝남) | R S · C Fable | `Buffer`·`Map` 왕복 시험(해시 안정, 일지 봉투 v3 호환), 걸린 3개 DApp의 상태 모양으로 시험. `Set`·`Date`는 실제 DApp에서 걸릴 때만 | 대기 |
| B6 | 일지 비밀번호 공급·바꾸기(F2) + S5 위협 모델 | S, D | B2 | R S | S5 기준 | 대기 |
| B7 | 요청 (다)(FABLE-MIDNIGHT-QUEUE, C21용): 밖에서 거래 번호·TTL·다음 상태를 주고 일지 항목을 여는 **공개 입구** | S | A9 | R S · I C21 | 공개 입구로 연 항목이 `callTx` 경로와 같은 판정(끊는 지점 9개 단위 시험), I1–I36 위반 0 | 끝남(3d364e0, 7254dbe; `open()` = 항목을 여는 입구. 평문을 읽는 API는 I25 때문에 두지 않음) |
| B8 | 요청 (라)(C22용): 일지 항목에 ledger 시대(또는 `protocolVersion`)를 적고, 시대가 다르면 **자동으로 버리지 않는** 규칙. J와 나눔(형식은 `src/journal/**`) | S, J | A9 | R S · C J · I C22 | 옛 항목(시대 없음)·같은 시대·다른 시대 시험, 다른 시대면 쓰기·삭제 0. **D-10으로 고침:** CONTRACTS 장면 18대로 결과 ∈ {`stored`, `pending`, `undecidable`}, 시대를 넘은 버림 0(착지는 그대로 저장) | 끝남(3d364e0, 7254dbe; I37, 끝 기준은 D-10) |
| B9 | 요청(P1 열린 질문, CONTRACTS 6.3): vault·portable이 쓰는 `seal`·`unseal`·`deriveKey`·`newSalt`·`PBKDF2_ITERATIONS`, codec `encode`·`decode`를 하위 경로 export(예 `call-guard/seal`)로. exports 줄은 조정자(규칙 4). M1·M2로 vault가 Level 감싸기·공식 내보내기 봉투가 된 뒤에도 필요한 범위(대기 일지 곁다리 봉인)를 P1b가 C2 개정에 적음 | S (+ 조정자 exports) | A9, C2 개정 | R S · I C5·C6 | 하위 경로 import 시험, 사본 없이 일지 봉투와 양방향 대조 통과. 오기 전엔 C5가 CONTRACTS 6.3 대안(사본 + 대조 시험) | 끝남(3d364e0, 7254dbe; `call-guard/seal`) |

### C. 확장 묶음 (`src/` 안 건드림, 공개 진입점만 import)

범위 근거는 FINAL-PLAN(비공개 상태 한살이: 기기에 있을 때·호출 중·옮길 때). 서명 키는 선택 옵션, 기본 안 넣음.
**둘째 판 방향(FABLE-MIDNIGHT-QUEUE M1–M7, 탐침 C1):** vault·portable·flow는 "새로 만든다"가 아니라 **"공식이 이미 가진 것 위에 얹는다"**. 공식 `PrivateStateProvider`에 내보내기·가져오기·비밀번호 교체가 이미 있고, 공식 Level 저장소(6.0.0)가 Chromium에서 새로고침·강제 종료·두 탭을 견뎌요(PROBE-W0 (2)). 빈틈은 둘: 탭 사이 잠금 없음(잠금 없는 동시 쓰기 100 중 21–49 유실), 새 저장소에 두 탭이 50 ms 안에 처음 쓰면 소금 경합으로 한 줄을 못 읽음(10/10). **모든 묶음은 인덱서 id·커서를 저장하지 않아요**(계약, M7). 기준점은 제네시스 해시 + 블록 높이 + 블록 해시뿐이에요.

| ID | 할 일 | 소유 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|---|
| C1 | 전제 탐침(옛 W0): 인메모리+guard 새로고침, 공식 Level 저장소 Chromium 동작, bboard-ui 6.0.x 빌드, audit 대상 줄 목록 | P0: `docs/product/PROBE-W0.md`, `test/logs/probe-W0-*` | 없음 | R P0(Opus, 실행 Sonnet) | 네 질문에 로그로 답 | 끝남(1e523a9). 답: (1) 끊긴 호출이면 `conflict` (2) Level 잘 됨 → vault는 Level 감싸기 (3) bboard-ui 6.0 빌드 안 됨(보관됨, 타입 오류 22) (4) audit 줄 **24** |
| C2 | 계약 고정(옛 W1): vault 레코드(세대·계보), 백업 형식, 가져오기 판정 10종, lab 장면 이름, 화면 상태표. **개정(P1b):** ① C1 결과(vault = Level 감싸기, M1) ② 백업 = 공식 `PrivateStateExport` 봉투 + 대기 일지 + 기준점(M2) ③ 장면 **16 → 18**(망이 새로 시작됨, 대기 항목의 ledger 시대가 다름, M4) ④ "인덱서 id·커서 저장 안 함" 계약 한 줄(M7) ⑤ 공통 상황 4개(정상, 제출 응답 유실, 노드 미도달, 저장 후 종료)의 중단 지점 정의를 장면 이름에 대응(81654d1) ⑥ 화면 상태표에 "이 기기에 이 계약의 비공개 상태 없음 / 읽기 실패 / 있음" 세 갈래와 "없음이면 원래 기기 또는 백업 가져오기, 다시 투표·새 값 만들기를 권하지 않음"이 있는지 확인, 없으면 한 줄(비공개 작업함 판정의 최소 형태, 6절) ⑦ vault 레코드에 망 기준점 필드(C23)와 `joinOnce` 자리(C28) ⑧ B9 필요 범위 | P1: `docs/product/CONTRACTS.md` | C1 | R P1(Opus) · C Fable 1회 | Fable 채택, 뒤 갈래가 이 문서만 보고 시작 | 끝남 (contracts v3 `93571c5`, Fable 필수 8 고친 뒤) |
| C3 | audit 규칙(옛 W9a) | P2: `audit/**`, `test/audit.*`, `test/logs/audit-*` | 없음 | R P2(Opus 규칙, Sonnet 대조) | FINAL-PLAN A1·A2·A4 | 끝남(c5ea56a). A1 19/19, **과적합 가능** → C3a·C3b |
| C3a | audit A1 다시 돌림: 분모를 C1이 확정한 **24줄**(PROBE-W0 4절)로. P2 실행은 19줄 기준이었음 | P2 | C1, C3 | R P2(Sonnet 실행) · C Fable | 24줄 기준 수치 보고. 합격선은 FINAL-PLAN A1 그대로(80% = 20줄), 결과 보고 낮추지 않음 | 끝남(752c141, 24/24) |
| C3b | audit 과적합 확인: DAPP-SCAN 밖 DApp 1–2개(예: midnight-examples 고정 커밋)에 규칙 그대로 실행, 규칙 고치기 전 결과 먼저 기록 | P2: `test/logs/audit-outside-*` | C3 | R P2(Sonnet 실행, Opus 해석) | 대상별 찾음·놓침·거짓 양성 표. C27의 audit 실행과 겹치면 하나로 | 끝남(0dfcffb/d92ba13: 밖 정밀도 13.6%→31.3%, 재현율 27%→73%, 같은 앱으로 맞춤; 맞추지 않은 voting 0/5) |
| C4 | 명세 초안(옛 W11a): 판정표·가져오기 MUST/SHOULD, BACKUP-FORMAT 뼈대(**봉투와 곁다리만**, M2) | P3: `docs/spec/**` | C2 | R P3(Opus) | 조항 번호 | 대기 |
| C5 | vault(옛 W2). **M1:** 기본은 **공식 Level 저장소를 감쌈**. 자체 IndexedDB 저장소는 C20(Q1)이 "못 감싼다"를 로그로 보일 때만. `PrivateStateProvider` 멤버 전부(내보내기·가져오기·서명 키 계열 포함)를 채우고, 더하는 것은 Web Locks 쓰기 직렬화, 첫 쓰기 소금 경합 막기, 세대 번호·계보, 망 기준점(C23), `environment()`뿐. 새 암호 설계 금지 | `vault/**`, `test/vault.*` | C2, C20, B9(또는 대안) | R Opus | V1–V4. 탐침 빈틈 두 개를 같은 장면으로 다시 돌려 둘 다 막힘(두 탭 동시 쓰기 유실·첫 쓰기 경합 재현이 vault에서 0; 숫자는 C2 개정에서 Fable 검토로 확정) | 끝남 (`df353a1`: V1 80/80, V2 3/3회 100·세대 +100(대조군 3회 중 2회 잃음), 소금 경주 상태·서명 키 각 0/10, V3 표식 0, V4 14/14, Q4 20/20; 서명 키 멤버 셋과 archive 거르기는 VAULT3(`ac0ff11`, `6da925f`), V5는 C15, 3판에서 G1로) |
| C6 | portable(옛 W3). **M2:** 백업 파일 = 봉투: (가) 공식 `PrivateStateExport` 그대로 (나) 선택 공식 `SigningKeyExport`(기본 꺼짐) (다) 곁다리: 대기 일지 항목 + 기준점(제네시스, 체인 시간, 세대, 계보, 상태 해시). 가져오기는 판정표를 먼저 돌리고 쓰기는 공식 `importPrivateStates`에 판정에 맞는 `conflictStrategy`로 맡김 | `portable/**`, `test/portable.*` | C2, C20 | R Opus | P1, P3–P6 | 끝남 (`2eee838`…`b19bf3d`: P1 20/20, P3 20/20, P4 같은 프로세스 87곳 + SIGKILL 15/15 잃음 0, P5 표식 0, P6 이름 5/5 + 덤 31/31, 진짜 vault 위 7/7; 형식 문서 `docs/BACKUP-FORMAT.md`). 아홉째 물결 PORT2: 적대적 E2E 깨짐 3(A→B→A 백업 되돌림) 고침 `b2fe1f5`, P6 변이 로그 `7aeef43`(X32 잡힘), 합침 `e5500b2` |
| C7 | flow(옛 W4). **M3:** 입력을 공식 오류 면에 맞춤: `TxFailedError`(6.0.0부터 상태 동봉), `Ledger8UnconfirmedError`·`Ledger8NotStoredError`, 커넥터 4.1.0 `InsufficientFunds`(→ "사람이 정함"), #1746의 두 오류(`Ledger9PrivateStatesNotStoredError`·`Ledger9SubmittedTxUnconfirmedError`, 있으면 받음). 훅 이름은 `beforeSubmit` 그대로. F2 대조에 세 번째 군 "공식 오류에서 상태를 받아 바로 저장하고 다시 보냄" | `flow/**`, `test/flow.*` | C2, **B2** | R Opus | F1–F4(F2는 세 군) | 끝남 (`d01ffba`·`a3e1a91`: F1 90/90, F2 단순 재시도 이중 반영 60칸, F3 28줄, F4 src 0줄). 아홉째 물결 FLOW2: 적대적 E2E 깨짐 1·2(착지한 호출 재전송, 거짓 "완료")와 f4(브라우저 묶음) 고침 `9bf0dc0`, 합침 `27fa6a8`. 내린 묶음이라(D-15) 이미 만든 부분의 고장만 고쳤어요 |
| C8 | lab 엔진·실행기(옛 W5). 장면 **18개**(C2 개정) | `lab/engine/**`, `lab/runners/**`, `test/lab/**` | C2 | R Opus | L1, L2, L4 | 끝남 (`6db5819`·`5b3e69d`: L1 56칸 red 0, L2 9.6초, L4 7/7, L6 평문 0). LAB2 끝남(`3e19884`, 합침 `34f51c6`): `@tab` 실행기가 등록된 대상 6 전부를 묶음, 가짜 체인에 거래별 결과(`FailFallible`·`FailEntirely`·다시 착지)와 인덱서 지연, 장면 4 체인 변형 8개 × 대상 6 × 10회 = 540, 빨강 0(`test/logs/lab-chain-variants-summary.txt`; `fail-entirely-relands`에서 journal-c 분실, call-guard `stored`) |
| C9 | lab 보고서(옛 W6). **M4:** L7 문장을 "인메모리 군은 전부 분실, **공식 최선 군은 어느 장면에서 잃는지 그대로 보고**"로 | `lab/report/**` | C2 | R Sonnet | L6, 바뀐 L7 | 끝남 (`6db5819`·`5b3e69d`: L1 56칸 red 0, L2 9.6초, L4 7/7, L6 평문 0) |
| C10 | ui 상태 기계(옛 W7). 더함: C2 ⑥ 세 갈래 상태와 안내 문구, 배포 중 닫기 경고(D-7), 문구 표에 "대기 중에는 지갑의 수수료 예약도 TTL까지 묶일 수 있어요" 한 줄 | `ui/core/**`, `test/ui/core.*` | C2 | R Opus | U1 | 끝남 (`1df9b98`: U1 35줄, 검사 778, prop 3000열). UI2 후속 끝남(`0e4d4da`, 합침 `ec86c3f`): 키 없는 읽기 실패의 비밀번호 다시 넣기, 두 단계 확인의 취소, 문구 키와 `fromPortableRow`를 core로 |
| C11 | ui React + 시연 화면(옛 W8) | `ui/react/**`, `playground/**` | C10, C5, C6 | R Sonnet·Opus | U2–U4 | 끝남 (`28f48db`: U2 30/30, U3 9/9 diff 12줄, U4 10/10, 화면 15장). 3판: ⑤ React는 내림(아래 자르는 순서 적용). FIX8이 conflict 화면의 `drop`을 `allowLanded` 거부(`b74c489`)에 맞추는 고침만 해요 |
| C12 | doctor 묶음(옛 W9b) | `support/**`, `test/support.*` | C2 | R Sonnet | A3 | 끝남 (`ed710e9`: A3 스키마 공유, 평문 0; Lace 페이지 내보내기는 바꿨고 브라우저 실행은 안 함) |
| C13 | lab 대상 어댑터 다섯(일반 SDK, 직접 일지 C, 인메모리, call-guard, vault+guard+portable). 여섯째 "공식 최선"은 C26. **"직접 일지 C" 조건:** 제출 전에 모든 거래 ID·후보·이전 값·TTL을 기록하고, 체인 확인·만료 판정·이미 저장된 값 확인까지 함. `test/logs/3arm-RESULT.md`의 옛 C를 그대로 쓰지 않음 | `lab/subjects/**` | C8, C5, C6, C7 | R Opus | 어댑터가 가짜 체인에서 **18장면** 1회씩 돎, 직접 일지 C가 위 조건을 다 갖춤(Fable 확인) | 끝남 (`fd62c43`, `67801e8`: 대상 6 × 장면 18 × 10회 × 방법 3 = 셀 실행 2,340, 빨강 0; 직접 일지 C = call-guard가 39칸 중 38칸 같음, 다른 칸은 device-two-tabs뿐; vault+guard+portable 390/390; 장면 17 포함, C23) |
| C14 | DApp 상태 타입 조사(FAQ F1, 1시간) | P0 | 없음 | R P0 | DESIGN 6개 DApp의 비공개 상태 타입 표 → B5 판단 | 끝남(1e523a9). 3/6이 I26(`Map`·`Buffer`) → B5 |
| C15 | 두 번째 실제 DApp(M4, 누적형·코어 수정 0·맥락 없는 통합자) + 제3자 끼우기(옛 W13, V5). **제3자 대상 바뀜:** bboard-ui는 보관됐고 6.0으로 빌드 안 됨(C1) → **midnight-examples battleship**(같은 고정판). UI 빌드는 아직 안 돌림(막힘), 첫 단계에서 빌드 확인. **후보 사전 확인 셋:** SDK 6에서 빌드됨 / 같은 요청 두 번이 두 번 쌓임 / 호출이 비공개 상태를 바꾸고 다음 호출이 그 값에 기대는 회로가 있음. Mate-Sol `defa-privacy-midnight`는 셋째에서 탈락 | `test/thirdparty/**` | B2, 0.1.1 tgz, C15a | R Opus 새 맥락 | M4 조건(8229cb2 5절 조임) + V5 + 사전 확인 셋 기록 | **3판: G1로 합침.** 이 줄의 일은 G1 측정(2절 G 묶음)이 해요. 앱 고르기는 봉인한 G1 규칙을 따르고, 옛 "후보 사전 확인 셋"은 G1 자격·순위로 대신해요. M4 하한은 COMPLETION-CRITERIA-V2 5절 "G1 하한"으로 따로 판정 |
| C15a | 원 투표 앱(8e85260, SDK 4·ledger-v8, 작업 공간 4개)의 **guard 없는 SDK 6 기준선**. 제3자 코드라 커밋하지 않고 받는 스크립트와 패치로 둠. 정상 투표·공개·집계가 되는 출발 커밋 기록 | C15 주인: `test/thirdparty/voting/**` | 없음(지금 병렬 가능) | R Opus | 기준선에서 `api`로 투표·공개·집계 1회, `frontend` 빌드와 화면 1회. `frontend`가 SDK 6으로 안 올라가면 이유를 적고 `api` 범위로 한정(이때 D0b는 "브라우저 독립 설치 미검증", 통과로 안 셈) | 대기 |
| C16 | 문서 작은 것(FAQ F5·F6·F7 축소·F10·F11·6c·6d) | D | A12 | R D | FAQ 7절 4번 | 진행 · 문서 부분 끝남(b7c22ae), F11·6c·6d 남음 |
| C17 | 묶기(옛 W12): exports·files·bin 하위 명령·CI 확장(옛 W6 추가: 계약 시험, 변이 X22–X35, 새 묶음 시험). 더함: B9 하위 경로 export, C22의 midnight-js `next`·rc 꼬리표 단위 시험 CI 줄(실패 허용, 결과만 보고) | 조정자 → W12 | 각 갈래 `cli.ts` | R 조정자 | tgz 새 폴더 설치에서 진입점 전부 import, CI 초록 | 끝남 (`af90f9b`: 명령 하나 doctor·doctor --bundle·audit·lab, 꾸러미 smoke 진입점 8개; `dfe54ef`: `./vault`·`./portable` 묶기, `memory-level` 실행 의존성, Level 저장소 선택 동료 의존성 D-14) |
| C18 | CI 첫 판(M5) | 조정자 | — | — | 5작업 초록(run 50659606630, 2cbf238) | **끝남** |
| C19 | Lace 준비(M6 준비): 시험 페이지, 점검표, 시험 지갑으로 9/9 | `test/lace/**`, `docs/LACE-CHECKLIST.md` | — | — | 커밋 7133419. Lace 실제 시험은 D6 | **끝남** |
| C20 | **Q1(P0, 안 자름)** 공식 저장소·내보내기 실측: (5) midnight-js 6.0.0 `PrivateStateProvider` 형 정의 멤버 목록을 4.1.0 참조와 대조 (6) 공식 Level 저장소에서 내보내기 → 새 프로필 가져오기, 대기 중 호출이 있을 때 내보낸 파일에 그 호출이 실리는지 (7) scope로 묶은 호출을 `callTx`에 넣으면 무슨 일이 나는지(WHEN-NOT에 적을 근거). 새로고침·두 탭은 C1에서 답함 | P0b: `test/logs/probe-W0-*.txt`, `docs/product/PROBE-W0.md` | C1 | R P0b(Sonnet 실행, Opus 해석) | 세 질문에 로그와 함께 답. (6)으로 M1을 "감싼다 / 못 감싼다(이유)" 중 하나로 확정. 못 돌린 질문은 "못 돌림, 이유" | 끝남(6b6c36c, C20/Q1) |
| C21 | **Q2(P1)** `beforeSubmit` 처리기 공장(`journalBeforeSubmit(guard)`)과 공식 오류 입구(`adoptFromError(err)`). #1746의 형은 한 파일에 PR 커밋과 함께 옮겨 적음. **#1746은 외부 기여자의 draft(포크 가지, 검토자 없음, 11/25 뒤 활동 없음)예요. "공식이 흡수한다"고 주장하지 않아요** | `adapters/before-submit/**`, `test/adapters.*`, `test/logs/adapters-*` | B7(오기 전엔 가짜 guard), C2 | R Opus | (a) #1746 서명의 가짜 scope로 단위 시험: 처리기가 던지면 제출 0회 (b) B7이 오면 끊는 지점 9개 × 10회에서 `callTx` 경로와 결과 일치, 틀린 판정 0 (c) 안 오면 (a)까지 + "요청 대기" 보고 (d) `src/` 변경 0줄 | 대기 |
| C22 | **Q3(P1)** ledger 10 대비: 닿는 곳 목록(파일:줄), 요청서(B8), midnight-js `next`·rc 꼬리표 단위 시험 CI 줄(C17이 넣음) | `docs/product/LEDGER10.md` | 없음. CI는 C17 | R Sonnet(목록·실행), Opus(요청서) | 줄마다 "ledger 10에서 바뀜/안 바뀜/모름". 미리 도는 시험 1회 이상, 결과(초록·빨강·설치 불가)가 로그에 | 대기 |
| C23 | **Q4(P1, 안 자름)** 망 기준점: vault 레코드에 제네시스 해시, 열 때 지금 망과 다르면 `foreign-network`. 읽기 되고 쓰기 막고 **지우지 않음**. `archive()`로 옛 망 상태 따로 보관. lab 장면 "망이 새로 시작됨" | `vault/**`(C5 끝 기준 뒤), `lab/subjects/**`의 장면 하나(C13) | C2 필드, C5 | R Opus | 가짜 체인 제네시스를 바꾼 뒤 20/20: 상태 해시 불변, 쓰기 거부, 대기 일지 `foreign`. 변이 1개(망 검사 빼기)에서 시험이 빨개짐 | vault 쪽 끝남 (`df353a1`: `test/logs/vault-q4.txt` Q4 20/20 + 변이 "망 검사 빼기" 20/20 빨강). lab 장면 17 "망이 새로 시작됨"은 C13으로 |
| C24 | **Q5(P1)** (가) `doctor --bundle`에 인덱서 `identifierVersion`(없으면 1)과 `stateAt.protocolVersion` 기록 (나) 본체 쿼리 필드가 Preview·devnet 스키마에 있는지 읽기 전용 검사 | `support/**`(C12 뒤), `test/indexer-schema.ts`, `test/logs/indexer-schema.txt` | (가) C12, (나) 없음 | R Sonnet | (나)가 `transactions(offset.identifier)`, `block(offset.height)`, `transactionResult.status/segments`, `contractActions.address/entryPoint` 5개를 찾고 deprecated 여부 기록. 초당 1회 이하, 거래 0건 | 대기 |
| C25 | **Q6(P1)** lab 실제 체인 실행기를 testkit-js `LocalTestEnvironment` 위에. 탐침: wallet-cli `serve` 헤드리스 커넥터로 브라우저 장면이 팝업 없이 도는지 | `lab/runners/testkit/**`, `lab/runners/connector/**`, `test/logs/lab-connector-*` | C8 | R Opus(실행기), Sonnet(탐침·반복) | testkit 위에서 끊는 지점 9개가 칸당 3회 이상. 커넥터 탐침은 "됨: 장면 3개 통과" 또는 "안 됨: 이유". 됐을 때만 문서에 "커넥터 경로에서 시험, Lace 미시험" | 대기 |
| C26 | **Q7(P1, 안 자름)** "공식 최선" 대상 어댑터(M4: 공식 Level 저장소 + 일반 SDK + 공식 내보내기·가져오기)와 18장면 격자 | `lab/subjects/official-best/**`, `test/logs/lab-*` | C13, C20 | R Opus(어댑터), Sonnet(반복) | 대상 6개 × 18장면 × 10회 원자료 커밋. 공식 최선 군이 지킨 장면과 잃은 장면을 README 표에 그대로 | 끝남 (공식 최선 = call-guard가 예외 19칸 중 2칸만 같음(`fd62c43`, `67801e8`)) |
| C27 | **Q8(P1)** midnight-examples 고정 커밋 12개 예제에 audit, 한 곳(비공개 상태 있는 예제, 1순위 voting 또는 private-party)에 vault + guard 끼움. 템플릿 변경안은 patch와 설명 **초안까지**(D-8) | `test/thirdparty/mn-examples/**`, `test/logs/thirdparty-*`, `docs/outbound/mnkit-template.md` | C3, C5, C17 tgz | R Sonnet(실행), Opus(끼우기) | 12개 결과 표(규칙별 건수, 건너뛴 파일 수). 끼우는 diff 15줄 이하, 그 예제의 `test:sim` 그대로 통과. 못 하면 "미통과, 이유". 보내지 않음 | 대기 |
| C28 | **Q9(P1)** `joinOnce()`: 저장된 상태가 있으면 `initialPrivateState`를 넘기지 않음. audit 규칙은 C32 첫째 | `vault/join.ts`, `audit/rules/join-overwrite.*`, 시험 | C5, C3 | R Sonnet | 상태가 있는 채로 join 20회 뒤 상태 해시 불변. 대조(도우미 없이)는 덮어써짐. audit가 대조 코드에서 그 줄을 찾음 | 대기 |
| C29 | **Q10(P2)** 지갑 `classifySubmissionFailure`와 call-guard `decide`를 같은 끊김 격자에 돌려 어긋나는 칸 표(대조로만, 버리는 근거로 안 씀) | `lab/subjects/wallet-classify/**`, `docs/product/CLASSIFY-DIFF.md` | C13, 지갑 SDK 2.0.1 설치 | R Opus · C Fable 1회(다른 칸이 있을 때) | 칸마다 "같음/다름(둘의 근거)". 반환 분류 이름은 형 정의에서 옮겨 적음 | 대기 |
| C30 | **Q11(P2)** audit를 Claude Code skill 폴더로(영어 SKILL.md, `npx call-guard audit`, 결과 읽는 법, 거짓 양성 예). 상류 제출은 **초안까지**(D-8) | `integrations/claude-skill/**` | C3, C17 | R Sonnet | 새 맥락 에이전트가 skill만 받고 소스(bboard-ui 또는 battleship, 빌드 불필요)에서 A·B 줄을 파일:줄로 보고. 네트워크 요청 0건 | 대기 |
| C31 | **Q12(P2)** 상류 감시 목록과 확인 기록(#1744–#1748, #1807, #1883, #1691, 인덱서 #1876·#1878·#1895, 지갑 2.0.x를 807-check 뒤집는 조건 확인에 더함). #807 댓글 초안에 #1746·#1807 관계, #1746 시험 결과 메모 **초안**(D-8, #1746은 외부 draft로 적음) | `docs/outbound/upstream-watch.md`, `docs/outbound/1746-note.md`(`807-comment.md` 갱신은 E6 직전) | 메모는 C21 결과, 나머지 없음 | R Sonnet(확인), Opus(초안) | 목록 12건 이상에 상태·마지막 활동·본 날짜. 제출 48시간 전 다시 확인. 초안까지만 | 대기 |
| C32 | **M5** audit 규칙 4개 더함: `findDeployedContract`에 `initialPrivateState`를 존재 확인 없이 넘김 / 배포 호출 주변에 닫기 경고·복구 경로 없음 / scope로 묶은 호출(call-guard 미지원 표시) / 공식 Level 저장소를 쓸 수 있는데 직접 짠 인메모리 저장소. "내보내기 not implemented" 권고 문구를 "공식 내보내기 또는 vault"로. 말뭉치에 midnight-examples 12개(C27) | P2: `audit/**`, `test/audit.*` | C3a | R P2(Opus 규칙, Sonnet 대조) | 규칙마다 양성 예 1개 이상 찾음, 기존 A1 수치(24줄 기준) 안 떨어짐 | 끝남(0a81547) |

**C 자르는 순서(FABLE-MIDNIGHT-QUEUE 4절, D-3과 함께):** C30 → C29 → C25 커넥터 탐침 → C27 끼우기(audit 실행은 남김) → C21 (b). **C20, C23, C26은 자르지 않아요**(C20이 빠지면 M1·M2가 추정으로 남고, C26이 빠지면 비교가 허수아비예요).

**묶음 자르는 순서 적용(3판, 결정 D-15):** FINAL-PLAN 3절 끝의 순서대로 네 묶음을 지금 내려요. 가치 증명이 기능 개수보다 먼저예요. 이미 만든 부분은 그대로 두고, 새 일은 하지 않아요. G 관문에 필요하고 싼 일만 예외예요.

| 순서 | 내리는 것 | 지금 모습 | 앞으로 |
|---|---|---|---|
| ⑥ | audit의 A·B 밖 규칙 | C3·C32 규칙이 있음 | 새 규칙을 더하지 않아요. 있는 규칙은 둬요. G5(가점)는 audit 숫자를 덱에 쓰기로 할 때만 |
| ⑤ | React 컴포넌트 | C11 끝남 | 지금 모습으로 둬요. FIX8의 `allowLanded` 맞춤만(이미 만든 부분의 고장이라서요). 상태 기계(C10)와 시연 화면은 내리지 않아요 |
| ③ | portable 이동 모드(`exportForMove`) | 만들지 않음 | 시작하지 않아요. 내보내기·가져오기(C6)는 내리지 않아요 |
| ② | `flow` | C7 끝남 | 지금 모습으로 둬요. 새 일 없음 |

①, ③의 내보내기·가져오기, ④는 자르지 않아요(FINAL-PLAN).

### D. 측정 (판 고정 뒤 한 번)

판 고정 = A·B 끝 + E2 Fable 채택 + `npm pack` sha256 기록. 그 뒤 `src/`가 바뀌면 D 전체를 다시 돌려요(R-5). 모든 D 줄에 R-6을 적용해요.

| ID | 할 일 | 의존 | RACI | 끝 기준(합격선) | 상태 |
|---|---|---|---|---|---|
| D0a | 측정 장치 고침(규칙 6 예외, 한 번): `rolling.ts:42`에 `indexerUri`(guard 생성이 `try` 밖이라 시작에서 죽음), `:60`을 `entries`·`unreadable` 길이로, `scope` 넘김, 자동 복구 시험에서 `repair` 끔. `trials.ts:25`는 값이 없으면 미완료로 기록하고 멈춤 | 고침은 지금, devnet 한 바퀴는 A9 뒤 | R BR2 · A 조정자 | devnet에서 `base:1,close-guard:1,net-guard:1` 한 바퀴, 회차마다 `journal` 칸이 숫자. 고친 뒤 판 고정 전까지 다시 안 고침 | 끝남(bcec2a7 + ebc6ac1) |
| D0 | 개발 종료 관문 실행: 같은 tgz로 Node·브라우저 복구 각 1회, devnet 투표 A–E 전체(A14 장치), 두 번째 reconcile 빈 결과, 남은 일지 0 | 판 고정, D0a | R BR2 · A 조정자 | E3의 5-2·5-3 | 대기 |
| D0b | 독립 설치(D-6): 맥락 없는 새 세션이 C15a 기준선 + 후보 tgz + README만 받아 설치, 시작 때 복구, 오류 화면과 조회 재시도, 제출 뒤 종료, 같은 프로필 재시작, 공개와 집계. 사전 실행 1회는 0.1.1-rc1 tgz로 A12 뒤(발견 먼저), 본 실행은 D0와 같은 tgz로 | 판 고정, C15a, A12 | R 새 세션(Opus 새 맥락) · A 조정자. 소유 `test/logs/release/**` | E3의 5-6: 도움 0(받았으면 보조 시험으로만), 내부 경로 import·링크 0, 두 번째 `reconcile` 빈 결과, 남은 일지 0, 변경량과 시간 기록. "가상 통합자(AI)"로 표시 | 대기 |
| D1 | M1 Preview 40회 이상 + 끊김 없는 20회 (scope 넘김) | D0, D0a | R Sonnet 실행 · Opus 해석 | CRITERIA-V2 4.1 M1 그대로. 미완료 회차는 R-6대로 따로 | 대기 |
| D2 | M2 브라우저: devnet 11/11 + Chromium·Preview 실제 탭 종료 12회 이상 | D0 | R BR | M2 그대로 | 대기 |
| D3 | M3 = lab 격자: 2앱 × 3구현 × 4상황 24칸, 갈리는 칸 양쪽 10회 이상, C 틀린 칸 ≥2·각 ≥80%. 4상황의 중단 지점은 C2 개정 정의, 미도달 회차는 미검증(R-6). `runs.jsonl` 칸: 앱, 구현, 상황, 의도한 작업 수, 제출 시도, 노드 도달, 체인 효과, 저장 횟수, 후속 호출 결과, 남은 일지, 읽기 실패, 수동 개입. 공식 최선 군(C26) 결과는 같은 표에 따로 보고(합격선은 바꾸지 않음). **3판: 같은 실행에 G3의 넷째 구현 `official-best-real`(봉인본)과 중립 상황(정상 호출, 구현마다 ≥10회)을 더하고, 모든 회차에 G9 칸(사람 개입, 끊긴 뒤 다음 호출까지 시간)을 적어요** | D0, C13, G3b | R Sonnet 반복 · Opus | M3 + 8229cb2 5절. 더한 칸은 G3·G9 판정에만 써요. **뒤집는 조건 2·중단선에 걸리면 통과 수와 상관없이 사용자 카드** | 대기 |
| D4 | 가상 사용자: C-U3 2명(한 명은 scope 두 계정) + 옛 W14 | D0, A12 | R Sonnet 새 맥락 | 도움 0, 막힘 0 | 대기 |
| D5 | ~~S4 덧붙는 시간~~ **3판: G7로 옮김**(가점 S4가 필수 G7이 됐어요). 이 줄의 일은 G 묶음 G7 측정이 해요 | D1, D2 | R Sonnet | S4 숫자 그대로 G7에 | 3판: G7로 |
| D6 | Lace 실제 시험(사용자 30–45분, 점검표). 더 볼 것: 승인 창에서 어느 계정으로 서명하는지(I28-1b 남은 틈) | 판 고정 권장, 사전 시험은 끝남 | R **사용자** · C 조정자 | LACE-CHECKLIST 1–5, 첫 확인은 "지갑 거절 뒤 TTL 동안 잠김" | 사용자 |

### G. 3단 가치 관문 (3판, 사용자 승인 2026-12-21)

기준은 COMPLETION-CRITERIA-V2 5절이에요. **필수:** G1, G2, G3, G6, G7, G9. **사용자 손, 따로 셈:** G4. **가점:** G5, G8. 봉인(R-9)하는 줄은 해시를 이 표에 적어요. 측정 줄은 판 고정 뒤이고 R-1·R-5·R-6(규칙 9)을 따라요. 증거는 `test/logs/gate3/<tgz sha256 앞 12자>/G<n>/`, 봉인 파일은 `docs/gate3/`.

| ID | 할 일 | 소유 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|---|
| G1a | G1 앱 고르는 규칙을 빌드 탐침 전에 봉인 | 조정자: `docs/gate3/G1-SELECTION-RULE.md` | 없음 | R·A 조정자 | 탐침 전 커밋, 해시를 이 문서에 | 끝남(`6b1648f`, sha256 `839216af8364594b2609da4b2efe5cfbdbecd7cf69d6c201f1e42839e2656747`) |
| G1b | 빌드 탐침: 후보 10개를 그대로 SDK 6 / 옮겨서 빌드 / 빌드 안 됨으로 가름(앱당 옮기기 30분, 전체 반나절 상한), 고른 4(+2)개, 도달 범위 숫자 | PROBE: `docs/gate3/G1-PROBE.md`, `docs/gate3/probe-logs/` | G1a | R PROBE · A 조정자 · I 사용자(멈추는 선 5 카드) | G1 규칙 7절의 표가 다 참, 빌드 3개 미만이면 사용자 카드 | **끝남**(`1d24eaa`, 합침 `78180c8`): 자격 7곳, 빌드 6(그대로 2, 옮김 4), 도달 범위 **2**. G1 네 곳 capacity-exchange(옮김)·shielded-chips·battleship·sotto(옮김), 늘린 목표 marketplace·blindcartel(옮김). 멈추는 선 5 안 걸림. 옮긴 앱 이식 diff 다섯은 `98d2b69`에서 해시 고정(`docs/gate3/SEALS.md`, 파일은 프로젝트 파일 `call-guard-gate3-seals/probe-diffs/`, P5 라) |
| G1 | G1 측정(**본 앱에서의 동작 확인**. 네 곳 모두 본 앱: capacity-exchange·sotto는 DAPP-SCAN, battleship·shielded-chips는 "봄(audit 규칙, `0a81547`·`d92ba13`)". 일반화는 P2·P3·P4로만): 맥락 없는 통합자가 tgz + README로 고른 앱마다 vault + guard를 끼움, 세 장면 × 5회, 끼우기 전 유실 재현, 키에서 다시 만들기 칸, 한 앱은 Preview(옛 C15·M4·V5를 합침). **4판: T5로 돌려요**(세 팔 B0·B4·CG, 남이 쓴 장면 5개, 무작위 시각, 합친 160회, 봄/안 봄 칸) | 측정 갈래(판 고정 뒤 정함): `test/thirdparty/**`, `test/logs/gate3/*/G1/` | G1b, 판 고정, **T3 통과**(D-17), T5a, T5c | R 새 맥락 Opus("가상 통합자(AI)") · Sonnet 반복 · A 조정자 | 기준 5절 G1과 G1 하한, 덧붙인 줄 G1+가–바(T5) | 대기. 지금까지 G1 앱에 call-guard를 끼운 적 없음(`test/thirdparty/`·`test/logs/gate3/` 없음, 코어에 앱 이름 0건. 규칙 13 나) |
| G2a | G2 이름표 절차(누가 붙이고, 닫힘이 무엇이고, 어떻게 합치고 봉인하나) | CRIT3: `docs/gate3/G2-LABEL-RULE.md` | 없음 | R CRIT3 · A 조정자 | 절차 파일 커밋, 이름표 전 | 끝남(CRIT3 갈래 `091b540`. 지금 파일 sha256 `8daebdc986e1545652f956a842f4b179f0acca91b8f6d7719ac52e951748de62`, `091b540` 뒤 안 바뀜) |
| G2b | 자르는 결정 기록: D-15에 **남은 묶음 목록**과 묶음마다 "무엇을 하는가" 3–5줄(행 번호·분류 문자 없이) | 조정자: 이 문서 D-15, 이름표 묶음 | G2a, 사용자 승인한 자르는 순서 | R·A 조정자 · C 사용자 | 목록이 D-15에 있음 | **끝남**(`43c3694`): `docs/gate3/G2-BUNDLES.md`(sha256 `d2bc2a01…`, 남은 6, 내린 4) |
| G2c | 이름표 붙이기와 봉인: Fable과 Codex가 따로 47행, 둘 다 `in`만 `in`, 세 파일 해시 | 조정자: `docs/gate3/G2-*.md` | G2b, 판 고정 전 | R Fable · R Codex(**사용자 손**) · A 조정자 | G2 규칙 6절 순서대로 봉인, 해시를 이 줄에 | 대기 |
| G2 | G2 측정(4판: 보고 이름 "설계 목표 달성률"): `in` 행 닫힘 증거(실제 앱, 최소 재현 따로)를 세 팔(B0·B4·CG)로, `out` 행을 README 한계에 행 번호로 | G1 측정 갈래 + 최소 재현은 다른 세션, README 한계 줄은 E6 | G2c, G1(T5) | R 측정 갈래 · A 조정자 | 기준 5절 G2 (가)(나)(다), G2+가·나 | 대기 |
| G2d | (4판, P4) G2 새 저장소 줄: DAPP-SCAN 밖 저장소 ≥8곳을 미리 적은 검색 규칙으로 뽑음(같은 틀 갈래는 한 곳), 독립 세션이 같은 방법으로 빈틈 행을 만들고 Fable·Codex가 같은 이름표 규칙으로 `in`/`out`. 소스만 읽음 | 정할 갈래(call-guard 문서를 못 본 독립 세션) + 이름표는 G2c와 같은 둘: `docs/gate3/G2-NEWREPO-*.md` | 검색 규칙 봉인이 먼저, G2c와 같은 때 | R 독립 세션 · R Fable · R Codex(**사용자 손**) · A 조정자 | 기준 5절 G2+다: 본 47행과 새 행의 `in` 비율을 나란히(합격선 없음). 있을 때만 "처음 보는 앱" 문장 | 대기(갈래 안 정함) |
| G3a | 대조군 `official-best-real` 작성: 새 맥락, call-guard를 안 봄, 4시간, 공식 도구 + 직접 일지 허용, 줄 수·시간 기록 | G3(격리 갈래) | 없음 | R G3(Opus 새 맥락) · A 조정자 | 코드와 작성 기록이 조정자에게 옴 | **끝남**: 37분 42초, 소스 465줄, example-counter `273f083`. 과제문 원문은 `docs/gate3/G3-TASK.md`(sha256 `b1fa5abc…`, `98d2b69`) |
| G3b | 적격 확인과 봉인: 정상 호출·새로고침을 M3 두 앱(안 정해졌으면 대조군을 쓸 때 받은 앱)에서 각 5회 잃음 0, 넘으면 봉인 | 조정자가 다른 세션에 맡김(작성자 아님) | G3a, 판 고정 전 | R Sonnet 실행 · A 조정자 · I 사용자(떨어지면 카드) | 봉인 해시를 이 줄에, 떨어지면 봉인 안 함 | **봉인 끝남, 적격 확인 부분.** 봉인 `e7e05e5`, `docs/gate3/g3-control/SEAL.md`, 해시 `13e1658389fa4f9fc7af54fe7022f4d189bc565214118a5aa523f43112922a50`(오늘 다시 계산해 같음). 봉인이 독립 확인보다 먼저였어요(기준 글과 순서가 다름, 6절 대기열). 독립 확인(조정자 기록, 원자료는 저장소에 없음): devnet 정상 호출 **3/3**, 제출 직후 종료 **3/3** 잃음 0, 새로고침은 **가짜 망에서만**. 기준(정상·새로고침 각 5회)까지 정상 2회, devnet 새로고침 5회가 남아요. T3 전에 채워야 해요 |
| G3 | G3 측정: D3 격자에 넷째 구현 + 중립 상황, 실제 devnet, 나은 칸·나쁜 칸, 줄 수 비교. **4판: T3로 돌려요**(판 고정 뒤 첫 측정, 팔 B0·B3·B4·CG, BENCH 전부 + 남 + 대조군 편 + 상류) | D3 갈래 | G3b(남은 회차 포함), D0, BENCH 봉인, T5a·T5b 봉인 | R Sonnet 반복 · Opus · A 조정자 | 기준 5절 G3, 덧붙인 줄 G3+가–마. 멈추는 선 4·7이면 사용자 카드, 그 뒤 측정 안 함 | rc2로 잼: **FAIL**. 5판(G3′)은 아직(T3 줄) |
| G4a | 사람 개발자 모집 초안(한국어·영어)과 과제 묶음 개요 | CRIT3: `docs/outbound/G4-RECRUIT.md` | 없음 | R CRIT3 · A 조정자 · I 사용자 | 초안, 보내지 않음 | 끝남(CRIT3 갈래 커밋, 보내지 않음) |
| G4b | 모집·발송·진행: 사람 2명(사용자 아님), README만, 60분 | **사용자** | G4a, 판 고정(tgz) | R 사용자 · C 조정자 | 기준 5절 G4, 진행표·막힌 곳 커밋 | 사용자 |
| G5 | (가점) 처음 보는 저장소 10곳에서 audit: 규칙 봉인 뒤 시험용 뽑기, Sonnet 정답지 둘, 갈리면 Fable | P2 계열 | audit 숫자를 덱에 쓰기로 할 때만 | R Opus 규칙 · Sonnet · Fable | 정밀도·재현율 각 ≥70% | 대기(⑥ 내림, D-15) |
| G6a | G6 장면 `in`/`out` 봉인(#807, #1690 동시 호출·마이그레이션, #1807 / #1690 배포 경로 `out`, #1232 본문 전 `out`), 본문을 읽었는지 표시 | G6P: `docs/gate3/G6-SCENES.md` | C31(상류 감시)과 겹침 확인 | R G6P · A 조정자 | 판 고정 전 봉인, 해시를 이 줄에 | **끝남**(`4067787`, 합침 `bafb9e6`, sha256 `20b8f5931b5e2582335c0c44fe6a8c62fc0673cb5045f216e82e600e87d70983`): `in` S1·S2·S3·S5, `out` S4·S6·S7. 본문은 요약으로만 읽음(원문 대조 전). **S3는 봉인대로 `in`, 위험 표시(D-18)** |
| G6 | G6 측정: 공식 SDK로 재현 1회 이상, call-guard로 5회 닫힘, M1 시각으로 위험 구간 중앙값·범위. 4판: 세 팔(B0·B4·CG), T5와 같은 때. S3는 측정 전에 SDK 6의 마이그레이션 호출 이름·인자를 소스에서 확정 | 투표 장치 갈래(BR2 계열) | G6a, D0, D1, T3 통과 | R 미정 · A 조정자 | 기준 5절 G6, G6+가·나. S3를 재현하지 못하면 G6 미통과(봉인대로) | 대기 |
| G7 | G7 측정(옛 S4·V5·D5): 앱마다 numstat, 시간, gzip 묶음 증가, 호출 시간 20회 중앙값 차이, Preview 5%. 4판: T6으로, 직접 구현 6개의 시간·줄 수를 같이 | Sonnet 측정 갈래 | G1(T5), T2a | R Sonnet · A 조정자 | 기준 5절 G7, G7+가 | 대기 |
| G8 | (가점) lab 격자를 #1746 draft 가지에 어댑터로, 결과는 `docs/outbound/` 초안까지 | C21·C31 주인 | C21 | R Opus | 어댑터 ≤50줄, 못 돌린 칸 0 | 대기 |
| G9 | G9 기록 칸: G1·G3·M3의 call-guard 회차 전부에 사람 개입과 다음 호출까지 시간. lab 쪽 개입 수 칸은 LAB3가 먼저 넣음. 4판: T3·T5 회차에서 B4 쪽도 같이 적음(G9+가), 판정은 T6 | LAB3(lab 칸 기록), D3·G1·G3 장치, 검사기(T-CHK) | LAB3 | R LAB3 · 측정 갈래 · A 조정자 | 기준 5절 G9, G9+가 | lab 칸 끝남(`e6cc40f`, 합침 `2fc5dbc`: 칸마다 사람 개입 수) · 측정은 대기 |

### T. 3단 당위성 시험 (4판, 사용자 승인 2026-12-21 "설계 전체(T0~T6)"·"권고안 전체 적용")

기준은 COMPLETION-CRITERIA-V2 5절 끝 "3단 당위성 시험 T0–T6"과 R-11–R-13이에요. T3·T5·T6은 G 줄을 품어요(T3 = G3, T5 = G1·G2·G6, T6 = G7·G9). 그 측정은 위 G 묶음 줄에서 하고, 여기에는 가리키는 줄만 둬요. G 번호와 G 합격선 글은 바꾸지 않았어요. 조이는 곳은 기준 문서의 덧붙인 줄(`G1+가` 등)이에요. 상태는 `ba482d2`의 git으로 확인했어요.

| ID | 할 일 | 소유 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|---|
| T-PRE | TEST-DESIGN 2판의 가설·합격선을 해시로 고정(사전 등록) | CRIT4: 기준 문서 5절 끝 | 없음 | R CRIT4 · A 조정자 | 해시가 기준 문서에 있음 | **끝남**(이 커밋): sha256 `2d5939904440b2a60dd9f057abb2a29b60b4277ff2f9ce8ba520f78bd029497c`. REVIEW는 `9b8c964f…`. 두 파일은 저장소 밖(프로젝트 파일)에 있어요. 저장소에 사본을 둘지는 조정자가 정해요 |
| T-BENCH | `docs/gate3/BENCH.md`: 격자 6 × 7 × 4 = 168칸 + 정상 4칸, 뺀 조합과 이유, 출처별 장면 목록(격자·겨냥·남·대조군 편·상류), 길이 2 넓히는 규칙, 씨앗 | LAB4 | 없음 | R LAB4 · A 조정자 · C Fable | 판 고정 전 봉인, 해시를 이 줄에 | 진행(열째 물결 LAB4) |
| T-CHK | 검사기: `runs.jsonl`만 읽고 회차 낱말(`ok`/`lost`/`double`/`stuck`/`incomplete`/`unverified`)과 칸 판정을 냄. 조작 쪽과 코드를 나눔(R-13) | LAB4 | T-BENCH | R LAB4 · A 조정자 | 측정 전 해시 고정 | 진행(LAB4) |
| T-GRID | lab에서 BENCH 격자를 팔 전부(B0, B1, B3, B4, B5, CG, CG−x)로 칸마다 10회 돌리는 실행기 | LAB4: `lab/**` | T-BENCH, T-CHK | R LAB4 | 격자 전부 한 바퀴, 못 돌린 칸 0 또는 이유 | 진행(LAB4) |
| T0 | 시험기 타당성: E2E 깨짐 6건(수정 전 판: E2E는 `db4f162`, 고침 전 마지막 판 `43c3694`), 3군 A·B 12/12, 상류 S1·S2·S3·S5, 망가뜨린 guard 5종을 lab이 재현 | LAB4 | T-GRID | R LAB4 · A 조정자 | 기준 T0. 못 잡은 종류는 README 한계, lab 숫자 대신 devnet | 진행(LAB4) |
| T1 | 문제가 실제로 생기는가: G1 네 곳 × 끊김 6 × B0·B1 × 10회 = 480회, 위험 구간, B2 분류 | T1(격리, call-guard 모름, 규칙 13) | G1b, 이식 diff 봉인 | R T1 · A 조정자 · I 사용자(미통과면 카드) | 기준 T1 (가)–(라). 개발 쪽에는 합격 여부·합친 숫자·원자료 해시만 | **끝남, 통과**(고정 전, call-guard 없이). 480회: B0 잘못 126/240, B1 124/240(앞 196회 56/90·65/106, 다시 만든 장치의 284회 70/150·59/134). (가) 4/4 앱, (나) 25/40, (다) 54/80, (라) 앞 판정 그대로. 해시는 `docs/gate3/SEALS.md`. 있는 앱 넷의 이야기이고 개발자 일반이나 실제 빈도가 아니에요 |
| T2a | 직접 구현 다섯 쓰기: 봉인한 G3 과제문 글자 그대로, 1–3 Opus · 4–5 Sonnet, 2026-12-21 14:59–15:44 UTC | 조정자가 격리 세션에 맡김: `docs/gate3/t2-diy/` | G3-TASK 봉인 | R 새 맥락 5명 · A 조정자 | 다섯 다 봉인, 해시를 SEALS.md에 | **끝남**(`98d2b69`, diy5는 `ba482d2`에서 통합 diff로 바꾸고 해시 고침). 해시는 `docs/gate3/SEALS.md` |
| T2b | 직접 구현 여섯(diy1–5 + `official-best-real`)의 적격 확인: 정상 호출·새로고침 각 5회 잃음 0, 못 넘으면 "기본 미달" | 작성자 아닌 세션 | T2a | R Sonnet · A 조정자 | 구현마다 회차 기록 | 대기 |
| T2 | 직접 구현 측정: M3 두 앱, BENCH 격자 전부(lab) + devnet 확인 | 측정 갈래 | T2b, **T3 통과** | R Sonnet 반복 · Opus · A 조정자 | 기준 T2 (가)(나) | 대기 |
| T3 | = G3(위 G 묶음 G3 줄). 판 고정 뒤 첫 측정 | — | — | — | 기준 T3 | rc2로 잼: **FAIL**(나은 칸 0, `docs/gate3/T3-RESULT.md`). 기준 5판(G3′)으로는 아직 안 잼 |
| T4 | 제거 실험: CG−① 제출 전 기록, −② TTL 판정, −③ 탭 사이 잠금, −④ vault 세대·읽기 오류, −⑤ portable 진행 중 호출·망·계정 판정. lab 격자 전부 × 10회 | LAB 계열(L4의 망가뜨린 guard를 고쳐 씀) | T-GRID, **T3 통과** | R Opus · A 조정자 | 기준 T4. 0칸 부품은 가치 문장에서 내림 | 대기 |
| T5a | 남이 쓴 장면: G1 앱마다 5개. 앱 소스만 보고 call-guard 문서·불변 조건·시험 목록을 못 본 독립 세션 | SCN-APP(격리) | G1b | R SCN-APP · A 조정자 | 앱마다 5개, 판 고정 전 봉인(BENCH에 넣고 해시) | 진행(열째 물결 SCN-APP) |
| T5b | 대조군 편 장면 4개: 대조군 README·LIMITS만 본 독립 세션이 "대조군이 이길 만한 장면"을 씀 | SCN-CTRL(격리) | G3a | R SCN-CTRL · A 조정자 | 4개, 판 고정 전 봉인 | 진행(열째 물결 SCN-CTRL) |
| T5c | B4(`official-best-real`)와 B1(경고·로딩)을 G1 앱에 붙이기(P2 세 팔). 옮긴 앱은 봉인한 이식 diff 위에서 | call-guard를 모르는 세션(B1은 T1 갈래 안) | G1b, G3b | R 새 맥락 · A 조정자 | 앱마다 붙인 diff 봉인, call-guard 미사용 | B1은 T1 안에서 진행 · B4 붙이기 대기 |
| T5 | = G1·G2·G6(위 G 묶음 줄). 세 팔, 남이 쓴 장면, 합친 160회 | — | T3 통과 | — | 기준 T5 | 대기 |
| T5d | 판 고정 뒤 적대적 E2E 한 번(P9). 새 깨짐 수를 3단 보고에 그대로, 고치고 다시 세지 않음 | E2E 스레드(맥락 없는 세션) | 판 고정, T3 통과 | R 새 맥락 · A 조정자 | 보고서 한 장, 깨짐 수 | 대기 |
| T6 | = G7·G9(위 G 묶음 줄) + G7+가(직접 구현 6개와 줄 수 비교) | — | T5, T2a | — | 기준 T6 | 대기 |
| F0 | 판 고정 준비: 적대적 E2E 깨짐 6건 고침 | S7 · PORT2 · FLOW2 | — | R 각 갈래 · A 조정자 | 6건마다 고침 커밋과 회귀 시험 | **6건 고침 커밋 합쳐짐**: 깨짐 1·2(flow) `9bf0dc0`, 3(portable A→B→A) `b2fe1f5`, 4·5·6(지갑 거절, 확인 없는 kept, devnet 재시작) `3eb04c8`. `98d2b69` 메시지 기준 `npm test` 등 종료 코드 0. tgz 해시·E2 확인은 아직이라 판 고정 전이에요 |

**P5 (가) 탐침 커밋 뒤 코어 커밋과 출처**(규칙 13, `git log 78180c8..ba482d2 -- src vault portable`로 확인):

| 커밋 | 때(UTC) | 바꾼 곳 | 메시지에 적힌 출처 | G1 앱 출처? |
|---|---|---|---|---|
| `3eb04c8`(S7) | 12-21 14:24 | `src/guard.ts`, `src/core/decide.ts`·`invariants.ts`·`types.ts`, `src/chain/indexer.ts` | 적대적 E2E F1(지갑 거절, 보고서 깨짐 4, 불변 조건 I35), F2(확인 없는 `kept`, 깨짐 5, I31), B1(devnet 재시작, 깨짐 6, I14) | 아님 |
| `b2fe1f5`(PORT2, 합침 `e5500b2`) | 12-21 13:32 | `portable/import.ts`·`relation.ts`, `vault/README.md` | 적대적 E2E f1(백업 A→B→A, 깨짐 3), `vault/README`는 E2E vault f5 | 아님 |
| `31d2578`(CLAIMS, 합침 `91e332f`) | 12-21 11:55 | `vault/README.md`(문서만) | E2E·불변 조건 번호 없음. 내용은 FABLE-JUDGE-GRID 3.1의 주장 내리기. 쓴 때는 탐침 커밋(`1d24eaa`, 12:17)보다 앞, 합친 때는 뒤 | 아님 |

- 코어 밖 참고: `9bf0dc0`(flow, E2E 깨짐 1·2와 f4), `abdbce8`(ui, I32 다), `42315a4`(playground, lab 가짜 체인 맞춤), `7aeef43`(로그만). 모두 G1 앱 이름이 없어요.
- `src/`·`vault/`·`portable/`에 G1 앱 이름은 0건이에요. 이름이 나오는 곳은 탐침 전 커밋의 `lab/subjects/memory-sdk.ts` 주석(`fd62c43`)과 `test/audit.eval.ts` 커밋 표(`c5ea56a`·`752c141`)뿐이에요. 그래서 "개발용"으로 내릴 앱은 지금 없어요.
- **G1 앱 "봄" 정정(2026-12-21).** battleship·shielded-chips는 **봄(audit 규칙, `0a81547`·`d92ba13`)**이에요. 두 커밋(2026-12-20 20:52·20:55 UTC)은 G1 탐침 병합 `78180c8`보다 먼저이고, 개발 갈래(같은 Claude 세션, audit 갈래 C32·C3b)가 두 앱의 파일과 줄을 규칙 예로 썼어요. capacity-exchange·sotto는 DAPP-SCAN에서 본 앱이라 **G1 네 곳 모두 본 앱**이에요. G1은 "본 앱에서의 동작 확인"이고 일반화 주장에 쓰지 않아요. 일반화는 P2·P3·P4로만 말해요. N1 행은 battleship·shielded-chips에서 본 행이라, 가치 주장은 그 두 곳을 뺀 숫자로 해요. battleship 행에는 "같은 게임 구조 장면"(`docs/gate3/BENCH-SURVEYED.md` H13·H14) 표시를 붙여요.

**P5 (나)(다)(라):**

- (나) 지금까지 G1 앱에 call-guard를 끼운 적이 없어요. `test/thirdparty/`·`test/logs/gate3/`가 없고, 탐침 diff 다섯은 이식만 담았어요.
- (다) 개발 갈래에 `g3-control`을 준 적은 없어요(조정자 기록). 그런데 대조군은 `e7e05e5`부터, 직접 구현 다섯은 `98d2b69`부터 같은 저장소에 있어서, 그 뒤 갈래(S7, PORT2, FLOW2, UIFIX, G6P, 열째 물결)가 읽지 않았다는 것을 보일 수 없어요. 기준 문서 5절 끝 위협 표에 "격리를 증명할 수 없음"으로 적었고, 결과 보고에도 그대로 옮겨요. 앞으로 개발 갈래 지시문에 읽기 금지 한 줄을 넣어요(규칙 13 다).
- (라) 옮긴 앱 이식 diff 다섯(blindcartel, capacity-exchange, marketplace, seabattle 부분, sotto)은 `98d2b69`에서 해시로 고정했어요(`docs/gate3/SEALS.md`, 파일은 프로젝트 파일 `call-guard-gate3-seals/probe-diffs/`). **끝남.**

**REVIEW P1–P9 → 이 문서 줄:** P1 → 1절 3단 순서·G3·T-BENCH / P2 → G1·G2·G6 세 팔, T5c / P3 → T5a / P4 → G2 이름, G2d / P5 → 규칙 13, 위 표 / P6 → T-CHK(씨앗·무작위 시각), G1 합친 160회 / P7 → G1 결과표 "봄/안 봄" 칸 / P8 → E6(주장 문구, 기준 2절 4판 표) / P9 → T5d.

### E. 검토와 관문

| ID | 할 일 | 의존 | RACI | 끝 기준 | 상태 |
|---|---|---|---|---|---|
| E1 | 2단 기준 문서 `docs/COMPLETION-CRITERIA-V2.md`(옛 W5): 1단 = Astra 5-1–5-4 + 5-5(I30–I35), 2단 = 필수 30(M1·M3·M4 조임) + 확장 묶음 ①③④ 끝 기준. 주장 범위 규칙. CRITERIA-V2의 "안쪽은 낮지 않다" 정정. `CODEX-ASTRA-TRIAGE-2.md`. **조임:** 1단에 **5-6 독립 설치**(D0b, D-6), 5-5에 I32 조임·I28-1b·I36·A15 포함. 증거 폴더 형식 `test/logs/release/<tgz sha256 앞 12자>/`(`manifest.json`: 앱·후보 커밋, tgz sha256, 환경, 명령 / `adoption.md`: 시작·종료 시각, 도움·개입, 파일별 `git diff --numstat`, 새 파일·잠금 파일 따로 / `runs.jsonl` / 비밀 뺀 실행 로그). R-6 | D | R D · C Fable | 합격선 숫자가 D 전에 적힘 | 끝남(2fb6218) · 조임 끝남(23adcf0: R-8, 5-6 독립 설치, L7 대상 6 × 18장면) · 3판 끝남(CRIT3 갈래 커밋: 3단 G1–G9, 2단 필수 27·묶음 17, R-9·R-10, 멈추는 선 4·5, 주장 표) |
| E2 | Fable 코드 검토 0.1.1(A·B 묶음, B7–B9 포함) | B2 | R Fable · A 조정자 | 필수 0 | 끝남 (FABLE-REVIEW-G `0848ea5`, 필수 4 고침 `39b1e63`·`ada94e7`; 다시 돌리기도 끝남 `934b23a`: model 30000개 위반 0, 변이 이름 12/12 + 덤 73/73. 조정자 기록이고 로그 파일은 저장소에 없음; CI가 73/73을 요구. X66–X69를 더한 뒤 CI는 덤 77/77을 요구해요(`6b1648f`)) |
| E3 | 개발 종료 관문 판정 | E2, D0, D0b | R Fable(독립) | 5-1–5-6 통과 → "#807 참고 구현과 시험" 주장 가능 | 대기 |
| E4 | 확장 묶음 Fable 검토(C2 계약 1회, 묶음 끝 1회씩) | 각 묶음 | R Fable | 묶음별 필수 0 | 대기(C2 개정 뒤 첫 검토) |
| E5 | 제출 관문 판정 | D1–D6, E4 | R Fable(독립 채점) | 필수 27 중 n·묶음 17 중 m·가점 k 보고(3판, 옛 30·18), 미통과는 그대로 미통과 | 대기 |
| E6 | 문서·덱·영상(옛 W15, 덱 초안 15장 재작성). **4판:** 가치 문장은 기준 2절 4판 표(TEST-DESIGN 6절, P8)대로. "처음 보는 앱"은 G2d 숫자가 있을 때만, "닫음" 수는 "CG만 닫음"을 붙여, T1·T3 미통과면 "#807 참고 구현과 시험"까지. **M6:** README 경계 표에 4줄(공식 내보내기·가져오기, #1746(외부 draft), #1807·#1883(오류에 동봉), 지갑 `classifySubmissionFailure`). "쓰지 않을 표현"에 "공식에 백업이 없다", "공식이 #1746을 만들고 있다", "Midnight에 저장소가 없다" 추가 | E5 숫자, E7 결과(가치 주장은 3단 값만, 3판) | R Opus 글 · Sonnet 숫자 대조 · Fable 검토 | 숫자마다 로그 경로, 쓰지 않을 표현 0건, 가치 주장마다 통과한 G 줄 | 대기 |
| E7 | **3단 가치 관문 채점(3판)**: Fable과 Codex가 같은 묶음을 따로 채점, 줄마다 낮은 쪽, 합친 표 `docs/gate3/SCORE-<12자>.md`. 묶음과 지시문은 `docs/gate3/SCORING-PACKET.md`. **Codex 실행은 사용자 손이라 묶음을 만들기 전에 사용자에게 먼저 물어요** | G1–G3·G6·G7·G9 측정, G4 결과, E3 | R Fable(새 맥락) · R Codex(**사용자 손**) · A 조정자 | "3단 필수 g/6 · 사람 h/1 · 가점 k (G1 하한) · 당위성 T t/7", 갈린 줄과 양쪽 이유, 멈추는 선 4–7. Codex를 못 받으면 "Fable 단독 채점"으로 적고 사용자 카드. **4판:** 채점 묶음에 BENCH, 검사기, 직접 구현 봉인, T0–T2 원자료, 덧붙인 줄 결과를 더해야 해요(`SCORING-PACKET.md` 주인이 고침, 이 갈래 파일 아님) | 묶음 틀·지시문 끝남(CRIT3 갈래 커밋) · 채점 대기 |

## 3. 결정 기록 (조정자가 정함, 되돌릴 수 있음)

- **D-1** 저장은 됐고 일지 삭제만 실패하면 성공 반환 + `journal:'kept'`(지금은 `CallNotStoredError('offline')`). 이유: 저장된 호출을 "저장 안 됨"이라 부르면 앱이 다시 보내게 유도해요. 공개 전이라 영향받는 사용자 0. (Fable 8229cb2 7절 권고)
- **D-2** `resolve`·`discard`에 `seen` 필수. 이유: 오래된 확인창이 후속 거래를 덮는 경로(1-4)를 막는 유일한 방법. 시험 71줄 고침은 S가 함. (81654d1로 조임: `drop`도 저장값 해시 확인, `resolve`는 재판정)
- **D-3** 제출 관문에 확장 묶음 중 ①vault ③portable(내보내기·가져오기) ④lab을 넣고, ②flow ⑤ui ⑥audit은 가점·자르는 순서 대상으로 둬요. 이유: FINAL-PLAN이 ①③④를 "자르면 1차안 크기로 돌아감"으로 지정했고, 사용자 요구가 "범위가 작다"였어요.
- **D-4** `src/`를 S와 J 두 주인으로 나눔. 이유: Fable이 W7(저장소 계약)을 W1과 병렬 가능으로 판정, 파일이 안 겹침.
- **D-5** 갈래는 push하지 않고 조정자가 합쳐 push. 이유: 같은 가지에 여러 갈래가 동시에 push하면 거절·덮어쓰기가 생겨요.
- **D-6** 독립 설치(D0b)를 개발 종료 관문 5-6에 둬요. 이유: "#807 참고 구현" 주장의 최소 근거이고, 관문을 올리는 쪽이에요. (FABLE-81654d1 1절 3절)
- **D-7** (2026-12-24에 앞당겨 만들었어요: 시작 길의 `cg.deploy`, I60–I65, [START-DETAILS](START-DETAILS.md#계약-배포). 아래는 그때의 결정이에요.) 배포 중 끊김 보호(배포 일지)는 **0.2로 미뤄요**. 이번에는 닫기 경고(C10)와 audit 규칙(C32)만. 이유: `src/` 작업이고 서명 키를 일지에 넣어야 하며, 공식이 지금 손대는 자리(#1807, #1883)예요.
- **D-8** 밖으로 나가는 새 초안 셋(#1746 메모 C31, mnkit 템플릿 변경안 C27, skill 상류 제출 C30)은 **초안까지만** 만들어요(규칙 8).
- **D-9** vault 기본은 **공식 Level 저장소 감싸기**(M1). 이유: 탐침 C1에서 Level이 Chromium에서 잘 되고 빈틈은 탭 사이 잠금과 첫 쓰기 경합뿐이었어요. 자체 저장소는 C20이 "못 감싼다"를 보일 때만.
- **D-10** B8의 끝 기준은 CONTRACTS 장면 18을 따라요: 결과 ∈ {`stored`, `pending`, `undecidable`}, 시대를 넘은 버림은 없어요(착지는 그대로 저장). 옛 끝 기준 "다른 시대면 쓰기·삭제 0"은 착지까지 막아서 바꿨어요. COMPLETION-CRITERIA-V2 L7의 장면 18 합격도 같아요.
- **D-11** vault 준비(staging)에 메모리 수준 devDependency 하나를 승인해요.
- **D-12** ui의 `failed` 화면을 뺐어요(Fable 필수 6, `docs/product/FABLE-REVIEW-CONTRACTS.md`).
- **D-13** flow의 의도(`IntentStore`)는 비공개 상태 대신 그 **해시**를 적어요(시작 때 저장 상태의 해시, 일지의 `prevHash`와 같은 종류). CONTRACTS 0.7과 맞는다고 판단했어요: 일지가 이미 `prevHash`를 지속 저장하고 있어서, 의도의 해시는 새로운 종류의 값을 밖에 두지 않아요. 평문 비공개 상태는 의도에 없어요. **E4에서 Fable에게 확인받을 항목으로 올려 둬요.**
- **D-14** 공식 Level 저장소(`@midnightntwrk/midnight-js-level-private-state-provider`)는 **선택 동료 의존성**(`peerDependenciesMeta.optional`)이고, `memory-level` 3.x는 **실행 의존성**이에요(D-11의 devDependency를 올림). 이유: `.` 진입점만 쓰는 앱은 Level 저장소가 필요 없고, `./vault`·`./portable`을 쓰는 앱만 직접 설치해요. vault의 임시 저장소(`archive()`, `deviceSecret()`)와 portable의 가져오기 검사는 실행 때 `memory-level`을 써요.
- **D-15(3판, 사용자 승인 2026-12-21)** 완료 기준 3판의 "권고안: 가치 필수 6개"를 따라요. 3단 G1·G2·G3·G6·G7·G9는 필수, G4는 사용자 손으로 따로 세고, G5·G8은 가점이에요. 기능 묶음은 FINAL-PLAN의 자르는 순서대로 **지금** 내려요: ⑥ A·B 밖 규칙, ⑤ React, ③ 이동 모드, ② `flow`. 이미 만든 부분은 그대로 두고, G 관문에 필요하고 싼 일 말고는 새 일을 하지 않아요(2절 C 묶음 끝 표). **남은 묶음 목록**(G2 이름표의 입력)은 `docs/gate3/G2-BUNDLES.md`에 적었어요(G2b 끝남): 남은 6 = 본체, vault, portable 내보내기·가져오기, lab, ui core·시연 화면, audit 기본 규칙·doctor. 내린 4 = flow, React 부품, 이동 모드, audit 추가 규칙. 그 목록이 적히기 전에는 G2 이름표를 붙이지 않아요.
- **D-16(3판)** 3단 채점과 G2 이름표는 Fable과 Codex 둘이 따로 해요(규칙 10, COMPLETION-CRITERIA-V2 R-10). Codex는 사용자 손으로 돌리고, 우리는 묶음과 지시문만 준비해요. 이유: 기획 문서와 2단 채점이 모두 Fable이라 "기획한 쪽이 채점했다"는 반론(3판 K13)을 막을 수 없어서요.
- **D-17(4판, 사용자 승인 2026-12-21)** "권고안 전체 적용"(REVIEW P1–P9)과 "설계 전체(T0~T6)"(TEST-DESIGN 2판)를 따라요. TEST-DESIGN이 P1–P9를 품고 대신해요. (가) 3단에 당위성 시험 T0–T6을 더하고, T3 = G3, T5 = G1·G2·G6, T6 = G7·G9로 이어요. (나) G1–G9의 번호와 합격선 글은 그대로 두고, 조이는 곳은 덧붙인 줄(`G1+가` 등)로 따로 판정해요(기준 R-11). g/6은 G 줄로 세고, 가치 문장은 T 결과로 써요. (다) 순서는 1절 4판: T0·T1이 판 고정 전 관문, T3가 고정 뒤 첫 측정. (라) 멈추는 선 6(T1 미통과)·7(T3 미통과)이면 그 뒤 시험을 돌리지 않고 주제 카드. (마) 옮기며 CRIT4가 정한 것 셋(조정자 확인 대상): T5 판정은 TEST-DESIGN 글대로 G1과 G1+가로 하고 G2·G6은 같은 실행에서 각 G 줄로 판정 / T 판정의 "틀림"은 3단 공통 낱말의 넓은 "틀린 판정"을 씀 / T4에서 내린 부품은 가치 문장에서만 빼고 봉인한 G2 묶음 목록·이름표는 안 바꿈. 이유: G3가 주제를 가르는데 가장 비싼 G1 뒤에 묶여 있었고, 빈틈 목록·장면·비교 대상·공개 시점이 표본 안이라는 검토(REVIEW 2·3절)예요. 드는 일은 약 7–10.5일, 달력으로 3–4일 늘어요(추정).
- **D-18(4판)** G6 S3(#1690 마이그레이션)는 봉인대로 `in`에 두고 "위험" 표시를 달아요. 봉인 파일이 스스로 위험을 적었고(SDK 6의 마이그레이션 호출 이름·인자 미확정), 재현하지 못하면 G6가 미통과예요. 봉인을 고쳐 빼는 길(R-9: 새 파일 + 사용자 카드)은 쓰지 않아요. 측정 전에 SDK 소스에서 호출을 확정하는 일은 G6 줄에 붙였어요.
- **D-19(사용자 승인 2026-12-21 "call-guard 유지, 관점으로 얹기")** 주제는 그대로 두고 조용한 실패를 보는 관점을 얹어요. (가) 소개 후보 문장: "오류 없이 넘어가는 순간을 실행 중에 막고, 같은 시험기로 증명해요." / "It stops the moments that pass without an error, at run time, and proves it with the same tester." (나) 새 조용한 실패를 넣는 규칙, 네 조건: ① Midnight 메커니즘 이름을 댈 수 있음 ② SDK나 도구가 오류 없이 넘어감 ③ lab에서 재현됨 ④ 정적 경고만이 아니라 실행 중에 막거나 드러냄. 넷 다면 **본체**, 재현만 되면(①–③) **audit 규칙이나 문서 한 줄**, 그 밖은 **버려요**. (다) 다른 것과 견줄 때는 "글 조언 대 실행 중 보호 + 시험기"로만 말해요. midnight-expert `56933f0`의 midnight-sdk SKILL.md는 join 덮어쓰기와 `public.status` 확인을 이미 글 조언으로 적고 있어요. (라) H13·H14는 출처 "조사 앱"(`docs/gate3/BENCH-SURVEYED.md`)이고 "나은 칸"에 세지 않아요.
- **#1746 표현 규칙:** #1746은 외부 기여자(`solarpunk1618`, 포크 가지)의 draft이고 11/25 뒤 활동·검토가 없어요. "공식이 흡수한다/만들고 있다"고 쓰지 않고 "외부 기여 draft가 같은 자리에 훅을 제안했다"로 써요.

## 4. 지금 도는 갈래 (열째 물결)

여덟째 물결은 `e7e05e5`에서 합쳤어요: PROBE `78180c8`(`1d24eaa`), LAB3 `2fc5dbc`(`e6cc40f`), FIX8 `441c28f`(`abdbce8`), CLAIMS `91e332f`(`31d2578`), CRIT3 `5ba47a6`(`091b540`). 같은 커밋에서 G3 대조군을 봉인했고, `43c3694`에서 G2b 묶음 목록을 적었어요.
아홉째 물결도 합쳤어요: S7 `3eb04c8`(E2E 깨짐 4·5·6), PORT2 `e5500b2`(`b2fe1f5`, `7aeef43`, 깨짐 3), FLOW2 `27fa6a8`(`9bf0dc0`, 깨짐 1·2), UIFIX `85121b0`(`42315a4`), G6P `bafb9e6`(`4067787`, G6 장면 봉인). 그 뒤 `98d2b69`에서 CI 변이 덤을 88/88로 올리고 T2 직접 구현 다섯·G3 과제문을 봉인하고 이식 diff를 해시로 고정했고, `ba482d2`에서 diy5 봉인을 통합 diff로 바꿨어요.

옛 여덟째 물결 표(PROBE, G3, LAB3, FIX8, CLAIMS, CRIT3)는 모두 끝났어요. 지금 도는 갈래:

| 갈래 | 맡은 ID | 격리 | worktree |
|---|---|---|---|
| LAB4 | T-BENCH(`docs/gate3/BENCH.md`), T-CHK 검사기, T-GRID 격자 실행기, T0 | 개발 쪽(규칙 13 다: `g3-control`·`t2-diy` 원본은 어댑터 말고 읽지 않음) | `/home/user/wt/lab4` |
| SCN-APP | T5a 남이 쓴 장면, G1 앱마다 5개 | **격리**: 앱 소스만, call-guard 문서·불변 조건·시험 목록 없음 | 격리(이 저장소 worktree 아님) |
| SCN-CTRL | T5b 대조군 편 장면 4개 | **격리**: 대조군 README·LIMITS만 | 격리 |
| T1 | T1(G1 네 곳 × B0·B1, 480회), B1을 앱에 붙이기 | **격리**: call-guard 모름. 개발 쪽에는 합격 여부·합친 숫자·원자료 해시만 | 격리 |
| DOCFIX | 문서 고침(조정자가 맡긴 범위, 이 두 파일 밖) | 개발 쪽 | `/home/user/wt/docfix` |
| CRIT4 | 기준 4판(COMPLETION-CRITERIA-V2), 이 문서 넷째 판 | 개발 쪽 | `/home/user/wt/crit4` |

다음 물결 후보(4절 끝난 뒤):
- **판 고정 전(1절 3단 순서 1·2):** G3b 남은 적격 회차(정상 2회, devnet 새로고침 5회), T2b 직접 구현 적격 확인, T5c B4를 G1 앱에 붙이기, G2c 이름표 봉인(Codex는 사용자), G2d 새 저장소 검색 규칙 봉인과 행 만들기, **T0·T1 판정**.
- **판 고정 → D0, D0b**(C15a 먼저), 그다음 **T3(= G3, D3와 같은 실행)**. 통과하면 T2 측정·T4, 그다음 T5(G1·G2·G6)·T6(G7·G9)·T5d, E7.
- **C4, C12(→C24), C21, C22, C28.** **S:** B5, B6. **J:** A10 조임. **C16** 나머지(F11·6c·6d). 자르는 순서 적용(D-15)으로 내린 묶음에는 새 일을 붙이지 않아요.

## 5. RACI 약어와 사람·스레드

- **조정자**(이 스레드, Opus): 모든 항목의 A(책임). 합치기·push·이 문서·`package.json`·CI.
- **S / S2 / J / D / P0–P3 / P0b / P1b / BR / BR2 / PROBE / G3 / LAB3 / FIX8 / CLAIMS / CRIT3 / S7 / PORT2 / FLOW2 / UIFIX / G6P / LAB4 / SCN-APP / SCN-CTRL / T1 / DOCFIX / CRIT4**: 4절과 예전 물결의 갈래. 자기 줄의 R. SCN-APP·SCN-CTRL·T1은 격리 갈래예요(규칙 13).
- **Fable**: 검토·채점만(C 또는 E 줄의 R, G2c 이름표). 고치지 않아요.
- **Codex**(3판, **사용자가 돌림**): 3단 채점(E7)과 G2 이름표(G2c)의 둘째 채점자. 우리는 묶음과 지시문만 준비해요(`docs/gate3/SCORING-PACKET.md`, `docs/gate3/G2-LABEL-RULE.md` 7절).
- **감시 스레드**(GPT 커밋 10분 확인): I. 새 GPT 커밋의 Fable 판단 문서를 6절 대기열에 넣어요.
- **적대적 FAQ 스레드**: B 줄의 C.
- **사용자**: D6 Lace, ~~S1 사람 시험~~ G4b 사람 개발자 모집·진행(3판), Codex 실행(G2c, E7), 밖으로 나가는 일 승인, 뒤집는 조건·중단선·멈추는 선 4–7 카드(4판: 6 = T1 미통과, 7 = T3 미통과).

## 6. 대기열 (새 지시는 여기로)

처리해서 빠진 것: Midnight 변경 점검(`MIDNIGHT-CHANGES.md`·`MIDNIGHT-ECOSYSTEM.md`) → FABLE-MIDNIGHT-QUEUE 판단으로 C2·C5–C7·C20–C32·B7–B8에 붙음(망 식별자 = C23, `classifySubmissionFailure` = C29, 6.0.0 fallible 상태 반환 = C7). 감시 스레드 81654d1 판단 → A2·A6·A9–A16·C2·C13·C15·C15a·D0a·D0b·D3·E1·R-6·D-6.

| 받은 때 | 무엇 | 출처 | 처리 |
|---|---|---|---|
| 12/21 | 비공개 작업함(PRODUCT-VALUE, Astra 81654d1) | FABLE-81654d1 5절 | **E5 뒤 재검토, 지금 범위 변경 없음.** 지금은 C2 ⑥ 화면 상태표 한 줄만. 다시 볼 조건: E5 통과 + C15에서 코어 수정 0 + 계산으로 안 나오는 작업이 실제 앱에서 하나 이상. (3판: C15는 G1로 합쳤어요. "C15에서 코어 수정 0"은 G1 하한으로 읽어요) |
| 12/21 | midnightntwrk 저장소 읽기 접근을 세션에 열지(PR 본문·형 정의 원문) | FABLE-MIDNIGHT-QUEUE 5절 3번 | **사용자** 결정. 안 열면 C20·C21은 npm 패키지 형 정의로 대신 |
| 12/21 | 같은 지갑 호출 직렬화 큐 | FABLE-MIDNIGHT-QUEUE 2.2 보류 | S가 본체 `InflightRegistry`·`CoinConflictError`와 겹치는지 먼저 답함(A9 뒤) |
| 12/21 | 보류: scope로 묶은 여러 계약 호출 지원(C20 (7)에서 지금 동작만 확인, WHEN-NOT에 적음), DUST·코인 묶임 진단(C10 문구 한 줄만), midday-sdk·Passport·1AM·Kuira | FABLE-MIDNIGHT-QUEUE 2.2 | 이번 회차 안 함 |
| 12/21 | 뒤집는 조건 2 근접: 가짜 체인에서 직접 일지 C가 39칸 중 38칸 같음. FJ 판단 뒤 사용자 카드 여부 결정 | `test/logs/lab-grid-summary.txt`, FJ | **FJ 끝남(`f0b6abd`):** 글자로는 미충족, 실질은 거의 충족. 가짜 체인 근거만으로는 C 틀린 칸 1개라 멈추는 선 3(카드) 쪽을 가리킨다고 봤어요. 처리: LAB3가 장면 19–26과 journal-c 변형을 넣고, CLAIMS가 3.1의 주장을 README에서 내리고, 판정은 실제 devnet의 D3(M3)와 G3에서 해요. 지금 사용자 카드를 낼지는 조정자가 정해요(대기) |
| 12/21 | 완료 기준 재설정 | 사용자 | **반영함(3판, CRIT3):** 사용자 승인 "권고안: 가치 필수 6개". COMPLETION-CRITERIA-V2 5절 3단 G1–G9, 2단 필수 27·묶음 17, 이 문서 규칙 10·G 묶음·E7·D-15·D-16 |
| 12/21 | 시험 방식 과적합 검토(사용자 걱정: 조사한 저장소에 맞춘 시험) → "권고안 전체 적용" | 프로젝트 파일 `call-guard-test-validity-2026-12-21/REVIEW.md` P1–P9 | **반영함(4판, CRIT4):** TEST-DESIGN 2판이 품고 대신해요. 2절 T 묶음 끝 "P1–P9 → 이 문서 줄", 기준 R-11–R-13·2절 4판 표 |
| 12/21 | 당위성 시험 설계 → "설계 전체(T0~T6)" | 같은 폴더 `TEST-DESIGN.md` 2판 | **반영함(4판, CRIT4):** 기준 5절 끝 T0–T6, 2절 T 묶음, 1절 순서, D-17, 멈추는 선 6·7 |
| 12/21 | G3 대조군 봉인이 독립 적격 확인보다 먼저였고, 독립 확인이 기준 회차에 못 미침(devnet 정상 3/3·제출 직후 종료 3/3, 새로고침은 가짜 망만, 기준은 정상·새로고침 각 5회) | G3b 줄, `docs/gate3/g3-control/SEAL.md` | **조정자 결정 대기.** CRIT4 제안: 봉인은 그대로 두고(SEAL.md 문장대로) T3 전에 남은 회차(정상 2, devnet 새로고침 5)를 다른 세션이 채움. 잃음이 나오면 기준 G3 글대로 사용자 카드. 독립 확인 원자료도 저장소에 넣어야 해요(R-3) |
| 12/21 | 격리를 증명할 수 없음: `g3-control`(`e7e05e5`부터)·`t2-diy`(`98d2b69`부터)가 개발 갈래와 같은 저장소에 있음 | 규칙 13 다, 기준 5절 끝 위협 표 | **위협으로 적음.** 앞으로 개발 갈래 지시문에 읽기 금지 한 줄. 저장소 밖으로 옮길지는 조정자가 정해요(옮겨도 지난 노출은 못 지워요) |
| 12/21 | M3·T2·T3의 "M3 두 앱"이 아직 안 정해짐. 대조군과 직접 구현은 example-counter에 붙였어요 | 기준 4.2 M3, 5절 G3, T2·T3 | **조정자 결정 대기.** BENCH 봉인 전에 두 앱(하나는 누적형)을 정해 BENCH.md에 적어야 T2·T3 어댑터를 쓸 수 있어요 |
| 12/21 | 채점 묶음(`gate3/SCORING-PACKET.md`)에 BENCH, 검사기, 직접 구현 봉인, T0–T2 원자료, 덧붙인 줄을 더해야 함 | TEST-DESIGN 4절 "끝" | 대기. 파일 주인(조정자)이 E7 전에 고쳐요. CRIT4는 이 파일을 고치지 않았어요 |
| 12/23 | 기준 5판 (라)의 예외와 ≥2/10 문턱, (마)의 15 s를 독립 검토가 "rc2 결과에 맞춤"으로 봄. T3에 어느 줄을 쓰나 | `docs/gate3/CRITERIA-V5-PROPOSAL.md` 머리 | **정함**(2026-12-23, 사용자 카드 "엄한 줄 + 시간 여유 6초"): (라) 예외 없음, CG 개입 회차가 B4보다 1회라도 많으면 나쁜 칸 · (마) B4 중앙값 + 6초 · (바) 없음. 재기 전에 정했고 다시 바꾸지 않아요 |
| — | 감시 스레드의 다음 GPT 커밋 판단 | /mnt/project-files/krkrk-watch/ | 도착하면 한 줄 추가 |

## 7. 옛 번호 대응표

| 옛 번호 (출처) | 새 ID |
|---|---|
| M1 (CRITERIA-V2) | D1 |
| M2 | D2 (가)는 D0와 같이 |
| M3 | D3 (+ C13, C26). 3판: 같은 실행에 G3 넷째 구현·중립 상황, G9 칸 |
| M4 | C15 (+ C15a). 3판: G1 측정으로 합침, 하한은 G1 하한 |
| M5 | C18 끝남 |
| M6 | C19 준비 끝남, D6 실제 시험 |
| C-U1 / C-U3 / C-H2 / C-O1 | D0 / D4 / E6 / E5 직전 |
| S1–S5 (가점) | S1 사용자, S2 E5 뒤 승인, S3 C11, S4 D5, S5 B6. 3판: S1은 G4(G4a·G4b), S4는 G7 |
| V5 (묶음 ①) | C15. 3판: G1로 합침, 15줄 선은 G7 |
| CRITERIA-V3-PROPOSAL G1–G9 (프로젝트 파일 `call-guard-criteria-v3-2026-12-21/`) | 2절 G 묶음 G1–G9(준비 일 G1a·G1b·G2a–G2c·G3a·G3b·G4a·G4b·G6a), 채점 E7 |
| 3판 7절 진행 순서 1–6 | 1절 "3단 순서" |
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
| FINAL-PLAN `src/` 요청 (가)(나) | B3 |
| WORK-TRACKS T1–T13 (1판) | 끝남(0.1.0 27/27), 이 문서로 대체 |
| FABLE-81654d1: I32 조임 / I28-1b | A6 / A2 (변이 X33–X35는 A9) |
| FABLE-81654d1: I36 / I34 시험 | A16 + A11·A12 문장 / A15 |
| FABLE-81654d1: rolling·trials 고침 / 독립 설치 / 원 투표 앱 기준선 | D0a(규칙 6 예외) / D0b, E1 5-6, D-6 / C15a |
| FABLE-81654d1: R-6 / 비공개 작업함 | 규칙 9 / 6절 대기열(E5 뒤) + C2 ⑥ |
| FABLE-MIDNIGHT-QUEUE M1 / M2 / M3 | C5 + D-9 / C6 + C4 / C7 |
| FABLE-MIDNIGHT-QUEUE M4 / M5 / M6 / M7 | C2 ③·C8·C9·C13·C26 / C32 / E6 / C2 ④ + C20 |
| FABLE-MIDNIGHT-QUEUE Q1 / Q2 / Q3 / Q4 | C20 / C21 / C22 / C23 |
| FABLE-MIDNIGHT-QUEUE Q5 / Q6 / Q7 / Q8 | C24 / C25 / C26 / C27 |
| FABLE-MIDNIGHT-QUEUE Q9 / Q10 / Q11 / Q12 | C28 / C29 / C30 / C31 |
| 요청 (다) / (라) / P1 열린 질문(봉인·코덱 하위 경로, CONTRACTS 6.3) | B7 / B8 / B9 |
| 배포 중 끊김 보호 | D-7. 2026-12-24에 앞당김: 시작 길의 `cg.deploy`(I60–I65). 그 밖의 배포는 C10 닫기 경고 + C32 |
| PROBE-W0 audit 24줄 / C3 과적합 | C3a / C3b |
| REVIEW(시험 방식 검토) P1 / P2 / P3 | 1절 순서·G3·T-BENCH / G1·G2·G6 세 팔·T5c / T5a |
| REVIEW P4 / P5 / P6 | G2 이름·G2d / 규칙 13·2절 T 묶음 P5 표 / T-CHK·G1 합친 160회 |
| REVIEW P7 / P8 / P9 | G1 "봄/안 봄" 칸 / E6(기준 2절 4판 표) / T5d |
| TEST-DESIGN RQ0–RQ6 / T0–T6 | 2절 T 묶음 T0–T6(T3 = G3, T5 = G1·G2·G6, T6 = G7·G9), 기준 5절 끝 |
| TEST-DESIGN 2.2 격자·출처 / 2.1 검사기 / 2.4 팔 B0–B5·CG·CG−x | T-BENCH·T5a·T5b / T-CHK / T-GRID·T5c·T4 |
| TEST-DESIGN 4절 순서·봉인 / 5절 위협 / 6절 문장 | 1절 3단 순서 / 기준 5절 끝 위협 표 / 기준 2절 4판 표 |
