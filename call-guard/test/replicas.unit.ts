// M1 (docs/status/not-done.ts), I1: several indexers of different heights behind one address. Is a transaction that landed ever called "did not land"?
// The real reader (indexerChain) and the real rule (decide) over two fake indexers of ONE chain; a balancer gives each request to either of them.
import assert from 'node:assert/strict';
import { indexerChain } from '../src/chain/indexer.ts';
import { decide } from '../src/core/decide.ts';

const BLOCK = 6_000, START = Date.parse('2026-12-26T12:00:00Z'), MARGIN = 120_000, TTL = 600_000, TX = 'ab01', AT = 60, HEAD = 400; // the call lands in block 60
const timeOf = (h: number) => START + (h - 1) * BLOCK, hashAt = (h: number) => h.toString(16).padStart(64, '0');
/** One indexer. grows: its height just before the nth field of a request is answered (a replica that is catching up). */
type Replica = { height: (field: number) => number };
const answer = (r: Replica, body: string, order: readonly string[]) => {
  const { query: q } = JSON.parse(body), blk = (h: number, top: number) => (h > top ? null : { height: h, hash: hashAt(h), timestamp: timeOf(h) }), data: any = {};
  if (/^\{ block \{/.test(q)) { const top = r.height(0); data.block = blk(top, top); return data; }
  const h1 = Number(/at: block\(offset: \{ height: (\d+) \}\)/.exec(q)![1]);
  order.forEach((f, i) => { const top = r.height(i); data[f] = f === 'head' ? { height: top } : f === 'at' ? blk(h1, top) : f === 'g' ? blk(0, top) : f === 'b1' ? blk(1, top) : top >= AT ? [{ block: { height: AT }, transactionResult: { status: 'SUCCESS', segments: null }, contractActions: [] }] : []; });
  return data;
};
const FIELDS = ['head', 'at', 'g', 'b1', 't0'];
const permutations = (a: string[]): string[][] => (a.length < 2 ? [a] : a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((y) => [x, ...y])));
const entry: any = { phase: 'submitted', txIds: [TX], ttl: new Date(timeOf(AT - 5) + TTL).toISOString(), network: hashAt(0), origin: hashAt(1), era: 'v9' };
/** What the guard decides when the first request is answered by one replica and the second by another. */
const ask = async (first: Replica, second: Replica, order: readonly string[] = FIELDS) => {
  let n = 0; const reader = indexerChain('http://one-address', 1000, (async (_u: string, i: { body: string }) => ({ ok: true, status: 200, json: async () => ({ data: answer(n++ ? second : first, i.body, order) }) })) as any);
  const chain = await reader.observe([TX]).then((a) => ({ ok: true as const, answer: a }), (e) => ({ ok: false as const, why: String(e.message) }));
  return decide(entry, { pre: false, chain, era: 'v9' } as any, MARGIN).outcome;
};
const still = (h: number): Replica => ({ height: () => h });

// 1. Every pair of heights, both ways round, each replica standing still while it answers: never "did not land".
{
  const heights = [2, 30, AT - 1, AT, AT + 1, 100, 150, 154, 155, 156, 175, 176, 177, 178, 179, 180, 200, HEAD], seen: Record<string, number> = {};
  for (const a of heights) for (const b of heights) { const o = await ask(still(a), still(b)); seen[o] = (seen[o] ?? 0) + 1; assert.notEqual(o, 'dropped', `heights ${a} then ${b}`); if (a <= b && b >= AT) assert.equal(o, 'stored', `heights ${a} then ${b}`); if (b < a) assert.equal(o, 'offline', `heights ${a} then ${b}: the second is behind the first, no answer`); }
  console.log(`ok M1 replicas that stand still: ${heights.length ** 2} pairs of heights, ${JSON.stringify(seen)}, never "did not land"`);
}
// 2. A replica that is catching up while it answers: everything the reader can check is asked for, and a wrong answer needs ALL of: the replica was
//    behind the block of the transaction when the lookup ran, passed the head of the first answer inside the same request, and that head is past TTL + margin
//    (so it was more than 12 minutes of blocks behind). Anything else is right. How many of the orders are wrong is printed, not asserted: it is the gap
//    of docs/LIMITS.md 6, and a reader that closes it must not turn this test red.
{
  let wrong = 0, runs = 0; const late = AT - 5 + (TTL + MARGIN) / BLOCK;
  for (const h1 of [AT + 1, late, late + 1, HEAD]) for (const from of [2, AT - 1, AT, h1 - 1]) for (let jump = 0; jump <= FIELDS.length; jump++) for (const order of permutations(FIELDS)) {
    const o = await ask(still(h1), { height: (i) => (i < jump ? from : h1) }, order); runs++;
    if (o === 'dropped') { wrong++; assert.ok(order.indexOf('t0') < jump && order.indexOf('at') >= jump && order.indexOf('head') >= jump && from < AT && h1 > late, `a wrong answer of a new kind: ${order} jump ${jump} from ${from} to ${h1}`); }
  }
  console.log(`ok M1 a replica that catches up inside the request: ${runs} runs, "did not land" for a landed transaction in ${wrong}, all of the one kind that LIMITS 6 describes`);
}
