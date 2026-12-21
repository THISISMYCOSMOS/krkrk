// flow: one verdict per error or guard result: "다시 해도 됨 / 기다림 / 사람이 정함" (FINAL-PLAN 3 ②, MASTER-PLAN C7).
//
// The input table is CONTRACTS 5.5 and 5.1, read by ui/core/classify.ts (shared with the ui lane, not copied): by
// registered `code` / `name` and call-guard's registry mark, never `instanceof`, because one bundle may hold two copies
// of call-guard or of midnight-js. This file only maps the ui target (state, reason) onto a flow verdict and adds the
// one rule flow exists for:
//
//   I35: `retry` (send again) is given ONLY for call-guard's own "not sent" (wasNotSent / NotSentError) and for a
//   `dropped` the guard proved from the chain. Everything else that may have reached the node waits for reconcile()
//   (a FailEntirely is pending until TTL + margin, CONTRACTS 5.1.1) or goes to a person.
//
// No I/O. Only types from call-guard's public entry.
import { fromError, fromOutcome, type Target } from '../ui/core/classify.ts';
import { RETRY_STATES, type CallState } from '../ui/core/types.ts';
import type { SettleResult, Outcome } from '../src/browser.ts';
import { ROWS, STATE_VERDICTS } from './table.ts';

export type Verdict = 'done' | 'retry' | 'wait' | 'human';

export interface Decision {
  verdict: Verdict;
  /** The row of flow/table.ts this decision came from: `state` or `state.reason` (the ui copy key). */
  row: string;
  /** The ui screen state (CONTRACTS 5.1) the same input gives. */
  state: CallState;
  reason?: string;
  /** For wait: when to ask reconcile() again (guard's retryAfterMs; absent: flow's default). */
  retryAfterMs?: number;
  /** The journal entry the input was about, when it named one. */
  entryId?: string;
  /** For conflict / undecidable: what resolve(key, action, seen) needs (I32). */
  seen?: { id?: string; storedHash?: string };
}

/** Verdict per row (flow/table.ts ROWS, the F3 table). The `state.reason` row wins over the state's fallback. */
export const VERDICTS: Readonly<Record<string, Verdict>> = Object.fromEntries(ROWS.map((r) => [r.row, r.verdict]));

function decisionOf(t: Target): Decision {
  const row = t.reason !== undefined && `${t.state}.${t.reason}` in VERDICTS ? `${t.state}.${t.reason}` : t.state;
  const verdict = VERDICTS[row] ?? STATE_VERDICTS[t.state];
  if (!verdict) throw new Error(`flow: no verdict for ui state "${row}" (flow/table.ts is out of date with ui/core)`);
  // I35 (the one rule): only a state with no chain effect may be sent again.
  if (verdict === 'retry' && !RETRY_STATES.includes(t.state)) throw new Error(`flow: "${row}" may have reached the chain; retry refused (I35)`);
  const d: Decision = { verdict, row, state: t.state };
  if (t.reason !== undefined) d.reason = t.reason;
  if (t.retryAfterMs !== undefined) d.retryAfterMs = t.retryAfterMs;
  if (t.entryId !== undefined) d.entryId = t.entryId;
  if (t.seen) d.seen = { ...t.seen };
  return d;
}

/** Any error from callTx, resolve()/discard(), or an official midnight-js call (CONTRACTS 5.5 order: guard first). */
export function classifyError(e: unknown): Decision { return decisionOf(fromError(e)); }

/** A guard result: a reconcile() row, a 'settled' event, PendingCallError.settled. */
export function classifyResult(r: Pick<SettleResult, 'outcome'> & Partial<SettleResult>): Decision {
  return decisionOf(fromOutcome(r as { outcome: Outcome }));
}
