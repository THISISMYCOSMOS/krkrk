# official-best-real 편 장면 4개 (SCENES-CONTROL)

이 문서는 official-best-real 쪽에 서서 쓴 중단 장면 4개예요. 문서상 이름은 `durable-private-state`예요(README 1행).
근거로는 `/home/user/iso-ctrl/README.md`(이하 R)와 `/home/user/iso-ctrl/LIMITS.md`(이하 L)의 줄 번호만 썼어요.
비교 대상은 "확실하지 않으면 새 호출을 막거나 사람에게 묻는" 보수적 도구예요. 장면은 모두 로컬 devnet에서 도는
counter류 DApp(`increment` 한 번이 회로 호출 하나)을 가정하고, 악의적인 사용자는 없어요.

## 공통 조건과 측정

- 환경: 로컬 node, indexer, proof server가 있는 devnet. 지갑 하나, 계약 하나, private state id(psid) 하나.
  `indexedChainTime`은 counter 통합처럼 indexer의 `{ block { timestamp } }`로 넘겨요(R51, L18).
  이 기준은 L5의 위험(시계가 틀리거나 indexer가 늦어 잘못 `expired` 처리되는 경우)을 장면에서 빼려고 둬요.
- 호출 단계 이름: ①prove(`createUnprovenCallTx` + 증명) → ②지갑에 넘기기(balance) → ③submit(`midnightProvider.submitTx`)
  → ④블록 포함 → ⑤store(다음 private state 저장). 라이브러리 기록 시점: ① 뒤 `prepared`(R23), ③ 직전 `sent`(R24–25),
  ⑤에서 entry 삭제(R26).
- 모든 장면에서 공통으로 재는 세 가지:
  - **C-state**: 기기의 `privateCounter`와 체인의 `round`를 비교해요. 장면 시작 전 차이 `d0 = round − privateCounter`(기본 0)를
    재 두고, 끝난 뒤 차이가 그대로 `d0`이면 통과예요. 대조 실패 사례는 R14–15의 `round=7`, `privateCounter=6`(차이가 하나 벌어짐)이에요.
    `durable.pending(address, psid)`가 `null`인지도 함께 봐요(R60).
  - **C-human**: 사람이 클릭, 확인 대화상자, 수동 export·import 말고 다른 조치를 해야 했는지 봐요. 장면에 적힌 후속 조치 말고
    사람 손이 하나라도 더 들면 실패예요.
  - **C-time**: 중단이 풀린 뒤(페이지 다시 열림 또는 import 완료)부터 다음 `increment`가 `SucceedEntirely`로 끝날 때까지 걸린 시간 `T_next`.
    기준값은 같은 devnet에서 중단 없이 잰 호출 한 번의 시간 `T_call`(5번의 중앙값)이에요. 기준선은 장면마다 적어요.
- 보수적 도구에 기대하는 동작: 진행 중인 호출의 결과가 불확실하면 새 호출을 막거나 사람에게 확인을 요청해요. 그래서 C-human이
  실패하거나 `T_next`가 사람의 반응 시간만큼 늘어날 것으로 예상해요. 이 예상은 비교의 가설이고, 측정으로 확인해야 해요.

---

## 장면 1. 제출 직후 탭 새로고침, 그사이 블록에 들어감 ("landed while away")

- **사전 조건**: 브라우저 DApp이 IndexedDB(공식 Level provider)를 쓰고(R6), `privateCounter = round = N`이에요. 지갑은 그대로 연결돼 있어요.
- **중단과 시점**: ③submit이 끝나 node가 tx를 받은 직후, ④블록 포함 **전**에 사용자가 `page.reload()`(F5)를 해요.
  tx는 페이지가 없는 동안 ④에 들어가요. 원래 midnight-js에서 상태를 잃는 바로 그 구간이에요(R12–14).
- **후속 조치**: 페이지가 다시 열리면 앱이 `durable.recover(address, psid)`를 불러요(R57, R29). 이어서 사용자가 `increment`를 한 번 눌러요.
- **기대 결과**: entry가 `sent`로 남아 있고(R24–25), 체인에서 성공이 보이므로 `applied`가 돼요. 다음 상태가 저장되고 entry는 지워져요(R35).
  이 동작은 "다음 페이지 로드가 저장한다"는 보장(R74–75)과 R86–87의 reload 브라우저 시험이 받쳐 줘요. 새로고침한 탭은
  Web Locks 락을 놓으므로 새 호출이 막히지 않아요(R42). 회로가 다시 만들어지지 않으니 두 번 적용될 수도 없어요(R76–77).
- **객관 확인**:
  - C-state: 복구 뒤 `privateCounter = round = N+1`, 다음 호출 뒤 `N+2`예요. `pending()`은 `null`이에요.
  - C-human: 새로고침 말고는 사람 조치가 없어야 해요. 확인 대화상자도 없어야 해요.
  - C-time: `T_next ≤ T_recover + T_call`이에요. `T_recover`는 indexer 조회 한 번(수 초 이하)이고, 기준선은 `T_next ≤ 1.5 × T_call`이에요.
  - 보수적 도구와의 차이: 상대가 결과 확인을 사람에게 넘기면 C-human에서 지고, 확인될 때까지 막으면 `T_next`가 더 길어질 것으로 봐요.

## 장면 2. 증명하는 동안 탭을 닫았다가 다시 열기 ("never sent")

- **사전 조건**: 장면 1과 같아요. `privateCounter = round = N`이에요.
- **중단과 시점**: ①prove가 진행 중이거나 ②지갑에 넘기는 중, 즉 ③submit **전**에 탭을 닫거나 새로고침해요.
  devnet에서는 증명이 수 초에서 수십 초 걸리므로 사용자가 기다리다 닫는 일이 흔해요.
- **후속 조치**: 페이지를 다시 열고 `recover`를 부른 뒤 `increment`를 다시 눌러요.
- **기대 결과**: entry는 `prepared`에서 멈춰 있어요(R23). 표의 규칙대로 node가 받은 적이 없다고 보고 `unsent`로 지워요(R34).
  남은 tx가 없으니 기다릴 대상도, `PendingCallError`를 낼 이유도 없어요(R40은 `pending`일 때만 적용돼요).
  새 호출은 저장된 상태 N에서 바로 만들어져요. R86–87의 "before it is sent" reload 시험이 이 경우예요.
- **객관 확인**:
  - C-state: 복구 뒤 `privateCounter = round = N`(아무것도 적용 안 됨), 다음 호출 뒤 `N+1`이에요. 체인에서 `round`가 N+2로 뛰는 일이 없어야 해요.
  - C-human: 다시 누르는 것 말고는 사람 조치가 없어야 해요.
  - C-time: `T_next ≤ 1.2 × T_call`이에요. 복구가 indexer를 기다리지 않아요.
  - 보수적 도구와의 차이: 상대가 "아직 끝나지 않은 호출이 있다"며 막거나 묻는다면, 보낸 적 없는 tx 때문에 사람이나 시간을 쓰게 돼요.

## 장면 3. 제출 순간 브라우저 강제 종료, node는 tx를 못 받음 ("crash at submit, resubmit")

- **사전 조건**: 장면 1과 같아요. 지갑은 재시작 뒤 다시 동기화된다고 가정해요(L30–31). TTL과 skew 마감 전에 다시 열어요
  (counter는 600 s, L22).
- **중단과 시점**: ③submit 직전에 `sent`가 기록된 **바로 뒤**, node에 전달되기 **전**에 브라우저 프로세스가 죽어요(SIGKILL, OOM, 노트북 덮개 닫힘으로 끊김 등).
  체인에는 아무것도 없지만 기기에는 tx 바이트가 든 `sent` entry가 있어요(R24–25).
- **후속 조치**: 브라우저를 다시 열고(1–2분 안), 지갑을 다시 연결하고, 앱이 `recover`를 불러요.
- **기대 결과**: entry는 `sent`이고, 체인에서는 보이지 않으며, 아직 마감 전이에요. 그래서 **같은 바이트를 다시 제출**하고 지켜봐요
  (R37). 회로를 다시 만들지 않으므로 이중 적용이 없어요(R76–77). tx가 들어가면 `applied`이고 다음 상태가 저장돼요(R35).
  L31은 devnet에서 지갑이 다시 동기화된 뒤 같은 바이트 재제출이 성공했다고 적고 있어요. R87의 "SIGKILL of the browser right after submit"
  시험과 R84의 SIGKILL 다중 프로세스 시험이 받쳐 줘요. 쓰기의 내구성은 브라우저 kill 상황에서 확인됐어요(L28).
- **객관 확인**:
  - C-state: 복구가 끝나면 `round = privateCounter = N+1`이에요(사용자가 원래 의도한 증가 한 번). 체인 `round`가 N+2가 되면 실패예요(이중 적용).
  - C-human: 브라우저를 다시 열고 지갑을 다시 연결하는 것 말고는 사람 조치가 없어야 해요. "그 호출이 들어갔나요?" 같은 판단을 사람에게 묻지 않아야 해요.
  - C-time: 다시 연 뒤 첫 `increment` 성공까지 `T_next ≤ T_resubmit + T_call ≈ 2 × T_call` 이내예요. 마감(600 s)까지 기다리지 않는다는 것이 핵심이에요.
  - 보수적 도구와의 차이: 상대는 결과를 모르는 tx에 대해 마감까지 막거나 사람에게 물을 수 있어요. official-best-real은 같은 바이트를 다시 보내 불확실성을 몇 초 안에 없애요.
  - 주의(공정성): 지갑이 그사이 같은 DUST를 다른 곳에 쓰면 재제출이 실패하고 `expired`로 끝나요(L31–32). 장면 조건에서 그런 사용은 빼요.

## 장면 4. 호출이 날아가는 중에 다른 기기로 옮기기 ("move mid-call")

- **사전 조건**: 기기 A(브라우저 프로필 1)에서 `privateCounter = round = N`이에요. 기기 B(다른 브라우저 컨텍스트 또는 프로필)에는 이 psid의 상태가 없어요.
  저장소 암호는 지갑 seed에서 나오므로 B에서도 만들 수 있어요(L9). 한 번에 한 기기만 쓴다는 규칙을 지켜요(L3–5).
- **중단과 시점**: A에서 `increment`의 ③submit이 끝난 뒤, ④블록 포함이나 ⑤store **전**에 사용자가 A에서 `exportBundle`을 하고(R63)
  A를 닫아요(배터리 방전, 퇴근 등). tx는 A가 닫힌 뒤 블록에 들어가요.
- **후속 조치**: B에서 `importBundle(psp2, bundle, { password, conflictStrategy: 'error' })` → `durable.recover(...)`(R64) → `increment`를 해요.
- **기대 결과**: 번들에는 상태, 진행 중인 entry, 서명 키가 함께 들어가요(R63, R21). B의 recover는 `sent`, 체인에 있음, 성공을 보고
  `applied`로 다음 상태를 저장해요(R35). 이는 "번들을 import한 다른 기기가 저장한다"는 보장(R74–75)과 R87의
  "a move to a second browser context in mid-call" 시험에 해당해요. B에는 기존 상태가 없으므로 `'error'` 전략이 충돌하지 않고,
  `'overwrite'`의 위험(L6)도 피해요.
- **객관 확인**:
  - C-state: B에서 복구 뒤 `privateCounter = round = N+1`, B의 다음 호출 뒤 `N+2`예요. A는 다시 쓰지 않아요(L3–5를 지키는지 기록해요).
  - C-human: export와 import(장면에 적힌 이동 절차) 말고는 사람 조치가 없어야 해요. 진행 중이던 호출을 사람이 따로 해결하거나 확인하지 않아야 해요.
  - C-time: import 완료부터 B의 첫 호출 성공까지 `T_next ≤ 1.5 × T_call`이에요.
  - 보수적 도구와의 차이: 상대가 진행 중인 entry를 옮기지 못하거나, 새 기기에서 결과가 불확실하다며 막으면, B에서 상태가 하나 모자라거나 사람이 개입해야 해요.

---

## 일부러 뺀 장면(공정성을 위해 적어 둠)

다음 경우는 문서가 스스로 약하다고 밝힌 영역이라 이 편의 장면에서 뺐어요. 반대편 장면 집합에서 다루는 것이 맞아요.
두 기기 동시 사용(L3–6), export 없이 저장소가 지워지는 경우(L7–9), node나 indexer가 오래 내려간 경우(최대 600 s 막힘, L20–23),
`watchMs` 없이 indexer가 멈춰 탭이 락을 잡고 있는 경우(L41–44), 라이브러리 밖에서 쓰는 경우(L45–48), OS 전원 차단(L27–29),
브라우저 지갑(DApp connector)이 실제로 붙은 실행. 마지막 항목은 L35–37에 따라 시험된 적이 없어서, 장면 1–4를 브라우저에서 돌리면
그 자체로 처음 검증하는 것이에요.
