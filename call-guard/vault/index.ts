// call-guard vault (MASTER-PLAN C5, CONTRACTS v3 section 1): the official midnight-js 6.0.0 Level private state
// provider, wrapped. Use the returned Vault wherever a PrivateStateProvider goes (providers.privateStateProvider).
export { createVault, META, type Vault, type VaultEnvironment, type ArchiveOptions, type NetworkState, type KeyPoint, type OpenOptions, type UpdateOptions } from './vault.ts';
export { memoryLocks, webLocks } from './locks.ts';
export { deviceSecret, type DeviceSecretProvider } from './secret.ts';
export { H, ABSENT, OPAQUE, digestOf, uncarried } from './hash.ts';
export { VaultOutdatedError, VaultOlderError, VaultConfigError, VaultSecretError, VaultNetworkError, VaultRaceError, VaultSigningKeysOffError, VaultOfflineError, VaultStaleDecisionError, VaultStateMissingError, VaultStateExistsError, VaultUnreadOverwriteError, VaultStateMismatchError, CopyDamagedError } from './errors.ts';
export type { KnownNetwork } from './errors.ts';
export type { CopyStore, StateCopy, VaultOptions, VaultHeader, KeyMeta, ProvisionalMeta, Point, Via, NetworkIdentity, KeyRef, IndexEntry, VaultEvent, VaultWarningCode, LockManagerLike, SigningKeyMembers, PasswordSource } from './types.ts';
