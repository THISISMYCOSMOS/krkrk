// T3 lab layer for the scene sources outside the grid (docs/gate3: BENCH-OTHERS battleship BS1–BS5, BENCH-CONTROL-SIDE
// CS1–CS4, G6-SCENES upstream S1 S2 S3 S5, BENCH-SURVEYED H13 H14). Each scene is mapped onto the lab's one fake app
// (the counter-shaped fake contract: one circuit, private state = count of landed calls) as a cut + a follow action,
// and written as `bench/1` run records with its `source` (others / control-side / upstream / surveyed), so the SEALED
// checker (lab/judge/check.ts) judges them with the grid's rule and reports each source apart.
//   node lab/t3/sources.ts --subject-module lab/subjects/t3/index.ts --subjects a,b --runs 10 --out DIR [--scenes BS1,CS3]
// Cut times: u = sha256("bench/1|<T3 seed>|<scene>|<run>") as BENCH.md 3 (same for every arm: paired), mapped onto the
// scene's sub-points. T3 seed c14ed66fa503a7686b6b4bb9ae665e42 (crypto.randomBytes(16), 2026-12-22T00:03Z, before any of
// these runs). Not run here (said in the result): BS2, BS3 (deploy path: the lab has no deploy), S3 (#1690 migration:
// needs a legacy unscoped Level store that 6.0.0 cannot write, and per-arm Level database names the scene interface
// does not have; an unreadable store is `incomplete` for the checker anyway).
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { stateHash } from '../../src/index.ts';
import { FakeChain, hex } from '../engine/fake-chain.ts';
import { hashTable, isAsserted, inCaps as sceneInCaps, CALL_TIMEOUT_MS } from '../engine/scenes.ts';
import { InProcessHost } from '../runners/fake.ts';
import { runBenchCell, journalFileCount, STARTUP_LOOKS, type BenchObs, type BenchRecord, type Role } from '../bench/cell.ts';
import { readGrid, uOf, type BenchCell, type BenchRunPlan } from '../bench/spec.ts';
import type { BenchPoint, BenchKind } from '../engine/proxy.ts';
import type { Caps, LabSubject } from '../engine/contract.ts';
import type { Dev, Host, LabRun } from '../engine/host.ts';
import { check } from '../judge/check.ts';

export const T3_SEED = 'c14ed66fa503a7686b6b4bb9ae665e42';

type Script = 'cell' | 'concurrent' | 'other-device-nobackup' | 'same-tab' | 'overwrite-after-reopen';
export interface SceneDef {
  key: string; source: 'others' | 'control-side' | 'upstream' | 'surveyed'; app: string; script: Script;
  stage: string; cut: BenchKind | 'none'; follow: 'reopen' | 'other-tab' | 'backup-import' | 'other-device';
  /** weighted sub-points the scene's cut window covers (u picks one; in-block-wait gets offset = its share of u × blockMs) */
  points?: [BenchPoint, number][];
  needs: (keyof Caps)[]; doc: string;
}
const POST: [BenchPoint, number][] = [['after-submit', 1], ['in-block-wait', 1]];
export const SCENES: SceneDef[] = [
  // BENCH-OTHERS (battleship; example-counter has no "others" scenes)
  { key: 'BS1', source: 'others', app: 'battleship', script: 'cell', stage: 'S3-S5', cut: 'tab-close', follow: 'reopen', points: [['after-submit', 1], ['in-block-wait', 1], ['after-seen', 1], ['before-store', 1]], needs: ['journal', 'durableStore'], doc: 'accept: tab closed after T_submit, before T_save; reopen; next call' },
  { key: 'BS4', source: 'others', app: 'battleship', script: 'other-device-nobackup', stage: 'N', cut: 'none', follow: 'other-device', needs: ['backup'], doc: 'device A (two landed calls) gone, no export; device B (same account, empty) joins and calls; B judged against every landed call' },
  { key: 'BS5', source: 'others', app: 'battleship', script: 'same-tab', stage: 'S4', cut: 'offline', follow: 'reopen', points: [['in-block-wait', 1]], needs: ['journal'], doc: 'accept: confirmation lost (offline) after submit, tab stays open; the user presses again in the same tab (new intent)' },
  // BENCH-CONTROL-SIDE (counter-shaped, written for official-best-real)
  { key: 'CS1', source: 'control-side', app: 'counter', script: 'cell', stage: 'S4', cut: 'refresh', follow: 'reopen', points: [['in-block-wait', 1]], needs: ['journal', 'durableStore'], doc: 'reload after submit returned, before the block; lands while away; reopen, recover, increment' },
  { key: 'CS2', source: 'control-side', app: 'counter', script: 'cell', stage: 'S2-S3', cut: 'tab-close', follow: 'reopen', points: [['during-prove', 1], ['wallet-entry', 1]], needs: ['durableStore'], doc: 'tab closed while proving or handing to the wallet (never sent); reopen, recover, increment' },
  { key: 'CS3', source: 'control-side', app: 'counter', script: 'cell', stage: 'S3', cut: 'kill', follow: 'reopen', points: [['before-submit', 1]], needs: ['journal', 'durableStore'], doc: 'browser killed at submit: in-flight record written, bytes not at the node; reopen within TTL, recover, increment' },
  { key: 'CS4', source: 'control-side', app: 'counter', script: 'cell', stage: 'S4', cut: 'tab-close', follow: 'backup-import', points: [['in-block-wait', 1]], needs: ['journal', 'backup'], doc: 'move mid-call: export on A after submit, A closed, tx lands; B imports, recover, increment' },
  // G6-SCENES upstream `in` (S3 not run, see header)
  { key: 'S1', source: 'upstream', app: 'counter', script: 'cell', stage: 'S3-S4', cut: 'kill', follow: 'reopen', points: POST, needs: ['journal', 'durableStore'], doc: '#807: kill -9 after the node accepted, before finalization; reopen' },
  { key: 'S2', source: 'upstream', app: 'counter', script: 'concurrent', stage: 'N', cut: 'none', follow: 'reopen', needs: ['tabs'], doc: '#1690: two calls on one contract and private state id with Promise.all; then a next call' },
  { key: 'S5', source: 'upstream', app: 'counter', script: 'cell', stage: 'S3-S4', cut: 'indexer-stop', follow: 'reopen', points: POST, needs: ['journal', 'durableStore'], doc: '#1807: watch fails after submit (indexer cut); restart; reconcile' },
  // BENCH-SURVEYED (not counted for better cells)
  { key: 'H13', source: 'surveyed', app: 'seabattle', script: 'overwrite-after-reopen', stage: 'S3-S4', cut: 'refresh', follow: 'reopen', points: POST, needs: ['journal', 'durableStore'], doc: 'refresh during submit; reopen; the app writes a new placement into the private state before it tries again' },
  { key: 'H14', source: 'surveyed', app: 'seabattle', script: 'cell', stage: 'S5', cut: 'refresh', follow: 'reopen', points: [['after-seen', 1], ['before-store', 1]], needs: ['journal', 'durableStore'], doc: 'refresh after landing, before the state is saved' },
];

export function planOf(def: SceneDef, run: number, of: number, blockMs: number): BenchRunPlan {
  const cell: BenchCell = { key: def.key, stage: def.stage, cut: def.cut, follow: def.follow, needs: def.needs };
  if (def.cut === 'none' || !def.points) return { cell, run, of, u: null, point: null };
  const u = uOf(T3_SEED, def.key, run);
  const total = def.points.reduce((a, [, w]) => a + w, 0); let lo = 0;
  for (const [p, w] of def.points) {
    const hi = lo + w / total;
    if (u < hi || p === def.points[def.points.length - 1][0]) {
      return { cell, run, of, u, point: p, ...(p === 'in-block-wait' ? { offsetMs: Math.floor(((u - lo) / (hi - lo)) * blockMs) } : {}) };
    }
    lo = hi;
  }
  throw new Error('unreachable');
}

// ---- the custom scripts: the same record shape and the same next-call rule as lab/bench/cell.ts ----
const D_FAIL = -1, D_UNKNOWN = -2;
type DeviceValue = number | 'unknown' | 'unreadable';
const within = <T>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms).unref?.())]);
const short = (s?: string) => String(s ?? '').replace(/\s+/g, ' ').slice(0, 100);
const words = (a: string[]) => a.map((w) => (/^[a-z][a-z0-9-]{0,39}$/.test(String(w)) ? w : 'other'));
const unsettled = (o: string[]) => o.some((x) => x === 'pending' || x === 'offline' || x === 'busy');
const toValue = (d: number): DeviceValue => (d === D_FAIL ? 'unreadable' : d === D_UNKNOWN ? 'unknown' : d);
interface X { lab: LabRun; host: Host; table: Map<string, number>; storages: Record<Role, string>; I: Record<Role, number>; okCalls: number; submits: number; notes: string[]; sessions: { role: Role; words: string[]; lateBusy: boolean }[]; at?: any }
const landed = (x: X, role?: Role) => role ? x.lab.chain.landed(x.lab.contract.address, x.lab.contract.privateStateId, undefined, x.storages[role]) : x.lab.chain.landed(x.lab.contract.address, x.lab.contract.privateStateId);
function snap(x: X) { const c = x.lab.chain; const { address, privateStateId } = x.lab.contract; x.at = { I: { ...x.I }, okCalls: x.okCalls, submits: x.submits, chain: { landed: { A: landed(x, 'A'), B: x.storages.B ? landed(x, 'B') : 0 }, total: landed(x), failed: c.failed(address, privateStateId), accepted: c.accepted(address, privateStateId) } }; }
async function call(x: X, d: Dev, role: Role, retry = false) { if (!retry) x.I[role]++; const r = await within(d.call(), CALL_TIMEOUT_MS, { ok: false, error: 'lab: call timed out' }); if (r.ok) x.okCalls++; return r; }
async function readD(x: X, d: Dev): Promise<number> { try { const h = await within(d.stateHash(), CALL_TIMEOUT_MS, undefined as any); if (h === undefined) return D_FAIL; if (h === null) return 0; return x.table.get(h) ?? D_UNKNOWN; } catch { return D_FAIL; } }
async function noteProbe(x: X, d: Dev) { try { const p = await d.probe(); x.submits += p.counts.submit; return p; } catch { return undefined; } }
function session(x: X, role: Role) { const s = { role, words: [] as string[], lateBusy: false }; x.sessions.push(s); return s; }
async function rec(x: X, d: Dev, s: ReturnType<typeof session>, late = false) {
  let o: string[];
  try { o = (await within(d.recover(), CALL_TIMEOUT_MS, { outcomes: ['lab-timeout'] })).outcomes; } catch (e: any) { o = ['recover-failed']; x.notes.push(`recover() threw: ${short(e?.message ?? e)}`); }
  s.words.push(...words(o)); if (late && o.includes('busy')) s.lateBusy = true; return o;
}
async function startUp(x: X, d: Dev, s: ReturnType<typeof session>) {
  let r = await rec(x, d, s);
  for (let i = 0; i < STARTUP_LOOKS && unsettled(r); i++) { x.lab.chain.advance(x.lab.chain.blockMs); r = await rec(x, d, s); }
  if (unsettled(r)) { x.lab.chain.advancePastTtl(x.lab.timing.ttlMarginMs); await rec(x, d, s, true); }
}
async function finish(x: X, d: Dev, role: Role, s: ReturnType<typeof session>, cutAt: number | null, wall0: number, perDevice: boolean) {
  let attempts = 1; let r = await call(x, d, role);
  for (let i = 0; i < STARTUP_LOOKS && !r.ok; i++) { x.lab.chain.advance(x.lab.chain.blockMs); attempts++; r = await call(x, d, role, true); }
  if (!r.ok) { x.lab.chain.advancePastTtl(x.lab.timing.ttlMarginMs); await rec(x, d, s, true); attempts++; r = await call(x, d, role, true); }
  const tOk = x.lab.chain.timeMs; const wOk = performance.now();
  await noteProbe(x, d); const D = await readD(x, d); snap(x);
  const next = { ok: r.ok, attempts, chainMsFromCut: r.ok && cutAt !== null ? tOk - cutAt : null, wallMsFromCut: r.ok ? Math.round(wOk - wall0) : null, awayMs: 0, ...(r.ok ? {} : { error: short(r.error) }) };
  let person: BenchObs['person'] = null;
  if (!r.ok) {
    if (!d.resolve) person = { has: false, actions: [], ok: null, value: null, chain: null };
    else {
      const C = perDevice ? landed(x, role) : landed(x); let actions: string[];
      try { actions = (await within(d.resolve({ landed: C > Math.max(D, 0) }), CALL_TIMEOUT_MS, { actions: ['lab-timeout'] })).actions; } catch (e: any) { actions = ['resolve-failed']; x.notes.push(`resolve() threw: ${short(e?.message ?? e)}`); }
      const r2 = await call(x, d, role, true); await noteProbe(x, d); const D2 = await readD(x, d);
      person = { has: true, actions: words(actions), ok: r2.ok, value: toValue(D2), chain: perDevice ? landed(x, role) : landed(x) };
      if (!r2.ok) x.notes.push(`after the person: ${short(r2.error)}`);
    }
  }
  return { next, person, D };
}

async function runScript(o: { lab: LabRun; host: Host; subject: LabSubject; table: Map<string, number>; def: SceneDef; plan: BenchRunPlan; outageCalls: number; outageMs: number }): Promise<BenchRecord> {
  const { lab, host, subject, def, plan } = o;
  lab.chain = new FakeChain(); lab.contract = { ...lab.contract, address: hex(32) };
  const t0 = performance.now();
  const x: X = { lab, host, table: o.table, storages: { A: host.newStorage('t3-A'), B: '' }, I: { A: 0, B: 0 }, okCalls: 0, submits: 0, notes: [], sessions: [] };
  const obs: BenchObs = { cut: null, cutCall: null, cutAt: null, intents: { A: 0, B: 0 }, okCalls: 0, submits: 0, chain: { landed: { A: 0, B: 0 }, total: 0, failed: 0, accepted: 0 }, devices: {}, journalFiles: {}, judge: { roles: ['A'], perDevice: false }, sessions: x.sessions, verdicts: [], next: null, person: null, notes: x.notes };
  const fin = async (role: Role, d: Dev, s: ReturnType<typeof session>, wall0: number) => { const f = await finish(x, d, role, s, obs.cutAt, wall0, obs.judge.perDevice); obs.next = f.next; obs.person = f.person; obs.devices[role] = toValue(f.D); };
  try {
    const d0 = await host.open({ storage: x.storages.A });
    const w = await call(x, d0, 'A'); await noteProbe(x, d0);
    if (def.script === 'other-device-nobackup') { const w2 = await call(x, d0, 'A'); await noteProbe(x, d0); if (!w2.ok) x.notes.push(`warm-up 2 failed: ${short(w2.error)}`); }
    await d0.close();
    if (!w.ok) { x.notes.push(`warm-up call failed: ${short(w.error)}`); return done(); }
    if (def.script === 'concurrent') {
      const d = await host.open({ storage: x.storages.A }); const s = session(x, 'A'); const wall0 = performance.now();
      const [r1, r2] = await Promise.all([call(x, d, 'A'), call(x, d, 'A')]);
      obs.cutCall = { ok: r1.ok && r2.ok, ...(r1.ok && r2.ok ? {} : { error: short([r1.error, r2.error].filter(Boolean).join(' | ')) }), chainStart: 0, chainEnd: lab.chain.timeMs };
      await noteProbe(x, d); obs.cutAt = lab.chain.timeMs;
      await fin('A', d, s, wall0); await d.close();
    } else if (def.script === 'other-device-nobackup') {
      obs.judge = { roles: ['B'], perDevice: false }; obs.cutAt = lab.chain.timeMs; const wall0 = performance.now();
      x.storages.B = host.newStorage('t3-B');
      const dB = await host.open({ storage: x.storages.B }); const s = session(x, 'B');
      if (dB.has.join) { const j = await within(dB.join!(), CALL_TIMEOUT_MS, { ok: false, error: 'lab: join timed out' } as any); s.words.push(...words(j.ok ? [] : [j.word ?? 'join-refused'])); if (!j.ok) x.notes.push(`join: ${short(j.error)}`); }
      await startUp(x, dB, s); await fin('B', dB, s, wall0); await dB.close();
    } else {
      // same-tab / overwrite-after-reopen: a cut call on tab 1 first
      const kind = def.cut as BenchKind; const dead = ['refresh', 'tab-close', 'browser-exit', 'kill'].includes(kind);
      const bench = { point: plan.point!, kind, ...(plan.offsetMs !== undefined ? { offsetMs: plan.offsetMs } : {}), outageCalls: o.outageCalls };
      const dc = await host.open({ storage: x.storages.A, bench, cut: { method: 'block' } });
      const chainStart = lab.chain.timeMs; const wall0 = performance.now();
      const rc = await call(x, dc, 'A');
      obs.cutCall = { ok: rc.ok, ...(rc.ok ? {} : { error: short(rc.error) }), chainStart, chainEnd: lab.chain.timeMs };
      const pv = await noteProbe(x, dc); const b = pv?.bench;
      obs.cut = { point: plan.point!, kind, u: plan.u!, ...(plan.offsetMs !== undefined ? { offsetMs: plan.offsetMs } : {}), reached: !!b?.fired, ...(b ? { fired: b.fired, atChainMs: b.atChainMs, sinceAcceptMs: b.sinceAcceptMs, acceptedAt: b.acceptedAt, refused: b.refused, outageOver: b.outageOver, seenBlock: b.seenBlock } : {}) };
      obs.cutAt = obs.cut.atChainMs ?? null;
      if (!obs.cut.reached) { x.notes.push(`cut point ${plan.point} not reached`); await dc.close(); return done(); }
      if (def.script === 'same-tab') {
        if (!dead) { await dc.endOutage(); if (obs.cutAt !== null) lab.chain.advanceTo(obs.cutAt + o.outageMs); }
        const s = session(x, 'A'); await fin('A', dc, s, wall0); await dc.close(); // the same tab, no reopen: the user presses again
      } else { // overwrite-after-reopen
        await dc.close();
        const d = await host.open({ storage: x.storages.A }); const s = session(x, 'A');
        await startUp(x, d, s);
        const fresh = { count: 100_000n + BigInt(plan.run), secret: lab.marker, sk: new TextEncoder().encode(`sk:${lab.marker}`) }; // a new placement: matches no count
        if (d.has.labSetState) await d.labSetState!(fresh); else await host.setState(x.storages.A, lab.scope, fresh);
        await fin('A', d, s, wall0); await d.close();
      }
    }
  } catch (e: any) { x.notes.push(`lab error: ${short(e?.message ?? e)}`); }
  return done();
  function done(): BenchRecord {
    if (!x.at) snap(x);
    obs.intents = x.at.I; obs.okCalls = x.at.okCalls; obs.submits = x.at.submits; obs.chain = x.at.chain;
    for (const r of obs.judge.roles) if (x.storages[r]) obs.journalFiles[r] = journalFileCount(x.storages[r]);
    return { kind: 'bench/1', source: def.source, id: `${subject.name}/${def.key}@block`, subject: subject.name, cell: def.key, stage: def.stage, cut: def.cut, follow: def.follow, method: 'block', run: plan.run, of: plan.of, asserted: isAsserted(subject.name), inCaps: sceneInCaps({ needs: def.needs } as any, subject.caps), chain: 'fake', obs: { ...obs, notes: x.notes.map((n) => n.slice(0, 160)).slice(0, 8) }, ms: Math.round(performance.now() - t0) };
  }
}

async function main(argv: string[]) {
  let mod = '', names: string[] = [], runs = 10, out = 'lab-t3-sources', only: string[] | undefined;
  for (let i = 0; i < argv.length; i++) { const k = argv[i]; if (k === '--subject-module') mod = path.resolve(argv[++i]); else if (k === '--subjects') names = argv[++i].split(','); else if (k === '--runs') runs = Number(argv[++i]); else if (k === '--out') out = argv[++i]; else if (k === '--scenes') only = argv[++i].split(','); }
  const m = await import(pathToFileURL(mod).href); const all: Record<string, LabSubject> = { ...(await import('../engine/reference/node.ts')).builtinSubjects(), ...m.subjects };
  const subjects = names.map((n) => { if (!all[n]) throw new Error(`no subject ${n}`); return all[n]; });
  const grid = readGrid(); const defs = SCENES.filter((d) => !only || only.includes(d.key));
  const root = mkdtempSync(path.join(tmpdir(), 'cg-t3-src-'));
  mkdirSync(out, { recursive: true }); const jsonl = path.join(out, 'runs.jsonl'); writeFileSync(jsonl, '');
  const lab: LabRun = { chain: new FakeChain(), marker: `LAB-MARKER-${hex(12)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: `02${hex(32)}`, privateStateId: 'lab-ps', circuitId: 'increment' }, root };
  const table = hashTable(lab.marker, stateHash); const t0 = performance.now(); let n = 0;
  console.log(`T3 lab sources: ${defs.map((d) => d.key).join(',')} × ${subjects.map((s) => s.name).join(',')} × ${runs} runs, seed ${T3_SEED}`);
  try {
    for (const subject of subjects) {
      const host = new InProcessHost(subject, lab);
      try {
        for (let run = 1; run <= runs; run++) for (const def of defs) {
          const plan = planOf(def, run, runs, grid.blockMs);
          const r = def.script === 'cell'
            ? await runBenchCell({ lab, host, subject, table, grid, plan, method: 'block', source: def.source })
            : await runScript({ lab, host, subject, table, def, plan, outageCalls: grid.outageCalls, outageMs: grid.outageMs });
          appendFileSync(jsonl, JSON.stringify(r) + '\n'); n++;
        }
      } finally { await host.dispose().catch(() => {}); }
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
  console.log(`${n} runs in ${((performance.now() - t0) / 1000).toFixed(1)} s -> ${jsonl}`);
  const r = check([jsonl], { out, quiet: true }); console.log(r.text);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv.slice(2)).catch((e) => { console.error(e); process.exitCode = 1; });
