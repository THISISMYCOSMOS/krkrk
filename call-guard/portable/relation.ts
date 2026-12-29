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
  const there = b.past?.find((p) => p.startsWith(`${a.generation} `)); return there !== undefined && !there.endsWith(' ') && there !== `${a.generation} ${by}`;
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

/** The values of m, the present one first, as far back as each step is known: the number of the point, the beginning of the hash, and whether only the app's version made it of the one before (I234). */
const valuesOf = (m: PortMeta): { n: number; hash: string; converted: boolean }[] => {
  const out = [{ n: m.generation, hash: m.stateHash.slice(0, 22), converted: / version \d+ \d+$/.test(stepHere(m) ?? '') }];
  for (const x of m.past ?? []) { const [n, hash] = x.split(' '); if (Number(n) !== out.at(-1)!.n - 1) break; out.push({ n: Number(n), hash, converted: / version \d+ \d+$/.test(x) }); }
  return out;
};
/** The value of m before the app's version put it into another shape: the same data. hash absent: not known any more. */
const dataOf = (m: PortMeta): { n: number; hash?: string } => { const l = valuesOf(m); let i = 0; while (l[i]?.converted) i++; return l[i] ?? { n: l[i - 1].n - 1 }; };
/** Where m has been, by step: `<number> <step>`. */
const stepsOf = (m: PortMeta): string[] => { const by = stepHere(m); return [...(by === undefined ? [] : [`${m.generation} ${by}`]), ...(m.past ?? [])].filter((x) => !x.endsWith(' ')); };
/** The number of the point two of one root parted at: where a lineage was left, or the last step both went through (each device can have settled the same requests in a lineage of its own). */
const partedAt = (d: PortMeta, b: PortMeta): number | undefined => {
  let from = (at(b.ancestry, d.lineage) ?? at(d.ancestry, b.lineage))?.generation;
  if (from === undefined) for (const { lineage } of b.ancestry) { const x = at(d.ancestry, lineage); if (x) { from = Math.min(x.generation, at(b.ancestry, lineage)!.generation); break; } }
  const its = new Set(stepsOf(b)), last = stepsOf(d).find((x) => its.has(x)); return last === undefined || from === undefined ? from : Math.max(from, Number(last.split(' ')[0]));
};
/** The value of point n, and that very data in the later shapes the app's version gave it right after (I418). */
const sameData = (l: ReturnType<typeof valuesOf>, n: number, hash: string): Set<string> => { const out = new Set([hash]); for (let k = n + 1, v; (v = l.find((x) => x.n === k))?.converted; k++) out.add(v.hash); return out; };
/**
 * x has the very data the two had where they parted: it only took on the shape of the app's version since, or what it did was taken back (undoChange()). At least one value between was
 * another one: a request that left the data as it was is something that x did.
 */
const cameBack = (x: PortMeta, m: PortMeta, from: number): boolean => {
  const e = dataOf(x), l = valuesOf(x), was = [...l, ...valuesOf(m)].find((v) => v.n === from)?.hash; if (e.n <= from) return true;
  if (was === undefined || e.hash === undefined) return false; const its = sameData(l, from, was); return its.has(e.hash) && l.some((v) => v.n > from && v.n < e.n && !its.has(v.hash));
};
/**
 * I411: of two that parted by their steps one has nothing of its own: the other one is the later of the two, and nothing is lost with it. Neither has (I418: one of them only took on another version): this device stays as it is. Both have: a person says; so too where
 * each came by a request of its own to an equal value and one went on (I167: two votes are two, and the value does not say it). Of a private state only: a signing key that came back
 * can be the one the contract takes.
 */
export function further(d: PortMeta, b: PortMeta): 'newer' | 'older' | null {
  const from = d.root === b.root && d.lineage !== b.lineage ? partedAt(d, b) : undefined; if (from === undefined) return null;
  const mine = cameBack(d, b, from), its = cameBack(b, d, from); return mine === its ? (mine ? 'older' : null) : mine ? 'newer' : 'older';
}
/**
 * I427: the two have the same value and parted before it. d's last step is only the value that a press put there for its request (patchState), whose bytes were stopped, and before that step d had come back to
 * the very data the two had where they parted: d has nothing of its own. b, with the request it carries, is then the later of the two.
 */
export function onlyPrepared(d: PortMeta, b: PortMeta): boolean {
  const from = d.root === b.root && d.stateHash === b.stateHash && / patch /.test(d.by ?? '') ? partedAt(d, b) : undefined, was = d.past?.[0]?.split(' '); if (from === undefined || !was || Number(was[0]) !== d.generation - 1) return false;
  return cameBack({ ...d, generation: d.generation - 1, stateHash: was[1], by: was.slice(1).join(' '), past: d.past!.slice(1) } as PortMeta, b, from);
}
/** I412: b is a point of d's own past, and since then only the app's version changed what d has. */
export const onlyConverted = (d: PortMeta, b: PortMeta): boolean => { const e = dataOf(d); return d.root === b.root && e.n === b.generation && e.n < d.generation && (e.hash === undefined ? d.lineage === b.lineage : e.hash === b.stateHash.slice(0, 22)); };
/** I418: the same where what d did since b was taken back: d has the very data of b, and had another one in between. b, with the request it carries, is then the later of the two. Not known (a step too far back): no. */
export const nothingSince = (d: PortMeta, b: PortMeta): boolean => {
  if (onlyConverted(d, b)) return true; const e = dataOf(d), l = valuesOf(d), was = b.stateHash.slice(0, 22);
  if (d.root !== b.root || e.n <= b.generation || e.hash === undefined || !l.some((v) => v.n === b.generation && v.hash === was)) return false;
  const its = sameData(l, b.generation, was); return its.has(e.hash) && l.some((v) => v.n > b.generation && v.n < e.n && !its.has(v.hash));
};
