# 백업 파일 형식 (`.cgbackup`, v2)

P5의 "형식 문서 한 장"이에요(`portable/BACKUP-FORMAT.md` 초안을 이리 옮김). 규칙의 원본은 `docs/product/CONTRACTS.md` 2·3절이고, 다르면 CONTRACTS가 맞아요. 코드는 `portable/format.ts`(모양)·`portable/inner.ts`(봉인·안쪽 검사)예요.

## 1. 한 줄 요약

공식 `PrivateStateExport`(midnight-js 6.0.0)를 계약마다 하나씩 담고, 키마다 점(계보·세대·해시), 대기 중인 호출의 일지 항목, 망 기준점을 붙여 `call-guard/seal`로 봉인한 JSON 파일이에요. 새 암호는 없어요(0.6).

## 2. 겉 (평문 JSON, 칸 넷뿐)

```json
{ "format": "call-guard-backup", "v": 2, "salt": "<32바이트 16진수>", "box": "<seal() 봉투 v3 JSON 문자열>" }
```

- `salt`: `exportBackup()`은 파일마다 `newSalt()`. 시작 길은 0.2.0부터 **계정마다 하나**를 이어 써요(I160): 열쇠를 한 번만 만들려고요. 그래서 한 계정의 파일들은 `salt`로 서로 이을 수 있어요. 봉인마다 `iv`는 새로 뽑아요. 키 = `deriveKey(백업 비밀번호, salt)`(PBKDF2-SHA256 600,000회).
- `box`: `{ v: 3, kdf: 'pbkdf2-sha256', it: 600000, iv, data }`, AES-256-GCM. 안쪽 전체가 `data`에 들어가고 인증돼요. `kdf`와 `it`은 인증 밖이고 열쇠를 만들 때 쓰지 않아요. 그래서 저 두 값과 다르면 파일 전체 `unreadable`이에요.
- 겉에는 망·계정·계약 주소·상태 해시·vault id가 없어요. 겉 `v`는 인증 밖이라 안쪽 `v`와 같은지 다시 봐요.
- 시작 길(`@proof-kit/call-guard/start`)이 만든 파일의 비밀번호는 그 기기의 **복구 코드**예요: 하이픈을 넣은 28글자 그대로(`XXXX-` 7묶음). `./portable`로도 그 코드로 열려요.
- 백업 비밀번호는 vault 비밀번호와 따로이고, 봉인 전에 Level의 정책(16자 이상, 문자군 3/4, 반복·순차 금지)을 통과해야 해요(1.5.2).

## 3. 안 (`encode(payload)`: `cg2:` + JSON, [JOURNAL-FORMAT](JOURNAL-FORMAT.md) 5절)

| 칸 | 뜻 |
|---|---|
| `v: 2` | 겉 `v`와 같아야 함 |
| `kind` | `'backup'`(고른 키 또는 전부) 또는 `'archive'`(vault 전부, 다른 망 vault는 이것만) |
| `backupId`, `createdAt` | uuid, 기기 시각(표시용, 판정에 안 씀 0.8) |
| `network` | `{ networkId, genesis, origin? }`. 판정 기준은 `genesis`(소문자, `0x` 없음)와, 둘 다 알 때 `origin`(블록 1 해시: 다시 만든 devnet은 제네시스가 같아요). |
| `anchor` | `{ height, blockHash, chainTime }`. 인덱서 한 요청으로 읽음. 인덱서 id·커서는 없음(0.9) |
| `source` | `{ vaultId, scope, callGuard, app? }`. `scope` = 지갑 계정 = guard scope |
| `contracts[]` | `{ contractAddress(소문자), export: PrivateStateExport \| null, points: KeyPoint[] }`. `export`가 `null`이면 지움 표시만 |
| `signingKeys?` | `{ export: SigningKeyExport, points: Array<KeyPoint & { contractAddress }> }`. 기본 꺼짐. 지운 서명 키는 산 키 옆에 지움 표시 점으로 |
| `journal[]` | 내보낸 키의 `submitting`·`submitted` 항목 전체(`nextPrivateState`·`era`·`since`(I250: 거래를 만들기 전에 본 블록 높이. 가져온 기기는 거기부터 찾아요, I751), 그리고 있으면 회로가 돌려준 값 `result`(I55)와 요청 지문 `req`(I144) 포함. 꼴이 다른 `req`는 없는 것으로 봐요). S8 표시(`refused`·`slot`·`passedBy`·`passedRefused`)가 있는 항목은 싣지 않아요(아래 4절 4, 5절) 비공개 상태가 없는 호출(I56)의 항목은 `requests`에 있어요 |
| `untold?` | 문자열 배열(선택, R10). 결과를 아무도 못 들은 착지(I50)가 있던 키. 알리는 데만 쓰고 판정에는 쓰지 않아요 |
| `missing?` | 수(선택, I144). `partial: true`로 만들 때 빠진 값의 개수. 알리는 데만 쓰고 판정에는 쓰지 않아요 |
| `deployments?` | 항목 배열(선택, I64, 2026-12-24). 시작 길의 배포 기록([JOURNAL-FORMAT](JOURNAL-FORMAT.md) 6절)에서 가던 배포는 항목 전체(주소·서명 키·첫 상태·거래), 들어갔는데 아무도 못 들은 배포는 표시만. 없으면 칸도 없어요 |
| `requests?` | 항목 배열(선택, I200, 0.2.0). 비공개 상태가 없는 호출(I56)의 `submitting`·`submitted` 항목, 그리고 들어갔는데 아무도 못 들은 것(`landed`, 이때는 `tx`·`carriedTx` 없음). 자리 이름(`key`·`slot`)은 만든 기기의 일지 비밀번호에 묶여 있어서 다른 기기에서는 뜻이 없고, 같은 요청인지는 `req`로 알아봐요. 인자는 없어요. 없으면 칸도 없어요 |
| `writer?` | `{ device, n, place?, left?, all?, gap?, sent?, past?, last? }`(선택, I163, 0.2.0). 누가 만들었는지. `n`은 그 기기에서 늘기만 하고, 다른 기기의 `n`과는 비교하지 않아요. `place`는 저장소의 id예요. `all: true`는 그 기기의 요청이 모두 이 백업에 담긴 뒤에만 나갔다는 뜻이고, 없으면 빠진 요청이 있을 수 있어요(I273). `left: true`는 그 기기가 이제 다른 곳에 백업한다는 뜻이에요(I198). `gap`(ISO 시각. 초보다 작은 자리가 없으면 체인의 시각이고, 그때나 그 뒤라는 뜻이에요, I720)은 그 기기가 그때 만든 백업에서 이어 왔고, 그 뒤에 한 요청이 있는지 아직 아무도 답하지 않았다는 뜻이에요. 이것을 복구한 기기가 대신 물어요(I273). 뒤의 셋은 기기마다 파일을 따로 쓰는 폴더에서만 있어요(I291): `sent`는 그 기기가 앞서 쓴 봉투들의 `<해시> <n>`(이어받은 것은 `n`이 0, 16개까지), `past`는 이어받은 기기마다 그때의 `n`, `last`는 새것이 들어 있던 마지막 봉투의 `n`이에요 |

`KeyPoint` = `{ v: 2, root, lineage, generation(≥1), ancestry(최근 먼저, ≤16), stateHash, tombstone?, privateStateId }`. `stateHash`는 `stateHash(S)` 또는 지움 표시의 `'absent'`. 범위 밖(`'opaque'`) 상태는 싣지 않아요(내보내기 `skipped: 'outside-range'`).

점에 선택 칸이 셋 있어요(I167). `by`: 이 값을 만든 요청, `<stateHash 앞 22자> <일지 항목 id>`. `past`: 그 앞 세대들의 `<세대> <by>`, 16개까지. `ancestry[].to`: 갈라진 뒤의 첫 `by`. `by`의 해시가 `stateHash`와 안 맞으면 없는 것으로 봐요.

**높이 `since` (I751).** 일지 항목(`journal`·`requests`·`deployments`)에는 전부터 실렸는데, 가져온 기기가 배포 말고는 쓰지 않았어요. 이제 모두 써요. 시작 길의 결제와 키 교체는 일지가 아니라 `contracts[].export` 안의 비공개 값으로 가요: 결제는 `going.since`·`also[].since`, 키 교체는 `since`예요(높이, 모르면 ISO 시각). 파일의 `v`는 그대로예요. 이 칸이 없는 파일도 열려요: 그때는 만든 시각(`createdAt`, 결제는 `at`)에서 30분 앞부터 찾아요. 높이도 시각도 아닌 값은 없는 것으로 봐요.

## 4. 열 때 검사 (어기면 파일 전체 `unreadable`, 바뀐 것 0)

1. 겉: `format`, `v = 2`, 32바이트 `salt`, 봉투 `v = 3`·`kdf`·`it`, 칸 넷 밖의 칸 없음.
2. 복호화(비밀번호는 NFC로, 안 되면 친 그대로, NFD 꼴로. 만들 때는 늘 NFC예요(I590). 틀린 비밀번호·변조는 구별하지 않음), `decode`, 안쪽 `v` = 겉 `v`, 모양.
3. 계약마다 `export`를 **메모리 임시 저장소**(`memory-level`)에 공식 `importPrivateStates`로 풀어: `imported` = 지움 표시 아닌 점 수, 점의 id마다 값이 있고 `H(값) = stateHash`, 지움 표시 점의 id는 값 없음. 서명 키도 같은 식. 끝나면 `invalidateEncryptionCache()`와 저장소 비우기·닫기(실패해도).
4. 실린 항목마다: `key = keyOf(주소 소문자, id, source.scope)`, `scope`·`network`가 파일 것, `phase ∈ {submitting, submitted}`, `txIds`(16진수) 있음, `ttl`·`prevHash` 있음, `nextHash = stateHash(nextPrivateState)`, I26 안, 같은 키 항목 하나, S8 표시(`refused`·`slot`·`passedBy`·비지 않은 `passedRefused`) 없음. 점이 없는 키의 항목은 그 키만 `busy`.
5. `deployments`마다: `circuitId = '(deploy)'`, 소문자 주소, 4와 같은 항목 검사, `nextPrivateState = { v: 1, signingKey, state }`, `req` 없음, 다른 실린 항목과 키가 겹치지 않음. 거절된 배포는 실려도 돼요(주소가 저마다 달라서 같은 상태에 둘이 들어갈 일이 없음). `landed` 표시에는 `nextPrivateState`도 `tx`도 없어야 해요.
6. `requests`마다: `privateStateId = ''`, 소문자 주소, 자리 이름은 16진수 64자, `req`는 있으면 지문 꼴, 나머지는 4와 같은 항목 검사(`nextPrivateState` 없음), 같은 키나 id가 둘 없음.

`importBackup`의 보고서는 거부 까닭을 `why`에 이름으로도 줘요(파일 전체: `file`·`password`·`contents`·`account`·`network`·`restarted`, 키마다: `open-call`·`tell-first`·`entry-unreadable`·`other-network`·`era`·`no-point`·`contract`). 비밀번호가 틀린 것과 봉인된 칸이 손상된 것은 둘 다 `password`예요(봉인만 보고는 가를 수 없음). `exportBackup`은 `held`에 실은 키와 그 해시를 줘요.

내보내기는 봉인 전에 같은 검사를 스스로 돌려요. 그래서 이 코드가 쓴 파일이 이 검사에 걸리면 내보내기가 먼저 실패해요.

**빈 파일과 일부만 든 파일(I140).** `exportBackup()`은 담은 것이 0이거나 `skipped`가 있으면 파일을 만들지 않고 `BackupIncompleteError`를 던져요. `partial: true`면 만들어요(시작 길이 이렇게 쓰고, 빠진 것을 문장으로 말해요). 그렇게 만든 빈 파일을 가져오면 `applied`는 `'none'`이에요. 형식은 바뀌지 않았어요.

## 5. 판정 (CONTRACTS 3.3, 키마다 하나)

`unreadable` → `foreign`(제네시스·`networkId`·블록 1·계정이 다름, 파일 전체. `origin`이 없는 `backup` 파일은 `anchor.chainTime`이 지금 체인의 블록 1보다 앞서면 다시 만들기 전 망의 것으로 봐요) → `busy`(기기에 그 키의 미정 호출, 그 키에서 옆으로 옮긴 거절된 호출(`<키>.r.<id>`, 읽을 수 없는 것 포함. 파일에 실린 바로 그 호출은 빼고, I151), vault가 다른 망, 실린 호출의 시대가 다름, 같은 id의 다른 호출) → 상태 관계 R(`same`·`fresh`·`newer`·`older`·`diverged`·`unknown`) → 실린 항목 + R ∈ {same, fresh, newer}이면 `carried`. 단 R = same이면 백업 점이 기기 점 그 자체이거나 기기 이력의 뒤 점(3.5 표에서 해시 줄을 뺀 위치가 `newer`)일 때만 `carried`예요. 위치가 `older`(상태가 A→B→A로 돌아온 경우)면 `older`(`allowRollback`이 있어야 쓰고, 그때도 실린 호출은 일지에 안 씀), `diverged`·`unknown`(자기 이력이 있는 기기: 저장소가 지워져 기본 상태를 다시 만들었거나, 한 백업에서 두 기기가 갈라져 각자 쓰다 같은 값으로 돌아온 경우, REPORT 2026-12-22 §2 라)이면 그 판정이고 `take`가 있어야 써요. 해시가 같아도 그 호출은 이미 정해졌거나 다른 이력의 것이라, 다시 열면 선택 없이 기기의 이력이 바뀌어요. 쓰기는 `vault.importRecord(…, expect)`(비교 후 쓰기)뿐이고, `carried`는 `guard.open` → `importRecord` → `guard.reconcile()` 순서예요. 사람 선택(`allowRollback`·`take`·`allowDelete`)은 그때 본 `{ generation, stateHash }`가 지금과 같을 때만 써요.

**실려 온 호출의 바이트 (I152).** 거절되지 않은 열린 호출은 바이트(`tx`)까지 실려요. 가져온 기기는 그것을 일지의 `carriedTx`에 적고, 그 기기에서 **같은 요청을 다시 누를 때만** 그대로 보내요. 가져오기 자체와 `reconcile()`은 아무것도 보내지 않아요.

**지갑이 거절한 호출 (I35 S8, I151).** 지갑이 거절했다고 답한 호출은 일지에 남아 TTL+여유까지 체인에서 정해지고, 다음 호출이 그 옆을 지나가면 `<키>.r.<id>`로 옮겨져요. 두 번 착지를 지키는 것은 그 항목들과 `refused`·`refusedBy`·`passedBy`·`passedRefused` 표시예요. 그래서 한 키의 것을 **모두 표시까지** 싣거나, 그 키를 통째로 안 실어요. 반만 싣는 일은 없어요(`exportBackup`. `vault.archive()`는 받은 일지에서 항목마다 거르고, 뺀 수를 경고로 말해요). (0.1.1-rc3까지는 이런 키를 늘 뺐어요. 거절된 직후에 기기를 잃으면 새 기기에 가져올 파일이 없었어요: `docs/gate3/T3-RESULT-R2-LAB.md` 1번.)

| 경우 | 결과 | 시험 |
|---|---|---|
| 내보낼 키에 거절된 것, 옆으로 옮긴 것, 거절된 호출을 지나간 것이 있음 | 상태와 함께 모두 실음. 가져온 기기의 일지가 같은 항목·같은 표시를 가짐. 보고 줄은 `carried`, 거절된 것뿐이면 `refusedOnly` | `test/portable.realvault.ts` "real vault (I151): refused calls travel…" |
| 옆 항목을 못 읽거나 실을 수 없음(망 기록이 없는 것 등), 일지 목록을 못 읽음, 읽는 사이에 옆 항목이 바뀌거나 착지함 | 그 키(목록을 못 읽으면 모든 키) `skipped: 'busy'` | `portable.export.ts` |
| 파일의 표시가 guard가 쓰는 꼴이 아님(조작된 파일) | 파일 전체 `unreadable`. `vault.archive()`는 같은 규칙으로 그 항목을 버림 | `test/portable.verdicts.ts` "forged carried entries", `portable.realvault.ts` archive 시험 |
| 가져오는 사이에 그 기기의 다른 호출이 자리를 잡음 | 그 키 `error`, 거절된 호출을 옆에 두지 않음(서로 모르면 두 번 착지가 조용히 지나감) | `portable.realvault.ts` "never comes beside a call…" |
| 가져올 기기에 파일이 모르는 옆 항목이 있음 | 그 키 `busy`, 아무것도 안 씀. 정해진 뒤(`reconcile()`)에는 평소 판정. 파일에 있는 바로 그 호출이면(끊긴 가져오기를 다시 함) 이어서 함 | `portable.realvault.ts` "import onto a device with a refused call moved aside…", I151 시험 |
| 내보낼 키에 "들어갔다" 표시(`landed`: 거절됐다던 호출이 착지해 저장됨, 사람에게 아직 안 알림)만 있음 | 상태를 평소대로 실음. 표시는 안 실음(알릴 사람은 이 기기에 있음) | `portable.export.ts` "I35: a landed marker …", `portable.realvault.ts` "real vault (I35, ACCEPT-R3A) …" |
| 가져올 기기의 그 키에 `landed` 표시가 있음(자리나 옆) | 그 키 `busy`. 사유는 "사람에게 알리고 `guard.acknowledge()`, 또는 한 번 더 호출". 그 뒤에는 평소 판정 | `portable.export.ts` "I35: importing onto a key with a landed marker …" |
| 판정 뒤 `guard.open` 직전에 옆 항목이 생김 | `open` 전에 다시 물어 그 키 `race`, 실린 호출은 안 씀 | `portable.realvault.ts` "between the verdict and open()" |

`guard.open({ phase: 'submitted' })`는 옆의 거절된 호출을 지나간 것으로 적지 않아요(`passedRefused` 없음, ACCEPT-S8 "남은 틈"). 둘 다 착지하면 연 호출은 혼자인 듯 `stored`가 되고, 옆 호출은 `conflict`(이유 `double-landing`이 아님)로 사람에게 가요. portable은 위 `busy`·`race` 때문에 이 길에 들어가지 않아요. 앱이 `open({ phase: 'submitted' })`를 직접 부르는 경우는 README 한계 목록에 있어요.

**대상 칸과 전부 아니면 전무 (CONTRACTS 3.3.5–3.3.6, N3, 출처 FINDINGS H8).** 공식 내보내기에는 계약 주소가 없어서, 공식 예제(example-bboard)처럼 "지금 칸"에 풀면 다른 계약의 백업이 조용히 들어가고, 충돌하면 중간에 멈춰 일부만 써져요. 여기서는:

| 경우 | 판정 / 결과 | 바뀐 것 |
|---|---|---|
| `ctx.contracts`에 없는 계약의 줄(상태·서명 키) | 그 키만 `foreign`("another contract") | 그 키 0, 나머지 키는 평소대로 |
| vault 메타의 `key` ≠ `keyOf(백업 주소, id, scope)`(한 계약에 묶인 port) | 그 키만 `foreign`, `seen` 없음(그 칸 값으로 고를 수 없음) | 그 키 0 |
| `ctx.contracts`가 주소 목록이 아님 | 판정 전에 던짐 | 0 |
| 첫 쓰기 전 다시 읽은 기기 값이 판정 때와 다름 | 그 키 `race`, 쓸 키 나머지 `not-written`, `applied: 'none'` | 0 |
| 쓰는 도중 한 키 실패(`race`·`error`·`guard.open` 실패) | 나머지 `not-written`, 이미 쓴 키 `undone`(되돌리기 실패면 `undo-failed`) | 기기에 있던 키는 점·상태 그대로(`changed: false`). 새 키는 상태 없음 + 이 vault 계보의 지움 표시 점, `undone: true`(`changed: true`). 다음엔 `fresh`라 그대로 다시 가져오면 끝나요(REPORT §2 사) |
| 실린 호출이 일지에 들어간 뒤 실패 | 그 호출은 남아 체인에서 정해짐(3.7), `applied: 'partial'` | 그 키의 일지 항목 |

쓰는 순서는 기기에 있는 키 → 새 키 → 실린 호출이에요. 그래서 실패가 앞에서 나면 새 키와 일지는 손대지 않아요. 거부 판정(1–3, 선택 없는 6–9)은 다른 키의 쓰기를 막지 않아요. 남의 백업 형식(`Uint8Array`가 객체로 바뀐 것 등)을 고쳐 들이는 일은 하지 않아요.

**실린 배포 (I64).** 보고서에서는 `deployment:<주소>` 줄로 나와요. 열린 배포를 **맨 먼저**(받는 기기의 배포 기록에), 그다음 나머지 데이터, 들어간 배포의 표시를 **맨 나중에** 써요. 그래서 도중에 끊겨도 "배포됐고 저장했다"고 먼저 말하는 일이 없고, 같은 파일로 다시 하면 끝나요. 이 기기가 이미 끝맺은 배포는 다시 살리지 않아요. 받는 쪽이 배포 기록을 주지 않으면(`./portable`을 직접 쓰는 앱) 그 줄만 `no-deploys`예요.

## 6. 호환

- 파일이나 점의 `v`가 2보다 크면 파일 전체를 열지 않고 더 새 판의 것이라고 말해요(`why: 'newer'`, 시작 길은 `app-outdated`). 2보다 작으면 `unreadable`이에요. 어느 쪽이든 바뀐 것은 0이에요(I283). 0.2.0이 처음 나가는 판이라 그보다 앞선 판의 파일은 읽지 않아요. 0.1.x의 파일은 바깥 번호가 똑같이 2이고, 상자 안의 글에 `cg2:`가 없어요. 그 코드로 상자가 열렸으면 `why: 'older'`이고, 시작 길은 예전 판이 만든 백업이라고 말해요(I331).

- 안의 `export`는 공식 형식 그대로라 맨 Level 저장소가 가져와요(`test/portable.export.ts` 상호 시험, `test/logs/portable-export.txt` 6/6).
- `vault.archive()`가 같은 형식(`kind: 'archive'`)을 써요. portable이 그 파일을 읽어요(`test/portable.realvault.ts`, `test/logs/portable-realvault.txt` 12/12).
- 다른 판(`v ≠ 2`)은 `unreadable`. 판을 올리면 이 문서와 `format.ts`를 같이 고쳐요.

## 7. 시험

`test/portable.plaintext.ts`(P5: 파일에 표식·비밀번호·상태 해시 0건, 겉 칸 넷, 디스크 0), `test/portable.verdicts.ts`(P1), `portable.stale.ts`(P3), `portable.crash.ts`·`portable.kill.ts`(P4), `portable.mutants.ts`(P6). 로그는 `test/logs/portable-*.txt`.

| 시험 | 결과 | 로그 |
|---|---|---|
| P1 판정표 | 28/28(N3 다섯, REPORT §2 라·사 둘 포함) | `test/logs/portable-P1-verdicts.txt` |
| N3 대상 칸·전부 아니면 전무 | 고치기 전 0/5(재현), 고친 뒤 5/5. 실제 vault에서 되돌리기 1/1 | `test/logs/portable-N3-before.txt`, `test/logs/portable-N3-after.txt`, `test/logs/portable-realvault.txt` 5번 |
| P3 오래된 백업 덮기 | 20/20 거부, 상태 해시 그대로 | `test/logs/portable-P3-stale.txt` |
| P4 가져오기 도중 끊기 | 같은 프로세스 87곳(가져오기 7종), 실제 SIGKILL 15/15, 잃은 상태 0. 쓰기 실패 뒤 SIGKILL 12곳 + 끊김 없음 2: 다시 가져오면 14/14 끝남 | `test/logs/portable-P4-crash.txt`, `test/logs/portable-P4-kill.txt` |
| P5 평문 | 3/3 통과 | `test/logs/portable-P5-plaintext.txt` |
| REPORT 2026-12-22 §2 라·사 | 고치기 전 0/2(재현), 고친 뒤 2/2(판정표), 실제 vault 2/2. 쓰기 실패 뒤 SIGKILL 12곳 + 끊김 없음 2: 그대로 다시 가져오면 14/14 끝남(`applied: 'all'`, `older` 0) | `test/logs/portable-R22-before.txt`, `test/logs/portable-P1-verdicts.txt`, `test/logs/portable-realvault.txt`, `test/logs/portable-P4-kill.txt` |
| I35 S8, I151 지갑이 거절한 호출 | 거절·옆 항목·지나간 호출 세 키를 상태와 함께 싣고, 새 기기의 일지가 같은 항목·표시 4/4. 다시 가져오면 `resumed`, 옆 항목만 쓰고 끊긴 뒤 다시 하면 끝남, 둘 다 착지하면 두 기기가 같은 `conflict`. 조작된 표시 7/7 `unreadable`, 파일이 모르는 옆 항목이 있는 기기는 `busy` | `test/portable.realvault.ts`, `test/portable.verdicts.ts` |
| 시작 길의 백업·복구(R8) | 이 형식을 시작 길에서 쓴 것: 한 프로세스 10장면, 모형, SIGKILL, 실제 Chromium 두 프로필에서 내려받고 고름 | `test/start.backup*.ts`, `test/logs/start-browser.txt`, `test/logs/start-backup-kill.txt` |
| P6 변이 | 이름 붙은 5/5, 덤 51/51(N3 X33–X39, REPORT §2 라·사 X40–X45, S8 표시 X46, "들어갔다" 표시 X47·X48, "안 알림" 표시 X49–X51 포함, `--ref HEAD`, 커밋은 로그 머리)를 시험이 잡음 | `test/logs/portable-P6-mutants.txt` |

## 8. 이 문서가 주장하지 않는 것

- 새 암호가 아니에요. 안쪽은 공식 `PrivateStateExport`, 겉은 `call-guard/seal` 봉투예요(0.6).
- 이 문서는 파일 형식과 판정만 다뤄요. 버튼 둘로 만들고 복구하는 흐름은 시작 길에 있어요([START-DETAILS](START-DETAILS.md#백업과-복구)). 두 기기가 데이터를 맞춰 가는 동기화는 어디에도 없어요.
- `./portable`의 시험은 Node + memory-level이에요. 브라우저에서는 시작 길을 거쳐서만 돌렸어요(실제 Chromium, 체인은 가짜). 실제 망은 안 돌렸어요.
- 프로필 복사로 같은 vault id가 두 곳에 있으면 `newer`·`older` 판정이 틀릴 수 있어요(vault 한계 8).
- 대상 칸 검사(N3)는 비밀번호를 아는 사람이 봉인 안의 계약 주소를 바꿔 다시 봉인한 파일을 가려내지 못해요. 공식 내보내기에 주소가 없어서예요. 한 계약에 묶인 port가 **빈** 칸을 읽으면(메타 `null`) 볼 `key`가 없어 막지 못해요. 그래서 앱은 `ctx.contracts`를 주는 편이 안전해요.
- 전부 아니면 전무는 한 프로세스 안의 실패까지예요. 쓰는 도중 프로세스가 죽으면 되돌리기도 못 하고 P4 보장(잃는 상태 0, 다시 가져오면 끝남)만 남아요. 되돌리기 도중에 죽어도 같아요: 되돌린 새 키는 `undone` 지움 표시라 `fresh`, 못 되돌린 키는 `same`이라 그대로 다시 가져오면 끝나요(`test/portable.kill.ts` §2 사). 여러 키를 한 번에 묶는 vault 트랜잭션은 없어요.
- `undone` 표시는 그 기기 안에만 있어요. 그 기기에서 만드는 백업은 그 키를 싣지 않아요(I286).

