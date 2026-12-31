# A store for the backups: `backupStore`

[한국어](BACKUP-STORE.md) · [Back to Getting started](START.en.md#backup)

If your app has a server, use this. The sealed backup is uploaded by itself, so people only write down **the recovery code**: no file to choose or download, in every browser. A Node app can give a folder as `backupDir` instead of this code ([START-NODE](START-NODE.en.md)). Without a server you do not need this page: Chrome and Edge write into a folder the person chose by themselves, and elsewhere the person downloads a file.

## Adding it to your app

```ts
import { startCallGuard, type BackupStore } from '@proof-kit/call-guard/start';
const at = (id: string) => `/backup/${id}`; // on the app's own origin: on another one every write is two round trips
const answer = (r: Response) => { if (!r.ok) throw new Error(`backup store: ${r.status}`); return r; }; // a throw counts as "could not be reached"
const backupStore: BackupStore = {
  async get(id) {
    const r = await fetch(at(id), { cache: 'no-store' });
    if (r.status === 404) return null; // nothing was stored under this code
    return { text: await answer(r).text(), version: r.headers.get('etag') ?? undefined };
  },
  async put(id, text, { ifVersion } = {}) {
    const r = await fetch(at(id), { method: 'PUT', body: text, headers: ifVersion ? { 'If-Match': ifVersion } : { 'If-None-Match': '*' } });
    if (r.status === 412) return { ok: false, conflict: true }; // another device wrote in between
    return { ok: true, version: answer(r).headers.get('etag') ?? undefined };
  },
  async delete(id, { ifVersion } = {}) {
    const r = await fetch(at(id), { method: 'DELETE', headers: ifVersion ? { 'If-Match': ifVersion } : {} });
    if (r.status === 412) return { ok: false, conflict: true }; // another device wrote it in between
    answer(r); return { ok: true };
  },
};
const cg = await startCallGuard({ providers, wallet, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, backupStore, onBackupNeeded, onBackup });
```

`onBackupNeeded` and the backup button are those of [Getting started](START.en.md). call-guard does the rest: when to upload, what goes in, and whether another device wrote.

## The server

Copy [`examples/backup-store.mjs`](../examples/backup-store.mjs). It needs nothing but Node and has 53 lines.

```sh
DIR=./backups PORT=8787 ORIGIN=https://my-dapp.example node backup-store.mjs
```

If you write your own, keep to this.

| Rule | Why |
|---|---|
| If `If-Match` is another one, answer 412 and **write nothing**. No other write may come between the comparison and the write | Two devices that write at once: the late one would erase the newer backup |
| With `If-None-Match: *`, write only if nothing is there | The same |
| Deleting, too: if `If-Match` is another one, answer 412 and delete nothing | The delete button of the old device would delete the backup of the new one |
| Take only ids of 52 characters out of `0-9a-hjkmnp-tv-z` | So that it is no file host for any name |
| No list of what is stored. Keep the ids out of your access logs too | Whoever knows an id can fetch, replace and delete the backup there |
| Limit the size (4 MB in the example) and the requests of one address (120 a minute) | Slows down whoever wants to fill the disk. Payments and `steps` that are done stay in the backup, about 2 KB each. Raise the size if your states are large or one person pays more than a thousand times. **The backup of a request is about three times the state** (it holds the state as it is and as it will be). So a limit of 4 MB is reached with a private state of about 1.4 MB. Above the limit the backup is not taken, and then no request goes out either ([below](#above-the-size-limit)) |
| Answer with `Cache-Control: no-store` | So that nothing on the way gives out an old backup |

One request is two writes: one right before it is sent, and one about a second after its result was told. The second only leaves the finished request out, so when it fails nobody is told and it is tried again.

**`version` is required (I209).** If `get()` gives none, or `put()` writes although `ifVersion` is another one, the first backup stops with `app-config` and no request is sent; the result's `error` says why. In such a store one of two backups written at the same moment is lost and nobody is told. When the store is on another address than the app, the server has to send `Access-Control-Expose-Headers: ETag`, or the browser cannot read the `ETag`. The answer of `put()` may leave `version` out: `get()` is asked then. Restoring a backup that is already there works without it. To check this the same text is sent once more: once when a new place is made and once in each page. 412 is the right answer to it.

## This code alone is everything

- **Whoever knows the recovery code can fetch the backup and open it**, and use the data and the signing keys. Tell people never to enter the code on another site. The sentence `setUpBackup()` gives says so.
- A backup in a file opens only with both, the file and the code, and so the person is told to keep them in different places. With a store there is no "different place".
- If a code leaks, take the data as leaked. There is no way to change to a new code.

## What the server sees and what it does not

- **Not the content.** The code, the wallet account, the contract addresses and the private data are not uploaded, or only sealed. The id is computed from the code one way only: the code cannot be found from it.
- **When it was written, and from which internet address.** It is written right before a request is sent, so that moment can be matched with the transactions on chain. That is enough to guess who did what.
- **So for an app where privacy matters most, prefer the browser's file (`setUpBackup({ with: 'window' })`, Chrome and Edge) to a store.** That file does not leave the device.
- **The store need not be trusted with the content. It has to be trusted for being up to date.** If it gives out an old backup, a new device cannot tell. The device in use can, and writes the new one again.
- It may also delete the backup or not give it out. The data on this device is unchanged. But when a backup that was there is gone, nobody can tell whether another device went on with it, so nothing is sent and the person is asked: "There is no backup of this device in the app's store, so nothing is sent from this device. …" One press of the backup button uploads it again and goes on.

## When the store cannot be reached

| When | What happens | What the person is told |
|---|---|---|
| Setting up the backup | It is not ready. No other way is taken by itself | "The app's backup store could not be reached, so the backup is not ready. Please try again, or save a backup file instead." |
| Requests, deployments, replacing a signing key, payments, steps (I248) | Waits up to 10 seconds for an answer and **does not send**. The wallet's window is not opened either (unless the store goes down while it is open) | "This request was not sent, because the backup could not be saved first. Please press again in a little while. If this goes on, press the backup button and choose another way." |
| The app wrote `strict: false`, and it is not the first request of its contract | Waits 4 seconds at most and sends. The result has `backup: 'behind'`. It is uploaded again by itself: after 30 seconds and then less and less often, when the internet is back, when the page is looked at again. A deployment, a payment, a key replacement and steps (`steps`) still wait | The notice stays: "The last change is not in the backup yet. …" |
| Restoring | Nothing is changed | Not reached and nothing under this code are different sentences |

**When the store stays away** the person presses the backup button (`setUpBackup(screen)`). `ask` is called once: closing it waits, 1 saves a backup file, 2 goes on without a backup. 2 ends by itself once the store is back and has taken a backup. After 1 the backup button brings the backups back to the store. An app that gives no `ask` needs buttons for `cg.setUpBackup({ with: 'file' })` and `cg.continueWithout()`.

### Above the size limit

There are sizes where the backup of the data as it is fits, and the backup of a request does not. Measured with a state of 1.9 MB: 3.2 MB the first, 5.6 MB that of a request. The request then stops as `backup-first`, and the backup button does not say "ready": it writes a text of that size once to try it, and when that is not taken, `ask` offers to save a file (1) or to go on without a backup (2). Without `ask` the answer is `ok: false` with `backup-store-unreachable`. A file has no such limit. Once the server's limit is raised, requests go again from the next press on (I772).

**What it costs (measured with a fake wallet and chain, one request, the middle value):** 0.03 s with a store that answers at once, 0.33 s with one that needs 0.15 s for an answer, 3.0 s with one that needs 1.5 s. It is two round trips. It was measured before the freeze, and no log of these numbers is kept.

With `strict: false` requests go although the store is down. If the device is lost meanwhile, the results of those requests cannot be brought back, and it may send without knowing that another device goes on.

## Two devices

- **The device that restored last goes on.** When a new device restores with `cg.restoreBackup(null, code)`, it uploads a backup of its own at once.
- The old device finds that out when it starts and before it sends a request, and does not send: `changed-elsewhere`, "Another device goes on with this data, so nothing is sent from this one. …" The backup button (`setUpBackup()`) or `cg.takeOver()` brings the new data here, and this device goes on again.
- The old device keeps this. It sends nothing until somebody presses, also when the new device's backup disappears from the store later, when the store cannot be reached, or when the page is opened again.
- It is asked before the wallet opens. If it is certain that the request will not be sent, neither the proof nor the wallet's window is started.
- **Going on with the old device all the same** takes two presses. The first press of `continueWithout()`, or of a backup in another place (`setUpBackup({ with: 'file' })`), stops (`continueWithout()` returns an `Advice`, `setUpBackup()` `ok: false` with an `advice`) and says "If you use both, their data grows apart and cannot be put together again, so please use only one." The same button once more goes on. The new device's backup is not written over then either.
- If the new device's backup is gone from the store, `takeOver()` has nothing to bring. It says to make a backup file on that device, and one more press goes on with the older data of this one.
- If the old device cannot reach the store it does not know that the new one goes on, but it sends nothing until it can. If the app wrote `strict: false` it may send, and the result of that request has `backup: 'behind'`. While a person goes on without a backup it may send too.
- A device that moves its backups from the store to a file writes "an old one" into the backup it leaves in the store. When another device wants to bring that one over it is told first (`backup-older`), and one more press brings it. While the store cannot be reached this cannot be written; it is written once it can.
- When a development network is made anew under the same name, the backup of the old network stays in its place and new ones go to another place (id) beside it (I245).
- The data of two devices is not merged. If they went separate ways already, it is `backup-parted`. Restoring once more goes on with the backup, the backup button with this device's data. What was not chosen is kept aside on this device (I244, I271).

## Deleting it

`cg.forgetBackup()` deletes the backup this device uploaded (the store needs `delete`). The data on the device stays, and before the next request the person is asked to set a backup up again. If another device goes on, its backup is not deleted and the answer is `ok: false`.

The backup button writes to the store once to try it, and takes that away again (I256). Each try has an id of its own, so without `delete` one small text with `"try"` in it stays behind each time. It is no backup and can be removed (I701).
