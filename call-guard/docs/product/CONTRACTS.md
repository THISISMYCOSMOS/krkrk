# 확장 묶음 계약 (CONTRACTS, MASTER-PLAN C2) — 3판 + 3.1 메모

1판 `846b9a5`, 2판 P1b, 3판 P1c(`FABLE-REVIEW-CONTRACTS.md` 반영). 3.1 메모(9절)는 다섯째 물결 구현(vault `df353a1`, portable `2eee838…b19bf3d`)이 정한 것을 적어요. 본문 표와 다르면 9절이 구현과 맞아요. 근거: PROBE-W0·Q1, FABLE-MIDNIGHT-QUEUE M1–M7·Q4·Q7, FABLE-81654d1, 설치본 midnight-js 6.0.0·`dapp-connector-api` 4.1.0. lab은 `LAB-CONTRACT.md`, 바뀐 것은 `CONTRACTS-CHANGES.md`. 코드와 다르면 고치지 말고 조정자에게 보고해요.

## 0. 공통 규칙

0.1 새 코드는 `vault/`·`portable/`·`lab/`·`ui/`·`flow/`·`support/`에 두고 call-guard·공식 패키지는 **공개 진입점**만 import해요(`src/` 변경 0줄). 의존성 `memory-level` 3.x는 조정자 승인(1.3.4).
0.2 기준 API는 `src/` 0.1.1-rc1(실물로 시험): `resolve(key, action, seen)`·`discard(key, { id?, force?, reason?, allowOtherScope? })`·`open(spec)`, `journal: 'removed'|'kept'|'unknown'`, `wasNotSent`, `scopeNow`, `StaleDecisionError`, `warning`, 사건 `beforeSubmit`, `CallNotStoredError.chainTime`·`settlesAfter`, 일지 항목 `era`(I37), `call-guard/seal`.
0.3 **키** = `keyOf(contractAddress.toLowerCase(), privateStateId, scope)`, 모든 갈래가 같은 키, `callTx`에도 소문자 주소.
0.4 **상태 해시 `H(S)`** = `S`가 `null`·`undefined`면 `'absent'`, I26(`assertJournalable`) 안이면 `stateHash(S)`, 밖이면 `'opaque'`. vault는 범위 밖 값도 그대로 저장하고 세대를 세요(V-I8). 해시·백업·판정만 I26 안. 3절 판정에서 `'opaque'`는 어떤 값과도 다름(자기 자신 포함). B5가 I26을 넓히면 줄어요.
0.5 **망 식별자** `NetworkIdentity = { networkId; genesis }`. `genesis` = `ChainReader.genesis()`(소문자, `0x` 뗌) = 일지 `network`, **판정 기준**(`networkId`는 재시작을 못 가림). 하나라도 다르면 다른 망, 매번 새로 읽고 못 읽으면 판정 안 함.
0.6 **새 암호 설계 금지.** 상태 = 공식 Level 암호화, 백업 안 = 공식 `PrivateStateExport`, 겉 상자 = `call-guard/seal`의 `seal`(봉투 v3) + `encode`.
0.7 비공개 상태·서명 키·비밀번호·유도 키는 어디에도 안 나가요. 상태 해시(`prevHash`·`nextHash`·`storedHash`, vault 메타)는 **앱 안 사건·오류에는 나가고** 지속 로그·보고서·`doctor` 묶음·원격 수집에는 안 나가요(값이 적은 상태는 해시로 맞혀짐). `doctor --bundle`이 세 칸을 지워요(7절).
0.8 판정에 쓰는 시간은 체인 시간뿐, 기기 시계는 표시용.
0.9 **인덱서 id·커서·`connect.startIndex`를 저장하지 않아요(M7).** 기준점은 제네시스·블록 높이·블록 해시(+ 체인 시각), 거래 id는 됨.
0.10 **낡은 결정 금지(I32).** 사람 행동은 고를 때 본 `seen`을 들고 와 실행 직전 잠금 안에서 조건이 전부 참일 때만 써요. 아니면 쓴 것 0, ui `checking`.

| 행동 | `seen` | 진행 조건(전부 참) | 아니면 |
|---|---|---|---|
| `resolve` 세 행동 | `{ id, storedHash }` | 항목 id 같음, 저장 해시 같음, 다시 판정해 `conflict`·`undecidable` | `StaleDecisionError` |
| `discard` | `{ id }`. 읽을 수 없는 항목은 id 없이 | id 같음 + 본체 규칙: 읽을 수 없음, 또는 다른 망, 또는 `force`+`reason`이고 체인으로 못 정함(TTL·id 없음, 다른 ledger 시대 I37)이며 체인이 착지를 안 보임. 다른 계정 항목은 `allowOtherScope`도 | `StaleDecisionError` 또는 본체 거부 |
| `allowRollback`·`take`·`allowDelete` | `{ generation, stateHash }` | 1.2.5 뒤 기기 값 같음, 다시 구한 판정 같음 | `StaleImportChoiceError` |
| `rebaseNetwork` | `{ network, archivedBackupId }` | 방금 읽은 망 = `seen.network` ≠ 적힌 망, `archived.backupId` 같음, `archived.digest` = 지금 키 점 요약 | `StaleDecisionError` |

0.10.1 `digest` = 색인된 키마다 `키:lineage:generation:stateHash` 줄을 정렬해 이은 것의 SHA-256. 어느 행동이든 실행 직전 체인·망을 못 읽으면 쓴 것 0으로 offline 오류(`VaultOfflineError`, 가져오기는 `ImportOfflineError`).

## 1. vault: 공식 Level 저장소를 감싸는 얇은 층

1.0 **결정(M1):** vault는 `levelPrivateStateProvider`(6.0.0)를 감싸고 암호화·계정 분리·비밀번호 교체·남음은 Level 것. 더하는 것: (가) vault 자신의 메타·상태 두 줄 일관성(1.2.4–1.2.5)과 `update()`로 하는 읽고-고치고-쓰기(PROBE L4), Web Locks로 vault 연산 직렬화 (나) 소금 경주 막기(L3, 두 하위 저장소) (다) 세대·계보 (라) 망 기준점(Q4) (마) `environment()`. **vault/README 한계 1·2:** `get` 뒤 `set`만 쓰는 앱 코드의 경주는 못 막음. OS 크래시·전원 차단은 마지막 쓰기를 잃을 수 있고 일지 DB와 Level DB 사이 순서는 보장 없음(V1 강제 종료 80/80 밖).

### 1.1 저장 배치 (전부 Level 안, 같은 `accountId`·비밀번호)

1.1.1 앱 상태는 `forContract(앱 주소)`에 **그대로**(vault를 빼도 공식 Level로 읽힘, V-I7).
1.1.2 메타는 고정 주소 `META`(32바이트 0, 6.0.0이 받음 확인)에: `cg~canary`, `cg~vault`(`VaultHeader`), `cg~index`(키 목록), `cg~m~<키>`·`cg~s~<주소>`(`KeyMeta`). 앱 계약 내보내기에 안 섞이고 Level이 암호화해요. V1에 "META 받아들여짐" 시험을 고정해요.

### 1.2 메타와 쓰기

```ts
type Point = { lineage: string; generation: number };   // lineage = `${vaultId}.${uuid}`
interface VaultHeader { v: 2; vaultId: string; scope: string; network?: NetworkIdentity;
  networkSince?: 'created' | 'adopted'; archived?: { backupId: string; at: string; digest: string } }
interface KeyMeta { v: 2; root: string; lineage: string; generation: number;
  ancestry: Point[];            // 최근부터 최대 16
  stateHash: string;            // H(S): 지움 표시 'absent', 범위 밖 'opaque'
  tombstone?: true; outsideWrites?: number; updatedAt: string;
  undone?: true;                // 3.3.6 ③ 되돌린 지움 표시(이 기기가 가진 적 없는 키). 다음 쓰기에서 사라짐
  next?: { meta: KeyMeta /* next 없음 */; via: 'write' | 'remove' | 'copy' | 'rollback' } }
interface ProvisionalMeta { v: 2; provisional: true; next: KeyMeta['next'] }   // 메타 없던 키의 첫 쓰기
```

1.2.1 **세대:** 끝난 vault 쓰기·지우기·가져오기는 `generation`을 정확히 1 올려요. 지우면 상태 줄만 지우고 메타는 지움 표시(`stateHash: 'absent'`)로 남아요. `set(id, null | undefined)`는 지우기와 같은 기록.
1.2.2 **계보 만들기:** 메타 없는 키의 첫 쓰기는 `lineage = root = vaultId.uuid`, `generation = 1`. 상태만 있고 메타가 없으면(vault 전 Level, 공식 가져오기로 들어온 새 id) 같은 방법으로 **받아들여요**(첫 접근 또는 `adopt`).
1.2.3 **계보 가르기:** `lineage`가 자기 `vaultId.`로 시작하지 않으면(가져온 메타에 처음 쓸 때) `ancestry = [{옛 lineage, 옛 gen}, …].slice(0, 16)`, `lineage = vaultId.새uuid`, `generation = 옛 + 1`, `root` 유지.
1.2.4 **쓰기 순서**(줄 단위 쓰기라 순서로 원자성을 대신): 키 잠금 안에서 ① M·S 읽기, 1.2.2·1.2.5 ② 새 키면 `cg~index`에 더함 ③ M에 `next = { meta: 완성된 다음 KeyMeta, via }`(메타가 없으면 `ProvisionalMeta`) ④ Level `set`/`remove` ⑤ `next.meta`를 그대로 본값으로 ⑥ 반환. `importRecord`도 같은 ②–⑤. 색인에만 있고 메타가 없는 키는 `list()`가 걸러요.
1.2.5 **풀기**(문자열 비교, `'opaque'` 포함): `next`가 있으면 `H(S) = next.meta.stateHash` → ⑤를 마저(본값과도 같으면, 즉 같은 값 쓰기여도 ⑤), `H(S) = 본값 stateHash`(임시 메타면 `'absent'`) → `next` 버림(임시 메타면 줄 삭제), 둘 다 아니면 `next`를 버리고 밖 쓰기로. `next`가 없고 `H(S) ≠ M.stateHash`면 **vault 밖 쓰기**: 지우지 않고 같은 계보에서 `generation + 1`, `outsideWrites + 1`, `stateHash = H(S)`, `warning`. 밖 쓰기의 직렬화와 `'opaque'`→`'opaque'` 밖 쓰기 감지는 보장 안 함(vault/README 한계 3). 메타만 고치므로 `foreign-network`에서도 해요.
1.2.6 **잠금(Web Locks):** 키 연산 = `call-guard-vault:<name>:all`(shared) → `…:<키>` → `…:index`. 여러 키 연산(`clear`·`clearAll`·`importPrivateStates`·`changePassword`·`archive`·`rebaseNetwork`·초기화) = `…:all`(exclusive) 하나. 순서는 V-I17.
1.2.6.1 **한 저장소 = 한 잠금 표(REPORT 2026-12-22 §2 바).** 같은 저장소의 vault는 모두 같은 잠금 관리자를 써야 해요. 브라우저 `navigator.locks`는 출처마다 하나라 탭끼리 같아요. Node의 `memoryLocks()`는 **프로세스마다 표 하나**를 돌려줘요(부를 때마다 같은 객체, 꾸러미 사본이 둘이어도 `Symbol.for` 자리 하나). 그래서 vault마다 `memoryLocks()`를 따로 불러도 `create()`는 하나만 들어가고 `update()`는 잃지 않아요. 다른 저장소는 이름이 달라 서로 기다리지 않아요. 이름이 같은 다른 저장소끼리는 기다리기만 해요(잃는 쓰기 없음). 앱이 직접 만든 `LockManagerLike`를 vault마다 따로 주면 vault는 그것을 알아보지 못해요(vault/README 한계 12).
1.2.7 망이 다르면 1.6.

### 1.3 `PrivateStateProvider` 멤버 전부 (6.0.0 `index.d.ts` 1818·1940행)

`createVault(opts): Promise<Vault>`, `Vault extends PrivateStateProvider<string, unknown>`.

| 메서드 | vault 동작 |
|---|---|
| `forContract(addr)` | 소문자. 잘못된 주소·`META`는 `InvalidArgumentError`(`@midnightntwrk/midnight-js-protocol/errors`) |
| `.get(id)` | 키 잠금 안 1.2.2·1.2.5 → Level `get`. 없음·지움 표시 → `null`. 복호화 실패는 Level 오류 그대로 |
| `.set(id, state)` | 1.2.4. 값 때문에 거부하지 않음(범위 밖 → `'opaque'`, `not-carried` 경고). 앱 보기(`forApp`)와 `create`·`update`는 거부함(V-I20). 거부는 `foreign-network`·설정 오류뿐, 쓴 것 0 |
| `.remove(id)` | 1.2.4(`via: 'remove'`), 지움 표시 + 세대 +1 |
| `.clear()`·`clearAll()` | `…:all`(exclusive). 계약마다 Level `forContract(addr).clear()`(META 안 건드림) + 색인된 키 지움 표시. `clearAll()`은 "vault가 아는(색인의) 계약 전부". Level `clearAll()`은 메타를 지워서 안 부름 |
| `.exportPrivateStates(o)` | `…:all`(shared) 안에서 그 계약의 색인된 키마다 1.2.5 → Level 것에 위임. 공식 형식 그대로, 계보 없음 |
| `.importPrivateStates(d, o)` | `…:all`(exclusive) 안에서 ① 그 계약 색인된 키마다 1.2.5 ② Level 것에 그대로 위임(전략·오류·결과 형 공식) ③ 색인된 키마다 `H(S)`를 다시 구해 달라졌으면 같은 계보 `generation + 1`(`warning` 없음, 남의 계보면 1.2.3) ④ 색인에 없던 id도 ②에서 쓰기 전에 색인하고 쓰기를 적어 둬서 `list()`와 백업에 바로 나와요 (I750). 계보는 첫 접근 때 1.2.2. ②–③ 사이 끊김은 다음 접근이 밖 쓰기로 맞춤 |
| 서명 키 여섯 | 1.4 |

공식 형식으로 들어온 키는 기기마다 새 root라 나중에 기기끼리 portable 판정은 `diverged`예요.

```ts
interface Vault {                                   // 공식 밖 추가 면
  readonly vaultId: string; readonly scope: string;
  update<PS>(addr, id, fn: (cur: PS | null) => PS | Promise<PS>, o?: { mustExist?: boolean }): Promise<PS>;  // 키 잠금 안: 읽기 → fn → 1.2.4 (mustExist: 1.3.7)
  open<PS>(addr, id, o?: { check?: (s: PS) => boolean | Promise<boolean> }): Promise<PS>;   // 1.3.7 (N1): 없으면 오류, 만들지 않음
  create<PS>(addr, id, initial: PS): Promise<PS>;                                        // 1.3.7 (N1): 있으면 오류, 덮어쓰지 않음
  meta(addr, id): Promise<(KeyMeta & { key: string }) | null>;                   // 1.2.2·1.2.5를 돌린 뒤
  list(): Promise<{ entries: Array<{ key; contractAddress; privateStateId }>; unreadable: string[] }>;
  adopt(keys: Array<{ contractAddress; privateStateId }>): Promise<void>;
  importRecord(key, state: unknown | null, point: Omit<KeyMeta, 'next' | 'updatedAt'>, expect: { generation; stateHash } | null, mode: 'copy' | 'rollback'): Promise<void>;
  signingKeyMeta(addr): Promise<(KeyMeta & { key: string }) | null>;             // 서명 키의 meta (1.3.6)
  listSigningKeys(): Promise<string[]>;                                          // 메타 있는 서명 키의 계약 주소
  importSigningKeyRecord(addr, key: unknown | null, point: Omit<KeyMeta, 'next' | 'updatedAt'>, expect: { generation; stateHash } | null, mode: 'copy' | 'rollback'): Promise<void>;
  network(): Promise<{ recorded?: NetworkIdentity; current?: NetworkIdentity; state: 'same' | 'foreign-network' | 'unchecked' }>;
  archive(): Promise<string>; rebaseNetwork(seen: { network: NetworkIdentity; archivedBackupId: string }): Promise<void>;
  changePassword; changeSigningKeysPassword;        // Level 것을 …:all(exclusive) 안에서 위임
  environment(): Promise<{ persisted; webLocks; indexedDB; signingKeys; network; passwordSource; opaqueKeys: string[] }>;
}
```

1.3.1 `update`의 `fn`은 키 잠금 안에서 돌아요. `fn` 안에서 vault를 부르면 안 되고(교착), `fn`이 던지면 쓴 것 0.
1.3.2 `importRecord`는 portable 전용. 키 잠금 안에서 1.2.2·1.2.5 뒤 `(generation, H(S))`가 `expect`와 다르면(`null` = 메타·상태 둘 다 없음) `VaultRaceError`·쓴 것 0(V-I10). `'copy'`: 상태와 백업 점을 그대로(다음 로컬 쓰기에서 1.2.3). `'rollback'`(3.3 `older` + `allowRollback`): 상태는 백업, `ancestry = [{ 기기 lineage, 기기 gen }, { B.lineage, B.gen }, …B.ancestry].slice(0, 16)`, `lineage = vaultId.새uuid`, `generation = 기기 + 1`, `root` 유지. `state = null`은 지움 표시.
1.3.2.1 **잘못된 `mode`:** `'copy'`·`'rollback'` 말고는 `InvalidArgumentError`, 쓴 것 0(`expect` 검사보다 먼저). `'copy'`에서 `point.stateHash`가 `state`의 `H`와 다르거나, `'rollback'`인데 기기 기록이 없으면 같은 오류. `'copy'`의 `point.undone = true`는 지움 표시(`state = null`)에만 받아 메타에 남기고(3.3.6 ③), 살아 있는 상태에 붙으면 같은 오류예요. 다른 모든 쓰기는 `undone`을 지워요.
1.3.6 **서명 키 점 멤버 셋(portable 전용):** `signingKeyMeta(addr)`·`listSigningKeys()`·`importSigningKeyRecord(addr, key, point, expect, mode)`. 서명 키도 메타(`cg~s~<주소>`)를 가져서 상태의 `meta`·`list`·`importRecord`와 같게 돌아요.
  - `signingKeyMeta`: 키 잠금 안에서 1.2.2·1.2.5를 돌린 뒤 `KeyMeta & { key }`, 메타 없으면 `null`.
  - `listSigningKeys`: `…:all`(shared) 안에서 서명 키 색인의 주소마다 풀기 뒤 **메타가 있는 것만** 주소 문자열 배열로(색인에만 있고 메타 없는 것은 걸러요, 1.2.4 끝 문장과 같음).
  - `importSigningKeyRecord`: `importRecord`와 같은 쓰기 순서(1.2.4 ②–⑤)·잠금(1.2.6)·`expect` 검사(1.3.2, 어긋나면 `VaultRaceError`·쓴 것 0)·`mode`(1.3.2.1). `key = null`은 지움 표시.
  - `signingKeys: 'off'`면 셋 다 `VaultSigningKeysOffError`(1.4.1).

1.3.3 `createVault({ name, accountId, password, networkId, indexerUri | chain, signingKeys?, signingKeyDelegate?, levelFactory? })`. `name` = Level `midnightDbName`, `accountId` = Level `accountId`(지갑 coin public key, 바꾸지 않음) = `scope`. Web Locks·IndexedDB·WebCrypto가 없으면 생성 오류, `persist()` 거부는 `environment()`로만. **소금 경주(L3):** `…:all`(exclusive) 안에서 `cg~canary`가 없으면 써서 상태 하위 저장소의 소금을 정하고, `signingKeys: 'include'`면 `getSigningKey(META)`를 한 번 불러 서명 키 하위 저장소의 소금도 정해요(읽기만으로 Level이 소금 메타를 씀). `cg~vault`까지 읽거나 만든 뒤 돌려줘요. vault 밖 코드의 경주는 못 막아요.
1.3.4 **임시 저장소(portable 전용, vault 자신의 내보내기·가져오기에는 안 씀):** `levelPrivateStateProvider({ levelFactory: () => 한 MemoryLevel 인스턴스, midnightDbName: 'call-guard-stage', accountId, privateStoragePasswordProvider: 백업 비밀번호 })`. 메모리에만 있어 디스크에 남는 것 0. `finally`에서 그 공급자의 `invalidateEncryptionCache()`를 꼭 부르고 MemoryLevel을 닫아요(Level은 유도 키를 모듈 전역 캐시에 둠). 공식 내보내기·가져오기가 계약 단위라 키를 고르려고 둬요.
1.3.5 guard와 쓸 때 vault `scope` = guard `scope` = `accountId`, `scopeNow = () => vault.scope`(I27·I28). 저장소를 잃고 일지가 남으면 `conflict`(I2), 5.3.

1.3.7 **열기와 만들기(N1, 출처 FINDINGS 2026-12-22 H1–H4).** 저장된 비밀이 없는 기기가 공식 예제처럼 `existing ?? fresh`를 `initialPrivateState`로 넘기면 6.0.0은 그것을 그대로 저장해(`dist/index.js` 5253행) 오류 없이 새 비밀로 시작해요. vault는 여는 것과 만드는 것을 두 호출로 나눠요.
  - `open(addr, id, { check? })`: 키 잠금 안에서 1.2.2·1.2.5 뒤 상태를 읽어요. 없음(메타 없음·지움 표시) → `VaultStateMissingError`(`code: 'CALL_GUARD_VAULT_STATE_MISSING'`, `key`, `tombstone`, `generation`), 쓴 것 0(1.2.5의 메타 정리 말고). **새 상태를 만들지 않아요.** `check`(선택)가 있으면 잠금을 놓은 뒤 저장된 상태로 부르고 `true`가 아니면 `VaultStateMismatchError`(`CALL_GUARD_VAULT_STATE_MISMATCH`, 쓴 것·지운 것 0), 던지면 그 오류 그대로. 체인 공개 값과의 비교는 **앱이 비교 함수를 줄 때만**이고 vault가 그 때문에 체인을 읽지는 않아요. 읽기라 `foreign-network`에서도 돼요. `check`가 함수가 아니면 `InvalidArgumentError`.
  - `create(addr, id, initial)`: 키 잠금 안에서 1.2.2·1.2.5 뒤 상태가 있으면(vault 밖에서 메타 없이 쓰인 것 포함) `VaultStateExistsError`(`CALL_GUARD_VAULT_STATE_EXISTS`, `key`, `generation`), 쓴 것 0. 없으면 1.2.4(`via: 'write'`): 메타가 없으면 1.2.2의 새 계보·세대 1, 지움 표시면 같은 계보 +1. `initial`이 `null`·`undefined`면 `InvalidArgumentError`, 쓴 것 0. 쓰기라 1.6.2를 따라요. 같은 키 잠금이라 두 탭이 동시에 만들면 하나만 들어가요.
  - `update(addr, id, fn, { mustExist: true })`: 없는 키(지움 표시 포함)를 `fn` 전에 `VaultStateMissingError`로 거부. 옵션이 없으면 0.1 그대로 `fn(null)`(열기-또는-만들기, 호환을 위해 둠, join에는 쓰지 않음).
  - 공식 멤버는 그대로(`get` 없음 = `null`, `set`은 언제나 씀: 배포·호출 저장의 길). join = `open`(실패면 사람에게: 원래 기기·백업, 5.4 `absent`) 또는 사람이 "새 참가자"를 고른 뒤 `create`, 그다음 `findDeployedContract`를 `initialPrivateState` **없이**(6.0.0이 저장된 값을 읽음). `initialPrivateState`를 넘긴 find의 덮어쓰기는 vault가 보통 쓰기와 가리지 못해요(vault/README 한계 10, 정적으로는 audit `A-join-overwrite`·`A-silent-fresh`).
  - 세 오류의 글·칸에 상태 0(V-I16). ui 5.4에서 `VaultStateMissingError`는 `absent` 줄이에요. `VaultStateMismatchError`에 맞는 5.4 줄은 아직 없어요(U1 줄 수 그대로, ui 갈래 몫).
  - 끝 기준: `test/vault.open.ts` 14/14 + 변이 넷 모두 빨강, `test/vault.prop.ts`의 `open`·`create` 단계, lab 장면 28(`test/logs/n1-fix.txt`).

### 1.4 서명 키 (선택, 기본 꺼짐)

1.4.1 `signingKeys: 'off'`(기본): 여섯 메서드를 `signingKeyDelegate`로. `undefined`면 `VaultConfigError`(`deployContract`는 착지 **뒤** `setSigningKey`를 불러 그때 던지면 키를 잃음). 배포 없는 DApp은 `null`을 명시(`get` = `null`, `set` = `VaultSigningKeysOffError`).
1.4.2 `'include'`: Level 서명 키 저장소 + `cg~s~` 메타, 소금은 1.3.3. 백업에는 `includeSigningKeys: true`일 때만 공식 `SigningKeyExport`로.

### 1.5 비밀번호 출처 (PROBE-W0 6.3)

1.5.1 Level은 매 연산 `validatePassword`(16자+, 문자군 넷 중 셋, 4연속·4자 순차 금지, 공개 export 아님)를 돌려요. vault는 비밀번호를 파생하지 않고 `password: PrivateStoragePasswordProvider`를 꼭 받아요. 출처:
  - **`passphrase`(기본 권고):** 세션마다 입력, 메모리에만. 입력 전 ui `vault-locked`.
  - **`device-secret`(`deviceSecret(name)` 도우미):** 32바이트 난수를 base64url로(16진수는 문자군 둘이라 정책 미달), 메모리 임시 공급자(1.3.4 모양)로 `get` 한 번을 돌려 정책 거부면 다시 뽑아요. `call-guard-vault-secret:<name>` IndexedDB에 평문. **기기 안 공격에는 보호 0**(ui가 늘 표시, 5.4). 잃으면 읽기 불가로 멈추고 새로 안 만듦. 백업에 안 실림.
  - **`app`:** 앱이 줌. 지갑 서명 파생은 없음(`signData` 결정성 보장 없음, 세션마다 지갑 창, 다른 사이트가 같은 서명을 받을 수 있음).
1.5.2 **백업 비밀번호는 따로**, 내보내기·가져오기마다 입력. 겉 `seal`은 정책을 검사하지 않으니 봉인 전에 임시 저장소의 공식 내보내기(같은 비밀번호)가 정책을 통과해야 해요. 겉과 안에 같은 값(소금이 달라 문제없음).

### 1.6 망 기준점 (Q4)

1.6.1 `createVault`가 지금 망을 읽어요. 새 저장소는 열 때가 아니라 처음 쓸 때(또는 첫 요청의 `checkNetwork()`에서) 그 망을 적어요(`networkSince: 'created'`, V-I21). 못 읽으면 `unchecked`(읽기·쓰기 됨, 다음 쓰기 전에 다시 읽음).
1.6.2 적힌 망 ≠ 지금 망이면 `foreign-network`: 읽기만 되고 `open()`과 쓰기는 `VaultNetworkError`, **아무것도 지우지 않아요**. `warning`, ui 5.4. 망은 `networkId`·`genesis`, 그리고 둘 다 알 때 `origin`(블록 1)이에요(3.3.2 메모).
1.6.3 `archive()`는 `kind: 'archive'` 백업(모든 키)을 돌려주고 `cg~vault.archived = { backupId, at, digest }`를 적어요. `rebaseNetwork`는 운영자 2단 확인 뒤 0.10 조건으로만, `clearAll()`과 같이 지움 표시하고 새 망을 적어요(메타는 남음, V-I4).

## 2. 백업 파일 형식 (`portable`, M2: 공식 내보내기를 담는 봉투)

2.1 겉(평문 JSON, `.cgbackup`): `{ "format": "call-guard-backup", "v": 2, "salt": "<32바이트 16진수>", "box": "<seal() 봉투 v3>" }`.
2.1.1 겉은 이 네 칸뿐, 나머지는 상자 안(GCM으로 묶임). 키 = `deriveKey`(백업 비밀번호, 파일마다 `newSalt()`).
2.1.2 `format` 다름, 겉 `v ≠ 2`, 봉투 `v ≠ 3`, 복호화 실패, 안쪽 `v` ≠ 겉 `v`(겉 `v`는 인증 밖), 안쪽 형식 위반 → 파일 전체 `unreadable`.

2.2 안쪽(봉인 전 평문 = `encode`):

```ts
type KeyPoint = Omit<KeyMeta, 'next' | 'updatedAt' | 'outsideWrites'> & { privateStateId: string };
interface BackupPayload {
  v: 2; kind: 'backup' | 'archive'; backupId; createdAt; network: NetworkIdentity;   // 망 필수
  anchor: { height: number; blockHash; chainTime }; source: { vaultId; scope; callGuard; app? };
  contracts: Array<{ contractAddress; export: PrivateStateExport | null /* 지움 표시만 */; points: KeyPoint[] }>;
  signingKeys?: { export: SigningKeyExport; points: Array<KeyPoint & { contractAddress }> };
  journal: JournalEntry[];
  untold?: string[];   // 2.3.5: 결과를 아무도 못 들은 착지(I50 표시)가 있던 키. 표시 자체는 안 실음
}
```

2.2.1 portable이 `indexerUri`에 한 요청 `{ block { height timestamp hash } g: block(offset: { height: 0 }) { hash } }`로 `anchor`와 `genesis`를 읽어요. 못 읽으면 `ExportOfflineError`.
2.2.2 **안쪽 검증:** 일지 `scope` = `source.scope`, 일지 `network` = `network.genesis`. 계약마다 `export`를 새 임시 저장소에 공식 가져오기 → `imported` = 지움 표시 아닌 `points` 수, `points`의 id마다 `get ≠ null`, 그 값의 `H` = `point.stateHash`(`'opaque'` 아님). **실린 항목마다** `key = keyOf(contractAddress.toLowerCase(), privateStateId, source.scope)`, `phase ∈ {submitting, submitted}`, `txIds` 비지 않음, `ttl` 있음, `nextHash = stateHash(nextPrivateState)`, `assertJournalable(nextPrivateState)`, 같은 키 항목 하나. 어기면 내보내기 거부, 가져오기 `unreadable`. 항목의 키가 `points`에 없으면 그 키는 `busy`(3.3).

2.3 내보내기 (`exportBackup(…) → { file, skipped: Array<{ key, reason: 'busy' | 'outside-range' }> }`):
2.3.1 대상은 vault 키 전부 또는 고른 `keys`. `H = 'opaque'`인 키는 `skipped: 'outside-range'`(2.2.2 대조 불가). 계약마다 고른 키를 임시 저장소(1.3.4)에 옮겨 공식 `exportPrivateStates({ password })`.
2.3.2 **읽는 순서는 키마다 일지 먼저**(guard `pending()`·같은 `JournalStore`의 `get`), 그다음 `vault.meta`·상태. 일지가 `unreadable`이거나 제출 전(`reserved`·`built`) 항목이면 `skipped: 'busy'`(먼저 `reconcile()`). 반대면 그 사이 끝난 호출이 빠져요(PROBE-Q1 X8).
2.3.3 **대기 일지 싣기:** 내보내는 키의 `submitting`·`submitted` 항목만 `nextPrivateState`·`era`까지 전체로. 가져온 기기가 체인에 물어 마저 정해요.
2.3.5 **`untold`(R10, 선택):** 실은 키 가운데 I50 표시(`landed`, `refused` 아님)가 있던 키의 이름. 문자열 배열이 아니면 `unreadable`. 가져온 쪽 보고서 줄의 `untold: true`가 돼요. 판정과 쓰기는 이것을 보지 않아요. 없는 옛 파일은 그대로 읽어요.
2.3.4 vault가 `foreign-network`면 `kind: 'archive'`만 되고 `network`는 적힌 옛 망.

## 3. 가져오기 판정표

3.1 `inspectBackup(file, ctx)` 판정만, `importBackup(file, ctx, choices?)` 쓰기까지. `ctx = { password, vault, guard, indexerUri | chain, networkId, contracts?, verify? }`. `contracts`는 앱이 가져올 계약 주소 목록(대상 칸, 3.3 2줄·3.3.5). 주소 꼴이 아니면 판정 전에 던져요. 키마다 `{ key, verdict, base?, device?, backup, changed, outcome?, detail }`(`device`·`backup` = `Point & { stateHash }`). 파일 전체 판정(`unreadable`·`foreign`)은 `key` 없는 한 줄.
3.1.1 상태는 계약마다 새 임시 저장소에 공식 `importPrivateStates`로 푼 뒤 키마다 읽어 판정·`importRecord`(공식 전략은 계약에 하나라 키별 판정을 못 담음).
3.2.1 지금 망을 새로 읽어요. 못 읽으면 `ImportOfflineError`, 바뀐 것 0.
3.2.2 판정 전에 키마다 `vault.meta()`(키 잠금 안 1.2.2·1.2.5 전체)로 D를 확정해요(V-I11). 판정은 잠금 밖, `importRecord(…, expect)`가 잠금 안에서 비교. guard 키 잠금은 공개 면에 없어 끼어든 `callTx`는 `conflict`(I2)(남는 틈, ui가 `import-applying` 동안 호출을 막음).

### 3.3 판정 순서

키마다 하나. 1–3을 먼저 보고, 아니면 상태 관계 R(3.5). 일지 항목이 실렸고 R ∈ {same, fresh, newer}이면 10, 아니면 R과 같은 이름.

| # | 판정 | 조건 | 하는 일 |
|---|---|---|---|
| 1 | `unreadable` | 2.1.2·2.2.2 위반(파일 전체) | 아무것도 안 바꿈 |
| 2 | `foreign` | genesis 다름, `networkId ≠ ctx.networkId`, 또는 `source.scope ≠ vault.scope`(파일 전체). **그 키만:** 줄의 계약이 `ctx.contracts`에 없음, 또는 vault가 읽어 준 메타의 `key`가 `keyOf(백업 주소, id, scope)`와 다름(3.3.5) | 거부, 바뀐 것 0. 망 차이면 "다른(재시작 전) 망의 백업" |
| 3 | `busy` | 기기 일지에 그 키의 항목(읽을 수 없는 것 포함, 단 같은 id이고 같은 호출이면 아님(I42 ①): 3.7), vault `foreign-network`, 실린 항목의 `eraOf` ≠ guard 시대(I37), 또는 `points`에 없는 키의 실린 항목 | 거부. 먼저 `reconcile()`(또는 `archive()`) |
| 4 | `same` | R = same | 상태는 안 씀 |
| 5 | `fresh` | R = fresh | `importRecord(…, null, 'copy')` |
| 6 | `newer` | R = newer | `importRecord(…, expect, 'copy')`. 단 `B.tombstone`이고 기기 상태가 있으면 `choices[key] = { allowDelete: true, seen }` 없이는 안 씀(`detail`에 표시) |
| 7 | `older` | R = older | 거부. `choices[key] = { allowRollback: true, reason, seen }`일 때만 `'rollback'` + "체인이 앞서 있을 수 있음" 경고 |
| 8 | `diverged` | R = diverged | 거부. `choices[key] = { take: 'device' \| 'backup', seen }`, `'backup'`이면 `'copy'`. `verify(state, 공개 원장)`이 있으면 두 답을 보임 |
| 9 | `unknown` | R = unknown | **판정 안 함.** 두 쪽 `Point`·`anchor`·`createdAt`과 `verify` 답을 보임. 쓰기는 8의 `choices`로만 |
| 10 | `carried` | 일지 실림 + R ∈ {same, fresh, newer} (단 아래 3.3.0) | 3.7. `base`에 R, `outcome`에 guard 결과 |

3.3.0 10의 예외: 일지가 실렸고 R = same이면, 백업 점이 **기기 점 그 자체**(같은 `root`·`lineage`·`generation`)이거나 기기 이력의 **뒤 점**(3.5 표에서 해시 줄을 뺀 위치가 `newer`)일 때만 `carried`예요. 그 밖이면 그 위치가 판정이에요. ① 뒤처짐(`older`, 상태가 A→B→A로 돌아온 경우) → 7 `older`, `allowRollback`이 있어야 쓰고 그때도 실린 호출은 일지에 안 써요. ② 옆(`diverged`·`unknown`, REPORT 2026-12-22 §2 라: 저장소가 지워져 기본 상태를 다시 만든 기기처럼 root가 다르거나, 한 백업에서 두 기기가 갈라져 각자 쓰다 같은 값으로 돌아온 경우) → 8·9, `take`가 있어야 써요(`'backup'`이면 그때 3.7). 둘 다 `carriedEntry: 'not-written'`. 같은 해시라도 그 호출은 이미 정해졌거나 다른 이력의 것이라, 다시 열면 선택 없이 기기의 이력이 바뀌기 때문이에요. 구현은 `portable/import.ts` `judgeOne`·`carriedOnSame`, 설명은 `docs/BACKUP-FORMAT.md` 5절.
3.3.1 `seen = { generation, stateHash }`(판정을 볼 때의 기기 값). 쓰기 직전 0.10이 아니면 `StaleImportChoiceError`, 바뀐 것 0.
3.3.2 일지가 실렸는데 R이 older·diverged·unknown이면 그 판정이 남고 일지는 안 써요(`carriedEntry: 'not-written'`). `take: 'backup'`이면 그때 3.7로.
3.3.3 서명 키는 같은 표에서 3의 일지·시대 조건과 10이 없어요.
3.3.4 `changed`는 "정확히 이 키만" 또는 "없음"(P1이 키마다 확인, V-I12). 판정마다 `onImport({ backupId, key, verdict, changed, detail })` 사건(평문·해시 없음).
3.3.5 **대상 칸(N3, FINDINGS H8).** 공식 `PrivateStateExport`에는 계약 주소가 없어요(상태 id만). 그래서 공식 예제처럼 "지금 칸"에 풀면 다른 계약의 백업이 조용히 들어가요. 여기서는 봉인 안의 `contracts[].contractAddress`가 그 상태의 칸을 정하고, 쓰기 전에 두 가지를 봐요. ① `ctx.contracts`가 있으면 그 밖의 계약 줄(상태·서명 키)은 그 키만 `foreign`이에요. ② 상태 줄에서 vault가 준 메타에 `key`가 있는데 `keyOf(백업 주소, id, scope)`와 다르면(한 계약에 묶인 port가 다른 칸을 읽음) 그 키만 `foreign`이고 `seen`은 없어요. 그 칸이 비어 있으면(메타 `null`) ②는 볼 것이 없어요(한계). `fromVault`는 상태 메타의 `key`를 넘기고, 서명 키 칸은 vault 고유 키라 비교하지 않아요.
3.3.6 **전부 아니면 전무(N3).** `importBackup`이 쓰기로 정한 키(5·6·10, 선택이 있는 7·8·9)는 다 쓰거나 하나도 안 남겨요. 거부된 판정(1–3, 선택 없는 6–9)은 다른 키를 막지 않아요. ① 첫 쓰기 전에 그 키들의 `vault.meta()`(계보·세대·해시)와 상태를 다시 읽어요. 판정 때와 다르면 그 키 `race`, 나머지 `not-written`, 쓴 것 0. ② 쓰는 순서는 기기에 있는 키 → 새 키 → 실린 호출이에요. ③ 첫 실패(`race`·`error`·`guard.open` 실패)에서 멈춰요. 나머지는 `not-written`이고, 이미 쓴 키는 거꾸로 되돌려요(`'copy'`로 기기 점·상태 그대로, 그 키가 아직 백업 값일 때만). 기기에 있던 키는 `outcome: 'undone'`, `changed: false`예요. 새 키는 상태 없음으로 돌아가고 이 vault 계보의 지움 표시 점(`generation = B.gen + 1`, `ancestry` 맨 앞 = B, **`undone: true`**)이 남아 `changed: true`예요. R은 `undone` 지움 표시를 "기록 없음"으로 읽어(3.5 첫 줄) 다음 판정은 `fresh`이고, 그대로 다시 가져오면 끝나요(REPORT 2026-12-22 §2 사: 이전에는 `older`라 `allowRollback` 없이는 안 끝났어요). `fresh`의 `expect`는 그 지움 표시의 `{ generation, stateHash }`예요. 이 기기가 그 뒤 쓰거나 지우면 표시는 사라져 보통 기록이 돼요. 되돌리기가 실패하면 `undo-failed`예요. ④ 보고서 `applied`: `'all'`(정한 키 다 씀, 0개 포함), `'none'`(파일 전체 판정, 또는 실패하고 다 되돌림), `'partial'`(되돌리기 실패, 또는 실패 전에 실린 호출이 일지에 들어감. 실린 호출은 guard 공개 면으로 못 지워서 3.7대로 체인에서 정해요). 프로세스가 죽으면 되돌리기도 못 해요(P4 그대로: 잃는 상태 0, 다시 가져오면 끝남).

### 3.5 상태 관계 R (기기 메타 D, 백업 점 B, 비교는 `H`)

| 조건(위에서부터) | R |
|---|---|
| 3.2.2 뒤에도 D 메타·상태 둘 다 없음, 또는 D가 `undone` 지움 표시(3.3.6 ③) | fresh |
| `D.stateHash = B.stateHash`(`'opaque'`는 늘 다름) | same |
| `D.root ≠ B.root` | diverged |
| `D.lineage = B.lineage`: `B.gen >` / `<` / `=` `D.gen` | newer / older / **unknown** |
| `B.ancestry`에 `{ D.lineage, g }`: `D.gen ≤ g` / `> g` | newer / diverged |
| `D.ancestry`에 `{ B.lineage, g }`: `B.gen ≤ g` / `> g` | older / diverged |
| 두 `ancestry`에 같은 lineage | diverged |
| 그 밖(같은 root, 16개 안에서 관계 없음) | **unknown** |

3.6 **못 정하는 칸.** 가져온 기기는 첫 쓰기에서 갈라져(1.2.3) 백업 뒤 두 기기가 다 썼으면 `diverged`. 되돌리기는 조상을 남겨(1.3.2) 그 뒤 같은 root의 백업과 관계가 잡혀요. 전제: 끊긴 쓰기는 상태가 바뀌었으면 세대를 정확히 1, 아니면 0 올리고(1.2.4–1.2.5), 판정 전에 1.2.5를 돌려요(3.2.2). 그러면 `unknown`은 **복제 흔적**에만: 같은 `vaultId`가 두 곳(프로필 복사·동기화)이라 같은 계보·세대·다른 해시, 또는 갈라진 기록이 16개를 넘음. 복제 vault에선 `newer`·`older`도 틀릴 수 있어(밖 쓰기도 같음) vault/README 한계 8에 적고 "어느 백업이 최신인지 판정"이라 쓰지 않아요. 빈 기기에 가져오면 `fresh` + 늘 `sourceMayContinue: true`.

3.7 **실린 일지 이어 하기(10).** vault 잠금 밖에서 ① `guard.open({ contractAddress, privateStateId, circuitId, txIds, ttl, nextPrivateState, prevHash, id: entry.id, phase: 'submitted' })`(같은 `id`면 `opened: false`, 아무것도 안 씀. `era`는 guard 것으로 적히므로 3번의 시대 조건이 앞섬) ② R이 fresh·newer면 `importRecord`, same이면 안 씀 ③ 끝에 `guard.reconcile()` 한 번, 그 키의 결과를 `outcome`에. ①–② 사이에 끊기면 다시 가져와 풀려요(3번 예외). `outcome`이 `pending`·`offline`이면 일지에 남고 guard가 이어 정해요(`owner` 그대로).

## 4. lab

대상 인터페이스·대상 여섯·장면 18·칸 결과는 `LAB-CONTRACT.md`(이 계약의 일부, 이름 고정).

## 5. ui 상태표

### 5.1 호출 상태 (키마다 하나)

| 상태 | 들어오는 것 | 사용자 행동 |
|---|---|---|
| `idle` | 시작, `resolved`, `done` 확인 | 호출 |
| `checking` | 시작 `reconcile`, `PendingCallError`, 낡은 결정(0.10) | 없음 |
| `working` | `journal`(phase `built`) | 없음 |
| `submitting` | `beforeSubmit` 사건 | 없음 |
| `waiting` | `submitted` | 없음 |
| `done` | `settled stored`, `callTx` 값(`journal` 무엇이든). 이유 `refused-landed`(거절됐다던 요청이 들어감), `landed-untold`(끊긴 요청이 들어갔는데 아무도 못 들음) | 확인(이 둘은 확인할 때 `acknowledge()`) |
| `not-sent` | `wasNotSent(err)`(이유별 문구, 5.5), `wasRefused(err)`(`wallet-refused`), `refused-until-ttl` | 다시 하기(거절은 같은 일지의 guard로만) |
| `dropped` | `settled dropped`(`dropped.failed` 포함) | 다시 하기 |
| `pending` | `settled pending`, `CallNotStoredError('pending')`, `pending.failed-until-ttl`. 이유 `resent`, `no-wallet-answer`, `hand-over-refused`(I47: ui는 이어 보내는 단추를 주지 않음) | 기다림(남은 시간 = `settlesAfter` − `chainTime`, 자동 재확인) |
| `offline` | `offline` | 다시 확인 |
| `needs-decision` | `conflict`(`double-landing` 포함), `undecidable`, 5.5 해당 줄 | 사용자는 진단 파일 만들기(`doctor-bundle`) 하나. 운영자만 `resolve(…, seen)` 2단 확인 |
| `busy` | `busy` | 기다림 |
| `locked` | `unreadable` | 비밀번호 다시. 운영자 `discard` |
| `foreign` | `foreign` | 계정 바꾸기. 운영자 `discard` |
| `halted` | `InvariantError`, 5.5 배포 줄, `halted.unguarded-call` | `doctor --bundle` |

5.1.1 닫기 경고는 `submitting`·`waiting`에서만. "다시 하기"는 체인 효과 없음이 확인된 `not-sent`·`dropped`에서만(I35), 나머지는 `reconcile()`만. `FailEntirely`는 TTL + 여유 전에는 같은 바이트가 아직 착지할 수 있어 `pending`이에요.
5.1.2 `journal: 'kept'|'unknown'`이어도 `done`, 뒤에서 `reconcile()`이 비워요. `warning`은 상태를 안 바꾸고 운영자 기록에만.
5.1.3 문구는 ui 문구 표(한·영, 키 = `상태` 또는 `상태.이유`, 1판 문구가 출발점). `detail`은 화면에 안 나가요.
5.1.4 전이는 표의 입력으로만, 뒤집혀 온 사건은 `entry.id`·단계 순서로 버려요. guard 결과가 5.5보다 우선. `beforeSubmit`은 `submitting`이 지속 저장된 뒤·`submitTx` 전에 한 번 오는 **기다리지 않는** 사건(`open()`도 같음, docs/REFERENCE.md).

### 5.2 가져오기 상태

`import-idle → import-reading → import-review → import-applying → import-done`, 실패는 `import-error`. `import-applying` 동안 호출 버튼을 막아요.

| 판정 | 사용자 행동 |
|---|---|
| `fresh`·`newer`·`same` | 확인("원래 기기에서 계속 쓰면 어긋나요"). 지움 표시 `newer`는 운영자 `allowDelete` |
| `carried` | `outcome`의 5.1 상태 그대로 |
| `older` | 묻지 않고 기기 값을 둠. 운영자 `allowRollback` |
| `diverged`·`unknown` | 묻지 않고 기기 값을 둠. 운영자 `take`(`verify` 답 표시) |
| `busy` | 없음. ui가 스스로 `reconcile` → `checking` |
| `foreign` | 없음("다른 계정 또는 다른(재시작 전) 망의 백업") |
| `unreadable` | 비밀번호 다시 |

5.2.1 보이는 가져오기 화면은 6종(`busy`·`foreign`을 하나로). U2 = 호출 결과 9 + 가져오기 6 = 15장.
5.2.2 되돌릴 수 없는 행동(`discard`·`allowRollback`·`take`·`allowDelete`·`rebaseNetwork`)은 운영자 패널에서만, 2단 확인, 0.10.
5.3 vault가 비었는데 일지가 남아 `needs-decision`이면 운영자 패널은 `resolve` 앞에 "백업 가져오기"를 먼저(장면 11).

### 5.4 이 기기의 비공개 상태 (계정·계약마다, 읽기 전용, 새 저장 0)

자료: `vault.meta`·`vault.network()`·`environment()`, guard `pending()`.

| 상태 | 조건 | 행동 |
|---|---|---|
| `vault-locked` | 비밀번호 입력 전 | 입력 |
| `present` | 메타·상태 있음. `'opaque'`면 "백업에 안 실림" 표시 | — |
| `absent` | 메타 없음 또는 지움 표시 | **백업 가져오기 하나. 문구가 원래 기기도 말하지만 단추는 없음. 다시 투표·새 값 만들기는 권하지 않음** |
| `unreadable` | Level 복호화·읽기 실패 | 비밀번호 다시 |
| `recovering` | 그 키의 일지 항목 있음 | 5.1 그대로 |
| `foreign-network` | 1.6.2 | "지우지 않았어요" 안내. 운영자 `archive()` → `rebaseNetwork` |

`passwordSource = 'device-secret'`이면 모든 상태에 "기기 안 보호 없음". 비공개 작업함(`private-outbox`)은 나중(E5 뒤 재검토), 구현·폴더·진입점 0.

### 5.5 공식 오류 입력 (flow, M3)

`instanceof`가 아니라 등록된 `code`·`name`으로 가려요(패키지 사본이 둘일 수 있음).

| 입력 | ui 상태 |
|---|---|
| `TxFailedError`(`MIDNIGHT_JS_C_TX_FAILED`, `operation: 'call'`), `FailEntirely` | `reconcile()`로 넘김: 일지가 있으면 guard 결과, 없으면 `halted.unguarded-call`. 오류의 `privateState`는 ui가 저장하지 않음 |
| 같은 오류, `FailFallible` | `needs-decision` |
| 커넥터 `InsufficientFunds`(4.1.0), `wasNotSent(err) = true`일 때만 | `not-sent.insufficient-funds`. 아니면 guard 결과대로 |
| `Ledger8UnconfirmedError`·`Ledger8NotStoredError`(배포·권한 교체) | `halted.deploy-unsettled`. 서명 키는 화면·로그에 안 나가고 앱이 먼저 `setSigningKey`에 넘김 |

5.5.1 지갑 `classifySubmissionFailure`는 판정에 안 써요(Q10 대조만). F2 셋째 군 "공식 오류의 `privateState`를 바로 저장하고 다시 보냄"(M3).
5.5.2 #1746(외부 기여 draft)의 두 오류는 6.0.0에 없어 표 밖이에요. MASTER-PLAN C7대로 나타나면 `name`으로 받아 `needs-decision`(C21 `adoptFromError`가 있으면 `pending`).

## 6. `src/` 요청 (2판 6.1–6.4, 모두 들어옴)

6.1 `beforeSubmit` 사건(B3): `{ kind: 'beforeSubmit'; entry }`, `'submitting'` 지속 저장 뒤·`submitTx` 전에 정확히 한 번. 6.2 `CallNotStoredError`·`SettleResult`의 `chainTime`·`settlesAfter`(B3). 6.3 `call-guard/seal`(B9): `seal`·`unseal`·`deriveKey`·`newSalt`·`PBKDF2_ITERATIONS`·`encode`·`decode`, portable은 사본 없이 이것을 써요. 6.4 일지 항목 `era`와 I37(B8): 시대 차이만으로 버리지 않음. 6.5 `open(spec)`(B7): 3.7의 실린 항목 쓰기. 대안 문장은 지웠어요.

## 7. 끝 기준 연결

| 계약 | 쓰는 갈래 | 끝 기준 |
|---|---|---|
| 0.7·0.9·0.10 | 모든 갈래 | 저장물에 인덱서 id·커서 0, `doctor --bundle`에 세 해시 칸 0, 0.10 표 행동마다 낡은 결정 시험 |
| 1 | C5 vault | V1(META 받아들임 시험 포함)–V4. **V2 = 두 탭 `update()` 50회씩 → 값에 100번 반영, 세대 +100**, 대조군(맨 Level 읽고-쓰기)은 PROBE L4대로 잃음. 소금 경주 재현 0/10(상태), 서명 키 첫 쓰기 경주 0/10(`'include'`), 1.6 = Q4 20/20 |
| 2·3 | C6 portable, C4 명세 | P1(판정 10줄 × "정확히 이 키만"), P3–P6(P6 변이에 "망 검사 빼기"), vault 내보내기를 공식 Level이 가져오는 상호 시험 1개, 조작된 실린 항목 → `unreadable`/`busy` |
| 4 | C8·C9·C13·Q7 lab | `LAB-CONTRACT.md` 3절 |
| 5 | C7 flow, C10·C11 ui | U1(5.1 15줄 + 5.2 10판정 + 5.4 6줄 + 5.5 4줄), U2(15장) |

## 8. vault·portable 불변 (V-I1–V-I24)

표기: 키 k의 상태 `S(k)`, 메타 `M(k)`, `H`는 0.4, `gen(k) = M(k).generation`. "잠금 해제 시점" = vault 연산이 키 잠금을 놓는 때. P1·V1이 시험해요.

| # | 이름 | 불변 |
|---|---|---|
| V-I1 | 메타·상태 일치 | 잠금 해제 시점마다 `M(k).next = ∅ ∧ H(S(k)) = M(k).stateHash`. 끊긴 뒤 첫 접근이 1.2.5로 되돌림 |
| V-I2 | 세대 단조 | `gen(k)`는 줄지 않음. 끝난 쓰기·지우기·가져오기 = +1, 끊긴 쓰기 = +0 또는 +1, 감지된 밖 쓰기 = 감지마다 +1 |
| V-I3 | 계보의 주인 | `M(k).lineage`가 `vaultId.`로 시작 ⇒ 그 계보에 쓰는 것은 이 vault뿐. 남의 계보면 쓰기 전에 1.2.3. `root`는 늘 그대로 |
| V-I4 | 지움 표시 영속 | 생긴 메타는 어떤 vault 연산으로도 없어지지 않음(`clear`·`clearAll`·`rebaseNetwork` 포함). 임시 메타만 예외 |
| V-I5 | 색인 포함 | `cg~index` ⊇ { k : `M(k)` 있음 } |
| V-I6 | META 격리 | `forContract(META)`를 밖에 주지 않음, Level `clearAll()` 호출 0, 앱 계약 공식 내보내기의 `cg~` 줄 0 |
| V-I7 | Level 호환 | 앱 상태 줄은 공식 형식. 같은 `midnightDbName`·`accountId`·비밀번호의 맨 Level이 모든 앱 상태를 읽음 |
| V-I8 | 거부로 잃지 않음 | vault의 `forContract().set`(들어간 호출의 결과가 오는 길)은 Level이 받는 값을 값 때문에 거부 0. 거부는 `foreign-network`·설정 오류뿐, 그때 쓴 것 0. 다른 쓰기는 V-I20 |
| V-I9 | 지우지 않음 | `S(k)`를 없애는 경로 ⊆ {`remove`, `clear`, `clearAll`, `allowDelete`, `rebaseNetwork`}. 망 다름·밖 쓰기·읽기·복호화 실패는 삭제 사유 아님 |
| V-I10 | 비교 후 쓰기 | `importRecord`는 잠금 안 `(gen, H) = expect`일 때만 씀, 아니면 쓴 것 0 |
| V-I11 | 판정 전 확정 | portable은 D를 읽기 전에 1.2.2·1.2.5를 돌림. 판정의 D는 V-I1을 만족 |
| V-I12 | 그 키만 | 가져오기 한 줄이 바꾸는 것 ⊆ { 그 키의 `S`·`M`, 색인, (10이면) 그 키의 일지 항목 하나 }. 1–3·`same`·거부된 7–9·지움 표시 `newer`는 0 |
| V-I13 | 일지 먼저 | 10에서 `guard.open` → `importRecord`. 내보낼 때 일지 → 상태. 실린 항목은 2.2.2 통과분만 |
| V-I14 | 망 묶음 | 백업의 상태·점·항목은 한 `NetworkIdentity`·한 `scope`. 가져오기는 방금 읽은 망 = 백업 망일 때만, 못 읽으면 쓴 것 0 |
| V-I15 | 낡은 결정 없음 | 사람 행동은 0.10 표 조건이 실행 직전 잠금 안에서 전부 참일 때만 |
| V-I16 | 비밀 안 나감 | 상태 평문·서명 키·비밀번호·유도 키가 사건·오류·로그·보고서·`doctor` 묶음·잠금 이름·겉 봉투에 0건. 임시 저장소는 메모리, 끝나면 캐시 비움 |
| V-I17 | 잠금 순서 | guard 호출 잠금(`callLockOf`) → guard 키 → `…:all` → `…:<키>` → `…:index`, 역순 0. 정리가 guard 키를 쥔 채 호출 잠금을 물어보는 것만 예외(두 잠금 다 기다리지 않고 바로 `BUSY`, I18 R5). vault 잠금을 쥔 채 guard 호출 0 |
| V-I18 | 저장 금지 값 | 저장물에 인덱서 id·커서·`startIndex` 0(0.9), 판정에 기기 시계 0(0.8) |
| V-I19 | 있던 값도 센다 | `levelFactory`로 연 저장소에서, 여는 때 저장소에 있던 `(계약, id)`의 상태는 모두 색인에 있거나 `not-adopted`로 말함. 값은 그대로 |
| V-I20 | 못 싣는 값은 쓸 때 거절 | 일지·백업·둘째 사본이 못 담는 값(`uncarried()`, I26 밖)은 `create`·`update`·앱 보기의 쓰기·`importRecord`에서 `JournalValueError`, 쓴 것 0. `set`과, 앱이 `cg.providers`로 직접 넘긴 뒤의 앱 보기 `set`은 저장하고 `not-carried`로 말함(들어간 호출의 결과일 수 있음) |
| V-I21 | 열기만으로 망을 정하지 않음 | 아무것도 안 쓴 저장소는 어느 망의 것도 아님. 망은 첫 쓰기, `record`, `checkNetwork()`, 사본에서 돌아온 값, 받아들인 값 가운데 처음 것이 적음. 그 뒤는 그대로(1.6.1) |
| V-I22 | 비밀번호의 꼴 | 준 글자 그대로, NFC, NFD 순서로 열어 봄. 셋 다 아니면 첫 오류, 쓴 것 0. 저장된 비밀번호는 바꾸지 않음 |
| V-I23 | 통째로 복사한 저장소 | 앱의 쓰기에도 임의의 `by`를 남김. `lineage`가 같아도 앞선 쪽의 길(`past`)에 상대의 걸음이 없으면 `diverged`. 16번 넘게 앞섰거나 옛 판이 쓴 것이면 전처럼 세대로만 봄 |
| V-I24 | 범위 밖 값의 밖 쓰기 | `stateHash = 'opaque'`인 값은 저장소가 돌려준 모양의 해시(`opaqueHash`)를 메타에 둠. 달라졌으면 V-I2의 밖 쓰기로 셈. 백업에는 안 실림 |

## 9. 3.1 메모 (구현이 정한 것, 다섯째 물결)

본문을 다시 쓰지 않고 구현과 다른 곳만 적어요. 근거는 각 갈래의 보고와 코드예요.

### 9.1 vault (C5, `df353a1`)

9.1.1 **`archive(opts)`.** 1.3의 `archive(): Promise<string>` 대신 `archive({ password, includeSigningKeys?, journal? })`예요. `password`는 백업 비밀번호(1.5.2, 저장소 비밀번호와 따로, 매번 받음). `journal`은 앱이 `archive()` **전에** 읽은 대기 일지 항목이고(2.3.2 일지 먼저), 보관되는 키의 `submitting`·`submitted` 항목만 실려요(`vault/vault.ts` `ArchiveOptions`).
9.1.2 **`archive()`는 `'opaque'` 키를 건너뛰어요.** 범위 밖(I26 밖) 값을 가진 키는 싣지 않고 `warning` 사건(`code: 'archive-skipped'`, 건너뛴 개수)을 내요. 0.4(백업·판정은 I26 안)와 같은 규칙이에요.
9.1.3 **1.3.3에 없는 선택 셋.** `locks?`(Web Locks 대신 쓸 잠금. Node에는 `navigator.locks`가 없어 `memoryLocks()`: 프로세스마다 표 하나, 1.2.6.1), `passwordSource?`(`environment()`가 보여 줄 비밀번호 출처, `deviceSecret()`은 알아서 알아봄), `onEvent?`(사건 받기, 처리기가 던져도 쓰기는 안 깨짐).
9.1.4 **제네시스는 열 때, `network()`, 그리고 `unchecked`일 때 다음 쓰기 전에만 다시 읽어요.** 열린 vault가 쓰기마다 읽지 않아요. 망이 바뀐 것은 `network()`나 다음 열기에서 보여요(vault/README 한계 6).

### 9.2 portable (C6, `2eee838…b19bf3d`)

9.2.1 **서명 키 지움 표시 점을 받아들여요.** 지운 서명 키는 산 키 옆에 지움 표시 점(`stateHash: 'absent'`)으로 실리고(`vault.archive()`가 쓰는 꼴), 가져오기는 이 점을 3.3 표(3.3.3)로 판정해요. 지우는 쪽은 `allowDelete` + `seen`이 있어야 해요(`test/logs/portable-P1-verdicts.txt` 마지막 줄).
9.2.2 **서명 키 멤버가 없는 vault면 가져오기가 쓰기 전에 던져요.** 백업에 서명 키가 실렸는데 vault가 `signingKeyMeta`·`listSigningKeys`·`importSigningKeyRecord`(1.3 밖)를 주지 않으면 아무것도 쓰기 전에 오류예요. 지금 vault(`df353a1`)는 이 셋이 없어서, 서명 키가 든 백업은 파일로는 열리지만(2.2.2) 가져오기는 쓰기 전에 멈춰요(`test/logs/portable-realvault.txt` 6·7번). 멤버를 더하는 일은 VAULT3예요.

### 9.3 시작 길의 백업 (R8, `start/backup.ts`)

9.3.1 **`makeBackup()`** = `exportBackup({ password: 복구 코드, includeSigningKeys: true, vault: fromVault(vault), journal, networkId, … })`. 고른 키가 아니라 언제나 전부예요. `skipped`가 있으면 권고가 말하고, 상태를 하나도 못 실으면 파일을 버려요(I51).
9.3.2 **복구 코드가 곧 백업 비밀번호예요**(`XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`, 하이픈 포함 그대로). 그래서 시작 길 없이도 `./portable`의 `importBackup(파일, { password: 코드, … })`로 열려요. 코드는 `vault.record('backup')`에 있어요(I52).
9.3.3 **`restoreBackup(파일, 코드)`** = `importBackup(파일, ctx)`, `choices` 없이. 판정과 거부는 3절 그대로이고, 줄마다의 판정을 권고 하나로 줄여요(I53). `ctx.contracts`는 넘기지 않아요: 시작 길의 파일은 이 앱(같은 이름의 저장소)의 모든 계약이고, 앱은 붙기 전이라 주소 목록을 몰라요. 그래서 같은 계정의 다른 앱이 만든 파일도 열리면 들어와요(다른 계약의 키라 이 앱의 상태를 바꾸지는 않아요).
9.3.4 **잠금:** 호출은 `call-guard-start:<name>:backup`을 함께, 복구는 혼자(`ifAvailable`) 쥐어요. V-I17의 맨 앞이에요: 이 잠금 → guard 호출 잠금 → guard 키 → vault. 3.2.2가 "ui가 막음"이라 한 틈을 시작 길에서는 이 잠금이 막아요.
