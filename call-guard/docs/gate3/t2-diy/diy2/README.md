# durable-private-state (midnight-js 6.0.x)

Keeps a DApp's contract private state through a page reload, a dropped connection, a
crash right after a transaction is sent, and a move to another device/profile, using
only official midnight-js 6.0.x pieces: the Level private state provider,
`createUnprovenCallTx` + `submitTx`, `watchForTxData`, `exportPrivateStates` /
`importPrivateStates`, and the transaction TTL (`config.ttlSeconds`).

No runtime dependencies. TypeScript that Node 22.18+ runs with type stripping. The app
passes its own copies of the midnight-js functions (so there is one copy of the
ledger handle classes).

## The problem

`submitCallTx` keeps the circuit's `nextPrivateState` in memory and writes it to the
private state provider only after the transaction is final. If the page goes away
between "node accepted the tx" and "final", the tx can still land on chain but the
private state it implies is gone. It is not stored on success-after-reload, and
`TxFailedError.privateState` is only there when the same JS process is still alive.

## How it works

`call(circuit, ...args)` runs the official steps, with one change: the
`midnightProvider.submitTx` it hands to `submitTx` is wrapped.

1. `recover()` first: an earlier undecided call must be settled before a new one is built.
2. `createUnprovenCallTx` runs the circuit and gives `nextPrivateState`.
3. `submitTx` proves and balances. Right **before** the finalized tx goes to the node,
   the wrapper writes a journal entry `{prev, next, txIds (all tx identifiers), deadline}`
   into the same private state store (key `<privateStateId>.__journal`, encrypted by
   the Level provider like any state). If this write fails, nothing is sent.
4. After the node returns the id, the entry becomes `submitted` with `txId`.
5. When the tx is final: `SucceedEntirely` stores `next` and then removes the entry.
   Any other status leaves the stored state as it was (the same rule as `submitCallTx`)
   and throws `CallFailedError`, which carries the computed state.

`recover()` (run it on every start; `openCounter` in the counter app does):
watches the journaled tx with `watchForTxData(txId, {maxWaitMs})`:

| what the chain says | result |
|---|---|
| final, `SucceedEntirely` | `next` stored, entry removed → `applied` |
| final, other status | stored state unchanged, entry removed → `failed` |
| not seen and `now > deadline` (TTL + grace) | the tx can no longer be included; entry removed → `expired` |
| not seen yet / indexer unreachable | nothing changes → `pending` (new calls are refused with `PendingCallError`) |

`deadline = time of send + config.ttlSeconds + graceMs (60 s)`. The tx's own TTL is
set earlier (at balancing), so after the deadline the ledger can no longer accept it.

## API

```ts
import { durablePrivateState } from '@diy/durable-private-state';
import { createUnprovenCallTx, submitTx } from '@midnightntwrk/midnight-js-contracts';
import { Transaction } from '@midnightntwrk/midnight-js-protocol/v9';

const d = durablePrivateState<MyPS>({
  providers,                    // MidnightProviders; official Level provider recommended
  compiledContract, contractAddress, privateStateId,
  deps: { createUnprovenCallTx, submitTx },
  identifiersOf: (tx) => tx.deserialize({ v9: Transaction }).identifiers(),
  retry: { attempts: 3, delayMs: 2000 },  // optional; only for failures before anything was sent
  regenerate: () => derivePsFromKeys(),   // optional; used when no state is stored
  recoverWaitMs, graceMs, lock, log, now, // optional
});

await d.recover();                  // on start → clean | applied | failed | expired | pending
const r = await d.call('increment'); // { txId, record, privateState, callTxData, recovered }
await d.pending();                  // the undecided journal entry or null
await d.get();                      // stored private state
const backup = await d.exportBackup(password);        // official exportPrivateStates (includes a pending entry)
await d.importBackup(backup, password);               // official importPrivateStates (overwrite) + recover()
await d.abandonPending();           // UNSAFE: forget an undecided call
```

Errors: `PendingCallError` (earlier call still undecided), `CallFailedError` (final,
not success), `CallNotIncludedError` (sent but expired), `StateConflictError` (stored
state changed under a pending call; nothing overwritten). Errors from before the send
(proof server, balancing, network) are rethrown after `retry`; state untouched.

## Guarantees (single writer per private state)

- The stored private state is only ever the state before a call or the `next` of a
  call whose tx is `SucceedEntirely` on chain. Never a `next` of a tx that did not land.
- A tx that the node may have accepted always has a journal entry written before it
  was sent, so a reload/crash/kill at any later point can settle it from the chain.
- Settling is idempotent (a crash between "store next" and "remove entry" is safe).
- No second call is built on a state while an earlier call on it is undecided (in one
  JS realm via a queue; across tabs via `navigator.locks` when present).
- A backup taken while a call is pending carries the entry; the importing device
  settles it.

## Tests

`npm test` (node:test, mocks of the providers and of the two midnight-js functions):
15 cases. Devnet check in the counter app: `counter-cli/src/test/durable-devnet.ts all`.
See LIMITS.md.
