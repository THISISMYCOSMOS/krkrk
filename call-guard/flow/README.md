# flow — 오류 분류와 안전한 다시 하기 (묶음 ②, MASTER-PLAN C7)

call-guard 위에 얹는 작은 층이에요. `src/`는 건드리지 않고 call-guard 공개 진입점(`src/index.ts`)과 ui의 입력 분류(`ui/core/classify.ts`, CONTRACTS 5.5)만 써요.

- 오류·결과를 **다시 해도 됨(`retry`) / 기다림(`wait`) / 사람이 정함(`human`)** (+ 끝 `done`) 넷으로 가려요.
- **다시 보내는 것은 call-guard가 "안 보냄"(`wasNotSent`, I35)이라 하거나 체인으로 `dropped`를 증명한 경우뿐**이에요. 그 밖에 노드에 갔을 수 있는 것은 보내지 않고 `reconcile()`을 기다려요. `FailEntirely`는 TTL + 여유 전까지 `pending`이에요(같은 바이트가 아직 착지할 수 있음).
- 다시 보내기는 언제나 `guard.callTx`로 가요(B1: 같은 비공개 상태의 앞선 항목을 먼저 정리). guard를 돌아가는 길은 없어요.

```ts
import { createFlow } from './flow/index.ts';
const flow = createFlow({ guard, scope, readState: (addr, id) => providers.privateStateProvider.get(id), intents /* 앱의 지속 저장소 */ });
const r = await flow.call({ contractAddress, privateStateId, circuitId: 'vote', args });
// r.status: done | not-sent(다시 하기 버튼 → flow.retry(key)) | wait(나중에 flow.resume(key) 또는 guard.watch()) | human(r.decision.row) | open
// 앱을 다시 켰을 때: await flow.resume(key)
```

## 의도와 다시 켰을 때

`call()`은 보내기 전에 의도(키, 호출, 시작 때 저장 상태의 해시)를 `IntentStore`에 적고, 끝나면 지워요. 키(비공개 상태)마다 의도는 하나예요(guard도 비공개 상태마다 열린 호출 하나). `resume(key)`는 먼저 `reconcile()`을 묻고 그 줄로 판정해요. 일지에 그 키의 항목이 없으면 저장된 상태가 답해요.

- 시작 때와 **다름** → 끝(`done.no-entry`). guard는 착지한 호출의 다음 상태만 저장해요.
- 시작 때와 **같음** → 다시 보내도 됨(`not-sent.no-entry`). guard는 항목을 저장됨·`dropped` 증명·넘기기 전 실패일 때만 지워요. 예외는 운영자의 `discard({ force })` 하나이고, flow는 그것을 부르지 않아요.
- I26 밖이라 비교 불가 → 사람(`needs-decision.not-comparable`).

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
| `not-sent.no-entry` | retry | 일지에 항목 없음 + 저장된 상태가 의도 시작 때와 같음 | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `done.no-entry` | done | 일지에 항목 없음 + 저장된 상태가 의도 시작 때와 다름 | 의도 지움, 끝 |
| `needs-decision.not-comparable` | human | 저장된 상태가 I26 밖(해시로 비교 불가) | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음) |

- call-guard 결과 9종: `stored`→`done`, `dropped`→`dropped`(`.failed`), `pending`→`pending`(`.failed-until-ttl`), `offline`, `busy`, `conflict`·`undecidable`→`needs-decision.*`, `unreadable`→`locked.unreadable`, `foreign`.
- #1746(`beforeSubmit` 이름을 쓰는 외부 기여 초안, 병합 안 됨)의 두 오류는 6.0.0에 없어요. 나타나면 `name`으로 받을 뿐 공식이라 주장하지 않아요.
- 지갑 `classifySubmissionFailure`는 판정에 안 써요(CONTRACTS 5.5.1).
- ui와 같은 입력 표를 써요: 분류는 `ui/core/classify.ts`의 `fromError`·`fromOutcome`을 그대로 부르고, flow는 그 (상태, 이유)를 판정으로 옮기는 표만 가져요. 그래서 화면이 "다시 하기"를 보이는 상태(`RETRY_STATES`)와 flow가 다시 보내는 상태가 어긋날 수 없어요(어긋나면 `classify.ts`가 예외).

## 시험

| 시험 | 끝 기준 |
|---|---|
| `node test/flow.table.ts` | F3: 표 줄 전부를 실제 입력이 지나감, README = 코드 |
| `node test/flow.run.ts` | 드라이버 규칙: callTx로만 보냄, 기다림은 안 보냄, 사람 판정 뒤 resume은 안 보냄, 예산, 키당 의도 하나 |
| `node test/flow.grid.ts` | F1: 끊는 지점 9개 × 10회, 체인 반영 = 기기 반영, 이중 반영 0. F2: 같은 격자에 단순 백오프 재시도(B군)와 공식 오류의 상태를 바로 저장하고 다시 보내기(C군) |
| `npm test` + `src/` diff | F4 |

격자에는 9개 지점 밖 줄 셋(baseline, `fail-entirely-final`, `fail-entirely-replay`: 같은 바이트가 TTL 전에 다시 착지한다는 모델 가정)과 격자 자체 확인 M1(I35 거짓말, 그래도 guard.callTx로 감)·M2(거짓말 + guard 우회)를 더 돌려요. 격자는 lab의 가짜 체인·가짜 SDK·providers 프록시(`lab/engine/`, 9개 지점)를 빌려 써요. 방법은 `block`(같은 프로세스, 끊긴 뒤 기기를 다시 엶)뿐이에요. 자식 프로세스 kill·Chromium 탭은 lab C13 어댑터 몫이에요.
