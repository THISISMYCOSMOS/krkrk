# 안 한 것 (완료 기준 14)

> 이 문서는 `docs/status/not-done.ts`에서 만들어요. 손으로 고치지 마세요: `node docs/status/make.ts`

문서, 검토 기록, 코드가 "안 함", "안 만듦", "안 잼", "다음 판", "일부러 정한 동작", "확인 안 한 전제"라고 적은 것을 한 곳에 모았어요. 같은 것은 합쳤어요.

**갈래는 아직 제안이에요.** 만든 쪽이 적었고, "원리로 안 됨"은 다른 쪽이 하나씩 반박해 봐야 하고, "이번 판에 안 넣음"은 사용자의 승인이 있어야 해요. 승인받지 못한 것은 고칠 것이에요. 상태를 잃거나 모르게 두 번 될 수 있는 것은 "이번 판에 안 넣음"일 수 없어요. 기계가 검사해요.

| 갈래(제안) | 개수 | 그중 잃거나 모르게 두 번 될 수 있는 것 |
|--|--|--|
| 고칠 것 | 8 | 1 |
| 고칠 것(재기) | 10 | 1 |
| 원리로 안 됨 | 30 | 18 |
| 이번 판에 안 넣음 | 27 | 0 |
| 모두 | 75 | 20 |

## 고칠 것 (8)

심한 것부터예요.

| # | 무엇 | 누가 | 보이는 것 | 잃음·두 번 | 어떻게 | 나온 곳 |
|--|--|--|--|--|--|--|
| F30 | Firefox에서 "저장을 허용할까요?" 물음에 답할 때까지 시작 길이 시작되지 않아요 | Firefox 사용자 | 아무 말 없음. 버튼이 안 눌려요 | 없음 | `navigator.storage.persist()`의 답을 기다리지 않으면 돼요. Firefox 162에서 20초씩 3번 모두 답이 없었어요 | [fixes/y-real](fixes/y-real.md) "## 1.…" |
| F31 | 높이가 다른 인덱서 여럿이 한 주소 뒤에 있고, 12분 넘게 뒤처진 것이 그 요청 도중에 따라잡을 때 | 그런 공개 인덱서를 쓰는 사람 | 들어간 거래를 `did-not-land`라고 해요 | 잃거나 모르게 두 번 | 가짜 인덱서 둘로 봤어요: 멈춰 있으면 324쌍 모두 맞고, 도중에 따라잡으면 11,520번 가운데 240번 틀려요(`test/replicas.unit.ts`). "안 들어감"은 조금 뒤 한 번 더 물어보고 정하면 돼요 | [한계 6](LIMITS.md), [I1](INVARIANTS.md), [INVARIANTS](INVARIANTS.md) "부하 분산기 뒤에서 높이가 다른 복제본…" |
| F32 | 이어지는 단계의 둘째 단계가 제 페이지의 뒷정리와 부딪혀 멈춰요 | 단계를 쓰는 앱의 사용자 | `previous-call-open`. 다시 누르면 이어지고 두 번 가지 않아요 | 없음 | 제 페이지의 일이면 기다리면 돼요. 실제 Lace와 devnet에서 5번 가운데 3번 | [한계 35](LIMITS.md), [fixes/y-real](fixes/y-real.md) "## 2.…" |
| F33 | Lace의 뒷일꾼이 다시 시작된 뒤에는 페이지가 다시 연결할 때까지 모든 요청이 실패해요 | Lace 사용자 | `not-sent`. 다시 눌러도 늘 같아요 | 없음 | "No account is connected"를 알아보고 다시 연결하거나 새로 고치라고 하면 돼요 | [fixes/y-real](fixes/y-real.md) "## 3.…" |
| F34 | 실제 Lace의 "DUST가 모자라요"를 못 알아봐요 | DUST가 없거나 묶인 Lace 사용자 | `not-enough-funds` 대신 `not-sent` | 없음 | 오류가 `cause.error` 안에 들어 있어요 | [fixes/y-real](fixes/y-real.md) "## 4.…", [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "1·2·4번의 Lace 동작은 모두…" |
| F35 | Lace를 거치면 노드의 거절을 알 수 없어요 | Lace 사용자 | 유효 시간이 끝날 때까지 약 12분 동안 `checking` | 없음 | Lace가 번호를 지우고 "Transaction submission failed"만 줘요. 원인이 연결 끊김인지도 같은 말이라, 인덱서에 물어보는 시간을 줄일 수 있는지부터 봐야 해요 | [I110](INVARIANTS.md), [LIMITS](LIMITS.md) "지갑이 그것을 숨기면…", [fixes/y-real](fixes/y-real.md) "## 5.…" |
| F36 | 쓸 수 없는 백업 저장소에도 "백업이 준비됐어요"라고 해요 | 저장소를 잘못 붙인 앱의 사용자 | 그다음 요청마다 `backup-first` | 없음 | 첫 백업에서 한 번 써 보면 돼요 | [fixes/y-real](fixes/y-real.md) "## 6.…" |
| F37 | midnight-js의 허용 범위가 `^6.0.0`이라 돌려 보지 않은 6.1이 나중에 깔릴 수 있어요 | 새로 설치하는 개발자 | 모름 | 없음 | npm에 6.1은 아직 없어요(최신 6.0.0, 다음은 7.0.0-rc.1. 2026-12-26). `~6.0.0`으로 좁히면 돼요 | [한계 3](LIMITS.md), [REFERENCE](REFERENCE.md) "범위로 6.1 이상이 깔릴 수 있지만…" |

## 고칠 것(재기) (10)

팀이 잴 수 있는데 안 잰 것이에요. 재서 틀린 것이 나오면 고칠 것이 돼요.

| # | 무엇 | 누가 | 보이는 것 | 잃음·두 번 | 어떻게 재나 | 나온 곳 |
|--|--|--|--|--|--|--|
| M3 | 실제 Lace와 devnet에서 백업 먼저·배포·호출·결제·단계를 많이 되풀이하기, 옮겨 오기와 다른 기기 복구 | 모두 | 모름 | 없음 | 짧게 봤어요(2026-12-26, `test/logs/lace-start-scenes-2026-12-26.txt`): 결제 2/2, 단계 2/5(F32). 큰 측정은 판을 고정한 뒤에 해요. Preview는 S3 | [한계 2](LIMITS.md), [한계 3](LIMITS.md), [한계 34](LIMITS.md), [한계 35](LIMITS.md), `vault/README.md`, [TOOLS](TOOLS.md) "가짜 체인 + 실제 Chromium이에요…" |
| M4 | 실제 Lace에서 아직 못 본 것: 새로 등록해 정말 조금뿐인 DUST, 증명 도중의 거절, 겹친 요청 | Lace 사용자 | 모르면 최대 12분을 기다려요 | 될 수 있지만 말해 줌 | 나머지 장면은 3번씩 재서 `test/lace/real/shapes.json`에 적었어요 | [한계 17](LIMITS.md), [한계 24](LIMITS.md), [한계 35](LIMITS.md), [I27](INVARIANTS.md), [I28](INVARIANTS.md), [INVARIANTS](INVARIANTS.md) "실제 지갑은 확인하지 않았어요…" |
| M5 | 자동 백업의 실제 파일 창과 허락 창, 동기화 폴더 | Chrome·Edge 사용자 | 모름 | 없음 | 화면 없는 Chrome에서는 그 창을 누를 수 없어요. 화면이 있는 Chrome에서 사람이 눌러야 해요 | [한계 32](LIMITS.md), [I93](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "실제 파일 창과 허락 창은 아직 시험하지 않았…" |
| M6 | Safari에서는 못 봤어요. WebKitGTK에서는 일지만 봤어요 | Safari 사용자 | 모름 | 없음 | Mac이 있어야 해요. WebKitGTK는 프로필을 디스크에 두지 않아 끊고 다시 여는 것과 평문 검사를 못 했어요 | [LIMITS](LIMITS.md) "Safari에서는 못 봤어요…" |
| M8 | 증명하는 동안 devnet이 새것으로 바뀌는 것 | 개발 중인 사람 | 모름 | 없음 | 블록 1이 바뀌는 것은 따로 띄운 노드로 봤어요(2번). 증명 도중에 바꾸는 것은 가짜 체인으로만 봤어요 | [I14](INVARIANTS.md), [I48](INVARIANTS.md), [INVARIANTS](INVARIANTS.md) "S7 I14: 실제 devnet…" |
| M9 | 탭을 정말 죽이는 시험과 lab 격자를 실제 devnet에서 | 모두 | 모름 | 없음 | 이번에는 하지 않았어요. 판을 고정한 뒤에 돌려요 | [TOOLS](TOOLS.md) "devnet·testkit 실행기는 아직…", [COMPLETION-CRITERIA-V6](COMPLETION-CRITERIA-V6.md) "우리 장면이 아닌 곳에서도…" |
| M11 | 시간 숫자가 한 조건에서만 나왔어요: 제출 뒤 저장까지 21.5초(시험 지갑 5회), 느린 기기의 키 유도와 봉인 | 문서를 읽는 개발자, 느린 기기 사용자 | 실제와 다를 수 있는 숫자 | 없음 | 조건마다 재고 조건을 숫자 옆에 적어요. 지갑을 처음 맞추는 동안은 쟀어요: 3번 모두 연결 뒤 약 5초 동안 DUST 0 | [한계 4](LIMITS.md), [한계 32](LIMITS.md) |
| M10 | T3를 백업 먼저가 들어간 뒤 다시 재지 않았어요. 거절 뒤 30초를 기다리는 칸과 복구가 느린 칸도 그대로예요 | 비교 결과를 읽는 사람 | T3 미통과 기록 | 없음 | 6판 측정 한 번으로 재요. 30초는 일부러 정한 시간이라 줄이려면 근거가 있어야 해요 | [COMPLETION-CRITERIA-V6](COMPLETION-CRITERIA-V6.md) "T3 6판 측정…", [COMPLETION-CRITERIA-V6](COMPLETION-CRITERIA-V6.md) "S3.wallet-reject.reopen…", [I35](INVARIANTS.md) |
| M12 | 판을 올릴 때의 시험이 고정된 장면 몇 개뿐이에요 | 판을 올리는 앱의 사용자 | 모름 | 잃을 수 있음 | 모델 시험의 생성기에 옛 판의 데이터를 넣어요. rc5에서 올리는 것은 상황표에 있어요 | [LIMITS](LIMITS.md) "판 올림은 여전히 고정 시나리오 3개로만 봐요…", [COMPLETION-CRITERIA-V6](COMPLETION-CRITERIA-V6.md) "0.1.1-rc5에서 올린 사용자 데이터…" |
| M14 | 문서가 잰 것보다 크게 말하지 않는지, 시험이 틀린 값을 기대값으로 굳히지 않았는지 보는 검사가 없어요 | 문서를 읽는 사람 | 없음 | 없음 | 상황표의 빈칸 둘이에요. 기준 9의 독자와 고장 시험이 이 일을 해요 | [상황표](SITUATIONS.md) |

## 원리로 안 됨 (30)

앱 쪽에서는 막을 길이 없다고 보는 것이에요. 잃거나 모르게 두 번 될 수 있으면 미리 말하는 자리를 적었어요.

| # | 무엇 | 누가 | 보이는 것 | 잃음·두 번 | 왜 안 되나 | 나온 곳 |
|--|--|--|--|--|--|--|
| P1 | 백업이 한 번도 없던 기기를 잃음. 일지 없이 이미 잃은 상태 되살리기 | `remind`를 고른 앱이나 시작 길을 안 쓰는 앱의 사용자 | 새 기기에서 `state-missing` | 잃거나 모르게 두 번 | 비밀이 그 기기에만 있었어요. 기본 길에서는 첫 요청 전에 백업을 하니 생기지 않아요. 미리 말하는 곳: START, 백업 화면 | [한계 33](LIMITS.md), [LIMITS](LIMITS.md) "일지 없이 이미 잃은 상태 되살리기…" |
| P2 | `once()` 없는 계약에서, 두 기기가 함께 보는 백업 저장소가 없거나 닿지 않거나, 앱이 `strict: false`나 `remind`를 골랐을 때: 다른 기기나 지운 저장소에서 같은 일을 또 함 | 저장소 없이 기기를 바꾼 사람 | 두 번 들어가고 말이 없어요 | 모르게 두 번 | 두 기기가 함께 보는 곳은 계약과 백업뿐이에요. 저장소가 있으면 다른 기기는 이어받을 때 앞의 요청을 알고 한 번 멈춰요(I163). 미리 말하는 곳: START-DETAILS "지키지 않는 것" 8, 복구할 때의 문장 | [한계 5](LIMITS.md), [한계 24](LIMITS.md), [한계 30](LIMITS.md), [한계 33](LIMITS.md), [한계 35](LIMITS.md), [I51](INVARIANTS.md), [I70](INVARIANTS.md), [I163](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "다른 기기나 다른 브라우저에서 누른 것…" |
| P3 | 위와 같은 때(함께 보는 저장소가 없거나 닿지 않음)에 다른 기기에서 다시 누른 배포는 새 계약이에요 | 저장소 없이 두 기기에서 배포를 누르는 사람 | 계약 둘 | 모르게 두 번 | 앞 배포와 이어 주는 것은 백업이에요. 그 백업이 이 기기에 없으면 앞 배포가 있는지 물어볼 곳이 없어요. 미리 말하는 곳: START-DETAILS "지키지 않는 것" 1 | [한계 31](LIMITS.md), [한계 33](LIMITS.md), [I65](INVARIANTS.md) |
| P4 | 누를 때마다 새로 만드는 인자(난수, 지금 시각)가 든 같은 뜻의 요청에 앱이 이름을 안 줌 | 그런 인자를 쓰면서 `requestId`를 안 주는 앱의 사용자 | 두 번 들어가고 말이 없어요 | 모르게 두 번 | 뜻이 같은지는 앱만 알아요. `callTxWith({ requestId })`로 이름을 주면 두 번 가지 않아요(I230). `paymentId`와 `once()`도 있어요. 미리 말하는 곳: START의 "결과 읽기", START-DETAILS "지키지 않는 것" 8 | [한계 30](LIMITS.md), [I50](INVARIANTS.md), [I230](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "앱이 누를 때마다 새로 만드는 인자…" |
| P5 | 지갑이 거절이라고 한 거래가 30초보다 늦게 들어가면 둘 다 들어가요. 거절된 뒤 바꿔서 한 배포도 같아요 | 거절하고 다른 요청을 누른 사람 | `double-landing` | 될 수 있지만 말해 줌 | 거절된 거래도 유효 시간까지는 들어갈 수 있어요. 막으려면 거절마다 12분을 기다려야 해요 | [한계 24](LIMITS.md), [한계 30](LIMITS.md), [한계 31](LIMITS.md), [I35](INVARIANTS.md), [I73](INVARIANTS.md) |
| P6 | 갈라진 두 기기의 데이터를 하나로 합치기(한 쪽 고르기는 돼요). 백업 하나를 두 기기에 복구해 둘 다 쓴 때, 앱을 예전 판으로 되돌려 쓴 때도 같아요 | 두 기기를 함께 쓰는 사람 | `backup-parted`. 이 기기의 것으로 이어 가거나, 다른 쪽 백업을 한 번 더 복구해 그쪽을 골라요 | 될 수 있지만 말해 줌 | 어느 쪽이 맞는지는 앱의 뜻이에요. 알아채고 멈추는 데까지 해요 | [한계 33](LIMITS.md), [한계 35](LIMITS.md), [I210](INVARIANTS.md), [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "여러 기기의 데이터 합치기…" |
| P8 | 저장소나 사람이 옛 백업을 주면 새 기기는 옛것인지 몰라요 | 옛 파일로 복구한 사람 | 복구한 파일을 만든 시각 | 잃을 수 있음 | 비교할 새것이 그 기기에 없어요. 미리 말하는 곳: 복구 결과의 시각 | [한계 34](LIMITS.md), [I166](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "새 기기는 받은 파일이 가장 새것인지 늘 알지 못해…" |
| P9 | 앱이 `strict: false`를 골랐거나 사람이 "백업 없이 계속"을 골랐을 때: 백업 자리가 답하지 않아도 요청이 가고, 그 뒤 곧 기기를 잃음. 그 사이 다른 기기가 이어 쓴 것도 몰라요 | 그렇게 고른 앱의 사용자, 그렇게 고른 사람 | `backup-behind` | 잃을 수 있음 | 백업보다 먼저 보내기로 고른 거예요. 고르지 않으면 보내지 않고 말해요(I248). 미리 말하는 곳: "백업 없이 계속"을 고를 때의 문장, REFERENCE의 `strict`, BACKUP-STORE | [한계 32](LIMITS.md), [한계 34](LIMITS.md), [I161](INVARIANTS.md), [I163](INVARIANTS.md), [I248](INVARIANTS.md) |
| P10 | 사람이 복구 코드를 적지 않았거나 잃음 | 복구 코드가 없는 사람 | `backup-code-typo`나 `backup-code-other` | 잃을 수 있음 | 한 부분을 물어보는 데까지가 끝이에요. 미리 말하는 곳: 백업 화면의 코드 확인 | [한계 34](LIMITS.md), [I52](INVARIANTS.md) |
| P11 | 답하지 않는 지갑과 증명 서버를 깨우기. 승인을 기다리는 창은 나중에 승인하면 나가요 | 지갑 창을 둔 채 떠난 사람 | 1분 뒤 `not-sent-yet`과 그만두기 | 없음 | 남의 프로그램이에요. 사람이 그만둘 수는 있어요 | [한계 12](LIMITS.md), [한계 33](LIMITS.md), [I49](INVARIANTS.md), [I54](INVARIANTS.md) |
| P12 | 그만둔 뒤 지갑 창을 닫거나, Lace가 묶어 둔 DUST를 바로 풀기 | Lace 사용자 | 지갑이 스스로 풀 때까지 다음 요청에서 `not-enough-funds`. 몇 시간이 걸릴 수 있어요(원장의 기본값은 3시간) | 없음 | connector에 그런 요청이 없어요(midnight-wallet#705). 언제 풀리는지도 알려 주지 않아서 시각을 약속하지 못해요 | [I54](INVARIANTS.md), [I120](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "그만둔 요청의 뒷정리는 지갑 몫이에요…", [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "묶인 코인 풀기(Lace)…" |
| P13 | 다른 사이트나 앱이 직접 부른 지갑 창과 겹침 | 여러 사이트를 함께 쓰는 사람 | 지갑 창이 겹쳐요 | 없음 | 다른 사이트를 볼 수 없어요 | [한계 35](LIMITS.md), [I171](INVARIANTS.md) |
| P14 | 마지막 계정 확인과 지갑이 서명하는 사이에 계정을 바꿈 | 그 순간 계정을 바꾼 사람 | 바꾼 계정이 수수료를 내요 | 될 수 있지만 말해 줌 | 그 사이는 지갑 안이에요. F2가 이 앞까지 좁혀요 | [한계 17](LIMITS.md), [I28](INVARIANTS.md), [INVARIANTS](INVARIANTS.md) "I28-1b 남은 창…" |
| P15 | 시작 길 밖에서 `createCallGuard`를 쓰는 앱이 계정을 바꿨는데 guard에 말하지 않음 | 조각을 직접 쓰고 계정을 바꾸는 앱 | 앞 계정의 상태로 만든 요청이 나가요 | 없음 | `createCallGuard`는 지금 계정을 물어볼 곳을 받지 않아요. 앱이 `scopeNow`를 주면 멈춰요. 시작 길은 Node에서도 스스로 줘요(F2). 미리 말하는 곳: REFERENCE | [REFERENCE](REFERENCE.md) "scopeNow…", [I28](INVARIANTS.md) |
| P16 | 시작 길 밖에서: 30분 넘게 멈췄다가, 잠금을 확인하고 쓰는 몇 ms 사이에 깨어난 프로세스. 어느 길이든: 폴더 하나를 여러 컴퓨터가 함께 씀(NFS) | 파일 일지를 직접 쓰는 Node 앱. 폴더를 컴퓨터끼리 나누는 앱 | 아무 말 없음 | 잃거나 모르게 두 번 | 파일 시스템에 "잠금이 내 것일 때만 쓰기"가 없어요. 한 컴퓨터 안의 시작 길은 운영 체제의 잠금이라 멈춰도 안 깨져요(I222). 미리 말하는 곳: LIMITS 16, START-NODE | [한계 16](LIMITS.md), [I34](INVARIANTS.md), [I9](INVARIANTS.md), [LIMITS](LIMITS.md) "다른 호스트(NFS 같은 네트워크 파일 시스템)…" |
| P17 | 앱이 읽고도 틀린 값을 쓰거나, 두 코드가 저마다 읽고 쓰거나, 있던 사람에게 `create()`·`joinAsNew()`를 부름 | 앱의 버그를 만난 사람 | `undoChange()`로 바로 앞 값까지 돌아가요 | 잃을 수 있음 | 값의 뜻은 앱만 알아요. 미리 말하는 곳: START-DETAILS "지키지 않는 것" 5 | [한계 20](LIMITS.md), [한계 27](LIMITS.md), vault/README 1, vault/README 11, [I84](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "joinAsNew()를 사람의 "처음 참여" 없이 …" |
| P18 | SDK 함수를 앱이 직접 부름(`deployContract`, `makeTransfer`, `withContractScopedTransaction`), 맨 Level에 직접 씀 | 우리 함수를 거치지 않는 앱의 사용자 | 일반 SDK와 같아요 | 잃거나 모르게 두 번 | 거치지 않는 코드는 볼 수 없어요. vault 밖의 쓰기는 다음에 알아채요. 미리 말하는 곳: START-DETAILS "지키지 않는 것" 1 | [한계 22](LIMITS.md), vault/README 3, [한계 31](LIMITS.md), vault/README 4, [I130](INVARIANTS.md), [LIMITS](LIMITS.md) "배포(deploy) 감싸기…" |
| P19 | 사람이 까닭을 적고 `discard({ force })`로 지움 | 손상된 기록을 지운 사람 | 지우기 전의 경고 | 잃을 수 있음 | 무엇이 들었는지 읽을 수 없는 기록이에요. 미리 말하는 곳: `discard`가 요구하는 `reason` | [I21](INVARIANTS.md), [I14](INVARIANTS.md), [LIMITS](LIMITS.md) "사람이 고르는 손실로 둬요…" |
| P20 | 디스크가 "썼다"고 거짓으로 답함 | 그런 기기의 사용자 | 예전 상태가 돌아와요 | 잃을 수 있음 | 앱이 알 길이 없어요. 두 자리에 써서 줄여요. 미리 말하는 곳: LIMITS 21 | [한계 21](LIMITS.md), [한계 7](LIMITS.md), [I3](INVARIANTS.md), [I80](INVARIANTS.md) |
| P21 | 자동 백업 파일을 확인하고 쓰는 사이에 동기화 프로그램이 끼어듦 | 한 파일을 두 기기가 쓰는 사람 | 나중에 `auto-backup-other` | 잃을 수 있음 | 브라우저의 파일 쓰기에는 "그대로일 때만 쓰기"가 없어요. 저장소에는 있어요(`version`). 미리 말하는 곳: START-DETAILS의 자동 백업 | [I92](INVARIANTS.md) |
| P22 | Firefox와 Safari에서 파일로 자동 백업 | 그 브라우저 사용자 | 손으로 받는 버튼 | 없음 | 페이지가 파일을 다시 쓰는 길이 없어요 | [한계 32](LIMITS.md), [I90](INVARIANTS.md) |
| P23 | 이 기기에서 코드를 돌리거나 프로필을 읽을 수 있는 사람에게서 비밀을 숨기기 | 기기를 함께 쓰는 사람 | 없음 | 없음 | 페이지가 읽는 것은 같은 사이트의 코드도 읽어요 | [한계 23](LIMITS.md), vault/README 5, [START-DETAILS](START-DETAILS.md) "기기 비밀은 이 기기의 코드·사람에게 보호가 없어요…" |
| P24 | `type` 없는 거절을 거절로 보기 | 오류 모양이 다른 지갑의 사용자 | 최대 12분 동안 `checking` | 없음 | 거절로 보면 보낸 거래를 두고 새로 보내게 돼요. 모르는 쪽으로 두는 것이 안전해요 | [한계 26](LIMITS.md) |
| P26 | 일부만 성공한 거래의 비공개 상태를 저절로 맞추기 | 일부만 성공한 사람 | `partly-landed` | 될 수 있지만 말해 줌 | Compact 런타임이 중간 상태를 주지 않아요(compact#717) | [I11](INVARIANTS.md), [I150](INVARIANTS.md), [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "일부만 성공한 거래의 비공개 상태를 저절로 맞추기…" |
| P27 | 직접 만든 `ChainReader`나 앱이 준 TTL이 틀린 답을 함 | 그런 앱의 사용자 | 안 들어간 것을 `saved`라고 할 수 있어요 | 잃거나 모르게 두 번 | 체인에 대해 아는 것이 그 답뿐이에요. 형식과 순서까지는 검사해요. 미리 말하는 곳: REFERENCE | [한계 11](LIMITS.md), [I1](INVARIANTS.md), [I45](INVARIANTS.md), [LIMITS](LIMITS.md) "직접 만든 ChainReader가 16진수가 아닌…" |
| P28 | 이미 돌고 있는 옛 판(0.1.1-rc3 이하)의 탭이 정리한 요청 | `version`을 안 주는 앱에서 판을 올린 직후의 사람 | 아무 말 없음 | 모르게 두 번 | 이미 열린 옛 코드는 바꿀 수 없어요. `join`에 `version`을 준 앱에서는 그 탭이 저장도 보내기도 못 해요(I234). 안 준 앱에서는 탭을 닫으면 없어져요. 미리 말하는 곳: REFERENCE "앱을 올릴 때" | [I19](INVARIANTS.md), [I234](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "옛 판(0.1.1-rc3 이하)의 탭이 정리한 요청…" |
| P32 | 번호(`version`) 없이 상태의 모양을 바꾸면 옛 단위의 값이 저장될 수 있어요 | `join`에 `version`을 안 주고 스스로 바꾸는 앱의 사용자 | `saved` | 잃을 수 있음 | 모양이 바뀐 것은 앱만 알아요. `join(spec, { version, migrate })`로 말하면 막아요(I234). 콘솔 경고도 안 해요: 칸이 생기고 없어지는 것은 보통 일이고, 정말 위험한 것(같은 칸, 다른 단위)은 값만 봐서는 알 수 없어요. 틀린 경고가 잦고 맞아야 할 때 조용해요. 미리 말하는 곳: START의 "결과 읽기", REFERENCE "앱을 올릴 때" | [한계 18](LIMITS.md), [I36](INVARIANTS.md), [I234](INVARIANTS.md) |
| P29 | 유효 시간이 끝날 때까지 기다리게 하는 자리들: 지갑이 받아 간 배포를 거절한 뒤, 아무도 못 들은 거절, 다 실패한 거래, 얼어 있는 다른 탭 | 그런 사람 | 최대 유효 시간 + 2분 동안 `checking`이나 `previous-call-open` | 없음 | 그 전에는 아직 들어갈 수 있어서, 보내면 두 번이 될 수 있어요 | [한계 30](LIMITS.md), [한계 31](LIMITS.md), [I73](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "얼어 있는 다른 탭의 요청은…" |
| P30 | 망을 적지 않던 옛 판(0.1.1-rc3 이하)의 저장소를 다른 망에서 처음 열면 그 망의 것으로 적어요. 새 판이 열기만 하고 적은 저장소도 같아요 | 개발 중에 devnet을 다시 만든 사람 | 값은 남고 읽혀요. 다른 망의 값인지는 말하지 못해요 | 잃을 수 있음 | 옛 저장소에 어느 망인지가 적혀 있지 않아요. 새 저장소는 처음 쓸 때 적어요(V-I21). 미리 말하는 곳: vault/README 13 | vault/README 13 |
| P31 | `version`을 견주기는 하는데, 견주기와 쓰기 사이에 다른 쓰기가 끼는 백업 서버. 지울 때 견주지 않는 서버도 같아요 | 저장소를 직접 만든 앱의 사용자 | 아무 말 없음 | 잃을 수 있음 | 서버 안의 순서는 밖에서 볼 수 없어요. 아예 견주지 않는 서버는 첫 백업에서 거절해요(I209). 예시 서버는 한 번에 해요. 미리 말하는 곳: BACKUP-STORE "직접 만들 때 지킬 것" | [한계 34](LIMITS.md), [I209](INVARIANTS.md) |

## 이번 판에 안 넣음 (27)

**사용자 승인을 받을 목록이에요.** 상황표의 "안 지킴"과 함께 한 번에 올려요.

| # | 무엇 | 누가 | 보이는 것 | 잃음·두 번 | 왜 안 넣나 | 나온 곳 |
|--|--|--|--|--|--|--|
| S1 | 실제로 상태를 잃는 빈도 | 없음 | 없음 | 없음 | 쓰는 사람이 있어야 세요 | [한계 1](LIMITS.md) |
| S2 | 사람 개발자가 START만 보고 끼워 보기 | 처음 쓰는 개발자 | 모름 | 없음 | 사람을 구해야 해요. AI 개발자 5명이 대신해요(6판 기준 8, 사용자 확인 "가") | [한계 8](LIMITS.md), [COMPLETION-CRITERIA-V6](COMPLETION-CRITERIA-V6.md) "사람 개발자 3명이 START만 보고…" |
| S3 | Preview·mainnet의 Lace를 사람이 손으로 쓰기 | Lace 사용자 | 모름 | 없음 | 사용자의 지갑과 시간이 있어야 해요(사용자 확인 "나") | [한계 2](LIMITS.md), [COMPLETION-CRITERIA-V6](COMPLETION-CRITERIA-V6.md) "사용자 PC의 Lace로 Preview에서…" |
| S4 | 휴대폰에서 요청 보내기 | 휴대폰 사용자 | 안 돼요. 문서가 말하는 휴대폰의 공유 창은 지갑이 나왔을 때 백업 파일을 받는 길이에요 | 없음 | Lace 휴대폰 앱이 아직 Midnight을 지원하지 않는다고 적혀 있어요(사용자 확인 "라") | [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "휴대폰 전용 길…" |
| S5 | midnight-js 7과 원장 10, 옛 원장(v8)의 실제 SDK | 새 원장으로 옮기는 앱 | `app-outdated`. 앱이 새 판이 돼야 한다고 말하고 멈춰요. 가던 요청은 기록을 남겨 두고, 앱이 새 판이 되면 끝을 봐요(I240, I241) | 없음 | 정식판이 나온 것을 확인하지 못했어요. 계약이 막은 것(`contract-refused`)은 런타임의 글자로 알아봐서, 글자가 바뀌면 시험이 빨개져요(I142) | [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "midnight-js 7, 원장 10…", [I37](INVARIANTS.md), [I43](INVARIANTS.md), [I142](INVARIANTS.md), [I240](INVARIANTS.md) |
| S6 | 비공개 상태에 클래스 인스턴스, 함수, `BigInt64Array`, `ArrayBuffer`, 객체 안의 `undefined` 넣기. `Map`, `Set`, `Date`, `Buffer`는 돼요(I235) | 그런 값을 쓰는 앱 | `app-config`. 보낸 것 없음 | 없음 | 클래스와 함수는 공식 저장소도 되살리지 못해요. `undefined`는 일지의 글에서 칸이 없는 것과 가릴 수 없어요. 참여할 때와 앱이 쓸 때 거절해요(V-I20) | [한계 10](LIMITS.md), [I26](INVARIANTS.md), [I235](INVARIANTS.md) |
| S7 | 큰 상태(1MB 넘음)에서 화면이 1초쯤 멈춤 | 상태가 큰 앱의 사용자 | 잠깐 멈춤 | 없음 | 보통 상태는 0.01초예요. 해시를 뒤로 옮기면 판정 순서를 다시 증명해야 해요 | [한계 13](LIMITS.md) |
| S8 | 복구 코드를 새 코드로 바꾸기 | 코드가 샌 사람 | 바꾸는 버튼이 없어요. 샌 코드로 백업을 열 수 있어요 | 없음 | 저장소와 파일을 모두 새 코드로 다시 봉인하고 옛 봉투를 지우는 일이라 끊김 표가 따로 필요해요 | [한계 34](LIMITS.md), [I52](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "복구 코드를 바꾸는 길이 없어요…" |
| S9 | 한 사람의 백업 파일이 같은 사람 것임을 알아볼 수 있어요(`salt`가 같음) | 저장소 운영자에게 숨고 싶은 사람 | 없음 | 없음 | 코드 하나로 키를 한 번만 유도하려고 골랐어요. 내용은 못 봐요 | [한계 34](LIMITS.md), [I160](INVARIANTS.md) |
| S10 | 지갑 서명이나 패스키로 복구 코드 대신하기 | 코드를 적기 싫은 사람 | 코드를 적어야 해요 | 없음 | 서명이 늘 같은지, 가짜 사이트가 받아 낼 수 있는지 조사가 먼저예요 | [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "지갑 서명이나 패스키에서…" |
| S11 | DUST가 조금 있지만 모자란 것을 증명 전에 알기. 지갑의 동기화 상태 보기 | DUST가 적은 사람 | 증명한 뒤 `not-enough-funds`. 보낸 것 없음 | 없음 | 수수료는 거래를 만들어야 정해져요. 0일 때는 미리 말해요 | [한계 35](LIMITS.md), [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "지갑 잔액 멈춤, DUST 동기화…", [LIMITS](LIMITS.md) "지갑에 쓸 코인이 모자라면…" |
| S12 | 계약의 검증키가 바뀐 것을 누르기 전에 알기 | 계약이 갱신된 앱의 사용자 | 누른 뒤 `wrong-contract`. 앱이 새 판이 돼야 한다고 말해요. 보낸 것 없음(I246) | 없음 | SDK가 고칠 자리예요(midnight-js#1835, 열림) | [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "호출할 때 검증키가 바뀌었는지 보기…", [LIMITS](LIMITS.md) "검증키 검사…" |
| S13 | 체인 값 구독이 조용히 멈추는 것 | 화면에 체인 값을 보여 주는 앱 | 옛 숫자 | 없음 | SDK가 고치는 중이에요. 우리 판정은 이 구독을 안 써요 | [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "체인 값 구독이 조용히 멈춤…" |
| S14 | 거래 내역 화면, 상태 표시 부품, 우리가 운영하는 백업 저장소 | 없음 | 없음 | 없음 | 제품의 일이 아니에요. 붙일 예시를 줘요 | [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "거래 내역 화면…", [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "우리가 운영하는 백업 저장소…" |
| S15 | 설치한 꾸러미에서 `lab`의 탭·비교·고장 시험 돌리기, 브라우저 진단 묶음의 공개 입구 | 우리 시험을 직접 돌리려는 개발자 | 한 줄 오류로 멈춰요 | 없음 | 저장소를 받으면 돼요 | [한계 29](LIMITS.md) |
| S16 | `scope` 없이 만든 옛 항목(0.1.0–rc3)을 저절로 옮기기, `origin`이 없는 옛 항목 가리기 | 그 판에서 바로 올리는 Node 앱 | `foreign` 또는 새 호출이 막혀요. 옛 설정으로 `reconcile()`하면 풀려요 | 없음 | 어느 계정의 것인지 적혀 있지 않아요. 잘못 옮기면 다른 계정에 써요 | [한계 14](LIMITS.md), [한계 10](LIMITS.md), [I27](INVARIANTS.md), [I14](INVARIANTS.md) |
| S17 | 막힌 자리가 30분 뒤에 풀리는 드문 경우: 일지 지우기 실패, macOS·Windows에서 다시 쓰인 pid나 혼자 죽은 워커 | 시작 길 밖에서 파일 일지를 직접 쓰는 Node 앱의 사용자 | `PendingCallError` | 없음 | 30분 뒤 저절로 풀리고 잃는 것이 없어요. 시작 길은 운영 체제의 잠금이라 해당이 없어요 | [한계 19](LIMITS.md), [I20](INVARIANTS.md), [LIMITS](LIMITS.md) "pid가 재사용…", [LIMITS](LIMITS.md) "항목 지우기 자체가 실패하면…" |
| S18 | `link()`가 없는 파일 시스템(FAT 등)을 `dir`로 쓰기 | 그런 디스크의 Node 앱 | 시작할 때 `app-config`. 까닭과 할 일을 말해요. 보낸 것 없음 | 없음 | 안전한 쪽으로 멈춰요. 보통 디스크로 바꾸면 돼요 | [LIMITS](LIMITS.md) "link()를 못 하는 파일 시스템…" |
| S19 | 보내기 전 실패의 `settled` 사건, `network` 없는 `ChainReader`의 항목 | 사건을 세는 앱 | 그 사건만 없어요. 뒤의 것은 `offline`으로 남아요 | 없음 | 안전한 쪽이고 결과는 호출이 돌려줘요 | [LIMITS](LIMITS.md) "settled 사건이 없어요…", [LIMITS](LIMITS.md) "답에 network를 주지 않으면…" |
| S20 | `once()`는 한 사람이 평생 한 번이고, 계약 원장이 사람마다 32바이트씩 늘어요 | `once()`를 쓰는 계약의 사용자 | `done-elsewhere` | 없음 | 일부러 정한 동작이에요. 회차마다 하려면 회차 번호를 넣어요 | [I70](INVARIANTS.md) |
| S21 | 256MB 넘는 백업 파일, 오프라인에서 백업과 복구 | 그런 사람 | 열지 않는다는 문장 | 없음 | 파일이 어느 망의 것인지 물어야 해요 | [START-DETAILS](START-DETAILS.md) "256MB가 넘는 파일도 열지 않아요…" |
| S22 | 한 번 더 멈추거나 한 번 더 말하는 자리들: 못 들은 요청을 오래 뒤에 누름, 백업 직후 잃은 기기, 일부러 똑같은 것을 한 번 더 함 | 그런 사람 | 이미 됐다고 말하고 멈춰요. 한 번 더 누르면 나가요 | 없음 | 일부러 정한 동작이에요. 안 멈추면 모르게 두 번이 돼요 | [I50](INVARIANTS.md), [I162](INVARIANTS.md), [I169](INVARIANTS.md), [LIMITS](LIMITS.md) "요청의 표시는 기한 없이 남아요…", [START-DETAILS](START-DETAILS.md) "일부러 똑같은 요청을 하나 더 하려는 사람…" |
| S24 | 비공개 상태를 안 준 배포에서 계약이 상태를 만드는 경우 | 그런 계약의 배포자 | `app-config`. 보낸 것 없음 | 없음 | 저장할 이름이 없어요. 앱이 이름을 주면 돼요 | [START-DETAILS](START-DETAILS.md) "비공개 상태를 안 준 배포에서…" |
| S28 | 저절로 다시 보내기 | 모두 | 사람이 다시 눌러요 | 없음 | 못 해서가 아니라 정한 거예요. 같은 거래를 이어 보내는 것은 안전하고 다시 누르면 그렇게 해요(I170). 하지만 아무도 안 볼 때 지갑 창을 띄우거나 새 거래를 만들지는 않아요 | [I170](INVARIANTS.md), [product/NEXT-FEATURES](product/NEXT-FEATURES.md) "저절로 다시 보내기, 백오프 재시도 도우미…" |
| S25 | 배포 기록 하나가 깨져서 읽을 수 없으면 그 앱의 새 배포가 모두 막히는 것 | 그런 기록이 생긴 배포자 | `unreadable`. 앱 운영자에게 알리라고 해요 | 없음 | 깨진 기록이 어느 계약의 것인지 알 수 없어서, 그냥 보내면 계약이 둘 생길 수 있어요. 운영자가 `cg.deployGuard`로 살펴보고 지워요. 호출의 결과와 열쇠가 바뀐 기기는 이제 사람이 넘어갈 수 있어요(I244, I245) | [I244](INVARIANTS.md), [I245](INVARIANTS.md), [START-DETAILS](START-DETAILS.md) "읽을 수 없는 배포 기록이 있으면 새 배포를 막아요…", [START-DETAILS](START-DETAILS.md) "사람이 정할 결과를 대신 정하지 않아요…", [LIMITS](LIMITS.md) "읽을 수 없는 항목이 하나라도 있으면…" |
| S26 | 일지가 꼭 필요한 앱이 얼마나 되는지(조사한 26개 중 6개) | 넣을지 고르는 개발자 | 없음 | 없음 | 제품의 범위 이야기예요. WHEN-NOT이 언제 필요 없는지 말해요 | [한계 9](LIMITS.md), [WHEN-NOT](WHEN-NOT.md) "이 부품이 해결하지 않는 것…" |
| S27 | audit이 놓치는 모양과 잘못 짚는 곳 | audit을 돌리는 개발자 | 빠졌거나 군더더기인 줄 | 없음 | 글자만 읽는 점검이라 다 잡을 수 없어요. 규칙마다 잘못 짚는 예를 적었고, 확인할 곳이라고만 말해요 | `audit/RULES.md`, [gate3/ACCEPTANCE-RC3](gate3/ACCEPTANCE-RC3.md) "audit example-bboard 오탐…" |

## 권고 코드의 문장

| 코드 | 사람이 보는 문장 |
|--|--|
| `app-config` | 앱 설정이 잘못되어 멈췄고, 아무것도 바꾸지 않았어요. 다시 해도 같으니 앱 운영자에게 알려 주세요. |
| `app-outdated` | 이 앱이 지금 네트워크의 판과 맞지 않아서 멈췄어요. 보낸 것은 없고 이 기기의 데이터도 그대로예요. 이 페이지를 새로 고쳐 보고, 또 같으면 앱이 업데이트돼야 하니 앱 운영자에게 알려 주세요. |
| `auto-backup-other` | 그 백업 파일은 이 기기가 마지막으로 쓴 것이 아니라서 덮어쓰지 않았어요. 자동 백업 버튼을 누르고 이 기기가 쓸 새 파일을 골라 주세요. |
| `backup-behind` | 마지막 변경이 아직 백업에 없어요. 저절로 다시 저장해 보고 있으니, 이 문장이 사라질 때까지 이 기기의 데이터를 지우지 마세요. |
| `backup-code-other` | 복구 코드는 바르게 입력됐지만 이 파일이 열리지 않아요. 코드는 지갑 계정마다 다르니 이 파일을 만들 때 나온 코드인지 확인하고, 맞다면 파일이 손상된 것이니 다른 백업 파일을 써 주세요. |
| `backup-code-typo` | 복구 코드가 잘못 입력됐어요. 적어 둔 28글자와 하나씩 맞춰 보고 다시 넣어 주세요. |
| `backup-first` | 이 요청은 아직 보내지 않았어요. 이 기기를 잃어도 데이터를 되찾을 수 있게 백업부터 준비하고, 다시 눌러 주세요. |
| `backup-parted` | 이 기기의 데이터와 백업의 데이터가 서로 다르게 이어져서 덮어쓰지 않았어요. 이 기기의 것으로 계속하려면 그대로 쓰면 돼요. 백업의 것으로 바꾸려면 복구를 한 번 더 눌러 주세요. 보통은 마지막에 쓴 쪽이 맞아요. |
| `checking` | 요청이 체인에 들어갔는지 확인하고 있어요. 같은 요청을 다시 하지 말고 기다려 주세요. 화면을 닫아도 다음에 열 때 이어서 확인해요. |
| `did-not-land` | 이 요청은 체인에 들어가지 않았어요. 아무것도 바뀌지 않았으니 다시 해도 괜찮아요. |
| `done-elsewhere` | 이 요청은 이미 끝나 있어서 이번 것은 반영되지 않았어요. 이 기기에는 그 기록이 없어 저장된 데이터가 예전 것일 수 있으니, 다른 기기에서 했다면 거기서 만든 백업 파일로 복구해 주세요. |
| `double-landing` | 거절됐다던 앞 요청과 그 뒤 요청이 둘 다 체인에 들어갔을 수 있어서, 이 기기의 값을 바꾸지 않았어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 이 요청의 데이터도 따로 남겨 둬요. |
| `not-enough-funds` | 지갑에 수수료로 쓸 DUST나 보낼 토큰이 모자라서 이 요청은 보내지 않았어요. 지갑 잔액을 확인하고, 채워지면 다시 해 주세요. |
| `not-sent` | 이 요청은 체인에 보내지 않았어요. 아무것도 바뀌지 않았으니 다시 해도 괜찮아요. |
| `not-sent-yet` | 요청을 준비하는 데 오래 걸리고 있어요. 아직 아무것도 보내지 않았으니 조금 더 기다려 주세요. 그만두면 이 요청은 보내지 않아요. |
| `partly-landed` | 요청이 체인에 일부만 반영됐을 수 있어서, 이 기기의 데이터를 그대로 두었어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 이 요청의 데이터도 따로 남겨 둬요. |
| `previous-call-open` | 앞 요청을 아직 확인하고 있어서 이번 요청은 보내지 않았어요. 앞 요청이 끝나면 다시 해 주세요. |
| `saved` | 끊겼던 요청이 체인에 반영됐고, 이 기기에 저장했어요. |
| `state-missing` | 이 기기에는 이 계약의 비공개 데이터가 없어요. 전에 참여한 적이 있으면 백업 파일로 먼저 복구하고, 정말 처음일 때만 새로 참여해 주세요. |
| `unreadable` | 이 기기의 지난 요청 기록을 읽을 수 없어서 아무것도 지우지 않았어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. |
| `wrong-contract` | 앱이 가리키는 계약이 이 네트워크에 없거나 이 앱과 맞지 않아요. 아무것도 바뀌지 않았고 다시 해도 같으니, 앱 운영자에게 알려 주세요. |
