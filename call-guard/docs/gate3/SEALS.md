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

## 판 고정 0.1.1-rc3 (2026-12-24 19:09 UTC, T3 두 번째 측정용)
- @proof-kit/call-guard 0.1.1-rc3 tgz edce81545c1eb09cba400767e295f320ab5c2062e7d6a8179f827156a219882f (커밋 `2d5b93f`에서 묶음, 두 번 묶어 같은 해시, 사본 /mnt/project-files/call-guard-gate3-seals/pin/)
- 고정 직전: 독립 인수 판정 `ccf42d2` 조건부(고친 뒤 인수), 그 뒤 고침과 전체 시험은 [EVIDENCE](../EVIDENCE.md) "시험 결과"와 [CHANGES](../CHANGES.md) 맨 위. 제품 코드의 마지막 커밋은 `3b3a13b`. 이 판을 만든 뒤 T3의 어떤 비교도 아직 돌리지 않았어요(하네스 점검 `test/lab/t3.unit.ts` 26개만).
- call-guard/lab git 트리 099460c22c1dd9f24b8120d552ab0783f8611bce
- counter 앱 dist 3fb1c069b658c55e38ddef2f10adefd237d7dd70d1064f75475ae9d632331ce7 (파일별 해시의 해시. 사본 t3-counter-dist.tgz e5586d94b7c5da23d9a58860aba8c81e8f0eac40fc0bb4da29a937179ee3417d)
- f4d70b56560a6f7472e313f5ff095974a68ffa7558e794289d3309a5f3a52ffa  docs/START.md
- 5af92338c09cf2f283ec93093132abaed9dc7ea14471133d51baeb005fa02ed1  docs/gate3/T3-SCOPE.json
- c0f8ed1efbc6a8657f8f6e088ad5fac22d15633cdbef30eedda8c283d48ecf04  docs/gate3/T2B-ELIGIBILITY.json
- 68031c76e5d9597e50848a0b05ca48eb21943ed5fe8a091a16aa07e053d92928  docs/gate3/T3-PLAN-R2.md
- 54607b99223e7ca1d291e96045348e856d4a88a32c2b8e0ab0d012119b3fe25e  docs/gate3/T3-INTEGRATOR-TASK.md
- 37b77df5e6a2fdca8bbd1b19ecd5783e5f6f314a65b132ec63b16f54fe9706c4  lab/t3/analyze.ts
- d7aa3c09e5a0798f9e6417d051b0e5843ef9b1d2068f0c799e52afdbe8c43dec  lab/t3/devnet-plan.ts
- 43e9c41558c18ae1f6bd255088fdcca1d0e9f5a2365f7009dad49268920f9725  lab/t3/sources.ts
- 4bff57744cd599f3c39cad929f79882ff0e9b668b37a8d7cba44f03d3d3efa6d  lab/t3/devnet.ts
- 99f804fbb13c403a4cdd3960821996672a0e49f0fb7ae42341d6ba1a944e493a  lab/t3/devnet-cell.ts
- d8a91c0d4ad97ff9f1aca109c063b8918ee0055ef171e8030fd60625cad268d8  lab/t3/device-clock.ts
- 3fabb78189fb8e1c26607867198479fad2763be4fa1e9a5cdea67921a437a859  lab/t3/eligibility.ts
- d07c049b76a883456698ec2e24678a19f3b4916142bec7ae4204146aebe79bf5  lab/subjects/t3/index.ts
- e9906ee553427d14eb8772390e1f8961271b36bd6d5cf7dd0fb902e4271cca16  lab/subjects/t3/cg-start.ts
- 91ed1c1838f8f3caef2c358ebf2bab4a33616e4562df6597f94f41ca117c1712  lab/subjects/t3/diy.ts
- 9ef61be90d2eec542f2a53f5688229543827b0b5ff86684d7b0833ec7f232019  lab/subjects/t3/obr.ts
- f0554d1e3b272ff3a4c31a6270b2e338369bf69696c737f7b8d0bf4327e22ab2  lab/judge/check.ts
- `cg-start.ts`는 고정 전에 START.md 29줄에 다시 맞췄어요("확인" 누름 포함). 백업·H13·넓힌 칸은 미통과를 보고 고친 칸이에요.
- 이 뒤 코어(src·start·vault·portable) 변경은 판을 새로 고정하기 전에는 측정에 쓰지 않아요.

## rc3 고정 뒤 문서만 바뀐 것 (2026-12-24)

- 고정한 꾸러미(tgz sha256 `edce8154…`)와 재는 대상은 그대로예요. T3 가짜 체인은 이 tgz로 돌고 있고 다시 시작하지 않아요.
- 고정한 판을 인수 확인하다가 `docs/TOOLS.md`·`docs/TOOLS.en.md`의 Node 백업 **예시 코드**에서 결함 둘이 나와 예시만 고쳤어요. 둘 다 복구가 쓰는 도중에 끊긴 기기에서만 생겨요: 다른 시도가 "안 끝났다"는 알림을 지우던 것, 반만 복구된 기기에 붙어 새 관리 키가 생기던 것.
- `src`·`vault`·`portable`·`start`는 한 글자도 안 바뀌었어요. 예시는 `test/accept.unit.ts`가 문서에서 꺼내 그대로 돌려요. 이 문서를 담아 다시 묶으면 tgz 해시는 달라지고 코드는 같아요.

## 판 고정 0.1.1-rc4 (2026-12-24 23:44 UTC, T3 세 번째 측정용)

- @proof-kit/call-guard 0.1.1-rc4 tgz ba05337d049d24a5a989fc847f5841ad138ca7f8d0e39f7203a1a5c8f4be392e (커밋 `12e3bd2`에서 묶음, 두 번 묶어 같은 해시, 사본 /mnt/project-files/call-guard-gate3-seals/pin/)
- 고정 직전: Fable 검토 한 번(꼭 고칠 것 1, 권고 4 모두 고침)과 전체 시험 한 번([EVIDENCE](../EVIDENCE.md) "시험 결과"). 제품 코드의 마지막 커밋은 `849bdd2`. 이 판으로는 T3의 어떤 비교도 아직 돌리지 않았어요.
- **rc3의 미통과를 본 뒤에 바뀐 것:** 제품은 I150·I151. 시험 장치는 `lab/engine`의 가짜 체인·가짜 SDK·장면("일부만 반영"일 때 실패한 구간을 실제 인덱서처럼 알려 줌)과 `lab/t3/devnet.ts`(같은 까닭으로 `fallibleIn`을 넘김). 모든 구현이 같은 답을 받아요. 합격선·범위·검사기·분석기·비교 대상은 그대로예요.
- `S3.wallet-reject.backup-import`와 `T-fail-fallible`은 **미통과를 보고 고친 칸**이라 넘어도 새 증거로 말하지 않아요.
- 재기 전에 적음: `BS4`는 못 고치는 칸이라 줄 (라)는 이번에도 못 넘을 거예요([까닭](T3-RESULT-R2-LAB.md)). 합격선은 바꾸지 않아요.
- call-guard/lab git 트리 a17b3a2bd2b35931aa63d1d01e005e98777e7e89
- counter 앱 dist는 rc3 때와 같음(3fb1c069…)
- d58306e4e61c9fc9f1d798888aaeab22f9a25f6a411bd3913bac88d228d58453  docs/START.md (바뀜)
- 5af92338c09cf2f283ec93093132abaed9dc7ea14471133d51baeb005fa02ed1  docs/gate3/T3-SCOPE.json (rc3 때와 같음)
- c0f8ed1efbc6a8657f8f6e088ad5fac22d15633cdbef30eedda8c283d48ecf04  docs/gate3/T2B-ELIGIBILITY.json (rc3 때와 같음)
- 68031c76e5d9597e50848a0b05ca48eb21943ed5fe8a091a16aa07e053d92928  docs/gate3/T3-PLAN-R2.md (rc3 때와 같음)
- 54607b99223e7ca1d291e96045348e856d4a88a32c2b8e0ab0d012119b3fe25e  docs/gate3/T3-INTEGRATOR-TASK.md (rc3 때와 같음)
- 37b77df5e6a2fdca8bbd1b19ecd5783e5f6f314a65b132ec63b16f54fe9706c4  lab/t3/analyze.ts (rc3 때와 같음)
- d7aa3c09e5a0798f9e6417d051b0e5843ef9b1d2068f0c799e52afdbe8c43dec  lab/t3/devnet-plan.ts (rc3 때와 같음)
- 43e9c41558c18ae1f6bd255088fdcca1d0e9f5a2365f7009dad49268920f9725  lab/t3/sources.ts (rc3 때와 같음)
- 747da5f41c429ae503acb4c774de4fd1e3c4484c18e79ba918633c76932e3662  lab/t3/devnet.ts (바뀜)
- 99f804fbb13c403a4cdd3960821996672a0e49f0fb7ae42341d6ba1a944e493a  lab/t3/devnet-cell.ts (rc3 때와 같음)
- d8a91c0d4ad97ff9f1aca109c063b8918ee0055ef171e8030fd60625cad268d8  lab/t3/device-clock.ts (rc3 때와 같음)
- 3fabb78189fb8e1c26607867198479fad2763be4fa1e9a5cdea67921a437a859  lab/t3/eligibility.ts (rc3 때와 같음)
- d07c049b76a883456698ec2e24678a19f3b4916142bec7ae4204146aebe79bf5  lab/subjects/t3/index.ts (rc3 때와 같음)
- e9906ee553427d14eb8772390e1f8961271b36bd6d5cf7dd0fb902e4271cca16  lab/subjects/t3/cg-start.ts (rc3 때와 같음)
- 91ed1c1838f8f3caef2c358ebf2bab4a33616e4562df6597f94f41ca117c1712  lab/subjects/t3/diy.ts (rc3 때와 같음)
- 9ef61be90d2eec542f2a53f5688229543827b0b5ff86684d7b0833ec7f232019  lab/subjects/t3/obr.ts (rc3 때와 같음)
- f0554d1e3b272ff3a4c31a6270b2e338369bf69696c737f7b8d0bf4327e22ab2  lab/judge/check.ts (rc3 때와 같음)
- 이 뒤 코어(src·start·vault·portable) 변경은 판을 새로 고정하기 전에는 측정에 쓰지 않아요.

## 판 고정 0.1.1-rc5 (2026-12-25 03:34 UTC, T3 네 번째 측정용)

- @proof-kit/call-guard 0.1.1-rc5 tgz 5b3c868cab3ac3b64edee50b319f18c1d01779f457c88406e9909672f46a30e1 (커밋 `3b95388`에서 묶음, 두 번 묶어 같은 해시, 사본 /mnt/project-files/call-guard-gate3-seals/pin/)
- 고정 직전: Fable 검토 두 번(꼭 고칠 것 2 고침, 재확인 '내도 됨')과 전체 시험 한 번([EVIDENCE](../EVIDENCE.md) "시험 결과"). 이 판의 꾸러미로는 T3의 어떤 비교도 아직 돌리지 않았어요.
- **rc4의 결과를 본 뒤에 바뀐 것:** 제품은 I152(기기를 옮긴 뒤 같은 요청을 다시 누르면 이어서 보냄). 시험 장치는 `lab/subjects/t3/cg-start.ts`의 답 옮기기 하나(제품이 '다시 눌러도 돼요'라고 답한 열린 요청을 '대기'가 아니라 `press-again`으로 전함). 비교 대상·장면·검사기·합격선은 그대로예요. 까닭: [T3-RESULT-R3-LAB.md](T3-RESULT-R3-LAB.md) '뒤에 알게 된 것'.
- 가짜 체인은 call-guard 쪽만 다시 재요. 비교 대상은 코드와 장면이 그대로라 rc4 때 잰 기록을 그대로 써요.
- `S3.wallet-reject.*`, `S3.offline.backup-import`, `T-fail-fallible`은 **앞 결과를 보고 고친 칸**이라 좋아져도 새 증거로 말하지 않아요.
- 재기 전에 적음: `BS4`는 못 고치는 칸이라 줄 (라)는 이번에도 못 넘을 거예요([까닭](T3-RESULT-R2-LAB.md)). 합격선은 바꾸지 않아요.
- call-guard/lab git 트리 cf31959fe82e6219f9b2cd032c39f6e638b8f932
- counter 앱 dist는 rc3 때와 같음(3fb1c069…)
- d58306e4e61c9fc9f1d798888aaeab22f9a25f6a411bd3913bac88d228d58453  docs/START.md (앞 판과 같음)
- 5af92338c09cf2f283ec93093132abaed9dc7ea14471133d51baeb005fa02ed1  docs/gate3/T3-SCOPE.json (앞 판과 같음)
- c0f8ed1efbc6a8657f8f6e088ad5fac22d15633cdbef30eedda8c283d48ecf04  docs/gate3/T2B-ELIGIBILITY.json (앞 판과 같음)
- 68031c76e5d9597e50848a0b05ca48eb21943ed5fe8a091a16aa07e053d92928  docs/gate3/T3-PLAN-R2.md (앞 판과 같음)
- 54607b99223e7ca1d291e96045348e856d4a88a32c2b8e0ab0d012119b3fe25e  docs/gate3/T3-INTEGRATOR-TASK.md (앞 판과 같음)
- 37b77df5e6a2fdca8bbd1b19ecd5783e5f6f314a65b132ec63b16f54fe9706c4  lab/t3/analyze.ts (앞 판과 같음)
- d7aa3c09e5a0798f9e6417d051b0e5843ef9b1d2068f0c799e52afdbe8c43dec  lab/t3/devnet-plan.ts (앞 판과 같음)
- 43e9c41558c18ae1f6bd255088fdcca1d0e9f5a2365f7009dad49268920f9725  lab/t3/sources.ts (앞 판과 같음)
- 747da5f41c429ae503acb4c774de4fd1e3c4484c18e79ba918633c76932e3662  lab/t3/devnet.ts (앞 판과 같음)
- 99f804fbb13c403a4cdd3960821996672a0e49f0fb7ae42341d6ba1a944e493a  lab/t3/devnet-cell.ts (앞 판과 같음)
- d8a91c0d4ad97ff9f1aca109c063b8918ee0055ef171e8030fd60625cad268d8  lab/t3/device-clock.ts (앞 판과 같음)
- 3fabb78189fb8e1c26607867198479fad2763be4fa1e9a5cdea67921a437a859  lab/t3/eligibility.ts (앞 판과 같음)
- d07c049b76a883456698ec2e24678a19f3b4916142bec7ae4204146aebe79bf5  lab/subjects/t3/index.ts (앞 판과 같음)
- fdaf67e81a1d33ffbdb499c487a895cca64531741e52e909bbf5966e3fad705d  lab/subjects/t3/cg-start.ts (바뀜)
- 91ed1c1838f8f3caef2c358ebf2bab4a33616e4562df6597f94f41ca117c1712  lab/subjects/t3/diy.ts (앞 판과 같음)
- 9ef61be90d2eec542f2a53f5688229543827b0b5ff86684d7b0833ec7f232019  lab/subjects/t3/obr.ts (앞 판과 같음)
- f0554d1e3b272ff3a4c31a6270b2e338369bf69696c737f7b8d0bf4327e22ab2  lab/judge/check.ts (앞 판과 같음)
- 이 뒤 코어(src·start·vault·portable) 변경은 판을 새로 고정하기 전에는 측정에 쓰지 않아요.

## 판 고정 0.2.0 후보 A (2026-12-30 19:08 UTC, 큰 측정과 E1용)

- @proof-kit/call-guard 0.2.0 tgz 6f6996899c1d4f76a7aec184c006da7ddcb37c7a33a67c5f4caf182f01748f9a (커밋 `6de9fef65996733615f731d5324b42575d867665`에서 묶음, 세 번 묶어 같은 해시, 사본 /mnt/project-files/call-guard-gate3-seals/pin/). 제품 코드가 마지막으로 바뀐 커밋은 `f0370b8`이에요.
- 고정 직전 검사: 전체 시험 196개를 `f0370b8`에서 한 번(빨강 7개는 모두 시험 쪽이라 시험을 고치고 그것만 다시 돌림), 상황표 65,975칸을 한 번씩(빨강 0, 고장이 안 닿은 칸 5,815).
- **앞 결과를 본 뒤에 바뀐 것:** 0.1.1-rc5의 T3 불합격 뒤에 기능과 기준을 다시 정했고(기준 7판), 0.2.0 후보를 새 검토자들이 볼 때마다 나온 것을 고쳤어요(docs/fixes/). E1의 앱 넷은 그 사이 끼워 본 결과를 보고 다시 끼웠어요. 무엇을 왜 다시 끼웠는지는 E1-PLAN에 있어요.
- **느슨해진 줄:** 16번에서 고정을 막는 것은 잃음, 두 번 보내기, 기본 흐름의 막다른 길이에요. 검토 결과 셋(19, 17, 13건)을 본 뒤에 사용자가 정했어요.
- 새 검토자의 눈에 막는 것이 나오면 이 후보는 버리고, 고친 커밋으로 후보 B를 새로 고정해요. 그때 E1도 다시 봉인해요.
- cee339078a2e0d955762d1d06df02fe7ed329e00ceb6408616345e7ed5c65623  docs/gate3/E1-PLAN.md
- 315489e9ce4d5f6f4235b41ea739ebe4461318d9651467a68bdbd6d05a069793  docs/COMPLETION-CRITERIA-V7.md
- 3de297afcf50a975578a4b5ebbb8ef229d64bfa03a9973a710ca03225f375517  docs/status/MEASURE.md
- ac46dd73544df5f197b9f35d2e307ac3ec59cd6354b91893bb4758b128c6f750  E1의 SEAL.sha256
- 이 뒤 제품 코드 변경은 판을 새로 고정하기 전에는 측정에 쓰지 않아요.

## 후보 A를 버리고 후보 B를 고정함 (2026-12-31 03:10 UTC)

- **후보 A를 버린 까닭:** 후보 A로 무작위 이야기 16,000개와 새 검토자 넷(깨뜨리기 둘, 코드 읽기 둘)을 돌렸어요. 잃음과 두 번 보내기가 드문 조건에서 6가지, Node 기본 흐름의 막힘이 2가지 나왔어요. 심은 결함 6개는 넷 가운데 아무도 못 찾았어요. 그래서 후보 A의 둘러보기는 두 번 다 "0건"이 아니고, 눈으로도 무효예요.
- 그 뒤 Fable 일곱이 코드를 나눠 읽었어요. 무거운 것 3가지가 더 나와 고쳤고, 마지막 셋은 0건이었어요(읽지 않은 파일이 있다고 적었어요).
- 고친 것의 기록: docs/fixes/ b1–b4, c1–c5, d1b, d2, d3, e1–e3, f1b, g1b, g2b.
- @proof-kit/call-guard 0.2.0 tgz 1c6fdcc174739a1eb13afe28889f6489263fd248e2919824947c470b58bad417 (커밋 `1c2eee353b2e4375cbed5fe51017976f498d2218`에서 묶음, 사본 pin/B/).
- 후보 A로 세는 측정은 하나도 하지 않았어요. E1의 봉인도 버렸고, 후보 B가 검토를 통과하면 다시 봉인해요.
- 이 뒤 제품 코드 변경은 판을 새로 고정하기 전에는 측정에 쓰지 않아요.

## 후보 B를 버리고 후보 C를 고정함 (2026-12-31 06:48 UTC)

- **후보 B를 버린 까닭:** 전체 시험 203단계 가운데 2개 실패, 무작위 이야기 약 14,000개에서 빨강 13개(그 가운데 두 번 들어감 2개, 백업에 상태가 빠질 수 있던 것 1개), 코드 읽기에서 Node의 기본 흐름 막힘 1개가 나왔어요. 후보 B로는 새 검토자 셋의 둘러보기를 하지 않았어요.
- 고친 것의 기록: docs/fixes/ h1, h2, h3, i1b, i2b, i3b, j1b.
- @proof-kit/call-guard 0.2.0 tgz d65a50e9e083b48cd27fd6ae1cab2747726602459851048683c813c05596f661 (커밋 `71edf8ba8ccea39faa5b9f1b15bb9d172251318a`에서 묶음, 사본 pin/C/).
- **이번이 마지막 고정이에요.** 여기서 잃음이나 두 번 보내기가 또 나오면 다시 고정하지 않고, 어느 기능을 뺄지 목록을 사용자에게 올려요. 드문 문장 문제는 적어 두고 다시 고정하지 않아요.
- **순서를 바꿨어요:** 실증(E1)을 검토보다 먼저 돌려요. sotto의 30일 기간이 2027-01-02 09:00 KST에 바뀌기 때문이에요. 검토에서 무거운 것이 나오면 그 사실을 E1 결과 옆에 함께 적고, E1을 다시 재지 않아요.


## 판 고정 0.2.1 (2027-01-01 21:51 KST)

- @proof-kit/call-guard 0.2.1 tgz 2f94b20a172a981cf8717ee1da6c8b0fcf4fda606237b497a8719c65bd1c1207 (커밋 `e3c41cb7454488fbcaa0658403612dc1f1de6bde`에서 묶음, 두 번 묶어 같은 해시, 사본 pin/0.2.1/). 제품 코드가 마지막으로 바뀐 커밋은 `5a91fbf`예요.
- 고정 직전 검사: 전체 시험 209단계 모두 통과(`5a91fbf`), 망가뜨린 코드 1,617개 중 45개 못 잡음(docs/next-version/SURVIVED.md). 새 검토자는 부르지 않았어요.
- 측정은 한 번만 해요. E1의 봉인은 E1-PLAN에 있어요. 사본 e1-0.2.1/.
- 249059e280f32eddeed075c75e5cae379a8bac18be1512fd9144d367c3b7de82  docs/gate3/E1-PLAN.md
