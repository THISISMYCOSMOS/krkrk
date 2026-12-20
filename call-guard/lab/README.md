# call-guard lab (손실 시험기)

한 명령으로 대상(DApp 구현)을 18장면에 돌려 "체인에 착지한 호출을 기기가 잃는지" 격자로 보여 줘요. 계약: `lab/engine/contract.ts`(CONTRACTS 4절 / LAB-CONTRACT를 한 파일로 옮김).

```sh
node lab/cli.ts lab                      # 가짜 체인, 장면 1–9 @block + 10–18 + baseline, 대상 plain-sdk·call-guard (약 10초)
node lab/cli.ts lab --runner all         # + @kill(자식 프로세스 SIGKILL) + @tab(Chromium 탭 닫기, PLAYWRIGHT_PATH 필요)
node lab/cli.ts lab --mutants            # L4: test/mutants.ts의 망가뜨리기를 넣은 guard 사본마다 빨간 칸 확인
node lab/cli.ts lab --subject-module my-subject.ts --subjects my-app   # 내 대상(LabSubject) 붙이기
```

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
| `runners/fake.ts`, `runners/node-kill.ts`(+`node-child.ts`), `runners/chromium.ts`(+`page.ts`) | 같은 프로세스 / 자식 프로세스 / Chromium 탭 |
| `report/` | JSON 스키마·문서, HTML, 평문 검사 |

## 계약 글에 더한 것 (E1–E6, `contract.ts` 머리말)

대상이 돌아가려면 계약 글의 `LabContext`에 없는 값이 필요해서 넣었어요: `ctx.sdk`, `ctx.contract`, `ctx.providers.indexer`(call-guard의 `chain`으로 넘김: 인덱서도 프록시를 지나야 4.1.1을 지킴), `ctx.storage.kv()`(장면 11이 지우는 곳), `ctx.instrumentStore()`, `ctx.timing`. 계약이 바뀌면 `contract.ts`와 이 줄만 고쳐요.

## 알려진 한계

- 가짜 체인만(`chain: 'fake'`). devnet·testkit 실행기는 C25.
- `@tab` 실행기는 내장 대상 둘만 페이지에 묶어요(`--subject-module`은 같은 프로세스·`@kill`만).
- 장면 13의 "서명 키 같음"은 가짜 체인에 서명 키가 없어 상태 해시만 봐요(칸 note에 적음).
- 장면 14–16은 내보내기·가져오기가 없는 대상(기준 둘)에서 "가져올 것 없음"으로 돌고, 결과는 `caps` 밖 비교 결과예요.
- 장면 12는 같은 프로세스 두 기기(같은 storage)로 돌려요. 프로세스·탭을 넘는 동시 호출은 call-guard 자체 시험(`test/twoproc`, `test/browser`)이 봐요.
