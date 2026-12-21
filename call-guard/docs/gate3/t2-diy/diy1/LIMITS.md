# What durable-private-state does not handle

1. **The old device keeps running after a device move.** A backup is a snapshot. If both profiles keep calling, each one's private state only reflects its own calls, so they drift apart. The devnet run shows this: after profile B made call #4, profile A still had `privateCounter=3` while the ledger said `round=4`. There is no merge, no lock across devices, and no "this backup is stale" check (nothing on chain ties a backup to the last applied tx).

2. **Importing an older backup over newer state.** `conflictStrategy: 'overwrite'` replaces the state blindly, and the default `'error'` refuses. Neither can tell which copy is newer.

3. **Lost state with no backup.** If storage is wiped (site data cleared, private window closed, IndexedDB evicted) and there is no backup, the only fallback is the `regenerate` hook. It only helps when the state can be derived from keys. The counter's private tally cannot, so joining from a fresh profile starts at 0 and logs a warning.

4. **A tx that the node keeps refusing waits out its TTL.** When the outcome is unknown (crash or cut connection during submit) and resubmitting the journaled bytes is refused, the library can't tell "invalid" from "already in the pool or included". Both come back as `1010 Invalid Transaction`. So it stays `pending` and blocks new calls on that contract and private state id until `ttlSeconds + graceMs`. Only after that does it report `expired` and keep the old state. Only a refusal of the **first** submission is treated as final.

5. **The wallet is not covered.** Wallet sync state, DUST/UTXO bookkeeping and tx history are the wallet's job. On the shared local devnet, the node sometimes refused a tx with `1010 Custom error: 196` right after another tx from the same seed had landed. This looks like a DUST/UTXO conflict, possibly another user on the same genesis seed. The counter app resyncs and retries once. The library just reports it.

6. **Indexer and chain reorgs.** A tx counts as final as soon as `watchForTxData` returns it. If a reorg drops the block afterwards, the stored state can be ahead of the chain.

7. **Contracts or witnesses that mutate state outside a circuit call.** Only `call()` is journaled. `deployContract`, `findDeployedContract` with `initialPrivateState` (it **overwrites** the stored state, so the counter app now passes it only on first join), direct `privateStateProvider.set`, and scoped multi-call transactions (`withContractScopedTransaction`) all go around the journal.

8. **Tabs in different profiles or browsers** don't share a lock, but they don't share storage either. Two tabs in the same profile on a browser without the Web Locks API fall back to a per-tab queue, which is **not** safe across tabs.

9. **Other ledger eras.** Tx identifiers are computed for v9 txs only. For a v8 tx, the id is learned from the submit result (or a resubmission). That path was not tested.

10. **Browser coverage is partial.** Real Chrome with IndexedDB was tested against a fake node/indexer: reload, SIGKILL of the whole browser, and a move to another profile. Real Chrome against the devnet was **not** tested, because that needs a browser wallet (DApp Connector) and the testkit wallet is Node only. The devnet runs were in Node (LevelDB), with one process per "page load" and a real SIGKILL. No test covers two tabs racing each other. The Web Locks path is used in Chrome, but no test exercises it across tabs.

11. **Speculative state is not visible.** While a call is pending, `getState()` returns the committed state, and the next state is only readable from `pending().nextState`. A UI that wants to show "pending +1" has to read the journal itself.

12. **Password handling.** Backups are encrypted with the password the caller provides, and the profile store with the Level provider's password. Choosing, storing and recovering those passwords is up to the DApp. The example uses a fixed demo password.
