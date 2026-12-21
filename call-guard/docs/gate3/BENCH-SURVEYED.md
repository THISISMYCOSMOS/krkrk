# call-guard 장면: 출처 "조사 앱" (BENCH.md 밖에서 더한 것)

`BENCH.md`(bench/1)는 봉인돼 있어 고치지 않아요. 이 파일은 따로 더하는 출처 **"조사 앱"**이에요. 출처는 시험 대상 앱 조사 기록(프로젝트 파일 `call-guard-hidden-errors-2026-12-22/FINDINGS.md` 2절 유형 6, 3절 N6, 4절)이에요. 코드 읽기로만 찾았고, lab에서 아직 재현하지 않았어요. 돌린 결과도 없어요.

## 세는 법

- 이 장면은 **"나은 칸" 수에 넣지 않아요**(G3·T3의 격자·남·대조군 편 몫에 들지 않아요). 가치 숫자에도 넣지 않아요.
- 결과를 적게 되면 "조사 앱" 줄에 따로 적고 다른 출처와 합치지 않아요.
- 이유: 장면을 개발 쪽이 골랐어요. 그리고 H13·H14는 battleship과 같은 게임 구조라서 G1 battleship을 겨냥할 수 있어요. 줄 내용 해시 비교는 서로 베꼈는지만 알려 줘요(FINDINGS 4절: examples 쪽 2,893줄 중 같은 줄 11줄, 같은 파일 0개).
- G1 결과표의 battleship 행에는 **"같은 게임 구조 장면"**이라고 표시해요.
- G1 네 곳은 모두 본 앱이에요(`docs/COMPLETION-CRITERIA-V2.md` 5절 G1). N1(조용한 새 비밀 막기, 아직 사용자 승인 전) 행은 battleship·shielded-chips에서 본 행이에요. 가치 주장은 그 두 곳을 뺀 숫자로 해요.

## 장면

앱: bricktowers/midnight-seabattle `77d7b15`(G1 판정 앱이 아니에요).

| 번호 | 장면 | 근거 위치 (FINDINGS 2절) | 보호가 없을 때 예상 실패 | 확신 | battleship 행 표시 |
|---|---|---|---|---|---|
| H13 | 확정 전에 상태를 쓰고, 다시 보내요. `set_board`로 배치를 먼저 쓴 뒤 `join_p1`을 제출해요. 제출 중 새로고침(앱 FAQ가 권해요)하고 다시 해요 | `battleship-api/src/index.ts:190-195`, `battleship-ui/src/components/Setup.tsx:161-181` | 새 배치로 덮어쓴 뒤 첫 join이 옛 배치로 착지해요. 어떤 턴도 증명하지 못하고, 두 번 보내기가 돼요 | 중간~높음 | 같은 게임 구조 장면 |
| H14 | 착지 뒤 확정 전에 새로고침해요. 턴마다 바뀌는 배 상태는 finalize 뒤에만 저장돼요 | `battleship-west-contract/src/index.ts:158-171`, `battleship-ui/src/components/FAQ.tsx:96-99` | 낡은 상태로 증명해서 해시가 안 맞고 게임이 멈춰요 | 중간 | 같은 게임 구조 장면 |
