# `call-guard audit` 규칙

`npx call-guard audit <폴더>`는 DApp 소스를 읽기만 해서 DAPP-SCAN(제품 계획 FINAL-PLAN의 증거표, 12개 저장소·48건)에서 손으로 찾은 패턴을 파일:줄로 알려 줘요.
결과는 **확인할 곳**이에요. 취약점 판정이 아니에요. 줄 단위 정규식 점검이라 문맥을 모르고, 아래처럼 거짓 양성(맞지 않는데 나옴)과 거짓 음성(맞는데 안 나옴)이 있어요.

- 읽기만 해요. 설치·빌드·실행을 하지 않고, 소스를 밖으로 보내지 않아요(audit 코드에 네트워크 호출 0건, `test/audit.unit.ts`가 검사).
- 건너뛰는 폴더: `node_modules`, `.git`, `dist`, `build`, `out`, `coverage`, `.next`, `.turbo`, `.cache`, `managed`(컴파일된 계약), `target`, `.yarn`, `vendor`. 링크는 따라가지 않아요.
- 시험 파일(`test/`, `tests/`, `__tests__/`, `e2e/`, `*.test.ts`, `*.spec.ts`)은 기본으로 빼요. `--include-tests`로 넣어요.
- 못 읽는 파일, 1 MB가 넘는 파일, NUL 바이트가 있는 파일은 건너뛰고 **건너뛴 수와 이유**를 출력해요.
- 기기에 비공개 상태를 두는 흔적(`privateStateId`, 직접 만든 저장소, 비공개 상태를 쓰는 증인, localStorage의 비밀, 인메모리 저장소)이 하나도 없으면 **필요 없음**이라고 말하고 [WHEN-NOT](../docs/WHEN-NOT.md)를 가리켜요.
- 분류 문자는 DAPP-SCAN과 같아요: A 비공개 상태 휘발, B 백업·내보내기, C 호출 결과 미정, D 재시도, H 여러 탭·기기.

아래 "실제 예"는 DAPP-SCAN 12개 저장소(고정 커밋)를 돌린 결과(`test/logs/audit-runs.txt`)에서 가져왔어요.

## A-inmemory — 메모리에만 있는 비공개 상태 저장소 (A)

**찾는 것:** `inMemoryPrivateStateProvider`(이름에 InMemory…PrivateStateProvider가 든 것)를 쓰거나 정의하는 줄(import 줄, 문자열 안의 이름 제외 — C3b에서 오류 문구 안의 이름이 잡혔어요). 직접 만든 Map 저장소는 [A-own-inmemory](#a-own-inmemory--공식-level-저장소-대신-직접-짠-인메모리-저장소-a)가 맡아요.

**실제 예:** example-bboard `bboard-ui/src/contexts/BrowserDeployedBoardManager.ts:226`, sotto `ui/src/chain.ts:84`.

**거짓 양성 예:**
- 시험·CLI 스크립트가 일부러 인메모리 저장소를 쓰는 곳. capacity-exchange `apps/coupler-cli/src/local/counter.ts`는 한 번 돌고 끝나는 로컬 CLI라 새로고침 유실이 문제가 아닐 수 있어요.
- 비공개 상태를 주 비밀에서 매번 다시 만드는 앱(sotto처럼 호출 직전 `set()`으로 다시 넣음). 남길 것이 없으면 [WHEN-NOT](../docs/WHEN-NOT.md) 1번이에요.
- 설정으로 고르는 템플릿의 죽은 가지. midnight-examples(mnkit 템플릿) `ui/src/midnight/providers.ts:214`는 `PRIVATE_STATE_STORAGE === "memory"`일 때만 도는데, battleship·private-party·shielded-chips는 `"persistent"`(공식 Level)예요(C3b, `test/logs/audit-outside-midnight-examples.txt`).

**거짓 음성 예:** 이름에 InMemory가 없는 메모리 저장소(예: `const states = {}`에 담는 객체 저장소).

## A-own-inmemory — 공식 Level 저장소 대신 직접 짠 인메모리 저장소 (A)

C32(FABLE-MIDNIGHT-QUEUE M5 넷째). 예전 A-inmemory의 뒤쪽 절반을 떼어 낸 규칙이에요.

**찾는 것:** 직접 만든 저장소(`setSigningKey`와 `get`/`set` 메서드가 있음)가 localStorage·IndexedDB·level 글자 없이 `new Map`을 쓰면 그 첫 줄. 권고는 공식 `levelPrivateStateProvider`(브라우저 IndexedDB·Node 모두, 암호화·내보내기 있음, PROBE-W0 2절 L1에서 Chromium 새로고침 뒤 남음) 또는 vault예요.

**실제 예:** example-bboard `bboard-ui/src/in-memory-private-state-provider.ts:40`, sotto `ui/src/in-memory-private-state-provider.ts:27`, midnight-examples leaderboard `ui/src/in-memory-private-state-provider.ts:27`.

**거짓 양성 예:**
- 캐시용 `Map`을 둔 영속 저장소를 저장소 본체로 착각할 수 있어요(저장소 파일에 `localStorage`/`indexedDB`/`level` 글자가 없을 때).
- 상태를 주 비밀에서 매번 다시 만드는 앱이라 메모리로 충분한 곳([WHEN-NOT](../docs/WHEN-NOT.md) 1번).

**거짓 음성 예:** 템플릿처럼 같은 파일에 Level 저장소도 들어 있으면(`level` 글자) 메모리 쪽을 못 알아봐요. 객체(`{}`)에 담는 저장소.

## A-localstorage-secret — localStorage에 둔 비밀 (A)

**찾는 것:** `localStorage`/`sessionStorage`의 `setItem`/`getItem` 줄 중 (1) 그 파일이 직접 만든 비공개 상태 저장소이거나, (2) 앞뒤 4줄 또는 파일 이름에 secret·private·credential·seed·mnemonic·signing·password·nonce·salt·sk·bid·member·witness 같은 낱말이 있는 곳. `localStorage.clear()`도 여기서 알려요(이 출처의 다른 값까지 지움).

**실제 예:** blindcartel `web/src/lib/BrowserBlindCartelManager.ts:50`, midnight-sealed-bid-marketplace `frontend/src/lib/secret.ts:14`, midnight-sea-battle-hackathon `src/services/private-state-provider.ts:40`(`clear()`).

**거짓 양성 예:**
- 비밀이 아닌 식별자. midnight-passport-sdk `experiments/passkey-prf-linking/nightfi/src/App.tsx:76`은 WebAuthn 자격 증명 **id**(`CREDENTIAL_ID_KEY`)를 저장해요. 공개해도 되는 값이에요.
- 근처에 낱말이 있을 뿐인 값. sotto `ui/src/App.tsx:444`는 보낸 메시지 원문인데, 같은 화면의 "member" 낱말 때문에 비밀로 분류돼요(DAPP-SCAN은 E/H로 적음).
- 암호화한 값을 localStorage에 두는 곳. 이 규칙은 평문인지 모르고 알려요.

**거짓 음성 예:** 키 이름과 값이 다른 파일의 상수로 감싸져 있고 근처에 낱말이 없는 곳(H-localstorage-state로 나옴). `idb-keyval` 같은 IndexedDB 래퍼에 평문으로 둔 비밀.

## A-todo — 비공개 상태 저장에 대한 TODO (A)

**찾는 것:** 주석에 `TODO`/`FIXME`/`XXX`와 "private state"(또는 `privateState`)가 함께 있는 줄.

**실제 예:** example-bboard `api/src/index.ts:69` "TODO: Update BBoardAPI to use contract level private state storage."

**거짓 양성 예:** 저장과 상관없는 TODO("TODO: rename privateState field").

**거짓 음성 예:** 낱말이 다른 TODO("TODO: persist secrets").

## A-join-overwrite — join이 저장된 비공개 상태를 덮어씀 (A)

C32(M5 첫째, Q9 `joinOnce()`와 짝). 공식 가이드가 경고하는 실수예요: `findDeployedContract`에 `initialPrivateState`를 주면 저장소에 이미 있는 상태를 덮어써요.

**찾는 것:** `findDeployedContract(` 호출의 인자(다음 8줄, `})`까지)에 `initialPrivateState`가 있는데, 앞 15줄과 인자 안 어디에도 저장된 상태를 먼저 보는 흔적(`privateStateProvider…get(`, `get…PrivateState(`·`read…PrivateState(`·`load…PrivateState(`, `joinOnce(`)이 없는 곳. 두 경우는 빼요: (1) 폴더 어디에도 비공개 상태를 받는 증인이 없을 때(`WitnessContext`, `({ privateState`, `privateState.x` 없음 — 상태가 바뀌지 않으니 덮어써도 잃을 것이 없음), (2) `privateStateId`를 join마다 새로 뽑을 때(`generate…(`·`random…(`·`uuid…(`).

**실제 예:** blindcartel `api/src/index.ts:132`, midnight-examples leaderboard `api/index.ts:122`, zk-loan `ui/src/contexts/ZKLoanContext.tsx:546`. 조용한 예(먼저 get함): midnight-examples battleship `ui/src/midnight/battleship-api.ts:104-116`, midnight-sea-battle-hackathon `src/services/game-service.ts:64-68`.

**거짓 양성 예:**
- 확인을 다른 함수에서 하고 여기에는 결과만 넘기는 곳(호출한 쪽이 이미 get함). 15줄 밖은 못 봐요.
- 넘기는 값이 늘 같은 상수이고 증인이 상태를 바꾸지 않는 곳. 증인 파일이 다른 폴더에 있으면 (1)로 못 거르고 알려요(midnight-examples calculator `ui/src/midnight/calculator-api.ts:54`, hello-world를 저장소 뿌리에서 돌릴 때).

**거짓 음성 예:** `findDeployedContract`를 감싼 자체 함수(`joinContract(providers, { initialPrivateState })`)만 부르는 곳, 인자 객체를 미리 만들어 넘기는 곳(`findDeployedContract(providers, opts)`).

## A-silent-fresh — 저장된 비공개 상태가 없으면 조용히 새로 만듦 (A)

N1(FINDINGS 2026-12-22 §3–4, 근거 행 H1–H4, 사용자 승인). C3b 때 H-no-state-dead-end의 거짓 음성 예에 "공식 권고대로라 규칙으로 만들지 않았다"고 적고 뺐던 것을 뒤집었어요. 저장소에 상태가 없을 때 오류 없이 새 상태(새 비밀)로 시작하면, 다른 기기·지운 저장소·바뀐 저장소 비밀번호로 돌아온 기존 참가자는 체인에 올린 약속과 손에 든 비밀이 갈라진 채 아무 말 없이 이어 가요. lab 장면 28 `join-fresh-secret`(골라야만 돎)이 공식 방식 대상에서 이 일을 재현해요(`test/logs/n1-repro.txt`). 런타임 짝은 vault `open()`·`create()`예요([CONTRACTS 1.3.7](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/product/CONTRACTS.md)).

**찾는 것:** 저장소 읽기(`privateStateProvider…get(`, `providers.get(`, `privateStates.get(`, `forContract(…).get(`, `vault.get(`, 또는 `get|read|load…PrivateState(` 감싼 함수)의 값을 변수 `v`에 받은 뒤 12줄 안에서, 그 값이 없을 때 새 상태를 만드는 곳:

- `v ?? 새것`, `v || 새것`, `v ??= 새것`, 한 줄로 쓴 `(await ….get(k)) ?? 새것`
- `v ? v : 새것`, `v === null ? 새것 : v`
- `if (!v) v = 새것`, `if (v === null) { v = 새것 … }`, `if (!v) return 새것`(if부터 3줄 안. 사이에 `if (strict) throw …` 같은 조건부 throw가 있어도 알려요: strict가 아니면 새로 시작하니까요)
- `if (v !== null) return find(…)` / `if (v) { … }` 다음, 그 가지(블록 또는 한 문장)를 건너뛴 뒤 12줄 안·감싼 블록이 끝나기 전의 `initialPrivateState: 새것`이나 `v = 새것`(뺐다가 뒤집은 공식 join 모양)

2026-12-22 심사 말뭉치(양성 20·음성 10)에서 놓친 것을 보고 더한 모양. 이 가운데 아래 다섯은 v의 창과 따로 봐요:

- `s = await ….get(k)`처럼 선언과 따로 떨어진 대입, `isNil(v)`, `const isNew = v == null` 뒤의 `if (isNew)`
- `if (!v)` 가지 안(40줄까지)에서 새것을 `.set(…)`이나 `.create(…)`로 저장하는 곳, `if (!(await ….get(k))) { … }`
- `….get(k).then((s) => s ?? 새것)`, `vault.update(…, (cur) => cur ?? 새것)`
- `vault.open(…).catch(() => 새것)`, `try { … vault.open(…) … } catch { … 새것 … }`

빼는 것도 둘 늘었어요. 새것 앞에서 사람에게 묻는 곳(`ask…(`, `confirm…(`, `prompt…(` — 묻고 나서 만들면 "조용히"가 아니에요), 비공개 상태가 아닌 다른 저장소의 `get`(`providers.cacheProvider.get(`처럼 바로 앞 이름이 `…Provider`이고 state·vault·secret이 없는 것).

"새것"은 앱의 이름이 아니라 만드는 방식으로 봐요: `create|new|init|initial|fresh|make|empty|default|gen(erate)` 뒤에 `PrivateState|State|Secret|Key`가 붙은 호출·이름, `new …State(`, 난수(`random…(`, `getRandomValues(`, `randomUUID(`), `fresh(`. 빼는 것: 폴더 어디에서도 저장된 상태를 읽지 않을 때(증인도, 앱 코드의 `privateStateProvider…get(`도 없음 — 잃을 것이 없음), 대체값이 상수·`null`·오류일 때, 폴더 안에서 `() => ({})`처럼 빈 상태를 돌려주게 정의된 함수를 부를 때(빈 상태는 잃을 것이 없음), 난수 없이 `derive…(`로 씨앗에서 다시 만들 때(같은 비밀이 돌아옴), 새 계약을 만드는 `deployContract(`의 인자일 때. 문은 A-join-overwrite의 "증인이 상태를 받는가"가 아니에요: 앱이 비밀을 비공개 상태에 두고 회로에 인자로 넘기면 증인 없이도 잃어요(아래 밖 실행).

**근거 행(FINDINGS, 규칙을 만든 곳):** example-bboard `api/src/index.ts:237-238`(H1), midnight-seabattle `battleship-api/src/index.ts:293-296`·`324-326`(H2), midnight-sea-battle-hackathon `src/services/game-service.ts:201-210`(H3), sereno `cli/src/api.ts:463-468`(H4, `findDeployedContract` 인자 안의 `existing ?? …` — 앞에서 get하므로 A-join-overwrite는 조용해요).

**실제 예(DAPP-SCAN 12개, 규칙을 굳힌 뒤 돌림):** 5곳이고 모두 위 근거 행이에요 — sereno `cli/src/api.ts:468`, example-bboard `api/src/index.ts:238`, midnight-seabattle `battleship-api/src/index.ts:295`·`326`, midnight-sea-battle-hackathon `src/services/game-service.ts:204`. 나머지 8개 저장소는 0곳(`test/logs/audit-runs.txt`). 규칙을 만든 줄을 다시 찾은 것이라 일반화 증거가 아니에요.

**밖 실행(`test/logs/audit-n1-outside.txt`):** midnight-examples @1cfc18e의 심사 대상이 아닌 10개 앱(battleship·shielded-chips는 열지도 돌리지도 않음). 굳힌 규칙(c98dab7)은 0곳, 손으로 읽어 찾은 놓침 1곳(private-party `ui/src/midnight/private-party-api.ts:123-135`, 비밀을 회로 인자로 넘겨 증인 문에 가림·if에서 11줄 뒤라 10줄 창 밖) — 재현율 0/1. 그 뒤 문·가지 건너뛰기·빈 상태 제외 세 가지를 고쳐 1곳 찾음, 1곳 맞음. 고친 뒤 숫자는 그 앱들을 보며 맞춘 것이라 낙관적이에요. 같은 모양의 token-transfers `:67-79`는 새 상태가 `({})`라 조용한 것이 맞아요.

**거짓 양성 예:**
- 정말 새 참가자만 이 길로 오는 곳(배포한 같은 함수 안에서 방금 만든 계약에 처음 들어갈 때). 그래도 "새 참가자"를 따로 밝히는 길(`create()`)이 더 안전해요.
- 값이 캐시처럼 다른 기기에 없어도 되는 것인데 저장소 이름(`provider…get`)을 쓰는 곳.
- 씨앗에서 다시 만드는데 이름에 derive가 없는 곳(`createState(fromSeed(seed))`): 이름으로 새것이라 보고 알려요.

**말뭉치 결과(위 모양을 더한 뒤):** 양성 20개 가운데 15개를 이 규칙이, 1개(`findDeployedContract`의 `initialPrivateState`)를 A-join-overwrite가 알려요. 음성 10개는 모두 조용해요. 더하기 전에는 4+1개를 알렸고 음성 2개를 잘못 알렸어요. 말뭉치를 보며 고친 것이라 일반화 숫자가 아니에요. DAPP-SCAN 저장소들의 이 규칙 결과는 고치기 전과 같아요.

**알면서 남긴 거짓 음성(말뭉치 4개):** 대체를 다른 함수에 맡기는 곳(`return orNew(s)`), 구조 분해 기본값(`const { secretKey = randomBytes(32) } = (await ….get(k)) ?? {}`), `switch (found) { case null: … }`, 만드는 이름도 난수 이름도 없는 새것(`{ secretKey: nacl.box.keyPair().secretKey }`). 줄 단위 검사로는 오탐 없이 가르기 어려워요. 묻는 함수를 부르기만 하고 답을 쓰지 않는 곳도 조용해요.

**거짓 음성 예:** 비공개 상태 저장소가 아닌 곳에 둔 비밀이 없을 때 새로 뽑는 곳(midnight-examples leaderboard `ui/src/contexts/BrowserLeaderboardManager.ts:77-85`, localStorage — A-localstorage-secret이 알려요), 상태 id를 다른 저장소(localStorage 매핑)에서 찾다가 없으면 새 id를 뽑는 곳(midnight-seabattle `battleship-ui/src/contexts/BrowserDeployedGameManager.ts:120-126`, H2·H11 — 새 id 칸은 비어 있으니 결과는 같은 조용한 새 시작), 대체값을 미리 변수에 만들어 두고 넘기는 곳(`const ps = make(); … initialPrivateState: ps`), 읽기와 대체가 다른 함수에 있거나 12줄 밖에 있는 곳, 저장소를 다른 이름으로 받아 부르는 곳(`const store = providers.privateStateProvider; … store.get(…)`), 상태가 없으면 새 계약을 배포하는 쪽으로 빠지는 곳(`if (s) join … else deployContract(…새것)` — 돌아온 참가자는 자리 대신 새 계약을 얻어요). 앞에서 get하지 않고 `findDeployedContract`에 `initialPrivateState`를 주는 곳은 A-join-overwrite가 맡아요.

## B-export-not-implemented — 내보내기 'not implemented' (B)

**찾는 것:** `exportPrivateStates`/`importPrivateStates`/`exportSigningKeys`/`importSigningKeys` 정의 줄부터 3줄 안에 `throw`와 "not implemented / unimplemented / not supported / unsupported / not available"이 함께 있는 곳. 권고 문구는 "공식 내보내기(`levelPrivateStateProvider`의 `exportPrivateStates`) 또는 vault"예요(C32).

**실제 예:** capacity-exchange `packages/midnight-core/src/inMemoryPrivateStateProvider.ts:34`, midnight-sealed-bid-marketplace `frontend/src/lib/midnight.ts:84`.

**거짓 양성 예:** 다른 저장소로 위임하기 전의 자리 표시자인데, 실제 앱 경로에서는 그 저장소를 쓰지 않는 곳(죽은 코드).

**거짓 음성 예:** 다른 문구로 던지는 곳. call-guard의 시험 shim `test/browser-devnet/idb-private-state.ts:26`은 `'not in test shim'`으로 던져서 이 규칙에 안 나와요. 내보내기가 실제로 안 되는 점은 같으니, 손으로 확인하세요.

## B-own-backup — 직접 만든 백업·내보내기 (B)

**찾는 것:** (1) 직접 만든 저장소 안에서 `exportPrivateStates`를 구현한 줄(던지지 않는 것). (2) backup·credential·secret·restore 낱말이 있는 파일에서, 앞뒤 3줄에 같은 낱말이나 key가 있는 `download(`·`URL.createObjectURL(`·`new Blob(` 줄.

**실제 예:** example-bboard `bboard-ui/src/in-memory-private-state-provider.ts:147`, sotto `ui/src/App.tsx:635`(`sotto-credential.txt` 내려받기).

**거짓 양성 예:**
- 공식 형식 그대로 다른 영속 저장소에 위임하는 export(직접 만든 저장소가 공식 저장소를 감쌈).
- 비밀이 아닌 파일 내려받기(예: "key" 낱말이 근처에 있는 CSV 내보내기).

**거짓 음성 예:** 클립보드 복사·QR 코드로 만든 백업, 서버로 올리는 백업.

## B-provider-no-export — 내보내기가 없는 저장소 (B)

**찾는 것:** 직접 만든 저장소(`implements PrivateStateProvider`, 또는 `setSigningKey`와 `get`/`set` 메서드가 있는 객체) 파일에 `exportPrivateStates`가 아예 없는 경우, 클래스 줄 하나.

**실제 예:** midnight-sea-battle-hackathon `src/services/private-state-provider.ts:18`.

**거짓 양성 예:** 다른 저장소를 감싸는 래퍼가 옛 SDK 판에 맞춰 export를 안 적은 곳. midnight-seabattle `battleship-ui/src/components/privateStateProvider.ts:5`의 `WrappedPrivateStateProvider`는 로그를 남기는 래퍼예요. 감싼 저장소에 export가 있어도 래퍼가 내보내지 않으면 앱에서는 못 쓰니 확인할 가치는 있어요.

**거짓 음성 예:** 메서드 이름을 다르게 지은 저장소(`backup()`).

## B-no-backup-path — 내보내기가 있는 저장소인데 백업 경로 없음 (B)

C3b에서 놓친 것을 보고 더한 규칙이에요. 공식 Level 저장소를 쓰면 `exportPrivateStates`가 있는데, 앱 어디에서도 부르지 않으면 사용자가 백업할 길이 없어요(mnkit 템플릿 주석: "There is no recovery: clearing site data or forgetting the passphrase loses the private state for good").

**찾는 것:** 폴더 어디에서도 `.exportPrivateStates(`를 부르지 않을 때, `levelPrivateStateProvider(` 호출 줄. 비공개 상태를 읽는 곳(증인이 `privateState`를 받거나 앱 코드가 `privateStateProvider…get(`)이 하나도 없으면 조용해요(잃을 것이 없음).

**실제 예:** midnight-examples battleship·private-party·shielded-chips `ui/src/midnight/private-state.ts:64`, midnight-seabattle `battleship-ui/src/components/MidnightWallet.tsx:136`.

**거짓 양성 예:**
- 시험용 Node 하네스. midnight-examples 각 예제의 `src/providers.ts`는 `src/test/`만 쓰는데 시험 폴더 밖에 있어 잡혀요(비밀번호도 시험 상수).
- 설정으로 고르는 템플릿에서 메모리 쪽을 고른 앱(calculator·token-transfers의 `private-state.ts:64`는 죽은 가지).
- 상태를 주 비밀에서 다시 만들 수 있어 백업이 필요 없는 앱([WHEN-NOT](../docs/WHEN-NOT.md) 1번).

**거짓 음성 예:** 공식이 아닌 영속 저장소(직접 짠 IndexedDB 저장소)에 백업이 없는 곳(B-provider-no-export가 일부를 맡아요). `exportPrivateStates`를 부르기는 하지만 화면에 버튼이 없어 사용자가 닿지 못하는 곳.

## C-call-no-journal — 일지·reconcile 없이 부르는 호출 (C)

**찾는 것:** 폴더 어딘가에 `privateStateId`가 있고(비공개 상태를 쓰는 호출이 있음), `privateState`를 받는 증인이 있고(C3b: 증인이 없으면 호출이 상태를 못 바꿔요 — midnight-examples private-party), call-guard import나 `.reconcile(` 호출이 없을 때 `submitCallTx(`·`.callTx.<회로>(` 줄.

**조용한 때(2026-12-22 추가):** 폴더의 모든 증인이 받은 `privateState`를 그대로 돌려주면(`=> [privateState, …]`, `return [ctx.privateState, …]`) 잃을 새 상태가 없으니 알리지 않아요. 하나라도 다른 값을 돌려주거나, `privateState.x = …`·`.push(` 같은 제자리 변경이 있거나, 무엇을 돌려주는지 안 보이면 전처럼 알려요.

**실제 예:** sereno `cli/src/api.ts:492`(증인 `newNoteRandomness`가 상태를 바꿔요). example-bboard `api/src/index.ts:141`, sotto `ui/src/chain.ts:134`, blindcartel `api/src/index.ts:45`는 증인이 비밀을 읽기만 해서 거짓 양성이었고, 이제 조용해요. (예전 예였던 shadowvault `src/deploy-and-serve.ts:101`은 증인이 없고 `initialPrivateState: {}`라 거짓 양성이었고, C3b 조정 뒤 조용해요.)

**거짓 양성 예:**
- 상태를 바꾸는 증인이 하나라도 있는 폴더에서, 그 증인을 쓰지 않는 회로 호출. 증인 파일에 증인이 아닌 함수가 배열을 돌려줘도(midnight-seabattle의 `return [cell, …]`) 바꾸는 것으로 봐요. 폴더 단위로만 보니 회로마다 가르지 못해요. midnight-examples shielded-chips의 호출 10곳이 모두 이 경우였어요(증인이 읽기만 함). [WHEN-NOT](../docs/WHEN-NOT.md) 2번.
- 다른 이름의 일지·복구 코드를 직접 짠 곳(`.reconcile(` 이름이 아니면 모름).
- 배포 스크립트처럼 한 번 돌리고 사람이 결과를 보는 곳.

**거짓 음성 예:** `privateStateId` 없이 `deployContract`의 `initialPrivateState`로만 상태를 넘기는 앱, `submitTx`를 직접 조립하는 앱, 증인이 다른 폴더(계약 패키지)에 있어 그 폴더만 돌릴 때, 증인이 별명으로 상태를 바꿀 때(`const s = privateState; s.n = 1; return [privateState, …]`).

## C-deploy-no-unload-guard — 배포 중 닫기 경고·복구 경로 없음 (C)

C32(M5 둘째). 공식 가이드는 "배포가 끝날 때까지 페이지를 열어 두라"고만 해요. 배포 도중 탭을 닫으면 새 계약의 서명 키와 초기 비공개 상태가 저장되기 전이라 잃어요. 배포 일지는 0.2로 미뤘고(D-7), 지금은 닫기 경고(C10)가 있는지만 봐요.

**찾는 것:** 폴더 어디에도 `beforeunload`가 없을 때, 브라우저 파일이거나 `.tsx`/`.jsx`가 있는 패키지(첫 폴더, `packages/`·`apps/`·`examples/` 아래면 그다음 폴더까지) 안의 파일에서 `deployContract(` 호출 줄. 배포를 직접 나눠 하는 파일(`submitDeployTx`·`createUnprovenDeployTx`)은 빼요.

**실제 예:** midnight-seabattle `battleship-ui/src/components/MintButton.tsx:128`, midnight-sea-battle-hackathon `src/services/game-service.ts:38`, midnight-examples battleship `ui/src/midnight/battleship-api.ts:77`.

**거짓 양성 예:**
- 다른 방법으로 닫기를 막거나 알리는 앱(라우터의 이탈 확인, 화면을 덮는 "배포 중" 모달만 있는 곳은 닫기는 못 막지만 이 규칙이 구분하지 못해요).
- 배포를 서버·스크립트에 맡기고 브라우저 패키지에는 시험용 호출만 남은 곳.

**거짓 음성 예:** `deployContract`를 감싼 자체 함수, Node CLI 배포(프로세스가 죽어도 같은 문제지만 이 규칙은 브라우저만 봐요). `beforeunload`가 배포와 상관없는 곳(폼 저장 경고)에 있어도 조용해져요.

## C-scoped-call — scope로 묶은 호출(call-guard 미지원) (C)

C32(M5 셋째). `withContractScopedTransaction`(ledger 8·9 판 포함)은 여러 호출을 한 거래로 묶어요. call-guard의 일지는 (계약, 상태 id)마다 하나라 이 경로를 지원하지 않고, ledger 10 산출물은 scope에 못 들어가요(#1871). call-guard를 쓰는 폴더에서도 알려요.

**찾는 것:** `withContractScopedTransaction(`, `withLedger8ContractScopedTransaction(`, `withLedger9ContractScopedTransaction(` 호출, 또는 `.bind(`·`.call(`·`.apply(`로 꺼내 쓰는 줄. import, 문자열 안, 형 선언(`withContractScopedTransaction?(`)은 빼요.

**실제 예:** ODATANO/NIGHTGATE `src/shared/batch-call-scope.mts:97`(@76d9253, `contracts?.withContractScopedTransaction?.bind(contracts)`). DAPP-SCAN 12곳과 midnight-examples 12개에는 없어요.

**거짓 양성 예:** 계약 하나·상태 id 하나만 바꾸는 scope(한 호출을 scope로 감싼 것). call-guard가 못 감싸는 것은 같지만 끊김 뒤 확인할 상태는 하나예요.

**거짓 음성 예:** 이름을 바꿔 다시 내보낸 함수(`export const batch = withContractScopedTransaction`)를 부르는 곳.

## D-own-retry — 직접 짠 재시도 (D)

**찾는 것:** 이름에 retry·backoff가 든 함수 정의, rxjs `retry(`/`retryWhen(` 연산자, `attempt`·`retries`·`retryCount`·`tries`를 쓰는 `for`/`while` 루프.

**실제 예:** midnight-seabattle `battleship-ui/src/components/retryWithBackoff.ts:3`, `battleship-api/src/index.ts:114`(rxjs `retry`).

**거짓 양성 예:**
- 거래 제출과 상관없는 대기·폴링. zip-midnight-mlh-202605-hack `src/deploy.ts:50`은 증명 서버가 떴는지 묻는 루프예요.
- 지갑 승인 창 버그를 피하는 재시도. capacity-exchange `packages/midnight-core/src/extensionApprovalGuard.ts:114`는 "너무 빨리 온 거절"만 다시 묻는 것으로, 제출이 아니에요(DAPP-SCAN F/D).
- S3 업로드 같은 체인 밖 재시도(capacity-exchange `packages/archive-tools/src/aws/s3-store.ts:93`).

**거짓 음성 예:** `setTimeout`으로 자기 자신을 다시 부르는 재귀 재시도, 사용자에게 "Retry" 버튼만 보여 주는 화면.

## H-no-tab-lock — 탭 잠금 없음 (H)

**찾는 것:** 브라우저 파일(`.tsx`/`.jsx`, 또는 `window`·`document`·`import.meta.env`·`localStorage`·`navigator`를 씀)에서 `privateStateProvider:`/`= ` 값을 주는 줄(타입 표기 제외)인데, 폴더 어디에도 `navigator.locks`·`BroadcastChannel`이 없을 때. 잠금이 있으면 같은 줄과 잠금 줄을 **참고**로만 보여 줘요(`--notes`).

**실제 예:** example-bboard `bboard-ui/src/contexts/BrowserDeployedBoardManager.ts:229`. 참고: midnight-passport-sdk `packages/adapter-waas/src/metadata.ts:47`(12곳 중 유일한 탭 잠금).

**거짓 양성 예:**
- 저장소 자체가 잠금을 가진 경우(나중에 나올 vault처럼 패키지 안에서 Web Locks를 씀). 이 규칙은 폴더 안의 글자만 봐요.
- 한 탭만 열 수 있게 다른 방식(서비스 워커, `storage` 이벤트)으로 막은 앱.

**거짓 음성 예:** 브라우저 표식이 없는 공용 모듈에서 저장소를 만드는 앱.

## H-localstorage-state — localStorage에만 있는 앱 상태 (H)

**찾는 것:** 비밀 낱말이 근처에 없는 `localStorage.setItem`/`sessionStorage.setItem`(직접 만든 저장소 파일, 비밀 이름 파일은 A-localstorage-secret이 맡음).

**실제 예:** midnight-sealed-bid-marketplace `frontend/src/app/create/page.tsx:118`(내 경매 목록), midnight-sea-battle-hackathon `src/services/store.ts:144`.

**거짓 양성 예:** 화면 설정(테마, 튜토리얼 진행 — capacity-exchange `apps/demo/src/hooks/useTutorialState.ts:49`)처럼 다른 기기에 없어도 되는 값.

**거짓 음성 예:** IndexedDB·쿠키에 둔 같은 종류의 상태.

## H-no-state-dead-end — 이 기기에 상태가 없으면 막힘 (H)

**찾는 것:** `privateStateProvider.get(…)`(또는 `.forContract(…).get(…)`) 뒤 4줄 안에 null/undefined 검사와 `throw`가 함께 있는 곳. 이름에 PrivateState·Secret이 든 감싼 함수(`const base = await readPrivateState(…)`) 뒤 2줄 안에 `if (!base) throw`가 있는 곳도(C3b).

**실제 예:** midnight-sea-battle-hackathon `src/services/game-service.ts:64` "No private state found, could not join contract", midnight-examples shielded-chips `ui/src/midnight/shielded-chips-api.ts:394`(감싼 함수), `ui/src/components/shielded-chips-panel.tsx:143`(배포한 브라우저에만 있는 하우스 키).

**거짓 양성 예:** 정말로 이 기기에서 시작한 사람만 할 수 있어야 하는 동작(배포자 전용). sereno `cli/src/api.ts:415`는 "먼저 배포하거나 참가하라"는 안내라 막힘이라기보다 순서 안내예요.

**거짓 음성 예:** 오류 대신 빈 상태로 조용히 새로 시작하는 곳(이쪽이 더 위험할 수 있어요)은 이 규칙이 보지 않고 **A-silent-fresh**가 맡아요. midnight-examples battleship·private-party·shielded-chips의 join은 저장된 상태가 없으면 새 상태를 만들어요 — C3b 때는 공식 권고대로라 규칙으로 만들지 않았는데(놓침 3건), N1에서 사용자 승인으로 뒤집어 A-silent-fresh로 옮겼어요. 다른 기기의 기존 참가자는 자리를 잃어요. midnight-examples는 이번에 다시 돌리지 않았어요(심사 대상 앱이 들어 있어 격리).

## H-offchain-index — 체인 밖 공유 색인 (H)

**찾는 것:** `firebase/firestore`, `firebase/database`, `@supabase/supabase-js` import 줄.

**실제 예:** midnight-seabattle `battleship-ui/src/MyBattles.tsx:15`.

**거짓 양성 예:** 체인 상태가 아닌 것(채팅, 프로필)을 Firebase에 두는 앱.

**거짓 음성 예:** 자체 서버 API로 만든 색인.
