// The state relation R (CONTRACTS 3.5) between the device's settled meta D (after 1.2.2 / 1.2.5, V-I11) and a backup
// point B. Pure. Rows are tried from the top; 'unknown' is left only for clone traces (3.6).
import { sameHash, stepHere, stepOf } from './format.ts';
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

/**
 * The values of m, the present one first, as far back as each step is known: the number of the point, the beginning of the hash, whether only the app's version made it of the one before (I234), and whether
 * no request made it (I446): the app wrote it (appStep()) or removed it (a request can remove it too, and its step has the id: I472), a press only prepared it, or it went back to a point of the other side.
 */
const valuesOf = (m: PortMeta): { n: number; hash: string; step: string; converted: boolean; written: boolean }[] => {
  const of = (n: number, step: string) => { const [hash, kind, more] = step.split(' '); return { n, hash, step, converted: / version \d+ \d+$/.test(step), written: (hash === 'absent' && !kind) || (more !== undefined && ['app', 'patch', 'version', 'back'].includes(kind)) }; };
  const out = [of(m.generation, stepHere(m) ?? stepOf(m.stateHash, ''))];
  for (const x of m.past ?? []) { const i = x.indexOf(' '), n = Number(x.slice(0, i)); const last = out.at(-1)!; if (last.step.includes(' back ') ? n >= last.n : n !== last.n - 1) break; out.push(of(n, x.slice(i + 1))); } // (the point it went back to can have a lower number, and nothing lies between: I447)
  return out;
};
/** The value of m before the app's version put it into another shape: the same data. hash absent: not known any more. */
const dataOf = (m: PortMeta): { n: number; hash?: string } => { const l = valuesOf(m); let i = 0; while (l[i]?.converted) i++; return l[i] ?? { n: l[i - 1].n - 1 }; };
/** The steps m went through, the latest first, also those of a side that was given up since. */
const stepsOf = (m: PortMeta): string[] => [stepHere(m) ?? '', ...(m.past ?? []).map((x) => x.slice(x.indexOf(' ') + 1))].filter((x) => /\S \S/.test(x));
/**
 * The number of the point two of one root parted at: where a lineage was left, or the last step both went through (each device can have settled the same requests in a lineage of its own).
 * I447: only a point both still stand on (the same step there). One that a device left by going back to a point of the other side is in its ancestry too, and what it has is not of there. None is known: undefined.
 */
const partedAt = (d: PortMeta, b: PortMeta): number | undefined => {
  const l = valuesOf(b), both = valuesOf(d).filter((x) => l.some((v) => v.n === x.n && v.step === x.step)), points = (m: PortMeta) => [{ lineage: m.lineage, generation: m.generation }, ...m.ancestry], left = points(d).flatMap((p) => points(b).filter((q) => q.lineage === p.lineage).map((q) => Math.min(p.generation, q.generation)));
  return left.length ? both.find((x) => left.includes(x.n) || /\S \S/.test(x.step))?.n : undefined;
};
/** The value of point n, and that very data in the later shapes the app's version gave it right after (I418). */
const sameData = (l: ReturnType<typeof valuesOf>, n: number, hash: string): Set<string> => { const out = new Set([hash]); for (let k = n + 1, v; (v = l.find((x) => x.n === k))?.converted; k++) out.add(v.hash); return out; };
/**
 * x has the very data the two had where they parted: it only took on the shape of the app's version since, or what the app wrote was taken back (undoChange()). Only what the app wrote (I446): a request
 * is something that x did, also where it left the data as it was, or another one brought the data back.
 */
const cameBack = (x: PortMeta, from: number): boolean => {
  const e = dataOf(x), l = valuesOf(x), was = l.find((v) => v.n === from)?.hash; if (e.n <= from) return true;
  return was !== undefined && e.hash !== undefined && onlyWritten(l, from, e.n) && sameData(l, from, was).has(e.hash);
};
/** I446: each step between the two points is known, and none is a request. */
const onlyWritten = (l: ReturnType<typeof valuesOf>, from: number, to: number): boolean => l.some((v) => v.n === from) && l.every((v) => v.n <= from || v.n > to || v.written);
/**
 * I445: x has nothing that m lacks. A request is saved only onto the value it was made of, so one id that led to one value is one step on both, whatever its number: one device can have written and taken back
 * something before it. From the point they parted at, x is then a row of steps that m went through too, in that order, and between two of them (and after the last) only what came back, as in I411.
 * its: the steps of the other one, m, that are left to look among, the latest first. Any other step of x, and any that is not known, is something of its own.
 */
const allIn = (x: PortMeta, from: number, its: string[]): boolean => {
  const l = valuesOf(x), i = l.findIndex((v) => v.n > from && its.includes(v.step)); if (i < 0) return cameBack(x, from);
  const { n, step } = l[i], was = l[i + 1]; if (!cameBack(x, n) || !was) return false; if (was.n <= from) return true; // (not known what was before that step: no)
  return allIn({ ...x, generation: was.n, stateHash: was.hash, by: was.step, past: l.slice(i + 2).map((v) => `${v.n} ${v.step}`) }, from, its.slice(its.indexOf(step) + 1));
};
/**
 * I771: all that x did since the two last stood on one step is what presses prepared (patchState) for requests that never went, and it came to a value that m had since then as well, whatever way m came to it:
 * whoever holds m has all of x. Not where anything else is among the steps of x, or a step is not known. 'after': m went on from that value by a request; else what m prepared later may be the older wish of the two, and a person says.
 */
const onlyPrepared = (x: PortMeta, m: PortMeta, from: number, how: 'here' | 'after'): boolean => {
  const l = valuesOf(x), k = valuesOf(m), at = (v: { n: number; step: string }) => k.findIndex((w) => (v.n === from && w.n === from) || (w.step === v.step && /\S \S/.test(v.step)));
  const i = l.findIndex((v) => at(v) >= 0); if (i < 1 || !l.slice(0, i).every((v) => v.step.split(' ')[1] === 'patch')) return false;
  const j = k.findIndex((w, n) => n < at(l[i]) && w.hash === l[0].hash); return j >= 0 && (how === 'here' || k.slice(0, j).some((w) => !w.written));
};
/** I445, for two whose points portable calls apart: d has nothing that b lacks. Not known: no. (I427: also where d's last step is only the value that a press put there for its request, patchState, and its bytes were stopped: both have that very step.) */
export const addsNothing = (d: PortMeta, b: PortMeta): boolean => { const from = d.root === b.root && d.lineage !== b.lineage ? partedAt(d, b) : undefined; return from !== undefined && (allIn(d, from, stepsOf(b)) || onlyPrepared(d, b, from, 'here')); };
/**
 * I411: of two that parted by their steps one has nothing of its own: the other one is the later of the two, and nothing is lost with it. Neither has (I418: one of them only took on another version): this device stays as it is. Both have: a person says; so too where
 * each came by a request of its own to an equal value and one went on (I167: two votes are two, and the value does not say it). Of a private state only: a signing key that came back
 * can be the one the contract takes. I445: what both did is nobody's own, also where it has another number on each.
 */
export function further(d: PortMeta, b: PortMeta): 'newer' | 'older' | null {
  const from = d.root === b.root && d.lineage !== b.lineage ? partedAt(d, b) : undefined; if (from === undefined) return null;
  const mine = allIn(d, from, stepsOf(b)) || onlyPrepared(d, b, from, 'after'), its = allIn(b, from, stepsOf(d)) || onlyPrepared(b, d, from, 'after'); return mine === its ? (mine ? 'older' : null) : mine ? 'newer' : 'older';
}
/** I412: b is a point of d's own past, and since then only the app's version changed what d has. */
export const onlyConverted = (d: PortMeta, b: PortMeta): boolean => { const e = dataOf(d); return d.root === b.root && e.n === b.generation && e.n < d.generation && (e.hash === undefined ? d.lineage === b.lineage : e.hash === b.stateHash.slice(0, 22)); };
/** I418: the same where what the app wrote in d since b was taken back (I446): d has the very data of b. b, with the request it carries, is then the later of the two. Not known (a step too far back): no. */
export const nothingSince = (d: PortMeta, b: PortMeta): boolean => {
  if (onlyConverted(d, b)) return true; const e = dataOf(d), l = valuesOf(d), was = b.stateHash.slice(0, 22);
  return d.root === b.root && e.n > b.generation && e.hash !== undefined && l.some((v) => v.n === b.generation && v.hash === was) && onlyWritten(l, b.generation, e.n) && sameData(l, b.generation, was).has(e.hash);
};
