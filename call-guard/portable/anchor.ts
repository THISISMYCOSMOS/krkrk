// The anchor and the network identity (CONTRACTS 2.2.1, 0.5, 0.9): one indexer request for the head (height, time,
// hash), the genesis hash and block 1 (the chain instance, I14: a re-created devnet keeps its genesis). No indexer ids or cursors are kept (0.9). Read fresh every time, never cached.
import { normGenesis } from './format.ts';
import { PortableConfigError } from './errors.ts';
import { graphqlError, httpError } from '../src/chain/schema.ts';

export interface AnchorRead { genesis: string; height: number; blockHash: string; chainTime: string; /** Block 1: its hash and time. Absent: the chain has none yet, or the reader does not give it (then not compared). */ origin?: { hash: string; time: string } }
export interface AnchorReader { read(): Promise<AnchorRead> }

type Fetch = (input: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

/** I643: a number Date can hold (seconds before 1e12, else ms). */
const isTime = (t: number): boolean => Number.isFinite(new Date(t < 1e12 ? t * 1000 : t).getTime());
export function indexerAnchor(uri: string, timeoutMs = 10_000, fetchImpl: Fetch = (u, i) => globalThis.fetch(u, i)): AnchorReader {
  return {
    async read() {
      const r = await fetchImpl(uri, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { height timestamp hash } g: block(offset: { height: 0 }) { hash } b1: block(offset: { height: 1 }) { hash timestamp } }' }), signal: AbortSignal.timeout(timeoutMs) });
      if (!r.ok) throw httpError(r.status);
      const j = await r.json(), no = graphqlError(j?.errors); if (no) throw no; // (I241)
      const b = j?.data?.block, g = j?.data?.g, b1 = j?.data?.b1;
      if (!Number.isSafeInteger(b?.height) || b.height < 0 || typeof b?.hash !== 'string' || !b.hash || typeof b?.timestamp !== 'number' || !isTime(b.timestamp)) throw new Error('indexer returned no head block');
      if (typeof g?.hash !== 'string' || !g.hash) throw new Error('indexer returned no genesis hash');
      const iso = (t: number) => new Date(t < 1e12 ? t * 1000 : t).toISOString();
      const origin = typeof b1?.hash === 'string' && b1.hash && typeof b1.timestamp === 'number' && isTime(b1.timestamp) ? { hash: normGenesis(b1.hash), time: iso(b1.timestamp) } : undefined;
      return { genesis: normGenesis(g.hash), height: b.height, blockHash: b.hash, chainTime: iso(b.timestamp), ...(origin ? { origin } : {}) };
    },
  };
}

/** ctx.anchor, or an indexer reader for ctx.indexerUri. */
export function anchorOf(ctx: { anchor?: AnchorReader; indexerUri?: string }): AnchorReader {
  if (ctx.anchor) return ctx.anchor;
  if (typeof ctx.indexerUri === 'string' && ctx.indexerUri) return indexerAnchor(ctx.indexerUri);
  throw new PortableConfigError('give indexerUri (or anchor): the network is read from the chain, never assumed');
}
