# Trying call-guard without the SDK

> 한국어: [TRY.md](TRY.md) · New here? Start with the [README](../README.en.md)

## Try it without the SDK

No wallet, proof server or indexer needed: this shows "interruption after submit → rerun → `stored`" with the package alone. Save it as `try-call-guard.mjs` in the folder where you installed the package. The fake chain, providers and SDK below are everything call-guard actually calls. (Same code as the Korean [TRY.md](TRY.md); only comments and printed labels are translated.)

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

// 4) What became of a call that was cut off. One that landed is told once more until you say the user knows: acknowledge() after showing it.
const settled = await guard.reconcile();
if (!settled.length) console.log('reconcile: nothing open');
for (const r of settled) {
  console.log(`reconcile: ${r.outcome} (${r.detail})`);
  if (r.outcome === 'stored') await guard.acknowledge(r.key, { id: r.entry.id });
}
if (mode) console.log('callTx:', await guard.callTx({ contractAddress: 'c1', privateStateId: 'ps1', circuitId: 'vote', args: [] }));
console.log('private state:', await providers.privateStateProvider.get('ps1'), '/ journal:', (await guard.pending()).entries.length, 'entries');
```

Output (0.1.1-rc3 package tarball installed in a fresh folder by `node test/pack/smoke.mjs`, Node 22.23; the `callTx:` line is shortened to one line and `txId` differs each run). Every run also prints the warning `CALL_GUARD_NO_SCOPE_NOW`: it speaks to apps whose wallet account can change while they run; this example has one account and nothing to do:

```text
$ node try-call-guard.mjs cut
reconcile: nothing open
node accepted the tx → cutting the process here
$ node try-call-guard.mjs
reconcile: stored (landed in block 1; saved; tell the user it is done: acknowledge(key, { id }) once they know, or the next press of the same request is not sent, once (I50))
private state: { votes: 1 } / journal: 0 entries
$ node try-call-guard.mjs call
reconcile: nothing open
callTx: { txId: '…', status: 'SucceedEntirely', blockHeight: 2, journal: 'removed', cleanup: [], result: undefined, private: { result: undefined, nextPrivateState: { votes: 2 } }, public: { txId: '…', status: 'SucceedEntirely', blockHeight: 2 } }
private state: { votes: 2 } / journal: 0 entries
```

The first run dies after the transaction reached the "chain" but before the save; on this fake chain, without a journal, `votes: 1` is lost here (the plain SDK also saves only after it sees the call land). The rerun matches journal and chain and ends `stored`. To start over, delete `journal/`, `fake-chain.json` and `fake-state.json`.

### Other outcomes: `dropped`, `pending`, `offline`

Each is a one-line edit to the file above; start over (delete the three files) before each.

- **`dropped`, interrupted before the transaction reached the node.** Make the first statement of the fake SDK's `submitTxAsync` `if (mode === 'precut') process.exit(1);`, then run `node try-call-guard.mjs precut` and `node try-call-guard.mjs`. Result: `reconcile: dropped (never handed to the node)`, private state `null`, journal 0 entries.
- **`pending`, then `dropped`, interrupted while handing the transaction over.** Make the first statement of the fake `submitTx` `if (mode === 'lost') process.exit(1);` (the process dies after the journal recorded the transaction id, but the node never got it). `node try-call-guard.mjs lost` then `node try-call-guard.mjs` gives `pending (not on chain yet; it can still land until …)` and keeps the journal entry: call-guard decides `dropped` only after chain time passes the transaction's TTL (10 min in this example) plus the margin (120 s). To skip the wait, move the fake chain's clock forward: in `chain.observe` change `time: new Date()` to `time: new Date(Date.now() + (process.env.LATER ? 3_600_000 : 0))` and run `LATER=1 node try-call-guard.mjs`. Result: `dropped (… past its TTL … (+120 s): it can no longer land)`, journal 0 entries.
- **`offline`, the chain cannot be reached.** Make the first statement of `chain.observe` `if (process.env.DOWN) throw new Error('fetch failed');`, then run `node try-call-guard.mjs cut` and `DOWN=1 node try-call-guard.mjs`. Result: `reconcile: offline (no answer from the chain: fetch failed)`, journal 1 entry kept. Run `node try-call-guard.mjs` without `DOWN` and it ends `stored`.

These were run from the installed tarball (`test/logs/try-variants-en-0.1.0.txt`). The Korean [TRY.md](TRY.md) also has a table mapping each fake to its real counterpart.
