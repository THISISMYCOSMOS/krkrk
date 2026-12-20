// 5.4 this device's private state for one account and contract: read-only, writes nothing (MASTER-PLAN C2 ⑥).
import type { Role } from './types.ts';

export const DEVICE_STATES = ['vault-locked', 'present', 'absent', 'unreadable', 'recovering', 'foreign-network'] as const;
export type DeviceState = typeof DEVICE_STATES[number];
export type DeviceActionId = 'enter-password' | 'reenter-password' | 'open-original-device' | 'import-backup' | 'archive' | 'rebase-network';

/** What the app read (vault.meta, vault.network(), environment(), guard.pending()). */
export interface DeviceFacts {
  unlocked: boolean;
  /** Level decryption or read failed. */
  readFailed?: boolean;
  /** vault meta: present (state there), absent (no meta), tombstone (delete mark). */
  meta?: 'present' | 'absent' | 'tombstone';
  /** The journal holds an entry for this key: the call screen (5.1) speaks. */
  pendingEntry?: boolean;
  /** 1.6.2: the network was restarted / is another one. */
  foreignNetwork?: boolean;
}

export function deviceState(f: DeviceFacts): DeviceState {
  if (!f.unlocked) return 'vault-locked';
  if (f.readFailed) return 'unreadable';
  if (f.foreignNetwork) return 'foreign-network';
  if (f.pendingEntry) return 'recovering';
  return f.meta === 'present' ? 'present' : 'absent';
}

/**
 * absent: open it on the original device or import a backup. Never offer to vote again / make a new value
 * (CONTRACTS 5.4, MASTER-PLAN C2 ⑥): there is deliberately no 'call' here.
 */
export const DEVICE_ACTIONS: Readonly<Record<DeviceState, { user: readonly DeviceActionId[]; operator: readonly DeviceActionId[] }>> = {
  'vault-locked': { user: ['enter-password'], operator: [] },
  present: { user: [], operator: [] },
  absent: { user: ['open-original-device', 'import-backup'], operator: [] },
  unreadable: { user: ['reenter-password'], operator: [] },
  recovering: { user: [], operator: [] },
  'foreign-network': { user: [], operator: ['archive', 'rebase-network'] },
};

export function deviceActions(s: DeviceState, role: Role = 'user'): DeviceActionId[] {
  const r = DEVICE_ACTIONS[s];
  return role === 'operator' ? [...r.user, ...r.operator] : [...r.user];
}
