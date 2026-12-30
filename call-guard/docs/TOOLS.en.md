# Other tools: vault, portable, flow, support, audit, lab, ui, doctor

> 한국어: [TOOLS.md](TOOLS.md) (fuller) · New here? Start with the [README](../README.en.md)

An app that only uses the start path does not need this page. "Limit n" is the number in [LIMITS.en.md](LIMITS.en.md).

## Other surfaces

Tools built in the same repository next to the package. Since wave 5 (`dfe54ef`) they ship inside the package: entry points `./flow`, `./ui`, `./support/schema`, `./vault`, `./portable`, and one command, `npx call-guard audit|lab|doctor [--bundle]`. The `.` entry point does not load any of them (checked by the pack smoke). The package is not published to npm yet (`private: true`).

**Install:** `./vault` and `./portable` need the optional peer dependency `@midnightntwrk/midnight-js-level-private-state-provider@^6`; an app that uses them installs it (`npm i @midnightntwrk/midnight-js-level-private-state-provider@^6`; the Node example below also uses `level`: `npm i level`). `memory-level` 3.x is a runtime dependency and comes with the package (vault's staging store).

### flow: error classes and safe retry

- A small layer on top of call-guard (`flow/`, Korean [flow/README.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/flow/README.md)): sorts errors and outcomes into retry / wait / a person decides / done; every resend goes through `guard.callTx`.
- It resends only when call-guard says "not sent" (`wasNotSent`) or the chain proved `dropped`. Intents store a hash of the private state, never the state (the same kind of value as the journal's `prevHash`).
- **Wire the guard's `onEvent` to `flow.onEvent`** (`createCallGuard(providers, { …, onEvent: (e) => flow.onEvent(e) })`): flow records its own entry id from the events, so after a cut it recognizes its own send. Without it the safe side is the same but more cases go to a person. A wallet refusal (S8) is not "not sent" evidence: flow records the refused entry id in the intent and hands it to a person; a refused call that landed (`RefusedCallLandedError`) ends the intent only when that id is the intent's own.
- Grid on the fake chain (`test/logs/flow-F1F2.txt`): 9 cut points × 10 runs, flow 90/90 chain = device, double-apply 0; a plain backoff retry double-applied in 60 cells over 6 points.
- **Honest status:** the double-apply protection comes mainly from `guard.callTx`'s slot settle (B1): with flow fed a false "not sent" it stayed at 0 as long as it went through the guard, and 20 cells double-applied when the guard was bypassed. Not run on devnet or with Lace.

### support: `doctor --bundle`

- Builds a diagnostic bundle for support requests: Node `CALL_GUARD_PASSWORD=... node support/cli.ts --journal <dir> [--indexer <url>] [--out file.json]`, browser `browserBundle()` in the repository's `support/browser.ts` (not a public entry point of the package, limit 26); both share the schema `call-guard-support/1` (`support/schema.json`).
- Opens the journal read-only and includes only `EntryInfo` (no new private state); the password only as a length class. When the journal could not be read, `entriesNotRead` says why; an empty `entries` does not mean that nothing is there then. Of the indexer address it leaves out a login (`user:password@`) and what follows `?`. A key inside the path of the address cannot be recognised: look before you send the file.
- `test/logs/support-unit.txt`: 24 checks, both producers validate, plaintext scan 0 over 4 markers.
- Also runs as `npx call-guard doctor --bundle --journal <dir>` (see "One command" below).
- **Honest status:** the Lace test page's export uses the new shape but was not run in a real browser.

### audit: places to check in a DApp's source

- `node audit/cli.ts <folder> [--json] [--include-tests] [--notes]` reads source files only and reports, as file:line, the patterns found by hand in DAPP-SCAN (12 repositories). Rules, false positives and misses: Korean [audit/RULES.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/audit/RULES.md).
- Results are places to check, not vulnerabilities: line-level patterns without context. No network calls.
- **Honest status:** on 3 apps outside DAPP-SCAN (midnight-examples), precision was 13.6% untuned and 31.3% (15/48) after tuning, and the tuned number is in-sample (optimistic); on a held-out example (voting) it reported 5 places, 0 true (`test/logs/audit-outside-midnight-examples.txt`). Also runs as `npx call-guard audit <folder>`.

### vault: a thin layer over the official Level store

- `createVault({ name, accountId, password, networkId, indexerUri, signingKeyDelegate })` from `@proof-kit/call-guard/vault` returns a `PrivateStateProvider` wrapping the official `levelPrivateStateProvider` (6.0.0). Encryption, account separation and password change are **Level's own**; no new crypto. Without the vault, a bare Level store with the same name, account and password reads every app state.
- What it adds: a meta mark per write so an interrupted write is settled on the next access; `update(addr, id, fn)` (read-modify-write under Web Locks, two tabs writing at once lose nothing); the salt race closed on first open; a generation and lineage per key (for backup verdicts); a network anchor; `environment()`.
- **A store of another network is not attached.** The store records the network id, the genesis (block 0) and block 1; if they differ, `open()`, `create()` and every write throw `VaultNetworkError` (`storedNetwork`, `currentNetwork`). Nothing is deleted, plain `get()` still reads, and the store opens as before back on its own network. A devnet re-created with the same network id and genesis is told apart by block 1. Older stores without these fields still open and are filled in the next time the network is read. To set the old network's state aside and start on the new one: `archive()`, then `rebaseNetwork()`.
- Tie it to the guard with `privateStateProvider: vault` and `scope: vault.scope`. Usage and all limits (Korean): [vault/README.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/vault/README.md).
- Tests (real Chromium 1243, `test/logs/vault-*.txt`): V1 reload / tab close / renderer crash / browser kill × 20 = **80/80** with state and signing key equal. V2 two tabs × 50 `update()` → **3/3 rounds** with 100 applied and generation +100 (the unwrapped control lost writes in all 3 rounds: 7, 18 and 14, `test/logs/vault-browser-v2.txt`). Salt race, state and signing keys: **0/10** each (control 10/10). V3 plaintext markers in all profile files: **0** (control found them). V4 the core browser trials on top of the vault: 8/8, all **14/14**. Network change Q4 20/20, mutant "network check removed" red in 20/20 (`test/logs/vault-q4.txt`).
- **Honest status:** fake chain + real Chromium. On a real devnet it ran only inside the start path from Node (acceptance round 2); not in a browser with devnet, and not with Lace; adoption in a third-party app (V5, bboard) is not done. The three signing-key members (`signingKeyMeta` etc.) were added in VAULT3 (`ac0ff11`); export and import of a backup with signing keys was tested only on the real vault under Node + memory-level (`test/logs/portable-realvault.txt`).

### portable: backup export and import

- From `@proof-kit/call-guard/portable`: `exportBackup({ password, vault: fromVault(vault), journal, networkId, indexerUri })` makes a `.cgbackup` file (text); `inspectBackup(file, ctx)` gives a verdict per key; `importBackup(file, ctx, choices?)` also writes. Inside is the official `PrivateStateExport`, outside the `call-guard/seal` envelope: no new crypto. Pending calls' journal entries travel too, and the importing device settles them from the chain.
- **A Node app takes the start path: [START-NODE.en.md](START-NODE.en.md).** It does backups, going on on a new machine, a restore that was cut off, and several processes. What follows is only for tools that call these functions themselves.
- Calling them yourself, give the vault `locks: fileLocks(folder)`, `levelFactory: (name) => fileLevel(folder, locks)` and `copies: fileCopies(folder, password)` (a folder each, all three from `@proof-kit/call-guard/start/node`). Hand `vault.forApp()`, not `vault`, to the app's own code, and give `findDeployedContract` no `initialPrivateState`: it writes over a stored state. `memoryLocks()` sees only its own process: with two processes one can write over the state of the other. Give `importBackup` a `beforeWrite` that keeps a copy of the file first, and after a cut do not join before the same file has finished the job.
- **An empty file, or one that holds only part, is not made.** With nothing to put in, or a key left out because its call is under way, it throws `BackupIncompleteError` (`code: 'CALL_GUARD_BACKUP_INCOMPLETE'`, `skipped`). To make it all the same, tell the person what is missing and give `partial: true`. `makeBackup()` of the start path says it in its sentence.
- The reasons in `skipped`: `busy` (a request is being checked; `reconcile()`, then again), `no-scope` (a request of a guard made without `scope` is open; `reconcile()` once with the guard as it was, then again), `unreadable` (it cannot be decrypted; waiting does not help), `outside-range` (a value that cannot be carried). A value that cannot be decrypted is left out alone; `partial: true` saves the rest.
- **An app already in use without `scope`** follows [Switching to `scope`](REFERENCE.en.md#switching-to-scope-account-migration) before it changes to `scope: vault.scope`. Changed with a request still open, that request is `foreign` and holds up calls and backups of the same state.
- When the contracts of the app are fixed, give `importBackup` `contracts: [address, ...]` too: rows of another contract are not written.
- What a restore wrote is the rows with `changed: true`, nothing else. `applied: 'all'` means "all that was to be written was", so it is `'all'` too when there was nothing to write.
- **On a device without the state, restore first and join after that.** The official `findDeployedContract` makes and stores a new maintenance key when there is none. It stays even when the request fails, and a later restore finds the key parted (`diverged`) and leaves it. Asking `vault.open(address, id)` first prevents this (the start path's `join()` does). Only when a person chose "join as new", call `await vault.create(address, id, firstState)` and then join.
- If it has happened already, restore again with the `seen` of that row: `importBackup(text, the same as before, { [r.key]: { take: 'backup', seen: r.seen } })`.
- 10 verdicts per key (`unreadable`, `foreign`, `busy`, `same`, `fresh`, `newer`, `older`, `diverged`, `unknown`, `carried`). An older backup, a diverged state or `unknown` is never written over; only a person's choice carrying the value they saw (`seen`) writes. The only write is compare-and-write, so a key changed in between is left as `race`.
- Format: [docs/BACKUP-FORMAT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/BACKUP-FORMAT.md) (Korean). Rules: `docs/product/CONTRACTS.md` sections 2–3.
- **Wallet refusals (S8) and moving (I151):** a refused call, one moved aside (`<slot>.r.<id>`) and one that went past refused calls are all carried with their marks, so a backup can be made right after a refusal and the new device watches for a double landing just the same. If they cannot all be carried, the key is left out as `busy`. An import onto a device with an aside entry the file does not know is `busy` until it settled (BACKUP-FORMAT section 5).
- Tests (`test/logs/portable-*.txt`): P1 verdict table **28/28** (`test/logs/portable-P1-verdicts.txt`; each row: nothing changed, or exactly this key). P3 overwriting with an older backup: **20/20** refused, state hash unchanged. P4 cuts during import: **87** in-process cut points over 7 imports and **15/15** real SIGKILLs, state lost **0**. P5 markers in the backup file, events and errors: **0**, no temp files on disk. P6 named mutants **5/5**, extra probes **48/48** caught (`test/logs/portable-P6-mutants.txt`). On the real vault **17/17** (four S8 cases included), signing keys included (`test/logs/portable-realvault.txt`).
- **Honest status:** Node + memory-level only (no browser import, no real network). A profile copied so the same vault id lives in two places can get `newer` / `older` wrong. No device-move mode.

### lab: the loss tester

- `npx call-guard lab` (in the repository `node lab/cli.ts lab`) runs a subject (a DApp implementation) through 25 scenes (1–26, 22 is an alias; [lab/README.md](../lab/README.md)) and shows as a grid whether the device loses a call that landed on chain. Output: `report.json`, `report.html`, `runs.jsonl`. `--runner kill` uses a child-process SIGKILL, `--runner tab` a Chromium tab close, `all` runs the three. **From the installed package only `fake` and `kill` run** (limit 26). `--subject-module yourfile` plugs in your own subject. Details (Korean): [lab/README.md](../lab/README.md).
- **Honest status:** fake chain only (no devnet or testkit runner yet). The `@tab` runner runs only the two built-in subjects.
- There are three grids and their numbers differ (because the grids differ). Each one, with its log and what it measured, is under ["Three grid numbers"](EVIDENCE.en.md#three-grid-numbers). Pass counts such as 390/390 are a conformance test against our own spec, not a comparative advantage.

### ui: what to show on screen

- `@proof-kit/call-guard/ui` holds the functions that decide the text and the buttons (`stepCall`, `callView`, `importView`, `deviceView`). It needs no screen library. The React example is in the repository's `ui/react/`, not in the package.
- Every screen has one sentence and at most one recommended button. The sentence says what happened, whether it went through and what to do now. The recommended button loses nothing.
- A choice that can lose a value (`resolve`, `discard`, replacing with the backup's value) is for the app's operator only (`operatorOnly: true`). The React example keeps it behind "Details", says what is lost, and takes two presses.
- On import, when the device's value is newer or the two have parted, the device's value stays without a question.
- **Honest status:** seen only on the demo page over the fake chain, in real Chromium. It has not been shown to ordinary users.

### One command: `npx call-guard`

```sh
CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer <url>]                    # reads the journal only, one line per entry
CALL_GUARD_PASSWORD=... npx call-guard doctor --bundle --journal <dir> [--indexer <url>] [--out f.json]  # support bundle
npx call-guard audit <folder> [--json] [--include-tests] [--notes]                                   # reads source only
npx call-guard lab [--runner fake|kill] [--runs N] [--out DIR]                                       # loss tester
```

`audit` and `lab` are loaded only when asked for, so `doctor` never reads their code. The pack smoke (`node test/pack/smoke.mjs`) runs the four commands and the 10 entry points (`./start` and `./start/node` included) from the installed package.
