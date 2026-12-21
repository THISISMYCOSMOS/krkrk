# durable private state for midnight-js 6.x

A small library (316 lines of TypeScript in src/, no runtime dependencies of its own) that keeps a
DApp's contract private state across a page reload, a cut connection, a crash right after
submitting a transaction, and a move to another device or browser profile.

It uses only official midnight-js 6.0.0 pieces: the Level private state provider (storage and
encryption), `createUnprovenCallTx` + `submitTxAsync` (instead of `callTx.*`),
`watchForTxData` (with `maxWaitMs`), `exportPrivateStates` / `importPrivateStates` and
`exportSigningKeys` / `importSigningKeys`, and `TxFailedError` (which it throws, carrying the
computed private state, like the official call does).

## Use

```ts
import * as contracts from '@midnightntwrk/midnight-js-contracts';
import { Transaction } from '@midnightntwrk/ledger-v9';
import { durablePrivateState } from './official-best-real/src/index.ts';

const durable = durablePrivateState<MyPrivateState>({
  providers,                 // your MidnightProviders, privateStateProvider = levelPrivateStateProvider(...)
  contracts,                 // the midnight-js-contracts module itself (so one copy of it is used)
  txIdsOf: (tx) => tx.era === 'v9' ? tx.deserialize({ v9: Transaction }).identifiers() : [],
});

// On page load / after joining a contract:
await durable.recover(address, 'myPrivateState', 60_000);       // settle a call a reload interrupted
await durable.ensure(address, 'myPrivateState', () => initial);  // or regenerate from keys if missing

// Every circuit call, instead of contract.callTx.increment():
const { record, privateState } = await durable.call({
  compiledContract, contractAddress: address, privateStateId: 'myPrivateState', circuitId: 'increment', args: [],
});

// Moving device:
const bundle = await durable.exportBundle([{ contractAddress: address, privateStateIds: ['myPrivateState'] }], password);
// ...on the other device (empty store):
await durable.importBundle(bundle, password, 'error', 60_000);
```

| function | what it does |
|---|---|
| `call(opts)` | Settles any earlier pending call for the same (contract, private state id) first, then builds the call, journals the next private state, journals the tx ids **before** the tx is handed to the node, submits, watches the chain (retrying through indexer/network errors until the tx ttl + grace), and stores the next private state only on `SucceedEntirely`. Non-success throws the official `TxFailedError` (with `privateState`); a still-unknown outcome throws `PendingCallError` and leaves the journal. |
| `recover(addr, id, waitMs=0)` | Settles a journal entry left by a reload/crash/lost connection: commits on success, discards on failure, discards a never-submitted entry, discards an entry whose ttl + grace passed unseen, else returns `pending`. |
| `ensure(addr, id, regenerate)` | `recover`, then returns the stored state, or stores `regenerate()` (e.g. derived from keys) if there is none. |
| `keepFromTxFailedError(err, addr, id, keep)` | For code that still uses official `callTx`: store the `privateState` a `FailFallible` `TxFailedError` carries if `keep(err)` says so. |
| `exportBundle(targets, password)` / `importBundle(bundle, password, conflict, waitMs)` | Official encrypted exports of the private states (journal included) and signing keys, in one JSON object; import then runs `recover` for each listed id. |

Options: `ttlMs` (default `providers.config.ttlSeconds`), `graceMs` (5 min), `watchMs` (30 s per
watch attempt), `onFailFallible(entry, record)` → `'commit' | 'discard'` (default discard),
`onJournal(phase, entry)` (test hook), `now`.

## What it guarantees

For each (contract address, private state id), with the official Level provider as store:

1. **No lost update.** The stored private state is replaced by a call's next state only after
   the chain reports that call's transaction as `SucceedEntirely` (or `FailFallible` and you chose
   commit). A new call in the same tab, or the next page load, first settles the pending one,
   so a call is never built on a state that a landed transaction has already moved past.
2. **Crash anywhere is safe.** The journal entry (an encrypted private state in the same store,
   key `<id>::pending-call`) is written before proving (`prepared`), before handing the tx to
   the node with the tx ids (`submitting`), and after the node answered (`submitted`). Killing
   the process at any point leaves either the old state + an entry that `recover()` settles from
   the chain by tx id, or the new state.
3. **Cut connection.** Watch errors (indexer down, socket closed) are retried with backoff until
   the tx ttl + grace; a lost answer from the node is resolved by the pre-recorded tx id.
4. **No stuck journal.** An entry whose transaction was never handed to the node is dropped at
   once; one never seen on chain is dropped after ttl + grace (it can no longer be included).
5. **Device move.** The bundle carries the private state, any pending journal entry and the
   signing keys, encrypted by the official export with your password; the importer settles a
   pending call from the chain.
6. **One at a time.** Calls/recoveries for one key are serialized in a tab, and across tabs of
   one profile through the Web Locks API when the browser has it.

See LIMITS.md for what it does not cover.

## Tests

`npm test` (Node ≥ 22.18, type stripping) — 14 tests against the **real official Level provider on
disk** and a file-backed fake chain/indexer/node, including child processes SIGKILLed at each
journal phase and a new process recovering. The devnet test lives in the counter integration
(`example-counter/counter-cli/src/test/counter.api.test.ts`).
