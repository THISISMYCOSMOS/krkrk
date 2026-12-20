# 확장 묶음 계약 (CONTRACTS, MASTER-PLAN C2) — 2판

1판 P1 `846b9a5`, 2판 P1b 12-21. 근거: PROBE-W0, FABLE-MIDNIGHT-QUEUE M1–M7·Q4·Q7, FABLE-81654d1(C2 줄·I32 조임), 설치본 midnight-js 6.0.0(`types`·`level-private-state-provider`·`contracts`)·`dapp-connector-api` 4.1.0 `.d.ts`. 바뀐 것은 `CONTRACTS-CHANGES.md`.
상태: **2판 초안, Fable 1회 검토 대기.** 코드와 다르면 고치지 말고 조정자에게 보고해요.

## 0. 공통 규칙

0.1 새 코드는 `vault/`·`portable/`·`lab/`·`ui/`·`flow/`·`support/`에 두고 call-guard·공식 패키지는 **공개 진입점**만 import해요(`src/` 변경 0줄, 요청은 6절).
0.2 기준 API는 0.1.1(갈래 S): `resolve(key, action, seen)`·`discard(key, { id, … })`, `journal: 'removed'|'kept'|'unknown'`, `wasNotSent`, `scopeNow`, `StaleDecisionError`, `warning`. 합쳐지기 전엔 이 이름의 가짜로 시험, 다르면 어댑터 한 곳만 고쳐요.
0.3 **키** = `keyOf(contractAddress.toLowerCase(), privateStateId, scope)`. 일지·vault·백업·lab·ui가 같은 키를 쓰고 `callTx`에도 소문자 주소를 넘겨요.
0.4 상태 해시는 `stateHash(x)`, 값 범위는 I26(`assertJournalable`). vault도 I26 밖 값은 쓰기 전에 거부해요(Level의 superjson보다 좁음. B5가 I26을 넓히면 같이 넓어짐).
0.5 **망 식별자** `NetworkIdentity = { networkId; genesis }`. `networkId` = `MidnightConfig.networkId`(재시작은 못 가림). `genesis` = 인덱서 `block(offset: { height: 0 }) { hash }`(소문자, `0x` 뗌) = `ChainReader.genesis()` = 일지 `network`, **판정 기준**(Preview 11/7 재시작은 이것만 바뀜). 하나라도 다르면 다른 망, 매번 새로 읽고 못 읽으면 판정 안 함.
0.6 **새 암호 설계 금지.** 상태 본문 = 공식 Level 암호화, 백업 안의 상태 = 공식 `PrivateStateExport`, 백업 겉 상자 = 일지 봉투 v3(JOURNAL-FORMAT 5절). 비밀번호는 1.5.
0.7 비공개 상태·서명 키·비밀번호·vault 메타(상태 해시 포함)는 사건·오류·로그·보고서·`doctor` 묶음에 나가지 않아요(V3·P5·L6).
0.8 판정에 쓰는 시간은 체인 시간뿐, 기기 시계는 표시용.
0.9 **인덱서 id·커서를 저장하지 않아요(M7).** vault·portable·일지·lab 원자료에 계약 액션·ledger 이벤트 id, 구독 커서, `connect.startIndex`를 적지 않아요. 기준점은 제네시스 해시 + 블록 높이 + 블록 해시(+ 체인 시각)뿐, 거래 id는 됨(인덱서 #1876·#1878 대비).
0.10 **낡은 결정 금지(I32 조임).** 사람이 고르는 모든 행동(`resolve`의 세 행동 모두, `discard`, `allowRollback`, `take`, `rebaseNetwork`)은 고를 때 본 `seen`을 들고 오고, 실행 직전 잠금 안에서 ① 저장 해시(가져오기는 + 세대)가 `seen`과 같고 ② 지금도 사람이 정할 일(guard: 다시 판정해 `conflict`·`undecidable`, 가져오기: 같은 판정)일 때만 진행해요. 아니면 쓴 것 0으로 `StaleDecisionError`·`StaleImportChoiceError`, ui는 `checking`.

## 1. vault: 공식 Level 저장소를 감싸는 얇은 층

1.0 **결정(M1, PROBE-W0 6.1):** vault는 `levelPrivateStateProvider`(6.0.0)를 감싸고 암호화·계정 분리·비밀번호 교체·남음은 Level 것을 써요. 더하는 것은 (가) Web Locks 쓰기 직렬화(PROBE L4) (나) canary(L3) (다) 세대·계보 (라) 망 기준점(Q4) (마) `environment()`뿐.

### 1.1 저장 배치 (전부 Level 안, 같은 `accountId`·비밀번호)

1.1.1 앱 상태는 `forContract(앱 주소)`에 **그대로**(vault를 빼도 공식 Level로 읽힘).
1.1.2 메타는 고정 주소 `META`(32바이트 0)에: `cg~canary`, `cg~vault`(`VaultHeader`), `cg~index`(키 목록), `cg~m~<키>`·`cg~s~<주소>`(`KeyMeta`). 앱 계약 내보내기에 안 섞이고 Level이 암호화해요(상태 해시 평문은 사전 공격에 약함). `asContractAddress`가 거부하면 V1에서 값을 바꾸고 이 조항을 고쳐요.

### 1.2 메타와 쓰기

```ts
type Point = { lineage: string; generation: number };   // lineage = `${vaultId}.${uuid}`
interface VaultHeader { v: 2; vaultId: string; scope: string; network?: NetworkIdentity;
  networkSince?: 'created' | 'adopted'; moving?: { backupId: string; at: string } }
interface KeyMeta { v: 2; root: string; lineage: string; generation: number;
  ancestry: Point[];           // 최근부터 최대 16
  stateHash: string;           // 지움 표시면 'tombstone'
  tombstone?: true; outsideWrites?: number; updatedAt: string; next?: Point & { stateHash: string } }
```

1.2.1 **세대:** vault를 거친 쓰기·지우기·가져오기는 `generation`을 정확히 1 올려요. 지우면 상태 줄만 지우고 메타는 지움 표시로 남아요(낡은 백업이 `fresh`로 안 보이게).
1.2.2 **계보 만들기:** 메타 없는 키에 처음 쓰면 `lineage = root = vaultId.uuid`, `generation = 1`. 상태만 있고 메타가 없으면(vault 전 Level) 같은 방법으로 **받아들여요**(첫 접근 또는 `adopt`).
1.2.3 **계보 가르기:** `lineage`가 자기 `vaultId`로 시작하지 않으면(가져온 메타에 처음 쓸 때) `ancestry = [{옛 lineage, 옛 gen}, …].slice(0, 16)`, `lineage = vaultId.새uuid`, `generation = 옛 + 1`, `root` 유지. 한 계보에는 한 vault만 써요.
1.2.4 **쓰기 순서**(Level은 줄마다 따로 써서 순서로 원자성을 대신): 잠금 안에서 ① 메타 M·상태 S 읽기, 1.2.5 ② M에 `next` ③ Level `set`/`remove` ④ `next`를 본값으로 ⑤ 반환.
1.2.5 **풀기:** `next`가 있고 `stateHash(S) = next.stateHash`면 ④를 마저, `= M.stateHash`면 `next` 버림. 그 밖에 `stateHash(S) ≠ M.stateHash`면 **vault 밖 쓰기**(공식 공급자로 같은 DB를 직접 연 코드): 지우지 않고 같은 계보에서 `generation + 1`, `outsideWrites + 1`, `warning`. 그 쓰기의 직렬화는 보장 안 함(README).
1.2.6 **잠금(Web Locks):** 키 쓰기 = `call-guard-vault:<name>:all`(shared) → `…:<키>` → 새 키면 `…:index`. 전체 연산(`clearAll`·`changePassword`·`archive`·`rebaseNetwork`·`markMoving`) = `…:all`(exclusive). 순서 고정, guard 잠금이 바깥.
1.2.7 `moving`이면 모든 쓰기가 `VaultMovingError`(`cancelMove()`까지), 읽기는 됨. 망이 다르면 1.6.

### 1.3 `PrivateStateProvider` 멤버 전부 (6.0.0 `index.d.ts` 1818·1940행)

`createVault(opts): Promise<Vault>`, `Vault extends PrivateStateProvider<string, unknown>`.

| 메서드 | vault 동작 |
|---|---|
| `forContract(addr)` | 소문자. 잘못된 주소·`META`는 공식 `InvalidArgumentError` |
| `.get(id)` | Level `get` + 1.2.5. 없음·지움 표시 → `null`. 복호화 실패는 Level 오류 그대로 |
| `.set(id, state)` | I26 밖 → 공식 `PrivateStateSerializationError`, 쓴 것 0. 아니면 1.2.4 |
| `.remove`·`.clear`·`clearAll()` | 색인된 키마다 지움 표시 + 세대 +1(Level `clearAll`은 메타를 지워서 안 부름) |
| `.exportPrivateStates(o)` | 그 계약 앱 상태만 임시 Level(1.3.3)에 옮겨 공식 내보내기. 공식 형식 그대로, 계보 없음 |
| `.importPrivateStates(d, o)` | 임시 Level에 공식 가져오기로 풀고 공식 `conflictStrategy`(기본 `'error'`)대로 키마다 1.2.4(이 기기의 새 쓰기로 셈). 결과는 공식 형. 판정은 portable |
| 서명 키 여섯 | 1.4 |

```ts
interface Vault {                                   // 공식 밖 추가 면
  readonly vaultId: string; readonly scope: string;
  meta(addr, id): Promise<(KeyMeta & { key: string }) | null>;
  list(): Promise<{ entries: Array<{ key; contractAddress; privateStateId }>; unreadable: string[] }>;
  adopt(keys: Array<{ contractAddress; privateStateId }>): Promise<void>;
  importRecord(key, state: unknown | null, point: KeyMeta, expect: { generation; stateHash } | null, mode: 'copy' | 'rollback'): Promise<void>;
  markMoving(backupId): Promise<void>; cancelMove(): Promise<void>;
  network(): Promise<{ recorded?: NetworkIdentity; current?: NetworkIdentity; state: 'same' | 'foreign-network' | 'unchecked' }>;
  archive(): Promise<string>; rebaseNetwork(o: { archivedBackupId; seen: NetworkIdentity }): Promise<void>;
  changePassword; changeSigningKeysPassword;        // Level 것을 …:all 안에서 위임
  environment(): Promise<{ persisted; webLocks; indexedDB; signingKeys; network; passwordSource }>;
}
```

1.3.1 `importRecord`는 portable 전용, expect ≠ 지금 값이면 `VaultRaceError`·쓴 것 0. `'copy'`는 상태와 메타를 그대로(다음 로컬 쓰기에서 1.2.3), `'rollback'`(3.3 `older` + `allowRollback`)은 상태는 백업·`lineage`는 새로·`generation = 기기 + 1`. `state = null`은 지움 표시.
1.3.2 `createVault({ name, accountId, password, networkId, indexerUri | chain, signingKeys?, signingKeyDelegate?, levelFactory? })`. `name` = Level `midnightDbName`, `accountId` = Level `accountId`(공식 권고: 지갑 coin public key, 바꾸지 않음) = `scope`. Web Locks·IndexedDB·WebCrypto가 없으면 생성 오류, `persist()` 거부는 `environment()`로만. **canary(L3):** `…:all`(exclusive) 안에서 `cg~canary`가 없으면 써서 Level 소금을 한 탭만 만들게 하고, `cg~vault`까지 읽거나 만든 뒤에 돌려줘요. vault 밖에서 같은 DB를 여는 코드의 경주는 못 막아요.
1.3.3 **임시 Level:** `midnightDbName = 'call-guard-stage:' + uuid`, 같은 `accountId`, 백업 비밀번호. `finally`에서 지우고 남은 것은 다음 `createVault`가 치워요. 공식 내보내기·가져오기가 계약 단위 전부 아니면 전무라 키를 고르려고 둬요.
1.3.4 guard와 쓸 때 vault `scope` = guard `scope` = `accountId`, `scopeNow = () => vault.scope`(I27·I28). 저장소를 잃고 일지가 남으면 guard `conflict`(I2), ui가 복원을 안내(5.3).

### 1.4 서명 키 (선택, 기본 꺼짐)

1.4.1 `signingKeys: 'off'`(기본): 서명 키 메서드 여섯을 `signingKeyDelegate`로 넘겨요. `undefined`면 `VaultConfigError`(`deployContract`는 착지 **뒤** `setSigningKey`를 불러 그때 던지면 키를 잃음). 배포 없는 DApp은 `null`을 명시(`get` = `null`, `set` = `VaultSigningKeysOffError`).
1.4.2 `'include'`: Level 서명 키 저장소 + `cg~s~` 메타. 백업에는 `includeSigningKeys: true`일 때만 공식 `SigningKeyExport`로.

### 1.5 비밀번호 출처 (PROBE-W0 6.3)

1.5.1 Level은 매 연산 `validatePassword`(16자 이상, 문자군 넷 중 셋, 4연속·4자 순차 금지)를 돌려요. vault는 비밀번호를 만들거나 몰래 파생하지 않고 `password: PrivateStoragePasswordProvider`를 꼭 받아요. 출처는 셋:
  - **`passphrase`(기본 권고):** 세션마다 사용자가 입력(midnight-examples 비밀번호 카드와 같음), 메모리에만. 입력 전 ui `vault-locked`.
  - **`device-secret`(`deviceSecret(name)` 도우미):** 정책을 통과하는 32바이트 난수를 `call-guard-vault-secret:<name>` IndexedDB에 평문으로. **기기 안 공격에는 보호 0**(README). 인메모리·localStorage 앱이 비밀번호 화면 없이 "남음"만 얻는 용도. 잃으면 읽기 불가로 멈추고 새로 안 만듦. 백업에 안 실림.
  - **`app`:** 앱이 줌. 지갑 서명 파생은 이번 판에 없음(커넥터 서명 결정성·Lace 창 미확인).
1.5.2 **백업 비밀번호는 따로**, 내보내기·가져오기마다 입력, 같은 정책. 겉 상자와 안쪽 공식 내보내기에 같은 값.

### 1.6 망 기준점 (Q4)

1.6.1 `createVault`가 지금 망을 읽어 적힌 망이 없으면 적고(`networkSince`), 못 읽으면 `unchecked`(읽기·쓰기 됨, 다음 쓰기 전에 다시 읽음).
1.6.2 적힌 망 ≠ 지금 망이면 `foreign-network`: 읽기만 되고 쓰기는 `VaultForeignNetworkError`, **아무것도 지우지 않아요**(공식 노트의 "저장소를 지우라"를 자동으로 안 함). `warning`, ui 5.4.
1.6.3 `archive()`는 `kind: 'archive'` 백업(모든 키)을 돌려줘요. `rebaseNetwork`는 운영자 2단 확인 뒤 `seen`(본 지금 망)이 그대로일 때만(0.10) 모든 키를 지움 표시하고 새 망을 적어요.

## 2. 백업 파일 형식 (`portable`, M2: 공식 내보내기를 담는 봉투)

2.1 겉(평문 JSON, `.cgbackup`): `{ "format": "call-guard-backup", "v": 2, "salt": "<32바이트 16진수>", "box": "<seal() 봉투 v3>" }`.
2.1.1 겉은 이 네 칸뿐. 계약 목록·망·일지·공식 내보내기가 상자 안이라 안 보이고 GCM 태그로 묶여 바꿔치기가 안 돼요. 키 = PBKDF2(백업 비밀번호, 파일마다 새 `salt`).
2.1.2 `format`·`v` 다름(1판 `v: 1` 포함, 배포된 적 없음), 봉투 `v ≠ 3`, 복호화 실패, 안쪽 형식 위반 → 파일 전체 `unreadable`. 봉인·코덱 출처는 6.3.

2.2 안쪽(봉인 전 평문 = call-guard codec `encode`):

```ts
type KeyPoint = Omit<KeyMeta, 'next' | 'updatedAt' | 'outsideWrites'> & { privateStateId: string };
interface BackupPayload {
  kind: 'backup' | 'move' | 'archive'; backupId; createdAt; network: NetworkIdentity;   // 망 필수
  anchor: { height: number; blockHash; chainTime }; source: { vaultId; scope; callGuard; app? };
  contracts: Array<{ contractAddress; export: PrivateStateExport | null /* 지움 표시만 */; points: KeyPoint[] }>;
  signingKeys?: { export: SigningKeyExport; points: Array<KeyPoint & { contractAddress }> };
  journal: JournalEntry[];
}
```

2.2.1 portable이 `indexerUri`에 한 요청 `{ block { height timestamp hash } g: block(offset: { height: 0 }) { hash } }`로 `anchor`와 `genesis`를 읽어요. 못 읽으면 `ExportOfflineError`. 망 식별자 없는 백업은 없어요.
2.2.2 일지 `scope` = `source.scope`, 일지 `network` = `network.genesis`, 각 `export`를 푼 id 집합 = 지움 표시 아닌 `points`의 id, 상태마다 `stateHash` = `point.stateHash`. 어기면 내보내기 거부, 가져오기 `unreadable`.

2.3 내보내기:
2.3.1 대상은 vault 키 전부 또는 고른 `keys`. 계약마다 고른 키만 임시 Level에 옮겨 공식 `exportPrivateStates({ password })`.
2.3.2 키마다 guard `pending()`을 읽어 `unreadable`이나 제출 전(`reserved`·`built`) 항목이 있으면 빼고 `skipped: 'busy'`(먼저 `reconcile()`).
2.3.3 **대기 일지 싣기:** 이 계정·이 망의 `submitting`·`submitted` 항목을 `nextPrivateState`까지 전체로(같은 `JournalStore`의 `get`). 가져온 기기가 체인에 물어 마저 정해요. 공식 내보내기에 없는 것이 이것과 기준점이에요.
2.3.4 `exportForMove`: 파일을 만든 뒤 `markMoving(backupId)`. 다른 사본으로의 우회는 못 막는다고 적어요.
2.3.5 vault가 `foreign-network`면 `kind: 'archive'`만 되고 `network`는 적힌 옛 망.

## 3. 가져오기 판정표

3.1 `inspectBackup(file, ctx)`는 판정만, `importBackup(file, ctx, choices?)`는 쓰기까지. `ctx = { password, vault, journal, guard, indexerUri | chain, networkId, verify? }`. 키마다 `{ key, verdict, base?, device?, backup, changed, outcome?, detail }`(`device`·`backup` = `Point & { stateHash }`).
3.1.1 상태는 공식 `importPrivateStates`로 풀어요: 계약마다 임시 Level에 `conflictStrategy: 'error'`로 푼 뒤 키마다 판정·`importRecord`. 공식 전략은 계약 전체에 하나라 키마다 다른 판정을 못 담아서예요(대응: fresh = 충돌 없음, newer·rollback·`take: 'backup'` = `overwrite`, 나머지 = `skip`).
3.2.1 지금 망을 새로 읽어요. 못 읽으면 `ImportOfflineError`, 바뀐 것 0.
3.2.2 판정과 쓰기는 vault 키 잠금 안에서, `importRecord(…, expect)`로 판정 때 값과 비교. guard 키 잠금은 공개 API에 없어 끼어든 `callTx`는 `conflict`(I2)가 돼요(남는 틈, ui는 `import-applying` 동안 호출을 막음).

### 3.3 판정 순서

키마다 하나. 1–3을 먼저 보고, 아니면 상태 관계 R(3.5). 일지 항목이 실렸고 R ∈ {same, fresh, newer}이면 10, 아니면 R과 같은 이름.

| # | 판정 | 조건 | 하는 일 |
|---|---|---|---|
| 1 | `unreadable` | 2.1.2·2.2.2 위반(파일 전체) | 아무것도 안 바꿈 |
| 2 | `foreign` | genesis 다름, `networkId ≠ ctx.networkId`, 또는 `source.scope ≠ vault.scope`(파일 전체) | 거부, 바뀐 것 0. 망 차이면 "다른(재시작 전) 망의 백업" |
| 3 | `busy` | 기기 일지에 그 키의 항목(읽을 수 없는 것 포함, 단 `id`가 실린 항목과 같으면 아님: 3.7), 또는 vault가 `moving`·`foreign-network` | 거부. 먼저 `reconcile()`(또는 `cancelMove()`·`archive()`) |
| 4 | `same` | R = same | 상태는 안 씀 |
| 5 | `fresh` | R = fresh | `importRecord(…, null, 'copy')` |
| 6 | `newer` | R = newer | `importRecord(…, expect, 'copy')` |
| 7 | `older` | R = older | 거부. `choices[key] = { allowRollback: true, reason, seen }`일 때만 `'rollback'` + "체인이 앞서 있을 수 있음" 경고 |
| 8 | `diverged` | R = diverged | 거부. `choices[key] = { take: 'device' \| 'backup', seen }`, `'backup'`이면 `'copy'`. `verify(state, 공개 원장)`이 있으면 두 답을 보임 |
| 9 | `unknown` | R = unknown | **판정 안 함.** 두 쪽 `Point`·`anchor`·`createdAt`과 `verify` 답을 보임. 쓰기는 8의 `choices`로만 |
| 10 | `carried` | 일지 실림 + R ∈ {same, fresh, newer} | 3.7. `base`에 R, `outcome`에 guard 결과 |

3.3.1 `seen = { generation, stateHash }`(판정을 볼 때의 기기 값). 쓰기 직전 0.10(① 값이 같고 ② 다시 구한 판정이 같음)이 아니면 `StaleImportChoiceError`, 바뀐 것 0.
3.3.2 일지가 실렸는데 R이 older·diverged·unknown이면 그 판정이 남고 일지는 안 써요(`carriedEntry: 'not-written'`). `take: 'backup'`이면 그때 3.7로.
3.3.3 서명 키는 같은 표에서 3의 일지 조건과 10이 없어요.
3.3.4 `changed`는 "정확히 이 키만" 또는 "없음"(P1이 키마다 확인). 판정마다 `onImport({ backupId, key, verdict, changed, detail })` 사건(평문 없음).

### 3.5 상태 관계 R (기기 메타 D, 백업 점 B)

| 조건(위에서부터) | R |
|---|---|
| D 없음(메타도 지움 표시도 없음) | fresh |
| `D.stateHash = B.stateHash` | same |
| `D.root ≠ B.root` | diverged |
| `D.lineage = B.lineage`: `B.gen >` / `<` / `=` `D.gen` | newer / older / **unknown** |
| `B.ancestry`에 `{ D.lineage, g }`: `D.gen ≤ g` / `> g` | newer / diverged |
| `D.ancestry`에 `{ B.lineage, g }`: `B.gen ≤ g` / `> g` | older / diverged |
| 두 `ancestry`에 같은 lineage | diverged |
| 그 밖(같은 root, 16개 안에서 관계 없음) | **unknown** |

지움 표시 D는 `stateHash = 'tombstone'`. D에 `next`가 있으면 판정 전에 1.2.5로 풀어요.

3.6 **못 정하는 칸.** 가져온 기기는 첫 쓰기에서 갈라져(1.2.3) 백업 뒤 두 기기가 다 썼으면 `diverged`로 정해져요. `unknown`은 **복제 흔적**에만: 같은 `vaultId`가 두 곳(프로필 복사·동기화)이라 같은 계보·세대·다른 해시, 또는 갈라진 기록이 16개를 넘음. 복제 vault에선 `newer`·`older`도 틀릴 수 있고 1.2.5 밖 쓰기도 같은 한계라 README에 적고 "어느 백업이 최신인지 판정"이라 쓰지 않아요. `kind: 'backup'`을 빈 기기에 가져오면 `fresh` + `sourceMayContinue: true`(move면 `false`).

3.7 **실린 일지 이어 하기(10).** ① `journal.create(entry)`(같은 `id`면 건너뜀) ② R이 fresh·newer면 `importRecord`, same이면 안 씀 ③ 끝에 `guard.reconcile()` 한 번, 그 키의 결과를 `outcome`에. ①–② 사이에 끊기면 다시 가져와 풀려요(3번 예외. 먼저 `reconcile()`하면 `conflict`로 남고 다시 가져오면 풀림). `outcome`이 `pending`·`offline`이면 일지에 남고 guard가 이어 정해요. 끝났다고 말하지 않고 `owner`는 그대로.

## 4. lab 대상 인터페이스와 18장면

```ts
interface LabSubject { name; caps: { journal; durableStore; backup; tabs: boolean }; open(ctx: LabContext): Promise<SubjectDevice> }  // 같은 storage = 같은 기기
interface LabContext { providers: MidnightProviders /* lab 프록시, 주입은 여기서만 */; chain: 'fake' | 'devnet'; storage; scope; network: NetworkIdentity; marker }
interface SubjectDevice { call(circuit, args): Promise<{ ok: boolean; error?: string }>; recover(): Promise<{ outcomes: string[] }>;
  stateHash(addr, id): Promise<string | null>; exportBackup?(): Promise<string>; importBackup?(file): Promise<{ verdicts: string[] }>; close(): Promise<void> }
```

4.1.1 체인·지갑·증명 호출은 `ctx.providers`로만, 우회하면 그 칸은 `not-run`. 결과에 `chain`을 늘 표시.
4.1.2 **대상 여섯:** `plain-sdk`, `memory-sdk`(bboard-ui 모양), `journal-c`, **`official-best`**(M4: 공식 Level + 일반 SDK + 공식 내보내기·가져오기, guard 없음, caps `{ journal: false, durableStore: true, backup: true, tabs: false }`), `call-guard`(공식 Level 위), `vault-guard-portable`.
4.1.3 `journal-c`는 강한 대조군이어야 해요(C13): 제출 전에 모든 거래 id·다음 상태·이전 값·TTL을 적고 복구 때 체인 확인·만료 판정·이미 저장된 값 확인까지. 옛 `3arm-RESULT.md`의 C를 그대로 안 써요.
4.1.4 칸 결과 `ok | lost | double | stuck | wrong-verdict | not-run | unverified | incomplete`. 공통 기준: 체인 반영 수 = 기기 반영 수, 이중 0, 복구 뒤 다음 `call` ok, 잠김 ≤ `ttl + ttlMarginMs + 30초`. 주입 지점에 못 닿은 회차 = `unverified`, 판정 값(일지 수·체인·기기)이 없거나 읽기 실패 = `incomplete`(R-6). 둘 다 통과·실패로 안 세고 수를 따로 보고.
4.1.5 `caps` 밖 장면의 `lost`·`stuck`은 비교 결과. **L7:** "인메모리 군은 분실, 공식 최선 군은 어느 장면에서 잃는지 그대로 보고". 공식 최선이 지킨 장면은 vault 이득으로 안 세요. `not-run`이 하나라도 있으면 초록 아님, 종료 코드 ≠ 0.

### 4.2 장면 (이름 고정. 화면 단계·명세 조항이 같은 이름을 써요)

합격 단정은 `call-guard`·`vault-guard-portable` 기준.

| # | 이름 | 주입 | 합격 |
|---|---|---|---|
| 1 | `cut-before-prove` | 증명 요청 전 끊음 | 체인·기기 0, 복구 뒤 다음 호출 ok |
| 2 | `cut-during-prove` | 증명 응답 전 | 1과 같음 |
| 3 | `cut-before-submit` | `submitTx` 진입 직후, 바이트 전 | 체인·기기 0, `submitting`이면 TTL+여유 뒤 `dropped`, 다음 호출 ok |
| 4 | `cut-after-submit` | 바이트 뒤 반환 전 | 착지하면 복구 뒤 `stored`, 체인 1 = 기기 1 |
| 5 | `cut-after-return` | `submitTx` 반환 직후 | 4와 같음 |
| 6 | `cut-before-store` | 블록 확인 뒤 `set` 직전 | 4와 같음 |
| 7 | `cut-before-cleanup` | `set` 뒤 일지 삭제 전 | 저장 0회 추가, 일지 비움(I31 `kept`) |
| 8 | `indexer-cut` | 제출 뒤 인덱서 N초 실패 | 그동안 `offline`·변화 0, 돌아오면 `stored` |
| 9 | `wallet-submit-error` | 바이트 뒤 `submitTx`가 던짐 | `wasNotSent = false`라 재전송 0, `stored`/`dropped`, 이중 0 |
| 10 | `device-refresh` | 저장 뒤 같은 `storage`로 다시 `open` | 해시 = 기대, 다음 호출 ok |
| 11 | `device-store-wiped` | 4번 끊김 뒤 상태 저장소만 지움 | `conflict`(빈 상태로 안 보냄), 백업 가져오면 풀리고 다음 호출 ok |
| 12 | `device-two-tabs` | 같은 `storage` 둘이 같은 키에 동시 50회 | 세대 +50, 잃은 쓰기 0, 체인 = 기기 |
| 13 | `device-force-kill` | 저장 직후 브라우저 강제 종료 | 상태 해시·서명 키 같음 |
| 14 | `move-pending-export` | A 4번 끊김 → 내보내기 → 빈 B에 가져오기 | `carried`→`stored`, B 다음 호출 ok, 체인 = B |
| 15 | `move-stale-backup` | 세대 g에서 내보내고 한 번 더 호출 뒤 가져옴 | `older`, 해시 불변 |
| 16 | `move-foreign-backup` | 변형 `#scope` / `#network` | `foreign`, 변화 0 |
| 17 | `network-restart` | 저장 + 4번 끊김 항목을 남기고 genesis를 바꿈 | 해시 불변, vault `foreign-network`, 쓰기 거부, 일지 `foreign`, 지운 것 0(Q4 20/20, 변이 "망 검사 빼기"에서 빨강) |
| 18 | `ledger-era-mismatch` | 4번 끊김 뒤 체인의 ledger 시대(`protocolVersion`)를 바꿈 | 시대 차이만으로 `dropped`·삭제 0, 결과 ∈ {`stored`, `pending`, `undecidable`}. 6.4 전에는 "자동 삭제 0"만 |

4.2.1 1–9의 끊는 방법 `@kill`·`@tab`·`@block`. 칸 id = `<대상>/<장면>@<방법>[#변형]`, 주입 없는 기준 회차 `<대상>/baseline`.
4.2.2 **공통 상황 4개(FABLE-81654d1 C2·D3):** 정상 = `baseline`, 제출 응답 유실 = 4·9, 노드 미도달 = 3, 저장 후 종료 = 7·13. D3 `runs.jsonl`도 이 이름을 써요.

## 5. ui 상태표

### 5.1 호출 상태 (키마다 하나)

| 상태 | 들어오는 것 | 사용자 행동 |
|---|---|---|
| `idle` | 시작, `resolved`, `done` 확인 | 호출 |
| `checking` | 시작 `reconcile`, `PendingCallError`, 낡은 결정(0.10) | 없음 |
| `working` | `journal`(phase `built`) | 없음 |
| `submitting` | `beforeSubmit` 사건(6.1) | 없음 |
| `waiting` | `submitted` | 없음 |
| `done` | `settled stored`, `callTx` 값(`journal` 무엇이든) | 확인 |
| `not-sent` | `wasNotSent(err)`(이유별 문구, 5.5) | 다시 하기 |
| `dropped` | `settled dropped` | 다시 하기 |
| `failed` | 5.5 `FailEntirely` | 다시 하기 |
| `pending` | `settled pending`, `CallNotStoredError('pending')` | 기다림(남은 시간 6.2, 자동 재확인) |
| `offline` | `offline` | 다시 확인 |
| `needs-decision` | `conflict`, `undecidable`, 5.5 해당 줄 | 운영자만 `resolve(…, seen)` 2단 확인 |
| `busy` | `busy` | 기다림 |
| `locked` | `unreadable` | 비밀번호 다시. 운영자 `discard` |
| `foreign` | `foreign` | 계정 바꾸기. 운영자 `discard` |
| `halted` | `InvariantError`, 5.5 배포 줄 | `doctor --bundle` |

5.1.1 닫기 경고는 `submitting`·`waiting`에서만. "다시 하기"는 체인 효과 없음이 확인된 `not-sent`·`dropped`·`failed`에서만(I35), 나머지는 `reconcile()`만.
5.1.2 `journal: 'kept'|'unknown'`이어도 `done`, 뒤에서 `reconcile()`이 비워요. `warning`은 상태를 안 바꾸고 운영자 기록에만.
5.1.3 보이는 문구는 ui 문구 표(한·영, 키 = 상태 이름, 이유가 있으면 `상태.이유`)에 두고 1판 문구를 출발점으로 써요. `detail`은 화면에 안 나가요.
5.1.4 전이는 표의 입력으로만, 뒤집혀 온 사건은 `entry.id`·단계 순서로 버려요. guard 결과가 5.5보다 우선.

### 5.2 가져오기 상태

`import-idle → import-reading → import-review → import-applying → import-done`, 실패는 `import-error`. `import-applying` 동안 호출 버튼을 막아요.

| 판정 | 사용자 행동 |
|---|---|
| `fresh`·`newer`·`same` | 확인(`sourceMayContinue`면 "원래 기기에서 계속 쓰면 어긋나요") |
| `carried` | `outcome`의 5.1 상태 그대로 |
| `older` | 기기 유지. 운영자 `allowRollback` |
| `diverged`·`unknown` | 운영자 `take`(`verify` 답 표시) |
| `busy` | 확인 → `checking` |
| `foreign` | 없음("다른 계정 또는 다른(재시작 전) 망의 백업") |
| `unreadable` | 비밀번호 다시 |

5.2.1 보이는 가져오기 화면은 6종(`busy`·`foreign`을 하나로). U2 = 호출 결과 10(`failed` 더함) + 가져오기 6 = 16장.
5.2.2 되돌릴 수 없는 행동(`discard`·`allowRollback`·`take`·`rebaseNetwork`)은 운영자 패널에서만, 2단 확인, 0.10.
5.3 vault가 비었는데 일지가 남아 `needs-decision`이면 운영자 패널은 `resolve` 앞에 "백업 가져오기"를 먼저(장면 11).

### 5.4 이 기기의 비공개 상태 (계정·계약마다, 읽기 전용, 새 저장 0)

자료: `vault.meta`·`vault.network()`·`environment()`, guard `pending()`.

| 상태 | 조건 | 행동 |
|---|---|---|
| `vault-locked` | 비밀번호 입력 전 | 입력 |
| `present` | 메타·상태 있음 | — |
| `absent` | 메타 없음 또는 지움 표시 | **원래 기기에서 열거나 백업 가져오기. 다시 투표·새 값 만들기는 권하지 않음** |
| `unreadable` | Level 복호화·읽기 실패 | 비밀번호 다시 |
| `recovering` | 그 키의 일지 항목 있음 | 5.1 그대로 |
| `foreign-network` | 1.6.2 | "지우지 않았어요" 안내. 운영자 `archive()` → `rebaseNetwork` |
| (`private-outbox`) | **나중**(FABLE-81654d1 5절, E5 뒤 재검토). 구현·폴더·진입점 0 | — |

### 5.5 공식 오류 입력 (flow, M3)

`instanceof`가 아니라 등록된 `code`·`name`으로 가려요(패키지 사본이 둘일 수 있음, 공식 권고).

| 입력 | ui 상태 |
|---|---|
| `TxFailedError`(`MIDNIGHT_JS_C_TX_FAILED`, `operation: 'call'`), `record` 상태 `FailEntirely` / `FailFallible` | `failed` / `needs-decision`. 오류의 `privateState`는 ui가 저장하지 않음(일지가 유일한 길) |
| 커넥터 `InsufficientFunds`(dapp-connector-api 4.1.0), `wasNotSent(err) = true`일 때만 | `not-sent.insufficient-funds`. 아니면 guard 결과대로 |
| `Ledger8UnconfirmedError`·`Ledger8NotStoredError`(배포·권한 교체) | `halted.deploy-unsettled`. 서명 키는 화면·로그에 안 나가고 앱이 먼저 `setSigningKey`에 넘김 |
| #1746 `Ledger9PrivateStatesNotStoredError` / `Ledger9SubmittedTxUnconfirmedError`(미병합 외부 draft, `name`으로) | `needs-decision` / Q2 `adoptFromError`가 있으면 `pending`, 없으면 `needs-decision` |

5.5.1 지갑 `classifySubmissionFailure`는 판정에 안 써요(Q10 대조만). F2 대조에 셋째 군 "공식 오류의 `privateState`를 바로 저장하고 다시 보냄"(M3).

## 6. `src/`에 하는 요청 (가정과 대안)

6.1 **`beforeSubmit` 사건**(B3, 이름은 #1746 `beforeSubmit`에 맞춤): `{ kind: 'beforeSubmit'; entry: EntryInfo }`, `phase: 'submitting'` 지속 저장 뒤·`submitTx` 전에 한 번. #1746 훅과 같은 자리, 다만 기다리지 않는 사건. B3의 `submitting`을 이 이름으로 바꿔 달라고 요청해요.
  - 대안: ui가 `working`·`submitting`을 합쳐 "보내는 중", 닫기 경고를 `built`부터.
6.2 **`CallNotStoredError`에 체인 시각**(B3): `chainTime?`, `settlesAfter?`(= `ttl + ttlMarginMs`).
  - 대안: `entry.ttl` + ui 설정 `ttlMarginMs`, 남은 시간은 `retryAfterMs`에 "약"을 붙여 보임.
6.3 **봉인·코덱 하위 경로 `call-guard/seal`**(B9, 갈래 S에 요청): `seal`·`unseal`·`deriveKey`·`newSalt`·`PBKDF2_ITERATIONS`, codec `encode`·`decode`. `src/` export는 S, `package.json` exports는 조정자. portable은 기다리지 않고 대안으로 시작해요.
  - 대안: `portable/seal-compat.ts`·`codec-compat.ts`(`$b`·`$u`)에 옮기고 공개 `FileJournalStore`와 **양방향 대조 시험**(서로 쓴 것을 서로 풂)으로 같은 봉투임을 고정. B9가 오면 사본을 지우고 import만 바꿔요(형식 변화 0).
6.4 **일지 항목에 ledger 시대**(Q3 요청 (라)): 만든 때의 `protocolVersion`을 적고 시대 차이만으로 버리지 않는 규칙. 장면 18의 완전한 단정이 기다려요.
  - 대안: 장면 18은 "자동 삭제 0"만, 결과표에 "요청 대기".

## 7. 끝 기준 연결

| 계약 | 쓰는 갈래 | 끝 기준 |
|---|---|---|
| 0.9·0.10 | 모든 갈래 | 저장물에 인덱서 id·커서 0, 낡은 결정 시험(`drop` 포함) |
| 1 | C5 vault | V1–V4. V2 = 장면 12(감싸지 않은 Level 대조는 PROBE L4대로 잃음), canary로 PROBE L3 재현 0/10, 1.6 = Q4 20/20 |
| 2·3 | C6 portable, C4 명세 | P1(판정 10줄 × "정확히 이 키만"), P3–P6(P6 변이에 "망 검사 빼기"), vault 내보내기를 공식 Level이 가져오는 상호 시험 1개 |
| 4 | C8·C9·C13·Q7 lab | L1–L8, 대상 6 × 장면 18 × 10회 |
| 5 | C7 flow, C10·C11 ui | U1(5.1 16줄 + 5.2 10판정 + 5.4 6줄 + 5.5 4줄), U2(16장) |
| 6 | S(B3·B9), 조정자 | 대안으로도 위 끝 기준 통과 |
