// The anchor and the network identity (CONTRACTS 2.2.1, 0.5, 0.9): one indexer request for the head (height, time,
// hash) and the genesis hash. No indexer ids or cursors are kept (0.9). Read fresh every time, never cached.
import { normGenesis } from './format.ts';

export interface AnchorRead { genesis: string; height: number; blockHash: string; chainTime: string }
export interface AnchorReader { read(): Promise<AnchorRead> }

type Fetch = (input: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;

export function indexerAnchor(uri: string, timeoutMs = 10_000, fetchImpl: Fetch = (u, i) => globalThis.fetch(u, i)): AnchorReader {
  return {
    async read() {
      const r = await fetchImpl(uri, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { height timestamp hash } g: block(offset: { height: 0 }) { hash } }' }), signal: AbortSignal.timeout(timeoutMs) });
      if (!r.ok) throw new Error(`indexer HTTP ${r.status}`);
      const j = await r.json();
      if (j?.errors?.length) throw new Error(`indexer error: ${String(j.errors[0]?.message ?? 'unknown').slice(0, 120)}`);
      const b = j?.data?.block, g = j?.data?.g;
      if (!Number.isSafeInteger(b?.height) || b.height < 0 || typeof b?.hash !== 'string' || !b.hash || typeof b?.timestamp !== 'number' || !Number.isFinite(b.timestamp)) throw new Error('indexer returned no head block');
      if (typeof g?.hash !== 'string' || !g.hash) throw new Error('indexer returned no genesis hash');
      return { genesis: normGenesis(g.hash), height: b.height, blockHash: b.hash, chainTime: new Date(b.timestamp < 1e12 ? b.timestamp * 1000 : b.timestamp).toISOString() };
    },
  };
}

/** ctx.anchor, or an indexer reader for ctx.indexerUri. */
export function anchorOf(ctx: { anchor?: AnchorReader; indexerUri?: string }): AnchorReader {
  if (ctx.anchor) return ctx.anchor;
  if (typeof ctx.indexerUri === 'string' && ctx.indexerUri) return indexerAnchor(ctx.indexerUri);
  throw new Error('call-guard portable: give indexerUri (or anchor): the network is read from the chain, never assumed');
}
