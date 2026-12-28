// The devnet plan of docs/gate3 (sealed there), with the name of this version's arm. Apart from ./t3-devnet.ts so that reading it starts no wallet.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { PlanLine } from '../../lab/t3/analyze.ts';
export const PLAN = path.join(import.meta.dirname, '../logs/gate3-T3-R4/devnet-plan.jsonl');
/** The lines of one cell, or of all of them. */
export const planLines = (cell?: string): PlanLine[] => readFileSync(PLAN, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as PlanLine).filter((l) => !cell || l.cell === cell).map((l) => ({ ...l, subject: l.subject === 'cg-start' ? 'cg-start-020' : l.subject }));
