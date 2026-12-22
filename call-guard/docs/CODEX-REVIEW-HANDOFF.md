# call-guard 검토 인계

call-guard를 할 수 있는 한 깊게 검토해 주세요. 무엇을 어떤 순서와 방법으로 볼지는 스스로 판단해 주세요.

## 무엇이고 어디 있나

- Midnight DApp에 붙이는 midnight-js 6 래퍼입니다. 계약 호출이 중간에 끊겨도 체인에 반영된 효과와 기기의 비공개 상태가 어긋나지 않게 하는 것이 목적입니다.
- 저장소: https://github.com/THISISMYCOSMOS/krkrk
- 커밋: `70ac09bff3a4ba520f67c06b4a502a0b563b1c6d` (0.1.1-rc3 후보, 아직 고정 전)
- 폴더: `call-guard/`

## 주장

- "직접 짜지 않고, 잘 짠 직접 구현과 같은 만큼 지킨다." 아직 측정하지 않은 주장입니다.
- 세부 주장과 주장하지 않는 것: `README.md`. 지킨다고 하는 조건: `docs/INVARIANTS.md`.

## 이미 아는 것

- 한계: `README.md`의 "한계".
- 이전 판(0.1.1-rc2)은 직접 짠 대조군과의 비교 시험에서 미통과였습니다: `docs/gate3/T3-RESULT.md`.
- 이전 검토와 처리 기록: `docs/FABLE-*`, `docs/CODEX-*`, `docs/gate3/ACCEPT-*`, 저장소 `main`의 `ASTRA-*`.
- 이 판에서 안 돌린 시험: 인수 시험 2차(실제 devnet), 5판 기준의 T3, Preview, 실제 Lace에 붙인 실행. 1차 인수 시험은 통과하지 못했고 그 뒤 고친 판입니다: `docs/gate3/ACCEPTANCE-RC3.md`.
- 남은 문제: 지갑이 거절로 답한 거래가 30초 창 뒤에 반영되면 두 번 반영되고 `conflict`로 드러납니다. 속성 시험 모델은 드문 경우 셋을 예외로 둡니다: `test/invariants.prop.ts`의 `untold`, `racedAway`, 그리고 I14의 남은 틈.
- 완료 기준과 시험 설계: `docs/COMPLETION-CRITERIA-V2.md`, `docs/gate3/`.

## 조건

- `call-guard/docs/gate3/g3-control/`과 `call-guard/docs/gate3/t2-diy/`는 열지 않습니다. 앞으로 할 비교 시험의 봉인 자료입니다. 열었다면 알려 주세요.
- 제품 코드는 고치지 않습니다. 실험은 복사본에서 합니다.
- 공개 네트워크에 거래를 보내거나 이슈·댓글을 남기지 않습니다.

## 결과

- 대상 커밋에서 `codex/call-guard-review-<모델 이름>` 브랜치를 만들고 `review-evidence/<모델 이름>-<커밋 앞 7자>/`에 보고서와 재현 코드·출력을 올려 주세요. 다른 브랜치에는 올리지 않습니다.
- 지적마다 `파일:줄`과 근거를 붙이고, 직접 돌려 확인한 것과 읽기만 한 것을 구분해 주세요. 확인하지 못한 범위도 적어 주세요.
- 마지막 답에 보고서 전문을 붙여 주세요.
