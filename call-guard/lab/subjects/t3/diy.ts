// T3 arms B5 "diy1" .. "diy5": the five T2 direct implementations (docs/gate3/t2-diy/diyN), their src imported UNCHANGED.
// This file is only the adapter (LabSubject), wired as each README / example-counter integration wires it. It says nothing
// about how they work; the seal is docs/gate3/SEALS.md.
//
// The same rules for all five (and, where it applies, the same glue as B4 in ./obr.ts):
//   - the app's privateStateProvider = the official Level provider (account = ctx.scope) on the device's storage, its
//     contract views through the lab's injection points (E5); config.ttlSeconds = the wallet's TTL;
//   - every call through the implementation's own call; its recover at start-up; its own export / import for the backup;
//   - the app's first join: a device with no private state when it makes its first call gets the app's first state (the
//     official example's `existing ?? fresh`). In the lab the adapter does it (count 0 = "no state" for the lab's value
//     table); on devnet the harness does it for every arm but CG (lab/t3/devnet-cell.ts join);
//   - options = what the author's integration passes, else the README's; nothing tuned. One exception, one rule for all: an
//     extra wait after the TTL that is LONGER than the harness's margin is set to the margin (GRACE below), or the
//     bench's "past TTL + margin + 30 s" would call an implementation stuck only because of an option value;
//   - lock: one per device storage (same storage = one browser profile's Web Locks), where there is an option for it;
//   - a recover() that throws is 'offline' (the app looks again every block), as for B4; a refusal that names a changed
//     store is 'conflict' (a person is needed).
// Lab-only glue (none of it changes a decision of an implementation):
//   - the lab's fake SDK in place of midnight-js-contracts' build / submit; a finalized fake tx gets serialize() (the
//     ledger's header + JSON), and submitTx takes such bytes back (LedgerTransaction.fromBytes keeps the header);
//   - now() = the latest chain time this device has seen; watchForTxData honours maxWaitMs in chain time (as B4);
//   - an implementation's own pause (setTimeout of 100 ms or more inside its code) passes as chain time, one indexer ask
//     per second, instead of wall time: the lab's clock moves with asks, so a pause would otherwise cost no chain time
//     and minutes of real time. The harness's own timers are not touched (AsyncLocalStorage);
//   - an unbounded wait for an earlier call is bounded to 15 s of chain time per look (the lab moves its clock by asks for
//     300 asks in a row only, then by the wall): the bench looks again itself (BENCH.md 4.5 / 4.6).
import { AsyncLocalStorage } from 'node:async_hooks';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { TxFailedError } from '@midnightntwrk/midnight-js-contracts';
import { LEDGER_TRANSACTION_TAGS } from '@midnightntwrk/midnight-js-protocol/version';
import { durablePrivateState as diy1Lib } from '../../../docs/gate3/t2-diy/diy1/src/index.ts';
import { durablePrivateState as diy2Lib } from '../../../docs/gate3/t2-diy/diy2/src/index.ts';
import { durablePrivateState as diy3Lib } from '../../../docs/gate3/t2-diy/diy3/src/index.ts';
import { PrivateStateGuard as Diy4Lib } from '../../../docs/gate3/t2-diy/diy4/src/index.ts';
import { createDurableCalls as diy5Lib } from '../../../docs/gate3/t2-diy/diy5/src/index.ts';
import type { LabContext, LabSubject, SubjectDevice } from '../../engine/contract.ts';
import { kvLevelFactory, levelName, LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD } from '../level-kv.ts';

export const DIYS = ['diy1', 'diy2', 'diy3', 'diy4', 'diy5'] as const;
export type DiyName = (typeof DIYS)[number];
/** Each one's own extra wait after the TTL, in ms (integration value, else its default); used up to the harness margin. */
export const GRACE: Record<DiyName, number> = { diy1: 120_000, diy2: 60_000, diy3: 60_000, diy4: 300_000, diy5: 300_000 };

/** devnet: the real pieces. compile(wrap?) compiles the counter with its witnesses, wrapped if asked. */
export interface DiyDevnet { mjc: any; compile(wrapWitnesses?: (w: any) => any): unknown; ttlSeconds: number; idsOfBytes(b: Uint8Array): string[]; idsOfTx(tx: any): string[] }
export interface DiyEnv { stateHash(s: unknown): string; devnet?: DiyDevnet }

type Lock = <T>(name: string, fn: () => Promise<T>) => Promise<T>;
const LOCKS = new Map<string, Lock>();
function lockOf(id: string): Lock {
  let l = LOCKS.get(id); if (l) return l;
  const tails = new Map<string, Promise<unknown>>();
  l = <T>(name: string, fn: () => Promise<T>) => { const run = (tails.get(name) ?? Promise.resolve()).then(fn, fn); tails.set(name, run.catch(() => undefined)); return run; };
  LOCKS.set(id, l); return l;
}

// ---- lab: an implementation's pause passes as chain time ----
const pauses = new AsyncLocalStorage<(ms: number) => Promise<void>>();
let patched = false;
function patchTimers() {
  if (patched) return; patched = true;
  const real = globalThis.setTimeout;
  const mine: any = (fn: (...a: any[]) => void, ms?: number, ...a: any[]) => {
    const pass = pauses.getStore();
    if (!pass || !(Number(ms) >= 100)) return (real as any)(fn, ms, ...a);
    let off = false; void pass(Number(ms)).then(() => { if (!off) fn(...a); });
    return { unref() { return this; }, ref() { return this; }, hasRef: () => true, refresh() { return this; }, close() { off = true; }, [Symbol.toPrimitive]: () => 0, [Symbol.dispose]() { off = true; } };
  };
  globalThis.setTimeout = Object.assign(mine, real) as any;
}

const te = new TextEncoder(), td = new TextDecoder();
const HEAD = `${(LEDGER_TRANSACTION_TAGS as any).v9.Finalized}:`;
const labBytes = (tx: any) => te.encode(HEAD + JSON.stringify(tx));
const fromLabBytes = (b: Uint8Array) => JSON.parse(td.decode(b).slice(HEAD.length));

interface Kit {
  ctx: LabContext; providers: any; compiled: unknown; deps: any; ids: (tx: any) => string[]; idsOfBytes: (b: Uint8Array) => string[];
  grace: number; lock: Lock; now?: () => number; lab: boolean; env: DiyEnv; address: string; psid: string;
}
/** What an adapter gives back; the shared shell below turns it into the lab's device. */
interface Impl {
  call(circuit: string, args: unknown[]): Promise<unknown>;
  recover(): Promise<string[]>;
  exportBackup(): Promise<unknown>;
  importBackup(b: any): Promise<string[]>;
}
const NONE = new Set(['clean', 'none']);
const word = (s: string) => (NONE.has(s) ? [] : [s.replace(/^committed$/, 'applied').replace(/^(discarded-unsubmitted)$/, 'unsent')]);

const make: Record<DiyName, (k: Kit) => Impl> = {
  diy1(k) {
    const d = diy1Lib<any>({
      providers: k.providers, compiledContract: k.compiled, contractAddress: k.address, privateStateId: k.psid, graceMs: k.grace, lock: k.lock,
      ...(k.lab ? { now: k.now!, deps: { createUnprovenCallTx: k.deps.createUnprovenCallTx, submitTxAsync: k.deps.submitTxAsync, identifiersOf: k.ids } } : {}),
    });
    return {
      call: (c, a) => d.call(c, ...a), recover: async () => word((await d.recover()).status),
      exportBackup: () => d.exportBackup(LAB_BACKUP_PASSWORD), importBackup: async (b) => word((await d.importBackup(b, LAB_BACKUP_PASSWORD)).status),
    };
  },
  diy2(k) {
    const d = diy2Lib<any>({
      providers: k.providers, compiledContract: k.compiled, contractAddress: k.address, privateStateId: k.psid,
      deps: { createUnprovenCallTx: k.deps.createUnprovenCallTx, submitTx: k.deps.submitTx }, identifiersOf: k.ids,
      graceMs: k.grace, retry: { attempts: 3, delayMs: 2_000 }, lock: k.lock, ...(k.lab ? { now: k.now!, recoverWaitMs: 15_000 } : {}),
    });
    return {
      call: (c, a) => d.call(c, ...a), recover: async () => word((await d.recover(k.lab ? { maxWaitMs: 15_000 } : undefined)).status),
      exportBackup: () => d.exportBackup(LAB_BACKUP_PASSWORD), importBackup: async (b) => word((await d.importBackup(b, LAB_BACKUP_PASSWORD)).status),
    };
  },
  diy3(k) { // no lock option: one queue per (contract, private state id) in this process, which only makes devices wait
    const d = diy3Lib<any>({ providers: k.providers, contracts: { createUnprovenCallTx: k.deps.createUnprovenCallTx, submitTxAsync: k.deps.submitTxAsync, TxFailedError: TxFailedError as any }, txIdsOf: k.ids, graceMs: k.grace, ...(k.lab ? { now: k.now! } : {}) });
    return {
      call: (c, a) => d.call({ compiledContract: k.compiled, contractAddress: k.address, privateStateId: k.psid, circuitId: c, args: a }),
      recover: async () => word((await d.recover(k.address, k.psid, k.lab ? 15_000 : 60_000)).outcome),
      exportBackup: () => d.exportBundle([{ contractAddress: k.address, privateStateIds: [k.psid] }], LAB_BACKUP_PASSWORD),
      importBackup: async (b) => (await d.importBundle(b, LAB_BACKUP_PASSWORD, 'overwrite', k.lab ? 15_000 : 60_000)).flatMap((o) => word(o.outcome)),
    };
  },
  diy4(k) { // no counter integration exists: the README's calls, over the same official submitCallTx a callTx runs
    const g = new Diy4Lib({ privateStateProvider: k.providers.privateStateProvider, publicDataProvider: k.providers.publicDataProvider, contractAddress: k.address, ttlSeconds: k.providers.config.ttlSeconds, graceSeconds: k.grace / 1000, identify: (tx) => k.ids(tx)[0]!, withLock: k.lock, ...(k.lab ? { now: k.now! } : {}) });
    const p = g.providers(k.providers);
    let run: (circuit: string, args: unknown[]) => Promise<unknown>;
    if (k.lab) {
      const w = g.witnesses({ step: (next: unknown) => [next, []] }); // the fake contract's one witness: returns the state the call will store
      run = async (circuitId, args) => {
        const o = { contractAddress: k.address, privateStateId: k.psid, circuitId, args };
        const built = await k.deps.createUnprovenCallTx(p, o); w.step(built.private.nextPrivateState);
        const txId = await k.deps.submitTxAsync(p, { unprovenTx: built.private.unprovenTx, circuitId });
        const r = await k.providers.publicDataProvider.watchForTxData(txId);
        if (r.status !== 'SucceedEntirely') throw new TxFailedError('call', r, { circuitId, contractAddress: k.address, privateState: built.private.nextPrivateState } as any);
        await p.privateStateProvider.forContract(k.address).set(k.psid, built.private.nextPrivateState);
        return r;
      };
    } else {
      const compiledContract = k.env.devnet!.compile((x) => g.witnesses(x));
      run = (circuitId, args) => k.env.devnet!.mjc.submitCallTx(p, { compiledContract, contractAddress: k.address, circuitId, privateStateId: k.psid, ...(args.length ? { args } : {}) });
    }
    return {
      call: (c, a) => g.call(k.psid, c, () => run(c, a)),
      recover: async () => { const r = (await g.recover([k.psid]))[k.psid]!; return r.needsDecision ? ['undecidable'] : word(r.outcome); },
      exportBackup: () => g.exportAll(LAB_BACKUP_PASSWORD), importBackup: async (b) => { await g.importAll(b, [k.psid], { password: LAB_BACKUP_PASSWORD }); return []; },
    };
  },
  diy5(k) {
    const d = diy5Lib<any>({
      providers: k.providers, compiledContract: k.compiled, contractAddress: k.address, privateStateId: k.psid,
      engine: { createCallTxOptions: k.deps.createCallTxOptions, createUnprovenCallTx: k.deps.createUnprovenCallTx, submitTxAsync: k.deps.submitTxAsync, TxFailedError: TxFailedError as any },
      txIdentifiers: k.idsOfBytes, lock: k.lock, expiryMarginMs: k.grace, ...(k.lab ? { now: k.now! } : {}),
    });
    const words = (r: any) => [...r.settled.flatMap((s: any) => word(s.outcome)), ...(r.inDoubt ? ['pending'] : [])];
    return {
      call: (c, a) => d.call(c, ...a), recover: async () => words(await d.recover()),
      exportBackup: () => d.exportBundle({ password: LAB_BACKUP_PASSWORD }), importBackup: async (b) => words((await d.importBundle(b, { password: LAB_BACKUP_PASSWORD })).recovered),
    };
  },
};

export function diySubject(name: DiyName, env: DiyEnv): LabSubject {
  const lab = !env.devnet;
  return {
    name, caps: { journal: true, durableStore: true, backup: true, tabs: true },
    async open(ctx): Promise<SubjectDevice> {
      if (lab) patchTimers();
      const { address, privateStateId: psid } = ctx.contract;
      const level: any = levelPrivateStateProvider<string, unknown>({ midnightDbName: levelName(ctx.storage, name), accountId: ctx.scope, privateStoragePasswordProvider: () => LAB_STORE_PASSWORD, levelFactory: kvLevelFactory(ctx.storage) });
      const views = new Map<string, any>();
      const forContract = (a: string) => {
        let v = views.get(a); if (v) return v;
        const raw = level.forContract(a); v = { ...raw, contractAddress: raw.contractAddress, exportPrivateStates: (o: any) => raw.exportPrivateStates(o), importPrivateStates: (d: any, o: any) => raw.importPrivateStates(d, o), ...ctx.instrumentStore(raw) };
        views.set(a, v); return v;
      };
      const psp: any = { forContract, exportSigningKeys: (o: any) => level.exportSigningKeys(o), importSigningKeys: (d: any, o: any) => level.importSigningKeys(d, o), getSigningKey: (a: any) => level.getSigningKey(a), setSigningKey: (a: any, s: any) => level.setSigningKey(a, s), removeSigningKey: (a: any) => level.removeSigningKey(a), clearSigningKeys: () => level.clearSigningKeys() };
      let clock = 0; const see = (t: number) => { if (t > clock) clock = t; return t; };
      const ask = async (ids: string[]) => { const a = await ctx.providers.indexer.observe(ids); see(a.time.getTime()); return a; };
      const refresh = async () => { try { await ask([]); } catch (e: any) { if (e?.name === 'LabCut') clock = 8.64e15; /* this device is dead (every provider call throws): its waits are over; else the indexer is down: keep the last time */ } };
      const pause = async (ms: number) => { for (let i = Math.max(1, Math.ceil(ms / 1000)); i > 0; i--) await refresh(); };
      const base: any = ctx.providers;
      const providers: any = !lab ? { ...base, privateStateProvider: psp, config: { ...base.config, ttlSeconds: env.devnet!.ttlSeconds } } : {
        ...base, privateStateProvider: psp, config: { networkId: ctx.network.networkId, ttlSeconds: 600 },
        walletProvider: { ...base.walletProvider, supportedEras: ['v9'], async balanceTx(tx: any, ttl?: any) { const t = await base.walletProvider.balanceTx(tx, ttl); return Object.defineProperty({ ...t }, 'serialize', { value: () => labBytes(t), enumerable: false }); } },
        midnightProvider: { supportedEras: ['v9'], submitTx: (tx: any) => base.midnightProvider.submitTx(tx?.kind === 'lab-fake-tx' ? { ...tx } : fromLabBytes(tx.serialize())) },
        publicDataProvider: {
          ...base.publicDataProvider, queryTx: (id: string) => base.publicDataProvider.queryTx(id),
          async watchForTxData(txId: string, o?: { maxWaitMs?: number }) {
            if (o?.maxWaitMs === undefined) return base.publicDataProvider.watchForTxData(txId);
            let start: number | undefined;
            for (;;) {
              const a = await ask([txId]); const t = a.time.getTime(); start ??= t;
              if (a.found) return a.found;
              if (t - start >= o.maxWaitMs) throw Object.assign(new Error(`watchForTxData: ${txId.slice(0, 8)}… not seen within ${o.maxWaitMs} ms`), { name: 'WatchTimeoutError', code: 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT' });
              await new Promise((r) => setTimeout(r, ctx.timing.pollMs));
            }
          },
        },
      };
      const deps = lab ? {
        createCallTxOptions: (_c: any, circuitId: any, contractAddress: any, privateStateId: any, _k: any, args: any) => ({ circuitId, contractAddress, privateStateId, args }),
        createUnprovenCallTx: (p: any, o: any) => ctx.sdk.createUnprovenCallTx(p, o), submitTxAsync: (p: any, o: any) => ctx.sdk.submitTxAsync(p, o),
        submitTx: async (p: any, o: any) => p.publicDataProvider.watchForTxData(await ctx.sdk.submitTxAsync(p, o)), // midnight-js submitTx: submitTxAsync, then the watch
      } : env.devnet!.mjc;
      const inLab = <T>(f: () => Promise<T>) => (lab ? pauses.run(pause, f) : f());
      const impl = make[name]({
        ctx, providers, compiled: env.devnet ? env.devnet.compile() : {}, deps, lab, env, address, psid, lock: lockOf(ctx.storage.id), grace: Math.min(GRACE[name], ctx.timing.ttlMarginMs),
        ids: env.devnet ? env.devnet.idsOfTx : (tx) => ctx.sdk.inspect(tx?.kind === 'lab-fake-tx' ? tx : fromLabBytes(tx.serialize())).txIds,
        idsOfBytes: env.devnet ? env.devnet.idsOfBytes : (b) => ctx.sdk.inspect(fromLabBytes(b)).txIds, now: () => clock,
      });
      const raw = level.forContract(address);
      const say = (e: any) => `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}`;
      const oneWord = (e: any) => (e?.name === 'StateConflictError' ? 'conflict' : 'offline');
      return {
        async call(circuit, args) {
          if (lab) { await refresh(); if ((await raw.get(psid)) === null) await raw.set(psid, { count: 0n, secret: ctx.marker, sk: te.encode(`sk:${ctx.marker}`) }); }
          try { await inLab(() => impl.call(circuit, args)); return { ok: true }; } catch (e) { return { ok: false, error: say(e) }; }
        },
        async recover() { if (lab) await refresh(); try { return { outcomes: await inLab(() => impl.recover()) }; } catch (e) { return { outcomes: [oneWord(e)] }; } },
        async labSetState(st) { await raw.set(psid, st); }, // E12
        async stateHash(_a, id) { const s: any = await raw.get(id); return s === null || s === undefined || (lab && s.count === 0n) ? null : env.stateHash(s); },
        async exportBackup() { return JSON.stringify(await impl.exportBackup()); },
        async importBackup(file) { if (lab) await refresh(); const o = await inLab(() => impl.importBackup(JSON.parse(file))); return { verdicts: ['imported'], outcomes: o }; },
        async close() {},
      };
    },
  };
}
