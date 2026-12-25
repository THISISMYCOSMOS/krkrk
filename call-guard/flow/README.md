# flow — 오류 분류와 안전한 다시 하기 (묶음 ②, MASTER-PLAN C7)

call-guard 위에 얹는 작은 층이에요. `src/`는 건드리지 않고 call-guard 공개 진입점 `./browser`(`src/browser.ts`, node: 모듈 없음. 쓰는 함수는 `.`과 같은 것)와 ui의 입력 분류(`ui/core/classify.ts`, CONTRACTS 5.5)만 써요. 그래서 `@proof-kit/call-guard/flow`는 Node에서도 브라우저 번들에서도 돼요.

- 오류·결과를 **다시 해도 됨(`retry`) / 기다림(`wait`) / 사람이 정함(`human`)** (+ 끝 `done`) 넷으로 가려요.
- **다시 보내는 것은 call-guard가 "안 보냄"(`wasNotSent`, I35)이라 하거나 체인으로 `dropped`를 증명한 경우뿐**이에요. 그 밖에 노드에 갔을 수 있는 것은 보내지 않고 `reconcile()`을 기다려요. `FailEntirely`는 TTL + 여유 전까지 `pending`이에요(같은 바이트가 아직 착지할 수 있음).
- 다시 보내기는 언제나 `guard.callTx`로 가요(B1: 같은 비공개 상태의 앞선 항목을 먼저 정리). guard를 돌아가는 길은 없어요.

```ts
import { createFlow } from '@proof-kit/call-guard/flow';
let flow;
const guard = createCallGuard(providers, { journal, scope, onEvent: (e) => flow.onEvent(e) /* flow가 자기 항목 id를 적어요 */ });
flow = createFlow({ guard, scope, readState: (addr, id) => providers.privateStateProvider.get(id), intents /* 앱의 지속 저장소 */ });
const r = await flow.call({ contractAddress, privateStateId, circuitId: 'vote', args });
// r.status: done | not-sent(다시 하기 버튼 → flow.retry(key)) | wait(나중에 flow.resume(key) 또는 guard.watch()) | human(r.decision.row) | open | claimed(다른 탭이 처리 중)
// 앱을 다시 켰을 때: 열린 의도가 있으면 guard.reconcile()·watch()보다 먼저 await flow.resume(key)
```

`onEvent`를 이어 주지 않아도 안전한 쪽(보내지 않음, 끝이라 하지 않음)은 같지만, 끊긴 뒤 다시 켰을 때 자기 항목을 못 알아봐서 스스로 끝내지 못하고 사람에게 넘기는 일이 늘어요.

## 의도와 다시 켰을 때

`call()`은 보내기 전에 의도(키, 호출, 시작 때 저장 상태의 해시)를 `IntentStore`에 적고, 끝나면 지워요. 키(비공개 상태)마다 의도는 하나예요(guard도 비공개 상태마다 열린 호출 하나). 여러 탭·창이 같은 비공개 상태를 쓰면 의도 저장소도 함께 써야 해요(그러면 두 번째로 누른 탭은 `open`).

**의도 하나는 한 탭만 몰아요(REPORT 2026-12-22 §2 나).** 저장소를 함께 쓰는 두 탭이 다시 켜지며 같은 `sent: 'no'` 의도를 각자 `resume`하면 두 번 보냈어요. 이제 `call`·`resume`·`retry`는 먼저 의도를 잡아요(`flow.claimMode`):

- `web-locks`: 브라우저의 `navigator.locks`(키마다 잠금 하나, `ifAvailable`). 탭이 죽으면 잠금도 풀려요. 기본값이고, `locks: false`로 끌 수 있어요.
- `compare-and-set`: Web Locks가 없고 저장소에 `compareAndSet(key, expected, next)`(같은 `id`·`rev`일 때만 바꿈, 원자적)가 있으면 의도에 임차(`claim: { by, until }`, `claimMs` 기본 30초, 도는 동안 `claimMs/3`마다 갱신)를 적어요. 죽은 탭의 임차는 `claimMs` 뒤에 풀려요. 그 사이 다른 탭은 `claimed`와 `retryAfterMs`를 받아요. `MemoryIntentStore`는 이것을 갖고 있어요(한 프로세스 안).
- `none`: 둘 다 없으면 이 flow 인스턴스 안에서만 차례로 돌려요. 이때는 저장소를 탭·프로세스끼리 함께 쓰면 안전하지 않아요.

잡은 뒤의 쓰기는 모두 자기가 가진 판(`rev`)에 대한 `compareAndSet`이에요. 그래서 임차를 잃은 탭(예: 기다리는 중에 얼어 있던 탭)은 보내기 직전의 `sent: 'maybe'`도 못 적고, flow는 그 쓰기 없이는 보내지 않아요. 그 탭은 `claimed`로 끝나요.

보낼 때마다 그 직전에 의도에 `sent: 'maybe'`를 적어요. flow가 그 보내기가 체인에 안 갔고 갈 수도 없다는 **증거를 직접 봤을 때만** `sent: 'no'`로 바꿔요: `callTx`가 guard의 "안 보냄"(`wasNotSent`, `PendingCallError` 포함)으로 실패했거나, guard가 `dropped`로 증명했을 때(`CallNotStoredError`, 또는 이 의도 항목의 `reconcile()` 줄). 단 flow가 이 보내기의 `beforeSubmit`·`submitted` 이벤트를 이미 봤으면 그 뒤의 "안 보냄"은 증거로 치지 않아요(`checking.handed-over`: 보내지 않고 기다렸다가 체인으로 판정, 의도는 `'maybe'` 그대로). 전달한 뒤 거절로 답하는 지갑(REPORT §1)이 그 경우예요. `done`은 flow가 직접 본 것에서만 나와요: `callTx`의 값, 또는 이 의도 항목의 `stored` 줄.

지갑이 거절했다고 답한 경우(S8, I35 S8)는 증거가 아니에요. `WalletRefusedError`가 오면 guard는 그 항목을 지우지 않고 `refusedEntry`로 남겨 두고(TTL+여유까지, `settlesAfter`), flow는 의도를 `sent: 'maybe'` 그대로 두고 그 항목 id를 `refusedIds`에 적은 뒤 사람에게 넘겨요(`not-sent.wallet-refused`). 다시 보내는 길은 `retry(key)`·새 `call()`뿐이고, 둘 다 `guard.callTx`로만 보내요. 같은 guard가 보내기 전에 그 거절된 항목을 먼저 체인에 묻고 옆(`<key>.r.<id>`)으로 옮겨요. 그 항목이 이미 착지했으면 보내지 않고 `RefusedCallLandedError`로 답하는데, flow는 그 항목이 `refusedIds`에 있을 때만 `done.refused-landed`(끝)로 받고, 아니면(앱이 같은 비공개 상태로 직접 부른 호출, 다른 탭) 사람에게 넘겨요(`needs-decision.refused-landed-other`). 거절된 호출과 그 뒤 호출이 둘 다 착지했을 수 있으면(`double-landing`, 그 키의 줄이든 이 의도의 옆 항목 줄이든) 사람이 정해요. 그래서 S8 뒤로는 `onEvent`를 이어 주는 것이 거의 필수예요: 이벤트가 없으면 flow는 자기 보내기를 알아보지 못해 이런 경우를 더 자주 사람에게 넘겨요.

**어느 줄이 이 의도의 것인가(REPORT §2 가·다).** 의도는 마지막 보내기의 일지 항목 id(`entryId`)와 거래 id(`txIds`)를 적어 둬요. 출처는 그 보내기 동안 온 guard 이벤트(`journal`: 증명 전에 항목이 만들어질 때, `beforeSubmit`·`submitted`: 거래 id)와 그 보내기의 `CallNotStoredError.entry`예요. 이벤트는 그 보내기가 시작된 뒤 만들어진 항목만 받고, 한 보내기 동안 항목이 둘 보이면(같은 프로세스에서 앱이 같은 비공개 상태로 `guard.callTx`를 직접 부름) 어느 것도 적지 않아요. "안 보냄"이면 적은 id를 지워요(`PendingCallError`가 가리키는 항목은 다른 호출의 것). `reconcile()` 줄은 그 항목 id가 의도가 적은 것과 같을 때만 이 의도의 것이에요. 예전처럼 시각(`createdAt`)으로 견주지 않아요: 의도보다 뒤에 적힌 항목도 다른 호출(앱이 다른 회로로 부른 `guard.callTx`, 다른 탭)의 것일 수 있어서, 그 `dropped`를 "이 의도는 안 감"으로, 그 `stored`를 "이 의도 끝"으로 읽으면 두 번 보내기와 거짓 "완료"가 났어요. 적은 id가 없는 의도(이벤트를 안 이어 줌, 예전 flow의 의도)에는 어느 줄도 이 의도의 것이 아니에요.

`resume(key)`는 먼저 `reconcile()`을 묻고 그 줄로 판정해요. 다른 항목의 줄 가운데 이미 끝난 것(`stored`·`dropped`)은 "이 의도의 항목 없음"으로 읽고, 아직 남은 것(`pending` 등)은 그 줄대로 기다려요(그 항목이 자리를 잡고 있으니까요). 일지에 이 의도의 항목이 없으면:

- `sent: 'no'` → 다시 보내도 됨(`not-sent.no-entry`).
- `sent: 'maybe'`(또는 이 필드가 없는 예전 의도) → 사람(`needs-decision.no-entry`). flow는 보내지도 "끝"이라 하지도 않아요. 저장된 상태는 증거가 아니에요: 비공개 상태를 바꾸지 않는 회로는 착지해도 상태가 그대로이고(적대적 E2E f1: 앱의 `reconcile()`이 먼저 저장하고 항목을 지우면 예전 판은 "안 보냄"으로 보고 다시 보냈어요), 상태가 바뀐 것은 다른 탭의 호출 때문일 수 있어요(f5: 예전 판은 보내지 않은 쪽을 "완료"로 보였어요). 사람은 체인·앱 상태로 반영을 확인한 뒤 `abandon(key)`하고, 반영되지 않았으면 그 뒤 새로 `call()`해요. `retry(key)`도 같은 증거 없이는 보내지 않아요.

그래서 앱을 다시 켤 때는 열린 의도마다 `flow.resume(key)`를 `guard.reconcile()`·`watch()`보다 **먼저** 불러야 flow가 자기 항목의 줄을 직접 보고 스스로 끝내요(`stored` → 끝, `dropped` → 다시 보냄). 다른 `reconcile()`·`watch()`가 먼저 정리했거나, 앱이 같은 비공개 상태로 `guard.callTx`를 직접 불러 B1이 이 의도의 항목을 먼저 정리했으면 위의 사람 판정으로 가요(REPORT §2 가의 장면: 예전 판은 그 호출의 `dropped` 줄을 자기 것으로 읽고 다시 보냈어요). 안전한 쪽(보내지 않음, 끝이라 하지 않음)이지만 자동으로 끝나지는 않아요. guard는 착지하지 않은 항목을 `dropped` 증명·넘기기 전 실패일 때만 지우고, 예외는 운영자의 `discard({ force })` 하나예요. flow는 그것을 부르지 않아요.

`needs-decision.not-comparable`은 `call()` 시작 때 저장된 상태가 I26 밖이라 해시를 못 만들 때예요(아무것도 보내지 않음).

사람에게 넘긴 의도는 `resume()`이 스스로 보내지 않아요. 사람이 `retry(key)`(그래도 I35 안에서만) 또는 `abandon(key)`을 골라요. 보내기 횟수는 드라이브(`call`·`resume`·`retry` 한 번)마다 `maxRetries`(기본 2)이고, 기다림은 `maxWaits`(기본 3)번, 한 번에 `minWaitMs`–`maxWaitMs`(1–30초)예요. 더 긴 `pending`은 `wait`로 돌려주고 `guard.watch()`나 나중의 `resume()`에 맡겨요.

flow는 인덱서 id·커서를 저장하지 않아요(CONTRACTS 0.9). 의도에는 비공개 상태 대신 그 해시만 있어요(일지의 `prevHash`와 같은 값). 그 밖에 적는 것은 마지막 보내기의 일지 항목 id와 거래 id, 판(`id`·`rev`), 임차(`claim`)예요.

## 표 (F3)

`flow/table.ts`가 원본이고 `test/flow.table.ts`가 이 표와 코드가 같은지, 모든 줄에 실제 입력을 지나가게 하는지 봐요. 줄 이름은 ui 문구 키(`상태` 또는 `상태.이유`, CONTRACTS 5.1)와 같아요. 공식 오류는 `instanceof`가 아니라 등록된 `code`·`name`으로 가려요.

| 줄 | 판정 | 입력 | flow가 하는 일 |
|---|---|---|---|
| `done` | done | 의도가 적어 둔 항목(`entryId`)의 `stored`, callTx 값 | 의도 지움, 끝 |
| `done.refused-landed` | done | 이 의도의 거절된 항목(`entry.refused`)의 `stored` 줄, 또는 RefusedCallLandedError(`settled` stored)이고 그 항목이 이 의도가 거절로 적어 둔 것(`refusedIds`): 지갑이 거절했다던 보내기가 결국 착지(I35 S8) | 의도 지움, 끝(다시 보내지 않음) |
| `done.landed-untold` | done | 이 의도의 항목의 `stored`, reason `landed-untold`(`holdUntold`를 켠 guard, I50: 착지했고 아직 아무도 못 들음) | 의도 지움, `acknowledge(key, { id })`, 끝. 다음 의도는 새 동작이라 이 항목이 막으면 안 됨 |
| `dropped` | retry | 이 의도 항목의 `dropped`(체인이 못 들어간다고 증명, I35) | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `dropped.failed` | retry | `dropped`, detail FailEntirely(TTL+여유 지남) | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `pending` | wait | `pending` | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `pending.no-wallet-answer` | wait | `pending`, reason `no-wallet-answer`(지갑이 바이트를 받고 아직 답하지 않음, 체인에도 아직 없음, I49) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `pending.resent` | wait | `pending`, reason `resent`(일지에 적은 같은 바이트를 TTL 전에 다시 넘김, I47) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `pending.carried-unsent` | wait | `pending`, reason `carried-unsent`(백업에 실려 온 호출, 이 기기는 아직 안 보냄: 같은 요청을 다시 누르면 같은 바이트를 넘김, I152) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `pending.hand-over-refused` | wait | `pending`, reason `hand-over-refused`(같은 바이트를 다시 넘겼는데 지갑이 거절함, 잠긴 지갑도 이렇게 답함, I47) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `pending.failed-until-ttl` | wait | `pending`, detail FailEntirely(TTL+여유 전: 같은 바이트가 아직 착지 가능) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `offline` | wait | `offline` | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `busy` | wait | `busy` | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `needs-decision.conflict` | human | `conflict` | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): resolve(key, action, seen) |
| `needs-decision.double-landing` | human | `conflict`, reason `double-landing`(거절된 호출과 그 뒤 호출이 둘 다 착지했을 수 있음, I35 S8). 이 의도가 거절로 적어 둔 옆 항목(`<key>.r.<id>`)의 줄도 | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): resolve(key, action, seen)(`drop`이면 allowLanded) |
| `needs-decision.undecidable` | human | `undecidable` | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): resolve(key, action, seen) |
| `locked.unreadable` | human | `unreadable`, JournalUnreadableError | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 비밀번호 다시 또는 운영자 discard |
| `foreign` | human | `foreign` | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 계정·망 바꾸기 또는 운영자 discard |
| `not-sent` | retry | wasNotSent(err) / NotSentError(원인 무엇이든), PendingCallError 없이 표시된 것 | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `not-sent.coin-conflict` | wait | CoinConflictError(보내지 않음, 다른 거래가 같은 코인) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정 |
| `not-sent.value` | human | JournalValueError(같은 호출은 같은 이유로 또 실패) | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음) |
| `not-sent.insufficient-funds` | human | DAppConnectorAPIError `InsufficientFunds`(4.1.0), wasNotSent일 때만 | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 잔액 채우기 |
| `not-sent.wallet-refused` | human | WalletRefusedError(지갑이 submitTx에서 거절했다고 답함, 항목은 `refusedEntry`로 TTL+여유까지 남음, I35 S8) | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 사람이 거절함. retry(key)·새 call()은 guard.callTx로만 보냄(같은 guard가 그 항목을 먼저 체인에 묻고, 착지했으면 보내지 않음). 의도는 `sent: 'maybe'` 그대로 |
| `not-sent.refused-until-ttl` | retry | 이 의도 항목의 `pending`, reason `refused-until-ttl`(거절된 항목이 아직 체인에 없음, 다음 호출을 막지 않음) | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회). guard가 그 항목을 먼저 체인에 묻고 옆으로 옮김(착지했으면 RefusedCallLandedError). 사람 판정 뒤의 resume()은 보내지 않음 |
| `not-sent.node-refused` | human | CallNotStoredError 또는 이 의도 항목의 `pending`, reason `node-refused`(노드가 받지 않음, 체인에도 없음, I110) | 멈춤: 그사이 값이 바뀌었을 수 있어 사람이 정함. retry(key)는 guard가 앞 항목을 먼저 체인에 묻고 옆으로 옮긴 뒤 새로 보냄(착지했으면 보내지 않음) |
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
| `not-sent.no-entry` | retry | 일지에 이 의도의 항목 없음(다른 항목의 `stored`·`dropped` 줄 포함) + flow가 마지막 보내기의 "안 보냄"(wasNotSent)·`dropped`를 직접 봄(의도 `sent: 'no'`) | guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회) |
| `needs-decision.no-entry` | human | 일지에 이 의도의 항목 없음(다른 항목의 `stored`·`dropped` 줄, 항목을 적어 두지 못한 의도 포함) + 마지막 보내기의 결과를 flow가 못 봄(의도 `sent: 'maybe'`·없음): 다른 reconcile()·watch()가 저장했거나 안 갔을 수 있음. 저장된 상태가 같든 다르든 | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 반영을 확인한 뒤 abandon(key), 안 됐으면 그 뒤 새 call() |
| `checking.handed-over` | wait | wasNotSent 표시인데 flow가 이 보내기의 `beforeSubmit`·`submitted` 이벤트를 이미 봄: 노드에 갔을 수 있음(REPORT §1) | 보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정. 의도는 `sent: 'maybe'` 그대로 |
| `needs-decision.refused-landed-other` | human | RefusedCallLandedError인데 그 거절된 항목이 이 의도가 적어 둔 것이 아님(앱이 같은 비공개 상태로 직접 부른 호출, 다른 탭) 또는 `holdUntold` guard가 같은 요청이 앞서 반영됐다며 붙잡음(PendingCallError, `settled` `landed-untold`, I50): 이 의도는 보내지 않았음 | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음): 이 동작을 한 번 더 원하는지 사람이 정함(retry(key)면 보냄, 아니면 abandon(key)) |
| `needs-decision.not-comparable` | human | call() 시작 때 저장된 상태가 I26 밖(해시로 비교 불가) | 멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음) |

- call-guard 결과 9종: `stored`→`done`, `dropped`→`dropped`(`.failed`), `pending`→`pending`(`.failed-until-ttl`), `offline`, `busy`, `conflict`·`undecidable`→`needs-decision.*`, `unreadable`→`locked.unreadable`, `foreign`.
- #1746(`beforeSubmit` 이름을 쓰는 외부 기여 초안, 병합 안 됨)의 두 오류는 6.0.0에 없어요. 나타나면 `name`으로 받을 뿐 공식이라 주장하지 않아요.
- 지갑 `classifySubmissionFailure`는 판정에 안 써요(CONTRACTS 5.5.1).
- ui와 같은 입력 표를 써요: 분류는 `ui/core/classify.ts`의 `fromError`·`fromOutcome`을 그대로 부르고, flow는 그 (상태, 이유)를 판정으로 옮기는 표만 가져요. 그래서 화면이 "다시 하기"를 보이는 상태(`RETRY_STATES`)와 flow가 다시 보내는 상태가 어긋날 수 없어요(어긋나면 `classify.ts`가 예외).

## 시험

| 시험 | 끝 기준 |
|---|---|
| `node test/flow.table.ts` | F3: 표 줄 전부를 실제 입력이 지나감, README = 코드 |
| `node test/flow.run.ts` | 드라이버 규칙: callTx로만 보냄, 기다림은 안 보냄, 사람 판정 뒤 resume은 안 보냄, 예산, 키당 의도 하나. 적대적 E2E 회귀: f1(항목 없음 + 증거 없음 → 안 보냄), f5(다른 탭 때문에 바뀐 상태·다른 탭 항목의 `stored`는 끝 아님), f4(`flow` 진입점이 브라우저 번들됨). 적대적 검토 2026-12-22 회귀: §2 가(의도보다 뒤에 적힌 다른 항목의 `dropped`로 다시 보내지 않음, 이벤트로 적은 항목만 이 의도의 것), 나(저장소를 함께 쓰는 두 탭 → 한 번만 보냄: compareAndSet 임차·Web Locks, 임차를 잃은 탭은 못 보냄, 임차 갱신·풀기), 다(거절 뒤 다른 항목의 `stored`는 "완료" 아님), §1의 flow 쪽(전달을 본 뒤의 "안 보냄"은 증거 아님). 실패한 경우가 있어도 끝까지 돌고 실패 목록을 적어요 |
| `node test/flow.mutants.ts` (`npm run test:flow-mutants`) | flow 변이: `flow/`를 임시 사본에 복사해 변이를 하나씩 넣고 flow 시험(`flow.table`, `flow.run`, `flow.grid --runs 2`)을 돌려 잡히는지 봐요. 증거 규칙·임차·끝/항목 없음·다시 보내기 문턱·지갑 거절(S8: 거절을 증거로 받기, 남의 거절 착지를 끝으로 받기, `refusedIds` 안 적기, 옆 항목 줄 무시, 표의 지갑 거절을 다시 보내기로). 29개 |
| `node test/flow.grid.ts` | F1: 끊는 지점 9개 × 10회, 체인 반영 = 기기 반영, 이중 반영 0. F2: 같은 격자에 단순 백오프 재시도(B군)와 공식 오류의 상태를 바로 저장하고 다시 보내기(C군) |
| `npm test` + `src/` diff | F4 |

격자에는 9개 지점 밖 줄 셋(baseline, `fail-entirely-final`, `fail-entirely-replay`: 같은 바이트가 TTL 전에 다시 착지한다는 모델 가정)과 이벤트를 안 이어 준 flow(A0, 따로 보고: 두 번·잃음·앞섬 0이어야 함), 격자 자체 확인 M1(I35 거짓말, 이벤트 이어 줌: flow가 전달을 봤으니 거짓 "안 보냄"을 안 받음)·M1u(같은 거짓말, 이벤트 없음: flow는 I35를 믿을 수밖에 없어 두 번 보냄, 따로 보고)·M2(M1u + guard 우회, 빨개야 함)를 더 돌려요. A 팔은 guard 이벤트를 `flow.onEvent`로 이어 줘요. 격자는 lab의 가짜 체인·가짜 SDK·providers 프록시(`lab/engine/`, 9개 지점)를 빌려 써요. 방법은 `block`(같은 프로세스, 끊긴 뒤 기기를 다시 엶)뿐이에요. 자식 프로세스 kill·Chromium 탭은 lab C13 어댑터 몫이에요.
