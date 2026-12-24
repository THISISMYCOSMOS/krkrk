# Limits (the numbered list)

> 한국어: [LIMITS.md](LIMITS.md) (fuller: it adds every remaining gap of the invariants document) · New here? Start with the [README](../README.en.md)

**The numbers do not change.** "README limit n" in another document is number n here (the list used to be in the README). The Korean list has its own numbers; [the table at the end](#numbers-in-the-korean-list) pairs them. New limits go at the end.

## Key limits

1. **No real user is recorded as having lost state.** All evidence of state loss comes from deliberate interruptions; the real loss rate per call is unknown. **Silence** is recorded on mainnet (midnight-wallet#834: one operator's server, 77 times). None of the 77 transactions landed, so it is not a record of lost state.
2. **call-guard has never been run with the real Lace wallet** (testkit wallet instead), and **only with midnight-js 6.0.x**. Lace itself was looked at separately (2026-12-22, store build 2.5.3, our own devnet, NIGHT transfers, no contract calls): with the node connection cut it gave no answer for about 40 s although the transaction landed (1 run), and its refusal of an expired transaction had the name `Error`, an empty message and no `code` (2/2). Refusal answers are in limit 21.
3. **The ≈21.5 s window** was measured with the testkit wallet, one contract, 5 uninterrupted runs, from hand-off to the wallet to save. A faster wallet may shorten it.
4. **Changes made on another device are not detected**; only this device's journal and store are seen.
5. **Relies on the indexer showing only finalized blocks**, and on a single indexer (replicas at different heights behind a load balancer were not tested).
6. **Power loss / OS crash not tested**; the file journal relies on fsync ordering and a local file system with atomic `link()`/`rename()`.
7. **Private state values are a closed set** (see preconditions); out-of-range values block the call before anything is sent.
8. **Before the hand-over to the wallet nothing ends by itself; the person can cancel (I54).** After it, a call is bounded (I49): it ends once the chain shows it, else after `waitMs`, also when the wallet never answers. The submit that never answers, found by acceptance round 2 (N1; not saved 10/10 on `70ac09b`), was fixed after that round and checked by the fixer on a private devnet with a stand-in wallet, 88 runs (`test/logs/devnet-r5-silent-wallet.txt`); no independent round has confirmed it, and it has not run with real Lace. **Before the hand-over:** when building, proving or the wallet's balancing does not answer, it is said after a minute (`stalled`; `not-sent-yet` in the start path), and after `cancel()` that request is never sent, even if the answer comes later, and the next one can go at once. Without a cancel that `callTx` does not end and the next call on that private state is `PendingCallError`. **What remains:** (a) the proof server finishes its proof and the wallet's window does not close by itself; (b) if the wallet does not let go of the coins it set aside for that transaction, the next request can stop for lack of funds (midnight-wallet#705, the wallet's part); (c) a cancelled call of another, frozen tab keeps its slot until that tab wakes up or is closed; (d) a call run by a tab of an older version or by `open()` cannot be cancelled (`not-cancellable`); (e) **when the journal or the private-state store does not answer**, cancelling cannot be decided either. Not run with real Lace. A store that never answers after the hand-over is not bounded either (the entry stays in the journal).
9. **Old entries written without `scope` are left alone by a scoped guard** (`foreign`, since 0.1.1). Settle them with a guard without `scope` on the account that wrote them (see "Switching to `scope`"). Changing or removing `scope` later is not blocked by code.
10. **Virtual-user tests are a stand-in** for a human study, not one. Of 26 third-party DApps surveyed, 6 actually need a journal (their private state cannot be re-derived; see [docs/WHEN-NOT.md](WHEN-NOT.md), Korean).
11. **The comparisons with hand-written journals are thin, and they do not show that call-guard's code is needed.** On Preview (1–4 runs per cell) the call-guard arm was the 0.0.2 line and the hand journal C was the short 33-line one. On the fake-chain lab grid a strong hand journal tied call-guard in 38 of 39 cells. See ["Comparison with hand-written journals"](EVIDENCE.en.md#comparison-with-hand-written-journals).
12. **Only `npm test`, the pack smoke and T3 (lab grid + local devnet) were re-run on 0.1.1-rc2.** The rc3 candidate (`70ac09b`, not pinned) ran the automated suites and local devnet scenes in the second acceptance round ([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md), Korean); neither rc2 nor rc3 ran on Preview or with real Lace. The repository CI (`ci-call-guard.yml`) runs `npm test`, mutants, two processes, Chromium and the pack smoke. Results in [EVIDENCE.en.md](EVIDENCE.en.md) that name no version are from 0.1.0 and earlier, except the lab grids and T1. The Preview interruption runs used rc1 and rc4.
13. **A process frozen longer than `holdStaleMs`** (default 30 min) while another process uses the same journal folder re-checks its lock right before saving or removing and writes nothing once it lost it. A freeze inside the milliseconds between that check and the write is outside the supported range; the real two-process freeze test is not done yet.
14. **Account switch right before signing.** With `scopeNow`, the account is checked again right before submitting. A switch between that check and the wallet actually signing can still send A's call with B's submitter (A saved once, B pays the fee); that window is the wallet's. Not tested with Lace.
15. **Upgrading without a format number** can store an old-unit candidate (see "Upgrading the app").
16. **Node `worker_threads` are not supported** (see the [G fixes](REFERENCE.en.md#fable-review-g-fixes-39b1e63-ada94e7-version-still-011-rc1)).
17. **vault: an app that calls `get` then `set` separately is not protected from a read-modify-write race.** Use `update()`.
18. **vault: an OS crash or power loss can lose the last write.** Write order between the journal DB (IndexedDB journal) and the Level DB is not guaranteed. V1's 80/80 covers reload, tab close, renderer crash and browser kill, not these two.
19. **vault: writes that bypass the vault are only detected** on the next access (`outsideWrites + 1`, generation +1, `warning`, nothing deleted). They are not serialized with each other, and a change from one out-of-range (`'opaque'`) value to another is not detected (same hash).
20. **vault: `deviceSecret()` keeps the password in IndexedDB in plaintext.** No protection against code or people on the same device. If that DB is lost the store stops as unreadable (nothing overwritten or deleted). It is not in backups.
21. **"Fine to try again" after a wallet refusal holds with the same journal only** (I35 S8). Another device, another tool or a cleared journal cannot ask about the refused request, and it may land late: twice. **With the same journal, what remains is a landing after the 30 s window** (`refusedSettleMs`, counted from the refusal): the next call has gone by then and both land; not silently: `conflict` (`double-landing`) for a person. Measured on a local devnet with 6 s blocks: a transaction showed 13.1 to 19.7 s after it was handed over (25 runs, median 16.7), and once, under load, 22.6 s after the refusal, so the slack is about 7 s, one block. With the window off both landed 2/2; with it on, no landing past 30 s was seen. Raise `refusedSettleMs` for a slower network. Closing it fully would mean waiting TTL + margin (about 12 minutes), which was not chosen. **Cost:** pressing again right after a real refusal waits for the rest of the window (devnet 3/3: about 17.5 s became 44.5 to 46.4 s). **When it happens:** with the real Lace 2.5.3 on a devnet (2026-12-22, without call-guard), a single `submitTransaction` never answered `Rejected` after sending, and its source has no such path. **Submitting the same bytes again** does it: after the extension's worker was stopped (5 runs) or the wallet auto-locked (1 run) following the send, the second submit was `Rejected` 6/6 although every transaction landed. So an app that wraps `submitTx` in its own retry can meet it. How often that happens in real use is unknown.
22. **`open({ phase: 'submitted' })` does not mark an aside refused call as passed** (I35 8 residual). A sent call carried in from another device beside a refused call moved aside gets no `passedRefused`; if both land, the opened call is stored as if alone and the aside one is `conflict` (without the `double-landing` reason) for a person (`test/portable.realvault.ts` "limit"). portable never takes this path: keys with an aside entry are neither exported nor imported (`busy`, and asked again right before `open()`: `race`). Only an app calling `open()` itself meets it.
23. **A `{ code: 'Rejected' }` without `type` is not a refusal** (S8 narrowing): it is ambiguous (`CallNotStoredError`, `pending`) and the private state's next call waits until TTL + margin. Real DApp connector errors carry `type`; an app that knows nothing was sent throws `NotSentError` from `submitTx`.
24. **An app that overwrites a state already saved is not stopped by default (there is no strict mode)** (review scene H13; lost 10/10 in acceptance round 2). If the interrupted call was settled and saved at the next start and the app **then** writes its own new value with `set()`, no entry is open and nothing tells that write from a wanted one. Write a first value with the vault's `create()` (start path: `joinAsNew()`) instead of `set()`: it refuses when a state is stored. Overwriting **before** it is settled is not silent: it stays `conflict`, and `resolve(key, 'store', seen)` brings the landed state back (`test/vault.h13.ts`).
25. **A vault store password typed with composed or decomposed letters (Unicode NFC / NFD) is two different passwords.** Call `.normalize('NFC')` on the password in the app. A mismatch stops as unreadable; nothing is deleted. The journal and backup files (portable) are tried in both forms.
26. **Two things do not work from the installed package.** `lab --runner tab` and `all`, `lab --bench` and `lab --mutants` need the repository's source and test files and stop with a one-line error (exit 4). The browser's `browserBundle()` has no public entry point: copy `support/browser.ts` from the repository, or use `npx call-guard doctor --bundle` in Node.
27. **What the fixes for a silent wallet and for sending twice leave (R5, R7).** (a) After a locked wallet, or a person, refused, that request goes on **only when the same request is pressed again**; if nobody does, it is dropped after TTL + margin (about 12 minutes with a 10-minute TTL). Another request goes 30 s after the refusal (with the risk of 21: when the refused one lands even later, both do, told as `double-landing`). With an old entry that cannot be compared, other requests wait until TTL + margin too. **A refusal given while no page was open was heard by nobody:** the next start hands the same bytes over once more, and the wallet may ask again. `./ui` and flow offer no button that sends it on, so there it waits until TTL + margin (R10). (b) **The same request is recognised (I50) only on this device, in this journal, with the same arguments, by a guard with `holdUntold` (the start path).** On another device, after storage was cleared, with an argument made anew at every press (a random number, the time), or in an app not on the start path, both can land. A request that differs only in the private state or a witness looks the same and is stopped once. If the process dies in the few ms while the result is handed back, nothing is left to tell and the next press goes. Someone who wants exactly the same thing once more has to press once more when nobody had heard the earlier result. (c) A tab still running older code knows only the old lock: pressed while a new tab's call waits, it settles that call as an earlier one: saved, but not reported in `earlier` and without the I50 marker. Have open tabs reload after an upgrade. (d) `no-wallet-answer` can also mean the wallet is still asking the person: if they approve later, the transaction goes out (the journal still guards it).
28. **What protecting deployments (`cg.deploy`, I60 to I65) leaves.** (a) Only `cg.deploy` of the start path is covered; a direct `deployContract` that is cut off is as with the plain SDK. (b) A deployment made on another device, or before storage was cleared, is not known; pressed again there, there can be two contracts. (c) So can a refused one that lands more than 30 s later (both addresses are told). (d) One the wallet took once and refused later blocks new deployments until its time + 2 minutes. (e) When proving or fee balancing does not answer the person can cancel (I54), but a fee coin the wallet booked cannot be freed by call-guard. (f) When two kinds of contracts are given the same `privateStateId` (or `kind`), they stop each other and get each other's address. (g) Versions before this one do not read deployments carried in a backup file (`deployments`) and **say nothing about it**. (h) When the page dies in the very moment the result is handed back (a few ms), the next press is not stopped (as in I50). (i) In real Chromium it ran only with a fake chain and wallet (`test/deploy.browser.ts`), and not with Lace.
- **What is left for calls without private state (I56).** (a) The same request is recognised only on this device, in this journal, with the same arguments; an argument made anew at every press (a random number, the time) makes it another request. (b) A backup file does not hold the record of these requests, so the same request pressed on another device goes again (the sentence shown with the file says so). (c) Not blocking each other goes as far as call-guard: when the wallet has too few coins to spend, balancing one of two requests pressed side by side can fail, and that one was not sent. (d) The mark of a request that landed unheard has no time limit: the same request pressed much later is still stopped once and told. (e) While the journal holds even one entry that cannot be read, such calls are not sent (`JournalUnreadableError`). (f) With a `JournalStore` of your own that has no `tag()`, or arguments that cannot be compared, there is one slot per circuit, so requests of that circuit go one at a time. (g) A transaction that landed in part (`FailFallible`) is not decided by itself; only that request waits for a person.

## When not to use it

- Private state can be re-derived from a master secret plus public values (derive it instead; that is better than this package).
- All state is on chain and the same request landing twice does no harm. When it would, or a silent wallet is a worry, use call-guard without `privateStateId` (I56, limits above).

Details and a quick decision checklist: [docs/WHEN-NOT.md](WHEN-NOT.md) (Korean).

## Numbers in the Korean list

| Here | [LIMITS.md](LIMITS.md) |
|---|---|
| 1 | 1 |
| 2 | 2, 3 |
| 3 | 4 |
| 4 | 5 |
| 5 | 6, 11 |
| 6 | 7 |
| 7 | 10 |
| 8 | 12 |
| 9 | 14 |
| 10 | 8, 9 |
| 11 | – |
| 12 | 3 |
| 13 | 16 |
| 14 | 17 |
| 15 | 18 |
| 16 | 19 |
| 17 | 20 |
| 18 | 21 |
| 19 | 22 |
| 20 | 23 |
| 21 | 24 |
| 22 | 25 |
| 23 | 26 |
| 24 | 27 |
| 25 | 28 |
| 26 | 29 |
| 27 | 30 |
| 28 | 31 |
| – | 13, 15 |

Numbers 13 (hashing cost grows with the state) and 15 (no length limit on `detail`) are only in the Korean list; 11 here is only in this one.
