# 변경 기록

> 처음이면 [README](../README.md)부터. 이 기록에서 "README"는 문서를 나누기 전의 README예요. 그 내용은 지금 [REFERENCE](REFERENCE.md)·[TOOLS](TOOLS.md)·[EVIDENCE](EVIDENCE.md)·[LIMITS](LIMITS.md)·[TRY](TRY.md)에 있어요.

## 0.2.0 (2026-12-27 고정 후보)

**0.2.0이 처음 나가는 판이에요.** 0.1.x는 공개한 적이 없어서, 그 판들이 적은 데이터와 백업을 읽는 길을 모두 뺐어요(I283). 0.1.x로 시험하던 기기에서는 앱이 시작하지 않고 예전 판의 데이터가 있다고 말해요. "확인"(`setAside`)을 한 번 누르면 새로 시작하고 옛 데이터는 그대로 있어요(I331). 모르는 형식을 만나면 아무것도 쓰거나 보내지 않아요.

**0.1.1-rc5의 API를 쓰던 코드에서 바꿀 것**

1. `startCallGuard`에 `onBackupNeeded`를 주거나 `backup: 'remind'`를 적으세요. 둘 다 없으면 `app-config`로 시작하지 않아요. 전처럼 쓰려면 `'remind'`예요.
2. 승인 창에서 거절한 요청의 `advice.code`는 이제 `not-sent`가 아니라 `wallet-refused`예요(`status`는 전처럼 `not-sent`). 끊긴 지갑은 `wallet-locked`가 아니라 `wallet-disconnected`, 허용하지 않은 사이트는 `not-sent`가 아니라 `wallet-permission`이에요. `advice.text`만 보이는 앱은 바꿀 것이 없어요.
3. 넘기기 전에 멈춘 키 교체의 `status`는 이제 `not-sent`예요.
4. 백업 파일은 rc5와 서로 열리지 않아요(I283). rc5의 파일을 넣으면 예전 판이 만든 백업이라고 말해요. `createVault`를 직접 쓰면 rc5와 같은 이름의 저장소에서 `VaultOlderError`가 나요. 새 이름을 주세요(I331).
5. Node에서 `hold()`가 없는 직접 만든 `JournalStore`를 쓰면 `createCallGuard`가 시작하지 않아요. `hold()`를 만들거나, 프로세스를 하나만 띄우는 앱이면 `oneProcess: true`를 적으세요.
6. 백업 저장소나 고른 폴더가 봉투를 안 받으면 이제 **모든** 요청이 안 나가요(`backup-first`). 전처럼 첫 요청만 기다리게 하려면 `strict: false`를 적으세요(I248).
7. 시작에 실패했을 때 `show(문장, e.setAside)`로 버튼을 주세요. 데이터를 열 수 없는 기기가 새로 시작할 길이에요(I245).
8. `join({ adopt })`은 없어졌어요. 적으면 오류로 멈춰요. 앱이 전에 이 계약에 쓰던 데이터가 기기에 있으면 `join()`과 `joinAsNew()`가 멈추고 그렇게 말해요: `oldStores`, `startAsNewBeside`(I388–I390). 같은 주소의 다른 앱 데이터는 막지 않아요.
9. `createCallGuard`에 `scopeNow`를 안 주면 콘솔에 한 번 말해요. 지금 계정을 돌려주는 함수를 주면 없어져요(I262).
10. `cg.keepBackup()`은 없어졌어요. `cg.setUpBackup({ with: 'window' })`이 같은 일을 해요. `onBackupGate`도 없어졌어요: 멈춘 결과의 `advice.code`(`backup-first`)를 세면 돼요.
11. `join()`이 `advice.kind: 'auto'`로 끝나면 **앱이 몇 초마다 다시 불러야 해요.** 안 부르면 네트워크 없이 연 페이지는 새로고침할 때까지 못 붙어요(I630). START의 `attached`가 그 코드예요. 버튼을 누를 때 붙는 앱도 같아요.

**바뀐 동작과 새로 생긴 것**

- **두 기기가 만든 결제와 배포 (I790, I791).** `docs/fixes/d2.md`에 있어요. **바뀐 동작:**
  - 같은 결제를 다른 기기도 만들어서 기다릴 때, 누름과 줄이 같은 말을 하고 언제 다시 누르면 되는지 말해요.
  - 두 기기의 배포를 합친 뒤 같은 배포를 누르면 이어서 나가요. 전에는 `stopped`로 멈췄어요.
- **넘기기 전에 끊긴 요청의 문장 (I740, I746).** `docs/fixes/c2.md`에 있어요. **바뀐 동작:**
  - 넘기기 전에 끊긴 요청은 "이 기기에서는 보내지 않았어요"라고 해요. 백업으로 이어받은 다른 기기가 보냈을 수 있어서예요.
  - 그런 결제의 줄은 `did-not-land`가 아니라 `not-sent`예요. 같은 결제를 다시 누르면 같은 거래가 나가요.
  - 다른 기기가 만든 같은 결제가 아직 들어갈 수 있으면 다시 결제하라고 하지 않아요.
- **같은 순간에 온 일, 못 읽는 백업 옆의 새 기계 (I760–I762).** `docs/fixes/c4.md`에 있어요. **바뀐 동작(Node):**
  - 한 프로세스가 비공개 상태 하나에 요청 여럿을 한꺼번에 부르면 줄을 서서 차례로 나가요. 전에는 하나만 가고 나머지는 `sendAgain: false`로 돌아왔어요. 기다리다 끝난 요청과 다른 프로세스에 막힌 요청은 이제 `previous-call-open`에 `sendAgain: true`예요.
  - 새 기계는 못 읽는 백업 파일이 옆에 있어도, 백업한 기기가 그 자리를 떠났어도 읽을 수 있는 백업에서 이어 가요. 시작할 때 경고하고 첫 요청을 한 번 `backup-gap`으로 멈춰요.
  - 같은 이름의 `steps`가 이미 가는 중이면 문장이 "같은 요청이 이미 진행 중"이라고 해요(브라우저도).
- **닫은 세션의 요청, 크기 한도의 문장 (I820, I821).** `docs/fixes/e2.md`에 있어요. Node에서 `cg.close()` 뒤에 부른 요청이 몇 번을 다시 불러도 `not-sent`이던 것을 고쳤어요. 그 전처럼 나가요. 저장소나 폴더의 크기 한도를 말하는 문장은 "백업됐어요"라고 하지 않아요.
- **합친 뒤 다시 본 것 (I800–I805).** `docs/fixes/d3.md`에 있어요. **바뀐 동작:**
  - 취소한 누름의 준비가 늦게 이어져도 비공개 상태를 더 읽지 않아요.
  - `patchState`가 있는 누름은 거절된 앞 요청을 다 기다린 뒤에 다른 기기가 이어 쓰는지 들어요.
  - `setUpBackup()`과 Node의 `screen`에 클래스의 객체를 줘도 `ask`, `showCode`, `saveFile`이 불려요.
- **안 보낸 누름의 값, 큰 상태의 백업, 화면의 오류, 다른 배포 (I770–I775).** `docs/fixes/c5.md`에 있어요. **바뀐 동작:**
  - 다른 기기가 이어 쓰고 있어서 안 보낸 누름은 `patchState`의 값도 쓰지 않아요. `patchState`가 있는 누름은 증명 전에 백업 저장소의 답을 한 번 기다려요.
  - 요청의 백업이 저장소의 크기 한도를 넘으면 백업 버튼이 준비됐다고 하지 않고 파일로 저장할지 물어요.
  - `setUpBackup()`은 `showCode`, `ask`, `saveFile`이 던져도 거절되지 않아요. 던진 것은 `error`에 있어요.
- **되돌리기와 다른 탭의 요청 (I710).** `docs/fixes/b3.md`에 있어요. `cg.undoChange()`가 바로 그때 시작된 요청의 `patchState` 값을 걷어 가지 않아요. 그때는 `false`이고, 답이 30초까지 걸릴 수 있어요.
- **주소의 표기, 뒤로 돌린 시계, 끊긴 연결의 번호 (I730–I732).** `docs/fixes/c1.md`에 있어요. 셋 다 같은 요청이 두 번 들어갈 수 있던 것이에요. **바뀐 동작:**
  - 계약 주소는 대문자나 `0x`로 써도 같은 계약이에요. 돌려주는 주소와 `row.request.contractAddress`는 늘 소문자예요.
  - 두 탭이 열린 채로 기기의 시계가 뒤로 가도, 답을 못 듣고 누른 같은 요청이 다시 나가지 않아요.
  - WebSocket이 닫힌 번호(1001, 1011 등)는 이제 노드의 거절이 아니에요. 그런 요청은 30초가 아니라 유효 시간 + 2분까지 기다려요.
- **가져온 값의 백업, 다른 기기로 옮긴 요청의 높이, 치워 둔 값 지우기 (I750–I752).** `docs/fixes/c3.md`에 있어요. **바뀐 동작:**
  - `importPrivateStates`·`importSigningKeys`로 처음 들어온 값이 바로 색인과 백업에 들어가요.
  - 백업으로 온 요청을 만든 기기의 시계가 아니라 그 기기가 본 블록 높이부터 찾아요. `guard.open({ phase: 'submitted' })`에 `since`를 줄 수 있어요. 직접 옮기는 앱은 일지 항목의 것을 그대로 주세요.
  - 새 함수 `cg.forgetPutAside({ contractAddress, privateStateId })`. 비공개 데이터를 완전히 지우는 코드(`erase`)가 이것을 먼저 불러요.
- **멈춘 체인의 시각, 다시 연 페이지의 버튼, 바로 끝나는 프로그램 (I720–I722).** `docs/fixes/b4.md`에 있어요. **바뀐 동작:**
  - START의 코드가 바뀌었어요: 다시 열었을 때 확인 중인 요청이 있으면 버튼을 꺼 두고, `show`의 셋째 값이 `true`면 새 요청이 성공했다는 뜻이에요. 그때 앞의 소식 줄을 지우세요.
  - Node에서 `cg.close()` 없이 끝나도 같은 요청이 실행마다 멈추지 않아요.
  - 복구의 문장은 백업의 시각을 체인으로만 알 때 "그 시각이나 그 뒤"라고 해요.
- **다시 붙는 화면, 다른 탭의 가져오기 (I670–I677).** `docs/fixes/v1.md`에 있어요. **바뀐 동작:**
  - START의 코드가 바뀌었어요: `say`가 문장을 세고, "연결됐어요"는 그사이 나온 문장을 지우지 않아요.
  - 앱의 열쇠나 주소를 세 번 잇달아 거절하는 서버(401·403)면 `join()`은 `auto`가 아니라 `app-config`예요.
  - `steps`의 `ok` 답은 앞 누름이 끝낸 단계가 있으면 `earlier`로 그렇게 말해요.
  - 백업이 파일이나 폴더에 있으면, 저장소가 멈췄을 때 "백업 없이"를 골라도 그 백업을 버리지 않아요.
- **덮어쓴 가져오기, 검증 키 갈기의 지갑 창 (I650–I653).** `docs/fixes/u3.md`에 있어요. **바뀐 동작:**
  - 덮어쓰는 공식 가져오기 뒤에도 `cg.undoChange()`가 앞의 값을 돌려줘요. 서명 키는 앞의 것이 `keptSigningKey()`에 남아요.
  - `contract.deployed`로 하는 검증 키 갈기도 지갑 창의 줄에 서요.
- **앞 누름의 값, 지원 묶음, IndexedDB의 소금 (I640–I646).** `docs/fixes/u2.md`에 있어요. **바뀐 동작:**
  - 같은 `requestId`를 다른 값으로 다시 눌러 앞 누름의 거래가 들어가면, 답이 그 값 그대로라고 말해요(`earlier.advice.text`, `earlier.firstInput`, `CallResult.firstInput`). 이때 `earlier`는 두 번째 거래가 아니에요. 보내지 않고 멈춘 답과 배포도 말해요. `steps`의 `ok` 답에도 `earlier`가 올 수 있어요.
  - `doctor --bundle`은 Node 22.18보다 낮으면 `fail`이에요. 못 읽은 폴더를 없다고 하지 않고, 일지를 안 읽었으면 `entriesNotRead`에 까닭을 적어요.
  - IndexedDB 일지에서 항목은 있는데 소금이 없으면 `CALL_GUARD_NO_SALT`를 말해요. 상한 소금은 저마다 남아요.
- **앞서 한 요청의 문장 (I660–I665).** `docs/fixes/u4.md`에 있어요. 코드(`advice.code`)는 그대로예요. **바뀐 문장:**
  - `saved`, `deployed`와 결제의 같은 소식은 "끊겼던"이 아니라 "앞서 한"(배포는 "앞서 누른")이라고 해요. 다른 기기가 정상으로 끝낸 것일 수도 있어요.
  - 저장소가 멈췄을 때 백업 버튼은, 백업이 파일이나 폴더에 있으면 준비가 안 됐다고 하지 않아요.
  - 복구로 온 결제는 기다리라고 하지 않고 다시 누르라고 해요.
  - 새 판의 `join()`은 안 보낸 요청이 섞여 막으면 끝나는 시각을 말하지 않아요.
  - `strict: false`인 요청은 저장소를 길어도 4초 기다려요. 문서가 3초라고 했어요. 시간은 전과 같아요.
- **다른 지갑 계정과 앱이 준 객체 (I610–I613).** `docs/fixes/s3.md`에 있어요. **바뀐 동작:**
  - `join()`은 이 계약의 데이터가 이 기기에 다른 지갑 계정으로 있으면 그렇다고 말해요. 코드는 전처럼 `state-missing`이에요.
  - `#private`가 있는 클래스나 얼린 객체를 provider로 줘도 돼요.
  - 요청이 비공개 데이터를 비운 뒤 다시 누르면 백업을 복구하라고 하지 않고 비워졌다고 말해요.
- **못 읽은 것과 글자의 꼴 (I570–I574).** `docs/fixes/q1.md`에 있어요. **바뀐 동작:**
  - 멈춘 `reconcile()`이 약속한 `settled` 사건은 언제나 와요. 전에 말한 것이면 `stored`, 그사이 없어졌으면 `busy`예요.
  - `joinAsNew()`는 저장소를 한 번 못 읽으면 아무것도 만들지 않고 그 이유로 답해요.
  - 글자의 유니코드 꼴만 다른 `cg.deploy()`는 같은 배포예요. 줄의 `deployment.kind`는 NFC로 나와요.
  - Node에서 상한 `check` 파일을 다른 비밀번호라고 하지 않아요.
  - `join()` 도중에 요청이 비공개 데이터를 비우면 "처음이 아니면 백업을 복구하세요"가 아니라 비워졌다고 말해요(I551).
- **비밀번호의 꼴, 소금, 못 읽은 일지, 시계 (I590–I596).** `docs/fixes/s1.md`에 하나씩 있어요.
  - 한글·베트남어·악센트가 든 비밀번호는 어느 자판으로 쳐도 저장소, 일지, 둘째 사본, 백업 파일, 공식 내보내기 파일을 열어요. 새것은 모두 NFC로 만들고 길이도 NFC로 세요. `call-guard/seal`의 `deriveKey`도 그래요.
  - `typed-account` 예시는 친 글자를 `.normalize('NFC')`로 맞춰요. 이 예시를 이미 쓰는 앱도 넣으세요. 없으면 다른 자판에서 다른 계정이 돼요.
  - 소금 파일이 비었거나 상했으면 없는 것으로 봐요. `fileCopies()`는 "다른 비밀번호" 대신 `CopiesSaltError`로 소금이 없다고 말해요.
  - 읽기가 한 번 실패한 것 때문에 "둘 다 들어갔을 수 있어요"라고 하지 않아요.
  - 시계를 뒤로 맞춘 뒤에도 남은 항목과 잠금이 한도(30분) 안에 풀려요.
- **비밀번호와 그 옆의 것 (I560–I566).** `docs/fixes/p3.md`에 하나씩 있어요.
  - `changePassword()`와 `changeSigningKeysPassword()`는 일지와 사본이 옛 비밀번호로 남는 곳에서 거절해요. 저장소만 바꾸는 것이 맞는 앱은 `createVault()`에 `{ onlyStore: true }`를 적으세요. 시작 길에서는 늘 거절해요.
  - `cg.transfer({ payFees: false })`는 말없이 무시하지 않고 던져요. 보낸 것은 없어요.
  - `CALL_GUARD_INFLIGHT`로 준 파일의 권한을 바꾸지 않아요.
  - 공식 내보내기 파일은 비밀번호를 친 꼴(NFC·NFD)이 달라도 열려요. 예전 파일도요.
  - 일지 폴더에서 소금 파일만 없어지면 `CALL_GUARD_NO_SALT` 경고가 나와요.
  - 진단 묶음에 `mayCancel`·`cancelled`·`carried`·`retry`가 실려요.
- **관리 서명 키 (I480, I521–I525, I530–I532).** `docs/fixes/m1.md`와 `docs/fixes/n1.md`에 하나씩 있어요.
  - `join()`과 `joinAsNew()`에 준 `signingKey`를 이제 저장해요. 전에는 말없이 버리고 다른 키를 저장했어요.
  - 관리하는 키가 여럿이거나 서명이 여럿 필요한 계약에 `replaceAuthority()`를 부르면 지갑에 묻기 전에 `authority-shared`로 끝나요. 새 `advice.code`예요. 전에는 다른 관리자를 말없이 빼거나, "다시 해 주세요"를 끝없이 말했어요.
  - 새 키를 잃을 수 있던 네 자리를 막았어요: 만드는 사이의 다른 관리 작업, 그만둔 누름의 뒷정리와 늦게 읽은 `recovered`, 뒤처진 인덱서, 유효 시간을 늘리는 결제 서버.
  - 다른 키가 저장돼 있으면, `join({ signingKey })`로 준 키는 계약이 받는다고 체인이 말할 때만 저장돼요. 아니면 저장된 키가 남고 `CALL_GUARD_KEY_NOT_STORED` 경고가 나와요.
  - "바뀌지 않았어요"라고 말한 뒤에도 새 키를 남겨 둬요. 그 거래가 뒤늦게 들어가면 `authority-replaced`를 말하고 그 키를 써요. 전에는 지워서, 계약의 키를 아무도 갖지 않게 될 수 있었어요.
- **기다리던 배포, "확인" 버튼, 거래 번호 (I470–I474).** `docs/fixes/g4.md`에 하나씩 있어요.
  - 지갑이 거절했거나 백업에 실려 온 배포는 내용(인자, 첫 비공개 데이터, 서명 키)까지 같은 `deploy()`를 누를 때만 이어 보내요. 다른 내용이면 `previous-call-open`이고 아무것도 나가지 않아요. 전에는 앞의 것을 보내고 `ok: true`라고 했어요.
  - 일부만 들어간 결제와 배포를 처음 들은 답에도 `acknowledge()`가 있어요.
  - `landed-but-changed`인 호출의 줄에도 `txId`가 있어요.
  - 요청이 비공개 상태를 지운 뒤, 또는 `resolve({ set })` 뒤에 앱이 옛 값을 다시 썼으면, 갈라진 다른 기기의 백업을 받기 전에 물어요. 전에는 묻지 않고 받았어요.
- **다른 기기에서 받던 복구가 끊긴 뒤 (I475).** 그 사이에 원래 기기가 요청을 끝내고 백업을 새로 썼으면, 다시 하는 복구가 없는 "확인"을 누르라고 하며 끝나지 않았어요. 이제 나중 백업으로 끝나요. 앞선 파일을 주면 같은 파일을 한 번 더 달라고 말해요. `docs/fixes/h1.md`.
- **예전 저장소, 멈춘 데이터베이스, 지갑 없는 앱 (I490–I493, I432).** `docs/fixes/g3-fix.md`에 하나씩 있어요. 이름이 `-call-guard`로 끝나는 예전 저장소도 알아봐요(전에는 못 봐서 같은 요청이 두 번 들어갈 수 있었어요). 비공개 상태 없는 계약은 한 번 참여하면 예전 저장소의 줄 때문에 막히지 않아요. `replaceAuthority()`는 키가 예전 저장소에 있으면 그렇게 말해요. 비공개 상태의 데이터베이스가 답하지 않으면 10초 뒤에 말하고 멈춰요. `backup-other-account`의 문장이 지갑 없는 앱도 말해요.
- **시계가 늦은 기기의 `once` (I515, I516).** `docs/fixes/l1.md`에 있어요. **바뀐 동작:** 제 요청을 "다른 기기에서 됐어요"라고 하던 틈을 막았어요. 이 기기에 같은 요청의 기록이 있을 때, 머리가 아주 새것인 체인에서는 `done-elsewhere`가 12초쯤 늦거나 그 전에 `checking`이 먼저 와요. 잘못 말했더라도 체인에서 제 것을 찾으면 다음 누름부터 제 것으로 말해요.
- **`coinCheck`의 결함 (Node, 기본 꺼짐, I527–I529).** `docs/fixes/m2.md`에 있어요. **바뀐 동작:** 목록이 `/tmp/midnight-call-guard-inflight.json`에서 OS 사용자마다 제 홈의 `.midnight-call-guard/coins-in-use.json`으로 옮겼어요. 전의 파일은 읽지 않으니, 앞 판과 새 판을 함께 돌리지 마세요. 볼 수 없는 목록은 파일 이름과 할 일을 말하고 안 보내요. `CALL_GUARD_INFLIGHT`는 전체 경로여야 해요. 돈을 낸 쪽이 돌려준 거래와 다시 보내는 거래의 코인도 놓지 않아요.
- **한 번 못 읽었을 때, 비운 데이터, 기다리는 시각, Node의 백업 자리 (I550–I556).** `docs/fixes/p2.md`에 있어요. **바뀐 동작:** 거절된 배포를 다시 누를 때 같은 배포인지 견주지 못하면 새 계약을 만들지 않고 `not-sent`로 멈춰요(전에는 계약이 둘 생길 수 있었어요). 요청이 비운 비공개 데이터를 더 오래된 백업이 되살리지 않아요. `backupDir`을 담는 폴더가 없어도 앱은 시작하고, 백업을 기다리는 요청만 돌아올 때까지 멈춰요. `setUpBackup()`이나 `takeOver()`를 실행마다 한 번 부르는 프로그램도 다음 실행에서 이어 가요.
- **비어 버린 백업 자리, 조용한 두 번, 끝난 워커 (I580–I586).** `docs/fixes/r1.md`에 있어요. **바뀐 동작:** 이 기기가 백업을 넣은 `backupDir`(브라우저에서는 고른 폴더)이 없어졌거나 비었으면, 전에는 스스로 다시 만들고 썼어요. 이제는 만들지도 쓰지도 않고, 백업을 기다리는 요청은 백업이 돌아올 때까지 안 나가요. 자리를 정말 바꿨으면 이름이 다른 폴더를 주세요. 거절됐다던 요청이 들어가서 사람이 정한 뒤에 다음 요청까지 들어가면, 앱을 다시 켠 뒤에도 `double-landing`이라고 해요. 글자 꼴이 섞인 배포를 다른 꼴로 다시 눌러도 계약은 하나예요. macOS와 Windows에서 끝난 워커의 잠금이 풀려요.
- **단계도 백업을 기다림, 복구한 뒤에 할 일 (I600–I604).** `docs/fixes/s2.md`에 있어요. **바뀐 동작:** 비공개 데이터가 있는 계약의 단계(`steps`)도 이제 저를 담은 백업이 있어야 나가요. 파일을 손으로 받는 자리에서는 단계마다 `onBackupNeeded`가 `cancel`과 함께 와요. `strict: false`여도 저장소가 멈춰 있으면 단계는 안 나가요. 복구의 문장이 다시 눌러야 하는 요청을 스스로 말해요. 아직 안 보낸 요청 때문에 백업 파일을 못 만들면 시각을 말하지 않아요. 백업을 만든 시각이 파일 이름과 같아요.
- **거절된 요청을 다시 누를 때 (I535–I537).** `docs/fixes/n2.md`에 있어요. **바뀐 동작:** 앞 거래를 지금 이어 보낼 수 없으면(`coinCheck`에서 다른 호출이 그 코인을 쥐고 있을 때 등) 새 거래를 만들지 않고 `PendingCallError`로 붙잡아요. 전에는 `CoinConflictError`거나 새 거래였고, 둘 다 들어갈 수 있었어요. 요금을 내는 쪽이 늦게 "모자라요"라고 해도 다음 누름이 바로 가요. `identity()`가 없는 체인 읽기에서도 기기 시계로 코인을 풀지 않아요.
- **같은 요청을 알아보는 일 (I540–I544).** `docs/fixes/p1.md`에 있어요. **바뀐 동작:** 같은 글자는 유니코드 꼴(NFC·NFD)이 달라도 한 요청, 한 `paymentId`, 한 단계 이름이에요. 전에는 둘 다 들어갔어요. 꼴만 다른 둘을 따로 보내려면 `requestId`를 다르게 주세요. 거절된 요청이 체인에 보일 때만 `double-landing`이라고 해요. 거절된 요청을 잠깐 못 이었을 때는 12분이 아니라 곧 다시 누르라고 해요(`sendAgain: true`). 다른 판이 적은 항목을 틀린 비밀번호라고 하지 않아요. 주인의 기록에 선택 필드 `space`가 생겼고, 이름이 같은 다른 컨테이너의 살아 있는 프로세스를 죽었다고 하지 않아요. 대신 `FileJournalStore`를 직접 쓰는 앱이 호출 도중에 컨테이너를 다시 띄우면 앞 실행의 쥠을 30분까지 기다려요.
- **`/start`가 `NotSentError`와 `OldStoreError`를 내보내요.** START와 README는 이 판이 아직 안 맞는 앱 둘을 첫머리에서 말해요.
- **지갑이 일하는 동안 연결이 끊긴 요청이 다시 연결되면 이어져요 (I510).** `docs/fixes/k1.md`에 있어요. **바뀐 동작:** `balanceTx`가 유효 시간을 줄여서 돌려주는 앱(표시 없는 것)도, `submitTx`가 오류로 끝난 뒤 체인이 다시 답하면 같은 바이트를 저절로 한 번 더 넘겨요. 전에는 12분쯤 "확인 중"이었어요. 일지에 선택 필드 `txTtl`이 생겼어요.
- **START의 예제가 끊긴 요청의 소식을 받으면 화면이 읽는 체인을 먼저 다시 읽어요.** 앱의 함수 `refresh()`를 버튼을 켜기 전에 불러요. 줄 수는 그대로 30이에요.
- **늦은 시계, 못 지운 기록, 끊긴 복구 보고 (I500–I507).** `docs/fixes/j1.md`에 하나씩 있어요. **바뀐 동작:** 시계가 늦은 기기에서 인덱서가 뒤처지면, 거절됐다던 요청이 들어갔는지 더 기다려 보고 나서 새 거래를 보내요. 알린 요청의 기록을 못 지웠어도 다시 멈추지 않아요. 지갑 차례를 기다리다 그만두면 `cancelled`예요(키 교체와 직접 부른 `deployContract`. 전에는 `unknown`). 거절된 `remove()`는 되돌릴 값을 남겨요. `importBackup()`은 끝의 정리가 실패해도 보고를 줘요(전에는 던졌어요). 거절된 때(`refused`)는 기기 시계보다 늦은 시각일 수 있어요.
- **문서의 문장과 메시지 (I495–I497).** `docs/fixes/g5.md`에 있어요. 손으로 받는 파일에서 보통 호출은 첫 호출도 누르기 전의 파일로 나간다고 고쳐 적었어요(코드는 그대로예요). 바뀐 동작은 셋이에요: 지원 묶음에서 인덱서 주소의 로그인과 `?` 뒤를 빼요. 다른 판이 쓴 일지는 비밀번호가 틀렸다고 하지 않아요. 브라우저 데이터베이스가 답하지 않으면 시크릿 창 이야기 대신 새로 고치라고 해요.
- **사본의 거절, 손으로 받은 파일 (I405, I406).** `docs/fixes/v-fix.md`에 있어요. 다시 넘긴 사본을 노드가 거절하면 같은 요청은 유효 시간까지 기다려요(전에는 30초 뒤 새 거래라 둘 다 들어갈 수 있었어요). 저장소가 있는 앱에서 `makeBackup()`은 백업 자리를 바꾸지 않아요.
- **모두 갖지 않은 기기는 봉투를 덮어쓰지 않아요 (I380–I384).** `docs/fixes/q-dev.md`에 하나씩 있어요. 두 기기에서 같은 요청을 했으면 만났을 때 두 번 들어갔을 수 있다고 말해요.
- **단계의 답 (I391–I394).** `docs/fixes/r-dev.md`에 하나씩 있어요. 다음 단계와 똑같은 다른 요청이 이미 들어가 있었으면 `steps()`는 `already-done`이 아니라 `not-sent`와 `steps-left`로 답해요. 두 기기에서 같은 `patchState`를 한 것은 갈라진 것으로 보지 않아요.
- **누름의 앞뒤 (I362–I366).** `docs/fixes/p-press.md`에 하나씩 있어요.
  - 기기 시계가 늦어서 체인이 받지 않을 거래는 만들지 않고, 시계를 맞추라고 말해요(`not-sent`, 오류는 `ClockBehindError`). 직접 만든 `ChainReader`는 `identity()`에 `time`(머리 블록의 시각)을 주면 돼요.
  - 충돌(`landed-but-changed`)을 끝낸 뒤에, 그 전에 시작한 같은 누름이 한 번 더 나가지 않아요.
  - 거절된 요청 바로 뒤의 `patchState`는 그 요청이 들어올 시간(최대 30초)을 기다려요.
- **사람에게 하는 말 (I352–I360).** `docs/fixes/k-say.md`에 하나씩 있어요.
  - 같은 요청을 두 탭에서 누르면 둘째 탭이 "이미 반영됐어요"를 들어요(`saved`, `sendAgain: false`). 전에는 다시 누르라고 했고, 그러면 두 번 들어갔어요.
  - 앱이 `cg.vault`로 지운 데이터는 `join()`의 `state-missing`에 붙은 `acknowledge()`나 백업 복구로 돌아와요.
  - `joinAsNew()`가 데이터를 저장한 뒤 실패하면 저장했다고 말해요. "보내거나 바꾼 것이 없다"는 그럴 때만 말해요.
  - 백업 파일의 크기 한도(256 MB)를 없앴어요. 끝까지 못 읽은 파일을 손상됐다고 하지 않아요.
  - 꾸러미에서 우리 평가용 파일(`dist/lab/t0`, `dist/lab/t3`, `dist/lab/subjects/t3`, `dist/docs`)을 뺐어요. `lab` 명령과 진입점은 그대로예요.
- **덜어 냄 (I280–I286).** `docs/fixes/v-less.md`에 하나씩 있어요.
  - 예전 일지의 요청을 옮겨 오던 길을 없앴어요. 하나라도 있으면 멈춰요(I280). **(2026-12-29: `adopt`과 함께 0.2.0에서 뺐어요, I388.)**
  - 시작 길의 저장소 이름이 계정 키의 바이트와 망이에요(`<이름>-call-guard@<망>`). 앱을 다른 망에서 열면 그 망의 저장소로 시작해요(I281).
  - Node 시작 길의 잠금은 운영 체제의 것 하나예요. 컴퓨터 이름이 바뀐 컨테이너가 앞 실행의 쥠을 30분 기다리지 않아요(I282).
  - 지갑이 페이지를 잊어 다시 연결했으면, 같은 거래를 다시 넘기기 전에 계정을 물어요(I285). 언제 만들었는지 모르는 항목은 "안 들어갔어요"로 정하지 않아요(I284).
  - 중간에 실패해 되돌린 복구의 흔적을 그 기기의 백업에 싣지 않아요. 전에는 그 백업을 복구하면 먼저 백업이 "더 오래된 것"이 됐어요(I286).

- **백업 먼저 (I160–I169).** 백업이 준비되기 전에는 새 요청이 `backup-first`로 멈추고(`setUpBackup()`·`codeQuestion()`·`confirmCode()`·`continueWithout()`), 그 뒤로는 요청을 담은 백업이 쓰인 다음 지갑으로 가요. 첫 백업이 안 쓰이면 안 보내고, 뒤의 요청은 `backup: 'behind'`로 가요(`strict`면 안 가요).
  - 앱의 저장소 `backupStore`(예시 서버 `examples/backup-store.mjs`): 코드만으로 복구해요(`restoreBackup(null, 코드)`, `forgetBackup()`). 다른 기기가 이어 쓰면 `changed-elsewhere`이고 `takeOver()`로 가져와요.
  - 계정마다 열쇠를 한 번만 만들어요. 백업 하나에 11번, 요청마다 10번 하던 계산(약 1초)이 1번과 0번이에요. 기기를 옮길 때 call-guard가 쓰는 시간이 2.8초에서 0.7초가 됐어요(`test/backup-steps.ts`).
  - 사람이 코드의 한 부분을 다시 적어야 확인돼요(I165). 두 기기의 값을 요청 id로 비교해요(I167, `createVault({ because })`). 결과를 들은 요청은 1초쯤 뒤 백업에서 빠져요(I169).
  - **두 기기 (I195–I198).** 다른 기기가 이어 쓰는 것을 옛 기기가 적어 둬요: 그 백업이 저장소에서 없어져도, 저장소에 닿지 못해도, 페이지를 다시 열어도 사람이 누를 때까지 보내지 않아요. 옛 기기로 꼭 이어 써야 하면 `continueWithout()`이나 다른 곳의 백업을 두 번 눌러요(첫 누름은 `ok: false`이고 뜻을 말해요). 올려 둔 백업이 없어졌으면 백업 버튼을 한 번 눌러야 이어 가요. 보내지 않을 것이 분명하면 증명도 지갑 창도 시작하지 않아요. `forgetBackup()`은 다른 기기의 백업을 지우지 않아요. 다른 기기의 파일을 손으로 복구한 기기는 백업을 파일이나 폴더에 하더라도 저장소에 먼저 물어요(I163). 저장소의 `delete`가 `{ ifVersion }`을 받아요(선택, 예시 서버는 `If-Match`). `steps`의 결과에도 `backup: 'behind'`가 있고, 비공개 데이터가 없는 계약의 단계는 결제처럼 늘 백업을 기다려요.
  - **갈라진 두 기기 (I270–I272).** 두 버튼이 저마다 한쪽을 골라요: 복구를 다시 누르면 백업의 것, 백업 버튼을 누르면 이 기기의 것. 고르지 않은 쪽은 이 기기에 남겨 둬요. `docs/fixes/w-shell.md`에 상태표가 있어요.
  - **`backup-gap` (I273).** 요청이 앞서갔을 수 있는 백업(손으로 받은 파일)으로 복구하면 첫 요청이 한 번 멈추고, 그 사이 이미 한 요청인지 물어요. 앱은 다른 문장처럼 보여 주기만 하면 돼요.
- **자동 백업은 폴더에 해요 (I290–I295).** `docs/fixes/f-folder.md`에 하나씩 있어요. 전에는 파일 하나를 골랐고, 두 기기가 그것을 함께 쓰면 하나가 없어질 수 있었어요.
  - 백업 버튼이 이제 폴더를 고르는 창을 열어요. 버튼 곁의 말을 "백업을 둘 폴더를 골라 주세요"로 바꾸세요. 기기마다 그 안에 제 파일을 하나씩 써요.
  - 다른 기기가 이어 썼으면 그 파일이 도착한 뒤 `changed-elsewhere`로 멈춰요. `auto-backup-other`는 없어졌고, 폴더가 없어지면 `auto-backup-lost`예요.
  - 새 기기에서 `restoreBackup(null, 코드)`이 폴더를 고르게 해요. 읽을 수 없는 파일이 있으면 `backup-gap`으로 한 번 물어요.
  - Node의 `backupDir`도 같은 코드로, 기기마다 파일 하나예요. 두 기계의 폴더 사이에 동기화 프로그램이 있어도 서로의 것을 덮지 않아요.
- **느린 기기에서도 백업 먼저가 막다른 길이 아니에요 (I296).** 봉투를 기다리는 10초는 이제 저장소나 폴더가 답하지 않은 시간만 세요. 전에는 봉투를 만드는 시간도 세서, 계약이 많은 느린 기기의 요청이 하나도 못 나갔어요. `docs/fixes/f-load.md`에 있어요.
- **스스로 다시 부르는 프로그램이 끝없이 돌지 않아요 (I297, I298).** `docs/fixes/g-merge.md`에 하나씩 있어요.
  - 새 칸 `advice.first`: 다시 보내기 전에 먼저 있어야 하는 일이에요(`backup`, `takeOver`, `wallet`, `space`, `person`). 프로그램은 `sendAgain`이 참이고 `first`가 없을 때만 스스로 다시 부르세요. 사람이 누르는 앱은 바꿀 것이 없어요.
  - Node의 문장이 "백업 버튼" 대신 부를 함수를 말해요. Node의 `cg.setUpBackup()`은 `recoveryCode`로 확인까지 끝내요.
- **요금을 내는 서버가 거래를 보내기까지 해도 두 번 보내지 않아요 (I460).** `docs/fixes/g2.md`에 있어요. **바뀐 동작:** `wallet`에 지갑 연결을 주지 않은 앱과 `createCallGuard`는, `balanceTx`가 답하지 않으면 "보내지 않았어요"가 아니라 "확인 중"이에요. 채우기만 하는 `balanceTx`는 `onlyBalances(…)`로 감싸거나 옵션 `onlyBalances: true`를 주세요. 지갑이 서명 창에서 거절한 것은 전처럼 바로 다시 누를 수 있어요.
  - 요금이 채워져 돌아온 뒤 보내기 전의 확인을 한 번 더 해요. 지갑 창이 떠 있는 동안 거절된 앞 요청이 들어갔으면 새 요청을 넘기지 않고 "확인 중"이라고 해요. 내는 쪽이 유효 시간을 늦췄으면 그때까지 기다리고, 늦게 온 거절도 들어서 바로 다시 누를 수 있어요. `docs/fixes/i1.md`에 있어요.
  - 표시 없는 `balanceTx`로 시작하면 콘솔에 한 번 `onlyBalances`를 말해요(`CALL_GUARD_MAY_SEND`).
- **약속한 시간이 맞아요 (I440, I462).** 기다림 뒤에 묻는 것 전부가 7.5초 안에 끝나고, "몇 분쯤, 몇 시까지"는 기다리는 요청의 유효 시간에서 세요. 망이 새로 만들어지면 단계도 그렇게 말해요(I461).
- **잊은 복구 코드를 다시 볼 수 있어요 (I165).** 준비가 끝난 뒤에 백업 버튼을 또 누르면 `showCode`를 한 번 더 불러요. 전에는 결과의 `code`에만 있어서 START의 화면에는 안 보였어요.
- **`cg.close()`가 늘 끝나요 (I206).** 저장소가 답은 하는데 받아 주지 않으면 끝나지 않던 것이에요.
- **시작이 10초 안에 끝나요 (I274, I300, I301).** 인덱서가 답하지 않으면 30초쯤 말없이 걸리던 것이에요. 2초가 지나면 `onChange`로 말해요. `docs/fixes/g-start.md`에 있어요.
  - 끊긴 요청이 있어도 블록을 기다리지 않고 열려요(데브넷에서 20.8초이던 것이 약 1초). 그 요청은 뒤에서 이어 확인하고, 같은 요청을 다시 누르면 그 답이 나올 때까지 붙잡아요. `reconcile({ wait: false })`가 생겼어요.
  - 인덱서가 답하지 않으면 `join`도 10초 뒤, 시작 때 이미 답이 없었으면 2초 뒤 `network-down`이에요.
- **시작 길과 백업을 한 번 더 읽고 고침 (I315–I319).** `docs/fixes/h-shell.md`에 하나씩 있어요.
  - 고른 폴더가 어떤 오류를 내도 다음 버튼 누름에서 다른 폴더를 고를 수 있어요(I315). 잠깐 못 읽은 파일은 다시 읽고, 파일을 늘리지 않아요(I316).
  - 다시 배포해서 성공했으면 "계약이 없어요, 다시 배포해도 돼요"를 더 말하지 않아요(I317).
  - 복구가 값을 치운 뒤 멈추면 `partial`이라고 해요. 이 기기에서 이미 끝난 요청은 기다리라고 하지 않고 끝났다고 먼저 말해요(I318). `ImportRow`에 `here`가 생겼어요.
  - 지갑에 넘기기 전에 페이지가 꺼진 결제는 이 기기에서 안 나갔다고 말해요(I319, I740).
- **두 가지 일이 겹칠 때를 고침 (I320–I325).** `docs/fixes/j-race.md`에 하나씩 있어요. 상황 둘을 무작위로 겹치는 시험(`test/measure/pairs.ts`)이 찾았어요.
  - 거절된 배포를 다시 누르면, 이번 거래와 서명 키와 첫 데이터가 봉투에 담긴 뒤에 나가요(I320). 거절된 요청만 든 파일을 최신 백업으로 세지 않아요(I321).
  - 결과를 듣기 전에 여러 번 누른 것은 한 번이에요. 다른 탭에서 눌러도 같아요(I322). 들었다고 "확인"을 누른 뒤의 누름은, 바로 눌러도 새 요청이에요. 관리 키 교체는 앱이 누를 때마다 새 `signingKey`를 만들어 줘도 한 번이에요.
  - 키를 바꾸고 바로 새 기기에서 복구해도 `backup-parted`가 안 나와요(I323).
  - `cg.recover()`는 디스크를 못 읽어도 던지지 않아요. `storage-unavailable` 줄이 와요(I324).
  - 디스크가 고장 나도 이 화면이 만들고 있는 요청은 그만둘 수 있어요(I325).
  - `backup-gap`의 시각이 만든 기기의 시계가 아니라 체인의 시각이에요(I273). Node에서 요청마다 새 프로세스를 띄워도 한 번 들은 말은 다시 묻지 않아요(I298). 봉투를 만들 수 없으면 `cg.close()`가 10초를 기다리지 않아요(I206).
- **깨진 기록에서 이어 가요 (I304, I305).** midnight-js의 소금 기록, vault의 머리 기록, 혼자 사라진 값은 사본이나 남은 값에서 되살아나요. Node는 `level`과 `copies` 가운데 깨진 쪽을 옆에 두고 성한 쪽에서 다시 채워요(경고 `CALL_GUARD_DAMAGED`). 둘 다 못 읽을 때만 `setAside()`가 있는 `StartError`예요.
- **다른 탭의 버튼이 바로 돌아와요 (I306).** 한 탭에서 끝난 요청을 다른 탭이 60초가 아니라 바로 알아요. 직접 만든 일지는 `onRemoved`를 주면 같아요.
- **거절한 거래가 저절로 다시 나가지 않아요 (I310).** 다른 탭이 잠금을 오래 쥐고 있어도 거절이 일지에 남아요.
- **손상된 비공개 상태 위에서도 정할 수 있어요 (I311).** `storedHash`가 `'damaged'`로 나오고 `resolve()`가 돼요. 전에는 복호화 오류가 그대로 나왔어요.
- **그 밖에 (I312–I314).** 다른 컴퓨터의 잠금을 부팅 시각으로 버리지 않고, 나가는 인자는 누른 순간의 것이고, 브라우저가 닫은 일지는 다시 열려요.
- **요청을 만드는 동안 망이 새로 만들어지면 바로 끝나요 (I330).** `docs/fixes/k-net.md`에 있어요. 전에는 2분을 기다린 뒤 지갑이 따라잡는 중이라고 했고, 지갑이 쥔 동안이면 다 된 거래를 넘겼어요. 새 오류 `NetworkChangedError`(보내지 않은 오류).
- **백업 먼저가 요청마다 덜 걸리고, 하는 말이 사실과 맞아요 (I326–I329, I313).** `docs/fixes/j-text.md`에 하나씩 있어요.
  - 누름마다 같은 기록을 26번 다시 읽던 것을 한 번으로 줄이고, 자리의 대답은 회로를 계산하는 동안 기다려요(I326).
  - 계약이 없는 주소면 "인터넷 연결을 확인해 주세요"가 아니라 `wrong-contract`예요(I327).
  - 이어받기, 앞 요청의 소식, 키 교체, 끝나지 않은 결제의 문장이 이번에 있었던 일만 한 번 말해요(I328).
  - `Uint`에 `number`처럼 맞지 않는 인자는 `app-bug`예요. `cg.join<Contract>(spec)`이라고 적으면 컴파일할 때 잡혀요(I329).
  - 시작 길이 기다리는 동안 앱이 바꾼 인자, 금액, 첫 상태, `join`의 객체는 이미 누른 요청에 영향을 주지 않아요(I313).
- **끊긴 요청의 소식은 한 번만 (I302), 결제가 끝나는 시각은 체인의 시계로 (I303).** `recovered`에서 말한 것을 `onChange`가 다시 말하지 않아요.
- **막다른 문장을 없앰 (I240–I249).** `docs/fixes/y-say.md`에 하나씩 있어요: SDK 오류마다 맞는 문장, 못 끝내는 요청의 "확인", 열 수 없는 데이터를 옆에 두고 새로 시작하기, 노드 거절 뒤의 회로 키 확인, 지갑의 말을 읽는 표, 백업이 먼저인 기본값, 앱이 만드는 비밀의 예시([START-DETAILS](START-DETAILS.md)).
- **실제 Lace와 Firefox에서 본 것을 고침 (I250–I256).** `docs/fixes/z-fix.md`에 하나씩 있어요.
  - 높이가 다른 인덱서 여럿 뒤에서 들어간 거래를 "안 들어갔어요"라고 하지 않아요. 직접 만든 `ChainReader`의 `observe`는 둘째 인자 `over`를 받아요.
  - 페이지를 잊은 지갑에 저절로 다시 연결해요. Lace의 "DUST가 모자라요"를 알아봐요. 노드가 거절한 것을 12분이 아니라 바로 말해요.
  - 단계나 연달아 누른 요청이 제 페이지의 뒷정리 때문에 멈추지 않아요. Firefox에서 저장 물음에 답하지 않아도 시작해요.
  - `setUpBackup()`은 한 번 써 보고 나서 준비됐다고 해요. 안 되면 `ok: false`와 `error`예요. 저장소의 `put`·`get`·`delete`가 백업과 다른 id로 한 번 불려요.
  - 함께 쓰는 판을 `~6.0.0`(midnight-js)과 `~1.0.2`(ledger-v9)로 좁혔어요.
- **말없이 두 번과 잃음을 더 막음 (I260–I266).** `docs/fixes/w-core.md`에 하나씩 있어요.
  - 말없이 두 번 들어간 요청을 두 번이라고 말해요.
  - Linux에서 멈춘 프로세스의 잠금을 30분이 지나도 깨지 않아요. 폴더를 다른 컴퓨터가 쓰고 있으면 콘솔에 말해요.
  - 적어 둔 표시 하나가 깨졌다고 시작을 막지 않아요.
- **시작 길의 남은 구멍을 고침 (I199–I210, V-I20–V-I24).** `docs/fixes/x-start.md`에 하나씩 있어요.
  - **보내지 않는 것이 늘었어요:** 페이지를 연 뒤 지갑의 계정을 바꾸면 새 요청은 `other-account`로 멈춰요(I199). 비공개 데이터가 없는 계약의 요청도 백업에 담겨서, 처음에는 백업을 기다리고 복구한 기기에서는 한 번 붙잡아요(I200).
  - **파일을 손으로 받는 브라우저:** 배포, 결제, 단계, 키 교체는 보내기 직전에 `onBackupNeeded`를 부르고 파일을 받을 때까지 기다려요. 이때 `need.cancel`이 있어요(I205). 지금의 백업 버튼이면 바꿀 것이 없어요.
  - **키 교체:** 바뀐 것을 먼저 말하고, 증명 서버나 지갑이 답하지 않아도 그만둘 수 있어요(I201·I202). 앱 보기(`forApp()`)는 읽지 않은 서명 키를 덮거나 지우지 못해요. 새 API: `vault.keptSigningKey`, `forApp({ own })`(I204).
  - **참여:** 인덱서가 답하지 않으면 `network-down`으로 끝나요(I203. 지금은 10초 안이에요, I301).
  - **전원이 끊긴 뒤(I207·I208):** 백업 기록도 돌아와서, 없는 다른 기기 때문에 멈추지 않아요. 둘째 자리에 못 쓰면 `onBackup`이 `storage-full`이나 `storage-unavailable`로 말해요. 새 API `vault.uncopied()`.
  - **일지가 못 담는 값(클래스 인스턴스 등)을 상태에 넣으면 저장할 때 거절해요(V-I20).** 전에는 참여한 뒤 백업에서야 실패했어요. `join`·`joinAsNew`는 `app-config`, `cg.vault`의 쓰기는 `JournalValueError`예요. 새 export `uncarried(value)`, `forApp({ landed })`, 경고 `not-carried`.
  - **vault:** 새 저장소는 열기만 해서는 망을 정하지 않아요. 처음 쓸 때 적어요(V-I21). 비밀번호의 한글·악센트를 다른 꼴로 쳐도 열려요(V-I22). 프로필을 통째로 복사한 두 기기에서 앱이 바꾼 값도 갈라진 것으로 알아봐요(V-I23). `KeyMeta.opaqueHash`가 생겼어요(V-I24).
  - **두 번 된 것을 두 번이라고 말해요:** 거절된 단계가 늦게 들어갔을 때와, 옮겨 온 호출(`open()`) 옆에서 거절된 호출이 들어갔을 때 `double-landing`이에요.
  - **앱을 예전 판으로 되돌려 쓴 사람(I210):** `join({ adopt })`이 예전 저장소가 바뀐 것을 알아보고 `choose('old' | 'here')`를 줘요. `OldData.raw`가 생겼어요. **(2026-12-29: `adopt`과 함께 0.2.0에서 뺐어요, I388.)**
  - **백업 저장소(`backupStore`)는 `version`을 꼭 줘야 해요(I209).** 안 주거나 견주지 않으면 첫 백업에서 `app-config`예요.
  - 인덱서와 지갑이 준 긴 글자는 자르고 제어 문자를 지워요.
  - **결과를 돌려준 뒤에 "알렸다"고 적어요(I206).** 결과를 받자마자 스스로 끝나는 프로그램은 `await cg.stop()` 뒤에 끝내세요. 아니면 다음 실행의 같은 요청이 한 번 멈춰요.
- **지갑 (I170–I173).** 지갑이 거절한 요청을 다시 누르면 30초를 기다리지 않고 같은 거래를 바로 이어 보내요. 이 사이트의 모든 탭이 지갑에 한 번에 하나만 물어요: 기다리는 요청은 `not-sent-yet`과 `cancel()`로 와요. `startCallGuard({ wallet })`를 주면 증명 전에 끊긴 지갑, 잠긴 지갑, 다른 네트워크, 없는 DUST를 말해요. 0이라는 DUST는 30초까지만 막고 그 뒤에는 지갑이 정해요. guard 옵션 `walletTurn`, `stalled`의 단계 `'turn'`.
- **앱이 더 말해 줄 수 있는 것 (I230–I235).** `docs/fixes/y-given.md`에 하나씩, 쓰는 법은 [START-DETAILS](START-DETAILS.md#앱이-더-말해-줄-수-있는-것)에 있어요. 안 쓰는 앱은 바꿀 것이 없어요.
  - `callTxWith({ requestId, patchState })`, `batch(calls, { requestId, patchState })`: 누를 때마다 인자가 달라도 같은 요청으로 알아보고, 요청에 넣을 값을 앞 요청이 끝난 뒤에 써요.
  - `join`·`joinAsNew`·`deploy`·`replaceAuthority`의 `providers`: 종류가 다른 계약도 세션 하나, 백업 하나예요.
  - `join(spec, { version, migrate })`, `joinAsNew(…, { version })`, `deploy({ version })`, 문구 코드 `app-outdated`, `KeyMeta.shape`: 상태의 모양을 바꾼 새 판. 옛 탭은 쓰지도 보내지도 않아요.
  - `join()`의 결과에 `acknowledge`가 있을 수 있어요: 앞 요청이 사람의 "확인"을 기다려서 새 판이 상태를 못 바꿀 때예요. `show(j.advice.text, j.acknowledge)`로 주세요.
  - 지갑이 계정을 다른 표기로 줘도 같은 계정이에요.
  - 비공개 상태에 `Map`, `Set`, `Date`, `URL`, `RegExp`, `Buffer`, 다른 숫자 배열, `NaN`, `Infinity`를 넣을 수 있어요.
- **쓰던 데이터 옮겨 오기 (I180–I182).** `cg.join(spec, { adopt })`, 타입 `Adopt`·`OldData`. 이 기기에 그 데이터가 한 번도 없었을 때만 앱의 예전 저장소에서 상태와 서명 키를 옮겨요. **(2026-12-29: `adopt`과 함께 0.2.0에서 뺐어요, I388.)**
- **지갑에서 보내기 한 번만 (I183–I186).** `cg.transfer({ paymentId, outputs })`, 옵션 `wallet`, `Recovery.payment`, 타입 `TransferSpec`·`TransferOutput`·`TransferOutcome`·`TransferWallet`, IndexedDB `<name>-call-guard-payments`(결제할 때만 생김). 다시 눌러도 같은 거래만 보내고, 낸 결제는 `already-done`이에요.
- **이어지는 단계 (I187–I191).** `contract.steps(name, { reveal: ..., item: ... })`, 문구 코드 `steps-left`, `Recovery.steps`, 타입 `Step`·`Steps`·`StepResult`·`StepsOutcome`. 여러 호출이 이어지는 일을 끊긴 단계부터 이어서 해요. 단계마다 앱이 이름을 붙이고, 끝난 단계는 그 이름으로 알아요.
- **함께 쓸 때.** 결제와 단계도 백업을 기다려요. 비공개 데이터가 없는 계약도 단계면 기다려요. 백업을 못 써서 멈춘 결제와 단계는 "보냈다"고 하지 않아요. 두 기기가 같은 결제나 단계를 시작만 했으면 `takeOver()`가 다른 기기의 것으로 이어 가요. 단계 하나에 넘기기 전 백업 쓰기는 두 번이 아니라 한 번이에요. 시작 길의 `StepsOutcome`에 `setUp`·`backup`이 있어요.

- **Node의 시작 길 (I222–I225).** `startCallGuardNode({ providers, name, indexerUri, dir, password, backupDir, recoveryCode })`, 새 입구 `@proof-kit/call-guard/start/node`([START-NODE](START-NODE.md)). 브라우저와 같은 `cg`예요: 배포, 키 바꾸기, 결제, 여러 단계, 백업 먼저, 옮겨 오기. 모든 것이 폴더 하나에 있고 프로세스와 워커 여럿이 함께 써요. 끝낼 때는 `cg.close()`. 코드는 `npx call-guard code`. 조각은 `folderStore`, `fileLocks`, `fileCopies`, `fileLevel`, `terminalScreen`. 의존 꾸러미에 `level`이 생겼어요.
- **새 경고.** `CALL_GUARD_OTHER_JOURNAL`(한 vault에 일지 폴더가 둘), `CALL_GUARD_ONE_COPY`(`copies` 없는 `createVault`), `CALL_GUARD_SAME_DISK`와 `CALL_GUARD_BACKUP`(Node 시작 길).

**고친 것**

- **연결이 없을 때 연 페이지가 이어 가지 않던 것(I630, I631):** `join()`이 네트워크에 못 닿으면 이제 `kind: 'auto'`예요. **앱이 몇 초마다 `join()`을 다시 부르세요**(START의 `attached`). 문장도 "아무것도 보내지 않았어요"라고 하지 않아요. 앞서 넘긴 요청이 있을 수 있어요.
- **죽은 잠금을 둘이 쥐던 것(I220):** 주인이 죽은 파일 일지 잠금을 프로세스 셋 이상이 함께 깨면 둘이 쥘 수 있었어요. 워커 둘은 서로의 잠금을 깼어요(I221). 다시 쓰인 pid는 이제 Linux에서 알아봐요.
- **거절된 배포가 들어갔는데 또 배포하던 것(I63):** 그 사실을 다른 탭이 알리고 기록을 지운 사이에 증명하던 누름은 새 계약을 하나 더 만들었어요. 이제 기록이 없으면 거래 번호로 체인에 물어요.
- **유효 시간이 끝난 거래의 승인을 받던 것(I192):** 증명이나 기다림이 길면 지갑에 묻기 전에 `not-sent`로 끝나요. 오류는 `TooLateError`예요.
- **두 번 보냄 하나를 고쳤어요(I174):** 지갑이 받은 요청이 나중에 다시 넘길 때 거절되고, 다른 요청이 그것을 지나간 뒤 처음 요청을 다시 누르면 새 거래가 만들어졌어요. 이제 같은 거래를 이어 보내거나, 그럴 수 없으면 앞 거래가 더는 못 들어갈 때까지 `PendingCallError`로 기다려요. 전 판에도 있던 문제예요.
- 배포가 들어간 것을 아직 못 들었을 때 다음 요청이 있으면 백업을 못 만들던 것(I168, rc5에도 있음). `stop()` 뒤에도 저장소를 읽던 것.
- 관리 키 교체의 `recover()`: 감시가 같은 계약을 보고 있으면 그 계약을 건너뛰고 답했어요. 이제 기다렸다가 봐요.

## 0.1.1까지

- **기기를 바꾼 뒤 오래 기다리던 것 고치기 (2026-12-25, 0.1.1-rc5):** 새 조건 I152. **바뀐 동작:** 보내던 도중 기기를 바꿨고 그 거래가 체인에 안 닿았으면, 새 기기에서 **같은 요청을 다시 누를 때** 같은 거래를 이어서 보내요. 전에는 유효 시간이 끝날 때까지 약 14분을 기다렸어요. 스스로는 보내지 않아요. `holdUntold`를 끈 guard는 전처럼 기다려요. `open()`에 `tx`, 일지에 `carriedTx`, 새 `reason` `carried-unsent`. 시작 길의 문장 셋: 같은 요청의 누름이 앞 거래를 이어서 보냈으면 이제 "보내지 않았어요" 대신 그렇게 말해요.
- **T3 미통과에서 나온 두 곳 고치기 (2026-12-25, 0.1.1-rc4):** 새 조건 I150·I151. **바뀐 동작:** ① 체인이 "일부만 반영"(`FailFallible`)으로 적었어도 이 호출이 한 것이 전부 실패한 구간에 있으면 스스로 끝내요(`dropped`, `no-effect`). 두 사람이 같은 상태에서 동시에 누르면 늦은 쪽이 이렇게 되는데, 전에는 사람이 정할 때까지 그 기기가 멈췄어요. 체크포인트 때문에 일부가 정말 남은 호출은 전처럼 사람 몫이에요. ② 지갑이 거절한 직후에도 백업 파일을 만들어요. 거절된 호출과 그 표시가 함께 실려 새 기기도 두 번 착지를 지켜봐요. `open()`에 `refused`·`refusedBy`·`aside`·`passedRefused`·`fallibleIn`, 가져오기 보고에 `refusedOnly`. 거절 표시가 든 파일은 0.1.1-rc3까지의 판이 못 읽어요(거부).
- **전체 시험에서 나온 문제 고치기 (2026-12-24, 0.1.1-rc3):** ① `./ui`: "확인"을 누르고 바로 다시 누르면 화면이 `checking`에 멈추던 것을 고쳤어요. ② 노드가 거절한 직후 아주 잠깐, 결과의 `reason`이나 일지의 `refusedBy`가 지갑을 가리키던 것을 고쳤어요(I110). ③ [TRY](TRY.md) 예시가 착지한 호출을 알린 뒤 `acknowledge()`를 불러요. 전에는 예시대로 하면 마지막 호출이 한 번 멈췄어요.
- **인수 재확인에서 나온 문제 고치기 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I144·I145. **바뀐 동작:** ① 백업이 열린 호출의 요청 지문을 실어요: 복구한 기기가 그 요청만 멈추고 다른 요청은 보내요. `open({ phase: 'submitted' })`에 `req`·`createdAt`. ② "안 들어갔어요" 소식이 `acknowledge()`나 다음 성공까지 다시 와요. ③ 소식의 시각이 초까지예요. ④ `exportBackup`의 `skipped` 까닭에 `no-scope`·`unreadable`이 생기고, 풀 수 없는 값 하나가 백업 전체를 막지 않아요. 복구 보고에 `missing`. 손상된 관리 서명 키도 저만 빠지고(`listSigningKeys()`가 그 주소를 내고 `signingKeyMeta()`만 던져요), 복구하면서 정해진 요청의 결과를 `onChange`가 바로 말해요(I146). **문서:** Node 백업 예시가 상태를 먼저 확인하고 붙어요(빈 기기에서 공식 `findDeployedContract`를 바로 부르면 새 관리 키가 생겨 진짜 키가 안 돌아왔어요). Node 예시가 시작할 때 `acknowledge()`를 부르지 않아요(부르면 같은 요청이 또 나갔어요).
- **독립 인수 검증에서 나온 문제 고치기 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I140–I143, V-I19. **바뀐 동작:** ① `createCallGuard`의 `holdUntold`가 기본 켬이에요: 결과를 못 들은 같은 요청은 한 번 멈춰요. 사람 없이 되풀이해 부르는 프로그램은 `holdUntold: false`를 주세요. ② `exportBackup()`은 담을 것이 없거나 일부만 담기면 `BackupIncompleteError`를 던져요(`partial: true`면 전처럼). ③ `levelFactory`로 연 vault는 전부터 있던 상태도 백업에 넣어요. ④ 회로의 `assert`에 막힌 요청은 `not-sent` 대신 `contract-refused`(`sendAgain: false`)예요. ⑤ 끊긴 요청의 소식은 새것이 마지막이고 누른 시각이 붙어요. ⑥ "처음 참여"를 잘못 누른 뒤 아무것도 안 했으면 백업으로 되돌아와요. ⑦ 배포의 둘째 누름에도 주소가 와요. ⑧ 다른 탭을 기다리라고 한 뒤 그 요청이 끝나면 `previous-done`이 와요. 시작 코드에 보내는 중·성공 문장과 "확인"이 들어가 29줄이 됐어요.
- **여러 호출을 한 거래로 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I130. `contract.batch([...])`(시작 길), `guard.batch({ calls })`. midnight-js가 무작위로 섞는 호출 순서(midnight-js#1772)를 증명 전에 바로잡아요. `Sdk`를 직접 주는 앱은 `createUnprovenCallTx`가 `options.calls`를 다뤄야 묶음을 쓸 수 있어요.
- **안 보낸 거래의 코인 풀기 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I120, 새 옵션 `releaseUnsent`(`createCallGuard`, `startCallGuard`), 새 경고 `release-unsent-failed`. 안 주면 전과 같아요.
- **다른 사람에게 비공개 코인 보내기 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 시작 길에 `contract.callTxWith({ additionalCoinEncPublicKeyMappings })`, `guard.wrap()`에 같은 옵션. 키가 없으면 `recipient-key-missing`(전에는 `not-sent`, `sendAgain: true`라서 눌러도 끝없이 같았어요).
- **노드가 거절한 요청이 다음 요청을 막지 않음 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I110. **바뀐 동작:** 노드가 거절하면 결과가 `checking`이 아니라 `node-refused`(`sendAgain: true`)이고, 다시 누르면 30초 확인 뒤 새 거래로 가요(전에는 약 12분 막힘). 이미 들어간 거래의 사본(`244`)은 예전처럼 기다려요. 새로 생긴 것: `reason: 'node-refused'`, 일지 칸 `refusedBy`. `isNodeRejection()`이 지갑 SDK의 오류 안쪽까지 읽어요. "지갑이 거절했다던" 문장들은 "거절됐다던"으로 바뀌었어요.
- **관리 서명 키 교체 도중 끊김 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I100–I103. 새로 생긴 것: 시작 길의 `cg.replaceAuthority()`, `Recovery.authority`, `advice.code`의 `authority-*` 다섯. 새 키를 거래보다 먼저 저장하고, 끊기면 다시 열 때 체인을 보고 끝내요. 안 쓰면 달라지는 것이 없어요.
- **전원 끊김, 앱의 덮어쓰기, 자동 백업 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I80–I84, I90–I93. 새로 생긴 것: `cg.keepBackup()`·`cg.stopKeepingBackup()`·`cg.autoBackup()`(사람이 켜는 자동 백업), `cg.undoChange()`, vault의 `copies` 선택 사항·`forApp()`·`keptState()`·`putBack()`, IndexedDB `<name>-call-guard-copies`와 `<name>-call-guard-autofile`(켤 때만 생김), `advice.code`의 `auto-backup-*` 다섯·`not-enough-funds`·`storage-full`. **바뀐 동작:** ① 시작 길의 `cg.vault`·`cg.providers`로 하는 `set()`이 앱이 읽지 않은 저장된 상태를 덮으면 거부해요(`VaultUnreadOverwriteError`). ② 저장 직후 전원이 끊겨 저장소가 뒤로 가면 다음 접근에서 되돌려요. ③ 공간이 모자라면 `storage-unavailable` 대신 `storage-full`, 잔액이 모자라면 `not-sent` 대신 `not-enough-funds`예요. 복구가 서명 키를 가져오기 전에 꺼진 계약에는 `join()`이 `restore-unfinished`로 멈춰요(I66; 전에는 참여가 됐고 midnight-js가 아무 서명 키나 만들어 넣었어요).
- **어느 기기에서든 한 번, 거절된 배포를 이어 감 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I70–I73. 새로 생긴 것: Compact 모듈 `compact/once.compact`, `join()`·`joinAsNew()`·`deploy()`의 선택 사항 `once`, `newOnceSecret()`, `onceId()`, `advice.code`의 `done-elsewhere`. 회로에 `once()`를 넣은 요청은 다른 기기나 지운 저장소에서 눌러도 한 번만 들어가요. 안 쓰면 달라지는 것이 없어요. **바뀐 동작:** ① 지갑이 거절한 배포를 같은 기기에서 그대로 또 누르면 새 계약을 만들지 않고 같은 주소·서명 키로 이어 가요. 전에는 거절된 것이 30초보다 늦게 들어가면 계약이 둘이었어요. ② 거절된 배포를 기다리는 30초를 이제 거절된 때부터 세요. 전에는 누른 때부터 세서 필요보다 오래 기다렸어요. 일지와 백업 파일의 형식은 그대로예요. devnet 기록: `test/logs/devnet-once.txt`·`devnet-deploy-same.txt`.
- **지키는 문제를 넓힘 X2 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새 조건 I54·I55·I56. **바뀐 동작:** ① `callTx`·`open()`·`wrap()`이 `privateStateId` 없는 호출을 받아요(전에는 거부). 다른 요청끼리는 나란히 가고, 끊긴 같은 요청은 한 번 멈춰요. 저장소에는 아무것도 안 써요(I56). ② 짓기·증명·균형 맞추기가 1분 넘게 답하지 않으면 말하고, 넘기기 전이면 그만둘 수 있어요. 그만둔 요청은 답이 늦게 와도 보내지 않아요(I54). 저절로 끊지는 않아요. ③ 끊긴 호출의 회로가 돌려준 값을 저장된 뒤 돌려줘요(I55). 새로 생긴 것: guard 옵션 `stallMs`, `guard.cancel()`, `guard.circuitResult()`, 사건 `stalled`·`stall-over`, `CallCancelledError`, `PrivateStateIdMissingError`, `open({ result })`, `JournalStore.tag?()`, 일지 칸 `mayCancel`·`cancelled`·`result`, 시작 길의 `not-sent-yet`과 `cancel()`, `Recovery.result`, `privateStateId` 없는 `join()`. START.md의 코드에 그만두기 버튼(`cancelButton`) 한 줄이 늘었고, 합쳐서 여전히 20줄이에요. 이 줄을 안 넣어도 예전처럼 돌아가요(그만두기만 못 해요). 옛 일지와 옛 백업 파일은 그대로 열려요. 옛 판이 새 항목을 정리하면 상태는 지켜지고 돌려준 값만 없어져요. devnet 기록: `test/logs/devnet-x2-cancel.txt`·`devnet-x2-result.txt`·`devnet-x2-plain.txt`.
- **배포 도중 끊김 (2026-12-24, 판 번호는 아직 0.1.1-rc3):** 새로 생긴 것: 시작 길의 `cg.deploy()`(I60–I65). 주소·서명 키·첫 비공개 데이터·거래를 보내기 전에 암호화해 적고, 끊기면 다시 열 때 "배포됨(주소)" 또는 "배포되지 않음"으로 끝내요. `advice.code`의 `deployed`, `Recovery.deployment`, `cg.deployGuard`, IndexedDB `<name>-call-guard-deploys`(배포할 때만 생김), 백업 안쪽의 선택 칸 `deployments`(옛 파일은 그대로 열려요. 옛 판은 이 칸을 모르고 지나가요). guard에는 선택 사항 `loadSdk`와 `callTx`의 `untold`가 더해졌고, 안 쓰면 달라지는 것이 없어요. 일반 SDK에서의 재현: `test/logs/deploy-cut-devnet.txt`.
- **고정 전 마지막 고침 R10 (2026-12-23, 독립 검토, 판 번호는 아직 0.1.1-rc3):** **바뀐 동작:** ① 지갑이 거절한 요청은 **같은 요청을 다시 누를 때만** 이어 보내요. 전에는 다른 요청을 눌러도 거절된 요청이 나갔고, 거절된 다시 보내기를 `reconcile()`·`watch()`가 두 번까지 더 냈어요. 이제 다른 요청은 앞 것을 거절된 호출로 지나가고 결과의 `earlier`로 알려요. 비교할 수 없으면 둘 다 보내지 않아요(I47). ② START.md의 20줄이 `earlier`를 보여 주고 `onChange`로 `checking` 뒤의 결과를 보여 준 다음 버튼을 돌려줘요. ③ 복구 코드는 기기마다가 아니라 **기기와 지갑 계정마다** 하나예요(코드는 그대로, 문서와 문장을 바로잡음). 파일 이름에 코드에서 뽑은 네 글자가 들어가요. ④ 더 옛 백업에 이 기기가 결과를 모르는 요청이 있으면 "그대로 쓰세요"라고 하지 않아요. 일부만 복구되면 된 것과 안 된 것을 둘 다 말해요. 끊긴 복구 표시는 그 복구가 쓰려던 데이터에만 걸리고, 틀린 코드로는 남지 않아요. ⑤ 거절된 요청 때문에 백업을 못 만들 때 "몇 분"이 아니라 약 12분이라고 말해요. ⑥ `./ui`의 `pending.hand-over-refused` 문구가 "지갑을 열어 주세요" 대신 기다려 달라고 해요. ⑦ `reconcile({ deadlineMs, signal })`이 사람 몫의 결과를 한 번 더 정리하는 동안에도 제때 멈춰요. 새로 생긴 것(더하기만): 백업 안쪽의 `untold`(선택), portable `beforeWrite`·`ownFile`. 옛 일지와 옛 백업은 그대로 읽어요.
- **문서와 화면 정리 (2026-12-23, 판 번호는 아직 0.1.1-rc3, `src/` 바뀐 것 없음):** README를 첫 화면용으로 줄이고 나머지를 `docs/`로 옮겼어요(한계 번호는 그대로). **`./ui`의 바뀐 동작:** 사람이 정할 화면(`needs-decision`)에서 사용자는 "진단 파일 만들기" 하나를 받아요(예전에는 단추 없음). 가져오기 화면에서 `acknowledge`·`take-device`가 없어졌어요: 기기 값이 더 새것이거나 갈라졌으면 묻지 않고 기기 값을 두고, 끝나지 않은 요청이 있으면 스스로 확인해요(`reconcile`). `absent`의 `open-original-device`도 없어졌어요. 운영자가 확인창을 읽는 동안 감시가 같은 결과를 다시 알리면 확인창이 닫히던 것을 고쳤어요(값이나 요청이 달라지면 여전히 닫혀요).
- **0.1.1-rc3 뒤 고침 R7 (2026-12-23, 판 번호는 아직 0.1.1-rc3):** **바뀐 동작:** 시작 길은 끊긴 뒤 들어간 요청을 새로 고친 뒤에도 기억해, 같은 요청의 다음 누름을 한 번 멈추고 알려요(I50, `already-done`; 전에는 보내고 `earlier`로만 말함). 지갑이 다시 보낸 것을 거절해도 다음 누름이 같은 바이트를 이어 보내요(`hand-over-refused`; 전에는 TTL + 여유까지 막힘). 새로 생긴 것: guard 옵션 `holdUntold`(기본 끔), `earlier.sameRequest`, `stopAfterLanded`의 `sameRequest`, `reason` 둘, 일지 칸 `req`(27칸). 진단 묶음에 `origin`·`slot`·`passedBy`·`passedRefused`. 기다리는 사이 사라진 앞 호출을 `dropped`라고 성급히 말하지 않아요. START.md 코드의 마지막 줄이 바뀌었어요. 옛 일지는 그대로 읽어요. 위 "0.1.1-rc3 고침(R7)" 절.
- **0.1.1-rc3 뒤 고침 R5 (2026-12-23, 합격 시험 2회차 N1, 판 번호는 아직 0.1.1-rc3):** **바뀐 동작:** 지갑의 `submitTx`가 답하지 않아도 `callTx`가 끝나요(I49, `reason: 'no-wallet-answer'`). `waitMs`는 넘긴 때부터 세고, 기다리는 동안 비공개 상태의 잠금을 놓아요(다른 탭은 `busy` 대신 `pending`). 새로 생긴 것: 결과의 `earlier`, 옵션 `stopAfterLanded`, 일지 칸 `noResend`(26칸, 진단 묶음에도 `resent`와 함께 실려요). 알리지 않은 거절은 `refused`로 적지 않아요. block 1이 없는 망에는 보내지 않아요. 위 "0.1.1-rc3 고침(R5)" 절.
- **0.1.1-rc3 뒤 고침 (2026-12-22, 심사 ACCEPTANCE-RC3, 판 번호는 아직 0.1.1-rc3):** **바뀐 동작:** 지갑 거절(`WalletRefusedError`)은 `NotSentError`가 아니고 `wasRefused`가 참이에요. 거절 뒤 바로 다시 누르면 `refusedSettleMs`(30초)까지 앞 거래를 기다려요. 거절됐다던 호출이 착지하면 표식을 남겨 한 번 알려요(`refused-landed`, `guard.acknowledge()`). 노드의 `1010`에 바로 지우던 선택 사항을 없앴어요. `callTx`·`open()`·다시 보내기는 다른 망의 저장소면 증명 전에 멈춰요(I48). `retryAfterMs`는 다시 보낼 수 있는 새 호출이면 길어야 30초예요. 일지 비밀번호를 NFC·NFD로도 시도하고 일지 봉투의 `kdf`·`it`를 확인해요. `JournalValueError.path`는 열쇠 이름 대신 `{#n}`이에요. `fault`, `StartError`가 새로 생겼고 오류마다 `name`이 있어요. `doctor`가 표식을 따로 말해요. 표식은 백업을 막지 않아요. lab은 호출 하나를 60초까지 기다리고, 가짜 체인의 빨리 감기에 한도가 있어요([lab/README.md](../lab/README.md) "시간"). vault `open()`·`create()`가 다른 망의 저장소를 거부해요(`VaultNetworkError`; 옛 이름 `VaultForeignNetworkError`도 같은 클래스). 그래서 시작 길 `join()`도 `store-other-network`로 멈춰요(전에는 읽어서 붙였고, 그 망에서 착지한 호출을 저장할 수 없었어요). 망에 1번 블록을 더해 다시 만든 devnet을 갈라요. portable: 봉투의 `kdf`·`it`를 확인하고, 비밀번호를 NFC·NFD로도 시도하고, 오류마다 `name`이 있어요. audit: `A-silent-fresh`가 더 많은 모양을 잡고, 증인이 상태를 바꾸지 않는 앱에는 `C-call-no-journal`을 내지 않아요. lab: 깨끗한 저장소에서 `npm run test:lab`이 통과하고, 설치본에서 안 되는 실행기는 그렇다고 말해요. `npm test`가 판 번호와 문서 링크를 확인해요.
- **0.1.1-rc3 (2026-12-22, S8 + FIX12):** **바뀐 동작:** 지갑의 명시적 거절은 항목을 지우지 않고 남겨요(`WalletRefusedError`, `refusedEntry`·`settlesAfter`). 다음 호출이 먼저 체인에 묻고, 착지했으면 보내지 않아요(`RefusedCallLandedError`). 이중 착지는 `conflict`(`double-landing`). 끊긴 호출은 일지에 적은 같은 바이트로 다시 보내요(I47, `resent`). block 1이 없는 인덱서로는 보내지 않아요. `callTx`도 초 단위 TTL을 거부해요. 노드 거절 판정을 좁혔어요. `type` 없는 `Rejected`는 거절이 아니에요. 일지 항목 24칸. 옆 도구(FIX12): ui·start·flow가 새 오류와 이유를 읽고, portable은 S8 표시와 옆 항목이 있는 키를 옮기지 않아요. 위 "0.1.1-rc3 고침(S8)" 절.
- **시작 길 (2026-12-22, 판 번호는 아직 0.1.1-rc2):** 새 하위 경로 `@proof-kit/call-guard/start`(`startCallGuard`): guard + vault + 잠금 + N1 기본, 결과마다 기본 권고 하나(`advice`)와 `sendAgain`. guard·vault 코드는 바뀌지 않았어요. 문서 [docs/START.md](START.md). README: rc 번호, 격자 숫자 셋의 출처, 통과 수를 지금 기록에 맞춤.
- **0.1.1-rc2 (2026-12-21, `410e1b4`):** gate 3 측정용으로 판 번호를 고정했어요(tgz sha256 `1cbcee7e…`, `docs/gate3/SEALS.md`). 열한째 물결을 합친 판이에요: vault `open()`/`create()`(N1, 열기는 새 비밀을 만들지 않음), audit `A-silent-fresh`, portable 가져오기가 다른 계약의 자리를 거부(N3). 이 판으로 잰 T3는 FAIL이에요(위 "시험 결과").
- **A16·`watch` 고침 (2026-12-21, 판 번호는 아직 0.1.1-rc1):** **바뀐 동작:** 체인이 `SucceedEntirely`를 보이는 호출의 `resolve(key, 'drop', seen)`(모든 `conflict`)은 넷째 인자 `{ allowLanded: true }`가 없으면 거부해요(I32 다, 아무것도 안 바뀜). 받은 기록·`resolved` 사건에 `droppedLanded: true`. `FailFallible`의 `drop`은 그대로예요. 까닭은 올림 시험표 A16-U3b: "앱을 올릴 때"가 권하던 `drop`이 미저장 항목에서 착지한 호출 한 번을 잃었어요(4000, 맞는 값 5000). 그 절의 안내를 `resolve(key, 'store', seen)` + 다시 이전으로 고쳤어요(I36). `guard.watch()`는 `settled` 없는 `PendingCallError`(다른 호출이 쥠, `offlineMs` 뒤)와 앱이 직접 부른 `reconcile()`의 열린 결과에도 깨어나요(I41). 새 형 `ResolveOptions`. 변이 X66–X69.
- **Fable 검토 G 고침 (2026-12-20, `39b1e63`·`ada94e7`, 판 번호는 아직 0.1.1-rc1):** 필수 4건: `open({ id })`은 같은 내용일 때만 같은 호출, `open({ phase: 'submitted' })`은 바탕이 필수, 다른 원장 시대 항목의 `force`는 TTL + 여유 뒤에만(I38), 기한에 걸려 안 본 항목은 `journal: 'unknown'`(I40). 권장: `open()`의 TTL < 1e12 거부, `OpenSpec.era`, `stored` 뒤 던지지 않음(I44), `wrap()`이 다른 era 핸들 거부·`circuitIds`(I43), guard의 era는 만들 때 한 번(I46), 백그라운드 `InvariantError`는 `warning`(`invariant`) + `watch` `onError`, 앞의 것은 `err.results`, `PendingCallError` 안내가 `force` discard를 가리킴, `DiscardOptions.storedHash`(선택), 한 호출의 둘째 `submitTx` 거부(I45), 이 실행 자신의 제출 전 잔여물은 바로 지움(I20). 새로 `reason`(`SettleReason`) 칸과 형. 변이 X49–X65. 위 "G 고침" 절.
- **B 묶음 (2026-12-20, `3d364e0`·`7254dbe`, 판 번호는 아직 0.1.1-rc1):** 기존 API는 그대로이고 더하기만 했어요. `callTx`·`open()`이 자리에 남은 앞 호출을 `reconcile()`처럼 먼저 정리해요(`PendingCallError.settled`). `reconcile({ deadlineMs, signal })`, `guard.watch()`, `guard.wrap(deployed, { privateStateId })`(성공 값에 `result`·`private`·`public`), `beforeSubmit` 사건, `CallNotStoredError`·`reconcile()` 결과의 `chainTime`·`settlesAfter`, `guard.open(spec)`, 일지 항목의 `era`(I37: 다른 원장 시대의 답으로는 버리지 않음; I13: 시대는 바뀌지 않음), `@proof-kit/call-guard/seal` 하위 경로. 죽은 주인의 예약을 넘겨받을 때 `settled` 사건이 나가요. 변이 X36–X48. 위 "0.1.1 B 묶음" 절.
- **0.1.1-rc1 (2026-12-20, Astra `4fbb9c4`·`8229cb2`·`81654d1` 검토 반영, 판단은 `docs/CODEX-ASTRA-TRIAGE-2.md`):** **API가 바뀌었어요.** `resolve(key, action, seen)`의 `seen = { id, storedHash }`가 필수예요(세 행동 모두, `drop`도). 잠금 안에서 다시 판정해서, 지금은 `reconcile()`이 정할 호출이면 `StaleDecisionError`예요(I32). 읽히는 항목의 `discard`는 `{ id }`가 필수예요. 새로: `wasNotSent(e)`·`NotSentError`(노드에 가기 전 오류만 표식, I35), `scopeNow` 옵션(I28, 제출 직전 확인 I28-1b 포함), 성공 값과 결과의 `journal` 칸(`removed`·`kept`·`unknown`, I31)과 `cleanup`(I30), `CallNotStoredError.storedHash`, `warning` 사건. 바뀐 동작: `scope` 없이 적힌 항목은 `scope` 있는 guard에게 `foreign`(I29). 저장 뒤 일지 삭제만 실패해도 `stored`(예전에는 `offline`, I31). 잠금을 잃은 프로세스는 더 쓰지 않음(I34). 잠금 안 재조회 실패는 "없음"이 아니라 `offline`(I33 가). 일지 저장소는 항목 id를 확인하지 못하면 바꾸지 않음(I33 나). 문서: 새 절 "같은 요청을 두 번 보내면", "앱을 올릴 때"(I36), "계정 이전 절차", 한계 16–18.
- **0.1.0 (2026-12-20):** 이름만 고정. 코드는 0.1.0-rc5와 같아요(`src/` 차이 0줄). 문서: 한계 15(인덱서 `detail` 상한 없음, F5 권장 2·3), Preview rc4 기록의 시험 장치 출처(`docs/CRITERIA-EVIDENCE.md` C-V3).
- **0.1.0-rc5 (2026-12-20, Fable rc4 검토 `docs/FABLE-REVIEW-F4.md` 반영):** 올림 검사가 닫힌 실패로: `scope` guard가 옛(`scope` 없는) 항목을 읽지 못하면(읽을 수 없는 항목, 읽기 오류) 새 호출을 막아요(rc4는 "없음"으로 보고 내보냈음, 필수 1, 한계 14). `discard(key, { force: true, reason })`는 다른 계정의 항목을 지우지 않고 `allowOtherScope: true`가 더 있어야 해요(권장 3). 직접 만든 `ChainReader`가 깨진 구간·호출 정보를 줘도 저장된 호출을 `offline`으로 잘못 알리지 않아요(권장 2). 문서: `scope`의 양방향 전제(전제 넷째), 실제 인덱서의 `segments: null`과 옛 인덱서에서의 `offline`, I5 형식, DEMO의 원인 문구. 모델에 옛 항목 + `scope` guard 고정 시나리오 2개.
- **0.1.0-rc4 (2026-12-20, Astra 검토 분류 `docs/CODEX-ASTRA-TRIAGE.md` 반영):** 일지에 계정 범위 `scope`를 더함(I27, A11): 옵션 `scope`를 주면 항목에 적고 일지 키에 섞으며, 다른 계정의 항목은 `foreign`(저장·삭제 안 함), `resolve()`·`discard()`는 거부. 예전에는 같은 일지 저장소를 두 계정이 쓰면 계정 B의 `reconcile()`이 계정 A의 후보를 B의 저장소에 저장할 수 있었어요(가짜 SDK 재현). `scope` 없는 항목은 예전 키 그대로예요(한계 14). 인덱서가 주면 구간 성공 여부와 호출 진입점을 `detail`에 읽기 전용으로 붙임(판정은 그대로). 문서: Preview 21.5초 구간의 이름을 "지갑에 넘긴 뒤 → 저장"으로 바로잡음(지갑 제출 반환 → 저장 0.4초, 노드 접수 시각 미기록; 한계 4의 정정, A2), `FailFallible`에서 `resolve('store')`를 쓰는 조건을 적음(A8·A9).
- **0.1.0-rc3 (2026-12-20, Fable F2 검토 권장 반영):** rc1 일지 항목에 `resolve(key, 'store')`를 하면 저장한 뒤 거짓 `I5` 오류를 내던 것을 고침(방금 쓴 값의 해시와 비교). `FileJournalStore`의 `holdStaleMs`가 유한한 양수가 아니면 생성자가 던지고, 새로 적는 간격을 `setInterval` 최대값으로 묶음(`Infinity`가 1ms 간격으로 넘치던 것). 새로 적다가 `hold`를 빼앗긴 것을 보면 표시하고 `callTx`가 보내기 직전에 확인해 보내지 않음(`PendingCallError`). README에 끼우기 전 확인 한 줄, 해시 비용 한계(13). 일지 형식·판정 경로는 그대로예요.
- **0.1.0-rc2 (2026-12-20, Fable F 검토 반영):** 비공개 상태 값 범위 검사(I26: `Map`·`Set`·`Date`·클래스 인스턴스 등이 든 상태는 보내기 전에 `JournalValueError`; 예전에는 조용히 `{}`가 되어 착지한 상태를 잃거나 망가뜨렸어요), 범위 밖 저장 상태는 `conflict`, `stateHash`가 열쇠 순서와 무관, 살아 있는 주인의 `hold`를 주기적으로 새로 적음(30분 뒤 깨지지 않음), 파일 일지가 파일 이름과 다른 키의 항목을 읽을 수 없음으로 봄, `JournalValueError`·`assertJournalable` 내보냄. 일지 형식은 그대로예요(해시만 바뀜, 한계 10).
- **0.1.0-rc1 (2026-12-20):** 브라우저 진입점(IndexedDB 일지, Web Locks), 결과에 `foreign` 추가, 인덱서 두 단계 읽기, 오류·사건에서 평문 제거(`EntryInfo`), 파일 일지 fsync, 노드 거절·FailEntirely는 기본으로 체인 시간까지 기다림, 파일 일지의 프로세스 간 잠금(`hold`), 손상된 항목의 사람용 탈출구 `discard(key, { force: true, reason })`, npm 꾸러미 빌드와 `doctor` bin. 블록 기다림은 SDK에 맡기지 않고 call-guard가 직접 체인에 물어요(`waitMs`).
- **0.0.2 (2026-12-19):** Node 전용 최소 구현. Preview 끊김 시험(12/12 분실 대 13/13 복구)은 이 계열에서 돌렸어요. 직접 일지와의 3군 비교(2026-12-20)도 이 판에 조회 시간 제한만 더한 판으로 돌렸어요. 12/19에 본 "기다림이 끝나지 않음"은 SDK 버그가 아니라 0.0.2가 midnight-js 6의 기다림 시간 제한 옵션을 `timeout`이라는 잘못된 이름으로 넘긴 탓이었어요(올바른 이름은 `maxWaitMs`, SDK의 시간 제한은 제대로 동작해요).
