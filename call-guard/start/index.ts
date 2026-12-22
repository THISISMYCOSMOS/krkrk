// @proof-kit/call-guard/start: the beginner's path for a browser DApp. One function, no choices:
//   const cg = await startCallGuard({ providers, name: 'my-dapp', indexerUri });
//   const voting = await cg.join({ contractAddress, privateStateId: 'voter', compiledContract });
//   if (voting.ok) { const r = await voting.contract.callTx.vote(choice); if (!r.ok) show(r.advice.text); }
//   else show(voting.advice.text);
// It wires the pieces this package already has, through their public entry points only (./browser and ./vault):
//   - vault (createVault) as providers.privateStateProvider: the official Level store, Web Locks between tabs,
//     signing keys kept with the state (signingKeys 'include': findDeployedContract / deployContract write one);
//   - a device secret (vault deviceSecret) as the store and journal password: no password prompt, but no protection
//     against code or people on this device (docs/START.md says so);
//   - the guard (createCallGuard, ./browser) on an IndexedDB journal, scope = scopeNow = the wallet's coin public key;
//   - N1 by default: join() opens the stored state and never makes a fresh one; joinAsNew() is the only way to create;
//   - recover() at start, then guard.watch() keeps settling open calls; navigator.storage.persist() is asked for once.
// Every result a person may see carries exactly one default recommendation (Advice, start/advice.ts).
import { createCallGuard, IndexedDbJournalStore, type CallResult, type ChainReader, type JournalStore, type Liveness, type Sdk, type SettleResult, type Outcome } from '../src/browser.ts';
import { createVault, deviceSecret, VaultStateMissingError, VaultStateExistsError, VaultForeignNetworkError, type Vault, type LockManagerLike } from '../vault/index.ts';
import { adviceForError, adviceForOutcome, detailOf, textOf, type Advice, type AdviceCode, type CallStatus, type Lang } from './advice.ts';

export type { Advice, AdviceCode, CallStatus, Lang } from './advice.ts';

export interface StartOptions {
  /** The midnight-js providers the DApp already builds. Its privateStateProvider is replaced by the vault. */
  providers: any;
  /** A short name for this DApp's stores on this device (IndexedDB database names start with it). */
  name: string;
  /** Indexer GraphQL v4 URL, the http one (as given to indexerPublicDataProvider). */
  indexerUri: string;
  /** Called whenever the open calls' state changes (from the built-in watch). */
  onChange?: (recoveries: Recovery[]) => void;
  /** Language of Advice.text. Default: 'ko' when navigator.language starts with ko, else 'en'. */
  lang?: Lang;
}

/**
 * Not for a browser DApp: what tests, the lab or a Node script put in place of the browser's own pieces. Every field is
 * optional; leaving all of them out is the start path.
 */
export interface StartEnvironment {
  journal?: JournalStore;
  liveness?: Liveness;
  locks?: LockManagerLike;
  levelFactory?: (name: string) => any;
  password?: () => string | Promise<string>;
  chain?: ChainReader & { anchor?: () => Promise<{ height: number; blockHash: string; chainTime: string }> };
  sdk?: Sdk;
  /** findDeployedContract (default: @midnightntwrk/midnight-js-contracts). */
  find?: (providers: any, options: any) => Promise<any>;
  timing?: { waitMs?: number; pollMs?: number; ttlMarginMs?: number; watchMinMs?: number; refusedSettleMs?: number };
}

/** One open call after recovery, with its one recommendation. */
export interface Recovery {
  key: string; circuitId?: string; outcome: Outcome; detail: string;
  /** Why, machine-readable (SettleReason), when the guard gave one: e.g. 'double-landing', 'refused-until-ttl', 'resent'. */
  reason?: string;
  /** Safe to start the same request again (after dropped; S8: a refused call still in its slot, through this start path only). */
  sendAgain: boolean;
  advice: Advice;
  /**
   * Only with advice 'refused-landed' (a request the wallet said it refused got onto the chain after all): the person has
   * seen it. Until then it is shown again at every start and the next call on this private state is not sent, once
   * ('already-done'): nothing is done twice when an app never calls this. Never throws.
   */
  acknowledge?: () => Promise<void>;
}

export type CallOutcome =
  | { ok: true; result: CallResult }
  | { ok: false; status: CallStatus; sendAgain: boolean; advice: Advice; error: unknown };

export interface JoinSpec { contractAddress: string; privateStateId: string; compiledContract: unknown; circuitIds?: readonly string[] }
export interface Joined {
  contractAddress: string; privateStateId: string;
  /** callTx.<circuit>(...args): never throws; ok: false carries one Advice. */
  callTx: Record<string, (...args: unknown[]) => Promise<CallOutcome>>;
  /** The handle findDeployedContract returned (its own callTx is not guarded: use the one above). */
  deployed: any;
}
export type JoinResult = { ok: true; contract: Joined } | { ok: false; advice: Advice; error: unknown };

export interface StartSession {
  /** Attach to a deployed contract. Opens the state this device holds; never makes a new one (N1). */
  join(spec: JoinSpec): Promise<JoinResult>;
  /** Only when the person said "I am new here": stores the first state if none is stored, then joins. */
  joinAsNew(spec: JoinSpec, initialPrivateState: unknown): Promise<JoinResult>;
  /** Look at the chain for every open call now (also run at start and by the built-in watch). */
  recover(): Promise<Recovery[]>;
  /** What recover() found when the session started. */
  recovered: Recovery[];
  /** The providers with the vault in place (use them for deployContract and anything else). */
  providers: any;
  /** The pieces, for anything the start path does not do. */
  guard: ReturnType<typeof createCallGuard>; vault: Vault;
  /** Stops the built-in watch. */
  stop(): void;
}

const langNow = (): Lang => String((globalThis as any).navigator?.language ?? 'en').toLowerCase().startsWith('ko') ? 'ko' : 'en';

export async function startCallGuard(opts: StartOptions, env: StartEnvironment = {}): Promise<StartSession> {
  if (!opts || typeof opts !== 'object') throw new Error('call-guard/start: startCallGuard({ providers, name, indexerUri })');
  const { providers: given, name, indexerUri } = opts;
  if (!given || typeof given !== 'object') throw new Error('call-guard/start: providers (the midnight-js providers) are required');
  if (typeof name !== 'string' || !/^[A-Za-z0-9._-]{1,64}$/.test(name)) throw new Error('call-guard/start: name must be 1-64 letters, digits, ".", "_" or "-"');
  if (!env.chain && (typeof indexerUri !== 'string' || !/^https?:\/\//.test(indexerUri))) throw new Error('call-guard/start: indexerUri (the indexer GraphQL v4 http URL) is required');
  const networkId = given.config?.networkId;
  if (typeof networkId !== 'string' || !networkId) throw new Error('call-guard/start: providers.config.networkId is required (midnight-js MidnightConfig)');
  const wallet = given.walletProvider;
  if (typeof wallet?.getCoinPublicKey !== 'function') throw new Error('call-guard/start: providers.walletProvider.getCoinPublicKey() is required (it names the account)');
  const accountId = String(await wallet.getCoinPublicKey());
  const lang = opts.lang ?? langNow();

  // the journal and the store must outlive a tab: ask once, best effort (a browser may say no; nothing depends on it)
  try { await (globalThis as any).navigator?.storage?.persist?.(); } catch { /* not granted */ }

  const password = env.password ?? deviceSecret(`${name}-call-guard`);
  const journalPassword = await password();
  const vault = await createVault({
    name: `${name}-call-guard`, accountId, password, networkId,
    ...(env.chain ? { chain: env.chain } : { indexerUri }),
    signingKeys: 'include',
    ...(env.levelFactory ? { levelFactory: env.levelFactory } : {}),
    ...(env.locks ? { locks: env.locks } : {}),
  });
  // midnight-js refuses a missing ttlSeconds and call-guard sends nothing without a TTL: 600 s unless the app set one
  const config = { ...given.config, ttlSeconds: given.config?.ttlSeconds ?? 600 };
  const providers = { ...given, config, privateStateProvider: vault };
  const t = env.timing ?? {};
  const guard = createCallGuard(providers, {
    journal: env.journal ?? new IndexedDbJournalStore(`${name}-call-guard-journal`, journalPassword),
    ...(env.chain ? { chain: env.chain } : { indexerUri }),
    scope: vault.scope, scopeNow: () => vault.scope,
    ...(env.sdk ? { sdk: env.sdk } : {}),
    ...(env.liveness ? { liveness: env.liveness } : {}),
    ...(t.waitMs !== undefined ? { waitMs: t.waitMs } : {}),
    ...(t.pollMs !== undefined ? { pollMs: t.pollMs } : {}),
    ...(t.ttlMarginMs !== undefined ? { ttlMarginMs: t.ttlMarginMs } : {}),
    ...(t.refusedSettleMs !== undefined ? { refusedSettleMs: t.refusedSettleMs } : {}),
  });

  const ctx = { lang, scope: vault.scope, recover: () => recover() };
  const view = (r: SettleResult): Recovery => {
    const { advice, sendAgain } = adviceForOutcome(r.outcome, r.entry?.scope, ctx, detailOf(r));
    return { key: r.key, ...(r.entry?.circuitId ? { circuitId: r.entry.circuitId } : {}), outcome: r.outcome, detail: r.detail, ...(r.reason !== undefined ? { reason: r.reason } : {}), sendAgain, advice,
      ...(r.reason === 'refused-landed' && r.entry ? { acknowledge: async () => { try { await guard.acknowledge(r.key, { id: r.entry!.id }); } catch { /* held by another tab: shown again, and the next call stops once */ } } } : {}) };
  };
  async function recover(): Promise<Recovery[]> { return (await guard.reconcile({ deadlineMs: 20_000 })).map(view); }
  const recovered = await recover();
  const watch = guard.watch({
    ...(opts.onChange ? { onChange: (rs: SettleResult[]) => { try { opts.onChange!(rs.map(view)); } catch { /* an app handler must not stop the watch */ } } } : {}),
    ...(t.watchMinMs !== undefined ? { minMs: t.watchMinMs } : {}),
  });

  const show = (code: AdviceCode): Advice => ({ kind: 'show', code, text: textOf(code, lang) });
  const guarded = (fn: () => Promise<CallResult>) => async (): Promise<CallOutcome> => {
    try { return { ok: true, result: await fn() }; }
    catch (error) { return { ok: false, ...adviceForError(error, ctx), error }; }
  };

  async function attach(spec: JoinSpec): Promise<JoinResult> {
    const find = env.find ?? (await import('@midnightntwrk/midnight-js-contracts') as any).findDeployedContract;
    let deployed: any; let wrapped: ReturnType<typeof guard.wrap>;
    try {
      // no initialPrivateState: midnight-js 6.0.0 then reads what the vault holds (vault/README limit 10)
      deployed = await find(providers, { contractAddress: spec.contractAddress, privateStateId: spec.privateStateId, compiledContract: spec.compiledContract, ...(spec.circuitIds ? { circuitIds: spec.circuitIds } : {}) });
      wrapped = guard.wrap(deployed, { privateStateId: spec.privateStateId, ...(spec.circuitIds ? { circuitIds: spec.circuitIds } : {}) });
    } catch (error) { return { ok: false, advice: joinAdvice(error), error }; }
    const callTx: Record<string, (...args: unknown[]) => Promise<CallOutcome>> = {};
    for (const [circuit, f] of Object.entries(wrapped.callTx as Record<string, (...a: unknown[]) => Promise<CallResult>>)) {
      callTx[circuit] = (...args: unknown[]) => guarded(() => f(...args))();
    }
    return { ok: true, contract: { contractAddress: spec.contractAddress, privateStateId: spec.privateStateId, callTx: Object.freeze(callTx), deployed } };
  }
  // the vault refuses writes on another network's store (VaultForeignNetworkError): retrying will not help
  const joinAdvice = (error: unknown) => show(error instanceof VaultForeignNetworkError ? 'store-other-network' : 'join-failed');
  const checkSpec = (spec: JoinSpec) => {
    if (!spec || typeof spec.contractAddress !== 'string' || !spec.contractAddress || typeof spec.privateStateId !== 'string' || !spec.privateStateId) {
      throw new Error('call-guard/start: join({ contractAddress, privateStateId, compiledContract })');
    }
  };

  return {
    async join(spec) {
      checkSpec(spec);
      try { await vault.open(spec.contractAddress, spec.privateStateId); }
      catch (error) {
        if (error instanceof VaultStateMissingError) return { ok: false, advice: show('state-missing'), error };
        return { ok: false, advice: joinAdvice(error), error };
      }
      return attach(spec);
    },
    async joinAsNew(spec, initialPrivateState) {
      checkSpec(spec);
      try { await vault.create(spec.contractAddress, spec.privateStateId, initialPrivateState); }
      catch (error) {
        // a state is already stored: keep it (nothing was written) and join with it
        if (!(error instanceof VaultStateExistsError)) return { ok: false, advice: joinAdvice(error), error };
      }
      return attach(spec);
    },
    recover,
    recovered,
    providers,
    guard, vault,
    stop: () => watch.stop(),
  };
}
