# T3 두 번째 측정 계획 (판 고정 뒤 이대로 돌림)

**상태: 준비만 했어요. 비교는 돌리지 않았고 팔끼리의 결과도 보지 않았어요.** 합격선은 [CRITERIA-V5-PROPOSAL.md](CRITERIA-V5-PROPOSAL.md) 맨 위(2026-12-23에 정한 줄)이고, `lab/t3/analyze.ts`가 글자 그대로 적용해요. 옛 G3 판정도 나란히 찍지만 셈에는 안 들어가요.

## 1. 먼저 정할 것 (판 고정 전)

1. **시작 길에 백업이 있어요**(R8·R10, `makeBackup()`·`restoreBackup()`). CG의 기기 B는 앱이 저장해 둔 파일로 복구하고 시작해요(`cg-start.ts`). 사람이 켜는 자동 백업(I90–I93)은 START.md의 코드에 없어서 CG 팔도 쓰지 않아요.
2. **H13은 시작 길에서 고쳤어요**(I83, 앱이 읽지 않은 상태를 덮는 쓰기를 거부). BS4는 모든 팔에서 범위 밖이에요(`T3-SCOPE.json`). 고친 뒤 개발 확인으로 장면마다 한 번씩 봤으니, 백업·H13 칸은 **미통과를 보고 고친 칸**으로 적고 새 증거로 말하지 않아요.
3. **`T-outside-other` 읽는 법.** 봉인한 검사기는 밖에서 바꾼 상태를 덮지 않고 두는 팔을 모두 `lost`로 읽어요(H13과 같음). M3이 기대한 것은 "덮어쓰지 않음"이에요. 두 꼴(`T-outside-next`, `T-outside-other`)을 다 넣었고 고르지 않았어요.
4. **통합자 장면 ③**(다른 프로필)은 시작 절에 길이 없어요([T3-INTEGRATOR-TASK.md](T3-INTEGRATOR-TASK.md) 5절).
5. **통합자 바탕 앱과 구동기**가 아직 없어요(같은 파일 2절).

## 2. 씨앗과 표본

| 무엇 | 씨앗 | 언제 |
|---|---|---|
| lab 격자 146칸 | `bc2bdca9f48591ad70233c0ab5df0f36` | BENCH.md 봉인 |
| lab 다른 출처와 겨냥 | `c14ed66fa503a7686b6b4bb9ae665e42` | 2026-12-22T00:03Z |
| devnet 칸과 순서, 통합자 회차의 끊는 시각 | `37dd53c9cc5773b6da4fd11656fab463` | 2026-12-23T04:37:41Z, 두 번째 측정의 어떤 비교보다 먼저 |

- **팔:** B0 `plain-sdk`, B3 `journal-c`, B4 `obr`, B5 = 적격인 직접 구현, CG `cg-start`(START.md 줄 대응은 `lab/subjects/t3/cg-start.ts` 머리말).
- **lab:** 격자 146칸 + 장면 19개(남 3, 대조군 편 4, 상류 3, 조사 2, 겨냥 7), 모든 팔 같은 부하, 칸마다 10회.
- **devnet 바탕 표본(결과 없이 정함):** 21칸 × CG 5회·B4 5회 = **210회**.
  - 노드에 안 간 칸 6: `S3.refresh.backup-import`, `S3.offline.backup-import`, `CS3`(rc2의 셋) + 씨앗으로 뽑은 `T-unreached`, `S3.wallet-reject.reopen`, `S3.kill.reopen`. 뽑는 통은 **계획된 끊는 점**만 보고 만들었어요(1–5회 과반이 제출 전 + 제출을 막는 끊김, 5칸).
  - W 6: `S4.offline.reopen`, `S5.indexer-stop.backup-import`, `S1.indexer-stop.backup-import`, `S5.browser-exit.reopen`, `S5.offline.backup-import`, `S5.refresh.other-device`. W는 rc2 lab에서 어느 팔이든 틀린 칸이고, rc2에서 CG와 B4는 격자에서 틀린 칸이 없었으니 B0·B3이 틀린 칸이에요.
  - R 6: `S1.refresh.other-tab`, `S1.kill.other-tab`, `S6.tab-close.reopen`, `S1.offline.other-tab`, `S1.kill.other-device`, `S5.indexer-stop.other-tab`.
  - `CS1`, `CS2`, `CS4`.
  - v5의 "구조적 3칸 + 씨앗으로 ≤6칸"은 **합쳐 6칸**으로 읽었어요. 더 넣으면 T2에 쓸 회차가 줄어요.
- **T2 층:** 적격 구현마다 **이번 lab에서 그 구현이** 10회 중 2회 이상(없으면 1회 이상) 틀린 칸 ≤3개 × 10회. 규칙은 `lab/t3/devnet-plan.ts` 머리말이고 CG 결과는 읽지 않아요. 새 칸에는 CG 5회·B4 5회가 붙어요. 합쳐 **≤400회**.
- **순서:** 회차 1–10을 바퀴로 돌고, 바퀴 안의 칸 순서와 CG·B4 중 누가 먼저인지는 씨앗이 정해요. 같은 칸·회차의 CG와 B4는 붙어서 돌아요.

## 3. 명령 (이 순서대로)

`call-guard/`에서 돌려요. `TGZ`는 고정한 판, `R=test/logs/gate3-T3-R2`예요. 작업 트리의 `src/`는 그 tgz를 묶은 커밋과 같아야 해요(하네스가 `stateHash`를 거기서 가져와요). devnet 명령은 testkit 기록을 지금 폴더의 `logs/`에 남기니 커밋하지 말고 지우세요.

**0단계. 확인.** 디스크 3 GB 이상(devnet은 512 MB 밑에서 죽어요), 6절 해시가 SEALS.md와 같은지, `docs/gate3/T3-SCOPE.json`이 있는지.

```sh
df -h . ; sha256sum "$TGZ" ; ls docs/gate3/T3-SCOPE.json docs/gate3/T2B-ELIGIBILITY.json
P=lab/subjects/t3/node_modules/@proof-kit/call-guard
rm -rf "$P" && mkdir -p "$P" && tar -xzf "$TGZ" --strip-components=1 -C "$P"
node test/lab/t3.unit.ts && npx tsc -p lab/tsconfig.json
mkdir -p "$R"
ARMS=cg-start,obr,diy1,diy2,diy3,diy4,diy5,plain-sdk,journal-c
```

**1단계. lab** (어림 1.5–2시간. CG의 지갑 거절 칸은 회차마다 실제 30초쯤 기다려요).

```sh
node lab/cli.ts lab --bench --subject-module lab/subjects/t3/index.ts --subjects $ARMS --out $R/lab-grid
node lab/t3/sources.ts --subject-module lab/subjects/t3/index.ts --subjects $ARMS --runs 10 --out $R/lab-sources
```

**2단계. lab 관문.**

```sh
node lab/t3/analyze.ts --lab $R/lab-grid,$R/lab-sources --scope docs/gate3/T3-SCOPE.json --eligible docs/gate3/T2B-ELIGIBILITY.json \
  --out $R/analysis-lab.json --md $R/analysis-lab.md --cells-tsv $R/cells-lab.tsv ; echo "exit $?"
```

- **exit 2**(떨어진 줄 없음, devnet은 아직): 3단계로 가요.
- **exit 1**(한 줄이라도 못 넘음): G3′은 이미 못 넘었고 뒤의 측정으로 바뀌지 않아요. **4절**로 가요.

**3단계. devnet 계획을 만들고 바로 커밋해요**(devnet을 돌리기 전에).

```sh
node lab/t3/devnet-plan.ts full --lab $R/lab-grid,$R/lab-sources --eligible docs/gate3/T2B-ELIGIBILITY.json > $R/devnet-plan.jsonl
sha256sum $R/devnet-plan.jsonl
```

**4단계. 통합자 셋이 짜요** ([T3-INTEGRATOR-TASK.md](T3-INTEGRATOR-TASK.md) 3절, 동시에 돌려도 돼요). 줄 수, 시간, 도움, 내부 import를 세요. (사)나 (아)의 시간이 이미 못 넘으면 4′이니 4절로 가요. devnet보다 먼저 하는 이유는 훨씬 싸서예요.

**5단계. devnet** (어림 16시간, 10–20시간. 짧은 회차는 약 1분, TTL이 지나길 기다리는 회차는 약 4.6분이라 400회가 전부 기다리면 최대 약 31시간이에요). 공유 devnet(노드 9944, 인덱서 8088, 증명 6300)은 다시 시작하지 않아요. 지갑 씨앗은 01–03이고, 준비 호출이 `Custom error: 196`으로 실패하면 스스로 다음 씨앗으로 바꿔요.

```sh
export T3_WORK=/home/user/t3-r2-work T3_APP=/home/user/t3-work/apps/counter/dist T3_SEED_NO=1
node lab/t3/devnet.ts setup
node lab/t3/devnet.ts run --plan $R/devnet-plan.jsonl --out $R/devnet
# 프로세스가 죽었으면 기록된 줄 다음부터 이어요. 기록된 회차는 다시 돌리지 않아요.
node lab/t3/devnet.ts run --plan $R/devnet-plan.jsonl --out $R/devnet --skip $(wc -l < $R/devnet/runs.jsonl)
```

끊기 **전** 준비 호출이 실패한 회차만 무효로 `voided.jsonl`에 남기고 최대 두 번 다시 돌려요(모든 팔 같은 규칙). 끊은 뒤의 무효(끊는 점에 못 감 등)는 다시 돌리지 않고, `analyze.ts`가 통과로 세지 않아요.

**6단계. 통합자 배선 27회** (T3-INTEGRATOR-TASK.md 5절).

**7단계. 판정.**

```sh
node lab/t3/analyze.ts --lab $R/lab-grid,$R/lab-sources --devnet $R/devnet --plan $R/devnet-plan.jsonl \
  --scope docs/gate3/T3-SCOPE.json --eligible docs/gate3/T2B-ELIGIBILITY.json --integrators $R/integrators.json \
  --out $R/analysis.json --md $R/analysis.md --cells-tsv $R/cells.tsv ; echo "exit $?"
gzip -k9 $R/*/runs.jsonl && (cd $R && find . -type f ! -name SHA256SUMS | sort | xargs sha256sum > SHA256SUMS)
```

exit 0은 모든 줄 통과, 1은 못 넘은 줄 있음, 2는 덜 잰 것 있음이에요. 결과 문서(`T3-RESULT-R2.md`) 첫머리에는 devnet이 표본이라는 것과 회차 수, (마)의 6 s가 4판의 0 s보다 느슨하다는 것, 옛 G3 판정, 1절에서 미리 알던 것을 적어요.

## 4. lab이나 통합자 단계에서 이미 못 넘었을 때 (멈추는 선 7′)

- **돌리지 않는 것:** devnet 바탕 표본, (마), 통합자 배선, T4–T6, G1·G2·G6·G7·G9. 판정이 바뀌지 않고, 남은 선택지는 "참고 구현과 시험으로 줄임"과 "제품 확장 멈춤" 둘뿐이에요(멈추는 선 8).
- **그래도 답을 주는 것은 T2 하나예요.** "직접 짜면 실제 체인에서도 틀리는가"는 CG의 통과와 무관한 질문이고, "6명 중 k명" 문장은 참고 구현으로 줄여도 쓸 수 있어요. T2 칸만 뽑은 계획(같은 순서, 겹치는 칸 수에 따라 약 160–300회)은 이렇게 만들어요.

```sh
node lab/t3/devnet-plan.ts t2 --lab $R/lab-grid,$R/lab-sources --eligible docs/gate3/T2B-ELIGIBILITY.json > $R/devnet-plan-t2.jsonl
```

- 이걸 돌릴지는 사용자가 정해요. 기본은 **멈추고 카드를 내는 것**이에요. 돌렸으면 `analyze.ts`에 그 계획을 주고 **T2 줄만** 인용해요.

## 5. 확증과 탐색

| 묶음 | 무엇 |
|---|---|
| 확증 | T2, (사), (아), devnet에서 5회 이상 돈 칸의 (나)(다)(라)(마) |
| 약한 확증 | lab의 (가)–(라). rc2 lab 숫자와 인수 시험 A4를 이미 알아요 |
| 탐색 | (라)의 BS4, (마)의 rc2 잡음 4칸과 구조적 3칸(`S3.refresh.backup-import`, `S3.offline.backup-import`, `CS3`). 줄을 만들 때 본 칸이라 판정에는 세지만 새 증거로 말하지 않아요. 옛 G3, 효과 크기, lab과 devnet이 갈린 칸도 탐색이에요 |

여기서 못 재는 것: 실제 Chromium과 Lace(기기는 Node 안에서 돌아요), battleship의 devnet, 끊김이 실제로 얼마나 잦은지, `BS2`·`BS3`(배포)와 `S3`(#1690).

## 6. 판 고정 때 봉인할 것

```sh
git rev-parse HEAD:call-guard/lab     # lab/ 전체(하네스, 어댑터, 검사기)의 git 트리 해시
sha256sum "$TGZ" docs/START.md docs/gate3/{T3-SCOPE,T2B-ELIGIBILITY}.json docs/gate3/{T3-PLAN-R2,T3-INTEGRATOR-TASK}.md \
  lab/t3/{analyze,devnet-plan,sources,devnet,devnet-cell,device-clock,eligibility}.ts lab/subjects/t3/{index,cg-start,diy,obr}.ts
(cd /home/user/t3-work/apps/counter && find dist -type f | sort | xargs sha256sum | sha256sum)
```

지금 값(고정 때 다시 재서 SEALS.md에 적어요):

```
86e98bbf59357ba3467dfa2fa94abb01168830cb  lab/ (git 트리)
669da707920012de9d2d281e8dce7237855462bce1cf469cfddd667735d2e241  docs/START.md
c0f8ed1efbc6a8657f8f6e088ad5fac22d15633cdbef30eedda8c283d48ecf04  docs/gate3/T2B-ELIGIBILITY.json
7bd9c51a2b8c90b73f7676951e924fcb36c6dba0051488d24fe10317fdf81464  docs/gate3/T3-INTEGRATOR-TASK.md
37b77df5e6a2fdca8bbd1b19ecd5783e5f6f314a65b132ec63b16f54fe9706c4  lab/t3/analyze.ts
d7aa3c09e5a0798f9e6417d051b0e5843ef9b1d2068f0c799e52afdbe8c43dec  lab/t3/devnet-plan.ts
43e9c41558c18ae1f6bd255088fdcca1d0e9f5a2365f7009dad49268920f9725  lab/t3/sources.ts
4bff57744cd599f3c39cad929f79882ff0e9b668b37a8d7cba44f03d3d3efa6d  lab/t3/devnet.ts
99f804fbb13c403a4cdd3960821996672a0e49f0fb7ae42341d6ba1a944e493a  lab/t3/devnet-cell.ts
d8a91c0d4ad97ff9f1aca109c063b8918ee0055ef171e8030fd60625cad268d8  lab/t3/device-clock.ts
3fabb78189fb8e1c26607867198479fad2763be4fa1e9a5cdea67921a437a859  lab/t3/eligibility.ts
d07c049b76a883456698ec2e24678a19f3b4916142bec7ae4204146aebe79bf5  lab/subjects/t3/index.ts
dfd0e7bb7c5b592c4fc35d078385ff12c7384c88f3bcd841b16f74dc3d4f56be  lab/subjects/t3/cg-start.ts
91ed1c1838f8f3caef2c358ebf2bab4a33616e4562df6597f94f41ca117c1712  lab/subjects/t3/diy.ts
9ef61be90d2eec542f2a53f5688229543827b0b5ff86684d7b0833ec7f232019  lab/subjects/t3/obr.ts
```

- counter 앱 `dist/`(저장소 밖, 160 KB): `3fb1c069b658c55e38ddef2f10adefd237d7dd70d1064f75475ae9d632331ce7`. 사라지면 devnet을 못 돌려요. 고정할 때 사본을 봉인 폴더에 두세요.
- 이미 봉인된 것(바뀌지 않았음을 확인): `lab/judge/check.ts` `f0554d1e…`, BENCH 네 파일, G6-SCENES, G3-TASK, `official-best-real`, diy1–5.
- 아직 없는 것: 고정한 tgz, `T3-SCOPE.json`, 통합자 바탕 앱 둘과 구동기.
- 시작 길이나 START.md의 코드 줄이 고정 전에 바뀌면 `cg-start.ts` 머리말의 줄 대응을 다시 맞춰야 해요.

## 7. 적격 확인 (T2b, 돌렸어요)

2026-12-23 04:43–05:28 UTC, 공유 devnet, 지갑 씨앗 02, 50회. call-guard는 팔에 없어요. 고정 전에 돌려도 되는 유일한 측정이에요(v5 8절 4항).

| 구현 | 정상 (잃음/센 회차) | 새로고침 (잃음/센 회차) | 막힘 | 사람 개입 | 무효 | 판정 |
|---|---|---|---|---|---|---|
| diy1 | 0/5 | 0/5 | 0 | 0 | 0 | 적격 |
| diy2 | 0/5 | 0/5 | 0 | 0 | 0 | 적격 |
| diy3 | 0/5 | 0/5 | 0 | 0 | 0 | 적격 |
| diy4 | 0/5 | 0/5 | 0 | 0 | 0 | 적격 |
| diy5 | 0/5 | 0/5 | 0 | 0 | 0 | 적격 |

다섯 모두 적격이라 "기본 미달"은 없어요. 새로고침은 노드가 바이트를 받은 뒤에 끊었고 25회 모두 끊는 점에 닿았어요. 회차마다 약 54초였어요. 원자료는 `test/logs/gate3-T3-R2/eligibility/`, 판정은 `docs/gate3/T2B-ELIGIBILITY.json`이에요. `official-best-real`의 적격은 따로 확인돼 있어요(SEALS.md, 정상 5/5, 재시작 5/5). 다시 돌리려면:

```sh
node lab/t3/eligibility.ts plan > /tmp/elig.jsonl
node lab/t3/devnet.ts run --plan /tmp/elig.jsonl --out DIR
node lab/t3/eligibility.ts judge --dir DIR --json docs/gate3/T2B-ELIGIBILITY.json
```

## 8. 하네스 고침 (모든 팔에 똑같이)

| # | 무엇 | 왜 |
|---|---|---|
| 1 | devnet에서 어느 팔에도 시간 옵션을 주지 않음, 하네스의 TTL 여유 120 s | rc2는 팔마다 30 s를 넣었어요. "기본 설정 그대로"를 재려고요 |
| 2 | 죽은 기기의 타이머는 바로 끝나고 잠금이 풀림, 기기 밖(지갑·노드·인덱서·증명)의 타이머는 그대로 (`device-clock.ts`) | 닫힌 탭은 아무것도 돌리지 않아요. rc2는 뒤에 시간을 빼서 맞췄어요 |
| 3 | devnet에서 `kill()`도 기기를 닫음 | 내장 감시가 죽은 뒤에도 돌 수 있었어요 |
| 4 | 준비 호출이 실패한 회차는 무효, 최대 두 번 다시, 196이면 지갑 씨앗을 바꿈 | 팔과 무관한 지갑 오류예요 |
| 5 | 돌리는 동안 결과를 화면에 찍지 않음, `--blind`는 하네스 사실만 | 고정 전에 비교를 보지 않으려고요 |
| 6 | 잠금은 기기 저장소마다 한 벌(CG와 B4 같음), CG의 가짜 SDK에 거래를 바이트로 바꾸는 함수(B4에 이미 있던 것) | 같은 조건 |
| 7 | 스스로 참여(join)하는 팔에는 하네스의 참여를 건너뜀 | 두 번 참여하지 않게 |
| 8 | 직접 구현 어댑터: 죽은 기기의 시계는 모든 기한을 지난 것으로 봄 | diy3의 기다림이 lab에서 끝나지 않았어요 |
| 9 | 직접 구현의 덧기다림 = min(그 구현의 값, 하네스 여유), lab에서는 100 ms 이상 잠이 체인 시간을 쓰게 함 | 가짜 체인의 시계로도 기다림이 끝나게 |
| 10 | 연기 시험이 앱의 참여 거부를 하네스 고장으로 읽지 않음 | 거름망 잘못이었어요 |

**하네스 연기 시험(눈가림, 한 회차씩, 하네스 사실만 봄):** lab은 9팔 × 26회(격자 7칸 + 장면 19개), devnet은 22회(칸 10가지: `S3.kill.reopen`, `S6.offline.other-tab`, `S5.refresh.backup-import`, `S3.wallet-reject.reopen`, `T-unreached`, `S5.refresh.other-device`, `CS4`, `S5.indexer-stop.other-tab`, `S1.offline.other-tab`, `E-reload`). 위 고침 뒤 하네스가 못 한 일은 없었어요. CG 팔은 지금 작업 트리를 묶은 임시 tgz로만 돌렸고 지웠어요.

**고정 전에 새어 나온 것:** 연기 시험 중에 `cg-start`의 BS4 참여 거부 문장 하나(인수 시험 문서에 이미 있음)를 봤고, 기록의 시각 때문에 devnet `S3.kill.reopen`에서 B4와 CG 한 회차씩의 **전체** 벽시계 시간(준비 호출까지 합친 값, 다음 호출 시간이 아님)을 봤어요. 그 뒤로 눈가림 기록에는 시각을 찍지 않아요. 이것을 보고 바꾼 것은 없어요.

## 9. 알려진 하네스 한계

- CG의 devnet 다음 호출 시간에는 시작 길이 스스로 하는 참여(계약 조회와 찾기)가 들어 있고 B4 어댑터에는 그 단계가 없어요. CG에 엄한 쪽으로 두었고 크기는 재지 않았어요.
- T2 칸에서 직접 구현은 10회, CG는 5회예요.
- 프로세스 안 죽음이라, 죽은 기기가 **자기 일지 파일**에 쓰는 것은 프록시가 막지 못해요(모든 팔 같음).
- devnet은 example-counter 하나이고, 격자 모양이 아닌 장면(BS4, BS5, S2, H13, 겨냥 넷)은 lab에서만 돌아요.

## 기록: 개발 갈래가 본 대조군 줄 (2026-12-24)

묶음 기능(I130)을 만들던 중 `lab/`를 재귀 검색하면서 제외를 빠뜨려, `lab/subjects/t3/obr.ts` 1줄과 `lab/subjects/t3/diy.ts` 8줄이 화면에 나왔어요. 모두 `createUnprovenCallTx`를 연결하는 줄이고 판정이나 복구 방법은 없었어요. 파일은 열지 않았고, 이 줄을 보고 바꾼 코드는 없어요.

**고정 전에 바꾼 것 (2026-12-24, 재기 전):** START.md 코드가 29줄이 되면서 `cg-start.ts` 머리말의 줄 대응을 다시 맞췄어요. 사람의 행동이 하나 늘었어요: 소식 옆에 "확인"이 있으면(START.md 5·9줄의 `r.acknowledge`) 읽고 누르는 것으로 했어요. 그래서 끊긴 요청이 들어간 뒤의 다음 누름은 멈추지 않아요. **이것은 CG에 유리할 수 있는 변경이에요**: 개입 횟수(라)가 줄 수 있으니 결과를 낼 때 함께 적어요. 까닭은 독립 인수 검증의 지적(이미 본 소식을 다시 말함)이고, 이 판으로 T3 숫자를 본 적은 없어요. 6절의 해시는 고정할 때 다시 적어요.

**같은 날 하나 더:** 문서를 검색하다 `docs/gate3/t2-diy/diy2/TIMELOG.md`의 1줄이 화면에 나왔어요(devnet 시드에 DUST가 없었다는 기록). 구현이나 판정 방법은 없었고 파일은 열지 않았어요.
