// call-guard/start: what each error of the Midnight packages means for a person whose request was NOT sent, in one table (INVARIANTS I240).
//
// Before: whatever nobody had thought of read "not sent, fine to try again", also what ends the same way for ever (an upgraded network, proof files that
// are not on the server). Now every error class and every error code the installed packages export is in here, and test/sdk-errors.unit.ts goes red when a
// package exports one that is not. What is not in here, or says nothing for certain ('unsure'), is said as what it is: try once more, then tell the app's team.
//
// How an error is known, in this order:
//   - by the `code` midnight-js gives its own errors (MIDNIGHT_JS_...): it survives bundlers and two copies of a package;
//   - by its class name or the `_tag` of the wallet SDK (a path or "Wallet.X" before it, "(FiberFailure) " in front);
//   - by the same name inside a text: the ledger's wasm passes on what the proof provider threw as words only
//     ("'prove' returned an error: ProofServerError: Failed Proof Server response: ... code="400"", measured 2026-12-26), and so may a wallet's connector.
// Never by a sentence that somebody else may write another way tomorrow, except the few in WORDS (failures that have no name in a browser).
import { SCHEMA_HTTP, SCHEMA_WORDS } from '../src/chain/schema.ts';
import { causesOf, isDamaged } from '../src/core/errors.ts';
import type { AdviceCode, SAY } from './advice.ts';

/** say: a sentence of its own (SAY) for the code. */
export interface Why { code: AdviceCode; say?: keyof typeof SAY; /** Read off something that only says "a read failed" or "a provider failed": a cause that says more wins. */ weak?: true }
/**
 * 'again': known to pass by itself. 'unsure': nobody can tell from it. 'after': comes only after the hand-over; the guard asks the chain then, so if it
 * comes before one, it is not known either.
 */
export type Means = AdviceCode | readonly [AdviceCode, keyof typeof SAY] | 'again' | 'unsure' | 'after';
type Facts = { name?: unknown; code?: unknown; status?: unknown; reason?: unknown; message?: unknown; cause?: unknown; context?: { classification?: unknown; kind?: unknown }; stage?: unknown; errors?: unknown };
interface Row { codes?: readonly string[]; means: Means | ((e: Facts) => Means) }

const OUTDATED: Means = 'app-outdated', FILES_GONE: Means = ['app-config', 'filesGone'], FILES_DOWN: Means = ['network-down', 'filesDown'], KEYS: Means = ['wrong-contract', 'contractUpdated'], DAMAGED: Means = ['unreadable', 'stateDamaged'];
const G = 'MIDNIGHT_JS_G_', P = 'MIDNIGHT_JS_P_', C = 'MIDNIGHT_JS_C_', PR = 'MIDNIGHT_JS_PR_', U = 'MIDNIGHT_JS_U_';
const row = (means: Row['means'], ...codes: string[]): Row => ({ means, ...(codes.length ? { codes } : {}) });
const text = (e: Facts) => (typeof e.message === 'string' ? e.message : '');
/** An HTTP status, on the error or in its words. */
const http = (e: Facts): number | undefined => { const n = typeof e.status === 'number' ? e.status : Number(/\bcode="(\d{3})"|\bHTTP (\d{3})\b|\bstatus(?: code)?\W{1,3}(\d{3})\b/.exec(text(e))?.slice(1).find(Boolean) ?? NaN); return n >= 100 && n < 600 ? n : undefined; };
/** What passes by itself: no answer at all, "too many", or a fault of the server. */
const passing = (n: number | undefined) => n === undefined || n === 408 || n === 429 || n >= 500;

const ERA_USAGE = new Set(['unwrapped-ledger9-contract', 'unrecognised-contract-shape', 'artifact-era-undeclared', 'provider-cannot-declare-era', 'unknown-artifact-runtime-version', 'ledger8-artifacts-in-ledger9-container', 'scope-era-mismatch', 'ledger8-call-in-scope', 'contract-era-unsupported', 'unrecognised-result-era']);

export const SDK_ERRORS: Record<string, Row> = {
  // midnight-js: usage and environment
  MidnightJsError: row('unsure'), // (abstract)
  InvalidArgumentError: row('app-config', `${G}INVALID_ARGUMENT`), ConfigurationError: row('app-config', `${G}CONFIGURATION_MISSING`),
  EnvironmentUnsupportedError: row(['app-config', 'oldBrowser'], `${G}ENVIRONMENT_UNSUPPORTED`), InvariantViolationError: row('app-bug', `${G}INVARIANT_VIOLATED`),
  // the network's version
  UnknownProtocolVersionError: row((e) => (e.reason === 'malformed' ? 'unsure' : OUTDATED), `${P}UNKNOWN_PROTOCOL_VERSION_READ`, `${P}UNKNOWN_PROTOCOL_VERSION_CONSTRUCT`),
  UnknownLedgerEraError: row(OUTDATED, `${P}UNKNOWN_LEDGER_ERA`), UnknownRecordEraError: row(OUTDATED, `${PR}UNKNOWN_RECORD_ERA`), DecoderEraUnsupportedError: row(OUTDATED, `${PR}DECODER_ERA_UNSUPPORTED`),
  ProviderEraUnsupportedError: row(OUTDATED, `${PR}PROVIDER_ERA_UNSUPPORTED`), TagParseError: row(OUTDATED, `${U}TAG_PARSE_FAILED`), UnhandledUnionMemberError: row(OUTDATED, `${U}UNHANDLED_UNION_MEMBER`),
  EraMismatchError: row((e) => (ERA_USAGE.has(String(e.reason)) ? 'app-config' : OUTDATED), `${C}ERA_MISMATCH`), EraInvariantViolationError: row(OUTDATED, `${C}ERA_INVARIANT_VIOLATION`),
  DeserializationError: row((e) => (e.context?.classification === 'unknown' ? 'unsure' : OUTDATED), `${U}DESERIALIZATION_FAILED`),
  StateDecodeFailedError: row(OUTDATED, `${P}STATE_DECODE_FAILED`), StateConversionFailedError: row(OUTDATED, `${P}STATE_CONVERSION_FAILED`), StateInconsistentError: row('unsure', `${P}STATE_INCONSISTENT`),
  InvalidSerializedStateError: row((e) => (e.reason === 'tag-mismatch' ? OUTDATED : 'app-bug'), `${PR}INVALID_LEDGER_STATE`), SerializedStateDecoderMissingError: row(OUTDATED, `${PR}LEDGER_STATE_DECODER_MISSING`), SerializedStateDecodeFailedError: row('unsure', `${PR}LEDGER_STATE_DECODE_FAILED`),
  TransactionEraMismatchError: row(OUTDATED, `${PR}TRANSACTION_ERA_MISMATCH`), TransactionDecoderMissingError: row(OUTDATED, `${PR}TRANSACTION_DECODER_MISSING`), TransactionDecodeFailedError: row('unsure', `${PR}TRANSACTION_DECODE_FAILED`),
  InvalidTransactionHandleError: row((e) => (e.reason === 'header-mismatch' ? OUTDATED : 'app-bug'), `${PR}INVALID_TRANSACTION_HANDLE`),
  NetworkVersionStateMismatchError: row('again', `${C}NETWORK_VERSION_STATE_MISMATCH`), NetworkVersionReadFailedError: row(['network-down', 'indexerDown'], `${C}NETWORK_VERSION_READ_FAILED`), // the minutes of the change itself, and a read that failed
  IndexerInconsistencyError: row('unsure', `${C}INDEXER_INCONSISTENCY`), PublicStatesEraMismatchError: row('unsure', `${C}PUBLIC_STATES_ERA_MISMATCH`), LedgerParametersUnservedError: row('app-config', `${C}LEDGER_PARAMETERS_UNSERVED`),
  Ledger8RuntimeMissingError: row(['app-config', 'filesGone'], `${P}LEDGER8_RUNTIME_MISSING`), Ledger8RuntimeInvalidError: row('app-config', `${P}LEDGER8_RUNTIME_INVALID`),
  // the indexer
  IndexerError: row('unsure'), // (abstract)
  IndexerFormattedError: row((e) => (SCHEMA_WORDS.test(`${text(e)} ${Array.isArray(e.errors) ? e.errors.map((x) => String((x as Facts | null)?.message)).join(' ') : ''}`) ? OUTDATED : 'unsure'), `${PR}INDEXER_GRAPHQL_FAILED`),
  IndexerQueryError: row((e) => { let n = http(e); for (let x: any = e.cause, i = 0; n === undefined && x && i < 5; x = x.cause, i++) n = typeof x.statusCode === 'number' ? x.statusCode : http(x); return n !== undefined && SCHEMA_HTTP(n) ? OUTDATED : ['network-down', 'indexerDown']; }, `${PR}INDEXER_QUERY_FAILED`),
  IndexerDataError: row((e) => (/^(unknown-|missing-event-field|malformed-(state|transaction|parameters|zswap)-encoding)/.test(String(e.context?.kind)) ? OUTDATED : 'unsure'), `${PR}INDEXER_DATA_INVALID`),
  IndexerSubscriptionDataError: row(OUTDATED, `${PR}INDEXER_SUBSCRIPTION_DATA_INVALID`), IndexerProviderConfigError: row('app-config', `${PR}INDEXER_CONFIG_INVALID`), IndexerInvariantError: row('app-bug', `${PR}INDEXER_INVARIANT_VIOLATED`), IndexerPayloadTooLargeError: row('unsure', `${PR}INDEXER_PAYLOAD_TOO_LARGE`),
  InvalidProtocolSchemeError: row('app-config', `${PR}INVALID_PROTOCOL_SCHEME`), WatchTimeoutError: row('network-down', `${PR}WATCH_TIMED_OUT`),
  // the proof and its files
  ZkArtifactFetchError: row((e) => (e.code === `${PR}ZK_ARTIFACT_NOT_SERVED` || !passing(http(e)) ? FILES_GONE : FILES_DOWN), `${PR}ZK_ARTIFACT_FETCH_FAILED`, `${PR}ZK_ARTIFACT_NOT_SERVED`),
  ZKArtifactNotFoundError: row(KEYS, `${PR}ZK_ARTIFACT_NOT_FOUND`), // no bundle here has the key the chain holds for this circuit
  ZkArtifactIntegrityError: row(FILES_GONE, `${U}ZK_ARTIFACT_INTEGRITY_FAILED`), ZkArtifactContractInfoError: row('app-config', `${U}ZK_ARTIFACT_CONTRACT_INFO_INVALID`), ArtifactRuntimeVersionUnavailableError: row('app-config', `${PR}ARTIFACT_RUNTIME_VERSION_UNAVAILABLE`),
  ProofServerError: row((e) => { const n = http(e); return e.code === `${PR}PROOF_SERVER_REFUSED` || !passing(n) ? ['app-config', 'proverRefused'] : ['network-down', n === undefined ? 'proverDown' : 'proverBusy']; }, `${PR}PROOF_SERVER_UNAVAILABLE`, `${PR}PROOF_SERVER_REFUSED`),
  // the call itself
  ContractExecutionError: row('unsure', `${P}CONTRACT_EXECUTION_FAILED`), // (an assert of the circuit is known by its words first; else a witness of the app threw)
  ComposeFailedError: row((e) => (e.stage === 'call-operation' || e.stage === 'call-verifier-key' ? 'wrong-contract' : 'app-bug'), `${P}COMPOSE_FAILED`), ComposeOptionError: row('app-bug', `${P}COMPOSE_OPTION_INVALID`), PayloadNotATransactionError: row('app-bug', `${P}PAYLOAD_NOT_A_TRANSACTION`),
  TxNotWellFormedError: row('app-bug', `${C}TX_NOT_WELL_FORMED`), ScopedTransactionIdentityMismatchError: row('app-bug', `${C}SCOPED_TRANSACTION_IDENTITY_MISMATCH`), UnusableEraEntryError: row('app-config', `${PR}UNUSABLE_ERA_ENTRY`),
  IncompleteCallTxPrivateStateConfig: row('app-bug', `${C}INCOMPLETE_CALL_TX_PRIVATE_STATE_CONFIG`), IncompleteDeployContractPrivateStateConfig: row('app-bug', `${C}INCOMPLETE_DEPLOY_PRIVATE_STATE_CONFIG`), IncompleteFindContractPrivateStateConfig: row('app-bug', `${C}INCOMPLETE_FIND_PRIVATE_STATE_CONFIG`),
  ZswapOutputResolutionError: row((e) => (/encryption public key for recipient/.test(text(e)) ? 'recipient-key-missing' : 'app-bug'), `${C}ZSWAP_OUTPUT_UNRESOLVED`), // (the same class also says other things)
  Ledger8CallUnsupportedError: row((e) => (e.reason === 'unmappable-recipient' ? 'recipient-key-missing' : 'app-bug'), `${C}LEDGER8_CALL_UNSUPPORTED`),
  ProviderFailedError: row('unsure', `${C}PROVIDER_FAILED`), // (which provider, and a copy of what it threw as its cause)
  // the contract
  ContractNotFoundError: row('wrong-contract', `${C}CONTRACT_NOT_FOUND`), ContractTypeError: row(KEYS, `${C}CONTRACT_TYPE_MISMATCH`), Ledger8AmbiguousEntryPointError: row('wrong-contract', `${C}LEDGER8_AMBIGUOUS_ENTRY_POINT`),
  VerifierKeyMismatchError: row(KEYS, `${C}VERIFIER_KEY_MISMATCH`), BlankVerifierKeySlotError: row(KEYS, `${C}BLANK_VERIFIER_KEY_SLOT`),
  MaintenanceAuthorityMismatchError: row('authority-elsewhere', `${P}MAINTENANCE_AUTHORITY_MISMATCH`), Ledger8SigningKeyError: row((e) => (e.reason === 'unavailable' ? 'authority-elsewhere' : 'app-bug'), `${C}LEDGER8_SIGNING_KEY`),
  // what is stored here
  PrivateStateNotFoundError: row('state-missing', `${C}PRIVATE_STATE_NOT_FOUND`), PrivateStateDecryptionError: row((e) => (isDamaged(e) ? DAMAGED : 'device-secret-changed'), `${PR}PRIVATE_STATE_DECRYPTION_FAILED`),
  StoredSigningKeyFormatError: row(DAMAGED, `${PR}STORED_SIGNING_KEY_INVALID`), PrivateStateStorageError: row(['storage-unavailable', 'storeFailed'], `${PR}PRIVATE_STATE_STORAGE_FAILED`),
  PrivateStateSerializationError: row('app-bug', `${PR}PRIVATE_STATE_NOT_SERIALIZABLE`), PrivateStateLimitExceededError: row('app-bug', `${PR}PRIVATE_STATE_LIMIT_EXCEEDED`), PasswordValidationError: row('app-config', `${U}PASSWORD_INVALID`),
  // (the export and import of the official store: only an app calls them)
  PrivateStateExportError: row('app-bug', `${PR}PRIVATE_STATE_EXPORT_FAILED`), SigningKeyExportError: row('app-bug', `${PR}SIGNING_KEY_EXPORT_FAILED`), PrivateStateImportError: row('app-bug', `${PR}PRIVATE_STATE_IMPORT_FAILED`), ExportDecryptionError: row('app-bug', `${PR}EXPORT_DECRYPTION_FAILED`),
  InvalidExportFormatError: row('app-bug', `${PR}INVALID_EXPORT_FORMAT`), ImportConflictError: row('app-bug', `${PR}IMPORT_CONFLICT`), ImportPasswordValidationError: row('app-bug', `${PR}IMPORT_PASSWORD_INVALID`),
  // after the hand-over
  TxFailedError: row('after', `${C}TX_FAILED`), ForkCrossedDuringOperationError: row('after', `${C}FORK_CROSSED_DURING_OPERATION`), SubmitRejectionUndiagnosedError: row('after', `${C}SUBMIT_REJECTION_UNDIAGNOSED`), Ledger8UnconfirmedError: row('after', `${C}LEDGER8_UNCONFIRMED`), Ledger8NotStoredError: row('after', `${C}LEDGER8_NOT_STORED`),

  // compact-js, compact-runtime, platform-js
  // (an argument or a witness of another type or number than the circuit has, say a number for a Uint: the same at every press: I329)
  CompactError: row((e) => (/^type error: |: expected \d+ arguments? /.test(text(e)) ? 'app-bug' : 'unsure')), ModuleResolutionError: row('app-config'), ContractConfigurationError: row('app-config'), ContractEventValidationError: row(OUTDATED), ContractRuntimeError: row('unsure'), MalformedHexPrefixError: row('app-bug'), ParseError: row('app-bug'),
  ZKConfigurationReadError: row(FILES_GONE), ZKManifestError: row(FILES_GONE),

  // the wallet SDK: a server, or a wallet inside the app (behind the connector a wallet may pass its words on)
  InsufficientFundsError: row('not-enough-funds'), InsufficientFunds: row('not-enough-funds'), InsufficientDustForFeeError: row('not-enough-funds'), InsufficientDustForFee: row('not-enough-funds'),
  TransactingError: row('unsure'), Transacting: row('unsure'), OtherWalletError: row('unsure'), Other: row('unsure'), WalletRuntimeError: row('unsure'), MissingStartAuxError: row('app-config'), RegistryError: row('app-config'),
  SyncWalletError: row(['network-down', 'walletSyncs']), Sync: row(['network-down', 'walletSyncs']), OutOfOrderSyncUpdateError: row(['network-down', 'walletSyncs']), OutOfOrderSyncUpdate: row(['network-down', 'walletSyncs']), ManualSyncUnsupportedError: row('app-config'), LivenessReadError: row('network-down'), ChainVersionUnavailableError: row('again'),
  UtxoNotFoundError: row('again'), SpendUtxoError: row('again'), SpendUtxo: row('again'), RollbackUtxoError: row('unsure'), RollbackUtxo: row('unsure'), ApplyTransactionError: row('unsure'), ApplyTransaction: row('unsure'), InvalidCoinHashesError: row('unsure'), InvalidCoinHashes: row('unsure'), // (coins that another transaction of this wallet took meanwhile)
  TransactionHistoryError: row('unsure'), TransactionHistory: row('unsure'), BlocklessFinalizedEntryError: row('unsure'), BlocklessFinalizedEntry: row('unsure'), TransactionHistoryRestoreError: row('app-config'),
  SnapshotRestoreError: row('app-config'), SnapshotSyncMismatchError: row('app-config'), SnapshotSyncMismatch: row('app-config'), UnsupportedSnapshotVersionError: row('app-config'), SeedDerivationError: row('app-config'),
  AddressError: row('app-bug'), Address: row('app-bug'), SignError: row('app-bug'), Sign: row('app-bug'), SchemeMismatchError: row('app-bug'), SchemeMismatch: row('app-bug'), InvalidTokenTypeError: row('app-bug'), ForeignTransactionHandleError: row('app-bug'), WellFormedError: row('app-bug'), InvalidMaxConcurrentRequestsError: row('app-config'),
  ProtocolVersionMismatchError: row(OUTDATED), WireFormatError: row(OUTDATED), LedgerParametersDecodeError: row(OUTDATED), LedgerParametersMismatchError: row(OUTDATED), LedgerTranslationError: row(OUTDATED), LedgerError: row('unsure'), UnsupportedProtocolVersionError: row(OUTDATED), UnsupportedProvingVersionError: row(OUTDATED), UnsupportedSignatureKindError: row(OUTDATED), UnsupportedValidationVersionError: row(OUTDATED), ProvingEpochMismatchError: row(OUTDATED),
  ProvingError: row('unsure'), Proving: row('unsure'), ProvingConfigurationError: row('app-config'), UnknownPublicParametersError: row(OUTDATED), KeyMaterialFetchError: row(FILES_DOWN), KeyMaterialTransferError: row(FILES_DOWN), KeyMaterialIntegrityError: row(FILES_GONE),
  ValidationFetchError: row('network-down'), ConnectionError: row('network-down'), ServerError: row('network-down'), ClientError: row('unsure'), FailedToDeriveWebSocketUrlError: row('app-config'), LeftError: row('unsure'), RightError: row('unsure'),
  SubmissionError: row('after'), SubmissionWalletError: row('after'), TransactionDroppedError: row('after'), TransactionInvalidError: row('after'), TransactionProgressError: row('after'), TransactionUsurpedError: row('after'),

  // this package's own reader of the indexer (src/chain/schema.ts)
  IndexerSchemaError: row(OUTDATED),
};
/** The codes of the DApp connector (ErrorCodes): who reads each one. */
export const CONNECTOR_CODES: Record<string, 'walletSaid' | 'words'> = { Rejected: 'walletSaid', PermissionRejected: 'walletSaid', Disconnected: 'walletSaid', InvalidRequest: 'walletSaid', InsufficientFunds: 'words', InternalError: 'words' };

const BY_CODE = new Map(Object.entries(SDK_ERRORS).flatMap(([, r]) => (r.codes ?? []).map((c) => [c, r] as const)));
/** The last part of a name: "(FiberFailure) @midnightntwrk/x/y/ValidationFetchError", "Wallet.Sync". */
const short = (n: unknown): string | undefined => (typeof n === 'string' ? n.replace(/^\(FiberFailure\) /, '').split('/').pop()!.replace(/^Wallet\./, '') : undefined);
const rowOf = (n: unknown): Row | undefined => { const k = short(n); return k !== undefined && Object.hasOwn(SDK_ERRORS, k) ? SDK_ERRORS[k] : undefined; };
/** A name of the table inside a text: what the ledger or a connector made words of. */
const inWords = (t: string): string | undefined => /(?:returned an error: |^\(FiberFailure\) |\bWallet\.)([A-Za-z]+)\b/.exec(t)?.[1] ?? /\b([A-Z][A-Za-z0-9]+Error): /.exec(t)?.[1];

/** What one error of the packages means (not its causes); undefined: it is none of theirs. */
export function meansOf(e: Facts & { _tag?: unknown }): Means | undefined {
  const r = (typeof e.code === 'string' ? BY_CODE.get(e.code) : undefined) ?? rowOf(e.name) ?? rowOf(e._tag) ?? rowOf(inWords(text(e)));
  return r === undefined ? undefined : typeof r.means === 'function' ? r.means(e) : r.means;
}
/** What a person or the app's team may be told of an error: its name or code, never its words (V-I16). The first one, from the outside in, that says something. */
export function nameOfError(e: unknown): string | undefined {
  const ok = (n: unknown) => { const k = short(n); return k !== undefined && /^[A-Za-z][A-Za-z0-9_-]{1,63}$/.test(k) && !/^(Error|NotSentError|TypeError|ProviderFailedError|BackupFirstError|Fail|Die|Sequential|Parallel)$/.test(k) ? k : undefined; };
  let weak: string | undefined;
  for (const x of causesOf(e) as ({ name?: unknown; _tag?: unknown; code?: unknown; message?: unknown } | null | undefined)[]) {
    if (!x || typeof x !== 'object') continue;
    const n = ok(x.name) ?? ok(x._tag) ?? ok(x.code) ?? (typeof x.message === 'string' ? ok(inWords(x.message)) : undefined); if (n !== undefined) return n;
    if (weak === undefined && (x.name === 'TypeError' || x.name === 'ProviderFailedError')) weak = x.name;
  }
  return weak;
}
