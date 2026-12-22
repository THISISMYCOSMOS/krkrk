# call-guard lab (손실 시험기)

한 명령으로 대상(DApp 구현)을 25장면(1–26, 22는 별칭, 27은 뺌; 장면 4는 체인 변형 8개 더)에 돌려 "체인에 착지한 호출을 기기가 잃는지"와 "사람이 몇 번 나서야 했는지"를 격자로 보여 줘요. 계약: `lab/engine/contract.ts`(CONTRACTS 4절 / LAB-CONTRACT를 한 파일로 옮김).

> 이 글의 `node lab/cli.ts …`·`node test/…` 명령과 `test/`·`docs/`·`lab/*.ts` 경로는 **저장소를 받은 폴더(`call-guard/`)** 기준이에요. 꾸러미를 설치한 앱에서는 `npx call-guard lab`으로 `--runner fake`(기본)와 `--runner kill`만 돌아요. `--runner tab`·`all`, `--bench`, `--mutants`는 저장소의 소스·시험 파일이 필요해서 한 줄 오류로 멈춰요(종료 4). 등록된 대상은 `--subject-module` 없이 이름만 주면 되고(`npx call-guard lab --subjects journal-c`, 선택 peer인 `@midnightntwrk/midnight-js-level-private-state-provider` 필요), `--subject-module`에는 내 파일을 주세요.

```sh
node lab/cli.ts lab                      # 가짜 체인, 장면 1–9 @block + 10–18 + 19–26 @block + baseline, 대상 plain-sdk·call-guard (약 20초)
node lab/cli.ts lab --runner all         # + @kill(자식 프로세스 SIGKILL) + @tab(Chromium 탭 닫기, PLAYWRIGHT_PATH 필요)
node lab/cli.ts lab --mutants            # L4: test/mutants.ts의 망가뜨리기를 넣은 guard 사본마다 빨간 칸 확인
node lab/cli.ts lab --subject-module my-subject.ts --subjects my-app   # 내 대상(LabSubject) 붙이기
node lab/cli.ts lab --runner tab --subjects journal-c,official-best   # 등록된 대상 아홉 모두 @tab 가능 (PLAYWRIGHT_PATH)
node lab/cli.ts lab --scenes fail-entirely-then-lands                   # FABLE-JUDGE-GRID 2의 이름(별칭)도 받아요: 22 → cut-after-submit#fail-entirely-relands
node test/lab/grid3.ts                    # LAB3 격자 셋(test/logs/lab-grid3/{fake,kill,tab})을 합쳐 report와 test/logs/lab-grid3-summary.txt
node lab/cli.ts lab --scenes 'cut-after-submit#fail-entirely-relands'  # 장면 4의 체인 변형 하나만 (name# = 변형 없는 칸만)
```

대상: 내장 `plain-sdk`·`call-guard`(기본) + 등록된 일곱 `memory-sdk`·`journal-c`·`journal-c@level`·`journal-c+lock`·`journal-c@own-reader`·`official-best`·`vault-guard-portable`(`lab/subjects/`, 이름을 주면 불러옴). 세 실행기 모두 아홉을 돌려요. `--subject-module`의 대상을 @tab에서 돌리려면 그 브라우저 쪽 묶음을 `--subject-page <file>`로 줘요(같은 내보내기 모양).

결과는 `--out`(기본 `./lab-report`)의 `report.json`·`report.html`·`runs.jsonl`. 형식은 `lab/report/SCHEMA.md`.

## 구조

| 경로 | 역할 |
|---|---|
| `engine/contract.ts` | `LabSubject`·`LabContext`·`SubjectDevice`, 장면 25개·별칭·뺀 장면, 칸 결과, 칸 id |
| `engine/proxy.ts` | providers 프록시: **주입은 여기서만**. 지점 9개, 방법별 끊기 |
| `engine/fake-chain.ts`, `engine/fake-sdk.ts` | 가짜 체인·인덱서·증명·지갑, 가짜 SDK(`test/calltx.unit.ts`의 가짜 SDK 모양) |
| `engine/scenes.ts` | 장면 스크립트, 판정(4.1.4), 사람 단계와 개입 수(LAB3) |
| `engine/grid.ts` | 대상 × 장면 × 방법 × 회차 |
| `engine/reference/` | 자체 시험용 기준 대상 둘: `plain-sdk`, `call-guard`(공개 API만) |
| `engine/mutants.ts` | L4용 망가뜨린 guard 사본 |
| `runners/fake.ts`, `runners/node-kill.ts`(+`node-child.ts`), `runners/chromium.ts`(+`page.ts`) | 같은 프로세스 / 자식 프로세스 / Chromium 탭. 탭 페이지는 `subjects/browser.ts`의 여섯(+`--subject-page`)을 `test/browser-devnet/build.ts`의 wasm 로더로 한 번 묶어요 |
| `subjects/` | 등록된 대상: `index.ts`(Node), `browser.ts`(탭). journal-c 변형 셋: `journal-c-level.ts`, `journal-c-lock.ts`(+`journal-c-lock-node.ts`), `journal-c-own-reader.ts` |
| `runners/corrupt.ts` | 장면 26: 기기 storage의 일지 파일을 반으로 자름(상태 저장소·잠금·salt 제외) |
| `report/` | JSON 스키마·문서, HTML, 평문 검사 |

## 계약 글에 더한 것 (E1–E12, `contract.ts` 머리말)

대상이 돌아가려면 계약 글의 `LabContext`에 없는 값이 필요해서 넣었어요: `ctx.sdk`, `ctx.contract`, `ctx.providers.indexer`(call-guard의 `chain`으로 넘김: 인덱서도 프록시를 지나야 4.1.1을 지킴), `ctx.storage.kv()`(장면 11이 지우는 곳), `ctx.instrumentStore()`, `ctx.timing`. LAB3에서 넷 더: E9 `resolve(hint)`(대상이 사람에게 남긴 것을 사람이 정하는 길, 선택), E10 `ctx.providers.indexerFetch`(인덱서 GraphQL을 fetch 모양으로, 프록시 경유), E11 lab의 상태 저장소 대역이 공식 Level 저장소처럼 계정마다 따로(`private-state` / `private-state~<계정>`), E12 `labSetState(s)`(장면 25: 다른 프로그램처럼 상태 저장소에 씀, 선택). N1에서 하나 더: E13 `join(o?)`(골라야만 도는 장면 28: 앱이 시작할 때 하는 대로 계약에 붙음. `o.create`는 사람이 "새 참가자로 시작"을 고른 것, 선택. 가짜 SDK의 `findDeployedContract`는 midnight-js-contracts 6.0.0 `setOrGetInitialPrivateState`를 가지마다 그대로 옮겼어요). 계약이 바뀌면 `contract.ts`와 이 줄만 고쳐요.

## 장면 4의 체인 변형 (가짜 체인 사실감)

가짜 체인은 결과 셋(`SucceedEntirely`·`FailFallible`·`FailEntirely`)과 인덱서 지연 두 가지(`headLagMs`: 머리가 늦어 시각도 거래도 옛것, `staleMs`: 시계는 지금인데 그 거래만 N초 "없음")를 흉내 내요. 장면 4(`cut-after-submit`, 바이트 뒤 기기 죽음)에 변형으로 붙였고 변형 없는 칸의 뜻은 그대로예요. 체인 수 C는 효과가 체인에 있는 호출(최선 결과 `SucceedEntirely`)만 세요(`FailFallible`은 회로의 효과가 실패한 체크포인트 쪽에 있다고 봐요). 각 변형은 끊긴 거래의 TTL·수락 시각 기준으로 정한 체인 시각에서 `recover()`를 한 번 더 불러 "이른 답"을 보고, 끝에 TTL+여유+30초 뒤 한 번 더 봐요.

| 변형 | 체인 | 이른 답을 보는 때 | 합격(call-guard·vault-guard-portable) |
|---|---|---|---|
| `#fail-fallible` | 한 블록 뒤 `FailFallible` | — | `undecidable`, 저장·삭제 0. LAB3부터 다음 호출이 막히면 `stuck`(면제 없음); 사람이 `resolve(drop)`해서 풀리면 빨강 아님, 개입 1 |
| `#fail-entirely` | 한 블록 뒤 `FailEntirely` | 수락 +30초 | 이른 `dropped` 0, TTL+여유 뒤 `dropped` |
| `#fail-entirely-relands` | `FailEntirely` 뒤 +90초에 같은 바이트가 `SucceedEntirely` | 수락 +30초 | 이른 `dropped` 0, `stored` |
| `#ttl-edge-in` | TTL 1초 전 착지 | TTL −3초 | 이른 `dropped`·`stored` 0, `stored` |
| `#ttl-edge-out` | TTL 1초 뒤(=착지 안 함) | TTL +3초(여유 안) | 이른 `dropped` 0, TTL+여유 뒤 `dropped` |
| `#indexer-lag` | 정상 착지, 인덱서 머리 90초 늦음 | 수락 +60초 | 이른 답 `pending`, 따라잡으면 `stored` |
| `#indexer-stale` | TTL 1초 전 착지, (여유 −10초) 동안 "없음" | TTL + 여유/2 | 이른 `dropped` 0, `stored` |
| `#indexer-stale-past-margin` | 위와 같고 TTL+여유+30초를 한참 넘게 "없음" | TTL + 여유/2 | **가정 밖**(`Scene.beyond`): 여유가 인덱서 지연을 덮는다는 가정을 깨요. 칸은 `caps` 밖, lost는 비교 결과(빨강 아님) |

## 시간: 체인 시계와 lab이 기다리는 시간

- 체인 시각은 물을 때만 가요. 한 번에 1초(`tickMs`)라서 2 ms마다 묻는 대상이 블록을 곧 봐요. 이 빨리 감기는 **이어서 묻는 처음 300번**(`fastAsks`, 체인 시간 5분)까지이고, 그 뒤로는 실제로 흐른 시간만큼만 가요. 증명·서명·제출을 하거나 lab이 시계를 옮기면 다시 처음부터 세요. 이 제한이 없으면 30초 기다리는 동안 체인은 4시간이 지나서, 기다림 한 번에 모든 TTL이 지나가요.
- lab은 호출·`recover()`·`resolve()` 하나를 60초(`CALL_TIMEOUT_MS`)까지 기다려요. 예전 값 20초는 지갑 거절 뒤 call-guard의 기본 확인 시간(`refusedSettleMs` 30초)보다 짧아서, 앱이 답하기 전에 lab이 끊고 `stuck`으로 셌어요(`S3.wallet-reject.other-tab`).
- 두 규칙은 모든 대상에 똑같아요. call-guard에만 따로 주는 설정은 없고, 지갑 거절 칸은 기본값 그대로 최대 30초를 기다려요. 바꾸기 전후를 아홉 대상 × 146칸으로 견줘 보면 그 칸의 두 대상(call-guard·vault-guard-portable)만 `stuck` → `ok`로 달라지고 나머지 1312칸은 관찰값(실제 걸린 시간·오류 문구 빼고)이 같아요.

## LAB3: 다음 호출은 언제나 직접, 개입 수 (docs/FABLE-JUDGE-GRID.md 2·4)

- **엄격한 다음 호출**: 모든 장면이 끝에서 다음 호출을 직접 해요(`finish()`). 손으로 넣던 `next: true`(장면 15·16·17·18)와 `stuck` 면제(`skipStuck`: 4#fail-fallible, 18)를 없앴어요. 사람에게 남기는 항목(call-guard의 foreign·undecidable·conflict·unreadable)으로 다음 호출을 막는 대상은 남들과 똑같이 `stuck`이에요.
- **사람 단계**: 판정을 정한 뒤 다음 호출이 실패했으면 lab이 사람 대신 대상의 `resolve({ landed })`(E9)를 부르고(체인이 아는 대로: 착지 → store, 아니면 drop; 다른 망 → discard; 읽을 수 없음 → discard; 시대가 달라 못 정함 → force discard) 한 번 더 호출해 `human.after`에 적어요. `resolve`가 없는 대상은 `after: none`(파일을 손으로 고치는 것 말고는 길이 없음). 결과 칸은 바뀌지 않아요.
- **개입 수** = `max(사람 장면 수, 사람 행동 수, 다음 호출이 실패했으면 1)`. 사람 장면 = 열린 기기 하나의 recover()·가져오기 결과에 `conflict`·`undecidable`·`foreign`·`unreadable`·`recover-failed`가 있거나 TTL+여유+30초 뒤에도 `busy`인 것. 칸(`interventions`, `human`), 집계(`summary.interventions`, 대상별 `interventions`·`interventionRuns`·`personActions`·`interventionIn`), HTML, 터미널 격자에 나와요.
- **빨강 면제**: 단정 대상의 `stuck`은 대상 자신의 사람 길이 한 번에 풀고(`after: ok`) 장면 판정이 맞을 때만 빨강이 아니에요(통과 문장이 "사람이 정한다"인 경우). 풀리지 않으면 빨강이에요.
- **vault-guard-portable의 사람 길**: call-guard 기준 대상과 같은 항목 처리 뒤, vault가 "이 저장소는 다른 망 것"(`VaultNetworkError`, 옛 이름 VaultForeignNetworkError)이면 그 오류가 말하는 대로 `archive()` + `rebaseNetwork()`(행동 하나 `archive-rebase`). vault의 chain에는 portable의 labAnchor와 같은 고정 lab 값 `anchor()`를 붙였어요.
- **발견(장면 17, vault-guard-portable)**: genesis가 바뀐 뒤 vault는 옛 망의 저장소를 거부하고, 자기 길(`archive-rebase`)은 저장소를 비워요. lab의 장면 17 모형(같은 계약 주소가 새 망에서 이어짐: 체인 수 = 옛 망 1 + 새 망)으로는 기기 1 / 체인 2 = `stuck`, `after: lost`, 빨강. 실제 망 재시작에서는 계약도 사라지므로 이 모형이 맞는지는 판단할 일이에요(lab은 고치지 않고 그대로 적음). call-guard는 discard 한 번으로 풀려요(`after: ok`).

### 장면 19–26

| n | 장면 | 하는 일 | 방법 |
|---|---|---|---|
| 19 | `account-switch` `#first`·`#later` | 계정 A로 4번 끊김(착지) → 같은 기기를 계정 B로 열어 recover·B 호출 → A로 돌아와 recover·A 호출. 체인 수·기기 수는 계정마다(거래에 계정 표시), 나쁜 쪽을 칸 결과로 | block kill tab |
| 20 | `network-detour` | 망 X에서 4번 끊김 → genesis가 다른 망 Y(시각이 TTL+여유+30초를 넘음)를 보며 recover → X로 돌아와 recover·호출 | block kill tab |
| 21 | `two-processes` `''`·`#kill-holder` | 진짜 Node 자식 프로세스 둘 / Chromium 탭 둘이 같은 storage에 동시 50회; `#kill-holder`: 한쪽이 4번 지점에서 SIGKILL·탭 닫힘, 다른 쪽이 이어서 | kill tab |
| 22 | (별칭) `fail-entirely-then-lands` | = `cut-after-submit#fail-entirely-relands` | — |
| 23 | `fail-fallible` (+ 별칭 `fail-fallible#cut` = `cut-after-submit#fail-fallible`) | 끊김 없이 FailFallible로 기록 | block kill tab |
| 24 | `ttl-boundary-lag` `''`·`#replica` | TTL 1초 전 착지, TTL+여유+60초에 인덱서가 따라잡는 중(한 요청 안에서 거래 조회는 옛 높이, 블록 필드는 새 높이) / `#replica`: 요청마다 앞선·뒤처진 복제본을 번갈아. 이 장면의 E3은 `src/chain/indexer.ts`의 `indexerChain`(가짜 GraphQL 위) | block kill tab |
| 25 | `store-changed-outside` `#other`·`#next` | 4번 끊김 뒤 다른 프로그램이 상태 저장소에 씀(`#other`: 어느 호출 수와도 안 맞음 = 가정 밖, `#next`: 끊긴 호출의 다음 상태) | block kill tab |
| 26 | `journal-unreadable` | 4번 끊김 뒤 일지(상태 저장소 밖) 파일·IndexedDB 값을 반으로 자름 = 가정 밖 | block kill tab |
| 27 | (뺌) `era-change-hidden-landing` | 아래 "알려진 한계" | — |

### journal-c 변형 셋 (journal-c는 그대로)

| 대상 | 바꾼 것 | 줄 수(빈 줄·주석 줄 제외) |
|---|---|---|
| `journal-c` | — (강한 C) | 49 |
| `journal-c@level` | 상태 저장소 = 공식 Level provider(계정마다), 표시 `// @level` | 54 (journal-c 대비 +9 / −4) |
| `journal-c+lock` | 호출·recover를 상태마다 잠금으로 감쌈("C + 규칙" 기준 줄, stop line 2). 브라우저: Web Locks, Node: O_EXCL 잠금 파일(5초 대기, 살아 있는지 확인 없음), 표시 `// +lock`, `caps.tabs: true` | 59 + 8(`journal-c-lock-node.ts`) (+16 / −6) |
| `journal-c@own-reader` | lab의 일관된 observe 대신 자기 GraphQL 한 요청(블록 시각 + 거래 조회, E10), 표시 `// @own-reader` | 58 (+12 / −3) |

Node의 `journal-c+lock`은 잠금 파일에 주인 확인이 없어서, SIGKILL된 쪽이 남긴 파일 때문에 그 storage의 이후 호출이 모두 5초 기다린 뒤 `busy`예요(@kill 칸). Chromium에서는 닫힌 탭의 Web Lock이 같이 풀려요.

LAB3 격자(`test/logs/lab-grid3-summary.txt`): 아홉 대상 × 모든 장면 @block × 10회, LAB3 장면(19–26, 별칭 둘)만 @kill·@tab 1회. 옛 장면(1–18)의 @kill·@tab은 LAB2 격자(`test/logs/lab-grid`, 여섯 대상)에만 있고, journal-c 변형 셋은 옛 장면을 @kill·@tab에서 돌리지 않았어요.

그 격자에서(가짜 체인, 3654칸 회차):
- call-guard가 journal-c와 다른 칸 23/64, journal-c+lock과 다른 칸 23/64. journal-c(+lock)가 잃거나 틀리고 call-guard가 수를 지키는 칸: 4#fail-entirely-relands, 19 둘(#first는 C가 A의 호출을 B 저장소에 씀 = wrong-verdict), 20, (journal-c만) 12 device-two-tabs·21, (+lock만 @kill) 잠금 파일이 남은 칸들. 거꾸로 journal-c(+lock)는 ok인데 call-guard가 사람을 기다리는(`stuck`, 개입 1) 칸: 4#fail-fallible, 17, 18#unlanded, 23.
- 개입 합(@block 10회 + @kill·@tab 1회): call-guard 114(사람 행동 78, 낱말만 보이고 다음 호출은 통과 36), vault-guard-portable 124(행동 78), journal-c 46(전부 `resolve` 없이 막히거나 잃음: after none), journal-c+lock 57, plain-sdk·memory-sdk·official-best 0.
- LAB3 전에 모든 회차가 ok이던 칸 중 바뀐 것: call-guard 3/26(17, 18#unlanded, 4#fail-fallible: 모두 `stuck`, 사람 한 번으로 ok), vault-guard-portable 3/28(같은 셋; 17은 위 발견대로 빨강).

## LAB4: 시험대 격자·따로 있는 검사기·T0 (docs/gate3/BENCH.md, TEST-DESIGN 2.1–2.2·3)

- **격자** `node lab/cli.ts lab --bench [--bench-cells S4.*.reopen,N.*.*] [--runs N] --subject-module lab/subjects/index.ts --subjects ...`:
  `docs/gate3/BENCH.md`의 봉인 블록(`bench-grid`)을 읽어 단계 6 × 끊김 7 × 행동 4 − 뺀 26 + 정상 4 = **146칸**을 만들어요
  (`lab/bench/spec.ts`). 끊는 시각은 씨앗에서 나온 `u`(대상과 무관, 짝지은 비교), 단계 안 하위 지점은 BENCH.md 3절.
  한 칸 대본은 하나(`lab/bench/cell.ts`): 판정 없이 관찰만 `runs.jsonl`(`kind: "bench/1"`, `source: "grid"`)에 적어요.
  끊김은 프록시가 내요(`BenchCut`: 죽음·오프라인·인덱서 정지·지갑 거절 `LabWalletRejected`). 기존 장면은 그대로예요.
- **검사기** `node lab/judge/check.ts <runs.jsonl ...> [--out DIR]`: `runs.jsonl`만 읽고 회차·칸 판정(`verdicts.jsonl`,
  `cells.json`, `summary.txt`, 출처마다 따로)을 내요. node:fs·path·url 말고는 아무것도 가져오지 않아요. sha256은
  `docs/gate3/SEALS.md`에 측정 전에 봉인했어요. 장면 기록에도 원자료(`obs`, `scene/1`)를 더해서 검사기가 인라인 판정과
  같은 답을 내는지 `test/lab/bench.unit.ts`가 봐요(옛 기록 grid3 3654/3654 같음).
- **T0** `node test/lab/gate3-t0.ts --log test/logs/gate3-T0.txt`: 알려진 실패를 lab이 빨강으로 내는지. 고치기 전
  코드(git 43c3694)와 HEAD를 git에서 꺼내(`lab/t0/old.ts`) 같은 장면을 돌려요. T0 대상은 `lab/t0/subjects.ts`(회로
  `post`·`toggle`, flow, 3군 A/B 일지, 저장 쓰기 실패 감싸개). 가짜 체인에 `restart({ keepGenesis })`와 블록 1부터의
  인스턴스 해시를 더했어요(devnet 재생성 B1).
- `test:lab`은 `test/lab/report.unit.ts` 끝에서 `bench.unit.ts`를 따로 된 프로세스로 불러요(package.json은 그대로).

## N1: 골라야만 도는 장면 28 `join-fresh-secret` (FINDINGS 2026-12-22 H1–H4)

기본 격자에는 없고 `--scenes join-fresh-secret`으로만 돌아요(장면 1–26의 칸 수·보고서·기록 숫자는 그대로). @block만.

```sh
node lab/cli.ts lab --scenes join-fresh-secret --subject-module lab/subjects/index.ts --subjects plain-sdk,official-best,call-guard,vault-guard-portable
node test/lab/n1-join.ts --runs 10 --log test/logs/n1-repro.txt
```

| 변형 | 하는 일 | 공식 예제식 join(`existing ?? fresh`를 `initialPrivateState`로) |
|---|---|---|
| `#other-device` | A에서 새 참가자로 join, 2번 착지 → 같은 계정의 다른 기기 B(저장된 것 없음)가 시작할 때 join | 오류 없이 새 비밀(`silent-fresh`), 다음 호출 뒤 체인 3 / 기기 1 = `lost` |
| `#store-wiped` | 같은 기기, A의 2번 착지 뒤 상태 저장소만 지움 → join | 같음 |
| `#new-participant` | 아무도 호출하지 않은 새 참가자가 join | 새 비밀이 맞음, `ok`(비용 쪽: 묻는 앱은 사람 선택 1회) |

사람 단계는 앱이 무엇이라도 말했을 때(join 거부)만: 체인에 참가자 호출이 있으면 원래 기기 백업 가져오기, 없으면 `join({ create: true })`. 말하지 않으면 사람은 모른 채로 지나가요. join이 없는 대상은 `unverified`.

## 알려진 한계

- 가짜 체인만(`chain: 'fake'`). devnet·testkit 실행기는 C25.
- `--subject-module`의 대상은 `--subject-page`(브라우저 묶음)를 따로 주지 않으면 @tab에서 못 돌아요(페이지가 "no subject"로 실패).
- 체인 변형은 가짜 체인만. 실제 체인에서 같은 상황(FailFallible·TTL 경계·인덱서 지연)은 devnet 실행기(C25) 몫이에요.
- 장면 13의 "서명 키 같음"은 가짜 체인에 서명 키가 없어 상태 해시만 봐요(칸 note에 적음).
- 장면 14–16은 내보내기·가져오기가 없는 대상(기준 둘)에서 "가져올 것 없음"으로 돌고, 결과는 `caps` 밖 비교 결과예요.
- 장면 12는 같은 프로세스 두 기기(같은 storage)로 돌려요. 프로세스·탭을 넘는 동시 호출은 장면 21(@kill: Node 자식 둘, @tab: Chromium 탭 둘)이 봐요. 21은 @block 칸이 없어요.
- 장면 27(`era-change-hidden-landing`)은 만들지 않았어요: 새 시대 인덱서가 옛 거래에 "없음"이라 답한다는 전제를 어느 망에서도 본 적이 없고 devnet에서 진짜 시대 변경 없이는 만들 수 없어요(`SKIPPED_SCENES`, 보고서 `skipped[]`).
- 장면 22와 23의 끊김 쪽은 LAB2의 장면 4 체인 변형을 그대로 써요(`SCENE_ALIASES`: 같은 칸을 두 번 만들지 않음).
