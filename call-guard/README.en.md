# call-guard (0.1.1-rc3) — English summary

**It stops the moments that pass without an error, at run time, and proves it with the same tester.**

A wrapper for midnight-js 6 that makes one Midnight contract call finish the whole path **prove → submit → block → save private state**, even if the app is interrupted in the middle.
In this document an **interruption** (a "cut" in log names and code comments) means the tab closes, the process crashes or the network drops before the call is finished.
This is a short English summary. The full documentation, with every limit and every log reference, is the Korean [README.md](README.md).

Two things can go wrong when a call is interrupted, and we give them the same weight: **state is lost** (the transaction landed, the device still holds the old private state), and **the same thing lands twice without anyone knowing** (the person never heard the result and pressed again). In a test that interrupted four public apps on purpose, without call-guard, 126 of the 240 runs of the apps as they are went wrong, and 102 of those included the same thing landing twice (25 of them in an app where only that happened). The simulated person presses again soon after reopening when no result shows, so this is not how often it happens to real users (T1 under [Test evidence](#test-evidence-summary)).

Design: [DESIGN.md](DESIGN.md) · Invariants: [docs/INVARIANTS.md](docs/INVARIANTS.md) · When not to use it: [docs/WHEN-NOT.md](docs/WHEN-NOT.md) (Korean; summary below) · What we claim and what we don't: ["What is left, and its limits"](#what-is-left-and-its-limits), ["What we don't claim"](#what-we-dont-claim)

## Built by following the official guide? The start path (`@proof-kit/call-guard/start`)

For **apps built only by following the official guide** (a browser DApp that uses midnight-js's `submitCallTx`, `findDeployedContract` and private-state store as the guide shows). One function, nothing to choose, attaches the guard, the vault (the official Level store), locks between tabs, N1 (no new private state when this device holds none) and I50 (the same request, whose result nobody heard, is not sent twice without knowing).

Why we name the app and not the developer: apps that AI developers wrote from a plain task lost no state in our first study (0 of 8, see [the comparison](#comparison-with-hand-written-journals)). Human developers were not measured. So we speak only about how an app was built, not about who built it.

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';

const cg = await startCallGuard({ providers, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL }); // settles cut-off calls + watch
const voting = await cg.join({ contractAddress, privateStateId: 'voter', compiledContract });     // only opens the stored state
if (!voting.ok) show(voting.advice.text);       // e.g. this device holds no private data (nothing written)
else {
  const r = await voting.contract.callTx.vote(choice);  // instead of submitCallTx; never throws
  if (!r.ok) { show(r.advice.text); sendButton.disabled = !r.sendAgain && r.status !== 'already-done'; }
}
```

- **Pressing the same button again after a reload does not send it twice without knowing.** When the earlier request landed and nobody heard its result, the next press is stopped once and told so (`already-done`); pressed once more, it goes. Other requests are never stopped for this. What it cannot recognise (another device, cleared storage, arguments made anew at every press) is limit 8 in [docs/START.en.md](docs/START.en.md).
- Every result carries exactly one default recommendation (`advice`): something the app may do without asking (`kind: 'auto'`, look at the chain again) or one sentence to show (`kind: 'show'`). `sendAgain` is true only when sending the same request again is safe.
- Install as under "Install" below; the start path also needs the optional peer `@midnightntwrk/midnight-js-level-private-state-provider` ^6.0.0 (the vault uses it).
- The full example (20 lines), what the start path decides for you, what it protects and what it does not: [docs/START.en.md](docs/START.en.md).
- **The claim is "the same protection as a well-written hand-made implementation, without writing it". It is not measured yet (T3 under criteria v5, pending).** We do not claim "better than a hand-written implementation": T3 on 0.1.1-rc2 (any cell better than the sealed control?) found 0 better cells and FAILED ([docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md), Korean). The start path's evidence today is fake-chain tests (`test/start.unit.ts` 26/26, `test/start.kill.ts` SIGKILL and reload, 3 scenes × 10 rounds) plus 12 wallet-refusal runs from Node on a local devnet ([ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md) section 1, Korean) and the second independent acceptance round of the rc3 candidate ([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md), Korean). In that round the start path saved 5/5 interrupted calls on a local devnet and had 0 wrong in the 108 lab-grid cells inside the claim, but scene H13 (limit 24) was wrong 10/10 and a submit that never answers hung, so **the round as a whole did not pass.** The hang was fixed afterwards and checked by the fixer, not by an independent round (limit 8). It has not run in real Chromium or Lace.
- The rest of this page is the guard on its own (Node, browser) and its limits.

### Advice codes of the start path (`advice.code`)

`auto`: the app may look at the chain again with `advice.run()` without asking. `show`: show the one sentence in `advice.text`. Enable a "send again" button only where `sendAgain` is "yes". "–": `join` results, where there is no request to send.

| `advice.code` | When | `kind` | `sendAgain` |
|---|---|---|---|
| `saved` | an interrupted request was settled and saved just now; also when that request is pressed again and stopped once (`status: 'already-done'`, this one was not sent) | `show` | no |
| `not-sent` | an error before the hand-over to the node (`wasNotSent`) | `show` | yes |
| `did-not-land` | the chain proved it did not land (`dropped`) | `show` | yes |
| `checking` | sent, not known yet (`pending`, `busy`) | `auto` | no |
| `offline` | the chain cannot be asked (`offline`) | `auto` | no |
| `previous-call-open` | an earlier request on the same state is still open, so this one was not sent | `auto` | no |
| `landed-but-changed` | landed, but the saved value changed meanwhile (`conflict`) | `show` | no |
| `partly-landed` | may have succeeded only in part (`undecidable`) | `show` | no |
| `other-account` | a request of another account is open (`foreign`) | `show` | no |
| `other-network` | a request of another network is open (`foreign`) | `show` | no |
| `unreadable` | the journal cannot be read (`unreadable`) | `show` | no |
| `app-bug` | the app passed a value the journal cannot hold (`JournalValueError`); not sent | `show` | no |
| `stopped` | stopped on a broken invariant (`InvariantError`) | `show` | no |
| `unknown` | an error after which it is not known whether it was sent | `auto` | no |
| `wallet-refused` | the wallet said it refused (`WalletRefusedError`), or it is locked while the earlier request is being sent on (`hand-over-refused`: open it and press again, the same transaction goes) | `show` | yes |
| `refused-landed` | a request the wallet said it refused landed after all and is saved | `show` | no |
| `refused-gone` | an earlier refused request never landed; the one after it stands | `show` | no |
| `double-landing` | the refused request and the one after it may both have landed | `show` | no |
| `state-missing` | `join`: this device holds no state (none is created) | `show` | – |
| `store-other-network` | the store belongs to another network (`VaultNetworkError`): `join` and `joinAsNew` do not open it, and a call stops before proving when the network changed after opening (nothing sent). Also the reason a call already sent could not be saved | `show` | no |
| `join-failed` | `join`, `joinAsNew`: connecting failed for another reason | `show` | – |
| `state-mismatch` | `join`: the stored state does not fit the contract on chain (`VaultStateMismatchError`) | `show` | – |
| `wrong-contract` | no contract at that address, or it does not fit the app | `show` | – |
| `changed-elsewhere` | another tab has just changed the store (`VaultRaceError`) | `show` | yes |
| `network-down` | the network, wallet or proof server could not be reached before anything was sent | `show` | yes |
| `app-config` | the app is set up wrongly (`VaultConfigError` and the like); trying again changes nothing | `show` | no |
| `signing-keys-off` | the vault keeps no signing keys (`VaultSigningKeysOffError`) | `show` | no |
| `wallet-locked` | the wallet is locked or disconnected (also as `StartError` from `startCallGuard`) | `show` | yes |
| `device-secret-changed` | the device secret changed: what is stored cannot be opened | `show` | no |
| `storage-unavailable` | nothing can be stored in this window (private window, quota) | `show` | no |
| `start-failed` | `startCallGuard` could not start for another reason (`StartError`) | `show` | – |

## The gap it fills

midnight-js `submitTx` saves the new private state only **after** it has seen the transaction land in a block. If the tab closes, the process dies or the connection drops after the transaction was handed to the wallet but before that save, the transaction is on chain while the device still holds the old private state. Later calls from that stale state keep failing; in a voting DApp, the vote is lost. (The SDK docs say so: "Private state updates are NOT stored".) Plain-SDK control records: `test/logs/devnet-F5.txt` (local devnet) and `test/logs/lab-grid-summary.txt` section 5 (a) (fake chain, 15/15 after-hand-off cells lost). Four public apps, interrupted on purpose on a local devnet without call-guard, also went wrong in 126 of 240 runs (state lost, or the same action landed twice; T1 under [Test evidence](#test-evidence-summary)).

The window is not short. On Preview (testkit wallet, 5 uninterrupted runs) it was **≈21.5 s median from hand-off to the wallet to save, and ≈0.4 s from the wallet's submit call returning to save** (the time the Midnight node accepted the transaction was not recorded). Most of the 21.5 s is waiting for the wallet's submit call to return. On a local devnet (browser test) submit → saved was about 1 s.

midnight-js issue #807 (Durable Transactions) covers this problem and is still open (checked 2026-12-20: no linked PR, not in v6.0.0 release notes). call-guard is an implementation of what #807 describes. **If the official SDK absorbs this, use the official feature.**

How it works, in one line: before proving, the new private state is written AES-256-GCM-encrypted to a journal; right **before** submitting, the transaction id and TTL are written; after an interruption, `reconcile()` asks the indexer and saves the state only when the chain proves the call landed.

## Install

Not published to npm yet. Build a tarball from the repository and install it. Building inside the repo creates `node_modules/` and `dist/` there (both git-ignored), so copy the package folder first if you want to keep the repo clean.

```sh
cp -r /path/to/krkrk/call-guard /tmp/call-guard-build   # use the absolute path of your clone
cd /tmp/call-guard-build
npm install                                   # build tools (tsc etc.); an npm audit warning here is harmless
npm pack --pack-destination /tmp              # prepack builds dist/ and writes /tmp/proof-kit-call-guard-0.1.1-rc3.tgz
cd <your DApp folder> && npm install /tmp/proof-kit-call-guard-0.1.1-rc3.tgz   # npm creates package.json if the folder has none
```

- Import name is `@proof-kit/call-guard` (the file name `proof-kit-call-guard` is npm's rendering of it).
- Requires Node 22.18 or later. Peer dependencies: `@midnightntwrk/midnight-js-contracts` ^6.0.0 and `@midnightntwrk/ledger-v9` (npm 7+ installs them automatically). Only midnight-js 6.0.x was tested.
- Check an install (read-only): `CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <journal dir>` (`CALL_GUARD_PASSWORD` is the journal password, needed to decrypt entries; with no journal folder it only says so and creates nothing)

## Try it without the SDK

No wallet, proof server or indexer needed: this shows "interruption after submit → rerun → `stored`" with the package alone. Save it as `try-call-guard.mjs` in the folder where you installed the package. The fake chain, providers and SDK below are everything call-guard actually calls. (Same code as the Korean README; only comments and printed labels are translated.)

```js
// try-call-guard.mjs: run call-guard alone, without midnight-js.
//   node try-call-guard.mjs cut   # call → kill the process right after the Midnight node accepted the tx (the interruption)
//   node try-call-guard.mjs       # rerun → reconcile() asks the chain and saves the new state (stored)
//   node try-call-guard.mjs call  # call without an interruption: callTx returns { txId, status, blockHeight, journal, cleanup, result, private, public }
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createCallGuard, FileJournalStore } from '@proof-kit/call-guard';

const load = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {});
const save = (f, v) => writeFileSync(f, JSON.stringify(v));
const mode = process.argv[2];

// 1) Fake chain (ChainReader). Transactions the fake Midnight node accepted live in fake-chain.json; it answers like an indexer.
const chain = {
  async genesis() { return 'fake-genesis'; },                       // network name (the real one is the block-0 hash)
  async observe(txIds) {                                            // must throw if it cannot answer
    const landed = load('fake-chain.json');
    const id = txIds.find((t) => landed[t]);
    return {
      time: new Date(),                                             // chain time (the real one is the head block time)
      network: 'fake-genesis',
      found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: landed[id] } : null, // null = an explicit "not there"
    };
  },
};

// 2) providers. call-guard calls only these two directly (the rest is passed through to the SDK).
const providers = {
  privateStateProvider: {                                           // forContract(addr) is used if present
    async get(id) { return load('fake-state.json')[id] ?? null; },
    async set(id, v) { const s = load('fake-state.json'); s[id] = v; save('fake-state.json', s); },
  },
  midnightProvider: {
    async submitTx(tx) {                                            // the fake Midnight node accepts it and puts it in a block at once
      const landed = load('fake-chain.json');
      landed[tx.id] = Object.keys(landed).length + 1;
      save('fake-chain.json', landed);
      if (mode === 'cut') { console.log('node accepted the tx → cutting the process here'); process.exit(1); }
      return tx.id;
    },
  },
};

// 3) Fake SDK (the sdk option of createCallGuard). For real, call-guard loads midnight-js-contracts + ledger-v9 itself.
const sdk = {
  async createUnprovenCallTx(_providers, o) {                       // unproven tx + new private state
    const cur = (await providers.privateStateProvider.get(o.privateStateId)) ?? { votes: 0 };
    return { private: { nextPrivateState: { votes: cur.votes + 1 },
      unprovenTx: { id: randomBytes(32).toString('hex'), ttl: Date.now() + 600_000 } } }; // ttl: time in ms (now + 10 min)
  },
  async submitTxAsync(p, o) { return p.midnightProvider.submitTx(o.unprovenTx); }, // proving and signing skipped
  inspect: (tx) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }),         // tx id (hex) and TTL (ms)
};

const guard = createCallGuard(providers, {
  journal: new FileJournalStore('./journal', 'demo-password-123'), // password of 12+ characters
  chain,                                                            // for real: indexerUri: '<indexer GraphQL v4 URL>'
  sdk,                                                              // for real: leave it out
});

console.log('reconcile:', (await guard.reconcile()).map((r) => `${r.outcome} (${r.detail})`));
if (mode) console.log('callTx:', await guard.callTx({ contractAddress: 'c1', privateStateId: 'ps1', circuitId: 'vote', args: [] }));
console.log('private state:', await providers.privateStateProvider.get('ps1'), '/ journal:', (await guard.pending()).entries.length, 'entries');
```

Output (0.1.1-rc3 package tarball installed in a fresh folder by `node test/pack/smoke.mjs`, Node 22.23; the `callTx:` line is shortened to one line and `txId` differs each run):

```text
$ node try-call-guard.mjs cut
reconcile: []
node accepted the tx → cutting the process here
$ node try-call-guard.mjs
reconcile: [ 'stored (landed in block 1; saved)' ]
private state: { votes: 1 } / journal: 0 entries
$ node try-call-guard.mjs call
reconcile: []
callTx: { txId: '…', status: 'SucceedEntirely', blockHeight: 2, journal: 'removed', cleanup: [], result: undefined, private: { result: undefined, nextPrivateState: { votes: 2 } }, public: { txId: '…', status: 'SucceedEntirely', blockHeight: 2 } }
private state: { votes: 2 } / journal: 0 entries
```

The first run dies after the transaction reached the "chain" but before the save; on this fake chain, without a journal, `votes: 1` is lost here (the plain SDK also saves only after it sees the call land). The rerun matches journal and chain and ends `stored`. To start over, delete `journal/`, `fake-chain.json` and `fake-state.json`.

### Other outcomes: `dropped`, `pending`, `offline`

Each is a one-line edit to the file above; start over (delete the three files) before each.

- **`dropped`, interrupted before the transaction reached the node.** Make the first statement of the fake SDK's `submitTxAsync` `if (mode === 'precut') process.exit(1);`, then run `node try-call-guard.mjs precut` and `node try-call-guard.mjs`. Result: `reconcile: [ 'dropped (never handed to the node)' ]`, private state `null`, journal 0 entries.
- **`pending`, then `dropped`, interrupted while handing the transaction over.** Make the first statement of the fake `submitTx` `if (mode === 'lost') process.exit(1);` (the process dies after the journal recorded the transaction id, but the node never got it). `node try-call-guard.mjs lost` then `node try-call-guard.mjs` gives `pending (not on chain yet; it can still land until …)` and keeps the journal entry: call-guard decides `dropped` only after chain time passes the transaction's TTL (10 min in this example) plus the margin (120 s). To skip the wait, move the fake chain's clock forward: in `chain.observe` change `time: new Date()` to `time: new Date(Date.now() + (process.env.LATER ? 3_600_000 : 0))` and run `LATER=1 node try-call-guard.mjs`. Result: `dropped (… past its TTL … (+120 s): it can no longer land)`, journal 0 entries.
- **`offline`, the chain cannot be reached.** Make the first statement of `chain.observe` `if (process.env.DOWN) throw new Error('fetch failed');`, then run `node try-call-guard.mjs cut` and `DOWN=1 node try-call-guard.mjs`. Result: `reconcile: [ 'offline (no answer from the chain: fetch failed)' ]`, journal 1 entry kept. Run `node try-call-guard.mjs` without `DOWN` and it ends `stored`.

These were run from the installed tarball (`test/logs/try-variants-en-0.1.0.txt`). The Korean README also has a table mapping each fake to its real counterpart (Korean).

## Adopting it with the real SDK (Node)

Preconditions:

- Pass `indexerUri`, the indexer's GraphQL v4 URL: call-guard asks it whether the transaction landed and reads chain time from it (or pass your own `chain`).
- Set `providers.config.ttlSeconds`, the transaction's time-to-live: after it (plus the margin) a transaction not on chain can no longer land, so call-guard can decide `dropped`. Keep it short (e.g. 600) so an interrupted call is settled within minutes rather than staying `pending`. The TTL bounds only `pending`: an `offline` entry (chain unreachable) blocks the next call on that state until the connection is back, and `conflict` / `undecidable` until a person decides. For circuits with a deadline (vote reveal, auction close), keep TTL + margin shorter than the time left before the deadline.
- Keep private state as plain values (no `Map`, `Set`, `Date`, class instances, `Buffer`; otherwise `callTx` throws `JournalValueError` before sending anything).
- Pass `scope` if more than one account can see the same journal. The wallet, the submitter (`midnightProvider`) and the private-state store must all be bound to that account: **on an account switch, create new providers and a new guard.** If a store or submitter follows the wallet's current account instead, also pass `scopeNow` (returns the current account): then nothing is read or written while another account is current (`foreign`), and a call whose account changed while proving is not submitted (`NotSentError`).

The margin after the TTL is the `ttlMarginMs` option of `createCallGuard` (default 120 000 ms); `waitMs` (default 120 000 ms) bounds how long `callTx` waits, counted from the moment the bytes were **handed to the wallet**. The chain is watched all that time, whatever the wallet does (I49); when the wallet answers "accepted", `waitMs` starts again from there.

```ts
import { createCallGuard, FileJournalStore, PendingCallError, RefusedCallLandedError, WalletRefusedError, CallNotStoredError, InvariantError, wasNotSent } from '@proof-kit/call-guard';

const providers = { /* your existing midnight-js providers */ config: { networkId: 'preview', ttlSeconds: 600 } };
const guard = createCallGuard(providers, {
  journal: new FileJournalStore('./call-guard-journal', password), // 12+ characters
  indexerUri: 'https://indexer.preview.midnight.network/api/v4/graphql',
});

await guard.reconcile(); // once at start-up: settle calls interrupted last time

try {
  const found = await guard.callTx({ compiledContract, contractAddress, circuitId, privateStateId, args }); // instead of submitCallTx
  // { txId, status: 'SucceedEntirely', blockHeight, journal, cleanup, result, private, public }, returned only after the new private state is saved
  if (found.journal !== 'removed' || found.cleanup.length) log(found.journal, found.cleanup); // saved; only the journal clean-up is unfinished: the next reconcile() does it
} catch (e) {
  if (e instanceof RefusedCallLandedError) showDone(e.settled);                   // not sent: an earlier call the wallet said it refused landed after all (done; do not repeat)
  else if (e instanceof PendingCallError) showBusy(e.message, e.settled);          // not sent: another call on the same state is open (e.settled: what settling it once gave)
  else if (e instanceof CallNotStoredError) showPending(e.outcome, e.retryAfterMs); // handed to the Midnight node, not saved yet; the journal keeps it
  else if (e instanceof InvariantError) throw e;                                    // call-guard bug: stops, deletes nothing
  else if (e instanceof WalletRefusedError) showRefused(e);                         // the wallet said it refused (e.cause.code 'Rejected'); entry kept as e.refusedEntry; the same guard checks it before a new send. wasRefused(e) tells it apart too (wasNotSent is false)
  else if (wasNotSent(e)) showNotSent(e);                                           // known not to have reached the node: a new request is fine
  else showCheckAgain(e);                                                           // unknown whether it was handed over: no new request, reconcile() only
}
```

- **Offer a new request only when `wasNotSent(e)` is true, when the result is `dropped`, or, with the same guard, when `wasRefused(e)` is true.** **The exception is `RefusedCallLandedError`:** this call was not sent, so `wasNotSent` is true, but the earlier transaction did land; show "already done", do not offer a new request. `wasNotSent` marks only errors thrown before this call's bytes reached the node (`PendingCallError`, `CoinConflictError`, `JournalValueError`, `JournalUnreadableError`, and any other error before the hand-over, wrapped as `NotSentError` with the original in `e.cause`). The wallet **explicitly refusing** inside `midnightProvider.submitTx` (`type: 'DAppConnectorAPIError'` with `code` `Rejected` or `PermissionRejected`) is a `WalletRefusedError`: **not a `NotSentError`, `wasNotSent(e)` is false and `wasRefused(e)` is true**. A wallet can say "refused" **after** relaying the bytes, so the entry is **kept**, marked `refused`, as `e.refusedEntry`, settled from the chain until TTL + margin (`e.settlesAfter`) and never sent again (I47). It does not block the next call: the same guard's next `callTx` / `open()` asks the chain about it first and, if it landed, sends nothing and throws `RefusedCallLandedError` (a `PendingCallError` subclass; `settled` is usually `stored`). Right after a refusal the earlier transaction may not show yet, so before the new bytes go it is asked about until 30 s (`refusedSettleMs`) have passed since the refusal. So "fine to try again" holds **only with the same journal** (another device or a cleared journal has no such check). The wallet's error is `e.cause` (you can say "you cancelled"). A wallet that signals a refusal in another shape: throw `NotSentError` from your own `submitTx`. A `{ code: 'Rejected' }` without `type` is not read as a refusal: it is ambiguous (`CallNotStoredError`, `pending`, with `cause`) and waits until TTL + margin; an app that knows nothing was sent throws `NotSentError`. A wallet error that may have reached the node (`Disconnected`, `InternalError`, `InvalidRequest`, a transport error) is a `CallNotStoredError` (`pending` etc.) with that error as `e.cause` and `e.settlesAfter` saying how long it can last (`watch()` settles it then). `CallNotStoredError` and `InvariantError` are never marked. On a `CallNotStoredError`, `retryAfterMs` is at most 30 s for a fresh call whose journaled bytes can be sent again (else until TTL + margin; `settlesAfter` says how long it can last), and `e.fault` names the error that stopped a settle (e.g. `VaultNetworkError`: `offline`, but waiting does not help). After anything else, run `reconcile()` again.
- `journal` on the result says what happened to the journal entry: `removed`, `kept` (removing failed and it was read back) or `unknown` (not confirmed). All three are `stored`: the state is saved. On a `CallNotStoredError`, `e.journal` is `kept` only when the entry was read back, else `unknown` (e.g. the journal folder was deleted; the reason is in `detail`, and without the entry `reconcile()` cannot settle it either). `cleanup` lists clean-up steps that failed afterwards (a lock release); it never changes the result.

```ts
// Browser: one function builds everything for one account; call it again on an account switch.
import { createCallGuard, IndexedDbJournalStore } from '@proof-kit/call-guard/browser';

async function connect(account) {
  const providers = await makeProviders(account); // your code: walletProvider, midnightProvider, privateStateProvider bound to this account
  const guard = createCallGuard(providers, {
    journal: new IndexedDbJournalStore('my-dapp', password),
    indexerUri: INDEXER_GRAPHQL_URL,
    scope: providers.walletProvider.getCoinPublicKey(),
  });
  // if the app has open flow intents, await flow.resume(key) BEFORE reconcile()/watch() below (see flow/README.md)
  await guard.reconcile();
  return { providers, guard };
}
```

Browser: import from `@proof-kit/call-guard/browser` (as in `connect()` above). Needs a secure context (https or localhost). The IndexedDB journal can be wiped by the browser (private windows on close, Safari after a period of disuse, storage pressure); call-guard does not call `navigator.storage.persist()`. App follow-up work after a save (caches, "my history" lists) is not redone by `reconcile()`: recompute it from the private state or make it idempotent. In the voting DApp we adopted 0.1.0 in, the real `git diff` was 15 source lines added, 3 removed (plus 1 line in `package.json`); the 0.1.1 form adds the `wasNotSent` branch and `scope` (not re-measured). With `guard.wrap()` (B bundle) a DApp that calls the deployed handle's `callTx.x(...)` keeps its call sites: one call site is still 15 added / 1 removed by hand count, each further one 0 (`test/pack/ADOPT.md`).

## Added in the B bundle (`3d364e0`, version still 0.1.1-rc1)

Additions only; the API above is unchanged. At the time it was checked with the fake SDK only (`npm test`: ok 247, not ok 0 at `0fdcda5`; mutants X36–X48); limit 12 says where later versions ran.

- **`callTx` settles a leftover first.** If the slot of this private state holds an earlier call's entry, `callTx` settles it once exactly as `reconcile()` would (same lock, same decision table and runtime checks, one `settled` event). If that settles it away (`stored` / `dropped`, entry not `kept`), the new call goes on, built on the saved state, and carries the earlier call's result as `earlier` (R5 below). Otherwise it throws `PendingCallError` with `e.settled`: the same record `reconcile()` returns (with `storedHash` for `conflict` / `undecidable`, so `resolve()` can be called from it). A dead owner's reservation is no longer removed silently. `open()` follows the same slot rules. Calling `reconcile()` at start-up is still recommended (it covers other private states).
- **`reconcile({ deadlineMs, signal })`** never holds start-up past the deadline or the abort: entries not looked at by then are `offline` (nothing read or written; since the G fixes `journal: 'unknown'`, `reason: 'not-looked-at'`); the entry being settled at that moment is `busy` (journal `unknown`) and finishes under its lock in the background, with its own `settled` event. If the journal itself does not list in time, it throws (nothing settled).
- **`guard.watch({ onChange, onError, minMs, maxMs, offlineMs, deadlineMs, signal, target })`** calls `reconcile()` again by itself and decides nothing of its own: `pending` at its `retryAfterMs`, `offline` / `busy` after `offlineMs` (15 s), a person's outcomes (`conflict`, `undecidable`, `foreign`, `unreadable`) after `maxMs` (60 s), every delay within [`minMs` (1 s), `maxMs`]. With nothing open it idles until `callTx` leaves an entry behind (`CallNotStoredError`, `PendingCallError` with `settled`: by that result), until `callTx` is refused because another call, `reconcile` or process holds the private state (`PendingCallError` without `settled`: after `offlineMs`), until a `reconcile()` the app calls itself (portable `importBackup`'s, a start-up one) shows an entry still open (by the same rules as after a pass), or until the browser comes back online / visible. No wake-up asks sooner than `minMs`, and wake-ups only move the next pass earlier, so repeated ones still give one pass per delay. `open()` alone does not wake it (call `reconcile()` after it, as portable does, or `check()`). Returns `{ stop(), check() }`.
- **`guard.wrap(deployed, { privateStateId })`** guards the handle `findDeployedContract` / `deployContract` returned: `wrapped.callTx.vote(a, b)` runs `guard.callTx({ compiledContract, contractAddress, privateStateId, circuitId: 'vote', args: [a, b] })`. Call sites stay as they are. A handle of another ledger era is refused; pass `circuitIds` to keep the handle's unchecked-circuit refusal (G fixes). A transaction context (several calls in one tx) is refused with `NotSentError`.
- **`CallResult`** (the value of `callTx` and wrapped calls) now also has `result` (the circuit's return value), `private: { result, nextPrivateState }` (a copy of the stored state) and `public` (the SDK's public call data from building, plus `txId`, `status`, `blockHeight`). Not the finalized-tx fields call-guard does not read (`txHash`, identifiers, the tx itself).
- **`beforeSubmit` event**: sent once per call after the entry is durably `submitting` (tx ids and TTL journaled and read back) and right before the bytes go to the node's `submitTx`. Not awaited: a handler cannot hold the submit back. Named and placed like midnight-js #1746's `beforeSubmit` hook.
- **`chainTime` / `settlesAfter`** on `CallNotStoredError` and `reconcile()` results (ISO): the chain time of the answer the decision was made on, and the chain time (TTL + `ttlMarginMs`) after which a tx still not shown can no longer land. Compare them with each other, never with the device clock.
- **`guard.open(spec)`** journals a call submitted outside `callTx` (an SDK `beforeSubmit` hook, an entry carried from another device) as `callTx` journals its own: `{ contractAddress, privateStateId, circuitId, txIds, ttl, nextPrivateState, prevPrivateState? | prevHash?, phase?: 'submitting' | 'submitted', id?, era? }`. Same slot rules; the same `id` with the same content already in the slot gives `opened: false`. If `open()` throws, do not submit (every error it throws except `InvariantError` is `wasNotSent`). TTL in milliseconds and the `submitted` base: see the G fixes below.
- **Ledger era (`era`) on entries, invariant I37.** Each new entry records the ledger era its SDK builds for (`Sdk.era`, default `'v9'`); entries without it read as `'v9'`. A submitted entry of another era than the guard's is never dropped on an empty answer or `FailEntirely` past TTL + margin: it is kept as `undecidable` (an answer read across eras is no proof that it did not land); landings still settle. Way out: `discard(key, { id, force: true, reason })` while the chain shows no landing, and (G fixes, I38) only once chain time is past TTL + margin. Before moving the app to a new ledger era, `reconcile()` with the old SDK until `pending()` is empty.
- **`@proof-kit/call-guard/seal`** exports the journal's own envelope and codec (`seal`, `unseal`, `deriveKey`, `newSalt`, `PBKDF2_ITERATIONS`, `encode`, `decode`) for packages that must write the same bytes; a box sealed here opens in a `FileJournalStore` / `IndexedDbJournalStore` with the same key.

## Fable review G fixes (`39b1e63`, `ada94e7`, version still 0.1.1-rc1)

Fixes for the four must-fix items and the code-level recommendations of the Fable review G (`docs/FABLE-REVIEW-G.md` in the repository, Korean); conditions I38–I46 in [docs/INVARIANTS.md](docs/INVARIANTS.md). Checked with the fake SDK only (`npm test`: ok 325, not ok 0 at `e1bf292`); the 30 000-run model (0 violations) and the full mutation run (12/12 named, 73/73 extra with X49–X65) were re-run by the coordinator at `934b23a` (no log file in the repo).

- **`open()` rules (I42).** `ttl` is epoch **milliseconds** (or a `Date` / ISO string): a TTL before 2001-09-09 (epoch ms < 1e12) is refused whatever its form, since it is almost surely seconds read as milliseconds (1970), and it is never multiplied for you; pass `new Date(seconds * 1000)`. `phase: 'submitted'` needs `prevHash` or `prevPrivateState` (the state the carried call was built on); without either it is refused, because "the stored state now" would let an older candidate overwrite a newer state. The same `id` is "the same call" (`opened: false`) only with the same content (sent phase, every tx id, TTL, candidate hash, era, network, and starting-state hash when given); anything else is another call and goes the slot way (settled first; `PendingCallError` if still open). New `era?` carries a moved entry's ledger era (default: this guard's).
- **Force discard across eras (I38).** An entry kept only because it was written for another ledger era (I37) can be force-discarded only once chain time is past its TTL + margin with no landing shown, exactly when `reconcile()` calls it `undecidable` (`reason: 'cross-era'`); before that it can still land and the discard is refused ("can still land"). `PendingCallError` then points to `discard(key, { id, force: true, reason })`, not `resolve()`.
- **Deadlines (I40).** Entries `reconcile({ deadlineMs, signal })` did not look at are `offline` with `journal: 'unknown'` (was `'kept'`) and `reason: 'not-looked-at'`. An `InvariantError` in a settle that went on in the background is sent as a `warning` event (`code: 'invariant'`) and to running watches' `onError`; one in the foreground is thrown after every entry was tried, with the pass's results in `err.results` (`watch` hands them to `onChange` first).
- **`callTx`.** Never throws after the state is stored (also with an `undefined` candidate, I44). A second `submitTx` from the SDK within one call is refused (one hand-over, one `beforeSubmit`, I45). This run's own pre-submit leftover is dropped at once instead of blocking for `maxBuildMs`.
- **`wrap(deployed, { privateStateId, circuitIds? })` (I43).** Refuses a handle of another ledger era (e.g. a v8 handle). `wrap` never calls the handle's own functions, so `findDeployedContract({ circuitIds })`'s refusal of unchecked circuits is not seen: pass the same `circuitIds` and other circuits are refused with `NotSentError`.
- **Era fixed at creation (I46).** The guard's era is read once from `sdk.era` (default `'v9'`); a later change is not seen, create a new guard.
- **`discard(key, { id, storedHash? })`.** `storedHash` is optional; when given it is compared with the stored state under the lock (`StaleDecisionError` if it changed).
- **`reason` (`SettleReason`)** on `reconcile()` results, `CallNotStoredError` and `settled` events: a stable machine-readable why, so a screen can tell apart outcomes that share a name without parsing `detail`: `fail-entirely-until-ttl` (pending: FailEntirely, but the same bytes may still land until `settlesAfter`; not final, no new request), `not-on-chain` (pending), `refused-landed` (stored: a call the wallet said it refused landed and is saved; `journal: 'kept'` until the user has been told, see below), `refused-until-ttl` (pending, S8: an entry the wallet said it refused, not on chain yet; it does not block the next call), `resent` (pending, S8 I47: the journaled bytes were sent again, unchanged; never for an entry with `refused` or `noResend`), `hand-over-refused` (pending, I47: the wallet refused the last hand-over after the call had ended, e.g. it is locked; the next press sends the same bytes on), `landed-untold` (stored, I50, only with `holdUntold`, which the start path sets: it landed and is saved, and nobody was told by the press that awaited it; `journal: 'kept'`), `no-wallet-answer` (pending, I49, only from `callTx`: the wallet was handed the bytes and has not answered within `waitMs`, and the chain does not show them; they may be on their way, or the wallet may still be asking the person, so say "please check your wallet"; `reconcile()` says `not-on-chain` after that), `fail-entirely`, `expired`, `never-sent` (dropped), `fail-fallible`, `cross-era`, `no-tx-ids-or-ttl` (undecidable), `double-landing` (conflict, S8: a refused call and a later call that went past it may both have landed; a person decides, `drop` needs `allowLanded`), `not-looked-at`, `invariant` (offline). Absent where the outcome has one meaning (another `stored`, `busy`, `foreign`, `unreadable`, a `conflict` other than `double-landing`, `offline` from a chain or store that did not answer). The `warning` event's `code` is now `'hold-release-failed'` or `'invariant'`.
- **Not supported: Node `worker_threads`.** Two workers of one process using one file journal see each other as "same pid, other run = dead owner" and can break a live worker's lock. Use a guard from one thread only.

## S8 fixes (0.1.1-rc3): wallet refusal, resending the same bytes, a pruned indexer

Fixes from the adversarial review (2026-12-22) and the T3 result; the sentences and tests are the "S8" lines of I14, I35, I42 and I47 in [docs/INVARIANTS.md](docs/INVARIANTS.md) and [docs/gate3/ACCEPT-S8.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-S8.md) (Korean).

- **A wallet refusal keeps its entry (I35)**: `WalletRefusedError` / `RefusedCallLandedError` above. The next call asks the chain about the refused entry before taking the slot and again right before its bytes go; if it is still not on chain, the entry is moved aside to `<slot key>.r.<id>` (`sideKey`, `isSideKey`, `lockKeyOf`; `entry.slot` holds the slot key) and the new call goes. Aside entries show in `pending()`, `reconcile()` and `settled` events. The refusal in `callTx` itself sends no `settled` event (only `journal`, `beforeSubmit`); when the entry settles later (`reconcile()`, `watch()`, the next `callTx`) its `settled` carries `entry.refused`, and `outcome: 'stored'` there means "it went through after all": a screen must not say "try again".
- **Both landing goes to a person (I35 8).** If a refused call was in fact relayed and a later call that went past it lands too, `passedBy` / `passedRefused` make it `conflict` (`reason: 'double-landing'`) even when the two candidates are equal. `resolve()` decides; `drop` needs `allowLanded`.
- **The same bytes are sent again (I47).** The bytes handed to the node (`tx`, `Sdk.txBytes`) are journaled with the `submitting` write. If none of a cut-off call's ids is on chain before TTL, `reconcile()` and the B1 slot settle hand the same bytes over again (`reason: 'resent'`, at most 3 times, never rebuilt or re-proved, never for a refused entry). If the wallet refuses such a resend, `noResend` is journaled, not `refused` (R5); the next press sends the same bytes on (R7).
- **A pruned indexer (I14).** An indexer with a head but no block 1 gets nothing sent (`NotSentError`: "Point indexerUri at an indexer with the whole chain"). Entries sent before are never dropped on its "absent" (`offline`); past TTL + margin, `discard(key, { id, force: true, reason })` is the way out.
- **A TTL in seconds is refused (I42)** in `callTx` too: `< 1e12` from `sdk.inspect` is a `NotSentError` before `submitting` is written.
- **Node refusal narrowed (I35 7).** What the error text calls a node refusal is "Invalid Transaction" or a `1010:` code, only without transport words (timeout, ECONN, ETIMEDOUT, socket, network, disconnect).
- **Journal entries have 27 fields**: `refused`, `landed`, `slot`, `tx`, `resent`, `passedBy`, `passedRefused`, in R5 `noResend` and in R7 `req` were added ([docs/JOURNAL-FORMAT.md](docs/JOURNAL-FORMAT.md)); older entries read as before.
- **The tools next to it followed (FIX12).** ui shows `WalletRefusedError` (`not-sent.wallet-refused`: may send, "the earlier request is checked first") apart from `RefusedCallLandedError` (`done.refused-landed`) and turns a `stored` with `entry.refused` into "it went through after all". The start path gives `wallet-refused`, `refused-landed`, `refused-gone` and `double-landing` advice ([docs/START.en.md](docs/START.en.md)). flow never takes a wallet refusal as "not sent" evidence, hands it to a person and resends only through `guard.callTx`. portable does not move entries with S8 marks or keys with an aside entry (a clear refusal, [docs/BACKUP-FORMAT.md](docs/BACKUP-FORMAT.md) section 5, Korean).

## Fixes after the independent acceptance (0.1.1-rc3): pressing again, the marker, a store of another network

What the independent acceptance found in rc3 ([ACCEPTANCE-RC3](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3.md), re-measured in [ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md), both Korean). In the second independent acceptance round ([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md), Korean) the heavy failures of round 1 (silent double landing, landed with `wasNotSent=true`, `fastDrop` loss) did not come back. The round as a whole still did not pass (a submit that never answers, fixed in R5 below; limit 24; part of the E2E not run).

- **A refusal is not "not sent".** `WalletRefusedError` is not a `NotSentError`: `wasNotSent` is false, the new `wasRefused` is true.
- **Pressing again right after a refusal waits for the earlier transaction (`refusedSettleMs`, default 30 s).** The new request is proved as always; right before its bytes go, the refused ids are asked about until this long has passed since the refusal. Seen: nothing is sent, `RefusedCallLandedError`. No answer from the chain at the end: `NotSentError`. 0 turns it off. What remains is limit 21.
- **A refused call that landed stays as a marker until the user knows.** `reconcile()` gives `outcome: 'stored'`, `reason: 'refused-landed'`, `journal: 'kept'`: the state is saved and the entry stays (`entry.landed`), also across a reload. The next `callTx` / `open()` stops once with `RefusedCallLandedError` and removes it. If the app told the user itself, `guard.acknowledge(key, { id })` removes it; call it once a person has seen it, never straight from `onChange` (start path: the advice's `acknowledge()`). `doctor` says "saved, the app has not told the user yet". The marker does not keep the state out of a backup.
- **The option that deleted an entry on a node's `1010` is gone.** A copy of a transaction already in a block gets `1010` too, so it lost landed states. Passing it makes `createCallGuard` throw with the reason.
- **Told once.** A page that died while a refused call was moved aside left two entries of that call; `acknowledge()` or the next press now clears both markers. And `open()` no longer leaves its own entry when it throws because the state of an earlier refused call could not be saved (that never-sent call was watched to its TTL). The random model found both.
- **Nothing is sent with a store of another network (I48).** `callTx` and `open()` call `privateStateProvider.checkNetwork?.()` (the vault has it) before anything is journaled or proved, and so does sending a cut-off call again. If it throws, nothing is sent: `NotSentError` with that error as `cause`. A store without the method is not asked.
- **`StartError`.** `startCallGuard()` throws it with one `advice` (`wallet-locked`, `device-secret-changed`, `storage-unavailable`, `start-failed`, ...).
- **The journal password opens in either Unicode form (NFC, NFD).** Entries are sealed with the password as typed; the other form is tried only to read. Older journals open as before. An envelope naming another `kdf` or `it` is reported as "unsupported journal envelope", not as a wrong password.
- **`JournalValueError.path` never holds an object's key names** (they can be secret): `nextPrivateState{#1}[0]` is the first item under the object's first key (`Object.keys(state)[0]`). Every error class has its own `name`.

## R5 fixes (0.1.1-rc3): a wallet that never answers

Fixes N1 of [ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md) (Korean): when the wallet's `submitTx` never answered, `callTx` did not end although the transaction landed, and every tab saw `busy`. The sentences and tests are I49 and the "R5" lines of I14, I18 and I35 in [docs/INVARIANTS.md](docs/INVARIANTS.md).

- **The call ends without the wallet's answer (I49).** After the hand-over the chain is watched too: once the transaction shows, the state is saved and the call returns (there may be no `submitted` event then). If it does not show, the call ends after `waitMs` with `pending`, `reason: 'no-wallet-answer'`. A late answer sends and saves nothing.
- **The private state's lock is let go while waiting (I18).** Another tab's `reconcile()` sees a call that waits for its block as `pending`, not `busy`, and saves it if it landed. A separate call lock is held for the whole call, so a new press in another tab is still refused at once (`PendingCallError`). A `hold` or `withLock` of your own must return `null` / `BUSY` at once when taken, never wait.
- **`earlier`.** A call that settled an earlier one out of its slot carries that result as `CallResult.earlier` (also on the error, and on the result of `open()`). `earlier.outcome` `stored` means **both** calls landed.
- **`stopAfterLanded(earlier, { circuitId, sameRequest? })` (guard option).** Asked when the earlier call landed and was saved. Return `true` and the new call is not sent: `PendingCallError` with the earlier call as `settled`. Without it the new call goes. `sameRequest` says whether it is the same request (R7). The start path uses `holdUntold` below instead.
- **A refusal nobody was told is not `refused` (I35).** A refused resend, or a refusal that comes after the call ended, is `noResend`. If that transaction lands, the person's next action is not stopped with `RefusedCallLandedError`.
- **Nothing is sent on a network without block 1 yet (I14)**: `NotSentError`.

## R7 fixes (0.1.1-rc3): the same request after a reload, a locked wallet

The sentences and tests are I50, I47 and the "R7" lines of I13, I18 and I35 in [docs/INVARIANTS.md](docs/INVARIANTS.md) (Korean).

- **`holdUntold` (guard option, off by default, on in the start path; I50).** When a cut-off call landed and the press that made it never got its result, its entry stays as a marker (`reason: 'landed-untold'`, `journal: 'kept'`). The next `callTx` / `open({ args })` of the **same request** (circuit and arguments) is stopped once: `PendingCallError` with `settled.reason` `'landed-untold'`, `wasNotSent` true. The one after it goes. Another request is never stopped for this, and one that never landed (`dropped`) can be sent again at once.
- **Only two things count as "told":** the request's own `callTx` returned its result, or the app called `guard.acknowledge(key, { id })`. A `reconcile()` result, `watch`'s `onChange` and events do not count: the guard cannot know whether a person saw them.
- **With it off, the guard still says so.** `earlier.sameRequest` tells whether the earlier call was the same request (`true`, `false`, absent when not known: older entries, arguments that cannot be compared). `earlier.outcome === 'stored' && earlier.sameRequest` means the same thing landed twice.
- **The arguments are not written down.** The journal holds a fingerprint (`req`) made with a new random key per entry. Events, errors, backups and the support bundle do not carry even that. Whoever can open the journal can still check a guess against it.
- **A locked wallet no longer blocks (I47).** When a resend, or the late answer, is a refusal, the result is `pending` with `reason: 'hand-over-refused'`. Open the wallet and press again: **the same transaction** is sent on (it used to be blocked for about 12 minutes). By itself call-guard sends on only after a refused resend, 3 times at most; a call the wallet refused itself is sent on only by a press.
- **The support bundle** carries `origin`, `slot`, `passedBy` and `passedRefused`, never `req`.

## Other surfaces

Tools built in the same repository next to the package. Since wave 5 (`dfe54ef`) they ship inside the package: entry points `./flow`, `./ui`, `./support/schema`, `./vault`, `./portable`, and one command, `npx call-guard audit|lab|doctor [--bundle]`. The `.` entry point does not load any of them (checked by the pack smoke). The package is not published to npm yet (`private: true`).

**Install:** `./vault` and `./portable` need the optional peer dependency `@midnightntwrk/midnight-js-level-private-state-provider@^6`; an app that uses them installs it (`npm i @midnightntwrk/midnight-js-level-private-state-provider@^6`). `memory-level` 3.x is a runtime dependency and comes with the package (vault's staging store).

### flow: error classes and safe retry

- A small layer on top of call-guard (`flow/`, Korean [flow/README.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/flow/README.md)): sorts errors and outcomes into retry / wait / a person decides / done; every resend goes through `guard.callTx`.
- It resends only when call-guard says "not sent" (`wasNotSent`) or the chain proved `dropped`. Intents store a hash of the private state, never the state (the same kind of value as the journal's `prevHash`).
- **Wire the guard's `onEvent` to `flow.onEvent`** (`createCallGuard(providers, { …, onEvent: (e) => flow.onEvent(e) })`): flow records its own entry id from the events, so after a cut it recognizes its own send. Without it the safe side is the same but more cases go to a person. A wallet refusal (S8) is not "not sent" evidence: flow records the refused entry id in the intent and hands it to a person; a refused call that landed (`RefusedCallLandedError`) ends the intent only when that id is the intent's own.
- Grid on the fake chain (`test/logs/flow-F1F2.txt`): 9 cut points × 10 runs, flow 90/90 chain = device, double-apply 0; a plain backoff retry double-applied in 60 cells over 6 points.
- **Honest status:** the double-apply protection comes mainly from `guard.callTx`'s slot settle (B1): with flow fed a false "not sent" it stayed at 0 as long as it went through the guard, and 20 cells double-applied when the guard was bypassed. Not run on devnet or with Lace.

### support: `doctor --bundle`

- Builds a diagnostic bundle for support requests: Node `CALL_GUARD_PASSWORD=... node support/cli.ts --journal <dir> [--indexer <url>] [--out file.json]`, browser `browserBundle()` in the repository's `support/browser.ts` (not a public entry point of the package, limit 26); both share the schema `call-guard-support/1` (`support/schema.json`).
- Opens the journal read-only and includes only `EntryInfo` (no new private state); the password only as a length class.
- `test/logs/support-unit.txt`: 24 checks, both producers validate, plaintext scan 0 over 4 markers.
- Also runs as `npx call-guard doctor --bundle --journal <dir>` (see "One command" below).
- **Honest status:** the Lace test page's export uses the new shape but was not run in a real browser.

### audit: places to check in a DApp's source

- `node audit/cli.ts <folder> [--json] [--include-tests] [--notes]` reads source files only and reports, as file:line, the patterns found by hand in DAPP-SCAN (12 repositories). Rules, false positives and misses: Korean [audit/RULES.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/audit/RULES.md).
- Results are places to check, not vulnerabilities: line-level patterns without context. No network calls.
- **Honest status:** on 3 apps outside DAPP-SCAN (midnight-examples), precision was 13.6% untuned and 31.3% (15/48) after tuning, and the tuned number is in-sample (optimistic); on a held-out example (voting) it reported 5 places, 0 true (`test/logs/audit-outside-midnight-examples.txt`). Also runs as `npx call-guard audit <folder>`.

### vault: a thin layer over the official Level store

- `createVault({ name, accountId, password, networkId, indexerUri, signingKeyDelegate })` from `@proof-kit/call-guard/vault` returns a `PrivateStateProvider` wrapping the official `levelPrivateStateProvider` (6.0.0). Encryption, account separation and password change are **Level's own**; no new crypto. Without the vault, a bare Level store with the same name, account and password reads every app state.
- What it adds: a meta mark per write so an interrupted write is settled on the next access; `update(addr, id, fn)` (read-modify-write under Web Locks, two tabs writing at once lose nothing); the salt race closed on first open; a generation and lineage per key (for backup verdicts); a network anchor; `environment()`.
- **A store of another network is not attached.** The store records the network id, the genesis (block 0) and block 1; if they differ, `open()`, `create()` and every write throw `VaultNetworkError` (`storedNetwork`, `currentNetwork`). Nothing is deleted, plain `get()` still reads, and the store opens as before back on its own network. A devnet re-created with the same network id and genesis is told apart by block 1. Older stores without these fields still open and are filled in the next time the network is read. To set the old network's state aside and start on the new one: `archive()`, then `rebaseNetwork()`.
- Tie it to the guard with `privateStateProvider: vault` and `scope: vault.scope`. Usage and all limits (Korean): [vault/README.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/vault/README.md).
- Tests (real Chromium 1243, `test/logs/vault-*.txt`): V1 reload / tab close / renderer crash / browser kill × 20 = **80/80** with state and signing key equal. V2 two tabs × 50 `update()` → **3/3 rounds** with 100 applied and generation +100 (the unwrapped control lost writes in all 3 rounds: 7, 18 and 14, `test/logs/vault-browser-v2.txt`). Salt race, state and signing keys: **0/10** each (control 10/10). V3 plaintext markers in all profile files: **0** (control found them). V4 the core browser trials on top of the vault: 8/8, all **14/14**. Network change Q4 20/20, mutant "network check removed" red in 20/20 (`test/logs/vault-q4.txt`).
- **Honest status:** fake chain + real Chromium. On a real devnet it ran only inside the start path from Node (acceptance round 2); not in a browser with devnet, and not with Lace; adoption in a third-party app (V5, bboard) is not done. The three signing-key members (`signingKeyMeta` etc.) were added in VAULT3 (`ac0ff11`); export and import of a backup with signing keys was tested only on the real vault under Node + memory-level (`test/logs/portable-realvault.txt`).

### portable: backup export and import

- From `@proof-kit/call-guard/portable`: `exportBackup({ password, vault: fromVault(vault), journal, networkId, indexerUri })` makes a `.cgbackup` file (text); `inspectBackup(file, ctx)` gives a verdict per key; `importBackup(file, ctx, choices?)` also writes. Inside is the official `PrivateStateExport`, outside the `call-guard/seal` envelope: no new crypto. Pending calls' journal entries travel too, and the importing device settles them from the chain.
- 10 verdicts per key (`unreadable`, `foreign`, `busy`, `same`, `fresh`, `newer`, `older`, `diverged`, `unknown`, `carried`). An older backup, a diverged state or `unknown` is never written over; only a person's choice carrying the value they saw (`seen`) writes. The only write is compare-and-write, so a key changed in between is left as `race`.
- Format: [docs/BACKUP-FORMAT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/BACKUP-FORMAT.md) (Korean). Rules: `docs/product/CONTRACTS.md` sections 2–3.
- **Wallet refusals (S8) and moving:** a refused call, one moved aside (`<slot>.r.<id>`) or one that went past refused calls (`passedBy`, `passedRefused`) is never carried; what guards a double landing is the aside entry in the source device's journal, so the key is refused clearly instead of carried half: export skips it as `busy`, a file holding such marks is `unreadable`, and an import onto a device with an aside entry on that key is `busy` until it settled (BACKUP-FORMAT section 5).
- Tests (`test/logs/portable-*.txt`): P1 verdict table **28/28** (`test/logs/portable-P1-verdicts.txt`; each row: nothing changed, or exactly this key). P3 overwriting with an older backup: **20/20** refused, state hash unchanged. P4 cuts during import: **87** in-process cut points over 7 imports and **15/15** real SIGKILLs, state lost **0**. P5 markers in the backup file, events and errors: **0**, no temp files on disk. P6 named mutants **5/5**, extra probes **48/48** caught (`test/logs/portable-P6-mutants.txt`). On the real vault **17/17** (four S8 cases included), signing keys included (`test/logs/portable-realvault.txt`).
- **Honest status:** Node + memory-level only (no browser import, no real network). A profile copied so the same vault id lives in two places can get `newer` / `older` wrong. No device-move mode.

### lab: the loss tester

- `npx call-guard lab` (in the repository `node lab/cli.ts lab`) runs a subject (a DApp implementation) through 25 scenes (1–26, 22 is an alias; [lab/README.md](lab/README.md)) and shows as a grid whether the device loses a call that landed on chain. Output: `report.json`, `report.html`, `runs.jsonl`. `--runner kill` uses a child-process SIGKILL, `--runner tab` a Chromium tab close, `all` runs the three. **From the installed package only `fake` and `kill` run** (limit 26). `--subject-module yourfile` plugs in your own subject. Details (Korean): [lab/README.md](lab/README.md).
- **Honest status:** fake chain only (no devnet or testkit runner yet). The `@tab` runner runs only the two built-in subjects.
- There are three grids and their numbers differ (because the grids differ). Each one, with its log and what it measured, is under ["Three grid numbers"](#three-grid-numbers) below. Pass counts such as 390/390 are a conformance test against our own spec, not a comparative advantage.

### One command: `npx call-guard`

```sh
CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer <url>]                    # reads the journal only, one line per entry
CALL_GUARD_PASSWORD=... npx call-guard doctor --bundle --journal <dir> [--indexer <url>] [--out f.json]  # support bundle
npx call-guard audit <folder> [--json] [--include-tests] [--notes]                                   # reads source only
npx call-guard lab [--runner fake|kill] [--runs N] [--out DIR]                                       # loss tester
```

`audit` and `lab` are loaded only when asked for, so `doctor` never reads their code. The pack smoke (`node test/pack/smoke.mjs`) runs the four commands and the 9 entry points (`./start` included) from the installed package.

## The 9 outcomes

Values of `reconcile()` results' `outcome` and of `CallNotStoredError.outcome` (`unreadable` comes only from `reconcile()`; `busy` from `reconcile()` and, rarely, from `callTx` when this process lost the cross-process lock after submitting). Show end users text chosen by `outcome`, not the developer-facing `detail` string.

| Outcome | Meaning | Journal | What the end user should see |
|---|---|---|---|
| `stored` | Transaction fully succeeded and the new private state is saved | removed | "Done." |
| `dropped` | Interrupted before reaching the Midnight node, or chain time passed TTL + margin (`ttlMarginMs`, default 120 s) with no successful tx. Private state unchanged | removed | "This request was not applied. Please try again." This transaction can no longer land, so a new request is fine. If the wallet then reports insufficient funds, the interrupted attempt may still hold its fee coin for a while (seen with the testkit wallet): ask to retry a bit later |
| `pending` | Indexer says "not there" but TTL + margin has not passed | kept | "Checking your request; this can take a few minutes." Buttons using the same state are locked |
| `offline` | The chain (indexer) could not be reached | kept | "Connection lost; we'll check again when you're back online." Also: the device store or journal failed. No new request |
| `undecidable` | Partly succeeded (`FailFallible`) | kept | "Only part of the request was applied; this needs review by the app's operator." **Default: leave it as it is and tell the operator**, who decides with `resolve()` only after checking this call's effect in the contract's public state, never the end user automatically |
| `conflict` | Landed, but the saved private state changed in the meantime | kept | "This overlaps with a change made elsewhere; choose which to keep." **Default: export a backup, then `resolve(key, 'store', seen)`** (saves the state the chain proved landed); with `reason` `double-landing` choose nothing, leave it and tell the operator. Never overwritten automatically. Keep the result's `entry.id` and `storedHash` for `resolve()`. `'drop'` (keep the other change, lose this landed call's new state) only with `{ allowLanded: true }` |
| `busy` | Another tab or process is building or settling on this private state, or this guard's own call is still running (that call settles it). Another tab's call that waits for its block is `pending`, not `busy` (R5, I49) | kept | "In progress in another window." Retry later automatically |
| `unreadable` | Journal entry cannot be decrypted (wrong password, damaged file) | kept | "Cannot open the recovery record; check your password." **Default: do not remove it; ask for the password again and `reconcile()`.** `discard()` only when it cannot be recovered; it needs a **permanent-loss** warning |
| `foreign` | Entry from another network (different genesis, or a network re-created with the same genesis: block 1 differs or came after the entry's TTL + margin, I14), another account (`scope`), an old entry written without `scope` (seen by a scoped guard), or another account is current (`scopeNow`) | kept | "A record left from another network or account." **Default: do not remove it; switch to the network or account that made it and `reconcile()`** (it settles there by itself). Same permanent-loss warning before `discard()` |

Rule: delete only when the chain proves it, never overwrite a saved state that differs from the starting one, and make no decision when the chain cannot be reached. An empty `reconcile()` result means only that no entry is open now; it is not proof that the last call went through.

Recovery calls for the entries `reconcile()` keeps (the key is the entry's journal key, from `guard.pending()` or the reconcile result):

- `guard.resolve(key, 'store' | 'drop' | { set: value }, seen)`: for `conflict` and `undecidable`. `seen = { id: r.entry.id, storedHash: r.storedHash }` from the result that was shown; both are required for every action, `'drop'` too. Under the lock the entry id and the stored state are checked again, the chain must show the transaction landed, and it must still be a person's decision. Otherwise nothing changes and it throws `StaleDecisionError` ("reconcile() settles it by itself" when `reconcile()` can now settle it alone): run `reconcile()` and show the new result. `'store'` keeps this call's new state, `'drop'` keeps the stored one, `{ set }` saves a merged value. **`'drop'` over a call the chain shows landed (`SucceedEntirely`, i.e. every `conflict`) needs `resolve(key, 'drop', seen, { allowLanded: true })`** (I32 (다)): it removes the entry and its candidate, so unless the stored state already holds this call the landed call is gone from the device, and call-guard cannot tell. Without `allowLanded` it is refused and nothing changes (a plain `Error` naming `allowLanded`, not `StaleDecisionError`). `allowLanded: true` is the person saying "the stored state shown already holds this call (it was saved, then changed)" or "losing its private state is fine"; the record and the `resolved` event then carry `droppedLanded: true`. Not needed for `FailFallible` (`undecidable`), where the call's effect may not be on chain; only accepted with `'drop'`.
- `guard.discard(key)`: removes an `unreadable` entry only. A readable entry needs the shown id: `guard.discard(key, { id })` removes an entry from another network; `guard.discard(key, { id, force: true, reason })` removes a damaged entry the chain can never settle; another account's entry also needs `allowOtherScope: true`. All are irreversible: the entry's new private state is lost for good.

## Same request twice = applied twice

A `callTx` with the same arguments, made **after the earlier result was heard**, is a new piece of work; call-guard does not block it. The same request whose result **nobody heard** is stopped once and told on the start path (`holdUntold`, I50, R7 above); a guard attached by hand sends it by default and says so in `earlier.sameRequest`. On an accumulating contract (balances, counters) a request sent again after the first one landed is applied twice. Offer a new request only after `wasNotSent(e)`, `dropped`, or a wallet refusal (`wasRefused(e)`) with the same guard. The exception is `RefusedCallLandedError`: `wasNotSent` is true, but the earlier transaction landed, so sending again applies it twice. After `CallNotStoredError` or an unknown error, run `reconcile()` only: the first transaction can still land. `holdUntold` recognises "the same work" after a lost response on the same device, in the same journal, with the same arguments. For another device, cleared storage or arguments made anew each time, keep a work id and its result in the app, or make the contract refuse duplicates.

## Upgrading the app

If a new app version changes the shape of the private state: (1) on start, `reconcile()` first, (2) check `pending()` is empty, (3) only then migrate, (4) if not empty, postpone the migration. Keep a format number inside the private state: then a migration done too early turns an old candidate into `conflict` (0 writes) instead of saving it. Settle that conflict with `resolve(key, 'store', seen)` and let the start function migrate again: the old candidate is the old-format value with the call applied, so migrating it puts the call into the new-format value. Do not use `'drop'` there: over an entry the old version left before saving, the migrated value is the call's starting state and `'drop'` loses the landed call (upgrade table A16-U3b: 4000 instead of 5000). Since this fix such a `'drop'` is refused without `{ allowLanded: true }`. Do not change the journal store name, password or `privateStateId` when upgrading, or old entries are hidden. Without a format number, with the wrong order and with identical bytes after migration, call-guard cannot tell the old unit from the new one.

## Switching to `scope` (account migration)

1. Do not run the old and new versions at the same time. 2. On the account that wrote the old entries, build a guard **without** `scope` over the **old** private-state store and `reconcile()`. 3. Repeat until `pending()` is empty. 4. If anything cannot be read or confirmed, keep the original journal and store and stop. 5. If you moved the private state to a per-account store, read it back there and compare before switching. 6. From then on always pass `scope`. Last resort, outside these steps: if that account is gone for good, `discard(key, { id, force: true, reason, allowOtherScope: true })`, which still removes only other-network or damaged entries.

## Key limits

1. **No incident from a real user has been recorded.** All evidence comes from deliberate interruptions; the real loss rate per call is unknown.
2. **call-guard has never been run with the real Lace wallet** (testkit wallet instead), and **only with midnight-js 6.0.x**. Lace itself was looked at separately (2026-12-22, store build 2.5.3, our own devnet, NIGHT transfers, no contract calls): with the node connection cut it gave no answer for about 40 s although the transaction landed (1 run), and its refusal of an expired transaction had the name `Error`, an empty message and no `code` (2/2). Refusal answers are in limit 21.
3. **The ≈21.5 s window** was measured with the testkit wallet, one contract, 5 uninterrupted runs, from hand-off to the wallet to save. A faster wallet may shorten it.
4. **Changes made on another device are not detected**; only this device's journal and store are seen.
5. **Relies on the indexer showing only finalized blocks**, and on a single indexer (replicas at different heights behind a load balancer were not tested).
6. **Power loss / OS crash not tested**; the file journal relies on fsync ordering and a local file system with atomic `link()`/`rename()`.
7. **Private state values are a closed set** (see preconditions); out-of-range values block the call before anything is sent.
8. **No timeout before the hand-over to the wallet.** After it, a call is bounded (I49): it ends once the chain shows it, else after `waitMs`, also when the wallet never answers. The submit that never answers, found by acceptance round 2 (N1; not saved 10/10 on `70ac09b`), was fixed after that round and checked by the fixer on a private devnet with a stand-in wallet, 88 runs (`test/logs/devnet-r5-silent-wallet.txt`); no independent round has confirmed it, and it has not run with real Lace. **Before the hand-over:** if `createUnprovenCallTx`, the proof server, the wallet's balancing or the private-state store never answers, that `callTx` does not end; until its process ends, the next call on that private state is `PendingCallError` and `reconcile()` says `busy`. Nothing was sent, so nothing is lost; ending the process or reloading the page clears it. Put a timeout on the proof provider if you need one. A store that never answers after the hand-over is not bounded either (the entry stays in the journal).
9. **Old entries written without `scope` are left alone by a scoped guard** (`foreign`, since 0.1.1). Settle them with a guard without `scope` on the account that wrote them (see "Switching to `scope`"). Changing or removing `scope` later is not blocked by code.
10. **Virtual-user tests are a stand-in** for a human study, not one. Of 26 third-party DApps surveyed, 6 actually need a journal (their private state cannot be re-derived; see [docs/WHEN-NOT.md](docs/WHEN-NOT.md), Korean).
11. **The comparisons with hand-written journals are thin, and they do not show that call-guard's code is needed.** On Preview (1–4 runs per cell) the call-guard arm was the 0.0.2 line and the hand journal C was the short 33-line one. On the fake-chain lab grid a strong hand journal tied call-guard in 38 of 39 cells. See "Comparison with hand-written journals" below.
12. **Only `npm test`, the pack smoke and T3 (lab grid + local devnet) were re-run on 0.1.1-rc2.** The rc3 candidate (`70ac09b`, not pinned) ran the automated suites and local devnet scenes in the second acceptance round ([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md), Korean); neither rc2 nor rc3 ran on Preview or with real Lace. The repository CI (`ci-call-guard.yml`) runs `npm test`, mutants, two processes, Chromium and the pack smoke. Results below that name no version are from 0.1.0 and earlier, except the lab grids and T1. The Preview interruption runs used rc1 and rc4.
13. **A process frozen longer than `holdStaleMs`** (default 30 min) while another process uses the same journal folder re-checks its lock right before saving or removing and writes nothing once it lost it. A freeze inside the milliseconds between that check and the write is outside the supported range; the real two-process freeze test is not done yet.
14. **Account switch right before signing.** With `scopeNow`, the account is checked again right before submitting. A switch between that check and the wallet actually signing can still send A's call with B's submitter (A saved once, B pays the fee); that window is the wallet's. Not tested with Lace.
15. **Upgrading without a format number** can store an old-unit candidate (see "Upgrading the app").
16. **Node `worker_threads` are not supported** (see the G fixes above).
17. **vault: an app that calls `get` then `set` separately is not protected from a read-modify-write race.** Use `update()`.
18. **vault: an OS crash or power loss can lose the last write.** Write order between the journal DB (IndexedDB journal) and the Level DB is not guaranteed. V1's 80/80 covers reload, tab close, renderer crash and browser kill, not these two.
19. **vault: writes that bypass the vault are only detected** on the next access (`outsideWrites + 1`, generation +1, `warning`, nothing deleted). They are not serialized with each other, and a change from one out-of-range (`'opaque'`) value to another is not detected (same hash).
20. **vault: `deviceSecret()` keeps the password in IndexedDB in plaintext.** No protection against code or people on the same device. If that DB is lost the store stops as unreadable (nothing overwritten or deleted). It is not in backups.
21. **"Fine to try again" after a wallet refusal holds with the same journal only** (I35 S8). Another device, another tool or a cleared journal cannot ask about the refused request, and it may land late: twice. **With the same journal, what remains is a landing after the 30 s window** (`refusedSettleMs`, counted from the refusal): the next call has gone by then and both land; not silently: `conflict` (`double-landing`) for a person. Measured on a local devnet with 6 s blocks: a transaction showed 13.1 to 19.7 s after it was handed over (25 runs, median 16.7), and once, under load, 22.6 s after the refusal, so the slack is about 7 s, one block. With the window off both landed 2/2; with it on, no landing past 30 s was seen. Raise `refusedSettleMs` for a slower network. Closing it fully would mean waiting TTL + margin (about 12 minutes), which was not chosen. **Cost:** pressing again right after a real refusal waits for the rest of the window (devnet 3/3: about 17.5 s became 44.5 to 46.4 s). **When it happens:** with the real Lace 2.5.3 on a devnet (2026-12-22, without call-guard), a single `submitTransaction` never answered `Rejected` after sending, and its source has no such path. **Submitting the same bytes again** does it: after the extension's worker was stopped (5 runs) or the wallet auto-locked (1 run) following the send, the second submit was `Rejected` 6/6 although every transaction landed. So an app that wraps `submitTx` in its own retry can meet it. How often that happens in real use is unknown.
22. **`open({ phase: 'submitted' })` does not mark an aside refused call as passed** (I35 8 residual). A sent call carried in from another device beside a refused call moved aside gets no `passedRefused`; if both land, the opened call is stored as if alone and the aside one is `conflict` (without the `double-landing` reason) for a person (`test/portable.realvault.ts` "limit"). portable never takes this path: keys with an aside entry are neither exported nor imported (`busy`, and asked again right before `open()`: `race`). Only an app calling `open()` itself meets it.
23. **A `{ code: 'Rejected' }` without `type` is not a refusal** (S8 narrowing): it is ambiguous (`CallNotStoredError`, `pending`) and the private state's next call waits until TTL + margin. Real DApp connector errors carry `type`; an app that knows nothing was sent throws `NotSentError` from `submitTx`.
24. **An app that overwrites a state already saved is not stopped by default (there is no strict mode)** (review scene H13; lost 10/10 in acceptance round 2). If the interrupted call was settled and saved at the next start and the app **then** writes its own new value with `set()`, no entry is open and nothing tells that write from a wanted one. Write a first value with the vault's `create()` (start path: `joinAsNew()`) instead of `set()`: it refuses when a state is stored. Overwriting **before** it is settled is not silent: it stays `conflict`, and `resolve(key, 'store', seen)` brings the landed state back (`test/vault.h13.ts`).
25. **A vault store password typed with composed or decomposed letters (Unicode NFC / NFD) is two different passwords.** Call `.normalize('NFC')` on the password in the app. A mismatch stops as unreadable; nothing is deleted. The journal and backup files (portable) are tried in both forms.
26. **Two things do not work from the installed package.** `lab --runner tab` and `all`, `lab --bench` and `lab --mutants` need the repository's source and test files and stop with a one-line error (exit 4). The browser's `browserBundle()` has no public entry point: copy `support/browser.ts` from the repository, or use `npx call-guard doctor --bundle` in Node.
27. **What the fixes for a silent wallet and for sending twice leave (R5, R7).** (a) While the wallet stays locked, that private state waits until it is opened and someone presses, or, if nobody does, until TTL + margin (about 12 minutes with a 10-minute TTL). (b) **The same request is recognised (I50) only on this device, in this journal, with the same arguments, by a guard with `holdUntold` (the start path).** On another device, after storage was cleared, with an argument made anew at every press (a random number, the time), or in an app not on the start path, both can land. A request that differs only in the private state or a witness looks the same and is stopped once. If the process dies in the few ms while the result is handed back, nothing is left to tell and the next press goes. Someone who wants exactly the same thing once more has to press once more when nobody had heard the earlier result. (c) A tab still running older code knows only the old lock: pressed while a new tab's call waits, it settles that call as an earlier one: saved, but not reported in `earlier` and without the I50 marker. Have open tabs reload after an upgrade. (d) `no-wallet-answer` can also mean the wallet is still asking the person: if they approve later, the transaction goes out (the journal still guards it).

The Korean README adds every remaining gap from the invariants document.

## When not to use it

- Private state can be re-derived from a master secret plus public values (derive it instead; that is better than this package).
- All state is on chain (no private state changes). `callTx` refuses calls without `privateStateId`.

Details and a quick decision checklist: [docs/WHEN-NOT.md](docs/WHEN-NOT.md) (Korean).

## Test evidence (summary)

Paths in code font such as `test/`, `docs/gate3/`, `docs/product/` and `lab/*.ts` are in the repository, not in the package; documents that ship with the package are linked. CI (`.github/workflows/ci-call-guard.yml`) runs `npm test`, the mutation test (all 12 named and all extra probes required), two processes, Chromium and the pack smoke. **Re-run on 0.1.1-rc2: `npm test`, the pack smoke and T3; what ran on the rc3 candidate is the acceptance round 2 row, and the R5 fix after it is the row below that.** Rows that name no version are from 0.1.0 (= rc5) and earlier, except the lab grids and T1.

| Test | Result | Log |
|---|---|---|
| `npm test` (fake SDK/chain, properties, model; vault, portable, flow, ui, audit, support) | **0.1.1-rc3 + the independent-acceptance fixes (R3A, R3B, R4; run on the commit in the log's first line, after which only this table and the logs changed): ok 519, not ok 0, exit 0.** The start-path tests `test/start.unit.ts` (22/22) and `test/start.kill.ts` (3 rounds × 3 scenes by default) are in the `npm test` list now. Earlier: 0.1.1-rc3 + FIX12 ok 469 (`test/logs/npm-test-fix12.txt`), 0.1.1-rc2 + the start path (`4956373`) ok 405 (`test/logs/npm-test-begin.txt`). The adversarial review (2026-12-22) saw ok 402 on a copy of the same rc2 source (two sealed folders left out). Earlier: 0.1.1-rc1 (`bd2afb7`) ok 216, 0.1.0-rc5 ok 139. The 30000-run model alone had 0 violations at `934b23a` (coordinator's record, no log file) | `test/logs/npm-test-r4.txt` (earlier: `test/logs/npm-test-begin.txt`, `test/logs/npm-test-F5.txt`) |
| Mutation test | CI requires **12/12** named and every extra probe (the count is in `.github/workflows/ci-call-guard.yml` and goes up with each probe added). CI logs are not in the repository. The last log there is 0.1.0-rc5: 12/12 named, 21/21 extra. Commit records in between: `934b23a` 73/73 extra, 0.1.1-rc1 (`bd2afb7`) 43/43 extra (no log files) | `test/logs/mutants-F5.txt` |
| Two OS processes, same file journal | 3 cases × 50 rounds, all 50/50 on each of 7 seeds (1 seed on the final code, 6 on earlier builds): landed-state overwrite 0, landed tx dropped 0 | `test/logs/twoproc-F5.txt` and earlier |
| Real Chromium (close, reload, renderer crash, kill, two tabs, two accounts) | 8/8 | `test/logs/browser-B3-F5.txt` |
| Browser journal plaintext | 0 hits in IndexedDB and profile files (control run found them) | `test/logs/browser-plaintext-F5.txt` |
| Real indexer assumptions (read-only) | Preview 8/8, local devnet 8/8, 100 consecutive reads without mismatch | `test/logs/indexer-live-F5.txt`, `test/logs/indexer-live-devnet-F5.txt` |
| Browser + local devnet | 11/11; plain SDK control lost the vote; final tally yes 3, no 1 | `test/logs/browser-devnet-F.txt` |
| Node + local devnet | 5/5; plain SDK lost the vote, call-guard `stored`/`dropped` as designed | `test/logs/devnet-F5.txt` |
| Preview public network, random interruptions | Plain SDK lost 12/12 interrupted runs, call-guard recovered 13/13, wrong save 0 (pre-0.1.0 build). rc4 re-run: 12 interruptions, stored 10, dropped 2, wrong save 0, landed tx dropped 0, chain and device state match 15/15 | `test/logs/preview-RESULT.md`, `test/logs/v010/RESULT-rc4.md` |
| Hand-written journals vs call-guard (Preview; call-guard = the 0.0.2 line, journal C = the short 33-line one) | After hand-off to the wallet: journals A·B lost 12/12, call-guard recovered 7/7. The short C stayed stuck over 7 min in 2/2 runs where the tx never reached the node. 1–4 runs per cell. Shows that *when you record* matters, not that call-guard's code is needed | `test/logs/3arm-RESULT.md` |
| Strong hand journal vs call-guard (lab grids, fake chain) | The numbers differ per grid: grid 1 tied in 38 of 39 cells; grid 3 differs in 23 of 64 (in 8 of them C is ok and call-guard waits for a person); bench/1 differs in 0 of 146. What each measured: ["Three grid numbers"](#three-grid-numbers). Not a comparative advantage | `test/logs/lab-grid-summary.txt`, `test/logs/lab-grid3-summary.txt`, `test/logs/gate3-bench-fake-summary.txt` |
| T3: better than the sealed control? (0.1.1-rc2, 2026-12-22) | **FAIL**: 0 better cells (pass line: 3 or more); worse cells: 1 in the lab (BS4, a person's intervention) + 7 on devnet (time to the next call, 3 of them structural). Lab grid 146 cells + other-source scenes × 10 runs; local devnet 18 cells, 86 runs; control B4 = the sealed `official-best-real`. T3 under criteria v5 is not measured yet | `docs/gate3/T3-RESULT.md`, `test/logs/gate3-T3/` |
| Independent acceptance, round 2 (0.1.1-rc3 candidate `70ac09b`, not pinned, 2026-12-22/23) | **The round as a whole did not pass.** Refused calls that show within 30 s: 0 double landings, 0 lost; flow and test-gap items passed; every automated suite exit 0; mutants 12/12 + 156/156. Missed: a submit that never answers was not saved in 10/10 devnet runs (fixed afterwards, next row), H13 lost 10/10 (limit 24), and of the 6 E2E items the wallet-refusal one has outdated expectations and the devnet-rebuild one was not run. Fake chain, lab, real Chromium, local devnet with a stand-in wallet; no Preview, no real Lace | `docs/gate3/ACCEPTANCE-RC3-R2.md` |
| A wallet that never answers (R5, package of `8e7bd6a`, 2026-12-23) | 88 runs, all with chain count = device count and no entry left. With no answer at all, guard 5/5 and start path 5/5 were saved 17.0 to 22.0 s after the press (normal calls 18.0 to 23.5 s). Private local devnet, Node, a stand-in in front of a test wallet (no answer, late answers, refusals), not Lace. **Run by the fixer, not an independent round** | `test/logs/devnet-r5-silent-wallet.txt` |
| The same request after a reload, a locked wallet (R7, 2026-12-23) | 35 runs of the start path: no unintended double landing, chain count = device count, no entry left. Reload or SIGKILL after submit, reopened, the same request (10 at once, 10 after 30 s): the first press was held and told within 0.1 s (chain 1), a second one landed in 17.4 to 22.1 s (chain 2). A different request, 10 runs: not held, 17.4 to 19.4 s. Locked wallet, 5 runs: the first press after unlocking landed it once, in 16.3 to 16.4 s. Private local devnet, Node (a reload is a process that ends), a stand-in for the locked wallet, not Lace. **Run by the fixer, not an independent round** (`test/logs/devnet-r7-same-request.txt`) |
| T1: do existing apps really go wrong when interrupted? (no call-guard, 2026-12-21/22) | Wrong (state lost, or landed twice): **B0, the app as it is, 126/240; B1, with a progress display and a leave warning, 124/240**. The first 196 runs were 56/90 and 65/106; the later 284, on a rebuilt rig, 70/150 and 59/134. All three pass lines met: 4/4 apps with a wrong run, B0 reload 25/40, B1 kill + browser quit 54/80. Three apps lost state; all 45/120 of capacity-exchange are double landings. The same thing landed twice in 102 of B0's 126 wrong runs (25 of them capacity-exchange) and 94 of B1's 124; the simulated person reads for 3 s after reopening and presses again when no result shows. Four chosen public apps, 6 kinds of interruption, local devnet, Chromium, test wallet. **These are rates under deliberate interruption, not a rate for all Midnight apps or for real users** | `docs/gate3/SEALS.md` (hashes; raw data is outside the repository) |

## Comparison with hand-written journals

There are two comparisons. Neither shows that "you cannot do this without call-guard". They show that two journals which recorded the transaction id **after** submitting lost state, and that a hand-written journal that knows the rules gets almost the same results.

**One result goes against us (2026-12-22).** Of 8 apps written by AI developers from a plain task that did not mention interruptions, none lost private state (0 losses in 60 interrupted runs that landed); 2 apps landed twice, once each. None of the 8 used the midnight-js private state store, so this says nothing about apps that do.

**Preview 3-arm test (real public network, 2026-12-20).** What was compared:

- The call-guard arm was the **0.0.2 line** (0.0.2 plus an indexer timeout), not 0.1.0 or 0.1.1-rc1.
- Journals A and B were written by two developer-role models (Sonnet, independent) that had not seen call-guard. Both recorded the transaction id **after** the wallet's submit call returned.
- Journal C was the **short one**: 33 lines, knew one trick (record the id from the tx bytes right before submitting), had no drop rule. It is not the strong C of the lab grid below.
- 1–4 runs per cell; only interrupted runs count.

Measured: after hand-off to the wallet, A and B lost 12 of 12 interrupted runs; call-guard (0.0.2 line) recovered 7 of 7 in the same cells; the plain SDK lost 8/8. The short C also recovered the same cells (4/4), but stayed stuck over 7 min in 2/2 runs where the tx never reached the node, because it had no drop rule. What this means: in this comparison, when the id was recorded decided the result. It does not mean that hand-written code loses state, nor that the call-guard code is required. Log: `test/logs/3arm-RESULT.md` (the per-cell table is in the Korean README).

### Three grid numbers

There are three lab grids, and the numbers comparing the strong hand journal C with call-guard differ. They are not wrong numbers: the grids (scenes, cells, what is counted) differ. All three are fake chain.

| Grid | Log | What it measured | C vs call-guard |
|---|---|---|---|
| Grid 1 (LABGRID, 2026-12-21) | `test/logs/lab-grid-summary.txt` section 4 | 18 scenes, 6 subjects, 10 runs per cell (@block). Counts lost / ok only; whether the next call is blocked or a person must act is not counted | 38 of 39 cells the same. Separating cell `device-two-tabs` (C lost). Chain variant `fail-entirely-relands` (C lost): `test/logs/lab-chain-variants-summary.txt` |
| Grid 3 (LAB3, 2026-12-21) | `test/logs/lab-grid3-summary.txt` sections 1 and 3 | 25 scenes, 9 subjects, @block × 10 + @kill and @tab × 1 = 64 cells. Every scene makes the next call; blocked (stuck) runs and a person's interventions are counted | Differ in 23 of 64: 12 where C loses or is wrong and call-guard keeps the count; **8 where C is ok and call-guard waits for a person** (`fail-fallible`, `network-restart`, `ledger-era-mismatch#unlanded`); 3 where both needed a person and only C stayed blocked (`account-switch#later`). call-guard over 406 runs: ok 308, lost 54, stuck 44 |
| bench/1 (LAB4, 2026-12-21) | `test/logs/gate3-bench-fake-summary.txt` "journal-c vs call-guard" | the 146 cells of `docs/gate3/BENCH.md` (cut point × cut kind × follow action), 10 runs per cell (@block), judged by the separate checker `lab/judge/check.ts` | Cell status differs in **0 of 146**. Both wrong in the same 38 cells (all after a backup import). Next call over 60 s in 2 cells for C only |

The comparison with the sealed control (`official-best-real`) is T3 (the T3 row above, [docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)).

**Grid 1: a strong hand journal (fake chain, 2026-12-21).** The strong C is `lab/subjects/journal-c.ts`: the short C plus the drop rule, the already-stored check and compare-before-write. About 34 lines of logic (about 60 in normal formatting); it uses call-guard code that the lab hands it for chain reads, the value codec and tx-id extraction (`docs/FABLE-JUDGE-GRID.md` 1.2).

- **The strong C tied call-guard in 38 of 39 cells** (18 of 19 exception cells; 10 runs per cell; `test/logs/lab-grid-summary.txt` section 4).
- "The short C stays locked forever when the tx never reached the node" was **not reproduced** with the strong C: it drops past TTL + margin, as call-guard does (`test/logs/lab-grid-summary.txt` section 5 (b)).
- **Separating cells so far: two.** `device-two-tabs` (strong C lost 10/10, call-guard ok 10/10): two devices in one process, not real tabs; a few lines of locking would close it for C; a loss only for a cumulative app, since the fake chain lands both txs. `fail-entirely-relands` (strong C lost 10/10, call-guard `stored` 10/10, `test/logs/lab-chain-variants-summary.txt`): C drops at the first `FailEntirely`, the same bytes land 90 s later; call-guard waits for TTL + margin. That scene's premise rests on comments in the repository, not on the ledger spec, and it was not run on a real network.
- In `fail-fallible` both end ok by count, but call-guard answers `undecidable` and blocks the next call until a person calls `resolve()`, while C drops. That is not counted as a gain: it is a choice that leans safe, and it costs one human intervention.
- Fake chain only (no lag, replicas, reorgs or contract-state checks). The real decision (M3: C wrong in at least 2 cells) needs devnet and has not been made.

## What is left, and its limits

Each item is backed by a measured result.

1. **The rule list and the tests that it holds.** Record before hand-off, every tx id, chain time + margin, failure is not "absent", compare before write, account and network in the key and the verdict, locking (`docs/DECISIONS.md`, `docs/INVARIANTS.md`; Korean). Evidence: two journals that recorded the id after submitting lost 12/12 (`test/logs/3arm-RESULT.md`; not a statement about developers in general: the 8 apps in the comparison section lost nothing); a journal that knew them had the same verdict in 38/39 cells of grid 1 and 146/146 of bench/1 (grid 3: 23/64 differ, 8 of them where call-guard waits for a person; ["Three grid numbers"](#three-grid-numbers)). Limit: no proof that the list is complete; separating cells were seen on the fake chain only.
2. **A tested implementation of that list.** Mutation tests (`test/logs/mutants-F5.txt`), 30 000-run model with 0 violations (`test/logs/npm-test-F5.txt:153`), local devnet browser 11/11 (`test/logs/browser-devnet-F.txt`) and Node 5/5 (`test/logs/devnet-F5.txt`). You can write your own; these records are about call-guard's code, and `lab` can measure yours. Limit: devnet and Preview records are from 0.1.0 and earlier.
3. **The chain read order (`indexerChain`).** Chain time first, then the tx ids, and only an explicit empty answer counts as "absent". Real indexer assumptions held on Preview 8/8 and local devnet 8/8 (`test/logs/indexer-live-F5.txt`, `test/logs/indexer-live-devnet-F5.txt`). Limit: that a hand-written read in another order actually loses state has not been measured, so the value of this order is a hypothesis.
4. **The lab itself**, a tool to measure where your own journal goes wrong. Limit: fake chain only; scenes and pass sentences were written from call-guard's own spec.
5. **vault and portable.** In the two grid cells where the strong C and call-guard **both** lost (`device-store-wiped`, `move-pending-export`), the vault + portable subject was ok 10/10 each; the official export/import (`official-best`) lost `move-pending-export` (`test/logs/lab-grid-summary.txt` sections 3–4). Limit: 2 fake-chain cells × 10 runs, in scenes written from our own spec. Their other tests and limits are in the vault and portable sections above and limits 17–20.

The grid says nothing about `flow`, `audit` or `support`.

## What we don't claim

- **Not** "better than a hand-written implementation". T3 on 0.1.1-rc2 found 0 cells better than the sealed control ([docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)). The claim now is "the same protection as a well-written hand-made implementation, without writing it" (the start path), and it is **not measured yet**.
- **Not** "a hand-written journal can't do this": the strong C had the same verdict in 38 of 39 cells of grid 1 and all 146 of bench/1 (["Three grid numbers"](#three-grid-numbers)).
- **Not** "C stays locked forever": that was the short 33-line C; the strong C did not reproduce it (same file, section 5 (b); `docs/COMPLETION-CRITERIA-V2.md` L3 note).
- **Not** "without call-guard you lose state" as a general sentence. Only what was measured: in our own fake-chain scenes, the subject using midnight-js 6.0.x `submitCallTx` alone lost state in 15/15 cells interrupted after hand-off (`test/logs/lab-grid-summary.txt` section 5 (a)); two journals that recorded the id after submitting lost 12/12 on Preview (`test/logs/3arm-RESULT.md`); three of the four T1 apps lost state. Against that, the 8 apps written by AI developers lost nothing.
- **Not** 390/390 as a comparative advantage. The grid's pass sentences were written from call-guard's spec, so it is a conformance test; scenes 17 and 18 do not measure call-guard's blocked next call (`docs/FABLE-JUDGE-GRID.md` section 4, A1–A2).
- **Not** code volume as value. call-guard's code is much longer than the strong C, yet only two cells separated in grid 1 and none in bench/1 (grids above).
- **Not** conservative answers as gains. `undecidable` after `FailFallible`, and for entries of another ledger era (I37), lean safe and cost a human intervention.
- **Not** the ≈21.5 s as a time counted from the wallet's submit call returning. The measured span is "handed to the wallet → stored", median over 5 uninterrupted runs; from the submit call returning to stored it was ≈0.4 s.

Full test table, how to re-run the tests, and the change log: [README.md](README.md) (Korean).
