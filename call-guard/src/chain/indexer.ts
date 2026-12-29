// Reads the chain from the indexer's GraphQL endpoint (v4). Browser and Node: fetch only.
// observe() returns found: null only when the indexer explicitly answered with empty lists. Any failure (HTTP,
// GraphQL error, malformed data, timeout, a head that went backwards) throws, and the caller treats it as
// "no answer" (offline), never as "not found".
//
// Read order (docs/INVARIANTS.md I1). observe() makes TWO requests, strictly one after the other:
//   R1  { block { height timestamp hash } }                    -> head H1, chain time T1, hash1
//   R2  head: block { height }                                 -> H2, must be >= H1
//       at: block(offset: { height: H1 }) { hash }             -> must equal hash1 (same chain, same block)
//       g:  block(offset: { height: 0 }) { hash }              -> network (genesis), I14
//       b1: block(offset: { height: 1 }) { hash timestamp }    -> origin (the chain instance, I14; null before block 1)
//       t0..tn: transactions(offset: { identifier }) ...       -> the lookups
// The answer's time is T1 (from R1); found: null is taken only from R2.
//
// Why: a tx can only land in a block whose time is <= its TTL, so if T1 > TTL + margin, any block holding the tx has
// a height < H1. The indexer indexes blocks in order, a block together with its transactions, and its indexed height
// never goes back. R2 starts after R1 has finished, so every field of R2, the lookups included, is resolved against an
// indexed height >= H1: the block holding the tx, if any, is visible to the lookup. The order of fields INSIDE R2 does
// not matter. (The old single request was wrong while the indexer was catching up: the lookup could be resolved at
// an older height than the block field in the same request, giving "empty" next to a time past TTL + margin.)
// Premises: the indexer commits a block together with its transactions, and one indexer's height never goes back.
// H2 >= H1 and the hash at H1 are checked so that R2 is answered by an indexer that holds block H1 of the same chain
// (a lagging replica, a network reset or a reorg between R1 and R2 makes them fail: no answer).
//
// Behind a load balancer with replicas at different heights, R2 can still reach a replica that is itself catching up THROUGH
// H1 while R2 runs: head/at resolved after it reached H1, the lookups before (GraphQL gives no order between sibling fields).
// So an empty answer (or a FailEntirely) past `over.until` is not given out on R2 alone: every block that could hold the
// transaction is looked at (chain/never.ts, I250). A landing that is shown needs none of this.
// Per-call detail (read only, Fable triage fix 4): the lookup also asks transactionResult.segments { id success } and
// contractActions { __typename address ... on ContractCall { entryPoint } } (field names checked against the Preview
// v4 schema by introspection, 2026-12-20). They go into ChainAnswer.found as segments / calls, are shown in event and
// result detail, and are never used to decide: a missing or malformed one is left out, never an error.
//
// Chain instance (I14, B1 devnet 2026-12-21): a re-created network can keep its genesis (local devnet `down` + `up`:
// block 0 9bfc84eb…cd9c, time 2025-08-05T12:00:00Z, every time), so block 0 alone does not tell two chains apart. Block 1
// is made when the chain starts (its timestamp is that wall-clock time, e.g. 1797853872001 on the devnet of 2026-12-21),
// so its hash names the instance. v4 `block(offset: { height: 1 }) { hash timestamp }`: Block.hash and Block.timestamp
// (midnight-js-indexer-public-data-provider 4.x schema types). Not cached either.
import type { ChainAnswer, ChainOrigin, TxStatus, Segment, ContractCallInfo } from '../core/decide.ts';
import { neverLanded, timeOf, TRIES, type Over } from './never.ts';
import { graphqlError, httpError, IndexerSchemaError } from './schema.ts';

/**
 * I14: the network (genesis hash) and the chain instance (block 1; null: no block 1 yet; absent: not known).
 * pruned (REPORT §2 아): the indexer's head is past block 1 but it gives no block 1, so the instance cannot be told and its
 * history is not complete: callTx and open() send nothing then. height: the head the reader saw with it (when it gives it).
 * time (I365): when that head was made, by the chain's clock: no later than now.
 */
export interface ChainIdentity { network: string; origin?: ChainOrigin | null; pruned?: true; height?: number; time?: Date }

export interface ChainReader {
  /**
   * One explicit answer for these tx ids, with the chain time and the network (genesis hash) it was read on, and block 1 (origin) when the reader knows it. Throws when there is no explicit answer.
   * over (I250): the guard takes "not found" with a time past over.until as final. Then it must be true of the whole chain up to that time, not only of
   * an indexer that was behind when it looked: throw when that is not sure. Left out: nobody concludes anything from an absence.
   */
  observe(txIds: string[], over?: Over): Promise<ChainAnswer>;
  /** Hash of block 0: tells networks apart (a testnet reset changes it; a local devnet re-created from the same preset does NOT). Not cached. */
  genesis(): Promise<string>;
  /**
   * Optional (I14): genesis and block 1 in one read. A reader with it lets the guard record the chain instance on each new
   * entry (JournalEntry.origin), so an entry from an earlier instance with the same genesis is foreign, never dropped.
   * A reader without it: entries carry no origin (as before), and only the genesis is compared (plus the block-1 time
   * rule of I14 when observe() gives block 1).
   */
  identity?(): Promise<ChainIdentity>;
}

const STATUS: Record<string, TxStatus> = { SUCCESS: 'SucceedEntirely', PARTIAL_SUCCESS: 'FailFallible', FAILURE: 'FailEntirely' };
/** When an id has several results (the same bytes can land again after a FailEntirely), the best one wins. */
const RANK: Record<TxStatus, number> = { SucceedEntirely: 0, FailFallible: 1, FailEntirely: 2 };
const HEX = /^[0-9a-fA-F]+$/;
/** Detail only: well-formed items are kept, anything else is dropped (undefined when nothing usable). */
function segmentsOf(x: unknown): Segment[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const out = x.filter((g) => Number.isSafeInteger(g?.id) && typeof g?.success === 'boolean').map((g) => ({ id: g.id as number, success: g.success as boolean }));
  return out.length ? out : undefined;
}
function callsOf(x: unknown): ContractCallInfo[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const out = x.filter((c) => typeof c?.address === 'string' && c.address).map((c) => ({ kind: typeof c.__typename === 'string' ? c.__typename : 'ContractAction', address: c.address as string, ...(typeof c.entryPoint === 'string' ? { entryPoint: c.entryPoint as string } : {}) }));
  return out.length ? out : undefined;
}

type Fetch = (input: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export function indexerChain(uri: string, timeoutMs = 10_000, fetchImpl: Fetch = (u, i) => globalThis.fetch(u, i)): ChainReader {
  async function post(query: string, variables: Record<string, unknown> = {}) {
    const r = await fetchImpl(uri, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) throw httpError(r.status);
    const j = await r.json(), no = graphqlError(j?.errors); if (no) throw no; // (I241: one of another version is told apart from one that does not answer)
    if (!j?.data) throw new Error('indexer returned no data');
    return j.data;
  }
  const hashOf = (b: any, what: string) => { const h = b?.hash; if (typeof h !== 'string' || !h) throw new Error(`indexer returned no ${what} hash`); return h; };
  /** I14: block 1 from a `b1` field: absent field: undefined (an indexer that left it out); null: the chain has no block 1 yet. */
  const originOf = (d: any): ChainOrigin | null | undefined => {
    if (!d || typeof d !== 'object' || !('b1' in d)) return undefined;
    if (d.b1 === null) return null;
    return { hash: hashOf(d.b1, 'block 1'), time: timeOf(d.b1?.timestamp, 'block 1') };
  };
  const never = neverLanded(post);
  /** One look (R1, R2), with the head of R1. */
  async function look(ids: string[]): Promise<{ answer: ChainAnswer; head: number }> {
    // R1: chain time first.
    const d1 = await post('{ block { height timestamp hash } }');
    const h1 = d1?.block?.height, ts = d1?.block?.timestamp;
    if (!Number.isSafeInteger(h1) || h1 < 0) throw new Error('indexer returned no block height');
    const time = timeOf(ts, 'block');
    const hash1 = hashOf(d1.block, 'head block');
    // R2: lookups, network and the head again, strictly after R1.
    const vars: Record<string, unknown> = {};
    const fields = ids.map((id, i) => { vars[`i${i}`] = id; return `t${i}: transactions(offset: { identifier: $i${i} }) { block { height } ... on RegularTransaction { transactionResult { status segments { id success } } contractActions { __typename address ... on ContractCall { entryPoint } } } }`; });
    const q = `query (${ids.map((_, i) => `$i${i}: HexEncoded!`).join(', ')}) { head: block { height } at: block(offset: { height: ${h1} }) { hash } g: block(offset: { height: 0 }) { hash } b1: block(offset: { height: 1 }) { hash timestamp } ${fields.join(' ')} }`;
    let d = await post(q, vars);
    // (behind the one that gave H1: with two of them in turn every look would end here, so another gets the chance to answer)
    for (let i = 1; i < TRIES && (d?.head?.height < h1 || d?.at === null); i++) d = await post(q, vars);
    const h2 = d?.head?.height;
    if (!Number.isSafeInteger(h2) || h2 < h1) throw new Error(`indexer head went back (${h1} -> ${String(h2)}): no answer`);
    if (hashOf(d.at, `block ${h1}`) !== hash1) throw new Error(`indexer block ${h1} changed between two reads (network reset or reorg): no answer`);
    const network = hashOf(d.g, 'genesis');
    const origin = originOf(d);
    // REPORT §2 아: a head past block 1 without block 1 is an incomplete history (pruned, or a broken replica). Was: no
    // answer at all, so a call that landed there stayed offline for good. Now the answer says so (pruned): decide() acts
    // only on a landing it shows (an absence or a failure there proves nothing), and the entry has a way out by force.
    const pruned = origin === null && h1 >= 1;
    let found: ChainAnswer['found'] = null;
    for (let i = 0; i < ids.length; i++) {
      const list = d[`t${i}`];
      if (!Array.isArray(list)) throw new Error(`indexer returned no list for tx ${ids[i].slice(0, 16)}`);
      for (const item of list) {
        const raw = item?.transactionResult?.status;
        const status = STATUS[raw];
        if (!status) throw new IndexerSchemaError(`indexer returned unknown status ${String(raw).slice(0, 40)}`);
        if (!found || RANK[status] < RANK[found.status]) {
          const segments = segmentsOf(item?.transactionResult?.segments), calls = callsOf(item?.contractActions);
          found = { txId: ids[i], status, blockHeight: item?.block?.height, ...(segments ? { segments } : {}), ...(calls ? { calls } : {}) };
        }
      }
    }
    return { head: h1, answer: { time, found, network, ...(origin !== undefined ? { origin } : {}), ...(pruned ? { pruned: true as const } : {}) } };
  }
  return {
    async observe(txIds, over) {
      const ids = txIds.filter((id) => typeof id === 'string' && HEX.test(id));
      if (!ids.length) throw new Error(txIds.length ? `observe: no tx id is hex (${String(txIds[0]).slice(0, 20)}…)` : 'observe: no tx ids');
      const landed = (a: ChainAnswer) => a.found !== null && a.found.status !== 'FailEntirely';
      const { answer, head } = await look(ids);
      if (!over || landed(answer) || answer.pruned || !(answer.time.getTime() > over.until)) return answer;
      const at = await never(ids, over, head, answer.origin?.hash); if (at === null) return answer;
      const again = (await look(ids)).answer; // a block has it: the lookup above was answered by one that was behind
      if (!landed(again)) throw new Error(`block ${at} holds this transaction and the lookup does not show it (indexers of different heights behind one address?): no answer`);
      return again;
    },
    async genesis() {
      return hashOf((await post('{ block(offset: { height: 0 }) { hash } }'))?.block, 'genesis');
    },
    async identity() {
      // one request; it starts like genesis() so an indexer stand-in that only knows that query still answers block 0.
      // top (REPORT §2 아): the head, so "no block 1" can be told apart: a chain at height 0 (none yet) from an indexer
      // whose head is past it (pruned or broken: the instance cannot be told). A stand-in that leaves top out: not compared.
      const d = await post('{ block(offset: { height: 0 }) { hash } b1: block(offset: { height: 1 }) { hash timestamp } top: block { height timestamp } }');
      const origin = originOf(d);
      const h = d?.top?.height;
      const height = Number.isSafeInteger(h) && h >= 0 ? (h as number) : undefined;
      return { network: hashOf(d?.block, 'genesis'), ...(origin !== undefined ? { origin } : {}), ...(height !== undefined ? { height } : {}), ...(d?.top?.timestamp !== undefined ? { time: timeOf(d.top.timestamp, 'head block') } : {}), ...(origin === null && height !== undefined && height >= 1 ? { pruned: true as const } : {}) };
    },
  };
}
