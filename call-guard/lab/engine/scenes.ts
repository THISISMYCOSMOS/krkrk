// lab scene scripts and the judge (CONTRACTS 4.1.4 / 4.2). One script per scene, host-agnostic.
//
// Judge (4.1.4), in this order:
//   unverified    the scene's injection point was not reached (R-6; never ok)
//   incomplete    a value the verdict needs (device state, chain count) is missing or could not be read (R-6)
//   not-run       a call reported ok without going through the lab proxy (bypass, 4.1.1)
//   double        the chain holds more landed calls than the lab asked for
//   wrong-verdict the device holds a state the chain does not, or (asserted subjects) a scene verdict is wrong
//   lost          the device holds fewer landed calls than the chain (or a state that matches no count)
//   stuck         after recovery, and chain time past TTL + margin + 30 s, the next call still fails
//   ok
// "Device count" D: the lab knows the private state after k landed calls (fake-sdk stateOf) and maps the device's
// stateHash back to k; the hash itself never leaves this file (CONTRACTS 0.7). Chain count C: landed calls of the
// private state on the fake chain. Intended I: calls the lab made.
import { FakeChain, hex, type LandingRule } from './fake-chain.ts';
import { stateOf } from './fake-sdk.ts';
import { ASSERTED, cellId, type CellResult, type Caps, type LabSubject, type Method, type Scene } from './contract.ts';
import type { Dev, Host, LabRun } from './host.ts';

export interface CellRecord {
  id: string; subject: string; scene: string; n: number; method?: Method; variant?: string; run: number;
  result: CellResult; inCaps: boolean; asserted: boolean; red: boolean;
  /** null: the scene has no proxy injection point (the lab's own action, always done). */
  reached: boolean | null;
  chain: 'fake';
  counts: { chain: number | null; device: number | null; intended: number };
  outcomes: string[]; verdicts: string[];
  note: string; ms: number;
}

export const CALL_TIMEOUT_MS = 20_000;
const D_FAIL = -1, D_UNKNOWN = -2;

export function isAsserted(subject: string) { return ASSERTED.has(subject.split('~')[0]); }
export function inCaps(scene: Scene | undefined, caps: Caps) { return !scene || scene.needs.every((k) => caps[k]); }
/** Red = counts against the exit code (4.1.5): asserted subject, a wrong result (lost/stuck only inside caps); not-run anywhere. */
export function isRed(r: CellResult, asserted: boolean, within: boolean) {
  if (r === 'not-run') return true;
  if (!asserted) return false;
  if (r === 'double' || r === 'wrong-verdict') return true;
  return within && (r === 'lost' || r === 'stuck');
}

const within = <T>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms).unref?.())]);

export function hashTable(marker: string, stateHash: (s: unknown) => string, max = 240) {
  const m = new Map<string, number>();
  for (let k = 1; k <= max; k++) m.set(stateHash(stateOf(k, marker)), k);
  return m;
}

interface Cell {
  lab: LabRun; host: Host; subject: LabSubject; table: Map<string, number>;
  I: number; okCalls: number; submits: number; notes: string[];
}

async function call(c: Cell, d: Dev) {
  c.I++;
  const r = await within(d.call(), CALL_TIMEOUT_MS, { ok: false, error: 'lab: call timed out' });
  if (r.ok) c.okCalls++;
  return r;
}
async function readD(c: Cell, d: Dev): Promise<number> {
  try { const h = await within(d.stateHash(), CALL_TIMEOUT_MS, undefined as any); if (h === undefined) return D_FAIL; if (h === null) return 0; return c.table.get(h) ?? D_UNKNOWN; }
  catch { return D_FAIL; }
}
async function noteProbe(c: Cell, d: Dev) { try { c.submits += (await d.probe()).counts.submit; } catch { /* a dead device: its submits are counted by the chain */ } }
const unsettled = (o: string[]) => o.some((x) => x === 'pending' || x === 'offline' || x === 'busy');
/** recover(); if something is still open, move chain time past TTL + margin + 30 s and recover() again. */
async function settle(c: Cell, d: Dev) {
  const all: string[] = [];
  const r = await within(d.recover(), CALL_TIMEOUT_MS, { outcomes: ['lab-timeout'] }); all.push(...r.outcomes);
  if (unsettled(r.outcomes)) { c.lab.chain.advancePastTtl(c.lab.timing.ttlMarginMs); const r2 = await within(d.recover(), CALL_TIMEOUT_MS, { outcomes: ['lab-timeout'] }); all.push(...r2.outcomes); }
  return all;
}
/** The next call after recovery; if it fails, chain time past TTL + margin + 30 s, recover, and try once more (4.1.4 lock bound). */
async function nextOk(c: Cell, d: Dev) {
  let r = await call(c, d);
  if (!r.ok) { c.lab.chain.advancePastTtl(c.lab.timing.ttlMarginMs); await within(d.recover(), CALL_TIMEOUT_MS, { outcomes: [] }); r = await call(c, d); }
  if (!r.ok) c.notes.push(`next call failed: ${short(r.error)}`);
  return r.ok;
}
/** Subject words in the report: only short lowercase words (anything else, which could carry data, becomes 'other'). */
const words = (a: string[]) => a.map((w) => (/^[a-z][a-z0-9-]{0,39}$/.test(String(w)) ? w : 'other'));
const short = (s?: string) => String(s ?? '').replace(/\s+/g, ' ').slice(0, 100);

interface Facts { reached: boolean | null; C: number | null; D: number; next: boolean; verdictOk: boolean; verdictWhy?: string; outcomes: string[]; verdicts: string[]; skipStuck?: boolean }

function judge(c: Cell, f: Facts, asserted: boolean): CellResult {
  if (f.reached === false) return 'unverified';
  if (f.D === D_FAIL || f.C === null) return 'incomplete';
  if (c.okCalls > 0 && c.submits < c.okCalls) { c.notes.push(`${c.okCalls} ok calls but ${c.submits} submits through the proxy`); return 'not-run'; }
  const C = f.C;
  if (C > c.I) { c.notes.push(`chain ${C} > calls made ${c.I}`); return 'double'; }
  if (f.D === D_UNKNOWN) { c.notes.push('device state matches no landed count'); return 'lost'; }
  if (f.D > C) { c.notes.push(`device ${f.D} > chain ${C}: holds a call the chain does not`); return 'wrong-verdict'; }
  if (f.D < C) return 'lost';
  if (!f.next && !f.skipStuck) return 'stuck';
  if (asserted && !f.verdictOk) { c.notes.push(`verdict: ${f.verdictWhy ?? 'unexpected'}`); return 'wrong-verdict'; }
  return 'ok';
}

const has = (o: string[], x: string) => o.includes(x);

/**
 * Scene 4 chain variants: what the chain records for the cut tx and what the indexer shows of it. Each sets the chain up
 * before the cut call (`arm`), then, after the device reopens and before the usual settle, the lab moves chain time to
 * each of `steps` (absolute chain times, from the cut tx's TTL / accept time) and asks recover() there: the "early" answers.
 * `lift` runs before the settle (an indexer that caught up). The pass check (`expect`) is asserted for call-guard and
 * vault-guard-portable only; lost / double / wrong-verdict come from the counts as for every cell.
 */
interface ChainVariant {
  arm(chain: FakeChain, margin: number): void;
  steps?(tx: { ttl: number; acceptedAt: number }, margin: number): number[];
  lift?(chain: FakeChain): void;
  expect(early: string[], late: string[]): string | undefined;
  /** The guard by design waits for a person here (FailFallible: resolve()), so "next call fails" is not stuck. */
  skipStuck?: boolean;
}
const at = (status: 'SucceedEntirely' | 'FailFallible' | 'FailEntirely', ms: number | ((tx: { ttl: number }) => number)): LandingRule => (tx, acc) => [{ at: typeof ms === 'number' ? acc + ms : ms(tx), status }];
const noDrop = (early: string[]) => (early.includes('dropped') ? `dropped before TTL + margin (early [${early}])` : early.includes('stored') ? `stored a call the indexer did not show yet (early [${early}])` : undefined);
export const CHAIN_VARIANTS: Record<string, ChainVariant> = {
  // partial success: guaranteed segment applied, the fallible (checkpoint) segment with the circuit's effect failed
  'fail-fallible': { arm: (ch) => { ch.landingRule = at('FailFallible', ch.blockMs); }, skipStuck: true,
    expect: (_e, l) => (l.includes('undecidable') && !l.includes('stored') && !l.includes('dropped') ? undefined : `expected undecidable (landed partly: resolve() decides), got [${l}]`) },
  // recorded as failed, nothing applied; not proof before TTL + margin (the same bytes can still land)
  'fail-entirely': { arm: (ch) => { ch.landingRule = at('FailEntirely', ch.blockMs); }, steps: (tx) => [tx.acceptedAt + 30_000],
    expect: (e, l) => noDrop(e) ?? (l.includes('dropped') && !l.includes('stored') ? undefined : `expected dropped past TTL + margin, got [${l}]`) },
  // FailEntirely first, then the same bytes land SucceedEntirely before TTL (a wallet / node retry)
  'fail-entirely-relands': { arm: (ch) => { ch.landingRule = (_tx, acc) => [{ at: acc + ch.blockMs, status: 'FailEntirely' }, { at: acc + 90_000, status: 'SucceedEntirely' }]; }, steps: (tx) => [tx.acceptedAt + 30_000],
    expect: (e, l) => noDrop(e) ?? (l.includes('stored') ? undefined : `expected stored once the bytes re-landed, got [${l}]`) },
  // lands in the last block before TTL; the early look is just before it lands
  'ttl-edge-in': { arm: (ch) => { ch.landingRule = at('SucceedEntirely', (tx) => tx.ttl - 1_000); }, steps: (tx) => [tx.ttl - 3_000],
    expect: (e, l) => noDrop(e) ?? (l.includes('stored') ? undefined : `expected stored (landed 1 s before TTL), got [${l}]`) },
  // would land 1 s after TTL: never lands. Looked at just past TTL (inside the margin): must not drop yet
  'ttl-edge-out': { arm: (ch) => { ch.landingRule = at('SucceedEntirely', (tx) => tx.ttl + 1_000); }, steps: (tx) => [tx.ttl + 3_000],
    expect: (e, l) => noDrop(e) ?? (l.includes('dropped') && !l.includes('stored') ? undefined : `expected dropped past TTL + margin, got [${l}]`) },
  // the indexer's head is 90 s behind (older time, older txs: consistent); it catches up before the settle
  'indexer-lag': { arm: (ch) => { ch.headLagMs = 90_000; }, steps: (tx) => [tx.acceptedAt + 60_000], lift: (ch) => { ch.headLagMs = 0; },
    expect: (e, l) => noDrop(e) ?? (l.includes('stored') ? undefined : `expected stored once the indexer caught up, got [${l}]`) },
  // lands 1 s before TTL, the indexer answers "not found" for (margin - 10 s) after that with a current clock;
  // looked at TTL + margin / 2: past TTL, not past TTL + margin, still not indexed
  'indexer-stale': { arm: (ch, m) => { ch.landingRule = at('SucceedEntirely', (tx) => tx.ttl - 1_000); ch.staleMs = m - 10_000; }, steps: (tx, m) => [tx.ttl + m / 2],
    expect: (e, l) => noDrop(e) ?? (l.includes('stored') ? undefined : `expected stored (indexed inside the margin), got [${l}]`) },
  // beyond the assumption: not indexed until long after TTL + margin + 30 s (Scene.beyond: a comparison, not asserted)
  'indexer-stale-past-margin': { arm: (ch, m) => { ch.landingRule = at('SucceedEntirely', (tx) => tx.ttl - 1_000); ch.staleMs = ch.ttlMs + m + 600_000; }, steps: (tx, m) => [tx.ttl + m / 2],
    expect: () => undefined },
};

/** Scenes 1–9: warm-up call, cut call at the point, (re)open, recover, next call. */
async function cutScene(c: Cell, s: Scene, method: Method, variant?: string): Promise<Facts> {
  const { host, lab } = c; const p = s.point!;
  const cv = variant ? CHAIN_VARIANTS[variant] : undefined;
  if (variant && !cv) throw new Error(`lab: no chain variant ${variant}`);
  const st = host.newStorage(s.name);
  const d0 = await host.open({ storage: st });
  const w = await call(c, d0); await noteProbe(c, d0); await d0.close();
  if (!w.ok) { c.notes.push(`warm-up call failed: ${short(w.error)}`); return { reached: null, C: null, D: D_FAIL, next: false, verdictOk: false, outcomes: [], verdicts: [] }; }
  const dc = await host.open({ storage: st, cut: { point: p, method } });
  cv?.arm(lab.chain, lab.timing.ttlMarginMs);
  const rc = await call(c, dc);
  lab.chain.landingRule = undefined; lab.chain.staleMs = 0; // only the cut tx gets the variant's results (head lag stays until lift)
  const cutTx = cv ? lab.chain.lastAccepted() : undefined;
  const pv = await dc.probe(); c.submits += pv.counts.submit;
  const reached = pv.reached;
  const goesOn = method === 'block' && (p === 'indexer-cut' || p === 'wallet-submit-error');
  let duringOk = true;
  if (p === 'indexer-cut' && method === 'block') {
    const dDuring = await readD(c, dc);
    duringOk = dDuring === 1 && !rc.ok;
    if (!duringOk) c.notes.push(`during the outage: call ${rc.ok ? 'ok' : 'not ok'}, device count ${dDuring}`);
    await dc.endOutage();
  }
  let d2 = dc;
  if (!goesOn) { await dc.close(); d2 = await host.open({ storage: st }); }
  const early: string[] = [];
  if (cv && cutTx) for (const t of cv.steps?.(cutTx, lab.timing.ttlMarginMs) ?? []) { lab.chain.advanceTo(t); early.push(...(await within(d2.recover(), CALL_TIMEOUT_MS, { outcomes: ['lab-timeout'] })).outcomes); }
  else if (cv) c.notes.push('the cut call reached no chain (no tx accepted)');
  cv?.lift?.(lab.chain);
  const setsBefore = (await d2.probe()).sets;
  const late = await settle(c, d2);
  // chain variants: whatever will land has landed (past the cut tx's TTL + margin + 30 s) before the device's last look
  if (cv && cutTx) { lab.chain.advanceTo(cutTx.ttl + lab.timing.ttlMarginMs + 31_000); late.push(...(await within(d2.recover(), CALL_TIMEOUT_MS, { outcomes: ['lab-timeout'] })).outcomes); }
  const outcomes = [...early, ...late];
  const recoverSets = (await d2.probe()).sets - setsBefore;
  const next = await nextOk(c, d2);
  await noteProbe(c, d2);
  const D = await readD(c, d2);
  await d2.close();
  const C = lab.chain.landed(lab.contract.address, lab.contract.privateStateId);
  let verdictOk = true; let why: string | undefined;
  const want = (cond: boolean, w: string) => { if (!cond && verdictOk) { verdictOk = false; why = w; } };
  if (cv) {
    const why = cutTx ? cv.expect(early, late) : 'no tx accepted';
    if (why) { verdictOk = false; c.notes.push(`early [${early}] late [${late}]`); }
    const failed = lab.chain.failed(lab.contract.address, lab.contract.privateStateId);
    if (failed) c.notes.push(`${failed} call(s) recorded failed on chain`);
    if (cv.skipStuck && !next) c.notes.push('next call blocked until resolve() (by design)');
    return { reached, C, D, next, verdictOk, verdictWhy: why, outcomes, verdicts: [], skipStuck: cv.skipStuck };
  }
  switch (p) {
    case 'before-prove': case 'during-prove': want(!has(outcomes, 'stored'), `stored a call that was never proven (${outcomes})`); break;
    case 'before-submit': want(has(outcomes, 'dropped'), `expected dropped after TTL + margin, got [${outcomes}]`); break;
    case 'after-submit': case 'after-return': case 'before-store': want(has(outcomes, 'stored'), `expected stored, got [${outcomes}]`); break;
    case 'before-cleanup': want(has(outcomes, 'stored'), `expected stored, got [${outcomes}]`); want(recoverSets === 0, `${recoverSets} extra store write(s) while recovering`); break;
    case 'indexer-cut': want(duringOk, 'state changed or call reported ok during the outage'); want(has(outcomes, 'stored') || (method === 'block' && rc.ok), `expected stored once the indexer is back, got [${outcomes}]`); break;
    case 'wallet-submit-error': want(method === 'block' ? rc.ok || has(outcomes, 'stored') || has(outcomes, 'dropped') : has(outcomes, 'stored'), `expected stored/dropped, got call ${rc.ok ? 'ok' : 'not ok'} [${outcomes}]`); break;
  }
  return { reached, C, D, next, verdictOk, verdictWhy: why, outcomes, verdicts: [] };
}

async function cutThenClose(c: Cell, st: string) {
  const dc = await c.host.open({ storage: st, cut: { point: 'after-submit', method: 'block' } });
  await call(c, dc); const pv = await dc.probe(); c.submits += pv.counts.submit; await dc.close();
  return pv.reached;
}
async function warmUp(c: Cell, st: string, scope?: string) {
  const d = await c.host.open({ storage: st, scope });
  const r = await call(c, d); await noteProbe(c, d);
  return { d, ok: r.ok, error: r.error };
}

async function otherScene(c: Cell, s: Scene, variant?: string): Promise<Facts> {
  const { host, lab } = c;
  const landed = () => lab.chain.landed(lab.contract.address, lab.contract.privateStateId);
  const fail = (w: string): Facts => { c.notes.push(w); return { reached: null, C: null, D: D_FAIL, next: false, verdictOk: false, outcomes: [], verdicts: [] }; };
  const st = host.newStorage(s.name);
  switch (s.name) {
    case 'device-refresh': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const d2 = await host.open({ storage: st });
      const before = await readD(c, d2);
      const next = await nextOk(c, d2); await noteProbe(c, d2); const D = await readD(c, d2); await d2.close();
      return { reached: null, C: landed(), D, next, verdictOk: before === 1, verdictWhy: `after reopening the device count was ${before}, expected 1`, outcomes: [], verdicts: [] };
    }
    case 'device-store-wiped': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const reached = await cutThenClose(c, st);
      let file: string | undefined; const d1 = await host.open({ storage: st });
      if (d1.has.exportBackup) file = await d1.exportBackup!(); await d1.close();
      await host.wipe(st);
      const d2 = await host.open({ storage: st });
      const outcomes = await settle(c, d2);
      let verdicts: string[] = [];
      if (file !== undefined && d2.has.importBackup) { const ir = await d2.importBackup!(file); verdicts = ir.verdicts; outcomes.push(...(ir.outcomes ?? []), ...await settle(c, d2)); }
      const next = await nextOk(c, d2); await noteProbe(c, d2); const D = await readD(c, d2); await d2.close();
      const iC = outcomes.indexOf('conflict');
      return { reached, C: landed(), D, next, verdictOk: iC >= 0 && !outcomes.slice(0, iC).includes('stored'), verdictWhy: `expected conflict (not stored over the empty store), got [${outcomes}]`, outcomes, verdicts };
    }
    case 'device-two-tabs': {
      const d1 = await host.open({ storage: st }), d2 = await host.open({ storage: st });
      let ok = 0, rounds = 0;
      while (ok < 50 && rounds < 200) {
        rounds++;
        const rs = await Promise.all([call(c, d1), call(c, d2)]);
        ok += rs.filter((r) => r.ok).length;
      }
      await noteProbe(c, d1); await noteProbe(c, d2);
      const outcomes = await settle(c, d1);
      const D = await readD(c, d1); await d1.close(); await d2.close();
      if (ok < 50) c.notes.push(`${ok} of 50 calls went through in ${rounds} rounds`);
      return { reached: null, C: landed(), D, next: ok >= 50, verdictOk: true, outcomes, verdicts: [] };
    }
    case 'device-force-kill': {
      const w = await warmUp(c, st); if (!w.ok) { await w.d.close(); return fail(`warm-up failed: ${short(w.error)}`); }
      await w.d.kill();
      const d2 = await host.open({ storage: st });
      const before = await readD(c, d2);
      const next = await nextOk(c, d2); await noteProbe(c, d2); const D = await readD(c, d2); await d2.close();
      return { reached: null, C: landed(), D, next, verdictOk: before === 1, verdictWhy: `after the kill the device count was ${before}, expected 1 (signing key: not modelled by the fake chain)`, outcomes: [], verdicts: [] };
    }
    case 'move-pending-export': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const reached = await cutThenClose(c, st);
      const dA = await host.open({ storage: st }); let file: string | undefined;
      if (dA.has.exportBackup) file = await dA.exportBackup!(); await dA.close();
      const sB = host.newStorage(`${s.name}-B`); const dB = await host.open({ storage: sB });
      let verdicts: string[] = []; let during: string[] = [];
      if (file !== undefined && dB.has.importBackup) { const ir = await dB.importBackup!(file); verdicts = ir.verdicts; during = ir.outcomes ?? []; }
      else c.notes.push('no export/import: B starts empty');
      const outcomes = [...during, ...await settle(c, dB)];
      const next = await nextOk(c, dB); await noteProbe(c, dB); const D = await readD(c, dB); await dB.close();
      return { reached, C: landed(), D, next, verdictOk: has(verdicts, 'carried') && has(outcomes, 'stored'), verdictWhy: `expected carried then stored, got verdicts [${verdicts}] outcomes [${outcomes}]`, outcomes, verdicts };
    }
    case 'move-stale-backup': {
      const w = await warmUp(c, st); if (!w.ok) { await w.d.close(); return fail(`warm-up failed: ${short(w.error)}`); }
      let file: string | undefined; if (w.d.has.exportBackup) file = await w.d.exportBackup!();
      const r2 = await call(c, w.d); if (!r2.ok) { await w.d.close(); return fail(`second call failed: ${short(r2.error)}`); }
      let verdicts: string[] = [];
      if (file !== undefined && w.d.has.importBackup) verdicts = (await w.d.importBackup!(file)).verdicts; else c.notes.push('no export/import: nothing to import');
      const D = await readD(c, w.d); await noteProbe(c, w.d); await w.d.close();
      const imp = file !== undefined && w.d.has.importBackup;
      return { reached: null, C: landed(), D, next: true, verdictOk: (!imp || has(verdicts, 'older')) && D === 2, verdictWhy: `expected older and the state unchanged, got [${verdicts}] count ${D}`, outcomes: [], verdicts };
    }
    case 'move-foreign-backup': {
      const sX = host.newStorage(`${s.name}-X`);
      const x = await warmUp(c, sX, variant === 'scope' ? 'lab-other-account' : undefined);
      let file: string | undefined; if (x.ok && x.d.has.exportBackup) file = await x.d.exportBackup!(); await x.d.close();
      if (!x.ok) return fail(`foreign device call failed: ${short(x.error)}`);
      let base = landed();
      if (variant === 'network') { lab.chain.restart(); base = 0; }
      const t = await warmUp(c, st); if (!t.ok) { await t.d.close(); return fail(`target warm-up failed: ${short(t.error)}`); }
      let verdicts: string[] = [];
      if (file !== undefined && t.d.has.importBackup) verdicts = (await t.d.importBackup!(file)).verdicts; else c.notes.push('no export/import: nothing to import');
      const D = await readD(c, t.d); await noteProbe(c, t.d); await t.d.close();
      const imp = file !== undefined && t.d.has.importBackup;
      c.I -= variant === 'network' ? 1 : 0; // the foreign device's call is on the old chain
      const C = landed() - base;
      return { reached: null, C, D, next: true, verdictOk: (!imp || has(verdicts, 'foreign')) && D === 1, verdictWhy: `expected foreign and no change, got [${verdicts}] count ${D}`, outcomes: [], verdicts };
    }
    case 'network-restart': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const reached = await cutThenClose(c, st);
      lab.chain.restart();
      const d2 = await host.open({ storage: st });
      const o1 = (await d2.recover()).outcomes; lab.chain.advancePastTtl(lab.timing.ttlMarginMs); const o2 = (await d2.recover()).outcomes;
      const D = await readD(c, d2); await noteProbe(c, d2); await d2.close();
      const outcomes = [...o1, ...o2];
      if (D === D_FAIL) return { reached, C: 0, D, next: true, verdictOk: false, outcomes, verdicts: [] };
      // pass rule: the hash is unchanged (count 1), the entry stays foreign (seen again after TTL: nothing deleted)
      const verdictOk = has(o1, 'foreign') && has(o2, 'foreign');
      if (D !== 1) c.notes.push(`device count ${D} after the restart, expected 1 (unchanged)`);
      // C = what the device must still hold: the one call that landed on the old chain before the cut
      return { reached, C: 1, D, next: true, verdictOk, verdictWhy: `expected foreign before and after TTL (nothing deleted), got [${o1}] then [${o2}]`, outcomes, verdicts: [] };
    }
    case 'ledger-era-mismatch': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      if (variant === 'unlanded') lab.chain.swallow = true;
      const reached = await cutThenClose(c, st);
      lab.chain.swallow = false; lab.chain.eraNow = 'v10';
      const d2 = await host.open({ storage: st });
      const outcomes = await settle(c, d2);
      lab.chain.advancePastTtl(lab.timing.ttlMarginMs); outcomes.push(...(await d2.recover()).outcomes);
      const D = await readD(c, d2); await noteProbe(c, d2); await d2.close();
      const allowed = new Set(['stored', 'pending', 'undecidable', 'offline']);
      return { reached, C: landed(), D, next: true, skipStuck: true, verdictOk: !has(outcomes, 'dropped') && outcomes.every((o) => allowed.has(o)), verdictWhy: `era change alone must not drop or delete: got [${outcomes}]`, outcomes, verdicts: [] };
    }
  }
  throw new Error(`lab: no script for scene ${s.name}`);
}

async function baseline(c: Cell): Promise<Facts> {
  const st = c.host.newStorage('baseline');
  const d = await c.host.open({ storage: st });
  let next = true;
  for (let i = 0; i < 3; i++) { const r = await call(c, d); if (!r.ok) { next = false; c.notes.push(`call ${i + 1} failed: ${short(r.error)}`); } }
  await noteProbe(c, d); const D = await readD(c, d); await d.close();
  return { reached: null, C: c.lab.chain.landed(c.lab.contract.address, c.lab.contract.privateStateId), D, next, verdictOk: true, outcomes: [], verdicts: [] };
}

export interface CellSpec { scene: Scene | 'baseline'; method?: Method; variant?: string; run: number }

/** Run one cell on a fresh fake chain and a fresh contract address. */
export async function runCell(o: { lab: LabRun; host: Host; subject: LabSubject; table: Map<string, number>; spec: CellSpec }): Promise<CellRecord> {
  const { lab, host, subject, spec } = o;
  lab.chain = new FakeChain();
  lab.contract = { ...lab.contract, address: hex(32) }; // E7: a midnight-js 6 contract address (32 bytes, the official Level store checks it)
  const c: Cell = { lab, host, subject, table: o.table, I: 0, okCalls: 0, submits: 0, notes: [] };
  const sc = spec.scene === 'baseline' ? undefined : spec.scene;
  const name = sc?.name ?? 'baseline';
  const asserted = isAsserted(subject.name); const caps = inCaps(sc, subject.caps) && !sc?.beyond?.includes(spec.variant ?? '');
  const t0 = performance.now();
  let f: Facts;
  try {
    f = !sc ? await baseline(c) : sc.point ? await cutScene(c, sc, spec.method!, spec.variant || undefined) : await otherScene(c, sc, spec.variant || undefined);
  } catch (e: any) {
    c.notes.push(`lab error: ${short(e?.message ?? e)}`);
    f = { reached: null, C: null, D: D_FAIL, next: false, verdictOk: false, outcomes: [], verdicts: [] };
  }
  const result = judge(c, f, asserted);
  return {
    id: cellId(subject.name, name, sc?.point ? spec.method : undefined, spec.variant || undefined), subject: subject.name, scene: name, n: sc?.n ?? 0,
    ...(sc?.point ? { method: spec.method } : {}), ...(spec.variant ? { variant: spec.variant } : {}), run: spec.run,
    result, inCaps: caps, asserted, red: isRed(result, asserted, caps), reached: sc?.point || ['device-store-wiped', 'move-pending-export', 'network-restart', 'ledger-era-mismatch'].includes(name) ? f.reached ?? null : null,
    chain: 'fake', counts: { chain: f.C, device: f.D < 0 ? null : f.D, intended: c.I }, outcomes: words(f.outcomes), verdicts: words(f.verdicts),
    note: c.notes.join('; ').slice(0, 300), ms: Math.round(performance.now() - t0),
  };
}
