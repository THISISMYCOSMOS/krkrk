# R3A 인수: ACCEPTANCE-RC3 실패 1–4, 7, 9(시작 쪽), 빠진 권고, 주의 2

[ACCEPTANCE-RC3.md](ACCEPTANCE-RC3.md)가 찾은 것 가운데 guard·flow·ui·시작 길 몫을 고치고, 같은 장면을 실제 devnet과 그 인수의 탐침으로 다시 돌렸어요. **고친 사람이 돌린 것이라 독립 인수가 아니에요.** 조건 문장은 [../INVARIANTS.md](../INVARIANTS.md)의 I1·I18·I20·I23·I31·I35·I47 "ACCEPTANCE-RC3" 줄에 있어요.

- **고치기 전:** `980147d`(0.1.1-rc3 인수 결과가 든 커밋). "전" 숫자는 따로 적지 않으면 ACCEPTANCE-RC3.md의 것이에요.
- **고친 뒤:** 갈래 `wt-r3a`의 `36fe886`을 `npm pack`한 tgz(sha256 `fa3313f465f9f40117eb8884894fc7735f3797462d043e2c91ca32a4a1eba288`). 판 번호는 아직 `0.1.1-rc3`이에요.
- **devnet:** 이미 떠 있던 것(노드 2.1.101 :9944, 인덱서 4.4.101 :8088, 증명 :6300, 6초 블록). 다시 띄우거나 지우지 않았어요. 지갑은 시드 01과 02, 내 데몬 둘. 오류 196은 안 나왔어요.
- 원시 기록: [accept-r3a/](accept-r3a/)

## 여전히 안 되는 것 먼저

| 무엇 | 잰 것 | 어떻게 끝나나 |
|---|---|---|
| **거절됐다던 거래가 정착 창(기본 30초)보다 늦게 들어가면 여전히 둘 다 착지해요** | 창을 끄고(`refusedSettleMs: 0`, rc3과 같은 동작) devnet 2/2: 체인 +2 / 기기 +1. 창을 켜고 30초를 넘긴 devnet 사례는 안 나왔어요(가장 늦게 본 것이 거절 뒤 22.6초) | `conflict`(`double-landing`)로 사람에게 넘겨요. 조용하지 않아요. 막으려면 TTL+여유(약 12분)를 막아야 해요 |
| **#1의 표시가 백업을 막아요(내가 새로 만든 것).** 표시가 남은 비공개 상태는 `exportBackup`이 `busy`로 건너뛰고, 가져오기는 "unsettled call … reconcile() first"라고 해요. 상태는 이미 저장됐고 `reconcile()`로는 안 풀려요 | 탐침 [portable-marker.ts](accept-r3a/probes/portable-marker.ts): 건너뜀 1/1, `acknowledge()` 뒤 0 | 표시를 알리거나(`acknowledge()`) 한 번 더 누르면 풀려요. `portable/`은 R3B 몫이라 고치지 않고 확인한 패치를 둬요: [portable-marker.patch](accept-r3a/portable-marker.patch). `doctor`도 표시를 "reconcile() can save or drop it"이라고 말해요(`bin/call-guard.ts`) |
| **진짜 거절 뒤 바로 다시 누르면 느려졌어요** | devnet: 보통 약 17.5초인 호출이 3회 모두 44.5–46.4초. 이 회로는 증명이 0.1초라 창을 거의 다 기다려요 | 증명·승인에 쓴 시간은 창에 들어가요. 거절부터 30초가 지났으면 0초 |
| **지운 브라우저 저장소의 상태는 여전히 잃어요**(F7) | `s5-idb-faults` 2가지: 체인 1 / 기기 없음 | 이제 `unknown`이라고 말해요. 같은 저장소에 있는 일지로는 더 할 수 없어요 |
| **다른 기기, 다른 일지, 다른 도구로 다시 보내면** 앞의 거절된 호출을 물을 수 없어요 | 안 잼(설계 한계) | START.md "지키지 않는 것" 7 |
| 표시를 지운 직후, 오류를 화면에 보이기 전에 탭이 죽으면 못 들은 것이 돼요 | model의 P-intent 30000명에서 164번(일부러 그 틈에서 끊음) | 저장소 쓰기 하나 뒤의 몇 밀리초 |
| `device-secret-changed`, 없어진 네트워크의 `store-other-network`는 문장만 있고 버튼이 없어요 | - | 앱이 백업에서 가져오거나 `archive()`·`rebaseNetwork()`를 써요 |
| `npm run test:lab`은 여전히 exit 2(F6) | 시험 줄은 통과, `tsc -p lab/tsconfig.json`에서 멈춤 | lab은 R3B 갈래 몫 |
| F8(H13: 앱이 새로고침 뒤 새 값을 덮어씀), F5(설치 줄) | 이 갈래에서 안 다룸 | R3B·조정자 몫 |

**안 잰 것:** 실제 Lace와 DApp 연결기(거절은 시험용 지갑 감싸개가 흉내 냄), Preview, 시작 길을 실제 브라우저와 devnet에서 함께(아래 devnet 시작 길은 같은 코드를 Node에서 파일 일지와 `classic-level`로 돌린 것이에요. 브라우저 쪽은 가짜 체인 Chromium 16회).

## 1. devnet: 의도 하나, 체인 증가와 기기 증가

"한 번 누르고, 거절이라고 듣고, 다시 누름"을 의도 하나(+1)로 셌어요. 매번 새 기기 폴더, 같은 계약, 차례로 돌렸어요.

| 장면 | 전(rc3) | 뒤 | 둘째 누름의 답 |
|---|---|---|---|
| #1 거절 뒤 착지, 다른 프로세스의 `reconcile()`이 정리, 다시 누름 | 3/3 체인 +2 / 기기 +2 | **5/5 체인 +1 / 기기 +1** | `RefusedCallLandedError` 5/5, 0.08–0.10초, 증명 안 함 |
| #1 시작 길(START.md 그대로, `onChange` 없음), 내장 `watch`가 먼저 정리, 다시 누름 | devnet에서 안 잼(가짜 체인 20/20 체인 2) | **5/5 체인 +1 / 기기 +1** | `already-done` / `refused-landed` 5/5 |
| #2 거절이라고 들은 지 1초 안에(거래는 아직 mempool) 다시 누름 | 5/5 체인 +2 / 기기 +1 | **11/11 체인 +1 / 기기 +1** | 창이 멈춘 것 7: `RefusedCallLandedError`, 거절 뒤 13.5–22.6초. 지갑에서 끝난 것 4(아래) |
| #2 같은 장면, 시작 길 | 안 잼 | **7/7 체인 +1 / 기기 +1** | 창이 멈춘 것 5: `already-done` / `refused-landed`, 거절 뒤 13.4–17.5초. 지갑에서 끝난 것 2 |
| 거절이 블록에 들어간 뒤에 옴, 바로 다시 누름 | 5/5 체인 +1 / 기기 +1 | 5/5 체인 +1 / 기기 +1 | `RefusedCallLandedError`, 0.22–0.25초 |
| #4 블록에 들어간 뒤 같은 바이트를 다시 냄 | `fastDrop: true` 3/3 체인 +1 / 기기 **0** | **5/5 체인 +1 / 기기 +1** | 누름은 한 번. 노드 답 `1010 … Custom error: 244` 5/5, 그래도 `callTx`가 저장된 값을 돌려줘요 |
| 견줌: 창을 끔(`refusedSettleMs: 0`) | - | 2/2 체인 +2 / 기기 +1 | 둘째가 "성공", 다음 `reconcile()`이 `conflict`(`double-landing`) |
| 견줌: 진짜 거절(노드에 아무것도 안 감), 바로 다시 누름 | - | 3/3 체인 +1 / 기기 +1 | 보냄. 둘째 누름부터 끝까지 44.5–46.4초(그중 약 30초가 창) |

- **둘째 누름이 지갑에서 끝난 것(guard 11회 중 4, 시작 길 7회 중 2):** 앞 거래가 쓴 dust를 지갑이 아직 돌려받지 못해 `balanceTx`가 `Insufficient Funds`로 실패했어요. 아무것도 안 나갔고(`NotSentError`), 앞 호출은 저장됐어요(체인 +1 / 기기 +1). 정착 창까지 가지 않았으니 #2의 증거로 세지 않았어요. 시드 01에서 진짜 거절 3회도 같은 까닭으로 둘째가 못 나가서(체인 +0 / 기기 +0) 비용은 시드 02로 쟀어요.
- mempool에 있을 때 같은 바이트를 다시 내면(12초 뒤) 노드 답은 `1013: Transaction Already Imported`, `callTx`는 `pending`이에요. 5/5에서 다시 누르면 앞 호출을 먼저 저장하고 새 호출을 보내요(누름 두 번, 체인 +2 / 기기 +2). "기다리세요"를 듣고 또 누른 것이라 의도 둘로 봐요.
- 배포한 적 없는 주소: `join()`, `joinAsNew()` 모두 30초 뒤 `wrong-contract`. 전에는 midnight-js가 끝없이 기다렸어요.

### 창이 30초인 까닭

지시의 처음 값은 "두 블록쯤"이었어요. 재 보니 모자라요. 25번에서 넘긴 뒤 인덱서에 보이기까지 13.1–19.7초(중앙값 16.7초, 90% 18.8초)였어요. 블록에 들어가기까지는 0.2–5.9초인데, 인덱서가 확정된 블록만 보여서 블록 시각부터 13.0–14.2초가 더 걸려요. 12초 창은 25/25를 놓쳐요. 30초는 여기서 가장 느린 것보다 10초 길어요. 원자료: [accept-r3a/devnet/measure-visible.txt](accept-r3a/devnet/measure-visible.txt). 위 표의 #2에서는 `npm test`를 같이 돌리던 한 번이 거절 뒤 22.6초에야 보였어요(나머지 13.4–17.5초). 그래서 남는 여유는 재 본 것 가운데 가장 나쁜 때 7초쯤, 블록 하나예요. 더 느린 망이면 `refusedSettleMs`를 늘리세요.

## 2. 항목별

| # | 고친 것 | 되돌리면 잡는 시험 | 변이 |
|---|---|---|---|
| 1 | 정리된 거절 항목을 지우지 않고 `landed` 표시로 남겨요(`stored`, `refused-landed`, `kept`). 다음 `callTx`·`open()`이 자리 잠금 안에서 표시를 지우고 `RefusedCallLandedError`를 **한 번** 던져요. 앱이 이미 알렸으면 `guard.acknowledge(key, { id })`(시작 길은 `Recovery.acknowledge()`) | `refused.unit.ts` 11, `start.unit.ts`, model | X114–X118, flow F30·F31 |
| 2 | 새 바이트가 나가기 직전, 거절부터 `refusedSettleMs`(기본 30초)가 찰 때까지 거절된 번호를 `pollMs`마다 물어요. 짓기·증명은 안 막아요. 같은 페이지는 단조 시계, 다른 탭은 기기 시계와 체인 시간 중 작은 쪽. 끝까지 답이 없으면 `NotSentError` | `settling.unit.ts` 9, model | X119–X122, X126 |
| 3 | 넘긴 뒤의 거절은 `wasNotSent` 거짓, 새 `wasRefused` 참. flow·ui·시작 길 문구도 "보내지 않았다"고 안 해요 | `calltx.unit.ts` 표, model | X113, flow F4·F25 |
| 4 | `fastDrop`을 없앴어요. 넘기면(참이든 거짓이든) 까닭을 말하고 던져요 | `calltx.unit.ts` "1010 Custom error 244" | X111, X112 |
| 7 | IndexedDB 일지는 이름으로 새로 열어 같은 `salt`로 읽힐 때만 `kept`. 아니면 `unknown` | `idb.unit.ts`, `settle.unit.ts`, Chromium 15 | X123–X125 |
| 9 | 저장을 거절한 까닭의 오류 이름을 `fault`로 실어요. 시작 길은 `VaultNetworkError`(와 `VaultForeignNetworkError`)를 `store-other-network`로 옮겨요: "전에 쓰던 네트워크로 바꾸세요" | `start.unit.ts` | X133, X134 |
| 권고 | `startCallGuard()`는 `StartError`(권고 하나)를 던져요. `join`·`joinAsNew`의 vault 오류와 틀린 주소마다 제 코드가 있어요. 새 코드 10개, 모두 31개 | `start.unit.ts` 5b·5c·5d | X131, X132, X135 |
| 주의 2 | 아래 | `busy.unit.ts` 6(전부 980147d에서 실패), Chromium 16 | X127–X130 |

**주의 2(다시 연 세션의 긴 `busy`)의 원인은 둘이에요.** ① 세션 자신의 `watch()`가 바로 그 항목을 정리하느라(암호화 저장 약 42 ms) 잠금을 쥔 동안 `recover()`가 `busy`를 받았어요. 이제 같은 guard의 둘째 패스는 도는 정리의 결과를 함께 받아요. ② 끊긴 호출의 바이트를 다시 보낸 뒤(I47) 블록을 기다리는 동안(최대 120초) 잠금을 쥐고 있었어요. 이제 풀고 기다려요. lab `S4.refresh.reopen`은 전 30회 중 6회에서 11번 연속 `busy`, 뒤 140회(`S4.*.reopen`) 0이에요.

**고치다 찾은 것:** `FC_RUNS=30000`(seed -599068399)이, 보내기 전에 `InvariantError`로 끝난 호출이 자기 예약을 남겨 다른 탭이 끝난 호출을 기다리는 틈을 찾았어요. 980147d에도 있던 것이에요. 고쳤어요(I20, X126).

## 3. 인수의 탐침을 같은 각본으로 다시 (가짜 체인)

각본은 고치지 않았어요. 고친 것은 `d1` 하나예요(둘째 누름이 던질 수 있다고 안 봐서 `RefusedCallLandedError`에서 멈춰요. 그 줄만 받게 했어요: `d1b.mjs`).

| 각본 | 전(rc3) | 뒤 |
|---|---|---|
| `p1-start-refused-watch`(시작 길, 0초·3초, `onChange` 있음·없음) | 3초 20/20 체인 2 / 저장 2 | 30/30 체인 1 / 저장 1 |
| `d1-rejected-after-relay` | 40/40 두 번, `wasNotSent=true` | 40/40 한 번, `wasNotSent=false`; `type` 없는 셋째 20/20 저장; flow 20/20 한 번 |
| `s4-retrying-submitter` | 20/20 BROKEN | 20/20 HELD, 체인 1 / 기기 1 |
| `p4-core-watch`, `p2-flow-refused` | 두 번 / - | 2/2, 6/6 한 번 |
| `s4-refusal-shapes` | 2줄 두 번 착지 | 17/17 ok. 다만 각본은 `wasNotSent`가 참일 때만 다시 눌러서, 이제 둘째 누름이 없어요. #2의 증거로 세지 않아요 |
| `p3-refused-late`(창이 지난 뒤 착지) | 체인 2 / 저장 1, `conflict` | 같음(위 첫 줄의 남은 틈) |
| `s5-idb-faults` | 지운 2가지에 `kept` | 둘 다 `unknown`, 상태는 잃음 |
| `d3-fastdrop-1010` | `fastDrop: true` | guard를 만들 때 "the fastDrop option was removed: …"로 던져요 |
| `p5-start-advice` | 지갑 잠김·비밀 바뀜 권고 없음, 다른 망 `offline` | `wallet-locked`, `device-secret-changed`, `store-other-network` |
| `p6-watch-busy` | 120번 중 0–1 | 120번 중 0 |

## 4. 검증 줄

제품 코드는 모두 `36fe886`이에요. 그 뒤 커밋은 문서, 원시 기록, 시험(`5517318`: 모델의 뒷정리와 변이 실행기의 말)뿐이에요.

- `npm test`: exit 0, `ok` 500줄, `not ok` 0줄, 5분 33초. `980147d`는 469줄.
- `FC_RUNS=30000 node test/invariants.prop.ts`: `36fe886`에서 exit 0, `5517318`에서 서로 다른 씨앗 셋 모두 exit 0. "ok model: 30000 random scenarios …", "ok P-intent: 30000 users of an accumulating contract who ask again only after wasNotSent(e), wasRefused(e) or 'dropped' (else reconcile()): N intents -> N landed on chain = device total N, journal empty (276.6 s)". 모델에 "보내지 않았다고 들은 뒤에만 다시 누른 의도 하나는, 창 안에 보이는 한 두 번 착지하지 않는다"와 표시·`acknowledge`를 더했어요.
- 그 사이 `98b55f8`에서 돌린 변이 전체는 155/155를 잡고도, 마지막에 안 고친 사본을 다시 돌릴 때 모델이 실패했어요(exit 1). 20000개씩 세 번 돌려 같은 종류를 찾았어요(seed -1488843016): guard가 아니라 모델의 뒷정리가 틀린 것이에요. 출처(`origin`)가 없는 항목이 있고 원장 시대가 바뀐 뒤 체인을 다시 만들면 guard는 `force`를 달라고 하는데(I37, 나갈 길은 있음), 뒷정리는 상한 항목에만 그럴 거라고 봤어요. 980147d에서도 실패해요. 고정 예로 넣었어요.
- `node test/upgrade.unit.ts`: exit 0, 28줄.
- `node test/flow.mutants.ts`: 31/31 잡힘.
- `npm run -s test:ui-react`: exit 0, 10 passed, 0 failed.
- `node test/mutants.ts --ref HEAD`(전체 한 번): `6614a35`에서 exit 0. "after restoring the copies: all pass", named 12/12, extra probes 143/143 잡힘. 같은 커밋에서 `npm test`도 다시 exit 0, `ok` 500줄.
- `test:browser` 16회, `test:browser-plaintext`, `test:vault-browser`(14/14), `test:portable`(실제 vault 17/17): 모두 exit 0.
- `test:lab`: 시험 넷은 exit 0(`injection` 49, `report` 14, `subjects` 13, `n1-join` 2). 마지막 `tsc -p lab/tsconfig.json`이 F6 그대로 실패해요.
- 새 시험은 고치기 전 코드에서 실패하는 것을 확인했어요(각 커밋 메시지에 출처). 변이 실행기는 이제 셋을 나란히 돌리고 처음 실패에서 멈춰요(`--jobs`, `--all`).
