# lab 보고서 형식 (`call-guard-lab-report/2`)

/1 → /2 (LAB3): 칸에 `interventions`·`human`, 최상위에 `aliases`·`skipped`, `scenes[]`에 `methods`·`beyond`, 집계에 개입 수가 붙었어요. 장면은 25개(1–26, 22는 별칭, 27은 뺌). 골라야만 도는 장면 28(`join-fresh-secret`, N1)은 그 칸이 있는 보고서의 `scenes[]`에만 나와요(칸 `n` 최댓값 26 → 28, 형식 이름은 그대로).

`call-guard lab`이 `--out` 폴더(기본 `./lab-report`)에 세 파일을 써요. 기계 검사용 스키마는 `lab/report/schema.json`(JSON Schema 2020-12)이고, `lab/report/validate.ts`가 의존성 없이 검사해요(`test/lab/report.unit.ts`).

| 파일 | 내용 |
|---|---|
| `report.json` | 아래 문서 하나 |
| `runs.jsonl` | 칸 회차마다 한 줄(`cells[]`의 항목과 같은 모양). 원자료로 커밋하는 파일 |
| `report.html` | `report.json`만으로 만든 HTML 한 장(스크립트·외부 자원 없음) |

## 최상위

| 필드 | 뜻 |
|---|---|
| `schema` | `"call-guard-lab-report/2"` |
| `createdAt` | ISO 시각(표시용) |
| `chain` | `"fake"`(이 판). devnet 실행기(C25)는 `"devnet"` |
| `runners` | 쓴 실행기: `fake`(같은 프로세스, `@block`), `node-kill`(자식 프로세스 SIGKILL, `@kill`), `chromium`(탭 닫기, `@tab`) |
| `methods` | 장면 1–9와 `methods`를 가진 장면(19–26)에 쓴 끊는 방법 |
| `runs` | 칸당 회차 |
| `durationMs` | 격자 전체 시간 |
| `subjects[]` | `{ name, caps, asserted }`. `asserted`면 합격 단정 대상(`call-guard`, `vault-guard-portable`, 이름의 `~` 앞 기준) |
| `scenes[]` | 25장면 `{ n, name, point?, needs, variants?, methods?, beyond?, inject, pass }`(CONTRACTS 4.2, FABLE-JUDGE-GRID 2). `methods`: 이 장면을 돌리는 방법(없으면 1–9는 전부, 10–18은 방법 없이 한 번). `beyond`: 가정 밖 변형 이름(`""` = 변형 없는 칸). 그 칸은 `inCaps: false`, 비교 결과 |
| `aliases[]` | `{ n, name, target, note }`: FABLE-JUDGE-GRID 2의 이름을 이미 있는 칸으로 돌림(22 `fail-entirely-then-lands` → `cut-after-submit#fail-entirely-relands`, 23 (나) `fail-fallible#cut` → `cut-after-submit#fail-fallible`). `--scenes`에 별칭을 주면 대상 칸을 돌려요 |
| `skipped[]` | `{ n, name, why }`: 돌리지 않는 장면(27 `era-change-hidden-landing`: 전제를 재현할 수 없음) |
| `cells[]` | 칸 회차 기록(아래) |
| `summary` | 집계(아래) |
| `plaintext` | `{ files, hits }`: 세 파일 + 터미널 출력에서 찾은 비밀 형태 수(L6). 0이 아니면 종료 코드 3 |

## 칸 (`cells[]`, `runs.jsonl` 한 줄)

| 필드 | 뜻 |
|---|---|
| `id` | `<대상>/<장면>[@<방법>][#변형]`, 주입 없는 기준 회차는 `<대상>/baseline`. `@방법`은 장면 1–9와 `methods`를 가진 장면에만 붙어요. 변형 이름은 `[a-z][a-z0-9-]*`(장면 4의 체인 변형 `#fail-entirely-relands` 따위) |
| `subject`, `scene`, `n`, `method?`, `variant?`, `run` | 칸 좌표, 회차는 1부터 |
| `result` | `ok · lost · double · stuck · wrong-verdict · not-run · unverified · incomplete` |
| `inCaps` | 장면의 `needs`를 대상 `caps`가 다 가짐. 밖이면 `lost`·`stuck`은 비교 결과 |
| `asserted`, `red` | `red` = 종료 코드에 셈: `not-run`은 언제나, 그 밖은 단정 대상의 `double`·`wrong-verdict`, `caps` 안의 `lost`·`stuck` |
| `reached` | 주입 지점 도달(`null`: 프록시 주입 없는 장면) |
| `chain` | `"fake"` |
| `counts` | `{ chain, device, intended }`: 체인에 착지한 호출 수, 기기 상태가 뜻하는 호출 수, lab이 한 호출 수. 못 읽으면 `null` |
| `outcomes`, `verdicts` | 대상이 낸 복구 결과·가져오기 판정 낱말(`^[a-z][a-z0-9-]{0,39}$`, 아니면 `other`) |
| `interventions` | 이 칸에서 사람이 나서야 했던 횟수(정수, 옛 /1 기록을 합칠 때만 `null`). 아래 규칙 |
| `human` | `{ words, actions, after }`: 사람이 본 낱말(`PERSON_WORDS` 중 나온 것과 `busy-late`), lab이 사람 대신 한 일(`resolve-store` · `resolve-drop` · `discard` · `force-discard` · …), 그 뒤 다시 센 결과(`ok` 따위, 대상에 `resolve`가 없으면 `none`, 사람 단계가 없었으면 `null`) |
| `note` | lab이 쓴 짧은 설명(300자 이하) |
| `ms` | 칸 시간 |

판정 순서(`lab/engine/scenes.ts`): 지점 미도달 `unverified` → 판정 값 없음 `incomplete` → 프록시 우회 `not-run` → 체인 > 호출 `double` → 기기 > 체인 또는 장면 판정 틀림(단정 대상) `wrong-verdict` → 기기 < 체인 `lost` → 복구·TTL+여유+30초 뒤에도 다음 호출 실패 `stuck` → `ok`.

/2부터 모든 장면이 다음 호출을 직접 해요(손으로 넣은 `next: true`도, `stuck` 면제도 없음). 다음 호출이 실패하면 판정을 정한 뒤 lab이 사람 대신 대상의 `resolve(hint)`(E9)를 부르고(체인이 아는 대로: 착지했으면 store, 아니면 drop) 한 번 더 호출해 `human.after`를 적어요. 결과 칸은 바뀌지 않아요.

개입 수: `interventions = max(사람 장면 수, 사람 행동 수, 다음 호출 실패면 1)`. 사람 장면 = 열린 기기 하나의 recover()·가져오기 결과에 `conflict` · `undecidable` · `foreign` · `unreadable` · `recover-failed`가 있거나, TTL+여유+30초가 지난 recover에 `busy`가 남은 것(`busy-late`).

`red` 면제: 단정 대상의 `stuck`은 대상 자신의 사람 길이 한 번에 풀고(`human.after: "ok"`) 장면 판정이 맞을 때만 `red`가 아니에요(통과 문장 자체가 "사람이 정한다"인 경우). 결과는 `stuck` 그대로, 개입으로 셈.

## 집계 (`summary`)

`total`, `byResult`(결과별 수), `red`, `redCells`, `unverified`, `incomplete`, `notRun`, `exitCode`, `interventions`(모든 칸 합), `subjects.<이름>`(`byResult`, `red`, `losesIn`, `stuckIn`: 그 대상이 잃은·막힌 칸을 그대로 적음, C9 M4; `interventions` 합, `interventionRuns` 개입이 1 이상인 회차 수, `personActions` lab이 사람 대신 한 행동 수, `interventionIn` 개입이 있던 칸).

`exitCode`: 0 초록 · 1 `red` 또는 `not-run`이 있음 · 2 단정 대상에 `unverified`·`incomplete`만 있음(R-6, 통과도 실패도 아님). CLI는 여기에 3(평문 발견)·4(사용법)를 더해요.

## 들어가지 않는 것 (CONTRACTS 0.7·0.9, L6)

비공개 상태, 상태 해시, 표식 문자열, 서명 키, 비밀번호, 인덱서 id·커서. 기기 상태는 lab 안에서만 해시를 호출 수로 바꾸고 수만 적어요. `lab/report/plaintext.ts`가 표식(글자·hex·base64), sk 바이트(hex·base64), 도달 가능한 모든 호출 수의 상태 해시, lab 일지 비밀번호를 세 파일과 터미널 출력에서 찾아요.
