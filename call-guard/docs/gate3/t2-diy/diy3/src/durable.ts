// Durable private state for midnight-js 6.x circuit calls.
//
// call() = official createUnprovenCallTx + official submitTxAsync, with a write-ahead journal
// entry (stored in the official private state provider) written before the transaction is
// handed to the node. The new private state is stored only once the chain reports the
// transaction, so a reload, a cut connection or a crash at any point leaves either the old
// state plus a journal entry that recover() settles from the chain, or the new state.

import type {
  FinalizedTx,
  FinalizedTxRead,
  MidnightProvider,
  MidnightProviders,
  PrivateStateExport,
  SigningKeyExport,
} from '@midnightntwrk/midnight-js-types';
import { journalOf, type JournalEntry } from './journal.ts';
import { withLock } from './lock.ts';

/** The parts of `@midnightntwrk/midnight-js-contracts` used. Pass the module itself. */
export interface ContractsModule {
  createUnprovenCallTx(providers: any, options: any): Promise<any>;
  submitTxAsync(providers: any, options: { unprovenTx: any; circuitId?: any }): Promise<string>;
  TxFailedError: new (operation: 'call', record: any, details: any) => Error;
}

export interface DurableOptions<PS> {
  readonly providers: MidnightProviders<any, string, PS>;
  readonly contracts: ContractsModule;
  /** Ids the finalized transaction will be known by, read before it is handed to the node. */
  readonly txIdsOf?: (tx: FinalizedTx) => readonly string[];
  /** How long a built transaction can still be included. Default: providers.config.ttlSeconds. */
  readonly ttlMs?: number;
  /** Added to the ttl before an unseen transaction is given up. Default 5 minutes. */
  readonly graceMs?: number;
  /** Bound of one watchForTxData attempt. Default 30 s. */
  readonly watchMs?: number;
  /** What to do with the private state of a FailFallible transaction. Default 'discard'. */
  readonly onFailFallible?: (entry: JournalEntry<PS>, record: FinalizedTxRead) => 'commit' | 'discard' | Promise<'commit' | 'discard'>;
  /** Test/diagnostic hook, called after each journal write in call(). */
  readonly onJournal?: (phase: JournalEntry['phase'], entry: JournalEntry<PS>) => void | Promise<void>;
  readonly now?: () => number;
}

export type Outcome =
  | { readonly outcome: 'none' }
  | { readonly outcome: 'committed' | 'discarded'; readonly reason: string; readonly record?: FinalizedTxRead; readonly entry: JournalEntry }
  | { readonly outcome: 'pending'; readonly entry: JournalEntry; readonly lastError?: unknown };

export interface CallOptions {
  readonly compiledContract: unknown;
  readonly contractAddress: string;
  readonly privateStateId: string;
  readonly circuitId: string;
  readonly args?: readonly unknown[];
}

export interface CallResult<PS> {
  readonly txId: string;
  readonly record: FinalizedTxRead;
  readonly privateState: PS;
}

/** A call whose transaction may still land; its state is journaled. Run recover() later. */
export class PendingCallError extends Error {
  readonly entry: JournalEntry;
  constructor(entry: JournalEntry, cause?: unknown) {
    super(`call ${String(entry.circuitId)} is still pending on chain (ids ${entry.txIds.join(', ') || 'unknown'})`, { cause });
    this.name = 'PendingCallError';
    this.entry = entry;
  }
}

export interface Bundle {
  readonly format: 'durable-private-state-bundle';
  readonly v: 1;
  readonly createdAt: number;
  readonly contracts: readonly { contractAddress: string; privateStateIds: readonly string[]; states: PrivateStateExport | null }[];
  readonly signingKeys: SigningKeyExport | null;
}

const isTimeout = (e: unknown) => (e as { code?: string })?.code === 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const randomId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);

export function durablePrivateState<PS>(options: DurableOptions<PS>) {
  const { providers, contracts } = options;
  const psp = providers.privateStateProvider as any;
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? (providers.config?.ttlSeconds ?? 3600) * 1000;
  const graceMs = options.graceMs ?? 5 * 60_000;
  const watchMs = options.watchMs ?? 30_000;
  const lockName = (a: string, id: string) => `durable-ps:${a.toLowerCase()}:${id}`;

  /** Store the entry's state (or not), then drop the entry — only if it is still the journaled one. */
  async function apply(addr: string, psid: string, entry: JournalEntry<PS>, commit: boolean): Promise<boolean> {
    const j = journalOf<PS>(psp, addr, psid);
    const current = await j.read();
    if (current === null || current.opId !== entry.opId) return false; // settled elsewhere
    if (commit) await psp.forContract(addr).set(psid, entry.nextPrivateState);
    await j.clear();
    return true;
  }

  async function decide(addr: string, psid: string, entry: JournalEntry<PS>, record: FinalizedTxRead): Promise<Outcome> {
    let commit = record.status === 'SucceedEntirely';
    if (record.status === 'FailFallible') commit = (await options.onFailFallible?.(entry, record)) === 'commit';
    await apply(addr, psid, entry, commit);
    return { outcome: commit ? 'committed' : 'discarded', reason: record.status, record, entry };
  }

  /** Settle a journal entry from the chain. `until` bounds the wait; the entry's deadline always ends it. */
  async function settle(addr: string, psid: string, entry: JournalEntry<PS>, until: number): Promise<Outcome> {
    if (entry.phase === 'prepared') {
      await apply(addr, psid, entry, false);
      return { outcome: 'discarded', reason: 'never-submitted', entry };
    }
    let lastError: unknown;
    for (let attempt = 0; ; attempt++) {
      for (const id of entry.txIds) {
        const left = Math.min(until, entry.deadline) - now();
        try {
          const record = await providers.publicDataProvider.watchForTxData(id, { maxWaitMs: Math.max(1, Math.min(watchMs, left)) });
          return decide(addr, psid, entry, record);
        } catch (e) {
          if (!isTimeout(e)) lastError = e; // indexer unreachable etc.: try again
        }
      }
      if (now() > entry.deadline) {
        // The transaction's ttl has passed and the chain never reported it: it cannot land any more.
        await apply(addr, psid, entry, false);
        return { outcome: 'discarded', reason: entry.txIds.length ? 'expired-unseen' : 'expired-no-txid', entry };
      }
      if (now() >= until) return { outcome: 'pending', entry, lastError };
      await sleep(Math.min(5_000, 250 * 2 ** Math.min(attempt, 4), Math.max(0, until - now())));
    }
  }

  async function recoverUnlocked(addr: string, psid: string, waitMs: number): Promise<Outcome> {
    const entry = await journalOf<PS>(psp, addr, psid).read();
    if (entry === null) return { outcome: 'none' };
    return settle(addr, psid, entry, now() + waitMs);
  }

  /** Settle a journaled call left by a reload, crash or lost connection. waitMs: how long to wait for the chain. */
  const recover = (contractAddress: string, privateStateId: string, waitMs = 0) =>
    withLock(lockName(contractAddress, privateStateId), () => recoverUnlocked(contractAddress, privateStateId, waitMs));

  /** Run a circuit; its next private state is stored iff the chain reports success. */
  async function call(o: CallOptions & { pendingWaitMs?: number }): Promise<CallResult<PS>> {
    const addr = o.contractAddress;
    const psid = o.privateStateId;
    return withLock(lockName(addr, psid), async () => {
      const prior = await recoverUnlocked(addr, psid, o.pendingWaitMs ?? 2 * watchMs);
      if (prior.outcome === 'pending') throw new PendingCallError(prior.entry, prior.lastError);

      const j = journalOf<PS>(psp, addr, psid);
      const data = await contracts.createUnprovenCallTx(providers, { ...o, args: o.args ?? [] });
      const next = data.private.nextPrivateState as PS;
      let entry: JournalEntry<PS> = {
        v: 1, opId: randomId(), circuitId: o.circuitId, phase: 'prepared', nextPrivateState: next,
        txIds: [], createdAt: now(), deadline: now() + ttlMs + graceMs,
      };
      const write = async (e: JournalEntry<PS>) => { entry = e; await j.write(e); await options.onJournal?.(e.phase, e); };
      await write(entry);

      const inner = providers.midnightProvider;
      const midnightProvider: MidnightProvider = {
        supportedEras: inner.supportedEras,
        submitTx: async (tx) => {
          const ids = options.txIdsOf?.(tx) ?? [];
          await write({ ...entry, phase: 'submitting', txIds: ids, deadline: now() + ttlMs + graceMs });
          const txId = await inner.submitTx(tx);
          await write({ ...entry, phase: 'submitted', txIds: [...new Set([...ids, txId])] });
          return txId;
        },
      };

      let txId: string;
      try {
        txId = await contracts.submitTxAsync({ ...providers, midnightProvider }, { unprovenTx: data.private.unprovenTx, circuitId: o.circuitId });
      } catch (e) {
        if (entry.phase === 'prepared') { await apply(addr, psid, entry, false); throw e; }
        // Handed to the node but the answer was lost (or refused): only the chain knows.
        const r = await settle(addr, psid, entry, now() + watchMs);
        if (r.outcome === 'pending') throw new PendingCallError(entry, e);
        if (r.outcome === 'committed' && r.record?.status === 'SucceedEntirely') return { txId: r.record.txId, record: r.record, privateState: next };
        throw e;
      }
      const r = await settle(addr, psid, entry, entry.deadline);
      if (r.outcome === 'pending') throw new PendingCallError(entry, r.lastError);
      if (r.outcome !== 'committed' || r.record?.status !== 'SucceedEntirely') {
        if (r.outcome !== 'none' && r.record) throw new contracts.TxFailedError('call', r.record, { circuitId: o.circuitId, contractAddress: addr, privateState: next });
        throw new Error(`call ${o.circuitId} was not included before its ttl (${r.outcome === 'none' ? '' : r.reason})`);
      }
      return { txId, record: r.record, privateState: next };
    });
  }

  /** Recover, then return the stored state; if none, regenerate it (e.g. from keys) and store it. */
  async function ensure(contractAddress: string, privateStateId: string, regenerate: () => PS | Promise<PS>): Promise<PS> {
    await recover(contractAddress, privateStateId);
    const view = psp.forContract(contractAddress);
    const existing = (await view.get(privateStateId)) as PS | null;
    if (existing !== null) return existing;
    const fresh = await regenerate();
    await view.set(privateStateId, fresh);
    return fresh;
  }

  /** Store the private state a FailFallible TxFailedError carries, if `keep` says so. */
  async function keepFromTxFailedError(err: unknown, contractAddress: string, privateStateId: string, keep: (err: any) => boolean): Promise<boolean> {
    const e = err as { code?: string; record?: FinalizedTxRead; privateState?: unknown };
    if (e?.code !== 'MIDNIGHT_JS_C_TX_FAILED' || e.record?.status !== 'FailFallible' || e.privateState === undefined || !keep(err)) return false;
    await psp.forContract(contractAddress).set(privateStateId, e.privateState);
    return true;
  }

  /** Everything another device needs: private states (journal included) and signing keys, encrypted with `password`. */
  async function exportBundle(targets: readonly { contractAddress: string; privateStateIds: readonly string[] }[], password: string): Promise<Bundle> {
    const out: Bundle['contracts'][number][] = [];
    for (const t of targets) {
      let states: PrivateStateExport | null = null;
      try { states = await psp.forContract(t.contractAddress).exportPrivateStates({ password }); }
      catch (e) { if ((e as Error)?.name !== 'PrivateStateExportError') throw e; } // nothing stored
      out.push({ contractAddress: t.contractAddress, privateStateIds: t.privateStateIds, states });
    }
    let signingKeys: SigningKeyExport | null = null;
    try { signingKeys = await psp.exportSigningKeys({ password }); }
    catch (e) { if ((e as Error)?.name !== 'SigningKeyExportError') throw e; }
    return { format: 'durable-private-state-bundle', v: 1, createdAt: now(), contracts: out, signingKeys };
  }

  /** Import a bundle, then settle any call it carried that was still pending. */
  async function importBundle(bundle: Bundle, password: string, conflictStrategy: 'skip' | 'overwrite' | 'error' = 'error', waitMs = 0) {
    if (bundle?.format !== 'durable-private-state-bundle' || bundle.v !== 1) throw new Error('not a durable private state bundle');
    const outcomes: Outcome[] = [];
    if (bundle.signingKeys) await psp.importSigningKeys(bundle.signingKeys, { password, conflictStrategy: conflictStrategy === 'error' ? 'skip' : conflictStrategy });
    for (const c of bundle.contracts) {
      if (c.states) await psp.forContract(c.contractAddress).importPrivateStates(c.states, { password, conflictStrategy });
      for (const id of c.privateStateIds) outcomes.push(await recover(c.contractAddress, id, waitMs));
    }
    return outcomes;
  }

  return { call, recover, ensure, keepFromTxFailedError, exportBundle, importBundle };
}

export type DurablePrivateState<PS> = ReturnType<typeof durablePrivateState<PS>>;
