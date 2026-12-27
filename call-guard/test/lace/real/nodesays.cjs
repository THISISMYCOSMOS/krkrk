// What the node says of a transaction when it is only asked (start/nodesays.ts, I253), on the real node and with real transactions: Lace makes a payment and does not send it.
//   DAPP=http://localhost:3100 node nodesays.cjs <times>
const { lace, log, sleep } = require('./lace.cjs');
const INDEXER = process.env.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', N = Number(process.argv[2] ?? 3);
const gql = async (query) => (await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json()).data;
(async () => {
  const { nodeRefuses } = await import('../../../start/nodesays.ts'), L = await lace(), p = await L.dapp(), height = async () => (await gql('{ block { height } }')).block.height;
  const conf = await p.evaluate(() => window.A.getConfiguration()), me = await p.evaluate(async () => (await window.A.getUnshieldedAddress()).unshieldedAddress), count = {}, saw = (what, n, ms) => { const k = `${what}: ${n === undefined ? 'nothing said' : `refused, ${n}`}`; count[k] = (count[k] ?? 0) + 1; log(k, `${Math.round(ms)} ms`); };
  const ask = async (what, tx) => { const t = performance.now(), n = await nodeRefuses({ uri: conf.substrateNodeUri, tx, height }); saw(what, n, performance.now() - t); return n; };
  for (let i = 0; i < N; i++) {
    const k = `m${i}${Date.now()}`; await L.start(p, k, 'makeTransfer', [{ kind: 'unshielded', type: '0'.repeat(64), value: 1000000n, recipient: me }]); const w = await L.waitWindow(20_000); if (w) await L.approve(w);
    const o = await L.answer(p, k, 60_000); if (!o.ok) throw new Error(`makeTransfer: ${JSON.stringify(o)}`); const tx = o.v.tx, at = tx.length - 20;
    await ask('made and not sent', tx); await ask('one byte changed', `${tx.slice(0, at)}${tx[at] === '0' ? '1' : '0'}${tx.slice(at + 1)}`); await ask('cut short', tx.slice(0, 400)); await ask('no transaction', 'abcd');
    const s = `s${k}`; await L.start(p, s, 'submitTransaction', tx); const sent = await L.answer(p, s, 60_000); if (!sent.ok) throw new Error(`submit: ${JSON.stringify(sent)}`); await ask('handed over, not in a block yet', tx); await sleep(14_000); await ask('in a block', tx);
  }
  log(JSON.stringify(count, null, 1)); process.exit(0);
})().catch((e) => { console.error(String(e.stack).slice(0, 700)); process.exit(1); });
