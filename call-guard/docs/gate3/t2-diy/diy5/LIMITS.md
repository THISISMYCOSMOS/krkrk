# What it does not handle

**Concurrency / devices**
- Two *live* writers of the same private state (two devices, or two browser profiles) are not fenced. Each can call and
  the private states fork. `webLocks` only serializes tabs of ONE browser profile; the default lock is in-process only.
  Export/import is a hand-over, not a sync: stop the old device first.
- A bundle exported while a call is pending is settled independently on both sides; fine for chain-derived outcomes, but
  the old device keeps working and forks (see above).

**Unknown outcomes**
- A tx that did not reach the node and one the indexer has not shown yet look the same. Such a call holds all new calls
  for up to `ttlSeconds + expiryMarginMs` (example-counter: 600 s + 300 s). `forceResolve` is the manual way out; a wrong
  verdict splits private from public state. Expiry uses the local clock (skew matters).
- The tx ids must be derivable from the finalized bytes (`txIdentifiers`, needs the app's ledger package). Without it
  the library cannot be used. Wallets that balance **and submit** the tx internally, bypassing `midnightProvider.submitTx`
  (some DApp-connector flows), were not tried; the ids would not be journaled before submission.
- `FailFallible`: the library cannot tell whether the circuit's effects are on chain; default is to park the state and
  throw `TxFailedError`. Applying it (`adoptParked`) is the app's decision.

**Scope**
- Only single `callTx` calls. Not covered: deploy (initial private state), scoped/multi-call transactions
  (`withContractScopedTransaction`), cross-contract calls, maintenance txs.
- Private state must be plain data (what the Level provider's superjson stores). The journal keeps a second encrypted
  copy of the next state while a call is pending.
- `regenerate` is a hook, not a derivation: it only helps if your state is derivable from keys; it runs when the store
  has *no* state, not when the state is stale.
- The Level provider itself "lacks a recovery mechanism": clearing browser data without an export loses the state.
- No encryption/password management beyond what the provider does; the bundle password is the caller's.

**Testing gaps**
- Real devnet runs are Node processes killed with SIGKILL, not a browser. The Chrome run uses a fake chain and a
  stand-in `TxFailedError` (the real contracts package pulls the ledger wasm; the Vite config only handles the Level
  provider's imports). A browser + real devnet run was not done.
- Only the v9 era was exercised (devnet node 2.1.101 / indexer 4.4.101); the v8 path of the engine is untested.
- Unit tests use a fake engine and fake chain; mutation testing and property tests were not done.
- example-counter: its own simulator unit tests (`contract/src/test`) do not compile against compact-runtime 0.22 and
  were not updated; its testcontainers API test (`counter.api.test.ts`) was not run. The CLI menu (`cli.ts`) was not run
  interactively; the devnet driver `counter-cli/src/devnet-check.ts` was.
- The counter's wallet code was replaced by `@midnightntwrk/testkit-js` (`MidnightWalletProvider`, official but a test
  kit) instead of porting its 300 hand-written wallet lines to the 6.x wallet SDK.
- The counter contract got a witness (`bump`) so that private state really changes on each call; without it the example
  has nothing to lose.
