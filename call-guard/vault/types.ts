// vault types (CONTRACTS v3 section 1.2, 1.3). Stored under the fixed META address inside the official Level store.
import type { PrivateStateProvider } from '@midnightntwrk/midnight-js-types';
import type { PrivateStoragePasswordProvider, LevelFactory } from '@midnightntwrk/midnight-js-level-private-state-provider';
import type { ChainReader, JournalEntry } from '../src/browser.ts';

/**
 * 0.5: tells networks apart. `genesis` (block 0, lower case, no 0x) decides; `networkId` alone cannot see a restart.
 * `origin` (block 1, same form; I14, ACCEPTANCE-RC3 #9): the chain instance, where the reader gives it. A local devnet that
 * is re-created keeps its networkId AND its block 0; only block 1 differs. Compared only when both sides know it.
 */
export interface NetworkIdentity { networkId: string; genesis: string; origin?: string }

/** A place in a key's history. lineage = `${vaultId}.${uuid}`. */
/** to (I167): what the first value written after this point came from, as `by` of a KeyMeta; none: not from a request the vault was told of. */
export interface Point { lineage: string; generation: number; to?: string }

export interface VaultHeader {
  /** I283: the number of this format. A store of another number is refused before anything is written (VaultOutdatedError). */
  v: 2; vaultId: string; scope: string; network?: NetworkIdentity;
  /** I331: a header of 0.1.x has the number 2 as well, and not this. Its store is not opened (VaultOlderError). */
  form: 'cg2';
  /** The networkId the store was first opened with, written even when the chain could not be read then (ACCEPTANCE-RC3 #9). Absent: nothing is kept in it yet (V-I21). */
  networkId?: string;
  networkSince?: 'created' | 'adopted';
  archived?: { backupId: string; at: string; digest: string };
}

export type Via = 'write' | 'remove' | 'copy' | 'rollback';
export interface KeyMeta {
  v: 2; root: string; lineage: string; generation: number;
  ancestry: Point[];          // most recent first, at most 16
  /** I167: the request this value came from (stepOf(): its hash and the id of the journal entry), and `<generation> <by>` of the ones before it, most recent first, at most 16. Two devices that settled one request hold the same. */
  by?: string; past?: string[];
  /** I234: the app's own number of the shape of this value (join({ version })); absent: 0. It travels with the value. */
  shape?: number;
  stateHash: string;          // H(S): 'absent' for a tombstone, 'opaque' outside I26
  /** V-I24: of a value outside I26 ('opaque'), as the store gives it back: only to see that it was changed outside the vault. Never in a backup, never compared with another device's. */
  opaqueHash?: string;
  tombstone?: true; outsideWrites?: number; updatedAt: string; // updatedAt: display only (0.8)
  /** REPORT §2 사: a tombstone portable's all-or-nothing put-back left on a key the device never held (CONTRACTS 3.3.6 ③). Judged as no record (fresh); any later write drops it. */
  undone?: true;
  next?: { meta: KeyMeta; via: Via };
}
/** First write of a key that had no meta (1.2.4 step 3). */
export interface ProvisionalMeta { v: 2; provisional: true; next: { meta: KeyMeta; via: Via } }

/** 0.3: the guard's key, keyOf(contractAddress.toLowerCase(), privateStateId, scope). */
export interface KeyRef { contractAddress: string; privateStateId: string }
export interface IndexEntry extends KeyRef { key: string }

/** In-app events. No plaintext state, password or key material (0.7, V-I16); state hashes are allowed in-app. */
export type VaultWarningCode = 'outside-write' | 'foreign-network' | 'archive-skipped' | 'rolled-back' | 'copy-failed' | 'not-adopted' | 'not-carried' | 'damaged';
export interface VaultEvent { kind: 'warning'; code: VaultWarningCode; key?: string; generation?: number; detail: string }

/** Minimal Web Locks surface (navigator.locks). Node has none: pass memoryLocks() there (one table per process). */
export interface LockManagerLike {
  request<T>(name: string, options: { mode?: 'shared' | 'exclusive'; ifAvailable?: boolean; /** As in navigator.locks: taken from whoever holds it, whose request() ends with an AbortError. Asked for only together with query(). */ steal?: boolean }, cb: (lock: unknown) => Promise<T> | T): Promise<T>;
  /** As in navigator.locks; may be missing (then the wallet's line of ./start goes by its queue alone, I171). */
  query?(): Promise<{ held?: { name?: string }[] }>;
}

/** The six signing-key members of PrivateStateProvider (used for `signingKeyDelegate`). */
export type SigningKeyMembers = Pick<PrivateStateProvider<string, unknown>, 'setSigningKey' | 'getSigningKey' | 'removeSigningKey' | 'clearSigningKeys' | 'exportSigningKeys' | 'importSigningKeys'>;

export type PasswordSource = 'passphrase' | 'device-secret' | 'app';

/** I80: what CopyStore keeps of one key: the point it was written at and the value (absent for a removal or one that cannot be carried). */
export interface StateCopy { meta: KeyMeta; network?: NetworkIdentity; value?: unknown }
/**
 * I80-I82: a second place for every value the vault accepts, on disk before the vault's own write. The official Level store
 * writes with the browser's relaxed durability: after a power cut its last writes can be gone although they were read back,
 * and a landed state with them. Written under the key's lock. A failing put() does not stop a write (it is then as without copies).
 * I333: a get() that throws CopyDamagedError says that what is there is no copy any more; any other error is "no answer": the vault asks again and then
 * throws it, since a value that is behind its copy would be given out as the last one.
 */
export interface CopyStore {
  get(key: string): Promise<StateCopy | null>;
  /** kept: undefined leaves the kept value as it is, null drops it, else it replaces it. One transaction with the copy. */
  put(key: string, copy: StateCopy, kept?: StateCopy | null): Promise<void>;
  kept(key: string): Promise<StateCopy | null>;
}

export interface VaultOptions {
  /** Level `midnightDbName`. */
  name: string;
  /** Level `accountId` (the wallet's coin public key; never changed) = vault scope = guard scope (1.3.5). */
  accountId: string;
  /** Level store password provider (1.5). Not derived, not stored by the vault. */
  password: PrivateStoragePasswordProvider;
  networkId: string;
  /** One of the two: where the genesis hash is read (1.6). */
  indexerUri?: string;
  chain?: ChainReader & { anchor?: () => Promise<{ height: number; blockHash: string; chainTime: string }> };
  /** 'off' (default): the six signing-key members go to `signingKeyDelegate` (required; `null` = this DApp never deploys). */
  /** I167: which request of the journal leads this key to this value: its id; undefined: none, the app wrote it; null: more than one can have (I446). Read only, under the key lock of a write. */
  because?: (key: string, hash: string) => Promise<string | null | undefined>;
  signingKeys?: 'off' | 'include';
  signingKeyDelegate?: SigningKeyMembers | null;
  /** Outside a browser: `() => new Level(folder)`. Any abstract-level store; a fresh object for each call may open the same folder, one after another. */
  levelFactory?: LevelFactory | ((name: string) => any);
  /** Web Locks to use. Default navigator.locks. Node has none: pass memoryLocks() (one table per process: every vault of the process that uses it serializes with the others on the same store). A LockManager of your own must be the same object for every vault on one store. */
  locks?: LockManagerLike;
  /** Where the password comes from, shown by environment() (ui 5.4). deviceSecret() providers are recognised. */
  passwordSource?: PasswordSource;
  onEvent?: (e: VaultEvent) => void;
  /** I80: a durable second place for every accepted value. Default: none. The start path gives one. */
  copies?: CopyStore;
  /** @internal ./start (I371): this value of this id is never written again (a payment that is made). */
  finished?: (privateStateId: string, state: unknown) => boolean;
}

export type { JournalEntry };
