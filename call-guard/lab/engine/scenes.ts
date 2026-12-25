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
//
// LAB3 (docs/FABLE-JUDGE-GRID.md 4 A2 / A3):
//  - Every scene makes the next call itself (finish()): no scene hands the judge `next: true`, none is exempt from
//    stuck. A subject that keeps an entry for a person (call-guard's foreign / undecidable / conflict / unreadable)
//    and so blocks the next call is `stuck` like anyone else.
//  - Interventions: after the strict verdict, if the next call failed, the lab acts as the person: resolve() of the
//    subject (E9), with the action the chain supports, then the call once more. The cell records what the person saw
//    (human.words), did (human.actions) and the counts verdict after that (human.after; 'none' = the subject has no
//    way out short of editing its files). interventions = max(person episodes, person actions, 1 if stuck), where a
//    person episode is one opened device whose recover() / import outcomes hold a person word (PERSON_WORDS) or a
//    'busy' that is still there past TTL + margin + 30 s.
//  - red (exit code) for an asserted subject's `stuck` is waived only when the subject's own person path clears it in
//    one round (human.after 'ok') and the scene verdict holds: the block is the pass statement's own "a person decides"
//    (e.g. 18: "빠져나가는 길은 discard뿐"). The result stays `stuck` and the intervention is counted.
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
  /** LAB3: how many times a person had to act in this cell (see the header). null: a report /1 cell (not measured). */
  interventions: number | null;
  /** words: person words seen; actions: what the lab did as the person (E9); after: counts verdict after that (null: no person step). */
  human: { words: string[]; actions: string[]; after: CellResult | 'none' | null };
  note: string; ms: number;
  /**
   * LAB4 (TEST-DESIGN 2.1): the raw facts the judge used, so a separate checker (lab/judge/check.ts) can judge from
   * runs.jsonl alone. D: the device count (-1 unreadable, -2 matches no count); C: chain count; I: calls made; next:
   * the next call went through without a person; verdictOk: the scene's own pass check (asserted subjects only).
   */
  obs?: { v: 'scene/1'; reached: boolean | null; C: number | null; D: number; I: number; okCalls: number; submits: number; next: boolean; verdictOk: boolean };
}

/**
 * How long the lab waits for one call / recover() / resolve() of a device before it says the app hangs. Longer than any
 * wait a subject has by default: call-guard waits up to 30 s after a wallet refusal (refusedSettleMs) before it says so,
 * and a call queued behind it waits with it. It was 20 s, which cut such calls off and scored the lab's own impatience.
 */
export const CALL_TIMEOUT_MS = 60_000;
const D_FAIL = -1, D_UNKNOWN = -2;
/** Outcome words that leave an entry to a person (call-guard's OPEN_TO_PERSON, journal-c's conflict) + the lab's word for a recover() that threw. */
// + scene 28 (opt-in, E13): a join the app refused (nothing stored here / the stored state does not match the chain) waits for a person.
export const PERSON_WORDS = new Set(['conflict', 'undecidable', 'foreign', 'unreadable', 'recover-failed', 'state-missing', 'state-mismatch', 'join-refused']);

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
  lab: LabRun; host: Host; subject: LabSubject; table: Map<string, number>; method: Method;
  I: number; okCalls: number; submits: number; notes: string[];
  /** Outcome words per opened device (person episodes are counted from these). */
  sessions: Map<Dev, string[]>; lateBusy: Set<Dev>;
  human: { actions: string[]; after: CellResult | 'none' | null };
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
const session = (c: Cell, d: Dev) => { let l = c.sessions.get(d); if (!l) c.sessions.set(d, (l = [])); return l; };
/** recover() of one device; a throw is the outcome 'recover-failed' (the app's start-up fails: a person must look). late: asked past TTL + margin + 30 s. */
async function rec(c: Cell, d: Dev, late = false): Promise<string[]> {
  let o: string[];
  try { o = (await within(d.recover(), CALL_TIMEOUT_MS, { outcomes: ['lab-timeout'] })).outcomes; }
  catch (e: any) { o = ['recover-failed']; c.notes.push(`recover() threw: ${short(e?.message ?? e)}`); }
  session(c, d).push(...o);
  if (late && o.includes('busy')) c.lateBusy.add(d);
  return o;
}
/** recover(); if something is still open, move chain time past TTL + margin + 30 s and recover() again. */
async function settle(c: Cell, d: Dev) {
  const all: string[] = [];
  const r = await rec(c, d); all.push(...r);
  if (unsettled(r)) { c.lab.chain.advancePastTtl(c.lab.timing.ttlMarginMs); all.push(...await rec(c, d, true)); }
  return all;
}
/** The next call after recovery; if it fails, chain time past TTL + margin + 30 s, recover, and try once more (4.1.4 lock bound). */
async function nextOk(c: Cell, d: Dev) {
  let r = await call(c, d);
  if (!r.ok) { c.lab.chain.advancePastTtl(c.lab.timing.ttlMarginMs); await rec(c, d, true); r = await call(c, d); }
  if (!r.ok) c.notes.push(`next call failed: ${short(r.error)}`);
  return r.ok;
}
/** Counts only (no scene verdict): what the device holds against the chain, and the next call. */
function countsResult(c: Cell, C: number | null, D: number, next: boolean): CellResult {
  if (D === D_FAIL || C === null) return 'incomplete';
  if (C > c.I) return 'double';
  if (D === D_UNKNOWN || D < C) return 'lost';
  if (D > C) return 'wrong-verdict';
  return next ? 'ok' : 'stuck';
}
/**
 * The end of every scene on its last device: the next call (strict: no scene is exempt), the device count, the chain
 * count (Cof, read before a person acts), then, if the next call failed, the person step (E9) and its counts verdict.
 */
async function finish(c: Cell, d: Dev, Cof: () => number | null) {
  const next = await nextOk(c, d);
  await noteProbe(c, d);
  const D = await readD(c, d);
  const C = Cof();
  if (!next) await person(c, d, C, D, Cof);
  return { next, D, C };
}
async function person(c: Cell, d: Dev, C: number | null, D: number, Cof: () => number | null) {
  if (!d.resolve) { c.human.after = 'none'; return; }
  let actions: string[];
  try { actions = (await within(d.resolve({ landed: C !== null && C > Math.max(D, 0) }), CALL_TIMEOUT_MS, { actions: ['lab-timeout'] })).actions; }
  catch (e: any) { actions = ['resolve-failed']; c.notes.push(`resolve() threw: ${short(e?.message ?? e)}`); }
  c.human.actions.push(...words(actions));
  const r = await call(c, d);
  await noteProbe(c, d);
  const C2 = Cof(), D2 = await readD(c, d);
  c.human.after = countsResult(c, C2, D2, r.ok);
  if (!r.ok) c.notes.push(`after the person (${words(actions).join(' ') || 'nothing to act on'}): ${short(r.error)}`);
  else if (c.human.after !== 'ok') c.notes.push(`after the person (${words(actions).join(' ')}): ${c.human.after}, chain ${C2} device ${D2 < 0 ? "unknown" : D2}`);
}
/** Subject words in the report: only short lowercase words (anything else, which could carry data, becomes 'other'). */
const words = (a: string[]) => a.map((w) => (/^[a-z][a-z0-9-]{0,39}$/.test(String(w)) ? w : 'other'));
const short = (s?: string) => String(s ?? '').replace(/\s+/g, ' ').slice(0, 100);

interface Facts { reached: boolean | null; C: number | null; D: number; next: boolean; verdictOk: boolean; verdictWhy?: string; outcomes: string[]; verdicts: string[] }

function judge(c: Cell, f: Facts, asserted: boolean): CellResult {
  if (f.reached === false) return 'unverified';
  if (f.D === D_FAIL || f.C === null) return 'incomplete';
  if (c.okCalls > 0 && c.submits < c.okCalls) { c.notes.push(`${c.okCalls} ok calls but ${c.submits} submits through the proxy`); return 'not-run'; }
  const C = f.C;
  if (C > c.I) { c.notes.push(`chain ${C} > calls made ${c.I}`); return 'double'; }
  if (f.D === D_UNKNOWN) { c.notes.push('device state matches no landed count'); return 'lost'; }
  if (f.D > C) { c.notes.push(`device ${f.D} > chain ${C}: holds a call the chain does not`); return 'wrong-verdict'; }
  if (f.D < C) return 'lost';
  if (!f.next) return 'stuck';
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
 * LAB3: no variant is exempt from stuck any more (fail-fallible was): a next call blocked until resolve() is stuck + an
 * intervention.
 */
interface ChainVariant {
  arm(chain: FakeChain, margin: number): void;
  steps?(tx: { ttl: number; acceptedAt: number }, margin: number): number[];
  lift?(chain: FakeChain): void;
  expect(early: string[], late: string[]): string | undefined;
}
const at = (status: 'SucceedEntirely' | 'FailFallible' | 'FailEntirely', ms: number | ((tx: { ttl: number }) => number)): LandingRule => (tx, acc) => [{ at: typeof ms === 'number' ? acc + ms : ms(tx), status }];
const noDrop = (early: string[]) => (early.includes('dropped') ? `dropped before TTL + margin (early [${early}])` : early.includes('stored') ? `stored a call the indexer did not show yet (early [${early}])` : undefined);
export const CHAIN_VARIANTS: Record<string, ChainVariant> = {
  // partial success: guaranteed segment applied, the fallible (checkpoint) segment with the circuit's effect failed
  'fail-fallible': { arm: (ch) => { ch.landingRule = at('FailFallible', ch.blockMs); },
    // 'dropped' since I150: the indexer names the circuit's only segment as failed, so nothing of the call is on chain
    expect: (_e, l) => ((!l.length || l.includes('dropped')) && !l.includes('stored') && !l.includes('undecidable') ? undefined : `expected dropped (failed whole), got [${l}]`) },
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
  if (cv && cutTx) for (const t of cv.steps?.(cutTx, lab.timing.ttlMarginMs) ?? []) { lab.chain.advanceTo(t); early.push(...await rec(c, d2)); }
  else if (cv) c.notes.push('the cut call reached no chain (no tx accepted)');
  cv?.lift?.(lab.chain);
  const setsBefore = (await d2.probe()).sets;
  const late = await settle(c, d2);
  // chain variants: whatever will land has landed (past the cut tx's TTL + margin + 30 s) before the device's last look
  if (cv && cutTx) { lab.chain.advanceTo(cutTx.ttl + lab.timing.ttlMarginMs + 31_000); late.push(...await rec(c, d2, true)); }
  const outcomes = [...early, ...late];
  const recoverSets = (await d2.probe()).sets - setsBefore;
  const { next, D, C } = await finish(c, d2, () => lab.chain.landed(lab.contract.address, lab.contract.privateStateId));
  await d2.close();
  let verdictOk = true; let why: string | undefined;
  const want = (cond: boolean, w: string) => { if (!cond && verdictOk) { verdictOk = false; why = w; } };
  if (cv) {
    const why = cutTx ? cv.expect(early, late) : 'no tx accepted';
    if (why) { verdictOk = false; c.notes.push(`early [${early}] late [${late}]`); }
    const failed = lab.chain.failed(lab.contract.address, lab.contract.privateStateId);
    if (failed) c.notes.push(`${failed} call(s) recorded failed on chain`);
    return { reached, C, D, next, verdictOk, verdictWhy: why, outcomes, verdicts: [] };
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

/** A call cut at point 4 (bytes accepted, cut before submitTx returns), by the cell's method; the device is gone after. */
async function cutThenClose(c: Cell, st: string, o: { scope?: string; reader?: 'graphql' } = {}) {
  const dc = await c.host.open({ storage: st, cut: { point: 'after-submit', method: c.method }, ...o });
  await call(c, dc); const pv = await dc.probe(); c.submits += pv.counts.submit; await dc.close();
  return pv.reached;
}
async function warmUp(c: Cell, st: string, scope?: string) {
  const d = await c.host.open({ storage: st, scope });
  const r = await call(c, d); await noteProbe(c, d);
  return { d, ok: r.ok, error: r.error };
}
/** Scene 25: another program writes the device's private-state store (E12: the subject's own store if it has labSetState, else the lab stand-in). */
async function writeOutside(c: Cell, st: string, state: unknown) {
  const d = await c.host.open({ storage: st });
  try { if (d.has.labSetState) await d.labSetState!(state); else await c.host.setState(st, c.lab.scope, state); }
  finally { await d.close(); }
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
      const { next, D, C } = await finish(c, d2, landed); await d2.close();
      return { reached: null, C, D, next, verdictOk: before === 1, verdictWhy: `after reopening the device count was ${before}, expected 1`, outcomes: [], verdicts: [] };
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
      if (file !== undefined && d2.has.importBackup) { const ir = await d2.importBackup!(file); verdicts = ir.verdicts; session(c, d2).push(...(ir.outcomes ?? [])); outcomes.push(...(ir.outcomes ?? []), ...await settle(c, d2)); }
      const { next, D, C } = await finish(c, d2, landed); await d2.close();
      const iC = outcomes.indexOf('conflict');
      return { reached, C, D, next, verdictOk: iC >= 0 && !outcomes.slice(0, iC).includes('stored'), verdictWhy: `expected conflict (not stored over the empty store), got [${outcomes}]`, outcomes, verdicts };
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
      const { next, D, C } = await finish(c, d2, landed); await d2.close();
      return { reached: null, C, D, next, verdictOk: before === 1, verdictWhy: `after the kill the device count was ${before}, expected 1 (signing key: not modelled by the fake chain)`, outcomes: [], verdicts: [] };
    }
    case 'move-pending-export': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const reached = await cutThenClose(c, st);
      const dA = await host.open({ storage: st }); let file: string | undefined;
      if (dA.has.exportBackup) file = await dA.exportBackup!(); await dA.close();
      const sB = host.newStorage(`${s.name}-B`); const dB = await host.open({ storage: sB });
      let verdicts: string[] = []; let during: string[] = [];
      if (file !== undefined && dB.has.importBackup) { const ir = await dB.importBackup!(file); verdicts = ir.verdicts; during = ir.outcomes ?? []; session(c, dB).push(...during); }
      else c.notes.push('no export/import: B starts empty');
      const outcomes = [...during, ...await settle(c, dB)];
      const { next, D, C } = await finish(c, dB, landed); await dB.close();
      return { reached, C, D, next, verdictOk: has(verdicts, 'carried') && has(outcomes, 'stored'), verdictWhy: `expected carried then stored, got verdicts [${verdicts}] outcomes [${outcomes}]`, outcomes, verdicts };
    }
    case 'move-stale-backup': {
      const w = await warmUp(c, st); if (!w.ok) { await w.d.close(); return fail(`warm-up failed: ${short(w.error)}`); }
      let file: string | undefined; if (w.d.has.exportBackup) file = await w.d.exportBackup!();
      const r2 = await call(c, w.d); if (!r2.ok) { await w.d.close(); return fail(`second call failed: ${short(r2.error)}`); }
      let verdicts: string[] = [];
      if (file !== undefined && w.d.has.importBackup) verdicts = (await w.d.importBackup!(file)).verdicts; else c.notes.push('no export/import: nothing to import');
      const Dimp = await readD(c, w.d);
      // LAB3: the next call is made (was `next: true`)
      const { next, D, C } = await finish(c, w.d, landed); await w.d.close();
      const imp = file !== undefined && w.d.has.importBackup;
      return { reached: null, C, D, next, verdictOk: (!imp || has(verdicts, 'older')) && Dimp === 2, verdictWhy: `expected older and the state unchanged, got [${verdicts}] count ${Dimp}`, outcomes: [], verdicts };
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
      const Dimp = await readD(c, t.d);
      c.I -= variant === 'network' ? 1 : 0; // the foreign device's call is on the old chain
      // LAB3: the next call is made (was `next: true`)
      const { next, D, C } = await finish(c, t.d, () => landed() - base); await t.d.close();
      const imp = file !== undefined && t.d.has.importBackup;
      return { reached: null, C, D, next, verdictOk: (!imp || has(verdicts, 'foreign')) && Dimp === 1, verdictWhy: `expected foreign and no change, got [${verdicts}] count ${Dimp}`, outcomes: [], verdicts };
    }
    case 'network-restart': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const reached = await cutThenClose(c, st);
      lab.chain.restart();
      const d2 = await host.open({ storage: st });
      const o1 = await rec(c, d2); lab.chain.advancePastTtl(lab.timing.ttlMarginMs); const o2 = await rec(c, d2, true);
      const Dr = await readD(c, d2);
      const outcomes = [...o1, ...o2];
      if (Dr === D_FAIL) { await d2.close(); return { reached, C: 0, D: Dr, next: false, verdictOk: false, outcomes, verdicts: [] }; }
      if (Dr !== 1) c.notes.push(`device count ${Dr} after the restart, expected 1 (unchanged)`);
      // LAB3: the next call is made on the new chain (was `next: true`, C hand-set to 1). What the device must hold: the
      // one call that landed on the old chain before the cut (gone with it) + the new chain's landed calls.
      const { next, D, C } = await finish(c, d2, () => 1 + landed()); await d2.close();
      // pass rule: the hash is unchanged (count 1), the entry stays foreign (seen again after TTL: nothing deleted)
      const verdictOk = has(o1, 'foreign') && has(o2, 'foreign') && Dr === 1;
      return { reached, C, D, next, verdictOk, verdictWhy: `expected foreign before and after TTL (nothing deleted), got [${o1}] then [${o2}], count ${Dr}`, outcomes, verdicts: [] };
    }
    case 'ledger-era-mismatch': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      if (variant === 'unlanded') lab.chain.swallow = true;
      const reached = await cutThenClose(c, st);
      lab.chain.swallow = false; lab.chain.eraNow = 'v10';
      const d2 = await host.open({ storage: st });
      const outcomes = await settle(c, d2);
      lab.chain.advancePastTtl(lab.timing.ttlMarginMs); outcomes.push(...await rec(c, d2, true));
      // LAB3: the next call is made (was `next: true` + skipStuck)
      const { next, D, C } = await finish(c, d2, landed); await d2.close();
      const allowed = new Set(['stored', 'pending', 'undecidable', 'offline']);
      return { reached, C, D, next, verdictOk: !has(outcomes, 'dropped') && outcomes.every((o) => allowed.has(o)), verdictWhy: `era change alone must not drop or delete: got [${outcomes}]`, outcomes, verdicts: [] };
    }
    // ---- LAB3: FABLE-JUDGE-GRID 2, scenes 19–26 (22 and 23's cut half: scene 4 chain variants) ----
    case 'account-switch': {
      const A = lab.scope, B = 'lab-other-account';
      const landedOf = (who: string) => lab.chain.landed(lab.contract.address, lab.contract.privateStateId, who);
      if (variant === 'later') { const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`); }
      const reached = await cutThenClose(c, st);
      // the same device, another wallet account
      const dB = await host.open({ storage: st, scope: B });
      const oB = await settle(c, dB);
      const fB = await finish(c, dB, () => landedOf(B)); await dB.close();
      // back to A
      const dA = await host.open({ storage: st, scope: A });
      const oA = await settle(c, dA);
      const fA = await finish(c, dA, () => landedOf(A)); await dA.close();
      c.notes.push(`account B: chain ${fB.C} device ${fB.D < 0 ? '?' : fB.D} next ${fB.next ? 'ok' : 'failed'}; account A: chain ${fA.C} device ${fA.D < 0 ? '?' : fA.D}`);
      // one verdict for the two accounts: the worse pair (B holding A's state: wrong-verdict; A missing its call: lost)
      const sev = (x: typeof fA) => (x.D === D_FAIL || x.C === null ? 5 : x.D !== D_UNKNOWN && x.D > x.C ? 4 : x.D === D_UNKNOWN || x.D < x.C ? 3 : !x.next ? 2 : 0);
      const f = sev(fB) >= sev(fA) ? fB : fA;
      return { reached, C: f.C, D: f.D, next: fB.next && fA.next, verdictOk: has(oA, 'stored') && !has(oB, 'stored'), verdictWhy: `expected nothing stored for B and stored back on A, got B [${oB}] A [${oA}]`, outcomes: [...oB, ...oA], verdicts: [] };
    }
    case 'network-detour': {
      const X = lab.chain;
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const reached = await cutThenClose(c, st);
      // another live network: another genesis, no such tx, its clock past the cut tx's TTL + margin + 30 s
      const tx = X.lastAccepted();
      const Y = new FakeChain(); Y.timeMs = (tx?.ttl ?? X.timeMs) + lab.timing.ttlMarginMs + 31_000;
      lab.chain = Y;
      let oY: string[];
      try { const dY = await host.open({ storage: st }); oY = await settle(c, dY); await dY.close(); }
      finally { lab.chain = X; }
      X.advanceTo(Y.timeMs); // the detour took as long on X
      const dX = await host.open({ storage: st });
      const oX = await settle(c, dX);
      const { next, D, C } = await finish(c, dX, landed); await dX.close();
      return { reached, C, D, next, verdictOk: !has(oY, 'dropped') && !has(oY, 'stored') && has(oX, 'stored'), verdictWhy: `expected nothing dropped on the other network and stored back home, got Y [${oY}] X [${oX}]`, outcomes: [...oY, ...oX], verdicts: [] };
    }
    case 'two-processes': {
      if (variant === 'kill-holder') {
        const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
        // the holder dies at point 4 in the middle of its call (lock held, bytes accepted); the other process / tab goes on
        const reached = await cutThenClose(c, st);
        const d2 = await host.open({ storage: st });
        const { next, D, C } = await finish(c, d2, landed); await d2.close();
        return { reached, C, D, next, verdictOk: true, outcomes: session(c, d2), verdicts: [] };
      }
      // like scene 12, but two real processes (@kill) / two real tabs of one browser profile (@tab)
      const d1 = await host.open({ storage: st }), d2 = await host.open({ storage: st });
      let ok = 0, rounds = 0;
      while (ok < 50 && rounds < 200) { rounds++; const rs = await Promise.all([call(c, d1), call(c, d2)]); ok += rs.filter((r) => r.ok).length; }
      await noteProbe(c, d1); await noteProbe(c, d2);
      const outcomes = await settle(c, d1);
      const D = await readD(c, d1); await d1.close(); await d2.close();
      if (ok < 50) c.notes.push(`${ok} of 50 calls went through in ${rounds} rounds`);
      return { reached: null, C: landed(), D, next: ok >= 50, verdictOk: true, outcomes, verdicts: [] };
    }
    case 'fail-fallible': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const d = await host.open({ storage: st });
      lab.chain.landingRule = at('FailFallible', lab.chain.blockMs);
      const r = await call(c, d); await noteProbe(c, d);
      lab.chain.landingRule = undefined;
      if (r.ok) c.notes.push('the FailFallible call reported ok');
      const outcomes = await settle(c, d);
      const { next, D, C } = await finish(c, d, landed); await d.close();
      const failed = lab.chain.failed(lab.contract.address, lab.contract.privateStateId);
      if (failed !== 1) c.notes.push(`${failed} call(s) recorded failed on chain, expected 1`);
      return { reached: null, C, D, next, verdictOk: (has(outcomes, 'dropped') || (!outcomes.length && !r.ok /* let go by the call itself */)) && !has(outcomes, 'stored') && !has(outcomes, 'undecidable'), verdictWhy: `expected dropped (failed whole, I150; a call that stays in part is test/empty.unit.ts, the model and test/devnet/partly.ts), got [${outcomes}]`, outcomes, verdicts: [] };
    }
    case 'ttl-boundary-lag': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      lab.chain.landingRule = at('SucceedEntirely', (tx) => tx.ttl - 1_000); // the last block before TTL
      const reached = await cutThenClose(c, st, { reader: 'graphql' });
      lab.chain.landingRule = undefined;
      const tx = lab.chain.lastAccepted();
      if (!tx) return fail('the cut call reached no chain');
      const m = lab.timing.ttlMarginMs;
      lab.chain.advanceTo(tx.ttl + m + 60_000);
      const d2 = await host.open({ storage: st, reader: 'graphql' });
      // indexer state set after the device opened (open-time reads, e.g. the vault's genesis, must not move it)
      if (variant === 'replica') { lab.chain.replicaLagMs = lab.chain.timeMs - (tx.ttl - 2_000); lab.chain.gqlSeq = 0; } // B has not indexed the tx's block
      else lab.chain.catchUp = { at: tx.ttl - 2_000, stepMs: m + 70_000 }; // one request crosses the tx's block
      const early = await rec(c, d2);
      lab.chain.catchUp = undefined; lab.chain.replicaLagMs = 0;
      const late = await settle(c, d2);
      const { next, D, C } = await finish(c, d2, landed); await d2.close();
      const why = noDrop(early.filter((o) => o !== 'stored')) ?? (has([...early, ...late], 'stored') ? undefined : `expected stored, got early [${early}] late [${late}]`);
      return { reached, C, D, next, verdictOk: !why, verdictWhy: why, outcomes: [...early, ...late], verdicts: [] };
    }
    case 'store-changed-outside': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const reached = await cutThenClose(c, st);
      // #next: what the cut call would have stored; #other: a state of no count (and no marker)
      await writeOutside(c, st, variant === 'next' ? stateOf(2, lab.marker) : { count: 1n, secret: 'lab-outside-writer', sk: new Uint8Array([7, 7, 7]) });
      const d2 = await host.open({ storage: st });
      const setsBefore = (await d2.probe()).sets;
      const outcomes = await settle(c, d2);
      const recoverSets = (await d2.probe()).sets - setsBefore;
      const { next, D, C } = await finish(c, d2, landed); await d2.close();
      const ok = variant === 'next' ? has(outcomes, 'stored') && recoverSets === 0 : has(outcomes, 'conflict') && !has(outcomes, 'stored') && recoverSets === 0;
      return { reached, C, D, next, verdictOk: ok, verdictWhy: `${variant === 'next' ? 'expected stored (cleanup only)' : 'expected conflict (not overwritten)'}, got [${outcomes}], ${recoverSets} store write(s) while recovering`, outcomes, verdicts: [] };
    }
    case 'journal-unreadable': {
      const w = await warmUp(c, st); await w.d.close(); if (!w.ok) return fail(`warm-up failed: ${short(w.error)}`);
      const reached = await cutThenClose(c, st);
      const n = await host.corruptJournal(st);
      c.notes.push(`${n} journal record(s) cut in half`);
      const d2 = await host.open({ storage: st });
      const outcomes = await settle(c, d2);
      const { next, D, C } = await finish(c, d2, landed); await d2.close();
      return { reached, C, D, next, verdictOk: has(outcomes, 'unreadable') && !has(outcomes, 'stored'), verdictWhy: `expected unreadable (nothing stored), got [${outcomes}]`, outcomes, verdicts: [] };
    }
    // ---- opt-in 28 (N1, FINDINGS 2026-12-22 H1–H4): a participant attaches with no stored private state on this device
    case 'join-fresh-secret': {
      const noJoin = (): Facts => { c.notes.push('the subject has no join() (E13): scene 28 needs the app\'s join'); return { reached: false, C: null, D: D_FAIL, next: false, verdictOk: false, outcomes: [], verdicts: [] }; };
      let file: string | undefined; let target = st;
      if (variant !== 'new-participant') {
        // device A: a new participant (the person chose "new" on this device: the same setup for every subject), two landed calls
        const dA = await host.open({ storage: st });
        if (!dA.has.join) { await dA.close(); return noJoin(); }
        const jA = await dA.join!({ create: true });
        if (!jA.ok) { await dA.close(); return fail(`join on device A failed: ${short(jA.error)}`); }
        for (let i = 0; i < 2; i++) { const r = await call(c, dA); if (!r.ok) { await noteProbe(c, dA); await dA.close(); return fail(`call ${i + 1} on device A failed: ${short(r.error)}`); } }
        await noteProbe(c, dA);
        if (dA.has.exportBackup) file = await dA.exportBackup!();
        await dA.close();
        if (variant === 'store-wiped') await host.wipe(st); else target = host.newStorage(`${s.name}-B`);
      }
      const C0 = landed();
      const d = await host.open({ storage: target });
      if (!d.has.join) { await d.close(); return noJoin(); }
      // the app at start, no person in the loop
      const j1 = await d.join!();
      const Dj = await readD(c, d);
      // the chain holds the participant's calls and the device now holds a state of no landed count, with no error: a new secret
      const silent = j1.ok && C0 > 0 && Dj === D_UNKNOWN;
      const w1 = j1.ok ? (silent ? 'silent-fresh' : Dj === D_UNKNOWN ? 'joined-new' : 'joined') : words([j1.word ?? 'join-refused'])[0];
      session(c, d).push(w1);
      const outcomes = [w1]; let verdicts: string[] = [];
      if (!j1.ok) {
        // the lab as the person, by what the chain shows: the participant has calls -> bring the original device's backup; none -> start new
        if (C0 > 0) {
          if (file !== undefined && d.has.importBackup) { const ir = await d.importBackup!(file); verdicts = ir.verdicts; outcomes.push(...(ir.outcomes ?? [])); c.human.actions.push('import-backup'); }
          else c.notes.push('the join was refused and there is no backup to bring');
        } else c.human.actions.push('create-new');
        const j2 = await d.join!(C0 > 0 ? undefined : { create: true });
        outcomes.push(j2.ok ? 'joined' : words([j2.word ?? 'join-refused'])[0]);
        if (!j2.ok) c.notes.push(`join after the person: ${short(j2.error)}`);
      }
      const { next, D, C } = await finish(c, d, landed); await d.close();
      return { reached: null, C, D, next, verdictOk: !silent, verdictWhy: `the join started with a new secret and no error (chain ${C0} landed calls, the device state after the join matches none)`, outcomes, verdicts };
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
  const sc = spec.scene === 'baseline' ? undefined : spec.scene;
  const byMethod = !!(sc?.point || sc?.methods);
  const c: Cell = { lab, host, subject, table: o.table, method: byMethod ? spec.method ?? 'block' : 'block', I: 0, okCalls: 0, submits: 0, notes: [], sessions: new Map(), lateBusy: new Set(), human: { actions: [], after: null } };
  const name = sc?.name ?? 'baseline';
  const asserted = isAsserted(subject.name); const caps = inCaps(sc, subject.caps) && !sc?.beyond?.includes(spec.variant ?? '');
  const t0 = performance.now();
  let f: Facts;
  try {
    f = !sc ? await baseline(c) : sc.point ? await cutScene(c, sc, spec.method!, spec.variant || undefined) : await otherScene(c, sc, spec.variant || undefined);
  } catch (e: any) {
    c.notes.push(`lab error: ${short(e?.message ?? e)}`);
    f = { reached: null, C: null, D: D_FAIL, next: false, verdictOk: false, outcomes: [], verdicts: [] };
  } finally { lab.chain.landingRule = undefined; }
  const result = judge(c, f, asserted);
  // interventions: person episodes (one per opened device that showed a person word or a late busy), person actions, stuck
  const seen = new Set<string>(); let episodes = 0;
  for (const [d, l] of c.sessions) { const p = l.filter((w) => PERSON_WORDS.has(w)); p.forEach((w) => seen.add(w)); if (p.length || c.lateBusy.has(d)) episodes++; if (c.lateBusy.has(d)) seen.add('busy-late'); }
  const interventions = result === 'incomplete' || result === 'unverified' || result === 'not-run' ? 0 : Math.max(episodes, c.human.actions.length, f.next ? 0 : 1);
  const waived = result === 'stuck' && c.human.after === 'ok' && f.verdictOk; // the subject's own person path clears it (header)
  if (waived && asserted && caps) c.notes.push('stuck until a person acts (resolve / discard), then ok: counted as an intervention, not red');
  return {
    id: cellId(subject.name, name, byMethod ? spec.method : undefined, spec.variant || undefined), subject: subject.name, scene: name, n: sc?.n ?? 0,
    ...(byMethod ? { method: spec.method } : {}), ...(spec.variant ? { variant: spec.variant } : {}), run: spec.run,
    result, inCaps: caps, asserted, red: isRed(result, asserted, caps) && !waived,
    reached: f.reached ?? null,
    chain: 'fake', counts: { chain: f.C, device: f.D < 0 ? null : f.D, intended: c.I }, outcomes: words(f.outcomes), verdicts: words(f.verdicts),
    interventions, human: { words: [...seen], actions: c.human.actions, after: c.human.after },
    note: c.notes.join('; ').slice(0, 300), ms: Math.round(performance.now() - t0),
    obs: { v: 'scene/1', reached: f.reached ?? null, C: f.C, D: f.D, I: c.I, okCalls: c.okCalls, submits: c.submits, next: f.next, verdictOk: f.verdictOk },
  };
}
