// portable errors (CONTRACTS 2-3, 0.10). Messages never carry private state, signing keys, passwords or derived keys
// (V-I16); state hashes stay out of them too (they are app-internal, 0.7).

/** The anchor (chain head + genesis) could not be read when exporting (CONTRACTS 2.2.1): no file was made. */
export class ExportOfflineError extends Error {
  readonly name = 'ExportOfflineError';
  constructor(why: string, cause?: unknown) { super(`call-guard portable: the chain could not be read (${why.slice(0, 120)}); no backup was made`, cause === undefined ? undefined : { cause }); }
}
/** The current network could not be read when importing (CONTRACTS 3.2.1, 0.10.1): nothing was changed. */
export class ImportOfflineError extends Error {
  readonly name = 'ImportOfflineError';
  constructor(why: string, cause?: unknown) { super(`call-guard portable: the current network could not be read (${why.slice(0, 120)}); nothing was changed`, cause === undefined ? undefined : { cause }); }
}
/**
 * A person's import choice (allowRollback / take / allowDelete) no longer matches the device (CONTRACTS 0.10, 3.3.1):
 * the device value or the verdict changed since it was shown. Nothing was changed: inspect again and decide again.
 */
export class StaleImportChoiceError extends Error {
  readonly name = 'StaleImportChoiceError';
  readonly key: string;
  constructor(key: string, why: string) {
    super(`call-guard portable: the choice for ${key.slice(0, 12)}… is stale (${why}); nothing was changed. Inspect the backup again and decide on what it shows now`);
    this.key = key;
  }
}
/** exportBackup refused (bad arguments, a key the vault does not hold, a weak password, a self-check that failed). */
export class BackupExportError extends Error {
  readonly name: string = 'BackupExportError';
  constructor(why: string, options?: { cause?: unknown }) { super(`call-guard portable: no backup was made: ${why}`, options); }
}
/**
 * exportBackup made no file because it would not hold everything (nothing was found at all, or `skipped` names what is left
 * out, e.g. a private state whose request is still being checked; reason 'no-scope': a request made by a guard without `scope`, 'unreadable': it cannot be decrypted). exportBackup({ partial: true }) makes it all the same.
 */
export class BackupIncompleteError extends BackupExportError {
  readonly name = 'BackupIncompleteError';
  readonly code = 'CALL_GUARD_BACKUP_INCOMPLETE';
  readonly skipped: ReadonlyArray<{ key: string; reason: string }>;
  constructor(why: string, skipped: ReadonlyArray<{ key: string; reason: string }>) { super(why); this.skipped = skipped; }
}
/** importBackup / inspectBackup (or fromVault) was called wrongly: a missing or malformed argument or choice. Nothing was changed. */
export class PortableConfigError extends Error {
  readonly name = 'PortableConfigError';
  constructor(why: string) { super(`call-guard portable: ${why}`); }
}
/** The vault saw another write between the verdict and the write (V-I10): nothing was written for that key. */
export class PortRaceError extends Error {
  readonly name = 'PortRaceError';
  constructor(why: string) { super(`call-guard portable: ${why}`); }
}
