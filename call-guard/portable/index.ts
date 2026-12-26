// call-guard portable (MASTER-PLAN C6, CONTRACTS 2-3): backup export / import of private states as an envelope around
// the official PrivateStateExport, with points (generation, lineage), pending journal entries and the network anchor.
// No crypto of its own: inside the official export, outside call-guard/seal (envelope v3). Moving mode is not here.
export { exportBackup, requestKey, type ExportOptions, type ExportResult } from './export.ts';
export { inspectBackup, importBackup, type ImportContext, type ImportChoice, type ImportReport, type ImportRow, type ImportEvent, type Verdict, type GuardLike, type DeviceEntry, type PointView, type ImportWhy } from './import.ts';
export { relation, type Relation } from './relation.ts';
export { indexerAnchor, type AnchorReader, type AnchorRead } from './anchor.ts';
export { fromVault, type VaultPort, type Vault13, type PortMeta, type Point, type Slot, type Expect, type PortNetwork } from './vault-port.ts';
export { H, FORMAT, VERSION, DEPLOYMENT, NO_STATE_ID, hasNoState, isDeploymentState, type DeploymentState, type BackupFile, type BackupPayload, type KeyPoint, type SigningPoint, type NetworkIdentity, type Anchor, type Writer } from './format.ts';
export { openBox } from './inner.ts';
export { stagingCounters, passwordOk } from './staging.ts';
export { keyring, newBackupKey, type BackupKey, type Keys } from './official.ts';
export { ExportOfflineError, ImportOfflineError, StaleImportChoiceError, BackupExportError, BackupIncompleteError, PortRaceError, PortableConfigError } from './errors.ts';
