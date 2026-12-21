# durable-private-state

Crash-safe private state for **midnight-js 6.x** contract calls (browser or Node). A call's new private state is
journaled before the tx is proven, the tx ids are journaled before the node is asked to take the tx, and whatever was
interrupted (page reload, cut connection, crash right after submit) is settled from the chain on the next start.

Built only from official pieces: `levelPrivateStateProvider` (+ its `exportPrivateStates`/`importPrivateStates`),
`createUnprovenCallTx` / `submitTxAsync` / `TxFailedError` from `@midnightntwrk/midnight-js-contracts` 6.0.0,
`publicDataProvider.watchForTxData`, and a journal written into the same encrypted store. 395 lines, no runtime
imports of midnight-js (you pass in your copy, so a second copy can never be loaded).

## Why it is needed (what 6.0.0 does by itself)
- `callTx` writes the new private state only **after** the tx finalized with `SucceedEntirely`. Reload or crash anywhere
  before that and the chain moved on while the stored state did not.
- `TxFailedError.privateState` carries the state but "nothing stores it".
- `findDeployedContract({ initialPrivateState })` **overwrites** the stored state on every attach. An app that passes a
  constant there (the official example-counter did) resets its private state on every restart. Observed on the devnet.

## API
```ts
import { createDurableCalls, attachPrivateState, webLocks } from 'durable-private-state';
import { engine } from 'durable-private-state/engine'; // or build it from YOUR midnight-js-contracts copy

const durable = createDurableCalls<MyPS>({
  providers, compiledContract, contractAddress, privateStateId,
  engine,                                   // { createCallTxOptions, createUnprovenCallTx, submitTxAsync, TxFailedError }
  txIdentifiers: (bytes) => [...Transaction.deserialize('signature', 'proof', 'binding', bytes).identifiers()],
  lock: webLocks,                           // optional; default = in-process mutex
  regenerate: () => deriveFromKeys(),       // optional; used only when the store has no state
  onFailFallible: 'park',                   // 'park' (default) | 'discard' | 'commit'
  retries: 2, confirmTimeoutMs: 120_000, probeMs: 5_000, expiryMarginMs: 300_000,
});

await durable.recover();                    // call on start-up: settles an interrupted call
await durable.callTx.increment(...args);    // drop-in for contract.callTx (Proxy); same result shape
durable.call('increment', ...args);
durable.status();                           // { seq, pending, parked, last }
durable.getState();                         // current private state (regenerated if empty)
durable.forceResolve(id, 'commit'|'discard')// user verdict for a call stuck in doubt
durable.adoptParked(id);                    // apply a FailFallible state after you checked the chain
durable.exportBundle({ password });         // state + journal (+ signing keys), encrypted
durable.importBundle(bundle, { password, mode: 'newer-only' | 'always' }); // then recovers
attachPrivateState(providers, addr, id, initial) // options for findDeployedContract that cannot clobber state
```
Errors: `InDoubtError` (outcome unknown; `.entry`), `StaleBundleError` (import older than local), official `TxFailedError`
(`.privateState` set) for FailEntirely/FailFallible.

## Protocol (per call, under a per-contract lock)
1. `settle()` any pending entry first. Still unknown -> `InDoubtError`; a new call is never built on a state that may be stale.
2. Build the unproven tx (reads committed state). 3. Journal `{next state, base seq}` -> phase `prepared`.
4. Prove/balance; the wrapped `midnightProvider.submitTx` journals the tx ids (phase `submitting`) **then** submits.
5. `watchForTxData`. `SucceedEntirely`: journal `landed` -> write state -> clear journal, `seq+1` (each step idempotent,
   a crash between them is replayed). Otherwise state untouched, `TxFailedError` thrown with `privateState`.

Recovery rules: `prepared` -> node never asked -> discard. `landed` -> replay commit. `submitting|submitted` -> look the
tx ids up on the indexer: found -> apply by status; not found and `preparedAt + ttl + margin` passed -> `abandoned`
(discard); otherwise stay in doubt.

## Guarantees (given the assumptions in LIMITS.md)
- A tx recorded `SucceedEntirely` is applied to the stored private state exactly once, even if the process died anywhere
  after submit (SIGKILL on a real devnet, page reload in Chrome).
- A tx that never reached the node or expired is never applied.
- No call is built on a state that may be missing an in-flight call (it waits or throws `InDoubtError`).
- Export/import carries state and journal; an older bundle cannot overwrite a newer store (`seq` compared).
- Journal and state live in the same encrypted Level store, so `exportPrivateStates` already includes the journal.

## Tests
`npm test` (14 mock-provider tests on the real Level provider, in-memory), `npm run build`, `browser-test/` (Chrome
headless + Vite + real browser-level/IndexedDB + Web Locks, fake chain), devnet runs in `evidence/devnet-run.log`.
Counter integration: `example-counter/` (see `git diff --numstat` there; base commit `273f083`).
