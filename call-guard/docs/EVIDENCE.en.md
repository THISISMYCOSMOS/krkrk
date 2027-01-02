# Evidence: what was measured and what came out

> 한국어: [EVIDENCE.md](EVIDENCE.md) · New here? Start with the [README](../README.en.md)

Results against us are written down as they are. "Limit n" is the number in [LIMITS.en.md](LIMITS.en.md). Paths in code font (`test/`, `docs/gate3/`, `lab/`) are in the repository, not in the package. The detailed tables of earlier versions are in that version's [CHANGES](CHANGES.md) (Korean) and `test/logs/`.

## The last measured version (0.2.1)

**The place of the final results:** [docs/status/RESULTS.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/status/RESULTS.md) (Korean). `node test/measure/results.ts` copies there what the completion criteria measured after the version was frozen, from the records. It is not edited by hand. A line that says "아직 안 쟀어요" (not measured yet) is something we do not know yet.

Measured on the frozen 0.2.1 (commit e3c41cb). The code now (0.2.2) fixes defects found after that and was not measured again. The score for every criterion: [SCORE-0.2.1](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/status/SCORE-0.2.1.md) (Korean).

| What | Result | Log |
|---|---|---|
| Added to four real apps and cut on purpose, local devnet | 0.2.1: **0** of 240 runs wrong. The apps as they were: 36 of 60 wrong (26 lost, 30 landed twice). The bar of 0 is met. With 0.2.0, 1 of 240 landed twice and the bar was not met; that was fixed and the same plan was run again, so this is weaker evidence than a first measurement | `docs/gate3/E1-RESULT.md` |
| Real Lace 2.5.3, eight scenes that cut and reopen, local devnet | 40 rounds: lost, landed twice, stopped without a word, refused wrongly: all 0 | `test/logs/measure/06-lace.txt` |
| Real Lace, presses in two tabs at once | **Not met.** One side gets no answer and waits about 12 minutes. Lost and landed twice: 0 (limit 39) | `test/logs/measure/05-feature-wallet-window.txt` |
| What the first backup adds (Chromium, without the proof) | Median 327 ms, 95% 450 ms (a store that takes 150 ms). With the CPU four times slower: 627 ms and 825 ms | `test/logs/measure/02-added-time.txt`, `test/logs/measure/02-slow-cpu.txt` |
| The 66,055 cells of the situation table, fake chain | 9 red (limits 43, 45). Lost 0, landed twice without a word 0. **Not met** | `docs/status/records/16.json` |
| 30,000 random stories and 1,200 on Node, fake chain (0.2.0) | 4 red: 1 real defect (limit 37), 1 known limit, 2 mistakes of the test. **Not met** | `test/logs/measure/16-random.txt` |

What follows came from development builds of 0.2.0 before the freeze.

| What | Result | Log |
|---|---|---|
| Real Lace 2.5.3, local devnet | 10 calls, all saved, chain = device. From the hand-over to the wallet until saved: median 19.0 s; from Lace's answer until saved: 1.1 s | `test/logs/lace-last-2026-12-28.txt` |
| The window closes after the approval, while Lace makes its proof | 9 calls, all landed and were saved. After the approval the refuse button did nothing | `test/logs/lace-last-2026-12-28.txt` |
| Power cut, Node (a disk that is imitated) | Cut 40 times in each of two runs, during and right after requests: 0 wrong. The control without fsync, cut 8 times in each run, was wrong 3 times and once | `test/logs/powercut-node.txt` |
| Power cut, Chromium (a disk that is imitated) | With copies all 10 were kept, without them all 10 were back at an older state | `test/logs/powercut.txt` |
| Firefox 162, WebKitGTK 2.52.6 | 16 scenes passed on Firefox, 14 on WebKitGTK. This is not Safari | `test/logs/firefox-journal.txt`, `test/logs/webkit-journal.txt` |
| Two transactions with the same DUST (local devnet) | The node took both, and in all 3 rounds only one got into a block | `test/logs/same-dust-devnet.txt` |
| What the backup adds (Chromium, without the proof) | The app's store 84 ms, a file 97 ms (median). With the CPU four times slower: 338 ms and 434 ms | `test/logs/backup-first-browser-time.txt` |

## Evidence of the start path

**The aim is "the same protection as a well-written hand-made implementation, without writing it". We cannot say it yet.** The test that measures it is T3, and every version up to 0.2.1 **failed** it. We do not claim "better than a hand-written implementation".

| Version | Result | Log |
|---|---|---|
| 0.1.1-rc2 | 0 cells better than the control (3 were needed). **Failed** | `docs/gate3/T3-RESULT.md` |
| 0.1.1-rc3, fake chain | Three cells failed. **Failed** | `docs/gate3/T3-RESULT-R2-LAB.md` |
| 0.1.1-rc4 and rc5, fake chain | One cell: it asks for a person on a new device without a backup. **Failed** | `docs/gate3/T3-RESULT-R3-LAB.md`, `docs/gate3/T3-RESULT-R4-LAB.md` |
| 0.1.1-rc5, local devnet | Lost or sent twice: 0 on both sides. In two cells the next call came more than 6 seconds later. **Failed** | `docs/gate3/T3-RESULT-R2.md` |
| 0.2.0, fake chain and local devnet | Four lines met, the time line too. The one cell is still there: it asks for a person on a new device without a backup. Lost or sent twice on the devnet: 0 of 105 on both sides. **The original line is not met** | `docs/gate3/T3-RESULT-0.2.0.md` |
| **0.2.1**, fake chain and local devnet | Three lines met. The same one cell, and one cell where the next request came more than 6 s later. Lost or sent twice on the devnet: 0 of 105 on both sides. **Not met** | `docs/gate3/T3-RESULT-0.2.1.md` |

Why those were slow, and the times after the fix: [INVARIANTS](INVARIANTS.md) I160 and I170 (Korean).

## Results of earlier versions

These are not numbers of this version. The same things measured on this version go to the place named above.

| What (version) | Result | Log |
|---|---|---|
| Does the problem happen when calls are cut on purpose? (without call-guard) | Four public apps, cut on purpose on a local devnet. As they are 126/240 went wrong, with a progress display 124/240 (state lost, or landed twice) | `docs/gate3/SEALS.md` |
| Public test network Preview (before 0.1.0) | The plain SDK lost all 12 cut calls, call-guard recovered all 13 | `test/logs/preview-RESULT.md` |
| Public test network Preview (0.1.0-rc4) | 12 cut runs: 10 saved, 2 dropped (never landed), 0 wrong saves | `test/logs/v010/RESULT-rc4.md` |
| Pressed on two devices at once, `once()` (0.1.1) | With it one of the two landed (all 3 rounds with private state, all 3 rounds without), without it both in all 3 rounds. One shared test wallet, run by its maker | `test/logs/devnet-once.txt` |
| A deployment cut off (0.1.1) | midnight-js as it is: in all 3 rounds the contract's signing key is not on the device. `cg.deploy`: all 28 rounds as expected | `test/logs/deploy-cut-devnet.txt`, `test/logs/deploy-guard-devnet.txt` |

These are rates of deliberate cuts, not how often it happens to real users. No real user is recorded as having lost state.

## Comparison with hand-written journals

The comparisons were made with earlier versions only, and they do not show that "you cannot do this without call-guard".

- **Preview (an early version, 0.0.2, at most four runs per cell):** two hand-written journals that recorded the transaction id **after** submitting lost all 12 calls that were cut after the hand-over; call-guard recovered all 7 (`test/logs/3arm-RESULT.md`). A short journal that recorded it before submitting recovered all of its calls in the same cells too. What decided was when it is recorded.
- **Against us:** eight apps by AI developers who got only a plain task lost no state at all, and two of them landed something twice, once each (the raw data is outside the repository; the totals are in `docs/gate3/CRITERIA-V5-PROPOSAL.md`). None used midnight-js's private state store, so this says nothing about apps that do.

### Three grid numbers

Three grids compare call-guard with a strong hand-written journal C that knows the rules (`lab/subjects/journal-c.ts`). Their scenes and ways of counting differ, so the numbers do. All are on the fake chain, 0.1.x.

| Grid | C and call-guard | Log |
|---|---|---|
| Grid 1 | The same in 38 of 39 cells | `test/logs/lab-grid-summary.txt` |
| Grid 3 (counts the next call and a person's help too) | Different in 23 of 64 cells. In 8 cells of them C is fine and call-guard waits for a person | `test/logs/lab-grid3-summary.txt` |
| bench/1 | The same in all 146 cells | `test/logs/gate3-bench-fake-summary.txt` |

The scenes and pass sentences were written from call-guard's own specification: passing them is conformance, not an advantage.

## What we don't claim

- That it protects better than a hand-written implementation. T3 found no better cell. That it protects as well has failed on every version measured so far, too.
- That you lose state without call-guard. We say only what was measured: when the transaction id is recorded after submitting, or not at all.
- That more code is more value. A much shorter strong C was the same in nearly every cell.
- That the answer "unknown" is a gain. It leans to the safe side, and it costs a person one step.
- That the list of rules is complete. There is no proof. Defects found late are all in the repository's `docs/LATE-DEFECTS.md` (Korean).

## Running it again

- All at once: `npm test`. Per completion criterion: `node test/measure/all.ts` (`docs/status/MEASURE.md` in the repository, Korean); where it stands: `npm run done`.
- A local devnet: `docker compose -f test/devnet/devnet.yml up -d`. The voting DApp is fetched and compiled by `COMPACTC=... test/fetch-voting.sh` (it has no license, so it is not in the repository).
- A real Lace with its own devnet: `node test/measure/lace.ts up`, scenes in `test/lace/real/README.md`.
- Browsers (fake chain): `npm run test:browser`, `npm run test:start-browser`. Two processes: `npm run test:twoproc`. Mutants: `npm run test:mutants`.
