// lab fake chain + indexer + proof server + wallet (chain 'fake'). One FakeChain lives in the lab's parent process;
// devices reach it only through a Backend (in-process calls, IPC from a kill child, or a binding from a Chromium page),
// and the lab proxy (proxy.ts) sits between the subject and the Backend.
//
// Model (close to the indexer reader in src/chain/indexer.ts and the fake chains of test/calltx.unit.ts / settle.unit.ts):
//  - Chain time moves only when the chain is asked or when the lab advances it, never by itself. An ask moves it tickMs
//    (a lab second), so a subject that polls every 2 ms sees a block within milliseconds. That speed-up is for the first
//    fastAsks asks in a row (5 minutes of chain time); a subject that goes on asking after them waits by the clock on its
//    wall (call-guard's settling window, 30 s by default; an app's own timeout), and there chain time moves as fast as that
//    clock does. Otherwise 30 s of asking would be 4 hours of chain time and every TTL would pass inside one wait, which no
//    chain does. The count starts again with each proof, balance, submit and each time the lab moves the clock. The rule
//    is the same for every subject; none is told of it.
//  - A submitted tx lands blockMs of chain time after it was accepted, and only if that is not past its TTL. The lab can
//    give other results (FailFallible / FailEntirely / a late or re-landing, landingRule) and an indexer that lags
//    (headLagMs, staleMs); see Landing.
//  - observe(ids) answers explicitly: time read before the lookups, found (best status) or null, network = genesis.
//  - restart(): a new genesis, the old txs are gone (a devnet restart / testnet reset, scene 17).
//  - era: the ledger era the chain (and the SDK reading it) runs (scene 18 changes it).
//  - LAB3: a tx carries the wallet account that balanced it (scene 19 counts per account); graphql() answers the queries
//    of src/chain/indexer.ts (and a plain one-request lookup) from the same records, with two more indexer kinds
//    (scene 24): catchUp (an indexer catching up: in ONE request the lookups resolve at the height the request started
//    at, block fields at the height it reached) and replicaLagMs (requests alternate between an up-to-date replica and
//    one that lags; each answers consistently).
// No node: imports.

export type TxStatus = 'SucceedEntirely' | 'FailFallible' | 'FailEntirely';
export interface FakeTx { kind: 'lab-fake-tx'; stage: 'unproven' | 'proven' | 'finalized'; id: string; ttl: number; contract: string; psid: string; circuit: string; era: string; account?: string; /** LAB4 bench: the lab's tag of the device whose wallet balanced it (counting only; the chain model never reads it) */ device?: string }
/**
 * What a real indexer (4.x) says beside PARTIAL_SUCCESS: which segments of the tx were applied. The lab's circuit has all it does in
 * the fallible part of segment 1 (fake-sdk.ts inspect: fallibleIn [1]). Added after the T3 lab run on rc3 (I150): until then the lab
 * answered with no segments at all, which no indexer does (test/devnet/partly.ts).
 */
export const FAILED_SEGMENTS = [{ id: 0, success: true }, { id: 1, success: false }] as const;
export interface ChainAnswerWire { time: number; found: { txId: string; status: TxStatus; blockHeight: number; segments?: { id: number; success: boolean }[] } | null; network: string }

/** What a device's proxy calls. Every member is async and its arguments / results survive JSON and IPC. */
export interface Backend {
  prove(tx: FakeTx): Promise<FakeTx>;
  balance(tx: FakeTx, account?: string, device?: string): Promise<FakeTx>;
  submit(tx: FakeTx): Promise<string>;
  observe(ids: string[]): Promise<ChainAnswerWire>;
  genesis(): Promise<string>;
  queryTx(id: string): Promise<{ txId: string; status: string; blockHeight: number } | null>;
  now(): Promise<number>;
  era(): Promise<string>;
  /** LAB3 (E10): a GraphQL request to the indexer, as its JSON body; answers { data } or { errors }. */
  graphql(body: string): Promise<{ data?: any; errors?: { message: string }[] }>;
}
export const BACKEND_OPS = ['prove', 'balance', 'submit', 'observe', 'genesis', 'queryTx', 'now', 'era', 'graphql'] as const;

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
  /** Asks in a row that move chain time by tickMs each; after them it moves by the wall clock (see the header). */
  fastAsks = 300;
  private asked = 0; private askedAt = 0;
  blockMs = 6_000;
  ttlMs = 10 * 60_000;
  genesisHash = hex();
  /** LAB4 T0 (a6): names this chain instance in the hashes of blocks >= 1 (a re-created devnet keeps its genesis, not its block 1). */
  instance = this.genesisHash;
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
  /** LAB3 scene 24: an indexer catching up (graphql only). `at`: the chain time it has indexed up to; each request moves it by stepMs. */
  catchUp?: { at: number; stepMs: number };
  /** LAB3 scene 24#replica: every other graphql request goes to a replica this far behind (consistent in itself). */
  replicaLagMs = 0;
  gqlSeq = 0;
  readonly t0 = Date.parse('2026-12-19T12:00:00.000Z');
  height = 1;
  private recs = new Map<string, Rec>();
  stats = { proofs: 0, balances: 0, submits: 0, observes: 0 };

  private tick() {
    const now = Date.now();
    this.timeMs += ++this.asked <= this.fastAsks ? this.tickMs : Math.max(0, now - this.askedAt);
    this.askedAt = now;
  }
  /** A new step of a call, or the lab moved the clock: the next asks are fast again. */
  private fresh() { this.asked = 0; }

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
    return { time, found: r && status ? { txId: r.tx.id, status, blockHeight: this.heightOf(r), ...(status === 'FailFallible' ? { segments: FAILED_SEGMENTS.map((s) => ({ ...s })) } : {}) } : null };
  }

  async prove(tx: FakeTx): Promise<FakeTx> { this.fresh(); this.stats.proofs++; if (tx?.kind !== 'lab-fake-tx' || tx.stage !== 'unproven') throw new Error('proof server: not an unproven lab tx'); return { ...tx, stage: 'proven', ttl: tx.ttl || this.timeMs + this.ttlMs }; } // midnight-js gives a transaction its TTL before it is paid, and call-guard looks at it then (I460)
  async balance(tx: FakeTx, account?: string, device?: string): Promise<FakeTx> { this.fresh(); this.stats.balances++; if (tx?.stage !== 'proven') throw new Error('wallet: not a proven tx'); return { ...tx, stage: 'finalized', ttl: this.timeMs + this.ttlMs, ...(account ? { account } : {}), ...(device ? { device } : {}) }; } // the wallet sets the TTL and signs with its account (device: a lab tag for counting, LAB4 bench)
  async submit(tx: FakeTx): Promise<string> {
    this.fresh(); this.stats.submits++;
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
    this.tick();
    return { time, found, network: this.genesisHash };
  }
  async genesis() { return this.genesisHash; }
  async queryTx(id: string) {
    this.tick();
    return this.seen(id).found;
  }
  async now() { return this.timeMs - this.headLagMs; }
  async era() { return this.eraNow; }

  /** Block height at chain time t (one block per blockMs since t0) and a hash that names (network, height). */
  private hAt(t: number) { return Math.max(0, Math.floor((t - this.t0) / this.blockMs)); }
  private hash(h: number) { return h === 0 ? this.genesisHash : `${this.instance.slice(0, 48)}${h.toString(16).padStart(16, '0')}`; } // block 0 = genesis (I14); blocks >= 1 name the chain instance
  /**
   * LAB3: the indexer's GraphQL endpoint over the same records (fields of src/chain/indexer.ts v4, plus a one-request
   * lookup). Top-level fields only: block { height timestamp hash }, alias: block(offset: { height: N }) { ... },
   * alias: transactions(offset: { identifier: $v }) { block { height } transactionResult { status } }.
   */
  async graphql(body: string): Promise<{ data?: any; errors?: { message: string }[] }> {
    this.stats.observes++;
    let q: string, vars: Record<string, unknown>;
    try { const j = JSON.parse(body); q = String(j.query); vars = j.variables ?? {}; } catch { return { errors: [{ message: 'lab indexer: body is not JSON' }] }; }
    let fields: GqlField[];
    try { fields = topFields(q); } catch (e: any) { return { errors: [{ message: `lab indexer: ${e.message}` }] }; }
    // which view: a lagging replica every other request, or an indexer catching up (lookups first, block fields after)
    let view = this.timeMs - this.headLagMs;
    if (this.replicaLagMs && this.gqlSeq++ % 2 === 1) view = this.timeMs - this.replicaLagMs;
    let lookupAt = view, blockAt = view;
    if (this.catchUp) {
      lookupAt = Math.min(view, this.catchUp.at);
      if (fields.some((f) => f.name === 'block' && !/height/.test(f.args))) this.catchUp.at = Math.min(view, this.catchUp.at + this.catchUp.stepMs);
      blockAt = Math.min(view, this.catchUp.at);
    }
    const data: Record<string, unknown> = {}, GQL: Record<TxStatus, string> = { SucceedEntirely: 'SUCCESS', FailFallible: 'PARTIAL_SUCCESS', FailEntirely: 'FAILURE' };
    for (const f of fields) {
      if (f.name === 'block') {
        const m = /height:\s*(\d+)/.exec(f.args);
        const head = this.hAt(blockAt); const h = m ? Number(m[1]) : head;
        if (h > head) { data[f.alias] = null; continue; }
        const b: Record<string, unknown> = {};
        if (/\bheight\b/.test(f.sel)) b.height = h;
        if (/\btimestamp\b/.test(f.sel)) b.timestamp = m ? this.t0 + h * this.blockMs : blockAt;
        if (/\bhash\b/.test(f.sel)) b.hash = this.hash(h);
        if (/\btransactions\b/.test(f.sel)) { // the transactions of this block (call-guard I250): one the index does not show yet: the block is not there either
          const its = [...this.recs.values()].flatMap((r) => r.landings.filter((l) => this.hAt(l.at) === h).map((l) => ({ r, l })));
          if (its.some(({ r, l }) => l.at + r.staleMs > lookupAt)) { data[f.alias] = null; continue; }
          b.transactions = its.map(({ r, l }) => ({ identifiers: [r.tx.id], transactionResult: { status: GQL[l.status] } }));
        }
        data[f.alias] = b;
      } else if (f.name === 'transactions') {
        const v = /identifier:\s*\$(\w+)/.exec(f.args);
        const id = String(v ? vars[v[1]] : '').replace(/^0x/, '');
        const r = this.recs.get(id);
        data[f.alias] = !r ? [] : r.landings.filter((l) => l.at + r.staleMs <= lookupAt).map((l) => ({ hash: id, block: { height: this.hAt(l.at) }, transactionResult: { status: GQL[l.status], segments: l.status === 'FailFallible' ? FAILED_SEGMENTS : [] }, contractActions: [] }));
      } else return { errors: [{ message: `lab indexer: no field ${f.name}` }] };
    }
    this.tick();
    return { data };
  }

  // ---- lab controls (never reachable from a device) ----
  advance(ms: number) { this.fresh(); this.timeMs += ms; }
  /** Move chain time to `t` if it is not there yet. */
  advanceTo(t: number) { this.fresh(); if (t > this.timeMs) this.timeMs = t; }
  /** Past every TTL the lab gave out so far, plus the margin, plus the 30 s of 4.1.4. */
  advancePastTtl(marginMs: number) { this.fresh(); this.timeMs += this.ttlMs + marginMs + 31_000; }
  /** A new chain: the old txs are gone. keepGenesis: a re-created devnet with a deterministic genesis (only block 1 on differs; T0 a6). */
  restart(o: { keepGenesis?: boolean } = {}) { this.fresh(); if (!o.keepGenesis) this.genesisHash = hex(); this.instance = hex(); this.recs.clear(); this.height = 1; }
  /** The last tx the chain accepted (its TTL and accept time: scene 4 chain variants step time around them). */
  lastAccepted() { let l: Rec | undefined; for (const r of this.recs.values()) if (!l || r.acceptedAt >= l.acceptedAt) l = r; return l && { id: l.tx.id, ttl: l.tx.ttl, acceptedAt: l.acceptedAt }; }
  /** Calls of one private state whose effect is on the chain now (best result SucceedEntirely), as the chain (not the indexer) sees them; of one wallet account if given (scene 19). */
  landed(contract: string, psid: string, account?: string, device?: string) { let n = 0; for (const r of this.recs.values()) if (r.tx.contract === contract && r.tx.psid === psid && (account === undefined || r.tx.account === account) && (device === undefined || r.tx.device === device) && this.best(r, this.timeMs, false) === 'SucceedEntirely') n++; return n; }
  /** LAB4 bench: landed calls per device tag (untagged under ''). */
  landedByDevice(contract: string, psid: string) { const m: Record<string, number> = {}; for (const r of this.recs.values()) if (r.tx.contract === contract && r.tx.psid === psid && this.best(r, this.timeMs, false) === 'SucceedEntirely') m[r.tx.device ?? ''] = (m[r.tx.device ?? ''] ?? 0) + 1; return m; }
  /** Calls of one private state recorded as failed only (FailFallible / FailEntirely), as the chain sees them now. */
  failed(contract: string, psid: string) { let n = 0; for (const r of this.recs.values()) { const b = this.best(r, this.timeMs, false); if (r.tx.contract === contract && r.tx.psid === psid && b && b !== 'SucceedEntirely') n++; } return n; }
  accepted(contract: string, psid: string) { let n = 0; for (const r of this.recs.values()) if (r.tx.contract === contract && r.tx.psid === psid) n++; return n; }
}

/** A Backend whose calls are counted per op (the R-6 check that a device used the chain only through its proxy). */
export function countingBackend(b: Backend, counts: Record<string, number>): Backend {
  const out: any = {};
  for (const k of BACKEND_OPS) out[k] = (...a: any[]) => { counts[k] = (counts[k] ?? 0) + 1; return (b as any)[k](...a); };
  return out;
}

interface GqlField { alias: string; name: string; args: string; sel: string }
/** The top-level fields of a GraphQL query (alias, name, raw args, raw selection). Enough for the lab's fixed queries. */
function topFields(q: string): GqlField[] {
  let i = q.indexOf('{'); if (i < 0) throw new Error('no selection');
  // skip `query (...)`: the first { after the variable list
  const p = q.indexOf('('); if (p >= 0 && p < i && /^\s*query\b/.test(q)) { let d = 0, j = p; for (; j < q.length; j++) { if (q[j] === '(') d++; else if (q[j] === ')' && --d === 0) break; } i = q.indexOf('{', j); }
  i++;
  const out: GqlField[] = [];
  const ws = () => { while (i < q.length && /[\s,]/.test(q[i])) i++; };
  const ident = () => { const m = /^[A-Za-z_][\w]*/.exec(q.slice(i)); if (!m) throw new Error(`bad field at ${i}`); i += m[0].length; return m[0]; };
  const group = (open: string, close: string) => { const s = i; let d = 0; for (; i < q.length; i++) { if (q[i] === open) d++; else if (q[i] === close && --d === 0) { i++; return q.slice(s + 1, i - 1); } } throw new Error('unbalanced'); };
  for (;;) {
    ws(); if (i >= q.length) throw new Error('unterminated'); if (q[i] === '}') break;
    let alias = ident(); let name = alias; ws();
    if (q[i] === ':') { i++; ws(); name = ident(); ws(); }
    const args = q[i] === '(' ? group('(', ')') : ''; ws();
    const sel = q[i] === '{' ? group('{', '}') : '';
    out.push({ alias, name, args, sel });
  }
  return out;
}
