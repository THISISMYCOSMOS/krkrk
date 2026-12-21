// vault errors. Messages never carry state, passwords or key material (V-I16).
import { StaleDecisionError } from '../src/browser.ts';
import type { NetworkIdentity } from './types.ts';

export class VaultConfigError extends Error {
  readonly code = 'CALL_GUARD_VAULT_CONFIG';
  constructor(message: string) { super(`call-guard vault: ${message}`); this.name = 'VaultConfigError'; }
}
/** 1.6.2: the store was made on another network. Reads work; nothing was written and nothing is deleted. */
export class VaultForeignNetworkError extends Error {
  readonly code = 'CALL_GUARD_VAULT_FOREIGN_NETWORK';
  recorded: NetworkIdentity; current: NetworkIdentity;
  constructor(recorded: NetworkIdentity, current: NetworkIdentity) {
    super('call-guard vault: this store belongs to another network (genesis or network id differs); nothing was written or deleted. Use archive() and rebaseNetwork() to move on.');
    this.name = 'VaultForeignNetworkError'; this.recorded = recorded; this.current = current;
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
/** N1: open({ check }) — the app's own comparison with what the chain shows returned false. Nothing was written or deleted. */
export class VaultStateMismatchError extends Error {
  readonly code = 'CALL_GUARD_VAULT_STATE_MISMATCH';
  key: string; generation: number;
  constructor(key: string, generation: number) {
    super('call-guard vault: the stored private state does not match what the chain shows (the app\'s check() returned false); nothing was written or deleted.');
    this.name = 'VaultStateMismatchError'; this.key = key; this.generation = generation;
  }
}
