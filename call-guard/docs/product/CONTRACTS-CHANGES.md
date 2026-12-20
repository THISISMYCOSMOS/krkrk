# CONTRACTS 1판(`846b9a5`) → 2판 바뀐 것

작성: P1b, 2026-12-21. 입력: PROBE-W0(P0), FABLE-MIDNIGHT-QUEUE M1–M7(+Q4·Q7), FABLE-81654d1(C2 줄, I32 조임, 비공개 작업함 판정), 설치본 midnight-js 6.0.0·dapp-connector-api 4.1.0의 `.d.ts`.
표기: "1판 조항 → 2판 조항: 무엇이, 왜". 그대로 둔 것은 맨 끝에.

## 0. 공통 규칙

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 0.1 | 0.1 | 공식 패키지도 공개 export만 | vault가 Level을 감쌈 |
| 0.4 | 0.4 | vault도 I26 밖 값을 거부(Level superjson보다 좁음, B5를 따라 넓어짐) | Level은 `Map`·`Buffer`도 받지만 일지·해시는 I26 |
| 0.5 | 0.5 | 줄임. `identifierVersion` 언급은 0.9로 옮김 | — |
| 0.6 (일지 봉투로 vault 암호화, 12자) | 0.6 + 1.5 | 상태 본문은 공식 Level 암호화, 백업 안 상태는 공식 `PrivateStateExport`, 겉 상자만 일지 봉투 v3. 비밀번호 규칙은 공식 `validatePassword`(16자+) | M1·M2, PROBE 6.3 |
| 0.7 | 0.7 | vault 메타(상태 해시)도 밖으로 안 나감 | 해시 사전 공격 |
| — | **0.9 새** | 인덱서 id·커서 저장 금지, 기준점은 제네시스·높이·블록 해시뿐 | M7 |
| — | **0.10 새** | 낡은 결정 금지: 모든 사람 행동(`drop` 포함, `discard`·`allowRollback`·`take`·`rebaseNetwork`)이 저장 해시를 비교하고 "지금도 사람이 정할 일"일 때만 진행 | FABLE-81654d1 3절 I32 조임 |

## 1. vault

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

## 2. 백업 형식

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 2.1 겉 `v: 1` | 2.1 `v: 2` | 1판 `v: 1`은 `unreadable`(배포된 적 없음) | 안쪽 모양이 바뀜 |
| 2.1.1 | 2.1.1 | 공식 내보내기를 상자 **안에** 넣는 이유(기준점과 묶음) 추가 | M2 |
| 2.1.2 | 2.1.2 | 1판의 깨진 참조 "2.1.3"을 바로잡음(3.3 표 1번 줄도) | — |
| 2.2 `records: VaultRecord[]`, `signingKeys?: SigningKeyRecord[]` | 2.2 `contracts[]: { contractAddress, export: PrivateStateExport \| null, points: KeyPoint[] }`, `signingKeys?: { export: SigningKeyExport, points }` | **봉투 = 공식 내보내기 + 곁다리(계보 점, 대기 일지, 기준점)**. 공식 내보내기가 출처 계약을 안 적어서 계약 주소를 곁에 둠. `kind`에 `'archive'` | M2, 6.0.0 `.d.ts`("An export does not record the contract") |
| 2.2.2 | 2.2.2 | 풀린 공식 내보내기의 id 집합·해시가 `points`와 같아야 함 | 곁다리와 본문 일치 |
| 2.3.1 | 2.3.1 | 계약마다 임시 Level을 거쳐 공식 `exportPrivateStates` | M2 |
| 2.3.3–2.3.5 | 2.3.3–2.3.5 | "공식에 없는 것이 이것과 기준점" 명시, `foreign-network`면 `archive`만(2.3.5 새) | M2, Q4 |

## 3. 가져오기 판정표

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| — | **3.1.1 새** | 상태는 공식 `importPrivateStates`로 임시 Level에 푼 뒤 키마다 판정. 공식 `conflictStrategy`와의 대응 표기. 키마다 다른 판정 때문에 공식 전략에 바로 맡기지 않음 | M2(조정: 아래 열린 질문 1) |
| 3.3 표 3 `busy` | 3.3 표 3 | vault가 `foreign-network`도 busy(먼저 `archive()`) | Q4 |
| 3.3.1 | 3.3.1 | 0.10의 두 조건(값이 같음 + 다시 구한 판정이 같음) | I32 조임 |
| 3.3.4·3.3.5 | 3.3.4 | 합침 | 크기 |
| 3.5 | 3.5 | `D`는 기기 메타, `next`가 남아 있으면 먼저 풂 | 1.2.5 |
| 3.6.1–3.6.4 | 3.6 | 한 문단으로 합침, vault 밖 쓰기(1.2.5)도 같은 한계에 넣음. `unknown`이 복제 흔적에만 남는 1판 결정은 그대로 | — |
| 3.7.1–3.7.3 | 3.7 | 한 문단으로 합침, 내용 같음 | 크기 |

## 4. lab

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

## 5. ui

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

## 6. src 요청

| 1판 | 2판 | 바뀐 것 | 근거 |
|---|---|---|---|
| 6.1 `submitting` 사건 | 6.1 `beforeSubmit` 사건 | 이름을 #1746 `beforeSubmit`에 맞춤(B3 이름 변경 요청) | M3 |
| 6.3 봉인·코덱 공개(주인 S/조정자) | 6.3 | **B9로 갈래 S에 요청**하는 것으로 정함(P1 열린 질문 1의 답). 대안 사본은 `vault/`가 아니라 `portable/`에(vault는 이제 봉인을 안 씀), B9가 오면 사본 삭제 | 지시 3 |
| — | **6.4 새** | 일지 항목에 ledger 시대(Q3 요청 (라)) + 대안 | 장면 18 |

## 7. 끝 기준

| 1판 | 2판 | 바뀐 것 |
|---|---|---|
| 1 → V1–V4 | V2 = 장면 12, canary = PROBE L3 재현 0/10, 1.6 = Q4 20/20 | PROBE·Q4 |
| 2·3 | 공식 Level과의 상호 시험 1개 더함 | M2 |
| 4 장면 16 × 10 | 대상 6 × 장면 18 × 10 | M4 |
| 5 U1 15줄·U2 15장 | U1 16 + 10 + 6 + 4, U2 16장 | 5절 |
| — | 0.9·0.10 줄 새 | M7, I32 |

## 그대로 둔 1판 결정

- 판정 10종과 순서, 상태 관계 R 표, `unknown`을 복제 흔적(같은 계보·같은 세대·다른 해시, 16개 넘는 갈라짐)에만 남김.
- 사용자 선택마다 `seen`(이제 0.10으로 모든 운영자 행동에 일반화).
- 서명 키 기본 꺼짐과 `signingKeyDelegate` 필수 규칙(배포 뒤 `setSigningKey` 때문).
- 백업 겉 네 칸, 망 식별자 `{ networkId, genesis }`, 대기 일지 싣기와 판정 10 순서, `busy`의 3.7 예외.
- 장면 1–16의 이름과 단정.
