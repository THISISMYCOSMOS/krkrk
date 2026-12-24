// I55: a circuit's return value, kept with its journal entry so that a call cut off before its press ended can still give it.
// Private data like the next private state: only inside the (encrypted) journal and in what GuardReturn.circuitResult() hands
// the app for a result it holds; never in EntryInfo, events, errors, the support bundle or a log.
import { assertJournalable, decode, encode, JournalValueError } from './codec.ts';

/** As journaled. {}: it returned nothing (undefined). lost: the journal cannot carry the value: where and what kind, never the value or a key name. */
export interface RecordedResult { value?: unknown; lost?: string }

/**
 * What guard.circuitResult(r) says. known: the value as the circuit returned it (a copy). Otherwise why not, never a guess:
 * 'not-recorded' (journaled by 0.1.1-rc3 or earlier, by open() without `result`, or not a result of this guard),
 * 'not-encodable' (the journal cannot carry it exactly, I26; `detail` says where), 'not-stored' (the call is not known to
 * have landed with its private state stored, so there is no result yet, or none at all).
 */
export type CircuitResult = { known: true; value: unknown } | { known: false; why: 'not-recorded' | 'not-encodable' | 'not-stored'; detail: string };

/** I55: never throws: whatever the circuit returned, the call goes. */
export function recordResult(value: unknown): RecordedResult {
  if (value === undefined) return {};
  try { assertJournalable(value, 'result'); return { value: decode(encode(value)) }; }
  catch (err) { return { lost: err instanceof JournalValueError ? `${err.path} is ${err.kind}` : 'it cannot be read' }; }
}
/** A recorded result from outside (open(), a backup): taken over if it is one, else said to be lost. */
export function takeResult(r: unknown): RecordedResult {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return { lost: 'it was not carried as { value } or { lost }' };
  const x = r as RecordedResult;
  return x.lost !== undefined ? { lost: String(x.lost).slice(0, 200) } : recordResult(x.value);
}
/** The journaled one, as handed out: a copy, so nothing the caller holds aliases the journal's (I25). */
export function givenResult(r: RecordedResult | undefined): CircuitResult {
  if (!r || typeof r !== 'object') return { known: false, why: 'not-recorded', detail: 'the journal entry of this call has no return value (written by call-guard 0.1.1-rc3 or earlier, or by open() without one)' };
  if (r.lost !== undefined) return { known: false, why: 'not-encodable', detail: `the journal cannot carry the return value exactly: ${r.lost}` };
  return { known: true, value: r.value === undefined ? undefined : decode(encode(r.value)) };
}
