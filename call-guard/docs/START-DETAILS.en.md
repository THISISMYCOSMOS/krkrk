# The start path: details and every limit

> 한국어: [START-DETAILS.md](START-DETAILS.md) · Read first: [START.en.md](START.en.md)

For looking things up once the code of START.en.md is in place. There is no need to read it from the top.

- [The fields of a result](#the-fields-of-a-result) · [Codes](#advicecode) · [What is decided for you](#what-the-start-path-decides-for-you)
- [Adding it to screens you already have](#adding-it-to-screens-you-already-have): connecting the wallet, React, after a request, erasing, a passphrase screen
- [Deploying a contract](#deploying-a-contract) · [Backup and restore](#backup-and-restore) · [What it protects](#what-it-protects) · [What it does not protect](#what-it-does-not-protect) · [Tests](#tests)

## The fields of a result

- `providers` are the midnight-js providers the DApp already builds (`walletProvider`, `midnightProvider`, `proofProvider`, `zkConfigProvider`, `publicDataProvider`, `config`). Their `privateStateProvider` is replaced by call-guard's store (the vault). Deploy with `cg.deploy` ([Deploying a contract](#deploying-a-contract)); use `cg.providers` for anything else. `invalidateEncryptionCache()` of the official Level store is not on `cg.providers.privateStateProvider`: calling it throws a `TypeError`. An app that calls it when a person logs out has to leave that line out.
- `INDEXER_GRAPHQL_URL` is the http address you give `indexerPublicDataProvider` (indexer GraphQL v4).
- `show`, `backupNotice`, `showCode`, `saveFile`, `freshPrivateState`, `sendButton` and `cancelButton` are app code.
- A result is one of two. `ok: true`: done. `ok: false`: it always carries exactly one `advice`.
  - `advice.kind === 'show'`: one sentence for the person (`advice.text`).
  - `advice.kind === 'auto'`: something the app may do without asking (`advice.run()`: look at the chain again). The watch the start path turns on already does it, so calling it is optional. `text` is what to show meanwhile. **When it is the result of `join()`, your app has to call `join()` again every few seconds** (there is no connection, or a deployment of this device is still being checked; I630). `attached` in START is that code. If you wrapped `join` in a function of your own, as the examples below do, call that function again.
  - `sendAgain`: whether the same request may be sent again. True when nothing was sent (`not-sent`; also when **another** request, refused before, landed late and this one was held back for it), the chain showed it can no longer land (`did-not-land`), the wallet or the node refused (`wallet-refused`, `node-refused`), steps are left (`steps-left`), or another press sends **the same transaction** (a payment that is being checked, a request taken over from another device). It is false, although nothing was sent, when a person has to read something first (`backup-gap`) or the app or a permission of the wallet has to be mended (`app-config`, `app-bug`, `wallet-permission`). For `wallet-refused` it holds **only when sent again through this start path's `callTx`**: the same guard over the same journal first asks the chain about the refused request and does not send if it landed (`refused-landed`). It is false for `already-done`: it is done, so an app must not send it again by itself. The person may want one more, so the button stays on (the `sendButton.disabled` line of the code in START.en.md).
  - `advice.first` (only when there is one): what has to happen before the request can go (`backup`, `takeOver`, `wallet`, `space`, `person`). A person reads it in the sentence; a program that calls again by itself has to stop there ([code that tries again](START-NODE.en.md#code-that-tries-again), I297).
  - `status` (on failure): `not-sent`, `refused` (the wallet refused), `already-done` (an earlier request is already done and nobody had been told: the **same request**, cut off, or one the wallet said it refused; this one was not sent. With `refused-landed` the earlier one is this same request, or one whose arguments cannot be compared with it: say "already done", not "this one is done". When it was surely **another** request, the status is `not-sent` with the same code: press again), `waiting`, `did-not-land`, `needs-person`, `stopped`, `unknown`.
  - `earlier` (only when there is one): this press found an **earlier request** of the same private state still open, and this is what became of it (one `Recovery`). With `ok: true` and `earlier.advice.code === 'saved'`, **both** requests are on chain (on this path only when they were different requests; the same one is held once). When the wallet had refused the earlier one, `earlier.advice.code` is `wallet-refused` and the earlier one is not sent again. When this press was stopped because an earlier one had got onto the chain, `advice.text` says when that one was pressed, and `earlier` is its row (I875). The code of START.en.md already shows it.
- **When it cannot start**, `startCallGuard` throws a `StartError`, which has an `advice` too: `wallet-locked` (the wallet is locked or not connected), `device-secret-changed` (what is stored cannot be opened any more), `storage-unavailable` (this window cannot save data), `store-other-network`, `network-down`, `app-config`, `app-outdated` (the network is on a newer version than this app's parts know), `unreadable` (a record here is damaged and cannot be read), otherwise `start-failed`. Nothing was sent or removed; the original error is its `cause`. A mistake in the options (no `name`, no `indexerUri`...) is for the developer and stays a plain `Error`.
- **When this device can never open its data again**, the `StartError` has `setAside()` (I245). There are four such cases: the key that opens the data has changed, a stored record and its second copy are both damaged, the network was made anew under the same name (a re-created devnet or testnet), or there is only data of a call-guard before 0.2.0 (`unreadable`, I331). Give it to the "OK" beside the sentence, as START does with `show(text, e.setAside)`. It leaves the old data where it is and begins with stores of another name (the page is loaded again); the person then restores a backup. It never happens by itself: a wrong `indexerUri` must not start people over. Back on the network of before, the same "OK" goes back to the data of before. When only one entry of the journal is damaged the start succeeds, and its row and the requests it stops have an `acknowledge` that does the same. An app that gives its own stores in `StartEnvironment` has none of this.

### `advice.code`

You can switch on `advice.code`. Requests, joining, starting: `saved`, `deployed` (a deployment that was cut off is done; its address is in the sentence and in `contractAddress`), `done-elsewhere` (a request with [`once()`](#once-once-on-any-device) is done already, on this device or on another one), `not-sent`, `contract-refused` (an `assert` in the circuit stopped it: nothing was sent, and the same press ends the same way, so `sendAgain` is false), `previous-done` (the request pressed first in another tab is finished: press now), `did-not-land`, `steps-left` (work done with [`steps()`](#several-steps-that-belong-together-steps) got part of the way; press again to go on), `checking`, `offline`, `previous-call-open`, `not-sent-yet` (nothing was sent yet and it takes long; from `onChange`), `cancelled` (the person cancelled it, it was not sent), `cancel-too-late` (the wallet already had it), `landed-but-changed`, `partly-landed`, `other-account`, `other-network`, `unreadable`, `app-bug`, `app-outdated` (the network is on a newer version than this app's parts know: the app has to be updated and the person reloads the page; before the hand-over nothing was sent. Or this page is the old one: [a version with a higher number](#a-new-version-with-another-shape-of-the-state-version-migrate) has changed the data on this device or made the backup, nothing was sent, and loading the page again helps), `recipient-key-missing` ([the recipient's key](#paying-a-shielded-coin-to-somebody-else) is missing, nothing was sent), `stopped`, `unknown`, `state-missing`, `state-mismatch` (the stored state does not fit the chain), `store-other-network` (what is stored belongs to another network: switch back to it), `wrong-contract` (no contract at that address, or not this app's), `app-config`, `signing-keys-off`, `changed-elsewhere` (another tab just changed it), `network-down`, `wallet-locked` (the wallet is locked), `wallet-disconnected` (the connection to the wallet was lost, not sent), `wallet-permission` (the wallet does not allow this site: the same until it is allowed, so `sendAgain` is false), `device-secret-changed`, `storage-unavailable`, `start-failed`, `join-failed` (any other failure to connect), and five for refusals: `wallet-refused` (the wallet did not approve. `status` `not-sent`: certainly not sent; `refused`: it may still land. Also when the wallet was locked while the request pressed before was being sent on: open the wallet and press **the same request** again, and **the same transaction** is sent on), `node-refused` (the network did not accept it, usually because somebody else changed the same contract first; pressed again, it asks about the earlier one first and sends a new transaction), `refused-landed` (the request said to be refused landed after all and is saved; do not send again), `refused-gone` (a refused request moved aside never landed), `double-landing` (the refused request and the one after it may both have landed; a person's).

Automatic backup: `auto-backup-off` is a result of `stopKeepingBackup()` (and of `setUpBackup({ with: 'window' })` where the browser wants another press); `auto-backup-unavailable` says that this browser has no window for a folder; `auto-backup-paused` (permission is needed again) and `auto-backup-lost` (the folder is not there or cannot be opened) also come through `onBackup`. Why something could not go: `not-enough-funds` (too little DUST or token), `storage-full` (no space on the device). When it stopped before sending, the sentence says so.

Replacing the maintenance signing key ([`replaceAuthority()`](#replacing-the-maintenance-signing-key)): `authority-replaced` (done), `authority-checking` (sent, not known yet), `authority-refused` (refused), `authority-not-replaced` (not replaced), `authority-elsewhere` (the key the contract takes is not on this device), `authority-shared` (not maintained by exactly one key, so not done).

Backup and restore: `backup-missing` (no file was made yet), `backup-stale` (the last file does not hold all of the present data) and `restore-unfinished` (a restore was cut off: the same file once more) come through `onBackup`. `backup-made`, `backup-partial` (some of it could not be put in) and `backup-failed` are results of `makeBackup()`; `restored`, `backup-same`, `backup-older`, `backup-parted`, `backup-unreadable`, `backup-code-typo`, `backup-code-other`, `backup-other-account` and `backup-other-network` of `restoreBackup()` (what they mean: [what a restore answers](#what-a-restore-answers)). Both also use `previous-call-open`, `refused-landed`, `state-missing`, `store-other-network`, `unreadable`, `other-network`, `network-down` and `app-config`, with a sentence that fits a backup or a restore.

Backup first (`backup: 'first'`, the default): `backup-first` (not ready, or it could not be written first; not sent) is a result of requests, deployments and signing-key replacements. That result has `setUp()`, which calls `onBackupNeeded` once more. **There are two sentences:** the result's and, right after it, the one of `onBackupNeeded`. Keep the second, with the backup button: it says what to do now. The result's needs no place of its own. With a store or a chosen folder a request always goes after the backup holds it. With files saved by hand only deployments, payments, steps and signing-key replacements do. An ordinary call, the first one too, goes with the file from before the press: when the device is lost before a new file is saved, what that call changed is lost (with `strict: true` every call waits for its file). With `strict: false` a request after the first can go before the store or folder holds it, too (I248). `backup-gap` is the result of the first request after a restore from a backup that can lack such requests: it was not sent, and the sentence says when the backup was made. It also comes once when a file in the backup folder cannot be read (I293). Once the person has read it, the next press goes (I273). `sendAgain` is false. `backup-ready`, `backup-store-unreachable` and `backup-code-unconfirmed` (the question about the code was closed) are results of `setUpBackup()`, `backup-code-wrong` of `confirmCode()`, `backup-not-found` of `restoreBackup(null, code)`, `backup-forgotten` of `forgetBackup()`, `backup-without` of `continueWithout()`. `onBackup` gives `backup-behind` (the last change is not in the backup yet) and `backup-without`. When another device goes on with the data it is `changed-elsewhere`. This device keeps that and sends nothing until somebody presses the backup button or `takeOver()`. When the uploaded backup is gone from the store, `backup-missing` (the notice) and `backup-first` (a request) come: nobody can tell whether another device went on meanwhile, so it takes one press of the backup button to go on ([two devices](BACKUP-STORE.en.md#two-devices)).

- **An app that goes from `backup: 'remind'` to the default:** the next request is stopped once, also for people who made a file or switched automatic backup on. It goes on once they pressed the backup button and confirmed that they wrote the code down. Checking or finishing a request that was sent already is not held up.
- **The write before the hand-over:** Every request waits for the place of the backup, and is not sent when the write fails. The wait is up to 10 s (`fileMs`) for each answer, and a request usually asks twice (a read, then the write). So with a store that takes 8 s for each answer one request takes about 16 s, and two steps about 32 s. With no answer at all it stops after 10 s. If the app wrote `strict: false`, only the first backup of a contract, deployments, payments, steps and new signing keys do; the others wait 4 s at most and go.

  Which request waits for a backup that holds it (I600; the same on a contract with private data and without):

| Request | A store, a chosen folder, `backupDir` | There with `strict: false` | A file saved by hand | There with `strict: true` |
|---|---|---|---|---|
| A call, `batch` | waits | does not wait | does not wait | waits |
| A deployment, a key replacement, a payment, steps (`steps`) | waits | waits | waits | waits |

  In a store or a folder the first call of a contract waits as well, whatever `strict` says.

The `Recovery` of `not-sent-yet` has `cancel()`: put it on a button. It never throws. The press of the cancelled request ends as `cancelled` (`sendAgain: true`); when the wallet already had it, `onChange` says `cancel-too-late`.

News comes in the order of the presses: the oldest first, the newest last. The sentence ends with the time of the press (and the date, when it was another day), and `pressedAt` has it as ISO. News of a deployment has its address instead.

`Recovery` carries the guard's `reason` too. The `Recovery` of a request that landed and nobody was told (`reason` `landed-untold`: it was cut off, or `refused-landed`) has `acknowledge()`: call it when you **know the person has seen it** (they closed the notice, for example), not straight from `onChange`. Leaving it out is safe: the next press of the same request is just stopped once with `already-done`, and the news comes again in `cg.recovered` at every start. The code in START.en.md puts it on an "OK" button.

**News that a request did not land (`did-not-land`)** has `acknowledge()` too, on the rows of `cg.recovered` and `onChange`: it comes again at every start until "OK", or until a later request there succeeds (I145). The `did-not-land` of a press itself and of its `earlier` has none: the person hears it right there. Other rows without it (`wallet-refused`, `refused-gone`, `steps-left`, a payment that did not go...) are said once, or come again by themselves while they are so. The next sentence may take their place, but **not another row of the same batch**: when `rs` has several, list them one below another.

A request this device cannot finish by itself has `acknowledge()` too (I244): `landed-but-changed` (the app changed the data meanwhile), `double-landing` (it and the one that was said to be refused both landed) and `partly-landed`. It is on the row and on the result of the press that met it (`r.acknowledge`). It means **"go on with the data of this device"**. The chain is asked again, and only a request that still stands like that is ended. The data here is not touched, and what the request made is put aside in the vault (up to four for each private state; no backup has them). When the contract refuses a later request (`contract-refused`), that result has an `acknowledge`: it puts the data that was set aside in place and sets the present data aside, and it can be changed back the same way. If your app has a team, asking it first is better: only the app can join the two.

#### What the circuit returned

A circuit's return value (a receipt number, a position in a queue) normally comes as `r.result.result`. **If the press was cut off before it ended**, the value is in `Recovery.result` of the stored request: in `cg.recovered`, `onChange`, `earlier`, and in `r.earlier.result` of the press that is stopped with `already-done`. `bigint`, bytes and nested objects come back as they were, until the person is told (`acknowledge()`, or that press).

- When there is none to give, `resultMissing` says why: `'not-recorded'` (a record that does not say what was returned: a request the app ran by itself with `cg.guard.open()`) or `'not-encodable'` (a class instance, for example: something the journal cannot carry exactly). The request is sent and saved all the same.
- **It is private data.** It exists only encrypted, in the journal and in the backup file, never in sentences, errors or the diagnostic file. `result` is not enumerable, so a row that is logged whole or copied with `{ ...r }` does not take it along: read it off the row itself.

Sentences are Korean when `navigator.language` starts with `ko`, English otherwise (`lang` overrides).

## What the start path decides for you

| Decided | Value |
|---|---|
| Private-state store | the vault (wraps the official Level store), Web Locks between tabs, signing keys kept too (`signingKeys: 'include'`) |
| Password | a device secret (`deviceSecret`): kept in this device's IndexedDB in plaintext. Never asked for |
| Journal | IndexedDB (`<name>-call-guard@<network>-journal`), encrypted with the same device secret |
| Account | `walletProvider.getCoinPublicKey()` = the store's account = the journal `scope`. The wallet is asked for its account again three times a request: at the press, before its window, right before the hand-over (I199) |
| Joining (N1) | `join()` only opens the stored state. Nothing stored: `state-missing` (if this device holds it under another account of the wallet, the sentence says so: I610), **nothing written** (no new secret). The only way to create is `joinAsNew()` |
| TTL | 600 s when `providers.config.ttlSeconds` is absent. An app's own value is kept. A request nobody knows the end of holds the next one back for this time and 2 minutes more: about 12 minutes with 600, about an hour with 3600. "12 minutes" on these pages is with 600 |
| At start | settles cut-off requests once (`cg.recovered`) and turns the watch on (`cg.stop()` ends it; a program that ends itself waits for it first, `await cg.stop()`; `onChange`, if given, gets `Recovery[]` on every change. After a press that ended without a result (`checking`, `unknown`...) it is called once the result is known. What was read from `cg.recovered` is not repeated through `onChange`). Asks once that storage not be cleared (`navigator.storage.persist()`; the browser may say no) |
| The contract address | Capitals, a leading `0x` and white space around it make no other address; what comes back is in lower case (I730). `join()` and `joinAsNew()` first ask whether a contract is there (`publicDataProvider.queryContractState`). If not, they ask again for up to 30 s (one deployed moments ago), then `wrong-contract`. An indexer that says nothing gives `network-down` after 10 s, or after 2 s when it was silent at the start already (I301). From `join()` this is `auto` and the app calls it again; `joinAsNew()` has stored nothing then, so the person presses again (I630). midnight-js waits for ever for an address nobody deployed at |
| Proving or the wallet's balancing never answers (before sending) | after 1 minute (`stallMs`) `onChange` gets `not-sent-yet` with `cancel()`, and it stays in every list until it is over. Nothing is cut off by itself. Only one of cancelling and handing over wins, decided in the journal (I54 in [INVARIANTS](INVARIANTS.md), Korean): a cancelled request is not sent even if the answer comes later, and one already handed over cannot be cancelled |
| A contract without private state | leave `privateStateId` out of `join()`; `joinAsNew()` is not needed. Different requests do not wait for each other. The same request whose result nobody heard is stopped once and told, as below. One that is not finished is in the backup too, so the device it is restored on stops the same request once as well (I56, I200) |
| A wallet that never answers | the chain is watched at the same time. Once the transaction is visible it is saved and the call ends, without the wallet's answer. If it is not visible, the call ends after 2 minutes (`waitMs`) with `checking` (`sendAgain: false`) and a sentence asking to look at the wallet; the watch goes on from there. Mostly no reload is needed (one exception: [LIMITS](LIMITS.en.md) 36) |
| Pressing a request again whose result nobody heard (also after a reload) | when the **same request** (same circuit, same arguments) has already landed and the press that made it never got its result, the next press is stopped once and told (`already-done`, "The request you made before is already done …"). Pressed once more, it goes. If it has not landed yet, nothing new is sent and the earlier transaction is waited for (`checking`, `previous-call-open`). Another request (other circuit or arguments) is never stopped for this (its result has `earlier`). Only two things count as "told": the request's own `callTx` returned its result, or the app called `acknowledge()`. What went out through `cg.recovered` or `onChange` does not count (nobody can know whether a person saw it; the same for news of another tab: pressed again without "OK" it can stop once more). **A result that was on the screen can count as not heard, too:** that it was heard is written from 0.1 s after the result was given back. Written earlier, the result of a page that died before it showed anything would be heard by nobody. So when the browser is closed within about 0.3 s after the result (longer while another request is being saved), the news comes again at the next opening and the same request is stopped once. Nothing is lost or done twice |
| After the wallet refused (late refusals and a locked wallet too) | pressing **the same request** again sends the earlier transaction on as it is; one transaction lands once, so there is no wait (I170). **When `patchState` puts in another value than at the earlier press, it is a new transaction although the arguments are the same:** it goes once 30 s have passed since the refusal, and if the refused one lands later than that, both land (told as `double-landing`). With a `requestId` the earlier transaction is sent on, so only one lands, with the value of the earlier press. A refusal in the approval window comes before anything was handed over: the next press goes at once as a new transaction. Pressing **another request** does not send the earlier one again; the new one goes once 30 s have passed since the refusal (`earlier` tells about the first). Without a press the start path never sends it again by itself. When the two cannot be compared (a request whose arguments hold something the journal cannot carry), neither is sent for up to about 12 minutes |
| After the network (the node) refused | the earlier transaction is never sent again, whichever request is pressed. For 30 s from the refusal the chain is asked whether it landed; if not, a new transaction goes. When the wallet does not pass on the node's number (Lace), the node itself is asked (I253). If it does not answer either, a refusal cannot be told, and the next request waits until the earlier transaction expires (up to about 12 minutes) |
| A person's results | `conflict` and `undecidable` get one sentence and `acknowledge()` (go on with the data of this device, I244); `foreign` and `unreadable` get one sentence. Nothing is overwritten or removed by itself |
| Backup file | one `.cgbackup` file ([format](BACKUP-FORMAT.md), Korean). Inside is the official export format as it is, sealed with the recovery code (PBKDF2-SHA256 600,000 rounds, AES-256-GCM). It is uploaded nowhere. Its name is `<name>-four characters-year-month-day-hourminute.cgbackup` (the four characters: [The recovery code](#the-recovery-code)) |
| Recovery code | one per device and wallet account, drawn with the first file. Kept encrypted in this device's store and used for every file. Not made from the device secret |
| Restore | newer data and data that went another way are not overwritten. One recommendation per result, nothing to choose |
| Backup notice | `onBackup`. It looks beside the calls and never makes them wait; called again only when the reason for a new file changed |

## Several calls in one transaction

Several calls of one contract can go as one transaction, with one fee and one approval. For call-guard it is one request: all of it lands, or none.

```ts
const r = await contract.batch([
  { circuit: 'approve', args: [to] },
  { circuit: 'pay', args: [to, amount] },
]);
if (r.ok) show(r.result.result);   // what each circuit returned, in order
```

- **It lands in this order.** `withContractScopedTransaction` of midnight-js 6.0.0 puts the calls in a random order, so the node can refuse a call that reads what the one before it wrote (midnight-js#1772). `batch()` puts them in order before anything is proved.
- All arguments are given up front: a call cannot take what an earlier one of the batch returned.
- The same request is the same circuits with the same arguments in the same order. A batch and the same calls sent one by one with `callTx` are different requests.
- A text is the same request in either Unicode form (NFC, NFD), and the circuit gets it as you gave it (I540). The same holds for `paymentId`, the names in `steps()`, and the arguments, first private state and `kind` of `cg.deploy()` (I572). `privateStateId` is a name exactly as given: call `.normalize('NFC')` first if a person typed it. Bytes made from a text (say a `Bytes<32>` that is the hash of a password) cannot be seen by us: call `.normalize('NFC')` before you make them.
- A batch with a call that can fail by itself (`kernel.checkpoint()`, or a circuit with a lot of work) is not sent (`app-bug`). Send those one at a time.
- A circuit that uses `once()` cannot be in a batch.
- Calling `withContractScopedTransaction` directly is not guarded.

## One wallet window at a time, and the check before sending

**The wallet's window (I171).** Given two approvals at once, Lace 2.5.3 **never answers the first one** (devnet, 12 of 12). So all tabs of this site ask the wallet one request at a time. There is nothing to turn on.

- A request that waits shows in `onChange` after 0.7 s as `not-sent-yet` with `cancel()`: "Your wallet has a window open for another request. Once you finish that one, it asks you about this one."
- A request the wallet does not answer passes the turn on after 2 minutes, and goes on waiting for its answer. When another request takes the window, its sentence in `onChange` changes: cancel it and press again. A closed tab passes the turn on at once.
- **The time limit (I192).** A transaction is good for 10 minutes from when it is made (`ttlSeconds`). When the proof or the wait took so long that less than a minute is left, the wallet is not asked and the request ends as `not-sent`. Pressing again makes a new one.
- Key changes, your own `deployContract()` with `cg.providers`, and verifier keys changed through `contract.deployed` of a joined contract stand in the same line (I651). What does not go through call-guard (a plain transfer) does not.

**The check before sending (I173).** Give the connected wallet and it is asked before the proof, which takes seconds to minutes.

```ts
// Lace comes under another name (a UUID) each time the page loads; the name it had before is mnLace
const lace = window.midnight.mnLace ?? Object.values(window.midnight).find((w) => w.rdns === 'io.lace.wallet');
const wallet = await lace.connect('preview');
const cg = await startCallGuard({ ...options, wallet });
```

| The wallet says | `advice.code` |
|---|---|
| disconnected (`getConnectionStatus()`) | `wallet-disconnected` |
| has forgotten this page (the browser restarted the worker of Lace) | connected again once by itself, and the request goes on (I252). With two or more accounts Lace asks which one. Another account: `other-account`; no connection: `wallet-disconnected` |
| locked (`Rejected`, with a reason that says so: Lace 2.5.3 answers this at once, without a window) | `wallet-locked` |
| another network than the app | `other-network` |
| no DUST and nothing that makes any (`balance` and `cap` of `getDustBalance()` both 0) | `not-enough-funds` |
| the indexer cannot be reached | `network-down` |

- All are `status: 'not-sent'`, `sendAgain: true`: no proof, no wallet window, no journal entry.
- **It stops a request only when it is certain.** No answer or an error: the request goes on. It waits half a second at most.
- The proof server is not asked beforehand. When it cannot be reached, `network-down` names it before any wallet window opens.
- **0 DUST does not stop you for good.** A new or restored wallet may answer 0 while it synchronises. Press again after 30 seconds and the request goes on: the wallet decides. If that transaction reaches the node, this page no longer believes the 0.
- When somebody else pays the fee, do not give the whole `wallet`: the DUST of this wallet does not matter then. Give only what tells the account ([how](#when-another-one-pays-the-fee-for-each-request)).
- **If your app asks the wallet for permissions beforehand (`hintUsage`),** name what call-guard calls by itself, too: `getShieldedAddresses` (the present account, at every press), `getConnectionStatus`, `getDustBalance`, `getConfiguration` (after a refusal of the node), and with `transfer()` also `makeTransfer` and `submitTransaction`. Without permission for `getShieldedAddresses` requests stop with `wallet-permission`. Not run with a real wallet that has permissions for each method.
- While an earlier request is still open there is no check: that press hears how the earlier one ended or sends the same transaction on, which takes no new DUST.

## Several steps that belong together: `steps`

Work made of several calls in order, such as settling an auction. Called one by one with `callTx` and pressed again from the start after a cut, the contract refuses the first call for ever, or, where it does not check, takes it twice. `steps` writes down which steps are done and goes on from the next one.

```ts
const r = await contract.steps(`settle:${auctionId}`, {
  reveal: (c) => c.callTx.reveal(auctionId),
  item: (c) => c.callTx.claimItem(auctionId),
  money: (c) => c.callTx.claimProceeds(auctionId),
});
if (r.ok) show(r.results.map((x) => x.result)); else show(r.advice.text);   // r.step: the step it stopped at
```

- **The name.** It names this one piece of work. Give the same name at every press of it, and another name to other work.
- **The name of each step.** Your app names every step, like `reveal` and `item`. What is done is written down by that name, not by its place. So a new version of your app may add, leave out or reorder steps that are not done yet, and the work goes on. Keep the names and the order of those that are done. A list with another name in the place of a done step is `app-bug` and nothing is called. A list that is shorter than what is done, with the same names in the same order, is all done: `ok`, and nothing is called either. With `app-bug`, `r.error.done` holds the names of what is done. A step that keeps its name and does something else cannot be noticed: give it another name. An array, or a name that is only a number, is refused.
- **One step is one call.** Call one of `c.callTx`, `c.callTxWith()` or `c.batch()` and return its answer. The function of a step that is done is not called again, so it is not known whether you gave it other values this time. When another value means other work, put the value into the name of the `steps`. What a later step needs from an earlier one it reads from the chain or the private state, not from `r.results`.
- **Two contracts: one `steps` on each.** The function of a step calls only through the `c` it is given; a call of another contract inside a step, or a deployment, payment or key replacement there, stops with `app-bug` before anything is sent (I345). Minting on the token contract and then joining on the game contract goes as below. The same button pressed again gives the stored result of the part that is done and does only the rest. When the page closed after the first contract's part was done, nothing says at the next opening that the other part is left: keep the number of what was begun in the private state or on the screen.

```ts
// recipe: two-contracts
const play = async (n) => {
  const m = await token.steps(`play ${n}: mint`, { mint: (c) => c.callTx.mint(n) }); if (!m.ok) return m;
  return game.steps(`play ${n}: join`, { join: (c) => c.callTx.join(n) });
};
```

- **Nothing goes by itself.** Opened again, `steps-left` ("1 of 3 steps are done") comes in `cg.recovered` and `onChange`, with `steps: { name, done, of }`. The same button goes on.
- **The step it stopped at.** You get that call's own sentence and `sendAgain`. While a call could still land it is not made again, also when its arguments differ at every press (a new salt). A step the wallet refused, pressed again, goes as a new transaction only after the time the first one needs to show up on the chain (30 seconds from the refusal); the proof is made meanwhile. Where there is no room to write it down, it is not made.
- **Backup.** How far it got travels in the backup, so another device goes on. A file does not know the steps done after it was made. Each piece of work counts as one item in a backup (up to 10,000 in a file).
- **When you do not need it.** If the contract shows how far the work is, reading the ledger before each call and skipping what is done works too.
- **What was checked.** Three steps, cut at nine points. Called one by one and pressed again from the start, a contract that keeps the order never got done in 9 of 9, and one that does not check took a call twice in 9 of 9. With `steps`, both contracts were done after one more press and nothing landed twice (`test/logs/steps-probe.txt`, a fake chain). On a local devnet the nine points were cut 28 times, each at least three times: all 28 were done after one more press, and the chain's own count rose by exactly three (`test/logs/move-devnet.txt`).

## When the app holds the wallet itself: releasing the coins of a transaction that was not sent

The wallet books coins and DUST when it balances a transaction. When the person then cancels, or call-guard stops the request, that transaction never goes, yet its coins stay booked. An app that uses **the wallet SDK itself** (a server, a wallet inside the app) can give them back with one line.

```ts
await startCallGuard({ ...options, releaseUnsent: async (tx) => wallet.revertTransaction(await toWallet(tx)) });
```

`toWallet` is the step your `submitTx` takes before `wallet.submitTransaction`. **Given the midnight-js transaction as it is, the wallet SDK does nothing and reports no error** (seen on a devnet). Cancel once and check that the coins are free again.

It is called only for a transaction that was certainly not sent (I120), never after a hand-over, whatever the answer was. If it throws, the request's result stays the same. Wallets behind the DApp connector, such as Lace, have no such call: leave it out. When the app dies between balancing and sending, nothing can be released either.

## Paying a shielded coin to somebody else

When a circuit pays a shielded coin to somebody else, midnight-js needs that person's **encryption public key** beside the coin public key in the arguments. Without it nothing is sent: `recipient-key-missing`. Give it with `callTxWith(options)` in place of `callTx`; everything else is guarded in the same way.

```ts
const keys = new Map([[coinPublicKey, encryptionPublicKey]]);   // the two keys the recipient gave (hex, or as the wallet shows them)
const r = await contract.callTxWith({ additionalCoinEncPublicKeyMappings: keys }).pay(to, amount);
```

- The keys are no part of "the same request". The same circuit with the same arguments is the same payment: pressed again with another key, it is not paid twice.
- Nobody can check that the key is that person's. **With a wrong key the recipient never finds the coin.** Take both keys out of one address.

## Deploying a contract

`cg.deploy({ compiledContract, privateStateId?, initialPrivateState?, kind?, args?, signingKey?, circuitIds?, additionalCoinEncPublicKeyMappings? })`. The options are those of `deployContract`; without a `signingKey` a new one is drawn. For a contract without private state leave out **both** `privateStateId` and `initialPrivateState` and give `kind`, a short name of this kind of contract (not a secret; its address and signing key are kept all the same). It never throws.

| Field of the result | Meaning |
|---|---|
| `ok: true` | the contract is on chain, and its signing key and first private data are stored on this device. There are `contractAddress` and `contract` (what `join()` gives) |
| `status`, `advice`, `sendAgain`, `error` of `ok: false` | as for a call. `sendAgain: true` holds only for `cg.deploy` on this device |
| `contractAddress` of `ok: false` | there **only when the chain showed that contract**. With `already-done` it is the address of the deployment pressed before, and this one was not sent; or this one is done and only connecting failed. Do not deploy again: `join()` it |

**After a cut.** When opened again, the `Recovery` in `cg.recovered` (or later in `onChange`) has `deployment: { contractAddress, privateStateId?, kind?, onChain }`. Use the address only when `onChain` is true; otherwise there is no such contract yet.

| `advice.code` | When | What stays on this device |
|---|---|---|
| `deployed` | the contract is on chain | its first private data and signing key; `join()` that address and use it |
| `did-not-land` | cut off before this device sent it, or its time ran out without landing | nothing |
| `checking`, `previous-call-open` | not known yet; no new deployment is sent | the encrypted deployment record |
| `wallet-refused` | the wallet refused. Pressed again, it first asks whether the earlier one landed (30 s from the refusal), and if not goes on with **the same contract** | the encrypted deployment record (until its time + 2 minutes) |
| `refused-landed`, `refused-gone` | as for a call | the data and key when it landed, otherwise nothing |
| `landed-but-changed` | it landed, but **another** key or other data is stored for that address | what was there, untouched; what the deployment was made with stays in its record |

- **Order of writing.** The address is known once the transaction is built. Before proving, the address, signing key and first private data are written to the deployment record (IndexedDB `<name>-call-guard@<network>-deploys`, encrypted like the journal); before the hand-over, the transaction ids, the time limit and the bytes to send. If they cannot be written, nothing is sent. The store (vault) gets them only after the chain shows the contract, and only where nothing is stored: the first data, then the signing key.
- **One at a time** per `privateStateId`, over all tabs. Another `privateStateId` is not blocked. For contracts without private state it is per `kind`. **If two kinds of contracts share a `privateStateId`**, an earlier deployment of the other kind stops this one, and the address in `already-done` is that other contract's. When a deployment nobody heard of has landed, the next press is stopped once (`already-done`, with the address); pressed again, it deploys one more. The press that was stopped has said it, so there is nothing more to do. When it came first as a row of `cg.recovered` or `onChange`, call the `acknowledge()` of that row once the person has seen it: the next press is not stopped then. `d.acknowledge` of a result is there only where a person decides, as with `landed-but-changed`.
- **A refused deployment pressed again is the same contract (I73).** When the first private data, arguments and code are the same, the address, signing key and first data of the earlier one go into a new transaction. The ledger creates an address once, so there is one contract however late the refused transaction lands; when both land, the losing one still costs its fee. If any of these differ (values made anew at every press included), or another `signingKey` is given, it is a new contract. So it is for a constructor that uses another value at every press or makes coins.
- **`join()`** on the address of a deployment that is still being checked asks the chain about that deployment first. This keeps midnight-js from filling in a wrong signing key.
- **Backup.** Deployments under way (address, signing key, first data) and the mark "landed, nobody was told" go into the file. One that is just being made cannot, and `backup-partial` says so. The restoring device asks the chain and ends them by the same rules.
- **A deployment that waits for a press (I470).** One that came with a backup, or whose repeated hand-over the wallet refused, goes only with a `deploy()` that is the same down to its arguments, first private data, `signingKey` and `version`. Another one gets `previous-call-open` and nothing is sent. With a value made anew at every press it cannot be known as the same: wait until the earlier one is settled (about 12 minutes).
- `cg.guard.pending()` does not list deployments; `cg.deployGuard` does (`undefined` when none was ever made). Key and data are in no result, error, sentence or diagnosis.

## Replacing the maintenance signing key

`cg.replaceAuthority({ contractAddress, compiledContract, signingKey? })` replaces the maintenance signing key of a contract (the key that changes its circuits' verifier keys or hands the authority on) by a new one. Without a `signingKey` a new one is drawn. It never throws, except for wrong options.

**Why it exists.** `contractMaintenanceTx.replaceAuthority` of midnight-js 6.0.0 stores the new key only **after it has seen** the replacement on chain. A tab closed in between leaves a contract that takes a key nobody has, and there is no way back.

- **Order of writing.** The new key is stored (encrypted, as a private state of this contract) before the transaction is handed over; if it cannot be stored, nothing is sent. The old key stays as it is until the chain shows the new one.
- **After a cut.** When opened again it is finished from the chain. The `Recovery` in `cg.recovered` (or later in `onChange`) has `authority: { contractAddress }`. While it is not known, `cg.recover()` lists it as `authority-checking`.
- **Pressed again, it is still once.** The chain takes a replacement only for the count it was signed for, and while one is open the **same new key** is sent again. Whichever transaction lands, its key is on this device. It is the same when the app makes a new `signingKey` at every press: if the earlier replacement landed and nobody has heard of it, that press sends nothing and answers `ok: false`, `status: 'already-done'`, `authority-replaced`. The key given this time was not used; to replace by that one, press once more.
- **After "was not replaced".** When its time is over and the chain does not have it, `authority-not-replaced` is said once. The new key is not removed: if whoever pays gave the transaction more time, it can still land. Then the next opening or press says `authority-replaced` and that key is used. The new key is removed once the maintenance count of the contract is seen to have gone on (I531).
- **Backup.** A new key on its way is in the file too, and the restoring device finishes it.
- **A key you already have.** A key kept elsewhere is stored on this device and in its backups when you give it to `join({ contractAddress, privateStateId, compiledContract, signingKey })` (`joinAsNew()` too, I480); `replaceAuthority()` then signs with it. Where another key is stored, the given key takes its place only when the chain shows that the contract takes the given one. Otherwise (also when it takes neither, or there is no `queryContractState` to ask) the stored key stays, the join goes on, and a `CALL_GUARD_KEY_NOT_STORED` warning says so (I530). So an app that gives the first key every time keeps the one that came after. A key that is written over is kept beside, one of them. With another key stored, the chain is asked which one is right, so without an answer `join()` ends with a connection problem.
- **The contract changed meanwhile.** If something that raises its maintenance count (a changed verifier key) happened while this was made, nothing is sent and the answer is `not-sent`. Press again.
- **What it does not do.** Ledger 9 contracts only, and only contracts maintained by one signing key. Where several keys maintain it, or several signatures are needed, it stops before the wallet is asked with `authority-shared` (`sendAgain: false`): midnight-js signs with one key, and the replacement would throw the other maintainers out. `deployed.contractMaintenanceTx.replaceAuthority` called directly is not protected. Changing verifier keys (`insertVerifierKey`, `removeVerifierKey`) has no secret to lose and is not wrapped; it does stand in the line for the wallet's window. If the wallet does not answer before the hand-over, that press waits; the row that arrives after a minute has a `cancel()`.

## `once()`: once, on any device

**Know this first**

- **A name can be used once, ever.** With one secret `"claim"` works one time and never again. For something that may be repeated, put the turn into the name (`"claim 2026-12"`).
- **The ledger grows by 32 bytes with every request and never shrinks.** Taking an id out of `onceUsed` lets that request be done again.
- **The secret is 32 random bytes, the same on all devices of that person.** In the private state it travels with the backup file. Do not use a field that a circuit changes: another value is another request.
- Not in a circuit with `kernel.checkpoint()`: what is before it stays when the rest fails.

It is optional. Put it on the first line of a circuit that must not happen twice.

```compact
import "node_modules/@proof-kit/call-guard/compact/once";   // the path from your .compact file, without .compact
export { onceUsed };
witness mySecret(): Bytes<32>;
export circuit claim(): [] {
  once(mySecret(), pad(32, "claim"));   // first line of the circuit
  // ...
}
```

```ts
import { ledger } from './managed/my-contract/contract/index.js';
import { newOnceSecret } from '@proof-kit/call-guard/start';
await cg.joinAsNew(spec, { ...first, onceSecret: newOnceSecret() });   // the secret is made once, on joining for the first time
await cg.join({ ...spec, once: { ledger, circuits: { claim: ({ privateState }) => ({ secret: privateState.onceSecret, name: 'claim' }) } } });
```

A name is text (up to 32 bytes of UTF-8, as `pad(32, …)` in Compact) or 32 bytes. The function in `circuits` gets `{ args, privateState }` and returns the **same** secret and name as the circuit uses; when they differ nothing is sent (`app-bug`). If a person typed the name, give `.normalize('NFC')` of it both to the circuit and here: the ledger keeps bytes, so another form is another name. `cg.deploy` takes the same `once`. `onceId(address, { secret, name })` computes the id that is left on the ledger.

| When | What happens |
|---|---|
| Before proving | the ledger is read; when it is done already, nothing is built or sent |
| This device did it and nobody heard the result | `already-done` with `saved`, as before (I50) |
| This device has no record of it | `status: 'already-done'`, `advice.code: 'done-elsewhere'`, `sendAgain: false`. Also when it was done here, told, and pressed again |
| Two devices press at once | the contract takes one; the other device looks at the ledger again for up to 30 s and says `done-elsewhere` |
| The ledger cannot be read | it is not called done and holds nothing back: the request goes, and the contract refuses a second one |
| The secret is not 32 bytes | not sent, `app-bug`; the secret is not in the error |

`done-elsewhere` changes nothing in this device's private data. Data that changed on the other device has to come over with a backup file made there.

## Paying out of the wallet, once: `transfer`

`cg.transfer({ paymentId, outputs })` calls the wallet's `makeTransfer` and `submitTransaction` for the app. `submitTransaction` answers nothing, so an app that starts again from `makeTransfer` when no answer came makes a second transaction, and the money can go out twice. `transfer` writes the transaction down first and, however often it is pressed, sends **the same one**.

```ts
const cg = await startCallGuard({ ...options, wallet: connectedApi });
const r = await cg.transfer({ paymentId: order.id, outputs: [{ kind: 'unshielded', type, value: 5_000_000n, recipient }] });
if (r.ok || r.status === 'already-done') markPaid(order.id, r.txId); else show(r.advice.text);
```

`wallet` is the connected API the connector gave (`await window.midnight[<the wallet's name>].connect(networkId)`). `paymentId` is the app's own name for this payment (an order number): the same at every press of one payment, another one for another payment. Paying one person the same amount twice can be right, so without that name the two cannot be told apart.

| Cut off | Opened or pressed again |
|---|---|
| Before the wallet gave a transaction (refused in its window too) | Nothing was sent. `not-sent`; the next press has the wallet make a new one |
| After that, before it was handed over | The row says `not-sent` (this device did not send it; another one that took over the backup may have). The transaction that was written down goes at the next press. The wallet's window does not open again |
| Handed over and no answer, the wallet locked, refused by the node | On chain: `already-done` with its `txId`. If not: `checking`, `wallet-refused` or `node-refused` with `sendAgain: true`, and the same transaction is sent on |
| Not on chain when its time to live and two minutes are over | `did-not-land`. The next press makes a new one |
| The same `paymentId` with another recipient, token or amount | Not sent. `app-bug` |

- **Nothing goes by itself.** A payment that was cut off goes at the next press only: the person may have closed the page to stop it. Opened again, `cg.recovered` and `onChange` have a `Recovery` with `payment: { paymentId, txId? }`.
- **This wallet always pays the fee.** `payFees: false` is not taken: it throws before the wallet is asked, and nothing was sent (I564).
- **Paid stays paid.** The same `paymentId` pressed months later is `already-done`.
- **Backups.** Who got how much, and for what, is kept encrypted beside the private data and is in the backup file. A file made while a payment was on its way lets the other device send the same transaction on. One payment counts as one piece of data in a backup (up to ten thousand in one file).
- **When the node refuses it,** no new transaction is made at once, unlike for a call (I110). The same one is sent again, and a new one is made only when its time to live is over (an hour in Lace 2.5.3): waiting is better than paying twice.
- **What it cannot know.** Another device without the backup, another wallet account and a device whose storage was cleared do not know the earlier payment. With a backup, what happened after the file was made is not known either: two devices that restored one file and each press after that transaction's time is over make two. A device that learns of the other one's transaction from a backup sends nothing until that one can no longer land (about an hour for a payment of the wallet), and says when to press again. For large sums keep `paymentId` and `txId` on a server too.
- **Coins the wallet holds.** When the tab closes right after the wallet gave the transaction, that transaction is lost. The wallet may hold its coins until its time to live is over, and the connector has no way to let them go.
- **What was checked.** On a local devnet, ten kinds of cut, three times each: 30 payments, judged by the recipient's balance. In all 30 one transaction landed and the amount was right. One more press after the cut was enough; only where the person kept pressing every few seconds while nothing answered was it 6 or 7 (`test/logs/transfer-devnet.txt`). The wallet was the official testkit's adapter with a `makeTransfer` that takes the steps of Lace 2.5.3. The real Lace extension has not been tried yet.

## Adding it to screens you already have

### One session in a page

`startCallGuard` asks the wallet for its account when it starts, so call it once the wallet is connected. When there is no wallet yet as the page opens, connect at a "Connect wallet" button and call it then; news of requests that were cut off last time comes at that moment too. Keep the backup button apart from this one: the window for a folder opens right after a press only.

```ts
// recipe: one-session
let started;                                       // outside of the components: one for the page
function sessionFor(wallet) {
  if (started) return started;
  const mine = started = startCallGuard({ ...optionsFor(wallet), wallet });
  mine.catch(() => { if (started === mine) started = undefined; });   // it could not start (a locked wallet...): the next press starts again
  return mine;
}
async function leave() {                           // only when the wallet is disconnected or the account changes
  const was = started; started = undefined;
  await (await was?.catch(() => undefined))?.stop();
}
```

- **React:** call `sessionFor(wallet)` in an effect and do not stop it in the clean-up. StrictMode runs effects twice; the session is still one. Let `onChange`, `onBackup` and `onBackupNeeded` write into a store outside of the components, and let the screen read that. What is written only into a component that is gone loses the news of a request.
- **Where the send button also starts the session:** when `cg.recovered` is not empty after the start, show that news, read again from the chain what the page shows, and **end this press without sending.** The person reads the news and presses again. With a row that is still being checked (`advice.kind: 'auto'`) keep the button off until `onChange` turns it on. Going on and sending would not send the same request twice unnoticed (it is stopped once), but another request would go with the news unread.
- **Two sessions of one name** are like two tabs. Nothing is sent twice, but the news comes twice.
- **When the account or the network changes**, `await leave()` and call `sessionFor` with the new wallet. A press before that is not sent and says `other-account` (`other-network` for the network). When your app does this, the page need not be reloaded.
- Several contracts still need one session: call `join` for each contract.

### When another one pays the fee for each request

`join` takes no wallet of its own. A session belongs to one account, **the owner of the private data**, and the fee is put in by `providers.walletProvider.balanceTx(tx)`. With several payers, choose inside your own `balanceTx`. Give only `{ getShieldedAddresses: () => wallet.getShieldedAddresses() }` as the option `wallet` then: no request is stopped because this wallet has no DUST. `getCoinPublicKey()` must always give the same account. When your app opens a dialog inside `balanceTx`, that time counts as waiting for the wallet: after a minute "Nothing has been sent yet" comes, and other requests wait for their turn. Ask long questions before the press.

**When the price needs the proven transaction, so that you cannot ask before,** you may ask inside `balanceTx`. Then this holds: that transaction has not gone yet, and after a minute "Nothing has been sent yet" shows with its `cancel`. Other requests wait for their turn, 2 minutes at most. The answer has to come within the time to live (with 600: 10 minutes from when building began). Later than that nothing is sent, it ends as `not-sent`, and the next press proves anew. When the person says no, throw a `NotSentError`. If your `balanceTx` never sends, do wrap it in `onlyBalances(…)`: without it the request cannot be cancelled while you ask.

**Which request is being paid.** On a screen that sends one at a time (the button of START) a variable set before the press is enough: `balanceTx` is called only for the request pressed now. When several go together, read the contract and the circuit out of the transaction. The arguments are not in it, so it does not tell two requests of one circuit apart.

```ts
// recipe: which-request
import { Transaction } from '@midnightntwrk/ledger-v9';
function callsIn(tx) {                             // the tx that balanceTx was given
  return [...tx.deserialize({ v9: Transaction }).intents.values()].flatMap((i) => i.actions)
    .filter((a) => a.entryPoint !== undefined)     // a deployment has no circuit
    .map((a) => ({ contractAddress: a.address, circuit: typeof a.entryPoint === 'string' ? a.entryPoint : new TextDecoder().decode(a.entryPoint) }));
}
```

**The server that pays may also send the transaction.** Its ids are written down before the server is asked, so when the answer is lost or the page dies, the chain says what happened and the result is saved (I460). For an app that does not give the whole wallet connection as `wallet`, this means: once the payer was asked, the request cannot be stopped any more, and one without an answer is checked until the chain shows it or its validity + 2 minutes are over. When your server surely did not send it, `throw new NotSentError('why')` (`import { NotSentError } from '@proof-kit/call-guard/start'`): then the person can press again at once. When your `balanceTx` only pays and never sends, wrap it: `balanceTx: onlyBalances(async (tx, ttl) => …)` (from `@proof-kit/call-guard/start`). Then a request that was cut while it was being paid for is not waited for. When it is neither wrapped nor the wallet's, the console says so once at the start (`CALL_GUARD_MAY_SEND`); when your server really sends, leave it as it is. Such a server should not change the TTL, and should never answer "rejected" for something it sent ([LIMITS](LIMITS.en.md) 33). **Never give the whole wallet connection as `wallet` when a server sends:** a `wallet` with `balanceUnsealedTransaction` is taken for the payer (that function is the mark; nothing else is looked at), and a lost answer reads "nothing was sent".

### What the app does after a request

For an app that has to look up or note something from a transaction that succeeded (the Merkle index of a coin it received, a "my history" list). A success comes in four places: `r.result` of the press, `r.earlier` of the request before, the rows of `onChange`, and the rows of `cg.recovered` after opening again. All four have `txId`. **On a row it says that the transaction is on the chain, not that its data was saved here:** rows with `landed-but-changed` and `double-landing` have it too. A row whose data was saved has `outcome` `'stored'`. Bring them together in one function.

```ts
// recipe: after-success
const seen = new Set();
async function after(r) {                          // call it with r.result, r.earlier, and every row of recovered and onChange
  if (!r?.txId || seen.has(r.txId)) return;
  seen.add(r.txId);
  try { await lookUp(r.txId); } catch (e) { seen.delete(r.txId); throw e; }
}
```

- `lookUp` is app code. `providers.publicDataProvider.watchForTxData(txId)` finds the transaction. Write it so that a second call gives the same. To note what it found in the private state, use `cg.vault.update(contractAddress, privateStateId, fn)` and call `await cg.recover()` right after it (without that it is in no backup until the next request), while no request of that contract is being checked: with one open, that request ends as `landed-but-changed`.
- A row comes again at every start until "OK" (`acknowledge()`). **Once the app heard a success, do not count on hearing it again.** Closed at that very moment it can come once more (within 0.3 s in our tests); closed later it does not. For work that must be done, make the call as [`steps`](#several-steps-that-belong-together-steps) with one step: called again with the same name it sends nothing and gives `txId` and the result once more in `r.results[0]`.
- A row has `circuitId` and `contractAddress` too: they tell which button it belongs to.

### What is on this device

After `restoreBackup`, call `join` again. If your app keeps a list of its own of the contracts a person is in, a new device does not have that list. Look in the store.

```ts
// recipe: what-is-here
const mine = [];
for (const { contractAddress, privateStateId } of (await cg.vault.list()).entries) {
  if (privateStateId.startsWith('(')) continue;    // call-guard's own records
  const state = await cg.vault.forContract(contractAddress).get(privateStateId);
  if (state !== null) mine.push({ contractAddress, privateStateId, state }); // of a removed one the name stays, and the value is null
}
```

### Erasing private data for good

`remove()` alone leaves the last value once on this device (to bring it back after a mistake). When nobody may see it again, write another value over it and then remove it. Do it while no request of that contract is being checked.

```ts
// recipe: erase
async function erase(contractAddress, privateStateId) {
  await cg.forgetPutAside({ contractAddress, privateStateId });  // values put aside when the person chose one of two sides, or pressed "OK"
  const states = cg.vault.forContract(contractAddress);
  await states.get(privateStateId);  // it can be written over only after it was read. Goes on to the end also when it is removed already (null)
  await states.set(privateStateId, { erased: true });  // this is now the value that is kept for bringing back
  await states.remove(privateStateId);
  return cg.setUpBackup({ showCode, ask, saveFile });  // writes the backup anew, so that it is not in there either
}
```

**It is erased only once `ok` has come.** When the page closed before that, or `ok: false` came, the old value is still in the backup and does not leave it by itself. Call the same again, as often as you like. Before you begin, note "erasing" in your app, and take the note away when `ok` comes; if it is there at the next start, call it again. Call it only for data this device had.

`cg.forgetPutAside()` drops the side that was not chosen when the data of two devices had parted, and what a request made that was closed with `acknowledge()`. Up to four such values for each private state stay on this device, to be tried when the contract refuses a request. The data that is stored now is not touched. It cannot be taken back (I752).

**What this does not erase:** backup files downloaded before, what other devices hold, the record of a request that is not finished. When the browser and the disk write over the place it was in is not up to an app. To delete the whole backup in your app's store call `cg.forgetBackup()`.

**There is no function that erases while no wallet is connected.** A session opens for the account of a wallet only. All that can be done is to erase what is on this device **for every account at once**: point the person to "clear site data" of the browser, or, with the other tabs of this site closed and before `startCallGuard` is called, find the IndexedDB databases whose names begin with `<name>-call-guard` (also those with `level-js-` or `call-guard-vault-secret:` in front) with `indexedDB.databases()` and remove them with `deleteDatabase()`. Private data and signing keys that are in no backup, and the records of unfinished requests, are gone as well and cannot be brought back. A backup in your app's store stays: connect the wallet and call `cg.forgetBackup()`, or delete it on the server.

### Calling a contract that has witnesses without a private state

You may leave `privateStateId` out of `join`, **only when the circuits you call do not read the private state** (a mint that uses no witness, for example). The backup still has to be ready first, because the record of what was sent is on this device. When a witness gives back a state, nothing is sent and it stops with `app-bug`. If other circuits of that contract use the private state, `join` once more with a `privateStateId` for those. This combination has not been run with a real contract yet.

### An app with a passphrase screen

**The start path has no place for a passphrase.** It keeps the secret that opens the stored data in this device's IndexedDB, in plaintext. When you replace a passphrase screen by the start path, whoever can read this browser profile can open data that needed the passphrase before. If that matters more to your app, do not change to the start path. If you change, tell people.

To keep the passphrase screen and guard cut-off requests only, use the pieces. `callTx` and `reconcile` are as in [REFERENCE](REFERENCE.en.md#node).

```ts
// recipe: passphrase
import { createCallGuard, IndexedDbJournalStore } from '@proof-kit/call-guard/browser';
import { createVault } from '@proof-kit/call-guard/vault';
import { idbCopies } from '@proof-kit/call-guard/start';
async function unlock(passphrase) {                // from the passphrase screen. accountId: what getCoinPublicKey() gave
  const vault = await createVault({ name: 'my-dapp', accountId, password: () => passphrase, networkId, indexerUri, signingKeys: 'include', copies: idbCopies('my-dapp-copies', passphrase) });
  const journal = new IndexedDbJournalStore('my-dapp-journal', passphrase);
  return { vault, guard: createCallGuard({ ...providers, privateStateProvider: vault }, { journal, indexerUri, scope: vault.scope }) };
}
```

- A wrong passphrase throws, and what is stored stays as it is. When the passphrase is forgotten, nobody can open what is on this device.
- **The passphrase cannot be changed later.** The store, the journal and the second copies are all locked with it, and `vault.changePassword()` changes the store only. So it refuses, and nothing changes (I560). An app that needs a "change passphrase" screen gives a long random value of its own here and locks only that value with the passphrase of the person. Locking and keeping that value is up to the app.
- **It does not open the store your app used before.** Even with the same passphrase it makes a new store, and it neither looks for old data nor says that there is some. Given as it is to people who have data in `levelPrivateStateProvider`, it treats them as new ([an app that has users already](#an-app-that-has-users-already)).
- **You do without what only the start path has:** backup first, the recovery code, one sentence per result, `deploy`, `transfer`, `steps`. Backups are for your app to make with `@proof-kit/call-guard/portable`.

## An app that has users already

**0.2.0 does not bring over the data an app kept before.** That is the private data and signing keys in midnight-js's `levelPrivateStateProvider`, and the journal of `createCallGuard`. If your app has users already, the start path of this version is not for it yet.

- **On such a device that contract is not joined (I388).** The app starts. Where the old store holds data of this contract and this version holds none, `join()` and `joinAsNew()` stop with `unreadable`. Nothing is written or sent for this contract, and no value in the old store is decrypted. A contract without private state is no longer stopped once this version has joined it (I491). What needs no join (`deploy`, `transfer`, a backup, a restore) works as usual. After a restore this version holds data of the contract, so it is joined. `replaceAuthority()` stops with the same sentence when only the old store has the key (I492). The person reads: "This device holds data that an older version of this app used with this contract. The version you have now cannot bring it over, so it did not connect to the contract. …" The `error` (`OldStoreError`) names the store. Leave the app on what it uses now.
- **What is looked at.** The name midnight-js uses by itself, `midnight-level-db`, always. If your app chose a name (`midnightDbName`, the name of the journal given to `createCallGuard`), put it in `oldStores`. Without that a store is still recognised when it can be read and names this contract, also when its name ends in `-call-guard` (I490). **One that does not open, or only a journal with a `scope`, is not, and the person reads that this device holds no data (`state-missing`).** On Node these are names of folders or paths. A bare name is looked for in `dir`, one level below it, and where the program was started.
- **Another app at the same address stops nobody.** You can develop several apps on `localhost`. midnight-js writes the contract address into the names of its rows, so it can be told whose they are. Whoever only looked at the app joins as usual. A store that is locked, does not answer within 5 seconds, or has rows nobody can read a meaning from cannot be judged, so the join stops, and the sentence says that it could not be checked. If that store is not this app's, put its name in `startAsNewBeside`. In Node, a disk that just could not be read (`EIO`, `EMFILE` and the like) is `join-failed`: there is nothing to name, call `join()` again (I702).
- **Only when that data may certainly stay unused**, put its name in `startAsNewBeside`. The app then joins as if that store were not there, and leaves it as it is. Whoever has that data **cannot use the old private state, or the signing key that manages a contract, in this version.** Requests the older version had under way are not known either, so pressing the same thing again can do it twice. Only the names you list are passed over; there is no value for "all".

```ts
await startCallGuard({ /* … */ oldStores: ['my-dapp-states'], startAsNewBeside: ['midnight-level-db'] }); // a join stops if the first holds data of the contract; the second is not looked at
```

- **A secret in `localStorage`, with a private state only in memory** (the app makes the private state anew from that secret whenever the page opens): this is not the store above. Nothing recognises it and nothing stops; `join()` says `state-missing`. If the private state can be made whole from that secret, let the app do so once: after `state-missing`, and once the person said that they have no backup of this version, call `joinAsNew(spec, <the state made from the secret>)`, not the button "I am new" with a fresh secret. Leave the secret where it is until a backup is made. What this does not bring: a signing key (whoever deployed the contract gives it with `signingKey`, if they have it), and requests the older version had under way (pressed again, they can go twice). If the state holds anything that is not made from the secret, this version is not for the app yet. Not tried with a real app.
- **When several contracts or wallet accounts share that one secret in `localStorage`:** do the above once for each contract and once for each wallet account. `join()` says `state-missing` each time. Make the state from the same secret and call `joinAsNew`. When another wallet account has saved data on this device, the sentence says so (the code is `state-missing` all the same). Do not make a fresh secret: to the contract that is another person. Backups and recovery codes are separate for each account, too. Leave the secret in `localStorage` until each account that uses it has a backup. To use it in later contracts, also put it in the place of [`shared-secret`](#not-losing-the-secrets-your-app-makes). That place is separate for each wallet account as well. For one set of data whichever wallet is connected, choose `wallet-only-pays` of the same section before you have users.
- **Otherwise do not move data with `joinAsNew(spec, <the old value>)`.** The signing key does not come along: the official SDK draws a new one, and whoever deployed the contract can no longer manage it.

## Not losing the secrets your app makes

What call-guard keeps is the **private state**. A secret the app makes (the amount of a bid, the key of a room, an identity) that lives in `localStorage` or in a variable of the page is in no backup, and is gone when the tab closes. So put it into a private state: it is then stored encrypted, and is in the backup, before the wallet gets anything. **`localStorage` is written to disk late, too:** when the browser crashes or is killed, what was put there in the last minute can be gone (Chromium 158, measured: up to 45 s later), although the request that belongs to it landed. The person's own copy of something they sent (a message, a note) belongs in the private state as well: give it with the request ([`patchState`](#what-your-app-can-say-besides)). **And let the screen read it from there:** `(await cg.vault.forContract(contractAddress).get(privateStateId))?.sent`, say. Read it again at the start, when a call came back, when `onChange` is called and after a restore. It cannot be read before the wallet is connected, so say then that connecting shows it. If the text is in the private state but the screen reads only a copy in `localStorage`, then after a killed browser it is on the device and nobody sees it. A test (`node test/recipes.unit.ts`) takes the code below out of this page and runs it as it stands.

**A secret that goes in as an argument of a deployment or a circuit.** Put it into the private state **before** the request. If it is saved after the call returns and the tab closes in between, the contract has the commitment and nobody has the secret.

```ts
// recipe: secret-argument
const bid = { amount: 700n, salt: crypto.getRandomValues(new Uint8Array(32)) };
const r = await cg.deploy({ compiledContract, privateStateId: 'bid', initialPrivateState: bid, args: [await commit(bid)] });
if (r.ok) opened = await cg.vault.open(r.contractAddress, 'bid'); // here also after a closed tab, or a restore on another device
```

For an argument of a circuit give it with `patchState`. It is stored once the request before it has ended and before anything is proved. Do not keep one secret only: keep **each one under its own commitment**. When a person refuses in the wallet, or the tab closes, and then presses with another value, the secret from before must stay: a request that was refused can still get onto the chain later, and then the contract holds the commitment from before.

```ts
// recipe: secret-in-a-call
const next = { amount: 900n, salt: crypto.getRandomValues(new Uint8Array(32)) }, sealed = await commit(next);
const q = await contract.callTxWith({ patchState: (s) => ({ ...s, bids: { ...s.bids, [String(sealed)]: next } }) }).vote(sealed);
```

To open it, look it up by the commitment that is in the ledger of the contract: `(await cg.vault.open(contractAddress, 'bid')).bids[String(theOneInTheLedger)]`. Remove them once all is opened. The witness function is your app's code: if it reads one field for one secret, let it choose by the commitment in the ledger (`context.ledger`).

**A contract without witnesses, and a secret for each person.** Give a `privateStateId` all the same and keep the secret in there. A circuit without witnesses hands the private state back as it was, so a call does not change it (checked with the real midnight-js).

```ts
// recipe: no-witness
const j = await cg.joinAsNew({ contractAddress, privateStateId: 'me', compiledContract }, { secret: newSecret() }); // only from the "I am new here" button
const me = await cg.vault.open(contractAddress, 'me');
if (j.ok) await j.contract.callTx.vote(await commit(me)); // what is made from the secret is the argument
```

**One secret for many contracts** (an identity, a leaderboard, the key of sealed messages). Keep it under one address that the app chose. It need not be the address of a contract, only 64 hex digits. **Call `await cg.recover()` after storing it.** This version does not notice by itself what the app stores. Without that call the secret is in no backup until the next request, join or restore, and nothing says so ([a secret the app stores itself](#when-the-app-changes-stored-data-itself)).

```ts
// recipe: shared-secret
const HOME = 'ab'.repeat(32);                                    // where this app always keeps it. Never change it
const mine = async () => (await cg.vault.forContract(HOME).get('identity'))?.secret; // undefined: none here
const iAmNew = async () => { await cg.vault.create(HOME, 'identity', { secret: newSecret() }); await cg.recover(); }; // only from the "I am new" button. Throws, and writes nothing, when there is one. recover() is what has the backup written again soon
```

**When the secret always comes out the same from something the person enters** (a credential file, a phrase, a password). Calling `joinAsNew` at `state-missing` without asking makes no new secret. The rest of the private state is new, so ask first when it holds anything else. **Each thing entered needs a `privateStateId` of its own.** With one id for all, the second person joins the data of the first, and requests go out with the first one's secret. call-guard does not know what was entered, so it cannot notice (I566).

```ts
// recipe: typed-account
const enter = async (typed) => {
  const text = typed.normalize('NFC');                           // one form of the letters: another keyboard gives other bytes for the same ones
  const state = stateFrom(text);                                 // the same password always makes the same secret
  const spec = { contractAddress, privateStateId: `account-${publicKeyOf(state)}`, compiledContract };
  const j = await cg.join(spec);
  return j.ok || j.advice.code !== 'state-missing' ? j : cg.joinAsNew(spec, state);
};
```

`stateFrom` and `publicKeyOf` (the key made from that secret that the contract knows in public) are functions of your app. The id is written to the disk as it is: never put the password or a hash of it there. With one wallet account there is one backup file and one code, so whoever knows the code can read the data of every id.

**A new contract for each room or game.** Do not call `joinAsNew` by yourself because the room is new: somebody who comes to the same room with a second device would start with a new secret and not be told. Call `join` first, and show two buttons for `state-missing`: "I am new in this room" and "I was in it on another device" (`askNewOrBefore`).

```ts
// recipe: rooms
const enter = async (room) => {
  const spec = { contractAddress: room, privateStateId: 'player', compiledContract }, j = await cg.join(spec);
  if (j.ok || j.advice.code !== 'state-missing') return j;
  return (await askNewOrBefore()) === 'new' ? cg.joinAsNew(spec, { secret: newSecret() })
    : (await cg.restoreBackup(null, await askCode())).ok ? cg.join(spec) : j;   // an app with backupStore; else the file in place of null
};
```

**The contract was deployed anew and has another address.** The person's secret is under the old address. Only when nothing is stored for the new address yet, give that value as the first one; the old one stays as it is. The signing key belongs to the old contract and is not moved. Someone who already used the new address on another device should restore that backup first.

```ts
// recipe: redeployed
const next = { contractAddress: NEW, privateStateId: 'voter', compiledContract }, had = await cg.vault.forContract(OLD).get('voter'), j = await cg.join(next);
const moved = j.ok || j.advice.code !== 'state-missing' || had === null ? j : await cg.joinAsNew(next, had);
```

The ledger of the new contract is empty, so what has to agree with the ledger (a mark like "has voted") must be given as its first value by the app.

**An app that works without a wallet.** The account is the key that `walletProvider.getCoinPublicKey()` gives. An app without a wallet often makes that key itself and keeps it in `localStorage`. A new device then makes another key and is another account, so **the backup cannot be restored there, even with the right recovery code** (`backup-other-account`). The key is not in the backup. There is deliberately no way to confirm and restore under the new key. For a contract whose circuits use `ownPublicKey()` the new key is another person, so having the data back would not be enough to go on. It would also let data be put into somebody else's wallet account. So the app has to keep the key safe itself. Before the first request, show it to the person to write down together with the recovery code (or use something that gives the same key on another device, such as a sign-in). On a new device ask for it **before** the session starts. If the key is lost, the start path cannot bring the data back.

```ts
// recipe: no-wallet
let key = localStorage.getItem('my-dapp-account');
if (key === null) { key = await askNewOrBefore() === 'new' ? newAccountKey() : await askAccountKey(); localStorage.setItem('my-dapp-account', key); } // whoever used the app before enters the key they wrote down
await showAccountKey(key);                                   // to be written down with the recovery code
opened = await startCallGuard(optionsFor(key));              // then restoreBackup()
```

**An app that knows a person by a secret of its own, not by the wallet.** The contract knows people only by a secret the app made, and the wallet just pays the fee (so before, any wallet could go on). Attached as START says, the data belongs to the **wallet account**. When the same person comes to the same device with another wallet, `join` says that the data was saved under another wallet account, and the backup is not restored either. If the first account is gone for good, the start path cannot bring the data back. If you do not want that, give an account key of the app's own, **before you have users**. Make `key` and show it as in `no-wallet` above, and use the wallet only to pay. The data is then the same whichever wallet is connected.

```ts
// recipe: wallet-only-pays
const walletProvider = { getCoinPublicKey: () => key, getEncryptionPublicKey: () => payer.getEncryptionPublicKey(), balanceTx: onlyBalances((tx, ttl) => payer.balanceTx(tx, ttl)) };
const asks = { getConnectionStatus: () => wallet.getConnectionStatus(), getDustBalance: () => wallet.getDustBalance(), getConfiguration: () => wallet.getConfiguration() };
opened = await startCallGuard(optionsFor({ walletProvider, wallet: asks }));   // payer: the walletProvider your app makes from the wallet
```

- **Not for a contract whose circuits use `ownPublicKey()` or give coins to the caller.** The key is not the wallet's, so the caller is another person there, and the wallet cannot spend coins that come to that key.
- Do not put `getShieldedAddresses` into `wallet`. The accounts then differ, and every request stops with `other-account`. `transfer()` does not work in such a session.
- A new device needs **both** the recovery code and this key. Several people who share one browser see the same data, whatever their wallets are.
- Data that users already have under their wallet account is not moved to this key.

## What your app can say besides

Some things only your app knows. Add what applies; an app that adds nothing works as before.

### A name for the request: `requestId`

```ts
await room.callTxWith({ requestId: `deposit:${roomId}` }).deposit(randomNonce());
```

- With a random number or the time among the arguments, every press looks like another request. With a name, **the same circuit and the same name are the same request**, whatever the arguments are.
- While the first one can still land, nothing new is sent. When it landed and nobody was told, the next press is stopped once (`already-done`). Where one the wallet refused is sent on, it goes with **the arguments of the first press**.
- **Pressed again with another value, the new value does not go, and the answer says so** (`steps` says it whenever some steps were done before: those are not called again, so whether their value changed is not known, I676)**.** Press 500, refuse it in the wallet, press again with 50: 500 lands (so that nothing is sent twice). `r.earlier.advice.text` then reads "What got onto the chain is the request you pressed before, with the values it had then. …". The code of START shows it as it is. An answer that stopped without sending (`already-done`, `previous-call-open` and so on) has the same added to its `advice.text`. In code: `r.earlier?.firstInput`. There is one landing then, also with `ok: true`; read the value to show from the chain or the private state. It is said too when only a random number was made anew: which argument a person typed we do not know.
- **What is compared.** The same wallet account, contract, `privateStateId` and circuit, with the same arguments, is the same request. With a `requestId`, the name is looked at in place of the arguments. **What a witness gives is not compared, with or without a `requestId`:** not a value from a variable or a field of the page, and not one read from the private state. Only a press after the wallet refused looks at the stored private state as well: when that changed meanwhile, or when `patchState` puts in another value and there is no `requestId`, the earlier one is not sent on and a new transaction goes.
- **So when only a value that comes through a witness was changed, the earlier value can go.** Take a leaderboard where the score is an argument and the name comes through a witness. Press with "A", refuse in the wallet, press again with "B": "A" goes onto the board. The result is `ok: true`, and **nothing says that the name is the earlier one** (tried on a fake chain). If the first one landed and nobody heard its result, "B" is stopped once (`already-done`).
- **What to put into `requestId`:** every value that makes it another request. That is what the person chose among the arguments, and what comes through a witness: `deposit:${roomId}:${amount}`, `score:${score}:${name}`. With a name the arguments are not looked at, so do not leave their values out. Leave out what is made anew at every press, such as a random number or the time. For a long text put in its hash.
- Once its result was told, the same name is a new request. Once for ever is [`once()`](#once-once-on-any-device).
- The same in `batch(calls, { requestId })` and inside `steps`. 1 to 200 characters; it is never written down as it is, only a fingerprint.

### A value for the request: `patchState`

```ts
await room.callTxWith({ patchState: (s) => ({ ...s, amount }) }).deposit(id);
```

- For a circuit that reads an amount or a new secret from the private state. An app that stores it first and calls then loses the way to save an earlier request that is still open (`landed-but-changed`).
- It gets a copy of what is stored now and gives back the whole new state. It runs after the earlier requests are settled; while one is open it does not run (`previous-call-open`).
- What is needed again later (the amount and the salt that open a commitment) must not be written over: keep [one under each commitment](#not-losing-the-secrets-your-app-makes). When a request that was refused lands late, the value from before has to be there.
- **What it put in stays when the request is not sent.** Only a press that is stopped because another device goes on (`changed-elsewhere`), or because the backup is not ready, writes nothing (I770). Run twice, it must give the same: make a new secret outside of the function. Otherwise it is `app-bug` and nothing is sent.
- The value is in the backup before the request goes. Together with `requestId`, a request that is sent on goes with the value of the first press, and the answer says so ([above](#a-name-for-the-request-requestid)).

### Contracts of more than one kind: `providers`

```ts
const zk = new FetchZkConfigProvider(new URL('/escrow', location.href).href, { fetchFunc: fetch.bind(globalThis) });
await cg.join({ ...escrow, providers: { zkConfigProvider: zk, proofProvider: httpClientProofProvider(PROOF_URL, zk) } });
```

- Without `fetchFunc`, midnight-js 6.0.0 cannot get the circuit keys in a browser: `Illegal invocation` (both were run in Chromium 158).
- Each kind of contract has circuit keys of its own. Give them here instead of opening a second session: then there is **one backup and one recovery code**.
- `join`, `joinAsNew`, `deploy` and `replaceAuthority` take it, and only these two: the wallet and the store are the session's. A proof provider is bound to the keys it was made with, so give both.

**When a contract calls another contract.** Give `contractModuleProvider` of midnight-js along with the other `providers`. What is saved is the private state of the contract your app calls. Without it the call stops with `app-config` and nothing is sent. **Tried:** two contracts made with compactc 0.37.0, real building of the transactions, a stand-in chain, prover and wallet. One call, two in a row, two in one batch, and a connection lost after landing: the state was kept each time. **Not tried:** real proofs and a node, and a called contract with a private state of its own.

### A new version with another shape of the state: `version`, `migrate`

```ts
await cg.join(spec, { version: 2, migrate: (old, from) => ({ ...old, votes: [] }) });
```

- Raise `version` by 1 at every change of the shape. Data stored without a number has `0`. `migrate` gets the stored number (`from`) and gives back the whole new state.
- It runs once, **and only while no request is open**. When one is, `join` waits a little, ends with `previous-call-open` and changes nothing; the sentence says when to load the page again (about 12 minutes at most, after a refused request). When that request waits for the person (`landed-but-changed` and the like, I244), `join` does not wait: it has that code and an `acknowledge()`, and after "OK" and loading the page again the data is changed. When it throws or gives nothing back, what is stored stays as it is: `app-bug`.
- A page with a lower number (an old tab that is still open) writes nothing and sends nothing: `app-outdated`, and loading it again helps. An old backup can be restored; its data is changed before the next press.
- Give the number for a first state too: `joinAsNew(spec, state, { version: 2 })`, `deploy({ …, version: 2 })`.

### What a private state can hold

- Plain objects and arrays, strings, numbers, `bigint`, `Uint8Array`, `Map`, `Set`, `Date`, `URL`, `RegExp`, `Buffer`, other arrays of numbers (`Float64Array`, ...), `NaN`, `Infinity`. They come back as the official store gives them back. A `Map` or `Set` filled in another order is another value. A property hung on an array (`arr.name = ...`) is not kept.
- Not: class instances, functions, `BigInt64Array`, `ArrayBuffer`, an invalid `Date`, `undefined` inside an object (leave the field out, or `null`), an object that holds itself. Joining or storing says so (`app-config`, `JournalValueError`), and nothing is written or sent.

### How the wallet writes the account

Nothing to do. When a new version of the wallet or the SDK gives the same public key in other letters (hex, bech32m), it is still the same account: the stores are named by the bytes of the key and the network (I281). Another network has stores of its own, so an app that goes between two finds each as it was.

## Backup and restore

`makeBackup()` gives `{ ok: true, file, code, advice }` or `{ ok: false, advice }`; `restoreBackup(file, code)` gives `{ ok, advice, report? }`. Neither throws. `makeBackup()` sends nothing to a server. `restoreBackup()`, in an app that gives a `backupStore`, then writes the backup of this device to that store (sealed). `report` is for a developer's log (keys and state hashes; no data, no code).

### What is in the file

- **Every private state, the contract signing keys, and requests and deployments that are not finished.** Why the signing keys: losing the authority to maintain a contract on a new device is a loss too. In return, **whoever has both the file and the code also has the authority to maintain those contracts.** When the device already has another signing key, it is not replaced and the sentence says so.
- It can be made in the middle of a request. The restoring device asks the chain, saves the new state when the request landed and drops it once its time is over.
- Data that cannot be put in is not left out silently. When none of it can, there is no file, and the reason is said. When only a part can, there is a file and `backup-partial` says so, and the backup notice stays.

### The recovery code

- 28 characters (7 groups of 4): digits and capital letters without the confusing `I`, `L`, `O` and `U`. The first 24 are random (120 bits), the last 4 are there to catch typing mistakes. Case, spaces, line breaks and hyphens do not matter; `O` is read as 0, `I` and `L` as 1.
- A typing mistake is `backup-code-typo`. A code that is typed correctly but is not this file's, or a damaged file, is `backup-code-other`; the seal alone cannot tell these two apart.
- **One per device and wallet account.** It is stored with the first file, and every later file of that account opens with it. So old files stay openable. A file holds the data of that wallet account only. **Someone who uses two wallet accounts on one device needs a file and a code for each.**
- Which code belongs to which file: **the four characters in the file name** tell. They are derived from the code, so files with the same code have the same four on every device, and another account's differ nearly always (the same by chance: about one in a million). They are not derived from the wallet address, so the name does not show whose file it is, and the code cannot be worked out from them. Show the file name together with the code.
- **A new device goes on with the code it was restored with**, so one person is left with one code. A device that already made files with a code of its own keeps that code, and the sentence says that the code just entered is still needed for the file just used.
- Who can read the code on this device: whoever can run code on this site or read this browser profile (they can already read the data). The code is kept encrypted in the store, but the device secret that opens it lies beside it in plaintext. The code is in no error, log, sentence, journal, or diagnosis or support bundle of `cg.guard`.

### Automatic backup

- **Only the person switches it on.** The backup button (`cg.setUpBackup()`, or `{ with: 'window' }` for this way only) opens the browser's window for a folder. Write "Choose a folder for your backups" beside the button. The browser opens it right after a press and at no other time. It gives what the backup button gives: `{ ok, advice, code }`. `cg.stopKeepingBackup()` ends it; `cg.autoBackup()` is `'unavailable'`, `'off'`, `'on'`, `'empty'` (on, not written yet), `'paused'` (permission is needed again), `'lost'` (the folder is not there) or `'other'` (another device went on). With the last three show this button again.
- **When it writes:** when call-guard changed a stored state or signing key, and right before a request or a deployment goes to the wallet. What the app changes itself with `cg.vault` or `cg.providers.privateStateProvider` is not written by itself ([below](#when-the-app-changes-stored-data-itself)). With `backup: 'remind'` that one is waited for 1.5 s at most; later than that the request goes and the file follows. If it cannot be written, `backup-stale` comes. A file never makes a request fail then. For the default (`'first'`) see [above](#advicecode).
- **Each device has one file.** Its name is `<name>-four characters-12 letters-8 of the device.cgbackup`. The 12 letters come from the recovery code and do not show the wallet address. Files of several accounts, apps and devices can be in one folder. A device writes its own file only and just reads the others, so a sync program that is late or changes the order never puts one device's backup over another's (I290).
- **Do not copy a whole browser profile and use both.** The two have the same file name. The one that notices makes a new file; but if both wrote for the first time at the same moment and the sync program kept only one, the backup of the other is not in the folder until that device is opened again.
- **Where to keep it:** recommend a new folder inside a synced one. call-guard uploads nothing. The recovery code belongs somewhere other than the folder: without the code nobody opens a file that got out.
- **When another device went on**, requests stop with `changed-elsewhere` from the first one after its file has arrived in this folder. The backup button or `takeOver()` brings that data here and goes on; if the two went separate ways, the person is asked which one goes on. Before the file arrives nobody can know.
- **When a file cannot be read** (it is still syncing, or damaged), the request stops once with `backup-gap`. One more press goes on without that file. It is not called an old one.
- **On a new device:** without a `backupStore`, `cg.restoreBackup(null, code)` called from a button opens the window for a folder and takes the backup in it that went on last. Choosing one file and calling `cg.restoreBackup(file, code)` works too.
- **The files of devices that are not used any more stay.** They can hold something that is nowhere else, so nothing removes them by itself. Once a new device has everything back, a person can delete them.
- **Permission:** an "allow this time" ends when all tabs of the site are closed. Then `auto-backup-paused` comes, and a press goes on with the same folder. When the folder was deleted or moved, or the browser cannot open it, `auto-backup-lost` comes, and a press asks for a folder again. The same goes when this device has put its backup into the folder and there is no backup in it any more: it can be the empty place of a disk that is away, so nothing is written there. Once the backup is back, a press goes on without a window.
- **Where it works:** browsers that open a window for a folder (Chrome and Edge on a computer, since 86). Not Firefox or Safari: there the person saves a file by hand. The real folder window, the permission prompt and real sync programs are not tested yet ([LIMITS](LIMITS.en.md) 29).
- When the browser did not promise to keep the storage (`navigator.storage.persisted()` is `false`), the sentences of `backup-missing` and `backup-stale` add that it may clear the data by itself.

### When the app changes stored data itself

- `set()` through `cg.vault` or `cg.providers` does not go over a stored state the app has not read: `VaultUnreadOverwriteError` (`app-bug`), nothing changed. Read it first with `get()` or `open()`, or use `update()`. Make a first value with `joinAsNew()` only.
- **What the app stores itself is not backed up at once (a defect of this version).** A value written with `cg.vault` or `cg.providers.privateStateProvider` is in no backup until the next request, join or restore. Opening the page again brings it in too, and with a store or a folder so does hiding the page and looking at it again. Before that `onBackup` says nothing either. When the device is lost in between, the value is gone, and the restore does not say that something is missing. **The way round it:** call `await cg.recover()` right after storing. With a store or a folder the backup is then written again soon; with files saved by hand `backup-stale` comes, and `backup-missing` when there is no backup yet. `recover()` ends before the backup is written. Before something that cannot be taken back, such as handing the public half of the secret to somebody, have the person press the backup button (`cg.setUpBackup({ showCode, ask, saveFile })`) and go on once `ok` is true: then the value is in it. This was checked on a fake chain with a store, a folder and files saved by hand; no log of that check is in the repository.
- `await cg.undoChange(spec)` takes back the last change the app made, an official import that overwrote the stored value too (`importPrivateStates`, `conflictStrategy: 'overwrite'`, I650); a second time goes forward again. It is `false` while a request is open or when one landed after the change. If a request begins in another tab at that very moment, the answer can take up to 30 seconds (I710). An import that overwrote a signing key has no function that takes it back; the one key before it stays in `cg.vault.keptSigningKey(address)`.
- **The official export file (`exportPrivateStates`) taken to another device** carries private states only, with one exception: a file made while `replaceAuthority` is still at `authority-checking` also holds **the next maintenance signing key of that contract**. Do not give such a file to anybody, and make a new one once the replacement is over. How far `steps()` got, payments and open requests are not in it, so the new device sends steps that are done once more. To move to another device use the backup of call-guard.

### What "backed up" means here

All this path knows is that a file with everything stored now was made on this device, or that the device was restored from such a file. Whether the file was saved, the code written down, or either still exists is not known. So no sentence says "you are backed up". `onBackup` gives `backup-missing` or `backup-stale` after the first participation and whenever call-guard changed a stored state or signing key (for what the app changed itself: after the next request or `cg.recover()`), and `null` once a file holds everything. A state that changed because a request carried in the file was finished can be brought back from that file, so it is not reported again. When the page dies in the very moment the file is handed over, the notice can come once more (better than a notice that went quiet without a file). To check, a person can pick the saved file on this device again and enter the code: `backup-same` means the two work together.

### What a restore answers

| `advice.code` | `ok` | When | This device's data |
|---|---|---|---|
| `restored` | yes | put in, or replaced by a later state; a request that was under way is checked on | changed |
| `backup-same` | yes | everything in the file is already here | as it was |
| `backup-older` | yes, but for one case | this device is newer than the file, or of two that went separate ways the person chose this device's data. While the chain does not say yet what became of a request the file carries: `ok: false`, and the sentence says until when to wait before pressing again (I272) | as it was |
| `backup-parted` | no | the two went separate ways, or it cannot be told which is newer. When the rest was restored, that is said too. **The same restore pressed once more** takes the backup's side (`restored`) and sets this device's data aside (I244). **The backup button (`setUpBackup()`)** goes on with this device's data and sets the backup's aside (I271). A backup screen with `ask` lets the person choose 1 or 2. Of the records of payments and steps, the one that knows of more done work stays | what parted is as it was, the rest changed |
| `restore-unfinished` | no | cut off or not written; the same file once more | each value is the old one or the one in the file (never half of one) |
| `backup-unreadable` | no | not a backup file, or damaged; it says so when a version before 0.2.0 made it | as it was |
| `backup-code-typo`, `backup-code-other` | no | see "The recovery code" | as it was |
| `backup-other-account`, `backup-other-network` | no | a file of another wallet account or network; a file from before the network was started over is told so | as it was |
| `previous-call-open` | no | a request, or a restore in another tab, is under way here; again once it is done | that data is as it was |
| `refused-landed` | no | first tells that a request said to be refused is on this device after all; once more to restore anyway | as it was |
| `network-down` | no | the network cannot be asked | as it was |

- A restore starts only while no call of this device runs, and a call pressed during a restore waits for it (across tabs too).
- A file of another app or another contract of the same wallet account is taken in too when its code is right (this app's data stays as it is). When it holds nothing for the contract in use, the `restored` sentence says so and recommends another file.
- When a restore is cut off (the tab is killed), `onBackup` says `restore-unfinished` at the next start. `join()` says it only while that data is not here yet; otherwise it joins. "Join as new" is not recommended then. It is said only about the data that restore was going to write. A restore with a wrong code, or of a file that does not open, leaves no such mark.
- **"I am new" pressed by mistake:** as long as no request landed since and the app did not change the data, a restore puts the data of the file in its place (`restored`). The data made by mistake is kept in this device's record. After anything was done with it, the answer is `backup-parted`.
- On a device without private data, `join()` (`state-missing`) recommends **restoring a backup first, and joining as new only if this is really the first time**.

## What it protects

1. **A tab closed, reloaded or killed after sending**: next time it opens, the chain is read and the new private state saved (`saved`). The plain SDK can lose it here. In the 12 calls we cut on purpose on Preview it lost all of them (`test/logs/preview-RESULT.md`, a test from before 0.1.0).
2. **Cut off before sending**: dropped next time (`did-not-land`, `sendAgain: true`), state unchanged.
3. **No second send while waiting for the chain** (`checking`, `offline`, `previous-call-open` have `sendAgain: false`; in Node `previous-call-open` has true where the one under way is **another** request, I761; only a payment has true with `checking` too: pressed again, the same transaction goes). When the app leaves the button on and the person presses again at once, or presses **after a reload or a restart**, the same request having landed stops that press once and says so (table above); one that is not visible yet gives `previous-call-open` and nothing is sent.
4. **No silent new secret on a device that holds no private data** (N1): what the official examples' `existing ?? fresh` does is refused.
5. Two tabs sending on the same private state at once: one goes. Store writes are locked between tabs too.
6. A request made with another account or on another network is never saved into, or removed from, this account.
7. **A request the wallet said it refused is not forgotten** (I35 S8). It stays in the journal and is settled from the chain until TTL + margin; when the person presses again, the earlier request is asked about first. If it landed, nothing is sent (`refused-landed`, counted once). When the built-in watch or the next start noticed it first, that fact stays in the journal and **the next press is stopped once** and told (also when `onChange` showed it already; ACCEPTANCE-RC3 #1). When the person presses again **right away**, the earlier transaction may still be on its way to a block: the new request is proved as always, and right before it is sent the earlier one is asked about until 30 s have passed since the refusal (ACCEPTANCE-RC3 #2; 13 to 23 s to become visible on a devnet). A real refusal costs the rest of that time and no more. If it lands even later and both may have landed, a person gets `double-landing`.
8. **When the wallet never answers `submitTx`**, a transaction that shows up on the chain is still saved and the call ends ([INVARIANTS](INVARIANTS.md) I49, Korean). Other tabs can settle that request while it waits.
9. **When the device is lost or its storage was cleared**, a backup file and its recovery code bring back the data as of the moment the file was made. A request that was under way then is finished by the restoring device, which asks the chain (I51 to I53). A restore that is cut off loses nothing that was there before; the same file once more finishes it.

10. **A deployment through `cg.deploy` that is cut off** ends as "deployed (address)" or "not deployed" when opened again, and a deployed one has its signing key and first private data on this device (I60 to I65, [Deploying a contract](#deploying-a-contract)). One the wallet refused, pressed again unchanged on this device, goes on as the same contract, so there are not two (I73). Pressed with other data, arguments, code or key there can be two ("What it does not protect" 1, below).
11. **A request whose circuit calls `once()`** lands once, pressed on another device or after storage was cleared too, and the person is told before anything is proved (I70 to I72, [once()](#once-once-on-any-device)).

## What it does not protect

1. **A deployment not made through `cg.deploy` is not guarded.** `deployContract(cg.providers, …)` leaves the signing key and first state in the vault when it runs to the end, but a cut in the middle is as with the plain SDK. What remains with `cg.deploy`:
   - A deployment made on another device, or before storage was cleared, is not known.
   - When `privateStateId` was left out and the constructor makes a private state all the same, nothing is sent (there is no name to store it under; `app-config`).
   - When proving or fee balancing does not answer for a minute, `not-sent-yet` with `cancel()` comes to `onChange`, as for calls (I54). Cancelled, it is not sent and a new deployment can go at once. A fee coin the wallet booked for it cannot be freed by call-guard (the test wallet on a devnet had no fee left after five of these, until that wallet was started anew).
   - One the wallet took once and refused later blocks new deployments until it lands or its time + 2 minutes passes.
   - When a refused one is deployed again with other data, arguments, code or key and lands more than 30 s later, there are two contracts. Both addresses are told. Pressed again as it was, there is one (I73).
   - A deployment record that cannot be read blocks new deployments; the app's team has to look at it through `cg.deployGuard`.
2. **The device secret gives no protection against code or people on this device.** Whoever can run code on this site or read this browser profile can read the private data and the recovery code. Clearing browser data removes the private state, the journal, the secret and the recovery code together; only the backup file is left. Private windows are cleared on close; Safari can clear storage of sites not used for a while.
3. **Private state in another store (e.g. the app's own `levelPrivateStateProvider`) is not brought over.** Where data of this contract can be seen, the join stops and says so. A store that is not in `oldStores` and cannot be read shows as `state-missing`. This version does not bring it over ([An app that has users already](#an-app-that-has-users-already)).
4. **A person's decision is not made for them.** It gets a sentence and "go on with this device's data" (`acknowledge()`); changing the data to what the chain has (`cg.guard.resolve`) is outside the start path. From `device-secret-changed`, and from the `store-other-network` of a network that was made anew, the person goes on with `setAside()` (above, "When it cannot start"). On a network that was made anew an old backup cannot be used.
5. Calling `joinAsNew()` without the person's "I am new" removes protection 4: someone with an earlier device starts over with a new secret and cannot use the old one.
6. **One page is one account.** When the wallet was switched, a press sends nothing and says which account to go back to (`other-account`, `sendAgain: true`). To go on with the new account, reload or call `startCallGuard` again. A wallet does not announce a switch, so it is asked: without `wallet`, and with a `walletProvider` that keeps the keys it got first, there is no telling.
7. **`sendAgain: true` after a wallet refusal holds on this device and this journal only.** 0.1.1-rc2 adversarial review (2026-12-22) item 1 (after the wallet answers "rejected" the request can still land) is fixed in S8 (`wallet-refused` instead of `not-sent`). Sent again from another device, another tool or a cleared journal, the earlier request cannot be asked about and both may land. A `{ code: 'Rejected' }` without `type` (not a real DApp connector error) is not read as a refusal: `checking` (wait, `sendAgain: false`). An app that knows nothing was sent throws `NotSentError`. With the same journal too, a refused request that lands more than 30 s after the refusal can land together with the next one (`double-landing`; measured numbers: limit 21 in [LIMITS.en](LIMITS.en.md)). **A refusal given in the wallet while no page was open is heard by nobody**: the next start hands that request to the wallet once more; when the wallet asks again, refuse again.
8. **"The same request again" is recognised on this device, in this journal, with the same arguments only.** In these cases the earlier request is not known and both can be sent. What must not happen twice has to be stopped by the contract: call [`once()`](#once-once-on-any-device) in the circuit, or make a nullifier of your own. What `once()` leaves: requests with other arguments but the same name are the same request; and the device that lost when two pressed at once keeps its record until its time + 2 minutes (about 12), so other requests on that private state and a restore have to wait until then.
   - Pressed on another device or in another browser, or after storage was cleared.
   - A request with an argument the app makes anew at every press (a random number, the time): it looks new each time. With a name from the app, [`requestId`](#a-name-for-the-request-requestid), it is known as the same request.
   - An app that gives `createCallGuard` `holdUntold: false` (it sends, and says so in `earlier.sameRequest`): no mark is left.
   - The other way round, **someone who wants exactly the same request once more** has to press once more when nobody had heard the earlier result. A request that differs only in the private state or a witness, not in its arguments, looks the same and is stopped once too. After a wallet refusal, a value that comes through a witness and is not in the private state is not stopped: the earlier one goes ([what to put into `requestId`](#a-name-for-the-request-requestid)).
9. **Cleaning up after a cancelled request is the wallet's part.** It is never sent, but the proof server finishes the proof it began, and the wallet's window does not close by itself. If the wallet does not let go of the coins it had set aside for that transaction, the next request can stop for lack of funds (midnight-wallet#705). When they come free is up to the wallet, and it can take hours: the ledger's default grace period for DUST is 3 hours (`dustGracePeriodSeconds` 10800, read from ledger-v9), not measured with a real wallet. Until then `not-enough-funds` need not mean that there is no money. The data stays as it is, and a press after that goes through. A request of a frozen tab can be cancelled, but the next one cannot be pressed until that tab wakes up or is closed.
10. **What a backup does not bring back.**
   - Data that changed and requests sent after the last backup file, and data that was never backed up. The new device does not know of such a request, so pressing it again can send it twice (as in 8, the contract has to stop it).
   - A new device cannot always tell whether the file it got is the newest. When an old file is restored, `restored` cannot tell what happened after it. It may show when joining or calling, when the data does not fit the chain, but not always.
   - When the same backup is restored on two devices and both are used, their data goes separate ways. There is no way to join them, and each other's later files are `backup-parted`. Restoring once more goes on with what the file has, the backup button with what this device has. When a file made in the middle of a request was moved and both devices only finished that request, each by itself, they did not go separate ways (I167, I271).
   - **Use one device at a time.** When you come back to the old device after going on with the new one, the file of the new one is restored there as it is, as long as the old device made no new request meanwhile. The two go separate ways only when each made a new request.
   - When a person who took part before presses `joinAsNew()`, **sends a request**, and restores afterwards, that is `backup-parted`. Restoring once more goes on with the data of the backup. Before any request, the restore puts the data of the file in its place.
   - (Calls only: for deployments both the mark and refused ones go into the file.) A request that was still being checked goes in with which request it was and when it was pressed: the restored device goes on checking it until it is settled. While it is not on the chain, **pressing the same request again** sends the same transaction on (I152; never by itself). Once it has landed, the device stops only that request, once, and lets another go. Requests the wallet refused go in too, and the restored device watches them in the same way (I151). The mark "nobody heard the result of this request" (I50) is not put in the file. With only such a mark, the data is in the file (not what that request returned) together with a note of which data had such a request (`untold`), and the sentences on the device that made it and on the one that restores it both say so. **The restored device still does not know that request: pressed there, the same request is not stopped and goes once more.** Only while a request is being made on this device (before it is handed to the wallet) can its data not be put in, and that is said (`previous-call-open`, `backup-partial`).
   - The new device does not send a carried request again by itself. It saves it when it shows up on the chain, and drops it once its time is over.
11. **There is no way to change the recovery code.** If a code leaks, have the files made with it deleted. Whoever finds a lost device can learn its code, but needs that device or a file to see the data. A forgotten code can be seen again on the device where the backup was set up, by pressing the backup button there (`showCode` is called again; an app without that screen finds it in the result's `code`). A file without its code cannot be opened by anyone.
12. Backup and restore need the network (the indexer is asked which network the file belongs to). A file made through `@proof-kit/call-guard/portable` with a password of the app's own is opened too, by `restoreBackup(file, password)` (composed or decomposed letters, either way). A file too big for the memory of the browser is said to be one that could not be read to its end, not a damaged one.
13. **What your app calls on the wallet's connector itself is not guarded**: `makeTransfer`, `makeIntent` (swaps), `balanceSealedTransaction`, `submitTransaction`. Pay with [`cg.transfer`](#paying-out-of-the-wallet-once-transfer). Nothing wraps a swap: when its answer did not come, let the person look at the wallet's history before pressing again.

## Tests

| Test | What | Result |
|---|---|---|
| `node test/start.unit.ts` | one process; fake chain, wallet, SDK and `findDeployedContract` (same order as 6.0.0). Option checks, wiring, N1 (an empty device's `join` refused, nothing written; `joinAsNew` once, never over a stored state), one advice per result (9 outcomes × 2 languages), landed, not sent, cut then reload, pending, second call refused, expired, value error, `conflict`, a start that fails (`StartError`: locked wallet, changed secret, no storage), 12 kinds of `join` failure (each with its own advice), an address with no contract, another network's store (F9), four wallet refusals (refused before relaying → the next call goes, after TTL `refused-gone`; refused after relaying and landed → `refused-landed`; pressed again → `already-done`, not sent; both landed → `double-landing`), a wallet that never answers (landed → `ok`; not visible → `checking` with the sentence about the wallet, saved later), the same request pressed again (in one page and after a reload: stopped once, then sent; other arguments or another circuit go at once; `recovered` and `onChange` do not count as told, `acknowledge()` does), a send-on refused by a locked wallet → opened and pressed, the same transaction goes | 26/26 (with this page's code line count and type check, `test/logs/start-unit.txt`) |
| `node test/start.kill.ts` | child processes (Level store on disk, file journal, fake chain in a file). SIGKILL right after the node accepted → next start `saved`; SIGKILL while proving → `did-not-land` (`sendAgain: true`); clean exit before the block (a reload) → `checking` → after the block `saved`. After a SIGKILL, reopened, the same button → stopped once, pressed again → sent; another button → sent at once | 10 rounds × 3 scenes (`test/logs/start-kill.txt`; 3 by default), landed requests lost 0, counted twice 0, sent twice without knowing 0 |
| `node test/start.backup.ts` | one process, fake chain. Make, restore, one code per device, a file made in the middle of a request (sent, the device is lost, the transaction lands, restored elsewhere), a file with a refused request in it (I151), data that cannot be put in (a request being made, an unreadable record), a typo and another code, another account, network or a re-created network, two tabs, a cut-off restore, 20 shapes of a restore report → one recommendation each, the code leaks nowhere (19 places) | 10/10 (`7426b8c`, `test/logs/start-backup-unit.txt`) |
| `node test/start.backup.prop.ts` | a model test (fast-check) that mixes joining, requests, backups, restores and lost devices on three devices. Newer data overwritten 0, files that do not open with the codes the person has 0, notices that differ from the model 0 | 1,000 histories, 13,526 steps pass (`7426b8c`, `test/logs/start-backup-model.txt`; `npm test` runs 120) |
| `node test/start.backup.kill.ts` | child processes and a store on disk. SIGKILL at every step of a backup and a restore and at random moments, then opened again. Lost data 0; the same file once more finishes it | 9 steps of a backup + 6 random moments, 24 steps of a restore + 6, all pass (`0decd78`, `start/` unchanged since, `test/logs/start-backup-kill.txt`). Not in `npm test` (3.5 minutes) |
| `node test/start.browser.ts` | real Chromium, two profiles, the real IndexedDB, Web Locks and device secret. On a page made of the code of START.en.md as it is, the file is really downloaded, picked in the other profile, and the code typed in. A file made in the middle of a request, SIGKILL of the browser, two tabs. Chain and wallet are fakes | 8/8, browser SIGKILL 10 times in a restore and 5 in a backup (`7426b8c`, `test/logs/start-browser.txt`). Not in `npm test` |
| `node test/start.backup.mutants.ts` | whether these tests catch backup code broken on purpose | 49/49 caught (`7426b8c`, `test/logs/start-backup-mutants.txt`) |

| `node test/deploy.unit.ts`, `deploy.backup.ts`, `deploy.idb.ts` | deployments, one process, fake chain. Cut at each step, pressed again, never landing, a wallet that refuses or is silent, two tabs, another account or network, storage that cannot be written, key and data leak nowhere / backup, restore on another device, a cut-off restore / reload on a test IndexedDB | 24/24, 15/15, 5/5 (`1a12bc3`) |
| `node test/deploy.prop.ts` | a model test of deployments (fast-check): two devices, cuts, refusals, backups and restores mixed, I60 to I65 checked at every step | `npm test` runs 80 histories (`1a12bc3`) |
| `node test/deploy.kill.ts` | child processes and a store on disk. SIGKILL at seven moments of a deployment, then opened again | 7/7 (`1a12bc3`) |
| `node test/deploy.mutants.ts` | whether these tests catch 51 ways of breaking the deployment code on purpose | 51/51 (`1a12bc3`, `test/logs/deploy-mutants.txt`) |
| `node test/once.unit.ts`, `again.unit.ts` | `once()` and a refused deployment pressed again, one process, fake chain. Another device, at once, an unreadable ledger, a wrong secret / the refused one lands first, later or never, a cut before every write of the second press | 8/8, 8/8 (`22f910b`) |
| `node test/once.mutants.ts` | whether these tests catch 21 ways of breaking the code on purpose | 21/21 (`22f910b`, `test/logs/once-mutants.txt`) |
| `node test/devnet/once.ts` | a real devnet, Node, one test wallet shared by the devices. Run by its maker | two devices at once: with `once()` 1 of 2 landed in 6/6 (3 with private state, 3 without), without it 2 of 2 in 3/3. An empty device pressing again: 0 proved, 0 sent, `done-elsewhere` in about 0.02 s, 3/3 (`22f910b`, `test/logs/devnet-once.txt`) |
| `node test/devnet/deploy-same.ts` | a real devnet, Node, a stand-in wallet that says "refused" and hands the transaction in late. Run by its maker | the same deployment in two transactions: 1 contract, 6/6. Refused, pressed again, and the refused one handed in too: 1 contract 3/3, its key on the device, a call works. Deployed again with another key (the control): 2 contracts 3/3. Pressed right after the refusal it takes 46 to 47 s (`test/logs/devnet-deploy-same.txt`) |
| `node test/devnet/deploy-guard.ts run` | a real devnet, Node, stand-in wallet. The DApp process is SIGKILLed and opened again; the chain and what is stored here are counted | `1a12bc3`: while proving 5 and while balancing the fee 3 times: 0 sent, 0 left behind, told it may be done again. Right after writing, right after the hand-over, and between storing the first data and the key, 5 times each: 15 contracts on chain, 15 with their own signing key and first data on this device, all could be called. A backup made in the middle and restored on another device 3/3, refused and pressed again 1/1 (one contract), one that never landed 1/1 (nothing left). Run by its maker. The two runs before it failed because of the test script (it cut during fee balancing, and the abandoned fee bookings emptied the test wallet) (`test/logs/deploy-guard-devnet.txt`) |

**Honest status:** the chain is a fake in all of them (except `test/devnet/`), and all but `start.browser.ts` run in Node. Deployments ran in real Chromium with a fake chain and wallet (`test/deploy.browser.ts`), and with a real wallet (Lace) deployments and calls ran on a local devnet only. On a real devnet only the 12 wallet-refusal runs were done, from Node ([ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md) section 1, Korean; file journal and `classic-level`). A wallet that never answers was run on a devnet with a stand-in wallet (R5, Node). The same request after a reload and a locked wallet were run 35 times on a devnet (R7, Node, stand-in wallet, run by the fixer: a held press answered within 0.1 s, the press after it took 15.9 to 22.3 s). Backup and restore ran on a local devnet with a development version before the freeze (2026-12-23): five scenes, five times each, none wrong (Node, run by the makers, `test/logs/start-backup-devnet.txt`). They have not run there with the frozen version, and bringing data back on another device has not been tried with the real Lace. In the last acceptance round ([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md), Korean) the start path lost every cell in which the device is lost, because it had no backup; the backup was added after that, and no independent acceptance round has been done since. In place of the browser's IndexedDB and Web Locks the Node tests pass a file journal, `memoryLocks()` and process liveness (`StartEnvironment`; a browser DApp passes none).
