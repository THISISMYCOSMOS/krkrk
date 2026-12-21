# What durable-private-state does not handle

1. **Two devices active at the same time.** `exportBundle`/`importBundle` moves the state; it does not sync it.
   If both devices keep calling, their private states fork. The devnet run shows it: device A stayed at
   `privateCounter=5` while device B went on. Use one device at a time, or re-export after moving.
   `conflictStrategy: 'overwrite'` can replace a newer state with an older one.
2. **Store wiped, never exported.** If the browser storage is cleared or the profile is lost before an
   export, the state is gone. `regenerate` helps only if the app can rebuild its state from keys. The
   counter's `privateCounter` cannot be rebuilt; its storage password can (it is derived from the wallet seed).
3. **Ledger v8 transactions.** The default `txIds` decoder reads v9 transactions only (`Transaction` from
   `midnight-js-protocol/v9`). On a pre-fork (v8) network you must pass `pipeline.txIds`.
4. **Scoped transactions, deploys and maintenance.** Only single circuit calls are journaled
   (`withContractScopedTransaction`, `deployContract`, `submitInsertVerifierKeyTx`, etc. are not).
   `deployContract`/`findDeployedContract` still behave as midnight-js does.
5. **Expiry without `indexedChainTime`.** By default an in-flight entry is dropped once the wall clock is
   past send time + `ttlSeconds` + `clockSkewMs` (120 s) with no record found. A very wrong local clock,
   or an indexer lagging by more than the skew, could then drop a transaction that did land.
   With `indexedChainTime` (the counter passes the indexer's `{ block { timestamp } }`) the indexer
   must also be past the deadline. A wallet whose own intent TTL is longer is fine, because the earliest TTL decides.
6. **Long pending windows.** If a sent transaction is neither seen nor expired (node unreachable,
   indexer down), new calls on that private state are refused until the deadline. That can be up to
   `ttlSeconds` + skew; the counter uses 600 s. This is deliberate: building on an unknown state could fork it.
   There is no "force discard" API.
7. **`FailFallible` partial success.** By default the old state is kept, as midnight-js does. If the
   contract's private effect belongs to the guaranteed part, set `onFailFallible: 'apply'`. The library does
   not inspect segments.
8. **Durability of the store itself.** The library relies on `set` being durable when it resolves.
   That holds for an IndexedDB commit across a reload or tab crash, and across a browser kill in the test.
   It may not hold for an OS power loss with relaxed IndexedDB durability.
9. **Wallet-side state after a crash** (spent DUST, pending coins) is the wallet's business. On the devnet
   a restarted wallet resynced and resubmitting the identical bytes worked. A wallet that spends the same
   DUST elsewhere first makes the resubmission fail, and the entry then ends as `expired`. That outcome is correct but slow.
10. **Locks across processes in Node.** The in-process queue does not stop two Node processes from using
    one Level directory at the same time. The browser path uses Web Locks.
11. **The browser test fakes the network.** Real Chrome, IndexedDB and reloads, but node and indexer are a
    local fake; the real-network runs are Node (CLI) runs against the devnet. There is no browser wallet
    (DApp connector) in the tests.
12. **The example-counter integration is the CLI app.** It is upgraded to midnight-js 6.0.0 and every
    increment goes through the library. The interactive menu (`cli.ts`/`standalone.ts`) was only typechecked,
    not run; the devnet runs use the driver script with the same `api.ts` functions.
13. **A live tab whose call hangs keeps the lock.** With the default unbounded `watchMs` (the same as
    `submitCallTx`), a call waiting on a stuck indexer keeps the (contract, private state) lock. Other
    tabs then wait until it is closed or reloaded. The browser test shows a closed tab releasing it. Set
    `watchMs` so a call gives up into `PendingCallError` instead.
14. **Writes outside the library.** If the app writes the same private state id directly, for example
    `findDeployedContract` with `initialPrivateState`, while a call is in flight, recovery overwrites that write
    with the call's next state, which was computed from the state before it. Run `recover` before such writes,
    as the counter's `joinContract` does.
