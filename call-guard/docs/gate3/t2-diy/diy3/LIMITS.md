# What this does not handle

- **Not tested in a real browser.** All tests run in Node 22 (real Level provider on disk via
  classic-level, real devnet). In the browser the official provider uses IndexedDB
  (browser-level) and the library uses `navigator.locks` and `crypto.randomUUID`, but no
  browser run was done. The counter example is a CLI; "page reload" was tested as a SIGKILLed
  process plus a new process on the same store.
- **Deploys and maintenance transactions are not journaled.** Only circuit calls go through
  `call()`. A crash during `deployContract` loses the initial private state and the signing key
  if they cannot be regenerated (`ensure()` can regenerate a private state, not a signing key).
- **Scoped (multi-call) transactions** (`withContractScopedTransaction`) and cross-contract
  calls are not supported; one call, one contract, one private state id.
- **A cleared or lost store is not recoverable** unless the user made an export bundle, or the
  state can be regenerated from keys by the app's own `regenerate` function. Nothing is backed
  up automatically; the bundle is only as fresh as the last export, and importing an older bundle
  with `'overwrite'` rolls the state back.
- **Lost tx ids.** Without `txIdsOf` (or if it throws) and a crash/lost answer during
  submission, the outcome cannot be looked up; the entry waits until ttl + grace and is then
  discarded — if the transaction did land, its private state update is lost.
- **Node refusal looks like a lost answer.** If the node definitively rejects a submission, the
  entry still waits (up to ttl + grace, default 1 h + 5 min with `ttlSeconds: 3600`) because a
  refusal and a cut connection cannot be told apart; new calls for that key throw
  `PendingCallError` meanwhile. Lower `ttlSeconds` to shorten it.
- **Relies on the wallet honouring the ttl.** "Never seen after ttl + grace ⇒ cannot land"
  holds only if the transaction was balanced with that ttl (midnight-js passes
  `config.ttlSeconds` to `balanceTx`) and clocks are roughly right.
- **FailFallible** is discarded by default; whether part of the call took effect must be decided
  by the app (`onFailFallible`).
- **Cross-device concurrency.** Two devices using the same contract/private state at the same
  time are not coordinated (locks are per browser profile). Two tabs in a browser without Web
  Locks are only partly protected (an opId check before commit, with a small race window).
- **Reorgs / finality.** A transaction reported by `watchForTxData` is treated as final.
- **Wallet state** (coins, dust) is the wallet's business; after a crash the wallet resyncs.
- **Journal holds the next private state** encrypted with the same password as the store; a
  journal entry is as sensitive as the private state itself.
- **Integration changes beyond the library.** The archived example-counter targets
  midnight-js 4.x; to use 6.x it was ported (testkit-js wallet, new compact-runtime API) and the
  contract got one witness so that `increment` actually changes private state. The DUST
  monitor menu entry was dropped from the CLI.
