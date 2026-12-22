// F1 / F2: the cut grid for flow (FINAL-PLAN 3 ②, MASTER-PLAN C7 / M3).
//
// One intent (the person presses "increment" once) per cell. Cut points: the lab's 9 (lab/engine/proxy.ts), method
// 'block' (in-process: at the point the device is cut off; then the device is opened again on the same durable
// journal, private-state store and intent store). Fresh fake chain and contract per cell. Rows beyond the 9 points:
// baseline (no cut), fail-entirely-final (the chain records FailEntirely, nothing more), fail-entirely-replay (the chain
// records FailEntirely and the same bytes land later before TTL: why call-guard never drops a FailEntirely before TTL + margin,
// a model assumption, reported apart from F1).
//
// Arms:
//   A flow:  guard.callTx through createFlow (retry only on not-sent / dropped), resume() on reopen; the guard's events
//            go to flow.onEvent (flow records its journal entry id). A0: the same without the events (an app that did
//            not wire them): reported apart, it may stop for a person more often but must not double or lose.
//   B plain SDK + backoff retry (seabattle retryWithBackoff shape): any error -> try again, up to 3 tries per session;
//            on reopen the app tries again if its intent is not marked done.
//   C as B, but a midnight-js 6.0.0 TxFailedError's privateState is stored at once and the call is sent again (M3 third arm).
//
// Judged after the last session, with chain time past every TTL + margin (anything still in flight landed or never
// will): L = SucceedEntirely txs of the private state on chain, D = the device's count (private state). ok: L = D and
// L <= 1. double: L > 1. lost: D < L. ahead: D > L. Also reported: fulfilled (L = 1), sends (chain submits).
// R-6: a cut cell whose point was not reached is 'unverified' (counted apart, neither pass nor fail).
//
// F1 (threshold, FINAL-PLAN): arm A, 9 points x 10 runs: L = D in every cell, double 0.
// F2 (reported as found): arm B and arm C on the same grid show >= 1 double or lost cell.
// node test/flow.grid.ts [--runs 10] [--log test/logs/flow-F1F2.txt]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { TxFailedError } from '@midnightntwrk/midnight-js-contracts';
import { createCallGuard, MemoryJournalStore, NotSentError } from '../src/index.ts';
import { createFlow, MemoryIntentStore, type FlowResult } from '../flow/index.ts';
import { FakeChain, hex, type FakeTx } from '../lab/engine/fake-chain.ts';
import { fakeSdk } from '../lab/engine/fake-sdk.ts';
import { makeProxy } from '../lab/engine/proxy.ts';
import { MemoryKv } from '../lab/engine/kv.ts';
import type { Point } from '../lab/engine/contract.ts';

const arg = (n: string, d: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const RUNS = Number(arg('--runs', '10'));
const LOG = arg('--log', '');
const POINTS: Point[] = ['before-prove', 'during-prove', 'before-submit', 'after-submit', 'after-return', 'before-store', 'before-cleanup', 'indexer-cut', 'wallet-submit-error'];
const EXTRA = ['baseline', 'fail-entirely-final', 'fail-entirely-replay'] as const;
type RowName = Point | typeof EXTRA[number];
type Arm = 'A-flow' | 'A0-flow-no-events' | 'B-backoff' | 'C-store-from-error' | 'M1-i35-lie' | 'M1u-lie-no-events' | 'M2-lie-bypass';
// Harness checks (does the grid see a broken flow?):
//  M1: arm A whose guard wrapper re-throws every CallNotStoredError as a NotSentError, so flow believes "not sent"
//      after a hand-over (the I35 mistake). Reported as found: the retry still goes through guard.callTx, whose B1
//      self-heal settles the earlier entry first, so it may well stay green (the guard's slot is the second wall).
//      M1 runs with the guard's events wired (flow sees the hand-over, so "not sent" after it is not taken: REPORT §1
//      rule); M1u is the same lie with no events (flow then has only the lie to go on), reported apart.
//  M2: M1u, and every send after the first goes around the guard (plain submitCallTx). Must go red.
const ARMS: Arm[] = ['A-flow', 'A0-flow-no-events', 'B-backoff', 'C-store-from-error', 'M1-i35-lie', 'M1u-lie-no-events', 'M2-lie-bypass'];
const TIMING = { waitMs: 300, pollMs: 1, ttlMarginMs: 120_000 };
const PSID = 'ps1';
const SCOPE = 'acct-1';

/** FakeChain that records the next submitted tx as FailEntirely; in 'replay' the same bytes land replayMs later. */
class FailChain extends FakeChain {
  failNext: boolean;
  replay: boolean;
  replayMs = 60_000;
  private failed = new Map<string, { tx: FakeTx; at: number; replayed: boolean }>();
  constructor(o: { failNext: boolean; replay: boolean }) { super(); this.failNext = o.failNext; this.replay = o.replay; }
  /** Synchronous on purpose: FakeChain.submit records before its first await, so the replay is in before we go on. */
  private replays() {
    for (const f of this.failed.values()) {
      if (!this.replay || f.replayed || this.timeMs < f.at + this.replayMs) continue;
      f.replayed = true;
      const now = this.timeMs; this.timeMs = f.at + this.replayMs; // the bytes were accepted again at that chain time
      try { void super.submit(f.tx); } finally { this.timeMs = now; }
    }
  }
  override landed(contract: string, psid: string) { this.replays(); return super.landed(contract, psid); }
  private failedNow(id: string, time: number) { const f = this.failed.get(String(id).replace(/^0x/, '')); return f && time >= f.at + this.blockMs ? f : undefined; }
  override async submit(tx: FakeTx): Promise<string> {
    if (this.failNext && tx?.stage === 'finalized' && tx.ttl >= this.timeMs) {
      this.failNext = false; this.stats.submits++;
      this.failed.set(tx.id, { tx, at: this.timeMs, replayed: false });
      return tx.id;
    }
    return super.submit(tx);
  }
  override async observe(ids: string[]) {
    this.replays();
    const a = await super.observe(ids);
    if (a.found) return a;
    for (const id of ids) if (this.failedNow(id, a.time)) return { ...a, found: { txId: String(id).replace(/^0x/, ''), status: 'FailEntirely' as const, blockHeight: 99 } };
    return a;
  }
  override async queryTx(id: string) {
    this.replays();
    const r = await super.queryTx(id);
    if (r) return r;
    return this.failedNow(id, this.timeMs) ? { txId: id, status: 'FailEntirely', blockHeight: 99 } : null;
  }
}

interface Cell { arm: Arm; row: RowName; run: number; L: number; D: number; result: 'ok' | 'double' | 'lost' | 'ahead' | 'unverified'; fulfilled: boolean; sends: number; note: string }

async function runCell(arm: Arm, row: RowName, run: number): Promise<Cell> {
  const chain = row.startsWith('fail-entirely') ? new FailChain({ failNext: true, replay: row === 'fail-entirely-replay' }) : new FakeChain();
  const address = hex(32);
  const marker = `MARK-${hex(4)}`;
  const sdk = fakeSdk({ marker, era: 'v9' });
  const kvMap = new Map<string, string>();        // the device's durable private-state store
  const journal = new MemoryJournalStore();       // durable across reopenings (same device)
  const intents = new MemoryIntentStore();        // the app's durable intent store (arm A)
  let appDone = false;                            // arm B/C app's own "done" mark (durable)
  const point = (POINTS as string[]).includes(row) ? row as Point : undefined;
  const notes: string[] = [];
  let reached = false;
  const options = { contractAddress: address, privateStateId: PSID, circuitId: 'increment' };

  const open = (cut?: Point) => makeProxy({ backend: chain, kv: new MemoryKv(kvMap), method: 'block', point: cut, waitMs: TIMING.waitMs, pollMs: TIMING.pollMs, coinPublicKey: SCOPE });
  const deviceCount = async () => { const s: any = await new MemoryKv(kvMap).get(PSID); return s && typeof s.count === 'bigint' ? Number(s.count) : 0; };

  let sentThroughGuard = 0;
  if (arm.startsWith('A') || arm.startsWith('M')) {
    const session = (cut?: Point) => {
      const px = open(cut);
      // the guard's events name the intent's journal entry for flow (flow/README: onEvent: (e) => flow.onEvent(e))
      const ev: { flow?: ReturnType<typeof createFlow> } = {};
      const guard = createCallGuard(px.providers, { journal, chain: px.providers.indexer, sdk, scope: SCOPE, waitMs: TIMING.waitMs, pollMs: TIMING.pollMs, ttlMarginMs: TIMING.ttlMarginMs, onEvent: (e) => ev.flow?.onEvent(e) });
      const liar = (e: any) => (typeof e?.outcome === 'string' && e?.entry ? new NotSentError(e.message) : e);
      const lie = arm === 'M1-i35-lie' || arm === 'M1u-lie-no-events' ? {
        reconcile: guard.reconcile,
        callTx: async (o: any) => { try { return await guard.callTx(o); } catch (e) { throw liar(e); } },
      } : arm === 'M2-lie-bypass' ? {
        reconcile: guard.reconcile,
        callTx: async (o: any) => {
          if (sentThroughGuard++ === 0) { try { return await guard.callTx(o); } catch (e) { throw liar(e); } }
          try { return await (sdk as any).submitCallTx(px.providers, o); } catch (e: any) { throw new NotSentError(String(e?.message ?? e)); }
        },
      } : guard;
      const flow = createFlow({
        guard: lie, scope: SCOPE, intents, readState: (_a, id) => px.providers.privateStateProvider.get(id),
        sleep: async (ms) => { chain.advance(ms); }, maxWaitMs: 15 * 60_000, maxWaits: 3, maxRetries: 2,
      });
      if (arm === 'A-flow' || arm === 'M1-i35-lie') ev.flow = flow; // A0, M1u, M2: an app that did not wire them
      return { px, guard, flow };
    };
    const s1 = session(point);
    const r1: FlowResult = await s1.flow.call(options);
    reached = s1.px.probe.reached;
    notes.push(`s1:${r1.status}${r1.decision ? `(${r1.decision.row})` : ''}/${r1.sends}`);
    // reopen: resume up to 3 times (app start, then watch-like rechecks)
    let key = s1.flow.keyFor(address, PSID);
    for (let i = 0; i < 3 && (await intents.get(key)); i++) {
      const s = session();
      const r = await s.flow.resume(key);
      notes.push(`s${i + 2}:${r.status}${r.decision ? `(${r.decision.row})` : ''}/${r.sends}`);
      if (r.status === 'human' || r.status === 'none') break;
    }
    // last: chain time past every TTL + margin; reopen once more and settle what is left
    chain.advancePastTtl(TIMING.ttlMarginMs);
    const last = session();
    if (await intents.get(key)) { const r = await last.flow.resume(key); notes.push(`last:${r.status}${r.decision ? `(${r.decision.row})` : ''}/${r.sends}`); }
    const left = await last.guard.reconcile();
    if (left.length) notes.push(`journal:${left.map((x) => x.outcome).join(',')}`);
    void key;
  } else {
    const storeFromError = arm === 'C-store-from-error';
    const plainCall = async (p: any) => {
      const built = await sdk.createUnprovenCallTx(p, options);
      const txId = await sdk.submitTxAsync(p, { unprovenTx: built.private.unprovenTx, circuitId: options.circuitId });
      const data = await p.publicDataProvider.watchForTxData(txId);
      if (data.status !== 'SucceedEntirely') {
        // what midnight-js 6.0.0 submitCallTx throws for a recorded failure: the private state rides along, never stored
        throw new TxFailedError('call', { era: 'v9', status: data.status, tx: {}, txId, blockHeight: data.blockHeight } as any, { circuitId: options.circuitId, privateState: built.private.nextPrivateState });
      }
      await p.privateStateProvider.set(PSID, built.private.nextPrivateState);
    };
    const session = async (cut?: Point) => {
      const px = open(cut);
      for (let attempt = 0; attempt < 3 && !appDone; attempt++) {
        try { await plainCall(px.providers); appDone = true; notes.push('ok'); }
        catch (e: any) {
          notes.push(e?.code === 'MIDNIGHT_JS_C_TX_FAILED' ? `TxFailed(${e.record?.status})` : String(e?.name ?? 'Error'));
          if (storeFromError && e?.code === 'MIDNIGHT_JS_C_TX_FAILED' && e.privateState !== undefined) {
            try { await px.providers.privateStateProvider.set(PSID, e.privateState); notes.push('stored-from-error'); } catch { /* cut */ }
          }
          chain.advance(1_000 * 2 ** attempt); // backoff (chain time stands in for the wait)
        }
      }
      return px;
    };
    const px1 = await session(point);
    reached = px1.probe.reached;
    if (!appDone) await session(); // the app is opened again and the person's action is still not done
    chain.advancePastTtl(TIMING.ttlMarginMs);
  }

  const L = chain.landed(address, PSID);
  const D = await deviceCount();
  const result: Cell['result'] = point && !reached ? 'unverified' : L > 1 ? 'double' : D < L ? 'lost' : D > L ? 'ahead' : 'ok';
  return { arm, row, run, L, D, result, fulfilled: L === 1, sends: chain.stats.submits, note: notes.join(' ') };
}

const cells: Cell[] = [];
const rows: RowName[] = [...POINTS, ...EXTRA];
const t0 = performance.now();
for (const arm of ARMS) for (const row of rows) for (let run = 1; run <= RUNS; run++) cells.push(await runCell(arm, row, run));
const ms = Math.round(performance.now() - t0);

const out: string[] = [];
out.push(`flow grid (F1/F2) ${new Date().toISOString()}  runs/cell=${RUNS}  method=block  chain=lab FakeChain  ${ms} ms`);
out.push(`judged after chain time passed every TTL + margin. ok: L=D and L<=1; double: L>1; lost: D<L; ahead: D>L; unverified: point not reached (R-6)`);
out.push('');
out.push(`${'arm'.padEnd(20)} ${'row'.padEnd(22)} ok/dbl/lost/ahead/unv  fulfilled  sends  sample`);
for (const arm of ARMS) for (const row of rows) {
  const cs = cells.filter((c) => c.arm === arm && c.row === row);
  const n = (r: Cell['result']) => cs.filter((c) => c.result === r).length;
  out.push(`${arm.padEnd(20)} ${row.padEnd(22)} ${[n('ok'), n('double'), n('lost'), n('ahead'), n('unverified')].join('/').padEnd(22)} ${String(cs.filter((c) => c.fulfilled).length).padStart(2)}/${cs.length}      ${String(cs.reduce((a, c) => a + c.sends, 0)).padStart(4)}   L=${cs[0].L} D=${cs[0].D} ${cs[0].note}`);
}
out.push('');
const on9 = (arm: Arm) => cells.filter((c) => c.arm === arm && (POINTS as string[]).includes(c.row));
const bad = (cs: Cell[]) => cs.filter((c) => c.result === 'double' || c.result === 'lost' || c.result === 'ahead');
const a9 = on9('A-flow');
const a0 = on9('A0-flow-no-events');
const aUnv = a9.filter((c) => c.result === 'unverified').length;
const aMismatch = a9.filter((c) => c.result !== 'unverified' && c.L !== c.D).length;
const aDouble = a9.filter((c) => c.result === 'double').length;
out.push(`F1 (A-flow, 9 points x ${RUNS}): cells=${a9.length} L=D in ${a9.length - aMismatch - aUnv}, mismatch=${aMismatch}, double=${aDouble}, unverified=${aUnv}, fulfilled=${a9.filter((c) => c.fulfilled).length}/${a9.length}`);
out.push(`A0-flow-no-events (same 9 points, reported): double=${a0.filter((c) => c.result === 'double').length} lost=${a0.filter((c) => c.result === 'lost').length} ahead=${a0.filter((c) => c.result === 'ahead').length} fulfilled=${a0.filter((c) => c.fulfilled).length}/${a0.length}`);
for (const arm of ['B-backoff', 'C-store-from-error'] as Arm[]) {
  const cs = on9(arm); const b = bad(cs);
  const badRows = [...new Set(b.map((c) => c.row))];
  out.push(`F2 (${arm}, same 9 points): double=${cs.filter((c) => c.result === 'double').length} lost=${cs.filter((c) => c.result === 'lost').length} ahead=${cs.filter((c) => c.result === 'ahead').length} -> rows with a bad cell: ${badRows.length} [${badRows.join(', ')}]`);
}
const extraLine = (arm: Arm) => EXTRA.map((r) => {
  const cs = cells.filter((c) => c.arm === arm && c.row === r);
  const by = (['ok', 'double', 'lost', 'ahead'] as const).map((k) => [k, cs.filter((c) => c.result === k).length] as const).filter(([, v]) => v > 0);
  return `${r}: ${by.map(([k, v]) => `${k} ${v}/${cs.length}`).join(' ')}`;
}).join('; ');
for (const arm of ARMS) out.push(`extra rows (${arm}): ${extraLine(arm)}`);
const f2 = (['B-backoff', 'C-store-from-error'] as Arm[]).map((a) => bad(on9(a)).length > 0);
const m1Bad = bad(on9('M1-i35-lie')).length, m1uBad = bad(on9('M1u-lie-no-events')).length;
const mBad = bad(on9('M2-lie-bypass')).length;
out.push(`harness check M1-i35-lie (9 points, events wired): bad cells=${m1Bad} (reported: "not sent" after the hand-over flow saw is not taken)`);
out.push(`harness check M1u-lie-no-events (9 points): bad cells=${m1uBad} (reported: with no events flow can only trust the guard's "not sent" (I35); a lying guard is not caught)`);
out.push(`harness check M2-lie-bypass (9 points): bad cells=${mBad} (must be > 0: the grid sees a flow that retries around the guard after a hand-over)`);
const f1 = aMismatch === 0 && aDouble === 0 && aUnv === 0;
out.push('');
out.push(`F1 ${f1 ? 'PASS' : 'FAIL'}; F2 ${f2.every(Boolean) ? 'shown for B and C' : `NOT shown for ${(['B', 'C'] as const).filter((_, i) => !f2[i]).join(', ')} (reported as found)`}`);
const text = out.join('\n');
console.log(text);
if (LOG) writeFileSync(LOG, `${text}\n\n# cells\n${cells.map((c) => `${c.arm} ${c.row} #${c.run} ${c.result} L=${c.L} D=${c.D} sends=${c.sends} ${c.note}`).join('\n')}\n`);
assert.ok(f1, 'F1 failed');
assert.equal(bad(a0).length, 0, 'A0 (flow without guard events) doubled, lost or ran ahead');
assert.ok(mBad > 0, 'harness check: M2 (lie + bypass) went green');
