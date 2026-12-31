// vault (CONTRACTS v3 section 1): a thin layer over the official midnight-js 6.0.0 Level private state provider.
// Level keeps the encryption, the account split, password rotation and persistence. The vault adds only:
//   (a) its own meta + state consistency (1.2.4 `next` mark, 1.2.5 settle) and update() read-modify-write, all
//       serialized with Web Locks in three layers (1.2.6),
//   (b) a canary on first open that fixes both Level salts (state and signing-key sub-stores) under one exclusive lock,
//   (c) generation / lineage per key, (d) the network anchor (1.6), (e) environment().
// No new crypto: state = Level encryption; archive() = official exports inside call-guard/seal's envelope.
// Every meta row lives in the same Level sub-store under the fixed META address (32 zero bytes), so Level encrypts
// it and changePassword() re-encrypts it with the states; app states stay at their own address in Level's format (V-I7).
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import type { PrivateStoragePasswordProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import type { ContractPrivateStates, ExportPrivateStatesOptions, ImportPrivateStatesOptions, ImportPrivateStatesResult, PrivateStateExport, ExportSigningKeysOptions, ImportSigningKeysOptions, ImportSigningKeysResult, SigningKeyExport } from '@midnightntwrk/midnight-js-types';
import superjson from 'superjson';
import { Level } from 'level';
import { InvalidArgumentError } from '@midnightntwrk/midnight-js-protocol/errors';
import { keyOf, indexerChain, type ChainReader } from '../src/browser.ts';
import { addressOf } from '../src/core/hash.ts';
import { graphqlError, httpError } from '../src/chain/schema.ts';
import { again } from '../src/core/again.ts';
import { inTime } from '../src/core/opening.ts';
import { isDamaged } from '../src/core/errors.ts';
import { seal, deriveKey, newSalt, encode, decode } from '../src/seal.ts';
import { useBuffer } from '../src/core/codec.ts';
import { passwordForm, passwordForms } from '../src/core/password.ts';
import { asPressed } from '../src/core/request.ts';
import pkg from '../package.json' with { type: 'json' };
import { H, ABSENT, OPAQUE, digestOf, oddHash, uncarried } from './hash.ts';
import { webLocks } from './locks.ts';
import { withStage, type Stage } from './stage.ts';
// The journal rule of CONTRACTS 2.2.2 lives with the backup format (portable/format.ts imports only src/, never vault/): one
// function for what archive() carries and what an import accepts, so an archive never holds an entry the import refuses.
import { appStep, entryFault, stepOf, stepHere } from '../portable/format.ts';
import { VaultOlderError, type KnownNetwork, VaultConfigError, VaultNetworkError, VaultRaceError, VaultSigningKeysOffError, VaultOfflineError, VaultStaleDecisionError, VaultStateMissingError, VaultStateExistsError, VaultStateMismatchError, VaultUnreadOverwriteError, VaultOutdatedError } from './errors.ts';
import type { VaultOptions, VaultHeader, KeyMeta, ProvisionalMeta, Point, Via, NetworkIdentity, IndexEntry, KeyRef, LockManagerLike, VaultEvent, PasswordSource, SigningKeyMembers, JournalEntry, StateCopy } from './types.ts';

// I235: the Buffer this store gives back (its own copy in a browser). What it is told to restore is registered with superjson: another copy of that knows nothing of it.
try { useBuffer(superjson.deserialize({ json: '00', meta: { values: [['custom', 'buffer']] } } as never)); } catch { /* the Buffer of the page, if it has one */ }

/** 1.1.2: the fixed meta address. Level 6.0.0 accepts it as a contract address (V1 pins this). */
export const META = '0'.repeat(64);
const ROW = { canary: 'cg~canary', header: 'cg~vault', index: 'cg~index', m: (k: string) => `cg~m~${k}`, s: (a: string) => `cg~s~${a}`, r: (n: string) => `cg~r~${n}`, n: (n: string) => `cg~n~${n}`, wrote: 'cg~w' };
/** I371: which rows of values were written last, in all tabs. n goes up by one with each. id: of this store, drawn with the first. */
interface Wrote { id: string; n: number; last: [number, string][] }
const WROTE_MAX = 64;
const ANCESTRY_MAX = 16;

interface IndexRow { v: 2; keys: IndexEntry[]; signing: string[] }
type AnyMeta = KeyMeta | ProvisionalMeta;
const isProv = (m: AnyMeta): m is ProvisionalMeta => (m as ProvisionalMeta).provisional === true;
const shaped = (m: KeyMeta, n: number | undefined): KeyMeta => { if (n === undefined || (m.shape ?? 0) === n) return m; const { shape: _s, ...o } = m; return n > 0 ? { ...o, shape: n } : o; };
/** I333: the names of what an answer that is no copy (any more) throws: CopyDamagedError, and WebCrypto's and JSON's own for a CopyStore of the app's. */
const NO_COPY = new Set(['CopyDamagedError', 'WrongPasswordError', 'CopiesSaltError', 'OperationError', 'InvalidCharacterError', 'SyntaxError']);
const strip = (m: KeyMeta): KeyMeta => { const { next: _n, ...rest } = m; return rest; };
/** I337 (as I313): the value as it is when it is given. What is written takes many steps, and the app may go on with its object meanwhile: the copy, the row and the value would each hold another one. */
const asGiven = <T>(v: T): T => (v === null || v === undefined || uncarried(v) ? asPressed(v) : decode<T>(encode(v)));
const sameNet = (a?: NetworkIdentity, b?: NetworkIdentity) => !!a && !!b && a.genesis === b.genesis && a.networkId === b.networkId && !(a.origin && b.origin && a.origin !== b.origin);
const normGenesis = (g: string) => String(g).toLowerCase().replace(/^0x/, '');

export type NetworkState = 'same' | 'foreign-network' | 'unchecked';
export type KeyPoint = Omit<KeyMeta, 'v' | 'next' | 'updatedAt' | 'outsideWrites'> & { v: 2; privateStateId: string };

export interface VaultEnvironment {
  persisted: boolean | 'unknown'; webLocks: boolean; indexedDB: boolean; signingKeys: 'off' | 'include';
  network: NetworkState; passwordSource: PasswordSource; opaqueKeys: string[];
}
export interface ArchiveOptions {
  /** The backup password (1.5.2): separate from the store password, asked for each export. Level's policy applies. */
  password: string | PrivateStoragePasswordProvider;
  includeSigningKeys?: boolean;
  /** Pending journal entries the app read BEFORE calling archive() (2.3.2: journal first). Only submitting/submitted ones of archived keys are kept. */
  journal?: JournalEntry[];
}

/** N1 open(): the app's own comparison of the stored state with what the chain shows (the vault never reads the chain for it). */
export interface OpenOptions<PS> {
  /** E.g. the public key derived from the stored secret = the owner the contract's ledger holds. false -> VaultStateMismatchError. Runs after the key lock is released; a throw is passed on as is. */
  check?: (state: PS) => boolean | Promise<boolean>;
}
export interface UpdateOptions {
  /** N1: refuse a missing (or removed) key with VaultStateMissingError before fn runs, instead of passing null. Default false (0.1 behaviour). */
  mustExist?: boolean;
  /** I84: keep the value this replaces (or removes), for keptState() and putBack(). Needs VaultOptions.copies. */
  keep?: boolean;
  /** I234: the app's number of the shape of the new value. Left out: as it was. */
  shape?: number;
  /** I167: what the new value came from, where two devices do the same: they are told to be one step then. */
  by?: string;
}

/** hash: of the value; n: its generation; at: the contract, lower case; by: the step that led to it (I167). */
export interface Held { key: string; hash: string; n: number; at: string; by?: string }
export interface Vault extends SigningKeyMembers {
  readonly vaultId: string; readonly scope: string;
  forContract(contractAddress: string): ContractPrivateStates<string, unknown>;
  clearAll(): Promise<void>;
  /**
   * N1: the stored state of a key that must exist. Nothing stored (or removed) -> VaultStateMissingError, nothing written,
   * never a new state. The network is read again first: a store of another network -> VaultNetworkError (ACCEPTANCE-RC3
   * #9: a call could land and then not be saved). `check` (optional): the app's comparison with the chain; false -> VaultStateMismatchError.
   */
  open<PS>(contractAddress: string, privateStateId: string, o?: OpenOptions<PS>): Promise<PS>;
  /** N1: store the first state of a key (a new participant / a deploy the app names). A state already stored -> VaultStateExistsError, nothing written. */
  create<PS>(contractAddress: string, privateStateId: string, initial: PS, o?: { /** I234 */ shape?: number }): Promise<PS>;
  /** Read-modify-write under the key lock. A missing key gives fn(null) (open-or-create, kept for 0.1); `{ mustExist: true }` refuses it (N1). */
  update<PS>(contractAddress: string, privateStateId: string, fn: (cur: PS | null, shape: number) => PS | Promise<PS>, o?: UpdateOptions): Promise<PS>;
  meta(contractAddress: string, privateStateId: string): Promise<(KeyMeta & { key: string }) | null>;
  /**
   * I83, I84: this vault for code that is not the guard's (what ./start hands to the app): set() over a state this view has not
   * read as it is stored now -> VaultUnreadOverwriteError, nothing written; every value it replaces or removes is kept. The same for a
   * contract's signing key, and for an import that overwrites (I204). own: ids that are not the app's: it cannot write or clear them.
   * shape (I234): the number of the shape this page works with. A value stored with another one is not written over: VaultOutdatedError when
   * that one is higher, InvalidArgumentError when it is lower (join() first). What it writes anew gets this number.
   * landed: did this app hand a transaction over by itself? Then a set() may be what came of it, and is not refused for its kind (V-I20).
   */
  forApp(o?: { own?: (privateStateId: string) => boolean; landed?: () => boolean; shape?: (contractAddress: string, privateStateId: string) => number; /** I897: something the app put here is stored (or removed). */ wrote?: () => void }): Vault;
  /** I204: the signing key the app last replaced or removed here, or null. */
  keptSigningKey(contractAddress: string): Promise<unknown | null>;
  /** I84: the value the app last replaced or removed here, or null. */
  keptState(contractAddress: string, privateStateId: string): Promise<unknown | null>;
  /** I84: puts the kept value back, and keeps the one it replaces: calling it twice changes nothing. Nothing kept, or something else was written since (a call landed) -> false. */
  putBack(contractAddress: string, privateStateId: string, /** I710: only where nothing is stored now (it was removed). */ gone?: boolean): Promise<boolean>;
  list(): Promise<{ entries: IndexEntry[]; unreadable: string[] }>;
  /** @internal ./start: every private state and signing key that is stored here now, each looked at once. halt: read no further. */
  held(halt?: () => boolean): Promise<Held[]>;
  /** @internal ./start (I371): of each value (without an id: of the signing key) what held() or list() read in this page, where nothing was written to it since, in any tab; null: not known, ask meta() and get(). As of this call. */
  known(): Promise<(contractAddress: string, privateStateId?: string) => { meta: KeyMeta; state: unknown } | null>;
  adopt(keys: KeyRef[]): Promise<void>;
  /** I242: removes a value that cannot be opened (damaged) and has no copy, so that a backup of it can come in. Without privateStateId: the contract's signing key. False: it can be read, nothing was done. */
  dropDamaged(ref: KeyRef | { contractAddress: string }): Promise<boolean>;
  /** @internal ./start (I311): the shape a stored value has by its row, also when the value itself is damaged. undefined: the row cannot be read either. */
  shapeLeft(contractAddress: string, privateStateId: string): Promise<number | undefined>;
  importRecord(ref: KeyRef, state: unknown | null, point: Omit<KeyMeta, 'next' | 'updatedAt'>, expect: { generation: number; stateHash: string } | null, mode: 'copy' | 'rollback'): Promise<void>;
  // Signing keys with points (1.4.2 'include', portable only): the same 1.2 meta, 1.2.4 write order, 1.2.6 locks and
  // 1.3.2 expect check as the state members above, on the slot `cg~s~<address>`. signingKeys: 'off' -> VaultSigningKeysOffError.
  /** 1.2.2 + 1.2.5 under the key lock, then the signing key's meta (null = neither meta nor key). */
  signingKeyMeta(contractAddress: string): Promise<(KeyMeta & { key: string }) | null>;
  /** Contract addresses with a signing-key meta (tombstones included), as list() does for states. */
  /** The contracts whose signing key is here. One that cannot be read (damaged) is among them: signingKeyMeta() throws for it alone. */
  listSigningKeys(): Promise<string[]>;
  /** importRecord for the signing key of one contract (1.3.2). key = null writes a tombstone. */
  importSigningKeyRecord(contractAddress: string, key: unknown | null, point: Omit<KeyMeta, 'next' | 'updatedAt'>, expect: { generation: number; stateHash: string } | null, mode: 'copy' | 'rollback'): Promise<void>;
  /**
   * ACCEPTANCE-RC3 #9: VaultNetworkError if this store belongs to another network than the one the chain shows now (read
   * again; unreadable: the last network read, else the networkId alone). Writes nothing but a network it learns for the
   * first time. For whoever is about to do something that must be saved here afterwards (a guard, before it proves).
   */
  checkNetwork(): Promise<void>;
  network(): Promise<{ recorded?: NetworkIdentity; current?: NetworkIdentity; state: NetworkState; archived?: VaultHeader['archived'] }>;
  archive(opts: ArchiveOptions): Promise<string>;
  rebaseNetwork(seen: { network: NetworkIdentity; archivedBackupId: string }): Promise<void>;
  /**
   * I560: refused (VaultConfigError, nothing changed) without onlyStore: true, and always for what ./start hands to the app. The official one changes this store alone: the journal of the
   * requests and the second copies keep the password they were opened with, so a request that is open then could not be read with the new one, and not be saved. onlyStore: no guard uses this
   * vault, or its journal and copies have a password of their own. States and signing keys are two stores: createVault({ signingKeys: 'include' }) opens only when both have changed
   * (cut off between the two: the official levelPrivateStateProvider(...).changeSigningKeysPassword() on the same name and account finishes it).
   */
  changePassword(oldP: PrivateStoragePasswordProvider, newP: PrivateStoragePasswordProvider, o?: { maxEntries?: number; onlyStore?: true }): Promise<{ entriesMigrated: number }>;
  changeSigningKeysPassword(oldP: PrivateStoragePasswordProvider, newP: PrivateStoragePasswordProvider, o?: { maxEntries?: number; onlyStore?: true }): Promise<{ entriesMigrated: number }>;
  environment(): Promise<VaultEnvironment>;
  /**
   * A small value of the layer above (./start keeps its backup code and what its last file holds here). Stored beside the
   * vault's own meta rows, so encrypted and re-encrypted (changePassword) as they are; it is not a private state: never in
   * list(), an archive() or a backup, and clearAll() leaves it. fn runs under the record's own lock (all tabs): it gets the
   * stored value and returns the one to store; undefined, or no fn, writes nothing. Resolves to what is stored then.
   * With VaultOptions.copies a power cut does not take it back (I207). anew: when it is damaged and no copy of it can be read, it is as one that was never
   * written (I266), for a record whose holder can do without; one that cannot be read for another reason is thrown as ever.
   */
  record<T>(name: string, fn?: (cur: T | null) => T | undefined, o?: { anew?: boolean }): Promise<T | null>;
  /**
   * I208: values written in this page whose second copy (VaultOptions.copies) failed: tried once more now; null when every one has its
   * copy (or there are no copies), else how many have none and what the last try said. A power cut can still take those back.
   */
  uncopied(): Promise<{ values: number; error: unknown } | null>;
}

interface Slot {
  key: string; metaRow: string; lock: string; /** Of a private state, not of a signing key. */ at?: KeyRef;
  read(): Promise<unknown>; write(v: unknown): Promise<void>; del(): Promise<void>; index(): Promise<void>;
}

/** Without copies the last writes can be gone after a power cut, and nobody would know (I80): said once, where the developer sees it. */
let saidOneCopy = false;
const oneCopy = () => {
  if (saidOneCopy) return; saidOneCopy = true;
  const text = 'call-guard vault: no `copies` given. After a power cut the last writes of the private state can be gone and an older state can come back, and nothing here would notice. Give idbCopies(name, password) from @proof-kit/call-guard/start in a browser, fileCopies(folder, password) from @proof-kit/call-guard/start/node in Node.';
  const node = (globalThis as any).process?.emitWarning;
  if (typeof node === 'function') node.call((globalThis as any).process, text, { code: 'CALL_GUARD_ONE_COPY' }); else console.warn(text);
};

export async function createVault(opts: VaultOptions): Promise<Vault> {
  // ---- configuration (1.3.3). Every refusal here writes nothing.
  if (!opts || typeof opts.name !== 'string' || !opts.name) throw new VaultConfigError('name (Level midnightDbName) is required');
  if (typeof opts.accountId !== 'string' || !opts.accountId.trim()) throw new VaultConfigError('accountId (the wallet coin public key) is required');
  if (typeof opts.password !== 'function') throw new VaultConfigError('password must be a PrivateStoragePasswordProvider (the vault never derives one)');
  if (typeof opts.networkId !== 'string' || !opts.networkId) throw new VaultConfigError('networkId is required');
  if (!opts.chain && !opts.indexerUri) throw new VaultConfigError('indexerUri or chain is required (the network anchor, 1.6)');
  const locks: LockManagerLike | undefined = opts.locks ?? webLocks();
  if (!locks) throw new VaultConfigError('Web Locks are not available (browsers need https or localhost; Node: pass locks: memoryLocks())');
  if (!globalThis.crypto?.subtle || typeof globalThis.crypto.randomUUID !== 'function') throw new VaultConfigError('WebCrypto is not available (needs a secure context)');
  if (!opts.levelFactory && typeof (globalThis as any).indexedDB === 'undefined') throw new VaultConfigError('IndexedDB is not available (pass levelFactory outside a browser)');
  const signingMode = opts.signingKeys ?? 'off';
  if (signingMode !== 'off' && signingMode !== 'include') throw new VaultConfigError(`signingKeys must be 'off' or 'include'`);
  if (signingMode === 'off' && opts.signingKeyDelegate === undefined) {
    throw new VaultConfigError(`signingKeys: 'off' needs signingKeyDelegate (deployContract stores the key AFTER the deploy lands; a throw then loses it). Pass null only if this DApp never deploys`);
  }
  if (!opts.copies) oneCopy();
  const usingWebLocks = !opts.locks;
  const passwordSource: PasswordSource = (opts.password as any).passwordSource === 'device-secret' ? 'device-secret' : opts.passwordSource ?? 'app';
  const chain: ChainReader = opts.chain ?? indexerChain(opts.indexerUri!);
  const scope = opts.accountId;
  // V-I19: the names of what this account's store holds, read once while the vault opens (the official provider lists none)
  let names: Map<string, string[]> | null = opts.levelFactory ? new Map() : null;
  /**
   * I304: midnight-js' own record of a store (its salt, and a check of the key). Damaged, it hides every value of the store, and there is no copy of it. But each value carries the
   * salt, and where that record is not found midnight-js takes it from there, sees that the password opens the value, and only then writes the record anew. So it is not found.
   */
  let unfound = false, shut = false; /* it did not open in time (I432): asked again, it would take as long again */ const OWN = '__midnight_encryption_metadata__';
  /** I590: while the forms of a password are tried, a store that holds nothing yet is not begun (its first record would settle which form it is under). */
  let probing = false; const EMPTY = new Error('call-guard vault: this store holds nothing yet');
  const anew = async <T>(ask: () => Promise<T>): Promise<T> => { try { return await ask(); } catch (e) { if (shut || e === EMPTY) throw e; unfound = true; try { return await ask(); } catch { throw e; } finally { unfound = false; } } };
  /** I283: the header as it lay there at the last visit to the store, sealed, and the one that was opened and is ours. midnight-js reads its own record first at each visit: the header comes along, in one go. */
  const HEADER = `${META}:${ROW.header}`; let lies: string | undefined, ours: string | undefined;
  const naming = (make: NonNullable<VaultOptions['levelFactory']>): NonNullable<VaultOptions['levelFactory']> => (db) => {
    const level: any = make(db);
    if (typeof level?.sublevel !== 'function') return level;
    const sublevel = (name: string, ...rest: unknown[]) => {
      const sub = level.sublevel(name, ...rest), open = sub.open.bind(sub), get = sub.get.bind(sub);
      sub.get = async (k: unknown, ...a: unknown[]) => {
        if (k !== OWN) return get(k, ...a);
        const [own, head] = await sub.getMany([OWN, HEADER]); if (head !== undefined) lies = head; /* (the store of the signing keys has none) */ return unfound ? undefined : own;
      };
      if (sub.put) { const put = sub.put.bind(sub); sub.put = async (k: unknown, ...a: unknown[]) => { if (probing && k === OWN && !(await sub.keys({ limit: 1 }).all()).length) throw EMPTY; return put(k, ...a); }; }
      sub.open = async (...a: unknown[]) => { const r = await open(...a); try { if (names && !names.has(name)) names.set(name, await sub.keys().all()); } catch { /* a store that lists nothing: export says when it finds nothing */ } return r; };
      return sub;
    };
    const open = async () => { shut = false; await inTime(level.open() as Promise<void>, db, () => { void level.close().catch(() => {}); }, () => { shut = true; }); }; // I432: midnight-js opens it for each visit. (Only what is over IndexedDB: a folder waits for other processes, which may take long)
    return new Proxy(level, { get: (o, k) => (k === 'sublevel' ? sublevel : k === 'open' && level.type === 'browser-level' ? open : typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }); // (what was given stays as it is: it may be the same one each time)
  };
  // V-I22, I590: the same password can be typed in more than one form. A new store is made under one of them (passwordForm); the others open one that the official provider made under what it was given.
  let form = passwordForm, before: typeof form | undefined; // before: until the last changePassword(); the store of the signing keys is changed by a call of its own
  const password = async () => form(await opts.password());
  const FORMS = [passwordForm, (p: string) => p, (p: string) => p.normalize('NFD')];
  /** The form this store was made with; gives its canary. That cannot be read with any: the first error, and nothing is written. */
  const findForm = async (): Promise<unknown> => {
    const typed = await opts.password(), forms = passwordForms(typed).map((p) => FORMS.find((f) => f(typed) === p)!), canary = () => anew(() => readRow(ROW.canary)), keys = () => anew(() => whole(lvl.getSigningKey(META)));
    type Is = { its?: unknown; empty?: true; no?: unknown }; const states: Is[] = [], signs: Is[] = [], has = (x: Is) => 'its' in x;
    const ask = async (f: typeof form, read: () => Promise<unknown>): Promise<Is> => { form = f; try { return { its: await read() }; } catch (e) { if (shut) throw e; return e === EMPTY ? { empty: true } : { no: e }; } };
    probing = true;
    try { // the two stores of one account can lie under two forms, and one of them can be new
      for (const f of forms) {
        const s = await ask(f, canary); states.push(s); signs.push(signingMode !== 'include' || (forms.length === 1 && !s.empty) ? { empty: true } : await ask(f, keys));
        if (states.length === 1 && !('no' in s) && !('no' in signs[0])) break; // the usual case
      }
    } finally { probing = false; }
    const at = states.findIndex(has) >= 0 ? states.findIndex(has) : states[0].empty ? signs.findIndex(has) : -1; form = forms[Math.max(at, 0)];
    if (at >= 0 && has(states[at])) return states[at].its;
    if (states[0].empty) { if (at < 0 && 'no' in signs[0]) throw signs[0].no; return canary(); } // new: begun under this form. Not beside signing keys that this password does not open
    if (isDamaged(states[0].no)) return null; /* I242: it holds nothing; it is written anew, which midnight-js refuses with a wrong key */ throw states[0].no;
  };
  /** A password given for the store as it is now, in the form it was made with. */
  const asStored = (p: PrivateStoragePasswordProvider, was = form): PrivateStoragePasswordProvider => async () => was(await p());
  const lvl = levelPrivateStateProvider<string, unknown>({
    midnightDbName: opts.name, accountId: opts.accountId, privateStoragePasswordProvider: password,
    levelFactory: naming(opts.levelFactory ?? ((db) => new Level(db, { createIfMissing: true }))), // (midnight-js' own default)
  });
  const metaView = lvl.forContract(META);
  const keeps = (what: string, more = '') => new VaultConfigError(`${what}() is not done here: the journal of the requests and the second copies would keep the old password, and a request that is open now could not be read any more. Nothing was changed${more}`);
  const alone = (what: string, o?: { onlyStore?: true }) => { if (o?.onlyStore !== true) throw keeps(what, `. Give { onlyStore: true } where nothing beside this store has its password`); }; // I560
  /** I562, I590: what an official import opens, in each form: whoever made the file may have given midnight-js any. That it did not open is said before that a form is too short; what the right form says, at once. */
  const inForms = async <O extends { password?: string }, R>(o: O | undefined, go: (o: O | undefined) => Promise<R>): Promise<R> => {
    const forms = passwordForms(o?.password ?? await opts.password()), no: any[] = []; if (forms.length === 1) return go(o);
    for (const p of forms) try { return await go({ ...o, password: p } as O); } catch (e: any) { if (e?.name !== 'ExportDecryptionError' && e?.name !== 'ImportPasswordValidationError') throw e; no.push(e); }
    throw no.find((e) => e.name === 'ExportDecryptionError') ?? no[0];
  };
  /** I590: an official export is made under the one form. Without a password it is the store's, which the official provider may have been given in another form, one that alone is long enough. */
  const inForm = async <O extends { password?: string }, R>(o: O | undefined, go: (o: O | undefined) => Promise<R>): Promise<R> => {
    if (o?.password !== undefined) return go({ ...o, password: passwordForm(o.password) }); const typed = await opts.password(); if (form(typed) === passwordForm(typed)) return go(o);
    try { return await go({ ...o, password: passwordForm(typed) } as O); } catch (e: any) { if (e?.cause?.name !== 'PasswordValidationError') throw e; return go(o); }
  };
  /** I242: midnight-js takes a value that is cut short for one of before its encryption, and fails over the JSON of it: damaged like the others. */
  const whole = async <T>(ask: Promise<T>): Promise<T> => { try { return await ask; } catch (e) { throw (e as Error | undefined)?.name === 'SyntaxError' ? Object.assign(new Error('call-guard vault: a stored value is not whole', { cause: e }), { name: 'PrivateStateDecryptionError', reason: 'malformed' }) : e; } };
  const readRow = <T>(r: string) => whole(metaView.get(r)) as Promise<T | null>;
  /**
   * I371: a value as this page read it last, by its row. Whoever only asks what is here (held(), list(), a backup) asks one row, ROW.wrote, which of them were written since, and does not read and hash
   * them all again each time. That row is written under the lock of the value and BEFORE it, and a value is remembered with the count from before its lock was asked for: so a write of another tab is either
   * seen in the count, or was over before the value was read. READ_MS: somebody who writes past the vault is still found. forContract().get(), meta() and every write read for themselves.
   */
  const READ_MS = 300_000, recent = new Map<string, { at: number; id: string; n: number; meta: KeyMeta; state: unknown }>();
  /** Damaged, or not what this version writes: begun anew, under another id, and then nothing that was read before still stands. */
  const readWrote = async (): Promise<Wrote | null> => { const w = await readRow<Wrote>(ROW.wrote).catch((e) => { if (!isDamaged(e)) throw e; return null; }); return w && typeof w.id === 'string' && Number.isSafeInteger(w.n) && Array.isArray(w.last) ? w : null; };
  const wrote = (row: string) => locks.request(L('wrote'), { mode: 'exclusive' }, async () => { const w = await readWrote(), n = (w?.n ?? 0) + 1; await whole(metaView.set(ROW.wrote, { id: w?.id ?? globalThis.crypto.randomUUID(), n, last: [...(w?.last ?? []).filter(([, r]) => r !== row), [n, row] as [number, string]].slice(-WROTE_MAX) } satisfies Wrote)); });
  const isValue = (r: string) => r.startsWith('cg~m~') || r.startsWith('cg~s~');
  /** told: the mark that came before this row, under the same lock, was already counted. */
  const writeRow = async (r: string, v: unknown, told = false) => { recent.delete(r); if (!told && isValue(r)) await wrote(r); return whole(metaView.set(r, v)); };
  const delRow = async (r: string) => { recent.delete(r); if (isValue(r)) await wrote(r); return metaView.remove(r); };
  /** What was written until now, and of a value whether what this page knows of it still stands. */
  const sinceNow = async () => {
    const w = await readWrote(), id = w?.id ?? '', n = w?.n ?? 0, first = w && w.last.length >= WROTE_MAX ? w.last[0][0] : 0;
    return { id, n, still: (row: string) => { const x = recent.get(row); return x && x.id === id && x.n <= n && x.n + 1 >= first && performance.now() - x.at < READ_MS && !w?.last.some(([m, r]) => r === row && m > x.n) ? x : undefined; } };
  };
  /** I283: a header of another number than ours was written by a version that knows more: nothing is read on, and nothing written. */
  const readHeader = async (): Promise<VaultHeader | null> => {
    const h = await readRow<VaultHeader>(ROW.header).catch((e) => ofCopy<VaultHeader>(ROW.header, e, null).then((is) => { torn = true; return is; })); if (h && h.v !== 2) throw new VaultOutdatedError('another version of call-guard has written this store'); if (h && h.form !== 'cg2') throw new VaultOlderError(); ours = h ? lies : undefined; return h;
  };
  /** What a visit gave, once the header it found is known to be ours: one that is there anew is opened first. */
  const ofOurs = async <T>(visit: () => Promise<T>): Promise<T> => { try { return await visit(); } finally { if (ours === undefined || lies !== ours) await readHeader(); } };
  let header!: VaultHeader, torn = false; // torn: the row is damaged, and what counts is its copy (I304)
  const writeHeader = async (h: VaultHeader) => { if (opts.copies) await copyAside(ROW.header, 1, h); await writeRow(ROW.header, h); };
  const emit = (e: VaultEvent) => { try { const r = opts.onEvent?.(e) as unknown; if (r instanceof Promise) r.catch(() => {}); /* I346 */ } catch { /* an app handler must not break a write */ } };

  // ---- locks (1.2.6, V-I17): key op = all(shared) -> <key> -> index; multi-key op = all(exclusive).
  const L = (s: string) => `call-guard-vault:${opts.name}:${s}`;
  const allShared = <T>(fn: () => Promise<T>) => locks.request(L('all'), { mode: 'shared' }, fn);
  const allExcl = <T>(fn: () => Promise<T>) => locks.request(L('all'), { mode: 'exclusive' }, fn);
  const keyLock = <T>(k: string, fn: () => Promise<T>) => locks.request(L(k), { mode: 'exclusive' }, fn);
  const indexLock = <T>(fn: () => Promise<T>) => locks.request(L('index'), { mode: 'exclusive' }, fn);
  const withKey = <T>(slot: Slot, fn: () => Promise<T>) => allShared(() => keyLock(slot.lock, fn));

  // ---- network (1.6). current = last successful read; never a decision on a failed read (0.5).
  let current: NetworkIdentity | undefined;
  const readNet = async (): Promise<NetworkIdentity | undefined> => {
    try {
      if (typeof chain.identity !== 'function') return { networkId: opts.networkId, genesis: normGenesis(await chain.genesis()) };
      const id = await chain.identity(); const o = id.origin?.hash;   // block 1: the chain instance (I14), where it is given
      return { networkId: opts.networkId, genesis: normGenesis(id.network), ...(typeof o === 'string' && o ? { origin: normGenesis(o) } : {}) };
    } catch { return undefined; }
  };
  /**
   * What the header learns from the network read now, or null. A store with no network (made offline) takes the one
   * seen first, unless its networkId says otherwise; one without the chain instance (made before block 1) takes that.
   * Never replaces anything recorded.
   */
  const learn = (h: VaultHeader, c: NetworkIdentity): VaultHeader | null => {
    if (!h.network) return h.networkId === c.networkId ? { ...h, network: c, networkSince: 'adopted' } : null;
    return c.origin && !h.network.origin && sameNet(h.network, c) ? { ...h, network: { ...h.network, origin: c.origin } } : null;
  };
  /** V-I21: a store takes a network with the first thing kept in it, or the first request made with it, not by being opened. */
  const settled = (h: VaultHeader) => h.networkId !== undefined;
  /** The two networks when the store belongs to another one than now, else null. Another networkId needs no chain read. */
  const otherNet = (h: VaultHeader, cur: NetworkIdentity | undefined): { stored: KnownNetwork; now: KnownNetwork } | null => {
    const stored: KnownNetwork | undefined = h.network ?? (settled(h) ? { networkId: h.networkId! } : undefined);
    if (!stored) return null;
    if (stored.networkId !== opts.networkId || (cur && h.network && !sameNet(h.network, cur))) return { stored, now: cur ?? { networkId: opts.networkId } };
    return null;
  };
  current = await readNet();
  // I255: asked, and not waited for: Firefox asks the person, and says nothing until they answer. A refusal shows only in environment()
  void (async () => { await (globalThis as any).navigator?.storage?.persist?.(); })().catch(() => {});

  // ---- rows of the vault's own in the second place (I207). No point of a history: a number says which of two is the later one.
  const asideKey = (row: string) => `${scope}|${row}`;
  /** Here a member that is undefined is as good as none. */
  const bare = (v: any): any => (Array.isArray(v) ? v.map(bare) : v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, bare(x)])) : v);
  /** Never throws (I80). */
  /** I208: what has no copy although it is stored, and how to write it once more. */
  const lacking = new Map<string, () => Promise<unknown>>(); let refused: unknown;
  const lacks = (key: string, e: unknown, what: string, again: () => Promise<unknown>, at?: string) => {
    const known = lacking.has(key); lacking.set(key, again); refused = e;
    if (!known) emit({ kind: 'warning', code: 'copy-failed', ...(at ? { key: at } : {}), detail: `the second copy of ${what} could not be written (${String((e as Error)?.name ?? e).slice(0, 60)}); ${at ? 'the value' : 'the row'} itself is stored as usual` });
  };
  const copyAside = async (row: string, n: number, value: unknown): Promise<void> => {
    if (uncarried(bare(value))) return; // the copy stays behind the row, and is not used
    try { await opts.copies!.put(asideKey(row), { meta: { v: 2, root: 'row', lineage: 'row', generation: n, ancestry: [], stateHash: 'row', updatedAt: new Date().toISOString() }, ...(header?.network ? { network: header.network } : {}), value: { is: value } }); lacking.delete(row); }
    catch (e) { lacks(row, e, row, () => copyAgain(row)); }
  };
  /**
   * I333: what the second place has under this name. null: nothing, or something that was read and is no copy any more (NO_COPY). Every other error is no answer, whatever it is
   * called: asked again for a moment, then thrown. Nobody can say then whether the store has gone back behind its copy, so nothing is given out and nothing is written on top of it.
   */
  const askCopy = async (key: string): Promise<StateCopy | null> => {
    const none = (e: unknown) => NO_COPY.has(String((e as Error | null)?.name)); return again(() => opts.copies!.get(key), none).catch((e) => { if (none(e)) return null; throw e; });
  };
  /** I242: a row of the vault's own that is damaged, as its copy has it; none: the error. */
  const ofCopy = async <T>(row: string, e: unknown, net: NetworkIdentity | null | undefined = whose()): Promise<T> => {
    const c = isDamaged(e) && opts.copies ? await askCopy(asideKey(row)) : null, is = (c?.value as { is?: T } | undefined)?.is;
    if (is === undefined || is === null || (c!.network && net && !sameNet(c!.network, net))) throw e;
    emit({ kind: 'warning', code: 'damaged', detail: `the row ${row} could not be opened although the key is right (damaged); it was put back from its copy` }); return is;
  };

  // ---- open: canary (L3 salt race, both sub-stores) and header, under one exclusive lock.
  header = await allExcl(async () => {
    const canary = await findForm();           // even a read makes Level write the salt metadata
    if (canary === null) await writeRow(ROW.canary, { v: 2 });
    if (signingMode === 'include') await anew(() => whole(lvl.getSigningKey(META))); // the signing-key sub-store's salt (read is enough)
    let h = await readHeader();
    if (!h) {
      h = { v: 2, vaultId: globalThis.crypto.randomUUID(), scope, form: 'cg2' }; // no network yet: opened is not used (V-I21)
      await writeHeader(h);
    } else {
      if (h.scope !== scope) throw new VaultConfigError('this store was made for another account (scope differs)');
      const l = current && settled(h) && learn(h, current); if (l || torn) { h = l || h; await writeHeader(h); torn = false; }
    }
    return h;
  });
  const vaultId = header.vaultId;
  const stateOf = (h: VaultHeader, cur: NetworkIdentity | undefined): NetworkState => otherNet(h, cur) ? 'foreign-network' : !cur || (!h.network && settled(h)) ? 'unchecked' : 'same';
  const netState = () => stateOf(header, current);
  const sayNet = (n?: KnownNetwork) => `${n?.networkId}/${n?.genesis?.slice(0, 12) ?? '?'}…${n?.origin ? ` (block 1 ${n.origin.slice(0, 12)}…)` : ''}`;
  const warnForeign = (h: VaultHeader) => emit({ kind: 'warning', code: 'foreign-network', detail: `store recorded network ${sayNet(otherNet(h, current)?.stored)}, current ${sayNet(otherNet(h, current)?.now)}; reads only, nothing deleted` });
  if (netState() === 'foreign-network') warnForeign(header);

  const recordNetwork = (c: NetworkIdentity) => allExcl(async () => {
    const h = (await readHeader())!;
    const l = learn(h, c); if (l) await writeHeader(l); header = l ?? h;
  });
  /** Reads the network again (open, create, checkNetwork, network()); an unreadable one keeps the last read. */
  const refreshNet = async (): Promise<NetworkIdentity | undefined> => {
    const c = await readNet();
    if (c) { current = c; if (settled(header) && learn(header, c)) await recordNetwork(c); }
    return c;
  };
  /** Before a write (outside locks): an unchecked vault reads the network again (1.6.1). */
  const beforeWrite = async () => {
    if (!current) await refreshNet();
  };
  /** The network of a store that has none, taken now. In the locks of whoever writes: under the index lock, the last of all. */
  const takeNetwork = async () => {
    if (settled(header)) return;
    await indexLock(async () => {
      const h = (await readHeader()) ?? header; if (settled(h)) { header = h; return; }
      header = { ...h, networkId: opts.networkId, ...(current ? { network: current, networkSince: 'created' } : {}) }; await writeHeader(header);
    });
  };
  /** Whose store this is; before it took a network, the one it would take. */
  const whose = () => header.network ?? (settled(header) ? undefined : current);
  /** Inside the lock of a write or an open(): the header as stored now (another tab may have rebased), against the current network. */
  const assertNetwork = async (uses = true) => {
    const h = await readHeader();
    if (h) header = h;
    if (uses) await takeNetwork();
    const other = otherNet(header, current);
    if (other) { warnForeign(header); throw new VaultNetworkError(other.stored, other.now); }
  };

  // ---- index (V-I5: index ⊇ keys with meta; it only grows, so a positive cache is safe across tabs).
  const known = new Set<string>();
  const readIndex = async (): Promise<IndexRow> => {
    try { return (await readRow<IndexRow>(ROW.index)) ?? { v: 2, keys: [], signing: [] }; }
    catch (e) { const is = await ofCopy<IndexRow>(ROW.index, e); await writeRow(ROW.index, is); return is; }
  };
  /** I207: the names go to the second place as well: a value the store lost with its name is found by nobody who asks for all of them. */
  const writeIndex = async (idx: IndexRow) => { if (opts.copies) await copyAside(ROW.index, 1, idx); await writeRow(ROW.index, idx); };
  const ensureIndexed = (e: IndexEntry) => known.has(e.key) ? Promise.resolve() : indexLock(async () => {
    const idx = await readIndex();
    if (!idx.keys.some((x) => x.key === e.key)) await writeIndex({ ...idx, keys: [...idx.keys, e] });
    known.add(e.key);
  });
  const ensureSigningIndexed = (addr: string) => known.has('s~' + addr) ? Promise.resolve() : indexLock(async () => {
    const idx = await readIndex();
    if (!idx.signing.includes(addr)) await writeIndex({ ...idx, signing: [...idx.signing, addr] });
    known.add('s~' + addr);
  });
  /** Names that only the copy has are taken in: settle() says of each whether its value comes back (I81). */
  const mendIndex = () => allShared(() => indexLock(async () => {
    const was = ((await askCopy(asideKey(ROW.index)))?.value as { is?: IndexRow } | undefined)?.is; // (no answer: the vault does not open, or whoever asks for all names would not hear of the ones only the copy has)
    const idx = await readIndex(), all: IndexRow = { ...idx, keys: [...idx.keys, ...(was?.keys ?? []).filter((x) => !idx.keys.some((y) => y.key === x.key))], signing: [...new Set([...idx.signing, ...(was?.signing ?? [])])] };
    const n = (x?: IndexRow) => (x ? x.keys.length + x.signing.length : 0);
    if (n(all) > n(idx)) await writeRow(ROW.index, all); if (n(all) > n(was)) await copyAside(ROW.index, 1, all);
    const h = (await askCopy(asideKey(ROW.header)))?.value as { is?: VaultHeader } | undefined; if (h?.is === undefined || H(h.is) !== H(header)) await copyAside(ROW.header, 1, header); // I304 (a store of before)
  }));

  // ---- slots: a state key (contract, id) or a signing key (contract).
  const addrOf = (a: string) => {
    const v = lvl.forContract(addressOf(a));              // (I730) Level's own check (InvalidArgumentError)
    if (v.contractAddress === META) throw new InvalidArgumentError('call-guard vault: the META address (32 zero bytes) is reserved for vault meta');
    return v.contractAddress;
  };
  const stateSlot = (addr: string, id: string): Slot => {
    const key = keyOf(addr, id, scope); const view = lvl.forContract(addr);
    return { key, metaRow: ROW.m(key), lock: key, at: { contractAddress: addr, privateStateId: id }, read: () => whole(view.get(id)), write: (v) => view.set(id, v), del: () => view.remove(id), index: () => ensureIndexed({ key, contractAddress: addr, privateStateId: id }) };
  };
  const signingSlot = (addr: string): Slot => ({
    key: 's~' + addr, metaRow: ROW.s(addr), lock: 's~' + addr,
    read: () => whole(lvl.getSigningKey(addr)), write: (v) => lvl.setSigningKey(addr, v as any), del: () => lvl.removeSigningKey(addr), index: () => ensureSigningIndexed(addr),
  });

  // ---- meta arithmetic (1.2.1–1.2.3)
  const newLineage = () => `${vaultId}.${globalThis.crypto.randomUUID()}`;
  const now = () => new Date().toISOString();       // display only, never compared (0.8, V-I18)
  const withHash = (m: KeyMeta, h: string): KeyMeta => { const o: KeyMeta = { ...m, stateHash: h, updatedAt: now() }; if (h === ABSENT) o.tombstone = true; else delete o.tombstone; delete o.next; delete o.opaqueHash; delete o.undone; return o; }; // undone: only importRecord('copy') sets it
  const fresh = (h: string): KeyMeta => { const l = newLineage(); return withHash({ v: 2, root: l, lineage: l, generation: 1, ancestry: [], stateHash: h, updatedAt: '' }, h); };
  /** One generation on, by this request (I167); the last one goes among the past ones. */
  const after = (m: KeyMeta, by?: string): KeyMeta => {
    const { by: _b, past, ...o } = m, was = stepHere(m), all = [...(m.tombstone && !was ? [] : [`${m.generation} ${was ?? stepOf(m.stateHash, '')}`]), ...(past ?? [])].slice(0, ANCESTRY_MAX);
    return { ...o, generation: m.generation + 1, ...(by ? { by } : {}), ...(all.length ? { past: all } : {}) };
  };
  const split = (m: KeyMeta, by?: string): KeyMeta => ({ ...after(m, by), ancestry: [{ lineage: m.lineage, generation: m.generation, ...(by ? { to: by } : {}) }, ...m.ancestry].slice(0, ANCESTRY_MAX), lineage: newLineage() });
  const ownLineage = (m: KeyMeta) => m.lineage.startsWith(vaultId + '.');
  /** The next meta after a vault write (or an import / detected outside write): +1, in our own lineage (V-I3). */
  const bump = (m: KeyMeta, h: string, outside = false, by?: string): KeyMeta => {
    const o = withHash(ownLineage(m) ? after(m, by) : split(m, by), h);
    if (outside) o.outsideWrites = (m.outsideWrites ?? 0) + 1;
    return o;
  };
  /** by: the request; a write of the app gets a random one, so that two copies of one store are told apart by it (V-I23). */
  const nextOf = (m: KeyMeta | null, h: string, by: string = appStep(h)) => (m ? bump(m, h, false, by) : fresh(h));

  /**
   * 1.2.2 + 1.2.5 for one slot. Caller holds the slot's key lock (or all-exclusive). Returns the settled meta (null =
   * no meta and no state) and the state. Writes only meta rows (allowed in foreign-network too).
   * how = 'import': a change found right after an official import is counted without a warning (1.3 table ③).
   */
  const settleStored = async (slot: Slot, how: 'access' | 'import'): Promise<{ meta: KeyMeta | null; state: unknown; changed?: true }> => {
    let m = await ofOurs(() => readRow<AnyMeta>(slot.metaRow)); // I283: every look at a value, and what is written with it, begins here
    const s = await slot.read();
    const h = H(s);
    let outside = false;
    if (m && m.next) {
      const base = isProv(m) ? ABSENT : m.stateHash;
      if (h === m.next.meta.stateHash) { const fin = m.next.meta; await writeRow(slot.metaRow, fin, true); return { meta: fin, state: s }; }
      if (h === base) {
        if (isProv(m)) { await delRow(slot.metaRow); return { meta: null, state: s }; }
        const b = strip(m); await writeRow(slot.metaRow, b, true); return { meta: b, state: s };
      }
      outside = how === 'access'; m = isProv(m) ? null : strip(m);
      if (!m) await delRow(slot.metaRow);
    } else if (m && isProv(m)) { await delRow(slot.metaRow); m = null; }   // defensive: a provisional row always has next
    const odd = m && h === OPAQUE && m.stateHash === OPAQUE ? oddHash(s) : undefined; // V-I24
    if (odd !== undefined && (m as KeyMeta).opaqueHash === undefined) { m = { ...(m as KeyMeta), opaqueHash: odd }; await writeRow(slot.metaRow, m); }
    if (m && (h !== m.stateHash || (odd !== undefined && odd !== m.opaqueHash))) {
      const out = how === 'access';
      // I304: gone alone, with its row still naming it, and the copy is of that very point: lost. Once per page, as I81: what is taken away while the page is open is taken away
      if (out && h === ABSENT && opts.copies && !looked.has(slot.key)) {
        const c = await askCopy(copyKey(slot)); // (it does not answer now: nobody can say that the value is gone)
        if (c && c.meta.lineage === m.lineage && c.meta.generation === m.generation && c.meta.stateHash === m.stateHash && H(c.value) === m.stateHash) {
          await wrote(slot.metaRow); await slot.write(c.value); emit({ kind: 'warning', code: 'rolled-back', key: slot.key, generation: m.generation, detail: 'the store had lost this value and still had its row; it was put back from its copy' }); return { meta: m, state: c.value };
        }
      }
      const b = bump(m, h, out); if (h === OPAQUE) b.opaqueHash = oddHash(s); await writeRow(slot.metaRow, b);
      if (out) emit({ kind: 'warning', code: 'outside-write', key: slot.key, generation: b.generation, detail: 'the stored value was changed outside the vault; counted as one generation, nothing deleted' });
      return { meta: b, state: s, changed: true };
    }
    if (!m && s !== null) {                                // 1.2.2: state without meta is adopted (first access)
      await takeNetwork(); await slot.index();
      const a = fresh(h); if (outside) a.outsideWrites = 1;
      await writeRow(slot.metaRow, a);
      if (outside) emit({ kind: 'warning', code: 'outside-write', key: slot.key, generation: a.generation, detail: 'a first write was interrupted and the value changed outside the vault; adopted as found' });
      return { meta: a, state: s, changed: true };
    }
    return { meta: m, state: s };
  };

  // ---- copies (I80-I82). One name per key and account: a signing key's slot does not carry the account.
  const copies = opts.copies;
  const copyKey = (slot: Slot) => `${scope}|${slot.key}`;
  const copyOf = (meta: KeyMeta, value: unknown): StateCopy => ({ meta: strip(meta), ...(header.network ? { network: header.network } : {}), ...(meta.stateHash === ABSENT || meta.stateHash === OPAQUE ? {} : { value }) });
  /** Never throws: without a copy a write is as safe as it was before there were copies, and an older one is never put over a newer state. */
  const putCopy = async (slot: Slot, meta: KeyMeta, value: unknown, kept?: StateCopy | null): Promise<void> => {
    try { await copies!.put(copyKey(slot), copyOf(meta, value), kept); lacking.delete(slot.metaRow); }
    catch (e) { lacks(slot.metaRow, e, 'this value', () => withKey(slot, async () => { const r = await settleStored(slot, 'access'); if (r.meta) await putCopy(slot, r.meta, r.state); else lacking.delete(slot.metaRow); }), slot.key); }
  };
  /** Is what the store holds an earlier point of the copy's own history (position() 'newer', I81)? Equal hashes say nothing here: A -> B -> A. */
  const behind = (d: KeyMeta, c: KeyMeta): boolean => d.root === c.root && (d.lineage === c.lineage ? d.generation < c.generation
    : c.ancestry.some((p) => p.lineage === d.lineage && d.generation <= p.generation) && !d.ancestry.some((p) => p.lineage === c.lineage && p.generation >= c.generation));
  const looked = new Set<string>();
  /** I333: a write that was not taken, and its copy could not go back at that moment: it goes with the next look, or this page would work with the value that is stored and the next one with the one that was refused. */
  const unwound = new Map<string, (is: { meta: KeyMeta | null; state: unknown }) => Promise<void>>();
  /** Copies of a store that has nothing under their name, while the network is not known: not judged yet, so a first write here keeps them (I82). */
  const unjudged = new Map<string, StateCopy>();
  /**
   * settleStored(), and once per key in this page (a power cut comes between two pages): I81, a store that went back behind its
   * copy, or lost the key without a trace, gets the copy's value and point again. Anything else in the store is newer than the
   * copy (an import, a write outside the vault) and is copied as it is.
   */
  const settle = async (slot: Slot, how: 'access' | 'import' = 'access', /** I650: what stood here before the import. */ before?: { meta: KeyMeta | null; state: unknown }): Promise<{ meta: KeyMeta | null; state: unknown }> => {
    let was: Awaited<ReturnType<typeof settleStored>>; try { was = await settleStored(slot, how); } catch (e) { if (!isDamaged(e)) throw e; return mended(slot, e); }
    if (!copies) return was;
    const undo = unwound.get(slot.key); if (undo) { await undo(was); unwound.delete(slot.key); }
    if (looked.has(slot.key)) {
      if (was.changed && was.meta) {
        let kept: StateCopy | undefined = before?.meta && before.meta.stateHash !== ABSENT && before.meta.stateHash !== OPAQUE ? copyOf(before.meta, before.state) : undefined;
        if (!kept && !lacking.has(slot.metaRow) /* (its copy is older than what was replaced) */) { const c = await askCopy(copyKey(slot)); if (c && c.meta.stateHash !== ABSENT && c.meta.stateHash !== OPAQUE && H(c.value) === c.meta.stateHash && !(c.meta.lineage === was.meta.lineage && c.meta.generation === was.meta.generation)) kept = c; } // (I670: the page that imported ended before it kept what it replaced: the copy still has it, as at the first look below)
        await putCopy(slot, was.meta, was.state, kept);
      }
      return was;
    }
    const c = await askCopy(copyKey(slot));
    if (!c) { looked.add(slot.key); if (was.meta) await putCopy(slot, was.meta, was.state); return was; }
    const same = was.meta && was.meta.lineage === c.meta.lineage && was.meta.generation === c.meta.generation && was.meta.stateHash === c.meta.stateHash;
    if (same) { looked.add(slot.key); return was; }
    const usable = c.meta.stateHash === ABSENT || (c.meta.stateHash !== OPAQUE && H(c.value) === c.meta.stateHash);
    const back = was.meta ? behind(was.meta, c.meta) : c.meta.stateHash !== ABSENT;
    if (back) {
      // the copy must be of the network this store belongs to. A store that lost everything takes the network it is opened on,
      // and learns it only from the chain: until then this is asked again at each access
      const net = whose(); if (!net && (c.network || !was.meta)) { if (usable && c.meta.stateHash !== ABSENT) unjudged.set(slot.key, c); return was; }
      if (!usable || (net && c.network && !sameNet(c.network, net)) || (!was.meta && !c.network)) { looked.add(slot.key); return was; }
      const value = c.meta.stateHash === ABSENT ? null : c.value; await takeNetwork();
      const meta = await writeStored(slot, was.meta, c.meta, 'copy', value);
      looked.add(slot.key);
      emit({ kind: 'warning', code: 'rolled-back', key: slot.key, generation: meta.generation, detail: 'the store had lost its last write (power cut or a store cleared by itself); the value was put back from its copy' });
      return { meta, state: value };
    }
    looked.add(slot.key);
    if (was.meta) await putCopy(slot, was.meta, was.state, usable && c.meta.stateHash !== ABSENT ? c : undefined);
    return was;
  };

  /** The row of a slot as far as it can be read: its point now, and the one that was being written. */
  const pointsOf = async (slot: Slot): Promise<KeyMeta[] | undefined> => { try { const m = await readRow<AnyMeta>(slot.metaRow); return m === null ? [] : [...(isProv(m) ? [] : [strip(m)]), ...(m.next ? [m.next.meta] : [])]; } catch (e) { if (isDamaged(e)) return undefined; throw e; } };
  /**
   * I242: the value, or its row, cannot be opened although the key is right: it is damaged. The copy takes its place when it is the value of that very point, or of a
   * later one (it is written first, I80); with a damaged row, when there is no readable value that says otherwise. Else the error: nothing is guessed.
   */
  const mended = async (slot: Slot, e: unknown): Promise<{ meta: KeyMeta | null; state: unknown }> => {
    const c = copies ? await askCopy(copyKey(slot)) : null, net = whose(); // (no answer: it can have the value, so nobody says that it is damaged for good)
    if (!c || c.meta.stateHash === OPAQUE || (c.meta.stateHash !== ABSENT && H(c.value) !== c.meta.stateHash) || (c.network && (!net || !sameNet(c.network, net)))) throw e;
    const points = await pointsOf(slot), h = points === undefined ? await slot.read().then(H, (x) => { if (isDamaged(x)) return undefined; throw x; }) : undefined;
    if (points === undefined ? h !== undefined && h !== c.meta.stateHash : points.length > 0 && !points.some((m) => (m.lineage === c.meta.lineage && m.generation === c.meta.generation && m.stateHash === c.meta.stateHash) || behind(m, c.meta))) throw e;
    const value = c.meta.stateHash === ABSENT ? null : c.value, meta = await writeStored(slot, null, strip(c.meta), 'copy', value); looked.add(slot.key);
    emit({ kind: 'warning', code: 'damaged', key: slot.key, generation: meta.generation, detail: 'what was stored could not be opened although the key is right (damaged); the same value was put back from its copy' });
    return { meta, state: value };
  };
  /** I242: a value that cannot be opened and has no copy makes room for a backup of it: as on a device that never had it. False: it can be read, nothing is done. */
  const dropDamaged = async (slot: Slot): Promise<boolean> => {
    await beforeWrite();
    return withKey(slot, async () => {
      await assertNetwork(); try { await settle(slot); return false; } catch (e) { if (!isDamaged(e)) throw e; }
      await wrote(slot.metaRow); await slot.del(); await delRow(slot.metaRow); looked.add(slot.key); if (copies) await putCopy(slot, fresh(ABSENT), null, null);
      emit({ kind: 'warning', code: 'damaged', key: slot.key, detail: 'a value that could not be opened (damaged) was removed, because a backup of it is being brought in' }); return true;
    });
  };

  /**
   * 1.2.4 steps ②–⑤ for one slot whose meta is already settled, its copy first (I80). Caller holds the key lock (or
   * all-exclusive). keep (I84): the value this write replaces.
   */
  const writeSettled = async (slot: Slot, base: KeyMeta | null, next: KeyMeta, via: Via, value: unknown, keep?: { state: unknown }): Promise<KeyMeta> => {
    if (!copies) return writeStored(slot, base, next, via, value);
    // (gone: a removal by whom does not keep what it removes: what was kept goes too, once it is taken, and a refused one leaves it: I501)
    // (had undefined though it was asked for: what was kept until now cannot be read at the moment. It stays there until this write is taken, or a refused one would have lost it)
    const waits = unjudged.get(slot.key), gone = next.stateHash === ABSENT && !keep, asks = gone || keep !== undefined, had = asks ? await copies.kept(copyKey(slot)).catch(() => undefined) : undefined, blind = asks && had === undefined,
      now = waits ?? (gone ? null : keep && base && base.stateHash !== ABSENT && base.stateHash !== OPAQUE && base.stateHash !== next.stateHash ? copyOf(base, keep.state) : undefined);
    await putCopy(slot, next, value, blind ? undefined : now);
    try { const m = await writeStored(slot, base, next, via, value); unjudged.delete(slot.key); if (blind && now !== undefined) await putCopy(slot, m, value, now); return m; }
    catch (e) { // not accepted: the copy goes back too, else the next page would bring in a value that was never stored
      try { const s = await slot.read(); await putCopy(slot, base ?? { ...next, stateHash: ABSENT, tombstone: true }, s, had); } catch { unwound.set(slot.key, (is) => putCopy(slot, is.meta ?? base ?? { ...next, stateHash: ABSENT, tombstone: true }, is.state, had)); /* the store does not answer: before the next answer about this value (I333) */ }
      throw e;
    }
  };
  const writeStored = async (slot: Slot, base: KeyMeta | null, next: KeyMeta, via: Via, value: unknown): Promise<KeyMeta> => {
    await slot.index();                                                                      // ②
    const mark: AnyMeta = base ? { ...base, next: { meta: next, via } } : { v: 2, provisional: true, next: { meta: next, via } };
    await writeRow(slot.metaRow, mark);                                                      // ③
    try { if (next.stateHash === ABSENT) await slot.del(); else await slot.write(value); }   // ④
    catch (e) {                                       // Level refused (e.g. a value superjson cannot carry): undo the mark
      try { if (base) await writeRow(slot.metaRow, base); else await delRow(slot.metaRow); } catch { /* next access settles it */ }
      throw e;
    }
    if (next.stateHash === OPAQUE) next = { ...next, opaqueHash: oddHash(await slot.read()) };
    await writeRow(slot.metaRow, next, true);                                                // ⑤
    return next;
  };
  /** V-I20: a value that no journal, backup or copy can hold is not taken. Where the call that led to it may have landed (landed), it is: the ledger would be ahead of this device otherwise. */
  const carried = (slot: Slot, value: unknown, landed: boolean) => {
    const bad = uncarried(value); if (!bad) return;
    if (!landed) throw bad;
    emit({ kind: 'warning', code: 'not-carried', key: slot.key, detail: `stored, but it holds ${bad.kind} at ${bad.path}: no backup, archive or second copy can have it, and the next guarded call is refused` });
  };
  const writeSlot = async (slot: Slot, value: unknown, via: Via) => {
    await beforeWrite();
    value = asGiven(value); carried(slot, value, true); // (set() of the official provider: midnight-js calls it after the call is on chain)
    return withKey(slot, async () => {
      await assertNetwork(); let meta: KeyMeta | null;
      try { ({ meta } = await settle(slot)); } catch (e) { if (!isDamaged(e)) throw e; meta = (await pointsOf(slot))?.[0] ?? null; emit({ kind: 'warning', code: 'damaged', key: slot.key, detail: 'the stored value could not be opened (damaged); the new one is written over it' }); } // I242
      const h = H(value), id = meta && opts.because ? await opts.because(slot.key, h).catch(() => null) : null; // null: it can be of a request, and nobody can say of which (I446)
      return writeSettled(slot, meta, nextOf(meta, h, id === undefined ? undefined : stepOf(h, id ?? globalThis.crypto.randomUUID())), via, value);
    });
  };

  type Since = Awaited<ReturnType<typeof sinceNow>>;
  /** settle(), and what it read is remembered (I371). The caller asked sinceNow() before the lock of the slot. */
  const seen_ = async (slot: Slot, w: Since) => { const r = await settle(slot); if (r.meta && !r.meta.next && r.state !== undefined) recent.set(slot.metaRow, { at: performance.now(), id: w.id, n: w.n, meta: r.meta, state: r.state }); return r; };
  /** Tombstone every slot (all-exclusive held): next marks, one Level clear, then the metas (V-I1 at every cut). */
  const tombstoneAll = async (slots: Slot[], clear: () => Promise<void>) => {
    const marks: [Slot, KeyMeta][] = [];
    for (const slot of slots) {
      const { meta } = await settle(slot);
      if (!meta) continue;
      const nx = bump(meta, ABSENT);
      await writeRow(slot.metaRow, { ...meta, next: { meta: nx, via: 'remove' } });
      marks.push([slot, nx]);
    }
    try { await clear(); } catch (e) { for (const [slot] of marks) await settle(slot).catch(() => {}); throw e; }
    for (const [slot, nx] of marks) { await writeRow(slot.metaRow, nx, true); if (copies) await putCopy(slot, nx, null, null); }
  };
  /**
   * I750: the names an official import would write, asked of the official import itself, over a store in memory: it alone knows how its file is read. A file that does not open is refused
   * here, with the same error and before anything is written.
   */
  const importedInto = <O extends { password?: string }>(o: O | undefined, go: (p: Stage, o: O) => Promise<unknown>): Promise<string[]> => inForms(o, (x) => withStage(scope, password, async (p, names) => { await go(p, { ...x, conflictStrategy: 'overwrite' } as unknown as O); return names(); }));
  /** I750: a value gets into the store after its name is in the index, never the other way round: the page can end between the two, and in a browser nobody reads the store's own names. The note of I371 comes before it as well. */
  const beforeImport = async (slots: Slot[]) => { for (const slot of slots) { await slot.index(); await wrote(slot.metaRow); } };
  const contractSlots = (idx: IndexRow, addr: string) => idx.keys.filter((e) => e.contractAddress === addr).map((e) => stateSlot(e.contractAddress, e.privateStateId));
  const lineOf = (key: string, m: KeyMeta) => `${key}:${m.lineage}:${m.generation}:${m.stateHash}`;

  // ---- per-contract view (1.3 table). over: asked for every state an import may write over (I204).
  const view = (contractAddress: string, over?: (slot: Slot, r: { meta: KeyMeta | null; state: unknown }) => void): ContractPrivateStates<string, unknown> => {
    const addr = addrOf(contractAddress);
    const lv = lvl.forContract(addr);
    return {
      contractAddress: addr as any,
      get: async (id) => { const slot = stateSlot(addr, id); return withKey(slot, async () => { const { state } = await settle(slot); return state === undefined ? null : state; }); },
      set: async (id, given) => { const state = asPressed(given); /* I342 */ await writeSlot(stateSlot(addr, id), state, state === null || state === undefined ? 'remove' : 'write'); },
      remove: async (id) => { await writeSlot(stateSlot(addr, id), null, 'remove'); },
      clear: async () => { await beforeWrite(); await allExcl(async () => { await assertNetwork(); await tombstoneAll(contractSlots(await readIndex(), addr), () => lv.clear()); }); },
      exportPrivateStates: async (o?: ExportPrivateStatesOptions): Promise<PrivateStateExport> => allShared(async () => {
        for (const slot of contractSlots(await readIndex(), addr)) await keyLock(slot.lock, () => settle(slot));
        return inForm(o, (x) => lv.exportPrivateStates(x));
      }),
      importPrivateStates: async (d: PrivateStateExport, o?: ImportPrivateStatesOptions): Promise<ImportPrivateStatesResult> => {
        await beforeWrite();
        return allExcl(async () => {
          await assertNetwork();
          const has = contractSlots(await readIndex(), addr), its = (await importedInto(o, (p, x) => p.forContract(addr).importPrivateStates(d, x))).map((k) => stateSlot(addr, k.slice(addr.length + 1)));
          const slots = [...has, ...its.filter((x) => !has.some((y) => y.key === x.key))], was = new Map<Slot, { meta: KeyMeta | null; state: unknown }>();
          for (const slot of slots) { const r = await settle(slot); was.set(slot, r); if (o?.conflictStrategy === 'overwrite') over?.(slot, r); } // ①
          await beforeImport(slots); // (before the values, for this page can end between them and ③)
          try { return await inForms(o, (x) => lv.importPrivateStates(d, x)); }   // ② official, as is
          finally { for (const slot of slots) await settle(slot, 'import', was.get(slot)); }    // ③ +1 where the hash moved, and what stood there is kept (I650); new ids get their first point
        });
      },
    };
  };

  // ---- signing keys (1.4)
  const delegate = opts.signingKeyDelegate;
  const offMember = <K extends keyof SigningKeyMembers>(k: K): SigningKeyMembers[K] => {
    if (delegate) return (delegate[k] as any).bind(delegate);
    const none: Record<string, (...a: any[]) => Promise<any>> = {
      getSigningKey: async () => null, removeSigningKey: async () => {}, clearSigningKeys: async () => {},
      setSigningKey: async () => { throw new VaultSigningKeysOffError('setSigningKey'); },
      exportSigningKeys: async () => { throw new VaultSigningKeysOffError('exportSigningKeys'); },
      importSigningKeys: async () => { throw new VaultSigningKeysOffError('importSigningKeys'); },
    };
    return none[k] as any;
  };
  const signingSlots = (idx: IndexRow) => idx.signing.map(signingSlot);
  const signing: SigningKeyMembers = signingMode === 'off' ? {
    setSigningKey: offMember('setSigningKey'), getSigningKey: offMember('getSigningKey'), removeSigningKey: offMember('removeSigningKey'),
    clearSigningKeys: offMember('clearSigningKeys'), exportSigningKeys: offMember('exportSigningKeys'), importSigningKeys: offMember('importSigningKeys'),
  } : {
    getSigningKey: async (a) => { const slot = signingSlot(addrOf(a)); return withKey(slot, async () => (await settle(slot)).state as any); },
    setSigningKey: async (a, k) => { await writeSlot(signingSlot(addrOf(a)), asPressed(k), 'write'); },
    removeSigningKey: async (a) => { await writeSlot(signingSlot(addrOf(a)), null, 'remove'); },
    clearSigningKeys: async () => { await beforeWrite(); await allExcl(async () => { await assertNetwork(); await tombstoneAll(signingSlots(await readIndex()), () => lvl.clearSigningKeys()); }); },
    exportSigningKeys: async (o?: ExportSigningKeysOptions): Promise<SigningKeyExport> => allShared(async () => {
      for (const slot of signingSlots(await readIndex())) await keyLock(slot.lock, () => settle(slot));
      return inForm(o, (x) => lvl.exportSigningKeys(x));
    }),
    importSigningKeys: async (d: SigningKeyExport, o?: ImportSigningKeysOptions): Promise<ImportSigningKeysResult> => {
      await beforeWrite();
      return allExcl(async () => {
        await assertNetwork();
        const slots = [...new Set([...(await readIndex()).signing, ...await importedInto(o, (p, x) => p.importSigningKeys(d, x))])].map(signingSlot), was = new Map<Slot, { meta: KeyMeta | null; state: unknown }>();
        for (const slot of slots) was.set(slot, await settle(slot));
        await beforeImport(slots);
        try { return await inForms(o, (x) => lvl.importSigningKeys(d, x)); } finally { for (const slot of slots) await settle(slot, 'import', was.get(slot)); } // (I650)
      });
    },
  };

  /** 1.3.2 for one slot (a state or a signing key): expect check under the key lock, then 1.2.4 ②–⑤. */
  const importInto = async (slot: Slot, state: unknown, point: Omit<KeyMeta, 'next' | 'updatedAt'>, expect: { generation: number; stateHash: string } | null, mode: 'copy' | 'rollback', what: string): Promise<void> => {
    if (mode !== 'copy' && mode !== 'rollback') throw new InvalidArgumentError(`call-guard vault: ${what} mode must be 'copy' or 'rollback'`);
    await beforeWrite();
    await withKey(slot, async () => {
      await assertNetwork();
      const { meta: d, state: s } = await settle(slot);
      const cur = d ? { generation: d.generation, stateHash: H(s) } : s === null ? null : { generation: 0, stateHash: H(s) };
      const ok = expect === null ? d === null && s === null : !!cur && cur.generation === expect.generation && cur.stateHash === expect.stateHash;
      if (!ok) throw new VaultRaceError(slot.key, expect, cur);                     // V-I10: nothing written
      const h = H(state);
      carried(slot, state, false);
      if (mode === 'copy') {
        if (h !== point.stateHash) throw new InvalidArgumentError(`call-guard vault: ${what} point.stateHash does not match the state`);
        const nx = withHash({ v: 2, root: point.root, lineage: point.lineage, generation: point.generation, ancestry: [...(point.ancestry ?? [])].slice(0, ANCESTRY_MAX), ...(point.by ? { by: point.by } : {}), ...(point.past ? { past: point.past.slice(0, ANCESTRY_MAX) } : {}), ...(point.shape ? { shape: point.shape } : {}), stateHash: h, updatedAt: '' }, h);
        // REPORT §2 사: portable's put-back of a key this device never held marks its tombstone, so the same backup is
        // judged fresh again (not older); a mark on a live state is the caller's mistake
        if (point.undone === true) { if (h !== ABSENT) throw new InvalidArgumentError(`call-guard vault: ${what} point.undone goes with a tombstone only`); nx.undone = true; }
        await writeSettled(slot, d, nx, 'copy', state);
      } else {
        if (!d) throw new InvalidArgumentError(`call-guard vault: ${what} 'rollback' needs a device record`);
        const ancestry: Point[] = [{ lineage: d.lineage, generation: d.generation }, { lineage: point.lineage, generation: point.generation }, ...(point.ancestry ?? [])].slice(0, ANCESTRY_MAX);
        // I447: from here on this device stands on the other one's way: that way comes first, and its numbers go on after both (else a point of this device could have the number of one of the other's)
        const past = [`${point.generation} ${stepHere(point) ?? stepOf(h, '')}`, ...(point.past ?? []), ...(after(d).past ?? [])].slice(0, ANCESTRY_MAX);
        const nx = shaped(withHash({ ...after(d, appStep(h, 'back')), past, generation: Math.max(d.generation, point.generation) + 1, ancestry, lineage: newLineage(), root: d.root }, h), point.shape ?? 0);
        delete nx.outsideWrites;
        await writeSettled(slot, d, nx, 'rollback', state);
      }
    });
    };

  const signingRecords: Pick<Vault, 'signingKeyMeta' | 'listSigningKeys' | 'importSigningKeyRecord'> = signingMode === 'off' ? {
    signingKeyMeta: async () => { throw new VaultSigningKeysOffError('signingKeyMeta'); },
    listSigningKeys: async () => { throw new VaultSigningKeysOffError('listSigningKeys'); },
    importSigningKeyRecord: async () => { throw new VaultSigningKeysOffError('importSigningKeyRecord'); },
  } : {
    signingKeyMeta: async (a) => { const slot = signingSlot(addrOf(a)); return withKey(slot, async () => { const { meta } = await settle(slot); return meta ? { ...meta, key: slot.key } : null; }); },
    listSigningKeys: () => allShared(async () => {
      const out: string[] = [], w = await sinceNow();
      for (const a of (await readIndex()).signing) { const slot = signingSlot(a); try { if (!w.still(slot.metaRow) && (await keyLock(slot.lock, () => seen_(slot, w))).meta === null) continue; } catch (x) { if (!isDamaged(x)) throw x; /* named all the same, signingKeyMeta() says why */ } out.push(a); }
      return out;
    }),
    importSigningKeyRecord: (a, key, point, expect, mode) => importInto(signingSlot(addrOf(a)), key, point, expect, mode, 'importSigningKeyRecord'),
  };

  // ---- archive (1.6.3): a kind 'archive' backup in the section 2 format, every archivable key.
  const readAnchor = async (): Promise<{ height: number; blockHash: string; chainTime: string }> => {
    try {
      if (opts.indexerUri) {
        const r = await fetch(opts.indexerUri, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { height timestamp hash } g: block(offset: { height: 0 }) { hash } }' }), signal: AbortSignal.timeout(10_000) });
        if (!r.ok) throw httpError(r.status);
        const j = await r.json(), no = graphqlError(j?.errors); if (no) throw no; const b = j?.data?.block; // (I241)
        if (!Number.isSafeInteger(b?.height) || typeof b?.hash !== 'string' || typeof b?.timestamp !== 'number' || Number.isNaN(new Date(b.timestamp < 1e12 ? b.timestamp * 1000 : b.timestamp).getTime())) throw new Error('no block');
        return { height: b.height, blockHash: normGenesis(b.hash), chainTime: new Date(b.timestamp < 1e12 ? b.timestamp * 1000 : b.timestamp).toISOString() };
      }
      if (typeof opts.chain?.anchor === 'function') return await opts.chain.anchor();
    } catch (e) { throw new VaultOfflineError('archive (anchor block)', e); }
    throw new VaultOfflineError('archive needs indexerUri (or a chain with anchor())');
  };
  const pointOf = (m: KeyMeta, privateStateId: string): KeyPoint => {
    const { next: _n, updatedAt: _u, outsideWrites: _o, undone: _x, ...p } = m; return { ...p, privateStateId };
  };

  const createIn = async (contractAddress: string, privateStateId: string, initial: unknown, shape = 0): Promise<{ state: unknown; meta: KeyMeta }> => {
    if (initial === null || initial === undefined) throw new InvalidArgumentError('call-guard vault: create() needs a state (null / undefined would be a removal)');
    const slot = stateSlot(addrOf(contractAddress), privateStateId); initial = asGiven(initial);
    carried(slot, initial, false);
    await refreshNet();
    return withKey(slot, async () => {
      await assertNetwork();
      const { meta, state } = await settle(slot);
      if (state !== null && state !== undefined) throw new VaultStateExistsError(slot.key, meta?.generation ?? 0);
      return { state: initial, meta: await writeSettled(slot, meta, shaped(nextOf(meta, H(initial)), shape), 'write', initial) };   // after a removal: the same lineage, +1
    });
  };
  const updateIn = (contractAddress: string, privateStateId: string, fn: (cur: unknown, meta: KeyMeta | null) => unknown, o?: UpdateOptions) => updateSlot(stateSlot(addrOf(contractAddress), privateStateId), fn, o);
  const updateSlot = async (slot: Slot, fn: (cur: unknown, meta: KeyMeta | null) => unknown, o?: UpdateOptions, landed = false): Promise<{ state: unknown; meta: KeyMeta }> => {
    await beforeWrite();
    return withKey(slot, async () => {
      await assertNetwork();
      const { meta, state } = await settle(slot);
      if (o?.mustExist && (state === null || state === undefined)) throw new VaultStateMissingError(slot.key, !!meta?.tombstone, meta?.generation ?? null);
      const made = await fn(state ?? null, meta), next = asGiven(made);          // fn throws -> nothing written
      if (made !== state) carried(slot, next, landed);
      if (o?.keep && meta && meta.stateHash !== OPAQUE && meta.stateHash === H(next) && (o.shape === undefined || o.shape === (meta.shape ?? 0))) return { state: next, meta }; // the same value: no change to keep the one before for
      return { state: next, meta: await writeSettled(slot, meta, shaped(nextOf(meta, H(next), o?.by), o?.shape), next === null || next === undefined ? 'remove' : 'write', next, o?.keep ? { state } : undefined) };
    });
  };
  // ---- records (I207): copied like a value (I80), counted by a number of their own beside the row. The row goes first: a page that dies between the two
  // finds the copy ahead and takes it, the same value; a page without copies writes the row alone, so at an equal number the row is the newer one.
  const countOf = async (name: string) => Number(await readRow<number>(ROW.n(name)).catch((e) => { if (isDamaged(e)) return 0; throw e; })) || 0; // (damaged: the copy is ahead then, or the row is copied anew)
  const sameRecord = (a: unknown, b: unknown) => encode({ a }) === encode({ a: b });
  const copyRecord = (name: string, n: number, value: unknown) => copyAside(ROW.r(name), n, value);
  /** Once per record and page (a power cut comes between two): the row as it is, or put back from a copy that is ahead of it. n: the number to count on from. */
  const settleRecord = async <T>(name: string, cur: T | null): Promise<{ cur: T | null; n: number }> => {
    const n = await countOf(name);
    if (looked.has(`r~${name}`)) return { cur, n };
    const c = await askCopy(asideKey(ROW.r(name))), done = () => { looked.add(`r~${name}`); };
    const at = c?.meta.generation ?? 0, is = (c?.value as { is?: T } | undefined)?.is ?? null;
    if (at < n || (at === n && (cur !== null || is === null))) { // (I304: a record is never taken away, so where its number stands without it, it was lost)
      done(); if (cur === null || (c && at === n && sameRecord(cur, is))) return { cur, n };
      await copyRecord(name, n + 1, cur); await writeRow(ROW.n(name), n + 1); return { cur, n: n + 1 }; // written without a copy: a step of its own
    }
    const net = whose(); if (c!.network && !net) return { cur, n: at };                              // whose it is, is not known yet: asked again (as I81)
    done();
    if (is === null || (c!.network && net && !sameNet(c!.network, net))) return { cur, n: at };
    if (sameRecord(cur, is)) { await writeRow(ROW.n(name), at); return { cur, n: at }; }
    await takeNetwork(); await writeRow(ROW.r(name), is); await writeRow(ROW.n(name), at);
    emit({ kind: 'warning', code: 'rolled-back', detail: `the store had lost its last write of the record "${name}" (power cut); it was put back from its copy` });
    return { cur: is, n: at };
  };

  /** I208, for a row: as it is stored now, under the lock it is written under. */
  const copyAgain = (row: string): Promise<unknown> => allShared(() => (row === ROW.index ? indexLock(async () => copyAside(row, 1, await readIndex())) : keyLock(row.slice('cg~'.length), async () => {
    const name = row.slice('cg~r~'.length), cur = await readRow(row), n = await countOf(name); if (cur === null) { lacking.delete(row); return; }
    await copyAside(row, n + 1, cur); if (!lacking.has(row)) await writeRow(ROW.n(name), n + 1);
  })));

  const vault: Vault = {
    get vaultId() { return vaultId; },
    get scope() { return scope; },
    forContract: view,
    clearAll: async () => {
      await beforeWrite();
      await allExcl(async () => {
        await assertNetwork();
        const idx = await readIndex();
        for (const addr of [...new Set(idx.keys.map((e) => e.contractAddress))]) await tombstoneAll(contractSlots(idx, addr), () => lvl.forContract(addr).clear());
      });
    },
    ...signing,
    // N1 (FINDINGS 2026-12-22 H1–H4): opening and creating are two calls. open() never makes a state, create() never
    // writes over one; the read and the decision happen under the same key lock as every vault write (1.2.6).
    open: async <PS>(contractAddress: string, privateStateId: string, o?: OpenOptions<PS>): Promise<PS> => {
      if (o?.check !== undefined && typeof o.check !== 'function') throw new InvalidArgumentError('call-guard vault: open() check must be a function');
      const slot = stateSlot(addrOf(contractAddress), privateStateId);
      await refreshNet();
      const { meta, state } = await withKey(slot, async () => { await assertNetwork(false); return settle(slot); });
      if (state === null || state === undefined) throw new VaultStateMissingError(slot.key, !!meta?.tombstone, meta?.generation ?? null);
      if (o?.check && (await o.check(state as PS)) !== true) throw new VaultStateMismatchError(slot.key, meta?.generation ?? 0);
      return state as PS;
    },
    create: async <PS>(contractAddress: string, privateStateId: string, initial: PS, o?: { shape?: number }): Promise<PS> => (await createIn(contractAddress, privateStateId, initial, o?.shape)).state as PS,
    update: async <PS>(contractAddress: string, privateStateId: string, fn: (cur: PS | null, shape: number) => PS | Promise<PS>, o?: UpdateOptions) =>
      (await updateIn(contractAddress, privateStateId, (cur, meta) => fn(cur as PS | null, meta?.shape ?? 0), o)).state as PS,
    keptState: async (contractAddress, privateStateId) => {
      const slot = stateSlot(addrOf(contractAddress), privateStateId);
      return copies ? withKey(slot, async () => { await settle(slot); return (await copies.kept(copyKey(slot)))?.value ?? null; }) : null;
    },
    keptSigningKey: async (contractAddress) => {
      const slot = signingSlot(addrOf(contractAddress));
      return copies && signingMode === 'include' ? withKey(slot, async () => { await settle(slot); return (await copies.kept(copyKey(slot)))?.value ?? null; }) : null;
    },
    putBack: async (contractAddress, privateStateId, gone) => {
      const slot = stateSlot(addrOf(contractAddress), privateStateId);
      if (!copies) return false;
      await refreshNet();
      return withKey(slot, async () => {
        await assertNetwork();
        const { meta, state } = await settle(slot);
        const k = await copies.kept(copyKey(slot));
        if (!k || k.value === undefined || H(k.value) !== k.meta.stateHash || (k.network && header.network && !sameNet(k.network, header.network))) return false;
        // only the change made last: a call that landed on top of it belongs to the value that is stored (its ledger says so)
        if (gone && meta?.stateHash !== ABSENT) return false;
        if (!meta || meta.generation !== k.meta.generation + 1 || !(meta.lineage === k.meta.lineage || meta.ancestry.some((p) => p.lineage === k.meta.lineage && p.generation === k.meta.generation))) return false;
        await writeSettled(slot, meta, shaped(nextOf(meta, k.meta.stateHash), k.meta.shape ?? 0), 'write', k.value, { state }); // forward: a new generation, nothing is unwritten
        return true;
      });
    },
    forApp: (given) => {
      // key -> the point this view last read or wrote there: its place in the history, and the hash (F15: a value that came back is another point)
      const read = new Map<string, string>(), own = given?.own ?? (() => false);
      const wrote = () => { try { given?.wrote?.(); } catch { /* it is stored all the same */ } }, after = async <T>(p: Promise<T>): Promise<T> => { try { return await p; } finally { wrote(); } }; // I897
      const mark = (v: unknown, m: KeyMeta | null) => `${H(v)} ${m?.lineage} ${m?.generation}`;
      const saw = <T>(key: string, v: T, m: KeyMeta | null): T => { read.set(key, mark(v, m)); return v; };
      /** I234: the shape this page works with. */
      const mine = ({ at }: Slot) => (at ? given?.shape?.(at.contractAddress, at.privateStateId) : undefined);
      const fits = (slot: Slot, meta: KeyMeta | null) => {
        const n = mine(slot), has = meta?.shape ?? 0; if (n === undefined || n === has || !meta || meta.stateHash === ABSENT) return;
        if (has > n) throw new VaultOutdatedError(`a newer version of the app has changed what is stored here (version ${has}, this page works with ${n})`);
        throw new InvalidArgumentError(`call-guard vault: what is stored here is of version ${has}, and this page works with version ${n}: join() again before you write`);
      };
      const over = (slot: Slot, { meta, state }: { meta: KeyMeta | null; state: unknown }) => { if (state !== null && state !== undefined && read.get(slot.key) !== mark(state, meta)) throw new VaultUnreadOverwriteError(slot.key); };
      const look = async (slot: Slot) => { const { meta, state } = await withKey(slot, () => settle(slot)); return saw(slot.key, state === undefined ? null : state, meta); };
      const change = async (slot: Slot, fn: (cur: any, meta: KeyMeta | null) => any, o?: UpdateOptions) => { const n = mine(slot), r = await updateSlot(slot, (cur, meta) => { fits(slot, meta); return fn(cur, meta); }, { ...o, keep: true, ...(n === undefined ? {} : { shape: n }) }, given?.landed?.() ?? false); wrote(); return saw(slot.key, r.state, r.meta); };
      /** A value put where one may be: only over the one this view knows, or the same one again. */
      const put = (slot: Slot, given: unknown, v = asGiven(given)) => change(slot, (state, meta) => { if (H(state) === OPAQUE || H(state) !== H(v)) over(slot, { meta, state }); return v; });
      const at = (a: string, id: string) => { if (own(id)) throw new InvalidArgumentError(`call-guard vault: "${id}" is not the app's: it belongs to what keeps its requests`); return stateSlot(addrOf(a), id); };
      const clear = async (a?: string) => { for (const e of (await vault.list()).entries) if ((a === undefined || e.contractAddress === a) && !own(e.privateStateId)) await change(stateSlot(e.contractAddress, e.privateStateId), () => null); };
      const app: Vault = Object.create(vault, {
        forContract: { value: (a: string) => {
          const addr = addrOf(a);
          const asGivenBy = view(addr, (slot, r) => { fits(slot, r.meta); over(slot, r); });
          return { ...asGivenBy,
            get: (id: string) => look(stateSlot(addr, id)),
            set: async (id: string, state: unknown) => { await put(at(addr, id), asPressed(state)); }, // I342
            remove: async (id: string) => { await change(at(addr, id), () => null); },
            clear: () => clear(addr), // one by one: each can be put back (I84)
            importPrivateStates: (d: PrivateStateExport, o?: ImportPrivateStatesOptions) => after(asGivenBy.importPrivateStates(d, o)),
          };
        } },
        clearAll: { value: () => clear() },
        changePassword: { value: async () => { throw keeps('changePassword'); } }, changeSigningKeysPassword: { value: async () => { throw keeps('changeSigningKeysPassword'); } }, // I560
        open: { value: async (a: string, id: string, o?: OpenOptions<unknown>) => { await vault.open(a, id, o); return look(stateSlot(addrOf(a), id)); } },
        create: { value: async (a: string, id: string, x: unknown) => { const slot = at(a, id), r = await after(createIn(a, id, x, mine(slot))); return saw(slot.key, r.state, r.meta); } },
        update: { value: async (a: string, id: string, fn: (cur: any, shape: number) => any, o?: UpdateOptions) => change(at(a, id), (cur, meta) => fn(cur, meta?.shape ?? 0), o) },
        ...(signingMode === 'include' ? { // I204
          getSigningKey: { value: (a: string) => look(signingSlot(addrOf(a))) },
          setSigningKey: { value: async (a: string, k: unknown) => { await put(signingSlot(addrOf(a)), asPressed(k)); } },
          removeSigningKey: { value: async (a: string) => { await change(signingSlot(addrOf(a)), (state, meta) => { over(signingSlot(addrOf(a)), { meta, state }); return null; }); } },
          clearSigningKeys: { value: async () => { for (const a of await vault.listSigningKeys()) await app.removeSigningKey(a as any); } },
          importSigningKeys: { value: async (d: SigningKeyExport, o?: ImportSigningKeysOptions) => { if (o?.conflictStrategy === 'overwrite') for (const a of await vault.listSigningKeys()) { const slot = signingSlot(a); await withKey(slot, async () => over(slot, await settle(slot))); } return after(vault.importSigningKeys(d, o)); } },
        } : {}),
        forApp: { value: () => app },
      });
      return app;
    },
    meta: async (contractAddress, privateStateId) => {
      const slot = stateSlot(addrOf(contractAddress), privateStateId);
      return withKey(slot, async () => { const { meta } = await settle(slot); return meta ? { ...meta, key: slot.key } : null; });
    },
    known: async () => { const w = await sinceNow(); return (address, id) => { const x = w.still((id === undefined ? signingSlot(addrOf(address)) : stateSlot(addrOf(address), id)).metaRow); return x ? { meta: { ...x.meta }, state: asPressed(x.state) } : null; }; },
    list: () => allShared(async () => {
      const w = await sinceNow(), idx = await readIndex(); const entries: IndexEntry[] = []; const unreadable: string[] = [];
      for (const e of idx.keys) {
        const slot = stateSlot(e.contractAddress, e.privateStateId);
        try { if (w.still(slot.metaRow) || (await keyLock(slot.lock, () => seen_(slot, w))).meta) entries.push(e); } catch (x) { if (!isDamaged(x)) throw x; unreadable.push(e.key); } // (I332: only what was read and is damaged)
      }
      return { entries, unreadable };
    }),
    held: (halt) => allShared(async () => {
      const w = await sinceNow(), idx = await readIndex(), out: Held[] = [];
      for (const [slot, address] of [...idx.keys.map((e) => [stateSlot(e.contractAddress, e.privateStateId), e.contractAddress] as const), ...(signingMode === 'include' ? idx.signing.map((a) => [signingSlot(a), a] as const) : [])]) {
        if (halt?.()) throw new Error('call-guard vault: stopped');
        const m = w.still(slot.metaRow)?.meta ?? await keyLock(slot.lock, () => seen_(slot, w)).then((r) => r.meta, (x) => { if (!isDamaged(x)) throw x; return null; }); /* damaged: list() and signingKeyMeta() say so */ if (m && m.stateHash !== ABSENT) out.push({ key: slot.at ? slot.key : `signing-key:${address}`, hash: m.stateHash, n: m.generation, at: address.toLowerCase(), ...(m.by ? { by: m.by } : {}) });
      }
      return out;
    }),
    adopt: async (keys) => {
      for (const k of keys) { const slot = stateSlot(addrOf(k.contractAddress), k.privateStateId); await withKey(slot, () => settle(slot)); }
    },
    shapeLeft: async (address, id) => { const m = await pointsOf(stateSlot(addrOf(address), id)); return m && (m[0]?.shape ?? 0); },
    dropDamaged: (ref) => dropDamaged('privateStateId' in ref ? stateSlot(addrOf(ref.contractAddress), ref.privateStateId) : signingSlot(addrOf(ref.contractAddress))),
    importRecord: (ref, state, point, expect, mode) => importInto(stateSlot(addrOf(ref.contractAddress), ref.privateStateId), state, point, expect, mode, 'importRecord'),
    ...signingRecords,
    checkNetwork: async () => { await refreshNet(); await allShared(() => assertNetwork()); },
    network: async () => {
      const cur = await refreshNet();
      const h = await allShared(async () => (await readHeader())!);
      header = h;
      const state = stateOf(h, cur);   // about now: a failed read is 'unchecked'; writes keep the last network read
      if (state === 'foreign-network') warnForeign(h);
      return { ...(h.network ? { recorded: h.network } : {}), ...(cur ? { current: cur } : {}), state, ...(h.archived ? { archived: h.archived } : {}) };
    },
    archive: async (o) => {
      if (!o || (typeof o.password !== 'string' && typeof o.password !== 'function')) throw new VaultConfigError('archive needs { password } (the backup password, 1.5.2)');
      const password = passwordForm(typeof o.password === 'function' ? await o.password() : o.password);
      const anchor = await readAnchor();
      return allExcl(async () => {
        const h = (await readHeader())!;
        const other = otherNet(h, current);
        if (!h.network && other) throw new VaultNetworkError(other.stored, other.now);   // its genesis was never recorded: open it with its own networkId first
        const network = h.network ?? current;
        if (!network) throw new VaultOfflineError('archive (no network recorded and none readable)');
        const idx = await readIndex();
        const lines: string[] = []; const skipped: string[] = [];
        const groups = new Map<string, { id: string; key: string; meta: KeyMeta; state: unknown }[]>();
        for (const e of idx.keys) {
          const { meta, state } = await settle(stateSlot(e.contractAddress, e.privateStateId));
          if (!meta) continue;
          lines.push(lineOf(e.key, meta));
          if (meta.stateHash === OPAQUE) { skipped.push(e.key); continue; }
          const g = groups.get(e.contractAddress) ?? []; g.push({ id: e.privateStateId, key: e.key, meta, state }); groups.set(e.contractAddress, g);
        }
        const signingRows: { addr: string; meta: KeyMeta; state: unknown }[] = [];
        if (o.includeSigningKeys && signingMode === 'include') {
          for (const a of idx.signing) { const { meta, state } = await settle(signingSlot(a)); if (meta && meta.stateHash !== OPAQUE) signingRows.push({ addr: a, meta, state }); }
        }
        const packed = await withStage(scope, () => password, async (stage) => {
          await stage.forContract(META).get('policy');                       // Level's password policy, before sealing (1.5.2)
          const contracts: { contractAddress: string; export: PrivateStateExport | null; points: KeyPoint[] }[] = [];
          for (const [addr, rows] of groups) {
            const live = rows.filter((r) => r.meta.stateHash !== ABSENT);
            for (const r of live) await stage.forContract(addr).set(r.id, r.state);
            contracts.push({ contractAddress: addr, export: live.length ? await stage.forContract(addr).exportPrivateStates({ password }) : null, points: rows.map((r) => pointOf(r.meta, r.id)) });
          }
          let signingKeys: { export: SigningKeyExport; points: (KeyPoint & { contractAddress: string })[] } | undefined;
          const liveKeys = signingRows.filter((r) => r.meta.stateHash !== ABSENT);
          if (liveKeys.length) {
            for (const r of liveKeys) await stage.setSigningKey(r.addr, r.state as any);
            signingKeys = { export: await stage.exportSigningKeys({ password }), points: signingRows.map((r) => ({ ...pointOf(r.meta, ''), contractAddress: r.addr })) };
          }
          return { contracts, signingKeys };
        });
        const archivedKeys = new Set([...groups.values()].flat().map((r) => r.key));
        // 2.2.2: the same rule portable's import opens the file with (entryFault), one entry per key; the rest is not carried
        const journal: JournalEntry[] = []; const carriedKeys = new Set<string>(); let dropped = 0;
        for (const e of o.journal ?? []) {
          if (!archivedKeys.has(e?.slot ?? e?.key) || entryFault(e, scope, network.genesis) !== null || carriedKeys.has(e.key)) { dropped++; continue; }
          carriedKeys.add(e.key); journal.push(e);
        }
        const backupId = globalThis.crypto.randomUUID(); const createdAt = now();
        const payload = { v: 2, kind: 'archive', backupId, createdAt, network, anchor, source: { vaultId, scope, callGuard: (pkg as any).version as string }, contracts: packed.contracts, ...(packed.signingKeys ? { signingKeys: packed.signingKeys } : {}), journal };
        const salt = newSalt();
        const box = await seal(await deriveKey(password, salt), encode(payload));
        header = { ...h, archived: { backupId, at: createdAt, digest: await digestOf(lines), lines } };
        await writeHeader(header);
        if (skipped.length) emit({ kind: 'warning', code: 'archive-skipped', detail: `${skipped.length} key(s) hold values outside the journalable range ('opaque') and are not in the archive` });
        if (dropped) emit({ kind: 'warning', code: 'archive-skipped', detail: `${dropped} journal entr${dropped === 1 ? 'y' : 'ies'} not carried (not a pending call of an archived key on this account and network, or a second one for a key)` });
        return JSON.stringify({ format: 'call-guard-backup', v: 2, salt, box });
      });
    },
    rebaseNetwork: async (seen) => allExcl(async () => {
      const cur = await readNet();
      if (!cur) throw new VaultOfflineError('rebaseNetwork');
      const h = (await readHeader())!;
      if (!seen || !sameNet(cur, seen.network)) throw new VaultStaleDecisionError('the network read now is not the one you saw');
      if (h.network && sameNet(cur, h.network)) throw new VaultStaleDecisionError('the store already belongs to the network you saw');
      if (!h.archived || h.archived.backupId !== seen.archivedBackupId) throw new VaultStaleDecisionError('the archive you saw is not the one recorded');
      const idx = await readIndex(); const lines: string[] = [], held = new Set(h.archived.lines); let more = !h.archived.lines;
      for (const e of idx.keys) { const { meta } = await settle(stateSlot(e.contractAddress, e.privateStateId)); if (meta) { const line = lineOf(e.key, meta); lines.push(line); more ||= meta.stateHash !== ABSENT && !held.has(line); } }
      if (more && (await digestOf(lines)) !== h.archived.digest) /* I894: what this very step removed before the page closed is no change: every value that is still here has to be in the archive */ throw new VaultStaleDecisionError('the stored states changed since the archive');
      for (const addr of [...new Set(idx.keys.map((e) => e.contractAddress))]) await tombstoneAll(contractSlots(idx, addr), () => lvl.forContract(addr).clear());
      header = { ...h, network: cur, networkSince: 'adopted' }; current = cur;
      await writeHeader(header);
    }),
    changePassword: async (oldP, newP, o) => { alone('changePassword', o); return allExcl(async () => { const r = await lvl.changePassword(asStored(oldP), async () => passwordForm(await newP()), o); before = form; await findForm().catch(() => {}); return r; }); }, // (the app gives the new one from now on, or it is another vault that reads)
    changeSigningKeysPassword: async (oldP, newP, o) => {
      alone('changeSigningKeysPassword', o);
      if (signingMode === 'include') return allExcl(async () => { const r = await lvl.changeSigningKeysPassword(asStored(oldP, before ?? form), async () => passwordForm(await newP()), o); before = undefined; return r; });
      const d = delegate as any;
      if (d?.changeSigningKeysPassword) return d.changeSigningKeysPassword(oldP, newP, o);
      return Promise.reject(new VaultSigningKeysOffError('changeSigningKeysPassword'));
    },
    environment: async () => {
      let persisted: boolean | 'unknown' = 'unknown';
      try { const p = await (globalThis as any).navigator?.storage?.persisted?.(); if (typeof p === 'boolean') persisted = p; } catch { /* unknown */ }
      const opaqueKeys = await allShared(async () => {
        const out: string[] = [];
        for (const e of (await readIndex()).keys) { const m = await readRow<AnyMeta>(ROW.m(e.key)).catch((x) => { if (!isDamaged(x)) throw x; return null; }); /* I434: one damaged row is no reason to say nothing of the store; list() names it */ if (m && !isProv(m) && m.stateHash === OPAQUE) out.push(e.key); }
        return out;
      });
      return { persisted, webLocks: usingWebLocks, indexedDB: typeof (globalThis as any).indexedDB !== 'undefined', signingKeys: signingMode, network: netState(), passwordSource, opaqueKeys };
    },
    record: async <T>(name: string, fn?: (cur: T | null) => T | undefined, o: { anew?: boolean } = {}): Promise<T | null> => {
      if (typeof name !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(name)) throw new InvalidArgumentError('call-guard vault: record() name must be 1-32 lower-case letters, digits or "-"');
      return allShared(() => keyLock(`r~${name}`, async () => {
        let n = 0, cur = await ofOurs(() => readRow<T>(ROW.r(name))).catch(async (e) => {
          let is: T; try { is = await ofCopy<T>(ROW.r(name), e); } catch (x) {
            if (!o.anew || !isDamaged(x)) throw x; // (a copy that only does not answer now can have it: ofCopy() threw that)
            await delRow(ROW.r(name)); emit({ kind: 'warning', code: 'damaged', detail: `the record "${name}" could not be opened although the key is right (damaged), and has no copy: it begins anew` }); return null;
          }
          await writeRow(ROW.r(name), is); return is;
        });
        const settled_ = looked.has(`r~${name}`); if (copies && !settled_) ({ cur, n } = await settleRecord(name, cur));
        const next = fn?.(cur);
        if (next === undefined) return cur;
        if (copies && settled_) n = await countOf(name);
        await takeNetwork();
        if (!copies) { await writeRow(ROW.r(name), next); return next; }
        await copyRecord(name, n + 1, next);
        try { await writeRow(ROW.r(name), next); } catch (e) { await copyRecord(name, n, cur); throw e; } // not accepted: not in the copy either
        await writeRow(ROW.n(name), n + 1).catch(() => {});                                            // (the copy is ahead then, with this very value)
        return next;
      }));
    },
    uncopied: async () => { for (const again of [...lacking.values()]) await again().catch((e) => { refused = e; }); return lacking.size ? { values: lacking.size, error: refused } : null; },
  };
  if (copies) await mendIndex();
  // V-I19: a store the app used before the vault: every state and key in it is taken into the index now, as the first access
  // would (1.2.2). Else list(), and a backup of "every key", would not know of one that nothing has read yet.
  const held = [...(names ?? new Map<string, string[]>()).values()].flat(); names = null;
  if (netState() !== 'foreign-network') {
    const idx = await readIndex();
    for (const name of held) {
      const at = /^([0-9a-f]{64})(?::([^]+))?$/.exec(name);
      if (!at || at[1] === META) continue;
      const slot = at[2] === undefined ? (signingMode === 'include' && !idx.signing.includes(at[1]) ? signingSlot(at[1]) : null)
        : idx.keys.some((x) => x.contractAddress === at[1] && x.privateStateId === at[2]) ? null : stateSlot(at[1], at[2]);
      if (slot) await withKey(slot, async () => { await slot.index(); await settle(slot); }).catch((e) => emit({ kind: 'warning', code: 'not-adopted', key: slot.key, detail: `a value this store held before the vault could not be read (${String((e as Error)?.name ?? e).slice(0, 60)}); a backup leaves it out and says so` }));
    }
  }
  return vault;
}
