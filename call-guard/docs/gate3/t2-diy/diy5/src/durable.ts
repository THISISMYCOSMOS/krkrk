import { Journal } from './journal.ts';
import { memoryLock } from './locks.ts';
import { InDoubtError } from './types.ts';
import type { DurableOptions, JournalEntry, Meta, Outcome } from './types.ts';
import { exportBundle, importBundle } from './bundle.ts';
import type { Bundle, ImportOptions } from './bundle.ts';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const SucceedEntirely = 'SucceedEntirely';
const FailFallible = 'FailFallible';

export interface RecoverReport { settled: { id: string; outcome: Outcome }[]; inDoubt: JournalEntry | null }

export function createDurableCalls<PS>(o: DurableOptions<PS>) {
  const engine = o.engine;
  const lock = o.lock ?? memoryLock;
  const now = o.now ?? Date.now;
  const lockKey = `${o.contractAddress.toLowerCase()}:${o.privateStateId}`;
  const view = () => o.providers.privateStateProvider.forContract(o.contractAddress);
  const journal = () => new Journal<PS>(view(), o.privateStateId);
  const policy = o.onFailFallible ?? 'park';
  const isWatchTimeout = (e: any) => e?.code === 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT';

  // --- providers handed to midnight-js: regenerate on empty store, journal tx ids before submit ---
  let current: string | null = null;
  const baseView = (addr: string) => {
    const v = o.providers.privateStateProvider.forContract(addr);
    const w = Object.create(v);
    w.get = async (id: string) => {
      const got = await v.get(id);
      if (got != null || id !== o.privateStateId || !o.regenerate) return got;
      const fresh = await o.regenerate();
      await v.set(id, fresh);
      return fresh;
    };
    return w;
  };
  const psp = Object.create(o.providers.privateStateProvider);
  psp.forContract = baseView;
  const mp = o.providers.midnightProvider;
  const midnightProvider = {
    supportedEras: (mp as any).supportedEras,
    submitTx: async (tx: any) => {
      // The ids go to disk before the node hears about the tx: from here on a crash is recoverable by id.
      const txIds = o.txIdentifiers(tx.serialize());
      await patch(current, (e) => ({ ...e, phase: 'submitting', txIds }));
      return mp.submitTx(tx);
    },
  };
  const wrapped = { ...o.providers, privateStateProvider: psp, midnightProvider };

  async function patch(id: string | null, f: (e: JournalEntry<PS>) => JournalEntry<PS>) {
    const j = journal(); const m = await j.read();
    if (!m.pending || m.pending.id !== id) throw new Error('journal entry vanished during call');
    await j.write({ ...m, pending: f(m.pending) });
  }

  async function finish(m: Meta<PS>, e: JournalEntry<PS>, outcome: Outcome, apply: boolean): Promise<Outcome> {
    const j = journal();
    if (apply) {
      // Order matters: decision -> state -> clear. Each step is idempotent, so a crash between them is replayed by settle().
      await j.write({ ...m, pending: { ...e, phase: 'landed' } });
      await j.setState(e.next);
    }
    const last = { id: e.id, circuitId: e.circuitId, outcome, txId: e.txId, at: now() };
    const parked = outcome === 'failed-fallible' && policy === 'park' ? [...m.parked, e].slice(-5) : m.parked;
    await j.write({ v: 1, seq: apply ? e.base + 1 : m.seq, pending: null, last, parked });
    return outcome;
  }

  function classify(m: Meta<PS>, e: JournalEntry<PS>, record: any): Promise<Outcome> {
    if (record.status === SucceedEntirely) return finish(m, e, 'committed', true);
    if (record.status === FailFallible) {
      return policy === 'commit' ? finish(m, e, 'failed-fallible', true) : finish(m, e, 'failed-fallible', false);
    }
    return finish(m, e, 'failed-entirely', false);
  }

  /** Decide the fate of the pending entry using only the journal and the chain. Returns null when still unknown. */
  async function resolvePending(m: Meta<PS>, waitMs: number): Promise<Outcome | null> {
    const e = m.pending!;
    if (e.phase === 'landed') return finish(m, e, 'committed', true); // replay an interrupted commit
    if (e.phase === 'prepared') return finish(m, e, 'discarded', false); // node was never asked: nothing can be on chain
    const ids = e.txId ? [e.txId] : e.txIds;
    const probes = ids.map((id) => o.providers.publicDataProvider.watchForTxData(id as any, { maxWaitMs: waitMs }));
    let record: any;
    try {
      record = await Promise.any(probes);
    } catch (err: any) {
      const errs: any[] = err instanceof AggregateError ? err.errors : [err];
      const onlyTimeouts = errs.every(isWatchTimeout);
      const dead = now() > e.preparedAt + e.ttlMs + (o.expiryMarginMs ?? 5 * 60_000);
      if (onlyTimeouts && dead) return finish(m, e, 'abandoned', false);
      return null;
    }
    return classify(m, e, record);
  }

  async function settle(waitMs: number): Promise<RecoverReport> {
    const settled: RecoverReport['settled'] = [];
    const m = await journal().read();
    if (!m.pending) return { settled, inDoubt: null };
    const id = m.pending.id;
    const outcome = await resolvePending(m, waitMs); // storage errors propagate; only chain-read failures mean "unknown"
    if (outcome) { settled.push({ id, outcome }); return { settled, inDoubt: null }; }
    return { settled, inDoubt: (await journal().read()).pending };
  }

  const recoverWait = o.probeMs ?? 5_000;
  const recover = () => lock(lockKey, () => settle(recoverWait));

  async function call(circuitId: string, args: unknown[]): Promise<any> {
    return lock(lockKey, async () => {
      const first = await settle(recoverWait);
      if (first.inDoubt) throw new InDoubtError(first.inDoubt, 'an earlier call has no known outcome yet; call recover() later');
      for (let attempt = 0; ; attempt++) {
        const retry = async (e: unknown) => {
          if (attempt >= (o.retries ?? 2)) throw e;
          await sleep((o.retryDelayMs ?? 500) * 2 ** attempt);
        };
        const m = await journal().read();
        const opts = engine.createCallTxOptions(o.compiledContract, circuitId, o.contractAddress, o.privateStateId, undefined, args);
        let data: any;
        try { data = await engine.createUnprovenCallTx(wrapped, opts); } catch (e) { await retry(e); continue; }
        const entry: JournalEntry<PS> = {
          id: globalThis.crypto.randomUUID(), circuitId, phase: 'prepared', base: m.seq,
          next: data.private.nextPrivateState, txIds: [], preparedAt: now(), ttlMs: o.providers.config.ttlSeconds * 1000,
        };
        await journal().write({ ...m, pending: entry }); // durable BEFORE proving or submitting
        current = entry.id;
        let txId: string;
        try {
          txId = await engine.submitTxAsync(wrapped, { unprovenTx: data.private.unprovenTx, circuitId });
        } catch (e) {
          const p = (await journal().read()).pending;
          if (p && p.phase === 'prepared') { await finish(await journal().read(), p, 'discarded', false); await retry(e); continue; }
          throw new InDoubtError(p ?? entry, 'submission was attempted but its result is unknown', e);
        }
        await patch(entry.id, (x) => ({ ...x, phase: 'submitted', txId }));
        let record: any;
        try {
          record = await o.providers.publicDataProvider.watchForTxData(txId as any, { maxWaitMs: o.confirmTimeoutMs ?? 120_000 });
        } catch (e) {
          throw new InDoubtError({ ...entry, phase: 'submitted', txId }, isWatchTimeout(e) ? 'chain has not reported the tx yet' : 'could not reach the indexer', e);
        }
        const outcome = await classify(await journal().read(), { ...entry, phase: 'submitted', txId }, record);
        if (outcome !== 'committed' && !(outcome === 'failed-fallible' && policy === 'commit')) {
          throw new engine.TxFailedError('call', record, { circuitId, contractAddress: o.contractAddress, privateState: entry.next });
        }
        return { era: data.era, circuitId, private: data.private, public: { ...data.public, ...record }, calls: data.calls };
      }
    });
  }

  const callTx = new Proxy({} as Record<string, (...a: unknown[]) => Promise<any>>, {
    get: (_t, name) => (typeof name === 'string' ? (...args: unknown[]) => call(name, args) : undefined),
  });

  return {
    call: (circuitId: string, ...args: unknown[]) => call(circuitId, args),
    /** Drop-in for `contract.callTx`: `durable.callTx.increment()` */
    callTx,
    recover,
    /** Apply a parked FailFallible entry after you checked the chain says its effects are on chain. */
    adoptParked: (id: string) => lock(lockKey, async () => {
      const j = journal(); const m = await j.read();
      const e = m.parked.find((p) => p.id === id);
      if (!e || m.pending) throw new Error('nothing to adopt, or a call is pending');
      await j.setState(e.next);
      await j.write({ ...m, seq: m.seq + 1, parked: m.parked.filter((p) => p.id !== id) });
    }),
    /**
     * Manual verdict for a call stuck in doubt (e.g. you checked a block explorer / the node and know the tx was never sent).
     * 'commit' applies the journaled private state, 'discard' drops it. A wrong verdict forks private from public state.
     */
    forceResolve: (id: string, verdict: 'commit' | 'discard') => lock(lockKey, async () => {
      const m = await journal().read();
      if (!m.pending || m.pending.id !== id) throw new Error('no such pending call');
      return finish(m, m.pending, verdict === 'commit' ? 'committed' : 'discarded', verdict === 'commit');
    }),
    status: async () => { const m = await journal().read(); return { seq: m.seq, pending: m.pending, parked: m.parked, last: m.last }; },
    /** The current private state (regenerated if the store is empty and `regenerate` was given). */
    getState: async (): Promise<PS | null> => (await baseView(o.contractAddress).get(o.privateStateId)) as PS | null,
    exportBundle: (opts: { password: string }): Promise<Bundle> => lock(lockKey, () => exportBundle(o.providers.privateStateProvider, o.contractAddress, opts)),
    importBundle: (b: Bundle, opts: ImportOptions) => lock(lockKey, async () => {
      const r = await importBundle(o.providers.privateStateProvider, o.contractAddress, o.privateStateId, b, opts);
      return r;
    }).then(async (r) => ({ ...r, recovered: await recover() })),
  };
}
export type DurableCalls<PS = unknown> = ReturnType<typeof createDurableCalls<PS>>;

/**
 * Options for `findDeployedContract` that cannot clobber stored private state.
 * The official `findDeployedContract({ initialPrivateState })` OVERWRITES whatever is stored under the id on every
 * attach, so an app that passes a constant there silently resets its private state on every page load.
 * This returns `{ privateStateId }` alone when a state exists, and adds `initialPrivateState` only for an empty store.
 */
export async function attachPrivateState<PS>(
  providers: { privateStateProvider: { forContract(a: string): { get(id: string): Promise<unknown> } } },
  contractAddress: string, privateStateId: string, initial: PS | (() => PS | Promise<PS>),
): Promise<{ privateStateId: string; initialPrivateState?: PS }> {
  const existing = await providers.privateStateProvider.forContract(contractAddress).get(privateStateId);
  if (existing != null) return { privateStateId };
  const fresh = typeof initial === 'function' ? await (initial as () => PS | Promise<PS>)() : initial;
  return { privateStateId, initialPrivateState: fresh };
}
