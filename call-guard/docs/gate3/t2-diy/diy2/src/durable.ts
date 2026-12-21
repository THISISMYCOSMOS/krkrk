// Durable private state for midnight-js 6.x circuit calls.
//
// The official flow (submitCallTx) writes the circuit's next private state only after
// the transaction is final. If the page reloads, the connection drops or the process
// dies between "sent" and "final", that next state is gone while the transaction may
// still land. This module runs the same official steps (createUnprovenCallTx, then
// submitTx), but writes a journal entry with the next state and the transaction's
// identifiers right before the transaction leaves, and settles it from the chain on
// the next start.

import { Journal, type JournalEntry, sameState } from './journal.ts';

const SUCCEED_ENTIRELY = 'SucceedEntirely';
const WATCH_TIMED_OUT = 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT';

/** The two official midnight-js-contracts functions this module drives. Pass the app's own copies. */
export interface DurableDeps {
  createUnprovenCallTx: (providers: any, options: any) => Promise<any>;
  submitTx: (providers: any, options: { unprovenTx: unknown; circuitId: string }) => Promise<any>;
}

export interface DurableOptions<PS> {
  /** The app's MidnightProviders (official Level private state provider recommended). */
  providers: any;
  compiledContract: unknown;
  contractAddress: string;
  privateStateId: string;
  deps: DurableDeps;
  /** All identifiers of a finalized transaction handle (v9: tx.deserialize({ v9: Transaction }).identifiers()). */
  identifiersOf: (finalizedTx: any) => readonly string[];
  /** Extra time after the tx TTL before an unseen transaction is declared dead. Default 60 s. */
  graceMs?: number;
  /** Retries of failures that happen before anything was sent (proving, balancing, network). */
  retry?: { attempts: number; delayMs: number; isRetryable?: (e: unknown) => boolean };
  /** How long call() waits to settle an earlier pending call before refusing. Default: until its deadline. */
  recoverWaitMs?: number;
  /** Builds the private state when none is stored (e.g. derived from the user's keys). */
  regenerate?: () => PS | Promise<PS>;
  /** Mutual exclusion for one private state. Default: in-realm queue + navigator.locks when present. */
  lock?: <T>(name: string, fn: () => Promise<T>) => Promise<T>;
  now?: () => number;
  log?: (event: string, detail?: Record<string, unknown>) => void;
}

export type RecoverOutcome<PS> =
  | { status: 'clean' }
  | { status: 'applied'; txId: string; privateState: PS; record: any }
  | { status: 'failed'; txId: string; record: any; computedPrivateState: PS }
  | { status: 'expired'; txIds: readonly string[] }
  | { status: 'pending'; entry: JournalEntry<PS>; error?: unknown };

export interface CallResult<PS> {
  txId: string;
  record: any;
  privateState: PS;
  /** The full official call data (private.nextPrivateState, public, ...). */
  callTxData: any;
  /** True when the result was settled through recovery after an interrupted wait. */
  recovered: boolean;
}

/** The transaction was final but not SucceedEntirely. The stored private state was left as it was. */
export class CallFailedError extends Error {
  readonly record: any;
  readonly computedPrivateState: unknown;
  constructor(record: any, computed: unknown) {
    super(`transaction ${record?.txId} finished with status ${record?.status}; private state unchanged`);
    this.name = 'CallFailedError';
    this.record = record;
    this.computedPrivateState = computed;
  }
}

/** The transaction was sent but its TTL passed without it being seen on chain. Private state unchanged. */
export class CallNotIncludedError extends Error {
  readonly txIds: readonly string[];
  constructor(txIds: readonly string[]) {
    super(`transaction ${txIds[0]} was not included before its TTL; private state unchanged`);
    this.name = 'CallNotIncludedError';
    this.txIds = txIds;
  }
}

/** An earlier call is still undecided; no new call may run on this private state until it settles. */
export class PendingCallError extends Error {
  readonly entry: JournalEntry<unknown>;
  constructor(entry: JournalEntry<unknown>, cause?: unknown) {
    super(`call ${entry.circuitId} (${entry.txId ?? entry.txIds[0]}) is still pending until ${new Date(entry.deadline).toISOString()}`, { cause });
    this.name = 'PendingCallError';
    this.entry = entry;
  }
}

/** The stored private state changed under a pending call (another writer). Nothing was overwritten. */
export class StateConflictError extends Error {
  constructor(id: string) {
    super(`private state ${id} changed while a call on it was pending; refusing to overwrite`);
    this.name = 'StateConflictError';
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const randomId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);

// One queue per (contract, private state) inside this JS realm, plus the Web Locks API
// across tabs of the same origin when the browser has it.
const queues = new Map<string, Promise<unknown>>();
function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const locks = (globalThis as any).navigator?.locks;
  const run = locks?.request ? () => locks.request(name, fn) as Promise<T> : fn;
  const prev = queues.get(name) ?? Promise.resolve();
  const next = prev.then(run, run);
  queues.set(name, next.catch(() => undefined));
  return next;
}

export function durablePrivateState<PS>(opts: DurableOptions<PS>) {
  const { providers, deps, privateStateId, contractAddress } = opts;
  const now = opts.now ?? Date.now;
  const log = opts.log ?? (() => undefined);
  const graceMs = opts.graceMs ?? 60_000;
  const ttlMs = (Number(providers.config?.ttlSeconds) || 3600) * 1000;
  const view = providers.privateStateProvider.forContract(contractAddress);
  const journal = new Journal<PS>(view, privateStateId);
  const lock = opts.lock ?? withLock;
  const lockName = `durable-ps:${contractAddress.toLowerCase()}:${privateStateId}`;

  async function settle(entry: JournalEntry<PS>, record: any): Promise<RecoverOutcome<PS>> {
    const txId = record.txId ?? entry.txId ?? entry.txIds[0];
    if (record.status !== SUCCEED_ENTIRELY) {
      await journal.clear();
      log('settled-failed', { txId, status: record.status });
      return { status: 'failed', txId, record, computedPrivateState: entry.next };
    }
    const current = await view.get(privateStateId);
    // Already applied (a crash after set and before clear) or still the state the call was built on.
    if (!sameState(current, entry.next) && !sameState(current, entry.prev)) {
      throw new StateConflictError(privateStateId);
    }
    await view.set(privateStateId, entry.next);
    await journal.clear();
    log('settled-applied', { txId });
    return { status: 'applied', txId, privateState: entry.next, record };
  }

  async function recoverLocked(maxWaitMs?: number): Promise<RecoverOutcome<PS>> {
    const entry = await journal.read();
    if (entry === null) return { status: 'clean' };
    const txId = entry.txId ?? entry.txIds[0];
    const remaining = entry.deadline - now();
    // Past the deadline: one short last look, since the indexer may only now report it.
    const wait = Math.max(1, Math.min(remaining > 0 ? remaining : 5_000, maxWaitMs ?? Infinity, 2_147_483_647));
    log('recover-watch', { txId, phase: entry.phase, waitMs: wait });
    let record: any;
    try {
      record = await providers.publicDataProvider.watchForTxData(txId, { maxWaitMs: Math.floor(wait) });
    } catch (e: any) {
      if (e?.code === WATCH_TIMED_OUT && now() >= entry.deadline) {
        await journal.clear();
        log('settled-expired', { txId });
        return { status: 'expired', txIds: entry.txIds };
      }
      log('recover-still-pending', { txId, error: String(e?.message ?? e) });
      return { status: 'pending', entry, error: e?.code === WATCH_TIMED_OUT ? undefined : e };
    }
    return settle(entry, record);
  }

  async function ensureState(): Promise<void> {
    if ((await view.get(privateStateId)) !== null) return;
    if (!opts.regenerate) return; // the official call raises PrivateStateNotFoundError
    await view.set(privateStateId, await opts.regenerate());
    log('regenerated', {});
  }

  function outcomeToResult(out: RecoverOutcome<PS>, callTxData: any, cause: unknown): CallResult<PS> {
    if (out.status === 'applied') return { txId: out.txId, record: out.record, privateState: out.privateState, callTxData, recovered: true };
    if (out.status === 'failed') throw new CallFailedError(out.record, out.computedPrivateState);
    if (out.status === 'expired') throw new CallNotIncludedError(out.txIds);
    if (out.status === 'pending') throw new PendingCallError(out.entry, cause);
    throw new Error('journal vanished while a call was pending', { cause });
  }

  async function callLocked(circuitId: string, args: unknown[]): Promise<CallResult<PS>> {
    const earlier = await recoverLocked(opts.recoverWaitMs);
    if (earlier.status === 'pending') throw new PendingCallError(earlier.entry, earlier.error);
    await ensureState();

    const attempts = Math.max(1, opts.retry?.attempts ?? 1);
    for (let attempt = 1; ; attempt++) {
      let sent: JournalEntry<PS> | null = null;
      let callTxData: any;
      const prev = (await view.get(privateStateId)) as PS | null;
      const mp = providers.midnightProvider;
      const midnightProvider = {
        supportedEras: mp.supportedEras,
        submitTx: async (tx: unknown) => {
          const entry: JournalEntry<PS> = {
            v: 1,
            callId: randomId(),
            circuitId,
            phase: 'submitting',
            prev,
            next: callTxData.private.nextPrivateState,
            txIds: [...opts.identifiersOf(tx)],
            createdAt: now(),
            deadline: now() + ttlMs + graceMs,
          };
          await journal.write(entry); // nothing leaves unless this is stored
          sent = entry;
          const txId = await mp.submitTx(tx);
          sent = { ...entry, phase: 'submitted', txId };
          await journal.write(sent);
          log('submitted', { txId, circuitId });
          return txId;
        },
      };
      const wrapped = { ...providers, midnightProvider };
      try {
        callTxData = await deps.createUnprovenCallTx(wrapped, {
          compiledContract: opts.compiledContract,
          contractAddress,
          privateStateId,
          circuitId,
          args,
        });
        const record = await deps.submitTx(wrapped, { unprovenTx: callTxData.private.unprovenTx, circuitId });
        if (sent === null) throw new Error('submitTx returned without sending through the journaled provider');
        const out = await settle(sent, record);
        return { ...outcomeToResult(out, callTxData, undefined), recovered: false };
      } catch (e) {
        if (e instanceof CallFailedError || e instanceof StateConflictError) throw e;
        if (sent === null) {
          const retryable = opts.retry?.isRetryable?.(e) ?? true;
          if (attempt < attempts && retryable) {
            log('retry', { attempt, error: String((e as any)?.message ?? e) });
            await sleep(opts.retry!.delayMs * attempt);
            continue;
          }
          throw e; // nothing was sent: private state is untouched
        }
        log('interrupted-after-send', { error: String((e as any)?.message ?? e) });
        return outcomeToResult(await recoverLocked(opts.recoverWaitMs), callTxData, e);
      }
    }
  }

  return {
    /** Run one circuit through the official prove/balance/submit path with a journal around the send. */
    call: (circuitId: string, ...args: unknown[]) => lock(lockName, () => callLocked(circuitId, args)),
    /** Settle a call left pending by a reload/crash/disconnect. Run it on every app start. */
    recover: (o?: { maxWaitMs?: number }) => lock(lockName, () => recoverLocked(o?.maxWaitMs)),
    /** The undecided call, if any. */
    pending: () => journal.read(),
    /** Current stored private state. */
    get: () => view.get(privateStateId) as Promise<PS | null>,
    /** Official encrypted export of this contract's states; a pending journal entry travels with it. */
    exportBackup: (password: string) => lock(lockName, () => view.exportPrivateStates({ password })),
    /** Official import (overwrite), then settle anything pending that came with it. */
    importBackup: (data: unknown, password: string, o?: { maxWaitMs?: number }) =>
      lock(lockName, async () => {
        await view.importPrivateStates(data, { password, conflictStrategy: 'overwrite' });
        return recoverLocked(o?.maxWaitMs ?? 10_000);
      }),
    /** UNSAFE: forget a pending call without knowing its outcome. */
    abandonPending: () => lock(lockName, () => journal.clear()),
  };
}

export type DurablePrivateState<PS> = ReturnType<typeof durablePrivateState<PS>>;
