# 근거: 무엇을 재서 무엇이 나왔나

> English: [EVIDENCE.en.md](EVIDENCE.en.md) · 처음이면 [README](../README.md)부터

우리에게 불리한 결과도 그대로 적어요. "한계 n"은 [LIMITS.md](LIMITS.md)의 번호예요. 코드 글꼴 경로(`test/`, `docs/gate3/`, `lab/`)는 저장소에 있고 꾸러미에는 없어요. 앞선 판의 자세한 표는 그 판의 [CHANGES](CHANGES.md)와 `test/logs/`에 있어요.

## 마지막으로 잰 판 (0.2.1)

**최종 결과의 자리:** [docs/status/RESULTS.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/status/RESULTS.md). 판을 고정한 뒤 재는 완료 기준의 결과를 `node test/measure/results.ts`가 기록에서 옮겨 적어요. 손으로 고치지 않아요. "아직 안 쟀어요"라고 적힌 줄은 아직 모르는 것이에요.

고정한 0.2.1(커밋 e3c41cb)에서 나온 것이에요. 지금 코드(0.2.2)는 그 뒤에 결함을 고친 것이고 다시 안 쟀어요. 기준마다의 점수는 [점수표](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/status/SCORE-0.2.1.md)에 있어요.

| 무엇 | 결과 | 기록 |
|---|---|---|
| 실제 앱 네 개에 끼우고 일부러 끊음, 로컬 devnet | 0.2.1: 240회 중 틀림 **0회**, 그대로 쓴 60회는 36회 틀림(잃음 26, 두 번 30). 기준 0을 채웠어요. 0.2.0은 240회 중 1회가 두 번 들어가 미통과였고, 그것을 고친 뒤 같은 계획으로 다시 쟀어요. 그래서 처음 재는 것보다 약한 증거예요 | `docs/gate3/E1-RESULT.md` |
| 실제 Lace 2.5.3, 끊고 다시 여는 여덟 장면, 로컬 devnet | 40회에서 잃음, 두 번 들어감, 말 없이 멈춤, 틀린 거절 모두 0 | `test/logs/measure/06-lace.txt` |
| 실제 Lace, 두 탭에서 겹쳐 누름 | **미통과.** 한쪽이 답을 못 받고 약 12분 기다려요. 잃음과 두 번 들어감은 0(한계 42) | `test/logs/measure/05-feature-wallet-window.txt` |
| 첫 백업이 더하는 시간 (Chromium, 증명은 뺌) | 가운뎃값 327 ms, 95% 450 ms(150 ms 걸리는 저장소). CPU를 네 배 늦추면 627 ms, 825 ms | `test/logs/measure/02-added-time.txt`, `test/logs/measure/02-slow-cpu.txt` |
| 상황표 66,055칸, 가짜 체인 | 빨강 9칸(한계 46, 48). 잃음 0, 모르게 두 번 0. **미통과** | `docs/status/records/16.json` |
| 무작위 이야기 30,000개와 Node 1,200개, 가짜 체인 (0.2.0) | 빨강 4개: 진짜 결함 1(한계 40), 알던 한계 1, 시험 쪽 잘못 2. **미통과** | `test/logs/measure/16-random.txt` |

아래는 고정하기 전 0.2.0의 개발판에서 나온 것이에요.

| 무엇 | 결과 | 기록 |
|---|---|---|
| 실제 Lace 2.5.3, 로컬 devnet | 요청 10번 모두 저장, 체인 = 기기. 지갑에 넘긴 뒤 저장까지 가운뎃값 19.0초, Lace가 답한 뒤 저장까지 1.1초 | `test/logs/lace-last-2026-12-28.txt` |
| 승인한 뒤 Lace가 증명하는 동안 창이 닫힘 | 9번 모두 들어가고 저장됨. 승인 뒤에는 거절 단추가 듣지 않았어요 | `test/logs/lace-last-2026-12-28.txt` |
| 전원이 꺼짐, Node (흉내 낸 디스크) | 40번씩 두 번 끊어서 모두 틀림 0. fsync를 뺀 대조는 8번씩 끊어 3번과 1번 틀림 | `test/logs/powercut-node.txt` |
| 전원이 꺼짐, Chromium (흉내 낸 디스크) | 사본이 있으면 10번 모두 남음, 없으면 10번 모두 옛 상태 | `test/logs/powercut.txt` |
| Firefox 162, WebKitGTK 2.52.6 | Firefox 장면 16개, WebKitGTK 장면 14개 통과. Safari는 아니에요 | `test/logs/firefox-journal.txt`, `test/logs/webkit-journal.txt` |
| 같은 DUST를 쓴 거래 둘 (로컬 devnet) | 노드가 둘 다 받았지만 3번 모두 하나만 블록에 들어감 | `test/logs/same-dust-devnet.txt` |
| 백업이 더하는 시간 (Chromium, 증명은 뺌) | 앱의 저장소 84 ms, 파일 97 ms(가운뎃값). CPU를 네 배 늦추면 338 ms, 434 ms | `test/logs/backup-first-browser-time.txt` |

## 시작 길의 근거

**노리는 것은 "직접 짜지 않고, 잘 짠 직접 구현과 같은 만큼 지킨다"예요. 아직 이렇게 말할 수 없어요.** 이것을 재는 시험이 T3이고, 0.2.1까지 모든 판이 **불합격**이에요. "직접 짠 것보다 더 지킨다"는 주장하지 않아요.

| 판 | 결과 | 기록 |
|---|---|---|
| 0.1.1-rc2 | 대조군보다 나은 칸 0(합격선 3). **불합격** | `docs/gate3/T3-RESULT.md` |
| 0.1.1-rc3, 가짜 체인 | 칸 셋이 걸림. **불합격** | `docs/gate3/T3-RESULT-R2-LAB.md` |
| 0.1.1-rc4, rc5, 가짜 체인 | 한 칸이 걸림: 백업 없는 새 기기에서 사람을 부름. **불합격** | `docs/gate3/T3-RESULT-R3-LAB.md`, `docs/gate3/T3-RESULT-R4-LAB.md` |
| 0.1.1-rc5, 로컬 devnet | 잃거나 두 번 보낸 것은 양쪽 다 0. 다음 호출이 6초 넘게 늦은 칸 둘. **불합격** | `docs/gate3/T3-RESULT-R2.md` |
| 0.2.0, 가짜 체인과 로컬 devnet | 네 줄 넘음(시간 줄 포함). 백업 없는 새 기기에서 사람을 부르는 한 칸은 그대로. devnet에서 잃거나 두 번 보낸 것은 양쪽 다 0/105. **원래 줄 미통과** | `docs/gate3/T3-RESULT-0.2.0.md` |
| **0.2.1**, 가짜 체인과 로컬 devnet | 세 줄 넘음. 같은 한 칸과, 다음 호출이 6초 넘게 늦은 칸 하나가 걸림. devnet에서 잃거나 두 번 보낸 것은 양쪽 다 0/105. **미통과** | `docs/gate3/T3-RESULT-0.2.1.md` |

느렸던 까닭과 고친 뒤 다시 잰 시간은 [INVARIANTS](INVARIANTS.md) I160과 I170에 있어요.

## 앞선 판의 결과

지금 판의 숫자가 아니에요. 같은 것을 지금 판으로 잰 결과는 위의 자리에 들어가요.

| 무엇 (판) | 결과 | 기록 |
|---|---|---|
| 일부러 끊으면 문제가 생기나 (call-guard 없음) | 공개 앱 네 개를 로컬 devnet에서 일부러 끊음. 앱 그대로 126/240, 진행 표시를 더해도 124/240이 잘못됨(상태를 잃거나 두 번 들어감) | `docs/gate3/SEALS.md` |
| 공개 시험망 Preview (0.1.0 이전) | 일반 SDK는 끊긴 12번을 모두 잃음, call-guard는 13번을 모두 복구 | `test/logs/preview-RESULT.md` |
| 공개 시험망 Preview (0.1.0-rc4) | 끊긴 12번 중 저장 10, 버림 2(거래가 안 들어감), 잘못 저장 0 | `test/logs/v010/RESULT-rc4.md` |
| 다른 기기에서 동시에 누름, `once()` (0.1.1) | 있으면 둘 중 한 건만(비공개 상태가 있는 계약 3회, 없는 계약 3회 모두), 없으면 3회 모두 두 건. 시험용 지갑 하나를 함께 썼고, 만든 쪽이 돌렸어요 | `test/logs/devnet-once.txt` |
| 배포 도중 끊김 (0.1.1) | midnight-js 그대로면 3번 모두 계약의 서명 키가 기기에 없음, `cg.deploy`는 28번 모두 기대대로 | `test/logs/deploy-cut-devnet.txt`, `test/logs/deploy-guard-devnet.txt` |

일부러 끊은 비율이라 실제 사용자의 빈도가 아니에요. 사람이 실제로 상태를 잃은 기록은 아직 없어요.

## 직접 짠 일지와의 비교

비교는 앞선 판으로만 했고, "call-guard 없이는 못 지킨다"를 보이지 않아요.

- **Preview (0.0.2 계열, 칸마다 많아야 네 번):** 거래 번호를 보낸 **뒤에** 적은 직접 일지 둘은 지갑에 넘긴 뒤 끊긴 12번을 모두 잃었고, call-guard는 7번을 모두 복구했어요(`test/logs/3arm-RESULT.md`). 보내기 전에 적은 짧은 일지도 같은 칸을 모두 복구했어요. 갈린 것은 적는 때예요.
- **불리한 결과:** 평범한 과제만 받은 AI 개발자의 앱 여덟 개는 상태를 하나도 잃지 않았고, 둘이 한 번씩 두 번 들어갔어요(원자료는 저장소 밖. 합친 수만 `docs/gate3/CRITERIA-V5-PROPOSAL.md`에 있어요). 모두 midnight-js의 비공개 상태 저장소를 쓰지 않는 앱이라, 그것을 쓰는 앱에 대해서는 말해 주지 않아요.

### 격자 숫자 셋

규칙을 아는 강한 직접 일지 C(`lab/subjects/journal-c.ts`)와 견준 격자가 셋이고, 장면과 세는 법이 달라 숫자가 달라요. 모두 가짜 체인, 0.1.x예요.

| 격자 | C와 call-guard | 기록 |
|---|---|---|
| 격자 1 | 39칸 중 38칸 같음 | `test/logs/lab-grid-summary.txt` |
| 격자 3 (다음 호출과 사람 개입도 셈) | 64칸 중 23칸 다름. 그중 8칸은 C가 정상인데 call-guard가 사람을 기다림 | `test/logs/lab-grid3-summary.txt` |
| bench/1 | 146칸 모두 같음 | `test/logs/gate3-bench-fake-summary.txt` |

장면과 합격 문장을 call-guard의 명세로 썼으니, 이 격자의 통과 수는 자기 명세 적합이지 비교 우위가 아니에요.

## 주장하지 않는 것

- 직접 짠 구현보다 더 지킨다. T3에서 나은 칸이 없었어요. 같은 만큼 지킨다는 것도 지금까지 잰 판은 모두 불합격이에요.
- call-guard 없이는 잃는다. 잰 범위까지만 말해요: 거래 번호를 보낸 뒤에 적거나 아예 적지 않은 경우예요.
- 코드가 긴 만큼 가치가 있다. 훨씬 짧은 강한 C와 거의 모든 칸이 같았어요.
- "알 수 없음"이라는 답이 이득이다. 안전 쪽으로 기운 선택이고, 값은 사람이 한 번 나서는 것이에요.
- 규칙 목록이 빠짐없다. 증명은 없어요. 늦게 찾은 결함은 저장소의 `docs/LATE-DEFECTS.md`에 모두 적어요.

## 다시 돌리는 법

- 한 번에: `npm test`. 완료 기준마다: `node test/measure/all.ts`(저장소의 `docs/status/MEASURE.md`), 지금 상태는 `npm run done`.
- 로컬 devnet: `docker compose -f test/devnet/devnet.yml up -d`. 투표 DApp은 `COMPACTC=... test/fetch-voting.sh`로 받아 컴파일해요(라이선스가 없어 저장소에 넣지 않음).
- 실제 Lace와 devnet 한 벌: `node test/measure/lace.ts up`, 장면은 `test/lace/real/README.md`.
- 브라우저(가짜 체인): `npm run test:browser`, `npm run test:start-browser`. 두 프로세스: `npm run test:twoproc`. 망가뜨리기: `npm run test:mutants`.
