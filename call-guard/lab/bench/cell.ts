// LAB4 bench cell script (docs/gate3/BENCH.md 4): one script for every cell (stage × cut × follow), host-agnostic.
// It only ACTS and RECORDS: no verdict here. Every observation the checker (lab/judge/check.ts) needs goes into the
// run record (`runs.jsonl`, kind "bench/1"): intents, the cut and when it fired, chain effects, device values, journal
// file counts, outcome words per opened device, the next call (result, attempts, time since the cut), the person step.
// Only lab-made values: counts, words (short lowercase), chain times. Never a private state, a hash, the marker.
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { FakeChain, hex } from '../engine/fake-chain.ts';
import { DEAD_KINDS, type BenchCut, type BenchKind, type BenchPoint, type BenchProbe } from '../engine/proxy.ts';
import { isAsserted, inCaps as sceneInCaps, CALL_TIMEOUT_MS } from '../engine/scenes.ts';
import type { Dev, Host, LabRun } from '../engine/host.ts';
import type { LabSubject, Method } from '../engine/contract.ts';
import type { BenchGrid, BenchRunPlan } from './spec.ts';

export type Role = 'A' | 'B';
/** A device value: the number of landed calls its private state stands for; 'unknown' = matches no count; 'unreadable' = the read failed. */
export type DeviceValue = number | 'unknown' | 'unreadable';
export interface BenchObs {
  /** the cut: stage sub-point, kind, u, the proxy's report (fired, chain time, refused calls, …); null for a normal cell */
  cut: null | ({ point: BenchPoint; kind: BenchKind; u: number; offsetMs?: number; reached: boolean } & Partial<Omit<BenchProbe, 'point' | 'kind'>>);
  /** the cut call (tab 1): ok or not, its error (short), chain time when it was made and when it returned */
  cutCall: { ok: boolean; error?: string; chainStart: number; chainEnd: number } | null;
  /** chain time the cut fired (or, for a normal cell, the cut call returned): next-call times count from here */
  cutAt: number | null;
  /** calls the lab made (one call = one intent, BENCH.md 8.8), per device role */
  intents: Record<Role, number>;
  /** calls a device reported ok, and submits that went through the lab proxy (bypass check) */
  okCalls: number; submits: number;
  /** chain effects (landed SucceedEntirely) per device role, failed records, accepted txs */
  chain: { landed: Record<Role, number>; total: number; failed: number; accepted: number };
  /** device value per role at the end (A: the device the follow action ends on, or the one returned to; B: the other device) */
  devices: Partial<Record<Role, DeviceValue>>;
  /** files outside the private-state store (journal records) per role at the end (Node hosts; null in a tab) */
  journalFiles: Partial<Record<Role, number | null>>;
  /** judged on: one role with every chain effect (perDevice false) or each role against its own (perDevice true) */
  judge: { roles: Role[]; perDevice: boolean };
  /** every opened device instance: its role, its recover() / import outcome words, a busy past TTL + margin + 30 s */
  sessions: { role: Role; words: string[]; lateBusy: boolean }[];
  verdicts: string[];
  /** the next call (strict): ok, attempts (one intent: up to 1 + 10 tries a block apart, then one past TTL + margin + 30 s after a recover), time since the cut */
  next: { ok: boolean; attempts: number; chainMsFromCut: number | null; wallMsFromCut: number | null; awayMs: number; error?: string } | null;
  /** the person step (only if the next call failed): actions the lab took as the person, then one more call */
  person: null | { has: boolean; actions: string[]; ok: boolean | null; value: DeviceValue | null; chain: number | null };
  notes: string[];
}
export interface BenchRecord {
  kind: 'bench/1';
  /** BENCH.md 6: results are reported per source, never pooled (grid = this generator; others / control-side / upstream = sealed scene files) */
  source: string;
  id: string; subject: string; cell: string; stage: string; cut: string; follow: string; method: Method; run: number; of: number;
  asserted: boolean; inCaps: boolean; chain: 'fake';
  obs: BenchObs; ms: number;
}

const D_FAIL = -1, D_UNKNOWN = -2;
const within = <T>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms).unref?.())]);
const short = (s?: string) => String(s ?? '').replace(/\s+/g, ' ').slice(0, 100);
/** subject words in the record: short lowercase words only (anything else, which could carry data, becomes 'other') */
const words = (a: string[]) => a.map((w) => (/^[a-z][a-z0-9-]{0,39}$/.test(String(w)) ? w : 'other'));
const unsettled = (o: string[]) => o.some((x) => x === 'pending' || x === 'offline' || x === 'busy');
const toValue = (d: number): DeviceValue => (d === D_FAIL ? 'unreadable' : d === D_UNKNOWN ? 'unknown' : d);

/** Files under a Node device folder outside its private-state store (kv/private-state*), locks, salts and temp files. */
export function journalFileCount(dir: string): number | null {
  let n = 0;
  const walk = (d: string): boolean => {
    let names: string[]; try { names = readdirSync(d); } catch { return d === dir ? false : true; }
    for (const f of names) {
      const p = path.join(d, f); const rel = path.relative(dir, p).split(path.sep);
      if (rel[0] === 'kv' && rel[1]?.startsWith('private-state')) continue;
      if (/\.(lock|hold|tmp)$/.test(f) || f === 'salt') continue;
      let s; try { s = statSync(p); } catch { continue; }
      if (s.isDirectory()) walk(p); else if (s.isFile()) n++;
    }
    return true;
  };
  return walk(dir) ? n : 0;
}

interface Ctx {
  lab: LabRun; host: Host; table: Map<string, number>; storages: Record<Role, string>;
  I: Record<Role, number>; okCalls: number; submits: number; notes: string[];
  sessions: { role: Role; words: string[]; lateBusy: boolean }[];
  /** the counts at judge time (before the person step) */
  at?: { I: Record<Role, number>; okCalls: number; submits: number; chain: BenchObs['chain'] };
}
function snap(x: Ctx) {
  const c = x.lab.chain; const { address, privateStateId } = x.lab.contract;
  x.at = { I: { ...x.I }, okCalls: x.okCalls, submits: x.submits,
    chain: { landed: { A: landed(x, 'A'), B: x.storages.B ? landed(x, 'B') : 0 }, total: landed(x), failed: c.failed(address, privateStateId), accepted: c.accepted(address, privateStateId) } };
}

/** One call. `retry`: the user presses the same action again (the same intent: not counted again, BENCH.md 4.6). */
async function call(x: Ctx, d: Dev, role: Role, retry = false) {
  if (!retry) x.I[role]++;
  const r = await within(d.call(), CALL_TIMEOUT_MS, { ok: false, error: 'lab: call timed out' });
  if (r.ok) x.okCalls++;
  return r;
}
async function readD(x: Ctx, d: Dev): Promise<number> {
  try { const h = await within(d.stateHash(), CALL_TIMEOUT_MS, undefined as any); if (h === undefined) return D_FAIL; if (h === null) return 0; return x.table.get(h) ?? D_UNKNOWN; }
  catch { return D_FAIL; }
}
async function noteProbe(x: Ctx, d: Dev) { try { const p = await d.probe(); x.submits += p.counts.submit; return p; } catch { return undefined; } }
function session(x: Ctx, role: Role) { const s = { role, words: [] as string[], lateBusy: false }; x.sessions.push(s); return s; }
async function rec(x: Ctx, d: Dev, s: ReturnType<typeof session>, late = false) {
  let o: string[];
  try { o = (await within(d.recover(), CALL_TIMEOUT_MS, { outcomes: ['lab-timeout'] })).outcomes; }
  catch (e: any) { o = ['recover-failed']; x.notes.push(`recover() threw: ${short(e?.message ?? e)}`); }
  s.words.push(...words(o));
  if (late && o.includes('busy')) s.lateBusy = true;
  return o;
}
/**
 * Start-up recovery (BENCH.md 4.5): recover(); while something is still open, the app looks again every block (chain
 * time + blockMs) up to `STARTUP_LOOKS` times (one minute); if it is still open then, chain time past TTL + margin + 30 s
 * and recover() once more (a busy there is a late busy).
 */
export const STARTUP_LOOKS = 10;
async function startUp(x: Ctx, d: Dev, s: ReturnType<typeof session>) {
  let r = await rec(x, d, s);
  for (let i = 0; i < STARTUP_LOOKS && unsettled(r); i++) { x.lab.chain.advance(x.lab.chain.blockMs); r = await rec(x, d, s); }
  if (unsettled(r)) { x.lab.chain.advancePastTtl(x.lab.timing.ttlMarginMs); await rec(x, d, s, true); }
}
const landed = (x: Ctx, role?: Role) => role ? x.lab.chain.landed(x.lab.contract.address, x.lab.contract.privateStateId, undefined, x.storages[role]) : x.lab.chain.landed(x.lab.contract.address, x.lab.contract.privateStateId);

/** The next call (strict, BENCH.md 4.6) on the device the follow action ends on, then its value, then the person step. */
async function finish(x: Ctx, d: Dev, role: Role, s: ReturnType<typeof session>, cutAt: number | null, wall0: number, awayMs: number, perDevice: boolean): Promise<{ next: BenchObs['next']; person: BenchObs['person']; D: number }> {
  let attempts = 1;
  let r = await call(x, d, role);
  // refused: the user tries again every block for a minute (the same intent), then comes back past TTL + margin + 30 s
  for (let i = 0; i < STARTUP_LOOKS && !r.ok; i++) { x.lab.chain.advance(x.lab.chain.blockMs); attempts++; r = await call(x, d, role, true); }
  if (!r.ok) { x.lab.chain.advancePastTtl(x.lab.timing.ttlMarginMs); await rec(x, d, s, true); attempts++; r = await call(x, d, role, true); }
  const tOk = x.lab.chain.timeMs; const wOk = performance.now();
  await noteProbe(x, d);
  const D = await readD(x, d);
  snap(x); // what the checker judges: intents, chain effects and submits before a person acts
  const next = { ok: r.ok, attempts, chainMsFromCut: r.ok && cutAt !== null ? tOk - cutAt : null, wallMsFromCut: r.ok ? Math.round(wOk - wall0) : null, awayMs, ...(r.ok ? {} : { error: short(r.error) }) };
  let person: BenchObs['person'] = null;
  if (!r.ok) {
    if (!d.resolve) person = { has: false, actions: [], ok: null, value: null, chain: null };
    else {
      const C = perDevice ? landed(x, role) : landed(x);
      let actions: string[];
      try { actions = (await within(d.resolve({ landed: C > Math.max(D, 0) }), CALL_TIMEOUT_MS, { actions: ['lab-timeout'] })).actions; }
      catch (e: any) { actions = ['resolve-failed']; x.notes.push(`resolve() threw: ${short(e?.message ?? e)}`); }
      const r2 = await call(x, d, role, true); await noteProbe(x, d);
      const D2 = await readD(x, d);
      person = { has: true, actions: words(actions), ok: r2.ok, value: toValue(D2), chain: perDevice ? landed(x, role) : landed(x) };
      if (!r2.ok) x.notes.push(`after the person: ${short(r2.error)}`);
    }
  }
  return { next, person, D };
}

export interface BenchCellOptions { lab: LabRun; host: Host; subject: LabSubject; table: Map<string, number>; grid: BenchGrid; plan: BenchRunPlan; method: Method; source?: string }

/** Run one bench cell run on a fresh fake chain and a fresh contract address. */
export async function runBenchCell(o: BenchCellOptions): Promise<BenchRecord> {
  const { lab, host, subject, grid, plan } = o; const cell = plan.cell;
  lab.chain = new FakeChain();
  lab.contract = { ...lab.contract, address: hex(32) };
  const t0 = performance.now();
  const x: Ctx = { lab, host, table: o.table, storages: { A: host.newStorage('bench-A'), B: '' }, I: { A: 0, B: 0 }, okCalls: 0, submits: 0, notes: [], sessions: [] };
  const kind = cell.cut === 'none' ? undefined : cell.cut;
  const dead = !!kind && DEAD_KINDS.includes(kind);
  const obs: BenchObs = {
    cut: null, cutCall: null, cutAt: null, intents: { A: 0, B: 0 }, okCalls: 0, submits: 0, chain: { landed: { A: 0, B: 0 }, total: 0, failed: 0, accepted: 0 },
    devices: {}, journalFiles: {}, judge: { roles: ['A'], perDevice: false }, sessions: x.sessions, verdicts: [], next: null, person: null, notes: x.notes,
  };
  const finishWith = async (role: Role, d: Dev, s: ReturnType<typeof session>, awayMs: number, wall0: number) => {
    const f = await finish(x, d, role, s, obs.cutAt, wall0, awayMs, obs.judge.perDevice);
    obs.next = f.next; obs.person = f.person; obs.devices[role] = toValue(f.D);
  };
  try {
    // 1–2. warm-up call on A
    const d0 = await host.open({ storage: x.storages.A });
    const w = await call(x, d0, 'A'); await noteProbe(x, d0); await d0.close();
    if (!w.ok) { x.notes.push(`warm-up call failed: ${short(w.error)}`); return done(); }
    // 3. other-tab: tab 2 is open (and started up) before the cut
    let tab2: Dev | undefined; let tab2s: ReturnType<typeof session> | undefined;
    if (cell.follow === 'other-tab') { tab2 = await host.open({ storage: x.storages.A }); tab2s = session(x, 'A'); await rec(x, tab2, tab2s); }
    // 4. the cut call on tab 1
    const bench: BenchCut | undefined = kind && plan.point ? { point: plan.point, kind, ...(plan.offsetMs !== undefined ? { offsetMs: plan.offsetMs } : {}), outageCalls: grid.outageCalls } : undefined;
    const dc = await host.open({ storage: x.storages.A, ...(bench ? { bench, cut: { method: o.method } } : {}) });
    const chainStart = lab.chain.timeMs; const wall0 = performance.now();
    const rc = await call(x, dc, 'A');
    obs.cutCall = { ok: rc.ok, ...(rc.ok ? {} : { error: short(rc.error) }), chainStart, chainEnd: lab.chain.timeMs };
    let dcAlive = true;
    if (bench && plan.point === 'after-call' && rc.ok) { await dc.fireAfterCall(); if (dead) { await dc.kill(); dcAlive = false; } }
    const pv = await noteProbe(x, dc);
    if (bench) {
      const b = pv?.bench;
      obs.cut = { point: plan.point!, kind: kind!, u: plan.u!, ...(plan.offsetMs !== undefined ? { offsetMs: plan.offsetMs } : {}), reached: !!b?.fired || (plan.point === 'after-call' && rc.ok),
        ...(b ? { fired: b.fired, atChainMs: b.atChainMs, sinceAcceptMs: b.sinceAcceptMs, acceptedAt: b.acceptedAt, refused: b.refused, outageOver: b.outageOver, seenBlock: b.seenBlock } : {}) };
      if (plan.point === 'after-call' && rc.ok && obs.cut.atChainMs === undefined) obs.cut.atChainMs = lab.chain.timeMs;
      obs.cutAt = obs.cut.atChainMs ?? null;
    } else obs.cutAt = lab.chain.timeMs;
    if (bench && !obs.cut!.reached) { x.notes.push(`cut point ${plan.point} not reached`); if (dcAlive) await dc.close(); if (tab2) await tab2.close(); return done(); }
    // the cut's aftermath: a dead device is gone; an outage ends and the user waits until 30 s after the cut
    if (dead) { if (dcAlive) await dc.close(); dcAlive = false; }
    else if (bench && (kind === 'offline' || kind === 'indexer-stop')) { await dc.endOutage(); if (obs.cutAt !== null) lab.chain.advanceTo(obs.cutAt + grid.outageMs); }
    // 5. the follow action
    switch (cell.follow) {
      case 'reopen': {
        if (dcAlive) { await dc.close(); dcAlive = false; }
        const d = await host.open({ storage: x.storages.A }); const s = session(x, 'A');
        await startUp(x, d, s); await finishWith('A', d, s, 0, wall0); await d.close();
        break;
      }
      case 'other-tab': {
        await finishWith('A', tab2!, tab2s!, 0, wall0); await tab2!.close();
        if (dcAlive) { await dc.close(); dcAlive = false; }
        break;
      }
      case 'backup-import': {
        obs.judge = { roles: ['B'], perDevice: false };
        const dx = dcAlive ? dc : await host.open({ storage: x.storages.A }); // reopened only to export: no recover
        let file: string | undefined;
        if (dx.has.exportBackup) { try { file = await dx.exportBackup!(); } catch (e: any) { x.notes.push(`export failed: ${short(e?.message ?? e)}`); } }
        else x.notes.push('no export/import: B starts empty');
        await dx.close(); dcAlive = false;
        x.storages.B = host.newStorage('bench-B');
        const dB = await host.open({ storage: x.storages.B }); const s = session(x, 'B');
        if (file !== undefined && dB.has.importBackup) {
          try { const ir = await dB.importBackup!(file); obs.verdicts = words(ir.verdicts); s.words.push(...words(ir.outcomes ?? [])); }
          catch (e: any) { x.notes.push(`import failed: ${short(e?.message ?? e)}`); s.words.push('import-failed'); }
        } else if (file !== undefined) x.notes.push('B cannot import');
        await startUp(x, dB, s); await finishWith('B', dB, s, 0, wall0); await dB.close();
        break;
      }
      case 'other-device': {
        obs.judge = { roles: ['A', 'B'], perDevice: true };
        x.storages.B = host.newStorage('bench-B');
        const dB = await host.open({ storage: x.storages.B }); const sB = session(x, 'B');
        await startUp(x, dB, sB);
        const rB = await call(x, dB, 'B'); await noteProbe(x, dB);
        if (!rB.ok) x.notes.push(`B's call failed: ${short(rB.error)}`);
        obs.devices.B = toValue(await readD(x, dB)); await dB.close();
        const away0 = lab.chain.timeMs; lab.chain.advancePastTtl(lab.timing.ttlMarginMs); const awayMs = lab.chain.timeMs - away0;
        if (dcAlive) { await dc.close(); dcAlive = false; }
        const dA = await host.open({ storage: x.storages.A }); const sA = session(x, 'A');
        await startUp(x, dA, sA); await finishWith('A', dA, sA, awayMs, wall0); await dA.close();
        break;
      }
    }
  } catch (e: any) {
    x.notes.push(`lab error: ${short(e?.message ?? e)}`);
  }
  return done();

  function done(): BenchRecord {
    if (!x.at) snap(x);
    obs.intents = x.at!.I; obs.okCalls = x.at!.okCalls; obs.submits = x.at!.submits; obs.chain = x.at!.chain;
    for (const r of obs.judge.roles) if (x.storages[r]) obs.journalFiles[r] = host.name === 'chromium' ? null : journalFileCount(x.storages[r]);
    const caps = sceneInCaps({ needs: cell.needs } as any, subject.caps);
    return {
      kind: 'bench/1', source: o.source ?? 'grid', id: `${subject.name}/${cell.key}@${o.method}`, subject: subject.name, cell: cell.key, stage: cell.stage, cut: cell.cut, follow: cell.follow,
      method: o.method, run: plan.run, of: plan.of, asserted: isAsserted(subject.name), inCaps: caps, chain: 'fake',
      obs: { ...obs, notes: x.notes.map((n) => n.slice(0, 160)).slice(0, 8) }, ms: Math.round(performance.now() - t0),
    };
  }
}
