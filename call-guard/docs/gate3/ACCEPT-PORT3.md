# ACCEPT-PORT3: REPORT 2026-12-22 §2 라·바·사 고치기 전·뒤

출처는 `call-guard-adversarial-review-2026-12-22/REPORT.md` 2절 표의 라·바·사예요. 그 검토가 쓴 재현 스크립트를 **고치지 않고** 그대로 복사해서, 고치기 전 꾸러미와 고친 뒤 꾸러미에 한 번씩 돌렸어요.

- 고치기 전: `4956373`을 `git archive`로 꺼내 `node test/pack/build.mjs --pack`로 묶었어요. tgz sha256은 `ec13e09e…de920`이에요. 검토가 쓴 `410e1b4` 꾸러미(`1cbcee7e…`)와 `src/`·`portable/`·`vault/`·`package.json`은 같아요(`git diff 410e1b4 4956373`에서 이 넷은 0줄). sha가 다른 것은 꾸러미에 함께 들어가는 `docs/`가 달라서예요.
- 고친 뒤: `64d722c`(아래 커밋 셋)를 같은 방법으로 묶었어요. tgz sha256은 `d44cd834dff555464aa54c477aa0315090e55a9bea3704b716f04482932a7113`이에요.
- 돌린 곳: `/tmp/p3-acc/{before,after}`. 의존물은 krkrk `call-guard/node_modules`를 연결했고, `@proof-kit/call-guard`만 각 tgz를 풀어 넣었어요. 스크립트는 `newsurf/{h-vault,a4-two-vaults,b1-portable,b2-kill}.mjs`와 `regress/side/{vault-h,s3-aba-variants}.mjs`예요.
- 원래 출력은 `docs/gate3/accept-port3/{before,after}/{a4,b1,b2,s3}.out`에 있어요. 고치기 전 출력은 검토 로그(`a4.log`, `b1.log`, `b2.log`, `s3-aba-variants.out`)와 줄마다 같았어요.

## 전·뒤 표

| # | 스크립트의 장면 | 고치기 전 | 고친 뒤 |
|---|---|---|---|
| 라 | `s3-aba-variants.mjs`: 저장소가 지워져 기본 `{flag:false}`를 다시 만들고 호출 2번 뒤, 옛 실린 백업 가져오기 | `carried/stored`. `{"flag":false}`가 `{"flag":true}`로 **되돌림** | `diverged/refused`. 상태 그대로 |
| 라 | 같은 파일: 한 백업에서 갈라진 두 기기가 같은 값으로 돌아옴 | `carried/stored`. **되돌림** | `diverged/refused`. 상태 그대로 |
| 라 | 같은 파일: 나머지 9장면(A-B-A-B, 두 번째 가져오기, 새 기기, mod 3, 다른 호출 중 등) | 9/9 기대대로 | 9/9 같음(바뀐 줄 0) |
| 라 | 마지막 줄 | `ROLLED BACK in 2 case(s)` | `HELD` |
| 바 | `a4-two-vaults.mjs`: 한 프로세스, 한 저장소, vault 둘이 각자 `memoryLocks()` | `create()` 둘 다 성공 20/20, 저장 안 된 비밀을 쥔 호출자 20/20, `update()` 잃음 20/20 | 0/20, 0/20, 0/20 |
| 바 | 같은 파일: `memoryLocks()` 하나를 같이 씀(대조) | 0/20, 0/20, 0/20 | 0/20, 0/20, 0/20 |
| 사 | `b2-kill.mjs`: 쓰기 3 실패 뒤 되돌리기 쓰기 4 다음 SIGKILL, 그대로 다시 가져오기 | `applied=all`, `same, older/refused, fresh`, 상태 `[1,null,1]` **못 되돌림** | `applied=all`, `same, fresh/written, fresh/written`, `[1,1,1]` |
| 사 | 같은 파일: 쓰기 3 실패 뒤 되돌리기 쓰기 5 다음 SIGKILL | `applied=all`, `older, older, fresh`, `[null,null,1]` **못 되돌림** | `applied=all`, `fresh, fresh, fresh`, `[1,1,1]` |
| 사 | 같은 파일: 나머지 6곳 | 6/6 `[1,1,1]` | 6/6 같음 |
| 사 | `b1-portable.mjs`: 새 기기에서 쓰기 2 실패(죽이지 않음), 그대로 다시 가져오기 | `applied=all`인데 `older/refused`가 하나 있음. `open(A1,s1)`은 `VaultStateMissingError` | `applied=all`, 셋 다 `fresh/written`. `open`은 `{"n":1}` |
| 사 | 같은 파일: 새 기기에서 쓰기 3 실패 | `applied=all`인데 `older/refused`가 둘 있음. `open`은 `VaultStateMissingError` | `applied=all`, 셋 다 `fresh/written`. `open`은 `{"n":1}` |
| 사 | 같은 파일: 나머지 29줄(대상 칸, 봉투, 실린 호출, 기기에 있던 키의 실패) | — | 고치기 전과 줄마다 같음 |

## 정한 규칙

1. **라 (CONTRACTS 3.3.0).** 일지가 실렸고 해시가 같으면(R = same), 백업 점이 **기기 점 그 자체**(같은 root·lineage·generation)이거나 **기기 이력의 뒤 점**(위치 `newer`)일 때만 `carried`예요. 위치가 `older`면 7(`allowRollback`), `diverged`·`unknown`이면 8·9(`take`)예요. 어느 경우든 선택 없이는 일지를 쓰지 않아요. `take: 'backup'`이면 그때 3.7대로 일지에 쓰고 체인에서 정해요.
2. **바 (CONTRACTS 1.2.6.1).** `memoryLocks()`는 프로세스마다 표 하나를 돌려줘요. 부를 때마다 같은 객체이고, 꾸러미 사본이 둘이어도 `Symbol.for` 자리 하나를 같이 써요. 잠금 이름에 저장소 이름이 있어서 다른 저장소끼리는 기다리지 않아요. 이름이 같은 다른 저장소끼리는 기다리기만 하고, 잃는 쓰기는 없어요. vault README의 Node 줄도 이렇게 고쳤어요.
3. **사 (CONTRACTS 3.3.6 ③, 3.5, 1.3.2.1).** 기기가 가진 적 없는 키를 되돌릴 때 남기는 지움 표시에 `undone: true`를 붙여요. R은 이것을 "기록 없음"으로 읽어서 `fresh`로 판정해요. `fresh`로 쓸 때는 그 지움 표시를 조건으로 써요(`expect`). vault는 `'copy'`일 때 지움 표시에만 `undone`을 받고, 그 밖의 쓰기에서는 지워요. 그래서 기기가 그 뒤 직접 지운 상태는 보통 지움 표시가 되고, 같은 백업이 오면 다시 `older`예요. `applied`의 뜻은 바꾸지 않았어요. 거짓 `'all'`은 되돌린 키가 `older`로 거부됐기 때문이었고, 그 키가 이제 `fresh`로 써지면서 함께 사라졌어요.

## 시험

| 명령 | 결과 | 로그 |
|---|---|---|
| `npm run -s test:portable` (판정표·export·stale·plaintext·kill·crash·realvault·tsc) | 판정표 28/28(새 2), export 6/6, stale 5/5, plaintext 3/3, kill: P4 SIGKILL 15/15·잃음 0, §2 사 SIGKILL 12곳 + 끊김 없음 2 → 다시 가져오기 14/14 끝남, crash 87곳 잃음 0, 실제 vault 13/13(새 1), tsc 통과 | `test/logs/portable-P1-verdicts.txt`, `portable-P4-kill.txt`, `portable-realvault.txt` |
| `npm run -s test:portable` 한 번에(`64d722c`) | exit 0, 9분 46초 | — |
| `npm run -s test:lab` (`memoryLocks()`가 lab의 vault 대상에도 닿아서 돌림) | 실행 시험은 모두 ok(78줄). 마지막 `tsc -p lab/tsconfig.json`이 오류 11개로 exit 2. `lab/subjects/t3/node_modules`(T3용 설치본)가 없어서이고, 고치기 전 `4956373`에서도 같은 11개예요. 이번 변경과는 관계없어요 | — |
| 고치기 전 코드에 새 시험 | 판정표 0/2, 실제 vault 0/1, `vault.open` #15 실패, kill §2 사 6/14 못 끝남 | `test/logs/portable-R22-before.txt` |
| `node test/vault.unit.ts` | 43/43(새 2: §2 바 20회 하나만·잃음 0, 대조 `isolatedLocks()` 20/20 잃음; §2 사 `undone`) | `test/logs/vault-unit.txt` |
| `node test/vault.prop.ts` | 100회 통과 | — |
| `node test/vault.open.ts` | 15/15, 변이 5/5(새 "부를 때마다 새 잠금 표"는 #15가 잡음) | `test/logs/vault-open.txt` |
| `node test/vault.q4.ts`, `vault.secret.ts`, `tsc -p vault` | 통과 | — |
| `node test/portable.mutants.ts --ref HEAD --log test/logs/portable-P6-mutants.txt` | 이름 붙은 5/5, 덤 45/45(새 X40–X45 모두 `portable.verdicts.ts`가 잡음), 되돌린 뒤 패치 파일 7개 원본과 같음 | `test/logs/portable-P6-mutants.txt` |

새 변이: X40(같은 해시 + 실린 호출에서 diverged·unknown을 same으로, 고치기 전 규칙), X41(undone 지움 표시를 기록으로 봄), X42(되돌릴 때 undone 표시를 안 함), X43(`fresh`의 `expect`를 `null`로), X44·X45(fromVault가 undone을 버리거나 안 넘김). X32는 자리만 옮겼어요.

## 한계 (시험으로 고정)

- 앱이 직접 만든 `LockManagerLike`를 vault마다 따로 주면 vault는 그것을 알아보지 못해요. 대조군 `isolatedLocks()`가 20/20 잃는 것을 `test/vault.unit.ts`가 늘 보여요(README 한계 12). 두 Node 프로세스가 한 디렉터리를 쓰는 경우도 이 잠금이 닿지 않아요.
- `undone` 표시는 이 판의 vault가 있어야 남아요. `point.undone`을 모르는 옛 vault 사본에서는 다음 판정이 예전처럼 `older`예요(BACKUP-FORMAT 8절).
- 라 규칙 때문에 "같은 값, 다른 이력"인 기기는 이제 사람의 `take`가 하나 더 필요해요. 그 기기에 실린 호출이 맞는지는 vault가 알 수 없어서, 묻는 쪽을 골랐어요.
- 모두 가짜 체인과 Node(memory-level, classic-level)에서만 돌렸어요. 브라우저와 실제 devnet은 이번에 돌리지 않았어요.

## 커밋

- `16489bc` vault: memoryLocks() is one lock table per process (REPORT 2026-12-22 §2 바)
- `1864f4a` portable: a carried call on equal hashes beside the device's history is diverged, not carried (REPORT 2026-12-22 §2 라)
- `64d722c` portable/vault: a put-back tombstone is marked undone, so the same backup imports again and finishes (REPORT 2026-12-22 §2 사)
- 문서·로그·이 표: 그 다음 커밋
