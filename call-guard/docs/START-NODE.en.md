# Starting in a Node app: servers, scripts, CI

> 한국어: [START-NODE.md](START-NODE.md) · Browser apps: [START.en.md](START.en.md) · The fields of a result and all limits: [START-DETAILS.en.md](START-DETAILS.en.md)

It is the same code as the browser's start path. Two things differ. What a browser keeps is in **one folder** here, and the "person" who keeps the code is **the operator** of the app.

## The code

```ts
import { startCallGuardNode } from '@proof-kit/call-guard/start/node';
const cg = await startCallGuardNode({ providers, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL,
  dir: './data',                            // open requests, private states and authority keys, locked. On a disk that stays when the app is deployed again
  password: process.env.STORE_PASSWORD!,    // what locks dir. 16 characters or more; it cannot be changed
  recoveryCode: process.env.RECOVERY_CODE,  // made once with `npx call-guard code`. The backups are locked with it
  backupDir: process.env.BACKUP_DIR,        // another disk or a share. Or backupStore (S3, a database)
  onChange: (rs) => { for (const r of rs) if (r.advice.kind === 'show') log(r.advice.text); }, // how a request that was "being checked" ended. Once for each
}).catch((e) => { log(e.advice?.text ?? String(e)); throw e; }); // it cannot start: the wallet is locked, the password is another one
for (const r of cg.recovered) log(r.advice.text); // one sentence for each request that was cut off last time
const spec = { contractAddress, privateStateId: 'voter', compiledContract };
let voting = process.argv.includes('--new') ? await cg.joinAsNew(spec, freshPrivateState()) : await cg.join(spec); // --new: the very first time only
if (!voting.ok) log(voting.advice.text);
while (!voting.ok && voting.advice.kind === 'auto') {    // no connection: once more every 5 seconds until it is back
  await new Promise((r) => setTimeout(r, 5_000)); voting = await cg.join(spec);
  if (!voting.ok && voting.advice.kind !== 'auto') log(voting.advice.text);
}
if (!voting.ok) { await cg.close(); throw new Error(voting.advice.code); }
const { contract } = voting;
async function vote(choice: number) {
  const r = await contract.callTx.vote(choice);            // instead of submitCallTx. A failure is a result with r.ok false
  log(r.ok ? 'Done.' : r.advice.text);
  return r;                                                // code that calls it again by itself: see "Code that tries again" below
}
```

Started while the network cannot be reached, it writes one sentence and waits until it is back. For a script that must not wait for ever, limit the rounds of the `while`. With `--new` and no connection it ends with nothing made: start it again.

`providers` (your midnight-js providers as they are), `INDEXER_GRAPHQL_URL`, `contractAddress`, `compiledContract`, `freshPrivateState()` (the first private data) and `log` are the app's. Sentences come in Korean when this computer's language is Korean, else in English; give `lang: 'en'` (or `'ko'`) to fix it.

When the wallet SDK pays inside this program, wrap the `balanceTx` of your `walletProvider` in `onlyBalances(…)` (from `@proof-kit/call-guard/start/node`). It says "this only pays, it never sends". **It has to be the outermost wrapper:** wrap the very `balanceTx` that `providers.walletProvider` has. Around a function that you hand to something like midnight-js's `createLedger9WalletProvider` the mark is lost. Without the mark the console says `CALL_GUARD_MAY_SEND`. Without it, a request whose program died while it was being paid for counts as one that may have been sent, and the next one waits until its validity + 2 minutes are over. Do not wrap it when a server that pays also sends the transaction (I460).

## Once, at the beginning

1. Make a recovery code with `npx call-guard code` and put it in your secret store. **Not where the backups are.** Whoever has the code and the backups can read everything.
2. Choose `STORE_PASSWORD` and put it in the secret store. If it is too short or too simple, the start says so.
3. Give `BACKUP_DIR` a folder on **another disk** than `dir`. Inside `dir` it does not start. When it looks like the same disk it warns at every start (`CALL_GUARD_SAME_DISK`; this is also what you see when a share is not mounted).
4. Start with `--new` only when you take part in the contract for the first time. A state that is there already is not written over; it is joined.

For a tool you start by hand at a terminal you can leave `recoveryCode` out. The first start shows a code once, asks for four letters of it, and takes it off the screen. With no terminal to ask at, it says so and does not start.

## What is kept

- When the process dies, the next start looks at the chain and saves or drops the request that was cut off. While it cannot tell yet it waits, and rarely an operator has to decide.
- A request whose result nobody heard is stopped once when it is made again, and says so (`already-done`).
- No request is sent before a backup is in `backupDir` (unless the app wrote `backup: 'remind'`). It prepares that by itself, without asking. Each `dir` has one file of its own in that folder and only reads the others, so several machines, or a sync program between them, do not write over each other's backup (I290). The exception is a `dir` that is a copy of another one: both write to the same file at first, and the last backup of one can be lost ([limit 29](LIMITS.en.md)). The file of a machine that is not used any more is not removed by itself.
- Deployments (`cg.deploy`), replacing the authority key (`replaceAuthority`), payments (`transfer`), and several steps (`steps`) are the same as in the browser: see [START-DETAILS](START-DETAILS.en.md).

## Code that tries again

A program calls again by itself only when `r.sendAgain` is true **and there is no `r.advice.first`**. Wait longer each time, and after a few times that end the same way stop and log `r.advice.text`. When `sendAgain` is false, do not call again: `onChange` says what became of a request that is being checked (`r.advice.kind` is `auto`). Code that always tries again hears "it is done already" and then sends one more.

With `first`, something else has to happen before. Until then the answer is the same, however often you call.

| `r.advice.first` | What comes first |
|---|---|
| `backup` | call `cg.setUpBackup()`, and make the request again when that is `ok`. When it answers that the backup is gone, make sure that no other machine was used meanwhile, and call it once more |
| `takeOver` | another machine goes on. Call `cg.takeOver()` only when this one is to go on; from then on the other one stops. **Never put it into the start of your app**: two machines would take it from each other |
| `wallet` | unlock or connect the wallet, set its account or network, approve, or top up DUST or tokens |
| `space` | free some space on the disk of `dir` |
| `person` | somebody reads the sentence and decides |

**Several jobs at the same moment.** On one private state requests go one at a time. One process may make several `callTx`, `batch` and `steps` calls at once: they stand in line in the order they came, and each gets its own result. When the one at the front takes more than 2 minutes, those behind it wait no longer and end with `previous-call-open` and `sendAgain: true`. The same goes while a request of another process is under way. Nothing was sent, so call again by the rules above. `previous-call-open` with `sendAgain: false` means that **this very request** is under way already: whoever called first gets the result. Two `callTx` with the same circuit and arguments count as the same request; if they are different jobs, give `steps` the number of each. Deployments do not stand in line: of two with the same `privateStateId` (or `kind`, without one) only one goes, so give each a name of its own (I761).

Where a sentence says "press again", make the request again; where it says "reload this page", start the app again.

### When the same job is delivered again

A server that takes jobs from a queue calls `steps` with the number of the job, also when it has one step only. When the process dies after the result came and before "done" was written, the queue delivers the job again. Then `steps` sends nothing and gives the stored result. `callTxWith({ requestId: job.id })` sends a second one there: a `requestId` is the same request only until its result was told.

```ts
// recipe: job-again
async function pay(job: { id: string; choice: number }) { // called by the queue; the same job can come more than once
  const r = await contract.steps(job.id, { pay: (c) => c.callTx.vote(job.choice) });
  if (r.ok) await jobDone(job.id, r.results[0].result);    // write "done" into your own database
  return r;                                                // not ok: call again by the rules above
}
```

The name of a job that is done is kept, so give every job a number of its own.

## Good to know

- **A new machine.** With an empty `dir` and the same `RECOVERY_CODE` and `BACKUP_DIR` it goes on by itself from the newest backup that can be read. When a backup file beside it cannot be read, each start names that file in a warning (`CALL_GUARD_BACKUP`), and the first request stops once with `backup-gap`. That file can be a newer one: if another device was used, look at the file first; if not, make the request again. You are not asked after that. If the file can be read later and is newer, requests stop with `changed-elsewhere` and `cg.takeOver()` brings it here. When no backup can be read at all, the same warning comes and `join` ends with `state-missing`: try to bring that file back before you start with `--new` (I760). It does not matter if `BACKUP_DIR` was empty at the first start: a `dir` that has no data and no request yet is still a new machine, so each start looks again and goes on from the backup once it is there (I860). A `dir` that was in use before never takes over by itself: if another machine went on, requests stop with `changed-elsewhere`, and `cg.takeOver()` goes on here. After `restoreBackup(file, code)` with a file from `makeBackup()`, or a start from the backup of a device that has left that place, the first request stops once with `backup-gap`: check that it was not made after the backup, then call it again (I273). Nobody asks when `BACKUP_DIR` itself was copied: a copy is byte for byte the original, so when it was made cannot be told. Stop the old machine first, then copy. With a copy made earlier the new machine does not know the requests made after it, and the same request can go twice.
- **Several processes** of one computer may share a `dir` (`worker_threads` too). Different computers must not share it. Use one wallet account on one machine at a time.
- **A Node app that is in use already.** This version does not bring over the old state, authority key or journal. When midnight-js's `midnight-level-db`, or a folder you list in `oldStores`, is in `dir`, one level below it, or where the program was started, and holds data of this contract, `join()` and `joinAsNew()` stop and name the folder. Data of another contract stops nobody. The folder is copied to the folder for temporary files, and only the names of its rows are read there. Nothing is written or sent for this contract, so the older version of the app still works. Only when that data may certainly stay unused, put its name in `startAsNewBeside` ([more](START-DETAILS.en.md#an-app-that-has-users-already)).
- **Time.** Each request writes one backup and waits for it. With a fake wallet a request took 0.4 to 0.8 s on the machine it was tested on (without proving and blocks), and 2 to 3 s when other processes sent requests in the same `dir` too. `steps` and payments that are done are kept and add up: on a busy machine, where a request took 2.7 s, 300 of them made the first request in five minutes take 11 to 12 s, the next ones 4 s, and the start of the program 21 s. The makers measured this before the freeze and no log of these numbers is kept: take them for the rough size only.
- **A program that ends** calls `await cg.close()` last. It finishes the backup that is being written, and notes that the results were heard. A program that ends without it is not stopped at the same request for ever (I722). When it ends by itself or by `process.exit(0)`, its results count as heard. When it fails right after a result (an error that is thrown, `process.exit(1)`), nobody can know whether it used that result: the same request is stopped once in the next run (`already-done`), and the run after that sends it. A process that is killed (`SIGKILL`) can note nothing, so nothing counts as heard.
- **The same row of `cg.recovered` can come again at every start.** It is news of a request whose result nobody heard. It goes when the same request is called again (stopped once, and told), or when a person has read it and you call the `acknowledge()` of that row. Do not call it by itself because the row was logged: a program that repeats a job it was cut off in would then send the same request once more without being stopped.
- **When the backup place cannot be reached** the start warns (`CALL_GUARD_BACKUP`) and the first request tries again. If it still cannot be reached the request is not sent: `backup-first` without `first`, so make it again a little later. The same goes when the folder that holds `backupDir` is missing: the app starts, makes nothing in its place, and requests that wait for a backup are not sent until it is back. The same goes for a `backupDir` that this device has put its backup into and that is now missing or empty: the empty place of a share that is not mounted looks just like that. So nothing is made or written there, a warning says so, and the app goes on when the backup is back. If the place for backups really was changed or emptied, give **a folder with another name** as `backupDir` and start the app again. That folder is made if it is not there, and a warning says that it was made.
- **A lost password or code** cannot be replaced by anybody. With the password lost, start a new `dir` with the code. With the code lost, this `dir` is the only copy. When changing `dir` is hard, call `e.setAside()` of the error once and start again: the app begins in a new folder inside the same `dir` and leaves the old one as it is. The same goes for a network that was made anew under its old name. It never happens by itself.
- **When a file in `dir` is damaged**, the same data is in two places (`level` and `copies`), so the damaged one is filled again from the other and the app goes on. The damaged folder is kept beside as `….damaged-<time>`, and the console says so (`CALL_GUARD_DAMAGED`). Look at the disk then. Only when neither can be read does the app not start, and the error has `setAside()`.
- **Data of a call-guard before 0.2.0** cannot be read: the app does not start and names the folder. It looks for `<name>-call-guard` in `dir`, in the folders right inside it, and where the program was started. If the data was kept anywhere else, it cannot know, and starts afresh.
- **When a sentence says "OK"**, that means the `acknowledge()` of that result.
- For data you can lose, write `backup: 'remind'`. Requests then go without a backup.
- For the pieces alone see [`createCallGuard` in REFERENCE](REFERENCE.en.md#node). They have no deployments, key replacement, payments, steps or backup-first.
