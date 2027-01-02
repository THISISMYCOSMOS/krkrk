## G3′ (5판, 셈에 들어가는 줄): 못 넘음

| 줄 | 합격선 | 결과 | 걸린 것 |
|---|---|---|---|
| (가) | each source (lab): CG wrong cells <= the smallest of B4 and each eligible B5 | 통과 | - |
| (나) | cells wrong for CG only (B4 0 wrong): 0 | 통과 | - |
| (다) | wrong CG runs in scope cells: 0 | 통과 | - |
| (라) | cells with more CG than B4 intervention runs: 0, no exception | 못 넘음 | 1: lab others BS4: CG 10/10, B4 0/10 |
| (마) | devnet interruption cells: CG median next call <= B4 median + 6 s (looser than the 4th edition's 0 s) | 못 넘음 | 1: S1.kill.other-tab: CG 34570 ms > B4 18661 ms + 6000 ms |

(마)의 6초는 4판의 0초보다 느슨해요. (바)는 없어요. 빠지거나 무효인 회차는 CG 통과로 세지 않았어요.

주장 범위 파일에 없어서 범위 안으로 센 칸 10: S1, S2, S5, T-unreached, T-two-tabs, T-after-store, T-outside-next, T-outside-other, T-fail-fallible, T-normal

### 출처마다 틀린 칸 (lab)

| 출처 | 칸 | CG | 다른 팔 |
|---|---|---|---|
| grid | 146 | 0 | obr 0, diy1 0, diy2 0, diy3 0, diy4 0, diy5 0 |
| others | 3 | 1 | obr 1, diy1 1, diy2 1, diy3 1, diy4 1, diy5 1 |
| control-side | 4 | 0 | obr 0, diy1 0, diy2 0, diy3 0, diy4 0, diy5 0 |
| upstream | 3 | 0 | obr 0, diy1 0, diy2 0, diy3 0, diy4 0, diy5 0 |
| surveyed | 2 | 0 | obr 1, diy1 1, diy2 1, diy3 1, diy4 1, diy5 1 |
| targeted | 7 | 0 | obr 0, diy1 0, diy2 1, diy3 0, diy4 0, diy5 0 |

### 끊김 칸의 다음 호출 중앙값 (devnet, ms)

| 칸 | CG | B4 | 센 회차 (CG, B4) | (마) |
|---|---|---|---|---|
| CS3 | 40455 | 46155 | 5, 5 | 안 |
| S6.tab-close.reopen | 23966 | 24012 | 5, 5 | 안 |
| CS4 | 23998 | 24027 | 5, 5 | 안 |
| S1.refresh.other-tab | 23087 | 18684 | 5, 5 | 안 |
| S3.refresh.backup-import | 43710 | 39665 | 5, 5 | 안 |
| S5.indexer-stop.other-tab | 48108 | 48046 | 5, 5 | 안 |
| S5.offline.backup-import | 53439 | 49024 | 5, 5 | 안 |
| CS1 | 17400 | 18703 | 5, 5 | 안 |
| S1.kill.other-device | 22209 | 41180 | 5, 5 | 안 |
| CS2 | 23626 | 23360 | 5, 5 | 안 |
| S1.indexer-stop.backup-import | 53097 | 53250 | 5, 5 | 안 |
| S5.refresh.other-device | 23883 | 59527 | 5, 5 | 안 |
| S3.offline.backup-import | 50341 | 69792 | 5, 5 | 안 |
| S5.indexer-stop.backup-import | 48047 | 49049 | 5, 5 | 안 |
| S1.kill.other-tab | 34570 | 18661 | 5, 5 | 밖 |
| S3.kill.reopen | 40413 | 37883 | 5, 5 | 안 |
| T-unreached | 44116 | 45051 | 5, 5 | 안 |
| S1.offline.other-tab | 47514 | 47982 | 5, 5 | 안 |
| S4.offline.reopen | 53418 | 48034 | 5, 5 | 안 |
| S5.browser-exit.reopen | 17378 | 18376 | 5, 5 | 안 |
| S3.wallet-reject.reopen | 19911 | 38653 | 5, 5 | 안 |

## 옛 G3 (3판·4판 글, 셈 밖): 못 넘음

나은 칸 0 (격자·남·대조군 편 0): 없음

나쁜 칸 9: lab BS4: interventions; devnet S1.refresh.other-tab: time; devnet S3.refresh.backup-import: time; devnet S5.indexer-stop.other-tab: time; devnet S5.offline.backup-import: time; devnet CS2: time; devnet S1.kill.other-tab: time; devnet S3.kill.reopen: time; devnet S4.offline.reopen: time

## T2: 못 넘음 (멈추는 선 아님)

적격 6개 중 0개가 devnet에서 10회 중 2회 이상 틀린 칸이 있어요. 그 칸에서 CG가 틀린 칸: 0
- obr: 없음
- diy1: 없음
- diy2: 없음
- diy3: 없음
- diy4: 없음
- diy5: 없음

## 효과 크기

| 층 | 출처 | 팔 | 틀린 칸 / 칸 | 틀린 회차 / 회차 [95 %] | 넓은 틀린 판정 | 개입 회차 | 무효 |
|---|---|---|---|---|---|---|---|
| lab | grid | obr | 0 / 146 | 0 / 1460 [0.0 %, 0.3 %] | 0 | 0 | 0 |
| lab | grid | diy1 | 0 / 146 | 0 / 1460 [0.0 %, 0.3 %] | 0 | 0 | 0 |
| lab | grid | diy2 | 0 / 146 | 0 / 1460 [0.0 %, 0.3 %] | 0 | 0 | 0 |
| lab | grid | diy3 | 0 / 146 | 0 / 1460 [0.0 %, 0.3 %] | 0 | 0 | 0 |
| lab | grid | diy4 | 0 / 146 | 0 / 1460 [0.0 %, 0.3 %] | 0 | 0 | 0 |
| lab | grid | diy5 | 0 / 146 | 0 / 1460 [0.0 %, 0.3 %] | 0 | 0 | 0 |
| lab | grid | plain-sdk | 89 / 146 | 801 / 1460 [52.3 %, 57.4 %] | 801 | 0 | 0 |
| lab | grid | journal-c | 38 / 146 | 380 / 1460 [23.8 %, 28.3 %] | 380 | 0 | 0 |
| lab | grid | cg-start | 0 / 146 | 0 / 1460 [0.0 %, 0.3 %] | 0 | 0 | 0 |
| lab | others | obr | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 0 | 0 |
| lab | others | diy1 | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 0 | 0 |
| lab | others | diy2 | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 0 | 0 |
| lab | others | diy3 | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 0 | 0 |
| lab | others | diy4 | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 0 | 0 |
| lab | others | diy5 | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 0 | 0 |
| lab | others | plain-sdk | 3 / 3 | 30 / 30 [88.6 %, 100.0 %] | 30 | 0 | 0 |
| lab | others | journal-c | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 0 | 0 |
| lab | others | cg-start | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 10 | 0 |
| lab | control-side | obr | 0 / 4 | 0 / 40 [0.0 %, 8.8 %] | 0 | 0 | 0 |
| lab | control-side | diy1 | 0 / 4 | 0 / 40 [0.0 %, 8.8 %] | 0 | 0 | 0 |
| lab | control-side | diy2 | 0 / 4 | 0 / 40 [0.0 %, 8.8 %] | 0 | 0 | 0 |
| lab | control-side | diy3 | 0 / 4 | 0 / 40 [0.0 %, 8.8 %] | 0 | 0 | 0 |
| lab | control-side | diy4 | 0 / 4 | 0 / 40 [0.0 %, 8.8 %] | 0 | 0 | 0 |
| lab | control-side | diy5 | 0 / 4 | 0 / 40 [0.0 %, 8.8 %] | 0 | 0 | 0 |
| lab | control-side | plain-sdk | 2 / 4 | 20 / 40 [35.2 %, 64.8 %] | 20 | 0 | 0 |
| lab | control-side | journal-c | 1 / 4 | 10 / 40 [14.2 %, 40.2 %] | 10 | 0 | 0 |
| lab | control-side | cg-start | 0 / 4 | 0 / 40 [0.0 %, 8.8 %] | 0 | 0 | 0 |
| lab | upstream | obr | 0 / 3 | 0 / 30 [0.0 %, 11.4 %] | 0 | 0 | 0 |
| lab | upstream | diy1 | 0 / 3 | 0 / 30 [0.0 %, 11.4 %] | 0 | 0 | 0 |
| lab | upstream | diy2 | 0 / 3 | 0 / 30 [0.0 %, 11.4 %] | 0 | 0 | 0 |
| lab | upstream | diy3 | 0 / 3 | 0 / 30 [0.0 %, 11.4 %] | 0 | 0 | 0 |
| lab | upstream | diy4 | 0 / 3 | 0 / 30 [0.0 %, 11.4 %] | 0 | 0 | 0 |
| lab | upstream | diy5 | 0 / 3 | 0 / 30 [0.0 %, 11.4 %] | 0 | 0 | 0 |
| lab | upstream | plain-sdk | 3 / 3 | 30 / 30 [88.6 %, 100.0 %] | 30 | 0 | 0 |
| lab | upstream | journal-c | 1 / 3 | 10 / 30 [19.2 %, 51.2 %] | 10 | 0 | 0 |
| lab | upstream | cg-start | 0 / 3 | 0 / 30 [0.0 %, 11.4 %] | 0 | 0 | 0 |
| lab | surveyed | obr | 1 / 2 | 10 / 20 [29.9 %, 70.1 %] | 10 | 0 | 0 |
| lab | surveyed | diy1 | 1 / 2 | 10 / 20 [29.9 %, 70.1 %] | 10 | 0 | 0 |
| lab | surveyed | diy2 | 1 / 2 | 10 / 20 [29.9 %, 70.1 %] | 10 | 0 | 0 |
| lab | surveyed | diy3 | 1 / 2 | 10 / 20 [29.9 %, 70.1 %] | 10 | 0 | 0 |
| lab | surveyed | diy4 | 1 / 2 | 10 / 20 [29.9 %, 70.1 %] | 10 | 0 | 0 |
| lab | surveyed | diy5 | 1 / 2 | 10 / 20 [29.9 %, 70.1 %] | 10 | 0 | 0 |
| lab | surveyed | plain-sdk | 2 / 2 | 20 / 20 [83.9 %, 100.0 %] | 20 | 0 | 0 |
| lab | surveyed | journal-c | 1 / 2 | 10 / 20 [29.9 %, 70.1 %] | 10 | 0 | 0 |
| lab | surveyed | cg-start | 0 / 2 | 0 / 20 [0.0 %, 16.1 %] | 0 | 0 | 0 |
| lab | targeted | obr | 0 / 7 | 0 / 70 [0.0 %, 5.2 %] | 0 | 0 | 0 |
| lab | targeted | diy1 | 0 / 7 | 0 / 70 [0.0 %, 5.2 %] | 0 | 0 | 0 |
| lab | targeted | diy2 | 1 / 7 | 10 / 70 [7.9 %, 24.3 %] | 10 | 10 | 0 |
| lab | targeted | diy3 | 0 / 7 | 0 / 70 [0.0 %, 5.2 %] | 0 | 0 | 0 |
| lab | targeted | diy4 | 0 / 7 | 0 / 70 [0.0 %, 5.2 %] | 0 | 0 | 0 |
| lab | targeted | diy5 | 0 / 7 | 0 / 70 [0.0 %, 5.2 %] | 0 | 0 | 0 |
| lab | targeted | plain-sdk | 2 / 7 | 20 / 70 [19.3 %, 40.1 %] | 20 | 0 | 0 |
| lab | targeted | journal-c | 2 / 7 | 20 / 70 [19.3 %, 40.1 %] | 20 | 10 | 0 |
| lab | targeted | cg-start | 0 / 7 | 0 / 70 [0.0 %, 5.2 %] | 0 | 0 | 0 |
| devnet | control-side | obr | 0 / 4 | 0 / 20 [0.0 %, 16.1 %] | 0 | 0 | 0 |
| devnet | control-side | cg-start | 0 / 4 | 0 / 20 [0.0 %, 16.1 %] | 0 | 0 | 0 |
| devnet | grid | obr | 0 / 16 | 0 / 80 [0.0 %, 4.6 %] | 0 | 0 | 0 |
| devnet | grid | cg-start | 0 / 16 | 0 / 80 [0.0 %, 4.6 %] | 0 | 0 | 0 |
| devnet | targeted | obr | 0 / 1 | 0 / 5 [0.0 %, 43.4 %] | 0 | 0 | 0 |
| devnet | targeted | cg-start | 0 / 1 | 0 / 5 [0.0 %, 43.4 %] | 0 | 0 | 0 |

lab과 devnet이 갈린 칸: 0 / 42 (0.0 %): 없음
