// T3 devnet layer: the bench cell script of lab/bench/cell.ts (BENCH.md 4) for a real chain. Same steps, same record
// (`bench/1`, judged by the sealed checker), with what a real chain needs changed and nothing else:
//   - time is the wall clock (a devnet block is ~6 s of real time): "the user waits" = sleep (advance, advancePastTtl);
//   - chain effects are counted from the indexer: every tx a device's wallet balanced (tagged with the device) is looked
//     up by its identifiers (SUCCESS = landed, FAILURE = failed); a submitted tx not yet indexed is waited for (<= 30 s);
//   - the app's join: a device that has no private state when it makes its first call gets the app's initial one
//     ({ privateCounter: 0 }, example-counter joinContract: "only a first join stores the initial one"), written the
//     way the app writes its store (labSetState, else the lab stand-in store). An arm whose adapter does its own join
//     (ownJoin: CG's start path, START.md join / joinAsNew) is left alone: a state written for it would hide what it does;
//   - the call timeout is the devnet one (a call proves for real).
// Kept identical: the warm-up, the cut call, the cut's aftermath (outage end + wait to cut + outageMs), the follow
// actions, start-up recovery (look again every block x10, then past TTL + margin + 30 s), the strict next call
// (again every block x10, then past TTL + margin + 30 s after a recover), the person step, the snapshot before it.
import { isAsserted, inCaps as sceneInCaps } from '../engine/scenes.ts';
import { DEAD_KINDS, type BenchCut } from '../engine/proxy.ts';
import { journalFileCount, STARTUP_LOOKS, type BenchObs, type BenchRecord, type Role, type DeviceValue } from '../bench/cell.ts';
import type { Dev, Host, LabRun } from '../engine/host.ts';
import type { LabSubject, Method } from '../engine/contract.ts';
import type { BenchGrid, BenchRunPlan } from '../bench/spec.ts';

export interface DevnetChainLike {
  readonly timeMs: number; readonly blockMs: number;
  advance(ms: number): Promise<void>; advanceTo(t: number): Promise<void>; advancePastTtl(marginMs: number): Promise<void>;
  /** new run: forget the tracked txs */
  reset(): void;
  /** counts from the indexer (tracked txs of this run): landed per device tag (undefined = all), failed, accepted */
  counts(tags: Record<Role, string>): Promise<{ landed: Record<Role, number>; total: number; failed: number; accepted: number }>;
  notes(): string[];
}

const D_FAIL = -1, D_UNKNOWN = -2;
const within = <T>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms).unref?.())]);
const short = (s?: string) => String(s ?? '').replace(/\s+/g, ' ').slice(0, 100);
const words = (a: string[]) => a.map((w) => (/^[a-z][a-z0-9-]{0,39}$/.test(String(w)) ? w : 'other'));
const unsettled = (o: string[]) => o.some((x) => x === 'pending' || x === 'offline' || x === 'busy');
const toValue = (d: number): DeviceValue => (d === D_FAIL ? 'unreadable' : d === D_UNKNOWN ? 'unknown' : d);

interface Ctx {
  lab: LabRun; chain: DevnetChainLike; host: Host; table: Map<string, number>; storages: Record<Role, string>;
  I: Record<Role, number>; okCalls: number; submits: number; notes: string[]; timeoutMs: number; initial: unknown;
  sessions: { role: Role; words: string[]; lateBusy: boolean }[];
  joined: WeakSet<Dev>; ownJoin: boolean;
  at?: { I: Record<Role, number>; okCalls: number; submits: number; chain: BenchObs['chain'] };
}
async function snap(x: Ctx) {
  const c = await x.chain.counts(x.storages);
  x.at = { I: { ...x.I }, okCalls: x.okCalls, submits: x.submits, chain: { landed: { A: c.landed.A, B: x.storages.B ? c.landed.B : 0 }, total: c.total, failed: c.failed, accepted: c.accepted } };
}
/** The app's join before a device's first call: no private state here -> the app's initial one (see the header). */
async function join(x: Ctx, d: Dev, role: Role) {
  if (x.ownJoin || x.joined.has(d)) return; x.joined.add(d);
  try {
    if ((await within(d.stateHash(), x.timeoutMs, 'timeout' as any)) !== null) return;
    if (d.labSetState) await d.labSetState(x.initial); else await x.host.setState(x.storages[role], x.lab.scope, x.initial);
  } catch (e: any) { x.notes.push(`app join: ${short(e?.message ?? e)}`); }
}
async function call(x: Ctx, d: Dev, role: Role, retry = false) {
  if (!retry) x.I[role]++;
  await join(x, d, role);
  const r = await within(d.call(), x.timeoutMs, { ok: false, error: 'lab: call timed out' });
  if (r.ok) x.okCalls++;
  return r;
}
async function readD(x: Ctx, d: Dev): Promise<number> {
  try { const h = await within(d.stateHash(), x.timeoutMs, undefined as any); if (h === undefined) return D_FAIL; if (h === null) return 0; return x.table.get(h) ?? D_UNKNOWN; }
  catch { return D_FAIL; }
}
async function noteProbe(x: Ctx, d: Dev) { try { const p = await d.probe(); x.submits += p.counts.submit; return p; } catch { return undefined; } }
function session(x: Ctx, role: Role) { const s = { role, words: [] as string[], lateBusy: false }; x.sessions.push(s); return s; }
async function rec(x: Ctx, d: Dev, s: ReturnType<typeof session>, late = false) {
  let o: string[];
  try { o = (await within(d.recover(), x.timeoutMs, { outcomes: ['lab-timeout'] })).outcomes; }
  catch (e: any) { o = ['recover-failed']; x.notes.push(`recover() threw: ${short(e?.message ?? e)}`); }
  s.words.push(...words(o));
  if (late && o.includes('busy')) s.lateBusy = true;
  return o;
}
async function startUp(x: Ctx, d: Dev, s: ReturnType<typeof session>) {
  let r = await rec(x, d, s);
  for (let i = 0; i < STARTUP_LOOKS && unsettled(r); i++) { await x.chain.advance(x.chain.blockMs); r = await rec(x, d, s); }
  if (unsettled(r)) { await x.chain.advancePastTtl(x.lab.timing.ttlMarginMs); await rec(x, d, s, true); }
}
async function landedNow(x: Ctx, role: Role | undefined) { const c = await x.chain.counts(x.storages); return role ? c.landed[role] : c.total; }

async function finish(x: Ctx, d: Dev, role: Role, s: ReturnType<typeof session>, cutAt: number | null, wall0: number, awayMs: number, perDevice: boolean, zombieMs = 0): Promise<{ next: BenchObs['next']; person: BenchObs['person']; D: number }> {
  let attempts = 1;
  let r = await call(x, d, role);
  for (let i = 0; i < STARTUP_LOOKS && !r.ok; i++) { await x.chain.advance(x.chain.blockMs); attempts++; r = await call(x, d, role, true); }
  if (!r.ok) { await x.chain.advancePastTtl(x.lab.timing.ttlMarginMs); await rec(x, d, s, true); attempts++; r = await call(x, d, role, true); }
  const tOk = x.chain.timeMs; const wOk = performance.now();
  await noteProbe(x, d);
  const D = await readD(x, d);
  await snap(x);
  // zombieMs: the in-process stand-in of a dead tab may still run its call after the cut (its providers throw) and the
  // script waits for it before the follow action; a dead tab does not, so that wait is not the user's (taken out here,
  // kept in obs.devnet). The lab's clock does not move while the stand-in only hits cut-off providers.
  const next = { ok: r.ok, attempts, chainMsFromCut: r.ok && cutAt !== null ? tOk - cutAt - zombieMs : null, wallMsFromCut: r.ok ? Math.round(wOk - wall0 - zombieMs) : null, awayMs, ...(r.ok ? {} : { error: short(r.error) }) };
  let person: BenchObs['person'] = null;
  if (!r.ok) {
    if (!d.resolve) person = { has: false, actions: [], ok: null, value: null, chain: null };
    else {
      const C = await landedNow(x, perDevice ? role : undefined);
      let actions: string[];
      try { actions = (await within(d.resolve({ landed: C > Math.max(D, 0) }), x.timeoutMs, { actions: ['lab-timeout'] })).actions; }
      catch (e: any) { actions = ['resolve-failed']; x.notes.push(`resolve() threw: ${short(e?.message ?? e)}`); }
      const r2 = await call(x, d, role, true); await noteProbe(x, d);
      const D2 = await readD(x, d);
      person = { has: true, actions: words(actions), ok: r2.ok, value: toValue(D2), chain: await landedNow(x, perDevice ? role : undefined) };
      if (!r2.ok) x.notes.push(`after the person: ${short(r2.error)}`);
    }
  }
  return { next, person, D };
}

export interface DevnetCellOptions { lab: LabRun; chain: DevnetChainLike; host: Host; subject: LabSubject; table: Map<string, number>; grid: BenchGrid; plan: BenchRunPlan; method: Method; source?: string; timeoutMs: number; initial: unknown }

/** One bench cell run on the devnet (the contract is the lab's deployed one; fresh device storages per run). */
export async function runDevnetCell(o: DevnetCellOptions): Promise<BenchRecord & { chain: any }> {
  const { lab, host, subject, grid, plan, chain } = o; const cell = plan.cell;
  chain.reset();
  const t0 = performance.now();
  const x: Ctx = { lab, chain, host, table: o.table, storages: { A: host.newStorage('bench-A'), B: '' }, I: { A: 0, B: 0 }, okCalls: 0, submits: 0, notes: [], sessions: [], timeoutMs: o.timeoutMs, initial: o.initial, joined: new WeakSet(), ownJoin: !!(subject as { ownJoin?: boolean }).ownJoin };
  const kind = cell.cut === 'none' ? undefined : cell.cut;
  const dead = !!kind && DEAD_KINDS.includes(kind);
  const obs: BenchObs = {
    cut: null, cutCall: null, cutAt: null, intents: { A: 0, B: 0 }, okCalls: 0, submits: 0, chain: { landed: { A: 0, B: 0 }, total: 0, failed: 0, accepted: 0 },
    devices: {}, journalFiles: {}, judge: { roles: ['A'], perDevice: false }, sessions: x.sessions, verdicts: [], next: null, person: null, notes: x.notes,
  };
  let zombieMs = 0;
  const finishWith = async (role: Role, d: Dev, s: ReturnType<typeof session>, awayMs: number, wall0: number) => {
    const f = await finish(x, d, role, s, obs.cutAt, wall0, awayMs, obs.judge.perDevice, zombieMs);
    obs.next = f.next; obs.person = f.person; obs.devices[role] = toValue(f.D);
  };
  try {
    const d0 = await host.open({ storage: x.storages.A });
    const w = await call(x, d0, 'A'); await noteProbe(x, d0); await d0.close();
    if (!w.ok) { x.notes.push(`warm-up call failed: ${short(w.error)}`); return await done(); }
    let tab2: Dev | undefined; let tab2s: ReturnType<typeof session> | undefined;
    if (cell.follow === 'other-tab') { tab2 = await host.open({ storage: x.storages.A }); tab2s = session(x, 'A'); await rec(x, tab2, tab2s); }
    const bench: BenchCut | undefined = kind && plan.point ? { point: plan.point, kind, ...(plan.offsetMs !== undefined ? { offsetMs: plan.offsetMs } : {}), outageCalls: grid.outageCalls } : undefined;
    const dc = await host.open({ storage: x.storages.A, ...(bench ? { bench, cut: { method: o.method } } : {}) });
    const chainStart = chain.timeMs; const wall0 = performance.now();
    const rc = await call(x, dc, 'A');
    obs.cutCall = { ok: rc.ok, ...(rc.ok ? {} : { error: short(rc.error) }), chainStart, chainEnd: chain.timeMs };
    let dcAlive = true;
    if (bench && plan.point === 'after-call' && rc.ok) { await dc.fireAfterCall(); if (dead) { await dc.kill(); dcAlive = false; } }
    const pv = await noteProbe(x, dc);
    if (bench) {
      const b = pv?.bench;
      obs.cut = { point: plan.point!, kind: kind!, u: plan.u!, ...(plan.offsetMs !== undefined ? { offsetMs: plan.offsetMs } : {}), reached: !!b?.fired || (plan.point === 'after-call' && rc.ok),
        ...(b ? { fired: b.fired, atChainMs: b.atChainMs, sinceAcceptMs: b.sinceAcceptMs, acceptedAt: b.acceptedAt, refused: b.refused, outageOver: b.outageOver, seenBlock: b.seenBlock } : {}) };
      if (plan.point === 'after-call' && rc.ok && obs.cut.atChainMs === undefined) obs.cut.atChainMs = chain.timeMs;
      obs.cutAt = obs.cut.atChainMs ?? null;
    } else obs.cutAt = chain.timeMs;
    if (dead && obs.cut?.fired && typeof obs.cut.atChainMs === 'number') zombieMs = Math.max(0, obs.cutCall.chainEnd - obs.cut.atChainMs);
    (obs as any).devnet = { zombieMs };
    if (bench && !obs.cut!.reached) { x.notes.push(`cut point ${plan.point} not reached`); if (dcAlive) await dc.close(); if (tab2) await tab2.close(); return await done(); }
    if (dead) { if (dcAlive) await dc.close(); dcAlive = false; }
    else if (bench && (kind === 'offline' || kind === 'indexer-stop')) { await dc.endOutage(); if (obs.cutAt !== null) await chain.advanceTo(obs.cutAt + grid.outageMs); }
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
        const dx = dcAlive ? dc : await host.open({ storage: x.storages.A });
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
        const away0 = chain.timeMs; await chain.advancePastTtl(lab.timing.ttlMarginMs); const awayMs = chain.timeMs - away0;
        if (dcAlive) { await dc.close(); dcAlive = false; }
        const dA = await host.open({ storage: x.storages.A }); const sA = session(x, 'A');
        await startUp(x, dA, sA); await finishWith('A', dA, sA, awayMs, wall0); await dA.close();
        break;
      }
    }
  } catch (e: any) {
    x.notes.push(`lab error: ${short(e?.message ?? e)}`);
  }
  return await done();

  async function done() {
    if (!x.at) await snap(x);
    if (obs.next?.chainMsFromCut !== undefined && (obs as any).devnet) (obs as any).devnet.rawNextMs = obs.next.chainMsFromCut === null ? null : obs.next.chainMsFromCut + zombieMs;
    obs.intents = x.at!.I; obs.okCalls = x.at!.okCalls; obs.submits = x.at!.submits; obs.chain = x.at!.chain;
    for (const r of obs.judge.roles) if (x.storages[r]) obs.journalFiles[r] = journalFileCount(x.storages[r]);
    const caps = sceneInCaps({ needs: cell.needs } as any, subject.caps);
    const notes = [...chain.notes(), ...x.notes];
    return {
      kind: 'bench/1' as const, source: o.source ?? 'grid', id: `${subject.name}/${cell.key}@${o.method}`, subject: subject.name, cell: cell.key, stage: cell.stage, cut: cell.cut, follow: cell.follow,
      method: o.method, run: plan.run, of: plan.of, asserted: isAsserted(subject.name), inCaps: caps, chain: 'devnet' as any,
      obs: { ...obs, notes: notes.map((n) => n.slice(0, 160)).slice(0, 8) }, ms: Math.round(performance.now() - t0),
    };
  }
}
