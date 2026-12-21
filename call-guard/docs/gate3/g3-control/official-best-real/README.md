# durable-private-state

Keeps a Midnight DApp's private state through a page reload, a cut connection, a crash right after
submitting a transaction, and a move to another device or browser profile. Built only on official
midnight-js 6.0.0 pieces: `createUnprovenCallTx` and `submitTxAsync` (`@midnightntwrk/midnight-js-contracts`),
the app's own `PrivateStateProvider` (the official Level provider, IndexedDB in a browser),
`exportPrivateStates`/`importPrivateStates` and `exportSigningKeys`/`importSigningKeys`, `watchForTxData`, and the
official `TxFailedError`, which carries the private state.

## The problem

`submitCallTx` stores the next private state only after the transaction is final. If the page is
closed or reloaded, or the process crashes, between submit and finalization, the transaction can
still land on chain while the private state change is lost for good. The devnet control run
(`evidence/devnet-10-baseline-official-only.log`) shows this: ledger `round=7`, `privateCounter=6`, and nothing left to recover from.

## How it works

Each call runs through a journal entry. The entry is stored **with the app's own private state
provider** under `<privateStateId>::durable-pending`. With the Level provider it is encrypted like
the state itself, and `exportPrivateStates` carries it to another device.

1. `createUnprovenCallTx` runs the circuit. The entry `{phase:'prepared', nextPrivateState}` is written.
2. `submitTxAsync` proves and balances. The library wraps `midnightProvider.submitTx`. Before the node
   can see the finalized transaction, it writes `{phase:'sent', txIds, tx bytes, deadline}`.
3. `watchForTxData`. On `SucceedEntirely` the next state is stored and the entry is removed. On failure the entry is removed, the old
   state is kept, and the official `TxFailedError` is thrown with `privateState`.

Recovery runs at start-up and before every call, and is idempotent:

| Entry found | Meaning | Action |
|---|---|---|
| none | nothing in flight | — |
| `prepared` | the node never got the transaction | drop the entry (`unsent`) |
| `sent`, on chain, success | landed, maybe while the page was gone | store the next state (`applied`) |
| `sent`, on chain, failed | recorded as failed | drop the entry (`failed`) |
| `sent`, not seen, before deadline | the node may not have it | **resubmit the identical bytes** (never a rebuilt transaction) and watch. Then `applied` or `pending` |
| `sent`, not seen, indexer past deadline | the TTL ran out, so it can never land | drop the entry (`expired`) |

While an entry is `pending`, new calls on that private state are refused with `PendingCallError`
rather than built on a state that may already be out of date. Calls are serialized per
(contract, private state id): with Web Locks in a browser (works across tabs, and a reloaded or closed tab releases its
lock), and with an in-process queue elsewhere.

## API

```ts
import { createDurablePrivateState, exportBundle, importBundle } from 'durable-private-state';

const durable = createDurablePrivateState(providers, {
  indexedChainTime,     // optional: latest indexed block time (ms); the safe check before "expired"
  regenerate,           // optional: (address, psid) => state, for a device that has none
  onFailFallible,       // 'discard' (default, same as midnight-js) | 'apply'
  watchMs, recoverWaitMs, retry: { attempts, waitMs }, clockSkewMs, lock,
});

await durable.recover(address, psid);            // at page load: RecoveryOutcome
await durable.call({ compiledContract, contractAddress, circuitId, privateStateId, args });
durable.callTx({ compiledContract, contractAddress, privateStateId }).increment();   // drop-in for found.callTx
await durable.pending(address, psid);            // in-flight entry (for UI), or null
await durable.ensure(address, psid);             // regenerate if missing

const bundle = await exportBundle(psp, address, { password });             // states + in-flight entry + signing keys
await importBundle(psp2, bundle, { password, conflictStrategy: 'error' }); // then durable.recover(...)
```

`call` resolves to `{ txId, record, result, recovered }`. It throws `TxFailedError` (official) when the chain
records a failure, and `PendingCallError` when the outcome is not yet known (the state is kept).

## Guarantees (given the assumptions in LIMITS.md)

- A next private state is never stored unless the indexer reports its transaction with `SucceedEntirely`
  (or `FailFallible` with `onFailFallible: 'apply'`).
- A transaction that reached the node and lands is never lost: its next state is stored by the
  page that sent it, by the next page load, or by another device that imported the bundle.
- A transaction is never rebuilt after it may have reached the node. Only its identical bytes are
  resubmitted, so nothing can be applied twice.
- An in-flight entry is dropped as `expired` only after both the wall clock and the indexer's latest block
  time are past `send time + ttlSeconds + clockSkewMs`.
- Two calls on one private state never run at once in one page, or across tabs with Web Locks.

## Tests

- `npm test`: 16 unit tests plus 3 multi-process SIGKILL tests (19 in all). They use the real official Level provider on disk;
  the network is a fake node and indexer (`test/fakes.ts`).
- `npm run test:browser`: real Chrome, real IndexedDB and Web Locks. It covers `page.reload()` while a call is pending
  and before it is sent, a SIGKILL of the browser right after submit, a move to a second browser context in mid-call,
  and two tabs calling at once. Bundled the way
  the official midnight-examples UIs bundle (vite, wasm, top-level-await, node polyfills).
- Devnet, through the integrated example-counter (`example-counter/counter-cli/src/test/durable-devnet.ts`),
  with real proofs on the local node, indexer 4.4 and proof server 9.0.2: logs are in `evidence/`.

Build for consumers: `npm run build`, then `npm pack --pack-destination pack`. Install the tarball rather than
symlinking it, so that the app and the library share one copy of midnight-js. Transaction handles are checked per copy.
