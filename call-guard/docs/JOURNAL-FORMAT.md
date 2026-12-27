# 일지 형식 (call-guard 0.1.0, 0.1.0-rc2에서 값 범위·해시 정렬 명시, 0.1.0-rc4에서 `scope` 필드, B 묶음에서 `era` 필드, S8에서 `refused`·`slot`·`tx`·`resent`·`passedBy`·`passedRefused`와 옆 항목 키, R5에서 `noResend`, R7에서 `req`, X2에서 `mayCancel`·`cancelled`·`result`)

이 문서는 call-guard가 호출마다 남기는 일지 항목의 구조와 저장 방식을 적어요. 기준은 코드예요: 항목 필드는 `src/core/types.ts`의 `JournalEntry`, 암호화 봉투는 `src/core/seal.ts`, 저장소는 `src/journal/file.ts`(Node)·`src/journal/indexeddb.ts`(브라우저)·`src/journal/memory.ts`(시험용)예요. 코드와 이 문서가 다르면 코드가 맞고, 이 문서를 고쳐야 해요.

지금은 33필드예요(I250에서 `since`를 더함; 그 앞 32필드는 I152에서 `carriedTx`를 더함; 그 앞 31필드는 I110에서 `refusedBy`를 더함; 그 앞 30필드는 X2에서 `mayCancel`·`cancelled`·`result`를 더함). 앞선 기록: 27필드(R7에서 `req`를 더하고 `landed`·`refused`·`noResend`의 뜻을 넓힘; 옛 판과 섞어 쓰기는 2절 끝). 앞선 기록: 26필드(R5 `8e7bd6a`에서 `noResend`를 더함, 판 번호는 0.1.1-rc3 그대로). 앞선 기록: B 묶음 `3d364e0`(판 번호는 그때 0.1.1-rc1)에서 `era`를 더해 17필드예요. 앞선 대조: 0.1.0(코드는 0.1.0-rc5와 같음, `35958af` 위의 커밋, 16필드), `97965a6`(rc4에서 `scope`까지 16필드). Fable 검토 G 고침(`39b1e63`)은 필드를 바꾸지 않았어요(`JournalEntry` 그대로, 17필드). 새 `reason`은 결과·오류·사건에만 붙고 일지에는 적지 않아요. 바뀐 것은 `open()`이 무엇을 받아 적는지예요(아래 `era`, `ttl`, 3절).

## 1. 한눈에

- (계약 주소, 비공개 상태 id) 쌍마다 항목이 **하나**예요(`scope`를 주면 계정마다 하나). 이미 있으면 새 호출은 자리를 못 잡아요.
- 항목은 JSON으로 바꾼 뒤(`src/core/codec.ts`) AES-256-GCM으로 암호화해서 저장해요. 디스크와 IndexedDB에 평문 비공개 상태가 남지 않아요.
- 호출이 끝나면(저장됨, 버림, 사람이 정함) 항목은 지워져요. 남아 있는 항목은 "아직 정리되지 않은 호출"이에요.

## 2. 항목 필드 (`JournalEntry`)

필드 32개예요(I152에서 선택 필드 `carriedTx`를 더함; 그 앞은 I110에서 선택 필드 `refusedBy`를 더함; 그 앞은 X2에서 선택 필드 `mayCancel`·`cancelled`·`result`를 더함; 그 앞은 rc4에서 `scope`, B 묶음에서 `era`, 적대적 E2E 고침 S7에서 선택 필드 `origin`, 적대적 검토 고침 S8에서 선택 필드 `refused`·`slot`·`tx`·`resent`·`passedBy`·`passedRefused`를, 0.1.1-rc3에서 선택 필드 `landed`를, R5에서 선택 필드 `noResend`를, R7에서 선택 필드 `req`를 더함). 새 필드는 모두 선택이라 옛 항목도 그대로 읽혀요(없으면 거절 안 됨·자리의 항목·바이트 없음(다시 안 보냄)·0번·다시 보내도 됨·지나간 표시 없음·어떤 요청이었는지 모름). "언제 채워짐"은 `src/guard.ts`의 `callTxLocked`가 그 필드를 처음 쓰는 단계예요.

| 필드 | 타입 | 언제 채워짐 | 설명 |
|---|---|---|---|
| `key` | `string` | reserved | `sha256(contractAddress + "\u0000" + privateStateId)`의 16진수(`keyOf`, `src/core/hash.ts`). `scope`가 있으면 `sha256(scope + "\u0000" + contractAddress + "\u0000" + privateStateId)`. 파일 이름이자 IndexedDB 키라서, 한 쌍(계정마다)에 열린 호출은 하나뿐이에요. 비공개 상태가 없는 호출(I56)은 쌍이 아니라 **요청마다** 한 자리예요: 계정·계약·회로·인자로 만든 글을 `JournalStore.tag()`(일지 비밀번호에서 뽑은 열쇠의 HMAC-SHA-256)에 넣은 64자리 16진수. 비밀번호 없이는 이름에서 인자를 맞혀 볼 수 없어요. `tag()`가 없거나 인자를 비교할 수 없으면 회로마다 한 자리예요. |
| `id` | `string` | reserved | 이 호출 하나의 난수 UUID(`crypto.randomUUID()`). 덮어쓰기·지우기는 저장된 항목의 `id`가 같을 때만 해요. |
| `contractAddress` | `string` | reserved | 호출한 계약 주소. 정리할 때 이 주소의 비공개 상태 저장소를 열어요. |
| `privateStateId` | `string` | reserved | 비공개 상태 id. **빈 문자열이면 비공개 상태가 없는 호출이에요(I56, X2).** 그때 `prevHash`와 `nextHash`는 둘 다 `stateHash(undefined)`이고 `nextPrivateState`는 없어요. 그래서 이 형식을 모르는 옛 판이 정리해도 "이미 저장됨"으로 보고 저장소에 아무것도 쓰지 않아요. |
| `circuitId` | `string` | reserved | 호출한 회로 이름. 오류 문구와 로그에만 써요. |
| `phase` | `Phase` | reserved부터 단계마다 | `reserved`·`built`·`submitting`·`submitted` 중 하나. 뒤로 가지 않아요(3절). |
| `owner` | `Owner` | reserved | 이 호출을 돌리는 쪽. `{ pid, host, run, start?, thread? }`. `start`는 프로세스가 시작한 시각, `thread`는 스레드예요(0.2.0부터, I221. 옛 항목에는 없고 그때는 예전 규칙대로 봐요). 제출 전 단계에서 "주인이 살아 있나"를 볼 때만 써요. |
| `prevHash` | `string?` | built | 호출을 시작할 때 저장돼 있던 비공개 상태의 해시(`stateHash`). 저장 상태가 이것과 다르면 덮어쓰지 않아요(`conflict`). |
| `nextHash` | `string?` | built | `nextPrivateState`의 해시. 저장 상태가 이미 이것이면 "이미 저장됨"으로 보고 끝내요. |
| `nextPrivateState` | `unknown?` | built | 거래가 들어가면 저장소에 넣을 새 비공개 상태 자체. 증명 **전에** 적어요. 밖으로 내보내는 사본에서는 빠져요(4절). |
| `txIds` | `string[]?` | submitting | 완성된 거래의 식별자 전부. 노드에 넘기기 **직전에** 적어요. 16진수만 적고 앞의 `0x`는 떼요(I21). submitted 단계에서 노드가 돌려준 번호가 16진수이고 처음 보는 것이면 맨 앞에 더해요. |
| `ttl` | `string?` | submitting | 거래 TTL(ISO 시각). 거래 안 intent들의 TTL 중 가장 이른 값이에요. **체인 시간**이 이 값 + 여유(`ttlMarginMs`, 기본 120초)를 넘어야 "못 찾음"을 "안 들어감"으로 봐요. TTL 없는 거래는 보내지 않아요. |
| `network` | `string?` | reserved | 호출한 망의 제네시스 해시(`chain.genesis()`). 지금 망과 다르면 `foreign`으로 두고 지우지 않아요. |
| `since` | `number \| string?` | submitting | 거래를 만들기 전에 본 인덱서의 높이(I250). 그 높이까지의 블록에는 이 거래가 있을 수 없어요. 높이를 모르면 시각(ISO). 한 번 적으면 안 바뀌어요. "안 들어감"을 정할 때 어느 블록부터 볼지에 써요. 없는 옛 항목은 `createdAt`으로 봐요. |
| `origin` | `string?` | reserved | 이 호출을 한 **체인 인스턴스**: 그때 읽은 block 1의 해시(`ChainReader.identity()`의 `origin.hash`, I14). 같은 제네시스로 다시 만든 망(로컬 devnet `down` + `up`)을 가려내려고 적어요. `callTx`와 `open()`이 새 항목에만 적고, 한 번 적으면 바뀌지 않아요(I13, `checkTransition`). 지금 체인의 block 1 해시와 다르면 `foreign`이라 지우지 않고(`discard({ id })`만 지워요), 답에 block 1이 없으면(인덱서가 아직 맞추는 중 등) `offline`으로 두고 `discard`·`force`도 거부해요. **없는 항목**(0.1.1-rc1 이전에 쓴 항목, 체인에 block 1이 아직 없을 때 쓴 항목, `identity()`가 없는 리더로 쓴 항목)은 예전처럼 제네시스(`network`)만 비교해요. 단 지금 체인의 block 1 시각이 그 항목의 `ttl` + 여유를 넘으면 그 체인은 이 호출이 착지할 수 있던 때보다 뒤에 생긴 것이라 `foreign`으로 봐요. 그 안(TTL + 여유 이내)에 다시 만든 망은 구별하지 못하고 예전처럼 정해요(남은 틈, `test/upgrade.unit.ts` A16-N1~N3). 비밀이 아니라 밖으로 나가는 사본에도 있어요. |
| `scope` | `string?` | reserved | 이 호출을 한 계정(`GuardOptions.scope`, 권장 `walletProvider.getCoinPublicKey()`). guard에 `scope`가 있을 때만 적어요. 지금 guard의 `scope`와 다르면 `foreign`으로 두고 저장·삭제하지 않아요(I27). 없으면 키는 rc3 항목과 같아요. 0.1.1부터 `scope` 없는 항목은 `scope` 있는 guard에게 "다른 계정"이라 `foreign`이에요: 저장·삭제·`resolve` 안 함. 그 항목을 만든 계정에서 `scope` 없는 guard로 정리해요(I29). 0.1.0 코드는 `scope` guard도 예전처럼 정리해요. 비밀이 아니라 밖으로 나가는 사본에도 있어요. |
| `era` | `string?` | reserved | 이 호출을 만든 원장 시대(B8). guard가 쓰는 SDK의 `Sdk.era`이고, 없으면 `'v9'`(`LEDGER_ERA`)예요. `callTx`와 `open()`이 새 항목마다 적어요(G 고침: `open({ era })`로 준 값이 있으면 그 값, 옮겨 온 항목의 시대를 지켜요. guard의 시대는 guard를 만들 때 한 번 정해요, I46). 0.1.1-rc1 이전 항목에는 없고, 없으면 `'v9'`로 읽어요(`UNMARKED_ERA`, `eraOf`; 그 판들은 ledger-v9 거래만 만들고 읽었어요). 한 번 적으면 바뀌지 않아요(I13). guard의 시대와 다르면 빈 답이나 `FailEntirely`로 지우지 않고 `undecidable`로 남겨요(I37, `docs/INVARIANTS.md`). 착지는 그대로 저장해요. 비밀이 아니라 밖으로 나가는 사본에도 있어요. |
| `refused` | `string?` | 지갑이 거절했고 그것을 부른 쪽에 알릴 때 | 지갑이 `submitTx` 안에서 보내기를 거절한 시각(ISO, S8 I35). **`callTx`가 `WalletRefusedError`로 알린 거절에** 적어요(R5). 다시 보내기의 거절과 호출이 끝난 뒤 온 거절은 `noResend`이고, 다른 요청이 그 항목을 지나갈 때에야 같은 시각이 여기에도 적혀요(R10). DApp connector `APIError`(`type: 'DAppConnectorAPIError'`)의 `Rejected`·`PermissionRejected`, 또는 앱의 `NotSentError`일 때 적고 다시 읽어 확인해요. 이 항목은 체인 시간이 TTL+여유를 넘을 때까지 남고(넘긴 뒤 거절했을 수 있어서), 다시 보내지 않으며(I47), 다음 호출을 막지 않아요: 다음 호출이 먼저 체인에 묻고, 착지했으면 그 호출을 보내지 않아요. 한 번 적으면 바뀌지 않아요(I13). 같은 요청의 누름이 같은 바이트를 다시 넘길 때만 지워져요(I170, I174). **빈 문자열**은 거절이 아니에요(R7, I50): `landed` ②의 표시에만 있고, 0.1.1-rc3의 코드가 그 표시를 "이미 정리됨"으로 읽게 하려고 같이 적어요(없으면 옛 판은 열린 호출로 보고 `conflict`라고 할 수 있어요). 밖으로 나가는 사본에는 없어요. |
| `slot` | `string?` | 옆으로 옮길 때 | 옆 항목(아래 "옆 항목")에만 있어요: 원래 자리의 키. 그 자리의 잠금 아래에서 정리해요. 바뀌지 않아요(I13). |
| `tx` | `string?` | submitting | 노드에 넘긴 완성 거래의 바이트(16진수, `Sdk.txBytes`). 번호·TTL과 함께 넘기기 **직전에** 적어요(S8 I47). 체인 시간이 TTL 전인데 번호가 하나도 안 보이면 `reconcile()`·B1이 이 바이트를 **그대로** 다시 넘겨요(다시 짓지 않음, 같은 번호라 두 번 적용되지 않음). SDK가 바이트를 줄 수 없으면 없고, 그때는 다시 보내지 않아요. 밖으로 나가는 사본에는 없어요(4절). 바뀌지 않아요(I13). |
| `fallibleIn` | `number[]?` | submitting | 이 호출이 한 것이 **전부** 실패할 수 있는 부분(fallible)에만 있을 때, 그 구간 번호들(I150). 보장 부분에 조금이라도 있거나 모르면 안 적어요. 체인이 이 구간을 모두 실패로 보이면 호출은 체인에 남은 것이 없어요(`no-effect`). |
| `resent` | `number?` | 다시 보낼 때 | 이 바이트를 다시 넘긴 횟수(S8 I47). 넘기기 **전에** 하나 올려 적어요. 많아야 3(`RESEND_MAX`). 늘기만 해요(I13). |
| `noResend` | `string?` | 다시 보내기를 거절당했거나, 호출이 끝난 뒤 거절이 왔을 때 | **마지막으로 넘긴 것**을 지갑이 거절했다는 말을 들은 시각(ISO, R5, I35·I47·I49). 사람에게 알린 거절이 아니라서 보통의 보낸 항목으로 남아요: 다음 호출이 옆으로 옮기지 않고, 안 보이면 TTL + 여유 뒤 `dropped`예요. **R7부터 끝이 아니에요:** **같은 요청**의 다음 누름(`callTx`·`open()`)이 **같은 바이트**를 바로 이어 보내면서 이 필드를 지우고 `resent`를 하나 올려요(한 번의 쓰기). `reconcile()`·`watch()`는 이 필드가 있는 항목을 스스로 보내지 않아요(R10). **분명히 다른 요청**이 지나갈 때는 이 시각을 그대로 `refused`에도 적어(한 번의 쓰기) 보통의 거절된 호출로 만들고 옆으로 옮겨요(R10, I35·I47). 그렇게 옆에 있는 항목에 이 필드가 있고 `refusedBy`가 없으면 "지갑이 받은 적 있음"으로 읽어요: 같은 요청을 새 거래로 만들지 않아요(I174). 그 밖에는 바뀌지 않고(I13), 이 필드나 `resent`가 있는 항목에 다른 까닭으로 `refused`를 새로 적지 않아요(I35). 비밀이 아니라 밖으로 나가는 사본에도 있어요. (0.1.1-rc3은 이 필드를 "다시는 안 보냄"으로 읽어요.) |
| `refusedBy` | `'node'?` | 지갑이 아니라 노드가 거절했을 때, `refused`나 `noResend`와 같은 쓰기에서 | 노드가 받지 않은 바이트라는 표시(I110). 없으면 지갑의 거절이에요. 한 번 적으면 바뀌지 않고, 이 표시가 있는 항목은 같은 요청을 눌러도 다시 보내지 않아요. 비밀이 아니라 밖으로 나가는 사본에도 있어요. (0.1.1-rc3은 이 필드를 몰라서 `noResend`면 TTL + 여유까지 기다려요.) |
| `carriedTx` | `string?` | 백업에 실려 온 열린 호출을 적을 때 | 그 호출의 바이트(`tx`와 같은 꼴, I152). 이 기기에서는 아직 아무도 누르지 않아서 `tx`가 아니라 여기에 있어요. 같은 요청의 누름이 보내면서 `tx`로 옮기고 `resent`를 하나 올려요(한 번의 쓰기). `reconcile()`·`watch()`는 보내지 않아요. `tx`처럼 밖으로 나가는 사본에는 없어요. 0.1.1-rc4까지의 판은 이 필드를 몰라서 아무것도 보내지 않고 TTL + 여유까지 기다려요. |
| `passedBy` | `string?` | 다음 호출이 지나갈 때 | 옆 항목(거절된 호출)에만 있어요: 이 항목이 아직 열린 채로 바이트가 나간 다음 호출의 `id`(S8 I35 8). 그 호출의 바이트가 나가기 **전에**(`callTx`는 `recheckAside` 뒤, `open()`은 돌려주기 전) 적어요. 있으면 이 호출의 착지는 혼자 저장하거나 "이미 저장됨"으로 지우지 않고 `conflict`(`reason: 'double-landing'`)예요. 지워지지 않아요(I13). |
| `passedRefused` | `string[]?` | submitting (`open()`은 그 뒤 한 번 더) | 이 호출의 바이트가 나갈 때 아직 열려 있던 옆의 거절된 호출들의 `id`(S8 I35 8). `callTx`는 `submitting` 쓰기에 같이 적어요. 있으면 이 호출의 "이미 저장됨"은 `conflict`(`double-landing`)예요(같은 후보를 거절된 쪽이 저장했을 수 있어서). 빠지지 않아요(I13). |
| `landed` | `string?` | 착지해 저장됐는데 아직 아무도 결과를 못 들었을 때 | 착지를 보고 비공개 상태를 저장한 시각(ISO). 이때부터 항목은 "들어갔고 아직 사람에게 알리지 않음"이라는 **표시**예요. 체인에 다시 묻지 않고, 다시 보내지 않아요. 두 가지예요: ① 거절됐다던 호출(I35, ACCEPTANCE-RC3 #1, `refused`에 시각): 다음 `callTx`·`open()`이 `RefusedCallLandedError`를 던지며 지워요. ② 끊긴 호출(I50, R7, `holdUntold`를 켠 guard, 시작 길; `refused`는 `''`): **같은 요청**의 다음 누름이 한 번 멈추며 지워요. 둘 다 앱이 `guard.acknowledge(key, { id })`로 지울 수 있어요. `passedBy`와 함께 있지 않고, 한 번 적으면 바뀌지 않아요(I13). ②의 표시에는 `nextPrivateState`와 `tx`가 없어요(저장됐으니 필요 없음). |
| `req` | `string?` | reserved | 이 호출이 **어떤 요청이었는지**(I50, R7): `<난수 32바이트>.<그 난수를 열쇠로 한 SHA-256>`, 둘 다 16진수(`src/core/request.ts`). 해시하는 글은 회로 이름과 인자예요. **인자 자체는 어디에도 적지 않아요.** 열쇠가 항목마다 새 난수라 두 항목(두 기기)을 나란히 놓아도 같은 요청이었는지 보이지 않아요. 가리지 못하는 것: 이 항목을 **열 수 있는** 사람은 짐작한 인자(예/아니요)를 맞춰 볼 수 있어요. 그 사람은 같은 상자에서 새 비공개 상태와 거래도 읽어요. 항목 밖으로는 안 나가요: `EntryInfo`·사건·오류·결과·백업·지원 묶음에 없어요(4절). 없는 경우: 0.1.1-rc3 이하가 쓴 항목, `args` 없이 부른 `open()`, 비교할 수 없는 인자(함수, 클래스 인스턴스, 순환). 그때는 "모름"이라 같은 회로의 누름을 한 번 멈춰요. 한 번 적으면 바뀌지 않아요(I13). |
| `mayCancel` | `true?` | reserved | 이 호출을 돌리는 쪽이 지갑에 넘기기 전 단계마다 `<자리>.go` 잠금 아래에서 일지를 다시 읽는다는 표시(I54, X2). 이것이 있는 호출만 `cancel()`로 그만둘 수 있어요. 옛 판과 `open()`의 항목에는 없어요. 바뀌지 않아요(I13). |
| `cancelled` | `string?` | 넘기기 전에 사람이 그만뒀을 때 | 그만둔 시각(ISO, I54, X2). `reserved`·`built`에만 있고, 지워지지 않고, 있으면 `submitting`으로 갈 수 없어요. 정리는 주인이 살아 있어도 `dropped`(보낸 적 없음)예요. |
| `result` | `{ value? } \| { lost }`? | built | 회로가 돌려준 값(I55, X2). `{}`는 아무것도 안 돌려줌, `{ value }`는 그 값(`encode()`), `{ lost }`는 일지가 그대로 담지 못하는 값이었다는 것과 그 자리·종류(값과 열쇠 이름은 없음). 새 상태와 함께 한 번 적고 바뀌지 않아요. **비공개**: 봉투 안에만 있어요. `landed` 표시에도 남아요. 없으면 0.1.1-rc3 이하나 `result` 없는 `open()`이 적은 것이에요. 옛 판은 이 칸을 모른 채 지키고, 항목을 지울 때 함께 지워요(`test/upgrade.rc3.ts` 5). |
| `createdAt` | `string` | reserved | 항목을 만든 시각(ISO, 기기 시계). 목록 정렬에만 써요. |
| `updatedAt` | `string` | 쓸 때마다 | 마지막으로 다시 쓴 시각(ISO, 기기 시계). Node에서 제출 전 항목이 `maxBuildMs`(기본 30분)보다 오래되면 주인이 버린 것으로 봐요. |

`Owner`의 필드:

| 필드 | 타입 | 설명 |
|---|---|---|
| `pid` | `number` | Node는 프로세스 번호. 브라우저는 늘 `0`. |
| `host` | `string` | Node는 `os.hostname()`. 브라우저는 늘 `'browser-tab'`. |
| `run` | `string` | 실행마다 새로 뽑는 UUID. 번호가 같아도 이 값이 다르면 죽었다 다시 뜬 프로세스로 봐요(컨테이너의 1번 프로세스 같은 경우). |

시간 필드 중 판정에 쓰는 것은 `ttl`이고, 비교 대상은 인덱서에서 읽은 체인 시간이에요. `createdAt`은 `since`가 없는 항목에서 어느 블록부터 볼지에만 써요(30분 여유, I250). `updatedAt`은 판정에 쓰지 않아요.

### 0.1.1-rc3과 섞어 쓰기 (R7, `test/upgrade.rc3.ts`)

- **rc3이 남긴 항목(`req` 없음):** 착지하면 "어떤 요청이었는지 모름"인 표시가 돼요. 같은 회로의 누름을 한 번 멈추고(인자를 비교하지 못해서), 다른 회로는 바로 보내요.
- **rc3이 적은 `noResend`:** `req`가 없어 어떤 요청이었는지 비교할 수 없어요. 그래서 이 판도 바이트를 다시 보내지 않고, 모든 누름이 TTL + 여유까지 기다려요(R10; rc3과 같음).
- **이 판의 표시를 rc3이 읽으면:** 저장된 상태가 그 뒤 바뀌었어도 `conflict`가 아니라 `stored`로 읽고 남겨 둬요. 자리의 표시면 다음 누름을 보내고 `earlier`로 말하고(rc3이 늘 하던 대로), 옆 항목이면 요청을 가리지 않고 한 번 멈춰요.
- **이 판의 열린 항목을 rc3 탭이 정리하면:** 저장하고 지워요. 표시가 남지 않으니 그 뒤 같은 요청을 다시 누르면 보내요(한계).

### 옆 항목 (S8, I35·I6)

지갑이 거절한 호출(`refused`)이 체인에 아직 안 보이는데 같은 비공개 상태에 다음 호출이 오면, 그 항목은 자리를 비켜 **옆 항목**이 돼요: 키는 `sideKey(slot, id) = <slot>.r.<id>`(`src/core/types.ts`, `isSideKey`가 `/^[0-9a-f]{64}\.r\.[0-9A-Za-z-]+$/`로 알아봄), `slot`에 원래 자리 키, 나머지 필드는 그대로예요. 먼저 새 키에 `create`하고, 그다음 자리의 사본을 id로 `remove`해요(그 사이 끊기면 같은 호출의 사본이 둘이고, 둘 다 같은 판정으로 정리돼요). 옆 항목은 자리의 잠금(`lockKeyOf(key) = slot`) 아래에서 정리·`resolve`·`discard`해요. 파일 일지에서는 `<dir>/<slot>.r.<id>.entry`, IndexedDB에서는 같은 문자열 키예요. "쌍마다 항목 하나"(I6)는 자리 키에 대한 말이고, 옆 항목은 따로 세요. `pending()`·`reconcile()` 결과에는 옆 항목도 그 키로 나와요.

## 3. 단계와 단계마다 있는 필드

```
reserved ──▶ built ──▶ submitting ──▶ submitted ──▶ (판정) ──▶ 항목 지움
```

| 단계 | 뜻 | 이 단계에서 새로 채워지는 필드 | 정리 방법 |
|---|---|---|---|
| `reserved` | 자리만 잡음. 아직 아무것도 만들지 않음 | `key`, `id`, `contractAddress`, `privateStateId`, `circuitId`, `phase`, `owner`, `network`, (`origin`), (`scope`), `era`, `createdAt`, `updatedAt` | 주인이 없으면 지움(`dropped`) |
| `built` | 증명 전 거래를 만들었고 새 상태를 적음. 아무것도 보내지 않음 | `prevHash`, `nextHash`, `nextPrivateState` | 주인이 없으면 지움(`dropped`) |
| `submitting` | 거래 번호와 TTL을 적고 노드에 넘기는 중. 도착했을 수도 있음 | `txIds`, `ttl`, (`tx`) | 체인만 정함(S8: TTL 전이고 안 보이면 `tx`를 다시 넘김) |
| `submitted` | 노드가 받음 | (노드 번호를 `txIds`에 더할 수 있음), (`refused`: 지갑이 거절했으면 이 단계 대신 `submitting`에 붙음), (`resent`·`noResend`: `submitting`에도 붙음) | 체인만 정함 |

`open(spec)`(B7)으로 만든 항목은 `reserved`·`built`를 거치지 않고 `submitting`(기본) 또는 `submitted`로 바로 적혀요. 그때 `prevHash`·`nextHash`·`nextPrivateState`·`txIds`·`ttl`이 한 번에 채워져요. 자리 규칙(I6)과 제출 전 확인(I3, I4, I21)은 `callTx`와 같아요. G 고침(I42): `ttl`은 2001-09-09 뒤 밀리초 시각이어야 해요(그 전이면 아무것도 적지 않음). `submitted`로 적을 때 `prevHash`는 호출자가 준 값(`prevHash` 또는 `prevPrivateState`의 해시)이고, 지금 저장값으로 채우지 않아요. 같은 `id`의 항목이 이미 있으면 단계·모든 `txIds`·`ttl`·`nextHash`·`era`·`network`·(준) `prevHash`가 같을 때만 다시 쓰지 않아요. 돌려주기 직전 다시 읽은 항목을 `checkOpened`가 봐요.

다시 쓸 때마다 `checkTransition`(`src/core/invariants.ts`)이 확인해요: `key`·`id`는 그대로, 단계는 뒤로 가지 않음, 한 번 적은 `txIds`는 빠지지 않음, 한 번 적은 `ttl`·`prevHash`·`nextHash`는 바뀌지 않음, `era`(없으면 `'v9'`로 읽음)는 바뀌지 않음, S8: `refused`·`slot`·`tx`는 한 번 적으면 바뀌지 않고(R7: 거절되지 않은 호출이 `landed` 표시가 될 때 `tx`만 지움) `resent`는 늘기만 하고, `passedBy`는 지워지지 않고 `passedRefused`의 id는 빠지지 않음, `landed`·`req`는 한 번 적으면 바뀌지 않음, `noResend`와 `carriedTx`는 `resent`를 올리는 쓰기에서만 지워짐(I12, I13, I152), `resent`나 `noResend`가 있으면 `refused`를 새로 적지 않음(R10: `noResend`와 같은 시각일 때만 됨, I35). 노드에 넘기기 직전에는 `checkSubmittable`이 저장소에서 다시 읽은 항목이 이 호출이고, 단계가 `submitting`이고, 번호와 TTL이 다 적혀 있는지 봐요(I3, I4, I21).

## 4. 밖으로 나가는 사본 (`EntryInfo`)

사건(`onEvent`), 오류(`PendingCallError.entry`, `CallNotStoredError.entry`), `reconcile()` 결과, `pending()` 결과에 담기는 항목은 `entryInfo()`가 만든 **얼린 사본**이에요(I25).

- 빠지는 필드: `nextPrivateState`, `result`(I55, X2: 회로가 돌려준 값), `tx`(S8: 거래 바이트는 사건·오류로 나가지 않음), `req`(R7: 요청의 지문도 나가지 않음), 그리고 `refused`가 빈 문자열이면 그것도.
- 남는 필드: `key`, `id`, `contractAddress`, `privateStateId`, `circuitId`, `phase`, `prevHash`, `nextHash`, `ttl`, `network`, `origin`(있으면), `scope`(있으면), `era`(있으면), `refused`·`slot`·`resent`·`passedBy`(있으면, S8), `since`(있으면), `landed`·`noResend`·`refusedBy`(있으면), `mayCancel`·`cancelled`(있으면, X2), `createdAt`, `updatedAt`, 그리고 얼린 복사본인 `owner`·`txIds`·`passedRefused`(있으면).
- 사본을 바꿔도 일지에는 아무 영향이 없어요.

## 5. 암호화 봉투 (버전 3)

저장소에 들어가는 값은 항목 JSON 자체가 아니라 아래 봉투 문자열이에요(`seal()`).

```json
{ "v": 3, "kdf": "pbkdf2-sha256", "it": 600000, "iv": "<12바이트 16진수>", "data": "<암호문 || GCM 태그, base64>" }
```

| 필드 | 설명 |
|---|---|
| `v` | 봉투 버전. 지금은 `3`. 읽을 때 `3`이 아니면 "unsupported journal envelope"로 실패하고, 그 항목은 `unreadable`이 돼요. |
| `kdf` | 키 유도 방식 이름. 늘 `"pbkdf2-sha256"`. 다른 이름이면 열어 보지 않고 "unsupported journal envelope"로 실패해요(`unreadable`, 항목은 그대로). 0.1.1-rc3의 R4 고침 전에는 확인하지 않았어요. |
| `it` | PBKDF2 반복 횟수. 쓸 때 `PBKDF2_ITERATIONS`(600,000)를 적어요. 읽을 때는 저장소가 만들 때 유도한 키를 쓰니, 이 값이 양의 정수가 아니거나 600,000이 아니면 "unsupported journal envelope"로 실패해요(틀린 비밀번호로 보이지 않게). |
| `iv` | AES-GCM 초기화 벡터. 쓸 때마다 새 난수 12바이트. |
| `data` | AES-256-GCM 암호문과 태그를 이어 붙여 base64로 적은 것. |

- 키: 비밀번호(12자 이상)와 32바이트 소금으로 PBKDF2-SHA256, 600,000회. 저장소마다 한 번 유도해서 써요. WebCrypto(`globalThis.crypto.subtle`)만 써서 Node 22 이상과 보안 맥락(https, localhost)의 브라우저에서 같은 코드가 돌아요.
- 소금은 봉투에 없고 저장소에 따로 하나 있어요(6절). 소금이나 비밀번호가 바뀌면 모든 항목이 `unreadable`이에요.
- **비밀번호의 유니코드 형태(NFC·NFD):** 같은 글자를 다른 운영체제에서 치면 다른 바이트일 수 있어요(한글·악센트). 쓸 때는 **친 그대로** 유도한 키로 봉하고(옛 일지·옛 판과 그대로 통함), 읽을 때는 그 키로 안 열리면 NFC·NFD 형태의 키로도 열어 봐요. 형태가 하나뿐인 비밀번호(ASCII 등)는 키도 하나예요. NFKC로만 같은 글자(전각 숫자 등)는 다른 비밀번호예요.
- 암호화 전 평문은 `encode()`의 JSON이에요. `bigint`는 `{ "$b": "<10진수>" }`, `Uint8Array`는 `{ "$u": "<16진수>" }`로 적어요. `Buffer`를 쓰지 않아서 Node와 브라우저에서 같은 상태가 같은 해시를 가져요.
- **값 범위(I26, 0.1.0-rc2):** `nextPrivateState`(그리고 해시하는 바탕 상태)는 이 코덱이 정확히 되살리는 값만 돼요: `null`, 불리언, 문자열, 유한한 수(`-0` 제외), `bigint`, `Uint8Array`(정확히 그 원형), 빈 칸·덧붙은 속성 없는 배열, 원형이 `Object.prototype`/`null`인 평범한 객체(열거 가능한 문자열 열쇠의 데이터 속성만)로 이것들을 담은 것. 열쇠가 `$b`나 `$u` **하나뿐인** 객체는 표지와 겹쳐서 빼요. 맨 위의 `undefined`/`null`은 "상태 없음"이에요. 0.2.0부터는 아래 둘째 꼴로 더 담아요. 어느 꼴로도 못 담는 것(클래스 인스턴스, 함수, `BigInt64Array`, `ArrayBuffer`, 잘못된 `Date`, 객체·배열 안의 `undefined`, 순환)은 guard가 일지에 적기 전에 `JournalValueError`로 막아요(`src/core/codec.ts` `assertJournalable`). 그래서 이 범위에서는 `decode(encode(x))`가 `x`와 같아요. 형식 자체(표지 두 개)는 그대로예요.
- **둘째 꼴 `cg2:`(I235, 0.2.0):** 값 안 어디에든 위 범위 밖의 것이 있으면 글 전체가 `cg2:` + JSON이에요. 그 안에서는 `$`로 시작하는 열쇠 **하나뿐인** 객체가 표지예요: `$m` Map(`[[열쇠, 값], …]`), `$s` Set, `$d` Date(밀리초), `$l` URL, `$r` RegExp, `$t` 다른 숫자 배열, `$f` Buffer, `$n` `NaN`·`Infinity`·`-Infinity`·`-0`, `$b`, `$u`. 앱의 객체가 우연히 그런 모양이면 `$o`로 감싸요. 위 범위의 값은 한 글자도 다르지 않게 첫째 꼴로 적어요. 0.1.1 이하는 `cg2:`를 읽지 못해 `unreadable`로 두고 지우지 않아요. 이 꼴의 `canonical`에는 JSON에 없는 글자(`Map[…]`, `Date(…)` 등)를 써서 첫째 꼴의 어떤 값과도 해시가 같아지지 않아요. `Map`과 `Set`은 넣은 순서가 해시에 들어가고, 숫자 배열은 바이트가 아니라 값으로 해시해요.
- `prevHash`·`nextHash` = `stateHash(x)` = SHA-256(16진수 소문자 64자) of `canonical(x)`: `encode`와 같은 표지를 쓰되 **객체 열쇠를 정렬**한 문자열이에요(0.1.0-rc2부터; rc1은 열쇠 순서 그대로의 `encode(x)`였어요). 저장소가 열쇠 순서를 바꿔 돌려줘도 같은 해시예요. 상태 없음(`null`/`undefined`)은 `"null"`의 해시예요.
- **같은 바이트를 밖에서 쓰기(B9):** `@proof-kit/call-guard/seal`이 이 절의 함수를 그대로 내보내요: `seal`, `unseal`, `deriveKey(password, saltHex, iterations = PBKDF2_ITERATIONS)`, `newSalt()`(32바이트 16진수), `PBKDF2_ITERATIONS`, `encode`, `decode`. 일지 저장소가 쓰는 함수와 같은 것이라(사본 아님), 여기서 봉한 상자는 같은 키로 `FileJournalStore`·`IndexedDbJournalStore`가 열고, 반대도 돼요. `node:`·브라우저 전용 API를 쓰지 않아요(WebCrypto는 `globalThis.crypto`). 다른 꾸러미(백업 상자, 곁 파일)가 같은 형식을 써야 할 때 쓰는 길이에요.
- 0.0.2의 봉투 버전 2(scrypt)는 읽지 않아요. 쓰는 사람이 없어서 옮기는 코드도 없어요.

## 6. 저장소별 배치

### Node: `FileJournalStore(dir, password, opts?)`

| 경로 | 내용 |
|---|---|
| `<dir>/salt` | 소금(32바이트, 16진수 문자열). 처음 열 때 한 번만 만들어요: 임시 파일에 쓰고 fsync → `link()` → 폴더 fsync. 다른 프로세스가 반쯤 쓴(빈) 소금을 읽는 순간이 없어요. |
| `<dir>/<key>.entry` | 항목 하나의 봉투. 보이는 순간 언제나 내용이 다 들어 있어요(아래 `create()`). |
| `<dir>/<key>.entry.<uuid>.tmp` | `create()`·`put()` 도중에만 있는 임시 파일. |
| `<dir>/<key>.lock` | `put()`·`remove()`가 몇 밀리초 잡는 키별 작업 잠금. 내용은 `{pid, host, run, start, thread, at, n}` JSON이고, 역시 임시 파일 + `link()`로 만들어요. |
| `<dir>/<잠금 이름>.<n>.brk` | 잠금 파일의 내용을 바꾸거나 깰 권리(I220). 내용마다 하나만 만들 수 있고, 몇 밀리초 뒤 없어져요. |
| `<dir>/<key>.hold` | guard가 그 비공개 상태를 읽고 짓고 넘기고 정리하고 쓰는 동안 잡는 키별 프로세스 간 잠금(I18). 지갑의 답과 블록을 기다리는 동안은 놓아요(R5, I49). 내용 형식은 `.lock`과 같아요. |
| `<dir>/<key>.call.hold` | 호출 잠금(`callLockOf(key)`, R5): `callTx`·`open()`이 시작부터 끝까지 잡아요. 항목이 아니에요. |
| `<dir>/<key>.go.hold` | 결정 잠금(`goLockOf(key)`, I54, X2): 지갑에 넘기기 전의 단계 쓰기와 `cancel()`이 아주 잠깐 잡아요. 항목이 아니에요. |

- `create()`: 봉투를 임시 파일에 쓰고 fsync → `link(tmp, <key>.entry)` → 임시 파일 지움 → 폴더 fsync. `link()`는 이름이 있으면 `EEXIST`로 실패하니 자리 잡기가 원자적이고, **빈 파일이 보이는 순간이 없어요**(0.1.0-rc1은 `wx` 열기 뒤 쓰기라 그 사이 다른 프로세스가 빈 파일을 봤어요: T3 버그 1). 이름이 있으면 `false`. 단 그 파일이 **비어 있고 1분(`EMPTY_DEBRIS_MS`)보다 오래됐으면** 옛 판의 `create()` 충돌 잔해로 보고 작업 잠금 아래에서 다시 확인한 뒤 지우고 한 번 더 시도해요. 1분보다 새 빈 파일은 옛 판 프로세스가 아직 쓰는 중일 수 있어서 건드리지 않아요.
- `put()`: 작업 잠금 아래에서 저장된 항목을 읽어 `id`가 다르면 `JournalOwnershipError`. **빈 파일**은 다른 프로세스의 `create()`가 아직 쓰는 중일 수 있어 남의 것으로 보고 `JournalOwnershipError`예요. 저장된 항목의 `id`를 **읽지 못하면**(풀 수 없음, `EIO` 같은 읽기 오류) 아무것도 바꾸지 않고 그 오류를 던져요(0.1.1, I33 나). 이름이 있으면 임시 파일 fsync → 이름 바꾸기, **이름이 없으면**(그 사이 정리됨) `link()`로만 다시 만들어요: 그 사이 다른 호출이 `create()`로 자리를 잡았으면 `EEXIST` → `JournalOwnershipError`. 그다음 폴더 fsync(I3). 폴더 fsync를 못 하는 플랫폼(EISDIR, EPERM, EINVAL, ENOTSUP, EBADF)은 건너뛰고, 다른 오류는 그대로 올려요.
- `get()`: 파일이 없으면 `null`. **빈 파일도 `null`**이에요(옛 판 `create()` 잔해). 풀 수 없으면 `JournalUnreadableError`. 잠그지 않아요.
- `list()`: `.entry` 파일 전부. 못 읽는 항목은 던지지 않고 `unreadable`에 담아요. 항목은 `createdAt` 순. `listInfo()`는 같은 목록을 `EntryInfo`(평문 `nextPrivateState` 없는 동결 사본)로 돌려줘요.
- `remove(key, id?)`: `id`를 주면 먼저 잠금 없이 한 번 보고(남의 것이면 바로 끝), **작업 잠금 아래에서 다시 읽어** 저장된 항목이 그 호출일 때만 지워요. 잠금을 쥔 동안에는 다른 `put`·`remove`가 끼어들 수 없고 `create()`는 이름이 있는 동안 실패하니, 확인과 지우기 사이에 새 항목이 생겨 지워지는 일이 없어요(T3 버그 2). 빈 파일이면 그대로 둬요. 저장된 항목의 `id`를 읽지 못하면 아무것도 지우지 않고 던져요(0.1.1, I33 나). `id` 없는 `remove(key)`만 읽지 않고 지워요(읽을 수 없는 항목의 `discard`). 지운 뒤 폴더 fsync. 지운 뒤 fsync가 실패하면 `removed: true`를 실은 오류를 던져요(지워졌지만 지속은 확인 못 함; guard는 이것을 `journal: 'unknown'`으로 알려요, I31).
- `hold(key)`: guard가 쓰는 프로세스 간 잠금. **직접 만든 `JournalStore`에도 있어야 해요:** 없으면 Node의 `createCallGuard`가 거절해요(프로세스를 하나만 띄우면 `oneProcess: true`, I226). 기다리지 않고, 살아 있는 다른 주인이 쥐고 있으면 `null`(guard는 `busy`/`PendingCallError`로 알려요). 해제가 실패하면(잠금 파일 지우기 `EIO` 등) 그 토큰을 이 프로세스의 "버려진 토큰" 목록에 넣고 오류를 던져요. 같은 프로세스는 그 잠금을 곧바로 다시 잡아요(같은 폴더를 연 다른 저장소 객체도). 다른 프로세스는 주인 pid가 살아 있으면 계속 기다려요(0.1.1, I30). 작업 잠금(`.lock`)도 같아요.
- `reopenable()`(S8, I31): 재시작 뒤 이 폴더의 항목을 읽을 수 있는지 봐요. 소금 파일을 다시 읽어, 없거나 못 읽거나 이 저장소가 열 때 읽은 소금과 다르면(다른 프로세스가 폴더를 지우고 다시 만듦) 그 이유를, 아니면 `null`을 돌려줘요. guard는 이유가 있으면 `journal: 'kept'` 대신 `'unknown'`이라고 말해요. `JournalStore`의 선택 메서드라 메모리 저장소에는 없어요(IndexedDB는 아래).
- 잠금이 버려졌다고 보는 경우: 같은 호스트에서 그 pid가 죽었거나, pid는 있지만 `start`가 달라 다른 프로세스임(재시작, 다시 쓰인 pid), 그 스레드만 끝났음(Linux), 마지막 부팅 전에 잡힘(`os.uptime()`), 내용이 깨짐, 또는 한도보다 오래됨(작업 잠금 30초, `hold`는 `holdStaleMs` 기본 30분: 다른 호스트는 살았는지 못 봐서 한도까지 기다려요). 버릴 때는 그 내용의 `.brk`를 먼저 만들고, 만든 하나만 내용을 다시 확인한 뒤 지워요. 그래서 여럿이 함께 깨도 새로 잡힌 잠금은 지워지지 않아요(I220. 0.1.1까지는 `rename` 뒤 확인이라 셋 이상이면 둘이 쥘 수 있었어요).
- `FileJournalStore.open(dir, password, { readOnly: true })`: 폴더나 `salt`가 없으면 던지고, 폴더·소금·잠금을 만들지 않아요. `get`·`list`·`listInfo`만 되고 `create`·`put`·`remove`·`hold`는 던져요(`doctor`가 써요).
- 남는 전제: 파일 시스템이 `link()`·`rename()`을 원자적으로 해야 해요(로컬 파일 시스템은 그래요. NFS 등 네트워크 파일 시스템은 전제 밖). `link()`를 못 하는 파일 시스템(일부 FAT·exFAT)에서는 `create()`가 던져요.

### 브라우저: `IndexedDbJournalStore(dbName, password)`

| 객체 저장소 | 키 | 값 |
|---|---|---|
| `meta` | `'salt'` | 소금(16진수 문자열). `add()`로 한 번만 만들어서, 탭 둘이 동시에 열어도 하나만 남아요. |
| `entries` | `<key>` | 항목의 봉투. |
| `entries` | `<key>#id` | 그 항목의 `id`(평문). 같은 트랜잭션 안에서 주인을 확인하려고 봉투 옆에 둬요. 난수 UUID라 비공개 정보가 아니에요. |

- 모든 쓰기는 `durability: 'strict'`인 readwrite 트랜잭션 하나이고, 트랜잭션이 끝난 뒤에 호출이 다음으로 가요.
- `reopenable(key?, id?)`(0.1.1-rc3, I31, ACCEPTANCE-RC3 #7): 새로 고친 탭이 이 항목을 읽을 수 있는지 봐요. 데이터베이스를 이름으로 다시 열어(없으면 만들지 않음) `salt`가 이 저장소의 키를 만든 그 소금인지, `<key>#id`가 그 `id`인지 보고, 아니면 그 이유를 돌려줘요. 2초까지만 기다려요. guard는 이유가 있으면 `journal: 'kept'` 대신 `'unknown'`이라고 말해요.
- `create()`는 같은 트랜잭션 안에서 키를 확인하고 `add()`해요. `put()`·`remove()`도 같은 트랜잭션 안에서 `<key>#id`를 확인해서, 탭 사이에서도 정확해요.
- `get()`·`list()`는 봉투를 푼 항목의 `id`를 `<key>#id`와 맞대요(0.1.1). `#id`가 없거나 다른 호출의 것이면 그 항목은 읽을 수 없음(`JournalUnreadableError`, `list()`는 `unreadable`)이에요. guard의 `reconcile()`은 `unreadable`로 알리고 `discard(key)`로 지워요.
- 봉투는 있는데 `#id`가 없으면 `put()`·`remove(key, id)`는 아무것도 바꾸지 않고 던져요(I33 나). `#id`가 다른 호출의 것이면 주인 확인은 `#id`를 따라가요: `put()`은 `JournalOwnershipError`, `remove(key, id)`는 그대로 둬요. 시험: `test/idb.unit.ts` "#id: written with every entry …", `test/journal-contract.unit.ts` "[indexeddb] …" 7줄.

### 배포 기록: `<name>-call-guard-deploys` (I60, 시작 길, 2026-12-24)

`cg.deploy`는 같은 형식·같은 암호화의 **다른 데이터베이스**를 써요. 처음 배포할 때(또는 배포가 든 백업을 복구할 때) 만들어져요. 필드는 그대로 27개이고 새 필드는 없어요. 다른 것은 값뿐이에요.

- `circuitId`는 `'(deploy)'`, `contractAddress`는 새 계약의 주소예요(거래를 만들면 정해져요).
- `nextPrivateState`는 `{ v: 1, signingKey, state }`예요: 계약 관리용 서명 키와 첫 비공개 상태. 봉투 안에만 있어요.
- 들어갔는데 아무도 못 들은 배포는 `landed` 표시로 남아요. 이때 `nextPrivateState`와 `tx`는 지워져 있어요.
- 옛 판은 이 데이터베이스를 열지 않아요. 호출 일지에는 배포가 섞이지 않아요.

### 시험용: `MemoryJournalStore`

같은 규칙(배타적 만들기, `id` 조건부 덮어쓰기·지우기)을 지키는 메모리 저장소예요. 암호화하지 않고 `encode()` 문자열을 그대로 둬요. 시험에만 써요.

## 7. 필드 대조표 (`src/core/types.ts` ↔ 이 문서)

| `JournalEntry` 필드 (types.ts 순서) | 이 문서 2절 | `entryInfo()` 사본에 있음 |
|---|---|---|
| `key` | 있음 | 예 |
| `id` | 있음 | 예 |
| `contractAddress` | 있음 | 예 |
| `privateStateId` | 있음(비공개 상태가 없는 호출은 빈 문자열) | 예 |
| `circuitId` | 있음 | 예 |
| `phase` | 있음 | 예 |
| `owner` (`pid`, `host`, `run`, 선택 `start`·`thread`) | 있음 | 예(얼린 복사본) |
| `prevHash` | 있음 | 예 |
| `nextHash` | 있음 | 예 |
| `nextPrivateState` | 있음 | **아니요**(I25) |
| `txIds` | 있음 | 예(얼린 복사본) |
| `ttl` | 있음 | 예 |
| `network` | 있음 | 예 |
| `scope` | 있음 | 예 |
| `origin` | 있음 | 예 |
| `era` | 있음 | 예 |
| `refused` | 있음 | 예 |
| `slot` | 있음 | 예 |
| `tx` | 있음 | **아니요**(S8) |
| `resent` | 있음 | 예 |
| `noResend` | 있음 | 예 |
| `refusedBy` | 있음 | 예 |
| `carriedTx` | 있음 | **아니요**(I152) |
| `passedBy` | 있음 | 예 |
| `passedRefused` | 있음 | 예(얼린 복사본) |
| `landed` | 있음 | 예 |
| `req` | 있음 | 예(열린 호출만, I144) |
| `createdAt` | 있음 | 예 |
| `updatedAt` | 있음 | 예 |

27개 대 27개, 빠진 것과 더한 것 없음(R7에서 다시 셈).

## 8. 이 형식을 보는 시험

`npm test` 출력의 `ok` 줄 이름이에요.

- `test/journal.unit.ts`: "second open call on the same private state refused", "no plaintext on disk", "reopen restores bigint/bytes", "wrong password refused", "list reports unreadable instead of throwing", "empty leftover of a crash inside create() reads as none", "I3 file journal: salt and create write a tmp file, fsync it, link it (never visible half-written), then fsync the dir; put fsyncs tmp before rename and dir after; …"
- `test/journal-xproc.unit.ts`(실제 OS 프로세스): "2 processes x 400 create/put/remove on one key: … 0 lost, … 0 empty files seen, nothing left over", "empty journal file: younger than a minute kept …; older is debris, cleared by create()", "put/remove id-conditional; put re-creates a removed entry only if the name is still free", "locks: live holder blocks (hold null, remove waits); dead pid / reused pid of this run / before boot / garbage / old other-host lock broken", "guard takes the journal's cross-process hold: …", "read-only open: …"
- `test/twoproc/repro-empty-create.ts`, `test/twoproc/repro-stale-remove.ts`(T3 재현, 이제 `ok:`로 끝나고 종료 코드 0)
- `test/idb.unit.ts`: "exclusive create", "reopen restores bigint/bytes", "wrong password: unreadable, listed not thrown", "put/remove conditional on entry id", "slot free again after remove", "#id: written with every entry; a box without it -> get/list unreadable, put/remove(key, id) refused with nothing changed, …"
- `test/journal-contract.unit.ts`(0.1.1, 세 저장소 공통 계약): "journal contract: 72 cases over 3 stores (none / same id / other id / unverifiable / read EIO + store-specific states x put, remove(k, id), remove(k), get); a failed id check changes nothing"
- `test/journal.unit.ts`(0.1.1): "I30 file journal: a hold whose release failed (unlink EIO) throws, and this process … takes the key again at once; a live hold still blocks", "remove then directory fsync EIO: throws with removed: true and the file is gone …"
- `test/hash.unit.ts`: "sha256 matches node:crypto (padding edges, utf-8)", "codec has no Buffer and round-trips bytes/bigint; stateHash stable"
- `test/calltx.unit.ts`: "I21 0x-prefixed id: journaled without 0x, looked up, stored", "I21 non-hex id from the node: not journaled, settled by the inspected ids", "I25 … no candidate-state bytes, entries frozen copies; mutating them changes no journal write"
- `test/invariants.prop.ts`: "I12/I13 runtime: second submit refused before it leaves; journal stays submitted with the first tx id"
- `test/settle.unit.ts`: "remove/put by entry id: a late reconcile leaves the newer call alone"
- B 묶음: `test/journal.unit.ts` "B9 call-guard/seal: a FileJournalStore box opens with deriveKey + unseal + decode (an entry without era reads back as written), and a box sealed with seal + encode is read by the store"; `test/settle.unit.ts` "B8 I13: the era of an entry never changes (unmarked reads as v9: unmarked -> v10 refused, unmarked <-> v9 allowed)", "B8/I37 a v10 guard: unmarked (v9) entries never dropped …", "B8/I37 way out: discard(key, { id, force: true, reason }) …"
- S8: `test/calltx.unit.ts` "S8 REPORT §2 마 FileJournalStore (3 cases: salt deleted / replaced, folder made again): journal 'unknown' with why, not 'kept' …", "S8 I47 (T3-RESULT): a cut-off call is sent again with its journaled bytes …"(`tx`·`resent`), "I35/F1+S8 wallet refused …"(`refused`, 옆 항목 `sideKey`), "S8 a refused call relayed and the next call with an equal candidate both land …"(`passedBy`·`passedRefused`, `open()`도); `test/invariants.prop.ts` model(옆 항목은 I6 키 검사에서 빼고 셈, `refused`·`slot`·`tx`·`resent`의 I13, 바이트가 나갈 때 `passedBy`·`passedRefused`)
- R5: `test/silent.unit.ts`(늦은 답과 다시 보내기의 거절이 `noResend`만 적음, 지워진 항목·다른 호출의 항목에는 아무것도 안 적음); `test/invariants.prop.ts` model(늦은 답이 바꿔도 되는 것은 `noResend`와 번호뿐)
- R7: `test/told.unit.ts`(`req`에 인자가 없고 항목마다 다름, 밖으로 안 나감, `landed`·`refused: ''` 표시의 모양과 지워지는 때), `test/silent.unit.ts`(`noResend`가 같은 요청의 누름에서 지워지고 같은 바이트가 감, 스스로는 안 감), `test/pressed.unit.ts`(R10: 다른 요청이 지나갈 때 `refused` = `noResend`), `test/upgrade.rc3.ts`(rc3 코드와 같은 폴더를 번갈아 씀, 5줄), `test/portable.export.ts`(백업에 `req` 없음), `test/support.unit.ts`(지원 묶음에 `req` 없음)
