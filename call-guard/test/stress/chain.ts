// For test/stress/*.ts: a chain that goes on by itself (a block every six seconds), and an indexer in front of it that speaks GraphQL, so that the reader of the
// product (src/chain/indexer.ts) is run as it is shipped. What a transaction does is decided in its block and written into a ledger that no product code touches.
const BLOCK_MS = 6_000;
export type Kind = 'call' | 'deploy' | 'key' | 'pay';
export interface Tx {
  id: string; ttl: number; kind: Kind; /** What it is, one word for every call in it. */ labels: string[]; at: string; /** Whose private state it was made from. */ who: string; wish: string; press: number;
  /** When its bytes were handed over (the wallet had them), and when a node took them. */ handed: number[]; relayed: number[]; ready?: number; dropped?: boolean; fate?: 'FAILURE' | 'PARTIAL_SUCCESS';
  /** When it was made. */ made?: number; height?: number; time?: number; status?: string; once?: string; address?: string; by?: string; to?: string; counter?: bigint; recipient?: string; value?: bigint; /** Story.coins: the coin it spends, once the wallet chose one; the wallet holds it for this one until a no gives it back. */ coin?: string; booked?: boolean;
}
interface Block { h: number; time: number; hash: string; txs: Tx[] }
const hash = (h: number, salt = '') => `${salt}${h.toString(16)}`.padStart(64, '0');
export const hex32 = () => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(32))).toString('hex');

export class Chain {
  blocks: Block[] = []; txs = new Map<string, Tx>(); /** others: whoever else maintains it. */ keys = new Map<string, { key: string; counter: bigint; others?: string[] }>(); /** Maintainers that a replacement threw out. */ thrown: string[] = []; once = new Set<string>(); addresses = new Map<string, string>();
  now: () => number; constructor(now: () => number) { this.now = now; const t0 = now() - 20 * BLOCK_MS; for (let h = 0; h <= 20; h++) this.blocks.push({ h, time: t0 + h * BLOCK_MS, hash: hash(h, 'c4'), txs: [] }); }
  get top() { this.go(); return this.blocks.length - 1; }
  /** Blocks up to now. */
  go() {
    for (let last = this.blocks.at(-1)!; last.time + BLOCK_MS <= this.now(); last = this.blocks.at(-1)!) {
      const b: Block = { h: last.h + 1, time: last.time + BLOCK_MS, hash: hash(last.h + 1, 'c4'), txs: [] };
      for (const x of this.txs.values()) if (x.height === undefined && x.ready !== undefined && !x.dropped && x.ready <= b.time && x.ttl >= b.time && !this.spent(x)) { x.height = b.h; x.time = b.time; x.status = x.fate ?? this.apply(x); b.txs.push(x); }
      this.blocks.push(b);
    }
  }
  /** Its coin was spent by another one: it lands no more. */
  spent(x: Tx): boolean { return x.coin !== undefined && [...this.txs.values()].some((y) => y !== x && y.coin === x.coin && y.height !== undefined && y.status !== 'FAILURE'); }
  /** Another one with its coin is on its way or was taken: a node refuses this one. */
  taken(x: Tx): boolean { this.go(); return x.coin !== undefined && x.height === undefined && x.ready === undefined && (this.spent(x) || [...this.txs.values()].some((y) => y !== x && y.coin === x.coin && this.live(y))); }
  private apply(x: Tx): string {
    if (x.once !== undefined) { if (this.once.has(x.once)) return 'PARTIAL_SUCCESS'; this.once.add(x.once); }
    if (x.kind === 'deploy') { if (this.addresses.has(x.address!)) return 'FAILURE'; this.addresses.set(x.address!, x.id); }
    if (x.kind === 'key') { const c = this.keys.get(x.at)!; if (c.key !== x.by || c.counter !== x.counter) return 'PARTIAL_SUCCESS'; if (c.others) { this.thrown.push(x.id); delete c.others; } c.key = x.to!; c.counter++; }
    return 'SUCCESS';
  }
  /** A node takes the bytes. */
  relay(x: Tx, delay: number) {
    this.go(); if (x.status === 'FAILURE' && x.kind !== 'deploy') { const b = this.blocks[x.height!]; b.txs[b.txs.indexOf(x)] = { ...x }; x.height = x.time = x.status = x.fate = x.ready = undefined; } // (a transaction that failed as a whole left nothing: the same bytes can land after all)
    x.relayed.push(this.now()); if (x.ready === undefined) x.ready = this.now() + delay;
  }
  /** It can still get into a block. */
  live(x: Tx) { this.go(); return x.height === undefined && x.ready !== undefined && !x.dropped && x.ttl >= this.now() && !this.spent(x); }
  landed(f: (x: Tx) => boolean) { this.go(); return [...this.txs.values()].filter((x) => x.status === 'SUCCESS' && f(x)); }
}
export interface View { /** How many blocks it is behind, per request. */ lag: () => number; /** I751: how many blocks its lookup by id is behind the blocks it shows (F31: a replica that catches up inside one request). Only stories by hand have it. */ behind?: () => number; junk?: () => boolean }
const blk = (b: Block | undefined, top: number) => (b && b.h <= top ? { height: b.h, hash: b.hash, timestamp: b.time } : null);
/** The answer of an indexer to the questions of src/chain/{indexer,never}.ts. */
export function graphql(c: Chain, body: string, v: View): unknown {
  const { query: q, variables: vars = {} } = JSON.parse(body); if (/__typename \}"?$/.test(q) && q.length < 20) return { data: { __typename: 'Query' } };
  if (v.junk?.()) return { data: { block: { height: 'x' }, head: null } };
  const top = Math.max(1, c.top - v.lag()), found = top - (v.behind?.() ?? 0), data: Record<string, unknown> = {};
  for (const m of q.matchAll(/(?:(\w+): )?block(?:\(offset: \{ height: (\d+) \}\))? \{/g)) { // (what is asked of a transaction's own block is answered below: here it does no harm)
    const h = m[2] === undefined ? top : Number(m[2]), b = blk(c.blocks[h], top), full = /^ timestamp transactions \{/.test(q.slice(m.index! + m[0].length, m.index! + m[0].length + 30));
    data[m[1] ?? 'block'] = b && full ? { ...b, transactions: c.blocks[h].txs.map((x) => ({ identifiers: [x.id], transactionResult: { status: x.status } })) } : b;
  }
  for (const m of q.matchAll(/(\w+): transactions\(offset: \{ identifier: \$(\w+) \}\)/g)) { const x = c.txs.get(vars[m[2]]); data[m[1]] = x?.height !== undefined && x.height <= found ? [{ block: { height: x.height }, transactionResult: { status: x.status, segments: null }, contractActions: [] }] : []; }
  return { data };
}
