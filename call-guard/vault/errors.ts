// vault errors. Messages never carry state, passwords or key material (V-I16).
import { StaleDecisionError } from '../src/browser.ts';
import type { NetworkIdentity } from './types.ts';

export class VaultConfigError extends Error {
  readonly code = 'CALL_GUARD_VAULT_CONFIG';
  constructor(message: string) { super(`call-guard vault: ${message}`); this.name = 'VaultConfigError'; }
}
/** 1.5.1: deviceSecret() could not make or store its secret. Nothing of the store was changed. */
export class VaultSecretError extends Error {
  readonly code = 'CALL_GUARD_VAULT_SECRET';
  constructor(message: string) { super(`call-guard vault: ${message}`); this.name = 'VaultSecretError'; }
}
/** A network as far as it is known: genesis / origin are absent when the chain was not read (then only networkId was compared). */
export type KnownNetwork = Pick<NetworkIdentity, 'networkId'> & Partial<NetworkIdentity>;
const say = (n: KnownNetwork) => [n.networkId, ...(n.genesis ? [`genesis ${n.genesis.slice(0, 12)}`] : []), ...(n.origin ? [`block 1 ${n.origin.slice(0, 12)}`] : [])].join(', ');
/**
 * 1.6.2: the store was made on another network (network id, genesis, or the chain instance = block 1 differs). open(),
 * create() and every write refuse; plain reads (forContract().get(), exports, archive()) still work; nothing was written and
 * nothing is deleted.
 */
export class VaultNetworkError extends Error {
  readonly code = 'CALL_GUARD_VAULT_FOREIGN_NETWORK';
  storedNetwork: KnownNetwork; currentNetwork: KnownNetwork;
  constructor(storedNetwork: KnownNetwork, currentNetwork: KnownNetwork) {
    super(`call-guard vault: this store belongs to another network (stored: ${say(storedNetwork)}; now: ${say(currentNetwork)}); nothing was written or deleted. Connect to the stored network, or use archive() and rebaseNetwork() to move on.`);
    this.name = 'VaultNetworkError'; this.storedNetwork = storedNetwork; this.currentNetwork = currentNetwork;
  }
}
/** 1.3.2 / V-I10: importRecord found another (generation, state hash) than expected. Nothing was written. */
export class VaultRaceError extends Error {
  readonly code = 'CALL_GUARD_VAULT_RACE';
  key: string; expected: { generation: number; stateHash: string } | null; current: { generation: number; stateHash: string } | null;
  constructor(key: string, expected: VaultRaceError['expected'], current: VaultRaceError['current']) {
    super('call-guard vault: the stored value changed since it was read; nothing was written. Read it again and decide again.');
    this.name = 'VaultRaceError'; this.key = key; this.expected = expected; this.current = current;
  }
}
/** 1.4.1: signingKeyDelegate is null (this DApp declared it never deploys). */
export class VaultSigningKeysOffError extends Error {
  readonly code = 'CALL_GUARD_VAULT_SIGNING_KEYS_OFF';
  constructor(what: string) { super(`call-guard vault: ${what}: signing keys are off for this vault (signingKeyDelegate: null)`); this.name = 'VaultSigningKeysOffError'; }
}
/** 0.10.1: the chain / network could not be read right before a decision ran. Nothing was written. */
export class VaultOfflineError extends Error {
  readonly code = 'CALL_GUARD_VAULT_OFFLINE';
  constructor(what: string, cause?: unknown) { super(`call-guard vault: ${what}: the network could not be read; nothing was written`, cause === undefined ? undefined : { cause }); this.name = 'VaultOfflineError'; }
}
/** 0.10 rebaseNetwork: what the operator saw is no longer true. A StaleDecisionError (same class as the guard's). */
export class VaultStaleDecisionError extends StaleDecisionError {
  constructor(why: string) {
    super('vault', {}, {}, why);
    this.message = `call-guard vault: ${why}; nothing was changed. Read network() again and decide again.`;
    this.name = 'VaultStaleDecisionError';
  }
}
/**
 * N1 (FINDINGS 2026-12-22 H1–H4): open() found nothing stored for the key (never written on this device, its store wiped,
 * or removed: `tombstone`). Nothing was written. Never answered by making a new state: a new participant calls create().
 */
export class VaultStateMissingError extends Error {
  readonly code = 'CALL_GUARD_VAULT_STATE_MISSING';
  key: string; tombstone: boolean; generation: number | null;
  constructor(key: string, tombstone: boolean, generation: number | null) {
    super(`call-guard vault: nothing is stored for this contract and private state id on this device${tombstone ? ' (it was removed)' : ''}; nothing was written. Bring the state from the original device or a backup; call create() only for a new participant.`);
    this.name = 'VaultStateMissingError'; this.key = key; this.tombstone = tombstone; this.generation = generation;
  }
}
/** N1: create() found a state already stored for the key. Nothing was written: open() it instead. */
export class VaultStateExistsError extends Error {
  readonly code = 'CALL_GUARD_VAULT_STATE_EXISTS';
  key: string; generation: number;
  constructor(key: string, generation: number) {
    super('call-guard vault: a private state is already stored for this contract and private state id; nothing was written. Use open() to read it.');
    this.name = 'VaultStateExistsError'; this.key = key; this.generation = generation;
  }
}
/** I83, I204: set() was about to replace a stored state or signing key this page never read. Nothing was written: read it first (get, open, update), or leave the write out. */
export class VaultUnreadOverwriteError extends Error {
  readonly code = 'CALL_GUARD_VAULT_UNREAD_OVERWRITE';
  key: string;
  constructor(key: string) {
    super(key.startsWith('s~') ? 'call-guard vault: a signing key of this contract is already stored here and this page has not read it as it is now; it would be replaced or removed unseen, and nobody else may have it, so nothing was written. To give the contract another key use replaceAuthority().'
      : 'call-guard vault: a private state is already stored here and this page has not read it as it is now; set() would replace it unseen, so nothing was written. Read it first (get) and write what follows from it, or use update(). With findDeployedContract / deployContract, leave out initialPrivateState when a state is stored.');
    this.name = 'VaultUnreadOverwriteError'; this.key = key;
  }
}
/** I234: a newer version of the app has changed the shape of what is stored here, or a newer call-guard wrote this store. This page is the old one: nothing was written, it has to be loaded again. */
export class VaultOutdatedError extends Error {
  readonly code = 'CALL_GUARD_VAULT_OUTDATED';
  constructor(what: string) { super(`call-guard vault: ${what}; this page is of an older version and wrote nothing. Load the page again`); this.name = 'VaultOutdatedError'; }
}
/** I331: a version before 0.2.0 wrote this store. Nothing is read on and nothing was written. */
export class VaultOlderError extends Error {
  readonly code = 'CALL_GUARD_VAULT_OLDER';
  constructor() { super('call-guard vault: a version before 0.2.0 wrote this store, and this one does not read it; nothing was written. Use another name for a new store and leave this one as it is'); this.name = 'VaultOlderError'; }
}
/** N1: open({ check }) — the app's own comparison with what the chain shows returned false. Nothing was written or deleted. */
export class VaultStateMismatchError extends Error {
  readonly code = 'CALL_GUARD_VAULT_STATE_MISMATCH';
  key: string; generation: number;
  constructor(key: string, generation: number) {
    super('call-guard vault: the stored private state does not match what the chain shows (the app\'s check() returned false); nothing was written or deleted.');
    this.name = 'VaultStateMismatchError'; this.key = key; this.generation = generation;
  }
}
/** I333: for a CopyStore: what is there under this name was read, and is no copy any more (damaged, sealed with another key, under another's name). Every other error of a CopyStore is taken as "it does not answer now". */
export class CopyDamagedError extends Error {
  readonly code = 'CALL_GUARD_COPY_DAMAGED';
  constructor(cause: unknown) { super(`call-guard vault: what the second place holds under this name is no copy: ${String((cause as Error | null)?.message ?? cause).slice(0, 160)}`, { cause }); this.name = 'CopyDamagedError'; }
}
