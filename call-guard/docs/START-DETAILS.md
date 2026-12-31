# 시작 길: 자세한 것과 모든 한계

> English: [START-DETAILS.en.md](START-DETAILS.en.md) · 먼저 읽을 것: [START.md](START.md)

START.md의 코드를 붙인 뒤 찾아보는 문서예요. 처음부터 다 읽지 않아도 돼요.

- [결과의 칸](#결과의-칸) · [코드 목록](#advicecode) · [대신 정한 것](#시작-길이-대신-정한-것)
- [이미 있는 화면에 붙일 때](#이미-있는-화면에-붙일-때): 지갑 연결, React, 요청이 끝난 뒤, 지우기, 암호 화면
- [계약 배포](#계약-배포) · [백업과 복구](#백업과-복구) · [지키는 것](#지키는-것) · [지키지 않는 것](#지키지-않는-것) · [시험](#시험)

## 결과의 칸

- `providers`는 DApp이 이미 만드는 midnight-js providers 그대로예요(`walletProvider`, `midnightProvider`, `proofProvider`, `zkConfigProvider`, `publicDataProvider`, `config`). `privateStateProvider`는 call-guard의 저장소(vault)로 바뀌어요. 배포는 `cg.deploy`([계약 배포](#계약-배포)), 그 밖의 다른 일에는 `cg.providers`를 써요. 공식 Level 저장소에 있는 `invalidateEncryptionCache()`는 `cg.providers.privateStateProvider`에 없어요. 부르면 `TypeError`가 나요. 로그아웃할 때 부르던 앱은 그 줄을 빼세요.
- `INDEXER_GRAPHQL_URL`은 `indexerPublicDataProvider`에 주는 http 주소(인덱서 GraphQL v4)예요.
- `show`, `backupNotice`, `showCode`, `saveFile`, `freshPrivateState`, `sendButton`, `cancelButton`은 앱 코드예요.
- 결과는 둘 중 하나예요. `ok: true`면 끝. `ok: false`면 `advice`가 꼭 하나 있어요.
  - `advice.kind === 'show'`: 사람에게 보일 문장 하나(`advice.text`).
  - `advice.kind === 'auto'`: 앱이 묻지 않고 해도 되는 일(`advice.run()`: 체인을 다시 봄). 시작 길이 켠 감시(`watch`)가 이미 같은 일을 하니 안 불러도 돼요. `text`는 그동안 보일 문장이에요. **`join()`의 결과가 이것이면 앱이 몇 초마다 `join()`을 다시 불러야 해요**(연결이 없거나, 이 기기의 배포를 아직 확인하고 있음. I630). START의 `attached`가 그 코드예요. 아래 예시들처럼 `join`을 감싼 함수를 만들었으면 그 함수를 다시 부르세요.
  - `sendAgain`: 같은 요청을 다시 보내도 되는지. 아무것도 안 보냈거나(`not-sent`. 앞서 거절된 **다른** 요청이 뒤늦게 들어가서 이번 것을 보내지 않은 때도 이것이에요) 체인이 "이제 못 들어간다"를 보였을 때(`did-not-land`), 지갑이나 노드가 거절했을 때(`wallet-refused`, `node-refused`), 단계가 남았을 때(`steps-left`), 다시 눌러도 **같은 거래**가 나가는 때(확인 중인 결제, 다른 기기에서 이어받은 요청)에 참이에요. 보내지 않았어도 사람이 먼저 읽어야 하거나(`backup-gap`) 앱이나 지갑의 허락을 고쳐야 하면(`app-config`, `app-bug`, `wallet-permission`) 거짓이에요. `wallet-refused`의 참은 **이 시작 길의 `callTx`로 다시 보낼 때만** 맞아요. 같은 일지를 쓰는 같은 guard가 보내기 전에 거절된 요청을 먼저 체인에 묻고, 들어갔으면 보내지 않아요(`refused-landed`). `already-done`은 거짓이에요: 이미 반영됐으니 앱이 스스로 다시 보내면 안 돼요. 하지만 사람이 하나 더 원할 수 있으니 버튼은 켜 둬요(START.md 코드의 `sendButton.disabled` 줄).
  - `advice.first`(있을 때만): 다시 보내기 전에 먼저 있어야 하는 일이에요(`backup`, `takeOver`, `wallet`, `space`, `person`). 사람은 문장을 읽고 하면 되고, 스스로 다시 부르는 프로그램은 이것이 있으면 멈춰야 해요([다시 부르는 코드](START-NODE.md#다시-부르는-코드), I297).
  - `status`(실패 때): `not-sent`, `refused`(지갑이 거절함), `already-done`(앞 요청이 이미 반영돼 있었고 아무도 그 말을 못 들었음: 끊긴 **같은 요청**, 또는 지갑이 거절됐다던 것. 이번 것은 안 보냄. `refused-landed`면 앞의 것은 이 요청이거나, 인자를 견줄 수 없는 요청이에요. "이번 것이 됐어요"가 아니라 "이미 됐어요"라고 하세요. 분명히 **다른** 요청이었으면 같은 코드에 `not-sent`이고, 다시 누르면 돼요), `waiting`, `did-not-land`, `needs-person`, `stopped`, `unknown`.
  - `earlier`(있을 때만): 이번 누름이 같은 비공개 상태에서 아직 열려 있던 **앞 요청**을 만났고, 그것이 어떻게 됐는지(`Recovery` 하나). `ok: true`이고 `earlier.advice.code === 'saved'`면 앞 요청과 이번 요청이 **둘 다** 들어간 것이에요(이 길에서는 서로 다른 요청일 때만 그래요. 같은 요청이면 이번 것을 한 번 멈춰요). 앞 요청을 지갑이 거절했었다면 `earlier.advice.code === 'wallet-refused'`이고, 앞 요청은 다시 보내지 않아요. 앞 요청이 들어가서 이번 것이 멈췄으면 `advice.text`가 그 요청을 누른 시각을 말하고, `earlier`가 그 요청의 줄이에요(I875). START.md의 코드가 이미 보여 줘요.
- **시작을 못 하면** `startCallGuard`가 `StartError`를 던져요. 이때도 `advice`가 하나 있어요: `wallet-locked`(지갑이 잠겼거나 연결 안 됨), `device-secret-changed`(기기 비밀이 바뀌어 저장된 것을 못 엶), `storage-unavailable`(이 창에 저장할 수 없음), `store-other-network`, `network-down`, `app-config`, `app-outdated`(네트워크가 이 앱의 부품이 모르는 새 판으로 바뀜), `unreadable`(저장된 기록이 깨져 읽을 수 없음), 그 밖은 `start-failed`. 아무것도 보내거나 지우지 않았고, 원래 오류는 `cause`에 있어요. 옵션을 잘못 준 것(`name`·`indexerUri`가 없음 등)은 개발자 몫이라 보통 `Error`예요.
- **이 기기의 데이터를 다시는 열 수 없을 때**는 `StartError`에 `setAside()`가 있어요(I245). 네 가지예요: 데이터를 여는 열쇠가 바뀜, 저장된 기록이 둘째 사본까지 깨짐, 네트워크가 같은 이름으로 새로 만들어짐(다시 만든 데브넷·테스트넷), 0.2.0보다 앞선 call-guard의 데이터만 있음(`unreadable`, I331). START의 `show(문장, e.setAside)`처럼 문장 옆 "확인"에 이으면 돼요. 누르면 예전 데이터는 그대로 두고 이름이 다른 저장소로 새로 시작하고(페이지를 다시 열어요), 사람은 백업으로 복구해요. 스스로는 절대 하지 않아요: `indexerUri`가 잠깐 틀렸다고 사람이 처음부터 시작하면 안 되니까요. 예전 네트워크로 돌아오면 같은 자리에서 예전 데이터로 돌아가는 "확인"이 나와요. 일지의 기록 하나만 깨졌으면 시작은 되고, 그 줄과 막힌 요청에 같은 일을 하는 `acknowledge`가 있어요. `StartEnvironment`로 저장소를 직접 준 앱에는 없어요.

### `advice.code`

`advice.code`로 갈라도 돼요. 요청·붙기·시작: `saved`, `deployed`(끊겼던 배포가 끝남. 주소는 문장과 `contractAddress`에 있음), `done-elsewhere`([`once()`](#once-어느-기기에서든-한-번)를 쓴 요청이 이미 끝나 있음. 이 기기에서 했을 수도, 다른 기기에서 했을 수도 있음), `not-sent`, `contract-refused`(회로의 `assert`가 막음: 보내지 않았고, 그대로 다시 눌러도 같아서 `sendAgain`이 거짓), `previous-done`(먼저 눌러 둔 다른 탭의 요청이 끝남: 이제 눌러도 됨), `did-not-land`, `steps-left`([`steps()`](#이어지는-여러-단계-steps)로 하던 일이 도중까지 됨. 다시 누르면 이어 함), `checking`, `offline`, `previous-call-open`, `not-sent-yet`(아직 아무것도 보내지 않았고 오래 걸림. `onChange`로 와요)·`cancelled`(사람이 그만둬서 보내지 않음)·`cancel-too-late`(그만두기 전에 이미 지갑에 넘김), `landed-but-changed`, `partly-landed`, `other-account`, `other-network`, `unreadable`, `app-bug`, `app-outdated`(네트워크가 이 앱의 부품이 모르는 새 판으로 바뀜: 앱을 올려야 하고, 사람은 새로 고쳐 봐요. 보내기 전이면 보내지 않은 것이에요. 또는 이 페이지가 옛 판이에요: [번호가 더 높은 판](#상태의-모양이-바뀐-새-판-version-migrate)이 이 기기의 데이터를 바꿨거나 백업을 만들었어요. 보내지 않았고, 새로 고치면 돼요), `recipient-key-missing`([받는 사람의 키](#다른-사람에게-비공개-코인-보내기)가 없어서 보내지 않음), `stopped`, `unknown`, `state-missing`, `state-mismatch`(저장된 상태가 체인과 안 맞음), `store-other-network`(저장된 것이 다른 네트워크의 것: 전에 쓰던 네트워크로 바꿈), `wrong-contract`(그 주소에 계약이 없거나 앱과 안 맞음), `app-config`, `signing-keys-off`, `changed-elsewhere`(다른 탭이 방금 바꿈), `network-down`, `wallet-locked`(지갑이 잠김), `wallet-disconnected`(지갑 연결이 끊겨 보내지 않음), `wallet-permission`(지갑이 이 사이트를 허용하지 않음: 허용하기 전에는 다시 눌러도 같아서 `sendAgain`이 거짓), `device-secret-changed`, `storage-unavailable`, `start-failed`, `join-failed`(그 밖의 연결 실패), 그리고 거절 다섯: `wallet-refused`(지갑이 승인하지 않음. `status`가 `not-sent`면 보내지 않은 것이 확실하고, `refused`면 늦게 들어갈 수 있음. 앞서 누른 요청을 이어 보내다 지갑이 잠겨 있던 때도 이것이고, 지갑을 열고 **같은 요청**을 다시 누르면 **같은 거래**를 이어 보내요), `node-refused`(네트워크가 받지 않음. 그사이 다른 사람이 같은 계약의 값을 먼저 바꾼 때가 보통이에요. 다시 누르면 앞 요청이 들어갔는지 먼저 묻고 새 거래로 보내요), `refused-landed`(거절됐다던 요청이 결국 들어가 저장함, 다시 보내지 않음), `refused-gone`(옆으로 옮긴 거절된 요청이 끝내 안 들어감), `double-landing`(거절된 요청과 그 뒤 요청이 둘 다 들어갔을 수 있음, 사람 몫).

자동 백업: `auto-backup-off`는 `stopKeepingBackup()`의 결과이고(`setUpBackup({ with: 'window' })`에서 창이 다시 누르라고 한 때도), `auto-backup-unavailable`은 이 브라우저에 폴더를 고르는 창이 없다는 말이에요. `auto-backup-paused`(허락이 다시 필요함)·`auto-backup-lost`(폴더가 없어졌거나 열 수 없음)는 `onBackup`으로도 와요. 보내지 못한 까닭: `not-enough-funds`(DUST나 토큰이 모자람), `storage-full`(기기에 공간이 없음). 둘 다 보내기 전에 멈춘 것이면 문장이 그렇게 말해요.

관리 서명 키 바꾸기([`replaceAuthority()`](#관리-서명-키-바꾸기)): `authority-replaced`(바뀜), `authority-checking`(보냈고 아직 모름), `authority-refused`(거절됨), `authority-not-replaced`(안 바뀜), `authority-elsewhere`(계약이 받는 키가 이 기기에 없음), `authority-shared`(관리하는 키가 하나가 아니라서 안 함).

백업과 복구: `backup-missing`(아직 만든 파일이 없음)·`backup-stale`(마지막 파일에 지금 데이터가 다 없음)·`restore-unfinished`(복구가 도중에 끊김. 같은 파일로 한 번 더) 셋은 `onBackup`으로 와요. `backup-made`·`backup-partial`(일부는 못 담음)·`backup-failed`는 `makeBackup()`, `restored`·`backup-same`·`backup-older`·`backup-parted`·`backup-unreadable`·`backup-code-typo`·`backup-code-other`·`backup-other-account`·`backup-other-network`는 `restoreBackup()`의 결과예요(뜻은 아래 [복구 결과](#복구-결과)). 두 함수는 `previous-call-open`, `refused-landed`, `state-missing`, `store-other-network`, `unreadable`, `other-network`, `network-down`, `app-config`도 써요. 이때는 문장이 백업·복구에 맞게 달라요.

백업 먼저(`backup: 'first'`, 기본): `backup-first`(준비가 안 됐거나 먼저 쓰지 못해서 보내지 않음)는 요청·배포·서명 키 바꾸기의 결과로 와요. 그 결과에는 `onBackupNeeded`를 한 번 더 부르는 `setUp()`이 있어요. **문장이 둘 와요:** 결과의 것과, 바로 뒤에 `onBackupNeeded`의 것. 뒤의 것을 백업 버튼과 함께 남기세요. 지금 할 일을 말해요. 결과의 것은 자리를 따로 안 줘도 돼요. 저장소나 고른 폴더에 백업할 때는 요청이 늘 백업에 담긴 뒤에 나가요. 파일을 손으로 받을 때는 배포, 결제, 이어지는 단계, 서명 키 바꾸기만 그래요. 보통 호출은 첫 호출도 누르기 전의 파일로 나가요: 새 파일을 받기 전에 기기를 잃으면 그 호출이 바꾼 것을 잃어요(`strict: true`면 호출마다 파일을 기다려요). 앱이 `strict: false`를 적었으면 저장소와 고른 폴더에서도 첫 요청 뒤의 것이 먼저 나갈 수 있어요(I248). `backup-gap`은 그렇게 앞서간 요청이 빠져 있을 수 있는 백업으로 복구한 뒤 첫 요청의 결과예요: 보내지 않았고, 백업을 언제 만들었는지 말해요. 백업 폴더에 읽을 수 없는 파일이 있을 때도 한 번 와요(I293). 사람이 문장을 읽고 다시 누르면 나가요(I273). `sendAgain`은 거짓이에요. `backup-ready`·`backup-store-unreachable`·`backup-code-unconfirmed`(코드를 되묻는 창을 닫음)는 `setUpBackup()`, `backup-code-wrong`은 `confirmCode()`, `backup-not-found`는 `restoreBackup(null, 코드)`, `backup-forgotten`은 `forgetBackup()`, `backup-without`은 `continueWithout()`의 결과예요. `onBackup`으로는 `backup-behind`(마지막 변경이 아직 백업에 없음)·`backup-without`이 와요. 다른 기기가 이어 쓰고 있으면 `changed-elsewhere`예요. 이 기기는 그것을 적어 두고, 사람이 백업 버튼이나 `takeOver()`를 누를 때까지 보내지 않아요. 올려 둔 백업이 저장소에서 없어졌으면 `backup-missing`(알림)과 `backup-first`(요청)가 와요: 그동안 다른 기기가 이어 썼는지 알 수 없어서, 백업 버튼을 한 번 눌러야 이어 가요([두 기기](BACKUP-STORE.md#기기가-둘일-때)).

- **`backup: 'remind'`로 쓰다가 기본값으로 바꾼 앱:** 파일을 만들었거나 자동 백업을 켰던 사람도 다음 요청이 한 번 멈춰요. 백업 버튼을 눌러 코드를 적었는지 확인하면 이어져요. 이미 보낸 요청을 확인하고 이어 가는 일은 막지 않아요.
- **넘기기 전의 쓰기:** 요청마다 백업 자리의 답을 기다리고, 못 쓰면 보내지 않아요. 기다리는 시간은 답 하나에 10초(`fileMs`)까지예요. 요청 하나가 보통 두 번 물어요(읽기, 쓰기). 그래서 답마다 8초 걸리는 저장소면 요청 하나가 16초쯤, 단계 두 개면 32초쯤 걸려요. 아무 답도 없으면 10초에 멈춰요. 앱이 `strict: false`를 적었으면 계약의 첫 백업, 배포, 결제, 단계, 새 서명 키만 그렇고, 나머지는 길어도 4초 기다렸다 나가요.

  어느 요청이 저를 담은 백업을 기다리는지(I600, 비공개 데이터가 있는 계약도 없는 계약도 같아요):

| 요청 | 저장소·고른 폴더·`backupDir` | 거기에 `strict: false` | 손으로 받는 파일 | 거기에 `strict: true` |
|---|---|---|---|---|
| 호출, `batch` | 기다려요 | 안 기다려요 | 안 기다려요 | 기다려요 |
| 배포, 키 교체, 결제, 단계(`steps`) | 기다려요 | 기다려요 | 기다려요 | 기다려요 |

  저장소와 폴더에서는 계약의 첫 호출도 `strict`와 상관없이 기다려요.

`not-sent-yet`인 `Recovery`에는 `cancel()`이 있어요: 버튼에 달면 돼요. 던지지 않아요. 그만두면 그 요청의 누름이 `cancelled`(`sendAgain: true`)로 끝나고, 이미 넘긴 뒤면 `onChange`가 `cancel-too-late`를 말해요.

소식은 누른 순서대로 와요: 오래된 것부터, 새것이 마지막이에요. 문장 끝에 누른 시각이 붙고(다른 날이면 날짜도), `pressedAt`에 그 시각(ISO)이 있어요. 배포의 소식에는 시각 대신 주소가 있어요.

`Recovery`에는 guard의 이유(`reason`)도 실려요. 아무도 결과를 못 들은 착지(`reason`이 `landed-untold`: 끊긴 요청이 들어감, 또는 `refused-landed`)의 `Recovery`에는 `acknowledge()`가 있어요: 그 문장을 **사람이 본 것이 확실할 때**(알림을 닫음 등) 불러요. `onChange` 안에서 바로 부르지는 마세요. 안 불러도 안전해요: 같은 요청의 다음 누름이 `already-done`으로 한 번 멈추고, 열 때마다 `cg.recovered`에 다시 와요. START.md의 코드는 이것을 "확인" 버튼에 달아요.

**안 들어갔다는 소식(`did-not-land`)**에도 `cg.recovered`와 `onChange`의 줄이면 `acknowledge()`가 있어요. "확인"을 누르거나 그 자리의 나중 요청이 성공할 때까지 열 때마다 다시 와요(I145). 누름의 결과와 `earlier`로 온 `did-not-land`에는 없어요: 사람이 그 자리에서 들어요. `acknowledge()`가 없는 다른 줄(`wallet-refused`, `refused-gone`, `steps-left`, 안 나간 결제 등)은 한 번만 말하거나, 그런 동안 저절로 다시 와요. 다음 문장이 대신해도 되지만 **같이 온 다른 줄이 대신하면 안 돼요**: `rs`에 여럿이면 아래로 늘어놓으세요.

이 기기가 스스로 못 끝내는 요청(`landed-but-changed`: 그사이 앱이 데이터를 바꿈, `double-landing`: 거절됐다던 것까지 둘 다 들어감, `partly-landed`: 일부만 들어감)에도 `acknowledge()`가 있어요(I244). 줄에도, 그것을 만난 누름의 결과(`r.acknowledge`)에도 있어요. 뜻은 **"이 기기의 데이터로 계속하기"** 예요. 누르면 체인에 다시 묻고, 여전히 그런 요청일 때만 끝내요. 이 기기의 데이터는 건드리지 않고, 그 요청이 만든 데이터는 vault에 따로 둬요(값마다 넷까지, 백업에는 안 들어가요). 그 뒤 계약이 요청을 막으면(`contract-refused`) 그 결과에 `acknowledge`가 있어요: 누르면 따로 둔 데이터로 바꾸고 지금 것을 따로 둬요. 또 막히면 다시 바꿀 수 있어요. 앱을 운영하는 팀이 있으면 팀에 먼저 묻는 편이 나아요: 두 데이터를 합치는 것은 앱만 할 수 있어요.

#### 회로가 돌려준 값

회로가 값을 돌려주면(영수증 번호, 순번 등) 보통은 `r.result.result`로 받아요. **누름이 끝나기 전에 끊겼으면** 그 값은 저장된 요청의 `Recovery.result`에 있어요: `cg.recovered`, `onChange`, `earlier`, 그리고 `already-done`으로 멈춘 누름의 `r.earlier.result`. `bigint`·바이트·겹친 객체가 그대로 돌아오고, 사람에게 알릴 때(`acknowledge()` 또는 그 누름)까지 남아요.

- 줄 수 없으면 `resultMissing`이 이유를 말해요: `'not-recorded'`(돌려준 값을 적지 않은 기록: `cg.guard.open()`으로 앱이 스스로 돌린 요청), `'not-encodable'`(클래스 객체처럼 일지가 그대로 못 담는 값). 그래도 요청은 나가고 저장돼요.
- **비공개 데이터예요.** 일지와 백업 파일에 암호화해서만 있고, 문장·오류·진단 파일에는 없어요. `result`는 열거되지 않는 칸이라 줄을 통째로 로그에 남기거나 `{ ...r }`로 베끼면 따라가지 않아요: 그 줄에서 바로 읽으세요.

문장은 `navigator.language`가 `ko`로 시작하면 한국어, 아니면 영어예요(`lang`으로 바꿀 수 있음).

## 시작 길이 대신 정한 것

| 정한 것 | 값 |
|---|---|
| 비공개 상태 저장소 | vault(공식 Level 저장소를 감쌈), 탭 사이 Web Locks, 서명 키도 같이 보관(`signingKeys: 'include'`) |
| 비밀번호 | 기기 비밀(`deviceSecret`): 이 기기의 IndexedDB에 평문으로 둬요. 묻지 않아요 |
| 일지 | IndexedDB(`<name>-call-guard@<망>-journal`), 같은 기기 비밀로 암호화 |
| 계정 | `walletProvider.getCoinPublicKey()` = 저장소 계정 = 일지 `scope`. 요청마다 세 번(누를 때, 지갑 창 앞, 넘기기 직전) 지갑에 지금 계정을 다시 물어요(I199) |
| 붙을 때(N1) | `join()`은 저장된 상태를 열기만 해요. 없으면 `state-missing`(이 기기에 다른 지갑 계정의 것이 있으면 그렇게 말해요: I610), **아무것도 쓰지 않아요**(새 비밀을 만들지 않음). 새로 만드는 길은 `joinAsNew()` 하나예요 |
| TTL | `providers.config.ttlSeconds`가 없으면 600초. 앱이 정한 값은 그대로 둬요. 끝을 모르는 요청이 다음 요청을 막는 시간은 이 값 + 2분이에요: 600이면 약 12분, 3600이면 약 1시간. 이 문서의 "12분"은 600일 때예요 |
| 시작할 때 | 끊긴 요청을 한 번 정리(`cg.recovered`)하고, 감시를 켜요(`cg.stop()`으로 끔. 스스로 끝나는 프로그램은 `await cg.stop()` 뒤에 끝내요, `onChange`를 주면 바뀔 때마다 `Recovery[]`를 줘요. 결과가 정해지지 않은 채 끝난 누름(`checking`·`unknown` 등) 뒤에는 정해졌을 때 불려요. `cg.recovered`를 읽었으면 같은 말을 `onChange`로 되풀이하지 않아요). 저장 공간을 지워지지 않게 한 번 요청해요(`navigator.storage.persist()`, 브라우저가 거절할 수 있음) |
| 계약 주소 | 대문자, 앞의 `0x`, 앞뒤 빈칸은 같은 주소로 봐요. 돌려주는 주소는 소문자예요(I730). `join()`·`joinAsNew()`는 그 주소에 계약이 있는지 먼저 물어요(`publicDataProvider.queryContractState`). 없으면 30초까지 다시 묻고(방금 배포한 계약) `wrong-contract`. 인덱서가 답하지 않으면 10초 뒤, 시작할 때 이미 답이 없었으면 2초 뒤 `network-down`이에요(I301). `join()`이면 `auto`라서 앱이 다시 부르고, `joinAsNew()`면 아무것도 저장하지 않았으니 사람이 다시 눌러요(I630). midnight-js는 없는 주소를 끝없이 기다려요 |
| 증명이나 지갑의 균형 맞추기가 답하지 않을 때(보내기 전) | 1분(`stallMs`)이 지나면 `onChange`가 `not-sent-yet`과 `cancel()`을 줘요. 끝날 때까지 매번 들어 있어요. 저절로 끊지 않아요. 그만두기와 지갑에 넘기기는 일지에서 하나만 이겨요([INVARIANTS](INVARIANTS.md) I54): 그만둔 요청은 답이 늦게 와도 보내지 않고, 이미 넘긴 요청은 그만둘 수 없어요 |
| 비공개 상태가 없는 계약 | `join()`에서 `privateStateId`를 빼요. `joinAsNew()`는 필요 없어요. 다른 요청끼리는 서로 기다리지 않아요. 결과를 못 들은 같은 요청은 아래처럼 한 번 멈추고 말해요. 끝나지 않은 요청은 백업에도 들어가서, 복구한 기기도 같은 요청을 한 번 멈춰요([INVARIANTS](INVARIANTS.md) I56, I200) |
| 지갑이 답하지 않을 때(넘긴 뒤) | 체인을 함께 봐요. 거래가 보이면 지갑의 답 없이 저장하고 끝나요. 안 보이면 2분(`waitMs`) 뒤 `checking`(`sendAgain: false`)으로 끝나고 문장이 지갑을 확인해 달라고 해요. 그 뒤는 감시가 이어서 확인해요. 보통은 새로 고칠 필요가 없어요(예외 하나: [LIMITS](LIMITS.md) 39) |
| 결과를 못 들은 요청을 또 눌렀을 때(새로 고친 뒤에도) | **같은 요청**(회로와 인자가 같음)이 이미 들어갔는데 그 누름이 결과를 못 돌려받았으면, 다음 누름을 한 번 멈추고 말해요(`already-done`, "앞서 누른 요청이 이미 반영됐어요 …"). 한 번 더 누르면 보내요. 아직 안 들어갔으면 새로 보내지 않고 앞 거래의 결과를 기다려요(`checking`·`previous-call-open`). 다른 요청(회로나 인자가 다름)은 이 때문에 멈추지 않아요(결과에 `earlier`). "들었다"로 치는 것은 둘뿐이에요: 그 요청의 `callTx`가 결과를 돌려줬거나, 앱이 `acknowledge()`를 불렀을 때. `cg.recovered`와 `onChange`로 넘긴 것은 치지 않아요(사람이 봤는지 알 수 없어서요. 다른 탭의 소식도 같아요: "확인"을 안 누르고 같은 것을 누르면 한 번 더 멈출 수 있어요). **화면에 나온 결과도 못 들은 것이 될 수 있어요:** 들었다는 기록은 결과를 돌려주고 0.1초 뒤부터 적어요. 그 전에 적으면, 화면에 나오기 전에 죽은 페이지의 결과를 아무도 못 듣기 때문이에요. 그래서 결과가 나오고 약 0.3초 안에 브라우저를 닫으면(다른 요청이 저장하는 중이면 더 길어요) 다음에 열 때 그 소식이 다시 오고, 같은 요청은 한 번 멈춰요. 잃거나 두 번 들어가지는 않아요 |
| 지갑이 거절한 뒤(늦은 거절과 잠긴 지갑 포함) | **같은 요청**을 다시 누르면 앞 거래를 그대로 이어 보내요. 같은 거래는 한 번만 들어가니 기다리지 않아요(I170). **`patchState`가 앞 누름과 다른 값을 넣으면 인자가 같아도 새 거래예요:** 거절부터 30초를 지킨 뒤 보내고, 거절된 것이 그보다 늦게 들어가면 둘 다 들어가요(`double-landing`으로 말해요). `requestId`를 주면 앞 거래를 이어 보내서 하나만 들어가고, 들어가는 것은 앞 누름의 값이에요. 승인 창에서 거절한 것은 아직 아무것도 넘기지 않은 때라 새 거래로 바로 가요. **다른 요청**을 누르면 앞 것은 다시 보내지 않고, 거절부터 30초를 지킨 뒤 이번 것이 가요(`earlier`가 앞 것을 말해요). 누르지 않으면 시작 길이 스스로 다시 보내지 않아요. 같은 요청인지 비교할 수 없으면(인자에 일지가 담지 못하는 값이 든 요청) 둘 다 보내지 않고 약 12분까지 기다려요 |
| 네트워크(노드)가 거절한 뒤 | 같은 요청이든 다른 요청이든 앞 거래는 다시 보내지 않아요. 거절부터 30초 동안 앞 거래가 들어갔는지 묻고, 안 보이면 새 거래로 보내요. 지갑이 노드의 번호를 넘기지 않으면(Lace) 노드에 직접 물어요(I253). 노드도 답하지 않으면 거절인지 알 수 없어서, 앞 거래의 유효 시간이 끝날 때까지(약 12분) 기다려요 |
| 사람이 정할 결과 | `conflict`·`undecidable`은 문장 하나와 `acknowledge()`(이 기기의 데이터로 계속하기, I244)를 줘요. `foreign`·`unreadable`은 문장 하나예요. 스스로는 아무것도 덮어쓰거나 지우지 않아요 |
| 백업 파일 | `.cgbackup` 파일 하나([형식](BACKUP-FORMAT.md)). 안쪽은 공식 내보내기 형식 그대로이고, 복구 코드로 봉인해요(PBKDF2-SHA256 600,000회, AES-256-GCM). 어디로도 올리지 않아요. 이름은 `<name>-네 글자-연-월-일-시분.cgbackup`이에요(네 글자는 아래 [복구 코드](#복구-코드)) |
| 복구 코드 | 기기와 지갑 계정마다 하나, 처음 파일을 만들 때 뽑아요. 이 기기의 저장소에 암호화해 두고 파일마다 같은 코드를 써요. 기기 비밀에서 만들지 않아요 |
| 복구 | 새것이거나 갈라진 데이터는 덮어쓰지 않아요. 결과마다 권고 하나. 고를 것은 없어요 |
| 백업 알림 | `onBackup`. 호출을 기다리게 하지 않고 옆에서 봐요. 저장은 됐지만 전원이 끊기면 잃을 수 있을 때(`storage-full`, `storage-unavailable`)도 여기로 와요(I208). 새 파일이 필요한 까닭이 바뀔 때만 다시 불러요 |

## 여러 호출을 한 거래로

같은 계약의 호출 여럿을 거래 하나로 보내면 수수료와 승인이 한 번이에요. call-guard에는 요청 하나예요: 전부 되거나 전부 안 돼요.

```ts
const r = await contract.batch([
  { circuit: 'approve', args: [to] },
  { circuit: 'pay', args: [to, amount] },
]);
if (r.ok) show(r.result.result);   // 회로마다 돌려준 값, 순서대로
```

- **순서대로 반영돼요.** midnight-js 6.0.0의 `withContractScopedTransaction`은 호출 순서를 무작위로 섞어서, 뒤 호출이 앞 호출의 값을 읽으면 노드가 거절하기도 해요(midnight-js#1772). `batch()`는 증명하기 전에 순서를 바로잡아요.
- 인자는 미리 다 줘야 해요. 앞 호출이 돌려준 값을 뒤 호출의 인자로 쓸 수 없어요.
- 같은 요청은 회로와 인자가 순서까지 같은 묶음이에요. `batch()`로 보낸 것과 `callTx`로 하나씩 보낸 것은 서로 다른 요청이에요.
- 글자는 유니코드 꼴(NFC·NFD)이 달라도 같은 요청이고, 회로에는 준 그대로 가요(I540). `paymentId`와 `steps()`의 이름, `cg.deploy()`의 인자·첫 비공개 상태·`kind`도 그래요(I572). `privateStateId`는 준 글자 그대로의 이름이니, 사람이 친 글자를 넣는다면 `.normalize('NFC')`를 먼저 부르세요. 글자로 만든 바이트(예: 비밀번호의 해시인 `Bytes<32>`)는 우리가 볼 수 없으니, 바이트로 만들기 전에 `.normalize('NFC')`를 하세요.
- 따로 실패할 수 있는 호출(`kernel.checkpoint()`가 있거나 일이 많은 회로)이 들어 있으면 보내지 않아요(`app-bug`). 하나씩 보내세요.
- `once()`를 쓰는 회로는 넣을 수 없어요.
- `withContractScopedTransaction`을 직접 부르면 보호가 없어요.

## 지갑 창은 한 번에 하나, 보내기 전 점검

**지갑 창(I171).** Lace 2.5.3은 승인 창 둘을 함께 받으면 **앞 창에 영영 답하지 않아요**(devnet, 12번 중 12번). 그래서 이 사이트의 모든 탭은 지갑에 한 번에 하나만 물어요. 켤 것은 없어요.

- 기다리는 요청은 0.7초 뒤부터 `onChange`에 `not-sent-yet`과 `cancel()`로 와요: "지갑 창이 하나 열려 있어요. 그것을 끝내면 이어서 물어요."
- 지갑이 답하지 않는 요청은 2분 뒤 차례를 넘겨요. 그 요청은 계속 답을 기다리고, 다른 요청이 창을 가져가면 `onChange`의 문장이 그만두고 다시 누르라고 바뀌어요. 탭이 닫히면 바로 넘어가요.
- **유효 시간(I192).** 거래는 만든 때부터 10분(`ttlSeconds`)만 쓸 수 있어요. 증명이나 기다림이 길어 1분도 안 남았으면 지갑에 묻지 않고 `not-sent`로 끝나요. 다시 누르면 새로 만들어요.
- 키 교체, `cg.providers`로 직접 부른 `deployContract()`, 참여한 계약의 `contract.deployed`로 하는 검증 키 갈기도 같은 줄에 서요(I651). call-guard를 거치지 않는 요청(이체 등)은 서지 않아요.

**보내기 전 점검(I173).** 연결된 지갑을 주면 증명하기 전에 물어요. 증명은 몇 초에서 몇 분이 걸려요.

```ts
// Lace는 페이지를 열 때마다 다른 이름(UUID)으로 들어와요. 예전 이름은 mnLace예요
const lace = window.midnight.mnLace ?? Object.values(window.midnight).find((w) => w.rdns === 'io.lace.wallet');
const wallet = await lace.connect('preview');
const cg = await startCallGuard({ ...options, wallet });
```

| 지갑의 답 | `advice.code` |
|---|---|
| 연결이 끊김(`getConnectionStatus()`) | `wallet-disconnected` |
| 이 페이지를 잊음(브라우저가 Lace의 뒷일꾼을 다시 시작한 뒤) | 저절로 한 번 다시 연결하고 이어 가요(I252). 계정이 둘 이상이면 Lace가 어느 계정인지 물어요. 다른 계정을 고르면 `other-account`, 연결이 안 되면 `wallet-disconnected` |
| 잠김(`Rejected`이고 까닭이 잠겼다고 함. Lace 2.5.3은 창 없이 바로 이렇게 답해요) | `wallet-locked` |
| 앱과 다른 네트워크 | `other-network` |
| DUST가 0이고 늘어날 것도 없음(`getDustBalance()`의 `balance`와 `cap`이 둘 다 0) | `not-enough-funds` |
| 인덱서에 못 닿음 | `network-down` |

- 모두 `status: 'not-sent'`, `sendAgain: true`예요. 증명도, 지갑 창도, 일지 기록도 없어요.
- **확실할 때만 막아요.** 답이 없거나 오류면 그대로 보내요. 길어야 0.5초 기다려요.
- **DUST 0은 아주 막지는 않아요.** 새로 만들거나 복구한 지갑은 맞추는 동안 0이라고 답할 수도 있어요. 30초 뒤에 다시 누르면 보내 보고 지갑이 정해요. 그렇게 나간 거래가 노드까지 가면 이 페이지는 그 0을 더 믿지 않아요.
- 증명 서버는 미리 묻지 않아요. 못 닿으면 지갑 창이 뜨기 전에 `network-down`이 증명 서버라고 말해요.
- 수수료를 다른 사람이 내면 `wallet`을 통째로 주지 마세요. 이 지갑의 DUST는 그때 상관이 없어요. 계정을 묻는 것만 주면 돼요([이렇게](#수수료를-내는-쪽이-요청마다-다를-때)).
- **지갑에 미리 허락을 받는 앱(`hintUsage`)이면** call-guard가 스스로 부르는 것도 넣으세요: `getShieldedAddresses`(누를 때마다 지금 계정), `getConnectionStatus`, `getDustBalance`, `getConfiguration`(노드가 거절했을 때), 그리고 `transfer()`를 쓰면 `makeTransfer`와 `submitTransaction`. `getShieldedAddresses`를 허락받지 못하면 요청이 `wallet-permission`으로 멈춰요. 메서드마다 허락을 받는 실제 지갑으로는 안 돌려 봤어요.
- 앞 요청이 아직 열려 있으면 점검하지 않아요. 그 누름은 앞 결과를 듣거나 같은 거래를 이어 보내는 것이라 DUST가 새로 필요하지 않아요.

## 이어지는 여러 단계: `steps`

경매 정산처럼 호출 여러 개가 순서대로 이어지는 일이에요. 하나씩 `callTx`로 부르고 끊긴 뒤 처음부터 다시 누르면, 첫 호출을 계약이 막아서 영영 못 끝내거나 막지 않는 계약에서는 두 번 들어가요. `steps`는 끝난 단계를 적어 두고 다음 단계부터 이어요.

```ts
const r = await contract.steps(`settle:${auctionId}`, {
  reveal: (c) => c.callTx.reveal(auctionId),
  item: (c) => c.callTx.claimItem(auctionId),
  money: (c) => c.callTx.claimProceeds(auctionId),
});
if (r.ok) show(r.results.map((x) => x.result)); else show(r.advice.text);   // r.step: 멈춘 단계
```

- **이름.** 이 일 하나의 이름이에요. 같은 일이면 누를 때마다 같은 이름을, 다른 일이면 다른 이름을 주세요. 
- **단계의 이름.** `reveal`, `item`처럼 단계마다 앱이 이름을 붙여요. 무엇이 끝났는지를 자리가 아니라 이 이름으로 적어요. 그래서 앱의 새 판이 아직 안 한 단계를 더하거나 빼거나 순서를 바꿔도 이어서 해요. 끝난 단계는 이름과 순서를 그대로 두세요. 끝난 단계의 자리에 다른 이름이 오면 `app-bug`이고 아무것도 부르지 않아요. 목록이 끝난 단계보다 짧고 이름이 차례대로 같으면 다 끝난 것이라 `ok`이고 역시 아무것도 부르지 않아요. `r.error.done`에 끝난 단계의 이름이 있어요. 이름은 같은데 하는 일이 달라진 것은 알 수 없으니, 하는 일이 바뀌면 이름도 바꾸세요. 숫자만으로 된 이름과 배열은 받지 않아요.
- **단계 하나는 호출 하나예요.** `c.callTx`, `c.callTxWith()`, `c.batch()` 가운데 하나를 부르고 그 답을 돌려주세요. 끝난 단계의 함수는 다시 부르지 않아요. 그래서 끝난 단계에 이번에는 다른 값을 넣었는지 알 수 없어요. 값이 바뀌면 다른 일인 경우에는 `steps`의 이름에 값을 넣으세요. 앞 단계의 결과가 필요하면 `r.results`가 아니라 체인이나 비공개 데이터에서 읽으세요.
- **계약이 둘이면 계약마다 `steps` 하나씩이에요.** 단계의 함수는 받은 `c`로만 부르세요. 단계 안에서 다른 계약을 부르거나 배포·이체·키 교체를 하면 보내기 전에 `app-bug`로 멈춰요(I345). 토큰 계약에서 발행하고 게임 계약에 들어가는 일은 아래처럼 해요. 같은 버튼을 다시 누르면 끝난 쪽은 저장된 결과를 주고, 남은 쪽만 해요. 앞 계약의 일만 끝나고 닫혔으면 다시 열 때 남은 쪽을 말해 주지 않으니, 시작한 일의 번호를 앱이 비공개 상태나 화면에 남겨 두세요.

```ts
// recipe: two-contracts
const play = async (n) => {
  const m = await token.steps(`play ${n}: mint`, { mint: (c) => c.callTx.mint(n) }); if (!m.ok) return m;
  return game.steps(`play ${n}: join`, { join: (c) => c.callTx.join(n) });
};
```

- **저절로 가지 않아요.** 다시 열면 `steps-left`("3단계 가운데 1단계까지 됐어요")가 `cg.recovered`와 `onChange`에 `steps: { name, done, of }`와 함께 와요. 같은 버튼을 누르면 이어 해요.
- **멈춘 단계.** 그 호출의 문장과 `sendAgain`을 그대로 줘요. 아직 들어갈 수 있는 호출이 있으면 다시 부르지 않고 기다려요. 누를 때마다 인자가 달라져도(새 솔트) 그래요. 지갑이 거절한 단계를 다시 누르면, 그 거래가 체인에 나타날 시간(거절된 때부터 30초)이 지난 뒤에 새로 보내요. 그사이에 증명은 해 두어요. 기록할 공간이 없으면 부르지 않아요.
- **백업.** 어디까지 했는지가 백업에 실려서 다른 기기에서도 이어 해요. 파일을 만든 뒤에 한 단계는 그 파일이 몰라요. 일 하나가 백업의 데이터 하나로 세어져요(파일 하나에 만 개까지).
- **없어도 되는 때.** 어느 단계까지 됐는지가 계약에 보이면, 부르기 전에 원장을 읽어 끝난 단계를 건너뛰는 것으로도 돼요.
- **확인한 것.** 단계 셋, 끊는 곳 아홉 군데예요. 하나씩 부르고 처음부터 다시 누르면 순서를 지키는 계약에서는 9번 모두 끝나지 않았고, 막지 않는 계약에서는 9번 모두 두 번 들어갔어요. `steps`는 두 계약 모두 한 번 더 눌러 끝났고 두 번 들어간 것이 없어요(`test/logs/steps-probe.txt`, 가짜 체인). 로컬 devnet에서도 아홉 군데를 3번 넘게, 28번 끊었어요. 28번 모두 한 번 더 눌러 끝났고 체인의 횟수가 정확히 셋 늘었어요(`test/logs/move-devnet.txt`).

## 앱이 지갑을 직접 가질 때: 안 보낸 거래의 코인 풀기

지갑은 잔액을 맞출 때 코인과 DUST를 잡아 둬요. 그 뒤에 사람이 그만두거나 call-guard가 보내기를 멈추면, 그 거래는 다시 나가지 않는데도 코인은 묶여 있어요. 서버나 앱 안의 지갑처럼 **지갑 SDK를 직접 쓰는 앱**은 한 줄로 풀 수 있어요.

```ts
await startCallGuard({ ...options, releaseUnsent: async (tx) => wallet.revertTransaction(await toWallet(tx)) });
```

`toWallet`은 앱의 `submitTx`가 `wallet.submitTransaction`에 넘기기 전에 하는 변환과 같은 것이에요. **midnight-js의 거래를 그대로 넘기면 지갑 SDK는 오류 없이 아무것도 하지 않아요**(devnet에서 확인). 한 번 취소해 보고 코인이 풀리는지 꼭 확인하세요.

확실히 안 보낸 거래에만 불러요(I120). 넘긴 거래에는 답이 무엇이든 부르지 않아요. 이 함수가 던져도 요청의 결과는 그대로예요. Lace 같은 연결형 지갑에는 이런 호출이 없으니 빼세요. 잔액을 맞춘 뒤 보내기 전에 앱이 꺼진 때도 풀지 못해요.

## 다른 사람에게 비공개 코인 보내기

회로가 다른 사람에게 비공개(차폐) 코인을 보내면, midnight-js는 인자에 든 코인 공개 키 말고 그 사람의 **암호화 공개 키**도 필요해요. 없으면 보내지 않고 `recipient-key-missing`이에요. `callTx` 대신 `callTxWith(옵션)`으로 넘겨요. 지키는 것은 `callTx`와 똑같아요.

```ts
const keys = new Map([[coinPublicKey, encryptionPublicKey]]);   // 받는 사람이 준 두 키(16진수나 지갑이 보여 주는 꼴)
const r = await contract.callTxWith({ additionalCoinEncPublicKeyMappings: keys }).pay(to, amount);
```

- 이 키는 "같은 요청"을 볼 때 치지 않아요. 회로와 인자가 같으면 같은 보내기예요: 키만 바꿔 다시 눌러도 두 번 보내지 않아요.
- 키가 그 사람의 것이 맞는지는 아무도 확인하지 못해요. **남의 키를 주면 받는 사람이 그 코인을 찾지 못해요.** 두 키는 주소 하나에서 같이 꺼내세요.

## 계약 배포

`cg.deploy({ compiledContract, privateStateId?, initialPrivateState?, kind?, args?, signingKey?, circuitIds?, additionalCoinEncPublicKeyMappings? })`. 옵션은 `deployContract`의 것과 같고, `signingKey`를 안 주면 새로 뽑아요. 비공개 상태가 없는 계약이면 `privateStateId`와 `initialPrivateState`를 **둘 다** 빼고 `kind`에 계약 종류의 짧은 이름을 줘요(비밀이 아닌 이름. 주소와 서명 키는 똑같이 지켜요). 던지지 않아요.

| 결과의 칸 | 뜻 |
|---|---|
| `ok: true` | 계약이 체인에 있고 서명 키와 첫 비공개 데이터가 이 기기에 저장됨. `contractAddress`와 `contract`(`join()`이 주는 것과 같음)가 있음 |
| `ok: false`의 `status`, `advice`, `sendAgain`, `error` | 호출과 같아요. `sendAgain: true`는 이 기기의 `cg.deploy`로 다시 할 때만 맞아요 |
| `ok: false`의 `contractAddress` | **체인이 그 계약을 보여 줬을 때만** 있어요. `already-done`이면 앞서 누른 배포의 주소이고 이번 것은 보내지 않았어요. 또는 이번 배포는 끝났는데 연결만 못 한 거예요. 다시 배포하지 말고 `join()`해요 |

**끊긴 뒤.** 다시 열면 `cg.recovered`(또는 뒤에 `onChange`)의 `Recovery`에 `deployment: { contractAddress, privateStateId?, kind?, onChain }`이 있어요. `onChain`이 참일 때만 그 주소를 쓰세요. 거짓이면 아직 없는 계약이에요.

| `advice.code` | 언제 | 이 기기에 남는 것 |
|---|---|---|
| `deployed` | 계약이 체인에 있음 | 첫 비공개 데이터와 서명 키. 그 주소로 `join()`하면 바로 씀 |
| `did-not-land` | 이 기기에서 보내기 전에 끊겼거나, 유효 시간이 지나도록 안 들어감 | 없음 |
| `checking`, `previous-call-open` | 아직 모름. 새 배포는 보내지 않음 | 암호화한 배포 기록 |
| `wallet-refused` | 지갑이 거절함. 다시 누르면 앞 배포가 들어갔는지 먼저 묻고(거절부터 30초), 안 들어갔으면 **같은 계약**을 이어 감 | 암호화한 배포 기록(유효 시간 + 2분까지) |
| `refused-landed`, `refused-gone` | 호출과 같음 | 들어갔으면 데이터와 키, 아니면 없음 |
| `landed-but-changed` | 들어갔는데 그 주소에 **다른** 키나 데이터가 이미 있음 | 있던 것은 그대로, 배포할 때의 것은 배포 기록에 그대로 |

- **적는 순서.** 거래를 만들면 주소를 알 수 있어요. 증명하기 전에 주소·서명 키·첫 비공개 데이터를, 넘기기 전에 거래 번호·유효 시간·보낼 바이트를 배포 기록(IndexedDB `<name>-call-guard@<망>-deploys`, 일지와 같은 암호화)에 적어요. 적지 못하면 보내지 않아요. 저장소(vault)에는 계약이 체인에 보인 뒤에만 넣고, 비어 있을 때만 넣어요. 순서는 첫 데이터, 그다음 서명 키예요.
- **한 번에 하나.** `privateStateId`마다, 탭을 통틀어 하나씩만 배포해요. 다른 `privateStateId`의 배포는 막지 않아요. 비공개 상태가 없는 계약은 `kind`마다예요. **서로 다른 종류의 계약에 같은 `privateStateId`를 주면** 앞 배포가 다른 종류여도 멈추고, `already-done`의 주소가 그 다른 계약의 것이에요. 결과를 못 들은 배포가 들어가 있으면 다음 누름을 한 번 멈추고(`already-done`과 주소), 또 누르면 하나 더 배포해요. 멈춘 그 누름이 이미 말한 것이라 따로 할 일은 없어요. `cg.recovered`나 `onChange`의 줄로 먼저 온 것은 사람이 확인하면 그 줄의 `acknowledge()`를 불러요: 그러면 다음 누름은 멈추지 않아요. 결과의 `d.acknowledge`는 `landed-but-changed`처럼 사람이 정할 때만 있어요.
- **거절된 배포를 또 누르면 같은 계약이에요(I73).** 첫 비공개 데이터·인자·코드가 그대로면 앞 배포의 주소·서명 키·첫 데이터를 새 거래에 실어요. 원장은 한 주소를 한 번만 만드니, 거절됐다던 거래가 아무리 늦게 들어가도 계약은 하나예요. 둘 다 들어가면 진 거래의 수수료는 나가요. 이런 것이 달라졌거나(누를 때마다 새로 만드는 값 포함) 다른 `signingKey`를 주면 새 계약이에요. 생성자가 누를 때마다 다른 값을 쓰거나 코인을 만드는 계약도 그래요.
- **`join()`.** 아직 확인 중인 배포의 주소로 부르면 그 배포부터 체인에 물어요. midnight-js가 없는 서명 키를 틀린 키로 채워 넣는 것을 막아요.
- **백업.** 가던 배포(주소·서명 키·첫 데이터)와 "들어갔는데 못 들었다"는 표시가 파일에 들어가요. 만드는 중이라 못 담으면 `backup-partial`로 말해요. 복구한 기기는 체인에 물어 같은 규칙으로 끝내요.
- **다시 눌러야 나가는 배포(I470).** 복구한 기기에 실려 왔거나 지갑이 다시 넘긴 것을 거절한 배포는, 인자·첫 비공개 데이터·`signingKey`·`version`까지 같은 `deploy()`를 누를 때만 나가요. 다르면 `previous-call-open`이고 아무것도 나가지 않아요. 누를 때마다 새로 만드는 값이 있으면 같은 것으로 알아보지 못하니, 앞의 배포가 정해질 때까지(약 12분) 기다려야 해요.
- `cg.guard.pending()`에는 배포가 없어요. 진단은 `cg.deployGuard`(배포한 적 없으면 `undefined`)에 따로 있어요. 키와 데이터는 결과·오류·문장·진단에 나오지 않아요.

## 관리 서명 키 바꾸기

`cg.replaceAuthority({ contractAddress, compiledContract, signingKey? })`. 계약의 관리 서명 키(회로의 검증 키를 갈거나 관리 권한을 넘길 때 쓰는 키)를 새 키로 바꿔요. `signingKey`를 안 주면 새로 뽑아요. 던지지 않아요(옵션이 틀린 때만 던져요).

**왜 있나.** midnight-js 6.0.0의 `contractMaintenanceTx.replaceAuthority`는 교체가 체인에 들어간 것을 **본 뒤에야** 새 키를 저장해요. 그 사이에 탭이 닫히면 계약은 새 키만 받는데 그 키를 가진 사람이 없어요. 되돌릴 방법이 없어요.

- **적는 순서.** 새 키를 이 계약의 비공개 데이터로(암호화해서) 저장한 뒤에 거래를 넘겨요. 저장하지 못하면 보내지 않아요. 예전 키는 체인이 새 키를 보여 줄 때까지 그대로 있어요.
- **끊긴 뒤.** 다시 열면 체인을 보고 끝내요. `cg.recovered`(또는 뒤에 `onChange`)의 `Recovery`에 `authority: { contractAddress }`가 있어요. 아직 모르는 동안은 `cg.recover()`에도 `authority-checking`으로 나와요.
- **다시 눌러도 한 번이에요.** 체인은 정해진 번째의 교체만 받고, 아직 모르는 동안 다시 누르면 **같은 새 키**를 보내요. 어느 거래가 들어가도 그 키는 이 기기에 있어요. `signingKey`를 누를 때마다 새로 만들어 줘도 같아요: 앞의 교체가 들어갔는데 아무도 못 들었으면, 그 누름은 보내지 않고 `ok: false`, `status: 'already-done'`, `authority-replaced`로 답해요. 이번에 준 키는 안 쓰였다는 뜻이에요. 그 키로 꼭 바꾸려면 한 번 더 눌러요.
- **"바뀌지 않았어요"라고 말한 뒤.** 유효 시간이 지나도 체인에 없으면 `authority-not-replaced`를 한 번 말해요. 새 키는 지우지 않아요: 요금을 내는 쪽이 시간을 늘려서 보냈으면 뒤늦게 들어갈 수 있어요. 그러면 다음에 열 때나 누를 때 `authority-replaced`라고 하고 그 키를 써요. 새 키는 계약의 관리 횟수가 올라간 것을 본 뒤에 지워요(I531).
- **백업.** 가던 새 키도 파일에 들어가고, 복구한 기기가 이어서 끝내요.
- **이미 갖고 있는 키.** 다른 곳에 두었던 키는 `join({ contractAddress, privateStateId, compiledContract, signingKey })`로 주면 이 기기와 백업에 저장돼요(`joinAsNew()`도 같아요, I480). 그다음 `replaceAuthority()`가 그 키로 서명해요. 이미 다른 키가 저장돼 있으면, 준 키는 계약이 받는다고 체인이 말할 때만 그 자리를 차지해요. 아니면(계약이 둘 다 안 받을 때, 체인을 물을 `queryContractState`가 없을 때도) 저장된 키가 그대로 있고, 참여는 되고, `CALL_GUARD_KEY_NOT_STORED` 경고가 나와요(I530). 그래서 처음 키를 매번 줘도 바꾼 뒤의 키가 남아요. 덮을 때는 앞의 키 하나를 따로 남겨요. 다른 키가 저장돼 있을 때는 어느 쪽이 맞는지 체인에 물으니, 답이 없으면 `join()`이 연결 문제로 끝나요.
- **그 사이에 계약이 달라졌으면.** 검증 키 갈기처럼 계약의 관리 횟수를 올리는 일이 만드는 사이에 있었으면 보내지 않고 `not-sent`로 답해요. 다시 누르면 돼요.
- **하지 않는 것.** 원장 9 계약만 돼요. 서명 키 하나로 관리하는 계약만 돼요. 관리하는 키가 여럿이거나 서명이 여럿 필요하면 지갑에 묻기 전에 `authority-shared`(`sendAgain: false`)로 멈춰요. midnight-js는 키 하나로만 서명하고, 바꾸면 다른 관리자를 빼 버리기 때문이에요. `deployed.contractMaintenanceTx.replaceAuthority`를 직접 부르면 이 보호가 없어요. 검증 키 갈기(`insertVerifierKey`, `removeVerifierKey`)는 잃을 비밀이 없어 감싸지 않아요. 지갑 창의 줄에는 서요. 넘기기 전에 지갑이 답하지 않으면 그 누름은 기다리고, 1분 뒤에 온 줄의 `cancel()`로 그만둘 수 있어요.

## `once()`: 어느 기기에서든 한 번

**먼저 알아 둘 것**

- **이름 하나는 평생 한 번이에요.** 비밀 하나로 `"claim"`을 한 번 쓰면 다시는 못 써요. 되풀이해도 되는 일이면 이름에 그 차례를 넣어요(예: `"claim 2026-12"`).
- **원장이 요청마다 32바이트씩 늘고 줄지 않아요.** `onceUsed`에서 지우면 그 요청을 다시 할 수 있게 돼요.
- **비밀은 임의의 32바이트이고, 그 사람의 모든 기기에서 같아야 해요.** 비공개 데이터에 넣으면 백업 파일을 따라가요. 회로가 바꾸는 칸을 비밀로 쓰지 마세요. 바뀌면 다른 요청으로 보여요.
- `kernel.checkpoint()`가 있는 회로에는 쓰지 마세요. 뒤쪽이 실패해도 앞쪽은 남아요.

안 써도 되는 선택 사항이에요. 두 번 하면 안 되는 회로의 첫 줄에 넣어요.

```compact
import "node_modules/@proof-kit/call-guard/compact/once";   // 내 .compact 파일에서 본 경로, 끝의 .compact 없이
export { onceUsed };
witness mySecret(): Bytes<32>;
export circuit claim(): [] {
  once(mySecret(), pad(32, "claim"));   // 회로의 첫 줄
  // ...
}
```

```ts
import { ledger } from './managed/my-contract/contract/index.js';
import { newOnceSecret } from '@proof-kit/call-guard/start';
await cg.joinAsNew(spec, { ...first, onceSecret: newOnceSecret() });   // 비밀은 처음 참여할 때 한 번만 만들어요
await cg.join({ ...spec, once: { ledger, circuits: { claim: ({ privateState }) => ({ secret: privateState.onceSecret, name: 'claim' }) } } });
```

이름은 글자(UTF-8 32바이트까지, Compact의 `pad(32, …)`와 같음)나 32바이트예요. `circuits`의 함수는 `{ args, privateState }`를 받아 회로와 **같은** 비밀과 이름을 돌려줘요. 다르면 보내지 않고 `app-bug`예요. 이름이 사람이 친 글자면 회로와 여기에 모두 `.normalize('NFC')`한 것을 주세요: 원장에는 바이트가 남아서, 꼴이 다르면 다른 이름이에요. `cg.deploy`에도 같은 `once`를 줄 수 있어요. `onceId(address, { secret, name })`는 원장에 남는 id를 계산해요.

| 때 | 하는 일 |
|---|---|
| 증명하기 전 | 원장을 봐요. 이미 끝났으면 짓지도, 보내지도 않아요 |
| 이 기기가 한 것이고 결과를 못 들었음 | 예전처럼 `already-done`과 `saved`예요(I50) |
| 이 기기에 기록이 없음 | `status: 'already-done'`, `advice.code: 'done-elsewhere'`, `sendAgain: false`. 여기서 하고 결과를 들은 뒤 또 누른 때도 이것이에요 |
| 두 기기가 동시에 누름 | 계약이 하나만 받아요. 진 쪽은 원장을 30초까지 다시 보고 `done-elsewhere`라고 말해요 |
| 원장을 못 읽음 | 끝났다고 하지 않고 막지도 않아요. 그대로 보내고, 둘째면 계약이 거절해요 |
| 비밀이 32바이트가 아님 | 보내지 않고 `app-bug`예요. 비밀은 오류에 없어요 |

`done-elsewhere`는 이 기기의 비공개 데이터를 바꾸지 않아요. 다른 기기에서 바뀐 데이터는 그 기기의 백업 파일로 가져와야 해요.

## 지갑에서 보내기 한 번만: `transfer`

`cg.transfer({ paymentId, outputs })`. 지갑의 `makeTransfer`와 `submitTransaction`을 대신 불러요. `submitTransaction`은 답으로 아무것도 주지 않아서, 답이 없을 때 앱이 `makeTransfer`부터 다시 부르면 거래가 둘이 되고 돈이 두 번 나갈 수 있어요. `transfer`는 받은 거래를 먼저 적어 두고, 다시 눌러도 **같은 거래**만 보내요.

```ts
const cg = await startCallGuard({ ...options, wallet: connectedApi });
const r = await cg.transfer({ paymentId: order.id, outputs: [{ kind: 'unshielded', type, value: 5_000_000n, recipient }] });
if (r.ok || r.status === 'already-done') markPaid(order.id, r.txId); else show(r.advice.text);
```

`wallet`은 connector가 준 연결된 API예요(`await window.midnight[<지갑의 이름>].connect(networkId)`). `paymentId`는 앱이 정하는 이 결제의 이름이에요(주문 번호). 같은 결제면 누를 때마다 같은 것을 주고, 다른 결제면 다른 것을 주세요. 같은 사람에게 같은 금액을 두 번 보내는 일이 정상일 수 있어서 이 이름 없이는 구별할 수 없어요.

| 끊긴 곳 | 다시 열거나 다시 누르면 |
|---|---|
| 지갑이 거래를 주기 전(창에서 거절 포함) | 보낸 것이 없어요. `not-sent`, 다시 누르면 지갑이 새로 만들어요 |
| 받은 뒤, 넘기기 전 | 줄은 `not-sent`(이 기기가 안 보냈다는 뜻이에요. 백업으로 이어받은 다른 기기는 보냈을 수 있어요). 적어 둔 거래를 다시 눌렀을 때 보내요. 지갑 창은 다시 안 떠요 |
| 넘긴 뒤 답이 없음, 지갑이 잠김, 노드가 거절 | 체인에 있으면 `already-done`과 `txId`. 없으면 `checking`·`wallet-refused`·`node-refused`이고 `sendAgain: true`: 같은 거래를 이어서 보내요 |
| 유효 시간과 2분이 지나도 체인에 없음 | `did-not-land`. 다시 누르면 새 거래예요 |
| 같은 `paymentId`인데 받는 사람·토큰·금액이 다름 | 보내지 않아요. `app-bug` |

- **저절로 보내지 않아요.** 끊긴 결제는 다시 눌러야 나가요. 사람이 그만두려고 창을 닫았을 수 있어서예요. 다시 열면 `cg.recovered`와 `onChange`의 `Recovery`에 `payment: { paymentId, txId? }`가 있어요.
- **수수료는 늘 이 지갑이 내요.** `payFees: false`는 받지 않아요: 지갑에 묻기 전에 던지고, 보낸 것은 없어요(I564).
- **한 번 낸 결제는 계속 낸 결제예요.** 몇 달 뒤에 같은 `paymentId`를 눌러도 `already-done`이에요.
- **백업.** 누구에게 얼마를 왜 보냈는지는 암호화해서 비공개 데이터와 함께 두고, 백업 파일에도 들어가요. 보내던 도중에 만든 파일을 다른 기기에서 복구하면 그 기기가 같은 거래를 이어 보내요. 결제 하나가 백업의 데이터 하나로 세어져요(파일 하나에 만 개까지).
- **노드가 거절했을 때** 호출(I110)과 달리 새 거래를 바로 만들지 않아요. 같은 거래를 다시 보내고, 유효 시간이 끝나야 새로 만들어요(Lace 2.5.3은 한 시간). 돈이 두 번 나가는 것보다 기다리는 것이 나아서예요.
- **못 알아보는 것.** 백업이 없는 다른 기기, 다른 지갑 계정, 저장소를 지운 뒤에는 앞 결제를 몰라요. 백업이 있어도 파일을 만든 뒤의 일은 몰라요. 두 기기가 같은 파일을 복구해 두고 그 거래의 유효 시간이 지난 뒤 저마다 누르면 거래가 둘이 돼요. 한 기기가 다른 기기의 거래를 백업에서 알게 되면, 그 거래가 못 들어가게 될 때까지(지갑의 결제는 한 시간쯤) 보내지 않고 언제 다시 누르면 되는지 말해요. 큰돈이면 서버에도 `paymentId`와 `txId`를 적으세요.
- **지갑이 묶어 둔 코인.** 거래를 받자마자 탭이 닫히면 그 거래는 버려져요. 지갑은 그 코인을 유효 시간이 끝날 때까지 묶어 둘 수 있고, connector에는 풀어 달라는 길이 없어요.
- **확인한 것.** 로컬 devnet에서 열 가지로 끊어 3번씩, 결제 30건을 받는 쪽 잔액으로 쟀어요. 30건 모두 거래가 하나만 들어갔고 금액이 맞았어요. 끊긴 뒤 한 번 더 누르면 끝났고, 답이 없는 동안 몇 초마다 계속 누른 경우만 6~7번이었어요(`test/logs/transfer-devnet.txt`). 지갑은 공식 testkit의 어댑터에 Lace 2.5.3의 `makeTransfer`와 같은 순서를 더한 것이에요. 실제 Lace 확장으로는 아직 안 해 봤어요.

## 이미 있는 화면에 붙일 때

### 세션은 페이지에 하나

`startCallGuard`는 시작할 때 지갑의 계정을 물어요. 그래서 지갑이 연결된 뒤에 불러요. 페이지가 열릴 때 지갑이 없으면 "지갑 연결" 버튼에서 연결한 다음 부르세요. 지난번에 끊긴 요청의 소식도 그때 와요. 백업 버튼은 이 버튼과 따로 두세요: 폴더 창은 누른 직후에만 열려요.

```ts
// recipe: one-session
let started;                                       // 컴포넌트 밖에 둬요. 페이지에 하나
function sessionFor(wallet) {
  if (started) return started;
  const mine = started = startCallGuard({ ...optionsFor(wallet), wallet });
  mine.catch(() => { if (started === mine) started = undefined; });   // 시작 못 함(잠긴 지갑 등): 다음 누름이 다시 시작
  return mine;
}
async function leave() {                           // 지갑 연결을 끊거나 계정을 바꿀 때만
  const was = started; started = undefined;
  await (await was?.catch(() => undefined))?.stop();
}
```

- **React:** effect에서 `sessionFor(wallet)`을 부르고, 정리 함수에서는 멈추지 마세요. StrictMode는 effect를 두 번 돌리지만 세션은 하나예요. `onChange`·`onBackup`·`onBackupNeeded`는 컴포넌트가 아니라 밖에 둔 저장소(store)에 적고, 화면은 그것을 읽게 하세요. 정리된 컴포넌트에만 적으면 요청의 소식을 잃어요.
- **보내기 버튼이 세션까지 시작하는 앱:** 시작한 뒤 `cg.recovered`가 비어 있지 않으면 그 소식을 보여 주고, 화면이 보는 체인을 다시 읽고, **이번 누름은 보내지 않고 끝내세요.** 사람은 소식을 읽고 다시 눌러요. 확인 중인 줄(`advice.kind: 'auto'`)이 있으면 버튼은 `onChange`가 켤 때까지 꺼 둬요. 그냥 이어서 보내도 같은 요청이 모르고 두 번 나가지는 않아요(한 번 멈춰요). 다른 요청이면 소식을 못 읽은 채 나가요.
- **같은 이름의 세션이 둘이면** 탭 둘과 같아요. 요청이 두 번 나가지는 않지만 소식이 두 번 와요.
- **계정이나 네트워크를 바꾸면** `await leave()` 뒤에 새 지갑으로 `sessionFor`를 부르세요. 그 전의 누름은 보내지 않고 `other-account`(네트워크면 `other-network`)라고 말해요. 앱이 이렇게 하면 페이지를 새로 고칠 필요는 없어요.
- 계약이 여럿이어도 세션은 하나예요. `join`을 계약마다 불러요.

### 수수료를 내는 쪽이 요청마다 다를 때

`join`에는 지갑을 따로 줄 수 없어요. 세션은 **비공개 데이터의 주인인 계정** 하나의 것이고, 수수료는 `providers.walletProvider.balanceTx(tx)`가 채워요. 내는 쪽이 여럿이면 앱의 `balanceTx` 안에서 고르세요. 이때 옵션의 `wallet`은 `{ getShieldedAddresses: () => wallet.getShieldedAddresses() }`만 주세요: 이 지갑에 DUST가 없다고 요청을 멈추지 않아요. `getCoinPublicKey()`는 늘 같은 계정이어야 해요. `balanceTx` 안에서 앱이 창을 띄워 물으면 그 시간도 지갑을 기다리는 시간이에요: 1분 뒤 "아직 보내지 않았어요"가 오고, 그동안 다른 요청은 차례를 기다려요. 오래 걸리는 물음은 누르기 전에 하세요.

**값을 증명된 거래로 매겨야 해서 미리 못 물으면** `balanceTx` 안에서 물어도 돼요. 그때는 이래요: 그 거래는 아직 안 나갔고, 1분 뒤부터 "아직 보내지 않았어요"와 `cancel`이 보여요. 다른 요청은 차례를 최대 2분 기다려요. 답은 유효 시간(600이면 만들기 시작한 때부터 10분) 안에 와야 해요. 늦으면 보내지 않고 `not-sent`로 끝나고, 다시 누르면 증명부터 새로 해요. 사람이 싫다고 하면 `NotSentError`를 던지세요. `balanceTx`가 보내지는 않으면 꼭 `onlyBalances(…)`로 감싸세요: 안 감싸면 묻는 동안 그만둘 수 없어요.

**어느 요청의 수수료인지 알기.** 한 번에 하나만 보내는 화면이면(START의 버튼) 누르기 전에 변수에 적어 두면 돼요: `balanceTx`는 지금 누른 요청에만 불려요. 여러 요청이 함께 가면 거래에서 계약과 회로를 읽으세요. 인자는 거래에 없어서, 같은 회로의 두 요청은 이것으로 구별하지 못해요.

```ts
// recipe: which-request
import { Transaction } from '@midnightntwrk/ledger-v9';
function callsIn(tx) {                             // balanceTx가 받은 tx
  return [...tx.deserialize({ v9: Transaction }).intents.values()].flatMap((i) => i.actions)
    .filter((a) => a.entryPoint !== undefined)     // 배포에는 회로가 없어요
    .map((a) => ({ contractAddress: a.address, circuit: typeof a.entryPoint === 'string' ? a.entryPoint : new TextDecoder().decode(a.entryPoint) }));
}
```

**요금을 내는 서버가 거래를 보내기까지 해도** 돼요. 번호를 먼저 적어 두고 맡기므로, 답이 끊기거나 페이지가 꺼져도 체인을 보고 저장해요(I460). 그래서 `wallet`에 지갑 연결을 통째로 주지 않은 앱은 이렇게 달라요: 맡긴 뒤에는 그만둘 수 없고, 답을 못 들은 요청은 체인에 보이거나 유효 시간 + 2분이 지날 때까지 확인해요. 서버가 분명히 안 보냈으면 `throw new NotSentError('까닭')`을 하세요(`import { NotSentError } from '@proof-kit/call-guard/start'`). 그러면 바로 다시 누를 수 있어요. `balanceTx`가 채우기만 하고 보내지 않으면 `balanceTx: onlyBalances(async (tx, ttl) => …)`로 감싸세요(`@proof-kit/call-guard/start`). 맡기다 끊긴 요청을 기다리지 않아요. 둘 다 아니면 시작할 때 콘솔에 한 번 이 말을 해요(`CALL_GUARD_MAY_SEND`). 서버가 정말 보낸다면 그대로 두세요. 유효 시간은 바꾸지 말고, 보낸 것을 거절했다고 답하지 마세요([LIMITS](LIMITS.md) 36). **서버가 보내는데 `wallet`에 지갑 연결을 통째로 주면 안 돼요:** `wallet`에 `balanceUnsealedTransaction`이 있으면(이 함수만 봐요) 지갑이 낸다고 보고 "보내지 않았어요"라고 해요.

### 요청이 끝난 뒤에 앱이 할 일

성공한 거래에서 앱이 더 찾아 적을 것이 있을 때예요(예: 받은 코인의 Merkle 자리, "내 기록" 목록). 성공은 네 곳에서 와요: 누름의 `r.result`, 앞 요청의 `r.earlier`, `onChange`의 줄, 다시 열었을 때 `cg.recovered`의 줄. 넷 다 `txId`가 있어요. **줄의 `txId`는 체인에 들어갔다는 뜻이지 이 기기에 저장됐다는 뜻은 아니에요:** `landed-but-changed`와 `double-landing`의 줄에도 있어요. 저장까지 된 줄은 `outcome`이 `'stored'`예요. 한 함수에 모으세요.

```ts
// recipe: after-success
const seen = new Set();
async function after(r) {                          // r.result, r.earlier, 그리고 recovered와 onChange의 줄마다 불러요
  if (!r?.txId || seen.has(r.txId)) return;
  seen.add(r.txId);
  try { await lookUp(r.txId); } catch (e) { seen.delete(r.txId); throw e; }
}
```

- `lookUp`은 앱 코드예요. 거래는 `providers.publicDataProvider.watchForTxData(txId)`로 찾아요. 두 번 불려도 결과가 같게 짜세요. 찾은 것을 비공개 상태에 적을 때는 `cg.vault.update(contractAddress, privateStateId, fn)`을 쓰고, 바로 뒤에 `await cg.recover()`를 부르세요(안 부르면 다음 요청 전까지 백업에 없어요). 그 계약에 확인 중인 요청이 없을 때 하세요: 있으면 그 요청이 `landed-but-changed`로 끝나요.
- 줄은 확인(`acknowledge()`)을 누를 때까지 열 때마다 다시 와요. **앱이 성공을 들었으면 다시 온다고 믿지 마세요.** 들은 바로 그때 닫히면 한 번 더 오기도 하고(시험에서는 0.3초 안), 그 뒤에 닫히면 오지 않아요. 꼭 해야 하는 일이면 그 호출을 단계 하나짜리 [`steps`](#이어지는-여러-단계-steps)로 부르세요: 같은 이름으로 다시 부르면 보내지 않고 `r.results[0]`에 `txId`와 결과를 다시 줘요.
- 줄에는 `circuitId`와 `contractAddress`도 있어요. 어느 버튼의 요청인지 이것으로 맞춰요.

### 이 기기에 무엇이 있는지

`restoreBackup` 뒤에는 `join`을 다시 부르면 돼요. 어느 계약에 있었는지를 앱이 따로 적어 뒀다면 새 기기에는 그 목록이 없어요. 저장소에서 찾으세요.

```ts
// recipe: what-is-here
const mine = [];
for (const { contractAddress, privateStateId } of (await cg.vault.list()).entries) {
  if (privateStateId.startsWith('(')) continue;    // call-guard의 기록
  const state = await cg.vault.forContract(contractAddress).get(privateStateId);
  if (state !== null) mine.push({ contractAddress, privateStateId, state }); // 지운 것은 이름만 남고 값은 null
}
```

### 비공개 데이터를 완전히 지우기

`remove()`만 부르면 바로 앞 값이 이 기기에 하나 남아요(실수로 지웠을 때 되돌리려고). 다시 못 보게 하려면 다른 값으로 덮은 다음 지우세요. 그 계약에 확인 중인 요청이 없을 때 하세요.

```ts
// recipe: erase
async function erase(contractAddress, privateStateId) {
  await cg.forgetPutAside({ contractAddress, privateStateId });  // 사람이 두 쪽 가운데 하나를 골랐거나 "확인"을 눌렀을 때 옆에 치워 둔 값
  const states = cg.vault.forContract(contractAddress);
  await states.get(privateStateId);  // 읽은 뒤에만 덮을 수 있어요. 이미 지워져 있어도(null) 끝까지 가요
  await states.set(privateStateId, { erased: true });  // 되돌리기용으로 남는 것이 이 값이 돼요
  await states.remove(privateStateId);
  return cg.setUpBackup({ showCode, ask, saveFile });  // 백업에서도 빠지게 새로 써요
}
```

**`ok`가 온 뒤에야 다 지운 거예요.** 그 전에 페이지가 닫혔거나 `ok: false`가 왔으면 옛 값이 백업에 남아 있고, 저절로 빠지지 않아요. 같은 것을 다시 부르세요. 몇 번 불러도 돼요. 시작하기 전에 "지우는 중"이라고 앱에 적어 두고 `ok`가 오면 지우세요. 다시 열었을 때 적혀 있으면 이어서 불러요. 이 기기에 있었던 데이터에만 부르세요.

`cg.forgetPutAside()`는 두 기기의 데이터가 갈라졌을 때 고르지 않은 쪽, 그리고 `acknowledge()`로 닫은 요청이 만든 값을 버려요. 계약이 요청을 거절하면 그 값으로 바꿔 보도록 데이터마다 네 개까지 이 기기에 남겨 두던 것이에요. 지금 저장된 데이터는 건드리지 않아요. 되돌릴 수 없어요 (I752).

**지워지지 않는 것:** 예전에 내려받은 백업 파일, 다른 기기의 것, 끝나지 않은 요청의 기록. 브라우저와 디스크가 지운 자리를 언제 덮어쓰는지는 앱이 정할 수 없어요. 앱의 저장소에 올린 백업을 통째로 지우려면 `cg.forgetBackup()`이에요.

**지갑이 연결되지 않았을 때 지우는 함수는 없어요.** 세션은 지갑 계정이 있어야 열려요. 할 수 있는 것은 이 기기의 것을 **계정 가리지 않고 모두** 지우는 일뿐이에요: 브라우저의 "사이트 데이터 삭제"를 안내하거나, 이 사이트의 다른 탭을 닫고 `startCallGuard`를 부르기 전에 IndexedDB에서 이름이 `<name>-call-guard`로 시작하는 것(앞에 `level-js-`나 `call-guard-vault-secret:`이 붙은 것도)을 `indexedDB.databases()`로 찾아 `deleteDatabase()`로 지워요. 백업에 없는 비공개 데이터와 서명 키, 끝나지 않은 요청의 기록도 사라지고 되돌릴 수 없어요. 앱의 저장소에 있는 백업은 남아요: 지우려면 지갑을 연결해 `cg.forgetBackup()`을 부르거나 서버에서 지워요.

### 증인이 있는 계약을 비공개 상태 없이 부르기

`privateStateId`를 빼고 `join`해도 돼요. **부르는 회로가 비공개 상태를 읽지 않을 때만**이에요(예: 증인을 쓰지 않는 발행 회로). 그래도 백업은 먼저 준비해야 해요: 보낸 요청의 기록이 이 기기에 있기 때문이에요. 증인이 상태를 만들어 돌려주면 보내지 않고 `app-bug`로 멈춰요. 그 계약의 다른 회로가 비공개 상태를 쓰면 그쪽은 `privateStateId`를 주고 따로 `join`하세요. 이 조합은 실제 계약으로는 아직 안 돌려 봤어요.

### 암호 화면이 있던 앱

**시작 길에는 암호를 받는 자리가 없어요.** 저장된 데이터를 여는 비밀을 이 기기의 IndexedDB에 평문으로 둬요. 암호 화면을 없애고 시작 길로 바꾸면, 이 브라우저 프로필을 읽을 수 있는 사람이 전에는 암호 없이 못 열던 데이터를 열 수 있어요. 앱의 비밀이 그보다 중요하면 시작 길로 바꾸지 마세요. 바꾼다면 사람에게 알리세요.

암호 화면을 지키면서 끊긴 요청만 지키려면 조각을 직접 써요. `callTx`와 `reconcile`은 [REFERENCE](REFERENCE.md#node)와 같아요.

```ts
// recipe: passphrase
import { createCallGuard, IndexedDbJournalStore } from '@proof-kit/call-guard/browser';
import { createVault } from '@proof-kit/call-guard/vault';
import { idbCopies } from '@proof-kit/call-guard/start';
async function unlock(passphrase) {                // 암호 화면에서. accountId는 getCoinPublicKey()가 준 것
  const vault = await createVault({ name: 'my-dapp', accountId, password: () => passphrase, networkId, indexerUri, signingKeys: 'include', copies: idbCopies('my-dapp-copies', passphrase) });
  const journal = new IndexedDbJournalStore('my-dapp-journal', passphrase);
  return { vault, guard: createCallGuard({ ...providers, privateStateProvider: vault }, { journal, indexerUri, scope: vault.scope }) };
}
```

- 암호를 틀리면 던지고, 저장된 것은 그대로예요. 암호를 잊으면 이 기기의 것은 아무도 못 열어요.
- **암호는 나중에 못 바꿔요.** 저장소, 일지, 둘째 사본이 모두 이 암호로 잠겨 있는데 `vault.changePassword()`는 저장소만 바꾸거든요. 그래서 거절하고, 아무것도 바뀌지 않아요(I560). 암호를 바꾸는 화면이 있어야 하면, 여기에는 앱이 만든 긴 임의 값을 주고 그 값 하나만 사람의 암호로 잠가 두세요. 그 값을 잠그고 간직하는 일은 앱의 몫이에요.
- **앱이 전에 쓰던 저장소는 열지 않아요.** 암호가 같아도 새 저장소를 만들고, 예전 데이터가 있는지 보지도, 말하지도 않아요. `levelPrivateStateProvider`에 데이터가 있는 사용자에게 그대로 내면 처음 온 사람처럼 돼요([이미 쓰던 앱](#이미-쓰던-앱에-넣을-때)).
- **시작 길에만 있는 것은 없어요:** 백업 먼저, 복구 코드, 결과마다 문장 하나, `deploy`, `transfer`, `steps`. 백업은 `@proof-kit/call-guard/portable`로 앱이 만들어야 해요.

## 이미 쓰던 앱에 넣을 때

**0.2.0은 앱이 전에 쓰던 데이터를 옮겨 오지 않아요.** midnight-js의 `levelPrivateStateProvider`에 있던 비공개 데이터와 서명 키, `createCallGuard`의 일지가 그래요. 이미 사용자가 있는 앱이라면 이 판의 시작 길은 아직 맞지 않아요.

- **그런 기기에서는 그 계약에 참여하지 않아요(I388).** 앱은 시작해요. 예전 저장소에 이 계약의 데이터가 있고 이 판이 가진 것이 없으면 `join()`과 `joinAsNew()`가 `unreadable`로 멈춰요. 이 계약에 쓰거나 보낸 것이 없고, 예전 저장소의 값은 풀지 않아요. 비공개 상태가 없는 계약은 이 판으로 한 번 참여한 뒤에는 막지 않아요(I491). 참여 없이 되는 일(`deploy`, `transfer`, 백업, 복구)은 그대로 돼요. 백업을 복구하면 그 계약에는 이 판의 데이터가 생겨서 참여해요. `replaceAuthority()`는 키가 예전 저장소에만 있으면 같은 문장으로 멈춰요(I492). 사람은 이 문장을 봐요: "이 기기에는 이 앱의 예전 판이 이 계약에 쓰던 데이터가 있어요. 지금 판은 그 데이터를 옮겨 오지 못해서 계약에 연결하지 않았어요. …" `error`(`OldStoreError`)가 저장소의 이름을 말해요. 앱은 지금 쓰는 방식으로 계속 두세요.
- **무엇을 보나.** midnight-js가 스스로 쓰는 이름 `midnight-level-db`는 늘 봐요. 앱이 이름(`midnightDbName`, `createCallGuard`에 준 일지의 이름)을 정했으면 `oldStores`에 적으세요. 안 적어도 읽을 수 있고 이 계약이 적혀 있으면 알아봐요. 이름이 `-call-guard`로 끝나도 그래요(I490). **열리지 않거나, `scope`를 준 일지뿐이면 못 알아보고, 사람은 "이 기기에 데이터가 없어요"(`state-missing`)를 봐요.** Node에서는 폴더 이름이나 경로예요. 이름만 적으면 `dir`, 그 바로 아래, 프로그램을 켠 자리에서 찾아요.
- **같은 주소의 다른 앱은 막지 않아요.** `localhost`에서 여러 앱을 개발해도 돼요. midnight-js는 줄 이름에 계약 주소를 적어서 어느 계약의 것인지 알 수 있어요. 앱을 열어 보기만 한 사람도 그대로 참여해요. 저장소가 잠겨 있거나, 5초 안에 답하지 않거나, 뜻을 모르는 줄이 있으면 알 수 없으니 멈추고, 문장도 "확인하지 못했어요"라고 해요. 그 저장소가 이 앱의 것이 아니면 `startAsNewBeside`에 적으세요. Node에서 디스크를 잠깐 못 읽은 것이면(`EIO`, `EMFILE` 등) `join-failed`예요. 적을 것은 없고 `join()`을 다시 부르세요(I702).
- **그 데이터를 안 써도 되는 것이 분명할 때만** `startAsNewBeside`에 그 이름을 적으세요. 그 저장소가 없는 것처럼 참여하고, 예전 저장소는 그대로 둬요. 그 데이터가 있던 사람은 이 판에서 **예전 비공개 상태와 계약 관리용 서명 키를 못 써요.** 예전 판이 보내던 요청도 모르니 같은 것을 또 누르면 두 번 될 수 있어요. 적은 이름만 지나가고, "모두"라는 값은 없어요.

```ts
await startCallGuard({ /* … */ oldStores: ['my-dapp-states'], startAsNewBeside: ['midnight-level-db'] }); // 앞의 것에 이 계약의 데이터가 있으면 참여를 멈추고, 뒤의 것은 안 봐요
```

- **비밀은 `localStorage`에 있고 비공개 상태는 메모리에만 있는 앱**(페이지를 열 때마다 그 비밀로 비공개 상태를 새로 만드는 앱): 위의 저장소가 아니에요. 아무것도 알아보지 못하고 멈추지도 않아요. `join()`이 `state-missing`이라고 해요. 비공개 상태를 그 비밀에서 온전히 만들 수 있으면 앱이 한 번 만들어 주세요: `state-missing` 뒤에, 사람이 이 판의 백업이 없다고 하면 `joinAsNew(spec, 그 비밀로 만든 상태)`를 불러요. 새 비밀을 만드는 "처음 참여"가 아니에요. 비밀은 백업이 만들어질 때까지 그대로 두세요. 못 가져오는 것: 서명 키(배포한 사람이 갖고 있으면 `signingKey`로 주세요), 예전 판이 보내던 요청(다시 누르면 두 번 나갈 수 있어요). 상태에 그 비밀로 못 만드는 것이 있으면 이 판은 아직 맞지 않아요. 실제 앱으로 해 보지는 않았어요.
- **그 `localStorage`의 비밀 하나를 계약이나 지갑 계정 여럿이 함께 쓰는 앱:** 위의 일은 계약마다, 지갑 계정마다 한 번씩이에요. `join()`은 그때마다 `state-missing`이라고 해요. 같은 비밀로 상태를 만들어 `joinAsNew`를 부르세요. 다른 지갑 계정이 이 기기에 저장한 것이 있으면 문장이 그렇게 말해요(코드는 똑같이 `state-missing`이에요). 새 비밀을 만들지 마세요. 계약에는 다른 사람으로 보여요. 백업과 복구 코드도 계정마다 따로예요. 비밀은 쓰는 계정마다 백업이 만들어질 때까지 `localStorage`에 두세요. 새 계약에서도 쓰려면 비밀을 [`shared-secret`](#앱이-만드는-비밀을-잃지-않기)의 자리에도 넣으세요. 그 자리도 지갑 계정마다 따로예요. 지갑을 바꿔도 데이터 하나를 쓰게 하려면 같은 절의 `wallet-only-pays`를 사용자가 생기기 전에 고르세요.
- **그 밖에는 `joinAsNew(spec, 예전 값)`으로 옮기지 마세요.** 서명 키가 따라오지 않아요: 공식 SDK가 새 키를 뽑고, 배포한 사람은 계약을 관리하지 못해요.

## 앱이 만드는 비밀을 잃지 않기

call-guard가 지키는 것은 **비공개 상태**예요. 앱이 만든 비밀(입찰 금액, 방의 열쇠, 신분 비밀)을 `localStorage`나 화면의 변수에 두면 백업에도 없고, 탭이 닫히면 사라져요. 그래서 비밀은 비공개 상태 안에 넣어요. 그러면 지갑에 넘기기 전에 암호화되어 저장되고 백업에 들어가요. **`localStorage`는 디스크에도 늦게 적혀요.** 브라우저가 죽거나 강제로 꺼지면 마지막 1분쯤에 넣은 것이 사라질 수 있어요(Chromium 158에서 재 보니 길게는 45초 뒤까지). 그 요청은 들어갔는데도요. 보낸 사람이 다시 볼 제 글(메시지, 메모)도 비공개 상태에 두고 요청과 함께 넣으세요([`patchState`](#앱이-더-말해-줄-수-있는-것)). **화면도 거기서 읽으세요:** `(await cg.vault.forContract(contractAddress).get(privateStateId))?.sent`처럼요. 시작했을 때, 호출이 돌아왔을 때, `onChange`가 불렸을 때, 복구한 뒤에 다시 읽어요. 지갑을 연결하기 전에는 읽을 수 없으니, 그때는 "지갑을 연결하면 보여요"라고 하세요. 비공개 상태에 넣고도 화면은 `localStorage`의 사본만 읽으면, 브라우저가 죽은 뒤 그 글이 기기에 있는데도 안 보여요. 아래 코드는 시험(`node test/recipes.unit.ts`)이 이 글에서 꺼내 그대로 돌려요.

**비밀이 배포나 회로의 인자로 들어갈 때.** 보내기 **전에** 비공개 상태에 넣어요. 호출이 돌아온 뒤에 저장하면, 그 사이에 탭이 닫혔을 때 계약에는 약속만 있고 비밀은 없어요.

```ts
// recipe: secret-argument
const bid = { amount: 700n, salt: crypto.getRandomValues(new Uint8Array(32)) };
const r = await cg.deploy({ compiledContract, privateStateId: 'bid', initialPrivateState: bid, args: [await commit(bid)] });
if (r.ok) opened = await cg.vault.open(r.contractAddress, 'bid'); // 탭이 닫혔어도, 다른 기기에서 복구했어도 여기 있어요
```

회로의 인자라면 `patchState`로 넣어요. 앞 요청이 끝난 뒤에, 증명하기 전에 저장돼요. 비밀은 하나만 두지 말고 **그 약속의 이름 아래에 하나씩** 남겨요. 지갑에서 거절했거나 탭이 닫힌 뒤 값을 바꿔 다시 눌러도 앞의 비밀이 지워지지 않아야 해요. 거절한 요청이 늦게 체인에 들어갈 수 있고, 그때 계약에는 앞의 약속이 있어요.

```ts
// recipe: secret-in-a-call
const next = { amount: 900n, salt: crypto.getRandomValues(new Uint8Array(32)) }, sealed = await commit(next);
const q = await contract.callTxWith({ patchState: (s) => ({ ...s, bids: { ...s.bids, [String(sealed)]: next } }) }).vote(sealed);
```

열 때는 계약의 원장에 있는 약속으로 찾아요: `(await cg.vault.open(contractAddress, 'bid')).bids[String(원장의 약속)]`. 다 연 뒤에 지우세요. 증인 함수는 앱의 코드예요: 비밀 하나짜리 칸을 읽고 있었으면, 원장의 약속(`context.ledger`)으로 골라 읽게 바꾸세요.

**witness가 없는 계약인데 사람마다 비밀이 있을 때.** 그래도 `privateStateId`를 주고 비밀을 그 안에 넣어요. witness가 없는 회로는 비공개 상태를 그대로 돌려주니, 호출해도 비밀은 그대로예요(진짜 midnight-js로 확인했어요).

```ts
// recipe: no-witness
const j = await cg.joinAsNew({ contractAddress, privateStateId: 'me', compiledContract }, { secret: newSecret() }); // "처음 참여하기" 버튼에서만
const me = await cg.vault.open(contractAddress, 'me');
if (j.ok) await j.contract.callTx.vote(await commit(me)); // 비밀에서 만든 값을 인자로
```

**여러 계약이 비밀 하나를 함께 쓸 때**(신분 비밀, 순위표, 봉투 열쇠). 앱이 정한 주소 하나에 넣어요. 진짜 계약의 주소가 아니어도 되고, 64자 16진수이면 돼요. **저장한 뒤에 `await cg.recover()`를 부르세요.** 이 판은 앱이 직접 저장한 것을 스스로 알아채지 못해요. 안 부르면 다음 요청이나 참여, 복구 전까지 어느 백업에도 없고, 아무 말도 없어요([앱이 직접 저장한 비밀](#앱이-저장된-데이터를-직접-바꿀-때)).

```ts
// recipe: shared-secret
const HOME = 'ab'.repeat(32);                                    // 이 앱이 늘 쓰는 자리. 바꾸지 마세요
const mine = async () => (await cg.vault.forContract(HOME).get('identity'))?.secret; // 없으면 undefined
const iAmNew = async () => { await cg.vault.create(HOME, 'identity', { secret: newSecret() }); await cg.recover(); }; // "처음이에요" 버튼에서만. 있으면 덮어쓰지 않고 던져요. recover()가 있어야 백업이 곧 다시 써져요
```

**비밀이 사람이 넣은 것(신분증 파일, 문구, 암호)에서 늘 똑같이 나올 때.** `state-missing`일 때 묻지 않고 `joinAsNew`를 불러도 새 비밀은 생기지 않아요. 비공개 상태의 나머지는 새것이니, 거기에 다른 것이 있으면 먼저 물으세요. **넣은 것마다 `privateStateId`가 달라야 해요.** 이름이 하나면 둘째 사람은 첫 사람의 데이터에 붙고, 요청이 첫 사람의 비밀로 나가요. call-guard는 무엇을 넣었는지 몰라서 알아채지 못해요(I566).

```ts
// recipe: typed-account
const enter = async (typed) => {
  const text = typed.normalize('NFC');                           // 넣은 글자를 한 꼴로 맞춰요. 자판마다 같은 글자의 바이트가 달라요
  const state = stateFrom(text);                                 // 같은 암호면 늘 같은 비밀
  const spec = { contractAddress, privateStateId: `account-${publicKeyOf(state)}`, compiledContract };
  const j = await cg.join(spec);
  return j.ok || j.advice.code !== 'state-missing' ? j : cg.joinAsNew(spec, state);
};
```

`stateFrom`과 `publicKeyOf`(그 비밀로 만든, 계약이 공개로 아는 키)는 앱의 함수예요. 이름은 디스크에 그대로 적혀요: 암호나 암호의 해시를 이름에 넣지 마세요. 지갑 계정이 하나면 백업 파일과 코드도 하나라서, 코드를 아는 사람은 모든 이름의 데이터를 볼 수 있어요.

**방이나 게임마다 새 계약일 때.** 새 방이라고 `joinAsNew`를 스스로 부르지 마세요. 같은 방에 둘째 기기로 온 사람은 아무 말 없이 새 비밀로 시작하게 돼요. 먼저 `join`을 부르고, `state-missing`이면 "이 방에 처음이에요"와 "다른 기기에서 하던 방이에요" 두 버튼을 보여요(`askNewOrBefore`).

```ts
// recipe: rooms
const enter = async (room) => {
  const spec = { contractAddress: room, privateStateId: 'player', compiledContract }, j = await cg.join(spec);
  if (j.ok || j.advice.code !== 'state-missing') return j;
  return (await askNewOrBefore()) === 'new' ? cg.joinAsNew(spec, { secret: newSecret() })
    : (await cg.restoreBackup(null, await askCode())).ok ? cg.join(spec) : j;   // backupStore를 준 앱. 아니면 null 대신 파일
};
```

**계약을 새로 배포해 주소가 바뀌었을 때.** 사람의 비밀은 예전 주소 아래에 있어요. 새 주소에 아직 아무것도 없을 때만 그 값을 첫 값으로 줘요. 예전 것은 그대로 남아요. 서명 키는 예전 계약의 것이라 옮기지 않아요. 새 주소로 이미 쓰던 기기가 따로 있으면 먼저 백업으로 복구하게 하세요.

```ts
// recipe: redeployed
const next = { contractAddress: NEW, privateStateId: 'voter', compiledContract }, had = await cg.vault.forContract(OLD).get('voter'), j = await cg.join(next);
const moved = j.ok || j.advice.code !== 'state-missing' || had === null ? j : await cg.joinAsNew(next, had);
```

새 계약의 원장은 비어 있으니, 원장과 맞아야 하는 칸(이미 투표함 같은 표시)은 앱이 첫 값으로 바꿔서 줘야 해요.

**지갑 없이 쓰는 앱.** 계정은 `walletProvider.getCoinPublicKey()`가 주는 키예요. 지갑이 없는 앱은 이 키를 스스로 만들어 `localStorage`에 두는 일이 많아요. 그러면 새 기기는 다른 키를 만들어서 다른 계정이 되고, **복구 코드가 맞아도 백업을 복구하지 못해요**(`backup-other-account`). 이 키는 백업에 들어가지 않아요. 확인만 받고 새 키로 복구하는 길은 일부러 두지 않았어요. 회로가 `ownPublicKey()`를 쓰는 계약에서는 새 키가 다른 사람이라, 데이터만 돌아와서는 이어 가지 못해요. 남의 지갑에 데이터를 넣는 일도 못 막게 돼요. 그래서 키를 앱이 따로 지켜야 해요. 첫 요청 전에 사람에게 키를 보여 주고 복구 코드와 함께 적어 두게 하고(또는 로그인처럼 다른 기기에서도 같은 키가 나오는 방법을 쓰고), 새 기기에서는 세션을 시작하기 **전에** 그 키를 받으세요. 키를 잃으면 시작 길로는 되찾지 못해요.

```ts
// recipe: no-wallet
let key = localStorage.getItem('my-dapp-account');
if (key === null) { key = await askNewOrBefore() === 'new' ? newAccountKey() : await askAccountKey(); localStorage.setItem('my-dapp-account', key); } // 전에 쓰던 사람은 적어 둔 키를 넣어요
await showAccountKey(key);                                   // 복구 코드와 함께 적어 두게 해요
opened = await startCallGuard(optionsFor(key));              // 이 다음에 restoreBackup()
```

**사람을 지갑이 아니라 앱의 비밀로 알아보는 앱.** 계약이 사람을 앱이 만든 비밀로만 알고 지갑은 요금만 내는 앱(전에는 어느 지갑으로 와도 이어 갈 수 있던 앱)이에요. START대로 붙이면 데이터가 **지갑 계정**의 것이 돼요. 같은 사람이 같은 기기에 다른 지갑으로 오면 `join`이 "다른 지갑 계정으로 저장한 것"이라고 말하고, 백업도 복구되지 않아요. 첫 계정을 영영 잃으면 시작 길로는 되찾지 못해요. 그게 싫으면 **사용자가 생기기 전에** 앱의 계정 키를 주세요. 위의 `no-wallet`처럼 `key`를 만들고 보여 준 다음, 지갑은 내는 데만 써요. 그러면 지갑을 바꿔도 같은 데이터예요.

```ts
// recipe: wallet-only-pays
const walletProvider = { getCoinPublicKey: () => key, getEncryptionPublicKey: () => payer.getEncryptionPublicKey(), balanceTx: onlyBalances((tx, ttl) => payer.balanceTx(tx, ttl)) };
const asks = { getConnectionStatus: () => wallet.getConnectionStatus(), getDustBalance: () => wallet.getDustBalance(), getConfiguration: () => wallet.getConfiguration() };
opened = await startCallGuard(optionsFor({ walletProvider, wallet: asks }));   // payer: 앱이 지갑으로 만든 walletProvider
```

- **회로가 `ownPublicKey()`를 쓰거나, 부른 사람에게 코인을 주는 계약에는 쓰지 마세요.** 그 키는 지갑의 것이 아니라서 다른 사람이 되고, 그 키로 온 코인은 지갑이 쓰지 못해요.
- `wallet`에 `getShieldedAddresses`를 넣지 마세요. 넣으면 계정이 다르다고 보고 `other-account`로 멈춰요. `transfer()`는 이 세션에서 못 써요.
- 새 기기에는 복구 코드와 **이 키가 둘 다** 있어야 해요. 한 브라우저를 여럿이 쓰면 지갑이 달라도 같은 데이터를 봐요.
- 이미 지갑 계정으로 쓰던 사용자의 데이터는 이 키로 옮겨지지 않아요.

## 앱이 더 말해 줄 수 있는 것

앱만 아는 것이 있어요. 해당하는 것만 넣으면 돼요. 안 넣은 앱은 전과 같아요.

### 요청의 이름: `requestId`

```ts
await room.callTxWith({ requestId: `deposit:${roomId}` }).deposit(randomNonce());
```

- 인자에 난수나 지금 시각이 들어가면 누를 때마다 다른 요청으로 보여요. 이름을 주면 **같은 회로, 같은 이름이 같은 요청**이에요. 인자는 보지 않아요.
- 앞의 것이 아직 들어갈 수 있는 동안 새로 보내지 않아요. 들어갔는데 결과를 못 들었으면 다음 누름을 한 번 멈춰요(`already-done`). 지갑이 거절한 것을 이어 보낼 때는 **첫 누름의 인자**로 가요.
- **값을 바꿔 다시 누르면 바꾼 값은 안 가요. 답이 그렇게 말해요**(`steps`는 앞서 끝난 단계가 있으면 늘 말해요. 끝난 단계는 부르지 않아서 값이 바뀌었는지 몰라요, I676)**.** 500을 눌렀다가 지갑에서 거절하고 50으로 다시 누르면 500이 들어가요(두 번 보내지 않으려고요). 그때 `r.earlier.advice.text`는 "반영된 것은 앞서 누른 요청이고, 그때 넣은 값 그대로예요. …"예요. START의 코드는 이 문장을 그대로 보여 줘요. 보내지 않고 멈춘 답(`already-done`, `previous-call-open` 등)에는 같은 말이 `advice.text`에 붙어요. 코드로 보려면 `r.earlier?.firstInput`이에요. 이때 `ok: true`여도 들어간 것은 하나이고, 화면의 값은 체인이나 비공개 상태에서 다시 읽으세요. 누를 때마다 새 난수만 바뀌어도 이 말이 나와요: 무엇이 사람이 넣은 값인지 우리는 몰라요.
- **무엇을 비교하나요.** 지갑 계정, 계약, `privateStateId`, 회로가 같고 인자가 같으면 같은 요청이에요. `requestId`를 주면 인자 대신 그 이름을 봐요. **witness가 주는 값은 `requestId`가 있든 없든 비교하지 않아요.** 화면의 변수나 입력 칸에서 온 값도, 비공개 상태에서 읽은 값도 그래요. 지갑이 거절한 뒤에 다시 누를 때만 저장된 비공개 상태를 함께 봐요: 그사이 저장된 상태가 바뀌었거나, `requestId` 없이 `patchState`가 다른 값을 넣으면 앞의 것을 이어 보내지 않고 새 거래로 가요.
- **그래서 witness로 들어가는 값만 바꿔 누르면 앞의 값이 나갈 수 있어요.** 점수는 인자이고 이름은 witness로 들어가는 순위표를 생각해 보세요. "가"로 누르고 지갑에서 거절한 뒤 "나"로 바꿔 누르면 "가"가 올라가요. 결과는 `ok: true`이고, **이름이 앞의 것이라는 말도 없어요**(가짜 체인에서 돌려 봤어요). 앞의 것이 들어갔는데 결과를 못 들었으면 "나"는 한 번 멈춰요(`already-done`).
- **`requestId`에 넣을 것:** 다르면 다른 요청이어야 하는 값 모두예요. 인자 가운데 사람이 고른 값과, witness로 들어가는 값을 함께 넣으세요: `deposit:${roomId}:${amount}`, `score:${score}:${name}`. 이름을 주면 인자는 보지 않으니 인자의 값도 빠뜨리지 마세요. 난수나 지금 시각처럼 누를 때마다 새로 만드는 값은 넣지 마세요. 글이 길면 그 글의 해시를 넣으세요.
- 결과를 들은 뒤에 같은 이름으로 누르면 새 요청이에요. 평생 한 번은 [`once()`](#once-어느-기기에서든-한-번)예요.
- `batch(calls, { requestId })`와 `steps` 안에서도 같아요. 1~200자이고, 이름은 그대로 적히지 않아요(지문만).

### 요청에 넣을 값: `patchState`

```ts
await room.callTxWith({ patchState: (s) => ({ ...s, amount }) }).deposit(id);
```

- 회로가 비공개 상태에서 금액이나 새 비밀을 읽으면 이것으로 넣으세요. 앱이 먼저 저장하고 부르면, 앞 요청이 열려 있을 때 그 결과를 저장하지 못해요(`landed-but-changed`).
- 지금 저장된 값의 사본을 받아 새 상태 전체를 돌려줘요. 앞 요청이 끝난 뒤에 돌고, 앞 요청이 열려 있으면 돌지 않고 `previous-call-open`이에요.
- 나중에 다시 필요한 값(약속을 여는 금액이나 솔트)은 앞의 것을 덮지 마세요. [약속마다 하나씩](#앱이-만드는-비밀을-잃지-않기) 남겨요. 거절한 요청이 늦게 들어가면 앞의 값이 있어야 해요.
- **보내지 못해도 넣은 값은 남아요.** 다른 기기가 이어 쓰고 있어서 멈춘 누름(`changed-elsewhere`)이나 백업이 준비되지 않아 멈춘 누름만 값을 쓰지 않아요(I770). 두 번 돌려도 같은 결과여야 해요. 새 비밀은 함수 밖에서 만드세요. 다르면 `app-bug`이고 보내지 않아요.
- 넣은 값도 요청보다 먼저 백업에 담겨요. `requestId`와 함께 쓰면 이어 보내는 요청은 첫 누름의 값으로 가고, 답이 그렇게 말해요([위](#요청의-이름-requestid)).

### 종류가 다른 계약 여럿: `providers`

```ts
const zk = new FetchZkConfigProvider(new URL('/escrow', location.href).href, { fetchFunc: fetch.bind(globalThis) });
await cg.join({ ...escrow, providers: { zkConfigProvider: zk, proofProvider: httpClientProofProvider(PROOF_URL, zk) } });
```

- `fetchFunc`를 빼면 midnight-js 6.0.0은 브라우저에서 `Illegal invocation`으로 회로 키를 못 받아요(Chromium 158에서 둘 다 돌려 봤어요).
- 회로 키는 계약 종류마다 달라요. 세션을 하나 더 열지 말고 이렇게 주세요. 그래야 **백업과 복구 코드가 하나**예요.
- `join`, `joinAsNew`, `deploy`, `replaceAuthority`에서 받아요. 이 둘만 받아요. 지갑과 저장소는 세션의 것이에요. 증명기는 자기를 만든 회로 키에 묶여 있으니 둘을 함께 주세요.

**계약에서 다른 계약을 부를 때.** `providers`에 midnight-js의 `contractModuleProvider`를 함께 주면 돼요. 저장하는 것은 앱이 부른 계약의 비공개 상태예요. 안 주면 `app-config`로 멈추고 아무것도 보내지 않아요. **해 본 것:** compactc 0.37.0으로 만든 계약 둘, 진짜 거래 만들기에 가짜 체인·증명·지갑. 한 번 부르기, 이어서 두 번, 묶음 하나에 두 번, 들어간 뒤 연결이 끊긴 것까지 상태가 남았어요. **안 해 본 것:** 진짜 증명과 노드, 불린 쪽도 비공개 상태를 가진 경우.

### 상태의 모양이 바뀐 새 판: `version`, `migrate`

```ts
await cg.join(spec, { version: 2, migrate: (old, from) => ({ ...old, votes: [] }) });
```

- 모양을 바꿀 때마다 `version`을 1씩 올려요. 번호 없이 저장된 데이터는 `0`이에요. `migrate`는 저장된 번호(`from`)를 받아 새 모양 전체를 돌려줘요.
- **열린 요청이 없을 때만** 한 번 돌아요. 앞 요청이 열려 있으면 `join`은 잠깐 기다린 뒤 `previous-call-open`으로 끝나고 바꾸지 않아요. 문장이 언제 새로 고칠지 말해요(거절된 요청이면 최대 12분쯤). 앞 요청이 사람을 기다리면(`landed-but-changed` 등, I244) 기다리지 않고 그 코드와 `acknowledge()`를 줘요: "확인"을 누르고 새로 고치면 바꿔요. 던지거나 빈 값을 주면 저장된 것은 그대로이고 `app-bug`예요.
- 번호가 더 낮은 페이지(열어 둔 옛 탭)는 쓰지도 보내지도 않아요: `app-outdated`이고, 새로 고치면 돼요. 옛 백업을 복구해도 다음 누름 전에 바꿔요.
- 처음 참여하거나 배포할 때도 번호를 줘요: `joinAsNew(spec, state, { version: 2 })`, `deploy({ …, version: 2 })`.

### 비공개 상태에 넣을 수 있는 값

- 평범한 객체와 배열, 문자열, 수, `bigint`, `Uint8Array`, `Map`, `Set`, `Date`, `URL`, `RegExp`, `Buffer`, 다른 숫자 배열(`Float64Array` 등), `NaN`, `Infinity`. 공식 저장소가 돌려주는 그대로 돌아와요. `Map`과 `Set`은 넣은 순서가 달라도 다른 값이에요. 배열에 따로 붙인 속성(`arr.name = …`)은 남지 않아요.
- 넣을 수 없는 것: 클래스 인스턴스, 함수, `BigInt64Array`, `ArrayBuffer`, 잘못된 `Date`, 객체 안의 `undefined`(칸을 지우거나 `null`로), 자기를 다시 가리키는 객체. 참여하거나 저장할 때 `app-config`나 `JournalValueError`로 말하고, 아무것도 쓰거나 보내지 않아요.

### 지갑이 주는 계정의 표기

할 일은 없어요. 지갑이나 SDK의 새 판이 같은 공개키를 다른 글자(hex, bech32m)로 줘도 같은 계정으로 알아봐요: 저장소 이름을 키의 바이트와 망으로 지어요(I281). 망이 다르면 저장소도 달라서, 앱이 두 망을 오가도 저마다 이어져요.

## 백업과 복구

`makeBackup()`은 `{ ok: true, file, code, advice }` 또는 `{ ok: false, advice }`, `restoreBackup(file, code)`는 `{ ok, advice, report? }`를 줘요. 둘 다 던지지 않아요. `makeBackup()`은 아무것도 서버로 보내지 않아요. `restoreBackup()`은 앱이 `backupStore`를 줬으면 되찾은 뒤에 이 기기의 백업을 그 저장소에 써요(암호화된 채로). `report`는 개발자 로그용이에요(키와 상태 해시, 데이터와 코드는 없음).

### 파일에 드는 것

- **비공개 상태 전부, 계약 관리용 서명 키, 아직 끝나지 않은 요청과 배포**예요. 서명 키를 넣는 까닭: 새 기기에서 계약을 관리할 권한을 잃는 것도 손실이기 때문이에요. 그 대신 **파일과 코드를 함께 가진 사람은 그 계약의 관리 권한도 가져요.** 기기에 이미 다른 서명 키가 있으면 바꾸지 않고 문장에서 말해요.
- 요청 도중에 만들어도 돼요. 복구한 기기가 체인에 물어, 들어갔으면 새 상태를 저장하고 기한이 지나면 버려요.
- 담을 수 없는 데이터가 있으면 조용히 빼지 않아요. 하나도 못 담으면 파일을 주지 않고 까닭을 말해요. 일부만 담았으면 파일을 주고 `backup-partial`이라고 말하고, 백업 알림은 그대로 남아요.

### 복구 코드

- 28글자(4글자씩 7묶음)예요. 숫자와 대문자만 쓰고 헷갈리는 `I`, `L`, `O`, `U`는 없어요. 앞 24글자는 임의 값(120비트)이고 뒤 4글자는 오타 검사용이에요. 대소문자·빈칸·줄바꿈·하이픈은 어떻게 쳐도 돼요. `O`는 0, `I`와 `L`은 1로 읽어요.
- 오타는 `backup-code-typo`, 바르게 쳤지만 이 파일의 코드가 아니면(또는 파일이 손상됐으면) `backup-code-other`로 갈라 말해요. 뒤의 둘은 봉인만 보고는 가를 수 없어요.
- **기기와 지갑 계정마다 하나예요.** 첫 파일과 함께 저장되고, 그 계정의 그 뒤 파일은 모두 같은 코드로 열려요. 그래서 옛 파일도 계속 열려요. 파일 하나에는 그 지갑 계정의 데이터만 들어요. **같은 기기에서 지갑 계정을 바꿔 쓰면 계정마다 파일과 코드가 따로 필요해요.**
- 어느 코드가 어느 파일의 것인지는 **파일 이름의 네 글자**로 알 수 있어요. 코드에서 뽑은 글자라 코드가 같으면 어느 기기에서 만든 파일이든 같고, 계정이 다르면 거의 늘 달라요(우연히 같을 확률 약 백만분의 일). 지갑 주소에서 뽑지 않아서 이름만 보고는 누구 것인지 알 수 없고, 네 글자로 코드를 맞출 수도 없어요. 화면에 코드를 보일 때 파일 이름을 함께 보이세요.
- **새 기기는 복구에 쓴 코드를 이어 써요.** 그래서 한 사람에게 코드가 하나로 남아요. 이미 제 코드로 파일을 만든 적 있는 기기에 복구하면 그 기기의 코드가 그대로이고, 문장이 "방금 넣은 코드는 방금 쓴 파일에 계속 필요해요"라고 말해요.
- 이 기기에서 코드를 읽을 수 있는 사람: 이 사이트에서 코드를 돌릴 수 있거나 이 브라우저 프로필을 읽을 수 있는 사람이에요(데이터도 이미 읽을 수 있어요). 코드는 저장소에 암호화해 두지만, 여는 열쇠인 기기 비밀이 곁에 평문으로 있어요. 오류·로그·문장·일지·`cg.guard`의 진단과 지원 묶음에는 코드가 없어요.

### 자동 백업

- **사람이 켜야만 해요.** 백업 버튼(`cg.setUpBackup()`, 이 길만 쓰려면 `{ with: 'window' }`)을 누르면 브라우저가 폴더를 고르는 창을 열어요. 버튼 곁에 "백업을 둘 폴더를 골라 주세요"라고 적어 주세요. 브라우저는 누른 직후에만 창을 열어요. 결과는 백업 버튼과 같은 `{ ok, advice, code }`예요. `cg.stopKeepingBackup()`이 끄고, `cg.autoBackup()`은 `'unavailable'`·`'off'`·`'on'`·`'empty'`(켰고 아직 못 씀)·`'paused'`(허락이 다시 필요함)·`'lost'`(폴더가 없어짐)·`'other'`(다른 기기가 이어 씀)를 줘요. 뒤의 셋이면 이 버튼을 다시 보여 주세요.
- **언제 쓰나:** call-guard가 저장된 상태나 서명 키를 바꿨을 때, 그리고 요청이나 배포를 지갑에 넘기기 직전이에요. 앱이 `cg.vault`나 `cg.providers.privateStateProvider`로 직접 바꾼 것은 저절로 쓰지 않아요([아래](#앱이-저장된-데이터를-직접-바꿀-때)). `backup: 'remind'`면 넘기기 전에 1.5초까지만 기다리고, 늦으면 그대로 보내고 파일은 뒤따라 써요. 끝내 못 쓰면 `backup-stale`이 와요. 이때는 파일 때문에 요청이 실패하지 않아요. 기본(`'first'`)은 [위](#advicecode)에 있어요.
- **기기마다 파일이 하나예요.** 이름은 `<name>-네 글자-12글자-기기 8글자.cgbackup`이에요. 12글자는 복구 코드에서 뽑아서 지갑 주소를 알 수 없어요. 한 폴더에 여러 계정, 여러 앱, 여러 기기의 파일이 함께 있어도 돼요. 기기는 제 파일만 쓰고 남의 파일은 읽기만 해서, 동기화 프로그램이 늦게 나르거나 순서를 바꿔도 다른 기기의 백업을 덮어쓰지 않아요(I290).
- **브라우저 프로필을 통째로 복사해 두 곳에서 함께 쓰지 마세요.** 복사한 둘은 파일 이름이 같아요. 알아본 쪽이 새 파일을 만들지만, 둘이 같은 때 처음 썼고 동기화 프로그램이 한쪽만 남기면 다른 쪽 백업은 그 기기를 다시 열 때까지 폴더에 없어요.
- **어디에 두나:** 동기화되는 폴더 안에 폴더를 하나 만들어 고르게 권하세요. call-guard는 어디로도 올리지 않아요. 복구 코드는 폴더와 다른 곳에 적어야 해요: 파일이 새어도 코드 없이는 못 열어요.
- **다른 기기가 이어 썼으면** 그 기기의 파일이 이 폴더에 도착한 뒤 첫 요청부터 `changed-elsewhere`로 멈춰요. 백업 버튼이나 `takeOver()`를 누르면 그 데이터를 가져와 여기서 이어 가고, 서로 갈라졌으면 어느 쪽으로 할지 물어요. 도착하기 전에는 알 길이 없어요.
- **읽을 수 없는 파일이 있으면**(동기화되는 중이거나 손상됨) 한 번 멈추고 `backup-gap`으로 물어요. 다시 누르면 그 파일 없이 나가요. 예전 것이라고 하지 않아요.
- **새 기기에서 되찾기:** 앱에 `backupStore`가 없으면 버튼에서 부른 `cg.restoreBackup(null, 코드)`이 폴더를 고르는 창을 열고, 그 안에서 가장 나중까지 이어 쓴 백업을 가져와요. 파일 하나를 골라 `cg.restoreBackup(file, 코드)`로 해도 돼요.
- **안 쓰는 기기의 파일은 남아요.** 다른 데 없는 것이 들어 있을 수 있어서 스스로 지우지 않아요. 새 기기에서 다 되찾은 것을 본 뒤에 사람이 지우면 돼요.
- **허락:** "이번만 허용"이면 이 사이트의 탭을 다 닫을 때 풀려요. 그러면 `auto-backup-paused`가 오고, 버튼을 누르면 같은 폴더로 이어 가요. 폴더를 지우거나 옮겼거나 브라우저가 폴더를 열지 못하면 `auto-backup-lost`가 오고, 버튼을 누르면 폴더를 다시 골라요. 이 기기가 백업을 넣은 폴더에 백업이 하나도 없을 때도 같아요(빠진 디스크의 빈 자리일 수 있어서 거기에 쓰지 않아요). 백업이 돌아와 있으면 창 없이 이어 가요.
- **되는 곳:** 페이지에서 폴더 창을 여는 브라우저(컴퓨터의 Chrome·Edge 86부터)예요. Firefox와 Safari는 안 돼서 파일을 손으로 받아요. 실제 폴더 창과 허락 창, 실제 동기화 프로그램은 아직 시험하지 않았어요([LIMITS](LIMITS.md) 32).
- 브라우저가 저장소를 지킨다고 약속하지 않았으면(`navigator.storage.persisted()`가 `false`) `backup-missing`·`backup-stale` 문장이 "스스로 지울 수 있어요"를 덧붙여요.

### 앱이 저장된 데이터를 직접 바꿀 때

- `cg.vault`와 `cg.providers`로 쓰는 `set()`은 앱이 읽지 않은 저장된 상태를 덮지 않아요: `VaultUnreadOverwriteError`(`app-bug`)이고 바뀐 것은 없어요. 먼저 `get()`이나 `open()`으로 읽거나 `update()`를 쓰세요. 첫 값은 `joinAsNew()`로만 만드세요.
- **앱이 직접 저장한 것은 바로 백업되지 않아요(이 판의 결함).** `cg.vault`나 `cg.providers.privateStateProvider`로 쓴 값은 다음 요청, 참여, 복구 전까지 어느 백업에도 없어요. 페이지를 다시 열 때도 들어가고, 저장소나 폴더면 페이지를 숨겼다가 다시 볼 때도 들어가요. 그 전에는 `onBackup`도 말하지 않아요. 그 사이에 기기를 잃으면 그 값은 없어지고, 복구는 빠진 것이 있다고 말하지 않아요. **피하는 길:** 저장한 바로 뒤에 `await cg.recover()`를 부르세요. 저장소나 폴더면 곧 백업을 다시 쓰고, 손으로 받는 파일이면 `backup-stale`, 백업이 아직 없으면 `backup-missing`이 와요. `recover()`는 백업을 다 쓰기 전에 끝나요. 값의 공개 절반을 남에게 넘기는 것처럼 되돌릴 수 없는 일 앞에서는 백업 버튼(`cg.setUpBackup({ showCode, ask, saveFile })`)을 누르게 하고, `ok`가 참인 것을 본 뒤에 하세요. 그때는 이미 담겨 있어요. 가짜 체인에서 저장소, 폴더, 손으로 받는 파일로 확인했어요. 이 확인의 로그는 저장소에 없어요.
- `await cg.undoChange(spec)`은 앱이 마지막으로 바꾼 것을 되돌려요. 저장된 값을 덮은 공식 가져오기(`importPrivateStates`, `conflictStrategy: 'overwrite'`)도요(I650). 한 번 더 부르면 다시 앞으로 가요. 요청이 열려 있거나 그 뒤에 요청이 들어갔으면 `false`예요. 바로 그때 다른 탭에서 요청이 시작됐으면 답이 30초까지 걸릴 수 있어요(I710). 서명 키를 덮은 가져오기는 되돌리는 함수가 없어요. 앞의 키 하나는 `cg.vault.keptSigningKey(주소)`에 남아요.
- **공식 내보내기 파일(`exportPrivateStates`)로 다른 기기에 옮기면** 비공개 상태만 가요. 예외가 하나 있어요: `replaceAuthority`가 `authority-checking`인 동안 만든 파일에는 **그 계약의 다음 관리 서명 키**도 들어 있어요. 그런 파일은 남에게 주지 말고, 교체가 끝난 뒤에 새로 만드세요. `steps()`를 어디까지 했는지, 결제, 끝나지 않은 요청은 안 들어 있어서, 새 기기는 끝낸 단계를 또 보내요. 기기를 옮길 때는 call-guard의 백업을 쓰세요.

### "백업됐다"는 말의 뜻

이 길이 아는 것은 "지금 저장된 것이 다 든 파일을 이 기기에서 만들었거나, 그런 파일로 복구했다"까지예요. 파일을 저장했는지, 코드를 적었는지, 아직 갖고 있는지는 몰라요. 그래서 어떤 문장도 "백업돼 있어요"라고 하지 않아요. `onBackup`은 첫 참여 뒤, 그리고 call-guard가 저장된 상태나 서명 키를 바꿀 때마다(앱이 직접 바꾼 것은 다음 요청이나 `cg.recover()` 뒤에) `backup-missing`이나 `backup-stale`을 주고, 만든 파일에 다 들어 있으면 `null`을 줘요. 파일에 실린 요청이 끝나서 바뀐 상태는 그 파일로도 되찾으니 다시 알리지 않아요. 파일을 건넨 바로 그 순간에 페이지가 죽으면 알림이 한 번 더 올 수 있어요(파일 없이 알림만 꺼지는 것보다 나아서 그렇게 했어요). 사람이 확인하고 싶으면 저장한 파일을 이 기기에서 다시 골라 코드를 넣어 보면 돼요: `backup-same`이면 둘이 맞아요.

### 복구 결과

| `advice.code` | `ok` | 언제 | 이 기기의 데이터 |
|---|---|---|---|
| `restored` | 예 | 새로 넣었거나 더 새 상태로 바꿈. 가던 요청이 있으면 이어서 확인함 | 바뀜 |
| `backup-same` | 예 | 파일에 든 것이 이미 다 있음 | 그대로 |
| `backup-older` | 예, 하나만 아니요 | 이 기기가 파일보다 새것임. 또는 갈라진 둘 중 이 기기의 것을 골랐음. 파일에 실린 요청의 결과를 체인이 아직 말하지 않으면 `ok: false`이고, 언제까지 기다렸다가 다시 누르면 되는지 말함(I272) | 그대로 |
| `backup-parted` | 아니요 | 둘이 갈라졌거나 어느 쪽이 새것인지 알 수 없음. 나머지를 복구했으면 그것도 말함. **같은 복구를 한 번 더 누르면** 백업의 것으로 바꾸고(`restored`) 이 기기의 것은 따로 둬요(I244). **백업 버튼(`setUpBackup()`)을 누르면** 이 기기의 것으로 이어 쓰고 백업의 것을 따로 둬요(I271). `ask`를 준 백업 화면은 1과 2 중에 고르게 해요. 결제와 단계의 기록은 끝난 것을 아는 쪽을 남겨요 | 갈라진 것은 그대로, 나머지는 바뀜 |
| `restore-unfinished` | 아니요 | 도중에 끊기거나 쓰지 못함. 같은 파일로 한 번 더 | 값마다 원래 것이거나 파일의 것(반만 써진 값은 없음) |
| `backup-unreadable` | 아니요 | 백업 파일이 아니거나 손상됨. 0.2.0보다 앞선 판이 만든 것이면 그렇게 말함 | 그대로 |
| `backup-code-typo`, `backup-code-other` | 아니요 | 위 "복구 코드" | 그대로 |
| `backup-other-account`, `backup-other-network` | 아니요 | 다른 지갑 계정이나 다른 망의 파일. 망이 새로 시작되기 전의 파일이면 그렇게 말함 | 그대로 |
| `previous-call-open` | 아니요 | 이 기기에서 요청이나 다른 탭의 복구가 가는 중. 끝난 뒤 다시 | 그 데이터는 그대로 |
| `refused-landed` | 아니요 | 거절됐다던 요청이 이 기기에 들어와 있음을 먼저 말함. 그래도 하려면 한 번 더 | 그대로 |
| `network-down` | 아니요 | 망을 물을 수 없음 | 그대로 |

- 복구는 이 기기의 호출이 하나도 없을 때만 시작하고, 복구하는 동안 누른 호출은 기다려요(탭 사이도).
- 같은 지갑 계정의 다른 앱이나 다른 계약의 파일도 코드가 맞으면 들어가요(이 앱의 데이터는 그대로). 지금 쓰는 계약의 데이터가 파일에 없으면 `restored`의 문장이 그렇게 말하고 다른 파일을 권해요.
- 복구가 도중에 끊기면(탭이 죽음) 다음 시작 때 `onBackup`이 `restore-unfinished`를 말해요. `join()`은 그 데이터가 아직 없을 때만 그렇게 말하고, 있으면 붙어요. 이때 "새로 참여"를 권하지 않아요. 이 말은 그 복구가 쓰려던 데이터에만 해요. 코드가 틀렸거나 파일이 안 열린 복구는 이 표시를 남기지 않아요.
- **"처음 참여"를 잘못 눌렀으면** 그 뒤로 아무 요청도 안 들어가고 앱도 데이터를 안 바꿨을 때만, 복구가 파일의 데이터로 바꿔요(`restored`). 새로 만들었던 데이터는 이 기기의 기록에 남겨 둬요. 그 뒤에 무엇이든 했으면 `backup-parted`예요.
- 비공개 데이터가 없는 기기의 `join()`(`state-missing`)은 **먼저 백업으로 복구, 정말 처음일 때만 새로 참여**를 권해요.

## 지키는 것

1. **보낸 뒤 탭이 닫히거나 새로고침되거나 죽어도**, 다음에 열 때 체인을 보고 새 비공개 상태를 저장해요(`saved`). 일반 SDK는 여기서 잃을 수 있어요. 우리가 Preview에서 일부러 끊은 12번은 모두 잃었어요(`test/logs/preview-RESULT.md`, 0.1.0 이전 시험).
2. **보내기 전에 끊기면** 다음에 열 때 버리고(`did-not-land`, `sendAgain: true`), 상태는 그대로예요.
3. **체인 답을 기다리는 동안 같은 요청을 다시 보내지 않게** 해요(`checking`·`offline`·`previous-call-open`은 `sendAgain: false`. Node에서는 앞에서 가는 것이 **다른** 요청이면 `previous-call-open`이 참이에요(I761). 결제만은 `checking`에도 참이에요: 다시 눌러도 같은 거래가 나가요). 앱이 버튼을 끄지 않아 사람이 바로 또 눌렀어도, **새로 고치거나 껐다 켠 뒤에** 눌렀어도, 같은 요청이 이미 들어갔으면 한 번 멈추고 말해요(위 표). 앞 요청이 아직 안 보이면 `previous-call-open`으로 보내지 않아요.
4. **비공개 데이터가 없는 기기에서 조용히 새 비밀로 시작하지 않아요**(N1). 공식 예제의 `existing ?? fresh`가 하는 일을 막아요.
5. 같은 비공개 상태에 두 탭이 동시에 보내면 하나만 가요. 저장소 쓰기도 탭 사이에 잠가요.
6. 다른 계정·다른 네트워크에서 하던 요청을 이 계정에 저장하거나 지우지 않아요.
7. **지갑이 거절했다고 답해도 그 요청을 잊지 않아요**(I35 S8). 일지에 남겨 TTL+여유까지 체인에서 정하고, 사람이 다시 누르면 앞 요청이 들어갔는지 먼저 물어요. 들어갔으면 보내지 않고 `refused-landed`(한 번만 셈), 내장 살피기나 다음 시작이 먼저 알아챘어도 그 사실을 일지에 남겨 두었다가 **다음 누름을 한 번 멈추고** 알려요(`onChange`로 이미 보였어도 그래요; ACCEPTANCE-RC3 #1). 거절 뒤 **바로** 다시 누르면 앞 거래가 아직 블록으로 가는 중일 수 있어서, 새 요청의 증명은 그대로 하되 보내기 직전에 거절부터 30초가 찰 때까지 앞 요청을 계속 물어요(ACCEPTANCE-RC3 #2; devnet에서 보이기까지 13–23초). 진짜 거절이면 그 나머지 시간만 더 걸려요. 그보다 늦게 들어가 둘 다 들어갔을 수 있으면 `double-landing`으로 사람에게 넘겨요.
8. **지갑이 `submitTx`에 끝내 답하지 않아도** 거래가 체인에 보이면 저장까지 끝내요([INVARIANTS](INVARIANTS.md) I49). 기다리는 동안 다른 탭도 그 요청을 정리할 수 있어요.
9. **기기를 잃거나 저장소가 지워져도** 백업 파일과 복구 코드가 있으면 파일을 만든 때의 데이터를 되찾아요. 파일을 만든 때 가던 요청은 복구한 기기가 체인에 물어 끝내요(I51–I53). 복구가 도중에 끊겨도 원래 있던 데이터를 잃지 않고, 같은 파일로 다시 하면 끝나요.

10. **`cg.deploy`로 배포하다 끊겨도** 다음에 열 때 "배포됨(주소)" 또는 "배포되지 않음"으로 끝나고, 배포됐으면 서명 키와 첫 비공개 데이터가 이 기기에 있어요(I60–I65, [계약 배포](#계약-배포)). 지갑이 거절한 배포를 이 기기에서 그대로 또 누르면 같은 계약을 이어 가서 둘이 되지 않아요(I73). 데이터, 인자, 코드, 키를 바꿔서 누르면 둘이 될 수 있어요(아래 "지키지 않는 것" 1).
11. **회로에 `once()`를 넣은 요청은** 다른 기기에서 누르든 저장소를 지운 뒤에 누르든 한 번만 들어가고, 증명하기 전에 알려 줘요(I70–I72, [once()](#once-어느-기기에서든-한-번)).

## 지키지 않는 것

1. **`cg.deploy`를 거치지 않은 배포는 지키지 않아요.** `deployContract(cg.providers, …)`로 배포하면 끝까지 갔을 때 서명 키와 첫 상태가 vault에 남지만, 도중에 끊기면 일반 SDK와 같아요. `cg.deploy`를 써도 남는 것:
   - 다른 기기에서 한 배포나, 저장소를 지운 뒤의 앞 배포는 몰라요.
   - 비공개 상태를 안 준 배포에서 계약이 비공개 상태를 만들어 내면 보내지 않아요(저장할 이름이 없어서. `app-config`).
   - 증명이나 수수료 맞추기가 1분 넘게 답하지 않으면 호출과 똑같이 `not-sent-yet`과 `cancel()`이 `onChange`로 와요(I54). 그만두면 보내지 않고 바로 다시 배포할 수 있어요. 지갑이 그때 묶어 둔 수수료 동전은 call-guard가 풀지 못해요(devnet의 시험 지갑에서는 다섯 번 되풀이하자 그 지갑을 새로 켤 때까지 수수료가 모자랐어요).
   - 지갑이 한 번 받아 간 배포는 뒤에 거절해도, 들어가거나 유효 시간 + 2분이 지날 때까지 새 배포를 막아요.
   - 거절한 배포를 다른 데이터·인자·코드·키로 다시 배포했는데, 거절한 것이 30초보다 늦게 들어가면 계약이 둘 생겨요. 둘 다 주소를 알려 줘요. 그대로 다시 누른 것이면 하나예요(I73).
   - 읽을 수 없는 배포 기록이 있으면 새 배포를 막아요. 앱 쪽에서 `cg.deployGuard`로 살펴야 해요.
2. **기기 비밀은 이 기기의 코드·사람에게 보호가 없어요.** 이 사이트에서 코드를 돌릴 수 있거나 이 브라우저 프로필을 읽을 수 있는 사람은 비공개 데이터와 복구 코드를 다 읽을 수 있어요. 브라우저 데이터를 지우면 비공개 상태·일지·비밀·복구 코드가 함께 사라지고, 남는 것은 백업 파일뿐이에요. 시크릿 창은 닫으면 지워지고, Safari는 한동안 안 쓴 사이트 저장소를 지울 수 있어요.
3. **다른 저장소(예: 앱이 쓰던 `levelPrivateStateProvider`)에 있던 비공개 상태는 옮겨 오지 않아요.** 이 계약의 것이 보이면 참여를 멈추고 그렇게 말해요. `oldStores`에 안 적었고 읽을 수도 없으면 `state-missing`으로 보여요. 이 판은 옮겨 오지 않아요([이미 쓰던 앱에 넣을 때](#이미-쓰던-앱에-넣을-때)).
4. **사람이 정할 결과를 대신 정하지 않아요.** 문장과 "이 기기의 데이터로 계속하기"(`acknowledge()`)만 줘요. 체인의 것에 맞춰 데이터를 바꾸는 일(`cg.guard.resolve`)은 시작 길 밖이에요. `device-secret-changed`와 새로 만들어진 네트워크의 `store-other-network`는 사람이 `setAside()`로 넘어가요(위의 "시작을 못 하면"). 새로 만들어진 네트워크에서는 옛 백업을 못 써요.
5. `joinAsNew()`를 사람의 "처음 참여" 없이 부르면 4번 보호가 사라져요. 이전 기기가 있던 사람이면 새 비밀로 시작해 예전 것을 못 써요.
6. **페이지 하나는 계정 하나예요.** 지갑의 계정을 바꾸고 누르면 보내지 않고, 어느 계정으로 돌아가야 하는지 말해요(`other-account`, `sendAgain: true`). 바꾼 계정으로 하려면 새로 고치거나 `startCallGuard`를 다시 불러요. 지갑이 바꾼 것을 알려 주지 않아서 묻는 것이라, `wallet`을 주지 않고 `walletProvider`가 처음 받은 키를 그대로 돌려주면 알 수 없어요.
7. **지갑 거절의 `sendAgain: true`는 이 기기, 이 일지에서만 맞아요.** 0.1.1-rc2 적대적 검토(2026-12-22) 1번(지갑이 "거절"이라고 답한 뒤 그 요청이 들어갈 수 있음)은 S8에서 고쳤어요(`not-sent` 대신 `wallet-refused`). 다른 기기·다른 도구·지운 일지로 다시 보내면 앞 요청을 묻지 못해 두 번 들어갈 수 있어요. `type` 없는 `{ code: 'Rejected' }`(진짜 DApp connector 오류가 아님)는 거절로 읽지 않고 `checking`(기다림, `sendAgain: false`)이에요. 앱이 확실히 안 보낸 것을 알면 `NotSentError`를 던지면 돼요. 같은 일지에서도 거절된 요청이 30초보다 늦게 들어가면 둘 다 들어갈 수 있어요(그때는 `double-landing`; 잰 숫자는 [LIMITS](LIMITS.md) 24). **페이지가 하나도 열려 있지 않을 때 지갑에서 거절한 것은 아무도 못 들어요.** 다시 열면 그 요청을 한 번 더 지갑에 넘기니, 지갑이 또 물으면 다시 거절하면 돼요.
8. **"같은 요청을 또 누른 것"은 이 기기, 이 일지에서, 인자가 그대로일 때만 알아봐요.** 아래에서는 앞 요청을 모르니 둘 다 보낼 수 있어요. 두 번 하면 안 되는 일은 계약이 막아야 해요: 회로에 [`once()`](#once-어느-기기에서든-한-번)를 넣거나 nullifier를 직접 만들어요. `once()`를 써도 남는 것: 인자가 달라도 이름이 같으면 같은 요청이에요. 동시에 눌러 진 쪽의 기록은 유효 시간 + 2분(약 12분)까지 남아서, 그동안 그 비공개 상태의 다른 요청과 백업 복구는 기다려야 해요.
   - 다른 기기나 다른 브라우저에서 누른 것, 저장소를 지운 뒤에 누른 것.
   - 앱이 누를 때마다 새로 만드는 인자(임의 수, 지금 시각)가 섞인 요청: 매번 다른 요청으로 보여요. 앱이 [`requestId`](#요청의-이름-requestid)로 이름을 주면 같은 요청으로 알아봐요.
   - `createCallGuard`에 `holdUntold: false`를 준 앱(보내고 `earlier.sameRequest`로 말해요), 표시를 남기지 않아요.
   - 거꾸로, **일부러 똑같은 요청을 하나 더 하려는 사람**은 앞 요청의 결과를 못 들었을 때 한 번 더 눌러야 해요. 인자가 아니라 비공개 상태나 witness로만 달라지는 요청도 같아 보여서 한 번 멈춰요. 지갑이 거절한 뒤라면, 비공개 상태에 없이 witness로만 들어가는 값은 멈추지 않고 앞의 것이 나가요([`requestId`에 넣을 것](#요청의-이름-requestid)).
9. **그만둔 요청의 뒷정리는 지갑 몫이에요.** 그만두면 보내지 않지만, 증명 서버는 하던 증명을 끝까지 하고, 지갑 창은 저절로 닫히지 않아요. 지갑이 그 거래에 쓰려고 잡아 둔 코인을 바로 놓지 않으면 다음 요청이 잔액 부족으로 멈출 수 있어요(midnight-wallet#705). 풀리는 때는 지갑이 정해요. 몇 시간이 걸릴 수도 있어요: 원장의 기본값으로 잡아 둔 DUST의 유예가 3시간(`dustGracePeriodSeconds` 10800, ledger-v9에서 읽은 값)이고, 진짜 지갑으로 재지는 않았어요. 그때까지 `not-enough-funds`는 돈이 없다는 뜻이 아닐 수 있어요. 데이터는 그대로이고, 풀린 뒤에 다시 누르면 돼요. 얼어 있는 다른 탭의 요청은 그만둘 수는 있어도, 그 탭이 깨어나거나 닫힐 때까지 다음 요청을 누를 수 없어요.
10. **백업이 되찾지 못하는 것.**
   - 마지막 백업 파일 뒤에 바뀐 데이터와 그 뒤에 보낸 요청, 백업한 적 없는 데이터. 그 뒤에 보낸 요청은 새 기기가 모르니 또 누르면 두 번 갈 수 있어요(8번과 같이 계약이 막아야 해요).
   - 새 기기는 받은 파일이 가장 새것인지 늘 알지 못해요. 옛 파일을 복구해도 그 뒤의 일은 `restored`가 말해 주지 못해요. 체인과 안 맞으면 붙을 때나 호출할 때 드러날 수도 있지만, 늘 그렇지는 않아요.
   - 같은 백업을 두 기기에 복구해 둘 다 쓰면 데이터가 갈라져요. 합치는 길은 없고, 그 뒤 서로의 파일은 `backup-parted`예요. 한 번 더 복구하면 그 파일의 것으로, 백업 버튼을 누르면 이 기기의 것으로 이어 써요. 요청 도중에 만든 파일을 옮긴 뒤 두 기기가 그 요청을 저마다 끝내기만 한 것은 갈라진 것이 아니에요(I167, I271).
   - **한 번에 한 기기에서만 쓰세요.** 새 기기에서 이어 쓰다가 옛 기기로 돌아와도, 그 사이 옛 기기에서 새 요청을 하지 않았으면 새 기기의 파일이 그대로 들어와요. 두 기기가 저마다 새 요청을 했을 때만 갈라져요.
   - 전에 참여한 사람이 `joinAsNew()`를 누르고 **요청까지 보낸 뒤에** 복구하면 `backup-parted`예요. 한 번 더 복구하면 백업의 데이터로 바꿔요. 요청을 보내기 전이면 복구가 파일의 데이터로 바꿔요.
   - (호출만의 이야기예요. 배포는 표시도 거절한 것도 파일에 들어가요.) 아직 확인 중이던 요청은 어느 요청인지와 누른 시각까지 실려요. 복구한 기기는 그 요청이 끝날 때까지 이어서 확인해요. 체인에 아직 없으면 **같은 요청을 다시 눌러** 같은 거래를 이어서 보낼 수 있어요(I152. 스스로는 안 보내요). 들어간 뒤에는 그 요청만 한 번 멈추고 다른 요청은 보내요. 지갑이 거절한 요청도 실려서, 복구한 기기가 똑같이 지켜봐요(I151). "결과를 아무도 못 들은 요청"이라는 표시(I50)는 파일에 싣지 않아요. 표시만 있으면 데이터는 싣고(그 요청이 돌려준 값은 안 실려요), 어느 데이터에 그런 요청이 있었는지만 적어서(`untold`) 만든 기기와 복구한 기기의 문장이 둘 다 말해요. **그래도 복구한 기기는 그 요청을 모르니, 같은 요청을 누르면 멈추지 않고 한 번 더 가요.** 데이터를 싣지 못하는 것은 이 기기에서 요청을 만들고 있는 동안(지갑에 넘기기 전)뿐이고, 그렇게 말해요(`previous-call-open`·`backup-partial`).
   - 실린 요청은 새 기기가 스스로 다시 보내지는 않아요. 체인에 보이면 저장하고, 기한이 지나면 버려요.
11. **복구 코드를 바꾸는 길이 없어요.** 코드가 새면 그 코드로 만든 파일을 지우게 하세요. 잃은 기기를 주운 사람은 그 기기의 코드를 알 수 있지만, 데이터를 보려면 그 기기나 파일이 있어야 해요. 코드를 잊었어도 백업을 준비한 기기가 있으면 거기서 백업 버튼을 눌러 다시 볼 수 있어요(`showCode`가 다시 불려요. 앱이 화면을 주지 않았으면 결과의 `code`에 있어요). 파일만 남고 코드가 없으면 아무도 못 열어요.
12. 백업과 복구는 네트워크가 있어야 해요(파일이 어느 망의 것인지 인덱서에 물어요). `@proof-kit/call-guard/portable`로 앱이 정한 비밀번호를 써서 만든 파일도 `restoreBackup(파일, 비밀번호)`이 열어요(한글·악센트 글자를 친 꼴이 달라도 돼요). 파일이 아주 커서 브라우저의 메모리가 모자라면 끝까지 읽지 못했다고 말해요. 깨졌다고는 하지 않아요.
13. **앱이 지갑 커넥터를 직접 부르는 것은 지키지 않아요**: `makeTransfer`, `makeIntent`(교환), `balanceSealedTransaction`, `submitTransaction`. 보내기는 [`cg.transfer`](#지갑에서-보내기-한-번만-transfer)로 하세요. 교환은 감싸는 것이 없어요. 답을 못 들었으면 다시 누르기 전에 지갑의 기록을 보게 하세요.

## 시험

| 시험 | 무엇 | 결과 |
|---|---|---|
| `node test/start.unit.ts` | 한 프로세스, 가짜 체인·지갑·SDK·`findDeployedContract`(6.0.0과 같은 순서). 옵션 검사, 배선, N1(빈 기기 `join` → 거부·쓴 것 0, `joinAsNew`는 한 번만·덮지 않음), 결과마다 권고 하나(9가지 결과 × 2개 언어), 성공·안 보냄·끊김 뒤 새로고침·대기·두 번째 호출 거부·만료·값 오류·`conflict`, 시작 실패(`StartError`: 지갑 잠김·비밀 바뀜·저장 못 함), `join` 실패 12가지(이름마다 제 권고), 없는 계약 주소, 다른 망의 저장소(F9), 지갑 거절 넷(전달 전 거절 → 다음 호출 감·만료 뒤 `refused-gone`, 전달 뒤 거절·착지 → `refused-landed`, 다시 누름 → `already-done`·안 보냄, 둘 다 착지 → `double-landing`), 답하지 않는 지갑(착지 → `ok`, 안 보임 → `checking`과 지갑을 확인하라는 문장, 뒤에 저장), 같은 요청을 또 누름(한 페이지에서와 새로 고친 뒤: 한 번 멈춤, 그다음은 보냄, 다른 인자·다른 회로는 바로 보냄, `recovered`·`onChange`는 알린 것으로 치지 않음, `acknowledge()`는 침), 잠긴 지갑이 거절한 이어 보내기 → 지갑을 열고 누르면 같은 거래가 감 | 26/26(문서의 코드 줄 수·형 검사 포함, `test/logs/start-unit.txt`) |
| `node test/start.kill.ts` | 자식 프로세스(디스크의 Level 저장소·파일 일지·파일 가짜 체인). 노드가 받은 직후 SIGKILL → 다음 시작 `saved`, 증명 중 SIGKILL → `did-not-land`(`sendAgain: true`), 블록 전 정상 종료(새로고침) → `checking` → 블록 뒤 `saved`. SIGKILL 뒤 다시 열어 같은 버튼을 누름 → 한 번 멈춤, 또 누르면 보냄; 다른 버튼은 바로 보냄 | 10회 × 3장면(`test/logs/start-kill.txt`, 기본 실행은 3회), 착지한 요청 분실 0, 두 번 셈 0, 모르고 두 번 보냄 0 |
| `node test/start.backup.ts` | 한 프로세스, 가짜 체인. 만들기·복구·기기마다 코드 하나, 요청 도중의 파일(보낸 뒤 기기를 잃고, 거래가 들어가고, 다른 기기에서 복구), 거절된 요청이 든 파일(I151), 못 담는 데이터(만드는 중인 요청·못 읽는 기록), 코드 오타와 다른 코드, 다른 계정·망·다시 만든 망, 두 탭, 끊긴 복구, 복구 결과 20가지 모양 → 권고 하나, 코드가 새지 않음(19곳) | 10/10(`7426b8c`, `test/logs/start-backup-unit.txt`) |
| `node test/start.backup.prop.ts` | 기기 셋에서 참여·요청·백업·복구·기기 잃음을 마구 섞은 모형 시험(fast-check). 새 데이터를 덮은 것 0, 가진 코드로 안 열리는 파일 0, 알림이 모형과 다름 0 | 1,000개 이야기, 13,526걸음 통과(`7426b8c`, `test/logs/start-backup-model.txt`; `npm test`는 120개) |
| `node test/start.backup.kill.ts` | 자식 프로세스와 디스크의 저장소. 백업과 복구의 걸음마다, 그리고 아무 때나 SIGKILL → 다시 열어 이어 감. 잃은 데이터 0, 같은 파일로 다시 하면 끝남 | 백업 9걸음 + 아무 때나 6번, 복구 24걸음 + 6번 모두 통과(`0decd78`, 그 뒤 `start/`는 그대로, `test/logs/start-backup-kill.txt`). `npm test`에는 없음(3분 반) |
| `node test/start.browser.ts` | 실제 Chromium, 프로필 둘, 진짜 IndexedDB·Web Locks·기기 비밀. START.md의 코드 그대로 만든 페이지에서 파일을 진짜로 내려받아 다른 프로필에서 고르고 코드를 쳐 넣음. 요청 도중의 파일, 브라우저 SIGKILL, 두 탭. 체인과 지갑은 가짜 | 8/8, 브라우저 SIGKILL 복구 중 10번·백업 중 5번(`7426b8c`, `test/logs/start-browser.txt`). `npm test`에는 없음 |
| `node test/start.backup.mutants.ts` | 일부러 망가뜨린 백업 코드를 위 시험이 잡는지 | 49/49 잡음(`7426b8c`, `test/logs/start-backup-mutants.txt`) |

| `node test/deploy.unit.ts`, `deploy.backup.ts`, `deploy.idb.ts` | 배포, 한 프로세스, 가짜 체인. 걸음마다 끊김, 또 누름, 안 들어감, 지갑 거절·무응답, 두 탭, 다른 계정·망, 못 쓰는 저장소, 키와 데이터가 새지 않음 / 백업과 다른 기기 복구, 끊긴 복구 / 시험용 IndexedDB에서 새로 고침 | 24/24, 15/15, 5/5 (`1a12bc3`) |
| `node test/deploy.prop.ts` | 배포의 모형 시험(fast-check): 기기 둘, 끊김, 거절, 백업, 복구를 마구 섞고 걸음마다 I60–I65를 봄 | `npm test`는 80개 이야기(`1a12bc3`) |
| `node test/deploy.kill.ts` | 자식 프로세스와 디스크의 저장소. 배포의 일곱 순간에 SIGKILL → 다시 열어 끝냄 | 7/7(`1a12bc3`) |
| `node test/deploy.mutants.ts` | 일부러 망가뜨린 배포 코드 51가지를 위 시험이 잡는지 | 51/51(`1a12bc3`, `test/logs/deploy-mutants.txt`) |
| `node test/once.unit.ts`, `again.unit.ts` | `once()`와 거절된 배포를 또 누름, 한 프로세스, 가짜 체인. 다른 기기, 동시에, 읽을 수 없는 원장, 틀린 비밀 / 거절된 것이 먼저·나중에·끝내 안 들어감, 둘째 누름의 모든 쓰기 앞에서 끊기 | 8/8, 8/8(`22f910b`) |
| `node test/once.mutants.ts` | 일부러 망가뜨린 코드 21가지를 위 시험이 잡는지 | 21/21(`22f910b`, `test/logs/once-mutants.txt`) |
| `node test/devnet/once.ts` | 실제 devnet, Node, 시험 지갑 하나를 기기들이 함께 씀. 만든 쪽이 돌림 | 두 기기가 동시에: `once()` 있으면 2건 중 1건씩 6/6회(비공개 상태 있음 3, 없음 3), 없으면 2건 모두 3/3회. 빈 기기가 또 누름: 증명 0, 보냄 0, 약 0.02초에 `done-elsewhere` 3/3(`22f910b`, `test/logs/devnet-once.txt`) |
| `node test/devnet/deploy-same.ts` | 실제 devnet, Node, 거절했다고 말하고 거래를 쥐고 있다가 늦게 내는 대역 지갑. 만든 쪽이 돌림 | 같은 배포를 두 거래로: 계약 1개 6/6. 거절 뒤 또 누르고 거절된 거래도 들어감: 계약 1개 3/3, 키가 기기에 있고 호출도 됨. 다른 키로 다시 배포하면(비교용) 2개 3/3. 거절 직후 다시 누르면 46–47초(`test/logs/devnet-deploy-same.txt`) |
| `node test/devnet/deploy-guard.ts run` | 실제 devnet, Node, 대역 지갑. DApp 프로세스를 SIGKILL하고 다시 열어 체인과 이 기기에 저장된 것을 셈 | `1a12bc3`: 증명 중 5회·수수료 맞추는 중 3회: 보낸 것 0, 남은 것 0, 다시 해도 된다고 말함. 적은 직후·넘긴 직후·첫 데이터와 키 저장 사이 각 5회: 체인의 계약 15개, 제 서명 키와 첫 데이터가 이 기기에 있는 것 15개, 모두 이어서 호출됨. 도중의 백업을 다른 기기에 복구 3/3, 지갑 거절 뒤 다시 1/1(계약 1개), 안 들어간 배포 1/1(남은 것 0). 만든 쪽이 돌림. 그 앞의 두 번은 시험 스크립트의 문제로 실패했어요(끊는 순간이 수수료 맞추기였고, 버려진 수수료 예약이 시험 지갑을 비움)(`test/logs/deploy-guard-devnet.txt`) |

**정직한 상태:** 체인은 모두 가짜이고(`test/devnet/` 말고), `start.browser.ts` 말고는 Node예요. 배포는 실제 Chromium에서 가짜 체인·지갑으로 돌렸고(`test/deploy.browser.ts`), 실제 지갑(Lace)으로는 로컬 devnet에서 배포와 호출만 돌렸어요. 실제 devnet에서는 지갑 거절 장면 12회만 Node에서 돌렸어요([ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md) 1절, 파일 일지와 `classic-level`). 답하지 않는 지갑은 devnet에서 대역 지갑으로 돌렸어요(R5, Node). 새로 고친 뒤의 같은 요청과 잠긴 지갑은 devnet에서 35회 돌렸어요(R7, Node, 대역 지갑, 고친 쪽이 돌림: 멈춘 누름 0.1초 안, 한 번 더 누르면 15.9–22.3초). 백업과 복구는 고정 전 개발판(2026-12-23)으로 로컬 devnet에서 다섯 장면을 다섯 번씩 돌렸고 틀린 것이 없었어요(Node, 만든 쪽이 돌림, `test/logs/start-backup-devnet.txt`). 고정한 판으로는 아직이고, 실제 Lace로 다른 기기에서 되찾는 것도 아직이에요. 앞선 합격 시험([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md))에서 시작 길은 백업이 없어 기기를 잃는 칸을 모두 잃었고, 백업은 그 뒤에 붙었어요. 붙은 뒤로 독립 합격 시험은 다시 하지 않았어요. Node 시험은 브라우저의 IndexedDB·Web Locks 대신 파일 일지·`memoryLocks()`·프로세스 생존 검사를 넣었어요(`StartEnvironment`, 브라우저 DApp은 넘기지 않음).
