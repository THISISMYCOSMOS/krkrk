# Reference: how to use it, results, API

> 한국어: [REFERENCE.md](REFERENCE.md) (fuller) · New here? Start with the [README](../README.en.md) and [START.en.md](START.en.md)

"Limit n" is the number in [LIMITS.en.md](LIMITS.en.md). Marks such as `I35`, `S8`, `R5` are rule numbers of [INVARIANTS.md](INVARIANTS.md) (Korean) and names of batches of fixes. An **interruption** (a "cut" in log names and code comments) means the tab closes, the process crashes or the network drops before the call is finished.

- Start path: [code and rules](#built-by-following-the-official-guide-the-start-path-proof-kitcall-guardstart) · [advice codes](#advice-codes-of-the-start-path-advicecode)
- [Notes on installing](#notes-on-installing)
- By hand: [Node and browser](#adopting-it-with-the-real-sdk-node)
- Added later: [B bundle](#added-in-the-b-bundle-3d364e0-version-still-011-rc1) · [`reason`](#fable-review-g-fixes-39b1e63-ada94e7-version-still-011-rc1) · [wallet refusal](#s8-fixes-011-rc3-wallet-refusal-resending-the-same-bytes-a-pruned-indexer) · [silent wallet](#r5-fixes-011-rc3-a-wallet-that-never-answers) · [same request](#r7-fixes-011-rc3-the-same-request-after-a-reload-a-locked-wallet)
- [The 9 outcomes](#the-9-outcomes) · [Same request twice](#same-request-twice--applied-twice) · [Upgrading](#upgrading-the-app) · [Account migration](#switching-to-scope-account-migration)

## Built by following the official guide? The start path (`@proof-kit/call-guard/start`)

For **apps built only by following the official guide** (a browser DApp that uses midnight-js's `submitCallTx`, `findDeployedContract` and private-state store as the guide shows). One function, nothing to choose, attaches the guard, the vault (the official Level store), locks between tabs, N1 (no new private state when this device holds none) and I50 (the same request, whose result nobody heard, is not sent twice without knowing).

Why we name the app and not the developer: apps that AI developers wrote from a plain task lost no state in our first study (0 of 8, see [the comparison](EVIDENCE.en.md#comparison-with-hand-written-journals)). Human developers were not measured. So we speak only about how an app was built, not about who built it.

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';

const cg = await startCallGuard({ providers, wallet, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, // settles cut-off requests
  onBackupNeeded: (need) => show(need.advice.text, onBackupButton), // without a backup the first request is not sent, and this sentence comes
  onChange: (rs) => { for (const r of rs) if (r.advice.kind === 'show') show(r.advice.text);   // what became of one that had to wait
    sendButton.disabled = rs.some((r) => r.advice.kind === 'auto'); } });
const voting = await cg.join({ contractAddress, privateStateId: 'voter', compiledContract });  // only opens the saved state
if (!voting.ok) show(voting.advice.text);               // e.g. this device holds no private data
else {
  const r = await voting.contract.callTx.vote(choice);  // instead of submitCallTx; never throws
  sendButton.disabled = !r.ok && r.advice.kind === 'auto'; // off only while it is checked; onChange turns it on again
  if (!r.ok) show(r.advice.text);                       // one sentence for the person
  else if (r.earlier) show(r.earlier.advice.text);      // what became of the request pressed before
}
async function onBackupButton() { const b = await cg.setUpBackup({ showCode, ask, saveFile }); show(b.advice.text); } // chooses the place of the backup and shows the recovery code
```

- **Pressing the same button again after a reload does not send it twice without knowing.** When the earlier request landed and nobody heard its result, the next press is stopped once and told so (`already-done`); pressed once more, it goes. Other requests are never stopped for this. What it cannot recognise (another device, cleared storage, arguments made anew at every press) is number 8 of "What it does not protect" in [docs/START-DETAILS.en.md](START-DETAILS.en.md).
- Every result carries exactly one default recommendation (`advice`): something the app may do without asking (`kind: 'auto'`, look at the chain again) or one sentence to show (`kind: 'show'`). `sendAgain` is true only when sending the same request again is safe. A program calls again by itself only when there is no `advice.first` (I297).
- Install as under ["Install" in the README](../README.en.md#install); the start path also needs the optional peer `@midnightntwrk/midnight-js-level-private-state-provider` ~6.0.0 (the vault uses it).
- The full example (30 lines), what the start path decides for you, what it protects and what it does not: [docs/START.en.md](START.en.md).

- Its evidence, and what is not measured yet: [EVIDENCE.en.md](EVIDENCE.en.md#evidence-of-the-start-path).

### Options of the start path (`startCallGuard`)

| Option | What |
|---|---|
| `providers`, `name`, `indexerUri` | Required. The midnight-js providers, the app's name (letters, digits, `.`, `_`, `-`; at most 64), the indexer's http address |
| `onChange(rows)` | What became of requests that were waited for (`Recovery[]`). The row of a call has `circuitId` and `contractAddress`, and `txId` once it succeeded on chain (`landed-but-changed` too) ([after a request](START-DETAILS.en.md#what-the-app-does-after-a-request)) |
| `backup` | `'first'` (default): nothing goes before a backup is ready (I161, I162). Every request (also on a contract without private data), deployments, key replacement, `transfer()` and `steps()` wait. `'remind'`: a notice only |
| `onBackupNeeded(need)` | Required with `'first'`. Once for each press that was stopped for the backup: show `need.advice.text` and a button that calls `setUpBackup()`. In a browser where the file is saved by hand, a deployment, a payment, steps and a key replacement call it right before they are sent, and wait until the file is saved (5 minutes). `need.cancel` is there then: calling it ends the request without sending |
| `backupStore` | Your app's store `{ get, put, delete? }` ([BACKUP-STORE](BACKUP-STORE.en.md)). Without it: a folder or a file |
| `strict` | not given: where the page writes the backup itself (a store, a chosen folder) every request goes after the backup holds it. With files saved by hand an ordinary call goes with the file saved before. `true`: also stops every time where the person saves a file by hand. `false`: only first requests, deployments, payments, steps and key replacements wait; others go after 3 seconds (`backup: 'behind'`) |
| `onBackup(advice \| null)` | The sentence of the backup notice; `null` clears it |
| `wallet` | The connected wallet, for the check before the proof (I173) and for `transfer()`. When somebody else pays the fee: [this](START-DETAILS.en.md#when-another-one-pays-the-fee-for-each-request) |
| `releaseUnsent(tx)` | Only for an app that holds the wallet itself ([details](START-DETAILS.en.md#when-the-app-holds-the-wallet-itself-releasing-the-coins-of-a-transaction-that-was-not-sent)) |
| `lang` | `'ko'` or `'en'`; without it the browser's language |
| `oldStores` | Names of the stores this app used before. The default name of midnight-js is looked at without being named. Where one holds data of the contract being joined, or that cannot be told, `join()` and `joinAsNew()` stop. A store not named here is not always recognised (I388, [details](START-DETAILS.en.md#an-app-that-has-users-already)) |
| `startAsNewBeside` | Names of stores to join beside as if they were not there, although they hold data. That data is not brought over (I389) |

The result of a stopped press has `setUp()` (for a button beside the sentence). A request that went before its backup (`strict: false`) has `backup: 'behind'`. So does the result of `steps`.

### Options of a request and of joining (start path)

| Where | Type | What |
|---|---|---|
| `callTxWith(o)`, `batch(calls, o)` | `o.requestId?: string` | The app's name for it. The same circuit and name are the same request, whatever the arguments are (I230) |
| the same | `o.patchState?: (stored) => next` | Written on the stored state after the earlier requests are settled, before the proof (I231) |
| the spec of `join`, `joinAsNew`, `deploy`, `replaceAuthority` | `providers?: { zkConfigProvider?, proofProvider? }` | Circuit keys and prover of this contract (I233) |
| the spec of `join`, `joinAsNew` | `signingKey?` | The maintenance signing key of this contract, when it was kept elsewhere. It is stored on this device and in the backup ([more](START-DETAILS.en.md#replacing-the-maintenance-signing-key), I480) |
| `join(spec, o)` | `o.version: number`, `o.migrate: (state, from) => next` | The number of the shape of the private state, and what changes it. Give both (I234) |
| `joinAsNew(spec, state, o)`, `deploy({ version })` | `version?: number` | The number of the first state |

More: [START-DETAILS](START-DETAILS.en.md#what-your-app-can-say-besides). Of `createCallGuard`, `callTx`, `batch` and `open` take `requestId`, and `callTx` and `batch` also `patchState` and `providers`.

### Advice codes of the start path (`advice.code`)

`auto`: the app may look at the chain again with `advice.run()` without asking. `show`: show the one sentence in `advice.text`. Where `sendAgain` is "yes" the same request may be sent again. In brackets: `advice.first`, what has to happen before that; until then the answer stays the same. A person does what the sentence says and presses again. A program that calls again by itself does so only when there is no `first` ([code that tries again](START-NODE.en.md#code-that-tries-again)). "–": `join` results, where there is no request to send.

| `advice.code` | When | `kind` | `sendAgain` |
|---|---|---|---|
| `saved` | an interrupted request was settled and saved just now; also when that request is pressed again and stopped once (`status: 'already-done'`, this one was not sent) | `show` | no |
| `not-sent` | an error before the hand-over to the node (`wasNotSent`). Also when the proof or a wait took so long that the transaction is nearly past its time limit (I192) | `show` | yes |
| `contract-refused` | an `assert` of the circuit stopped it (`failed assert`). Nothing was sent, and the same press ends the same way (I142) | `show` | no |
| `previous-done` | the request pressed first in another tab is over; this tab's press was not sent (only through `onChange`, I141). If what went in there is the same request that was pressed here, `saved` comes instead (`sendAgain: false`, I352) | `show` | yes |
| `did-not-land` | the chain proved it did not land (`dropped`) | `show` | yes |
| `steps-left` | work done with `contract.steps()` got part of the way (`Recovery.steps`); pressed again it goes on from the next step (I187-I191) | `show` | yes |
| `checking` | sent, not known yet (`pending`, `busy`) | `auto` | no |
| `offline` | the chain cannot be asked (`offline`) | `auto` | no |
| `previous-call-open` | an earlier request on the same state is still open, so this one was not sent. | `auto` | no |
| `not-sent-yet` | the proof, or the wallet's balancing, has not answered for a minute (`timing.stallMs`). Nothing was sent yet. The `Recovery` in `onChange` has `cancel()` (I54). Also while it waits for a wallet window of another request of this site (I171, told after 0.7 s), and when another request took its window | `show` | no |
| `cancelled` | the person cancelled it, it was not sent (`CallCancelledError`, I54) | `show` | yes (`person`) |
| `cancel-too-late` | the wallet already had it when it was to be cancelled; the request goes on (I54) | `show` | no |
| `landed-but-changed` | landed, but the saved value changed meanwhile (`conflict`) | `show` | no |
| `partly-landed` | may have succeeded only in part (`undecidable`) | `show` | no |
| `other-account` | a request of another account is open (`foreign`) | `show` | no |
| `other-account` | the wallet is on another account at a press (I199): nothing was sent, and the sentence gives the beginning of the address of the account that is needed | `show` | yes (`wallet`) |
| `other-network` | a request of another network is open (`foreign`). Or the wallet is on another network than the app, not sent (with `wallet`, I173: `status: 'not-sent'`, press again after switching) | `show` | no |
| `unreadable` | the journal or the stored data is damaged and there is no second copy (`unreadable`, I242). At the start: there is data the app used before (I388) | `show` | no |
| `app-outdated` | the network is on a version this app's parts do not know (protocol, proving data, an indexer of another shape; I240, I241). Before the hand-over nothing was sent; after it, the updated app finds out | `show` | no |
| `app-outdated` | this page is an older version of the app: a newer one has already changed the data on this device (`join(spec, { version, migrate })`, I234), or a newer one made the backup file. Nothing is sent and nothing changes; loading the page again helps | `show` | no |
| `app-bug` | the app passed a value the journal cannot hold (`JournalValueError`); not sent. An argument of another type or number than the circuit takes (a `number` for a `Uint`); not sent (I329). With the `Contract` type that `compactc` writes, `cg.join<Contract>(spec)`, such an argument does not compile. Or the wallet answered `InvalidRequest`: at balancing it was not sent, at submitting the chain decides (`status: 'waiting'`, `kind: 'auto'`, I172) | `show` | no |
| `stopped` | stopped on a broken invariant (`InvariantError`) | `show` | no |
| `unknown` | an error after which it is not known whether it was sent | `auto` | no |
| `wallet-refused` | the wallet said it refused. At balancing it was not sent for certain (`status: 'not-sent'`) and the next press goes without a wait. At submitting (`WalletRefusedError`, `status: 'refused'`) it may still land, so that is checked first. Or it is locked while the earlier request is being sent on (`hand-over-refused`: open it and press **the same request** again, the same transaction goes). A row shown later says that the wallet refused it or that it was stopped right before it went: the record cannot tell the two apart (I396) | `show` | yes (`wallet`) |
| `node-refused` | the node did not accept its first hand-over (a refusal of a later copy stays `checking`, I405) (somebody else changed it first, for example; I110). Pressed again, it asks the chain about the earlier one first (30 s from the refusal) and sends a new transaction | `show` | yes |
| `deployed` | a contract deployment (`cg.deploy`) that was cut off is on chain, its signing key and first private data are stored; also when the one pressed before was already done and this one was not sent (the address is `contractAddress`) | `show` | no |
| `done-elsewhere` | a request with `once()` is on the ledger already (I71), and this device has no record of having done it: it was done on another device, or here and its result was told. Where this device's own records cannot be checked now, the sentence says that it may have been this device or another one (I395) | `show` | no |
| `refused-landed` | a request the wallet said it refused landed after all and is saved | `show` | no |
| `refused-gone` | an earlier refused request never landed; the one after it stands | `show` | no |
| `double-landing` | the refused request and the one after it may both have landed | `show` | no |
| `state-missing` | `join`: this device holds no state (none is created). If the app removed it through `cg.vault`, the result has an `acknowledge()`: call it and `join` again, and the data is back as it was (I356) | `show` | – |
| `store-other-network` | the store belongs to another network (`VaultNetworkError`): `join` and `joinAsNew` do not open it, and a call stops before proving when the network changed after opening (nothing sent). Also the reason a call already sent could not be saved | `show` | no |
| `join-failed` | `join`, `joinAsNew`: connecting failed for another reason | `show` | – |
| `state-mismatch` | `join`: the stored state does not fit the contract on chain (`VaultStateMismatchError`) | `show` | – |
| `wrong-contract` | no contract at that address, or it does not fit the app. After a refusal of the node, when the contract's verifier keys are not the ones of this page any more: "reload this page" (I246) | `show` | – |
| `changed-elsewhere` | another tab has just changed the store (`VaultRaceError`), or another device goes on with the same backup (`backupStore`, or the chosen backup folder). For another tab there is no `first`: just make it again. Also a result of `takeOver`, `setUpBackup`, `continueWithout`, `forgetBackup`: show the sentence; the same button once more goes on (not `forgetBackup`) | `show` | yes (`takeOver`) |
| `network-down` | the network, wallet or proof server could not be reached before anything was sent. The sentence names the proof server or the indexer when it was that | `show` | yes |
| `app-config` | the app is set up wrongly (`VaultConfigError` and the like); trying again changes nothing | `show` | no |
| `recipient-key-missing` | the app gave no encryption key for the recipient of a shielded coin (`callTxWith()`). Nothing was sent, and it stays so until the key is given | `show` | no |
| `signing-keys-off` | the vault keeps no signing keys (`VaultSigningKeysOffError`) | `show` | no |
| `wallet-locked` | the wallet is locked (as `StartError` from `startCallGuard` also: disconnected) | `show` | yes (`wallet`) |
| `wallet-disconnected` | the connection to the wallet was lost, not sent (I172). Lost while submitting it is `checking` instead: it may have gone | `show` | yes (`wallet`) |
| `wallet-permission` | the wallet does not allow this site (`PermissionRejected`, I172); the same until it is allowed in the wallet's settings | `show` | no |
| `device-secret-changed` | the device secret changed: what is stored cannot be opened | `show` | no |
| `storage-unavailable` | nothing can be stored in this window (a private window, for example) | `show` | no |
| `storage-full` | no space on the device; says that it was not sent when that is so | `show` | yes (`space`) |
| `not-enough-funds` | too little DUST for the fee, or of the token; not sent. With `wallet`, no DUST at all is said before the proof (I173) | `show` | yes (`wallet`) |
| `start-failed` | `startCallGuard` could not start for another reason (`StartError`) | `show` | – |
| `backup-missing` | `onBackup`: something is stored and no backup file was made yet, or the uploaded backup is gone from the store (with another sentence) | `show` | – |
| `backup-stale` | `onBackup`: the last file does not hold everything stored now | `show` | – |
| `backup-made` | `makeBackup`: a file was made (whether it was saved is not known) | `show` | – |
| `backup-partial` | `makeBackup`: a file was made, but some of the data could not be put in | `show` | – |
| `backup-failed` | `makeBackup`: no file could be made. `setUpBackup`: the folder took nothing (one more press asks for a folder again) | `show` | – |
| `restored` | `restoreBackup`: the backup is on this device now | `show` | – |
| `backup-same` | `restoreBackup`: everything in the file is already here (file and code work together) | `show` | – |
| `backup-older` | `restoreBackup`: this device is newer than the file, nothing changed. Or the backup in the store or folder is an old one (its device backs up elsewhere now): one more press brings it | `show` | – |
| `backup-parted` | `restoreBackup`, `takeOver`, `setUpBackup`: the data of the device and of the backup went separate ways, not overwritten. The same restore once more: the backup's. The backup button: this device's | `show` | – |
| `backup-gap` | the first request after a restore from a backup that can lack requests (a file saved by hand, a backup its device has left): nothing was sent. Once read, the next press goes. Also once when a file in the backup folder cannot be read (from `restoreBackup` and `takeOver` too) | `show` | – |
| `restore-unfinished` | `restoreBackup`, `onBackup`, `join`: a restore did not finish; the same file once more | `show` | – |
| `auto-backup-off` | `stopKeepingBackup`: off. `setUpBackup`: the browser wants one more press | `show` | – |
| `auto-backup-paused` | `setUpBackup`, `onBackup`: the browser needs permission again; press the button | `show` | – |
| `auto-backup-lost` | `onBackup`: the backup folder is not there (deleted or moved) or cannot be opened; press the button and choose one again | `show` | – |
| `auto-backup-unavailable` | `setUpBackup`: this browser has no window for a folder | `show` | – |
| `backup-first` | the backup is not ready, could not be written first, or is gone from the store (`backup: 'first'`); nothing was sent. When it only could not be written now there is no `first`: make it again a little later | `show` | yes (`backup`) |
| `backup-ready` | `setUpBackup`, `confirmCode`: the backup has its place; says what to do with the code | `show` | – |
| `backup-code-wrong` | `confirmCode`: not the group that was asked for | `show` | – |
| `backup-code-unconfirmed` | `setUpBackup`: the question about the code was closed; requests wait until the code is confirmed | `show` | – |
| `backup-behind` | `onBackup`: the last change is not in the store or the folder yet; it is written again by itself | `show` | – |
| `backup-without` | `continueWithout`, `onBackup`: the person chose to go on without a backup | `show` | – |
| `backup-store-unreachable` | `setUpBackup`, `restoreBackup(null, code)`, `forgetBackup`: the store does not answer; nothing changed | `show` | – |
| `backup-not-found` | `restoreBackup(null, code)`: there is no backup under this code in the store or the chosen folder | `show` | – |
| `backup-forgotten` | `forgetBackup`: the uploaded backup was deleted | `show` | – |
| `authority-replaced` | `replaceAuthority`: the maintenance signing key was replaced, and the new one is on this device | `show` | – |
| `authority-checking` | `replaceAuthority`: sent, not known yet; the new key is on this device | `show` | – |
| `authority-refused` | `replaceAuthority`: the wallet or the node refused; pressed again, the same new key is sent again | `show` | yes (`person`) |
| `authority-not-replaced` | `replaceAuthority`: not replaced, and it cannot happen any more; the old key still counts | `show` | yes |
| `authority-elsewhere` | `replaceAuthority`: this device does not have the key this contract takes; nothing was sent | `show` | – |
| `authority-shared` | `replaceAuthority`: this contract is not maintained by exactly one key with one signature; stopped before the wallet is asked, nothing was sent | `show` | – |
| `backup-unreadable` | `restoreBackup`: not a backup file, or damaged. Also when the browser could not read the file to its end; the sentence then does not call it damaged (I359) | `show` | – |
| `backup-code-typo` | `restoreBackup`: a typing mistake in the recovery code | `show` | – |
| `backup-code-other` | `restoreBackup`: the code is well typed but not this file's, or the file is damaged | `show` | – |
| `backup-other-account` | `restoreBackup`: a file of another account. Also when an app without a wallet has made a new key on a new device (I493) | `show` | – |
| `backup-other-network` | `restoreBackup`: a file of another network, or from before the network was started over | `show` | – |

## Notes on installing

The commands are under ["Install" in the README](../README.en.md#install). Building inside the repository creates `node_modules/` and `dist/` there (both git-ignored), so copy the package folder first. An `npm audit` warning while installing the build tools is harmless, and `npm install` creates `package.json` if your folder has none.

- Import name is `@proof-kit/call-guard` (the file name `proof-kit-call-guard` is npm's rendering of it).
- Requires Node 22.18 or later. Peer dependencies: `@midnightntwrk/midnight-js-contracts` ~6.0.0, `@midnightntwrk/midnight-js-protocol` ~6.0.0 and `@midnightntwrk/ledger-v9` ~1.0.2 (npm 7+ installs them automatically). Only midnight-js 6.0.0 was tested; npm refuses 6.1 or later beside it.
- Check an install (read-only): `CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <journal dir>` (`CALL_GUARD_PASSWORD` is the journal password, needed to decrypt entries; with no journal folder it only says so and creates nothing)

## Adopting it with the real SDK (Node)

Preconditions:

- Pass `indexerUri`, the indexer's GraphQL v4 URL: call-guard asks it whether the transaction landed and reads chain time from it (or pass your own `chain`).
- Set `providers.config.ttlSeconds`, the transaction's time-to-live: after it (plus the margin) a transaction not on chain can no longer land, so call-guard can decide `dropped`. Keep it short (e.g. 600) so an interrupted call is settled within minutes rather than staying `pending`. The TTL bounds only `pending`: an `offline` entry (chain unreachable) blocks the next call on that state until the connection is back, and `conflict` / `undecidable` until a person decides. For circuits with a deadline (vote reveal, auction close), keep TTL + margin shorter than the time left before the deadline.
- **`balanceTx` is taken for one that may send the transaction too** (I460): the ids are journaled before it is asked, and a lost answer is settled from the chain. When it only pays, give the option `onlyBalances: true` or wrap it, `balanceTx: onlyBalances(…)`: then a call that was cut while it was being paid for is not waited for.
- A private state can hold `null`, booleans, strings, numbers, `bigint`, `Uint8Array`, `Map`, `Set`, `Date`, `URL`, `RegExp`, `Buffer`, other arrays of numbers (`Float64Array`, ...), and plain objects and arrays of these (I26, I235). With a class instance, a function, `BigInt64Array`, `ArrayBuffer`, an invalid `Date`, `undefined` inside an object, or a cycle, `callTx` throws `JournalValueError` before sending anything. A `Map` or `Set` in another order is another value. When a store of your own loses such values (plain `JSON`), the read after the save finds out and the journal entry stays. 0.1.1 and earlier call journals and backups with such values damaged, and change nothing.
- Pass `scope` if more than one account can see the same journal. The wallet, the submitter (`midnightProvider`) and the private-state store must all be bound to that account: **on an account switch, create new providers and a new guard.** If a store or submitter follows the wallet's current account instead, also pass `scopeNow` (returns the current account; its argument says before what it is asked: `'start'`, `'wallet'`, `'hand-over'`, `'store'`): then nothing is read or written while another account is current (`foreign`), and a call whose account changed while proving is not submitted (`NotSentError`). Without `scopeNow` it says so on the console once per program (`CALL_GUARD_NO_SCOPE_NOW`, I262) and goes on.

The margin after the TTL is the `ttlMarginMs` option of `createCallGuard` (default 120 000 ms); `waitMs` (default 120 000 ms) bounds how long `callTx` waits, counted from the moment the bytes were **handed to the wallet**. The chain is watched all that time, whatever the wallet does (I49); when the wallet answers "accepted", `waitMs` starts again from there.

### Node

For a Node app look at the start path first: [START-NODE.en.md](START-NODE.en.md). This is the piece for apps that choose their own stores; it has no deployments, key replacement, payments, steps or backup.

```ts
import { createCallGuard, FileJournalStore, PendingCallError, RefusedCallLandedError, WalletRefusedError, CallNotStoredError, InvariantError, wasNotSent } from '@proof-kit/call-guard';

const providers = { /* your existing midnight-js providers */ config: { networkId: 'preview', ttlSeconds: 600 } };
const guard = createCallGuard(providers, {
  journal: new FileJournalStore('./call-guard-journal', password), // 12+ characters
  indexerUri: 'https://indexer.preview.midnight.network/api/v4/graphql',
  scope: providers.walletProvider.getCoinPublicKey(), // one journal per wallet account (I27). An app already in use without scope: "Switching to scope" below first
});

const results = await guard.reconcile(); // once at start-up: settle calls interrupted last time
for (const r of results) if (r.reason === 'landed-untold') showDone(r); // one cut off last time has landed; the next call of the same request is stopped once
// Do not call guard.acknowledge(r.key, { id: r.entry!.id }) here: the same request right below would go out again. Only when a person has pressed "OK"

try {
  const found = await guard.callTx({ compiledContract, contractAddress, circuitId, privateStateId, args }); // instead of submitCallTx
  // { txId, status: 'SucceedEntirely', blockHeight, journal, cleanup, result, private, public }, returned only after the new private state is saved
  if (found.journal !== 'removed' || found.cleanup.length) log(found.journal, found.cleanup); // saved; only the journal clean-up is unfinished: the next reconcile() does it
} catch (e) {
  if (e instanceof RefusedCallLandedError) showDone(e.settled);                   // not sent: an earlier call the wallet said it refused landed after all (done; do not repeat)
  else if (e instanceof PendingCallError && e.settled?.reason === 'landed-untold') showDone(e.settled); // not sent: the same request landed and nobody had heard. Whoever wants one more calls again
  else if (e instanceof PendingCallError) showBusy(e.message, e.settled);          // not sent: another call on the same state is open (e.settled: what settling it once gave)
  else if (e instanceof CallNotStoredError) showPending(e.outcome, e.retryAfterMs); // handed to the Midnight node, not saved yet; the journal keeps it
  else if (e instanceof InvariantError) throw e;                                    // call-guard bug: stops, deletes nothing
  else if (e instanceof WalletRefusedError) showRefused(e);                         // the wallet said it refused (e.cause.code 'Rejected'); entry kept as e.refusedEntry; the same guard checks it before a new send. wasRefused(e) tells it apart too (wasNotSent is false)
  else if (wasNotSent(e)) showNotSent(e);                                           // known not to have reached the node: a new request is fine
  else showCheckAgain(e);                                                           // unknown whether it was handed over: no new request, reconcile() only
}
```

- **Backup is not in here.** If losing the machine matters, use [START-NODE.en.md](START-NODE.en.md). To put it together by hand: [portable in TOOLS](TOOLS.en.md#portable-backup-export-and-import).
- **Offer a new request only when `wasNotSent(e)` is true, when the result is `dropped`, or, with the same guard, when `wasRefused(e)` is true.** **The exception is `RefusedCallLandedError`:** this call was not sent, so `wasNotSent` is true, but the earlier transaction did land; show "already done", do not offer a new request. `wasNotSent` marks only errors thrown before this call's bytes reached the node (`NetworkChangedError` (the network was made anew or changed meanwhile, I330), `PendingCallError`, `CoinConflictError`, `JournalValueError`, `JournalUnreadableError`, and any other error before the hand-over, wrapped as `NotSentError` with the original in `e.cause`). The wallet **explicitly refusing** inside `midnightProvider.submitTx` (`type: 'DAppConnectorAPIError'` with `code` `Rejected` or `PermissionRejected`) is a `WalletRefusedError`: **not a `NotSentError`, `wasNotSent(e)` is false and `wasRefused(e)` is true**. A wallet can say "refused" **after** relaying the bytes, so the entry is **kept**, marked `refused`, as `e.refusedEntry`, settled from the chain until TTL + margin (`e.settlesAfter`) and never sent again (I47). It does not block the next call: the same guard's next `callTx` / `open()` asks the chain about it first and, if it landed, sends nothing and throws `RefusedCallLandedError` (a `PendingCallError` subclass; `settled` is usually `stored`). Right after a refusal the earlier transaction may not show yet, so before the new bytes go it is asked about until 30 s (`refusedSettleMs`) have passed since the refusal. So "fine to try again" holds **only with the same journal** (another device or a cleared journal has no such check). The wallet's error is `e.cause` (you can say "you cancelled"). A wallet that signals a refusal in another shape: throw `NotSentError` from your own `submitTx`. A `{ code: 'Rejected' }` without `type` is not read as a refusal: it is ambiguous (`CallNotStoredError`, `pending`, with `cause`) and waits until TTL + margin; an app that knows nothing was sent throws `NotSentError`. A wallet error that may have reached the node (`Disconnected`, `InternalError`, `InvalidRequest`, a transport error) is a `CallNotStoredError` (`pending` etc.) with that error as `e.cause` and `e.settlesAfter` saying how long it can last (`watch()` settles it then). `CallNotStoredError` and `InvariantError` are never marked. On a `CallNotStoredError`, `retryAfterMs` is at most 30 s for a fresh call whose journaled bytes can be sent again (else until TTL + margin; `settlesAfter` says how long it can last), and `e.fault` names the error that stopped a settle (e.g. `VaultNetworkError`: `offline`, but waiting does not help). After anything else, run `reconcile()` again.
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

let session = await connect(currentAccount);
onAccountChange(async (account) => { session = await connect(account); }); // a call under way ends with the account of the old session
```

Browser: import from `@proof-kit/call-guard/browser` (as in `connect()` above). Needs a secure context (https or localhost). The IndexedDB journal can be wiped by the browser (private windows on close, Safari after a period of disuse, storage pressure); call-guard does not call `navigator.storage.persist()`. App follow-up work after a save (caches, "my history" lists) is not redone by `reconcile()`: recompute it from the private state or make it idempotent. In the voting DApp we adopted 0.1.0 in, the real `git diff` was 15 source lines added, 3 removed (plus 1 line in `package.json`); the 0.1.1 form adds the `wasNotSent` branch and `scope` (not re-measured). With `guard.wrap()` (B bundle) a DApp that calls the deployed handle's `callTx.x(...)` keeps its call sites: one call site is still 15 added / 1 removed by hand count, each further one 0 (`test/pack/ADOPT.md`).

## Added in the B bundle (`3d364e0`, version still 0.1.1-rc1)

Additions only; the API above is unchanged. At the time it was checked with the fake SDK only (`npm test`: ok 247, not ok 0 at `0fdcda5`; mutants X36–X48); limit 12 says where later versions ran.

- **`callTx` settles a leftover first.** If the slot of this private state holds an earlier call's entry, `callTx` settles it once exactly as `reconcile()` would (same lock, same decision table and runtime checks, one `settled` event). If that settles it away (`stored` / `dropped`, entry not `kept`), the new call goes on, built on the saved state, and carries the earlier call's result as `earlier` (R5 below). Otherwise it throws `PendingCallError` with `e.settled`: the same record `reconcile()` returns (with `storedHash` for `conflict` / `undecidable`, so `resolve()` can be called from it). A dead owner's reservation is no longer removed silently. `open()` follows the same slot rules. Calling `reconcile()` at start-up is still recommended (it covers other private states).
- **`reconcile({ deadlineMs, signal })`** never holds start-up past the deadline or the abort: entries not looked at by then are `offline` (nothing read or written; since the G fixes `journal: 'unknown'`, `reason: 'not-looked-at'`); the entry being settled at that moment is `busy` (journal `unknown`) and finishes under its lock in the background, with its own `settled` event. If the journal itself does not list in time, it throws (nothing settled). **`wait: false` (I300)**: one look at each entry. What was sent again (I47) is not waited for: it is `pending` (`reason: 'resent'`), the next entry has its turn, and `watch()` looks every 3 s from then on.
- **`guard.watch({ onChange, onError, minMs, maxMs, offlineMs, deadlineMs, signal, target })`** calls `reconcile()` again by itself and decides nothing of its own: `pending` at its `retryAfterMs`, `offline` / `busy` after `offlineMs` (15 s), a person's outcomes (`conflict`, `undecidable`, `foreign`, `unreadable`) after `maxMs` (60 s), every delay within [`minMs` (1 s), `maxMs`]. With nothing open it idles until `callTx` leaves an entry behind (`CallNotStoredError`, `PendingCallError` with `settled`: by that result), until `callTx` is refused because another call, `reconcile` or process holds the private state (`PendingCallError` without `settled`: after `offlineMs`), until a `reconcile()` the app calls itself (portable `importBackup`'s, a start-up one) shows an entry still open (by the same rules as after a pass), until the browser comes back online / visible, or until another tab brought an entry of the same journal to its end (I306, the journal's `onRemoved`). No wake-up asks sooner than `minMs`, and wake-ups only move the next pass earlier, so repeated ones still give one pass per delay. `open()` alone does not wake it (call `reconcile()` after it, as portable does, or `check()`). Returns `{ stop(), check() }`.
- **`guard.wrap(deployed, { privateStateId })`** guards the handle `findDeployedContract` / `deployContract` returned: `wrapped.callTx.vote(a, b)` runs `guard.callTx({ compiledContract, contractAddress, privateStateId, circuitId: 'vote', args: [a, b] })`. Call sites stay as they are. A handle of another ledger era is refused; pass `circuitIds` to keep the handle's unchecked-circuit refusal (G fixes). A transaction context (several calls in one tx) is refused with `NotSentError`.
- **`CallResult`** (the value of `callTx` and wrapped calls) now also has `result` (the circuit's return value), `private: { result, nextPrivateState }` (a copy of the stored state) and `public` (the SDK's public call data from building, plus `txId`, `status`, `blockHeight`). Not the finalized-tx fields call-guard does not read (`txHash`, identifiers, the tx itself).
- **`beforeSubmit` event**: sent once per call after the entry is durably `submitting` (tx ids and TTL journaled and read back) and right before the bytes go to the node's `submitTx`. Not awaited: a handler cannot hold the submit back. Named and placed like midnight-js #1746's `beforeSubmit` hook.
- **`chainTime` / `settlesAfter`** on `CallNotStoredError` and `reconcile()` results (ISO): the chain time of the answer the decision was made on, and the chain time (TTL + `ttlMarginMs`) after which a tx still not shown can no longer land. Compare them with each other, never with the device clock.
- **`guard.open(spec)`** journals a call submitted outside `callTx` (an SDK `beforeSubmit` hook, an entry carried from another device) as `callTx` journals its own: `{ contractAddress, privateStateId, circuitId, txIds, ttl, nextPrivateState, prevPrivateState? | prevHash?, phase?: 'submitting' | 'submitted', id?, era? }`. Same slot rules; the same `id` with the same content already in the slot gives `opened: false`. If `open()` throws, do not submit (every error it throws except `InvariantError` is `wasNotSent`). TTL in milliseconds and the `submitted` base: see the G fixes below.
- **Ledger era (`era`) on entries, invariant I37.** Each new entry records the ledger era its SDK builds for (`Sdk.era`, default `'v9'`); entries without it read as `'v9'`. A submitted entry of another era than the guard's is never dropped on an empty answer or `FailEntirely` past TTL + margin: it is kept as `undecidable` (an answer read across eras is no proof that it did not land); landings still settle. Way out: `discard(key, { id, force: true, reason })` while the chain shows no landing, and (G fixes, I38) only once chain time is past TTL + margin. Before moving the app to a new ledger era, `reconcile()` with the old SDK until `pending()` is empty.
- **`@proof-kit/call-guard/seal`** exports the journal's own envelope and codec (`seal`, `unseal`, `deriveKey`, `newSalt`, `PBKDF2_ITERATIONS`, `encode`, `decode`) for packages that must write the same bytes; a box sealed here opens in a `FileJournalStore` / `IndexedDbJournalStore` with the same key.

## Fable review G fixes (`39b1e63`, `ada94e7`, version still 0.1.1-rc1)

Fixes for the four must-fix items and the code-level recommendations of the Fable review G (`docs/FABLE-REVIEW-G.md` in the repository, Korean); conditions I38–I46 in [docs/INVARIANTS.md](INVARIANTS.md). Checked with the fake SDK only (`npm test`: ok 325, not ok 0 at `e1bf292`); the 30 000-run model (0 violations) and the full mutation run (12/12 named, 73/73 extra with X49–X65) were re-run by the coordinator at `934b23a` (no log file in the repo).

- **`open()` rules (I42).** `ttl` is epoch **milliseconds** (or a `Date` / ISO string): a TTL before 2001-09-09 (epoch ms < 1e12) is refused whatever its form, since it is almost surely seconds read as milliseconds (1970), and it is never multiplied for you; pass `new Date(seconds * 1000)`. `phase: 'submitted'` needs `prevHash` or `prevPrivateState` (the state the carried call was built on); without either it is refused, because "the stored state now" would let an older candidate overwrite a newer state. The same `id` is "the same call" (`opened: false`) only with the same content (sent phase, every tx id, TTL, candidate hash, era, network, and starting-state hash when given); anything else is another call and goes the slot way (settled first; `PendingCallError` if still open). New `era?` carries a moved entry's ledger era (default: this guard's). With `phase: 'submitted'` and an `id`, the marks of a refused call can be carried too (I151): `refused` (its time), `refusedBy: 'node'`, `aside: { passedBy? }` for one already moved aside, `passedRefused` for one that went past refused calls. For one that was not refused, its bytes `tx` (hex) can be given too: only a press of the same request (`req`) sends them, with `holdUntold` on (I152). `fallibleIn` names the segments that hold all this call does (I150; leave it out if you do not know).
- **Force discard across eras (I38).** An entry kept only because it was written for another ledger era (I37) can be force-discarded only once chain time is past its TTL + margin with no landing shown, exactly when `reconcile()` calls it `undecidable` (`reason: 'cross-era'`); before that it can still land and the discard is refused ("can still land"). `PendingCallError` then points to `discard(key, { id, force: true, reason })`, not `resolve()`.
- **Deadlines (I40).** Entries `reconcile({ deadlineMs, signal })` did not look at are `offline` with `journal: 'unknown'` (was `'kept'`) and `reason: 'not-looked-at'`. An `InvariantError` in a settle that went on in the background is sent as a `warning` event (`code: 'invariant'`) and to running watches' `onError`; one in the foreground is thrown after every entry was tried, with the pass's results in `err.results` (`watch` hands them to `onChange` first).
- **`callTx`.** Never throws after the state is stored (also with an `undefined` candidate, I44). A second `submitTx` from the SDK within one call is refused (one hand-over, one `beforeSubmit`, I45). This run's own pre-submit leftover is dropped at once instead of blocking for `maxBuildMs`.
- **`wrap(deployed, { privateStateId, circuitIds? })` (I43).** Refuses a handle of another ledger era (e.g. a v8 handle). `wrap` never calls the handle's own functions, so `findDeployedContract({ circuitIds })`'s refusal of unchecked circuits is not seen: pass the same `circuitIds` and other circuits are refused with `NotSentError`.
- **Era fixed at creation (I46).** The guard's era is read once from `sdk.era` (default `'v9'`); a later change is not seen, create a new guard.
- **`discard(key, { id, storedHash? })`.** `storedHash` is optional; when given it is compared with the stored state under the lock (`StaleDecisionError` if it changed).
- **`reason` (`SettleReason`)** on `reconcile()` results, `CallNotStoredError` and `settled` events: a stable machine-readable why, so a screen can tell apart outcomes that share a name without parsing `detail`: `fail-entirely-until-ttl` (pending: FailEntirely, but the same bytes may still land until `settlesAfter`; not final, no new request), `not-on-chain` (pending), `refused-landed` (stored: a call the wallet said it refused landed and is saved; `journal: 'kept'` until the user has been told, see below), `no-effect` (dropped, I150: recorded as `FailFallible`, but all this call does was in segments that failed, so nothing of it is on chain; it may be done again), `refused-until-ttl` (pending, S8: an entry the wallet said it refused, not on chain yet; it does not block the next call), `resent` (pending, S8 I47: the journaled bytes were sent again, unchanged; never for an entry with `refused` or `noResend`), `hand-over-refused` (pending, I47: the wallet refused the last hand-over after the call had ended, e.g. it is locked; only a press of the same request sends the same bytes on, R10), `carried-unsent` (pending, I152: a call that came with a backup, not on chain, never sent from this device; only a press of the same request sends the same bytes), `landed-untold` (stored, I50, only with `holdUntold`, which the start path sets: it landed and is saved, and nobody was told by the press that awaited it; `journal: 'kept'`), `no-wallet-answer` (pending, I49, only from `callTx`: the wallet was handed the bytes and has not answered within `waitMs`, and the chain does not show them; they may be on their way, or the wallet may still be asking the person, so say "please check your wallet"; `reconcile()` says `not-on-chain` after that), `fail-entirely`, `expired`, `never-sent` (dropped), `fail-fallible`, `cross-era`, `no-tx-ids-or-ttl` (undecidable), `double-landing` (conflict, S8: a refused call and a later call that went past it may both have landed; a person decides, `drop` needs `allowLanded`), `not-looked-at`, `invariant` (offline). Absent where the outcome has one meaning (another `stored`, `busy`, `foreign`, `unreadable`, a `conflict` other than `double-landing`, `offline` from a chain or store that did not answer). The `warning` event's `code` is now `'hold-release-failed'` or `'invariant'`.
- **Node `worker_threads` work (0.2.0, I221).** A lock names the thread too. Two processes or workers must share one journal folder; a journal store of your own needs `hold()`, or give `oneProcess: true` when only one process ever uses it: without either, `createCallGuard` does not start (I226).

## S8 fixes (0.1.1-rc3): wallet refusal, resending the same bytes, a pruned indexer

Fixes from the adversarial review (2026-12-22) and the T3 result; the sentences and tests are the "S8" lines of I14, I35, I42 and I47 in [docs/INVARIANTS.md](INVARIANTS.md) and [docs/gate3/ACCEPT-S8.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-S8.md) (Korean).

- **A wallet refusal keeps its entry (I35)**: `WalletRefusedError` / `RefusedCallLandedError` above. The next call asks the chain about the refused entry before taking the slot and again right before its bytes go; if it is still not on chain, the entry is moved aside to `<slot key>.r.<id>` (`sideKey`, `isSideKey`, `lockKeyOf`; `entry.slot` holds the slot key) and the new call goes. Aside entries show in `pending()`, `reconcile()` and `settled` events. The refusal in `callTx` itself sends no `settled` event (only `journal`, `beforeSubmit`); when the entry settles later (`reconcile()`, `watch()`, the next `callTx`) its `settled` carries `entry.refused`, and `outcome: 'stored'` there means "it went through after all": a screen must not say "try again".
- **Both landing goes to a person (I35 8).** If a refused call was in fact relayed and a later call that went past it lands too, `passedBy` / `passedRefused` make it `conflict` (`reason: 'double-landing'`) even when the two candidates are equal. `resolve()` decides; `drop` needs `allowLanded`.
- **The same bytes are sent again (I47).** The bytes handed to the node (`tx`, `Sdk.txBytes`) are journaled with the `submitting` write. If none of a cut-off call's ids is on chain before TTL, `reconcile()` and the B1 slot settle hand the same bytes over again (`reason: 'resent'`, at most 3 times, never rebuilt or re-proved, never for a refused entry). If the wallet refuses such a resend, `noResend` is journaled, not `refused` (R5); only a press of the same request sends the same bytes on (R7, R10).
- **A pruned indexer (I14).** An indexer with a head but no block 1 gets nothing sent (`NotSentError`: "Point indexerUri at an indexer with the whole chain"). Entries sent before are never dropped on its "absent" (`offline`); past TTL + margin, `discard(key, { id, force: true, reason })` is the way out.
- **A TTL in seconds is refused (I42)** in `callTx` too: `< 1e12` from `sdk.inspect` is a `NotSentError` before `submitting` is written.
- **Node refusal narrowed (I35 7).** What the error text calls a node refusal is "Invalid Transaction" or a `1010:` code, only without transport words (timeout, ECONN, ETIMEDOUT, socket, network, disconnect).
- **Journal entries have 32 fields**: `refused`, `landed`, `slot`, `tx`, `resent`, `passedBy`, `passedRefused`, in R5 `noResend`, in R7 `req`, in X2 `mayCancel`, `cancelled` and `result`, for I110 `refusedBy` and for I152 `carriedTx` were added ([docs/JOURNAL-FORMAT.md](JOURNAL-FORMAT.md)); older entries read as before.
- **The tools next to it followed (FIX12).** ui shows `WalletRefusedError` (`not-sent.wallet-refused`: may send, "the earlier request is checked first") apart from `RefusedCallLandedError` (`done.refused-landed`) and turns a `stored` with `entry.refused` into "it went through after all". The start path gives `wallet-refused`, `refused-landed`, `refused-gone` and `double-landing` advice ([docs/START.en.md](START.en.md)). flow never takes a wallet refusal as "not sent" evidence, hands it to a person and resends only through `guard.callTx`. portable does not move entries with S8 marks or keys with an aside entry (a clear refusal, [docs/BACKUP-FORMAT.md](BACKUP-FORMAT.md) section 5, Korean).

## Fixes after the independent acceptance (0.1.1-rc3): pressing again, the marker, a store of another network

What the independent acceptance found in rc3 ([ACCEPTANCE-RC3](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3.md), re-measured in [ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md), both Korean). In the second independent acceptance round ([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md), Korean) the heavy failures of round 1 (silent double landing, landed with `wasNotSent=true`, `fastDrop` loss) did not come back. The round as a whole still did not pass (a submit that never answers, fixed in R5 below; limit 24; part of the E2E not run).

- **A refusal is not "not sent".** `WalletRefusedError` is not a `NotSentError`: `wasNotSent` is false, the new `wasRefused` is true.
- **Pressing the same request again right after a refusal sends the same transaction on (`holdUntold`, on by default, I170).** When the app was told of the refusal and that transaction can still land (I402), no new transaction is made: the journaled bytes are handed over again. One transaction lands once, so there is nothing to wait for and nothing is proved again. If the first copy landed late, its result is the result of this press. If the wallet refuses again: `WalletRefusedError`.
- **A request the wallet once took is not made into a new transaction (I174).** If the wallet took a request, refused only a later hand-over of it, and another request went past it, the first copy can still land. Pressing that request again hands the same bytes over when the private state is unchanged; otherwise it waits with `PendingCallError` (`settled.reason: 'refused-until-ttl'`) until `settlesAfter`.
- **A new transaction after a refusal waits for the earlier one (`refusedSettleMs`, default 30 s).** This is the way for another request, for a guard with `holdUntold` off, and for a request whose result the journal cannot hold. The new request is proved as always; right before its bytes go, the refused ids are asked about until this long has passed since the refusal. Seen: nothing is sent, `RefusedCallLandedError`. No answer from the chain at the end: `NotSentError`. 0 turns it off. What remains is limit 21.
- **A refused call that landed stays as a marker until the user knows.** `reconcile()` gives `outcome: 'stored'`, `reason: 'refused-landed'`, `journal: 'kept'`: the state is saved and the entry stays (`entry.landed`), also across a reload. The next `callTx` / `open()` stops once with `RefusedCallLandedError` and removes it. If the app told the user itself, `guard.acknowledge(key, { id })` removes it; call it once a person has seen it, never straight from `onChange` (start path: the advice's `acknowledge()`). `doctor` says "saved, the app has not told the user yet". The marker does not keep the state out of a backup.
- **The option that deleted an entry on a node's `1010` is gone.** A copy of a transaction already in a block gets `1010` too, so it lost landed states. Passing it makes `createCallGuard` throw with the reason.
- **Told once.** A page that died while a refused call was moved aside left two entries of that call; `acknowledge()` or the next press now clears both markers. And `open()` no longer leaves its own entry when it throws because the state of an earlier refused call could not be saved (that never-sent call was watched to its TTL). The random model found both.
- **Nothing is sent with a store of another network (I48).** `callTx` and `open()` call `privateStateProvider.checkNetwork?.()` (the vault has it) before anything is journaled or proved, and so does sending a cut-off call again. If it throws, nothing is sent: `NotSentError` with that error as `cause`. A store without the method is not asked.
- **`StartError`.** `startCallGuard()` throws it with one `advice` (`wallet-locked`, `device-secret-changed`, `storage-unavailable`, `start-failed`, ...). Where this device can never open its data again it has `setAside()` too ([START-DETAILS](START-DETAILS.en.md)).
- **Error classes of the start path** (`@proof-kit/call-guard/start`, `/start/node`): `StartError`, `NotSentError` (throw it in your `balanceTx` to say "this was not sent"; the same class as in `.` and `./browser`), `OldStoreError` (the `error` of a `join()` that an old store stopped: `names`, `sure`).
- **The journal password opens in either Unicode form (NFC, NFD).** Entries are sealed with the password as typed; the other form is tried only to read. Older journals open as before. An envelope naming another `kdf` or `it` is reported as "unsupported journal envelope", not as a wrong password.
- **`JournalValueError.path` never holds an object's key names** (they can be secret): `nextPrivateState{#1}[0]` is the first item under the object's first key (`Object.keys(state)[0]`). Every error class has its own `name`.

## R5 fixes (0.1.1-rc3): a wallet that never answers

Fixes N1 of [ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md) (Korean): when the wallet's `submitTx` never answered, `callTx` did not end although the transaction landed, and every tab saw `busy`. The sentences and tests are I49 and the "R5" lines of I14, I18 and I35 in [docs/INVARIANTS.md](INVARIANTS.md).

- **The call ends without the wallet's answer (I49).** After the hand-over the chain is watched too: once the transaction shows, the state is saved and the call returns (there may be no `submitted` event then). If it does not show, the call ends after `waitMs` with `pending`, `reason: 'no-wallet-answer'`. A late answer sends and saves nothing.
- **The private state's lock is let go while waiting (I18).** Another tab's `reconcile()` sees a call that waits for its block as `pending`, not `busy`, and saves it if it landed. A separate call lock is held for the whole call, so a new press in another tab is still refused at once (`PendingCallError`). A `hold` or `withLock` of your own must return `null` / `BUSY` at once when taken, never wait.
- **`earlier`.** A call that settled an earlier one out of its slot carries that result as `CallResult.earlier` (also on the error, and on the result of `open()`). `earlier.outcome` `stored` means **both** calls landed.
- **`stopAfterLanded(earlier, { circuitId, sameRequest? })` (guard option).** Asked when the earlier call landed and was saved. Return `true` and the new call is not sent: `PendingCallError` with the earlier call as `settled`. Without it the new call goes. `sameRequest` says whether it is the same request (R7). The start path uses `holdUntold` below instead.
- **A refusal nobody was told is not `refused` (I35).** A refused resend, or a refusal that comes after the call ended, is `noResend`. If that transaction lands, the person's next action is not stopped with `RefusedCallLandedError`.
- **Nothing is sent on a network without block 1 yet (I14)**: `NotSentError`.

## R7 fixes (0.1.1-rc3): the same request after a reload, a locked wallet

The sentences and tests are I50, I47 and the "R7" lines of I13, I18 and I35 in [docs/INVARIANTS.md](INVARIANTS.md) (Korean).

- **`holdUntold` (guard option, on by default; I50).** Turn it off (`false`) only for a program that repeats calls with the same arguments and has no person to tell (a bot, a scheduled job). When a cut-off call landed and the press that made it never got its result, its entry stays as a marker (`reason: 'landed-untold'`, `journal: 'kept'`). The next `callTx` / `open({ args })` of the **same request** (circuit and arguments) is stopped once: `PendingCallError` with `settled.reason` `'landed-untold'`, `wasNotSent` true. The one after it goes. Another request is never stopped for this, and one that never landed (`dropped`) can be sent again at once.
- **Only two things count as "told":** the request's own `callTx` returned its result, or the app called `guard.acknowledge(key, { id })`. A `reconcile()` result, `watch`'s `onChange` and events do not count: the guard cannot know whether a person saw them.
- **With it off, the guard still says so.** `earlier.sameRequest` tells whether the earlier call was the same request (`true`, `false`, absent when not known: older entries, arguments that cannot be compared). `earlier.outcome === 'stored' && earlier.sameRequest` means the same thing landed twice.
- **The arguments are not written down.** The journal holds a fingerprint (`req`) made with a new random key per entry. Events, errors and the support bundle do not carry even that. A backup file carries it, inside the seal, for a call that was under way only (I144): the restored device needs it to stop the same request and let another one go. Whoever can open the journal can still check a guess against it.
- **A locked wallet no longer blocks (I47).** When a resend, or the late answer, is a refusal, the result is `pending` with `reason: 'hand-over-refused'`. Open the wallet and press the same request again: **the same transaction** is sent on (it used to be blocked for about 12 minutes). After a refusal `reconcile()` and `watch()` never send it again by themselves (R10).
- **Another request after a refusal (R10).** The earlier request's bytes do not go again. It becomes an ordinary refused call (`refused`), is moved aside, and the new request goes once 30 s have passed since the refusal (`refusedSettleMs`). The result's `earlier` is the earlier request (`refused-until-ttl`, `sameRequest: false`). If the earlier one shows up on chain right before the new one is sent, the new one is not sent: `RefusedCallLandedError` with `settled.sameRequest: false`. When the two cannot be compared (an old entry without `req`, `open()` without `args`), neither is sent and `PendingCallError` waits until the earlier one is settled.
- **The support bundle** carries `origin`, `slot`, `passedBy` and `passedRefused`, never `req`.

## Added after 0.1.1-rc3 (X2): cancel before sending, the circuit's result, calls without private state

The sentences and tests are I54–I56 in [docs/INVARIANTS.md](INVARIANTS.md) (Korean).

- **No answer before the hand-over is said (I54).** When building, proving or balancing takes longer than `stallMs` (guard option, 60 s by default, 0 turns it off), `onEvent` gets `{ kind: 'stalled', entry, stage, ms }`. `stage` is `'building'`, `'proving'`, `'turn'` (it waits for another wallet window), `'wallet'`, `'passed'` (another request took its window, I171) or `'checking'`; it comes again at every change of stage after that, and `{ kind: 'stall-over', entry, ms }` when it is over. **Nothing is cut off by itself:** a proof can take minutes, and the person may be looking at the wallet's window.
- **`guard.cancel(key, { id })` (I54)** gives up a call that was not handed over yet. With `{ cancelled: true, freed }` that call **is never sent**, even if the proof or the wallet answers later; its `callTx` ends with `CallCancelledError` (`wasNotSent` true). `freed` true: press again at once. False: the tab that ran the call is frozen, and until it wakes up or is closed the next call is `PendingCallError`.
- **When it cannot be cancelled it says why.** `reason` with `cancelled: false`: `'handed-over'` (the wallet has it: the chain decides, as before), `'gone'` (that call is over), `'not-cancellable'` (`open()` runs it and does not look at the mark), `'busy'` (being decided right now: call it again). The guard that runs the call can stop it even when the journal does not answer (I325). From another guard or tab it throws then, and nothing was decided.
- A call of another tab can be cancelled too, with the same journal. A call of another account is refused.
- **`guard.circuitResult(r)` (I55)**: what the circuit of a cut-off call returned. `r` is a result this guard gave (a row of `reconcile()` or `watch`, `earlier`, an error's `settled`), and there is a value only when its `outcome` is `stored`. `{ known: true, value }`, or `{ known: false, why, detail }` (`'not-stored'`, `'not-recorded'`, `'not-encodable'`). A copy each time. It does not sit on the result object, so logging or reporting that object never takes it along (and a copy of the object cannot be asked). With `holdUntold` it is there again after every reload until the call is told; without it only on the result that settles the call.
- When the journal cannot carry the value, **the call goes all the same**, and only its absence is recorded, with the place and the kind (no key names). Unlike the private state (I26), the value decides nothing about what is saved.
- `open({ result: { value } })` keeps the value of a call the app sends itself.
- **Calls without private state (I56).** Leave `privateStateId` out of `callTx`, `open()` or `wrap(deployed)`. The private-state store is neither read nor written. There is one slot per request (account, contract, circuit, arguments), so **different requests do not wait for each other.** The same request pressed again after a cut-off is treated as it is with a `privateStateId`: `PendingCallError` while it is not known, and stopped once and told when it landed unheard and the guard has `holdUntold` (I50). Pressed once more after that, it goes.
- After reopening, `reconcile()`, `pending()` and `watch()` find them in the journal; their `privateStateId` is `''`. One that did not land is removed after its time, one that landed is removed as `stored`, and the mark of an unheard one stays until `acknowledge()` or the next press of the same request.
- `resolve(key, 'store')` is refused: there is nothing to save. Only a transaction that landed in part is left to a person, and `'drop'` ends it.
- When the circuit made a private state but there is no `privateStateId`, the call is not sent: `PrivateStateIdMissingError` (`wasNotSent` true). Sending it would lose that state.
- A `JournalStore` of your own gets a slot per request when it has `tag?(text): Promise<string>` (64 hex digits, the same after reopening, made with a secret key); without it there is one per circuit. The three journals of this package have it.
- Start path: leave `privateStateId` out, `cg.join({ contractAddress, compiledContract })`. `joinAsNew()` is not needed.

## The 9 outcomes

Values of `reconcile()` results' `outcome` and of `CallNotStoredError.outcome` (`unreadable` comes only from `reconcile()`; `busy` from `reconcile()` and, rarely, from `callTx` when this process lost the cross-process lock after submitting). Show end users text chosen by `outcome`, not the developer-facing `detail` string.

| Outcome | Meaning | Journal | What the end user should see |
|---|---|---|---|
| `stored` | Transaction fully succeeded and the new private state is saved | removed | "Done." |
| `dropped` | Interrupted before reaching the Midnight node, or chain time passed TTL + margin (`ttlMarginMs`, default 120 s) with no successful tx. Private state unchanged | removed | "This request was not applied. Please try again." This transaction can no longer land, so a new request is fine. If the wallet then reports insufficient funds, the interrupted attempt may still hold its fee coin for a while (seen with the testkit wallet): ask to retry a bit later |
| `pending` | Indexer says "not there" but TTL + margin has not passed | kept | "Checking your request; this can take a few minutes." Buttons using the same state are locked |
| `offline` | The chain (indexer) could not be reached | kept | "Connection lost; we'll check again when you're back online." Also: the device store or journal failed. No new request |
| `undecidable` | Partly succeeded (`FailFallible`), and part of this call may be on chain (if none is, it is `dropped`, `no-effect`) | kept | "Only part of the request was applied; this needs review by the app's operator." **Default: leave it as it is and tell the operator**, who decides with `resolve()` only after checking this call's effect in the contract's public state, never the end user automatically |
| `conflict` | Landed, but the saved private state changed in the meantime | kept | "This overlaps with a change made elsewhere; choose which to keep." **Default: export a backup, then `resolve(key, 'store', seen)`** (saves the state the chain proved landed); with `reason` `double-landing` choose nothing, leave it and tell the operator. Never overwritten automatically. Keep the result's `entry.id` and `storedHash` for `resolve()`. `'drop'` (keep the other change, lose this landed call's new state) only with `{ allowLanded: true }` |
| `busy` | Another tab or process is building or settling on this private state, or this guard's own call is still running (that call settles it). Another tab's call that waits for its block is `pending`, not `busy` (R5, I49) | kept | "In progress in another window." Retry later automatically |
| `unreadable` | Journal entry cannot be decrypted (wrong password, damaged file) | kept | "Cannot open the recovery record; check your password." **Default: do not remove it; ask for the password again and `reconcile()`.** `discard()` only when it cannot be recovered; it needs a **permanent-loss** warning |
| `foreign` | Entry from another network (different genesis, or a network re-created with the same genesis: block 1 differs or came after the entry's TTL + margin, I14), another account (`scope`), an old entry written without `scope` (seen by a scoped guard), or another account is current (`scopeNow`) | kept | "A record left from another network or account." **Default: do not remove it; switch to the network or account that made it and `reconcile()`** (it settles there by itself). Same permanent-loss warning before `discard()` |

Rule: delete only when the chain proves it, never overwrite a saved state that differs from the starting one, and make no decision when the chain cannot be reached. An empty `reconcile()` result means only that no entry is open now; it is not proof that the last call went through.

Recovery calls for the entries `reconcile()` keeps (the key is the entry's journal key, from `guard.pending()` or the reconcile result):

- `guard.resolve(key, 'store' | 'drop' | { set: value }, seen)`: for `conflict` and `undecidable`. `seen = { id: r.entry.id, storedHash: r.storedHash }` from the result that was shown; both are required for every action, `'drop'` too. Under the lock the entry id and the stored state are checked again, the chain must show the transaction landed, and it must still be a person's decision. Otherwise nothing changes and it throws `StaleDecisionError` ("reconcile() settles it by itself" when `reconcile()` can now settle it alone): run `reconcile()` and show the new result. `'store'` keeps this call's new state, `'drop'` keeps the stored one, `{ set }` saves a merged value. When the stored value is damaged and cannot be read, `storedHash` is `'damaged'` (I311): pass it on as it is, and `'store'` puts this call's state in its place while `'drop'` leaves it for a backup to replace. **`'drop'` over a call the chain shows landed (`SucceedEntirely`, i.e. every `conflict`) needs `resolve(key, 'drop', seen, { allowLanded: true })`** (I32 (다)): it removes the entry and its candidate, so unless the stored state already holds this call the landed call is gone from the device, and call-guard cannot tell. Without `allowLanded` it is refused and nothing changes (a plain `Error` naming `allowLanded`, not `StaleDecisionError`). `allowLanded: true` is the person saying "the stored state shown already holds this call (it was saved, then changed)" or "losing its private state is fine"; the record and the `resolved` event then carry `droppedLanded: true`. Not needed for `FailFallible` (`undecidable`), where the call's effect may not be on chain; only accepted with `'drop'`.
- `guard.discard(key)`: removes an `unreadable` entry only. A readable entry needs the shown id: `guard.discard(key, { id })` removes an entry from another network; `guard.discard(key, { id, force: true, reason })` removes a damaged entry the chain can never settle; another account's entry also needs `allowOtherScope: true`. All are irreversible: the entry's new private state is lost for good.

## Same request twice = applied twice

A `callTx` with the same arguments, made **after the earlier result was heard**, is a new piece of work; call-guard does not block it. The same request whose result **nobody heard** is stopped once and told (`holdUntold`, on by default, I50, R7 above); with `holdUntold: false` it is sent and `earlier.sameRequest` says so. On an accumulating contract (balances, counters) a request sent again after the first one landed is applied twice. Offer a new request only after `wasNotSent(e)`, `dropped`, or a wallet refusal (`wasRefused(e)`) with the same guard. The exception is `RefusedCallLandedError`: `wasNotSent` is true, but the earlier transaction landed, so sending again applies it twice. After `CallNotStoredError` or an unknown error, run `reconcile()` only: the first transaction can still land. `holdUntold` recognises "the same work" after a lost response on the same device, in the same journal, with the same arguments. For another device, cleared storage or arguments made anew each time, keep a work id and its result in the app, or make the contract refuse duplicates.

## Upgrading the app

**On the start path `join(spec, { version, migrate })` does all of this** ([more](START-DETAILS.en.md#a-new-version-with-another-shape-of-the-state-version-migrate)). For an app that uses `createCallGuard` itself: if a new app version changes the shape of the private state: (1) on start, `reconcile()` first, (2) check `pending()` is empty, (3) only then migrate, (4) if not empty, postpone the migration. Keep a format number inside the private state: then a migration done too early turns an old candidate into `conflict` (0 writes) instead of saving it. Settle that conflict with `resolve(key, 'store', seen)` and let the start function migrate again: the old candidate is the old-format value with the call applied, so migrating it puts the call into the new-format value. Do not use `'drop'` there: over an entry the old version left before saving, the migrated value is the call's starting state and `'drop'` loses the landed call (upgrade table A16-U3b: 4000 instead of 5000). Since this fix such a `'drop'` is refused without `{ allowLanded: true }`. Do not change the journal store name, password or `privateStateId` when upgrading, or old entries are hidden. Without a format number, with the wrong order and with identical bytes after migration, call-guard cannot tell the old unit from the new one.

- **When several processes share one folder, use the start path.** Its lock is held by the operating system and does not break however long a process stands still (I222). With `FileJournalStore` used directly, a living holder keeps its lock on Linux (I263); on macOS and Windows it breaks after 30 minutes of standing still. One folder shared by several computers is not supported on either path ([LIMITS](LIMITS.md) 16).

## Switching to `scope` (account migration)

1. Do not run the old and new versions at the same time. 2. On the account that wrote the old entries, build a guard **without** `scope` over the **old** private-state store and `reconcile()`. 3. Repeat until `pending()` is empty (news of a request that landed, `landed-untold`, stays until a person has seen it and you call `acknowledge()`). 4. If anything cannot be read or confirmed, keep the original journal and store and stop. 5. If you moved the private state to a per-account store, read it back there and compare before switching. 6. From then on always pass `scope`. Last resort, outside these steps: if that account is gone for good, `discard(key, { id, force: true, reason, allowOtherScope: true })`, which still removes only other-network or damaged entries.
