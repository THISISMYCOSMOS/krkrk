// The demo's chain: the lab's fake chain + indexer + proof server + wallet (lab/engine/fake-chain.ts), run inside the
// page (no network), kept in this profile's localStorage so a reload or a closed tab finds the same chain. The genesis
// hash is fixed, so a new profile reads the same network (its chain history starts empty: a demo limit).
// Demo-only knobs (never part of a DApp): slow blocks, an indexer outage, a partly applied tx, a swallowed tx, time.
import { FakeChain, type Backend, type ChainAnswerWire, type FakeTx } from '../lab/engine/fake-chain.ts';

const STORE = 'cg-demo-chain';
export const GENESIS = 'de'.repeat(32);
export const NETWORK_ID = 'demo-fake';

export interface Knobs { slow: boolean; offline: boolean; partial: boolean; swallow: boolean }

export class DemoChain extends FakeChain {
  knobs: Knobs = { slow: false, offline: false, partial: false, swallow: false };
  partialIds = new Set<string>();
  private listeners = new Set<() => void>();

  constructor() {
    super();
    this.genesisHash = GENESIS;
    this.load();
  }
  private recsMap(): Map<string, { tx: FakeTx; acceptedAt: number; landAt: number; height?: number }> { return (this as any).recs; }
  private load() {
    const raw = globalThis.localStorage?.getItem(STORE);
    if (!raw) return;
    const s = JSON.parse(raw);
    this.timeMs = s.timeMs; this.height = s.height; this.knobs = { ...this.knobs, ...s.knobs };
    this.partialIds = new Set(s.partial ?? []);
    for (const [id, r] of s.recs) this.recsMap().set(id, { ...r, landAt: r.landAt === null ? Infinity : r.landAt });
  }
  save() {
    const recs = [...this.recsMap()].map(([id, r]) => [id, { ...r, landAt: Number.isFinite(r.landAt) ? r.landAt : null }]);
    globalThis.localStorage?.setItem(STORE, JSON.stringify({ timeMs: this.timeMs, height: this.height, knobs: this.knobs, partial: [...this.partialIds], recs }));
    for (const f of [...this.listeners]) f();
  }
  onChange(f: () => void) { this.listeners.add(f); return () => { this.listeners.delete(f); }; }
  set(k: Partial<Knobs>) { this.knobs = { ...this.knobs, ...k }; this.save(); }

  override async submit(tx: FakeTx): Promise<string> {
    this.blockMs = this.knobs.slow ? 5 * 60_000 : 6_000;
    this.swallow = this.knobs.swallow;
    const id = await super.submit(tx);
    if (this.knobs.partial) this.partialIds.add(id);
    this.save();
    return id;
  }
  override async observe(ids: string[]): Promise<ChainAnswerWire> {
    const a = await super.observe(ids);
    this.save();
    if (a.found && this.partialIds.has(a.found.txId)) return { ...a, found: { ...a.found, status: 'FailFallible' } };
    return a;
  }
  override async queryTx(id: string) {
    const r = await super.queryTx(id);
    this.save();
    return r && this.partialIds.has(id) ? { ...r, status: 'FailFallible' } : r;
  }
  override async prove(tx: FakeTx) { const r = await super.prove(tx); this.save(); return r; }
  override async balance(tx: FakeTx) { const r = await super.balance(tx); this.save(); return r; }
  override advance(ms: number) { super.advance(ms); this.save(); }
  override advancePastTtl(marginMs: number) { super.advancePastTtl(marginMs); this.save(); }
  /** Votes (SucceedEntirely) of one private state, as the chain sees them now. */
  votes(contract: string, psid: string) {
    let n = 0;
    for (const [id, r] of this.recsMap()) if (r.tx.contract === contract && r.tx.psid === psid && r.landAt <= this.timeMs && r.landAt <= r.tx.ttl && !this.partialIds.has(id)) n++;
    return n;
  }
  /** The head block for the backup anchor (portable AnchorReader, vault archive). */
  async anchor() { return { genesis: this.genesisHash, height: this.height, blockHash: this.height.toString(16).padStart(64, '0'), chainTime: new Date(this.timeMs).toISOString() }; }
}

/** The indexer (observe, queryTx, genesis, anchor) as the device reaches it: down while the offline knob is on. */
export function backendOf(c: DemoChain): Backend & { anchor(): Promise<Awaited<ReturnType<DemoChain['anchor']>>> } {
  const down = () => { if (c.knobs.offline) throw new Error('indexer: 503 Service Unavailable (demo outage)'); };
  return {
    prove: (tx) => c.prove(tx), balance: (tx) => c.balance(tx), submit: (tx) => c.submit(tx),
    observe: async (ids) => { down(); return c.observe(ids); },
    genesis: async () => { down(); return c.genesis(); },
    queryTx: async (id) => { down(); return c.queryTx(id); },
    now: () => c.now(), era: () => c.era(),
    anchor: async () => { down(); return c.anchor(); },
  };
}
