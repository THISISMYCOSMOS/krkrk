# durable-private-state

A small library for midnight-js 6.x. It keeps a DApp's **private state** when the page reloads, the connection drops, the app crashes right after submitting a transaction, or the user moves to another device or browser profile.

It uses only official pieces: `createUnprovenCallTx`, `submitTxAsync`, `PublicDataProvider.watchForTxData`, the Level `PrivateStateProvider` (IndexedDB in a browser, LevelDB on Node), `exportPrivateStates`/`importPrivateStates`, `exportSigningKeys`/`importSigningKeys`, and `TxFailedError`.

## API

```ts
import { durablePrivateState } from 'durable-private-state';

const durable = durablePrivateState<MyPS>({
  providers,                 // MidnightProviders; privateStateProvider = levelPrivateStateProvider(...)
  compiledContract,          // CompiledContract.make(...).pipe(withWitnesses, withCompiledFileAssets)
  contractAddress,
  privateStateId,
  // optional: watchTimeoutMs (10 min), recoveryWaitMs (15 s), graceMs (2 min),
  //           regenerate: () => MyPS, lock, now, onEvent, deps (for tests)
});

await durable.recover();                  // on every app start / page load
const r = await durable.call('increment'); // instead of contract.callTx.increment()
// r: { status: 'applied', txId, record, privateState }

await durable.getState();                 // committed private state only
await durable.pending();                  // the open journal record, or null
const backup = await durable.exportBackup(password);          // move to another device
await other.importBackup(backup, password, { conflictStrategy }); // ...then it recovers
```

`call()` can throw these errors:

| error | meaning | private state |
|---|---|---|
| `PendingTxError` | The tx may have been submitted, but its outcome isn't known yet (timeout or cut connection). Call `recover()` later. | unchanged |
| `TxFailedError` (midnight-js) | The chain recorded a failure. `err.privateState` holds the state the circuit computed. | unchanged |
| `TxExpiredError` | The tx never appeared before its TTL ran out. | unchanged |
| any proving/balancing error | Nothing reached the node. | unchanged, journal cleared |

`recover()` returns one of these: `clean | regenerated | discarded-unsubmitted | applied | failed | expired | pending`.

## How it works

Each call writes a **write-ahead journal record** as a separate private state (`<id>::durable-journal`) in the same provider. So the record is encrypted, stored where the state is stored, and included in exports.

1. `prepared`: written after `createUnprovenCallTx`. It holds the previous state and the computed next state.
2. `submitting`: written by a wrapped `midnightProvider.submitTx` **before** the tx is handed to the node. It holds the finalized tx bytes, its identifiers, and the TTL deadline.
3. `submitted`: written once the node returns the txId.
4. The library then looks the tx up with `watchForTxData`:
   - `SucceedEntirely`: store the next state, then delete the journal.
   - Recorded failure: delete the journal and keep the old state.
   - Not found before the deadline: **resubmit the same bytes** and stay pending. Same bytes means the same identifiers, so the tx can't be applied twice.
   - Not found after the deadline plus grace: delete the journal and keep the old state.

`recover()` repeats step 4 from whatever phase the journal is in. A `prepared` record is simply dropped, because nothing was sent. Calls are serialized per (contract, id): with the Web Locks API in a browser (which also covers tabs in the same profile), otherwise with an in-process queue. A call never starts while an earlier journal is unresolved, so no call is computed from a state the chain may not agree with.

## Guarantees

When a call or recover returns, or after a crash at any point, the stored private state is either the state before the call or the state after it. It is the "after" state only if the chain recorded the tx as `SucceedEntirely`. A guessed next state is never stored as the committed state, and an unresolved call is never forgotten: the journal stays until it is resolved, and it travels with a backup.

## Tests

`npm test` runs 15 Node tests (`node --experimental-strip-types --test`). They use the real Level provider and a file-backed fake node/indexer. The tests cover:

- a normal call
- a reload during a pending call
- a real SIGKILL of a child process after the node accepted the tx and before it got it
- a lost request and a lost response
- the node dropping its mempool
- TTL expiry
- a fallible failure and a proof failure
- concurrent calls
- a device move with a pending tx
- regenerate
- the journal being encrypted at rest

`npm run test:browser` builds a page with Vite, using the same plugins as the official midnight-examples UIs, and drives **real headless Chrome** through Playwright. The page uses the real library, the real Level provider on IndexedDB, and the Web Locks API, against a fake node/indexer served over HTTP. The test covers four cases:

- a normal call
- `page.reload()` while a call is pending
- SIGKILL of every Chrome process right after submit, followed by a relaunch on the same profile
- an export with a call pending, imported into a second Chrome profile

The devnet end-to-end run is in the example-counter integration (`counter-cli/src/test/durable.e2e.ts`, driven by one process per page load).

Install note: the example consumes this library with `npm install --install-links`, so the source is copied into its `node_modules` and resolves the app's own copy of midnight-js. Re-run the install after changing `src/`.

See `LIMITS.md` for what this does not handle.
