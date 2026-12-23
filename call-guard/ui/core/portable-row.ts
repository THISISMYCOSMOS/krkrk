// portable (call-guard/portable/import.ts) report row -> the row shape the import reducer reads. Pure.
import { OUTCOMES } from './classify.ts';
import type { ImportRow } from './import.ts';
import type { Outcome } from './types.ts';

/** The fields of a call-guard/portable ImportRow (portable/import.ts) this screen reads. Structural: no import of portable. */
export interface PortableRow {
  key?: string;
  verdict: ImportRow['verdict'];
  seen?: { generation: number; stateHash: string } | null;
  device?: { generation: number; stateHash: string } | null;
  outcome?: string;
  needs?: 'allowDelete' | 'allowRollback' | 'take';
  sourceMayContinue?: true;
  detail: string;
}

/**
 * portable row -> ui/core row. `network` (a whole-file foreign verdict caused by the network, not the account) is read
 * from portable's developer `detail`: portable's ImportRow has no structured field for it (ImportReport.network is the
 * backup's network, and the verdict alone does not say which side differed), so the regex stays until portable adds one.
 */
export function fromPortableRow(r: PortableRow): ImportRow {
  const out: ImportRow = { verdict: r.verdict };
  if (r.key !== undefined) out.key = r.key;
  const d = r.seen ?? r.device;
  if (d) out.device = { generation: d.generation, stateHash: d.stateHash };
  if (r.sourceMayContinue) out.sourceMayContinue = true;
  if (r.needs === 'allowDelete') out.tombstone = true;
  if (r.verdict === 'carried' && typeof r.outcome === 'string' && (OUTCOMES as readonly string[]).includes(r.outcome)) out.outcome = { outcome: r.outcome as Outcome };
  if (r.verdict === 'foreign' && /network/i.test(r.detail)) out.network = true;
  if (r.outcome === 'written' && r.verdict !== 'carried') out.result = 'written';
  if (r.outcome === 'not-written' || r.outcome === 'undone' || r.outcome === 'undo-failed' || r.outcome === 'race' || r.outcome === 'error') out.result = r.outcome;
  return out;
}
