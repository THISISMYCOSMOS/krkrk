# call-guard lab (손실 시험기)

한 명령으로 대상(DApp 구현)을 18장면(장면 4는 체인 변형 8개 더)에 돌려 "체인에 착지한 호출을 기기가 잃는지" 격자로 보여 줘요. 계약: `lab/engine/contract.ts`(CONTRACTS 4절 / LAB-CONTRACT를 한 파일로 옮김).

```sh
node lab/cli.ts lab                      # 가짜 체인, 장면 1–9 @block + 10–18 + baseline, 대상 plain-sdk·call-guard (약 10초)
node lab/cli.ts lab --runner all         # + @kill(자식 프로세스 SIGKILL) + @tab(Chromium 탭 닫기, PLAYWRIGHT_PATH 필요)
node lab/cli.ts lab --mutants            # L4: test/mutants.ts의 망가뜨리기를 넣은 guard 사본마다 빨간 칸 확인
node lab/cli.ts lab --subject-module my-subject.ts --subjects my-app   # 내 대상(LabSubject) 붙이기
node lab/cli.ts lab --runner tab --subjects journal-c,official-best   # 등록된 대상 여섯 모두 @tab 가능 (PLAYWRIGHT_PATH)
node lab/cli.ts lab --scenes 'cut-after-submit#fail-entirely-relands'  # 장면 4의 체인 변형 하나만 (name# = 변형 없는 칸만)
```

대상: 내장 `plain-sdk`·`call-guard`(기본) + 등록된 넷 `memory-sdk`·`journal-c`·`official-best`·`vault-guard-portable`(`lab/subjects/`, 이름을 주면 불러옴). 세 실행기 모두 여섯을 돌려요. `--subject-module`의 대상을 @tab에서 돌리려면 그 브라우저 쪽 묶음을 `--subject-page <file>`로 줘요(같은 내보내기 모양).

결과는 `--out`(기본 `./lab-report`)의 `report.json`·`report.html`·`runs.jsonl`. 형식은 `lab/report/SCHEMA.md`.

## 구조

| 경로 | 역할 |
|---|---|
| `engine/contract.ts` | `LabSubject`·`LabContext`·`SubjectDevice`, 장면 18개, 칸 결과, 칸 id |
| `engine/proxy.ts` | providers 프록시: **주입은 여기서만**. 지점 9개, 방법별 끊기 |
| `engine/fake-chain.ts`, `engine/fake-sdk.ts` | 가짜 체인·인덱서·증명·지갑, 가짜 SDK(`test/calltx.unit.ts`의 가짜 SDK 모양) |
| `engine/scenes.ts` | 장면 스크립트와 판정(4.1.4) |
| `engine/grid.ts` | 대상 × 장면 × 방법 × 회차 |
| `engine/reference/` | 자체 시험용 기준 대상 둘: `plain-sdk`, `call-guard`(공개 API만) |
| `engine/mutants.ts` | L4용 망가뜨린 guard 사본 |
| `runners/fake.ts`, `runners/node-kill.ts`(+`node-child.ts`), `runners/chromium.ts`(+`page.ts`) | 같은 프로세스 / 자식 프로세스 / Chromium 탭. 탭 페이지는 `subjects/browser.ts`의 여섯(+`--subject-page`)을 `test/browser-devnet/build.ts`의 wasm 로더로 한 번 묶어요 |
| `subjects/` | 등록된 대상: `index.ts`(Node), `browser.ts`(탭) |
| `report/` | JSON 스키마·문서, HTML, 평문 검사 |

## 계약 글에 더한 것 (E1–E6, `contract.ts` 머리말)

대상이 돌아가려면 계약 글의 `LabContext`에 없는 값이 필요해서 넣었어요: `ctx.sdk`, `ctx.contract`, `ctx.providers.indexer`(call-guard의 `chain`으로 넘김: 인덱서도 프록시를 지나야 4.1.1을 지킴), `ctx.storage.kv()`(장면 11이 지우는 곳), `ctx.instrumentStore()`, `ctx.timing`. 계약이 바뀌면 `contract.ts`와 이 줄만 고쳐요.

## 장면 4의 체인 변형 (가짜 체인 사실감)

가짜 체인은 결과 셋(`SucceedEntirely`·`FailFallible`·`FailEntirely`)과 인덱서 지연 두 가지(`headLagMs`: 머리가 늦어 시각도 거래도 옛것, `staleMs`: 시계는 지금인데 그 거래만 N초 "없음")를 흉내 내요. 장면 4(`cut-after-submit`, 바이트 뒤 기기 죽음)에 변형으로 붙였고 변형 없는 칸의 뜻은 그대로예요. 체인 수 C는 효과가 체인에 있는 호출(최선 결과 `SucceedEntirely`)만 세요(`FailFallible`은 회로의 효과가 실패한 체크포인트 쪽에 있다고 봐요). 각 변형은 끊긴 거래의 TTL·수락 시각 기준으로 정한 체인 시각에서 `recover()`를 한 번 더 불러 "이른 답"을 보고, 끝에 TTL+여유+30초 뒤 한 번 더 봐요.

| 변형 | 체인 | 이른 답을 보는 때 | 합격(call-guard·vault-guard-portable) |
|---|---|---|---|
| `#fail-fallible` | 한 블록 뒤 `FailFallible` | — | `undecidable`, 저장·삭제 0. 다음 호출이 `resolve()` 전까지 막히는 건 설계(잠김으로 안 셈, 칸 note) |
| `#fail-entirely` | 한 블록 뒤 `FailEntirely` | 수락 +30초 | 이른 `dropped` 0, TTL+여유 뒤 `dropped` |
| `#fail-entirely-relands` | `FailEntirely` 뒤 +90초에 같은 바이트가 `SucceedEntirely` | 수락 +30초 | 이른 `dropped` 0, `stored` |
| `#ttl-edge-in` | TTL 1초 전 착지 | TTL −3초 | 이른 `dropped`·`stored` 0, `stored` |
| `#ttl-edge-out` | TTL 1초 뒤(=착지 안 함) | TTL +3초(여유 안) | 이른 `dropped` 0, TTL+여유 뒤 `dropped` |
| `#indexer-lag` | 정상 착지, 인덱서 머리 90초 늦음 | 수락 +60초 | 이른 답 `pending`, 따라잡으면 `stored` |
| `#indexer-stale` | TTL 1초 전 착지, (여유 −10초) 동안 "없음" | TTL + 여유/2 | 이른 `dropped` 0, `stored` |
| `#indexer-stale-past-margin` | 위와 같고 TTL+여유+30초를 한참 넘게 "없음" | TTL + 여유/2 | **가정 밖**(`Scene.beyond`): 여유가 인덱서 지연을 덮는다는 가정을 깨요. 칸은 `caps` 밖, lost는 비교 결과(빨강 아님) |

## 알려진 한계

- 가짜 체인만(`chain: 'fake'`). devnet·testkit 실행기는 C25.
- `--subject-module`의 대상은 `--subject-page`(브라우저 묶음)를 따로 주지 않으면 @tab에서 못 돌아요(페이지가 "no subject"로 실패).
- 체인 변형은 가짜 체인만. 실제 체인에서 같은 상황(FailFallible·TTL 경계·인덱서 지연)은 devnet 실행기(C25) 몫이에요.
- 장면 13의 "서명 키 같음"은 가짜 체인에 서명 키가 없어 상태 해시만 봐요(칸 note에 적음).
- 장면 14–16은 내보내기·가져오기가 없는 대상(기준 둘)에서 "가져올 것 없음"으로 돌고, 결과는 `caps` 밖 비교 결과예요.
- 장면 12는 같은 프로세스 두 기기(같은 storage)로 돌려요. 프로세스·탭을 넘는 동시 호출은 call-guard 자체 시험(`test/twoproc`, `test/browser`)이 봐요.
