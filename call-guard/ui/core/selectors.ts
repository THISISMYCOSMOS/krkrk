// Read-only views of the models: what to show and which buttons exist. Pure.
import { text, type Lang } from './copy.ts';
import { ACTIONS, TWO_STEP, type Visible } from './table.ts';
import { CLOSE_WARNING_STATES, RETRY_STATES, type CallActionId, type CallModel, type Role } from './types.ts';
import { rowView, type ImportModel } from './import.ts';
import { deviceActions, deviceState, type DeviceFacts } from './device.ts';

export interface ActionView { id: CallActionId; label: string; operatorOnly: boolean; twoStep: boolean; choices?: readonly ('store' | 'drop' | 'set')[] }
export interface CallView {
  state: CallModel['state'];
  copyKey: string;
  message: string;
  operatorMessage?: string;
  visible: Visible;
  actions: ActionView[];
  /** Display only (0.8): approximate ms left until the chain can settle it. */
  remainingMs?: number;
  countdown?: string;
  feeNote?: string;
  /** Two-step operator action waiting for its second click. */
  confirming?: { action: 'resolve' | 'discard'; message: string; cancelLabel: string; /** 'drop' over a landed call: the message says it landed and recommends 'store'. */ landed?: boolean; recommendLabel?: string };
}

export const copyKey = (m: CallModel) => (m.reason ? `${m.state}.${m.reason}` : m.state);

/** Actions the screen may offer. The reducer refuses anything not listed here (same table). */
export function callActions(m: CallModel, role: Role = 'user'): CallActionId[] {
  const row = ACTIONS[m.state];
  let ids: CallActionId[] = [...row.user, ...(role === 'operator' ? row.operator : [])];
  if (m.importBlocking) ids = ids.filter((a) => a !== 'call' && a !== 'retry');
  // resolve needs the full seen (I32); without it (a call outside the guard, 5.5) there is nothing to decide here
  if (!(m.seen && typeof m.seen.id === 'string' && typeof m.seen.storedHash === 'string')) ids = ids.filter((a) => a !== 'resolve');
  return ids;
}

/** Remaining time: chain-based settlesAfter - chainTime when both exist, else retryAfterMs; minus device time since it arrived. */
export function remainingMs(m: CallModel, nowMs?: number): number | undefined {
  let base: number | undefined;
  if (m.settlesAfter && m.chainTime) {
    const d = Date.parse(m.settlesAfter) - Date.parse(m.chainTime);
    if (Number.isFinite(d)) base = d;
  }
  if (base === undefined && typeof m.retryAfterMs === 'number') base = m.retryAfterMs;
  if (base === undefined) return undefined;
  const elapsed = nowMs !== undefined && m.at !== undefined ? Math.max(0, nowMs - m.at) : 0;
  return Math.max(0, base - elapsed);
}

export function callView(m: CallModel, o: { role?: Role; lang?: Lang; nowMs?: number } = {}): CallView {
  const lang = o.lang ?? 'ko'; const role = o.role ?? 'user';
  const row = ACTIONS[m.state];
  const key = copyKey(m);
  const v: CallView = {
    state: m.state, copyKey: key, message: text(lang, key), visible: row.visible,
    actions: callActions(m, role).map((id) => ({
      id, label: text(lang, id === 'resolve' ? 'action.resolve.store' : `action.${id}`), operatorOnly: !row.user.includes(id), twoStep: TWO_STEP.includes(id),
      ...(id === 'resolve' ? { choices: ['store', 'drop', 'set'] as const } : {}),
    })),
  };
  if (role === 'operator' && row.visible.operatorPanel) v.operatorMessage = text(lang, `operator.${key}`);
  if (row.visible.countdown) {
    const r = remainingMs(m, o.nowMs);
    if (r !== undefined) { v.remainingMs = r; v.countdown = r < 60_000 ? text(lang, 'countdown.soon') : text(lang, 'countdown.minutes', { n: Math.ceil(r / 60_000) }); }
  }
  if (row.visible.feeNote) v.feeNote = text(lang, 'fee-note');
  if (m.confirm && role === 'operator') v.confirming = m.confirm.landed
    ? { action: m.confirm.action, message: text(lang, 'operator.confirm.drop-landed'), cancelLabel: text(lang, 'action.cancel'), landed: true, recommendLabel: text(lang, 'action.resolve.store') }
    : { action: m.confirm.action, message: text(lang, 'operator.confirm'), cancelLabel: text(lang, 'action.cancel') };
  return v;
}

/** I35: is "다시 하기" on screen? Only in not-sent / dropped (the property test checks it never shows elsewhere). */
export const showsRetry = (m: CallModel, role: Role = 'operator') => callActions(m, role).includes('retry');
export const retryAllowedState = (m: CallModel) => RETRY_STATES.includes(m.state);

/**
 * 5.1.1: warn before closing only while a call is submitting / waiting, or (D-7, MASTER-PLAN C10) while the app says a
 * deploy is running. Returns the copy key, or undefined.
 */
export function closeWarning(models: readonly CallModel[], o: { deploying?: boolean } = {}): 'close-warning' | 'close-warning.deploy' | undefined {
  if (models.some((m) => CLOSE_WARNING_STATES.includes(m.state))) return 'close-warning';
  if (o.deploying) return 'close-warning.deploy';
  return undefined;
}

export function importView(m: ImportModel, o: { role?: Role; lang?: Lang } = {}) {
  const lang = o.lang ?? 'ko'; const role = o.role ?? 'user';
  return {
    state: m.state,
    message: text(lang, m.reason ? `${m.state}.${m.reason}` : m.state),
    blocksCalls: m.state === 'import-applying',
    /** The two-step choice waiting for its second click (operator only). */
    confirming: role === 'operator' && m.confirm ? { key: m.confirm.key, action: m.confirm.action, message: text(lang, 'operator.confirm'), cancelLabel: text(lang, 'action.cancel') } : undefined,
    rows: m.rows.map((r) => {
      const rv = rowView(r);
      return { key: r.key, verdict: r.verdict, screen: rv.screen, message: text(lang, rv.copyKey), callState: rv.callState,
        actions: [...rv.user, ...(role === 'operator' ? rv.operator : [])].map((id) => ({ id, label: text(lang, `action.${id}`), operatorOnly: !rv.user.includes(id) })),
        choice: r.key ? m.choices[r.key] : undefined };
    }),
  };
}

export function deviceView(f: DeviceFacts, o: { role?: Role; lang?: Lang } = {}) {
  const lang = o.lang ?? 'ko';
  const s = deviceState(f);
  return { state: s, message: text(lang, s), actions: deviceActions(s, o.role).map((id) => ({ id, label: text(lang, `action.${id}`) })) };
}
