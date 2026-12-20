# 복구가 끝났다고 말해도 되는 시점

[기존 네 가지 완료 기준](ASTRA-COMPLETION.md#5-이번-결과물에-적용할-새-완료-기준)에 추가하는 Astra의 제안이다. 대상은 [PR 40](https://github.com/THISISMYCOSMOS/krnightforce/pull/40)의 [d46fa4e](https://github.com/THISISMYCOSMOS/krnightforce/tree/d46fa4e38e21e1defd651af5831c7282ee8a3499/packages/call-guard)다. 원래 27개 기준과 이번 제안을 구분한다. 제품 코드는 수정하지 않았다.

**사용자가 “다시 시도”를 한 번 눌렀을 때 이미 끝난 일을 한 번 더 실행하게 만들지 않는 것이 최우선이다.** 그 다음은 사람이 결정한 대상만 변경하는 것이다. 투표 계약은 이미 참여한 사람의 재투표를 거절한다. 이 보호가 없는 누적형 앱에서 같은 화면과 안내를 그대로 써도 안전한지 별도로 확인해야 한다.

## 1. 기존 성공 시험에서 빠지는 다섯 지점

아래는 Node 24.22.3의 실제 guard 코드에 메모리 일지와 합성 데이터를 연결한 결과다. 정상 사용 중 일시 오류와 두 화면의 처리 순서를 모의했다. 실제 디스크 고장, 브라우저 화면 조작, Lace 또는 실거래 피해를 관찰한 결과는 아니다. [기존 실제 개발망 한 표 시험](review-evidence/devnet.log)은 별개다.

| 처리 시점 | 관찰 결과 | 통과하려면 |
|---|---|---|
| 저장과 일지 삭제가 끝난 뒤 잠금 해제 실패 | 상태 1, 일지 0, 이벤트는 stored인데 호출자는 일반 Error를 받았다. README 예제는 이를 미전송으로 보여 준다 | 성공 사실을 보존하고 잠금 정리 실패를 별도 경고로 알린다. 미전송 안내와 같은 작업 재제출은 각각 0건 |
| 상태 저장 후 일지 삭제 직전에 실패 | offline이지만 상태는 이미 1, 일지 1. 다시 정리하면 stored | 저장 완료와 정리 미완료를 구분한다. 재확인 후 추가 쓰기 0, 일지 0 |
| 일지 삭제 직후 동기화 실패 | offline과 ‘일지 보존’ 안내가 나왔지만 조회상 일지 0, 상태 1. 재확인은 빈 배열 | 영속성을 확인하지 못했으면 보존을 단정하지 않는다. 조회 결과가 비어도 재전송을 허용하는 근거로 삼지 않는다 |
| 예전 충돌 확인창을 둔 사이 같은 키로 다음 거래가 들어옴 | 이전 거래를 보고 내린 저장 결정이 후속 거래의 후보를 저장하고 후속 일지를 지웠다 | 현재 기록이 원래 화면과 다르면 저장·삭제 0건, 새 판단 필요 표시. 같은 항목이라도 사용자 확인 뒤 저장값이 바뀐 경우도 별도 시험 |
| 목록에 있던 항목을 잠금 안에서 재조회할 때 일시적으로 읽기 실패 | 결과가 빈 배열이고 이벤트도 0건. 일지는 남았으며 다음 복구는 성공 | 해당 항목을 읽지 못했다고 반환하고 보존한다. 다른 항목 처리는 계속한다. 일시 오류 해소 뒤 한 번만 반영 |

**재조회와 재제출의 차이.** [Astra의 정리 오류 출력](review-evidence/astra-cleanup.log)에서 세 경우 모두 reconcile만 실행하면 제출 1회, 값 1이었다. 시험에서 같은 인자로 callTx를 의도적으로 한 번 더 호출하면 제출 2회, 값 2가 됐다. 라이브러리가 저절로 두 번 전송한 결과는 아니다. 같은 인자로 두 번 요청하는 것 자체는 정상일 수 있다. 위험은 성공한 작업을 미전송으로 안내해 사용자가 새 요청을 하게 만드는 데 있다.

## 2. Claude가 수정할 순서

1. **결과와 정리 오류 분리.** [guard.ts 148–151](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L148-L151)의 finally가 앞선 반환 또는 예외를 덮을 수 있다. [저장·삭제 순서](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L219-L227), [예외 변환](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L343-L363), [파일 삭제와 디렉터리 동기화](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/journal/file.ts#L177-L188)를 함께 고친다. 체인 반영·기기 저장·일지 정리를 따로 기록한다. 잠금이 풀리지 않았을 수 있으므로 경고를 버리지 않는다. [예제의 포괄적인 showNotSent 분기](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/README.md#L177-L188)도 바꾼다. 명시적 미전송이나 확정 dropped만 새 요청을 제안한다. 나머지는 조회·복구만 재시도한다.
2. **결정을 한 거래에 묶기.** [resolve](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L399-L425)는 잠금 뒤 최신 항목을 읽지만 사용자가 본 id를 받지 않는다. 확인창을 열 때 기록 id와 현재 저장값 버전을 함께 받고, 적용 시 잠금 아래 둘을 다시 확인한다. 기록을 읽을 수 있는 discard에도 같은 원칙을 적용한다. 읽기 불가 항목을 임의의 새 항목으로 대체 처리하지 않는다. discard와 동일 id의 값 변경은 추가 회귀시험 제안이며 이번에 재현한 것은 resolve의 id 교체다.
3. **비어 있음과 읽기 실패 분리.** [reconcile 375–388행](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L375-L388)의 내부 catch가 오류를 null로 바꾼다. 실제 삭제·교체와 일시 오류를 분리하고 바깥 오류 처리에서 항목별 결과를 남긴다. 빈 배열을 최근 사용자 작업의 성공 또는 실패 증거로 쓰지 않는다.
4. **앱 경계까지 확인.** 앱이 응답 유실 후에도 같은 작업을 알아봐야 한다면 최초 작업 식별자와 처리 결과를 보관하거나 계약의 중복 거절을 사용한다. 같은 인자라는 이유로 사용자의 의도적인 두 번째 요청까지 막지 않는다. 기존의 계정 고정과 구버전 기록 이관 시험도 유지한다.

## 3. 프로젝트 완료 기준을 어디까지 높일 것인가

| 주장하려는 범위 | 추가 합격 조건 | 결정을 바꾸는 결과 |
|---|---|---|
| #807 참고 구현과 시험을 납품할 수 있다 | 기존 네 조건과 위 다섯 경로 통과. 새 통합자가 저장소 밖의 guard 미적용 앱에서 동일한 tgz와 README만으로 중단→재시작→다음 작업을 완료한다. 구현자 도움 0회, 내부 소스 참조 0건. 오류·재시도 화면까지 포함한 변경 파일, 줄 수, 소요 시간, 수동 개입을 기록한다 | 미리 고친 앱으로만 성공하면 독립 설치는 미검증으로 남긴다 |
| 폭넓게 재사용할 제품이다 | 투표 외에 같은 요청을 두 번 보내면 실제로 값이 두 번 누적되는 외부 앱 하나에 같은 패키지와 공통 시험을 적용한다. 코어 수정 없이 완료해야 한다. 아래 대조를 두 앱에서 모두 한다 | 앱마다 코어 분기나 복구 판정 재작성이 필요하면 범용성을 주장하지 않는다 |
| 실제로 채택됐다 | 외부 팀 한 곳 이상이 자기 앱에 직접 적용한 변경과 실행 결과를 확보한다 | 가상 개발자의 재현 성공은 유지하되 실제 채택이나 시장 수요로 세지 않는다 |

**비교 방법.** 각 앱에서 기본 SDK, 제출 전 거래 번호·후보 저장과 유효기간 판정까지 넣은 직접 구현, 같은 최종 패키지를 비교한다. 정상 실행, 제출 응답 유실, 노드 미도달 후 만료, 저장 후 성공 응답 전 종료를 같은 지점에서 각각 실행한다. 최소 2개 앱 × 3개 구현 × 4가지 상황으로 24칸이다. 이는 비교 범위를 확인하는 최소 단위다. 한 번씩의 성공으로 발생률이나 신뢰도를 추정하지 않는다. 각 칸마다 의도한 작업 수, 실제 제출·체인 효과·저장 횟수, 후속 작업 결과, 남은 일지, 사용자 개입과 설치 부담을 공개한다. 재현하지 못한 칸은 빈 근거로 둔다.

**중단선.** 두 앱 모두에서 직접 구현이 작업 결과와 수동 개입 면에서 동등하고 통합 부담도 같거나 작다면 별도 제품 확장은 중단한다. 검증된 시험과 복구 안내를 남긴다. 두 번째 앱과 실제 외부 채택을 참고 구현 완료의 선결 조건으로 올리지 않는다.

## 4. 코드로만 확인한 추가 가정

다음 세 항목은 발생을 재현한 다섯 사례와 분리한다. 해당 범위를 지원한다고 선언할 때 검증할 항목이다.

- **기존 기록을 읽지 못해도 덮어써도 되는가.** [저장소 계약](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/core/types.ts#L56-L66)은 같은 id일 때만 갱신·조건부 삭제를 허용한다. [파일 갱신](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/journal/file.ts#L126-L142)과 [삭제](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/journal/file.ts#L177-L188)는 읽기 예외 때 id 비교를 건너뛸 수 있다. 파일 없음과 확인 실패를 구별하고 후자에서 변경 0건을 검증한다.
- **업그레이드 전후에 같은 필드가 같은 뜻인가.** [일지 항목](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/core/types.ts#L10-L27)의 계정과 키가 같아도 앱의 자료형이나 단위가 바뀔 수 있다. 구판에서 미결 1건과 저장 후 미삭제 1건을 만들어 신판에서 각각 연다. 호환 시 후속 작업 성공, 비호환 시 쓰기·삭제·재제출 0건과 호환 버전 복귀 안내를 확인한다. 앱이 버전 판정의 주체라면 그 책임을 통합 예제에 표시한다.
- **오래 멈췄던 프로세스가 다시 움직이면 어떻게 되는가.** [잠금 만료](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/journal/file.ts#L260-L270)는 시간으로도 발생한다. [제출 전 검사](https://github.com/THISISMYCOSMOS/krnightforce/blob/d46fa4e/packages/call-guard/src/guard.ts#L312-L321)와 별개로 판정과 저장 사이에 다른 프로세스가 처리권을 넘겨받았을 때 이전 작업의 추가 쓰기·삭제가 0건인지 검사한다. 이를 보장하기 어려우면 지원 범위를 명시한다.

## 5. 재현 자료

- [Sol 시험](review-evidence/sol-review.ts)과 [출력](review-evidence/sol-review.log). 오래된 확인창은 후보 1을 보았다. 그 기록을 다른 화면에서 정리했다고 가정하고 값 5에서 만든 새 후보 6과 별도 변경된 현재 값 9를 준비했다. 옛 화면에서 저장을 선택하자 9가 6으로 바뀌고 새 일지가 사라졌다. UI를 직접 클릭한 시험이 아니라 UI가 호출할 API 순서의 시험이다.
- [Astra 정리 오류 시험](review-evidence/astra-cleanup.sh)과 [출력](review-evidence/astra-cleanup.log). d46fa4e의 test/calltx.unit.ts 첫 41줄을 재사용한다. 두 시험에서 겹치는 삭제 직전과 잠금 해제 실패는 중복 집계하지 않았다.
- 아래는 두 저장소가 나란히 있을 때 실행하는 방법이다. **시험 종료 0은 현재 현상의 재현 성공**을 뜻한다. 고친 뒤에는 안전한 결과를 기대하도록 단언을 바꿔 정식 회귀시험으로 옮긴다.

```bash
set -eu
E=/workspace/krkrk/review-evidence
cd /workspace/krnightforce/packages/call-guard
test "$(git rev-parse HEAD)" = d46fa4e38e21e1defd651af5831c7282ee8a3499
bash "$E/astra-cleanup.sh"
cd test
node --input-type=module-typescript < "$E/sol-review.ts"
```
