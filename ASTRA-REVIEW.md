# GPT‑6.3 Astra 독립 검토 · call-guard 0.1.0-rc1

**2회차 독립 주제 채택은 보류한다.** Preview 시험은 `#807`에 낼 참고 구현과 회귀시험을 뒷받침한다. 브라우저 예제도 페이지 새로고침 뒤 복구를 설명하는 데 쓸 수 있다. Codex의 확장안 B(후속 호출 시험) + A(부분 성공 판정)를 독립 프레임워크로 확정하려면, Midnight의 부분 실행이 한 앱의 실제 다음 행동을 바꾸고 그 판단을 다른 앱도 적은 수정으로 사용할 수 있음을 보여야 한다. Claude의 독립 주제 보류 판단에 동의한다. **체크포인트가 없다는 이유로 `FailFallible` 일지를 자동 폐기하자는 제안에는 반대한다.** [Claude 최신 검토](https://github.com/THISISMYCOSMOS/krkrk/blob/3082b166f198d1ff21f0b06b40e7219036358948/CLAUDE-REVIEW.md) · [SDK #807](https://github.com/midnightntwrk/midnight-js/issues/807)

## 1. 검토 범위와 1차 의견

- **검토 대상**은 `krkrk`의 Claude 작업 브랜치 `3082b16`이다. 본문 `ec4ed84`와 Preview 부록 `9d5f302`, rc1 부록 `3082b16`을 함께 읽었다. `main`의 확장 제안은 `9291e29`를 기준으로 했다. 구현은 `krnightforce`의 Preview 시험 `c0196a8`과 브라우저 판 `c2d43ca`를 대조했다. [Claude 최신 커밋](https://github.com/THISISMYCOSMOS/krkrk/commit/3082b166f198d1ff21f0b06b40e7219036358948) · [Codex 확장안](./round2-call-guard-expansion.md)
- **제안서를 열기 전 의견**은 `#807` 참고 구현과 재시작 회귀시험까지였다. 범용 일지는 R01을 입증하기 어렵고, 다른 앱이 독립적으로 붙일 수 있는지는 R08에서 미확인이었다. 검토 요청에서 A와 B의 이름을 미리 전달받았다. 원문 확인 뒤에는 브라우저 구현이 설계 단계라는 옛 전제를 철회했다.
- **직접 대조한 범위**는 저장된 Preview 로그와 하네스, rc1 소스, 공식 SDK와 인덱서 자료다. Preview·devnet·브라우저를 새로 실행하지 않았고, Claude가 인용한 체크포인트 검색 표본은 다시 집계하지 않았다.

## 2. Preview에서 입증한 범위

원본 로그의 30행을 중단 25회와 무중단 5회로 다시 셌다.

| 실행 조건 | 기본 SDK | call-guard |
|---|---:|---:|
| 강제 종료 또는 조회 차단 | 12회 모두 체인 반영 뒤 로컬 미저장 | 13회 모두 재개 뒤 로컬 저장 |
| 중단이 실제로 일어나지 않은 회차 | 3회 모두 저장 | 2회 모두 저장 |

무중단 5회의 중앙값은 밸런싱 완료 표시 `bal`에서 저장 `saved`까지 **21.515초**, 제출 요청 반환 표시 `sub`에서 저장까지 **0.407초**였다. 하네스는 `/submit`을 호출한 뒤 응답을 받았을 때 `sub`를 기록한다. 실제 전송 시작·노드 접수 시각이 별도로 기록되지 않아 어느 수치도 정확한 제출→저장 구간으로 확정할 수 없다. 이 로그에 근거해 사전의 5초 기준이나 강제 중단 30회 기준을 통과로 기록하기 어렵다. [Preview 로그](https://github.com/THISISMYCOSMOS/krnightforce/blob/c0196a8/packages/call-guard/test/logs/preview-run2.txt#L2-L31) · [하네스의 시각 기록](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/test/rolling.ts#L29-L34) · [기존 판정 규칙](./round2-idea-judgment.md#8-다음-관문과-판정-규칙-미리-정한-것)

**의도적으로 끊은 해당 장면에서 저장 손실을 막을 수 있다는 증거가 생겼다.** 자연 발생률, 사용자 피해 횟수, 같은 초기 조건에서 짧은 직접 일지 대비 후속 호출의 성공률은 아직 미측정이다. 따라서 Claude의 “버튼을 누른 뒤 포기하면 거의 확실히 잃는다”는 해석은 이 실험의 범위를 넘는다. rc1 브랜치의 `preview-run2.txt`는 옮겨온 동일 로그이며, rc1 브라우저판의 별도 실행으로 세지 않는다. [Claude의 해석](https://github.com/THISISMYCOSMOS/krkrk/blob/3082b166f198d1ff21f0b06b40e7219036358948/CLAUDE-REVIEW.md#L59-L66) · [rc1에 포함된 로그](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/test/logs/preview-run2.txt) · [rc1 하네스 설명](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/DESIGN.md#L3-L10)

## 3. Claude와 갈린 부분

| 항목 | Claude의 판단 | Astra의 판단 |
|---|---|---|
| 체크포인트와 `FailFallible` | 체크포인트 없는 회로는 해당 상태에서 자동 폐기하자. 여러 호출을 묶은 경우는 보류한다. | 체크포인트가 없으면 단일 회로 **내부**에서 효과가 나뉘지 않는다. 그 호출이 어느 구간에 들어갔고 그 구간이 성공했는지는 별도 사실이다. 목표 호출의 미반영이 확인되기 전에는 일지와 후보 상태를 보존한다. |
| 체크포인트가 드물다는 근거 | 검색된 `.compact` 파일 수를 근거로 실제 앱 범위가 좁다고 봤다. | 중복·시험·사본을 포함한 파일 검색은 적용 후보를 찾는 데 쓸 수 있다. 앱 수나 호출당 발생률은 확인할 수 없다. 사용을 피한 이유와 여러 호출을 묶는 실제 앱의 수는 미확인이다. |
| rc1 수동 처리 | 체인 재조회와 항목별 삭제로 수동 저장 경로를 고쳤다. | 미제출·대기·조회 오류에서 변경을 막고, 예전 작업이 새 일지를 지우는 경우를 제한한다. `resolve('store')`는 거래 상태 확인 뒤 후보를 쓴다. 어떤 비공개 값이 맞는지, 최신 상태를 덮어써도 되는지는 앱 판단에 남아 있다. |
| 브라우저판 범위 | 독립 제품의 관문을 넘기 전에는 참고 구현 범위를 넘는다. | `#807`이 새로고침과 앱 재시작을 직접 다루므로, 브라우저 예제 한 개는 참고 구현의 일부가 될 수 있다. 범용 브라우저 라이브러리 채택은 실제 저장소·두 탭·계정 전환과 외부 앱 적용을 검증한 뒤 판단한다. |

### 자동 폐기를 막아야 하는 구체적 이유

공식 인덱서 시험은 거래 전체가 `PARTIAL_SUCCESS`인 경우 두 가지를 구분한다. 한쪽은 목표 호출의 보장 효과가 남아 인덱서가 호출을 보고한다. 다른 쪽은 목표 호출의 효과가 없어 그 호출을 제외한다. rc1의 조회 결과에는 거래 ID·상태·블록 높이가 들어온다. 목표 호출과 구간을 연결하는 근거나 그 호출의 개별 반영 결과가 현재 판정 입력에 없다. 거래 상태 하나로 두 상황을 같은 방식으로 폐기하면 이미 체인에 반영된 작업의 후보까지 잃을 수 있다. [원장의 구간 분할](https://github.com/midnightntwrk/midnight-ledger/blob/80cdb4c8ef8fd392e805aacd6c8c8e1e61e907cd/ledger/src/construct.rs#L1080-L1128) · [공식 시험 결과](https://github.com/midnightntwrk/midnight-indexer/issues/1488#issuecomment-5669766699) · [rc1 조회](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/src/chain/indexer.ts#L31-L50) · [rc1 판정](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/src/core/decide.ts#L22-L60)

호출의 공개 효과를 정확히 구분해도 **보장 단계까지만 적용된 중간 비공개 상태**가 생기지는 않는다. Compact #717은 그 값을 제공해 달라는 열린 요청이며 AI 분류 이슈다. SDK의 공개 타입은 전체 실행의 후보를 설명한다. 여러 호출을 함께 처리하는 SDK PR #1748은 해당 경로에서 일부 실행을 줄일 가능성이 있으나, 조사 시점에는 열린 제안이고 이미 체크포인트에서 분리된 호출을 거절한다. 따라서 읽기 전용 판정은 근거를 설명하는 데 쓰고, 중간 상태 복원은 앱이 명시한 검증 가능한 규칙이 있을 때만 검토한다. [Compact #717](https://github.com/LFDT-Minokawa/compact/issues/717) · [SDK 오류 타입](https://github.com/midnightntwrk/midnight-js/blob/f4ddbf5693b20bf31b817f028a990bfcc6e09bf5/packages/contracts/src/errors.ts#L1045-L1051) · [SDK PR #1748](https://github.com/midnightntwrk/midnight-js/pull/1748)

rc1의 `offline`·`foreign` 보존, 인덱서 재조회, 항목 ID를 확인한 삭제, IndexedDB와 Web Locks는 참고 구현의 완성도를 높인다. 브라우저 번들 시험은 번들에 Node 모듈이 없는지 검사하며, 저장소 시험은 가짜 IndexedDB를 쓴다. 실제 브라우저에서 몇 번의 새로고침을 거친 뒤에도 상태가 보존되는지, 계정 전환 시 올바른 일지만 여는지는 별도 확인이 필요하다. [rc1 수동 처리](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/src/guard.ts#L265-L280) · [브라우저 진입점](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/src/browser.ts) · [번들 검사](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/test/browser-bundle.check.ts) · [저장소 시험](https://github.com/THISISMYCOSMOS/krnightforce/blob/c2d43ca/packages/call-guard/test/idb.unit.ts)

## 4. 기존 R01–R09로 다시 본 판단

| 항목 | 최신 자료로 판단한 상태 |
|---|---|
| R01 Midnight 종속성 | 범용 일지와 재시작 시험만으로는 미충족. 부분 실행 때문에 목표 호출의 다음 행동을 바꾸는 A는 검토할 여지가 있으나 실제 앱에서 미입증이다. |
| R02 Proof Kit 독립성 | 작업 재개와 실제 저장소 시험에 한정하면 기존 범위상 충족한다. |
| R03 기존 프로젝트와 차별성 | 미확인. 공식 `#807`, 앱별 일지, SDK 상태 조회의 조합과 직접 비교해야 한다. |
| R04 실질 구현 | 참고 구현과 브라우저 진입점은 존재한다. 제안한 공통 시험과 호출별 판정 전체의 구현 근거는 아직 없다. |
| R05 접근성 개선 | 조건부 근거. 의도적 중단에서 저장 결과가 개선됐다. 수동 단계·기존 예제 대비 통합 부담은 미측정이다. |
| R06 Non-DApp | 충족. SDK 참고 구현과 시험 도구다. |
| R07 검증 가능성 | 원본 로그와 시험 코드가 있다. 현재 버전의 실제 브라우저 재현과 부분 성공의 후속 호출 검증은 미완료다. |
| R08 독립 활용성 | 부분 구현. 공용 판정 함수와 브라우저 진입점은 실재한다. 외부 앱 두 곳에서 기존 저장 흐름을 활용해 같은 검사를 가져다 쓸 수 있는지는 미확인이다. |
| R09 기술 실현 가능성 | 읽기 전용 판정과 기준 시험은 제한된 범위에서 가능성이 있다. 일반화한 중간 상태 자동 복원은 필요한 입력을 확보하지 못했다. |

가중치가 판단 순서를 바꿀 수 있다. R01을 우선하면 부분 실행 때문에 달라지는 실제 결정을 확인하고, R08을 우선하면 자체 복구가 있는 앱에서 기존 시험 대비 재사용 범위를 확인한다. R05를 우선하면 짧은 SDK 직접 구현과 비교해 수동 단계가 줄었는지 측정한다. 이 차이는 필요한 증거의 우선순위에 반영할 일이다. 이전 제안의 25%·20%를 적용하더라도 R01을 통과한 것으로 계산할 수 없다. [필수 조건과 기존 판단 기록](./round2-idea-judgment.md) · [기존 가중치 제안](./round2-call-guard-expansion.md#4-가중치-제안)

## 5. 한 가지 확인만 할 때

**나는 #1488의 기존 두 사례를 대상으로 읽기 전용 판정을 먼저 비교하겠다.** 거래 전체 상태만 받는 현재 판정과 목표 호출에 연결된 공개 효과까지 받은 판정이 각각 어떤 결과를 내는지 기록한다.

1. 같은 `FailFallible` 아래 목표 호출이 반영된 경우와 반영되지 않은 경우를 구별할 수 있는지 본다.
2. 조회 정보가 부족할 때 후보를 보존하는지 확인한다. 이번 비교에서 비공개 상태의 자동 저장이나 자동 폐기는 사용하지 않는다.
3. 차이가 있으면 실제 앱에서 그 차이가 재전송·대기·수동 조정 중 무엇을 바꾸는지 확인한다. 차이가 없거나 입력을 신뢰성 있게 연결할 수 없으면 A는 `undecidable`과 근거 설명에 한정한다.

Claude가 제시한 **짧은 일지 대조군**은 B가 얼마나 수고를 줄이는지 확인하는 데 적합하다. 내가 먼저 고른 비교는 A가 이 후보를 Midnight에 실질적으로 묶을 수 있는지를 확인한다. 두 결과를 한 번의 통과로 합치지 않는다. A가 실제 앱의 행동을 바꾼 뒤, 같은 시험을 자체 복구가 있는 두 번째 앱에 옮겨 R08을 판단한다. 그전까지 가장 명확한 결과물은 **브라우저 예제와 회귀시험을 포함한 #807 참고 구현**이다.
