# Getting started with call-guard: the default path, nothing to choose

> 한국어: [START.md](START.md) · Details and every limit: [START-DETAILS.en.md](START-DETAILS.en.md)

For a Midnight browser DApp built by following the official guide. You attach one function, and then:

- When a tab is closed or killed in the middle of a request, the next start reads the chain and saves the private data.
- When a request whose result nobody heard is pressed again, it is stopped once and says so. It is not sent twice without knowing.
- A device that holds no private data does not quietly start over.
- When the device is lost, **a backup file and its recovery code** bring the data back on another one.

The aim is the **same** protection as a well-written hand-made implementation, without writing it. Not "better", and "the same" is not shown yet. On the fake chain 0.1.1-rc3 **failed** it ([result](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT-R2-LAB.md), Korean): 3 of 165 cells. Two are fixed in rc4; one (state that was only on a lost device, no backup) cannot be fixed. rc4 was not yet measured when this package was made. The other evidence is [our own tests](START-DETAILS.en.md#tests).

## The code (29 lines)

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';
let joined = false, sending = false, checking = false;
const button = () => { sendButton.disabled = !joined || sending || checking; }; // off only while sending, while checking, and when not joined
const cg = await startCallGuard({ providers, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, onBackup: (a) => backupNotice(a?.text),
  onChange: (rs) => { for (const r of rs) if (r.advice.kind === 'show') show(r.advice.text, r.acknowledge); // what became of a request that had to wait; once for each
    cancelButton.onclick = rs.find((r) => r.cancel)?.cancel ?? null; cancelButton.hidden = !cancelButton.onclick; // seen only while a request that was not sent yet takes long
    checking = rs.some((r) => r.advice.kind === 'auto'); button(); } }) // nothing is being checked any more: the button is back
  .catch((e) => { show(e.advice?.text ?? String(e)); throw e; }); // cannot start, e.g. the wallet is locked
for (const r of cg.recovered) show(r.advice.text, r.acknowledge); // one sentence per request cut off last time. Keep one that has a second value until "OK" is pressed, and newer ones below it
const spec = { contractAddress, privateStateId: 'voter', compiledContract };
let voting = await cg.join(spec); joined = voting.ok; button(); if (!voting.ok) show(voting.advice.text); // with the private data stored here. None: "… restore your backup file first …"
async function vote(choice: number) {
  if (!voting.ok) return;
  sending = true; button(); show('Sending. Approve it in your wallet when it asks.');
  const r = await voting.contract.callTx.vote(choice);      // instead of submitCallTx; never throws
  sending = false; checking = !r.ok && r.advice.kind === 'auto'; button(); // on whenever pressing something else is fine
  if (!r.ok) return show(r.advice.text);                    // one sentence per result
  show(r.earlier ? `Done. ${r.earlier.advice.text}` : 'Done.'); // earlier: what became of the one pressed before
  return r.result;                                          // on chain and saved
}
async function onBackupButton() { const b = await cg.makeBackup(); show(b.advice.text); if (b.ok) { saveFile(b.file); showCode(b.code); } }
async function onRestoreButton(file: File, code: string) {
  const b = await cg.restoreBackup(file, code); show(b.advice.text);
  voting = await cg.join(spec); joined = voting.ok; button(); if (b.ok && !voting.ok) show(voting.advice.text);
}
async function onNewParticipantButton() {                   // only when the person pressed "I am new"
  voting = await cg.joinAsNew(spec, freshPrivateState()); joined = voting.ok; button();
  show(voting.ok ? 'You have joined. Make a backup file now.' : voting.advice.text);
}
```

**What your app already has:** `providers` (the midnight-js providers as they are), `INDEXER_GRAPHQL_URL` (the http address you give `indexerPublicDataProvider`), `contractAddress`, `compiledContract`, `freshPrivateState()` (the first private data), `sendButton`, `cancelButton` (start it `hidden`: it shows only when it is needed).

**What to put on the page:**

| Name | What |
|---|---|
| `show(sentence, seen?)` | one sentence for the person; a new one may take the place of the last. **When there is a second value**, put an "OK" button beside the sentence that calls it and takes the sentence away. **Keep this sentence until OK is pressed and show newer ones below it.** It is news of a request that was cut off, whether it landed or not, and it comes back at every start until OK is pressed. When a new request succeeds (`ok: true`), clear these sentences from the screen: what is still to be seen comes again at the next start |
| `backupNotice(sentence)` | the sentence beside the backup button; clear it on `undefined` |
| `showCode(code)` | the recovery code. **On the screen only**: never in a log, never to a server. Have people write it down together with the file's name |
| the restore form | a file input (`<input type="file">`) and a field for the code (`<input autocomplete="off">`: without it the browser keeps the typed code on disk). It must be reachable when `join` failed, too |
| `saveFile(file)` | a download. You can use this as it is: |

```ts
function saveFile(file: File) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
```

## Reading a result

- `ok: true`: done. `ok: false`: there is always exactly one `advice`. Show `advice.text` as it is; there is nothing to choose.
- The same request may be sent again only when `sendAgain` is true. The app must not send it again by itself.
- **News of a cut-off request says when it was pressed**, for example "… (the request of 15:12:07)". When there are several, the oldest comes first and the newest last.
- **A request the contract refused is not to be sent again** (`contract-refused`): an `assert` in the circuit stopped it, and pressing the same thing again ends the same way. The button stays on, so something else can be chosen.
- **What became of a request that ended with "being checked" comes through `onChange`:** it landed, it did not, or the wallet refused it late. It is said once, and when nothing is being checked any more the button comes back. No reload is needed.
- **When the proof or the wallet does not answer for a minute**, `onChange` says "Nothing has been sent yet" and `cancelButton` shows. Once it is pressed, that request **is never sent, even if the answer comes later**, and the person can press again at once. Nothing is cut off by itself: a proof can take minutes.
- **What a cut-off request returned is not lost either.** If you need the circuit's value, read `result` off the row in `cg.recovered` or `onChange`, or off `earlier` ([details](START-DETAILS.en.md#what-the-circuit-returned)).
- **`earlier` is news of the request pressed before.** For example: the wallet refused a request late and the person presses something else. The refused one is **not sent**, only the new one is, and the result says so. A refused request goes on only when that same request is pressed again.
- You can switch on `advice.code` to use your own words ([the codes](START-DETAILS.en.md#advicecode)).

## Backup

- **One file holds everything:** the private data of the account in use, contract signing keys and requests that are not finished. It can be made in the middle of a request; the device that restores it asks the chain and finishes that request.
- **Files and codes are separate for each wallet account.** A file holds the data of the account connected now, and no other. Another account on the same device needs a file of its own, and its code is different. Within one account every press of the backup button gives the same code, and a new device goes on with the code it was restored with.
- **Files whose names have the same four characters open with the same code.** For example `my-dapp-7QK2-2026-12-23-0915.cgbackup`. The characters do not tell which account it is. Whoever has both the file and the code can use the private data and the signing keys, so have people keep them in different places.
- **`backupNotice` says only whether a file with all of the present data was made.** A sentence comes after the first participation and whenever the data changed, and goes away when a file is made. Whether the person saved that file is not known. So put `makeBackup()` on a button and never call it by itself.
- **Automatic backup (optional, Chrome and Edge):** call `await cg.keepBackup()` from a button and the person chooses one file; from then on it is written again whenever the data changes and before a request goes to the wallet. It is off at first. Show `advice.text` and `code` as with `makeBackup()`. A file in a synced folder stays when the device is lost. In other browsers `cg.autoBackup()` is `'unavailable'`: hide the button and keep the backup button ([more](START-DETAILS.en.md#automatic-backup)).
- It never overwrites newer data. Choosing the saved file again on the same device is a way to check that file and code work together.

## If your app deploys contracts

Only for apps whose users create a new contract (open a room, start a fundraiser). Use `cg.deploy` instead of `deployContract`. With the plain SDK, when the tab closes in the middle of a deployment, the contract is on chain but **its maintenance signing key, the first private data and the address** are not on this device.

```ts
const keepDeployed = (rs: typeof cg.recovered) => { for (const r of rs) if (r.deployment?.onChain) keepAddress(r.deployment.contractAddress); };
keepDeployed(cg.recovered);                                // one that was cut off last time. Call keepDeployed(rs) in the onChange above too: one that ends later comes there
async function onCreateButton() {
  const d = await cg.deploy({ compiledContract, privateStateId: 'owner', initialPrivateState, args: [] }); // never throws
  if (d.contractAddress) keepAddress(d.contractAddress);    // also when the deployment pressed before was already done: its address
  if (!d.ok) return show(d.advice.text);
  room = d.contract;                                        // what join() gives: room.callTx.…
}
```

- The address, the signing key and the first private data are written on this device, encrypted, **before anything is sent**. A deployment that is cut off ends as "deployed (address)" or "not deployed" when the page is opened again. If it is deployed you can use it at once; if not, the key kept for it is removed.
- Pressing again without having heard the result does not make a second contract unnoticed: nothing is sent while it is being checked, and once it is deployed the next press is stopped once and tells you that address.
- A deployment on its way is in the backup file too. **Give each kind of contract its own `privateStateId`.** With the same one, an earlier deployment of the other kind stops this one and that contract's address is what you get. For a contract without private data leave out `privateStateId` and `initialPrivateState` and name the kind: `kind: 'token'`. `keepAddress` (saving the address, telling others) is your app's part. More: [START-DETAILS.en.md](START-DETAILS.en.md#deploying-a-contract).

## Limits you must know

1. **What changed after the last backup file, and data that was never backed up, cannot be brought back when the device is lost.** A restored device cannot always tell whether the file it got is the newest one (the file name has the date and time).
2. **Use one device at a time.** When the same backup is restored on two devices and both are used, their data goes separate ways and cannot be joined again.
3. **People who can use this device, and code on this site, can read the data and the recovery code.** When browser data is cleared, nothing is left but the backup file.
4. **Requests sent from another device are not known here.** What must not happen twice has to be stopped by the contract: one line, `once()`, in the circuit lets it land once, whatever device it is pressed on ([how](START-DETAILS.en.md#once-once-on-any-device)).
5. Call `joinAsNew()` only when the person pressed "I am new". Someone who took part before and pressed it by mistake should restore their backup file **before sending any request**: the data of the file takes its place. Once a request was sent, the two have gone separate ways and cannot be joined.
6. A cut during a deployment that does not go through `cg.deploy` (`deployContract`) is not guarded. Older data in another store is not moved.

All other limits, the values decided for you and the test results are in [START-DETAILS.en.md](START-DETAILS.en.md).
