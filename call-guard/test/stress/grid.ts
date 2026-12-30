// Every story of a kind instead of random ones: a cell is a story, and its name says all of it (docs/STRESS.md). The stories are told and judged by story.ts as those of chaos.ts are.
// Nothing here is random: where something has to be chosen (which place of a disk, how many times it goes well first), the hash of the cell's name chooses.
//   node test/stress/grid.ts --set G1|..|G10 [--part i/n] [--only <text in the cell's name>] [--count] [--jobs 2] [--log file.jsonl] [--long] [--sample 60] [--minutes 5]
// --late (G1): the fault comes with what is done after the press, not with the press.
//   node test/stress/grid.ts --map [--log map.jsonl]            which cell has the shape of each story in found.json and found-node.json
//   node test/stress/grid.ts --set G1 --plant F7 [...]          (G8, G9: of plants-node.json) the same over a copy of the product with one defect of plants.json put back; each red is told again without it
//   node test/stress/grid.ts --report file.jsonl                what a log says
// G1 one fault, and what is done after it. G2 no fault: two things over one another. G3 two faults. G4 the page dies at each await of one press.
// G5 one fault, and another request after it. G6 one fault among three devices that share a backup. G7 a disk that fails the 2nd, 3rd or 6th time it is asked. G8 one fault under Node (node.ts).
// G9 under Node: the shapes that a plant nobody saw asked for, and two faults: a death (or the power) at each kind of file write of a press, and a disk that fails the process that comes after it.
// G10: whoever pays is not known only to pay (I460): it only does, gives the transaction a later TTL, or sends it too.
// A cell whose fault never happened, or whose two things did not meet at the moment its name says, is "not reached", and is never counted as green.
import '../virtual-clock.ts';
import './per-tab.ts'; // (before the product)
import { tell } from './chaos.ts';
import type { Ev, Feature, Result, Story, Teller as Told } from './story.ts';
import { fork, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { Teller, FEATURES, DOES } = await import('./story.ts'), { FAULTS, NODE_FAULTS, WHERE, WHERE_NODE } = await import('./make.ts'), { World, Tab, PLACES, PAYERS, MOVED, now } = await import('./world.ts');
const args = process.argv.slice(2), has = (n: string) => args.includes(n), val = (n: string) => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1]; };
const LONG = has('--long'), LATE = has('--late'), S = 1_000, /** When the press of a story comes: what has to be open before is open by then. */ P = 20 * S;
type Place = 'store' | 'folder'; type Kind = (typeof FAULTS)[number]; type Press = Extract<Ev, { k: 'press' }>;

// ---------------------------------------------------------------- what is seen of a story while it is told (nothing of it is changed)
let last: Told | undefined, hits: { f: string; t: number; n: number }[] = [], steps: { of: any; at: number[] } | undefined;
{
  const run = Teller.prototype.run; Teller.prototype.run = function (this: Told) { last = this; hits = []; return run.call(this); };
  const hit = World.prototype.hit; World.prototype.hit = function (this: any, f: string, tab?: any) { if (this === last?.w && !f.startsWith('paper')) hits.push({ f, t: now(), n: tab?.box.n ?? -1 }); return hit.call(this, f, tab); };
  const step = Tab.prototype.step; Tab.prototype.step = function (this: any, what: string) { if (!this.dead && steps && this.box.n === 0 && this.n === 0) steps.at.push(now()); return step.call(this, what); };
  // the folder: that it is broken is no proof that anybody wrote there meanwhile, so it is seen who looks
  const event = Teller.prototype.event; Teller.prototype.event = function (this: Told, ev: Ev) { if (ev.k === 'fault' && ev.f.startsWith('paper') && ev.d >= 0) { const p: any = this.box(ev.d).paper; for (const [k, ok] of [['broken', undefined], ['permission', 'granted']] as const) { let v = p[k]; Object.defineProperty(p, k, { configurable: true, get: () => { if (v !== ok && !last?.ended) hits.push({ f: ev.f, t: now(), n: ev.d }); return v; }, set: (x) => { v = x; } }); } }
    if (ev.k === 'freeze' && this.w.presses.some((p: any) => !p.tab.dead && p.tab.box.n === ev.d && p.tab.n === ev.b && p.over === undefined)) hits.push({ f: 'freeze', t: now(), n: ev.d }); /* (its timers wait too, so it seldom gets to an await where the harness would see it) */ return event.call(this, ev); };
}
/** Where the press w1 was at that time: read off the ledger afterwards. */
type Moment = 'before' | 'flight' | 'landed' | 'after' | 'no press';
function momentAt(t: number, wish = 'w1'): Moment {
  const w: any = last!.w, l = w.presses.filter((p: any) => p.wish === wish && p.at <= t), txs = [...w.chain.txs.values()].filter((x: any) => x.wish === wish && x.handed.some((h: number) => h <= t)); if (!l.length) return 'no press';
  if (!txs.length) return 'before'; if (l.every((p: any) => p.over !== undefined && p.over < t /* (a page that dies ends its press at that same moment) */)) return 'after'; return txs.some((x: any) => x.time === undefined || x.time > t) ? 'flight' : 'landed';
}

// ---------------------------------------------------------------- the cells
export interface Cell { cell: string; story: () => Promise<Story> | Story; /** Which of its faults, or what it does, really happened, and when. missing: what did not. */ reached: () => { fired: Record<string, string>; missing: string[] } }
export const hash = (s: string) => { let h = 0x811c9dc5; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };
const press = (t: number, f: Feature, o: Partial<Press> = {}): Press => ({ t, d: 0, b: 0, k: 'press', w: 'w1', f, at: 0, ...o }), does = (t: number, what: (typeof DOES)[number], d = 0, b = 0, x?: number): Ev => ({ t, d, b, k: 'do', what, ...(x === undefined ? {} : { x }) });
const story = (cell: string, place: Place, devices: number, tabs: number, events: Ev[], more: object = {}): Story => ({ seed: hash(cell) % 1e6, people: [{ place, devices, tabs, ...more }], warm: true, events: events.sort((a, b) => a.t - b.t) });
const skips = new Map<string, number>(), skip = (why: string, n = 1) => { skips.set(why, (skips.get(why) ?? 0) + n); };

interface What { name: string; place?: Place; /** Why it cannot be with this. */ not: (f: Feature, at: Place) => string | undefined; events: (cell: string, long: boolean) => Ev[]; wipe?: true; fired: () => { f: string; t: number }[] }
const byName = (f: string, p?: string) => () => hits.filter((h) => h.f === f || (p ? h.f === `${f}:${p}` : h.f.startsWith(`${f}:`)));
/** A fault of make.ts. Short: once, or a quarter of a minute; long: as often and as long as make.ts has it. The way of the chain (the pool, the indexer) is everybody's, the rest is this device's. */
const faultOf = (name: string, p?: string, by?: 'hash', of: readonly Kind[] = FAULTS): What => {
  const kinds = of.filter((k) => k.f === name), pick = (long: boolean): Kind => (long ? kinds.at(-1)! : kinds[0]);
  return { name: p ? `${name}@${p}` : name, not: (f, at) => (kinds[0].at && kinds[0].at !== at ? `${name}: only where the backups lie in a ${kinds[0].at}` : p === 'shelf' && at !== 'store' ? 'the shelf is only there where the backups lie in a store' : p === 'shelf' && name !== 'io-read' ? 'a write to the shelf fails by shelf-*, not by io-write' : f === 'pay' && name.startsWith('build') ? 'a payment is made by the wallet: midnight-js builds nothing' : f === 'pay' && name === 'land-part' ? 'a payment has one part' : undefined),
    events: (cell, long) => { const k = pick(long), h = hash(cell), all = k.n === 'all'; return [{ t: P - 10, d: /^(idx|pool|land)/.test(name) ? -1 : 0, b: -1, k: 'fault', f: name, ms: long ? k.ms[1] : Math.max(k.ms[0], 15 * S), n: all ? 1e9 : long ? (k.n as [number, number])[1] : 1, ...(k.p ? { p: by ? PLACES[h % 3] : p } : {}), ...(k.x ? { x: Math.round(long ? k.x[1] : k.x[0] + (k.x[1] - k.x[0]) / 4) } : {}), ...(by && k.p && !all ? { skip: 1 + (h >>> 8) % 8 } : {}) }]; }, fired: byName(name, p) };
};
const killAt = (what: string): What => ({ name: `kill at ${what}`, not: (f, at) => (what === 'shelf' && at !== 'store' ? 'the shelf is only there where the backups lie in a store' : what === 'build' && f === 'pay' ? 'a payment is made by the wallet: midnight-js builds nothing' : undefined), events: (_, long) => [{ t: P - 10, d: 0, b: 0, k: 'kill', what, nth: 1, back: long ? 40 * S : 2 * S }], fired: byName('kill') });
const HAPPEN: What[] = [
  { name: 'power', not: () => undefined, events: (_, long) => [{ t: P + 3 * S, d: 0, b: 0, k: 'power', back: long ? 10 : 2 }], fired: byName('power') }, { name: 'freeze', not: () => undefined, events: (_, long) => [{ t: P + 1 * S, d: 0, b: 0, k: 'freeze', ms: (long ? 900 : 30) * S }], fired: byName('freeze') },
  { name: 'clock', not: () => undefined, events: (_, long) => [{ t: P - 10, d: 0, b: 0, k: 'clock', x: long ? 60 * 60 * S : -20 * 60 * S }], fired: byName('clock') }, { name: 'app-wipe', wipe: true, not: (f) => (['batch', 'pay', 'deploy', 'key'].includes(f) ? undefined : 'app-wipe: the app gives nothing that it could wipe'), events: () => [], fired: byName('app-wipe') },
];
const names = [...new Set(FAULTS.map((k) => k.f))], ONE: What[] = [...names.flatMap((n) => (FAULTS.find((k) => k.f === n)!.p ? PLACES.map((p) => faultOf(n, p)) : [faultOf(n)])), ...HAPPEN, ...WHERE.map(killAt)];
/** What is done after it. In a page that died the same press is heard again some seconds later; what looks at the backup comes when an undisturbed press would be over. */
export const AFTER = ['reopen', 'again', 'otherTab', 'otherDevice', 'restore', 'restoreOld', 'undo', 'takeOver'] as const; type After = (typeof AFTER)[number];
const after = (a: After, f: Feature, place: Place, dead: boolean): { before: Ev[]; then: Ev[]; devices: number; tabs: number } => {
  const n = { devices: a === 'otherDevice' ? 2 : 1, tabs: a === 'otherTab' ? 2 : 1 }, soon = P + 6 * S, over = P + 13 * S;
  switch (a) {
    case 'reopen': return { ...n, before: [], then: [...(dead ? [] : [{ t: over, d: 0, b: 0, k: 'kill', in: 1, back: 1 * S } as Ev, does(over + 1, 'recover')]), does(over + 3 * S, 'open')] };
    case 'again': return { ...n, before: [], then: [press(soon, f)] }; case 'otherTab': return { ...n, before: [does(0, 'open', 0, 1)], then: [press(soon, f, { b: 1 })] }; case 'otherDevice': return { ...n, before: [does(0, 'open', 1)], then: [press(soon, f, { d: 1 })] };
    case 'restoreOld': return { ...n, before: place === 'folder' ? [does(5 * S, 'backup')] : [], then: [does(over, a, 0, 0, 0)] }; default: return { ...n, before: [], then: [does(over, a)] };
  }
};
const reachedBy = (l: What[]) => () => { const fired: Record<string, string> = {}, missing: string[] = []; for (const x of l) { const h = x.fired()[0]; if (h) fired[x.name] = momentAt(h.t); else missing.push(x.name); } return { fired, missing }; };
const faulted = (cell: string, l: What[], f: Feature, place: Place, a: After, late = false): Story => { const dead = !late && l.some((x) => x.name.startsWith('kill') || x.name === 'power'), then = after(a, f, place, dead); return story(cell, place, then.devices, then.tabs, [...then.before, ...l.flatMap((x) => x.events(cell, LONG)).map((e) => (late ? { ...e, t: e.t - P + then.then[0].t } : e)), press(P, f, l.some((x) => x.wipe) ? { wipe: true } : {}), ...then.then]); };
const TAG = LONG ? ' long' : '';

function g1(late = LATE): Cell[] { const out: Cell[] = []; for (const f of FEATURES) for (const x of ONE) for (const place of ['store', 'folder'] as const) { const no = x.not(f, place) ?? (x.name === 'kill at put refused' ? 'kill at put refused: nothing is refused where this is the only fault (G3 has it)' : late && x.wipe ? 'app-wipe is of the press itself' : undefined); if (no) { skip(no, AFTER.length); continue; } for (const a of AFTER) { const cell = `G1/${f}/${x.name}/${a}/${place}${TAG}${late ? ' late' : ''}`; out.push({ cell, story: () => faulted(cell, [x], f, place, a, late), reached: reachedBy([x]) }); } } return out; }

/** 25 x 14 of the design: names of make.ts, all of them checked to be there. */
const SECOND = ['window-lost', 'window-late', 'submit-lost', 'submit-reject', 'relay-reject', 'relay-lost', 'relay-late', 'node-1010', 'node-1013', 'node-1014', 'pool-slow', 'pool-drop', 'idx-lag', 'idx-never'], STORAGE = names.filter((n) => /^(io|disk|shelf)-/.test(n)), AFTER3: After[] = ['again', 'otherTab', 'otherDevice', 'restore'];
for (const n of SECOND) if (!names.includes(n)) throw new Error(`make.ts has no fault ${n}`);
const FIRST: What[] = [...WHERE.map(killAt), ...STORAGE.map((n) => faultOf(n, undefined, 'hash'))];
function g3(): Cell[] { const out: Cell[] = []; for (const f of FEATURES) for (const x of FIRST) for (const n of SECOND) { const no = x.not(f, 'store'); if (no) { skip(no, AFTER3.length); continue; } /* (the second one is of whoever hands over next: after a death that can be another device; and after a restore it is pressed again, else nobody would meet it) */ const z = faultOf(n), y: What = { ...z, events: (c, long) => z.events(c, long).map((e) => ({ ...e, d: -1 })) }; for (const a of AFTER3) { const cell = `G3/${f}/${x.name}+${n}/${a}/store${TAG}`; out.push({ cell, story: () => { const s = faulted(cell, [x, y], f, 'store', a); return a === 'restore' ? { ...s, events: [...s.events, press(P + 17 * S, f)] } : s; }, reached: reachedBy([x, y]) }); } } return out; }

// G2: when a press that nothing disturbs is handed over, lands and is answered is measured first, so that the other thing comes at the moment that is meant
const RELATIONS = { sameTab: [0, 0, 1, 1], otherTab: [0, 1, 1, 2], shares: [1, 0, 2, 1], ownBackup: [2, 0, 3, 1] } as const, MOMENTS = ['before', 'flight', 'landed', 'after'] as const; // (the third device of a person begins a backup of its own: Teller.ready(). It has the state from a file: what is restored from the store would share its backup)
const times = new Map<string, Promise<Record<(typeof MOMENTS)[number], number>>>();
const timesOf = (f: Feature, r: keyof typeof RELATIONS) => { const k = `${f} ${r}`; let p = times.get(k); if (!p) times.set(k, p = (async () => { await tell(pair('times', f, r, [])); const w: any = last!.w, x = w.presses.filter((y: any) => y.wish === 'w1') /* (another one, where the first was told to look at the backup) */, l = [...w.chain.txs.values()].filter((t: any) => t.wish === 'w1' && t.handed.length), t0 = x[0].at, a = l[0].handed[0] - t0, b = l[0].time - t0, end = l.at(-1).time - t0, over = x.at(-1).over - t0; return { before: Math.max(20, a - 1_000), flight: (a + b) / 2, landed: (end + over) / 2, after: over + 2_000 }; })()); return p; };
const pair = (cell: string, f: Feature, r: keyof typeof RELATIONS, then: Ev[], more: object = {}, byFile = false): Story => { const [d, b, devices, tabs] = RELATIONS[r], n = byFile ? Math.max(devices, 2) : devices; return story(cell, 'store', n, tabs, [...(r === 'ownBackup' ? [does(0, 'setup', d, b), does(5 * S, 'byFile', d, b)] : r === 'sameTab' ? [] : [does(0, 'open', d, b)]), ...(r === 'shares' ? [does(8 * S, 'takeOver')] : []), ...(byFile && d === 0 ? [does(100, 'open', 1)] : []), press(P, f), ...then], more); };
function g2(): Cell[] {
  const out: Cell[] = []; for (const f of FEATURES) for (const y of [...FEATURES, 'the same', ...DOES] as const) for (const r of Object.keys(RELATIONS) as (keyof typeof RELATIONS)[]) {
    const [d, b] = RELATIONS[r], isDo = (DOES as readonly string[]).includes(y), no = y === 'oldapp' && r !== 'otherTab' ? 'oldapp: the app of before is in another browser of the first device' : y === 'upgrade' && r === 'sameTab' ? 'upgrade: a version is the device\'s, not a tab\'s' : y === 'open' && r === 'sameTab' ? 'open: the page is open already' : ['cancel', 'ack'].includes(y) && d > 0 ? `${y}: another device has no row of this press` : undefined; if (no) { skip(no, MOMENTS.length); continue; }
    for (const m of MOMENTS) {
      if (y === 'the same' && m === 'after') { skip('the same: a person who was told that it is done does not press it again'); continue; } if (y === 'cancel' && m !== 'before') { skip('cancel: after the hand-over nothing can be stopped'); continue; } const cell = `G2/${f}/${y}/${r}/${m}`;
      out.push({ cell, story: async () => { const at = Math.round(P + (await timesOf(f, r))[m]); return pair(cell, f, r, [isDo ? does(at, y as any, d, b, y === 'restoreOld' ? 0 : undefined) : y === 'the same' ? press(at, f, { d, b }) : press(at, y as Feature, { d, b, w: 'w2', at: y === 'key' && f === 'key' ? 1 : 0 /* (two new keys for one contract are one wish to the judge) */ })], y === 'oldapp' ? { old: true } : {}, y === 'byFile'); },
        reached: () => { const w: any = last!.w, t1 = w.presses.find((q: any) => q.wish === 'w1')?.at, second = !isDo ? (y === 'the same' ? w.presses.filter((p: any) => p.wish === 'w1' && p.at >= t1 + 10 && p.tab.box.n === d && p.tab.n === b)[0] : w.presses.find((p: any) => p.wish === 'w2'))?.at : hits.find((h) => h.t >= t1 && (y === 'upgrade' ? h.f === 'upgrade' : y === 'oldapp' ? h.f.startsWith('oldapp') : h.f === `do-${y}`))?.t;
          const idle = second === undefined || (y === 'cancel' && !w.log.some((l: string) => / stops /.test(l))) || (y === 'ack' && !w.log.some((l: string) => / says OK to /.test(l))), is = second === undefined ? 'no press' : momentAt(second); return { fired: second === undefined ? {} : { [y]: is }, missing: idle ? [`${y}: there was nothing to do`] : is !== m ? [`it came ${is}, not ${m}`] : [] }; } });
    }
  } return out;
}

// G4: a press that nothing disturbs is told first, and its awaits are counted; then the page dies at each of them, and the same is pressed again when the page is back
const quiet = (f: Feature, place: Place, kill?: { in: number; at: number }): Story => story(`G4/${f}/${place}`, place, 1, 1, [...(kill ? [{ t: P - 1, d: 0, b: 0, k: 'kill', in: kill.in, back: 2 * S } as Ev] : []), press(P, f), ...(kill ? [press(P + kill.at + 4 * S, f)] : [])]);
async function awaits(): Promise<Record<string, number[]>> { if (process.env.GRID_AWAITS) return JSON.parse(process.env.GRID_AWAITS); const out: Record<string, number[]> = {}; for (const f of FEATURES) for (const place of ['store', 'folder'] as const) { if (val('--only') && !`G4/${f}/${place}/`.includes(val('--only')!) && !val('--only')!.startsWith(`G4/${f}/${place}/`)) continue; steps = { of: 0, at: [] }; await tell(quiet(f, place)); const x: any = last!.w.presses[0]; out[`${f}/${place}`] = steps.at.filter((t) => t >= x.at - 1 && t <= x.over).map((t) => Math.round(t - x.at)); steps = undefined; } return out; }
async function g4(): Promise<Cell[]> { const all = await awaits(); process.env.GRID_AWAITS = JSON.stringify(all); return Object.entries(all).flatMap(([k, l]) => { const [f, place] = k.split('/') as [Feature, Place]; return l.map((at, i): Cell => ({ cell: `G4/${k}/${i + 1}`, story: () => quiet(f, place, { in: i + 1, at }), reached: () => { const h = hits.find((y) => y.f === 'kill'); return h ? { fired: { [`kill at await ${i + 1}`]: momentAt(h.t) }, missing: [] } : { fired: {}, missing: ['kill'] }; } })); }); }

/** It goes well n - 1 times first. */ const nthOf = (x: What, n: number): What => (n === 1 ? x : { ...x, name: `${x.name}#${n}`, events: (c, long) => x.events(c, long).map((e) => ({ ...e, skip: n - 1 }) as Ev) });
/** Where the backups lie, for a set that has one place only: a store, and a folder for what only a folder has. */ const oneOf = (x: What, f: Feature, n: number): Place | undefined => { const no = x.not(f, 'store'); if (!no) return 'store'; if (!x.not(f, 'folder')) return 'folder'; skip(no, n); return undefined; };
const FAULTY = ONE.filter((x) => x.name !== 'kill at put refused');
/** What is pressed besides: on the same contract, but a second new key for it would be the same wish to the judge. */ const other = (t: number, y: Feature, f: Feature, o: Partial<Press> = {}) => press(t, y, { w: 'w2', at: y === 'key' && f === 'key' ? 1 : 0, ...o });
// G5: G1 has the same request after a fault, G2 another one without a fault. It comes when an undisturbed press would be over
function g5(): Cell[] { const out: Cell[] = []; for (const f of FEATURES) for (const x of FAULTY) { const place = oneOf(x, f, FEATURES.length); if (place) for (const y of FEATURES) { const cell = `G5/${f}/${x.name}/${y}/${place}${TAG}`; out.push({ cell, story: () => story(cell, place, 1, 1, [...x.events(cell, LONG), press(P, f, x.wipe ? { wipe: true } : {}), other(P + 13 * S, y, f)]), reached: reachedBy([x]) }); } } return out; }

/** G6: what the second and the third device do while the first one's press meets the fault. All three have the data from one backup, and the first one took it over last. */
const THREE: Record<string, (f: Feature) => Ev[]> = {
  'same+same': (f) => [press(P + 6 * S, f, { d: 1 }), press(P + 9 * S, f, { d: 2 })], 'takeOver+same': (f) => [does(P + 6 * S, 'takeOver', 1), press(P + 13 * S, f, { d: 2 })],
  'other+restore': (f) => [other(P + 6 * S, 'call', f, { d: 1 }), does(P + 13 * S, 'restore', 2)], 'other+other': (f) => [other(P + 6 * S, 'call', f, { d: 1 }), press(P + 9 * S, 'patch', { d: 2, w: 'w3' })],
};
function g6(): Cell[] { const out: Cell[] = []; for (const f of FEATURES) for (const x of FAULTY) { const place = oneOf(x, f, Object.keys(THREE).length); if (place) for (const [k, then] of Object.entries(THREE)) { const cell = `G6/${f}/${x.name}/${k}/${place}${TAG}`; out.push({ cell, story: () => story(cell, place, 3, 1, [does(0, 'restore', 1), does(4 * S, 'restore', 2), does(9 * S, 'takeOver'), ...x.events(cell, LONG), press(P, f, x.wipe ? { wipe: true } : {}), ...then(f)]), reached: reachedBy([x]) }); } } return out; }

/** G7: the first time is G1. What fails until it is over (a full disk) begins to fail then. */
const NTH = [2, 3, 6], COUNTED: What[] = ['io-read', 'io-write', 'io-after'].flatMap((n) => PLACES.map((p) => faultOf(n, p))).concat(['disk-full', 'shelf-error', 'shelf-silent', 'shelf-lost'].map((n) => faultOf(n)));
function g7(): Cell[] { const out: Cell[] = []; for (const f of FEATURES) for (const x of COUNTED) for (const place of ['store', 'folder'] as const) { const no = x.not(f, place) ?? (x.name.endsWith('@keys') ? 'the place of the keys is asked once in a press (told: 1 of 240 such cells got to a second time)' : undefined); if (no) { skip(no, NTH.length * AFTER.length); continue; } for (const n of NTH) { const y = nthOf(x, n); for (const a of AFTER) { const cell = `G7/${f}/${y.name}/${a}/${place}${TAG}`; out.push({ cell, story: () => faulted(cell, [y], f, place, a), reached: reachedBy([y]) }); } } } return out; }

/** G8: a folder for each device, and one of backups that they share. A place of the disk fails the first time it is asked in the press, or the fifth. */
const ON_NODE: What[] = [...['io-read', 'io-write', 'io-after', 'io-emfile', 'io-eacces', 'io-short'].flatMap((n) => NODE_FAULTS.find((k) => k.f === n)!.p!.flatMap((p) => [1, 5].map((i) => nthOf(faultOf(n, p, undefined, NODE_FAULTS), i)))), faultOf('io-gone', undefined, undefined, NODE_FAULTS), faultOf('disk-full'), { name: 'leftover', not: () => undefined, events: (c) => [{ t: P - 10, d: 0, b: 0, k: 'leftover', x: hash(c) % 1000 }], fired: byName('leftover') }, HAPPEN[0], ...['hand over', 'answered', ...WHERE_NODE].map(killAt)], AFTER8: After[] = ['reopen', 'again', 'otherTab', 'otherDevice'];
function g8(): Cell[] { const out: Cell[] = []; for (const f of FEATURES) for (const x of ON_NODE) for (const a of AFTER8) { const cell = `G8/${f}/${x.name}/${a}/folder${TAG}`; out.push({ cell, story: () => ({ ...faulted(cell, [x], f, 'folder', a), node: true }), reached: reachedBy([x]) }); } return out; }
// ---------------------------------------------------------------- G9: Node, two faults
/** The press that stays under way until something else has been done: nothing of it is in a block for so long. */
const OPEN_FOR = (ms: number): Ev => ({ t: P - 20, d: -1, b: -1, k: 'fault', f: 'pool-slow', ms: 30 * S, n: 1, x: ms });
const disk = (t: number, f: string, at: string, o: Partial<Extract<Ev, { k: 'fault' }>> = {}): Ev => ({ t, d: 0, b: -1, k: 'fault', f, ms: 15 * S, n: 1, at, ...o });
type Aimed = { name: string; f: Feature[]; story: (cell: string, f: Feature) => Story; need: string[] };
const STATE: Feature[] = ['call', 'fresh', 'patch', 'batch', 'once'], MONEY: Feature[] = ['call', 'pay', 'deploy', 'key', 'steps'];
/** Shapes that a blind plant asked for (docs/STRESS.md): each is one row of the table there. */
const AIMED: Aimed[] = [
  // the record of what is under way cannot be read when somebody looks for it
  ...['io-read', 'io-emfile'].flatMap((e) => (['reopen', 'otherTab'] as const).map((a): Aimed => ({ name: `open entry unread ${e}/${a}`, f: [...FEATURES], need: [e], story: (c, f) => story(c, 'folder', 1, 2, [does(0, 'open', 0, 1), OPEN_FOR(60 * S), press(P, f), ...(a === 'reopen' ? [{ t: P + 6 * S, d: 0, b: 0, k: 'kill', in: 1, back: 1 * S } as Ev, does(P + 6 * S + 1, 'recover')] : []), disk(P + 6 * S + 2, e, 'open entry', { n: 1e9 }), press(P + 8 * S, f, { b: a === 'reopen' ? 0 : 1, w: 'w2', at: f === 'key' ? 1 : 0 }), press(P + 12 * S, f, { b: 1 })]) }))),
  // the second place does not answer when the page looks at it for the first time, and the store has lost its last writes with the power
  ...[1, 4, 10].flatMap((back) => ['io-read', 'io-emfile'].map((e): Aimed => ({ name: `power ${back} + copy unread ${e}`, f: STATE, need: ['power', e], story: (c, f) => story(c, 'folder', 1, 1, [press(P, f), { t: P + 13 * S, d: 0, b: 0, k: 'power', back }, disk(P + 13 * S + 1, e, 'copies open copy', { n: 1e9, ms: 12 * S }), press(P + 14 * S, 'call', { w: 'w2' }), press(P + 30 * S, 'call', { w: 'w3' })]) }))),
  // one file of the locks is held by another program (a scanner, a share): it can be read, and not taken away
  ...['ticket', 'gate', 'claim'].map((k): Aimed => ({ name: `lock ${k} stays`, f: MONEY, need: ['io-write'], story: (c, f) => story(c, 'folder', 1, 2, [does(0, 'open', 0, 1), ...(k === 'claim' ? [{ t: P - 15, d: 0, b: 0, k: 'leftover', x: -3 } as Ev] : []), disk(P - 10, 'io-write', `locks unlink ${k}`, { n: 1e9, ms: 150 * S, b: 0 }), press(P, f), press(P + 5 * S, f, { w: 'w2', at: f === 'key' ? 1 : 0 })]) })),
  // the disk did it and said that it did not
  ...['locks link ticket', 'locks link gate', 'locks link claim', 'journal link entry', 'shelf rename'].flatMap((at) => [1, 3].map((n): Aimed => ({ name: `done, and an error at ${at} x${n}`, f: MONEY, need: ['io-after'], story: (c, f) => story(c, 'folder', 1, 2, [does(0, 'open', 0, 1), ...(at.endsWith('claim') ? [{ t: P - 15, d: 0, b: 0, k: 'leftover', x: -3 } as Ev] : []), disk(P - 10, 'io-after', at, { n, b: 0 }), press(P, f), press(P + 6 * S, f), press(P + 9 * S, f, { b: 1, w: 'w2', at: f === 'key' ? 1 : 0 })]) }))),
  // two processes of one folder begin at the same moment, with nothing there yet
  ...['', 'io-slow', 'io-read', 'io-after', 'io-emfile'].map((e): Aimed => ({ name: `two begin at once${e && ` ${e}`}`, f: MONEY, need: e ? [e] : [], story: (c, f) => ({ ...story(c, 'folder', 1, 2, [...(e ? [{ t: 0, d: 0, b: -1, k: 'fault', f: e, ms: 20 * S, n: e === 'io-slow' ? 1e9 : 2, ...(e === 'io-slow' ? { x: 300 } : { skip: hash(c) % 40 }) } as Ev] : []), press(1, f), press(1, f, { b: 1, w: 'w2', at: f === 'key' ? 1 : 0 }), press(20 * S, f, { b: 1 })]), warm: false }) })),
  // two devices, one folder of backups, each with a press of its own
  { name: 'two devices, each its own', f: [...FEATURES], need: [], story: (c, f) => story(c, 'folder', 2, 1, [does(0, 'open', 1), press(P, f), press(P + 14 * S, 'call', { d: 1, w: 'w2' }), press(P + 28 * S, 'call', { w: 'w3' })]) },
  // the file of the backup cannot be read when a device looks whether another one went on
  ...['io-read', 'io-emfile'].flatMap((e) => [1, 1e9].flatMap((n) => [0, 1].map((d): Aimed => ({ name: `the other's backup unread ${e} ${n > 9 ? 'for long' : 'once'} on d${d}`, f: ['call', 'pay', 'once'], need: [e], story: (c, f) => story(c, 'folder', 2, 1, [does(0, 'open', 1), press(P, f), press(P + 14 * S, 'call', { d: 1, w: 'w2' }), disk(P + 27 * S, e, 'shelf open backup', { d, n, ms: 8 * S }), press(P + 28 * S, d ? 'patch' : 'call', { d, w: 'w3' }), press(P + 29 * S, f, { d: 1 - d })]) })))),
  // and with a program that carries the files from the folder of one to the folder of the other, and keeps one of two that have the same name
  ...[true, false].flatMap((one) => [3, 12].flatMap((ms) => [0, 1, 8].map((gap): Aimed => ({ name: `two devices, their folders carried ${ms} s late${one ? ', one of two kept' : ''}, ${gap} s apart`, f: ['call', 'pay'], need: [], story: (c, f) => ({ ...story(c, 'folder', 2, 1, [does(0, 'open', 1), press(P, f), press(P + gap * S, 'call', { d: 1, w: 'w2' }), press(P + 28 * S, 'call', { w: 'w3' })]), people: [{ place: 'folder', devices: 2, tabs: 1, sync: { ms: ms * S, one } }] }) })))),
  // a new machine that goes on from the backup dies on the way, and its next process has to finish that
  ...[['fs', [20, 100, 200, 300, 400, 500, 700, 900, 1100, 1300]], ['fs copies rename copy', [1, 2, 3, 4, 5, 6, 7, 8, 10, 12]], ['store write', [1, 3, 6, 9, 12]]].flatMap(([what, l]: any) => l.map((nth): Aimed => ({ name: `new machine dies at ${what} ${nth}`, f: ['call', 'pay'], need: ['kill'], story: (c, f) => story(c, 'folder', 2, 1, [press(P, f), { t: P + 14 * S, d: 1, b: 0, k: 'kill', what, nth, back: 2 * S }, press(P + 14 * S + 1, 'call', { d: 1, w: 'w2' }), press(P + 40 * S, 'call', { d: 1, w: 'w3' })]) }))),
  // this device's own store cannot be read or written while its person is at the backup
  ...(['restore', 'takeOver', 'setup'] as const).flatMap((d) => ['read', 'write'].flatMap((k) => [0, 1, 3, 6].map((skip): Aimed => ({ name: `${d}, own store fails to ${k} #${skip + 1}`, f: ['call'], need: [`io-${k}`], story: (c, f) => ({ ...story(c, 'store', 2, 1, [does(0, 'open', 1), press(P, f), disk(P + 14 * S, `io-${k}`, `store ${k}`, { d: -1, n: 3, skip }), does(P + 14 * S + 5, d), does(P + 24 * S, d, 1)]), ...(d === 'setup' ? { warm: false } : {}) }) })))),
  // shared and exclusive in one line: a backup is made while another process restores
  ...['restore', 'takeOver', 'restoreOld'].flatMap((d) => [0, 300, 2500, 6000, 12000].map((ms): Aimed => ({ name: `${d} beside a press of another process ${ms}`, f: MONEY, need: ['io-slow'], story: (c, f) => story(c, 'folder', 1, 2, [does(0, 'open', 0, 1), does(5 * S, 'backup'), { t: P - 10, d: 0, b: -1, k: 'fault', f: 'io-slow', ms: 20 * S, n: 1e9, x: 100 }, press(P, f), does(P + ms, d as any, 0, 1, d === 'restoreOld' ? 0 : undefined)]) }))),
  // the data of another device, which went on, are taken in one process while the other one is at a request that is not written down yet
  ...(['byFile', 'takeOver', 'restore'] as const).flatMap((d) => [0, 400, 1500, 3000].map((ms): Aimed => ({ name: `${d} of what another device did, beside a press ${ms}`, f: ['call', 'patch', 'key'], need: ['build-late'], story: (c, f) => story(c, 'folder', 2, 2, [does(0, 'open', 1), does(0, 'open', 0, 1), press(2 * S, 'call', { d: 1, w: 'w2' }), { t: P - 10, d: 0, b: 0, k: 'fault', f: 'build-late', ms: 20 * S, n: 1, x: 5 * S }, press(P, f), does(P + ms, d, 0, 1)]) }))),
];
/** Every kind of file write that an undisturbed press makes, in the order it first makes them. */
const WRITES = new Map<string, Promise<string[]>>();
const writesOf = (f: Feature) => { let p = WRITES.get(f); if (!p) WRITES.set(f, p = (async () => { const { listen } = await import('./node.ts'), l = new Set<string>(); listen((tab, kind, at) => { const w: any = tab.world, x = w.presses[0]; if (kind === 'write' && x && x.over === undefined && !tab.world.healed) l.add(at); }); try { await tell({ ...story('writes', 'folder', 1, 1, [press(P, f)]), node: true }); } finally { listen(undefined); } return [...l]; })()); return p; };
/** What the disk does to the process that comes after the death. */
const NEXT: [string, string][] = [['io-read', 'journal open entry'], ['io-read', 'copies open copy'], ['io-read', 'store read'], ['io-write', 'locks unlink'], ['io-write', 'journal unlink entry'], ['io-write', 'store write'], ['io-after', 'locks link'], ['io-emfile', 'open'], ['io-short', 'write']];
async function g9(): Promise<Cell[]> {
  const out: Cell[] = [], node = (s: Story): Story => ({ ...s, node: true }), firedOf = (need: string[]) => reachedBy(need.map((n) => ({ name: n, not: () => undefined, events: () => [], fired: byName(n) })));
  for (const x of AIMED) for (const f of x.f) { const cell = `G9/${f}/${x.name}`; out.push({ cell, story: () => node(x.story(cell, f)), reached: firedOf(x.need) }); }
  const all: Record<string, string[]> = process.env.GRID_WRITES ? JSON.parse(process.env.GRID_WRITES) : {}; if (!process.env.GRID_WRITES) { for (const f of FEATURES) all[f] = await writesOf(f); process.env.GRID_WRITES = JSON.stringify(all); }
  for (const f of FEATURES) for (const at of all[f] ?? []) for (const how of ['kill', 'power'] as const) for (const [e, where] of NEXT) { const cell = `G9/${f}/${how} at ${at}/then ${e} ${where}`; out.push({ cell, story: () => node(story(cell, 'folder', 1, 1, [{ t: P - 10, d: 0, b: 0, k: 'kill', what: at, nth: 1, back: 2 * S, ...(how === 'power' ? { power: 1 + hash(cell) % 10 } : {}) }, disk(P - 9, e, where, { ms: 60 * S, next: true }), press(P, f), press(P + 9 * S, f)])), reached: firedOf([how, e]) }); }
  return out;
}
/** G10. After the faults of the way to the node and back, three shapes: what was refused lands while the next one is at the wallet; it lands after the time that it had before it was paid; the no comes when the press is over. */
const WAY = ['window-never', 'window-late', 'window-reject', 'window-lost', 'window-error', 'dust', 'account', 'submit-reject', 'submit-lost', 'relay-reject', 'relay-lost', 'relay-error', 'relay-never', 'relay-late', 'node-1010', 'node-1012', 'node-1013', 'node-1014', 'pool-slow', 'pool-drop', 'idx-down', 'idx-never', 'idx-lag'].map((n) => faultOf(n)).concat(['io-write', 'io-after'].map((n) => faultOf(n, 'journal')), ['wallet asked', 'hand over', 'answered', 'put submitting'].map(killAt));
const bad = (t: number, f: string, x?: number): Ev => ({ t, d: f.startsWith('pool') ? -1 : 0, b: -1, k: 'fault', f, ms: 90 * S, n: 1, ...(x ? { x } : {}) }), seenAll = (l: string[]) => reachedBy(l.map((name) => ({ name, not: () => undefined, events: () => [], fired: byName(name) })));
function g10(): Cell[] {
  const out: Cell[] = []; for (const payer of PAYERS) for (const f of FEATURES) {
    if (f === 'pay') { skip('a payment is made and paid by the wallet connector', 1); continue; } const add = (name: string, need: string[], told: (cell: string) => Story) => { const cell = `G10/${payer}/${f}/${name}`; out.push({ cell, story: () => ({ ...told(cell), payer }), reached: seenAll(need) }); };
    for (const x of WAY) for (const a of AFTER8) add(`${x.name}/${a}`, [x.name.startsWith('kill') ? 'kill' : x.name.replace('@', ':')], (c) => faulted(c, [x], f, 'store', a));
    for (const [y, o] of [['the same', {}], ['call', { w: 'w2' }], ['patch', { w: 'w2' }], ['its like', { w: 'w2' }]] as const) for (const b of [0, 1]) if (payer === 'sends' && f === 'deploy') skip('a server that sends a deployment, says no, and is asked for it again: it can land later than 30 s, and nothing here stops the server (docs/LIMITS.md 36)'); else add(`refused, and lands at the wallet of the next/${y}/${b ? 'otherTab' : 'sameTab'}`, ['relay-reject', 'pool-slow', ...(y === 'the same' ? [] : ['window-late'])], (c) => story(c, 'store', 1, 2, [does(0, 'open', 0, 1), bad(P - 10, 'relay-reject'), bad(P - 10, 'pool-slow', 50 * S), press(P, f), bad(P + 2_500, 'window-late', 60 * S), press(P + (y === 'the same' ? 9 * S : 2_700) /* (the one that was refused is pressed again 2.7 s after that: the other one comes before it) */, y === 'call' || y === 'patch' ? y : f, { b, ...o })]));
    for (const a of AFTER8) { add(`lands after its first TTL/${a}`, ['relay-lost', 'pool-slow'], (c) => { const s = faulted(c, [], f, 'store', a); return { ...s, events: [...s.events, bad(P - 10, 'relay-lost'), bad(P - 10, 'pool-slow', 600 * S + MOVED - 15 * S), press(P + 728 * S, f)] }; }); add(`a late no/${a}`, ['window-late', 'window-reject'], (c) => { const s = faulted(c, [], f, 'store', a); return { ...s, events: [...s.events, bad(P - 10, 'window-late', 20 * S), bad(P - 10, 'window-reject')] }; }); }
  } return out;
}
export const cellsOf = async (set: string): Promise<Cell[]> => { const l = { G1: () => g1(), G2: g2, G3: g3, G4: g4, G5: g5, G6: g6, G7: g7, G8: g8, G9: g9, G10: () => g10() }[set]; if (!l) throw new Error(`no set ${set}: G1 to G10`); return l(); };

// ---------------------------------------------------------------- what is wrong
/** By the words of story.ts. What none of them fits is a false sentence only if it says so: "other" is to be read. */
const CLASSES: [string, RegExp][] = [
  ['harness', /^the harness|\bthe harness:/], ['needless question', /needless question/], ['double', /took effect .* times|and goes from d\d+, where nobody pressed it/],
  ['lost', /\black(s)? |, which the chain does not have|there is no private state|cannot be read|private state of contract \d is another|first state of the deployed|signing key of|no backup that was there holds it|does not come back|is not in the state on this device|wrote over a state|was changed$|was made from a state without/],
  ['leak', /private value is as it is/], ['dead end', /a dead end|no answer in|without an answer|lock is still held|holds a lock|does not start|did not end in|its answer came|does not end|no backup file can be made|to be decided by a time/], ['unhandled error', /that nobody took|threw/],
  ['false sentence', / said |says "|told as done|went two ways|there is one device|no whole sentence|nothing of that kind happened/],
];
export const classOf = (b: string) => CLASSES.find(([, x]) => x.test(b))?.[0] ?? 'other';
interface Line { cell: string; outcome: 'green' | 'red' | 'needless' | 'not reached'; class?: string; said?: string[]; reached: boolean; fired: Record<string, string>; missing?: string[]; allowed?: Record<string, number>; story?: Story; ms: number }
async function one(c: Cell): Promise<Line> {
  const t0 = performance.timeOrigin + Number(process.hrtime.bigint()) / 1e6; let s: Story | undefined, r: Result, first: ReturnType<Cell['reached']>;
  try { s = await c.story(); const told = tell(s), mine = last; void mine; r = await told; first = c.reached(); } catch (e: any) { return { cell: c.cell, outcome: 'red', class: 'harness', said: [String(e?.stack ?? e).slice(0, 400)], reached: false, fired: {}, story: s, ms: 0 }; }
  const reached = !first.missing.length, outcome = r.bad.length ? 'red' : !reached ? 'not reached' : r.needless ? 'needless' : 'green', ms = Math.round(performance.timeOrigin + Number(process.hrtime.bigint()) / 1e6 - t0);
  return { cell: c.cell, outcome, ...(outcome === 'red' ? { class: classOf(r.bad[0]), said: r.bad.map((b) => b.slice(0, 400)) } : outcome === 'needless' ? { class: 'needless question' } : {}), reached, fired: first.fired, ...(first.missing.length ? { missing: first.missing } : {}), ...(Object.keys(r.allowed).length ? { allowed: r.allowed } : {}), ...(outcome === 'red' || outcome === 'needless' ? { story: s } : {}), ms };
}
const readLog = (file: string): Line[] => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l) as Line]; } catch { return []; /* (cut off as it was written: told again) */ } }) : []);
function report(l: Line[]) {
  const by = (f: (x: Line) => string | undefined, m = l) => { const o = new Map<string, number>(); for (const x of m) { const k = f(x); if (k) o.set(k, (o.get(k) ?? 0) + 1); } return [...o].sort((a, b) => b[1] - a[1]); }, show = (x: [string, number][]) => x.map(([k, n]) => `${k} ${n}`).join(', ') || 'none';
  for (const set of [...new Set(l.map((x) => x.cell.split('/')[0]))]) { const m = l.filter((x) => x.cell.startsWith(`${set}/`)), not = m.filter((x) => !x.reached); console.log(`${set}: ${m.length} cells: ${show(by((x) => x.outcome, m))}; red by class: ${show(by((x) => (x.outcome === 'red' ? x.class : undefined), m))}; not reached ${(not.length / m.length * 100).toFixed(1)} % (${show(by((x) => x.missing?.join(' + '), not).slice(0, 12))}); allowed by name in: ${show(by((x) => (x.allowed ? Object.keys(x.allowed).join('+') : undefined), m))}; when the fault came: ${show(by((x) => Object.values(x.fired)[0], m))}`); }
  for (const x of l) if (x.outcome === 'red') console.log(`RED ${x.cell} [${x.class}]${x.reached ? '' : ' (its fault never came)'}: ${x.said![0]}\n    ${JSON.stringify(x.story)}`); else if (x.outcome === 'needless') console.log(`needless question: ${x.cell}`);
}

// ---------------------------------------------------------------- the stories that were found, and the cells
/** By reading the story, not by telling it: an event that is in it is taken to be needed (they were made smaller, not always to the end). near: a cell has the feature, the fault(s) and what is done after it, and what is said here is another. */
function mapOf(s: Story, cells: Set<string>): { cell: string; match: 'same' | 'near' | 'none'; why: string } {
  const none = (why: string) => ({ cell: 'none', match: 'none' as const, why }); 
  const ps = s.events.filter((e): e is Press => e.k === 'press'), ds = s.events.filter((e): e is Extract<Ev, { k: 'do' }> => e.k === 'do'), bad = s.events.filter((e) => !['press', 'do'].includes(e.k)), wishes = [...new Set(ps.map((p) => p.w))], off: string[] = [], who = s.people[0], place = who.place === 'folder' ? 'folder' : 'store';
  const nameOf = (e: any): string => (e.k === 'kill' ? (e.what ? `kill at ${e.what === 'create prepared' ? 'create reserved' : e.what}` : 'kill at an await') : e.k === 'fault' ? (e.p ? `${e.f}@${e.p}` : e.f) : e.k), faults = [...new Set(bad.map(nameOf))]; const parts = `${ps.length} presses of ${wishes.length} requests${ds.length ? `, ${ds.map((d) => d.what).join(', ')}` : ''}, ${faults.length ? faults.join(' + ') : 'no fault'}`;
  if (s.people.length > 1) off.push('two people'); if (!s.warm) off.push('the first device is not set up before'); if (who.sync) off.push('folders that a program carries to and fro'); for (const k of ['idb', 'old', 'strict'] as const) if (who[k] !== undefined && !(k === 'old' && ds.some((d) => d.what === 'oldapp'))) off.push(k); if (s.alike) off.push('two requests that end in one value'); if (ps.some((p) => p.at !== 0 && !['pay', 'deploy', 'plain'].includes(p.f))) off.push(ps.some((p) => p.at === 2) ? 'steps on the contract without private state' : 'the other contract');
  if (ps.some((p) => p.twice !== undefined)) off.push('pressed twice at once'); if (bad.some((e: any) => e.skip)) off.push('the fault comes after it went well some times'); if (bad.some((e: any) => e.nth > 1)) off.push('the page dies the n-th time it is there');
  const main = ps[0], then = [...ps.slice(1).map((p) => ({ t: p.t, d: p.d, b: p.b, what: p.w === main?.w ? 'the same' : p.f as string })), ...ds.map((d) => ({ t: d.t, d: d.d, b: d.b, what: d.what as string }))].sort((a, b) => a.t - b.t);
  if (!main) return none(`${parts}: nothing is pressed`);
  if (then.length === 2 && faults.length === 1 && !s.node && new Set([main, ...then].map((e) => e.d)).size === 3) { const w = then.map((e) => (e.what === 'the same' ? 'same' : (FEATURES as readonly string[]).includes(e.what) ? 'other' : e.what)).join('+'), cell = `G6/${main.f}/${faults[0]}/${w}/${place}`; if (cells.has(cell)) return { cell, match: 'near', why: [...off, 'which device does it, and what the other request is, are the grid\'s'].join('; ') }; }
  if (then.length > 1) return none(`${parts}: ${then.length + 1} things are done, a cell has two`);
  const x = then[0], find = (cell: string, more: string[] = []) => { const l = [...off, ...more]; return cells.has(cell) ? { cell, match: l.length ? 'near' as const : 'same' as const, why: l.join('; ') || 'the same shape; the times are the grid\'s' } : none(`${parts}: ${cell} is no cell`); };
  if (!faults.length) { if (s.node) return none(`${parts}: Node without a fault is not in the grid`); if (!x) return none(`${parts}: one press alone`); const r = x.d !== main.d ? (x.d % 3 === 2 || main.d % 3 === 2 ? 'ownBackup' : 'shares') : x.b !== main.b ? 'otherTab' : 'sameTab', dt = x.t - main.t, early = dt < 0, long = main.f === 'steps' ? 25_000 : 0; return find(`G2/${main.f}/${x.what}/${r}/${dt < 2_200 ? 'before' : dt < 7_000 + long ? 'flight' : dt < 10_000 + long ? 'landed' : 'after'}`, [...(early ? ['the other thing comes first'] : []), ...(place === 'folder' ? ['the backups are in a folder'] : [])]); }
  const a: After | undefined = !x ? 'reopen' : x.what === 'the same' ? (x.d !== main.d ? 'otherDevice' : x.b !== main.b ? 'otherTab' : 'again') : (AFTER as readonly string[]).includes(x.what) ? x.what as After : x.what === 'open' || x.what === 'recover' ? 'reopen' : undefined; const nth = (bad[0] as any).skip as number | undefined;
  if (!a && faults.length === 1 && !s.node && (FEATURES as readonly string[]).includes(x!.what)) return find(`G5/${main.f}/${faults[0]}/${x!.what}/${place}`, [...(x!.d !== main.d ? ['the other request is on another device'] : x!.b !== main.b ? ['the other request is in another tab'] : []), ...(bad.length > 1 ? ['the fault comes more than once'] : [])]);
  if (!a) return none(`${parts}: after a fault the grid does not have "${x!.what}" (this action, or another request after two faults)`); const more = !x ? ['nothing is done after it: the grid opens the page again'] : x.d !== main.d && a !== 'otherDevice' ? ['it is done on another device: the grid does it on the same one'] : [], late = !!x && bad.every((e) => e.t >= main.t + 3_000) && bad.every((e) => e.t >= x.t - 3_000);
  if (s.node) { const f = faults[0], fifth = nth !== undefined && nth > 2, cell = `G8/${main.f}/${f}${fifth ? '#5' : ''}/${a}/folder`; return faults.length > 1 ? none(`${parts}: Node has cells of one fault`) : find(cell, [...more, ...(place === 'folder' ? [] : ['the backups are in a folder in the grid'])]); }
  if (faults.length === 1 && nth) { const n = NTH.reduce((p, q) => (Math.abs(q - nth - 1) < Math.abs(p - nth - 1) ? q : p)), cell = `G7/${main.f}/${faults[0]}#${n}/${a}/${place}`; if (cells.has(cell)) { if (n === nth + 1) off.splice(off.indexOf('the fault comes after it went well some times'), 1); return find(cell, [...more, ...(bad.length > 1 ? ['the fault comes more than once'] : [])]); } }
  if (faults.length === 1) { if (faults[0] === 'kill at an await') return a === 'again' || a === 'reopen' ? find(`G4/${main.f}/${place}/${(bad[0] as any).in}`, more) : none(`${parts}: a page that dies at any await is only followed by the same press`); return find(`G1/${main.f}/${faults[0]}/${a}/${place}${late ? ' late' : ''}`, [...(!late && bad[0].t > main.t + 3_000 ? ['the fault comes later'] : []), ...more, ...(bad.length > 1 ? ['the fault comes more than once'] : [])]); }
  if (faults.length === 2) { const plain = faults.map((f) => f.replace(/@.*/, '')), i = plain.findIndex((f) => SECOND.includes(f)), y = plain[1 - i]; if (i >= 0 && FIRST.some((f) => f.name === y)) return find(`G3/${main.f}/${y}+${plain[i]}/${a}/store`, [...more, ...(place === 'folder' ? ['the backups are in a folder'] : [])]); return none(`${parts}: this pair of faults is not in the grid`); }
  return none(`${parts}: ${faults.length} faults`);
}

// ---------------------------------------------------------------- the run
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const main = async () => {
  const SET = val('--set') ?? '', LOG = val('--log'), JOBS = Number(val('--jobs') ?? 1), t0 = process.hrtime.bigint(), secs = () => Number(process.hrtime.bigint() - t0) / 1e9;
  if (has('--report')) { report(readLog(val('--report')!)); process.exit(0); }
  if (has('--map')) {
    const cells = new Set([...g1(false), ...g1(true), ...g2(), ...g3(), ...await g4(), ...g5(), ...g6(), ...g7(), ...g8(), ...await g9()].map((c) => c.cell)), n = { same: 0, near: 0, none: 0 };
    for (const file of ['found.json', 'found-node.json']) for (const [id, s] of Object.entries(JSON.parse(readFileSync(new URL(`./${file}`, import.meta.url), 'utf8')) as Record<string, Story>)) { const m = mapOf(s, cells); n[m.match]++; console.log(`${id.padEnd(5)} ${m.match.padEnd(5)} ${m.cell}${m.why ? `  (${m.why})` : ''}`); if (LOG) appendFileSync(LOG, `${JSON.stringify({ id, ...m })}\n`); }
    console.log(`map: ${n.same} same, ${n.near} near, ${n.none} none. By reading the events, not by putting the defect back: "same" is a cell of that shape, no proof that the cell turns red.`); process.exit(0);
  }
  if (val('--plant')) {
    const PKG = resolve(import.meta.dirname, '../..'), plant = (JSON.parse(readFileSync(new URL(/^G[89]$/.test(SET) ? './plants-node.json' : './plants.json', import.meta.url), 'utf8')) as { id: string; name: string; patches: { file: string; from: string; to: string }[] }[]).find((p) => p.id === val('--plant')); if (!plant) throw new Error('no such plant'); const dir = mkdtempSync(join(tmpdir(), 'cg-grid-')), log = LOG ? resolve(LOG) : join(dir, 'log.jsonl'), i = args.indexOf('--plant'), rest = args.filter((a, j) => j !== i && j !== i + 1 && a !== '--log' && args[j - 1] !== '--log');
    try {
      for (const f of ['src', 'start', 'portable', 'vault', 'support', 'package.json']) cpSync(join(PKG, f), join(dir, f), { recursive: true }); cpSync(join(PKG, 'test'), join(dir, 'test'), { recursive: true, filter: (s) => !/\/test\/(logs|lab|browser|lace|devnet|trials)(\/|$)/.test(s) }); symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir'); // (as plants.ts does)
      for (const { file, from, to } of plant.patches) { const at = join(dir, file), text = readFileSync(at, 'utf8'); if (text.split(from).length !== 2) throw new Error(`${plant.id}: the text to replace in ${file} is there ${text.split(from).length - 1} times`); writeFileSync(at, text.replace(from, () => to)); }
      spawnSync('node', ['test/stress/grid.ts', ...rest, '--log', log], { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'] }); const l = readLog(log), red = l.filter((x) => x.outcome === 'red'); let only = 0; for (const x of red) if (!(await tell(x.story!)).bad.length) { if (only++ < 3) console.log(`RED only with ${plant.id}: ${x.cell} [${x.class}] ${x.said![0].slice(0, 240)}`); }
      console.log(`${only ? 'SEEN  ' : 'UNSEEN'} ${plant.id}: ${only} of ${l.length} cells are red with it and green without: ${plant.name}`); process.exitCode = only ? 0 : 1;
    } finally { rmSync(dir, { recursive: true, force: true }); } process.exit();
  }
  let cells = await cellsOf(SET); const total = cells.length, only = val('--only'); if (only) cells = cells.filter((c) => c.cell.includes(only));
  if (has('--sample')) cells = cells.map((c) => [hash(`sample ${c.cell}`), c] as const).sort((a, b) => a[0] - b[0]).slice(0, Number(val('--sample'))).map(([, c]) => c);
  const [pi, pn] = (val('--part') ?? '1/1').split('/').map(Number); if (!(pi >= 1 && pi <= pn)) throw new Error('--part i/n: 1/n to n/n'); cells = cells.filter((_, i) => i % pn === pi - 1);
  const say = process.send ? () => {} : console.log; say(`${SET}: ${total} cells${cells.length === total ? '' : `, ${cells.length} of them here`}; left out as impossible: ${[...skips].map(([k, n]) => `${n} (${k})`).join(', ') || 'none'}`); if (has('--count')) process.exit(0);
  const done = new Set(LOG ? readLog(LOG).map((x) => x.cell) : []), left = cells.filter((c) => !done.has(c.cell)); if (done.size) say(`${cells.length - left.length} are in the log already`); let lines: Line[] = [];
  if (JOBS > 1) {
    const strip = ['--part', '--jobs', '--sample', '--only'], list = left.map((c) => c.cell); lines = (await Promise.all(Array.from({ length: JOBS }, (_, j) => new Promise<Line[]>((ok, no) => { const got: Line[] = [], c = fork(fileURLToPath(import.meta.url), args.filter((a, i) => !strip.includes(a) && !strip.includes(args[i - 1])), { execArgv: ['--max-semi-space-size=64'], stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); c.on('message', (m: any) => got.push(m)); c.send(list.filter((_, i) => i % JOBS === j)); c.on('exit', (code) => (code ? no(new Error(`a worker ended with ${code}`)) : ok(got))); })))).flat();
  } else {
    const mine = process.send ? await new Promise<string[]>((ok) => process.once('message', (m) => ok(m as string[]))) : undefined, by = new Map(cells.map((c) => [c.cell, c])), until = Number(val('--minutes') ?? Infinity) * 60;
    for (const c of mine ? mine.map((n) => by.get(n)!) : left) { if (secs() > until) break; const l = await one(c); lines.push(l); if (LOG) appendFileSync(LOG, `${JSON.stringify(l)}\n`); process.send?.(l); if (has('--lines')) console.log(`${l.outcome} ${l.cell} ${JSON.stringify(l.fired)} ${l.missing ?? ''}`); }
    if (process.send) { process.disconnect!(); process.exit(0); }
  }
  report(lines); const rate = lines.length / secs() * 60; console.log(`grid ${SET}: ${lines.length} cells in ${secs().toFixed(0)} s (${rate.toFixed(0)} a minute with ${JOBS}); the ${total} of the set: about ${(total / rate).toFixed(0)} minutes`); process.exit(lines.some((l) => l.outcome === 'red') ? 1 : 0);
  };
  try { await main(); } catch (e) { console.error(e); process.exit(2); /* (chaos.ts takes every error of this process for one of a story) */ }
}
