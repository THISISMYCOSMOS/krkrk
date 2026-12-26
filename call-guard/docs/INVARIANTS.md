# call-guard 불변 조건 (0.1.0-rc2: rc1 + 12/20 검토 반영 + 2차 필수 2·5 + T10 I21 탈출구 + T10 2차 프로세스 간 파일 일지 + F2 값 범위 I26 + rc4 계정 범위 I27, 2026-12-20; 0.1.1 문장: I28–I35 새로, I5·I9·I18⑤·I19·I22·I23·I27 고침; 0.1.1-rc1 코드: I28–I36, FABLE-81654d1의 I32 조임·I28-1b; B 묶음 코드: I37 새로, I13·I18·I22·I23·I34·I35 더함; Fable 검토 G 고침: I38–I46 새로, I20·I21·I23·I32·I37 더함; A16·`watch` 고침 2026-12-21: I32 (다) 새로, I36·I41 고침; 적대적 E2E 고침 2026-12-21(S7): I14·I31·I35 고침, I13·I38 더함; 적대적 검토 고침 2026-12-22(S8): I47 새로, I35 다시 씀, I4·I6·I13·I14·I31·I42 더함; R7 2026-12-23: I50 새로, I47·I13·I18·I35 고침)

> 판 이름: 이 문서에서 "0.1.0-rc1"은 **처음 꾸린 rc1**(T10 이전 코드)을 말해요. F(`f227fd1`)의 꾸러미도 같은 `0.1.0-rc1` 이름이었고, 그 사이에 여기 적은 구멍들을 고쳤어요. 이름이 겹치지 않게 F2부터 `0.1.0-rc2`예요(Fable F 권장 2).

> **0.1.1 문장(2026-12-20), 0.1.1-rc1 코드에 들어왔어요:** Astra 커밋 `4fbb9c4`·`8229cb2`의 반례를 Fable이 검토하고(프로젝트 파일 `krkrk-watch/FABLE-4fbb9c4.md` 2절, `krkrk-watch/FABLE-8229cb2.md` 3절, 저장소 밖. 판단 표는 [CODEX-ASTRA-TRIAGE-2.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/CODEX-ASTRA-TRIAGE-2.md)), 그 문장을 이 문서에 옮겼어요. 그 뒤 `81654d1` 검토(`krkrk-watch/FABLE-81654d1.md` 3절)로 I32를 조였어요(`drop`도 저장값을 확인, `resolve`는 잠금 안에서 다시 판정). I28-1b(제출 직전 확인)와 I36(앱을 올릴 때의 전제)도 더했어요. I28–I36은 새 조건이고, I5·I9·I18 남은 틈 ⑤·I19·I22·I23·I27은 문장을 고쳤어요. 코드는 0.1.1-rc1(`bd2afb7`)이에요. 각 절의 시험 이름은 그 판의 `npm test` 출력(ok 216줄, not ok 0줄)에서 옮겼어요. "0.1.0 코드" 줄은 고치기 전 동작의 기록이에요.

> **B 묶음(`3d364e0`·`7254dbe`, 판 번호는 아직 0.1.1-rc1):** `callTx`가 자리에 남은 앞 호출을 먼저 정리하고(B1), `reconcile({ deadlineMs, signal })`·`watch()`·`wrap()`·`beforeSubmit` 사건·`open()`·항목의 원장 시대(`era`)가 들어왔어요. 새 조건은 I37 하나예요. I13·I18·I22·I23·I34·I35는 B 묶음 문장을 더했어요(각 절의 "B 묶음" 줄). 문장은 그 커밋의 메시지와 코드 주석(`src/guard.ts`, `src/core/decide.ts`, `src/core/invariants.ts`)에서 옮겼어요. 시험 이름은 `0fdcda5`의 `npm test` 출력(ok 247줄, not ok 0줄)이에요.

> **적대적 E2E 고침(S7, 2026-12-21, 판 번호는 아직 0.1.1-rc1):** 설치한 tgz로 돌린 적대적 E2E(프로젝트 파일 `call-guard-adversarial-e2e-2026-12-21/`, 저장소 밖: `core/FINDINGS.md` F1·F2, `devnet/FINDINGS.md` B1·U4)의 세 가지를 고쳤어요. ① F1: 지갑이 `submitTx` 안에서 거절하면(`Rejected`) `pending`으로 TTL+여유 동안 막히고 `cause`도 없었어요 → I35. ② F2: 제출 뒤 일지 쓰기가 실패했는데(폴더 지워짐) `journal: 'kept'`라고 했어요 → I31. ③ B1: 로컬 devnet을 다시 만들면 제네시스가 같아서, 옛 체인에서 착지한 항목을 `dropped`로 지웠어요 → I14(block 1로 체인 인스턴스를 가림). 고친 뒤 시험 이름은 각 절의 "S7" 줄에 있어요.

> **Fable 검토 G 고침(`39b1e63`·`ada94e7`, 판 번호는 아직 0.1.1-rc1, 변이 주석은 "0.1.1-rc2"):** [FABLE-REVIEW-G.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/FABLE-REVIEW-G.md)의 필수 4건(`open({ id })`의 같은 호출 판정, `open({ phase: 'submitted' })`의 바탕, I37 `force`의 때, 기한에 걸려 안 본 항목의 `journal`)과 코드 쪽 권장을 고쳤어요. 새 조건은 I38–I46 아홉 개예요(문장은 검토서 "새 조건" 절, 검사는 `src/core/invariants.ts`의 `checkForce`·`checkOpened`, `src/guard.ts`의 `invariant(…'I46')`, model). I20·I21·I23·I32·I37에 G 문장을 더했어요(각 절의 "G 고침" 줄). 결과·오류·사건에 `reason`(`SettleReason`) 칸이 생겼어요. 시험 이름은 `e1bf292`의 `npm test` 출력(ok 325줄, not ok 0줄)이에요. **model 30000개와 변이 전체(X49–X65 포함) 다시 돌리기는 아직이에요**(조정자 몫).

> **적대적 검토 고침(S8, 2026-12-22, 판 번호는 아직 0.1.1-rc2):** 설치한 tgz로 돌린 적대적 검토(프로젝트 파일 `call-guard-adversarial-review-2026-12-22/REPORT.md`, 저장소 밖)와 [gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)의 다섯 가지를 고쳤어요. ① REPORT §1: 지갑의 "거절" 뒤 다음 호출이 같은 동작을 한 번 더 보냈어요(지갑이 넘긴 뒤 `Rejected`라고 답하면 항목을 지워서 둘 다 착지) → I35를 다시 썼어요(거절도 항목을 남기고, 다음 호출이 먼저 체인에 물음). ② T3-RESULT: 끊긴 호출을 앱이 짜지 않으면 다시 보낼 길이 없었어요 → 새 I47(일지에 적은 바이트를 TTL 전에 그대로 다시 보냄). ③ REPORT §2 마: 재시작 뒤 못 여는 일지에도 `kept`라고 했어요 → I31 6. ④ REPORT §2 아: 머리가 500인데 block 1을 안 주는 인덱서에서 보낸 호출은 나갈 길이 없었어요 → I14 S8. ⑤ REPORT §2·§3: 앱의 `inspect`가 준 초 단위 TTL로 두 번 보냄, 실제 원장 거래가 `loadSdk().inspect`를 지나는 시험이 없음 → I42 S8, I21 S8. ⑥ 고친 뒤 인수 탐침에서 찾은 것: 넘겨진 거절 호출과 다음 호출의 후보가 같으면 이중 착지가 "이미 저장됨"으로 조용히 지나갔어요 → I35 8(`passedBy`·`passedRefused`, `double-landing`), I1·I2 형식. 고친 뒤 시험 이름은 각 절의 "S8" 줄에 있어요. 결과 표는 [gate3/ACCEPT-S8.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-S8.md)예요.

> **독립 인수 ACCEPTANCE-RC3 고침(2026-12-22, 판 번호는 0.1.1-rc3 그대로):** [ACCEPTANCE-RC3.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3.md)의 guard·시작 길 쪽 실패를 고쳤어요. #1 거절됐다던 호출이 들어간 사실을 표시로 남겨 다음 누름을 한 번 멈춤(I35), #2 거절 뒤 정착 창(I35, I20), #3 거절은 "안 보냄"이 아님(I35), #4 `fastDrop` 없앰(I1), #7 다시 열어 읽을 수 있을 때만 `kept`(I31), 주의 2 자기 `watch()`의 `busy`(I18, I47), #9와 빠진 권고(I23, 시작 길). 잰 값과 남은 것은 [ACCEPT-R3A.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md).

> **이음새 고침(R4, 2026-12-22, 판 번호는 0.1.1-rc3 그대로):** 위 고침과 vault·시작 길 고침을 합친 뒤 남은 틈이에요. 새 조건은 I48 하나예요(다른 망의 저장소를 쥔 guard는 짓기 전에 멈춤). I17(다시 보낼 수 있는 새 호출은 30초 안에 물음), I25·I26(`JournalValueError`가 키 이름을 싣지 않음), I35(portable이 "들어갔다" 표시를 `busy`로 보지 않음)에 문장을 더했고, 일지 비밀번호의 NFC·NFD와 봉투의 `kdf`·`it` 확인은 [JOURNAL-FORMAT.md](JOURNAL-FORMAT.md)에 있어요. I20은 `open()`에도 맞췄어요. 변이 X136–X148, portable 변이 X47·X48.

> **답하지 않는 지갑 고침(R5, 2026-12-23, 판 번호는 0.1.1-rc3 그대로):** 독립 인수 2회차([ACCEPTANCE-RC3-R2.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md) N1)와 `70ac09b` 검토가 같은 틈을 찾았어요: 지갑의 `submitTx`가 답하지 않으면 거래가 착지했어도 `callTx`가 끝나지 않고 잠금을 쥐고 있었어요. 새 조건은 **I49** 하나예요(`submitTx`가 언젠가 답한다고 가정하지 않음: 기다리는 동안 다른 탭에 필요한 잠금을 쥐지 않고, 체인을 함께 보고, 끝이 있음). 잠금이 둘이 됐어요(I18 R5). I35에 "다시 보내기의 거절·늦은 거절은 사람에게 알린 거절이 아님"(CE1)과 앞 호출을 결과에 싣기(CE1b)를, I14에 block 1이 없는 망에는 보내지 않기를, I31에 기다리는 사이 지워진 항목을 다시 쓰기를 더했어요. 모델의 예외 둘(`untold`, `racedAway`)을 좁혔어요. 변이 X149–X170.

> **두 번 보냄 막기와 검토 권고(R7, 2026-12-23, 판 번호는 0.1.1-rc3 그대로):** 새 조건은 **I50** 하나예요(들어갔는데 아무도 못 들은 요청을 같은 요청으로 다시 보내지 않음). I47을 고쳤어요: 다시 보낸 것을 지갑이 거절해도 끝이 아니라, 다음 누름이 같은 바이트를 이어 보내요(전에는 지갑을 열어도 약 12분 막혔음). I13(`noResend`·`tx`·`req`), I18 R5(옛 판 탭), I35(`landed` 표시가 두 가지가 됨)의 문장을 맞췄어요. 기다리는 사이 사라진 앞 호출은 체인 시간이 TTL + 여유를 넘긴 뒤에만 `dropped`라고 해요(I1). 변이 X171–X198.
>
> **거절된 요청과 계정(R10, 2026-12-23, 판 번호는 0.1.1-rc3 그대로):** 독립 검토가 찾은 것이에요. 새 조건은 없어요. I47을 고쳤어요: 지갑이 거절한 요청은 **같은 요청을 다시 누른 것만** 이어 보내고, 다른 요청은 그것을 거절된 호출로 지나가요. I52의 "기기마다 하나"를 "기기와 지갑 계정마다 하나"로 바로잡았고, I51·I53에 적지 않았던 전제를 적었어요. 변이 X200–X217, B50–B62, portable X52–X56.
>
> **시작 길의 백업(R8, 2026-12-23, 판 번호는 0.1.1-rc3 그대로):** 새 조건은 **I51·I52·I53** 셋이고, guard가 아니라 시작 길(`start/backup.ts`)의 조건이에요. 파일과 판정은 `portable` 그대로라 V-I 조건(CONTRACTS 8절)은 바뀌지 않았어요. I50까지의 문장도 그대로예요.

> **계약 배포(2026-12-24, 판 번호는 0.1.1-rc3 그대로):** 새 조건은 **I60–I65** 여섯이고 시작 길(`start/deploy.ts`)의 조건이에요. 새 엔진은 없어요: 배포 하나는 따로 둔 guard의 호출 하나라, 일지의 순서·체인 판정·다시 보내기·무응답 지갑·탭·계정·망은 I1–I50 그대로예요. I54–I59는 다른 작업의 번호예요.
>
> **어느 기기에서든 한 번, 그리고 거절된 배포(2026-12-24, 판 번호는 0.1.1-rc3 그대로):** 새 조건은 **I70–I73** 넷이에요. I70–I72는 앱이 회로에 `once()`를 넣었을 때만 있고, I73은 `cg.deploy`의 거절된 배포예요. guard(`src/`)와 일지 형식은 바뀌지 않았어요. 배포 기록의 `txIds`에 두 거래의 번호가 함께 들 수 있어요. I66–I69는 다른 작업의 번호예요.

> **관리 서명 키 교체(2026-12-24, 판 번호는 0.1.1-rc3 그대로):** 새 조건은 **I100–I103** 넷이고 시작 길(`start/authority.ts`)의 조건이에요. 일지와 guard를 쓰지 않아요: 어느 키가 맞는지는 계약의 `maintenanceAuthority`가 체인에 보여 주고, 그 안의 횟수(`counter`)가 두 번 바꾸는 것을 막아요. 잃을 수 있는 것은 키 하나뿐이에요.
>
> **저장 직후의 전원 끊김, 앱의 덮어쓰기, 자동 백업(2026-12-24, 판 번호는 0.1.1-rc3 그대로):** 새 조건은 **I80–I84**와 **I90–I93**이에요. 일지 형식과 guard의 판정은 바뀌지 않았어요.

**두 가지를 같은 무게로 봐요(R7).** 이 목록이 막으려는 사고는 둘이에요: 들어간 호출의 비공개 상태를 **잃는 것**, 그리고 사람이 한 번 원한 일이 **모르게 두 번 들어가는 것**. 예전 문장은 앞의 것을 먼저 놓았지만, 지금부터는 어느 쪽도 다른 쪽을 막으려고 내주지 않아요. 두 번째를 보는 조건은 I35(거절됐다던 호출), I45(호출마다 한 번 넘김), I47(같은 바이트만 다시), I50(새로 고친 뒤의 같은 요청)이에요.

이 문서는 call-guard가 **언제나** 지켜야 하는 조건을 적어 둔 목록이에요. 코드 검토는 이 목록을 기준으로 해요. 바꾸는 코드가 어느 조건에 닿는지 적고, 그 조건을 지키는 근거(시험, 실행 중 검사, 또는 왜 기계로 못 보는지)를 같이 내요.

## 표기

- `e`: 일지 항목(`JournalEntry`). `e.phase ∈ {reserved < built < submitting < submitted}`.
- `pre(e)`: `e.phase ∈ {reserved, built}` (제출 전).
- `o`: 관측(`Observation`). 제출 전이면 `o = {pre, ownerAlive}`, 제출 뒤면 `o = {chain, storedHash}`. 둘 다 `o.scope`(guard의 계정, `GuardOptions.scope`, 없으면 ⊥)를 같이 가져요(I27).
  - `o.chain.ok = false`: 답 없음(멈춤·시간 초과·오류). `o.chain.ok = true`: 명시적인 답 `{time, found, network}`. `found = null`은 "이 번호들은 없다"는 명시적 빈 답이에요. `time`은 조회 전 요청(R1), `found`·`network`는 조회 요청(R2)에서 와요(I1, I14).
- `d = decide(e, o, m)`: 판정. `d.action ∈ {none, delete, save}`, `m`은 TTL 여유(기본 120초).
- `S(k)`: 비공개 상태 저장소에 지금 있는 값, `h(x) = stateHash(x)`.
- `J(k)`: 일지 저장소에 키 `k`로 **지속 저장된** 항목(없으면 ⊥).
- `landedSE(t)`: 체인이 거래 `t`를 `SucceedEntirely`로 기록함.
- 사건 순서는 `A ≺ B`("A가 끝난 뒤 B가 시작")로 적어요.

검사 방법 칸의 이름:
- **2proc** `test/twoproc/twoproc.ts`(실제 OS 프로세스 둘, 같은 파일 일지 폴더·저장소·가짜 체인; 동시 `callTx`, 동시 `reconcile`, `callTx` 중 `reconcile` 각 50회)와 그 재현 `test/twoproc/repro-*.ts`, `test/journal-xproc.unit.ts`
- **prop** `test/invariants.prop.ts` A부(decide 성질, 각 3000회)
- **model** 같은 파일 C부(고정 시나리오 4개 + 무작위 시나리오 3000회, 매 단계 뒤 검사. 실제 `indexerChain`을 가짜 GraphQL 위에서 써요. 끊김은 "그 자리에서 영원히 멈추고 프로세스 죽음" 또는 "그 자리에서 예외")
- **reg** 같은 파일 B부(이번에 찾은 구멍의 회귀 시험)
- **runtime** `src/core/invariants.ts`의 검사. 어기면 `InvariantError`를 던지고, 그 뒤 아무것도 바꾸지 않아요.
- **unit** 기존 `test/*.unit.ts`

## 목록

| ID | 한 줄 |
|---|---|
| I1 | 체인의 증명 없이는 일지를 버리지 않아요 **(12/20 읽기 순서·즉시 삭제 고침)** |
| I2 | 시작 때와 다른 저장 상태를 덮어쓰지 않아요 |
| I3 | 바이트가 노드로 가기 전에 일지가 지속 저장돼 있어요 **(12/20 파일 fsync)** |
| I4 | 거래 번호와 TTL은 제출 전에 일지에 적혀 있어요 |
| I5 | 일지 삭제 전에 저장이 끝나 있어요 **(12/20 `resolve`까지; 0.1.1: 삭제 실패는 `stored`를 바꾸지 않음, I31)** |
| I6 | (계약, 비공개 상태 id)마다 열린 항목은 많아야 하나예요 **(T10 2차: 프로세스 사이 빈 파일 창 닫음; S8: 자리 키에 대해서, 거절된 호출의 옆 항목은 따로)** |
| I7 | 체인이 답하지 않으면 상태도 일지도 바뀌지 않아요 |
| I8 | 자동 저장은 `SucceedEntirely`에서만 해요 |
| I9 | 일지 덮어쓰기·삭제는 같은 항목 id일 때만 해요 **(T10 2차: 파일 저장소도 프로세스 사이 원자적; 0.1.1: id를 확인 못 하면 바꾸지 않음, I33 나)** |
| I10 | TTL 없는 거래는 보내지 않아요 |
| I11 | `resolve`는 체인이 착지를 보여 줄 때만 받아요 |
| I12 | 단계는 앞으로만 가요 |
| I13 | 한 번 적은 거래 번호·TTL·해시는 바뀌지 않아요 **(B 묶음: 원장 시대도; S7: 체인 인스턴스 `origin`도; S8: 거절 표시·자리·바이트도, 다시 보낸 횟수는 늘기만)** |
| I14 | 다른 망(또는 같은 제네시스로 다시 만든 망)에서 제출된 항목은 자동으로 지우지 않아요 **(12/20 제네시스 캐시 고침; 12/21 S7 block 1로 체인 인스턴스, B1; 12/22 S8 block 1 없는 인덱서, REPORT §2 아)** |
| I15 | `decide`는 전역·결정적·순수 함수예요 |
| I16 | 일지에는 평문 비공개 상태가 남지 않아요 |
| I17 | `retryAfterMs`는 `pending`일 때만 있고 0 이상이에요 **(T10 2차: 깨진 TTL도 지킴; R4: 다시 보낼 수 있는 새 호출은 30초 이하)** |
| I18 | 한 비공개 상태를 동시에 정리하는 쪽은 하나뿐이에요 **(새로, 구멍 고침; T10 2차: 파일 일지면 프로세스 사이도; 0.1.1: 남은 틈 ⑤를 I34 지원 범위로)** |
| I19 | 메모리 속 항목은 일지에 저장된 것보다 앞서지 않아요 **(새로, 구멍 고침; 0.1.1: "남김"은 다시 읽어 확인한 때만, I31)** |
| I20 | 끝난 `callTx`는 살아 있는 예약을 남기지 않아요 **(새로, 일부 구멍 남음)** |
| I21 | 모든 항목에는 빠져나갈 길이 있어요 **(새로, 16진수 길은 막음, 손상된 항목은 12/20 `discard(key, { force: true, reason })`)** |
| I22 | 사건(`onEvent`)은 이미 저장된 사실만 알려요 **(새로; 0.1.1: 일지 삭제 여부는 `journal` 칸, I31)** |
| I23 | 한 항목의 실패가 다른 항목의 정리를 막지 않아요 **(새로, 12/20 고침; 0.1.1: 잠금 안 재조회 실패도 `offline`, I33 가)** |
| I24 | 체인이 답하고 TTL+여유가 지나면 사람 몫만 남아요 **(새로)** |
| I25 | 평문 비공개 상태는 오류·사건으로 guard 밖에 나가지 않고, 호출자가 쥔 객체는 일지 상태와 이어져 있지 않아요 **(새로, 2차 필수 2)** |
| I26 | 일지에 적거나 해시로 비교하는 비공개 상태는 코덱이 정확히 되살리는 값뿐이에요(범위 밖이면 보내지 않음) **(새로, Fable F 필수 1)** |
| I27 | 다른 계정(`scope`)의 항목은 이 계정 저장소에 저장하지도, 지우지도 않아요 **(새로, rc4, Fable 분류 A11; 0.1.1: `scope` 없는 항목도 "다른 계정", I29)** |
| I28 | `scope` 있는 guard는 "지금 계정"이 `scope`와 같을 때만 비공개 상태 저장소를 읽고 써요 **(새로, 0.1.1-rc1, Astra 4fbb9c4 반례 1; I28-1b 제출 직전 확인, FABLE-81654d1)** |
| I29 | 소유자 미상(`scope` 없는) 항목은 `scope` 있는 guard가 저장·삭제·`resolve`하지 않아요 **(새로, 0.1.1-rc1, Astra 4fbb9c4 반례 2)** |
| I30 | 정리 단계의 실패는 끝난 결과를 바꾸지 못해요 **(새로, 0.1.1-rc1, Astra 8229cb2 경로 1)** |
| I31 | `stored`는 체인 착지와 기기 저장만 말하고, 일지 정리는 따로 말해요 **(새로, 0.1.1-rc1, 경로 2·3; 12/21 S7 `callTx`의 `kept`도 다시 읽고, F2; 12/22 S8 재시작 뒤 못 여는 일지는 `kept` 아님, REPORT §2 마)** |
| I32 | 사람의 결정은 그 사람이 본 항목과 저장값에, 지금도 사람이 정할 일일 때만 적용돼요 **(새로, 0.1.1-rc1, 경로 4; FABLE-81654d1로 조임)** |
| I33 | 읽지 못한 것은 "없음"이 아니에요 **(새로, 0.1.1-rc1, 경로 5 + 가정 4-1)** |
| I34 | 잠금을 잃은 쪽은 더 쓰지 않아요 **(새로, 0.1.1-rc1, 가정 4-3)** |
| I35 | "보내지 않았다"는 제출 전임이 확인된 오류에만 붙어요 **(새로, 0.1.1-rc1, 예제 분기; 12/21 S7 지갑의 명시적 거절도, F1; 12/22 S8 거절도 항목을 남기고 다음 호출이 먼저 물음, REPORT §1)** |
| I36 | 형식이 바뀐 상태 위에 옛 후보를 쓰지 않아요 **(새 전제, 0.1.1-rc1, 코어 옵션 없음, FABLE-81654d1)** |
| I37 | 다른 원장 시대의 답으로는 제출된 항목을 버리지 않아요 **(새로, B 묶음 B8; G: `force`는 I38)** |
| I38 | I37의 `force`는 이른 버림이 아니에요 **(새로, G 필수 3)** |
| I39 | `callTx`·`open`의 자리 정리(B1)는 `reconcile()`의 한 걸음과 같아요 **(새로, G; B1 코드의 문장화)** |
| I40 | 기한·중단은 판정을 바꾸지 않고, 본 것만 말해요 **(새로, G 필수 4·권장 6)** |
| I41 | `watch()`는 스스로 정하지 않아요 **(새로, G; B1 코드의 문장화)** |
| I42 | `open()`이 쓴 항목은 `callTx`가 쓴 항목과 같은 조건을 지켜요 **(새로, G 필수 1·2, 권장 1·4)** |
| I43 | `wrap()`은 새 제출 길을 만들지 않아요 **(새로, G 권장 3)** |
| I44 | `stored`가 정해진 뒤 `callTx`는 던지지 않아요 **(새로, G 권장 2)** |
| I45 | `beforeSubmit`은 지속된 `submitting` 뒤, 제출 앞에, 호출마다 많아야 한 번이에요 **(새로, G 권장 9)** |
| I46 | guard 하나의 era는 사는 동안 하나예요 **(새로, G 권장 5)** |
| I47 | 다시 보내는 것은 일지에 적은 그 바이트뿐이고, TTL 전에, 거절됐다고 알리지 않은 호출만이에요 **(새로, S8, T3-RESULT; R7: 지갑의 거절은 끝이 아님; R10: 거절된 뒤에는 **같은 요청을 다시 누른 것만** 이어 보냄)** |
| I48 | 자기 망을 아는 저장소가 다른 망이라고 하면 guard는 아무것도 예약·증명·전송하지 않아요 **(새로, R4, ACCEPTANCE-RC3 #9)** |
| I49 | 지갑의 `submitTx`가 언젠가 답한다고 가정하지 않아요: 기다림에는 끝이 있고, 다른 탭에 필요한 잠금을 쥐지 않아요 **(새로, R5, ACCEPTANCE-RC3-R2 N1)** |
| I50 | 들어갔는데 아무도 결과를 못 들은 요청은, 같은 요청을 다시 눌러도 한 번 멈추고 알려요 **(새로, R7; `holdUntold`, 기본 켬)** |
| I51 | 백업 파일이 담지 못한 것은 반드시 말하고, 저장된 것이 마지막 파일에 다 없으면 앱에 알려요 **(새로, R8, 시작 길)** |
| I52 | 복구 코드는 기기와 지갑 계정마다 하나이고, 파일과 함께만 생기며, 기기의 암호화된 저장소와 화면 밖에는 없어요 **(새로, R8, 시작 길)** |
| I53 | 복구는 새 데이터나 갈라진 데이터를 덮지 않고, 결과마다 권고는 하나이며, 끊긴 복구는 끝날 때까지 말해요 **(새로, R8, 시작 길)** |
| I54 | 넘기기 전에 그만둔 요청은 절대 보내지 않고, 이미 넘긴 요청은 그만뒀다고 말하지 않아요 **(새로, X2)** |
| I55 | 끊긴 호출의 회로가 돌려준 값은 저장된 뒤 그대로 돌려주고, 못 주면 까닭을 말하며, 다른 곳으로 새지 않아요 **(새로, X2)** |
| I56 | 비공개 상태가 없는 호출은 다른 요청끼리 막지 않고, 끊긴 같은 요청은 모르고 두 번 보내지 않으며, 저장소에는 아무것도 쓰지 않아요 **(새로, X2)** |
| I60 | 배포는 주소·서명 키·첫 비공개 상태·거래 번호·TTL·바이트가 지속 저장된 뒤에만 지갑에 넘겨요 **(새로, 배포, 시작 길)** |
| I61 | 들어간 배포의 서명 키와 첫 상태는 저장소에 있거나 배포 기록에 온전히 있고, 있던 것을 덮지 않아요 **(새로, 배포, 시작 길)** |
| I62 | 체인에 보이기 전에는 저장소에 아무것도 넣지 않고, 안 들어간 배포는 아무것도 남기지 않아요 **(새로, 배포, 시작 길)** |
| I63 | 결과를 못 들은 배포가 있으면 모르게 새 배포를 보내지 않아요 **(새로, 배포, 시작 길)** |
| I64 | 백업은 배포를 담거나 못 담았다고 말하고, 복구한 배포도 같은 규칙으로 끝나요 **(새로, 배포, 시작 길)** |
| I65 | 체인이 보여 준 계약만 배포됐다고 말하고, 비밀은 밖으로 나가지 않아요 **(새로, 배포, 시작 길)** |
| I66 | 끊긴 복구가 서명 키를 아직 못 가져온 계약에는 참여하지 않아요 **(새로, 배포와 복구, 시작 길)** |
| I70 | `once()`를 쓴 요청은 계약 하나에서 비밀과 이름마다 한 번만 들어가고, 원장에는 해시만 남아요 **(새로, `once`, 계약과 시작 길)** |
| I71 | 증명하기 전에 원장을 보고, 실패하면 다시 봐요. 끝났다는 말은 원장이 보여 줄 때만 해요 **(새로, `once`, 시작 길)** |
| I72 | 읽을 수 없는 원장은 끝났다는 뜻도, 막을 까닭도 아니에요. 비밀은 밖으로 나가지 않아요 **(새로, `once`, 시작 길)** |
| I73 | 지갑이 거절한 배포를 같은 기기에서 또 누르면 같은 계약을 이어 가요 **(새로, 배포, 시작 길)** |
| I80 | 저장소가 받은 값은 엄격 내구성으로 둘째 자리에 먼저 적혀요 **(새로, 사본, vault와 시작 길)** |
| I81 | 저장소가 제 사본보다 뒤로 갔거나 흔적 없이 비었으면 사본이 돌아와요 **(새로, 사본, vault)** |
| I82 | 사본 없이 일부러 쓴 값은 더 새것이고, 사본으로 덮지 않아요 **(새로, 사본, vault)** |
| I83 | 앱은 자기가 읽지 않은 저장된 상태를 덮어쓸 수 없어요 **(새로, 앱 보기, vault)** |
| I84 | 앱이 바꾼 값의 바로 앞 값은 남아 있고, 되돌리기는 마지막 변경에만 돼요 **(새로, 앱 보기, vault)** |
| I90 | 켠 자동 백업 파일이 저장된 것보다 뒤지면 다시 쓰거나 말해요 **(새로, 자동 백업, 시작 길)** |
| I91 | 지갑에 넘기기 전에 그 요청이 자동 백업 파일에 들어가요. 정해진 시간만 기다려요 **(새로, 자동 백업, 시작 길)** |
| I92 | 이 기기가 마지막으로 쓰지 않은 파일은 덮어쓰지 않아요 **(새로, 자동 백업, 시작 길)** |
| I93 | 파일 권한은 사람이 누를 때만 물어요 **(새로, 자동 백업, 시작 길)** |
| I100 | 새 관리 서명 키는 교체 거래를 넘기기 전에 저장돼 있어요 **(새로, 키 교체, 시작 길)** |
| I101 | 저장된 관리 서명 키는 체인이 새 키를 보여 줄 때만 바뀌어요 **(새로, 키 교체, 시작 길)** |
| I102 | 가던 새 키는 자리를 잡았거나 그 거래가 다시는 들어갈 수 없을 때만 지워요 **(새로, 키 교체, 시작 길)** |
| I103 | 체인이 받지 않는 키로는 교체를 보내지 않고, "바뀌었다"는 체인만 말해요 **(새로, 키 교체, 시작 길)** |
| I110 | 노드가 거절한 호출은 지우지 않고, 다시 보내지 않고, 다음 요청을 막지 않아요 **(새로, 노드 거절)** |
| I120 | 지갑이 잡아 둔 코인을 풀라는 말은, 아무도 더는 보낼 수 없는 거래에만 해요 **(새로, 안 보낸 거래)** |
| I130 | 한 거래로 묶은 호출은 준 순서대로 전부 반영되거나 하나도 반영되지 않아요 **(새로, 묶음)** |
| I140 | 되찾을 것이 없거나 빠진 백업 파일은, 빠진 것을 말하지 않고는 만들지 않아요 **(새로, 인수 검증)** |
| I141 | 끊긴 요청의 소식은 누른 순서로 오고, 어느 누름인지 말해요 **(새로, 인수 검증, 시작 길)** |
| I142 | 회로가 막은 요청은 다시 보내라고 하지 않아요 **(새로, 인수 검증, 시작 길)** |
| I143 | 잘못 누른 "처음 참여"는, 그 뒤 아무 일도 안 했을 때만 백업으로 되돌아와요 **(새로, 인수 검증, 시작 길)** |
| I144 | 백업에 실려 간 열린 요청은 새 기기에서도 그 요청이에요. 파일에 못 담은 것은 까닭과 함께 말해요 **(새로, 인수 재확인)** |
| I145 | "안 들어갔어요"는 확인하거나 다음 요청이 들어갈 때까지 다시 말해요 **(새로, 인수 재확인, 시작 길)** |
| I146 | 복구가 정한 요청의 결과는 그 화면에서 말해요 **(새로, 인수 재확인, 시작 길)** |
| I150 | 체인이 통째로 실패했다고 적은 호출은 스스로 놓아줘요. 일부라도 남았을 수 있으면 사람 몫이에요 **(새로, T3 rc3 미통과)** |
| I151 | 지갑이 거절한 호출은 표시와 함께 그 상태의 백업에 실려요. 다 못 실으면 그 상태를 안 실어요 **(새로, T3 rc3 미통과)** |
| I152 | 백업에 실려 온 열린 호출의 바이트는 이 기기에서 **같은 요청을 다시 누를 때만**, 적힌 그대로 나가요 **(새로, T3 rc4 뒤)** |
| I160 | 계정마다 복구 코드로 열쇠를 한 번만 만들고, 그 열쇠는 기기 밖으로 못 나가요 **(새로, 0.2.0, 백업 먼저)** |
| I161 | 백업이 준비되기 전에는 새 요청도 결제도 보내지 않아요. 이미 가던 요청은 막지 않아요 **(새로, 0.2.0, 백업 먼저)** |
| I162 | 요청은 그것을 담은 백업이 쓰인 뒤에만 지갑에 가요. 늦으면 늦었다고 말해요 **(새로, 0.2.0, 백업 먼저)** |
| I163 | 다른 기기가 이어 쓰는 백업은 덮어쓰지 않고, 그때는 보내지도 않아요 **(새로, 0.2.0, 백업 먼저)** |
| I164 | 저장소에서 받은 백업은 그 자리에 쓰인 것일 때만 복구하고, 복구한 기기가 이어 써요 **(새로, 0.2.0, 백업 먼저)** |
| I165 | 코드는 사람이 한 부분을 다시 적어야 확인된 것이에요 **(새로, 0.2.0, 백업 먼저)** |
| I166 | 옛 판에서 온 사람의 백업은 백업으로 쳐요. 빠진 계약이 있으면 치지 않아요 **(새로, 0.2.0, 백업 먼저)** |
| I167 | 두 기기의 값은 어느 요청에서 나왔는지로 비교해요. 값이 같다고 같은 요청으로 보지 않아요 **(새로, 0.2.0, 백업 먼저)** |
| I168 | 들어간 배포의 표시 때문에 같은 자리의 가던 요청이 백업에서 빠지지 않아요 **(새로, 0.2.0, 백업 먼저)** |
| I169 | 사람이 결과를 들은 요청은 백업에서도 빠져요 **(새로, 0.2.0, 백업 먼저)** |
| I170 | 지갑이 거절한 요청을 다시 누르면 **같은 바이트**가 바로 나가요. 새 거래만 지켜보는 시간을 기다려요 **(새로, 0.2.0)** |
| I171 | 이 사이트가 지갑에 띄우는 승인 창은 한 번에 하나예요. 줄은 늦추기만 하고 막지 않아요 **(새로, 0.2.0, 시작 길)** |
| I172 | 지갑의 답은 그 답이 온 **단계**로 읽어요. 잔액 맞추기는 "보내지 않음", 제출은 절대 그렇게 말하지 않아요 **(새로, 0.2.0, 시작 길)** |
| I173 | 증명 전 점검은 확실할 때만 막고, 길어야 0.5초예요 **(새로, 0.2.0, 시작 길)** |
| I174 | 지갑이 받은 적 있는 요청은, 그것이 들어갈 수 있는 동안 **새 거래**로 만들지 않아요. 같은 바이트를 다시 보내거나 기다려요 **(새로, 0.2.0)** |
| I180 | 예전 저장소에는 이 기기에 그 데이터가 한 번도 없었을 때만, 한 탭이 물어요 **(새로, 옮겨 오기, 시작 길)** |
| I181 | 옮길 때는 서명 키가 먼저, 상태가 나중이에요. 적힌 것은 덮지 않아요 **(새로, 옮겨 오기, 시작 길)** |
| I182 | 옮긴 상태의 자리는 값에서 만들어요: 같은 값을 다시 옮기면 같은 자리예요 **(새로, 옮겨 오기, 시작 길)** |
| I183 | 결제는 넘기기 전에 적어요: 누구에게 얼마를, 어느 거래로. 암호화하고 백업에도 실어요 **(새로, 이체, 시작 길)** |
| I184 | 그 거래가 아직 들어갈 수 있으면 다른 거래를 만들지 않아요. 누를 때마다 같은 거래예요 **(새로, 이체, 시작 길)** |
| I185 | 결제는 눌러야 나가요. 저절로 다시 보내지 않아요 **(새로, 이체, 시작 길)** |
| I186 | 같은 결제 번호로 받는 사람·토큰·금액이 다르면 보내지 않아요. 낸 결제는 계속 낸 결제예요 **(새로, 이체, 시작 길)** |
| I187 | 단계는 부르기 전에 적고, 체인에서 본 것만 끝난 단계예요 **(새로, 이어지는 단계, 시작 길)** |
| I188 | 앞 단계가 끝나야 다음 단계를 불러요 **(새로, 이어지는 단계, 시작 길)** |
| I189 | 다음 단계는 눌러야 가요. 저절로 부르지 않아요 **(새로, 이어지는 단계, 시작 길)** |
| I190 | 지갑이 거절한 단계는 체인에 나타날 시간을 준 뒤에만 지나가요. 인자가 달라도 같아요 **(새로, 이어지는 단계, 시작 길)** |
| I191 | 단계는 앱이 붙인 이름으로 알아요. 끝난 단계가 새 목록의 앞부분과 다르면 아무것도 부르지 않아요 **(새로, 이어지는 단계, 시작 길)** |
| I192 | 유효 시간(TTL)이 거의 지난 거래는 지갑에 승인을 묻지도, 넘기지도 않아요 **(새로, 0.2.0)** |
| I195 | 다른 기기가 이어 쓴다는 것은 기기에 적어 두고, 사람이 눌러야만 끝나요. 두 기기가 함께 쓰는 일은 말없이 생기지 않아요 **(새로, 0.2.0, 백업 먼저)** |
| I196 | 저장소로 백업하는 동안 나간 요청은 봉투에 있거나, 결과가 `backup: 'behind'`라고 말해요. 다른 탭이 쓴 봉투도 같아요 **(새로, 0.2.0, 백업 먼저)** |
| I197 | 백업 때문에 보내지 않을 것이 분명하면 증명과 지갑 창보다 먼저 멈춰요 **(새로, 0.2.0, 백업 먼저)** |
| I198 | 백업을 다른 곳으로 옮긴 기기는 저장소에 남은 봉투에 옛것이라고 적어요 **(새로, 0.2.0, 백업 먼저)** |
| I199 | 요청은 페이지를 연 계정으로만 나가요. 지갑에 지금 계정을 다시 물어요 **(새로, 0.2.0, 시작 길)** |
| I200 | 비공개 상태가 없는 요청도 백업에 실려요. 복구한 기기는 같은 요청을 모르고 두 번 보내지 않아요 **(새로, 0.2.0)** |
| I201 | 요청이 어떻게 됐는지의 기록은 사람에게 말한 뒤에만 지워요. 지우지 못하면 다음에 다시 말해요 **(새로, 0.2.0, 키 교체)** |
| I202 | 관리 키 교체도 넘기기 전에는 끝나거나, 기다린다고 말하고 그만둘 수 있어요 **(새로, 0.2.0, 키 교체)** |
| I203 | 인덱서가 연결만 받고 말이 없으면, 정해진 시간 뒤에 답이 없다고 말해요 **(새로, 0.2.0, 시작 길)** |
| I204 | 앱은 자기가 읽지 않은 서명 키를 덮거나 지울 수 없고, 우리 기록에는 쓸 수 없어요 **(새로, 0.2.0, 앱 보기, vault)** |
| I205 | 파일을 손으로 받는 자리에서 배포, 결제, 단계, 키 교체는 그것을 담은 파일을 받은 뒤에 가요 **(새로, 0.2.0, 시작 길)** |
| I206 | 결과를 앱에 돌려준 뒤에야 "알렸다"고 적어요 **(새로, 0.2.0, 시작 길)** |
| I207 | vault의 제 기록과 이름표도 둘째 자리에 적혀요 **(새로, 0.2.0, vault)** |
| I208 | 사본이 없는 값이 있으면 다시 쓰고, 사람에게 말해요 **(새로, 0.2.0, vault와 시작 길)** |

---

### I1. 체인의 증명 없이는 버리지 않아요

- **형식:** `d = decide(e, o, m)`이고 `d.action = delete ⇒`
  - `pre(e) ∧ ¬o.ownerAlive` (노드에 넘기기 전에 주인이 죽음), 또는
  - `o.chain.ok ∧ found.status = SucceedEntirely ∧ o.storedHash = e.nextHash ∧ e.passedBy = ⊥ ∧ e.passedRefused = ⊥` (이미 저장됨; S8: 거절된 호출과 그것을 지나간 호출은 빼요, I35 8), 또는
  - `o.chain.ok ∧ found = null ∧ o.chain.answer.time > e.ttl + m` (명시적 빈 답, 체인 시간 기준), 또는
  - `o.chain.ok ∧ found.status = FailEntirely ∧ o.chain.answer.time > e.ttl + m`.
  - `callTx` 안에서 노드가 무효로 거절(`isNodeRejection`)하면: **지우지 않고** 전송 오류와 똑같이 체인으로 정해요(TTL+여유 전 `pending`, 그 뒤 명시적 빈 답이면 `dropped`).
  - 시간 단조성: 같은 항목에서 (빈 답 또는 `FailEntirely`)가 시각 `t`에 `dropped`면 `t' > t`에서도 `dropped`, `pending`이면 `t' < t`에서도 `pending`.
  - 읽기 순서(인덱서): 답의 `time`은 거래 조회 **전에** 끝난 요청 R1의 머리 블록 시간 `T1`(높이 `H1`)이고, `found = null`은 R1이 끝난 **뒤에** 시작한 요청 R2에서만 나와요. R2는 같은 요청 안에서 머리 높이 `H2 ≥ H1`과 `H1` 블록 해시가 R1과 같음을 보여야 하고, 아니면 답 없음(던짐)이에요.
- **왜:** 깨지면 체인에 들어간(또는 들어갈) 거래의 새 상태를 잃어요. 되돌릴 수 없는 금액·잔액 유실이에요.
- **읽기 순서 논증:** 거래는 시간이 TTL 이하인 블록에만 들어가요. `T1 > TTL + m`이면 그 거래를 담은 블록(있다면)의 높이는 `H1`보다 작아요. 인덱서는 블록을 순서대로, 블록과 그 거래를 함께 넣고(전제), 한 인덱서의 높이는 줄지 않아요(전제). R2는 R1이 끝난 뒤 시작하니 R2의 모든 칸(조회 포함)은 높이 `≥ H1`에서 풀려요. 그래서 그 블록이 있으면 조회가 봐요. R2 **안의** 칸 순서는 상관없어요. 0.1.0-rc1의 "한 요청" 논증은 틀렸어요: 인덱서가 따라잡는 중이면 같은 요청 안에서 조회가 옛 높이에서, 블록 칸이 새 높이에서 풀려 "빈 답 + TTL+여유 넘은 시간"이 나와 착지한 거래를 버릴 수 있었어요(Fable 검토 필수 1).
- **노드 거절·FailEntirely를 바로 지우지 않는 이유(검토 필수 4):** ① `FailEntirely`는 원장에 재사용 방지 기록을 남기지 않아서(원장 `semantics.rs`), 같은 바이트가 TTL 전에 다시 들어갈 수 있어요. ② 지갑이 안에서 다시 보내면 첫 번째가 이미 들어갔는데 두 번째가 `1010`을 받을 수 있어요. 그래서 둘 다 TTL+여유까지 기다려요. 같은 바이트가 다시 들어가면 인덱서 목록에 `SUCCESS`가 생기고, 읽기는 `SUCCESS`를 먼저 골라요(`FAILURE`보다 우선) → 저장돼요. 기다린 뒤 지울 때 `FailEntirely` 기록(블록 높이)은 `detail`에 남겨요. ③ 이미 블록에 든 거래의 사본을 다시 보내면 노드는 `1010: Invalid Transaction: Custom error: 244`로 답해요. 옛 옵션 `fastDrop: true`는 이 답에 체인을 묻지 않고 항목을 지워서 착지한 상태를 잃었어요(ACCEPTANCE-RC3 #4, devnet 3/3: 체인 +1, 기기 0). **옵션을 없앴고**(0.1.1-rc3), 넘기면 `createCallGuard`가 이유와 함께 던져요(조용히 무시하지 않음).
- **지키는 곳:** `src/core/decide.ts:58-78`(FailEntirely `:66-69`, 빈 답 `:75`), 읽기 순서 `src/chain/indexer.ts` `observe`(머리말에 논증), 노드 거절 `src/guard.ts:272, 286-287`(`isNodeRejection` `src/guard.ts:101`).
- **검사:** prop `I1 delete only with chain proof…`, `I1 time-monotone…`(빈 답과 FailEntirely), `I1 FailEntirely: never dropped before TTL + margin`; reg `indexer: time from R1, lookups+network from R2…`(R2의 머리가 뒤로 감·`H1` 해시 없음·다름 → 던짐, `SUCCESS` 우선, 16진수 아닌 번호 건너뜀); unit `calltx.unit.ts` 6–6d(노드 거절 `pending`→TTL+여유 뒤 `dropped`; 지갑 재시도 1010인데 착지 → `stored`; `fastDrop`을 넘기면 던짐; 1010 244 → `stored`; FailEntirely `pending`, 같은 바이트가 다시 들어가면 `stored`, TTL+여유 뒤 `dropped`), `settle.unit.ts`; runtime `checkDecision`(`src/core/invariants.ts:79`, `src/guard.ts:184`)이 지우기 직전에 다시 봐요. TTL+여유 전 FailEntirely 삭제를 막아요(prop `runtime checkDecision rejects … unsafe decisions`: 그 경우 던짐, TTL+여유 뒤면 받음); model은 **실제 `indexerChain`을 가짜 GraphQL 위에서** 돌리고 매 단계 뒤 "SucceedEntirely로 착지한 거래는 저장 이력에 있거나, 일지에 있거나, 사람이 정했다"를 봐요. 가짜 인덱서는 착지를 최대 60초 늦게 보여 주고(여유 120초가 실제로 필요해짐), **따라잡는 중**(`catchup`: 머리보다 뒤처져 있다가 요청마다 앞으로 감, 같은 요청 안에서 조회는 옛 스냅숏, 블록 칸은 새 머리), FailEntirely 뒤 같은 바이트가 SucceedEntirely로 다시 들어감(`failThenLand`), 지갑 재시도(`retry1010`)를 만들어요. 따라잡는 중 고정 시나리오 3개를 매번 먼저 돌려요.
- **변이 확인(2026-12-20):** ① 시간을 R2(조회와 같은 요청)에서 읽게 바꾸면 고정 시나리오 1번에서 바로 I1 위반(무작위만으로는 20000개 중 5365번째에서 찾음). ② `indexer.ts`와 `look()`을 0.1.0-rc1로 통째로 되돌리면 고정 시나리오 3번(한 번에 따라잡음)에서 I1 위반, 무작위로는 `failThenLand`(목록 첫 항목 `FAILURE`를 고름)에서 12번째에 위반. ③ FailEntirely를 기본에서도 바로 지우면, ④ 노드 거절을 기본에서도 바로 지우면, 각각 무작위에서 I1 위반.
- **예외(사람의 결정, I21):** `discard(key, { force: true, reason })`는 체인 증명 없이 지울 수 있어요. 단 `stuckReason(e)`가 이름을 붙이는 **손상된 항목**(guard가 쓰지 않는 꼴, I21)만이고, 16진수 번호가 하나라도 있으면 체인에 먼저 물어서 답이 없으면 거부, `SucceedEntirely`·`FailFallible`이 보이면 거부(`resolve()`로)해요. 체인이 정할 수 있는 항목에는 쓸 수 없어요(unit `settle.unit.ts` "I21 force refused", prop `I21 force discard…`, model `force` 단계의 "I21/I1 force discard removed an entry reconcile/resolve could settle").
- **남은 틈(문서로만):** 인덱서가 **부하 분산기 뒤에서 높이가 다른 복제본** 여럿이면, R2가 마침 그 요청 도중에 `H1`을 지나며 따라잡는 복제본에 닿을 수 있어요. 머리·`H1` 해시 칸은 `H1`을 지난 뒤, 조회 칸은 그 전에 풀리면 빈 답이 나와요. `H2 ≥ H1`과 해시 확인은 "R2 도중에 `H1`을 지난 복제본"으로 좁힐 뿐 막지는 못해요(GraphQL은 형제 칸 순서를 주지 않음). `indexerUri`를 인덱서 하나(또는 고정 세션)로 두면 없어져요. model은 한 인덱서만 흉내 내요.
- **전제(확정, Fable F 권장 1):** 인덱서는 **확정된(finalized) 블록만** 넣어요. 그래서 인덱서가 보여 준 `SucceedEntirely`(→ `stored`)와 "TTL+여유 넘은 머리 시간"(→ `dropped`의 근거)은 되돌려지지 않아요. 근거(코드 읽기, 2026-12-20): midnight-indexer 태그 `v4.4.0`(`adb2315`)의 `chain-indexer/src/domain/node.rs:36-43`("A stream of finalized [Block]s"), `chain-indexer/src/application.rs:422`(`node.finalized_blocks(highest_block)`가 유일한 블록 원천), `chain-indexer/src/infra/subxt_node.rs:129-136`(`subscribe_finalized_blocks`). 우리가 돌린 이미지는 `indexer-standalone:4.4.101`이라 태그와 정확히 같은 판은 확인하지 못했어요(같은 4.4 줄). 직접 만든 `ChainReader`나 다른 인덱서가 확정 전 블록을 보여 주고 그 블록이 되돌려지면, 착지하지 않은 거래를 `stored`로 저장하거나(I8) 머리 시간이 되돌려져 `dropped`가 틀릴 수 있어요. `DESIGN.md` "판정"의 같은 문단 참고.
- **기계로 못 보는 것:** 거절 판정은 오류 문구(`1010`, `Invalid Transaction`)에 기대요. 문구가 바뀌면 거절이 전송 오류로 떨어져요. 둘이 같은 길(체인으로 정함)이라 판정에는 차이가 없고 오류 문장만 달라요. 인덱서의 두 전제(블록과 거래를 함께 넣음, 높이 단조)는 실제 인덱서에서 시험하지 않았어요.

### I2. 시작 때와 다른 저장 상태를 덮어쓰지 않아요

- **형식:** `d.action = save ⇒ o.storedHash = e.prevHash ∧ o.storedHash ≠ e.nextHash ∧ e.passedBy = ⊥`. 그리고 `outcome = conflict ⇔ (체인 답 있음, 같은 망, found = SucceedEntirely) ∧ ¬(o.storedHash = e.nextHash ? touched(e) = 거짓 : o.storedHash = e.prevHash ∧ e.passedBy = ⊥)`, `touched(e) = e.passedBy ≠ ⊥ ∨ e.passedRefused ≠ ∅`. S8 전에는 `o.storedHash ∉ {e.prevHash, e.nextHash}`였어요. 더한 `conflict`는 `reason: 'double-landing'`이에요(I35 8).
- **왜:** 그 사이 앱이나 다른 기기가 쓴 상태를 지우면, 그 변경을 잃어요.
- **지키는 곳:** `src/core/decide.ts:61-63`. 저장 상태는 체인이 SucceedEntirely일 때 판정 직전에 읽어요(`src/guard.ts:172`).
- **검사:** prop `I2/I8 save only on SucceedEntirely and only over prevHash`; runtime `checkDecision`; model은 앱이 직접 상태를 쓰는 단계(`external`)를 섞고, 저장소 `set`마다 "덮어쓰는 값 = 이 후보가 만들어진 바탕"을 봐요.
- **예외(사람의 결정):** `resolve('store' | {set})`는 개발자가 고른 덮어쓰기라 이 조건 밖이에요. I11이 대신 지켜요.
- **남은 틈(좁힘, T10 2차):** "읽고 판정하고 쓰기"는 비공개 상태 저장소 차원에서 원자적이지 않아요. 같은 프로세스 안은 I18의 `HELD`가, **같은 파일 일지 폴더를 쓰는 다른 프로세스**는 이제 I18의 프로세스 간 `hold`(`<key>.hold`)가 막아요: 한 키의 `settle`은 한 번에 한 프로세스만 해요. 실제 2프로세스 시험 `test/twoproc/twoproc.ts`(덮어쓰기 감지기 포함) 3경우 × 50회를 씨앗 둘로 돌려 둘 다 50/50(`test/logs/twoproc-fixed.txt`, `twoproc-fixed2.txt`). 남는 것: ① 프로세스마다 **다른** 일지 폴더(또는 `hold`가 없는 직접 만든 `JournalStore`)로 같은 비공개 상태 저장소를 쓰면 못 막아요. ② 앱이 guard 밖에서 저장소에 직접 쓰는 경우(`conflict`로 잡히지만 읽기-쓰기 사이 창은 남음). ③ `hold`는 F2부터 쥔 쪽이 `holdStaleMs / 3`마다 시각을 새로 적어요. 그래서 살아 있는 주인의 `hold`는 호출이 아무리 길어도(증명·기다림) 깨지지 않아요. `holdStaleMs`(기본 30분) 동안 새로 적히지 않은 `hold`만 나이로 깨요: 다른 호스트(NFS 등)의 죽은 주인, 재사용된 pid, 그리고 **30분 넘게 멈춘(얼어붙은) 프로세스**. 마지막 경우에 멈춘 주인이 깨어나 계속하면 겹칠 수 있어요(F까지는 같은 호스트의 살아 있는 주인도 30분 뒤 깨졌어요, Fable F 권장 3).

### I3. 바이트가 노드로 가기 전에 일지가 지속 저장돼 있어요

- **형식:** 노드 `submitTx(f)` 호출 시점에 `J(k).id = e.id ∧ J(k).phase = submitting`. 즉 `put(submitting) 완료 ≺ submitTx 시작`.
- **왜:** 일지 없이 나간 거래가 착지하고 그 순간 끊기면, 새 상태를 되살릴 근거가 없어요.
- **지키는 곳:** `src/guard.ts:268-269`(`update`가 `put`을 기다린 뒤에야 다음 줄).
- **지속의 뜻(12/20 2차 필수 5):** 프로세스 죽음·탭 닫기뿐 아니라 **OS 충돌·전원 차단**까지. `FileJournalStore`는 내용을 보이게 하기 전에 fsync하고, 이름이 바뀐 뒤 디렉터리를 fsync해요: `create`는 임시 파일 쓰기 → 임시 파일 fsync → `link(tmp, <key>.entry)` → 디렉터리 fsync(T10 2차, `src/journal/file.ts` `create`·`linkNew`; 0.1.0-rc1의 `O_EXCL` 열기 → 쓰기는 그 사이 빈 파일이 다른 프로세스에 보였어요), `put`은 임시 파일 쓰기 → 임시 파일 fsync → rename(이름이 사라졌으면 `link`) → 디렉터리 fsync, `remove`도 디렉터리 fsync, 소금 파일도 임시 파일 → fsync → `link`. 디렉터리 fsync를 지원하지 않는 곳(Windows: 디렉터리 열기·fsync에서 `EISDIR`/`EPERM`, 일부 파일 시스템 `EINVAL`/`ENOTSUP`/`EBADF`)은 건너뛰어요(`syncDir`, `:27-32`); 그 밖의 오류(`EIO` 등)는 던져요. IndexedDB는 `durability: 'strict'`예요.
- **검사:** runtime `checkSubmittable`(`src/core/invariants.ts:64`, `src/guard.ts:269`)이 제출 직전에 일지를 **다시 읽어** 확인해요; model의 가짜 노드가 바이트를 받는 순간 일지를 봐요(`submitting` 쓰기를 빼면 model이 바로 잡아요); unit `journal.unit.ts` "I3 file journal"(`node:fs`를 감싸 순서를 기록: 소금·create = 임시 fsync, link, 디렉터리 fsync; put = 임시 fsync, rename, 디렉터리 fsync; 디렉터리 fsync `EISDIR`·`EPERM`은 넘어가고 쓰기 성공, `EIO`는 던짐).
- **기계로 못 보는 것:** 실제 전원 차단은 시험하지 않았어요(호출 순서만 봐요). rename의 원자성과 fsync가 정말 디스크에 닿는다는 건 OS·파일 시스템 전제예요. 디렉터리 fsync를 건너뛰는 플랫폼에서는 전원 차단 때 rename이 사라질 수 있어요(내용은 fsync됨). `create` 뒤 디렉터리 fsync가 `EIO`로 실패하면 파일은 이미 있는데 `callTx`가 던져, 살아 있는 주인의 `reserved`가 남아요(I20 남은 틈과 같은 꼴, `maxBuildMs` 뒤 풀림). `link()`를 못 하는 파일 시스템(일부 FAT·exFAT, 일부 네트워크 파일 시스템)에서는 `create`가 던져요(안전한 쪽: 호출이 시작되지 않음). 잠금 파일(`.lock`·`.hold`)은 fsync하지 않아요: 충돌 뒤엔 주인이 없으니 버려진 잠금으로 깨져요(I18).

### I4. 거래 번호와 TTL은 제출 전에 적혀 있어요

- **형식:** `phase(e) ∈ {submitting, submitted} ⇒ e.txIds ≠ ∅ ∧ e.ttl`이 유효한 ISO 시각. 노드에 넘기는 거래 `f`에 대해 `ids(f) ⊆ J(k).txIds ∧ J(k).ttl = ttl(f)`.
- **왜:** 번호가 없으면 체인에 물을 수 없고, TTL이 없으면 "이제 못 들어간다"를 증명할 수 없어요(I1의 마지막 근거).
- **지키는 곳:** `src/guard.ts:257-268`.
- **검사:** runtime `checkSubmittable`; model(노드가 받는 순간 + 일지 `put`마다).
- **S8(REPORT §3, 실제 원장 거래):** `loadSdk().inspect`를 지나는 실제 거래를 `npm test`가 봐요. 찾은 구멍: 가짜 SDK만 써서, `inspect`가 TTL을 초로 주거나(손 변이 H1) 첫 식별자만 주게(H8) 망가뜨려도 `npm test`가 통과했어요. 이제 unit `calltx.unit.ts` 31절이 `@midnightntwrk/ledger-v9`로 의도 둘 + zswap 출력 거래를 만들고(`mockProve`, midnight-js-types `LedgerTransaction` 핸들) `loadSdk().inspect`에 넣어요: 식별자 3개(다른 것 2개) 모두, 가장 작은 TTL을 밀리초로(초로 잘린 값). 같은 거래로 `callTx`를 실제 `inspect`와 함께 돌려 일지에 적힌 번호·TTL을 봐요. 변이 X97(H1)·X98(H8).

### I5. 일지 삭제 전에 저장이 끝나 있어요

- **형식:** `d.action = save`일 때 `S.set(next) 완료 ∧ h(S(k)) = e.nextHash ≺ J.remove(k, e.id)`. **`resolve`도 같아요(12/20 2차 필수 5):** `resolve(k, 'store')`면 `S.set(e.nextPrivateState) ∧ h(S(k)) = h(e.nextPrivateState) ≺ J.remove`(rc3부터 쓴 값의 해시 `stateHash(value)`와 비교, rc2 이후 항목에서는 `e.nextHash`와 같음; rc1 항목은 다른 식의 `nextHash`를 가져서 거짓 I5가 났어요, Fable F2 권장 1·F4 권장 4), `resolve(k, {set: x})`면 `S.set(x) ∧ h(S(k)) = h(x) ≺ J.remove`. `'drop'`은 쓰지 않으니 바로 지워요.
- **0.1.1 고침(I31, 0.1.1-rc1):** 순서는 그대로예요. 다만 `S.set`과 다시 읽기(I5)가 끝난 **뒤** `J.remove`가 던지면, 결과는 그래도 `stored`예요(`callTx`는 값을 돌려줌). 일지를 지웠는지는 `journal` 칸(`removed`·`kept`·`unknown`)이 따로 말해요. `set`이나 다시 읽기가 던진 경우만 지금처럼 `offline`이고 항목이 남아요.
- **0.1.0 코드:** 삭제만 실패해도 `settleOrKeep`가 `CallNotStoredError('offline')`로 바꾸고 "the journal entry is kept"라고 적어요. 저장된 호출을 "저장 안 됨"이라 부르는 셈이고, 삭제 직후 동기화가 실패하면 항목이 이미 없는데도 "남김"이라고 말해요(Astra 8229cb2 경로 2·3).
- **왜:** 지우고 저장하다 끊기면 일지도 새 상태도 없어요. 저장소가 조용히 저장을 안 해도 마찬가지예요.
- **지키는 곳:** `src/guard.ts:186-190`(settle), `:372-378`(resolve, 0.1.0-rc3부터 방금 쓴 값의 해시와 비교). `set`이 던지면 지우지 않아요. `callTx` 안에서 `set`이 던지면 `CallNotStoredError('offline')`로 알리고 일지는 남겨요(`settleOrKeep`, `:310-316`).
- **검사:** runtime `invariant(... 'I5')`(`src/guard.ts:189`, `:377`): 저장 뒤 다시 읽어 해시를 봐요; reg `I5 runtime`(아무것도 안 하는 `set` → `InvariantError`, 일지 남음); unit `settle.unit.ts` "I5 resolve"(아무것도 안 하는 `set`과 다른 값을 쓰는 `set` → `InvariantError('I5')`, 일지 남음; 제대로 저장하면 지움); unit `calltx.unit.ts` 13번(`callTx` 정리 중 `set` 실패 → `offline`, 일지 남음, `settled` 사건, 다음 `reconcile`이 저장); model(저장 전·후·삭제 전·후 끊김, `set` 실패, 조용한 `set`).

### I6. 키마다 열린 항목은 많아야 하나예요

- **형식:** `|{e ∈ J : e.key = k}| ≤ 1`, `e.key = keyOf(e.contractAddress, e.privateStateId, e.scope)`(`scope`가 없으면 rc3과 같은 키, I27; 비공개 상태가 없는 호출은 요청마다 만든 이름, I56). 새 호출은 `create`(이미 있으면 실패)로만 자리를 잡아요. `scope`를 준 guard는 같은 쌍에 `scope` 없는 옛 항목이 남아 있으면 자리를 잡지 않아요(`PendingCallError`, I27 올림). 그 옛 자리를 읽지 못하면(읽을 수 없는 항목 `JournalUnreadableError`, 읽기 오류) 역시 자리를 잡지 않아요: 자기 자리 읽기와 같이 던져서 `discard(옛 키)`나 읽기가 될 때까지 막혀요(rc5, Fable F4 필수 1; rc4는 읽기 실패를 "없음"으로 삼켜 호출을 내보냈어요). **전제(양방향):** `scope`가 다르면 비공개 상태 저장소도 달라야 해요. 같은 저장소를 두 `scope`가, 또는 `scope` 있는 guard와 없는 guard가 쓰면 키가 달라 이 식은 키마다 지켜지지만 한 비공개 상태에 열린 호출이 둘이 될 수 있어요(I27 남은 틈 ②).
- **왜:** 같은 상태에 두 호출이 열리면 둘 다 같은 바탕에서 후보를 만들어, 하나가 다른 하나를 덮어요.
- **지키는 곳:** `src/guard.ts` `callTxLocked` 1단계, 저장소 `create`(파일: 완성된 임시 파일을 `link()`, `EEXIST`면 실패 — `src/journal/file.ts` `create`; IndexedDB `add` `src/journal/indexeddb.ts`; 메모리 `src/journal/memory.ts`).
- **찾은 구멍(T3 버그 1, T10 2차 고침):** 0.1.0-rc1의 파일 `create`는 `O_EXCL` 열기 뒤 쓰기라, 그 사이 **빈 파일**이 다른 프로세스에 보였어요. `callTx`는 `create` 실패 뒤 읽은 값이 없으면(빈 파일은 `null`) "충돌 잔해"로 보고 **id 없이** 지운 뒤 자리를 가져갔어요. 먼저 연 프로세스의 `create()`도 `true`를 돌려줘(쓰기는 지워진 inode로 감) 둘 다 자리를 가졌다고 믿었어요(2프로세스 시험 case 1, 50회 중 1회). 고친 것: ① `create`는 완성된 임시 파일을 `link()`해서 보이는 파일은 언제나 내용이 다 있어요. ② guard는 이제 내용 없는 파일을 **절대 id 없이 지우지 않아요**: 다시 몇 번 시도하고 안 되면 `PendingCallError`. ③ 옛 판이 남긴 빈 파일은 저장소가 "비었고 1분(`EMPTY_DEBRIS_MS`)보다 오래됨"일 때만 작업 잠금 아래에서 다시 확인하고 지워요.
- **검사:** unit `calltx.unit.ts` 2번(동시 두 호출); unit `journal-xproc.unit.ts` "2 processes x 400 create/put/remove on one key"(실제 프로세스 둘 + 표본을 뜨는 셋째: 빈 파일 0, 잃은 항목 0), "empty journal file: younger than a minute kept … older is debris"; `test/twoproc/repro-empty-create.ts`(고치기 전 종료 1, 지금 0); 2프로세스 시험 case 1 50/50 × 2; model(키 검사 + 동시 호출·정리 단계). 변이 X10(guard가 빈 파일을 id 없이 지움)·X12(`create`를 `O_EXCL`+쓰기로 되돌림)를 잡아요(`test/logs/mutants-worktree.txt`).
- **S8(REPORT §1, 옆 항목):** 지갑이 거절한 호출은 TTL+여유까지 남지만(I35 S8), 다음 호출을 막지 않으려고 자리는 비워요. 다음 호출이 자리를 잡을 때 체인에 아직 안 보이는 거절된 항목을 `sideKey(slot, id)`(`<slot>.r.<id>`, `slot` 칸에 원래 자리 키)로 옮기고(먼저 새 키에 `create`, 그다음 자리의 사본을 id로 `remove`, `moveAside`) 자리를 가져가요. 그래서 위 식은 **자리 키**에 대한 것이에요: `|{e ∈ J : e.key = k ∧ e.slot = ⊥}| ≤ 1`. 옆 항목은 자기 자리의 잠금(`lockKeyOf(key) = slot`) 아래에서만 정리하고 옮겨요. 옮기는 항목은 `refused`가 있고 제출 뒤 단계이고 아직 옆 항목이 아닌 것뿐이에요(`invariant('I35')`). 옮기는 중 끊기면 한 호출의 사본이 둘(같은 id, 같은 잠금)이 되고, 둘 다 같은 판정으로 정리돼요(둘째는 이미 저장됨 또는 `dropped`). 옮긴 뒤 잠금을 잃었으면 새 항목을 만들지 않아요(I34, 모델이 찾은 반례). 검사: unit `calltx.unit.ts` 16절 거절 표(다음 호출이 옆으로 옮김), model(일지 키 검사가 옆 항목을 빼고 셈, 옆 항목 `create`는 자리의 거절된 항목과 같아야 함); 변이 X85.

### I7. 체인이 답하지 않으면 상태도 일지도 바뀌지 않아요

- **형식:** `¬pre(e) ∧ ¬o.chain.ok ⇒ d.action = none`. 인덱서가 내내 닿지 않는 동안 `reconcile`·`resolve`·`callTx`는 `S`와 제출된 항목을 바꾸지 않아요(제출 전 항목은 체인과 무관하게 I1 첫 근거로 지울 수 있어요).
- **왜:** 멈춘 조회를 "없음"으로 세면 착지한 거래를 버려요(0.0.2 결함).
- **지키는 곳:** `src/core/decide.ts:51`, `look`은 어떤 실패도 `ok: false`로 바꿔요(`src/guard.ts:157-163`), 인덱서 읽기는 명시적 답이 아니면 던져요(`src/chain/indexer.ts`).
- **검사:** prop `I7 no chain answer => no action`; runtime `checkDecision`; model(인덱서가 내려간 단계 전후 비교).

### I8. 자동 저장은 `SucceedEntirely`에서만 해요

- **형식:** `d.action = save ⇒ o.chain.ok ∧ found.status = SucceedEntirely`. 상태 수준: 저장된 상태의 이력(후보 → 바탕 → …)에 있는 모든 후보는 착지한 거래의 것이에요. 사람 몫(`resolve`)과 앱이 직접 쓴 값만 예외예요.
- **왜:** 안 들어간(또는 일부만 들어간) 거래의 후보를 저장하면 기기가 체인보다 앞서요.
- **지키는 곳:** `src/core/decide.ts:57-63`.
- **검사:** prop; runtime `checkDecision`; model(저장소 `set`마다 체인 상태 확인, 매 단계 저장 이력과 합계 검사).

### I9. 덮어쓰기·삭제는 같은 항목 id일 때만 해요

- **형식:** `put(e')`는 `J(k) = ⊥ ∨ J(k).id = e'.id`일 때만 쓰고 아니면 `JournalOwnershipError`. `remove(k, id)`는 `J(k).id = id`일 때만 지워요. guard가 id 없이 `remove(k)`를 부르는 건 읽을 수 없을 때(`discard`, `hold`를 쥔 채)뿐이에요(T10 2차: 빈 파일을 id 없이 지우던 `callTx` 경로는 없앴어요, I6). `discard(…, { force: true })`도 읽은 항목의 id로 지워요.
- **0.1.1 조임(I33 나, 0.1.1-rc1):** `put(e')`·`remove(k, id)`는 지금 항목을 읽어 id를 **확인하지 못하면**(복호화 실패, 입출력 오류, IndexedDB에서 항목은 있는데 `#id` 칸이 없음) 아무것도 바꾸지 않고 던져요. "파일 없음"만 없음(⊥)이에요. id 없는 `remove(k)`만 확인 없이 지워요.
- **0.1.0 코드:** `file.ts:130`의 `catch { cur = undefined }`가 복호화 실패뿐 아니라 `EIO`도 삼키고 덮어써요. `remove(k, id)`도 읽기 실패 뒤 지워요. `memory.ts`도 같아요. IndexedDB는 `#id` 칸으로 비교하지만, 항목이 있는데 `#id`가 없으면 그냥 덮고 지워요(Astra 8229cb2 가정 4-1). 고치는 일은 J 갈래(MASTER-PLAN A10)예요.
- **왜:** 늦게 뜬 `reconcile`이 다른 호출의 새 일지를 지우면 I3가 깨져요.
- **지키는 곳:** 저장소 `put`/`remove`(`src/journal/memory.ts`, `src/journal/file.ts`, `src/journal/indexeddb.ts`), guard의 `journal.remove(…, e.id)` 호출부(`settle`, `callTxLocked`, `resolveLocked`, `discardLocked`).
- **찾은 구멍(T3 버그 2, T10 2차 고침):** 0.1.0-rc1의 파일 `remove(k, id)`는 `get()`으로 id를 보고 나서 `rmSync` 했어요. 그 사이 다른 프로세스가 그 항목을 지우고 같은 키로 **새 항목**을 만들면, 늦은 `rmSync`가 새 항목을 지웠어요(2프로세스 시험 case 3, 50회 중 1회: 정리하는 쪽이 옛 id로 지우는 동안 호출하는 쪽이 이미 정리하고 다음 호출을 예약함). `put`의 확인-rename도 같은 꼴이었어요. 고친 것: `put`·`remove`는 키별 **작업 잠금**(`<key>.lock`, 완성된 임시 파일을 `link()`, 내용은 pid·호스트·실행 난수) 아래에서 다시 읽어 id를 보고 rename/unlink 해요. 잠금을 쥔 동안 다른 `put`·`remove`는 끼어들 수 없고, `create`(잠그지 않음)는 이름이 있는 동안 실패하니 확인과 실행 사이에 새 항목이 생길 수 없어요. `put`은 이름이 사라졌으면 `link()`로만 다시 만들어서, 그 사이 `create`가 이긴 이름을 덮지 않아요(`EEXIST` → `JournalOwnershipError`). 주인이 죽은 잠금(같은 호스트의 죽은 pid, 같은 pid의 다른 실행, 부팅 전, 깨진 내용, 30초 넘음)은 `rename`-확인으로 깨요.
- **검사:** unit `settle.unit.ts`(늦은 reconcile); unit `journal-xproc.unit.ts` "2 processes x 400 …"(서로 남의 id로 `remove`를 섞음: 잃은 항목 0), "put/remove id-conditional; put re-creates a removed entry only if the name is still free", "locks: live holder blocks … remove waits"; `test/twoproc/repro-stale-remove.ts`(고치기 전 종료 1, 지금 0); 2프로세스 시험 case 3 50/50 × 2; model(guard가 남의 항목에 `put` 시도, 항목이 있는데 id 없이 `remove` 하면 위반). 변이 X11(잠금 안 재확인 없앰)을 repro가 잡아요.
- **남은 틈:** ① 잠금 깨기 경합: 주인이 죽은 잠금을 **셋 이상**이 같은 순간 깨려 하면, 되돌려 놓는 사이에 셋째가 잠금을 잡아 둘이 동시에 쥘 수 있어요(충돌 직후 + 3프로세스 + 마이크로초 창; 시험 안 함). 같은 경합에서 살아 있는 주인의 잠금이 되돌려지지 못하면 그 주인 프로세스가 `unlock`을 못 해 최대 30초(작업)·`holdStaleMs`(hold) 동안 막힐 수 있어요. ② 다른 호스트의 잠금은 살았는지 못 봐서 한도(30초)를 넘겨야 깨요. 몇 밀리초 걸리는 작업이라 실제로 겹치려면 30초 넘게 멈춘 프로세스가 필요해요. ③ 전제: `link()`·`rename()`이 원자적인 로컬 파일 시스템. IndexedDB는 한 트랜잭션이라 정확해요.

### I10. TTL 없는 거래는 보내지 않아요

- **형식:** `inspect(f).ttl = undefined ⇒ submitTx(f)`가 불리지 않음.
- **지키는 곳:** `src/guard.ts:258`. 이 줄이 없어도 `new Date(undefined).toISOString()`이 던져서 보내지 않아요(두 겹).
- **검사:** unit `calltx.unit.ts` 9번; model(10% 확률로 TTL 없는 거래, 노드가 받는 순간 검사).

### I11. `resolve`는 체인이 착지를 보여 줄 때만 받아요

- **형식:** `resolve(k, a)`가 성공 ⇒ 그 순간 `o.chain.ok ∧ 같은 망 ∧ found.status ∈ {SucceedEntirely, FailFallible}`. 거부되면 `S`와 `J`는 그대로예요.
- **왜:** 개발자가 안 들어간 거래를 "저장"하면 I8이 사람 손으로 깨져요.
- **지키는 곳:** `src/guard.ts:356-373`.
- **검사:** unit `settle.unit.ts`; model(무작위 `resolve`, 성공했는데 체인이 착지를 안 보였으면 위반, 거부됐는데 상태가 바뀌어도 위반).
- **남은 틈(`FailFallible`):** I11은 거래가 착지했다는 것만 보장해요. 이 호출의 효과가 하나도 없다는 증명은 I150이 따로 봐요(그 호출은 `dropped`라 여기 오지 않음). 그 증명이 없으면 call-guard는 효과를 판정하지 않아요. `resolve('store')`는 전체 실행을 가정한 후보(`nextPrivateState`)를 저장하므로, `FailFallible`에서는 개발자가 계약의 공개 상태에서 이 호출의 효과를 확인한 뒤에만 써야 해요. 효과가 없음을 확인했으면 `'drop'`, 확인할 수 없으면 그대로 둬요([REFERENCE](REFERENCE.md)의 `resolve` 설명). 실제로 생기는 경우: 체크포인트 없는 투표 계약에서 같은 인스턴스에 동시 `voteCommit` 두 개 중 하나가 `FailFallible`(로컬 devnet, `test/logs/demo-run.txt:12-17`, 원인은 따로 증명 안 함).

### I12. 단계는 앞으로만 가요

- **형식:** 같은 id의 연속된 두 기록 `e → e'`에 대해 `rank(e'.phase) ≥ rank(e.phase)`, `e'.key = e.key`, `e'.id = e.id`.
- **왜:** `submitted`가 `submitting`이나 `built`로 돌아가면, 제출 전으로 보고 주인 판정으로 지울 수 있어요(I1 위반).
- **지키는 곳/검사:** runtime `checkTransition`(`src/core/invariants.ts:24`, `src/guard.ts:145`)이 모든 일지 쓰기 전에 봐요; reg `I12/I13 runtime`(SDK가 두 번째 거래를 보내려 하면 나가기 전에 막고 일지는 `submitted` + 첫 번호로 남음); model(일지 `put`마다).

### I13. 한 번 적은 사실은 바뀌지 않아요

- **형식:** `e.txIds ⊆ e'.txIds`(늘기만 함), `e.ttl ≠ ⊥ ⇒ e'.ttl = e.ttl`, `e.prevHash ≠ ⊥ ⇒ (e'.prevHash, e'.nextHash) = (e.prevHash, e.nextHash)`.
- **왜:** 이미 나간 거래의 번호를 잊으면 그 거래가 착지해도 못 찾고, TTL이 지나면 버려요.
- **지키는 곳/검사:** I12와 같아요.
- **B 묶음(B8):** `eraOf(e') = eraOf(e)`. 항목의 원장 시대는 바뀌지 않아요(`era`가 없으면 `'v9'`로 읽어서, 없음 ↔ `'v9'`는 같은 값이고 없음 → `'v10'`은 거부). 시대를 바꾸면 I37이 기댈 사실이 사라져서예요. `checkTransition`(`src/core/invariants.ts`)이 봐요. unit `settle.unit.ts` "B8 I13: the era of an entry never changes (unmarked reads as v9: unmarked -> v10 refused, unmarked <-> v9 allowed)".
- **S7(B1):** `e'.origin = e.origin`. 항목이 적은 체인 인스턴스(block 1의 해시, I14)도 바뀌지 않아요. 새 항목에만 처음 적고(`callTx`·`open()`), 그 뒤 쓰기는 이 칸을 건드리지 않아요. `checkTransition`이 봐요.
- **S8:** `e.refused ≠ ⊥ ⇒ e'.refused = e.refused`(거절 표시는 지워지지도 바뀌지도 않음; R10: 나중에 `noResend`와 같은 시각으로 새로 적힐 수는 있음), `e'.slot = e.slot`, `e.tx ≠ ⊥ ⇒ e'.tx = e.tx`(넘긴 바이트는 바뀌지 않음, I47), `e'.resent ≥ e.resent`(다시 보낸 횟수는 늘기만), `e.passedBy ≠ ⊥ ⇒ e'.passedBy ≠ ⊥`, `e.passedRefused ⊆ e'.passedRefused`(지나간 표시는 지워지지 않음, I35 8), `e.landed ≠ ⊥ ⇒ e'.landed = e.landed`(들어갔지만 알리지 않았다는 표시, I35 RC3 #1·I50). **R7:** `e'.req = e.req`(요청의 지문, I50), `e.noResend ≠ ⊥ ⇒ e'.noResend = e.noResend ∨ (e'.noResend = ⊥ ∧ e'.resent > e.resent)`(마지막 넘기기의 거절은 다음 넘기기를 세는 그 쓰기에서만 지워짐, I47), `tx`는 거절되지 않은 호출이 `landed` 표시가 될 때만 빠짐. `checkTransition`이 봐요. 옆으로 옮기기(I6 S8)는 새 키의 `create`라 이 검사를 지나지 않지만, 옮긴 항목은 `key`·`slot`·`updatedAt`만 다른 같은 항목이에요.

### I14. 다른 망(또는 같은 제네시스로 다시 만든 망)에서 제출된 항목은 자동으로 지우지 않아요

- **형식:** `¬pre(e) ∧ e.network ∧ o.chain.network ∧ e.network ≠ o.chain.network ⇒ d.action = none`(답이 있고 번호·TTL이 있으면 `outcome = foreign`). 그런 항목은 `discard(k)`로만 나가요. `discard`는 같은 망 항목을 거부해요(같은 망의 **손상된** 항목만 `{ force: true, reason }`으로, I21). 그리고 `o.chain.network`는 **그 답과 같은 요청**에서 읽은 제네시스 해시예요(`ChainAnswer.network`). `e.network`가 있는데 답에 망이 없으면 답 없음(`offline`)으로 봐요.
- **형식(S7, 체인 인스턴스):** 같은 제네시스가 같은 체인은 아니에요. `b1 = o.chain.answer.origin`(같은 요청에서 읽은 block 1의 해시와 시각, 아직 block 1이 없으면 `null`, reader가 안 주면 없음). ① `e.origin ∧ (b1 = 없음 ∨ b1 = null) ⇒ offline`(인스턴스를 확인 못 함: block 1이 아직 없는 답은 방금 다시 만든 망일 수도, 같은 체인을 0번부터 다시 맞추는 인덱서일 수도 있어요). ② `e.origin ∧ b1 ∧ b1.hash ≠ e.origin ⇒ foreign`. ③ `¬e.origin ∧ b1 ∧ b1.time > e.ttl + margin ⇒ foreign`(그 체인은 이 호출이 착지할 수 있던 마지막 때보다 뒤에 생겼어요: `origin`을 적기 전 항목의 올리는 길). 셋 다 `d.action = none`이고, ②③은 `discard(k, { id })`가 지워요(`resolve`는 거부). ①에서는 `discard`도 `force`도 아무것도 바꾸지 않고 거부해요("cannot tell which instance"). 다시 만든 망이면 첫 블록(6초) 뒤 ②가 돼요. 그 밖에는 `origin`이 판정을 바꾸지 않아요(prop: block 1을 지운 판정과 같음). 처음 고친 판은 `b1 = null`을 ②(다른 인스턴스)로 봤는데, 모델이 반례를 찾았어요(seed 874114412: `recreate` 뒤 인덱서가 block 0으로 물러난 사이 `force` discard가 이 인스턴스에서 `reconcile()`로 정할 수 있는 항목을 지움, I21/I1). 지금은 ①이에요(고정 시나리오와 X80).
- **왜:** 망이 바뀌면 그 망 체인에 물을 수 없으니 "없음"이 증명이 아니에요. 제네시스를 따로 읽거나 캐시하면 답과 다른 망의 값일 수 있어요. 그리고 망을 **다시 만들어도** 제네시스는 같을 수 있어요. 로컬 devnet(`CFG_PRESET=dev`)을 `down` + `up`하면 block 0은 언제나 `9bfc84eb…cd9c`, 시각 2025-08-05T12:00:00Z예요(다른 기계의 devnet도 같은 값). block 1은 체인이 시작할 때 만들어져 그 시각(2026-12-21 devnet: `1797853872001` = 11:51:12.001Z)을 담아서, 해시가 인스턴스마다 달라요.
- **찾은 구멍(검토 필수 3):** 0.1.0-rc1의 실제 리더는 제네시스를 프로세스 동안 영원히 캐시했어요. 오래 사는 프로세스에서 망이 바뀌면(제네시스가 바뀌는 초기화) 옛 제네시스 = `e.network`라 `foreign`이 아니라 새 망의 빈 답 + TTL 넘은 시간으로 **버렸어요**. prop은 `decide`만 봐서 못 잡았고, model의 가짜 체인은 캐시하지 않아서 못 잡았어요. (이 줄의 옛 문장은 "devnet 재시작"을 제네시스가 바뀌는 예로 들었는데 틀렸어요: 아래 B1.)
- **찾은 구멍 2(적대적 E2E B1, 2026-12-21, `devnet/FINDINGS.md` B1):** 제네시스만 비교했어요. 로컬 devnet을 다시 만들면 제네시스가 같아서, 옛 체인 block 394에 `SUCCESS`로 착지한 항목이 새 체인에서 `pending` → 체인 시간이 TTL+120초를 넘자 `dropped … it can no longer land`, `journal: removed`(후보 삭제)였어요. 그 전에는 나갈 길도 없었어요(`discard`는 `foreign`만, `force`는 "can still land"로 거부).
- **고친 것:** `observe`의 R2에 `g: block(offset: { height: 0 }) { hash }`를 넣고 `look()`이 `answer.network`를 써요. `genesis()`는 캐시하지 않고 `callTx` 시작과 `discard`에만 써요. R1과 R2 사이에 망이 바뀌면 `H1` 해시 확인이 실패해서 답 없음이에요(R1의 시간이 다른 망의 것일 수 있어서).
- **고친 것 2(S7):** R2에 `b1: block(offset: { height: 1 }) { hash timestamp }`를 더해 답에 `origin`을 실어요(R1이 높이 ≥ 1인데 block 1이 `null`이면 답 없음). `ChainReader.identity?()`(선택)가 제네시스와 block 1을 **한 요청**(`{ block(offset: { height: 0 }) { hash } b1: … }`)으로 읽고, `callTx`·`open()`은 새 항목에 `origin`(block 1 해시)을 적어요. 이 요청은 `genesis()`와 같은 말로 시작해서, 그 질의만 아는 가짜 인덱서도 block 0을 답하고 `origin`만 빠져요(그러면 예전처럼 제네시스만 비교). `discard`는 ②③이면 지우고, `resolve`는 거부해요. 인덱서 v4 스키마(`Block.hash`·`Block.timestamp`, `block(offset: { height })`)는 `@midnightntwrk/midnight-js-indexer-public-data-provider`의 형식에서 확인했어요.
- **지키는 곳:** `src/core/decide.ts` `decide()`·`otherOrigin()`, `src/chain/indexer.ts` `observe`·`identity`, `src/guard.ts` `look`·`identify`·`callTxLocked`·`open`·`resolveLocked`·`discardLocked`.
- **검사:** prop `I14 another network…`, `I14 another instance of the network (block 1) => foreign, unconfirmed => offline, no action; else as without`; runtime `checkDecision`(S7: ①②③을 따로 다시 씀); reg `indexer: …genesis not cached`; unit `settle.unit.ts` "answer without network: offline, kept", "I14 indexerChain reads block 1 (hash, time) in R2 and in identity() (one request); absent -> no origin, chain at height 0 -> null", "I14/B1 re-created chain with the same genesis: an entry made on the old instance is foreign past TTL + margin (kept, never dropped), the next call is refused, discard({ id }) removes it", "I14/B1 re-created before the TTL: foreign at once and after TTL + margin (kept, resolve refused); back on its own instance it is stored", "I14 an answer without block 1 for an entry that names one (not given, or none yet: an indexer re-syncing): offline (kept, discard refused); on its own instance: dropped past TTL + margin as before", "I14 upgrade: an entry without origin is foreign when the chain began after its TTL + margin (discard removes it); within it, settled as before (residual)"; 올림 표 A16-N1·N2·N3(`test/upgrade.unit.ts`); model(실제 `indexerChain`, 살아 있는 프로세스에서 망 초기화 `reset`과 **같은 제네시스로 다시 만들기 `recreate`**, 제출된 다른 망·다른 인스턴스 항목이 `discard` 없이 사라지면 위반, `discard`가 같은 인스턴스 항목을 지우면 위반) + 고정 시나리오 4번(착지했지만 지표 지연으로 아직 안 보이는 항목, 망 초기화, TTL 뒤 `reconcile`)과 5번(같은 것을 `recreate`로), B 묶음 끝의 `recreate` → 인덱서가 block 0으로 물러남 → `force`(seed 874114412의 반례).
- **변이 확인:** `genesis()`를 영원히 캐시하고 `look()`을 `chain.genesis()`로 되돌리면 고정 시나리오 4번에서 I14·I1 위반, 고정 시나리오 없이도 무작위 154번째에서 위반(망이 내려가 있는데 캐시로 `callTx`가 나가는 I7 위반으로도 나타남). S7: X73–X78, X80.
- **전제:** `e.network`가 적혀 있어야 해요. `callTx`는 언제나 적어요(`genesis()`/`identity()`, 캐시 없음). 제출 전 항목은 망과 무관하게 I1 첫 근거로 지울 수 있어요. 직접 만든 `ChainReader`는 `observe`가 `network`를 돌려줘야 해요(안 주면 망이 적힌 항목은 영원히 `offline`: 안전한 쪽). S7: block 1은 체인이 시작할 때의 시각을 담아 인스턴스마다 해시가 달라요(시각이 6초 슬롯 단위라, 옛 체인의 block 1과 **같은 슬롯**에 새 체인을 시작하면 같을 수 있지만, 그러려면 옛 체인이 6초 안에 사라져야 해요).
- **남은 틈(S7):** ① `origin`이 없는 항목(0.1.1-rc1 이전, `identity()` 없는 reader, block 1이 없던 체인)은 block 1의 **시각**으로만 가려요. 망을 그 항목의 TTL+여유 **안에** 다시 만들면 예전처럼 새 체인의 빈 답으로 `dropped`예요(A16-N3이 재현). (R4까지는 새 판에서도 `callTx` 때 인덱서가 block 1을 아직 못 봤으면 그 항목이 `origin` 없이 적혀 같은 틈에 들었어요: 30000개 모델이 찾음, seed 1723029664. R5에서 닫았어요, 아래 R5.) ② `origin`이 적힌 항목을 block 1을 안 주는 reader로 열면 영원히 `offline`이에요(안전한 쪽; `indexerChain`을 쓰면 풀려요). ③ 직접 만든 `ChainReader`가 `identity()`도 `origin`도 안 주면 이 조건은 예전 그대로 제네시스만 봐요.
- **S8(REPORT §2 아, block 1 없는 인덱서):** 찾은 구멍: 인덱서의 머리가 500인데 block 1이 `null`이면(앞을 잘라 낸 인덱서, 깨진 복제본) R2가 "block N but no block 1"로 답을 버렸어요. 그 인덱서로 보낸 호출은 영원히 `offline`이고 `discard`·`force`도 거부해 나갈 길이 없었어요(I21). 고른 것: ① `observe`는 답을 버리지 않고 `pruned: true`를 실어요. `identity()`도 머리 높이(`top: block { height }`)를 같이 읽어 `height`와 `pruned`를 줘요. ② `callTx`·`open()`은 `pruned`면 아무것도 적지 않고 보내지 않아요(`NotSentError`: "Point indexerUri at an indexer with the whole chain"). 착지해도 찾을 수 없는 곳으로는 보내지 않는다는 뜻이에요. ③ 이미 보낸 항목은 `pruned` 답의 빈 답·`FailEntirely`로는 아무것도 하지 않아요(`offline`: 기록이 잘린 인덱서의 "없음"은 증명이 아님). 그 답이 **보여 준** 착지(`SucceedEntirely`·`FailFallible`)는 예전처럼 판정해요(①의 `origin` 확인은 이때 건너뛰어요: block 1이 없다는 것을 답이 이미 말해서). ④ 나갈 길: 체인 시간이 TTL+여유를 넘으면 `discard(key, { id, force: true, reason })`(I21 `stuckReason`의 새 이유; `checkForce`는 `pruned` 답이면 era·`origin` 비교를 놓아요). 인덱서가 다시 block 1을 주면 `force`는 거부되고 `reconcile()`이 정해요. 형식: `o.chain.answer.pruned ∧ ¬(found ∈ {SucceedEntirely, FailFallible}) ⇒ outcome = offline`, `pruned` 답의 `delete`는 `found = SucceedEntirely ∧ h(S(k)) = e.nextHash`일 때뿐(`checkDecision` I1), 그리고 ①의 `e.origin ∧ b1 = null`은 `pruned`면 `offline` 대신 이 규칙으로 가요(`checkDecision` I14). unit `calltx.unit.ts` "S8 REPORT §2 아 no block 1 below the head: callTx sends nothing (NotSentError); a call sent before is offline (never dropped on such an answer) with force discard as its way out past TTL + margin, refused before; a landing it shows is stored"; 변이 X93·X94·X95. **남은 틈:** 잘린 인덱서가 착지를 보이지 못하는 거래를 `force`로 지우면 그 후보는 사라져요(사람이 `reason`을 적고 고르는 손실, I21 남은 틈과 같음). block 1만 있고 그 사이를 잘라 낸 인덱서는 가리지 못해요.
- **R5(ACCEPTANCE-RC3-R2):** `callTx`·`open()`은 망에 block 1이 아직 없으면(`identity()`의 `origin = null`, `pruned` 아님) 아무것도 적지 않고 보내지 않아요(`NotSentError`: "this network has no block 1 yet"). 그런 호출의 항목은 `origin` 없이 적혀, 곧바로 다시 만든 망의 호출과 구별할 수 없었어요. block 1이 없는 망에는 배포된 계약도 없으니 막히는 사람은 없어요(인덱서가 0번부터 다시 맞추는 중이면 몇 초). 그래서 `origin` 없는 항목은 옛 판이 적은 것과 `identity()`가 없는 reader의 것뿐이에요. **모델의 예외도 좁혔어요:** 예전에는 그런 항목의 거래를 시나리오 끝까지 I1에서 뺐어요. 이제 `untold`는 (항목, 다시 만든 그 인스턴스) 쌍이고, 앱이 **바로 그 인스턴스에 있는 동안** 그 항목이 사라질 때만 I1·I14 위반으로 세지 않아요. 망을 한 번 더 다시 만들거나 저장·삭제가 다른 때에 일어나면 다시 센다는 뜻이에요. 옛 판의 항목은 새 단계 `damage: noOrigin`이 만들어요. unit `silent.unit.ts` "no block 1 yet: not sent, …"; 변이 X166.

### I15. `decide`는 전역·결정적·순수 함수예요

- **형식:** 종류가 맞는 모든 `(e, o, m)`에 대해 `decide`는 판정표 안의 `(outcome, action)` 쌍을 돌려줘요(`stored→{save,delete}`, `dropped→delete`, 나머지→`none`). 같은 입력엔 같은 출력, 입력을 바꾸지 않아요. 종류가 틀린 관측(제출 전 항목에 체인 관측 등)은 추측하지 않고 던져요.
- **전제(호출자):** 체인이 SucceedEntirely를 보이면 `o.storedHash`를 반드시 채워요(`src/guard.ts:172`). 비워 두고 `e.prevHash`도 없으면 `decide`는 저장을 골라요. guard에서는 일어나지 않지만, `decide`만 따로 쓰는 쪽은 지켜야 해요. runtime `checkDecision`은 이 경우도 막아요.
- **검사:** prop `I15 …total, deterministic and pure`, `I15 …wrong kind is refused`; prop `runtime checkDecision accepts every decide() result`(위 전제 안에서 판정과 실행 중 검사가 서로 맞음).

### I16. 일지에는 평문 비공개 상태가 남지 않아요

- **형식:** 파일·IndexedDB 저장소에 쓰는 바이트 = `seal(AES-256-GCM, PBKDF2 키, encode(e))`. 파일 이름은 `keyOf` 해시, IndexedDB의 `#id` 칸은 무작위 UUID뿐이에요.
- **지키는 곳:** `src/journal/file.ts:23`, `src/journal/indexeddb.ts:46, 54`, `src/core/seal.ts`.
- **검사:** unit `journal.unit.ts:17`(파일에 평문 없음). IndexedDB는 실제 Chromium에서 `test/browser/plaintext.ts`(C-B3)가 봐요: 일지를 쓴 뒤 IndexedDB 덤프·저장소·프로필 파일을 여러 인코딩으로 뒤져 표지 0건, 암호화를 끈 대조군은 찾힘. `MemoryJournalStore`는 시험용이라 평문이에요.
- **참고:** 0.1.0-rc1까지는 `onEvent`·오류로 넘기는 항목에 평문 `nextPrivateState`가 들어 있었어요(앱이 로그로 남기면 평문이 디스크에 감). 12/20부터 I25가 막아요.

### I17. `retryAfterMs`는 `pending`일 때만 있고 0 이상이에요

- **형식:** `d.retryAfterMs ≠ ⊥ ⇔ d.outcome = pending`, 그때 `0 ≤ d.retryAfterMs = e.ttl + m − time`.
- **경계(문서로 남김):** 체인 시간이 정확히 `e.ttl + m`이면 아직 `pending`이고 `retryAfterMs = 0`이에요(버리는 건 `>`일 때). 안전한 쪽이라 그대로 둬요.
- **깨진 TTL(T10 2차 고침):** 전에는 `e.ttl`이 깨진 문자열이면 마감이 `NaN`이라 `pending`, `retryAfterMs = NaN`이었어요(이 조건 위반, 범위 밖으로 문서화만 함). 이제 `decide`가 `validTtl(e.ttl)`(`Date.parse`가 읽음)이 아니면 TTL 없음과 똑같이 `undecidable`(할 일 없음, `retryAfterMs` 없음)로 정해요(`src/core/decide.ts`, 판정표 3번 줄). 체인이 착지를 보여도 자동 저장하지 않아요(TTL 없음과 같음): 착지했으면 `resolve()`, 아니면 I21의 `discard(key, { force: true, reason })`. guard는 유효한 TTL만 적어서(I4 runtime) 파일 손상·다른 작성자일 때만 생겨요.
- **`callTx`가 남긴 새 호출(R4):** 전에는 방금 보낸 호출의 `CallNotStoredError.settled.retryAfterMs`도 TTL + 여유(약 12분)였어요. 그런데 다음 `reconcile()`은 그 호출을 찾거나, 일지의 같은 바이트를 다시 보내요(I47). 그래서 `callTx`의 결과가 `pending`·`not-on-chain`이고 다시 보낼 수 있으면(`tx` 있음, 거절 안 됨, 아직 다시 안 보냄, 같은 시대, 체인 시간 < TTL) guard가 `min(남은 시간, 30초)`를 줘요(`askSoon`). 30초는 정착 창과 같은 측정(가장 느린 19.7초)에서 왔어요. `decide`의 값과 `settlesAfter`는 그대로고, 다시 보낼 수 없는 호출은 예전처럼 마감까지예요. 검사: unit `calltx.unit.ts` "I17 …"(R4), 변이 X144·X145.
- **검사:** prop `I17`; prop `I17 unparseable TTL -> undecidable, no retryAfterMs (empty answer, FailEntirely, SucceedEntirely alike)`; unit `settle.unit.ts` "I21 damaged entries: … (undecidable incl. unparseable TTL, no NaN retryAfterMs …)"; model(`reconcile` 결과와 `CallNotStoredError`마다, 이제 **깨진 TTL 항목도 빼지 않고**).

### I18. 한 비공개 상태를 동시에 정리하는 쪽은 하나뿐이에요 (새로)

- **형식:** 같은 키 `k`에서 `settle`(reconcile·callTx 대기 뒤·resolve·discard 포함) 두 개의 [읽기 … 실행] 구간은 겹치지 않아요. 브라우저는 Web Locks, Node는 프로세스 안 잠금(`HELD`) + 프로세스 사이 일지의 `hold`(파일 일지: `<key>.hold`, T10 2차).
- **찾은 구멍:** Node `withLock`이 아무것도 잠그지 않았어요. 같은 프로세스에서 `reconcile` 두 번이 겹치면(시작 시 + 망 복구 시), 늦은 쪽이 옛 저장 상태를 읽은 채로 기다리는 동안 빠른 쪽이 저장·삭제하고, 새 호출이 착지해서 저장한 뒤, 늦은 쪽이 옛 후보를 그 위에 저장했어요. **착지한 SucceedEntirely 상태를 잃었어요**(합계 2여야 하는데 1). reg `I18`이 고치기 전 코드에서 실패해요.
- **고친 것:** `src/lock/owner.ts:9, 23-27` 프로세스 전체가 같이 쓰는 키 집합으로, 잡혀 있으면 `BUSY`. 그래서 Node에서도 대기 중인 `callTx`와 겹친 `reconcile`은 그 키를 `busy`로 돌려줘요(브라우저와 같은 동작). 12/20부터 집합은 `globalThis[Symbol.for('call-guard.held')]`에 있어서, 한 프로세스에 패키지 사본이 둘이어도(중복 `node_modules`, 묶음 + 원본) 같은 집합을 써요.
- **검사:** reg `I18`; unit `settle.unit.ts` "HELD shared across two copies"(`owner.ts`를 다른 URL로 두 번 불러온 두 사본: 한쪽이 잡은 키를 다른 쪽이 `BUSY`로 봄); model(같은 프로세스 동시 `reconcile` 둘, `callTx`+`reconcile` 동시).
- **프로세스 사이(T10 2차):** `JournalStore`에 선택 메서드 `hold(key)`를 두고, guard는 `Liveness.withLock` 안에서 그것도 잡아요(`src/guard.ts` `withLock`). `FileJournalStore.hold`는 `<key>.hold` 잠금 파일(완성된 임시 파일을 `link()`, 내용은 pid·호스트·실행 난수·시각)이고 기다리지 않아요: 살아 있는 다른 주인이 쥐고 있으면 `BUSY` → `reconcile`은 `busy`, `callTx`는 `PendingCallError`. 주인이 죽었으면(같은 호스트의 죽은 pid, 같은 pid의 다른 실행, 부팅 전, 깨진 내용) 바로 깨요. 나이 한도 `holdStaleMs`(기본 30분)는 **새로 적힌 뒤로** 센 시간이에요: 쥔 쪽이 `holdStaleMs / 3`마다 같은 내용에 시각만 바꿔 원자적으로(rename) 다시 적으니, 살아 있는 주인은 호스트와 상관없이 한도에 닿지 않아요(F2, Fable F 권장 3: F까지는 처음 잡은 시각부터 세서 같은 호스트의 살아 있는 주인도 30분 뒤 깨졌어요. 문서는 "다른 호스트"만 적었어요). unit `journal.unit.ts` "hold: a live holder keeps it past holdStaleMs (refreshed) …". 브라우저는 Web Locks가 이미 탭 사이라 `hold`가 없어요.
- **검사(프로세스 사이):** unit `journal-xproc.unit.ts` "guard takes the journal's cross-process hold: other process holding the key -> reconcile busy, callTx refused; released -> settles", "locks: …"; 2프로세스 시험 3경우 × 50회 × 씨앗 2개 모두 50/50(case 2·3의 `rec:busy`가 이 잠금). 변이 X13(guard가 `hold`를 안 잡음)을 unit이 잡아요.
- **남은 틈:** ① 프로세스마다 다른 일지 폴더, 또는 `hold`가 없는 직접 만든 `JournalStore`면 프로세스 사이는 못 막아요(I2 ①). ② 다른 호스트·잠금 깨기 경합은 I9 남은 틈과 같아요. ③ 충돌 직후 같은 호스트에서 pid가 재사용되면(다른 프로그램이 그 pid를 받음) 그 `hold`는 `holdStaleMs`까지 살아 있는 것으로 보여요(부팅 전 잠금은 `os.uptime()`으로 바로 깸). ④ 빌드·증명이 멈춘 채 **살아 있는** 프로세스는 `hold`를 계속 새로 적으니, 그 키는 그 프로세스가 끝날 때까지 다른 프로세스에서도 `busy`예요(F까지는 30분 뒤 넘겨받았어요; 안전 문제는 아님, [LIMITS](LIMITS.md) 12). ⑤ **(0.1.1, I34 지원 범위로 바꿈)** `holdStaleMs`보다 오래 멈춘(얼어붙은) 프로세스의 `hold`는 깨져요. 0.1.1부터 `settle`·`resolve`·`discard`는 `ps.set` 직전과 `journal.remove` 직전에 `held()`를 다시 보고, 잃었으면 쓰지 않아요(I34). 그래서 겹칠 수 있는 창은 30분 넘게에서 밀리초로 줄어요. 남는 것: 확인과 `set` 사이는 원자적이지 않아서, "`holdStaleMs`보다 오래 멈춘 프로세스 + 같은 일지 폴더를 쓰는 다른 프로세스"에서 그 밀리초 창에 깨어나면 옛 후보가 덮을 수 있어요. 비공개 상태 저장소에 조건부 쓰기가 없어 0으로는 못 만들어요. 같은 기계가 통째로 잠들면 안 생기고, SIGSTOP·VM 일시정지·공유 폴더에서만 생겨요. 이것이 지원 범위의 끝이에요. (0.1.0-rc3부터 이미 있는 것: 새로 적다가 남의 내용을 보면 `hold`를 잃은 것으로 표시하고, `callTx`는 보내기 직전에 그 표시를 보고 잃었으면 보내지 않아요; unit `journal.unit.ts` "callTx under a hold taken over …", 변이 X17. `holdStaleMs`는 유한한 양수만 받고 새로 적는 간격은 `2**31-1`ms로 묶어요, Fable F2 권장 2.) **0.1.0 코드:** `held()`는 제출 직전에만 봐요. `settle`의 판정과 `ps.set` 사이에서 오래 멈추면 겹칠 수 있어요(Astra 8229cb2 가정 4-3).
- **B 묶음(B1):** `callTx`·`open()`이 자리에 남은 앞 호출을 정리하는 것도 이 조건 안이에요. 새 호출이 이미 쥔 잠금(`Liveness.withLock` + `hold`) 안에서 `settle()`을 불러서, `reconcile()`과 겹치지 않아요. `reconcile({ deadlineMs, signal })`이 멈춰도 정리 중이던 항목은 잠금을 쥔 채 끝까지 가요(결과는 `busy`, 끝나면 자기 `settled` 사건). 잠금을 놓고 다른 쪽에 넘기는 일은 없어요. unit `calltx.unit.ts` "B1 the next callTx without reconcile(): …", "B1 reconcile({ deadlineMs: 60 }) …"; model `reconcileA`(`signal`이 한 정리를 멈춘 사이).
- **ACCEPTANCE-RC3 주의 2(0.1.1-rc3): 이 guard 자신의 정리는 남의 `busy`가 아니에요.** 찾은 것: 다시 연 세션이 계속 `busy`라고 답했어요(lab `S4.refresh.reopen` 30회 중 6회에서 11번 연속, 인수 40회 중 6회). 잠금을 쥔 쪽은 세션 자신의 `watch()`였어요: ① 그 차례가 착지한 호출의 상태를 저장하는 동안(암호화 저장 약 42 ms)이나 인덱서 답을 기다리는 동안 앱이 `recover()`를 부르면 그때마다 `busy`, 그 사이의 누름은 `PendingCallError`였어요. lab은 1 ms마다 물어서 길게 보였지만, 인덱서가 느리면 실제로도 길어요. ② 끊긴 호출의 바이트를 다시 보낸 뒤(I47) 블록을 기다리는 동안(`waitMs`, 기본 120초) 잠금을 쥐었어요. 고른 동작: 한 guard의 두 번째 차례는 진행 중인 정리의 결과를 같이 받고(`ownSettle`: 정리 한 번, 저장 한 번, `settled` 사건 하나), `callTx`·`open()`·`resolve()`·`discard()`·`acknowledge()`는 그 정리가 끝나기를 최대 10초 기다렸다가 자기 차례를 해요(`lockAfterOwn`). 기다리는 대상은 **정리뿐**이에요: 진행 중인 호출(증명이 길 수 있음)과 다른 탭·프로세스가 쥔 것은 예전처럼 바로 `busy`예요. [읽기 … 실행] 구간이 겹치지 않는 것은 그대로예요(잠금은 언제나 하나). ②는 I47에 적었어요. 검사: unit `busy.unit.ts`(6줄, 980147d에서 여섯 모두 실패), Chromium 16번(진짜 Web Locks), 변이 X127·X130. 고친 뒤 lab 같은 칸 20회와 `S4.*.reopen` 120회에서 `busy` 0.
- **R5(I49): 잠금이 둘이에요.** 비공개 상태의 잠금 `k`(위의 것)는 읽기·짓기·넘기기·판정·쓰기 동안만 쥐고, 지갑과 블록을 기다리는 동안은 놓아요. 호출 잠금 `callLockOf(k)`(`k` + `.call`, 같은 `withLock` + `hold`)는 `callTx`·`open()`이 시작부터 끝까지 쥐어요. 그래서 ① 두 번째 누름은 예전처럼 바로 `PendingCallError`이고, ② 기다리는 동안 다른 탭·프로세스의 `reconcile()`은 `busy`가 아니라 그 항목을 정리할 수 있고, ③ 호출이 도는 동안 아무도 그 바이트를 또 보내지 않고(`callRunning`, I47), 사람의 결정(`resolve`·`discard`·`acknowledge`)도 받지 않아요. 이 guard 자신의 `reconcile()`·`watch()`는 자기 `callTx`가 넘긴 항목을 건드리지 않아요(`busy`, `inFlight`): 그 호출이 정리하고 `settled` 사건도 하나예요. [읽기 … 실행] 구간이 겹치지 않는 것은 그대로예요. **순서:** `callTx`는 호출 잠금 → `k`, 정리는 `k`를 쥔 채 호출 잠금을 물어봐요. 두 잠금 모두 기다리지 않고 바로 `BUSY`라 서로 물리지 않아요. `Liveness.withLock`이나 `journal.hold`를 직접 만들면 꼭 바로 `BUSY`(`null`)를 줘야 해요(V-I17의 순서 시험에 호출 잠금을 더함). **섞어 쓰기:** 이 판 전의 탭은 `k`만 알아서, 새 탭의 호출이 기다리는 동안 누르면 그 항목을 앞 호출로 정리해요(착지했으면 저장하고 새 호출을 보냄, 아니면 다시 보내고 `pending`). 저장은 제대로 되지만 새 탭이 아는 것을 옛 탭은 몰라요: ① 옛 탭은 `earlier`로 알리지 않고, 표시(I50)도 남기지 않아요. ② R4까지의 탭은 다시 보낸 것이 거절되면 새 탭의 항목에 `refused`를 적고, 그다음 누름이 그것을 옆으로 옮기고 지나가요. **고친 것(R7, 검토 2026-12-23):** 그때 새 탭의 `callTx`가 자리에 제 항목을 하나 더 만들었어요. 옆 사본에 적힌 `passedBy`가 없는 사본이라, 둘 다 착지하면 "이미 저장됨"으로 조용히 끝날 수 있었어요(전에 여기 적었던 "잃는 것은 없지만"은 틀린 말이었어요). 이제 옆 키(`sideKey(k, id)`)를 먼저 보고, 있으면 그 사본의 표시대로 정리해요(`double-landing`은 사람 몫). 검사: unit `told.unit.ts` "I35 its entry moved aside by another tab …", 변이 X195.

### I19. 메모리 속 항목은 일지보다 앞서지 않아요 (새로)

- **형식:** guard가 들고 있는 `entry`에 대해, 모든 `await` 지점에서 `entry = J(k)` 또는 `entry`가 `J(k)`보다 뒤처짐(앞서지 않음). `CallNotStoredError(entry, outcome)`가 항목을 남긴다고 말하면 `J(k).id = entry.id ∧ J(k).phase = entry.phase`.
- **찾은 구멍:** `update()`가 `journal.put` **전에** 메모리 항목을 바꿨어요. `submitting` 쓰기가 실패하면(디스크 가득·IndexedDB 오류, 아무것도 안 보냄) 메모리는 `submitting`, 일지는 `built`. 그래서 ① 보내지도 않은 거래를 "`pending`, 아직 들어갈 수 있음"이라고 알렸고 ② 살아 있는 이 프로세스가 주인인 `built` 항목이 남아 Node에서 그 상태를 **30분(`maxBuildMs`) 막았어요.** reg `I19`가 고치기 전 코드에서 실패해요.
- **고친 것:** `src/guard.ts:143-148` 새 항목을 만들어 저장한 뒤에야 메모리에 반영해요.
- **0.1.1 고침(I31, 0.1.1-rc1):** "항목을 남긴다"(`kept`, "the journal entry is kept")는 **방금 다시 읽어 확인한 사실**일 때만 말해요. 삭제를 시도했다가 실패하면 한 번 다시 읽어요: `J(k).id = e.id`면 `kept`, `J(k) = ⊥`이거나 읽기도 실패하면 `unknown`이에요. 추측으로 `kept`라고 쓰지 않아요. 삭제를 시도하지 않은 경로(`set`·I5 확인이 던짐)는 지금처럼 "남김"이 참이에요.
- **0.1.0 코드:** 삭제 직후 디렉터리 동기화(`syncDir`)가 `EIO`로 던지면 `settleOrKeep`가 "the journal entry is kept, run reconcile()"이라고 적는데, 항목은 이미 없어요. 모델이 삭제를 "끊김"으로만 넣고 "지운 뒤 던짐"으로는 넣지 않아서 못 잡았어요(Astra 8229cb2 경로 3).
- **검사:** reg `I19`; model(`CallNotStoredError`마다 일지와 대조). 0.1.1-rc1: model의 "결과가 `kept`라 했으면 일지에 그 id가 있음" 검사, runtime `checkCleanupClaim`, unit `calltx.unit.ts` "I31 …" 4줄.

### I20. 끝난 `callTx`는 살아 있는 예약을 남기지 않아요 (새로)

- **형식:** `callTx`가 (어떤 결과든) 끝나면 `¬∃e ∈ J: pre(e) ∧ alive(e.owner) ∧ e.owner = 이 프로세스`.
- **왜:** 남으면 끝난 호출이 같은 상태의 다음 호출을 `maxBuildMs`(30분) 동안 막아요(Node; 브라우저는 잠금이 풀려 곧 넘겨받음).
- **지키는 곳:** `src/guard.ts:287`.
- **검사:** model(매 `callTx` 뒤).
- **남은 틈(고치지 않음):** 제출 전 실패 뒤 `journal.remove` 자체가 실패하면 `.catch(() => {})`로 삼키고 예약이 남아요. model이 처음 찾았고, 지금은 이 경우만 model에서 알려진 틈으로 빼 두었어요. 고치려면 "이 프로세스에서 끝난 호출 id"를 liveness가 알아야 해서 작은 수정이 아니에요.
- **G 고침(권장, `39b1e63`):** 이 틈을 좁혔어요. 키의 잠금을 이 실행이 쥐고 있을 때(한 키에 한 호출·정리), 주인이 **이 실행**(`owner.run`)인 제출 전 항목은 끝난 앞 호출의 잔여물이에요. 이제 살아 있는 주인으로 보지 않고 그 자리에서 지워요(`dropped`, `reason: 'never-sent'`, `settled` 사건 하나). 그래서 같은 실행의 다음 호출이 `maxBuildMs` 동안 `busy`로 막히지 않아요. 다른 실행(다른 프로세스·탭)의 잔여물은 예전처럼 주인이 죽거나 `maxBuildMs`가 지나야 지워요. unit `calltx.unit.ts` "FABLE-G rec 3 / 4 / 5 / 7: … this run's own 'built' leftover is dropped …"; 변이 X60.

- **ACCEPTANCE-RC3 #2에서 고침:** 보내기 전에 `InvariantError`로 끝난 호출도 제 예약을 지워요. 정착 창을 기다리는 동안 거절된 호출이 착지했는데 상태 저장소가 그 상태를 간직하지 못하면(I5) 새 호출은 던지고 끝나는데, 예약이 `built`로 남아 다른 탭이 끝난 호출을 기다렸어요(`FC_RUNS=30000` seed -599068399이 찾음; 980147d에도 있던 틈). 넘긴 뒤의 `InvariantError`는 예전처럼 아무것도 바꾸지 않아요. unit `settling.unit.ts`, model 예시, 변이 X126. **`open()`도 같아요(R4):** 같은 자리에서 I5로 던지면서 제 `submitting` 항목을 남겨, 보내지 않은 호출을 TTL + 여유까지 지켜봤어요(모델 기본 실행 seed 911484218이 찾음). 이제 제 항목만 지워요. 변이 X147.

### I21. 모든 항목에는 빠져나갈 길이 있어요 (새로, 16진수 길은 막음, 손상된 항목은 12/20 `discard(key, { force: true, reason })`)

- **형식:** 모든 `e ∈ J`에 대해, 체인이 답하는 한 `reconcile`·`resolve`·`discard` 중 하나가 언젠가 `e`를 지울 수 있어요. 나눠 보면:
  - 읽을 수 없음 → `discard(k)`. 다른 망 → `discard(k)`(I14).
  - `stuckReason(e) = null`(guard가 쓰는 꼴) → 체인이 TTL+여유 넘어 답하면 `decide`가 지우거나(`delete`/`save`), 체인이 착지(`SucceedEntirely`·`FailFallible`)를 보여서 `undecidable`/`conflict`로 `resolve`에 남겨요. 제출 전 항목은 주인이 죽거나 `maxBuildMs`가 지나면 지워요.
  - `stuckReason(e) ≠ null`(**손상된 항목**: 제출된 항목인데 번호 없음·16진수 번호 없음·TTL 없음·깨진 TTL, 또는 제출 전 항목인데 `owner` 없음·`updatedAt` 깨짐) → `discard(k, { force: true, reason })`. 단 16진수 번호가 있고 체인이 착지를 보이면 거부하고 `resolve`로 가요(번호만 있으면 `resolve`는 TTL 없이도 돼요).
  - 그 전제로 guard가 적는 번호는 모두 16진수예요: `phase(e) ∈ {submitting, submitted} ⇒ e.txIds ≠ ∅ ∧ ∀t ∈ e.txIds: t ∈ [0-9a-fA-F]+`. 그래서 guard가 쓴 항목은 `stuckReason = null`이에요(I4·I21 runtime).
- **막은 길 1 (16진수, 12/20):** 인덱서는 16진수 번호만 묻고, 16진수가 하나도 없으면 답 없음(던짐)이에요. 그래서 `inspect()`가 16진수 아닌 번호를 주면 그 항목은 영원히 `offline`이었어요. 이제 제출 래퍼가 `submitting`을 적기 **전에** 번호를 걸러요(`src/guard.ts:259-263`): 앞의 `0x`를 떼서 16진수면 뗀 값을 적고(`normTxId`, `src/core/invariants.ts:37`), 아니거나 번호가 없으면 **보내지 않고** 던져요(항목은 `built`라 지워짐). 노드가 돌려준 번호가 16진수가 아니면 그 번호만 적지 않아요(`:257-259`). `checkSubmittable`이 제출 직전에 한 번 더 봐요(I21 runtime, `src/core/invariants.ts:68`).
- **막은 길 2 (손상된 항목, 12/20 T10):** 0.1.0-rc1까지는 같은 망의 손상된 항목이 `decide`에선 `undecidable`/영원한 `pending`/`offline`, `resolve`는 착지가 안 보여 거부, `discard`는 같은 망이라 거부 → 빠져나갈 길이 없었어요(그 상태의 다음 호출이 영원히 막힘). 이제 `discard(key, { force: true, reason })`(`src/guard.ts:384-419`):
  - **조용히 돌지 않아요:** guard가 스스로 부르지 않아요. `force: true`와 비지 않은 `reason`이 둘 다 있어야 하고(없으면 거부, 아무것도 안 바뀜), `force` 없이 부르면 거부하면서 이 탈출구와 이유(`stuckReason`)를 알려요. 지우면 `resolved` 사건(`action: 'force-discard'`, `entry`: 동결 사본 `EntryInfo`, `detail`: 손상 이유 + `reason`)을 내고 같은 기록(`DiscardRecord`)을 돌려줘요. 기록은 사건과 반환값에 남아요. 일지 자체에는 남기지 않아요(키마다 한 항목이라 남기면 다음 호출을 막아요).
  - **정할 수 있는 항목엔 안 써요:** `stuckReason(e) = null`이면 거부(`use reconcile() or resolve()`). 16진수 번호가 있으면 체인에 먼저 물어요: 답이 없으면 거부, 답의 망이 다르면 거부, `SucceedEntirely`·`FailFallible`이면 거부(`use resolve()`). 빈 답이나 `FailEntirely`일 때만 지워요. 망은 `discard`처럼 `genesis()`로 먼저 봐요(인덱서가 내려가 있으면 거부, I7).
  - **비공개 상태는 건드리지 않아요.** 후보 상태(`nextPrivateState`)는 항목과 함께 사라져요. 필요하면 지우기 전에 앱이 자기 `JournalStore`에서 직접 읽어요(guard 밖, I25 범위 밖).
  - 판정 함수 `stuckReason`(`src/core/invariants.ts`)는 `decide`를 바꾸지 않아요. (T10 2차: 깨진 TTL은 이제 `decide`에서도 `undecidable`, I17.)
  - **G 고침(I38):** `stuckReason(e) = null`인데 era만 다른 항목(I37)도 `force`로 나가요. 단 체인 시간이 TTL + 여유를 넘고 체인이 착지를 보이지 않을 때만이에요(그 전에는 거부). `force` 없이 부르면 "It is not settled from the chain by this guard"라고 알려요.
  - `doctor`(`bin/call-guard.ts`)는 `stuckReason`이 이름을 붙이는 항목마다 `stuck:` 줄에 이유와 `guard.discard('<key>', { force: true, reason: '<why>' })` 안내를 보여 줘요(unit `doctor.unit.ts` "doctor on stuck entries").
- **검사:**
  - unit `settle.unit.ts` "I21 damaged entries"(손상된 꼴 10가지가 `reconcile`만으로는 `undecidable`/`offline`/`busy`로 남음, 깨진 TTL은 T10 2차부터 `undecidable`), "I21 force discard needs { force: true } and a reason"(거부·사건 없음·일지 그대로), "I21 force refused"(정할 수 있는 항목, 살아 있는 주인, 체인이 착지를 보임, 체인 못 물음 → 거부, 항목 남음), "I21 landed tx with a broken TTL leaves through resolve()", "I21 force discard removes all 8 stuck shapes"(사건 = 반환값, 동결 사본, 후보 상태 표지 없음, 비공개 상태 그대로, 이미 없으면 `null`·사건 없음).
  - prop A `I21 every entry stuckReason() does not name has a way out once the chain answers`(손상된 꼴을 섞은 무작위 항목 3000개: `stuckReason = null`이면 TTL+여유 뒤 답에 `decide`가 지우거나 착지로 `resolve`에 남김; 번호·TTL이 없거나 깨진 항목은 빈 답으로 절대 안 지움).
  - prop B `I21 force discard over 500 random journals`(건강한·손상된 항목을 섞은 일지에서 `reconcile` 전후로 `force`를 시도: 지우면 언제나 `stuckReason ≠ null`이고 체인이 착지를 안 보이고 비공개 상태 그대로, 사건에 `reason`과 동결 사본; 거부하면 일지·상태 그대로; 끝에 `resolve('drop')`까지 하면 일지가 **언제나 빔**).
  - model: `damage` 단계(번호 없앰·16진수 아닌 번호·TTL 없앰·깨진 TTL)와 `force` 단계를 섞고, `force`가 `stuckReason = null`인 같은 망 항목을 지우면 위반. 마무리(I24 뒤)에서 남은 항목마다 `discard`(다른 망)·`force`(손상, "use resolve"면 `resolve('drop')`)·`resolve('drop')`(착지)를 해서 **하나라도 실패하거나 남으면 I21 위반**.
  - 변이 확인(2026-12-20): ① `force`면 `stuckReason` 검사를 건너뛰게 → unit "force refused", prop B, model 모두 잡음. ② 착지 거부 줄을 없앰 → unit, prop B가 잡음. ③ `stuckReason`이 깨진 TTL을 못 보게 → unit, prop A가 잡음.
- **남은 틈(한계로 둠):**
  - 인덱서가 뒤처져서 착지한 거래를 아직 못 보여 주면(지표 지연, 따라잡는 중), 깨진 TTL + 16진수 번호 항목을 `force`가 지울 수 있어요. TTL이 깨져서 "TTL+여유까지 기다림"을 쓸 수 없기 때문이에요. 사람이 `reason`을 적고 고르는 손실이고, model은 이 경우를 사람 몫으로 셉니다. 이유: 깨진 TTL로는 체인 증명이 원리적으로 불가능해요.
  - 직접 만든 `ChainReader`가 16진수 아닌 번호에도 답한다면 그 항목은 실제로는 정할 수 있는데 `stuckReason`은 손상으로 봐요(번호를 묻지 않고 `force` 허용). guard는 그런 번호를 쓰지 않으니 외부 작성자일 때만이에요.
  - 제출 전 손상된 항목을 `force`로 지우는 순간 다른 프로세스가 같은 호출을 만들고 있었다면, 그 호출은 다음 `put`에서 항목을 다시 만들어요(`put`은 `J(k) = ⊥`이면 씀). 잃는 것은 없지만 I6의 `create` 경로를 거치지 않아요. guard는 `owner` 없는 항목을 쓰지 않아요.

### I22. 사건은 이미 저장된 사실만 알려요 (새로)

- **형식:** `emit(journal, e) ⇒ J(k).phase ≥ built`, `emit(submitted, e) ⇒ J(k).phase = submitted`, `emit(settled, stored|dropped)`는 저장·삭제가 끝난 뒤에만.
- **0.1.1 고침(I31, 0.1.1-rc1):** `settled`/`stored` 사건은 **저장(`S.set` + I5 확인)이 끝난 뒤**에 나가요. 일지를 지웠는지는 사건의 `journal` 칸(`removed`·`kept`·`unknown`)이 말해요. 그래서 "`stored` 사건 ⇒ 일지 삭제 끝남"은 더는 성립하지 않고, "`stored` 사건 ⇒ 저장 끝남"과 "`journal: 'removed'` ⇒ 삭제 끝남"으로 나눠요. 잠금 해제 실패는 `warning` 사건(`code: 'hold-release-failed'`)으로 알려요(I30).
- **지키는 곳:** `src/guard.ts:251, 277`와 `settle` 뒤의 `emit`. `resolved` 사건(`resolve`·`discard`·`force`)은 `journal.remove`가 끝난 뒤에만 나가요(`:372-373`, `:391-417`).
- **검사:** model(`journal`·`submitted` 사건마다 일지 확인); unit `settle.unit.ts` "I21 force discard removes all 8 stuck shapes"(`resolved` 사건 = 지운 뒤의 반환값), "refusals change nothing and emit nothing".
- **B 묶음(B1, B3):** ① 자리에 남은 앞 호출을 `callTx`·`open()`이 정리하면 `settled` 사건이 꼭 하나 나가요. 죽은 주인의 예약을 넘겨받는 경우도 이제 조용히 지우지 않아요. ② `beforeSubmit` 사건은 `submitting`이 지속 저장되고(`update` 성공) 다시 읽어 확인한(`checkSubmittable`) 뒤에만 나가요: `emit(beforeSubmit, e) ⇒ J(k).phase = submitting ∧ J(k).txIds·ttl 있음`. 호출마다 한 번이고, 기다리지 않아요(처리기가 제출을 붙잡지 못해요). `open()`이 `submitting`으로 적을 때도 같아요. ③ `reconcile()`이 멈춘 뒤 백그라운드에서 끝난 정리는 끝날 때 자기 `settled` 사건을 내요. unit `calltx.unit.ts` "B3 events: journal(built) -> beforeSubmit (durable 'submitting' with ids and TTL, submitTx not called yet) -> submitted -> settled; none for a call refused before", "B1 a dead process's reservation: dropped with a settled event …", "B1 reconcile({ deadlineMs: 60 }) …"; model "B3 `beforeSubmit`은 지속된 `submitting` 위에서만, 제출마다 그 앞에 하나"; 변이 X41·X44·X47.
- **빈 곳:** 제출 전 실패로 이 호출이 자기 항목을 지운 경우에는 `settled` 사건이 없어요. 안전 문제는 아니고 화면·측정(`windowMs`)이 그 경우를 못 봐요. (`callTx` 정리 중 저장소가 던진 경우는 12/20부터 `settled`/`offline` 사건이 나가요. 죽은 주인의 예약을 넘겨받는 경우는 B 묶음부터 사건이 나가요.)

### I23. 한 항목의 실패가 다른 항목의 정리를 막지 않아요 (새로, 12/20 고침)

- **형식:** `reconcile()`에서 항목 `a`의 `settle`이 던져도 `b ≠ a`는 정리돼요. `a`는 일지에 남고 결과는 `offline`이에요. `InvariantError`였다면 모든 항목을 본 뒤 다시 던져요.
- **0.1.1 고침(I33 가, 0.1.1-rc1):** 잠금 안에서 그 항목을 **다시 읽다가** 던져도 같은 규칙이에요: 그 항목의 결과는 `offline`(`JournalUnreadableError`면 `unreadable`), 항목은 남고, 사건 1건이 나가고, 다른 항목은 계속 정리해요. "없음"이나 "다른 id"일 때만 결과에서 빼요.
- **0.1.0 코드:** `guard.ts:378`의 `journal.get(e.key).catch(() => null)`이 읽기 오류를 "없음"으로 바꿔 그 항목을 결과에서 빼요. 사건도 0건이에요. 잘못 쓰는 것은 없지만(항목 보존, 다음에 성공) 위 형식("`a`는 일지에 남고 결과는 `offline`")을 어겨요(Astra 8229cb2 경로 5).
- **지키는 곳:** `reconcile`의 항목별 `try`(`src/guard.ts`).
- **무엇이 던졌는지(ACCEPTANCE-RC3 #9):** 정리가 던져서 `offline`이면 결과(`SettleResult`·`CallNotStoredError`·`settled` 사건)에 `fault`(던진 오류의 클래스 이름, 이름만)를 실어요. 체인이 답하지 않은 `offline`에는 없어요. 찾은 것(F9): 다른 망의 저장소에 붙은 뒤의 호출은 착지해도 저장이 거부되는데, 시작 길은 "연결이 돌아오면 저절로"라고 했어요. 저절로 풀리지 않는 까닭(다른 망, 바뀐 비밀, 설정 오류)은 이제 제 권고를 받아요. 시작 길에서는 항목 하나의 `InvariantError`가 앱의 시작을 막지 않아요: 그 줄이 `reason: 'invariant'`, 권고 `stopped`예요. 검사: unit `start.unit.ts` "ACCEPTANCE-RC3 …" 3줄, 변이 X131–X135.
- **검사:** unit `test/settle.unit.ts` "I23 one failing entry". 0.1.1-rc1: unit `settle.unit.ts` "I33 a failed read again under the lock: that entry offline …"(목록 뒤 재조회 `EIO`), 변이 X29.
- **B 묶음(B1):** 마감(`deadlineMs`)이나 `signal`도 한 항목의 실패처럼 다뤄요. 멈춘 뒤 아직 보지 않은 항목은 `offline`(`detail: 'not looked at: …'`, 읽기·쓰기 없음; G 고침부터 `journal: 'unknown'`, `reason: 'not-looked-at'`, I40), 그 순간 정리 중이던 항목은 `busy`(`journal: 'unknown'`: 백그라운드에서 지워질 수 있어서)예요. 어느 항목도 결과에서 빠지지 않고, 멈춘 뒤에는 새 항목을 판정하지 않아요. 일지 목록을 제때 못 읽으면 던져요(아무것도 정리 안 함). unit `calltx.unit.ts` "B1 reconcile({ deadlineMs: 60 }) returned in … ms: in-flight entry busy (journal unknown), the next offline (kept, nothing read); …", "B1 reconcile({ signal }) aborted mid-way: …", "B1 reconcile deadline while the journal lists: throws (nothing settled); …"; 변이 X39·X40. R10(모델이 찾음): S8의 "사람 몫의 결과를 한 번 더 정리"(I32)도 마감과 `signal`에 멈춰요. 전에는 그동안 저장소나 체인이 답하지 않으면 `reconcile()`이 끝나지 않았어요. 멈추면 앞서 낸 결과가 그대로 남고(결정은 I32가 다시 확인), 뒤에서 끝난 정리는 제 `settled` 사건을 내요(변이 X218).

### I24. 체인이 답하고 TTL+여유가 지나면 사람 몫만 남아요 (새로)

- **형식:** 인덱서가 답하고, 모든 주인이 죽었고, 체인 시간이 모든 `e.ttl + m`을 넘은 뒤 `reconcile`을 하면, 남는 항목의 결과는 `{foreign, undecidable, conflict}`뿐이에요. 손상된 항목(`stuckReason ≠ null`, guard가 쓰지 않는 꼴)은 이 조건 밖이고 I21이 맡아요.
- **검사:** model 각 시나리오 끝의 마무리 단계(손상된 항목 제외), 이어서 I21 마무리(남은 항목 모두 사람 몫으로 지워짐).

### I25. 평문 비공개 상태는 오류·사건으로 나가지 않고, 호출자가 쥔 객체는 일지와 이어져 있지 않아요 (새로, 2차 필수 2)

- **형식:** guard가 밖으로 주는 모든 항목 `x`(`PendingCallError.entry`, `CallNotStoredError.entry`, `GuardEvent`의 `entry`, `reconcile()` 결과의 `entry`, `pending()`의 `entries`)에 대해 `x = entryInfo(e)`: `'nextPrivateState' ∉ x`, `Object.isFrozen(x) ∧ Object.isFrozen(x.txIds) ∧ Object.isFrozen(x.owner)`, 그리고 `x`는 guard가 들고 있는 `entry`나 저장소 값과 같은 객체가 아니에요. 남는 칸: `key, id, contractAddress, privateStateId, circuitId, phase, prevHash, nextHash, txIds, ttl, network, createdAt, updatedAt, owner`. 따라서 호출자가 `x`를 무엇으로 바꾸려 해도 다음 일지 쓰기 `J(k)`는 그대로예요.
- **왜:** 앱은 오류와 사건을 흔히 로그·오류 보고 서비스로 보내요. 거기 평문 후보 상태(비밀 키 등)가 들어 있으면 I16(일지는 암호화)이 무의미해져요. 그리고 0.1.0-rc1의 사건은 guard가 다음 `update()`에서 펼쳐 쓰는 **바로 그 객체**를 줬어요: `onEvent`에서 `entry.phase`나 `nextHash`를 고치면 다음 일지 쓰기에 그대로 들어갔어요(I12·I13을 밖에서 깰 수 있었음).
- **지키는 곳:** `entryInfo`(`src/core/types.ts:35-43`), 오류 생성자(`src/guard.ts:30-45`), 사건(`:251, 277, 290, 298, 338-339`, discard `:391`), `pending()`(`:422`). 형은 `EntryInfo`(읽기 전용, `nextPrivateState` 없음).
- **검사:** unit `calltx.unit.ts` 14번: 후보 상태에 표지(`CANDIDATE-SECRET`, 바이트 `deadbeef`)를 넣고, 파일 전체 시나리오(1–13번)의 모든 사건·오류 + `reconcile` 결과 + `pending()`을 `JSON.stringify`(bigint·바이트도 펼침)해서 표지와 `nextPrivateState`가 없는지 봐요. `journal` 사건 처리기가 `phase`·`nextHash`·`circuitId`·`txIds`·`owner`를 바꾸려 해도 실패하고, 그 뒤 일지 쓰기(`built → submitting → submitted`)가 원래 값인지 봐요. `CallNotStoredError.entry`를 고치려 해도 일지 항목이 그대로인지 봐요. model: 모든 사건·`callTx` 오류·`reconcile` 결과마다 "동결 사본이고 `nextPrivateState`와 후보 상태 칸(`from`)이 없음"을 봐요.
- **변이 확인(2026-12-20):** `journal` 사건에 실제 `entry`를 주게 되돌리면 model 첫 시나리오에서 I25 위반, unit 14번도 실패.
- **범위 밖:** `JournalStore`는 호출자가 직접 만든 객체라 그걸 읽으면(`FileJournalStore.list()`) 평문이 나와요. `doctor`는 T10 2차부터 `FileJournalStore.open(dir, pw, { readOnly: true }).listInfo()`(`EntryInfo`, 평문 없음)만 써요. guard를 거치지 않는 길이라 이 조건 밖이에요. `InvariantError`·그 밖의 오류 메시지에는 항목이 들어가지 않아요. `owner`(pid, 호스트, 실행 난수)는 남겨요: 비공개 상태가 아니고 `busy` 진단에 써요.

### I26. 일지에 적거나 해시로 비교하는 비공개 상태는 코덱이 정확히 되살리는 값뿐이에요 (새로, Fable F 필수 1)

- **형식:** 값 범위 `V` = `null`, 불리언, 문자열, 유한한 수(`-0` 제외), `bigint`, `Uint8Array`(정확히 그 원형; `Buffer`·하위 클래스 아님), 빈 칸·덧붙은 속성 없는 배열, 원형이 `Object.prototype`이나 `null`인 객체(자기 속성이 모두 열거 가능한 문자열 열쇠의 데이터 속성)로 이것들을 담은 것. 단 열쇠가 코덱 표지 `$b`나 `$u` **하나뿐인** 객체, 순환, 맨 위가 아닌 자리의 `undefined`는 빼요(맨 위의 `undefined`·`null`은 "아직 상태 없음"이고 둘은 같은 값으로 봐요). 그러면:
  - `x ∈ V ⇒ decode(encode(x))`가 `x`와 같은 값(깊은 비교; `null` 원형은 `Object.prototype`으로 돌아옴).
  - `x, y ∈ V ⇒ (h(x) = h(y) ⇔ x = y)`. `h`는 열쇠를 정렬한 정규 문자열의 SHA-256이라 **열쇠 순서와 무관**해요(Fable F 권장 5).
  - `callTx`는 `S(k)`(바탕)와 `nextPrivateState`(후보)가 둘 다 `V`일 때만 `built`를 적어요. 아니면 `JournalValueError`(경로 `path`, 종류 `kind`)를 던지고, 그때 항목은 `reserved`라 지워지고 노드에는 아무것도 가지 않아요.
  - `settle`은 체인이 `SucceedEntirely`를 보일 때 읽은 `S(k)`가 `V` 밖이면 해시로 정하지 않아요: `o.storedHash`를 어떤 해시와도 같지 않은 표지(`out-of-range:<path>`)로 두어 `decide`가 `conflict`(할 일 없음, 항목 남음)를 골라요. 바탕·후보는 `V`라서 범위 밖 값은 둘 다와 다르니 I2의 `conflict` 정의와 맞아요. `detail`에 경로를 적어요.
  - `resolve(k, { set: x })`는 `x ∉ V`면 아무것도 읽거나 쓰기 전에 `JournalValueError`.
  - **R4:** `JournalValueError`의 `path`와 문구는 객체 열쇠를 이름이 아니라 자리(`{#n}`: 정렬하지 않은 자기 열쇠 순서의 n번째, 1부터)로 말해요. 열쇠가 비밀일 수 있어서예요(예: 주소 → 금액 표). 배열 자리(`[3]`)는 그대로예요. 변이 X139.
- **왜:** `encode`는 `bigint`·`Uint8Array`만 따로 적고 나머지는 `JSON.stringify`에 맡겨서, `Map`·`Set`·`Date`·클래스 인스턴스는 내용과 상관없이 `{}`, `NaN`·`Infinity`는 `null`이 됐어요. 그래서 ① 호출이 `Map` 안만 바꾸면 `prevHash = nextHash`라 착지 뒤 "already saved"로 **저장 없이** 일지를 지웠고(끊김 없이도 새 상태를 잃음), ② 끊긴 뒤 `reconcile`은 일지에서 되읽은 `{}`를 저장해 상태를 **망가뜨렸어요**. I5의 다시 읽기 검사도 같은 해시라 못 봤어요. midnight-js의 Level 공급자는 superjson으로 이런 값을 그대로 저장하니 SDK에서는 정상인 상태예요. 코덱을 넓히는 대신(일지 형식이 바뀜) 닫힌 실패로 막았어요.
- **지키는 곳:** `src/core/codec.ts` `assertJournalable`·`JournalValueError`·`canonical`, `src/core/hash.ts` `stateHash`(정규 문자열), `src/guard.ts:247, 250`(`callTx`: 바탕은 빌드 전, 후보는 `built` 전), `:174-180, 186`(`settle`), `:356`(`resolve`).
- **검사:** unit `test/journalable.unit.ts`: 범위(허용 22꼴, 거부 26꼴과 경로), 열쇠 순서 무관 해시·왕복, `callTx`의 후보에 `Map`·`Set`·`Date`·클래스·`NaN` → `JournalValueError`(경로), 노드 호출 0, 일지 0, 사건 0, 다음 평범한 호출은 저장됨; 바탕에 `Map` → 빌드 전에 거부; 대기 중 앱이 `Map`을 써 넣은 뒤 `reconcile` → `conflict`(경로가 `detail`에), 저장소 그대로, 항목 남음; `resolve({ set: Map })` 거부, `resolve('store')`는 저장; 열쇠 순서가 바뀐 저장 상태도 `stored`. prop `I26 allowed range …`(왕복), `I26 stateHash injective …`(무작위 두 값: 해시가 같음 ⇔ 값이 같음, 작은 잎 도메인으로 `1`·`1n`·`"1"`, `[]`·`{}`, 바이트·배열, 표지 비슷한 열쇠가 실제로 만남), `I26 a value outside the range anywhere inside is refused with its path`. unit `hash.unit.ts`(정규 문자열 고정). 변이 X14(`callTx`의 검사 두 줄 뺌)·X15(`settle`이 범위 밖 저장 상태도 해시로 판정)를 `journalable.unit.ts`가 잡아요(`test/logs/mutants-F2.txt`).
- **옮기는 법(사용자):** 상태에 `Map`·`Set`·`Date`·클래스 인스턴스·`Buffer`가 있으면 평범한 객체·배열로 바꿔 저장하세요(예: `Map` → `[[k, v], …]` 또는 문자열 열쇠 객체, `Set` → 배열, `Date` → 밀리초 수, `Buffer` → `new Uint8Array(buf)`). [REFERENCE](REFERENCE.md)의 전제와 [LIMITS](LIMITS.md) 참고.
- **해시가 바뀜(판 올림 주의):** `stateHash`가 열쇠를 정렬하므로 rc1이 남긴 일지 항목의 `prevHash`·`nextHash`는 열쇠가 이미 정렬된 상태가 아니면 새 해시와 달라요. 그런 항목은 `conflict`(안전한 쪽, `resolve()`로 정함)가 돼요. `resolve(key, 'store')`는 rc2까지 일지의 `nextHash`(rc1 해시)와 비교해서 저장한 뒤 거짓 I5 오류를 냈어요. 0.1.0-rc3부터 방금 쓴 값의 `stateHash`와 비교해요(Fable F2 권장 1; unit `journalable.unit.ts` "rc1 entry …", 변이 X16). 올리기 전에 rc1로 `reconcile()`해서 일지를 비우는 게 깔끔해요.
- **기계로 못 보는 것:** 실제 DApp 상태에 이런 값이 얼마나 흔한지는 조사하지 않았어요(Fable 검토도 추론). 범위는 닫힌 쪽이라, 예전에 조용히 통과하던 상태(예: 바이트를 `Buffer`로 든 상태)가 이제 `JournalValueError`로 멈춰요.

### I27. 다른 계정의 항목은 이 계정 저장소에 저장하지도, 지우지도 않아요 (새로, rc4, Fable 분류 A11)

- **형식(0.1.1, I29):** `otherScope(e, s) := e.scope ≠ s`(⊥ 포함, `s = o.scope`, guard의 `GuardOptions.scope`). 그래서 `scope` 있는 guard에게 `scope` 없는 항목도 "다른 계정"이에요(I29). (0.1.0 코드의 정의는 `e.scope ≠ ⊥ ∧ e.scope ≠ s`였어요: `decide.ts:50`. 0.1.1-rc1에서 바꿨어요.) 그러면 제출 전·뒤 모두 `otherScope(e, o.scope) ⇒ d = {outcome: foreign, action: none}`. 관측 종류 검사(I15) 다음, 다른 어떤 판정보다 먼저예요. `resolve(k, …)`는 `otherScope(J(k), s)`면 아무것도 읽거나 쓰기 전에 거부해요. `discard(k)`도 거부해요(다른 망 항목이어도). `discard(k, { force: true, reason, allowOtherScope: true })`만 그 뒤의 규칙(다른 망 항목은 지움; 이 망이면 I21: 손상된 항목만, 착지했으면 거부, 체인 못 물으면 거부)으로 계속 가요. rc4는 `force`만으로 계속 가서, 다른 계정의 멀쩡한 항목도 다른 망 것이면 지웠어요(Fable F4 권장 3, rc5에서 좁힘). `scope`가 있으면 `e.scope = s`로 적고 키에 섞어요: `keyOf(c, p, s) = sha256(s \0 c \0 p)`.
- **왜:** 일지 키가 (계약, 비공개 상태 id)뿐이라, 두 계정이 한 일지 저장소(같은 IndexedDB 이름·비밀번호, 같은 폴더)를 쓰면 계정 B의 `reconcile`이 계정 A의 항목을 B의 저장소(midnight-js의 비공개 상태 저장소는 계정별, `levelPrivateStateProvider({ accountId })`)와 비교했어요. 두 계정의 시작 상태가 같으면(`{ votes: 0 }` 같은 정해진 초기값) `prevHash`가 맞아 **A의 후보를 B 저장소에 저장하고 A의 항목을 지웠어요**(A는 상태를 잃고 B는 틀린 상태). 시작 상태가 다르면 `conflict`였지만 B가 `resolve('drop')`하면 A의 후보가 사라졌어요. 재현: Fable `/tmp/astra-triage/acct.ts`(rc3 `src/` 그대로), unit `settle.unit.ts` "I27 repro without scope …"(같은 상태 → `stored`·B 저장소에 A 후보·A 항목 지워짐, 다른 상태 → `conflict`).
- **고친 것:** `GuardOptions.scope`(권장: `walletProvider.getCoinPublicKey()`, SDK의 `accountId`와 같은 값, 또는 앱의 계정 id). 비밀이 아니라 `EntryInfo`에도 실려요. 다른 계정 항목은 체인에 묻지도, 이 계정 저장소를 읽지도 않아요.
- **지키는 곳:** `src/core/decide.ts:49-52, 64, 70`(`otherScope`, `foreign`), `src/core/invariants.ts:81`(`checkDecision`, 저장·삭제 전), `src/guard.ts:204`(settle 관측), `:247, 260`(키·항목), `:264-271`(올림: 옛 항목이 있으면 자리 안 잡음), `:407`(resolve), `:455`(discard), `src/core/hash.ts:46`(`keyOf`).
- **검사:** unit `settle.unit.ts` "I27 …" 5줄(두 경우: B의 `reconcile` → `foreign`, B 저장소 그대로, A 항목 남음, B의 `resolve`·`discard`·`force` 거부, B의 같은 쌍 호출은 B에 저장, A의 `reconcile` → A에 저장; `scope` 없는 guard도 `scope` 있는 항목은 `foreign`; 올림: 옛 항목이 새 호출을 막고 `scope` guard가 예전처럼 정리(**0.1.1-rc1에서 기대값을 뒤집었어요:** `scope` guard는 `foreign`, 같은 저장소의 `scope` 없는 guard가 정리, "I29 upgrade: …"); rc5: 읽을 수 없는 옛 항목·옛 자리 `get()`의 `EIO` → 새 호출 거부, 전송 0; 다른 계정 + 다른 망 항목의 `force`는 `allowOtherScope` 없이 거부); prop `I27 another account => foreign, no action`(그리고 `scope` 없는 항목은 guard의 `scope`와 상관없이 예전과 같은 판정. **0.1.1-rc1에서 둘로 나눴어요**(prop `I27/I29 e.scope != o.scope …`, `I27/I29 both without scope …`): "`e.scope ≠ o.scope` ⇒ `foreign`·`none`(⊥ 포함)"과 "둘 다 ⊥ ⇒ 예전 판정"으로 나눠요), `runtime checkDecision accepts …`, `runtime checkDecision rejects 8 …`(다른 계정 저장·삭제 → `InvariantError('I27')`); model(시나리오 3개 중 2개에서 `scope`를 주고 `account` 단계로 계정 A↔B 전환, 계정마다 저장소, 시작 상태 같음; 다른 계정 후보를 저장하면 위반, `xresolve`로 다른 계정 항목 `resolve`·`discard`가 받아지거나 무엇이든 바뀌면 위반, 마무리는 계정마다 따로) + 고정 시나리오 1개(A11 재현) + 올림 고정 시나리오 2개(rc5, F4 권장 8: `scope` 없는 guard의 호출이 착지 뒤 저장 전에 죽고 `upgrade` 단계로 `scope` guard가 시작; 옛 항목이 있는 쌍의 `scope` 호출이 나가면 위반, 옛 자리 읽기 `EIO` 중에도; 아직 착지 안 한 옛 항목 변형); 변이 X18(decide의 범위 검사 두 줄과 settle의 조회 생략을 뺌)을 `settle.unit.ts`·`invariants.prop.ts`가 잡아요; X19(올림 검사의 `.catch(() => null)` 되살림)·X21(`allowOtherScope` 확인 뺌)도 덤 변이; 실제 Chromium `test/browser/run.ts` 7번(한 프로필에 두 계정).
- **옛 항목(0.1.1, I29로 옮김):** "호환" 문단을 지웠어요. `scope` 없는 항목(rc3 이하, 또는 `scope` 없이 만든 guard)은 `scope` 있는 guard가 저장·삭제·`resolve`하지 않아요(I29). 빠져나갈 길은 그 항목을 만든 계정에서 **`scope` 없는 guard(이전 설정)**로 `reconcile()`하는 것이고, 계정이 없어졌으면 `discard(key, { force: true, reason, allowOtherScope: true })`예요. 반대로 `scope` 있는 항목은 `scope` 없는 guard에게도 `foreign`이라, 한 번 `scope`를 주기 시작하면 계속 줘야 해요. **0.1.0 코드:** `scope` 있는 guard도 옛 항목을 예전처럼 정리해서, 다른 계정 B의 guard가 열면 B 저장소에 쓰고 원래 일지를 지웠어요. 시작 상태가 다르면 `conflict` 뒤 B의 `resolve('store')`가 A의 후보를 B 저장소에 넣었어요(Astra 4fbb9c4 반례 2, Fable 재현 `sk:"A"`). 0.1.0은 공개된 적이 없어 지킬 호환 사용자가 없어요.
- **남은 틈:** ① `scope`를 안 주면 rc3과 같아요(A11 그대로): 한 일지 저장소를 여러 계정이 볼 수 있으면 꼭 줘야 해요([REFERENCE](REFERENCE.md) 전제). ② `scope` 값이 계정을 제대로 가르는지는 앱 몫이에요(같은 값을 두 계정에 주면 보호 없음). 반대 방향도 전제예요: **`scope`가 다르면 비공개 상태 저장소도 달라야 해요.** 한 저장소를 두 `scope`(같은 계정의 `scope` 값을 바꿈, Fable F4 탐침 P2)나 `scope` 있는 guard와 없는 guard(`scope`를 주다가 뺌, P1)가 쓰면 서로 막지 못해 한 상태에 열린 호출이 둘이 되고, 두 후보가 같으면 둘째 정리가 `stored`로 조용히 지나가요(다르면 `conflict`). 코드로 막지 않기로 했어요(rc5 결정): 일지는 두 `scope`가 같은 저장소를 쓰는지(잘못 씀) 다른 저장소를 쓰는지(두 계정, 바른 쓰임) 가를 수 없어서, 막으면 두 계정 쓰임(이 불변 조건의 목적)을 깨요. `scope`를 뺄 때만 막는 검사(`scope` 없는 호출마다 일지 전체를 훑음)는 기본 경로 모든 호출에 `list()`와 그 실패 경로를 더하는 데 비해 잘못 쓴 경우 하나만 막아서 넣지 않았어요. 대신 [REFERENCE](REFERENCE.md) 전제 넷째·[LIMITS](LIMITS.md) 14에 "`scope`를 바꾸거나 빼기 전에 옛 설정으로 `reconcile()`해서 일지를 비움"을 적었어요. ③ 키는 `\0`으로 이어 붙여요: `scope`나 계약 주소, 비공개 상태 id에 `\0`이 들어 있으면 이론상 다른 쌍과 키가 겹칠 수 있어요(I6의 `create`가 막으니 덮어쓰지는 않고 `PendingCallError`). ④ 실제 Lace 계정 전환에서 DApp이 일지·저장소를 어떻게 여는지는 시험하지 않았어요(가짜 SDK·실제 Chromium 가짜 인덱서까지). 한 저장소 객체가 "지금 계정"을 따라가는 연결이면 `scope`만으로는 못 막아요(Astra 4fbb9c4 반례 1). 그 경우는 I28(`scopeNow`)이 맡고, Lace에서 무엇이 맞는 탐침인지는 I28 남은 틈 ③과 같아요(MASTER-PLAN D6에서 확인).

### I28. `scope` 있는 guard는 "지금 계정"이 `scope`와 같을 때만 비공개 상태 저장소를 읽고 써요 (새로, 0.1.1-rc1, Astra 4fbb9c4 반례 1; I28-1b는 FABLE-81654d1)

- **옵션:** `GuardOptions.scopeNow?: () => string | Promise<string>`. "지금 저장소가 가리키는 계정"을 돌려줘요. `scope` 없이 주면 생성 때 오류예요.
- **형식:** `now := scopeNow()`, `s = GuardOptions.scope`.
  1. `callTx`: `now ≠ s`면 자리 잡기 전에 거부해요(일지 변화 0, 전송 0).
  1b. **(I28-1b)** 감싼 `submitTx` 안, `held()` 확인 바로 뒤에서 한 번 더 봐요. `now ≠ s`면 제출하지 않고 `NotSentError`를 던져요. 아직 제출 전이라 항목은 지워지고 `wasNotSent(e)`가 참이에요. `scopeNow`가 던져도 같아요(제출 0). 증명은 수십 초라 계정 전환이 끼기 가장 쉬운 구간이에요.
  2. `settle`·`resolve`: `ps.get` 직전과 `ps.set` 직전에 `now ≠ s`면 읽기·쓰기 없이 `{outcome: foreign, action: none}`(항목 보존)이에요. `resolve`는 오류로 거부해요.
  3. `ps.set`과 I5 다시 읽기 **뒤에** 한 번 더 확인해요: `now ≠ s`면 `InvariantError('I28')`이고 `journal.remove`를 하지 않아요. 즉 **쓰는 도중 계정이 바뀌어도 원래 계정의 후보는 일지에 남아요.**
  4. `scopeNow`가 던지면 `offline`(보존)이에요.
- **전제(`scopeNow`를 안 준 경우):** providers(지갑·**제출자**(`midnightProvider`)·비공개 상태 저장소)는 guard를 만든 계정에 고정돼 있어야 해요. 계정이 바뀌면 providers와 guard를 새로 만들어요. 한 저장소 객체가 "지금 계정"을 따라가게 만들면 `scope`만으로는 못 막아요. 저장소만 고정하고 제출자가 지금 계정을 따라가면, 증명 중 전환 때 A의 호출이 B의 제출자로 나가요(결과는 `stored`, A에 한 번 저장, B가 수수료를 냄; FABLE-81654d1 재현, unit "I28-1b (바)"의 `scopeNow` 없는 쪽).
- **왜:** A가 제출한 직후 B로 바꾸면, `ps()`가 부를 때마다 "지금 저장소"(B)를 줘서 읽기·쓰기·다시 읽기가 전부 B를 봐요. `scope` 비교는 guard와 항목 사이라 A의 guard·A의 항목이면 통과해요. 두 계정의 시작 상태가 같으면 B에 저장하고 A의 일지를 지워요(결과 `stored`인데 A=0, B=1, 일지 0). 우리 시험 페이지(`test/browser/page.ts:12-16`)와 모델(`invariants.prop.ts:489`)이 바로 이 따라가는 모양이었어요.
- **남은 틈:** ① 2와 `ps.set` 사이는 원자적이지 않아요. 그 틈에 바뀌면 다른 계정 저장소에 값이 들어갈 수 있고, 3이 그것을 알리고 일지를 지켜요(원래 계정의 손실 0, 다른 계정 오염은 사람이 고침). ② `scopeNow`가 실제 저장소 계정을 맞게 말하는지는 앱 몫이에요. ③ Lace 연결에서 무엇이 맞는 탐침인지는 확인하지 않았어요. ④ **(I28-1b 남은 창)** 제출 직전 확인과 지갑이 실제로 서명·제출하는 사이는 지갑 몫이에요. 그 사이에 바뀌면 A의 호출이 B의 제출자로 나갈 수 있어요. 모델은 이 창을 "I28-1b gap"으로 따로 세고 위반으로 보지 않아요. Lace가 승인 창에서 어느 계정으로 서명하는지는 확인하지 않았어요(MASTER-PLAN D6).
- **런타임 검사:** `checkStoreScope(scope, now, where)`(`src/core/invariants.ts:103`): `set`과 I5 다시 읽기 뒤(`src/guard.ts:259`). 읽기·쓰기 전 확인과 제출 직전 확인은 `scopeHere()`예요. 이쪽은 `InvariantError`가 아니라 `foreign`·`offline`·`NotSentError`로 끝나요.
- **검사:** unit `settle.unit.ts` "I28 (가) repro without scopeNow …"(지금 동작 재현으로 남김: `stored`인데 A=0, B=1), "I28 (나) scopeNow + switch while waiting …", "I28 (다) account switches inside set …", "I28 (라) callTx with another account current …", "I28 (마) scopeNow throws while settling …", "I28-1b (바) switch while proving, submitter following the wallet …", "I28 switch between the read and the write …", "I28 scopeNow without scope …". model: 호출 도중 계정 전환(`observe`·`psget`·`set` 앞뒤·`remove` 앞·`scopeNow` 안·증명 중 `prove`·`submitting` 기록 뒤), 따라가는 저장소 + `scopeNow`와 계정에 묶인 저장소를 섞음. 변이 X23(`set` 직전 확인 뺌)·X24(`set` 뒤 확인 뺌)·X35(제출 직전 확인 뺌). Chromium 11·12·14번은 MASTER-PLAN A13이고 아직 안 돌렸어요.

### I29. 소유자 미상(`scope` 없는) 항목은 `scope` 있는 guard가 저장·삭제·`resolve`하지 않아요 (새로, 0.1.1-rc1, Astra 4fbb9c4 반례 2)

- **형식:** `otherScope(e, s) := e.scope ≠ s`(⊥ 포함). 따라서 `s ≠ ⊥ ∧ e.scope = ⊥ ⇒ d = {foreign, none}`이고, 체인에 묻지도 이 계정 저장소를 읽지도 않아요. `resolve`는 읽기·쓰기 전에 거부해요. `discard`는 `{ force: true, reason, allowOtherScope: true }`일 때만 그 뒤 규칙(I21)으로 가요. 읽을 수 없는 옛 자리의 `discard(key)`는 지금처럼 허용해요(소유를 알 수 없고 후보도 못 읽음). 같은 쌍의 새 `scope` 호출은 지금처럼 막아요(I6).
- **빠져나갈 길(I21):** 원래 계정에서 **`scope` 없는 guard(이전 설정)**로 `reconcile()`해요. 그 guard는 지금 판정 그대로 정리해요. 계정이 없어졌으면 `discard(key, { force: true, reason, allowOtherScope: true })`.
- **I27 고침:** "호환(옛 항목)" 문단을 지우고 이 조건을 가리켜요. I27 형식의 `otherScope` 정의도 위로 바꿨어요. 구현은 `decide.ts:50` 한 줄이고, `guard.ts:270`의 안내 문구("run reconcile()")와 `foreignScope` 문구를 "scope 없이 적힌 항목: 그 항목을 만든 계정에서 scope 없는 guard로 정리"로 바꿔요.
- **일부러 안 넣는 것:** 체인만으로 증명되는 버림(제출 전·주인 없음, TTL + 여유 뒤 빈 답)을 `scope` guard에게 허용하는 완화예요. 안전하긴 하지만 규칙이 둘로 갈려요. Astra 기준 문장("자동 저장·삭제하지 않고")대로 전부 보존해요.
- **검사:** unit `settle.unit.ts` "I29 upgrade: an unscoped entry is foreign to the scoped guard …", "I29 B's scoped guard on A's unscoped entry (same initial state) …", "(different initial state) …", "I27 upgrade fail closed …" 2줄; prop `I27/I29 e.scope != o.scope (none included) => foreign, no action`, `I27/I29 both without scope => …`; model 올림 고정 시나리오 3개(옛 무표식 항목 → `scope` guard); 변이 X22. Chromium 10번은 MASTER-PLAN A13이고 아직 안 돌렸어요.

### I30. 정리 단계의 실패는 끝난 결과를 바꾸지 못해요 (새로, 0.1.1-rc1, Astra 8229cb2 경로 1)

- **형식:** `withLock(k, fn)`에서 `fn`이 값 `v`로 끝나면 `withLock`도 `v`, 오류 `x`로 끝나면 `x`예요. `release`의 성패와 무관해요. `release`가 던지면 `emit({ kind: 'warning', key, code: 'hold-release-failed', detail })`. `callTx`의 반환값과 `CallNotStoredError`에는 `cleanup: string[]`로 같은 문장이 붙어요(사건 처리기가 없어도 사라지지 않게).
- **파일 일지:** 해제에 실패한 자기 잠금이 같은 프로세스를 `holdStaleMs` 동안 막지 않아요. `FileJournalStore`가 "이 프로세스가 놓으려던 토큰" 집합을 두고, `stale()`은 그 내용을 버려진 것으로 봐요(J 갈래, MASTER-PLAN A10). 그래서 해제에 실패한 토큰은 같은 프로세스가 곧바로 다시 잡아요(같은 폴더의 다른 저장소 객체도). 다른 프로세스는 주인 pid가 살아 있으면 계속 기다려요.
- **왜:** `guard.ts:151`의 `finally { await release?.(); }`가 던지면 `fn`의 반환값도, 던진 오류도 사라져요. 사건은 `stored`인데 호출자는 맨 `Error`를 받아요. `CallNotStoredError(pending)`도 같이 덮여서, 노드에 넘긴 호출이 맨 오류로 나와요. 0.1.0 README의 "그 밖의 오류는 다시 해도 된다"(0.1.1에서 지움)와 만나면 이중 제출로 이어져요. 파일 일지에서는 `.hold`가 남아 그 키가 30분 동안 `PendingCallError`예요.
- **검사:** 런타임 없음(구조로 지킴). unit `calltx.unit.ts` "I30 release fails after a stored call …", "I30 release fails while pending …"; `journal.unit.ts` "I30 file journal: a hold whose release failed …", "I30 operation lock: a failed unlock …"; `journal-xproc.unit.ts` "I30 across processes …"; model `release` 던짐 단계; 변이 X25, X30f·X30g·X30h(해제 실패한 토큰을 버려진 것으로 보지 않음).

### I31. `stored`는 체인 착지와 기기 저장만 말하고, 일지 정리는 따로 말해요 (새로, 0.1.1-rc1, Astra 8229cb2 경로 2·3)

- **형식:** 결과와 `settled` 사건에 `journal: 'removed' | 'kept' | 'unknown'`.
  1. `d.action = save ∧ S.set 완료 ∧ h(S(k)) = e.nextHash`이면 `journal.remove`의 성패와 상관없이 `outcome = stored`예요. `callTx`는 값을 돌려줘요(`CallNotStoredError`가 아님, MASTER-PLAN 결정 D-1).
  2. `remove`가 던지면 한 번 다시 읽어요: `J(k).id = e.id` → `kept`, `J(k) = ⊥` → `unknown`(지워졌지만 지속을 확인 못 함), 읽기도 실패 → `unknown`. 추측으로 `kept`라고 쓰지 않아요. 저장소 오류가 `removed: true`를 실으면(파일 일지: 지웠지만 폴더 동기화 실패) 다시 읽지 않고 바로 `unknown`이에요. `dropped`도 같아요.
  3. 오류·`detail`의 "the journal entry is kept"는 `kept`가 확인됐거나 삭제를 시도하지 않은 경로에서만 써요(`set`·I5 확인이 던진 경우는 지금처럼 `offline`, 항목 보존이 참).
  4. `kept`·`unknown` 뒤의 `reconcile()`은 저장소 쓰기 0, 제출 0으로 일지만 비워요.
- **고치는 조건:** I5(순서는 그대로), I19(`kept`는 확인한 사실), I22("`stored` 사건은 저장이 끝난 뒤, 삭제 여부는 `journal` 칸").
- **런타임 검사:** `checkCleanupClaim(said, reread, id)`(`src/core/invariants.ts:108`, 부르는 곳 `src/guard.ts:312, 331`): `kept`라고 말하려면 방금 읽은 항목의 id가 같아야 해요.
- **검사:** unit `calltx.unit.ts` "I31 remove fails before deleting, after the save …", "I31 remove fails after deleting …", "I31 remove throws with removed: true …", "I31 dropped and the remove fails …"; `journal.unit.ts` "remove then directory fsync EIO: throws with removed: true …"; model "`kept`라 했으면 일지에 그 id 있음"과 `remove:flagged` 단계; 변이 X26, X30i(`removed` 표시 없이 던짐).
- **S7(F2, `core/FINDINGS.md` F2):** 5. `callTx`는 제출한 뒤 자기 항목을 **메모리의 사본**으로 정리해요(`settle(entry)`, `waitLanding`). 그 길의 `kept`는 마지막으로 쓴 것이지 읽은 것이 아니었어요. 찾은 구멍: `beforeSubmit` 때 일지 폴더를 지우면 `submitted` 쓰기가 `ENOENT`로 실패하는데, `callTx`는 `pending`, `journal: 'kept'`라고 했고 `ENOENT`는 어디에도 없었어요(다시 켜면 저장소가 새 폴더·새 소금을 만들어 `reconcile()`이 `[]`, 착지한 호출의 후보는 사라짐). 이제 `callTx`는 `kept`라고 말하기 전에 항목을 다시 읽어요(`confirmKept`): 같은 id → `kept`(실패한 쓰기가 있으면 "its 'submitting' entry is kept"와 그 오류를 `detail`에), 없음·다른 항목·읽기 실패 → `unknown`과 이유("the journal holds no entry for it", "reconcile() can settle the call only if it is"). 실패한 쓰기 오류는 `CallNotStoredError.cause`에도 있어요. `reconcile()`·B1 자리 정리는 잠금 안에서 **읽은** 항목을 정리하니 그대로예요. unit `calltx.unit.ts` "I31/F2 the 'submitted' write fails after the hand-over: journal 'unknown' when the entry is gone (ENOENT named, as cause too), 'kept' only when the 'submitting' entry reads back", "I31/F2 as found (FileJournalStore folder deleted at beforeSubmit): journal 'unknown', ENOENT in the detail"; model `put:submitted:wipe`(그 쓰기에서 항목을 지우고 `ENOENT`, 그 호출은 사람 몫의 손실로 셈); 변이 X72.
- **S8(REPORT §2 마):** 6. `kept`는 다시 읽은 항목이 **재시작 뒤에도** 읽힐 때만이에요. 찾은 구멍: 파일 일지의 소금 파일을 지우거나 다른 프로세스가 폴더를 지우고 다시 만들면, 이 프로세스는 메모리에 든 키로 항목을 계속 읽어 `kept`라고 했어요. 재시작하면 그 항목은 읽을 수 없었고(`unreadable`) 착지한 호출의 후보는 사라졌어요. 이제 `JournalStore.reopenable?()`(선택)가 재시작 뒤 못 읽을 이유를 돌려줘요(`FileJournalStore`: 소금 파일이 없음·못 읽음·이 프로세스가 쓰는 것과 다른 소금). guard는 `kept`를 말하는 모든 곳(`removeEntry`·`leftToHolder`·`confirmKept`·거절 기록 `refusedCall`)에서 그 이유가 있으면 `unknown`과 이유를 말해요. 7. `confirmKept`는 같은 id라도 일지의 사본이 제출 **전** 단계(`reserved`·`built`: 백업에서 되돌린 옛 사본)면 `unknown`이에요. `reconcile()`은 그 사본을 안 보낸 것으로 지울 수 있어서예요. `reopenable`이 없는 저장소(메모리·직접 만든 것; IndexedDB는 0.1.1-rc3의 이 고침부터 있음, 아래 8)는 예전과 같아요. unit `calltx.unit.ts` "S8 REPORT §2 마 FileJournalStore (3 cases: salt deleted / replaced, folder made again): journal 'unknown' with why, not 'kept'", "S8 REPORT §3 H9 …; §2 마 an older 'built' copy read back: 'unknown'"; 변이 X91·X92.
- **0.1.1-rc3(ACCEPTANCE-RC3 #7):** 8. IndexedDB 일지도 같아요. 찾은 구멍(`s5-idb-faults` 2가지): 사이트 데이터가 지워지거나(두 저장소 모두) `salt`만 지워져도, 열려 있는 탭은 메모리의 키로 항목을 계속 읽고 써서 `kept`라고 했어요(제출 뒤 쓰기가 항목을 옛 키로 되살리기까지 해요). 새로 고치면 `unreadable`이고 착지한 상태는 없어요. 이제 `IndexedDbJournalStore.reopenable(key, id)`가 새로 고친 탭처럼 데이터베이스를 이름으로 **다시 열어** 봐요: 없어졌음(만들지 않고 업그레이드를 취소), 소금 없음, 다른 소금(지운 뒤 다른 탭이 새로 만듦), 그 항목이 없음이면 그 이유. 이 연결을 기다리는 삭제가 걸려 있으면 열기가 멈추니 2초까지만 기다리고 "못 열었음"이에요. 9. `kept`라고 말하는 나머지 길도 `reopenable`을 봐요: `reconcile()`·B1 자리 정리·옆 항목 정리의 "아직 거기 있음"(`reopened`). 10. **읽지 못한 항목은 `kept`가 아니에요:** `unreadable` 줄과 잠금 안 다시 읽기의 읽기 오류는 `unknown`이에요(지운 것은 없음, 결과는 그대로). 고치기 전에는 `kept`였어요. **막지 못하는 것:** 지워진 데이터베이스에 있던 착지한 호출의 상태는 일지로 되찾을 수 없어요. 그 약속을 하지 않을 뿐이에요. unit `idb.unit.ts` "ACCEPTANCE-RC3 #7 / I31 …", "ACCEPTANCE-RC3 #7 reopenable() …"; 실제 Chromium `test/browser/run.ts` 15번(브라우저의 "사이트 데이터 삭제" 포함); 변이 X123–X125.
- **R5(I49):** 11. 잠금을 놓고 기다리는 동안 항목이 없어질 수 있어요. ① 체인이 착지를 보여 주면 다른 탭이 정리한 것이에요: 결과는 체인과 저장소에서 읽어요("already saved"). ② 체인에 아직 없으면 정리된 것이 아니에요(정리는 착지나 TTL+여유 뒤에만 지움): 사이트 데이터 삭제 같은 것이 지웠어요. 두 잠금을 다 쥐고 있을 때만 `create()`(있는 것 위에는 안 씀)로 다시 적어서 `reconcile()`이 정할 수 있게 하고, `kept`는 위 6·8대로 다시 읽어 확인해요. ③ 호출 잠금도 잃었으면 아무것도 쓰지 않아요: 그 자리는 이미 다른 호출의 것일 수 있어요(I34; 그때 `journal`은 `unknown`). unit `silent.unit.ts` "its entry wiped while it waits and not landed: …", "its entry gone and its call lock lost: …"; 변이 X160·X169.

### I32. 사람의 결정은 그 사람이 본 항목과 저장값에, 지금도 사람이 정할 일일 때만 적용돼요 (새로, 0.1.1-rc1, Astra 8229cb2 경로 4; FABLE-81654d1로 조임)

- **API:** `resolve(key, action, seen)`에서 `seen = { id, storedHash }`는 **세 행동 모두 둘 다 필수**예요(`drop`도). 타입은 `Seen { id: string; storedHash?: string }`이지만 비면 실행 때 거부해요. `discard(key, { id, … })`: 읽을 수 있는 항목이면 `id`가 필수예요(`discard`에는 `storedHash`가 없어요). `reconcile()` 결과와 `CallNotStoredError`에 `conflict`·`undecidable`이면 `storedHash`(판정 때 읽은 저장값의 해시, 범위 밖이면 `out-of-range:<path>`)를 실어요. `undecidable`(FailFallible)도 저장값을 읽어 싣되 `decide`의 입력은 안 바꿔요. `StaleDecisionError`는 `seen`과 `current: { id?, storedHash? }`(지금 값)를 실어요.
- **형식:** `seen.id`나 `seen.storedHash`가 비면 잠금 전에 거부해요. 잠금 안에서는 차례로 봐요. ① `J(k)`가 없거나 `J(k).id ≠ seen.id`면 `StaleDecisionError`. ② 체인이 착지(`SucceedEntirely`·`FailFallible`)를 보이지 않으면 거부(I11). ③ **(가) 세 행동 모두**(`drop` 포함) `h(S(k)) ≠ seen.storedHash`면 `StaleDecisionError`. `drop`은 "지금 저장된 값을 둔다"는 결정이라, 그 값이 바뀌면 낡은 결정이에요. ④ **(나)** `settle`과 같은 관측(체인 답, 지금 저장값 해시)으로 `decide()`를 다시 돌려 `conflict`·`undecidable`일 때만 진행해요. 그 밖이면(자동 저장 가능, 이미 저장됨) 쓰기·삭제 없이 `StaleDecisionError`("reconcile() settles it by itself")예요. `seen`을 지금 값으로 꾸며 넣어도 못 지나가요. 어느 거부든 저장 0, 삭제 0, 사건 0이에요. 식으로: `resolve(k, a, seen)` 성공 ⇒ `J(k).id = seen.id ∧ h(S(k)) = seen.storedHash ∧ decide(e, o_now).outcome ∈ {conflict, undecidable}`. `discard`는 읽을 수 있는 항목이면 `id`가 있어야 하고 같아야 해요. `id` 없는 `discard(key)`는 읽을 수 없는 항목만 지워요(읽히면 거부). `id`를 줬는데 지금 그 항목을 못 읽어도 거부해요(보여 준 것은 읽히는 항목이었어요).
- **왜 필수 인자인가:** 선택 인자로 두면 기본값이 뚫린 채 남아요(MASTER-PLAN 결정 D-2).
- **왜:** `resolveLocked`는 잠금 안에서 "지금 항목"을 읽을 뿐 화면이 본 id를 받지 않아요. 오래된 확인창의 `store`가 후속 거래의 저장값(9)을 옛 후보(6)로 덮고 새 일지를 지웠어요(Sol 재현). 같은 id라도 확인창이 뜬 뒤 저장값이 바뀌면 덮어요(Fable 재현 C, 9 → 1). **조임의 이유(FABLE-81654d1):** 처음 문장은 "`drop`은 id만 맞으면 통과"였고, 그게 틀렸어요. 저장값 99 위에서 `conflict`가 뜬 채 확인창이 열려 있는 사이 저장값이 호출 전 값(3)으로 돌아가면(백업 복원, 앱의 `repair`) `reconcile()`은 스스로 4를 저장할 수 있어요. 그런데 옛 확인창의 `drop`이 id만 보고 통과해 후보를 지웠어요(체인 4, 기기 3, 일지 빔). 뿌리는 `resolve`가 체인의 착지 여부만 보고 지금 판정이 사람 몫인지 안 본 것이라 (가)(나) 두 겹으로 막았어요. 지금은 거부되고 다음 `reconcile()`이 4를 한 번 저장해요.
- **런타임 검사:** `checkSeen(e, storedHash, seen, action, status?)`(`src/core/invariants.ts:119`). `resolve`는 체인 상태까지 넘겨요(`src/guard.ts:634`), `discard`는 id만 봐요(`:702, 719`, `action = 'discard'`). `decide()`를 다시 부르지 않고 (나)를 따로 적어요: 체인이 `SucceedEntirely`이고 번호·TTL이 멀쩡하고 저장값이 `prevHash`나 `nextHash`면 `reconcile()`이 정할 호출이라 `InvariantError('I32')`예요.
- **G 고침(`discard`의 `storedHash`):** `discard`는 저장소를 읽지도 쓰지도 않아서 `{ id }`만 필수예요(검토 G "discard는 { id }만 받는데" 절). 선택 인자 `DiscardOptions.storedHash`를 주면 잠금 안에서 지금 저장값과 비교하고, 다르면 `StaleDecisionError`(아무것도 안 바뀜)예요. 빈 문자열은 거부해요. `undecidable` 결과를 보고 "저장값이 이미 후보와 같으니 버려도 된다"고 `force`를 고른 경우에 써요. 안 주면 예전과 같아요. runtime `checkSeen(…, 'discard')`; unit `calltx.unit.ts` "FABLE-G rec 6: … discard({ storedHash }) compared …"; 변이 X62.
- **(다) 착지한 호출 위의 `drop`(A16 고침, 2026-12-21):** `resolve(key, 'drop', seen)`은 저장값을 그대로 두고 항목과 후보를 지워요. 체인이 `SucceedEntirely`를 보이면(`conflict`는 모두 그래요) 그 뒤 기기에는 착지한 그 호출이 남지 않아요. 저장값에 이미 그 호출이 들어 있을 때(저장한 뒤 바뀜: 저장 뒤 이전, 앱이 합침)만 맞는 결정인데, call-guard는 해시로 그것을 가리지 못해요. 그래서 그런 `drop`은 `resolve(key, 'drop', seen, { allowLanded: true })`(`ResolveOptions`)로만 받아요. 없거나 `false`면 저장 0, 삭제 0, 사건 0으로 거부해요(`StaleDecisionError`가 아니에요: 다시 판정해도 같아요). `allowLanded`는 `drop`에만, `true`·`false`만 받고(그 밖은 잠금 전 거부), `FailFallible`(`undecidable`)의 `drop`에는 필요 없어요(이 호출의 효과가 체인에 없을 수 있어요, I11 남은 틈). 받은 `drop`의 기록과 `resolved` 사건에는 `droppedLanded: true`가 붙고, 사건 `detail`이 그렇다고 말해요. 식으로: `resolve(k, 'drop', seen, o)` 성공 ∧ 그때 `found.status = SucceedEntirely` ⇒ `o.allowLanded = true`.
  - **왜:** 올림 시험표 A16-U3b(`test/upgrade.unit.ts`, `test/logs/upgrade-A16.txt`). 0.1.0이 제출 직후 저장 전에 죽어 남긴 항목 위에서 새 판이 먼저 이전하면(형식 번호 있음) `conflict`예요. [REFERENCE](REFERENCE.md#앱을-올릴-때) "앱을 올릴 때"와 I36이 권하던 `drop`은 이전한 **시작값**을 두고 항목을 지워서 착지한 옛 호출 1회분이 빠졌어요(5000이 아니라 4000, 체인에는 있음). 같은 꼴의 `conflict`가 저장 후 미삭제 항목(A16-S3b)에서는 `drop`으로 맞아서, 해시로는 둘을 가르지 못해요. (나)의 재판정은 둘 다 `conflict`라 막지 못했어요.
  - **지키는 곳:** `src/guard.ts` `resolveLocked`(재판정 뒤, `checkSeen` 앞), 실행 중 `checkLandedDrop`(`src/core/invariants.ts`, `checkSeen` 바로 뒤).
  - **검사:** unit `settle.unit.ts` "4-2 migration while an entry is open: … 'drop' refused (I32 다, nothing changed), 'store' + migrate again -> the call is in; …", "I36 migrated before the old entry settled: … resolve('drop', seen) refused …", "I32 (다) allowLanded: …"; `calltx.unit.ts` "B1 leftover landed over a changed state: …"(먼저 거부, `allowLanded`로 풀림); `upgrade.unit.ts` A16-U3b·S3b; model 무작위 `resolve`에 `allow`(받은 `drop`이 `SucceedEntirely` 위인데 `allowLanded`가 없으면 위반, 거부됐으면 일지 그대로), 고정 시나리오 1개(A9 묶음); 변이 X66.
- **남은 틈:** 확인과 `ps.set` 사이는 잠금으로만 지켜요(I18, I34와 같은 한계). (다)의 `allowLanded`가 맞는지(저장값에 정말 그 호출이 있는지)는 사람 몫이에요.
- **검사:** unit `settle.unit.ts` "I32 Sol: …"(옛 확인창, 다른 id), "I32 repro C: …"(같은 id·저장값 바뀜), "I32 (가) 'drop' with the right id but a stored state changed …", "I32 (가) stale 'drop' (FABLE-81654d1 repro) …", "I32 (나) a made-up seen on a call reconcile() settles by itself …", "I32 resolve without seen, without seen.id, or store / set without seen.storedHash …", "I32 discard: …", "I32 callTx conflict: CallNotStoredError carries storedHash …"; model: 앞선 결과가 보여 준 `seen`으로 `resolve`·`discard`(`drop` 포함), 저장값 되돌리기(`restore`) 단계, "`reconcile()`이 저장할 착지한 후보를 사람의 결정이 버리지 않음" 검사; 변이 X27·X28, X33(`drop`의 `storedHash` 확인 뺌), X34(재판정 뺌). Chromium 13번은 MASTER-PLAN A13이고 아직 안 돌렸어요. 처음 계획의 "`drop`은 id만 맞으면 통과" 시험은 문장이 틀려서 지웠어요.
- **S8(옆 항목과 한 `reconcile()`):** 자리의 항목과 그 자리에서 옆으로 옮긴 거절된 항목(I6 S8)은 한 비공개 상태예요. 한 `reconcile()`이 둘을 차례로 정리하면 뒤의 저장이 앞 결과(`conflict`·`undecidable`)의 `storedHash`를 낡게 할 수 있었어요(30000개 모델이 찾음, seed 1719129635: 자리의 `FailFallible` `undecidable`이 저장값을 보인 뒤 옆 항목이 그 위에 저장). 이제 `reconcile()`은 자리의 항목을 먼저 정리하고, 같은 잠금 묶음(`lockKeyOf`)의 뒤 항목이 `stored`면 앞의 사람 몫 결과를 한 번 더 정리해 바꿔요(다시 보내지는 않음, 새 `settled` 사건). 그래서 돌려준 `storedHash`는 돌려줄 때의 저장값이에요. 그사이 다른 프로세스가 잠금을 쥐었으면 앞 결과를 그대로 두고, 그 결정은 `StaleDecisionError`로 막혀요(안전한 쪽). model 고정 시나리오(그 seed의 반례); 변이 X103.

### I33. 읽지 못한 것은 "없음"이 아니에요 (새로, 0.1.1-rc1, Astra 8229cb2 경로 5 + 가정 4-1)

- **(가) guard:** `reconcile`의 잠금 안 재조회가 던지면 그 항목의 결과는 `offline`(`JournalUnreadableError`면 `unreadable`)이고, 항목은 보존하고, 다른 항목은 계속해요. "없음"·"다른 id"일 때만 건너뛰어요. guard 안에서 일지 읽기 오류를 `null`로 바꾸는 곳은 0곳이에요(`:250`의 안내 문구용 읽기만 예외로 주석).
- **(나) 저장소 계약(I9 조임):** `put(e)`·`remove(k, id)`는 지금 항목을 읽어 id를 확인하지 못하면(복호화 실패, 입출력 오류, IndexedDB에서 항목은 있는데 `#id` 없음) 아무것도 바꾸지 않고 던져요. "파일 없음"만 없음이에요. id 없는 `remove(k)`만 확인 없이 지워요.
  - 저장소별: **파일 일지**는 빈 파일을 다른 프로세스의 `create` 진행 중으로 보고 남의 것으로 다뤄요(`put`은 `JournalOwnershipError`, `remove(k, id)`는 그대로 둠, `get`은 없음). 1분 넘은 빈 파일만 잔해로 보고 `create()`가 치워요. **IndexedDB**는 `get`·`list`가 상자의 `#id` 기록을 항목의 id와 맞대요. `#id`가 없으면 읽을 수 없음이고 `put`·`remove(k, id)`는 바꾸지 않고 던져요. 다른 호출의 `#id`면 읽을 수 없음이고, 주인 확인은 `#id`를 따라가요(`put`은 `JournalOwnershipError`, `remove(k, id)`는 그대로). **메모리 저장소**도 같은 계약이에요.
- **(다) 문서 규칙:** `reconcile()`의 `[]`는 "이 일지 저장소에 지금 열린 항목이 없다"일 뿐, 방금 한 작업의 성공·실패 증거가 아니에요.
- **검사:** unit `settle.unit.ts` "I33 a failed read again under the lock: …"; `journal-contract.unit.ts` "journal contract: 72 cases over 3 stores …"(파일·메모리·IndexedDB × 없음·같은 id·다른 id·확인 불가·읽기 `EIO`, 저장소별 상태: 파일 `empty`, IndexedDB `undecryptable`·`mismatch`); `journal-xproc.unit.ts` "empty journal file: …"; `idb.unit.ts` "#id: written with every entry …"; model `corrupt`·`eio` 단계와 "목록에 있던 항목을 결과에서 빼면 일지에서 없어졌거나 id가 바뀜"; 변이 X29, X30a–X30e.

### I34. 잠금을 잃은 쪽은 더 쓰지 않아요 (새로, 0.1.1-rc1, Astra 8229cb2 가정 4-3)

- **형식:** `settle`·`resolve`·`discard`는 `ps.set` 직전과 `journal.remove` 직전에 `held()`를 봐요. 거짓이면 쓰기·삭제 없이 `busy`(`reconcile`), `CallNotStoredError('busy')`(`callTx`), 오류(`resolve`·`discard`)예요.
- **`set` 둘레의 최종 순서(I28·I31과 합침):** `held()`(I34) → `scopeNow`(I28-2) → `set` → I5 다시 읽기 → `scopeNow`(I28-3) → `held()` → `remove`를 `try`로(I31).
- **지원 범위(남은 틈):** 확인과 `set` 사이는 원자적이지 않아요. "`holdStaleMs`보다 오래 멈춘 프로세스 + 같은 일지 폴더를 쓰는 다른 프로세스"에서 그 밀리초 창에 깨어나면 옛 후보가 덮을 수 있어요. [LIMITS](LIMITS.md) 16에 지원 범위로 적어요(MASTER-PLAN A12). I18 남은 틈 ⑤를 이 문장으로 바꿨어요.
- **검사:** unit `settle.unit.ts` "I34 lock lost after the decision …", "I34 lock lost during the write …", "I34 resolve (store / set / drop) and discard with the lock lost …", "I34 callTx: lock lost after landing …"; `journal.unit.ts` "hold taken over: lost() true …", "callTx under a hold taken over while building …"; model 프로세스 간 잠금을 작업 도중 빼앗김(`lose:*`); 변이 X31. 실제 두 프로세스를 멈췄다 깨우는 시험은 MASTER-PLAN A15이고 아직 안 돌렸어요.
- **B 묶음(B1):** 자리 잡기(`takeSlot`)에도 같은 규칙이에요. 첫 `create` 전, 앞 호출을 정리하기 전, 정리한 뒤 자리를 잡기 전에 `held()`를 봐요. 잃었으면 새 항목을 만들지 않고 아무것도 보내지 않아요(`PendingCallError`). 앞 호출의 정리 자체는 위 `settle` 규칙대로예요(저장 전이면 `busy`, 저장 뒤면 항목을 새 주인에게 남김). unit `calltx.unit.ts` "B1 I34 lock lost while settling the leftover: before the save -> busy, nothing written; after it -> PendingCallError, no new entry created, nothing sent"; model "I34 no create after the lock is lost"(쓰는 쪽이 새로 잡은 잠금은 허용); 변이 X37·X38·X48.

### I35. "보내지 않았다"는 제출 전임이 확인된 오류에만 붙어요 (새로, 0.1.1-rc1, 예제 분기)

- **API:** `wasNotSent(err): boolean`과 `wasRefused(err): boolean`(0.1.1-rc3; 두 진입점에서 내보냄). guard가 표식한 오류 객체에만 참이고, 둘이 함께 참인 오류는 없어요.
- **형식:** `wasNotSent(x) ⇒ 이 호출에서 앱의(지갑·노드의) submitTx가 불린 적 없음`(ACCEPTANCE-RC3 #3: 예외 없음. 0.1.1-rc3까지는 지갑의 명시적 거절도 참이었어요). `wasRefused(x) ⇔ x는 WalletRefusedError`: 바이트를 받은 지갑이 거절했다고 말했고, 그 거절을 일지에 적고 다시 읽었어요(S8, 아래). 대우: 바이트를 넘긴 호출이 던지는 것은 `CallNotStoredError`·`InvariantError`·`WalletRefusedError`뿐이고 셋 다 `wasNotSent = false`예요. `PendingCallError`·`CoinConflictError`·`JournalValueError`·`JournalUnreadableError`·`JournalOwnershipError`·제출 전 실패는 참이에요. 넘기기 전에 난 남의 오류(인덱서 못 닿음, 증명, 지갑, 일지 쓰기)는 같은 문장의 `NotSentError`로 바뀌고 원래 오류는 `cause`에 있어요. 원시값을 던진 경우는 거짓(모름으로 취급)이에요.
- **앱 규칙:** 새 요청을 제안해도 되는 것은 `wasNotSent(e)`와 확정 `dropped`뿐이에요. `wasRefused(e)`면 **같은 일지를 쓰는 guard로만** 다시 제안해요(그 guard의 `callTx`가 앞 호출을 먼저 체인에 물어요). "아무것도 안 바뀌었어요"라고 말하지 않아요. 나머지는 `reconcile()`만 다시 해요.
- **검사:** unit `calltx.unit.ts` "I35 wasNotSent table, before the hand-over: 12 kinds -> true …", "ACCEPTANCE-RC3 #4 1010 Custom error 244 …", "I35 wasNotSent table, after the hand-over: 9 kinds …", "I35 a thrown primitive stays as thrown …"; model "노드가 바이트를 받은 호출의 오류는 `wasNotSent = false`"; 속성 "P-intent: 1000 users of an accumulating contract …"(N번 의도 → 체인 N = 기기 합계 N, 일지 0); 변이 X32.
- **S7(F1, `core/FINDINGS.md` F1):** 찾은 구멍: `midnightProvider.submitTx`가 DApp connector 식 `{ code: 'Rejected' }`를 던지면(노드에 아무것도 안 감) `CallNotStoredError(pending)`, `wasNotSent` 거짓, `cause` 없음, 비공개 상태가 TTL+여유(TTL 600에 721초) 막히고 나갈 API도 없었어요(README "지갑 오류"는 `NotSentError`라고 했어요). 고른 동작: midnight-js는 제공자 오류를 `ProviderFailedError`로 감싸 원래 오류를 가리니, guard가 자기 `submitTx` 감싸개 안에서 지갑의 오류를 직접 봐요. ① **지갑의 명시적 거절**이면 보내지 않음이에요: `@midnightntwrk/dapp-connector-api` 4.x `APIError`(`type: 'DAppConnectorAPIError'`, 또는 `type` 없음)의 `code`가 `Rejected`("the user rejected the request") 또는 `PermissionRejected`(그 메서드를 부를 권한 없음). 둘 다 지갑이 네트워크에 무엇을 하기 전에 정하는 답이에요. 앱의 `submitTx`가 스스로 `NotSentError`를 던져도 같아요(보내지 않았음을 아는 앱의 말; 다른 모양의 지갑을 위한 길). 그러면 그 항목을 지우고(잠금을 쥔 동안, I34) `NotSentError`를 던지며 지갑의 오류를 `cause`에 둬요("you cancelled"를 말할 수 있음). ② **모호한 것은 그대로** 체인으로 정해요: `Disconnected`(넘긴 뒤 끊겼을 수 있음), `InternalError`, `InvalidRequest`(지갑이 노드 1010을 옮긴 것일 수 있음), `InsufficientFunds`, 전송 오류, 노드 거절. 대신 `CallNotStoredError`에 `cause`(제출이 던진 원래 오류)와 `detail`의 "(the submit reported: …)"가 붙고, `settlesAfter`가 언제까지인지 말해요. 문서로 적은 출구는 `cause`를 보이기, `watch()`로 기다리기, 더 짧은 TTL, 그리고 확실히 안 보낸 경우를 아는 앱은 자기 `submitTx`에서 `NotSentError`를 던지기예요. 지갑 SDK의 생명주기 `_tag: 'Rejected'`는 체인 판정이라(`code` 없음) 여기 들지 않아요. unit `calltx.unit.ts` "I35/F1 wallet refused before sending (4 kinds + the app's own NotSentError from submitTx): NotSentError, wasNotSent true, the wallet's error as cause, no journal entry, the next call goes through", "I35/F1 a wallet error that may have reached the node (3 kinds): pending, wasNotSent false, kept, with the submit's error as cause and settlesAfter"; model 노드 종류 `refused`(도착 전 `Rejected`: 표식 있음, `cause.code = 'Rejected'`, 항목 안 남음)·`disconnected`(도착 뒤 `Disconnected`: 표식 없음) + 고정 시나리오(거절 뒤 바로 다음 호출); 변이 X70, X71, X79.
- **B 묶음:** ① 앞 호출을 정리한 뒤 던지는 `PendingCallError`도 참이에요. `e.settled`는 **앞** 호출의 정리 결과이고, 이 호출은 아무것도 적거나 만들거나 보내지 않았어요(B1). ② `open()`이 던지는 것은 모두 참이에요(`NotSentError`로 감쌈): 앱은 그 거래를 보내지 말아야 해요(B7). ③ `wrap()`의 회로에 거래 문맥을 넘기면 `NotSentError`예요(B2). unit `calltx.unit.ts` "B1 leftover not on chain yet: PendingCallError with settled …", "B7 open() refuses 8 bad specs before anything is journaled (NotSentError: do not submit)", "B2 wrap(deployed): … txCtx refused (NotSentError, nothing journaled)".
- **S8(REPORT §1, 거절 뒤 두 번 보내기; S7의 ①을 바꿈):** 찾은 구멍: S7의 ①은 거절이면 항목을 지웠어요. 그런데 지갑(또는 앱의 재시도 감싸개, 닫힌 창에 답하는 지갑)은 바이트를 노드에 넘긴 **뒤에** `Rejected`라고 답할 수 있어요. 그러면 항목 없이 그 거래가 착지하고, "안 보냄"을 믿은 앱의 새 요청도 착지해서 같은 동작이 두 번 됐어요. 또 `type` 없는 `{ code: 'Rejected' }`도 거절로 읽어서, 아무 라이브러리의 오류가 항목을 지웠어요. 고른 동작(REPORT §1 권고):
  1. 거절이어도 항목을 **남겨요.** `refused`(시각)를 적고 다시 읽어 확인한 뒤 `WalletRefusedError`를 던져요(0.1.1-rc3의 이 고침부터 `NotSentError`가 아님: `wasNotSent` 거짓, `wasRefused` 참, 아래 RC3 #3; `refusedEntry`·`journal`·`settlesAfter`, 지갑의 오류는 `cause`). 그 항목은 다시 보내지 않아요(I47).
  2. 다음 호출을 막지 않아요. 다음 `callTx`·`open()`은 자리를 잡기 전에 이 비공개 상태의 거절된 항목을 체인에 물어요(`checkAside`, 자리에 있으면 B1 자리 정리). 착지했으면(정리로 `stored`) 새 호출은 보내지 않고 `RefusedCallLandedError`를 던져요(`PendingCallError`의 하위, `wasNotSent` 참, `settled`에 정리 결과): 앱은 "이미 됐어요"를 보이면 돼요. 아직 안 보이면(`refused-until-ttl`, TTL 전 `FailEntirely`) 옆으로 옮기고(I6 S8) 새 호출이 가요. 새 호출의 바이트가 나가기 직전에 한 번 더 물어요(`recheckAside`, 마지막 계정 확인 앞, I28-1b): 그사이 착지했으면 역시 안 보내고, 물을 수 없으면 `NotSentError`(다시 해 보라)예요.
  3. 거절된 항목은 체인 시간이 TTL+여유를 넘고도 안 보이면 지워져요(`dropped`, `expired`). `reconcile()`은 자리의 항목을 옆 항목보다 먼저 정리하고, 같은 비공개 상태의 뒤 항목이 저장하면 앞의 `conflict`·`undecidable`을 한 번 더 정리해요(돌려주는 `storedHash`가 지금 저장값의 해시가 되게, I32 S8).
  4. 거절을 일지에 적지 못하면(잠금을 잃음, 쓰기 실패, 다시 읽기 실패·불일치) "안 보냄"이 **아니에요**: `CallNotStoredError`(잠금을 잃었으면 `busy`·`unknown`, 아니면 `pending`)의 `detail`에 "the wallet said it refused to send it, but …"가 붙고, 그 항목은 보낸 호출처럼 체인으로 정해요.
  5. 거절로 읽는 것은 `type: 'DAppConnectorAPIError'`이고 `code`가 `Rejected`·`PermissionRejected`인 오류, 또는 앱의 `NotSentError`뿐이에요. `type` 없는 `Rejected`는 모호한 쪽(`CallNotStoredError`, `cause` 있음)이에요.
  6. 다른 원장 시대로 적힌 거절된 항목은 옆으로 옮기지 않아요. 그 시대의 거래를 못 보는 인덱서의 빈 답은 증명이 아니라서예요(I37): 다음 호출은 `PendingCallError`로 기다려요(모델이 찾은 반례, seed -1658283551).
  7. 노드 거절이라는 말(`isNodeRejection`, 오류 문장에만 씀)은 "Invalid Transaction" 또는 `1010:` 꼴의 코드이고, 전송 낱말(timeout·ECONN·ETIMEDOUT·socket·network·disconnect)이 없을 때만이에요. 찾은 구멍: "request timed out after 1010 ms"를 노드 거절로 읽어 (지금은 없앤 `fastDrop`에서) 착지한 호출을 지웠어요.
  8. **이중 착지는 조용히 지나가지 않아요(`double-landing`).** 찾은 구멍(S8 인수 탐침 2, REPORT `s4-refusal-shapes` 다시 돌림): 거절된 호출 R이 실은 넘겨졌고, 다음 호출 N이 R을 지나 나간 뒤 R이 착지했어요. 두 후보가 같으면(`{votes: 1}`) 나중에 정리되는 쪽이 저장값을 자기 후보로 읽어 "이미 저장됨"으로 지웠어요: 체인 2번, 기기 1번, 아무도 모름(탐침 2: `reconcile` → `stored(refused call)/removed`). 반대 순서(R이 먼저 저장, 그 뒤 N이 같은 후보로 착지)도 같았어요. 고른 동작: N의 바이트가 나가기 직전(`recheckAside` 뒤, `callTx`) 또는 `open()`이 돌려주기 전에, 아직 열린 옆의 거절된 항목마다 `passedBy: N.id`를 적고(`markPassed`), N은 그 id들을 `passedRefused`로 `submitting` 쓰기에 같이 적어요(`open()`은 그 뒤 한 번 더 써요). 둘 다 바이트가 나가기 전에 지속돼요. 판정(`decide`): `SucceedEntirely`일 때 `passedBy`가 있는 항목은 저장값이 후보든 시작 상태든 혼자 저장하거나 지우지 않고, `passedRefused`가 있는 항목은 "이미 저장됨"을 믿지 않아요. 둘 다 `conflict`, `reason: 'double-landing'`이고 사람이 `resolve`로 기기가 무엇을 가질지 정해요(`checkSeen`도 이 경우를 사람 몫으로 봐요). 쓰기가 실패하면 보내지 않아요(`NotSentError`; `open()`이면 자기 항목을 지우고 "do not submit"). 같은 까닭으로 자리 항목을 다시 보내기(I47) 전에 옆의 거절된 항목을 체인에 물어, 착지로 보이거나 물을 수 없으면 다시 보내지 않아요(`asideStops`). **대가:** 거절된 호출을 지나간 호출이 저장한 뒤 항목 지우기에 실패하면, 다음 정리의 "이미 저장됨"도 사람 몫이 돼요(드문 이중 고장에서 사람 한 번; 30000개 모델이 이 꼴을 찾아 P-intent 고정 예로 넣음). `open({ phase: 'submitted' })`(다른 기기에서 이미 보낸 호출을 옮겨 옴, B7)도 옆의 거절된 호출을 같은 방법으로 표시해요. 표시하지 못하면 자기 항목을 지우고 `NotSentError`예요. 지나간 표시가 있는 호출이 들어갔는데 저장값이 후보도 바탕도 아니면, 그 옆의 거절된 호출이 먼저 저장된 것일 수 있어서 역시 `double-landing`이에요.
  - **RC3 #3(0.1.1-rc3, ACCEPTANCE-RC3 #3): 거절은 "안 보냄"이 아니에요.** 찾은 구멍: 바이트를 넘긴 뒤 거절이라 답한 지갑의 호출이 체인에 있는데도 `wasNotSent(e) = true`였어요(인수 시험 d1 40/40, s4 20/20). README의 규칙("`wasNotSent`면 새 요청")대로 다른 길(다른 기기, 다른 일지, guard 밖)로 다시 보내면 두 번 착지해요. 고른 동작: `WalletRefusedError`는 `NotSentError`의 하위가 아니에요. `wasNotSent`는 거짓이고, 새 판별 `wasRefused(e)`가 참이에요(`Symbol.for('call-guard.refused')` 표식). flow·ui·start는 `wasRefused`로 갈라요. `RefusedCallLandedError`는 그대로 `wasNotSent` 참이에요(**이** 호출은 안 보냈으니까요). 회귀 시험: unit `calltx.unit.ts` "I35/F1+S8 wallet refused (3 kinds …): … wasRefused true, wasNotSent false", model(`wasNotSent`면 `submitTx`가 불린 적 없음, 예외 없음), `ui/core.prop.ts` P4, `flow.run.ts`·`flow.table.ts`; 변이 X113, flow F25.
  - **RC3 #1(0.1.1-rc3, ACCEPTANCE-RC3 #1): 거절됐다던 호출이 들어간 사실은 조용히 사라지지 않아요.** 찾은 구멍: 거절됐다던 호출 R이 뒤늦게 착지하면 `watch()`·`reconcile()`이 저장하고 항목을 지웠어요. 화면이 그 결과를 받지 않았거나(START.md의 최소 예제는 `onChange`가 없음) 새로고침했으면, "거절"만 본 사람이 다시 눌러 둘 다 착지했어요(시작 길 20/20, devnet 3/3: 체인 +2, 기기 +2). 고른 동작: 착지를 저장한 뒤에도 항목을 지우지 않고 `landed`(시각)를 적어 **표시**로 남겨요(`reason: 'refused-landed'`, `journal: 'kept'`). 표시는 다시 체인에 묻지 않고(이미 정리됨), 다시 보내지 않고(I47), 옮기지도 않아요. 없어지는 길은 둘뿐이에요:
    - 다음 `callTx`·`open()`: 아무것도 짓거나 보내기 전에 표시를 지우고 `RefusedCallLandedError`를 던져요. **한 번**이에요(그다음 누름은 새 요청). 지우기는 자리의 잠금 아래에서 id를 확인하고 하니, 두 탭이 함께 눌러도 하나만 이 오류를 받고 다른 하나는 `PendingCallError`(잠금)이거나 그 뒤의 새 요청이에요. 지우지 못하면(쓰기 오류) 그래도 던지고, 표시가 남아 다음에 또 알려요(두 번 보내기보다 두 번 알리기).
    - `guard.acknowledge(key, { id })`: 앱이 "이미 됐어요"를 보여 줬을 때 불러요. 표시가 아닌 항목이면 던지고, 이미 없으면 `null`이에요. 상태는 건드리지 않아요. flow는 자기 의도를 `done.refused-landed`로 끝낸 뒤, ui는 사람이 확인을 누르면, start는 `Recovery.acknowledge()`로 불러요.
    - 형식: `¬pre(R) ∧ R.refused ∧ d.outcome = stored ⇒ (이 호출이 RefusedCallLandedError로 알림 ∧ R 지움) ∨ R'.landed ≠ ⊥`. `landed ≠ ⊥ ⇒ refused ≠ ⊥ ∧ txIds ≠ ∅ ∧ passedBy = ⊥`이고, 한 번 적으면 바뀌지 않아요(`checkTransition`, I13). R7: 거절되지 않은 호출의 표시는 `refused = ''`이고 I50이 정해요.
    - 남는 틈: 표시를 지운 직후, 앱이 그 오류를 화면에 보이기 **전에** 탭이 죽으면 못 들은 것이 돼요(지우기와 `throw` 사이, 저장소 쓰기 하나 뒤의 몇 밀리초; model은 "RC3#1 window"로 세어요). `reconcile()`·`watch()`로 먼저 본 앱은 스스로 `acknowledge`하기 전까지 표시가 남으니 이 틈이 없어요. 이 고침 전의 코드가 만든 일지에는 표시가 없고(이미 지웠음), 그 코드는 표시를 그냥 "착지·이미 저장됨"으로 읽어 지워요.
    - **사본 둘(R4):** 거절된 호출을 옆으로 옮기다 페이지가 죽으면 같은 id의 항목이 자리와 옆에 하나씩 남아요. 그 호출이 착지하면 둘 다 표시가 돼요. 전에는 `acknowledge()`나 다음 누름이 하나만 지워서 사람이 같은 일을 두 번 들었어요(보내는 쪽은 안전; 모델 seed 303). 이제 같은 잠금 아래 둘 다 지워요(`clearMark`). 옆 사본이 `passedRefused`를 지녔으면 `double-landing`으로 보일 수 있지만, 그 저장은 자리 사본이 한 것이라 표시를 지울 때 같이 지워져요. unit `refused.unit.ts` "#1 two copies …", 변이 X148.
    - **portable(R4에서 닫음):** 표시가 남은 동안 `portable`이 그 비공개 상태를 `busy`로 건너뛰던 틈이에요. 이제 내보내기는 표시를 정리된 호출로 봐요(상태는 실리고, 표시는 안 실림: 말할 것은 이 기기의 사람에게 남음). 가져오기는 그 키를 여전히 `busy`로 두되(`open()`이 거부하는 자리), 사유가 "`reconcile()` 먼저"가 아니라 "사람에게 알리고 `guard.acknowledge()`"예요(옆으로 옮긴 표시도 같음). 검사: `portable.export.ts` "I35: …" 2줄, `portable.realvault.ts` "real vault (I35, ACCEPT-R3A): …"; portable 변이 X47·X48.
    - 검사: unit `refused.unit.ts`(12줄: 알림 한 번, `acknowledge`, 재시작, 두 탭, `open()`, 지우기 실패, 옆 항목, scope 없는 표시, 표시가 다른 결정을 막지 않음), `start.unit.ts` "ACCEPTANCE-RC3 #1 …"(내장 `watch()` 20번, `onChange` 없이), `flow.run.ts`, `ui/core.guard.ts`; model(사람이 "들어갔다"를 듣기 전에 같은 비공개 상태의 다음 호출이 나가면 위반); 변이 X114–X118, flow F30·F31.
  - **RC3 #2(0.1.1-rc3, ACCEPTANCE-RC3 #2): 거절 뒤 정착 창(`refusedSettleMs`, 기본 30초).** 찾은 구멍: 넘긴 뒤 거절한 거래는 바로 보이지 않아요. 노드의 mempool에 있다가 블록에 들어가고, 인덱서는 **확정된** 블록만 보여요. 그 사이 다시 누르면 `checkAside`·`recheckAside`가 "아직 없음"을 보고 보내서 둘 다 착지했어요(devnet 5/5: 체인 +2, 기기 +1, `double-landing`). 고른 동작: 짓기·증명은 막지 않아요. 새 바이트가 나가기 **직전에**(`recheckAside`; `open()`은 돌려주기 직전) 거절부터 잰 창이 끝날 때까지 `pollMs`마다 거절된 번호를 다시 물어요. 보이면 `RefusedCallLandedError`(안 보냄), 창이 끝나도 안 보이면 보내요.
    - **형식:** `새 바이트 나감 ∧ 옆의 거절된 R(TTL+여유 안) ⇒ 창이 끝난 뒤에 물은 답에 R 없음`. 그래서 거절부터 창 안에 (뒤처지지 않은 인덱서에) 보이는 R과 다음 호출은 같은 의도로 둘 다 착지하지 않아요. 시각은 체인에 묻기 **전에** 읽어요(마지막으로 물은 것이 창이 끝난 뒤가 되게).
    - **비용:** 진짜 거절이면 창의 나머지만 기다려요. 증명·지갑 승인에 쓴 시간도 창에 들어가요(12초 증명 → 많아야 18초 더, 30초 넘게 지났으면 0초).
    - **기본값이 두 블록(12초)이 아닌 이유(측정):** devnet(노드 2.1.101, 인덱서 4.4.101, 6초 블록) 25번에서 넘긴 뒤 인덱서에 보이기까지 13.1–19.7초(중앙값 16.7)였어요. 블록에 들어가기까지 0.2–5.9초, 블록 시각부터 보이기까지 13.0–14.2초(확정을 기다림). 12초 창은 25번 다 놓쳐요. 30초는 가장 느린 것보다 10초 길어요. 고친 뒤 devnet에서 창이 멈춘 12번은 거절 뒤 13.4–22.6초였어요(22.6초는 시험을 같이 돌려 기계가 바쁘던 때; 남는 여유는 블록 하나). 더 느린 망이면 늘려요. 원자료: `docs/gate3/accept-r3a/devnet/measure-visible.txt`.
    - **시계:** 거절을 본 그 페이지·프로세스는 단조 시계(`performance.now()`)로 재요. 다른 탭·다시 연 페이지는 일지의 `refused`(기기 시계)밖에 없으니, 이 호출이 시작된 뒤의 단조 시간과 `min(기기 시계, 체인 시간) − refused` 중 큰 쪽을 써요: 기기 시계가 혼자 앞으로 뛰어도 창이 일찍 끝나지 않고, 뒤로 가거나 체인과 어긋나도 이 호출의 시작부터 창 하나보다 오래 기다리지 않아요. 거절 때 기기가 체인보다 느렸다가 다른 탭에서 바로 맞춰진 경우만 일찍 끝날 수 있어요(아래 남은 틈으로 끝나요).
    - **여러 탭:** 기다리는 동안 자리의 잠금을 쥐고 있어서, 다른 탭의 누름은 `PendingCallError`예요. 기다리는 사이 프로세스 간 잠금을 잃으면 보내지 않아요(I34).
    - **인덱서에 못 닿음:** 창 안에서는 계속 다시 물어요. 창이 끝날 때도 답이 없으면 `NotSentError`(다시 해 보라)예요. 끝없이 막지 않아요.
    - `0`이면 끔(예전처럼 한 번만 다시 물음). 유한한 0 이상의 수가 아니면 guard를 만들 때 던져요.
    - 검사: unit `settling.unit.ts`(9줄, 가상 시간: 보이는 시각 7가지 × 증명 3가지 × 같은 탭/다른 탭, 진짜 거절의 비용, 시계 뛰기, 인덱서 끊김, 탭·잠금, `open()`, 창 밖의 이중 착지, 설정값); model(창을 켠 시나리오 절반: "거절 뒤 창 안에 다음 바이트가 나가면 위반", "창 안에 보이는 거절된 호출과 다음 호출이 둘 다 나가면 위반", 'hold'에서 끊기·실패·잠금 상실); 변이 X119–X122; devnet `ACCEPT-R3A.md`.
  - **남은 틈(받아들인 것):** 지갑이 넘긴 뒤 거절이라고 답했고 그 거래가 **다음 호출의 마지막 확인(`recheckAside`, RC3 #2부터는 정착 창이 끝난 뒤의 확인) 뒤에** 착지하면(또는 먼저 착지했어도 인덱서가 뒤처져 마지막 확인의 답에 아직 없으면: 30000개 모델이 찾음, seed -545204372, 고정 시나리오로 넣고 셈) 둘 다 착지해요. 조용하지는 않아요(8): 거절된 쪽은 `passedBy`, 다음 호출은 `passedRefused`를 지녀서, 두 후보가 같아도 착지한 쪽은 `conflict`(`double-landing`)가 되고 사람이 `resolve`로 정해요. 후보가 다르면 예전처럼 바탕이 달라 `conflict`예요. (8 전의 이 문장은 "두 항목의 바탕이 같아서 나중 쪽은 `conflict`"였는데, 후보가 같으면 틀렸어요: 위 8의 구멍.) 막으려면 다음 호출이 앞 거래의 TTL+여유까지 기다려야 하는데, 그건 REPORT §1이 고르지 않은 쪽이에요(사람이 거절한 뒤 TTL+여유 동안 막힘). model은 이 경우를 세고 사람 몫으로 넘겨요(`intent:person drops one of a double landing (refused call relayed)`).
  - **검사:** unit `calltx.unit.ts` "I35/F1+S8 wallet refused (3 kinds + the app's own NotSentError from submitTx): WalletRefusedError, wasRefused true, wasNotSent false, the wallet's error as cause, entry KEPT (refused, reconcile: refused-until-ttl), the next call goes through and moves it aside", "S8 refused after relaying: the next call finds it landed (RefusedCallLandedError, not sent, its state stored), also when it lands while the next call builds; never landed: dropped after TTL + margin; a refused call of another era stays in the way (I37); refusal not journaled or lock lost: CallNotStoredError (not "not sent") …", `isNodeRejection` 표와 `timeout1010`("노드가 거절"이라 말하지 않음); model 노드 종류 `relayRefused`(넘긴 뒤 `Rejected`), "거절된 항목이 착지로 보이는데 다음 호출의 바이트가 나가면 위반"(I35/S8), P-intent의 사람 몫; 변이 X70·X71·X81–X86·X102. 8: unit `calltx.unit.ts` "S8 a refused call relayed and the next call with an equal candidate both land (either order): conflict 'double-landing' for a person, never 'already saved' or saved by itself (passedBy / passedRefused journaled before the bytes go, open() too) …"(고치기 전 코드: `stored landed in block 1; already saved`, 항목 지움), "S8 I47 … or while a refused call beside it shows landed (S8)"; prop `I1`·`I2/I8`·`I37`·`reason`(`passedBy`·`passedRefused`를 섞은 항목); runtime `checkDecision` I35(저장·"이미 저장됨" 지우기 금지), `checkTransition` I13; model "옆의 거절된 항목이 열린 채 바이트가 나가면 둘 다 표시돼 있어야 함", "다시 보내기는 착지로 보이는 옆의 거절된 항목이 있으면 위반", "`passedBy` 항목의 `stored`, 둘 중 하나의 '이미 저장됨'은 위반", P-intent 사람 몫(저장값이 그 후보이거나 의도를 담으면 `drop`, 아니면 `store`)과 고정 예 둘; 변이 X104–X110.
  - **R5(`70ac09b` 검토 CE1, [ACCEPTANCE-RC3-R2.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md)): `refused`는 "이 호출을 부른 쪽이 거절됐다고 들었다"는 뜻이에요.** 찾은 구멍: 서비스 워커가 죽은 Lace는 첫 제출에 `RemoteApiShutdownError`(뜻 없는 오류, 거래는 이미 나감), 그 뒤 모든 제출에 진짜 `Rejected`("Wallet is locked")를 답해요(6/6). guard가 스스로 다시 보낸 제출(I47)이 그 거절을 받으면 항목을 `refused`로 적었고, 그 거래가 착지하면 "거절됐다던 호출이 들어갔다" 표시가 남아 **사람이 원한 다음 새 동작**이 한 번 막혔어요. 그 사람은 거절이라는 말을 들은 적이 없어요. 고른 동작: 다시 보내기의 거절과, 호출이 끝난 뒤 온 늦은 거절(I49)은 `noResend`(시각)만 적어요. R7부터 그 뜻은 "마지막 넘기기를 지갑이 거절함"이에요(I47: 다음 누름이 이어 보냄; 그 전에는 "이 바이트를 또 보내지 않음"이었어요).
    - 형식: `e.refused가 새로 적힘 ⇒ 그 호출의 callTx가 WalletRefusedError(또는 거절을 적지 못했다는 CallNotStoredError)로 알림`. 따라서 `e.landed ≠ ⊥ ∧ e.refused ≠ '' ⇒ 부른 쪽이 거절을 들음`(R7: `refused = ''`인 표시는 I50의 것). `e.resent ∨ e.noResend ⇒ refused를 새로 적지 않음`(runtime `checkTransition`). **R10의 예외 하나:** 분명히 다른 요청이 그 항목을 지나갈 때 `e'.refused = e.noResend`(같은 시각)로 적어요. 이때 부른 쪽은 그 요청이 거절됐다는 말을 지나간 요청의 `earlier`(`refused-until-ttl`)로 들어요(I47 R10). `noResend`는 다시 넘기는 쓰기에서만 지워져요(I13).
    - 대가(**R7에서 없앰**, I47): 첫 바이트가 정말 안 나갔고 다시 보내기도 거절된 호출은 보통 `pending`이에요. TTL+여유(약 12분)가 지나 `dropped`가 될 때까지 그 비공개 상태의 다음 호출은 `PendingCallError`예요(예전에는 `refused`라 옆으로 비켰어요). 둘 다 착지하는 길을 열지 않으려고 고른 쪽이에요.
    - 검사: unit `silent.unit.ts` "refused: only \"do not send again\", …"; model "I35 (CE1) entry … was marked refused …, but no caller was told"(모든 단계), 고정 시나리오; 변이 X155–X157.
  - **R5(CE1b): 앞 호출이 어떻게 됐는지 새 호출의 결과가 말해요.** 한 번 눌렀다고 아는 사람이 `pending` 뒤에 바로 또 누르면, 자리 정리(B1)가 앞 호출을 저장하고 새 호출도 보내요: 둘 다 맞게 저장되지만 결과는 새 호출만 말했어요. 이제 `CallResult.earlier`·오류의 `earlier`·`OpenRecord.earlier`가 앞 호출의 정리 결과를 실어요(기다리는 사이 다른 탭이 정리했어도 체인에 물어 말함). 앱이 `stopAfterLanded(earlier, { circuitId })`에 `true`를 주면 새 호출은 짓지도 보내지도 않아요(`PendingCallError`, `settled`에 앞 호출). guard는 스스로 멈추지 않아요: 새 누름이 같은 요청인지 새 동작인지 알 수 없어서예요. 시작 길이 언제 멈추는지는 [START.md](START.md). unit `silent.unit.ts` 4절; 변이 X164·X165, 시작 길 X167·X168.

### I36. 형식이 바뀐 상태 위에 옛 후보를 쓰지 않아요 (새 전제, 0.1.1-rc1, 코어 옵션 없음, FABLE-81654d1)

- **앱 전제 셋:** ① 비공개 상태 안에 형식 번호 칸을 둬요. 그러면 이전은 언제나 저장값의 해시를 바꿔요. ② 앱을 올린 뒤 시작 순서는 `reconcile()` → `pending()`이 빈 것을 확인 → 이전이에요. 안 비었으면 이전을 미뤄요. ③ 올릴 때 일지 저장소 이름·비밀번호·`privateStateId`를 바꿔 옛 일지를 숨기지 않아요.
- **call-guard가 보장하는 것:** ①이 지켜지면 순서를 틀려 먼저 이전했더라도 옛 후보는 `h(S) ∉ {prevHash, nextHash}`라 `conflict`예요(쓰기 0, 삭제 0, I2). 사람이 `resolve(key, 'store', seen)`으로 풀고 시작 함수가 다시 이전해요. 옛 후보는 옛 꼴에 그 호출이 반영된 값이라 저장한 뒤 이전하면 새 꼴 값에 그 호출이 들어가요(A16-U3a·S3a: 5000). ②가 지켜지면 옛 후보는 옛 꼴 저장소에 한 번 들어가고 그 뒤 이전돼요.
- **A16 고침(2026-12-21):** 처음 문장은 "사람이 `resolve(key, 'drop', seen)`으로 풀어요"였고, 그게 틀렸어요. 옛 판이 저장 전에 끊긴 항목(미저장)이면 먼저 이전한 값은 그 호출의 **시작값**이라, `drop`은 그 값을 두고 착지한 호출 1회분을 잃어요(A16-U3b: 4000, 맞는 값 5000). 저장 후 미삭제 항목(A16-S3b)이면 이전한 값에 이미 그 호출이 있어 `drop`도 맞지만, guard는 둘을 가리지 못해요(둘 다 `conflict`). 그래서 문장을 `store` + 다시 이전으로 바꾸고, 착지한 호출의 `drop`은 `allowLanded` 없이는 거부해요(I32 다). 고치기 전 unit "I36 …"은 (b)의 `drop`을 "이전한 상태 유지"로 받았어요(시작값 3을 남기고 착지한 4를 잃은 것을 맞다고 본 시험).
- **guard 안에 넣지 않는 것:** `stateVersion` 같은 옵션. guard는 상태의 뜻을 몰라요(FABLE-8229cb2 6절 판단 그대로). 실행 중 확인은 앱의 시작 함수가 `pending()`과 형식 번호를 봐요([REFERENCE](REFERENCE.md#앱을-올릴-때) "앱을 올릴 때").
- **남은 틈:** ①을 안 지키고(형식 번호 없음) ②도 틀리고 이전 뒤 바이트가 같은 값이면, 옛 단위의 후보가 저장돼요. [LIMITS](LIMITS.md)에 적었어요.
- **검사:** unit `settle.unit.ts` "I36 migrated before the old entry settled: …"(형식 번호 없음·같은 바이트 → 옛 단위 후보가 저장됨, 틈 재현; 형식 번호 있음 → `conflict`, 쓰기 0, 삭제 0, `resolve('drop', seen)` 거부·아무것도 안 바뀜, `resolve('store', seen)` → 옛 꼴 4·일지 0, 다시 이전 → `{ fmt: 2, total: 4 }`), "4-2 migration while an entry is open …"(같은 것을 다른 꼴로, 저장 후 미삭제는 `drop` + `allowLanded`). 올림 시험표 `test/upgrade.unit.ts`(MASTER-PLAN A16, 0.1.0 코드가 git에서 꺼내 남긴 항목, 25줄, 기록 `test/logs/upgrade-A16.txt`): U3a·S3a `store` → 5000, U3b `drop` 거부 → `store` → 5000, S3b `drop` 거부 → `drop` + `allowLanded` → 5000.


### I37. 다른 원장 시대의 답으로는 제출된 항목을 버리지 않아요 (새로, B 묶음 B8)

- **형식:** `submitted(e) ∧ eraOf(e) ≠ o.era ∧ action = delete ⇒ found = SucceedEntirely ∧ o.storedHash = e.nextHash`. 곧, 시대가 다른 제출된 항목은 "이미 저장됨"일 때만 지워요. 빈 답이나 `FailEntirely`가 TTL + 여유를 넘어도 지우지 않고, 지울 자리에서 `undecidable`(할 일 없음, 항목 남김)이에요. `eraOf(e)`는 `e.era`, 없으면 `'v9'`(`UNMARKED_ERA`)예요. `o.era`는 guard의 SDK가 읽는 시대(`Sdk.era`, 기본 `'v9'` = `LEDGER_ERA`)예요.
- **왜:** 원칙 1의 (나)는 "인덱서가 그 번호들에 명시적으로 답했다"에 기대요. 다른 시대의 코드가 만든 번호·읽은 답은 그 전제가 서지 않아요(직렬화가 다르거나 인덱서가 그 시대의 거래를 못 볼 수 있어요). 그래서 "없음"이 "안 들어감"의 증거가 아니에요. 착지(`SucceedEntirely`·`FailFallible`)는 반대 방향의 증거라 그대로 판정해요(`stored`·`conflict`·`undecidable`).
- **지키는 곳:** `src/core/decide.ts`(원칙 5, `crossEra`), 실행 전 `checkDecision`이 다시 봐요(`invariant(saved || !otherEra(e, o), 'I37', …)`). 새 항목에는 `callTx`·`open()`이 `era`를 적어요. 제출 전 항목(주인 없음)은 시대와 상관없이 지워요(보낸 적이 없어서).
- **빠져나갈 길(I21):** 체인이 착지를 보이지 않는 동안 `discard(key, { id, force: true, reason })`가 지워요. **G 고침(I38):** 그것도 체인 시간이 TTL + 여유를 넘은 뒤, 곧 `reconcile()`이 `undecidable`(`reason: 'cross-era'`)이라고 말할 때만이에요. 그 전에는 "can still land"로 거부하고 아무것도 바꾸지 않아요. 착지한 거래면 거부하고 `resolve()`로 보내요. `force` 없는 `discard`는 I37을 이유로 들어 거부해요. 모델의 마무리 단계도 시대가 다른 항목은 `force` discard로 비워요.
- **검사:** unit `settle.unit.ts` "B8/I37 a v10 guard: unmarked (v9) entries never dropped on empty / FailEntirely past TTL + margin (undecidable, kept, nothing written); landings still stored / conflict; pre-submit dropped; a v9 guard drops them as before", "B8/I37 way out: discard(key, { id, force: true, reason }) after the chain shows no landing; refused for a landed tx; plain discard names I37", "B8 I13: …"; prop "I37 across eras: no drop of a submitted entry (only the already-saved delete)", "I37 across eras: the same decision as within the era, a drop becomes undecidable / pending"; runtime `checkDecision`(invariants.prop "runtime checkDecision rejects 10 unsafe decisions (… a drop across ledger eras, I37)"); model `era` 단계(올림·되돌림, 다른 시대에 눈먼 인덱서를 섞어도 I1과 I37이 지켜짐); 변이 X42·X46.
- **남은 틈:** 시대 값은 SDK가 알려 주는 문자열(`Sdk.era`)이에요. 실제 ledger-v10 SDK로는 시험하지 않았어요(가짜 SDK의 `era: 'v10'`). SDK가 시대를 틀리게 알려 주면 이 조건은 그 값만큼만 지켜요.
### I38. I37의 `force`는 이른 버림이 아니에요 (새로, G 필수 3)

- **형식:** `discard(k, { force })`가 `stuckReason(e) = null`인 항목을 지움 ⇒ `eraOf(e) ≠ E ∧ o.chain.ok ∧ found ∉ {SucceedEntirely, FailFallible} ∧ o.chain.answer.time > e.ttl + m`. 한 줄로: `force`가 지우는 항목은 그 순간 `decide`가 `undecidable`이거나 `stuckReason ≠ null`이에요. (`E`는 guard의 era, `m`은 `ttlMarginMs`.)
- **왜:** B 묶음 코드는 era만 다른 멀쩡한 항목을 TTL 전에도 `force`로 지웠어요. 그 거래는 아직 착지할 수 있고, 착지하면 기기에는 옛 상태가 남아요(검토 G 필수 3 재현). I37이 "다른 시대의 없음은 증거가 아님"이라면, TTL 전의 "없음"은 같은 시대에서도 증거가 아니에요.
- **지키는 곳:** `src/guard.ts` `discard`(체인 시간이 TTL + 여유 전이면 "can still land"로 거부, 아무것도 안 바뀜), 삭제 직전 `checkForce`(`src/core/invariants.ts`). `PendingCallError`의 안내도 `reason`이 `cross-era`·`no-tx-ids-or-ttl`이면 `resolve()`가 아니라 `force` discard를 가리켜요(권장 8).
- **검사:** unit `calltx.unit.ts` "FABLE-G must-fix 3: force on an entry only its era keeps (I37) is refused until chain time passes TTL + margin; it lands meanwhile -> stored; after, undecidable (cross-era) -> PendingCallError says force discard; force goes"; runtime `checkForce`; model `force:cross-era`; 변이 X51·X64.
- **남은 틈:** I37과 같아요(실제 ledger-v10 SDK로는 안 봄). 손상된 항목(`stuckReason ≠ null`)의 `force`는 I21 그대로예요(인덱서가 뒤처진 동안의 깨진 TTL 항목은 사람이 고르는 손실).

### I39. `callTx`·`open`의 자리 정리(B1)는 `reconcile()`의 한 걸음과 같아요 (새로, G)

- **형식:** `takeSlot` 안에서 앞선 항목 `e'`에 하는 일은 `withLock(k)` 안의 `settle(e')` **한 번**뿐이에요(같은 `decide`·`checkDecision`·I5·I27–I34). 새 항목은 `create`로만 쓰고(`J(k) = ⊥`일 때만), 그 전에 새 호출의 것은 아무것도 일지에 적히거나 지어지거나 보내지지 않아요. `settle(e')`의 결과가 (`stored` 또는 `dropped`)이면서 `journal ≠ kept`일 때만 자리를 잡고, 그 밖에는 `PendingCallError`(보내지 않음, `settled` = `reconcile()`이 줄 기록과 같은 꼴)예요. 따라서 B1이 하는 저장·삭제는 같은 순간의 `reconcile()`이 하는 것의 부분집합이에요.
- **왜:** B1은 "시작 때 `reconcile()`을 빼먹어도 잃지 않게" 하려고 넣었어요. 자리 정리가 `reconcile()`과 다른 규칙을 쓰면 판정표가 둘이 돼요.
- **지키는 곳:** `src/guard.ts` `takeSlot`. G 고침: 이 실행 자신의 제출 전 잔여물(`owner.run`이 이 실행)은 살아 있는 주인으로 보지 않고 키 잠금 아래에서 지워요(`ownRun`, `reason: 'never-sent'`; I20 틈).
- **검사:** unit `calltx.unit.ts` "B1 …" 자리 정리 줄들, "B1 a dead process's reservation: …", "FABLE-G rec 3 / 4 / 5 / 7: … this run's own 'built' leftover is dropped …"; model "앞 항목 위의 호출·`open()`은 그 항목을 정리했어야 함"; 변이 X36·X37·X38·X47·X60.
- **남은 틈:** 문장은 새로지만 코드는 B 묶음 그대로예요. I34의 잠금 한계를 그대로 물려받아요.

### I40. 기한·중단은 판정을 바꾸지 않고, 본 것만 말해요 (새로, G 필수 4·권장 6)

- **형식:** `reconcile({ deadlineMs, signal })`가 하는 저장·삭제는 같은 일지·체인에서 `reconcile()`이 하는 것의 부분집합이에요. 멈춘 뒤의 항목에는 저장소·체인·일지 읽기 0, 쓰기 0이고 결과는 `offline` + `journal = unknown` + `reason = 'not-looked-at'`이에요(`kept`는 I31대로 읽어서 확인했을 때만). 멈춘 순간 정리 중이던 항목은 잠금을 쥔 채 끝까지 가고 자기 `settled` 사건을 한 번 내요. 그 안의 `InvariantError`는 삼키지 않아요: `warning` 사건(`code: 'invariant'`)과 돌고 있는 `watch`의 `onError`로 나가요.
- **왜:** B 묶음 코드는 안 본 항목을 `journal: 'kept'`라고 했어요. 그 사이 다른 정리(다른 탭·프로세스)가 저장하고 지웠다면 "남아 있음"은 거짓이에요(검토 G 필수 4 재현). 백그라운드 `InvariantError`는 `offline` 사건 하나로만 나가 버그가 묻혔어요(권장 6).
- **지키는 곳:** `src/guard.ts` `reconcile`(안 본 항목의 결과, 백그라운드 정리의 `warning`), `watch`(`fail` → `onError`). 앞에서 난 `InvariantError`는 모든 항목을 본 뒤 던지고 `err.results`에 그 회차 결과를 실어요. `watch`는 `onChange(err.results)` 다음 `onError(err)`를 불러요.
- **검사:** unit `calltx.unit.ts` "FABLE-G must-fix 4: an entry reconcile({ deadlineMs }) did not look at is offline / journal 'unknown' / reason 'not-looked-at' (another settle had stored and removed it)", "B1 reconcile({ deadlineMs: 60 }) …", "FABLE-G rec 6: background InvariantError -> 'warning' (invariant) + settled reason 'invariant' + watch onError; foreground -> thrown with err.results, watch onChange then onError …"; model "I40 an entry not looked at …", 백그라운드 `warning`(`invariant`)은 위반; 변이 X39·X40·X52·X61·X65.
- **남은 틈:** —

### I41. `watch()`는 스스로 정하지 않아요 (새로, G)

- **형식:** `watch()`가 저장소·일지에 일으키는 변화는 그것이 부른 `reconcile()`들의 변화가 전부예요. 한 번에 한 `reconcile()`만 돌고, `stop()` 뒤에는 새로 시작하지 않아요. 사람 몫(`conflict`·`undecidable`·`foreign`·`unreadable`)에는 `resolve`·`discard`를 부르지 않아요.
- **왜:** `watch`가 따로 판정하면 판정표가 둘이 돼요. 사람 몫을 자동으로 고르면 I32가 비어요.
- **지키는 곳:** `src/guard.ts` `watch`(일정만 정하고 `reconcile`만 부름).
- **깨우기(ui React 갈래 발견, 2026-12-21 고침):** 열린 항목이 없어 쉬는 `watch`는 ① `callTx`가 항목을 남기면(`CallNotStoredError`, `settled` 있는 `PendingCallError`: 그 결과의 `retryAfterMs`), ② `settled` **없는** `PendingCallError`면(다른 호출·`reconcile`·프로세스가 그 비공개 상태를 쥠, 자리를 다른 프로세스가 쓰는 중, 잠금을 잃음) `offlineMs` 뒤, ③ 앱이 직접 부른 `reconcile()`(portable `importBackup`의 것, 시작 때의 것)의 결과에 열린 항목이 있으면 자기 회차 뒤와 같은 규칙으로 깨어나요. 자기 회차의 `reconcile`은 자기를 깨우지 않아요(스스로 일정을 잡음). 어느 깨우기도 지금부터 `minMs`보다 이르게 묻지 않고 다음 회차를 앞당기기만 해서, 거듭 깨워도(앱이 `callTx`를 되풀이) 간격마다 한 번이에요. 깨우기는 일정만 바꾸고 판정은 그대로 `reconcile()`이에요(위 형식). 고치기 전에는 ②③에 깨지 않아 다른 탭이 남긴 항목과 옮겨 온 항목을 아무도 다시 보지 않았어요(`src/guard.ts`는 `settled`가 있을 때만 깨웠음).
- **검사:** unit `calltx.unit.ts` "B1 watch …" 줄들, "B1 watch woken by a busy PendingCallError (no settled): …"(첫 회차는 `offlineMs` 뒤, 200 ms 동안 거절 80여 번에 회차 5번 안팎), "B1 watch woken by a reconcile() the app called itself (open() + reconcile(), as portable importBackup): …"(밖의 `reconcile` 40여 번에 자기 회차 0–1번), "B1 watch woken by a PendingCallError without settled from inside the call …", "B1 watch woken by portable importBackup itself …"(실제 `importBackup`: `test/portable.fixture.ts`의 가짜 보관함 + 진짜 guard, 들고 온 호출이 `pending` → watch가 자기 규칙대로 다시 보고 착지하면 저장; 이 줄만 떼어 X69를 넣으면 시간 초과로 실패); 변이 X45·X65, X67·X68·X69. 변이 복사본에는 `portable/`도 들어가요(`portable/`은 `src/`만 가져옴).
- **남은 틈:** "사람 몫에 `resolve`·`discard`를 부르지 않음"은 코드 읽기예요(`watch` 안에 그런 호출이 없음). 기계 검사는 없어요. `open()`만 부르고 `reconcile()`·`callTx`를 부르지 않는 앱(midnight-js `beforeSubmit` 갈고리)의 새 항목은 쉬는 `watch`가 `online`·`visibilitychange`나 다음 깨우기 때까지 보지 않아요. `open()`에서 깨우지 않는 것은 portable이 `open()` 뒤 상태를 쓰고 끝에 `reconcile()`하기 때문이에요(그 사이에 회차가 끼면 잠깐 `conflict`를 보일 수 있어요).

### I42. `open()`이 쓴 항목은 `callTx`가 쓴 항목과 같은 조건을 지켜요 (새로, G 필수 1·2, 권장 1·4)

- **형식:** ① `open(spec)`이 반환 ⇒ `J(k)`는 제출 뒤 단계이고 `spec.txIds ⊆ J(k).txIds ∧ J(k).ttl = spec.ttl ∧ J(k).nextHash = h(spec.next) ∧ eraOf(J(k)) = spec.era ?? E`이고, 바탕을 줬으면 `J(k).prevHash`도 그 값이에요. `opened: false`일 때도 그래요: 같은 `id`라도 단계·모든 거래 번호·TTL·후보 해시·era·망·(주었으면) 바탕 해시가 같을 때만 "같은 호출"이고, 하나라도 다르면 다른 호출이라 B1 길(앞 항목 정리, 아직 열려 있으면 `PendingCallError`)로 가요. ② 던지면 `wasNotSent ∨ InvariantError`이고 호출자는 제출하지 않아요. ③ `phase = submitted`면 `prevHash`는 호출자가 준 값이에요(`prevHash`나 `prevPrivateState` 없으면 거부; 지금 저장값으로 채우지 않음): I2가 옮겨 온 항목에도 뜻을 가져요. ④ TTL은 밀리초 시각이에요: 어떤 꼴이든 2001-09-09 전(epoch ms < 1e12)이면 거부(곱하지 않음, 짐작 안 함). ⑤ I3·I4·I6·I21·I26·I27·I28은 `callTx`와 같아요.
- **왜:** 필수 1: 앱 쪽 id 아래 다시 지은 거래 B가 "같은 호출"로 받아져 일지 없이 나갔어요(I3·I4가 B에 대해 비어요). 필수 2: 바탕 없는 `submitted`는 지금 저장값을 바탕으로 삼아, 더 새 저장값을 옛 후보로 덮을 수 있었어요(I2가 비어요). 권장 1: 초 단위 TTL은 1970년으로 읽혀 첫 `reconcile()`이 바로 버려요. 권장 4: 옮겨 온 항목이 guard의 era로 적히면 I37을 지나쳐요.
- **지키는 곳:** `src/guard.ts` `open`(인자 검사, 같은 호출 판정), 돌려주기 직전 `checkOpened`(`src/core/invariants.ts`). 모든 오류는 `notSent`로 감싸요(`InvariantError` 빼고).
- **검사:** unit `calltx.unit.ts` "FABLE-G must-fix 1: open() with the same id but another tx (rebuilt under the app id) -> PendingCallError (not sent), the journaled tx stays watched; the same call again -> opened: false", "FABLE-G must-fix 2: open({ phase: 'submitted' }) without the carried base -> refused (not sent, nothing journaled); with it, a newer stored state is a conflict, not overwritten", "FABLE-G rec 3 / 4 / 5 / 7: … open({ era }) keeps the carried era (I37 undecidable, never dropped) …"; runtime `checkOpened`; model `open`(같은 id 다시 열기, 바탕 없는 `submitted`); 변이 X43·X49·X50·X53·X57.
- **남은 틈:** 2001년 뒤지만 틀린 TTL(앱의 계산 실수)은 못 막아요. `phase: 'submitting'`에서 바탕을 안 주면 지금 저장값을 써요(SDK와 같음): 지은 뒤 `open()` 전에 생긴 쓰기는 못 봐요.
- **S8(REPORT §2, `callTx`의 초 단위 TTL):** 같은 문턱(④)을 `callTx`에도 둬요. 앱이 준 `sdk.inspect`가 TTL을 초로 주면(`< 1e12`) `submitting`을 적기 전에 보내지 않아요(`NotSentError`). 찾은 구멍: 1970년으로 적힌 항목을 첫 정리가 바로 `dropped`로 지우고, 아직 착지할 수 있는 거래 옆에서 새 요청이 나갔어요(두 번 보냄). unit `calltx.unit.ts` 16절 "before" 표의 `secondsTtl`; 변이 X96.

### I43. `wrap()`은 새 제출 길을 만들지 않아요 (새로, G 권장 3)

- **형식:** `wrap(d, { privateStateId, circuitIds? }).callTx.c(...args)`의 효과 = `guard.callTx({ compiledContract, contractAddress, privateStateId, circuitId: c, args })`의 효과. 핸들 자신의 `d.callTx.c`(guard 밖 제출)는 부르지 않아요. 여러 호출을 한 거래로 묶는 문맥은 `NotSentError`. `d.era`가 있으면 `d.era = E`(아니면 `wrap()`에서 바로 거부). `circuitIds`를 주면 그 밖의 회로는 `NotSentError`.
- **왜:** midnight-js 6 핸들에는 `era: 'v8' | 'v9'`가 있고 v8 핸들은 다른 호출 인터페이스를 써요. `wrap`은 핸들의 함수를 안 부르니, `findDeployedContract({ circuitIds })`의 "확인 안 한 회로 거부"가 사라져요.
- **지키는 곳:** `src/guard.ts` `wrap`.
- **검사:** unit `calltx.unit.ts` "FABLE-G rec 3 / 4 / 5 / 7: wrap() refuses a v8 handle and honours circuitIds (NotSentError) …"; 변이 X55·X56.
- **남은 틈:** 실제 v8 핸들로는 안 봤어요(가짜 핸들의 `era`). `circuitIds`는 선택이라, 안 주면 핸들의 회로 거부는 여전히 안 보여요([REFERENCE](REFERENCE.md)에 적음).

### I44. `stored`가 정해진 뒤 `callTx`는 던지지 않아요 (새로, G 권장 2)

- **형식:** `settle`이 `stored`를 돌려준 뒤 `callTx`가 하는 일(결과 조립, 사건, 잠금 풀기, 등록 해제)은 결과를 바꾸지 못해요. I30이 정리 단계에 대해 말한 것을 반환값 조립에도 적용해요(I31-1을 B2까지).
- **왜:** 후보가 `undefined`면(I26이 허용) 착지·저장·일지 삭제까지 끝난 뒤 `decode(encode(undefined))`가 `SyntaxError`를 던졌어요. `CallNotStoredError`도 아니고 `wasNotSent`도 거짓이라, 저장된 호출이 정체 모를 실패로 보였어요.
- **지키는 곳:** `src/guard.ts` `callTx`의 `done()`(`undefined`는 그대로, 조립은 던지지 않음).
- **검사:** unit `calltx.unit.ts` "FABLE-G rec 2 / 9: an undefined candidate is stored and returned (no throw after stored, I44) …"; 변이 X54.
- **남은 틈:** —

### I45. `beforeSubmit`은 지속된 `submitting` 뒤, 제출 앞에, 호출마다 많아야 한 번이에요 (새로, G 권장 9)

- **형식:** `beforeSubmit(e)` 사건 ⇒ `J(k).id = e.id ∧ J(k).phase = submitting`(I22의 한 경우). 처리기는 기다려지지 않고 제출을 막거나 미루지 못해요. `callTx` 하나는 노드 `submitTx`를 많아야 한 번 불러요: SDK가 같은 호출 안에서 `submitTx`를 다시 부르면 거부해요(아무것도 안 나감, 첫 거래는 일지에 있고 체인으로 정리).
- **왜:** 두 번째 `submitTx`가 다른 거래면 일지에 없는 바이트가 나가요(I3·I4). 같은 거래여도 `beforeSubmit`이 두 번 나가면 화면이 두 호출로 셀 수 있어요.
- **지키는 곳:** `src/guard.ts` 제출 래퍼(`sent.handed`).
- **검사:** unit `calltx.unit.ts` "FABLE-G rec 2 / 9: … an SDK retry of submitTx is refused: 1 send, 1 beforeSubmit, stored (I45)", "B3 events: …"; `invariants.prop.ts` "I12/I13 + I45: a second submitTx of one call is refused before it leaves (1 send, 1 beforeSubmit); journal stays submitted with the first tx id, settled from the chain"; model(같은 호출의 둘째 `beforeSubmit`, 노드에 두 번 가면 위반); 변이 X44·X59.
- **남은 틈:** `open()` 뒤 앱이 직접 보내는 횟수는 앱 몫이에요(model은 한 번 보내는 앱만 흉내 내요).

### I46. guard 하나의 era는 사는 동안 하나예요 (새로, G 권장 5)

- **형식:** `∀t: eraNow(t) = E`. `E`는 guard를 만들 때 `opts.sdk.era`(없으면 `LEDGER_ERA`)로 한 번 정해요. SDK를 늦게 불러와도 항목에 적는 era와 판정에 쓰는 era가 같아요: 불러온 SDK의 era가 `E`와 다르면 아무것도 예약하기 전에 `InvariantError('I46')`.
- **왜:** `sdk`를 안 준 guard는 첫 `callTx` 전의 `reconcile()`에서 상수 `LEDGER_ERA`를, 그 뒤에는 `loadSdk().era`를 봤어요. 한쪽만 올리면 시작 때의 `reconcile()`이 틀린 era로 I37을 판정해요.
- **지키는 곳:** `src/guard.ts`(`ERA` 상수, `loadSdk`의 `era: LEDGER_ERA`, 늦은 불러오기의 `invariant(…'I46')`).
- **검사:** unit `calltx.unit.ts` "FABLE-G rec 3 / 4 / 5 / 7: … sdk.era read once (I46) …"; runtime `invariant(…'I46')`; model(항목의 era = 이 프로세스 guard의 era 또는 `open({ era })`로 준 값); 변이 X58.
- **남은 틈:** 만든 뒤 `sdk.era`를 바꾸면 보이지 않아요(새 guard를 만들어야 해요). [REFERENCE](REFERENCE.md)에 적었어요.

### I47. 다시 보내는 것은 일지에 적은 그 바이트뿐이고, TTL 전에, 거절됐다고 알리지 않은 호출만이에요 (새로, S8, T3-RESULT; R7 고침)

- **형식:** guard가 이미 넘긴 호출 `e`의 거래 `f'`를 다시 넘기면 ① `bytes(f') = e.tx`(넘길 때 적은 바이트 그대로: 다시 짓거나 다시 증명하지 않음), `ids(f') ⊆ e.txIds`, `ttl(f') = e.ttl`; ② `phase(e) ∈ {submitting, submitted} ∧ e.refused = ⊥ ∧ e.landed = ⊥ ∧ eraOf(e) = E`, 그리고 `e`를 만든 `callTx`가 더는 돌고 있지 않음(R5, 호출 잠금); ③ 체인 시간 `< e.ttl`이고 그 시각까지 `e`의 번호가 체인에 하나도 없음; ④ 넘기기 **전에** `e.resent`를 하나 올려 일지에 적음, `e.resent ≤ RESEND_MAX = 3`(R7·R10: 마지막 넘기기를 지갑이 거절했고 **사람이 같은 요청을 다시 누른 것**이면 그 위로도); ⑤ 이 비공개 상태의 잠금을 쥐고, 이 guard의 계정(`scopeHere`)일 때만; ⑥ R10: 마지막 넘기기를 지갑이 거절했으면(`e.noResend ≠ ⊥`, 또는 그 거절을 이 guard가 메모리로 기억하면) `sameRequest(e, 이번 누름) = true`인 `callTx`·`open()`일 때만.
- **왜:** T3 측정(gate 3, [T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md))에서 앱이 직접 짠 대조군은 "TTL 전에 같은 바이트를 다시 넘기기"로 제출 직전·도중에 끊긴 호출을 착지시켰는데, call-guard는 그 호출을 TTL+여유까지 `pending`으로 두고 `dropped` 뒤 앱이 새로 요청하게 했어요(체인 시간과 사람 개입이 더 듦). 같은 바이트만 다시 보내면 두 번 적용될 수 없어요: 원장은 한 거래 번호를 한 번만 적용하고(이미 들어간 사본이면 노드가 거부, replay protection), TTL이 지나면 받지 않아요. 다시 지으면 새 번호라 이 보장이 사라져요.
- **지키는 곳:** `src/guard.ts`: `submitTx` 감싸개가 넘기기 직전 `sdk.txBytes(finalized)`를 `submitting` 기록에 함께 적어요(`JournalEntry.tx`, 16진수). `resend(e, held, time)`은 `settle(…, mayResend)`에서만 불려요: `reconcile()`과 B1 자리 정리(`takeSlot`)가 `pending`(`not-on-chain`)을 정할 때예요. `sdk.fromBytes(bytes, era)`로 되살리고, `checkResend`로 확인한 뒤 횟수를 적고 넘겨요. 결과는 `pending`, `reason: 'resent'`, `retryAfterMs`는 기다린 만큼이에요. 넘기기가 지갑 거절이면 `noResend`를 적어요(R4까지는 `refused`였어요, I35 R5; 그 뒤는 아래 R7). 지갑의 답은 기다리지 않아요(I49): 답은 나중에 `lateAnswer()`가 듣고, 결과의 `detail`에는 그때까지 들은 것만 실려요. `callTx` 자신은 다시 보내지 않아요(I45: 한 호출에 한 번의 넘기기, 그 뒤 기다림).
- **기다리는 동안 잠금을 쥐지 않아요(ACCEPTANCE-RC3 주의 2):** `reconcile()`·`watch()`는 다시 보낸 뒤 잠금을 놓고 블록을 기다렸다가(`waitMs`까지), 다시 잠그고 항목을 다시 읽어 한 번 더 정리해요. 그동안 다른 차례·다른 탭은 `busy`가 아니라 `pending`(`resent`)이에요. `reconcile({ deadlineMs })`의 기한이 먼저 오면 결과는 `pending`(`resent`, `kept`)이고 뒤에 남는 일이 없어요(예전: `busy`이고 `waitMs`가 끝날 때까지 계속 `busy`). `callTx`·`open()`의 자리 정리도 R5부터 잠금을 놓고 기다렸다가 자리를 다시 잡아요(호출 잠금은 쥔 채라 다른 누름은 그동안 거절돼요). 잠금이 없으니 다른 차례가 바로 또 보내지 않게, 마지막 다시 보내기에서 `waitMs − pollMs`가 지나야 다음 것을 보내요(같은 guard는 단조 시계, 다른 탭은 항목의 `updatedAt`). `watch()`는 `resent` 항목을 `offlineMs`(기본 15초) 안에 다시 봐요. 검사: unit `busy.unit.ts`, 변이 X128·X129.
- **R7: 지갑의 거절은 끝이 아니에요(검토 2026-12-23).** 찾은 틈: 스스로 다시 보낸 것이나 호출이 끝난 뒤의 늦은 답이 "Wallet is locked"이면 `noResend`가 영영 남아서, 사람이 지갑을 열고 눌러도 TTL + 여유(약 12분)까지 모든 누름이 거절됐어요. 화면은 "지갑을 열어 주세요"라고 말하는데 열어도 소용이 없었어요.
  - 고른 것: **같은 요청을 다시 누르면 같은 바이트를 바로 이어 보내요**(`RESEND_MAX`를 넘어서도). 같은 거래 번호라 몇 번을 보내도 한 번만 들어가요.
  - 결과: 거절이 오면 기다림을 바로 끝내고 `pending`, `reason: 'hand-over-refused'`예요. 시작 길은 "지갑을 열고 다시 눌러 주세요"(`wallet-refused`, `sendAgain: true`), ui·flow는 "지갑을 여세요"라고 하고 새 요청을 내지 않아요.
  - 앞 넘기기에 온 늦은 거절은 그 뒤의 넘기기에 대해 아무 말도 아니에요: 몇 번째 넘기기의 답인지(`resent`)를 같이 봐요.
- **0.2.0(I174):** 지갑이 받은 적 있는 X를 옆에서 자리로 되돌려 같은 바이트를 보내는 길이 하나 늘었어요. `refused`는 그 쓰기에서 지워져요.
- **R10: 누가 다시 보내게 할 수 있나(독립 검토 2026-12-23, MUST 1).** 찾은 구멍: 늦게 거절된 요청 X가 있을 때 사람이 **다른** 요청 Y를 누르면, R7의 "누름"이 X의 바이트를 다시 넘겼어요. 사람이 거절한 X가 들어갔고, 그 말은 `earlier`로만 나갔어요. 또 다시 보낸 것이 거절되면 `reconcile()`·`watch()`가 두 번 더 지갑 창을 띄웠어요. 잠긴 지갑과 "아니요"를 누른 사람은 여기서 같은 모양이라, 둘 다 사람이 거절한 것으로 봐요. 고른 동작:

  | 거절된 X가 자리에 있을 때 | X의 바이트 | 이번 누름 |
  |---|---|---|
  | 같은 요청을 누름(`sameRequest = true`) | 이어 보냄 | X의 결과를 돌려줌 |
  | 분명히 다른 요청 Y(`false`) | **안 보냄**. X는 보통의 거절된 호출이 됨(`refused = noResend`, 쓰기 하나) | S8 그대로: X를 체인에 묻고, 옆으로 옮기고, 거절부터 30초 창을 지킨 뒤 Y가 감. Y의 결과에 `earlier` = X(`refused-until-ttl`, 옆 키, `sameRequest: false`) |
  | 비교할 수 없음(`undefined`: `req` 없는 옛 항목, 인자를 안 준 `open()`, 지문을 못 뜨는 인자) | 안 보냄 | 안 보냄: X가 정해질 때까지(많아야 TTL + 여유) `PendingCallError` |
  | 누름 없음(`reconcile()`, `watch()`, 다른 탭, 새로 고침) | 안 보냄 | – |

  - **왜 S8의 길인가:** Y를 12분 막는 것은 X를 원하지 않는 사람에게 벌이에요. X를 지나가는 것의 위험은 하나예요: 거절됐다던 X가 실은 넘겨졌고 늦게 들어감. S8이 이미 그 위험을 다뤄요(보내기 직전에 다시 물음, 30초 창, `passedBy`·`passedRefused`, 둘 다 들어가면 `double-landing`으로 사람에게). 새 길을 만들지 않고 X를 그 상태로 옮겨요.
  - X가 Y의 바이트보다 먼저 보이면: Y를 짓기 전이면 X를 저장하고 Y를 그 위에 지어 보내요(`earlier`). Y를 증명한 뒤면 Y는 옛 상태 위에 지은 것이라 보내지 않고 `RefusedCallLandedError`(`settled.sameRequest = false`)예요. 시작 길은 "방금 누른 요청은 보내지 않았으니 다시 눌러 주세요"(`not-sent`)라고 해요.
  - 거절을 일지에 못 적으면 그 페이지의 guard는 메모리로 기억해 스스로 보내지 않아요. `lateAnswer()`는 거절을 **들은 때**의 시각을 적어요(30초 창이 그때부터예요).
  - 형식: `e.noResend ≠ ⊥ ∧ 누름 y ∧ sameRequest(e, y) = false ⇒ e'.refused = e.noResend ∧ e의 바이트는 다시 나가지 않음`. `누름이 아님 ∧ 마지막 넘기기가 거절됨 ⇒ 다시 보내지 않음`.
  - **대가와 남는 것:** ① 끊긴 뒤 지갑이 잠겨 있으면 저절로 다시 보내는 것은 한 번이고, 그 뒤는 사람이 눌러야 이어져요. ② 페이지가 없을 때 준 거절은 아무도 못 들었으니, 다시 열면 한 번 더 보내요(지갑 창이 한 번 더 뜰 수 있음). ③ 다른 요청에 밀려 옆으로 간 X를 다시 누르면 **새 거래**였어요. 지갑이 X를 받은 적이 있으면 두 번 들어갈 수 있는 틀린 동작이라 I174에서 고쳤어요: 같은 바이트를 다시 보내거나 기다려요. ④ ui·flow는 거절된 X가 있는 동안 새 요청을 내지 않아요: 보내지는 않지만 TTL + 여유까지 기다려요.
  - 검사: unit `pressed.unit.ts`(19줄), `silent.unit.ts`, `start.unit.ts` 4g; 올림 `upgrade.rc3.ts` 2; model 누름마다 요청 비교와 `refusedThen` 단계; devnet `test/devnet/refused-late.ts`; 변이 X200–X211·X213·X215·X216.
- **런타임 검사:** `checkResend(e, info, again, { press, refusedLast, max })`(`src/core/invariants.ts`): 단계, `refused`·`landed`, 바이트 같음, 번호 ⊆, TTL 같음, R7·R10: 지갑이 거절한 호출은 같은 요청의 누름(`press`)이 아니면 보내지 않음, 거절된 적 없이 `max`를 넘지 않음. 어기면 `InvariantError('I47')`이고 아무것도 넘기지 않아요.
- **검사:** unit `calltx.unit.ts` 31절 "S8 I47 (T3-RESULT): a cut-off call is sent again with its journaled bytes (same bytes, no rebuild) by reconcile() and by callTx settling the slot; a copy that already arrived …"(넘긴 바이트를 적음, `reconcile()`·B1이 같은 바이트로 다시 보냄, 이미 들어간 사본은 두 번 적용 안 됨, 최대 3번, 다른 번호를 실은 바이트는 `InvariantError('I47')`); model(`resent` 표시가 붙은 넘기기: 항목 없음·거절된 항목·제출 전 항목·다른 TTL이면 위반, 이미 들어간 사본은 replay protection으로 한 번만, 노드·지갑의 거절은 다시 거절, TTL 뒤는 노드가 거부; 체인 합계 = 기기 합계는 그대로; R7: 누름·스스로를 가려 누가 왜 보냈는지, 거절 없이 3번 넘게 보내지 않는지); 변이 X87–X90. R7: unit `silent.unit.ts` "a refused send again …", "a wallet locked for long …", "the call itself refused late …"; `start.unit.ts`(잠긴 지갑 → 열고 누름); 올림 `upgrade.rc3.ts` 2; 변이 X157·X190–X194.
- **전제:** 노드는 같은 거래 번호를 두 번 적용하지 않아요(원장 규칙). `sdk.txBytes`·`sdk.fromBytes`가 같은 거래를 오가게 해요(`loadSdk()`는 midnight-js-types의 `LedgerTransaction`으로, 불러올 수 없으면 이 기능을 끔: 그때는 예전처럼 기다리기만). 직접 준 `sdk`에 둘이 없으면 다시 보내지 않아요.
- **남은 틈:** ① 실제 devnet에서 같은 바이트를 두 번 넘겨 노드의 거부(1010)를 이 갈래에서 다시 보지는 못했어요(공유 devnet에 닿지 않음, [gate3/ACCEPT-S8.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-S8.md)). ② 지갑이 바이트를 바꿔 넘기는 경우(다시 균형을 맞추는 지갑)는 적은 바이트가 노드에 간 바이트가 아니에요: 그런 지갑이면 다시 보내도 착지하지 않고(TTL이 같아 번호가 다름) 예전처럼 TTL+여유 뒤 정리돼요. ③ 다시 보낸 넘기기가 지갑 거절이었는데 그 거절을 적지 못하면(잠금을 잃음·쓰기 실패) 새로 고친 페이지·다른 탭의 다음 정리가 한 번 더 보낼 수 있어요(그 guard 자신은 메모리로 기억하고, R10부터 다음 기회에 다시 적어요)(최대 3번, 같은 바이트라 두 번 적용은 없음). 모델이 세는 줄: "I47 sent again: the wallet refused it, but the refusal was not journaled".

### I48. 자기 망을 아는 저장소가 다른 망이라고 하면 guard는 아무것도 예약·증명·전송하지 않아요 (새로, R4, ACCEPTANCE-RC3 #9)

- **형식:** `checkNetwork(S)`가 있고 던지면 ① `callTx`: 일지 항목 0, `submitTx` 0, 짓기·증명 0, `NotSentError`(`cause`는 저장소가 던진 오류, vault면 `VaultNetworkError`); ② `open()`: 항목 0, 같은 오류(앱이 그 신호로 안 보냄); ③ I47의 다시 보내기: 넘기지 않음, 항목은 그대로 `pending`이고 `detail`에 이유.
- **왜:** 시작 길의 `join()`은 다른 망의 vault를 처음에 거부하지만, 그 뒤에 지갑·제공자가 망을 바꾸면 guard는 묻지 않고 증명해 보냈어요. 그 호출이 착지해도 저장소가 쓰기를 거부해서 상태를 이 저장소에 저장할 수 없어요(ACCEPT-R3A가 남긴 이음새).
- **지키는 곳:** `src/guard.ts` `storeNetwork()`: `callTxLocked`의 첫 줄(예약·짓기 전), `open()`, `resend()`. `vault/vault.ts` `checkNetwork()`가 지금 망을 읽어 묶인 망과 견줘요.
- **검사:** unit `calltx.unit.ts` "I48 a store of another network (checkNetwork() throws): …"; 실제 vault 위 `vault.network.ts` "I48 guard over the real vault: …", "I48 start: the network changes after join(): …"; 변이 X136–X138.
- **전제:** `checkNetwork`는 선택 멤버예요. 없는 저장소(midnight-js의 Level 저장소, 메모리)는 묻지 않아요: 그 저장소는 망에 묶이지 않아서 답할 것이 없어요.
- **남은 틈:** 증명하는 동안(확인 뒤) 망이 바뀌면 이 확인은 못 봐요. 그때 착지한 호출은 일지에 남고, 저장소가 제 망으로 돌아오면 `reconcile()`이 저장해요. 정리 쪽(`settle`)은 저장소의 거부를 그대로 `offline`과 `fault`로 말해요(I23).

### I49. 지갑의 `submitTx`가 언젠가 답한다고 가정하지 않아요 (새로, R5, ACCEPTANCE-RC3-R2 N1)

- **형식:** 바이트를 넘긴 시각을 `t0`, 지갑의 약속을 `W`라고 하면
  1. **끝:** `callTx`는 `W`와 상관없이 끝나요. 체인이 이 호출의 번호를 보여 주면 그때(다음 `pollMs` 물음), `W`가 오류로 답하면 그때, 아니면 `t0 + waitMs`(지갑이 "받았다"고 답했으면 그때부터 다시 `waitMs`) 뒤 마지막 물음 하나까지예요. 그 뒤 잠금을 다시 잡는 데 최대 30초(다른 탭이 정리 중일 때만)와 정리 한 번이 더 들 수 있어요. 끝났는데 체인에 없고 `W`도 답이 없으면 `CallNotStoredError(pending)`, `reason: 'no-wallet-answer'`이고 `detail`이 몇 초째 답이 없는지 말해요.
  2. **잠금:** 지갑이나 블록을 기다리는 동안 비공개 상태의 잠금 `k`를 쥐지 않아요(I18 R5). 그래서 다른 탭·프로세스가 그 항목을 정리할 수 있어요.
  3. **늦은 답:** 호출이 끝난 뒤(또는 다시 보내기 뒤) 온 `W`의 답은 무엇이든 ① 아무것도 보내지 않고, ② 항목을 지우거나 되살리지 않고, ③ 비공개 상태를 바꾸지 않고, ④ 처리 안 된 거부로 남지 않아요. 잠금을 잡고 **그 id의 항목이 아직 있을 때만**: 거절이면 `noResend`(I35 R5), 항목에 없던 번호로 받았으면 그 번호를 더해요(I21). 나머지는 체인이 정해요.
- **왜:** 실제 Lace의 `submitTransaction`은 확정(`Finalized`)될 때까지 답하지 않아요(보통 답이 늦음). 노드 연결이 끊긴 Lace는 거래를 넘긴 뒤 **영영** 답하지 않았어요. 그때 `callTx`는 `W`만 기다렸고 잠금도 쥐고 있어서, 거래가 착지했는데도 저장하지 않고 모든 탭이 `busy`였어요: devnet에서 guard 5/5, 시작 길 5/5(체인 +1, 기기 0). 나가는 길은 새로 고침뿐이었어요. "제출은 끝난다"는 어디에도 적히지 않은 가정이었어요.
- **짧은 시간 제한이 아닌 이유:** 정상 답도 확정까지 십몇 초 걸려요. 짧은 제한은 보통 호출을 실패로 만들어요. 그래서 제한을 줄이는 대신 체인을 **함께** 봐요: 지갑이 답하든 말든 체인이 먼저 보이면 그걸로 끝나요. (그때는 `submitted` 사건 없이 `settled`가 올 수 있어요.)
- **지키는 곳:** `src/guard.ts` `handOver()`(약속을 결과 값으로 바꿈: 거부되지 않음), `landing()`(지갑과 체인을 함께 기다림), `callTx`의 `afterHandOver()`(잠금 밖에서 기다린 뒤 `retake()`로 다시 잡고 정리), `resend()`(답을 기다리지 않음), `lateAnswer()`, `callLock()`·`callRunning()`. 넘긴 뒤 SDK가 낸 오류는 이유로만 말해요.
- **여러 탭:** 기다리는 동안 다른 탭이 정리하면 그 결과가 맞는 결과예요: 이 호출은 체인과 저장소를 읽어 `stored`를 돌려줘요(저장은 한 번). 다른 탭의 누름은 `PendingCallError`예요. `reconcile({ signal, deadlineMs })`는 답 없는 다시 보내기에서도 제때 끝나요(`pending`, `resent`).
- **그 뒤:** `pending`으로 끝난 호출의 항목은 보통 항목이에요. `watch()`·`reconcile()`이 체인으로 정하고, 지갑이 거절하지 않았고 아직 안 보이면 같은 바이트를 다시 보낼 수 있어요(I47, 같은 번호라 두 번 적용되지 않음).
- **런타임 검사:** `checkWaiting(held)`(`src/core/invariants.ts`): 기다리기 직전, 이 호출이 `k`를 아직 쥐고 있으면 `InvariantError('I49')`. 끝이 있는지는 실행 중에 던지지 않아요: 배경 탭의 타이머는 느려져서, 늦은 것이 잘못은 아니에요(시험과 모델이 봐요).
- **검사:** unit `silent.unit.ts`(20줄: 답 없음 × 착지·미착지, 다른 탭의 정리·누름·사람의 결정, 늦은 답 4가지 × 항목이 남음·정리됨·다른 호출의 것, 답 없는 다시 보내기와 중단, 느린 정상 답, 기다리는 끝에 인덱서가 끊김), 시작 길 `start.unit.ts` 4d; model(노드 종류 `silent`·`silentLost`, 다시 보내기의 답 `again`, 단계 `answer`(늦은 답 앞뒤로 일지·상태·보낸 수·사건 비교)·`tabs`(답 없는 지갑을 기다리는 동안 다른 탭의 `reconcile()`은 `busy`가 아니고 누름은 짓지 않음), 모든 연산은 5초 안에 끝남); 변이 X149–X163.
- **잰 것(2026-12-23, 따로 띄운 devnet, 실제 테스트 지갑 앞에 답을 늦추거나 안 하는 대역을 세움; 실제 Lace 아님, `test/logs/devnet-r5-silent-wallet.txt` 88회):** 답이 영영 없을 때 guard 5/5·시작 길 5/5가 누른 뒤 17.0–22.0초(체인에 보이고 0.2–0.9초 뒤)에 저장까지 끝났어요. 보통 호출은 18.0–23.5초(10/10)예요. 호출이 저장으로 끝난 뒤 온 늦은 답 12회, `pending`으로 끝난 뒤 온 늦은 답 28회, 다시 보낸 것이 "Wallet is locked"로 거절된 뒤 새 동작 10회, 답 없는 다시 보내기 10회, 답 대신 `RemoteApiShutdownError`만 온 것 5회, 바로 또 누르기 3회: 88회 모두 체인 수 = 기기 수, 남은 항목 0, 처리 안 된 거부 0이에요.
- **전제:** 인덱서가 답해야 "바로"예요. 체인도 지갑도 답하지 않으면 `waitMs` 뒤 `offline`이에요(I7). 앱이 `waitMs`를 길게 주면 답 없는 지갑도 그만큼 기다려요.
- **남은 틈:** ① 지갑이 아직 사람에게 묻고 있는 중일 수 있어요: `pending`으로 끝난 뒤 사람이 승인하면 거래가 나가요. 일지가 있으니 잃지 않지만, 화면은 "지갑을 확인해 주세요"라고 말해야 해요(`no-wallet-answer` 문구). ② **짓기·증명·균형 맞추기**(`balanceTx`)가 답하지 않는 것은 이 조건 밖이에요: 아직 넘기지 않아서 잃을 것은 없지만, 그 호출은 끝나지 않고 그 비공개 상태의 다음 누름은 `PendingCallError`예요(페이지를 닫으면 풀림). ③ 비공개 상태 저장소가 답하지 않는 것도 밖이에요.

### I50. 들어갔는데 아무도 결과를 못 들은 요청은, 같은 요청을 다시 눌러도 한 번 멈추고 알려요 (새로, R7)

- **형식:** `holdUntold`를 켠 guard에서, 호출 `N`의 바이트가 나가기 직전 `¬∃ e: slot(e) = slot(N) ∧ landed(e) ∧ ¬told(e) ∧ req(e) ≈ req(N)`.
  - `req(x)`: 회로 이름과 인자. `≈`는 "같음, 또는 회로가 같고 인자를 모름".
  - `told(e)`: 아래 둘 중 하나가 일어남. ① 그 요청을 누른 `callTx`(또는 그것 때문에 멈춘 누름)가 결과를 **돌려줌**. ② 앱이 `guard.acknowledge(key, { id })`(시작 길은 `Recovery.acknowledge()`)를 부름.
  - 따라서 `누름이 끊기지 않으면 원한 횟수 = 들어간 횟수`: 결과를 들을 때까지 같은 버튼을 누르는 사람은 원한 만큼만 들어가요(P-press).
- **왜:** 새로 고침·죽음 뒤에는 무슨 요청이 어떻게 됐는지 사람이 몰라요. 시작 길은 앞 결과를 `cg.recovered`로 말했지만, 화면이 그것을 보이지 않거나 사람이 못 보고 같은 버튼을 누르면 새 거래가 나가 **두 번** 들어갔어요(START 옛 한계 8). 비공개 상태는 둘 다 저장되니 "잃은 것 없음"으로만 재면 보이지 않는 사고예요.
- **"알렸다"를 좁게 잡은 이유:** `cg.recovered`에 담긴 것, `onChange`·`onEvent`로 나간 것, 다른 요청의 결과에 실린 `earlier`는 **치지 않아요.** guard는 그 값이 화면에 보였는지, 사람이 읽었는지 알 수 없어요. 아무도 안 듣는 콜백에 넘긴 것까지 "알림"이면 이 조건은 비어요. 대신 앱이 확인한 뒤 `acknowledge()`로 직접 말할 수 있어요. 사람이 `resolve()`로 정한 `conflict`는 사람이 본 것이니 표시가 남지 않아요.
- **어떻게:**
  1. 새 항목에 요청의 지문 `req`를 적어요: 항목마다 새 난수 열쇠와, 그 열쇠로 한 SHA-256(`src/core/request.ts`). 인자 자체는 일지·사건·오류·백업·지원 묶음 어디에도 없어요. 지문은 열린 호출의 것만 백업에 실려요(I144) ([JOURNAL-FORMAT.md](JOURNAL-FORMAT.md) 2절에 가리지 못하는 것).
  2. 누른 쪽이 못 들은 착지(`reconcile()`·`watch()`·다른 탭·다른 요청의 누름이 정리함)는 상태를 저장한 뒤 항목을 지우지 않고 `landed` 표시로 남겨요(`reason: 'landed-untold'`, `journal: 'kept'`). 표시에는 후보 상태와 거래 바이트가 없어요.
  3. 같은 요청의 다음 누름은 짓기 전에 멈추고(`PendingCallError`, `settled.reason = 'landed-untold'`, `wasNotSent` 참) 표시를 지워요: 그 누름이 들은 거예요. 그다음 누름은 새 요청이라 보내요. 앞 요청이 아직 안 보이면 예전처럼 기다리거나 같은 바이트를 이어 보내고(B1, I47), 그 자리에서 착지하면 역시 한 번 멈춰요.
  4. **다른 요청**(다른 회로, 다른 인자)은 이 때문에 멈추지 않아요. 표시는 옆으로 비키고(`sideKey`), 제 요청이 눌릴 때까지 남아요.
  5. 안 들어간 것(`dropped`)은 표시가 없어요: 바로 다시 보내요. `conflict`는 예전처럼 사람 몫, 거절됐다던 호출은 I35예요(그때는 요청을 가리지 않고 한 번 멈춤).
- **모름은 같은 쪽으로 봐요:** 지문이 없는 항목(0.1.1-rc3 이하), `args` 없는 `open()`, 비교할 수 없는 인자(함수, 클래스 인스턴스)는 **같은 회로면** 한 번 멈춰요. 다른 회로는 멈추지 않아요. `open({ phase: 'submitted' })`로 옮겨 온 호출은 이미 나간 것이라 멈추지 않아요.
- **기본값:** 켬(`createCallGuard`도, 시작 길도. 2026-12-24 독립 인수 검증 전에는 `createCallGuard`만 끔이었고, 그래서 Node 앱에서 끊긴 뒤 다시 부른 한 요청이 두 번 들어갔어요). `holdUntold: false`면 예전처럼 보내고, `earlier.sameRequest`와 `stopAfterLanded(…, { sameRequest })`로 말해요. 끈 guard는 표시를 만들지도, 지우지도, 따르지도 않아요.
- **런타임 검사:** `checkTold(marks)`(`src/core/invariants.ts`): 바이트가 나가기 직전 일지를 한 번 더 읽어, 이 비공개 상태의 표시 중 같은 요청(또는 모름)이 있으면 `InvariantError('I50')`이고 보내지 않아요. `checkTransition`: `req`는 바뀌지 않음, 빈 `refused`는 `landed`와 함께만.
- **인자를 비교할 수 없을 때는 알린 것만 지워요.** 서로 다른 두 요청이 모르게 들어가 있으면 비교할 수 없는 누름은 가장 최근 것 하나만 알리고 그 표식만 지워요. 나머지는 다음 누름을 한 번씩 더 멈춰요(둘 다 지우던 버그를 모델 seed 201이 찾았어요).
- **검사:** unit `told.unit.ts`, `start.unit.ts` "I50 …", 자식 프로세스 `start.kill.ts`(SIGKILL → 다시 열어 누름), `flow.run.ts`, `ui/core.unit.ts`; model(표시를 만들고 지우는 모든 쓰기, 그리고 일지를 믿지 않고 **모델 자신의 체인 기록**으로: 같은 요청이 들어갔고 아무도 못 들었는데 바이트가 나가면 위반), P-press(누르기만 하는 사람: 원한 N번 → N번 들어감; `holdUntold` 없이는 같은 장면이 두 번이라 빈 검사가 아님); 올림 `upgrade.rc3.ts`; 변이 X171–X189·X197–X199.
- **값:** 똑같은 일을 **일부러** 한 번 더 하려는 사람은, 앞 결과를 못 들었을 때 한 번 더 눌러야 해요. 앞 결과를 들었으면 그대로예요. 멈추는 누름은 아무것도 짓거나 증명하지 않고 끝나요.
- **남은 틈(말로 적어 두는 것):**
  - 다른 기기·다른 브라우저, 저장소를 지운 뒤: 앞 요청을 몰라요.
  - 앱이 누를 때마다 인자를 새로 만드는 요청(임의 수, 시각): 다른 요청으로 보여요. 거꾸로 비공개 상태나 witness로만 달라지는 요청은 같아 보여서 한 번 멈춰요.
  - `holdUntold: false`를 준 앱, 이 조건을 모르는 옛 판 탭이 정리한 요청(I18 R5).
  - **몇 밀리초(guard를 직접 쓰는 앱만):** 항목(또는 표시)을 지운 뒤 앱이 결과를 받기 전에 프로세스가 죽으면 못 들은 요청이 남지 않아요. 시작 길은 앱이 결과를 받은 뒤에 지워서 이 틈이 없어요(I206). model은 이 창을 "I50 window"로 세고, 이 창 밖에서는 0이어야 해요.
  - 지우기가 실패하면 표시가 남아 한 번 더 알려요(두 번 보내기보다 두 번 알리기).
  - 표시는 스스로 없어지지 않아요. 그 요청을 다시 누르지 않고 앱도 `acknowledge()`를 안 부르면 시작할 때마다 한 줄로 다시 말해요.

### I51. 백업 파일이 담지 못한 것은 반드시 말하고, 저장된 것이 마지막 파일에 다 없으면 앱에 알려요 (새로, R8)

- **형식:** `저장(k)`는 기기에 있는 비공개 상태와 서명 키의 해시, `담음(F, k)`는 파일 `F`가 담거나 이르는 해시(상태, 그리고 실린 호출의 다음 상태)일 때,
  - `makeBackup() = { ok: true, F }`이고 `∃k: 저장(k) ∉ 담음(F, k)`이면 권고는 `backup-partial`. 비공개 상태를 하나도 못 담으면 `F`가 없음.
  - 마지막 파일 `F*`(이 기기에서 만들었거나 복구에 쓴 것)에 대해 `(∀k: 저장(k) ∈ 담음(F*, k)) ⇔ onBackup의 마지막 값이 null`. 끊긴 복구가 있으면 `restore-unfinished`가 먼저.
- **왜:** 시작 길의 앱은 백업이 없어 기기를 잃으면 비공개 상태를 다 잃었어요(ACCEPTANCE-RC3-R2의 백업 칸). 파일이 있어도 "다 들어 있다"고 잘못 믿게 하면 같은 사고예요. `portable`은 실을 수 없는 키(만드는 중인 호출, 못 읽는 항목)를 건너뛰고 `skipped`로만 말하므로, 시작 길이 그것을 사람 말로 바꿔요.
- **"백업됐다"는 말을 쓰지 않아요.** 아는 것은 파일을 만들었다(또는 그 파일로 복구했다)는 것뿐이에요. 저장했는지, 코드를 적었는지는 몰라요.
- **호출을 막지 않아요.** 알림은 호출 옆에서 보고, 보다가 실패하면 다음 호출 뒤에 다시 봐요.
- **담음을 적는 때(R10):** `담음(F*)`은 파일을 건넨 **다음 차례**에 적어요. 그 사이에 페이지가 죽으면 파일 없이 알림만 꺼지는 대신, 알림이 한 번 더 와요(코드는 건네기 전에 적으니 같은 코드). 적을 때 비교 후 쓰기라, 그 사이 다른 탭이나 복구가 적은 것을 덮지 않아요. 변이 B59·B62.
- **모르는 값:** 코덱이 못 다루는 상태(`'opaque'`)는 어떤 파일에도 못 담아요. 파일을 만들 때마다 말하고(`partialForGood`), 알림은 되풀이하지 않아요.
- **검사:** `start.backup.ts` "I51 …", `start.backup.prop.ts`(기기 셋의 모형, 걸음마다 알림·값·열린 호출 비교), `start.browser.ts`; 변이 B15–B28·B59·B61·B62.

### I52. 복구 코드는 기기와 지갑 계정마다 하나이고, 파일과 함께만 생기며, 기기의 암호화된 저장소와 화면 밖에는 없어요 (새로, R8)

- **형식:** `d`는 기기와 지갑 계정(`scope`)의 짝이에요(R10에서 바로잡음: 전에는 "기기마다 하나"라고 적었지만 코드·`holds`·복구 표시는 늘 계정마다의 저장소에 있었고, 파일도 그 계정의 것만 담아요). `코드(d) = ⊥`에서 값이 되는 때는 둘뿐이에요: 첫 파일을 만들어 저장한 뒤 건네기 직전, 또는 다른 기기의 파일을 복구한 때(그 파일의 코드). 한 번 있으면 바뀌지 않아요. `makeBackup()`이 준 모든 파일은 그때의 `코드(d)`로 열려요.
- **왜:** 파일마다 코드가 다르면 어느 코드가 어느 파일의 것인지 사람이 모르고, 그러면 파일이 있어도 못 열어요. 새 기기가 복구에 쓴 코드를 이어 쓰면 한 사람에게 코드가 하나로 남고, 잃은 기기에서 만든 옛 파일도 계속 열려요. 이미 제 코드로 파일을 만든 기기는 그 코드를 지켜요(바꾸면 그 기기의 옛 파일이 다른 코드의 것이 돼요). 이때는 문장이 말해요.
- **본 적 없는 코드가 기기의 코드가 되면 안 돼요.** 처음 판은 파일을 못 만든 때에도 뽑은 코드를 저장했고, 그 기기에 백업을 복구하면 사람이 본 적 없는 코드가 남았어요(모형 시험이 찾음). 지금은 만들어진 파일과 함께만 저장해요.
- **두 탭:** 저장은 비교 후 쓰기예요. 다른 탭이 먼저 저장했으면 그 코드로 파일을 다시 만들어요.
- **새지 않음:** 오류·권고·일지·사건·지원 묶음·파일 이름·평문 저장소에 없어요. 저장소의 암호는 기기 비밀이고 곁에 평문으로 있으니, 이 사이트의 코드나 프로필을 읽는 사람에게는 보호가 없어요(START-DETAILS). 복구 칸에 `autocomplete="off"`가 없으면 **브라우저가** 친 코드를 세션 파일에 평문으로 남겨요(`start.browser.ts`가 찾음). 앱 몫이라 START.md가 말해요.
- **검사:** `start.backup.ts` "I52 …"(19곳), `start.browser.ts` 7(세 프로필의 모든 파일과 보낸 요청), 모형; 변이 B1–B14·B50·B51.
- **파일 이름의 네 글자(R10):** 계정이 둘이면 파일도 둘이라, 이름에 `SHA-256("call-guard backup label 1:" + 코드)`의 앞 20비트를 네 글자로 넣어요. 같은 코드의 파일은 어느 기기에서 만들어도 같은 글자예요. 계정에서 만들지 않은 까닭: 지갑 주소는 공개라 파일 이름만 보고 누구 것인지 맞춰 볼 수 있어요. 코드는 120비트 임의 값이라 20비트를 알아도 남은 100비트를 맞출 수 없어요. 다른 코드가 같은 글자일 확률은 약 백만분의 일이에요(그때는 `backup-code-other`가 말해요). 변이 B50·B51.
- **남은 틈:** 코드를 바꾸는 길이 없어요. 샌 코드로 만든 파일은 지우는 수밖에 없어요.

### I53. 복구는 새 데이터나 갈라진 데이터를 덮지 않고, 결과마다 권고는 하나이며, 끊긴 복구는 끝날 때까지 말해요 (새로, R8)

- **형식:** `restoreBackup(F, 코드)` 뒤에 `값(k)`가 바뀌면 `portable`의 판정이 `fresh`·`newer`·`carried`였어요. 시작 길은 `allowRollback`·`take`·`allowDelete`를 넘기지 않아요. 보고서의 줄이 여럿이면 가장 나쁜 줄 하나가 권고가 돼요(`sayOfReport`).
- **호출과 겹치지 않아요:** 호출은 `call-guard-start:<이름>:backup` 잠금을 함께 쥐고, 복구는 혼자 쥘 수 있을 때만 시작해요(탭 사이). 갈아 끼우는 상태 위에 호출이 서지 않아요. 잠금 밖에서도 `portable`은 비교 후 쓰기예요.
- **적지 않았던 전제(R10에서 적음):** ① `reconcile()`과 `watch()`는 이 백업 잠금을 **쥐지 않아요.** 복구와 겹칠 수 있고, 그때 안전한 것은 키마다의 잠금과 비교 후 쓰기(I5·I18·I34, `portable` 3.7) 때문이에요. ② 잠금 이름에는 앱 이름만 있고 계정이 없어요. 그래서 한 계정의 복구는 같은 앱의 다른 계정 호출도 기다리게 해요(느릴 뿐 틀리지 않음). ③ 복구 코드·`holds`·`took`·`restoring`은 계정마다의 저장소 기록이에요. 다른 계정으로 시작하면 서로 보이지 않아요.
- **끊긴 복구:** 파일이 열리고 쓸 것이 정해진 뒤, 첫 쓰기 전에(`beforeWrite`) 표시(`restoring`: 코드와 쓸 키들)를 남기고(R10: 전에는 파일을 열기 전에 적어서, 틀린 코드가 저장됐어요), 끝까지 갔거나 아무것도 안 썼으면 지워요. 표시가 남아 있고 아무도 복구하지 않으면 `onBackup`·`join()`·그 복구가 쓰려던 키의 `conflict`(R10: 다른 키의 `conflict`는 그대로 `landed-but-changed`)가 모두 `restore-unfinished`("같은 파일로 한 번 더")예요. "처음이면 새로 참여"를 권하지 않아요: 그러면 갈라져요. 아무 일도 못 한 다른 파일, 그 사이 만든 백업 파일은 이 표시를 지우지 못해요. 사람이 `joinAsNew()`를 고르면 끝나요.
- **일부만 들어온 복구(R10):** 한 계약은 넣고 한 계약은 갈라졌으면 문장이 둘 다 말하고(`backup-parted`와 "나머지는 복구했어요"), 들어온 것이 있으니 코드와 `holds`도 이어 써요. 변이 B57·B58.
- **더 옛 파일에 모르는 요청(R10):** 이 기기가 파일보다 새것이어도, 파일에 실린 요청이 어떻게 됐는지 이 기기가 모르면 "그대로 쓰세요"라고 하지 않아요(`backup-older`, `ok: false`). 아는 경우는 셋이에요: 이 저장소가 만든 파일(`ownFile`), 지금 상태가 바로 그 요청의 결과(`carriedHash`), 전에 복구로 가져와 이 기기가 끝낸 요청(`took`, 마지막 64개). 변이 B52–B54.
- **`state-missing`의 권고 순서:** 백업으로 복구가 먼저, 새 참여가 나중이에요.
- **다른 계약의 파일:** 이름(`name`)이 다르다고 거부하지 않아요(앱이 이름을 바꿨을 수 있어요). 넣기는 하고, 이 페이지가 붙지 못한 계약의 상태가 파일에 없으면 `restored`의 문장이 그렇게 말해요.
- **검사:** `start.backup.ts` "I53 …", `start.backup.prop.ts`, `start.backup.kill.ts`(걸음마다 SIGKILL), `start.browser.ts` 2–6; 변이 B29–B49·B52–B58·B60. `portable` 자신의 덮지 않음은 `portable.mutants.ts`.
- **남은 틈(말로 적어 두는 것):**
  - 파일을 만든 뒤의 변경과 요청은 새 기기가 몰라요. 받은 파일이 가장 새것인지도 늘 알지는 못해요.
  - 같은 백업을 두 기기에서 다 쓰면 갈라지고, 합치지 못해요(`backup-parted`). 실린 호출을 두 기기가 따로 정리한 것만으로도 그 뒤 파일끼리는 갈라져요(세대 표가 달라서).
  - I50의 "아무도 못 들음" 표시는 파일에 없어요. 실려 온 열린 호출은 지문이 같이 와서 새 기기에서 그 요청만 한 번 멈춰요(I144). 표시만 남은 착지는 상태만 실리고, 그 키의 이름은 파일의 `untold`에 실려요(R10): 만든 기기와 복구한 기기의 문장이 둘 다 말해요. 그래도 새 기기의 guard는 같은 요청을 멈추지 못해요.

### I54. 넘기기 전에 그만둔 요청은 절대 보내지 않고, 이미 넘긴 요청은 그만뒀다고 말하지 않아요 (새로, X2)

- **형식:** `cancel(k, id) = {cancelled: true}` ⇒ 그 뒤로도 영원히 `id`의 바이트는 `submitTx`에 가지 않음. `id`의 바이트가 갔음 ⇒ 어떤 `cancel(k, id)`도 `cancelled: true`가 아님. 둘은 같은 탭, 다른 탭, 다른 프로세스 사이에서도 성립해요.
- **왜:** 증명 서버나 지갑의 균형 맞추기가 답하지 않으면 그 누름은 끝나지 않고, 다음 누름은 새로 고칠 때까지 `PendingCallError`였어요. 시간으로 끊으면 안 돼요: 증명은 몇 분 걸리고, 사람이 지갑 창을 보는 중일 수 있어요. 그래서 끊지 않고 "아직 아무것도 안 보냈다"고 말하고(`stalled`), 끝낼지는 사람이 정해요.
- **어떻게:**
  1. **결정은 일지에 한 줄로 적히고, 적는 자리는 하나예요.** `goLockOf(k)`(`<k>.go`) 잠금 아래에서 `cancel()`은 `cancelled`를 적고, 호출은 `built`·`submitting`을 적기 직전 일지를 다시 읽어요(`stepOn`). `submitting`이 적힌 순간이 넘긴 것이에요: 그 앞이면 그만두기가, 그 뒤면 넘기기가 이겨요. 잠금은 읽고 쓰는 동안만 쥐어요.
  2. `cancelled`가 있으면 `callTx`는 `CallCancelledError`로 끝나고 잠금을 놓아요. 늦게 온 증명·지갑의 답은 이미 끝난 호출의 것이라 `submitTx`가 첫 줄에서 거부해요. SDK의 나머지 일은 계속 돌지만, 늦은 증명 뒤에 지갑을 부르지는 않아요(`balanceTx`도 첫 줄에서 거부, 승인 창이 안 뜸). 멈춘 요청만 있는 동안 `onChange`에는 `auto` 줄이 없어서 START의 버튼은 켜져 있어요: 눌러도 `previous-call-open`이에요.
  3. 기다리는 동안에도 `pollMs`마다 일지를 봐요. 다른 탭이 그만두면 답을 기다리지 않고 자리를 비워요.
  4. **옛 판의 호출은 그만둘 수 없어요.** 옛 판은 `cancelled`를 모르고 덮어써서 보내요. 그래서 새 판의 호출만 `mayCancel`을 적고, 없으면 `not-cancellable`이에요(`open()`의 호출도 앱이 스스로 보내니 같아요).
  5. 잠금을 빼앗지 않아요. 얼어 있는 탭의 호출은 그만둬졌고 깨어나도 보내지 않지만, 그 탭이 잠금을 쥐고 있어서 `freed: false`예요.
  6. 일지가 답하지 않으면 `cancel()`은 던져요: 아무것도 정해지지 않았고 "그만뒀다"고 말하지 않아요.
- **잠금 순서:** 호출 잠금 → `k` → 결정 잠금 `goLockOf(k)`(`k` + `.go`). 결정 잠금만 잠깐 기다려요(최대 10초). 그 안에서는 일지만 읽고 쓰고 다른 guard·vault 잠금을 달라고 하지 않아서 서로 물리지 않아요(`vault.unit.ts` V-I17).
- **런타임 검사:** `checkTransition`: `mayCancel`은 바뀌지 않음, `cancelled`는 `mayCancel`이 있고 `submitting` 전일 때만 적고 지워지지 않음. `checkSubmittable`: `cancelled`면 `InvariantError('I54')`. `checkDecision`: 제출 전에 그만둔 항목은 주인이 살아 있어도 지울 수 있음.
- **검사:** unit `cancel.unit.ts`(16줄: 증명·균형 맞추기에서 멈춤, 늦은 답, 다른 탭, 같은 순간 300번, 두 프로세스 60번, 옛 판, 옆의 거절된 호출), `start.unit.ts` "I54 …"; model `cancel`(짓기부터 `submitTx` 안까지 모든 자리, 같은 탭·다른 탭; 모델 자신의 체인·넘김 기록으로: 그만뒀다고 답한 호출의 바이트가 나가면 위반, 나간 호출에 그만뒀다고 답하면 위반); devnet `test/devnet/wider.ts` `proof`·`wallet`·`tabs`·`race`·`late`(`test/logs/devnet-x2-cancel.txt`); 변이 X300–X313.
- **남은 틈:** ① 지갑이 그 거래에 잡아 둔 코인과 열린 지갑 창, 증명 서버의 남은 일은 이 조건 밖이에요(midnight-wallet#705). ② 지갑의 `balanceTx`가 스스로 거래를 내보내는 지갑이라면 막지 못해요(connector의 `balanceUnsealedTransaction`은 내보내지 않아요). ③ `open()`으로 앱이 직접 보내는 호출. ④ 일지가 답하지 않을 때.

### I55. 끊긴 호출의 회로가 돌려준 값은 저장된 뒤 그대로 돌려주고, 못 주면 까닭을 말하며, 다른 곳으로 새지 않아요 (새로, X2)

- **형식:** 결과 `r`에 대해 `circuitResult(r)`은 ① `r.outcome = stored`이고 그 호출이 이 판에서 값 `v`(I26 범위)를 돌려줬으면 `{known: true, value: v}`, ② 아니면 `{known: false, why}`이고 `why`는 `not-stored`(저장되지 않음)·`not-recorded`(적힌 적 없음)·`not-encodable`(일지가 못 담음). 어떤 값도 호출을 멈추지 않아요. `v`는 일지의 봉투 안, `circuitResult()`의 답, 시작 길 `Recovery.result`, 암호화된 백업 파일에만 있어요.
- **왜:** 비공개 상태는 되찾았지만 영수증 번호 같은 값은 페이지와 함께 사라졌어요. 값은 짓는 때 한 번만 나오고, 회로를 다시 돌리면 그사이 달라진 체인에서 다른 값이 나올 수 있어서 다시 만들 수 없어요.
- **왜 값이 맞나:** `SucceedEntirely`는 체인이 그 거래가 적은 읽기를 다시 확인했다는 뜻이라, 지을 때의 값이 그 거래의 값이에요(원장 규칙에 기대요. 따로 시험하지 않았어요). 일부만 된 거래(`FailFallible`)와 정해지지 않은 거래에는 주지 않아요.
- **어떻게:** `built`를 적는 같은 쓰기에 `JournalEntry.result`를 적어요(`src/core/result.ts`). 못 담는 값이면 `{ lost: 자리와 종류 }`. `landed` 표시에도 남겨서 `acknowledge()`나 알린 누름까지 다시 열어도 줘요.
- **왜 결과 객체에 안 붙이나:** `SettleResult`는 오류(`PendingCallError.settled`)·사건·앱의 로그로 나가요. 그래서 guard 안의 약한 표(`WeakMap`)에 두고 물을 때만 사본을 줘요. 시작 길의 `Recovery.result`는 열거되지 않는 칸이에요: `JSON.stringify`한 줄에 안 들어가고, `bigint` 때문에 던지지도 않아요.
- **백업에는 실어요(열린 호출의 항목과 함께).** 파일은 같은 봉투로 암호화돼 있고 이미 비공개 상태를 담아요. 안 실으면 새 기기에서 끝난 요청의 값은 영영 없어요. 표시(이미 저장됐고 못 들은 호출)는 예전처럼 안 실으니 그 값도 안 실려요(한계).
- **런타임 검사:** `checkTransition`: `result`는 `reserved → built` 쓰기에서만 생기고 그 뒤 바뀌지도 없어지지도 않음.
- **검사:** unit `result.unit.ts` 8줄(값 종류, 다시 열기, 못 담는 값 8가지, 옛 항목, `open()`, 새는 곳), `start.unit.ts`·`start.backup.ts` "I55 …"; model: 결과마다 모델이 아는 그 호출의 값과 비교, 사건·오류·결과에 값의 표식이 있으면 위반; 올림 `upgrade.rc3.ts` 5; devnet `test/devnet/wider.ts` `result`; 변이 X314–X322.
- **남은 틈:** ① guard를 직접 쓰는 앱은 결과를 돌려주는 바로 그 몇 ms에 죽으면 값도 못 들어요(I50과 같음. 시작 길은 I206). ② 옛 판의 탭이 정리하면 값은 버려져요. ③ `resolve(…, 'store')`로 사람이 정한 호출의 값은 주지 않아요. ④ `holdUntold`를 끈 guard는 정리한 그 결과에서 한 번만 줘요.

### I56. 비공개 상태가 없는 호출은 다른 요청끼리 막지 않고, 끊긴 같은 요청은 모르고 두 번 보내지 않으며, 저장소에는 아무것도 쓰지 않아요 (새로, X2)

- **형식:** `privateStateId`가 없는 호출 `c`의 요청을 `q(c) = (scope, 계약, 회로, 인자의 지문)`이라 해요. ① `q(a) ≠ q(b)`면 `a`가 열려 있어도 `b`는 막히지 않아요(비교할 수 있는 인자와 `tag()`가 있는 일지에서). ② `q(a) = q(b)`면 한 자리라 I6·I35·I47·I49·I50이 그대로예요: 결과를 모르는 `a` 뒤의 `b`는 안 나가고, 들어갔는데 못 들은 `a` 뒤의 `b`는 (`holdUntold`면) 한 번 멈춰요. 듣고 나서 누른 것은 가요. ③ 비공개 상태 저장소의 읽기·쓰기는 0번. ④ 회로가 비공개 상태를 만들었으면 보내지 않아요(`PrivateStateIdMissingError`).
- **왜:** 전에는 `callTx`가 이런 호출을 거부해서, 두 번 보내기와 답 없는 지갑을 막을 길이 없었어요. 비공개 상태가 있는 호출이 한 줄로 서는 까닭은 앞 상태 위에 다음 상태를 짓기 때문이에요. 상태가 없으면 줄을 설 까닭도 없어요.
- **자리 이름:** `slotText`(`src/core/request.ts`)를 일지의 `tag()`에 넣은 값이에요. 인자의 맨 해시를 이름으로 쓰면 일지 비밀번호를 모르는 사람도 파일 이름에서 인자를 맞혀 볼 수 있어서, 비밀번호에서 뽑은 열쇠의 HMAC을 써요. 다시 열어도 같은 이름이라 찾을 수 있고, `list()`로도 찾아요.
- **비밀번호가 바뀐 일지:** 이름이 모두 달라져서 앞 요청을 못 찾아요. 그래서 읽을 수 없는 항목이 하나라도 있으면 보내지 않아요(`JournalUnreadableError`).
- **판정:** `SucceedEntirely`면 늘 `stored`(항목 지움, 저장 없음). 거절됐다던 앞 거래까지 둘 다 들어갔으면 고를 상태가 없으니 `conflict`로 넘기지 않고 두 번 들어갔을 수 있다고 알려요. `FailFallible`은 `undecidable`.
- **청소:** 안 들어간 것은 TTL + 여유 뒤에 지워요(I1). 들어간 것은 정리하며 지우고, 못 들은 표시만 알릴 때까지 남아요(기한 없음).
- **옛 판:** 앞뒤 해시가 같아서 0.1.0과 rc3은 "이미 저장됨"으로 보고 아무것도 쓰지 않아요. rc3은 두 번 들어간 것을 `conflict`라고 하고 항목을 남겨요(`upgrade.rc3.ts` 6, `upgrade.unit.ts`).
- **런타임 검사:** `checkTransition`: `privateStateId`는 바뀌지 않고, 이런 항목에 `nextPrivateState`가 생기지 않음. `checkDecision`: 저장하라는 판정이 없음.
- **검사:** unit `plain.unit.ts` 11절, `start.unit.ts` "I56 …"; prop 판정표; model P-plain(여러 요청·죽음·거절·답 없는 지갑, 체인 기록으로 따로 셈); devnet `test/devnet/wider.ts` `plain`(`test/logs/devnet-x2-plain.txt`); 변이 X323–X336, X338.
- **남은 틈:** ① 새로 만든 인자(I50과 같음). 다른 기기와 지운 저장소는 I200. ② 지갑의 코인이 모자라 나란히 누른 요청의 균형 맞추기가 실패하는 것은 막지 못해요(안 보낸 것으로 끝남). 코인이 겹친 두 거래 가운데 하나를 노드가 거절하는 것도 그 요청의 거절로 다뤄요. ③ 같은 요청은 자리 이름이 같다는 사실은 일지를 보는 사람에게 보여요.

### I60. 배포는 주소·서명 키·첫 비공개 상태·거래 번호·TTL·바이트가 지속 저장된 뒤에만 지갑에 넘겨요 (새로, 배포)

비공개 상태가 없는 계약은 I60–I65의 "첫 상태"가 없고(항목의 `privateStateId`는 `(no private state) <kind>`, `nextPrivateState`는 `{ v, signingKey }`), 나머지는 같아요. I54(그만두기)는 배포에도 그대로예요.

- **형식:** `submit(D) ⇒ 배포 기록에 (address, signingKey, state, txIds, ttl, tx) of D가 이미 있음 ∧ vault 쓰기가 방금 성공함`
- **까닭:** midnight-js 6.0.0은 배포를 체인에서 **본 뒤에야** 서명 키와 첫 상태를 저장해요. 그 사이에 죽으면 계약만 남아요(`test/devnet/deploy-cut.ts`, 3/3 재현).
- **지키는 곳:** `start/deploy.ts`(I3의 순서를 따로 둔 guard로), 넘기기 직전의 `last()`가 저장소에 한 번 써 봐요. 쓰지 못하면 `not-sent`예요.
- **검사:** `deploy.unit.ts`, `deploy.idb.ts`, `deploy.kill.ts`, 모형; 변이 D1–D9.

### I61. 들어간 배포의 서명 키와 첫 상태는 저장소에 있거나 배포 기록에 온전히 있고, 있던 것을 덮지 않아요 (새로, 배포)

- **형식:** `landed(D) ⇒ (vault ∋ state, key of D) ∨ (기록 ∋ 둘 다)`. 쓰기는 빈 자리에만, 첫 상태 다음에 서명 키예요. 다른 값이 있으면 `conflict`이고 양쪽 다 그대로 둬요.
- **까닭:** 키가 마지막이라, 키가 있으면 둘 다 있어요. 기록은 둘 다 저장된 뒤에만 지워요.
- **검사:** `deploy.unit.ts`, `deploy.backup.ts`, `deploy.kill.ts`(두 쓰기 사이 SIGKILL), devnet `stored`; 변이 D10–D16.

### I62. 체인에 보이기 전에는 저장소에 아무것도 넣지 않고, 안 들어간 배포는 아무것도 남기지 않아요 (새로, 배포)

- **형식:** `¬landed(D) ⇒ vault ∌ key(D), state(D)`. 버리면(`dropped`) 기록도 지워요. 버리는 조건은 I1이에요.
- **검사:** 모형(걸음마다), `deploy.unit.ts`, devnet `proving`·`gone`; 변이 D17·D18.

### I63. 결과를 못 들은 배포가 있으면 모르게 새 배포를 보내지 않아요 (새로, 배포)

- **형식:** 같은 계정·같은 `privateStateId`(없는 계약은 같은 `kind`)의 앞 배포가 열려 있으면 보내지 않음, 들어갔는데 못 들었으면 한 번 멈추고 주소를 말함, 거절됐으면 거절부터 `refusedSettleMs`까지 체인에 물은 뒤 보냄.
- **계약의 종류는 이 이름으로만 알아요.** 두 종류가 같은 `privateStateId`를 쓰면 서로 멈추고 상대의 주소를 받아요(문서로 막음). 지나간 앞 배포(`passed`)는 새 배포의 `submitting`이 적힌 뒤에만 적어요: 그만둔 배포는 아무것도 지나가지 않아요.
- **"거절됐다"는 처음 넘길 때의 거절만이에요.** 지갑이 받아 간 뒤 **다시 넘긴** 것을 거절했다면(`hand-over-refused`) 앞의 것이 아직 들어갈 수 있어서 지나가지 않아요. 모형 시험이 찾은 결함이에요: 처음 코드는 여기서 계약을 둘 만들 수 있었어요.
- **기록이 사라졌으면 체인에 물어요(2026-12-26에 고침):** 거절됐던 배포가 들어갔고 다른 탭이 그것을 알려 기록을 지웠으면, 그 사이 증명하던 누름은 "앞에 아무것도 없다"고 읽고 새 배포를 보냈어요. 이제 지나가려던 배포의 기록이 없으면 그 거래 번호로 체인에 묻고, 들어갔으면 보내지 않고 주소를 말해요.
- **남은 틈:** 다른 기기, 지운 저장소, 30초보다 늦게 들어간 거절된 배포(같은 배포를 또 누른 것이면 I73이 막아요), 표시를 지우고 화면에 보이기 전의 몇 ms([LIMITS](LIMITS.md) 31).
- **검사:** `deploy.unit.ts`(두 탭, 다른 계정, 거절), 모형, devnet의 짝수 회차(또 누름); 변이 D19–D30, D59, D60.

### I64. 백업은 배포를 담거나 못 담았다고 말하고, 복구한 배포도 같은 규칙으로 끝나요 (새로, 배포)

- **형식:** `makeBackup()` 뒤 열린 배포마다 `파일 ∋ 기록 ∨ backup-partial`. 복구는 열린 배포를 맨 먼저, 들어간 배포의 표시를 맨 나중에 써요([BACKUP-FORMAT](BACKUP-FORMAT.md) 5절).
- **까닭:** 표시를 먼저 쓰면, 그 뒤에 끊긴 복구가 없는 키를 "저장했다"고 말해요(모형 시험이 찾은 결함).
- **검사:** `deploy.backup.ts`, 모형, devnet `backup`; 변이 D31–D43.

### I65. 체인이 보여 준 계약만 배포됐다고 말하고, 비밀은 밖으로 나가지 않아요 (새로, 배포)

- **형식:** `결과.contractAddress ≠ ⊥ ∨ onChain ⇒ 체인이 그 계약을 보여 줌`. 서명 키와 비공개 상태는 결과·오류·문장·사건·진단·파일 이름에 없어요.
- 아직 열린 배포의 주소에 `join()`하면 그 배포부터 정리해요. 그러지 않으면 midnight-js가 없는 서명 키 자리에 새 키를 만들어 넣어요.
- **검사:** `deploy.unit.ts`(비밀이 새지 않음, 주소, `join`), `deploy.idb.ts`; 변이 D44–D51.

### I66. 끊긴 복구가 서명 키를 아직 못 가져온 계약에는 참여하지 않아요 (새로, 배포와 복구)

- **형식:** `복구가 끊김 ∧ 파일에 그 계약의 서명 키가 있음 ∧ 기기에 서명 키 없음 ⇒ join() = restore-unfinished`. 같은 파일을 다시 고르면 끝나요. `joinAsNew()`는 "파일 없이 그냥 간다"는 사람의 선택이라 막지 않아요.
- **까닭:** 복구는 비공개 상태를 먼저, 서명 키를 그다음에 써요. 그 사이에 꺼지면 상태만 있어서 `join()`이 됐고, 그때 midnight-js가 빈 서명 키 자리에 아무 키나 만들어 넣어요. 무작위 이력 시험이 CI에서 찾았어요(2026-12-24).
- **지키는 곳:** `start/backup.ts`의 `keyToCome()`, `start/index.ts`의 `join()`.
- **검사:** `deploy.prop.ts`(복구의 쓰기 하나하나 앞에서 꺼지는 고정 장면 13개와 무작위 이력); 변이 D58.

### I70. `once()`를 쓴 요청은 계약 하나에서 비밀과 이름마다 한 번만 들어가요 (새로, `once`)

- **형식:** `id = persistentHash("call-guard:once:v1", 계약 주소, 비밀, 이름)`. `id ∈ onceUsed ⇒ 회로가 멈춤`, 아니면 같은 거래가 `id`를 넣어요. 그래서 어느 기기에서 몇 번 눌러도 성공하는 거래는 하나예요.
- **까닭:** I50은 이 기기의 일지만 봐요. 다른 기기와 지운 저장소에서도 지키려면 모두가 함께 보는 곳, 곧 계약이 막아야 해요.
- **지키는 곳:** `compact/once.compact`. id는 회로 안에서 비밀로부터 만들어요. 남이 본 id를 자기 요청에 넣어 먼저 써 버릴 수 없어요. 원장에 드러나는 것은 해시뿐이라 비밀도 이름도 안 보이고, 한 사람의 두 요청을 서로 잇지도 못해요. JS 쪽 `onceId()`는 같은 값을 계산하고, 32바이트가 아닌 비밀과 모두 0인 비밀을 거부해요. 회로가 적은 id가 페이지가 말한 id와 다르면 보내지 않아요.
- **검사:** devnet `test/devnet/once.ts`(계약의 규칙은 여기서만 진짜로 돌아요), `once.unit.ts`; 변이 O1–O3.
- **남은 틈:** 앱이 `once()`를 부른 회로만이에요. 같은 이름은 **평생 한 번**이고, 원장은 요청마다 32바이트씩 늘고 줄지 않아요. 비밀을 아는 사람은 그 이름을 먼저 쓸 수 있어요.

### I71. 증명하기 전에 원장을 보고, 끝났다는 말은 원장이 보여 줄 때만 해요 (새로, `once`)

- **형식:** `id ∈ onceUsed(원장) ⇒ 짓기·증명·보내기 없음`. `advice.code = 'done-elsewhere' ⇒ 방금 읽은 원장 ∋ id ∧ 이 기기의 열린 거래가 넣은 것이 아님`. 이 기기의 것이면 I50의 말(`already-done`, `saved`)이 먼저예요.
- **까닭:** assert의 문장으로 알아보면, 다른 까닭으로 멈춘 회로를 "끝났다"고 읽을 수 있어요.
- **두 기기가 동시에 누르면** 노드가 둘째 거래를 문 앞에서 거절해요(devnet: `1010`, 첫 거래가 인덱서에 보이기 약 13초 전). 그래서 넘기기가 실패하면 30초(`refusedSettleMs`)까지 원장을 거듭 물어요. `done-elsewhere`라고 말한 거래가 아직 열려 있어도 그 뒤에 "기다리세요"나 "다시 해도 돼요"라고 하지 않아요(이 페이지에서).
- **지키는 곳:** `start/once.ts`의 `sdk()`(짓기 직전)와 `elsewhere()`(실패한 뒤).
- **검사:** `once.unit.ts`, devnet `both`·`wiped`·`plain`; 변이 O4–O10.
- **남은 틈:** 진 거래가 블록에 들지 않았으면 그 기록은 I1대로 유효 시간 + 2분까지 남아요. 그동안 같은 비공개 상태의 다른 요청은 `previous-call-open`이에요. 진 기기를 새로 고친 뒤 같은 요청을 또 누르면 guard가 그 거래를 한 번 더 넘겨 보고(계약이 거절해요) 나서야 `done-elsewhere`라고 해서 1분 넘게 걸릴 수 있어요.

### I72. 읽을 수 없는 원장은 끝났다는 뜻도, 막을 까닭도 아니에요 (새로, `once`)

- **형식:** `원장 읽기 실패 ⇒ done-elsewhere 아님 ∧ 이 조건 때문에 막지 않음`.
- **까닭:** 막아도 더 안전해지지 않아요. 둘째는 계약이 거절해요(I70). 앱이 잘못 준 것(비밀의 크기, 다른 `ledger` 함수, 던지는 함수)은 다르게 다뤄요: 보내지 않고 `app-bug`예요.
- **비밀:** 결과·오류·문장에 없어요. 앱 함수가 던진 오류는 종류 이름만 옮겨요. 인덱서에는 계약 주소로 상태를 통째로 물어서, 어느 id를 찾는지 알 수 없어요.
- **검사:** `once.unit.ts`; 변이 O11–O13.

### I73. 지갑이 거절한 배포를 같은 기기에서 또 누르면 같은 계약을 이어 가요 (새로, 배포)

- **형식:** 거절된 배포 D와 새로 누른 것의 첫 비공개 상태·코드·첫 원장이 같고, 다른 서명 키를 달라고 하지 않았으면 `새 거래 ∋ ContractDeploy(D)`. 주소·서명 키·첫 상태도 D의 것이에요. 기록은 하나이고 두 거래의 번호를 다 적어요.
- **까닭:** 거절됐다던 거래가 30초보다 늦게 들어가면 새 배포와 함께 계약이 둘이 됐어요(I63의 틈). 원장은 한 주소를 한 번만 만들어요. devnet에서 같은 `ContractDeploy`를 실은 둘째 거래는 받아들여지되 `PARTIAL_SUCCESS`(배포 부분 실패)였고 계약은 하나였어요.
- **앞 기록은 새 거래가 `submitting`으로 적힐 때까지 그대로예요.** 그때 한 번의 쓰기로 바뀌어요. 그 전에 끊기거나 그만두면 거절된 배포가 그대로 남아요. 새 거래의 유효 시간이 앞 거래보다 이르면 보내지 않아요: 기록을 버리는 때가 둘 다의 기한 뒤여야 하니까요.
- **지키는 곳:** `start/again.ts`, `start/deploy.ts`의 `sameAgain`.
- **검사:** `again.unit.ts`(모든 쓰기 앞에서 끊기 30번), devnet `test/devnet/deploy-same.ts`; 변이 O14–O21.
- **남은 틈:** 다른 기기와 지운 저장소. 첫 비공개 상태·인자·코드·키가 달라졌거나, 생성자가 누를 때마다 다른 값을 쓰거나 코인을 만들면 예전처럼 새 계약이에요. 둘 다 들어가면 진 거래의 수수료도 나가요.

### I80. 저장소가 받은 값은 엄격 내구성으로 둘째 자리에 먼저 적혀요 (새로, 사본)

- **형식:** `write(k, v)`가 받아들여졌으면, 그 전에 `copy(k) = (v, 자리)`가 `durability: 'strict'`로 끝났거나 `copy-failed`를 알렸어요. 거부된 쓰기는 사본을 남기지 않아요.
- **까닭:** 공식 Level 저장소는 IndexedDB에 엄격 내구성을 달라고 하지 않고, 달라고 할 길도 없어요. 호출의 일지 항목은 저장 직후 지워지므로, 바로 뒤에 전원이 끊기면 착지한 상태가 일지와 저장소 양쪽에서 사라졌어요. 전원 끊김 시험에서 사본이 없으면 "저장됐다"고 들은 상태를 4번 중 4번 잃었어요.
- **지키는 곳:** `vault/vault.ts`의 `writeSettled`, `start/copies.ts`(IndexedDB `<name>-call-guard-copies`, 일지와 같은 비밀번호로 봉인).
- **검사:** `copies.unit.ts`(속성), `powercut.ts`(실제 Chromium, 루프 장치 위의 프로필).
- **남은 틈:** 사본을 못 쓰면 쓰기는 그대로 가고 예전만큼만 안전해요. 그때는 다시 쓰고 사람에게 말해요(I208). `Map`·`Date`처럼 범위 밖 값은 앱이 쓸 때 거절해요(V-I20). 앱이 `cg.providers`로 직접 보낸 요청의 결과면 저장하고, 그 값은 사본이 없어요. 디스크가 "썼다"고 거짓으로 답하는 경우는 못 막아요.

### I81. 저장소가 제 사본보다 뒤로 갔거나 흔적 없이 비었으면 사본이 돌아와요 (새로, 사본)

- **형식:** 페이지마다 키의 첫 접근에서 `store(k) < copy(k)`(같은 계보에서 세대가 앞섬)이거나 `store(k)`가 자취 없이 없으면 `store(k) := copy(k)`. 비교는 계보와 세대로만 하고 해시로는 하지 않아요(A → B → A). 다른 망의 사본은 쓰지 않고, 망을 아직 모르면 다음 접근에 다시 봐요.
- **지키는 곳:** `vault/vault.ts`의 `settle`, `behind`. 사건 `rolled-back`.
- **검사:** `copies.unit.ts`, `powercut.ts`.

### I82. 사본 없이 일부러 쓴 값은 더 새것이고, 사본으로 덮지 않아요 (새로, 사본)

- **형식:** 저장소의 값이 사본의 역사에 있는 앞 점이 아니면 저장소가 이겨요. 진 사본은 `keptState`로 남아요. 망을 모르는 동안 첫 값을 새로 만들면 아직 판정하지 못한 사본도 그렇게 남아요.
- **까닭:** 옛 판의 탭과 공식 가져오기는 사본을 모르고 써요.
- **검사:** `copies.unit.ts`(속성의 "옛 판" 걸음, "offline").
- **남은 틈:** 그렇게 남은 사본은 앱이 다음에 쓸 때까지만 있어요. 시작 길에서는 이 경우가 생기지 않아요: `joinAsNew()`는 인덱서가 답해야 첫 값을 만들어요.

### I83. 앱은 자기가 읽지 않은 저장된 상태를 덮어쓸 수 없어요 (새로, 앱 보기)

- **형식:** 앱 보기의 `set(k, v)`: `store(k) ≠ ∅ ∧ store(k) ≠ 이 보기가 마지막으로 읽거나 쓴 값 ∧ store(k) ≠ v ⇒ VaultUnreadOverwriteError`, 바뀐 것 없음. 읽은 값은 해시와 함께 계보와 세대로 알아봐요: A → B → A로 돌아온 값도 다시 읽어야 써요.
- **까닭:** 심사 장면 H13. 끊긴 호출의 결과를 정리해 저장한 뒤에 앱이 새로 만든 첫 값을 `set()`으로 써서 10/10 잃었어요. `join()`이 읽은 것은 앱이 읽은 것이 아니에요.
- **지키는 곳:** `vault/vault.ts`의 `forApp`. 시작 길의 `cg.vault`와 `cg.providers`가 이 보기예요. guard는 원래 vault를 써요.
- **검사:** `vault.h13.ts`, `copies.unit.ts`.
- **남은 틈:** 앱이 읽고도 틀린 값을 쓰는 것은 막지 못해요(I84로 되돌려요). 한 페이지의 두 코드가 저마다 읽고 쓰면, 나중에 읽은 쪽 때문에 먼저 읽은 쪽의 쓰기도 지나가요: 어느 값에서 나온 새 값인지는 알 수 없어요. `update()`는 그 사이를 잠가요. `createVault()`를 직접 쓰는 앱은 `forApp()`을 불러야 해요.

### I84. 앱이 바꾼 값의 바로 앞 값은 남아 있고, 되돌리기는 마지막 변경에만 돼요 (새로, 앱 보기)

- **형식:** 앱 보기의 쓰기·지우기 뒤 `kept(k)` = 바로 앞 값. `putBack(k)`는 `store(k)`가 `kept(k)`의 바로 다음 세대일 때만 둘을 맞바꾸고, 아니면 `false`예요. 거부된 쓰기는 `kept`를 바꾸지 않아요. 열린 요청이 있으면 `cg.undoChange()`는 `false`예요.
- **까닭:** 변경 뒤에 호출이 착지했으면 그 결과가 원장과 맞는 상태예요. 그 앞 값으로 돌리면 우리 손으로 어긋나게 만들어요.
- **검사:** `copies.unit.ts`, `vault.h13.ts`.
- **남은 틈:** 한 번 앞까지만이에요. 범위 밖 값은 남기지 못해요. 되돌리기를 확인한 직후 다른 탭의 호출이 시작되면 그 호출은 `conflict`로 끝나요.

### I90. 켠 자동 백업 파일이 저장된 것보다 뒤지면 다시 쓰거나 말해요 (새로, 자동 백업)

- **형식:** 자동 백업이 켜져 있으면, 저장된 상태·서명 키나 나가 있는 요청이 파일에 없을 때 `다시 쓰기 성공 ∨ onBackup ≠ null`. 파일은 지금 든 것보다 적게 담은 것으로 바뀌지 않아요. 손으로 만든 다른 파일은 이 판단에 들어가지 않아요. 10초 안에 답하지 않는 파일은 뒤진 것으로 말해요. 뒤졌는지는 해시와 세대로 봐요: 값이 A → B → A로 돌아오면 해시는 같아도 다른 상태예요. 못 쓴 파일은 10초 뒤부터 간격을 늘려 가며(최대 5분) 다시 써 봐요.
- **지키는 곳:** `start/backup.ts`의 `look`, `writeAuto`, `holdsCalls`.
- **검사:** `autofile.unit.ts`, `autofile.browser.ts`.
- **남은 틈:** 사람이 켜지 않으면 없어요. 읽을 수 없는 항목이 있으면 그것이 정해질 때까지 파일을 바꾸지 않고 말해요.

### I91. 지갑에 넘기기 전에 그 요청이 자동 백업 파일에 들어가요. 정해진 시간만 기다려요 (새로, 자동 백업)

- **형식:** `submitting`이 적힌 뒤 `submitTx` 전에 파일을 써요. 1.5초까지만 기다리고 그래도 보내요. 파일의 실패는 호출을 실패시키지 않아요. 아직 아무것도 넘기지 않은 다른 요청의 상태는 저장된 그대로 들어가요(그 요청도 넘기기 전에 다시 써요).
- **까닭:** 넘긴 직후 기기를 잃으면 새 기기가 그 요청을 모르고 앞 상태에 머물러요.
- **지키는 곳:** `start/index.ts`의 `midnightProvider`, `start/backup.ts`의 `beforeHandOver`. 배포도 같은 길이에요.
- **검사:** `autofile.unit.ts`(넘기는 순간의 파일로 다른 기기에서 착지까지 이어 감; 두 요청이 겹칠 때; 느린 파일).

### I92. 이 기기가 마지막으로 쓰지 않은 파일은 덮어쓰지 않아요 (새로, 자동 백업)

- **형식:** 쓰기 전에 파일의 SHA-256이 이 기기가 마지막에 썼거나 쓰려던 값과 다르고 비어 있지도 않으면 쓰지 않아요(`auto-backup-other`). 선택은 망과 지갑 계정마다 따로예요. 끈 뒤에 끝난 쓰기가 다시 켜지 않아요.
- **까닭:** 동기화되는 폴더의 파일 하나를 두 기기가 쓰면 서로의 백업을 지워요.
- **검사:** `autofile.unit.ts`, `autofile.browser.ts`.
- **남은 틈:** 확인과 쓰기 사이에 동기화가 끼어들 수 있어요. 파일 고르는 창에서 다른 기기의 파일을 고르고 "바꾸기"를 누르면 브라우저가 먼저 비워서 우리는 못 봐요.

### I93. 파일 권한은 사람이 누를 때만 물어요 (새로, 자동 백업)

- **형식:** `requestPermission`과 파일 창은 `keepBackup()` 안에서만 불러요. 권한이 없으면 아무것도 쓰지 않고, 호출도 기다리지 않고, `auto-backup-paused`라고 말해요.
- **검사:** `autofile.unit.ts`(가짜 권한). **실제 파일 창과 허락 창은 시험하지 않았어요.**

### I100. 새 관리 서명 키는 교체 거래를 넘기기 전에 저장돼 있어요 (새로, 키 교체)

- **형식:** `submitTx(replaceAuthority(newKey))` 전에 `vault[(계약, "(next signing key) " + H(newKey))] = { newKey, counter, ttl, txIds }`. 못 적으면 보내지 않아요.
- **까닭:** midnight-js 6.0.0은 착지를 본 뒤에야 저장해요. 그 사이 끊기면 계약의 키를 가진 사람이 없어요(devnet에서 재현, `test/logs/devnet-authority.txt`의 `plain`).
- **지키는 곳:** `start/authority.ts`의 `replace`. 비공개 상태로 두니 I51(백업), I80(사본), I90(자동 백업)이 그대로 걸려요.
- **검사:** `authority.unit.ts`(쓰기마다 끊기, 백업으로 옮기기), `devnet/authority.ts`.

### I101. 저장된 관리 서명 키는 체인이 새 키를 보여 줄 때만 바뀌어요 (새로, 키 교체)

- **형식:** `setSigningKey(계약, k)`는 `k ∈ 체인의 committee`일 때만. midnight-js가 스스로 쓰려는 것은 막아요.
- **지키는 곳:** `start/authority.ts`의 `settle`, `privateStateProvider` 대리.
- **검사:** `authority.unit.ts`.

### I102. 가던 새 키는 자리를 잡았거나 그 거래가 다시는 들어갈 수 없을 때만 지워요 (새로, 키 교체)

- **형식:** 지우기 ⇒ `새 키가 자리를 잡음 ∨ 체인의 counter > 적은 counter ∨ (체인 시각 > ttl + 여유 ∧ 그 뒤에 읽은 계약이 아직 옛 counter)`. 체인 시각을 먼저, 계약을 나중에 읽어요. 거래가 보이는데 계약이 아직이면 기다려요.
- **지키는 곳:** `start/authority.ts`의 `settle`.
- **검사:** `authority.unit.ts`(늦게 들어감, 인덱서가 뒤짐, 무작위 이력).

### I103. 체인이 받지 않는 키로는 교체를 보내지 않고, "바뀌었다"는 체인만 말해요 (새로, 키 교체)

- **형식:** 저장된 키가 `committee`에 없으면 `authority-elsewhere`, 보낸 것 0. 가던 것이 있을 때 다시 누르면 같은 새 키. `ok: true ⇒ 체인이 새 키를 보여 줌 ∧ 이 기기에 저장됨`.
- **지키는 곳:** `start/authority.ts`의 `replace`. 한 계약의 교체는 탭을 통틀어 한 번에 하나(`…:press` 잠금)예요.
- **검사:** `authority.unit.ts`, `devnet/authority.ts`(지갑이 넘긴 뒤 거절이라 답해도 한 번).

### I110. 노드가 거절한 호출은 지우지 않고, 다시 보내지 않고, 다음 요청을 막지 않아요 (새로, 노드 거절)

- **형식:** `submitTx`가 노드의 거절로 끝나고(아래) 체인에 없으면 `refused ∧ refusedBy = 'node'`를 적고 `CallNotStoredError(pending, node-refused)`. 호출이 끝난 뒤 온 거절(다시 보낸 것 포함)은 `noResend ∧ refusedBy = 'node'`. 어느 쪽이든 같은 바이트는 다시 나가지 않고, 다음 누름(같은 요청도)은 I35의 길로 가요: 거절부터 30초가 지날 때까지 체인에 묻고, 안 보이면 새 거래로 보내요. 스스로 보내는 것은 없어요.
- **무엇이 거절인가:** 노드 풀이 받지 않았다는 RPC 번호(1010 등, 지갑 SDK의 `classifySubmissionFailure`와 같은 목록)와 풀에서 무효로 떨어진 것. 지갑 SDK는 이 번호를 겉 오류에 싣지 않아서(effect의 `FiberFailure`) 안쪽까지 읽어요. **`Custom error: 244`(이미 블록에 있는 거래의 사본)는 거절로 보지 않아요:** 들어간 거래라 예전처럼 기다려요. 1012·1013과 끊긴 연결도 아니에요.
- **까닭:** 전에는 노드가 거절하면 유효 시간 + 여유(약 12분)까지 같은 비공개 상태의 모든 요청이 막혔어요. 지갑이 거절하면 30초인데요.
- **두 번 들어가지 않는 근거:** devnet에서 들어간 거래의 사본을 1초마다 다시 냈더니 늘 `244`(또는 1012·1013)였어요. 자기가 들어가면서 그 사본이 낡아지는 회로에서도요(`test/logs/devnet-node-refused.txt`). 그래도 항목은 남기고, 늦게 보이면 `refused-landed`나 `double-landing`으로 말해요.
- **지키는 곳:** `src/guard.ts`의 `turnedAway`, `refusedCall`, `lateAnswer`, `resend`, `takeSlot`; `core/invariants.ts`.
- **검사:** `noderefused.unit.ts`, `invariants.prop.ts`, `devnet/node-refused.ts`.
- **남은 틈:** 번호를 넘기지 않는 지갑(Lace가 넘기는지는 확인하지 못했어요)이면 예전처럼 기다려요.

### I120. 지갑이 잡아 둔 코인을 풀라는 말은, 아무도 더는 보낼 수 없는 거래에만 해요 (새로, 안 보낸 거래)

- **형식:** `releaseUnsent(tx)` ⟹ `tx`는 이 호출의 `walletProvider.balanceTx`가 돌려준 바로 그것 ∧ 이 호출은 아무것도 넘기지 않았음 ∧ 일지에 이 호출의 항목이 없음. 거래마다 많아야 한 번이에요.
- **까닭:** 지갑은 잔액을 맞출 때 코인과 DUST를 잡아 둬요. 그 뒤에 `cancel()`하거나 call-guard가 멈추면 아무도 지갑에 말해 주지 않아서, 안 보낸 거래가 코인을 몇 시간씩 묶었어요(midnight-wallet#705, #923).
- **항목까지 보는 까닭:** 보낼 바이트는 넘기기 전에 일지에 먼저 적혀요(I47). 항목이 남아 있으면 `reconcile()`이나 다음 누름이 보낼 수 있어요. 그런 거래의 코인을 풀면 지갑이 같은 코인을 다른 거래에 써요. 그래서 항목을 못 지웠거나 읽지 못하면 풀지 않아요(지갑이 스스로 풀 때까지 묶여 있어요).
- **넘긴 뒤에는:** 지갑이나 노드가 뭐라고 답했든 풀지 않아요. 노드가 거절하면 지갑 SDK가 스스로 풀어요.
- **지키는 곳:** `src/guard.ts`의 `booked`(배포도 같은 길), `start/authority.ts`; `core/invariants.ts`의 `checkRelease`.
- **검사:** `release.unit.ts`.
- **남은 틈:** 앱이 지갑을 직접 가진 때만이에요. DApp 커넥터 지갑(Lace)에는 이런 호출이 없어요. 잔액을 맞춘 뒤 넘기기 전에 앱이 꺼지면 그 거래를 아는 곳이 없어서 못 풀어요.

### I130. 한 거래로 묶은 호출은 준 순서대로 전부 반영되거나 하나도 반영되지 않아요 (새로, 묶음)

- **형식:** 묶음은 일지 항목 하나, 후보 상태 하나(마지막 호출의 것), 넘기기 한 번이에요. 증명에 넘기는 거래에서 `segment(호출 1) < segment(호출 2) < …` ∧ 어느 호출에도 fallible 부분이 없음. 하나라도 안 되면 아무것도 보내지 않아요(`BatchError`).
- **까닭(순서):** 체인은 segment 번호 순서로 적용하는데, midnight-js 6.0.0은 호출마다 번호를 무작위로 뽑아요(midnight-js#1772). 순서가 바뀌면 노드가 거절하거나, 저장할 상태와 다른 순서로 들어가요. devnet에서 고치기 전 묶음 6번 중 3번이 `104`로 거절됐어요.
- **까닭(전부):** fallible 부분은 호출마다 따로 실패해요. 그러면 마지막 호출의 상태가 체인과 맞지 않아요.
- **같은 요청:** 회로와 인자의 목록이 순서까지 같을 때예요(I50).
- **지키는 곳:** `src/batch.ts`, `src/guard.ts`의 `batch`, `start/index.ts`의 `batch`.
- **검사:** `batch.unit.ts`, `devnet/batch.ts`, 고장 시험 `more.mutants.ts`(I100–I130).
- **남은 틈:** `withContractScopedTransaction`을 직접 부르는 것은 막지 못해요. `wrap()`이 준 `callTx`에 그 맥락을 넘기면 거절해요.

### I140. 되찾을 것이 없거나 빠진 백업 파일은, 빠진 것을 말하지 않고는 만들지 않아요 (새로, 인수 검증)

- **형식:** `exportBackup()`이 파일을 돌려줌 ⇒ `담은 키 ≥ 1 ∧ skipped = ∅`, 또는 앱이 `partial: true`를 줌. vault가 `levelFactory`로 열렸으면 저장소에 있는 상태는 모두 색인에 있음(V-I19).
- **까닭:** vault를 나중에 붙인 Node 앱에서, 전부터 있던 상태를 vault가 몰라 빈 파일이 나왔어요. 오류도 없었고, 복구도 "다 됐다"고 했어요.
- **검사:** `accept.unit.ts`, `portable.export.ts`.
- **남은 틈:** 브라우저의 기본 저장소는 훑지 않아요. 시작 길은 자기가 만든 저장소만 쓰니 해당이 없어요.

### I141. 끊긴 요청의 소식은 누른 순서로 오고, 어느 누름인지 말해요 (새로, 인수 검증, 시작 길)

- **형식:** `cg.recovered`, `recover()`, `onChange` 안의 줄은 `pressedAt`이 작은 것부터. 요청의 소식 문장은 누른 시각을 담음. 알린 소식(`acknowledge()` 또는 그 누름)은 다시 오지 않음.
- **까닭:** 옛 성공 소식이 새 실패 소식보다 뒤에 와서, 화면에 남은 마지막 문장이 "반영됐어요"였어요.
- **함께:** 다른 탭의 요청을 기다리라고 한 누름은, 그 요청이 끝나면 `previous-done`을 받아요.
- **검사:** `accept.unit.ts`, `start.unit.ts`.
- **남은 틈:** 시각은 기기 시계예요. 순서와 문장에만 쓰고 판정에는 안 써요.

### I142. 회로가 막은 요청은 다시 보내라고 하지 않아요 (새로, 인수 검증, 시작 길)

- **형식:** 오류의 까닭에 `failed assert`가 있음 ⇒ `code = contract-refused ∧ sendAgain = false`, 보낸 것 0.
- **검사:** `accept.unit.ts`, `once.unit.ts`.
- **남은 틈:** 글로 알아봐요(compact-runtime의 `failed assert:`). 다른 사람이 상태를 바꾸면 나중에는 될 수도 있어요. 버튼은 막지 않아요.

### I143. 잘못 누른 "처음 참여"는, 그 뒤 아무 일도 안 했을 때만 백업으로 되돌아와요 (새로, 인수 검증, 시작 길)

- **형식:** 복구가 갈라진 상태를 파일의 것으로 바꿈 ⇒ 기기의 값이 `joinAsNew()`가 쓴 바로 그 값(세대 1, 같은 해시) ∧ 열린 요청 없음. 바꾼 값은 `record('fresh')`에 남음.
- **검사:** `start.backup.ts` I53.
- **남은 틈:** 처음 참여한 뒤 거절된 요청이 아직 정해지지 않았으면 그것이 끝날 때까지 기다려야 해요.

### I144. 백업에 실려 간 열린 요청은 새 기기에서도 그 요청이에요 (새로, 인수 재확인)

- **형식:** 파일의 항목 `e`를 `open()`으로 옮긴 `e'`에서 `e'.req = e.req ∧ e'.createdAt = e.createdAt`. 그래서 착지 뒤 `sameRequest(e', q) = true`인 `q`만 멈춤. `e.req`가 없으면(옛 파일) 같은 회로를 한 번 멈추고, 같은 요청이라고 말하지 않음.
- **빠진 것:** `skipped`의 까닭은 `busy`·`no-scope`·`unreadable`·`outside-range`. 풀 수 없는 값 하나는 저만 빠짐. `partial: true`로 만든 파일은 빠진 개수 `missing`을 싣고, 복구 보고가 그것을 말함.
- **까닭:** 지문을 빼니 5를 보내다 옮긴 기기에서 1을 눌러도 "이미 됐어요"였어요. 누른 시각은 복구한 시각으로 나왔어요.
- **대가:** 백업의 비밀번호를 아는 사람은 짐작한 인자를 맞춰 볼 수 있어요. 그 사람은 같은 파일에서 비공개 상태와 새 상태도 읽어요.
- **함께(시작 길):** 복구가 끝나 돌아오기 전에 실려 온 요청을 `onChange`가 "확인 중"으로 말해요. 그래서 보내기 버튼이 꺼져 있어요.
- **검사:** `accept.unit.ts` I144 셋, `portable.export.ts` I50; 변이 T11–T16, X49.

### I145. "안 들어갔어요"는 확인하거나 다음 요청이 들어갈 때까지 다시 말해요 (새로, 인수 재확인, 시작 길)

- **형식:** `reconcile()`이 요청 `e`를 `dropped`(`did-not-land`)로 끝냄 ⇒ `acknowledge()`, 또는 같은 비공개 상태의 다음 요청이 `ok`일 때까지 `recovered`·`recover()`에 `e`가 있음. 기기 저장소의 `record('news')`에 최근 20개까지, 요청의 이름과 시각만 적음(인자·상태·키 없음).
- **까닭:** 안 들어간 요청은 일지에서 지워져 한 번만 말했는데, 앞의 성공 소식은 확인할 때까지 와서 두 번째로 열면 그것이 마지막 문장이었어요.
- **함께:** 시각은 초까지 말해요. 다시 배포하는 동안에는 앞 배포가 거절됐다는 문장이 `onChange`로 다시 오지 않아요.
- **검사:** `accept.unit.ts` I141·I145, `deploy.unit.ts` 3절; 변이 T17–T20.
- **남은 틈:** 일지에서 지운 뒤 소식을 적기 전에 죽으면 한 번도 말하지 못할 수 있어요. 그 요청은 들어가지 않았으니 다시 눌러도 두 번 되지 않아요.

### I146. 복구가 정한 요청의 결과는 그 화면에서 말해요 (새로, 인수 재확인, 시작 길)

- **형식:** `restoreBackup()` 안의 `reconcile()`이 실려 온 요청 `e`를 어떤 결과로 정하거나 못 정함 ⇒ `restoreBackup()`이 돌아오기 전에 `e`의 줄이 `onChange`로 옴. `did-not-land`면 I145로도 남음.
- **까닭:** 기한이 지난 뒤 복구하면 그 `reconcile()`이 항목을 지워, "안 들어갔어요"가 끝내 오지 않았어요. 이미 들어간 요청은 다시 열어야 말했어요.
- **검사:** `accept.unit.ts` I146; 변이 T14, T21.

---

### I150. 체인이 통째로 실패했다고 적은 호출은 스스로 놓아줘요 (새로, T3 rc3 미통과)

- **형식:** `noEffect(e, found) ⇔ found.status = FailFallible ∧ e.fallibleIn ≠ ∅ ∧ ∀ s ∈ e.fallibleIn: 답에 s가 꼭 하나 있고 success = false`. `noEffect ∧ 같은 원장 시대 ⇒ dropped·delete·no-effect`. `FailFallible ∧ ¬noEffect ⇒ undecidable·none`. `e.fallibleIn`은 거래 안의 모든 호출이 보장 부분 없이 실패할 수 있는 부분만 가질 때만 적어요(`fallibleOnly`).
- **왜:** 두 사람이 같은 상태에서 동시에 누르면 늦은 거래가 `PARTIAL_SUCCESS`로 들어가요(실제 devnet). 체크포인트가 없고 무거운 회로는 효과 전부가 한 구간에 있고, 원장은 그 구간을 통째로 되돌려요. 체인에 남은 것이 없는데도 rc3는 사람이 정할 때까지 그 기기의 다음 요청을 막았어요.
- **지키는 곳:** `src/core/nullifiers.ts` `fallibleOnly`, `src/core/decide.ts` `noEffect`·`landedShown`, 실행 중 검사 `src/core/invariants.ts`(지우기의 근거를 따로 다시 계산).
- **검사:** `empty.unit.ts`, model(`fate: 'empty'`), 실제 devnet `test/devnet/partly.ts`(통째 실패·일부 남음 둘 다); 변이 X340–X343.
- **남은 틈:** 체크포인트가 있는 회로는 앞부분이 정말 체인에 남아요. 그 지점의 비공개 상태를 SDK가 주지 않아서 무엇을 저장할지 알 수 없고, 사람 몫으로 남아요. 구간을 말하지 않는 인덱서와 옛 판이 쓴 항목도 같아요.

### I151. 지갑이 거절한 호출은 표시와 함께 백업에 실려요 (새로, T3 rc3 미통과)

- **형식:** 백업에 키 `k`의 상태가 있음 ⇒ 그때 `k`의 열린 항목과 옆 항목(`k.r.<id>`)이 **모두** `refused`·`refusedBy`·`slot`·`passedBy`·`passedRefused`까지 같이 있음. 하나라도 못 실으면 `k`는 `skipped`. 가져온 뒤 그 기기의 일지에 같은 항목·같은 표시. 옆 항목을 자리의 항목보다 먼저 써요. 파일이 모르는 옆 항목이 있는 기기의 `k`는 `busy`. `open({ aside })`는 자리가 비었거나 표시뿐이거나 이 호출을 지나간 호출일 때만 옆에 써요.
- **왜:** 거절됐다던 호출도 나중에 들어갈 수 있어서(I35 S8) 표시 없이 옮기면 새 기기에서 두 번 착지가 조용히 지나가요. 그래서 rc3는 아예 안 실었는데, 거절된 직후 기기를 잃으면 가져올 파일이 없었어요.
- **지키는 곳:** `portable/export.ts`(`besideNow`를 앞뒤로 두 번), `portable/format.ts` `entryFault`, `portable/inner.ts` `asides`, `portable/import.ts` `allCarried`·`carry`, `src/guard.ts` `open()`.
- **검사:** `portable.realvault.ts` I151, `portable.verdicts.ts` 조작된 표시, `start.backup.ts` 6절, `accept.unit.ts` V-I19; 변이 X46, X57–X62.
- **남은 틈:** 거절된 거래의 바이트는 안 실려요. 새 기기에서 같은 요청을 다시 누르면 새 거래가 나가고, 앞의 것까지 들어가면 `double-landing`이나 `conflict`로 사람에게 말해요. 0.1.1-rc3까지의 판은 이 표시가 든 파일을 읽지 못해요(거부).

### I152. 실려 온 호출의 바이트는 같은 요청을 다시 누를 때만 나가요 (새로, T3 rc4 뒤)

- **형식:** `open({ phase: 'submitted', id, tx })`로 적은 항목은 바이트를 `tx`가 아니라 `carriedTx`에 가짐. `carriedTx ≠ ⊥ ∧ 다시 보냄 ⇒ holdUntold ∧ 누름 y ∧ sameRequest(e, y) ∧ bytes = e.carriedTx`. `reconcile()`·`watch()`·다른 요청은 보내지 않음. `carriedTx`는 `resent`를 올리는 그 쓰기에서만 `tx`로 옮겨지고, 둘이 함께 있지 않음. 거절된 호출의 바이트는 받지 않음(I151 그대로).
- **결과:** 안 보이는 동안 `pending`, `reason: 'carried-unsent'`. 시작 길은 `checking`과 `sendAgain: true`로 "같은 요청을 다시 눌러 주세요"를 말해요. 다른 요청은 `previous-call-open`이고 안 보내요.
- **왜:** 보내는 도중 기기를 바꾸면 새 기기에는 거래 번호만 있어서, 그 거래가 체인에 안 닿았으면 유효 시간이 끝날 때까지(약 14분) 아무것도 못 했어요. 바이트는 파일에 이미 있었는데 가져오면서 버렸어요. 같은 바이트는 두 번 들어갈 수 없어요(재사용 막기).
- **왜 스스로는 안 보내나:** 옛 기기에서 백업 뒤에 그 요청을 거절하고 새로 했을 수 있어요. 새 기기는 그것을 몰라요. 그래서 사람이 그 요청을 다시 원할 때만 보내요.
- **왜 따로 적나:** 0.1.1-rc4까지의 판은 `tx`가 있는 항목을 스스로 다시 보내요. 같은 저장소를 옛 판과 섞어 써도 저절로 나가지 않게, 옛 판이 모르는 칸에 적어요(옛 판은 전처럼 유효 시간 끝까지 기다림).
- **왜 `holdUntold`가 켜져 있을 때만:** 꺼져 있으면 앞 거래가 들어간 뒤 같은 누름이 새 거래까지 보내서, 한 번 눌러 두 번이 돼요. 꺼진 guard에서는 전처럼 기다려요.
- **지키는 곳:** `src/guard.ts` `canCarryOn`·`open()`·`resend()`·`reasonNow`, `src/core/invariants.ts` `checkResend`·`checkTransition`, `portable/import.ts` `carry`, `start/advice.ts`.
- **검사:** `pressed.unit.ts` I152, `portable.realvault.ts` I152, `start.backup.ts` 4절, `flow.table.ts`, `invariants.prop.ts`의 `carry`·`carryThen` 단계; 변이 X219–X223, X63. (위의 "따로 적기"와 `holdUntold` 조건은 Fable 검토가 재현해 찾았어요.)
- **남은 틈:** 백업 뒤에 옛 기기에서 그 요청을 거절하고 **새로 보낸 것이 들어갔는데**, 새 기기에서 같은 요청을 또 누르면 두 번이 돼요. 새 기기에서 같은 일을 다시 하는 것과 같은 틈이고([LIMITS](LIMITS.md) 24·33), 계약의 `once()`가 막아요. 이어서 보내는 거래는 이미 서명된 것이라 지갑이 다시 묻지 않을 수 있어요. 다른 요청을 원하는 사람은 전처럼 유효 시간 끝까지 기다려요.

### I160. 계정마다 열쇠를 한 번만 만들어요 (새로, 0.2.0)

- **형식:** 복구 코드 `c`의 열쇠 `K = PBKDF2(c, salt)`는 기기마다 한 번 만들어 `{ id, salt, key }`로 둠. `key.extractable = false`. 그 계정의 봉투와 안의 공식 내보내기는 모두 이 `salt`와 `K`를 씀(봉인마다 `iv`는 새로).
- **왜:** 60만 번 도는 계산을 백업 하나에 11번, 요청마다 10번 했어요(약 1초). 이제 요청에는 0번이에요. 돌리는 횟수와 형식은 그대로라 rc5도 이 파일을 열어요.
- **지키는 곳:** `start/backup.ts` `sealKey`, `portable/official.ts` `newBackupKey`·`keyring`. **검사:** `backup-first.unit.ts` I160, `upgrade.rc3.ts`, `backup-first.browser.ts`(실제 횟수), `backup-steps.ts`(단계마다 시간); 변이 F1·F29.
- **남은 틈:** 한 계정의 파일들은 `salt`가 같아서 같은 사람 것임을 알아볼 수 있어요.

### I161. 준비되기 전에는 새 요청을 보내지 않아요 (새로, 0.2.0)

- **형식:** `backup = 'first' ∧ 새 요청(호출, 배포, 결제, 단계, 키 바꾸기) ⇒ (자리 정함 ∧ 코드 확인) ∨ continueWithout`. 가던 요청을 정하고, 다시 보내고, 그만두는 누름은 보지 않음. 계약을 읽거나 증명하기 전에 봄.
- **지키는 곳:** `start/backup.ts` `gate`·`notReady`, `start/index.ts`(화면이 없으면 `StartError` `app-config`). **검사:** `backup-first.unit.ts` M1·M2·M9; 변이 F2–F4.
- **결제도 기다려요:** 결제 기록(I183)은 이 기기에만 있어서 잃으면 두 번 낼 수 있어요. 문은 누를 때, 그리고 새 거래를 지갑에 청하기 바로 전에 봐요. 이미 지갑에 넘긴 결제를 다시 누르는 것은 막지 않아요. 비공개 상태가 없는 계약의 `steps`도 어디까지 했는지가 이 기기에 있어서 기다려요. 단계가 아닌 호출도 기다려요(I200)(`together.unit.ts`; 변이 J1·J3·J10·J11·J33·J34).
- **파일을 손으로 받는 자리:** 누르는 도중에 생기는 것(배포, 결제, 단계, 새 서명 키)은 넘기기 전에 파일을 줘요(I205).

### I162. 요청은 그것을 담은 백업이 쓰인 뒤에 가요 (새로, 0.2.0)

- **형식:** 일지가 `submitting`을 적기 바로 전에 그 항목을 담은 봉투를 씀. 그 계약·배포·새 서명 키의 첫 봉투이거나 `strict`이면 `확인된 봉투 ∌ e ⇒ 보내지 않음`(10초). 뒤의 요청은 3초 기다리고 보내되 결과에 `backup: 'behind'`(단계는 `StepsOutcome`에). 결제와, 비공개 상태가 없는 계약의 단계는 늘 첫 봉투로 봐요: 그 기록만이 무엇을 했는지 알아서, 못 쓰면 보내지 않음. 이미 지갑이 받았던 거래는 다시 넘길 때 기다리지 않음. 한 요청에 넘기기 전 쓰기는 한 번.
- **지키는 곳:** `src/guard.ts` `beforeHandOver`, `start/backup.ts` `hold`, `start/authority.ts`, `start/index.ts` `steps`. **검사:** `backup-first.unit.ts` M4 (b)–(d), 쓰기마다 죽이기, `backup-first.browser.ts`, `backup-two.unit.ts` 4·5·8·9번; 변이 F5–F10, F37, F61, F63.
- **쉬지 않고 묻지 않아요:** 저장소에 다시 묻는 타이머는 조용한 쓰기(I169)까지 모두 `retryMs`부터 점점 늦어져요. 0ms 타이머는 없어요.
- **남은 틈:** 백업은 됐지만 요청이 안 간 채 기기가 죽으면, 새 기기는 그 요청을 유효 시간이 끝나거나 다시 누를 때까지 가던 것으로 봐요(I152).

### I163. 다른 기기가 이어 쓰면 덮어쓰지도 보내지도 않아요 (새로, 0.2.0)

- **형식:** 봉인 안 `writer = { device, n, place }`. `writer.device ≠ 나 ∨ 뒤 판의 봉투 ⇒ 'other'`: 쓰지 않고 `changed-elsewhere`. 쓰기와 지우기는 본 `version`이 그대로일 때만. 제 옛 봉투, 이어받을 때(`past`)보다 앞선 그 기기의 봉투, 이 코드로 안 열리는 글은 덮어씀. `n`은 한 기기 안에서만 비교해요. 이름이 같아도 여기서 보낸 적 없는 봉투면 복사된 브라우저 프로필의 것으로 보고 다른 기기로 쳐요.
- **지키는 곳:** `start/place.ts` `storeFile`, `start/backup.ts` `whose`·`takeOver`. **검사:** `backup-first.unit.ts` M6, `backup-store.unit.ts`, `backup-two.unit.ts` 3·6번; 변이 F11–F15, F27, F33, F34, F38, F39.
- **남은 틈:** 저장소에 닿지 못하는 옛 기기는 모르고 보낼 수 있어요(`strict`면 안 보냄). `version`이 없는 저장소는 두 기기가 같은 순간에 쓰면 하나를 잃어요. 그런 저장소에서 포기한 쓰기가 늦게 도착하면 다시 읽어서 고쳐요(페이지를 닫았으면 다음에 열 때).

### I164. 그 자리에 쓰인 백업만 복구해요 (새로, 0.2.0)

- **형식:** `restoreBackup(null, c)`: `writer.place = storeId(이름, 망, c)`일 때만 복구. 복구가 끝나면 이 기기가 봉투를 다시 써서 이어 씀. 그사이 다른 기기가 썼으면 그것도 가져옴(두 번까지).
- **지키는 곳:** `start/backup.ts` `restoreBackup`. **검사:** `backup-first.unit.ts` M4 (e); 변이 F16·F17.
- **남은 틈:** 저장소가 옛 봉투를 주면 새 기기는 그것이 옛것인지 몰라요.

### I165. 코드는 한 부분을 다시 적어야 확인돼요 (새로, 0.2.0)

- **형식:** 묻는 묶음은 1–6에서 고르게 고르고 바로 앞과 다름. 묶음 7은 검사용, 파일 이름의 글자는 코드의 것이 아님. 그 묶음이나 코드 전체만 맞음. 세 번 틀리면 코드를 다시 보임. 창을 닫으면 확인 아님.
- **지키는 곳:** `start/backup.ts` `codeQuestion`·`confirmCode`·`setUpBackup`. **검사:** `backup-first.unit.ts` M7; 변이 F18–F21.
- **기계로 못 보는 것:** 적어 두지 않고 화면을 찍거나 외워서 답한 것.

### I166. 옛 판의 백업을 버리지 않아요 (새로, 0.2.0)

- **형식:** 옛 판이 적은 백업 기록에서(자동 파일이 답하지 않으면 "없음"으로 치지 않고 다음 누름에 다시 봄), 자동 파일이 있거나 `파일 ⊇ 지금 있는 모든 계약`이면 준비된 것으로 침. 코드 확인은 알림으로만 청함. 하나라도 빠졌으면 다음 요청 전에 준비를 청함.
- **지키는 곳:** `start/backup.ts` `adopt`. **검사:** `backup-first.unit.ts` M9(rc5의 실제 코드로 만든 저장소), `backup-two.unit.ts` 11번; 변이 F22·F23·F48.

### I167. 값이 아니라 요청으로 비교해요 (새로, 0.2.0)

- **형식:** 새 값마다 `by = <값 해시 앞 22자> <일지 항목 id>`, 앞의 것은 `past`에 16개까지, 갈라진 점에는 `to`. 세대가 앞선 쪽의 길에 상대의 마지막 `by`가 있으면 같은 길, 다르면 갈라진 것. 적힌 것이 없으면 전처럼 값과 세대로만 봄.
- **왜:** 두 기기가 같은 요청을 저마다 정하면 같은 길이고, 서로 다른 두 요청이 같은 값을 남기면 다른 길이에요. 값만 보면 둘째 경우에 요청 하나를 말없이 잃어요.
- **지키는 곳:** `portable/relation.ts` `along`·`passed`, `portable/format.ts` `stepHere`, `vault/vault.ts` `after`·`split`. **검사:** `portable.verdicts.ts`, `backup-first.unit.ts` M6; 변이 X64–X68, F28.
- **남은 틈:** 16번 넘게 앞선 기기와는 전처럼 비교해요. 앱이 바꾼 값은 `because` 없이도 임의 값이 적혀서, 통째로 복사한 두 저장소가 갈라진 것도 알아봐요(V-I23).

### I168. 배포 표시가 가던 요청을 밀어내지 않아요 (새로, 0.2.0)

- **형식:** 한 파일에 같은 키의 `들어갔고 아직 안 알린 배포 표시`와 `가던 요청`이 함께 있으면 표시를 뺌. 요청이 있다는 것이 그 배포가 들어갔다는 뜻임.
- **왜:** 0.1.1-rc5까지는 이때 파일을 만들지 못했어요.
- **지키는 곳:** `portable/export.ts`. **검사:** `backup-first.unit.ts` 첫 배포를 쓰기마다 죽이기; 변이 F24.

### I169. 결과를 들은 요청은 백업에서 빠져요 (새로, 0.2.0)

- **형식:** 봉투에 열린 것으로 실린 id가 일지에 더 없으면, 1초 조용한 뒤(화면이 가려지면 바로) 다시 씀. 못 쓰면 알리지 않고 다시 함.
- **왜:** 안 빼면 복구한 기기의 첫 누름이 늘 "이미 됐어요"로 한 번 멈춰요.
- **지키는 곳:** `start/backup.ts` `leftover`·`look`. **검사:** `backup-first.unit.ts` I169; 변이 F25·F26.
- **남은 틈:** 그 1초 안에 기기를 잃으면 새 기기가 끝난 요청을 한 번 더 말해요. 두 번 보내지는 않아요.

### I170. 거절된 요청을 다시 누르면 같은 바이트가 바로 나가요 (새로, 0.2.0, 느린 칸 `S3.wallet-reject.reopen`)

- **형식:** 앱이 거절을 들은 항목 `R`(`refused ≠ ⊥`)을 누름 `y`가 이어 보냄 ⇔ `holdUntold ∧ sameRequest(R, y) = true ∧ refusedBy ≠ node ∧ passedBy = slot = landed = ⊥ ∧ 돌려줄 값을 일지가 가짐 ∧ 저장된 상태의 해시 = R.prevHash ∧ 거절부터 refusedSettleMs 안 ∧ 체인에 R 없음`. 그때 나가는 바이트는 `R.tx`이고, `refused`를 지우는 쓰기는 `resent + 1`을 적는 그 쓰기 하나뿐(I13).
- **왜 안전한가:** 같은 바이트는 거래 번호가 같고, 원장은 한 번호를 한 번만 반영해요. 앞에 나갔던 사본이 언제 들어가도 둘이 되지 않아서 기다릴 까닭이 없어요. 30초 창(I35 RC3 #2)은 **새 거래**가 나갈 때만 필요해요. 그 길은 그대로예요.
- **결과:** 들어가면 그 누름의 결과예요(누가 보낸 사본이든). 또 거절하면 `WalletRefusedError`. 답이 없으면 `checking`. 노드가 거절하면 같은 누름이 새 거래로 이어 가요(I110).
- **무엇을 기다렸나(측정):** T3 rc5의 이 칸은 두 거절이 섞여 있어요. 회차 1·2·5는 **제출 단계**의 거절이고 call-guard 46.6–47.0초, 자작 34.8–35.0초예요. 회차 3·4는 **잔액 맞추기 단계**의 거절이고 17.1·18.4초, 자작 18.6·18.5초예요. 46.6초는 거절부터 30초 창 + 새 거래가 보이기까지 16.6초예요. 잔액 맞추기 거절은 전부터 기다림이 0이에요: 항목을 지우고 끝나서 창을 잴 거절이 없어요.
- **잔액 맞추기 거절이 0이어도 되는 근거:** 넘긴 것이 없어요. Lace 2.5.3은 거절하면 균형 맞춘 거래를 만들기 전에 던지고(소스), 승인 창에서 20번 거절한 뒤 2분 동안 블록 23개에 거래가 0이었어요(`test/logs/lace-real-2026-12-26.txt`).
- **고친 뒤(실제 Lace 2.5.3, 오류만 어댑터에 끼움):** 거절된 요청을 다시 눌러 저장까지 12.3–20.3초, 8번 모두 같은 거래, 체인 8 = 기기 8. 바이트가 이미 나간 것 4번과 새로 고친 것 4번을 포함해요. T3의 그 칸은 다시 재지 않았어요.
- **안 하는 것:** 창이 끝난 뒤의 누름은 새 거래예요(지갑이 받은 적 있는 것은 빼고, I174). 지갑이 이 바이트를 끝내 안 받을 수도 있어서, 끝없이 고집하면 그 요청을 영영 못 보내요. "거절보다 늦게 확정된 블록에 없음"으로 창을 줄이는 길은 버렸어요: 노드의 mempool에 있는 거래는 그 뒤 블록에도 들어가요.
- **지키는 곳:** `src/guard.ts` `takeBack()`·`resend(…, back)`, `src/core/invariants.ts` `checkTransition`·`checkResend`.
- **검사:** `takeback.unit.ts`, `invariants.prop.ts`(`tookBack`), 실제 Lace `test/lace/real/start.cjs again`; 변이 Y1–Y7(`more.mutants.ts`).
- **남은 틈:** `holdUntold`를 끈 guard, 값이 일지에 안 들어가는 요청, 그사이 상태가 바뀐 요청은 전처럼 창을 기다려요.

### I171. 지갑의 승인 창은 한 번에 하나예요 (새로, 0.2.0, 시작 길)

- **형식:** 지갑에 `balanceTx`를 물음 ⇒ 이 사이트에 2분이 안 지난 다른 창이 없음 ∨ 잠금을 쓸 수 없음. 줄은 Web Lock `call-guard:wallet-window`이고, 지갑이 답하거나, 요청이 끝나거나(그만두기), 2분(`HOLD_MS`)이 지나거나, 탭이 죽으면 놓아요. 기다림은 길어야 `min(5분, TTL의 절반)`이에요. 한 요청은 많아야 한 번 물어요.
- **왜:** 실제 Lace 2.5.3에 승인 둘을 겹쳐 물으면(간격 0–4초, 한 탭과 두 탭) 12/12에서 **앞 요청이 영영 답을 못 들어요.** 마지막에 물은 것만 답이 와요. Lace가 새 요청이 오면 앞 요청을 버리기 때문이에요(소스의 `switchMap`).
- **제출은 줄에 서지 않아요.** Lace는 제출 때 창을 띄우지 않고, 블록이 확정된 뒤에야 답해요(18초). 창이 닫힌 뒤에도 잔액을 맞추는 동안은 줄을 쥐어요: 답이 오기 전에 새 요청이 오면 앞 요청이 버려지는 것은 같아요.
- **멈추지 않아요:** 줄은 늦추기만 해요. 잠금이 없거나 실패하면 바로 물어요. 2분 뒤 차례를 넘긴 요청도 끝난 것이 아니라 계속 답을 기다려요. 여기서 "거절"이라고 말하는 것은 없어요.
- **창마다 잠금이 하나 더 있어요(2026-12-26에 고침):** 이름에 "언제까지"가 적힌 `…:window <시각>`이에요. 기다릴 만큼 기다려서 줄 없이 묻는 요청도 `navigator.locks.query()`로 이것을 보고, 2분이 안 지난 창 위에는 묻지 않아요. 전에는 그런 요청이 0.18초 된 창도 빼앗았어요. 창을 넘겨받으면 앞 창의 잠금을 빼앗아서(`steal`) 앞 요청이 바로 알아요.
- **지갑에 물은 뒤 그만둔 요청:** 줄은 놓지만 지갑의 답은 버리지 않아요. 늦게 승인돼 돌아온 거래는 `releaseUnsent`로 풀어요(I120). 전에는 버려서 코인이 묶였어요.
- **말하기:** 0.7초 넘게 기다리면 `stalled`(`stage: 'turn'`)이고, 시작 길은 `not-sent-yet`과 `cancel()`을 줘요. 그만두면 지갑에 묻지 않아요. 창이 다른 요청에게 넘어갔으면 `stage: 'passed'`이고, 문장이 "지갑에 이 요청이 보이지 않으면 그만두고 다시 누르라"고 말해요.
- **지키는 곳:** `start/wallet.ts` `walletLine`·`inLine`(키 교체, `cg.providers`), `src/guard.ts` `walletTurn`·`seenBalancing`, `start/deploy.ts`.
- **검사:** `wallet-window.unit.ts`(Lace처럼 구는 지갑, 탭 2–6개 무작위 150번), `wallet-late.unit.ts` 1–3절, 실제 Chromium 탭 셋 `wallet-line.browser.ts`, 실제 Lace `test/lace/real/overlap.cjs`·`start.cjs overlap`(고치기 전 코드로 잰 것); 변이 L1–L18.
- **남은 틈:** `locks.query()`가 없는 브라우저에서는 줄 없이 묻는 요청이 새 창을 가리지 못해요. call-guard를 거치지 않는 요청(앱이 직접 부른 `makeTransfer` 등)과 다른 사이트의 요청은 줄에 없어요. Lace는 그것과 겹쳐도 앞 요청을 버려요. 그때는 1분 뒤 `not-sent-yet`과 그만두기가 나와요(I54).

### I172. 지갑의 답은 단계로 읽어요 (새로, 0.2.0, 시작 길)

- **형식:** 답이 `balanceTx`에서 옴 ⇒ `status = 'not-sent'`, 일지에 항목 없음, 다음 누름은 기다림 0. 답이 `submitTx`에서 옴 ⇒ `status ≠ 'not-sent'`이고 문장도 "보내지 않았어요"라고 하지 않음. `Rejected`·`PermissionRejected`만 거절이고, `Disconnected`·`InternalError`·`InvalidRequest`·모르는 번호는 체인에 물어요.

| 지갑의 답 | 잔액 맞추기 | 제출 |
|---|---|---|
| `Rejected` | `not-sent` `wallet-refused`, 다시 | `refused` `wallet-refused`, 다시(I170) |
| `Rejected`, 잠겼다는 말 | `not-sent` `wallet-locked`, 다시 | `refused` `wallet-locked`, 다시 |
| `PermissionRejected` | `not-sent` `wallet-permission` | `refused` `wallet-permission` |
| `Disconnected` | `not-sent` `wallet-disconnected`, 다시 | `waiting` `checking` |
| `InternalError` | `not-sent` `not-sent`, 다시 | `waiting` `checking` |
| `InvalidRequest` | `not-sent` `app-bug` | `waiting` `app-bug` |

- **왜 말을 읽나:** Lace 2.5.3은 잠겨 있으면 무엇이든 `Rejected`로, 모르는 사이트에는 `InvalidRequest`로 답해요. 말은 문장을 고르는 데만 써요. 보냈는지는 단계만 정해요.
- **번호를 어디서 읽나:** midnight-js 6은 지갑의 오류를 `ProviderFailedError`로 감싸면서 번호를 뺀 사본을 `cause`에 넣어요. 그래서 guard가 `balanceTx`에서 던져진 오류 그 자체를 적어 둬요.
- **지키는 곳:** `start/wallet.ts` `connectorError`·`walletSaid`, `start/advice.ts` `adviceForWallet`, `src/guard.ts` `walletErr`, `start/authority.ts`.
- **검사:** `wallet-window.unit.ts`(답 8 × 단계 2 × 감싼 것과 안 감싼 것 × 두 언어), 실제 Lace 위에 오류를 끼운 `start.cjs errors`; 변이 E1–E8.

### I173. 증명 전 점검은 확실할 때만 막아요 (새로, 0.2.0, 시작 길)

- **형식:** `startCallGuard({ wallet })`에서 누름이 점검으로 멈춤 ⇒ 0.5초 안에 온 답이 증명함: 연결이 끊김, 지갑이 잠김(`Rejected`이고 까닭에 잠겼다고 적힘), 앱과 다른 네트워크, DUST가 `balance = cap = 0`, 또는 이 페이지에서 인덱서에 못 닿음. 그때 만든 것·증명한 것·지갑에 물은 것·일지에 적은 것이 없음. 답이 없거나 오류거나 모르는 꼴이면 그대로 보냄.
- **왜:** 증명은 몇 초에서 몇 분이 걸리고, 그 뒤에야 지갑이 "DUST가 없어요"라고 말해요.
- **DUST를 `cap`과 같이 보는 까닭:** DUST는 NIGHT가 있으면 저절로 늘어요. 지금 0이어도 증명하는 동안 생길 수 있어요. 둘 다 0이면 늘어날 것도 없어요. `balance`가 0보다 크지만 수수료에 모자란 것은 막지 않아요: 수수료는 거래를 만들어야 알아요.
- **증명 서버를 묻지 않는 까닭:** 주소를 확실히 알 수 없어요(`proverServerUri`는 없어질 칸이고 앱이 다른 곳에서 증명할 수 있어요). 증명이 못 닿으면 지갑 창이 뜨기 전에 문장이 증명 서버라고 말해요.
- **0은 아주 막지는 않아요:** 0이라는 답은 지갑의 말이지 증명이 아니에요. 새 지갑이 처음 맞추는 동안 무엇이라 답하는지 재지 못했고, 0이라면서 낼 수 있는 지갑도 있을 수 있어요. 그래서 문장이 두 경우를 다 말하고, 0을 처음 들은 지 30초(`ZERO_MS`)가 지난 누름 하나는 그대로 보내 지갑이 정하게 해요. 그 거래가 노드까지 가면 이 페이지는 0을 더 믿지 않아요. 이것이 없을 때는 0을 답하는 지갑의 사람이 무엇을 해도 못 보냈어요.
- **Lace가 있는 DUST를 0이라고 하지 않나(측정):** 막 켠 Lace 20번에서 0이 한 번도 없었어요. 잠겨 있으면 창 없이 바로 `Rejected`라서 `wallet-locked`로 멈추고, 맞추는 중이면 답이 없어서 그대로 보내요. DUST가 있는 지갑 20번 가운데 잘못 막힌 것 0, 물음 셋은 가운데 값 23ms예요. 지갑을 처음 만들어 처음 맞추는 동안은 재지 않았어요.
- **앞 요청이 열려 있으면 막지 않아요:** 그 누름은 앞 결과를 듣거나 같은 거래를 이어 보내요.
- **지키는 곳:** `start/precheck.ts`(`zeroDust`), `start/index.ts` `stoppedFirst`.
- **검사:** `precheck.unit.ts`, 실제 Lace `start.cjs check`·`nodust`·`prover`; 변이 C1–C7.

### I174. 지갑이 받은 적 있는 요청은, 그것이 들어갈 수 있는 동안 새 거래로 만들지 않아요 (새로, 0.2.0)

- **형식:** `받은 적(e)` ⇔ `e.noResend ≠ ⊥ ∧ e.refusedBy ≠ node`. 누름 `y`의 **새 거래**가 나감 ⇒ `받은 적(e) ∧ sameRequest(e, y) ≠ false ∧ e가 아직 들어갈 수 있음`(체인 시간 ≤ TTL + 여유 ∧ 체인에 안 보임)인 `e`가 없음.
- **찾은 구멍(두 번 보냄):** 요청 A를 지갑이 받았고(앱은 `pending`을 들음), 나중에 A의 바이트를 다시 넘긴 것은 거절했고(`noResend`), 분명히 다른 요청 B가 A를 지나갔어요(A는 옆으로 가고 `refused = noResend`, R10). A를 다시 누르면 30초 창 뒤에 **새 거래**가 됐어요. 처음 사본이 살아 있으면 A가 두 번 들어가요.
- **처음부터 거절된 것과 무엇이 다른가:** `noResend`는 "앱이 이미 대답을 들은 것보다 **뒤의** 넘기기를 거절함"이에요. 그 앞의 넘기기는 거절이 아니었으니 지갑이 바이트를 가졌을 수 있어요. 거절은 뒤의 사본에 대한 말이고, 앞의 사본을 되돌리지 않아요. 30초 창은 "거절했다면 안 나갔다"에 기대는 것이라 여기서는 근거가 없어요.
- **고른 동작:**

  | A를 다시 누름 | 하는 일 |
  |---|---|
  | 같은 요청이고, 바이트가 일지에 있고, TTL 전이고, 저장된 상태가 A가 시작한 상태 그대로(또는 비공개 상태가 없는 호출) | **같은 바이트**를 다시 넘겨요. A의 결과가 이 누름의 결과예요. 창은 기다리지 않아요 |
  | 같은 요청인데 위가 아님(상태가 바뀜, 바이트가 없음, TTL이 지남, `holdUntold`를 끔) | 보내지 않아요. `PendingCallError`, `settled.reason: 'refused-until-ttl'`, 언제까지인지 `settlesAfter` |
  | 비교할 수 없음(`undefined`) | 보내지 않아요. 같은 바이트도 보내지 않아요: 사람이 이 요청을 원했는지 모르니까요(R10과 같음) |
  | 분명히 다른 요청 | 전처럼 지나가요(R10) |

- **왜 같은 바이트가 안전한가:** I170과 같아요. 거래 번호가 같으면 원장은 한 번만 반영해요. 상태가 바뀌었으면 보내지 않아요: A가 들어가도 그 결과를 지금 상태 위에 저장할 수 없어요.
- **노드의 거절은 왜 빼나:** 노드는 바로 이 바이트를 보고 안 받았어요(I110). 지갑이 가진 앞 사본도 같은 바이트예요. `refusedLast`(`checkResend`)는 다른 말이에요: 누가 거절했든 **마지막** 넘기기가 거절됐는지만 보고, 저절로 다시 보낼지를 정해요. 받은 적이 있는지는 말하지 않아요.
- **처음 넘긴 것을 거절한 호출(`refused`, `noResend` 없음)은 그대로예요:** 30초 창 뒤의 누름은 새 거래예요. 실제 Lace에서 잔액 맞추기 거절 20번은 하나도 안 들어갔고, 제출 단계의 거절은 다시 넘긴 뒤에만 나왔어요. 거절하면서 넘긴 지갑이면 둘이 될 수 있어요(S8). 여러 번 거절당해도(I170으로 다시 넘긴 것) 받은 적은 없으니 같아요.
- **대가:** ① 하나뿐인 넘기기를 **늦게** 거절한 호출, 앱이 듣기 전에 페이지가 죽은 호출도 받은 것으로 봐요. 일지로는 가를 수 없어서 안전한 쪽을 골랐어요. ② 상태가 바뀐 A는 TTL + 여유까지 못 보내요. 그 사이 다른 요청은 갈 수 있어요.
- **같이 찾아 고친 것(모두 두 번째 거래로 이어질 수 있었어요):**
  - 옆으로 옮기다 페이지가 죽으면 한 호출의 사본이 자리와 옆에 하나씩 남아요. 옛 사본이 말하면 창이 짧아지고 "받은 적"이 사라졌어요. 이제 자리의 것이 말하고 옆의 사본은 지워요.
  - I170으로 바이트가 다시 나간 뒤 계정이 바뀌면 `NotSentError`("보내지 않음")가 나왔어요. 이제 `PendingCallError`예요.
  - 이어지는 단계(`steps`)가 비공개 상태가 있을 때 다른 인자로 받은 단계를 지나갔어요.
  - 백업이 "받은 적"을 싣지 않아 다른 기기가 새 거래를 만들었어요. 이제 실어요(`noResend`). 거절된 호출의 바이트는 싣지 않으니 다른 기기에서는 TTL + 여유까지 기다려요.
- **화면:** 시작 길은 "아직 들어갈 수 있어요"와 남은 분을 말해요(`refusedMayLand`).
- **지키는 곳:** `src/core/types.ts` `wasTaken`; `src/guard.ts` `checkAside`·`canTakeBack`·`takeBack`·`bringBack`·`checkUntold`; `start/steps.ts` `stand()`·`another()`; `portable/import.ts`.
- **런타임 검사:** `checkTaken`(새 거래의 바이트가 나가기 직전, 일지를 다시 읽고).
- **검사:** `taken.unit.ts` 13묶음; `invariants.prop.ts`(모델이 지갑이 받은 것을 스스로 적어요. 고치기 전 엔진에서는 정한 장면이 이 구멍을 찾아요); `twice.prop.ts`; `steps.unit.ts` 11b; 변이 H1–H8(`more.mutants.ts`), M47, X64(`portable.mutants.ts`).
- **`twice.prop.ts`:** 탭 둘, 지갑 승인 창의 줄(I171), 창의 거절과 제출의 거절, 그만두기, 닫은 페이지, 늦은 답, 다른 기기를 섞은 무작위 찾기예요. 3,400번(씨앗 11·77)에서 둘이 된 요청이 0이에요. 고침을 뺀 엔진에서는 300번 안에 찾아요(씨앗 1·2). 가짜 지갑과 가짜 체인이고, 배포는 섞지 않았어요.
- **남은 틈:** 백업을 만든 뒤에도 옛 기기를 계속 쓰면 두 기기는 서로를 몰라요(LIMITS). 실제 지갑으로는 이 순서를 돌리지 않았어요.

---

### I180. 예전 저장소에는 이 기기에 아무것도 없었을 때만, 한 탭이 물어요 (새로, 옮겨 오기, 시작 길)

- **형식:** `adopt`를 부름 ⇒ 그 계약이 체인에 있음 ∧ `meta(k) = ⊥`(지운 표시도 없음) ∧ 끊긴 복구 표시 없음 ∧ `call-guard-start:<name>:adopt:<k>` 잠금을 혼자 가짐 ∧ 복구가 돌지 않음. `adopt`가 던지거나 `waitMs` 안에 답하지 않음 ⇒ 쓴 것 없음, `join-failed`("처음 참여"를 권하지 않음).
- **왜:** 지운 데이터가 되살아나거나, 끊긴 복구의 자리를 예전 값이 차지하거나, 읽기 실패가 "데이터가 없어요"로 읽혀 새로 시작하면 비밀을 잃어요.
- **지키는 곳:** `start/adopt.ts` `adoptInto`, `start/index.ts` `join`.
- **검사:** `adopt.unit.ts` 1–3·6절, `adopt.browser.ts`(실제 Chromium), `test/devnet/move.ts`(진짜 서명 키로 관리 키 교체까지); 변이 M1–M7.

### I181. 서명 키가 먼저, 상태가 나중이에요. 적힌 것은 덮지 않아요 (새로, 옮겨 오기, 시작 길)

- **형식:** 옮긴 상태가 있음 ⇒ 예전 서명 키가 이미 저장됐음. 상태는 `expect = ⊥`(한 번도 없던 자리)에만 써요. 이 기기에 다른 서명 키 `s`가 있으면 체인의 `committee`가 예전 키를 갖고 `s`를 갖지 않을 때만 바꿔요. 체인에 못 물으면 아무것도 안 써요. `signingKey` 칸이 없거나 일지가 못 담는 값 ⇒ `app-config`, 쓴 것 없음.
- **왜:** 상태가 먼저 적히면 그 뒤에 끊긴 탭은 다시 묻지 않아서(I180) 서명 키를 영영 잃어요.
- **지키는 곳:** `start/adopt.ts` `adoptInto`·`better`.
- **검사:** `adopt.unit.ts` 1·3·5절; 변이 M8–M13·M15.

### I182. 옮긴 상태의 자리는 값에서 만들어요 (새로, 옮겨 오기, 시작 길)

- **형식:** `root = lineage = adopted.<계약>.<H(값)>`, `generation = 1`. 같은 값을 다시 옮김 ⇒ 같은 자리.
- **왜:** 이 기기의 저장소를 잃고 예전 저장소에서 다시 옮겼을 때 그 사람의 백업이 "더 새것"이어야 해요. 무작위면 `backup-parted`로 막혀요. 다른 값이면 서로 모르는 자리라 말없이 덮지 않아요.
- **지키는 곳:** `start/adopt.ts` `point`.
- **검사:** `adopt.cells.ts` 7·8째 칸; 변이 M14.
- **남은 틈:** 앱을 예전 판으로 되돌려 쓴 동안의 요청은 예전 저장소에만 있어요. 이미 옮긴 기기는 다시 묻지 않아요.

### I183. 결제는 넘기기 전에 적어요 (새로, 이체, 시작 길)

- **형식:** `submitTransaction(b)`를 부름 ⇒ vault의 `(H('call-guard payment', 계정, paymentId), '(payment)')`에 `{ outputs, going: { id, b, txIds, ttl } }`가 있음 ∧ 결제 일지에 같은 `id`의 `submitting` ∧ (`backup = 'first'`이고 처음 넘기는 거래면) 그것을 담은 백업이 쓰였음(I162) ∧ 그 누름이 끝나지 않았음(그만두기, 계정 바뀜 없음). 기록은 읽은 값과 같을 때만 바꿔 써요. 번호나 유효 시간을 못 읽는 거래는 넘기지 않아요.
- **왜:** `submitTransaction`은 아무것도 답하지 않아서, 적지 않고 넘긴 거래는 들어갔는지 물을 길이 없어요. vault에 두면 암호화되고 백업에 실려요.
- **지키는 곳:** `start/transfer.ts` `last`·`payer`·`sender`·`carried`; 순서와 판정은 결제용 `createCallGuard` 하나(배포와 같음).
- **검사:** `transfer.unit.ts` 1·2·7·8·9·11·12·14절, `test/devnet/transfer.ts`; 변이 M16–M19·M29·M30·M33·M34.
- **안 나간 결제는 나갔다고 하지 않아요:** 거래는 만들었는데 백업을 못 써서 멈췄으면 이 기기의 기록 `payments.unsent`에 있어요. 그동안은 소식도 일지 항목도 없고, 다음 누름이 같은 거래를 보내요(`together.unit.ts`; 변이 J2·J4–J6·J9).

### I184. 들어갈 수 있는 동안은 같은 거래만 (새로, 이체, 시작 길)

- **형식:** `makeTransfer`를 부름 ⇒ 이 결제의 앞 거래가 없음 ∨ 체인이 앞 거래의 판정을 `dropped`로 냄(유효 시간 + 여유가 지났고 없음, 또는 결제가 든 구간이 전부 실패). 그 밖의 누름은 적힌 바이트를 넘기거나(`pending`) 아무것도 안 보내요(`conflict`·`undecidable`·`offline`).
- **왜:** 지갑이 잠겼다고 하거나 노드가 거절해도 그 거래는 뒤에 들어갈 수 있어요. 새 거래를 만들면 둘 다 들어가요.
- **지키는 곳:** `start/transfer.ts` `run`, `start/again.ts` `goingOn`(`open`).
- **검사:** `transfer.unit.ts` 3·4·6·10·12·14절; 변이 M20–M23·M31.
- **호출과 다른 점:** 노드가 거절한 호출은 30초 뒤 새 거래로 가요(I110). 결제는 가지 않아요.
- **남은 틈:** 백업한 뒤의 일을 모르는 다른 기기, 다른 계정, 지운 저장소([START-DETAILS](START-DETAILS.md#지갑에서-보내기-한-번만-transfer)).

### I185. 결제는 눌러야 나가요 (새로, 이체, 시작 길)

- **형식:** `submitTransaction(b)` ⇒ 이 페이지의 `transfer()` 부름 안. 시작·감시·복구는 체인을 보기만 해요.
- **왜:** 사람이 그만두려고 창을 닫았을 수 있어요.
- **지키는 곳:** `start/transfer.ts` `sdkOf`(엔진에 `txBytes`·`fromBytes`를 안 줘요). 넘기지 않은 거래를 "안 들어갔어요"라고 말하지 않아요(`view`).
- **검사:** `transfer.unit.ts` 3·12절; 변이 M24·M32.

### I186. 같은 결제 번호는 같은 결제예요 (새로, 이체, 시작 길)

- **형식:** 기록이 있음 ∧ 받는 사람·종류·토큰·금액의 모음이 다름 ⇒ `app-bug`, 지갑을 부르지 않음, "이미 보냈어요"라고도 하지 않음. `done`이 적힘 ⇒ 다시 지우지 않음, 누르면 `already-done`과 `txId`.
- **왜:** 번호를 잘못 준 앱이 다른 결제를 낸 것으로 알거나, 두 번 내면 안 돼요.
- **지키는 곳:** `start/transfer.ts` `same`·`fits`·`stateOf.set`.
- **검사:** `transfer.unit.ts` 1·5·7절; 변이 M25–M28.

### I187. 단계는 부르기 전에 적고, 체인에서 본 것만 끝난 단계예요 (새로, 이어지는 단계, 시작 길)

- **형식:** 일지에 단계의 호출 `e`가 생김 ⇒ 그 전에 vault의 `(H('call-guard steps', 계정, 계약, 상태 이름, 일 이름), '(steps)')`의 `going`에 `e.id`가 있음. 넘기기 전에는 거래 번호·유효 시간·결과도 있어요. 단계가 `done`이 됨 ⇒ 그 호출의 결과가 성공이거나, `going`에 적힌 호출을 guard나 체인이 `SucceedEntirely`로 보임. `done`은 줄지 않아요. `going`의 호출은 체인이나 일지가 끝났다고 보일 때만 빠져요: 같은 데까지 간 두 사본은 id로 합쳐요. 화면의 줄을 닫는 것(`acknowledge`)은 `told`만 올려요. `done`을 적은 뒤에야 guard의 표시를 치워요. 못 적으면 부르지 않아요. 비공개 데이터가 없는 계약이면 백업을 쓰기 전에 거래를 기록에 적고, 백업을 쓰다 끊겨 안 나간 호출은 이 기기의 기록 `steps`로 가려내요(변이 J12–J16).
- **왜:** 일지에 적힌 순간부터 guard가 스스로 이어 보낼 수 있어서(I47), 그 뒤에 적으면 "누가 부른 것인지 모르는 착지"가 생겨요. 다른 이름의 일이 같은 호출을 하면 서로의 것으로 세지 않아야 해요.
- **2026-12-26에 고침:** 옛 "1/3" 줄을 닫으면 그 줄을 만들 때의 기록이 통째로 적혀서, 가는 중인 2단계를 잊었어요. 누를 때마다 인자가 다른 앱이면 2단계가 두 번 들어갔어요. 이 탭이 못 적은 사본이 다른 탭의 새 기록을 이기던 것도 같은 원인이에요.
- **지키는 곳:** `start/steps.ts` `begun`·`handing`·`found`·`finish`·`landed`·`merge`, `start/index.ts`(guard의 일지를 `noted()`로 감쌈).
- **검사:** `steps.unit.ts` 1·2·5·7–12·15·15a·15b·16절, `steps.same.unit.ts` 1·2절, 무작위 `twice.prop.ts`(`steps.search.ts`), `test/devnet/move.ts`(이름을 붙이기 전 코드로 돌린 것); 변이 M35–M43·M54·M55·M57–M59.

### I188. 앞 단계가 끝나야 다음 단계를 불러요 (새로, 이어지는 단계, 시작 길)

- **형식:** 단계 `k`의 함수를 부름 ⇒ `done = k − 1` ∧ 이 일의 누름은 하나뿐 ∧ 단계 `k`의 앞 호출이 없거나, 못 들어갔거나, guard가 쥐고 있음(그러면 guard가 막거나 이어 보내요). guard가 쥐지 않았고 아직 들어갈 수 있으면 부르지 않고 유효 시간 + 여유까지 기다려요. 비공개 데이터가 없는 호출은 백업에 일지가 안 실리니(I56) 기록에 실어 두었다가 누를 때 새 기기의 guard에 넘겨요.
- **호출과 다른 점:** 지갑이 받았던 거래를 다시 보낼 때 거절했고 그 사이 다른 요청이 지나갔으면, 보통 호출은 새 거래로 가요. 단계는 유효 시간까지 기다려요: 둘 다 들어갈 수 있어서예요.
- **"다시는 못 들어간다"를 guard와 같은 말로 읽어요(2026-12-26에 고침):** 블록에 있지만 아무것도 적용되지 않은 거래(`FailEntirely`)는 유효 시간까지 다시 들어갈 수 있고, 앞을 잘라 낸 인덱서의 "없음"은 증명이 아니에요. 전에는 둘 다 못 들어간 것으로 보고 다시 불렀어요.
- **지키는 곳:** `start/steps.ts` `stand`·`another`·`steps`.
- **검사:** `steps.unit.ts` 3·4·8·10–13·16절, `steps.same.unit.ts` 5절; 변이 M44–M51·M53·M65·M66.
- **남은 틈:** 지갑이 거절한다고 답하고도 보낸 거래가 30초(I190)보다 늦게 들어가면 다음 누름의 거래와 둘 다 들어갈 수 있어요(I35와 같음, guard가 말해요). 비공개 데이터가 없는 호출에서 그런 거절이 두 번 있고 기기까지 바꿨으면 둘째 착지는 말하지 못해요.

### I189. 다음 단계는 눌러야 가요 (새로, 이어지는 단계, 시작 길)

- **형식:** 단계의 함수를 부름 ⇒ `steps()` 부름 안. 시작·감시·복구는 어디까지 됐는지만 봐요(`steps-left`). 이미 넘긴 호출을 guard가 이어 보내는 것(I47)은 그대로예요. 두 기기에 같은 일(또는 같은 결제)의 기록이 따로 있으면, 여기서 나간 것이 없을 때만 다른 기기의 것을 받아요(변이 J8·J20–J24).
- **왜:** 앱이 준 함수는 다시 열면 없고, 사람이 그만두려고 닫았을 수 있어요.
- **지키는 곳:** `start/steps.ts` `look`.
- **검사:** `steps.unit.ts` 2·5·15a절; 변이 M56.

### I190. 지갑이 거절한 단계는, 나타날 시간을 준 뒤에만 지나가요 (새로, 이어지는 단계, 시작 길)

- **형식:** 단계 `k`의 새 바이트를 넘김 ⇒ 이 단계의 거절된 앞 호출마다, 거절부터 `refusedSettleMs`(30초)가 지났고 그 뒤에 체인이 "없다"고 답함. 답이 없으면(앞을 잘라 낸 인덱서의 "없음"도) 안 보내요. 들어갔으면 그 단계는 끝난 것이고 새 바이트는 안 가요(`RefusedCallLandedError`).
- **왜:** 지갑은 거절했다고 답하고도 보냈을 수 있어요(I35). 비공개 데이터가 있으면 guard가 자리 하나로 이것을 지켜요. 없으면 요청마다 자리가 따로라(I56) 인자가 다른 두 거래가 나란히 나갔어요: 누를 때마다 새 값을 만드는 앱이면 한 단계가 두 번 들어갔어요.
- **I174와 다른 점:** 지갑이 한 번이라도 받은 거래는 I174대로 유효 시간까지 이 단계를 쥐어요. I190은 처음부터 거절만 들은 거래예요.
- **지키는 곳:** `start/steps.ts` `clear`(백업까지 쓴 뒤, 넘기기 바로 전), `start/index.ts` `holding`. 시간은 guard와 같은 `waitedSince`로 재요.
- **검사:** `steps.same.unit.ts` 4절, `twice.prop.ts`; 변이 M62–M64·M68.

### I191. 단계는 앱이 붙인 이름으로 알아요 (새로, 이어지는 단계, 시작 길)

- **형식:** 단계의 함수를 부름 ⇒ 끝난 단계의 이름이 차례대로 새 목록의 앞부분과 같음. 다르면 아무것도 부르지 않고 `app-bug`(`StepsChangedError`, `error.done`에 끝난 단계의 이름). 다른 이름으로 보낸 호출이 아직 들어갈 수 있으면 그것부터 기다려요(`StepsOpenError`).
- **왜:** 전에는 순서로 이어 갔어요. 앱의 새 판이 순서를 바꾸면 끝난 단계를 또 부르고, 안 부른 단계를 끝났다고 했어요. 단계 수를 바꾸면 하던 일이 영영 멈췄어요.
- **이름을 앱이 붙이는 까닭:** 회로 이름은 호출을 해 봐야 알아요. 끝난 단계의 함수를 다시 불러 보면 앱의 코드가 두 번 돌아요(화면, 새 난수, 요금이 드는 요청). 같은 회로를 두 번 쓰는 목록도 못 가려요. 그래서 `{ reveal: (c) => … }`처럼 이름을 받아요. 배열과 숫자만으로 된 이름은 바로 던져요(JavaScript가 숫자 이름의 차례를 바꿔요).
- **옛 기록:** 이름이 없는 기록은 단계 수가 같은 목록이면 순서로 이어 가요. 이 기능은 공개된 적이 없어서 시험용 기록뿐이에요.
- **지키는 곳:** `start/steps.ts` `steps`(`other`), 백업에서는 `yields`.
- **검사:** `steps.same.unit.ts` 3·6절, `twice.prop.ts`; 변이 M52·M60·M61·M67·J21.
- **남은 틈:** 앱이 한 이름에 다른 일을 붙이면 알 수 없어요. 이름의 뜻은 앱만 알아요.

### I192. 유효 시간이 거의 지난 거래는 묻지도 넘기지도 않아요 (새로, 0.2.0)

- **형식:** 지갑에 `balanceTx`를 물음 ⇒ TTL까지 `n = min(60초, TTL의 1/5)`이 남음. 바이트를 넘김 ⇒ `n/6`이 남음. 아니면 `TooLateError`(`NotSentError`)로 끝나고, 지갑이 잡은 것은 `releaseUnsent`로 풀어요. 줄(I171)에서 기다리다 모자라게 되면 차례가 오기 전에 끝나요.
- **왜:** 줄의 한도 10분이 기본 TTL 10분과 같았어요. 줄에서 나온 거래는 이미 죽었는데 사람에게 승인을 받고, "아직 들어갈 수 있어요"라고 12분을 말했어요. 줄이 없어도 증명이 9분 넘게 걸리면 같았어요.
- **재는 법:** 짓기 시작한 때부터 흐른 시간을 두 시계(멈추지 않는 시계와 날짜 시계) 가운데 더 간 쪽으로 재요. 기기가 잠들거나 시계를 되돌려도 돼요. 지갑이 돌려준 거래의 TTL이 더 짧으면 그것으로 재요. 지갑에 묻기 전의 TTL은 `Sdk.inspect`로 읽어요: 실제 ledger-v9로 증명 전·후·완성된 거래 셋 다 읽힘을 봤어요.
- **지키는 곳:** `src/core/time.ts`, `src/guard.ts` `seenBalancing`·`checkBeforeSend`, `start/wallet.ts` `inLine`(키 교체).
- **검사:** `wallet-late.unit.ts` 4·5절; 변이 K1–K6·L16.
- **남은 틈:** 결제(`transfer`)는 지갑이 거래를 만들어서 묻기 전에 TTL을 알 수 없어요. 그 거래는 이 조건 밖이에요.

### I195. 다른 기기가 이어 쓴다는 것은 적어 두고, 눌러야만 끝나요 (새로, 0.2.0)

- **형식:** 백업 기록의 `other ∈ { device, file, gone }`. `device`: 저장소에 다른 기기의 봉투가 있었음. `file`: 이 기기의 백업 파일에 이 계정의 다른 기기가 썼음. `gone`: 이 기기의 봉투를 저장소가 받았거나 거기서 봤는데(`there`) 지금 아무것도 없음. `other ≠ ⊥ ⇒ 새로 보내는 것 없음`, 저장소가 답하지 않아도, `continueWithout` 뒤에도, 새 페이지에서도. 끝내는 것은 `takeOver`·`restoreBackup`·`setUpBackup`·`continueWithout`의 누름뿐이고, `gone`은 제 봉투가 다시 보이면 스스로 끝나요.
- **옛 기기로 이어 쓰려면 두 번:** 다른 기기 곁에서 이어 가게 되는 누름은 첫 번에 뜻만 말하고(`ok: false`), 이 페이지에서 그것을 말한 뒤의 누름만 이어 가요. 다른 기기의 봉투는 그때도 덮거나 지우지 않아요.
- **왜:** 전에는 이 판정이 페이지 기억에만 있어서, 새 기기의 봉투가 없어지고 옛 기기를 다시 열면 둘 다 보냈어요.
- **지키는 곳:** `start/backup.ts` `verdict`·`askStore`·`notReady`·`warn`·`decided`, `start/place.ts` `there`·`late`·`drop`. **검사:** `backup-two.unit.ts` 1·2·3·6·10번과 파일 장면, 무작위 `backup-two.prop.ts` a·b; 변이 F30–F34, F38, F39, F46, F47, F51–F59.
- **남은 틈:** 첫 쓰기의 답을 못 받은 채 봉투가 없으면 도착하지 않은 것으로 봐요([LIMITS](LIMITS.md) 34 ⑪).

### I196. 나간 요청은 봉투에 있거나 밀렸다고 말해요 (새로, 0.2.0)

- **형식:** 저장소로 백업하는 동안 넘긴 요청 `e`마다: 넘길 때의 봉투 `∋ e`, 아니면 결과의 `backup = 'behind'`. `hold()`가 쓴 봉투의 `e`는 백업 기록 `going`에 적혀, `submitting`이 되기 전에 다른 탭이 쓰는 봉투에도 들어가요. 넘기기 바로 전에 한 번 더 보고, 빠졌으면 `behind`.
- **왜:** 다른 탭의 일지에는 아직 `reserved`라서, 그 탭이 쓴 봉투가 이 요청을 빼 버렸어요.
- **지키는 곳:** `start/backup.ts` `ahead`·`beforeHandOver`. **검사:** `backup-two.unit.ts` 4번, `backup-two.prop.ts` c; 변이 F35, F36.
- **남은 틈:** 그 확인과 넘김 사이 몇 ms에 저장소가 봉투를 잃는 것.

### I197. 분명히 멈출 것은 지갑보다 먼저 멈춰요 (새로, 0.2.0)

- **형식:** 새 상태 변경·배포·결제·서명 키 바꾸기·비공개 상태가 없는 계약의 단계는 증명과 지갑 창 전에 `sure()`: `hold()`가 지금 멈출 까닭(다른 기기, 답 없는 저장소와 `must`, 쓰지 못하는 파일)이 있으면 거기서 `BackupFirstError`. 이미 있는 거래를 다시 넘기는 누름은 묻지 않아요.
- **왜:** 증명 30초와 승인을 시킨 뒤에 "보내지 않았어요"라고 했어요.
- **지키는 곳:** `start/backup.ts` `sure`, `start/index.ts` `askedFirst`·`gated`. **검사:** `backup-two.unit.ts` 8번, `together.unit.ts` 2·3·5·6·10번, `backup-two.prop.ts` d; 변이 F40–F45, F62.
- **남은 틈:** 지갑 창이 열린 사이에 저장소가 멈추거나 다른 기기가 이어받으면 창 뒤에 멈춰요.

### I198. 저장소를 떠난 기기는 남은 봉투에 옛것이라고 적어요 (새로, 0.2.0)

- **형식:** 백업할 곳이 저장소에서 다른 곳으로 바뀌면 저장소의 제 봉투를 `writer.left = true`로 한 번 더 씀. 다른 기기가 그런 봉투로 복구하거나 이어받으려 하면 첫 누름은 `backup-older`로 말하고, 한 번 더 누르면 가져와요.
- **왜:** 옮긴 기기는 계속 쓰는데 저장소에는 옛 봉투가 남아, 다른 기기가 그것을 가장 새것으로 알고 이어 썼어요(무작위 시험이 찾음).
- **지키는 곳:** `start/backup.ts` `leave`·`restoreBackup`. **검사:** `backup-two.unit.ts` "move out of the store", `backup-two.prop.ts` f; 변이 F49, F50.
- **남은 틈:** 저장소에 닿지 못하면 적지 못하고, 볼 때마다 다시 해요.

### I199. 요청은 페이지를 연 계정으로만 나가요 (새로, 0.2.0)

- **형식:** 호출·묶음·배포·키 교체·이체·단계마다 (1) 상태를 읽기 전, (2) 제 차례에 지갑에 묻기 직전, (3) 넘기기 직전에 `walletProvider.getCoinPublicKey()`와 `wallet.getShieldedAddresses()`(있으면)를 다시 부름. 하나라도 페이지의 계정이 아니면 아무것도 보내지 않고 `other-account`(`sendAgain: true`). 문장은 필요한 계정의 비공개 주소 앞부분을 말함. (2)와 (3)은 답이 없거나 던져도 보내지 않음(10초). (1)은 답이 없으면 1초 뒤 그냥 감. `join`·`joinAsNew`·`adopt`는 (1)과 같음.
- **저장은 그대로:** 이미 보낸 요청의 확인과 저장은 묻지 않고 페이지의 계정에 해요(vault가 그 계정에 묶여 있음). 바꾼 계정의 저장소에는 아무것도 쓰지 않아요.
- **왜:** `scopeNow`가 처음 계정을 그대로 돌려줘서 비교가 늘 같았어요. 한 계정의 비공개 상태로 만든 요청이 다른 계정의 승인으로 나가고 "됐어요"라고 했어요.
- **지키는 곳:** `start/account.ts`, `src/guard.ts` `scopeHere(…, when)`, `start/authority.ts`, `start/wallet.ts` `inLine({ first })`. **검사:** `situations.unit.ts`·`situations.more.unit.ts` `[b.*.p-account]`, `account.unit.ts`.
- **남은 틈:** (3)과 지갑이 정말 넘기는 사이(I28-1b와 같은 창). `wallet`을 안 준 앱의 `walletProvider`가 처음 키를 그대로 돌려주면 물을 곳이 없어요. Lace에서는 재지 않았어요.

### I200. 비공개 상태가 없는 요청도 백업에 실리고, 복구한 기기에서도 한 자리에 있어요 (새로, 0.2.0)

- **형식:** ① 봉투의 `requests` = 이 계정·이 네트워크의 비공개 상태 없는 항목 가운데 `submitting`·`submitted` 전부(넘기기 직전의 것 포함)와, 들어갔는데 못 들은 표시. ② 가져온 항목 `e`는 만든 기기의 자리 이름 그대로 일지에 있고, 체인으로 정리해요. ③ 요청 `q`를 누름 ∧ `sameRequest(e, q)` ⇒ 누름이 이 기기의 `q` 자리를 잡은 채 `e`를 그 자리로 옮김(비켜 있던 거절 호출 먼저). 자리에 다른 호출이 있으면 옮기지 않고, 바이트가 나가기 직전에 `e`가 남아 있으면 보내지 않음. ④ `backup: 'first'`면 이 요청도 준비를 기다리고(I161), 이 기기의 첫 봉투는 반드시 있어야 하며, 그 뒤로는 3초 기다리고 `behind`(I162).
- **왜:** 백업에 기록이 없어서, 기기를 바꾸거나 저장소를 지운 사람이 복구 코드로 돌아와 같은 요청을 누르면 말없이 한 번 더 나갔어요.
- **자리 이름을 왜 옮기나:** 자리 이름은 일지 비밀번호로 만든 `tag()`라 다른 기기의 것과 달라요. 인자는 어디에도 적지 않으니, 어느 자리인지는 누를 때 지문(`req`)으로만 알 수 있어요. 옮기다 죽으면 같은 id가 두 자리에 남고, 다음 누름이 끝내요.
- **두 번 붙잡지 않아요:** 제 기기가 만든 파일이거나 전에 가져와 끝낸 요청이면(`took`) 다시 들이지 않아요. 사람이 결과를 들은 요청은 조용히 봉투에서 빼요(I169). 마지막 하나였으면 빈 봉투를 써요.
- **지키는 곳:** `portable/export.ts` `requests`, `portable/format.ts` `requestFault`, `portable/import.ts`, `src/guard.ts` `bringHere`·`checkBrought`·`open({ slot })`, `start/backup.ts` `hold`. **검사:** `situations.unit.ts` `[b.plain.p-device]`·`[b.plain.s-wiped]`, `plain.unit.ts` "I200 …", `portable.requests.ts`, `requests.unit.ts`; 변이 G1–G14.
- **남은 틈:** 옛 판이 만든 봉투에는 없어요. 누를 때마다 새로 만드는 인자는 알아볼 수 없어요(I50).

### I201. 어떻게 됐는지의 기록은 말한 뒤에만 지워요 (새로, 0.2.0, 키 교체)

- **형식:** `settle()`은 새 키를 제자리에 넣기만 하고, 지울 기록의 이름을 돌려줘요. 지우는 것은 답(누름의 결과나 `onChange` 줄)을 준 다음 차례예요. 지우다 실패하면 남고, 다음에 열 때 같은 말을 한 번 더 해요. 이 페이지가 이미 말한 교체는 줄로도, 다음 누름의 답으로도 쓰지 않아요. 다음 교체는 남은 기록을 먼저 지우고, 못 지우면 보내지 않아요.
- **왜:** 키가 바뀐 뒤 기록을 지우는 쓰기가 실패하면 "저장 공간이 부족해요"라고만 했고, 다시 열면 아무 말이 없어서 한 번 더 바꿨어요.
- **지키는 곳:** `start/authority.ts` `leave`·`drop`·`heard`. **검사:** `[b.key.s-fail]`, `authority.unit.ts` "I201 …"; 변이 G20–G22.

### I202. 관리 키 교체도 넘기기 전에는 끝나거나 그만둘 수 있어요 (새로, 0.2.0, 키 교체)

- **형식:** 넘기기 전에 `stallMs`(1분)가 지나면 `not-sent-yet` 줄과 `cancel()`. 누르면 `cancelled`(`sendAgain: true`)로 끝나고, 그 뒤에 온 증명이나 지갑의 답으로는 아무것도 넘기지 않아요. 넘긴 뒤에 누르면 `cancel-too-late`. 지갑 차례(I171)도 놓아요.
- **왜:** 증명 서버가 답하지 않으면 끝나지 않고 줄도 없었어요(호출·배포·결제에는 있었어요, I54).
- **지키는 곳:** `start/authority.ts` `replace`, `start/wallet.ts` `inLine().stop`. **검사:** `[b.key.v-silent]`·`[b.key.w-silent]`·`[b.key.t-late]`, `authority.unit.ts`; 변이 G23–G25.

### I203. 답하지 않는 인덱서를 끝없이 기다리지 않아요 (새로, 0.2.0, 시작 길)

- **형식:** `join`·`joinAsNew`·`adopt`의 "계약이 있나"는 `contractWaitMs`(30초), midnight-js의 참여는 그 두 배, 계약의 관리 키는 20초. 넘으면 `network-down`이고 아무것도 보내거나 저장하지 않아요.
- **왜:** 연결은 받고 답을 안 하는 인덱서에서는 오류가 안 나요. "없다"는 답만 재고 있어서 참여가 끝나지 않았어요.
- **지키는 곳:** `start/soon.ts` `answered`. **검사:** `[b.first.t-over]`·`[b.adopt.t-over]`, `adopt.unit.ts` 4, `authority.unit.ts`; 변이 G26, G27.
- **남은 틈:** 늦게 온 참여의 답은 버려요. 그때 midnight-js가 서명 키를 하나 만들어 둘 수 있는데, 이미 있는 키는 덮지 않아요.

### I204. 앱은 읽지 않은 서명 키를 덮거나 지울 수 없어요 (새로, 0.2.0, 앱 보기)

- **형식:** I83을 앱 보기의 `setSigningKey`·`removeSigningKey`·`clearSigningKeys`와 `conflictStrategy: 'overwrite'`인 가져오기(키, 상태)에도. 읽고 바꾼 키는 앞의 것이 남고(`keptSigningKey`), `replaceAuthority()`는 저장된 키를 계약이 안 받고 남겨 둔 키를 받으면 그 키를 되돌려 써요. 앱의 `clear()`·`clearAll()`은 하나씩 지워서 되돌릴 수 있고(I84), 우리 기록(가던 새 키, 단계, 결제)은 지우지 않아요. 앱은 그 이름으로 쓸 수도 없어요.
- **왜:** 앱이 다른 키로 덮으면 계약이 받는 키가 이 기기에서 없어지고, 아무 말이 없었어요. 그 키를 가진 사람이 또 없으면 계약을 다시는 고칠 수 없어요.
- **SDK는 그대로:** midnight-js의 배포는 키가 없는 계약에 쓰고, 키 교체는 먼저 읽고 써요. 둘 다 전처럼 돼요.
- **지키는 곳:** `vault/vault.ts` `forApp`, `start/authority.ts` `taken`. **검사:** `[b.key.a-over]`, `copies.unit.ts` "I204 …", `authority.unit.ts`; 변이 G28–G32.
- **남은 틈:** 읽고 나서 틀린 키로 바꾸는 것은 막지 못해요. 앞의 키 하나만 남겨요. `signingKeys: 'off'`에서는 앱이 준 곳에 그대로 넘겨요.

### I205. 손으로 받는 파일도 요청보다 먼저예요 (새로, 0.2.0, 시작 길)

- **형식:** 자리가 `'hand'`이고 (배포 ∨ 결제 ∨ 단계 ∨ 키 교체 ∨ `strict` ∨ 그 기기의 첫 요청) ⇒ `넘김 ⇒ 그 앞에 (그 요청을 담은 파일을 줌 ∧ 사람이 받기를 누름)`. 거래를 만들고 지갑의 승인을 받은 뒤, 체인에 넘기기 바로 전에 `onBackupNeeded(need)`가 `need.cancel`과 함께 와요. 버튼(`setUpBackup()`)이 그 파일을 바로 줘요. 5분 안에 안 누르거나 `need.cancel()`을 부르면 `not-sent`(`backup-first`)로 끝나고 다시 눌러도 돼요.
- **왜 넘기기 바로 전인가:** 새 계약의 비밀과 서명 키, 결제의 거래 번호는 거래를 만든 뒤에야 있어요. 그 전에 준 파일에는 없어요.
- **왜 모든 호출이 아닌가:** 이미 받은 파일에 그 계약의 비밀과 키가 있어요. 뒤 호출이 바꾼 값은 알림이 세어 줘요. 매번 멈추게 하려면 `strict: true`예요.
- **누름은 한 번이에요:** 동시에 기다리는 요청은 파일 하나에 다 담고 함께 가요. 코드를 이미 확인한 기기에는 다시 묻지 않아요.
- **지키는 곳:** `start/backup.ts` `hold`·`byHand`·`given`. **검사:** `byhand.unit.ts`, `backup-first.unit.ts`, `together.unit.ts`; 변이 G33–G37.
- **남은 틈:** 받기를 누른 사람이 파일을 정말 간직했는지는 알 수 없어요([LIMITS](LIMITS.md) 34 ①).

### I206. 결과를 돌려준 뒤에야 "알렸다"고 적어요 (새로, 0.2.0, 시작 길)

- **형식:** `누름이 결과 r을 돌려준 순간, r이 말하는 착지 e마다 landed(e) 표시가 일지에 있음`. 표시는 그 뒤 `toldMs`(100ms)에 지워요. 그 사이 이 화면에서는 없는 것으로 봐요: `pending()`, `recover()`, `onChange`, 같은 요청의 다음 누름, 백업 파일 모두.
- **왜:** 표시를 지우고 나서 결과를 돌려주면, 그 몇 ms에 페이지가 죽었을 때 아무도 못 들은 요청이 흔적 없이 남아요. 다시 누르면 두 번이에요.
- **값:** 결과를 받고 0.1초 안에 페이지가 죽거나 다른 탭에서 같은 버튼을 누르면 한 번 더 멈춰요(`already-done`, 보내지 않음). 두 번 보내기보다 두 번 알리기예요.
- **스스로 끝나는 프로그램:** `await cg.stop()` 뒤에 끝내면 남지 않아요. 기다리지 않고 바로 끝내면 다음 실행의 같은 요청이 한 번 멈춰요.
- **지키는 곳:** `src/guard.ts` `heard`·`told`·`toldOf`(`tellLater`), `start/soon.ts` `afterwards`, `start/index.ts` `guarded`, `start/deploy.ts` `tell`. **검사:** `returned.unit.ts`(호출, 비공개 상태 없는 호출, 묶음, 배포, 멈춘 누름), `start.unit.ts`, `accept.unit.ts`; 변이 G38–G44.
- **남은 틈:** 앱이 결과를 받고도 화면에 안 보이는 것은 알 수 없어요. guard를 직접 쓰는 앱은 I50의 "몇 밀리초"가 남아요.

### I207. vault의 제 기록과 이름표도 둘째 자리에 적혀요 (새로, 0.2.0, vault)

- **형식:** `record(name, fn)`이 받은 값은 `copies`에 번호 n+1로 먼저, 다음에 Level의 줄, 그다음 번호 줄. 페이지마다 처음 읽을 때 사본의 번호가 앞서면 사본이 돌아오고, 번호가 같은데 값이 다르면 줄이 새것이에요(사본을 모르는 옛 판이 씀). 이름표(`cg~index`)는 두 자리의 합집합이에요. 다른 망의 사본은 안 써요.
- **왜:** 상태만 돌아오고 백업 기록은 뒤로 가서, 제가 쓴 백업을 다른 기기의 것으로 알았어요. 이름표가 뒤로 가면 새 관리 키가 사본에 있어도 아무도 찾지 않았어요.
- **지키는 곳:** `vault/vault.ts` `record`·`settleRecord`·`writeIndex`·`mendIndex`. **검사:** `copies.unit.ts` "I207 …"(끊김, 옛 판, 거절된 쓰기, 다른 망)와 무작위 역사, `[b.*.power]`; 변이 G50–G54.

### I208. 사본이 없는 값이 있으면 다시 쓰고, 사람에게 말해요 (새로, 0.2.0, vault와 시작 길)

- **형식:** 사본 쓰기가 실패한 값은 `vault.uncopied()`가 세고 부를 때마다 다시 써요. 시작 길은 남은 것이 있는 동안 `onBackup`에 `storage-full`(그 밖의 까닭이면 `storage-unavailable`)을 한 번 말하고, 스스로 다시 해 보고, 다 쓰면 거둬요. 쓰기와 요청은 막지 않아요.
- **지키는 곳:** `vault/vault.ts` `lacks`·`uncopied`, `start/backup.ts` `look`·`notice`. **검사:** `spare.unit.ts`; 변이 G55–G57.
- **남은 틈:** `onBackup`도 자동 백업 자리도 없는 앱에는 말할 곳이 없어요.

## 조건별 검사 대응표 (C-A2, 2026-12-20 T10, F2에 I26, rc4에 I27 더함; 0.1.1-rc1에 I28–I36 더함; B 묶음에 I37 더함; G 고침에 I38–I46 더함)

**0.1.1-rc1 코드(`bd2afb7`) 기준으로 어긴 채 둔 조건은 없어요. B 묶음 코드(`0fdcda5`)도 같아요(`npm test` ok 247줄, not ok 0줄; 변이 56/56은 병합 커밋 `0fdcda5` 메시지의 CI 기록). G 고침 코드(`e1bf292`)도 `npm test` ok 325줄, not ok 0줄이에요(이 문서 갈래가 다시 돌림). X49–X65를 넣은 변이 전체는 아직 안 돌렸어요.** 고친 문장(I5·I9·I18⑤·I19·I22·I23·I27)의 "0.1.0 코드" 기록은 고치기 전 동작이에요. 남은 틈은 각 절의 "남은 틈"·"기계로 못 보는 것"에 이유와 함께 있어요. 시험 이름은 `npm test` 출력의 `ok …` 줄 앞부분이에요(0.1.1-rc1: ok 216줄, not ok 0줄). 변이는 `test/mutants.ts`의 번호예요(아래 "변이 목록").

| ID | 검사 종류 | 시험 이름 (또는 실행 중 검사) | 남은 틈 / 기계로 안 봄 |
|---|---|---|---|
| I1 | prop, reg, unit, runtime, model | prop `I1 delete only with chain proof…`, `I1 time-monotone…`, `I1 FailEntirely…`; reg `indexer: time from R1…`; unit `calltx.unit.ts` 6–6d, `settle.unit.ts`; runtime `checkDecision`; model | 부하 분산기 뒤 복제본, 인덱서 전제, 거절 문구 |
| I2 | prop, runtime, model, 2proc | prop `I2/I8 save only on SucceedEntirely…`; runtime `checkDecision`; model `external`; `twoproc.ts` 덮어쓰기 감지기(50/50 × 3 × 2) | 다른 일지 폴더·`hold` 없는 저장소, 다른 호스트 30분 한도 |
| I3 | runtime, unit, model | runtime `checkSubmittable`; unit `journal.unit.ts` "I3 file journal"(소금·create = 임시 fsync → link → 디렉터리 fsync); model 가짜 노드 | 실제 전원 차단, 디렉터리 fsync 못 하는 곳, `link()` 못 하는 파일 시스템(던짐) |
| I4 | runtime, model | runtime `checkSubmittable`; model 일지 `put`·노드; S8: unit `calltx.unit.ts` 31절 실제 ledger-v9 거래가 `loadSdk().inspect`를 지남(식별자 전부, 밀리초 TTL); 변이 X97·X98 | — |
| I5 | runtime, reg, unit, model | runtime `invariant('I5')`; reg `I5 runtime`; unit `settle.unit.ts` "I5 resolve", `calltx.unit.ts` 13, "I31 remove fails before deleting, after the save …"(삭제 실패 뒤에도 `stored` + `journal` 칸) | — (0.1.0 코드는 삭제만 실패해도 `offline`이었어요, I31로 고침) |
| I6 | unit, model, 2proc | unit `calltx.unit.ts` 2, `journal-xproc.unit.ts` "2 processes x 400 …", "empty journal file …"; `repro-empty-create.ts`; `twoproc.ts` case 1; model 키 검사; S8: 옆 항목은 빼고 셈(`slot`), unit 16절 거절 표; 변이 X85 | `link()`·`rename()` 원자성 전제 |
| I7 | prop, runtime, model | prop `I7 no chain answer => no action`; runtime `checkDecision`; model 인덱서 내림 전후(discard·force 포함) | — |
| I8 | prop, runtime, model | prop `I2/I8…`; runtime `checkDecision`; model 저장 이력 | — |
| I9 | unit, model, 2proc, 변이 | unit `journal-contract.unit.ts` "journal contract: 72 cases over 3 stores …", `settle.unit.ts` "remove/put by entry id", `journal-xproc.unit.ts` "put/remove id-conditional …", "locks: …"; `repro-stale-remove.ts`; `twoproc.ts` case 3; model `put`/`remove`; 변이 X30a–X30e | 잠금 깨기 3자 경합, 다른 호스트 30초 한도 (0.1.0 코드는 읽기 실패 때 id 비교를 건너뛰었어요, I33 나로 고침) |
| I10 | unit, model | unit `calltx.unit.ts` 9; model TTL 없는 거래 | — |
| I11 | unit, model | unit `settle.unit.ts` "resolve refused…"; model 무작위 `resolve` | — |
| I12 | runtime, reg, model | runtime `checkTransition`; reg `I12/I13 runtime`; model | — |
| I13 | runtime, reg, unit, model | I12와 같음; B 묶음: unit `settle.unit.ts` "B8 I13: the era of an entry never changes …"; S8: runtime `checkTransition`이 `refused`·`slot`·`tx`·`resent`·`passedBy`·`passedRefused`도 봄 | — |
| I14 | prop, runtime, reg, unit, model, 올림 표, 변이 | prop `I14 another network…`, `I14 another instance of the network (block 1) …`; reg `indexer: …genesis not cached`; unit "answer without network", "discard: other-network entry yes…", S7 "I14 indexerChain reads block 1 …", "I14/B1 re-created chain …", "I14/B1 re-created before the TTL …", "I14 an answer without block 1 …", "I14 upgrade: an entry without origin …"; A16-N1·N2·N3; model `reset`·`recreate` + 고정 시나리오 4·5·(B 묶음) `recreate` 뒤 block 0; 변이 X73–X78, X80; S8: unit "S8 REPORT §2 아 no block 1 below the head …"; 변이 X93–X95 | 직접 만든 `ChainReader`가 망을 안 주면 영원히 `offline`(안전한 쪽). `origin` 없는 옛 항목은 TTL+여유 안에 다시 만든 망에서 예전처럼 `dropped`(A16-N3) |
| I15 | prop | prop `I15 decide is total…`, `I15 an observation of the wrong kind…`, `runtime checkDecision accepts every decide() result` | — |
| I16 | unit, browser | unit `journal.unit.ts` 평문 없음; 실제 Chromium `test/browser/plaintext.ts`(C-B3: IndexedDB 덤프·저장소·프로필 파일에 표지 0건, 대조군은 찾힘) | — |
| I17 | prop, unit, model | prop `I17 retryAfterMs…`, `I17 boundary`, `I17 unparseable TTL -> undecidable…`; unit `settle.unit.ts` "I21 damaged entries", `calltx.unit.ts` "I17 …"(R4); model(깨진 TTL 포함); 변이 X144·X145 | — |
| I18 | reg, unit, model, 2proc | reg `I18 concurrent settle…`; unit "HELD shared across two copies", `journal-xproc.unit.ts` "guard takes the journal's cross-process hold …"; model `reconcile2`·`race`; `twoproc.ts` 3경우 ; unit `busy.unit.ts`(이 guard 자신의 정리는 `busy`가 아님) | 다른 일지 폴더·`hold` 없는 저장소, pid 재사용(30분 한도), 다른 호스트; 오래 멈춘 프로세스의 밀리초 창(I34 지원 범위) |
| I19 | reg, model | reg `I19 journal write fails before submit…`; model `CallNotStoredError` 대조, "`kept`면 일지에 그 id"; runtime `checkCleanupClaim`; unit `calltx.unit.ts` "I31 …" 4줄 | — (0.1.0 코드는 삭제 직후 동기화 실패 때 근거 없이 "kept"였어요, I31로 고침) |
| I20 | model | model 매 `callTx` 뒤 | 제출 전 실패 뒤 `journal.remove` 실패 시 예약 남음(`maxBuildMs` 뒤 풀림) |
| I21 | runtime, unit, prop, model | runtime `checkSubmittable`(16진수); unit `calltx.unit.ts` 12, `settle.unit.ts` "I21 …" 5줄; prop `I21 every entry stuckReason()…`, `I21 force discard over … random journals`; model `damage`·`force` + I21 마무리 | 인덱서가 뒤처진 동안 깨진 TTL 항목의 `force`(사람이 고르는 손실), 비16진수에 답하는 직접 만든 리더 |
| I22 | model, unit, 변이 | model 사건마다 일지 확인, `beforeSubmit`은 지속된 `submitting` 위에서만; unit "I21 force discard removes all 8 stuck shapes"; `journal` 칸·`warning` 사건: unit `calltx.unit.ts` "I30 release fails after a stored call …", "I31 …"; B 묶음: unit "B3 events: …", "B1 a dead process's reservation: …"; 변이 X41·X44·X47 | 제출 전 실패로 이 호출이 지운 자기 항목엔 `settled` 사건 없음(안전 문제 아님) |
| I23 | unit, model, 변이 | unit `settle.unit.ts` "I23 one failing entry", "I33 a failed read again under the lock …"; B 묶음: unit `calltx.unit.ts` "B1 reconcile({ deadlineMs: 60 }) …", "B1 reconcile({ signal }) …", "B1 reconcile deadline while the journal lists …", model `reconcileA`; 변이 X29, X39·X40 | — (0.1.0 코드는 재조회 오류를 "없음"으로 삼켰어요, I33 가로 고침) |
| I24 | model | model 마무리 단계 | 손상된 항목은 범위 밖 → I21 |
| I25 | unit, model | unit `calltx.unit.ts` 14; model 모든 사건·오류·결과 | `JournalStore`를 직접 읽는 길(guard 밖) |
| I26 | unit, prop, 변이 | unit `journalable.unit.ts` 6줄(범위, 해시·왕복, `callTx` 후보·바탕 거부, `settle` `conflict`·`resolve`, 열쇠 순서), `hash.unit.ts`; prop `I26 allowed range …`, `I26 stateHash injective …`, `I26 a value outside the range …`; 변이 X14·X15·X139 | 실제 DApp에서의 빈도는 조사 안 함; 닫힌 범위라 예전에 통과하던 `Buffer` 등이 이제 멈춤 |
| I27 | unit, prop, runtime, model, 변이, browser | unit `settle.unit.ts` "I27 …" 5줄; prop `I27 another account => foreign, no action`, `runtime checkDecision rejects 8 …`; runtime `checkDecision`; model `account`·`xresolve` + 고정 시나리오(A11); 변이 X18; 실제 Chromium `test/browser/run.ts` 7번 | `scope`를 안 주면 보호 없음(rc3과 같음); `scope` 없는 옛 항목은 I29; `scope` 값이 계정을 가르는지는 앱 몫; `scope`가 다르면 저장소도 달라야 함(바꾸거나 빼기 전에 일지 비움); 실제 지갑 계정 전환은 안 돌림; 따라가는 저장소는 I28 |
| I28 | unit, runtime, model, 변이 | unit `settle.unit.ts` "I28 (가)"–"(마)", "I28-1b (바) …", "I28 switch between the read and the write …", "I28 scopeNow without scope …"; runtime `checkStoreScope`; model 호출 도중·증명 중 계정 전환; 변이 X23·X24·X35. Chromium 11·12·14는 A13(아직 안 돌림) | 확인과 `ps.set` 사이 비원자(3이 알리고 일지 지킴); `scopeNow`가 맞는지는 앱 몫; 제출 직전 확인과 지갑 서명 사이(I28-1b 남은 창, 모델이 따로 셈); Lace 탐침 미확인 |
| I29 | unit, prop, model, 변이 | unit `settle.unit.ts` "I29 upgrade: …", "I29 B's scoped guard on A's unscoped entry …" 2줄, "I27 upgrade fail closed …" 2줄; prop `I27/I29 …` 2줄; model 올림 고정 시나리오 3개; 변이 X22. Chromium 10은 A13(아직 안 돌림) | — |
| I30 | unit, model, 변이 | unit `calltx.unit.ts` "I30 release fails after a stored call …", "I30 release fails while pending …"; `journal.unit.ts` "I30 file journal: …", "I30 operation lock: …"; `journal-xproc.unit.ts` "I30 across processes …"; model `release` 던짐; 변이 X25, X30f–X30h | 런타임 검사 없음(구조로 지킴) |
| I31 | unit, runtime, model, 변이 | unit `calltx.unit.ts` "I31 …" 4줄(삭제 직전·직후·`removed: true`·`dropped`) + S7 "I31/F2 …" 2줄(`submitted` 쓰기 실패, 실제 폴더 삭제), `journal.unit.ts` "remove then directory fsync EIO …"; runtime `checkCleanupClaim`(S7: `confirmKept`에서도); model `remove:flagged`, `put:submitted:wipe`; 변이 X26, X30i, X72; S8: unit "S8 REPORT §2 마 FileJournalStore (3 cases …)", older 'built' copy; 변이 X91·X92, X101(H5b) | 실제 디스크 `EIO`는 못 만듦(감싼 `node:fs`로 흉내) |
| I32 | unit, runtime, model, 변이 | unit `settle.unit.ts` "I32 …" 9줄(옛 확인창, 같은 id 저장값 바뀜, `drop`의 저장값 확인, stale `drop` 재현, 꾸민 `seen`, `seen` 없음, `discard`, `CallNotStoredError`의 `storedHash`, (다) `allowLanded`), "4-2 …"·"I36 …"의 (다); `upgrade.unit.ts` A16-U3b·S3b; runtime `checkSeen`, `checkLandedDrop`; model 앞선 결과의 `seen`·`restore`·`allow`; 변이 X27·X28·X33·X34·X66. Chromium 13은 A13(아직 안 돌림) | 확인과 `ps.set` 사이는 잠금으로만(I18·I34); (다)의 `allowLanded`가 맞는지는 사람 몫 |
| I33 | unit, model, 변이 | unit `settle.unit.ts` "I33 a failed read again under the lock …", `journal-contract.unit.ts` 72경우, `idb.unit.ts` "#id: …", `journal-xproc.unit.ts` "empty journal file: …"; model `corrupt`·`eio`; 변이 X29, X30a–X30e | — |
| I34 | unit, model, 변이 | unit `settle.unit.ts` "I34 …" 4줄, `journal.unit.ts` "hold taken over …", "callTx under a hold taken over while building …"; B 묶음: unit `calltx.unit.ts` "B1 I34 lock lost while settling the leftover …"; model `lose:*`, "no create after the lock is lost"; 변이 X31, X37·X38·X48 | 오래 멈춘 프로세스의 밀리초 창(지원 범위). 실제 SIGSTOP 시험은 A15(아직 안 돌림) |
| I35 | unit, model, 변이 | unit `calltx.unit.ts` "I35 …" 4줄 + S7 "I35/F1 …" 2줄(지갑 거절 4종 + 앱의 `NotSentError`, 모호한 3종); B 묶음: "B1 leftover not on chain yet: …", "B7 open() refuses 8 bad specs …", "B2 wrap(deployed): …"; model "바이트 받은 호출은 `false`", 노드 `refused`·`disconnected`, `PendingCallError.settled` 확인, P-intent; 변이 X32, X70, X71, X79; S8: unit "I35/F1+S8 wallet refused …", "S8 refused after relaying …", `isNodeRejection` 표; model `relayRefused`; 변이 X81–X86, X102; S8 8(이중 착지): unit "S8 a refused call relayed and the next call with an equal candidate both land …", model 표시 검사; 변이 X104–X110 | 지갑이 `Rejected`를 `code` 없이 다른 모양으로 던지면 모호한 쪽(`pending`, `cause` 있음): 앱의 `submitTx`가 `NotSentError`로 바꿔 던지면 풀려요. S8: 넘긴 뒤 거절이고 다음 호출의 마지막 확인 뒤 착지하면 둘 다 착지(후보가 같아도 사람 몫의 `conflict`, `double-landing`); 지나간 호출의 저장 뒤 지우기 실패도 사람 몫 |
| I36 | unit | unit `settle.unit.ts` "I36 migrated before the old entry settled …", "4-2 migration while an entry is open …"; 올림 시험표 `upgrade.unit.ts`(A16, 25줄, `test/logs/upgrade-A16.txt`); 변이 X66(I32 다) | 형식 번호 없음 + 이전 먼저 + 같은 바이트면 옛 단위 후보가 저장됨(앱 전제) |
| I37 | unit, prop, runtime, model, 변이 | unit `settle.unit.ts` "B8/I37 …" 2줄, "B8 I13 …"; prop "I37 across eras: …" 2줄; runtime `checkDecision`("runtime checkDecision rejects 10 unsafe decisions …"); model `era`(올림·되돌림, 눈먼 인덱서); 변이 X42·X46 | 실제 ledger-v10 SDK로는 안 봄; `Sdk.era`가 틀리면 그만큼만 지킴 |
| I38 | unit, runtime, model, 변이 | unit `calltx.unit.ts` "FABLE-G must-fix 3: force on an entry only its era keeps (I37) is refused until chain time passes TTL + margin …"; runtime `checkForce`; model `force:cross-era`(TTL + 여유 전 `force`면 위반); 변이 X51·X64 | 실제 ledger-v10 SDK로는 안 봄(I37과 같음) |
| I39 | unit, model, 변이 | unit `calltx.unit.ts` "B1 …"(자리 정리 줄들), "B1 a dead process's reservation: …"; model "앞 항목 위의 호출·`open()`은 그 항목을 정리했어야 함"; 변이 X36·X37·X38·X47 | 문장만 새로(코드는 B 묶음 그대로) |
| I40 | unit, model, 변이 | unit `calltx.unit.ts` "FABLE-G must-fix 4: …", "B1 reconcile({ deadlineMs: 60 }) …", "FABLE-G rec 6: background InvariantError -> 'warning' …"; model "I40 an entry not looked at"(`offline`/`unknown`/`not-looked-at`가 아니면 위반), 백그라운드 `warning`(`invariant`)이면 위반; 변이 X39·X40·X52·X61·X65 | — |
| I41 | unit, 변이 | unit `calltx.unit.ts` "B1 watch …" 줄들(깨우기 4줄 포함, 실제 portable `importBackup` 1줄); 변이 X45·X65·X67·X68·X69 | 사람 몫에 `resolve`·`discard`를 안 부르는 것은 코드 읽기(그런 호출이 `watch` 안에 없음) |
| I42 | unit, runtime, model, 변이 | unit `calltx.unit.ts` "FABLE-G must-fix 1: …", "FABLE-G must-fix 2: …", "FABLE-G rec 3 / 4 / 5 / 7: … open({ era }) keeps the carried era …"; runtime `checkOpened`; model `open`(같은 id 다시, 바탕 없는 `submitted`); 변이 X43·X49·X50·X53·X57; S8: `callTx`의 초 단위 TTL(unit `secondsTtl`); 변이 X96 | TTL이 2001년 뒤지만 틀린 값(예: 앱의 계산 실수)은 못 막아요 |
| I43 | unit, 변이 | unit `calltx.unit.ts` "FABLE-G rec 3 / 4 / 5 / 7: wrap() refuses a v8 handle and honours circuitIds …"; 변이 X55·X56 | 실제 v8 핸들로는 안 봄(가짜 핸들의 `era: 'v8'`). `circuitIds`를 안 주면 핸들의 회로 거부는 그대로 사라져요(권장 문서화) |
| I44 | unit, 변이 | unit `calltx.unit.ts` "FABLE-G rec 2 / 9: an undefined candidate is stored and returned (no throw after stored, I44) …"; 변이 X54 | — |
| I45 | unit, prop, model, 변이 | unit `calltx.unit.ts` "FABLE-G rec 2 / 9: … an SDK retry of submitTx is refused …", "B3 events: …"; prop `invariants.prop.ts` "I12/I13 + I45: a second submitTx of one call is refused …"; model `bsCall`(같은 호출의 둘째 `beforeSubmit`), `tx.sends > 1`; 변이 X44·X59 | `open()` 뒤 앱이 직접 보내는 횟수는 앱 몫(model은 한 번 보내는 앱만 흉내) |
| I46 | unit, runtime, model, 변이 | unit `calltx.unit.ts` "FABLE-G rec 3 / 4 / 5 / 7: … sdk.era read once (I46) …"; runtime `invariant(…'I46')`(SDK를 늦게 불러올 때); model "B8/I46 entry written with era …"; 변이 X58 | — |
| I47 | unit, runtime, model, 변이 | unit `calltx.unit.ts` "S8 I47 (T3-RESULT): a cut-off call is sent again with its journaled bytes …"; runtime `checkResend`; model `resent` 넘기기(항목·거절·단계·TTL 확인, replay protection); R7: 누름·스스로를 가림, `silent.unit.ts` 3줄; R10: `pressed.unit.ts`, devnet `refused-late.ts`; 변이 X87–X90·X157·X190–X194·X200–X211 | 실제 노드의 같은 번호 거부는 devnet에서 다시 보지 못함(ACCEPT-S8) |
| I48 | unit, vault, 변이 | unit `calltx.unit.ts` "I48 a store of another network …"; `vault.network.ts` "I48 …" 2줄(실제 vault, 시작 길); 변이 X136–X138 | 증명 도중 망이 바뀌는 순간은 시험하지 않음 |
| I49 | unit, runtime, model, 변이 | unit `silent.unit.ts` 20줄, `start.unit.ts` 4d; runtime `checkWaiting`; model `silent`·`silentLost`·`answer`·`tabs`, 연산마다 5초 한도; 변이 X149–X163·X169; devnet은 답 없는 대역 지갑으로(실제 Lace 아님) | 짓기·증명·균형 맞추기와 저장소가 답하지 않는 것 |
| I50 | unit, runtime, model, 변이 | unit `told.unit.ts`, `start.unit.ts` "I50 …", `start.kill.ts`; runtime `checkTold`, `checkTransition`(`req`, 빈 `refused`); model(체인 기록으로 따로 셈), P-press; 올림 `upgrade.rc3.ts`; 변이 X171–X189·X197–X199 | 다른 기기·지운 저장소·새로 만든 인자; 결과를 돌려주는 몇 밀리초 |
| I51 | unit, model, 브라우저, 변이 | unit `start.backup.ts` "I51 …"; model `start.backup.prop.ts`; 브라우저 `start.browser.ts` 1·4; 변이 B15–B28(`start.backup.mutants.ts`) | 파일을 저장했는지, 아직 갖고 있는지 |
| I52 | unit, model, 자식 프로세스, 브라우저, 변이 | unit `start.backup.ts` "I52 …"; model; `start.backup.kill.ts`(백업 중 SIGKILL); 브라우저 `start.browser.ts` 1·2·6·7; 변이 B1–B14 | 이 사이트의 코드, 프로필을 읽는 사람; 앱이 코드를 로그로 보내는 것 |
| I53 | unit, model, 자식 프로세스, 브라우저, 변이 | unit `start.backup.ts` "I53 …"; model; `start.backup.kill.ts`(복구 중 SIGKILL); 브라우저 `start.browser.ts` 2·3·5·6; 변이 B29–B49 | 마지막 파일 뒤의 변경; 두 기기를 함께 쓰는 것 |
| I54 | unit, runtime, model, 두 프로세스, 변이 | unit `cancel.unit.ts` 16줄, `start.unit.ts` "I54 …"; runtime `checkTransition`·`checkSubmittable`; model `cancel`; devnet `test/devnet/wider.ts`(답 없는 대역 증명 서버·지갑); 변이 X300–X313 | 지갑이 잡아 둔 코인, 실제 Lace의 창 |
| I55 | unit, runtime, model, 올림, 변이 | unit `result.unit.ts` 8줄, `start.unit.ts`·`start.backup.ts` "I55 …"; runtime `checkTransition`; model `checkResults`; `upgrade.rc3.ts` 5; devnet `wider.ts` `result`; 변이 X314–X322 | 결과를 돌려주는 몇 밀리초, 옛 판의 탭 |
| I56 | unit, runtime, prop, model, 올림, 변이 | unit `plain.unit.ts` 11절, `start.unit.ts` "I56 …"; runtime `checkTransition`·`checkDecision`; prop "I56 no private state …"; model P-plain; `upgrade.rc3.ts` 6, `upgrade.unit.ts` I56; devnet `wider.ts` `plain`; 변이 X323–X336, X338 | 새로 만든 인자, 지갑의 코인 |

## 실행 중 검사 (`src/core/invariants.ts`, 줄 번호는 0.1.1-rc1; 위 세 줄은 B 묶음 `0fdcda5`로 고침)

| 검사 | 부르는 곳 | 조건 |
|---|---|---|
| `checkTransition` | `update()` 안, 일지 쓰기 전 (B 묶음 `src/guard.ts:327`) | I12, I13(B 묶음: 원장 시대도; S7: `origin`도; S8: `refused`·`slot`·`tx`·`resent`·`passedBy`·`passedRefused`도; R5: `noResend`도; R7: `req`도, `noResend`는 다시 넘기는 쓰기에서만 지움), I35(R5: 다시 보낸 적이 있거나 `noResend`인 항목에 `refused`를 새로 적지 않음; R10: 다른 요청이 지나갈 때 `noResend`와 같은 시각으로는 적음), I50(R7: 빈 `refused`는 `landed` 표시에만) |
| `checkSubmittable` | 노드에 넘기기 직전, 일지를 다시 읽고 (B 묶음 `src/guard.ts:667`); `open()`이 항목을 적은 뒤 (`:1049`, 그 앞 `invariant(…'I3')` `:1048`) | I3, I4, I21(번호가 16진수) |
| `checkDecision` | `decide` 직후, 저장·삭제 전 (B 묶음 `src/guard.ts:463`) | I1, I2, I7, I8, I14(S7: block 1 ①②③도; S8: block 1 없는 인덱서의 답은 보인 착지의 저장만), I27, I37, I35(S8: `passedBy` 항목의 저장, `passedBy`·`passedRefused` 항목의 "이미 저장됨" 지우기 금지) |
| `assertJournalable` | `callTx`의 바탕(빌드 전)·후보(`built` 전), `settle`의 저장 상태(`conflict`로), `resolve({ set })` (`src/core/codec.ts`) | I26 (던지는 것은 `JournalValueError`, `InvariantError` 아님: 제출 전이라 항목을 지움) |
| `invariant(…'I5')` | 저장 뒤 다시 읽어 해시 비교, 삭제 전 (settle `src/guard.ts:381`, resolve `:649`) | I5 |
| `checkStoreScope` | `ps.set`과 I5 다시 읽기 뒤 (`src/guard.ts:259`, settle·resolve 둘 다). 읽기·쓰기 직전과 제출 직전 확인은 `scopeHere()`라 `InvariantError`가 아님 | I28 |
| `checkCleanupClaim` | `remove` 실패 뒤 다시 읽고 `kept`라고 말하기 전 (`src/guard.ts:312`), 잠금을 잃은 뒤 저장한 항목을 남길 때 (`:331`), S7: `callTx`가 제출 뒤 `kept`라고 말하기 전 (`confirmKept`) | I31 |
| `checkForce(e, era, answer, margin)` | `discard(key, { force })`의 삭제 직전, `stuckReason(e) = null`인 항목만 (G 고침 `src/guard.ts:1109`) | I38(S7: 답의 block 1이 항목의 `origin`과 같음; S8: block 1 없는 인덱서의 답이면 era·`origin` 비교를 놓음) |
| `checkOpened(durable, want)` | `open()`이 돌려주기 직전, 다시 읽은 항목에 (`opened: false` 길 `src/guard.ts:1181`, 새로 쓴 길 `:1193`) | I42 ① |
| `invariant(…'I46')` | SDK를 늦게 불러올 때, 예약 전 (`src/guard.ts:680`) | I46 |
| `checkResend(e, info, again, by)` | 일지의 바이트를 다시 넘기기 직전, 횟수를 적기 전 (S8 `src/guard.ts` `resend`; R7·R10: 같은 요청의 누름인지, 마지막 넘기기가 거절됐는지, 한도) | I47 |
| `checkTold(marks)` | `callTx`의 바이트가 나가기 직전과 `open()`이 돌려주기 직전, 일지를 다시 읽고 (R7 `checkUntold`, `holdUntold`일 때만) | I50 |
| `checkTaken(open)` | `callTx`의 바이트가 나가기 직전, 일지를 다시 읽고 (`checkUntold`) | I174 |
| `checkWaiting(held)` | 지갑·블록을 기다리기 직전: 넘긴 뒤(`afterHandOver`), 자리의 앞 호출을 다시 보낸 뒤(`waitAgain`) (R5) | I49 2 |
| `invariant(…'I35')` | 항목을 옆으로 옮기기 직전 (S8 `moveAside`) | I35·I6(옮기는 것은 제출 뒤 단계인 자리의 항목 중 거절된 것, R7: 또는 다른 요청의 I50 표시뿐) |
| `checkSeen(e, storedHash, seen, action, status?)` | `resolve`의 잠금 안, 재판정 뒤·저장 전 (`src/guard.ts:634`, 체인 상태까지), `discard`의 삭제 전 (`:702, 719`, id만; G 고침: `DiscardOptions.storedHash`를 주면 그것도) | I32 (가)(나) |
| `checkLandedDrop(action, status, allowLanded)` | `resolve`의 잠금 안, `checkSeen` 바로 뒤·삭제 전 (A16 고침, `src/guard.ts` `resolveLocked`) | I32 (다): `SucceedEntirely` 위의 `drop`은 `allowLanded`일 때만 |

어기면 `InvariantError`(`id` 칸에 조건 ID)를 던져요. `callTx`의 예외 처리는 `InvariantError`를 받으면 일지를 지우지 않고 그대로 다시 던져요(`src/guard.ts:527`). 남은 항목은 다음 `reconcile`이 체인을 보고 정해요. G 고침: `reconcile()`은 모든 항목을 본 뒤 그 `InvariantError`를 던지고 `err.results`에 그 회차 결과(그 항목은 `offline`, `reason: 'invariant'`)를 실어요. 기한 뒤 백그라운드에서 난 것은 `warning` 사건(`code: 'invariant'`)과 `watch`의 `onError`로 나가요(I40). 비용은 호출마다 일지 읽기 1번(제출 직전)과 저장 상태 읽기 1번(저장 뒤, `resolve`도)이에요.

## 무작위 시나리오가 만드는 것 (model)

비공개 상태 둘(`a`, `b`), 가짜 SDK·노드·저장소, 실제 `indexerChain` + 가짜 GraphQL 인덱서(1초 블록, 높이·해시·제네시스). 단계는: 호출(착지·안 들어감·FailEntirely·FailFallible·FailEntirely 뒤 같은 바이트 착지, 바로·늦게·TTL 순간에 착지, 지표 지연 0~60초, 노드 거절·전송 오류 전후·지갑 재시도 1010, TTL 없음, 번호 둘), 체인 시간 진행, TTL 근처로 이동, 인덱서 내림/올림, 인덱서 따라잡기(`catchup`), `reconcile`, 동시 `reconcile` 둘, `callTx`+`reconcile` 동시, `resolve`(store·drop·set), 깨끗한 재시작, 망 초기화, `discard`, 앱이 직접 상태 쓰기, 일지 손상(`damage`: 번호 없앰·16진수 아닌 번호·TTL 없앰·깨진 TTL), `discard(…, { force: true })`, 계정 전환(`account`: 시나리오 3개 중 2개는 `scope`를 주고, 계정 A·B가 저장소를 따로 가진 채 같은 일지를 씀, I27), 다른 계정 항목에 `resolve`·`discard`(`xresolve`). 어느 연산이든 17군데 중 한 곳에서 "영원히 멈추고 프로세스 죽음" 또는 9군데 중 한 곳에서 예외로 끊어요. 매 단계 뒤 위 조건을 보고, 끝에 I24 마무리와 I21 마무리(남은 항목마다 사람 몫의 길로 지워지는지)를 해요. 기본 3000개, 약 3초. `FC_RUNS`, `FC_SEED`로 늘리거나 재현하고, `FC_ONLY=model`이면 model만 돌아요.

model이 실제로 잡는지 코드를 일부러 망가뜨려 확인했어요(그때만 `checkDecision`을 끄고): TTL 전에 버리기, 여유 0, 덮어쓰기, 답 없을 때 버리기, FailFallible·FailEntirely 저장, 다른 망 버리기, 저장 전 삭제, `submitting` 쓰기 빼기, 전송 오류 뒤 버리기, `update` 순서 되돌리기, 착지 안 한 `resolve`, 같은 망 `discard`. 모두 잡았어요. `resolve`의 "체인 못 물음" 검사와 TTL 검사 줄은 지워도 다른 줄이 막아서 겉으로 달라지지 않아요(두 겹).

**B 묶음에서 더한 것(`7254dbe`):** 시대 생성기와 속성 "I37 across eras" 2개. `PendingCallError.settled` 확인(I17·I25·I31·I32; B1 자리를 정리해 비웠으면 자리를 잡음). 앞 항목 위의 호출·`open()`은 그 항목을 정리했어야 함(`settled` 사건). I34 잠금을 잃은 뒤 `create` 없음. B3 `beforeSubmit`은 지속된 `submitting` 위에서만, 제출마다 그 앞에 하나. 모든 결과의 `settlesAfter` = TTL + 여유. 새 단계 `reconcileA`(한 정리가 멈춘 사이 `signal` 멈춤), `open`(+ 앱이 직접 제출), `era`(올림·되돌림, 다른 시대에 눈먼 인덱서를 섞어도 I1 지킴, 시대를 넘은 버림 없음). 마무리는 시대가 다른 항목을 `force` discard로 비워요. `LOSE_POINTS`에 `remove:after`. B 묶음 고정 시나리오 11개.

**0.1.1-rc1에서 더한 것(MASTER-PLAN A9):** 계정 전환을 호출 **도중**에도 넣어요(`observe`·`psget`·`set` 앞뒤·`remove` 앞·guard의 `scopeNow` 안·증명 중 `prove`·`submitting` 기록 뒤). 저장소는 "지갑을 따라가는 저장소 + `scopeNow`"와 "계정에 묶인 저장소"(4개 중 1개)를 섞고, 제출자도 프로세스마다 묶이거나 따라가요. 따라가는 제출자가 다른 계정으로 보낸 호출은 위반이에요. 단 전환이 guard의 마지막 확인 뒤(`scopeNow` 안, `submitting` 기록 뒤)면 I28-1b 남은 창으로 따로 세요. 결함 주입: `remove`가 지우기 전·뒤 던짐, `removed: true`로 던짐(`remove:flagged`), `release` 던짐, 일지 `get` 한 번 던짐. 프로세스 간 잠금을 작업 도중 빼앗김(I34). 앞선 결과가 보여 준 `seen`으로 `resolve`·`discard`(`drop` 포함), 저장값을 호출 전 값으로 되돌리는 `restore`(I32 조임). 이 계정 항목을 읽을 수 없게 만들었다 고침(`corrupt`), 그 항목의 읽기가 모두 `EIO`(`eio`, I33 나). 고정 시나리오: 계정 전환 6 + 올림 3 + 오래된 결정 2 + rc1 9(stale `drop`, 꾸민 `seen`, 읽을 수 없는·`EIO` 항목, 증명 중 전환). 새 속성 P-intent(누적형 계약에서 README 규칙대로만 다시 요청하는 모의 사용자 N번 의도 → 체인 N = 기기 합계 N, 일지 0). `npm test`는 3000개씩 돌리고, `FC_RUNS=30000`에서 위반 0이었어요(model 30000개 35.6초, P-intent 30000, I21 force 30000; 커밋 `f34127f` 메시지의 기록이고 따로 로그 파일은 없어요).

**S7에서 더한 것(적대적 E2E 2026-12-21):** 가짜 인덱서가 block 1(`b1`)을 답하고 `identity()` 질의를 받아요. 새 단계 `recreate`(같은 제네시스로 망을 다시 만듦: 새 block 1, 옛 인스턴스의 거래는 안 보임, I14). 다른 인스턴스 항목도 `discard` 없이 사라지면 위반, 마무리는 `discard`로 비움. 노드 종류 `refused`(지갑이 도착 전 `Rejected`: `wasNotSent` 참, `cause.code = 'Rejected'`, 그 항목이 안 남음)·`disconnected`(도착 뒤 `Disconnected`: `wasNotSent` 거짓). 끊는 곳 `put:submitted:wipe`(F2: 그 쓰기에서 일지 폴더가 사라짐; `kept`는 그 항목이 있을 때만, 없으면 `unknown` 허용). 고정 시나리오 3개(`recreate` 뒤 TTL 지나 `reconcile`, 지갑 거절 뒤 다음 호출, `recreate` 뒤 인덱서가 block 0으로 물러난 사이 `force`: 이 모델이 찾은 반례). P-intent는 폴더 삭제를 뺐어요(손실을 사용자가 규칙으로 막을 수 없어서). 속성 쪽: 생성기에 `origin`(항목)·block 1(답), 새 속성 `I14 another instance of the network (block 1) …`, `checkDecision` 거부 사례 14개(I14 4개 더함).

**G 고침에서 더한 것(`39b1e63`):** I38(`force:cross-era`: 시대만 다른 항목의 `force`는 체인 시간 > TTL + 여유일 때만), I40(안 본 항목은 `offline`·`journal: 'unknown'`·`reason: 'not-looked-at'`, 백그라운드 `warning`(`invariant`)은 위반), I42(`open()`이 돌려주면 지속된 항목이 이 호출을 덮음, 같은 id 다시 열기, 바탕 없는 `submitted`는 거부), I45(호출마다 `beforeSubmit` 하나, 노드에 한 번), I46(항목의 era = 이 프로세스 guard의 era, 또는 `open({ era })`로 준 값), 결과마다 `reason`이 판정표와 맞는지. 필수 1–4의 재현은 고정 시나리오로 들어갔어요. `npm test`의 3000개는 돌았고(ok), **30000개는 아직 안 돌렸어요.**

**S8에서 더한 것(적대적 검토 2026-12-22, T3-RESULT):** 노드 종류 `relayRefused`(지갑이 넘긴 뒤 `Rejected`: 그 거래는 착지할 수 있음). 지갑 거절이면 항목이 `refused`로 남아야 하고(적지 못했으면 `CallNotStoredError`, "안 보냄" 아님), 거절된 항목이 착지로 보이는데 다음 호출의 바이트가 나가면 위반(I35/S8). 옆 항목(`sideKey`)은 키 검사(I6)에서 빼고 세고, 옆 항목 `create`는 자리의 거절된 항목과 같아야 해요. 가짜 SDK가 `txBytes`·`fromBytes`를 줘서 `reconcile()`·B1이 다시 보내요(I47): 다시 보낸 넘기기마다 항목·거절·단계·TTL을 보고, 이미 들어간 사본은 replay protection으로 한 번만 세요(체인 합계 = 기기 합계는 그대로). 노드가 거부한 것·지갑이 거절한 것은 다시 보내도 다시 거부돼요. P-intent는 거절된 호출이 늦게 착지해 생긴 `conflict`를 사람 몫으로 넘기고(`resolve('drop', { allowLanded })`), 그 착지 수를 결과 합계에서 빼요. 모델이 찾은 반례 넷을 고쳤어요: 옆으로 옮긴 뒤 잠금을 잃었는데 새 항목을 만듦(I34), 한 `reconcile()` 안에서 옆 항목의 `conflict`가 뒤의 저장으로 낡은 해시를 실음(자리 먼저 정리), 같은 일로 자리의 `undecidable`이 낡은 해시를 실음(30000개, seed 1719129635: 앞 결과를 다시 정리, 고정 시나리오로 넣음), 다른 시대의 거절된 항목을 눈먼 인덱서의 빈 답으로 옆으로 옮김(I37, seed -1658283551, unit으로 넣음). 그 뒤(I35 8) 판정 속성에 `passedBy`·`passedRefused`를 섞고, 바이트가 나갈 때 옆의 열린 거절된 항목과 자기 항목의 표시, 다시 보내기 전의 옆 확인, 결과의 `stored`·"이미 저장됨" 금지를 봐요. P-intent의 끝 검사는 "체인 − 의도 ≤ 넘겨진 거절 수 ∧ 사람에게 간 착지 ≥ 그 차"로 바꿨어요(둘 다 사람에게 갈 수 있어서). 모델의 후보는 꼬리표가 달라 같은 후보를 만들지 못해서, 같은 후보의 조용한 이중 착지 자체는 unit과 인수 탐침이 봐요.

**R5에서 더한 것(ACCEPTANCE-RC3-R2):** 지갑이 답하지 않는 노드 종류 `silent`(넘긴 뒤 답 없음)·`silentLost`(안 나가고 답 없음), 다시 보내기의 답 `again`(거절·넘긴 뒤 거절·답 없음·오류), 단계 `answer`(답하지 않던 지갑이 이제 답함: 받음·거절·오류·다른 번호, 다른 정리가 도는 동안에도)와 `tabs`(두 탭), `damage: noOrigin`(I14 이전 판이 적은 항목). 새 검사: 연산마다 5초 안에 끝남, 늦은 답이 바꿔도 되는 것은 `noResend`와 번호뿐, `refused`가 새로 적히면 그 단계의 부른 쪽이 거절을 들었어야 함(CE1), 도는 호출의 바이트를 다시 보내면 위반. 예외를 좁혔어요: `untold`는 다시 만든 그 인스턴스에서만(I14 R5), `racedAway`(동시 `reconcile()`이 지운 항목)는 `callTx`가 `kept`라고 **먼저** 말하고 그 뒤에 지워졌을 때만. 끊김(`crash`)도 고쳤어요: 죽은 프로세스는 이제 하던 일이 모두 멈춰요(예전에는 멈춘 자리의 약속만 멈춰서, 지갑의 답을 안 기다리는 새 코드에서는 "죽은" 호출이 계속 돌았어요).

**R7에서 더한 것(2026-12-23):** 모든 시나리오를 `holdUntold` 켬·끔 둘로 돌려요. 단계마다 요청(인자 `yes`·`no`·모름, 회로 둘)이 있고, "알렸다"를 모델이 스스로 셈해요(누름의 결과, 멈춘 누름, `acknowledge()`). 새 검사: 들어갔고 아무도 못 들은 같은 요청 위로 바이트가 나가면 위반(I50, 일지가 아니라 모델의 체인 기록으로), 표시의 모양, 다른 요청이 멈추면 위반, 지문이 바뀌면 위반, 다시 보내기를 누름·스스로로 갈라 봄(I47). 새 손상 `noReq`(옛 판의 항목). 새 속성 **P-press**. 이 모델이 고친 코드에서 찾은 것 여섯: ① 표시를 지운 직후 잠금을 잃은 누름이 아무 말도 안 함 ② 기다리던 호출이 다른 탭이 남긴 표시 위에 `submitted`를 씀 ③ 앞 넘기기에 온 늦은 거절을 마지막 넘기기의 답으로 읽음 ④ `open({ id })`가 표시의 id를 다시 쓰면 둘째 호출을 잃음 ⑤ 표시를 못 적었는데 `landed-untold`라고 함 ⑥ 비교할 수 없는 누름이 다른 두 요청의 표시를 다 지우고 하나만 말함(30,000회 seed 201에서만 나왔어요).

**R10에서 더한 것(2026-12-23):** 단계 `refusedThen`: X를 넘기고 지갑이 거절(호출 중, 끝난 뒤, 다시 보낸 뒤)한 다음, 사이에 다시 시작·`reconcile()`을 끼우고 X나 다른 Y를 눌러요. 모델은 거절을 일지가 아니라 자기 지갑 기록(마지막 넘기기의 답)으로 셈해요. 새 검사: 거절된 바이트가 같은 요청의 누름이 아닌 까닭(다른 요청, 모르는 요청, `reconcile()`, `watch()`)으로 나가면 위반, 다른 요청이 지나갈 때 `refused = noResend`가 아니면 위반, 결과의 `earlier`에 앞 요청이 없으면 위반.

## 아직 기계로 보지 않는 것

- 다른 **프로세스** 둘의 동시 정리: T10 2차부터 같은 파일 일지 폴더면 2proc가 봐요(3경우 × 50회 × 씨앗 2개, 50/50). 남는 것은 다른 일지 폴더·`hold` 없는 직접 만든 저장소, 다른 호스트(NFS)의 잠금 한도, 잠금 깨기 3자 경합(I2·I9·I18 남은 틈). 3개 이상 프로세스는 시험하지 않았어요.
- 파일 일지의 실제 전원 차단(I3): fsync 순서는 unit이 보지만, 디스크에 닿는지는 OS 전제. 디렉터리 fsync를 못 하는 플랫폼에선 rename이 사라질 수 있음.
- 노드 거절 문구 판정(I1). 거절과 전송 오류가 같은 길이라 오류 문장 말고는 영향 없음.
- 인덱서가 부하 분산기 뒤 높이가 다른 복제본일 때의 읽기 순서(I1 남은 틈). 이런 인덱서로는 시험하지 않았어요. 인덱서의 두 전제(블록과 거래를 함께 넣음, 높이 단조)는 실제 인덱서 하나씩으로 시험했어요: Preview 8/8(rc5 조회, 구간·호출 정보 검사 P5 포함, `test/logs/indexer-live-F5.txt`; 앞선 7/7 `test/logs/indexer-live.txt`), 로컬 devnet 8/8(`test/logs/indexer-live-devnet-F5.txt`; 두 망의 제네시스가 다름은 `test/logs/indexer-live-devnet.txt`).
- (I16의 IndexedDB 쪽은 이제 실제 Chromium 시험 `test/browser/plaintext.ts`가 봐요: C-B3, `test/logs/browser-plaintext-F5.txt`.)
- I1의 확정 전제(인덱서는 확정된 블록만 넣음): 인덱서 코드 읽기로만 확인(I1 "전제").
- I21: 인덱서가 뒤처진 동안 깨진 TTL 항목을 `force`로 지우는 경우(사람이 고르는 손실, 원리적으로 증명 불가).
- 실제 디스크 `EIO`(I30·I31·I33): 시험은 `node:fs`나 해제 함수를 감싸 오류를 주입해요. 실제 디스크 오류는 만들지 않았어요.
- 오래 멈춘 프로세스의 밀리초 창(I34): `held()` 확인과 `ps.set` 사이에 `holdStaleMs`보다 오래 멈췄다 깨어나는 경우는 시험하지 않아요(지원 범위의 끝). 판정 뒤·`ps.set` 앞에서 멈춘 프로세스는 실제 두 프로세스로 돌렸어요(`test/logs/twoproc-A15-file.txt`: 네 자리 × 5번, 깨어난 쪽의 쓰기 0·삭제 0).
- I28-1b 남은 창: 제출 직전 `scopeNow` 확인과 지갑의 실제 서명·제출 사이의 전환. 모델은 세기만 하고 막지 못해요(지갑 몫). Lace는 확인 안 함.
- Node `worker_threads`(G 권장 10): 한 프로세스의 두 워커는 서로를 "같은 pid, 다른 실행 = 죽은 주인"으로 봐서 살아 있는 워커의 `hold`를 깰 수 있어요. I34가 제출·저장 직전에 막지만 **지원 범위 밖**이에요. 시험하지 않아요.
- I43의 실제 v8 핸들, I37·I38의 실제 ledger-v10 SDK: 가짜 SDK·가짜 핸들의 `era` 값으로만 봐요.
- I36 앱 전제(형식 번호, 시작 순서, 일지 이름 유지): guard 밖의 앱 규칙이라 기계로 못 봐요. 전제를 어긴 틈은 unit "I36 …"이 재현으로 남겨요.
- S7 I14: 실제 devnet `down` + `up` 뒤 block 1 해시가 바뀌는지는 이 갈래에서 다시 만들지 않았어요(다른 갈래가 같은 devnet을 써서). 근거는 실행 중인 devnet의 읽기(block 0 시각 2025-08-05 고정, block 1 시각 = 체인 시작 시각)와 적대적 E2E의 관찰(다시 만든 뒤 제네시스 같음)이에요. 다음 devnet 시험에서 `{ block(offset: { height: 1 }) { hash } }`를 다시 만들기 전후로 비교해야 해요.
- S7 I35: 실제 Lace가 `submitTransaction`에서 `Rejected`·`PermissionRejected`를 던지는지는 확인 안 했어요(적대적 E2E도 미확인). 판정은 `dapp-connector-api` 4.1.0의 `ErrorCodes` 형식에 기대요.
- S8 I35: 지갑이 넘긴 **뒤** 거절이라고 답하는 실제 지갑은 확인하지 않았어요(REPORT §1은 앱의 재시도 감싸개로 재현). 그 거래가 다음 호출의 마지막 확인 뒤 착지하면 둘 다 착지하고 사람 몫의 `conflict`가 돼요(I35 S8 남은 틈).
- S8 I47: 같은 바이트를 두 번 넘겼을 때 실제 노드가 두 번째를 거부하는지는 공유 devnet에 닿지 못해 이 갈래에서 다시 보지 않았어요([gate3/ACCEPT-S8.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-S8.md)). 가짜 노드와 원장 규칙(한 번호는 한 번 적용)에 기대요.
- R5 I49: 실제 Lace가 답하지 않는 경우는 인수 2회차가 봤고, 고친 코드로는 답하지 않는 **대역 지갑**을 붙인 devnet에서만 봤어요. 실제 Lace로 다시 보지 않았어요.

## 변이 목록 (0.1.1에서 더한 것, `test/mutants.ts`)

이름 붙은 망가뜨리기 12가지(M1–M12)는 위 "무작위 시나리오" 절이에요. X 번호는 덤 시험이에요. CI(`.github/workflows/ci-call-guard.yml`)는 "named 12/12"와 "extra probes 77/77"을 요구해요(43c3694 기준; db4f162 때는 73/73). 덤은 B 묶음에서 X36–X48 13개를 더해 43 → 56, G 고침에서 X49–X65 17개를 더해 73개가 됐어요. A16·`watch` 고침(2026-12-21)에서 X66–X69 4개를 더해 덤은 77개예요. 적대적 E2E 고침(S7, 2026-12-21)에서 X70–X80 11개를 더해 덤은 **88개**예요. **CI의 `77/77` 줄(과 잡 이름의 "77 extra probes")은 `88/88`로 고쳐야 해요**(이 문서 갈래 밖, 조정자 몫). S7에서 X9·X27은 고친 코드에 맞게 자리만 옮겼어요(뜻은 같음). M12·X27·X39·X43은 고친 코드에 맞게 자리만 옮겼어요(뜻은 같음). 적대적 검토 고침(S8, 2026-12-22)에서 X81–X103 23개를 더해 덤은 **111개**예요(X97–X101은 REPORT §3의 손 변이 H1·H8·H9·H6·H5b와 같은 패치), 이어 이중 착지(I35 8)에서 X104–X110 7개를 더해 덤은 **118개**예요. **CI의 `88/88` 줄(과 잡 이름의 "88 extra probes")은 `118/118`로 고쳐야 해요**(`.github/`는 이 갈래 밖, 조정자 몫). S8에서 X70은 바뀐 거절 길(`refusedCall`)에, X71은 좁힌 `walletRefused`에 다시 자리를 잡았고, M8·X9·X26·X29·X36·X37·X43·X44·X74·X80은 고친 코드에 맞게 `alt` 자리를 더했어요(뜻은 같음; M8·X44는 `passedRefused`를 같이 적는 쓰기에 둘째 `alt`, X84는 `recheckAside`가 열린 키를 돌려주게 되어 `alt`). `784ed57` 전체 실행에서 살아남은 X29·X88·X103은 S8 코드 때문에 비어 버린 변이였어요: X29는 두 읽기(본 고리·다시 정리 고리)를 다 깨게, X88은 `settle`의 다시 보내기 문도 거절된 항목에 열게 고쳤고, X103에는 unit "… I32 (S8): one reconcile settles the slot first …"를 더했어요([gate3/ACCEPT-S8.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-S8.md) 4절). 독립 인수 고침(ACCEPTANCE-RC3)에서 X111–X135 25개, R4에서 X136–X148 13개를 더해 덤은 **156개**예요. R5(I49)에서 X149–X170 22개를 더해 덤은 **178개**예요. CI는 `178/178`을 요구해요(위의 옛 수는 그때의 기록). R5에서 M9·X25·X32·X36·X37·X43·X70·X79·X88·X100·X111·X126·X128은 바뀐 코드에 맞게 자리를 옮겼어요(뜻은 같음). 0.1.1에서 더한 것:

| 번호 | 조건 | 망가뜨리는 것 |
|---|---|---|
| X22 | I29 | `otherScope`를 옛 정의로(`scope` 없는 항목을 `scope` guard가 예전처럼 정리) |
| X23 | I28 | `ps.set` 직전 `scopeNow` 확인 빼기 |
| X24 | I28 | `ps.set`·I5 다시 읽기 뒤 확인 빼기(`checkStoreScope` 호출 둘) |
| X25 | I30 | 잠금 해제 오류가 결과를 덮음(0.1.0의 `finally`) |
| X26 | I31 | 삭제 실패를 다시 읽지 않고 `kept`라고 말함 |
| X27 | I32 | `resolve`·`discard`의 `seen.id` 확인 빼기(`checkSeen` 호출도) |
| X28 | I32 | `resolve`의 `storedHash` 확인 빼기(`checkSeen` 호출도) |
| X29 | I33 | `reconcile`의 잠금 안 재조회 오류를 "없음"으로 |
| X30a | I33/I9 | `FileJournalStore.put`이 id를 못 읽는 항목을 이 호출의 것으로 보고 덮어씀 |
| X30b | I33/I9 | `FileJournalStore.remove(key, id)`가 id를 못 읽는 항목을 지움 |
| X30c | I33/I9 | `MemoryJournalStore`가 `put`·`remove(key, id)`의 읽기 실패를 삼킴 |
| X30d | I33/I9 | `IndexedDbJournalStore`가 `#id` 없는 상자를 이 호출의 것으로 봄 |
| X30e | I33/I6 | `FileJournalStore.put`이 빈 파일(진행 중인 남의 `create`)을 덮어씀 |
| X30f | I30 | 해제에 실패한 자기 잠금을 버려진 것으로 보지 않음 |
| X30g | I30 | `hold` 해제 실패 때 토큰을 버려진 목록에 넣지 않음 |
| X30h | I30 | 작업 잠금 해제 실패 때 토큰을 버려진 목록에 넣지 않음 |
| X30i | I31 | 지운 뒤 폴더 동기화 실패를 `removed` 표시 없이 던짐 |
| X31 | I34 | `ps.set` 직전 `held()` 빼기 |
| X32 | I35 | 제출 뒤 오류에도 `wasNotSent` 표식 |
| X33 | I32 (가) | `resolve('drop')`의 `storedHash` 확인 빼기(`checkSeen`의 `drop` 비교도) |
| X34 | I32 (나) | `resolve`의 재판정 빼기(`checkSeen`의 (나) 조건도) |
| X35 | I28-1b | 제출 직전 `scopeNow` 확인 빼기 |
| X36 | I1/B1 | 자리의 앞 항목을 판정 없이 지우고 새 호출 진행(착지한 앞 호출의 후보를 잃음) |
| X37 | I34/B1 | 자리 정리 판정이 잠금 상실을 보지 않음(다른 프로세스가 잡은 뒤에도 저장·삭제) |
| X38 | I34/B1 | 자리를 정리한 뒤 잠금 확인 빼기(잠금을 잃은 뒤 새 항목을 만듦) |
| X39 | I23/B1 | `reconcile`이 멈춘 뒤에도 남은 항목을 판정(보지 않은 항목이 `offline`이 아님) |
| X40 | I31/B1 | 멈출 때 정리 중이던 항목을 `journal: 'kept'`로 알림(백그라운드에서 지워질 수 있는데) |
| X41 | I22/B1 | 멈춘 뒤 백그라운드 정리가 끝나도 `settled` 사건 없음 |
| X42 | I37 | 다른 원장 시대의 빈 답·`FailEntirely`로 삭제 |
| X43 | I6/I9/B7 | `open()`이 자리를 잡지 않고 있던 항목을 지운 뒤 씀 |
| X44 | I22/B3 | `beforeSubmit`을 `submitting` 기록 전에 보냄 |
| X45 | B1 | `watch`가 `pending` 항목을 다시 묻지 않음 |
| X46 | B8/I37 | 새 항목에 원장 시대를 적지 않음(v10으로 만든 항목이 v9로 읽힘) |
| X47 | I22/B1 | 자리를 정리할 때 `settled` 사건 없음(조용한 삭제) |
| X48 | I34 | 첫 `create` 전 잠금 확인 빼기(잠금을 잃은 뒤 예약을 씀) |
| X49 | I42/I3/I4 | `open({ id })`이 id만 같으면 같은 호출로 받음(다른 거래가 일지 없이 나감, 필수 1) |
| X50 | I42/I2 | `open({ phase: 'submitted' })`을 바탕 없이 받음(지금 저장값을 바탕으로, 필수 2) |
| X51 | I38/I21 | era만 다른 멀쩡한 항목을 TTL + 여유 전에 `force`로 지움(필수 3) |
| X52 | I40/I31 | 기한에 걸려 안 본 항목을 `journal: 'kept'`라고 함(필수 4) |
| X53 | I42 | `open()`이 초 단위 TTL을 받음(1970년으로 읽혀 바로 `dropped`) |
| X54 | I44/I31 | `stored` 뒤 결과 조립이 `undefined` 후보에서 던짐(`decode(encode(undefined))`) |
| X55 | I43 | `wrap()`이 다른 era 핸들을 받음 |
| X56 | I43 | `wrap()`이 `circuitIds` 밖 회로도 보냄 |
| X57 | B8/I37 | `open()`이 옮겨 온 era를 버리고 guard의 era로 적음 |
| X58 | I46 | `eraNow`가 SDK의 era를 그때그때 읽음(만든 뒤 바뀐 era로 적고 판정) |
| X59 | I45 | SDK의 두 번째 `submitTx`를 받음(`beforeSubmit` 두 번, 두 번 보냄) |
| X60 | I20 | 이 실행 자신의 제출 전 잔여물을 살아 있다고 봄(`maxBuildMs` 동안 `busy`) |
| X61 | I40 | 기한 뒤 백그라운드 `InvariantError`를 `offline` 사건으로만 냄(`warning`·`onError` 없음) |
| X62 | I32 | `discard({ storedHash })`를 비교하지 않음 |
| X63 | reason | TTL 전 `FailEntirely`에 `reason: 'not-on-chain'`(화면이 실패를 "아직 안 보임"으로 앎) |
| X64 | B1/I38 | era `undecidable`에 `PendingCallError`가 "resolve()로 정하라"고 안내 |
| X65 | B1/I40 | `reconcile`이 `InvariantError`로 끝나면 `watch`가 다른 결과를 `onChange`에 안 줌 |
| X66 | I32 (다)/I36 | `resolve('drop')`이 착지한(`SucceedEntirely`) 호출의 후보를 `allowLanded` 없이 지움(A16-U3b; `checkLandedDrop`도 같이 뺌) |
| X67 | B1/I41 | 잠금이 바빠 거절된 `callTx`(`settled` 없는 `PendingCallError`)가 `watch`를 깨우지 않음 |
| X68 | B1/I41 | 호출 안에서 난 `settled` 없는 `PendingCallError`(자리를 다른 프로세스가 쓰는 중 등)가 `watch`를 깨우지 않음 |
| X69 | B1/I41 | 앱이 직접 부른 `reconcile()`(portable `importBackup`)의 열린 결과가 쉬는 `watch`를 깨우지 않음 |
| X70 | I35 | 지갑이 `submitTx` 안에서 거절(`Rejected`)해도 "안 보냄"으로 읽지 않음(F1; S8: 거절 표시·보관 없이 보낸 호출처럼 정리) |
| X71 | I35/I1 | 지갑 오류의 `code`가 무엇이든 거절로 읽음(`Disconnected`: 넘겼을 수 있는데 "안 보냄") |
| X72 | I31 | `callTx`가 일지 항목을 다시 읽지 않고 `kept`라고 말함(폴더가 지워져 항목이 없는데, F2) |
| X73 | I14 | 같은 제네시스의 다른 인스턴스(block 1이 다름)를 같은 체인으로 판정(B1: 옛 체인에 착지한 후보를 `dropped`로 지움) |
| X74 | I14 | block 1을 주지 않은 답으로 block 1을 적은 항목을 판정 |
| X75 | I14 | `callTx`가 새 항목에 block 1(`origin`)을 적지 않음 |
| X76 | I14 | `origin` 없는 옛 항목에 block 1 시각 규칙을 쓰지 않음(TTL+여유 뒤에 생긴 체인에서 `dropped`) |
| X77 | I14/I24 | R2가 block 1을 묻지 않음(`origin` 있는 항목이 끝내 `offline`) |
| X78 | I14/I21 | `discard()`가 다른 인스턴스의 항목을 지우지 못함(나갈 길 없음) |
| X79 | I35 | 보냈을 수 있는 submit 오류(`Disconnected` 등)가 `CallNotStoredError.cause`에 없음 |
| X80 | I14/I21 | block 1이 아직 없는 답(같은 체인의 인덱서가 0번부터 다시 맞추는 중)을 다른 인스턴스로 봄(`foreign`: `discard`·`force`가 이 체인에서 정할 수 있는 항목을 지움) |
| X81 | I35 | REPORT §1: 지갑이 거절하면 항목을 지우고 "안 보냄"(넘긴 뒤 거절이면 다음 호출과 둘 다 착지) |
| X82 | I35 | 거절된 호출이 자리 정리에서 착지(`stored`)로 정리돼도 다음 호출을 보냄 |
| X83 | I35 | 옆으로 옮긴 거절 호출을 다음 `callTx`가 먼저 묻지 않음(`checkAside` 빼기) |
| X84 | I35 | 보내기 직전에 옆으로 옮긴 거절 호출을 다시 묻지 않음(`recheckAside` 빼기: 빌드 중 착지해도 보냄) |
| X85 | I35/I1 | 착지가 안 보인 거절 호출을 옆으로 옮기지 않고 지움(TTL 전에 늦게 착지하면 아무도 안 봄) |
| X86 | I35/I1 | "Invalid Transaction"·`1010:` 꼴이 아닌 1010(시간 초과 1010 ms)도 노드 거절로 읽음(오류가 "노드가 거절"이라고 잘못 말함) |
| X87 | I47 | T3-RESULT: 일지의 바이트를 TTL 전에 다시 보내지 않음 |
| X88 | I47/I35 | 지갑이 거절한 호출도 다시 보냄(`checkResend`의 거절 줄도 뺌) |
| X89 | I47 | 다시 보내기 횟수 한도(`RESEND_MAX`) 없음 |
| X90 | I47 | 다시 보낼 바이트를 확인하지 않음(`checkResend` 호출 빼기) |
| X91 | I31 | REPORT §2 마: 재시작 뒤 못 여는 일지(소금 파일이 없어지거나 바뀜)에도 `kept` |
| X92 | I31 | REPORT §2 마: 일지에 이 호출의 옛 사본(`reserved`·`built`)이 있어도 `kept` |
| X93 | I14 | REPORT §2 아: block 1 없는 인덱서(머리는 500)로도 `callTx`가 보냄 |
| X94 | I14/I1 | REPORT §2 아: block 1 없는 인덱서의 빈 답으로 TTL 뒤 `dropped`(`checkDecision`의 같은 줄도 뺌) |
| X95 | I14/I38 | REPORT §2 아: block 1 없는 인덱서에서 `force` 길이 없음(나갈 길 없음) |
| X96 | I42/I1 | REPORT §2: 앱의 `inspect`가 준 초 단위 TTL을 1970년으로 적음 |
| X97 | I4 | REPORT §3 H1: `loadSdk().inspect`가 실제 원장 거래의 TTL을 초로 줌 |
| X98 | I4/I21 | REPORT §3 H8: `loadSdk().inspect`가 첫 거래 번호만 적음 |
| X99 | I21 | REPORT §3 H9: `callTx`가 노드가 돌려준 거래 번호를 적지 않음 |
| X100 | I7/I17 | REPORT §3 H6: 착지 기다리기에서 나중의 실패한 조회가 마지막 분명한 답을 덮음 |
| X101 | I31 | REPORT §3 H5b: `confirmKept`가 id를 비교하지 않음(다른 호출의 항목도 `kept`; 런타임 검사도 뺌) |
| X102 | I35/I37 | 다른 원장 시대의 거절된 호출도 빈 답으로 옆으로 옮기고 다음 호출을 보냄 |
| X103 | I32/I35 | 한 `reconcile()`에서 같은 비공개 상태의 뒤 저장이 앞 결과의 `storedHash`를 낡게 해도 다시 정리하지 않음 |
| X104 | I35/I1 | 다음 호출이 지나간 거절된 호출이 착지했는데 저장값이 그 후보와 같으면 "이미 저장됨"으로 지움(같은 후보의 이중 착지가 조용히 지나감) |
| X105 | I35/I1 | 거절된 호출을 지나간 호출의 "이미 저장됨"을 믿음(거절된 호출을 사람이 같은 후보로 저장한 뒤) |
| X106 | I35/I2 | 다음 호출이 지나간 거절된 호출이 시작 상태 위에 착지하면 혼자 저장함(다음 호출도 착지할 수 있음) |
| X107 | I35 | `callTx`가 바이트를 보내기 전에 `passedBy`·`passedRefused`를 적지 않음 |
| X108 | I35/B7 | `open()`이 돌려주기 전에 옆의 거절된 항목과 자기 항목에 표시하지 않음 |
| X109 | I47/I35 | 옆의 거절된 항목이 착지로 보여도 자리 항목의 저널 바이트를 다시 보냄 |
| X110 | I32/I35 | `resolve`의 런타임 검사(`checkSeen`)가 `double-landing` 충돌도 `reconcile()`이 혼자 정리한다고 봄(사람이 못 고름) |
| X111 | I1/I35 | ACCEPTANCE-RC3 #4: 노드의 1010(244 = 이미 착지한 거래의 사본)에 체인을 묻지 않고 항목을 지우고 "안 보냄"이라 함(옛 `fastDrop`) |
| X112 | I1 | ACCEPTANCE-RC3 #4: 없앤 `fastDrop` 옵션을 조용히 무시함 |
| X113 | I35 | ACCEPTANCE-RC3 #3: 지갑이 바이트를 받은 뒤 거절한 호출(`WalletRefusedError`)도 `wasNotSent` 참 |
| X114 | I35 | ACCEPTANCE-RC3 #1: 거절됐다던 호출이 들어가 저장되면 알리지 않고 항목을 지움(다시 누르면 두 번 들어감) |
| X115 | I35 | ACCEPTANCE-RC3 #1: 다음 호출이 표시(`landed`)를 알리고도 지우지 않음(누를 때마다 막힘, 한 번이 아님) |
| X116 | I35/I1 | ACCEPTANCE-RC3 #1: `acknowledge()`가 아직 안 들어간 거절 항목도 지움(늦게 들어가면 상태를 잃음) |
| X117 | I35 | ACCEPTANCE-RC3 #1: 표시를 봐도 다음 호출을 막지 않고 지우고 보냄 |
| X118 | I35/I47 | ACCEPTANCE-RC3 #1: 옆 항목의 표시를 자리 항목을 다시 보낼 때 안 봄(거절된 호출이 들어간 줄 모르는 사이 저절로 한 번 더) |
| X119 | I35 | ACCEPTANCE-RC3 #2: 거절 뒤 정착 창을 기다리지 않고 한 번만 묻고 보냄(mempool에 있던 앞 호출과 둘 다 착지) |
| X120 | I35 | ACCEPTANCE-RC3 #2: 다른 탭의 거절은 기기 시계만으로 잼(시계가 앞으로 뛰면 창이 바로 끝남) |
| X121 | I35 | ACCEPTANCE-RC3 #2: 창이 끝날 때 체인이 답하지 않아도 보냄 |
| X122 | I35 | ACCEPTANCE-RC3 #2: `open()`은 정착 창을 기다리지 않음(앱이 바로 보내 둘 다 착지) |
| X123 | I31 | ACCEPTANCE-RC3 #7: IndexedDB의 `salt`가 지워지거나 바뀌어도 다시 열 수 있다고 함(`kept`인데 새로 고치면 못 읽음) |
| X124 | I31 | ACCEPTANCE-RC3 #7: `reconcile()`의 `kept`는 재시작 뒤 읽히는지 안 봄 |
| X125 | I31 | ACCEPTANCE-RC3 #7: 읽지 못한 항목(`unreadable`, 읽기 오류)도 `kept` |
| X126 | I20 | ACCEPTANCE-RC3 #2: 보내기 전에 `InvariantError`로 끝난 호출이 예약을 남김(다른 탭이 끝난 호출을 기다림) |
| X127 | I18 | ACCEPTANCE-RC3 주의 2: 이 세션 자신의 `watch()`가 정리 중인 것도 `busy`(다시 연 화면이 계속 `busy`, 누름도 거절) |
| X128 | I47 | ACCEPTANCE-RC3 주의 2: 다시 보낸 뒤 블록을 기다리는 동안 잠금을 쥠(`waitMs` 동안 `busy`) |
| X129 | I47 | ACCEPTANCE-RC3 주의 2: 방금 다시 보낸 호출도 바로 또 보냄(몇 초 만에 `RESEND_MAX`를 다 씀) |
| X130 | I18 | ACCEPTANCE-RC3 주의 2: 이 guard 자신의 정리를 기다리는 데 한도가 없음(답 없는 인덱서면 누름이 끝나지 않음) |
| X131 | 시작 길 | ACCEPTANCE-RC3: 지갑이 잠겨도 권고 없이 그대로 던짐(계정 이름 "undefined"로도 시작) |
| X132 | 시작 길 | ACCEPTANCE-RC3: 저장소·계약 오류의 종류를 안 가름(설정 오류·틀린 주소·바뀐 비밀도 "잠시 뒤 다시") |
| X133 | 시작 길(I23) | ACCEPTANCE-RC3 #9: 다른 망의 저장소라 저장 못 한 호출도 "연결이 돌아오면 저절로"(`offline`) |
| X134 | 시작 길(I23) | ACCEPTANCE-RC3 #9: 정리가 던진 오류의 이름(`fault`)을 결과에 안 실음 |
| X135 | 시작 길 | ACCEPTANCE-RC3: 없는 계약 주소를 먼저 묻지 않음(`join()`이 끝없이 기다리거나 백업을 찾으라 함) |
| X136 | I48 | `callTx`가 저장소의 망을 안 물음(연 뒤 망이 바뀐 화면이 저장 못 할 호출을 증명해 보냄) |
| X137 | I48 | `open()`이 저장소의 망을 안 물음 |
| X138 | I47/I48 | 끊긴 호출을 다시 보내기 전에 저장소의 망을 안 물음 |
| X139 | I25/I26 | `JournalValueError`가 비공개 상태의 키 이름을 문구에 실음 |
| X140 | 일지 비밀번호 | 비밀번호를 친 그대로만 씀(NFC로 만든 일지가 NFD 입력으로 안 열림) |
| X141 | 일지 비밀번호 | 일지를 친 그대로가 아니라 NFC로 봉함(옛 판이 새 항목을 못 엶) |
| X142 | 일지 봉투 | 봉투의 `kdf`·`it` 형식 검사 빼기 |
| X143 | 일지 봉투 | 봉투의 반복 횟수를 일지의 횟수와 안 견줌 |
| X144 | I17 | 다시 보낼 수 있는 새 호출에도 `retryAfterMs`가 TTL + 여유(약 12분) |
| X145 | I17 | 다시 보낼 수 없는 호출(일지에 바이트 없음)에도 30초 뒤 물으라 함 |
| X146 | 오류 이름 | `CallNotStoredError`의 이름이 "Error" |
| X147 | I20 | 보내기 전에 `InvariantError`로 끝난 `open()`이 제 항목을 남김(안 보낸 호출을 TTL까지 지켜봄) |
| X148 | I35 | 옆으로 옮기다 죽어 둘이 된 거절된 호출의 표시를 하나만 지움(사람에게 또 알림) |
| X149 | I49 | `callTx`가 지갑의 답만 기다림(N1 그대로) |
| X150 | I49/I18 | 지갑과 블록을 기다리는 동안 비공개 상태의 잠금을 쥠(`checkWaiting` 호출도 뺌) |
| X151 | I49 | `checkWaiting`이 아무것도 안 봄 |
| X152 | I49/I47 | 다시 보낸 뒤 지갑의 답을 잠금을 쥔 채 기다림 |
| X153 | I49 | 기다리는 한도가 `waitMs`의 20배 |
| X154 | I49/I47 | `callTx`가 아직 도는 호출의 바이트를 다른 탭이 또 보냄 |
| X155 | I35 | 늦은 거절·다시 보내기의 거절을 `refused`로 적음(CE1; `checkTransition`의 그 줄도 뺌) |
| X156 | I35/I47 | 다시 보내기의 거절을 일지에 안 적음 |
| X157 | I47 | `noResend`를 안 봄(`checkResend`의 그 조건도 뺌) |
| X158 | I49/I9 | 늦은 답이 이미 정리된 항목을 되살림 |
| X159 | I49 | 늦은 답을 못 적으면 처리 안 된 거부가 남음 |
| X160 | I34/I49 | 호출 잠금을 잃고 항목도 사라졌는데 후보를 저장함 |
| X161 | I49/I32 | 도는 호출 옆에서 사람의 결정을 받음 |
| X162 | I49/I22 | 이 guard 자신의 `watch()`가 `callTx`가 기다리는 항목을 먼저 정리함 |
| X163 | I49 | `no-wallet-answer`를 안 말함 |
| X164 | I22 | 앞 호출이 저장됐는데 새 호출의 결과가 말하지 않음(CE1b) |
| X165 | I22/I49 | 기다리는 사이 다른 탭이 정리한 앞 호출은 말하지 않음 |
| X166 | I14 | block 1이 없는 망에도 보냄 |
| X167 | 시작 길 | "다시 누르지 마세요"라 한 요청이 착지해도 같은 버튼의 다음 누름을 그대로 보냄 |
| X168 | 시작 길 | `watch`가 저장한 앞 요청은 아무도 듣지 못함 |
| X169 | I31/I49 | 기다리는 사이 지워진 항목을 다시 쓰지 않음 |
| X170 | I7/I47 | 다시 보낸 뒤 기다리는 동안 나중의 실패한 조회가 마지막 분명한 답을 덮음(X100은 이제 `callTx`의 기다림, 이것은 다시 보내기의 기다림) |

R7(2026-12-23)에서 X171–X199 29개를 더하고, 고친 코드에 맞춰 X36·X37·X43·X46·X83·X88–X90·X108·X114·X116·X122·X152·X157·X160·X167–X169의 자리를 다시 맞췄어요(X157은 "새로고침 뒤 누르지도 않았는데 또 보냄", X168은 "`onChange`로 넘긴 것만으로 알린 것으로 침"으로 뜻이 좁아졌어요). 덤은 **207개**예요. R10(2026-12-23)에서 X200–X218 19개를 더했고(X218은 R10의 모델 단계가 찾은 앞선 틈: S8의 "한 번 더 정리"가 멈춤 신호를 안 봤어요), X131·X168·X197의 패치를 고친 코드에 맞췄어요.

| 번호 | 조건 | 망가뜨리기 |
|---|---|---|
| X171 | I50 | 인자를 비교하지 않음 (같은 회로면 다른 요청도 멈춤) |
| X172 | I50 | 지문의 열쇠가 항목마다 같음 (두 항목의 요청이 같았는지 보임) |
| X173 | I50 | 지문을 사건·오류·결과에 실음 (EntryInfo) |
| X174 | I50 | 비교할 수 없는 인자(클래스 인스턴스)를 보이는 필드만으로 다르다고 함 |
| X175 | I50 | 다시 연 뒤 표식을 보고도 같은 요청을 보냄 |
| X176 | I50 | 아무에게도 안 알린 착지를 표식 없이 지움 |
| X177 | I50 | 누른 자리에서 정리된 같은 요청을 한 번 멈추지 않고 보냄 |
| X178 | I50 | 자기 callTx가 돌려준 결과도 "안 알림"으로 남김 (다음 누름이 까닭 없이 멈춤) |
| X179 | I50 | 인자를 모르는 옛 항목의 같은 회로를 안 멈춤 (같은 요청일 수 있는데 보냄) |
| X180 | I50 | 다른 요청이 지나갈 때 앞 요청의 표식을 지움 (그 요청을 다시 누르면 두 번) |
| X181 | I50 | 다른 요청의 누름이 앞 요청을 "알림"으로 정리함 (그 요청을 다시 누르면 두 번) |
| X182 | I50 | 표식을 지운 뒤 잠금을 잃으면 말하지 않음 (알린 적 없이 다음 누름이 나감) |
| X183 | I50/I13 | 기다리던 호출이 다른 탭이 남긴 표식 위에 'submitted'를 씀 |
| X184 | I50 | 표식에 후보 상태와 거래 바이트를 남김 |
| X185 | I50/I31 | 표식을 못 적었는데 'landed-untold'라고 함 |
| X186 | I50/I1 | open({ id })이 표식의 id를 다시 쓰게 둠 (둘째 호출을 지켜볼 항목이 없음) |
| X187 | I50/I29 | 범위 없이 적힌 같은 요청의 표식을 지나감 |
| X188 | I50/I47 | 다른 요청의 표식이 다음 호출의 다시 보내기를 막음 |
| X189 | I50 | 실행 중 검사 checkTold가 아무것도 막지 않음 |
| X190 | I47 | 지갑이 잠겨 거절된 뒤 잠금을 풀고 눌러도 다시 보내지 않음 |
| X191 | I47 | 지갑이 거절한 호출을 reconcile()이 스스로 다시 보냄 |
| X192 | I47/I13 | 다시 보낸 뒤에도 앞 거절 표시가 남음 (누를 때마다 또 보냄) |
| X193 | I47 | 앞 전달에 온 늦은 거절을 마지막 전달의 답으로 봄 |
| X194 | I47 | 지갑이 거절한 다시 보내기를 말하지 않음 ('hand-over-refused' 없음: 지갑을 열라는 말이 안 나옴) |
| X195 | I18/I35 | 옛 판 탭이 옆으로 옮긴 자기 항목이 있는데 자리에 하나 더 만듦 |
| X196 | I1/I22 | 기다리는 사이 사라졌고 아직 안 보이는 앞 호출을 '버려짐'이라 하고 새 호출을 보냄 |
| X197 | 시작 길 | 시작할 때 돌려준 recovered만으로 알린 것으로 침 |
| X198 | I50/I22 | 앞 호출이 같은 요청이었는지 말하지 않음 (earlier.sameRequest) |
| X199 | I50 | 비교할 수 없는 누름이 하나만 알리고 표식을 모두 지움 (안 알린 요청이 두 번 들어감) |
| X200 | I47 | I47: 다른 요청을 눌러도 지갑이 거절한 앞 호출의 바이트를 다시 보냄 (거절한 것이 들어감) |
| X201 | I47 | I47: 같은 요청인지 모르는 누름(옛 항목, open()에 args 없음)이 거절된 바이트를 다시 보냄 |
| X202 | I47 | I47: 다시 보내기가 거절됐으면 reconcile()이 스스로 또 보냄 (아무도 누르지 않은 지갑 창) |
| X203 | I47 | I47: 늦게 거절된 앞 호출이 다른 요청을 TTL + 여유까지 막음 (옆으로 비키지 않음) |
| X204 | I35/I47 | I35: 모르는 요청이 늦게 거절된 앞 호출을 지나감 (같은 일이면 두 번) |
| X205 | I35 | I35: 지나간 호출의 거절 시각을 지금으로 적음 / 정착 창이 마지막 거절이 아니라 처음 안 거절부터 |
| X206 | I35/I47 | I35: 지나간 호출을 'refused'로 적지 않고 옆으로 옮김 (정착 창과 double-landing이 지켜보지 않음) |
| X207 | I22/I47 | CE1b: 지나간 호출을 새 호출의 결과(earlier)가 말하지 않음 |
| X208 | I47 | I47: 거절을 일지에 못 적은 호출(CallNotStoredError)을 같은 페이지의 reconcile()이 다시 보냄 |
| X209 | I47 | watch(): 기다리라고 한 누름 뒤에도 달라진 것이 없으면 onChange를 부르지 않음 (꺼진 버튼이 돌아오지 않음) |
| X210 | I47 | watch(): 늦은 거절을 onChange가 말하지 않음 ('다시 눌러 주세요'가 안 보임) |
| X211 | I47 | 'hand-over-refused'(같은 것을 다시 누르세요)를 누름으로 이어 보낼 수 없는 옛 항목에도 말함 |
| X212 | I50 | 시작 길: onChange가 이미 말한 결과를 되풀이함 (새 요청 위에 옛 결과가 마지막 말로 남음) |
| X213 | I47 | 시작 길: 옆으로 옮긴 거절된 요청을 onChange가 "확인 중"으로 줌 (버튼이 12분 동안 안 돌아옴) |
| X214 | I50 | 시작 길: 까닭 모를 오류 뒤에 onChange가 안 와서 버튼이 꺼진 채로 남음 |
| X215 | I47 | 시작 길: 다른 요청 때문에 그만둔 거절된 요청을 "확인 중"이라 말함 |
| X216 | I35 | 시작 길: 거절됐다던 앞 요청이 들어가서 안 보낸 다른 요청을 "이미 반영됐다"고 말함 |
| X217 | I50 | 시작 길: cg.recovered로 보인 것을 onChange가 한 번 더 말함 |
| X218 | I18 | reconcile({ signal, deadlineMs })이 사람 몫의 결과를 한 번 더 정리하는 동안에는 멈추지 않음 (저장소가 답하지 않으면 끝나지 않음) |
| X219 | I152 | 백업에 실려 온 호출을 누르지 않아도 스스로 보냄 |
| X220 | I152 | 실려 온 호출을 보내고도 표시를 남김 |
| X221 | I152 | 실려 온 호출이 누르기를 기다린다고 말하지 않음 ('carried-unsent' 없음) |
| X222 | I152 | holdUntold을 끈 guard도 실려 온 호출을 보냄: 한 번 눌러 두 번 들어감 |
| X223 | I152 | 다른 탭의 감시가 실려 온 호출이 이어서 나간 것을 말하지 않음 |
| X300 | I54 | 단계를 넘어가기 직전에 그만둠 표시를 안 봄 (그만뒀다고 한 요청이 나감) |
| X301 | I54 | 결정 잠금 없이 정함 (그만두기와 넘기기가 둘 다 이김) |
| X302 | I54 | 그만둔 뒤 늦게 온 답을 submitTx가 첫 줄에서 거부하지 않음 (끝난 호출이 코인을 다시 잡음) |
| X303 | I54 | 이미 넘긴 호출도 그만뒀다고 함 |
| X304 | I54 | 그만둠 표시를 안 보는 호출(옛 판, open())도 그만뒀다고 함 |
| X305 | I54 | 그만둬도 증명·지갑의 답을 계속 기다림 (자리가 안 비어 다음 요청이 막힘) |
| X306 | I54 | 기다리는 동안 일지를 안 봄 (다른 탭이 그만둬도 자리가 안 빔) |
| X307 | I54 | 넘기기 전에 사라진 항목을 다시 만들어 보냄 |
| X308 | I54 | I54/I35: 그만둔 호출도 옆의 거절된 호출을 지나갔다고 적음 |
| X309 | I54 | 그만둔 항목을 정리하지 않음 (주인이 살아 있으면 남김) |
| X310 | I54 | 일지가 답하지 않아도 그만뒀다고 함 |
| X311 | I54 | 답이 없다는 말을 안 함 (stalled 사건 없음) |
| X312 | I54 | 시작 길: 넘긴 뒤에도 그만두기 버튼이 남음 |
| X339 | I54 | 그만둔 뒤 늦게 온 증명으로 지갑 창을 띄움 |
| X313 | I54 | 시작 길: 너무 늦은 그만두기를 말하지 않음 |
| X314 | I55 | 회로가 돌려준 값을 적지 않음 |
| X315 | I55 | 일지가 못 담는 값이면 호출을 멈춤 |
| X316 | I55 | 못 담는 값을 확인하지 않고 적음 (Map이 {}로 돌아옴) |
| X317 | I55 | 없는 값을 "아무것도 안 돌려줌"으로 말함 (옛 항목) |
| X318 | I55 | 값이 결과 객체에 붙어 오류·로그로 나감 |
| X319 | I55 | 저장 안 된 호출의 값도 줌 |
| X320 | I55 | 알린 누름의 결과에 값이 안 따라옴 |
| X321 | I55 | 시작 길: 값이 열거되는 칸이라 줄을 로그에 남기면 나감 |
| X322 | I55 | 돌려준 값이 일지의 것 자체 (앱이 고치면 다음에 달라짐) |
| X323 | I56 | 비공개 상태 없는 요청이 계약마다 한 자리 (다른 요청이 서로 막음) |
| X324 | I56 | 자리 이름을 일지 비밀번호 없이 만듦 (인자를 파일 이름에서 맞혀 볼 수 있음) |
| X325 | I56 | 같은 요청이 매번 다른 자리 (끊긴 요청을 못 찾아 두 번 나감) |
| X326 | I56 | 읽을 수 없는 항목이 있어도 보냄 (비밀번호가 바뀐 일지에서 같은 요청이 두 번 나감) |
| X327 | I56 | 비공개 상태 없는 호출을 정리하며 저장소를 읽음 |
| X328 | I56 | 비공개 상태 없는 호출도 저장소의 망을 물음 |
| X329 | I56 | 거절된 호출이 늦게 들어가면 고를 것이 없는데 사람에게 넘김 (conflict) |
| X330 | I56 | 저장할 곳이 없는 비공개 상태가 생겨도 보냄 (상태를 잃음) |
| X331 | I56/I29 | scope 없이 만든 같은 요청을 안 찾음 |
| X332 | I56 | 자리 이름의 열쇠가 비밀번호를 친 꼴마다 다름 (NFC/NFD) |
| X333 | I56 | resolve('store')가 비공개 상태 없는 호출의 값을 씀 |
| X334 | I56 | tag() 없는 일지에서 인자의 맨 해시를 이름으로 씀 |
| X335 | I56 | 시작 길: 비공개 상태 없는 계약에 들어가며 서명 열쇠를 만들어 저장함 (백업하라는 말이 나옴) |
| X336 | I56 | 시작 길: 비공개 상태 없는 요청에도 "이 기기에 저장했어요"라고 말함 |
| X338 | I56 | open()이 같은 요청의 자리를 안 씀 (회로마다 한 자리) |

I51–I53의 변이 62개(B1–B62)는 `test/start.backup.mutants.ts`에 있어요(대상이 `start/`라 따로 돌려요, `npm run test:start-mutants`). 결과는 `test/logs/start-backup-mutants.txt`. I60–I65의 변이 57개(D1–D57)는 `test/deploy.mutants.ts`에 있어요(`npm run test:deploy-mutants`, 결과는 `test/logs/deploy-mutants.txt`). I70–I73의 변이 21개(O1–O21)는 `test/once.mutants.ts`에 있어요(`npm run test:once-mutants`, 결과는 `test/logs/once-mutants.txt`). I80–I84와 I90–I93의 변이 32개(C1–C32)는 `test/copies.mutants.ts`에 있어요(`npm run test:copies-mutants`, 결과는 `test/logs/copies-mutants.txt`). I160–I169와 I195–I198의 변이 64개(F1–F64)는 `test/backup-first.mutants.ts`에 있어요(`npm run test:backup-first-mutants`).
