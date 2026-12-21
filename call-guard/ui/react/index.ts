// call-guard ui/react (MASTER-PLAN C11): a hook over ui/core's reducer and selectors, and four components.
// Rules live in ui/core; this layer only wires a running call-guard (and call-guard/portable) to them.
export { useCallGuard, type UseCallGuardOptions, type CallGuardScreen, type ActOptions } from './useCallGuard.ts';
export { StatusBanner, DecisionDialog, useCloseWarning } from './components.tsx';
export { BackupPanel, type BackupPort } from './BackupPanel.tsx';
export { createCallDriver, createGuardEvents, type CallDriver, type DriverOptions, type GuardPort, type Subscribe } from './driver.ts';
export { createImportDriver, type ImportDriver, type ImportPort } from './import-driver.ts';
export { t } from './copy.ts';
