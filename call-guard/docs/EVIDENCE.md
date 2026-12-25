# 근거: 무엇을 재서 무엇이 나왔나

> English: [EVIDENCE.en.md](EVIDENCE.en.md) · 처음이면 [README](../README.md)부터

우리에게 불리한 결과도 그대로 적어요. "한계 n"은 [LIMITS.md](LIMITS.md)의 번호이고, `T1`, `T3`, `H13` 같은 이름은 [합격 기준 문서](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/COMPLETION-CRITERIA-V2.md)와 심사 장면의 번호예요.

## 풀려는 문제와 그 크기

호출이 도중에 끊기면 두 가지가 잘못될 수 있고, 둘을 같은 무게로 봐요. **상태를 잃는 것**(거래는 들어갔는데 기기에는 옛 비공개 상태가 남음)과, **같은 일이 모르게 두 번 들어가는 것**(결과를 못 들은 사람이 다시 눌러서)이에요. call-guard 없이 공개 앱 네 개를 일부러 끊은 시험에서 앱 그대로 돌린 240회 중 126회가 잘못됐고, 그중 102회에는 같은 일이 두 번 들어간 것이 있었어요(그중 25회는 상태는 잃지 않고 그것만 일어나는 앱에서 나왔어요). 다시 연 뒤 결과가 안 보이면 곧 다시 누르는 사람을 흉내 낸 시험이라, 실제 사용자의 빈도가 아니에요([시험 결과](#시험-결과)의 T1).

midnight-js `submitTx`는 거래가 블록에 들어간 걸 확인한 **뒤에야** 새 비공개 상태를 저장해요. 그 사이에 탭이 닫히거나 프로세스가 죽거나 연결이 끊기면, 거래는 체인에 들어갔는데 기기엔 옛 상태가 남아요. 그 뒤 같은 상태로 하는 호출은 계속 실패해요. 투표 DApp이라면 표가 사라져요(SDK 문서에도 "Private state updates are NOT stored"라고 적혀 있어요). 일반 SDK 대조 기록은 `test/logs/devnet-F5.txt`(로컬 devnet)와 `test/logs/lab-grid-summary.txt` 5절 (a)(가짜 체인, 넘긴 뒤 끊김 15/15칸 분실)예요. 공개된 앱 네 개를 call-guard 없이 로컬 devnet에서 일부러 끊었을 때도 240회 중 126회가 잘못됐어요(상태를 잃거나 같은 일이 두 번 올라감, [시험 결과](#시험-결과)의 T1).

이 틈은 짧지 않아요. Preview에서 증명·잔액 맞추기가 끝나 거래를 지갑에 넘긴 뒤 저장까지 중앙값 약 21.5초가 걸렸어요(끊김 없는 5회, testkit 지갑). 대부분은 지갑 제출 호출이 돌아오기를 기다린 시간이고, 제출이 돌아온 뒤 저장까지는 약 0.4초였어요. 노드가 거래를 받은 시각은 기록하지 않았어요. 사람이 그 사이에 탭을 닫을 수 있는 시간이에요(정의와 정정은 한계 4).

**실제로 겪은 기록:** 사람이 실제로 상태를 잃은 기록은 0건이에요(위 시험은 모두 일부러 끊은 것). 지갑이 답하지 않은 기록은 메인넷에 있어요: 운영자 한 곳의 서버에서 77회, 모두 체인에 안 들어갔어요(midnight-wallet#834). 상태를 잃은 증거는 아니에요.

midnight-js #807(Durable Transactions)이 이 문제를 다루고 있고, call-guard는 #807이 다루는 문제의 한 구현이에요. 공식 SDK가 이 기능을 흡수하면 그걸 쓰세요.

## 시작 길의 근거

**주장은 "직접 짜지 않고, 잘 짠 직접 구현과 같은 만큼 지킨다"예요. 아직 이렇게 말할 수 없어요.** 0.1.1-rc3로 가짜 체인에서 쟀을 때 **불합격**이었어요([결과](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT-R2-LAB.md)): 165칸 중 세 칸이 걸렸어요. 둘은 rc4에서 고쳤고, 하나(기기에만 있던 상태를 백업 없이 새 기기에서 찾는 경우)는 못 고쳐요. rc4는 이 꾸러미를 묶을 때 아직 안 쟀어요. "직접 짠 것보다 더 지킨다"는 주장하지 않아요. 0.1.1-rc2로 잰 T3(봉인 대조군보다 나은 칸이 있나)는 나은 칸 0으로 FAIL이었어요([docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)). 시작 길의 지금 근거는 가짜 체인 시험(`test/start.unit.ts` 33/33, `test/start.kill.ts` SIGKILL·새로고침 3장면 × 10회)과, 로컬 devnet에서 Node로 돌린 지갑 거절 장면 12회([docs/gate3/ACCEPT-R3A.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md) 1절), rc3 후보의 독립 합격 시험 2회차([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md))예요. 2회차에서 시작 길은 로컬 devnet의 끊김 5/5를 저장했고 lab 격자의 주장 범위 108칸에서 틀림이 0이었지만, 장면 H13(한계 27)이 10/10 틀리고 답 없는 제출에서 멈춰서 **표 전체는 통과하지 못했어요.** 답 없는 제출은 그 뒤 고쳤고 고친 쪽이 확인했어요(독립 회차 아님, 한계 12). 실제 Chromium·Lace에서는 아직 돌리지 않았어요.

## 시험 결과

기록 경로는 저장소 기준이에요(`test/`는 꾸러미에 없어요). 이 글의 `test/`·`docs/gate3/`·`docs/product/`·`lab/*.ts` 같은 코드 글꼴 경로는 저장소에서 찾아요. 꾸러미에 든 문서는 링크로 걸었어요. 저장소 CI(`.github/workflows/ci-call-guard.yml`)가 `npm test`, 망가뜨리기(이름 붙은 12개와 덤 전부 요구), 두 프로세스, Chromium 8종과 평문 검사, 꾸러미 설치 smoke를 돌려요. 아래 표의 기록은 손으로 돌린 결과예요. **0.1.1-rc2로 다시 돌린 것은 `npm test`, 꾸러미 smoke, T3이고, rc3 후보로 돌린 것은 아래 합격 시험 2회차 줄, 그 뒤 고침(R5)은 그다음 줄이에요.** 판이 따로 적히지 않은 줄은 0.1.0(=rc5) 이전 판의 기록이에요(lab 격자 비교와 T1은 빼고요).

| 시험 | 환경 | 결과 | 기록 |
|---|---|---|---|
| `npm test` | 가짜 SDK·체인, 판정·예외 경로·일지·불변 조건(속성·모델), vault·portable·flow·ui·audit·support·start·deploy·once·사본·자동 백업 시험 | **0.1.1-rc5 (`a431b5d`, 그 뒤로 제품 코드는 그대로): ok 756줄, not ok 0줄, exit 0.** 앞선 판: 0.1.1-rc4(`849bdd2`) ok 745줄(`test/logs/npm-test-rc4.txt`), 0.1.1-rc3(`3b3a13b`) ok 743줄(`test/logs/npm-test-rc3.txt`), `2086501` ok 691줄, 독립 인수 고침 ok 519줄(`test/logs/npm-test-r4.txt`), FIX12 ok 469줄(`test/logs/npm-test-fix12.txt`), 0.1.1-rc2 + 시작 길 ok 405줄(`test/logs/npm-test-begin.txt`), 0.1.1-rc1(`bd2afb7`) ok 216줄, 0.1.0-rc5 ok 139줄(`test/logs/npm-test-F5.txt`) | `test/logs/npm-test-rc5.txt` |
| 망가뜨리기 (`npm run test:mutants`) | 불변 조건 문서가 적은 망가뜨리기 12가지와 덤 탐침을 코드 사본에 하나씩 넣고 시험을 돌림 | CI가 이름 붙은 **12/12**와 덤 탐침 전부를 요구해요(개수는 `.github/workflows/ci-call-guard.yml`에 있고, 탐침을 더할 때마다 같이 올라가요). CI 로그는 저장소에 없어요. 저장소에 있는 마지막 로그는 0.1.0-rc5의 12/12, 덤 21/21이에요. 그 사이 커밋 기록: `934b23a` 덤 73/73, 0.1.1-rc1(`bd2afb7`) 덤 43/43(둘 다 로그 파일 없음) | `test/logs/mutants-F5.txt` |
| 망가뜨리기, 지금 판 (0.1.1-rc5, 2026-12-25) | 본체(저장소 CI), 새로 넣은 것, 백업 파일, 시작 길의 백업 | 이름 붙은 12/12, 덤 275/275, 새로 넣은 것 45/45·58/58·21/21, 시작 길 백업 62/62, 백업 파일 68개는 판을 고정할 때 아직 돌고 있었어요(제품이 아니라 시험을 보는 시험이에요. 끝난 결과는 기록 파일에 적어요). 엄격 내구성 사본 32개와 flow 33개는 그 코드가 안 바뀌어 rc3 기록을 써요(flow는 표에 줄 하나만 늘었어요) | `test/logs/mutants-rc5-summary.txt` |
| 망가뜨리기, 앞선 판 (0.1.1-rc4, 2026-12-24~25) | 본체(저장소 CI), 새로 넣은 것, 백업 파일, 시작 길의 백업 | 이름 붙은 12/12, 덤 270/270, 새로 넣은 것 45/45·58/58·21/21, 시작 길 백업 62/62, 백업 파일 67/67(첫 회 66: 하나는 코드가 바뀌어 더는 고장이 아니어서 자리를 고쳐 그 하나만 다시 돌렸어요). 엄격 내구성 사본 32개와 flow 33개는 그 코드가 안 바뀌어 rc3 기록을 써요 | `test/logs/mutants-rc4-summary.txt` |
| 망가뜨리기, 앞선 판 (0.1.1-rc3, 2026-12-24) | 본체, 새로 넣은 것(I60–I146), 백업 파일, 시작 길의 백업, flow | 이름 붙은 12/12, 덤 266/266, 새로 넣은 것 32/32·21/21·58/58·45/45, 백업 파일 61/61, 시작 길 백업 62/62, flow 33/33. **한 번에 다 잡힌 것은 아니에요:** 첫 회에 둘이 안 잡혔고(기본값이 바뀌어 더는 고장이 아닌 것 하나, 다른 보호가 먼저 막는 것 하나) 열둘은 코드가 바뀌어 망가뜨릴 자리를 못 찾았어요. 시험과 자리를 고쳐 그 열넷만 다시 돌렸고, 그 뒤 본체의 작은 고침(I110)에 닿는 17개와 45개도 다시 돌렸어요 | `test/logs/mutants-rc3-summary.txt` |
| 긴 무작위 시험 (0.1.1-rc5, 2026-12-25) | 불변 조건 모델 1만 회씩 세 번(모두 3만 회). "보내던 호출을 백업으로 다른 기기에 옮김"(I152)을 새로 넣음 | 통과. 옮긴 것 4,411번, 그 가운데 같은 요청을 다시 눌러 이어 보낸 것 469번 | `test/logs/invariants-30000-rc5.txt` |
| 긴 무작위 시험, 앞선 판 (0.1.1-rc4, 2026-12-24) | 불변 조건 모델 1만 회씩 세 번(모두 3만 회) | 통과. 처음에는 걸렸는데, 둘 다 제품이 아니라 시험 모형이 새 조건 I150을 덜 옮긴 것이었어요. 모형을 고치고 걸린 씨앗과 1만 회를 다시 돌렸어요 | `test/logs/invariants-30000-rc4.txt` |
| 긴 무작위 시험, 앞선 판 (0.1.1-rc3, 2026-12-24) | 불변 조건 모델 3만 회씩(비공개 상태 없는 호출 모델은 시간 제한에 걸려 2,500회), 배포 1,000회, vault 2,000회 | 통과. **3만 회 시험이 본체의 결함 둘을 찾아 고쳤어요:** 노드가 거절한 직후 아주 잠깐, 결과나 일지가 거절한 쪽을 지갑이라고 말함(I110). 잃거나 두 번 보내는 결함은 아니에요 | `test/logs/invariants-30000-rc3.txt` |
| 전원이 꺼짐 (`npm run test:powercut`) | 실제 Chromium, 디스크를 흉내 낸 루프 장치에서 막 저장한 뒤 전원을 끊음 | 사본을 두면 10회 모두 저장됐다고 말한 상태가 남아 있음, 사본이 없으면(공식 저장소와 같은 쓰기) 0/10(10회 모두 옛 상태로 돌아감). 실제 노트북의 전원을 끊은 시험이 아니에요 | `test/logs/powercut.txt` |
| 시작 길과 자동 백업, 실제 Chromium (`npm run test:start-browser`) | Chromium 1243, 가짜 체인·지갑. 자동 백업의 파일은 브라우저 안의 파일 시스템(OPFS)이고, **파일 고르는 창·허락 창·동기화 폴더는 안 돌렸어요** | 시작 길 8/8. 자동 백업: 새로 고침 뒤에도 켜져 있음, 저장소를 비운 브라우저가 파일과 코드로 6표 모두 복구, 남이 쓴 파일은 안 건드림. 누름부터 지갑에 넘기기까지 중앙값: rc5는 파일을 쓰면 863 ms, 안 쓰면 63 ms(다른 시험과 함께 돌림, `test/logs/start-browser-rc5.txt`), rc4는 파일을 쓰면 732 ms, 안 쓰면 71 ms(`test/logs/start-browser-rc4.txt`). rc3은 파일을 쓰면 782 ms(다른 시험과 함께 돌린 회차는 1,131 ms), 안 쓰면 51–56 ms(증명 시간은 뺌) | `test/logs/start-browser-rc3.txt` |
| 배포 도중 끊김 (I60–I65) | 로컬 devnet, 시험용 지갑 | midnight-js 6.0.0 그대로: 3/3에서 계약은 올라갔는데 서명 키·첫 상태·주소가 기기에 없음. `cg.deploy`: 끊는 때와 상황 여덟 가지(증명 중·넘기기 전후·저장 뒤·다른 기기로 복구·지갑 거절 등), 28회 모두 기대대로(올라간 계약 19개 모두 키와 상태가 기기에 있음) | `test/logs/deploy-cut-devnet.txt`, `test/logs/deploy-guard-devnet.txt` |
| 다른 기기에서 또 누름, `once()` (I70–I73) | 로컬 devnet, 시험용 지갑, 같은 비밀 값을 가진 기기 둘 | 동시에 누름: `once()`가 있으면 6/6에서 한 건만 들어감, 없으면 3/3에서 두 건. 빈 기기에서 다시 누름: 3/3에서 보내지 않고 "이미 됨". 같은 배포를 거래 둘로: 계약 하나씩 9/9, 서로 다른 배포(대조): 두 개씩 3/3 | `test/logs/devnet-once.txt`, `test/logs/devnet-deploy-same.txt` |
| 두 OS 프로세스, 같은 파일 일지 | 실제 프로세스 2개, 같은 일지 폴더·저장소, 가짜 체인. (1) 동시 `callTx` (2) 동시 `reconcile` (3) 한쪽 `callTx` 중 다른 쪽 `reconcile` | 3경우 × 씨앗 7개 모두 50/50(마지막 코드에서는 씨앗 1개, 나머지 6개는 앞선 판): 착지한 상태 덮어쓰기 0, 남의 새 일지 지움 0, 착지한 거래 버림 0 | `test/logs/twoproc-fixed.txt`, `test/logs/twoproc-fixed2.txt`, `test/logs/twoproc-F.txt`, `test/logs/twoproc-F2.txt`(0.1.0-rc2), `test/logs/twoproc-F3.txt`(0.1.0-rc3), `test/logs/twoproc-F4.txt`(0.1.0-rc4), `test/logs/twoproc-F5.txt`(0.1.0-rc5) |
| 실제 Chromium 종료 4종 + 두 탭 (`npm run test:browser`) | Chromium 1243, 가짜 체인 | **0.1.1-rc5: 16/16**(기록 `test/logs/browser-rc5.txt`), 0.1.1-rc4: 16/16, 0.1.1-rc3: 16/16. 앞선 판 8/8: 정상 닫기·새로고침·렌더러 크래시·브라우저 강제 종료 모두 `stored`, 두 탭 동시 호출은 하나만 통과, 다른 탭 호출 중 `reconcile`은 `busy`(R5부터는 블록을 기다리는 동안 `pending`), 한 프로필의 두 계정(`scope`)은 서로 `foreign`(7), 제출 뒤 새로고침과 `reconcile` 도중 새로고침 3번도 `stored`(8) | `test/logs/browser-B3-F5.txt` |
| 브라우저 일지 평문 (`npm run test:browser-plaintext`) | Chromium 1243, 표식 문자열을 담은 비공개 상태로 제출 단계까지 | IndexedDB·프로필 파일 전체에서 표식 0건(살아 있을 때, 강제 종료 뒤, 다시 연 뒤). 암호화를 끈 대조 실행은 찾힘 | `test/logs/browser-plaintext-F5.txt` |
| 실제 인덱서 전제 (읽기만) | Preview 인덱서와 로컬 devnet 인덱서, `indexerChain` | Preview 8/8, 로컬 devnet 8/8(둘 다 rc4·rc5 조회, 구간·호출 정보 P5 포함): 착지한 거래 찾음, 없는 번호는 명시적 `[]`, 연속 100회 높이·해시 어긋남 0, 제네시스 해시 읽힘, 둘 다 `SUCCESS` 거래에 `segments: null`. 두 망의 제네시스가 다름 | `test/logs/indexer-live-F5.txt`(Preview, rc5), `test/logs/indexer-live-devnet-F5.txt`(rc5), `test/logs/indexer-live-devnet.txt`. 앞선 기록 `test/logs/indexer-live.txt`(Preview 7/7, rc4 이전 조회), `test/logs/indexer-live-devnet-F4.txt` |
| 브라우저 + 실제 로컬 devnet | 페이지 안에서 midnight-js·ledger WASM·IndexedDB 일지, 남이 만든 투표 DApp | 11/11: 제출 직후 탭 크래시·브라우저 강제 종료 → 다시 열면 `stored`, 증명 전 끊김 → `dropped`, 끊김 없음 정상. 일반 SDK 대조는 표 분실. 최종 집계 찬3 반1 | `test/logs/browser-devnet-F.txt`(F, 61ff2ce). 앞선 기록 `test/logs/browser-devnet-B4.txt` |
| Node + 실제 로컬 devnet | 남이 만든 투표 DApp | 5/5: 일반 SDK 끊김은 표 분실, call-guard 제출 뒤 끊김·인덱서 연결 끊김은 `stored`, 보내기 전 끊김은 `dropped`, 끊김 없음 정상. 찬3 반1, 남은 일지 0 | `test/logs/devnet-F5.txt`(0.1.0-rc5). 앞선 기록 `test/logs/devnet-F4.txt`(rc4), `test/logs/devnet-F3.txt`(rc3), `test/logs/devnet-F2.txt`(rc2), `test/logs/devnet-F.txt`, `test/logs/devnet-0.1.0.txt` |
| Preview 공개망 끊김 | 자체 계약, testkit 지갑, 무작위 시점 끊김 | 일반 SDK 끊김 12/12 분실, call-guard 13/13 복구, 잘못 저장 0 (0.1.0 이전 판, 변경 기록 참고). 0.1.0-rc1(cd83ca5) 재시험: 15회 중 끊김 13회, stored 11·dropped 2(노드에 안 간 거래, TTL 120초 뒤 약 4~5분), 잘못 저장 0·착지한 거래 버림 0·덮어쓰기 0, 체인 사용 횟수와 기기 상태 15/15 일치. 인덱서 없이 먼저 복구 시도 13회는 모두 offline(일지·상태 그대로). rc4(97965a6) 재시험: 끊김 12회, stored 10·dropped 2, 잘못 저장·착지한 거래 버림·덮어쓰기·FailFallible 0, 15/15 일치(rc5는 decide·인덱서 조회가 rc4와 같음) | `test/logs/preview-RESULT.md`, `test/logs/v010/RESULT.md`, `test/logs/v010/RESULT-rc4.md` |
| 꾸러미 설치 smoke (`node test/pack/smoke.mjs`) | `npm pack` tgz를 새 폴더에 설치, `docs/TRY.en.md`의 "Try it without the SDK" 예시를 그대로 돌림 | 0.1.1-rc2(이 갈래): 끊김 → `stored`(votes 1) → 정상 호출(votes 2, `journal: 'removed'`), 진입점 9개(`./start` 포함) 가져오기, `audit`·`lab`·`doctor` 명령 | `test/logs/pack-smoke-begin.txt`, CI의 같은 작업 |
| 기존 DApp에 끼우는 변경 | `npm pack` 꾸러미를 투표 DApp(일반 SDK)에 설치, 실제 `git diff --stat`, 로컬 devnet 호출 | 소스 추가 15줄, 삭제 3줄(`package.json` +1). 끼운 뒤 호출 3회 모두 `SucceedEntirely`, 저장됨 | `test/logs/adopt-diff-F.txt`; 0.1.0-rc5 꾸러미로 다시 `test/logs/adopt-F5.txt`(앞선 `adopt-F4.txt`, `adopt-F3.txt`) |
| 직접 짠 일지와의 비교(lab 격자) | 가짜 체인. 격자 셋, 강한 직접 일지 C(`lab/subjects/journal-c.ts`)와 call-guard | 격자마다 숫자가 달라요: 격자 1은 39칸 중 38칸 같음, 격자 3은 64칸 중 23칸 갈림(그중 8칸은 C가 정상인데 call-guard가 사람을 기다림), bench/1은 146칸 중 0칸 갈림. 무엇을 쟀는지는 아래 ["격자 숫자 셋"](#격자-숫자-셋). 비교 우위의 근거가 아니에요 | `test/logs/lab-grid-summary.txt`, `test/logs/lab-grid3-summary.txt`, `test/logs/gate3-bench-fake-summary.txt` |
| T3: 봉인 대조군보다 나은가 (0.1.1-rc2, 2026-12-22) | lab 격자 146칸 + 다른 출처 장면, 칸마다 10회; 로컬 devnet 18칸 86회. 대조군 B4 = 봉인된 `official-best-real` | **FAIL**: 나은 칸 0(합격선 3칸 이상), 나쁜 칸 lab 1(BS4, 사람 개입) + devnet 7(다음 호출까지 시간, 그중 3칸은 구조적). 새 기준의 T3는 다음 줄 | `docs/gate3/T3-RESULT.md`, `test/logs/gate3-T3/` |
| T3 새 기준: 잘 짠 직접 구현만큼 지키나 (0.1.1-rc3, 2026-12-24) | 가짜 체인, 격자 146칸 + 다른 출처 장면 19개, 구현 9개, 칸마다 10회(모두 14,850회). devnet은 아직 | **불합격**: 걸린 칸 셋. 지갑 거절 직후 백업 안 됨 6/10(rc4에서 고침), 체인이 "일부만 반영"으로 끝낸 거래에서 멈춤 10/10(rc4에서 고침), 백업 없는 새 기기에서 사람을 부름 10/10(못 고침) | `docs/gate3/T3-RESULT-R2-LAB.md`, `test/logs/gate3-T3-R2/` |
| 같은 시험, 고친 판 (0.1.1-rc4, 2026-12-25) | 위와 같음, 다시 14,850회. devnet은 아직 | **불합격**: 걸린 칸 하나. 백업 없는 새 기기에서 사람을 부름 10/10(못 고침). 고친 두 칸은 넘었지만 미통과를 보고 고친 칸이라 새 증거로 치지 않아요 | `docs/gate3/T3-RESULT-R3-LAB.md`, `test/logs/gate3-T3-R3/` |
| 같은 시험, 다시 고친 판 (0.1.1-rc5, 2026-12-25) | 위와 같음. call-guard만 1,650회 다시 잼, 비교 대상은 rc4 때 기록. devnet은 아직 | **불합격**: 걸린 칸이 앞 판과 같은 하나. 달라진 것은 세 칸의 기다리는 시간뿐이고, 결과를 보고 고친 칸이라 새 증거로 치지 않아요 | `docs/gate3/T3-RESULT-R4-LAB.md`, `test/logs/gate3-T3-R4/` |
| 같은 판을 실제 체인에서 (0.1.1-rc5, 2026-12-25) | devnet 21칸, call-guard와 B4를 5회씩 210회(표본) | **T3 불합격**: 잃거나 두 번 보낸 회차는 둘 다 0. 다음 호출까지가 B4 + 6초를 넘은 칸 둘(지갑 거절 뒤 +11.8초, 새 기기로 옮김 +6.7초)과 위의 `BS4` | `docs/gate3/T3-RESULT-R2.md`, `test/logs/gate3-T3-R4/devnet/` |
| 독립 합격 시험 2회차 (0.1.1-rc3 후보 `70ac09b`, 판 고정 아님, 2026-12-22~23) | 가짜 체인, lab, 실제 Chromium, 로컬 devnet(대역 지갑). Preview·실제 Lace는 안 돌림 | **표 전체는 통과 못 함.** 거절 뒤 30초 안에 보이면 두 번 착지 0·분실 0, flow와 시험 빈틈 통과, 자동 시험 묶음 모두 exit 0, 변이 12/12 + 156/156. 미달: 답 없는 제출 devnet 10/10 저장 안 됨(그 뒤 고침, 다음 줄), H13 10/10 분실(한계 27), E2E 6건 중 지갑 거절은 기대가 낡음·devnet 다시 만들기는 안 돌림 | `docs/gate3/ACCEPTANCE-RC3-R2.md` |
| 독립 인수 검증 4회 (0.1.1-rc3 후보 `f8fccd8`→`ccf42d2`, 2026-12-24) | 문서만 보고 만든 앱 둘(브라우저, Node), 로컬 devnet, 시험용 지갑, 창 없는 Chromium. 만든 쪽이 아닌 검증자가 돌리고 따로 둔 판정자가 판정 | 첫 회 **불합격** → 고침 → `ccf42d2` **조건부(고친 뒤 인수)**. 거부가 걸린 기준이 깨진 회 0, 잃은 상태 0, 뜻하지 않은 두 번 0. 꼭 고치라던 문서 둘은 그 뒤에 고쳤어요. 실제 Lace·공개망·창 있는 브라우저는 안 돌렸고, 같은 기기의 브라우저 장면 여섯은 이 판에서 다시 볼 것으로 남아 있어요 | 기록은 저장소 밖 |
| 답하지 않는 지갑 (R5, `8e7bd6a` 꾸러미, 2026-12-23) | 따로 띄운 로컬 devnet, Node, 시험용 지갑 앞에 세운 대역 지갑(답 없음·늦은 답·거절). 실제 Lace 아님. **고친 쪽이 돌렸고 독립 회차가 아니에요** | 88회 모두 체인 수 = 기기 수, 남은 항목 0. 답이 영영 없을 때 guard 5/5·시작 길 5/5가 누른 뒤 17.0–22.0초에 저장까지 끝남(보통 호출 18.0–23.5초) | `test/logs/devnet-r5-silent-wallet.txt` |
| 새로 고친 뒤의 같은 요청, 잠긴 지갑 (R7, 2026-12-23) | 따로 띄운 로컬 devnet, 시작 길, Node, 시험용 지갑(잠긴 지갑은 대역, 실제 Lace 아님). 새로 고침은 프로세스 종료로 흉내 냈어요. **고친 쪽이 돌렸고 독립 회차가 아니에요** | 35회 모두 뜻하지 않은 두 번 착지 0, 체인 수 = 기기 수, 남은 항목 0. 전송 뒤 새로 고침·SIGKILL → 다시 열어 같은 요청(바로 10회, 30초 뒤 10회): 첫 누름은 0.1초 안에 멈추고 알림(체인 1), 한 번 더 누르면 15.9–22.3초에 들어감(체인 2). 다른 요청 10회: 멈추지 않고 17.6–19.5초. 잠긴 지갑 5회: 연 뒤 첫 누름에 14.3–16.4초, 한 번만 들어감(`test/logs/devnet-r7-same-request.txt`) |
| T1: 있는 앱이 끊기면 실제로 잘못되나 (call-guard 없음, 2026-12-21~22) | 고른 공개 앱 네 개, 로컬 devnet, Chromium, 시험용 지갑. 끊김 6가지 × 앱 그대로(B0)·진행 표시와 떠나기 경고(B1), 480회 | 잘못(상태를 잃음 또는 두 번 올라감) **B0 126/240, B1 124/240**. 앞 196회는 56/90·65/106, 장치를 다시 만들어 돌린 뒤 284회는 70/150·59/134. 통과선 셋 모두 넘음: 잘못이 나온 앱 4/4, B0 새로고침 25/40, B1 강제 종료 + 브라우저 닫기 54/80. 상태를 잃은 앱은 셋이고, capacity-exchange의 45/120은 모두 두 번 올라간 것이에요. 같은 일이 두 번 올라간 회차는 B0 102/126(그중 25는 capacity-exchange), B1 94/124예요. 다시 연 뒤 3초 읽고 결과가 안 보이면 다시 누르는 사람 모형이에요. **일부러 끊은 비율이라 모든 Midnight 앱이나 실제 사용자의 빈도가 아니에요** | `docs/gate3/SEALS.md`(해시. 원자료는 저장소 밖) |

### 직접 짠 일지와의 비교

비교는 두 번 했어요. 둘 다 "call-guard 없이는 못 지킨다"를 보이지 않아요. 보인 것은 거래 번호를 보낸 **뒤에** 적은 일지 둘이 잃었다는 것, 그리고 규칙을 아는 직접 짠 일지는 거의 같은 결과를 낸다는 것이에요.

**우리 쪽에 불리한 결과도 있어요(2026-12-22).** 끊김 이야기를 하지 않고 평범한 과제만 준 AI 개발자의 앱 8개는 비공개 상태를 하나도 잃지 않았어요(끊겼는데 착지한 60회에서 분실 0). 2개가 한 번씩 두 번 착지했어요. 8개 모두 midnight-js의 비공개 상태 저장소를 쓰지 않아서, 그것을 쓰는 앱에 대해서는 말해 주지 않아요.

#### Preview 3군 비교 (실제 공개망, 2026-12-20)

무엇을 견줬는지 먼저 적어요.

- **call-guard 쪽은 0.0.2 계열이에요.** 0.0.2에 조회 시간 제한만 더한 판이에요. 0.1.0도 0.1.1-rc1도 아니에요(`test/logs/3arm-RESULT.md` "조건").
- **직접 일지 A·B**는 call-guard를 보지 않은 개발자 역할 둘(Sonnet, 서로 독립)이 짰어요. 둘 다 거래 번호를 지갑 제출이 돌아온 **뒤에** 적었어요.
- **직접 일지 C는 짧은 판이에요.** 33줄이고, 요령 하나(보내기 직전에 거래 바이트에서 번호를 계산해 적기)만 알아요. 버리는 규칙이 없어요. 아래 lab 격자의 강한 C와 다른 것이에요.
- 칸당 1~4회이고, 끊긴 회차만 세요.

| 예외 칸 | 직접 일지 A | 직접 일지 B | 직접 일지 C (짧은 판) | call-guard (0.0.2 계열) |
|---|---|---|---|---|
| 증명 중 끊김 | 1/1 정상 | 1/1 정상 | 1/1 정상 | 1/1 정상 |
| 지갑에 넘긴 뒤, 제출이 돌아오기 전 끊김 | **3/3 분실** | **3/3 분실** | 2/2 복구 | 3/3 복구 |
| 무작위 시점(5~35초) 끊김 | **3/3 분실** | **3/3 분실** | 2/2 복구 | 4/4 복구 |
| 제출이 돌아온 뒤 인덱서 끊김, 2~20초 뒤 포기 | 2/2 복구 | 2/2 복구 | 2/2 복구 | 2/2 복구 |
| 인덱서가 안 닿을 때 복구 시도 | 일지 지킴 | 일지 지킴 | 일지 지킴 | 일지 지킴(`offline`) |
| 넘기다 끊겨 거래가 노드에 안 감(TTL 120초) | 1/1 정상(일지 없음) | 안 돌림(A와 같은 경로) | **2/2 7분 넘게 막힘**, 다음 호출 거부(버리는 규칙 없음) | 2/2 체인 시간이 TTL + 여유를 넘은 뒤 버림(약 3~4분), 정상 |
| 두 프로세스 동시 호출 | 무효 | 유효 1: 상태는 맞음, 한쪽 증명 낭비 후 지갑이 거절 | 안 돌림 | 2/2: 둘째 호출을 증명 전에 거절 |

- 일반 SDK는 넘긴 뒤·무작위·인덱서 끊김 칸에서 8/8 분실이었어요.
- 재서 나온 것: A·B를 합치면 지갑에 넘긴 뒤 끊긴 12번 중 12번 분실이에요. 같은 칸에서 call-guard(0.0.2 계열)는 7번 중 7번 복구했어요. 지갑 제출은 확정까지 기다렸다 돌아와서(19.5~26.5초, n=4), 돌아온 뒤에 적으면 그 사이 끊김에서 번호가 없어요.
- 이것이 뜻하는 것: 이 비교에서는 번호를 적는 때가 결과를 갈랐어요. 직접 짜면 잃는다는 뜻도, call-guard라는 코드가 꼭 있어야 한다는 뜻도 아니에요. 요령 하나만 안 33줄 C도 같은 칸 4번을 모두 되살렸어요.
- C가 진 칸(거래가 노드에 안 감)은 짧은 C에 버리는 규칙이 없어서예요. 버리는 규칙을 넣은 강한 C로는 이 차이가 재현되지 않았어요(아래 격자).
- 한계: 칸당 1~4회라 큰 차이(12/12 대 7/7)만 믿을 만해요. 부분 성공(FailFallible)과 동시 호출 칸은 Preview에서 제대로 재현하지 못했어요(동시 호출 4회는 Node LevelDB 잠금 때문에 무효). 저장 직후 죽음 칸은 Preview에서 노려 끊지 않았어요. 직접 일지는 모델이 개발자 역할로 쓴 것이고, 실제 브라우저·Lace가 아니라 프로세스 강제 종료와 provider 차단으로 끊었어요. 부분 성공은 이 비교 밖에서 로컬 devnet에서 1회 관측했어요(call-guard는 `undecidable`로 일지 보존, `test/logs/demo-run.txt:12-17`, 원인은 따로 증명 안 함).
- 기록: `test/logs/3arm-RESULT.md`(결과 문서의 사본. 회차 기록 `preview-3arm-run1~4.jsonl`과 직접 일지 코드는 저장소 밖).

#### 격자 숫자 셋

lab 격자는 세 벌이고, 강한 직접 일지 C와 call-guard를 견준 숫자가 서로 달라요. 틀린 숫자가 아니라 격자(장면·칸·세는 법)가 달라서예요. 셋 다 가짜 체인이에요.

| 격자 | 기록 | 잰 것 | C와 call-guard |
|---|---|---|---|
| 격자 1 (LABGRID, 2026-12-21) | `test/logs/lab-grid-summary.txt` 4절 | 장면 18개, 대상 6개, 칸마다 10회(@block). 잃음·정상만 세고, 다음 호출이 막히는지·사람이 나서는지는 세지 않음 | 39칸 중 38칸 같음. 갈린 칸 `device-two-tabs`(C 분실). 체인 변형 `fail-entirely-relands`(C 분실)는 `test/logs/lab-chain-variants-summary.txt` |
| 격자 3 (LAB3, 2026-12-21) | `test/logs/lab-grid3-summary.txt` 1·3절 | 장면 25개, 대상 9개, @block 10회 + @kill·@tab 1회 = 64칸. 장면마다 다음 호출까지 하고, 막힘(stuck)과 사람 개입을 셈 | 64칸 중 23칸 갈림: C가 잃거나 틀리고 call-guard가 지킨 칸 12, **C는 정상인데 call-guard가 사람을 기다린 칸 8**(`fail-fallible`, `network-restart`, `ledger-era-mismatch#unlanded`), 둘 다 사람이 필요했고 C만 그 뒤에도 막힌 칸 3(`account-switch#later`). call-guard 전체 406회: ok 308, lost 54, stuck 44 |
| bench/1 (LAB4, 2026-12-21) | `test/logs/gate3-bench-fake-summary.txt` "journal-c vs call-guard" | `docs/gate3/BENCH.md`의 146칸(끊는 점 × 끊는 법 × 뒤 동작), 칸마다 10회(@block), 판정은 따로 둔 검사기 `lab/judge/check.ts` | 칸 판정이 다른 칸 **0/146**. 둘 다 같은 38칸에서 틀림(모두 백업 가져오기 뒤). 다음 호출이 60초를 넘는 칸은 C만 2 |

봉인 대조군(`official-best-real`)과 견준 것은 T3예요(위 표 T3 줄, [docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)).

#### 격자 1: 강한 직접 일지 C (가짜 체인, 2026-12-21)

- 강한 C는 `lab/subjects/journal-c.ts`예요. 버리는 규칙, 이미 저장됐는지 확인, 쓰기 전 비교를 짧은 C에 더했어요. 논리는 약 34줄이고 보통 서식으로 풀면 60줄 안팎이에요. 체인 읽기, 값 저장 코덱, 거래 번호 뽑기는 lab이 주는 call-guard 코드를 써요(`docs/FABLE-JUDGE-GRID.md` 1.2).
- **결과: 강한 C는 39칸 중 38칸에서 call-guard와 같았어요.** 예외 칸으로 세면 19칸 중 18칸이에요(둘 다 정상 16, 둘 다 분실 2). 칸마다 10회예요(`test/logs/lab-grid-summary.txt` 4절).
- 옛 문장 "C는 노드에 안 간 칸에서 풀리지 않게 잠긴다"는 강한 C로 재현되지 않았어요. 그 칸(`cut-before-submit` 세 방법)에서 강한 C는 10/10 정상이고, call-guard처럼 TTL + 여유 뒤에 버려요(같은 파일 5절 (b)).
- **지금까지 갈린 칸은 둘이에요.**
  - `device-two-tabs`: 강한 C 10/10 분실, call-guard 10/10 정상(`test/logs/lab-grid-summary.txt` 4절). 다만 진짜 두 탭이 아니라 한 프로세스 안의 기기 둘이에요. C에 잠금 몇 줄(브라우저는 `navigator.locks`)을 더하면 닫힐 칸이에요. 가짜 체인이 같은 이전 상태에서 만든 두 거래를 둘 다 착지시키니, 누적형 앱에서만 분실이에요(`docs/FABLE-JUDGE-GRID.md` 1.1).
  - `fail-entirely-relands`: 강한 C 10/10 분실, call-guard 10/10 `stored`(`test/logs/lab-chain-variants-summary.txt`). C는 첫 `FailEntirely`에서 바로 버리는데, 같은 바이트가 90초 뒤 착지해요. call-guard는 TTL + 여유까지 기다려요. 이 장면의 전제(FailEntirely 뒤 같은 바이트가 다시 착지할 수 있음)는 저장소 안의 주석에 기대고, 원장 명세로 확인하지 않았어요(`docs/FABLE-JUDGE-GRID.md` 5절). 실제 망에서는 돌리지 않았어요.
- 같은 결과지만 행동이 다른 칸도 있어요. `fail-fallible`에서 강한 C는 버리고, call-guard는 `undecidable`로 남겨 사람이 `resolve()`할 때까지 다음 호출을 막아요(`test/logs/lab-chain-variants-summary.txt` notes). 이건 이득으로 세지 않아요. 안전 쪽으로 기운 선택이고, 값은 사람 개입 1회예요.
- 이 격자는 가짜 체인뿐이에요. 지연·복제본·재편·계약 상태 검사가 없어서 call-guard가 값을 할 수 있는 곳 상당수를 밟지 않아요. 판정(M3: C가 틀린 칸 2개 이상)은 devnet에서 내야 하고, 아직 안 했어요.

### 남는 것과 그 한계

위 두 비교를 놓고 남는 주장이에요. 각 줄은 측정한 결과로만 받쳐요.

1. **규칙 목록과, 그 목록이 맞다는 시험.** 넘기기 전에 적기, 모든 거래 번호, 체인 시간 + 여유, 실패는 "없음"이 아님, 쓰기 전 비교, 계정·망을 열쇠와 판정에 넣기, 잠금이에요(`docs/DECISIONS.md`, `docs/INVARIANTS.md`). 근거: 번호를 보낸 뒤에 적은 일지 둘(A·B)은 12/12 잃었고(`test/logs/3arm-RESULT.md`. 개발자 일반의 이야기가 아니에요: 위 비교 절의 앱 8개는 분실 0), 규칙을 안 강한 C는 격자 1에서 38/39칸, bench/1에서 146/146칸 같은 판정이었어요(격자 3에서는 23/64칸이 갈렸고 그중 8칸은 call-guard가 사람을 기다린 쪽, 위 ["격자 숫자 셋"](#격자-숫자-셋)). 한계: 목록이 빠짐없다는 증명은 없어요. 갈린 칸은 가짜 체인에서만 봤어요.
2. **그 목록의 시험된 구현.** 망가뜨리기(`test/logs/mutants-F5.txt`), 모델 30,000회 위반 0(`test/logs/npm-test-F5.txt:153`), 로컬 devnet 브라우저 11/11(`test/logs/browser-devnet-F.txt`)·Node 5/5(`test/logs/devnet-F5.txt`). 직접 짜도 돼요. 이 시험 기록은 call-guard 코드의 것이라, 직접 짠 것은 `lab`으로 따로 재 볼 수 있어요. 한계: devnet·Preview 기록은 0.1.0 이전 판이에요(한계 3).
3. **체인 읽기 순서(`indexerChain`).** 시간을 먼저 읽고, 그다음 번호를 찾고, 명시적인 빈 답만 "없음"으로 봐요. 실제 인덱서 전제는 Preview 8/8, 로컬 devnet 8/8로 확인했어요(`test/logs/indexer-live-F5.txt`, `test/logs/indexer-live-devnet-F5.txt`). 한계: 이 순서를 안 지킨 직접 읽기가 실제로 잃는다는 것은 아직 재지 않았어요. 그래서 "이 순서가 값을 한다"는 가설이에요.
4. **lab 자체.** 내 일지가 어느 칸에서 틀리는지 재는 도구예요([TOOLS의 "lab: 손실 시험기"](TOOLS.md#lab-손실-시험기)). 한계: 가짜 체인뿐이고, 장면과 합격 문장은 call-guard 쪽 명세로 썼어요.
5. **vault·portable.** 격자에서 강한 C와 call-guard가 **함께 잃은** 두 칸(`device-store-wiped`, `move-pending-export`)을 vault + portable 대상이 10/10씩 지켰어요. 공식 내보내기·가져오기(`official-best`)는 `move-pending-export`에서 잃었어요(`test/logs/lab-grid-summary.txt` 3·4절). 한계: 가짜 체인의 2칸 × 10회이고, 장면을 자기 명세로 썼어요. vault·portable의 다른 시험은 [TOOLS](TOOLS.md)의 "vault"·"portable" 절과 한계 20–23에 있어요.

`flow`·`audit`·`support`에 대해서는 이 격자가 아무것도 말해 주지 않아요.

### 주장하지 않는 것

- **"직접 짠 구현보다 더 지킨다"고 하지 않아요.** 0.1.1-rc2의 T3에서 봉인 대조군보다 나은 칸이 0이었어요([docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)). 지금 주장은 "직접 짜지 않고, 잘 짠 직접 구현과 같은 만큼 지킨다"(시작 길)인데, **아직 보이지 못했어요**(rc3 가짜 체인 불합격).
- **"직접 짠 일지로는 이 결과를 못 낸다"고 하지 않아요.** 강한 C가 격자 1에서 39칸 중 38칸, bench/1에서 146칸 모두 같은 판정이었어요(위 ["격자 숫자 셋"](#격자-숫자-셋)).
- **"C는 한 칸에서 영원히 잠긴다"고 하지 않아요.** 짧은 33줄 C의 결과였고, 강한 C로는 재현되지 않았어요(같은 파일 5절 (b), `docs/COMPLETION-CRITERIA-V2.md` L3 메모).
- **"call-guard 없이는 잃는다"를 일반 문장으로 쓰지 않아요.** 잰 범위까지만 말해요. 우리가 만든 가짜 체인 장면에서 midnight-js 6.0.x의 `submitCallTx`만 쓴 대상은 넘긴 뒤 끊김 15/15칸에서 잃었어요(`test/logs/lab-grid-summary.txt` 5절 (a)). 번호를 보낸 뒤에 적은 일지 둘은 Preview에서 12/12 잃었어요(`test/logs/3arm-RESULT.md`). T1의 앱 넷 가운데 셋이 상태를 잃었어요. 반대로 AI 개발자가 짠 앱 8개는 분실 0이었어요.
- **390/390을 비교 우위로 쓰지 않아요.** 격자 장면의 합격 문장은 call-guard 쪽 명세로 썼어요. 그래서 그 숫자는 자기 명세 적합 시험이에요. 장면 17·18은 call-guard의 "다음 호출 막힘"을 재지 않아요(`docs/FABLE-JUDGE-GRID.md` 4절 A1·A2).
- **코드 양을 가치로 쓰지 않아요.** call-guard 코드가 강한 C보다 훨씬 길어도, 격자 1에서 결과가 갈린 칸은 둘뿐이었고 bench/1에서는 0이었어요(위 격자).
- **보수적인 답을 이득으로 세지 않아요.** `FailFallible` 뒤의 `undecidable`, 다른 원장 시대 항목의 `undecidable`(I37)은 안전 쪽으로 기운 선택이고, 값은 사람 개입이에요.
- **Preview 약 21.5초를 지갑 제출이 돌아온 때부터 잰 값으로 쓰지 않아요.** 잰 구간은 "지갑에 넘긴 뒤 → 저장"이고, 끊김 없는 5회의 중앙값이에요. 지갑 제출이 돌아온 뒤 저장까지는 약 0.4초예요(한계 4).

### 다시 돌리는 법
- 로컬 devnet: `docker compose -f test/devnet/devnet.yml up -d`. 프록시 뒤라면 `-f test/devnet/devnet.override.yml`도 붙이고 CA 묶음을 `test/devnet/certs/`에 복사해요(안 하면 증명 서버가 srs.midnight.network에서 UnknownIssuer로 멈춤). 투표 DApp은 `COMPACTC=... test/fetch-voting.sh`로 받아 컴파일해요(라이선스가 없어 저장소에 넣지 않음).
- Node devnet: 장치 폴더마다 `node test/vote.ts ...`
- 브라우저 devnet: `COMMIT_S=480 node test/browser-devnet/run.ts`
- 두 프로세스: `npm run test:twoproc`
- 망가뜨리기: `npm run test:mutants` (`--ref HEAD`로 커밋된 판을 돌릴 수 있음)
- 브라우저(가짜 체인): `npm run test:browser`, `npm run test:browser-plaintext` (Playwright가 전역에 없으면 `PLAYWRIGHT_PATH=<playwright/index.js>`)
- Preview: `test/wallet-daemon.ts` + `test/trials.ts`
