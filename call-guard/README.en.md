# call-guard (0.2.2)

> 한국어: [README.md](README.md)

A part for midnight-js 6. When a contract call of a Midnight app is cut off half way, it asks the chain when the app opens again and saves on the device what landed. When it cannot tell yet it waits, and rarely a person has to decide. You attach it to **an app built only by following the official guide**. One function starts it; your app makes a few parts of the page, such as the backup and restore buttons. There is no record yet of an app of another team that uses it.

**What goes wrong.** After a transaction was sent, the tab closes, the page reloads, the app crashes or the connection drops. Two things can then happen without any error.

- **State is lost.** The transaction is on the chain, but the device still holds the old private state (the app's secret values that exist only on this device). Later calls can keep failing. In a voting app, the vote can no longer be revealed.
- **The same thing lands twice.** The person never saw the result and pressed the button again.

**What it does.** Before sending, it writes the new state to the device, encrypted (this record is called the "journal"). When the app opens again after a cut, it asks the chain and then saves or drops that state. While it cannot tell yet, it waits; rarely it stops until a person decides. When someone is about to send the same request again on this device without knowing, it stops once and says so. There are cases it does not recognise ([Recognising the same request](#what-it-does-not-protect)).

**This version is not measured yet.** 0.2.2 fixes the defects that turned up while 0.2.1 was measured. Every test number here is from 0.2.1 or an earlier version.

**How far to trust it.** The goal is "the same protection as a well-written hand-made implementation, without writing it". 0.2.1 missed two lines of this test, so it still **fails** ([result](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT-0.2.1.md), Korean). One: state that was only on a lost device, with no backup, cannot be brought back. The other: the time to the next request in one cell. Four real apps with 0.2.1 added, cut on purpose on a local chain: 0 of 240 runs went wrong. The same apps as they were: 36 of 60. With 0.2.0, 1 run landed twice; that was fixed and the same plan was run again ([result](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/E1-RESULT.md), Korean). An earlier test, "does it protect better", **failed** too. Eight apps by AI developers who got only a plain task, with no word about cuts, **lost no state at all**. The real Lace wallet was attached on a local devnet only. More: [What was checked](#what-was-checked-and-what-was-not)

**What it does not protect.** Another device, cleared browser data, and an app that overwrites its own saved state. More: [What it does not protect](#what-it-does-not-protect)

**Start here:** [Install](#install) → [docs/START.en.md](docs/START.en.md) (30 lines of code). Your app also makes the parts of the page listed there: a box for the code, a restore form, several buttons

## Install

It is not on npm yet. Build a package file (tgz) from the repository and install that.

```sh
cp -r krkrk/call-guard /tmp/call-guard-build   # copy this folder of the repository (keeps your clone clean)
cd /tmp/call-guard-build
npm install                                    # build tools
npm pack --pack-destination /tmp               # writes /tmp/proof-kit-call-guard-0.2.2.tgz
cd <your DApp folder>
npm install /tmp/proof-kit-call-guard-0.2.2.tgz @midnightntwrk/midnight-js-level-private-state-provider@~6.0.0
```

- It runs in a web page and in Node only. A native app (Kotlin, Swift and the like, neither a web page nor Node) cannot use it.
- Needs Node 22.18 or later.
- It also uses `@midnightntwrk/midnight-js-contracts` ~6.0.0, `@midnightntwrk/midnight-js-protocol` ~6.0.0, `@midnightntwrk/midnight-js-types` ~6.0.0 and `@midnightntwrk/ledger-v9` ~1.0.2. If your app has them, those are used; if not, npm 7 or later installs them. An app whose `overrides` pin the ledger to 1.0.0 or 1.0.1 should go to 1.0.2: nothing lower was tested.
- `…level-private-state-provider` on the last line is the official private-state store. The start path below wraps it.
- Only midnight-js 6.0.0 was tested, so only 6.0.x is allowed. In an app that uses 6.1 or later npm stops and says that they do not fit. **midnight-js 2.x to 5.x is not supported. In an app on 4.x or 5.x npm installs it without a word** (the packages have other names, `@midnight-ntwrk/…`, so both SDKs lie side by side. Seen with 4.1.1; of 5.x only the names were checked). It does not work like that: move the app to 6.0 first.
- The `npm install` above also brings `level`, `memory-level` and `superjson`. Unpack the tgz by hand and they are missing, so the build stops.
- The file is named `proof-kit-call-guard`, but you import `@proof-kit/call-guard`.

## Attach it

For a browser app, use the start path (`@proof-kit/call-guard/start`). The stores, the password and the journal are chosen for you. You still decide where the backup goes, the `ttlSeconds`, and whether your `balanceTx` needs `onlyBalances` ([START](docs/START.en.md)). **This version is not for two kinds of app yet:**

- An app with **a passphrase screen** that opens the private data: the start path has no place for a passphrase ([what changes](docs/START-DETAILS.en.md#an-app-with-a-passphrase-screen)).
- An app whose **users already have private data from before**: it is not brought over ([details](docs/START-DETAILS.en.md#an-app-that-has-users-already)).

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';

let sending = false;
const cg = await startCallGuard({ providers, wallet, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, // settles cut-off requests
  onBackupNeeded: (need) => show(need.advice.text, onBackupButton), // without a backup the first request is not sent, and this sentence comes
  onChange: (rs) => { for (const r of rs) if (r.advice.kind === 'show') show(r.advice.text, r.acknowledge); // what became of one that had to wait, or "nothing sent yet"
    sendButton.disabled = sending || rs.some((r) => r.advice.kind === 'auto'); } });
for (const r of cg.recovered) show(r.advice.text, r.acknowledge);                              // news of what was cut off last time
const spec = { contractAddress, privateStateId: 'voter', compiledContract };
let voting = await cg.join(spec);                       // only opens the saved state
if (!voting.ok) show(voting.advice.text);               // e.g. this device holds no private data
while (!voting.ok && voting.advice.kind === 'auto') {   // no connection: once more every 5 seconds
  await new Promise((r) => setTimeout(r, 5_000)); voting = await cg.join(spec);
  if (!voting.ok && voting.advice.kind !== 'auto') show(voting.advice.text);
}
if (voting.ok) {
  sending = sendButton.disabled = true; show('Sending.');
  const r = await voting.contract.callTx.vote(choice);  // instead of submitCallTx; a failure is a result with r.ok false
  sending = false; sendButton.disabled = !r.ok && r.advice.kind === 'auto'; // while it is checked; onChange turns it on again
  show(r.ok ? 'Done.' : r.advice.text);                 // one sentence per failure
  if (r.ok && r.earlier) show(r.earlier.advice.text);   // what became of the request pressed before
}
async function onBackupButton() { const b = await cg.setUpBackup({ showCode, ask, saveFile }); show(b.advice.text); } // chooses the place of the backup and shows the recovery code
```

- `providers` are the midnight-js providers your app already makes. `show`, `sendButton` and `choice` are your code; `showCode`, `ask` and `saveFile` are in [START](docs/START.en.md), ready to copy. When `show` gets a second value, put an "OK" button beside the sentence that calls it: the same news then does not come back at the next start.
- A failed result has one `advice`: a sentence to show, or something the app can do by itself (look at the chain again). Mostly there is nothing for the person to choose. They do decide when the saved value changed meanwhile, when the data of two devices went separate ways, and when the backup store stays silent for long.
- When `sendAgain` is false, do not send the same request again. When it is true, it may be pressed again on this device. Rarely both can still land: when a transaction the wallet said it refused lands late (limit 21).
- `already-done` means the earlier request already landed. This one was not sent. Whoever wants one more presses once more.

The full code, with a failed start and a "first time here" button, is in [docs/START.en.md](docs/START.en.md).

Other ways:

- **Several calls in one transaction, a shielded coin to somebody else, deploying, replacing the key.** All on the start path: [docs/START-DETAILS.en.md](docs/START-DETAILS.en.md)
- **See it first, without a wallet.** One file shows a cut and the recovery: [docs/TRY.en.md](docs/TRY.en.md)
- **A Node app (server, script, CI).** The same start path over one folder: [docs/START-NODE.en.md](docs/START-NODE.en.md)
- **To choose the stores yourself.** Use the piece, `createCallGuard`: [docs/REFERENCE.en.md](docs/REFERENCE.en.md#adopting-it-with-the-real-sdk-node)

## What it does not protect

Please read this before you attach it. The numbered list is [docs/LIMITS.en.md](docs/LIMITS.en.md).

**Outside this device**
- It does not know what another device changed. With a `backupStore` in the app it notices that another device goes on once it has reached the store, and from then on does not send. Before that it does not know, and may send (limits 4 and 31). The same request pressed on another device can land as well (limit 27).
- Clearing the browser's data removes the private state and the journal together. A private window is cleared when it closes, and Safari may clear the storage of a site not used for a while.

**Recognising the same request**
- Only on this device, in this journal, with the same arguments. With a new random number or the time in the arguments, every press looks like another request (limit 27). The other way round, a value that comes through a witness and not as an argument is not compared: change only that, and it counts as the same request ([what to put into `requestId`](docs/START-DETAILS.en.md#a-name-for-the-request-requestid)).
- If the wallet answers "refused" and that transaction still lands more than 30 seconds later, it and a new transaction made since can both land (the same request pressed again on the same device is mostly the same transaction, so it is done once). You are told when that happens (limit 21).
- If something must not happen twice, make the contract refuse it too.

**What the app does**
- If the app reads a saved state and then overwrites it with a wrong value, it is not stopped (limit 24). Overwriting one it has not read is refused on the start path. Write a first value with `joinAsNew()`: it refuses when a state is there.
- It does not redo screen updates or notices that follow a save.
- A cut in the middle of deploying a contract is covered only when you deploy with `cg.deploy` of the start path.

**The password**
- The start path in a browser keeps the store's password on this device in plain text. It does not protect against other people using this device or other code on the same site (limit 20).

**Waiting**
- A call ends once its transaction is on the chain and saved. The times we measured are in [EVIDENCE](docs/EVIDENCE.en.md).
- When the proof server or the wallet does not answer for a minute, the person is told that nothing was sent yet and can cancel. A cancelled request is not sent. Where a server that pays also sends, there is no cancelling once the server has it. Nothing is cut off by itself (one line for the button: [START](docs/START.en.md), limit 8).
- While the result of a sent request is unknown, the next request on the same state waits: up to the transaction's lifetime (10 minutes by default on the start path) plus 2 minutes, about 12 in all. It is measured in chain time, so it can take some tens of seconds more. Without a connection to the chain, it waits until there is one.
- Rarely, the app cannot decide: only part of the transaction landed, or the saved value changed meanwhile. It removes nothing and stops, and the next request on that state stops too until somebody decides (on the start path the "OK" beside the sentence, elsewhere the app's operator) ([how](docs/REFERENCE.en.md#the-9-outcomes)).

### Backup

<!-- BACKUP-START-PATH: when backup joins the start path, change the text between the marks; also the same mark in README.md and item 2 of "What it does not protect" in docs/START.en.md. -->
On the start path **the first request goes only once a backup is ready.** The person presses a button once and writes the recovery code down. With a store of your app or a chosen folder a request is then in the backup before the wallet gets it, but for one that went as `behind` because the store was down, and those sent while the person goes on without a backup. With files saved by hand that holds for deployments, payments (`cg.transfer`) and the like only; what an ordinary call changed is in none until a new file is made, and is lost with the device before that. The backup goes to a store of your app, a folder the person chose, or a file they download. Wherever it is, it is encrypted and opens with the recovery code only. call-guard uploads nothing by itself.

- **What cannot be brought back:** what was never backed up, and what went without being in the backup: with a downloaded file, everything after it; with a store that was down, the requests that went as `behind`.
- **A finished request is recognised in a browser only.** Read "already done" from the chain or from the private state, not from `localStorage` of the app (limit 38).
- **To have only a notice, as before,** write `backup: 'remind'`. With neither, it does not start and says `app-config`.
- Backup first was tested on a fake chain, in Chromium and Firefox. With the real Lace wallet on a local devnet, all 5 restores on a new device brought the data back ([details](docs/START.en.md#backup)).
<!-- /BACKUP-START-PATH -->

## What was checked, and what was not

Every test cuts calls on purpose. No real user is recorded as having lost state, and how often it happens is unknown. A wallet that never answers is recorded on mainnet (one operator, 77 times, none landed; limit 1).

**Results against us**

| Question | Result |
|---|---|
| Is it better than the best implementation written with official features only? (0.1.1-rc2) | **FAILED.** Better in 0 cases (3 were needed). Worse in 8: a person had to step in in 1 (fake chain), and the next call came later in 7 (local chain) ([result](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md), Korean) |
| Eight apps by AI developers who got only a plain task | In 60 cut runs whose transaction landed, **0 apps lost state**; 2 apps landed something twice, once each. The raw data is outside the repository, which holds the totals only ([record](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/CRITERIA-V5-PROPOSAL.md), Korean). None of the 8 used the midnight-js store, so this says nothing about apps that do. Human developers were not measured |
| Second independent acceptance round (rc3 candidate) | **It did not pass as a whole.** When the app overwrote a saved state, 10 of 10 were lost (limit 24), and it hung on a wallet that never answers. The hang was fixed later, but only the fixer has checked it ([result](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md), Korean) |

**What was confirmed**

| Question | Result |
|---|---|
| Does the problem happen when calls are cut on purpose? (without call-guard, 4 public apps, local chain) | 126 of 240 cut runs of the apps as they are went wrong. In 102 of them something landed twice. A program pressed, playing a person who presses again soon when no result shows. It does not say how often real people meet this. Of the 102 only the total is kept ([record](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/COMPLETION-CRITERIA-V2.md), Korean) |
| Four real apps with call-guard added, cut on purpose (0.2.1, local chain) | 0 of 240 runs wrong. The apps as they were: 36 of 60. With 0.2.0, 1 run landed twice; that was fixed and the same plan was run again. AI developers added it |
| Real Lace 2.5.3 (0.2.1, local chain) | 40 rounds of eight scenes that cut and reopen: lost, landed twice, stopped without a word: 0. The test with presses in two tabs at once did not pass (limit 39) |
| Start path, local chain, Node (rc3 candidate) | 5 of 5 cut calls saved, in the same acceptance round |
| The same request after a reload, a locked wallet (rc3 candidate, local chain, Node, test wallet) | 0 unwanted double landings in 35 runs. Run by the people who wrote the fix |
| Public test network Preview (0.1.0-rc4, before the start path) | Of 12 cut runs, 10 saved and 2 dropped (their transactions never landed). 0 wrong saves |

**Not done yet**

- "The same protection as a well-written hand-made implementation" is not shown yet (the test above failed). We do not claim "better than hand-written".
- Running it with the real Lace wallet on Preview or mainnet (limit 2; on a local devnet it did run). Safari. On Firefox and WebKitGTK only some scenes ran, on a fake chain ([EVIDENCE](docs/EVIDENCE.en.md)).
- Any record from real people using it.

All tables, log files, and what we do not claim: [docs/EVIDENCE.en.md](docs/EVIDENCE.en.md)

## When you do not need it

- **The private state can be computed again.** If a master secret and public chain values give it back, do that. It is better.
- **All state is on the chain, and the same request landing twice does no harm.** There is nothing to lose and nothing to double.
- **If the official SDK adds this**, use the official feature. midnight-js [#807](https://github.com/midnightntwrk/midnight-js/issues/807) is about the same problem.

Quick questions to decide: [docs/WHEN-NOT.md](docs/WHEN-NOT.md) (Korean)

## Further reading

| Document | When |
|---|---|
| [docs/START.en.md](docs/START.en.md) | Attaching the start path: full code, what it decides for you, what it protects and what not |
| [docs/TRY.en.md](docs/TRY.en.md) | Trying it first without a wallet or proof server |
| [docs/REFERENCE.en.md](docs/REFERENCE.en.md) | API, the 9 results, the advice codes, upgrading your app, several accounts |
| [docs/LIMITS.en.md](docs/LIMITS.en.md) | The numbered limits |
| [docs/EVIDENCE.en.md](docs/EVIDENCE.en.md) | Test results, comparisons, what we do not claim |
| [docs/TOOLS.en.md](docs/TOOLS.en.md) | Store (vault), backup (portable), diagnostics (doctor), source check (audit), loss tester (lab) |
| [DESIGN.md](DESIGN.md), [docs/INVARIANTS.md](docs/INVARIANTS.md) | Design and the rules it keeps (Korean) |
| [docs/CHANGES.md](docs/CHANGES.md) | What changed (Korean) |

If something goes wrong, run the diagnostics in your app folder. It only reads: `CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <journal folder>` (on Node, with the file journal). With `startCallGuardNode` that folder is `<dir>/<name>-call-guard@<network>/journal` (deployments are beside it in `deploys`, transfers in `payments`)
