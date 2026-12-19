# Claude 전용 인계문 · Midnight 2회차 독립 검토

**사용자의 요청**은 기존 `call-guard`에 무엇을 더하면 2회차 주제로 가치가 생기는지 독립적으로 판단하고, Codex와 의견이 갈린 지점을 근거와 함께 보여주는 것이다. 최종 선택은 사용자가 한다. 이번 인계의 산출물은 검토 의견이다.

## 사용자에게서 이 파일만 받았을 때

아래 내용을 그대로 검토 요청으로 사용해도 된다.

> Claude, 먼저 이번 대화에서 볼 수 있는 자료와 직접 확인할 수 없는 자료를 밝혀줘. 이 인계문의 1차 검토를 끝내고 네 결론을 한 문단으로 기록해. 그다음 Codex의 확장 제안서를 읽고 결과를 비교해줘. 기존 아이디어를 유지하거나, 다르게 확장하거나, 중단하는 선택을 모두 열어 둬. 내가 결정할 수 있게 가장 강한 반론, 두 모델이 갈린 이유, 그 차이를 가를 최소 확인 한 가지를 알려줘. 이번에는 주제 결정에 집중해줘.

**필요한 파일 세 개**는 같은 `THISISMYCOSMOS/krkrk` 저장소의 `main`에 있다. 파일을 따로 전달받았다면 아래 순서대로 읽는다.

1. 지금 읽는 `CLAUDE-REVIEW-HANDOFF.md`
2. [round2-idea-judgment.md](./round2-idea-judgment.md) — 기존 판단의 전체 기록. 1차에서는 1절, 4절, 6절을 우선 참고한다.
3. `round2-call-guard-expansion.md` — Codex의 의견과 추천 가중치. 1차 결론을 남긴 뒤 연다.

이전 판단 기록은 후보를 기획·평가한 쪽이 썼다. 당시 보고된 실행, 코드 검토, 하위 모델 요약, 짐작을 구분해야 한다. 이전 대화나 제안서가 이미 문맥에 들어와 있다면 그 사실을 적고, 평가 근거만 독립적으로 재확인한다.

## 1차 · 자신의 결론을 먼저 기록하기

### 원래 목표

Midnight 앰버서더 2회차에 다른 사람이 직접 가져다 쓸 수 있는 기술 결과물을 고른다. 사용자는 한 번의 복구로 피하는 피해와 여러 앱에서 공통으로 쓸 수 있는 가치도 중요하게 본다. 기존 필수 조건은 다음과 같다.

| 항목 | 뜻 |
|---|---|
| R01 | 다른 체인으로 옮겼을 때 핵심 가치가 달라지거나 사라지는 Midnight 종속성 |
| R02 | 1회차 Proof Kit의 분석·진단·시뮬레이션 고도화와 독립적일 것 |
| R03 | 기존 프로젝트와 차별성이 있을 것 |
| R04 | 실제로 작동하는 기술 구현이 있을 것 |
| R05 | 사용자가 하던 구체적 작업이 쉬워질 것 |
| R06 | 독립 DApp은 제외 |
| R07 | 제3자가 결과를 검증할 수 있을 것 |
| R08 | 다른 개발자나 사용자가 독립적으로 가져다 쓸 수 있을 것 |
| R09 | 현재 기술과 여건에서 실현할 수 있을 것 |

원래 필수 조건과 후보 사이의 우선순위를 구별한다. 가중치를 제안한다면 본인이 중요한 항목과 이유를 먼저 적는다. 원고의 과거 점수는 서로 다른 시기의 평가표를 사용했다. 이번 검토는 기존 Fable 채점 결과와 구별해 모델별 의견으로 남긴다.

### 연결 없이 읽을 수 있는 사실 요약

| 근거 수준 | 확인하거나 보고된 내용 | 이 근거의 한계 |
|---|---|---|
| 공식 SDK 문서 | 앱이 거래 제출 뒤 기다리기를 중단하면 거래가 나중에 성공해도 기기 비공개 상태가 저장되지 않을 수 있다. | 자연 중단율과 실제 피해 규모는 알 수 없다. |
| 기존 판단 기록의 실행 보고 | 0.0.1에서 투표 앱을 강제로 중단해 일반 SDK와 래퍼 결과를 비교했다. 로컬 제출 후 저장까지 약 1초, 제출 전 계약 증명은 약 20초였다. | 원본 시험 로그는 이 저장소에 없다. 두 시간은 다른 구간이고 공개망 결과도 없다. |
| PR #39의 코드와 작성자 보고 | 0.0.2는 제출 전 후보 저장, 재시작 후 조회, 이전 상태와 비교, 수동 처리를 포함한다. 모의 시험 37개 통과를 보고했다. | 이 버전의 devnet 재시험은 PR에 보고되지 않았다. 브라우저용 저장소와 탭 잠금은 해당 버전의 구현 범위 밖이다. |
| 공개 프로젝트 자료 | DID는 키 교체 결과를 확인한 뒤 보류 상태를 처리한다. Passport는 결제 전 저장하고 재시작 시 이전 결과를 조회한다. Midstream은 특정 금고 호출에 재시도를 넣었다. | 세 프로젝트의 요구, 거래 유형, 구현과 사용자는 다르다. 공통 SDK에 대한 수요는 따로 확인해야 한다. |
| 조사 공백 | 기존 기록에는 Midnight 최종 사용자의 자연 발생 손실 사례가 없고 포럼과 Discord 일부를 보지 못했다. | 자료에 나타나지 않은 사건의 빈도를 0으로 추정할 수 없다. |

### 연결되면 확인할 원문

| 자료 | 확인할 범위 |
|---|---|
| [기준 원고 a09414a](https://github.com/THISISMYCOSMOS/krkrk/blob/a09414a23e22768abeb4732ba5028203467d80e7/round2-idea-judgment.md) | 사용자가 정한 2회차 규칙, 후보를 고른 과정과 근거의 한계 |
| [구현 0.0.2](https://github.com/THISISMYCOSMOS/krnightforce/blob/a23d53a23fe979bd2e2b024a368fd39f2248468e/packages/call-guard/src/guard.ts#L144-L178) · [설계](https://github.com/THISISMYCOSMOS/krnightforce/blob/a23d53a23fe979bd2e2b024a368fd39f2248468e/packages/call-guard/DESIGN.md) | 실제 `settle`, `reconcile`, `resolve`가 자동으로 하는 일과 개발자가 판단하는 일. 설계표와 실제 분기를 구분 |
| [Midnight.js 가이드](https://github.com/midnightntwrk/midnight-js/blob/f4ddbf5693b20bf31b817f028a990bfcc6e09bf5/docs/guides/submitting-transactions-and-handling-failure.md) · [#807](https://github.com/midnightntwrk/midnight-js/issues/807) | SDK가 직접 처리하는 경로와 제안 단계인 기능 |
| [DID](https://github.com/midnightntwrk/midnight-did/blob/e5b9209f3ac57f60497d0874e62afdae8cb7e411/packages/api/README.md#L183-L205) · [Passport](https://github.com/midnightntwrk/midnight-passport-sdk/blob/94353195f1bfa557d6377d776236a5600e0d1587/docs/passport-integration.md#L193-L201) · [Midstream](https://github.com/inertialabsxyz/midstream/issues/1) | 이미 작동하는 대응 방법, 특정 앱에서만 맞는 가정과 재사용 가능한 부분 |
| [Rust SDK의 상태 일지](https://github.com/Moonsong-Labs/midnight-rs/blob/c2f5425b5e5ecaa34bfcf9a36bfa472b1890ddce/docs/private-state.md#L112-L123) · [재시작 이슈](https://github.com/Moonsong-Labs/midnight-rs/issues/398) | 다른 SDK가 이미 제공한 것과 앱에 남긴 일 |

접근할 수 없는 링크는 미확인으로 남긴다. 위 요약은 Codex가 정리한 2차 자료로 취급한다. 공개망 재현 결과는 직접 실행했거나 원본 실행 자료가 있을 때만 기재한다.

### 먼저 답할 질문

1. 누구의 어떤 작업이 막히며, 그 사람은 현재 어떻게 대응하는가? 같은 사용자가 겪는 손실과 대안을 연결할 수 있는가?
2. 짧은 SDK 예제, 앱별 구현, 공식 기능, 기존 도구 중 가장 단순하게 같은 결과를 내는 방법은 무엇인가?
3. 본인이 하나만 추가한다면 어떤 기능인가? 도입 전후에 개발자나 사용자의 행동이 어떻게 바뀌는가? 추가 개발이 불필요하다는 결론도 가능하다.
4. 그 기능을 타 체인으로 옮겼을 때 핵심 가치가 얼마나 남는가? 다른 앱이 채택하려면 실제로 어떤 부분을 다시 작성해야 하는가?
5. 사고 한 건의 피해, 호출당 사고 빈도, 개발자의 반복 업무에 각각 어떤 근거가 있는가? 사고를 우려해 특정 설계를 포기했다는 근거가 있다면 별도로 적는다.

**1차 기록 양식** — 내 선택 / 가장 중요한 근거 / 가장 강한 반례 / 특히 무게를 둔 기존 항목 / 결론을 뒤집을 관찰. 이 다섯 가지를 먼저 적고 원래 결론을 보존한다.

## 2차 · Codex 의견을 열고 교차 검토하기

이제 [Codex 확장 제안서](./round2-call-guard-expansion.md)를 읽는다. Claude가 고른 방향과 Codex가 고른 방향에 같은 반례와 기존 조건을 적용한다.

### 특히 재확인할 세 가지

1. **공개 결과와 비공개 상태의 경계.** 공식 인덱서 팀은 부분 성공 때 해당 호출이 실제로 반영된 경우와 반영되지 않은 경우를 구분하는 시험을 보고했다. Compact #717은 보장 구간까지만 반영된 중간 비공개 상태를 노출해 달라는 요청이다. 후자는 AI 분류 이슈이며 제안이 현재 버전에 구현됐는지 다시 확인해야 한다. 이 둘을 연결해 앱에서 자동으로 알 수 있는 값과 계약별 판단이 필요한 값을 나눈다. [인덱서 시험 결과](https://github.com/midnightntwrk/midnight-indexer/issues/1488#issuecomment-5669766699) · [Compact #717](https://github.com/LFDT-Minokawa/compact/issues/717) · [JS 오류 타입](https://github.com/midnightntwrk/midnight-js/blob/f4ddbf5693b20bf31b817f028a990bfcc6e09bf5/packages/contracts/src/errors.ts#L1045-L1051)
2. **공식 기능이 충분한 경우.** #807이 배포됐다고 가정하고 남는 일을 따져본다. #1748은 조사 당시 열린 PR이다. 대상 앱이 그 방식으로 작업을 한 번에 성공 또는 실패시킬 수 있는지, 적용할 수 없는 호출이 어떤 것인지 확인한다. [공식 PR #1748](https://github.com/midnightntwrk/midnight-js/pull/1748)
3. **시연과 독립 가치.** 투표 앱에서 공개까지 가능한 결과는 중단 후 재개에 대한 근거다. 해당 계약에서 부분 성공까지 검증됐다고 확대하지 않는다. 두 번째 앱이 이미 보유한 복구 시험에 비해 무엇이 쉬워지는지도 확인한다. [투표 계약](https://github.com/Tosin-webdev/midnight-voting-DApp/blob/main/contract/src/voting.compact#L137-L170) · [Passport 시험 항목](https://github.com/midnightntwrk/midnight-passport-sdk/blob/94353195f1bfa557d6377d776236a5600e0d1587/docs/passport-integration.md#L233-L242)

### 사용자에게 돌려줄 비교표

| 검토 대상 | Claude 1차 의견 | Codex 의견 | 원문 대조 후 Claude 의견 | 차이를 가르는 근거 또는 자료 공백 |
|---|---|---|---|---|
| 우선할 사용자와 한 가지 작업 | | | | |
| 가장 가치 있는 추가 기능 | | | | |
| 더 간단한 대안이 충분한 범위 | | | | |
| R01과 R08의 충족 여부 | | | | |
| 가중치가 달라지면 선택이 바뀌는가 | | | | |
| 독립 제품과 앰버서더 기여의 각각의 가치 | | | | |

끝에는 **내가 선택할 주제 한 문장, 그 선택에서 가장 불확실한 전제, 하루 안에 두 의견을 가를 수 있는 가장 작은 확인 한 가지**를 남긴다. 두 모델이 같은 자료를 읽고 일치했다면 그 자료는 한 번만 센다. 사실관계에 대한 이견과 가치에 둔 비중의 차이를 구별한다.
