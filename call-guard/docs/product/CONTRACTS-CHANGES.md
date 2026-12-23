# CONTRACTS 바뀐 것

- **3.3.3 → 3.3.4 메모**(독립 검토 뒤 마지막 고침, R10, INVARIANTS I47·I51–I53): 바로 아래 절.
- **3.3.2 → 3.3.3 메모**(시작 길의 백업, R8, INVARIANTS I51–I53): 바로 아래 절.
- **3.3.1 → 3.3.2 메모**(출처 `docs/gate3/ACCEPTANCE-RC3.md` F9와 "그대로 남은 것"): 바로 아래 절.
- **3.3 → 3.3.1 메모**(출처 `call-guard-adversarial-review-2026-12-22/REPORT.md` §2 라·바·사): 바로 아래 절.
- **3.2.1 → 3.3 메모**(N1, 사용자 승인 기획 추가안, 출처 FINDINGS 2026-12-22 H1–H4): 바로 아래 절.
- **3.2.1 → 3.2.2 메모**(N3, FINDINGS H8): 바로 아래 절.
- **3.1 → 3.2 메모**(여섯째 물결 구현 뒤, D7): 바로 아래 절.
- **3판 → 3.1 메모**(다섯째 물결 구현 뒤, D6): 바로 아래 절.
- **2판 → 3판**(P1c, FABLE-REVIEW-CONTRACTS 필수 8·권고 14·열린 질문 7·암묵 불변 18 반영): 아래 첫 절.
- 1판(`846b9a5`) → 2판(P1b): 그 아래 절, 그대로 보존.

표기: "2판 조항 → 3판 조항: 무엇이, 왜(검토 번호)". 필 = 필수, 권 = 권고, 문 = 열린 질문.

## 3.3.3 → 3.3.4 메모 (독립 검토 뒤 마지막 고침, R10)

더한 것은 모두 선택 칸이에요. 옛 파일과 옛 부름은 그대로 돼요.

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 2.2·2.3.5 | 백업 안쪽에 `untold?: string[]` | 복구한 기기도 "결과를 못 들은 요청이 있었다"를 말함(I53) |
| 3.1 | 보고서에 `ownFile?`(이 vault가 만든 파일), 줄에 `untold?`. `ownFile`은 `vaultId`로 봐요: 프로필을 통째로 복사한 기기는 서로의 파일을 자기 것으로 봐요(vault/README 한계 8) | 더 옛 파일에 이 기기가 모르는 요청이 실렸는지 가름(I53) |
| 3.7 | `beforeWrite?(keys)`: 파일이 열리고 쓸 키가 정해진 뒤, 첫 쓰기 전에 한 번. 던지면 쓴 것 0 | 끊긴 복구 표시를 그 키에만, 열린 파일에만(I53) |
| 5.1·5.2·5.4 | ui/core와 맞춤: 새 이유(`refused-landed`·`landed-untold`·`wallet-refused`·`refused-until-ttl`·`resent`·`no-wallet-answer`·`hand-over-refused`·`double-landing`), 사용자의 진단 파일 단추, 가져오기에서 기기 값을 묻지 않고 둠, `busy`는 스스로 정리, `absent`는 백업 가져오기 하나 | 문서가 코드보다 낡아 있었음 |

## 3.3.2 → 3.3.3 메모 (시작 길의 백업, R8)

`portable`의 파일 형식·판정·쓰기 순서는 바뀌지 않았어요. 더한 것은 모두 새 칸이라 옛 부름은 그대로 돼요.

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 1.3 새 멤버 | `vault.record<T>(name, fn?)`: 이 저장소를 쓰는 쪽의 작은 기록 한 줄(`cg~r~<이름>`). 제 잠금 하나, 읽고-고치기, 저장소 비밀번호로 암호화. `list()`·`archive()`·백업에 안 나오고 `clearAll()`이 지우지 않아요 | 시작 길의 복구 코드와 "마지막 파일이 담은 것"을 둘 자리. `test/start.backup.ts` |
| 2.3 | `exportBackup`이 `held: Array<{ key, hashes }>`도 줘요: 실은 키마다 상태 해시와, 실린 호출이 있으면 그 다음 상태 해시. 파일에는 없던 것이 들어가지 않아요 | "지금 데이터가 다 든 파일인가"를 상태를 다시 읽지 않고 앎(I51) |
| 3.1 | 보고서 줄에 `why?`(거부 까닭의 이름: `password`·`account`·`network`·`restarted`·`open-call`·`tell-first` 등)와 `carriedHash?`. `detail` 문장은 그대로 | 앱이 문장을 뒤지지 않고 가름(I53의 권고 하나) |
| 1.5.2 | `passwordOk(문자열)`을 `./portable`이 내보냄: Level의 비밀번호 정책을 미리 물음 | 복구 코드를 뽑을 때(I52) |
| 9.3 새 | 시작 길이 이 층들을 어떻게 쓰는지 | `start/backup.ts` |

## 3.3.1 → 3.3.2 메모 (ACCEPTANCE-RC3 F9, 그대로 남은 것)

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 0.5·1.6 | `NetworkIdentity`에 `origin?`(블록 1 해시, I14와 같은 뜻). 둘 다 알 때만 견줌. 머리 줄에 `networkId?`를 늘 적음(오프라인에서 만들어도) | 다시 만든 devnet은 `networkId`와 제네시스가 같음(B1) |
| 1.3.7·1.6.2 | `open()`이 망을 다시 읽고 다른 망이면 `VaultNetworkError`(이전: 읽기라 열림). `checkNetwork()` 새 멤버. 오류 필드 `storedNetwork`·`currentNetwork`(옛 이름·필드도 됨, `code` 그대로) | 시작 길 `join()`이 다른 망 저장소에 붙고 착지한 호출을 저장하지 못함(F9). `test/vault.network.ts` |
| 1.6.1 | 옮기기: 망이 없는 옛 머리 줄은 처음 본 망을, 블록 1이 없는 머리 줄은 그 값을 한 번 적음. 적힌 값은 바꾸지 않음 | rc2·rc3 꾸러미가 쓴 저장소로 확인 |
| 2.1·2.2 | `network.origin?`, 봉투 `kdf`·`it` 검사, 열 때 비밀번호 NFC·NFD 시도. 파일 판은 그대로 2 | e2e f2·f6, `test/portable.envelope.ts` |
| 3.3 2줄 | 블록 1이 다르면 `foreign`. `origin`이 없는 `backup` 파일은 `anchor.chainTime` < 지금 블록 1 시각이면 `foreign` | `test/vault.network.ts` |

## 3.3 → 3.3.1 메모 (REPORT 2026-12-22 §2 라·바·사)

출처: `call-guard-adversarial-review-2026-12-22/REPORT.md` 2절 표의 라·바·사와 그 재현(`regress/side/s3-aba-variants.mjs`, `newsurf/a4-two-vaults.mjs`, `newsurf/b1-portable.mjs`, `newsurf/b2-kill.mjs`). 고치기 전·뒤 표는 `docs/gate3/ACCEPT-PORT3.md`.

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 3.3.0 (라) | 일지가 실리고 R = same일 때 `carried`는 백업 점이 기기 점 그 자체이거나 기기 이력의 뒤 점(위치 `newer`)일 때만. 위치가 `diverged`·`unknown`이면 8·9(`take` 필요), `older`면 7(전과 같음). 이전에는 `older`만 뺐어요 | `portable/import.ts` `carriedOnSame`, `test/portable.verdicts.ts` "REPORT §2 라", `test/portable.realvault.ts` §2 라, 변이 X40 |
| 1.2.6.1 새 (바) | `memoryLocks()`가 프로세스마다 표 하나(같은 객체)를 돌려줌. 이전에는 부를 때마다 새 표라 vault마다 따로 부르면(README Node 줄) 한 저장소에서 `create()` 둘 다 성공, `update()` 잃음(20/20) | `vault/locks.ts`, `test/vault.unit.ts`·`test/vault.open.ts` #15, `vault.open` 변이 "부를 때마다 새 잠금 표" |
| 1.2 `KeyMeta`·1.3.2.1·3.3.6 ③·3.5 첫 줄 (사) | 새 키를 되돌린 지움 표시에 `undone: true`. R은 그것을 기록 없음(`fresh`)으로 읽고, `fresh`의 `expect`는 그 지움 표시. vault `importRecord('copy')`는 지움 표시에만 `undone`을 받고 다른 쓰기는 지움. 이전에는 다음 판정이 `older`라 그대로 다시 가져와도 안 끝나고, 그 보고서는 `applied: 'all'`이라 했어요 | `portable/relation.ts`, `portable/import.ts`, `portable/vault-port.ts`, `vault/vault.ts` `importInto`·`withHash`, `test/portable.verdicts.ts` "REPORT §2 사", `test/portable.kill.ts` §2 사(SIGKILL 12곳), 변이 X41–X45 |
| 3.3.6 ④ | 바꾸지 않음. `'all'`은 "정한 키 다 씀"이고, 거부된 줄(`refused`)은 `needs`로 보여요. 사의 거짓 `'all'`은 되돌린 키가 `older`로 거부된 탓이라, 그 키가 `fresh`로 써지면서 사라졌어요 | 위 시험의 `applied` 단정 |

## 3.2.1 → 3.3 메모 (N1: 조용한 새 비밀 막기)

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 1.3 `interface Vault` | `open(addr, id, { check? })`·`create(addr, id, initial)` 추가, `update`에 네째 인자 `{ mustExist? }` | `vault/vault.ts`, `vault/errors.ts`(`VaultStateMissingError`·`VaultStateExistsError`·`VaultStateMismatchError`) |
| 1.3.7 새 | 열기는 없으면 오류(만들지 않음), 만들기는 있으면 오류(덮어쓰지 않음), 체인 비교는 앱이 `check`를 줄 때만, `update` 기본은 0.1 그대로(호환), 공식 멤버 그대로 | lab 장면 28 재현(`test/logs/n1-repro.txt`: 공식 예제식 join은 vault 위에서도 80/80칸 오류 없이 새 비밀) → 고친 뒤(`test/logs/n1-fix.txt`), `test/logs/vault-open.txt` |
| 편입 규칙 | ① `findDeployedContract`·`initialPrivateState`·PrivateStateProvider ② 6.0.0이 오류 없이 저장(5253행) ③ lab 재현(장면 28) ④ 실행 중 `open`이 멈춤 | 사용자 승인 편입 규칙 넷 |

## 3.2.1 → 3.2.2 메모 (N3, FINDINGS H8)

출처: `call-guard-hidden-errors-2026-12-22/FINDINGS.md` H8(example-bboard 가져오기가 백업의 계약 주소를 무시하고 지금 칸에 쓰고, 충돌하면 중간에 멈춰 일부만 씀) → N3(고쳐서 채택). 남의 백업 형식(`Uint8Array`가 객체로 바뀐 것)을 고쳐 들이는 일은 범위 밖이에요.

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 3.1 `ctx` | `contracts?`(앱이 가져올 계약 주소, 대상 칸) 더함. 주소 꼴이 아니면 판정 전에 던짐 | `portable/import.ts` `judge` |
| 3.3 2줄 | `foreign`에 "그 키만" 조건 둘: `ctx.contracts` 밖의 계약, vault 메타의 `key` ≠ `keyOf(백업 주소, id, scope)` | `judgeOne`, `portable/vault-port.ts` `pick`(상태 메타의 `key`를 넘김) |
| 3.3.5 새 | 대상 칸 규칙과 한계(빈 칸은 port 검사가 볼 것이 없음) | `test/portable.verdicts.ts` N3 (가) 두 시험 |
| 3.3.6 새 | 전부 아니면 전무: 쓰기 전 다시 읽기, 순서(기기 키 → 새 키 → 실린 호출), 첫 실패에서 멈추고 쓴 키 되돌리기, `outcome` 셋(`not-written`·`undone`·`undo-failed`), 보고서 `applied` | `importBackup`, `test/portable.verdicts.ts` N3 (나) 세 시험, `test/portable.realvault.ts` N3 |
| 시험 3.7 두 개 | "`guard.open` 뒤에 끊김" 준비를 s1만 담은 백업으로 바꿈. 실린 호출이 이제 마지막이라, 모든 키를 막는 `importRecord`는 s2에서 먼저 멈춰 일지가 안 생겨요. 판정과 단정은 그대로예요 | `test/portable.verdicts.ts` 3 busy 두 시험 |

## 3.2 → 3.2.1 메모 (DOCFIX)

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 3.3 10줄·3.3.0 새 | 10줄 조건에 "단 3.3.0" 더하고, 예외를 본문에 올림: 일지 실림 + R = same이라도 백업 점이 기기 계보·세대보다 뒤면 `carried`가 아니라 `older`(`allowRollback` 필요, 실린 호출은 안 씀) | `portable/import.ts` `judgeOne`(E2E f1), `docs/BACKUP-FORMAT.md` 5절. 코드는 그대로고 문서만 맞췄어요 |

## 3.1 → 3.2 메모

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 1.3 `interface Vault` | `signingKeyMeta`·`listSigningKeys`·`importSigningKeyRecord` 추가, `importRecord`의 `point` 형을 구현대로 `Omit<KeyMeta, 'next' \| 'updatedAt'>`로 | `vault/vault.ts` 61–69행, 9.2.2의 "서명 키 멤버"를 본문에 올림 |
| 1.3.2.1 새 | 잘못된 `mode`는 `InvalidArgumentError`·쓴 것 0, `copy`의 `stateHash` 불일치·`rollback`의 기기 기록 없음도 같은 오류 | `vault/vault.ts` `importInto` |
| 1.3.6 새 | 서명 키 점 멤버 셋의 동작(잠금·순서·`'off'` 거부) | `vault/README.md`, `test/vault.unit.ts` |

## 3판 → 3.1 메모

| 조항 | 바뀐 것 | 근거 |
|---|---|---|
| 3.3 3줄 `busy` | "단 `id`가 실린 항목과 같으면 아님" → "단 같은 id이고 같은 호출이면 아님(I42 ①)". 같은 id라도 내용이 다르면 다른 호출이라 `busy` | I42, 갈래 보고 |
| 9.1.1 새 | `archive(opts)` = `{ password, includeSigningKeys?, journal? }` | vault 보고 이탈 1 |
| 9.1.2 새 | `archive()`가 `'opaque'` 키를 건너뛰고 `archive-skipped` 경고 | vault 보고 이탈 2 |
| 9.1.3 새 | `createVault`의 선택 `locks`·`passwordSource`·`onEvent` | vault 보고 이탈 3 |
| 9.1.4 새 | 제네시스 다시 읽기는 열 때·`network()`·`unchecked`일 때만 | vault 보고 이탈 4 |
| 9.2.1 새 | 서명 키 지움 표시 점 받아들임 | portable 보고 |
| 9.2.2 새 | 서명 키 멤버 없는 vault면 가져오기가 쓰기 전에 던짐 | portable 보고 |

## 2판 → 3판

### 필수 수정 대응

| 검토 | 3판 조항 | 바뀐 것 |
|---|---|---|
| 필1 공식 가져오기 구현 불가 | 1.3 표 `.exportPrivateStates`·`.importPrivateStates`, 2.2.2 | 임시 저장소 없이 Level에 위임. 가져오기 = `…:all`(exclusive) 안 ① 색인된 키 1.2.5 ② 위임 ③ 색인된 키 `H` 전후 비교 → 같은 계보 세대 +1 ④ 새 id는 첫 접근 때 1.2.2(`list()`는 그때까지 못 봄). 2.2.2에 id 집합 확인법(임시 가져오기 `imported` = 지움 표시 아닌 `points` 수, id마다 `get ≠ null`) |
| 필2 I26 거부로 유실 | 0.4, 1.3 표 `.set`, 2.3.1, 3.5, 5.4, `environment().opaqueKeys`, V-I8 | 거부 삭제. 범위 밖 값은 저장하고 `stateHash: 'opaque'`, 세대는 셈. 백업에서만 `skipped: 'outside-range'`. 판정에서 `'opaque'`는 어떤 값과도 다름 |
| 필3 쓰기 순서 빈칸 넷 | 0.4 `H`, 1.2 `KeyMeta.next`·`ProvisionalMeta`, 1.2.1, 1.2.4, 1.2.5, 1.3.2 | ① `H(S)`(`'absent'`·`'opaque'`) 정의, 지움 표시 = `'absent'`, `set(null\|undefined)` = 지우기 ② `next = { meta: 완성된 다음 KeyMeta, via }`, 첫 쓰기는 임시 메타 ③ 풀기 세 갈래(둘 다 참이면 마저) ④ `importRecord`도 같은 순서 ⑤ 색인 → 메타(`next`) → 상태 → 확정, 색인 ⊇ 메타(V-I5) |
| 필4 판정표 빈칸 넷 | 3.2.2, 3.5 첫 줄, 1.3.2 `'rollback'`, 3.3 표 6·3, 2.2.2, 2.3.3 | ① 판정 전 `vault.meta()`로 1.2.2·1.2.5 전체, `fresh` = 그 뒤에도 메타·상태 없음 ② 되돌리기 `ancestry = [기기 점, B 점, …B.ancestry]`, `root` 유지 ③ 지움 표시 `newer`는 `allowDelete` 없이 안 씀 ④ 실린 항목 검증 7조건, 내보내는 키 항목만, `points`에 없는 키 항목 → `busy` |
| 필5 0.10과 실제 API | 0.10 표, 0.10.1, 1.3 `rebaseNetwork(seen)`, `VaultHeader.archived`, 1.6.3 | 행동별 표(`resolve`/`discard({ id })` 실물 모양과 본체 규칙/가져오기 선택/`rebaseNetwork { network, archivedBackupId }`). `archive()`가 `archived = { backupId, at, digest }`, 못 읽으면 쓴 것 0 offline |
| 필6 `failed` 이중 착지 | 5.1(15줄), 5.1.1, 5.5 첫 두 줄, 5.2.1(U2 15장), 7절 | `failed` 줄·화면 삭제. `FailEntirely` = `pending.failed-until-ttl` → `dropped.failed`. 5.5는 `reconcile()`로 넘김(일지 없으면 `halted.unguarded-call`) |
| 필7 Web Locks가 L4 못 닫음 | 1.0 (가), 1.3 `update()`, 1.3.1, 7절 V2, LAB 2.3·장면 12 | `update(addr, id, fn)` 추가. 1.0 (가) = 두 줄 일관성 + `update()`의 읽고-고치고-쓰기. V2 = 두 탭 `update()` 50회씩 → 100번 반영·세대 +100, 대조군은 L4대로 잃음. "`set`만 쓰는 앱 경주는 못 막음"을 README 한계로 |
| 필8 서명 키 소금·임시 저장소 | 1.3.3, 1.3.4, 1.4.2, 0.1, 7절 | `'include'`면 초기화 때 `getSigningKey(META)`로 서명 키 하위 저장소 소금도 정함(끝 기준 0/10 추가). 임시 저장소 = `levelFactory`의 한 `MemoryLevel`(디스크 0, "다음 `createVault`가 치움" 삭제), `finally`에 `invalidateEncryptionCache()`. `memory-level` 의존성은 조정자 승인 |

### 권고 대응

| 검토 | 3판 | 처리 |
|---|---|---|
| 권1 `clear`·`clearAll` | 1.3 표 | 계약마다 Level `forContract().clear()` + 색인 키 지움 표시, `clearAll` = 색인의 계약 전부 |
| 권2 잠금 순서 | 1.2.6, 3.2.2, 3.7, V-I17 | 여러 키 연산은 `…:all`(exclusive) 하나, vault 잠금을 쥔 채 guard 호출 0, 판정은 밖·비교는 `importRecord` 안 |
| 권3 내보내기 읽는 순서 | 2.3.2, V-I13 | 일지 먼저, 그다음 메타·상태 |
| 권4 `deviceSecret` | 1.5.1, 5.4 | base64url, 정책 거부면 다시 뽑음. 단 `validatePassword`는 Level의 공개 export가 아니라(설치본 `index.d.ts` 189–190행) 메모리 임시 공급자로 `get` 한 번 돌려 확인하는 방식으로 바꿈. `device-secret`이면 ui가 늘 표시 |
| 권5 백업 비밀번호 | 1.5.2, 2.1.2, 2.2 `v: 2` | 같은 이유로 `validatePassword` 직접 호출 대신 봉인 전 임시 저장소 공식 내보내기(같은 비밀번호)가 정책을 통과해야 함. 안쪽 `v` = 겉 `v` 확인 |
| 권6 0.7과 해시 | 0.7, 7절 | 해시는 앱 안 사건·오류에만, 지속 로그·보고서·`doctor` 묶음·원격 수집 0, `doctor --bundle` 세 칸 지움을 끝 기준에 |
| 권7 읽기 전용에서 풀기 | 1.2.5 끝 | `foreign-network`에서도 1.2.5 허용 |
| 권8 파일 전체 판정 모양 | 3.1 | `key` 없는 한 줄 |
| 권9 `InvalidArgumentError` 출처 | 1.3 표 | `@midnightntwrk/midnight-js-protocol/errors` |
| 권10 장면 수와 L7 | LAB 3.1 | 17·18은 L7 셈 밖, L7 문장은 조정자 몫 |
| 권11 이동 모드 삭제 | 1.2 `VaultHeader.moving`·1.2.7·1.3 `markMoving`/`cancelMove`·2.3.4·`kind: 'move'`·3.3 표 3·3.6 삭제 | COMPLETION-CRITERIA-V2 자르는 순서 셋째와 맞음. 빈 기기 가져오기는 늘 `sourceMayContinue: true`. 장면 14 이름은 고정이라 유지 |
| 권12 `private-outbox`·#1746 줄 | 5.4 아래 한 줄, 5.5.2 | 표에서 뺌. **#1746은 한 줄로 남김:** MASTER-PLAN C7이 "#1746의 두 오류, 있으면 받음"을 요구해서 완전 삭제는 계획과 어긋남 |
| 권13 전원 차단 한계 | 1.0 README 한계 | V1 80/80 밖이라고 명시 |
| 권14 공식 형식 가져오기 뒤끝 | 1.3 표 아래 | 기기마다 새 root → 나중 판정 `diverged` |

### 열린 질문의 답 채택

| 문 | 3판 |
|---|---|
| 1 키별 판정용 임시 Level | portable 전용 메모리 임시 저장소(1.3.4), vault 자체 내보내기·가져오기엔 안 씀 |
| 2 META 주소·`next` 순서 | 6.0.0 확인 문구, V1 고정 시험(1.1.2), 순서는 필3 |
| 3 `passphrase` 기본·지갑 서명 제외 | 1.5.1, 이유 셋 적음 |
| 4 `failed` 화면 | 없음, U2 15장 |
| 5 vault 값 범위 | 필2(`'opaque'`) |
| 6 `beforeSubmit` | `src/`에 들어옴: `'submitting'` 지속 저장 뒤·`submitTx` 전 한 번(`open()`도), 기다리지 않는 사건(5.1.4) |
| 7 크기 | 4절을 `LAB-CONTRACT.md`로 뗌(아래 크기) |

### 그 밖

| 2판 | 3판 | 바뀐 것 |
|---|---|---|
| 0.2 "합쳐지기 전엔 가짜로" | 0.2 | 0.1.1-rc1이 `src/`에 있어 실물로 시험. `discard` 실제 옵션 모양, `open(spec)`, `era` 더함 |
| 6.1–6.4 요청 + 대안 | 6 | 넷 다 들어옴(B3 `beforeSubmit`·`chainTime`/`settlesAfter`, B9 `call-guard/seal`, B8 `era`/I37) + B7 `open(spec)`. 대안 문장(`portable/seal-compat.ts` 등) 삭제 |
| 3.7 ① `journal.create(entry)` | 3.7 ① `guard.open({ …, id, prevHash, phase: 'submitted' })` | 공개 `open()`이 일지 항목을 guard 규칙(I3·I21·I26–I28·망·소유자)대로 씀. `open()`은 `era`를 guard 것으로 적으므로 실린 항목 `era` ≠ guard 시대면 3.3 표 3 `busy`(I37) |
| 3.1 `ctx.journal` | 3.1 | 뺌(일지는 guard를 거쳐서만) |
| 5.1 `pending` 남은 시간 "6.2" | 5.1 | `settlesAfter − chainTime` |
| 4절 lab | `LAB-CONTRACT.md` | 떼어 냄. 장면 12 합격을 guard 경로에 맞게(겹친 호출 `busy`, 잃은 쓰기 0), 장면 18은 I37로 완전한 단정(6.4 대기 문장 삭제) |
| — | **8절 새** | 암묵 불변 V-I1–V-I18 표(검토 6절, 형식 표기) |
| 7절 V2 = 장면 12(세대 +50) | 7절 V2 = `update()` 100회 | **COMPLETION-CRITERIA-V2의 V2 문장("50회 → 세대 50")과 달라짐. 그 문서 갱신은 조정자 몫** |

### 크기

`CONTRACTS.md` 31,951 → 34,326바이트, `LAB-CONTRACT.md` 약 6 KB 새로. 검토의 어림(약 28 KB)은 8절(불변 표, 약 3.3 KB)을 넣기 전 값이고, 필수 수정 증가분도 어림보다 컸어요. 판정 규칙은 줄이지 않았어요(검토 문7 권고).

---

## 1판(`846b9a5`) → 2판

작성: P1b, 2026-12-21. 입력: PROBE-W0(P0), FABLE-MIDNIGHT-QUEUE M1–M7(+Q4·Q7), FABLE-81654d1(C2 줄, I32 조임, 비공개 작업함 판정), 설치본 midnight-js 6.0.0·dapp-connector-api 4.1.0의 `.d.ts`.
표기: "1판 조항 → 2판 조항: 무엇이, 왜". 그대로 둔 것은 맨 끝에.

### 0. 공통 규칙

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 0.1 | 0.1 | 공식 패키지도 공개 export만 | vault가 Level을 감쌈 |
| 0.4 | 0.4 | vault도 I26 밖 값을 거부(Level superjson보다 좁음, B5를 따라 넓어짐) | Level은 `Map`·`Buffer`도 받지만 일지·해시는 I26 |
| 0.5 | 0.5 | 줄임. `identifierVersion` 언급은 0.9로 옮김 | — |
| 0.6 (일지 봉투로 vault 암호화, 12자) | 0.6 + 1.5 | 상태 본문은 공식 Level 암호화, 백업 안 상태는 공식 `PrivateStateExport`, 겉 상자만 일지 봉투 v3. 비밀번호 규칙은 공식 `validatePassword`(16자+) | M1·M2, PROBE 6.3 |
| 0.7 | 0.7 | vault 메타(상태 해시)도 밖으로 안 나감 | 해시 사전 공격 |
| — | **0.9 새** | 인덱서 id·커서 저장 금지, 기준점은 제네시스·높이·블록 해시뿐 | M7 |
| — | **0.10 새** | 낡은 결정 금지: 모든 사람 행동(`drop` 포함, `discard`·`allowRollback`·`take`·`rebaseNetwork`)이 저장 해시를 비교하고 "지금도 사람이 정할 일"일 때만 진행 | FABLE-81654d1 3절 I32 조임 |

### 1. vault

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 1 제목 "vault 레코드" | 1 "공식 Level을 감싸는 얇은 층" + **1.0 새** | 자체 IndexedDB 저장소 → `levelPrivateStateProvider` 감싸기. 더하는 것 다섯(잠금, canary, 세대·계보, 망 기준점, `environment`) | PROBE-W0 6.1, M1 |
| 1.1 표(IndexedDB `meta`/`states`/`keys` 저장소, `salt`를 `add()`) | 1.1.1–1.1.2 | 전부 Level 안. 앱 상태는 앱 계약에 공식 그대로, 메타는 고정 주소 `META`의 `cg~canary`·`cg~vault`·`cg~index`·`cg~m~`·`cg~s~` 줄. 소금은 Level이 가짐 | Level을 그대로 써야 vault를 빼도 읽힘 |
| 1.1.1 | 1.2 `VaultHeader` | `vaultId`를 `cg~vault`에 | — |
| 1.2 `VaultRecord`(상태 + 메타 한 덩어리) | 1.2 `KeyMeta` | 상태와 메타 분리, `contractAddress`·`privateStateId`·`state` 칸 없앰, `next`(쓰는 중)·`outsideWrites` 더함, `v: 2` | Level은 줄 단위라 상태와 메타가 따로 저장됨 |
| 1.2.1 | 1.2.1 | 지움 = 상태 줄 삭제 + 메타 지움 표시 | 같은 뜻, 저장 방법만 |
| 1.2.2 | 1.2.2 | **받아들이기** 더함: vault 전부터 쓰던 Level 상태에 메타 생성(`adopt`) | 기존 Level DApp에 끼우기 |
| 1.2.3 | 1.2.3 | 그대로 | — |
| 1.2.4 (IndexedDB 한 트랜잭션 `durability: 'strict'`, 세대 비교) | 1.2.4–1.2.6 | Level은 한 트랜잭션을 못 주니 `next` 표시 → 상태 쓰기 → 확정의 순서와 풀기 규칙. **vault 밖 쓰기** 감지(지우지 않고 세대 +1, `warning`). 잠금 이름 세 층(`:all` shared/exclusive, `:<키>`, `:index`) | PROBE L4(잠금 없음 유실), Level 줄 단위 쓰기 |
| 1.2.5 | 1.2.7 | 번호만. 망 다름은 1.6으로 연결 | — |
| 1.3 `export/importPrivateStates` → `VaultUsePortableError` | 1.3 표 | **공식 형식으로 구현**: 임시 Level에 옮겨 공식 내보내기, 가져오기는 공식 `conflictStrategy`대로 키마다 vault 쓰기 | M1 "멤버 전부를 채움", M2 |
| 1.3 `export/importSigningKeys` → `VaultUsePortableError` | 1.3·1.4 | `'include'`면 공식 방식, `'off'`면 위임 | M1 |
| 1.3 `clearAll` | 1.3 | Level `clearAll`을 부르지 않고 키마다 지움 표시 | 메타 보존 |
| 1.3 추가 면 | 1.3 추가 면 | `importRecord(key, state, point, …)`로 모양 바꿈, `adopt`·`network`·`archive`·`rebaseNetwork`·`changePassword`·`changeSigningKeysPassword` 더함, `environment`에 `network`·`passwordSource` | Q4, Level 멤버 위임 |
| 1.3.1 | 1.3.1 | `state = null`(지움 표시) 더함 | — |
| 1.3.2 `createVault({ name, password, scope? … })` | 1.3.2 | `accountId`(= Level `accountId` = scope, 필수), `networkId`·`indexerUri|chain`·`levelFactory` 더함. **canary**: `:all` 잠금 안에서 처음 열 때 `cg~canary`를 써서 Level 소금을 한 탭만 만듦 | PROBE L3 |
| — | **1.3.3 새** | 임시 Level(`call-guard-stage:<uuid>`): 공식 내보내기·가져오기가 계약 단위라 키를 고르는 칸 | 공식 API 모양 |
| 1.3.3 | 1.3.4 | 번호만, `scope = accountId` 명시 | — |
| 1.4.1–1.4.3 | 1.4.1–1.4.2 | 합침. 서명 키 백업은 공식 `SigningKeyExport` | M2 |
| — | **1.5 새** | 비밀번호 출처: 필수 공급자, 출처 셋(`passphrase` 기본 권고, `device-secret` 도우미 = 기기 안 보호 0이라고 명시, `app`). 지갑 서명 파생은 이번 판 없음. 백업 비밀번호는 따로 | PROBE 6.3 "비밀번호가 진짜 문제" |
| — | **1.6 새** | 망 기준점: 열 때 genesis 비교, 다르면 `foreign-network`(읽기만, 지우지 않음), `archive()`·`rebaseNetwork` | Q4, 0.5 |

### 2. 백업 형식

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 2.1 겉 `v: 1` | 2.1 `v: 2` | 1판 `v: 1`은 `unreadable`(배포된 적 없음) | 안쪽 모양이 바뀜 |
| 2.1.1 | 2.1.1 | 공식 내보내기를 상자 **안에** 넣는 이유(기준점과 묶음) 추가 | M2 |
| 2.1.2 | 2.1.2 | 1판의 깨진 참조 "2.1.3"을 바로잡음(3.3 표 1번 줄도) | — |
| 2.2 `records: VaultRecord[]`, `signingKeys?: SigningKeyRecord[]` | 2.2 `contracts[]: { contractAddress, export: PrivateStateExport \| null, points: KeyPoint[] }`, `signingKeys?: { export: SigningKeyExport, points }` | **봉투 = 공식 내보내기 + 곁다리(계보 점, 대기 일지, 기준점)**. 공식 내보내기가 출처 계약을 안 적어서 계약 주소를 곁에 둠. `kind`에 `'archive'` | M2, 6.0.0 `.d.ts`("An export does not record the contract") |
| 2.2.2 | 2.2.2 | 풀린 공식 내보내기의 id 집합·해시가 `points`와 같아야 함 | 곁다리와 본문 일치 |
| 2.3.1 | 2.3.1 | 계약마다 임시 Level을 거쳐 공식 `exportPrivateStates` | M2 |
| 2.3.3–2.3.5 | 2.3.3–2.3.5 | "공식에 없는 것이 이것과 기준점" 명시, `foreign-network`면 `archive`만(2.3.5 새) | M2, Q4 |

### 3. 가져오기 판정표

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| — | **3.1.1 새** | 상태는 공식 `importPrivateStates`로 임시 Level에 푼 뒤 키마다 판정. 공식 `conflictStrategy`와의 대응 표기. 키마다 다른 판정 때문에 공식 전략에 바로 맡기지 않음 | M2(조정: 아래 열린 질문 1) |
| 3.3 표 3 `busy` | 3.3 표 3 | vault가 `foreign-network`도 busy(먼저 `archive()`) | Q4 |
| 3.3.1 | 3.3.1 | 0.10의 두 조건(값이 같음 + 다시 구한 판정이 같음) | I32 조임 |
| 3.3.4·3.3.5 | 3.3.4 | 합침 | 크기 |
| 3.5 | 3.5 | `D`는 기기 메타, `next`가 남아 있으면 먼저 풂 | 1.2.5 |
| 3.6.1–3.6.4 | 3.6 | 한 문단으로 합침, vault 밖 쓰기(1.2.5)도 같은 한계에 넣음. `unknown`이 복제 흔적에만 남는 1판 결정은 그대로 | — |
| 3.7.1–3.7.3 | 3.7 | 한 문단으로 합침, 내용 같음 | 크기 |

### 4. lab

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 4 제목 16장면 | 4 18장면 | — | M4 |
| 4.1.2 대상 다섯 | 4.1.2 여섯 | **`official-best`**(공식 Level + 일반 SDK + 공식 내보내기·가져오기) 더함, `call-guard` 대상은 공식 Level 위 | M4, Q7 |
| — | **4.1.3 새** | `journal-c` 강도 조건(모든 거래 id·후보·이전 값·TTL, 체인 확인·만료·이미 저장 확인), 옛 C 금지 | FABLE-81654d1 C13 |
| 4.1.3 칸 결과 여섯 | 4.1.4 여덟 | `unverified`(주입 지점 미도달), `incomplete`(판정 값 없음·읽기 실패) 더함 | FABLE-81654d1 R-6 |
| 4.1.4 | 4.1.5 | **L7 문장** "공식 최선 군은 어느 장면에서 잃는지 그대로 보고", 공식 최선이 지킨 장면은 vault 이득으로 안 셈 | M4 |
| 4.2 1–16 | 4.2 1–16 | 이름·주입·단정 그대로(문장만 줄임). 감싸지 않은 Level이 12번에서 잃는다는 대조는 7절 V2에 | PROBE L4 |
| — | **4.2 17 `network-restart`** | genesis 바뀜 → `foreign-network`, 쓰기 거부, 지운 것 0 | M4, Q4 |
| — | **4.2 18 `ledger-era-mismatch`** | ledger 시대 바뀜 → 시대만으로 버리지 않음(6.4 전에는 자동 삭제 0만) | M4, Q3 |
| 4.2.1 | 4.2.1 | 주입 없는 기준 회차 `<대상>/baseline` 더함 | 4.2.2 |
| — | **4.2.2 새** | 공통 상황 4개 → 장면 이름 대응(정상=baseline, 응답 유실=4·9, 노드 미도달=3, 저장 후 종료=7·13) | FABLE-81654d1 C2 줄 |

### 5. ui

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 5.1 표 15줄, "보이는 것" 칸 | 5.1 표 16줄 | **`failed` 새**(TxFailedError FailEntirely), `submitting` 입력을 `beforeSubmit` 사건으로, `checking`에 낡은 결정, `halted`에 배포 오류. "보이는 것" 칸은 문구 표로 옮김(1판 문구가 출발점, 5.1.3) | M3, 크기 |
| 5.1.1 | 5.1.1 | "다시 하기"에 `failed` 더함 | 체인 효과 없음 확인 |
| 5.1.3·5.1.4 | 5.1.3·5.1.4 | 문구 키 `상태.이유`, guard 결과가 5.5보다 우선 | 5.5 |
| 5.2 표 "최종 사용자에게" 칸 | 5.2 표 | 문구 칸을 문구 표로(`foreign`·`sourceMayContinue` 문구만 남김) | 크기 |
| 5.2.1 U2 15장 | 5.2.1 16장 | `failed` 화면 하나 더함 | 열린 질문 4 |
| 5.2.2 | 5.2.2 | `rebaseNetwork` 더함, 0.10 연결 | Q4 |
| — | **5.4 새** | 이 기기의 비공개 상태(`vault-locked`·`present`·`absent`·`unreadable`·`recovering`·`foreign-network`), `absent`면 "원래 기기 또는 백업, 다시 투표·새 값 만들기 권하지 않음". **`private-outbox` 줄은 "나중(E5 뒤 재검토)"으로만** | FABLE-81654d1 C2 줄·5절, 1.5, 1.6 |
| — | **5.5 새** | 공식 오류 입력: `TxFailedError`(code로), 커넥터 `InsufficientFunds`, `Ledger8UnconfirmedError`·`Ledger8NotStoredError`, #1746 오류 둘(미병합). `classifySubmissionFailure`는 대조만, F2 셋째 군 | M3, Q10 |

### 6. src 요청

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 6.1 `submitting` 사건 | 6.1 `beforeSubmit` 사건 | 이름을 #1746 `beforeSubmit`에 맞춤(B3 이름 변경 요청) | M3 |
| 6.3 봉인·코덱 공개(주인 S/조정자) | 6.3 | **B9로 갈래 S에 요청**하는 것으로 정함(P1 열린 질문 1의 답). 대안 사본은 `vault/`가 아니라 `portable/`에(vault는 이제 봉인을 안 씀), B9가 오면 사본 삭제 | 지시 3 |
| — | **6.4 새** | 일지 항목에 ledger 시대(Q3 요청 (라)) + 대안 | 장면 18 |

### 7. 끝 기준

| 1판 | 2판 | 바뀐 것 |
|---|---|---|
| 1 → V1–V4 | V2 = 장면 12, canary = PROBE L3 재현 0/10, 1.6 = Q4 20/20 | PROBE·Q4 |
| 2·3 | 공식 Level과의 상호 시험 1개 더함 | M2 |
| 4 장면 16 × 10 | 대상 6 × 장면 18 × 10 | M4 |
| 5 U1 15줄·U2 15장 | U1 16 + 10 + 6 + 4, U2 16장 | 5절 |
| — | 0.9·0.10 줄 새 | M7, I32 |

### 그대로 둔 1판 결정

- 판정 10종과 순서, 상태 관계 R 표, `unknown`을 복제 흔적(같은 계보·같은 세대·다른 해시, 16개 넘는 갈라짐)에만 남김.
- 사용자 선택마다 `seen`(이제 0.10으로 모든 운영자 행동에 일반화).
- 서명 키 기본 꺼짐과 `signingKeyDelegate` 필수 규칙(배포 뒤 `setSigningKey` 때문).
- 백업 겉 네 칸, 망 식별자 `{ networkId, genesis }`, 대기 일지 싣기와 판정 10 순서, `busy`의 3.7 예외.
- 장면 1–16의 이름과 단정.
