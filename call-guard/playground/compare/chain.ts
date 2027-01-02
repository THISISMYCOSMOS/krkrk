// The comparison page's chain: the lab's fake chain, living in the outer page so that it goes on while an app is off.
// Chain time follows the wall clock (no speed-up): proving and the block take long enough to press "off" in between.
import { FakeChain, type FakeTx } from '../../lab/engine/fake-chain.ts';

export const PROVE_MS = 3_000, BLOCK_MS = 8_000;
export const CONTRACT = 'c0'.repeat(32);
export type Side = 'plain' | 'guarded';
export type Choice = 'yes' | 'no';
/** What a tx shows publicly: a commitment (vote), or the opened ballot (reveal). */
export interface Pub { commitment?: string; choice?: Choice }
export type VoteTx = FakeTx & { pub: Pub };
/** What the contract holds for one voter. */
export interface Ledger { commitment?: string; revealed?: Choice }
/** Where a side's running call is, as the outer page sees it from the calls that reach it. */
export type Stage = 'none' | 'proving' | 'block' | 'landed';

export class CompareChain extends FakeChain {
  stage: Record<Side, Stage> = { plain: 'none', guarded: 'none' };
  private last = Date.now();
  constructor() {
    super();
    this.genesisHash = 'de'.repeat(32);
    this.tickMs = 0; this.fastAsks = Infinity; this.blockMs = BLOCK_MS;
    // the contract takes one vote per voter: a second one sent before the first is in a block is refused there
    this.landingRule = (tx, at) => [{ at: at + this.blockMs, status: tx.circuit === 'vote' && this.txs(tx.psid as Side).some((r) => r.tx.circuit === 'vote') ? 'FailEntirely' : 'SucceedEntirely' }];
  }
  /** Called on a timer and before every answer: chain time = real time. */
  sync() { const n = Date.now(); this.advance(n - this.last); this.last = n; for (const s of ['plain', 'guarded'] as const) if (this.stage[s] === 'block' && !this.waiting(s)) this.stage[s] = 'landed'; }
  private txs(side: Side): { tx: VoteTx; landings: { at: number; status: string }[] }[] { return [...(this as any).recs.values()].filter((r: any) => r.tx.psid === side); }
  private waiting(side: Side) { return this.txs(side).some((r) => r.landings.some((l) => l.at > this.timeMs)); }
  ledger(side: Side): Ledger {
    const out: Ledger = {};
    for (const r of this.txs(side)) if (r.landings.some((l) => l.at <= this.timeMs && l.status === 'SucceedEntirely')) { if (r.tx.circuit === 'vote') out.commitment ??= r.tx.pub.commitment; else out.revealed ??= r.tx.pub.choice; }
    return out;
  }
  /** One request of an app (JSON in, JSON out). */
  async serve(side: Side, op: string, args: any[]): Promise<unknown> {
    this.sync();
    if (op === 'ledger') return this.ledger(side);
    if (op === 'prove') { this.stage[side] = 'proving'; await new Promise((r) => setTimeout(r, PROVE_MS)); return this.prove(args[0]); }
    if (op === 'submit') { const id = await this.submit(args[0]); this.stage[side] = 'block'; return id; }
    if (['balance', 'observe', 'genesis', 'queryTx', 'now', 'era', 'graphql'].includes(op)) return (this as any)[op](...args);
    throw new Error(`no such request: ${op}`);
  }
  /** The app was turned off: a proof it asked for reaches nobody. */
  off(side: Side) { if (this.stage[side] === 'proving') this.stage[side] = 'none'; }
}
