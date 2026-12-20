# Adopting call-guard in a DApp: minimal diff (0.1.1-rc1)

Assumes the DApp already calls `submitCallTx(providers, { compiledContract, contractAddress, circuitId, privateStateId, args })`
and already has a `providers` object bound to one account. Browser DApp shown; for Node swap the import and journal store (marked).

```diff
+ import { createCallGuard, IndexedDbJournalStore, PendingCallError, CallNotStoredError, wasNotSent } from '@proof-kit/call-guard/browser';  // Node: '@proof-kit/call-guard' + FileJournalStore
+ const guard = createCallGuard(providers, {
+   journal: new IndexedDbJournalStore('my-dapp', password),          // Node: new FileJournalStore('./journal', password)  (password >= 12 chars)
+   indexerUri: INDEXER_GRAPHQL_URL,
+   scope: providers.walletProvider.getCoinPublicKey(),               // one journal per account; on an account switch create providers and guard again
+ });
+ await guard.reconcile();                                           // once at startup: settle calls cut off last session

  async function deposit(n) {
-   return submitCallTx(providers, { compiledContract, contractAddress, circuitId: 'deposit', privateStateId, args: [n] });
+   try {
+     return await guard.callTx({ compiledContract, contractAddress, circuitId: 'deposit', privateStateId, args: [n] });
+   } catch (e) {
+     if (e instanceof PendingCallError) { showBusy(e.message); return; }                    // not sent: an earlier call on this state is unsettled / in progress
+     if (e instanceof CallNotStoredError) { showPending(e.outcome, e.retryAfterMs); return; } // handed to the node, not saved yet: reconcile() later, never a new request
+     if (wasNotSent(e)) { showNotSent(e); return; }                                         // never reached the node: offering a new request is fine
+     throw e;                                                                                // InvariantError or unknown: do not offer a new request; reconcile() only
+   }
  }
```

The returned value is `{ txId, status, blockHeight, journal, cleanup }`. It comes back only after the new private state is
saved. `journal` is `'removed'` normally; `'kept'` or `'unknown'` means only the journal clean-up failed, and the next
`reconcile()` finishes it without writing or submitting again.

A new request is safe only after `wasNotSent(e)` is true or a result is `dropped`. On a contract where the same request
sent twice is applied twice, any other retry can apply it twice (see the README section on this).

## Line count (honest)

| Item | Lines added | Lines removed |
|---|---|---|
| import | 1 | 0 |
| create guard (multi-line as written above, with `scope`) | 5 | 0 |
| `reconcile()` at startup | 1 | 0 |
| replace `submitCallTx` call | 1 | 1 |
| try/catch + three handlers + rethrow + closing | 7 | 0 |
| **Total** | **15** (11 if the create call is written on one line) | **1** |

The 0.1.0 version of this file said 12 added lines; recounted, that diff was 13. The 0.1.1-rc1 form adds the
`wasNotSent` branch (+1) and `scope` (+1).

Not counted: `showBusy`/`showPending`/`showNotSent` UI (app-specific, 0 to ~10 lines), choosing/storing the journal password,
re-creating providers and guard on an account switch, and `package.json` (+1 dependency line). Each extra call site only
repeats the replace line (+1/-1) if error handling is shared in one wrapper.
`doctor` needs no code: `CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer <url>]`.
