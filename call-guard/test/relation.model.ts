// I445, docs/fixes/f2.md: what portable/relation.ts says of two devices against the truth. Every history of two devices (or three) up to a length, over what can happen to one private state:
//   step    a request of this device lands, and only it knows           note, undo   the app writes; undoChange() takes the last write back
//   over    it takes over what the other one has (as the rule says)      carry        its request is under way when the other one takes the envelope over; it lands, and each saves it
//   same    a request that leaves the value as it was                    turn         a request that turns a switch: two of them bring the value back
//   gone    a request that removes the state (I472)                      carry-same, carry-turn, carry-gone   such a request is under way when the other one takes the envelope over, also where the two are apart
// The points are counted as vault/vault.ts does (after, split, importRecord 'copy'), and every value has beside it what is in it: that is the truth, and the rule never sees it.
//   pick    it takes over what the other one has although the two are apart: a person chose it
//   roll    the same where what the other one has is an earlier point (allowRollback of ./portable; the start path does it where a removed state is put back)
// After every history each device is compared with every backup that another one could have made on the way, not only with the last one, and with each of those once more as it
// was with a request under way: the one its device did next, and one of every kind that this device cannot know (judged() of portable/import.ts, which is what a restore goes by).
//      node test/relation.model.ts [--length 4] [--devices 2] [--kinds step,note,undo,over,carry] [--rule <another relation.ts>]
import assert from 'node:assert/strict';
import { stepHere, stepOf } from '../portable/format.ts';
import type { PortMeta } from '../portable/vault-port.ts';

const opt = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
const R: any = await import(opt('--rule') ?? '../portable/relation.ts'), I: any = await import(opt('--import') ?? '../portable/import.ts'), { relation, further } = R;

interface Value { votes: number; on: boolean; note: number; none?: true }
/** has: the requests and the note in the value. seen: all that its history went through. gone: the notes it took back, and by what: who knows of that and has the note again wanted it so. */
interface Copy { m: PortMeta; v: Value; has: Set<number>; seen: Set<number>; gone: Map<number, number>; kept?: { v: Value; has: Set<number>; note: number; n: number }; /** The request that led to it. */ by?: { q: number; kind: Kind } }
export type Kind = 'step' | 'note' | 'undo' | 'over' | 'carry' | 'same' | 'turn' | 'pick' | 'roll' | 'gone' | 'carry-same' | 'carry-turn' | 'carry-gone';
const REQUESTS = ['step', 'same', 'turn', 'gone'] as const, carries = (k: Kind) => k.startsWith('carry'), asks = (k: Kind): Kind => (k === 'carry' ? 'step' : k.slice(6) as Kind);
const hash = (v: Value) => v.none ? 'absent' : `${v.votes}`.padStart(8, '0') + (v.on ? '1' : '0').repeat(4) + `${v.note}`.padStart(52, '0').split('').reverse().join('');
let ids = 0, lineages = 0;
/** One generation on (vault.ts: after(), and split() where the lineage is of the other device). */
const next = (who: number, m: PortMeta, h: string, id: string): PortMeta => {
  const by = stepOf(h, id), past = [`${m.generation} ${stepHere(m) ?? stepOf(m.stateHash, '')}`, ...(m.past ?? [])].slice(0, 16), own = m.lineage.startsWith(`${who}.`);
  return { root: m.root, generation: m.generation + 1, stateHash: h, by, past, lineage: own ? m.lineage : `${who}.${++lineages}`, ancestry: own ? m.ancestry : [{ lineage: m.lineage, generation: m.generation, to: by }, ...m.ancestry].slice(0, 16) };
};
/** The request q, made of the value v, is saved by this device. */
const leads = ({ none: _, ...v }: Value, kind: Kind): Value => kind === 'same' ? { ...v, ...(_ ? { none: _ } : {}) } : kind === 'gone' ? { votes: 0, on: false, note: 0, none: true } : kind === 'turn' ? { ...v, on: !v.on } : { ...v, votes: v.votes + 1 };
const saves = (who: number, c: Copy, q: number, kind: Kind): Copy => { const v = leads(c.v, kind); return { by: { q, kind }, m: next(who, c.m, hash(v), `q${q}`), v, has: new Set([...c.has, q]), seen: new Set([...c.seen, q]), gone: c.gone }; };

/** The truth: x has something that m knows nothing of, or took something back that m still has. */
const own = (x: Copy, m: Copy) => [...x.has].some((e) => !m.seen.has(e)) || [...x.gone].some(([note, undo]) => m.has.has(note) && !m.seen.has(undo));
/** What import.ts makes of the rule for a private state without a request under way. */
export const says = (d: PortMeta, b: PortMeta): string => { const r = relation(d, b); return r === 'diverged' ? further(d, b) ?? r : r; };

/** What import.ts makes of b with a request under way there. */
const brings = (d: Copy, b: Copy, q: number, kind: Kind): string => { const v = leads(b.v, kind); return I.judged(d.m, b.m, true, { id: `q${q}`, nextHash: v.none ? 'the hash of null' : hash(v), nextPrivateState: v.none ? null : v }, []); };
/** What is untrue in that: something of d is given up in silence (same: d keeps what it has, so only where both have something), the request is put on a value that has it, or it is left out as an old one and is none. */
const untrue = (d: Copy, b: Copy, q: number, r: string): 'newer' | 'older' | 'same' | null => ((r === 'newer' || r === 'same') && ((own(d, b) && (r === 'newer' || own(b, d))) || d.has.has(q)) ? r : r === 'older' && own(b, d) ? r : null);

type Event = [who: number, kind: Kind, other: number];
/** The copies at the end, and all that each device had on the way. null: such a history cannot be. */
function play(l: Event[], devices: number): { now: Copy[]; was: Copy[][]; wrong?: 'newer' | 'older' | 'same' } | null {
  ids = lineages = 0; let wrong: 'newer' | 'older' | 'same' | undefined; const v0 = { votes: 0, on: false, note: 0 }, first: Copy = { m: { root: '0.r', lineage: '0.r', generation: 1, stateHash: hash(v0), ancestry: [] }, v: v0, has: new Set(), seen: new Set(), gone: new Map() };
  const now = Array.from({ length: devices }, () => first), was: Copy[][] = now.map((c) => [c]), put = (who: number, c: Copy) => { now[who] = c; was[who].push(c); };
  /** What the other one has comes in: as a later point, or not at all. */
  const over = (who: number, other: number) => { const b = now[other]; if (says(now[who].m, b.m) !== 'newer') return false; put(who, { ...b, kept: undefined }); return true; };
  for (const [who, kind, other] of l) {
    const c = now[who], q = ++ids;
    if ((REQUESTS as readonly Kind[]).includes(kind)) put(who, saves(who, c, q, kind));
    else if (kind === 'note') { const v: Value = { ...c.v, note: q }; delete v.none; put(who, { m: next(who, c.m, hash(v), `app w${q}`), v, has: new Set([...[...c.has].filter((e) => e !== c.v.note), q]), seen: new Set([...c.seen, q]), gone: c.gone, kept: { v: c.v, has: c.has, note: q, n: c.m.generation } }); }
    else if (kind === 'undo') { const k = c.kept; if (!k || c.m.generation !== k.n + 1) return null; put(who, { m: next(who, c.m, hash(k.v), `app w${q}`), v: k.v, has: k.has, seen: new Set([...c.seen, q]), gone: new Map([...c.gone, [k.note, q]]) }); }
    else if (kind === 'over') { if (!over(who, other)) return null; } // (nothing came in: the shorter history says the same)
    else if (kind === 'pick') { const b = now[other]; if (says(c.m, b.m) !== 'diverged') return null; put(who, { ...b, kept: undefined }); }
    else if (kind === 'roll') { // (vault.ts importRecord 'rollback': allowRollback)
      const b = now[other]; if (says(c.m, b.m) !== 'older') return null; const h = b.m.stateHash, line = (m: PortMeta) => [`${m.generation} ${stepHere(m) ?? stepOf(m.stateHash, '')}`, ...(m.past ?? [])], old = process.argv.includes('--old-roll'); // (--old-roll: as it was before I447)
      put(who, { m: { root: c.m.root, stateHash: h, ...(old ? {} : { by: stepOf(h, `back w${q}`) }), past: [...(old ? [] : line(b.m)), ...line(c.m)].slice(0, 16), generation: (old ? c.m.generation : Math.max(c.m.generation, b.m.generation)) + 1, lineage: `${who}.${++lineages}`, ancestry: [{ lineage: c.m.lineage, generation: c.m.generation }, { lineage: b.m.lineage, generation: b.m.generation }, ...b.m.ancestry].slice(0, 16) }, v: b.v, has: b.has, seen: new Set([...c.seen, ...b.seen]), gone: b.gone });
    } else { // the envelope has the request; the other one takes it in, or the two are apart (it asks, or it has more) and only the first one saves it
      const o = now[other], as = asks(kind), r = brings(o, c, q, as); wrong = untrue(o, c, q, r) ?? undefined; put(who, saves(who, c, q, as)); if (wrong) continue;
      if (r === 'newer') put(other, { ...c, kept: undefined }); if ((r === 'newer' || r === 'same') && now[other].m.stateHash === c.m.stateHash) put(other, saves(other, now[other], q, as));
    }
  }
  return { now, was, ...(wrong ? { wrong } : {}) };
}

export interface Count { histories: number; pairs: number; /** Pairs with a request under way. */ carried: number; newer: number; older: number; same: number; parted: number; needless: number; doubled: number; first: Record<string, string> }
export function count(length: number, kinds: readonly Kind[], devices = 2): Count {
  const n: Count = { histories: 0, pairs: 0, carried: 0, newer: 0, older: 0, same: 0, parted: 0, needless: 0, doubled: 0, first: {} }, l: Event[] = [];
  const hit = (k: 'newer' | 'older' | 'same' | 'needless' | 'doubled') => { n[k]++; n.first[k] ??= l.map(([w, x, o]) => `${'ABC'[w]} ${x}${devices > 2 && /over|^carry|pick|roll/.test(x) ? ` ${'ABC'[o]}` : ''}`).join(', '); };
  const go = (left: number) => {
    const end = play(l, devices); if (!end) return; n.histories++; if (end.wrong) hit(end.wrong);
    for (const [i, d] of end.now.entries()) for (const [j, all] of end.was.entries()) if (i !== j) for (const b of all) {
      const after = all[all.indexOf(b) + 1]; for (const [q, k] of [...(after?.by && after.m.past?.[0] === `${b.m.generation} ${stepHere(b.m) ?? stepOf(b.m.stateHash, '')}` ? [[after.by.q, after.by.kind] as const] : []), ...REQUESTS.map((k) => [0, k] as const)]) { n.carried++; const no = untrue(d, b, q, brings(d, b, q, k)); if (no) hit(no); }
      n.pairs++; const r = says(d.m, b.m), mine = own(d, b), its = own(b, d);
      if (r === 'newer') { if (mine) hit('newer'); } else if (r === 'older') { if (its) hit('older'); } else if (r === 'same') {
        if (hash(d.v) !== hash(b.v)) hit('same'); /* I384: the sentence "it may have gone in twice" (import.ts sideBySide), where nothing did */
        const beside = I.twoOfOne(d.m, b.m); if (beside && !(mine && its)) hit('doubled'); else if (!beside && mine && its) hit('same');
      } else if (mine && its) n.parted++; else hit('needless');
    }
    if (left) for (let who = 0; who < devices; who++) for (const k of kinds) for (let o = 0; o < devices; o++) if (o !== who && (/over|carry|pick|roll/.test(k) || o === (who ? 0 : 1))) { l.push([who, k, o]); go(left - 1); l.pop(); }
  };
  go(length); return n;
}
if (process.argv[1]?.endsWith('relation.model.ts')) {
  const all = (opt('--kinds')?.split(',') ?? ['step', 'note', 'undo', 'over', 'carry', 'same', 'turn', 'pick', 'roll', 'gone', 'carry-same', 'carry-turn', 'carry-gone']) as Kind[], n = count(Number(opt('--length') ?? 4), all, Number(opt('--devices') ?? 2)); console.log(JSON.stringify(n, null, 1)); // (every kind, when none is named)
  if (!opt('--rule')) assert.deepEqual([n.newer, n.older, n.same, n.doubled], [0, 0, 0, 0], 'something would be lost, or not be said');
}
