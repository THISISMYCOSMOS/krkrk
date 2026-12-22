# S8 인수 — 적대적 검토(REPORT)와 T3-RESULT 고침, 고치기 전과 뒤

S8 갈래(src 담당)가 고친 것을 고치기 전 판과 고친 뒤 판에 같은 각본을 돌려 비교했어요. 각본은 적대적 검토(프로젝트 파일 `call-guard-adversarial-review-2026-12-22/REPORT.md`와 그 `regress/`·`newsurf/`, 저장소 밖)의 것을 그대로 썼고, 고친 뒤 새로 찾은 것을 보려고 S8 탐침 하나를 더했어요. 고친 문장은 [../INVARIANTS.md](../INVARIANTS.md)의 I1·I2·I13·I14·I21·I31·I32·I35·I42·I47 "S8" 줄과 [../JOURNAL-FORMAT.md](../JOURNAL-FORMAT.md)에 있어요.

- **고치기 전 판:** 고정된 rc2 tgz(`call-guard-gate3-seals/pin/proof-kit-call-guard-0.1.1-rc2.tgz`, sha256 `1cbcee7ef4cefb204bc20f474e0a3a5916a4a74769ecb8b6309292b1a20dd182`, SEALS.md와 같음).
- **고친 뒤 판:** 갈래 `wt-s8`의 `784ed57`을 `git archive`로 꺼내 `npm pack`한 tgz(sha256 `793bf77e1113883968f193897a457cedaebd27726a18fe02359a252f0d453b53`). 판 번호는 아직 `0.1.1-rc2`예요(`package.json`은 이 갈래 밖이라 rc3으로 올리지 않았어요).
- **돌린 곳:** 각본을 두 폴더에 복사하고 `node_modules/@proof-kit/call-guard`에 각 tgz를 풀어 같은 의존성으로 돌렸어요. 각본은 고치지 않았어요(S8 탐침의 출력 줄에 `reason`을 더한 것만 내 각본이에요).
- **devnet:** 공유 devnet(노드 :9944, 인덱서 :8088, 증명 :6300)에 닿지 않았어요. 세 포트 모두 연결 거부(curl `000`), 이 기계에 docker 데몬도 없어요. 지시대로 다시 띄우지 않았고, `devnet/` 각본은 **돌리지 않았어요**. 아래 표는 모두 가짜 체인·가짜 SDK 위예요.

## 1. 항목별 전과 후

| REPORT 항목 | 각본 | 고치기 전 (rc2) | 고친 뒤 (`784ed57`) | 판정 |
|---|---|---|---|---|
| §1 거절 뒤 두 번 보내기 | `newsurf/d1-rejected-after-relay` | 세 경우 모두 `NotSentError`, 일지 0, `reconcile` `[]`; UI가 권한 다시 하기 뒤 노드 2·착지 2·기기 `{"votes":1}` → **DOUBLE SEND + first landed state lost** | a·b: `WalletRefusedError`, 일지 1, `reconcile`이 거절된 호출을 체인에서 찾아 `stored`(첫 상태 저장), 다시 하기 뒤 노드 2·착지 2·기기 `{"votes":2}` → 각본 판정 "ok". c: `callTx`가 값을 돌려줘서(거절 아님) 각본이 `e.name`에서 멈춤(각본의 가정) | 고침. 단 a·b의 두 번째 표는 UI가 "괜찮아요, 다시 하세요"라고 한 **새 동작**이에요(아래 5절 ui) |
| §1 거절 모양 | `newsurf/d2-shapes` | `plain_obj_code`·`node_rpc_code_Rejected`: 착지했는데 항목을 지워 **상태 잃음** | 같은 모양이 `pending`으로 남고 `reconcile` → `stored`, `landedStateSaved=true` | 고침 |
| §1 `fastDrop`과 1010 | `newsurf/d3-fastdrop-1010` | `fastDrop`에서 "request timed out after 1010 ms"·"gateway 504 (request id 1010)"·"disconnected at block 1010"을 노드 거절로 읽어 `NotSentError`, 착지한 상태 `null` | 셋 다 `stored`, `{"votes":1}`. 진짜 "1010: Invalid Transaction"만 `fastDrop`에서 `NotSentError` | 고침 |
| §1 지우기 실패 | `newsurf/d4-remove-fails` | 다시 하기 → `PendingCallError`(막힘) | `WalletRefusedError`, "retry ok" | 고침 |
| §1 다시 보내는 앱 | `side/s4-retrying-submitter` | 일지 0, 두 번 보냄, 기기 1 → BROKEN | `WalletRefusedError`, 일지 1, `reconcile`이 거절된 호출을 `stored`로 저장, 다시 누르면 체인 2·기기 2. 각본은 여전히 "BROKEN: wasNotSent=true for a tx that was on chain"을 찍어요(체인에 있는 거래에 `wasNotSent` 참) | 상태는 고침. `wasNotSent`의 뜻이 바뀐 것은 I35 "바뀐 뜻"과 아래 README 줄 |
| §1 거절 모양 표 | `side/s4-refusal-shapes` | 5줄 **DOUBLE SEND + first state lost** | `type` 없는 `{code:'Rejected'}`·`PermissionRejected`(type 없음)·평범한 객체: ok(모호한 쪽, 체인으로 정함). `DAppConnectorAPIError`·앱의 `NotSentError` 두 줄은 여전히 "on chain=2 device votes=1": 이 각본은 거절된 거래를 다음 호출 **뒤에** 착지시켜요(I35 남은 틈). 각본은 `reconcile` 결과를 보지 않는데, 같은 꼴을 S8 탐침 2가 보면 `conflict:double-landing`으로 사람에게 가요(2절) | 조용한 이중 착지는 고침(2절), 이중 착지 자체는 받아들인 남은 틈 |
| §1 거절 적기 실패 | `side/s4-refusal-remove-fails` | — | `type` 없는 `Rejected`: `CallNotStoredError(pending)`, `wasNotSent` 거짓, 일지를 말함, 721 s까지 막힘, 지우기 실패 한 번이면 +721 s에도 남음 → 각본 "HELD" | 의도한 좁힘(REPORT §1: type 없는 것은 거절로 안 읽음) |
| §1 F1 다시 돌림 | `rerun/f1-wallet-reject` | `type` 없는 `Rejected`가 5 s 뒤 풀림 → "PASS: freed at 5" | `CallNotStoredError(pending)`, 721 s 잠김 → 각본 "BROKEN (stuck/usability)" | **나빠진 것으로 보이지만 의도함:** REPORT §1이 "type 없는 오류는 거절이 아님"으로 좁히라고 했어요. 실제 DApp connector 오류는 `type`을 실어요. 앱이 확실히 안 보낸 것을 알면 `NotSentError`를 던지면 돼요 |
| §2 마 재시작 뒤 못 여는 일지 | `side/s5-journal-faults` | 4경우(소금 지움, 폴더 다시 만듦, 소금 바꿈, 옛 사본) `kept`라고 했다가 재시작 뒤 못 읽음 → "BROKEN in 4 case(s)" | 넷 다 `journal=unknown` → 각본 "HELD" | 고침 |
| §2 아 block 1 없는 인덱서 | `newsurf/e1-indexer` | "block 1 pruned, always": `callTx` offline, 모든 나갈 길 거부, 다음 호출 막힘. "pruned only after the call was sent": 같음 | 둘 다 `stored`, `reconcile` `[]`. e1의 가짜 인덱서는 `identity()`에 머리 높이(`top`)를 안 줘서 보내기 전에는 못 가려요. 답이 보인 착지를 저장해요. 진짜 `indexerChain`이면 보내기 전에 `NotSentError`예요(unit "S8 REPORT §2 아 …") | 고침 |
| §2 초 단위 TTL | `oldcore/f3-ttl-seconds` | `callTx`가 1970년 TTL을 받아 `dropped`, 둘 다 착지, 기기 저장 0 → BROKEN | `NotSentError`("before 2001-09-09"), 노드 받은 것 0 → PASS | 고침 |
| §3 실제 원장 거래 | `npm test`(새 unit) + 손 변이 | `loadSdk().inspect`에 실제 원장 거래를 넣는 시험이 없어서 H1·H8·H5b·H6·H9가 살아남음 | 손 변이 5개 모두 잡힘(3절) | 고침 |
| T3-RESULT 같은 바이트 다시 보내기 | S8 탐침 3 | 끊긴 호출: `reconcile` → `pending`, `pending`, 체인 0 | `reconcile` → `stored`, 노드가 같은 id를 두 번 받음, 체인 1, 기기 1 | 고침 |

## 2. S8 탐침 (`s8-accept.mjs`, REPORT의 `side/core-h.mjs` 위)

| 탐침 | 고치기 전 (rc2) | 고친 뒤 (`784ed57`) |
|---|---|---|
| 1. 넘긴 뒤 거절, 곧바로 다시 누름 | `NotSentError` → 다시 누름 값, 노드 2, 체인 2, 기기 1 → **DOUBLE SEND** | `WalletRefusedError` → 다시 누름 `RefusedCallLandedError`(`settled=stored`), 노드 1, 체인 1, 기기 1 |
| 2. 거절, 그 거래가 다음 호출 **뒤에** 착지 (같은 후보 `{votes:1}`) | `reconcile` `[]`, 일지 0, 체인 2, 기기 1 (조용함) | `reconcile` `["conflict:double-landing(refused call)/kept"]`, 일지 1, 체인 2, 기기 1: 사람이 정해요 |
| 3. 노드 가는 길에 끊김, +5 s `reconcile` | `pending/not-on-chain` 두 번, 노드 1, 체인 0 | `stored`, 노드가 같은 id를 2번 받음, 체인 1, 기기 1 |
| 4. 앱의 `inspect`가 초를 줌 | 값(보냄), 노드 1 | `NotSentError`, 노드 0, 일지 0 |

탐침 2는 S8의 첫 판(`8ef8d0f`)에서도 `["stored(refused call)/removed"]`였어요: 저장값이 거절된 호출의 후보와 같아서 "이미 저장됨"으로 지웠어요. 이것을 `784ed57`에서 고쳤어요(I35 8: `passedBy`·`passedRefused`, `reason: 'double-landing'`). 반대 순서(거절된 쪽이 먼저 착지)도 unit이 봐요.

## 3. 손 변이 (REPORT `regress/hand-mutants.mjs`의 패치, 트리 사본 `784ed57`에서 `npm test`)

| 변이 | 결과 | 잡은 곳 |
|---|---|---|
| H1 `inspect`가 TTL을 초로 | caught (npm test exit 1) | `calltx.unit.ts:1218` "the smallest intent TTL in epoch MILLISECONDS (REPORT §3 H1: not seconds)" |
| H8 첫 번호만 적음 | caught | `calltx.unit.ts:1217` "every identifier of the tx (REPORT §3 H8: not only the first)" |
| H5b `confirmKept`가 id 안 봄 | caught | `calltx.unit.ts:1253` (다른 호출의 항목 → `unknown`) |
| H6 실패한 조회가 마지막 답을 덮음 | caught | `calltx.unit.ts:1249` (명시적 답 뒤 `ECONNRESET` → `offline`이 아니라 `pending`) |
| H9 노드가 준 번호를 안 적음 | caught | `calltx.unit.ts:1246` "the node's id is journaled and asked" |
| H3·H4·H10 | 패치 자리 없음 | 고친 코드에서 그 동작이 없어졌어요(거절이면 항목을 지우는 길 자체가 없음). H4의 뜻(`type` 무시)은 변이 X71이 봐요 |

REPORT의 실행기는 첫 "Error:" 줄을 이유로 찍는데 통과한 줄("…(NotSentError: do not submit)")이 먼저 걸려 이유가 엉뚱하게 나와요. 그래서 같은 패치를 다시 돌려 실패한 단언을 읽었어요(위 "잡은 곳"). 먼저 `8ef8d0f` 사본에서 돌려 다섯 다 잡혔고(그때 줄 1172–1208), `784ed57` 사본에서 다시 돌린 것이 위 표예요. 같은 패치는 `test/mutants.ts`의 X97–X101로도 들어 있어요(아래 4절).

## 4. 검증 줄 (`784ed57`)

코드 `784ed57`, 시험만 고친 다음 커밋(X29·X88·X103과 그 unit 시험)은 아래 마지막 줄.

- `npm test`: exit 0, `ok` 412줄, `not ok` 0줄 (`784ed57` 코드; 그 뒤 더한 unit 하나는 `node test/calltx.unit.ts` exit 0).
- `FC_RUNS=30000 node test/invariants.prop.ts`: exit 0. "ok model: 30000 random scenarios …", "ok P-intent: 30000 users of an accumulating contract … (284.2 s)". 이 판을 만드는 동안 30000개가 반례 둘을 찾았고(seed 1719129635 다시 정리, seed -1141068286 모델의 표시 검사) 고정 예로 넣었어요.
- `node test/mutants.ts --ref HEAD`(`784ed57`): `RESULT named (INVARIANTS.md, 12): 12/12 caught`, `RESULT extra probes: 115/118 caught (not caught: X29 SURVIVED, X88 SURVIVED, X103 SURVIVED)`. 셋은 S8이 코드를 바꿔 변이가 비어 버린 것이었어요: X29의 패치가 새 다시 정리 고리의 같은 글자에만 맞음(본 고리는 안 깨짐), X88은 거절된 항목이 `refused-until-ttl`이라 `settle`이 애초에 다시 보내기로 넘기지 않음(두 번째 울타리만 뺐음), X103은 I35 8 뒤 모델의 고정 예가 그 길에 닿지 않음. 고친 것: X29는 두 읽기 모두, X88은 `settle`의 문도 열고, X103에는 unit 시험("… I32 (S8): one reconcile settles the slot first …")을 더함. 다시 돌림: `RESULT extra probes: 3/3 caught`(X29: settle.unit.ts·invariants.prop.ts, X88: calltx.unit.ts·invariants.prop.ts, X103: calltx.unit.ts). 그래서 덤은 118/118이에요.
- `node test/upgrade.unit.ts`: exit 0, "ok A16 upgrade table: 28 rows (0.1.0 entries from git code opened by this checkout)".
- `npm run -s test:lab`: exit 2, lab 실행 시험 `ok` 78줄, tsc 오류 11개(`lab/subjects/t3/cg.ts` 3개, `lab/t3/devnet.ts` 8개: T3가 tgz를 푸는 `lab/subjects/t3/node_modules/@proof-kit/call-guard`가 이 기계에 없음, `ws` 타입 없음). 고치기 전 HEAD에서도 같은 11개예요.

## 5. 남은 틈, 대가, 다른 갈래에 넘길 것

- **받아들인 남은 틈(I35):** 지갑이 넘긴 뒤 거절이라고 답했고 그 거래가 다음 호출의 마지막 확인 뒤에(또는 뒤처진 인덱서 때문에 보이지 않게) 착지하면 둘 다 착지해요. 이제 조용하지는 않아요: 후보가 같아도 `conflict`(`double-landing`)로 사람에게 가요. 막으려면 다음 호출이 TTL+여유를 기다려야 하는데 REPORT §1이 고르지 않은 쪽이에요.
- **대가(I35 8):** 거절된 호출을 지나간 호출이 저장한 뒤 항목 지우기에 실패하면, 다음 정리의 "이미 저장됨"도 사람 몫이에요(드문 이중 고장).
- **남은 틈(I35 8):** `open({ phase: 'submitted' })`로 옮겨 온(이미 보낸) 호출은 옆의 거절된 호출을 표시하지 않아요. 둘이 같은 후보로 둘 다 착지하면 아직 조용할 수 있어요(portable 옮기기와 넘겨진 거절이 겹친 경우, 시험 안 함).
- **대가(REPORT §1 좁힘):** `type` 없는 `{ code: 'Rejected' }`는 이제 거절이 아니라 모호한 쪽이에요(`rerun/f1-wallet-reject`이 "BROKEN (stuck)"으로 찍음). 앱이 확실히 안 보낸 것을 알면 자기 `submitTx`에서 `NotSentError`를 던지면 풀려요.
- **ui 갈래:** `WalletRefusedError`(`entry` 없음, `refusedEntry` 있음)와 `RefusedCallLandedError`를 따로 보이고, 이유 `refused-until-ttl`·`resent`·`double-landing`을 읽어야 해요. `newsurf/d1`처럼 `reconcile()`·`watch()`가 거절된 항목을 `stored`로 정리하면 "다시 해도 괜찮아요"는 틀린 말이 돼요: `settled` 사건의 `entry.refused`와 `outcome: 'stored'`를 보고 "결국 됐어요"로 바꿔야 해요.
- **flow 갈래:** 거절 뒤 이어 하기(`WalletRefusedError` → 새 요청, `RefusedCallLandedError` → 끝남, `double-landing` → 사람).
- **portable 갈래:** 옆 항목 키 `<slot>.r.<id>`와 새 필드 `passedBy`·`passedRefused`를 옮기고 받는지 확인해야 해요(이 갈래는 portable을 고치지 않았어요).
- **package.json:** 판 번호 rc3, `@midnight-ntwrk/midnight-js-types`를 peerDependency로(실제 원장 거래 시험이 씀).
- **CI(`.github/workflows/ci-call-guard.yml`):** "extra probes 88/88" → 4절의 새 수.
- **lab:** 지갑 거절 장면(넘긴 뒤 거절, 같은 후보의 늦은 착지)을 더하면 좋아요. `npm run -s test:lab`의 tsc 오류 11개는 `lab/subjects/t3/node_modules/@proof-kit/call-guard`(T3가 tgz를 푸는 곳)가 이 기계에 없어서예요. 고치기 전 HEAD에서도 같은 11개였어요.
