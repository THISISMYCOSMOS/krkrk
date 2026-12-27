// I250 against a real indexer: is the walk over the blocks accepted by its schema and its limits, and does it find what a lookup hides? READ ONLY.
// Run: node test/devnet/never.ts [indexerUri]   (default: the local devnet)
import assert from 'node:assert/strict';
import { indexerChain } from '../../src/chain/indexer.ts';

const URI = process.argv[2] ?? 'http://127.0.0.1:8088/api/v4/graphql', N = Number(process.env.N ?? 20);
const gql = async (query: string) => (await (await fetch(URI, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }) })).json()).data;
const head = (await gql('{ block { height timestamp } }')).block; const known: { id: string; height: number; time: number; status: string }[] = [];
for (let h = head.height - 40; h > 1 && known.length < N; h -= 20) {
  const d = await gql(`{ ${Array.from({ length: 20 }, (_, i) => h - i).filter((x) => x > 0).map((x) => `b${x}: block(offset: { height: ${x} }) { height timestamp transactions { ... on RegularTransaction { identifiers transactionResult { status } } } }`).join(' ')} }`);
  for (const b of Object.values(d) as any[]) for (const t of b?.transactions ?? []) if (t.identifiers?.length && known.length < N) known.push({ id: t.identifiers.at(-1), height: b.height, time: b.timestamp, status: t.transactionResult.status });
}
assert.ok(known.length, 'no transaction on this chain');
let requests = 0, hide = 0;
const chain = indexerChain(URI, 15_000, async (u, i) => { requests++; const r = await fetch(u, i), looks = /transactions\(offset/.test(i.body); if (!looks || hide <= 0) return r as any; hide--; const j: any = await r.json(); for (const k of Object.keys(j.data ?? {})) if (/^t\d+$/.test(k)) j.data[k] = []; return { ok: true, status: 200, json: async () => j }; });
const landed = (s: string) => s !== 'FAILURE', took: number[] = [], asked: number[] = [];
let found = 0, refused = 0, failed = 0;
for (const k of known) for (const since of [k.height - 1, k.height - 100, new Date(k.time - 60_000).toISOString()]) {
  const over = { until: k.time + 720_000 < head.timestamp ? k.time + 720_000 : k.time + 1, since: typeof since === 'number' ? Math.max(0, since) : since };
  hide = 1; const a = await chain.observe([k.id], over); // the first lookup is answered as by an indexer that was behind
  if (landed(k.status)) { assert.ok(a.found && a.found.blockHeight === k.height, `${k.id}: hidden once, and taken for one that never landed`); found++; } else { assert.equal(a.found, null); failed++; }
  if (landed(k.status)) { hide = 9; await assert.rejects(chain.observe([k.id], { ...over, until: over.until + 1 }), /the lookup does not show it/); refused++; } hide = 0;
}
// one that never was: how long the answer takes, for a call made 10 minutes before its TTL, and one whose height is not known
for (const [name, over] of [['with its height', { until: head.timestamp - 60_000, since: head.height - 130 }], ['by its time', { until: head.timestamp - 60_000, since: new Date(head.timestamp - 780_000).toISOString() }], ['no time known', { until: head.timestamp - 60_000 }]] as const) {
  for (let i = 0; i < 5; i++) { const fresh = indexerChain(URI, 15_000, async (u, x) => { requests++; return fetch(u, x) as any; }); requests = 0; const t = performance.now(), a = await fresh.observe(['ab'.repeat(32)], over); took.push(performance.now() - t); asked.push(requests); assert.equal(a.found, null); }
  console.log(`never landed, ${name}: ${asked.splice(0).join(' ')} requests, ${took.splice(0).map((x) => Math.round(x)).join(' ')} ms`);
}
console.log(`ok I250 ${URI}: ${known.length} real transactions, each from 3 beginnings: hidden once, found by its block ${found}; hidden for good, no answer ${refused}; a failed one stays "nothing on chain" ${failed}`);
