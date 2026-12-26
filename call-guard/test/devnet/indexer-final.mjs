// M13: does the indexer serve only finalized blocks? Every 250 ms: the node's finalized head, its best head, and the indexer's newest block (asked in that order,
// so an indexer that is ahead of the finalized head read BEFORE it proves nothing: the finalized head is read again after it, and only "ahead of that" counts).
//   node test/devnet/indexer-final.mjs [seconds]
const S = Number(process.argv[2] ?? 300), NODE = process.env.NODE_URL ?? 'http://127.0.0.1:9944', IDX = process.env.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql';
const post = async (u, b) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })).json(), rpc = async (method, params = []) => (await post(NODE, { id: 1, jsonrpc: '2.0', method, params })).result;
const num = (h) => parseInt(h.number, 16), final = async () => num(await rpc('chain_getHeader', [await rpc('chain_getFinalizedHead')]));
let n = 0, ahead = 0, bestAhead = 0; const lag = {}, gap = {}, wrong = []; let hashes = 0;
for (const end = Date.now() + S * 1000; Date.now() < end; n++) {
  const best = num(await rpc('chain_getHeader')), b = (await post(IDX, { query: '{ block { height hash } }' })).data.block, f = await final();
  if (b.height > f) { ahead++; wrong.push([b.height, f, best]); } if (best > b.height) bestAhead++;
  lag[f - b.height] = (lag[f - b.height] ?? 0) + 1; gap[best - b.height] = (gap[best - b.height] ?? 0) + 1;
  if (n % 20 === 0) { const h = await rpc('chain_getBlockHash', [b.height]); if (h.replace(/^0x/, '') === b.hash.replace(/^0x/, '')) hashes++; else wrong.push(['hash', b.height, h, b.hash]); }
  await new Promise((r) => setTimeout(r, 250));
}
console.log(`${S} s, ${n} readings: indexer above the finalized head ${ahead}; below the best block ${bestAhead}`);
console.log(`finalized head minus indexer: ${JSON.stringify(lag)}; best block minus indexer: ${JSON.stringify(gap)}; block hashes compared ${Math.ceil(n / 20)}, the same ${hashes}${wrong.length ? `; ${JSON.stringify(wrong.slice(0, 5))}` : ''}`);
