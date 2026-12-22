// ui/core: framework-free screen state for call-guard (CONTRACTS 5, MASTER-PLAN C10). No DOM, no framework, no I/O.
// Only `import type` from call-guard's public entry: the reducer reads results and errors by shape, so two copies of the
// package in one bundle (or the browser entry) work the same.
import type { GuardEvent, SettleResult, JournalState, Outcome } from '../../src/index.ts';

export type { GuardEvent, SettleResult, JournalState, Outcome };

/**
 * 5.1 call states, one per key. CONTRACTS 2판 had 16; FABLE-REVIEW-CONTRACTS must-fix 6 removed `failed`
 * (FailEntirely stays `pending` until TTL + margin, then `dropped`), so 15.
 */
export const CALL_STATES = [
  'idle', 'checking', 'working', 'submitting', 'waiting', 'done', 'not-sent', 'dropped',
  'pending', 'offline', 'needs-decision', 'busy', 'locked', 'foreign', 'halted',
] as const;
export type CallState = typeof CALL_STATES[number];

/** States in which this tab's own callTx is running (the guard holds the key's lock). */
export const IN_FLIGHT: readonly CallState[] = ['working', 'submitting', 'waiting'];
/** I35: the only states whose call is known to have had no chain effect: "다시 하기" lives here and nowhere else. */
export const RETRY_STATES: readonly CallState[] = ['not-sent', 'dropped'];
/** 5.1.1 (FABLE must-fix 6): close warning only while the bytes are on their way or waited for. */
export const CLOSE_WARNING_STATES: readonly CallState[] = ['submitting', 'waiting'];
/** States that describe an entry still in the journal: a complete reconcile() without that key ends them. */
export const ENTRY_STATES: readonly CallState[] = ['checking', 'pending', 'offline', 'needs-decision', 'busy', 'locked', 'foreign'];

export type Role = 'user' | 'operator';

export type CallActionId =
  | 'call' | 'retry' | 'confirm' | 'recheck'
  | 'resolve' | 'discard'
  | 'reenter-password' | 'switch-account' | 'doctor-bundle'
  /** Back out of the first click of a two-step action (never in ACTIONS: it is always allowed while a confirmation is pending). */
  | 'cancel';

/** What the person deciding saw (I32 / CONTRACTS 0.10). resolve needs both; discard needs the id (none for an unreadable entry). */
export interface SeenView { id?: string; storedHash?: string }

export type ResolveChoice = 'store' | 'drop' | { set: unknown };

export interface CallModel {
  key: string;
  state: CallState;
  /** Copy sub-key: the screen text is `state.reason` (falls back to `state`). Never the guard's `detail`. */
  reason?: string;
  /** The journal entry this screen is about (EntryInfo.id). */
  entryId?: string;
  /** Phase order of the last accepted event for entryId: 0 asked, 1 journal, 2 beforeSubmit, 3 submitted, 4 settled. */
  rank: number;
  /** Entry ids that reached an end (stored, dropped, resolved, callTx value): their late events are dropped (5.1.4). */
  closed: readonly string[];
  /** I32: what a decision on this screen must carry. Cleared whenever the screen changes to something else. */
  seen?: SeenView;
  retryAfterMs?: number;
  chainTime?: string;
  settlesAfter?: string;
  journal?: JournalState;
  /** Device ms when the time fields arrived (display only, 0.8): the countdown subtracts time since then. */
  at?: number;
  /** First step of a two-step operator action (5.2.2). The second step must repeat it with the same seen. */
  confirm?: { action: 'resolve' | 'discard'; choice?: ResolveChoice; seen: SeenView; /** I32 (다): 'drop' over a landed call (conflict): the confirmation says so and the effect carries allowLanded. */ landed?: true };
  /** 5.2: import-applying blocks the call button. */
  importBlocking: boolean;
  /** 5.5: an official TxFailedError (FailEntirely) sent us to reconcile; if no entry turns up it was a call outside the guard. */
  afterFlowFail?: boolean;
  /** I30 warnings and other operator-only notes (not shown to users, 5.1.2). Bounded. */
  operatorLog: readonly { code: string; detail: string }[];
}

export type CallInput =
  | { type: 'start'; at?: number }
  | { type: 'event'; event: GuardEvent; at?: number }
  /** reconcile() results or watch() onChange. complete: the list covers every entry (default true). */
  | { type: 'reconciled'; results: readonly SettleResult[]; complete?: boolean; at?: number }
  /** callTx resolved (CallResult; its journal may be 'kept' / 'unknown': still done, 5.1.2). */
  | { type: 'callSettled'; value?: unknown; at?: number }
  /** callTx (or an official SDK call, 5.5) threw. */
  | { type: 'callFailed'; error: unknown; at?: number }
  /** resolve() / discard() threw. */
  | { type: 'decisionFailed'; error: unknown; at?: number }
  | { type: 'importApplying'; on: boolean }
  | { type: 'user'; action: CallActionId; role?: Role; seen?: SeenView; choice?: ResolveChoice; confirm?: boolean; reason?: string };

/** What the app does for the reducer. Decisions carry exactly the seen the reducer holds (I32). */
export type CallEffect =
  | { kind: 'callTx'; key: string }
  | { kind: 'reconcile'; key: string }
  | { kind: 'resolve'; key: string; action: ResolveChoice; seen: { id: string; storedHash: string }; /** I32 (다): only 'drop' on a conflict, after the landed confirmation. */ allowLanded?: true }
  | { kind: 'discard'; key: string; opts: { id?: string; reason?: string } }
  /** ACCEPTANCE-RC3 #1: the person confirmed that a refused call landed: guard.acknowledge(key, { id }) (null when gone already). */
  | { kind: 'acknowledge'; key: string; id: string }
  | { kind: 'askPassword'; key: string }
  | { kind: 'switchAccount'; key: string }
  | { kind: 'doctorBundle'; key: string };

export interface Step<M, E> { model: M; effects: E[] }
