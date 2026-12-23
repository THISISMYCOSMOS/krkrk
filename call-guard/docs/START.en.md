# Getting started with call-guard: the default path, nothing to choose

> 한국어: [START.md](START.md)

For people building their first Midnight browser DApp. You attach the journal, the locks, recovery and "do not make a new secret when none is stored" with one function instead of writing them.

**What this path aims at:** the **same** protection as a well-written hand-made implementation, without writing it. It does not say "better". And "the same" is **not measured yet** (measurement pending). The only evidence today is the fake-chain tests under "Tests" below.

## The code (20 lines)

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';

const cg = await startCallGuard({ providers, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL })
  .catch((e) => { show(e.advice?.text ?? String(e)); throw e; }); // cannot start, e.g. the wallet is locked
for (const r of cg.recovered) show(r.advice.text);          // one sentence per request cut off last time
const spec = { contractAddress, privateStateId: 'voter', compiledContract };
let voting = await cg.join(spec);                           // attach with the private state this device holds
if (!voting.ok) show(voting.advice.text);                   // e.g. "This device holds no private data …"

async function onNewParticipantButton() {                   // only when the person pressed "I am new"
  voting = await cg.joinAsNew(spec, freshPrivateState());
}

async function vote(choice: number) {
  if (!voting.ok) return;
  const r = await voting.contract.callTx.vote(choice);      // instead of submitCallTx; never throws
  if (r.ok) return r.result;                                // on chain and saved
  show(r.advice.text);                                      // one default recommendation per result
  sendButton.disabled = !r.sendAgain;                       // enabled only when sending again is safe
}
```

- `providers` are the midnight-js providers the DApp already builds (`walletProvider`, `midnightProvider`, `proofProvider`, `zkConfigProvider`, `publicDataProvider`, `config`). Their `privateStateProvider` is replaced by call-guard's store (the vault). Use `cg.providers` for anything else (deploying, for example).
- `INDEXER_GRAPHQL_URL` is the http address you give `indexerPublicDataProvider` (indexer GraphQL v4).
- `show`, `freshPrivateState` and `sendButton` are app code.
- A result is one of two. `ok: true`: done. `ok: false`: it always carries exactly one `advice`.
  - `advice.kind === 'show'`: one sentence for the person (`advice.text`).
  - `advice.kind === 'auto'`: something the app may do without asking (`advice.run()`: look at the chain again). The watch the start path turns on already does it, so calling it is optional. `text` is what to show meanwhile.
  - `sendAgain`: whether the same request may be sent again. True only when nothing was sent (`not-sent`), the chain showed it can no longer land (`did-not-land`), or the wallet refused (`wallet-refused`). For `wallet-refused` it holds **only when sent again through this start path's `callTx`**: the same guard over the same journal first asks the chain about the refused request and does not send if it landed (`refused-landed`).
  - `status` (on failure): `not-sent`, `refused` (the wallet refused), `already-done` (an earlier request had landed: one said to be refused, or one you were told not to send again; this one was not sent), `waiting`, `did-not-land`, `needs-person`, `stopped`, `unknown`.
  - `earlier` (only when there is one): this press found an **earlier request** of the same private state still open, and this is what became of it (one `Recovery`). With `ok: true` and `earlier.advice.code === 'saved'`, **both** requests are on chain. One more line in the code above shows it: `if (r.earlier) show(r.earlier.advice.text);`.
- **When it cannot start**, `startCallGuard` throws a `StartError`, which has an `advice` too: `wallet-locked` (the wallet is locked or not connected), `device-secret-changed` (what is stored cannot be opened any more), `storage-unavailable` (this window cannot save data), `store-other-network`, `network-down`, `app-config`, otherwise `start-failed`. Nothing was sent or removed; the original error is its `cause`. A mistake in the options (no `name`, no `indexerUri`...) is for the developer and stays a plain `Error`.
- You can switch on `advice.code`: `saved`, `not-sent`, `did-not-land`, `checking`, `offline`, `previous-call-open`, `landed-but-changed`, `partly-landed`, `other-account`, `other-network`, `unreadable`, `app-bug`, `stopped`, `unknown`, `state-missing`, `state-mismatch` (the stored state does not fit the chain), `store-other-network` (what is stored belongs to another network: switch back to it), `wrong-contract` (no contract at that address, or not this app's), `app-config`, `signing-keys-off`, `changed-elsewhere` (another tab just changed it), `network-down`, `wallet-locked`, `device-secret-changed`, `storage-unavailable`, `start-failed`, `join-failed` (any other failure to connect), and four for wallet refusals (S8): `wallet-refused` (the wallet did not approve; it may still land), `refused-landed` (the request said to be refused landed after all and is saved; do not send again), `refused-gone` (a refused request moved aside never landed), `double-landing` (the refused request and the one after it may both have landed; a person's). `Recovery` carries the guard's `reason` too. A `refused-landed` `Recovery` has `acknowledge()`: you may call it once the person has seen the sentence (leaving it out is safe: the next press is just stopped once with `already-done`). Sentences are Korean when `navigator.language` starts with `ko`, English otherwise (`lang` overrides).

## What the start path decides for you

| Decided | Value |
|---|---|
| Private-state store | the vault (wraps the official Level store), Web Locks between tabs, signing keys kept too (`signingKeys: 'include'`) |
| Password | a device secret (`deviceSecret`): kept in this device's IndexedDB in plaintext. Never asked for |
| Journal | IndexedDB (`<name>-call-guard-journal`), encrypted with the same device secret |
| Account | `walletProvider.getCoinPublicKey()` = the store's account = the journal `scope` = `scopeNow` |
| Joining (N1) | `join()` only opens the stored state. Nothing stored: `state-missing`, **nothing written** (no new secret). The only way to create is `joinAsNew()` |
| TTL | 600 s when `providers.config.ttlSeconds` is absent. An app's own value is kept |
| At start | settles cut-off requests once (`cg.recovered`) and turns the watch on (`cg.stop()` ends it; `onChange`, if given, gets `Recovery[]` on every change). Asks once that storage not be cleared (`navigator.storage.persist()`; the browser may say no) |
| The contract address | `join()` and `joinAsNew()` first ask whether a contract is there (`publicDataProvider.queryContractState`). If not, they ask again for up to 30 s (one deployed moments ago), then `wrong-contract`. midnight-js waits for ever for an address nobody deployed at |
| A wallet that never answers | the chain is watched at the same time. Once the transaction is visible it is saved and the call ends, without the wallet's answer. If it is not visible, the call ends after 2 minutes (`waitMs`) with `checking` (`sendAgain: false`) and a sentence asking to look at the wallet; the watch goes on from there. No reload is needed |
| Pressing again right after "do not send it again" | when a request this page called `sendAgain: false` has landed meanwhile and nobody was told yet, the next press **of the same circuit** is stopped once (`already-done`). Pressed once more, it goes. After a reload, or for another circuit, a press is a new request and goes (its result has `earlier`) |
| A person's results | `conflict`, `undecidable`, `foreign`, `unreadable` get one sentence, no choices. Nothing is overwritten or removed |

## What it protects

1. **A tab closed, reloaded or killed after sending**: next time it opens, the chain is read and the new private state saved (`saved`). The plain SDK loses it here.
2. **Cut off before sending**: dropped next time (`did-not-land`, `sendAgain: true`), state unchanged.
3. **No second send while waiting for the chain** (`checking`, `offline`, `previous-call-open` have `sendAgain: false`). When the app leaves the button on and the person presses again at once, an earlier request that landed stops that press once and says so (table above); one that is not visible yet gives `previous-call-open` and nothing is sent.
4. **No silent new secret on a device that holds no private data** (N1): what the official examples' `existing ?? fresh` does is refused.
5. Two tabs sending on the same private state at once: one goes. Store writes are locked between tabs too.
6. A request made with another account or on another network is never saved into, or removed from, this account.
7. **A request the wallet said it refused is not forgotten** (I35 S8). It stays in the journal and is settled from the chain until TTL + margin; when the person presses again, the earlier request is asked about first. If it landed, nothing is sent (`refused-landed`, counted once). When the built-in watch or the next start noticed it first, that fact stays in the journal and **the next press is stopped once** and told (with the 20 lines above as they are, without `onChange`; ACCEPTANCE-RC3 #1). When the person presses again **right away**, the earlier transaction may still be on its way to a block: the new request is proved as always, and right before it is sent the earlier one is asked about until 30 s have passed since the refusal (ACCEPTANCE-RC3 #2; 13 to 23 s to become visible on a devnet). A real refusal costs the rest of that time and no more. If it lands even later and both may have landed, a person gets `double-landing`.
8. **When the wallet never answers `submitTx`**, a transaction that shows up on the chain is still saved and the call ends ([INVARIANTS](INVARIANTS.md) I49, Korean). Other tabs can settle that request while it waits.

## What it does not protect

1. **Deploying is not guarded.** `deployContract(cg.providers, …)` keeps the signing key and first state in the vault, but a cut during the deploy is as with the plain SDK.
2. **The device secret gives no protection against code or people on this device.** Clearing browser data removes the private state, the journal and the secret together. The start path has no backup (`@proof-kit/call-guard/portable` exists, wired by hand). Private windows are cleared on close; Safari can clear storage of sites not used for a while.
3. **Private state already in another store (e.g. the app's own `levelPrivateStateProvider`) is not moved.** The start path shows `state-missing` for it.
4. **A person's decision is not made for them.** Only a sentence is shown; choosing (`cg.guard.resolve`) is outside the start path. So are `device-secret-changed` and a `store-other-network` whose network no longer exists (a re-created testnet): do not clear the store; start with another `name` and import a backup, or use `archive()` and `rebaseNetwork()` of `cg.vault`.
5. Calling `joinAsNew()` without the person's "I am new" removes protection 4: someone with an earlier device starts over with a new secret and cannot use the old one.
6. On an account switch, call `startCallGuard` again for that account. Several circuits in one transaction are not sent (`not-sent`).
7. **`sendAgain: true` after a wallet refusal holds on this device and this journal only.** 0.1.1-rc2 adversarial review (2026-12-22) item 1 (after the wallet answers "rejected" the request can still land) is fixed in S8 (`wallet-refused` instead of `not-sent`). Sent again from another device, another tool or a cleared journal, the earlier request cannot be asked about and both may land. A `{ code: 'Rejected' }` without `type` (not a real DApp connector error) is not read as a refusal: `checking` (wait, `sendAgain: false`). An app that knows nothing was sent throws `NotSentError`. With the same journal too, a refused request that lands more than 30 s after the refusal can land together with the next one (`double-landing`; measured numbers: limit 21 in README.en.md).
8. **After a reload it cannot tell whether a press is "the same request again".** Someone who saw `sendAgain: false`, reloads and presses again is told about the earlier request (`cg.recovered` or `earlier`), but the new one is sent too. What must not happen twice has to be stopped by the contract (a nullifier, for example).
9. **A wallet that does not answer while proving or balancing** leaves that call unfinished. Nothing was sent, so nothing is lost; a reload settles it as `did-not-land`.

## Tests

| Test | What | Result |
|---|---|---|
| `node test/start.unit.ts` | one process; fake chain, wallet, SDK and `findDeployedContract` (same order as 6.0.0). Option checks, wiring, N1 (an empty device's `join` refused, nothing written; `joinAsNew` once, never over a stored state), one advice per result (9 outcomes × 2 languages), landed, not sent, cut then reload, pending, second call refused, expired, value error, `conflict`, a start that fails (`StartError`: locked wallet, changed secret, no storage), 12 kinds of `join` failure (each with its own advice), an address with no contract, another network's store (F9), four wallet refusals (refused before relaying → the next call goes, after TTL `refused-gone`; refused after relaying and landed → `refused-landed`; pressed again → `already-done`, not sent; both landed → `double-landing`), a wallet that never answers (landed → `ok`; not visible → `checking` with the sentence about the wallet, saved later), pressing again right after `sendAgain: false` (stopped once; another circuit or a reload: sent) | 25/25 (with this page's code line count and type check, `test/logs/start-unit.txt`) |
| `node test/start.kill.ts` | child processes (Level store on disk, file journal, fake chain in a file). SIGKILL right after the node accepted → next start `saved`; SIGKILL while proving → `did-not-land` (`sendAgain: true`); clean exit before the block (a reload) → `checking` → after the block `saved` | 10 rounds × 3 scenes (`test/logs/start-kill.txt`; 3 by default), landed requests lost 0, counted twice 0 |

**Honest status:** both are a fake chain in Node. On a real devnet only the 12 wallet-refusal runs were done, from Node ([ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md) section 1, Korean; file journal and `classic-level`). A wallet that never answers was run on a devnet with a stand-in wallet (R5, Node). It has not run in real Chromium or Lace yet. In place of the browser's IndexedDB and Web Locks the tests pass a file journal, `memoryLocks()` and process liveness (`StartEnvironment`; a browser DApp passes none).
