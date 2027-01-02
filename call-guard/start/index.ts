// @proof-kit/call-guard/start: the default path for a browser DApp. One function, no choices:
//   const cg = await startCallGuard({ providers, wallet, name: 'my-dapp', indexerUri });
//   const voting = await cg.join({ contractAddress, privateStateId: 'voter', compiledContract });
//   if (voting.ok) { const r = await voting.contract.callTx.vote(choice); if (!r.ok) show(r.advice.text); }
//   else show(voting.advice.text);
// It wires the pieces this package already has, through their public entry points only (./browser, ./vault and ./portable):
//   - vault (createVault) as providers.privateStateProvider: the official Level store, Web Locks between tabs,
//     signing keys kept with the state (signingKeys 'include': findDeployedContract / deployContract write one);
//   - a device secret (vault deviceSecret) as the store and journal password: no password prompt, but no protection
//     against code or people on this device (docs/START.md says so);
//   - the guard (createCallGuard, ./browser) on an IndexedDB journal, scope = the wallet's coin public key, asked for again at every request (./account.ts);
//   - N1 by default: join() opens the stored state and never makes a fresh one; joinAsNew() is the only way to create;
//   - recover() at start, then guard.watch() keeps settling open calls; navigator.storage.persist() is asked for once;
//   - holdUntold (I50): a request that was cut off and landed is not sent a second time because nobody heard of it: the next
//     press of the same request, also after a reload or in another tab, is held once and says so.
//   - deploy() (start/deploy.ts, I60-I65): a contract deployment whose address, signing key and first private state are written
//     before it is sent, so one that is cut off ends as "deployed at this address" or "not deployed";
//   - a backup (start/backup.ts, I51-I53): makeBackup() gives one encrypted file with everything this device holds and the
//     recovery code that opens it, restoreBackup() brings it onto another device, onBackup says when a file is missing or old;
//   - the backup first (I161-I166): a request on a contract with private state goes out only once the backup that holds it is in
//     its place, and the person has the code: setUpBackup(), codeQuestion(), confirmCode().
// Every result a person may see carries exactly one default recommendation (Advice, start/advice.ts), also when it cannot
// start at all (a locked wallet, a changed device secret, no storage): startCallGuard() then throws a StartError with it.
import { batchName, CallNotStoredError, checkBatch, lockKeyOf, keyOf, CallCancelledError, createCallGuard, indexerChain, IndexedDbJournalStore, InvariantError, loadSdk, PendingCallError, NotSentError, wasNotSent, isSideKey, stateHash, type CallStage, type CallResult, type GuardEvent, type ChainReader, type JournalEntry, type JournalStore, type Liveness, type Sdk, type SettleResult, type Outcome } from '../src/browser.ts';
import { REAL_CLOCK, REFUSED_SETTLE_MS } from '../src/guard.ts';
import { webLocksLiveness } from '../src/lock/weblocks.ts';
import { behindOf, timed } from '../src/core/time.ts';
import { again, listAll } from '../src/core/again.ts';
import { otherScope } from '../src/core/decide.ts';
import { asPressed, otherInput, requestOf, sameRequest } from '../src/core/request.ts';
import { addressOf } from '../src/core/hash.ts';
import { overlay } from '../src/core/overlay.ts';
import { inLocalStorage, toldLog, TOLD_ROWS, type Witness, type Press, type ToldRow } from '../src/told.ts';
import { batchArgs } from '../src/batch.ts';
import { badProviders, mayBalanceSend, ofContract, sayMaySend, type ContractProviders } from '../src/providers.ts';
import { accountText } from '../src/core/account.ts';
import { createVault, deviceSecret, H, webLocks, VaultStateMissingError, VaultStateExistsError, VaultNetworkError, type KnownNetwork, type CopyStore, type Vault, type LockManagerLike } from '../vault/index.ts';
import { DEPLOYMENT, type AnchorReader } from '../portable/index.ts';
import { accountNow, AccountChangedError } from './account.ts';
import { idbCopies } from './copies.ts';
import { createBackups, shareSheet, type BackupNeed, type BackupPlace, type BackupResult, type BackupScreen, type ConfirmResult, type RestoreResult, type SetUpResult, type ShareSheet } from './backup.ts';
import { baseOf, leave, strayed, type Aside, type AsideStore } from './aside.ts';
import { namesOf, oldNames, olderStores, OldStoreError, oldStoresHere, ownNames, type OldAt, type OldFound } from './older.ts';
import { otherAccounts } from './otheraccount.ts';
import { firstReads } from './first-read.ts';
import { keysChanged } from './keycheck.ts';
import { autoFolder, idbAuto, type AutoFolder, type AutoState, type AutoStore } from './autofile.ts';
import { browserMachine, memoryKeys, type BackupStore, type KeptKey, type KeyStore } from './place.ts';
import { checkOnce, createOnce, OnceUsedError, type OnceSpec } from './once.ts';
import { sameDeploy, type SameDeploy } from './again.ts';
import { givenWith, specNow, type CallTxOptions } from './given.ts';
import { createWaits, pressIn, type Waits } from './waits.ts';
import { limited } from '../src/chain/limit.ts';
import { checkVersion, createVersions, NO_LOCK, type VersionOptions } from './version.ts';
import { afterwards, answered, NoAnswerError, quietly } from './soon.ts';
import { turnLine } from './turns.ts';
import { createSteps, noted, STEPS, type Steps, type StepsOutcome } from './steps.ts';
import { createTransfers, transferTools, PAYMENT, type TransferOutcome, type TransferSpec, type TransferTools, type TransferWallet } from './transfer.ts';
import { fateOf, minutesLeft } from './sides.ts';
import { createClosing, forPerson, settledOf, type ClosingGuard } from './closing.ts';
import { createDeploys, idOf, type DeployOutcome, type DeploySpec } from './deploy.ts';
import { authorityTools, createAuthority, keepGiven, NEXT_KEY, type AuthorityOutcome, type AuthoritySpec, type AuthorityTools } from './authority.ts';
import { isElsewhere, otherTabs, type Begun } from './othertab.ts';
import { inLine, walletLine } from './wallet.ts';
import { connector } from './connect.ts';
import { handsOver } from './nodesays.ts';
import { precheck, zeroDust, type WalletToAsk } from './precheck.ts';
import { putBack, whyGone } from './removed.ts';
import { underOtherAdvice, otherTabDone, newStored, removedAdvice, adviceForVersion, versionHeld, versionWaits, aboutWhen, adviceForEarlier, adviceForError, adviceForFailure, adviceForJoin, turnedAway, adviceForOutcome, adviceForPrecheck, adviceForStall, codeOfCause, detailOf, doneElsewhere, noting, NOTE, SAY, textOf, type Advice, type AdviceCode, type CallStatus, type Lang, type Program } from './advice.ts';
import { unreadStore } from './unread.ts';

export type { Advice, AdviceCode, CallStatus, First, Lang } from './advice.ts';
export type { BackupNeed, BackupPlace, BackupResult, BackupScreen, ConfirmResult, RestoreResult, SetUpResult } from './backup.ts';
export type { BackupStore } from './place.ts';
export type { AutoState } from './autofile.ts';
export type { DeployOutcome, DeploySpec } from './deploy.ts';
export type { AuthorityOutcome, AuthoritySpec } from './authority.ts';
export type { CallTxOptions } from './given.ts';
export { onlyBalances, type ContractProviders } from '../src/providers.ts';
export { NotSentError } from '../src/browser.ts';
export { OldStoreError } from './older.ts';
export type { Migrate, VersionOptions } from './version.ts';
export type { Step, Steps, StepResult, StepsOutcome } from './steps.ts';
export type { TransferOutcome, TransferOutput, TransferSpec, TransferWallet } from './transfer.ts';
export { idbCopies } from './copies.ts';
export { newOnceSecret, onceId, type OnceRequest, type OnceSpec } from './once.ts';

export interface StartOptions {
  /** The midnight-js providers the DApp already builds. Its privateStateProvider is replaced by the vault. */
  providers: any;
  /** A short name for this DApp's stores on this device (IndexedDB database names start with it). */
  name: string;
  /** Indexer GraphQL v4 URL, the http one (as given to indexerPublicDataProvider). */
  indexerUri: string;
  /**
   * How the requests this page is waiting for turn out (from the built-in watch): called when that changes, and once after a
   * press that ended in "wait". Every request that is still being checked is in it each time (advice.kind 'auto': the send
   * button stays off), and every outcome once in this page: show its advice.text. [] : nothing is being checked. Left out: a
   * call that is running right now (its own press says how it ends) and a refused one that nothing waits for.
   * I54: a call of this page that has handed nothing over yet after a minute (the proof or the wallet does not answer) is in it
   * too, each time until that is over, with cancel(): advice.kind 'show', code 'not-sent-yet'. Nothing is cut off by itself.
   */
  onChange?: (recoveries: Recovery[]) => void;
  /**
   * What to say beside the backup button: one sentence while something stored on this device is in no backup file made (or
   * restored) here ('backup-missing', 'backup-stale'), or while a restore was cut off ('restore-unfinished'); null once that is
   * over. Called after the start, after a call, and whenever what is stored changed; it never holds up a call. A file that
   * was made counts, whether the person saved it or not: this cannot be known here.
   */
  onBackup?: (advice: Advice | null) => void;
  /**
   * 'first' (default): a request goes to the wallet only once a backup that holds the private state of its contract is in its place and the person gave a part of the recovery code back; before that it ends as 'not-sent' ('backup-first',
   * sendAgain: true) and onBackupNeeded is called. A request that is open already is never held up by it; a contract without
   * private state waits as well (I200: the record of what was sent is on this device), and so does a payment (transfer()). Where the person saves the
   * file by hand, a call goes with the file from before the press: what it changes is lost with the device until a new file is saved (`strict: true`: every call waits). Needs onBackupNeeded. 'remind': only the notice (onBackup).
   */
  backup?: 'first' | 'remind';
  /**
   * Open the app's backup screen, with need.advice.text: its button calls setUpBackup(). Called after a press that was stopped for the backup, once
   * per press. Where the person saves the file by hand (Firefox, Safari), also while a deployment, a payment, a step or a key replacement waits right
   * before it is sent (I205): the same button gives the file that holds it, and it goes. need.cancel is there then: close the screen without sending.
   */
  onBackupNeeded?: (need: BackupNeed) => void;
  /**
   * Where the app keeps its users' backups (docs/BACKUP-STORE.md has the client and a server of 52 lines): sealed text under an id made from the
   * recovery code. With it the code alone brings everything back. Without it: a folder into which the browser writes by itself, or a file the person saves.
   */
  backupStore?: BackupStore;
  /**
   * Whether a request waits until the backup holds it. Without it (I248): always where the page writes the backup by itself (`backupStore`, a chosen folder): not
   * written, not sent, and the person is asked whether to wait, save a file, or go on without. true: also where the person saves a file by hand, every time.
   * false: only the first request of a contract, deployments, payments, steps, key replacements; a later one waits 4 seconds at most and goes (`backup: 'behind'`), and can be lost with the device.
   */
  strict?: boolean;
  /**
   * Only for an app that holds the wallet itself (a server, a wallet inside the app): gives back what the wallet booked for a
   * request that was stopped after the wallet had balanced it, and never sent. tx: what your walletProvider.balanceTx returned.
   *   releaseUnsent: async (tx) => wallet.revertTransaction(await toWallet(tx))
   * toWallet: the same step your submitTx takes before wallet.submitTransaction. Given anything else, the wallet SDK does nothing and says nothing.
   * Wallets behind the DApp connector (Lace) have no such call: leave it out. What it throws changes nothing for the request.
   */
  releaseUnsent?: (tx: unknown) => unknown;
  /**
   * I903: only where whoever pays the fee also sends the transaction and gives it a later time to live (a fee server): the longest time, in ms from when it is asked, that it gives.
   * When its answer is lost, nobody but it knows that time: a request is then waited for this long, and not pressed again into a second one. Left out: it leaves the time as it is.
   */
  payerTtlMs?: number;
  /**
   * The connected wallet (ConnectedAPI of the DApp connector: what connect() gave), when it pays the fee: asked before each proof, half a second at
   * most, and a request that is certain to fail stops there, before anyone waits for it: 'wallet-disconnected', 'wallet-locked', 'not-enough-funds' (no
   * DUST at all), 'other-network', 'network-down'. Whatever it does not say for certain changes nothing (I173).
   * It is also what tells that the person switched the wallet to another account (I199): asked at each press, and before anything is balanced or handed
   * over. Left out: only providers.walletProvider is asked, and one that keeps the keys it got when the page connected never tells.
   * When somebody else pays the fee, give { getShieldedAddresses: () => wallet.getShieldedAddresses() } alone: the DUST of this wallet says nothing then.
   * With balanceUnsealedTransaction in it, this wallet is taken for the one that pays, and providers.walletProvider.balanceTx for one that never sends the transaction: never give it
   * whole when balanceTx asks a server that sends (I460; docs/START-DETAILS.md).
   * transfer() needs its makeTransfer and submitTransaction.
   */
  wallet?: WalletToAsk & Partial<TransferWallet>;
  /**
   * I388-I390: names of the stores this app used before call-guard/start, when it gave them names of its own (midnightDbName of levelPrivateStateProvider, the name of the journal of
   * createCallGuard). 'midnight-level-db', the name midnight-js uses by itself, is always looked for. Where one of them holds something of a contract
   * of which this version holds nothing, or cannot be read enough to say, join() and joinAsNew() of that contract are refused before anything is written or sent for it: this version does not bring that data over. Node: names of folders (looked for in dir, one below it, and where the program was started) or paths.
   */
  oldStores?: readonly string[];
  /** Only when the data in exactly these stores may stay unused: join() and joinAsNew() go on beside them as if they were not there, and do not touch them. Whoever has such data loses the use of it in this version (state and signing key). There is no "all". */
  startAsNewBeside?: readonly string[];
  /** Language of Advice.text. Default: 'ko' when navigator.language starts with ko, else 'en'. */
  lang?: Lang;
}

/**
 * Not for a browser DApp: what tests, the lab or a Node script put in place of the browser's own pieces. Every field is
 * optional; leaving all of them out is the start path.
 */
export interface StartEnvironment {
  journal?: JournalStore;
  /** The journal of deployments: another store than `journal`. With `journal` and without it, deploy() sends nothing. */
  deployJournal?: JournalStore;
  /** The journal of payments: a third store. With `journal` and without it, transfer() sends nothing. */
  transferJournal?: JournalStore;
  /** What transfer() reads of the wallet's transaction (default: the ledger package). */
  transferTools?: TransferTools;
  /** The second place of every stored value (I80). With `journal` or `levelFactory` and without it: none. */
  copies?: CopyStore;
  /** Wraps the vault for the guard and everything else in here (not for the app's own view): for a test that cuts between its steps. */
  store?: (vault: Vault) => Vault;
  liveness?: Liveness;
  locks?: LockManagerLike;
  levelFactory?: (name: string) => any;
  password?: () => string | Promise<string>;
  /** makeBackup() and restoreBackup() read the network through anchor(), or, without it, through indexerUri. */
  chain?: ChainReader & { anchor?: () => Promise<{ height: number; blockHash: string; chainTime: string }> };
  sdk?: Sdk;
  /** findDeployedContract (default: @midnightntwrk/midnight-js-contracts). */
  find?: (providers: any, options: any) => Promise<any>;
  /** createUnprovenDeployTx (default: the same package). */
  buildDeploy?: (providers: any, options: any) => Promise<any>;
  /** sameDeploy of start/again.ts; with buildDeploy and without it, a refused deployment is never gone on with (I73). */
  sameDeploy?: SameDeploy;
  /** What replaceAuthority() takes from midnight-js and the ledger (default: the packages). */
  authority?: AuthorityTools;
  /** The folder in which setUpBackup() lets the browser keep a file by itself (default: the browser's window for a folder; with `journal` and without it: none). */
  autoFile?: AutoFolder;
  /** Which set of stores counts (start/aside.ts, I245; default: an IndexedDB of its own). Whoever gives it gives the stores of that set too. */
  aside?: AsideStore;
  /** I388: what the app kept before call-guard/start, of this contract (default: the databases of the browser; with `journal` and without it: not looked for). */
  older?: (at: OldAt) => Promise<OldFound>;
  /** I902: what tells this machine from another one (default: the few things a page sees of it; with `journal` and without it: nothing). */
  machine?: () => string | undefined;
  /** ./node: a program, with nobody at a button: what a few sentences say then. */
  program?: Program;
  /** ./node: runs `then` once the app has the session (default: right after startCallGuard() returned it). I302: `recovered` speaks before onChange. silent: it started without an answer of the network (I301). */
  handed?: (then: () => void, silent: boolean, /** I760. */ odd: () => Promise<readonly string[]>) => void;
  /** ./node (I860): asked before what may be the first request of a machine, and before it joins: one that has nothing of its own yet takes over the backup that is there by now. Never throws. */
  anew?: () => Promise<unknown>;
  /** ./node (I722): what a process that ended had told and could not write down (toldBefore), and what this one has told and not written yet (owes, start/soon.ts). */
  toldBefore?: readonly string[]; owes?: (ids: readonly string[], held: boolean) => () => void;
  /** Where the key of the backups is kept (default: IndexedDB; with `journal` and without it: in memory). */
  keys?: KeyStore;
  /** The recovery code of a device that has none yet (./node: from a secret; default: drawn here). */
  code?: string;
  /** I901: what goes the way of the app's own notes (default: localStorage of the page; with `journal` and without it: none). */
  witness?: Witness;
  /** The phone's share sheet (default: navigator.share). */
  share?: ShareSheet;
  timing?: { /** I274: for all that is read of the network while it starts (10 s), and after how long somebody hears of it (2 s). */ startMs?: number; startSayMs?: number; zeroMs?: number; backupMs?: number; fileMs?: number; laterMs?: number; retryMs?: number; tidyMs?: number; handMs?: number; askMs?: number; /** How long after a result was given back the journal says that it was told (I206). */ toldMs?: number; waitMs?: number; /** I761: how long a program's request waits for one that is at the front of the line (2 min). */ turnMs?: number; stallMs?: number; pollMs?: number; ttlMarginMs?: number; watchMinMs?: number; refusedSettleMs?: number; contractWaitMs?: number; /** I199: how long the wallet may take to say which account it has. */ accountMs?: number; /** I252: how long a person may take for the wallet's window when it is connected again. */ connectMs?: number; /** I203: how long the indexer may take for one answer (start/soon.ts). */ chainMs?: number };
}

/** One open call after recovery, with its one recommendation. */
export interface Recovery {
  key: string; circuitId?: string; outcome: Outcome; detail: string;
  /** Of a call: the contract it is on. */
  contractAddress?: string;
  /** Of a call that succeeded on chain (outcome 'stored', and 'landed-but-changed' and 'double-landing', which this device cannot finish by itself, I474): its transaction, as `result.txId` of a press that heard the end: for what the app looks up after a request. Not on one that landed in part: an app takes it for a success. */
  txId?: string;
  /** Why, machine-readable (SettleReason), when the guard gave one: e.g. 'double-landing', 'refused-until-ttl', 'resent'. */
  reason?: string;
  /** I640: only in `earlier`: the press that carries it was the same request (requestId, or the same arguments), possibly with other input, and nothing of its own was sent. With ok: true this row is that one landing, not a second one: its txId is that of `result`. */
  firstInput?: true;
  /** When this request was pressed (ISO, this device's clock). `advice.text` ends with it too, so that a person can tell two requests apart. */
  pressedAt?: string;
  /** Safe to start the same request again (after dropped; S8 / I47: one the wallet refused, through this start path only). A program does so by itself only without advice.first (I297). */
  sendAgain: boolean;
  advice: Advice;
  /**
   * I55: what the circuit returned, on a request that is stored ('saved', 'refused-landed'): the press that made it never got it.
   * It stays until acknowledge() or the press that is told. Absent when there is none to give; resultMissing then says why:
   * 'not-recorded' (nothing was noted for this one) or 'not-encodable' (a class instance, for example, which the journal cannot carry).
   * Private data: `advice`, `detail` and the errors never carry it, and it is not enumerable: a row that is logged or sent as JSON
   * does not take it along (nor does a copy made with { ...row }: read it off the row itself).
   */
  result?: unknown;
  resultMissing?: 'not-recorded' | 'not-encodable';
  /**
   * Only on a contract deployment (deploy()). onChain: the chain shows the contract at contractAddress; with outcome 'stored' its
   * signing key and first private state are on this device: join() it. Before that the address is not a contract yet.
   */
  deployment?: { contractAddress: string; privateStateId?: string; kind?: string; onChain: boolean };
  /** Only on a replacement of a contract's signing key (replaceAuthority()) that was cut off. outcome 'stored': the new key counts, and it is on this device. */
  authority?: { contractAddress: string };
  /** Only on steps (contract.steps()) that were cut off: `done` of `of` are done. sendAgain: calling the same steps again goes on with the next one. */
  steps?: { name: string; contractAddress: string; privateStateId?: string; done: number; of: number };
  /** Only on a payment (transfer()) that was cut off. outcome 'stored': the chain shows it, under txId. sendAgain: pressing this payment again sends the same transaction on. */
  payment?: { paymentId?: string; txId?: string };
  /**
   * On a request that landed and nobody was told: 'saved' of one that was cut off (reason 'landed-untold'), and
   * 'refused-landed' (the wallet said it refused it). Call it when the person has seen it (a button, a closed notice), not
   * from onChange by itself. Until then it is shown again at every start, and the next press of the same request (after a
   * refusal: of any request) on this private state is not sent, once ('already-done'): nothing is done twice when an app
   * never calls this. Never throws.
   * On a row of `recovered` or onChange that says 'did-not-land' (I145): until then, or until a later request there succeeds, it is said at every start.
   * On one that this device cannot finish by itself ('landed-but-changed', 'double-landing', 'partly-landed', I244): the person goes on with
   * the data that is here. What the request made is put aside, and is offered when the contract refuses a later request.
   */
  acknowledge?: () => Promise<void>;
  /**
   * I54: only on a request of this page that has handed nothing over yet (advice 'not-sent-yet', from onChange): the person
   * does not want to wait any longer. It is then never sent, whatever the proof or the wallet still answers, and its own press
   * ends as 'cancelled' (sendAgain: true): the same request, or another one, can be pressed at once. Too late (the wallet has
   * it by now): nothing changes, and onChange says so ('cancel-too-late'). For a button; as an onclick handler it does. Never throws.
   */
  cancel?: () => Promise<void>;
}

/**
 * earlier (ACCEPTANCE-RC3-R2 CE1b): this press found an earlier request of the same private state still open, and this is what became of
 * it (or how it stands). With ok: true and advice 'saved', BOTH requests are on chain: show earlier.advice.text too.
 * With earlier.firstInput (I640) there is one landing: the request of an earlier press, with what was put in then; earlier.advice.text says so.
 * setUp: this press was stopped for the backup; calls onBackupNeeded once more (for a button beside the sentence).
 * acknowledge (I244): what "OK" beside the sentence does: as on Recovery; with 'contract-refused', the next press uses the data that was put aside.
 * backup: 'behind': the request went, and its backup could not be written in time; it is tried again by itself, and onBackup says so until then.
 */
export type CallOutcome =
  | { ok: true; result: CallResult; earlier?: Recovery; backup?: 'behind' }
  | { ok: false; status: CallStatus; sendAgain: boolean; advice: Advice; error: unknown; earlier?: Recovery; backup?: 'behind'; setUp?: () => void; acknowledge?: () => Promise<void> };

/** privateStateId: left out for a contract without private state (I56): join() then needs nothing stored, and its calls are guarded all the same. */
export interface JoinSpec { contractAddress: string; privateStateId?: string; compiledContract: unknown; circuitIds?: readonly string[];
  /**
   * The maintenance signing key of this contract, where the person or the app has it already (midnight-js findDeployedContract takes the same). It is stored on this device and is in its backups,
   * unless the contract takes the key that is here and not this one (I480).
   */
  signingKey?: unknown;
  /** For circuits that call once() of compact/once.compact (I70-I72): the ledger is looked at before anything is proved. */
  once?: OnceSpec;
  /**
   * This contract's own zkConfigProvider and proofProvider, where the ones given to startCallGuard are those of another kind of contract (I233).
   * One session, one backup and one recovery code then serve them all. Left out: the session's.
   */
  providers?: ContractProviders }
/**
 * The circuits of a contract with what they take. C: the `Contract` type of your compiled contract (compactc writes it into contract/index.d.ts): cg.join<Contract>(spec). Then a number where a
 * circuit takes a bigint does not compile. Without it any circuit and any argument does, and a wrong one is told at the press ('app-bug', I329).
 */
export type CircuitCalls<C = unknown> = C extends { provableCircuits: infer P } ? { [K in keyof P]: P[K] extends (context: any, ...args: infer A) => unknown ? (...args: A) => Promise<CallOutcome> : never } : Record<string, (...args: unknown[]) => Promise<CallOutcome>>;
export interface Joined<C = unknown> {
  contractAddress: string; privateStateId?: string;
  /** callTx.<circuit>(...args): never throws; ok: false carries one Advice. */
  callTx: CircuitCalls<C>;
  /**
   * callTx for a circuit that pays a shielded coin to somebody else: midnight-js needs the recipient's encryption key beside
   * the coin public key in the arguments, and sends nothing without it ('recipient-key-missing').
   *   contract.callTxWith({ additionalCoinEncPublicKeyMappings: new Map([[coinPublicKey, encryptionPublicKey]]) }).pay(to, amount)
   * The keys are no part of "the same request" (circuit and arguments).
   * requestId: a name of your own for a request whose arguments are new at every press (I230). patchState: what the private state must hold for it (I231):
   *   contract.callTxWith({ requestId: `deposit:${roomId}`, patchState: (s) => ({ ...s, amount }) }).deposit(freshNonce)
   * Guarded as callTx is. Throws only for options that are wrong before anything runs.
   */
  callTxWith(options: CallTxOptions): CircuitCalls<C>;
  /**
   * Several calls of this contract in ONE transaction, guarded as one request:
   *   contract.batch([{ circuit: 'approve', args: [to] }, { circuit: 'pay', args: [to, amount] }])
   * result.result holds what each circuit returned, in order. The arguments are given up front: a call cannot use what an
   * earlier one of the same batch returned. Throws only for a batch that is wrong before anything runs: fewer than two
   * calls, a circuit this contract does not have, or one with `once`.
   */
  batch(calls: readonly { circuit: string; args?: readonly unknown[] }[], options?: CallTxOptions): Promise<CallOutcome>;
  /**
   * Calls that belong together, one after another, gone on with after a cut (I187-I191):
   *   contract.steps(`settle:${id}`, { reveal: (c) => c.callTx.reveal(id), item: (c) => c.callTx.claimItem(id), money: (c) => c.callTx.claimProceeds(id) })
   * Pressed again with the same name, the steps that are done are not called: their results come from this device. It stops at the
   * first one that is not done (`step`, with that call's advice). Each step has a name of your own: a later version of your app may
   * add, change or leave out steps that are not done yet, but keeps the names and the order of those that are ('app-bug' if not).
   * Throws for a name or list that is wrong, and what a function of yours throws; the calls themselves never throw.
   */
  steps(name: string, list: Steps): Promise<StepsOutcome>;
  /** The handle findDeployedContract returned (its own callTx is not guarded: use the one above). */
  deployed: any;
}
/** acknowledge: "OK" beside the sentence, as in Recovery (join({ version }) while a request waits for the person: its end, and then the page is loaded again). */
export type JoinResult<C = unknown> = { ok: true; contract: Joined<C> } | { ok: false; advice: Advice; error: unknown; acknowledge?: () => Promise<void> };

export interface StartSession {
  /**
   * Attach to a deployed contract. Opens the state this device holds; never makes a new one (N1).
   * version, migrate (I234): for an app whose private state has changed its shape. version: the number of the shape this page works with, from 1 on; what was
   * stored without one has 0. A lower number here: migrate(state, from) makes the new state, once, while no request is open. A higher one: this page is the
   * old one, and it writes and sends nothing for this contract ('app-outdated': load the page again).
   */
  join<C = unknown>(spec: JoinSpec, options?: VersionOptions | { version?: undefined; migrate?: undefined }): Promise<JoinResult<C>>;
  /** Only when the person said "I am new here": stores the first state if none is stored, then joins. */
  joinAsNew<C = unknown>(spec: JoinSpec, initialPrivateState: unknown, options?: { /** Of the first state; left out: the one join() was called with on this page. */ version?: number; migrate?: VersionOptions['migrate'] }): Promise<JoinResult<C>>;
  /**
   * Deploys a contract and joins it. Its address, maintenance signing key and first private state are written on this device
   * before anything is sent, and are usable at once after a deployment that was cut off: `recovered` / onChange then give a
   * Recovery with `deployment`. While an earlier deployment with this privateStateId is not known to have ended nothing new is
   * sent; one that landed and nobody was told holds the next deploy() once ('already-done', contractAddress). Never throws,
   * except for a spec that is wrong before any person sees the page.
   */
  deploy(spec: DeploySpec): Promise<DeployOutcome>;
  /**
   * Replaces the maintenance signing key of a contract by a new one (midnight-js: contractMaintenanceTx.replaceAuthority). The
   * new key is stored on this device, and is in its backups, before anything is sent; it takes the old one's place when the chain
   * shows it. Cut off, it is finished at the next start: `recovered` / onChange then give a Recovery with `authority`. Never
   * throws, except for a spec that is wrong before any person sees the page.
   */
  replaceAuthority(spec: AuthoritySpec): Promise<AuthorityOutcome>;
  /**
   * Pays out of the person's wallet, once per paymentId (I183-I186): the connector's makeTransfer, then submitTransaction, with the
   * transaction written down on this device (and in its backups) in between. Pressed again after no answer, a closed tab or a refusal it
   * sends the same transaction, never a second one; pressed again when it is paid it says so ('already-done', txId). Needs
   * StartOptions.wallet. Never throws, except for a spec that is wrong before any person sees the page.
   */
  transfer(spec: TransferSpec): Promise<TransferOutcome>;
  /** Look at the chain for every open call now (also run at start and by the built-in watch). Never throws: what of this device cannot be read now is a row of its own that says so (I324). */
  recover(): Promise<Recovery[]>;
  /**
   * One encrypted file with everything this device holds: private states, contract signing keys and open calls, also in the
   * middle of a call. Save `file` (its name ends in .cgbackup) and show `code`: the recovery code of this device, the same
   * every time. For a button, not for a timer: a file nobody saved ends the reminder. Never throws; nothing is uploaded.
   */
  makeBackup(): Promise<BackupResult>;
  /** Ends the backup that setUpBackup() switched on (a folder, the store); what is written there stays, and says of itself that it is an old one from now on. */
  stopKeepingBackup(): Promise<Advice>;
  /**
   * I161: for the button of the backup screen. Prepares the backup in the best place there is (backupStore, the browser's window
   * for a folder, a phone's share sheet, a file to save; or the one in `with`), and does whatever is missing when it is pressed again:
   * a permission, another folder, taking over from another device. I90-I93, 'window' (Chrome, Edge; elsewhere 'auto-backup-unavailable'): the person picks a folder once; this device keeps
   * one file of its own in it, written again when what is stored changes and right before a request goes to the wallet. The files of other devices there are read and never written over: when one of them went on, that
   * is 'changed-elsewhere' (I290-I295). With showCode and ask it also shows the recovery code and asks a
   * part of it back: afterwards only `advice` is left to show. Without them the app does that: save `file` if there is one, show
   * `code` until the person says it is written down, hide it, ask codeQuestion() and pass the answer to confirmCode(). confirmed:
   * that is done; pressed again after that, it shows the code again. Throws only what showCode, ask or saveFile throw.
   */
  setUpBackup(options?: { with?: BackupPlace } & BackupScreen): Promise<SetUpResult>;
  /** Which part of the code to ask for: `text` is the question. */
  codeQuestion(): { group: number; text: string };
  /** The four characters asked for, or the whole code. After three wrong answers `code` is there again: show it once more. Never throws. */
  confirmCode(typed: string): Promise<ConfirmResult>;
  /**
   * This device goes on with this account: takes the newest backup from backupStore (or from the chosen folder), and writes there from now on. Never throws. ok: false
   * with 'backup-older' (what is there is an old one, I198): `advice` says so, and the same press once more goes on with it. ok: false with
   * 'changed-elsewhere': the other device's backup is not there any more, so there is nothing to take; setUpBackup() goes on with the data of this one (I555).
   */
  takeOver(): Promise<RestoreResult>;
  /**
   * The last way out, for a person who can keep nothing anywhere: requests go without a backup from now on, and onBackup says so each time
   * ('backup-without'). When another device goes on with this data, or may ('changed-elsewhere', 'backup-first'), this press only says what
   * two devices from one state mean, and the same press once more goes on (I195). Never throws.
   */
  continueWithout(): Promise<Advice>;
  /** Deletes what this device put into backupStore (needs its delete()): 'backup-forgotten'. What another device wrote there since stays: 'changed-elsewhere'. The data on this device stays. Never throws. */
  forgetBackup(): Promise<Advice>;
  /** Which button to show: 'unavailable' (no window for a folder in this browser), 'off', 'on' ('empty': on, not written yet), 'paused', 'lost' (the folder is not there) or 'other' (press setUpBackup() again). */
  autoBackup(): Promise<AutoState | 'unavailable'>;
  /**
   * Brings a backup file (what the person picked) onto this device with the recovery code they typed, and goes on with the
   * calls that were open. Never overwrites a newer state or one that went another way. Then join() again. Never throws.
   * file null: the newest backup in backupStore, with the code alone; without a backupStore, in Chrome and Edge, the newest one in the folder the person picks now.
   */
  restoreBackup(file: Blob | string | null, code: string): Promise<RestoreResult>;
  /** What recover() found when the session started. Once read here, an outcome is not given to onChange a second time. */
  readonly recovered: Recovery[];
  /**
   * I84: takes back the last change the app itself made to a stored private state (set, remove or update through `vault` or
   * `providers`): the value before it is stored again, and the one it replaces is kept, so a second time undoes the first.
   * false: nothing is kept, a request of this private state is still being checked, or one landed after the change (its result
   * builds on the change, so the older value would no longer fit the contract; `vault.keptState()` still gives it to look at).
   */
  undoChange(spec: JoinSpec): Promise<boolean>;
  /**
   * Forgets what the person's own decisions put aside for this private state: the side not taken after 'backup-parted', and what a request made that they closed with "OK" (acknowledge). Until then
   * such a value stays on this device, to be offered once the contract refuses a request. The private state that is stored is not touched. For an app that erases (START-DETAILS, "erase"). Cannot be taken back.
   */
  forgetPutAside(spec: Pick<JoinSpec, 'contractAddress' | 'privateStateId'>): Promise<void>;
  /** The providers with the vault in place (for anything the start path does not do; a deployContract() with them is not protected: use deploy()). */
  providers: any;
  /** The pieces, for anything the start path does not do. */
  guard: ReturnType<typeof createCallGuard>; vault: Vault;
  /** The guard of the deployments (its circuitId is '(deploy)'); undefined on a device that has not deployed. */
  readonly deployGuard: ReturnType<typeof createCallGuard> | undefined;
  /** Stops the built-in watch. A program that ends itself right after waits for it: what its last presses told is written down then (I206, half a second at most). */
  stop(): Promise<void>;
  /** For a program that ends by itself (Node): what is still to be written into the backup is written, 10 seconds at most, then stop(). Never throws. */
  close(): Promise<void>;
}

/**
 * startCallGuard() could not start (ACCEPTANCE-RC3: it threw without a recommendation). `advice` is the one thing to show,
 * `cause` the original error. Nothing was sent and nothing stored was removed. A mistake in the options themselves (no name,
 * no indexerUri...) stays a plain Error: that is for the developer, before any person sees the page.
 */
export class StartError extends Error {
  readonly code = 'CALL_GUARD_START';
  readonly advice: Advice;
  /**
   * I245: only where this device can never open its data again (another key, a damaged record, a network that was made anew): "OK" beside the sentence. The data is
   * left where it is, and the next start begins beside it; the person then restores a backup. It loads the page again; a program starts again by itself.
   */
  readonly setAside?: () => Promise<void>;
  constructor(advice: Advice, cause: unknown, setAside?: () => Promise<void>) {
    super(`call-guard/start: ${advice.code}: ${String((cause as Error | undefined)?.message ?? cause).slice(0, 200)}`, { cause });
    this.name = 'StartError'; this.advice = advice; if (setAside) this.setAside = setAside;
  }
}

/** portable's anchor over a chain reader given in StartEnvironment. */
const anchorOfChain = (chain: ChainReader, head: NonNullable<NonNullable<StartEnvironment['chain']>['anchor']>): AnchorReader => ({
  async read() {
    const id = typeof chain.identity === 'function' ? await chain.identity() : { network: await chain.genesis() };
    const o = 'origin' in id ? id.origin : undefined;
    return { ...(await head.call(chain)), genesis: id.network, ...(o ? { origin: { hash: o.hash.toLowerCase().replace(/^0x/, ''), time: new Date(o.time).toISOString() } } : {}) };
  },
});

/** The vault asks the app's reader for the head of the chain too, when it can tell. */
const withAnchor = (chain: ChainReader, given: StartEnvironment['chain']) => (typeof given?.anchor === 'function' ? { ...chain, anchor: () => given.anchor!() } : chain);
/** Everything start/ keeps with vault.record(). */
const RECORDS = ['backup', 'deploys', 'news', 'steps', 'payments', 'going', 'fresh', 'closed', 'told', 'plain'];
/** I266: of these, the ones this device can do without: a backup is set up once more (the person is asked for it before the next request), the rest is noted again. No reason to put intact data aside. */
const NOTES = ['backup', 'news', 'going', 'fresh', 'told', 'plain'];
/** The key beside the file handle: a CryptoKey that cannot be read out goes into IndexedDB as it is. */
const keptKeys = (s: AutoStore<KeptKey>): KeyStore => ({ get: () => s.get(), set: (k) => s.set(k) });

const langNow = (): Lang => String((globalThis as any).navigator?.language ?? 'en').toLowerCase().startsWith('ko') ? 'ko' : 'en';

export async function startCallGuard(opts: StartOptions, env: StartEnvironment = {}): Promise<StartSession> {
  let end = (_refused: boolean) => {};
  try { const s = await begin(opts, env, (f) => { end = f; }); end(false); return s; } catch (error) { end(true); throw error; }
}
async function begin(opts: StartOptions, env: StartEnvironment, onEnd: (f: (refused: boolean) => void) => void): Promise<StartSession> {
  if (!opts || typeof opts !== 'object') throw new Error('call-guard/start: startCallGuard({ providers, name, indexerUri })');
  { const app = opts; opts = { ...app, onChange: quietly(app.onChange, app), onBackup: quietly(app.onBackup, app), onBackupNeeded: quietly(app.onBackupNeeded, app) } as StartOptions; } // I346
  const { providers: given, name, indexerUri } = opts;
  if (!given || typeof given !== 'object') throw new Error('call-guard/start: providers (the midnight-js providers) are required');
  if (typeof name !== 'string' || !/^[A-Za-z0-9._-]{1,64}$/.test(name)) throw new Error('call-guard/start: name must be 1-64 letters, digits, ".", "_" or "-"');
  if (!env.chain && (typeof indexerUri !== 'string' || !/^https?:\/\//.test(indexerUri))) throw new Error('call-guard/start: indexerUri (the indexer GraphQL v4 http URL) is required');
  const networkId = given.config?.networkId;
  if (typeof networkId !== 'string' || !networkId) throw new Error('call-guard/start: providers.config.networkId is required (midnight-js MidnightConfig)');
  const wallet = given.walletProvider;
  if (typeof wallet?.getCoinPublicKey !== 'function') throw new Error('call-guard/start: providers.walletProvider.getCoinPublicKey() is required (it names the account)');
  const lang = opts.lang ?? langNow(), before = oldNames(opts);
  const show = (code: AdviceCode): Advice => ({ kind: 'show', code, text: textOf(code, lang) });
  if (opts.backup !== undefined && opts.backup !== 'first' && opts.backup !== 'remind') throw new Error("call-guard/start: backup must be 'first' or 'remind'");
  if (opts.backupStore !== undefined && (typeof opts.backupStore?.get !== 'function' || typeof opts.backupStore.put !== 'function')) throw new Error('call-guard/start: backupStore must have get(id) and put(id, text, { ifVersion })');
  const backupFirst = opts.backup !== 'remind';
  // said on the first day of development, not at a user's first request: without a screen every request would only be turned away
  if (backupFirst && typeof opts.onBackupNeeded !== 'function') throw new StartError({ ...show('app-config'), text: SAY.backupNoScreen[lang] }, new Error("backup: 'first' (the default) needs onBackupNeeded; or write backup: 'remind'"));
  /** One stage of starting: what it throws becomes a StartError, by its own kind or else by the stage. */
  const stage = async <T>(otherwise: AdviceCode, run: () => T | Promise<T>): Promise<T> => {
    try { return await run(); } catch (error) { throw asideOf(adviceForFailure(error, otherwise, lang), error); }
  };
  // I274: one limit for all that is read of the network before the page is there, and a word when it takes long
  let waiting = false, over = () => {}, go = () => {}; const slow: Recovery = { key: '', outcome: 'offline', detail: 'startCallGuard() is waiting for the indexer', sendAgain: false, advice: { ...show('offline'), text: SAY.startWaits[lang] } };
  const reads = firstReads(env.chain ? limited(env.chain, env.timing?.chainMs) : indexerChain(indexerUri!), { ms: env.timing?.startMs ?? 10_000, sayMs: env.timing?.startSayMs ?? 2_000, wait: () => { waiting = true; try { opts.onChange?.([slow]); } catch { /* an app handler must not stop the start */ } } });
  const chain = reads.chain; onEnd((refused) => { reads.done(); if (waiting) { waiting = false; if (refused) try { opts.onChange?.([]); } catch { /* as above */ } else over(); } if (!refused) (env.handed ?? ((f) => { setTimeout(f, 0); }))(() => go(), reads.silent(), () => backups.oddNow()); });
  let asides: AsideStore | undefined, where: Aside | null = null;
  /** I245: with a way out where there is no other. */
  const asideOf = (advice: Advice, error: unknown, net?: { stored?: KnownNetwork; now?: KnownNetwork }): StartError => {
    const said = net ? 'networkReset' : advice.code === 'device-secret-changed' ? 'keyGone' : advice.code === 'unreadable' ? 'recordGone' : undefined; if (!said) return new StartError(advice, error);
    if (!asides) return new StartError({ ...advice, text: `${SAY[said][lang]} ${NOTE.asideTeam[lang]}` }, error);
    const { back, go } = leave(asides, where, net?.stored, net?.now), then = (asides.how ?? NOTE)[back ? 'asideBack' : net ? 'asideReset' : 'aside'];
    return new StartError({ ...advice, text: `${SAY[back ? 'asideBack' : said][lang]} ${then[lang]}${!back && said === 'recordGone' ? ` ${NOTE.asideOld[lang]}` : ''}` }, error, go);
  };
  // a locked or disconnected wallet throws here, or names no account: never the account "undefined"
  const spelled = await stage('wallet-locked', async () => {
    const k = await answered(Promise.resolve(wallet.getCoinPublicKey()), 'the account of the wallet', Math.max(env.timing?.accountMs ?? 0, 10_000)); // I343
    if (k === undefined || k === null || String(k).trim() === '') throw new Error('the wallet gave no coin public key');
    return String(k);
  });
  const accountId = accountText(spelled); // I281: the account is the bytes of the key, not the way this wallet writes them

  if ((!env.password || !env.journal) && typeof (globalThis as any).indexedDB === 'undefined') throw new StartError(show('storage-unavailable'), new Error('IndexedDB is not available'));
  asides = env.aside ?? (env.journal ? undefined : idbAuto<Aside>(`${baseOf(name, networkId)}-aside`, accountId)); const older = env.journal ? null : await stage('storage-unavailable', () => olderStores(name, networkId, (globalThis as any).indexedDB));
  where = older && !older.aside ? null : await stage('storage-unavailable', async () => await asides?.get() ?? null); // (not asked where it would be made by asking: nothing is written before the person has decided)
  if (older && !where) throw new StartError({ ...show('unreadable'), text: `${SAY.olderStore[lang]} ${(asides ? NOTE.asideOlder : NOTE.asideTeam)[lang]}` }, new Error('a version before 0.2.0 has left its stores on this device'), asides && leave(asides, null).go); // I331
  const base = baseOf(name, networkId, env.aside ? 0 : where?.now); // (whoever gives `aside` gives the stores as well)
  const password = env.password ?? deviceSecret(base);
  const journalPassword = await stage('storage-unavailable', () => password());
  const journal = env.journal ?? new IndexedDbJournalStore(`${base}-journal`, journalPassword);
  const there = async (db: string, store: JournalStore | null | undefined) => {
    if (store !== undefined) return store !== null;
    try { return (await namesOf((globalThis as any).indexedDB))?.includes(db) ?? true; } catch { return true; } // not to be told: opened, which makes an empty one
  };
  const deploysName = `${base}-deploys`; let deployJournal: JournalStore | null | undefined = env.deployJournal ?? (env.journal ? null : undefined);
  const deploysHere = () => (deployJournal === undefined ? deployJournal = new IndexedDbJournalStore(deploysName, journalPassword) : deployJournal);
  const accounts = otherAccounts(base, accountId, env.levelFactory); // I610
  let bare = () => {}; // I208: set when there is somebody to tell
  const made = await stage('start-failed', () => createVault({
    name: base, accountId, password, networkId,
    chain: withAnchor(chain, env.chain), ...(env.chain ? {} : { indexerUri }),
    signingKeys: 'include', because: async (key, hash) => { // I167; I413: one that was refused can have been moved beside the slot before it landed, and is that request all the same
      const want = hash === 'absent' ? stateHash(null) : hash /* I472 */, fits = (e: Awaited<ReturnType<typeof journal.get>>) => e?.nextHash === want && (e.phase === 'submitting' || e.phase === 'submitted'), by = guard.decided(key, want); if (by !== undefined) return by; const e = await journal.get(key); if (fits(e)) return e!.id;
      const beside = await Promise.all((await journal.list()).entries.filter((x) => x.key !== key && lockKeyOf(x.key) === key).map((x) => journal.get(x.key).catch(() => undefined))), of = beside.filter((e) => e && fits(e)); return of.length > 1 ? null : of[0]?.id ?? (beside.includes(undefined) ? null /* (I551: one could not be read, and it may be that one) */ : undefined); },
    ...(env.copies ? { copies: env.copies } : env.journal || env.levelFactory ? {} : { copies: idbCopies(`${base}-copies`, journalPassword) }),
    ...(accounts.factory ? { levelFactory: accounts.factory } : {}),
    ...(env.locks ? { locks: env.locks } : {}),
    onEvent: (e) => { if (e.code === 'copy-failed') setTimeout(bare, 0); },
  }));
  // I245: the same name of a network and another chain under it: it was made anew (or the indexer is another one). No wallet can be switched back to the one before
  { const net = await stage('start-failed', () => made.network()), { recorded, current } = net, own = recorded?.networkId === current?.networkId;
    if (current && ((net.state === 'foreign-network' && own && recorded) || (!recorded && strayed(where, current)))) throw asideOf(show('store-other-network'), new VaultNetworkError(recorded ?? current, current), { stored: recorded, now: current }); }
  // I242: a record of ours that is damaged and has no copy would fail later, at a press, where nothing can be done about it: said now, with the way out (setAside)
  await stage('start-failed', async () => { if ((await made.network()).state !== 'foreign-network') for (const r of RECORDS) await made.record(r, undefined, { anew: NOTES.includes(r) }); });
  const vault = env.store?.(made) ?? made;
  // midnight-js refuses a missing ttlSeconds and call-guard sends nothing without a TTL: 600 s unless the app set one
  const config = { ...given.config, ttlSeconds: given.config?.ttlSeconds ?? 600 };
  const providers = { ...given, config, privateStateProvider: vault };
  const liveness = env.liveness ?? webLocksLiveness(); // one for all the guards of this page: they wait for each other's work (I254)
  const t = env.timing ?? {}, connect = connector(networkId, t.connectMs !== undefined ? { ms: t.connectMs } : {});
  const send = handsOver({ wallet: opts.wallet, connect: connect.again, account: () => account('hand-over'), height: async () => (await (chain).identity?.())?.height });
  let sentByApp = false; // the app handed a transaction over by itself, through cg.providers
  const ours = new Set<unknown>(); // I652: the transactions the guard is handing over now: a function of the app that calls the submitTx before it sends nothing of the app's own
  const bytesOf = (tx: unknown): string | undefined => { try { const b = (tx as { serialize?(): unknown } | null)?.serialize?.(); return b instanceof Uint8Array ? b.join() : undefined; } catch { return undefined; } };
  /** I674: also where the app hands on an object of its own around it (a copy, a proxy): the same bytes, or bytes nobody can read while the guard hands one over. */
  const isOurs = (tx: unknown): boolean => { if (ours.has(tx)) return true; if (!ours.size) return false; const b = bytesOf(tx); return b === undefined || [...ours].some((x) => bytesOf(x) === b); };
  if (given.midnightProvider) { // I91: the journal entry is written by now, and nothing has gone out
    providers.midnightProvider = overlay(given.midnightProvider); // (I611)
    providers.midnightProvider.submitTx = async (tx: unknown) => {
      // the record of the steps names its transactions now. With backup: 'first' the envelope that hold() wrote a moment ago has them already (in the
      // journal's entry, or in the record itself): looked at before the record changes, so that one request is one write
      const file = () => backups.beforeHandOver(t.backupMs ?? 1500);
      if (backupFirst) await file();
      await steps.handing(); if (!backupFirst) await file();
      ours.add(tx); try { return await send(() => given.midnightProvider.submitTx(tx), () => (tx as { serialize?(): unknown } | null)?.serialize?.()); } finally { ours.delete(tx); }
    };
  }
  // the app's own object, all but this: what it changes in it reaches the requests of the guard as before
  const midnight = given.midnightProvider && overlay(given.midnightProvider, {}, true, (k, v) => (k === 'submitTx' && typeof v === 'function' ? async (...a: unknown[]) => { if (!isOurs(a[0])) sentByApp = true; return v(...a); } : v)); // (I620: its submitTx too, and one that calls the one before it)
  // I83: the app gets the same store, but not a way to write over a state it has not seen
  const versions = createVersions({ vault }); // I234
  /** I322: what was told, and when, for every page of this device. */
  const toldRows = await again(() => vault.record<ToldRow[]>('told')).catch(() => null) ?? [], told = toldLog({ read: () => vault.record<ToldRow[]>('told'), add: (row) => vault.record<ToldRow[]>('told', (l) => [row, ...(l ?? []).filter((x) => x.e.id !== row.e.id)].slice(0, TOLD_ROWS)) }, toldRows, env.witness ?? (env.journal ? undefined : inLocalStorage(baseOf(name, networkId), toldRows)));
  let appWrote = () => {}; // I897: what the app stores by itself goes into the backup too, not only with the next request
  const appVault = vault.forApp({ own: (id) => id.startsWith(NEXT_KEY) || id === STEPS || id === PAYMENT, landed: () => sentByApp, shape: versions.of, wrote: () => appWrote() });
  const asked = accountNow({ connect: connect.again, scope: vault.scope, networkId, provider: given.walletProvider, wallet: opts.wallet, ...(env.transferTools?.sameAccount ? { same: env.transferTools.sameAccount } : {}), ...(t.accountMs !== undefined ? { ms: t.accountMs } : {}) }), account: typeof asked = (when) => (when === 'hand-over' ? reads.ask(() => asked(when)) : asked(when)); // I199 (I300: a request that is sent again while it starts)
  // I54: requests of this page that have handed nothing over yet and take long, by entry id: a row in onChange until that is over
  const stalled = new Map<string | object, Recovery>(); let last: SettleResult[] = [];
  const restoredWith: Partial<Record<'calls' | 'deploys', SettleResult[]>> = {};
  const now: Record<'calls' | 'deploys', SettleResult[]> = { calls: [], deploys: [] };
  /** I906: a deployment that onChange said is open was settled elsewhere in this page (by a press, a restore): the app has not heard yet that it is over. */
  let gone = false;
  const noteStall = (g: Pick<typeof guard, 'cancel'>, e: Extract<GuardEvent, { kind: 'stalled' }>) => {
    const { key, id, circuitId } = e.entry;
    const row = (advice: Advice): Recovery => ({ key, ...(circuitId === DEPLOYMENT || circuitId === PAYMENT ? {} : { circuitId }), outcome: 'busy', detail: `nothing handed over yet (${e.stage}, ${Math.round(e.ms / 1000)} s)`, sendAgain: false, advice, cancel });
    const cancel = async () => {
      const c = await g.cancel(key, { id }).catch(() => null);
      if (c === null || c.reason === 'busy') { if (stalled.has(id)) { stalled.set(id, row(adviceForStall(e.stage, ctx, true))); tellRows(); } }
      else if (c.reason === 'handed-over') { stalled.delete(id); const { cancel: _, ...late } = row(show('cancel-too-late')); tellRows([late]); }
      else backups.letGo(pressIn(e.entry)); // I691. (cancelled: its own press says so; gone: its own press has said how it ended)
    };
    stalled.set(id, row(backups.waitsAtHand() ?? adviceForStall(e.stage, ctx))); tellRows();
  };
  const dust = zeroDust(t.zeroMs); // I173
  /** I343: a press, until the guard (or whoever has rows of its own) goes on with it. */
  const waitsOf = createWaits({ stallMs: t.stallMs ?? 60_000, show: (r) => { const id = {}; stalled.set(id, r); tellRows(); return () => { if (stalled.delete(id)) tellRows(); }; },
    row: (key, circuitId, cancel) => ({ key, ...(circuitId ? { circuitId } : {}), outcome: 'busy', detail: 'nothing handed over yet', sendAgain: false, advice: backups.waitsAtHand() ?? adviceForStall('building', ctx), cancel }) });
  /** run() with a row and a way to stop it. What still goes on in it after that is told by the guard (take()) that it is over; the answer is that nothing was sent. */
  const waiting_ = async <T>(key: string, circuitId: string | undefined, run: (w: Waits) => Promise<T>, no: (error: NotSentError) => T): Promise<T> => {
    const ask = steps.mayPress(), held = ask && await ask; if (held) return no(held); // I345 (asked before anything else is waited for)
    const w = waitsOf(key, circuitId), work = run(w).finally(() => w.end()); work.catch(() => {});
    try { return await w.or(work); } catch (error) { if (error instanceof CallCancelledError && error.entry.id === '') return no(error); throw error; }
  };
  /** I54 and what onChange still shows, for calls and deployments alike. */
  const seen = (g: Pick<typeof guard, 'cancel'>, e: GuardEvent): void => {
    if (e.kind === 'beforeSubmit') dust.went();
    if (e.kind === 'stalled') noteStall(g, e);
    else if (e.kind === 'stall-over') { if (stalled.delete(e.entry.id)) tellRows(); } // it goes, or its press ends: nothing to cancel any more
    // settled here, however its entry is kept (a marker, moved aside): the row that said "checking" is over, and no stall brings it back
    else if (e.kind === 'settled' && e.outcome !== 'pending' && e.outcome !== 'offline' && e.outcome !== 'busy' && 'id' in e.entry) {
      const { id } = e.entry, open = (x: SettleResult) => x.entry?.id !== id || x.outcome === e.outcome;
      last = last.filter(open); now.calls = now.calls.filter(open); const were = now.deploys; now.deploys = were.filter(open); gone ||= now.deploys.length < were.length;
    }
  };
  const once = createOnce({ data: () => given.publicDataProvider, state: (at, id) => vault.forContract(at).get(id), guard: () => guard, mine: async (c) => { const request = requestOf(c.circuitId, c.args, c.requestId); return (await listAll(journal)).entries.filter((e) => e.contractAddress.toLowerCase() === c.contractAddress.toLowerCase() && e.privateStateId === (c.privateStateId ?? '') && !otherScope(e, vault.scope) && sameRequest(e, request) !== false).map((e) => e.id); }, settleMs: t.refusedSettleMs, pollMs: t.pollMs, told: (rs) => void changed('calls', rs) });
  const walletTurn = walletLine(env.locks ?? webLocks(), { ttlMs: config.ttlSeconds * 1000 }); // I171
  /** I460: the wallet connector pays: its balancing sends nothing. */ const paid = typeof (opts.wallet as { balanceUnsealedTransaction?: unknown } | undefined)?.balanceUnsealedTransaction === 'function' || !mayBalanceSend(given.walletProvider);
  const release = { ...(opts.releaseUnsent ? { releaseUnsent: opts.releaseUnsent } : {}), walletTurn, onlyBalances: paid, ...(!paid && opts.payerTtlMs !== undefined ? { payerTtlMs: opts.payerTtlMs } : {}) }; if (!paid) sayMaySend();
  /** I171: what goes to the wallet without a guarded call stands in the same line, with a row of its own. began: when it was begun, if that is known (I192). */
  const timing = async (late = false) => { const { inspect } = env.sdk ?? await loadSdk(); return timed(REAL_CLOCK, inspect, config.ttlSeconds, late, await Promise.resolve(chain.identity?.()).then((x) => behindOf(x?.time, Date.now()), () => 0)); }; // (I365)
  const lined = (began?: ReturnType<typeof timing>) => inLine(given.walletProvider, walletTurn, (stage, cancel) => {
    const id = {}; stalled.set(id, { key: '', outcome: 'busy', detail: stage === 'turn' ? 'waits for another window of the wallet' : 'waits for the wallet', sendAgain: false, advice: adviceForStall(stage, ctx), cancel }); tellRows();
    return () => { if (stalled.delete(id)) tellRows(); };
  }, { first: async () => { const left = connect.press(); try { return await account('wallet'); } finally { left(); } }, time: () => began ?? timing(true), release: opts.releaseUnsent, stallMs: t.stallMs ?? 60_000 });
  const holding = (deploy?: true) => (backupFirst || !deploy ? { ...(backupFirst ? { beforeCarried: (e: JournalEntry, press?: string) => backups.hold(e, { address: e.contractAddress, came: true, ...(press === undefined ? {} : { press }), ...(deploy ? { deploy } : {}) }), ...(deploy ? { letGo: (press: string) => backups.letGo(press) } : {}) } : {}), beforeHandOver: async (e: JournalEntry, paid?: { more: boolean }) => { // I162
    if (paid) { // I460: it is in the envelope, and in the record of the steps, since whoever pays was asked: what stops it now does not take it out again
      if (backupFirst && paid.more) await backups.hold(e, { address: e.contractAddress, came: true, ...(deploy ? { deploy } : {}) });
      if (!deploy) await steps.clear(e); return;
    }
    const own = !deploy && backupFirst && e.privateStateId === '', run = own ? await steps.ahead(e) : undefined, step = !deploy && !own && steps.has(e.id); // (I600: with private data the envelope has its journal entry)
    try {
      if (backupFirst) await backups.hold(e, { address: (own ? run?.address : undefined) ?? e.contractAddress, ...(deploy ? { deploy } : {}), ...(own && run ? { steps: true as const } : {}), ...(step ? { step: true as const } : {}) });
      if (!deploy) await steps.clear(e); // I190: the chain last
    } catch (error) { await run?.stopped().catch(() => { /* the mark of ahead() says it as well */ }); throw error; } // I398: no later envelope says that this one may have gone
    await run?.goes();
  } } : {});
  /**
   * I197: a new state change is stopped here, before anybody proves or confirms, when hold() would stop it for certain. A step without private state is one
   * too; the gate of the steps asks for it, unless an earlier call of that step was open (openStep): what comes here then is a new one all the same.
   * The store's answer is waited for right before the proof: until then the call is only worked out on this device.
   */
  const askedFirst = (sdk: Sdk): Sdk => {
    if (!backupFirst) return sdk;
    const waits = new WeakMap<object, () => Promise<void>>();
    return { ...sdk, createUnprovenCallTx: async (p: any, o: any) => {
      const heard = o?.privateStateId !== undefined ? await backups.nearly(await sureOf(o)) : !await isStep(o) ? await backups.nearly({ plain: true }) : openStep ? await backups.nearly({ deploy: true }) : undefined;
      const made = await sdk.createUnprovenCallTx(p, o); if (heard) waits.set(made.private.unprovenTx, heard); return made;
    }, submitTxAsync: async (p: any, o: any) => {
      const heard = waits.get(o.unprovenTx); if (!heard) return sdk.submitTxAsync(p, o);
      let no: { e: unknown } | undefined; const first = (of: any, name: string) => (typeof of?.[name] !== 'function' ? of : overlay(of, { [name]: async (...a: unknown[]) => { await heard().catch((e) => { no = { e }; throw e; }); return of[name](...a); } }));
      return sdk.submitTxAsync({ ...p, proofProvider: first(p.proofProvider, 'proveTx'), walletProvider: first(p.walletProvider, 'balanceTx') }, o).catch((e) => { throw no ? no.e : e; }); // (as it was thrown, however midnight-js puts it)
    } };
  };
  const sureOf = async (o: any) => ({ address: o.contractAddress as string, ...(steps.at(o.contractAddress, o.privateStateId) && await isStep(o) ? { deploy: true as const } : {}) });
  let openStep = false;
  const isStep = async (o: any) => { for (const e of (await listAll(journal)).entries) if (e.phase === 'reserved' && e.privateStateId === (o?.privateStateId ?? '') && e.contractAddress.toLowerCase() === String(o?.contractAddress).toLowerCase() && (o.calls || e.circuitId === o.circuitId) && steps.has(e.id)) return true; return false; };
  const guard: ReturnType<typeof createCallGuard> = createCallGuard(providers, {
    // I50: a request that landed is "told" when its own callTx returned it, or by Recovery.acknowledge(). Not by `recovered` or
    // onChange: this path cannot know that a person read them. (Was, ACCEPTANCE-RC3-R2 CE1b: only what this page itself had
    // said, by circuit; after a reload the same press went twice.)
    holdUntold: true, tellLater: true, toldLog: told, ...(env.toldBefore ? { toldBefore: env.toldBefore } : {}), beforeState: (at, lock) => versions.ready(at.contractAddress, at.privateStateId, lock), ...(backupFirst ? { beforePatch: async (e: JournalEntry) => backups.sure(await sureOf(e), true) } : {}), // I770
    journal: noted(journal, (e) => steps.begun(e)), // I187
    chain, ...(env.chain ? {} : { indexerUri }),
    scope: vault.scope, scopeNow: account,
    onEvent: (e) => seen(guard, e),
    ...release, ...holding(),
    ...(t.stallMs !== undefined ? { stallMs: t.stallMs } : {}),
    ...(env.sdk ? { sdk: askedFirst(once.sdk(env.sdk)) } : { loadSdk: async () => askedFirst(once.sdk(await loadSdk())) }),
    liveness,
    ...(t.waitMs !== undefined ? { waitMs: t.waitMs } : {}),
    ...(t.pollMs !== undefined ? { pollMs: t.pollMs } : {}),
    ...(t.ttlMarginMs !== undefined ? { ttlMarginMs: t.ttlMarginMs } : {}),
    ...(t.refusedSettleMs !== undefined ? { refusedSettleMs: t.refusedSettleMs } : {}),
  });

  const closing = createClosing({ vault, shape: versions.of, fit: (a, id) => guard.quiet(a, id, (lock) => versions.ready(a, id, lock)), undisturbed: (a, id, fn) => undisturbed(a, id, fn), over: async (id, hash) => { if (hash !== undefined) await backups.decided(hash).catch(() => {}); /* (else a restore asks once more) */ await steps.forget(id); backups.look(); }, again: (key, id) => sayAgain(key, id) }); // I244
  function sayAgain(key: string, id: string): void { for (const name of [...heard]) if (name.startsWith(`${id} `)) heard.delete(name); void looked().then((rows) => { const r = rows.filter((x) => x.key === key); if (r.length) tellRows(r); }, () => {}); }
  const calls: ClosingGuard = { journal, settle: () => settleAll(), resolve: guard.resolve, discard: guard.discard, made: (e) => (e.privateStateId === '' ? undefined : e.nextPrivateState) };
  const pendingAll = () => listAll({ list: () => guard.pending() }); // (I334: for whoever concludes something from an entry that is not there)
  /** I710: for whoever puts another value in the place of a private state: beside no request that is being made of it, and with none open. PendingCallError when there is one. */
  const undisturbed = <T>(address: string, id: string, fn: () => Promise<T>): Promise<T> => guard.quiet(address, id, async (lock) => { await lock.alone(); lock.still(); return fn(); });
  const openOn = async (address: string, id: string) => (await pendingAll()).entries.some((e) => e.contractAddress.toLowerCase() === address.toLowerCase() && e.privateStateId === id && e.landed === undefined); // a landed one is only the note of I50
  const ctx = { lang, scope: vault.scope, recover: () => recover(), minutes: Math.ceil((config.ttlSeconds + (t.ttlMarginMs ?? 120_000) / 1000) / 60), ...(env.program ? { program: env.program } : {}) };
  /** I462. */ const minutesOfThese = (es: readonly { readonly txIds?: readonly string[]; readonly ttl?: string }[]) => minutesLeft(chain, es, { marginMs: t.ttlMarginMs ?? 120_000, usual: ctx.minutes });
  const settleAll = async (o?: { wait: false }): Promise<SettleResult[]> => {
    try { return await guard.reconcile({ deadlineMs: 20_000, ...o }); }
    catch (error) { if (!(error instanceof InvariantError) || !Array.isArray(error.results)) throw error; return error.results as SettleResult[]; } // I23: that entry's row says so ('stopped'); one entry does not keep the app from starting
  };
  const telling = afterwards(t.toldMs ?? 100, env.owes), clears = (x: unknown) => { const f = guard.told(x); return f && Object.assign(async () => { await f(); backups.look(); }, { ids: f.ids }); }; // I206
  /** The journal without what this page has said already: a backup made in that moment has no more to tell than one made after it. */
  const untold = (j: JournalStore, g: () => Pick<typeof guard, 'toldOf'> | undefined): JournalStore => new Proxy(j, { get: (o: any, k) => (k === 'list' ? async () => { const l = await o.list(); return { ...l, entries: l.entries.filter((e: JournalEntry) => !g()?.toldOf(e)) }; } : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) });
  const missing = new Set<string>(); // contracts this page could not join for want of a state
  const auto = env.autoFile ?? (env.journal ? undefined : autoFolder(idbAuto(`${base}-autofile`, `${networkId} ${vault.scope}`)));
  const backups = createBackups({
    missing, machine: env.machine ?? (env.journal ? () => undefined : browserMachine),
    name, networkId, vault, journal: untold(journal, () => guard), ctx, locks: env.locks ?? webLocks()!, ...(env.sdk?.era ? { era: env.sdk.era } : {}),
    guard: { pending: () => guard.pending(), open: (o) => guard.open(o), acknowledge: (key, seen) => guard.acknowledge(key, seen), reconcile: async () => { const rs = await settleAll(); await keepNews(rs); restoredWith.calls = rs; return rs; } }, // I146: settled during a restore: told right after it
    deploys: { recorded: async () => { const j = await deploys.recorded(); return j && untold(j, () => deploys.guard); }, journal: () => { const j = deploys.journal(); return j && untold(j, () => deploys.guard); }, reconcile: async () => { const rs = await deploys.settle(); await keepNews(rs); restoredWith.deploys = rs; deploys.look(); return rs; } },
    anchor: env.chain?.anchor ? { anchor: anchorOfChain(env.chain, env.chain.anchor) } : { indexerUri },
    tell: async (slots) => { for (const r of await looked()) if (r.advice.code === 'refused-landed' && slots.some((k) => r.key === k || r.key.startsWith(`${k}.`))) await r.acknowledge?.(); },
    asks: async (slots) => { const l = [...await settleAll(), ...await deploys.settle()].filter((r) => r.entry && forPerson(r) && slots.some((k) => r.key === k || r.key.startsWith(`${k}.`) || k === `signing-key:${r.entry!.contractAddress.toLowerCase()}`)); for (const r of l) sayAgain(r.key, r.entry!.id); return l[0]?.entry!.createdAt; },
    isNote: (id) => id.startsWith(NEXT_KEY),
    yields: ({ contractAddress, privateStateId }, here, there) => (privateStateId === PAYMENT ? transfers.yields(contractAddress, here, there) : steps.yields(contractAddress, here, there)),
    keeps: (id, here, there) => (id === PAYMENT ? transfers.keeps(here, there) : id === STEPS && steps.keeps(here, there)),
    both: async ({ contractAddress, privateStateId }, here, there, held) => privateStateId === PAYMENT ? transfers.both(contractAddress, here, there) : privateStateId === STEPS && !held && steps.both(contractAddress, here, there),
    minutes: minutesOfThese, aside: closing.aside, fate: (e) => fateOf(chain, e, { marginMs: t.ttlMarginMs ?? 120_000, ...(env.sdk?.era ? { era: env.sdk.era } : {}) }),
    counts: async (address) => { const key = await vault.getSigningKey(address as any); if (!key) return false; if (!asksKey) return undefined; return (await answered(keyTools.now(address), 'which key the contract takes', t.contractWaitMs ?? 30_000)).keys.includes(await keyTools.nameOf(key)); },
    ...(opts.onBackup ? { onBackup: opts.onBackup } : {}),
    first: backupFirst, ...(opts.strict === undefined ? {} : { strict: opts.strict }), ...(opts.backupStore ? { store: opts.backupStore } : {}), ...(opts.onBackupNeeded ? { onNeeded: opts.onBackupNeeded } : {}),
    ...(env.code ? { code: env.code } : {}), keys: env.keys ?? (env.journal ? memoryKeys() : keptKeys(idbAuto<KeptKey>(`${base}-autofile`, `${networkId} ${vault.scope} key`))),
    ...((share) => (share ? { share } : {}))(env.share ?? (env.journal ? undefined : shareSheet())), ...(t.laterMs !== undefined ? { laterMs: t.laterMs } : {}), ...(t.retryMs !== undefined ? { retryMs: t.retryMs } : {}), ...(t.tidyMs !== undefined ? { tidyMs: t.tidyMs } : {}), ...(t.handMs !== undefined ? { handMs: t.handMs } : {}), ...(t.askMs !== undefined ? { askMs: t.askMs } : {}),
    ...(auto ? { auto } : {}), ...(t.fileMs !== undefined ? { fileMs: t.fileMs } : {}),
  });
  bare = appWrote = backups.look;
  await stage('start-failed', () => backups.cut()); // (I335)
  /** I55: `row` with what the circuit of `r` returned (not enumerable), or why there is nothing to give. */
  const withResult = <T extends object>(row: T, r: SettleResult): T => {
    const x = guard.circuitResult(r);
    if (x.known) Object.defineProperty(row, 'result', { value: x.value, enumerable: false, writable: true, configurable: true });
    return x.known || x.why === 'not-stored' ? row : Object.assign(row, { resultMissing: x.why });
  };
  const asksKey = !!env.authority || typeof given.publicDataProvider?.queryContractState === 'function', tools = env.authority ?? authorityTools(() => given.publicDataProvider), keyTools: AuthorityTools = Object.assign(Object.create(tools), { now: (address: string) => reads.ask(() => tools.now(address)) }); // (I300)
  const deploys = createDeploys({
    ...release, ...holding(true), notGone: (id) => backups.notGone(id),
    account, name, ctx, vault, locks: env.locks ?? webLocks()!, providers, chain: { chain },
    journal: deploysHere, exists: () => there(deploysName, deployJournal),
    ...(env.sdk ? { sdk: env.sdk } : {}), loadSdk, liveness,
    build: async (p, o) => { if (backupFirst) await backups.sure({ deploy: true }); return (env.buildDeploy ?? (await import('@midnightntwrk/midnight-js-contracts') as any).createUnprovenDeployTx)(p, o); },
    same: env.sameDeploy ?? (env.buildDeploy ? async () => null : sameDeploy),
    end: closing.end, tools: keyTools,
    acked: (id) => others.acked(id), timing: t, telling, told, ...(env.toldBefore ? { toldBefore: env.toldBefore } : {}), during: backups.during, attach: (spec, version) => { if (spec.privateStateId !== undefined) versions.say(spec.contractAddress, spec.privateStateId, { version }); return attach(spec); }, onRows: (rs) => void changed('deploys', rs), onEvent: (e) => seen(deploys.guard!, e),
  });
  const authority = createAuthority({
    ...release, ...(backupFirst ? { hold: (address: string, press: string) => backups.hold(null, { address, press }), letGo: backups.letGo } : {}),
    account, name, ctx, vault, locks: env.locks ?? webLocks()!, providers, chain: chain, tools: keyTools, wallet: () => lined(timing()), ...(backupFirst ? { sure: (address: string) => backups.sure({ address, deploy: true }) } : {}),
    waits: (row, held) => { const id = {}, at = held ? backups.waitsAtHand() : undefined; stalled.set(id, at ? { ...row, advice: at } : row); tellRows(); return () => { if (stalled.delete(id)) tellRows(); }; },
    sdk: async () => env.sdk ?? loadSdk(), timing: t, told, during: backups.during, onRows: (rows) => { backups.look(); tellRows(rows); },
  });
  const payName = `${base}-payments`; let payJournal: JournalStore | null | undefined = env.transferJournal ?? (env.journal ? null : undefined);
  const transfers = createTransfers({
    fate: (e) => fateOf(chain, e, { marginMs: t.ttlMarginMs ?? 120_000, ...(env.sdk?.era ? { era: env.sdk.era } : {}) }),
    minutes: minutesOfThese, account, name, ctx, vault, locks: env.locks ?? webLocks()!, providers, wallet: opts.wallet as TransferWallet | undefined, walletTurn, send, chain: { chain },
    journal: () => (payJournal === undefined ? payJournal = new IndexedDbJournalStore(payName, journalPassword) : payJournal), exists: () => there(payName, payJournal),
    ...(env.sdk ? { sdk: env.sdk } : {}), loadSdk, tools: env.transferTools ?? transferTools, liveness,
    end: closing.end, timing: t, during: backups.during, ...(backupFirst ? { ready: async () => { await backups.gate({ deploy: true, again: true }); await backups.sure({ deploy: true }); }, hold: (address: string, press: string) => backups.hold(null, { address, press }) } : {}), beforeHandOver: () => backups.beforeHandOver(t.backupMs ?? 1500), onRows: (rows) => { backups.look(); tellRows(rows); }, onEvent: (e) => seen(transfers.guard!, e),
  });
  /** I761. */
  const line = env.program ? turnLine({ limitMs: t.turnMs ?? 120_000, closed: () => ended }) : undefined;
  const steps = createSteps({ ...(line ? { turn: (address: string, psid: string, id: string) => line.turn(keyOf(address, psid, vault.scope), id) } : {}), waits: (key) => waitsOf(key), name, ctx, vault, locks: env.locks ?? webLocks()!, chain: chain, ttlMarginMs: t.ttlMarginMs ?? 120_000, pollMs: t.pollMs ?? 1_000, refusedSettleMs: t.refusedSettleMs ?? REFUSED_SETTLE_MS,
    entries: async () => (await journal.list()).entries.filter((e) => !guard.toldOf(e)), settle: () => settleAll(), open: (o) => guard.open(o), tell: (key, id) => guard.acknowledge(key, { id }), ...(backupFirst ? { gate: (open: boolean) => { openStep ||= open; return gated({ deploy: true, open: async () => open, ...(open ? {} : { sure: true as const }) }); } } : {}) });
  /** The newest request last: an app that shows one sentence at a time then ends with what became of the last thing that was pressed. */
  const inOrder = (rs: SettleResult[]): SettleResult[] => {
    const out = [...rs].sort((a, b) => Date.parse(a.entry?.createdAt ?? '') - Date.parse(b.entry?.createdAt ?? '') || 0);
    for (const x of rs) { const was = afterWhat.get(x.entry?.id ?? ''); if (!was?.length) continue; const i = out.indexOf(x), j = Math.max(...out.map((r, n) => (was.includes(r.entry?.id ?? '') ? n : -1))); if (j > i) { out.splice(j + 1, 0, x); out.splice(i, 1); } } // I357: what had landed before it, whatever the clock said
    return out;
  };
  /** here: told with the press that found it, which says itself which request it speaks of. */
  /** I245: a damaged entry of a journal is in the way for good, and nobody can read which request it was. The backup has that request: afresh beside it, not without it. */
  const lost = <R extends { ok?: boolean; advice: Advice; acknowledge?: () => Promise<void>; mayBeSent?: true }>(given: R): R => lostNow(given.mayBeSent ? (({ mayBeSent: _, ...r }) => ({ ...r, advice: { ...r.advice, text: `${r.advice.text} ${NOTE.mayBeSent[lang]}` } }) as unknown as R)(given) : given); // I367
  const lostNow = <R extends { ok?: boolean; advice: Advice; acknowledge?: () => Promise<void> }>(r: R): R => (asides && r.ok !== true && r.advice.code === 'unreadable' && !r.acknowledge ? Object.assign(r, { advice: { ...r.advice, text: (asides.how?.entry ?? SAY.entryGone)[lang] }, acknowledge: leave(asides, where).go }) : r);
  const view = (r: SettleResult, here = false): Recovery => {
    const row = lost(viewOf(r, here)), id = r.entry?.id;
    return r.outcome === 'dropped' && id !== undefined && !here ? Object.assign(row, { acknowledge: () => dropNews((x) => x.entry!.id === id) }) : row;
  };
  const ending = (r: SettleResult | undefined) => (r?.entry && forPerson(r) ? { acknowledge: closing.end(() => calls, { key: r.key, id: r.entry.id }) } : {});
  const viewOf = (r: SettleResult, here: boolean): Recovery => {
    if (deploys.mine(r)) return deploys.view(r);
    if (r.outcome === 'stored' || r.outcome === 'conflict') once.landed(r.entry?.id); // I516
    const gone = r.outcome === 'pending' || r.outcome === 'dropped' ? once.lost(r.entry?.id) : undefined; // told 'done-elsewhere' already: never "wait" or "again" after it
    const { advice, sendAgain } = gone !== undefined ? { advice: doneElsewhere(ctx, gone), sendAgain: false } : r.outcome === 'conflict' && r.reason === undefined && backups.unfinished(r.key) ? { advice: show('restore-unfinished'), sendAgain: false } : adviceForOutcome(r.outcome, r.entry?.scope, ctx, detailOf(r)); // I53: a restore that was cut off, not a value changed elsewhere
    const pressedAt = r.entry?.pressedAt ?? r.entry?.createdAt; // I372
    return withResult<Recovery>({ key: r.key, ...(r.entry?.circuitId ? { circuitId: r.entry.circuitId } : {}), ...(r.entry?.contractAddress ? { contractAddress: r.entry.contractAddress } : {}), ...((r.outcome === 'stored' || r.outcome === 'conflict' || r.reason === 'double-landing') && r.entry?.txIds?.length ? { txId: r.entry.txIds[0] } : {}), ...(pressedAt ? { pressedAt } : {}), outcome: r.outcome, detail: r.detail, ...(r.reason !== undefined ? { reason: r.reason } : {}), sendAgain, advice: here ? advice : aboutWhen(advice, pressedAt, lang),
      ...(advice.code === 'restore-unfinished' ? {} : ending(r)),
      ...((r.reason === 'refused-landed' || r.reason === 'landed-untold') && r.journal !== 'removed' && r.entry ? { acknowledge: async () => { others.acked(r.entry!.id); try { await guard.acknowledge(r.key, { id: r.entry!.id }); } catch { /* held by another tab: shown again, and the next press stops once */ } } } : {}) }, r);
  };
  /**
   * I145: "it did not land" is told until acknowledge(), or until a later request there came through. The journal has no entry of such a
   * request any more, while an older one that landed is told until acknowledged: that one would be the last word at the next opening.
   */
  type News = { v: 1; gone: { r: SettleResult; deploy?: true; /** I357: what had landed there when this was noted (entry ids): only what is not among them came later. The clock of the device may have been set in between. */ before?: string[] }[] };
  /** The same place: a private state, or the deployments of one contract (each has an address of its own). */
  const sameSlot = (x: News['gone'][number], r: SettleResult) => (x.deploy ? deploys.mine(r) && r.entry!.privateStateId === x.r.entry!.privateStateId : r.key === x.r.key);
  const afterWhat = new Map<string, readonly string[]>(); // by the entry id of a news: its `before`
  const isNews = (r: SettleResult) => r.outcome === 'dropped' && r.entry !== undefined && view(r).advice.code === 'did-not-land'; // (a refused one was told at its press)
  /** I317: a later one came through, whichever page finds that: a request on the same private state, or a deployment of the same contract (each has an address of its own). */
  const overtaken = (x: News['gone'][number], rs: SettleResult[]) => rs.some((r) => r.outcome === 'stored' && r.entry !== undefined && sameSlot(x, r) && (x.before ? !x.before.includes(r.entry.id) : r.entry.createdAt > x.r.entry!.createdAt));
  let owedNews: News['gone'] = []; // I346: what could not be written down (its journal entry is gone already): written at the next look
  const keepNews = async (rs: SettleResult[]): Promise<News['gone']> => {
    const what = ({ id, key, contractAddress, privateStateId, circuitId, createdAt, pressedAt, scope }: NonNullable<SettleResult['entry']>) => ({ id, key, contractAddress, privateStateId, circuitId, createdAt, ...(pressedAt !== undefined ? { pressedAt } : {}), ...(scope !== undefined ? { scope } : {}) });
    const add: News['gone'] = [...owedNews, ...rs.filter(isNews).filter((r) => !owedNews.some((x) => x.r.entry!.id === r.entry!.id)).map((r) => ({ r: { key: r.key, entry: what(r.entry!), outcome: r.outcome, detail: r.detail, ms: 0, journal: 'removed', ...(r.reason !== undefined ? { reason: r.reason } : {}) } as SettleResult, ...(deploys.mine(r) ? { deploy: true as const } : {}) })).map((x) => ({ ...x, before: rs.filter((r) => r.outcome === 'stored' && r.entry !== undefined && (sameSlot(x, r) || (!x.deploy && !deploys.mine(r) && r.entry.contractAddress === x.r.entry!.contractAddress && r.entry.privateStateId === x.r.entry!.privateStateId))).map((r) => r.entry!.id) }))].filter((x) => !overtaken(x, rs)); owedNews = add;
    const kept = await vault.record<News>('news', (n) => { const more = add.filter((x) => !n?.gone.some((y) => y.r.entry!.id === x.r.entry!.id)), gone = [...(n?.gone ?? []), ...more].filter((x) => !overtaken(x, rs)); return more.length || gone.length !== (n?.gone.length ?? 0) ? { v: 1, gone: gone.slice(-20) } : undefined; }).then((k) => { owedNews = owedNews.filter((x) => !add.includes(x)); return k; }, () => null);
    const all = kept?.gone ?? add; for (const x of all) if (x.before) afterWhat.set(x.r.entry!.id, x.before); return all;
  };
  const dropNews = (which: (r: SettleResult) => boolean) => (owedNews = owedNews.filter((x) => !which(x.r)), vault.record<News>('news', (n) => (n?.gone.some((x) => which(x.r)) ? { v: 1, gone: n.gone.filter((x) => !which(x.r)) } : undefined))).then(() => {}, () => { /* told once more */ });
  const withNews = async (rs: SettleResult[]): Promise<SettleResult[]> => {
    const ids = new Set(rs.map((r) => r.entry?.id));
    return inOrder([...rs, ...(await keepNews(rs)).filter((x) => !ids.has(x.r.entry!.id)).map((x) => (x.deploy ? deploys.tag([x.r])[0] : x.r))]);
  };
  const settleEvery = async (o?: { wait: false }) => (await Promise.all([settleAll(o), deploys.settle(o)])).flat();
  /** I324: one part of what this device keeps, looked at. That it cannot be read is no reason to say nothing of the others, and is said once. */
  const looks = () => {
    const odd: Recovery[] = [], failed = (error: unknown) => { const advice = error instanceof InvariantError ? adviceForError(error, ctx).advice : unreadStore(error, lang), text = advice.text; if (!odd.some((r) => r.advice.text === text)) odd.push({ key: '', outcome: 'offline', detail: `what this device keeps could not be looked at: ${String((error as Error | undefined)?.message ?? error).slice(0, 200)}`, sendAgain: false, advice }); };
    return { odd, part: <T>(look: () => Promise<T[]>): Promise<T[]> => Promise.resolve().then(look).catch((error) => { failed(error); return []; }) };
  };
  /** I322: the app has it now, and whoever presses from here on can know it. */
  async function recover(): Promise<Recovery[]> { const rows = await looked(); authority.said(rows); followed(rows.filter((r) => !r.authority && !r.payment)); return rows; }
  /** The same for this path itself: nobody was told by it. */
  async function looked(): Promise<Recovery[]> {
    const { odd, part } = looks(), rs = (await Promise.all([part(() => settleAll()), part(() => deploys.settle())])).flat(), far = await part(() => steps.settleAll()), keys = [...await part(() => authority.settleAll()), ...await part(() => transfers.settleAll())]; backups.look();
    return [...odd, ...keys, ...(await withNews(rs)).filter((r) => !steps.covers(r) && !steps.said(r, far)).map((r) => view(r)), ...far];
  }
  const all = await stage('start-failed', async () => withNews(await settleEvery({ wait: false }))), { odd, part } = looks(), far = await part(() => steps.settleAll()), first = all.filter((r) => !steps.covers(r) && !steps.said(r, far)), firstKeys = [...await part(() => authority.settleAll()), ...await part(() => transfers.settleAll())]; firstKeys.unshift(...odd); backups.look();
  const recovered = [...firstKeys, ...first.map((r) => view(r)), ...far];
  { const open = first.filter((r) => view(r).advice.kind === 'auto'); last = open; now.calls = open.filter((r) => !deploys.mine(r)); now.deploys = open.filter((r) => deploys.mine(r)); } // I721: until each watch has looked for itself, the first onChange does not say that nothing is being checked
  // onChange: an outcome is given once in this page, so an old one never comes back as the last word on a newer request
  const heard = new Set<string>(), read = new Set<string>(), ends = new Set<string>(); /* ends: the entry ids of which onChange said something to act on */ let during: SettleResult[] | null = null; const later: Recovery[] = []; let early: Recovery[][] | null = []; // I302: early: what came before the app has the session; read: what `recovered` said
  const alike = (r: Recovery) => `${r.key} ${r.pressedAt ?? ''} ${r.advice.text}` /* (I892: which press: the next one of the same payment ends with the same words) */; go = () => { const x = early ?? []; early = null; if (x.length) change(last, x.flat()); };
  const nameOf = (r: Recovery, x: SettleResult) => `${x.entry?.id ?? x.key} ${r.advice.text}`;
  const rowsOf = (rs: SettleResult[]) => inOrder(rs).filter((x) => x.outcome !== 'busy' && !steps.covers(x) && !(x.outcome === 'pending' && isSideKey(x.key)) && !(deploys.mine(x) && deploys.quiet(x))).map((x) => { const r = view(x); return { r, name: nameOf(r, x), id: x.entry?.id }; });
  const change = (rs: SettleResult[], extra: Recovery[] = []) => {
    if (backups.restoringHere) { during = rs; later.push(...extra); return; } // the restore speaks first; told right after it
    extra = [...later.splice(0), ...extra]; during = null; last = rs; if (rs.some((r) => isNews(r) || r.outcome === 'stored')) void keepNews(rs); if (early) { early.push(extra); return; }
    const rows = rowsOf(rs).filter(({ r, name }) => r.advice.kind === 'auto' || !heard.has(name));
    const paying = transfers.waiting();
    gone = false;
    // I328: a sentence to show comes once, also of a payment that is not over yet; what keeps a button off comes every time
    try { opts.onChange?.([...rows.map((x) => x.r), ...stalled.values(), ...[...paying, ...extra.filter((x) => !paying.includes(x))].filter((x) => x.advice.kind === 'auto' || !read.has(alike(x)))]); for (const x of rows) { heard.add(x.name); if (x.r.advice.kind === 'show' && x.id !== undefined) ends.add(x.id); } for (const x of paying) read.add(alike(x)); if (opts.onChange) authority.said(extra); } catch { /* an app handler must not stop the watch */ }
  };
  const tellRows = (extra: Recovery[] = []) => change(during ?? last, extra); over = () => tellRows();
  // two journals, one onChange: the rows of one go out with what is still open in the other (now, above)
  async function changed(which: 'calls' | 'deploys', rs: SettleResult[]): Promise<void> {
    const other = which === 'calls' ? 'deploys' : 'calls', none = !now[which].length && !rs.length && !gone;
    now[which] = rs; backups.look();
    if (rs.some(steps.covers)) void steps.settleAll().then((far) => { if (far.length) tellRows(far); }, () => {}); // "2 of 3"
    if (!now[other].length) { if (which === 'calls' || !none) change(rs); return; }
    const before = now[other];
    const g = other === 'calls' ? guard : deploys.guard!, open = await listAll({ list: () => g.pending() }).then((p) => new Set(p.entries.map((e) => e.id)), () => null); // (null: not known now: they stay)
    now[other] = now[other].filter((x) => x.entry === undefined || !before.includes(x) || !open || open.has(x.entry.id)); // (a row that came meanwhile is newer than that list)
    change([...now.calls, ...now.deploys]);
  }
  const watch = guard.watch({
    onChange: (rs: SettleResult[]) => void changed('calls', rs),
    ...(t.watchMinMs !== undefined ? { minMs: t.watchMinMs } : {}),
  });

  /** I890: the page was given open rows that its watch did not say. The watch may have said "nothing open" already and find just that again: then it says it once more, or a button that waits for it stays off for good. */
  function followed(rows: readonly { outcome: string }[], which?: 'calls' | 'deploys'): void {
    if (!rows.some((r) => r.outcome === 'pending' || r.outcome === 'offline' || r.outcome === 'busy')) return;
    if (which !== 'deploys') void watch.check({ tell: true }); if (which !== 'calls') deploys.again();
  }
  /** I640: what this press gave is the landing of an earlier press of the same request, with the input of that one. */
  const firstInput = (row: { earlier?: Recovery }, r: CallResult, key: string): { earlier?: Recovery } => {
    if (!r.firstInput) return row; if (row.earlier) return { earlier: Object.assign(row.earlier, { advice: noting(row.earlier.advice, 'firstInput', ctx) }) };
    return { earlier: { key, outcome: 'stored', txId: r.txId, detail: 'the transaction of an earlier press of this same request, with the input of that press', sendAgain: false, firstInput: true, advice: adviceForEarlier({ advice: show('saved'), sendAgain: false }, ctx, false, true, true).advice } };
  };
  const beside = (x: SettleResult | undefined, ok = false) => {
    if (!x) return {};
    const r = view(x, true); if (ok) heard.add(nameOf(view(x), x)); // said with this result: onChange does not say it again
    const said = adviceForEarlier(r, ctx, x.outcome === 'pending' && !!x.entry?.refused && isSideKey(x.key), ok, x.firstInput);
    return { earlier: withResult({ ...r, ...said, ...(x.firstInput ? { firstInput: true as const } : {}), ...(x.sameRequest === true ? {} : { advice: aboutWhen(said.advice, r.pressedAt, lang) }) }, x) }; // I372: another request than the one just pressed: which one
  };
  // A press that was turned away because ANOTHER tab runs a request on the same private state: the watch asks the chain seldom, so the
  // journal on this device is looked at until that request is out of it (nothing goes over the network for this).
  let ended = false; const others = otherTabs({ told, ended: () => ended, spoken: (id) => ends.has(id), tickMs: Math.min(1_000, (t.pollMs ?? 1_000) * 5), toldMs: t.toldMs ?? 100 }); // I352
  const pause = () => new Promise<void>((ok) => { const x = setTimeout(ok, Math.min(5_000, (t.pollMs ?? 1_000) * 25)); (x as { unref?: () => void }).unref?.(); });
  /** 'open': all that can be said now is "it is being checked" (no answer of the chain or the disk, or not in a block yet). That is no end: the other tab may take that request out before this one asks again. */
  const tells = (rs: SettleResult[], seen: ReadonlySet<string>): boolean | 'open' => { const its = rs.filter((r) => r.entry && seen.has(r.entry.id)); return its.length > 0 && (its.some((r) => view(r).advice.kind === 'show') || 'open'); };
  const waitForOther = (slot: string, id: string, at: Begun, address: string, psid: string, request: ReturnType<typeof requestOf>, press: Parameters<typeof once.done>[0]) => { let key = slot; const is = (e: JournalEntry) => (e.contractAddress.toLowerCase() === address.toLowerCase() && e.privateStateId === psid && !otherScope(e, vault.scope) ? sameRequest(e, request) : false); return others.wait({
    slot: slot || id, id, pressed: at.pressed, same: is, open: async () => { const l = (await listAll(journal)).entries.filter((x) => (slot ? lockKeyOf(x.key) === slot && !guard.toldOf(x) : is(x) !== false)).filter((x) => !isSideKey(x.key)); for (const x of l) key = lockKeyOf(x.key); return l.map((x) => ({ id: x.id, landed: x.landed, its: is(x) !== false })); },
    look: async (seen) => { const rs = await watch.check(); if (ended) return true; await changed('calls', rs); return tells(rs, seen); },
    aside: async () => (await listAll(journal)).entries.filter((x) => x.landed !== undefined && !guard.toldOf(x) && is(x) === true),
    tell: async (e, same, heard) => {
      // I908: no page noted a landing, and yet it is done: an earlier one of this request that the wallet had refused, or another device. "Press again" would be untrue
      const done = !e && await once.done(press).catch(() => false); if (ended) return;
      tellRows([{ key, circuitId: request.circuitId, ...(e ? { outcome: 'stored', acknowledge: heard } : { outcome: 'busy' }), detail: `the request of another tab ${slot ? 'on this private state ' : ''}is over${e ? ', and it landed' : ''}; what was pressed here was not sent`, sendAgain: !e && !done, advice: done ? doneElsewhere(ctx, psid === '', true) : e && otherInput(e, request) ? noting(otherTabDone(ctx, true, same), 'firstInput', ctx) : otherTabDone(ctx, !!e, same) } as Recovery]); },
  }); };
  /** The same for what is no call of a circuit: its own lock says when the other tab is through. */
  const deployId = (spec: DeploySpec) => `deploy ${idOf(spec ?? {} as DeploySpec)}`, awayOf = (r: { ok: boolean; status?: string; error?: unknown }): Parameters<Begun['end']>[0] => (r.ok || r.status === 'already-done' ? 'heard' : isElsewhere(r.error) ? 'away' : undefined);
  const waitForDeploy = (spec: DeploySpec, at: Begun) => { const { held, ...there } = deploys.elsewhere(spec), id = deployId(spec); return others.wait({ slot: id, id, pressed: at.pressed, ...there,
    look: async (seen) => { const rs = await deploys.settle(); if (ended) return true; await changed('deploys', rs); followed(rs, 'deploys'); if (rs.some((r) => r.outcome === 'stored' && r.entry && there.same(r.entry as JournalEntry))) return true; /* I889: it went in after a refusal, so it was not among the open ones: its own row says it, and "press again" must not stand beside that */ return tells(rs, seen); },
    tell: (e, _same, heard) => tellRows([{ key: e?.key ?? id, detail: `the deployment of another tab is over${e ? ', and it landed' : ''}; what was pressed here was not sent`, sendAgain: !e, ...(e ? { outcome: 'stored', acknowledge: heard, advice: held(e), deployment: { contractAddress: e.contractAddress, privateStateId: e.privateStateId, onChain: true } } : { outcome: 'busy', advice: otherTabDone(ctx, false) }) } as Recovery]) }); };
  /** The same for steps and payments, whose own record says how far they are; pressed again, both leave out what is done. */
  const waitForWork = (id: string, at: Begun, { first, row }: { first: () => Promise<unknown>; row: () => Promise<Recovery | null> }) => others.wait({ slot: id, id, pressed: at.pressed, first, open: async () => [], same: () => undefined, look: async () => { const r = await row(); if (!r || r.outcome === 'offline') { await pause(); throw new Error('a call of it is still checked'); /* (asked again until it is over, or the next press here) */ } if (!ended) tellRows([r]); return true; }, tell: () => {} });
  const waitForKey = (address: string, id: string, at: Begun) => { const { row, ...there } = authority.elsewhere(address); return others.wait({ slot: id, id, pressed: at.pressed, ...there,
    look: async () => { const rows = (await authority.settleAll()).filter((r) => r.authority?.contractAddress === address.toLowerCase()); if (rows.length) tellRows(rows); else if ((await there.open()).length) { await pause(); throw new Error('another tab is settling it'); } /* I811: asked again */ return rows.length > 0; },
    tell: (e, _same, heard) => tellRows([e ? { ...row('replaced'), acknowledge: heard } : { key: `authority:${address.toLowerCase()}`, outcome: 'busy', detail: 'the replacement of another tab is over; what was pressed here was not sent', sendAgain: true, advice: otherTabDone(ctx, false) }]) }); };
  /**
   * I173: what stops a request before anything of it is made. Not while an earlier one is open there: this press may be the one that hears how
   * it ended or sends it on, and that asks for no DUST.
   */
  const stoppedFirst = async (g: Pick<typeof guard, 'pending'> | undefined, there: (e: { contractAddress: string; privateStateId: string }) => boolean) => {
    if (!opts.wallet) return null;
    const [stop, open] = await Promise.all([precheck({ wallet: opts.wallet, networkId, dust, ...(env.chain ? {} : { indexerUri }) }), g?.pending().then((x) => x.entries.some(there), () => true) ?? false]);
    return stop && !open ? { ok: false as const, ...adviceForPrecheck(stop.stop, ctx, networkId), error: stop } : null;
  };
  /** What ended a press before the guard had it (a read of this device's records that failed): nothing was sent, and the person is told so. */
  const unsent = (error: unknown) => (wasNotSent(error) || error instanceof InvariantError ? error : new NotSentError(`call-guard/start: ${String((error as Error | undefined)?.message ?? error)}; not sent`, { cause: error }));
  const guarded = async (fn: (pressed: Press) => Promise<CallResult>, press: Parameters<typeof once.elsewhere>[0] & { requestId?: string; patches?: boolean }, circuits = [press.circuitId], own?: ContractProviders): Promise<CallOutcome> => {
    const slot = press.privateStateId === undefined ? '' : keyOf(press.contractAddress, press.privateStateId, vault.scope), of = { contractAddress: press.contractAddress, request: requestOf(press.circuitId, press.args, press.requestId, press.patches) };
    const id = `${slot || of.contractAddress.toLowerCase()} ${of.request.circuitId} ${of.request.text ?? ''}`, at = others.begin(id, slot || id), now = Date.now();
    const step = steps.inside(), since = line ? step ?? performance.now() : undefined; let leave = () => {}; if (line && slot && step === undefined /* (its step has the turn) */) try { const held = await steps.mayPress(); /* (I345: a step's own function that calls past its contract would wait for itself) */ if (held) throw held; leave = await line.turn(slot, id); } catch (error) { at.end('away'); return lost({ ok: false, ...adviceForError(unsent(error), ctx), error: unsent(error) }); }
    try { return await waiting_(slot, press.circuitId, (waits) => guardedNow({ ...at.pressed, now, waits }, { slot, of, id, at, since }, fn, press, circuits, own), (error) => ({ ok: false, ...adviceForError(error, ctx), error })); } finally { at.end(undefined); /* (stopped by the person: what is left of it is no press any more) */ leave(); }
  };
  /** Not sent, and the sentence asks for another press: that one is still the same wish. What another tab was told meanwhile about this very request holds it, as if this press had been turned away (I352): it may have failed before it saw that the other tab was at it. */
  const asksOn = (r: { ok: boolean; status?: string; sendAgain?: boolean; advice?: Advice }): boolean => !r.ok && r.status === 'not-sent' && r.sendAgain === true && r.advice?.code !== 'cancelled';
  const guardedNow = async (pressed: Press, { slot, of, id, at, since }: { since?: number; slot: string; of: { contractAddress: string; request: ReturnType<typeof requestOf> }; id: string; at: Begun }, fn: (pressed: Press) => Promise<CallResult>, press: Parameters<typeof once.elsewhere>[0] & { requestId?: string; patches?: boolean }, circuits: string[], own?: ContractProviders): Promise<CallOutcome> => {
    let how: Parameters<Begun['end']>[0], begun = false, stopped = false, tells: unknown; const left = connect.press();
    try {
      await account('start'); // I199: before the state is read
      // first: the browser asks for a file's permission only right after a press. (I200: whether this request is open is known from the entries themselves)
      await backups.gate(slot ? { ...(since === undefined ? {} : { since }), address: press.contractAddress, slot, circuit: press.circuitId, ...(steps.at(press.contractAddress, press.privateStateId) ? { plain: true as const } : {}) /* (I600: hold() waits for the file that has it) */ } : { plain: true, open: async () => (await listAll(journal)).entries.some((e) => !guard.toldOf(e) && e.privateStateId === '' && !otherScope(e, vault.scope) && e.contractAddress.toLowerCase() === of.contractAddress.toLowerCase() && sameRequest(e, of.request) !== false) }).catch(async (error) => { if (slot && await versions.behind(press.contractAddress, press.privateStateId!).catch(() => false)) await versions.ready(press.contractAddress, press.privateStateId!, NO_LOCK); throw error; }); // (I234: a page of an older version is loaded again before anything else is asked of the person)
      if (await once.again(press).catch(() => false)) throw new OnceUsedError();
      const no = await stoppedFirst(guard, (e) => e.contractAddress.toLowerCase() === press.contractAddress.toLowerCase() && e.privateStateId === (press.privateStateId ?? '')); if (no) { how = 'away'; return no; }
      const result = await backups.during(() => { begun = true; return fn(pressed); }); tells = result;
      await dropNews((x) => x.entry!.contractAddress.toLowerCase() === press.contractAddress.toLowerCase() && x.entry!.privateStateId === (press.privateStateId ?? '')); // this one came through: it is the last word now
      how = 'heard'; return { ok: true, result, ...firstInput(beside(result.earlier, true), result, slot || id), ...backups.beside(undefined, slot, ...(slot ? [] : [of])) };
    } catch (thrown) {
      tells = thrown; stopped = true;
      const error = begun ? thrown : unsent(thrown);
      const done = await once.elsewhere(press, error).catch(() => false as const); if (done) return { ok: false, status: 'already-done', sendAgain: false, advice: doneElsewhere(ctx, press.privateStateId === undefined, done === 'unsure'), error };
      const said = adviceForError(error, ctx), past = settledOf(error); if (past?.outcome === 'stored') await keepNews([past]); // I317
      // I875: this press ends with what became of an earlier request: the sentence says which, and that one is the one told with it. What else was found on the way is told by its own row.
      const inWay = (error as { earlier?: SettleResult } | null)?.earlier, first = error instanceof PendingCallError && (past?.outcome === 'stored' || forPerson(past)) ? past : undefined; if (first && first.sameRequest !== true) said.advice = aboutWhen(said.advice, first.entry?.pressedAt ?? first.entry?.createdAt, lang); if (first && inWay && inWay !== first) await keepNews([inWay]);
      const other = said.advice.code === 'node-refused' ? await keysChanged(ofContract(given, own), press.contractAddress, circuits) : undefined; if (other) { said.advice = joinAdvice(other); said.sendAgain = false; } // I246
      // nothing may be left open that the watch would speak of: it looks now, so that onChange follows every "wait"
      if (said.advice.code === 'unknown') void watch.check().then((rs) => changed('calls', rs), () => {});
      if (said.status === 'already-done') how = 'heard'; else if (asksOn({ ok: false, ...said })) how = 'away';
      if (error instanceof PendingCallError && error.settled === undefined && said.advice.code === 'previous-call-open') {
        how = 'away'; if (at.here && of.request.text !== null) { said.advice = { ...said.advice, text: SAY.sameOpen[lang] }; if (error.firstInput) said.advice = noting(said.advice, 'firstInput', ctx); } // I352
        if (line && !at.here && !error.sameRequest) said.sendAgain = true; // I761: a program has no one who reads "please make this one again". (Should it be the same one after all, its wish began before that one was told, and is held: I352)
        if (!at.beside && !at.over) void Promise.resolve().then(() => waitForOther(slot, id, at, press.contractAddress, press.privateStateId ?? '', of.request, press));
      }
      if (line && said.advice.code === 'previous-call-open' && said.advice.kind === 'auto' && error instanceof PendingCallError && error.settled?.sameRequest === false) said.sendAgain = true; // I761: the same, where the one before it is still looked for on the chain
      const swap = said.advice.code === 'contract-refused' && press.privateStateId !== undefined ? await closing.other(press.contractAddress, press.privateStateId).catch(() => undefined) : undefined; if (swap) said.advice = { ...said.advice, text: `${said.advice.text} ${NOTE.closedData[lang]}` };
      const none = said.advice.code === 'state-missing' && press.privateStateId !== undefined ? await noState(press.contractAddress, press.privateStateId).catch(() => null) : null; if (none) said.advice = none.advice; // I612
      return lost({ ok: false, ...said, error, ...(swap ? { acknowledge: swap } : none?.acknowledge ? { acknowledge: none.acknowledge } : ending(past)), ...beside(first ?? inWay ?? (error instanceof PendingCallError ? error.settled : undefined)), ...backups.beside(error, slot, ...(slot ? [] : [of])) });
    } finally { left(); telling.add(clears(tells), stopped); /* I435: the last thing, with nothing to wait for between it and the answer: until then nobody knows, and the same request pressed meanwhile is the same wish */ at.end(how); backups.look(); }
  };

  // I56: midnight-js findDeployedContract stores a random signing key for a contract that has none here. Without private state
  // nothing of the contract is kept on this device, so it is not stored either (else the backup reminder would speak of it)
  const noNewKey = new Proxy(vault as any, { get: (v, k) => (k === 'setSigningKey' ? async () => {} : typeof v[k] === 'function' ? v[k].bind(v) : v[k]) });
  async function attach(spec: JoinSpec, there = contractThere(spec.contractAddress)): Promise<JoinResult> {
    let deployed: any; let callTx: Joined['callTx']; const its = spec.providers === undefined ? {} : { providers: spec.providers };
    const of = (options: CallTxOptions = {}): Joined['callTx'] => {
      let pressed: Press | undefined; const own = givenWith(options, 'callTxWith', spec.privateStateId !== undefined), wrapped = guard.wrap(deployed, { pressed: () => pressed, ...(spec.privateStateId === undefined ? {} : { privateStateId: spec.privateStateId }), ...(spec.circuitIds ? { circuitIds: spec.circuitIds } : {}), ...own, ...its });
      return Object.freeze(Object.fromEntries(Object.entries(wrapped.callTx as Record<string, (...a: unknown[]) => Promise<CallResult>>).map(([circuit, f]) => [circuit,
        async (...given: unknown[]) => { const args = asPressed(given); /* I313: this waits before the guard has them */ return guarded((at) => { pressed = at; try { return f(...args); } finally { pressed = undefined; } } /* (f asks for it before it waits for anything) */, { contractAddress: spec.contractAddress, ...(spec.privateStateId === undefined ? {} : { privateStateId: spec.privateStateId }), circuitId: circuit, args, ...(own.requestId === undefined ? {} : { requestId: own.requestId }), patches: !!own.patchState }, [circuit], spec.providers); }])));
    };
    try {
      await there; if (spec.signingKey !== undefined) await keepGiven(vault, asksKey ? { now: (a) => answered(keyTools.now(a), 'which key the contract takes', t.contractWaitMs ?? 30_000), nameOf: (k) => keyTools.nameOf(k) } : null, spec.contractAddress, spec.signingKey);
      const find = env.find ?? (await answered(import('@midnightntwrk/midnight-js-contracts'), 'loading midnight-js', t.contractWaitMs ?? 30_000) as any).findDeployedContract;
      // no initialPrivateState: midnight-js 6.0.0 then reads what the vault holds (vault/README limit 10)
      const psid = spec.privateStateId === undefined ? {} : { privateStateId: spec.privateStateId };
      deployed = await answered(Promise.resolve(find({ ...ofContract({ ...providers, walletProvider: lined().wallet /* I651: what the handle itself sends (deployed.circuitMaintenanceTx) */ }, spec.providers), ...(psid.privateStateId === undefined ? { privateStateProvider: noNewKey } : {}) }, { contractAddress: spec.contractAddress, ...psid, compiledContract: spec.compiledContract, ...(spec.circuitIds ? { circuitIds: spec.circuitIds } : {}) })), 'joining the contract', t.contractWaitMs ?? 30_000); // I203
      callTx = of();
    } catch (error) { return { ok: false, advice: joinAdvice(error), error }; }
    for (const circuit of Object.keys(spec.once?.circuits ?? {})) if (!Object.hasOwn(callTx, circuit)) throw new Error(`call-guard/start: join({ once }): this contract has no circuit "${circuit}"`);
    const batch: Joined['batch'] = (calls, options = {}) => {
      const given = Array.isArray(calls) ? calls.map((c) => ({ circuitId: c?.circuit, ...(c?.args === undefined ? {} : { args: asPressed(c.args) }) })) : calls as any;
      checkBatch(given);
      for (const c of given) {
        if (!Object.hasOwn(callTx, c.circuitId) || (spec.circuitIds && !spec.circuitIds.includes(c.circuitId))) throw new Error(`call-guard/start: batch: this contract has no circuit "${c.circuitId}"`);
        if (Object.hasOwn(spec.once?.circuits ?? {}, c.circuitId)) throw new Error(`call-guard/start: batch: "${c.circuitId}" uses once(), call it by itself`);
      }
      const own = givenWith(options, 'batch', spec.privateStateId !== undefined);
      const at = { contractAddress: spec.contractAddress, ...(spec.privateStateId === undefined ? {} : { privateStateId: spec.privateStateId }) };
      return guarded((pressed) => guard.batch({ pressed, ...at, compiledContract: deployed.compiledContract, calls: given, ...own, ...its }), { ...at, circuitId: batchName(given), args: batchArgs(given), ...(own.requestId === undefined ? {} : { requestId: own.requestId }), patches: !!own.patchState }, given.map((c: { circuitId: string }) => c.circuitId), spec.providers);
    };
    once.add(spec, spec.once);
    missing.delete(spec.contractAddress.toLowerCase());
    backups.look(); // findDeployedContract may have stored a signing key
    const joined: Joined = { contractAddress: spec.contractAddress, ...(spec.privateStateId === undefined ? {} : { privateStateId: spec.privateStateId }), callTx, callTxWith: of, batch, steps: async (name, list) => {
      let last: CallOutcome | undefined; const heardOf = <A extends unknown[]>(f: (...a: A) => Promise<CallOutcome>) => async (...a: A) => (last = await f(...a)), each = (fs: Joined['callTx']): Joined['callTx'] => Object.fromEntries(Object.entries(fs).map(([c, f]) => [c, heardOf(f)]));
      const its = `steps ${spec.contractAddress.toLowerCase()} ${spec.privateStateId ?? ''} ${String(name).normalize('NFC')}`, at = others.begin(its, its);
      try {
        const r = await steps.steps({ ...joined, callTx: each(callTx), callTxWith: (o) => each(of(o)), batch: heardOf(batch) }, name, list); if (!r.ok && isElsewhere(r.error) && !at.here) void Promise.resolve().then(() => waitForWork(its, at, steps.elsewhere(joined, name)));
        return r.ok && last?.backup ? { ...r, backup: last.backup } : r;
      } finally { at.end(undefined); }
    }, deployed };
    return { ok: true, contract: joined };
  }
  /** I234: the stored state is of the version this page works with, or is brought to it; what is in the way of that otherwise. */
  /** I244: what holds this private state is over on the chain and does not end by waiting: its own sentence, and its "OK". */
  const waitsForPerson = async (at: string, id: string): Promise<{ advice: Advice; acknowledge?: () => Promise<void> } | null> => {
    const mine = (await settleAll().catch(() => [])).find((r) => r.entry?.contractAddress.toLowerCase() === at.toLowerCase() && r.entry.privateStateId === id && !['stored', 'dropped', 'pending', 'busy', 'offline'].includes(r.outcome)); if (!mine) return null;
    const { advice, acknowledge, pressedAt } = view(mine); return { advice: acknowledge ? { ...advice, text: aboutWhen({ ...advice, text: SAY[advice.code === 'landed-but-changed' || advice.code === 'double-landing' ? 'versionPerson' : 'versionPersonPart'][lang] }, pressedAt, lang).text } : advice, ...(acknowledge ? { acknowledge } : {}) };
  };
  /** I356: the app removed it itself: there is an "OK" that brings it back, or the person hears that a backup from after that has not got it either. */
  const removedOne = async (at: string, id: string, error: unknown): Promise<{ advice: Advice; acknowledge?: () => Promise<void> } | null> => {
    if (!(error instanceof VaultStateMissingError) || !error.tombstone) return null; const why = await whyGone(vault, at, id), here = why === 'app';
    return { advice: removedAdvice(ctx, here, why === 'ended'), ...(here ? { acknowledge: async () => { try { await putBack(vault, at, id); } catch { /* this device did not take it now: the next join() has the same button */ } backups.look(); } } : {}) };
  };
  /** I612: the same for whoever found nothing there and did not ask the vault why (midnight-js, at a press or at a join). null: nothing to say but what was said. */
  const noState = async (at: string, id: string) => { const error = await vault.open(at, id).then(() => null, (e: unknown) => e), no = await removedOne(at, id, error); return no && { ...no, error }; };
  /** I551: it was there when join() looked, and a request that settled since, here or in another tab, left nothing: that is what is said, and not "if you have taken part before, restore your backup". */
  const emptied = async (spec: JoinSpec, j: JoinResult): Promise<JoinResult> => {
    if (j.ok || j.advice.code !== 'state-missing' || spec.privateStateId === undefined) return j;
    const no = await noState(spec.contractAddress, spec.privateStateId).catch(() => null); return no ? { ok: false, ...no } : j;
  };
  const fitted = async (spec: JoinSpec): Promise<JoinResult | null> => {
    const at = spec.contractAddress, id = spec.privateStateId!;
    try {
      if ((await vault.meta(at, id))?.shape === (versions.of(at, id) || undefined)) return null; // the usual case: no lock is asked for
      if (await versions.behind(at, id)) await versions.ready(at, id, NO_LOCK);
      for (const end = performance.now() + Math.min(t.contractWaitMs ?? 30_000, 30_000); ;) {
        try { await guard.quiet(at, id, (lock) => versions.ready(at, id, lock)); backups.look(); return null; }
        catch (error) {
          if (!(error instanceof PendingCallError)) throw error;
          // I244: one that is over on the chain and waits for the person does not end by waiting: its own sentence and its "OK"
          const mine = await waitsForPerson(at, id); if (mine) return { ok: false, ...mine, error };
          if (performance.now() >= end) throw error; await new Promise((r) => setTimeout(r, Math.min(500, t.contractWaitMs ?? 500)));
        }
      }
    } catch (error) {
      if (!(error instanceof PendingCallError)) return { ok: false, advice: joinAdvice(error), error };
      // I554: a time only for what was handed over, and only when nothing else is in the way (I664). What stands at the proof server or the wallet of another tab ends there, or never. Not read: the usual time, as nothing says that it was not sent.
      const its = await pendingAll().then((l) => l.entries.filter((e) => e.landed === undefined && e.contractAddress.toLowerCase() === at.toLowerCase() && e.privateStateId === id), () => null), held = its !== null && (!its.length || its.some((e) => e.phase === 'reserved' || e.phase === 'built'));
      return { ok: false, advice: held ? versionHeld(ctx) : versionWaits(ctx, await minutesOfThese(its ?? [])), error };
    }
  };
  // each kind of failure has its own recommendation (codeOfCause); only what is left over is "try again in a moment"
  // asNew: joinAsNew() before it has stored anything (I630): calling join() again would not do what was pressed, so the person presses once more
  /** I675, I681: how often in a row an indexer turned this app away (401, 403), for each contract; one join that went through ends it. */
  const turned = new Map<string, { n: number; at: number }>();
  const counted = async <T extends JoinResult<any>>(spec: JoinSpec, joining: Promise<T>): Promise<T> => {
    const at = JSON.stringify([String(addressOf(spec?.contractAddress)).toLowerCase(), spec?.privateStateId]), began = performance.now(), j = await joining, last = turned.get(at);
    const n = j.ok || !turnedAway(j.error) ? 0 : !last ? 1 : began < last.at ? last.n /* (at once with the one before it: the same trouble) */ : last.n + 1;
    if (!n) turned.delete(at); else if (n !== last?.n) turned.set(at, { n, at: performance.now() }); return n >= 3 && !j.ok && j.advice.code === 'network-down' ? { ...j, advice: show('app-config') } : j;
  };
  const joinAdvice = (error: unknown, asNew = false) => (error instanceof AccountChangedError ? adviceForError(error, ctx).advice : adviceForVersion(error, ctx) ?? (asNew ? adviceForFailure(error, 'join-failed', lang) : adviceForJoin(error, ctx)));
  /**
   * midnight-js findDeployedContract waits for ever for an address nobody deployed at (watchForDeployTxData without
   * maxWaitMs), so a wrong address gave no answer at all: ask first. "Not there" is believed after contractWaitMs (default
   * 30 s: a contract deployed moments ago is not indexed yet). No answer at all is waited for as long as at the start (I301), and after a start that
   * got none only for a moment more. Throws ContractNotFoundError, or what the read threw.
   */
  async function contractThere(address: string): Promise<void> {
    const pdp = given.publicDataProvider;
    if (typeof pdp?.queryContractState !== 'function') return;
    const named = (why: string, cause?: unknown) => Object.assign(new Error(`call-guard/start: ${why}`, cause === undefined ? undefined : { cause }), { name: 'ContractNotFoundError' });
    for (const end = performance.now() + (t.contractWaitMs ?? 30_000); ;) {
      let state: unknown;
      try { state = await answered(reads.ask(async () => pdp.queryContractState(address)), 'whether the contract is there', reads.silent() ? 2_000 : t.startMs ?? 10_000); } // (I327: each ask has its own time, also the last one)
      catch (error) { if ((error as Error | undefined)?.name === 'InvalidArgumentError') throw named(`contractAddress is not a contract address (${String((error as Error).message).slice(0, 80)})`, error); throw error; }
      if (state !== null && state !== undefined) return;
      const left = end - performance.now(); if (left <= 0) throw named('no contract is deployed at contractAddress on this network');
      await new Promise((r) => setTimeout(r, Math.min(left, 2_000)));
    }
  }
  const checkSpec = (spec: JoinSpec) => {
    if (!spec || typeof spec.contractAddress !== 'string' || !spec.contractAddress || (spec.privateStateId !== undefined && (typeof spec.privateStateId !== 'string' || !spec.privateStateId))) {
      throw new Error('call-guard/start: join({ contractAddress, privateStateId, compiledContract }) (privateStateId is left out only for a contract without private state)');
    }
    if (spec.signingKey === null) throw new Error('call-guard/start: join: signingKey is null (leave it out where there is none)');
    checkOnce(spec.once);
    const bad = badProviders(spec.providers); if (bad) throw new Error(`call-guard/start: join: ${bad}`);
  };

  async function restoreBackup(file: Blob | string | null, code: string, own = false): Promise<RestoreResult> {
    await telling.now(); const r: RestoreResult = await backups.restoreBackup(file, code, own).catch((error) => ({ ok: false, advice: unreadStore(error, lang), error })); return withAsks(r, await afterRestore(r.ok || !!r.report?.rows.some((x) => x.changed)));
  }
  /**
   * I602: the page shows one sentence at a time, and that of the restore comes last: it says itself what onChange has just asked of the person (a request of the backup that is not on the chain goes on
   * only when it is pressed), or that would be gone at once and nothing would say it again.
   */
  const withAsks = <R extends { ok: boolean; advice: Advice }>(r: R, asks: string[]): R => {
    const note = NOTE.underWay[lang], { text } = r.advice; if (!asks.length || (!text.includes(note) && !('report' in r))) return r;
    return { ...r, advice: { ...r.advice, text: [...(text.includes(note) ? [text.replace(note, asks.join(' '))] : [text, ...asks])].join(' ') } };
  };
  /** brought: something came in, also where another part of the file did not. Gives back what the person is asked to press, of the rows that have no "OK" of their own (those stay on the page). */
  async function afterRestore(brought: boolean): Promise<string[]> {
    if (during) change(during);
    // a request that came with the file is under way here now: onChange says so before this returns, so that the button waits for it
    // (I146) and one that was over by then says how it ended: nothing else would on this page, or, not landed, ever
    for (const k of ['calls', 'deploys'] as const) { const rs = restoredWith[k]; delete restoredWith[k]; if (rs?.length) { await changed(k, rs); followed(rs, k); } }
    const { odd, part } = looks(), keys = brought ? [...await part(() => authority.settleAll()), ...await part(() => transfers.carried()), ...await part(() => steps.settleAll())] : []; keys.unshift(...odd); if (keys.length) { backups.look(); tellRows(keys); }
    return [...new Set([...rowsOf(last).map((x) => x.r).filter((r) => r.reason === 'carried-unsent'), ...keys].filter((r) => r.advice.code !== 'wallet-refused' /* (refused there: nobody waits for it) */ && r.advice.kind === 'show' && r.sendAgain && !r.acknowledge && !r.cancel).map((r) => r.advice.text))];
  }
  /** The gate for what is no call of a contract's circuit (deploy, replaceAuthority). */
  const gated = async (at: Parameters<typeof backups.gate>[0] & { /** What stops it for certain at its hand-over stops it here (for steps: nothing later is before the wallet). */ sure?: true }) => { try { await account('start'); await env.anew?.(); await backups.gate(at); if (at.sure) await backups.sure({ deploy: true }); return null; } catch (thrown) { const error = unsent(thrown); return { ok: false as const, ...adviceForError(error, ctx), error, ...backups.beside(error) }; } };

  deploys.look();
  /** The wallet has another account now (I199); and a deployment of this very contract that is not settled here comes first (I65). */
  const deploying = async (spec: JoinSpec): Promise<JoinResult | null> => {
    try { await account('start'); } catch (error) { return { ok: false, advice: adviceForError(error, ctx).advice, error }; }
    try { const r = await deploys.before(spec.contractAddress); return r && { ok: false, ...r }; } catch (error) { return { ok: false, advice: joinAdvice(error), error }; }
  };

  /** I904: for the developer, once in a page: the person is stopped only by what is surely theirs. */
  let saidOdd = false; const sayOdd = (names: readonly string[]) => {
    if (saidOdd) return; saidOdd = true; const text = `call-guard/start: this device has ${names.map((n) => `"${n}"`).join(', ')}, and it cannot be told whose ${names.length > 1 ? 'they are' : 'it is'}. If your app used ${names.length > 1 ? 'one of them' : 'it'} before call-guard/start, name it in oldStores, or a person who has data there begins anew beside it (docs/REFERENCE.md)`, emit = (globalThis as any).process?.emitWarning;
    if (typeof emit === 'function') emit.call((globalThis as any).process, text, { code: 'CALL_GUARD_OLD_STORE' }); else console.warn(text);
  };
  /** I388: this version holds nothing of this contract. Does a store of the app before it? No "OK" here: whether that data may stay behind is not for a person to press. */
  const inOld = async (spec: OldAt): Promise<Extract<JoinResult, { ok: false }> | null> => {
    const look = env.older ?? (env.journal ? undefined : (at: OldAt) => oldStoresHere(before, at, (globalThis as any).indexedDB, opts.startAsNewBeside, ownNames(name, networkId))), found = await look?.(spec); if (found?.odd?.length) sayOdd(found.odd); if (!found?.here.length && !found?.unsure.length) return null;
    return { ok: false, advice: { ...show('unreadable'), text: found.text ?? SAY[found.here.length ? 'oldStore' : 'oldStoreUnread'][lang] }, error: new OldStoreError(found) };
  };
  /**
   * I491: a contract without private state leaves nothing here that says "this version uses it" (I56), so the join notes its address. From then on an old store does not stop it, as with a contract whose state
   * is here: midnight-js itself writes a signing key into its own store for whoever calls it beside cg. The newest 500: one that is not among them is only looked for again.
   */
  const joinedPlain = async (address: string, write = false): Promise<boolean> => { const a = address.toLowerCase().replace(/^0x/, ''); let had = false; await vault.record<string[]>('plain', (c) => { had = !!c?.includes(a); return write && !had ? [a, ...(c ?? [])].slice(0, 500) : undefined; }, { anew: true }); return had; };
  const joinPlain = async (spec: JoinSpec, there?: Promise<void>): Promise<JoinResult> => { const j = await attach(spec, there); if (j.ok) await joinedPlain(spec.contractAddress, true).catch(() => {}); /* (not noted: looked for again next time) */ return j; };

  const stop = () => { ended = true; const said = telling.now(); watch.stop(); line?.wake(); deploys.stop(); transfers.stop(); authority.stop(); backups.stop(); return said; };
  const session: StartSession = {
    async join(spec, options = {}) {
      const { version, migrate } = options as Partial<VersionOptions>;
      checkSpec(spec); spec = specNow(spec); /* I313, I342: the app may use its object for the next one */ checkVersion({ version, migrate }, 'join', spec.privateStateId !== undefined); if (spec.privateStateId !== undefined) versions.say(spec.contractAddress, spec.privateStateId, { version, migrate });
      if ('adopt' in options) throw new Error('call-guard/start: join(spec, { adopt }) is not in this version: data the app kept without call-guard/start is not brought over (docs/START-DETAILS.md)'); // (never a silent "no data here")
      const open = await deploying(spec); if (open) return open; await env.anew?.();
      const there = spec.privateStateId === undefined ? undefined : contractThere(spec.contractAddress);
      /** What this device keeps, before midnight-js is asked. null: nothing in the way. */
      const kept = async (): Promise<JoinResult | null> => {
        if (spec.privateStateId === undefined) return await joinedPlain(spec.contractAddress) ? null : inOld(spec); // I56: nothing is stored for it
        const down = await there!.then(() => undefined, (error: unknown) => (error instanceof NoAnswerError ? error : undefined)); if (down) return { ok: false, advice: joinAdvice(down), error: down }; // I301: nothing below is asked of a network that does not answer
        try { await vault.open(spec.contractAddress, spec.privateStateId); }
        catch (error) {
          // nothing stored for this address: is it the address that is wrong? ("bring it from a backup" would not help then)
          if (error instanceof VaultStateMissingError) {
            try { await there; }
            catch (other) { if (codeOfCause(other) === 'wrong-contract') return { ok: false, advice: joinAdvice(other), error: other }; }
            missing.add(spec.contractAddress.toLowerCase());
            if (await backups.cut()) return { ok: false, advice: show('restore-unfinished'), error };
            const no = await inOld(spec); if (no) return no;
          }
          const id = spec.privateStateId, gone = await removedOne(spec.contractAddress, id, error); if (gone) return { ok: false, ...gone, error };
          if (error instanceof VaultStateMissingError && await accounts.has(spec, () => vault.meta(spec.contractAddress, id))) return { ok: false, advice: underOtherAdvice(ctx), error }; // I610
          return { ok: false, advice: joinAdvice(error), error };
        }
        // I66: the state of the file is here and its signing key is not: midnight-js would now make a random one and keep it
        if (await backups.keyToCome(spec.contractAddress)) return { ok: false, advice: show('restore-unfinished'), error: new Error('call-guard/start: a restore was cut off before the signing key of this contract was brought in; the same file again ends it') };
        return fitted(spec);
      };
      // I346: a read of this device that fails is an answer like any other, wherever in there it was. (What attach() throws is for the developer.)
      return await kept().catch((error): JoinResult => ({ ok: false, advice: joinAdvice(error), error })) ?? (spec.privateStateId === undefined ? joinPlain(spec) : emptied(spec, await attach(spec, there)));
    },
    async joinAsNew(spec, initialPrivateState, { version, migrate } = {}) {
      checkSpec(spec); spec = specNow(spec); checkVersion({ version, migrate }, 'joinAsNew', spec.privateStateId !== undefined, false); if (spec.privateStateId !== undefined) versions.say(spec.contractAddress, spec.privateStateId, { version, migrate });
      initialPrivateState = asPressed(initialPrivateState); const open = await deploying(spec); if (open) return open; await env.anew?.();
      if (spec.privateStateId === undefined) {
        if (initialPrivateState !== undefined && initialPrivateState !== null) throw new Error('call-guard/start: joinAsNew() got a first private state but no privateStateId to store it under');
        try { const no = await joinedPlain(spec.contractAddress) ? null : await inOld(spec); if (no) return no; } catch (error) { return { ok: false, advice: joinAdvice(error), error }; }
        return joinPlain(spec);
      }
      try { // no first state is stored for an address nobody deployed at, nor beside one that the app kept before (I388)
        await contractThere(spec.contractAddress); if (await vault.open(spec.contractAddress, spec.privateStateId).then(() => false, (e) => { if (e instanceof VaultStateMissingError) return true; throw e; /* I571: not read is not "there": create() below reads for itself, and would then begin beside the data of the app before */ })) { const no = await inOld(spec); if (no) return no; }
      }
      catch (error) { return { ok: false, advice: joinAdvice(error, true), error }; }
      let made = false; try { await backups.startingAnew(spec.contractAddress, spec.privateStateId, initialPrivateState); await vault.create(spec.contractAddress, spec.privateStateId, initialPrivateState, { shape: versions.of(spec.contractAddress, spec.privateStateId) }); made = true; await backups.startedAnew(spec.contractAddress, spec.privateStateId); }
      catch (error) {
        // a state is already stored: keep it (nothing was written) and join with it
        if (!(error instanceof VaultStateExistsError)) return { ok: false, advice: joinAdvice(error, true), error };
      }
      try { await backups.goOn(); } catch { /* the reminder of a cut-off restore stays: harmless */ }
      const j = await fitted(spec) ?? await emptied(spec, await attach(spec)); return j.ok || !made ? j : { ...j, advice: newStored(j.advice, ctx) }; // I354
    },
    async replaceAuthority(given) {
      const spec = specNow(given), its = `key ${String(spec?.contractAddress).toLowerCase()}`, at = others.begin(its, its), left = connect.press(); try {
        return await waiting_(`authority:${String(spec?.contractAddress).toLowerCase()}`, undefined, async (w) => {
          let how: Parameters<Begun['end']>[0]; try {
            const no = await gated({ ...(typeof spec?.contractAddress === 'string' ? { address: spec.contractAddress, open: () => authority.begun(spec.contractAddress) } : {}), deploy: true }); if (no) { how = 'away'; return { ...no, contractAddress: String(spec?.contractAddress).toLowerCase() }; }
            const r = await authority.replace(spec, at.pressed, w); how = r.advice.code === 'authority-replaced' ? 'heard' : awayOf(r); if (how === 'away' && !at.here && !at.over) void Promise.resolve().then(() => waitForKey(spec.contractAddress, its, at)); if (asksOn(r)) how = 'away';
            const old = !r.ok && r.advice.text === SAY.keyNotOpened[lang] ? await inOld({ contractAddress: spec.contractAddress }).catch((error: unknown) => ({ advice: joinAdvice(error), error })) : null; if (old) return { ...r, advice: old.advice, error: old.error }; // I492: "nothing of this contract is here" is not so where the store of the app before has its key
            return r.ok ? r : lost({ ...r, ...backups.beside(r.error) });
          } finally { at.end(how); }
        }, (error) => ({ ok: false, contractAddress: String(spec?.contractAddress).toLowerCase(), ...adviceForError(error, ctx), error }));
      } finally { left(); at.end(undefined); backups.look(); }
    },
    async deploy(given) {
      const at = others.begin(deployId(given), deployId(given)), spec = specNow(given), left = connect.press();
      try {
        return await waiting_('deploy', undefined, async (w) => {
          let how: Parameters<Begun['end']>[0], gave: DeployOutcome | undefined; try {
            const no = await gated({ deploy: true }) ?? await stoppedFirst(deploys.guard, () => true); if (no) { how = 'away'; return no; } const d = gave = await deploys.deploy(spec, at.pressed, w), r = d.ok ? d : lost({ ...d, ...backups.beside(d.error) }); if (r.ok || r.advice.code === 'deployed') await dropNews((x) => x.entry!.circuitId === DEPLOYMENT && x.entry!.privateStateId === idOf(spec)); how = awayOf(r); if (how === 'away' && !at.here && !at.over) void Promise.resolve().then(() => waitForDeploy(spec, at)); if (asksOn(r)) how = 'away'; return r;
          } finally { if (gave) deploys.said(gave); /* (I435) */ at.end(how); }
        }, (error) => ({ ok: false, ...adviceForError(error, ctx), error }));
      } finally { left(); at.end(undefined); backups.look(); }
    },
    async transfer(given) {
      transfers.check(given); const spec = specNow(given), its = `payment ${spec.paymentId.normalize('NFC')}`, at = others.begin(its, its), left = connect.press();
      try {
        return await waiting_('payment', undefined, async (w) => {
          const no = await gated({ deploy: true, open: () => transfers.begun(spec.paymentId) }); if (no) return { ...no, paymentId: spec.paymentId }; // I161: a payment is lost with the device as a call is
          const r = await transfers.transfer(spec, w); if (!r.ok && isElsewhere(r.error) && !at.here && !at.over) void Promise.resolve().then(() => waitForWork(its, at, transfers.elsewhere(spec.paymentId))); return r.ok ? r : lost({ ...r, ...backups.beside(r.error) });
        }, (error) => ({ ok: false, paymentId: spec.paymentId, ...adviceForError(error, ctx), error }));
      } finally { left(); at.end(undefined); backups.look(); }
    },
    recover,
    makeBackup: async () => { await telling.now(); return backups.makeBackup(); }, stopKeepingBackup: backups.stopKeeping, autoBackup: backups.autoState,
    async setUpBackup(o) { const r = await backups.setUpBackup(o); return withAsks(r, await afterRestore(r.ok)); }, // (it may have taken over from another device)
    codeQuestion: backups.codeQuestion, confirmCode: backups.confirmCode, continueWithout: backups.continueWithout, forgetBackup: backups.forgetBackup,
    restoreBackup: (file, code) => restoreBackup(file, code), takeOver: async () => {
      if (!opts.backupStore && !auto?.able) return { ok: false, advice: show('app-config') };
      let code: string | null; try { code = await backups.code(); } catch (error) { return { ok: false, advice: unreadStore(error, lang), error }; } // I335: nobody typed anything
      return code === null ? { ok: false, advice: show('backup-not-found') } : restoreBackup(null, code, true);
    },
    get recovered() { transfers.heard(firstKeys); authority.said(firstKeys); for (const r of recovered) read.add(alike(r)); first.forEach((x, i) => heard.add(nameOf(recovered[firstKeys.length + i], x))); return recovered; },
    async forgetPutAside(spec) { if (!spec || typeof spec.contractAddress !== 'string' || typeof spec.privateStateId !== 'string') throw new Error('call-guard/start: forgetPutAside({ contractAddress, privateStateId })'); await closing.forget(spec.contractAddress, spec.privateStateId); }, // I752
    async undoChange(spec) {
      checkSpec(spec); spec = specNow(spec); if (spec.privateStateId === undefined) return false;
      const open = await openOn(spec.contractAddress, spec.privateStateId);
      if (open) return false;
      // I710: a request that began after that look has put its patchState there by now, or is being built on what is stored: looked at once more under the lock that a request has while it is made
      try { return await undisturbed(spec.contractAddress, spec.privateStateId, async () => (await versions.behind(spec.contractAddress, spec.privateStateId!) ? false : vault.putBack(spec.contractAddress, spec.privateStateId!))); }
      catch (error) { if (error instanceof PendingCallError) return false; throw error; }
    },
    providers: { ...providers, walletProvider: lined().wallet, ...(midnight ? { midnightProvider: midnight } : {}), privateStateProvider: appVault },
    guard, vault: appVault, get deployGuard() { return deploys.guard; },
    stop, close: async () => { await telling.now(); await backups.finish(); await stop(); },
  };
  { const { join, joinAsNew } = session; session.join = ((spec: JoinSpec, o?: any) => counted(spec, join(spec, o))) as typeof join; session.joinAsNew = ((spec: JoinSpec, first: unknown, o?: any) => counted(spec, joinAsNew(spec, first, o))) as typeof joinAsNew; } // I681
  return session;
}
