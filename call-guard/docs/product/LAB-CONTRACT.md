# lab 계약 (CONTRACTS 4절을 뗀 것) — 3판

`CONTRACTS.md` 3판의 일부예요. 2판 4절을 그대로 옮기고 FABLE-REVIEW-CONTRACTS 권고 10·필수 7과 B8(일지 `era`, I37)을 반영했어요. 장면·대상 이름은 고정이고 화면 단계·명세 조항이 같은 이름을 써요. 키·망·저장 금지 값은 CONTRACTS 0절을 따라요.

## 1. 대상 인터페이스

```ts
interface LabSubject { name; caps: { journal; durableStore; backup; tabs: boolean }; open(ctx: LabContext): Promise<SubjectDevice> }  // 같은 storage = 같은 기기
interface LabContext { providers: MidnightProviders /* lab 프록시, 주입은 여기서만 */; chain: 'fake' | 'devnet'; storage; scope; network: NetworkIdentity; marker }
interface SubjectDevice { call(circuit, args): Promise<{ ok: boolean; error?: string }>; recover(): Promise<{ outcomes: string[] }>;
  stateHash(addr, id): Promise<string | null>; exportBackup?(): Promise<string>; importBackup?(file): Promise<{ verdicts: string[] }>; close(): Promise<void> }
```

1.1 체인·지갑·증명 호출은 `ctx.providers`로만, 우회하면 그 칸은 `not-run`. 결과에 `chain`을 늘 표시.
1.2 **대상 여섯:** `plain-sdk`, `memory-sdk`(bboard-ui 모양), `journal-c`, **`official-best`**(M4: 공식 Level + 일반 SDK + 공식 내보내기·가져오기, guard 없음, caps `{ journal: false, durableStore: true, backup: true, tabs: false }`), `call-guard`(공식 Level 위), `vault-guard-portable`.
1.3 `journal-c`는 강한 대조군이어야 해요(C13): 제출 전에 모든 거래 id·다음 상태·이전 값·TTL을 적고 복구 때 체인 확인·만료 판정·이미 저장된 값 확인까지. 옛 `3arm-RESULT.md`의 C를 그대로 안 써요.
1.4 칸 결과 `ok | lost | double | stuck | wrong-verdict | not-run | unverified | incomplete`. 공통 기준: 체인 반영 수 = 기기 반영 수, 이중 0, 복구 뒤 다음 `call` ok, 잠김 ≤ `ttl + ttlMarginMs + 30초`. 주입 지점에 못 닿은 회차 = `unverified`, 판정 값(일지 수·체인·기기)이 없거나 읽기 실패 = `incomplete`(R-6). 둘 다 통과·실패로 안 세고 수를 따로 보고.
1.5 `caps` 밖 장면의 `lost`·`stuck`은 비교 결과. **L7:** "인메모리 군은 분실, 공식 최선 군은 어느 장면에서 잃는지 그대로 보고". 공식 최선이 지킨 장면은 vault 이득으로 안 세요. `not-run`이 하나라도 있으면 초록 아님, 종료 코드 ≠ 0.

## 2. 장면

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
| 12 | `device-two-tabs` | 같은 `storage` 둘이 같은 키에 동시 50회 `call` | 체인 반영 수 = 기기 반영 수, 잃은 쓰기 0, 겹친 호출은 `busy`(재시도 수 따로 보고), 세대 증가 = 기기 반영 수 |
| 13 | `device-force-kill` | 저장 직후 브라우저 강제 종료 | 상태 해시·서명 키 같음 |
| 14 | `move-pending-export` | A 4번 끊김 → 내보내기 → 빈 B에 가져오기 | `carried`→`stored`, B 다음 호출 ok, 체인 = B(이동 모드는 3판에 없음, 이름만 유지) |
| 15 | `move-stale-backup` | 세대 g에서 내보내고 한 번 더 호출 뒤 가져옴 | `older`, 해시 불변 |
| 16 | `move-foreign-backup` | 변형 `#scope` / `#network` | `foreign`, 변화 0 |
| 17 | `network-restart` | 저장 + 4번 끊김 항목을 남기고 genesis를 바꿈 | 해시 불변, vault `foreign-network`, 쓰기 거부, 일지 `foreign`, 지운 것 0(Q4 20/20, 변이 "망 검사 빼기"에서 빨강) |
| 18 | `ledger-era-mismatch` | 4번 끊김 뒤 guard의 ledger 시대를 바꿈(항목 `era` ≠ guard 시대) | 시대 차이만으로 `dropped`·삭제 0(I37), 결과 ∈ {`stored`, `pending`, `undecidable`}, 빠져나가는 길은 `discard(key, { id, force, reason })`뿐 |

2.1 1–9의 끊는 방법 `@kill`·`@tab`·`@block`. 칸 id = `<대상>/<장면>@<방법>[#변형]`, 주입 없는 기준 회차 `<대상>/baseline`.
2.2 **공통 상황 4개(FABLE-81654d1 C2·D3):** 정상 = `baseline`, 제출 응답 유실 = 4·9, 노드 미도달 = 3, 저장 후 종료 = 7·13. D3 `runs.jsonl`도 이 이름을 써요.
2.3 장면 12는 guard가 겹친 호출을 막는지(PROBE L6) 봐요. vault 자체의 읽고-고치고-쓰기 보장은 CONTRACTS 7절 V2(`update()` 두 탭 100회)가 따로 재요.

## 3. 끝 기준

| 계약 | 쓰는 갈래 | 끝 기준 |
|---|---|---|
| 1–2절 | C8·C9·C13·Q7 lab | L1–L8, 대상 6 × 장면 18 × 10회(1–9는 방법 3가지라 약 2,160회차) |

3.1 COMPLETION-CRITERIA-V2 L7은 "16장면 × 10회"예요. 장면 17·18은 **L7 셈 밖**(따로 보고)으로 두고, L7 문장을 18장면으로 바꿀지는 조정자가 정해요.
