import type {
  PrivateStateProvider, PublicDataProvider, MidnightProvider, ContractPrivateStates,
  PrivateStateExport, ImportPrivateStatesResult,
} from '@midnightntwrk/midnight-js-types';
import { CallFailedError, PendingTransactionError, type Outcome } from './errors.ts';
import { Journal, isJournalId, type Entry } from './journal.ts';
import { captureWitnesses } from './witness.ts';

type Tx = Parameters<MidnightProvider['submitTx']>[0];
export type Probe = (e: { circuit: string; txId?: string }) => Promise<'applied' | 'not-applied' | undefined>;

export interface GuardOptions {
  /** The official provider (e.g. levelPrivateStateProvider). The journal is stored in it, so it is encrypted and exported with the states. */
  privateStateProvider: PrivateStateProvider<string, any>;
  publicDataProvider: Pick<PublicDataProvider, 'watchForTxData'>;
  contractAddress: string;
  /** Same value as `config.ttlSeconds` of the providers. Default 3600. */
  ttlSeconds?: number;
  /** Extra wait after the TTL before an unseen transaction counts as dead (clock skew). Default 300 s. */
  graceSeconds?: number;
  /** How long one chain lookup waits for a txId to show up. Default 3000 ms. */
  lookupMs?: number;
  /** Compute the tx id before submitting (e.g. from the ledger Transaction). Without it a lost submit is only settled by `probe` or the TTL. */
  identify?: (tx: Tx) => string;
  /** App-specific check of the public ledger ("is the counter at base+1?"). Used when no txId is known. */
  probe?: Probe;
  /** FailFallible: contract part failed but fees were paid. Default 'discard'. */
  onFailFallible?: 'apply' | 'discard';
  /** Rebuild a missing private state from keys (new device/profile without export). */
  derive?: (privateStateId: string) => unknown | null | Promise<unknown | null>;
  /** Serialise per private state id across tabs. Default: navigator.locks when present, else in-process only. */
  withLock?: <T>(name: string, fn: () => Promise<T>) => Promise<T>;
  now?: () => number;
  warn?: (msg: string) => void;
}

interface Active { id: string; entry: Entry; journal: Journal; capture(s: unknown): void }

export class PrivateStateGuard {
  private readonly o: Required<Pick<GuardOptions, 'ttlSeconds' | 'graceSeconds' | 'lookupMs' | 'onFailFallible'>> & GuardOptions;
  private readonly view: ContractPrivateStates<string, any>;
  private active?: Active;
  private chain: Promise<unknown> = Promise.resolve();

  constructor(options: GuardOptions) {
    this.o = { ttlSeconds: 3600, graceSeconds: 300, lookupMs: 3000, onFailFallible: 'discard', ...options };
    this.view = options.privateStateProvider.forContract(options.contractAddress);
  }
  private now = () => (this.o.now ?? Date.now)();
  private journal = (id: string) => new Journal(this.view, id);

  /** Wrap the witnesses given to the compiled contract. */
  witnesses = <W extends Record<string, (...a: any[]) => any>>(w: W): W =>
    captureWitnesses(w, (s) => this.active?.capture(s));

  /** Providers to hand to midnight-js: submit is journaled, reads are refused while an outcome is unknown. */
  providers = <P extends { privateStateProvider: any; midnightProvider: MidnightProvider }>(base: P): P => ({
    ...base,
    privateStateProvider: this.guardedProvider(base.privateStateProvider),
    midnightProvider: {
      supportedEras: base.midnightProvider.supportedEras,
      submitTx: async (tx: Tx) => {
        const a = this.active;
        if (!a) throw new Error('submitTx outside a guarded call: use guard.call / guard.wrapContract');
        a.entry.phase = 'submitting';
        a.entry.submittingAt = this.now();
        if (this.o.identify) a.entry.txId = this.o.identify(tx);
        await a.journal.writeEntry(a.entry); // write-ahead: before the network sees the tx
        const txId = await base.midnightProvider.submitTx(tx);
        a.entry.phase = 'submitted';
        a.entry.txId = String(txId);
        await a.journal.writeEntry(a.entry);
        return txId;
      },
    },
  });

  private guardedProvider(inner: PrivateStateProvider<string, any>): PrivateStateProvider<string, any> {
    return {
      ...inner,
      forContract: (addr: string) => {
        const v = inner.forContract(addr);
        if (addr.toLowerCase() !== this.o.contractAddress.toLowerCase()) return v;
        return {
          ...v,
          get: async (id: string) => {
            if (!isJournalId(id) && this.active?.id !== id) await this.assertResolved(id);
            return (await v.get(id)) ?? (isJournalId(id) ? null : await this.derived(id));
          },
        } as ContractPrivateStates<string, any>;
      },
    } as PrivateStateProvider<string, any>;
  }
  private async derived(id: string) {
    if (!this.o.derive) return null;
    const s = await this.o.derive(id);
    if (s != null) await this.view.set(id, s);
    return s ?? null;
  }
  private async assertResolved(id: string) {
    const e = await this.journal(id).readEntry();
    if (e && e.phase !== 'started') throw new PendingTransactionError(id);
  }

  /** Make every circuit of a deployed contract go through `call`. */
  wrapContract<C extends { callTx: object }>(contract: C, privateStateId: string, opts?: CallOptions): C {
    const callTx = new Proxy(contract.callTx as Record<string, (...a: any[]) => Promise<any>>, {
      get: (t, circuit: string) => (...args: unknown[]) => this.call(privateStateId, circuit, () => t[circuit]!(...args), opts),
    });
    return new Proxy(contract, { get: (t, k) => (k === 'callTx' ? callTx : (t as any)[k]) });
  }

  /** Run one circuit call under the journal. */
  async call<T>(privateStateId: string, circuit: string, run: () => Promise<T>, opts: CallOptions = {}): Promise<T> {
    const lock = this.o.withLock ?? defaultLock;
    const task = this.chain.then(() => lock(`psg:${this.o.contractAddress}:${privateStateId}`, () => this.callLocked(privateStateId, circuit, run, opts)));
    this.chain = task.catch(() => undefined);
    return task;
  }

  private async callLocked<T>(id: string, circuit: string, run: () => Promise<T>, opts: CallOptions): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const left = await this.recoverOne(id);
      if (left.outcome === 'pending') throw new PendingTransactionError(id, left.retryAfter, left.needsDecision);
      const journal = this.journal(id);
      const entry: Entry = {
        v: 1, seq: (await journal.head()) + 1, circuit, phase: 'started', pending: undefined,
        captured: false, startedAt: this.now(), ttlMs: this.o.ttlSeconds * 1000,
      };
      const active: Active = { id, entry, journal, capture: (s) => { entry.pending = s; entry.captured = true; } };
      await journal.writeEntry(entry);
      this.active = active;
      try {
        const result = await run();
        if (entry.captured && entry.phase !== 'started') {
          // Self-check: the official provider stored nextPrivateState; it must equal what the witnesses returned.
          const stored = await this.view.get(id);
          if (!sameValue(stored, entry.pending)) this.o.warn?.(`psg: stored state differs from witness capture for "${circuit}"`);
        }
        await journal.writeHead(entry.seq);
        await journal.dropEntry();
        return result;
      } catch (err) {
        this.active = undefined;
        const outcome = await this.settle(id, entry, true);
        if (outcome.outcome === 'discarded' && attempt < (opts.retries ?? 0) && (opts.retryOn?.(err) ?? true)) {
          await sleep((opts.backoffMs ?? 500) * 2 ** attempt);
          continue;
        }
        throw new CallFailedError(outcome.outcome, circuit, err);
      } finally {
        this.active = undefined;
      }
    }
  }

  /** Resolve leftovers of a previous page/process for one id. Safe to call any time. */
  async recoverOne(id: string): Promise<{ outcome: Outcome | 'clean'; retryAfter?: number; needsDecision?: boolean }> {
    const e = await this.journal(id).readEntry();
    if (!e) return { outcome: 'clean' };
    return this.settle(id, e, false);
  }
  /** Resolve leftovers for the given ids (call at page start). */
  async recover(ids: string[]) {
    return Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await this.chainRecover(id)] as const)));
  }
  private chainRecover(id: string) {
    const lock = this.o.withLock ?? defaultLock;
    const t = this.chain.then(() => lock(`psg:${this.o.contractAddress}:${id}`, () => this.recoverOne(id)));
    this.chain = t.catch(() => undefined);
    return t;
  }

  private async settle(id: string, e: Entry, live: boolean): Promise<{ outcome: Outcome; retryAfter?: number; needsDecision?: boolean }> {
    const j = this.journal(id);
    const finish = async (apply: boolean): Promise<{ outcome: Outcome }> => {
      if (apply && e.captured && (await j.head()) < e.seq) await this.view.set(id, e.pending);
      if (apply) await j.writeHead(Math.max(e.seq, await j.head()));
      await j.dropEntry();
      return { outcome: apply ? 'applied' : 'discarded' };
    };
    if ((await j.head()) >= e.seq) return finish(false); // already folded in
    if (e.phase === 'started') return finish(false); // nothing was ever handed to the network
    if (e.txId) {
      try {
        const rec: any = await this.o.publicDataProvider.watchForTxData(e.txId as any, { maxWaitMs: this.o.lookupMs });
        if (rec.status === 'SucceedEntirely') return finish(true);
        if (rec.status === 'FailFallible' && this.o.onFailFallible === 'apply') return finish(true);
        return finish(false);
      } catch (err: any) {
        if (err?.name !== 'WatchTimeoutError' && err?.code !== 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT') {
          if (live) return { outcome: 'pending' }; // indexer unreachable: do not guess
          throw err;
        }
      }
    }
    const verdict = await this.o.probe?.({ circuit: e.circuit, txId: e.txId });
    if (verdict === 'applied') return finish(true);
    if (verdict === 'not-applied') return finish(false);
    // Without a tx id we cannot tell "never sent" from "sent and landed": only probe or a person can decide.
    if (!e.txId) return { outcome: 'pending', needsDecision: true };
    const deadline = (e.submittingAt ?? e.startedAt) + e.ttlMs + this.o.graceSeconds * 1000;
    if (this.now() > deadline) return finish(false); // id known, not on chain, TTL passed: it can no longer land
    return { outcome: 'pending', retryAfter: deadline };
  }

  /** The person (or app) decides an entry that has no tx id and no probe verdict. */
  async resolveManually(id: string, verdict: 'applied' | 'discarded'): Promise<void> {
    const j = this.journal(id);
    const e = await j.readEntry();
    if (!e) return;
    if (verdict === 'applied' && e.captured && (await j.head()) < e.seq) await this.view.set(id, e.pending);
    if (verdict === 'applied') await j.writeHead(Math.max(e.seq, await j.head()));
    await j.dropEntry();
  }
  /** Entries still waiting, for UI display. */
  async pending(id: string) { return this.journal(id).readEntry(); }

  /** Encrypted backup for another device/profile. Includes the journal, so a pending call travels too. */
  exportAll = (password?: string): Promise<PrivateStateExport> => this.view.exportPrivateStates(password ? { password } : undefined);
  /** Import, then resolve pending entries against the chain. Existing local states are kept unless `overwrite`. */
  async importAll(data: PrivateStateExport, ids: string[], o: { password?: string; overwrite?: boolean } = {}): Promise<ImportPrivateStatesResult> {
    const r = await this.view.importPrivateStates(data, { password: o.password, conflictStrategy: o.overwrite ? 'overwrite' : 'skip' });
    await this.recover(ids);
    return r;
  }
}

export interface CallOptions { retries?: number; backoffMs?: number; retryOn?: (err: unknown) => boolean }

const tails = new Map<string, Promise<unknown>>();
async function defaultLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const nav = (globalThis as any).navigator;
  if (nav?.locks?.request) return nav.locks.request(name, fn);
  const prev = tails.get(name) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  tails.set(name, run.catch(() => undefined));
  return run;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function sameValue(a: unknown, b: unknown): boolean {
  const norm = (_: string, v: unknown) => typeof v === 'bigint' ? `${v}n` : v instanceof Uint8Array ? `u8:${Array.from(v).join(',')}` : v;
  try { return JSON.stringify(a, norm) === JSON.stringify(b, norm); } catch { return true; }
}
