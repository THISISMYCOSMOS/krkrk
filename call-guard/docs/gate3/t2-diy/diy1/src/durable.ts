// durablePrivateState: run every circuit call through a write-ahead journal so
// the DApp's private state survives reload, cut connections, a crash right
// after submit, and a move to another device/profile.
//
// Built only from official midnight-js 6.x pieces: createUnprovenCallTx,
// submitTxAsync, PublicDataProvider.watchForTxData, the PrivateStateProvider
// (Level) for storage, exportPrivateStates/importPrivateStates and
// exportSigningKeys/importSigningKeys for the device move, and TxFailedError.

import {
  createUnprovenCallTx as realCreateUnprovenCallTx,
  submitTxAsync as realSubmitTxAsync,
  TxFailedError,
} from '@midnightntwrk/midnight-js-contracts';
import { Transaction } from '@midnightntwrk/midnight-js-protocol/v9';
import {
  LedgerTransaction,
  SucceedEntirely,
  WatchTimeoutError,
  type FinalizedTx,
  type FinalizedTxRead,
  type ImportPrivateStatesOptions,
  type MidnightProvider,
  type MidnightProviders,
  type PrivateStateExport,
  type SigningKeyExport,
} from '@midnightntwrk/midnight-js-types';

import { Journal, fromHex, toHex, type JournalRecord } from './journal.ts';
import { defaultLock, type LockFn } from './lock.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface DurableDeps {
  createUnprovenCallTx: (providers: any, options: any) => Promise<any>;
  submitTxAsync: (providers: any, options: any) => Promise<string>;
  /** Identifiers of a finalized tx; the first is what submitTx returns as txId. */
  identifiersOf: (tx: FinalizedTx) => string[];
}

export const defaultIdentifiersOf = (tx: FinalizedTx): string[] => {
  if (tx.era !== 'v9') throw new Error(`durable-state: identifiers only computed for v9 txs, got ${tx.era}`);
  return (tx as any).deserialize({ v9: Transaction }).identifiers() as string[];
};

export interface DurableOptions<PS> {
  readonly providers: MidnightProviders<any, string, PS>;
  readonly compiledContract: unknown;
  readonly contractAddress: string;
  readonly privateStateId: string;
  /** How long call() waits for finalization before giving up with PendingTxError. Default 10 min. */
  readonly watchTimeoutMs?: number;
  /** How long recover() polls the indexer per attempt. Default 15 s. */
  readonly recoveryWaitMs?: number;
  /** Extra time after the tx TTL before a never-seen tx is declared dead. Default 2 min. */
  readonly graceMs?: number;
  /** If set, used to rebuild the private state when none is stored (e.g. derive from keys). */
  readonly regenerate?: () => PS | Promise<PS>;
  readonly lock?: LockFn;
  readonly now?: () => number;
  readonly deps?: Partial<DurableDeps>;
  readonly onEvent?: (event: string, detail?: Record<string, unknown>) => void;
  /**
   * True if a submitTx error proves the node refused the tx (so it is not in any pool).
   * Only consulted for the first submission of a call; default: TransactionInvalidError / '1010'.
   */
  readonly isDefinitiveRejection?: (error: unknown) => boolean;
}

export const defaultIsDefinitiveRejection = (error: unknown): boolean => {
  for (let e: unknown = error, depth = 0; e instanceof Error && depth < 8; e = e.cause, depth++) {
    if (e.name === 'TransactionInvalidError' || /1010: Invalid Transaction/.test(e.message)) return true;
  }
  return false;
};

export type CallOutcome<PS> = {
  readonly status: 'applied';
  readonly txId: string;
  readonly record: FinalizedTxRead;
  readonly privateState: PS;
};

export type RecoveryOutcome<PS> =
  | { readonly status: 'clean' }
  | { readonly status: 'regenerated'; readonly privateState: PS }
  | { readonly status: 'discarded-unsubmitted' }
  | CallOutcome<PS>
  | { readonly status: 'failed'; readonly txId: string; readonly record: FinalizedTxRead; readonly privateState: PS }
  | { readonly status: 'expired'; readonly txIds: readonly string[] }
  | { readonly status: 'pending'; readonly txIds: readonly string[]; readonly deadline: number };

/** A tx was (possibly) submitted but its fate is not known yet. State is unchanged; call recover() later. */
export class PendingTxError extends Error {
  readonly txIds: readonly string[];
  readonly deadline: number;
  constructor(txIds: readonly string[], deadline: number, cause?: unknown) {
    super(`durable-state: transaction ${txIds[0] ?? '(unknown id)'} still pending; private state unchanged until it settles`, { cause });
    this.name = 'PendingTxError';
    this.txIds = txIds;
    this.deadline = deadline;
  }
}

/** The tx never appeared on chain before its TTL passed. State is unchanged. */
export class TxExpiredError extends Error {
  readonly txIds: readonly string[];
  constructor(txIds: readonly string[]) {
    super(`durable-state: transaction ${txIds[0] ?? '(unknown id)'} expired without being included; private state unchanged`);
    this.name = 'TxExpiredError';
    this.txIds = txIds;
  }
}

export class MissingPrivateStateError extends Error {
  constructor(privateStateId: string) {
    super(`durable-state: no private state stored under '${privateStateId}' (import a backup or pass regenerate)`);
    this.name = 'MissingPrivateStateError';
  }
}

export interface DurableBackup {
  readonly format: 'durable-private-state-backup';
  readonly v: 1;
  readonly contractAddress: string;
  readonly privateStateId: string;
  readonly states: PrivateStateExport;
  readonly signingKeys: SigningKeyExport | null;
}

export interface DurablePrivateState<PS> {
  /** Call a circuit; returns once the private state is stored to match the chain. */
  call(circuitId: string, ...args: unknown[]): Promise<CallOutcome<PS>>;
  /** Resolve a journal left by a reload/crash/cut. Call on app start. */
  recover(options?: { waitMs?: number }): Promise<RecoveryOutcome<PS>>;
  /** The committed private state (never a speculative one). */
  getState(): Promise<PS | null>;
  /** The open journal record, if a call is in flight or unresolved. */
  pending(): Promise<JournalRecord<PS> | null>;
  /** Encrypted backup of this contract's states + journal + signing keys, for another device. */
  exportBackup(password: string): Promise<DurableBackup>;
  /** Restore a backup on this device, then resolve any journal it carried. */
  importBackup(
    backup: DurableBackup,
    password: string,
    options?: { conflictStrategy?: ImportPrivateStatesOptions['conflictStrategy'] },
  ): Promise<RecoveryOutcome<PS>>;
}

const isWatchTimeout = (e: unknown): boolean =>
  e instanceof WatchTimeoutError || (e instanceof Error && e.name === 'WatchTimeoutError');

export function durablePrivateState<PS>(opts: DurableOptions<PS>): DurablePrivateState<PS> {
  const { providers, contractAddress, privateStateId, compiledContract } = opts;
  const deps: DurableDeps = {
    createUnprovenCallTx: realCreateUnprovenCallTx as DurableDeps['createUnprovenCallTx'],
    submitTxAsync: realSubmitTxAsync as DurableDeps['submitTxAsync'],
    identifiersOf: defaultIdentifiersOf,
    ...opts.deps,
  };
  const now = opts.now ?? Date.now;
  const lock = opts.lock ?? defaultLock();
  const watchTimeoutMs = opts.watchTimeoutMs ?? 600_000;
  const recoveryWaitMs = opts.recoveryWaitMs ?? 15_000;
  const graceMs = opts.graceMs ?? 120_000;
  const emit = opts.onEvent ?? (() => undefined);
  const isDefinitiveRejection = opts.isDefinitiveRejection ?? defaultIsDefinitiveRejection;
  const psp = providers.privateStateProvider;
  const view = psp.forContract(contractAddress);
  const journal = new Journal<PS>(view as any, privateStateId);
  const lockName = `durable-private-state:${view.contractAddress}:${privateStateId}`;
  const ttlMs = () => providers.config.ttlSeconds * 1000;

  // midnightProvider whose submitTx first records the finalized tx in the journal.
  const journalingMidnightProvider = (mp: MidnightProvider): MidnightProvider =>
    new Proxy(mp, {
      get(target, prop) {
        if (prop === 'submitTx') {
          return async (tx: FinalizedTx) => {
            let txIds: string[] | undefined;
            try {
              txIds = deps.identifiersOf(tx);
            } catch (e) {
              emit('identifiers-unavailable', { error: String(e) });
            }
            await journal.update({
              phase: 'submitting',
              txIds,
              txEra: tx.era,
              txHex: toHex(tx.serialize()),
              deadline: now() + ttlMs(),
              submitAttempts: 1,
            });
            emit('submitting', { txIds });
            return target.submitTx(tx);
          };
        }
        const v = Reflect.get(target, prop, target);
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });

  const resubmit = async (rec: JournalRecord<PS>): Promise<JournalRecord<PS>> => {
    if (rec.txHex === undefined || rec.txEra === undefined) return rec;
    try {
      const tx = LedgerTransaction.fromBytes(rec.txEra as 'v9', 'Finalized', fromHex(rec.txHex));
      const id = await providers.midnightProvider.submitTx(tx);
      emit('resubmitted', { txId: id });
      const txIds = rec.txIds && rec.txIds.length > 0 ? rec.txIds : [id];
      return await journal.update({ txIds, submitAttempts: (rec.submitAttempts ?? 1) + 1 });
    } catch (e) {
      // Already in the pool / already included / node unreachable: all fine, keep watching.
      emit('resubmit-rejected', { error: String(e).slice(0, 200) });
      return journal.update({ submitAttempts: (rec.submitAttempts ?? 1) + 1 });
    }
  };

  // Look the tx up on chain and make local state match. Never leaves a speculative state stored.
  const settle = async (rec0: JournalRecord<PS>, waitMs: number): Promise<RecoveryOutcome<PS>> => {
    let rec = rec0;
    if (rec.phase === 'prepared') {
      await journal.clear();
      emit('discarded-unsubmitted');
      return { status: 'discarded-unsubmitted' };
    }
    if ((rec.txIds?.length ?? 0) === 0) rec = await resubmit(rec);
    const txIds = rec.txIds ?? [];
    // A tx has one identifier per segment; look for any of them.
    let record: FinalizedTxRead | null = null;
    if (txIds.length > 0) {
      const maxWaitMs = Math.max(1, Math.floor(waitMs));
      try {
        record = await Promise.any(txIds.map((id) => providers.publicDataProvider.watchForTxData(id, { maxWaitMs })));
      } catch (e) {
        const errors = e instanceof AggregateError ? e.errors : [e];
        const other = errors.find((x) => !isWatchTimeout(x));
        if (other !== undefined) throw other; // indexer down etc.: journal stays, caller retries
      }
    }
    if (record !== null) {
      if (record.status === SucceedEntirely) {
        await view.set(privateStateId, rec.nextState);
        await journal.clear();
        emit('applied', { txId: txIds[0] });
        return { status: 'applied', txId: txIds[0]!, record, privateState: rec.nextState };
      }
      await journal.clear();
      emit('failed', { txId: txIds[0], status: record.status });
      return { status: 'failed', txId: txIds[0]!, record, privateState: rec.nextState };
    }
    if (now() > rec.deadline + graceMs) {
      await journal.clear();
      emit('expired', { txIds });
      return { status: 'expired', txIds };
    }
    await resubmit(rec); // retry: same bytes, same identifiers, so it cannot double-apply
    return { status: 'pending', txIds, deadline: rec.deadline };
  };

  const ensureState = async (): Promise<RecoveryOutcome<PS> | null> => {
    if ((await view.get(privateStateId)) !== null || opts.regenerate === undefined) return null;
    const privateState = await opts.regenerate();
    await view.set(privateStateId, privateState);
    emit('regenerated');
    return { status: 'regenerated', privateState };
  };

  const recoverLocked = async (waitMs: number): Promise<RecoveryOutcome<PS>> => {
    const rec = await journal.read();
    if (rec === null) return (await ensureState()) ?? { status: 'clean' };
    return settle(rec, waitMs);
  };

  const outcomeToCallResult = (o: RecoveryOutcome<PS>, circuitId: string, cause?: unknown): CallOutcome<PS> => {
    switch (o.status) {
      case 'applied':
        return o;
      case 'failed':
        throw new TxFailedError('call', o.record, { circuitId, contractAddress, privateState: o.privateState });
      case 'expired':
        throw new TxExpiredError(o.txIds);
      case 'pending':
        throw new PendingTxError(o.txIds, o.deadline, cause);
      default:
        throw new Error(`durable-state: unexpected outcome ${o.status}`, { cause });
    }
  };

  const call = (circuitId: string, ...args: unknown[]): Promise<CallOutcome<PS>> =>
    lock(lockName, async () => {
      // An earlier call from a previous page load / crash must be resolved first,
      // or this call would be computed from a state the chain may not agree with.
      const before = await recoverLocked(recoveryWaitMs);
      if (before.status === 'pending') throw new PendingTxError(before.txIds, before.deadline);

      const prevState = (await view.get(privateStateId)) as PS | null;
      if (prevState === null) throw new MissingPrivateStateError(privateStateId);

      const unproven = await deps.createUnprovenCallTx(providers, {
        compiledContract,
        contractAddress,
        circuitId,
        args,
        privateStateId,
      });
      const nextState = unproven.private.nextPrivateState as PS;
      await journal.write({
        v: 1,
        phase: 'prepared',
        circuitId,
        prevState,
        nextState,
        createdAt: now(),
        deadline: now() + ttlMs(),
      });
      emit('prepared', { circuitId });

      const wrapped = { ...providers, midnightProvider: journalingMidnightProvider(providers.midnightProvider) };
      let txId: string;
      try {
        txId = await deps.submitTxAsync(wrapped, { unprovenTx: unproven.private.unprovenTx, circuitId });
      } catch (e) {
        const rec = await journal.read();
        if (rec === null || rec.phase === 'prepared') {
          // Failed while proving/balancing: nothing reached the node.
          await journal.clear();
          throw e;
        }
        if (rec.phase === 'submitting' && (rec.submitAttempts ?? 1) === 1 && isDefinitiveRejection(e)) {
          // First and only submission, refused by the node: it is in no pool and cannot land.
          await journal.clear();
          emit('rejected-by-node', { error: String(e).slice(0, 200) });
          throw e;
        }
        // Failed in/after submitTx (cut connection etc.): the node may or may not have it. Find out.
        emit('submit-error', { error: String(e).slice(0, 200) });
        return outcomeToCallResult(await settle(rec, recoveryWaitMs), circuitId, e);
      }
      const rec = await journal.read();
      const txIds = rec?.txIds && rec.txIds.length > 0 ? rec.txIds : [txId];
      const submitted = await journal.update({ phase: 'submitted', txIds: [txId, ...txIds.filter((i) => i !== txId)] });
      emit('submitted', { txId });
      return outcomeToCallResult(await settle(submitted, watchTimeoutMs), circuitId);
    });

  return {
    call,
    recover: (o) => lock(lockName, () => recoverLocked(o?.waitMs ?? recoveryWaitMs)),
    getState: async () => (await view.get(privateStateId)) as PS | null,
    pending: () => journal.read(),
    exportBackup: async (password) => {
      const states = await view.exportPrivateStates({ password });
      let signingKeys: SigningKeyExport | null = null;
      try {
        signingKeys = await psp.exportSigningKeys({ password });
      } catch (e) {
        emit('no-signing-keys', { error: String(e).slice(0, 120) });
      }
      return { format: 'durable-private-state-backup', v: 1, contractAddress: view.contractAddress, privateStateId, states, signingKeys };
    },
    importBackup: (backup, password, o) =>
      lock(lockName, async () => {
        if (backup.format !== 'durable-private-state-backup' || backup.v !== 1) throw new Error('durable-state: not a backup');
        if (backup.contractAddress.toLowerCase() !== view.contractAddress || backup.privateStateId !== privateStateId) {
          throw new Error('durable-state: backup is for another contract or private state id');
        }
        await view.importPrivateStates(backup.states, { password, conflictStrategy: o?.conflictStrategy ?? 'error' });
        if (backup.signingKeys) await psp.importSigningKeys(backup.signingKeys, { password, conflictStrategy: 'skip' });
        emit('imported');
        return recoverLocked(recoveryWaitMs);
      }),
  };
}
