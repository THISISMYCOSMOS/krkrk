# flow — 오류 분류와 안전한 다시 하기 (묶음 ②, MASTER-PLAN C7)

call-guard 위에 얹는 작은 층이에요. `src/`는 건드리지 않고 call-guard 공개 진입점 `./browser`(`src/browser.ts`, node: 모듈 없음. 쓰는 함수는 `.`과 같은 것)와 ui의 입력 분류(`ui/core/classify.ts`, CONTRACTS 5.5)만 써요. 그래서 `@proof-kit/call-guard/flow`는 Node에서도 브라우저 번들에서도 돼요.

- 오류·결과를 **다시 해도 됨(`retry`) / 기다림(`wait`) / 사람이 정함(`human`)** (+ 끝 `done`) 넷으로 가려요.
- **다시 보내는 것은 call-guard가 "안 보냄"(`wasNotSent`, I35)이라 하거나 체인으로 `dropped`를 증명한 경우뿐**이에요. 그 밖에 노드에 갔을 수 있는 것은 보내지 않고 `reconcile()`을 기다려요. `FailEntirely`는 TTL + 여유 전까지 `pending`이에요(같은 바이트가 아직 착지할 수 있음).
- 다시 보내기는 언제나 `guard.callTx`로 가요(B1: 같은 비공개 상태의 앞선 항목을 먼저 정리). guard를 돌아가는 길은 없어요.

```ts
import { createFlow } from '@proof-kit/call-guard/flow';
const flow = createFlow({ guard, scope, readState: (addr, id) => providers.privateStateProvider.get(id), intents /* 앱의 지속 저장소 */ });
const r = await flow.call({ contractAddress, privateStateId, circuitId: 'vote', args });
// r.status: done | not-sent(다시 하기 버튼 → flow.retry(key)) | wait(나중에 flow.resume(key) 또는 guard.watch()) | human(r.decision.row) | open
// 앱을 다시 켰을 때: 열린 의도가 있으면 guard.reconcile()·watch()보다 먼저 await flow.resume(key)
```

## 의도와 다시 켰을 때

`call()`은 보내기 전에 의도(키, 호출, 시작 때 저장 상태의 해시)를 `IntentStore`에 적고, 끝나면 지워요. 키(비공개 상태)마다 의도는 하나예요(guard도 비공개 상태마다 열린 호출 하나). 여러 탭·창이 같은 비공개 상태를 쓰면 의도 저장소도 함께 써야 해요(그러면 두 번째 탭은 `open`). 

보낼 때마다 그 직전에 의도에 `sent: 'maybe'`를 적어요. flow가 그 보내기가 체인에 안 갔고 갈 수도 없다는 **증거를 직접 봤을 때만** `sent: 'no'`로 바꿔요: `callTx`가 guard의 "안 보냄"(`wasNotSent`, `PendingCallError` 포함)으로 실패했거나, guard가 `dropped`로 증명했을 때(`CallNotStoredError`, 또는 이 의도 항목의 `reconcile()` 줄). `done`은 flow가 직접 본 것에서만 나와요: `callTx`의 값, 또는 이 의도 항목의 `stored` 줄.

`resume(key)`는 먼저 `reconcile()`을 묻고 그 줄로 판정해요. 의도(`createdAt`)보다 먼저 적힌 항목의 줄은 다른 호출(의도 저장소를 따로 쓰는 다른 탭)의 것이라 이 의도의 끝으로 치지 않아요. 일지에 이 의도의 항목이 없으면:

- `sent: 'no'` → 다시 보내도 됨(`not-sent.no-entry`).
- `sent: 'maybe'`(또는 이 필드가 없는 예전 의도) → 사람(`needs-decision.no-entry`). flow는 보내지도 "끝"이라 하지도 않아요. 저장된 상태는 증거가 아니에요: 비공개 상태를 바꾸지 않는 회로는 착지해도 상태가 그대로이고(적대적 E2E f1: 앱의 `reconcile()`이 먼저 저장하고 항목을 지우면 예전 판은 "안 보냄"으로 보고 다시 보냈어요), 상태가 바뀐 것은 다른 탭의 호출 때문일 수 있어요(f5: 예전 판은 보내지 않은 쪽을 "완료"로 보였어요). 사람은 체인·앱 상태로 반영을 확인한 뒤 `abandon(key)`하고, 반영되지 않았으면 그 뒤 새로 `call()`해요. `retry(key)`도 같은 증거 없이는 보내지 않아요.

그래서 앱을 다시 켤 때는 열린 의도마다 `flow.resume(key)`를 `guard.reconcile()`·`watch()`보다 **먼저** 불러야 flow가 자기 항목의 줄을 직접 보고 스스로 끝내요(`stored` → 끝, `dropped` → 다시 보냄). 다른 `reconcile()`·`watch()`가 먼저 정리했으면 위의 사람 판정으로 가요. 안전한 쪽(보내지 않음, 끝이라 하지 않음)이지만 자동으로 끝나지는 않아요. guard는 착지하지 않은 항목을 `dropped` 증명·넘기기 전 실패일 때만 지우고, 예외는 운영자의 `discard({ force })` 하나예요. flow는 그것을 부르지 않아요.

`needs-decision.not-comparable`은 `call()` 시작 때 저장된 상태가 I26 밖이라 해시를 못 만들 때예요(아무것도 보내지 않음).

사람에게 넘긴 의도는 `resume()`이 스스로 보내지 않아요. 사람이 `retry(key)`(그래도 I35 안에서만) 또는 `abandon(key)`을 골라요. 보내기 횟수는 드라이브(`call`·`resume`·`retry` 한 번)마다 `maxRetries`(기본 2)이고, 기다림은 `maxWaits`(기본 3)번, 한 번에 `minWaitMs`–`maxWaitMs`(1–30초)예요. 더 긴 `pending`은 `wait`로 돌려주고 `guard.watch()`나 나중의 `resume()`에 맡겨요.

flow는 인덱서 id·커서를 저장하지 않아요(CONTRACTS 0.9). 의도에는 비공개 상태 대신 그 해시만 있어요(일지의 `prevHash`와 같은 값).

## 표 (F3)

`flow/table.ts`가 원본이고 `test/flow.table.ts`가 이 표와 코드가 같은지, 모든 줄에 실제 입력을 지나가게 하는지 봐요. 줄 이름은 ui 문구 키(`상태` 또는 `상태.이유`, CONTRACTS 5.1)와 같아요. 공식 오류는 `instanceof`가 아니라 등록된 `code`·`name`으로 가려요.

| 줄 | 판정 | 입력 | flow가 하는 일 |
|---|---|---|---|
| `done` | done | `stored`, callTx 값 | 의도 지움, 끝 |
| `dropped` | retry | `dropped`(체인이 못 들어간다고 증명, I35) | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `dropped.failed` | retry | `dropped`, detail FailEntirely(TTL+여유 지남) | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `pending` | wait | `pending` | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `pending.failed-until-ttl` | wait | `pending`, detail FailEntirely(TTL+여유 전: 같은 바이트가 아직 착지 가능) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `offline` | wait | `offline` | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `busy` | wait | `busy` | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `needs-decision.conflict` | human | `conflict` | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): resolve(key, action, seen) |
| `needs-decision.undecidable` | human | `undecidable` | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): resolve(key, action, seen) |
| `locked.unreadable` | human | `unreadable`, JournalUnreadableError | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 비밀번호 다시 또는 운영자 discard |
| `foreign` | human | `foreign` | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 계정·망 바꾸기 또는 운영자 discard |
| `not-sent` | retry | wasNotSent(err) / NotSentError(원인 무엇이든), PendingCallError 없이 표시된 것 | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `not-sent.coin-conflict` | wait | CoinConflictError(보내지 않음, 다른 거래가 같은 코인) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `not-sent.value` | human | JournalValueError(같은 호출은 같은 이유로 또 실패) | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음) |
| `not-sent.insufficient-funds` | human | DAppConnectorAPIError `InsufficientFunds`(4.1.0), wasNotSent일 때만 | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 잔액 채우기 |
| `not-sent.wallet-rejected` | human | DAppConnectorAPIError `Rejected`·`PermissionRejected`, wasNotSent일 때만 | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 사람이 거절함 |
| `checking.stale` | wait | StaleDecisionError | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `checking.pending-call` | wait | PendingCallError(settled 없음 또는 stored·dropped) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `checking.after-fail` | wait | TxFailedError `MIDNIGHT_JS_C_TX_FAILED` `FailEntirely`(guard 밖) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `needs-decision.fail-fallible` | human | TxFailedError `FailFallible`, operation call | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음) |
| `needs-decision.not-stored` | human | `Ledger9PrivateStatesNotStoredError`(#1746 초안, 있으면 name으로) | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음) |
| `needs-decision.unconfirmed` | human | `Ledger9SubmittedTxUnconfirmedError`(#1746 초안, 있으면 name으로) | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음) |
| `halted.deploy-unsettled` | human | Ledger8UnconfirmedError `MIDNIGHT_JS_C_LEDGER8_UNCONFIRMED`, Ledger8NotStoredError `MIDNIGHT_JS_C_LEDGER8_NOT_STORED` | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 다시 배포 금지 |
| `halted.invariant` | human | InvariantError | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): doctor --bundle |
| `checking.unknown` | wait | 그 밖의 오류(표시 없는 InsufficientFunds 포함): 노드에 갔을 수 있음 | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `not-sent.no-entry` | retry | 일지에 항목 없음 + flow가 마지막 보내기의 "안 보냄"(wasNotSent)·`dropped`를 직접 봄(의도 `sent: 'no'`) | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `needs-decision.no-entry` | human | 일지에 항목 없음 + 마지막 보내기의 결과를 flow가 못 봄(의도 `sent: 'maybe'`·없음): 다른 reconcile()·watch()가 저장했거나 안 갔을 수 있음. 저장된 상태가 같든 다르든 | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 반영을 확인한 뒤 abandon(key), 안 됐으면 그 뒤 새 call() |
| `needs-decision.not-comparable` | human | call() 시작 때 저장된 상태가 I26 밖(해시로 비교 불가) | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음) |

- call-guard 결과 9종: `stored`→`done`, `dropped`→`dropped`(`.failed`), `pending`→`pending`(`.failed-until-ttl`), `offline`, `busy`, `conflict`·`undecidable`→`needs-decision.*`, `unreadable`→`locked.unreadable`, `foreign`.
- #1746(`beforeSubmit` 이름을 쓰는 외부 기여 초안, 병합 안 됨)의 두 오류는 6.0.0에 없어요. 나타나면 `name`으로 받을 뿐 공식이라 주장하지 않아요.
- 지갑 `classifySubmissionFailure`는 판정에 안 써요(CONTRACTS 5.5.1).
- ui와 같은 입력 표를 써요: 분류는 `ui/core/classify.ts`의 `fromError`·`fromOutcome`을 그대로 부르고, flow는 그 (상태, 이유)를 판정으로 옮기는 표만 가져요. 그래서 화면이 "다시 하기"를 보이는 상태(`RETRY_STATES`)와 flow가 다시 보내는 상태가 어긋날 수 없어요(어긋나면 `classify.ts`가 예외).

## 시험

| 시험 | 끝 기준 |
|---|---|
| `node test/flow.table.ts` | F3: 표 줄 전부를 실제 입력이 지나감, README = 코드 |
| `node test/flow.run.ts` | 드라이버 규칙: callTx로만 보냄, 기다림은 안 보냄, 사람 판정 뒤 resume은 안 보냄, 예산, 키당 의도 하나. 적대적 E2E 회귀: f1(항목 없음 + 증거 없음 → 안 보냄), f5(다른 탭 때문에 바뀐 상태·다른 탭 항목의 `stored`는 끝 아님), f4(`flow` 진입점이 브라우저 번들됨) |
| `node test/flow.grid.ts` | F1: 끊는 지점 9개 × 10회, 체인 반영 = 기기 반영, 이중 반영 0. F2: 같은 격자에 단순 백오프 재시도(B군)와 공식 오류의 상태를 바로 저장하고 다시 보내기(C군) |
| `npm test` + `src/` diff | F4 |

격자에는 9개 지점 밖 줄 셋(baseline, `fail-entirely-final`, `fail-entirely-replay`: 같은 바이트가 TTL 전에 다시 착지한다는 모델 가정)과 격자 자체 확인 M1(I35 거짓말, 그래도 guard.callTx로 감)·M2(거짓말 + guard 우회)를 더 돌려요. 격자는 lab의 가짜 체인·가짜 SDK·providers 프록시(`lab/engine/`, 9개 지점)를 빌려 써요. 방법은 `block`(같은 프로세스, 끊긴 뒤 기기를 다시 엶)뿐이에요. 자식 프로세스 kill·Chromium 탭은 lab C13 어댑터 몫이에요.
