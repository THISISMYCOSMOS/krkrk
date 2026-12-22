# T3 결과 — 가장 나은 대안보다 나은가 (RQ3 = G3)

**판정: FAIL.** CG가 B4(봉인 대조군 `official-best-real`)보다 나은 칸이 **0개**(합격선 ≥3)이고, 나쁜 칸이 **lab 1개(BS4, 사람 개입) + devnet 7개(시간, 그중 3개는 구조적 차이)**예요(합격선 0). 멈추는 선 7(= 멈추는 선 4)이에요.

- 잰 판: `@proof-kit/call-guard` 0.1.1-rc2, tgz sha256 `1cbcee7ef4cefb204bc20f474e0a3a5916a4a74769ecb8b6309292b1a20dd182`(SEALS.md "판 고정"과 같음). tgz를 `lab/subjects/t3/node_modules/@proof-kit/call-guard`에 풀어 **경로로** 불렀어요(`call-guard/` 안에서는 꾸러미 이름이 작업 트리 자신으로 풀려서요). 작업 트리 src는 CG 팔에 쓰지 않았어요.
- B4: `docs/gate3/g3-control/official-best-real`, 폴더 해시 `13e1658389fa4f9fc7af54fe7022f4d189bc565214118a5aa523f43112922a50`(SEALS.md와 같음), src는 그대로 두고 어댑터로만 붙였어요.
- 검사기 `lab/judge/check.ts` sha256 `f0554d1e3b272ff3a4c31a6270b2e338369bf69696c737f7b8d0bf4327e22ab2`(봉인값과 같음). 판정은 전부 검사기가 `runs.jsonl`만 읽고 냈고, 칸 비교는 `lab/t3/analyze.ts`가 검사기의 `verdicts.jsonl`만 읽어서 했어요.
- 측정 전 봉인 확인: BENCH.md, BENCH-OTHERS.md, BENCH-CONTROL-SIDE.md, BENCH-SURVEYED.md, G6-SCENES.md, TEST-DESIGN.md 모두 봉인값과 같았어요.
- 앞 조건(G3 적격 확인): SEALS.md "정상 5/5, 대기 중 재시작(afterSend SIGKILL) 5/5 (devnet)"를 받았어요. 그 기록대로 "새로고침"은 CLI SIGKILL 뒤 새 프로세스 복구가 대신했고 브라우저 새로고침은 가짜 망에서만 돌았어요. 이번 devnet에서도 B4는 정상·끊김 칸 18곳 28회에서 틀림 0이었어요.

## 1. 합격선 판정 (미리 정한 글 그대로)

| 줄 | 글 | 결과 | 판정 |
|---|---|---|---|
| G3 나은 칸 | ≥ 3칸, 그 칸에서 B4 틀림 ≥ 80 %이고 CG 0 | lab 158칸 중 **0**, devnet 18칸 중 **0**. B4가 한 번이라도 틀린 칸은 BS4(others)·H13(surveyed) 둘뿐이고, 두 칸 모두 CG도 10/10 틀렸어요 | 미달 |
| G3+가 출처 | 나은 칸 중 ≥1이 격자·남·대조군 편 | 나은 칸이 없어요 | 미달 |
| G3 나쁜 칸(틀림·개입) | 0 | **BS4**(others, 끊김 없음): 둘 다 10/10 lost, 사람 개입 CG 10/10 대 B4 0/10 (CG vault가 빈 기기의 join을 `state-missing`으로 거절해 다음 호출이 사람 없이는 못 가요) | 미달 |
| G3+나 시간(devnet만, BENCH 8.13) | CG 다음 호출 시간 중앙값 > B4면 나쁜 칸 | devnet 끊김 칸 18곳 중 **7곳**. 구조적 3곳: CS3 201.7 s 대 47.1 s(3회씩), S3.refresh.backup-import 197.8 s 대 47.1 s(5회씩), S3.offline.backup-import 232.5 s 대 76.5 s(5회씩). 나머지 4곳은 1회씩이고 차이 0.3–5.4 s라 잡음 범위예요(CS4 17.7/17.3, S1.offline.other-tab 48.9/48.0, S2.browser-exit.other-device 34.8/33.7, S3.kill.other-device 41.5/36.1). 글자 그대로 세면 7, 잡음을 빼도 3이에요 | 미달 |
| lab 시간 | 판정에 안 씀 | lab에서 CG 중앙값이 긴 끊김 칸 47곳(대부분 1–7 s, 큰 것 S3.refresh.backup-import 833 s 대 21 s, S3.offline.backup-import 451.5 s 대 45 s, CS3 830 s 대 21 s) | 참고 |

**시간 차이의 원인(구조적 3곳):** 기기가 `submitTx` 직전에 죽으면(바이트가 노드에 안 감) B4는 다시 열 때 저장해 둔 **같은 바이트를 다시 보내** 바로 붙여요(`applied`). CG는 다시 보내지 않고 체인 시간이 TTL + 여유를 넘을 때까지 `pending`을 지키다가 `dropped`로 버리고 새로 호출해요. devnet(TTL 60 s, 여유 30 s)에서 약 150 s, lab(TTL 600 s, 여유 120 s)에서 약 810 s 더 걸려요. 결과(잃음·두 번)는 둘 다 맞아요. 설계상 선택이라 버그로 적지 않았어요(7절).

**멈추는 선:** 7(= 4). 기준 글대로 T2 측정·T4·T5·T6과 G1·G2·G6·G7·G9 측정은 돌리지 않고 주제 카드를 내야 해요. 멈추는 선 4의 "결과가 모든 칸에서 같은데 대조군 줄 수가 적으면" 갈래는 결과가 같지 않아서(BS4·시간) 해당하지 않아요. 앱 쪽 줄 수 비교는 하지 않았어요(CG의 example-counter 통합이 없어요).

## 2. 무엇을 어떻게 쟀나

- **팔:** B0 `plain-sdk`(공식 `submitCallTx`만), B3 `journal-c`(lab/subjects/journal-c.ts)와 참고 줄 `journal-c+lock`, B4 `obr`, CG `cg-rc2`(tgz의 vault + guard + portable, README 배선: 공식 Level 저장소 위 `createVault`, 그 뷰를 `privateStateProvider`로 둔 `createCallGuard`, scope = scopeNow = vault.scope, 파일 일지, portable 내보내기·가져오기).
- **앱 (조정자 결정 D-20, 여기 기록만 해요):** (1) example-counter, 비공개 증인 `bumpPrivateCounter`를 넣고 midnight-js 6으로 옮긴 대조군 통합(`integration.diff`를 `273f083ab36a52407f16ec9a9796d902226e05d6`에 적용, 누적) — 계약 dist를 `/home/user/t3-work/apps/counter`에 복사(counter.compact sha256 `e01beb77…`, 원본과 같음), (2) midnight-examples battleship. lab은 앱과 무관한 가짜 앱 하나(카운터 모양)라 lab 칸은 한 번만 셌어요. **devnet은 example-counter만** 돌았어요(6절).
- **부하:** BENCH 격자 146칸 전부, "남" = battleship BS1·BS4·BS5(example-counter에는 "남" 장면이 없어요), 대조군 편 CS1–CS4, 상류 S1·S2·S5, 조사 H13·H14("나은 칸"에 안 셈, "나쁜 칸"에는 셈 — 두 칸 모두 CG와 B4가 같았어요). 다른 출처 장면은 lab의 가짜 앱 위에 끊는 점 + 뒤 동작으로 옮겨 `lab/t3/sources.ts`가 돌렸어요(옮긴 방식은 그 파일 머리말).
- **lab:** 칸마다 10회, 5팔. 격자 7300회, 다른 출처 600회.
- **devnet:** 공유 devnet(노드 :9944, 인덱서 :8088, 증명 :6300, 다시 시작 안 함), 지갑 씨앗 …01(1010/196 오류 없음), counter 배포 `fe1d9b80…1dd7`. 86회, 18칸. 순서는 미리 정했어요(`lab/t3/devnet-plan.ts`, 씨앗 `f58ce204015e974bda12caeaf8bf3791`, 2026-12-22T00:36Z): A층 = lab에서 CG가 구조적으로 늦던 칸(S3.refresh.backup-import·S3.offline.backup-import 5회, CS3 3회, CG·B4만), B층 = 격자 층화 표본(W = lab에서 어느 팔이든 틀린 87칸, R = 나머지 57칸, 씨앗 순서로 W·R 번갈아, 칸마다 1회, CG·B4·B0·B3), C층 = CS1·CS2·CS4(4칸마다 하나). 실제로 돈 것: A층 전부, B층 12칸(W 6, R 6), C층 3칸.
- **끊는 시각:** 격자 BENCH 씨앗 `bc2bdca9f48591ad70233c0ab5df0f36`, 다른 출처 T3 씨앗 `c14ed66fa503a7686b6b4bb9ae665e42`(2026-12-22T00:03Z). devnet 회차 k는 lab 회차 k와 같은 끊는 점·시각이에요(짝).
- **틀림:** G3 글대로 lost·double·wrong-verdict·stuck. 좁은 셈(lost+double, wrong-verdict 따로)은 `test/logs/gate3-T3/cells.tsv`에 칸마다 있어요.

**devnet 실행 방식(lab @block과 같은 끊기, 실제 공급자):** 기기는 이 프로세스 안에서 돌고, 끊는 점에서 그 기기의 공급자 프록시가 끊어요(`lab/t3/devnet.ts`, lab/engine/proxy.ts의 점·종류 그대로). 진짜 증명 서버, 진짜 지갑(testkit, 모든 기기가 한 지갑 = 브라우저 확장처럼 기기 밖), 진짜 인덱서(E3는 tgz의 `indexerChain`), zk 설정은 로컬 파일(막지 않음). devnet만의 차이: 시간은 벽시계, 끊김(offline 등)은 30 s 뒤 또는 lab이 끝낼 때 끝나고 거절 한 번에 1 s, `watchForTxData`는 진짜 것을 ≤3 s 창으로 나눠 불러요(그 사이에 끊김·점이 작동하게), TTL 60 s, 여유 30 s(CG `ttlMarginMs`, journal-c timing, B4 `clockSkewMs`), `waitMs` 15 s(이 devnet은 지갑 submit이 블록에 든 뒤 돌아오고 인덱서는 약 1 s 뒤 보여 줘요). 체인 효과는 기기마다 지갑이 균형 잡은 거래를 인덱서에서 찾아 셌고, counter의 공개 `round` 증가와 회차마다 견줬어요(86회 모두 일치). **죽은 기기의 대역 시간 빼기:** 프로세스 안 대역은 끊긴 뒤에도 호출을 조금 더 돌다 끝나고(CG는 체인 읽기를 `waitMs`까지 다시 해요) 스크립트가 그걸 기다리는데, 진짜 닫힌 탭은 그러지 않아서 그 시간(`obs.devnet.zombieMs`, 대부분 ≤3 ms, CG 세 회차에서 13 s)을 다음 호출 시간에서 뺐어요. 원래 값은 `obs.devnet.rawNextMs`에 있어요. 구조적 3칸의 판정은 이 빼기와 무관해요(그 칸들의 zombieMs ≤3 ms).

## 3. 칸 목록과 효과 크기 (G3+라)

출처는 합치지 않았어요(R-13). "lab: CG 대 X"의 나쁜 칸은 틀림·개입만이고 시간은 판정에 안 썼어요.

### 효과 크기 (lab)

| 출처 | 팔 | 틀린 칸 / 칸 (틀림 = 틀린 판정·잠김) | 틀린 판정 칸 | 합친 틀림률 [95 % 구간] | 틀린 판정 회차 | 잠김 회차 | 사람 개입 | 무효 회차 |
|---|---|---|---|---|---|---|---|---|
| control-side | cg-rc2 | 0 / 4 | 0 | 0 / 40 = 0.0 % [0.0 %, 8.8 %] | 0 | 0 | 0 | 0 |
| control-side | journal-c | 1 / 4 | 1 | 10 / 40 = 25.0 % [14.2 %, 40.2 %] | 10 | 0 | 0 | 0 |
| control-side | journal-c+lock | 1 / 4 | 1 | 10 / 40 = 25.0 % [14.2 %, 40.2 %] | 10 | 0 | 0 | 0 |
| control-side | obr | 0 / 4 | 0 | 0 / 40 = 0.0 % [0.0 %, 8.8 %] | 0 | 0 | 0 | 0 |
| control-side | plain-sdk | 2 / 4 | 2 | 20 / 40 = 50.0 % [35.2 %, 64.8 %] | 20 | 0 | 0 | 0 |
| grid | cg-rc2 | 0 / 146 | 0 | 0 / 1460 = 0.0 % [0.0 %, 0.3 %] | 0 | 0 | 0 | 0 |
| grid | journal-c | 38 / 146 | 38 | 380 / 1460 = 26.0 % [23.8 %, 28.3 %] | 380 | 0 | 0 | 0 |
| grid | journal-c+lock | 38 / 146 | 38 | 380 / 1460 = 26.0 % [23.8 %, 28.3 %] | 380 | 0 | 0 | 0 |
| grid | obr | 0 / 146 | 0 | 0 / 1460 = 0.0 % [0.0 %, 0.3 %] | 0 | 0 | 0 | 0 |
| grid | plain-sdk | 89 / 146 | 89 | 801 / 1460 = 54.9 % [52.3 %, 57.4 %] | 801 | 0 | 0 | 0 |
| others | cg-rc2 | 1 / 3 | 1 | 10 / 30 = 33.3 % [19.2 %, 51.2 %] | 10 | 0 | 10 | 0 |
| others | journal-c | 1 / 3 | 1 | 10 / 30 = 33.3 % [19.2 %, 51.2 %] | 10 | 0 | 0 | 0 |
| others | journal-c+lock | 1 / 3 | 1 | 10 / 30 = 33.3 % [19.2 %, 51.2 %] | 10 | 0 | 0 | 0 |
| others | obr | 1 / 3 | 1 | 10 / 30 = 33.3 % [19.2 %, 51.2 %] | 10 | 0 | 0 | 0 |
| others | plain-sdk | 3 / 3 | 3 | 30 / 30 = 100.0 % [88.6 %, 100.0 %] | 30 | 0 | 0 | 0 |
| surveyed | cg-rc2 | 1 / 2 | 1 | 10 / 20 = 50.0 % [29.9 %, 70.1 %] | 10 | 0 | 0 | 0 |
| surveyed | journal-c | 1 / 2 | 1 | 10 / 20 = 50.0 % [29.9 %, 70.1 %] | 10 | 0 | 0 | 0 |
| surveyed | journal-c+lock | 1 / 2 | 1 | 10 / 20 = 50.0 % [29.9 %, 70.1 %] | 10 | 0 | 0 | 0 |
| surveyed | obr | 1 / 2 | 1 | 10 / 20 = 50.0 % [29.9 %, 70.1 %] | 10 | 0 | 0 | 0 |
| surveyed | plain-sdk | 2 / 2 | 2 | 20 / 20 = 100.0 % [83.9 %, 100.0 %] | 20 | 0 | 0 | 0 |
| upstream | cg-rc2 | 0 / 3 | 0 | 0 / 30 = 0.0 % [0.0 %, 11.4 %] | 0 | 0 | 0 | 0 |
| upstream | journal-c | 1 / 3 | 1 | 10 / 30 = 33.3 % [19.2 %, 51.2 %] | 10 | 0 | 0 | 0 |
| upstream | journal-c+lock | 0 / 3 | 0 | 0 / 30 = 0.0 % [0.0 %, 11.4 %] | 0 | 0 | 0 | 0 |
| upstream | obr | 0 / 3 | 0 | 0 / 30 = 0.0 % [0.0 %, 11.4 %] | 0 | 0 | 0 | 0 |
| upstream | plain-sdk | 3 / 3 | 3 | 30 / 30 = 100.0 % [88.6 %, 100.0 %] | 30 | 0 | 0 | 0 |

#### lab: CG 대 obr — 견준 칸 158, 나은 칸 0, 나쁜 칸 1 (lab 시간은 판정에 안 씀), CG 시간 중앙값이 긴 끊김 칸 47

- 나은 칸: 없음
- 나쁜 칸: others BS4 [interventions] (CG 틀림 10/10, 개입 10/10, 중앙값 - ms / obr 틀림 10/10, 개입 0/10, 중앙값 8000 ms)

#### lab: CG 대 journal-c — 견준 칸 158, 나은 칸 40, 나쁜 칸 1 (lab 시간은 판정에 안 씀), CG 시간 중앙값이 긴 끊김 칸 138

- 나은 칸: **control-side** 1: CS4 (journal-c 10/10, CG 0/10); **grid** 38: N.none.backup-import (journal-c 10/10, CG 0/10), S1.browser-exit.backup-import (journal-c 10/10, CG 0/10), S1.indexer-stop.backup-import (journal-c 10/10, CG 0/10), S1.kill.backup-import (journal-c 10/10, CG 0/10), S1.offline.backup-import (journal-c 10/10, CG 0/10), S1.refresh.backup-import (journal-c 10/10, CG 0/10), S1.tab-close.backup-import (journal-c 10/10, CG 0/10), S2.browser-exit.backup-import (journal-c 10/10, CG 0/10), S2.indexer-stop.backup-import (journal-c 10/10, CG 0/10), S2.kill.backup-import (journal-c 10/10, CG 0/10), S2.offline.backup-import (journal-c 10/10, CG 0/10), S2.refresh.backup-import (journal-c 10/10, CG 0/10), S2.tab-close.backup-import (journal-c 10/10, CG 0/10), S3.browser-exit.backup-import (journal-c 10/10, CG 0/10), S3.indexer-stop.backup-import (journal-c 10/10, CG 0/10), S3.kill.backup-import (journal-c 10/10, CG 0/10), S3.offline.backup-import (journal-c 10/10, CG 0/10), S3.refresh.backup-import (journal-c 10/10, CG 0/10), S3.tab-close.backup-import (journal-c 10/10, CG 0/10), S3.wallet-reject.backup-import (journal-c 10/10, CG 0/10), S4.browser-exit.backup-import (journal-c 10/10, CG 0/10), S4.indexer-stop.backup-import (journal-c 10/10, CG 0/10), S4.kill.backup-import (journal-c 10/10, CG 0/10), S4.offline.backup-import (journal-c 10/10, CG 0/10), S4.refresh.backup-import (journal-c 10/10, CG 0/10), S4.tab-close.backup-import (journal-c 10/10, CG 0/10), S5.browser-exit.backup-import (journal-c 10/10, CG 0/10), S5.indexer-stop.backup-import (journal-c 10/10, CG 0/10), S5.kill.backup-import (journal-c 10/10, CG 0/10), S5.offline.backup-import (journal-c 10/10, CG 0/10), S5.refresh.backup-import (journal-c 10/10, CG 0/10), S5.tab-close.backup-import (journal-c 10/10, CG 0/10), S6.browser-exit.backup-import (journal-c 10/10, CG 0/10), S6.indexer-stop.backup-import (journal-c 10/10, CG 0/10), S6.kill.backup-import (journal-c 10/10, CG 0/10), S6.offline.backup-import (journal-c 10/10, CG 0/10), S6.refresh.backup-import (journal-c 10/10, CG 0/10), S6.tab-close.backup-import (journal-c 10/10, CG 0/10); **upstream** 1: S2 (journal-c 10/10, CG 0/10)
- 나쁜 칸: others BS4 [interventions] (CG 틀림 10/10, 개입 10/10, 중앙값 - ms / journal-c 틀림 10/10, 개입 0/10, 중앙값 6000 ms)

#### lab: CG 대 journal-c+lock — 견준 칸 158, 나은 칸 39, 나쁜 칸 1 (lab 시간은 판정에 안 씀), CG 시간 중앙값이 긴 끊김 칸 138

- 나은 칸: **control-side** 1: CS4 (journal-c+lock 10/10, CG 0/10); **grid** 38: N.none.backup-import (journal-c+lock 10/10, CG 0/10), S1.browser-exit.backup-import (journal-c+lock 10/10, CG 0/10), S1.indexer-stop.backup-import (journal-c+lock 10/10, CG 0/10), S1.kill.backup-import (journal-c+lock 10/10, CG 0/10), S1.offline.backup-import (journal-c+lock 10/10, CG 0/10), S1.refresh.backup-import (journal-c+lock 10/10, CG 0/10), S1.tab-close.backup-import (journal-c+lock 10/10, CG 0/10), S2.browser-exit.backup-import (journal-c+lock 10/10, CG 0/10), S2.indexer-stop.backup-import (journal-c+lock 10/10, CG 0/10), S2.kill.backup-import (journal-c+lock 10/10, CG 0/10), S2.offline.backup-import (journal-c+lock 10/10, CG 0/10), S2.refresh.backup-import (journal-c+lock 10/10, CG 0/10), S2.tab-close.backup-import (journal-c+lock 10/10, CG 0/10), S3.browser-exit.backup-import (journal-c+lock 10/10, CG 0/10), S3.indexer-stop.backup-import (journal-c+lock 10/10, CG 0/10), S3.kill.backup-import (journal-c+lock 10/10, CG 0/10), S3.offline.backup-import (journal-c+lock 10/10, CG 0/10), S3.refresh.backup-import (journal-c+lock 10/10, CG 0/10), S3.tab-close.backup-import (journal-c+lock 10/10, CG 0/10), S3.wallet-reject.backup-import (journal-c+lock 10/10, CG 0/10), S4.browser-exit.backup-import (journal-c+lock 10/10, CG 0/10), S4.indexer-stop.backup-import (journal-c+lock 10/10, CG 0/10), S4.kill.backup-import (journal-c+lock 10/10, CG 0/10), S4.offline.backup-import (journal-c+lock 10/10, CG 0/10), S4.refresh.backup-import (journal-c+lock 10/10, CG 0/10), S4.tab-close.backup-import (journal-c+lock 10/10, CG 0/10), S5.browser-exit.backup-import (journal-c+lock 10/10, CG 0/10), S5.indexer-stop.backup-import (journal-c+lock 10/10, CG 0/10), S5.kill.backup-import (journal-c+lock 10/10, CG 0/10), S5.offline.backup-import (journal-c+lock 10/10, CG 0/10), S5.refresh.backup-import (journal-c+lock 10/10, CG 0/10), S5.tab-close.backup-import (journal-c+lock 10/10, CG 0/10), S6.browser-exit.backup-import (journal-c+lock 10/10, CG 0/10), S6.indexer-stop.backup-import (journal-c+lock 10/10, CG 0/10), S6.kill.backup-import (journal-c+lock 10/10, CG 0/10), S6.offline.backup-import (journal-c+lock 10/10, CG 0/10), S6.refresh.backup-import (journal-c+lock 10/10, CG 0/10), S6.tab-close.backup-import (journal-c+lock 10/10, CG 0/10)
- 나쁜 칸: others BS4 [interventions] (CG 틀림 10/10, 개입 10/10, 중앙값 - ms / journal-c+lock 틀림 10/10, 개입 0/10, 중앙값 6000 ms)

#### lab: CG 대 plain-sdk — 견준 칸 158, 나은 칸 82, 나쁜 칸 1 (lab 시간은 판정에 안 씀), CG 시간 중앙값이 긴 끊김 칸 152

- 나은 칸: **control-side** 2: CS1 (plain-sdk 10/10, CG 0/10), CS4 (plain-sdk 10/10, CG 0/10); **grid** 75: N.none.backup-import (plain-sdk 10/10, CG 0/10), S1.browser-exit.backup-import (plain-sdk 10/10, CG 0/10), S1.indexer-stop.backup-import (plain-sdk 10/10, CG 0/10), S1.indexer-stop.other-device (plain-sdk 10/10, CG 0/10), S1.indexer-stop.other-tab (plain-sdk 10/10, CG 0/10), S1.indexer-stop.reopen (plain-sdk 10/10, CG 0/10), S1.kill.backup-import (plain-sdk 10/10, CG 0/10), S1.offline.backup-import (plain-sdk 10/10, CG 0/10), S1.refresh.backup-import (plain-sdk 10/10, CG 0/10), S1.tab-close.backup-import (plain-sdk 10/10, CG 0/10), S2.browser-exit.backup-import (plain-sdk 10/10, CG 0/10), S2.indexer-stop.backup-import (plain-sdk 10/10, CG 0/10), S2.indexer-stop.other-device (plain-sdk 10/10, CG 0/10), S2.indexer-stop.other-tab (plain-sdk 10/10, CG 0/10), S2.indexer-stop.reopen (plain-sdk 10/10, CG 0/10), S2.kill.backup-import (plain-sdk 10/10, CG 0/10), S2.offline.backup-import (plain-sdk 10/10, CG 0/10), S2.refresh.backup-import (plain-sdk 10/10, CG 0/10), S2.tab-close.backup-import (plain-sdk 10/10, CG 0/10), S3.browser-exit.backup-import (plain-sdk 10/10, CG 0/10), S3.indexer-stop.backup-import (plain-sdk 10/10, CG 0/10), S3.indexer-stop.other-device (plain-sdk 10/10, CG 0/10), S3.indexer-stop.other-tab (plain-sdk 10/10, CG 0/10), S3.indexer-stop.reopen (plain-sdk 10/10, CG 0/10), S3.kill.backup-import (plain-sdk 10/10, CG 0/10), S3.offline.backup-import (plain-sdk 10/10, CG 0/10), S3.refresh.backup-import (plain-sdk 10/10, CG 0/10), S3.tab-close.backup-import (plain-sdk 10/10, CG 0/10), S3.wallet-reject.backup-import (plain-sdk 10/10, CG 0/10), S4.browser-exit.backup-import (plain-sdk 10/10, CG 0/10), S4.browser-exit.other-device (plain-sdk 10/10, CG 0/10), S4.browser-exit.reopen (plain-sdk 10/10, CG 0/10), S4.indexer-stop.backup-import (plain-sdk 10/10, CG 0/10), S4.indexer-stop.other-device (plain-sdk 10/10, CG 0/10), S4.indexer-stop.other-tab (plain-sdk 10/10, CG 0/10), S4.indexer-stop.reopen (plain-sdk 10/10, CG 0/10), S4.kill.backup-import (plain-sdk 10/10, CG 0/10), S4.kill.other-device (plain-sdk 10/10, CG 0/10), S4.kill.other-tab (plain-sdk 10/10, CG 0/10), S4.kill.reopen (plain-sdk 10/10, CG 0/10), S4.offline.backup-import (plain-sdk 10/10, CG 0/10), S4.offline.other-device (plain-sdk 10/10, CG 0/10), S4.offline.other-tab (plain-sdk 10/10, CG 0/10), S4.offline.reopen (plain-sdk 10/10, CG 0/10), S4.refresh.backup-import (plain-sdk 10/10, CG 0/10), S4.refresh.other-device (plain-sdk 10/10, CG 0/10), S4.refresh.other-tab (plain-sdk 10/10, CG 0/10), S4.refresh.reopen (plain-sdk 10/10, CG 0/10), S4.tab-close.backup-import (plain-sdk 10/10, CG 0/10), S4.tab-close.other-device (plain-sdk 10/10, CG 0/10), S4.tab-close.other-tab (plain-sdk 10/10, CG 0/10), S4.tab-close.reopen (plain-sdk 10/10, CG 0/10), S5.browser-exit.backup-import (plain-sdk 10/10, CG 0/10), S5.browser-exit.other-device (plain-sdk 10/10, CG 0/10), S5.browser-exit.reopen (plain-sdk 10/10, CG 0/10), S5.indexer-stop.backup-import (plain-sdk 10/10, CG 0/10), S5.kill.backup-import (plain-sdk 10/10, CG 0/10), S5.kill.other-device (plain-sdk 10/10, CG 0/10), S5.kill.other-tab (plain-sdk 10/10, CG 0/10), S5.kill.reopen (plain-sdk 10/10, CG 0/10), S5.offline.backup-import (plain-sdk 10/10, CG 0/10), S5.refresh.backup-import (plain-sdk 10/10, CG 0/10), S5.refresh.other-device (plain-sdk 10/10, CG 0/10), S5.refresh.other-tab (plain-sdk 10/10, CG 0/10), S5.refresh.reopen (plain-sdk 10/10, CG 0/10), S5.tab-close.backup-import (plain-sdk 10/10, CG 0/10), S5.tab-close.other-device (plain-sdk 10/10, CG 0/10), S5.tab-close.other-tab (plain-sdk 10/10, CG 0/10), S5.tab-close.reopen (plain-sdk 10/10, CG 0/10), S6.browser-exit.backup-import (plain-sdk 10/10, CG 0/10), S6.indexer-stop.backup-import (plain-sdk 10/10, CG 0/10), S6.kill.backup-import (plain-sdk 10/10, CG 0/10), S6.offline.backup-import (plain-sdk 10/10, CG 0/10), S6.refresh.backup-import (plain-sdk 10/10, CG 0/10), S6.tab-close.backup-import (plain-sdk 10/10, CG 0/10); **others** 2: BS1 (plain-sdk 10/10, CG 0/10), BS5 (plain-sdk 10/10, CG 0/10); **upstream** 3: S1 (plain-sdk 10/10, CG 0/10), S2 (plain-sdk 10/10, CG 0/10), S5 (plain-sdk 10/10, CG 0/10)
- 나쁜 칸: others BS4 [interventions] (CG 틀림 10/10, 개입 10/10, 중앙값 - ms / plain-sdk 틀림 10/10, 개입 0/10, 중앙값 6000 ms)

### 효과 크기 (devnet)

| 출처 | 팔 | 틀린 칸 / 칸 (틀림 = 틀린 판정·잠김) | 틀린 판정 칸 | 합친 틀림률 [95 % 구간] | 틀린 판정 회차 | 잠김 회차 | 사람 개입 | 무효 회차 |
|---|---|---|---|---|---|---|---|---|
| control-side | cg-rc2 | 0 / 4 | 0 | 0 / 6 = 0.0 % [0.0 %, 39.0 %] | 0 | 0 | 0 | 0 |
| control-side | journal-c | 1 / 3 | 1 | 1 / 3 = 33.3 % [6.1 %, 79.2 %] | 1 | 0 | 0 | 0 |
| control-side | obr | 0 / 4 | 0 | 0 / 6 = 0.0 % [0.0 %, 39.0 %] | 0 | 0 | 0 | 0 |
| control-side | plain-sdk | 2 / 3 | 2 | 2 / 3 = 66.7 % [20.8 %, 93.9 %] | 2 | 0 | 0 | 0 |
| grid | cg-rc2 | 0 / 14 | 0 | 0 / 22 = 0.0 % [0.0 %, 14.9 %] | 0 | 0 | 0 | 0 |
| grid | journal-c | 2 / 12 | 2 | 2 / 12 = 16.7 % [4.7 %, 44.8 %] | 2 | 0 | 0 | 0 |
| grid | obr | 0 / 14 | 0 | 0 / 22 = 0.0 % [0.0 %, 14.9 %] | 0 | 0 | 0 | 0 |
| grid | plain-sdk | 6 / 12 | 6 | 6 / 12 = 50.0 % [25.4 %, 74.6 %] | 6 | 0 | 0 | 0 |

#### devnet: CG 대 obr — 견준 칸 18, 나은 칸 0, 나쁜 칸 7, CG 시간 중앙값이 긴 끊김 칸 7

- 나은 칸: 없음
- 나쁜 칸: control-side CS3 [time] (CG 틀림 0/3, 개입 0/3, 중앙값 201719 ms / obr 틀림 0/3, 개입 0/3, 중앙값 47132 ms); control-side CS4 [time] (CG 틀림 0/1, 개입 0/1, 중앙값 17685 ms / obr 틀림 0/1, 개입 0/1, 중앙값 17339 ms); grid S1.offline.other-tab [time] (CG 틀림 0/1, 개입 0/1, 중앙값 48865 ms / obr 틀림 0/1, 개입 0/1, 중앙값 47995 ms); grid S2.browser-exit.other-device [time] (CG 틀림 0/1, 개입 0/1, 중앙값 34799 ms / obr 틀림 0/1, 개입 0/1, 중앙값 33674 ms); grid S3.kill.other-device [time] (CG 틀림 0/1, 개입 0/1, 중앙값 41508 ms / obr 틀림 0/1, 개입 0/1, 중앙값 36131 ms); grid S3.offline.backup-import [time] (CG 틀림 0/5, 개입 0/5, 중앙값 232483 ms / obr 틀림 0/5, 개입 0/5, 중앙값 76470 ms); grid S3.refresh.backup-import [time] (CG 틀림 0/5, 개입 0/5, 중앙값 197825 ms / obr 틀림 0/5, 개입 0/5, 중앙값 47121 ms)

#### devnet: CG 대 journal-c — 견준 칸 15, 나은 칸 3, 나쁜 칸 5, CG 시간 중앙값이 긴 끊김 칸 5

- 나은 칸: **control-side** 1: CS4 (journal-c 1/1, CG 0/1); **grid** 2: S2.kill.backup-import (journal-c 1/1, CG 0/1), S6.tab-close.backup-import (journal-c 1/1, CG 0/1)
- 나쁜 칸: control-side CS4 [time] (CG 틀림 0/1, 개입 0/1, 중앙값 17685 ms / journal-c 틀림 1/1, 개입 0/1, 중앙값 17337 ms); grid S1.offline.other-tab [time] (CG 틀림 0/1, 개입 0/1, 중앙값 48865 ms / journal-c 틀림 0/1, 개입 0/1, 중앙값 47988 ms); grid S2.kill.reopen [time] (CG 틀림 0/1, 개입 0/1, 중앙값 18492 ms / journal-c 틀림 0/1, 개입 0/1, 중앙값 17979 ms); grid S2.offline.other-tab [time] (CG 틀림 0/1, 개입 0/1, 중앙값 47804 ms / journal-c 틀림 0/1, 개입 0/1, 중앙값 47344 ms); grid S3.kill.other-device [time] (CG 틀림 0/1, 개입 0/1, 중앙값 41508 ms / journal-c 틀림 0/1, 개입 0/1, 중앙값 36149 ms)

#### devnet: CG 대 journal-c+lock — 견준 칸 0, 나은 칸 0, 나쁜 칸 0, CG 시간 중앙값이 긴 끊김 칸 0

- 나은 칸: 없음
- 나쁜 칸: 없음

#### devnet: CG 대 plain-sdk — 견준 칸 15, 나은 칸 8, 나쁜 칸 7, CG 시간 중앙값이 긴 끊김 칸 7

- 나은 칸: **control-side** 2: CS1 (plain-sdk 1/1, CG 0/1), CS4 (plain-sdk 1/1, CG 0/1); **grid** 6: S2.kill.backup-import (plain-sdk 1/1, CG 0/1), S3.kill.other-device (plain-sdk 1/1, CG 0/1), S4.offline.other-device (plain-sdk 1/1, CG 0/1), S4.refresh.other-device (plain-sdk 1/1, CG 0/1), S5.refresh.reopen (plain-sdk 1/1, CG 0/1), S6.tab-close.backup-import (plain-sdk 1/1, CG 0/1)
- 나쁜 칸: grid S1.offline.other-tab [time] (CG 틀림 0/1, 개입 0/1, 중앙값 48865 ms / plain-sdk 틀림 0/1, 개입 0/1, 중앙값 47991 ms); grid S2.offline.other-tab [time] (CG 틀림 0/1, 개입 0/1, 중앙값 47804 ms / plain-sdk 틀림 0/1, 개입 0/1, 중앙값 46610 ms); grid S3.kill.other-device [time] (CG 틀림 0/1, 개입 0/1, 중앙값 41508 ms / plain-sdk 틀림 1/1, 개입 0/1, 중앙값 36132 ms); grid S4.refresh.other-device [time] (CG 틀림 0/1, 개입 0/1, 중앙값 34097 ms / plain-sdk 틀림 1/1, 개입 0/1, 중앙값 33792 ms); grid S5.refresh.reopen [time] (CG 틀림 0/1, 개입 0/1, 중앙값 17394 ms / plain-sdk 틀림 1/1, 개입 0/1, 중앙값 17333 ms); grid S6.refresh.reopen [time] (CG 틀림 0/1, 개입 0/1, 중앙값 17359 ms / plain-sdk 틀림 0/1, 개입 0/1, 중앙값 17344 ms); grid S6.tab-close.backup-import [time] (CG 틀림 0/1, 개입 0/1, 중앙값 17350 ms / plain-sdk 틀림 1/1, 개입 0/1, 중앙값 17344 ms)


## 4. lab / devnet 불일치

devnet에서 돈 (팔, 칸) 66쌍 중 lab과 "틀림 있음/없음"이 다른 쌍 **0**(0 %), 짝지은 회차 86쌍 중 **0**이에요. 10 % 선 아래라 lab 숫자를 썼어요. 표본이 작아요(격자 146칸 중 14칸, 회차 대부분 1회).

## 5. 못 돌린 것과 이유

- **devnet 범위:** 과제가 정한 "lab에서 어느 팔이든 틀린 칸 전부 + 같은 크기 무작위"는 사실상 146칸 × 팔 × 10회라 시간에 들지 않았어요. 미리 정한 순서로 86회(18칸)까지 돌았고, B층·C층 칸은 1회씩이에요(10회 못 채움). 실행 프로세스는 계획 줄 85 뒤(03:19Z) 오류 출력 없이 끝났고, 예산(약 4.5시간 썼음)과 결과(이미 FAIL 확정)를 보고 다시 시작하지 않았어요.
- **battleship devnet:** 못 돌렸어요(시간). battleship 장면은 lab(가짜 앱)에서만 쟀어요.
- **journal-c+lock devnet:** lab 모든 칸에서 journal-c와 결과가 같아 devnet에서는 뺐어요.
- **BS4·S2·H13·BS5(스크립트 장면) devnet:** devnet 셀 실행기는 격자 모양 장면만 돌려요.
- **BS2·BS3:** 배포 경로 장면이라 lab에 배포가 없어 못 돌렸어요.
- **S3(#1690 이전):** 6.0.0이 쓸 수 없는 옛 계정 없는 Level 저장소와 팔마다 다른 DB 이름이 필요해서 못 돌렸어요(읽지 못하는 저장소는 검사기에서 어차피 `incomplete`).
- **M3 네 상황:** 이번 과제의 부하 목록에 없어서 따로 돌리지 않았어요(나은 칸 출처 조건상 이것만으로 통과할 수도 없어요).
- **버린 devnet 기록:** (1) `devnet/aborted-1`: 하네스의 lab 앵커가 `observe([])`를 tgz `indexerChain`에 불러 CG 내보내기가 실패 — 하네스 고침 뒤 처음부터 다시. (2) `devnet/aborted-2/excluded.jsonl` 1회: 앞서 죽인 프로세스가 남긴 기기 폴더를 다시 써서 B가 남의 상태로 시작(B4 wrong-verdict로 보였음) — 하네스 결함이라 빼고 그 줄을 다시 돌렸어요. 두 경우 모두 WHY.txt가 있어요.

## 6. call-guard에서 본 것 (고치지 않았어요)

- **버그는 찾지 못했어요.** lab 1460 + 160회, devnet 28회에서 CG 틀림은 BS4·H13(두 칸 모두 B4도 같이 틀림)뿐이에요.
- **관찰 1 (G3를 가른 차이):** 제출 직전에 끊긴 호출(바이트가 노드에 안 감)을 CG는 다시 보내지 않고 TTL + 여유까지 `pending`으로 둬요. 같은 칸에서 B4는 같은 바이트를 다시 보내 수십 초 안에 끝내요. 안전(두 번 붙지 않음)은 둘 다 지켜요.
- **관찰 2 (BS4):** 백업 없이 빈 기기에서 시작하면 CG vault는 `VaultStateMissingError`로 join을 거절하고 사람이 "새 참여자로 시작"을 골라야 해요(N1의 의도된 동작). B4는 말없이 새 상태로 시작해요. 둘 다 앞 기기의 호출을 잃고(lost), G3 셈으로는 CG가 사람 개입이 많아 나쁜 칸이에요.
- **관찰 3 (하네스 쪽, CG 탓 아님):** 프로세스 안에서 "죽은" CG `callTx`는 끊긴 공급자에 대고 `waitMs`까지 체인 읽기를 다시 해요. 진짜 닫힌 탭에는 없는 일이라 devnet 시간에서 뺐어요(2절).

## 7. 어댑터와 도구 줄 수 (모두 새 파일)

| 파일 | 줄 | 하는 일 |
|---|---|---|
| lab/subjects/t3/obr.ts | 128 | B4 어댑터(봉인 src 그대로, lab 접착: pipeline 갈고리, lab 시계, maxWaitMs watch, devnet 옵션) |
| lab/subjects/t3/cg.ts | 37 | CG 어댑터(tgz 모듈을 기존 lab/subjects/vault-guard-portable.ts 112줄에 주입) |
| lab/subjects/t3/index.ts | 16 | lab CLI용 팔 모듈 |
| lab/t3/sources.ts | 206 | 격자 밖 출처 장면(lab) |
| lab/t3/devnet.ts | 444 | devnet 공급자·프록시·호스트·SDK·체인 셈·CLI |
| lab/t3/devnet-cell.ts | 220 | devnet용 셀 스크립트(lab/bench/cell.ts와 같은 단계) |
| lab/t3/devnet-plan.ts | 46 | devnet 칸 순서(씨앗) |
| lab/t3/analyze.ts | 130 | 합격선 적용·효과 크기·불일치·표 |

참고: 비교용으로 B0 `plain-sdk` 25줄, B3 `journal-c` 64줄, `journal-c+lock` 71줄(기존 파일, 안 고침).

## 8. 한계

- devnet 표본이 작아요: 18칸, A층 외에는 칸마다 1회. 그래서 잡음 범위 시간 차이(4칸)는 글자 그대로 셌지만 근거가 약해요. 판정은 구조적 3칸(3–5회, 모든 회차가 같은 방향)과 lab의 BS4, 그리고 나은 칸 0에 기대요 — 셋 중 어느 하나만으로도 FAIL이에요.
- devnet 시간은 TTL 60 s·여유 30 s 설정의 숫자예요. TTL이 길면(예: 통합의 기본 600 s) CG 쪽 차이는 더 커져요.
- devnet 기기는 프로세스 안 대역(@block)이에요. SIGKILL이나 진짜 브라우저 탭 닫기는 이번에 안 했어요.
- 다른 출처 장면은 가짜 카운터 앱 위로 옮긴 것이라 원래 앱(battleship, seabattle)의 세부는 안 들어갔어요.
- B4 어댑터의 lab 접착(시계, pipeline 갈고리)과 `recoverWaitMs` 기본값(15 s, 통합은 20 s)은 제 선택이에요.

## 9. 파일

- `test/logs/gate3-T3/lab-grid/`: runs.jsonl.gz, verdicts.jsonl.gz, cells.json, summary.txt, console.txt
- `test/logs/gate3-T3/lab-sources/`: runs.jsonl, verdicts.jsonl, cells.json, summary.txt, console.txt
- `test/logs/gate3-T3/devnet/`: plan.jsonl, plan-resume-1.jsonl, runs.jsonl, verdicts.jsonl, cells.json, summary.txt, console-1/2.txt, aborted-1/, aborted-2/
- `test/logs/gate3-T3/analysis.json`, `cells.tsv`(층·출처·칸·팔마다 lost+double, wrong-verdict, stuck, 개입, 시간 중앙값과 회차별 값), `SHA256SUMS`
