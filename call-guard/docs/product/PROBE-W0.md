# PROBE-W0: 전제 탐침 결과 (MASTER-PLAN C1, C14)

작성: P0 갈래(Opus), 2026-12-20(UTC). 기준 커밋 `b4bc291`. `src/`는 고치지 않았어요.
돌린 것: 실제 Chromium(Playwright chromium-1243)에서 call-guard 브라우저 진입점 + 가짜 SDK + 가짜 인덱서(`test/browser/run.ts`과 같은 방식). 로컬 devnet은 쓰지 않았어요(거래를 보내지 않음). 제3자 코드는 `/tmp/p0-thirdparty`에 읽기 전용으로 받아 `npm install --ignore-scripts`와 `tsc --noEmit`만 돌렸어요.

## 0. 결론 먼저

| 질문 | 답 | 로그 |
|---|---|---|
| (1) 인메모리 저장소 + call-guard, 새로고침 뒤 `reconcile()` | 끊긴 호출이 있으면 **`conflict`**(빈 저장소든 bboard식 새 비밀키든). 끊긴 호출이 없으면 **`[]`**이고 상태는 그냥 사라짐. `stored`가 되는 건 DApp이 호출 전과 똑같은 상태를 다시 만들 때뿐 | `test/logs/probe-W0-1-inmem.txt` |
| (2) 공식 Level 저장소(6.0.0)를 Chromium에서 | **잘 돼요.** 새로고침·브라우저 강제 종료 뒤 그대로, 두 번째 탭도 막히지 않고 서로의 쓰기를 읽어요. call-guard를 얹으면 끊긴 호출이 `stored`로 정해지고 새로고침 뒤에도 남아요. 빈틈 두 개: 잠금 없는 동시 쓰기에서 갱신 유실(100 중 49~21 잃음), 새 저장소에 두 탭이 50 ms 안에 서로 다른 id를 처음 쓰면 한 줄을 못 읽음(10/10) | `test/logs/probe-W0-2-level.txt` |
| (3) bboard-ui(28b5603)가 midnight-js 6.0.x로 빌드되나 | **안 돼요.** 저장소가 보관(archived) 상태이고 4.1.1(옛 `@midnight-ntwrk` 범위)에 묶여 있어요. 기계적으로 이름만 바꾸면 타입 오류 22개(API가 바뀜)와 Compact pragma 불일치가 나요 | `test/logs/probe-W0-3-bboard.txt` |
| (4) audit이 찾아야 할 저장소 줄 | 12개 저장소에서 **24줄**로 확정(아래 4절). 표에서 센 19줄과 다른 이유: 범위로 적힌 행을 실제 저장 코드 줄 하나하나로 나눴고, 저장 코드가 아닌 3줄을 뺐어요. 80%면 20줄 | `test/logs/probe-W0-4-audit-lines.txt` |
| C14 여섯 DApp의 비공개 상태 타입 | 6개 중 **3개가 I26에 걸려요**: Zktrader(`Map`, `Buffer`), ShadowMarket(`Map`), naval-battle(`Buffer`. 실제 화면이 쓰는 경로). `Date`·`Set`·명시적 `undefined`·클래스 인스턴스는 0개 | `test/logs/probe-W0-5-c14-types.txt` |

**FINAL-PLAN이 요구한 명시:** (2)에서 공식 Level 저장소는 브라우저에서 이미 잘 돼요. 그러니 ① vault는 "Level 감싸기"(Web Locks로 쓰기 직렬화 + 세대 번호 + 백업에 일지 싣기)로 줄여야 해요. 새 암호화 IndexedDB 저장소를 따로 만들 이유는 이번 측정에서 나오지 않았어요.

## 1. (1) 인메모리 저장소 + call-guard

방법: `test/probe/page.ts`의 `?store=mem`(bboard-ui `in-memory-private-state-provider.ts`를 6.0 `forContract` 모양으로 줄인 것). 상태는 bboard처럼 `{ secretKey: Uint8Array(32), votes: bigint }`. 호출이 `submitted` 이벤트를 낸 직후(착지 전) 탭을 새로고침해요. 일지는 IndexedDB라 남아요.

| 장면 | 새로고침 뒤 저장소 | DApp 재시작 경로 | `reconcile()` | 끝 상태 |
|---|---|---|---|---|
| M1 | `null` | 아무것도 안 함 | `conflict` | 저장소 `null`, 일지 항목 남음 |
| M2 | `null` | bboard `getPrivateState()`: 없으면 **새 난수 비밀키** | `conflict` | 새 키 상태 그대로. `resolve('store')`를 하면 원래 키 + votes 1이 들어가지만, 다음 새로고침에 다시 `null` |
| M3 | `null` | 없으면 **고정** 초기 상태(호출 전과 같음) | `stored` | votes 1. 다음 새로고침에 다시 `null` |
| M4 | `null` | bboard식 새 난수 | 착지 전 `pending` → 착지 뒤 `conflict` | 새 키 상태 |
| M5(끊김 없음) | `null` | — | `[]`(일지 비어 있음) | 상태가 조용히 사라지고, bboard 재시작은 다른 비밀키를 만듦(글쓴이가 아니게 됨) |

해석:
- FINAL-PLAN 1절 4번의 추정("인메모리 앱에 본체를 끼워도 지킬 것이 없다")이 **맞아요**. 거기에 하나 더 보탤 것: 끊긴 호출이 있으면 일지(암호화 IndexedDB)가 그 호출의 다음 상태를 **유일하게 남은 사본**으로 들고 있어요. `conflict`는 "덮어쓰지 않음"이라 안전하지만, 사용자가 `resolve('store')`해도 인메모리 저장소라 다음 새로고침에 다시 사라져요.
- 즉 인메모리 앱에서 call-guard가 줄 수 있는 것은 `conflict` 표시뿐이에요. 저장소가 남지 않으면 본체의 약속(I5 "착지한 새 상태가 기기에 있다")은 새로고침 한 번까지만 지켜져요.

## 2. (2) 공식 Level 저장소(`@midnightntwrk/midnight-js-level-private-state-provider` 6.0.0, npm latest)를 Chromium에서

방법: 같은 페이지의 `?store=level`. esbuild로 브라우저용으로 묶으면 `level`이 `browser-level`(IndexedDB)로 풀려요. 비밀번호는 정책(16자 이상 등)을 지키는 고정값.

| 장면 | 결과 |
|---|---|
| L1 새로고침 / 브라우저 SIGKILL 뒤 같은 프로필 | 둘 다 같은 값을 읽음. 첫 연산 181~193 ms(PBKDF2 60만 회), 그다음 2~9 ms. `exportPrivateStates()` 동작(686바이트) |
| L2 두 탭, 차례로 쓰고 읽기 | 서로의 쓰기를 바로 읽음. 두 번째 탭이 막히지 않음(#1232의 LOCK 문제는 Node LevelDB 이야기이고 브라우저에서는 연산마다 IndexedDB를 열고 닫아요) |
| L3 새 저장소에서 두 탭이 **동시에** 서로 다른 id를 처음 씀 | **10/10에서 한 줄을 못 읽음**: `PrivateStateDecryptionError: Salt mismatch` |
| L3b 같은 경주, 시차 d | 같은 id(두 탭이 한 계약에 처음 들어옴)는 d=0~800 ms에서 0/30. 다른 id는 d=0·50 ms에서 5/5, d≥100 ms에서 0/5 |
| L4 두 탭이 잠금 없이 같은 id를 읽고-고치고-쓰기 50회씩 | 5회 모두 갱신 유실: 100 대신 79, 54, 54, 51, 51 |
| L5 call-guard + Level, 제출 직후 새로고침 | 새로고침 뒤 저장소에 호출 전 상태가 남아 있고, `reconcile()` → `stored`. 다시 새로고침해도 votes 1 |
| L6 call-guard + Level, 두 탭이 동시에 호출 | 하나 `stored`, 하나 `busy`(Web Locks). 새로고침 뒤 votes 1 |

원인(코드 위치는 설치된 `dist/index.js`):
- L3: 저장소에 메타데이터가 없으면 탭마다 소금을 새로 뽑고(`resolveStoreSalt`, 675행), 메타데이터 쓰기가 탭 사이에 원자적이지 않아요. 직렬화는 `withDbLock`(564~584행)뿐인데 이건 한 페이지 안의 큐예요. 나중에 메타데이터를 쓴 탭의 소금이 이기고, 진 탭이 그 사이 쓴 줄은 API로 못 읽어요(암호문과 비밀번호는 남아 있어 손으로는 풀 수 있어요). midnight-examples의 "canary"(처음 열 때 고정 id 한 줄을 씀)가 사실상 이 창을 닫아요. 같은 id 경주는 문제없기 때문이에요.
- L4: 공급자에 탭 사이 잠금이 없어요. call-guard는 자기 호출만 Web Locks로 묶어요(L6). DApp이 guard 밖에서 하는 쓰기(초기 상태 만들기 등)는 여전히 경주해요.

판정: **Level은 브라우저에서 잘 돼요.** FINAL-PLAN ①의 "공식 Level 저장소는 … 두 번째 탭을 막지 못한다"는 브라우저에서는 사실이 아니에요(막히지 않고 같이 읽고 써요). 진짜 빈틈은 "탭 사이 쓰기 잠금이 없다"(L4)와 "첫 쓰기 소금 경주"(L3)이고, 둘 다 감싸는 층(Web Locks 아래에서 쓰기 + 처음 열 때 canary 한 줄)으로 닫혀요. 이 두 빈틈은 vault의 끝 기준 V2(두 탭 동시 쓰기 유실 0)의 출발점으로 쓸 수 있어요: 감싸지 않은 Level은 V2를 못 넘어요(L4).

## 3. (3) bboard-ui 빌드

- 고정 커밋 `28b5603`이 upstream HEAD이고 README 첫 줄이 "This repository is archived and no longer maintained … replacements live in midnight-examples"예요.
- 그대로(4.1.1): `npm install --ignore-scripts` 성공(867개). 이건 6.0이 아니에요.
- 6.0.0으로 기계적 변경(범위 이름 `@midnight-ntwrk/midnight-js-*` → `@midnightntwrk/midnight-js-*`, wallet-sdk 2.0.1, dapp-connector-api 4.1.0; `midnight-js-network-id`는 npm에 6.x가 없어 뺌): 설치 성공. compactc 0.37.0이 `pragma language_version 0.23`을 거부해서 `>= 0.23`으로 고치면 컴파일됨.
- `tsc --noEmit`: contract 2, api 7, bboard-ui 자체 13, 합쳐 **22개** 오류. 종류: import 경로가 `midnight-js-protocol/v9/...`로 옮겨감(8), `network-id` 패키지 없어짐(2), `PrivateStateProvider`의 `setContractAddress()`·`get()`이 `forContract(addr).get()`로 바뀜(5), ledger v8→v9 타입(2), `WalletProvider`·`MidnightProvider`에 `supportedEras` 필요·`UnboundTransaction` 없어짐·`FetchZkConfigProvider` 옵션(4), 작업공간 import(1). bboard-ui 빌드 스크립트는 `tsc && vite build`라 여기서 멈춰요.
- 대체 후보 `midnightntwrk/midnight-examples`(`1cfc18e`, 2026-12-18): `toolchain.json`이 우리와 똑같은 판(compactc 0.37.0, midnight-js 6.0.0, devnet 이미지 node 2.1.101·indexer 4.4.101·proof-server 9.0.2)을 고정해요. 화면 6개 중 battleship·private-party·shielded-chips는 `"persistent"` = **Level 저장소를 브라우저에서 쓰고**(비밀번호 카드 + canary), hello-world·calculator·token-transfers는 `"memory"`예요. battleship 계약은 compactc 0.37.0으로 컴파일됐고 `npm install --ignore-scripts`도 됐어요. 화면 빌드(`npm run build`가 저장소 스크립트 `copy-zk.mjs`를 돌림)는 이 세션의 권한 확인에서 막혀 **돌리지 않았어요**.

## 4. (4) audit 대상 줄 목록(확정)

각 줄은 고정 커밋에서 `git show <commit>:<file>`로 그 줄을 찍어 확인했어요(`test/probe/audit-lines.sh`). 분류는 DAPP-SCAN의 것을 따랐어요.

| # | 저장소 | 커밋 | 파일:줄 | 분류 | 줄 내용(요지) |
|---|---|---|---|---|---|
| 1 | midnight-passport-sdk | 9435319 | packages/adapter-browser/src/index.ts:27 | H | `navigator.locks.request(name, fn)` |
| 2 | midnight-passport-sdk | 9435319 | packages/adapter-waas/src/metadata.ts:48 | H | `navigator.locks.request('passport:waas-metadata', { ifAvailable: true }…` |
| 3 | capacity-exchange | 9876662 | packages/midnight-core/src/inMemoryPrivateStateProvider.ts:34 | B | `exportPrivateStates()` → not implemented |
| 4 | capacity-exchange | 9876662 | packages/midnight-core/src/inMemoryPrivateStateProvider.ts:37 | B | `importPrivateStates()` → not implemented |
| 5 | capacity-exchange | 9876662 | packages/midnight-core/src/contractProviders.ts:40 | A | `privateStateProvider: inMemoryPrivateStateProvider()` |
| 6 | example-bboard | 28b5603 | bboard-ui/src/contexts/BrowserDeployedBoardManager.ts:226 | A | `inMemoryPrivateStateProvider<string, BBoardPrivateState>()` |
| 7 | example-bboard | 28b5603 | bboard-ui/src/in-memory-private-state-provider.ts:147 | B | 직접 짠 `exportPrivateStates` |
| 8 | example-bboard | 28b5603 | bboard-ui/src/in-memory-private-state-provider.ts:159 | B | 직접 짠 `importPrivateStates` |
| 9 | blindcartel | b708d86 | web/src/lib/BrowserBlindCartelManager.ts:63 | A B | 입찰 비밀 `localStorage.setItem(` |
| 10 | blindcartel | b708d86 | web/src/lib/BrowserBlindCartelManager.ts:137 | A | `privateStateProvider: inMemoryPrivateStateProvider()` |
| 11 | blindcartel | b708d86 | web/src/in-memory-private-state-provider.ts:77 | B | 직접 짠 `exportPrivateStates` |
| 12 | blindcartel | b708d86 | web/src/in-memory-private-state-provider.ts:88 | B | 직접 짠 `importPrivateStates` |
| 13 | midnight-sealed-bid-marketplace | b6b56d2 | frontend/src/lib/midnight.ts:84 | B | `exportPrivateStates()` → 'Not implemented.' |
| 14 | midnight-sealed-bid-marketplace | b6b56d2 | frontend/src/lib/contract.ts:110 | A H | `localStorage.setItem(\`auction_secret_${contractAddress}\`…` |
| 15 | midnight-sealed-bid-marketplace | b6b56d2 | frontend/src/lib/secret.ts:14 | A H | `localStorage.setItem(\`private-auction:${role}:…\`` |
| 16 | midnight-sealed-bid-marketplace | b6b56d2 | frontend/src/app/create/page.tsx:118 | H | 내 경매 목록 `localStorage.setItem('midnight_custom_auctions'…` |
| 17 | midnight-sealed-bid-marketplace | b6b56d2 | frontend/src/components/AuctionDashboard.tsx:103 | H | 같은 목록 갱신 |
| 18 | sotto | 42dde8e | ui/src/keys.ts:20 | A B | 멤버 비밀 `localStorage.setItem(k, v)` |
| 19 | sotto | 42dde8e | ui/src/App.tsx:635 | B | 백업 파일 `download('sotto-credential.txt', …)` |
| 20 | sotto | 42dde8e | ui/src/chain.ts:84 | A | `privateStateProvider: inMemoryPrivateStateProvider()` |
| 21 | sotto | 42dde8e | ui/src/App.tsx:444 | H | 보낸 원문 `localStorage.setItem(SENT, …)` |
| 22 | midnight-seabattle | 77d7b15 | battleship-ui/src/MyBattles.tsx:157 | H | Firestore `collection(getFirestore(), …)` |
| 23 | midnight-sea-battle-hackathon | 3fb6e41 | src/services/private-state-provider.ts:27 | A B | 비공개 상태 `localStorage.setItem(…)` |
| 24 | midnight-sea-battle-hackathon | 3fb6e41 | src/services/private-state-provider.ts:40 | A | `localStorage.clear()`(전체 삭제) |

뺀 줄(DAPP-SCAN에 A·B·H로 적혔지만 저장 코드가 아님): example-bboard `api/src/index.ts:69`(TODO 주석), sotto `ui/src/App.tsx:531-535·633-647` 중 635를 뺀 나머지(화면 문구), sea-battle-hackathon `src/services/game-service.ts:64-66`(상태가 없을 때 던지는 결과 줄).
12개 중 sereno·example-counter·shadowvault·zip은 A·B·H 행이 없어 0줄이에요. 같은 grep에서 보였지만 DAPP-SCAN에 A·B·H로 없는 줄(capacity-exchange `localStorageStateStore.ts:7`, seabattle `BrowserGameLocalState.ts:33`, zip `frontend/src/services/zipCryptoService.ts:37`, blindcartel `progress.ts:185` 등)은 분모에 넣지 않았어요. audit이 이걸 찾아도 감점하지 않는 쪽을 제안해요.

## 5. C14 여섯 DApp의 비공개 상태 타입(1시간)

저장소 이름은 `state-loss-evidence-2026-12-19/collect-midnight-dapps.md`에서 찾았어요(DAPP-SCAN은 넷을 못 찾았다고 적었어요). sereno는 DAPP-SCAN 커밋, 나머지는 오늘 HEAD. "판정"은 `test/probe/c14-check.ts`가 각 DApp 코드대로 만든 상태를 `assertJournalable`(src)에 넣은 결과예요.

| DApp | 커밋 | 타입 파일:줄 | 들어 있는 것 | Map/Set/Date/undefined/클래스 | 판정 |
|---|---|---|---|---|---|
| sereno | 630fcba | contract/src/witnesses.ts:11-32 | `Uint8Array`, `bigint`, `number`, `null`, 객체 배열 | 없음. 키는 `crypto.getRandomValues`(witnesses.ts:41) | 통과 |
| naval-battle (ErickRomeroDev/naval-battle-game_v2) | 083f623 | src/features/battle-naval/libs/contract/witnesses.ts:4-9 | `Uint8Array`, `Record<string, string[]>` | 타입엔 없음. 다만 화면이 쓰는 `unsafeCryptography`(battle-naval.tsx:141)의 `randomSk`가 `fromHex`(cryptography.ts:29) = `Buffer.from` | **거부: `Buffer` at secretKey**. `webCryptoCryptography` 경로면 통과 |
| Zktrader (yashbaing/Zktrdermidnight) | 9e42e38 | midnight-zk-trader/contract/src/witnesses.ts:27-60 | `Uint8Array`, `bigint` 잔액, `orders: Map<bigint, …>`(40), 선택 칸 둘(48, 56) | `Map`(40·75·164·188), 키가 node `crypto.randomBytes`(19·68) = `Buffer` | **거부: `Buffer`, 고쳐도 `Map`** |
| hack-midnight (esis8/hack-midnight) | 707cd50 | contract/src/witnesses.ts:4-8 | `bigint` 둘, enum(`number`) | 없음 | 통과 |
| ShadowMarket (Gamferno/ShadowMarket) | b041811 | src/types/index.ts:33-39 (+ 영수증 19-31) | `Uint8Array`, `receipts: Map<string, ShieldedBetReceipt>`(36), 선택 칸 셋 | `Map`(36, witnesses.ts:143). 선택 칸은 값이 있을 때만 씀(contract.ts:403-404) | **거부: `Map` at receipts** |
| passport (midnightntwrk/passport) | 82f07dd | contract/src/wallet/witnesses.ts:19-34 (`CoinStorePrivateState`) | 문자열, `Record`, `true`, 리터럴 `2` | 없음. 파일 2행이 "The store is JSON-safe", 선택 칸은 구조 분해로 지움(86행) | 통과 |

B5 판단 재료: 걸리는 것은 `Map` 2곳과 `Buffer` 2곳이에요. `Date`·`Set`·명시적 `undefined`·클래스 인스턴스는 0곳이에요. `Buffer`는 B5 목록(`Map`·`Set`·`Date`·`undefined`)에 없는데, 이번에 `Map`만큼 나왔어요. midnight-js-utils 6.0의 `fromHex`도 여전히 `Buffer`를 돌려줘요(설치본 `dist/index.js:996`).
덧붙임: naval-battle(battle-naval.tsx:101-104, Level은 주석 처리)과 ShadowMarket(midnight-preprod-providers.ts:116)은 지금 HEAD에서 **인메모리** 공급자를 써요. 1절의 결과가 그대로 적용돼요.

## 6. 제품 계획을 바꾸는 것

1. **① vault → "Level 감싸기"로 줄이기(FINAL-PLAN 규칙 그대로).** 공식 Level이 브라우저에서 남고(새로고침·강제 종료), 탭끼리 읽고 써요. 그리고 공식 예제 저장소(midnight-examples, 12/18)가 이미 그걸 브라우저 저장소로 쓰고 있어요("공식 브라우저 저장소가 나오면"의 조건이 이미 참). 남는 가치는 감싸는 층이에요: Web Locks로 쓰기 직렬화(L4 유실 막기), 처음 열 때 canary(L3 막기), 세대 번호, 백업에 일지 항목 싣기. FINAL-PLAN ①의 "두 번째 탭을 막지 못한다"는 문장은 고쳐야 해요.
2. **V5 제3자 대상 바꾸기.** bboard-ui@28b5603은 보관 상태이고 6.0에서 빌드가 안 돼요(22 오류). 같은 판을 고정한 midnight-examples로 옮기는 것을 제안해요: 인메모리 화면(hello-world 등)에 "감싼 Level"을 끼우는 것과 이미 Level을 쓰는 화면(battleship)에 guard를 끼우는 것 둘 다 해볼 수 있어요. bboard를 고집하면 "미통과, 이유: 6.0 포팅 필요(22 오류)"로 보고하게 돼요. 이 판단은 조정자·사용자 몫이에요.
3. **비밀번호가 진짜 문제예요.** Level은 16자 이상 비밀번호를 요구하고, 예제는 세션마다 사용자에게 입력받아요. bboard·sotto 등이 인메모리·localStorage를 고른 이유일 수 있어요(추정). vault가 키를 어디서 얻는지(지갑 서명에서 파생? 사용자 입력?)가 C2 계약에서 먼저 정해져야 해요.
4. **B5는 `Map`과 `Buffer`부터.** C14에서 `Date`·`Set`·`undefined`는 0곳이었어요.
5. **A1 분모는 24줄, 합격 20줄.** "19줄"을 이 목록으로 바꿔 주세요.
6. **upstream 이슈 초안 후보(보내지 않음):** Level 공급자 첫 쓰기 소금 경주(L3)와 탭 사이 잠금 없음(L4). 둘 다 재현이 `test/probe/run.ts level`에 있어요.

## 7. 다시 돌리기·한계

- `node test/probe/run.ts mem` / `node test/probe/run.ts level`(Playwright 경로는 `PLAYWRIGHT_PATH`, 기본 `/opt/node-tools/node_modules/playwright/index.js`), `node test/probe/c14-check.ts`, `bash test/probe/audit-lines.sh`(제3자 저장소가 `/tmp/p0-thirdparty`에 있어야 함). 이 하네스는 `npm test`에 넣지 않은 일회용이에요.
- 가짜 SDK·가짜 인덱서예요. 실제 증명·지갑·devnet은 안 썼어요. Level 측정은 Chromium 한 판(chromium-1243)뿐이고 Safari·Firefox는 미시험이에요.
- L3·L4는 같은 프로필의 두 탭을 CDP로 동시에 움직인 결과예요. 사람이 두 탭을 쓰는 실제 빈도는 모르고, 회수도 적어요(L3 10회, L3b 회당 5회, L4 5회).
- (3)의 midnight-examples 화면 빌드는 돌리지 않았어요(권한 확인에서 막힘). "빌드된다"는 이 문서에서 주장하지 않아요.
