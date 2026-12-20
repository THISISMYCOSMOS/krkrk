// lab fake chain + indexer + proof server + wallet (chain 'fake'). One FakeChain lives in the lab's parent process;
// devices reach it only through a Backend (in-process calls, IPC from a kill child, or a binding from a Chromium page),
// and the lab proxy (proxy.ts) sits between the subject and the Backend.
//
// Model (close to the indexer reader in src/chain/indexer.ts and the fake chains of test/calltx.unit.ts / settle.unit.ts):
//  - Chain time moves only when the chain is asked (observe: +tickMs) or when the lab advances it. Never the local clock.
//  - A submitted tx lands blockMs of chain time after it was accepted, and only if that is not past its TTL.
//  - observe(ids) answers explicitly: time read before the lookups, found (best status) or null, network = genesis.
//  - restart(): a new genesis, the old txs are gone (a devnet restart / testnet reset, scene 17).
//  - era: the ledger era the chain (and the SDK reading it) runs (scene 18 changes it).
// No node: imports.

export interface FakeTx { kind: 'lab-fake-tx'; stage: 'unproven' | 'proven' | 'finalized'; id: string; ttl: number; contract: string; psid: string; circuit: string; era: string }
export interface ChainAnswerWire { time: number; found: { txId: string; status: 'SucceedEntirely' | 'FailFallible' | 'FailEntirely'; blockHeight: number } | null; network: string }

/** What a device's proxy calls. Every member is async and its arguments / results survive JSON and IPC. */
export interface Backend {
  prove(tx: FakeTx): Promise<FakeTx>;
  balance(tx: FakeTx): Promise<FakeTx>;
  submit(tx: FakeTx): Promise<string>;
  observe(ids: string[]): Promise<ChainAnswerWire>;
  genesis(): Promise<string>;
  queryTx(id: string): Promise<{ txId: string; status: string; blockHeight: number } | null>;
  now(): Promise<number>;
  era(): Promise<string>;
}

export const hex = (n = 32) => Array.from(globalThis.crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');

interface Rec { tx: FakeTx; acceptedAt: number; landAt: number; height?: number }

export class FakeChain implements Backend {
  timeMs = Date.parse('2026-12-19T12:00:00.000Z');
  tickMs = 1_000;
  blockMs = 6_000;
  ttlMs = 10 * 60_000;
  genesisHash = hex();
  eraNow = 'v9';
  /** Accept bytes but never land them (a tx lost in the mempool; scene 18#unlanded). */
  swallow = false;
  height = 1;
  private recs = new Map<string, Rec>();
  stats = { proofs: 0, balances: 0, submits: 0, observes: 0 };

  private visible(r: Rec) { return r.landAt <= this.timeMs && r.landAt <= r.tx.ttl; }
  private heightOf(r: Rec) { return r.height ??= ++this.height; }

  async prove(tx: FakeTx): Promise<FakeTx> { this.stats.proofs++; if (tx?.kind !== 'lab-fake-tx' || tx.stage !== 'unproven') throw new Error('proof server: not an unproven lab tx'); return { ...tx, stage: 'proven' }; }
  async balance(tx: FakeTx): Promise<FakeTx> { this.stats.balances++; if (tx?.stage !== 'proven') throw new Error('wallet: not a proven tx'); return { ...tx, stage: 'finalized', ttl: this.timeMs + this.ttlMs }; } // the wallet sets the TTL
  async submit(tx: FakeTx): Promise<string> {
    this.stats.submits++;
    if (tx?.stage !== 'finalized') throw new Error('1010: Invalid Transaction: not finalized');
    if (tx.ttl < this.timeMs) throw new Error('1010: Invalid Transaction: Custom error: ttl passed');
    if (!this.recs.has(tx.id)) this.recs.set(tx.id, { tx, acceptedAt: this.timeMs, landAt: this.swallow ? Infinity : this.timeMs + this.blockMs });
    return tx.id;
  }
  async observe(ids: string[]): Promise<ChainAnswerWire> {
    this.stats.observes++;
    const time = this.timeMs; // read before the lookups (as the indexer reader: R1 then R2)
    this.timeMs += this.tickMs;
    for (const id of ids) {
      const r = this.recs.get(String(id).replace(/^0x/, ''));
      if (r && this.visible(r)) return { time, found: { txId: r.tx.id, status: 'SucceedEntirely', blockHeight: this.heightOf(r) }, network: this.genesisHash };
    }
    return { time, found: null, network: this.genesisHash };
  }
  async genesis() { return this.genesisHash; }
  async queryTx(id: string) {
    this.timeMs += this.tickMs;
    const r = this.recs.get(id);
    return r && this.visible(r) ? { txId: id, status: 'SucceedEntirely', blockHeight: this.heightOf(r) } : null;
  }
  async now() { return this.timeMs; }
  async era() { return this.eraNow; }

  // ---- lab controls (never reachable from a device) ----
  advance(ms: number) { this.timeMs += ms; }
  /** Past every TTL the lab gave out so far, plus the margin, plus the 30 s of 4.1.4. */
  advancePastTtl(marginMs: number) { this.timeMs += this.ttlMs + marginMs + 31_000; }
  restart() { this.genesisHash = hex(); this.recs.clear(); this.height = 1; }
  /** Landed SucceedEntirely txs of one private state, as the chain sees them now. */
  landed(contract: string, psid: string) { let n = 0; for (const r of this.recs.values()) if (r.tx.contract === contract && r.tx.psid === psid && this.visible(r)) n++; return n; }
  accepted(contract: string, psid: string) { let n = 0; for (const r of this.recs.values()) if (r.tx.contract === contract && r.tx.psid === psid) n++; return n; }
}

/** A Backend whose calls are counted per op (the R-6 check that a device used the chain only through its proxy). */
export function countingBackend(b: Backend, counts: Record<string, number>): Backend {
  const out: any = {};
  for (const k of ['prove', 'balance', 'submit', 'observe', 'genesis', 'queryTx', 'now', 'era'] as const) out[k] = (...a: any[]) => { counts[k] = (counts[k] ?? 0) + 1; return (b as any)[k](...a); };
  return out;
}
