# lab 보고서 형식 (`call-guard-lab-report/1`)

`call-guard lab`이 `--out` 폴더(기본 `./lab-report`)에 세 파일을 써요. 기계 검사용 스키마는 `lab/report/schema.json`(JSON Schema 2020-12)이고, `lab/report/validate.ts`가 의존성 없이 검사해요(`test/lab/report.unit.ts`).

| 파일 | 내용 |
|---|---|
| `report.json` | 아래 문서 하나 |
| `runs.jsonl` | 칸 회차마다 한 줄(`cells[]`의 항목과 같은 모양). 원자료로 커밋하는 파일 |
| `report.html` | `report.json`만으로 만든 HTML 한 장(스크립트·외부 자원 없음) |

## 최상위

| 필드 | 뜻 |
|---|---|
| `schema` | `"call-guard-lab-report/1"` |
| `createdAt` | ISO 시각(표시용) |
| `chain` | `"fake"`(이 판). devnet 실행기(C25)는 `"devnet"` |
| `runners` | 쓴 실행기: `fake`(같은 프로세스, `@block`), `node-kill`(자식 프로세스 SIGKILL, `@kill`), `chromium`(탭 닫기, `@tab`) |
| `methods` | 장면 1–9에 쓴 끊는 방법 |
| `runs` | 칸당 회차 |
| `durationMs` | 격자 전체 시간 |
| `subjects[]` | `{ name, caps, asserted }`. `asserted`면 합격 단정 대상(`call-guard`, `vault-guard-portable`, 이름의 `~` 앞 기준) |
| `scenes[]` | 18장면 `{ n, name, point?, needs, variants?, inject, pass }`(CONTRACTS 4.2 그대로) |
| `cells[]` | 칸 회차 기록(아래) |
| `summary` | 집계(아래) |
| `plaintext` | `{ files, hits }`: 세 파일 + 터미널 출력에서 찾은 비밀 형태 수(L6). 0이 아니면 종료 코드 3 |

## 칸 (`cells[]`, `runs.jsonl` 한 줄)

| 필드 | 뜻 |
|---|---|
| `id` | `<대상>/<장면>@<방법>[#변형]`, 주입 없는 기준 회차는 `<대상>/baseline`. 변형 이름은 `[a-z][a-z0-9-]*`(장면 4의 체인 변형 `#fail-entirely-relands` 따위) |
| `subject`, `scene`, `n`, `method?`, `variant?`, `run` | 칸 좌표, 회차는 1부터 |
| `result` | `ok · lost · double · stuck · wrong-verdict · not-run · unverified · incomplete` |
| `inCaps` | 장면의 `needs`를 대상 `caps`가 다 가짐. 밖이면 `lost`·`stuck`은 비교 결과 |
| `asserted`, `red` | `red` = 종료 코드에 셈: `not-run`은 언제나, 그 밖은 단정 대상의 `double`·`wrong-verdict`, `caps` 안의 `lost`·`stuck` |
| `reached` | 주입 지점 도달(`null`: 프록시 주입 없는 장면) |
| `chain` | `"fake"` |
| `counts` | `{ chain, device, intended }`: 체인에 착지한 호출 수, 기기 상태가 뜻하는 호출 수, lab이 한 호출 수. 못 읽으면 `null` |
| `outcomes`, `verdicts` | 대상이 낸 복구 결과·가져오기 판정 낱말(`^[a-z][a-z0-9-]{0,39}$`, 아니면 `other`) |
| `note` | lab이 쓴 짧은 설명(300자 이하) |
| `ms` | 칸 시간 |

판정 순서(`lab/engine/scenes.ts`): 지점 미도달 `unverified` → 판정 값 없음 `incomplete` → 프록시 우회 `not-run` → 체인 > 호출 `double` → 기기 > 체인 또는 장면 판정 틀림(단정 대상) `wrong-verdict` → 기기 < 체인 `lost` → 복구·TTL+여유+30초 뒤에도 다음 호출 실패 `stuck` → `ok`.

## 집계 (`summary`)

`total`, `byResult`(결과별 수), `red`, `redCells`, `unverified`, `incomplete`, `notRun`, `exitCode`, `subjects.<이름>`(`byResult`, `red`, `losesIn`, `stuckIn`: 그 대상이 잃은·막힌 칸을 그대로 적음, C9 M4).

`exitCode`: 0 초록 · 1 `red` 또는 `not-run`이 있음 · 2 단정 대상에 `unverified`·`incomplete`만 있음(R-6, 통과도 실패도 아님). CLI는 여기에 3(평문 발견)·4(사용법)를 더해요.

## 들어가지 않는 것 (CONTRACTS 0.7·0.9, L6)

비공개 상태, 상태 해시, 표식 문자열, 서명 키, 비밀번호, 인덱서 id·커서. 기기 상태는 lab 안에서만 해시를 호출 수로 바꾸고 수만 적어요. `lab/report/plaintext.ts`가 표식(글자·hex·base64), sk 바이트(hex·base64), 도달 가능한 모든 호출 수의 상태 해시, lab 일지 비밀번호를 세 파일과 터미널 출력에서 찾아요.
