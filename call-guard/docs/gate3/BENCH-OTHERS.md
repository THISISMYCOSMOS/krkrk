# 앱별 중단 장면 20개 (앱 4개 × 5개)

작성 기준
- 앱 소스만 읽고 썼어요. 경로는 `/home/user/probe-src/` 기준 상대 경로예요.
- 네 앱 모두 `@midnightntwrk/midnight-js(-contracts)` 6.0.0을 써요. 이 버전의 저장 시점은 공식 패키지 `midnight-examples/node_modules/@midnightntwrk/midnight-js-contracts/dist/index.js`에서 확인했어요.
  - 호출: 확정 결과가 `SucceedEntirely`일 때만 `nextPrivateState`를 저장해요(3565–3576).
  - 배포: 확정된 뒤에만 `initialPrivateState`와 서명 키를 저장해요(7660–7682).
  - `findDeployedContract`에 `initialPrivateState`를 넘기면 그 자리에서 바로 저장해요(5432–5433, 5218~).
- 중단은 모두 일상에서 생기는 일만 골랐어요. 탭 닫힘, 새로고침, 망 끊김, 색인기 지연, 생체 인증 창 취소, 기기 바꿈 같은 것이에요. 악의적인 사용자나 고장 난 지갑이 있어야 생기는 장면은 넣지 않았어요.
- "판정"은 사람이 화면을 보고 고르지 않아도 되게 썼어요. 기기 쪽 상태(IndexedDB/localStorage/메모리)와 체인(색인기) 상태 가운데 무엇을 비교하는지 적었어요.
- 시점 표기: T_submit은 지갑이 tx를 제출한 순간, T_final은 색인기가 확정을 알려 준 순간, T_save는 앱이나 라이브러리가 기기 상태를 쓴 순간이에요.

---

## 1. capacity-exchange (apps/demo)

이 데모에서 기기 쪽 상태는 다음 네 가지예요.
- seed 지갑 비밀: `ces-demo-wallets`(localStorage, 평문이거나 passkey PRF로 AES-GCM 암호화)와 passkey credential id(IndexedDB)
- shielded 지갑 동기화 상태: `LocalStorageStateStore`
- 튜토리얼 졸업 플래그: `ces-demo-graduation`
- 호출마다 새로 만드는 일회용 private state

수수료는 CES가 DUST로 대신 내요. "결제형"은 사용자 토큰으로 CES offer를 사서 같은 tx에 합쳐요.

### CX1. 패스키 확인 창이 끊기면 새 패스키가 기존 지갑을 덮어써요
- 전제: 이 브라우저에 passkey로 암호화한 지갑이 하나 이상 있어요(`ces-demo-wallets`의 `encrypted` 항목). 그 지갑 주소에 토큰이 있어요.
- 행동과 중단 시점: 사용자가 "passkey 지갑 만들기"를 눌러요(`apps/demo/src/steps/WalletStep.tsx:57-75`). `enablePasskey`가 먼저 `unlockPasskey()`를 불러요(`apps/demo/src/hooks/useWalletStore.ts:129`). 이때 뜬 생체 인증 창이 꺼져요. 화면 잠금, 시간 초과, 실수로 누른 취소 때문이에요. `navigator.credentials.get`이 예외를 던지고, `unlockPasskey`가 그것을 잡아 `null`을 돌려줘요(`apps/demo/src/lib/cryptoStore.ts:278-297`).
- 후속 행동: 앱은 "passkey가 없거나 지워졌다"고 판단해요. 그래서 곧바로 `setupPasskey()`로 새 passkey를 만들게 해요(`useWalletStore.ts:133`). 사용자는 다시 묻는 것이라 여기고 승인해요. 새 credential id가 같은 키 `'passkey'`에 덮어써져요(`cryptoStore.ts:15, 89, 260`). 그 뒤 평문 지갑만 새 키로 옮겨요(`useWalletStore.ts:140-154`).
- 보호가 없을 때 예상 실패: 예전 passkey로 암호화한 지갑을 열면 복호화가 실패해요(`unlockWallet`). seed가 영구히 사라져요(lost private state). 니모닉을 따로 적어 두지 않았다면 그 주소의 토큰도 되찾을 수 없어요.
- 판정: 시험 전에 `ces-demo-wallets`의 각 `encrypted` 지갑 id와 그 지갑의 shielded 주소를 기록해요. 시험 뒤에는 현재 IndexedDB credential로 각 blob을 복호화해 봐요. 실패 수가 1 이상이면서 체인(색인기)에서 그 주소의 잔액이 0보다 크면 실패로 판정해요. credential id가 시험 전과 달라졌는지도 함께 기록해요.

### CX2. 새 지갑을 처음 동기화하다 탭이 닫히면 영영 "동기화 중"이에요
- 전제: 사용자가 새 지갑을 만들었어요. seed는 이미 `ces-demo-wallets`에 저장됐어요(`useWalletStore.ts` createWallet → `saveRawWallets`). `connect(..., { isNewWallet: true })`가 미리 동기화된 스냅숏 위치부터 따라잡는 중이에요(`apps/demo/src/features/wallet/seed/walletService.ts:77-88`).
- 행동과 중단 시점: `walletFacade.shielded.waitForSyncedState()`(walletService.ts:138)가 끝나기 전에 탭이 닫히거나 새로고침돼요. 동기화 상태 저장 `store.saveShielded`는 첫 동기화가 끝난 뒤 딱 한 번만 일어나요(walletService.ts:146). 그래서 아무것도 저장되지 않아요.
- 후속 행동: 다시 열고 저장된 지갑을 골라요. 이 경로는 `isNewWallet` 없이 `connect(seedHex)`를 불러요(`WalletStep.tsx:91-101`). 저장된 상태도 없고 스냅숏 분기도 타지 않으니 제네시스부터 다시 동기화해요(walletService.ts:77의 조건이 거짓).
- 보호가 없을 때 예상 실패: 화면이 "동기화 중" 스피너에서 멈춘 채 실제로는 끝나지 않거나, 수십 분 이상 걸려요(stuck in progress). 사용자가 다시 지갑 만들기를 누르면 같은 일이 되풀이되고, 지갑만 하나씩 늘어요.
- 판정: 중단 전후로 `LocalStorageStateStore`에 이 coinPublicKey의 shielded 상태 키가 있는지 기록해요. 재접속 후 `appliedIndex` 시작값을 스냅숏 offset(`/wallet-snapshots/<net>-shielded.json`의 offset)과 비교해요. 시작값이 0이고 정해 둔 시한(예: 5분) 안에 `isStrictlyComplete`가 되지 않으면 실패예요. 체인 쪽 기준은 색인기의 현재 zswap 높이예요.

### CX3. 결제형 카운터 증가를 확정 대기 중 새로고침한 뒤 다시 결제해요
- 전제: seed 지갑에 토큰이 있어요. "Pay with Tokens"(결제형 CES) 흐름이에요. 이 흐름은 `findAndIncrementCounter` → `submitCallTx`이고(`apps/demo/src/features/ces/counterContract.ts:84-135`, 제출은 128), offer tx를 사용자 tx와 합쳐 지갑이 서명해요(`packages/providers/src/wallet/cesSteps.ts:288-314`).
- 행동과 중단 시점: 상태가 `submitting`일 때(useCesTransaction.ts:61-69) T_submit 뒤, T_final 전에 탭을 새로고침해요.
- 후속 행동: 다시 열면 지갑 동기화 상태가 첫 동기화 때 저장된 것(walletService.ts:146)이라 결제 전 시점이에요. 첫 tx가 아직 반영되지 않았으면 잔액이 결제 전 그대로 보여요. 화면에도 진행 중인 결제 기록이 없어요(상태는 메모리에만 있어요). 사용자가 다시 "Register User (Pay with Tokens)"를 눌러요(`steps/PlaygroundStep.tsx:227-229` 또는 `steps/PaidExchangeStep.tsx:153`).
- 보호가 없을 때 예상 실패: 첫 tx가 결국 확정되면 카운터가 2 늘고 CES에 두 번 결제돼요(effect twice). 지갑이 같은 코인을 다시 고르면 두 번째 tx가 이중 사용으로 거절돼요. 그러면 사용자는 오류를 보지만, 실제로는 첫 결제가 이미 반영된 뒤예요.
- 판정: 시험 전에 counter `round`(`getCounterValue`, counterContract.ts:29)와 사용자 shielded 잔액을 체인에서 읽어 둬요. 시험 뒤 `round` 증가량이 사용자가 의도한 횟수 1을 넘는지 봐요. 체인에서 이 지갑이 CES offer 출력으로 보낸 결제 건수(같은 offer 통화로 빠져나간 금액)도 1을 넘는지 봐요. 둘 중 하나라도 넘으면 실패예요. 기기 쪽은 새로고침 직후 표시 잔액과 체인 잔액의 차이를 함께 기록해요.

### CX4. 확정 확인 오류에 "170"이 들어가면 앱이 결제째 자동으로 재시도해요
- 전제: CX3과 같은 결제형 흐름이에요. `withDustRetry`가 흐름 전체(새 quote, 새 offer, 새 서명, 새 제출)를 감싸요(`features/ces/useCesTransaction.ts:130-143`). 재시도 판단은 오류 문구 정규식 `/170|InvalidDustProof|dust.*proof/i`와 `/182/`로 해요(`apps/demo/src/utils/retry.ts:33-45`, 재시도는 14-29).
- 행동과 중단 시점: T_submit 뒤 색인기 웹소켓이 끊기거나 지연돼요. 그래서 확정 확인 단계가 예외로 끝나요. 이 예외 문구나 `cause` 문구에 "170"이라는 부분 문자열이 들어 있어요. tx id나 hash 16진수 안에 우연히 "170"이 있거나, 숫자가 섞인 시간 초과 문구일 때예요. 확률로 생기는 일이라 시험에서는 제출 뒤에 그런 문구의 오류를 주입해요.
- 후속 행동: 사용자는 아무것도 하지 않아요. 앱이 스스로 최대 3번까지 다시 해요.
- 보호가 없을 때 예상 실패: 첫 tx가 이미 체인에 들어간 상태에서 두 번째(세 번째) 결제와 증가가 또 들어가요(effect twice). 사용자는 마지막 시도의 성공 화면 하나만 봐요.
- 판정: CX3과 같아요. 시험 전후 counter `round` 차이가 1을 넘거나, 이 지갑에서 CES로 나간 결제 출력이 1건을 넘으면 실패예요. 주입한 오류 문구와 콘솔의 `[CESTransaction] Dust proof error, retrying` 횟수를 함께 기록해요.

### CX5. 무료 민트 확정 직후 새로고침하면 졸업 플래그가 빠져서 또 민트해요
- 전제: 튜토리얼 1단계 "Mint 1,000 Tokens (App Pays DUST)"예요. `findAndMintTokens`가 매번 새 무작위 `privateStateId`와 비밀로 `mint_test_tokens`를 제출하고 확정을 기다려요(`features/ces/tokenMintContract.ts:45-89`, 제출과 확인은 80-81).
- 행동과 중단 시점: T_final 직후, `status`가 `success`가 되어 `markMinted()`가 `ces-demo-graduation`을 쓰기 전에 탭을 새로고침해요(`App.tsx:164-168`, `hooks/useTutorialState.ts:135-138`). 또는 T_submit과 T_final 사이에 새로고침해도 같아요.
- 후속 행동: 튜토리얼 위치는 저장되지 않아요. 졸업 플래그 `hasMintedTokens`도 false라서, 지갑을 연결하면 다시 민트 단계로 가요(`App.tsx:251`). 사용자가 또 민트를 눌러요. 같은 페이지 안의 중복 클릭 막이(`hooks/useSponsoredMint.ts:35-38`, `inFlightRef`)는 새로고침하면 사라져요.
- 보호가 없을 때 예상 실패: 1,000 토큰이 두 번 민트돼요(effect twice). 스폰서 DUST도 두 번 쓰여요. 기기 플래그는 "아직 안 함"인데 체인은 "이미 함"이라 서로 어긋나요.
- 판정: 시험 전후 체인에서 사용자 shielded 주소의 토큰 색 잔액 증가량을 1,000과 비교해요. vault 계약 `counter`(nonce 진행 횟수)의 증가량도 1과 비교해요. 기기 쪽 `ces-demo-graduation.hasMintedTokens`가 체인의 "민트 ≥1회"와 일치하는지도 봐요.

---

## 2. shielded-chips (midnight-examples/examples/shielded-chips)

기기 쪽 상태는 다음과 같아요.
- 테이블 주소 → `{ sk, escrowSalt, escrowedCoin{nonce,color,value,mt_index} }`: IndexedDB, passphrase로 암호화(`ui/src/midnight/contract.ts:44`, `ui/src/midnight/private-state.ts:57-84`)
- 칩 토큰 주소 → house `sk`
- 칩 토큰 주소 자체: localStorage(`ui/src/components/shielded-chips-panel.tsx:118-134`)

체인은 베팅한 코인을 저장하지 않아요. 저장하는 것은 소금 친 commitment뿐이에요(`contract/roulette.compact:177`). 그래서 claim이나 forfeit을 하려면 기기에 남은 escrow 코인과 Merkle 위치가 꼭 있어야 해요(`roulette.compact:211-213, 252-254`).

### SC1. 베팅이 확정된 직후 탭이 닫혀 escrow의 Merkle 위치가 남지 않아요
- 전제: 테이블이 OPEN이고, 플레이어 지갑에 칩이 있어요. 플레이어 private state가 저장돼 있어요(join 때 저장).
- 행동과 중단 시점: "Bet RED/BLACK"을 눌러요(`shielded-chips-panel.tsx:673`). `placeBet`의 진행 순서는 이래요(`ui/src/midnight/shielded-chips-api.ts:385-408`).
  1. `mt_index: 0`인 대기 escrow를 저장해요(397-398).
  2. `betColor` callTx를 보내고, 확정되면 라이브러리가 같은 상태를 저장해요(400).
  3. `escrowMtIndex`로 색인기에 `zswapStartIndex`를 물어요(402, 455-472).
  4. 진짜 `mt_index`를 저장해요(403-406).
  
  중단은 2가 확정된 뒤, 4가 끝나기 전이에요. 그 사이에 탭이 닫히거나 색인기 GraphQL 조회가 실패해요(463, 468, 470에서 throw).
- 후속 행동: 다시 열고 테이블에 자동으로 다시 붙어요. house가 번호를 공개(CLOSED)해요. 플레이어가 claim이나 forfeit을 하려고 해요.
- 보호가 없을 때 예상 실패: `escrowRecorded(ps)`가 false예요(`mt_index > 0` 검사, shielded-chips-api.ts:622-624). 그래서 claim과 forfeit 버튼이 영구히 꺼지고 "This browser has no Merkle index for your escrowed coin"이 떠요(panel:728-731, api:609). 칩은 계약 안에 묶여요. 새로 베팅하는 것도 "Already placed a bet this round"로 막혀요(api:597). 영원히 진행 중이 돼요(stuck).
- 판정: 기기 쪽은 IndexedDB의 `escrowedCoin.mt_index`, 체인 쪽은 `betCommits[pk]` 존재 여부와 betColor tx의 `zswapStartIndex + 위치`예요. `betCommits.member(dappPublicKey(sk))`가 true인데 기기의 `mt_index`가 0이면 실패예요. 체인에서 구한 실제 index와 다를 때도 실패예요.

### SC2. 베팅 응답이 시간 초과된 뒤 다시 베팅하면 대기 escrow가 다른 코인으로 덮여요
- 전제: SC1과 같아요.
- 행동과 중단 시점: 첫 `placeBet`이 397-398에서 코인 A(nonce A)를 기기에 저장하고 `betColor`를 제출해요(T_submit). 그런데 확정을 기다리던 `watchForTxData`가 망 끊김으로 예외를 던져요. `run`이 오류만 보여 주고 끝나요(`ui/src/hooks/use-deployment.ts:117-129`). 첫 tx는 뒤늦게 체인에 들어가요.
- 후속 행동: 색인기가 아직 첫 베팅을 반영하지 않아 화면에 베팅이 없어요. 사용자가 다시 베팅을 눌러요. 두 번째 `placeBet`은 새 `freshChip`(nonce B)를 만들어 397-398에서 기기 상태를 B로 먼저 덮어써요. 그다음 `betColor`는 로컬 검사나 체인에서 "Already placed a bet this round"로 실패해요(`contract/roulette.compact:161`).
- 보호가 없을 때 예상 실패: 체인 commitment는 A를 가리키는데 기기에는 B가 남아요. CLOSED 뒤 claim이나 forfeit이 "Escrowed coin does not match your commitment"로 영구 실패해요(roulette.compact:212-213, 253-254). 화면은 `mt_index`가 0이라 SC1과 같은 경고를 보여요. 원인은 다르지만 되돌릴 길이 없어요(lost private state).
- 판정: 기기의 `escrowedCoin`, `escrowSalt`로 `escrowCommit`(roulette.compact:119-124와 같은 `persistentCommit`)을 계산해요. 그 값을 체인의 `betCommits[pk]`와 비교해요. 다르면 실패예요. 지갑 출력 기록에서 nonce A 코인이 계약 소유 출력으로 체인에 있는지도 함께 기록해요.

### SC3. house의 칩 민트를 확정 대기 중 새로고침한 뒤 다시 민트해요
- 전제: 이 브라우저가 칩 토큰을 배포한 house예요. 플레이어 shielded 주소를 입력했어요.
- 행동과 중단 시점: "Mint"를 눌러요(`shielded-chips-panel.tsx:432-435`). `mintChips`는 매번 새 무작위 nonce로 `mint`를 제출해요(`ui/src/midnight/shielded-chips-api.ts:199-213`, nonce는 208). T_submit 뒤, T_final 전에 탭이 새로고침돼요.
- 후속 행동: 다시 열면 진행 중인 민트 기록이 없어요. house는 나가는 쪽이라 지갑에서 받은 칩을 볼 수 없어요. 플레이어가 "아직 안 왔다"고 해서 같은 금액을 다시 민트해요.
- 보호가 없을 때 예상 실패: nonce가 매번 다르니 원장의 중복 commitment 거절(`contract/chips.compact:126-128`)도 일어나지 않아요. 결국 두 번 민트돼요(effect twice). `_totalMinted`가 2배로 늘어요(chips.compact:250).
- 판정: 시험 전후 칩 계약의 `_totalMinted` 증가량을 의도한 금액과 비교해요. 그 시간 동안 칩 계약을 부른 `mint` tx 수도 1과 비교해요. 플레이어 지갑의 칩 잔액 증가량도 같이 기록해요.

### SC4. match 코인 예치를 확정 대기 중 끊긴 뒤 다시 예치하면 두 번 들어가요
- 전제: house가 테이블을 열었고, 승자 지급용 match 코인을 예치하려고 해요.
- 행동과 중단 시점: "Deposit"을 눌러요(`shielded-chips-panel.tsx:456-460`). `houseDeposit`은 매번 새 `freshChip`을 만들어요(`shielded-chips-api.ts:372-374`). 계약의 중복 검사는 nonce 기준이라(`contract/roulette.compact:137`) 새 nonce에는 걸리지 않아요. T_submit 뒤 확정 확인이 망 끊김으로 예외가 되거나, 탭이 새로고침돼요.
- 후속 행동: 화면의 `houseCoins` 목록에 아직 새 코인이 보이지 않아요(색인기 지연). house가 다시 예치해요.
- 보호가 없을 때 예상 실패: 같은 값의 match 코인이 2개 예치되고 house 지갑에서 칩이 두 번 빠져요(effect twice). 남는 코인은 house가 `houseClaimMatch`로 하나씩 회수해야 해요. 그러지 않으면 계약에 묶여요.
- 판정: 시험 전후 체인 `houseCoins`에서 그 값의 코인 수 증가량을 1과 비교해요. house 지갑의 칩 잔액 감소량을 예치 금액 1회분과 비교해요.

### SC5. 칩 토큰을 배포하다 확정 전에 탭이 닫혀 house 키를 잃어요
- 전제: house가 처음 시작해요. 칩 토큰 주소가 아직 localStorage에 없어요.
- 행동과 중단 시점: "Deploy chips token"을 눌러요. house `sk`는 클릭 순간 `randomBytes32()`로 메모리에서만 만들어져요(`shielded-chips-panel.tsx:309`). `deployChips` → `deployContract` 순서로 진행돼요(`shielded-chips-api.ts:120-131`). 라이브러리는 확정된 뒤에만 private state(sk)를 저장해요(midnight-js-contracts dist/index.js:7676-7681). 주소는 그 뒤에야 `chips.remember`로 localStorage에 써져요(panel:309, 125-127). 중단은 T_submit 뒤, private state 저장 전이에요.
- 후속 행동: 다시 열면 칩 주소가 없어서 배포 버튼이 다시 보여요. house가 다시 배포해요.
- 보호가 없을 때 예상 실패: 첫 칩 계약은 체인에 있지만 그 `theHouse`(=H(sk))를 증명할 sk가 어디에도 없어요(lost private state). 그 계약으로는 민트도 소각도 영영 할 수 없고, 배포 비용만 두 번 나가요. 중단이 저장 뒤, `remember` 전이면 sk는 IndexedDB에 남아요. 하지만 앱이 주소를 잊어서 고아가 돼요.
- 판정: 시험 중 이 지갑이 제출한 칩 배포 tx의 계약 주소를 모두 모아요(체인/색인기). 각 주소에 대해 기기 IndexedDB에 `readHouseSecret`(api:137-142)이 있는지, localStorage 칩 주소와 같은지 비교해요. "체인에 있음 && (sk 없음 || 앱이 가리키지 않음)"인 주소가 하나라도 있으면 실패예요.

---

## 3. battleship (midnight-examples/examples/battleship)

기기 쪽 상태는 게임 주소 → `{ x1, x2, boardState, shotState, sk }`예요. IndexedDB에 passphrase로 암호화해 둬요(`ui/src/midnight/contract.ts:44`). 게임 주소는 localStorage에 있어요(`ui/src/hooks/use-deployment.ts:135,145`). 체인에는 배 위치의 commitment `H(cell, sk)`만 있어요(`contract/battleship.compact` 생성자 52-, acceptGame 80-). 명중 판정 witness는 기기의 x1, x2로 답해요(`contract/witnesses.ts:63`).

### BS1. 상대 수락을 확정 기다리는 중 탭이 닫혀 배 위치를 잃고, 첫 명중에서 게임이 멈춰요
- 전제: player1이 만든 게임에 player2가 주소로 들어왔어요. 들어올 때 `joinBattleship`이 `x1=x2=0`, `UNSET`, 새 `sk`인 초기 상태를 바로 저장해요(`ui/src/midnight/battleship-api.ts:63-66, 112-117`; 라이브러리 dist/index.js:5433).
- 행동과 중단 시점: player2가 배 두 칸(예: 3, 7)을 골라 "Accept"를 눌러요(`ui/src/components/battleship-panel.tsx:137-139`). `localSetBoard`가 x1, x2를 담은 다음 상태를 만들어요(`contract/witnesses.ts:51-54`). 그 상태는 확정된 뒤에만 저장돼요(dist/index.js:3565-3576). 중단은 T_submit 뒤, T_save 전 탭 닫힘이에요.
- 후속 행동: 다시 열면 저장된 sk로 player2 자리는 그대로 인식돼요(`roleOf`, api:207-213). 게임이 진행되다가 player1이 3번 칸을 쏴요. player2가 "Report"를 눌러요.
- 보호가 없을 때 예상 실패: 기기의 x1, x2가 0이라서 화면은 "MISS"라고 해요(panel:226). witness도 MISS로 답해요. 그런데 체인의 board2에는 H(3, sk)가 있어서 `checkBoard2`가 "Cheat Detected: Player 2: claimed a MISS, when it was in fact a HIT"로 매번 실패해요(battleship.compact:229). 차례가 PLAYER_2_CHECK에 영원히 머물러요(stuck). 화면의 "Your waters"에도 배가 없어요(panel:364). 배 위치를 다시 넣을 화면도 없어요.
- 판정: 기기 상태의 (x1, x2, sk)로 `H(x1,sk)`, `H(x2,sk)`를 계산해 체인의 `board2` 집합과 비교해요. 둘 다 들어 있지 않으면 실패예요. 또는 `x1 == 0 && board2State == SET && player2 == getDappPubKey(sk)`이면 실패예요.

### BS2. 게임 배포가 확정되기 전 탭이 닫혀 player1 키와 게임을 함께 잃어요
- 전제: player1이 새 게임을 만들어요.
- 행동과 중단 시점: 배 두 칸을 골라 "Deploy new game"을 눌러요(`battleship-panel.tsx:102-107`). `deployBattleship`이 메모리에서 새 sk와 배 위치로 초기 상태를 만들어 배포해요(`battleship-api.ts:73-87`). 라이브러리는 확정된 뒤에만 그 상태를 저장해요(dist/index.js:7676-7681). 주소는 그 뒤에 localStorage에 써져요(`use-deployment.ts:131-138`). 중단은 T_submit 뒤, private state 저장 전이에요.
- 후속 행동: 다시 열면 게임 주소도 상태도 없어서 배포 화면이 다시 떠요. 사용자가 다시 배포해요.
- 보호가 없을 때 예상 실패: 첫 게임은 체인에 있고 `player1 = H(sk)`인데, 그 sk는 사라졌어요(lost private state). 누군가 그 주소로 수락하더라도 player1은 영영 쏘거나 판정할 수 없어 게임이 멈춰요. 배포 비용도 두 번 나가요.
- 판정: 시험 중 이 지갑이 낸 배포 tx의 계약 주소를 체인에서 모아요. 각 주소마다 기기 IndexedDB에 private state가 있고, 그 `getDappPubKey(sk)`가 체인 `player1`과 같은지 봐요. 일치하는 상태가 없는 주소가 있으면 실패예요.

### BS3. 배포가 확정된 직후, 주소를 기록하기 전에 닫혀 게임이 두 개가 돼요
- 전제: BS2와 같아요.
- 행동과 중단 시점: 배포가 확정되고 라이브러리가 private state와 서명 키를 IndexedDB에 저장했어요(dist/index.js:7676-7681). 앱이 `storage.set(addressKey, a)`(`use-deployment.ts:135`)를 하기 전에 탭이 닫혀요. 시험에서는 그 두 줄 사이에 멈춤을 주입해요.
- 후속 행동: 다시 열면 주소가 없어서 배포 화면이 떠요. 주소는 어디에도 표시된 적이 없어서 사용자는 첫 게임 주소를 몰라요. 다시 배포해요.
- 보호가 없을 때 예상 실패: 체인에 게임 두 개가 생기고 비용도 두 번 나가요(effect twice). 첫 게임의 키는 IndexedDB에 있지만 앱이 가리키지 않아 쓸 수 없는 고아가 돼요. 상대에게 첫 게임 주소를 이미 알렸다면, 상대는 멈춘 게임에서 기다리게 돼요.
- 판정: IndexedDB의 private state가 있는 계약 주소 집합과 localStorage `battleship-ui:contract-address:<net>`이 가리키는 주소를 비교해요. 체인에 배포됐고 기기에 상태도 있는데 앱이 가리키지 않는 주소가 있으면 실패예요. 이 지갑의 배포 tx 수가 의도한 1보다 많아도 실패예요.

### BS4. 게임 중 기기가 꺼져 다른 브라우저에서 이어 하면 자리를 잃고 게임이 영원히 멈춰요
- 전제: player2가 수락을 마쳤고(BS1 문제 없음) 게임이 진행 중이에요. sk와 배 위치는 기기 A의 IndexedDB에만 있어요. 내보내기 화면은 없어요.
- 행동과 중단 시점: 차례가 PLAYER_2_CHECK일 때 기기 A가 꺼지거나 브라우저 데이터가 지워져요. 노트북 배터리가 나가거나, 브라우저가 업데이트되면서 저장소가 날아가는 경우예요.
- 후속 행동: 사용자가 기기 B(같은 지갑 계정)에서 같은 게임 주소로 "Join"해요. `joinBattleship`은 저장된 상태가 없으니 새 sk로 초기 상태를 만들어 저장해요(`battleship-api.ts:99-117`).
- 보호가 없을 때 예상 실패: `roleOf`가 "none"이 되고 "Both seats are taken; you are watching"이 떠요(api:207-213, 235). 원래 sk는 되찾을 수 없어요(lost private state). 상대도 판정을 영원히 기다려요(stuck).
- 판정: 기기 B 상태의 `getDappPubKey(sk)`가 체인의 `player1`, `player2` 어느 것과도 같지 않은데, 이 지갑 계정이 그 자리를 차지한 tx(acceptGame)의 제출자라면 실패예요. 체인 `turn`이 기준 시간(예: 10분) 동안 바뀌지 않는 것도 기록해요.

### BS5. 수락 응답이 시간 초과된 뒤 다른 칸으로 다시 수락하면 기억과 체인이 갈려요
- 전제: BS1과 같아요.
- 행동과 중단 시점: 칸 (3, 7)로 수락했어요. T_submit 뒤 `watchForTxData`가 망 끊김으로 예외를 던지고 `run`이 "Failed while acceptGame"을 보여 줘요(`use-deployment.ts:123-126`). 라이브러리는 확정을 못 봤으니 x1, x2를 저장하지 않아요(dist/index.js:3565-3576). 탭은 열려 있고, 첫 tx는 뒤늦게 확정돼요.
- 후속 행동: 사용자는 실패한 줄 알고 마음을 바꿔 (5, 9)로 다시 수락해요. 색인기가 아직 따라잡지 못했으면 수락 폼이 그대로 보여요. 두 번째 tx는 "There is already a player2"로 거절돼요(battleship.compact:87). 사용자는 자리를 뺏긴 줄 알아요.
- 보호가 없을 때 예상 실패: 실제로는 (3, 7)로 자리를 차지했어요. 그런데 기기는 x=0이라 BS1처럼 첫 명중에서 멈춰요. 사용자 기억(5, 9)도 체인(3, 7)과 달라서, 손으로 되살리려 해도 틀려요(lost private state, stuck).
- 판정: BS1과 같은 비교를 해요(기기 (x1,x2,sk)의 commitment가 체인 board2에 있는지). 여기에 두 번의 시도 칸 가운데 어느 쪽의 `H(cell, sk)`가 board2에 있는지도 기록해서, "첫 시도가 확정됐는데 기기는 몰랐다"를 구분해요.

---

## 4. sotto (sotto)

기기 쪽 상태는 다음과 같아요.
- 회원 비밀: `sotto.member.v1`(localStorage, `ui/src/keys.ts:144-189`)
- 담당자 키: `sotto.officer.v1`
- 내가 보낸 글의 평문 사본: `sotto.sent.v1`(`ui/src/App.tsx:433-448`)
- 회로 private state: 메모리, 호출마다 비밀에서 다시 만듦(`ui/src/chain.ts:130`)

체인에는 내 글이 상대 공개키로 봉인된 암호문으로만 있어서 보낸 사람은 자기 글을 다시 열 수 없어요. 그래서 내 글을 볼 수 있는 길은 `sotto.sent.v1` 사본뿐이에요(App.tsx:716). 봉인할 때 AAD에 `seq`가 들어가요(`src/crypto.ts:92-93`).

### SO1. 신고를 확정 기다리는 중 탭이 닫혀 내 신고 원문이 사라져요
- 전제: 회원으로 등록됐고, 이번 기간에 아직 신고하지 않았어요.
- 행동과 중단 시점: "Seal and file report"를 눌러요(`ui/src/App.tsx:681`). `file`이 봉인하고(604) `callCircuit` → `submitCallTx`로 제출해요(605; `ui/src/chain.ts:120-134`, 제출은 132). 제출이 끝나야(확정 후) `remember(caseId, 0, text)`가 실행돼요(App.tsx:606). 중단은 T_submit 뒤, 606 전 탭 닫힘이에요. Lace가 증명하느라 1분쯤 걸려서 이 창이 넓어요(chain.ts:131).
- 후속 행동: 다시 열어요. 체인에는 case가 생겼어요. 사용자는 "내가 뭐라고 썼는지" 다시 보거나, 담당자 질문에 답하려고 원문을 찾아요.
- 보호가 없을 때 예상 실패: 내 신고 원문이 "Sealed to the other side. Only they can read it."으로만 보여요(App.tsx:716, 757). 원문은 영영 되찾을 수 없어요(lost private state). `filedThisPeriod`가 참이라(597) 다시 써서 낼 수도 없어요.
- 판정: 체인의 내 case(비밀로 계산한 caseId, App.tsx:593-596)마다 `fromReporter == true`인 seq를 나열해요. 각 seq에 대해 `sotto.sent.v1["<caseHex>:<seq>"]`가 있는지 비교해요. 하나라도 없으면 실패예요.

### SO2. 후속 답변 확인이 시간 초과된 뒤 다시 보내면 같은 글이 두 번 붙고, 하나는 담당자가 못 열어요
- 전제: case가 ACKNOWLEDGED이고 담당자가 질문을 보냈어요. 신고자가 답을 써요.
- 행동과 중단 시점: "Seal and send to officer"를 눌러요. `send`는 `seq = c.messageCount`를 화면에 있던 ledger에서 읽어요(App.tsx:722). 그 seq를 AAD에 넣어 봉인하고 `reporterMessage`를 제출해요(725). T_submit 뒤 확정 확인이 망 끊김으로 예외가 되고 `Action`이 오류를 보여 줘요(App.tsx:115-128). `remember`(729)도 `setReply('')`도 실행되지 않아 입력란에 글이 남아요. 첫 tx는 뒤늦게 확정돼요.
- 후속 행동: 사용자가 같은 글로 다시 "보내기"를 눌러요. 화면 ledger는 20초마다 갱신돼요(App.tsx:76). 갱신 전이면 seq가 옛 값 n 그대로예요.
- 보호가 없을 때 예상 실패: 계약은 중복을 막지 않고 늘 `messageCount`로 덧붙여요(`contract/sotto.compact:123`, `reporterMessage` 259-). 그래서 같은 답이 seq n과 n+1에 두 번 실려요(effect twice). 두 번째 암호문은 AAD seq가 n인데 자리 n+1에 있어서 담당자가 열지 못해요(crypto.ts:92-93, 125-). 갱신 뒤에 다시 보냈다면 둘 다 열리지만, 같은 답이 두 번 보여요. 기기 사본은 `"<case>:n"` 하나만 남아요.
- 판정: 체인에서 그 case의 seq별 `fromReporter`와 암호문 수를 세요. 사용자가 의도한 보내기 횟수 1보다 늘어난 `fromReporter` 메시지 수가 많으면 실패예요. 담당자 키로 각 seq를 열어 보고 `open`이 실패하는 seq가 있으면 실패예요. 기기 `sotto.sent.v1`의 seq 집합과 체인 `fromReporter` seq 집합도 비교해요.

### SO3. 담당자 질문을 보내다 새로고침하면 담당자가 자기 질문을 못 보고 다시 보내요
- 전제: 담당자 브라우저에 `sotto.officer.v1`이 있고, case가 ACKNOWLEDGED예요.
- 행동과 중단 시점: 담당자가 "Seal and send to reporter"를 눌러요. `officerMessage`가 신고자 상자키로 봉인해 제출해요(App.tsx:727). 중단은 T_submit 뒤, `remember`(729) 전 새로고침이에요.
- 후속 행동: 다시 열면 자기 질문이 "Sealed to the other side"로만 보여요. 신고자 상자로 봉인했으니 담당자는 열 수 없고, 사본도 없어요(App.tsx:716). 담당자는 질문이 제대로 갔는지 확신하지 못하고, 내용을 기억나는 대로 다시 써서 보내요.
- 보호가 없을 때 예상 실패: 담당자 쪽 원문은 사라져요(lost private state). 신고자에게는 비슷하지만 다른 질문 두 개가 가요(effect twice). 응답 시계 기록에는 남지 않지만 대화 기록이 어긋나요.
- 판정: 체인 case에서 `fromReporter == false`인 seq마다 담당자 브라우저의 `sotto.sent.v1["<case>:<seq>"]`가 있는지 비교해요(없으면 실패). 시험 구간에 늘어난 담당자 메시지 수를 의도한 1과 비교해요.

### SO4. 비공개 창에서 신고한 뒤 탭이 닫히면 회원 비밀이 함께 사라져요
- 전제: 신고자가 흔적을 남기지 않으려고 브라우저 비공개(사생활 보호) 창을 써요. 이런 창은 닫으면 localStorage가 지워지거나, 저장이 아예 막혀요. 쓰기가 막혀도 `put`은 오류를 삼켜요(`ui/src/keys.ts:154-161`, 주석 "keys live for this page only"). 화면은 정상처럼 보여요.
- 행동과 중단 시점: "Create my credential"(App.tsx:525) → member key를 담당자에게 전달 → 담당자가 등록 → 신고(SO1 흐름)까지 마쳐요. 그 뒤 "Back up credential"(App.tsx:631)을 하기 전에 창이 닫혀요. 시험에서는 `localStorage.setItem`이 throw하는 환경을 주입하거나 저장소를 지워 재현해요.
- 후속 행동: 담당자 질문을 보려고 다시 열어요.
- 보호가 없을 때 예상 실패: 회원 비밀이 없으니 내 case id도, 신고자 상자키(`reporterBoxKeys`)도 계산할 수 없어요. 담당자 질문도 읽지 못하고, `reporterMessage`로 답할 수도 없어요(sotto.compact:259-). 등록된 member key는 체인에 남지만 쓸 수 없어요(lost private state). 담당자 쪽 case는 답을 기다리는 채로 남아요(stuck).
- 판정: 체인 `memberKeys`에 시험 전에 기록한 이 회원의 member key가 있고 case도 있는데, 기기에 `sotto.member.v1`이 없거나 그 `memberKey(secret)`가 기록한 member key와 다르면 실패예요. 저장 시도가 예외로 삼켜졌는지도 함께 기록해요.

### SO5. 기간 끝에 신고하다 확인이 끊기고 다음 기간에 다시 열면 같은 신고를 또 접수해요
- 전제: 기간(`periodSecs`, 기본 30일)이 거의 끝나 가요. 회원이 이번 기간에 아직 신고하지 않았어요.
- 행동과 중단 시점: SO1과 같이 신고해요. T_submit 뒤, 606 전에 확인이 끊기거나 탭이 닫혀요. 첫 tx는 기간 N 안에 확정돼요.
- 후속 행동: 사용자가 다음 기간(N+1)에 다시 열어요. `filedThisPeriod`는 지금 기간 시작 이후에 연 case만 봐요(App.tsx:597). 그래서 false가 되고 신고란이 다시 열려요. 기간 N의 case는 목록에 보이지만 원문 사본이 없어 자기 것인지 알아보기 어려워요(SO1). 사용자는 첫 신고가 실패했다고 여기고 같은 내용을 다시 내요.
- 보호가 없을 때 예상 실패: 계약의 중복 막이는 같은 기간에만 듣기 때문에(sotto.compact:176, caseId = H(sk, period, contract)) 두 번째 신고가 새 case로 접수돼요. 사건 하나가 case 둘이 되고, 공개 `caseCount`와 응답 시계 통계가 둘로 세져요(effect twice).
- 판정: 체인에서 이 비밀로 계산한 최근 기간들의 caseId(App.tsx:593-596)를 세서, 의도한 신고 횟수 1과 비교해요. 시험 전후 `caseCount` 증가량을 1과 비교해요. 각 case의 seq 0에 대한 기기 사본 유무도 기록해요.
