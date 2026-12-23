# Adopting call-guard in a DApp: minimal diff (0.1.1-rc1 + B bundle)

Two starting points. Browser DApp shown; for Node swap the import and journal store (marked).

- **A. The DApp calls circuits on the handle `findDeployedContract` / `deployContract` returned** (`voting.callTx.deposit(n)`).
  Since the B bundle (`3d364e0`), `guard.wrap(handle, { privateStateId })` guards that handle: the call sites do not change.
- **B. The DApp calls `submitCallTx(providers, { compiledContract, contractAddress, circuitId, privateStateId, args })`.**
  Each call site is replaced by `guard.callTx({ ...same options })`.

Both assume a `providers` object bound to one account.

## A. With `wrap` (handle from `findDeployedContract`)

```diff
+ import { createCallGuard, IndexedDbJournalStore, PendingCallError, CallNotStoredError, wasNotSent } from '@proof-kit/call-guard/browser';  // Node: '@proof-kit/call-guard' + FileJournalStore
+ const guard = createCallGuard(providers, {
+   journal: new IndexedDbJournalStore('my-dapp', password),          // Node: new FileJournalStore('./journal', password)  (password >= 12 chars)
+   indexerUri: INDEXER_GRAPHQL_URL,
+   scope: providers.walletProvider.getCoinPublicKey(),               // one journal per account; on an account switch create providers and guard again
+ });
+ await guard.reconcile();                                           // once at startup: settle calls cut off last session
- const voting = await findDeployedContract(providers, { contractAddress, compiledContract, privateStateId });
+ const voting = guard.wrap(await findDeployedContract(providers, { contractAddress, compiledContract, privateStateId }), { privateStateId });

  async function deposit(n) {
+   try {
      return await voting.callTx.deposit(n);                          // unchanged call site
+   } catch (e) {
+     if (e instanceof PendingCallError) { showBusy(e.message); return; }                    // not sent: an earlier call on this state is unsettled / in progress
+     if (e instanceof CallNotStoredError) { showPending(e.outcome, e.retryAfterMs); return; } // handed to the node, not saved yet: reconcile() later, never a new request
+     if (wasNotSent(e)) { showNotSent(e); return; }                                         // never reached the node: offering a new request is fine
+     throw e;                                                                                // InvariantError or unknown: do not offer a new request; reconcile() only
+   }
  }
```

The wrapped `voting.callTx.deposit(n)` resolves to a `CallResult`: `{ txId, status, blockHeight, journal, cleanup, result,
private: { result, nextPrivateState }, public: { ...public call data from building, txId, status, blockHeight } }`.
Reads of `r.public.txId`, `r.public.status`, `r.private.result` keep working; the SDK's finalized-tx fields call-guard does
not read (`txHash`, identifiers, the tx itself) are not there. A transaction context (`voting.callTx.x(txCtx, ...)`, several
calls in one tx) is refused with `NotSentError`, nothing sent. Checked only with the fake SDK (`test/calltx.unit.ts` "B2 wrap
…"); not yet with a real DApp.

## B. Without `wrap` (`submitCallTx`)

```diff
  (import, createCallGuard and reconcile() as in A)

  async function deposit(n) {
-   return submitCallTx(providers, { compiledContract, contractAddress, circuitId: 'deposit', privateStateId, args: [n] });
+   try {
+     return await guard.callTx({ compiledContract, contractAddress, circuitId: 'deposit', privateStateId, args: [n] });
+   } catch (e) {
+     (the same four handlers as in A)
+   }
  }
```

The returned value is the same `CallResult`. It comes back only after the new private state is saved. `journal` is
`'removed'` normally; `'kept'` or `'unknown'` means only the journal clean-up failed, and the next `reconcile()` finishes it
without writing or submitting again.

In both forms, since the B bundle a call that finds an earlier call's entry in its slot settles it first, as `reconcile()`
would (one `settled` event); `PendingCallError.settled` carries that result when the slot stays taken.

A new request is safe only after `wasNotSent(e)` is true or a result is `dropped`. On a contract where the same request
sent twice is applied twice, any other retry can apply it twice (see "Same request twice" in docs/REFERENCE.en.md).

## Line count (honest, counted by hand from the diffs above)

| Item | A: `wrap` added / removed | B: `submitCallTx` added / removed |
|---|---|---|
| import | 1 / 0 | 1 / 0 |
| create guard (multi-line as written, with `scope`) | 5 / 0 | 5 / 0 |
| `reconcile()` at startup | 1 / 0 | 1 / 0 |
| wrap the handle | 1 / 1 | — |
| replace the call | — (call site unchanged) | 1 / 1 |
| try/catch + three handlers + rethrow + closing | 7 / 0 | 7 / 0 |
| **Total, one call site** | **15 / 1** | **15 / 1** |
| **Each further call site** (error handling shared in one wrapper) | **0 / 0** | **1 / 1** |

So `wrap` does not shorten a DApp with one call site; it removes the per-call-site edit. A DApp that already calls the
handle's `callTx.x(...)` in N places changes one line instead of rewriting N calls into `guard.callTx({ ...options })`
(each of those also has to spell out `compiledContract`, `contractAddress`, `circuitId`, `privateStateId`, `args`).
11 added lines if the create call is written on one line, in both forms.

History: the 0.1.0 version of this file said 12 added lines; recounted, that diff was 13. The 0.1.1-rc1 form added the
`wasNotSent` branch (+1) and `scope` (+1), giving 15 / 1. The B bundle form A keeps 15 / 1 for one call site.

Not counted: `showBusy`/`showPending`/`showNotSent` UI (app-specific, 0 to ~10 lines), choosing/storing the journal password,
re-creating providers and guard on an account switch, `guard.watch()` if you want pending entries re-checked by themselves
(+1, optional), and `package.json` (+1 dependency line).
`doctor` needs no code: `CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer <url>]`.
