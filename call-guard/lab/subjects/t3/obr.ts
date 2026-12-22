// T3 arm B4 "obr": the SEALED control official-best-real (docs/gate3/g3-control/official-best-real, seal 13e16583…,
// docs/gate3/g3-control/SEAL.md), its src imported UNCHANGED. This file is only the adapter (LabSubject), wired the way
// the control's README and its example-counter integration wire it:
//   - the app's privateStateProvider = the official Level provider (account = ctx.scope), its contract views through the
//     lab's injection points (E5); the control keeps its in-flight record there (<psid>::durable-pending);
//   - createDurablePrivateState(providers, { indexedChainTime, lock }) with providers.config.ttlSeconds = the wallet's TTL
//     (the integration sets config.ttlSeconds; the lab wallet's TTL is 600 s, the devnet runner's is its own);
//   - every call through durable.call(); recover() at start; backup = exportBundle / importBundle (states + in-flight
//     record + signing keys), import with the README's conflictStrategy 'error', then recover() (the lab's start-up).
// Lab-only glue (needed to run the unchanged src on the fake chain; none of it changes a decision of the control):
//   - pipeline: the control's own `options.pipeline` hook ("tests swap them") over the lab's fake SDK (build, submit,
//     tx ids from inspect(), bytes = the fake tx as JSON). On devnet the official pipeline is used (pipeline: undefined).
//   - now(): the control reads the wall clock; the lab's only clock is chain time (the lab moves it when a user waits),
//     so now() = the latest chain time this device has seen (refreshed at each call / recover and on every indexer read).
//   - watchForTxData(txId, { maxWaitMs }): midnight-js 6 bounds the wait and throws WatchTimeoutError
//     (MIDNIGHT_JS_PR_WATCH_TIMED_OUT); the lab provider ignores the option, so the adapter polls the lab indexer for
//     at most maxWaitMs of chain time and throws that error shape. Without maxWaitMs the lab's own watch is used.
//   - lock: the control's createLocalLock, one per device storage (same storage = one browser profile's Web Locks).
//   - recover() that throws (the control does not catch an unreachable indexer) is reported as 'offline' (the app looks
//     again every block, BENCH.md 4.5), not as a person step: the fairer reading for the control.
// caps { journal, durableStore, backup, tabs } (README: journal, Web Locks across tabs, bundle).
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { createDurablePrivateState, exportBundle, importBundle, createLocalLock, PendingCallError } from '../../../docs/gate3/g3-control/official-best-real/src/index.ts';
import type { LabContext, LabSubject } from '../../engine/contract.ts';
import { kvLevelFactory, levelName, LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD } from '../level-kv.ts';

export interface ObrEnv {
  stateHash(s: unknown): string;
  name?: string;
  /** devnet: the compiled contract the official pipeline needs; lab: undefined (fake SDK). */
  compiledContract?: (ctx: LabContext) => unknown;
  /** devnet: use the official pipeline (true); lab: the fake SDK through the pipeline hook (default). */
  officialPipeline?: boolean;
  /** devnet: the wallet TTL in seconds (default 600 = the lab wallet). */
  ttlSeconds?: number;
  /** devnet: the control's clockSkewMs (default: the control's own, 120 s). */
  clockSkewMs?: number;
  /** devnet: wall clock instead of the lab's chain-time clock. */
  wallClock?: boolean;
  /** devnet: the integration's indexedChainTime (`{ block { timestamp } }` on the indexer); lab: chain time via E3. */
  indexedChainTime?: (ctx: LabContext) => () => Promise<number | null>;
}

const LOCKS = new Map<string, ReturnType<typeof createLocalLock>>();
const lockOf = (id: string) => { let l = LOCKS.get(id); if (!l) LOCKS.set(id, (l = createLocalLock())); return l; };

const words: Record<string, string> = { none: '', applied: 'applied', failed: 'failed', unsent: 'unsent', expired: 'expired', pending: 'pending' };

export function obrSubject(env: ObrEnv): LabSubject {
  return {
    name: env.name ?? 'obr',
    caps: { journal: true, durableStore: true, backup: true, tabs: true },
    async open(ctx) {
      const { address, privateStateId } = ctx.contract;
      const level: any = levelPrivateStateProvider<string, unknown>({
        midnightDbName: levelName(ctx.storage, 'obr'), accountId: ctx.scope,
        privateStoragePasswordProvider: () => LAB_STORE_PASSWORD, levelFactory: kvLevelFactory(ctx.storage),
      });
      const views = new Map<string, any>();
      const forContract = (a: string) => {
        let v = views.get(a); if (v) return v;
        const raw = level.forContract(a); const iv = ctx.instrumentStore(raw);
        v = { get: iv.get, set: iv.set, remove: iv.remove, clear: iv.clear,
          exportPrivateStates: (o: any) => raw.exportPrivateStates(o), importPrivateStates: (d: any, o: any) => raw.importPrivateStates(d, o) };
        views.set(a, v); return v;
      };
      const psp: any = { forContract, exportSigningKeys: (o: any) => level.exportSigningKeys(o), importSigningKeys: (d: any, o: any) => level.importSigningKeys(d, o) };
      // lab clock = chain time seen by this device
      let clock = 0;
      const seeTime = (t: number) => { if (t > clock) clock = t; return t; };
      const refresh = async () => { try { seeTime((await ctx.providers.indexer.observe([])).time.getTime()); } catch { /* indexer down: keep the last time */ } };
      const pdp: any = env.wallClock ? ctx.providers.publicDataProvider : {
        ...ctx.providers.publicDataProvider,
        queryTx: (id: string) => (ctx.providers.publicDataProvider as any).queryTx(id),
        async watchForTxData(txId: string, o?: { maxWaitMs?: number }) {
          if (o?.maxWaitMs === undefined) return ctx.providers.publicDataProvider.watchForTxData(txId);
          let start: number | undefined;
          for (;;) {
            const a = await ctx.providers.indexer.observe([txId]);
            const t = seeTime(a.time.getTime()); start ??= t;
            if (a.found) return a.found;
            if (t - start >= o.maxWaitMs) throw Object.assign(new Error(`watchForTxData: ${txId.slice(0, 8)}… not seen within ${o.maxWaitMs} ms`), { name: 'WatchTimeoutError', code: 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT' });
            await new Promise((r) => setTimeout(r, ctx.timing.pollMs));
          }
        },
      };
      const providers: any = { ...ctx.providers, publicDataProvider: pdp, privateStateProvider: psp, config: { ...((ctx.providers as any).config ?? {}), ttlSeconds: env.ttlSeconds ?? 600 } };
      const pipeline = env.officialPipeline ? undefined : {
        async build(p: any, o: any) { const d = await ctx.sdk.createUnprovenCallTx(p, o); return { unprovenTx: d.private.unprovenTx, nextPrivateState: d.private.nextPrivateState, result: d.private.result }; },
        submit: (p: any, unprovenTx: any, circuitId: string) => ctx.sdk.submitTxAsync(p, { unprovenTx, circuitId }),
        txIds: (tx: any) => ctx.sdk.inspect(tx).txIds,
        encode: (tx: any) => ({ era: 'lab', hex: JSON.stringify(tx) }),
        decode: (s: any) => JSON.parse(s.hex),
      };
      const durable = createDurablePrivateState(providers, {
        indexedChainTime: env.indexedChainTime ? env.indexedChainTime(ctx) : async () => { try { return seeTime((await ctx.providers.indexer.observe([])).time.getTime()); } catch { return null; } },
        lock: lockOf(ctx.storage.id),
        ...(env.clockSkewMs !== undefined ? { clockSkewMs: env.clockSkewMs } : {}),
        ...(env.wallClock ? {} : { now: () => clock }),
        ...(pipeline ? { pipeline: pipeline as any } : {}),
      });
      const compiledContract = env.compiledContract?.(ctx);
      return {
        async call(circuit, args) {
          if (!env.wallClock) await refresh();
          try { await durable.call({ compiledContract, contractAddress: address, circuitId: circuit, privateStateId, args }); return { ok: true }; }
          catch (e: any) {
            if (e instanceof PendingCallError) return { ok: false, error: `PendingCallError: ${String(e.message).slice(0, 120)}` };
            return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` };
          }
        },
        async recover() {
          if (!env.wallClock) await refresh();
          try { const r = await durable.recover(address, privateStateId); const w = words[r.kind]; return { outcomes: w ? [w] : [] }; }
          catch { return { outcomes: ['offline'] }; }
        },
        async labSetState(st) { await level.forContract(address).set(privateStateId, st); }, // E12: the app (or another program) writes its own store
        async stateHash(_addr, id) { const s = await level.forContract(address).get(id); return s === null || s === undefined ? null : env.stateHash(s); },
        async exportBackup() { return JSON.stringify(await exportBundle(psp, address, { password: LAB_BACKUP_PASSWORD })); },
        async importBackup(file) {
          const r = await importBundle(psp, JSON.parse(file), { password: LAB_BACKUP_PASSWORD, conflictStrategy: 'error' });
          return { verdicts: [r.states?.imported ? 'imported' : 'empty'] };
        },
        async close() {},
      };
    },
  };
}
