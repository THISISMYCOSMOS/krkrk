# Getting started with call-guard: the default path

> 한국어: [START.md](START.md) · Details and every limit: [START-DETAILS.en.md](START-DETAILS.en.md)

For a Midnight browser DApp built by following the official guide (a server, a script, CI: [START-NODE.en.md](START-NODE.en.md)). One function starts it; the parts of the page in the table below are made by your app.

- **Not for yet, 1:** an app with a passphrase screen that opens the private data ([what changes](START-DETAILS.en.md#an-app-with-a-passphrase-screen)).
- **Not for yet, 2:** an app whose users already have private data in midnight-js's store. It is not brought over ([details, and a secret in `localStorage`](START-DETAILS.en.md#an-app-that-has-users-already)).

What you get:

- When a tab is closed or killed in the middle of a request, the next start reads the chain and saves the private data.
- When a request whose result nobody heard is pressed again as it was on the same device, it is stopped once and says so. In the tests that killed the process, and those on a local devnet, nothing was sent twice without knowing. The cases where it can be are [limits 21, 27 and 34](LIMITS.en.md).
- A device that holds no private data does not quietly start over.
- It has people set up **a backup first**, before their first request is sent. When the device is lost, another one brings back what the last backup holds, with the same account. Bringing it back was tested on a fake chain, and with the real Lace wallet on a local devnet (all 5 came back) ([tests](START-DETAILS.en.md#tests)). An app that works without a wallet has to [keep its account key safe itself](START-DETAILS.en.md#not-losing-the-secrets-your-app-makes).
- **The data belongs to the wallet account.** Another wallet account cannot open or restore it, not even on the same device, and if that account is gone for good, so is the data. If your app knows people by a secret of its own and not by the wallet, [decide on the account key](START-DETAILS.en.md#not-losing-the-secrets-your-app-makes) before you attach it (`wallet-only-pays`).

The aim is the **same** protection as a well-written hand-made implementation, without writing it. Not "better", and "the same" is not shown yet. 0.2.1 missed two lines of this test, so it still **fails** ([result](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT-0.2.1.md), Korean). One: state that was only on a lost device, with no backup, cannot be brought back. The other: the time to the next request in one cell. Four real apps with 0.2.1 added, cut on purpose on a local chain: 0 of 240 runs went wrong. The same apps as they were: 36 of 60. With 0.2.0, 1 run landed twice; that was fixed and the same plan was run again ([result](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/E1-RESULT.md), Korean). The other evidence is [our own tests](START-DETAILS.en.md#tests).

## The code (30 lines)

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';
let joined = false, sending = false, checking = false, said = 0; const button = () => { sendButton.disabled = !joined || sending || checking; }; // off only while sending, while checking, and when not joined
const say = (text: string, ok?: () => unknown, done = false) => { said++; show(text, ok, done); }; // show is your app's. It counts the sentences
const cg = await startCallGuard({ providers, wallet, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, onBackup: (a) => backupNotice(a?.text),
  onBackupNeeded: (need) => say(need.advice.text, onBackupButton), // no first request without a backup: the button beside the sentence sets it up
  onChange: async (rs) => { for (const r of rs) if (r.advice.kind === 'show') say(r.advice.text, r.acknowledge); // what became of a request that had to wait comes once for each. "Nothing sent yet" (a row with cancel) is no result: it comes every time until it is over
    cancelButton.onclick = rs.find((r) => r.cancel)?.cancel ?? null; cancelButton.hidden = !cancelButton.onclick; // seen only while a request that was not sent yet takes long
    checking = rs.some((r) => r.advice.kind === 'auto'); if (rs.some((r) => r.advice.kind === 'show')) await refresh().catch(() => {}); button(); } }) // with news, what the page shows is read from the chain again first; nothing is being checked any more: the button is back
  .catch((e) => { say(e.advice?.text ?? String(e), e.setAside); throw e; }); // cannot start, e.g. the wallet is locked
for (const r of cg.recovered) say(r.advice.text, r.acknowledge); checking = cg.recovered.some((r) => r.advice.kind === 'auto'); // one sentence per request cut off last time. While one of them is still being checked the button stays off until onChange turns it on. Keep one that has a second value until "OK" is pressed, and newer ones below it
const spec = { contractAddress, privateStateId: 'voter', compiledContract }; if (cg.recovered.length) await refresh().catch(() => {}); // here, too, read again first
let voting = await cg.join(spec); if (!voting.ok) say(voting.advice.text, voting.acknowledge); void attached(voting); // with the private data stored here. None: "… restore your backup first …"
async function attached(j: typeof voting, n = said) {
  voting = j; joined = j.ok; button(); if (j.ok || j.advice.kind !== 'auto') return; // only when it could not connect ('auto'): once more every 5 seconds
  await new Promise((r) => setTimeout(r, 5_000)); const next = await cg.join(spec); if (voting !== j) return; // a restore or an "I am new" that ended meanwhile: that one counts
  if (next.ok && n === said) say('Connected.'); else if (!next.ok && next.advice.kind !== 'auto') say(next.advice.text, next.acknowledge); // another sentence came meanwhile: it is not replaced
  void attached(next, n); }
async function vote(choice: number) {
  if (!voting.ok) return; sending = true; button(); say('Sending. Approve it in your wallet when it asks.');
  const r = await voting.contract.callTx.vote(choice);      // instead of submitCallTx; a failure is a result with r.ok false
  sending = false; checking = !r.ok && r.advice.kind === 'auto'; button(); // on whenever pressing something else is fine
  if (!r.ok) return say(r.advice.text, r.acknowledge);     // one sentence per result
  say(r.earlier ? `Done. ${r.earlier.advice.text}` : 'Done.', undefined, true); // earlier: what became of the one pressed before
  return r.result; }                                        // on chain and saved
async function onBackupButton() { const b = await cg.setUpBackup({ showCode, ask, saveFile }); say(b.advice.text); } // finds a place for the backup, shows the code, asks whether it was written down
async function onRestoreButton(file: File | null, code: string) { // null: from the app's store; without one, from the folder of the backups (Chrome, Edge)
  const b = await cg.restoreBackup(file, code); say(b.advice.text);
  const j = await cg.join(spec); if (b.ok && !j.ok) say(j.advice.text, j.acknowledge); void attached(j, b.ok ? said : -1); }
async function onNewParticipantButton() { const j = await cg.joinAsNew(spec, freshPrivateState()); // only when the person pressed "I am new"
  say(j.ok ? 'You have joined.' : j.advice.text); if (j.ok || j.advice.kind === 'auto') void attached(j); }
```

**What your app already has:** `providers` (the midnight-js providers as they are. **If you wrote `balanceTx` yourself and it only pays and never sends, wrap it in `onlyBalances(…)`** (from `@proof-kit/call-guard/start`; around the outermost `balanceTx`, the one `providers.walletProvider` has): without it a request that was cut off there is checked for about 12 minutes. Not needed when the `wallet` below has `balanceUnsealedTransaction`: then it pays. **Use 600 for `config.ttlSeconds`:** a request nobody knows the end of holds the next one back for this time and two minutes more: about 12 minutes with 600, about an hour with 3600. Your own value is kept; without one it is 600), `wallet` (what the wallet's `connect()` gave: it is asked for its account and state at each request), `INDEXER_GRAPHQL_URL` (the http address you give `indexerPublicDataProvider`), `contractAddress`, `compiledContract`, `freshPrivateState()` (the first private data), `refresh()` (your app's function that reads what the page shows from the chain again; it has to end without a connection, too), `sendButton`, `cancelButton` (start it `hidden`: it shows only when it is needed).

**Call `startCallGuard` once the wallet is connected, and once in a page.** An app that connects at the press of a button, React (StrictMode), a change of account, another payer of the fee for each request: [Adding it to screens you already have](START-DETAILS.en.md#adding-it-to-screens-you-already-have). Where the send button also starts the session and `cg.recovered` has news, show it and end that press there.

**What to put on the page:**

| Name | What |
|---|---|
| `show(sentence)` | one sentence for the person; a new one takes the place of the last. Rows that come together: keep each |
| `show(sentence, seen)` | news of a request that was cut off, whether it landed or not. Put an "OK" button beside the sentence that takes the sentence away and calls `seen`. Newer sentences go below it. **Only two things take it away:** OK is pressed, or a new request succeeds (`show(sentence, undefined, true)`). News that went without OK comes again at the next start if it is still to be seen |
| `show(sentence, undefined, true)` | a new request succeeded: take away the rows of news that are still there and show this one |
| `backupNotice(sentence)` | the sentence beside the backup button; clear it on `undefined` |
| `showCode(code, sentence)` | shows the sentence and the recovery code; when the person presses "I wrote it down" it **hides the code** and only then is done. The code is **on the screen only**: never in a log, never to a server. When the backup button is pressed again later, it is called once more to show the code again (nothing is asked then) |
| `ask(question)` | one question and a text field. Gives back what was typed, `null` when it was closed |
| the restore form | a file input (`<input type="file">`) and a field for the code (`<input autocomplete="off">`: without it the browser keeps the typed code on disk). It must be reachable when `join` failed, too. With a store of the app no file has to be chosen |
| `saveFile(file)` | a download |
| a "go on without a backup" button | only for a person who can save nothing anywhere: call `cg.continueWithout()` and always show the `text` it gives back ([Backup](#backup)) |

You can use `showCode`, `ask` and `saveFile` as they are here. `codeBox` is `<div hidden><p></p><b></b> <button>I wrote it down</button></div>`.

```ts
const showCode = (code: string, text: string) => new Promise<void>((done) => {
  const [say, box, wrote] = ['p', 'b', 'button'].map((x) => codeBox.querySelector<HTMLElement>(x)!);
  say.textContent = text; box.textContent = code; codeBox.hidden = false;
  wrote.onclick = () => { box.textContent = ''; codeBox.hidden = true; done(); };
});
const ask = async (question: string) => prompt(question);
function saveFile(file: File) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
```

## Reading a result

- `ok: true`: done. `ok: false`: there is always exactly one `advice`. Show `advice.text` as it is; there is nothing to choose.
- The same request may be sent again only when `sendAgain` is true, and it is the person who presses again. If your app already has code that sends again by itself, let it do so only when `sendAgain` is true **and there is no `advice.first`** ([the rules](START-NODE.en.md#code-that-tries-again)).
- **News of a cut-off request says when it was pressed**, for example "… (the request of 15:12:07)". When there are several, the oldest comes first and the newest last.
- **A request the contract refused is not to be sent again** (`contract-refused`): an `assert` in the circuit stopped it, and pressing the same thing again ends the same way. The button stays on, so something else can be chosen.
- **What became of a request that ended with "being checked" comes through `onChange`:** it landed, it did not, or the wallet refused it late. It is said once, and when nothing is being checked any more the button comes back. Mostly no reload is needed. **There is one exception (a defect of this version):** when "restore" is pressed in one tab while another tab is sending, the send button of the tab where it was pressed can stay off. Reloading that tab brings it back ([limit 36](LIMITS.en.md)). **When a request that was cut off turns out to have landed (`cg.recovered`, `onChange`, `already-done` on a press), what the page read from the chain is old:** read it again before the button is back (`refresh()`), and do not name copies your app keeps itself by a place counted in the old view (the next number, an index in a list). That would write over an earlier copy.
- **When the proof or the wallet does not answer for a minute**, `onChange` says "Nothing has been sent yet" and `cancelButton` shows. Once it is pressed, that request is not sent, even if the answer comes later (tested with a stand-in proof server and wallet, not with the real Lace), and the person can press again at once. Where a server that pays also sends, there is no cancelling once the server has it. Nothing is cut off by itself: a proof can take minutes.
- **What a cut-off request returned is not lost either.** If you need the circuit's value, read `result` off the row in `cg.recovered` or `onChange`, or off `earlier` ([details](START-DETAILS.en.md#what-the-circuit-returned)). The transaction id is `r.result.txId` on a success and `txId` on the row of a request that ended late. If your app has something to do after a success, do it for both ([how](START-DETAILS.en.md#what-the-app-does-after-a-request)).
- **`earlier` is news of the request pressed before.** For example: the wallet refused a request late and the person presses something else. The refused one is **not sent**, only the new one is, and the result says so. A refused request goes on only when that same request is pressed again.
- You can switch on `advice.code` to use your own words ([the codes](START-DETAILS.en.md#advicecode)).
- **If your app has one of these:** an argument that is new at every press, or a value that comes through a witness (`requestId`), a value the private state must hold before a request, the person's own copy of a text they send (`patchState`; what is in `localStorage` can be gone after a crash), two kinds of contracts (`providers`), a new version with another shape of the state (`version`, `migrate`): [one line each](START-DETAILS.en.md#what-your-app-can-say-besides)
- **Only the circuit and its arguments tell whether it is the same request. A value that a witness gives is not compared.** Change only that one and press again, and the earlier value can go without a word. Put such a value into `requestId` too ([what to put in](START-DETAILS.en.md#a-name-for-the-request-requestid)).

## Backup

**The first request goes out only once the backup is ready.** A contract without private data is no exception. Until then nothing is sent and `onBackupNeeded` is called. It comes right after the result of the press (`backup-first`): keep this sentence and its button, not the result's. **Call `show` for the result before you `await` anything else.** If you wait first, the order is swapped: the sentence of the result comes last and takes this one and its button away. If you have to wait, call `r.setUp?.()` after showing the result. If it was missed, `r.setUp()` of the result calls it once more. In a browser where the file is saved by hand, a deployment, a payment, a step or a key replacement waits for its file right before it is sent, and there is a `need.cancel`: the same backup button gives the file and it goes, and a "do not send" button that calls `need.cancel()` ends it unsent. The person does this once: press the button, write down the recovery code, enter four characters of it. With a store or a chosen folder a request is then in the backup before it goes to the wallet (the exceptions are in limit 1 below). With a file saved by hand an ordinary call is not (see the table). Transfers from the wallet (`cg.transfer`) and steps (`steps`) go only once a backup holds them, wherever it is. Checking or finishing a request that was sent already is never held up.

| App and browser | Where the backup goes | Needed to bring it back |
|---|---|---|
| Your app gives a `backupStore` | The app's store, by itself ([how, with a server of 53 lines](BACKUP-STORE.en.md)) | The code |
| No store, Chrome or Edge | A folder the person chooses once. Each device writes one file of its own in it, again and again, by itself | That folder (or a file in it) and the code |
| No store, other browsers | The share sheet on a phone (never run on a phone: we have looked at Lace only, whose phone app says that it does not support Midnight; other wallets for phones were not tried with call-guard), else a download. Every deployment, payment, step and key replacement waits until the file that holds it is saved. An ordinary call, the first one too, goes with the file from before the press; `backupNotice` says how often the data changed since | The file and the code |

- **With files saved by hand, when the device is lost after a call and before a new file is saved, the private data that call changed is lost.** The new device goes back to the data from before the press. A contract that checks that data may then refuse further requests. The new device does not know that the call was sent, either: its first press is stopped once and says so (`backup-gap`), and the next one is sent. To have every call wait for its file, write `strict: true`.
- **What is in the backup:** the private data of the account in use, contract signing keys and requests that are not finished. The device that restores it asks the chain and finishes them. It does not overwrite data on the device that is newer. When a whole browser profile was copied and is used in two places, it can be wrong about which is newer. **What is not in it:** the mark that nobody heard the result of a request that landed. Pressed again on the restored device, that request is not stopped and goes once more ([details](START-DETAILS.en.md#what-it-does-not-protect), 10). A secret that your app stores itself with `cg.vault` goes in as soon as it is stored.
- **With a store, this code alone is everything.** Tell people not to enter it on another site: the code is enough to use the data and the signing keys. With a file, have people keep the file and the code in different places.
- **Whoever runs the store cannot read the content, but sees when it was written and from which internet address.** That can be matched with the transactions on chain. If privacy matters most in your app, give no store and let people use a file. The store need not be trusted with the content; it has to be trusted for being up to date.
- **Asking for four characters only makes it more likely that the code was written down.** It is no proof. It is asked once per account, and not on a device that was restored.
- **Backups and codes are separate for each wallet account.** On one device an account always has the same code, and a new device goes on with the code it was restored with. A device that was set up apart, without a restore, has another code. Files whose names have the same four characters open with the same code (`my-dapp-7QK2-…`).
- **When the store is down:** requests are not sent, and when that is certain the wallet's window is not opened either. A store that says nothing is waited for up to 10 seconds. If it stays away, the backup button asks once through `ask`: save a file, or go on without a backup. Only an app whose requests must go although the store is down writes `strict: false`: they wait 4 seconds at most, go, and the result has `backup: 'behind'` (a first request, a deployment, a payment, steps and a key replacement still wait).
- For a person who can save nothing anywhere, give one button that calls `cg.continueWithout()`. Requests then go without a backup, and the notice keeps saying so. When another device goes on with this data, the first press only says what that means (`changed-elsewhere`), and it takes one more to go on. So do show the sentence it gives back.
- To choose the place yourself, write for example `cg.setUpBackup({ with: 'file', showCode, ask, saveFile })`: `'store'` (the app's store), `'window'` (a folder), `'share'` (the share sheet), `'file'` (a download). Left out: what this browser can do, in the order of the table above.
- To be reminded only, as before, write `backup: 'remind'` and put `makeBackup()` and `setUpBackup({ with: 'window' })` on buttons ([more](START-DETAILS.en.md#automatic-backup)).

## If your app deploys contracts

Only for apps whose users create a new contract (open a room, start a fundraiser). Use `cg.deploy` instead of `deployContract`. With the plain SDK, when the tab closes in the middle of a deployment, the contract is on chain but **its maintenance signing key, the first private data and the address** are not on this device.

```ts
const keepDeployed = (rs: typeof cg.recovered) => { for (const r of rs) if (r.deployment?.onChain) keepAddress(r.deployment.contractAddress); };
keepDeployed(cg.recovered);                                // one that was cut off last time. Call keepDeployed(rs) in the onChange above too: one that ends later comes there
async function onCreateButton() {
  const d = await cg.deploy({ compiledContract, privateStateId: 'owner', initialPrivateState, args: [] }); // never throws
  if (d.contractAddress) keepAddress(d.contractAddress);    // also when the deployment pressed before was already done: its address
  if (!d.ok) return show(d.advice.text, d.acknowledge);
  room = d.contract;                                        // what join() gives: room.callTx.…
}
```

- The address, the signing key and the first private data are written on this device, encrypted, **before anything is sent**. A deployment that is cut off ends as "deployed (address)" or "not deployed" when the page is opened again. If it is deployed you can use it at once; if not, the key kept for it is removed.
- Pressing again without having heard the result does not make a second contract unnoticed: nothing is sent while it is being checked, and once it is deployed the next press is stopped once and tells you that address.
- **When `join` ends with `advice.kind: 'auto'`, there is nothing for the person to do.** It is one of two: the network cannot be reached now, or the deployment of that very contract from this device is still being checked. Keep the send button off, and call `join` again every few seconds, as `attached` in the code above does. The sentence says that it goes on by itself, so **your app has to make that call.** No `onChange` follows a join, so nothing else tells the page. An app that joins inside a button does the same: keep calling `join` while it is `auto`, and send nothing until it is `ok`. `joinAsNew` makes new data: when there was no connection it ends as `show`, and the person presses again. Only when it ends as `auto` (a deployment from this device is being checked) go on with `join`, as the code does.
- A deployment waits for the backup as well, and its address and signing key are in the backup before it goes. Where the person downloads a file, it goes only after the file that holds its address, signing key and first private data was saved. With that file and the code another device can go on, even if this one is lost right after. **What calls change after the deployment is in a file only once a new one is saved.**
- **Give each kind of contract its own `privateStateId`.** With the same one, an earlier deployment of the other kind stops this one and that contract's address is what you get. For a contract without private data leave out `privateStateId` and `initialPrivateState` and name the kind: `kind: 'token'`. `keepAddress` (saving the address, telling others) is your app's part. [More](START-DETAILS.en.md#deploying-a-contract).

## Limits you must know

1. **What changed after the last backup cannot be brought back when the device is lost.** In a store, or in a folder that is written by itself, every request that was sent is in it (but for one that went as `behind` because the store was down, and those sent while the person went on without a backup). In a file the person downloaded, nothing after it is. A restored device cannot always tell whether the backup it got is the newest one.
2. **Use one device at a time.** When the same backup is restored on two devices and both are used, their data goes separate ways and cannot be joined again. With a store of the app, or when both chose the same backup folder, only the device that restored last sends. When a sync program carries the folder, a device finds out once the other one's file has arrived. Once the old one has found out, it sends nothing even when the store cannot be reached; if it could not reach the store before that, it does not know, and may send.
3. **People who can use this device, and code on this site, can read the data and the recovery code.** When browser data is cleared, nothing is left but the backup. **If your app has a passphrase screen that opens the private data: this path has no place for a passphrase, so taking the screen away makes it that much weaker.** Read [what changes](START-DETAILS.en.md#an-app-with-a-passphrase-screen) before you do.
4. **Requests sent from another device are not known here.** What must not happen twice has to be stopped by the contract: one line, `once()`, in the circuit lets it land once, on whichever device that holds this person's secret it is pressed. Its maker ran this on a local devnet with one test wallet ([how](START-DETAILS.en.md#once-once-on-any-device)).
5. Call `joinAsNew()` only when the person pressed "I am new". Someone who took part before and pressed it by mistake should restore their backup file **before sending any request**: the data of the file takes its place. Once a request was sent, the two have gone separate ways. They cannot be joined, and pressing restore once more takes the data of the backup instead.
6. A cut during a deployment that does not go through `cg.deploy` (`deployContract`) is not guarded. **This version does not bring over data from the store your app used before.** On a device that has such data of a contract, joining it stops and says so. If your app chose the store's name, list it in `oldStores`; without that it is not always recognised ([An app that has users already](START-DETAILS.en.md#an-app-that-has-users-already)).

All other limits, the values decided for you and the test results are in [START-DETAILS.en.md](START-DETAILS.en.md).
