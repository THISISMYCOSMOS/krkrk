// "Can one request become two transactions?" asked of what test/invariants.prop.ts does not have: two tabs that press at the same time, a wallet
// that asks in windows (one line for all tabs with a short hold, I171), a "no" in the window and a "no" at the submit step, cancel (I54)
// anywhere before the hand-over, a tab that is closed at any moment, bytes that go again on a press (I170, I174), and another device that
// has the journal's calls from a backup (I151, I152). Calls and batches of one private state, and calls without one. The world keeps its
// own record of what the wallet took, by what the request IS. At every hand-over of a NEW transaction no earlier one of the same request that the
// wallet took at some hand-over may still land, and none may have landed without anyone being told.
// Some requests have a new argument at every press and a requestId (I230); some set an input in the private state with patchState (I231), and a
// press that is told "done" was done with its own input.
// And the same question for the steps of steps() (I187-I191), through the start path: test/steps.search.ts.
//   node test/twice.prop.ts          RUNS=2000 SEED=1 node test/twice.prop.ts
//   PART=steps RUNS=300 (or PART=calls)          FEATURES=salt,refusals: only those of them (acks, lists, refusals, dies, salt)
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore, wasRefused } from '../src/guard.ts';
import { batchArgs, batchName } from '../src/batch.ts';
import type { JournalEntry, JournalStore } from '../src/core/types.ts';
import { eraOf } from '../src/core/decide.ts';
import { stateHash } from '../src/core/hash.ts';
import { walletLine } from '../start/wallet.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { pageLiveness } from './deploy.fixture.ts';
import { FEATURES, history, seen as reached } from './steps.search.ts';
import { onlyBalances } from '../src/providers.ts';

const RUNS = Number(process.env.RUNS ?? 150), SEED = Number(process.env.SEED ?? ((Date.now() ^ (process.pid << 8)) >>> 0)), HOLD = 12, STEPS = 22;
const TTL = 600_000, MARGIN = 120_000, FAST = 1_000, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const no = () => Object.assign(new Error('user rejected the transaction'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' });
const PAIR = [{ circuitId: 'vote', args: [1] }, { circuitId: 'reveal', args: [2] }];
const REQUESTS = [{ psid: 'p', circuitId: 'vote', args: ['yes'] }, { psid: 'p', circuitId: 'vote', args: ['no'] }, { psid: 'p', circuitId: batchName(PAIR), args: batchArgs(PAIR) }, { psid: '', circuitId: 'vote', args: ['yes'] },
  // I230: a name of the app's, and a new argument at every press
  { psid: 'p', circuitId: 'vote', args: ['a nonce'], requestId: 'deposit' }, { psid: '', circuitId: 'vote', args: ['a nonce'], requestId: 'deposit' }] as { psid: string; circuitId: string; args: unknown[]; requestId?: string }[];
type Mode = 'ok' | 'takes' | 'locked' | 'relays' | 'gone' | 'silent' | 'node'; const MODES: Mode[] = ['ok', 'takes', 'takes', 'locked', 'locked', 'relays', 'gone', 'silent', 'node'];
interface Tx { id: string; req: number; input?: number; ttl: number; took: boolean; told: boolean; landed: boolean }
const seen = new Map<string, number>(), count = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);

/** How a third of the histories begin: the wallet took request 0, refused its bytes later, and request 1 went past it (I174). Random from there. */
const PAST: (string | number)[][] = [['press', 0, 'takes', 0], ['window', 0, 'takes'], ['time', 0, 40_000], ['look', 0, 'locked'], ['time', 0, 40_000], ['press', 0, 'takes', 1], ['window', 0, 'takes']];

async function run(seed: number, script: (string | number)[][] = []) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; }; const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const txs = new Map<string, Tx>(), pool = new Set<string>(), log: string[] = [], bad: string[] = []; let skew = 0, mode: Mode = 'ok', builds = 0; const now = () => Date.now() + skew;
  const land = (id: string) => { const t = txs.get(id)!; pool.delete(id); if (t.ttl > now()) t.landed = true; };
  const device = (state: any) => ({ j: new MemoryJournalStore() as MemoryJournalStore, locks: isolatedLocks(), state }); let d = device({ total: 0n });
  interface Tab { dead: boolean; g: ReturnType<typeof createGuardCore>; windows: { ok: () => void; no: (e: unknown) => void }[]; late: { ok: () => void; no: (e: unknown) => void; t: Tx; over: () => boolean }[]; flying: Set<Promise<unknown>> }
  const open = (): Tab => {
    const me = d, tab: Tab = { dead: false, g: undefined as any, windows: [], late: [], flying: new Set() };
    const journal = new Proxy(me.j, { get: (o: any, k) => (typeof o[k] !== 'function' ? o[k] : async (...a: unknown[]) => { if (tab.dead) throw new Error('this page is closed'); return o[k](...a); }) }) as JournalStore, turn = walletLine(me.locks, { holdMs: HOLD, waitMs: 2_000, tellMs: 1 });
    tab.g = createGuardCore({
      privateStateProvider: { get: async () => me.state, set: async (_k: string, x: any) => { if (tab.dead) throw new Error('this page is closed'); me.state = x; } },
      walletProvider: { balanceTx: onlyBalances((tx: any) => new Promise((ok, fail) => { if (tab.dead) return fail(new Error('this page is closed')); count('window'); tab.windows.push({ ok: () => ok(tx), no: fail }); })) },
      midnightProvider: { submitTx: async (f: any) => {
        if (tab.dead) throw new Error('this page is closed');
        const old = txs.get(f.id), t: Tx = old ?? { id: f.id, req: f.req, ...(f.input === undefined ? {} : { input: f.input }), ttl: f.ttl, took: false, told: false, landed: false };
        if (!old) { for (const x of txs.values()) if (x.req === t.req && x.took && !x.told && (x.landed || (pool.has(x.id) && x.ttl > now()))) bad.push(`${t.id} (request ${t.req}) went, and the wallet had taken ${x.id}, which ${x.landed ? 'landed and nobody was told' : 'can still land'}`); txs.set(t.id, t); count('new'); } else count('the same bytes');
        const m = mode; log.push(`[${t.id} ${old ? 'again' : 'goes'}: ${m}]`); if (['ok', 'takes', 'relays', 'silent'].includes(m) && !t.landed && t.ttl > now()) pool.add(t.id);
        if (m === 'locked' || m === 'relays') throw no(); if (m === 'node' && !pool.has(t.id) && !t.landed) throw new Error('1010: Invalid Transaction: Custom error: 170');
        if (m === 'silent') { const at = performance.now(); return new Promise((ok, fail) => tab.late.push({ ok: () => { t.took = true; ok(t.id); }, no: fail, t, over: () => !!old || performance.now() - at > 9 })); }
        t.took = true; if (m === 'gone') throw new Error('Remote API shut down'); if (m === 'ok') land(t.id); return t.id;
      } },
    } as any, {
      journal, liveness: pageLiveness(me.locks), waitMs: 6, pollMs: 1, ttlMarginMs: MARGIN, holdUntold: true, walletTurn: turn,
      clock: { mono: () => performance.now() + skew, wall: now, sleep: async (ms: number) => { if (ms * FAST < 40_000) skew += ms * FAST / 50; await sleep(0); } },
      chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => txs.get(i)?.landed); return { time: new Date(now()), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 7 } : null }; } } as any,
      sdk: {
        createUnprovenCallTx: async (_p: any, o: any) => ({ public: {}, private: { result: 1, nextPrivateState: 'privateStateId' in o ? { ...me.state, total: me.state.total + 1n } : undefined, unprovenTx: { id: `ab${(++builds).toString(16).padStart(4, '0')}`, ttl: now() + TTL, req: o.req, ...('privateStateId' in o && me.state.input !== undefined ? { input: me.state.input } : {}) } } }),
        submitTxAsync: async (p: any, x: any) => p.midnightProvider.submitTx(await p.walletProvider.balanceTx(x.unprovenTx)), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
        txBytes: (f: any) => new TextEncoder().encode(JSON.stringify(f)), fromBytes: async (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
      } as any,
    } as any); return tab;
  };
  const tabs: Tab[] = [open(), open()];
  const told = (x: any) => { for (const id of x?.entry?.txIds ?? []) { const t = txs.get(id); if (t) t.told = true; } };
  const press = (tab: Tab, req: number) => {
    const { psid, circuitId, args, requestId } = REQUESTS[req], input = psid && rnd() < 0.4 ? pick([1, 2]) : undefined; let ran = 0; if (requestId) count('named'); if (input) count('with an input');
    const p = (tab.g.callTx({ contractAddress: 'c', ...(psid ? { privateStateId: psid } : {}), circuitId, args: requestId ? [rnd()] : args, ...(requestId ? { requestId } : {}), ...(input ? { patchState: (s: any) => { ran++; return { ...s, input }; } } : {}), req } as any) as Promise<any>).then((v) => { const t = txs.get(v.txId); if (t) t.told = true;
      if (input && !requestId && t && t.input !== input) bad.push(`request ${req} was pressed with input ${input}, and "done" is ${t.id}, made with ${t.input}`); if (input && !ran) count('done with the input of the first press'); if (v.earlier?.outcome === 'stored') told(v.earlier); log.push(`<${req} ok ${v.txId}>`); count('ok'); },
      (e) => { if (e?.settled?.outcome === 'stored') told(e.settled); if (e?.earlier?.outcome === 'stored') told(e.earlier); log.push(`<${req} ${e?.name} ${e?.settled?.reason ?? e?.reason ?? ''}>`); count(wasRefused(e) ? 'refused' : `${e?.name}${e?.settled?.reason ? ` ${e.settled.reason}` : ''}`); }).finally(() => tab.flying.delete(p)); tab.flying.add(p);
  };
  const close = async (i: number) => { const t = tabs[i]; t.dead = true; for (const w of t.windows.splice(0)) w.no(new Error('this page is closed')); for (const w of t.late.splice(0)) { w.t.took = true; w.no(new Error('this page is closed')); } await Promise.all([...t.flying]); };
  const quiet = async (ms = 0) => { await sleep(ms); if (bad.length) throw new Error(`seed ${seed}: ${bad[0]}\n  ${log.join(' ')}`); };
  for (let k = 0; k < script.length + STEPS; k++) {
    const [op, a, b] = script[k] ?? [pick(['press', 'press', 'press', 'press', 'window', 'window', 'window', 'window', 'look', 'look', 'late', 'cancel', 'close', 'land', 'time', 'time', 'move', 'rest'])], i = typeof a === 'number' ? a : rnd() < 0.7 ? 0 : 1, tab = tabs[i];
    if (op === 'press') { mode = (b as Mode) ?? pick(MODES); const r = script[k] ? Number(script[k][3]) : pick([0, 0, 0, 1, 2, 2, 3, 3, 4, 4, 5, 5]); log.push(`press ${r} tab ${i} (${mode})`); press(tab, r); if (script[k]) await quiet(9); else if (rnd() < 0.7) await quiet(2); }
    else if (op === 'window') { const w = tab.windows.shift(); if (w) { mode = (b as Mode) ?? pick(MODES); const yes = script[k] ? true : rnd() < 0.8; log.push(`window ${yes ? `yes (${mode})` : 'no'}`); count(yes ? 'approved' : 'no in the window'); if (yes) w.ok(); else w.no(no()); } await quiet(script[k] ? 9 : pick([0, 3, 9])); }
    else if (op === 'look') { mode = (b as Mode) ?? pick(['ok', 'takes', 'locked', 'locked', 'locked', 'silent', 'gone']); log.push(`look (${mode})`); await tab.g.reconcile().catch(() => {}); }
    else if (op === 'late') { const w = tab.late.shift(); if (w) { const yes = rnd() < 0.3; if (!yes && w.over()) w.t.took = true; log.push(`late ${yes ? 'yes' : 'no'} ${w.t.id}`); count('late answer'); if (yes) w.ok(); else w.no(no()); await quiet(2); } }
    else if (op === 'cancel') { const e = pick((await tab.g.pending()).entries.filter((x) => x.phase === 'reserved' || x.phase === 'built')); if (e) { const r = await tab.g.cancel(e.key, { id: e.id }).catch(() => null); log.push(`cancel: ${r?.cancelled}`); if (r?.cancelled) count('cancelled'); } }
    else if (op === 'close') { log.push(`close ${i}`); count('closed'); await close(i); tabs[i] = open(); }
    else if (op === 'land') { for (const id of [...pool]) if (rnd() < 0.6) { land(id); log.push(`lands ${id}`); } }
    else if (op === 'time') { const ms = typeof b === 'number' ? b : pick([5_000, 40_000, 40_000, 90_000, TTL + MARGIN]); skew += ms; log.push(`+${ms / 1000}s`); for (const id of [...pool]) if (txs.get(id)!.ttl <= now()) pool.delete(id); }
    else if (op === 'move') { // the first device is given away; the other one has its open calls, as portable/import.ts brings them
      await close(0); await close(1); const es = (await d.j.list()).entries.filter((e) => e.phase === 'submitting' || e.phase === 'submitted'); if (es.some((e) => e.landed !== undefined) || es.some((e) => e.privateStateId === '')) { tabs[0] = open(); tabs[1] = open(); continue; } // (such a backup is not made, or says so: accept.unit, start.backup)
      log.push('move'); count('moved'); d = device(d.state); tabs[0] = open(); tabs[1] = open();
      for (const e of es.sort((x, y) => Number(!!y.slot) - Number(!!x.slot))) await tabs[0].g.open(carried(e));
    } else await quiet(4);
    await quiet();
  }
  await close(0); await close(1); await quiet(1);
}
/** portable/import.ts, carry(). */
const carried = (e: JournalEntry): any => ({ contractAddress: e.contractAddress, privateStateId: e.privateStateId, circuitId: e.circuitId, txIds: e.txIds!, ttl: e.ttl!, nextPrivateState: e.nextPrivateState, prevHash: e.prevHash ?? stateHash(null), id: e.id, phase: 'submitted', era: eraOf(e), ...(e.result !== undefined ? { result: e.result } : {}), createdAt: e.createdAt, ...(e.req ? { req: e.req } : {}),
  ...(e.refused !== undefined ? { refused: e.refused, ...(e.refusedBy ? { refusedBy: e.refusedBy } : e.noResend !== undefined ? { taken: true } : {}) } : { tx: e.tx || e.carriedTx }), ...(e.slot !== undefined ? { aside: e.passedBy ? { passedBy: e.passedBy } : {} } : {}), ...(e.passedRefused?.length ? { passedRefused: e.passedRefused } : {}) });

const PART = process.env.PART; const t0 = performance.now(); process.on('unhandledRejection', (e) => { console.error(e); process.exit(1); });
for (let i = 0; i < RUNS && PART !== 'steps'; i++) await run((SEED + i * 7919) >>> 0, i % 3 ? [] : PAST);
for (const k of ['window', 'no in the window', 'the same bytes', 'cancelled', 'closed', 'moved', 'late answer', 'named', 'with an input', 'PendingCallError refused-until-ttl']) assert.ok(PART === 'steps' || RUNS < 150 || seen.has(k), `the runs never reach: ${k}`);
if (PART !== 'steps') console.log(`ok ${RUNS} histories of two tabs, wallet windows, cancel, closed pages and another device (seed ${SEED}, ${((performance.now() - t0) / 1000).toFixed(1)} s): no request became two transactions that the wallet took\n   ${[...seen].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
if (PART !== 'calls') {
  const N = PART === 'steps' ? RUNS : Math.ceil(RUNS / 4), on = new Set((process.env.FEATURES ?? FEATURES.join()).split(',')), t = performance.now();
  for (let i = 0; i < N; i++) await history((SEED + i * 7919) >>> 0, on);
  for (const k of ['a steps row closed', 'another list', 'StepsChangedError', 'died in a press', 'wallet-refused', 'goes: relayed', 'ok']) assert.ok(N < 150 || on.size < FEATURES.length || reached.has(k), `the runs never reach: ${k}`);
  console.log(`ok ${N} histories of steps() in two tabs, with other lists, other arguments, rows closed late and dead pages (seed ${SEED}, ${((performance.now() - t) / 1000).toFixed(1)} s): every step landed once, in order, and "done" was true\n   ${[...reached].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', ')}`);
}
process.exit(0);
