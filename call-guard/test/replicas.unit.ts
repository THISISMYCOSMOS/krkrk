// M1 / F31 (docs/status/not-done.ts), I1, I250: several indexers of different heights behind one address. Is a transaction that landed ever called
// "did not land"? The real reader (indexerChain) and the real rule (decide) over fake indexers of ONE chain; a balancer gives each request to any of them.
import assert from 'node:assert/strict';
import { indexerChain } from '../src/chain/indexer.ts';
import { decide } from '../src/core/decide.ts';
import { createCallGuard, CallNotStoredError } from '../src/index.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { goingOn } from '../start/again.ts';

const BLOCK = 6_000, START = Date.parse('2026-12-26T12:00:00Z'), MARGIN = 120_000, TTL = 600_000, TX = 'ab01', AT = 60, HEAD = 400; // the call lands in block 60
const timeOf = (h: number) => START + (h - 1) * BLOCK, hashAt = (h: number) => h.toString(16).padStart(64, '0');
/** One indexer. height: how far it is just before the nth field of a request is answered (it may be catching up). lands: false: the transaction is in no block. */
type Replica = { height: (field: number) => number };
const world = { lands: true, asked: 0, /** What an indexer does that is broken: it shows blocks without their transactions; its lookup finds nothing. */ broken: '' as '' | 'no lists' | 'blind' };
const TXS = [{ identifiers: [TX], transactionResult: { status: 'SUCCESS' } }];
const answer = (r: Replica, body: string, order: readonly string[] = []) => {
  const { query: q } = JSON.parse(body), blk = (h: number, top: number) => (h > top ? null : { height: h, hash: hashAt(h), timestamp: timeOf(h) }), data: any = {};
  if (/^\{ block \{/.test(q)) { const top = r.height(0); data.block = blk(top, top); return data; }
  // every field of a request is answered by itself, in any order; what is inside a field is read after it (GraphQL: a selection is resolved under its parent)
  if (/head: block/.test(q)) {
    const h1 = Number(/at: block\(offset: \{ height: (\d+) \}\)/.exec(q)![1]);
    order.forEach((f, i) => { const top = r.height(i); data[f] = f === 'head' ? { height: top } : f === 'at' ? blk(h1, top) : f === 'g' ? blk(0, top) : f === 'b1' ? blk(1, top) : world.lands && top >= AT && world.broken !== 'blind' ? [{ block: { height: AT }, transactionResult: { status: 'SUCCESS', segments: null }, contractActions: [] }] : []; });
    return data;
  }
  world.asked++;
  const fields = [...q.matchAll(/(\w+): block\(offset: \{ height: (\d+) \}\)/g)];
  fields.forEach(([, alias, h], i) => { const b = blk(Number(h), r.height(Math.floor((i * 6) / fields.length))); data[alias] = b && { ...b, transactions: world.broken === 'no lists' ? null : world.lands && Number(h) === AT ? TXS : [] }; });
  return data;
};
const FIELDS = ['head', 'at', 'g', 'b1', 't0'];
const permutations = (a: string[]): string[][] => (a.length < 2 ? [a] : a.flatMap((x, i) => permutations([...a.slice(0, i), ...a.slice(i + 1)]).map((y) => [x, ...y])));
const entry: any = { phase: 'submitted', txIds: [TX], ttl: new Date(timeOf(AT - 5) + TTL).toISOString(), network: hashAt(0), origin: hashAt(1), era: 'v9', since: AT - 6, createdAt: new Date(timeOf(AT - 5)).toISOString() };
const over = { until: Date.parse(entry.ttl) + MARGIN, since: entry.since as number | string };
/** One reader; its nth request is answered by the nth replica (the last one answers all that follow). */
const readerOf = (rs: readonly Replica[], order: readonly string[]) => { let n = 0; return indexerChain('http://one-address', 1000, (async (_u: string, i: { body: string }) => ({ ok: true, status: 200, json: async () => ({ data: answer(rs[Math.min(n++, rs.length - 1)], i.body, order) }) })) as any); };
const verdict = async (reader: ReturnType<typeof readerOf>, o: typeof over = over) => {
  const chain = await reader.observe([TX], o).then((a) => ({ ok: true as const, answer: a }), (e) => ({ ok: false as const, why: String(e.message) }));
  return decide(entry, { pre: false, chain, era: 'v9' } as any, MARGIN).outcome;
};
const ask = (rs: readonly Replica[], order: readonly string[] = FIELDS, o?: typeof over) => verdict(readerOf(rs, order), o);
const still = (h: number): Replica => ({ height: () => h });
const catching = (from: number, to: number, jump: number): Replica => ({ height: (i) => (i < jump ? from : to) });

// 1. Every pair of heights, both ways round, each replica standing still while it answers: never "did not land".
{
  const heights = [2, 30, AT - 1, AT, AT + 1, 100, 150, 154, 155, 156, 175, 176, 177, 178, 179, 180, 200, HEAD], seen: Record<string, number> = {};
  for (const a of heights) for (const b of heights) { const o = await ask([still(a), still(b)]); seen[o] = (seen[o] ?? 0) + 1; assert.notEqual(o, 'dropped', `heights ${a} then ${b}`); if (a <= b && b >= AT) assert.equal(o, 'stored', `heights ${a} then ${b}`); if (b < a) assert.equal(o, 'offline', `heights ${a} then ${b}: the second is behind the first, no answer`); }
  console.log(`ok M1 replicas that stand still: ${heights.length ** 2} pairs of heights, ${JSON.stringify(seen)}, never "did not land"`);
}
// 2. A replica that is catching up while it answers, in every order of the fields: the empty answer is there (y-real counted 240 of 11,520 called "did
//    not land"), and none of them is taken for "it never landed". Whoever answers the requests after it: one that is up, one that is behind, one that catches up.
{
  let wrong = 0, runs = 0, empty = 0; const late = AT - 5 + (TTL + MARGIN) / BLOCK;
  const after: Record<string, Replica[]> = { up: [still(HEAD)], behind: [still(AT - 1)], far: [still(2)], catching: [catching(2, HEAD, 3)], 'catching, then behind': [catching(AT - 1, HEAD, 5), still(AT - 1)] };
  for (const [name, rest] of Object.entries(after)) for (const h1 of [AT + 1, late, late + 1, HEAD]) for (const from of [2, AT - 1, AT, h1 - 1]) for (let jump = 0; jump <= FIELDS.length; jump++) for (const order of permutations(FIELDS)) {
    world.asked = 0; const o = await ask([still(h1), catching(from, h1, jump), ...rest], order); runs++; if (world.asked) empty++;
    if (o === 'dropped') { wrong++; if (process.env.STRICT !== '0') assert.fail(`"did not land" for a transaction in block ${AT}: ${order} jump ${jump} from ${from} to ${h1}, then ${name}`); }
  }
  assert.ok(empty > 0, 'the empty answer beside a head past the TTL never came: this test looks at nothing');
  console.log(`ok I250 a replica that catches up inside the request: ${runs} runs, ${empty} with the empty answer of F31, "did not land" for a landed transaction in ${wrong}`);
}
// An indexer that is broken in a way that shows: blocks without their transactions, or a lookup that finds nothing in what a block has. No answer, never "did not land".
for (const broken of ['no lists', 'blind'] as const) {
  world.broken = broken; const o = await ask([still(HEAD), catching(2, HEAD, 1), still(HEAD)], ['t0', 'head', 'at', 'g', 'b1']); world.broken = ''; assert.equal(o, 'offline', broken);
}
console.log('ok I250 blocks shown without their transactions, or a lookup that finds nothing although a block has it: no answer');
// 3. One that really never landed is still said to be so, by the same press, and in no more requests than its blocks need.
{
  world.lands = false; world.asked = 0;
  assert.equal(await ask([still(HEAD)]), 'dropped'); const direct = world.asked;
  // every other request goes to one that is behind: a walk that was cut short goes on where it was, so it ends all the same
  const flaky = readerOf(Array.from({ length: 400 }, (_, i) => (i % 3 === 2 ? still(AT + 20) : still(HEAD))), FIELDS); let looks = 0, o = ''; for (; o !== 'dropped' && looks < 20; looks++) o = await verdict(flaky);
  assert.equal(o, 'dropped');
  // an entry without the height it was made at (from open()): by the time it was made
  world.asked = 0; assert.equal(await ask([still(HEAD)], FIELDS, { until: over.until, since: entry.createdAt }), 'dropped'); const byTime = world.asked;
  world.lands = true; assert.equal(await ask([still(HEAD), catching(2, HEAD, 5), still(HEAD)], FIELDS, { until: over.until, since: entry.createdAt }), 'stored'); // (it is shown by a block: the lookup is asked again)
  // I284: neither a height nor a time, or a time that is none: from where on to look is not known, so an absence is never concluded, whatever the TTL says. One that is there is found all the same
  for (const since of [undefined, 'long ago']) { const o = { until: over.until, ...(since ? { since } : {}) } as typeof over; world.lands = false; assert.equal(await ask([still(HEAD)], FIELDS, o), 'offline', `made at ${since}: "did not land" was a guess`); world.lands = true; assert.equal(await ask([still(HEAD)], FIELDS, o), 'stored'); }
  // two in turn, one of them behind for good: both verdicts are reached all the same (a look that ended at the second one every time would say "checking" for ever)
  const turns = () => readerOf(Array.from({ length: 200 }, (_, i) => still(i % 2 ? AT - 20 : HEAD)), FIELDS), within = async (want: string) => { const r = turns(); for (let i = 1; i <= 5; i++) if (await verdict(r) === want) return true; return false; };
  world.lands = false; assert.ok(await within('dropped')); world.lands = true; assert.ok(await within('stored')); world.lands = false;
  // before the TTL is over nothing more is asked than before
  world.lands = false; world.asked = 0; assert.equal(await ask([still(AT + 20)]), 'pending'); assert.equal(world.asked, 0);
  world.lands = true; assert.equal(await ask([still(HEAD)]), 'stored'); assert.equal(world.asked, 0);
  assert.ok(direct <= 6 && byTime <= 14, `${direct} and ${byTime} requests`);
  console.log(`ok I250 one that never landed: said at once with ${direct} more requests (${byTime} without its height), in ${looks} looks when every third request goes to one that is behind; a call that waits or landed asks nothing more`);
}
// 4. The guard itself: a call whose answer was lost lands in the next block; more than 12 minutes later the app is opened again, and the first look gets
//    the answer of F31. Was: "dropped", its record gone, and the next press sent the same thing once more. And the height is journaled before the wallet is asked.
{
  let h = AT - 6, state: any = { v: 1n }, sent = 0, rs: Replica[] = [], n = 0; const order = ['t0', 'at', 'g', 'b1', 'head'];
  const reader = indexerChain('http://one-address', 1000, (async (_u: string, i: { body: string }) => ({ ok: true, status: 200, json: async () => {
    if (/top: block/.test(JSON.parse(i.body).query)) return { data: { block: { hash: hashAt(0) }, b1: { hash: hashAt(1), timestamp: timeOf(1) }, top: { height: h } } };
    return { data: answer(rs.length ? rs[Math.min(n++, rs.length - 1)] : still(h), i.body, order) }; } })) as any);
  const journal = new MemoryJournalStore(), prov: any = { privateStateProvider: { get: async () => state, set: async (_: string, x: any) => { state = x; } }, midnightProvider: { submitTx: async () => { sent++; throw new Error('socket hang up'); } } };
  const sdk: any = { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { v: state.v + 1n }, unprovenTx: { id: TX, ttl: Date.parse(entry.ttl) } } }), submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) };
  const guard = () => createCallGuard(prov, { journal, sdk, chain: reader, waitMs: 5, pollMs: 1, refusedSettleMs: 1, coinCheck: false });
  world.lands = true; const e = await guard().callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay' } as any).then(() => null, (x) => x);
  assert.ok(e instanceof CallNotStoredError && e.outcome === 'pending', String(e)); assert.equal((await journal.list()).entries[0].since, AT - 6);
  // opened again: one is up, one was 340 blocks behind and gets there while it answers
  h = HEAD; rs = [still(HEAD), catching(2, HEAD, 1), still(HEAD)]; n = 0; const [r] = await guard().reconcile();
  assert.equal(r.outcome, 'stored', `${r.outcome}: ${r.detail}`); assert.deepEqual([state.v, sent], [2n, 1]);
  const again = await guard().callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'pay' } as any).then(() => null, (x) => x); assert.ok(again?.settled?.outcome === 'stored', String(again)); assert.equal(sent, 1, 'the next press is told, and sends nothing');
  // one that goes on with an earlier one under its record (start/again.ts) is looked for since the earlier one was made
  for (const was of [{ since: 7 }, {}]) { const j = goingOn(new MemoryJournalStore()), old: any = { ...entry, key: 'k', id: 'old', since: undefined, refused: entry.ttl, ...was }; await j.journal.create(old); j.goOn(old); const next: any = { ...entry, key: 'k', id: 'new', phase: 'reserved', since: 300, createdAt: entry.ttl }; await j.journal.create(next); assert.deepEqual([next.id, next.since], ['old', was.since ?? entry.createdAt]); }
  console.log('ok I250 the guard: the height is journaled with the call, and a call that landed is stored by the look that called it "did not land" before (1 sent)');
}
