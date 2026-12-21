# Integration into the official example counter

- Upstream: https://github.com/midnightntwrk/example-counter, commit `273f083ab36a52407f16ec9a9796d902226e05d6`
  (2026-08-14, "Merge pull request #1492 … archive-note"). The repo is archived and was on midnight-js 4.0.4
  with a CLI, not a browser UI. midnight-examples (`1cfc18e`) has no counter example, so this is the only official counter.
- Working copy: `/home/user/g3/example-counter` (not committed). Diff without the lockfile, plus the new driver:
  `integration.diff`. `git diff --numstat` (the new file added with `-N`): `integration.numstat.txt`.

## What changed

- **Upgrade to midnight-js 6.0.0** (pins from midnight-examples' `toolchain.json`: compact-runtime 0.22.0,
  wallet-sdk 2.0.1, testkit-js 6.0.0, compactc 0.37.0). The wallet now comes from testkit-js
  `MidnightWalletProvider`, as in midnight-examples' hello-world. Indexer API is v4, and `config.ttlSeconds` is set.
- **Every circuit call goes through the library**: `api.increment(providers, contract)` calls
  `durableFor(providers).callTx({...}).increment()`. `joinContract` runs `durable.recover()` first.
  Only a first join stores the initial private state; before, every join overwrote it with `{privateCounter: 0}`.
- **Contract**: one witness, `bumpPrivateCounter`, so every `increment` changes the private state. Without it
  the counter's private state never changes and there would be nothing to keep. Public behaviour is unchanged.
  The contract tests were ported to the async compact-runtime 0.22 API (3/3 pass).
- **Storage password** is derived from the wallet seed. The old code derived it from the coin *public* key;
  the 6.0 docs say never to do that. The same seed opens the same store on another device.
- `counter-cli/src/test/durable-devnet.ts` drives the app one process per step, so a reload or crash is a real
  process exit: `deploy | increment | crash:<step> | lost-reply | peek | status | export | import | baseline-crash`.

## Running

```
cd official-best-real && npm install && npm run build && npm pack --pack-destination pack
cd ../example-counter && npm install && (cd contract && npm run build)
cd counter-cli && COUNTER_DB=/tmp/dev-A npx tsx src/test/durable-devnet.ts deploy
COUNTER_DB=/tmp/dev-A npx tsx src/test/durable-devnet.ts crash:afterSend   # SIGKILL right after submit
COUNTER_DB=/tmp/dev-A npx tsx src/test/durable-devnet.ts peek              # before recovery
COUNTER_DB=/tmp/dev-A npx tsx src/test/durable-devnet.ts status            # recovers: applied
```
