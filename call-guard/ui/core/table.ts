// The U1 table: state -> what is visible -> which actions are allowed (CONTRACTS 5.1 with FABLE-REVIEW-CONTRACTS
// must-fix 6; 5.2; 5.4). Selectors and the reducer both read it, so the screen cannot offer what the reducer refuses.
// One recommended action per state (`user`, always the one that loses nothing). `operator` actions can lose a value: a
// screen puts them behind "자세히", never next to the recommended one.
import type { CallActionId, CallState } from './types.ts';

export interface Visible {
  /** Something is running; no button. */
  spinner: boolean;
  /** Remaining time until the chain can settle it (from settlesAfter - chainTime, or "약" retryAfterMs). */
  countdown: boolean;
  /** "대기 중에는 지갑의 수수료 예약도 … 묶일 수 있어요" (MASTER-PLAN C10). */
  feeNote: boolean;
  /** 5.1.1: closing the tab warns. */
  closeWarning: boolean;
  /** The operator panel has something for this state. */
  operatorPanel: boolean;
}
export interface Row { visible: Visible; user: readonly CallActionId[]; operator: readonly CallActionId[] }

const v = (o: Partial<Visible> = {}): Visible => ({ spinner: false, countdown: false, feeNote: false, closeWarning: false, operatorPanel: false, ...o });

export const ACTIONS: Readonly<Record<CallState, Row>> = {
  idle:             { visible: v(), user: ['call'], operator: [] },
  checking:         { visible: v({ spinner: true }), user: [], operator: [] },
  working:          { visible: v({ spinner: true }), user: [], operator: [] },
  submitting:       { visible: v({ spinner: true, closeWarning: true }), user: [], operator: [] },
  waiting:          { visible: v({ spinner: true, closeWarning: true, feeNote: true }), user: [], operator: [] },
  done:             { visible: v(), user: ['confirm'], operator: [] },
  'not-sent':       { visible: v(), user: ['retry'], operator: [] },
  dropped:          { visible: v(), user: ['retry'], operator: [] },
  pending:          { visible: v({ countdown: true, feeNote: true }), user: [], operator: [] }, // waits; watch() asks again
  offline:          { visible: v(), user: ['recheck'], operator: [] },
  'needs-decision': { visible: v({ operatorPanel: true }), user: ['doctor-bundle'], operator: ['resolve'] },
  busy:             { visible: v({ spinner: true }), user: [], operator: [] },
  locked:           { visible: v({ operatorPanel: true }), user: ['reenter-password'], operator: ['discard'] },
  foreign:          { visible: v({ operatorPanel: true }), user: ['switch-account'], operator: ['discard'] },
  halted:           { visible: v(), user: ['doctor-bundle'], operator: [] },
};

/** Two-step operator actions (5.2.2): irreversible. */
export const TWO_STEP: readonly CallActionId[] = ['resolve', 'discard'];
