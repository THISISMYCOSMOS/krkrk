# FABLE 검토: CONTRACTS 2판 (확장 묶음 계약)

검토 대상: `docs/product/CONTRACTS.md` 2판(31,951바이트), `CONTRACTS-CHANGES.md`. 기준 커밋 `bd2afb7`(갈래 `wt-f2`).
검토자: 사전 맥락 없는 독립 검토. `src/`·다른 문서는 고치지 않았어요.

## 0. 판정

**고쳐서 채택.** 필수 수정 8개, 권고 14개.

방향(공식 Level을 감싸고, 백업은 공식 내보내기를 담는 봉투로, 새 암호 설계 없음)은 측정과 맞아요. 다만 지금 문장대로는 공개 API로 구현할 수 없는 조항이 1개, 판정이 갈리지 않는 칸이 3묶음, 본체 규칙과 어긋나 이중 착지를 부르는 조항이 1개 있어요. 필수 8개를 고치면 V1·P1을 시작해도 돼요.

## 1. 확인한 방법

| 무엇 | 어떻게 |
|---|---|
| 공식 형 | 설치본 `midnight-js-types` 6.0.0 `dist/index.d.ts`(`ContractPrivateStates` 1813행–, `PrivateStateProvider` 1940행–), `midnight-js-level-private-state-provider` 6.0.0 `dist/index.d.ts`·`dist/index.js` |
| 실행 1(Node, classic-level) | 32바이트 0 주소, META 줄과 앱 내보내기 분리, `clear()`·`clearAll()`, `set(null)`, 가져오기 결과 형, `Map` 저장 |
| 실행 2(Node, `memory-level` 3을 `/tmp`에 설치) | 공개 옵션 `levelFactory`로 메모리 임시 저장소에 공식 가져오기 → 키별 `get` → 한 키만 다시 공식 내보내기 |
| 본체 API | `src/index.ts`, `src/browser.ts`, `src/guard.ts`, `src/core/types.ts`·`decide.ts`·`codec.ts`·`hash.ts`·`seal.ts` |
| 측정 근거 | PROBE-W0(L1–L6, M1–M5, C14), PROBE-Q1(X1–X8) |

돌리지 않은 것: 브라우저(Chromium) 재측정, devnet, 서명 키 저장소의 소금 경주 재현(코드 읽기로만 판단), `deployContract`가 서명 키를 쓰는 정확한 시점(끝까지 추적하지 않음).

### 1.1 계약의 주장과 실물 대조

| 조항 | 주장 | 결과 |
|---|---|---|
| 1.3 | `PrivateStateProvider` 멤버 = `forContract`·`clearAll` + 서명 키 여섯 | 맞음 |
| 1.3 | 내보내기·가져오기는 `forContract(addr)` 뷰의 멤버, 계약 단위 | 맞음 |
| 1.1.2 | `META` = 32바이트 0을 공식이 받음 | **맞음.** `assertIsContractAddress('00'×32)` 통과, `forContract(META).set/get` 동작 |
| 1.1.2 | META 줄이 앱 계약 내보내기에 안 섞임 | 맞음. 저장 키가 `<주소>:<id>`이고 내보내기는 그 접두어만 읽음. 임시 저장소에 가져온 뒤 `cg~m~…` = `null` |
| 1.3 | Level `clearAll()`은 메타를 지움 | 맞음(실행: META 줄이 `null`). 계약 `clear()`는 META를 안 건드림 |
| 1.3 | `changePassword`가 메타까지 다시 암호화 | 맞음. 계정의 상태 하위 저장소 전체를 한 `batch`로 |
| 1.3.2 | `levelFactory`·`accountId`·`midnightDbName` 옵션 | 맞음(`LevelPrivateStateProviderConfig`) |
| 1.5.1 | 매 연산 `validatePassword`, 16자·문자군 3/4·반복·순차 금지 | 맞음 |
| 0.4 | Level은 `Map`·`Buffer`도 저장 | 맞음(실행) |
| 1.3 | 가져오기 뒤 "키마다" vault 쓰기 | **구현 불가.** `ImportPrivateStatesResult`는 `{ imported, skipped, overwritten }` 숫자뿐이고 뷰에 id 나열 멤버가 없음(필수 1) |
| 1.3.2 | canary가 Level 소금 경주(L3)를 닫음 | **절반만.** 상태 하위 저장소와 서명 키 하위 저장소는 소금 메타가 따로임(필수 8) |
| 1.0 (가) | Web Locks 쓰기 직렬화가 PROBE L4를 닫음 | **아님.** L4는 읽고-고치고-쓰기 유실이고 `set` 하나씩 잠가서는 안 닫힘(필수 7) |
| 5.5 | `TxFailedError` code `MIDNIGHT_JS_C_TX_FAILED`, `privateState?` 칸 | 맞음 |
| 5.5 | `Ledger8UnconfirmedError`·`Ledger8NotStoredError` | 있음 |
| 5.5 | #1746 오류 둘 | 6.0.0에 없음(문서도 "미병합"이라 적음) |
| 5.5 | 커넥터 `InsufficientFunds` | 있음(`dapp-connector-api` `errors.d.ts`) |
| 0.2 | `resolve(key, action, seen)`·`discard(key, { id })`·`JournalState`·`wasNotSent`·`scopeNow`·`StaleDecisionError`·`warning` | 모두 `src/`에 이미 있음(가짜 불필요) |
| 6.1·6.2·6.3 | `beforeSubmit` 사건, `chainTime`·`settlesAfter`, `call-guard/seal` 하위 경로 | 아직 없음. 대안이 각각 적혀 있어 막히지 않음 |
| 0.5·2.2.1 | 제네시스 질의, `ChainReader.genesis()` | 맞음(`src/chain/indexer.ts`) |

## 2. 필수 수정

### 필수 1. vault의 공식 가져오기는 적힌 대로 구현할 수 없고, 공식 내보내기의 임시 저장소는 필요 없어요 (1.3 표, 1.3.3)

- 이유: 공식 가져오기는 어떤 id를 썼는지 돌려주지 않아요(숫자 셋뿐). 임시 저장소에 풀어도 id를 나열할 공개 멤버가 없어서 "키마다 1.2.4"를 할 수 없어요. portable은 `points`가 id를 주니 괜찮아요. 반대로 `.exportPrivateStates`는 앱 상태가 앱 주소에 그대로 있고 메타는 META에 있어서 Level 것을 그대로 불러도 앱 상태만 나와요(실행 확인).
- 고칠 것:
  1. `.exportPrivateStates(o)`: `…:all`(shared) 안에서 색인된 그 계약 키에 1.2.5를 돌린 뒤 Level 것에 위임. 임시 저장소 문장 삭제.
  2. `.importPrivateStates(d, o)`: `…:all`(exclusive) 안에서 ① 그 계약의 색인된 키마다 1.2.5 ② Level 것에 그대로 위임(전략·오류·결과 형 공식 그대로) ③ 색인된 키마다 `H(S)`를 다시 구해 달라졌으면 같은 계보 `generation + 1`(`warning` 없음) ④ 색인에 없던 새 id는 첫 접근 때 1.2.2로 받아들임. "`list()`는 그때까지 새 id를 못 봄"을 한 줄로 적어요.
  3. 2.2.2에 "id 집합이 같음"의 확인 방법을 적어요: 임시 저장소 가져오기의 `imported` = 지움 표시 아닌 `points` 수, 그리고 `points`의 id마다 `get ≠ null`.

### 필수 2. vault가 I26 밖 값을 `set`에서 거부하면 착지한 상태를 잃어요 (0.4, 1.3 표 `.set`)

- 이유: 일반 SDK는 거래가 착지한 **뒤** `set`을 불러요. guard 없이 vault만 쓰는 앱(인메모리 앱에 "남음"만 주는 용도, lab `memory-sdk`류)에서 `Map`·`Buffer` 상태면 체인은 움직였는데 기기에는 안 남아요. Level은 그 값을 받으므로 vault가 새로 만드는 유실이에요. C14 여섯 중 셋이 여기 걸려요. guard와 같이 쓰면 guard가 보내기 전에 막으니(I26) 이 조항이 더 지키는 것도 없어요. 또 받아들이기(1.2.2)·밖 쓰기(1.2.5)로 이미 저장된 범위 밖 값은 해시를 구할 수 없는데 그때 동작이 없어요.
- 고칠 것: "vault는 Level이 받는 값을 거부하지 않는다". I26 밖 값은 그대로 저장하고 메타 `stateHash: 'opaque'`, 세대는 그대로 셈. `'opaque'` 키는 `environment()`·5.4에 표시하고 portable은 `skipped: 'outside-range'`로 빼요(해시 대조 2.2.2를 못 하므로). 판정표에서 `'opaque'`는 어떤 해시와도 같지 않다고 적어요. B5가 I26을 넓히면 그만큼 줄어요.

### 필수 3. 쓰기 순서와 풀기 규칙에 갈리지 않는 칸이 있어요 (1.2.2, 1.2.4, 1.2.5, 1.3.1)

- 이유:
  1. 지움의 비교가 안 맞아요. `stateHash(null)`은 실제 해시 값이라 `'tombstone'`과 같아질 수 없어요. 지운 키를 읽으면 "vault 밖 쓰기"로 잘못 판정돼요. Level은 `set(null)`·`set(undefined)`도 `get → null`로 돌려줘요(실행 확인).
  2. 메타 없는 키의 첫 쓰기에서 ②가 `next`를 적을 메타가 없어요.
  3. `importRecord`가 상태와 메타 두 줄을 쓰는데 `next` 규칙 밖이에요. 빈 기기에서 상태만 쓰고 끊기면 다음 접근이 그 상태를 **새 root로 받아들여서** 이후 그 출처의 모든 백업이 영원히 `diverged`가 돼요(P4가 못 잡는 잘못된 계보).
  4. 색인과 메타의 순서가 없어요. 메타 뒤에 색인을 쓰면 끊겼을 때 `list()`·`clearAll()`·전체 내보내기가 그 키를 빠뜨려요.
- 고칠 것:
  1. `H(S) = S가 null이면 'absent', 아니면 stateHash(S)(범위 밖이면 'opaque')`를 정의하고 1.2.5·3.5의 모든 비교를 `H`로. 지움 표시 메타는 `stateHash: 'absent'`. `set(id, null | undefined)`는 지우기와 같은 기록.
  2. `next`를 `{ meta: 완성된 다음 KeyMeta, via: 'write' | 'remove' | 'copy' | 'rollback' }`로. ④는 `next.meta`를 그대로 본값으로. 첫 쓰기는 `{ v: 2, provisional: true, next }`인 임시 메타를 ②에서 써요.
  3. 풀기: `H(S) = next.meta.stateHash` → ④ 마저, `H(S) = 본값 stateHash`(임시 메타면 `'absent'`) → `next` 버림(임시 메타면 줄 삭제), 둘 다 아니면 밖 쓰기로 처리하고 `next` 버림. 두 조건이 다 참(같은 값 쓰기)이면 ④.
  4. `importRecord`도 같은 ②–④.
  5. 순서: 색인 → 메타(`next`) → 상태 → 메타 확정. 불변: 색인 ⊇ 메타 있는 키. 색인에만 있는 키는 `list()`가 걸러요.

### 필수 4. 판정표의 빈칸 넷 (2.2.2, 2.3.3, 3.3, 3.5, 3.6, 1.3.1)

- 이유와 고칠 것:
  1. **받아들이기 전의 상태를 `fresh`가 덮어요.** "D 없음 = 메타 없음"이면 vault 도입 전부터 있던 Level 상태(메타 없음)가 `fresh`로 판정돼 물음 없이 덮여요(I2 위반과 같은 결과). → 판정 전에 키 잠금 안에서 1.2.2·1.2.5 전체를 돌려 D를 확정한다고 적어요("`next`만 푼다"가 아님). `fresh` = 그 뒤에도 메타·상태 둘 다 없음.
  2. **되돌리기의 조상이 없어 `unknown`이 넓어져요.** `'rollback'`이 "lineage는 새로"뿐이라 그 뒤 같은 root의 어떤 백업과도 관계가 안 잡혀 `unknown`이에요. 3.6의 "`unknown`은 복제 흔적에만"이 거짓이 돼요. → `'rollback'`의 `ancestry = [{ 기기 lineage, 기기 gen }, { B.lineage, B.gen }, …B.ancestry].slice(0, 16)`, `root` 유지.
  3. **지움 표시 백업이 `newer`면 가져오기가 살아 있는 상태를 자동으로 지워요.** → `B.tombstone`이고 기기 상태가 있으면 `choices[key] = { allowDelete: true, seen }` 없이는 쓰지 않아요(판정 이름은 `newer` 그대로, `detail`에 표시).
  4. **실린 일지 항목의 검증과 범위가 없어요.** 조작된 백업(비밀번호를 아는 쪽이 만든 파일)이 다른 키의 자리에 항목을 심을 수 있어요. → 2.2.2에 더해요: 항목마다 `key = keyOf(contractAddress.toLowerCase(), privateStateId, source.scope)`, `phase ∈ {submitting, submitted}`, `txIds` 비지 않음, `ttl` 있음, `nextHash = stateHash(nextPrivateState)`, `assertJournalable(nextPrivateState)`, 같은 키 항목 하나, 그 키가 `points`에 있음. 2.3.3은 "내보내는 키의 항목만". `points`에 없는 키의 항목이 있으면 그 키는 `skipped: 'busy'`.

### 필수 5. 0.10이 실제 API와 다르고 `rebaseNetwork`의 `seen`이 모자라요 (0.10, 1.6.3)

- 이유: `discard`는 실물에서 `{ id }`만 받고(`DiscardOptions`, `Seen`의 주석 "discard() takes only the id") 조건도 "읽을 수 없음 / 다른 망 / 체인으로 못 정함 + force"예요. 0.10의 ①(저장 해시)·②(`conflict`·`undecidable`)는 `discard`에 맞지 않아요. `rebaseNetwork`는 `seen`이 망뿐이라 `archivedBackupId`가 무엇과 대조되는지 없어요. 실행 직전에 망을 못 읽을 때도 없어요.
- 고칠 것: 0.10을 행동별 표로 바꿔요.

| 행동 | 본 것(`seen`) | 진행 조건(잠금 안, 전부 참) | 아니면 |
|---|---|---|---|
| `resolve` 세 행동 | `{ id, storedHash }` | 항목 id 같음, 저장 해시 같음, 다시 판정해 `conflict`·`undecidable` | `StaleDecisionError` |
| `discard` | `{ id }`(읽을 수 없는 항목은 없음) | id 같음, 본체 규칙(읽을 수 없음·다른 망·`force`+못 정함) | `StaleDecisionError` 또는 본체 거부 |
| `allowRollback`·`take`·`allowDelete` | `{ generation, stateHash }` | 1.2.5 뒤 기기 값 같음, 다시 구한 판정 같음 | `StaleImportChoiceError` |
| `rebaseNetwork` | `{ network, archivedBackupId }` | 방금 읽은 망 = `seen.network` ≠ 적힌 망, `cg~vault.archived.backupId` 같음, `archived.digest` = 지금 모든 키 점의 요약 | `StaleDecisionError` |

  `archive()`가 `cg~vault.archived = { backupId, at, digest }`를 적어요. 어느 행동이든 실행 직전에 체인·망을 못 읽으면 쓴 것 0으로 `offline` 오류.

### 필수 6. `failed` 상태의 "다시 하기"는 본체 규칙과 어긋나 이중 착지를 불러요 (5.1 `failed`, 5.1.1, 5.5 첫 줄, 5.2.1)

- 이유: `src/core/decide.ts`는 `FailEntirely`를 TTL + 여유 전에는 `pending`으로 둬요("leaves no replay protection: the same bytes could still land"). 계약은 `TxFailedError`의 `FailEntirely`를 "체인 효과 없음이 확인됨"으로 보고 바로 다시 하기를 허용해요. 누적형 앱에서 다시 보낸 것과 옛 바이트가 둘 다 착지할 수 있어요. 또 guard 경로에서는 SDK의 `TxFailedError`가 나오지 않으니(guard가 `submitTxAsync` + 자체 판정) 이 상태는 guard 밖 호출에서만 들어와요.
- 고칠 것: `failed` 줄과 화면을 지워요. `FailEntirely`는 `pending.failed-until-ttl`(문구만 다름, 자동 재확인) → TTL + 여유 뒤 `dropped.failed`. 5.5 첫 줄은 "`FailEntirely` → `reconcile()`로 넘김(일지 있으면 guard 결과, 없으면 `halted.unguarded-call`)". 5.1은 15줄, U2는 15장으로 돌아가요. `fastDrop`을 켠 앱만 바로 `dropped`.

### 필수 7. Web Locks로 `set`을 직렬화해도 PROBE L4는 안 닫혀요 (1.0 (가), 7절 V2, 장면 12)

- 이유: L4는 두 탭의 읽고-고치고-쓰기 유실이에요. `set`마다 잠그면 세대는 정확히 오르지만 늦게 쓴 탭이 앞 탭의 갱신을 덮는 것은 그대로예요. call-guard + 맨 Level은 이미 L6에서 하나 `stored`·하나 `busy`로 지켜요. 그러니 지금 V2("세대 +50, 잃은 쓰기 0")는 vault의 이득을 보여주지 못하거나(블라인드 쓰기) 통과할 수 없어요(RMW).
- 고칠 것: 추가 면에 `update(addr, id, fn: (cur: PS | null) => PS | Promise<PS>): Promise<PS>`를 더해요(키 잠금 안에서 읽기 → `fn` → 1.2.4). 1.0 (가)를 "vault 자신의 메타·상태 두 줄 일관성 + `update()`로 하는 읽고-고치고-쓰기"로 고쳐요. V2 = 두 탭 `update()` 50회씩 → 값 = 100번 반영, 세대 +100, 대조군(맨 Level 읽고-쓰기)은 PROBE L4대로 잃음. "`set`만 쓰는 앱 코드의 읽고-쓰기 경주는 못 막음"을 README 한계에 적어요.

### 필수 8. canary가 서명 키 저장소를 못 덮고, 임시 저장소가 백업 비밀번호의 유도 키를 남겨요 (1.3.2, 1.3.3)

- 이유:
  1. 설치본은 상태 하위 저장소와 서명 키 하위 저장소가 소금 메타를 따로 가져요(`scopedNames.privateState`·`signingKey`, 각각 `resolveEncryption`). `cg~canary`는 앞의 것만 정해요. `signingKeys: 'include'`에서 두 탭이 처음 서명 키를 쓰면 L3과 같은 경주가 남아요(코드 읽기로 판단, 재현은 안 했어요).
  2. Level은 유도한 키를 모듈 전역 `encryptionCache`(`<db 이름>:<저장소 이름>`)에 크기 제한 없이 넣어요(공식 주석도 동적 이름이면 `invalidateEncryptionCache()`를 부르라고 함). uuid 이름의 임시 저장소마다 백업 비밀번호의 키가 탭이 닫힐 때까지 남아요.
  3. IndexedDB 임시 저장소는 끊기면 백업 암호문이 디스크에 남고, 지우려면 `browser-level`이 붙이는 실제 DB 이름(내부 사항)을 알아야 해요.
- 고칠 것:
  1. `'include'`면 `createVault`가 같은 `…:all`(exclusive) 안에서 `getSigningKey(META)`를 한 번 불러 서명 키 저장소의 소금도 정해요(읽기만으로 메타가 써짐). 끝 기준에 "서명 키 첫 쓰기 경주 0/10" 추가.
  2. 임시 저장소는 `levelFactory: () => 같은 MemoryLevel 인스턴스`로 메모리에만 둬요(Node에서 확인: 가져오기 `imported 2`, 키별 `get`, 한 키 재내보내기까지 408 ms). 디스크에 남는 것 0, "다음 `createVault`가 치움" 문장 삭제. `memory-level`을 의존성에 더하는 것은 조정자 승인 사항이에요.
  3. `finally`에서 임시 공급자의 `invalidateEncryptionCache()`를 꼭 불러요.

## 3. 권고 수정

1. **`clear()`·`clearAll()`(1.3 표):** 색인된 키만 지움 표시하면 색인 밖 상태가 남아요. 색인에 있는 계약 주소마다 Level `forContract(addr).clear()`(META는 안 건드림, 실행 확인) + 색인된 키 지움 표시로. `clearAll()`은 "vault가 아는 계약 전부"라고 적어요.
2. **잠금 순서(1.2.6, 3.7):** 여러 키를 잡는 연산(`clear`·가져오기)은 `…:all`(exclusive) 하나로. portable은 vault 잠금을 쥔 채 `guard.reconcile()`을 부르지 않아요(3.7 ③ 전에 놓음). 3.2.2의 "키 잠금 안에서 판정"은 "판정은 밖에서, `importRecord(expect)`가 잠금 안에서 비교"로 고쳐요(공개 면에 키 잠금이 없음).
3. **내보내기 읽는 순서(2.3.2–2.3.3):** 키마다 일지를 먼저 읽고 그다음 상태·메타를 읽어요. 반대 순서면 그 사이 끝난 호출이 빠져 "착지한 호출을 되돌린 백업"(PROBE-Q1 X8)이 다시 나와요.
4. **`deviceSecret`(1.5.1):** 16진수는 문자군이 둘이라 정책(3/4)을 못 넘어요. base64 계열로 만들고 공개 `validatePassword`를 통과할 때까지 다시 뽑는다고 적어요. `environment().passwordSource = 'device-secret'`이면 ui가 "기기 안 보호 없음"을 늘 표시.
5. **백업 비밀번호(1.5.2):** 겉 상자 `seal`은 정책을 검사하지 않으니 portable이 봉인 전에 `validatePassword`를 불러요. `BackupPayload`에 `v: 2`를 넣어 겉의 `v`와 같은지 확인해요(겉 `v`는 인증 밖).
6. **0.7과 해시:** 본체 사건·오류는 이미 `prevHash`·`nextHash`·`storedHash`를 내보내요. "상태 해시는 앱 안 사건에는 나가고, 지속 로그·보고서·`doctor` 묶음·원격 수집에는 안 나감"으로 고치고 `doctor --bundle`이 세 칸을 지우는지 끝 기준에 넣어요(값이 적은 상태는 해시로 맞혀져요).
7. **읽기 전용 상태에서의 풀기(1.2.7, 1.6.2):** `moving`·`foreign-network`에서도 1.2.5는 메타만 고치므로 허용한다고 적어요(안 적으면 `get`이 쓰기 금지와 부딪혀요).
8. **파일 전체 판정의 모양(3.1):** `unreadable`·`foreign`(파일 전체)은 `key` 없는 한 줄이라고 적어요.
9. **`InvalidArgumentError` 출처(1.3 표):** `@midnightntwrk/midnight-js-protocol/errors`(공개 하위 경로)예요. `midnight-js-types`에는 없어요.
10. **장면 수와 끝 기준(4, 7):** COMPLETION-CRITERIA-V2 L7은 "16장면 × 10회"예요. 계약은 18장면 × 대상 6(1–9는 방법 3가지)이라 회차가 약 2,160이에요. L7 문장을 조정자가 고치거나, 17·18은 L7 셈 밖이라고 적어요.
11. **이동 모드를 이번 판에서 빼요(1.2.7 `moving`, `markMoving`·`cancelMove`, 2.3.4, `kind: 'move'`):** 문서도 "다른 사본으로의 우회는 못 막는다"고 적었고, COMPLETION-CRITERIA의 자르는 순서 셋째예요. 빈 기기에 가져오면 늘 `sourceMayContinue: true` 경고로 충분해요.
12. **`private-outbox` 줄(5.4)과 #1746 두 줄(5.5):** 구현 0이라고 적힌 줄과 6.0.0에 없는 오류 이름이에요. 표에서 빼고 "나중" 한 줄로.
13. **전원 차단 한계:** IndexedDB 기본 내구성에서 OS 크래시·전원 차단은 마지막 쓰기를 잃을 수 있어요. 한 DB 안에서는 앞부분만 남아 1.2.5로 풀리지만, 일지 DB와 Level DB 사이의 순서는 보장이 없어요. V1(강제 종료 80/80)이 이 경우를 포함하지 않는다고 README 한계에 적어요.
14. **공식 형식 가져오기의 뒤끝(1.3):** vault `.importPrivateStates`로 들어온 키는 계보가 없어 기기마다 새 root예요. 나중에 portable 판정이 `diverged`로 나온다는 것을 한 줄로 적어요.

## 4. 관점별 판단

### 4.1 실제 6.0.0 API 위에서 구현되나

필수 1 하나만 구현 불가예요. 나머지 vault·portable 면은 공개 멤버(`forContract` 뷰, `levelFactory`, `changePassword`, `JournalStore.create/get`, `reconcile`, `pending`, `keyOf`, `stateHash`, `ChainReader.genesis`)만으로 돼요. `src/` 변경 0줄 원칙도 지켜져요(6절 요청은 전부 대안이 있음).

### 4.2 예외 규칙이 갈리고 빠짐이 없나

- 판정 10종: 순서(1–3 → R → 10)와 R 표의 마지막 줄 덕분에 빠지는 입력은 없어요. 빈칸은 필수 4의 넷이에요.
- `unknown`: 필수 4-2를 고치면 "같은 계보·같은 세대·다른 해시" 또는 "16개 밖"만 남아요. 앞의 것은 필수 3(끊긴 쓰기가 세대를 정확히 한 번 올림)과 "판정 전에 1.2.5"가 지켜질 때만 복제 흔적이에요. 이 둘이 `unknown` 좁히기의 전제라고 3.6에 적어 주세요.
- 0.10: 필수 5의 표로 바꾸면 행동마다 갈려요.

### 4.3 보안

- 새 암호 없음: 지켜져요. 상태 = Level, 백업 속 = 공식 내보내기, 겉 = 기존 봉투 v3(`seal.ts`: AES-256-GCM, PBKDF2-SHA256 600,000회, Level과 같은 수치). 겉과 안에 같은 비밀번호를 쓰지만 소금이 달라 문제없어요.
- 비밀번호 출처: `passphrase` 기본이 맞아요. `device-secret`은 "보호 0"을 숨기지 않는 한 허용할 만해요(권고 4).
- 서명 키 기본 꺼짐: 맞아요. 다만 켰을 때의 소금 경주는 필수 8.
- 대기 일지를 싣는 백업: `nextPrivateState` 평문이 상자 안에만 있고 겉에는 네 칸뿐이라 상태와 같은 보호 수준이에요. 부족한 것은 들어올 때의 검증(필수 4-4)과 임시 저장소의 유도 키(필수 8)예요.

### 4.4 좁은 "보내는 중 끊김" 밖으로 가치가 넓어지나

넓어져요. 근거가 측정으로 있는 것만 꼽으면:
- 공식 내보내기에 망·계약·세대·대기 일지가 없어서 다른 망 파일이 그대로 들어가고(X7), 낡은 파일이 새 상태를 덮고(X5), 대기 중 파일 복원이 착지한 호출을 되돌려요(X8). portable의 `foreign`·`older`·`carried`가 이 셋을 각각 막아요.
- 인메모리 앱은 끊김이 없어도 상태가 조용히 사라져요(M5). vault + `device-secret`이 여기에 닿아요.
- 망 재시작에서 "지우지 않음"(1.6).

군더더기로 보여 빼거나 줄일 것: 이동 모드(권고 11), `failed`(필수 6), `private-outbox`·#1746 줄(권고 12), vault 공식 내보내기의 임시 저장소(필수 1), 장면 18의 6.4 전 단정(이미 본체 불변이 지키는 "자동 삭제 0"뿐이라 결과표에 "요청 대기"로만).
과장 주의: "Web Locks가 L4를 닫는다"(필수 7), "canary가 L3을 닫는다"(상태 저장소만).

## 5. 열린 질문 7개의 답

1. **키별 판정을 위한 임시 Level:** 채택. 공식 형식을 직접 풀려면 내보내기 속 형식(superjson 본문)에 기대야 하는데, 임시 저장소는 공개 멤버만 써요. 단 **메모리 임시 저장소**(`levelFactory` + `memory-level`)로 하고 `invalidateEncryptionCache()`를 불러요(필수 8). vault 자체의 공식 내보내기·가져오기에는 임시 저장소를 쓰지 않아요(필수 1).
2. **META 고정 주소, `next` 표시 순서:** 32바이트 0은 6.0.0이 받아요(실행 확인). 같은 하위 저장소라 `changePassword`가 한 `batch`로 같이 옮기는 것이 별도 DB보다 나아요. V1에 "META 주소가 받아들여짐" 시험 1개를 고정해 판이 오를 때 바로 빨개지게 해요. `next` 순서는 트랜잭션 없이도 성립하지만 필수 3의 다섯 가지(`H`, 완성된 다음 메타, 임시 메타, `importRecord` 포함, 색인 먼저)가 있어야 해요.
3. **`passphrase` 기본, 지갑 서명 파생 제외:** 둘 다 동의. 커넥터 `signData`는 있지만 서명이 호출마다 같다는 보장이 형 정의 어디에도 없고(같지 않으면 키가 매번 달라져 저장소를 못 엶), 세션마다 지갑 창이 뜨고, 다른 사이트가 같은 문구의 서명을 받아 갈 수 있어요. 결정성이 문서로 보장되기 전에는 넣지 않아요.
4. **`failed`를 따로 화면으로:** 반대(필수 6). `pending`·`dropped`의 이유 문구로 두고 U2는 15장.
5. **vault 값 범위와 I26:** vault는 Level 범위를 그대로 받고, 해시·백업·판정만 I26 안에서 해요(필수 2). 범위 밖 키는 `'opaque'`로 표시. `Map`·`Buffer`는 B5가 풀 문제이고 vault가 거부로 풀 문제가 아니에요.
6. **`beforeSubmit` 사건 이름:** 결정대로 채택. 조건 둘: `phase: 'submitting'`이 지속 저장된 뒤·`submitTx` 전에 정확히 한 번, 그리고 `entry.phase`가 `'submitting'`으로 실려요. #1746 훅과 달리 기다리지 않는 사건이라는 것을 README 한 줄로 적어요.
7. **크기 31.9 KB 대 목표 약 28 KB:** 본문을 깎아 맞추지 말고 4절(lab, 4.9 KB)을 `LAB-CONTRACT.md`로 떼요. 남는 약 27 KB에서 군더더기(이동 모드, `failed`, 빈 줄 둘, 임시 내보내기)로 약 1.5 KB가 빠지고 필수 수정으로 약 2.5 KB가 늘어 약 28 KB예요(어림, 재지 않았어요). 판정 규칙을 줄여서 크기를 맞추는 것은 권하지 않아요.

## 6. vault·portable 코드가 지켜야 할 암묵 불변

표기: 키 k의 상태 `S(k)`, 메타 `M(k)`, `H`는 필수 3의 정의, `gen(k) = M(k).generation`.

- **V-I1 (메타·상태 일치).** vault 연산이 키 잠금을 놓는 모든 시점에 `M(k).next`가 없고 `H(S(k)) = M(k).stateHash`. 끊긴 뒤 첫 접근이 이를 되돌려요.
- **V-I2 (세대 단조).** `gen(k)`는 줄지 않고, 끝난 vault 쓰기·지우기·가져오기 하나마다 정확히 1 올라요. 끊긴 쓰기는 0 또는 1. 감지된 밖 쓰기는 감지 한 번에 1.
- **V-I3 (계보의 주인).** `M(k).lineage`가 `vaultId.`로 시작하면 그 계보에 쓰는 것은 이 vault뿐. 남의 계보의 메타에 쓰기 전에는 반드시 가른다(1.2.3). `root`는 가르기·되돌리기에서도 안 바뀜.
- **V-I4 (지움 표시의 영속).** 메타가 생긴 키의 메타는 vault 연산으로 없어지지 않아요(`clear`·`clearAll`·`rebaseNetwork` 포함). 임시 메타만 예외.
- **V-I5 (색인 포함).** `cg~index` ⊇ { 메타가 있는 키 }.
- **V-I6 (META 격리).** `forContract(META)`는 밖에 주지 않고, vault는 Level `clearAll()`을 부르지 않으며, 앱 계약의 공식 내보내기에 `cg~` 줄이 0개.
- **V-I7 (Level 호환).** 앱 상태 줄은 공식 형식 그대로. 같은 `midnightDbName`·`accountId`·비밀번호의 맨 `levelPrivateStateProvider`가 모든 앱 상태를 읽어요.
- **V-I8 (거부로 잃지 않음).** Level이 받는 `set`을 vault가 값 때문에 거부하지 않아요. 거부는 망(`foreign-network`)·설정 오류뿐이고 그때 쓴 것 0.
- **V-I9 (지우지 않음).** 사람의 명시 행동(`remove`·`clear`·`clearAll`·`allowDelete`·`rebaseNetwork`) 없이 `S(k)`를 없애는 경로 0. 망이 다름·밖 쓰기·읽기 실패·복호화 실패는 삭제 사유가 아님.
- **V-I10 (비교 후 쓰기).** `importRecord`는 잠금 안에서 `(gen, H)`가 `expect`와 같을 때만 쓰고, 아니면 쓴 것 0.
- **V-I11 (판정 전 확정).** portable은 D를 읽기 전에 그 키에 1.2.2·1.2.5를 돌려요. 판정에 쓰는 D는 늘 V-I1을 만족해요.
- **V-I12 (바뀌는 것은 그 키뿐).** 가져오기 한 줄이 바꾸는 것은 그 키의 `S`·`M`, 색인, (판정 10일 때) 그 키의 일지 항목 하나. 판정 1–3·`same`·거부된 `older`/`diverged`/`unknown`은 바꾸는 것 0.
- **V-I13 (일지 먼저).** 판정 10에서 `journal.create`가 `importRecord`보다 먼저. 내보낼 때는 일지를 상태보다 먼저 읽어요. 실린 항목은 2.2.2(필수 4-4)를 통과한 것만 써요.
- **V-I14 (망 묶음).** 백업의 모든 상태·점·일지 항목은 한 `NetworkIdentity`·한 `scope`. 가져오기는 방금 읽은 망과 같을 때만 쓰고, 못 읽으면 쓴 것 0.
- **V-I15 (낡은 결정 없음).** 사람이 고른 행동은 필수 5의 표 조건이 실행 직전 잠금 안에서 전부 참일 때만 써요.
- **V-I16 (비밀이 안 나감).** 상태 평문·서명 키·비밀번호·유도 키가 사건·오류·로그·보고서·`doctor` 묶음·Web Locks 이름·겉 봉투에 0건. 임시 저장소는 메모리에만 있고 끝나면 유도 키 캐시를 비워요.
- **V-I17 (잠금 순서).** guard 키 잠금 → `…:all` → `…:<키>` → `…:index`. 역순으로 잡는 경로 0. vault 잠금을 쥔 채 guard를 부르지 않아요.
- **V-I18 (저장 금지 값).** vault·portable 저장물에 인덱서 id·커서·`startIndex` 0건(0.9), 판정에 기기 시계 0회(0.8).

## 7. 기억해 둘 사실(이번 검토에서 확인, 출처)

- 6.0.0 Level의 저장 키는 `<소문자 주소>:<id>`, 상태와 서명 키는 하위 저장소·소금 메타가 따로(설치본 `dist/index.js` 읽기).
- 공식 가져오기 결과는 숫자 셋뿐이고 id 나열 멤버가 없음(`.d.ts` + 실행).
- `assertIsContractAddress`는 32바이트 16진수(접두어 없음)만 보고 0 주소를 받음(실행).
- 읽기만 해도 Level이 소금 메타를 써요(`resolveEncryption`): 처음 여는 경주를 닫는 데 쓰기 한 줄이 꼭 필요한 것은 아님(코드 읽기).
- `levelFactory`에 같은 `MemoryLevel` 인스턴스를 돌려주면 공식 가져오기·내보내기가 메모리에서 동작(Node 실행, `memory-level` 3.x).
