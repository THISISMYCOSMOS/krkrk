# What this does not handle

1. **One writer per private state.** Two devices/tabs/profiles that both keep calling
   on the same contract + privateStateId with their own copies will diverge. The lock
   is per JS realm, plus `navigator.locks` (same browser profile, same origin) when the
   browser has it. A device move is export → import → stop using the old one. A pending
   call settled on both devices is fine (same answer from the chain). Two devices
   calling independently is not detected. `StateConflictError` only fires when the
   stored state changed under a pending entry on the *same* store.
2. **Blocking until the TTL.** If the send's outcome is unknown (network cut during
   submit, node rejection reported as a generic error, indexer down), new calls are
   refused with `PendingCallError` until the chain shows the tx or the deadline
   (`ttlSeconds` + 60 s) passes. With midnight-js's default TTL of 1 h that is up to an
   hour. The counter app sets 600 s. A node rejection is not classified. It is treated
   as "maybe sent", so it costs the full wait. `abandonPending()` skips the wait and is unsafe.
3. **TTL assumption.** The deadline rule relies on the ledger refusing a tx whose
   intent TTL passed, and on `providers.config.ttlSeconds` being the TTL the wallet
   used at `balanceTx`. A wallet that ignores the TTL argument breaks the "expired"
   decision. A clock that is badly off does too.
4. **Partial success.** `FailFallible`/partial results keep the old private state, the
   same rule as the official `submitCallTx`. The circuit's computed state is returned on
   `CallFailedError.computedPrivateState`. Choosing to apply it is up to the app.
5. **Scoped/multi-call transactions, deploys and maintenance txs** are not wrapped. Only
   single `call(circuit, ...args)` calls are. Deploy keeps the official behaviour.
   A crash during deploy can lose the initial private state and the signing key.
6. **Signing keys** are not part of `exportBackup` (`exportPrivateStates` does not
   include them). Move them separately with the official `exportSigningKeys` if the app
   needs contract maintenance on the new device.
7. **Regeneration from keys** is only a hook (`regenerate`). The library cannot derive
   an app's private state. It also does not look up past transactions to rebuild state.
   Without a backup and without `regenerate`, a new device starts with no state.
8. **Storage loss.** If the browser evicts IndexedDB, or the user clears site data or
   loses the Level password, the state and journal are gone with it. Backups are the
   only cover. Nothing is written outside the official provider.
9. **Browser not exercised here.** The code uses no Node APIs, only `globalThis.crypto`
   and optional `navigator.locks`. It was tested in Node (unit tests plus real process
   kills against a local devnet), not in a real browser with IndexedDB and a Lace
   wallet. A Lace (dapp-connector) `submitTx` that returns before the node accepts is
   still covered, because the journal is written before the call.
10. **Chain reorgs** after a tx is reported final are not handled. The indexer's
    finality is trusted.
11. **Journal key** `<privateStateId>.__journal` sits in the same store. An app must not
    use that id for its own state, and must not `clear()` the contract's states while a
    call is pending.
