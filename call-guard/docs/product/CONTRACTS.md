# 확장 묶음 계약 (CONTRACTS, MASTER-PLAN C2)

작성: P1(Opus) 2026-12-21, 기준 커밋 `b4bc291`. 근거: FINAL-PLAN(묶음 ①–⑥, W1), MASTER-PLAN 0·C·D-3·6절, call-guard 공개 API·`seal.ts`·`indexer.ts`, JOURNAL-FORMAT, INVARIANTS I1–I27, FABLE-8229cb2 3절(I30–I35), MIDNIGHT-CHANGES, `midnight-js-types@6.0.0`.
상태: **초안, Fable 1회 검토 대기.** C1(PROBE-W0) 결과로 한 번 고쳐요. 코드와 다르면 갈래는 고치지 말고 조정자에게 보고해요.

## 0. 공통 규칙

0.1 새 코드는 `vault/`·`portable/`·`lab/`·`ui/`·`flow/`·`support/`에 두고 call-guard는 **공개 진입점**(`call-guard`, 브라우저 진입점)만 import해요. `src/` 변경 0줄(요청은 6절).
0.2 기준 API는 0.1.1(갈래 S): `resolve(key, action, seen)`·`discard(key, { id, … })`, `journal: 'removed'|'kept'|'unknown'`, `wasNotSent(err)`, `scopeNow`, `StaleDecisionError`, `warning` 사건. 합쳐지기 전에는 이 이름의 가짜로 시험하고, 이름이 다르면 어댑터 한 곳만 고쳐요.
0.3 **키(key)** 는 call-guard `keyOf(contractAddress.toLowerCase(), privateStateId, scope)`. 일지·vault·백업·lab·ui가 같은 키를 써요. 주소는 늘 소문자(midnight-js 6 `forContract`가 소문자로 비교). guard는 받은 주소 그대로 키를 만드니 `callTx`에도 소문자 주소를 넘겨요(어기면 일지 키와 vault 키가 달라 3.3 `busy` 검사가 빗나감).
0.4 상태 해시는 `stateHash(x)`, 값 범위는 I26(`assertJournalable`). 범위 밖은 쓰기 전에 거부.
0.5 **망 식별자** `NetworkIdentity = { networkId: string; genesis: string }`.
  - `networkId`: DApp이 midnight-js에 주는 `MidnightConfig.networkId`(midnight-js-utils 6, 예 `'preview'`·`'preprod'`·`'mainnet'`·`'undeployed'`). 옵션으로 받아요. 재시작은 못 가려요.
  - `genesis`: 인덱서 v4 `block(offset: { height: 0 }) { hash }`(소문자 16진수, `0x` 뗌) = call-guard `ChainReader.genesis()` = 일지 `network` 필드. **판정의 기준.** Preview 11/7 재시작은 `networkId`는 그대로, `genesis`만 바뀌어요.
  - 하나라도 다르면 다른 망. 인덱서 `identifierVersion`(PR #1895, 미병합)은 안 써요. 매번 새로 읽고, 못 읽으면 판정하지 않아요(3.2.1).
0.6 **암호화**는 일지 봉투 v3 그대로(PBKDF2-SHA256 600,000회, 32바이트 소금, AES-256-GCM, JOURNAL-FORMAT 5절), 비밀번호 12자 이상. 새 암호·새 매개변수 금지. `seal`은 공개 진입점에 없어요(6.3).
0.7 비공개 상태·서명 키·비밀번호는 사건·오류·로그·보고서·`doctor` 묶음에 나가지 않아요(I25 규칙, V3·P5·L6 시험).
0.8 판정에 쓰는 시간은 체인 시간뿐, 기기 시계는 표시용.

## 1. vault 레코드와 `PrivateStateProvider` 면

### 1.1 저장 배치 (IndexedDB, 이름 `call-guard-vault:<name>`)

| 객체 저장소 | 키 | 값 |
|---|---|---|
| `meta` | `'salt'` | 32바이트 소금 16진수. `add()`로 한 번만 |
| `meta` | `'vault'` | 봉투(평문: `{ vaultId: uuid, format: 1, scope?, moving?: { backupId, at } }`) |
| `states` | 키(0.3) | 봉투(평문: `VaultRecord`) |
| `keys` | `'sk:' + contractAddress` | 봉투(평문: `SigningKeyRecord`). `signingKeys: 'include'`일 때만 |

1.1.1 키는 해시, 레코드는 전부 봉투 안. `vaultId`는 처음 만들 때 한 번 뽑아요(프로필 통째 복사의 위험은 3.6).

### 1.2 레코드 모양

```ts
type Point = { lineage: string; generation: number };   // lineage = `${vaultId}.${uuid}`
interface VaultRecord {
  v: 1;
  contractAddress: string;      // 소문자
  privateStateId: string;
  scope?: string;
  root: string;                 // 처음 lineage, 갈라져도 유지
  lineage: string;              // 지금 계보(앞부분 = 만든 vaultId)
  generation: number;           // 1부터, 쓸 때마다 +1
  ancestry: Point[];            // 갈라진 지점, 최근부터 최대 16
  stateHash: string;            // 지움 표시면 'tombstone'
  state?: unknown;              // I26 값
  tombstone?: true;
  updatedAt: string;            // 표시용
}
interface SigningKeyRecord { v: 1; contractAddress: string; signingKey: string; root: string; lineage: string; generation: number; ancestry: Point[] }
```

1.2.1 **세대:** `set`·`remove`·`clear`는 그 키의 `generation`을 정확히 1 올려요. 지운 키는 지움 표시로 남아 세대가 이어져요(낡은 백업이 `fresh`로 안 보이게).
1.2.2 **계보 만들기:** 레코드도 지움 표시도 없는 키에 처음 쓰면 `lineage = root = vaultId.uuid`, `generation = 1`, `ancestry = []`.
1.2.3 **계보 가르기:** 레코드의 `lineage`가 자기 `vaultId`로 시작하지 않으면(가져온 레코드에 처음 쓸 때) `ancestry = [{옛 lineage, 옛 generation}, …옛 ancestry].slice(0, 16)`, `lineage = vaultId.새uuid`, `generation = 옛 + 1`, `root` 유지. 그래서 한 계보에는 한 vault만 써요(3.5의 바탕).
1.2.4 **쓰기:** Web Lock `call-guard-vault:<name>:<키>` 안에서 ① 읽기 ② 계산·봉인 ③ `durability: 'strict'` 트랜잭션 하나에서 `generation`이 ①과 같을 때만 쓰기. 다르면 `VaultRaceError`, 쓴 것 0. 커밋 뒤에 돌아와요.
1.2.5 `moving`이면 모든 쓰기가 `VaultMovingError`(`cancelMove()`까지), 읽기는 됨.

### 1.3 midnight-js 6.0.x `PrivateStateProvider` 구현 (`midnight-js-types@6.0.0` `index.d.ts` 1940행)

`createVault(opts): Promise<Vault>`, `Vault extends PrivateStateProvider<string, unknown>`.

| 메서드 | vault 동작 |
|---|---|
| `forContract(addr)` | `ContractPrivateStates`(`contractAddress` 소문자). 잘못된 주소는 `InvalidArgumentError`(`asContractAddress`) |
| `.get(id)` | 없음·지움 표시 → `null`. 복호화 실패·손상 → `VaultUnreadableError`(`null`로 안 바꿈, 공식 규칙과 같음) |
| `.set(id, state)` | I26 밖 → 공식 `PrivateStateSerializationError`, 레코드가 안 읽힘 → `VaultUnreadableError`, 둘 다 쓴 것 0. 아니면 1.2.4 |
| `.remove(id)` / `.clear()` | 키마다 지움 표시 + 세대 +1(`clear`는 이 계약만) |
| `.exportPrivateStates` / `.importPrivateStates` | `VaultUsePortableError`(공식 형식을 다시 만들면 새 암호 설계가 됨) |
| `clearAll()` | 모든 계약 지움 표시, 서명 키 무관 |
| `setSigningKey` / `getSigningKey` / `removeSigningKey` / `clearSigningKeys` | 1.4 |
| `exportSigningKeys` / `importSigningKeys` | `VaultUsePortableError` |

추가 면(공식 인터페이스 밖, portable·ui·lab용):

```ts
interface Vault {
  readonly vaultId: string; readonly scope?: string;
  meta(addr: string, id: string): Promise<{ key: string; root: string; lineage: string; generation: number; ancestry: Point[]; stateHash: string; tombstone: boolean } | null>;
  list(): Promise<{ entries: Array<{ key: string; contractAddress: string; privateStateId: string }>; unreadable: string[] }>;
  /** portable 전용. expect ≠ 지금 값이면 VaultRaceError, 쓴 것 0 */
  importRecord(rec: VaultRecord, expect: { generation: number; stateHash: string } | null, mode: 'copy' | 'rollback'): Promise<void>;
  markMoving(backupId: string): Promise<void>; cancelMove(): Promise<void>;
  environment(): Promise<{ persisted: boolean | 'unknown'; webLocks: boolean; indexedDB: boolean; signingKeys: 'off' | 'include' }>;
}
```

1.3.1 `importRecord('copy')`는 백업 레코드를 그대로 씀(다음 로컬 쓰기에서 1.2.3으로 갈라짐). `'rollback'`(3.3 `older` + `allowRollback`)은 내용은 백업, `lineage`는 새로, `generation = 기기 + 1`.
1.3.2 `createVault({ name, password, scope?, signingKeys?, signingKeyDelegate? })`: Web Locks·IndexedDB·WebCrypto가 없으면 생성 오류. `storage.persist()` 거부는 `environment()`로만 알림.
1.3.3 guard와 쓸 때 vault `scope` = guard `scope`, `scopeNow = () => vault.scope`(I27·I28). 저장소를 잃고 일지가 남으면 guard가 `conflict`(I2)로 두고 ui가 복원을 안내해요(5.3).

### 1.4 서명 키 (선택, 기본 꺼짐)

1.4.1 `signingKeys: 'off'`(기본): vault에 두지 않고 서명 키 메서드 넷을 `signingKeyDelegate`(DApp이 쓰던 저장소)로 넘겨요.
1.4.2 `'off'`인데 `signingKeyDelegate`가 `undefined`면 `createVault`가 `VaultConfigError`. 이유: `deployContract`는 배포가 착지한 **뒤** `setSigningKey`를 불러요(midnight-js-contracts index.js 6913행). 그때 던지면 키를 잃으니 실패는 생성 때 나야 해요. 배포·유지보수가 없는 DApp은 `signingKeyDelegate: null`을 명시하고, 그때 `get`은 `null`, `set`은 `VaultSigningKeysOffError`.
1.4.3 `'include'`: `keys`에 1.2 규칙으로 봉인. 백업에는 `includeSigningKeys: true`일 때만 실려요.

## 2. 백업 파일 형식 (`portable`)

### 2.1 겉 (평문 JSON, UTF-8, 확장자 `.cgbackup`)

```json
{ "format": "call-guard-backup", "v": 1, "salt": "<32바이트 16진수>", "box": "<seal() 봉투 v3 문자열>" }
```

2.1.1 겉은 이 네 칸뿐. 망·계정·키 목록도 봉투 안이라 비밀번호 없이는 안 보이고, 바꾸면 GCM 태그가 깨져요. 키 = PBKDF2(백업 비밀번호, `salt`), 파일마다 새 소금, 비밀번호는 vault와 따로 받음.
2.1.2 `format`·`v` 다름, 봉투 `v ≠ 3`, 복호화 실패, 안쪽 형식 위반이면 파일 전체가 `unreadable`.

### 2.2 안쪽 (봉인 전 평문 = call-guard codec `encode`)

```ts
interface BackupPayload {
  kind: 'backup' | 'move';      // move: 내보낸 vault는 markMoving
  backupId: string; createdAt: string;
  network: NetworkIdentity;     // 필수
  anchor: { height: number; blockHash: string; chainTime: string };
  source: { vaultId: string; scope?: string; callGuard: string; app?: string };
  records: VaultRecord[];       // 지움 표시 포함
  signingKeys?: SigningKeyRecord[];
  journal: JournalEntry[];      // 2.3.3
}
```

2.2.1 portable이 `indexerUri`에 한 요청으로 `{ block { height timestamp hash } g: block(offset: { height: 0 }) { hash } }`를 보내 `anchor`와 `genesis`를 읽어요(call-guard R1과 같은 쿼리). 못 읽으면 `ExportOfflineError`. 망 식별자 없는 백업은 없어요.
2.2.2 모든 레코드·일지의 `scope` = `source.scope`, 일지 `network` = `network.genesis`. 어기면 내보내기 거부, 가져오기는 `unreadable`.

### 2.3 내보내기 규칙

2.3.1 대상: vault의 키 전부 또는 `keys` 인자로 고른 것.
2.3.2 키마다 guard `pending()`을 읽어요. 그 키에 `unreadable` 항목이나 제출 전(`reserved`·`built`) 항목이 있으면 그 키는 실리지 않고 결과에 `skipped: 'busy'`로 나와요(진행 중인 호출을 반쯤 싣지 않음. 주인이 살았는지는 공개 API로 못 보니 먼저 `reconcile()`).
2.3.3 **대기 일지 싣기:** `phase`가 `submitting`·`submitted`인 이 계정·이 망의 항목은 `nextPrivateState`를 포함한 전체 `JournalEntry`로 실어요. 이것으로 가져온 기기가 체인에 물어 그 호출을 마저 정해요(FINAL-PLAN ③).
2.3.4 항목은 guard와 같은 `JournalStore`의 `get`으로 읽어요.
2.3.5 `exportForMove`: 파일을 만든 뒤 `markMoving(backupId)`. 다른 사본으로 우회하는 것은 못 막는다고 적어요.

## 3. 가져오기 판정표

### 3.1 입력과 결과

`inspectBackup(file, ctx)`는 판정만, `importBackup(file, ctx, choices?)`는 쓰기까지. `ctx = { password, vault, journal, guard, indexerUri | chain, networkId, verify? }`. 키마다 `{ key, verdict, base?, device?, backup, changed, outcome?, detail }`(`device`·`backup` = `Point & { stateHash }`).

### 3.2 전제

3.2.1 지금 망을 새로 읽어요(`chain.genesis()`). 못 읽으면 `ImportOfflineError`, 바뀐 것 0.
3.2.2 키마다 판정과 쓰기는 vault 키 잠금(1.2.4) 안에서 하고, vault 쓰기는 `importRecord(…, expect)`로 판정 때 본 값과 비교해요. guard의 키 잠금은 공개 API에 없어 잡지 못해요. 판정 직후 그 키에 `callTx`가 끼면 그 호출은 저장 해시 ≠ `prevHash`라 `conflict`가 되어 덮지 않아요(I2). 남는 틈이고, ui는 `import-applying` 동안 호출을 막아요.

### 3.3 판정 순서

키마다 판정은 하나예요. 1–3을 위에서부터 먼저 보고, 셋 다 아니면 상태 관계 R(3.5)을 구해요. 백업이 그 키의 일지 항목을 실었고 R ∈ {same, fresh, newer}이면 10, 아니면 R과 같은 이름의 판정(4–9)이에요.

| # | 판정 | 조건 | 하는 일 |
|---|---|---|---|
| 1 | `unreadable` | 2.1.3 또는 2.2.2 위반(파일 전체) | 아무것도 안 바꿈 |
| 2 | `foreign` | `network.genesis ≠` 지금 genesis, 또는 `network.networkId ≠ ctx.networkId`, 또는 `source.scope ≠ vault.scope`(파일 전체) | 거부, 바뀐 것 0. 망 차이면 "이 백업은 다른(또는 재시작 전) 망의 것"이라고 알림 |
| 3 | `busy` | 기기 일지에 그 키의 항목이 있음(읽을 수 없는 항목 포함). 단 그 항목 `id`가 백업이 실은 항목의 `id`와 같으면 busy가 아님(3.7 이어 하기). 또는 vault가 `moving` | 거부. "먼저 `reconcile()`"(또는 `cancelMove()`) |
| 4 | `same` | R = same | 상태는 안 씀 |
| 5 | `fresh` | R = fresh | `importRecord(rec, null, 'copy')` |
| 6 | `newer` | R = newer | `importRecord(rec, expect, 'copy')` |
| 7 | `older` | R = older | 거부. `choices[key] = { allowRollback: true, reason, seen }`일 때만 `'rollback'`으로 쓰고 "체인이 이 상태보다 앞서 있을 수 있음" 경고 |
| 8 | `diverged` | R = diverged | 거부. `choices[key] = { take: 'device' \| 'backup', seen }`로 DApp이 고름. `'backup'`이면 `'copy'`. `verify(state, 공개 원장)`이 있으면 두 상태의 답을 같이 보임 |
| 9 | `unknown` | R = unknown | **판정하지 않아요.** 두 쪽 `Point`·`anchor`·`createdAt`을 보이고 `verify`가 있으면 돌림. 쓰기는 8과 같은 `choices`로만 |
| 10 | `carried` | 백업이 그 키의 일지 항목을 실었고 R ∈ {same, fresh, newer} | 3.7 순서로 일지 → 상태 → `reconcile()`. `base`에 R, `outcome`에 guard 결과 |

3.3.1 `seen = { generation, stateHash }`는 판정을 볼 때의 기기 값. 쓰기 직전 다르면 `StaleImportChoiceError`, 바뀐 것 0(I32와 같은 규칙).
3.3.2 일지가 실렸는데 R이 older·diverged·unknown이면 그 판정이 남고 일지는 안 써요(`carriedEntry: 'not-written'`). `take: 'backup'`을 고르면 그때 3.7로 써요.
3.3.3 서명 키는 같은 표에서 3의 일지 조건과 10이 없어요.
3.3.4 `changed`는 "정확히 이 키만" 또는 "없음"(P1이 키마다 확인).

3.3.5 판정마다 `onImport({ backupId, key, verdict, changed, detail })` 사건(평문 없음).

### 3.5 상태 관계 R (기기 레코드 D, 백업 레코드 B)

| 조건(위에서부터) | R |
|---|---|
| D 없음(레코드도 지움 표시도 없음) | fresh |
| `D.stateHash = B.stateHash` | same |
| `D.root ≠ B.root` | diverged |
| `D.lineage = B.lineage`: `B.gen > D.gen` / `B.gen < D.gen` / 같음 | newer / older / **unknown** |
| `B.ancestry`에 `{ D.lineage, g }`: `D.gen ≤ g` / `D.gen > g` | newer / diverged |
| `D.ancestry`에 `{ B.lineage, g }`: `B.gen ≤ g` / `B.gen > g` | older / diverged |
| 두 `ancestry`에 같은 lineage가 있음(같은 조상에서 따로 갈라짐) | diverged |
| 그 밖(같은 root인데 16개 안에서 관계를 못 찾음) | **unknown** |

지움 표시인 D는 `stateHash = 'tombstone'`인 상태로 다뤄요.

### 3.6 못 정하는 칸: "백업 뒤 다른 기기가 계속 썼다"

3.6.1 1.2.3 때문에 가져온 기기는 첫 쓰기에서 갈라지고 원래 기기는 자기 계보를 이어 써요. 두 기기가 백업 뒤 각자 썼으면 다음에 만날 때 `diverged`로 정해져요.
3.6.2 못 정하는 것은 **같은 계보에 두 기기가 쓴 흔적**뿐이에요(같은 `vaultId`가 두 곳: 프로필 통째 복사·프로필 동기화). 같은 계보·같은 세대·다른 해시, 또는 갈라진 기록이 16개를 넘어 잘림 → `unknown`, 자동으로 안 씀.
3.6.3 복제된 vault에서 세대만 달라 보이면 `newer`·`older`가 틀릴 수 있어요. 남는 위험으로 README 한계에 적고 "어느 백업이 최신인지 판정"이라고 쓰지 않아요.
3.6.4 `kind: 'backup'`을 빈 기기에 가져오면 `fresh`지만 원래 기기가 계속 쓸 수 있어 `sourceMayContinue: true`(move면 `false`).

### 3.7 실린 일지 이어 하기 (판정 10)

3.7.1 ① `journal.create(entry)`(같은 `id`가 있으면 건너뜀) ② R이 fresh·newer면 `importRecord`, same이면 안 씀 ③ 끝에 `guard.reconcile()` 한 번, 그 키의 결과를 `outcome`에.
3.7.2 ①–② 사이에 끊기면 다시 가져와 이어서 풀려요(3번 예외). 먼저 `reconcile()`을 부르면 저장 해시 ≠ `prevHash`라 `conflict`(I2)로 남고, 다시 가져오면 풀려요.
3.7.3 `outcome`이 `pending`·`offline`이면 일지에 남고 guard가 이어 정해요. 끝났다고 말하지 않아요. `owner`는 그대로 둬요(제출 뒤 단계는 주인을 안 봄).

## 4. lab 대상 인터페이스와 16장면

### 4.1 대상(Subject)

```ts
interface LabSubject {
  name: string;
  caps: { journal: boolean; durableStore: boolean; backup: boolean; tabs: boolean };
  open(ctx: LabContext): Promise<SubjectDevice>;   // 같은 storage = 같은 기기
}
interface LabContext {
  providers: MidnightProviders;   // lab 프록시, 주입은 여기서만
  chain: 'fake' | 'devnet';       // 결과에 늘 표시
  storage: string;                // IndexedDB 접두사 또는 폴더
  scope: string; network: NetworkIdentity;
  marker: string;                 // 평문 검사용 표식
}
interface SubjectDevice {
  call(circuit: string, args: unknown[]): Promise<{ ok: boolean; error?: string }>;
  recover(): Promise<{ outcomes: string[] }>;      // 시작 때 하는 일
  stateHash(contractAddress: string, privateStateId: string): Promise<string | null>;
  exportBackup?(): Promise<string>; importBackup?(file: string): Promise<{ verdicts: string[] }>;
  close(): Promise<void>;
}
```

4.1.1 체인·지갑·증명 호출은 `ctx.providers`로만. 우회하면 그 칸은 `not-run`.
4.1.2 대상 다섯(C13): `plain-sdk`, `journal-c`(직접 일지 33줄), `memory-sdk`(bboard-ui 모양), `call-guard`, `vault-guard-portable`.
4.1.3 칸 결과: `ok | lost | double | stuck | wrong-verdict | not-run`. 공통 기준: 체인 반영 수 = 기기 반영 수(기기 반영 = `stateHash`가 기대 해시), 이중 반영 0, 복구 뒤 다음 `call` ok, 잠김 ≤ `ttl + ttlMarginMs + 30초`.
4.1.4 `caps` 밖 장면의 `lost`·`stuck`은 비교 결과예요(L7). 한 칸이라도 `not-run`이면 격자는 초록이 아니고 종료 코드 ≠ 0.

### 4.2 장면 16개 (이름은 고정. 화면 단계 이름·명세 조항이 같은 이름을 써요)

| # | 이름 | 주입 | 합격 단정(대상이 `call-guard`·`vault-guard-portable`일 때) |
|---|---|---|---|
| 1 | `cut-before-prove` | 증명 요청 전 끊음 | 체인 0, 기기 변화 0, 복구 뒤 다음 호출 ok |
| 2 | `cut-during-prove` | 증명 서버 응답 전 끊음 | 1과 같음 |
| 3 | `cut-before-submit` | `submitTx` 진입 직후, 바이트를 넘기기 전 끊음 | 체인 0, 기기 변화 0. 일지가 `submitting`이면 TTL+여유 뒤 `dropped`, 그 뒤 다음 호출 ok |
| 4 | `cut-after-submit` | 노드에 바이트를 넘긴 뒤 `submitTx` 반환 전 끊음 | 착지하면 복구 뒤 `stored`, 체인 1 = 기기 1 |
| 5 | `cut-after-return` | `submitTx` 반환 직후 끊음 | 4와 같음 |
| 6 | `cut-before-store` | 블록 확인 뒤 `set` 직전 끊음 | 4와 같음 |
| 7 | `cut-before-cleanup` | `set` 뒤 일지 삭제 전 끊음 | 복구 뒤 저장 0회 추가, 일지 비움(I31 `kept` 경로) |
| 8 | `indexer-cut` | 제출 뒤 인덱서를 N초 실패시킴 | 그동안 `offline`·변화 0, 돌아오면 `stored` |
| 9 | `wallet-submit-error` | 바이트를 넘긴 뒤 `submitTx`가 던짐 | `wasNotSent = false`라 다시 안 보냄, 복구 뒤 `stored`/`dropped`, 이중 0 |
| 10 | `device-refresh` | 저장 끝난 뒤 같은 `storage`로 새로 `open`(새로고침) | 상태 해시 = 기대 해시, 다음 호출 ok |
| 11 | `device-store-wiped` | 4번 끊김 뒤 상태 저장소만 지움 | 빈 상태로 안 보냄(`conflict`), 백업 가져오면 풀리고 다음 호출 ok |
| 12 | `device-two-tabs` | 같은 `storage` 기기 둘이 같은 키에 동시 50회 | 세대 +50, 잃은 쓰기 0, 체인 = 기기 |
| 13 | `device-force-kill` | 저장 직후 브라우저 전체 강제 종료 | 상태 해시·서명 키 같음 |
| 14 | `move-pending-export` | A에서 4번 끊김 → 내보내기 → 빈 B에 가져오기 | `carried`→`stored`, B 다음 호출 ok, 체인 = B |
| 15 | `move-stale-backup` | 세대 g에서 내보내고 한 번 더 호출 뒤 가져옴 | `older`, 해시 불변 |
| 16 | `move-foreign-backup` | 변형 `#scope`(다른 계정) / `#network`(다른 genesis) | `foreign`, 변화 0 |

4.2.1 1–9의 끊는 방법은 `@kill`(프로세스)·`@tab`(Chromium 탭)·`@block`(provider 차단). 칸 id = `<대상>/<장면>@<방법>[#변형]`. 옛 L1의 동시 호출은 12번.

## 5. ui 상태표

### 5.1 호출 상태 (키마다 하나)

| 상태 | 들어오는 사건·결과 | 보이는 것 | 사용자 행동 |
|---|---|---|---|
| `idle` | 시작, `resolved`, `done` 확인 | 없음 | 호출 |
| `checking` | 시작 때 `reconcile` 실행 중, `PendingCallError` | "이전 작업 확인 중" | 없음 |
| `working` | `journal`(phase `built`) | "준비 중" | 없음 |
| `submitting` | `submitting` 사건(6.1) | "보내는 중" | 없음 |
| `waiting` | `submitted` | "블록 기다리는 중" | 없음 |
| `done` | `settled stored`, `callTx` 값(`journal` 무엇이든) | "저장됨" | 확인 |
| `not-sent` | `wasNotSent(err)` | "보내지 않았어요" | 다시 하기 |
| `dropped` | `settled dropped` | "들어가지 않았어요" | 다시 하기 |
| `pending` | `settled pending`, `CallNotStoredError('pending')` | "아직 기다림" + 남은 시간(6.2) | 기다림(자동 재확인) |
| `offline` | `offline` | "연결 확인 중" | 다시 확인 |
| `needs-decision` | `conflict`, `undecidable`, `StaleDecisionError` | "운영자 확인 필요" | 최종 사용자: 없음. 운영자 패널: `resolve(…, seen)` 2단 확인 |
| `busy` | `busy` | "다른 탭에서 진행 중" | 기다림 |
| `locked` | `unreadable` | "기록을 열 수 없음" | 비밀번호 다시 입력. 운영자: `discard` 2단 확인 |
| `foreign` | `foreign` | "다른 계정·망의 기록" | 계정 바꾸기. 운영자: `discard` |
| `halted` | `InvariantError` | "오류, 지원 묶음 내보내기" | `doctor --bundle` 내보내기 |

5.1.1 닫기 경고는 `submitting`·`waiting`에서만. "다시 하기"는 `not-sent`·`dropped`에서만(I35 앱 규칙), 나머지는 `reconcile()`만.
5.1.2 `journal: 'kept'|'unknown'`이어도 `done`, 뒤에서 `reconcile()`이 일지를 비워요. `warning`은 상태를 안 바꾸고 운영자 기록에만.
5.1.3 `detail`은 화면에 안 나가요. 문구 표(한·영)는 상태 이름이 키.
5.1.4 전이는 표의 입력으로만. 같은 키에 순서가 뒤집혀 온 사건(예: `settled` 뒤 `submitted`)은 `entry.id`와 단계 순서로 가려 버려요.

### 5.2 가져오기 상태

`import-idle → import-reading → import-review → import-applying → import-done`, 실패는 `import-error`(`ImportOfflineError` 등). `import-applying` 동안 호출 버튼을 막아요(3.2.2).

| 판정 | 최종 사용자에게 | 사용자 행동 |
|---|---|---|
| `fresh`, `newer`, `same` | "복원됨". `sourceMayContinue`면 "원래 기기에서 계속 쓰면 어긋나요" | 확인 |
| `carried` | `outcome`의 5.1 상태를 그대로 보임 | 5.1 그대로 |
| `older` | "이 백업은 기기보다 오래됐어요" | 기기 유지. 운영자: `allowRollback` 2단 확인 |
| `diverged`, `unknown` | "기기와 백업이 서로 다른 길로 갔어요" / "어느 쪽이 나중인지 알 수 없어요" | 운영자: `take` 2단 확인(`verify` 답 표시) |
| `busy` | "진행 중인 작업을 먼저 끝내요" | 확인 → `checking` |
| `foreign` | "다른 계정 또는 다른(재시작 전) 망의 백업" | 없음 |
| `unreadable` | "파일을 열 수 없음" | 비밀번호 다시 |

5.2.1 보이는 가져오기 화면은 6종(표의 `busy`·`foreign`을 하나로 셈). U2 화면 15장 = 호출 결과 9 + 가져오기 6.
5.2.2 되돌릴 수 없는 행동(`discard`, `allowRollback`, `take`)은 운영자 패널에서만, 2단 확인.

5.3 vault가 비었는데 일지가 남아 `needs-decision`(conflict)이면 운영자 패널은 `resolve` 앞에 "백업 가져오기"를 먼저 보여요(장면 11).

## 6. `src/`에 하는 요청 (가정과 대안)

6.1 **`submitting` 사건**(B3): `{ kind: 'submitting'; entry: EntryInfo }`, `phase: 'submitting'` 지속 저장 뒤·`submitTx` 전에 한 번. 지금은 `built`(`journal` 사건)와 `submitted` 사이에 사건이 없어요.
  - 대안: ui가 `working`·`submitting`을 합쳐 "보내는 중"으로 보이고 닫기 경고를 `built`부터 켜요(더 일찍이라 안전). lab은 프록시로 끊어 영향 없음.
6.2 **`CallNotStoredError`에 체인 시각**(B3): `chainTime?: string`(판정에 쓴 체인 시각), `settlesAfter?: string`(= `ttl + ttlMarginMs`).
  - 대안: `settlesAfter` = `entry.ttl`(EntryInfo) + ui 설정 `ttlMarginMs`, 남은 시간은 `retryAfterMs`에 "약"을 붙여 보여요. 체인 기준 남은 시간은 표시 안 함.
6.3 **봉인·코덱 함수 공개**(이 문서가 더함): `seal`·`unseal`·`deriveKey`·`newSalt`·`PBKDF2_ITERATIONS`와 codec `encode`·`decode`를 하위 경로(예 `call-guard/seal`)로. `src/index.ts`(S)와 `package.json` exports(조정자) 몫.
  - 대안: `vault/seal-compat.ts`(봉투)·`codec-compat.ts`(표지 `$b`·`$u`)에 그대로 옮기고, 공개 `FileJournalStore`가 쓴 `.entry`를 사본이 풀고 사본이 봉인한 것을 일지 저장소가 푸는 **양방향 대조 시험**으로 같은 봉투임을 고정. 공개되면 사본을 지워요.

## 7. 끝 기준 연결

| 계약 | 쓰는 갈래 | 끝 기준 |
|---|---|---|
| 1 | C5 vault | V1–V4 |
| 2·3 | C6 portable, C4 명세 | P1(판정 10줄 × "정확히 이 키만"), P3–P6. P6 변이 다섯에 "망 검사 빼기"가 3.3 2번을 겨눔 |
| 4 | C8·C9·C13 lab | L1–L8, 장면 16 × 10회 |
| 5 | C10·C11 ui | U1(5.1 15줄 + 5.2 10판정), U2 |
| 6 | S(B3), 조정자(6.3) | 대안으로도 위 끝 기준 통과 |
