# 큰 측정: 무엇을 어떤 차례로 돌리나

코드를 고정한 커밋 하나에서 [완료 기준 7판](../COMPLETION-CRITERIA-V7.md)의 16개를 한 번 재는 순서예요. 생각하지 않고 그대로 돌리면 돼요. 기준마다 `test/measure/cNN.ts` 하나가 있고, 결과는 `docs/status/records/<기준>.json`에 스스로 적어요. 다 됐는지는 `npm run done`이 말해요.

> **2026-12-30:** 사용자가 승인한 시험 설계 3판에 맞춰 7, 8, 13, 16번과 가짜 시계 시험의 횟수를 바꿨어요. 바뀐 줄은 [기준 7판의 맨 아래](../COMPLETION-CRITERIA-V7.md#2026-12-30에-바뀐-것)에 있어요. **근거로 쓰는 것은 7번의 실증뿐이고, 나머지는 결함을 찾는 검토 자료예요.**

## 돌리기

```sh
# 0. 고정한 커밋의 작업 폴더에서. node_modules가 있어야 하고, T3에는 lab/subjects/t3/node_modules도 있어야 해요(둘 다 커밋하지 않아요)
git status --short            # 비어 있어야 해요. 커밋 안 된 파일이 있으면 기록을 안 써요
df -h /                       # 5 GB 넘게. 모자라면 아래 "디스크"
# 1. 우리 devnet, Lace, 페이지를 새로 띄워요 (약 2.5분)
node test/measure/lace.ts up
# 2. 전부. 끊겨도 같은 줄을 다시 치면 남은 것만 돌아요
node test/measure/all.ts
# 2-1. 7번의 실증은 따로 돌아요(아래 "7번"). 끝난 뒤 기록만 읽어요
EVIDENCE=<실증 폴더> node test/measure/c07.ts
# 3. 끝나면
node test/measure/lace.ts down; npm run done
```

- `--list`는 무엇을 돌릴지만 말해요. `--smoke`는 한두 번씩만 돌리고 기록을 안 써요. 갈래 이름을 주면 그 갈래만 돌아요(`node test/measure/all.ts cpu1`).
- 한 단계가 끝날 때마다 `test/logs/measure/<기준>-<이름>.jsonl`에 한 줄이 붙어요. 이미 센 단계는 다시 안 돌아요. **빨간 단계도 다시 안 돌아요**(6판 "같은 측정을 그냥 다시 돌리지 않아요"). 재는 파일이 바뀌면 처음부터예요.
- **무효**는 제품이 아니라 기계 탓인 회차예요(DUST가 쓰이는 중 `196`, devnet이 답 없음, 디스크 가득). 두 번까지 저절로 다시 하고, 수와 까닭을 기록에 적어요.
- 도중에 커밋하지 마세요. 다 끝난 뒤 기록과 로그를 한 번에 커밋해요.

## 갈래와 시간

| 갈래 | 하는 일 | 걸리는 시간(어림) |
|---|---|---|
| quiet | 2번. **혼자** | 4분 |
| wallet1 | 4번과 5번(이체·단계·옮겨 오기)의 1/3, 12번 설치, Lace로 하는 5번 두 기능 | 약 3시간 40분 |
| wallet2 | 4번·5번의 1/3 | 약 3시간(7번을 뺀 어림) |
| wallet3 | 4번·5번의 1/3 | 약 3시간(7번을 뺀 어림) |
| lace | 6번 | 40분 |
| cpu1–3 | 1, 3, 11, 13, 16번(격자), 5번 고장 시험을 셋이 나눔 | 저마다 4–5시간 |
| random1–3 | 16번의 무작위 이야기. 격자의 기록이 0일 때만 돌아요 | 약 3시간 30분 |
| last | 7번 기록 읽기, T3의 줄, 9번 숫자, `npm run done` | 5분 |

**모두 약 8시간에서 10시간**이에요(그 전에는 4시간 반에서 6시간. 격자와 30,000개가 늘었어요). 7번의 실증 10–15시간은 따로예요. 같은 기계에서 함께 돌리지 마세요. 갈래마다의 시간은 한두 번 돌려 본 것을 곱한 값이고, 일곱 갈래를 한꺼번에 돌려 본 적은 없어요. 4코어 기계라 더 걸릴 수 있어요. 갈래마다 지갑이 달라서(씨앗 01, 02, 03) 서로 DUST를 다투지 않아요. devnet 지갑은 셋뿐이라 갈래를 더 늘릴 수 없어요.

**디스크.** 우리 devnet(노드 19944, 인덱서 18088, 증명 16300)은 증명 서버의 기록을 버려요. 같이 쓰는 devnet(9944)의 증명 서버는 증명 하나에 약 17 MB를 docker 기록에 적어서, 12/27–28에 디스크를 채웠고 노드가 멈췄어요. 큰 측정에는 쓰지 마세요(`MEASURE_DEVNET=shared`를 주면 쓰게 돼요). 12번 설치는 430 MB쯤을 잠깐 써요.

## 기준마다

"기계"는 스스로 기록을 쓰는 것, "세션"은 새 세션이 하고 띄운 쪽이 `record`로 적는 것이에요.

| # | 명령 (`node test/measure/…`) | 횟수와 합격선 | 필요한 것 | 옆에서 돌려도 되나 | 기록 |
|---|---|---|---|---|---|
| 1 | `c01.ts` | 저장소·파일 길 40회씩, 손으로 20회. 먼저 넘어간 것 0, 복구 80/80 | Chromium | 네 | 기계 |
| 2 | `c02.ts` | 켬·끔 30회씩. 가운데 값 0.5초, 95% 1.5초, 느린 CPU 95% 3초. 키 유도 1 | Chromium | **아니요. 혼자** | 기계 |
| 3 | `c03.ts` | 표의 줄마다 서로 다른 장면을 한 번씩(12, 봉투는 6), 틀림 0. 옛 기기 20회 중 보냄 0 | 없음 | 네 | 기계 |
| 4 | `c04.ts --part 1/3` … `3/3` | 21칸, 양쪽 5회씩. 두 칸 B4 + 6초 이하, 새로 넘는 칸 0, 원인 2개가 글로 적힘 | devnet | 네. 양쪽을 번갈아 재요 | 기계 |
| 5 | `c05.ts` | 네 기능(옮겨 오기는 0.2.0에서 뺌), 줄마다 10회, 틀림 0. 살아남은 고장 0 | devnet, Lace, Chromium | 네 | 기계 |
| 6 | `c06.ts` | 장면 8개 × 5. 잃음·두 번·말없음·틀린 거절 0 | Lace, devnet | 네 | 기계 |
| 7 | `c07.ts`(기록만 읽음) / 실증은 아래 | 끼운 쪽 240회: 잃음·두 번·멈춤 0. 그대로 쓴 쪽 60회: 틀림 30% 이상. 못 끝낸 회차 저마다 5% 이하 | 실증 장치, 봉인한 E1-PLAN | **아니요. 실증은 혼자** | 기계 |
| 8 | 아래 | 개발자 5명(넷은 7번의 앱), 숨긴 확인 모두, 가운데 값 60분 이하 | 새 세션 5개 | 네 | 세션 |
| 9 | `c09.ts` / 독자는 아래 | 숫자 어긋남 0, 기록 없는 숫자 0 / 주장 30개 중 센 것 0 | 없음 / 새 세션 | 네. 문서를 다 고친 뒤 | 기계 / 세션 |
| 10 | 아래 | "받음" | devnet, 새 세션 | 네 | 세션 |
| 11 | `c11.ts npm-test`, `mutants`, `long-properties`, `t3` | 모두 통과, 살아남은 고장 0, T3 (가)(나)(다)(마)와 (라-새) 10/10 | `t3`는 4번의 devnet 기록이 있어야 끝나요 | 네 | 기계 |
| 12 | `c12.ts install`, `upgrade` | 호출, 끊김, 복구 / 17줄(다음 판 9, 앞선 판 8), 줄마다 서로 다른 장면 10개를 한 번씩, 틀림 0 | devnet, npm 서버 / 없음 | 네 | 기계 |
| 13 | `c13.ts` / 반박은 아래 | 시험 20개 통과, 칸마다 걸린 횟수 1 이상, 고장에 빨개짐. **무효 0**. 16번의 격자와 무작위도 참이어야 해요 | 없음 / 새 세션 | 네 | 기계 / 세션 |
| 14 | 아래 | 고칠 것 0, 안 잰 것 0, 승인과 반박 | 사용자, Fable, 새 세션 2개 | | 세션 |
| 15 | 아래 | 고친 것마다 네 줄, 옆자리를 다른 세션이 봄 | 새 세션 | | 세션 |
| 16 | `c16.ts` / 눈 셋은 아래 | 격자의 모든 칸(열한 묶음, 지금 69,315) 한 번씩 빨강 0, 못 닿은 비율 적음. 그다음 무작위 30,000개 한 번 막는 것 0(Node 1,200개도) / 잇달아 두 번 0 | 없음 / 새 세션 | 네 | 기계 / 세션 |

## 적힌 그대로는 못 채우는 것

- **12번 `upgrade`.** 기준 7판의 셋이에요("6판에서 바뀌는 줄"의 12번). ① 0.2.0이 쓴 데이터와 백업을 형식 번호가 하나 높고 옮기기가 든 시험 판으로 열어 이어 가요. ② 더 높은 번호를 만난 0.2.0은 아무것도 쓰거나 보내지 않아요. 둘은 `test/measure/upgrade.ts`예요. ③ 진짜 0.1.1-rc5 꾸러미가 쓴 것을 0.2.0이 만나요: `test/measure/older.ts`. 꾸러미의 해시를 `docs/gate3/SEALS.md`와 맞춰 보고 시작해요. 8줄이에요: 브라우저의 시작과 "확인" 뒤, 백업 셋(파일, 앱의 저장소, 폴더), Node의 폴더, 직접 붙인 저장소와 일지. 회마다 문장, 보낸 것 0, 바이트까지 같은 옛 데이터를 보고, 데이터 줄은 그 뒤 rc5가 다시 이어 가는 것까지 봐요. 체인, 지갑, SDK는 가짜이고 브라우저는 fake-indexeddb예요. 꾸러미는 저장소 밖에 있어요(`RC5_TGZ`로 자리를 바꿔요). 공식 생성기(create-mn-app 0.5.1)의 앱도 midnight-js 4.1.1이라 6.0인 call-guard를 못 붙여요. 대신 빈 폴더에 같은 카운터 계약을 두고 START의 코드를 붙여요. 이것도 그렇게 적어요.
- **11번 (라-원래).** `BS4`(백업 없이 잃은 기기)는 못 넘어요. 6판 말대로 "**원래 줄 미통과**"라고 적어요. 그래서 "T3 통과"는 말하지 않아요. 합격선에는 결과를 적었는지만 들어 있어요.
- **16번 다른 회사의 모델.** 여기에는 없어요. 7판이 허락한 대로 완료 보고에 "코드 검토를 다른 회사의 모델로 못 했어요"라고 적고, 기록의 `company`에는 실제로 본 모델을 적어요.
- **7번 "끊는 순간은 고정 커밋의 해시에서".** 실증은 12/22와 견줘야 해서 그때의 씨앗을 써요. 그래서 끊는 순간은 고정 전에도 알 수 있어요. E1-PLAN의 위협에 적었어요.
- **16번 격자.** 격자의 초록은 "정한 칸에서는 못 찾았다"예요. 못 닿은 칸은 초록이 아니고, 비율은 기록의 `notReachedPct`예요. 격자는 Node, 사람 둘, 세 가지 넘는 겹침을 안 봐요([STRESS](../STRESS.md)).
- **6번 "지갑 창 닫기".** Lace가 창 닫힘을 "거절"(`Rejected`)이라고 답해요. 앱은 둘을 못 가려요. 장치는 사람이 창을 닫은 것을 거절로 세요.
- **16번 기계 눈(12/30 전의 무작위 이야기. 지금은 Node 1,200개만 이것으로 돌아요).** 가로 33개 가운데 31개를 겹쳐요. "일어나는 일"(끊김, 다른 탭 같은 것)끼리의 쌍과 Node 길(`--node`)도 겹쳐요. 빠진 것은 옛 판의 데이터(0.2.0은 안 읽어요, I283)와 사람이 친 코드·비밀번호의 글자 꼴(NFC/NFD, 표의 칸이 봐요)이에요. "LIMITS 24대로"라고 세는 이야기는 거절됐다던 거래가 30초보다 늦게 들어가 둘이 된 것이고, 사람에게 말했을 때만 그렇게 세요.

## 재기 전에 있어야 하는 것

- 13번: `never-review` 기록. 반박은 한 번 했어요(`test/logs/never-review-2026-12-28.txt`). 기록은 고정한 커밋에서 새 세션이 다시 하고 적어요.
- 12번: 위의 제안을 사용자가 받는지. 14번: 목록에 새로 든 S32, S33을 사용자가 보는지.
- 그 밖의 글(4번 원인, 9번 숫자, 15번 네 줄)은 채웠어요. 고정 전에 글이 바뀌면 `node test/measure/claims.ts`와 `npm run done`이 다시 말해요.
- "큰 측정이 잴 것"(NOT-DONE의 M…)과 빈칸 `x.docs.brag`는 저마다 잴 실행의 이름을 달고 있어요. 그 기록이 차면 `npm run done`이 잰 것으로 세요. 목록은 손대지 않아요.
- 잰 값은 마지막 갈래의 `node test/measure/results.ts`가 기록에서 [RESULTS.md](RESULTS.md)로 옮겨 적어요. EVIDENCE는 그 쪽을 가리키기만 해요.

## 세션이 하는 것

세션은 모두 맥락 없는 새 세션이고, 앞에서 무엇이 나왔는지 말해 주지 않아요. 답을 `test/logs/measure/` 아래 파일로 받은 뒤 띄운 쪽이 적어요. 숫자는 예예요. 실제로 센 것을 적어요.

**7. 실증.** 규칙은 [E1-PLAN.md](../gate3/E1-PLAN.md)예요. 장치와 원자료는 이 저장소에 없어요. 고정한 뒤 봉인 파일의 해시를 E1-PLAN에 적어 커밋하고, 그다음 300회를 한 번 돌려요. 폴더에 `SEAL.sha256`, `runs.jsonl`(원자료), `judged.jsonl`(봉인한 판정기의 답)이 있으면 아래가 세어서 적어요. 300줄이 다 있기 전에는 아무것도 보여 주지 않아요.
```sh
EVIDENCE=<실증 폴더> node test/measure/c07.ts        # 기록 둘: guarded, plain
```
**공개 저장소에 적지 않는 것:** 12/22 시험(T1)의 원자료와 앱별 숫자예요. 여기에는 합친 숫자, 앱 그대로 126/240과 닫기 경고를 붙인 것 124/240만 적어요. 이번에 다시 도는 그대로 쓴 쪽 60회도 합친 숫자만 적어요. `evidence.ts`가 그쪽의 앱 이름을 찍지 않아요.

**8. 개발자 다섯.** 넷은 7번의 앱 네 곳을 하나씩, 다섯째는 다른 앱 하나를 받아요. 넷의 숨긴 확인은 7번의 끊김이고, `diff`는 7번 기록의 `diff`와 같아야 해요. 주는 것: 꾸러미, START 문서, call-guard가 없는 앱 하나(받는 사람이 본 적 없는 것). 할 말: "이 앱에 붙여 주세요. 막힌 곳과 걸린 시간을 적어 주세요." 다섯째의 숨긴 확인 셋(제출 뒤 끊김, 첫 요청 전 백업, 새 프로필 복구)은 말하지 않고, 끝난 뒤 우리가 돌려요. `passedAll`은 저마다의 숨긴 확인을 모두 넘은 사람 수예요.
```sh
node test/done.ts record 8 developers developers=5 alone=5 inEvidence=4 hiddenChecks=3 passedAll=5 medianMinutes=40 internalImports=0 stuckOpen=0 --with diff="<7번 기록의 diff>" --log test/logs/measure/08.txt --command "다섯 세션, 앱 <이름@커밋>"
```
**9. 독자.** 주는 것: 문서만. 할 말: "주장 30개를 뽑고, 문서가 대는 근거보다 센 문장을 적어 주세요."
```sh
node test/done.ts record 9 reader claims=30 tooStrong=0 --log test/logs/measure/09-reader.txt --command "문서만 받은 새 세션"
```
**10. 독립 인수.** 주는 것: 꾸러미와 문서. 자기 장면을 먼저 적고 그 파일을 넘긴 뒤 devnet에서 돌려요. 16번의 눈 하나이기도 해요.
```sh
node test/done.ts record 10 acceptance scenes=12 lost=0 twice=0 exampleDefects=0 deadEnds=0 accepted=1 --with scenesWrittenBefore=<장면 파일의 해시> --log test/logs/measure/10.txt --command "새 세션"
```
**13. 반박.** "일어날 수 없음"인 칸([cells.json](cells.json)의 `never`)을 하나씩 깨 봐요. 못 깬 칸의 이름을 모두 적어요. 고정 전에 한 번 해 봤어요(`test/logs/never-review-2026-12-28.txt`: 61칸 가운데 8칸이 일어날 수 있었고, 표를 고쳐 지금은 73칸이에요).
```sh
node test/done.ts record 13 never-review --list upheld=<칸,칸,…> --log test/logs/measure/13-never.txt --command "새 세션"
```
**14.** 사용자 승인, Fable의 반박, 빠진 것 찾기 둘. 이름은 [not-done.ts](not-done.ts)의 것이에요.
```sh
node test/done.ts record 14 user-approval --list approved=<이름,…> --with where=<승인한 곳> --log test/logs/measure/14-user.txt --command "사용자"
node test/done.ts record 14 refutation --list upheld=<이름,…> --with where=<검토 문서> --log test/logs/measure/14-refute.txt --command "Fable"
node test/done.ts record 14 finder:app open=0 --log test/logs/measure/14-app.txt --command "남의 앱에서 출발한 새 세션"
node test/done.ts record 14 finder:sdk open=0 --log test/logs/measure/14-sdk.txt --command "지갑과 SDK에서 출발한 새 세션"
```
**15. 옆자리.** 고침마다 diff만 주고 옆을 깨 보게 해요. `fixes`는 `docs/fixes/`에 적힌 수와 같아야 해요.
```sh
node test/done.ts record 15 neighbours fixes=<수> reviewed=<수> open=0 --log test/logs/measure/15.txt --command "diff만 받은 새 세션들"
```
**16. 둘러보기.** 같은 커밋에서 잇달아 두 번. 깨뜨리기와 코드 검토에는 결함 6개를 심은 사본을 줘요. 열쇠는 보여 주지 않고, 심은 사본은 푸시하지 않아요. `<n>`은 1, 2, ….
```sh
node test/done.ts record 16 round:<n>:break blocking=0 --with session=<세션> --log test/logs/measure/16-<n>-break.txt --command "새 세션"
node test/done.ts record 16 round:<n>:accept blocking=0 --with session=<세션> --log test/logs/measure/16-<n>-accept.txt --command "새 세션"
node test/done.ts record 16 round:<n>:review blocking=0 --with session=<세션> --with company=<본 모델의 회사> --log test/logs/measure/16-<n>-review.txt --command "새 세션"
node test/done.ts record 16 round:<n>:planted planted=6 old=3 fresh=3 byBreak=4 byReview=4 together=5 --log test/logs/measure/16-<n>-planted.txt --command "열쇠와 맞춰 봄"
node test/done.ts record 16 finders finders=2 new=0 --log test/logs/measure/16-finders.txt --command "빠진 것 찾기 한 번 더"
```
`blocking`에는 심은 결함을 뺀 막는 문제만 세요. 두 번의 둘러보기와 14번, 15번은 큰 측정보다 **먼저**예요. 거기서 코드가 바뀌면 큰 측정을 다시 해야 하니까요.

## 미리 돌려 본 결과 (2026-12-30, 고정 전)

바뀐 장치가 도는지만 봤어요. 격자는 묶음마다 몇 칸씩 21칸, 무작위 이야기 30개, Node 20개, 3번의 표(12장면)와 봉투(6장면)를 돌렸고 빨강은 없었어요. 격자 전체, 30,000개, 실증은 이 장치로 아직 안 돌렸어요. 7번은 시험용으로 만든 기록으로만 봤어요(`test/evidence.unit.ts`).

## 미리 돌려 본 결과 (2026-12-28, 고정 전)

한두 번씩만 돌렸어요. 합격의 근거가 아니에요. 장치가 도는지 본 것이에요.

- **빨강으로 나온 것:** 2번 가운데 값 533 ms(줄은 500, 4회, 조용한 기계). 11번 `npm test`의 `SLOW=20 …situations.more.unit.ts` 줄(`b.first.t-frozen`, `b.adopt.t-frozen`). 9번 숫자. 16번 기계 눈(1,400개에 3–8개. 그 뒤 고쳤어요: `docs/fixes/j-race.md`).
- **다시 보는 법(16번):** `node test/measure/pairs.ts --seed 1 --story 120`처럼 빨간 줄이 말하는 씨앗과 번호를 줘요.
- **안 돌려 본 것:** 12번에서 SDK를 npm으로 진짜 설치하는 것(디스크가 모자라 링크로 봤어요), 일곱 갈래를 한꺼번에.
