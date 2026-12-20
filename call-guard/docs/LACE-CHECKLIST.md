# 실제 Lace 시험 점검표 (M6)

사용자 PC에서 30–45분 걸려요. 코드는 안 고쳐요. 기준은 [CRITERIA-V2-REVIEW.md](CRITERIA-V2-REVIEW.md) 3.1이에요.
페이지는 `call-guard/test/lace/dist/`에 미리 빌드돼 있어요. `npm pack`으로 만든 꾸러미를 묶었고, sha256은 페이지 위쪽과 내보낸 JSON에 찍혀요.

## 0. 전날 할 일 (DUST가 쌓이는 데 시간이 걸려요)

1. Chrome에 **Lace**를 설치해요(Chrome 웹 스토어). 2.1.0 이상이어야 해요. 버전은 Lace 설정에서 봐요.
2. Lace에서 Midnight 지갑을 만들고 네트워크를 **Preview**로 바꿔요.
3. Lace의 Midnight 탭에서 받기(Receive)를 눌러 **비차폐 주소**(`mn_addr_preview…`)를 복사해요.
4. Faucet에서 tNIGHT를 받아요: https://faucet.preview.midnight.network/ . 요청 한 번에 5,000 tNIGHT가 오고, 요청 횟수는 제한돼요.
5. Lace에서 **Generate tDUST**로 tNIGHT를 DUST 생성에 등록해요. DUST가 0보다 커지면 준비된 거예요. 얼마나 걸리는지는 공식 문서에 없어요. 그래서 전날 해 둬요.

## 1. 당일 준비 (10분)

1. **증명 서버**를 띄워요(Docker Desktop 필요). Lace는 로컬 증명 서버만 지원해요:
   ```
   docker run -p 6300:6300 -e MIDNIGHT_PROOF_SERVER_VERBOSE=true midnightntwrk/proof-server:9.0.2
   ```
   첫 증명 때 매개변수를 내려받아서 처음 한 번은 느려요.
2. Lace 설정 › Midnight에서 증명 서버를 **Local (http://localhost:6300)**으로, 네트워크를 **Preview**로 맞춰요.
3. 페이지를 띄워요(Node 18 이상, 설치할 것 없음):
   ```
   git clone https://github.com/thisismycosmos/krkrk && cd krkrk && git checkout claude/project-thread-m2hx9r
   node call-guard/test/lace/serve.mjs
   ```
   Chrome에서 **http://localhost:8080/** 을 열어요. 꼭 `localhost`로 열어야 해요(Web Locks·암호화가 보안 출처에서만 돼요).
4. **Lace 연결**을 누르고 Lace 창에서 허용해요. 페이지의 "지갑" 줄에 `io.lace.wallet`과 `preview`가 보여야 해요. 빨간 "Lace가 아니에요" 띠가 보이면 그 기록은 무효예요.
5. **계약 배포**를 누르고 Lace에서 승인해요(약 30초~1분). 계약 주소가 나오면 준비가 끝난 거예요.

## 2. 시험 (20–30분)

먼저 위쪽 "지금 사례" 목록에서 사례를 고르고 **호출 (use)**을 눌러요. 결과는 아래 표에 자동으로 쌓여요. 탭을 닫아도 기록은 남아요.

| # | 사례 | 할 일 | 기대 결과 |
|---|---|---|---|
| 1 | 끊김 없는 호출 ×5 | "1. 끊김 없는 호출"을 고르고 호출 → Lace 승인. 5번 해요 | 5번 모두 `stored`. 표의 "승인→저장" 칸에 시간 5개가 찍혀요 |
| 2 | 승인 직후 탭 닫기 ×3 | "2. 승인 직후 탭 닫기"를 고르고 호출 → Lace 승인 → 노란 띠 "지금 이 탭을 닫으세요"가 뜨면 **바로 Ctrl+W** → 같은 주소를 다시 열어요 | 다시 열면 자동으로 연결·정리하고 "정리 기록"에 `→ stored`가 떠요. "체인 = 기기"는 `같음 ✓`. `pending`이면 30초 뒤 **일지 정리**를 다시 눌러요 |
| 3a | 거절 ×1 | "3a. Lace에서 거절"을 고르고 호출 → Lace에서 **거절** | 결과 `wallet-Rejected`, 일지 `비어 있음`. 이어서 "1"로 한 번 호출 → `stored` |
| 3b | 승인 창 두고 탭 닫기 ×1 | "3b"를 고르고 호출 → Lace 창이 뜨면 **아무것도 누르지 말고** 페이지 탭만 닫아요 → 다시 열어요 → 남은 Lace 창은 거절로 닫아요 | 정리 기록에 `→ dropped`, 일지 `비어 있음`. 이어서 "1"로 한 번 호출 → `stored` |
| 4 | 두 탭 동시 ×1 | 같은 주소를 탭 하나 더 열어요(자동 연결). 첫 탭에서 **두 탭 동시 호출** → Lace 승인(한 번만 떠야 해요) | 한 탭 `stored`, 다른 탭 `busy` |

- 2번에서 표가 "(탭 닫힘: 승인 전)"이면 너무 일찍 닫은 거예요. 그 회차는 세지 말고 다시 해요.
- 표의 "넘김→승인"은 Lace 창이 뜬 뒤 승인까지 사람이 쓴 시간이에요. "승인→제출 반환"은 Lace가 제출을 끝내고 돌아오기까지 걸린 시간이에요(참고로 testkit 지갑은 약 16–20초였어요).

## 3. 보낼 것

1. **기록 내보내기 (JSON)**를 눌러요 → `lace-<날짜>.json`이 받아져요.
2. 그 파일을 대화에 올려 주세요(또는 `call-guard/test/logs/lace-<날짜>.json`으로 커밋).
3. Lace 버전 한 줄과 막힌 곳이 있었다면 짧게 적어 주세요.

## 4. 통과·미통과 판정

전부 맞아야 통과예요(R-2: 결과를 보고 기준을 낮추지 않아요).

- 1: `stored` 5/5, 승인→저장 시간 5개가 있음
- 2: 다시 연 뒤 `stored` 3/3, 그때마다 체인 = 기기
- 3: 거절 → 일지 풀림(`wallet-Rejected`, 일지 비어 있음), 창 둔 채 닫기 → `dropped`. 각각 다음 호출이 `stored`이고, 늦어도 거래 TTL + 120초 안에 됨(두 경우 모두 거래가 안 나가서 보통 바로 풀려요. TTL은 Lace가 정해요)
- 4: 하나만 `stored`, 나머지 `busy`
- 5: 끝에 체인 = 기기 `같음 ✓`, `conflict`·`undecidable` 0회, 착지한 거래를 버린 일 0회(정리 기록에 `dropped`가 2번 외에 없음)

못 하면 "Lace 미시험, 커넥터 모양 시험 지갑까지만"으로 보고하고 M6은 미통과예요.

## 5. 막힐 때

| 보이는 것 | 할 일 |
|---|---|
| "Lace를 못 찾았어요" | Lace 잠금을 풀고 페이지를 새로 고쳐요. 주소가 `http://localhost:8080`인지 봐요 |
| "지갑 네트워크가 …예요" | Lace 설정에서 Preview로 바꾸고 다시 연결해요 |
| 배포·호출이 증명 단계에서 실패 | `docker ps`로 증명 서버가 떠 있는지, Lace 증명 서버가 Local인지 봐요 |
| `wallet-InsufficientFunds` | DUST가 모자라요. 0번 5단계를 하고 기다려요 |
| 표에 결과가 비어 있음 | **새로 읽기**나 **일지 정리**를 눌러요. 그래도 안 되면 그대로 내보내서 보내 주세요 |

## 근거 (2026-12-20 확인)

- DApp Connector API: `@midnightntwrk/dapp-connector-api` 4.1.0 타입 정의(npm). 지갑은 `window.midnight[<UUID>]`에 InitialAPI(`rdns`, `name`, `icon`, `apiVersion`, `connect(networkId)`)를 넣어요. ConnectedAPI는 `getConfiguration()`(indexerUri, indexerWsUri, substrateNodeUri, networkId, 폐지 예정 proverServerUri), `getShieldedAddresses()`, `balanceUnsealedTransaction(hex)` → `{ tx }`, `submitTransaction(hex)` → `void`(거래 id를 안 돌려줌), `getProvingProvider(keyMaterialProvider)`. 오류는 `type: 'DAppConnectorAPIError'`, `code: 'Rejected' | 'InsufficientFunds' | …`. https://docs.midnight.network/api-reference/dapp-connector
- Lace 감지: 지금 Lace는 `mnLace`를 안 쓰고 매번 새 UUID 키로 넣어요. `rdns === 'io.lace.wallet'`로 찾아요. Lace 2.1.0 이상에 `getProvingProvider()`가 있고, 로컬 증명 서버 `http://localhost:6300`으로 보내요. https://docs.midnight.network/sdks/community/wallets/community-wallets-integration
- 증명 서버: "Lace는 Local (http://localhost:6300)만 지원". `midnightntwrk/proof-server:9.0.2`. https://docs.midnight.network/getting-started/installation
- Preview: network id `preview`, 인덱서 `https://indexer.preview.midnight.network/api/v4/graphql`, faucet, Generate tDUST. https://docs.midnight.network/guides/networks-and-environments
- midnight-js 6 배선: `@midnightntwrk/midnight-js-dapp-connector-proof-provider` 6.0.0(npm 최신)의 `dappConnectorWalletProviders(api)`(잔액 맞추기 = `balanceUnsealedTransaction`, 제출 = `submitTransaction`, 거래 id = `tx.identifiers()[0]`을 제출 전에 계산), `dappConnectorProofProvider(api, zkConfigProvider, costModel)`, `dappConnectorNetwork(api)`. 커넥터는 TTL을 안 받아서 만료 시각은 지갑이 정해요(midnight-dapp-connector-api 이슈 102). 아직 안 나온 main 가지는 셋째 인자가 `{ v9?, v10? }`로 바뀌어요. https://github.com/midnightntwrk/midnight-js/tree/main/packages/dapp-connector-proof-provider
- 옛 글(2025-04, `window.midnight.mnLace`, `enable()`, `state()`, `serviceUriConfig()`)은 API 4.0.0 이전이라 지금 Lace에서 안 돼요. https://docs.midnight.network/blog/connect-dapp-lace-wallet

## 사전 시험 (Lace 아님)

클라우드에서는 Lace를 못 돌렸어요. 대신 같은 `dist/` 페이지를 Chromium에서 **커넥터 모양 시험 지갑**으로 돌렸어요: testkit-js 6.0.0의 `DAppConnectorWalletAdapter`(공식 ConnectedAPI 구현)를 로컬 devnet 지갑에 붙이고, 승인 지연·거절·창 방치를 흉내 냈어요. 증명은 `getProvingProvider` 경로로 갔어요. **이건 Lace 시험이 아니에요.** 장치: `test/lace/pretest.ts`, `test/lace/stub/`. 결과: `test/lace/logs/`.

| 증명 경로 | 1 보통 ×5 | 2 탭 닫기 ×3 | 3a 거절 | 3b 창 방치 | 4 두 탭 | 끝 체인 = 기기 |
|---|---|---|---|---|---|---|
| 지갑 `getProvingProvider` | stored 5/5, 승인→저장 15.6–20.7초 | stored 3/3 | `wallet-Rejected`, 일지 풀림 | `dropped`, 다음 호출 47초 뒤 stored | 1 stored, 1 busy | 11 = 11 |
| 증명 서버 직접(`?prover=http`, Lace 2.1.0 미만 대비) | stored 5/5, 18.7–19.3초 | stored 3/3 | 같음 | `dropped`, 21초 뒤 stored | 같음 | 11 = 11 |

시험 지갑은 제출이 블록 확정까지 기다려서(약 16초) 탭 닫기 3번 모두 "제출 중"에 닫혔어요. Lace가 제출을 얼마나 오래 잡는지는 실제 시험에서 처음 재요. 클라우드 Chromium에 Lace를 올리는 시도는 안 했어요: Preview tDUST가 있는 Lace 지갑을 클라우드에서 만들 수 없어요(faucet·DUST 생성은 사람 손이 필요해요).
