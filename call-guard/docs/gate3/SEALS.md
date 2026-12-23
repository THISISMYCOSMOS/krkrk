G6-SCENES.md 20b8f5931b5e2582335c0c44fe6a8c62fc0673cb5045f216e82e600e87d70983 2026-12-21

## G1 옮긴 앱 이식 diff (P5 라, 2026-12-21 조정자 고정, 파일은 저장소 밖 /mnt/project-files/call-guard-gate3-seals/probe-diffs/)
- 94d0ec0528809d3526019c714efa826fea3576bdbd3fc3343bc74a918cc54f82  blindcartel-port.diff
- 38f2dce9511d97b1824060a50b8cef0c1473a610b0d06686d4ceb02fbf9ac369  capacity-exchange-port.diff
- 6d14cbcbba9fcaa829ad23cb904af2ca5958f2db4a4132b82010e4487e8362d7  marketplace-port.diff
- 3f3c1d28a250b3b74cf308a5c6e2f548261244a3b6a02998fbb3f8a3f910bf26  seabattle-port-partial.diff
- 4a9fd2c5a2c61a315763c3cd7c9a366c6aa131c7756b81d8b3af8bd247261e76  sotto-port.diff

## T2 직접 구현 5개 (G3-TASK.md b1fa5abc 글자 그대로, 경로만 다름; 2026-12-21 14:59–15:44 UTC, 1–3 Opus, 4–5 Sonnet)
- diy1 e7e69bc9b3c1d6d475266ab042ae9f4dc7e6e69ff1cd8f42b15da06c5bea3990
- diy2 9a4828c35682ff788a26fd463a20bcee3e8a3c827d9b610555fcebd9f8c9929c
- diy3 578a64b66edf6a16e93891d1e9a6a2091eb954b5195abf05fc992146c3c20cda
- diy4 5e155f63f4f2cfb40d8886cb273bc3cf5294a0b4dc4cfe4f957d45064a19c5e4
- diy5 017dbe073f876e37c4a8091e5cb1ebfaaed21fb1b3e20c38693e2d3cb4996372 (example-counter 작업 트리 대신 integration.diff·numstat로 담음, 커밋 98d2b69의 해시는 .git을 포함해 틀려서 고침)
- G3-TASK.md b1fa5abca4f3ba6f5371f3af39a188889296ff10a1a3a9f28533f4cba8ac6bb4

## LAB4 시험대·검사기 (TEST-DESIGN 2.1–2.2, 측정 전 고정 2026-12-21T16:27Z)
- lab/judge/check.ts f0554d1e3b272ff3a4c31a6270b2e338369bf69696c737f7b8d0bf4327e22ab2 (검사기: runs.jsonl만 읽음, node:fs·path·url만 가져옴)
- docs/gate3/BENCH.md 1829670d907732e63adacda583aee296b3d770cb09e2af57edd22480e31e75fd (격자 bench/1, 씨앗 bc2bdca9f48591ad70233c0ab5df0f36, 146칸)

## 남이 쓴 장면 (P3, T5·T3 출처, 격리 세션 2026-12-21, 원본 /home/user/iso-scenes·iso-ctrl)
- 6b6295724af2c7f23eb2c28986aac04dcc1af6867b95d3e838529d2b7d4c3e04  BENCH-OTHERS.md
- 74241a9e6d18edeccfb1c2ea44118a629f5b85a34585b77e7eec8ea1c79a4d84  BENCH-CONTROL-SIDE.md

## T1 격리 측정 결과 (2026-12-21 17:42–21:35Z, 원자료는 저장소 밖 /home/user/iso-t1, 개발 갈래에는 합친 숫자만)
- runs.jsonl 71b99c646362844efd584e1c740b4e0e8821625a5f064d3cb775853351f59b9d
- RESULT.md 88231b3c55f76f2f74b8311f63d5bfbe779ad721e0b789ef56b557a28ee2e349
- 통과선 (가)(나)(다)(라) 모두 예. 196/480회(capacity-exchange 120회 못 돌림: CES 서버 필요, 나머지 164회 예산 초과). B0 잘못 56/90, B1 잘못 65/106, 위험 구간 중앙값 21.75 s(15.74–29.62, n=192).

## G3 대조군 독립 적격 확인 (devnet): 정상 5/5, 대기 중 재시작(afterSend SIGKILL) 5/5. 기록 /home/user/krkrk-g3e/ELIGIBILITY.md

## 조사 앱 장면 (H13·H14, "나은 칸"에 안 셈, lab 재현·측정 전 고정 2026-12-21)
- d512acb9d4d17cb1eeaea12d1c4c753db7cc50da68f8f5d1b220109a819a20ba  docs/gate3/BENCH-SURVEYED.md

## 판 고정 (2026-12-21 23:47 UTC)
- @proof-kit/call-guard 0.1.1-rc2 tgz 1cbcee7ef4cefb204bc20f474e0a3a5916a4a74769ecb8b6309292b1a20dd182 (사본 /mnt/project-files/call-guard-gate3-seals/pin/)
- 고정 직전 시험: npm test·test:lab·test:portable·test:browser·test:vault-browser(V2 대조군 흔들림 1회, 다시 돌려 통과)·test:ui-react·pack smoke 모두 exit 0, 변이 12/12·88/88
- 이 뒤 코어(src·vault·portable) 변경은 판을 새로 고정하기 전에는 측정에 쓰지 않아요

## G2d 새 저장소 후보 90곳 (다른 스레드가 뽑음, 행이 나오기 전에 적음, 2026-12-22)
- 2-new-repos.md a7b37cf727bd56c5ba3c400510c7963a4c22e999cf7c5563d36cc69ac97f8fba (지금 판, 요청문만 줄임)
- 2-new-repos.md 1판 8fca064370db24c63d2c25681c3a9e6d50c1f6c7417395480f67c9a14be5ae92 (후보·커밋·자격은 같음)

## 인수 시험 1차 (판 고정 아님, 2026-12-22)
- 시험한 tgz 84fc1f544ac3300d2083b1a0528dbfb6511ed4da52a5f61ab44fbcb8eeeac89d, 결과: 통과 못 함([ACCEPTANCE-RC3.md](ACCEPTANCE-RC3.md)). rc3는 아직 고정하지 않았어요.

## 인수 시험 2회차 (판 고정 아님, 2026-12-22~23)
- 시험한 tgz 4cafd4c400f0f137ce5a1c1b532a84aa4e51acdc28e6d600d16dbc23493f488a (`70ac09b`에서 묶음), 결과: 표 전체는 통과 못 함([ACCEPTANCE-RC3-R2.md](ACCEPTANCE-RC3-R2.md)). rc3는 아직 고정하지 않았어요.

## T1 480회 채움 (call-guard 없음, 2026-12-22, 원자료는 저장소 밖 /mnt/project-files/call-guard-gate3-seals/t1-fill/)
- 74880ae0c31fbd37b22feffaa38111c4cf113af78940bcea2138649672191b1c  apps/runs.jsonl
- db5576d615973707a15c85792efdf21ea27244790186d85a59c09997363c73e9  capacity/runs.jsonl
- fc60c079d8b22ad1923944a964d4ea92368b5105fecbad52823e9c0c12076fc1  RESULT.md
- 664bbbbc2c769110795b5f8345c25a44e8deda020f65ca0fa0169075a1601fb5  SHA256SUMS
- 새 284회(장치를 다시 만듦): B0 잘못 70/150, B1 59/134. 위 196회와 합친 480회: B0 126/240, B1 124/240. 통과선 (가) 4/4 앱, (나) 25/40, (다) 54/80 모두 예. (라)는 앞 판정 그대로(다시 보지 않음).
