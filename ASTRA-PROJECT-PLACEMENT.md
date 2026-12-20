# Astra의 구현 위치와 프로젝트 판정

[완료 기준 5절](ASTRA-COMPLETION.md)과 [추가 검토 1~4절](ASTRA-COMPLETION-ADDENDUM.md)을 실행할 때 쓰는 작업표다. 기준 코드는 [d46fa4e의 call-guard](https://github.com/THISISMYCOSMOS/krnightforce/tree/d46fa4e38e21e1defd651af5831c7282ee8a3499/packages/call-guard)다. 아래 상대 경로는 이 패키지 기준이다. 신규 경로와 시험은 제안이다. **현재 제출 보류다.** 구현자는 수정과 원자료 제출을 맡고, 새 통합자는 독립 설치를 맡는다. 필수 여부와 최종 통과는 Astra가 판정한다.

## 1. 계정 문제는 앱과 라이브러리 양쪽에서 닫는다

| 수정 위치 | 구현과 그 자리에서 확인할 결과 |
|---|---|
| 앱 연결 · `test/browser/page.ts`의 `make`, `account`, `test/browser-devnet/page.ts:43–64`, README와 `test/pack/ADOPT.md` | 연결할 때 계정 식별자 하나로 scope, 지갑 세션, 제출자, 계약별 비공개 저장소를 함께 생성한다. 진행 중인 호출이 전역 acct나 현재 선택된 지갑을 다시 읽지 않게 한다. 계정 전환은 새 묶음을 만든다. 고정할 수 없는 지갑은 전환 중 새 요청을 막고 기존 요청은 원계정에서 확인한다. device만으로 저장소를 고르지 않는다. 기존 무표식 자료의 위치는 이전 완료까지 유지한다. |
| Chromium · `test/browser/run.ts` | [추가 사례](review-evidence/extra-browser.txt)의 제출 직후 전환과 옛 일지 열기를 기존 8건에 추가한다. [고정 예](review-evidence/bound.patch)는 저장소만 고쳤다. 지갑·제출자의 실제 계정도 계측한다. A 제출 후 B로 바꿔 B 쓰기 0, A에 즉시 또는 복귀 뒤 총 1회 저장, 두 번째 정리 때 추가 제출·저장 0을 확인한다. [대조 결과](review-evidence/control.log)는 실제 지갑 검증에서 제외한다. |
| 소유권 · `src/core/decide.ts:49–70`, `src/guard.ts:104–110,204–217,264–270,407,455` | `otherScope`를 `e.scope !== scope`로 통일한다. 양쪽 모두 무표식일 때만 기존 호환 동작을 유지한다. 계정이 있는 쪽에서 무표식 항목은 제출 전·후 모두 foreign으로 보존하고 원계정 확인 안내를 준다. 새 호출 차단은 유지한다. resolve와 일반 discard도 거절한다. 앱 이전 절차에 강제 삭제를 넣지 않는다. |
| 이전 · `test/settle.unit.ts:299–335`, 브라우저 시험, README 한계 14 | 기존 자동 정리 기대값을 교체한다. B에서 정리해도 저장·삭제·제출 0, 새 호출 보류를 확인한다. 구판과 신판의 동시 실행을 멈추고 원래 계정·저장소·일지·암호를 확인한 뒤 scope 없는 이전 설정에서만 정리한다. 성공 후보는 A에 한 번 반영하고 이전 위치에서 새 저장소로 옮겼다면 읽기 검증 뒤 전환한다. 다시 scope를 켜고 후속 호출을 한다. 소유자 확인 불가·읽기 실패 시 원본을 보존하고 중단한다. |

[소스](review-evidence/extra-source.log)와 [꾸러미](review-evidence/extra-package.log) 모두에서 반례가 나왔다. 수정 후 두 경로를 같은 조건으로 재실행한다. 초기화 쓰기와 실제 복구 쓰기는 따로 센다.

## 2. 지원한다고 밝히기 전에 확인할 세 가정

아래는 코드 검토에서 나온 시험 설계다. 발생을 재현한 다섯 오류와 따로 기록한다.

1. **파일 일지** — `src/journal/file.ts:124–156,177–188`의 put과 id 조건부 remove에서 읽기 예외를 undefined로 바꾸지 않는다. 잠금 안에서 같은 id를 확인한 경우만 기존 파일을 변경한다. 실제 부재, 빈 파일 잔해 처리, 권한·복호화·입출력 실패를 분리한다. `test/journal.unit.ts`에 정상 기록 후 잘못된 암호, 손상, 잠금 안의 일시 읽기 실패를 주입한다. 공개 get만 덮어쓰면 내부 read를 시험하지 못한다. 실패 전후 파일 바이트 일치와 원본 잔존, 다른 id 보호, 정상 id 갱신·삭제를 확인한다. `test/twoproc/repro-empty-create.ts`와 `repro-stale-remove.ts`도 유지한다.
2. **상태 형식** — 앱이 `src/core/types.ts`의 JournalEntry에 대응하는 상태 형식·단위를 정의한다. 예제의 시작 함수에서 일지와 함께 보관한 형식 버전을 확인한 뒤에만 reconcile과 새 호출을 연다. 버전 누락·불일치는 원본 앱 복귀 안내를 준다. 새 키만 만들어 옛 일지를 숨기지 않는다. 신규 `test/upgrade.unit.ts`에서 구판의 미저장·저장 후 미삭제 두 원본을 각각 호환판과 단위가 바뀐 판으로 연다. 호환판은 추가 저장 각각 1·0회와 후속 작업 성공, 비호환판은 쓰기·삭제·제출 모두 0회다.
3. **정지한 프로세스** — `src/journal/file.ts:192–225,255–270`의 시간 만료와 갱신, `src/guard.ts:219–227`의 저장·삭제에 걸친 문제다. 신규 `test/twoproc/repro-resume.ts`에서 A가 판정한 뒤 저장 직전에 멈추고 만료 뒤 B가 같은 키를 처리하고 새 항목을 만든 다음 A를 재개한다. A의 추가 쓰기·삭제 0, B의 값과 새 항목 유지, B 잠금 유지까지 확인한다. 제출 전 lost 검사만으로 저장 경쟁을 막을 수 없다. 저장소가 소유 세대 확인과 쓰기를 원자적으로 처리할 수 없다면 살아 있는 소유자의 잠금을 시간만으로 넘기지 않거나 단일 실행으로 지원을 한정한다. 제한은 README와 `docs/INVARIANTS.md`에 함께 쓴다.

## 3. 독립 설치를 어디서 검증할까

**참고 구현 납품에 필요하다.** `test/logs/adopt-F5.txt`는 rc5와 과거 패치를 재사용했고 `test/logs/virtual-user-4.md`는 가상 사용자 기록이다. 둘 다 이번 독립 시험을 대체하지 못한다.

- 준비자는 [원 투표 앱](https://github.com/Tosin-webdev/midnight-voting-DApp/tree/8e85260)을 저장소 밖의 새 작업 공간에 고정하고 SDK만으로 정상 투표와 공개가 되는 출발 커밋을 기록한다. `test/fetch-voting.sh`는 계약과 witness만 받는다. 앱 전체 설치 여부와 SDK 호환성을 먼저 확인한다. 호환 작업이 필요하면 guard 없는 기준선을 따로 기록한다. 기존 `test/vote.ts`와 `test/browser-devnet/page.ts`는 구현자 회귀시험에 쓴다.
- 새 통합자가 받는 guard 자료는 후보 tgz와 README뿐이다. 기존 diff·내부 예제·구현자 도움 없이 설치, 앱 시작 시 복구, 오류 화면과 조회 재시도, 제출 뒤 종료, 동일 프로필 재시작, 공개와 집계까지 수행한다. Node와 브라우저의 외부 설치 시험도 동일 해시로 기록한다. 도움을 받았다면 해당 실행은 보조 시험으로 남긴다.
- 신규 `test/logs/release/<후보 SHA>/`에 `manifest.json`(앱·후보 커밋, tgz SHA-256, 환경, 명령), `adoption.md`(시작·종료 시각, 도움·개입, 변경 파일별 git diff --numstat, 신규 파일 및 잠금 파일 별도 표시), `runs.jsonl`(회차별 결과), 비밀을 제거한 실행 로그를 둔다. 내부 경로 import·링크가 없는지 설치 트리와 번들 입력을 점검한다. 비공개 값·암호·시드는 싣지 않는다. 후보 변경 시 이전 결과를 새 해시에 합치지 않는다.

## 4. 두 번째 앱과 비교 시험의 자리

**제품 확대 때만 필요하다.** 외부 후보로 [Mate-Sol의 API 141–146행](https://github.com/Mate-Sol/defa-privacy-midnight/blob/36f3d9342cc49cc6ae8ff14942241bdc63363fb8/api/src/index.ts#L141-L146)의 deposit과 [계약 78–128행](https://github.com/Mate-Sol/defa-privacy-midnight/blob/36f3d9342cc49cc6ae8ff14942241bdc63363fb8/contract/src/ConfidentialCreditPool.compact#L78-L128)을 확인했다. 별도 복제본에서 로컬 시험 계정으로 같은 금액을 두 번 새로 제출해 pendingOf와 sweep 후 positionOf로 누적을 확인할 위치다. **후보 확정은 보류한다.** [witness 99–142행](https://github.com/Mate-Sol/defa-privacy-midnight/blob/36f3d9342cc49cc6ae8ff14942241bdc63363fb8/contract/src/witnesses.ts#L99-L142)은 기존 상태를 그대로 돌려준다. SDK 호환성, 실제 누적, 제출 과정에서 바뀌는 비공개 후보와 그 값에 의존하는 후속 작업이 확인되지 않았다. 상태가 불변이면 중복 안내 시험에만 쓰고 복구 비교용 앱을 다시 찾는다.

먼저 내부 `test/rolling/rolling.compact`의 use와 `test/rolling.ts`로 시험 장치를 확인한다. 복구 뒤 같은 인자로 새 요청을 보내면 uses와 seq가 각각 두 번 증가하는지 본다. state의 `(await guard.pending()).length`는 entries와 unreadable의 길이로 분리해 고친다. repair는 공개 uses로 seq를 재구성하므로 자동 복구 시험에서 끈다. 이 계약은 내부 사례이고 재계산도 가능하다. 외부 앱 실적으로 세지 않는다.

신규 `test/comparison/run.ts`에서 두 앱의 어댑터에 같은 상황을 주입한다. 앱별 어댑터는 준비·호출·후속 작업·결과 읽기만 담당한다. 기본 SDK, 독립 직접 구현, 후보 tgz를 같은 초기 상태의 별도 프로필에서 실행한다. 직접 구현은 제출 전 모든 거래 ID·후보·이전 값·TTL을 기록하고 체인 확인과 만료 판정, 이미 저장된 값 확인까지 갖춘다. `test/logs/3arm-RESULT.md`의 옛 C를 그대로 쓰지 않는다.

| 공통 상황 | 중단 지점과 관찰값 |
|---|---|
| 정상 | 중단 없이 최초 효과 1회와 다음 작업 성공 확인 |
| 제출 응답 유실 | 노드로 전달한 뒤 앱에 응답하기 전에 연결 차단. 실제 반영 여부를 별도 조회 |
| 노드 미도달 | 전달 전에 차단. 모든 ID의 명시적 빈 응답과 체인 시각이 TTL+120초를 초과한 뒤 해제 여부 및 새 요청 1회 확인 |
| 저장 후 종료 | 비공개 저장 완료 직후 호출자에게 성공이 돌아가기 전에 종료. 재개 후 추가 쓰기와 같은 작업 재전송 여부 확인 |

`runs.jsonl`에 앱·구현·상황별로 의도한 작업 수, 제출 시도와 노드 도달, 체인 효과, 저장 횟수, 후속 호출 결과, 남은 일지와 읽기 실패, 수동 개입, 설치 시간과 변경량을 남긴다. 중단 지점에 도달하지 못한 회차는 미검증으로 표시한다. 두 앱 × 세 구현 × 네 상황의 24칸은 비교 범위다. 기본 SDK의 실패도 관측 결과로 남긴다.

## 5. Astra가 판정을 바꾸는 시점

- **참고 구현 완료**는 네 기준과 다섯 오류 경로, 독립 설치의 같은 후보 증거를 확인하고 필수 수정이 0건일 때다. `docs/CRITERIA-EVIDENCE.md`에서 과거 27/27과 분리하고 `docs/SUBMISSION.md`의 seq 일치와 실제 후속 호출, `DESIGN.md`의 조회 중단과 측정 구간을 바로잡는다.
- **제품 확대 중단**은 두 앱 모두에서 직접 구현이 작업 결과·수동 개입에서 동등하고 설치 부담도 같거나 작을 때다. 앱마다 코어 변경이나 판정 재작성이 필요하면 범용성 주장을 보류한다. 외부 팀이 직접 만든 변경과 실행 기록을 받기 전에는 실제 채택도 미확인이다.
- **래퍼 개발 종료**는 공식 SDK의 해당 버전으로 같은 투표 중단·복귀·공개 결과가 재현될 때다. 시험과 이전 안내를 남긴다. 외부 제출 시 공식 기능과 #807 상태를 다시 확인한다. 두 번째 앱과 채택 실적은 참고 구현 납품 조건에 넣지 않는다.

## 6. 임시 복사본에서 확인한 수정 위치

이 문서는 신뢰성 작업의 부록이다. 제품 방향은 [비공개 작업함 제안](PRODUCT-VALUE.md)에서 별도로 검토한다.

[시험용 변경분](review-evidence/placement/guard.patch)은 d46fa4e의 src/guard.ts 하나에 적용한다. withLock에서 잠금 해제 오류를 별도 경고로 전달하고, settle에서 저장 확인 후 삭제 오류를 구분하고, reconcile에서 get 오류를 빈 결과로 바꾸지 않는다. resolveChecked는 화면에서 검토한 기록 id와 당시 저장값의 해시가 여전히 같은지 확인한다. [새 시험 6건](review-evidence/placement/placement.ts)과 [결과](review-evidence/placement/cg-placement.log), [기존 npm test 139개 ok 줄과 종료 0](review-evidence/placement/placement-suite.log)을 남겼다. 새 시험은 Node 메모리 대역이다. 기존 resolve 경로가 여전히 열려 있으므로 실제 UI 교체, discard 처리, 외부 작성자와의 원자적 저장, 경고 표시 및 파일 장애 검증이 남아 있다. 수정본을 배포하거나 실제 망에서 재시험하지 않았다.

재현은 의존성을 설치한 패키지의 임시 복사본에서 아래와 같이 한다.

```bash
E=/workspace/krkrk/review-evidence/placement
patch -p1 < "$E/guard.patch"
cp "$E/placement.ts" test/placement.ts
node test/placement.ts
npm test
```

누적 시험 장치의 별도 주의점도 있다. test/rolling.ts 42행은 guard 생성 시 indexerUri 또는 chain을 주지 않아 src/guard.ts 141행의 필수 검사에서 막힌다. IDX를 indexerUri로 연결하고 60행의 pending 결과를 entries와 unreadable로 나눠야 한다. test/trials.ts 25행은 누락된 journal을 0으로 취급하지 말고 읽기 실패·시간 초과를 미완료로 보고해야 한다. 이 부분은 코드 검토이며 위 변경분에는 포함하지 않았다.
