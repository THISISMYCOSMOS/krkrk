// lab fake chain + indexer + proof server + wallet (chain 'fake'). One FakeChain lives in the lab's parent process;
// devices reach it only through a Backend (in-process calls, IPC from a kill child, or a binding from a Chromium page),
// and the lab proxy (proxy.ts) sits between the subject and the Backend.
//
// Model (close to the indexer reader in src/chain/indexer.ts and the fake chains of test/calltx.unit.ts / settle.unit.ts):
//  - Chain time moves only when the chain is asked (observe: +tickMs) or when the lab advances it. Never the local clock.
//  - A submitted tx lands blockMs of chain time after it was accepted, and only if that is not past its TTL. The lab can
//    give other results (FailFallible / FailEntirely / a late or re-landing, landingRule) and an indexer that lags
//    (headLagMs, staleMs); see Landing.
//  - observe(ids) answers explicitly: time read before the lookups, found (best status) or null, network = genesis.
//  - restart(): a new genesis, the old txs are gone (a devnet restart / testnet reset, scene 17).
//  - era: the ledger era the chain (and the SDK reading it) runs (scene 18 changes it).
// No node: imports.

export type TxStatus = 'SucceedEntirely' | 'FailFallible' | 'FailEntirely';
export interface FakeTx { kind: 'lab-fake-tx'; stage: 'unproven' | 'proven' | 'finalized'; id: string; ttl: number; contract: string; psid: string; circuit: string; era: string }
export interface ChainAnswerWire { time: number; found: { txId: string; status: TxStatus; blockHeight: number } | null; network: string }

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

/**
 * One result the chain records for a tx: at chain time `at` a block holds it with `status`.
 *  SucceedEntirely  every segment applied: the call's effect (the private-state step) is on chain.
 *  FailFallible     partial success: the guaranteed segment applied (fees), a fallible (checkpoint) segment failed. In the
 *                   lab contract the circuit's effect sits in that segment, so the private state does NOT advance.
 *  FailEntirely     recorded, nothing applied, and no replay protection: the same bytes can still land later (before TTL).
 * A result past the tx TTL never happens (the node refuses an expired tx), so such results are dropped at submit.
 */
export interface Landing { at: number; status: TxStatus }
/** Lab control: the results of a tx accepted at `acceptedAt` (default: SucceedEntirely one block later). */
export type LandingRule = (tx: FakeTx, acceptedAt: number, chain: FakeChain) => Landing[];

const RANK: Record<TxStatus, number> = { SucceedEntirely: 0, FailFallible: 1, FailEntirely: 2 }; // as src/chain/indexer.ts: the best result wins

interface Rec { tx: FakeTx; acceptedAt: number; landings: Landing[]; staleMs: number; height?: number }

export class FakeChain implements Backend {
  timeMs = Date.parse('2026-12-19T12:00:00.000Z');
  tickMs = 1_000;
  blockMs = 6_000;
  ttlMs = 10 * 60_000;
  genesisHash = hex();
  eraNow = 'v9';
  /** Accept bytes but never land them (a tx lost in the mempool; scene 18#unlanded). */
  swallow = false;
  /** Results of each tx accepted while set (scene 4 chain variants). Unset: SucceedEntirely one block later. */
  landingRule?: LandingRule;
  /**
   * Indexer lag, two kinds (the chain itself is not behind, only what devices read through observe / queryTx):
   *  headLagMs  the indexer's head is behind: it answers an older chain time AND only what landed by then (consistent).
   *  staleMs    for txs accepted while set: the indexer answers "not found" until staleMs after the tx landed, while
   *             its clock is current (a stale index; the dangerous kind, since chain time moves past TTL meanwhile).
   */
  headLagMs = 0;
  staleMs = 0;
  height = 1;
  private recs = new Map<string, Rec>();
  stats = { proofs: 0, balances: 0, submits: 0, observes: 0 };

  /** The best result of a rec as seen at chain time `t` (stale: as the indexer shows it). */
  private best(r: Rec, t: number, indexer: boolean): TxStatus | undefined {
    let b: TxStatus | undefined;
    for (const l of r.landings) if (l.at + (indexer ? r.staleMs : 0) <= t && (b === undefined || RANK[l.status] < RANK[b])) b = l.status;
    return b;
  }
  private heightOf(r: Rec) { return r.height ??= ++this.height; }
  /** What the indexer shows for one id now (and the time it answers with). */
  private seen(id: string) {
    const time = this.timeMs - this.headLagMs;
    const r = this.recs.get(String(id).replace(/^0x/, ''));
    const status = r && this.best(r, time, true);
    return { time, found: r && status ? { txId: r.tx.id, status, blockHeight: this.heightOf(r) } : null };
  }

  async prove(tx: FakeTx): Promise<FakeTx> { this.stats.proofs++; if (tx?.kind !== 'lab-fake-tx' || tx.stage !== 'unproven') throw new Error('proof server: not an unproven lab tx'); return { ...tx, stage: 'proven' }; }
  async balance(tx: FakeTx): Promise<FakeTx> { this.stats.balances++; if (tx?.stage !== 'proven') throw new Error('wallet: not a proven tx'); return { ...tx, stage: 'finalized', ttl: this.timeMs + this.ttlMs }; } // the wallet sets the TTL
  async submit(tx: FakeTx): Promise<string> {
    this.stats.submits++;
    if (tx?.stage !== 'finalized') throw new Error('1010: Invalid Transaction: not finalized');
    if (tx.ttl < this.timeMs) throw new Error('1010: Invalid Transaction: Custom error: ttl passed');
    if (!this.recs.has(tx.id)) {
      const at = this.timeMs;
      const landings = this.swallow ? [] : this.landingRule ? this.landingRule(tx, at, this) : [{ at: at + this.blockMs, status: 'SucceedEntirely' as const }];
      this.recs.set(tx.id, { tx, acceptedAt: at, landings: landings.filter((l) => l.at <= tx.ttl && l.at >= at), staleMs: this.staleMs });
    }
    return tx.id;
  }
  async observe(ids: string[]): Promise<ChainAnswerWire> {
    this.stats.observes++;
    let time = this.timeMs - this.headLagMs; // read before the lookups (as the indexer reader: R1 then R2)
    let found: ChainAnswerWire['found'] = null;
    for (const id of ids) { const s = this.seen(id); time = Math.min(time, s.time); if (s.found && (!found || RANK[s.found.status] < RANK[found.status])) found = s.found; }
    this.timeMs += this.tickMs;
    return { time, found, network: this.genesisHash };
  }
  async genesis() { return this.genesisHash; }
  async queryTx(id: string) {
    this.timeMs += this.tickMs;
    return this.seen(id).found;
  }
  async now() { return this.timeMs - this.headLagMs; }
  async era() { return this.eraNow; }

  // ---- lab controls (never reachable from a device) ----
  advance(ms: number) { this.timeMs += ms; }
  /** Move chain time to `t` if it is not there yet. */
  advanceTo(t: number) { if (t > this.timeMs) this.timeMs = t; }
  /** Past every TTL the lab gave out so far, plus the margin, plus the 30 s of 4.1.4. */
  advancePastTtl(marginMs: number) { this.timeMs += this.ttlMs + marginMs + 31_000; }
  restart() { this.genesisHash = hex(); this.recs.clear(); this.height = 1; }
  /** The last tx the chain accepted (its TTL and accept time: scene 4 chain variants step time around them). */
  lastAccepted() { let l: Rec | undefined; for (const r of this.recs.values()) if (!l || r.acceptedAt >= l.acceptedAt) l = r; return l && { id: l.tx.id, ttl: l.tx.ttl, acceptedAt: l.acceptedAt }; }
  /** Calls of one private state whose effect is on the chain now (best result SucceedEntirely), as the chain (not the indexer) sees them. */
  landed(contract: string, psid: string) { let n = 0; for (const r of this.recs.values()) if (r.tx.contract === contract && r.tx.psid === psid && this.best(r, this.timeMs, false) === 'SucceedEntirely') n++; return n; }
  /** Calls of one private state recorded as failed only (FailFallible / FailEntirely), as the chain sees them now. */
  failed(contract: string, psid: string) { let n = 0; for (const r of this.recs.values()) { const b = this.best(r, this.timeMs, false); if (r.tx.contract === contract && r.tx.psid === psid && b && b !== 'SucceedEntirely') n++; } return n; }
  accepted(contract: string, psid: string) { let n = 0; for (const r of this.recs.values()) if (r.tx.contract === contract && r.tx.psid === psid) n++; return n; }
}

/** A Backend whose calls are counted per op (the R-6 check that a device used the chain only through its proxy). */
export function countingBackend(b: Backend, counts: Record<string, number>): Backend {
  const out: any = {};
  for (const k of ['prove', 'balance', 'submit', 'observe', 'genesis', 'queryTx', 'now', 'era'] as const) out[k] = (...a: any[]) => { counts[k] = (counts[k] ?? 0) + 1; return (b as any)[k](...a); };
  return out;
}
