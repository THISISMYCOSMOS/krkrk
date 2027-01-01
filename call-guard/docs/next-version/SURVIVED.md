# 일부러 망가뜨려도 시험이 못 잡은 43개 (2027-01-01)

제품 코드 71edf8b를 약 1,600가지로 하나씩 망가뜨리고 시험을 돌렸어요. 43개를 시험이 못 잡았어요. 지금 코드가 이렇게 망가져 있다는 뜻이 아니라, 나중에 누가 이렇게 망가뜨려도 시험이 초록이라는 뜻이에요. 까닭을 하나하나 보지는 않았어요: 시험의 빈틈일 수도, 다른 줄이 이미 막아서 차이가 없는 것일 수도 있어요.

먼저 볼 것은 잃음이나 두 번 보내기와 닿은 X118, D25, A1, J10, J13, J15, G10, RD5, F57이에요.

- 잰 곳: GitHub의 [mutants-call-guard](https://github.com/thisismycosmos/krkrk/actions/runs/53095162954) 208묶음. 두 묶음(GH1–EC6)은 복사본에 명령줄 도구가 빠져 재지 못해서, 고친 뒤 여기서 따로 쟀고 16개 모두 잡혔어요. X51–X65와 X57–X27 묶음은 수를 세는 쪽이 어긋나 빨강으로 적혔어요. 앞것은 모두 잡혔고, 뒤엣것은 앞서 이 기계에서 잰 대로 X60만 못 잡은 것으로 셌어요.
- X16은 이 기계에서는 못 잡았고 GitHub에서는 잡혔어요. 수에는 안 넣었어요.

| 번호 | 시험 | 망가뜨린 것 |
|---|---|---|
| X60 | portable.mutants | 거절된 호출을 지나간 호출의 표시(passedRefused)를 안 실음 |
| X66 | portable.mutants | 제자리에서 더 간 기기와, 그 요청만 끝낸 기기를 갈라졌다고 함 |
| X118 | mutants | ACCEPTANCE-RC3 #1: 옆 항목의 표시를 자리 항목을 다시 보낼 때 안 봄 (거절된 호출이 들어간 줄 모르는 사이 저절로 한 번 더) |
| X338 | mutants | I56: open()이 같은 요청의 자리를 안 씀 (회로마다 한 자리) |
| X339 | mutants | I54: 그만둔 뒤 늦게 온 증명으로 지갑 창을 띄움 |
| D25 | deploy.mutants | 받아 간 적 있는 배포를 다시 넘길 때 거절당하면 새 배포를 보냄 |
| C16 | copies.mutants | 답 없는 파일을 끝없이 기다림 |
| A1 | more.mutants | 넘기기 전에 새 키를 저장하지 않음 |
| H5 | more.mutants | 일지에 두 벌이면 옆에 있는 옛 것이 대신 말함 |
| L3 | more.mutants | 그만둔 요청이 줄을 계속 쥠 |
| L5 | more.mutants | 잠금이 실패하면 지갑에 묻지 않음 (요청이 영영 멈춤) |
| J10 | inter.mutants | 단계의 결제·호출이 백업 문을 안 지남 (비공개 데이터가 없는 계약) |
| J13 | inter.mutants | 봉투에 단계의 거래 번호가 없음 (비공개 데이터가 없는 계약) |
| J15 | inter.mutants | 나간 단계를 안 나간 것으로 읽음 (두 번 함) |
| J17 | inter.mutants | 한 요청에 봉투를 두 번 씀 |
| M50 | move.mutants | 백업에 실려 온 호출을 guard에 넘기지 않음 |
| M51 | move.mutants | 거절된 것을 기록에 옮기지 않음 |
| F29 | backup-first.mutants | 멈춘 화면이 계속 저장소를 읽음 (다음 화면의 열쇠를 자꾸 밀어냄) |
| F57 | backup-first.mutants | 돌아온 제 봉투를 보고도 없어졌다고 함 |
| F90 | backup-first.mutants | what the device works itself counts as the place's silence |
| F93 | backup-first.mutants | an answer nobody waits for any more counts for ever |
| F94 | backup-first.mutants | the silence of the old store counts as the folder's |
| F97 | backup-first.mutants | the record of the store is read in a visit of its own at every look |
| G10 | gaps.mutants | 비공개 데이터가 없는 요청이 첫 백업을 안 기다림 |
| G15 | gaps.mutants | 보내기 전에 기록을 못 읽었는데 "보냈는지 모름"이라 함 |
| G25 | gaps.mutants | 그만두기가 지갑 줄을 안 놓음 (다음 누름이 끝없이 기다림) |
| G82 | gaps.mutants | 넘긴 뒤 새 판이 된 인덱서보다 먼저 들은 답을 말함 ("확인 중"이 끝없음) |
| G86 | gaps.mutants | 뒤진 "들어감" 표시를 그대로 둠 (가져온 요청의 상태가 말없이 안 들어옴) |
| G94 | gaps.mutants | 답하지 않는 저장소가 고른 파일의 쓰기도 붙잡음 (누를 때마다 지갑을 묻고 멈춤) |
| G105 | gaps.mutants | 열린 뒤에도 "기다리고 있어요" 줄이 남음 |
| G110 | gaps.mutants | 자리가 없는데 뒤에서 쓴 파일이 "백업 없이"를 지움 (지갑을 묻고 멈춤) |
| G356 | gaps.mutants | 봉투에 담고 나간 요청을 "아직 백업에 없어요"라고 함 |
| RD1 | gaps.mutants | 포기했던 단계의 거래를 단계 기록에서만 듣고는 다시 보지 않음 |
| RD5 | gaps.mutants | 아직 들어올 수 있는 단계를 끝난 것으로 봄 |
| BT5 | gaps.mutants | 두 기기가 한 자리에 써 보고 서로의 것을 치움 |
| YF3 | gaps.mutants | 이 기기의 요청이 복구를 붙들고 있는데도 상대의 호출을 담음 |
| K81 | real.mutants | 적기를 기다리는 동안 호출 자물쇠를 쥐지 않음 |
| B53 | start.backup.mutants | 전에 복구로 가져와 이 기기가 끝낸 요청도 모르는 요청이라 말함 |
| B54 | start.backup.mutants | 제가 만든 옛 파일에 실린 제 요청도 모르는 요청이라 말함 |
| S5 | given.mutants | situations.unit b.call.p-spell |
| S6 | given.mutants | situations.unit b.call.p-spell |
| S7 | given.mutants | situations.unit b.pay.p-spell |
| S8 | given.mutants | situations.unit b.steps.p-spell |

## 다음 판의 코드로 다시 (2027-01-01, 커밋 233e693)

[GitHub에서 208묶음](https://github.com/thisismycosmos/krkrk/actions/runs/53125038238), 1,617가지 가운데 45개를 못 잡았어요. 새 규칙 I900–I904의 변이 LC1–LC11은 모두 잡혔어요.

- 위의 43개 가운데 X60은 이제 잡혀요. 나머지 42개는 그대로예요. 이번 범위가 아니라서 고치지 않았어요.
- 새로 적는 셋: P6과 X16은 무작위 시험이 잡는 것이라 돌릴 때마다 달라요(P6은 바로 앞 실행에서는 잡혔어요). ZD3은 제품이 아니라 시험의 심판을 망가뜨린 것이에요. 이야기 F48이 이제 그 길을 안 지나요.
