# 레퍼런스: 쓰는 법, 결과, API

> English: [REFERENCE.en.md](REFERENCE.en.md) · 처음이면 [README](../README.md)와 [START.md](START.md)부터

call-guard가 돌려주는 값과 던지는 오류, 옵션, 앱이 해야 할 일을 모두 적은 문서예요. "한계 n"은 [LIMITS.md](LIMITS.md)의 번호예요. `I35`, `S8`, `R5` 같은 표시는 [INVARIANTS.md](INVARIANTS.md)의 규칙 번호와 고친 묶음의 이름이에요.

- 시작 길: [코드와 규칙](#공식-안내대로-만들었다면-시작-길-proof-kitcall-guardstart) · [권고 코드 표](#시작-길의-권고-코드-advicecode)
- [설치에서 알아 둘 것](#설치에서-알아-둘-것)
- 직접 붙이기: [전제와 `chain`](#쓰는-법) · [Node](#node) · [브라우저](#브라우저) · [돌려주는 것과 던지는 것](#calltx가-돌려주는-것과-던지는-것) · [나머지 API](#사건과-나머지-api)
- 판이 오르며 더해진 것: [`watch`·`wrap`·`open`](#011-b-묶음-스스로-정리-watch-wrap-open) · [`reason` 칸](#fable-검토-g-고침-open-규칙-force의-때-reason-칸) · [지갑 거절](#011-rc3-고침s8-지갑-거절-같은-바이트-다시-보내기-잘린-인덱서) · [답하지 않는 지갑](#011-rc3-고침r5-답하지-않는-지갑) · [같은 요청](#011-rc3-고침r7-새로-고친-뒤의-같은-요청-잠긴-지갑)
- [결과 9종](#결과-9종) · [같은 요청을 두 번 보내면](#같은-요청을-두-번-보내면-두-번-쌓이는-계약) · [앱을 올릴 때](#앱을-올릴-때) · [계정 이전 절차](#계정-이전-절차) · [공식 도구와의 경계](#공식-도구와의-경계)

## 공식 안내대로 만들었다면: 시작 길 (`@proof-kit/call-guard/start`)

**공식 안내대로만 만든 앱**(midnight-js 안내의 `submitCallTx`·`findDeployedContract`와 비공개 상태 저장소를 그대로 쓴 브라우저 DApp)을 위한 길이에요. 함수 하나가 guard·vault(공식 Level 저장소)·탭 사이 잠금·N1(이 기기에 비공개 상태가 없으면 새로 만들지 않음)·I50(결과를 못 들은 같은 요청을 모르고 두 번 보내지 않음)을 붙여요.

대상을 "처음 만드는 개발자"가 아니라 "공식 안내대로만 만든 앱"으로 적는 까닭: 평범한 과제만 받은 AI 개발자의 앱은 첫 연구에서 상태를 잃지 않았어요(8개 중 0개, [EVIDENCE](EVIDENCE.md#직접-짠-일지와의-비교)). 사람 개발자는 재지 않았어요. 그래서 누가 만드느냐가 아니라 앱이 어떻게 만들어졌느냐로만 말해요.

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';

const cg = await startCallGuard({ providers, wallet, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, // 끊긴 요청을 정리해요
  onBackupNeeded: (need) => show(need.advice.text, onBackupButton), // 백업이 없으면 첫 요청을 보내지 않고 이 문장이 와요
  onChange: (rs) => { for (const r of rs) if (r.advice.kind === 'show') show(r.advice.text);   // 기다리던 요청의 결과
    sendButton.disabled = rs.some((r) => r.advice.kind === 'auto'); } });
const spec = { contractAddress, privateStateId: 'voter', compiledContract };
let voting = await cg.join(spec);                       // 저장된 상태를 열기만 해요
if (!voting.ok) show(voting.advice.text);               // 예: 이 기기에 비공개 데이터가 없어요
while (!voting.ok && voting.advice.kind === 'auto') {   // 연결이 없어서 못 붙었어요: 5초마다 다시 해요
  await new Promise((r) => setTimeout(r, 5_000)); voting = await cg.join(spec);
  if (!voting.ok && voting.advice.kind !== 'auto') show(voting.advice.text);
}
if (voting.ok) {
  const r = await voting.contract.callTx.vote(choice);  // submitCallTx 대신. 실패는 r.ok가 false인 결과로 와요
  sendButton.disabled = !r.ok && r.advice.kind === 'auto'; // 확인하는 동안만 꺼요. onChange가 다시 켜요
  if (!r.ok) show(r.advice.text);                       // 사람에게 보일 문장 하나
  else if (r.earlier) show(r.earlier.advice.text);      // 앞서 누른 요청이 어떻게 됐는지
}
async function onBackupButton() { const b = await cg.setUpBackup({ showCode, ask, saveFile }); show(b.advice.text); } // 백업할 곳을 정하고 복구 코드를 보여 줘요
```

- **새로 고친 뒤에 같은 버튼을 또 누르면 한 번 멈춰요.** 앞 요청이 들어갔는데 결과를 못 들었으면 다음 누름을 한 번 멈추고 말해요(`already-done`). 하나 더 원하면 한 번 더 눌러요. 다른 요청은 멈추지 않아요. 알아보지 못하는 경우(다른 기기, 지운 저장소, 누를 때마다 새로 만드는 인자)와 두 번 갈 수 있는 경우(한계 24, 30, 37)는 [docs/START-DETAILS.md](START-DETAILS.md#지키지-않는-것) "지키지 않는 것" 8과 [LIMITS](LIMITS.md)에 있어요.
- 결과마다 기본 권고(`advice`)가 꼭 하나예요: 앱이 묻지 않고 해도 되는 일(`kind: 'auto'`, 체인을 다시 봄) 또는 사람에게 보일 문장 하나(`kind: 'show'`). `sendAgain`은 같은 요청을 다시 보내도 안전할 때만 참이에요. 프로그램이 스스로 다시 부르는 것은 `advice.first`가 없을 때만이에요(I297).
- 설치는 [README의 "설치"](../README.md#설치)와 같고, 시작 길은 선택 peer인 공식 Level 저장소 `@midnightntwrk/midnight-js-level-private-state-provider` ~6.0.0도 깔아야 해요(vault가 써요).
- 전체 예시(30줄), 시작 길이 대신 정한 것, 지키는 것과 지키지 않는 것: [docs/START.md](START.md).

- 이 길의 근거와 아직 재지 않은 것: [EVIDENCE.md](EVIDENCE.md#시작-길의-근거).

### 시작 길의 옵션 (`startCallGuard`)

| 옵션 | 무엇 |
|---|---|
| `providers`, `name`, `indexerUri` | 꼭 있어야 해요. midnight-js providers, 앱 이름(영문·숫자·`.`·`_`·`-`, 64자까지), 인덱서 http 주소 |
| `onChange(rows)` | 기다리던 요청의 결과(`Recovery[]`). 호출의 줄에는 `circuitId`와 `contractAddress`가 있고, 체인에서 성공했으면(`landed-but-changed`도) `txId`도 있어요([요청이 끝난 뒤](START-DETAILS.md#요청이-끝난-뒤에-앱이-할-일)) |
| `backup` | `'first'`(기본) 백업이 준비된 뒤에만 보내요(I161·I162). 모든 요청(비공개 데이터가 없는 계약의 것도), 배포, 키 교체, `transfer()`, `steps()`가 기다려요. `'remind'` 알리기만 해요 |
| `onBackupNeeded(need)` | `'first'`면 꼭 있어야 해요. 백업이 없어서 멈춘 누름마다 한 번. `need.advice.text`와 `setUpBackup()`을 부르는 버튼을 보여요. 파일을 손으로 받는 브라우저에서는 배포, 결제, 단계, 키 교체가 보내기 직전에 이것을 부르고 파일을 받을 때까지(5분) 기다려요. 이때 `need.cancel`이 있어요: 부르면 보내지 않고 끝나요 |
| `backupStore` | 앱의 저장소 `{ get, put, delete? }`([BACKUP-STORE](BACKUP-STORE.md)). 없으면 폴더나 파일이에요 |
| `strict` | 안 적으면: 페이지가 스스로 쓰는 자리(저장소, 고른 폴더)에서는 모든 요청이 백업에 담긴 뒤에 나가요. 손으로 받는 파일이면 보통 호출은 앞서 받은 파일로 나가요. `true`: 파일을 손으로 받는 자리에서도 매번 멈춰요. `false`: 첫 요청·배포·결제·단계·키 교체만 기다리고 나머지는 길어도 4초 뒤에 나가요(`backup: 'behind'`) |
| `onBackup(advice \| null)` | 백업 알림 문장. `null`이면 지워요 |
| `wallet` | 연결된 지갑. 증명 전 점검(I173)과 `transfer()`가 써요. 수수료를 다른 쪽이 내면 [이렇게](START-DETAILS.md#수수료를-내는-쪽이-요청마다-다를-때) |
| `releaseUnsent(tx)` | 앱이 지갑을 직접 가질 때만([자세히](START-DETAILS.md#앱이-지갑을-직접-가질-때-안-보낸-거래의-코인-풀기)) |
| `payerTtlMs` | 요금을 내는 서버가 거래를 보내기까지 하고 유효 시간도 늦출 때만: 그 서버가 주는 가장 긴 시간(ms, 맡긴 때부터). 답이 끊긴 요청을 그때까지 기다려요(I903, [자세히](START-DETAILS.md#수수료를-내는-쪽이-요청마다-다를-때)) |
| `lang` | `'ko'` 또는 `'en'`. 없으면 브라우저의 언어를 봐요 |
| `oldStores` | 이 앱이 전에 쓰던 저장소의 이름들. midnight-js의 기본 이름은 안 적어도 봐요. 거기 참여하려는 계약의 데이터가 있거나 알 수 없으면 `join()`과 `joinAsNew()`가 멈춰요. 안 적은 저장소는 못 알아볼 때가 있어요(I388, [자세히](START-DETAILS.md#이미-쓰던-앱에-넣을-때)) |
| `startAsNewBeside` | 데이터가 있어도 없는 것처럼 참여할 저장소의 이름들. 그 데이터는 옮겨 오지 않아요(I389) |

지갑의 거래 내역(`getTxHistory`)은 쓰지 않아요. 요청이 어떻게 됐는지는 체인에만 물어요.

멈춘 누름의 결과에는 `setUp()`이 있어요(문장 옆 버튼이 부를 것). 백업보다 먼저 나간 요청(`strict: false`)에는 `backup: 'behind'`가 있어요. `steps`의 결과에도 있어요.

### 시작 길의 요청과 참여 옵션

| 자리 | 타입 | 무엇 |
|---|---|---|
| `callTxWith(o)`, `batch(calls, o)` | `o.requestId?: string` | 앱이 준 이름. (회로, 이름)이 같으면 인자가 달라도 같은 요청이에요(I230). witness가 주는 값도 비교하지 않으니, 다른 요청으로 볼 값은 이름에 넣으세요. 앞 누름의 값으로 들어간 것이면 답이 그렇게 말해요: `earlier.firstInput`(I640) |
| 〃 | `o.patchState?: (stored) => next` | 앞 요청이 끝난 뒤, 저장된 값 위에, 증명 전에 써요(I231) |
| `join`·`joinAsNew`·`deploy`·`replaceAuthority`의 spec | `providers?: { zkConfigProvider?, proofProvider? }` | 이 계약의 회로 키와 증명기(I233) |
| `join`·`joinAsNew`의 spec | `signingKey?` | 다른 곳에 있던 이 계약의 관리 서명 키. 이 기기와 백업에 저장해요([자세히](START-DETAILS.md#관리-서명-키-바꾸기), I480) |
| `join(spec, o)` | `o.version: number`, `o.migrate: (state, from) => next` | 비공개 상태 모양의 번호와 바꾸는 함수. 둘을 함께 줘요(I234) |
| `joinAsNew(spec, state, o)`, `deploy({ version })` | `version?: number` | 첫 상태의 번호 |

자세히: [START-DETAILS](START-DETAILS.md#앱이-더-말해-줄-수-있는-것). `createCallGuard`의 `callTx`·`batch`·`open`도 `requestId`를, `callTx`·`batch`는 `patchState`와 `providers`도 받아요.

### 시작 길의 권고 코드 (`advice.code`)

`auto`는 앱이 묻지 않고 `advice.run()`으로 체인을 다시 보면 되는 것, `show`는 `advice.text` 한 문장을 보여 줄 것이에요. `sendAgain`이 "예"면 같은 요청을 다시 보내도 돼요. 괄호 안은 `advice.first`예요: 다시 보내기 전에 먼저 있어야 하는 일이고, 그 전에는 다시 보내도 답이 같아요. 사람은 문장이 말하는 일을 하고 다시 누르면 돼요. 스스로 다시 부르는 프로그램은 `first`가 없을 때만 불러요([다시 부르는 코드](START-NODE.md#다시-부르는-코드)). "–"는 보낼 요청이 없는 `join` 쪽이에요.

| `advice.code` | 언제 | `kind` | `sendAgain` |
|---|---|---|---|
| `saved` | 앞서 한 요청(끊겼거나, 다른 기기에서 했거나)을 지금 정리해 저장함. 그 요청을 다시 눌러 한 번 멈춘 때도 이것이에요(`status: 'already-done'`: 이번 것은 안 보냄) | `show` | 아니요 |
| `not-sent` | 노드에 넘기기 전에 멈춘 오류(`wasNotSent`). 증명이나 기다림이 길어 유효 시간이 거의 끝난 것도 여기예요(I192) | `show` | 예 |
| `contract-refused` | 회로의 `assert`가 막음(`failed assert`). 보내지 않았고, 그대로 다시 눌러도 같음(I142) | `show` | 아니요 |
| `previous-done` | 먼저 눌러 둔 다른 탭의 요청이 끝남. 이 탭의 누름은 보내지 않았음(`onChange`로만, I141). 그 탭에서 들어간 것이 이 탭에서 누른 것과 같은 요청이면 이것 대신 `saved`가 와요(`sendAgain: false`, I352) | `show` | 예 |
| `did-not-land` | 체인이 못 들어갔음을 증명함(`dropped`) | `show` | 예 |
| `steps-left` | `contract.steps()`로 하던 일이 도중까지 됨(`Recovery.steps`). 다시 누르면 다음 단계부터(I187–I191) | `show` | 예 |
| `checking` | 보냈고 아직 모름(`pending`·`busy`) | `auto` | 아니요 |
| `offline` | 체인에 물을 수 없음(`offline`) | `auto` | 아니요 |
| `previous-call-open` | 같은 상태의 앞 요청이 아직 열려 있어 보내지 않음. `join`이 상태의 모양을 바꾸려고 기다리다 끝난 때도(이때는 `show`) | `auto` | 아니요 |
| `not-sent-yet` | 증명이나 지갑의 균형 맞추기가 1분(`timing.stallMs`) 넘게 답하지 않음. 또는 이 사이트의 다른 요청이 띄운 지갑 창이 끝나기를 기다림(I171, 0.7초 뒤부터). 또는 그 창을 다른 요청이 가져감. 아직 아무것도 안 보냄. `onChange`의 `Recovery`에 `cancel()`이 있어요(I54) | `show` | 아니요 |
| `cancelled` | 사람이 그만둬서 보내지 않음(`CallCancelledError`, I54) | `show` | 예 (`person`) |
| `cancel-too-late` | 그만두려 했지만 이미 지갑에 넘김. 요청은 그대로 이어져요(I54) | `show` | 아니요 |
| `landed-but-changed` | 착지했지만 저장된 값이 그사이 바뀜(`conflict`) | `show` | 아니요 |
| `partly-landed` | 일부만 성공했을 수 있음(`undecidable`) | `show` | 아니요 |
| `other-account` | 다른 계정의 요청이 남아 있음(`foreign`) | `show` | 아니요 |
| `other-account` | 누를 때 지갑이 다른 계정임(I199): 보내지 않았고, 필요한 계정의 주소 앞부분을 말해요 | `show` | 예 (`wallet`) |
| `other-network` | 다른 망의 요청이 남아 있음(`foreign`). 또는 지갑이 앱과 다른 망에 있어 보내지 않음(`wallet`을 준 때, I173: `status: 'not-sent'`, 다시 눌러도 됨) | `show` | 아니요 |
| `unreadable` | 일지나 저장된 데이터가 깨져 읽을 수 없고, 둘째 사본도 없음(`unreadable`, I242). 시작할 때는 앱이 전에 쓰던 데이터가 있음(I388) | `show` | 아니요 |
| `app-outdated` | 네트워크가 이 앱의 부품이 모르는 새 판으로 바뀜(프로토콜 판, 증명 자료의 판, 모양이 다른 인덱서. I240, I241). 보내기 전이면 보내지 않았고, 보낸 뒤면 앱을 올린 다음 확인해요 | `show` | 아니요 |
| `app-outdated` | 이 페이지가 앱의 예전 판이에요: 더 새 판이 이 기기의 데이터를 이미 바꿨거나(`join(spec, { version, migrate })`, I234), 백업 파일이 더 새 판의 것이에요. 보내지 않고 바꾸지 않아요. 새로 고치면 돼요 | `show` | 아니요 |
| `app-bug` | 앱이 일지에 못 적는 값을 넘김(`JournalValueError`), 보내지 않음. 회로가 받는 것과 종류나 개수가 다른 인자(예: `Uint`에 `number`), 보내지 않음(I329). `cg.join<Contract>(spec)`처럼 `compactc`가 만든 `Contract` 타입을 주면 이런 인자는 컴파일에서 걸려요. 또는 지갑이 거래를 `InvalidRequest`라고 답함: 잔액 맞추기면 보내지 않았고, 제출이면 체인을 보고 정해요(`status: 'waiting'`, `kind: 'auto'`, I172) | `show` | 아니요 |
| `stopped` | 불변 조건이 깨져 멈춤(`InvariantError`) | `show` | 아니요 |
| `unknown` | 보냈는지 알 수 없는 오류 | `auto` | 아니요 |
| `wallet-refused` | 지갑이 거절했다고 답함. 잔액을 맞출 때면 보내지 않은 것이 확실하고(`status: 'not-sent'`), 다시 누르면 기다리지 않고 가요. 제출할 때면(`WalletRefusedError`, `status: 'refused'`) 들어갔을 수도 있어 먼저 확인해요. 또는 앞 요청을 이어 보내는데 지갑이 잠겨 있음(`hand-over-refused`: 열고 **같은 요청**을 다시 누르면 같은 거래가 감). 나중에 보이는 줄은 지갑이 거절했거나 보내기 직전에 멈췄다고 말함: 기록만으로는 둘을 가를 수 없음(I396) | `show` | 예 (`wallet`) |
| `node-refused` | 처음 넘긴 것을 노드가 받지 않음(다시 넘긴 사본의 거절은 `checking`, I405)(그사이 다른 사람이 먼저 바꿈 등, I110). 다시 누르면 앞 요청을 체인에 먼저 묻고(거절부터 30초) 새 거래로 보냄 | `show` | 예 |
| `deployed` | 끊겼던 계약 배포(`cg.deploy`)가 체인에 있고, 서명 키와 첫 비공개 데이터를 저장함. 앞서 누른 배포가 이미 끝나 있어 이번 것을 안 보낸 때도 이것(주소는 `contractAddress`) | `show` | 아니요 |
| `done-elsewhere` | `once()`를 쓰는 요청이 이미 원장에 있음(I71). 이 기기에는 그것을 한 기록이 없음: 다른 기기에서 했거나, 여기서 했고 결과를 이미 들음. 이 기기의 기록을 지금 확인할 수 없으면 문장이 "이 기기에서 한 것인지 다른 기기에서 한 것인지" 모른다고 말함(I395) | `show` | 아니요 |
| `refused-landed` | 거절됐다던 요청이 결국 착지해 저장함. 누름의 결과면: 이 요청이거나 견줄 수 없는 요청일 때 `already-done`, 분명히 다른 요청일 때 `not-sent`(다시 누르면 돼요) | `show` | 아니요 |
| `refused-gone` | 거절됐던 앞 요청이 끝내 안 들어감. 그 뒤 요청은 그대로 | `show` | 아니요 |
| `double-landing` | 거절됐다던 요청과 그 뒤 요청이 둘 다 착지했을 수 있음 | `show` | 아니요 |
| `state-missing` | `join`: 이 기기에 저장된 상태가 없음(새로 만들지 않음). 앱이 `cg.vault`로 지운 것이면 결과에 `acknowledge()`가 있어요: 부르고 다시 `join`하면 지우기 전 그대로 돌아와요(I356). 이 계약의 데이터가 이 기기에 다른 지갑 계정으로 있으면 그 계정으로 연결하라고 해요(I610) | `show` | – |
| `store-other-network` | 저장소가 다른 망의 것(`VaultNetworkError`). `join`·`joinAsNew`는 열지 않고, 연 뒤에 망이 바뀌었으면 호출이 증명하기 전에 멈춰요(아무것도 안 보냄). 이미 보낸 호출을 저장하지 못한 까닭일 때도 있어요 | `show` | 아니요 |
| `join-failed` | `join`·`joinAsNew`: 그 밖의 까닭으로 연결 실패 | `show` | – |
| `state-mismatch` | `join`: 저장된 상태가 체인의 계약과 안 맞음(`VaultStateMismatchError`) | `show` | – |
| `wrong-contract` | 그 주소에 계약이 없거나 앱과 안 맞음. 노드가 거절한 뒤 계약의 검증 키가 이 페이지의 것과 다르면 "페이지를 새로 고쳐 주세요"예요(I246) | `show` | – |
| `changed-elsewhere` | 다른 탭이 방금 저장소를 바꿈(`VaultRaceError`), 또는 다른 기기가 같은 백업으로 이어 쓰고 있음(`backupStore`, 고른 백업 폴더). 다른 탭이면 `first`가 없어요: 다시 하면 돼요. `takeOver`·`setUpBackup`·`continueWithout`·`forgetBackup`의 결과로도 와요: 그 문장을 보이세요. `setUpBackup`과 `continueWithout`은 같은 버튼을 한 번 더 누르면 이어 가요. `takeOver`가 이렇게 답하면 가져올 백업이 없는 것이라, 여기 데이터로 이어 가려면 `setUpBackup`이에요(I555) | `show` | 예 (`takeOver`) |
| `network-down` | 보내거나 붙기 전에 네트워크·지갑·증명 서버·인덱서에 못 닿음. 증명 서버나 인덱서면 문장이 그것을 말해요. `join()`이면 `auto`예요: 몇 초마다 `join()`을 다시 부르세요(I630) | `show` | 예 |
| `app-config` | 앱 설정 오류(`VaultConfigError` 등). 다시 해도 같음 | `show` | 아니요 |
| `recipient-key-missing` | 비공개 코인을 받을 사람의 암호화 키를 앱이 주지 않음(`callTxWith()`). 보내지 않았고, 키를 줄 때까지 같음 | `show` | 아니요 |
| `signing-keys-off` | 저장소의 서명 키가 꺼져 있음(`VaultSigningKeysOffError`) | `show` | 아니요 |
| `wallet-locked` | 지갑이 잠겨 있음(`startCallGuard`의 `StartError`는 연결이 끊긴 때도 이것) | `show` | 예 (`wallet`) |
| `wallet-disconnected` | 지갑 연결이 끊겨 보내지 않음(I172). 제출할 때 끊긴 것은 이것이 아니라 `checking`이에요: 들어갔을 수 있어요 | `show` | 예 (`wallet`) |
| `wallet-permission` | 지갑이 이 사이트를 허용하지 않음(`PermissionRejected`, I172). 지갑 설정에서 허용하기 전에는 다시 눌러도 같음 | `show` | 아니요 |
| `device-secret-changed` | 기기 비밀이 바뀌어 저장된 것을 못 엶 | `show` | 아니요 |
| `storage-unavailable` | 이 창에 저장할 수 없음(시크릿 창 등) | `show` | 아니요 |
| `storage-full` | 기기에 저장할 공간이 없음. 보내기 전이면 보내지 않았다고 말함 | `show` | 예 (`space`) |
| `not-enough-funds` | 수수료로 쓸 DUST나 보낼 토큰이 모자라 보내지 않음. `wallet`을 주면 DUST가 하나도 없는 것은 증명 전에 말해요(I173) | `show` | 예 (`wallet`) |
| `start-failed` | `startCallGuard`: 그 밖의 까닭으로 시작 못 함(`StartError`) | `show` | – |
| `backup-missing` | `onBackup`: 저장된 데이터가 있는데 만든 백업 파일이 없음, 또는 올려 둔 백업이 저장소에서 없어짐(문장이 달라요) | `show` | – |
| `backup-stale` | `onBackup`: 마지막 파일에 지금 저장된 것이 다 들어 있지 않음 | `show` | – |
| `backup-made` | `makeBackup`: 파일을 만듦(저장했는지는 모름) | `show` | – |
| `backup-partial` | `makeBackup`: 파일을 만들었지만 일부는 못 담음 | `show` | – |
| `backup-failed` | `makeBackup`: 파일을 만들지 못함. `setUpBackup`: 고른 폴더에 저장하지 못함(한 번 더 누르면 폴더를 다시 고름), 또는 앱의 `saveFile`이 던짐(`error`, I773) | `show` | – |
| `restored` | `restoreBackup`: 백업을 이 기기에 넣음 | `show` | – |
| `backup-same` | `restoreBackup`: 파일에 든 것이 이미 다 있음(파일과 코드가 맞음) | `show` | – |
| `backup-older` | `restoreBackup`: 이 기기가 파일보다 새것이라 바꾸지 않음. 또는 저장소나 폴더의 백업이 예전 것(그 기기가 다른 곳에 백업함): 한 번 더 누르면 가져옴 | `show` | – |
| `backup-parted` | `restoreBackup`·`takeOver`·`setUpBackup`: 이 기기와 백업의 데이터가 갈라져 덮어쓰지 않음. 같은 복구를 한 번 더: 백업의 것으로. 백업 버튼: 이 기기의 것으로 | `show` | – |
| `backup-gap` | 빠진 요청이 있을 수 있는 백업(손으로 받은 파일, 떠난 기기의 백업)으로 복구한 뒤 첫 요청: 보낸 것 없음. 읽고 다시 누르면 나감. 백업 폴더에 읽을 수 없는 파일이 있을 때도 한 번(`restoreBackup`·`takeOver`에서도) | `show` | – |
| `restore-unfinished` | `restoreBackup`·`onBackup`·`join`: 복구가 끝까지 안 됨. 같은 파일로 한 번 더 | `show` | – |
| `auto-backup-off` | `stopKeepingBackup`: 꺼짐. `setUpBackup`: 브라우저가 한 번 더 누르라고 함 | `show` | – |
| `auto-backup-paused` | `setUpBackup`·`onBackup`: 브라우저의 허락이 다시 필요함. 버튼을 누름 | `show` | – |
| `auto-backup-lost` | `onBackup`: 백업 폴더가 없어졌거나(지우거나 옮김) 열 수 없거나, 넣어 둔 백업이 거기 없음. 버튼을 눌러 다시 고름 | `show` | – |
| `auto-backup-unavailable` | `setUpBackup`: 이 브라우저에는 폴더를 고르는 창이 없음 | `show` | – |
| `backup-first` | 백업이 아직 준비되지 않았거나, 먼저 쓰지 못했거나, 올려 둔 백업이 저장소에서 없어짐(`backup: 'first'`). 보낸 것 없음. 지금 쓰지 못한 것이면 `first`가 없어요: 조금 뒤에 다시 하면 돼요 | `show` | 예 (`backup`) |
| `backup-ready` | `setUpBackup`·`confirmCode`: 백업할 곳이 정해짐. 코드를 어떻게 할지 말함 | `show` | – |
| `backup-code-wrong` | `confirmCode`: 물어본 묶음과 다름 | `show` | – |
| `backup-code-unconfirmed` | `setUpBackup`: 코드를 되묻는 창을 닫음, 또는 앱의 `showCode`나 `ask`가 던짐(`error`, I773). 코드를 확인할 때까지 요청은 기다림 | `show` | – |
| `backup-behind` | `onBackup`: 마지막 변경이 저장소나 폴더에 아직 없음. 저절로 다시 씀 | `show` | – |
| `backup-without` | `continueWithout`·`onBackup`: 사람이 백업 없이 쓰기로 함 | `show` | – |
| `backup-store-unreachable` | `setUpBackup`·`restoreBackup(null, 코드)`·`forgetBackup`: 저장소가 답하지 않음. 바뀐 것 없음. `setUpBackup`: 요청에 필요한 크기의 백업을 받지 않음([크기](BACKUP-STORE.md#크기-한도를-넘으면)) | `show` | – |
| `backup-not-found` | `restoreBackup(null, 코드)`: 저장소나 고른 폴더에 이 코드의 백업이 없음 | `show` | – |
| `backup-forgotten` | `forgetBackup`: 올려 둔 백업을 지움 | `show` | – |
| `authority-replaced` | `replaceAuthority`: 관리 서명 키가 바뀌었고 새 키가 이 기기에 있음 | `show` | – |
| `authority-checking` | `replaceAuthority`: 보냈고 아직 모름. 새 키는 이 기기에 있음 | `show` | – |
| `authority-refused` | `replaceAuthority`: 지갑이나 노드가 거절함. 다시 누르면 같은 새 키로 다시 보냄 | `show` | 예 (`person`) |
| `authority-not-replaced` | `replaceAuthority`: 바뀌지 않았고 이제 바뀔 수도 없음. 예전 키가 그대로 맞음 | `show` | 예 |
| `authority-elsewhere` | `replaceAuthority`: 이 계약이 받는 키가 이 기기에 없음. 아무것도 보내지 않음 | `show` | – |
| `authority-shared` | `replaceAuthority`: 이 계약을 관리하는 키가 하나가 아니거나 서명이 여럿 필요함. 지갑에 묻기 전에 멈추고 아무것도 보내지 않음 | `show` | – |
| `backup-unreadable` | `restoreBackup`: 백업 파일이 아니거나 손상됨. 브라우저가 파일을 끝까지 못 읽었을 때도 이 코드인데, 문장은 손상됐다고 하지 않아요(I359) | `show` | – |
| `backup-code-typo` | `restoreBackup`: 복구 코드의 오타 | `show` | – |
| `backup-code-other` | `restoreBackup`: 코드는 바르지만 이 파일의 것이 아니거나 파일이 손상됨 | `show` | – |
| `backup-other-account` | `restoreBackup`: 다른 계정의 파일. 지갑 없이 쓰는 앱이 새 기기에서 새 키를 만들었을 때도 이것이에요(I493) | `show` | – |
| `backup-other-network` | `restoreBackup`: 다른 망, 또는 다시 시작하기 전 망의 파일 | `show` | – |

## 설치에서 알아 둘 것

명령은 [README의 "설치"](../README.md#설치)에 있어요. 저장소 폴더 안에서 빌드하면 `node_modules/`·`dist/`가 저장소에 생겨요(둘 다 `.gitignore`에 있어 커밋되지는 않아요). 그래서 임시 폴더에 복사해서 빌드해요.

- `--pack-destination`은 아무 폴더나 돼요. 빼면 tgz가 꾸러미 폴더에 생겨요. 파일 이름의 `proof-kit-call-guard`는 npm이 `@proof-kit/call-guard`를 파일 이름으로 바꾼 것이고, import는 `@proof-kit/call-guard`예요.
- 필요 조건: Node 22.18 이상. peer 의존성 `@midnightntwrk/midnight-js-contracts` ~6.0.0, `@midnightntwrk/midnight-js-protocol` ~6.0.0, `@midnightntwrk/midnight-js-types` ~6.0.0, `@midnightntwrk/ledger-v9` ~1.0.2. npm 7 이상은 peer 의존성을 자동으로 깔아요(DApp에 이미 있으면 그걸 써요). `node_modules`에 `@midnight-ntwrk/…`(하이픈 있는 철자, 예: `compact-runtime`)도 보이는데, midnight-js가 스스로 끌어오는 꾸러미라 정상이에요.
- 시험한 midnight-js는 6.0.0뿐이에요. 허용 범위도 `~6.0.0`이라 6.1 이상과는 npm이 깔지 않고 멈춰요. 4.x와 5.x는 꾸러미 이름이 달라서 말없이 나란히 깔려요: 앱을 6.0으로 먼저 옮기세요.
- 설치 확인: `CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <일지 폴더>` (읽기만 함)

## 쓰는 법

전제 네 가지:
- `createCallGuard`에 `indexerUri`(인덱서 GraphQL v4 주소) 또는 `chain`을 꼭 줘요. "안 들어간 거래"는 기기 시계가 아니라 체인 시간으로만 판정해요.
- `providers.config.ttlSeconds`가 있어야 해요. midnight-js 6이 거래 TTL을 여기서 정하고, call-guard는 TTL 없는 거래를 보내지 않아요. 짧게(예: 600초) 잡기를 권해요. `pending`(인덱서가 "아직 없음"이라고 답함)인 호출은 체인 시간이 TTL + 여유를 넘으면 `dropped`로 풀려서, 같은 상태의 다음 호출을 막는 시간이 짧아져요. 단 `offline`(체인에 못 물음)은 연결이 돌아올 때까지, `conflict`·`undecidable`은 사람이 정할 때까지 막아요. 이 둘은 TTL과 상관없어요. **마감이 있는 회로**(투표 공개, 경매 마감)는 TTL + 여유를 마감까지 남은 시간보다 짧게 잡아요. 앞 호출이 `pending`이면 그동안 같은 상태의 다음 호출(예: 공개)이 막혀요.
- **`balanceTx`가 거래를 보내기까지 하는 것으로 봐요**(I460). 부르기 전에 번호를 적고, 답이 끊기면 체인에 물어요. 채우기만 하면 옵션 `onlyBalances: true`를 주거나 `balanceTx: onlyBalances(…)`로 감싸세요. 맡기다 끊긴 호출을 기다리지 않아요.
- **비공개 상태에 넣을 수 있는 값이 정해져 있어요**(I26, I235): `null`, 불리언, 문자열, 수, `bigint`, `Uint8Array`, `Map`, `Set`, `Date`, `URL`, `RegExp`, `Buffer`, 다른 숫자 배열(`Float64Array` 등), 그리고 이것들을 담은 배열·평범한 객체. 클래스 인스턴스·함수·`BigInt64Array`·`ArrayBuffer`·잘못된 `Date`·객체 안의 `undefined`·순환이 있으면 `callTx`가 **아무것도 보내기 전에** `JournalValueError`(`e.path`가 자리를 알려 줌)를 던져요. 일지가 이런 값을 정확히 되살리지 못해 착지한 새 상태를 잃을 수 있기 때문이에요. 클래스 인스턴스는 평범한 객체로, `undefined` 칸은 지우거나 `null`로 바꾸세요. `Map`과 `Set`은 공식 저장소가 돌려주는 그대로 돌아오고, 순서가 다르면 다른 값이에요. **직접 만든 저장소가 `Map` 같은 값을 잃으면**(`JSON`으로만 적음) 저장한 뒤 다시 읽는 검사에서 걸려 일지 항목이 남아요. 0.1.1 이하는 이런 값이 든 일지와 백업을 손상됐다고 하고 바꾸지 않아요.
  - 끼우기 전에 `assertJournalable(await provider.get(id))`로 확인하세요(지금 저장된 상태가 범위 안인지 한 번에 알려 줘요). 공식 Level 비공개 상태 공급자는 `Buffer`와 객체 안의 `undefined` 칸을 정확히 되살리지만 call-guard는 둘 다 거부해요: `Buffer`는 `new Uint8Array(buf)`로, `undefined` 칸은 지우거나 `null`로 바꿔 저장하세요.
- **계정이 둘 이상이면 `scope`를 넘겨요**(I27). 일지 저장소(같은 IndexedDB 이름·비밀번호, 같은 폴더)를 여러 계정이 볼 수 있으면 `scope`가 꼭 있어야 해요. 없으면 계정 B의 `reconcile()`이 계정 A의 후보를 B의 저장소에 저장할 수 있어요(두 계정의 시작 상태가 같을 때; 가짜 SDK로 재현, `test/settle.unit.ts` "I27 repro without scope"). 한 번 넘기기 시작하면 계속 넘겨요: `scope` 있는 항목은 `scope` 없는 guard에게도 `foreign`이에요.
  - **계정이 바뀌면 providers와 guard를 새로 만들어요**(I28). 지갑·제출자(`midnightProvider`)·비공개 상태 저장소가 모두 guard를 만든 계정에 묶여 있어야 해요. 저장소 객체 하나가 지갑의 "지금 계정"을 따라가면 `scope`만으로는 못 막아요. 그런 저장소를 꼭 써야 하면 `scopeNow`(지금 계정을 돌려주는 함수)를 같이 줘요. 그러면 다른 계정이 지금 계정일 때는 읽지도 쓰지도 않고(`foreign`), 증명 중에 계정이 바뀌면 제출하지 않아요(`NotSentError`, I28-1b). 아래 "브라우저"의 `connect()` 예시처럼 계정 하나로 모두 만드는 함수 하나를 두면 쉬워요.
  - **`scope`가 다르면 비공개 상태 저장소도 달라야 해요**(양방향 전제). 한 저장소를 두 `scope`가 쓰거나(같은 계정에 `scope` 값을 `id-1` → `id-2`로 바꿈), `scope` 있는 guard와 없는 guard가 같이 쓰면(`scope`를 주다가 뺌) 일지 키가 달라 서로 막지 못해서, 한 비공개 상태에 열린 호출이 둘이 돼요. 두 후보가 같으면 둘째 정리가 `stored`("already saved")로 조용히 지나가고, 다르면 `conflict`예요(Fable F4 탐침 P1·P2). call-guard는 이것을 코드로 막지 않아요: 일지만으로는 두 `scope`가 같은 저장소를 쓰는지(잘못 씀) 다른 저장소를 쓰는지(두 계정, 바른 쓰임) 가를 수 없어요. 그러니 같은 계정의 `scope` 값을 바꾸거나 `scope`를 빼려면 **먼저 옛 설정으로 `reconcile()`해서 일지를 비우세요**(`pending()`이 빈 것을 확인). 반대 방향(`scope` 없던 항목이 남은 채 `scope`를 주기 시작함)은 막아요(한계 14, 아래 "계정 이전 절차").

`chain` 모양(`ChainReader`, 직접 만들 때):

```ts
interface ChainReader {
  // 이 거래 번호들에 대한 명시적인 답 하나. 답을 못 받으면(HTTP 오류, 시간 초과, 이상한 데이터) 반드시 throw.
  // over(I250): 시각 until을 넘겼는데 없다고 답하려면, since(높이나 시각) 뒤부터 until을 넘긴 첫 블록까지 모두 보고 답해요. 인덱서 하나만 읽으면 안 봐도 돼요.
  observe(txIds: string[], over?: { until: number; since?: number | string }): Promise<{
    time: Date;      // 체인 시간(머리 블록 시각). 거래 조회보다 먼저 읽은 값이어야 해요(docs/INVARIANTS.md I1)
    found: { txId: string; status: 'SucceedEntirely' | 'FailFallible' | 'FailEntirely'; blockHeight?: number } | null; // null은 "없음"이라는 명시적 답일 때만
    network?: string; // 같은 답에서 읽은 0번 블록 해시. 빠지면 망이 적힌 항목은 계속 offline
    origin?: { hash: string; time: Date } | null; // 선택: 같은 답에서 읽은 1번 블록(체인 인스턴스, I14). 아직 없으면 null(1번 블록을 적은 항목은 그동안 offline)
  }>;
  genesis(): Promise<string>; // 0번 블록 해시. 캐시하지 않아요
  identity?(): Promise<{ network: string; origin?: { hash: string; time: Date } | null }>; // 선택: 0번·1번 블록을 한 요청으로. 있으면 새 항목에 1번 블록 해시를 적어, 같은 제네시스로 다시 만든 망(로컬 devnet down + up)의 옛 항목을 foreign으로 봐요
}
```

`indexerUri`를 주면 call-guard가 이 규칙대로 만든 리더(`indexerChain`)를 써요.

### Node

Node 앱은 [START-NODE.md](START-NODE.md)의 시작 길을 먼저 보세요. 아래는 저장소를 직접 고르는 앱을 위한 조각이고, 배포, 키 바꾸기, 이체, 여러 단계, 백업이 없어요.

```ts
import { createCallGuard, FileJournalStore, PendingCallError, RefusedCallLandedError, WalletRefusedError, CallNotStoredError, InvariantError, wasNotSent } from '@proof-kit/call-guard';

const providers = { /* 기존 midnight-js providers */ config: { networkId: 'preview', ttlSeconds: 600 } }; // 로컬 devnet은 'undeployed'
const guard = createCallGuard(providers, {
  journal: new FileJournalStore('./call-guard-journal', password), // 비밀번호 12자 이상(NFC로 모아서 센 수). 짧으면 여기서 Error
  indexerUri: 'https://indexer.preview.midnight.network/api/v4/graphql', // 로컬 devnet: 'http://localhost:8088/api/v4/graphql'
  scope: providers.walletProvider.getCoinPublicKey(), // 지갑 계정마다 일지를 나눔 (I27). 이미 scope 없이 쓰던 앱은 아래 "계정 이전 절차"부터
});

const results = await guard.reconcile(); // 앱 시작 때 한 번: 지난번에 끊긴 호출 정리
// results: [{ key, entry?, outcome, detail, ms, retryAfterMs?, journal, storedHash? }, ...]. 정리할 게 없으면 [].
for (const r of results) if (r.reason === 'landed-untold') showDone(r); // 지난번에 끊긴 요청이 이미 들어감. 같은 요청의 다음 호출을 한 번 멈춰 줘요
// 여기서 guard.acknowledge(r.key, { id: r.entry!.id })를 부르지 마세요: 부르면 바로 아래의 같은 요청이 또 나가요. 사람이 "확인"을 눌렀을 때만 불러요

try {
  const found = await guard.callTx({ compiledContract, contractAddress, circuitId, privateStateId, args }); // submitCallTx 대신
  // found: { txId, status: 'SucceedEntirely', blockHeight, journal, cleanup, result, private, public }. 새 비공개 상태까지 저장된 뒤에만 돌아와요
  if (found.journal !== 'removed' || found.cleanup.length) log(found.journal, found.cleanup); // 저장은 끝남. 일지 정리만 덜 됨: 다음 reconcile()이 마저 함
} catch (e) {
  if (e instanceof RefusedCallLandedError) showDone(e.settled);                   // 보내지 않음: 지갑이 거절했다던 앞 호출이 결국 착지함(이미 됨, 다시 하지 않음)
  else if (e instanceof PendingCallError && e.settled?.reason === 'landed-untold') showDone(e.settled); // 보내지 않음: 결과를 못 들은 같은 요청이 이미 들어가 있음. 하나 더 원하면 다시 불러요
  else if (e instanceof PendingCallError) showBusy(e.message, e.settled);          // 보내지 않음: 같은 상태에 진행 중이거나 정리 안 된 호출 있음(e.settled: 앞 호출을 정리해 본 결과)
  else if (e instanceof CallNotStoredError) showPending(e.outcome, e.retryAfterMs); // 노드에 넘겼지만 아직 저장 전. 일지가 지킴(dropped 제외)
  else if (e instanceof InvariantError) throw e;                                    // call-guard 버그: 아무것도 지우지 않고 멈춤. 일지는 남음
  else if (e instanceof WalletRefusedError) showRefused(e); // 지갑이 거절했다고 답함(e.cause.code 'Rejected'). 항목은 e.refusedEntry로 남음. 같은 guard로 다시 하면 앞 호출을 먼저 물음. wasRefused(e)로 갈라도 됨(wasNotSent는 거짓)
  else if (wasNotSent(e)) showNotSent(e); // 노드에 넘기지 않았음이 확인됨(인덱서 못 닿음, 증명·지갑 오류, 일지 못 읽음 등). 새 요청을 권해도 됨
  else showCheckAgain(e); // 넘겼는지 모름: 새 요청을 권하지 말고 reconcile()만
}
```

- **백업은 여기 없어요.** 기기를 잃을 때가 걱정이면 [START-NODE.md](START-NODE.md)를 쓰세요. 직접 붙이려면 [TOOLS의 portable](TOOLS.md#portable-백업-내보내기가져오기)이에요.
- **새 요청을 권해도 되는 것은 `wasNotSent(e)`가 참일 때와 결과가 `dropped`일 때, 그리고 `wasRefused(e)`가 참이고 같은 guard로 다시 할 때뿐이에요**(I35). **예외는 `RefusedCallLandedError`예요:** 이번 호출은 안 보냈으니 `wasNotSent`가 참이지만 앞 거래가 이미 들어갔어요. 새 요청을 권하지 말고 "이미 됐어요"를 보여요. `wasNotSent`는 이 호출의 바이트가 노드에 가기 **전에** 난 오류에만 참이에요. `PendingCallError`·`CoinConflictError`·`JournalValueError`·`JournalUnreadableError`도 참이에요. 노드에 넘기기 전에 난 남의 오류(인덱서, 증명, 지갑, 일지 쓰기)는 같은 문장의 `NotSentError`로 감싸 나오고, 원래 오류는 `e.cause`에 있어요. `midnightProvider.submitTx` 안에서 지갑이 **명시적으로 거절**한 것(`type: 'DAppConnectorAPIError'`이고 `code`가 `Rejected` 또는 `PermissionRejected`)은 `WalletRefusedError`예요. **`NotSentError`가 아니고, `wasNotSent(e)`는 거짓, `wasRefused(e)`가 참이에요.** 지갑이 바이트를 넘긴 **뒤에** 거절이라고 답할 수 있어서 그 항목은 **지우지 않고** 거절 표시(`refused`)를 적어 `e.refusedEntry`로 남겨요. TTL + 여유(`e.settlesAfter`)까지 체인에서 정하고 다시 보내지 않아요(I47). 다음 호출을 막지는 않아요: 같은 guard의 다음 `callTx`·`open()`이 먼저 그 항목을 체인에 묻고, 착지했으면 보내지 않고 `RefusedCallLandedError`(`PendingCallError`의 하위, `settled`가 보통 `stored`)를 던져요. 거절 바로 뒤라 아직 안 보일 수 있으면, 새 바이트가 나가기 직전에 거절부터 30초(`refusedSettleMs`)가 찰 때까지 계속 물어요. 그래서 "다시 해도 괜찮아요"는 **같은 일지를 쓰는 guard로** 다시 할 때만 맞는 말이에요(다른 기기·지운 일지로 다시 하면 이 확인이 없어요). 지갑의 오류가 `e.cause`예요("취소했어요"를 보일 수 있음). 지갑이 다른 모양으로 거절을 알리면 앱의 `submitTx`가 `NotSentError`를 던지면 같아요. `type` 없는 `{ code: 'Rejected' }`는 거절로 읽지 않아요: 모호한 쪽(`CallNotStoredError`, `pending`, `cause` 있음)이라 TTL + 여유까지 기다려요. 앱이 확실히 안 보낸 것을 알면 `NotSentError`를 던져요. 넘겼을 수 있는 지갑 오류(`Disconnected`, `InternalError`, `InvalidRequest`, 전송 오류)는 `CallNotStoredError`(`pending` 등)이고, 그 오류가 `e.cause`, 언제까지 기다리는지가 `e.settlesAfter`예요(`watch()`가 그때 정리). `CallNotStoredError`와 `InvariantError`는 거짓이에요. 그 밖에는 `reconcile()`만 다시 해요. 같은 요청을 두 번 보내면 두 번 반영되는 계약이면 아래 "같은 요청을 두 번 보내면" 절도 읽어요.
- 성공 값의 `journal`은 일지 정리 결과예요: `removed`(지움), `kept`(지우기 실패, 다시 읽어 남은 것을 확인함), `unknown`(지웠는지 확인 못 함). 셋 다 새 상태는 저장된 뒤라 `stored`예요. `kept`·`unknown`이면 다음 `reconcile()`이 쓰기·제출 없이 일지만 정리해요(I31). `cleanup`은 끝난 뒤 실패한 정리 단계(지금은 프로세스 간 잠금 해제 실패) 목록이고, 결과를 바꾸지 않아요(I30, `warning` 사건도 나감).
- **저장 뒤의 앱 뒤처리는 call-guard가 다시 해 주지 않아요.** 끊긴 호출을 `reconcile()`이 `stored`로 저장해도, 앱이 `submitCallTx` 뒤에 하던 일(화면 캐시, "내 기록" 목록, 알림)은 아무도 다시 안 해요. 뒤처리는 비공개 상태에서 다시 계산하거나, 두 번 해도 같게 짜요.
- `reconcile()`은 끊긴 호출이 착지했으면 그 자리에서 새 비공개 상태를 저장해요. 그래서 명령마다 시작할 때 부르면 `state` 같은 읽기 전용 명령에서도 저장이 일어날 수 있어요.
- 인덱서 주소: 시험에 쓴 값은 Preview `https://indexer.preview.midnight.network/api/v4/graphql`, 로컬 devnet(이 저장소의 `test/devnet/devnet.yml`, 인덱서 포트 8088) `http://localhost:8088/api/v4/graphql`이에요. DApp이 midnight-js `indexerPublicDataProvider`에 넘기는 http 주소(웹소켓 `…/ws`가 아닌 쪽)와 같은 값이에요. 다른 망의 주소는 그 망의 Midnight 안내에서 찾아요.
- `compiledContract`: call-guard가 만드는 게 아니라 DApp이 이미 `submitCallTx`에 넘기던 값을 그대로 넘겨요. 시험에서는 compactc가 만든 계약 꾸러미로 `CompiledContract.make('Voting', Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(zk폴더))`(`@midnightntwrk/midnight-js-protocol/v9/compact-js`)를 썼어요. 만드는 법은 midnight-js·Compact 문서 몫이에요.

투표 DApp(일반 midnight-js CLI, `submitCallTx`를 부르는 곳 하나)에 실제로 끼운 변경의 `git diff --stat`은 소스 파일 추가 15줄, 삭제 3줄이에요(import 1, guard 만들기 4, `reconcile()` 1, `submitCallTx` 줄과 그 결과를 찍던 줄 −2를 try/catch 8줄로: `PendingCallError`·`CallNotStoredError` 분기, 나머지는 `throw e`. 결과 모양이 `{ public: { status } }`에서 `{ txId, status, blockHeight }`로 바뀌어 결과 줄도 고쳐야 했어요. 권장값 `ttlSeconds` 3600→600 +1/−1). `ttlSeconds`를 그대로 두면 추가 14줄, 삭제 2줄이고, `package.json`은 의존성 1줄 추가예요. 화면 처리 코드와 일지 비밀번호를 고르고 보관하는 코드는 빼고 센 숫자예요. 줄별 diff는 꾸러미에는 없고 저장소의 [`packages/call-guard/test/logs/adopt-diff-F.txt`](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/test/logs/adopt-diff-F.txt)에 있어요. 이 숫자는 0.1.0 때 잰 것이고, 0.1.1 꼴은 `wasNotSent` 분기 한 줄과 `scope` 한 줄이 더 붙어요(다시 재지 않았어요). 어느 DApp에나 쓰는 짧은 꼴(0.1.1-rc1 + B 묶음, 손으로 센 추가 15줄, 삭제 1줄; `findDeployedContract` 핸들을 `guard.wrap()`으로 감싸면 호출하는 곳은 그대로라 둘째 호출부터는 0줄, `submitCallTx`를 바꾸는 꼴은 호출마다 +1/−1)은 [`test/pack/ADOPT.md`](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/test/pack/ADOPT.md)에 있어요.

### 브라우저

```ts
import { createCallGuard, IndexedDbJournalStore } from '@proof-kit/call-guard/browser';

// 계정 하나로 지갑·제출자·비공개 상태 저장소·guard를 함께 만들어요. 계정이 바뀌면 이 함수를 다시 불러요.
async function connect(account) {
  const providers = await makeProviders(account); // 앱 코드(이름은 예시): 이 계정에 묶인 walletProvider·midnightProvider·privateStateProvider
  const guard = createCallGuard(providers, {
    journal: new IndexedDbJournalStore('my-dapp', password),
    indexerUri: INDEXER_GRAPHQL_URL,                     // 위 "Node"의 인덱서 주소와 같음
    scope: providers.walletProvider.getCoinPublicKey(), // 계정마다 일지를 나눔 (I27)
    // scopeNow: () => currentCoinPublicKey(),         // 저장소나 제출자가 지갑의 지금 계정을 따라갈 때만 (I28)
  });
  // 앱에 열린 flow 의도가 있으면, 아래 reconcile()·watch()보다 먼저 await flow.resume(key) (flow/README.md)
  await guard.reconcile(); // 이 계정의 끊긴 호출 정리
  return { providers, guard };
}

let session = await connect(currentAccount);
onAccountChange(async (account) => { session = await connect(account); }); // 진행 중인 호출은 옛 session의 계정으로 끝까지 가요
// 이후 session.guard.callTx(...)는 Node와 같음
```

`scope`에는 지금 계정을 가리키는 값을 넣어요. 권장 값은 `walletProvider.getCoinPublicKey()`예요(midnight-js가 비공개 상태 저장소의 `accountId`로 쓰는 값이고, midnight-js 6에서는 동기 함수). 앱에 계정 id가 따로 있으면 그것도 돼요. 비밀 값이 아니에요: 사건과 `pending()`에도 나와요. Node에서도 같은 옵션이에요. 계정을 바꿀 때 진행 중인 호출의 일지는 그 계정의 `scope`로 남아 있다가, 그 계정으로 돌아와 `connect()`할 때 정리돼요.

- 보안 컨텍스트(https 또는 localhost)가 필요해요. WebCrypto, Web Locks, `randomUUID`를 써요.
- 탭 사이 겹침은 Web Locks로 막아요. 같은 상태에 두 탭이 동시에 호출하면 하나만 통과해요.
- **일지가 브라우저에서 지워질 수 있어요.** 시크릿 창은 창을 닫으면 지워지고, Safari는 한동안 안 쓴 사이트의 저장소를 지울 수 있고, 저장 공간이 모자라면 브라우저가 지울 수 있어요. 일지가 지워지면 끊긴 호출을 되살리지 못해요. call-guard는 `navigator.storage.persist()`를 부르지 않아요. 필요하면 앱이 불러요. 시험은 데스크톱 Chromium 한 판뿐이에요.
- 꾸러미 쪽이 아니라 DApp 쪽에서 준비할 것(실제 devnet 브라우저 시험에서 확인): Midnight WASM 꾸러미를 묶는 번들러 설정(vite-plugin-wasm 같은 것), 브라우저용 비공개 상태 저장소(midnight-js에 기본 제공 없음), 브라우저에서 읽는 ZK 설정 공급자. 시험에서 쓴 대용품은 꾸러미에 없고 저장소의 `packages/call-guard/test/browser-devnet/`에 있어요.

### `callTx`가 돌려주는 것과 던지는 것

| 결과 | 뜻 | 일지 | 비공개 상태 |
|---|---|---|---|
| 값 `{ txId, status: 'SucceedEntirely', blockHeight, journal, cleanup, result, private, public }` | 체인에 완전히 들어갔고 새 상태를 저장함. `result`는 회로의 반환값, `private`은 `{ result, nextPrivateState }`(저장한 상태의 사본)뿐이에요. SDK가 주는 나머지 칸(`newCoins` 등)은 없어요. 필요한 값은 회로가 돌려주게 하세요, `public`은 SDK가 빌드에서 준 공개 호출 정보(예: `nextContractState`)에 체인의 `txId`·`status`·`blockHeight`를 더한 것(B2) | 지움(`journal`이 `kept`면 다음 `reconcile()`이 지움, `unknown`이면 지워졌는지 확인 못 함, I31) | 새 상태 |
| `PendingCallError` | 보내지 않음(`wasNotSent` 참). 같은 (계약, 비공개 상태)에 다른 호출·정리가 진행 중이거나, 앞선 호출이 아직 정리되지 않음. `callTx`는 자리에 남은 앞 호출을 먼저 한 번 정리해 보고(B1, 아래), 그래도 자리가 비지 않을 때(또는 앱의 `stopAfterLanded`가 멈추라고 했을 때(R5), 또는 `holdUntold`에서 같은 요청이 이미 들어갔고 아무도 못 들었을 때(I50, `settled.reason: 'landed-untold'`))만 이 오류예요. `e.settled`에 그 정리 결과(`reconcile()` 결과와 같은 모양, `conflict`·`undecidable`이면 `storedHash`)가 있어요. 잠금이 바빴으면 `settled`가 없어요 | 앞 호출의 것: 정리 결과대로. 이 호출의 것: 만들지 않음 | 앞 호출이 착지했으면 그 상태가 저장될 수 있음. 이 호출은 그대로 |
| `RefusedCallLandedError`(`PendingCallError`의 하위) | 보내지 않음(`wasNotSent` 참). 이 비공개 상태에서 지갑이 거절했다던 앞 호출이 결국 착지했어요(S8, I35). `e.entry`가 그 거절된 호출, `e.settled`가 그 정리 결과(보통 `stored`: 그 상태가 저장됨). 같은 동작을 한 번 더 원할 때만 다시 불러요 | 거절된 호출의 것: 정리 결과대로(`stored`면 지움). `reconcile()`·`watch()`가 먼저 정리해 표식만 남았어도 한 번은 이 오류로 멈추고 그때 표식을 지워요. 이 호출의 것: 만들지 않음 | 거절된 호출의 새 상태 |
| `CallNotStoredError` | 노드에 넘긴 뒤 저장하지 못함(`wasNotSent` 거짓: 새 요청을 권하지 말고 `reconcile()`). `outcome`은 `pending`·`offline`·`dropped`·`undecidable`·`conflict`·`foreign`·`busy` 중 하나(아래 결과 9종), `retryAfterMs`는 `pending`일 때 다시 볼 때까지의 시간(일지의 바이트를 다시 보낼 수 있는 새 호출이면 길어야 30초, 아니면 TTL + 여유까지. 언제까지 걸릴 수 있는지는 `settlesAfter`), `storedHash`는 `conflict`·`undecidable`일 때 판정에 쓴 저장값(`resolve`에 넘김), `cleanup`은 실패한 정리 단계, `reason`은 이유를 기계가 읽는 꼴(아래 "`reason` 칸"), `fault`는 정리가 던진 오류의 이름(예: 저장소가 다른 망의 것이면 `VaultNetworkError`. `offline`이지만 기다려도 안 풀리는 것을 갈라요) | `e.journal`이 말함: 다시 읽어 그 항목이 있으면 `kept`, 없거나 못 읽으면 `unknown`(예: 일지 폴더가 지워짐, 이유는 `detail`; 그 항목이 없으면 `reconcile()`도 정리 못 함), `dropped`는 `removed`. 제출이 오류로 끝났으면 그 원래 오류가 `e.cause` | 그대로 |
| `CoinConflictError` | Node에서 `coinCheck: true`일 때, 같은 지갑의 다른 진행 중 거래와 같은 코인을 써서 보내지 않음(`wasNotSent` 참). 코인은 그 거래가 정리되거나, 거절되거나, 체인 시각이 그 유효 시간을 지나야 풀려요 | 지움 | 그대로 |
| `JournalUnreadableError` | 이 상태의 일지 항목을 복호화하지 못함(비밀번호 틀림, 파일 손상). 고치거나 `discard()`할 때까지 이 상태의 호출이 막혀요(`wasNotSent` 참) | 그대로 | 그대로 |
| `JournalValueError` | 저장된 상태나 새 상태에 일지가 정확히 되살리지 못하는 값(클래스 인스턴스, 객체 안의 `undefined` 등)이 있어 **보내지 않음**(I26). `e.path`가 자리(예: `nextPrivateState{#1}[0]`), `e.kind`가 종류. `{#n}`은 그 객체의 n번째 열쇠예요: 열쇠 이름은 비밀일 수 있어 적지 않아요(`Object.keys(상태)[n - 1]`로 찾아요). 상태를 평범한 객체·배열로 바꾸세요(위 전제 셋째) | 지움 | 그대로 |
| `InvariantError` | 불변 조건 위반(버그). 아무것도 지우지 않고 멈춤. 다음 `reconcile()`이 체인으로 정해요 | 남김 | 그대로 |
| `WalletRefusedError`(`NotSentError`가 아님: `wasNotSent` **거짓**, `wasRefused` 참) | 제출 때 지갑이 거절했다고 답함(`type: 'DAppConnectorAPIError'`, `Rejected`·`PermissionRejected`, 또는 앱의 `submitTx`가 던진 `NotSentError`). 메시지는 "the wallet refused to send…", 지갑의 오류는 `e.cause`. `entry` 칸은 없고(앱이 `entry`를 "다른 호출이 자리를 쥠"으로 읽으니) 남긴 항목은 `e.refusedEntry`, `e.settlesAfter`까지 정해요. 새 요청을 권해도 되지만 **같은 guard로**: 그 guard가 먼저 앞 호출을 물어요 | **남김**(`refused` 표시, 다음 호출이 옆 `<자리>.r.<id>`로 옮김). 거절을 적지 못하면 이 오류가 아니라 `CallNotStoredError` | 그대로(앞 호출이 착지하면 그 상태가 저장됨) |
| `NotSentError`(그 밖의 오류, `wasNotSent(e)` 참) | **노드에 넘기기 전에** 실패: 인덱서 못 닿음, 앞을 잘라 낸 인덱서(block 1이 없음: "Point indexerUri at an indexer with the whole chain"), 증명·witness 오류, TTL 없는 거래, 초 단위로 보이는 TTL(`< 1e12`), 지금 계정이 `scope`와 다름(`scopeNow`), 거절된 앞 호출을 마지막에 물을 수 없음, 비공개 상태 저장소가 다른 망의 것(vault의 `VaultNetworkError`, I48: 증명 전에 물어요) 등. 원래 오류는 `e.cause`예요. 이 호출은 노드에 가지 않았으니 새 요청을 권해도 돼요 | 지움(또는 만들지 않음) | 그대로 |
| 그 밖의 값(`wasNotSent(e)` 거짓) | 넘겼는지 알 수 없음(예: 원시값을 던진 경우). 새 요청을 권하지 말고 `reconcile()`만 다시 해요 | 모름 | 모름 |

**인덱서에 못 닿을 때.** `callTx`는 일지에 아무것도 만들기 전에 인덱서에 망(0번 블록 해시)을 먼저 물어요. 그래서 인덱서가 꺼져 있으면 증명도 하지 않고 바로 인덱서 쪽 오류를 던져요. `PendingCallError`도 `CallNotStoredError`도 아니에요. 0.1.1부터는 `NotSentError`로 감싸 나와요: 메시지는 아래와 같고, 원래 오류는 `e.cause`(예: `e.cause.cause.code === 'ECONNREFUSED'`)이고, `wasNotSent(e)`가 참이에요. 아래 메시지는 0.1.0 꾸러미를 새 폴더에 설치해 확인한 값이에요(0.1.1-rc1에서는 같은 메시지가 감싸여 나오는 것을 단위 시험으로만 봤어요):

| 상황 | `callTx`가 던지는 것 |
|---|---|
| 연결 거부(서버 없음) | `fetch failed` (원래 오류 `TypeError`, 그 `cause.code === 'ECONNREFUSED'`) |
| 주소 이름을 못 찾음 | `fetch failed` (원래 오류 `TypeError`, 그 `cause.code === 'ENOTFOUND'`) |
| 응답 없음(`lookupMs`, 기본 10초) | `The operation was aborted due to timeout` (원래 오류 `TimeoutError` DOMException) |
| HTTP 오류 | `Error: indexer HTTP 500` 같은 것 |
| GraphQL 오류·이상한 답 | `Error: indexer error: …`, `Error: indexer returned no …` |

이 경우는 앞선 호출이 정리되지 않은 상태라도 같아요(인덱서를 먼저 묻기 때문에 `PendingCallError`보다 먼저 나요). 노드에 넘긴 **뒤에** 인덱서가 끊기면 `CallNotStoredError`(`outcome: 'offline'`)이고 일지는 남아요. 다른 API는 이렇게 돼요:

- `reconcile()`: 던지지 않아요. 제출된 항목마다 `offline`(`detail: 'no answer from the chain: fetch failed'`)을 돌려주고 일지를 남겨요. 일지가 비었으면 `[]`.
- `resolve()`: `Error('call-guard: cannot ask the chain, so nothing is changed: …')`. 아무것도 안 바뀌어요.
- `discard(key, { id })`: 읽히는 항목이면 인덱서 오류를 그대로 던지고 아무것도 안 바뀌어요(망을 먼저 묻기 때문). 키에 항목이 없으면 묻지 않고 `null`, 읽을 수 없는 항목의 `discard(key)`는 묻지 않고 지워요.

### 사건과 나머지 API

- 오류와 사건(`onEvent`: `journal`, `beforeSubmit`, `submitted`, `settled`, `resolved`, `warning`)에는 `EntryInfo`가 붙어요(`warning`은 키와 `code`(`'hold-release-failed'`, `'release-unsent-failed'` 또는 `'invariant'`)만). `settled`에는 `journal` 칸, `conflict`·`undecidable`이면 `storedHash`, 이유가 있으면 `reason`도 있어요. 일지 항목에서 새 비공개 상태(평문)를 뺀 고정 사본이에요. `scope`(있으면)도 들어 있어요. 화면에서 지금 계정의 항목만 보이려면 `entry.scope === myScope`로 걸러요.
- 옵션 `scope?: string`(기본 없음): 이 guard의 계정. 항목에 적고 일지 키에 섞어요. 항목의 `scope`가 다르면 `foreign`(저장·삭제 안 함), `resolve()`·`discard()`는 거부. 다른 계정의 항목은 `discard(key, { force: true, reason, allowOtherScope: true })`로만 지울 수 있고(0.1.0-rc5부터; `force`만으로는 거부), 그때는 다른 망 항목·손상된 항목 규칙 그대로예요. 빈 문자열은 오류. `scope` 없이 적힌 항목도 `scope` 있는 guard에게는 `foreign`이에요(I29, 0.1.1).
- 옵션 `scopeNow?: (when) => string | Promise<string>`(기본 없음, `scope`가 있어야 함): 저장소·지갑이 **지금** 가리키는 계정. `when`은 무엇 앞에서 묻는지예요(`'start'`, `'wallet'`, `'hand-over'`, `'store'`; 안 봐도 돼요). 저장소가 한 계정에 묶여 있으면 `'store'`에는 그 계정을 그대로 돌려주세요. 주면 `callTx`는 시작할 때와 지갑에 묻기 직전과 제출 직전에 지금 계정이 `scope`인지 보고, 아니면 보내지 않아요(`NotSentError`). `reconcile`·`resolve`는 저장소를 읽고 쓰기 직전에 보고, 다른 계정이면 읽기·쓰기 없이 `foreign`(항목 남김), 함수가 던지면 `offline`이에요. 쓰는 도중 바뀌면 `InvariantError('I28')`이고 항목은 남아요. providers를 계정마다 새로 만들면 필요 없어요. 안 주면 프로그램마다 한 번 콘솔에 그렇다고 말해요(`CALL_GUARD_NO_SCOPE_NOW`, I262). 막지는 않아요.
- `guard.reconcile()`: 일지의 항목마다 `{ key, entry?, outcome, detail, ms, retryAfterMs?, journal, storedHash?, chainTime?, settlesAfter?, reason?, fault? }`를 담은 배열을 돌려줘요(`unreadable`이면 `entry` 없음). 결과 값은 아래 9종이에요. `storedHash`는 `conflict`·`undecidable`일 때만 있고 `resolve`에 넘겨요. **`[]`는 지금 열린 항목이 없다는 뜻일 뿐, 방금 한 작업이 됐다는 증거가 아니에요**(I33).
- **거절됐다던 호출이 착지했으면** `reconcile()`은 `outcome: 'stored'`, `reason: 'refused-landed'`, `journal: 'kept'`를 줘요. 상태는 저장됐고, 항목은 **사용자에게 알릴 때까지** 표식(`entry.landed`)으로 남아서 새로고침 뒤에도 계속 나와요. 다음 `callTx`·`open()`은 보내지 않고 `RefusedCallLandedError`로 한 번 멈춰요(그때 표식을 지움). 앱이 먼저 알렸으면 `guard.acknowledge(key, { id: r.entry.id })`로 지워요: 사람이 본 다음에만 부르세요(`onChange`에서 바로 부르면 표식이 없는 것과 같아요). 시작 길에서는 권고의 `acknowledge()`예요.
- `guard.pending()`: 지금 일지에 있는 항목 `{ entries: EntryInfo[], unreadable: { key, error, retry? }[] }`(읽기만 함). `retry: true`면 손상이 아니라 지금 못 읽은 것이에요. 다시 물으세요.
- `guard.resolve(key, 'store' | 'drop' | { set }, seen)`: `conflict`·`undecidable`을 개발자가 정해요. `seen = { id: r.entry.id, storedHash: r.storedHash }`는 화면에 보여 준 그 결과(`reconcile()` 결과나 `CallNotStoredError`)에서 가져와요. **세 행동 모두 둘 다 필수예요**(`drop`도: "지금 저장된 값을 둔다"는 결정이라 그 값이 바뀌면 낡은 결정이에요, I32). 잠금 안에서 항목 id와 저장값을 다시 보고, 체인이 착지를 보여 주는지, 지금도 사람이 정할 일(`conflict`·`undecidable`)인지 다시 판정해요. 하나라도 어긋나면 아무것도 바꾸지 않고 `StaleDecisionError`(`e.current.storedHash`에 지금 값)를 던져요. 지금은 `reconcile()`이 스스로 정리할 수 있는 호출이면(예: 저장값이 호출 전 값으로 돌아감) 메시지가 "reconcile() settles it by itself"예요. 그러면 `reconcile()`을 다시 하고 새 결과로 화면을 다시 그려요. `{ set }`의 값도 값 범위(I26) 밖이면 아무것도 하기 전에 `JournalValueError`. 저장값이 손상돼 읽을 수 없으면 `storedHash`가 `'damaged'`예요(I311): 그대로 넘기면 `'store'`는 이 호출의 상태를 그 자리에 쓰고, `'drop'`은 백업으로 되살릴 수 있게 저장값을 그대로 둬요. 돌려주는 기록에도 `journal` 칸이 있어요.
  - **체인이 착지(`SucceedEntirely`)를 보이는 호출의 `'drop'`은 `resolve(key, 'drop', seen, { allowLanded: true })`로만 받아요**(I32 다). `conflict`는 모두 여기에 들어요. `'drop'`은 저장값을 그대로 두고 항목과 후보를 지워서, 저장값에 그 호출이 이미 들어 있지 않으면 착지한 호출이 기기에서 사라져요. call-guard는 그것을 가리지 못해요. 그래서 `allowLanded` 없이는 아무것도 바꾸지 않고 거부해요(`StaleDecisionError`가 아닌 `Error`, 메시지에 `allowLanded`). `allowLanded: true`는 "보여 준 저장값에 이 호출이 이미 들어 있다(저장한 뒤 바뀐 값)" 또는 "이 호출의 비공개 상태를 잃어도 된다"는 사람의 말이에요. 받은 기록과 `resolved` 사건에는 `droppedLanded: true`가 붙어요. 확인할 수 없으면 `'store'`(이 호출의 후보)나 `{ set }`(합친 값)을 써요. `FailFallible`(`undecidable`)의 `'drop'`에는 필요 없어요(아래). `allowLanded`는 `'drop'`에만 받아요.
  - **`undecidable`(FailFallible)에서 정하는 법:** 이 호출의 효과가 체인에 하나도 없다는 증명이 있으면(호출이 한 것이 전부 실패한 구간에 있음, I150) call-guard가 스스로 `dropped`(`no-effect`)로 끝내고, 여기까지 오지 않아요. 여기 남는 것은 일부가 체인에 남았거나 그 증명이 없는 호출이에요. 그 효과는 call-guard가 판정하지 않아요. `'store'`는 호출 전체가 실행됐다고 가정한 후보(일지의 새 비공개 상태)를 그대로 저장해요. 그러니 계약의 공개 상태에서 이 호출의 효과를 확인한 뒤에만 `'store'`를 쓰고, 효과가 없음을 확인했으면 `'drop'`을 써요. 어느 쪽인지 확인할 수 없으면 정하지 말고 그대로 두세요(일지와 잠금이 남아요). 실제로도 생겨요: 체크포인트 없는 투표 계약의 같은 인스턴스에 `voteCommit` 두 개를 동시에 넣자 늦게 들어간 쪽이 `FailFallible`이 됐고 call-guard는 `undecidable`로 일지를 남겼어요(로컬 devnet, `test/logs/demo-run.txt:12-17`. 원인은 따로 증명하지 않았어요).
  - 인덱서가 주면 `detail` 끝에 `[indexer: segments 0 ok, 1 failed; calls 0200ab…:vote]`처럼 구간 성공 여부와 호출한 진입점이 붙어요. 판정에 쓰는 것은 하나뿐이에요: 일지에 적어 둔 이 호출의 구간(`fallibleIn`)이 모두 실패로 나오면 `no-effect`예요(I150). 그 밖에는 참고 정보이고, 이 호출의 효과는 계약의 공개 상태에서 확인하세요. 실제 인덱서(로컬 devnet 4.4.101, Preview)는 시험한 `SUCCESS` 거래마다 `segments: null`을 줬어요. 로컬 devnet의 `FailFallible`(`PARTIAL_SUCCESS`) 거래는 **채워진 구간 목록**을 줬어요(`segments 0 ok, 1 ok, 4235 failed`, 다시 만든 체인에서 `… 35709 failed`; 적대적 E2E 2026-12-21). 구간 id는 0..n 차례가 아니고, 성공한 구간이 많아도 "거의 성공"이 아니에요(실패한 구간에 이 호출의 효과가 있을 수 있어요). Preview의 `PARTIAL_SUCCESS`는 확인 못 했어요. 호출 진입점 `calls`는 둘 다에서 나와요. 이 칸들이 스키마에 없는 옛 인덱서에서는 조회 자체가 오류로 끝나 판정이 늘 `offline`이에요(안전한 쪽으로 닫힘, 저장·삭제 안 함). 직접 만든 `ChainReader`가 깨진 꼴을 주면 그 부분은 빼고 보여 줘요(판정·알림은 그대로).
- `guard.discard(key)`: 읽을 수 없는(`unreadable`) 항목만 지워요. 읽히는 항목은 보여 준 항목의 id가 있어야 해요: `guard.discard(key, { id: r.entry.id })`는 다른 망(`foreign`) 항목을 지워요. id가 다르거나 없으면 `StaleDecisionError`예요(I32). `discard`는 저장소를 읽지도 쓰지도 않아서 `{ id }`만 필수예요. 선택으로 `{ id, storedHash: r.storedHash }`를 주면 잠금 안에서 지금 저장값과 비교해, 그 사이 바뀌었으면 `StaleDecisionError`(아무것도 안 바뀜)예요(G 고침). 다른 계정(`scope`)의 항목은 거부해요(다른 망 것이어도). 그 계정이 없어졌을 때만 `discard(key, { id, force: true, reason, allowOtherScope: true })`로 가고, 그때도 다른 망 항목이나 체인으로 영영 정할 수 없는 손상된 항목만 지워요(아래 "계정 이전 절차"의 마지막 수단).
- `guard.discard(key, { id, force: true, reason })`: 파일 손상이나 다른 작성자 때문에 거래 번호·TTL이 빠지거나 깨져서 체인으로는 영원히 정할 수 없는 항목을 사람이 지우는 탈출구예요. `reason`(비지 않은 문자열)이 꼭 있어야 하고, 체인이 정할 수 있는 항목이나 체인이 착지를 보여 주는 항목은 거부해요. 다른 원장 시대의 멀쩡한 항목(아래 `era`)도 이 길로 나가지만, 체인 시간이 TTL + 여유를 넘고 착지가 안 보일 때만이에요(I38). 그 전에는 "can still land"로 거부해요. 지우면 `resolved` 사건과 같은 기록(`DiscardRecord`)을 돌려줘요. `doctor`가 이런 항목마다 `stuck:` 줄로 이 명령을 안내해요.
- **`discard`와 `force` discard는 되돌릴 수 없어요.** 항목에 들어 있던 새 비공개 상태(예: 투표 비밀, 새 잔액 비밀)가 함께 영구히 사라져요. 그 호출이 이미 체인에 들어갔다면, 기기에는 옛 상태가 남아 이 상태로 하는 다음 호출이 계속 실패할 수 있어요. 최종 사용자에게 맡길 때는 이 결과를 그대로 적은 확인창을 거쳐요.
- 기다림 상한: SDK는 블록까지 무한정 기다리지만 `callTx`는 `waitMs`(기본 120초) 뒤 `CallNotStoredError('pending')`를 던지고 일지를 지켜요. `waitMs`는 바이트를 지갑에 **넘긴 때부터** 세고, 그동안 지갑의 답과 상관없이 체인을 함께 봐요(I49). 지갑이 "받았다"고 답하면 그때부터 다시 `waitMs`예요.
- 내보내는 오류 판별: `wasNotSent(e)`, `wasRefused(e)`, `NotSentError`(보내지 않은 오류의 부모 클래스), `ClockBehindError`(기기 시계가 늦어 거래가 만들 때 이미 끝남, `TooLateError`의 자식, `behindMs`), `TooLateError`(유효 시간이 거의 끝나 보내지 않음, I192), `NetworkChangedError`(요청을 만드는 동안 망이 새로 만들어졌거나 바뀌어 보내지 않음, I330), `WalletRefusedError`, `RefusedCallLandedError`, `StaleDecisionError`(`resolve`·`discard`가 낡은 결정을 거부함), `PendingCallError`, `CallNotStoredError`, `InvariantError`, `JournalUnreadableError`, `JournalValueError`. 클래스마다 `name`이 제 이름이에요.
- 옵션 `oneProcess?: true`(Node, 기본 없음, 0.2.0): 이 일지를 쓰는 프로세스가 하나뿐이라는 말이에요. `hold()`가 없는 직접 만든 `JournalStore`는 이것이 있어야 받아요(I226). 같은 일지 폴더는 프로세스 여럿과 `worker_threads`가 함께 써도 돼요(I221). 한 vault에 일지 폴더가 둘이면 `CALL_GUARD_OTHER_JOURNAL` 경고가 나와요.
- 곁 검사(Node, 기본 꺼짐 `coinCheck: true`): 계약 호출의 코인은 증명 뒤 잔액 맞추기에서 정해져서 증명 시간은 못 아끼고, 노드 거부와 지갑 코인 잠김만 막아요.
  - **목록의 자리.** 쓰는 중인 코인을 파일 하나에 적어요: OS 사용자마다 제 홈의 `.midnight-call-guard/coins-in-use.json`(그 사용자만 쓰는 폴더, I527). 다른 자리를 쓰려면 환경 변수 `CALL_GUARD_INFLIGHT`에 **전체 경로**를 적어요. 같은 지갑을 쓰는 프로세스는 모두 같은 값이어야 해요. 그 파일을 다른 OS 사용자가 못 쓰게 하는 것은 앱의 몫이에요. 이미 있는 파일의 권한은 그대로 둬요(I561). 새로 만드는 파일은 만든 사용자만 읽고 써요. 여러 OS 사용자가 함께 쓰려면 모두 쓸 수 있는 폴더에(`/tmp`처럼 남의 파일을 못 바꾸는 폴더는 안 돼요) 함께 쓸 권한으로 빈 목록 파일(`[]`)을 먼저 만들어 두세요.
  - **목록을 볼 수 없으면** 보내지 않고 `NotSentError`로 파일 이름과 할 일을 말해요. 홈에 쓸 수 없는 컨테이너나 서비스 사용자면 `CALL_GUARD_INFLIGHT`를 주세요. 파일이 깨졌거나 다른 판의 기록이 있으면, 진행 중인 요청이 없을 때 그 파일을 지우면 돼요.
  - **못 보는 것.** 다른 컴퓨터, 다른 OS 사용자(파일을 따로 써요. `CALL_GUARD_INFLIGHT`로 한 파일을 함께 쓰면 봐요), 브라우저, `coinCheck`를 켜지 않은 프로세스, `open()`으로 적은 거래, 지갑 앱이 스스로 보낸 거래예요. 지갑이 거절했다던 거래의 코인은 바로 풀려요. 그 거래를 지갑이 그래도 보냈다면 겹침을 못 막고, 둘 중 하나는 노드가 거절해요. 겹쳐도 두 거래가 다 들어가지는 않아요: 같은 코인은 체인이 한 번만 받아요.
  - **거절된 요청을 다시 눌렀는데 그 코인을 다른 호출이 쥐고 있으면** 붙잡아요(`PendingCallError`, `cause`가 `CoinConflictError`). 앞 거래가 아직 들어갈 수 있어서 다른 코인으로 새로 만들지 않아요(I535). 코인이 풀리면 같은 거래로, 유효 시간이 끝나면 새 거래로 가요.
  - **시각은 체인의 것이에요.** `identity()`가 없는 `ChainReader`도 그래요(I537). 체인이 답하지 않으면 풀린 코인은 없다고 봐요.

### 0.1.1 B 묶음: 스스로 정리, `watch`, `wrap`, `open`

B 묶음(`3d364e0`, 0.1.1-rc1)에서 더한 것이에요. 그때 시험은 가짜 SDK의 `npm test`(B1–B9 단위, 모델, 변이 X36–X48)뿐이었어요. 그 뒤 판을 어디서 돌렸는지는 한계 3에 있어요.

- **`callTx`가 남은 앞 호출을 먼저 정리해요(B1).** 같은 비공개 상태의 자리에 앞 호출의 항목이 남아 있으면, `callTx`는 그 항목을 `reconcile()`과 **똑같이** 한 번 정리해요: 같은 잠금, 같은 판정표, 같은 실행 중 검사, `settled` 사건 하나. `stored`·`dropped`로 정리되고 항목이 남지 않았으면(`journal`이 `kept`가 아니면) 자리를 잡고 새 호출을 이어가요(앞 호출이 착지했으면 그 상태 위에서 새 호출을 만들어요. 그 앞 호출의 결과는 새 호출의 `earlier`에 실려요, 아래 R5). 아니면(`pending`·`offline`·`conflict`·`undecidable`·`busy` 등, 또는 정리했지만 항목이 남음) `PendingCallError`이고, `e.settled`가 그 정리 결과예요. `conflict`·`undecidable`이면 `e.settled.entry.id`와 `e.settled.storedHash`를 `resolve()`에 넘길 수 있어요. 죽은 주인의 예약도 이제 `settled` 사건을 내고 지워요. 그래서 시작 때 `reconcile()`을 빼먹어도 잃지는 않지만, 시작 때 `reconcile()`은 그대로 권해요(다른 비공개 상태의 항목은 `callTx`가 보지 않아요). `open()`도 같은 자리 규칙이에요.
- **`reconcile({ deadlineMs, signal })`(B1).** 앱 시작을 붙잡지 않으려면 마감(밀리초)이나 `AbortSignal`을 줘요. 그때까지 보지 못한 항목은 `offline`(`detail`이 `not looked at: …`, `reason: 'not-looked-at'`, 읽기·쓰기 없음)이고 `journal`은 `'unknown'`이에요(G 고침, I40: 안 봤으니 남았다고 말하지 않아요. 그 사이 다른 탭이 정리했을 수 있어요). 그리고 그 순간 정리 중이던 항목은 `busy`(`journal: 'unknown'`)예요. 그 정리는 잠금 안에서 끝까지 가서, 끝날 때 자기 `settled` 사건을 내요(I570: 전에 말한 착지면 `stored`, 그사이 없어졌거나 다른 쪽이 잡고 있으면 `busy`, `journal: 'unknown'`). 일지 목록 자체를 마감 안에 못 읽으면 던져요(아무것도 정리 안 함). `deadlineMs`는 0 이상의 유한한 수여야 해요. **`wait: false`(I300)**: 항목마다 한 번만 봐요. 같은 거래를 다시 보냈으면(I47) 블록을 기다리지 않고 `pending`(`reason: 'resent'`)으로 두고 다음 항목으로 가요. 그 뒤는 `watch()`가 3초마다 봐요.
- **`guard.watch(opts)`(B1).** `reconcile()`을 알아서 다시 불러요. 판정은 따로 하지 않아요. `pending`은 `retryAfterMs` 뒤, `offline`·`busy`·항목이 남은 정리는 `offlineMs`(기본 15초) 뒤, 사람 몫(`conflict`·`undecidable`·`foreign`·`unreadable`)은 `maxMs`(기본 60초) 뒤에 다시 봐요. 모든 간격은 [`minMs`(기본 1초), `maxMs`] 안이에요. 열린 항목이 없으면 쉬다가, `callTx`가 항목을 남기면(`CallNotStoredError`, `settled` 있는 `PendingCallError`: 그 결과대로), 다른 호출·`reconcile`·프로세스가 그 비공개 상태를 쥐고 있어 `callTx`가 거절되면(`settled` 없는 `PendingCallError`: `offlineMs` 뒤), 앱이 직접 부른 `reconcile()`(portable `importBackup`의 것, 시작 때의 것)이 열린 항목을 보이면(회차 뒤와 같은 규칙으로) 깨어나요. `callTx`나 `reconcile()`이 깨우면 `minMs`보다 이르게 묻지 않고 다음 회차를 앞당기기만 해서, 거듭 깨워도 간격마다 한 번이에요. 브라우저가 다시 연결되거나 보일 때, 다른 탭이 끝냈을 때는 `minMs`를 기다리지 않고 바로 봐요. 그런 일이 거듭되면 `minMs`보다 자주 물을 수 있어요(한 번에 한 회차씩). `open()`만으로는 깨지 않아요(portable처럼 `open()` 뒤 `reconcile()`을 부르거나 `check()`). 브라우저에서는 `online`·`visibilitychange`에도 깨어나고(`target`으로 바꿀 수 있음), 다른 탭이 같은 일지의 항목을 끝내 지우면 바로 깨어나요(I306, 일지의 `onRemoved`). 옵션: `onChange(results)`(결과의 키·id·결과·`journal`이 바뀔 때만, 첫 회는 늘), `onError(err)`(던진 회차, `offlineMs` 뒤 다시. `InvariantError`면 그 회차 결과 `err.results`가 먼저 `onChange`로 가요. 기한 뒤 백그라운드 정리의 `InvariantError`도 여기로 와요), `deadlineMs`(회차마다 `reconcile`에 넘김, 기본 20초), `signal`. 돌려주는 `{ stop(), check() }`로 멈추거나 바로 한 번 돌려요. `check({ tell: true })`는 앞서 말한 것과 같아도 다시 말해요.
  ```ts
  const w = guard.watch({ onChange: (rs) => render(rs) }); // 앱 시작 때 한 번. 화면은 rs의 outcome으로 그려요
  // 끝낼 때: w.stop()
  ```
- **`guard.wrap(deployed, { privateStateId })`(B2).** `findDeployedContract`·`deployContract`가 돌려준 핸들을 그대로 감싸요. `wrapped.callTx.vote(a, b)`가 `guard.callTx({ compiledContract, contractAddress, privateStateId, circuitId: 'vote', args: [a, b] })`를 불러요. 돌려주는 값은 `CallResult`이고, `result`·`private`·`public`은 SDK `submitCallTx`가 주던 것 중 call-guard가 아는 부분이에요(`txHash`·식별자·구간 지도·거래 자체는 없어요). `privateStateId`는 핸들에 없어서 `findDeployedContract`에 준 값을 다시 줘요. 거래 문맥(여러 호출을 한 거래로)을 넘기면 아무것도 보내지 않고 `NotSentError`예요. 핸들의 `era`가 guard의 원장 시대와 다르면(예: v8 핸들) `wrap()`이 바로 거부해요(I43). `wrap`은 핸들의 함수를 부르지 않아서 `findDeployedContract({ circuitIds })`의 "확인 안 한 회로 거부"가 보이지 않아요. 같은 `circuitIds`를 `wrap(deployed, { privateStateId, circuitIds })`에 주면 그 밖의 회로는 `NotSentError`예요.
  ```ts
  const voting = guard.wrap(await findDeployedContract(providers, { contractAddress, compiledContract, privateStateId }), { privateStateId });
  const r = await voting.callTx.vote(choice); // r.result, r.private.nextPrivateState, r.public.txId
  ```
- **`beforeSubmit` 사건(B3).** 항목이 `submitting`(거래 번호와 TTL)으로 지속 저장되고 다시 읽어 확인된 뒤, 바이트가 노드의 `submitTx`로 가기 직전에 나가요. 호출마다 한 번이고, call-guard는 처리기를 기다리지 않아요(처리기가 제출을 붙잡을 수 없어요). 이름과 자리는 midnight-js #1746의 `beforeSubmit` 갈고리와 같아요. `open()`이 `submitting`으로 적을 때도 나가요(그때는 "이제 앱이 보낸다"는 뜻).
- **`chainTime`·`settlesAfter`(B3).** `CallNotStoredError`와 `reconcile()` 결과(`SettleResult`)에 붙어요. `chainTime`은 판정에 쓴 체인 답의 체인 시간(ISO), `settlesAfter`는 그 뒤로는 체인에 안 보이는 거래가 들어갈 수 없는 체인 시간(항목 TTL + `ttlMarginMs`, ISO)이에요. 둘을 서로 비교하세요. 기기 시계와 비교하지 않아요. 모르면(체인 답 없음, TTL 없음) 빠져요. "남은 시간 약 N분" 화면에 써요.
- **`guard.open(spec)`(B7).** `callTx` 밖에서 보내는 호출(SDK `beforeSubmit` 갈고리, 다른 기기에서 가져온 항목)을 `callTx`가 자기 호출을 적듯 일지에 적어요. `spec = { contractAddress, privateStateId, circuitId, txIds, ttl, nextPrivateState, prevPrivateState? | prevHash?, phase?, id?, era? }`. `txIds`는 완성된 거래의 식별자 전부(16진수, 앞의 `0x`는 뗌), `ttl`은 `Date`·**밀리초**·ISO, `phase`는 `'submitting'`(기본: 이제 보냄) 또는 `'submitted'`(이미 보낸 가져온 항목), `era`는 가져온 항목의 원장 시대(`EntryInfo.era`, 기본 이 guard의 것)예요. 규칙(G 고침, I42):
  - **TTL은 밀리초 시각이에요.** 어떤 꼴이든 2001-09-09 전(epoch ms < 1e12)이면 거부해요(아무것도 안 적음). 초를 밀리초로 읽은 값(1970년)으로 보고, 곱해서 짐작하지 않아요. 초가 있으면 `new Date(seconds * 1000)`으로 넘겨요.
  - **`phase: 'submitted'`는 `prevHash`나 `prevPrivateState`가 꼭 있어야 해요.** 없으면 거부해요(지금 저장값을 바탕으로 쓰면 더 새 저장값을 옛 후보로 덮을 수 있어서, I2). `'submitting'`에서 바탕을 안 주면 지금 저장값을 읽어 `prevHash`로 써요(SDK와 같음).
  - **같은 `id`는 같은 내용일 때만 "같은 호출"이에요.** 자리의 항목이 같은 `id`이고 단계·모든 거래 번호·TTL·후보 해시·era·망·(주었으면) 바탕 해시까지 같으면 아무것도 쓰지 않고 `opened: false`예요. 하나라도 다르면 다른 호출로 보고 `callTx`와 같은 자리 규칙(앞 호출 정리, 아직 열려 있으면 `PendingCallError`)으로 가요.
  - 돌려주는 값은 `{ key, entry, opened }`. **`open()`이 던지면 그 거래를 보내지 마세요**(`InvariantError` 말고는 모든 오류가 `wasNotSent` 참). 적힌 항목은 `reconcile()`이 `callTx`의 것처럼 정리해요.
- **원장 시대(`era`, B8).** 새 항목마다 guard의 SDK가 읽는 원장 시대를 적어요(기본 `'v9'`, `Sdk.era`). 이 칸이 없는 옛 항목은 `'v9'`로 읽어요. guard의 시대와 다른 제출된 항목은, 빈 답이나 `FailEntirely`가 TTL + 여유를 넘어도 `dropped`로 지우지 않고 `undecidable`로 남겨요(I37). 다른 시대의 코드가 읽은 "없음"은 "안 들어감"의 증거가 아니라서예요. 착지는 그대로 저장해요. 그런 항목은 체인이 착지를 보이지 않는 동안 `discard(key, { id, force: true, reason })`로 꺼내요. **SDK의 원장 시대를 올릴 때는 먼저 옛 SDK로 `reconcile()`해서 일지를 비우세요**("앱을 올릴 때"와 같은 순서). G 고침부터 그 `force`는 체인 시간이 TTL + 여유를 넘은 뒤에만 돼요(I38). 그 전에는 아직 착지할 수 있어서 거부하고, 착지하면 `reconcile()`이 저장해요. guard의 원장 시대는 guard를 만들 때 `sdk.era`(없으면 `'v9'`)로 한 번 정해요. 만든 뒤 바꾸면 보이지 않으니 새 guard를 만들어요(I46).
- **`@proof-kit/call-guard/seal`(B9).** 일지의 봉투와 코덱을 그대로 내보내요: `seal`, `unseal`, `deriveKey`, `newSalt`, `PBKDF2_ITERATIONS`, `encode`, `decode`. 일지 저장소가 쓰는 함수와 같아서, 여기서 봉한 상자는 같은 키로 파일·IndexedDB 일지가 열어요. 다른 꾸러미가 같은 바이트를 써야 할 때(백업 상자 등) 써요. 형식은 [docs/JOURNAL-FORMAT.md](JOURNAL-FORMAT.md) 5절이에요.
- 새로 내보내는 형: `ReconcileOptions`, `WatchOptions`, `Watch`, `OpenSpec`, `OpenRecord`, 값 `LEDGER_ERA`·`UNMARKED_ERA`·`eraOf`(두 진입점 모두).

### Fable 검토 G 고침: `open()` 규칙, `force`의 때, `reason` 칸

[docs/FABLE-REVIEW-G.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/FABLE-REVIEW-G.md)의 필수 4건과 코드 쪽 권장을 고쳤어요(`39b1e63`·`ada94e7`, 판 번호는 아직 0.1.1-rc1). 바뀐 동작은 위 각 항목에도 적었어요. 조건은 [docs/INVARIANTS.md](INVARIANTS.md) I38–I46이에요. 시험은 가짜 SDK의 `npm test`(ok 325줄, not ok 0줄, `e1bf292`)이고, model 30000개(위반 0)와 변이 전체(이름 12/12, 덤 73/73)는 조정자가 `934b23a`에서 다시 돌렸어요(로그 파일은 저장소에 없음).

- **`open()`(I42):** TTL은 밀리초 시각, 2001-09-09 전이면 거부. `phase: 'submitted'`는 `prevHash`·`prevPrivateState` 중 하나가 필수. 같은 `id`는 같은 내용일 때만 `opened: false`, 아니면 다른 호출. `era`로 가져온 항목의 원장 시대를 그대로 적어요. `phase: 'submitted'`에 `id`가 있으면 거절 표시도 그대로 옮길 수 있어요(I151): `refused`(시각)·`refusedBy: 'node'`, 이미 옆으로 비킨 것이면 `aside: { passedBy? }`, 거절된 호출을 지나간 것이면 `passedRefused`. 거절되지 않은 것이면 그 바이트 `tx`(16진수)도 줄 수 있어요: 같은 요청(`req`)을 다시 누를 때만, `holdUntold`가 켜져 있을 때만 나가요(I152). `fallibleIn`은 이 호출이 한 것이 전부 든 구간 번호예요(I150. 모르면 주지 마세요). `phase: 'submitted'`에는 그 항목의 `since`(거래를 만들기 전의 블록 높이)도 주세요(I751). 안 주면 `createdAt`부터 찾는데, 만든 기기의 시계가 30분 넘게 빨랐으면 들어간 것을 못 볼 수 있어요.
- **다른 원장 시대 항목의 `force` discard(I38):** 체인 시간이 TTL + 여유를 넘고 착지가 안 보일 때만. 그 항목이 자리를 막으면 `PendingCallError`가 `resolve()`가 아니라 `discard(key, { id, force: true, reason })`를 안내해요.
- **`reconcile({ deadlineMs, signal })`(I40):** 안 본 항목은 `journal: 'unknown'`, `reason: 'not-looked-at'`. 기한 뒤 백그라운드 정리에서 난 `InvariantError`는 `warning` 사건(`code: 'invariant'`)과 `watch`의 `onError`로 나가요. 앞에서 난 `InvariantError`는 모든 항목을 본 뒤 던지고 `err.results`에 그 회차 결과를 실어요.
- **`callTx`:** 저장이 끝난 뒤에는 던지지 않아요(후보가 `undefined`여도, I44). SDK가 한 호출 안에서 `submitTx`를 두 번 부르면 둘째는 거부해요(노드에 한 번, `beforeSubmit` 한 번, I45). 이 실행 자신이 남긴 제출 전 항목은 `maxBuildMs`를 기다리지 않고 바로 지워요(`reason: 'never-sent'`).
- **`wrap()`(I43):** 다른 원장 시대의 핸들은 거부, `circuitIds`를 주면 그 밖의 회로는 `NotSentError`.
- **`discard(key, { id, storedHash? })`:** `storedHash`는 선택. 주면 지금 저장값과 비교해요(I32).

**`reason` 칸(`SettleReason`).** `SettleResult`, `CallNotStoredError`, `settled` 사건에 붙어요. 같은 이름의 결과를 화면이 `detail`을 읽지 않고 가를 수 있게 한 기계용 값이에요. `detail`은 사람용 글이라 문구가 바뀔 수 있어요. 결과의 뜻이 하나뿐인 곳(`stored`·`busy`·`foreign`·`unreadable`, `double-landing`이 아닌 `conflict`, 체인·저장소가 답하지 않은 `offline`)에는 없어요.

| `reason` | 결과 | 뜻 |
|---|---|---|
| `refused-until-ttl` | `pending` | 지갑이 거절했다고 답한 항목(`entry.refused`)이고 아직 체인에 안 보여요. TTL + 여유까지 남지만 다음 호출을 막지 않아요(다음 호출이 옆으로 옮기고 먼저 물어요). 그 사이 `stored`가 되면 "결국 됐어요"예요(`entry.refused`가 있는 `stored`) |
| `refused-landed` | `stored` | 지갑이 거절했다던 호출이 착지해서 저장했어요. 사용자에게 알릴 때까지 표식으로 남아요(`journal: 'kept'`, 위 `acknowledge()`) |
| `landed-untold` | `stored` | `holdUntold`를 끄지 않은 guard에서. 끊긴 호출이 들어가 저장됐는데 그 누름이 결과를 못 들었어요(I50). 사용자에게 알릴 때까지 표식으로 남아요(`journal: 'kept'`, `acknowledge()`). 같은 요청의 다음 누름은 한 번 멈춰요 |
| `resent` | `pending` | 번호가 TTL 전에 체인에 없어서, 일지에 적은 **같은 바이트**를 다시 넘겼어요(I47: 다시 만들거나 다시 증명하지 않음, 스스로는 최대 3번, `refused`가 있는 항목은 안 함). 아직 안 보여요 |
| `hand-over-refused` | `pending` | 마지막으로 넘긴 것을 지갑이 거절했어요(대개 지갑이 잠겨 있음, I47). 끝이 아니에요: "지갑을 열고 같은 요청을 다시 눌러 주세요"를 보여요. **같은 요청**의 다음 `callTx`가 **같은 바이트**를 바로 이어 보내요(두 번 들어갈 수 없음). 다른 요청은 그것을 거절된 호출로 지나가고, 스스로는 다시 보내지 않아요(R10) |
| `carried-unsent` | `pending` | 백업에 실려 온 호출이고, 체인에 아직 없고, 이 기기는 보낸 적이 없어요(I152). "같은 요청을 다시 눌러 주세요"를 보여요. **같은 요청**의 다음 `callTx`가 **같은 바이트**를 보내요. 스스로는, 또 다른 요청 때문에는 보내지 않아요 |
| `no-wallet-answer` | `pending` | `callTx`에서만. 지갑에 바이트를 넘겼는데 `waitMs` 안에 답이 없고 체인에도 안 보여요(I49). 보냈는지 모르고, 지갑이 아직 사람에게 묻는 중일 수도 있어요: "지갑을 확인해 주세요"를 보여요. 그 뒤 `reconcile()`은 `not-on-chain`이라고 말해요 |
| `fail-entirely-until-ttl` | `pending` | 체인이 `FailEntirely`로 적었지만, 같은 바이트가 TTL + 여유(`settlesAfter`)까지 아직 착지할 수 있어요. 아직 최종 실패가 아니에요(새 요청 금지, `wasNotSent` 거짓) |
| `not-on-chain` | `pending` | 거래 번호가 아직 체인에 없고, 체인 시간이 TTL + 여유 전이에요 |
| `fail-entirely` | `dropped` | `FailEntirely`이고 TTL + 여유가 지났어요. 끝, 바뀐 것 없음 |
| `expired` | `dropped` | 번호가 체인에 없고 TTL + 여유가 지났어요. 이제 들어갈 수 없어요 |
| `never-sent` | `dropped` | 제출 전 항목이고 그 호출이 끝났어요. 노드에 넘긴 것이 없어요 |
| `fail-fallible` | `undecidable` | 일부만 성공(`FailFallible`). `resolve()`로 정해요 |
| `no-effect` | `dropped` | 체인이 `FailFallible`로 적었지만, 이 호출이 한 것은 전부 실패한 구간에 있었어요. 체인에 남은 것이 없고 같은 바이트는 다시 못 들어가요(I150). 두 사람이 같은 상태에서 동시에 누른 때가 이래요. 다시 눌러도 돼요 |
| `double-landing` | `conflict` | 거절된 호출과 그것이 열려 있을 때 나간 뒤 호출(`passedBy`·`passedRefused`)이 둘 다 착지했을 수 있어요(I35 8). 후보가 같아도 혼자 저장하거나 "이미 저장됨"으로 지우지 않아요. `resolve()`로 기기가 무엇을 가질지 정하고, `drop`이면 `allowLanded`가 있어야 해요 |
| `cross-era` | `undecidable` | 버릴 자리지만 다른 원장 시대의 답이에요(I37). 확실하면 `force` discard(바로 이때 허용, I38) |
| `no-tx-ids-or-ttl` | `undecidable` | 거래 번호나 읽히는 TTL 없이 제출된 손상된 항목(I21). `force` discard |
| `not-looked-at` | `offline` | `reconcile({ deadlineMs, signal })`이 이 항목 전에 멈췄어요. 읽기·쓰기 없음(`journal: 'unknown'`). 다시 `reconcile()` |
| `invariant` | `offline` | 실행 중 검사(`InvariantError`)가 이 항목의 정리를 멈췄어요. `warning` 사건(`code: 'invariant'`)으로도 나가요. 알려 주세요 |

### 0.1.1-rc3 고침(S8): 지갑 거절, 같은 바이트 다시 보내기, 잘린 인덱서

적대적 검토(2026-12-22)와 T3 결과에서 나온 것을 고쳤어요. 자세한 문장과 시험은 [docs/INVARIANTS.md](INVARIANTS.md) I14·I35·I42·I47의 "S8" 줄과 [docs/gate3/ACCEPT-S8.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-S8.md)예요.

- **지갑 거절은 항목을 남겨요(I35).** 위 `WalletRefusedError`·`RefusedCallLandedError` 줄이에요. 다음 호출은 자리를 잡기 전에, 그리고 바이트가 나가기 직전에 한 번 더 거절된 항목을 체인에 물어요. 아직 안 보이면 그 항목을 `<자리 키>.r.<id>`(`sideKey`, `isSideKey`, `lockKeyOf`)로 옆에 옮기고 새 호출이 가요. 옆 항목도 `pending()`·`reconcile()`·`settled` 사건에 나오고, `entry.slot`이 원래 자리 키예요. `callTx`의 거절 자체는 `settled` 사건을 내지 않아요(`journal`·`beforeSubmit`까지). 그 항목이 나중에 정해질 때(`reconcile()`·`watch()`·다음 `callTx`) `entry.refused`가 붙은 `settled`가 나가요. `outcome: 'stored'`면 "결국 됐어요"이고, 화면은 "다시 해 보세요"를 보이면 안 돼요.
- **둘 다 착지하면 사람에게 가요(I35 8).** 거절된 호출이 실은 넘겨졌고 그 옆을 지나간 뒤 호출도 착지하면, 두 항목에 `passedBy`·`passedRefused`가 적혀 있어서 후보가 같아도 `conflict`(`reason: 'double-landing'`)예요. `resolve()`로 정하고, `drop`이면 `allowLanded`가 있어야 해요.
- **같은 바이트를 다시 보내요(I47).** `submitting`을 적을 때 노드에 넘길 바이트(`tx`, `Sdk.txBytes`)도 적어요. 끊긴 호출의 번호가 TTL 전에 체인에 없으면 `reconcile()`과 B1 자리 정리가 그 바이트를 그대로 다시 넘겨요(`reason: 'resent'`, 최대 3번, 다시 만들거나 다시 증명하지 않음, 거절된 항목은 안 함). 다시 보낸 것을 지갑이 거절하면 `refused`가 아니라 `noResend`를 적어요(R5). 같은 요청의 다음 누름만 같은 바이트를 이어 보내요(R7, R10). 이미 들어간 사본은 원장이 두 번 받지 않아요.
- **앞을 잘라 낸 인덱서(I14).** 머리는 있는데 block 1이 없는 인덱서로는 보내지 않아요(`NotSentError`: "Point indexerUri at an indexer with the whole chain"). 그 전에 보낸 항목은 그런 답의 "없음"으로 지우지 않고(`offline`), 체인 시간이 TTL + 여유를 넘으면 `discard(key, { id, force: true, reason })`가 나갈 길이에요.
- **초 단위 TTL을 거부해요(I42).** `sdk.inspect`가 준 TTL이 `< 1e12`면 `submitting`을 적기 전에 `NotSentError`예요.
- **노드 거절 판정을 좁혔어요(I35 7).** 노드 거절은 "Invalid Transaction"이나 `1010:` 꼴의 말, 또는 노드의 대답에 실린 풀의 번호이고, 끊긴 연결의 말(timeout·ECONN·ETIMEDOUT·socket·network·disconnect·connection·closed 등)이 없을 때만이에요. WebSocket이 닫힌 번호(1001, 1011 등)는 거절이 아니에요(I732). 문장만 바꾸는 것이 아니에요: 맨 처음 넘긴 것을 노드가 거절했으면, 거절부터 30초 동안 체인에 안 보인 뒤의 누름은 새 거래로 나가요. 다른 전송 오류면 유효 시간 + 2분까지 붙들어요(I110).
- **일지 항목은 32칸이에요.** `refused`·`landed`·`slot`·`tx`·`resent`·`passedBy`·`passedRefused`와 R5의 `noResend`, R7의 `req`, X2의 `mayCancel`·`cancelled`·`result`, I110의 `refusedBy`, I152의 `carriedTx`가 더해졌어요([docs/JOURNAL-FORMAT.md](JOURNAL-FORMAT.md)). 예전 항목은 그대로 읽어요.
- **옆 도구도 따라왔어요(FIX12).** ui는 `WalletRefusedError`(`not-sent.wallet-refused`, 보낼 수 있지만 "앞 요청을 먼저 확인해요")와 `RefusedCallLandedError`(`done.refused-landed`)를 따로 보이고, `entry.refused`가 붙은 `stored`는 "결국 반영됐어요"로 바꿔요. 시작 길(`start`)은 `wallet-refused`·`refused-landed`·`refused-gone`·`double-landing` 권고를 줘요([docs/START.md](START.md)). flow는 지갑 거절을 "안 보냄" 증거로 받지 않고 사람에게 넘기며, 다시 보내기는 `guard.callTx`로만 해요. portable은 S8 표시가 있는 항목과 옆 항목이 있는 키를 옮기지 않아요(분명한 거부, [docs/BACKUP-FORMAT.md](BACKUP-FORMAT.md) 5절).

### 0.1.1-rc3 고침(독립 인수): 다시 누름, 표식, 다른 망의 저장소

독립 인수가 rc3에서 찾은 것을 고쳤어요([ACCEPTANCE-RC3](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3.md), 고친 뒤의 재기 [ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md)). 고친 뒤 독립 합격 시험 2회차([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md))에서 1회차의 무거운 실패(조용한 두 번 착지, 착지했는데 `wasNotSent=true`, `fastDrop` 분실)는 다시 나오지 않았어요. 그래도 표 전체는 통과하지 못했어요(답 없는 제출은 아래 R5에서 고침, 한계 27, E2E 일부 안 돌림).

- **거절은 "안 보냄"이 아니에요.** `WalletRefusedError`는 `NotSentError`가 아니고 `wasNotSent`가 거짓, 새 `wasRefused`가 참이에요.
- **거절 뒤 같은 요청을 바로 다시 누르면 같은 거래를 이어 보내요(`holdUntold`, 기본 켬, I170).** 앱이 거절을 들었고 그 거래의 유효 시간이 안 지났으면(I402), 새 거래를 만들지 않고 적어 둔 그 바이트를 다시 넘겨요. 같은 거래는 한 번만 들어가니 기다릴 것이 없고, 증명도 다시 하지 않아요. 앞 것이 늦게 들어갔으면 그 결과가 이 누름의 결과예요. 지갑이 또 거절하면 `WalletRefusedError`예요.
- **지갑이 받은 적 있는 요청은 새 거래로 만들지 않아요(I174).** 지갑이 받은 뒤 다시 넘긴 것만 거절했고 다른 요청이 그것을 지나갔으면, 앞 사본이 아직 들어갈 수 있어요. 그 요청을 다시 누르면 상태가 그대로일 때 같은 바이트를 다시 넘기고, 아니면 `PendingCallError`(`settled.reason: 'refused-until-ttl'`)로 `settlesAfter`까지 기다려요.
- **거절 뒤 새 거래로 가면 앞 거래를 기다려요(`refusedSettleMs`, 기본 30초).** 다른 요청, `holdUntold`를 끈 guard, 결과를 일지에 못 담는 요청이 이 길이에요. 새 요청의 증명은 그대로 하고, 새 바이트가 나가기 직전에 거절부터 이 시간이 찰 때까지 앞 거래의 번호를 물어요. 보이면 보내지 않고 `RefusedCallLandedError`, 끝까지 체인이 답하지 않으면 `NotSentError`예요. 0이면 꺼요. 남는 틈은 한계 24예요.
- **착지한 거절 호출은 표식으로 남아요.** 위 `reason: 'refused-landed'`와 `guard.acknowledge()`예요. `doctor`는 이런 항목을 "saved, the app has not told the user yet"이라고 말해요. 표식은 백업을 막지 않아요.
- **노드의 `1010`을 보고 항목을 바로 지우던 선택 사항을 없앴어요.** 이미 착지한 거래의 사본에도 `1010`이 와서 상태를 잃었어요. 그 옵션을 넘기면 `createCallGuard`가 까닭을 말하고 던져요.
- **알림은 한 번이에요.** 거절된 호출을 옆으로 옮기다 페이지가 죽으면 같은 호출의 항목이 둘 남는데, 이제 `acknowledge()`나 다음 누름이 표식을 둘 다 지워요. 그리고 `open()`이 앞 거절된 호출의 상태를 저장하지 못해 던질 때 제 항목을 남기지 않아요(보내지 않은 호출을 TTL까지 지켜봤어요). 둘 다 무작위 모델이 찾았어요.
- **다른 망의 저장소로는 보내지 않아요(I48).** `callTx`·`open()`은 증명·일지 전에, 끊긴 호출을 다시 보내기 전에도 `privateStateProvider.checkNetwork?.()`를 불러요(vault에 있어요). 던지면 아무것도 보내지 않고 `NotSentError`(`cause`가 그 오류)예요. 이 메서드가 없는 저장소는 묻지 않아요.
- **시작 실패도 권고 하나예요.** `startCallGuard()`는 `StartError`를 던지고 `advice`가 있어요(`wallet-locked`·`device-secret-changed`·`storage-unavailable`·`start-failed` 등). 이 기기의 데이터를 다시는 열 수 없으면 `setAside()`도 있어요([START-DETAILS](START-DETAILS.md)).
- **시작 길에서 가져오는 오류 클래스** (`@proof-kit/call-guard/start`, `/start/node`): `StartError`, `NotSentError`(앱의 `balanceTx`가 "보내지 않았어요"라고 말할 때 던져요. `.`와 `./browser`의 것과 같은 클래스예요), `OldStoreError`(`join()`이 예전 저장소 때문에 멈춘 `error`. `names`, `sure`).
- **`retryAfterMs`가 짧아졌어요.** 다시 보낼 수 있는 새 호출은 TTL + 여유(TTL 10분이면 12분)가 아니라 길어야 30초 뒤에 다시 보라고 해요.
- **일지 비밀번호는 같은 글자면 어느 유니코드 꼴로 쳐도 열려요(NFC, NFD, 둘이 섞인 것).** NFC로 봉하고 길이도 NFC로 세요. 읽을 때는 친 그대로와 NFD도 시도해요(I590). 봉투의 판이나 `kdf`·`it`가 이 판과 다르면 틀린 비밀번호가 아니라 다른 판의 봉투라고 하고, 지우지 말라고 해요(I543).

### 0.1.1-rc3 고침(R5): 답하지 않는 지갑

[ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md)의 N1(지갑의 `submitTx`가 답하지 않으면 거래가 착지해도 `callTx`가 끝나지 않고 모든 탭이 `busy`)을 고쳤어요. 문장과 시험은 [docs/INVARIANTS.md](INVARIANTS.md) I49와 I14·I18·I35의 "R5" 줄이에요.

- **지갑이 답하지 않아도 끝나요(I49).** 넘긴 뒤 체인을 함께 봐서, 거래가 보이면 지갑의 답 없이 저장하고 돌아와요(이때 `submitted` 사건은 없을 수 있어요). 안 보이면 `waitMs` 뒤 `pending`, `reason: 'no-wallet-answer'`예요. 늦게 온 답은 아무것도 보내거나 저장하지 않아요.
- **기다리는 동안 비공개 상태의 잠금을 놓아요(I18).** 다른 탭의 `reconcile()`은 블록을 기다리는 호출을 `busy`가 아니라 `pending`으로 보고, 착지했으면 저장해요. 호출마다 따로 잡는 호출 잠금이 있어서 다른 탭의 새 누름은 여전히 바로 `PendingCallError`예요. 직접 만든 `hold`·`withLock`은 잡혀 있으면 기다리지 말고 바로 `null`·`BUSY`를 줘야 해요.
- **`earlier`.** 자리에 남은 앞 호출을 정리하고 간 호출은 그 결과를 `CallResult.earlier`(오류와 `open()`의 결과에도)에 실어요. `earlier.outcome`이 `stored`면 앞 호출과 이번 호출이 **둘 다** 들어간 것이에요. **`firstInput`(I640).** 거절됐던 앞 누름의 거래를 이어 보냈고 그 값이 이번 누름의 값과 다르면 결과에 `CallResult.firstInput: true`가 있어요. 들어간 것은 하나이고, 이번에 넣은 값은 보내지 않았어요. 이번 것을 보내지 않고 멈춘 오류에는 `settled.firstInput`이 있어요. 시작 길에서는 둘 다 `earlier.firstInput`과 문장으로 나와요. 인자를 견줄 수 없으면 아무 말도 하지 않아요.
- **`stopAfterLanded(earlier, { circuitId, sameRequest? })`(guard 옵션).** 앞 호출이 착지해 저장됐을 때 불려요. `true`를 주면 새 호출을 보내지 않고 `PendingCallError`(`settled`가 앞 호출)예요. 안 주면 보내요. 같은 요청인지는 `sameRequest`가 말해요(R7). 시작 길은 이것 대신 아래 `holdUntold`를 써요.
- **알리지 않은 거절은 `refused`가 아니에요(I35).** 다시 보낸 것의 거절과 호출이 끝난 뒤 온 거절은 `noResend`예요. 그 거래가 착지해도 사람이 원한 다음 동작을 `RefusedCallLandedError`로 막지 않아요.
- **block 1이 아직 없는 망에는 보내지 않아요(I14).** `NotSentError`예요.

### 0.1.1-rc3 고침(R7): 새로 고친 뒤의 같은 요청, 잠긴 지갑

문장과 시험은 [docs/INVARIANTS.md](INVARIANTS.md) I50·I47과 I13·I18·I35의 "R7" 줄이에요.

- **`holdUntold`(guard 옵션, 기본 켬, I50).** 사람 없이 같은 인자로 되풀이해 부르는 프로그램(봇, 주기 작업)만 `false`로 꺼요. 끊긴 호출이 들어갔는데 그 누름이 결과를 못 들었으면 항목이 표식으로 남아요(`reason: 'landed-untold'`, `journal: 'kept'`). **같은 요청**(회로와 인자)의 다음 `callTx`·`open({ args })`는 한 번 멈춰요: `PendingCallError`, `settled.reason`이 `'landed-untold'`, `wasNotSent` 참. 그다음은 보내요. 다른 요청은 멈추지 않아요. 요청이 안 들어갔으면(`dropped`) 바로 보내요.
- **"알렸다"는 둘뿐이에요.** 그 요청의 `callTx`가 결과를 돌려줬거나, 앱이 `guard.acknowledge(key, { id })`를 불렀을 때예요. `reconcile()`의 결과, `watch`의 `onChange`, 사건으로 나간 것은 치지 않아요: 사람이 봤는지 guard는 몰라요.
- **끈 guard도 말은 해요.** `earlier.sameRequest`가 앞 호출과 이번 호출이 같은 요청이었는지 알려요(`true`·`false`, 모르면 없음: 옛 항목, 비교할 수 없는 인자). `earlier.outcome === 'stored' && earlier.sameRequest`면 같은 일이 두 번 들어간 것이에요.
- **인자는 적지 않아요.** 일지에는 항목마다 새 난수로 만든 지문(`req`)만 있어요. 사건·오류·진단 묶음에는 지문도 없어요. 백업 파일에는 진행 중이던 호출의 지문만 봉인 안에 실려요(I144): 복구한 기기가 같은 요청만 멈추고 다른 요청은 보내려면 있어야 해요. 다만 일지를 열 수 있는 사람은 짐작한 인자를 맞춰 볼 수 있어요([docs/JOURNAL-FORMAT.md](JOURNAL-FORMAT.md) 2절).
- **잠긴 지갑이 거절해도 막히지 않아요(I47).** 다시 보낸 것이나 늦은 답이 거절이면 `pending`, `reason: 'hand-over-refused'`예요. 지갑을 열고 같은 요청을 다시 누르면 **같은 거래**를 이어 보내요(전에는 약 12분 막혔어요). 거절된 뒤에는 `reconcile()`·`watch()`가 스스로 다시 보내지 않아요(R10).
- **거절된 뒤 다른 요청을 누르면(R10).** 앞 요청의 바이트는 다시 나가지 않아요. 앞 요청은 보통의 거절된 호출(`refused`)이 되어 옆으로 옮겨지고, 이번 요청은 거절부터 30초(`refusedSettleMs`)를 지킨 뒤 가요. 결과의 `earlier`가 앞 요청이에요(`refused-until-ttl`, `sameRequest: false`). 이번 요청을 보내기 직전에 앞 요청이 체인에 보이면 보내지 않고 `RefusedCallLandedError`(`settled.sameRequest: false`)예요. 같은 요청인지 비교할 수 없으면(`req` 없는 옛 항목, `args` 없는 `open()`) 둘 다 보내지 않고 `PendingCallError`로 앞 요청이 정해질 때까지 기다려요.
- **진단 묶음(`support`)** 에 `origin`·`slot`·`passedBy`·`passedRefused`가 실려요. `req`는 안 실려요.

### 0.1.1-rc3 뒤에 더한 것(X2): 보내기 전에 그만두기, 회로가 돌려준 값, 비공개 상태 없는 호출

문장과 시험은 [docs/INVARIANTS.md](INVARIANTS.md) I54–I56이에요.

- **넘기기 전에 답이 없으면 말해요(I54).** 짓기·증명·균형 맞추기가 `stallMs`(guard 옵션, 기본 60초, 0이면 끔)를 넘기면 `onEvent`에 `{ kind: 'stalled', entry, stage, ms }`가 와요. `stage`는 `'building'`·`'proving'`·`'turn'`(다른 지갑 창을 기다림)·`'wallet'`·`'passed'`(지갑 창을 다른 요청이 가져감, I171)·`'checking'`이고, 그 뒤 단계가 바뀔 때마다 다시 와요. 끝나면 `{ kind: 'stall-over', entry, ms }`예요. **저절로 끊지 않아요:** 증명은 몇 분 걸릴 수 있고, 사람이 지갑 창을 보는 중일 수도 있어요.
- **`guard.cancel(key, { id })`(I54).** 아직 넘기지 않은 호출을 그만둬요. `{ cancelled: true, freed }`면 그 호출은 **보내지 않아요**, 증명이나 지갑의 답이 나중에 와도요. `callTx`는 `CallCancelledError`(`wasNotSent` 참)로 끝나요. `freed`가 참이면 바로 다시 눌러도 돼요. 거짓이면 그 호출을 돌리던 탭이 얼어 있는 것이라, 깨어나거나 닫힐 때까지 다음 호출은 `PendingCallError`예요.
- **그만둘 수 없으면 이유를 줘요.** `cancelled: false`의 `reason`: `'handed-over'`(이미 지갑에 넘김: 예전처럼 체인이 정해요), `'gone'`(그 호출은 이미 끝남), `'not-cancellable'`(`open()`이 돌리는 호출이라 그만둔다는 표시를 안 봄), `'busy'`(지금 막 정하는 중: 다시 불러 보세요). 그 호출을 돌리는 guard에서 부르면 일지가 답하지 않아도 그만둬요(I325). 다른 guard나 다른 탭에서는 일지가 답하지 않으면 던지고, 그때는 아무것도 정해지지 않은 거예요.
- 다른 탭의 호출도 같은 일지면 그만둘 수 있어요. 다른 계정의 것은 거부해요.
- **`guard.circuitResult(r)`(I55).** 끊긴 호출의 회로가 돌려준 값이에요. `r`은 이 guard가 준 결과(`reconcile()`·`watch`의 줄, `earlier`, 오류의 `settled`)이고 `outcome`이 `stored`일 때만 값이 있어요. `{ known: true, value }` 또는 `{ known: false, why, detail }`(`'not-stored'`·`'not-recorded'`·`'not-encodable'`). 부를 때마다 사본이에요. 결과 객체에는 붙어 있지 않아서, 그것을 로그·오류 보고에 통째로 넣어도 값은 안 나가요(베낀 객체로는 읽을 수 없어요). `holdUntold`를 켠 guard는 알릴 때까지 다시 열어도 주고, 끈 guard는 그 호출을 정리한 결과에서 한 번만 줘요.
- 값이 일지가 못 담는 것이어도 **호출은 그대로 가요.** 없다는 것과 까닭(자리와 종류, 열쇠 이름은 없음)만 적어요. 비공개 상태와 달리(I26) 결과값은 저장을 정하는 데 쓰이지 않기 때문이에요.
- `open({ result: { value } })`로 앱이 직접 보내는 호출의 값도 맡길 수 있어요.
- **비공개 상태가 없는 호출(I56).** `callTx`·`open()`·`wrap(deployed)`에서 `privateStateId`를 빼면 돼요. 비공개 상태 저장소는 읽지도 쓰지도 않아요. 자리는 요청마다(계정·계약·회로·인자) 하나라서, **다른 요청은 서로 기다리지 않고 나란히 가요.** 끊긴 같은 요청을 다시 누르면 `privateStateId`가 있을 때와 같아요: 아직 모르면 `PendingCallError`, 들어갔는데 아무도 못 들었으면 `holdUntold`를 켠 guard가 한 번 멈추고 알려요(I50). 알고 나서 한 번 더 누르면 가요.
- 다시 열면 `reconcile()`·`pending()`·`watch()`가 일지에서 찾아요. 줄의 `privateStateId`는 `''`예요. 안 들어간 것은 기한 뒤 지워지고, 들어간 것은 `stored`로 지워지며, 못 들은 표시는 `acknowledge()`나 같은 요청의 다음 누름까지 남아요.
- `resolve(key, 'store')`는 저장할 것이 없어서 거부해요. 정할 것이 남는 건 일부만 반영된 거래뿐이고 `'drop'`으로 끝내요.
- 회로가 비공개 상태를 만들었는데 `privateStateId`가 없으면 보내지 않고 `PrivateStateIdMissingError`(`wasNotSent` 참)예요. 보냈으면 그 상태를 잃어요.
- 직접 만든 `JournalStore`는 `tag?(text): Promise<string>`(64자리 16진수, 다시 열어도 같음, 비밀 열쇠로 만듦)을 주면 요청마다 자리가 생겨요. 없으면 회로마다 하나예요. 딸려 오는 일지 셋에는 있어요.
- 시작 길: `cg.join({ contractAddress, compiledContract })`처럼 `privateStateId`를 빼요. `joinAsNew()`를 부를 필요가 없어요.

### doctor

```sh
CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer <url>]
```

일지를 항목마다 한 줄로 보여 주고 아무것도 바꾸지 않아요. 저장·버림은 DApp의 `reconcile()`이 해요(비공개 상태 저장소는 DApp만 열 수 있음).

## 결과 9종

`reconcile()` 결과의 `outcome`과 `CallNotStoredError.outcome`이 내는 값이에요(`unreadable`은 `reconcile()`에서만, `busy`는 `reconcile()`과 드물게 `callTx`(제출 뒤 프로세스 간 잠금을 빼앗김, I34)에서 나와요). "최종 사용자 문구"는 예시이고, "꼭 필요한 화면"은 빠지면 사용자가 상태를 잃거나 헷갈리는 것이에요. 결과의 `detail`(예: `landed in block 1; saved`, `never handed to the node`)과 오류 메시지는 개발자용 영어 문장이고 바뀔 수 있어요. 최종 사용자 화면에는 그대로 보이지 말고 `outcome` 값으로 고른 문구를 보여요(`detail`은 기록·지원용).

| 결과 | 뜻 | 일지 | DApp이 할 일 | 최종 사용자 문구(예) | 꼭 필요한 화면 |
|---|---|---|---|---|---|
| `stored` | 거래가 완전히 성공(SucceedEntirely)했고 새 비공개 상태를 저장함(또는 이미 저장돼 있음) | 지움(`journal`이 `kept`·`unknown`이면 다음 `reconcile()`이 정리) | 없음 | "반영됐어요." | 완료 표시 |
| `dropped` | 노드에 넘기기 전에 끊겼거나, 체인 시간이 TTL + 여유(기본 120초)를 넘었는데 거래가 없거나 완전히 실패함. 이 거래는 이제 체인에 들어갈 수 없어요. 비공개 상태는 그대로 | 지움 | 필요하면 새로 호출 | "이번 요청은 반영되지 않았어요. 다시 해 주세요." | 다시 하기 버튼. 이번 거래는 들어갈 수 없음이 확인돼서 새 요청을 권해도 돼요. 다만 잔액 맞추기까지 하고 보내기 전에 끊긴 경우 지갑이 그 코인(DUST)을 잠시 묶어 둘 수 있어요(testkit 지갑에서 봄, Lace는 미확인). 바로 다시 했는데 지갑이 잔액 부족이라고 하면 "앞서 보내다 만 요청이 수수료를 잠시 잡고 있어요. 조금 뒤에 다시 하거나 지갑을 다시 열어 주세요"로 안내해요 |
| `pending` | 인덱서가 "없음"이라고 답했지만 아직 TTL + 여유 전 | 남김 | `retryAfterMs` 뒤 `reconcile()` | "보낸 요청을 확인하고 있어요. 몇 분 걸릴 수 있어요." | 진행 중 표시. 같은 상태를 쓰는 버튼 잠금(누르면 `callTx`가 한 번 더 정리해 보고, 아직이면 `PendingCallError`). 확인은 자동으로(`watch()`) |
| `offline` | 체인에 물을 수 없었음(답 없음), 또는 기기 저장소·일지 읽기가 실패함, 또는 `scopeNow`가 던짐 | 남김(`journal: 'kept'`) | 연결이 돌아오면 `reconcile()` | "연결이 끊겨 확인하지 못했어요. 연결되면 다시 확인해요." | 오프라인 표시. 같은 상태를 쓰는 버튼 잠금. 새 요청을 권하지 않음 |
| `undecidable` | 일부만 성공(FailFallible) | 남김 | **기본 권고: 그대로 두고 운영자에게 알려요.** 계약의 공개 상태에서 이 호출의 효과를 확인한 뒤에만 `resolve(key, action, { id, storedHash })`로 결정 | "요청의 일부만 반영됐어요. 확인이 필요해요." | 같은 상태 잠금 + 운영자·개발자가 `resolve()`로 정하는 경로. 최종 사용자에게 자동 선택을 맡기지 않음. call-guard는 거래 전체 상태만 보므로, `store`는 계약 공개 상태에서 이 호출의 효과를 확인한 뒤에만, 효과가 없음을 확인했으면 `drop`, 모르면 그대로 둠(위 `resolve` 설명) |
| `conflict` | 착지했지만 그 사이 저장된 비공개 상태가 바뀜(또는 저장된 상태에 값 범위 밖의 값이 있어 비교할 수 없음, I26) | 남김 | **기본 권고: 백업을 내보낸 뒤 `resolve(key, 'store', seen)`**(체인이 착지를 증명한 상태를 저장). `reason`이 `double-landing`이면 고르지 말고 그대로 두고 운영자에게 알려요. 자동으로 덮어쓰지 않아요 | "다른 곳에서 바뀐 내용과 겹쳐요. 어느 쪽을 남길지 정해야 해요." | 고르는 화면. 결과의 `entry.id`와 `storedHash`를 확인창에 쥐고 있다가 `resolve`에 넘겨요. `StaleDecisionError`면 `reconcile()`을 다시 하고 화면을 다시 그려요. `store`는 그 사이 바뀐 저장 상태를, `drop`은 체인에 들어간 이번 호출의 새 상태를 영구히 버려요. 그래서 `drop`은 `{ allowLanded: true }`를 줄 때만 받아요(I32 다: 저장값에 이 호출이 이미 들어 있음을 확인했거나 잃어도 될 때). 앱이 둘을 합칠 수 있으면 `{ set }`. 앱을 올린 뒤의 `conflict`는 아래 "앱을 올릴 때" |
| `busy` | 다른 탭·프로세스가 이 비공개 상태를 짓거나 정리하는 중, 또는 이 guard 자신의 호출이 아직 도는 중(그 호출이 정리해요), 또는 이 프로세스가 프로세스 간 잠금을 빼앗김(I34: 더 쓰지 않음). 다른 탭의 호출이 블록을 기다리는 동안은 `busy`가 아니라 `pending`이에요(R5, I49) | 남김(`journal`이 `unknown`일 수 있음: 다른 쪽이 정리 중) | 나중에 다시 | "다른 창에서 진행 중이에요." | 잠시 뒤 자동으로 다시 `reconcile()` |
| `unreadable` | 일지 항목을 복호화할 수 없음(비밀번호 틀림, 파일 손상) | 남김 | **기본 권고: 지우지 말고 비밀번호를 다시 받아 `reconcile()`.** 되살릴 길이 없음을 확인했을 때만 `discard()` | "복구 기록을 열 수 없어요. 비밀번호를 확인해 주세요." | 비밀번호 다시 입력. `discard()` 전에는 **영구 손실 경고** 확인창: "지우면 이 요청의 새 비공개 상태가 영구히 사라지고 되돌릴 수 없어요" |
| `foreign` | 다른 망(제네시스가 다름, 또는 같은 제네시스로 다시 만든 망: 1번 블록이 다르거나 항목의 TTL+여유 뒤에 생김, I14)에서 만든 항목, 다른 계정(`scope`)의 항목, `scope` 없이 적힌 옛 항목(`scope` 있는 guard에게, I29), 또는 지금 계정이 이 guard의 계정이 아님(`scopeNow`, I28). 그대로 두고 보여 줘요 | 남김 | **기본 권고: 지우지 말고, 항목을 만든 망·계정으로 바꿔 `reconcile()`**(그쪽에서 저절로 정리돼요). 그럴 수 없을 때만: 다른 망이면 그 망이 없어졌을 때 확인 뒤 `discard(key, { id })`, 다른 계정이면 그 계정의 guard로 정리, 옛 항목이면 "계정 이전 절차" | "다른 네트워크나 다른 계정에서 남은 기록이에요." | 망·계정을 잘못 고르지 않았는지 확인. `discard()` 전에 같은 **영구 손실 경고** |

손상된 항목을 지우는 `discard(key, { id, force: true, reason })`도 같은 영구 손실 경고를 거쳐요. 사람이 `reason`을 적고 고르는 손실이에요.

`reconcile()`의 `[]`는 지금 열린 항목이 없다는 뜻일 뿐, 방금 한 작업이 됐다는 증거가 아니에요. 됐는지는 그 호출의 결과(`stored`)나 계약의 공개 상태로 확인해요.

판정 원칙: 체인이 증명할 때만 지우고, 시작 때와 다른 저장 상태는 덮어쓰지 않고, 체인에 못 물으면 판정하지 않아요. 일지는 증명 전에 바뀔 비공개 상태를 AES-256-GCM으로 암호화해 적고, 노드에 보내기 **직전에** 거래 번호와 TTL을 적어요.

## 같은 요청을 두 번 보내면 두 번 쌓이는 계약

앞 호출의 결과를 **들은 뒤** 같은 인자로 또 부른 `callTx`는 새 작업이에요. 막지 않아요. 결과를 **못 들은** 같은 요청은 한 번 멈추고 알려요(`holdUntold`, 기본 켬, I50, 위 R7). `holdUntold: false`면 보내고 `earlier.sameRequest`로 말해요. 앞 호출이 끝난 뒤(`stored`·`dropped`) 같은 요청을 또 보내면, 누적형 계약(잔액 더하기, 카운터, 같은 사람의 여러 표를 받는 계약)에서는 두 번 반영돼요.

- 새 요청을 권해도 되는 것은 `wasNotSent(e)`가 참일 때와 결과가 `dropped`일 때뿐이에요(지갑 거절 `wasRefused(e)`는 같은 guard로 다시 할 때만). 예외는 `RefusedCallLandedError`예요: `wasNotSent`가 참이어도 앞 거래가 이미 들어갔으니, 또 보내면 두 번 반영돼요.
- `CallNotStoredError`(`pending`·`offline`·`busy` 등)나 넘겼는지 모르는 오류 뒤에는 새 요청을 권하지 말고 `reconcile()`만 다시 해요. 앞 거래가 아직 들어갈 수 있어요.
- 응답을 잃은 뒤 "같은 작업"임을 알아보는 것은 같은 기기, 같은 일지, 같은 인자일 때만이에요(`holdUntold`). 다른 기기, 지운 저장소, 누를 때마다 새로 만드는 인자(임의 수, 시각)까지 막아야 하면 call-guard 밖에서 풀어야 해요. 앱이 작업 식별자와 결과를 따로 보관하거나, 계약이 같은 작업을 두 번 받지 않게(일회용 값, 순번) 만들어요.
- 모델 시험은 이 규칙대로만 다시 요청하는 모의 사용자로 이것을 봐요: N번 의도하면 체인 반영 N = 기기 합계 N, 남은 일지 0(`P-intent`, 1000명). 규칙을 모르고 "됐다"는 답을 들을 때까지 같은 버튼만 누르는 사용자도 `holdUntold`면 N번 원해서 N번 들어가요(`P-press`, 1000명; 결과를 돌려주는 몇 ms 사이에 죽은 경우는 따로 셈). 사람 사용자로는 재지 않았어요.

## 앱을 올릴 때

**시작 길을 쓰면 `join(spec, { version, migrate })`가 이것을 다 해요**([자세히](START-DETAILS.md#상태의-모양이-바뀐-새-판-version-migrate)). 아래는 `createCallGuard`를 직접 쓰는 앱의 순서예요.

새 판의 앱이 비공개 상태의 모양(형식)을 바꾸면, 옛 판이 남긴 일지 항목의 후보는 옛 모양이에요(I36). 순서를 지켜요.

1. 새 판이 시작하면 먼저 `reconcile()`해요. 옛 판이 남긴 후보는 옛 모양 저장소에 한 번 들어가요.
2. `pending()`이 비었는지 확인해요.
3. 비었으면 저장값을 새 모양으로 옮겨요(이전).
4. 안 비었으면(`pending`·`offline`·`conflict` 등) 이전을 미뤄요. 다음 시작 때 1부터 다시 해요.

함께 지킬 것:

- **비공개 상태 안에 형식 번호 칸을 둬요**(예: `{ v: 2, … }`). 그러면 순서를 틀려 먼저 이전했더라도 옛 후보는 `conflict`가 돼요(쓰기 0, 삭제 0). 사람이 **`resolve(key, 'store', seen)`으로 풀고, 시작 함수가 다시 이전하게 둬요**(1부터 다시). 옛 후보는 옛 모양에 그 호출이 반영된 값이라, 저장한 뒤 이전하면 새 모양 값에 그 호출이 들어가요.
- **`resolve(key, 'drop', seen)`은 쓰지 않아요.** 옛 판이 제출 직후 저장 전에 끊긴 항목(미저장)이면, 먼저 이전한 값은 그 호출의 **시작값**이라 `drop`은 착지한 호출 한 번을 잃어요(올림 시험표 A16-U3b: 5000이어야 할 값이 4000, 체인에는 있음). 이 판부터 착지한 호출의 `drop`은 `{ allowLanded: true }` 없이는 거부해요(I32 다). 저장한 뒤 지우기 전에 끊긴 항목이면 이전한 값에 이미 그 호출이 있어 `drop` + `allowLanded`도 맞지만(A16-S3b), call-guard는 둘을 가리지 못하고 `store` + 다시 이전은 둘 다에서 맞아요(A16-U3a·S3a).
- **올릴 때 일지 저장소 이름·비밀번호·`privateStateId`를 바꾸지 않아요.** 바꾸면 옛 일지가 숨어서, 옛 판이 남긴 착지한 호출을 아무도 정리하지 못해요.
- **여러 프로세스가 한 폴더를 쓰면 시작 길을 쓰세요.** 운영 체제의 잠금이라 프로세스가 오래 멈춰도 안 깨져요(I222). `FileJournalStore`를 직접 쓸 때 Linux에서는 살아 있는 주인의 잠금을 깨지 않지만(I263), macOS와 Windows에서는 30분 멈추면 깨요. 호출 도중에 컨테이너를 다시 띄우면 앞 실행의 잠금은 30분 뒤에 풀려요(I544: 이름이 같은 다른 컨테이너일 수도 있어서, 죽었다고 하지 않아요). 폴더를 여러 컴퓨터가 함께 쓰는 것은 어느 길에서도 지원하지 않아요([LIMITS](LIMITS.md) 16).
- 한계: 형식 번호가 없고, 순서도 틀리고, 이전 뒤 바이트가 같은 값이면 call-guard는 구별하지 못해요. 옛 단위의 후보가 저장돼요(unit "I36 …"이 이 틈을 재현으로 남겨요).

## 계정 이전 절차

`scope` 없이 쓰던 앱이 `scope`를 주기 시작할 때, 또는 계정별 저장소로 옮길 때의 순서예요. `scope` 없이 적힌 옛 항목은 `scope` 있는 guard가 건드리지 않아요(`foreign`, I29). 옛 항목의 `prevHash`는 옛 위치 저장값 기준이라, 옛 위치에서 정리해야 해요.

1. **구판과 신판을 동시에 돌리지 않아요.** 다른 탭·프로세스에서 구판이 같은 일지를 쓰고 있지 않게 해요.
2. 옛 항목을 만든 계정에서, **옛 위치의 비공개 상태 저장소로 `scope` 없는 guard**(옛 설정 그대로)를 만들어 `reconcile()`해요.
3. `pending()`이 비었는지 확인해요. 들어간 요청의 소식(`landed-untold`)은 사람에게 보이고 `acknowledge()`해야 비워져요. 그 밖에 안 비었으면 결과대로 처리하고(`pending`이면 기다림, `conflict`면 `resolve`) 2를 다시 해요.
4. **확인할 수 없거나 읽기가 실패하면(`unreadable`, `offline`, 읽기 오류) 원본 일지와 저장소를 그대로 두고 중단해요.** 지우거나 옮기지 않아요.
5. 비공개 상태를 새 위치(계정별 저장소)로 옮겼으면, **새 위치에서 읽어 옛 값과 같은지 확인한 뒤에** 전환해요.
6. 그다음부터 `scope`를 주고 계속 줘요. 계정이 바뀌면 providers와 guard를 새로 만들어요(위 `connect()`).

**마지막 수단(번호 절차 밖):** 옛 항목을 만든 계정이 영영 없어졌을 때만 `discard(key, { id, force: true, reason, allowOtherScope: true })`를 써요. 이것도 다른 망 항목이나 체인으로 영영 정할 수 없는 손상된 항목만 지워요. 멀쩡한 항목은 거부해요(그 항목은 2의 방법으로만 정리돼요). 지우면 항목의 새 비공개 상태가 영구히 사라져요.

## 공식 도구와의 경계

| 공식 쪽 | 하는 일 | call-guard와의 관계 |
|---|---|---|
| midnight-js #807 (Durable Transactions) | 오류 없는 끊김 복구를 SDK에 넣자는 제안. 2026-12-20 확인: 열림, 연결된 PR 없음, 최신 릴리스(v6.0.0) 노트에도 없음 | call-guard는 #807이 다루는 문제의 한 구현. #807이 병합되면 공식 기능을 쓰세요 |
| midnight-js #1690·#1807 수정 | 오류가 **났을 때** 상태·서명 키를 돌려줌 | 겹치지 않음. call-guard는 오류조차 나지 않는 끊김(탭 닫기, 프로세스 종료, 연결 끊김) 뒤를 맡음 |
| Passport SDK | 백업, 기기 이동, 복구 흐름 | 본체는 손대지 않음. 옆 도구 portable은 Level 비공개 상태의 백업 파일만 다루고, 기기 이동·복구 흐름은 Passport 몫 |
| midnight-js 안내서(`docs/guides/submitting-transactions-and-handling-failure.md`) | 실패 처리를 안내해요. 새로고침·재시작·충돌 뒤 복구는 언급이 없어요(2026-12-20 확인, `docs/outbound/807-check.md`) | 그 빈칸을 부품으로 채운 것 |

**공식이 흡수하면 그걸 쓰세요.**
