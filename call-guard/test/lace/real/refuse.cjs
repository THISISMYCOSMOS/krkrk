// A(2): the person refuses in Lace's approval window, N times (default 20): what the page is answered at the balancing step, and whether
// anything gets onto the chain until WATCH_S (default 120) after the last one. On a devnet nobody else uses: every transaction of every block counts.
// Ways of refusing: half with the Deny button, a quarter by closing the window, a quarter by closing it when it asks for the password (last:
// Lace keeps that password sheet open over the next windows).
const { lace, log, ask, sleep } = require('./lace.cjs');
const INDEXER = process.env.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql';
const gql = async (query) => { const j = await (await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json(); if (j.errors) throw new Error(JSON.stringify(j.errors).slice(0, 200)); return j.data; };
const head = async () => (await gql('{ block { height } }')).block.height;
(async () => {
  const L = await lace(), n = Number(process.argv[2] ?? 20), watchS = Number(process.env.WATCH_S ?? 120), p = await L.dapp();
  for (const w of L.windows()) await w.close();
  const r0 = await ask('/round'), h0 = await head(), said = {}; let answered = 0;
  for (let i = 0; i < n; i++) {
    const how = i < n / 2 ? 'deny' : i < n * 0.75 ? 'close' : 'password', { hex } = await ask('/call'), k = `r${Date.now()}`;
    await L.start(p, k, 'balanceUnsealedTransaction', hex);
    const w = await L.waitWindow(); if (!w) { log(`#${i + 1} no window: ${L.brief(await L.get(p, k))}`); continue; }
    if (how === 'deny') await L.deny(w); else if (how === 'close') await w.close(); else { if (!await w.locator('input[type=password]').count()) await w.getByTestId('dapp-connector-primary-button').click({ timeout: 4000 }).catch(() => {}); // (a closed window's password sheet is still open in the next one)
      await w.locator('input[type=password]').first().waitFor({ timeout: 10_000 }); await w.close(); }
    const a = await L.answer(p, k, 15_000), s = L.brief(a).replace(/ \(\d+ ms\)$/, ''); if (!a.pending) answered++;
    said[`${how}: ${s}`] = (said[`${how}: ${s}`] ?? 0) + 1;
  }
  log(`${n} refusals, ${answered} answered at the balancing step (nothing was given to submitTransaction):`); for (const [s, c] of Object.entries(said)) log(`   ${c} x ${s}`);
  const t = Date.now(); while (Date.now() - t < watchS * 1000) await sleep(2000);
  const h1 = await head(), r1 = await ask('/round'); let txs = 0;
  for (let h = h0 + 1; h <= h1; h++) txs += (await gql(`{ block(offset: { height: ${h} }) { transactions { __typename } } }`)).block.transactions.filter((x) => x.__typename !== 'SystemTransaction').length;
  log(`${watchS} s after the last one: blocks ${h0 + 1} to ${h1} hold ${txs} transactions of anybody; counter ${r0.round} -> ${r1.round}`);
  process.exit(txs || r0.round !== r1.round ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
