// call-guard/start: a contract deployment that can be cut (INVARIANTS I60-I65). midnight-js 6.0.0 stores the maintenance
// signing key, the first private state and nothing of the address only after it has SEEN the deployment on chain: a tab closed
// in between leaves a contract nobody can maintain (test/devnet/deploy-cut.ts). Here all of it is written first.
//
// No second engine: a deployment is one guarded call (createCallGuard, src/guard.ts) of a guard of its own, so its journal
// order, the chain's verdict, the same bytes sent again, a silent wallet, tabs, accounts and networks are the rules every
// call has (I1-I50). What differs is only this file:
//   - its journal is a database of its own (<name>-call-guard@<network>-deploys): the calls' journal,
//     never meet such an entry; it is opened only on a device that has deployed;
//   - its slot is the new contract's address, known before anything is proved, and its "next private state" is
//     { v: 1, signingKey, state }: sealed with the journal, never in a result, an error, an event or a file name;
//   - "saving" it (stateOf) is: the first private state, then the signing key, each only where nothing is stored (I61). The vault
//     gets neither before the chain shows the contract (I62), so one that never lands leaves nothing that looks like a key;
//   - one deployment at a time per private state id, in all tabs, and none while an earlier one is unheard of (I63);
//   - one the wallet refused, pressed again, goes on as the same contract in a new transaction (start/again.ts, I73).
import { listAll } from '../src/core/again.ts';
import type { Waits } from './waits.ts';
import { elsewhereError } from './othertab.ts';
import type { Press, ToldLog } from '../src/told.ts';
import { CallNotStoredError, createCallGuard, indexerChain, InvariantError, eraOf, keyOf, NotSentError, wasNotSent, wasRefused, type ChainReader, type GuardEvent, type JournalEntry, type JournalStore, type Liveness, type ScopeWhen, type Sdk, type SettleResult } from '../src/browser.ts';
import { badProviders, ofContract } from '../src/providers.ts';
import { overlay } from '../src/core/overlay.ts';
import { DEPLOYMENT, NO_STATE_ID, hasNoState, isDeploymentState, type DeploymentState } from '../portable/index.ts';
import { ABSENT, H, OPAQUE, type LockManagerLike, type Vault } from '../vault/index.ts';
import type { WalletTurn } from './wallet.ts';
import { adviceForError, adviceForDeployError, adviceForDeployment, deploymentAdvice, deploymentUnread, deploymentWaits, detailOf, minutesOf, statusOf, type Advice, type AdviceContext, type CallStatus } from './advice.ts';
import { goingOn, withEarlier, type SameDeploy } from './again.ts';
import { checkOnce } from './once.ts';
import { forPerson, settledOf, type Closing, type ClosingGuard } from './closing.ts';
import { unseen } from '../src/guard.ts';
import { answered } from './soon.ts';
import { asPressed, inForms, requestOf, sameName, sameRequest } from '../src/core/request.ts';
import { putKey, type AuthorityTools } from './authority.ts';
import { checkVersion } from './version.ts';
import type { JoinResult, Joined, JoinSpec, Recovery } from './index.ts';

export interface DeploySpec {
  compiledContract: unknown;
  /**
   * Also tells one kind of contract from another (I63): a deployment waits for, and is held once by, the one before it with the same id.
   * So give each kind of contract its own. Left out, together with initialPrivateState, for a contract without private state.
   */
  privateStateId?: string;
  /** Only (and always) for a contract without private state: a short name of this kind of contract, e.g. 'token', in the place of privateStateId. Not a secret. */
  kind?: string;
  /** What deployContract takes: the private state given to the contract's constructor. */
  initialPrivateState?: unknown;
  /** The constructor's arguments. */
  args?: readonly unknown[];
  /** The maintenance signing key to use. Left out: a new one is drawn, as deployContract does. */
  signingKey?: unknown;
  circuitIds?: readonly string[];
  /** As in join(). */
  once?: JoinSpec['once'];
  /** As in join() (I233): of the contract that is deployed. */
  providers?: JoinSpec['providers'];
  /** The number of the shape of initialPrivateState, as in join(spec, { version, migrate }) (I234). */
  version?: number;
  additionalCoinEncPublicKeyMappings?: unknown;
}
/**
 * ok: the contract is on chain, its signing key and first private state are stored on this device, and `contract` is what join() gives.
 * ok: false: `advice` is what to show. contractAddress is there only when the chain shows a contract at it: with status
 * 'already-done' (an earlier deployment nobody had heard of: this one was not sent; or this one, not connected yet) join() it.
 */
export type DeployOutcome =
  | { ok: true; contractAddress: string; contract: Joined }
  | { ok: false; status: CallStatus; sendAgain: boolean; advice: Advice; error: unknown; contractAddress?: string; /** As in CallOutcome (I161). */ setUp?: () => void; /** As in CallOutcome (I244): "OK" beside the sentence, where there is one. */ acknowledge?: () => Promise<void> };

export interface DeployDeps {
  name: string; ctx: AdviceContext; vault: Vault; locks: LockManagerLike;
  /** The app's providers with the vault in place and a TTL. */
  providers: any;
  chain: { chain: ChainReader } | { indexerUri: string };
  /** The journal of deployments; null: this environment gave none (StartEnvironment.journal without deployJournal). */
  journal: () => JournalStore | null;
  /** Whether that journal is there already (nothing is made for an app that never deploys). */
  exists: () => Promise<boolean>;
  sdk?: Sdk; loadSdk: () => Promise<Sdk>; liveness?: Liveness;
  releaseUnsent?: (tx: unknown) => unknown;
  /** I460: GuardOptions.onlyBalances. */
  onlyBalances?: boolean;
  /** I903: GuardOptions.payerTtlMs. */
  payerTtlMs?: number;
  /** I199: which account the wallet has now (start/account.ts). */
  account: (when: ScopeWhen) => Promise<string>;
  /** I171: the line at the wallet (start/wallet.ts). */
  walletTurn?: WalletTurn;
  /** createUnprovenDeployTx of midnight-js-contracts. */
  build: (providers: any, options: any) => Promise<any>;
  /** sameDeploy of start/again.ts (I73). */
  same: SameDeploy;
  /** GuardOptions.beforeHandOver (I162): the deployment is in the backup before it goes. */
  beforeHandOver?: (entry: JournalEntry, paid?: { more: boolean }) => Promise<void>;
  /** GuardOptions.beforeCarried (I424): the same, for one that came with a backup and is pressed here. */
  beforeCarried?: (entry: JournalEntry, /** I856: the press that sends it. */ press?: string) => Promise<void>; /** I691, I856: that press was stopped. */ letGo?: (press: string) => void;
  /** I320: a press that goes on with the record of a refused deployment (its id) ended; when it did not go, the backup must not say that it does. */
  notGone?: (id: string) => Promise<unknown>;
  timing: { waitMs?: number; stallMs?: number; pollMs?: number; ttlMarginMs?: number; watchMinMs?: number; refusedSettleMs?: number; contractWaitMs?: number };
  /** Runs beside other calls, never beside a restore (start/backup.ts). */
  during: <T>(fn: () => Promise<T>) => Promise<T>;
  /** afterwards() of start/soon.ts (I206). */
  /** I322: what was told on this device, and when. */
  told: ToldLog; /** I352: the person said OK to the row of this record. */ acked?: (id: string) => void;
  telling: { add(f: ((() => Promise<void>) & { ids: readonly string[] }) | null, held: boolean): void }; /** I722. */ toldBefore?: readonly string[];
  attach: (spec: JoinSpec, version?: number) => Promise<JoinResult>;
  /** The watch's rows changed. */
  onRows: (rows: SettleResult[]) => void;
  /** I244: start/closing.ts, and what tells which signing key a contract takes. */
  end: Closing['end']; tools: Pick<AuthorityTools, 'now' | 'nameOf'>;
  /** What the guard of deployments says while it works (I54: 'stalled', 'stall-over'). */
  onEvent: (e: GuardEvent) => void;
}

/** What createDeploys keeps in the vault's record 'deploys': the refused deployments a later one went past. */
interface Kept { v: 1; passed: string[] }
type No = Extract<DeployOutcome, { ok: false }>;
/** I73: the refused deployment this press was going on with (or past) shows on chain: this one is not sent. */
class LandedAfterAll extends Error { readonly at: string; constructor(at: string) { super('call-guard/start: the deployment the wallet refused landed'); this.at = at; } }
class Stopped extends Error { readonly no: No; constructor(no: No) { super('call-guard/start: deploy() stopped before anything was sent'); this.name = 'Stopped'; this.no = no; } }
const named = (name: string, message: string) => Object.assign(new Error(`call-guard/start: ${message}`), { name });
/** What tells one kind of contract from another in the deployment record. I572: kind in one Unicode form; a record from before that can have the other (sameKind). */
export const idOf = (s: DeploySpec) => s.privateStateId ?? NO_STATE_ID + String(s.kind).normalize('NFC');
const sameKind = (e: { privateStateId: string }, id: string) => e.privateStateId === id || (hasNoState(id) && sameName(e.privateStateId, id));
/**
 * I470: what a person asked for with deploy(), so that the same can be known again: the entry has a keyed fingerprint of it, as that of a call has (I50). undefined: these values
 * cannot be told apart. Not in it: the code of the contract (as in a call) and additionalCoinEncPublicKeyMappings.
 * I572: with every text in NFC, as a call (I540); the others are what an entry from before that can have.
 */
const askedBy = (s: DeploySpec): string[] => { const x = [s.args ?? [], s.initialPrivateState ?? null, s.signingKey ?? null, s.version ?? 0]; return H(x) === OPAQUE ? [] : [...new Set(inForms(x).map(H))]; };
/** Is `e` a deployment asked for in the same way? undefined: an entry of an earlier version, or values nobody can compare. */
const sameAsked = (e: JournalEntry, asked: string[]): boolean | undefined => (sameRequest(e, requestOf(DEPLOYMENT, undefined)) !== false || !asked.length ? undefined : asked.some((a) => sameRequest(e, requestOf(DEPLOYMENT, undefined, a)) === true));
/** Stands for "something else is stored there": never equal to what a deployment stores, never written. */
const OTHER = { v: 1, other: true };

export function createDeploys(d: DeployDeps) {
  const { vault, ctx } = d;
  const settleMs = d.timing.refusedSettleMs ?? 30_000, pollMs = d.timing.pollMs ?? 1_000;
  const scoped = (address: string, id: string) => keyOf(address, id, vault.scope);
  /** The deployment this page is making now, by slot (its journal entry can be wiped with the site data while it runs). */
  const making = new Map<string, DeploymentState>();
  /** The one that came here and is being sent on by a press of this page, by slot (I424). */
  const sending = new Set<string>();
  /**
   * I856: the presses that send on one that is there already, by its id. The guard journals nothing new for such a press, so its row is still that of waits.ts until its bytes go: stopped before
   * that nothing goes, neither now nor once the backup file is saved; and from there on nobody can say any more that it was stopped.
   */
  const sendsOn = new Map<string, Waits>();
  const carried = async (e: JournalEntry): Promise<void> => {
    const w = sendsOn.get(e.id), press = globalThis.crypto.randomUUID(), held = d.beforeCarried?.(e, press); if (!w) return held;
    held?.catch(() => {}); try { await w.or(held); w.take(); } catch (error) { d.letGo?.(press); throw error; }
  };
  /** When the wallet refused one in this page (monotonic). */
  const refusedAt = new Map<string, number>();
  const rows = new WeakSet<SettleResult>();
  let passed = new Set<string>(), stopped = false;
  /** By finalized transaction: the refused deployments it goes past once it is handed over. */
  const goesPast = new WeakMap<object, Set<string>>();
  /** I73, by finalized transaction: the refused record it goes on with. */
  const goesOn = new WeakMap<object, JournalEntry>();
  const chain = 'chain' in d.chain ? d.chain.chain : indexerChain(d.chain.indexerUri);
  /** What the chain has of these transactions; null: it does not say (an indexer without its history cannot say "not there" either). */
  const seenOf = (ids: readonly string[]) => chain.observe([...ids]).then((a) => (a.pruned && !a.found ? null : a), () => null);

  // ---- the private state a deployment leaves, as the guard's store: the first state and the signing key as one value
  async function madeWith(address: string, id: string): Promise<DeploymentState | null> {
    const key = scoped(address, id), here = making.get(key);
    if (here) return here;
    const x = (await d.journal()!.get(key))?.nextPrivateState;
    return isDeploymentState(x) ? x : null;
  }
  const read = async (address: string, id: string) => {
    const key = await vault.getSigningKey(address as any) as unknown, state = await vault.forContract(address).get(id);
    return { key: key ?? null, state: state ?? null };
  };
  const stateOf = (address: string) => ({
    async get(id: string): Promise<unknown> {
      const ours = await madeWith(address, id), { key, state } = await read(address, id);
      if (!ours) return key === null && state === null ? null : OTHER;
      const mine = key !== null && H(key) === H(ours.signingKey);
      if (mine && state !== null) return ours; // done: the state went first, so it was stored, and calls may have changed it since
      if (!('state' in ours)) return mine ? ours : key === null ? null : OTHER; // no private state: the key is all there is
      return (key === null || mine) && (state === null || H(state) === H(ours.state)) ? null : OTHER;
    },
    /** I61: the state, then the key; nothing that is stored is ever replaced (a race throws, the entry stays). */
    async set(id: string, next: unknown, kept = false): Promise<void> { // kept: what is there stays, and the rest is written (fill())
      if (!isDeploymentState(next)) throw named('InvalidArgumentError', 'not a deployment');
      // one starting point whichever device settles it, so that a later backup of one is newer on the other, not a stranger (portable/relation.ts)
      const point = (h: string) => ({ v: 2 as const, root: `deployment.${address}`, lineage: `deployment.${address}`, generation: 1, ancestry: [], stateHash: h });
      const first = async (m: { generation: number; stateHash: string } | null, value: unknown, write: (h: string, expect: { generation: number; stateHash: string } | null) => Promise<void>) => {
        const h = H(value);
        if (m && m.stateHash !== ABSENT) { if (m.stateHash === h || kept) return; throw named('DeploymentConflictError', 'something else is stored for this contract; it was not replaced'); }
        await write(h, m && { generation: m.generation, stateHash: m.stateHash });
      };
      if ('state' in next) await first(await vault.meta(address, id), next.state, (h, expect) => vault.importRecord({ contractAddress: address, privateStateId: id }, next.state, { ...point(h), ...(next.shape ? { shape: next.shape } : {}) }, expect, 'copy'));
      await first(await vault.signingKeyMeta(address), next.signingKey, (h, expect) => vault.importSigningKeyRecord(address, next.signingKey, point(h), expect, 'copy'));
    },
  });

  /**
   * I244: the person goes on with what is here, and this device has something else for a contract that did land. What it has none of is stored: the first state.
   * A signing key the contract does not take is of no use to anybody (midnight-js draws one for a contract it has none for): then the deployment's own comes.
   */
  async function fill(e: JournalEntry): Promise<void> {
    const ours = e.nextPrivateState, { key } = await read(e.contractAddress, e.privateStateId); if (!isDeploymentState(ours)) return;
    if (key !== null && H(key) !== H(ours.signingKey)) {
      const { keys } = await answered(d.tools.now(e.contractAddress), 'which key the contract takes', d.timing.contractWaitMs ?? 30_000);
      if (keys.includes(await d.tools.nameOf(ours.signingKey)) && !keys.includes(await d.tools.nameOf(key))) await putKey(vault, e.contractAddress, null); // (I524)
    }
    await stateOf(e.contractAddress).set(e.privateStateId, ours, true);
  }
  const closing = (): ClosingGuard => ({ journal: made ? seen!.journal : d.journal()!, settle, resolve: made!.resolve, discard: made!.discard, fill, made: (e) => (isDeploymentState(e.nextPrivateState) ? (e.nextPrivateState as { state?: unknown }).state : undefined), shape: (e) => (e.nextPrivateState as { shape?: number }).shape ?? 0 });
  const ending = (r: SettleResult | undefined) => (r?.entry && forPerson(r) ? { acknowledge: d.end(closing, { key: r.key, id: r.entry.id }) } : {});

  // ---- the guard
  const sdkOf = (s: Sdk): Sdk => ({
    ...(s.era !== undefined ? { era: s.era } : {}),
    createUnprovenCallTx: async (_p, o) => o.made,
    // last(): right before this deployment is journaled as 'submitting' and handed over
    submitTxAsync: (p, { unprovenTx: { tx, last } }) => {
      const midnightProvider = overlay(p.midnightProvider); let proven: unknown;
      // I460: a balanceTx that may send it is the hand-over: last() comes before it, and once more when that very deployment comes back paid
      const walletProvider = d.onlyBalances ? p.walletProvider : overlay(p.walletProvider, { balanceTx: async (x: object, ...a: unknown[]) => { await last(proven = x); return p.walletProvider.balanceTx(x, ...a); } });
      midnightProvider.submitTx = async (finalized: any) => {
        if (proven === undefined) await last(finalized); else for (const m of [goesPast, goesOn] as WeakMap<object, any>[]) { const x = m.get(proven as object); if (x) m.set(finalized, x); }
        return p.midnightProvider.submitTx(finalized, proven === undefined ? undefined : () => last(finalized, true)); // (the wallet took its time: asked again)
      };
      return s.submitTxAsync({ ...p, walletProvider, midnightProvider }, { unprovenTx: tx });
    },
    inspect: (f) => { const info = s.inspect(f), was = goesOn.get(f); return was ? withEarlier(info, was) : info; },
    ...(s.txBytes && s.fromBytes ? { txBytes: (f: unknown) => s.txBytes!(f), fromBytes: (b: Uint8Array, era: string) => s.fromBytes!(b, era) } : {}),
  });
  let made: ReturnType<typeof createCallGuard> | undefined, watch: ReturnType<ReturnType<typeof createCallGuard>['watch']> | undefined;
  const wallet = overlay(d.providers.midnightProvider);
  /** The guard has written 'submitting': it was not cancelled, and goes. Only now were the refused ones passed (best effort: it only words their rows). */
  wallet.submitTx = async (tx: unknown) => {
    const past = typeof tx === 'object' && tx !== null ? goesPast.get(tx) : undefined;
    if (past?.size) await vault.record<Kept>('deploys', (k) => ({ v: 1, passed: [...new Set([...past, ...(k?.passed ?? [])])].slice(0, 64) })).catch(() => {});
    return d.providers.midnightProvider.submitTx(tx);
  };
  let seen: ReturnType<typeof goingOn> | undefined;
  function guardOf(store: JournalStore) {
    const t = d.timing, journal = (seen ??= goingOn(store)).journal;
    return made ??= createCallGuard({ ...d.providers, midnightProvider: wallet, privateStateProvider: { forContract: stateOf, checkNetwork: () => vault.checkNetwork() } }, {
      journal, ...d.chain, holdUntold: true, toldLog: d.told, ...(d.toldBefore ? { toldBefore: d.toldBefore } : {}), nodeRefusalTold: true, scope: vault.scope, scopeNow: d.account, onEvent: d.onEvent, ...(t.stallMs !== undefined ? { stallMs: t.stallMs } : {}),
      ...(d.sdk ? { sdk: sdkOf(d.sdk) } : { loadSdk: async () => sdkOf(await d.loadSdk()) }),
      ...(d.liveness ? { liveness: d.liveness } : {}), ...(d.releaseUnsent ? { releaseUnsent: d.releaseUnsent } : {}), ...(d.walletTurn ? { walletTurn: d.walletTurn } : {}), ...(d.onlyBalances ? { onlyBalances: true } : {}), ...(d.payerTtlMs ? { payerTtlMs: d.payerTtlMs } : {}), ...(d.beforeHandOver ? { beforeHandOver: d.beforeHandOver } : {}), beforeCarried: carried, pressedById: true,
      ...(t.waitMs !== undefined ? { waitMs: t.waitMs } : {}), ...(t.pollMs !== undefined ? { pollMs: t.pollMs } : {}),
      ...(t.ttlMarginMs !== undefined ? { ttlMarginMs: t.ttlMarginMs } : {}), ...(t.refusedSettleMs !== undefined ? { refusedSettleMs: t.refusedSettleMs } : {}),
    });
  }
  /** The guard, when there can be a deployment to settle on this device; else null. */
  const known = async () => { const j = made || await d.exists() ? d.journal() : null; return j ? guardOf(j) : null; };
  const own = (e: { scope?: string } | undefined) => e?.scope === vault.scope;
  const tag = (rs: SettleResult[]) => { for (const r of rs) rows.add(r); return rs; };
  const refresh = async () => { passed = new Set((await vault.record<Kept>('deploys'))?.passed ?? []); };

  /** Looks at the chain for every deployment that is open (reconcile): [] on a device that never deployed. */
  async function settle(o?: { wait: false }): Promise<SettleResult[]> {
    const g = await known(); if (!g) return [];
    await refresh();
    try { return tag(await g.reconcile({ deadlineMs: 20_000, ...o })); }
    catch (error) { if (!(error instanceof InvariantError) || !Array.isArray(error.results)) throw error; return tag(error.results as SettleResult[]); }
  }
  let running = 0;
  /** What this page is making right now says itself how it ends. */
  const quiet = (r: SettleResult) => (r.entry !== undefined && (making.has(r.entry.key) || sending.has(r.entry.key))) || (running > 0 && givenUp(r)) /* the press that runs now speaks: an older refusal is not the last word */ || (r.outcome === 'pending' && r.entry !== undefined && passed.has(r.entry.id));
  function look(): void {
    if (watch || stopped || !made) return;
    watch = made.watch({
      onChange: (rs) => { tag(rs); void refresh().catch(() => {}).then(() => { if (!stopped) d.onRows(rs); }); },
      ...(d.timing.watchMinMs !== undefined ? { minMs: d.timing.watchMinMs } : {}),
    });
  }

  const landedAt = (r: SettleResult) => r.outcome === 'stored' || r.outcome === 'conflict' || r.entry?.landed !== undefined;
  /** I554: a page that is open is making it, and nothing was handed over: there is no time by which it ends. */
  const unsent = (r: SettleResult) => r.outcome === 'busy' && (r.entry?.phase === 'reserved' || r.entry?.phase === 'built');
  const factsOf = (r: SettleResult) => ({ ...detailOf(r), outcome: r.outcome, address: r.entry?.contractAddress ?? '', ...(r.entry?.scope !== undefined ? { scope: r.entry.scope } : {}), ...(r.entry && passed.has(r.entry.id) ? { passed: true } : {}), ...(unsent(r) ? { unsent: true } : {}) });
  function view(r: SettleResult): Recovery {
    const e = r.entry, { advice, sendAgain } = adviceForDeployment(factsOf(r), ctx);
    return { key: r.key, outcome: r.outcome, detail: r.detail, ...(r.reason !== undefined ? { reason: r.reason } : {}), sendAgain, advice,
      ...(e ? { deployment: { contractAddress: e.contractAddress, ...(hasNoState(e.privateStateId) ? { kind: e.privateStateId.slice(NO_STATE_ID.length) } : { privateStateId: e.privateStateId }), onChain: landedAt(r) } } : {}),
      ...(r.outcome === 'stored' && r.journal !== 'removed' && e ? { acknowledge: () => acknowledged(r.key, e.id) } : ending(r)) };
  }
  /** I206: this press says it, so for this page it is told; written down once the app has what deploy() gave. By what deploy() gave, and called with nothing to wait for before the answer (said(), I435). */
  const tells = new WeakMap<object, () => void>(), telling = <T extends object>(r: T, key: string, id: string): T => { tells.set(r, () => d.telling.add(made!.told(null, { key, id }), (r as { ok?: boolean }).ok !== true)); return r; };
  /** The person knows. Not cleared (held by another tab): shown again, and the next deploy() is held once more. */
  const acknowledged = async (key: string, id: string) => { d.acked?.(id); const writes = made!.acknowledge(key, { id }).catch(() => { /* as above */ }); oks.add(writes); await writes; oks.delete(writes); };
  /** What this page is still writing down of an "OK": a deployment that is pressed right after it waits for that (I254, I322). */
  const oks = new Set<Promise<unknown>>();

  // ---- deploy()
  const no = (r: { advice: Advice; sendAgain: boolean }, error: unknown, contractAddress?: string): No =>
    ({ ok: false, status: statusOf(r.advice.code), ...r, error, ...(contractAddress ? { contractAddress } : {}) });
  /**
   * Refused by the wallet, and not on chain: a new deployment may go past it once it had the time to show up (I63). Not when only
   * sending the same bytes AGAIN was refused ('hand-over-refused'): the wallet took them once, so they can be on their way.
   */
  /** I424: a press of deploy() for the same contract hands over the very bytes of this one. */
  const forPress = (r: SettleResult) => !r.entry?.refused && (r.reason === 'carried-unsent' || r.reason === 'hand-over-refused');
  const givenUp = (r: SettleResult) => r.outcome === 'pending' && !!r.entry?.refused;
  const doneAt = (at: string, /** I640: it was asked for with other values than this press. */ other = false): No => no({ advice: deploymentAdvice('deployed', ctx, at, other ? 'deployHeldOther' : 'deployHeld'), sendAgain: false }, named('DeployedBeforeError', `an earlier deployment landed at ${at}; this one was not sent. Call deploy() again to deploy one more`), at);
  /** Why no new deployment goes now, from the ones before it; null: none is in the way. */
  async function inTheWay(rs: SettleResult[], id: string, asked: string[]): Promise<No | null> {
    const mine = rs.filter((r) => own(r.entry) && sameKind(r.entry!, id)), newest = (l: SettleResult[]) => l.sort((a, b) => (a.entry!.createdAt < b.entry!.createdAt ? 1 : -1))[0];
    const landed = newest(mine.filter((r) => r.outcome === 'stored'));
    if (landed) { // told here, once: it is not a request that is done twice for not having been heard of
      const e = await seen!.journal.get(landed.key).catch(() => null);
      return telling(doneAt(landed.entry!.contractAddress, e?.id === landed.entry!.id && sameAsked(e, asked) === false), landed.key, landed.entry!.id);
    }
    const unread = rs.find((r) => !r.entry && r.outcome === 'offline'); if (unread) throw new NotSentError(`call-guard/start: the record of an earlier deployment could not be read (${unread.detail}); not sent, try again`); // I334
    const lost = rs.find((r) => r.outcome === 'unreadable'); // whose it is cannot be told
    if (lost) return no(adviceForDeployment(factsOf(lost), ctx), named('JournalUnreadableError', 'the record of an earlier deployment cannot be read; not sent'));
    const open = mine.find((r) => r.outcome === 'conflict' || r.outcome === 'undecidable' || r.reason === 'invariant')
      ?? mine.find((r) => r.outcome !== 'dropped' && r.outcome !== 'foreign' && !givenUp(r));
    if (!open) return null;
    const said = adviceForDeployment(factsOf(open), ctx), waits = said.advice.kind === 'auto' && open.outcome !== 'offline';
    const stop = no(waits ? { advice: deploymentAdvice('previous-call-open', ctx, '', unsent(open) ? 'deployRunning' : 'deployOpen'), sendAgain: false } : { ...said, sendAgain: false },
      named('DeploymentOpenError', `an earlier deployment is not settled (${open.outcome}${open.reason ? `, ${open.reason}` : ''}); this one was not sent`), open.outcome === 'conflict' ? open.entry!.contractAddress : undefined);
    return { ...stop, ...ending(open) };
  }
  /**
   * I73: the refused deployment that this press would make once more: the same first private state, code and first ledger, and no other
   * key asked for. Then this press goes on with that one, so the two can never be two contracts. null: there is none. waiting (I470): one that waits for its press, instead.
   * I550: whether it is the same could not be told (a read of the record that failed, midnight-js or the ledger that did not load, bytes that do not open): that is no "there is none", so nothing goes.
   */
  async function sameAgain(refused: SettleResult[], journal: JournalStore, spec: DeploySpec, ours: DeploymentState, unproven: unknown, waiting = false, /** I586: sameAsked(). */ asked = false): Promise<{ was: JournalEntry; ours: DeploymentState; tx: unknown } | null> {
    const one = (x: unknown) => H(asked ? inForms(x)[0] : x);
    for (const r of refused) {
      try {
        const sdk = d.sdk ?? await d.loadSdk();
        const was = await journal.get(r.key), its = was?.nextPrivateState, hex = was?.tx ?? (waiting ? was?.carriedTx : undefined);
        if (!was || was.id !== r.entry!.id || !!was.refused === waiting || was.landed || !hex || was.txTtl /* (I510: bytes with less time than the record: withEarlier() would not have them) */ || !was.txIds?.length || !was.ttl || !isDeploymentState(its)) continue;
        if (('state' in its) !== ('state' in ours) || its.shape !== ours.shape || one(its.state) !== one(ours.state) || H(ours.state) === 'opaque' /* no hash tells two of those apart */ || (spec.signingKey !== undefined && H(spec.signingKey) !== H(its.signingKey))) continue;
        if (!sdk.fromBytes) throw named('InvalidArgumentError', 'this midnight-js cannot read a transaction from its bytes');
        const bytes = Uint8Array.from(hex.match(/../g)!, (x) => parseInt(x, 16));
        const tx = await d.same(await sdk.fromBytes(bytes, eraOf(was)), was.contractAddress, unproven, d.providers.config.networkId, asked);
        if (tx) return { was, ours: its, tx };
      } catch (cause) { throw new Stopped(no({ advice: deploymentUnread(ctx, minutesOf(r)), sendAgain: true }, new NotSentError(`call-guard/start: whether this is the earlier deployment, that can still land, cannot be told now (${String((cause as Error | undefined)?.message ?? cause)}); not sent, try again`, { cause }))); }
    }
    return null;
  }

  /** Before the guard's own part: nothing was journaled, nothing was sent. */
  const notSent = (error: unknown): No => {
    const e = wasNotSent(error) ? error : new NotSentError(String((error as Error | undefined)?.message ?? error), { cause: error });
    return { ok: false, ...adviceForError(e, ctx), error };
  };

  async function run(spec: DeploySpec, journal: JournalStore, begun: { slot: string }, pressed: Press, w?: Waits): Promise<DeployOutcome> {
    const began = performance.now(), plain = spec.privateStateId === undefined, id = idOf(spec), asked = askedBy(spec), g = guardOf(journal);
    let address = '', on: string | undefined /* the record this press goes on with (I73) */, ended: unknown; // ended: what last() threw. midnight-js hands on a ProviderFailedError whose cause is a plain Error with its words
    try {
      await vault.checkNetwork(); // a store of another network: nothing is looked at or built
      look();
      await Promise.all(oks); let before = await settle();
      const make = async () => {
        const build = d.build(ofContract(d.providers, spec.providers), {
          compiledContract: spec.compiledContract, ...(plain ? {} : { privateStateId: id, initialPrivateState: spec.initialPrivateState }), ...(spec.args !== undefined ? { args: spec.args } : {}),
          ...(spec.signingKey !== undefined ? { signingKey: spec.signingKey } : {}),
          ...(spec.additionalCoinEncPublicKeyMappings !== undefined ? { additionalCoinEncPublicKeyMappings: spec.additionalCoinEncPublicKeyMappings } : {}),
        }), tx = await (w ? w.or(build) : build); // I343: midnight-js reads the files of the contract here, without a limit
        const at = tx?.public?.contractAddress; const first = asPressed(tx?.private?.initialPrivateState) /* (a constructor may give the app's own object) */; const ours = { v: 1, signingKey: asPressed(tx?.private?.signingKey), ...(plain ? {} : { state: first, ...(spec.version ? { shape: spec.version } : {}) }) } as DeploymentState;
        if (tx?.era !== undefined && tx.era !== 'v9') throw named('InvalidArgumentError', 'deploy() works with contracts of ledger 9 only; not sent');
        if (typeof at !== 'string' || !/^[0-9a-f]{64}$/.test(at)) throw named('InvalidArgumentError', 'midnight-js gave no address for the new contract; not sent');
        if (plain !== (first === undefined || first === null)) throw named('InvalidArgumentError', plain ? 'the constructor made a private state, but deploy() got no privateStateId to store it under; not sent'
          : 'the constructor returned no private state: leave out privateStateId and initialPrivateState for a contract without one; not sent');
        if (!isDeploymentState(ours)) throw named('InvalidArgumentError', 'midnight-js gave no signing key for the new contract; not sent');
        return { at, ours, unproven: tx.private.unprovenTx as unknown };
      };
      let fresh: Awaited<ReturnType<typeof make>> | undefined;
      // I424, I470: one that came with a backup, or whose last hand-over the wallet refused, waits for its press. Is this the very request, that one goes and no new one is made. Another one does not go beside it, and is told
      const waits = before.filter((r) => own(r.entry) && sameKind(r.entry!, id) && r.outcome === 'pending' && forPress(r)).sort((a, b) => (a.entry!.createdAt < b.entry!.createdAt ? 1 : -1));
      let its: SettleResult | undefined;
      for (const r of waits) {
        const e = await journal.get(r.key), known = e?.id !== r.entry!.id ? undefined : sameAsked(e, asked); // (undefined: then what this press would make is compared with what waits)
        if (known ?? await sameAgain([r], journal, spec, (fresh ??= await make()).ours, fresh.unproven, true) !== null) { its = r; break; }
      }
      if (waits.length && !its) return no({ advice: deploymentWaits(ctx, Math.max(...waits.map((r) => minutesOf(r) ?? ctx.minutes ?? 12))) /* (I552: any of them is in the way) */, sendAgain: false }, named('DeploymentOpenError', 'an earlier deployment waits to be sent on by a press of the same deploy(), and this one is another, or it cannot be told; this one was not sent'));
      if (its) {
        const { id: its_, contractAddress } = its.entry!; address = contractAddress; let r: SettleResult | null; if (w) { if (its.entry!.carried) sendsOn.set(its_, w); else w.take(); /* (no backup is waited for) */ } sending.add(its.key); try { r = await g.sendOn(its_); } finally { sending.delete(its.key); sendsOn.delete(its_); }
        if (r) { tag([r]); await refresh(); if (r.outcome === 'stored') return await given(spec, address, its.key, journal); return { ...no(adviceForDeployment(factsOf(r), ctx), named('DeploymentOpenError', `the deployment that waited for this press was sent on, and is not settled yet (${r.outcome}${r.reason ? `, ${r.reason}` : ''})`)), ...ending(r) }; }
        address = ''; before = await settle();
      }
      const way = await inTheWay(before, id, asked);
      if (way) return way;
      const [since] = await d.told.since(pressed, (e) => e.circuitId === DEPLOYMENT && own(e) && sameKind(e, id)); if (since) return doneAt(since.contractAddress, sameAsked(since, asked) === false); // I322: it was told while this press was on its way
      const refused = before.filter((r) => own(r.entry) && sameKind(r.entry!, id) && givenUp(r)).sort((a, b) => (a.entry!.createdAt < b.entry!.createdAt ? 1 : -1));

      const { at: at_, ours: ours_, unproven } = fresh ?? await make(); let at = at_, ours = ours_;
      let again = refused.length ? await sameAgain(refused, journal, spec, ours, unproven) : null;
      // I572, I586: the very same was asked for, with its texts in another Unicode form. Its record says so by the fingerprint (one form on both sides); what it was made of then can be a mixture that nothing here can make again
      if (!again && refused.length && asked.length > 1) {
        const its: SettleResult[] = []; for (const r of refused) { const e = await journal.get(r.key); if (e?.id === r.entry!.id && sameAsked(e, asked) === true) its.push(r); }
        if (its.length) again = await sameAgain(its, journal, spec, ours, unproven, false, true);
      }
      if (again) { ours = again.ours; at = again.was.contractAddress; on = again.was.id; seen!.goOn(again.was); }
      const past = new Set(refused.map((r) => r.entry!.id).filter((x) => x !== again?.was.id));
      making.set(begun.slot = scoped(at, id), ours);

      /** Right before the bytes are journaled and handed over, whatever proving and the wallet took. */
      const last = async (finalized: unknown) => {
        // I63: a refused one had the time to show up on the chain, and was asked for after that
        /** I373: and by the time of the head that answered, as settleLeft() has it. */
        const leftOf = (e: { id: string; refused?: string }, since: number, chainMs: number | undefined) => Math.max(since + settleMs - look, unseen(Date.parse(e.refused ?? ''), chainMs, look - since, settleMs)); let look = 0;
        for (; past.size;) {
          look = performance.now();
          const rs = (await settle()).filter((r) => r.entry && past.has(r.entry.id));
          const stop = await inTheWay(rs.filter((r) => r.outcome !== 'offline' && r.outcome !== 'busy'), id, asked);
          if (stop) throw new Stopped(stop);
          // One that landed and was told in another tab meanwhile has no record any more: its ids say what became of it
          const gone = refused.map((r) => r.entry!).filter((e) => past.has(e.id) && e.txIds?.length && !rs.some((r) => r.entry!.id === e.id));
          const answers = await Promise.all(gone.map((e) => seenOf(e.txIds!))), there = answers.findIndex((a) => a?.found?.status === 'SucceedEntirely');
          if (there >= 0) throw new LandedAfterAll(gone[there].contractAddress);
          const left = Math.max(...refused.map((r) => r.entry!).filter((e) => past.has(e.id)).map((e) => { const i = gone.indexOf(e); return leftOf(e, refusedAt.get(e.id) ?? began, i >= 0 ? answers[i]?.time?.getTime() : Date.parse(rs.find((r) => r.entry!.id === e.id)?.chainTime ?? '')); }));
          if (left <= 0) {
            if (answers.every((a) => a) && rs.every((r) => r.outcome === 'dropped' || givenUp(r))) break;
            throw new Stopped({ ...no({ advice: deploymentAdvice('network-down', ctx), sendAgain: true }, named('DeploymentOpenError', 'whether the deployment the wallet refused landed cannot be told now; this one was not sent')), status: 'not-sent' });
          }
          await new Promise((r) => setTimeout(r, Math.min(left, pollMs)));
        }
        // I73: the same for the one this press goes on with. Two contracts it cannot make any more, only a second fee
        for (const was = again?.was; was;) {
          look = performance.now(); const a = await seenOf(was.txIds!), left = leftOf(was, refusedAt.get(was.id) ?? began, a?.time?.getTime());
          if (a?.found?.status === 'SucceedEntirely') throw new LandedAfterAll(was.contractAddress);
          if (left <= 0) {
            if (!a) throw new Stopped({ ...no({ advice: deploymentAdvice('network-down', ctx), sendAgain: true }, named('DeploymentOpenError', 'whether the deployment the wallet refused landed cannot be told now; this one was not sent')), status: 'not-sent' });
            break;
          }
          await new Promise((r) => setTimeout(r, Math.min(left, pollMs)));
        }
        // also the proof that the vault can write now: it has to when this lands
        await vault.record<Kept>('deploys', (k) => k ?? { v: 1, passed: [] });
        if (typeof finalized === 'object' && finalized !== null) { goesPast.set(finalized, past); if (again) goesOn.set(finalized, again.was); }
      };
      address = at;
      await g.callTx({ contractAddress: at, privateStateId: id, circuitId: DEPLOYMENT, ...(asked.length ? { requestId: asked[0] } : {}), untold: true, ...(w ? { waits: w } : {}), ...(spec.providers === undefined ? {} : { providers: spec.providers }), made: { public: {}, private: { result: undefined, nextPrivateState: ours, unprovenTx: { tx: again ? again.tx : unproven, last: (f: unknown, paid?: true) => last(f).catch((e: unknown) => { if (!paid) ended = e; /* (else it may have gone: the guard says how it stands) */ throw e; }) } } } });
    } catch (error) {
      if (on) await d.notGone?.(on).catch(() => {});
      if (error instanceof Stopped) return error.no;
      if (ended instanceof Stopped) return ended.no;
      if (ended instanceof LandedAfterAll) return await settle().then((rs) => inTheWay(rs, id, asked)).catch(() => null) ?? doneAt(ended.at); // (null: another tab stored and told it)
      if (!address) return notSent(error);
      if (error instanceof CallNotStoredError && error.reason === 'node-refused' && error.entry?.id) refusedAt.set(error.entry.id, performance.now()); // I110
      if (wasRefused(error)) { const e = (error as { refusedEntry?: { id?: string } }).refusedEntry; if (e?.id) refusedAt.set(e.id, performance.now()); }
      return { ok: false, ...adviceForDeployError(error, ctx, address), error, ...((error as { outcome?: string } | null)?.outcome === 'conflict' ? { contractAddress: address } : {}), ...ending(settledOf(error)) };
    }

    return given(spec, address, begun.slot, journal);
  }
  /** I61, I65: on chain, and its key and state are stored. The marker stays until this page has the contract in its hands. */
  async function given(spec: DeploySpec, address: string, slot: string, journal: JournalStore): Promise<DeployOutcome> {
    const plain = spec.privateStateId === undefined, id = idOf(spec);
    const j = await d.attach({ contractAddress: address, ...(plain ? {} : { privateStateId: id }), compiledContract: spec.compiledContract, ...(spec.circuitIds ? { circuitIds: spec.circuitIds } : {}), ...(spec.once ? { once: spec.once } : {}), ...(spec.providers ? { providers: spec.providers } : {}) }, spec.version).catch((error): Extract<JoinResult, { ok: false }> => ({ ok: false, advice: deploymentAdvice('join-failed', ctx), error })); // (a circuit name in `once` that is not there: it is deployed all the same)
    if (!j.ok) return no({ advice: deploymentAdvice('deployed', ctx, address, 'deployNotJoined'), sendAgain: false }, j.error, address);
    const mark = await journal.get(slot).catch(() => null);
    const r = { ok: true as const, contractAddress: address, contract: j.contract };
    return mark ? telling(r, mark.key, mark.id) : r;
  }

  return {
    async deploy(spec: DeploySpec, pressed = d.told.press(), w?: Waits): Promise<DeployOutcome> {
      if (!spec || typeof spec !== 'object' || (spec.privateStateId !== undefined && (typeof spec.privateStateId !== 'string' || !spec.privateStateId || hasNoState(spec.privateStateId))) || !spec.compiledContract) throw new Error('call-guard/start: deploy({ compiledContract, privateStateId, initialPrivateState, args? })');
      if ((spec.privateStateId === undefined) !== (spec.initialPrivateState === undefined || spec.initialPrivateState === null)) throw new Error('call-guard/start: deploy() needs privateStateId and initialPrivateState together, or neither (a contract without private state)');
      if ((spec.privateStateId === undefined) !== (typeof spec.kind === 'string' && spec.kind !== '')) throw new Error("call-guard/start: deploy() needs kind: a short name of this kind of contract, exactly when it has no privateStateId");
      if (spec.args !== undefined && !Array.isArray(spec.args)) throw new Error('call-guard/start: deploy({ args }) must be an array');
      checkOnce(spec.once);
      const bad = badProviders(spec.providers); if (bad) throw new Error(`call-guard/start: deploy: ${bad}`);
      checkVersion({ version: spec.version }, 'deploy', spec.privateStateId !== undefined, false);
      const begun = { slot: '' }; running++;
      try {
        const journal = d.journal();
        if (!journal) throw named('InvalidArgumentError', 'StartEnvironment.journal was given without deployJournal, so a deployment could not be recorded; not sent');
        return await d.during(() => d.locks.request(`call-guard-start:${d.name}:deploy:${scoped(DEPLOYMENT, idOf(spec))}`, { mode: 'exclusive', ifAvailable: true }, (lock) => (lock ? run(spec, journal, begun, pressed, w)
          : Promise.resolve(no({ advice: deploymentAdvice('previous-call-open', ctx, '', 'deployRunning'), sendAgain: false }, elsewhereError('another deployment with this private state id is running (this page or another tab); this one was not sent', 'DeploymentOpenError'))))));
      } catch (error) { return notSent(error); } finally { running--; making.delete(begun.slot); seen?.over(begun.slot); }
    },
    /** I352: for a press that was turned away: when the other tab is through, what is left of it, and whether what was told is it. */
    elsewhere: (spec: DeploySpec) => ({
      first: () => d.locks.request(`call-guard-start:${d.name}:deploy:${scoped(DEPLOYMENT, idOf(spec))}`, { mode: 'shared' }, () => {}),
      open: async () => ((await (await known())?.pending())?.entries ?? []).filter((e) => own(e) && sameKind(e, idOf(spec)) && !e.refused),
      same: (e: JournalEntry) => e.circuitId === DEPLOYMENT && own(e) && sameKind(e, idOf(spec)),
      held: (e: JournalEntry) => deploymentAdvice('deployed', ctx, e.contractAddress, sameAsked(e, askedBy(spec)) === false ? 'deployHeldOther' : 'deployHeld'), // (I640)
    }),
    /** What deploy() gave is with the app now. */
    said(r: object) { const f = tells.get(r); tells.delete(r); f?.(); },
    settle, view, quiet, look, tag,
    /** For a backup and a restore (I64). */
    recorded: async () => (made || await d.exists() ? d.journal() : null), journal: d.journal,
    /** A row of this module (settle(), the watch)? */
    mine: (r: SettleResult) => rows.has(r),
    /**
     * join() of a contract whose deployment is not settled here yet: settled first, or nothing is opened (findDeployedContract would
     * store a signing key of its own making there). null: nothing in the way.
     */
    async before(address: string): Promise<{ advice: Advice; error: unknown } | null> {
      const at = address.toLowerCase(), here = (e: { contractAddress: string; scope?: string } | undefined) => own(e) && e!.contractAddress === at;
      if (!await known() || !(await listAll(d.journal()!)).entries.some((e) => here(e) && e.landed === undefined)) return null;
      const r = (await settle()).find((x) => here(x.entry) && x.outcome !== 'stored' && x.outcome !== 'dropped');
      return r ? { advice: view(r).advice, error: named('DeploymentOpenError', `the deployment of this contract is not settled on this device yet (${r.outcome}); nothing was opened or stored`) } : null;
    },
    get guard() { return made; },
    /** I890. */ again() { look(); void watch?.check({ tell: true }); },
    stop() { stopped = true; watch?.stop(); },
  };
}
