# PROBE-Q1: 공식 비공개 상태 내보내기·가져오기 실측 (queue Q1, M1·M2의 전제)

작성: P0b 갈래, 2026-12-20(UTC). `src/`는 고치지 않았어요. 실제 Chromium(chromium-1243) + 공식 `@midnightntwrk/midnight-js-level-private-state-provider` 6.0.0(`browser-level` = IndexedDB) + 가짜 SDK·가짜 인덱서. devnet 거래 없음. 로그: `test/logs/probe-Q1-run1.txt`. 다시 돌리기: `PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/probe/q1-run.ts`(하네스 `q1-run.ts`·`q1-page.ts`, `page.ts`에는 훅 한 줄 추가).

## 0. 결론 먼저

1. **4.1.0 참조와 6.0.0 실물은 다릅니다.** 내보내기·가져오기는 `PrivateStateProvider`가 아니라 **`provider.forContract(addr)`가 돌려주는 `ContractPrivateStates` 뷰의 멤버**예요(계약 하나씩). `setContractAddress`는 없어요. 서명 키 계열은 provider 쪽에 남아요(계정 전체).
2. **상태 내보내기에 서명 키는 없어요.** 서명 키는 `exportSigningKeys()`로 따로(`format: 'midnight-signing-key-export'`), 계정의 모든 계약 키가 한 파일에 들어가요.
3. **암호화돼 있어요.** AES-256-GCM, 키는 비밀번호 + 파일마다 새로 뽑는 32바이트 소금(PBKDF2-SHA256 600,000회 = 암호문 판 v2). 비밀번호는 기본이 저장소 비밀번호, 옵션 `password`로 따로 줄 수 있어요(16자 이상 등 정책 적용).
4. **새 프로필·새 저장소에 가져오면 복원돼요.** 상태는 형(bigint, Uint8Array, Date, Map, Set, Buffer)까지 같게, 서명 키는 `importSigningKeys`를 따로 해야 돌아와요.
5. **M1 판정: "감싼다".** 공식 저장소가 내보내기·가져오기·암호화·비밀번호 교체를 이미 갖고 있고 이번 측정에서 그것들이 브라우저에서 모두 동작했어요(자체 IndexedDB 저장소를 만들 이유 없음). 단 아래 7절의 빈틈은 감싸는 층이 메워야 해요.

## 1. (5) 6.0.0 멤버 목록 대 4.1.0 참조

런타임(`X1`)과 `midnight-js-types` 형 정의에서 같이 뽑았어요.

| 위치 | 6.0.0 실물 | 4.1.0 참조(큐 문서)와 다른 점 |
|---|---|---|
| `provider` | `forContract`, `clearAll`, `setSigningKey`, `getSigningKey`, `removeSigningKey`, `clearSigningKeys`, `exportSigningKeys`, `importSigningKeys` (+ Level 전용: `changePassword`, `changeSigningKeysPassword`, `invalidateEncryptionCache`) | 상태 내보내기·가져오기가 여기 없음. `setContractAddress`·`get`·`set`도 없음 |
| `provider.forContract(addr)` | `contractAddress`, `get`, `set`, `remove`, `clear`, **`exportPrivateStates`**, **`importPrivateStates`** | 새 층. 주소는 소문자로 비교 |
| 모듈 | `migrateToAccountScoped`(함수), `StorageEncryption` | 같음 |

옵션·결과 형: `ExportPrivateStatesOptions { password?, maxStates? }`, `ImportPrivateStatesOptions { password?, conflictStrategy?: 'skip'|'overwrite'|'error'(기본), maxStates? }`, `ImportPrivateStatesResult { imported, skipped, overwritten }`, 상한 10000. 서명 키는 `maxKeys`.
`PrivateStateExport = { format: 'midnight-private-state-export', encryptedPayload(base64), salt(hex 64자) }`. 실측에서 바깥 키는 정확히 이 셋이에요.

덧붙임(call-guard에 직접 영향): 6.0.0 Level은 `Map`·`Set`·`Date`·`Buffer`·`bigint`·`undefined`를 superjson으로 **그대로 저장**하고(실측: 읽은 값의 형이 같음), 그 밖의 것은 `PrivateStateSerializationError`로 `set` 때 거부해요. 지난 PROBE-W0 5절의 "I26에 걸리는 DApp 3곳"은 공급자가 Level일 때는 공급자 쪽에서도 문제없다는 뜻이에요(일지 쪽 `assertJournalable` 판단은 별개).

## 2. 서명 키가 들어가나

| 실측 | 결과 |
|---|---|
| 상태 파일을 풀어(저장소 비밀번호) 평문 검사(`X2a`, `X2e`) | 페이로드 키는 `version, exportedAt, stateCount, states`. 서명 키 값(`abab…`)과 `schnorr`가 평문 어디에도 없음 |
| `exportSigningKeys()`(`X2d`) | 페이로드 `version, exportedAt, keyCount, keys`, `keys`는 **주소 → `{tag:'schnorr', value}`**. 계정의 두 계약 키가 한 파일에 |
| 서명 키 없는 저장소에서 내보내기 | `SigningKeyExportError: No signing keys to export`(`X6b`) |

즉 서명 키는 상태 파일에 안 실리고 **별도 파일·별도 호출**이에요. 서명 키 파일의 주소 목록은 암호문 안에 있어요.

## 3. 암호화는 무엇으로

| 항목 | 실측 |
|---|---|
| 바깥 형 | `encVersion` 2, base64 본문 1024~1056바이트(상태 2개), 첫 바이트 `02`(판) |
| 암호문 안에 평문이 보이나 | 안 보임(`secretKey`·`votes`·`s1`·`bboard`·서명 키 값 모두 바깥 바이트에 없음) |
| 비밀번호 | 기본 = 저장소 비밀번호(provider의 `privateStoragePasswordProvider`). 옵션 `password`로 따로(`X4c`에서 저장소 비밀번호 B인 곳에 `password: custom`으로 가져옴 성공) |
| 소금 | 호출마다 새로 뽑음: 같은 상태를 두 번 내보내면 소금·암호문이 다름(`X2f`). 저장소 소금과도 다름 |
| 메타 | 판·내보낸 시각·개수는 **암호문 안**(변조 시 인증 실패). 파일에 계약 주소·네트워크·제네시스 필드 없음(`hasNetworkOrAddressField: []`) |
| 비밀번호 정책 | 내보낼 때 정책 위반(예: 16자 미만) → `PrivateStateExportError`(원인에 정책 메시지). 가져올 때 → `ImportPasswordValidationError`. 저장소 비밀번호가 정책 위반이면 내보내기 자체가 `PasswordValidationError`(`X6c`) |

(키 도출 600,000회는 설치된 `dist/index.js:297`의 `PBKDF2_ITERATIONS_V2`와 암호문 판 2를 맞춰 읽은 것이고, 내가 PBKDF2 반복 횟수를 따로 재지는 않았어요.)

## 4. 새 저장소·새 프로필에 가져오기(`X4`)

내보낸 JSON을 구동기(Node)로 옮겨 **새 브라우저 프로필·새 DB**에서 가져왔어요.

| 장면 | 결과 |
|---|---|
| 상태 파일, 저장소 비밀번호 같음, 기본 전략 | `imported 2`. 값이 형(bigint `3`, `Uint8Array` 32바이트, `Date`, `Map`, `Set`, `Buffer`)까지 같게 복원 |
| 그 직후 서명 키 | **여전히 `null`**(상태 가져오기는 서명 키를 건드리지 않음). `importSigningKeys(파일)` 뒤 `imported 2`, 두 계약 키 모두 원래 값으로 복원 |
| 저장소 비밀번호가 다른 새 저장소(B)에 A로 만든 파일 | 비밀번호 옵션 없이 → `ExportDecryptionError`. `{password: A}`를 주면 성공(저장소 B로 다시 암호화돼 들어감) |
| 사용자 지정 내보내기 비밀번호로 만든 파일 | 같은 비밀번호를 `password`로 줘야 열림. 없이 열면 `ExportDecryptionError` |
| 다른 `accountId`(같은 DB) | 가져오면 그 계정 범위에만 들어가고 다른 계정의 저장소는 그대로 |

## 5. 기존 상태 위에 가져오기(`X5`)

저장소에 `s1`(votes 9, 다른 비밀키)·`s3`가 있고 파일에 `s1`(votes 3)·`s2`가 있을 때:

| 전략 | 결과 | 가져온 뒤 |
|---|---|---|
| (기본) = `error` | `ImportConflictError`(충돌 1개). **아무것도 안 써짐**(충돌 검사가 쓰기 전에 끝남) | s1 votes 9 그대로, s2 없음 |
| `skip` | `imported 1, skipped 1` | s1 votes 9 유지, s2 들어옴 |
| `overwrite` | `imported 1, overwritten 1` | s1이 파일 쪽(votes 3, 비밀키 교체)으로 **덮어써짐**, s2 들어옴 |

서명 키도 같아요: 기본 `ImportConflictError`(기존 키 유지), `skip` 기존 유지, `overwrite` 파일 키로 교체. 주의: 덮어쓰기 전략은 **더 오래된 파일이 새 상태를 덮어도 막지 않아요**(세대·시각 비교 없음, 파일 안 `exportedAt`을 쓰지 않음). 이게 call-guard·vault의 세대 번호가 필요한 자리예요.

## 6. 잘못된 비밀번호·변조·다른 계약·다른 망

| 장면 | 결과 |
|---|---|
| 정책은 지킨 틀린 비밀번호(`X6`) | `ExportDecryptionError`("비밀번호가 틀렸거나 데이터가 손상됨"). 저장소는 비어 있는 그대로 |
| 정책 위반 비밀번호 | `ImportPasswordValidationError` |
| base64 한 글자 변경 / 소금 변경 | 둘 다 `ExportDecryptionError`(틀린 비밀번호와 구별 불가: 일부러 한 가지 오류) |
| 서명 키 파일을 상태 가져오기에(또는 반대) | `InvalidExportFormatError: Unrecognized export format` |
| 빈 저장소에서 내보내기 | `PrivateStateExportError: No private states to export` |
| **다른 계약**(`X7`) | **막지 않아요.** 파일은 계약을 기록하지 않아서, A1 파일을 A2 뷰에 가져오면 `imported 2`로 A2 아래에 들어가요(헌 형 정의 주석도 "whichever contract exported them"). 반대로 A2 파일을 A1 뷰에도 들어감 |
| 서명 키 파일 | 주소가 파일 안에 있어 자기 주소로만 복원 |
| **다른 망**(devnet 파일을 preprod 저장소에) | 파일에 망·제네시스가 없어서 **거부할 수단이 없어요**(`X7`). 가져오기는 성공해요. 이 구분은 감싸는 층(망 기준점)이 해야 해요 |

## 7. 대기 중인 호출과 내보낸 파일(`X3`, `X8`)

호출이 `submitted`된 직후(저장소는 호출 전 상태 votes 0, 일지에 항목 있음)에 내보내면: 파일에는 **호출 전 상태만** 들어가요(votes 0). 일지 항목·`nextPrivateState`·tx 흔적은 없어요(평문에 `pending`, `nextPrivateState`, `unprovenTx`, `ttl`, `journal` 모두 없음). 착지 뒤 다시 내보내면 votes 1. 새 저장소에 대기 중 시점 파일을 가져오면 votes 0이 복원돼요. 일지는 별도 IndexedDB(`cg-probe`)에 있고 이 파일과 무관해서, 이 파일만 옮겨 복원하면 **착지한 호출을 되돌린 상태**가 돼요(공식 가져오기는 이를 알 방법이 없음).

## 8. 못 한 것·한계

- Chromium 한 판. Safari·Firefox 미시험. 구동기에서 JSON으로 파일을 옮겼을 뿐 파일 다운로드/업로드 UI·크기 한계(`maxStates` 10000 이상)는 안 돌렸어요.
- 암호문의 PBKDF2 반복 횟수·GCM 인증 태그 길이는 소스 읽기로만 확인(측정 아님). 수동 복호화는 라이브러리 `StorageEncryption` 사용.
- (7) scope 묶음 호출은 이 갈래(P0b) 범위가 아니라 안 돌렸어요(큐 Q1 (7)은 `callTx` 쪽, 아직 미실행).
- 큐 Q1 (6)의 "두 탭" 부분은 PROBE-W0 L2·L4와 같고 이번에 다시 안 돌렸어요.

## 9. portable(C6)에 주는 뜻

1. **C6의 파일 형식은 공식 `PrivateStateExport` 위에 얹어요**(새 암호 설계 금지 원칙과 맞음). 단 파일이 **계약 하나·서명 키 없음**이라서 C6은 호출을 계약마다, 서명 키는 `exportSigningKeys` 파일을 하나 더 묶어 "번들"(상태 파일들 + 서명 키 파일 + 일지)로 만들어야 해요. 서명 키를 빠뜨린 번들은 복원 후 그 계약에서 서명 권한을 못 써요.
2. **망·계약·세대 표지는 파일 밖에서 붙여야 해요.** 공식 파일에는 계약 주소·망·제네시스·시각(암호 안에는 있으나 가져오기가 검사하지 않음)이 쓸모 있게 없어요. 다른 계약·다른 망 가져오기는 막히지 않으므로, C6은 번들 바깥 봉투에 `제네시스 해시 + 계약 주소 + 세대`를 두고 **가져오기 전에 직접 대조**해야 해요(M7의 "제네시스 해시+높이+블록 해시"와 같은 자리). 봉투는 평문이면 변조 가능하니 같은 비밀번호로 한 번 더 인증(HMAC이나 한 번 더 암호화)해야 한다는 건 제안이고, 이번에는 측정하지 않았어요.
3. **덮어쓰기에 세대 비교가 없어요.** 기본(`error`)은 안전하지만 사용자가 복원하려면 `overwrite`가 필요해요. C6는 일지의 세대·착지 순서를 보고 "더 낡은 파일이 새 상태를 덮는" 경우를 막거나 경고해야 해요(X8: 대기 중 시점 파일 복원 = 착지한 호출 되돌림).
4. **일지가 파일에 안 실려요.** 대기 중 호출이 있을 때 내보내도 일지 항목은 없어요. 일지를 번들에 넣는 건 C6가 해야 하는 일이고, 그 일지는 파일의 저장소 상태와 같은 시점(내보낸 순간)이어야 앞뒤가 맞아요.
5. **비밀번호가 흐름의 중심이에요.** 기본 내보내기 비밀번호 = 저장소 비밀번호라서, 다른 기기·다른 저장소 비밀번호로 가져오려면 `password`를 직접 줘야 해요. 틀림·변조는 구별되지 않는 오류 하나(`ExportDecryptionError`)이므로 UI 문구도 하나만 가능해요.
