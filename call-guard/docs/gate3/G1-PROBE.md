# G1 빌드 탐침 결과 (2026-12-21)

봉인 규칙 `docs/gate3/G1-SELECTION-RULE.md`를 한 글자도 고치지 않고 그대로 따랐어요. 탐침 전후 해시가 같아요.

- `sha256 839216af8364594b2609da4b2efe5cfbdbecd7cf69d6c201f1e42839e2656747` (탐침 시작 때 확인, 변경 없음)

## 0. 한눈에 보기

| 항목 | 값 |
|---|---|
| 후보 모음 | 24곳 (DAPP-SCAN 저장소 12 + midnight-examples 앱 폴더 12) |
| 빼고 남은 것 | 22곳 (passport-sdk, voting 제외) |
| 자격 셋 다 맞음 | **7곳** (10개보다 적어서 7곳 전부가 후보예요) |
| 빌드된 앱 | 6곳 (그대로 SDK 6: 2, 옮겨서 빌드: 4), 빌드 안 됨: 1 |
| **도달 범위 숫자 (그대로 SDK 6로 빌드)** | **2** (자격 7곳 중 2곳, 모음 22곳 중 2곳) |
| G1 네 곳 | capacity-exchange(옮김), shielded-chips, battleship, sotto(옮김) |
| 늘린 목표 +2 | midnight-sealed-bid-marketplace(옮김), blindcartel(옮김) |

규칙 6절 2항(4개에 누적형이 없으면 4번째 교체)은 해당이 없어요. 후보 7곳이 모두 누적형이에요.

## 1. 환경과 기준

탐침 도구 쪽 버전은 call-guard 개발 환경에 맞췄어요 (5절 2항 "옮기기"의 목표).

| 항목 | 값 | 근거 |
|---|---|---|
| Node / npm | 22.23.5 / 10.9.9 | 이 세션 |
| Compact 컴파일러 | **0.37.0** (language 0.29.0, 2026-12-01 빌드) | `/tmp/compactc-dl/compactc --version`, `test/fetch-voting.sh`가 쓰는 것과 같은 판 |
| compact-runtime | 0.22.0 | 컴파일러 0.37.0 릴리스 노트, `package.json` devDependencies `^0.22.0` |
| midnight-js 패키지 | 6.0.0 (contracts, types, utils, indexer, http-client-proof, level-private-state, node-zk-config, testkit-js, protocol) | `package-lock.json` |
| ledger-v9 / onchain-runtime-v4 / wallet-sdk | 1.0.2 / 4.0.2 / 2.0.1 | `package-lock.json` |
| midnight-examples 머리 커밋 | `1cfc18eb97962dc72cf8d989ed7b3f26d737ac10` (2026-12-18) | 탐침 날 기본 가지(`git clone` 기본값) |

이 환경에서 컴파일러는 0.37.0 하나뿐이에요. `compact` 명령은 없어서 `compact compile …`을 `compactc …`로 넘기는 얇은 셸 겹(`/home/user/probe-bin/compact`, 저장소 밖)을 썼어요. `+0.31.1` 같은 판 지정은 받아 주지 않아요. 지정된 판을 내려받는 길은 막혀 있어요 (예: `fetch-compactc`가 `api.github.com … 401 Unauthorized`).

작업 위치: 복제는 `/home/user/probe-src/<이름>`(저장소 밖, 커밋 안 함). 설치는 `npm install --ignore-scripts`, bun은 `--ignore-scripts`, yarn은 `--mode=skip-build`로 했어요. 실행한 스크립트는 읽고 나서 돌렸어요 (복사·`tsc`·`vite build`·`next build` 종류). `copy-zk.mjs`(examples)와 `sync-zk-assets.mjs`(blindcartel)는 돌린 뒤에 내용을 읽어서 파일 복사뿐인 것을 확인했어요. 로그는 `docs/gate3/probe-logs/`에 있어요.

## 2. 후보 거르기 (22곳 전부)

3절 자격: ① 브라우저 UI(웹 패키지에 index.html과 vite/webpack/next 설정) ② 비공개 상태를 바꾸는 호출(증인이 상태를 돌려주며 바꾸거나 앱 코드가 `privateStateProvider.set` 호출) ③ 우리 코드 아님.

③은 12개 클론 전체의 커밋 작성자·이메일을 `noreply@anthropic.com`(Claude), `rft041009`(thimyco·성준 박), `THISISMYCOSMOS`로 검사했고 0건이에요. bboard·counter의 작성자 이름 "Claude Barde"는 다른 사람(`claudebarde`)이라서 우리 쪽이 아니에요. 그래서 ③은 전부 통과예요.

| 앱 | 커밋(날짜) | ① UI | ② 비공개 상태 변경 | 결과 |
|---|---|---|---|---|
| Bitcoindefi/sereno | 630fcba (2026-07-19) | ✗ `web/`은 정적 `index.html`+`app.js`(복사 버튼). 번들러 설정 없음 | (증인이 새 상태를 돌려줌 `contract/src/witnesses.ts:100`, `cli/src/api.ts:423` set) | 탈락 (①) |
| midnight-passport-sdk | 9435319 | — | — | 제외 (2절: SDK) |
| **SundaeSwap-finance/capacity-exchange** | 9876662 (2026-12-18) | ✓ `apps/demo/index.html`, `apps/demo/vite.config.js` | ✓ `packages/coupler/src/lib/secrets.ts:39` `forContract(couplerAddress).set(...)` | **통과** |
| midnightntwrk/example-bboard | 28b5603 (2026-10-23) | ✓ `bboard-ui/index.html`, `vite.config.ts` | ✗ 증인은 상태를 그대로 돌려줌(`contract/src/witnesses.ts:73`), 앱 코드에 `set` 호출 없음(`setContractAddress`뿐, `api/src/index.ts:78,236`) | 탈락 (②) |
| midnightntwrk/example-counter | 273f083 (2026-08-14) | ✗ 웹 패키지 없음(`counter-cli`만) | ✗ (`counter-cli/src/api.ts`에 set 호출 없음) | 탈락 (①②) |
| **thomvs-dev/blindcartel** | b708d86 (2026-07-31) | ✓ `web/index.html`, `web/vite.config.ts` | ✓(약함) `src/smoke-circuits.ts:66` `providers.privateStateProvider.set(`. UI 쪽은 set 호출이 없어요(웹은 자체 인메모리 provider만 둠) | **통과** (아래 8절 2항) |
| efekirbas/midnight-sealed-bid-marketplace | b6b56d2 (2026-09-10) | ✓ `frontend/next.config.ts`(Next 앱, index.html 없음) | ✓ `frontend/src/lib/contract.ts:46,133` `privateStateProvider.set(PRIVATE_STATE_ID, {})` | **통과** |
| Owolabenjade/sotto | 42dde8e (2026-11-30) | ✓ `ui/index.html`, `ui/vite.config.ts` | ✓ `ui/src/chain.ts:132` `privateStateProvider.forContract(address).set(id, …)` | **통과** |
| bricktowers/midnight-seabattle | 77d7b15 (2026-03-05) | ✓ `battleship-ui/index.html`, `vite.config.ts` | ✓ `battleship-api/src/index.ts:193,296` `privateStateProvider.set(` | **통과** |
| eddex/midnight-sea-battle-hackathon | 3fb6e41 (2025-01-16) | ✓ `index.html`, `vite.config.ts` | ✗ 증인은 상태를 그대로 돌려줌(`src/services/witnesses.ts:6-13`), 앱 코드는 `get`만 부름(`game-service.ts:64,202`) | 탈락 (②) |
| Jonniie/shadowvault | a021cc9 (2026-07-19) | ✗ `dashboard.html`+`server.mjs`뿐, 번들러 설정 없음 | ✗ 증인 없음 | 탈락 (①②) |
| oluwatobiss/zip-midnight-mlh-202605-hack | fb284f9 (2026-05-19) | ✓ `frontend/index.html`, `vite.config.ts` | ✗ 증인 없음, `set` 호출 없음(`src/*.ts`는 provider 생성만) | 탈락 (②) |
| examples/**battleship** | 6f9cd9d (2026-12-16) | ✓ `ui/index.html`, `ui/vite.config.ts` | ✓ 증인 `localSetBoard`가 `privateState.x1 = x1; … boardState = SET`으로 상태를 바꿔 돌려줌(`contract/witnesses.ts:51-54`) | **통과** (8절 3항) |
| examples/calculator | 54d85ac | ✓ ui | ✗ 증인이 상태를 그대로 돌려줌(`contract/witnesses.ts:42`), set 호출 없음 | 탈락 (②) |
| examples/hello-world | 6f9cd9d | ✓ ui | ✗ 증인 없음 | 탈락 (②) |
| examples/leaderboard | 42a9701 | ✓ ui | ✗ 증인이 상태를 그대로 돌려줌(`contract/witnesses.ts:57-65`) | 탈락 (②) |
| examples/private-bid | 6e8e3d9 | ✗ ui 없음 | — | 탈락 (①) |
| examples/private-party | 6f9cd9d | ✓ ui | ✗ 증인 없음(`contract/witnesses.ts` 주석) | 탈락 (②) |
| examples/private-tip-jar | 6e8e3d9 | ✗ ui 없음 | — | 탈락 (①) |
| examples/**shielded-chips** | 6692a14 (2026-12-16) | ✓ `ui/index.html`, `ui/vite.config.ts` | ✓ `ui/src/midnight/shielded-chips-api.ts:398` `forContract(address).set(PRIVATE_STATE_ID, pending)` | **통과** |
| examples/silent-auction | 7fcf91b | ✗ ui 없음 | — | 탈락 (①) |
| examples/token-transfers | 6f9cd9d | ✓ ui | ✗ 증인 없음 | 탈락 (②) |
| examples/voting | 6e8e3d9 | — | — | 제외 (2절: 원 투표 앱 계열) |
| examples/zk-loan | 6f9cd9d | ✓ ui | ✗ 증인이 상태를 그대로 돌려줌(`contract/witnesses.ts:76-105`), `set`은 테스트에서만(`src/test/zk-loan.test.ts:216`) | 탈락 (②) |

복제·갈래 검사(2절 3항): 두 sea-battle 저장소(bricktowers, eddex)는 컴파일된 계약·언어 버전·작성자가 달라서(bricktowers 계약 합 1072줄, eddex 계약 합 263줄, 따로 쓴 코드) 갈래가 아니라 서로 다른 앱으로 봤어요. eddex는 ②에서 어차피 탈락해요. examples/battleship도 계약이 달라요(254줄, 증인·UI 모두 다름).
`experimental/q2-ledger9`는 앱 폴더가 아닌 계약 모음이라 "앱 폴더" 후보에 넣지 않았어요.

## 3. 순위 (4절)

누적형 판단: 그 앱의 대표 동작을 같은 호출로 두 번 보내면 체인 상태가 두 번 바뀌는 것(카운터, 입찰, 글 올리기, 수 두기, 발행)이에요. 7곳 모두 누적형이에요. 그래서 순위는 마지막 커밋 날짜로만 정해져요 (examples는 앱 폴더를 마지막으로 바꾼 커밋 날짜, 나머지는 적힌 커밋의 날짜).

## 4. 후보 표 (7곳, 순위 순)

바꾼 줄 수는 `git diff --numstat`의 추가/삭제예요. 락 파일·생성물(`managed`, `public/zk`)·커밋돼 있는 `node_modules`는 뺐고 파일별 숫자는 `probe-logs/*.numstat`에 있어요. 걸린 시간은 명령 실행 시간을 합친 근사치이고 앱마다 30분 상한 안이에요.

| 순위 | 저장소 · 커밋 | 자격 근거 ①UI / ②비공개 상태 / ③우리 코드 아님 | 누적형 근거 | 탐침 결과 | 걸린 시간 | 바꾼 줄 수 | 첫 오류 |
|---|---|---|---|---|---|---|---|
| 1 | SundaeSwap-finance/capacity-exchange `9876662` | ① `apps/demo/index.html`+`vite.config.js` / ② `packages/coupler/src/lib/secrets.ts:39` / ③ 0건 | `apps/demo/contracts/counter/counter.compact:9-10` `increment()`가 `round.increment(1)` | **옮겨서 빌드** (옛 SDK 5.0.0에서 출발, 바꾼 것은 이름 바꾸기와 버전 올리기뿐, 손 고침 0) | 약 2분 (처음 시도 포함 약 3분) | +236/−236 (파일 104개) | 그대로: `fetch-compactc` → `api.github.com … 401 Unauthorized` (컴파일러 0.36.0을 못 받음) |
| 2 | midnight-examples `shielded-chips` (머리 `1cfc18e`, 폴더 마지막 `6692a14`) | ① `ui/index.html`+`vite.config.ts` / ② `ui/src/midnight/shielded-chips-api.ts:398` / ③ 0건 | `contract/chips.compact:235` `mint`가 `_totalMinted`를 누적, `roulette.compact:152` `betColor` | **그대로 SDK 6** (midnight-js 6.0.0, compact-runtime 0.22.0, language 0.29) | 약 2분 30초 (공통 설치 27초 포함) | 0 | 없음 |
| 3 | midnight-examples `battleship` (머리 `1cfc18e`, 폴더 마지막 `6f9cd9d`) | ① `ui/index.html`+`vite.config.ts` / ② `contract/witnesses.ts:51-54` (상태를 바꿔 돌려줌) / ③ 0건 | `contract/battleship.compact:114,137` `player1Shoot`·`player2Shoot` (수 두기) | **그대로 SDK 6** | 약 1분 10초 (공통 설치 27초 포함) | 0 | 없음 |
| 4 | Owolabenjade/sotto `42dde8e` | ① `ui/index.html`+`vite.config.ts` / ② `ui/src/chain.ts:132` / ③ 0건 | `contract/sotto.compact:163-188` `fileReport`가 `caseCount.increment(1)` | **옮겨서 빌드** (컴파일·`vite build` 통과. `tsc --noEmit`은 테스트 파일 2곳에서 실패, 아래 주석) | 약 1분 (처음 시도 약 45초 따로) | +55/−68 (파일 18개) | 그대로: `sotto.compact line 16: language version 0.29.0 mismatch` (저장소는 0.36.0 컴파일러 기준, pragma 0.28) |
| 5 | efekirbas/midnight-sealed-bid-marketplace `b6b56d2` | ① `frontend/next.config.ts` / ② `frontend/src/lib/contract.ts:46,133` / ③ 0건 | `contracts/src/marketplace.compact:56` `bid`가 `bids.insert` | **옮겨서 빌드** (`next build` 통과, 지갑 어댑터는 타입만 맞춤, 아래 주석) | 약 3분 (처음 시도 약 1분 따로) | +34/−31 (파일 10개) | 그대로: 계약 컴파일 `marketplace.compact line 1: language version 0.29.0 mismatch` (pragma 0.23). 저장소에 들어 있는 `managed` 산출물로는 UI 빌드가 통과해요 (옛 SDK 4.x) |
| 6 | thomvs-dev/blindcartel `b708d86` | ① `web/index.html`+`vite.config.ts` / ② `src/smoke-circuits.ts:66` (약함) / ③ 0건 | `contracts/blind-cartel.compact:33-45` `submitSealedBid`가 `nextBidId.increment(1)`, 입찰 목록에 추가 | **옮겨서 빌드** (`tsc --noEmit && vite build` 통과, 지갑·provider 어댑터는 타입만 맞춤, 아래 주석) | 약 2분 15초 (처음 시도 약 1분 따로) | +111/−101 (파일 17개) | 그대로: `compact compile +0.31.1 …` 컴파일러 0.31.1을 못 받음 (shim 메시지). 저장소의 `managed` 산출물로는 UI 빌드가 통과해요 (옛 SDK 4.1.1) |
| 7 | bricktowers/midnight-seabattle `77d7b15` | ① `battleship-ui/index.html`+`vite.config.ts` / ② `battleship-api/src/index.ts:193,296` / ③ 0건 | `battleship-*-contract/src/*.compact` `turn_player1`·`turn_player2` (수 두기) | **빌드 안 됨** (옛 SDK 2.0.2에서 출발) | 약 5분에서 멈춤 (30분 상한 전, 아래 8절 6항) | +68/−69 (부분 이식, 파일 22개) | 그대로: `token.compact line 5 char 10: unbound identifier CoinInfo` (저장소는 컴파일러 0.24.0 기준). 옮긴 뒤 첫 오류: `src/index.ts: Cannot find module './managed/battleship_west/contract/index.cjs'` |

### 후보별 메모

- **capacity-exchange**: 이름 `@midnight-ntwrk/*`를 `@midnightntwrk/*`로 바꾸고(midnight-js, wallet-sdk, compact-js, dapp-connector-api) 버전을 call-guard 쪽으로 올렸어요 (자작 스크립트 `/home/user/probe-bin/port-deps.mjs`, 저장소 밖). 계약 4개는 `compactc` 0.37.0으로 직접 컴파일했어요(저장소의 `run-compactc`는 내려받기라서 대신 썼어요). `bun run build`(`tsc -b`)와 `apps/demo`의 `tsc && vite build`가 통과했어요. 테스트·실행은 안 했어요.
- **shielded-chips, battleship**: 저장소가 적은 방법대로 `npm install --ignore-scripts`, `npm run compile`(계약, `compact` 대신 shim), `npm run typecheck`, `ui`에서 `npm run build`를 돌렸고 모두 통과했어요. 의존성이 처음부터 midnight-js 6.0.0이에요.
- **sotto**: `@midnight-ntwrk/midnight-js-*` → `@midnightntwrk/*` 6.0.0, `midnight-js-network-id` 삭제(6.0.0에 없음, `setNetworkId` 호출 줄 제거), pragma 0.28 → 0.29. `npm run typecheck`는 `src/test/sotto.sim.test.ts:145,164`의 타입 오류 2건으로 실패해요. 앱 코드가 아니라 시뮬레이터 테스트 파일이고 `ui:build`와 계약 컴파일은 통과해서 "옮겨서 빌드"로 셌어요.
- **marketplace**: 이름·버전 바꾸기, ledger-v8 → ledger-v9, `network-id` 제거, pragma 0.23 → 0.29. `contracts/node_modules`가 저장소에 들어 있어서(옛 compact-runtime 0.16.0) 그 안에서 `npm install`을 한 번 더 했어요 (그래야 새 계약 산출물이 0.22.0 런타임을 써요). 빌드 오류만 고쳤어요: `createUnprovenDeployTx`에 `config: { networkId, ttlSeconds }` 추가, `FetchZkConfigProvider`의 둘째 인자를 `{ fetchFunc }`로, 지갑·midnight provider에 `supportedEras: ['v9']` 추가. **지갑 어댑터의 `balanceTx`·`submitTx` 본문은 안 바꿨어요.** 6.x의 era 태그 트랜잭션 방식으로 다시 쓴 것이 아니라 타입만 맞춘 것이라서 실제 동작은 확인하지 않았어요.
- **blindcartel**: 위와 같은 이름·버전 바꾸기, ledger-v8 → ledger-v9, `network-id` 제거(`getNetworkId()`는 설정의 `networkId`로 대신). 웹의 자체 인메모리 provider를 6.x 인터페이스(`forContract`)로 감싸고, `setContractAddress` 호출 줄을 지우고, `config`·`supportedEras: ['v9']`를 넣고, 타입 충돌 한 곳은 `as unknown as BlindCartelProviders`로 덮었어요. 마찬가지로 실제 동작은 확인하지 않았어요.
- **seabattle**: 계약 3개는 이름 몇 개(CoinInfo → ShieldedCoinInfo, mintToken → mintShieldedToken, receive/send → receiveShielded/sendShielded)를 바꾸자 컴파일돼요. 그 다음이 문제예요. 컴파일러 출력이 `index.cjs`에서 `index.js`로 바뀌어서 계약 래퍼와 테스트의 가져오기가 깨지고(`constructorContext`, `tokenType` 같은 옛 runtime 이름도 사라짐), API와 UI는 옛 `@midnight-ntwrk/wallet`·`wallet-api`·`zswap`·`ledger 4.0.0`을 쓰는데 6.x에는 대응 패키지가 없어요. 부분 이식 뒤 `tsc --noEmit` 오류가 api 45건, ui 72건이에요. 지갑 연동을 다시 써야 하는 규모라서 거기서 멈췄어요.

## 5. 고른 앱 (6절)

4개 (빌드된 앱을 4절 순위대로 위에서 4개):

| # | 앱 | 빌드 결과 | 표시 |
|---|---|---|---|
| G1-1 | SundaeSwap-finance/capacity-exchange `9876662` | 옮겨서 빌드 | **옮김** |
| G1-2 | midnight-examples/shielded-chips (`1cfc18e`) | 그대로 SDK 6 | |
| G1-3 | midnight-examples/battleship (`1cfc18e`) | 그대로 SDK 6 | |
| G1-4 | Owolabenjade/sotto `42dde8e` | 옮겨서 빌드 | **옮김** |

늘린 목표 +2 (같은 규칙으로 5–6번째):

| # | 앱 | 빌드 결과 | 표시 |
|---|---|---|---|
| G1-5 | efekirbas/midnight-sealed-bid-marketplace `b6b56d2` | 옮겨서 빌드 | **옮김** (어댑터는 타입만 맞춤) |
| G1-6 | thomvs-dev/blindcartel `b708d86` | 옮겨서 빌드 | **옮김** (어댑터는 타입만 맞춤) |

빌드 안 됨: bricktowers/midnight-seabattle. 7위라서 위 6개에는 영향이 없어요.
빌드된 앱이 6개라서 6절 3항(3개 이하)·멈추는 선 5는 걸리지 않아요.

## 6. 도달 범위 숫자

**2** — "그대로 SDK 6"으로 빌드된 앱: `midnight-examples/shielded-chips`, `midnight-examples/battleship`.

- 자격 7곳 중 2곳(29%), 걸러낸 모음 22곳 중 2곳.
- 둘 다 공식 `midnight-examples` 저장소 안의 앱이에요. 외부 저장소 11곳은 모두 SDK 2.x–5.x에 묶여 있어서 그대로 SDK 6인 곳이 0곳이에요 (sotto 5.0.0, capacity-exchange 5.0.0, marketplace 4.x, blindcartel 4.1.1, seabattle 2.0.2. 탈락한 외부 앱도 sereno·shadowvault·zip·bboard는 4.x, hackathon은 0.2.x).
- 옛 SDK 앱 5곳 중 4곳은 이름·버전 바꾸기와 몇 곳의 어댑터 고침으로 SDK 6에서 빌드돼요. 1곳(seabattle)은 안 돼요.

## 7. 결과 요약 (요청된 표의 줄 수)

| 결과 | 곳수 | 앱 |
|---|---|---|
| 그대로 SDK 6 | 2 | shielded-chips, battleship |
| 그대로 옛 SDK → 옮겨서 빌드 | 4 | capacity-exchange, sotto, marketplace, blindcartel |
| 빌드 안 됨 | 1 | seabattle |
| 합계 | 7 | |

## 8. 규칙이 정하지 않은 것과 처리한 방법

1. **누적형의 기준.** 4절 1항은 예시만 있고 판별 기준이 없어요. "대표 동작을 같은 호출로 두 번 보내면 체인 상태가 두 번 바뀜"으로 읽고 앱마다 근거 한 줄을 적었어요. 입찰·수 두기는 규칙 예시에 들어 있어서 한 번만 가능한 중복 제출 검사(`bid already sealed`)가 있어도 누적형으로 봤어요. 결과적으로 7곳 모두 누적형이라서 순위는 날짜만으로 정해졌어요.
2. **자격 ②의 범위.** "앱 코드가 `privateStateProvider.set`을 불러요"를 저장소의 테스트가 아닌 소스(앱·CLI·스크립트·UI) 어디서든 부르면 통과로 읽었어요. blindcartel은 UI가 아니라 `src/smoke-circuits.ts` 스크립트의 호출이라서 가장 약한 통과예요. 더 엄격하게 UI 쪽만 센다면 blindcartel은 탈락하고 후보가 6곳이 돼요. 그래도 G1 네 곳과 늘린 목표 5번째(marketplace)까지는 같고, 6번째 자리만 비어요(빌드된 앱 5곳). 이 판단은 사용자 확인이 필요해요.
3. **"새로 돌려주는 증인".** battleship은 증인이 받은 `privateState` 객체를 바꿔서(`x1`, `boardState`) 그대로 돌려줘요. 새 객체는 아니지만 midnight-js가 돌려받은 상태를 저장하므로 "비공개 상태를 바꾸는 호출"로 셌어요. 이 한 줄을 다르게 읽으면 battleship은 탈락하고 도달 범위 숫자가 1로 줄어요. 이것도 사용자 확인이 필요해요.
4. **날짜 기준.** examples는 저장소 머리 커밋이 하나(`1cfc18e`, 2026-12-18)라서 그대로 쓰면 앱 12곳이 같은 날이 돼요. 그래서 앱 폴더를 마지막으로 바꾼 커밋의 날짜를 썼어요(`git log -1 -- examples/<앱>`). 머리 커밋 날짜(2026-12-18 18:50 −07:00)를 그대로 쓰면 battleship·shielded-chips가 capacity-exchange(2026-12-18 17:16 +01:00)보다 위로 올라가 순서만 바뀌고, G1 네 곳의 구성은 같아요.
5. **컴파일러·도구 판.** 이 환경엔 컴파일러가 0.37.0뿐이고 지정 판을 내려받지 못해요. 그래서 5절 1항 "그대로"의 컴파일 단계는 옛 SDK 앱 5곳 전부 첫 오류가 컴파일러 판 불일치 또는 컴파일러 내려받기 실패예요. 이것은 앱이 깨졌다는 뜻이 아니라 "저장소가 요구한 판을 이 환경에서 못 쓴다"는 뜻이에요. marketplace와 blindcartel은 저장소에 들어 있는 `managed` 산출물로 옛 SDK 그대로 UI 빌드가 통과했어요(결과 표에 첫 오류와 함께 적음). 어느 쪽이든 의존성이 SDK 6가 아니라서 "그대로 SDK 6"로는 안 셌어요 (5절 1항).
6. **seabattle을 30분 전에 멈춘 것.** 5절 2항은 30분을 넘기면 "옮기기 실패(시간)"이라고 해요. 실제로는 약 5분 만에 멈췄어요. 계약만 고치면 되는 규모가 아니라 UI의 지갑 연동(wallet·wallet-api·zswap·ledger 4)을 6.x wallet-sdk로 다시 써야 해서, 5절 2항의 "빌드 오류만 고치기, 기능 코드는 안 바꾸기"를 넘는다고 판단했어요. 결과 칸은 규칙의 `빌드 안 됨` 형식으로 첫 오류와 함께 적었고, "옮기기 실패(시간)"이 아니라 범위 때문인 것을 여기 밝혀 둬요. 7위라서 뽑힌 앱에는 영향이 없어요.
7. **옮김의 깊이가 앱마다 달라요.** capacity-exchange·sotto는 이름·버전 바꾸기와 `network-id` 제거 정도예요. marketplace·blindcartel은 provider·지갑 어댑터의 타입 오류를 `supportedEras`, `config` 추가와 타입 덮어쓰기로 통과시킨 것이라 6.x에서 실제로 지갑과 이어지는지는 확인하지 않았어요(탐침 범위 밖). G1에서 이 둘을 쓰려면 어댑터를 `createLedger9WalletProvider` 방식으로 제대로 옮기는 일이 따로 필요해요.
8. **저장소 쪽 의존물.** marketplace는 `contracts/node_modules`(11,422개 파일)를 저장소에 넣어 두었고, seabattle은 `.yarn/releases/yarn-4.9.2.cjs`를 저장소에 넣어 두어서 `yarn`이 그 파일을 실행해요(표준 yarn 4.9.2와 interactive-tools 플러그인임을 설정 파일에서 확인, 내용 대조는 안 함). seabattle의 `postinstall`(`npx patch-package`)은 `--mode=skip-build`로 돌리지 않았어요.
9. **락 파일.** 옮기기에서 `package-lock.json`, `yarn.lock`, `bun.lock`을 지우고 다시 만들었어요(저장소 밖 복제본에서만). 바꾼 줄 수에는 넣지 않았어요.
10. **커밋하지 않은 것.** 복제본과 이식 diff는 저장소에 넣지 않았어요. 이 프로젝트가 라이선스 없는 서드파티 코드를 `fetch-voting.sh`처럼 받아서 쓰고 커밋하지 않는 방식이라서 같은 방침을 따랐어요. 이식 diff 원본은 `/home/user/probe-src/_diffs/*.diff`에 있고, 저장소에는 파일별 줄 수(`probe-logs/*.numstat`)와 빌드 로그만 들어가요.
11. **실행·테스트는 안 했어요.** 빌드(설치·컴파일·타입 검사·번들)까지만 확인했어요. 런타임 동작, 로컬 devnet, 증명은 탐침 범위 밖이에요.

## 9. 로그 목록

`docs/gate3/probe-logs/` 아래:

- `examples-*`: midnight-examples(공통 설치, mnkit 빌드, battleship·shielded-chips 컴파일과 UI 빌드)
- `capacity-1-*`, `capacity-2-*`, `capacity-exchange-port.numstat`
- `sotto-1-*`, `sotto-2-*`, `sotto-port.numstat`
- `marketplace-1-*`, `marketplace-2-*`(`-uibuild`부터 `-e`까지 고친 순서대로), `marketplace-port.numstat`
- `blindcartel-1-*`, `blindcartel-2-*`(`-webbuild`부터 `-d`까지), `blindcartel-port.numstat`
- `seabattle-1-*`, `seabattle-2-*`, `seabattle-port-partial.numstat`

## 덧붙인 메모 (2026-12-21, 탐침 뒤. 위 글과 표는 고치지 않았어요)

- battleship, shielded-chips: **봄(audit 규칙, `0a81547`·`d92ba13`)**. 두 커밋(2026-12-20 20:52·20:55 UTC)은 G1 탐침 병합 `78180c8`보다 먼저이고, 이 프로젝트의 개발 갈래(같은 Claude 세션, audit 갈래 C32·C3b)가 썼어요. 두 앱의 파일과 줄을 규칙 예로 적고 있어요(`audit/RULES.md`).
- capacity-exchange, sotto는 DAPP-SCAN에서 이미 본 앱이에요. 그래서 **G1 네 곳은 모두 본 앱**이에요.
- G1의 이름은 "본 앱에서의 동작 확인"이고, 일반화 주장에 쓰지 않아요(`docs/COMPLETION-CRITERIA-V2.md` 5절 G1).
- N1 행은 battleship·shielded-chips에서 본 행이에요. 가치 주장은 그 두 곳을 뺀 숫자로 해요.
