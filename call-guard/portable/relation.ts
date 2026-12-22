// The state relation R (CONTRACTS 3.5) between the device's settled meta D (after 1.2.2 / 1.2.5, V-I11) and a backup
// point B. Pure. Rows are tried from the top; 'unknown' is left only for clone traces (3.6).
import { sameHash } from './format.ts';
import type { PortMeta } from './vault-port.ts';

export type Relation = 'same' | 'fresh' | 'newer' | 'older' | 'diverged' | 'unknown';

/** The highest generation of `lineage` in an ancestry (most recent first; a lineage can come back after a rollback). */
const at = (ancestry: PortMeta['ancestry'], lineage: string): number | undefined => {
  let g: number | undefined;
  for (const p of ancestry) if (p.lineage === lineage && (g === undefined || p.generation > g)) g = p.generation;
  return g;
};

export function relation(d: PortMeta | null, b: PortMeta): Relation {
  // REPORT 2026-12-22 §2 사: a put-back tombstone (`undone`) stands for "this device never held the key" (3.3.6 ③)
  if (d === null || (d.tombstone === true && d.undone === true)) return 'fresh';
  if (sameHash(d.stateHash, b.stateHash)) return 'same';
  return position(d, b);
}

/**
 * The rows of R below the hash row: where B stands in D's history by root, lineage and generation alone. Equal hashes
 * say nothing about history (a state can come back, A -> B -> A); a carried call needs this too (3.3 row 10).
 */
export function position(d: PortMeta, b: PortMeta): Exclude<Relation, 'same' | 'fresh'> {
  if (d.root !== b.root) return 'diverged';
  if (d.lineage === b.lineage) return b.generation > d.generation ? 'newer' : b.generation < d.generation ? 'older' : 'unknown';
  const inB = at(b.ancestry, d.lineage);
  if (inB !== undefined) return d.generation <= inB ? 'newer' : 'diverged';
  const inD = at(d.ancestry, b.lineage);
  if (inD !== undefined) return b.generation <= inD ? 'older' : 'diverged';
  if (b.ancestry.some((p) => at(d.ancestry, p.lineage) !== undefined)) return 'diverged';
  return 'unknown';
}
