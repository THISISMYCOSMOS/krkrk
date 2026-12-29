# 상황표 (완료 기준 13)

> 이 문서는 `docs/status/`에서 만들어요. 손으로 고치지 마세요: `node docs/status/make.ts`

사람이나 앱이 할 수 있는 일(가로)마다, 지금까지 문제가 난 상황(세로)에서 무엇이 되는지를 적은 표예요. 칸은 넷 중 하나예요: **지킴**(시험이 그 상황을 실제로 만들고 봤어요), **일어날 수 없음**(까닭과 코드 위치), **안 지킴**(한계 문서의 번호), **빈칸**. 시험이 결함을 보여 주는 칸은 **빨강**으로 남겨요. 표는 가짜 체인, 가짜 지갑, 가짜 증명 위의 결과예요. 실제 망에서 본 것은 [EVIDENCE.md](EVIDENCE.md)에 있어요.

| 길 | 지킴 | 일어날 수 없음 | 안 지킴 | 그중 모르게 잃거나 두 번 되는 것 | 빨강 | 빈칸 |
|--|--|--|--|--|--|--|
| 브라우저 시작 길 | 466 | 35 | 9 | 0 | 0 | 0 |
| Node 길 | 479 | 22 | 9 | 0 | 0 | 0 |
| 문서·도구·API | 18 | 0 | 0 | 0 | 0 | 1 |

## 빨강: 시험이 보여 준 결함

심한 것부터예요. 1은 상태를 잃거나 두 번 될 수 있는 것, 2는 막다른 길이거나 틀린 문장이에요.

| # | 심함 | 무엇 | 칸 |
|--|--|--|--|

## 브라우저 시작 길 한눈에

✓ 지킴 · 일어날 수 없음 △ 안 지킴 ✗ 빨강

| 상황 | 보통 호출 | 비공개 상태 없는 호출 | 묶음 | 배포 | 관리 키 교체 | 이체 | 여러 단계 | 백업 | 복구 | 옮겨 오기 | 처음 참여 | 다시 맞추기 | 반환값 받기 | 그만두기 | 문서 예시 그대로 돌리기 |
|--|--|--|--|--|--|--|--|--|--|--|--|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 끊김: 넘긴 직후에 끊김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 끊김: 들어간 뒤 저장 전에 끊김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 끊김: 전원 끊김(저장소가 뒤로 감) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 지갑: 거절 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 지갑: 답 없음 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 지갑: 연결 끊김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 지갑: 거절이라 했는데 들어감 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | △ | ✓ | △ | ✓ | ✓ | ✓ | △ | △ | △ | · | · | △ | △ | △ | △ |
| 체인: 노드 거절 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 체인: 일부만 성공 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 체인: 인덱서 멈춤이나 틀린 답 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 체인: 다른 망, 새로 만든 망 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 체인: SDK나 네트워크가 새 판 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 같은 요청 다시 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 다른 요청 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 두 번째 탭이나 프로세스 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 다른 기기 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 계정 바꿈 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 계정 표기가 바뀜 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 누를 때마다 새 인자 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 저장: 쓰기·읽기 실패 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 저장: 저장소 지워짐 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | ✓ | ✓ | ✓ | · | ✓ | · | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ |
| 증명: 증명 서버 답 없음 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 증명: DUST 부족 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 때: 늦게 온 옛 답 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 때: 두 작업이 동시에 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 때: 멈췄다 깬 탭이나 프로세스 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 때: 약속한 기다림을 넘김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 앱: Map·Set·Date 같은 값 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 앱: 앱이 상태를 새 값으로 덮어씀 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 앱: 비밀번호의 NFC·NFD | · | · | · | · | · | · | · | · | ✓ | ✓ | · | · | · | · | · |

`△!`는 안 지키면서 사람에게도 말하지 않는 칸이에요. 상태를 잃거나 두 번 될 수 있어요.

## Node 길 한눈에

✓ 지킴 · 일어날 수 없음 △ 안 지킴 ✗ 빨강

| 상황 | 보통 호출 | 비공개 상태 없는 호출 | 묶음 | 배포 | 관리 키 교체 | 이체 | 여러 단계 | 백업 | 복구 | 옮겨 오기 | 처음 참여 | 다시 맞추기 | 반환값 받기 | 그만두기 | 문서 예시 그대로 돌리기 |
|--|--|--|--|--|--|--|--|--|--|--|--|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 끊김: 넘긴 직후에 끊김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 끊김: 들어간 뒤 저장 전에 끊김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 끊김: 전원 끊김(저장소가 뒤로 감) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 지갑: 거절 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 지갑: 답 없음 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 지갑: 연결 끊김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 지갑: 거절이라 했는데 들어감 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | △ | ✓ | △ | ✓ | ✓ | ✓ | △ | △ | △ | · | · | △ | △ | △ | △ |
| 체인: 노드 거절 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 체인: 일부만 성공 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 체인: 인덱서 멈춤이나 틀린 답 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 체인: 다른 망, 새로 만든 망 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 체인: SDK나 네트워크가 새 판 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 같은 요청 다시 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 다른 요청 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 두 번째 탭이나 프로세스 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 다른 기기 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 계정 바꿈 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 계정 표기가 바뀜 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 사람: 누를 때마다 새 인자 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 저장: 쓰기·읽기 실패 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 저장: 저장소 지워짐 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | ✓ | ✓ | ✓ | · | ✓ | · | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ |
| 증명: 증명 서버 답 없음 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 증명: DUST 부족 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | · | ✓ | ✓ | ✓ | ✓ |
| 때: 늦게 온 옛 답 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 때: 두 작업이 동시에 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 때: 멈췄다 깬 탭이나 프로세스 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 때: 약속한 기다림을 넘김 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 앱: Map·Set·Date 같은 값 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 앱: 앱이 상태를 새 값으로 덮어씀 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 앱: 비밀번호의 NFC·NFD | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

`△!`는 안 지키면서 사람에게도 말하지 않는 칸이에요. 상태를 잃거나 두 번 될 수 있어요.

## 칸마다

"보이는 것"은 시험이 그 칸에서 차례로 들은 것이에요. 두 길 다 권고 코드이고(문장은 맨 아래), 괄호 안은 버튼을 누르거나 다시 연 뒤에 나온 것이에요. 시험 파일을 `WRITE=1 node <파일> <칸>`으로 돌리면 그 줄이 나와요.

### 브라우저 시작 길: 보통 호출

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done saved` | `situations.unit.ts` `[b.call.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.unit.ts` `[b.call.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.unit.ts` `[b.call.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (opened: saved, saved) > already-done saved` | `situations.unit.ts` `[b.call.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.unit.ts` `[b.call.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done saved` | `situations.unit.ts` `[b.call.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done saved` | `situations.unit.ts` `[b.call.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.unit.ts` `[b.call.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.call.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > (in effect 2 times: double-landing)` | `situations.unit.ts` `[b.call.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.unit.ts` `[b.call.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.unit.ts` `[b.call.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting checking > already-done saved` | `situations.unit.ts` `[b.call.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.call.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.unit.ts` `[b.call.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.call.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok > waiting previous-call-open > ok` | `situations.unit.ts` `[b.call.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.call.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.call.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.unit.ts` `[b.call.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > already-done saved > ok > (there: restored)` | `situations.unit.ts` `[b.call.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.call.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > already-done saved > not-sent not-sent again > waiting checking` | `situations.unit.ts` `[b.call.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > already-done saved` | `situations.unit.ts` `[b.call.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `waiting previous-call-open > needs-person changed-elsewhere > (opened: nothing) > ok` | `situations.unit.ts` `[b.call.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.call.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.unit.ts` `[b.call.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.call.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: previous-call-open)` | `situations.unit.ts` `[b.call.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.unit.ts` `[b.call.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.unit.ts` `[b.call.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > already-done saved > ok > not-sent app-bug` | `situations.unit.ts` `[b.call.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (the write is refused) > ok` | `situations.unit.ts` `[b.call.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 비공개 상태 없는 호출

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done saved` | `situations.unit.ts` `[b.plain.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.unit.ts` `[b.plain.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.unit.ts` `[b.plain.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (opened: saved, saved) > already-done saved` | `situations.unit.ts` `[b.plain.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.unit.ts` `[b.plain.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done saved` | `situations.unit.ts` `[b.plain.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done saved` | `situations.unit.ts` `[b.plain.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.unit.ts` `[b.plain.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.plain.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.plain.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.unit.ts` `[b.plain.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.unit.ts` `[b.plain.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting checking > already-done saved` | `situations.unit.ts` `[b.plain.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > not-sent backup-first again > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.plain.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.unit.ts` `[b.plain.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.plain.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok` | `situations.unit.ts` `[b.plain.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.plain.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.plain.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.unit.ts` `[b.plain.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > already-done saved > ok > (there: restored)` | `situations.unit.ts` `[b.plain.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > already-done saved > (opened: saved, saved) > already-done saved` | `situations.unit.ts` `[b.plain.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > not-sent not-sent again` | `situations.unit.ts` `[b.plain.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > not-sent backup-first again > (restored: restored) > already-done saved` | `situations.unit.ts` `[b.plain.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `waiting previous-call-open > ok` | `situations.unit.ts` `[b.plain.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.plain.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.unit.ts` `[b.plain.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.plain.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: state-missing)` | `situations.unit.ts` `[b.plain.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.unit.ts` `[b.plain.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.unit.ts` `[b.plain.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(as an argument: ok) > ok` | `situations.unit.ts` `[b.plain.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (written beside it) > ok` | `situations.unit.ts` `[b.plain.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 묶음

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done saved` | `situations.unit.ts` `[b.batch.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.unit.ts` `[b.batch.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.unit.ts` `[b.batch.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (opened: saved, saved) > already-done saved` | `situations.unit.ts` `[b.batch.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.unit.ts` `[b.batch.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done saved` | `situations.unit.ts` `[b.batch.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done saved` | `situations.unit.ts` `[b.batch.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.unit.ts` `[b.batch.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.batch.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > (in effect 2 times: double-landing)` | `situations.unit.ts` `[b.batch.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.unit.ts` `[b.batch.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.unit.ts` `[b.batch.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting checking > already-done saved` | `situations.unit.ts` `[b.batch.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.batch.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.unit.ts` `[b.batch.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.batch.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok > waiting previous-call-open > ok` | `situations.unit.ts` `[b.batch.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.batch.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.batch.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.unit.ts` `[b.batch.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > already-done saved > ok > (there: restored)` | `situations.unit.ts` `[b.batch.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.batch.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > already-done saved > not-sent not-sent again > waiting checking` | `situations.unit.ts` `[b.batch.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > already-done saved` | `situations.unit.ts` `[b.batch.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `waiting previous-call-open > needs-person changed-elsewhere > (opened: nothing) > ok` | `situations.unit.ts` `[b.batch.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.batch.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.unit.ts` `[b.batch.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.batch.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: previous-call-open)` | `situations.unit.ts` `[b.batch.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.unit.ts` `[b.batch.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.unit.ts` `[b.batch.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > already-done saved > ok > not-sent app-bug` | `situations.unit.ts` `[b.batch.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (the write is refused) > ok` | `situations.unit.ts` `[b.batch.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 배포

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done deployed` | `situations.unit.ts` `[b.deploy.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: deployed) > already-done deployed` | `situations.unit.ts` `[b.deploy.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: deployed) > already-done deployed` | `situations.unit.ts` `[b.deploy.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: deployed) > (opened: deployed, deployed) > already-done deployed` | `situations.unit.ts` `[b.deploy.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.unit.ts` `[b.deploy.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done deployed` | `situations.unit.ts` `[b.deploy.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done deployed` | `situations.unit.ts` `[b.deploy.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.unit.ts` `[b.deploy.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.deploy.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.deploy.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.unit.ts` `[b.deploy.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.unit.ts` `[b.deploy.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > waiting offline > waiting previous-call-open > already-done deployed` | `situations.unit.ts` `[b.deploy.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > not-sent backup-first again > (opened: deployed) > already-done deployed` | `situations.unit.ts` `[b.deploy.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done deployed` | `situations.unit.ts` `[b.deploy.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.deploy.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok` | `situations.unit.ts` `[b.deploy.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.deploy.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done deployed > (opened: deployed) > already-done deployed` | `situations.unit.ts` `[b.deploy.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.unit.ts` `[b.deploy.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: deployed) > already-done deployed > ok > (there: restored)` | `situations.unit.ts` `[b.deploy.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: deployed) > already-done deployed > (opened: deployed) > already-done deployed` | `situations.unit.ts` `[b.deploy.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > already-done deployed > not-sent not-sent again > waiting checking` | `situations.unit.ts` `[b.deploy.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > not-sent backup-first again > (restored: restored) > already-done deployed` | `situations.unit.ts` `[b.deploy.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 일어날 수 없음 | 앱이 전에 쓰던 조각(`createCallGuard`)에는 배포도 이체도 없었어요(`deployContract`를 바로 부른 것은 docs/NOT-DONE.md의 P18). 옛 요청의 반환값은 옛 앱이 이미 받았고, 그만두기는 이 페이지가 누른 요청의 것이에요. 옛 판의 시작 길(0.1.x)이 남긴 데이터가 있으면 시작이 멈추고 아무것도 하지 않아서(`test/older.unit.ts`) 이 줄들까지 오지 않아요. 옛 앱의 저장소와 일지를 만나는 줄(호출, 묶음, 여러 단계, 관리 키, 백업, 복구, 다시 맞추기, 옮겨 오기, 처음 참여)은 시험이 봐요 `start/older.ts :: Nothing is made or changed by looking` |  |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.deploy.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.unit.ts` `[b.deploy.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.deploy.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: state-missing)` | `situations.unit.ts` `[b.deploy.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.unit.ts` `[b.deploy.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.unit.ts` `[b.deploy.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `ok > (opened: deployed) > not-sent app-bug` | `situations.unit.ts` `[b.deploy.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (opened: deployed)` | `situations.unit.ts` `[b.deploy.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 관리 키 교체

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: authority-checking) > ok` | `situations.unit.ts` `[b.key.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: authority-replaced) > (told: authority-replaced)` | `situations.unit.ts` `[b.key.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: authority-replaced) > (told: authority-replaced)` | `situations.unit.ts` `[b.key.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: nothing) > (opened: authority-replaced) > (told: authority-replaced)` | `situations.unit.ts` `[b.key.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused authority-refused again > ok` | `situations.unit.ts` `[b.key.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting authority-checking > ok` | `situations.unit.ts` `[b.key.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `ok` | `situations.unit.ts` `[b.key.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused authority-refused again > ok` | `situations.unit.ts` `[b.key.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused authority-refused again > ok > (once)` | `situations.unit.ts` `[b.key.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 지킴 | `refused authority-refused again > ok > (once)` | `situations.unit.ts` `[b.key.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused authority-refused again > ok` | `situations.unit.ts` `[b.key.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting authority-checking > (its time is over) > ok > waiting authority-checking > ok` | `situations.unit.ts` `[b.key.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting authority-checking > not-sent network-down again > ok` | `situations.unit.ts` `[b.key.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: authority-replaced) > (told: authority-replaced)` | `situations.unit.ts` `[b.key.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > ok` | `situations.unit.ts` `[b.key.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting authority-checking` | `situations.unit.ts` `[b.key.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok` | `situations.unit.ts` `[b.key.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting authority-checking` | `situations.unit.ts` `[b.key.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > (told: authority-replaced) > (opened: authority-replaced) > not-sent changed-elsewhere again > (taken over: backup-older)` | `situations.unit.ts` `[b.key.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.unit.ts` `[b.key.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: authority-replaced) > (told: authority-replaced) > ok > (there: restored) > not-sent changed-elsewhere again > (taken over: backup-older)` | `situations.unit.ts` `[b.key.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: authority-replaced) > (told: authority-replaced) > (opened: authority-replaced) > (told: authority-replaced)` | `situations.unit.ts` `[b.key.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `ok > not-sent storage-full again > not-sent backup-first again > needs-person storage-full > (told: authority-replaced) > not-sent not-sent again > waiting authority-checking` | `situations.unit.ts` `[b.key.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > (told: authority-replaced)` | `situations.unit.ts` `[b.key.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `ok > (opened: authority-replaced)` | `situations.unit.ts` `[b.key.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.key.v-silent]` |
| 증명: DUST 부족 | 지킴 | `ok` | `situations.unit.ts` `[b.key.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.key.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: backup-made)` | `situations.unit.ts` `[b.key.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting authority-checking > ok` | `situations.unit.ts` `[b.key.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting authority-checking > (its time is over: authority-not-replaced) > ok` | `situations.unit.ts` `[b.key.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `not-sent not-sent again > ok` | `situations.unit.ts` `[b.key.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (opened: authority-replaced) > (the write is refused)` | `situations.unit.ts` `[b.key.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 이체

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > ok` | `situations.unit.ts` `[b.pay.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.unit.ts` `[b.pay.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.unit.ts` `[b.pay.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: nothing) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.pay.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.unit.ts` `[b.pay.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking again > already-done saved` | `situations.unit.ts` `[b.pay.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `ok` | `situations.unit.ts` `[b.pay.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.unit.ts` `[b.pay.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.pay.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.pay.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.unit.ts` `[b.pay.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking again > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.unit.ts` `[b.pay.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting offline again > already-done saved` | `situations.unit.ts` `[b.pay.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > not-sent backup-first again > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.pay.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.unit.ts` `[b.pay.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.pay.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok` | `situations.unit.ts` `[b.pay.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.pay.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.pay.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.unit.ts` `[b.pay.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > already-done saved > ok > (there: restored)` | `situations.unit.ts` `[b.pay.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > not-sent app-bug > already-done saved` | `situations.unit.ts` `[b.pay.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > already-done saved > not-sent not-sent again > waiting checking` | `situations.unit.ts` `[b.pay.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > not-sent backup-first again > (restored: restored) > already-done saved` | `situations.unit.ts` `[b.pay.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 일어날 수 없음 | 앱이 전에 쓰던 조각(`createCallGuard`)에는 배포도 이체도 없었어요(`deployContract`를 바로 부른 것은 docs/NOT-DONE.md의 P18). 옛 요청의 반환값은 옛 앱이 이미 받았고, 그만두기는 이 페이지가 누른 요청의 것이에요. 옛 판의 시작 길(0.1.x)이 남긴 데이터가 있으면 시작이 멈추고 아무것도 하지 않아서(`test/older.unit.ts`) 이 줄들까지 오지 않아요. 옛 앱의 저장소와 일지를 만나는 줄(호출, 묶음, 여러 단계, 관리 키, 백업, 복구, 다시 맞추기, 옮겨 오기, 처음 참여)은 시험이 봐요 `start/older.ts :: Nothing is made or changed by looking` |  |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.pay.v-silent]` |
| 증명: DUST 부족 | 지킴 | `ok` | `situations.unit.ts` `[b.pay.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.pay.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: state-missing)` | `situations.unit.ts` `[b.pay.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.unit.ts` `[b.pay.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking again > (its time is over: did-not-land) > ok` | `situations.unit.ts` `[b.pay.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(throws at once: Error) > ok` | `situations.unit.ts` `[b.pay.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (written beside it) > ok` | `situations.unit.ts` `[b.pay.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 여러 단계

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: steps-left) > ok` | `situations.unit.ts` `[b.steps.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: steps-left) > ok` | `situations.unit.ts` `[b.steps.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: steps-left) > ok` | `situations.unit.ts` `[b.steps.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: nothing) > (opened: steps-left) > ok` | `situations.unit.ts` `[b.steps.power]` |
| 지갑: 거절 | 지킴 | `1: not-sent wallet-refused again > 1: refused wallet-refused again > ok` | `situations.unit.ts` `[b.steps.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > 1: not-sent cancelled again > 1: waiting checking > ok` | `situations.unit.ts` `[b.steps.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `1: not-sent wallet-disconnected again > 1: waiting checking > ok` | `situations.unit.ts` `[b.steps.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `1: refused wallet-refused again > ok` | `situations.unit.ts` `[b.steps.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `1: refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.steps.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `1: refused wallet-refused again > ok > (in effect 2,1,1 times: double-landing)` | `situations.unit.ts` `[b.steps.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `1: refused node-refused again > ok` | `situations.unit.ts` `[b.steps.c-node]` |
| 체인: 일부만 성공 | 지킴 | `1: waiting checking > (its time is over) > ok > 1: needs-person partly-landed > 1: needs-person partly-landed` | `situations.unit.ts` `[b.steps.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `1: waiting offline > 1: not-sent network-down again > 1: waiting previous-call-open > ok` | `situations.unit.ts` `[b.steps.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: steps-left) > ok` | `situations.unit.ts` `[b.steps.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `1: not-sent app-outdated > 1: not-sent app-outdated > 1: not-sent app-outdated > 1: not-sent app-outdated > 1: needs-person app-outdated > 1: needs-person app-outdated > ok` | `situations.unit.ts` `[b.steps.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `1: waiting previous-call-open > ok` | `situations.unit.ts` `[b.steps.p-same]` |
| 사람: 다른 요청 | 지킴 | `1: waiting previous-call-open > ok > ok` | `situations.unit.ts` `[b.steps.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `1: waiting previous-call-open > ok` | `situations.unit.ts` `[b.steps.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > ok > (opened: steps-left) > 3: not-sent changed-elsewhere again > (taken over: restored)` | `situations.unit.ts` `[b.steps.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `1: not-sent other-account again > 1: not-sent other-account again > ok` | `situations.unit.ts` `[b.steps.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: steps-left) > ok > ok > (there: restored) > 3: not-sent changed-elsewhere again > (taken over: restored)` | `situations.unit.ts` `[b.steps.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: steps-left) > ok > (opened: steps-left) > ok` | `situations.unit.ts` `[b.steps.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `ok > 1: not-sent storage-full again > 1: not-sent backup-first again > 1: refused storage-full again > 1: needs-person storage-full > 2: not-sent storage-full again > 2: not-sent backup-first again > 2: refused storage-full again > 2: needs-person storage-full > 3: not-sent storage-full again > 3: not-sent backup-first again > 3: refused storage-full again > 3: needs-person storage-full > 1: not-sent not-sent again > 1: refused not-sent again > 1: waiting checking > 2: not-sent not-sent again > 2: refused not-sent again > 2: waiting checking > 3: not-sent not-sent again` | `situations.unit.ts` `[b.steps.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > ok` | `situations.unit.ts` `[b.steps.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `1: waiting previous-call-open > 1: needs-person changed-elsewhere > (opened: nothing) > ok` | `situations.unit.ts` `[b.steps.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > 1: not-sent cancelled again > ok` | `situations.unit.ts` `[b.steps.v-silent]` |
| 증명: DUST 부족 | 지킴 | `1: not-sent not-enough-funds again > 1: not-sent not-enough-funds again > ok` | `situations.unit.ts` `[b.steps.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > 1: not-sent cancelled again > ok` | `situations.unit.ts` `[b.steps.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: backup-made)` | `situations.unit.ts` `[b.steps.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `1: waiting previous-call-open > 2: waiting checking > ok` | `situations.unit.ts` `[b.steps.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `1: waiting checking > (its time is over: did-not-land) > ok` | `situations.unit.ts` `[b.steps.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: steps-left) > ok > 1: not-sent app-bug` | `situations.unit.ts` `[b.steps.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (the write is refused) > ok` | `situations.unit.ts` `[b.steps.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 백업

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.power]` |
| 지갑: 거절 | 지킴 | `refused wallet-refused again > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `waiting checking > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `waiting checking > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > ok > file backup-made > (place: backup-ready) > (double-landing)` | `situations.more.unit.ts` `[b.backup.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.c-node]` |
| 체인: 일부만 성공 | 지킴 | `needs-person partly-landed > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > no file network-down > (place: network-down)` | `situations.more.unit.ts` `[b.backup.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > no file state-missing > (place: backup-ready) > (opened: saved)` | `situations.more.unit.ts` `[b.backup.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `needs-person app-outdated > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.p-same]` |
| 사람: 다른 요청 | 지킴 | `waiting checking > waiting previous-call-open > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `waiting checking > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `(opened: saved) > file backup-made > no file storage-full > no file backup-failed` | `situations.more.unit.ts` `[b.backup.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `no file state-missing > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `state-missing > (moved: backup-made)` | `situations.more.unit.ts` `[b.backup.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `no file previous-call-open > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `no file previous-call-open > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(the write is refused) > ok > file backup-made > (place: backup-ready)` | `situations.more.unit.ts` `[b.backup.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 복구

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `restored > backup-same` | `situations.more.unit.ts` `[b.restore.power]` |
| 지갑: 거절 | 지킴 | `refused wallet-refused again > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `waiting checking > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `waiting checking > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > restored > (it was said to be saved)` | `situations.more.unit.ts` `[b.restore.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > ok > restored > (double-landing)` | `situations.more.unit.ts` `[b.restore.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.c-node]` |
| 체인: 일부만 성공 | 지킴 | `needs-person partly-landed > restored` | `situations.more.unit.ts` `[b.restore.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > network-down > (again: restored) > already-done saved` | `situations.more.unit.ts` `[b.restore.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > backup-other-network > (opened: saved) > (again: restored) > already-done saved` | `situations.more.unit.ts` `[b.restore.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `needs-person app-outdated > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(opened: saved) > restored > previous-call-open > already-done saved` | `situations.more.unit.ts` `[b.restore.p-same]` |
| 사람: 다른 요청 | 지킴 | `waiting checking > waiting previous-call-open > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(opened: saved) > restored > previous-call-open > already-done saved` | `situations.more.unit.ts` `[b.restore.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > restored > (it was said to be saved)` | `situations.more.unit.ts` `[b.restore.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `waiting checking > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `restored > storage-full > restore-unfinished > backup-same` | `situations.more.unit.ts` `[b.restore.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `restored > already-done saved` | `situations.more.unit.ts` `[b.restore.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `restored > (join: changed-elsewhere) > not-sent backup-gap > ok` | `situations.more.unit.ts` `[b.restore.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `restored > ok` | `situations.more.unit.ts` `[b.restore.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > restored > ok` | `situations.more.unit.ts` `[b.restore.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok > restored > (it was said to be saved)` | `situations.more.unit.ts` `[b.restore.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `restored > already-done saved` | `situations.more.unit.ts` `[b.restore.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `restored > already-done saved` | `situations.more.unit.ts` `[b.restore.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > restored > ok` | `situations.more.unit.ts` `[b.restore.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.more.unit.ts` `[b.restore.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(the write is refused) > ok > restored > (it was said to be saved)` | `situations.more.unit.ts` `[b.restore.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `ok > restored` | `situations.more.unit.ts` `[b.restore.a-nfc]` |

### 브라우저 시작 길: 옮겨 오기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 끊김: 들어간 뒤 저장 전에 끊김 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `joined > (still there)` | `situations.more.unit.ts` `[b.adopt.power]` |
| 지갑: 거절 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 노드 거절 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 일부만 성공 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `network-down > joined` | `situations.more.unit.ts` `[b.adopt.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > joined` | `situations.more.unit.ts` `[b.adopt.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `app-outdated > joined` | `situations.more.unit.ts` `[b.adopt.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.p-same]` |
| 사람: 다른 요청 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.p-tab]` |
| 사람: 다른 기기 | 지킴 | `ok > joined > (then restored: backup-parted)` | `situations.more.unit.ts` `[b.adopt.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `other-account` | `situations.more.unit.ts` `[b.adopt.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `joined > (still there)` | `situations.more.unit.ts` `[b.adopt.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `joined > storage-full` | `situations.more.unit.ts` `[b.adopt.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `ok > (join: state-missing) > joined > (then restored: backup-parted)` | `situations.more.unit.ts` `[b.adopt.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `previous-call-open > joined > ok` | `situations.more.unit.ts` `[b.adopt.s-old]` |
| 증명: 증명 서버 답 없음 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 증명: DUST 부족 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 때: 늦게 온 옛 답 | 지킴 | `ok > joined > (restored: backup-parted)` | `situations.more.unit.ts` `[b.adopt.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > joined > (restored: previous-call-open) > (again: backup-parted)` | `situations.more.unit.ts` `[b.adopt.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `joined` | `situations.more.unit.ts` `[b.adopt.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `network-down > (in time)` | `situations.more.unit.ts` `[b.adopt.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `joined > ok > app-config` | `situations.more.unit.ts` `[b.adopt.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `joined > (opened: nothing) > changed-elsewhere` | `situations.more.unit.ts` `[b.adopt.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `join-failed > joined` | `situations.more.unit.ts` `[b.adopt.a-nfc]` |

### 브라우저 시작 길: 처음 참여

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 끊김: 들어간 뒤 저장 전에 끊김 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `joined > (still there)` | `situations.more.unit.ts` `[b.first.power]` |
| 지갑: 거절 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 노드 거절 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 일부만 성공 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `network-down > joined` | `situations.more.unit.ts` `[b.first.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > joined` | `situations.more.unit.ts` `[b.first.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `app-outdated > joined` | `situations.more.unit.ts` `[b.first.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.p-same]` |
| 사람: 다른 요청 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.p-tab]` |
| 사람: 다른 기기 | 지킴 | `ok > joined > (then restored: restored)` | `situations.more.unit.ts` `[b.first.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `other-account` | `situations.more.unit.ts` `[b.first.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `joined > (still there)` | `situations.more.unit.ts` `[b.first.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `joined > storage-full` | `situations.more.unit.ts` `[b.first.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `ok > (join: state-missing) > joined > (then restored: restored)` | `situations.more.unit.ts` `[b.first.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `previous-call-open > joined > ok` | `situations.more.unit.ts` `[b.first.s-old]` |
| 증명: 증명 서버 답 없음 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 증명: DUST 부족 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 때: 늦게 온 옛 답 | 지킴 | `ok > joined > (restored: restored)` | `situations.more.unit.ts` `[b.first.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > joined > (restored: restored)` | `situations.more.unit.ts` `[b.first.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `joined` | `situations.more.unit.ts` `[b.first.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `network-down > (in time)` | `situations.more.unit.ts` `[b.first.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `joined > ok > app-config` | `situations.more.unit.ts` `[b.first.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `joined > (opened: nothing)` | `situations.more.unit.ts` `[b.first.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 다시 맞추기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > (saved)` | `situations.more.unit.ts` `[b.recover.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > (saved)` | `situations.more.unit.ts` `[b.recover.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > (saved)` | `situations.more.unit.ts` `[b.recover.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (saved)` | `situations.more.unit.ts` `[b.recover.power]` |
| 지갑: 거절 | 지킴 | `refused wallet-refused again > (wallet-refused) > ok` | `situations.more.unit.ts` `[b.recover.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `waiting checking > (checking)` | `situations.more.unit.ts` `[b.recover.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `waiting checking > (checking)` | `situations.more.unit.ts` `[b.recover.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > (wallet-refused)` | `situations.more.unit.ts` `[b.recover.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (nothing)` | `situations.more.unit.ts` `[b.recover.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > ok > (double-landing) > (double-landing)` | `situations.more.unit.ts` `[b.recover.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > (node-refused) > ok` | `situations.more.unit.ts` `[b.recover.c-node]` |
| 체인: 일부만 성공 | 지킴 | `needs-person partly-landed > (partly-landed)` | `situations.more.unit.ts` `[b.recover.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > (offline)` | `situations.more.unit.ts` `[b.recover.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (nothing) > (opened: saved)` | `situations.more.unit.ts` `[b.recover.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `needs-person app-outdated > (app-outdated)` | `situations.more.unit.ts` `[b.recover.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(opened: saved) > (saved)` | `situations.more.unit.ts` `[b.recover.p-same]` |
| 사람: 다른 요청 | 지킴 | `waiting checking > waiting previous-call-open > (checking)` | `situations.more.unit.ts` `[b.recover.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(opened: saved) > (saved, checking)` | `situations.more.unit.ts` `[b.recover.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > (saved)` | `situations.more.unit.ts` `[b.recover.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `waiting checking > (opened as the other account: other-account) > (saved)` | `situations.more.unit.ts` `[b.recover.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > (saved)` | `situations.more.unit.ts` `[b.recover.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > (saved)` | `situations.more.unit.ts` `[b.recover.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `saved > already-done saved > storage-full` | `situations.more.unit.ts` `[b.recover.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(nothing)` | `situations.more.unit.ts` `[b.recover.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `(previous-call-open)` | `situations.more.unit.ts` `[b.recover.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(checking) > ok` | `situations.more.unit.ts` `[b.recover.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > (nothing) > ok` | `situations.more.unit.ts` `[b.recover.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok > (nothing)` | `situations.more.unit.ts` `[b.recover.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `(checking)` | `situations.more.unit.ts` `[b.recover.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `(checking)` | `situations.more.unit.ts` `[b.recover.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (did-not-land) > ok` | `situations.more.unit.ts` `[b.recover.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > (saved)` | `situations.more.unit.ts` `[b.recover.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(the write is refused) > ok > (nothing)` | `situations.more.unit.ts` `[b.recover.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 반환값 받기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > (the value is there)` | `situations.more.unit.ts` `[b.result.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.power]` |
| 지갑: 거절 | 지킴 | `refused wallet-refused again > ok > (the value is there)` | `situations.more.unit.ts` `[b.result.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `waiting checking > (the value is there)` | `situations.more.unit.ts` `[b.result.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `waiting checking > (the value is there)` | `situations.more.unit.ts` `[b.result.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > (the value is there)` | `situations.more.unit.ts` `[b.result.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (the value is there)` | `situations.more.unit.ts` `[b.result.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > ok > (double-landing)` | `situations.more.unit.ts` `[b.result.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok > (the value is there)` | `situations.more.unit.ts` `[b.result.c-node]` |
| 체인: 일부만 성공 | 지킴 | `needs-person partly-landed > (no value: it did not succeed)` | `situations.more.unit.ts` `[b.result.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > (the value is there)` | `situations.more.unit.ts` `[b.result.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `needs-person app-outdated > (the value is there)` | `situations.more.unit.ts` `[b.result.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.p-same]` |
| 사람: 다른 요청 | 지킴 | `waiting checking > waiting previous-call-open > (the value is there)` | `situations.more.unit.ts` `[b.result.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > (the value is there)` | `situations.more.unit.ts` `[b.result.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `waiting checking > (the value is there)` | `situations.more.unit.ts` `[b.result.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 |  | `situations.more.unit.ts` `[b.result.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `restored > (the value is there)` | `situations.more.unit.ts` `[b.result.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 일어날 수 없음 | 앱이 전에 쓰던 조각(`createCallGuard`)에는 배포도 이체도 없었어요(`deployContract`를 바로 부른 것은 docs/NOT-DONE.md의 P18). 옛 요청의 반환값은 옛 앱이 이미 받았고, 그만두기는 이 페이지가 누른 요청의 것이에요. 옛 판의 시작 길(0.1.x)이 남긴 데이터가 있으면 시작이 멈추고 아무것도 하지 않아서(`test/older.unit.ts`) 이 줄들까지 오지 않아요. 옛 앱의 저장소와 일지를 만나는 줄(호출, 묶음, 여러 단계, 관리 키, 백업, 복구, 다시 맞추기, 옮겨 오기, 처음 참여)은 시험이 봐요 `start/older.ts :: Nothing is made or changed by looking` |  |
| 증명: 증명 서버 답 없음 | 지킴 | `ok > (the value is there)` | `situations.more.unit.ts` `[b.result.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > ok > (the value is there)` | `situations.more.unit.ts` `[b.result.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok > (the value is there)` | `situations.more.unit.ts` `[b.result.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `(the value is there)` | `situations.more.unit.ts` `[b.result.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `(the value is there)` | `situations.more.unit.ts` `[b.result.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > ok > (the value is there)` | `situations.more.unit.ts` `[b.result.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > (the value is there)` | `situations.more.unit.ts` `[b.result.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(the write is refused) > ok > (the value is there)` | `situations.more.unit.ts` `[b.result.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 그만두기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(row: not-sent-yet) > (opened: did-not-land) > ok` | `situations.more.unit.ts` `[b.cancel.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(row: not-sent-yet) > waiting checking > (cancel-too-late) > already-done saved` | `situations.more.unit.ts` `[b.cancel.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(row: not-sent-yet) > ok` | `situations.more.unit.ts` `[b.cancel.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > (opened: nothing) > ok` | `situations.more.unit.ts` `[b.cancel.power]` |
| 지갑: 거절 | 지킴 | `(row: not-sent-yet) > not-sent wallet-refused again > ok` | `situations.more.unit.ts` `[b.cancel.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `(row: not-sent-yet) > not-sent wallet-disconnected again > ok` | `situations.more.unit.ts` `[b.cancel.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `(row: not-sent-yet) > refused wallet-refused again > (cancel-too-late) > already-done refused-landed` | `situations.more.unit.ts` `[b.cancel.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | 넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요 (`b.call.w-lied-late`) `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.call.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | 넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요 (`b.call.w-lied-other`) `refused wallet-refused again > ok > (in effect 2 times: double-landing)` | `situations.unit.ts` `[b.call.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `(row: not-sent-yet) > refused node-refused again > (cancel-too-late) > ok` | `situations.more.unit.ts` `[b.cancel.c-node]` |
| 체인: 일부만 성공 | 지킴 | `(row: not-sent-yet) > waiting checking > (cancel-too-late) > ok` | `situations.more.unit.ts` `[b.cancel.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `(row: not-sent-yet) > not-sent app-outdated > ok` | `situations.more.unit.ts` `[b.cancel.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.p-same]` |
| 사람: 다른 요청 | 지킴 | `(row: not-sent-yet) > ok > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(row: not-sent-yet) > waiting previous-call-open > ok > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(row: not-sent-yet) > ok` | `situations.more.unit.ts` `[b.cancel.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(row: not-sent-yet) > not-sent backup-first again` | `situations.more.unit.ts` `[b.cancel.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 일어날 수 없음 | 앱이 전에 쓰던 조각(`createCallGuard`)에는 배포도 이체도 없었어요(`deployContract`를 바로 부른 것은 docs/NOT-DONE.md의 P18). 옛 요청의 반환값은 옛 앱이 이미 받았고, 그만두기는 이 페이지가 누른 요청의 것이에요. 옛 판의 시작 길(0.1.x)이 남긴 데이터가 있으면 시작이 멈추고 아무것도 하지 않아서(`test/older.unit.ts`) 이 줄들까지 오지 않아요. 옛 앱의 저장소와 일지를 만나는 줄(호출, 묶음, 여러 단계, 관리 키, 백업, 복구, 다시 맞추기, 옮겨 오기, 처음 참여)은 시험이 봐요 `start/older.ts :: Nothing is made or changed by looking` |  |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.v-silent]` |
| 증명: DUST 부족 | 지킴 | `(row: not-sent-yet) > not-sent not-enough-funds again > ok` | `situations.more.unit.ts` `[b.cancel.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `ok > (row: not-sent-yet) > (opened: nothing) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.more.unit.ts` `[b.cancel.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### 브라우저 시작 길: 문서 예시 그대로 돌리기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done saved` | `situations.unit.ts` `[b.docs.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > (told: saved)` | `situations.unit.ts` `[b.docs.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > (told: saved)` | `situations.unit.ts` `[b.docs.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (opened: saved, saved) > (told: saved)` | `situations.unit.ts` `[b.docs.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.unit.ts` `[b.docs.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > (told: saved)` | `situations.unit.ts` `[b.docs.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > (told: saved)` | `situations.unit.ts` `[b.docs.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.unit.ts` `[b.docs.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.unit.ts` `[b.docs.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > (in effect 2 times: double-landing)` | `situations.unit.ts` `[b.docs.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.unit.ts` `[b.docs.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.unit.ts` `[b.docs.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > waiting checking > waiting checking > (told: saved)` | `situations.unit.ts` `[b.docs.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: saved) > (told: saved)` | `situations.unit.ts` `[b.docs.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.unit.ts` `[b.docs.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting checking` | `situations.unit.ts` `[b.docs.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok > waiting checking > ok` | `situations.unit.ts` `[b.docs.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.unit.ts` `[b.docs.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.docs.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.unit.ts` `[b.docs.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > (told: saved) > ok > (there: restored) > already-done saved` | `situations.unit.ts` `[b.docs.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | START의 예시는 사람의 선택만 넘겨요. 누를 때마다 새 값을 넘기는 예시는 START-DETAILS에 있고, 보통 호출과 같은 길이에요 (`b.call.p-fresh`) `(opened: saved) > already-done saved > (opened: saved) > already-done saved` | `situations.unit.ts` `[b.call.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > (told: saved) > not-sent not-sent again > waiting checking` | `situations.unit.ts` `[b.docs.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > already-done saved` | `situations.unit.ts` `[b.docs.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `waiting previous-call-open > needs-person changed-elsewhere > (opened: nothing) > ok` | `situations.unit.ts` `[b.docs.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.docs.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.unit.ts` `[b.docs.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.unit.ts` `[b.docs.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: previous-call-open)` | `situations.unit.ts` `[b.docs.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.unit.ts` `[b.docs.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.unit.ts` `[b.docs.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > (told: saved) > ok > not-sent app-bug` | `situations.unit.ts` `[b.docs.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (the write is refused) > ok` | `situations.unit.ts` `[b.docs.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 일어날 수 없음 | 시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요). 앱이 쓰던 예전 저장소의 비밀번호는 "옮겨 오기" 줄에서 봐요 `start/index.ts :: deviceSecret` |  |

### Node 길: 보통 호출

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done saved` | `situations.node.unit.ts` `[n.call.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.call.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.call.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (opened: saved, saved) > already-done saved` | `situations.node.unit.ts` `[n.call.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.call.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.call.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.call.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.call.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.call.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > (in effect 2 times: double-landing)` | `situations.node.unit.ts` `[n.call.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.node.unit.ts` `[n.call.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.node.unit.ts` `[n.call.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.call.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.call.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.node.unit.ts` `[n.call.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.call.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok > waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.call.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.call.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.call.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.node.unit.ts` `[n.call.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > already-done saved > ok > (there: restored)` | `situations.node.unit.ts` `[n.call.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.call.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > already-done saved > not-sent not-sent again > waiting checking` | `situations.node.unit.ts` `[n.call.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > already-done saved` | `situations.node.unit.ts` `[n.call.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `waiting previous-call-open > needs-person changed-elsewhere > (opened: nothing) > ok` | `situations.node.unit.ts` `[n.call.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.call.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.node.unit.ts` `[n.call.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.call.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: previous-call-open)` | `situations.node.unit.ts` `[n.call.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.call.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.node.unit.ts` `[n.call.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > already-done saved > ok > not-sent app-bug` | `situations.node.unit.ts` `[n.call.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (the write is refused) > ok` | `situations.node.unit.ts` `[n.call.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.call.a-nfc]` |

### Node 길: 비공개 상태 없는 호출

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done saved` | `situations.node.unit.ts` `[n.plain.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.plain.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.plain.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (opened: saved, saved) > already-done saved` | `situations.node.unit.ts` `[n.plain.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.plain.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.plain.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.plain.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.plain.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.plain.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.plain.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.node.unit.ts` `[n.plain.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.node.unit.ts` `[n.plain.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.plain.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > not-sent backup-first again > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.plain.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.node.unit.ts` `[n.plain.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.plain.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok` | `situations.node.unit.ts` `[n.plain.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.plain.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.plain.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.node.unit.ts` `[n.plain.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > already-done saved > ok > (there: restored)` | `situations.node.unit.ts` `[n.plain.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > already-done saved > (opened: saved, saved) > already-done saved` | `situations.node.unit.ts` `[n.plain.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > not-sent not-sent again` | `situations.node.unit.ts` `[n.plain.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > not-sent backup-first again > (restored: restored) > already-done saved` | `situations.node.unit.ts` `[n.plain.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.plain.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.plain.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.node.unit.ts` `[n.plain.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.plain.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: state-missing)` | `situations.node.unit.ts` `[n.plain.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.plain.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.node.unit.ts` `[n.plain.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(as an argument: ok) > ok` | `situations.node.unit.ts` `[n.plain.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (written beside it) > ok` | `situations.node.unit.ts` `[n.plain.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.plain.a-nfc]` |

### Node 길: 묶음

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done saved` | `situations.node.unit.ts` `[n.batch.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.batch.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.batch.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (opened: saved, saved) > already-done saved` | `situations.node.unit.ts` `[n.batch.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.batch.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.batch.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.batch.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.batch.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.batch.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > (in effect 2 times: double-landing)` | `situations.node.unit.ts` `[n.batch.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.node.unit.ts` `[n.batch.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.node.unit.ts` `[n.batch.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.batch.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.batch.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.node.unit.ts` `[n.batch.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.batch.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok > waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.batch.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.batch.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.batch.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.node.unit.ts` `[n.batch.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > already-done saved > ok > (there: restored)` | `situations.node.unit.ts` `[n.batch.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.batch.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > already-done saved > not-sent not-sent again > waiting checking` | `situations.node.unit.ts` `[n.batch.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > already-done saved` | `situations.node.unit.ts` `[n.batch.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `waiting previous-call-open > needs-person changed-elsewhere > (opened: nothing) > ok` | `situations.node.unit.ts` `[n.batch.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.batch.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.node.unit.ts` `[n.batch.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.batch.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: previous-call-open)` | `situations.node.unit.ts` `[n.batch.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.batch.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.node.unit.ts` `[n.batch.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > already-done saved > ok > not-sent app-bug` | `situations.node.unit.ts` `[n.batch.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (the write is refused) > ok` | `situations.node.unit.ts` `[n.batch.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.batch.a-nfc]` |

### Node 길: 배포

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: deployed) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: deployed) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: deployed) > (opened: deployed, deployed) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.deploy.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done deployed` | `situations.node.unit.ts` `[n.deploy.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done deployed` | `situations.node.unit.ts` `[n.deploy.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.deploy.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.deploy.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.deploy.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.node.unit.ts` `[n.deploy.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.node.unit.ts` `[n.deploy.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > waiting offline > waiting previous-call-open > already-done deployed` | `situations.node.unit.ts` `[n.deploy.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > not-sent backup-first again > (opened: deployed) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done deployed` | `situations.node.unit.ts` `[n.deploy.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.deploy.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok` | `situations.node.unit.ts` `[n.deploy.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.deploy.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done deployed > (opened: deployed) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.node.unit.ts` `[n.deploy.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: deployed) > already-done deployed > ok > (there: restored)` | `situations.node.unit.ts` `[n.deploy.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: deployed) > already-done deployed > (opened: deployed) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > already-done deployed > not-sent not-sent again > waiting checking` | `situations.node.unit.ts` `[n.deploy.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > not-sent backup-first again > (restored: restored) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 일어날 수 없음 | 앱이 전에 쓰던 조각(`createCallGuard`)에는 배포도 이체도 없었어요(`deployContract`를 바로 부른 것은 docs/NOT-DONE.md의 P18). 옛 요청의 반환값은 옛 앱이 이미 받았고, 그만두기는 이 페이지가 누른 요청의 것이에요. 옛 판의 시작 길(0.1.x)이 남긴 데이터가 있으면 시작이 멈추고 아무것도 하지 않아서(`test/older.unit.ts`) 이 줄들까지 오지 않아요. 옛 앱의 저장소와 일지를 만나는 줄(호출, 묶음, 여러 단계, 관리 키, 백업, 복구, 다시 맞추기, 옮겨 오기, 처음 참여)은 시험이 봐요 `start/older.ts :: Nothing is made or changed by looking` |  |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.deploy.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.node.unit.ts` `[n.deploy.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.deploy.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: state-missing)` | `situations.node.unit.ts` `[n.deploy.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.deploy.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.node.unit.ts` `[n.deploy.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `ok > (opened: deployed) > not-sent app-bug` | `situations.node.unit.ts` `[n.deploy.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (opened: deployed)` | `situations.node.unit.ts` `[n.deploy.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: deployed) > already-done deployed` | `situations.node.unit.ts` `[n.deploy.a-nfc]` |

### Node 길: 관리 키 교체

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: authority-checking) > ok` | `situations.node.unit.ts` `[n.key.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: authority-replaced) > (told: authority-replaced)` | `situations.node.unit.ts` `[n.key.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: authority-replaced) > (told: authority-replaced)` | `situations.node.unit.ts` `[n.key.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: nothing) > (opened: authority-replaced) > (told: authority-replaced)` | `situations.node.unit.ts` `[n.key.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused authority-refused again > ok` | `situations.node.unit.ts` `[n.key.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting authority-checking > ok` | `situations.node.unit.ts` `[n.key.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `ok` | `situations.node.unit.ts` `[n.key.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused authority-refused again > ok` | `situations.node.unit.ts` `[n.key.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused authority-refused again > ok > (once)` | `situations.node.unit.ts` `[n.key.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 지킴 | `refused authority-refused again > ok > (once)` | `situations.node.unit.ts` `[n.key.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused authority-refused again > ok` | `situations.node.unit.ts` `[n.key.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting authority-checking > (its time is over) > ok > waiting authority-checking > ok` | `situations.node.unit.ts` `[n.key.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting authority-checking > not-sent network-down again > ok` | `situations.node.unit.ts` `[n.key.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: authority-replaced) > (told: authority-replaced)` | `situations.node.unit.ts` `[n.key.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > ok` | `situations.node.unit.ts` `[n.key.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting authority-checking` | `situations.node.unit.ts` `[n.key.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok` | `situations.node.unit.ts` `[n.key.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting authority-checking` | `situations.node.unit.ts` `[n.key.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > (told: authority-replaced) > (opened: authority-replaced) > not-sent changed-elsewhere again > (taken over: backup-older)` | `situations.node.unit.ts` `[n.key.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.node.unit.ts` `[n.key.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: authority-replaced) > (told: authority-replaced) > ok > (there: restored) > not-sent changed-elsewhere again > (taken over: backup-older)` | `situations.node.unit.ts` `[n.key.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: authority-replaced) > (told: authority-replaced) > (opened: authority-replaced) > (told: authority-replaced)` | `situations.node.unit.ts` `[n.key.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `ok > not-sent storage-full again > not-sent backup-first again > needs-person storage-full > (told: authority-replaced) > not-sent not-sent again > waiting authority-checking` | `situations.node.unit.ts` `[n.key.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > (told: authority-replaced)` | `situations.node.unit.ts` `[n.key.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `ok > (opened: authority-replaced)` | `situations.node.unit.ts` `[n.key.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.key.v-silent]` |
| 증명: DUST 부족 | 지킴 | `ok` | `situations.node.unit.ts` `[n.key.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.key.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: backup-made)` | `situations.node.unit.ts` `[n.key.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting authority-checking > ok` | `situations.node.unit.ts` `[n.key.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting authority-checking > (its time is over: authority-not-replaced) > ok` | `situations.node.unit.ts` `[n.key.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `not-sent not-sent again > ok` | `situations.node.unit.ts` `[n.key.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (opened: authority-replaced) > (the write is refused)` | `situations.node.unit.ts` `[n.key.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: authority-replaced) > (told: authority-replaced)` | `situations.node.unit.ts` `[n.key.a-nfc]` |

### Node 길: 이체

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > ok` | `situations.node.unit.ts` `[n.pay.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.pay.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.pay.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: nothing) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.pay.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.pay.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking again > already-done saved` | `situations.node.unit.ts` `[n.pay.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `ok` | `situations.node.unit.ts` `[n.pay.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.pay.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.pay.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.pay.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.node.unit.ts` `[n.pay.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking again > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.node.unit.ts` `[n.pay.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting offline again > already-done saved` | `situations.node.unit.ts` `[n.pay.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > not-sent backup-first again > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.pay.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.node.unit.ts` `[n.pay.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.pay.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok` | `situations.node.unit.ts` `[n.pay.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.pay.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.pay.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.node.unit.ts` `[n.pay.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > already-done saved > ok > (there: restored)` | `situations.node.unit.ts` `[n.pay.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > not-sent app-bug > already-done saved` | `situations.node.unit.ts` `[n.pay.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > already-done saved > not-sent not-sent again > waiting checking` | `situations.node.unit.ts` `[n.pay.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > not-sent backup-first again > (restored: restored) > already-done saved` | `situations.node.unit.ts` `[n.pay.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 일어날 수 없음 | 앱이 전에 쓰던 조각(`createCallGuard`)에는 배포도 이체도 없었어요(`deployContract`를 바로 부른 것은 docs/NOT-DONE.md의 P18). 옛 요청의 반환값은 옛 앱이 이미 받았고, 그만두기는 이 페이지가 누른 요청의 것이에요. 옛 판의 시작 길(0.1.x)이 남긴 데이터가 있으면 시작이 멈추고 아무것도 하지 않아서(`test/older.unit.ts`) 이 줄들까지 오지 않아요. 옛 앱의 저장소와 일지를 만나는 줄(호출, 묶음, 여러 단계, 관리 키, 백업, 복구, 다시 맞추기, 옮겨 오기, 처음 참여)은 시험이 봐요 `start/older.ts :: Nothing is made or changed by looking` |  |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.pay.v-silent]` |
| 증명: DUST 부족 | 지킴 | `ok` | `situations.node.unit.ts` `[n.pay.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.pay.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: state-missing)` | `situations.node.unit.ts` `[n.pay.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.pay.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking again > (its time is over: did-not-land) > ok` | `situations.node.unit.ts` `[n.pay.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(throws at once: Error) > ok` | `situations.node.unit.ts` `[n.pay.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (written beside it) > ok` | `situations.node.unit.ts` `[n.pay.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.pay.a-nfc]` |

### Node 길: 여러 단계

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: steps-left) > ok` | `situations.node.unit.ts` `[n.steps.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: steps-left) > ok` | `situations.node.unit.ts` `[n.steps.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: steps-left) > ok` | `situations.node.unit.ts` `[n.steps.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: nothing) > (opened: steps-left) > ok` | `situations.node.unit.ts` `[n.steps.power]` |
| 지갑: 거절 | 지킴 | `1: not-sent wallet-refused again > 1: refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.steps.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > 1: not-sent cancelled again > 1: waiting checking > ok` | `situations.node.unit.ts` `[n.steps.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `1: not-sent wallet-disconnected again > 1: waiting checking > ok` | `situations.node.unit.ts` `[n.steps.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `1: refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.steps.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `1: refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.steps.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `1: refused wallet-refused again > ok > (in effect 2,1,1 times: double-landing)` | `situations.node.unit.ts` `[n.steps.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `1: refused node-refused again > ok` | `situations.node.unit.ts` `[n.steps.c-node]` |
| 체인: 일부만 성공 | 지킴 | `1: waiting checking > (its time is over) > ok > 1: needs-person partly-landed > 1: needs-person partly-landed` | `situations.node.unit.ts` `[n.steps.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `1: waiting offline > 1: not-sent network-down again > 1: waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.steps.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: steps-left) > ok` | `situations.node.unit.ts` `[n.steps.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `1: not-sent app-outdated > 1: not-sent app-outdated > 1: not-sent app-outdated > 1: not-sent app-outdated > 1: needs-person app-outdated > 1: needs-person app-outdated > ok` | `situations.node.unit.ts` `[n.steps.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `1: waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.steps.p-same]` |
| 사람: 다른 요청 | 지킴 | `1: waiting previous-call-open > ok > ok` | `situations.node.unit.ts` `[n.steps.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `1: waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.steps.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > ok > (opened: steps-left) > 3: not-sent changed-elsewhere again > (taken over: restored)` | `situations.node.unit.ts` `[n.steps.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `1: not-sent other-account again > 1: not-sent other-account again > ok` | `situations.node.unit.ts` `[n.steps.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: steps-left) > ok > ok > (there: restored) > 3: not-sent changed-elsewhere again > (taken over: restored)` | `situations.node.unit.ts` `[n.steps.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: steps-left) > ok > (opened: steps-left) > ok` | `situations.node.unit.ts` `[n.steps.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `ok > 1: not-sent storage-full again > 1: not-sent backup-first again > 1: refused storage-full again > 1: needs-person storage-full > 2: not-sent storage-full again > 2: not-sent backup-first again > 2: refused storage-full again > 2: needs-person storage-full > 3: not-sent storage-full again > 3: not-sent backup-first again > 3: refused storage-full again > 3: needs-person storage-full > 1: refused wallet-refused again > 2: refused wallet-refused again > 3: refused wallet-refused again > 1: not-sent not-sent again > 1: refused not-sent again > 1: waiting checking > 2: not-sent not-sent again > 2: refused not-sent again > 2: waiting checking > 3: not-sent not-sent again` | `situations.node.unit.ts` `[n.steps.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > ok` | `situations.node.unit.ts` `[n.steps.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `1: waiting previous-call-open > 1: needs-person changed-elsewhere > (opened: nothing) > ok` | `situations.node.unit.ts` `[n.steps.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > 1: not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.steps.v-silent]` |
| 증명: DUST 부족 | 지킴 | `1: not-sent not-enough-funds again > 1: not-sent not-enough-funds again > ok` | `situations.node.unit.ts` `[n.steps.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > 1: not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.steps.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: backup-made)` | `situations.node.unit.ts` `[n.steps.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `1: waiting previous-call-open > 2: waiting checking > ok` | `situations.node.unit.ts` `[n.steps.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `1: waiting checking > (its time is over: did-not-land) > ok` | `situations.node.unit.ts` `[n.steps.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: steps-left) > ok > 1: not-sent app-bug` | `situations.node.unit.ts` `[n.steps.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (the write is refused) > ok` | `situations.node.unit.ts` `[n.steps.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: steps-left) > ok` | `situations.node.unit.ts` `[n.steps.a-nfc]` |

### Node 길: 백업

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.power]` |
| 지갑: 거절 | 지킴 | `refused wallet-refused again > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `waiting checking > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `waiting checking > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > ok > file backup-made > (place: backup-ready) > (double-landing)` | `situations.node.unit.ts` `[n.backup.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.c-node]` |
| 체인: 일부만 성공 | 지킴 | `needs-person partly-landed > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > no file network-down > (place: network-down)` | `situations.node.unit.ts` `[n.backup.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > no file state-missing > (place: backup-ready) > (opened: saved)` | `situations.node.unit.ts` `[n.backup.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `needs-person app-outdated > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.p-same]` |
| 사람: 다른 요청 | 지킴 | `waiting checking > waiting previous-call-open > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `waiting checking > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `(opened: saved) > file backup-made > no file storage-full > no file backup-failed` | `situations.node.unit.ts` `[n.backup.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `no file state-missing > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `state-missing > (moved: backup-made)` | `situations.node.unit.ts` `[n.backup.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `no file previous-call-open > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `no file previous-call-open > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(the write is refused) > ok > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: saved) > file backup-made > (place: backup-ready)` | `situations.node.unit.ts` `[n.backup.a-nfc]` |

### Node 길: 복구

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `restored > backup-same` | `situations.node.unit.ts` `[n.restore.power]` |
| 지갑: 거절 | 지킴 | `refused wallet-refused again > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `waiting checking > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `waiting checking > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > restored > (it was said to be saved)` | `situations.node.unit.ts` `[n.restore.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > ok > restored > (double-landing)` | `situations.node.unit.ts` `[n.restore.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.c-node]` |
| 체인: 일부만 성공 | 지킴 | `needs-person partly-landed > restored` | `situations.node.unit.ts` `[n.restore.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > network-down > (again: restored) > already-done saved` | `situations.node.unit.ts` `[n.restore.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > backup-other-network > (opened: saved) > (again: restored) > already-done saved` | `situations.node.unit.ts` `[n.restore.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `needs-person app-outdated > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(opened: saved) > restored > previous-call-open > already-done saved` | `situations.node.unit.ts` `[n.restore.p-same]` |
| 사람: 다른 요청 | 지킴 | `waiting checking > waiting previous-call-open > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(opened: saved) > restored > previous-call-open > already-done saved` | `situations.node.unit.ts` `[n.restore.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > restored > (it was said to be saved)` | `situations.node.unit.ts` `[n.restore.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `waiting checking > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `restored > storage-full > restore-unfinished > backup-same` | `situations.node.unit.ts` `[n.restore.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `restored > already-done saved` | `situations.node.unit.ts` `[n.restore.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `restored > (join: changed-elsewhere) > not-sent backup-gap > ok` | `situations.node.unit.ts` `[n.restore.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `restored > ok` | `situations.node.unit.ts` `[n.restore.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > restored > ok` | `situations.node.unit.ts` `[n.restore.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok > restored > (it was said to be saved)` | `situations.node.unit.ts` `[n.restore.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `restored > already-done saved` | `situations.node.unit.ts` `[n.restore.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `restored > already-done saved` | `situations.node.unit.ts` `[n.restore.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > restored > ok` | `situations.node.unit.ts` `[n.restore.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > restored > already-done saved` | `situations.node.unit.ts` `[n.restore.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(the write is refused) > ok > restored > (it was said to be saved)` | `situations.node.unit.ts` `[n.restore.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `ok > restored` | `situations.node.unit.ts` `[n.restore.a-nfc]` |

### Node 길: 옮겨 오기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 끊김: 들어간 뒤 저장 전에 끊김 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `joined > (still there)` | `situations.node.unit.ts` `[n.adopt.power]` |
| 지갑: 거절 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 노드 거절 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 일부만 성공 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `network-down > joined` | `situations.node.unit.ts` `[n.adopt.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > joined` | `situations.node.unit.ts` `[n.adopt.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `app-outdated > joined` | `situations.node.unit.ts` `[n.adopt.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.p-same]` |
| 사람: 다른 요청 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.p-tab]` |
| 사람: 다른 기기 | 지킴 | `ok > joined > (then restored: backup-parted)` | `situations.node.unit.ts` `[n.adopt.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `other-account` | `situations.node.unit.ts` `[n.adopt.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `joined > (still there)` | `situations.node.unit.ts` `[n.adopt.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `joined > storage-full` | `situations.node.unit.ts` `[n.adopt.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `ok > (join: state-missing) > joined > (then restored: backup-parted)` | `situations.node.unit.ts` `[n.adopt.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `previous-call-open > joined > ok` | `situations.node.unit.ts` `[n.adopt.s-old]` |
| 증명: 증명 서버 답 없음 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 증명: DUST 부족 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 때: 늦게 온 옛 답 | 지킴 | `ok > joined > (restored: backup-parted)` | `situations.node.unit.ts` `[n.adopt.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > joined > (restored: previous-call-open) > (again: backup-parted)` | `situations.node.unit.ts` `[n.adopt.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `joined` | `situations.node.unit.ts` `[n.adopt.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `network-down > (in time)` | `situations.node.unit.ts` `[n.adopt.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `joined > ok > app-config` | `situations.node.unit.ts` `[n.adopt.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `joined > (opened: nothing) > changed-elsewhere` | `situations.node.unit.ts` `[n.adopt.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `joined > join-failed` | `situations.node.unit.ts` `[n.adopt.a-nfc]` |

### Node 길: 처음 참여

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 끊김: 들어간 뒤 저장 전에 끊김 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `joined > (still there)` | `situations.node.unit.ts` `[n.first.power]` |
| 지갑: 거절 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 노드 거절 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 일부만 성공 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `network-down > joined` | `situations.node.unit.ts` `[n.first.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > joined` | `situations.node.unit.ts` `[n.first.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `app-outdated > joined` | `situations.node.unit.ts` `[n.first.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.p-same]` |
| 사람: 다른 요청 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.p-tab]` |
| 사람: 다른 기기 | 지킴 | `ok > joined > (then restored: restored)` | `situations.node.unit.ts` `[n.first.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `other-account` | `situations.node.unit.ts` `[n.first.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `joined > (still there)` | `situations.node.unit.ts` `[n.first.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `joined > storage-full` | `situations.node.unit.ts` `[n.first.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `ok > (join: state-missing) > joined > (then restored: restored)` | `situations.node.unit.ts` `[n.first.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `previous-call-open > joined > ok` | `situations.node.unit.ts` `[n.first.s-old]` |
| 증명: 증명 서버 답 없음 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 증명: DUST 부족 | 일어날 수 없음 | 참여와 옮겨 오기는 거래를 만들지 않아요. 지갑에는 계정만 묻고(그것은 "거절", "답 없음", "연결 끊김" 칸이 봐요) 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요 `start/adopt.ts :: adoptInto` |  |
| 때: 늦게 온 옛 답 | 지킴 | `ok > joined > (restored: restored)` | `situations.node.unit.ts` `[n.first.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > joined > (restored: restored)` | `situations.node.unit.ts` `[n.first.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `network-down > (in time)` | `situations.node.unit.ts` `[n.first.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `joined > ok > app-config` | `situations.node.unit.ts` `[n.first.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `joined > (opened: nothing)` | `situations.node.unit.ts` `[n.first.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `joined` | `situations.node.unit.ts` `[n.first.a-nfc]` |

### Node 길: 다시 맞추기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > (saved)` | `situations.node.unit.ts` `[n.recover.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > (saved)` | `situations.node.unit.ts` `[n.recover.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > (saved)` | `situations.node.unit.ts` `[n.recover.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (saved)` | `situations.node.unit.ts` `[n.recover.power]` |
| 지갑: 거절 | 지킴 | `refused wallet-refused again > (wallet-refused) > ok` | `situations.node.unit.ts` `[n.recover.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `waiting checking > (checking)` | `situations.node.unit.ts` `[n.recover.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `waiting checking > (checking)` | `situations.node.unit.ts` `[n.recover.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > (wallet-refused)` | `situations.node.unit.ts` `[n.recover.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (nothing)` | `situations.node.unit.ts` `[n.recover.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > ok > (double-landing) > (double-landing)` | `situations.node.unit.ts` `[n.recover.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > (node-refused) > ok` | `situations.node.unit.ts` `[n.recover.c-node]` |
| 체인: 일부만 성공 | 지킴 | `needs-person partly-landed > (partly-landed)` | `situations.node.unit.ts` `[n.recover.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > (offline)` | `situations.node.unit.ts` `[n.recover.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (nothing) > (opened: saved)` | `situations.node.unit.ts` `[n.recover.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `needs-person app-outdated > (app-outdated)` | `situations.node.unit.ts` `[n.recover.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(opened: saved) > (saved)` | `situations.node.unit.ts` `[n.recover.p-same]` |
| 사람: 다른 요청 | 지킴 | `waiting checking > waiting previous-call-open > (checking)` | `situations.node.unit.ts` `[n.recover.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(opened: saved) > (saved, checking)` | `situations.node.unit.ts` `[n.recover.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > (saved)` | `situations.node.unit.ts` `[n.recover.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `waiting checking > (opened as the other account: other-account) > (saved)` | `situations.node.unit.ts` `[n.recover.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > (saved)` | `situations.node.unit.ts` `[n.recover.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > (saved)` | `situations.node.unit.ts` `[n.recover.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `saved > already-done saved > storage-full` | `situations.node.unit.ts` `[n.recover.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(nothing)` | `situations.node.unit.ts` `[n.recover.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `(previous-call-open)` | `situations.node.unit.ts` `[n.recover.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(checking) > ok` | `situations.node.unit.ts` `[n.recover.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > (nothing) > ok` | `situations.node.unit.ts` `[n.recover.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok > (nothing)` | `situations.node.unit.ts` `[n.recover.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `(checking)` | `situations.node.unit.ts` `[n.recover.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `(checking)` | `situations.node.unit.ts` `[n.recover.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (did-not-land) > ok` | `situations.node.unit.ts` `[n.recover.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > (saved)` | `situations.node.unit.ts` `[n.recover.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(the write is refused) > ok > (nothing)` | `situations.node.unit.ts` `[n.recover.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: saved) > (saved)` | `situations.node.unit.ts` `[n.recover.a-nfc]` |

### Node 길: 반환값 받기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > (the value is there)` | `situations.node.unit.ts` `[n.result.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.power]` |
| 지갑: 거절 | 지킴 | `refused wallet-refused again > ok > (the value is there)` | `situations.node.unit.ts` `[n.result.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `waiting checking > (the value is there)` | `situations.node.unit.ts` `[n.result.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `waiting checking > (the value is there)` | `situations.node.unit.ts` `[n.result.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > (the value is there)` | `situations.node.unit.ts` `[n.result.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (the value is there)` | `situations.node.unit.ts` `[n.result.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > ok > (double-landing)` | `situations.node.unit.ts` `[n.result.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok > (the value is there)` | `situations.node.unit.ts` `[n.result.c-node]` |
| 체인: 일부만 성공 | 지킴 | `needs-person partly-landed > (no value: it did not succeed)` | `situations.node.unit.ts` `[n.result.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > (the value is there)` | `situations.node.unit.ts` `[n.result.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `needs-person app-outdated > (the value is there)` | `situations.node.unit.ts` `[n.result.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.p-same]` |
| 사람: 다른 요청 | 지킴 | `waiting checking > waiting previous-call-open > (the value is there)` | `situations.node.unit.ts` `[n.result.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > (the value is there)` | `situations.node.unit.ts` `[n.result.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `waiting checking > (the value is there)` | `situations.node.unit.ts` `[n.result.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 |  | `situations.node.unit.ts` `[n.result.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `restored > (the value is there)` | `situations.node.unit.ts` `[n.result.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 일어날 수 없음 | 앱이 전에 쓰던 조각(`createCallGuard`)에는 배포도 이체도 없었어요(`deployContract`를 바로 부른 것은 docs/NOT-DONE.md의 P18). 옛 요청의 반환값은 옛 앱이 이미 받았고, 그만두기는 이 페이지가 누른 요청의 것이에요. 옛 판의 시작 길(0.1.x)이 남긴 데이터가 있으면 시작이 멈추고 아무것도 하지 않아서(`test/older.unit.ts`) 이 줄들까지 오지 않아요. 옛 앱의 저장소와 일지를 만나는 줄(호출, 묶음, 여러 단계, 관리 키, 백업, 복구, 다시 맞추기, 옮겨 오기, 처음 참여)은 시험이 봐요 `start/older.ts :: Nothing is made or changed by looking` |  |
| 증명: 증명 서버 답 없음 | 지킴 | `ok > (the value is there)` | `situations.node.unit.ts` `[n.result.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > ok > (the value is there)` | `situations.node.unit.ts` `[n.result.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok > (the value is there)` | `situations.node.unit.ts` `[n.result.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `(the value is there)` | `situations.node.unit.ts` `[n.result.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `(the value is there)` | `situations.node.unit.ts` `[n.result.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > ok > (the value is there)` | `situations.node.unit.ts` `[n.result.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(the write is refused) > ok > (the value is there)` | `situations.node.unit.ts` `[n.result.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: saved) > (the value is there)` | `situations.node.unit.ts` `[n.result.a-nfc]` |

### Node 길: 그만두기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(row: not-sent-yet) > (opened: did-not-land) > ok` | `situations.node.unit.ts` `[n.cancel.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(row: not-sent-yet) > waiting checking > (cancel-too-late) > already-done saved` | `situations.node.unit.ts` `[n.cancel.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(row: not-sent-yet) > ok` | `situations.node.unit.ts` `[n.cancel.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > (opened: nothing) > ok` | `situations.node.unit.ts` `[n.cancel.power]` |
| 지갑: 거절 | 지킴 | `(row: not-sent-yet) > not-sent wallet-refused again > ok` | `situations.node.unit.ts` `[n.cancel.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `(row: not-sent-yet) > not-sent wallet-disconnected again > ok` | `situations.node.unit.ts` `[n.cancel.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `(row: not-sent-yet) > refused wallet-refused again > (cancel-too-late) > already-done refused-landed` | `situations.node.unit.ts` `[n.cancel.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | 넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요 (`n.call.w-lied-late`) `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.call.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | 넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요 (`n.call.w-lied-other`) `refused wallet-refused again > ok > (in effect 2 times: double-landing)` | `situations.node.unit.ts` `[n.call.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `(row: not-sent-yet) > refused node-refused again > (cancel-too-late) > ok` | `situations.node.unit.ts` `[n.cancel.c-node]` |
| 체인: 일부만 성공 | 지킴 | `(row: not-sent-yet) > waiting checking > (cancel-too-late) > ok` | `situations.node.unit.ts` `[n.cancel.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `(row: not-sent-yet) > not-sent app-outdated > ok` | `situations.node.unit.ts` `[n.cancel.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.p-same]` |
| 사람: 다른 요청 | 지킴 | `(row: not-sent-yet) > ok > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `(row: not-sent-yet) > waiting previous-call-open > ok > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(row: not-sent-yet) > ok` | `situations.node.unit.ts` `[n.cancel.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(row: not-sent-yet) > not-sent backup-first again` | `situations.node.unit.ts` `[n.cancel.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 일어날 수 없음 | 앱이 전에 쓰던 조각(`createCallGuard`)에는 배포도 이체도 없었어요(`deployContract`를 바로 부른 것은 docs/NOT-DONE.md의 P18). 옛 요청의 반환값은 옛 앱이 이미 받았고, 그만두기는 이 페이지가 누른 요청의 것이에요. 옛 판의 시작 길(0.1.x)이 남긴 데이터가 있으면 시작이 멈추고 아무것도 하지 않아서(`test/older.unit.ts`) 이 줄들까지 오지 않아요. 옛 앱의 저장소와 일지를 만나는 줄(호출, 묶음, 여러 단계, 관리 키, 백업, 복구, 다시 맞추기, 옮겨 오기, 처음 참여)은 시험이 봐요 `start/older.ts :: Nothing is made or changed by looking` |  |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.v-silent]` |
| 증명: DUST 부족 | 지킴 | `(row: not-sent-yet) > not-sent not-enough-funds again > ok` | `situations.node.unit.ts` `[n.cancel.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `ok > (row: not-sent-yet) > (opened: nothing) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.cancel.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(row: not-sent-yet) > (opened: did-not-land) > ok` | `situations.node.unit.ts` `[n.cancel.a-nfc]` |

### Node 길: 문서 예시 그대로 돌리기

| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |
|--|--|--|--|
| 끊김: 넘기기 전에 끊김 | 지킴 | `(opened: checking) > (told: saved)` | `situations.node.unit.ts` `[n.docs.cut-before]` |
| 끊김: 넘긴 직후에 끊김 | 지킴 | `(opened: saved) > (told: saved)` | `situations.node.unit.ts` `[n.docs.cut-after]` |
| 끊김: 들어간 뒤 저장 전에 끊김 | 지킴 | `(opened: saved) > (told: saved)` | `situations.node.unit.ts` `[n.docs.cut-landed]` |
| 끊김: 전원 끊김(저장소가 뒤로 감) | 지킴 | `ok > (opened: saved) > (opened: saved, saved) > (told: saved)` | `situations.node.unit.ts` `[n.docs.power]` |
| 지갑: 거절 | 지킴 | `not-sent wallet-refused again > refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.docs.w-refuse]` |
| 지갑: 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.docs.w-silent]` |
| 지갑: 연결 끊김 | 지킴 | `not-sent wallet-disconnected again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.docs.w-gone]` |
| 지갑: 거절이라 했는데 들어감 | 지킴 | `refused wallet-refused again > ok` | `situations.node.unit.ts` `[n.docs.w-lied]` |
| 지갑: 거절이라 했는데 30초가 지난 뒤에 들어감 | 지킴 | `refused wallet-refused again > ok > (once)` | `situations.node.unit.ts` `[n.docs.w-lied-late]` |
| 지갑: 거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감 | 안 지킴 ([한계 24](LIMITS.md)). | `refused wallet-refused again > ok > (in effect 2 times: double-landing)` | `situations.node.unit.ts` `[n.docs.w-lied-other]` |
| 체인: 노드 거절 | 지킴 | `refused node-refused again > ok` | `situations.node.unit.ts` `[n.docs.c-node]` |
| 체인: 일부만 성공 | 지킴 | `waiting checking > (its time is over) > ok > needs-person partly-landed > needs-person partly-landed` | `situations.node.unit.ts` `[n.docs.c-part]` |
| 체인: 인덱서 멈춤이나 틀린 답 | 지킴 | `waiting offline > not-sent network-down again > waiting checking > already-done saved` | `situations.node.unit.ts` `[n.docs.c-index]` |
| 체인: 다른 망, 새로 만든 망 | 지킴 | `(start: store-other-network) > (opened: nothing) > (join: state-missing) > (opened: saved) > (told: saved)` | `situations.node.unit.ts` `[n.docs.c-other]` |
| 체인: SDK나 네트워크가 새 판 | 지킴 | `not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > not-sent app-outdated > needs-person app-outdated > needs-person app-outdated > already-done saved` | `situations.node.unit.ts` `[n.docs.c-new]` |
| 사람: 같은 요청 다시 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.docs.p-same]` |
| 사람: 다른 요청 | 지킴 | `ok > waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.docs.p-diff]` |
| 사람: 두 번째 탭이나 프로세스 | 지킴 | `ok > waiting previous-call-open` | `situations.node.unit.ts` `[n.docs.p-tab]` |
| 사람: 다른 기기 | 지킴 | `(there: restored) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.docs.p-device]` |
| 사람: 계정 바꿈 | 지킴 | `not-sent other-account again > not-sent other-account again > ok` | `situations.node.unit.ts` `[n.docs.p-account]` |
| 사람: 계정 표기가 바뀜 | 지킴 | `(opened: saved) > (told: saved) > ok > (there: restored) > already-done saved` | `situations.node.unit.ts` `[n.docs.p-spell]` |
| 사람: 누를 때마다 새 인자 | 지킴 | START의 예시는 사람의 선택만 넘겨요. 누를 때마다 새 값을 넘기는 예시는 START-DETAILS에 있고, 보통 호출과 같은 길이에요 (`n.call.p-fresh`) `(opened: saved) > already-done saved > (opened: saved) > already-done saved` | `situations.node.unit.ts` `[n.call.p-fresh]` |
| 저장: 쓰기·읽기 실패 | 지킴 | `not-sent storage-full again > ok > not-sent backup-first again > needs-person storage-full > (told: saved) > not-sent not-sent again > waiting checking` | `situations.node.unit.ts` `[n.docs.s-fail]` |
| 저장: 저장소 지워짐 | 지킴 | `(opened: nothing) > (join: state-missing) > (restored: restored) > already-done saved` | `situations.node.unit.ts` `[n.docs.s-wiped]` |
| 저장: 옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지) | 지킴 | `waiting previous-call-open > needs-person changed-elsewhere > (opened: nothing) > ok` | `situations.node.unit.ts` `[n.docs.s-old]` |
| 증명: 증명 서버 답 없음 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.docs.v-silent]` |
| 증명: DUST 부족 | 지킴 | `not-sent not-enough-funds again > not-sent not-enough-funds again > ok` | `situations.node.unit.ts` `[n.docs.v-dust]` |
| 때: 늦게 온 옛 답 | 지킴 | `(row: not-sent-yet) > not-sent cancelled again > ok` | `situations.node.unit.ts` `[n.docs.t-late]` |
| 때: 두 작업이 동시에 | 지킴 | `ok > (file: previous-call-open)` | `situations.node.unit.ts` `[n.docs.t-both]` |
| 때: 멈췄다 깬 탭이나 프로세스 | 지킴 | `waiting previous-call-open > ok` | `situations.node.unit.ts` `[n.docs.t-frozen]` |
| 때: 약속한 기다림을 넘김 | 지킴 | `waiting checking > (its time is over: did-not-land) > ok` | `situations.node.unit.ts` `[n.docs.t-over]` |
| 앱: Map·Set·Date 같은 값 | 지킴 | `(opened: saved) > (told: saved) > ok > not-sent app-bug` | `situations.node.unit.ts` `[n.docs.a-types]` |
| 앱: 앱이 상태를 새 값으로 덮어씀 | 지킴 | `ok > (the write is refused) > ok` | `situations.node.unit.ts` `[n.docs.a-over]` |
| 앱: 비밀번호의 NFC·NFD | 지킴 | `(opened: saved) > (told: saved)` | `situations.node.unit.ts` `[n.docs.a-nfc]` |

## 문서·도구·API

앞에서 늦게 찾은 결함 가운데 사람이 누르는 일이 아닌 것을 잇는 줄이에요.

| 칸 | 무엇 | 결과 | 시험 |
|--|--|--|--|
| `x.docs.claims` | 문서의 숫자·링크·설치 줄이 코드와 기록에 맞음 | 지킴 | `test/docs.check.ts` "console.log(" |
| `x.docs.run` | 문서의 START 예시가 그대로 돌아감 | 지킴 | `test/docs.run.unit.ts` "console.log(" |
| `x.docs.node` | 문서의 Node 예시(START-NODE, REFERENCE의 조각)가 그대로 돌아감 | 지킴 | `test/docs.node.unit.ts` "run as it stands: done, refused, not sent" |
| `x.node.procs` | Node: 프로세스를 요청의 쓰기마다 kill -9로 죽이고, 셋이 함께 쓰고, 멈췄다 깨움 | 지킴 | `test/node.procs.unit.ts` "killed with SIGKILL before a write of a request" |
| `x.node.power` | Node: 요청 도중에 전원이 끊김(디스크 그림) | 지킴 | `test/powercut.node.ts` "power cuts (" |
| `x.docs.brag` | 문서가 잰 것보다 크게 말하지 않음 | 빈칸. 기준 9의 독자가 봐요. 그 기록이 차면 찬 칸으로 세요. 문장이 크게 말하는지 보는 기계 검사는 없어요 |  |
| `x.tool.audit` | audit: 놓침과 잘못 짚음 | 지킴 | `test/audit.unit.ts` "C-call-no-journal" |
| `x.tool.flow` | flow: 들어간 호출을 다시 보내지 않음, 거짓 "완료"가 없음 | 지킴 | `test/flow.run.ts` "console.log(" |
| `x.tool.lab` | lab: 끊은 칸이 정말 끊겼는지 스스로 봄 | 지킴 | `test/lab/injection.unit.ts` "console.log(" |
| `x.harness.models` | 모델 시험 여섯이 저마다 심은 고장 하나를 알아봄 | 지킴 | `test/models.unit.ts` "the model sees it" |
| `x.api.recipient` | 받는 사람의 암호 키를 넘기는 호출 | 지킴 | `test/start.unit.ts` "callTxWith: the recipient key is passed on" |
| `x.api.assert` | 회로가 막은 요청(assert) | 지킴 | `test/accept.unit.ts` "I142: a failed assert is contract-refused" |
| `x.api.release` | 보내지 않은 거래가 지갑 코인을 묶어 두지 않음 | 지킴 | `test/release.unit.ts` "cancelled while the wallet was asked: released" |
| `x.api.window` | 두 탭의 승인 창이 겹치지 않음 | 지킴 | `test/wallet-window.unit.ts` "two tabs, two contracts, pressed together" |
| `x.api.scope` | 계정 표시(`scope`)가 없는 항목 | 지킴 | `test/settle.unit.ts` "I29 upgrade: an unscoped entry is foreign" |
| `x.api.resolve` | 오래된 확인창의 `resolve()`가 새 거래를 덮지 않음 | 지킴 | `test/settle.unit.ts` "resolve" |
| `x.api.block1` | 블록 1을 모르는 인덱서 | 지킴 | `test/silent.unit.ts` "no block 1 yet" |
| `x.api.open` | `open()`: 같은 id의 다른 거래, 바탕 없는 항목 | 지킴 | `test/told.unit.ts` "open({ id }) with the id of a call that landed" |
| `x.api.kdf` | 복구 때 키 유도 횟수(걸리는 시간) | 지킴 | `test/backup-first.unit.ts` "I160: one key derivation per account" |

## 늦게 찾은 결함과 칸

[LATE-DEFECTS.md](LATE-DEFECTS.md)의 번호예요.

| 번호 | 칸 |
|--|--|
| 1 | `b.call.a-types` 지킴, `n.call.a-types` 지킴 |
| 2 | `b.recover.p-account` 지킴, `n.recover.p-account` 지킴 |
| 3 | `n.adopt.s-old` 지킴, `b.adopt.s-old` 지킴, `x.api.scope` 지킴 |
| 4 | `b.call.p-account` 지킴, `n.call.p-account` 지킴 |
| 5 | `x.api.scope` 지킴 |
| 6 | `x.harness.models` 지킴 |
| 7 | `x.docs.brag` 빈칸 |
| 8 | `n.call.s-fail` 지킴, `b.call.s-fail` 지킴 |
| 9 | `n.call.s-fail` 지킴 |
| 10 | `x.api.resolve` 지킴, `n.recover.p-tab` 지킴 |
| 11 | `n.recover.s-fail` 지킴 |
| 12 | `n.call.t-frozen` 지킴, `b.call.t-frozen` 지킴 |
| 13 | `n.recover.p-tab` 지킴, `b.recover.p-tab` 지킴 |
| 14 | `b.call.p-account` 지킴 |
| 15 | `x.harness.models` 지킴 |
| 16 | `x.api.open` 지킴 |
| 17 | `x.api.scope` 지킴 |
| 18 | `b.recover.cut-after` 지킴, `n.recover.cut-after` 지킴 |
| 19 | `b.recover.c-index` 지킴, `b.first.t-over` 지킴 |
| 20 | `n.result.cut-landed` 지킴, `b.result.cut-landed` 지킴 |
| 21 | `n.call.v-dust` 지킴, `n.docs.v-dust` 지킴 |
| 22 | `x.tool.flow` 지킴, `b.call.p-tab` 지킴 |
| 23 | `x.tool.flow` 지킴, `b.call.p-tab` 지킴 |
| 24 | `b.restore.p-device` 지킴, `n.restore.a-over` 지킴 |
| 25 | `b.call.w-refuse` 지킴, `n.call.w-refuse` 지킴 |
| 26 | `b.call.w-lied` 지킴 |
| 27 | `n.cancel.s-wiped` 지킴, `b.cancel.s-wiped` 지킴 |
| 28 | `b.call.c-other` 지킴, `n.call.c-other` 지킴 |
| 29 | `n.first.p-tab` 지킴, `n.first.p-same` 지킴 |
| 30 | `n.restore.power` 지킴, `b.restore.power` 지킴 |
| 31 | `x.api.block1` 지킴, `n.call.c-index` 지킴 |
| 32 | `x.harness.models` 지킴 |
| 33 | `x.docs.claims` 지킴 |
| 34 | `x.tool.audit` 지킴 |
| 35 | `b.first.s-wiped` 지킴, `n.first.s-wiped` 지킴 |
| 36 | `n.restore.p-diff` 지킴, `b.restore.p-diff` 지킴 |
| 37 | `x.docs.brag` 빈칸 |
| 38 | `b.first.p-device` 지킴 |
| 39 | `b.call.cut-before` 지킴 |
| 40 | `b.recover.w-lied` 지킴, `n.recover.w-lied` 지킴 |
| 41 | `b.call.w-lied` 지킴, `n.call.w-lied` 지킴 |
| 42 | `n.call.w-lied` 지킴 |
| 43 | `n.call.c-node` 지킴 |
| 44 | `x.tool.lab` 지킴 |
| 45 | `b.call.a-over` 지킴, `n.call.a-over` 지킴 |
| 46 | `b.first.c-other` 지킴, `n.first.c-other` 지킴 |
| 47 | `b.first.c-index` 지킴 |
| 48 | `n.call.a-nfc` 지킴, `n.restore.a-nfc` 지킴 |
| 49 | `b.call.w-silent` 지킴, `n.call.w-silent` 지킴 |
| 50 | `x.tool.lab` 지킴 |
| 51 | `b.call.cut-landed` 지킴 |
| 52 | `x.docs.brag` 빈칸 |
| 53 | `b.call.c-node` 지킴 |
| 54 | `x.api.recipient` 지킴 |
| 55 | `x.api.release` 지킴 |
| 56 | `b.batch.cut-landed` 지킴, `b.batch.p-diff` 지킴 |
| 57 | `b.pay.cut-landed` 지킴 |
| 58 | `b.deploy.cut-landed` 지킴, `b.deploy.cut-after` 지킴 |
| 59 | `b.plain.cut-landed` 지킴 |
| 60 | `b.cancel.v-silent` 지킴, `b.cancel.w-silent` 지킴 |
| 61 | `b.result.cut-landed` 지킴 |
| 62 | `b.key.cut-landed` 지킴, `b.key.cut-after` 지킴 |
| 63 | `b.call.power` 지킴, `n.call.power` 지킴 |
| 64 | `b.call.p-device` 지킴, `b.deploy.w-refuse` 지킴 |
| 65 | `b.call.s-wiped` 지킴 |
| 66 | `b.restore.power` 지킴, `n.restore.power` 지킴 |
| 67 | `b.deploy.w-refuse` 지킴 |
| 68 | `x.api.open` 지킴, `n.call.cut-after` 지킴 |
| 69 | `b.call.c-node` 지킴, `n.call.c-node` 지킴 |
| 70 | `x.harness.models` 지킴 |
| 71 | `n.adopt.s-wiped` 지킴, `n.adopt.t-both` 지킴 |
| 72 | `n.docs.cut-after` 지킴, `n.docs.cut-landed` 지킴 |
| 73 | `b.call.t-over` 지킴 |
| 74 | `b.restore.cut-after` 지킴 |
| 75 | `x.api.assert` 지킴 |
| 76 | `b.deploy.cut-landed` 지킴 |
| 77 | `b.first.p-device` 지킴, `n.first.p-device` 지킴 |
| 78 | `b.call.t-over` 지킴 |
| 79 | `n.first.t-late` 지킴, `n.first.s-wiped` 지킴 |
| 80 | `b.call.c-part` 지킴, `n.call.c-part` 지킴 |
| 81 | `b.backup.w-refuse` 지킴, `n.backup.w-refuse` 지킴 |
| 82 | `b.restore.w-silent` 지킴 |
| 83 | `b.call.w-refuse` 지킴 |
| 84 | `x.api.kdf` 지킴, `b.restore.t-both` 지킴 |
| 85 | `x.api.window` 지킴, `b.call.p-tab` 지킴 |
| 86 | `b.call.w-gone` 지킴 |
| 87 | `b.call.v-silent` 지킴, `b.call.v-dust` 지킴 |
| 88 | `b.restore.t-late` 지킴, `b.call.p-device` 지킴 |
| 89 | `b.key.t-both` 지킴 |
| 90 | `b.deploy.t-both` 지킴 |
| 91 | `b.first.p-device` 지킴, `b.call.s-wiped` 지킴 |
| 92 | `n.call.p-tab` 지킴, `x.node.procs` 지킴 |
| 93 | `n.call.p-tab` 지킴, `x.node.procs` 지킴 |
| 94 | `n.first.p-tab` 지킴 |
| 95 | `n.call.p-device` 지킴 |
| 96 | `x.node.procs` 지킴, `n.restore.p-tab` 지킴 |
| 97 | `x.node.procs` 지킴, `n.restore.cut-before` 지킴 |
| 98 | `n.call.t-frozen` 지킴, `x.node.procs` 지킴 |
| 99 | `x.node.procs` 지킴 |
| 100 | `n.call.p-tab` 지킴 |
| 101 | `b.call.p-account` 지킴, `n.call.p-account` 지킴 |
| 102 | `b.plain.p-device` 지킴, `n.plain.p-device` 지킴 |
| 103 | `b.key.s-fail` 지킴, `n.key.s-fail` 지킴 |
| 104 | `b.key.v-silent` 지킴, `b.key.w-silent` 지킴 |
| 105 | `b.key.a-over` 지킴, `n.key.a-over` 지킴 |
| 106 | `b.first.t-over` 지킴, `b.first.c-index` 지킴 |
| 107 | `b.deploy.p-device` 지킴, `b.pay.p-device` 지킴, `b.steps.p-device` 지킴 |
| 108 | `b.call.cut-landed` 지킴, `b.result.cut-landed` 지킴 |
| 109 | `b.call.a-types` 지킴, `b.backup.a-types` 지킴 |
| 110 | `b.call.power` 지킴, `b.recover.power` 지킴 |
| 111 | `b.call.s-fail` 지킴 |
| 112 | `b.first.c-other` 지킴, `n.first.c-other` 지킴 |
| 113 | `b.steps.w-lied-late` 지킴, `b.steps.w-lied` 지킴 |
| 114 | `b.restore.p-device` 지킴 |
| 115 | `x.api.open` 지킴 |
| 116 | `b.call.a-types` 지킴 |
| 117 | `n.call.a-nfc` 지킴, `b.adopt.a-nfc` 지킴 |
| 118 | `b.call.c-index` 지킴 |
| 119 | `x.docs.claims` 지킴 |
| 120 | `b.backup.p-device` 지킴, `b.backup.t-both` 지킴 |
| 121 | `b.adopt.a-over` 지킴, `b.adopt.p-same` 지킴 |
| 122 | `b.call.p-fresh` 지킴, `n.call.p-fresh` 지킴 |
| 123 | `b.call.a-over` 지킴 |
| 124 | `b.first.p-spell` 지킴, `b.call.p-spell` 지킴 |
| 125 | `b.call.p-diff` 지킴, `b.first.p-diff` 지킴 |
| 126 | `b.first.c-new` 지킴, `b.call.t-frozen` 지킴 |
| 127 | `b.call.a-types` 지킴, `n.call.a-types` 지킴 |
| 128 | `b.call.t-frozen` 지킴, `b.recover.s-fail` 지킴, `b.first.c-new` 지킴 |
| 129 | `b.call.c-new` 지킴, `n.call.c-new` 지킴 |
| 130 | `b.restore.s-fail` 지킴, `b.call.s-fail` 지킴 |
| 131 | `b.call.c-part` 지킴, `b.recover.c-part` 지킴 |
| 132 | `b.first.c-other` 지킴, `b.recover.s-fail` 지킴 |
| 133 | `b.call.c-node` 지킴, `b.call.c-new` 지킴 |
| 134 | `b.backup.s-fail` 지킴, `b.backup.t-over` 지킴 |
| 135 | `b.call.c-index` 지킴, `b.recover.c-index` 지킴 |
| 136 | `b.call.w-gone` 지킴 |
| 137 | `b.call.v-dust` 지킴 |
| 138 | `b.call.c-node` 지킴 |
| 139 | `b.steps.t-both` 지킴, `b.steps.p-same` 지킴 |
| 140 | `b.first.s-fail` 지킴 |
| 141 | `b.backup.s-fail` 지킴 |
| 142 | `x.docs.claims` 지킴 |
| 143 | `n.first.t-over` 지킴, `x.docs.node` 지킴 |
| 144 | `b.call.p-device` 지킴, `b.backup.p-device` 지킴 |
| 145 | `b.backup.p-device` 지킴 |
| 146 | `b.backup.p-tab` 지킴 |
| 147 | `b.backup.c-index` 지킴, `b.backup.s-fail` 지킴 |
| 148 | `b.backup.p-device` 지킴 |
| 149 | `b.backup.s-fail` 지킴 |
| 150 | `b.backup.t-both` 지킴 |
| 151 | `b.backup.t-late` 지킴 |
| 152 | `b.backup.t-over` 지킴 |
| 153 | `b.recover.w-lied` 지킴, `x.harness.models` 지킴 |
| 154 | `b.adopt.s-old` 지킴, `n.adopt.s-old` 지킴 |
| 155 | `b.first.s-old` 지킴 |
| 156 | `n.call.t-frozen` 지킴, `n.call.p-account` 지킴 |
| 157 | `b.backup.p-device` 지킴, `n.backup.p-device` 지킴 |
| 158 | `b.recover.s-fail` 지킴 |
| 159 | `x.harness.models` 지킴 |
| 160 | `b.restore.p-device` 지킴, `b.recover.p-device` 지킴 |
| 161 | `b.backup.t-over` 지킴 |
| 162 | `b.restore.p-device` 지킴 |
| 163 | `b.first.t-over` 지킴, `b.recover.t-over` 지킴 |
| 164 | `b.adopt.t-both` 지킴 |
| 165 | `b.steps.t-late` 지킴, `b.steps.p-tab` 지킴 |
| 166 | `b.steps.p-diff` 지킴 |
| 167 | `b.steps.w-lied` 지킴 |
| 168 | `b.cancel.t-late` 지킴, `x.api.release` 지킴 |
| 169 | `b.call.t-over` 지킴, `x.api.window` 지킴 |
| 170 | `x.api.window` 지킴 |
| 171 | `b.call.v-dust` 지킴 |
| 172 | `b.deploy.w-lied` 지킴, `b.deploy.p-tab` 지킴 |
| 173 | `b.steps.c-part` 지킴, `b.steps.c-index` 지킴 |
| 174 | `b.adopt.s-old` 지킴, `x.api.scope` 지킴 |
| 175 | `b.first.c-other` 지킴, `b.backup.c-other` 지킴 |
| 176 | `n.call.t-frozen` 지킴 |
| 177 | `b.first.c-new` 지킴 |
| 178 | `b.recover.c-index` 지킴 |
| 179 | `b.call.p-account` 지킴, `b.call.w-gone` 지킴 |
| 180 | `b.restore.s-fail` 지킴, `x.harness.models` 지킴 |
| 181 | `x.harness.models` 지킴 |
| 182 | `b.backup.p-device` 지킴, `n.backup.p-device` 지킴 |
| 183 | `b.restore.p-device` 지킴, `b.backup.p-device` 지킴 |
| 184 | `b.restore.t-both` 지킴 |
| 185 | `b.call.t-over` 지킴, `b.backup.t-over` 지킴 |
| 186 | `b.backup.t-over` 지킴 |
| 187 | `b.backup.s-wiped` 지킴, `n.backup.s-wiped` 지킴 |
| 188 | `b.backup.p-same` 지킴 |
| 189 | `n.backup.s-fail` 지킴 |
| 190 | `x.docs.node` 지킴, `x.docs.run` 지킴 |
| 191 | `x.node.procs` 지킴 |
| 192 | `b.recover.cut-after` 지킴, `b.recover.t-over` 지킴 |
| 193 | `b.first.t-over` 지킴 |
| 194 | `b.recover.s-fail` 지킴, `n.recover.s-fail` 지킴 |
| 195 | `b.recover.p-tab` 지킴 |
| 196 | `n.recover.cut-landed` 지킴, `b.result.p-device` 지킴 |
| 197 | `b.pay.cut-after` 지킴 |
| 198 | `b.call.w-refuse` 지킴, `b.call.p-tab` 지킴 |
| 199 | `b.recover.c-part` 지킴, `b.recover.s-fail` 지킴 |
| 200 | `n.call.t-frozen` 지킴 |
| 201 | `x.api.open` 지킴 |
| 202 | `b.call.p-account` 지킴, `b.call.t-over` 지킴 |
| 203 | `b.call.a-over` 지킴 |
| 204 | `x.api.release` 지킴 |
| 205 | `b.call.s-fail` 지킴 |
| 206 | `b.backup.s-fail` 지킴 |
| 207 | `b.plain.t-late` 지킴, `b.result.t-late` 지킴 |
| 208 | `b.restore.s-fail` 지킴 |
| 209 | `b.recover.w-lied` 지킴 |
| 210 | `n.call.s-fail` 지킴 |
| 211 | `b.pay.cut-before` 지킴 |
| 212 | `b.backup.s-wiped` 지킴, `b.restore.p-device` 지킴 |
| 213 | `b.backup.t-both` 지킴 |

## 권고 코드의 문장

| 코드 | 사람이 보는 문장 |
|--|--|
| `app-bug` | 앱 오류로 이 요청을 보내지 않았어요. 앱 운영자에게 알려 주세요. |
| `app-config` | 앱 설정이 잘못되어 멈췄어요. 다시 해도 같으니 앱 운영자에게 알려 주세요. |
| `app-outdated` | 이 앱이 지금 네트워크의 판과 맞지 않아서 멈췄어요. 보낸 것은 없어요. 이 페이지를 새로 고쳐 보고, 또 같으면 앱이 업데이트돼야 하니 앱 운영자에게 알려 주세요. |
| `authority-checking` | 계약을 관리하는 키가 바뀌었는지 확인하고 있어요. 새 키는 이 기기에 저장해 두었으니, 화면을 닫아도 다음에 열 때 이어서 확인해요. |
| `authority-not-replaced` | 계약을 관리하는 키는 바뀌지 않았고, 예전 키를 그대로 쓸 수 있어요. 원하면 다시 해 주세요. |
| `authority-refused` | 계약을 관리하는 키는 아직 바뀌지 않았어요. 다시 해도 키가 두 번 바뀌지 않으니, 원하면 다시 해 주세요. |
| `authority-replaced` | 계약을 관리하는 키를 새 키로 바꿨고, 이 기기에 저장했어요. 그 전에 받아 둔 백업 파일에는 새 키가 없어요. |
| `backup-failed` | 백업 파일을 만들지 못했어요. 이 기기의 데이터는 잃지 않았으니 이 페이지를 새로 고치고 다시 해 주세요. |
| `backup-first` | 이 요청은 아직 보내지 않았어요. 이 기기를 잃어도 데이터를 되찾을 수 있게 백업부터 준비하고, 다시 눌러 주세요. |
| `backup-gap` | 이 기기의 데이터는 {when}에 만든 백업에서 왔어요. 그 뒤에 한 요청은 이 기기가 몰라요. 같은 요청을 그때 이미 했다면 두 번 들어가니 아직 보내지 않았어요. 더 새 백업이 있으면 그것으로 먼저 복구해 주세요. 그 뒤로 한 적이 없으면 다시 눌러 주세요. 이 뒤로는 다시 묻지 않아요. |
| `backup-made` | 지금 연결한 지갑 계정의 백업 파일을 만들었어요. 파일을 저장하고, 복구 코드는 파일 이름과 함께 다른 곳에 적어 두세요. 되찾으려면 파일과 코드가 둘 다 있어야 해요. |
| `backup-older` | 이 기기의 데이터가 백업 파일보다 새것이라 아무것도 바꾸지 않았어요. 이 기기에서 그대로 쓰면 돼요. |
| `backup-other-network` | 이 백업 파일은 다른 네트워크의 것이라 아무것도 바꾸지 않았어요. 지갑을 그 네트워크로 바꾸고 이 페이지를 다시 열어 복구해 주세요. |
| `backup-parted` | 이 기기의 데이터와 백업의 데이터가 서로 다르게 이어져서 덮어쓰지 않았어요. 이 기기의 것으로 계속하려면 그대로 쓰면 돼요. 백업의 것으로 바꾸려면 복구를 한 번 더 눌러 주세요. 보통은 마지막에 쓴 쪽이 맞아요. 바꿔도 이 기기의 것은 따로 남겨 둬요. |
| `backup-ready` | 백업을 준비했어요. 이제 저장된 데이터가 바뀔 때마다 저절로 백업해요. |
| `backup-same` | 이 파일과 복구 코드는 서로 맞고, 파일에 든 것은 이 기기에 이미 다 있어요. 바꾼 것은 없으니 둘 다 잘 보관해 주세요. |
| `cancel-too-late` | 이미 지갑에 넘긴 뒤라 그만두지 못했어요. 체인에 들어갈 수 있으니 같은 요청을 다시 하지 말고 결과를 기다려 주세요. |
| `cancelled` | 요청을 그만뒀어요. 체인에 보내지 않았고, 나중에 지갑에서 승인해도 보내지 않아요. 아직 원하면 다시 해 주세요. |
| `changed-elsewhere` | 이 기기의 데이터가 방금 다른 탭이나 창에서 바뀌어서 아무것도 덮어쓰지 않았어요. 이 페이지를 새로 고쳐 주세요. |
| `checking` | 요청이 체인에 들어갔는지 확인하고 있어요. 같은 요청을 다시 하지 말고 기다려 주세요. 화면을 닫아도 다음에 열 때 이어서 확인해요. |
| `did-not-land` | 이 요청은 체인에 들어가지 않았으니 다시 해도 괜찮아요. |
| `double-landing` | 이 요청은 체인에 들어갔어요. 비슷한 때에 누른 다른 요청도 들어갔을 수 있어서(지갑은 하나를 거절했다고 했어요), 이 기기의 값은 바꾸지 않았어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 이 요청의 데이터도 따로 남겨 둬요. |
| `join-failed` | 계약에 연결하지 못했어요. 잃은 데이터는 없으니 잠시 뒤 다시 해 주세요. |
| `network-down` | 네트워크에 연결할 수 없어서 멈췄고, 아무것도 보내지 않았어요. 인터넷 연결을 확인하고 다시 해 주세요. |
| `node-refused` | 네트워크가 이 요청을 받지 않았어요. 그사이 다른 사람이 먼저 바꿨을 수 있으니, 지금 값을 확인하고 원하면 다시 해 주세요. 이 기기에서 다시 하면 앞 요청이 혹시 체인에 들어갔는지 먼저 확인하고(30초쯤 걸릴 수 있어요), 들어갔으면 두 번 보내지 않아요. |
| `not-enough-funds` | 지갑에 수수료로 쓸 DUST나 보낼 토큰이 모자라서 이 요청은 보내지 않았어요. 지갑 잔액을 확인하고, 채워지면 다시 해 주세요. |
| `not-sent` | 이 요청은 체인에 보내지 않았으니 다시 해도 괜찮아요. |
| `not-sent-yet` | 요청을 준비하는 데 오래 걸리고 있어요. 아직 아무것도 보내지 않았으니 조금 더 기다려 주세요. 그만두면 이 요청은 보내지 않아요. |
| `offline` | 지금은 체인에 연결할 수 없어 확인을 미뤘어요. 같은 요청을 다시 하지 말고, 연결이 돌아오면 저절로 이어서 확인해요. |
| `other-account` | 다른 계정으로 하던 요청이 남아 있어요. 그 계정으로 다시 연결하면 저절로 정리돼요. |
| `partly-landed` | 요청이 체인에 일부만 반영됐을 수 있어서, 이 기기의 데이터를 그대로 두었어요. 이 기기의 데이터를 지우지 말고 앱 운영자에게 알려 주세요. 운영자가 없으면 "확인"을 눌러 이 기기의 데이터로 계속하세요. 이 요청의 데이터도 따로 남겨 둬요. |
| `previous-call-open` | 앞 요청을 아직 확인하고 있어서 이번 요청은 보내지 않았어요. 앞 요청이 끝난 뒤, 이번 것이 그것과 다른 요청이면 다시 해 주세요. |
| `refused-landed` | 거절됐다던 요청이 결국 체인에 들어갔고, 이 기기에 저장했어요. 다시 보내지 않아도 돼요. |
| `restore-unfinished` | 복구가 끝까지 되지 않았어요. 잃은 것은 없으니 같은 백업 파일로 한 번 더 복구해 주세요. |
| `restored` | 백업을 이 기기에 복구했어요. 이제부터 이 기기에서만 써 주세요. 예전 기기에서도 계속 쓰면 두 기기의 데이터가 갈라질 수 있어요. |
| `saved` | 끊겼던 요청이 체인에 반영됐고, 이 기기에 저장했어요. |
| `state-missing` | 이 기기에는 이 계약의 비공개 데이터가 없어요. 전에 참여한 적이 있으면 백업(파일이나 복구 코드)으로 먼저 복구하고, 정말 처음일 때만 새로 참여해 주세요. |
| `steps-left` | {of}단계 가운데 {done}단계까지 됐어요. 같은 버튼을 다시 누르면 다음 단계부터 이어서 해요. |
| `storage-full` | 이 기기에 저장할 공간이 모자라요. 이 사이트의 데이터는 지우지 말고, 다른 파일을 지워 공간을 비운 뒤 이 페이지를 새로 고쳐 주세요. |
| `store-other-network` | 이 기기에 저장된 데이터는 다른 네트워크의 것이라 열지 않았고, 아무것도 지우지 않았어요. 지갑을 전에 쓰던 네트워크로 바꾼 뒤 이 페이지를 다시 열어 주세요. |
| `wallet-disconnected` | 지갑 연결이 끊겨서 이 요청은 보내지 않았어요. 지갑을 다시 연결한 뒤 다시 눌러 주세요. |
| `wallet-refused` | 지갑에서 보내기를 승인하지 않았어요. 이 기기에서 다시 누르면 앞 요청이 혹시 체인에 들어갔는지 먼저 확인하고, 들어갔으면 두 번 보내지 않아요. |
