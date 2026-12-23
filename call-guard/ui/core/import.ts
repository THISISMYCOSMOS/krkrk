// 5.2 import flow and the verdict -> screen mapping. Pure. portable's inspectBackup/importBackup run as effects.
import { fromOutcome } from './classify.ts';
import { ACTIONS } from './table.ts';
import type { CallState, Outcome, Role, Step } from './types.ts';

export const IMPORT_STATES = ['import-idle', 'import-reading', 'import-review', 'import-applying', 'import-done', 'import-error'] as const;
export type ImportState = typeof IMPORT_STATES[number];

/** 3.3: the ten verdicts. */
export const VERDICTS = ['unreadable', 'foreign', 'busy', 'same', 'fresh', 'newer', 'older', 'diverged', 'unknown', 'carried'] as const;
export type Verdict = typeof VERDICTS[number];

/** 5.2.1: what the user sees per verdict, six screens (busy and foreign share one). */
export const IMPORT_SCREENS = ['ok', 'carried', 'older', 'choose', 'blocked', 'unreadable'] as const;
export type ImportScreen = typeof IMPORT_SCREENS[number];

export type ImportActionId =
  | 'pick' | 'apply' | 'reset' | 'reenter-password'
  | 'allow-rollback' | 'take-backup' | 'allow-delete'
  /** Take back an earlier choice: the row keeps the device value again (what it does with no choice at all). */
  | 'keep-device'
  /** Back out of the first click of a two-step choice. */
  | 'cancel';

/** The device value a choice was made on (CONTRACTS 3.3.1 / FABLE must-fix 5: { generation, stateHash }). */
export interface ImportSeen { generation: number; stateHash: string }

/** One row of inspectBackup / importBackup (3.1), as far as the screen needs it. */
export interface ImportRow {
  key?: string; // absent for a whole-file unreadable / foreign line (FABLE recommendation 8)
  verdict: Verdict;
  device?: { generation: number; stateHash: string };
  sourceMayContinue?: boolean;
  /** FABLE must-fix 4-3: the backup holds a delete mark for a key that has state here: allowDelete needed. */
  tombstone?: boolean;
  /** carried: the guard's result for the carried entry (3.7). */
  outcome?: { outcome: Outcome; storedHash?: string; entry?: { id?: string } };
  /** foreign because of the network (restarted / other network) rather than the account. */
  network?: boolean;
  /**
   * importBackup only (portable N3, all or nothing): 'not-written' (another key failed first), 'undone' (written, then
   * put back because another key failed), 'undo-failed' (written and could not be put back). The row then says that,
   * not its verdict. 'race' (the device changed after the verdict) and 'error' (it could not be read again or written):
   * nothing was written for this key. 'written': the key now holds what the backup says (any verdict but carried).
   */
  result?: 'written' | 'not-written' | 'undone' | 'undo-failed' | 'race' | 'error';
}

export type ImportChoice =
  | { allowRollback: true; reason: string; seen: ImportSeen }
  | { take: 'backup'; seen: ImportSeen }
  | { allowDelete: true; seen: ImportSeen };

export interface ImportModel {
  state: ImportState;
  rows: readonly ImportRow[];
  choices: Readonly<Record<string, ImportChoice>>;
  reason?: string;
  confirm?: { key: string; action: ImportActionId; seen: ImportSeen };
}

export type ImportInput =
  | { type: 'inspected'; rows: readonly ImportRow[] }
  | { type: 'inspectFailed'; error: unknown }
  /** applied: portable's ImportReport.applied ('partial' / 'none' change the done line; 'all' or absent: the plain one). */
  | { type: 'applied'; rows: readonly ImportRow[]; applied?: 'all' | 'none' | 'partial' }
  | { type: 'applyFailed'; error: unknown }
  | { type: 'user'; action: ImportActionId; role?: Role; key?: string; seen?: ImportSeen; reason?: string; confirm?: boolean };

export type ImportEffect =
  | { kind: 'inspect' }
  | { kind: 'importBackup'; choices: Record<string, ImportChoice> }
  | { kind: 'reconcile'; key: string }
  | { kind: 'askPassword' };

export interface RowView { screen: ImportScreen; user: readonly ImportActionId[]; operator: readonly ImportActionId[]; copyKey: string; callState?: CallState }

/**
 * 5.2 verdict -> screen -> actions. Nothing here asks a question to go on: with no choice, importBackup writes only what
 * loses nothing (fresh, newer) and keeps the device value everywhere else (older, diverged, unknown, a delete mark), and
 * the row says so. `operator` holds the ways to overwrite or delete the device value: behind "자세히", two steps.
 */
export function rowView(r: ImportRow): RowView {
  if (r.result) return { screen: r.result === 'undo-failed' ? 'blocked' : 'ok', user: [], operator: [], copyKey: `import.result.${r.result}` };
  switch (r.verdict) {
    case 'fresh': case 'newer': case 'same': {
      const del = r.verdict === 'newer' && r.tombstone && r.device !== undefined;
      return { screen: 'ok', user: [], operator: del ? ['allow-delete'] : [], copyKey: del ? 'import.ok.delete' : r.verdict === 'same' ? 'import.same' : r.sourceMayContinue ? 'import.ok.source-may-continue' : 'import.ok' };
    }
    case 'carried': {
      const t = r.outcome ? fromOutcome(r.outcome) : { state: 'checking' as CallState };
      return { screen: 'carried', user: ACTIONS[t.state].user.filter((a) => a === 'recheck') as never[], operator: [], copyKey: 'import.carried', callState: t.state };
    }
    case 'older': return { screen: 'older', user: [], operator: ['allow-rollback'], copyKey: 'import.older' };
    case 'diverged': case 'unknown': return { screen: 'choose', user: [], operator: ['take-backup'], copyKey: `import.${r.verdict}` };
    case 'busy': return { screen: 'blocked', user: [], operator: [], copyKey: 'import.busy' };
    case 'foreign': return { screen: 'blocked', user: [], operator: [], copyKey: r.network ? 'import.foreign.network' : 'import.foreign' };
    case 'unreadable': return { screen: 'unreadable', user: ['reenter-password'], operator: [], copyKey: 'import.unreadable' };
  }
}

export const initialImport = (): ImportModel => ({ state: 'import-idle', rows: [], choices: {} });
const same = (m: ImportModel): Step<ImportModel, ImportEffect> => ({ model: m, effects: [] });
const named = (e: unknown, n: string) => typeof e === 'object' && e !== null && (e as { name?: unknown }).name === n;
const seenEq = (a?: ImportSeen, b?: ImportSeen) => !!a && !!b && a.generation === b.generation && a.stateHash === b.stateHash;
const rowSeen = (r?: ImportRow): ImportSeen | undefined => (r?.device ? { generation: r.device.generation, stateHash: r.device.stateHash } : undefined);
/** Will "가져오기" write this row? (portable importBackup: fresh, newer without a delete mark, carried, or a choice made.) */
export const willWrite = (m: ImportModel, r: ImportRow) => !r.result && (r.verdict === 'fresh' || r.verdict === 'carried' || (r.verdict === 'newer' && !(r.tombstone && r.device)) || (r.key !== undefined && m.choices[r.key] !== undefined));
/** 5.2: calls are blocked while a backup is being written. */
export const blocksCalls = (m: ImportModel) => m.state === 'import-applying';

const CHOICE_ACTIONS: readonly ImportActionId[] = ['allow-rollback', 'take-backup', 'allow-delete'];

export function stepImport(m: ImportModel, input: ImportInput): Step<ImportModel, ImportEffect> {
  switch (input.type) {
    // busy rows: look at their open call right away (what the watch does anyway), nobody has to press for it
    case 'inspected': return m.state === 'import-reading'
      ? { model: { state: 'import-review', rows: input.rows, choices: {} }, effects: input.rows.flatMap((r) => (r.verdict === 'busy' && r.key !== undefined ? [{ kind: 'reconcile' as const, key: r.key }] : [])) }
      : same(m);
    case 'inspectFailed':
      return m.state === 'import-reading' ? same({ state: 'import-error', rows: [], choices: {}, reason: named(input.error, 'ImportOfflineError') ? 'offline' : 'generic' }) : same(m);
    case 'applied': return m.state === 'import-applying' ? same({ state: 'import-done', rows: input.rows, choices: {}, ...(input.applied === 'partial' || input.applied === 'none' ? { reason: input.applied } : {}) }) : same(m);
    case 'applyFailed': {
      if (m.state !== 'import-applying') return same(m);
      // 0.10: the device changed after the choice was made: nothing was written; look again, choices are dropped.
      if (named(input.error, 'StaleImportChoiceError')) return { model: { state: 'import-reading', rows: [], choices: {}, reason: 'stale' }, effects: [{ kind: 'inspect' }] };
      return same({ state: 'import-error', rows: m.rows, choices: {}, reason: named(input.error, 'ImportOfflineError') ? 'offline' : 'generic' });
    }
    case 'user': {
      const u = input; const role = u.role ?? 'user';
      if (u.action === 'pick') return ['import-idle', 'import-done', 'import-error'].includes(m.state) ? { model: { state: 'import-reading', rows: [], choices: {} }, effects: [{ kind: 'inspect' }] } : same(m);
      if (u.action === 'reset') return m.state === 'import-applying' || m.state === 'import-reading' ? same(m) : same(initialImport());
      if (m.state !== 'import-review') return same(m);
      if (u.action === 'cancel') return m.confirm ? same({ ...m, confirm: undefined }) : same(m);
      if (u.action === 'apply') return { model: { ...m, state: 'import-applying', confirm: undefined }, effects: [{ kind: 'importBackup', choices: { ...m.choices } }] };
      // A whole-file row (unreadable) has no key: only that row's own password action may address it without one.
      const row = u.key === undefined
        ? (u.action === 'reenter-password' ? m.rows.find((r) => r.key === undefined && r.verdict === 'unreadable') : undefined)
        : m.rows.find((r) => r.key === u.key);
      if (!row) return same(m);
      if (u.action === 'keep-device') { if (role !== 'operator') return same(m); const { [row.key!]: _, ...rest } = m.choices; return same({ ...m, choices: rest, confirm: undefined }); }
      const view = rowView(row);
      const allowed = view.user.includes(u.action) || (role === 'operator' && view.operator.includes(u.action));
      if (!allowed) return same(m);
      if (u.action === 'reenter-password') return { model: initialImport(), effects: [{ kind: 'askPassword' }] };
      if (!CHOICE_ACTIONS.includes(u.action)) return same(m);
      // stale screen: the seen shown is not the row's current device value: nothing is chosen, read the file again
      if (!seenEq(rowSeen(row), u.seen)) return { model: { state: 'import-reading', rows: [], choices: {}, reason: 'stale' }, effects: [{ kind: 'inspect' }] };
      if (!u.confirm) return same({ ...m, confirm: { key: row.key!, action: u.action, seen: u.seen! } });
      const c = m.confirm;
      if (!c || c.key !== row.key || c.action !== u.action || !seenEq(c.seen, u.seen)) return same(m);
      if (u.action === 'allow-rollback' && !u.reason) return same(m);
      const seen = rowSeen(row)!;
      const choice: ImportChoice = u.action === 'allow-rollback' ? { allowRollback: true, reason: u.reason!, seen }
        : u.action === 'allow-delete' ? { allowDelete: true, seen }
        : { take: 'backup', seen };
      return same({ ...m, choices: { ...m.choices, [row.key!]: choice }, confirm: undefined });
    }
  }
}
