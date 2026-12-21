# midnight-private-state-guard

Keeps a browser DApp's **private state** correct across page reload, a cut connection, a crash right after submit, and a move to another device/profile. Built only on midnight-js 6.0.0 pieces: the official `levelPrivateStateProvider`, `exportPrivateStates`/`importPrivateStates`, `watchForTxData`, the `identifiers()` of the submitted tx. ~335 lines, no other dependency.

## Why it is needed (midnight-js 6.0.0 behaviour)
`callTx` stores `nextPrivateState` only **after** the tx is final (`SucceedEntirely`). A crash/reload/lost connection between "tx sent" and that `set` leaves the chain advanced and the private state old; the next call then runs against stale state. `TxFailedError.privateState` is carried but "nothing stores it".

## How it works
A write-ahead **journal entry** (one per private state id) is stored *inside the same encrypted provider* (`psg/entry/<id>`, `psg/head/<id>`), so it is encrypted and travels with `exportPrivateStates`.
1. call starts → entry `started`; witnesses (wrapped by `guard.witnesses`) record the state they return;
2. the wrapped `midnightProvider.submitTx` writes entry `submitting` + pending state + `txId` (from `identify`) **before** the network sees the tx, then `submitted`;
3. success → head=seq, entry removed. Any failure or a later page load → `settle`: look the txId up with `watchForTxData`: `SucceedEntirely` → store pending state (idempotent, seq-ordered); `FailEntirely` → drop; `FailFallible` → per `onFailFallible` (default drop); not found → pending until `submittedAt+ttl+grace`, then dropped (the tx can no longer land).
Calls on one id are serialised (`navigator.locks` if present, else in-process) and **refused** (`PendingTransactionError`) while an outcome is unknown — no call ever runs on stale state.

## API
```ts
const guard = new PrivateStateGuard({
  privateStateProvider, publicDataProvider, contractAddress,
  ttlSeconds,                       // same as providers.config.ttlSeconds (default 3600)
  identify: (tx) => Transaction.deserialize('signature','proof','binding', tx.serialize()).identifiers()[0],
  probe, onFailFallible, derive, withLock, graceSeconds, lookupMs,   // all optional
});
guard.witnesses(witnesses)          // wrap before CompiledContract.withWitnesses (so pending state is captured)
guard.providers(providers)          // submit is journaled, reads refused while pending
guard.wrapContract(found, psId, { retries, backoffMs, retryOn })   // EVERY callTx.<circuit> goes through guard.call
guard.call(psId, circuit, fn, opts) // lower level
await guard.recover([psId])         // at page start / join: settle leftovers
guard.pending(psId)                 // the journal entry, for UI
guard.resolveManually(psId, 'applied'|'discarded')   // only when no txId and no probe verdict
guard.exportAll(password?) / guard.importAll(data, ids, { password, overwrite })
```
Errors: `PendingTransactionError { needsDecision, retryAfter }`, `CallFailedError { outcome: 'applied'|'discarded'|'pending', cause }` (`applied` = the call threw but the tx is on chain and the state was advanced — tell the user it went through).
`retries` re-runs a call only when the outcome was `discarded` (state provably unchanged).
`derive(id)` regenerates a missing state from keys (new profile with no backup).

## Guarantees (and their conditions)
- A tx whose id is journaled (needs `identify`) is never lost or applied twice: on any restart the state ends = "chain says success ⇒ next state stored exactly once; otherwise unchanged".
- No circuit call runs on a state older than a settled outcome (blocked instead).
- Export/import carries states **and** pending journal; `skip` is the default so import never overwrites newer local state.
- Retry never repeats a call that may have landed.
Everything else: see LIMITS.md.

## Tests
`npm test` (Node 22, type stripping). Uses the real Level provider on disk, the real compiled private-counter contract (testkit-js fixture) executed by compact-runtime, a fake chain/wallet, and the real devnet indexer for one test. `npm run typecheck`.
Integration: `../midnight-examples/examples/hello-world/ui` (see `git diff` there).
