# 0.2.0을 재서 나온 것

> 기록(`docs/status/records/`)에서 만들어요. 손으로 고치지 마세요: `node test/measure/results.ts`. 합격인지는 `npm run done`이 말해요. 기준의 말은 [완료 기준 7판](../COMPLETION-CRITERIA-V7.md)에 있어요.

16개 가운데 2개가 찼어요.

## 1. 백업이 먼저 있다

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| store | requests 36, firstCalls 18, firstDeploys 18, killed 18, early 1, restored 36 | 0 | 3e3dd65 | `test/logs/measure/01-store.txt` |
| file | requests 28, firstCalls 14, firstDeploys 14, killed 14, early 3, restored 28 | 0 | 3e3dd65 | `test/logs/measure/01-file.txt` |
| by-hand | requests 20, early 0 | 0 | 3e3dd65 | `test/logs/measure/01-by-hand.txt` |
| no-screen | starts 1, startedAnyway 0 | 0 | 3e3dd65 | `test/logs/measure/01-no-screen.txt` |

## 2. 백업이 늦추지 않는다

찼어요.

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| added-time | on 30, off 30, medianMs 266, p95Ms 396 | 0 | 3e3dd65 | `test/logs/measure/02-added-time.txt` |
| slow-cpu | on 30, off 30, medianMs 624, p95Ms 797 | 0 | 3e3dd65 | `test/logs/measure/02-slow-cpu.txt` |
| key-derivation | restores 1, perRestore 1 | 0 | 3e3dd65 | `test/logs/measure/02-key-derivation.txt` |

## 3. 저장소가 나쁘게 굴어도, 기기가 둘이어도

찼어요.

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| store-table | rows 5, perRow 12, wrong 0 | 0 | 3e3dd65 | `test/logs/measure/03-store-table.txt` |
| bad-envelopes | kinds 7, overwritten 0, wrong 0 | 0 | 3e3dd65 | `test/logs/measure/03-bad-envelopes.txt` |
| plaintext | found 0, foundWithoutEncryption 20, wrong 0 | 0 | 3e3dd65 | `test/logs/measure/03-plaintext.txt` |
| old-device | tries 20, sent 0, wrong 0 | 0 | 3e3dd65 | `test/logs/measure/03-old-device.txt` |

## 4. 느린 두 칸

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| t3-time | lines 210, warmupVoids 0, wrongRuns 0, perCell 5, refuseOverMs -19301, importOverMs -112, otherCells 19, newlyOver 0, causesWritten 2 | 0 | d70f583 | `test/logs/measure/04-t3-time.txt` |

## 5. 새 기능마다 끊김 표가 맞다

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| feature:transfer | wrong 0, row window 10, row made 10, row written 10, row handed 10, row landed 10, row silent 10, row locked 10, row elsewhere 10, row other 10, row gone 10, rows 10, perRow 10 | 0 | d70f583 | `test/logs/measure/05-feature-transfer.txt` |
| feature:wallet-window | wrong 10, row two tabs at once 10, row balance Rejected 10, row balance PermissionRejected 10, row balance Disconnected 10, row balance InternalError 10, row balance InvalidRequest 10, row submit Rejected 10, row submit PermissionRejected 10, row submit Disconnected 10, row submit InternalError 10, row submit InvalidRequest 10, rows 11, perRow 10 | 0 | 80de404 | `test/logs/measure/05-feature-wallet-window.txt` |
| feature:precheck | wrong 2, row has DUST 10, row no proof server 10, row no DUST 10, rows 3, perRow 10 | 0 | 80de404 | `test/logs/measure/05-feature-precheck.txt` |
| feature:steps | wrong 0, row 1-before 10, row 1-after 10, row 1-landed 10, row 2-before 10, row 2-after 10, row 2-landed 10, row 3-before 10, row 3-after 10, row 3-landed 8, rows 9, perRow 8 | 0 | 80de404 | `test/logs/measure/05-feature-steps.txt` |

## 6. 실제 브라우저, 실제 Lace

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| lace | scenes 8, perScene 5, rounds 40, lost 0, twice 0, silent 0, falseRefusal 0 | 0 | d70f583 | `test/logs/measure/06-lace.txt` |

## 7. 우리 장면이 아닌 곳에서도

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| guarded | runs 240, apps 4, cuts 6, perCell 10, wrong 1, lost 0, double 1, stuck 0, incomplete 0, incompletePct 0, wrongPct 0.4166666666666667, offPlan 0 | 0 | bdef8b6 | `test/logs/measure/07-guarded.txt` |
| plain | runs 60, apps 4, cuts 6, perCell 2, wrong 35, lost 25, double 30, stuck 0, incomplete 0, incompletePct 0, wrongPct 58.333333333333336, offPlan 0 | 0 | bdef8b6 | `test/logs/measure/07-plain.txt` |

## 8. 처음 쓰는 개발자(대리)

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| developers | developers 5, alone 5, inEvidence 4, hiddenChecks 3, passedAll 4, medianMinutes 10, internalImports 0, stuckOpen 0 | 0 | d524c52 | `test/logs/measure/08.txt` |

## 9. 문서가 정직하다

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| reader | claims 30, tooStrong 12 | 0 | 3e3dd65 | `test/logs/measure/09-reader.txt` |
| numbers | claims 117, mismatch 0, withoutLog 0, t3Missing 0, limitsWithoutTag 0 | 0 | 09bc147 | `test/logs/measure/09-numbers.txt` |

## 10. 독립 인수

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| acceptance | scenes 27, lost 0, twice 0, exampleDefects 0, deadEnds 0, accepted 1 | 0 | d70f583 | `test/logs/measure/10.txt` |

## 11. 전체 회귀, 한 번

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| long-properties | stories 14000, failed 2 | 0 | 0511b6c | `test/logs/measure/11-long-properties.txt` |
| npm-test | ok 206, failed 0 | 0 | 22da6a5 | `test/logs/measure/11-npm-test.txt` |

## 12. 꾸러미가 그대로 쓰인다

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| install | call 1, cut 1, restore 1 | 0 | 80de404 | `test/logs/measure/12-install.txt` |
| upgrade | rows 17, perRow 10, wrong 10 | 0 | 0511b6c | `test/logs/measure/12-upgrade.txt` |

## 13. 상황표에 빈칸이 없다

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| mutants | planted 31, reddened 3486, failed 0 | 0 | 0511b6c | `test/logs/measure/13-mutants.txt` |
| test/accept.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-accept.unit.ts.txt` |
| test/audit.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-audit.unit.ts.txt` |
| test/backup-first.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-backup-first.unit.ts.txt` |
| test/before.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-before.unit.ts.txt` |
| test/docs.check.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-docs.check.ts.txt` |
| test/docs.node.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-docs.node.unit.ts.txt` |
| test/docs.run.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-docs.run.unit.ts.txt` |
| test/flow.run.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-flow.run.ts.txt` |
| test/lab/injection.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-lab-injection.unit.ts.txt` |
| test/models.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-models.unit.ts.txt` |
| test/node.procs.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-node.procs.unit.ts.txt` |
| test/powercut.node.ts | failed 1, lines 0 | 0 | f172990 | `test/logs/measure/13-test-powercut.node.ts.txt` |
| test/release.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-release.unit.ts.txt` |
| test/settle.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-settle.unit.ts.txt` |
| test/signingkey.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-signingkey.unit.ts.txt` |
| test/silent.unit.ts | failed 0, lines 0 | 0 | f172990 | `test/logs/measure/13-test-silent.unit.ts.txt` |
| test/situations.more.unit.ts | failed 0, lines 189 | 0 | f172990 | `test/logs/measure/13-test-situations.more.unit.ts.txt` |
| test/situations.node.unit.ts | failed 0, lines 452 | 0 | 09bc147 | `test/logs/measure/13-test-situations.node.unit.ts.txt` |
| test/situations.old.unit.ts | failed 0, lines 42 | 0 | 09bc147 | `test/logs/measure/13-test-situations.old.unit.ts.txt` |
| test/situations.unit.ts | failed 0, lines 262 | 0 | 09bc147 | `test/logs/measure/13-test-situations.unit.ts.txt` |
| test/start.unit.ts | failed 0, lines 0 | 0 | 09bc147 | `test/logs/measure/13-test-start.unit.ts.txt` |
| test/told.unit.ts | failed 0, lines 0 | 0 | 09bc147 | `test/logs/measure/13-test-told.unit.ts.txt` |
| test/wallet-window.unit.ts | failed 0, lines 0 | 0 | 09bc147 | `test/logs/measure/13-test-wallet-window.unit.ts.txt` |

## 14. 알고도 넘긴 것이 없다

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| user-approval | - | 0 | d524c52 | `test/logs/measure/14-user.txt` |
| refutation | - | 0 | d524c52 | `test/logs/measure/14-refute.txt` |
| finder:app | open 1 | 0 | d524c52 | `test/logs/measure/14-app.txt` |
| finder:sdk | open 3 | 0 | d524c52 | `test/logs/measure/14-sdk.txt` |

## 15. 고친 것마다 옆을 봤다

아직 안 쟀어요.

## 16. 두 번 잇달아 봐도 새로 나오는 것이 없다

**아직 안 찼어요.**

| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |
|---|---|---|---|---|
| grid | cellsG1 11424, told 66055, red 0, lost 0, double 0, falseSentence 0, deadEnd 0, notReached 5819, needless 0, cellsG2 4020, cellsG3 13944, cellsG4 6937, cellsG5 7690, cellsG6 3076, cellsG7 5760, cellsG8 3600, cellsG9 5724, cellsG10 3560, cellsG11 320, sets 11, cells 66055, notReachedPct 8.8 | 0 | 0511b6c | `test/logs/measure/16-grid.txt` |
| random | stories 30000, blocking 4, nodeStories 1200 | 0 | 80fa77c | `test/logs/measure/16-random.txt` |
| round:1:review | blocking 1 | 0 | 80de404 | `test/logs/measure/16-1-review.txt` |
