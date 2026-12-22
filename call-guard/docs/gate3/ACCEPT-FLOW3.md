# ACCEPT-FLOW3: flow 수정 인수 기록 (REPORT 2026-12-22 §2 가·나·다)

출처는 `call-guard-adversarial-review-2026-12-22/REPORT.md` §2 가·나·다와 §3·§7.2("flow에는 변이 시험이 하나도 없어요")예요. 고친 곳은 `flow/**`와 `test/flow.*`, `package.json`의 `test:flow-mutants` 한 줄뿐이에요. `src/`는 바꾸지 않았어요(`git diff 4956373 -- src` 0줄).

- 커밋: `f4ac032`(flow 수정과 회귀 시험), `bf21fbe`(변이 시험), 그리고 이 문서와 로그를 담은 커밋.
- 꾸러미: wt-flow3 `bf21fbe`에서 `npm pack`. sha256 `3b2926aa71e9472adfa08d014e141d257e8957e264f93716833119b3370fb9b4`. 버전 문자열은 그대로 `0.1.1-rc2`예요(version 줄은 이 레인 몫이 아님). 고정값 `1cbcee7e…`과 다른 꾸러미라서, T3에 쓰려면 다시 고정해야 해요.

## 1. 보고서 스크립트 전후 (같은 스크립트, 각 2회)

`regress/side/`의 스크립트를 고치지 않고 복사해서, rc2 꾸러미(전)와 새 꾸러미(후)에 각각 설치해 돌렸어요. 원본 로그는 `test/logs/flow-accept-regress.txt`예요.

| REPORT | 스크립트 | 전 (rc2 `1cbcee7e…`) | 후 (`3b2926aa…`) |
|---|---|---|---|
| §2 가 | `s1-foreign-dropped-resend.mjs` | 2/2 BROKEN: `flow.resume -> done sends: 1`, 체인 `tip,tip` | 2/2 HELD: `flow.resume -> human needs-decision.no-entry sends: 0`, 체인 `tip` |
| §2 가 (이벤트 이어 줌) | 같은 스크립트 + `onEvent: (e) => flow.onEvent(e)` | 1/1 BROKEN: 체인 `tip,tip` | 1/1 HELD: `human needs-decision.no-entry sends: 0` |
| §2 나 | `s1-shared-store-two-resumes.mjs` | 2/2 BROKEN: 누름 1, 노드 수신 2, 체인 2 | 2/2 HELD: 누름 1, 노드 수신 1. A `done sends 1`, B `claimed sends 0` |
| §2 다 | `s2-false-done.mjs` | 2/2 BROKEN: 누름 2, 노드 수신 1, A "done" | 2/2 HELD: 누름 2, 노드 수신 2, votes 2 |
| §2 다 | `s2-false-done.mjs shared-guard-call` | 2/2 BROKEN: 누름 2, 노드 수신 1, A "done" | 2/2 HELD: 누름 2, 노드 수신 2 |
| 이전 깨짐 1 (뒷걸음 확인) | `s1-held-variants.mjs` 8가지 | 8/8 HELD (2회) | 8/8 HELD (2회), 판정 같음 |
| 이전 깨짐 2 (뒷걸음 확인) | `s2-three-writers.mjs` | HELD (2회) | HELD (2회), 출력 같음 |

`s2-false-done`의 "후" 줄에서 A는 `done (no own result)`로 끝나요. A의 두 번째 보내기가 `pending`으로 돌아온 뒤 `reconcile()`의 줄(A가 `CallNotStoredError.entry`에서 적어 둔 자기 항목의 `stored`)로 끝났기 때문이에요. 노드 수신이 2라서 A는 실제로 보내졌어요.

## 2. 무엇을 고쳤나

| # | 규칙 (flow/README "의도와 다시 켰을 때") | 전 | 후 |
|---|---|---|---|
| 가·다 | `reconcile()` 줄은 그 항목 id가 의도가 마지막 보내기에서 적은 `entryId`와 같을 때만 이 의도의 것 | `createdAt`을 견줘서 의도보다 뒤에 적힌 다른 호출의 `dropped`를 "안 감"으로, `stored`를 "끝"으로 읽음 | 적힌 시각은 안 봐요. 다른 항목의 끝난 줄은 "이 의도의 항목 없음"으로 읽어요(`sent: 'maybe'`이면 사람, `'no'`이면 다시 보냄) |
| 가 | `entryId`·`txIds`의 출처: 그 보내기 동안의 guard 이벤트(`journal`, `beforeSubmit`, `submitted`, 앱이 `flow.onEvent`로 이어 줌)와 그 보내기의 `CallNotStoredError.entry` | 없음 | 보내기 시작 전에 만든 항목의 이벤트는 안 받아요. 한 보내기에 항목이 둘 보이면 어느 것도 안 적어요. "안 보냄"이면 지워요(`PendingCallError`의 항목은 남의 것) |
| 나 | `call`·`resume`·`retry`는 먼저 의도를 잡아요(`flow.claimMode`) | 잡지 않음 | `web-locks`(navigator.locks, `ifAvailable`) → 없으면 `compare-and-set`(저장소의 원자적 `compareAndSet`로 임차, 기본 30초, `claimMs/3`마다 갱신, 끝나면 풂) → 둘 다 없으면 `none`(한 인스턴스 안만) |
| 나 | 잡은 뒤의 쓰기는 가진 판(`rev`)에 대한 `compareAndSet`. 보내기 직전의 `sent: 'maybe'` 쓰기가 실패하면 안 보냄 | 덮어쓰기 | 임차를 잃은 탭은 `claimed`로 멈춰요. 두 번째로 누른 탭은 `open`(만들기도 원자적) |
| §1 (flow 쪽) | 이 보내기의 `beforeSubmit`·`submitted`를 본 뒤의 "안 보냄"은 증거가 아니에요 | "안 보냄"이면 `sent: 'no'` | 새 줄 `checking.handed-over`(wait), 의도는 `'maybe'` 그대로. guard 쪽 수정(§1)은 다른 레인 몫이에요 |

새 공개 표면: `IntentStore.compareAndSet?`, `Intent.entryId·txIds·id·rev·claim`, `FlowStatus 'claimed'`, `FlowResult.retryAfterMs`, `FlowStep 'claimed'`, `FlowOptions.locks·claimMs·now`, `flow.onEvent`, `flow.claimMode`.

## 3. 시험 (이 워크트리, node v22.23.5)

| 명령 | 결과 |
|---|---|
| `node test/flow.table.ts` | `F3: 29 rows in flow/table.ts = flow/README.md; 46 inputs, every row walked (29/29)` |
| `node test/flow.run.ts` | `flow.run: 37 cases ok` (`test/logs/flow-run.txt`) |
| 같은 시험 파일을 4956373의 flow/에 넣어 돌림 | `23 cases ok, 14 FAILED` (`test/logs/flow-run-before-4956373.txt`). 실패 14건이 새 회귀 시험이에요: §2 가 4, 나 7(`claimMode` 포함), 다 1, §1 1, 예전 의도 1. 새 시험 가운데 둘(자기 항목 `dropped` → 다시 보냄, 끝난 드라이브가 임차를 풂)은 옛 코드에서도 통과해요. 이 둘은 변이를 잡으려고 넣은 것이에요 |
| `npx tsc -p flow/tsconfig.json` | 오류 0 |
| `npm run -s test:flow` (격자 10회) | `F1 (A-flow, 9 points x 10): cells=90 L=D in 90, mismatch=0, double=0, unverified=0, fulfilled=90/90`, `F1 PASS; F2 shown for B and C` (`test/logs/flow-F1F2.txt`) |
| `npm run -s test:flow-mutants` (그리고 `--ref HEAD`로 커밋본에서 다시) | `RESULT flow mutants: 24/24 caught` (`test/logs/flow-mutants.txt`, `--ref HEAD` 로그) |
| `npm test` 전체 | exit 0, 5분 26초 (flow 줄: `F3 … 29/29`, `flow.run: 37 cases ok`) |

격자에서 바뀐 점이 있어요.

- A 팔은 이제 guard 이벤트를 `flow.onEvent`로 이어 줘요(README 사용법과 같아요).
- 새 팔 A0(이벤트를 안 이어 준 앱)은 9지점 × 10회에서 두 번 0, 잃음 0, 앞섬 0, 이룸 90/90이에요. 시험이 이 값을 확인해요.
- 격자 자체 확인 M1(I35 거짓말)은 이벤트를 이어 주면 나쁜 칸 0이에요. flow가 전달을 봤으니 거짓 "안 보냄"을 안 받아요.
- 같은 거짓말을 이벤트 없이 돌리는 M1u는 나쁜 칸 60이에요. 따로 보고하는 값이에요.
- 예전 M1(이벤트 없음)은 0이었어요. 시각 비교가 우연히 거짓말을 덮었던 거예요. 이제 이벤트가 없으면 flow는 guard의 "안 보냄"(I35)을 믿을 수밖에 없어요.
- M2(M1u + guard 우회)는 나쁜 칸 60으로, 격자가 깨진 flow를 알아봐요.

변이 24개를 영역별로 나누면 이래요.

| 영역 | 변이 |
|---|---|
| 줄 소유와 증거 | F1–F9: entryId를 안 견줌, `createdAt` 비교로 되돌림, 다른 항목의 끝난 줄을 그대로 판정, "안 보냄"을 안 적음, 전달 뒤 "안 보냄"을 받음, 먼저 만든 항목의 이벤트를 받음, 항목 둘 중 첫 것을 적음, "안 보냄" 뒤에도 id를 남김, CallNotStoredError의 항목을 안 적음 |
| 임차 | F10–F16: 임차 무시, Web Locks 무시, 울타리 무시, CAS 대신 덮어쓰기, 만들기가 원자적이지 않음, 갱신 없음, 안 풂 |
| 끝과 항목 없음 | F17–F19 |
| 다시 보내기 문턱과 표 | F20–F24 |

변이마다 먼저 형 검사를 통과해야 셈에 들어가요. 깨져서 잡힌 것은 잡은 것으로 치지 않아요.

## 4. 남은 것, 한계

- **이벤트를 이어 주지 않으면** 끊긴 뒤 다시 켰을 때 자기 항목을 못 알아봐요. 그래서 예전에는 스스로 `done`이던 경우 일부가 이제 사람 판정(`needs-decision.no-entry`)으로 가요. 안전한 쪽이에요. 격자 A0도 이룸 90/90이에요. 격자는 같은 프로세스 `block`이라 이 경우를 덜 밟는다는 점은 감안해야 해요.
- **`journal` 이벤트의 의도 쓰기는 guard가 기다리지 않아요.** 그 쓰기가 끝나기 전에 죽으면 의도에 `entryId`가 없고, 위와 같이 사람 판정으로 가요. 그 이벤트는 증명 전에 오므로 보통은 시간이 충분해요.
- **`compare-and-set` 임차:** 죽은 탭의 임차는 `claimMs`(기본 30초)가 지나야 풀려요. 그 사이 `resume`은 `claimed`와 `retryAfterMs`를 돌려줘요. 시계가 다른 프로세스끼리는 임차 시각이 어긋날 수 있어요. 임차를 잃은 쪽은 다음 쓰기에서 멈추고, 보내기 직전 쓰기가 울타리 역할을 해요.
- **`claimMode: 'none'`**(compareAndSet 없는 저장소, Web Locks 없음)에서 저장소를 탭이나 프로세스끼리 함께 쓰면 여전히 안전하지 않아요. README에 적었어요. 실제 브라우저 두 탭과 Web Locks로 해 본 시험은 없고, 가짜 LockManager로만 확인했어요.
- **REPORT §1(거절이면 묻지 않고 지움)의 guard 쪽은 그대로예요.** 이벤트를 이어 주면 flow는 전달 뒤 "안 보냄"을 증거로 안 받아요. 이벤트가 없으면 guard가 항목을 지운 뒤 `retry(key)`는 `not-sent.no-entry`로 다시 보낼 수 있어요. 고치는 것은 S8 레인(src) 몫이에요.
- 사람이 고르는 경우는 그대로예요. 같은 프로세스에서 앱이 같은 비공개 상태로 `guard.callTx`를 직접 불러 B1이 이 의도의 항목을 정리한 경우(§2 가의 장면)가 그래요. 다시 보내지는 않지만 스스로 끝내지도 못해요.
