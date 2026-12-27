// The state relation R (CONTRACTS 3.5) between the device's settled meta D (after 1.2.2 / 1.2.5, V-I11) and a backup
// point B. Pure. Rows are tried from the top; 'unknown' is left only for clone traces (3.6).
import { sameHash, stepHere } from './format.ts';
import type { PortMeta } from './vault-port.ts';

export type Relation = 'same' | 'fresh' | 'newer' | 'older' | 'diverged' | 'unknown';

/** The highest point of `lineage` in an ancestry (most recent first; a lineage can come back after a rollback). */
const at = (ancestry: PortMeta['ancestry'], lineage: string): PortMeta['ancestry'][number] | undefined => {
  let at: PortMeta['ancestry'][number] | undefined;
  for (const p of ancestry) if (p.lineage === lineage && (at === undefined || p.generation > at.generation)) at = p;
  return at;
};
/**
 * m is still on the way the other one took from its point p of this lineage: at p or before it, or one step after it by the very request the other
 * one left p with (I167): two devices that settled the same request from the same state did not part, whoever goes on after it. An equal value
 * alone is not enough: two requests can lead to it.
 */
const along = (m: PortMeta, p: PortMeta['ancestry'][number]): boolean => m.generation <= p.generation || (p.to !== undefined && m.generation === p.generation + 1 && stepHere(m) === p.to);
/** The other way round: x left p by one request and stayed there, and m, which went on from p, settled that request too, at that step. */
const passed = (m: PortMeta, x: PortMeta, p: PortMeta['ancestry'][number]): boolean => p.to !== undefined && x.generation === p.generation + 1 && !!m.past?.includes(`${x.generation} ${p.to}`);

/**
 * m came through the very step x stands on (the number of the point and the request that led to it: no other request has its id), so m is x's point or a later
 * one, whichever device wrote it down and however many such steps lie between the two and the point their lineages parted at (I271).
 */
const through = (m: PortMeta, x: PortMeta): boolean => { const by = stepHere(x); return by !== undefined && !!m.past?.includes(`${x.generation} ${by}`); };
/** Both stand on the same step of the same request: one point, although each device wrote it into a lineage of its own (I271). */
export const oneStep = (d: PortMeta, b: PortMeta): boolean => d.root === b.root && d.generation === b.generation && stepHere(d) !== undefined && stepHere(d) === stepHere(b);

/**
 * V-I23: one lineage is written by one store, but a store can be copied whole (a browser profile). Then the later one of the two does not have, at the
 * place of the earlier one, the step that one was made by. Only where both say it: the first value of a store, and more than 16 steps between them, say nothing.
 */
const forked = (x: PortMeta, y: PortMeta): boolean => {
  const [a, b] = x.generation <= y.generation ? [x, y] : [y, x], by = stepHere(a); if (by === undefined) return false;
  if (a.generation === b.generation) return stepHere(b) !== undefined && stepHere(b) !== by;
  const there = b.past?.find((p) => p.startsWith(`${a.generation} `)); return there !== undefined && there !== `${a.generation} ${by}`;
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
  if (d.lineage === b.lineage && forked(d, b)) return 'diverged';
  if (d.lineage === b.lineage) return b.generation > d.generation ? 'newer' : b.generation < d.generation ? 'older' : 'unknown';
  if (through(b, d)) return 'newer'; if (through(d, b)) return 'older';
  const inB = at(b.ancestry, d.lineage);
  if (inB !== undefined) return along(d, inB) ? 'newer' : passed(d, b, inB) ? 'older' : 'diverged';
  const inD = at(d.ancestry, b.lineage);
  if (inD !== undefined) return along(b, inD) ? 'older' : passed(b, d, inD) ? 'newer' : 'diverged';
  for (const { lineage } of b.ancestry) {
    const ofD = at(d.ancestry, lineage), ofB = at(b.ancestry, lineage)!; if (ofD === undefined) continue;
    // both left it: at the same point, and one of them is no further than the first step they share?
    if (ofD.generation === ofB.generation) { if (along(d, ofB)) return 'newer'; if (along(b, ofD)) return 'older'; }
    return passed(b, d, ofD) ? 'newer' : passed(d, b, ofB) ? 'older' : 'diverged';
  }
  return 'unknown';
}
