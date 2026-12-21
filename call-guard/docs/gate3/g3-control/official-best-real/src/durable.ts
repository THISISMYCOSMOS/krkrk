import { createUnprovenCallTx, submitTxAsync, TxFailedError } from '@midnightntwrk/midnight-js-contracts';
import {
  FailFallible,
  LedgerTransaction,
  SucceedEntirely,
  type ContractPrivateStates,
  type FinalizedTx,
  type FinalizedTxRead,
  type MidnightProvider,
  type MidnightProviders,
  type PublicDataProvider,
} from '@midnightntwrk/midnight-js-types';
import { Transaction } from '@midnightntwrk/midnight-js-protocol/v9';
import { withLock } from './lock.ts';
import type {
  DurableCallOptions,
  DurableCallResult,
  DurableOptions,
  PendingCall,
  Pipeline,
  RecoveryOutcome,
} from './types.ts';

export const PENDING_SUFFIX = '::durable-pending';
export const pendingId = (privateStateId: string): string => `${privateStateId}${PENDING_SUFFIX}`;

const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string): Uint8Array => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));

export const officialPipeline: Pipeline = {
  async build(providers, options) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const data = await createUnprovenCallTx(providers as any, options as any);
    return {
      unprovenTx: data.private.unprovenTx,
      nextPrivateState: data.private.nextPrivateState,
      result: data.private.result,
    };
  },
  submit: (providers, unprovenTx, circuitId) => submitTxAsync(providers, { unprovenTx, circuitId }),
  txIds: (tx) => (tx.deserialize({ v9: Transaction }) as { identifiers(): string[] }).identifiers(),
  encode: (tx) => ({ era: tx.era, hex: toHex(tx.serialize()) }),
  decode: (s) => LedgerTransaction.fromBytes(s.era as 'v9', 'Finalized', fromHex(s.hex)),
};

/** A call that may or may not be on chain; its private state is kept until that is known. */
export class PendingCallError extends Error {
  readonly txIds: readonly string[];
  readonly deadline: number;
  constructor(message: string, txIds: readonly string[], deadline: number, options?: ErrorOptions) {
    super(message, options);
    this.name = 'PendingCallError';
    this.txIds = txIds;
    this.deadline = deadline;
  }
}

const isWatchTimeout = (e: unknown): boolean =>
  (e as { code?: string } | null)?.code === 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT' ||
  (e as { name?: string } | null)?.name === 'WatchTimeoutError';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function watch(pdp: PublicDataProvider, txId: string, maxWaitMs?: number): Promise<FinalizedTxRead | null> {
  try {
    if (maxWaitMs === undefined) return await pdp.watchForTxData(txId);
    return await pdp.watchForTxData(txId, { maxWaitMs: Math.max(1, Math.min(Math.round(maxWaitMs), 2_147_483_647)) });
  } catch (e) {
    if (isWatchTimeout(e)) return null;
    throw e;
  }
}

export type DurablePrivateState = ReturnType<typeof createDurablePrivateState>;

/**
 * Wraps the official providers so that every circuit call keeps its private state across a page
 * reload, a cut connection, a crash right after submitting, and a move to another device.
 */
export function createDurablePrivateState(providers: MidnightProviders, options: DurableOptions = {}) {
  const pipe: Pipeline = { ...officialPipeline, ...options.pipeline };
  const now = options.now ?? Date.now;
  const skew = options.clockSkewMs ?? 120_000;
  const recoverWaitMs = options.recoverWaitMs ?? 15_000;
  const retry = options.retry ?? { attempts: 3, waitMs: 30_000 };
  const lock = options.lock ?? withLock;
  const step = async (s: Parameters<NonNullable<DurableOptions['onStep']>>[0]) => options.onStep?.(s);
  const psp = providers.privateStateProvider;
  const view = (addr: string): ContractPrivateStates<string, unknown> => psp.forContract(addr);
  const lockName = (addr: string, psid: string) => `durable-private-state:${addr.toLowerCase()}:${psid}`;

  async function settle(cps: ContractPrivateStates<string, unknown>, psid: string, rec: PendingCall, record: FinalizedTxRead): Promise<RecoveryOutcome> {
    const ok = record.status === SucceedEntirely || (record.status === FailFallible && options.onFailFallible === 'apply');
    if (ok) {
      await step('beforeApply');
      await cps.set(psid, rec.nextPrivateState);
    }
    await cps.remove(pendingId(psid));
    return ok ? { kind: 'applied', txId: record.txId, record } : { kind: 'failed', txId: record.txId, record };
  }

  async function findOnChain(rec: PendingCall, maxWaitMs: number): Promise<FinalizedTxRead | null> {
    const id = rec.txIds[0];
    return id === undefined ? null : watch(providers.publicDataProvider, id, maxWaitMs);
  }

  /** Resubmit the identical finalized bytes (never a rebuilt transaction) and watch, `attempts` times. */
  async function resubmitAndWatch(rec: PendingCall, totalMs: number, attempts: number): Promise<FinalizedTxRead | null> {
    const end = Math.min(now() + totalMs, rec.deadline);
    for (let i = 0; i < Math.max(1, attempts); i++) {
      if (rec.tx) {
        try {
          await providers.midnightProvider.submitTx(pipe.decode(rec.tx));
        } catch {
          // Already in the pool or on chain, or the node is unreachable: the watch below decides.
        }
      }
      const left = end - now();
      if (left <= 0) break;
      const found = await findOnChain(rec, Math.max(1, left / (Math.max(1, attempts) - i)));
      if (found) return found;
    }
    return null;
  }

  /** True only when the chain, as the indexer has seen it, is past the deadline. */
  async function pastDeadline(deadline: number): Promise<boolean> {
    if (now() < deadline) return false;
    if (!options.indexedChainTime) return true;
    const t = await options.indexedChainTime().catch(() => null);
    return t !== null && t >= deadline;
  }

  async function recoverLocked(addr: string, psid: string, waitMs: number): Promise<RecoveryOutcome> {
    const cps = view(addr);
    const rec = (await cps.get(pendingId(psid))) as PendingCall | null;
    if (!rec) return { kind: 'none' };
    if (rec.phase === 'prepared') {
      // Written before the transaction could reach the node, and replaced before it does: never sent.
      await cps.remove(pendingId(psid));
      return { kind: 'unsent' };
    }
    const seen = (await findOnChain(rec, Math.min(waitMs, 5_000))) ??
      (now() < rec.deadline ? await resubmitAndWatch(rec, waitMs, retry.attempts) : null);
    if (seen) return settle(cps, psid, rec, seen);
    if (await pastDeadline(rec.deadline)) {
      await cps.remove(pendingId(psid));
      return { kind: 'expired', txIds: rec.txIds };
    }
    return { kind: 'pending', txIds: rec.txIds, deadline: rec.deadline };
  }

  /** Settle a call left over from a reload, crash or another device. Safe to call at every start-up. */
  function recover(contractAddress: string, privateStateId: string, opts: { waitMs?: number } = {}) {
    return lock(lockName(contractAddress, privateStateId), () =>
      recoverLocked(contractAddress, privateStateId, opts.waitMs ?? recoverWaitMs),
    );
  }

  async function pending(contractAddress: string, privateStateId: string): Promise<PendingCall | null> {
    return (await view(contractAddress).get(pendingId(privateStateId))) as PendingCall | null;
  }

  /** Make sure a private state exists here, regenerating it from keys when the app can. */
  async function ensure(contractAddress: string, privateStateId: string): Promise<boolean> {
    const cps = view(contractAddress);
    if ((await cps.get(privateStateId)) !== null) return true;
    const regenerated = options.regenerate ? await options.regenerate(contractAddress, privateStateId) : null;
    if (regenerated === null || regenerated === undefined) return false;
    await cps.set(privateStateId, regenerated);
    return true;
  }

  /** One circuit call, journaled. Drop-in for `submitCallTx(providers, options)`. */
  function call(callOptions: DurableCallOptions): Promise<DurableCallResult> {
    const { contractAddress: addr, privateStateId: psid, circuitId } = callOptions;
    return lock(lockName(addr, psid), async () => {
      const recovered = await recoverLocked(addr, psid, recoverWaitMs);
      if (recovered.kind === 'pending') {
        throw new PendingCallError(
          `An earlier ${circuitId} call is not yet known to be on chain or not; private state is kept until it is.`,
          recovered.txIds,
          recovered.deadline,
        );
      }
      await ensure(addr, psid);
      const cps = view(addr);
      const built = await pipe.build(providers, callOptions);
      const ttlMs = (providers.config?.ttlSeconds ?? 3600) * 1000;
      const prepared: PendingCall = {
        v: 1,
        circuitId,
        phase: 'prepared',
        nextPrivateState: built.nextPrivateState,
        createdAt: now(),
        deadline: now() + ttlMs + skew,
        txIds: [],
      };
      await cps.set(pendingId(psid), prepared);
      await step('afterPrepared');

      let sent: PendingCall | null = null;
      const inner = providers.midnightProvider;
      const journaled: MidnightProvider = {
        supportedEras: inner.supportedEras,
        async submitTx(tx: FinalizedTx) {
          // Deadline counted from now: proving and balancing (where TTLs are set) are already done.
          sent = { ...prepared, phase: 'sent', deadline: now() + ttlMs + skew, txIds: pipe.txIds(tx), tx: pipe.encode(tx) };
          await cps.set(pendingId(psid), sent); // durable before the node can see the transaction
          await step('beforeSend');
          const id = await inner.submitTx(tx);
          if (sent.txIds[0] !== id) {
            sent = { ...sent, txIds: [id, ...sent.txIds.filter((x) => x !== id)] };
            await cps.set(pendingId(psid), sent);
          }
          await step('afterSend');
          return id;
        },
      };

      let txId: string;
      try {
        txId = await pipe.submit({ ...providers, midnightProvider: journaled }, built.unprovenTx, circuitId);
      } catch (e) {
        if (sent === null) {
          await cps.remove(pendingId(psid)); // failed before the node could see it: nothing changed
          throw e;
        }
        // The node may or may not have it (cut connection, lost reply): never rebuild, resubmit the same bytes.
        const rec = sent as PendingCall;
        const seen = (await findOnChain(rec, 2_000)) ?? (await resubmitAndWatch(rec, retry.waitMs, retry.attempts));
        if (!seen) {
          throw new PendingCallError(`${circuitId}: submission outcome unknown; kept for recovery.`, rec.txIds, rec.deadline, { cause: e });
        }
        return finish(cps, psid, rec, seen, built.result, recovered, circuitId);
      }

      const rec = sent ?? prepared;
      const record = await watch(providers.publicDataProvider, txId, options.watchMs);
      if (!record) {
        throw new PendingCallError(`${circuitId}: ${txId} not final within ${options.watchMs} ms; kept for recovery.`, rec.txIds, rec.deadline);
      }
      return finish(cps, psid, rec, record, built.result, recovered, circuitId);
    });
  }

  async function finish(
    cps: ContractPrivateStates<string, unknown>,
    psid: string,
    rec: PendingCall,
    record: FinalizedTxRead,
    result: unknown,
    recovered: RecoveryOutcome,
    circuitId: string,
  ): Promise<DurableCallResult> {
    const out = await settle(cps, psid, rec, record);
    if (out.kind !== 'applied') {
      throw new TxFailedError('call', record, { circuitId, privateState: rec.nextPrivateState });
    }
    return { txId: record.txId, record, result, recovered };
  }

  /**
   * A `callTx`-shaped object: `durable.callTx(opts).increment()` runs `call` for that circuit, so an app
   * that used `found.callTx.<circuit>(...)` keeps its call sites.
   */
  function callTx(base: Omit<DurableCallOptions, 'circuitId' | 'args'>): Record<string, (...args: unknown[]) => Promise<DurableCallResult>> {
    return new Proxy({}, {
      get: (_t, circuitId) =>
        typeof circuitId === 'string' ? (...args: unknown[]) => call({ ...base, circuitId, args }) : undefined,
    });
  }

  return { call, callTx, recover, pending, ensure };
}
