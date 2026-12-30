// For test/stress/chaos.ts: makes stories. What was seen least comes first: a cell is a feature, a fault and how many devices and tabs there were.
import { DOES, FEATURES, type Ev, type Feature, type Story, type Who } from './story.ts';
import { MOVED, PAYERS, PLACES, type Payer } from './world.ts';

/** mulberry32: a story is its number, and what it was asked to be about. */
export const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** ms: how long it lasts; n: how often it happens in that time; x: how much. [from, to]. */
interface Kind { f: string; ms: [number, number]; n: [number, number] | 'all'; x?: [number, number]; p?: readonly string[]; /** Only where the backups lie there. */ at?: 'store' | 'folder' }
const S = 1_000, one: [number, number] = [1, 1], few: [number, number] = [1, 3];
export const FAULTS: Kind[] = [
  { f: 'build-never', ms: [60 * S, 200 * S], n: one }, { f: 'build-late', ms: [20 * S, 100 * S], n: few, x: [1 * S, 90 * S] }, { f: 'build-error', ms: [20 * S, 60 * S], n: few },
  { f: 'prove-never', ms: [60 * S, 300 * S], n: one }, { f: 'prove-late', ms: [60 * S, 300 * S], n: few, x: [5 * S, 100 * S] }, { f: 'prove-error', ms: [20 * S, 60 * S], n: few },
  { f: 'window-never', ms: [60 * S, 300 * S], n: one }, { f: 'window-late', ms: [60 * S, 300 * S], n: few, x: [5 * S, 100 * S] }, { f: 'window-reject', ms: [60 * S, 90 * S], n: few }, { f: 'window-lost', ms: [5 * S, 40 * S], n: 'all' }, { f: 'window-error', ms: [30 * S, 60 * S], n: few }, { f: 'dust', ms: [10 * S, 40 * S], n: 'all' }, { f: 'account', ms: [3 * S, 40 * S], n: 'all' },
  { f: 'submit-reject', ms: [60 * S, 90 * S], n: few }, { f: 'submit-lost', ms: [30 * S, 60 * S], n: few }, { f: 'relay-reject', ms: [60 * S, 90 * S], n: few }, { f: 'relay-lost', ms: [60 * S, 90 * S], n: few }, { f: 'relay-error', ms: [60 * S, 90 * S], n: few }, { f: 'relay-never', ms: [60 * S, 90 * S], n: few }, { f: 'relay-late', ms: [60 * S, 90 * S], n: few, x: [10 * S, 200 * S] },
  { f: 'node-1010', ms: [30 * S, 60 * S], n: few }, { f: 'node-1012', ms: [30 * S, 60 * S], n: few }, { f: 'node-1013', ms: [30 * S, 60 * S], n: few }, { f: 'node-1014', ms: [30 * S, 60 * S], n: few },
  { f: 'pool-slow', ms: [60 * S, 120 * S], n: few, x: [5 * S, 200 * S] }, { f: 'pool-drop', ms: [60 * S, 120 * S], n: few }, { f: 'land-fail', ms: [60 * S, 120 * S], n: one }, { f: 'land-part', ms: [60 * S, 120 * S], n: one },
  { f: 'idx-down', ms: [2 * S, 90 * S], n: 'all' }, { f: 'idx-500', ms: [2 * S, 40 * S], n: few }, { f: 'idx-never', ms: [5 * S, 90 * S], n: 'all' }, { f: 'idx-lag', ms: [20 * S, 150 * S], n: 'all', x: [1, 25] }, { f: 'idx-shrink', ms: [5 * S, 60 * S], n: 'all', x: [2, 12] }, { f: 'idx-flap', ms: [20 * S, 150 * S], n: 'all', x: [2, 15] }, { f: 'idx-junk', ms: [5 * S, 40 * S], n: few },
  { f: 'io-read', ms: [20 * S, 60 * S], n: few, p: PLACES }, { f: 'io-read', ms: [2 * S, 30 * S], n: 'all', p: PLACES }, { f: 'io-write', ms: [20 * S, 60 * S], n: few, p: PLACES }, { f: 'io-write', ms: [2 * S, 30 * S], n: 'all', p: PLACES }, { f: 'io-after', ms: [20 * S, 60 * S], n: few, p: PLACES }, { f: 'disk-full', ms: [5 * S, 90 * S], n: 'all' }, { f: 'io-slow', ms: [3 * S, 30 * S], n: 'all', x: [50, 1500] },
  { f: 'shelf-error', ms: [3 * S, 60 * S], n: 'all', at: 'store' }, { f: 'shelf-silent', ms: [3 * S, 60 * S], n: 'all', at: 'store' }, { f: 'shelf-lost', ms: [10 * S, 60 * S], n: few, at: 'store' }, { f: 'shelf-slow', ms: [10 * S, 60 * S], n: 'all', x: [500, 8 * S], at: 'store' },
  { f: 'paper-perm', ms: [10 * S, 60 * S], n: 'all', at: 'folder' }, { f: 'paper-full', ms: [5 * S, 60 * S], n: 'all', at: 'folder' }, { f: 'paper-loses', ms: [5 * S, 30 * S], n: 'all', at: 'folder' }, { f: 'paper-hang', ms: [5 * S, 30 * S], n: 'all', at: 'folder' }, { f: 'paper-write', ms: [5 * S, 60 * S], n: 'all', at: 'folder' },
];
/** Only of the disk under Node (node.ts). io-gone: the folder is away for a while (a share, a disk that was taken off). */
const NP = ['store', 'journal', 'copies', 'locks', 'shelf', 'root'] as const;
export const NODE_FAULTS: Kind[] = [
  ...FAULTS.filter((x) => x.p && x.f !== 'disk-full').map((x) => ({ ...x, p: NP })), { f: 'io-emfile', ms: [20 * S, 60 * S], n: few, p: NP }, { f: 'io-emfile', ms: [1 * S, 20 * S], n: 'all', p: NP }, { f: 'io-eacces', ms: [20 * S, 60 * S], n: few, p: NP }, { f: 'io-eacces', ms: [2 * S, 30 * S], n: 'all', p: NP },
  { f: 'io-short', ms: [20 * S, 90 * S], n: 'all', p: NP }, { f: 'io-short', ms: [20 * S, 90 * S], n: few, p: NP }, { f: 'io-gone', ms: [100, 2 * S], n: 'all' }, { f: 'io-gone', ms: [2 * S, 40 * S], n: 'all' },
];
export const HAPPENS = ['kill', 'power', 'freeze', 'clock', 'app-wipe'] as const, NAMES = [...new Set([...FAULTS.map((x) => x.f), ...HAPPENS])], NAMES_ = NAMES;
/** Where a page dies: at the hand-over, right after it, at a write or a read of a place, in the middle of a proof. */
export const WHERE = ['hand over', 'answered', 'store', 'create reserved', 'put submitting', 'put submitted', 'put landed', 'put refused', 'remove', 'copies', 'shelf', 'keys', 'prove', 'wallet asked', 'fetch', 'build'];
export const WHERE_NODE = ['fs journal link', 'fs journal rename', 'fs journal unlink', 'fs journal fsync', 'fs copies', 'fs copies rename', 'fs locks link', 'fs locks unlink', 'fs locks', 'fs shelf', 'fs shelf rename', 'fs root']; const ON_DISK = ['io-read', 'io-write', 'io-after', 'io-emfile', 'io-eacces', 'io-short', 'io-gone', 'disk-full', 'leftover', 'power', 'kill'];
/** What can go wrong with a program: the disk of a browser is another one. */ export const NODE_NAMES = [...new Set([...NAMES, ...NODE_FAULTS.map((x) => x.f), 'leftover'])];
export interface Aim { /** Node: coinCheck, whatever the dice say. */ coins?: boolean; /** Where a disk fails, in every story. */ place?: string; node?: true; /** Every story has such a payer (see world.ts); left out: one in sixteen. */ payer?: Payer | 'any'; /** Every story types its texts in both forms (I540, I572); in every story that can have one a request leaves no private state (I551). */ typed?: true; leaves?: true; feature?: Feature; fault?: string; does?: string; devices?: number; tabs?: number }
export function make(seed: number, aim: Aim = {}): Story {
  const d = dice(seed), int = (a: number, b: number) => a + Math.floor(d() * (b - a + 1)), pick = <T>(l: readonly T[]) => l[Math.floor(d() * l.length)], chance = (p: number) => d() < p, ALL = aim.node ? [...FAULTS.filter((x) => !x.p), ...NODE_FAULTS] : FAULTS, NAMES = aim.node ? NODE_NAMES : NAMES_, kind = ALL.find((x) => x.f === aim.fault);
  const devices = aim.devices ?? (chance(0.45) ? 1 : chance(0.6) ? 2 : int(3, 4)), tabs = aim.tabs ?? (chance(0.35) ? 1 : chance(0.6) ? 2 : int(3, 4)), people = devices > 1 && chance(0.2) ? 2 : 1;
  const place = (n: number): Who['place'] => kind?.at ?? (n > 1 ? (chance(0.65) ? 'store' : 'folder') : chance(0.5) ? 'store' : chance(0.6) ? 'folder' : 'file'), who = (n: number): Who => { const p = place(n); return { place: p, devices: n, tabs, ...(chance(0.06) ? { strict: false } : {}), ...(aim.does === 'oldapp' || chance(0.12) ? { old: true as const } : {}), ...(chance(0.12) ? (aim.node ? { screen: true as const } : { idb: true as const }) : {}), ...(p === 'folder' && n > 1 && chance(0.5) ? { sync: { ms: int(2, 40) * S, one: chance(0.5) } } : {}) }; };
  const crowd = people === 2 ? [who(Math.ceil(devices / 2)), who(Math.max(1, Math.floor(devices / 2)))] : [who(devices)], events: Ev[] = [], all = crowd.reduce((n, p) => n + p.devices, 0), warm = chance(0.75);
  // presses come in bunches, so that they lie over one another, in all the tabs
  const bunches = int(1, 3); let t = warm ? 0 : int(0, 3) * S, n = 0; const names: { w: string; f: Feature; at: number; who: number }[] = [], whoOf = (dev: number) => { let k = 0; for (let i = 0; i < crowd.length; i++) { k += crowd[i].devices; if (dev < k) return i; } return 0; }, keyed = new Set<string>();
  const add = (b: number) => {
    const at = t, dev = b === 0 && chance(0.6) ? 0 : int(0, all - 1), many = int(1, 4);
    for (let i = 0; i < many; i++) {
      const where = chance(0.6) ? dev : int(0, all - 1), old = names.filter((x) => x.who === whoOf(where)), again = old.length && chance(0.45) ? pick(old) : undefined; let f = again?.f ?? (i === 0 && b === 0 && aim.feature ? aim.feature : chance(0.3) && aim.feature ? aim.feature : pick(FEATURES)); let c = again?.at ?? int(0, 1);
      if (f === 'key' && !again) { const k = `${whoOf(where)} ${c}`; if (keyed.has(k)) { f = 'call'; } else keyed.add(k); }
      const x = again ?? { w: `w${++n}`, f, at: c, who: whoOf(where) }; if (!again) names.push(x);
      events.push({ t: at + (chance(0.5) ? int(0, 400) : int(0, 9 * S)), d: where, b: int(0, tabs - 1), k: 'press', w: x.w, f: x.f, at: x.at, ...(chance(0.25) ? { twice: chance(0.5) ? int(0, 50) : int(50, 20 * S) } : {}), ...((aim.fault === 'app-wipe' && i === 0) || chance(0.1) ? { wipe: true as const } : {}) });
    }
    return { at, dev };
  };
  const fault = (name: string, at: number, dev: number) => {
    const b = chance(0.5) ? -1 : int(0, tabs - 1);
    if (name === 'kill') { const back = chance(0.5) ? int(100, 3 * S) : int(3 * S, 60 * S); events.push({ t: Math.max(0, at - int(0, 200)), d: dev, b: b < 0 ? 0 : b, k: 'kill', back, ...(aim.node && chance(0.6) ? { what: pick(WHERE_NODE), nth: chance(0.4) ? 1 : int(2, 60) } : chance(0.6) ? { what: pick(WHERE), nth: chance(0.7) ? 1 : int(2, 6) } : { in: int(1, aim.node ? 1500 : 220) }) }); }
    else if (name === 'leftover') events.push({ t: Math.max(0, at + int(-1 * S, 8 * S)), d: dev, b: 0, k: 'leftover', x: int(0, 999) });
    else if (name === 'power') events.push({ t: at + int(500, 40 * S), d: dev, b: 0, k: 'power', back: int(1, 10) }); else if (name === 'freeze') events.push({ t: at + int(0, 20 * S), d: dev, b: b < 0 ? 0 : b, k: 'freeze', ms: chance(0.5) ? int(1, 60) * S : int(60, 900) * S }); else if (name === 'clock') events.push({ t: at + int(0, 5 * S), d: dev, b: 0, k: 'clock', x: chance(0.5) ? pick([-1, 1]) * int(1, 60) * S : chance(0.6) ? int(1, 60) * 60 * S : -int(1, chance(0.8) ? 7 : 60) * 60 * S });
    else if (name === 'app-wipe') { /* on a press, above */ } else { const x = pick(ALL.filter((y) => y.f === name)); events.push({ t: Math.max(0, at + int(-1 * S, chance(0.7) ? 500 : 12 * S)), d: chance(0.6) ? dev : -1, b, k: 'fault', f: x.f, ms: int(...x.ms), n: x.n === 'all' ? 1e9 : int(...x.n), ...(x.p ? { p: aim.place ?? pick(x.p) } : {}), ...(x.x ? { x: int(...x.x) } : {}), ...(x.n !== 'all' && x.p && chance(0.6) ? { skip: int(1, aim.node ? 60 : 25) } : {}) });
      // the wallet says no, or nothing, and the transaction is under way all the same, for a while
      if (/^(relay|node)-/.test(name) && chance(0.5)) events.push({ t: Math.max(0, at - 1 * S), d: -1, b: -1, k: 'fault', f: 'pool-slow', ms: 60 * S, n: int(1, 3), x: int(15, 120) * S }); }
  };
  /** What two tabs, two devices, or a tab and what was open before it do to one another shows only when their moments lie close together. */
  const close = (at: number) => {
    const l = events.filter((e): e is Extract<Ev, { k: 'press' }> => e.k === 'press' && e.t >= at); if (!l.length) return; const e = pick(l), here_ = whoOf(e.d), others = Array.from({ length: all }, (_, i) => i).filter((i) => i !== e.d && whoOf(i) === here_), roll = d();
    if (chance(0.2)) { // its page dies as it goes, and when it is over, or nearly, it is pressed in all the others at once
      events.push({ t: Math.max(0, e.t - 10), d: e.d, b: e.b, k: 'kill', what: pick(['answered', 'hand over', 'put submitted', 'put landed']), nth: 1, back: int(1, 40) * S }); const t2 = e.t + int(7 * S, 20 * S); for (let i = 1; i < Math.max(3, Math.min(tabs, 4)); i++) events.push({ ...e, t: t2 + int(0, 60), b: (e.b + i) % Math.max(tabs, 2), twice: undefined } as Ev); return;
    }
    if (chance(0.1) && others.length && crowd[here_].place === 'store') { // another device gets a file while the store is not reached, and both go on
      const o = pick(others), t2 = e.t + int(12 * S, 20 * S); events.push({ t: t2, d: o, b: 0, k: 'do', what: 'open' }, { t: t2 + 100, d: o, b: -1, k: 'fault', f: 'shelf-error', ms: int(3, 15) * S, n: 1e9 }, { t: t2 + 200, d: o, b: 0, k: 'do', what: 'byFile' }); for (const y of [o, e.d]) events.push({ t: t2 + int(4 * S, 25 * S), d: y, b: 0, k: 'press', w: `w${++n}`, f: pick(['call', 'fresh', 'batch']), at: e.at }); return;
    }
    if (crowd[here_].old && chance(0.4)) { events.push({ t: Math.max(0, e.t + int(-4 * S, 6 * S)), d: crowd.slice(0, here_).reduce((n_, p) => n_ + p.devices, 0), b: 0, k: 'do', what: 'oldapp', x: d() }); return; } // the new version of the app is opened over the data of the app before, at that moment
    if (chance(0.12)) { // midnight-js does not come back with the transaction, and the person stops it
      events.push({ t: Math.max(0, e.t - 5), d: e.d, b: -1, k: 'fault', f: chance(0.6) ? 'build-never' : 'build-late', ms: int(60, 200) * S, n: 1, x: int(20, 120) * S }, { ...e, w: `w${++n}`, f: pick(['deploy', 'deploy', 'call', 'steps', 'key']), twice: undefined } as Ev, { t: e.t + int(10, 90) * S, d: e.d, b: e.b, k: 'do', what: 'cancel' }); return;
    }
    if (chance(0.12)) { // it is refused, by the wallet or by a node, and perhaps lives on; and the same is pressed again
      const w = `w${++n}`, f = pick(['pay', 'pay', 'call', 'batch', 'deploy', 'steps']), at = e.t + int(8, 30) * S, no = pick(['submit-reject', 'relay-reject', 'relay-reject', 'relay-reject', 'node-1010', 'node-1012', 'node-1014']); events.push({ t: at, d: e.d, b: -1, k: 'fault', f: no, ms: 60 * S, n: 1 }); if (chance(0.65)) events.push({ t: at, d: -1, b: -1, k: 'fault', f: 'pool-slow', ms: 60 * S, n: 2, x: int(30, 120) * S });
      events.push({ ...e, t: at + 5, w, f, twice: undefined } as Ev, { ...e, t: at + int(3, 60) * S, b: chance(0.7) ? e.b : int(0, tabs - 1), w, f, twice: undefined } as Ev); return;
    }
    if (chance(0.2)) { // a restore is being written in one tab, and another one is pressed
      const t2 = e.t + int(0, 20 * S); events.push({ t: Math.max(0, t2 - 100), d: e.d, b: -1, k: 'fault', f: 'shelf-slow', ms: int(5, 30) * S, n: 1e9, x: int(300, 5000) }, ...(chance(0.6) ? [{ t: Math.max(0, t2 - 50), d: e.d, b: -1, k: 'fault', f: 'io-slow', ms: int(3, 12) * S, n: 1e9, x: int(50, 1200) } as Ev] : []), { t: t2, d: e.d, b: 0, k: 'do', what: pick(['restore', 'byFile', 'restoreOld', 'restoreOld', 'takeOver']), x: d() }); for (let i = 0; i < 2; i++) events.push({ t: t2 + int(50, 4 * S), d: e.d, b: tabs > 1 ? 1 + int(0, tabs - 2) : 0, k: 'press', w: `w${++n}`, f: pick(['call', 'fresh', 'patch']), at: e.at }); return;
    }
    if (roll < 0.3 && others.length) { events.push({ ...e, t: e.t + int(1 * S, 40 * S), d: pick(others), b: int(0, tabs - 1), twice: undefined } as Ev); if (chance(0.5)) events.push({ t: Math.max(0, e.t - 100), d: -1, b: -1, k: 'fault', f: 'pool-slow', ms: 60 * S, n: 1, x: int(20, 120) * S }); } // the same on another device, perhaps while it is not decided
    else if (roll < 0.55) events.push({ ...e, t: e.t + (chance(0.6) ? int(6 * S, 15 * S) : int(0, 60 * S)), b: tabs > 1 ? (e.b + 1) % tabs : e.b, twice: undefined } as Ev); // the same again, about when the first is over
    else if (roll < 0.75) events.push({ t: Math.max(0, e.t + int(-2 * S, 9 * S)), d: e.d, b: int(0, tabs - 1), k: 'do', what: pick(['restore', 'takeOver', 'byFile', 'undo', 'setup'] as const), x: d() });
    else if (crowd[here_].old) events.push({ t: Math.max(0, e.t + int(-6 * S, 9 * S)), d: all - 1 >= 0 ? crowd.slice(0, here_).reduce((n_, p) => n_ + p.devices, 0) : 0, b: 0, k: 'do', what: 'oldapp', x: d() });
    else if (others.length) events.push({ t: e.t + int(0, 25 * S), d: pick(others), b: int(0, tabs - 1), k: 'do', what: pick(['restore', 'byFile', 'takeOver'] as const), x: d() });
  };
  const fits = (f: string) => { const at = ALL.find((x) => x.f === f)?.at; return !at || crowd.some((p) => p.place === at); };
  for (let b = 0; b < bunches; b++) {
    const { at, dev } = add(b); if (b === 0 && aim.fault) fault(aim.fault, at, dev); for (let i = int(b === 0 && aim.fault ? 0 : 0, 2); i > 0; i--) { let f = aim.node && chance(0.5) ? pick(ON_DISK) : pick(NAMES); while (!fits(f)) f = pick(NAMES); fault(chance(0.2) ? 'kill' : f, at, dev); }
    if (b === 0 && aim.does) events.push({ t: at + int(0, 15 * S), d: dev, b: int(0, tabs - 1), k: 'do', what: aim.does as any, x: d() }); if (chance(0.45)) events.push({ t: at + int(0, 30 * S), d: chance(0.6) ? dev : int(0, all - 1), b: int(0, tabs - 1), k: 'do', what: pick(DOES.filter((x) => (x !== 'without' && x !== 'stopKeeping' && x !== 'forget' && x !== 'restoreOld') || chance(0.3))), x: d() });
    if (chance(0.6)) close(at); t += chance(0.5) ? int(1, 20) * S : int(20, 120) * S;
  }
  // I424: a request whose envelope came through and whose answer was lost, so it is made anew; and an envelope from then is restored by hand on another device, where nobody presses it.
  // (dice of its own: every other story stays what its number says)
  const own = dice(seed ^ 0x2f6e2b1), among = (a: number, b: number) => a + Math.floor(own() * (b - a + 1)), k = crowd.findIndex((p) => p.place === 'store' && p.devices > 1);
  if (k >= 0 && own() < 0.12) {
    const from = crowd.slice(0, k).reduce((m, p) => m + p.devices, 0), a = from, b = from + among(1, crowd[k].devices - 1), t2 = t + among(5, 30) * S, f = own() < 0.6 ? 'deploy' : (['call', 'pay', 'plain'] as const)[among(0, 2)];
    events.push({ t: t2, d: a, b: 0, k: 'fault', f: 'shelf-lost', ms: 20 * S, n: among(1, 3) }, { t: t2 + 100, d: a, b: 0, k: 'press', w: `w${++n}`, f, at: 0 }, { t: t2 + among(30, 60) * S, d: b, b: 0, k: 'do', what: 'restoreOld', x: -among(2, 7) });
  }
  // I460: whoever pays is not known only to pay. (dice of its own, as above)
  const his = dice(seed ^ 0x51a7c3d), payer = aim.payer && aim.payer !== 'any' ? aim.payer : aim.payer || his() < 1 / 16 ? PAYERS[Math.floor(his() * 3)] : undefined;
  // A server that sends, says no, and whose transaction lands more than 30 s later, when the same was made anew: nothing here can stop that server (docs/LIMITS.md 36). So what it sent lands sooner here; what it does to ANOTHER press comes below, and in G10
  if (payer === 'sends') for (const e of events) if (e.k === 'fault' && e.f === 'pool-slow') e.x = Math.min(e.x ?? 0, 12 * S) /* (and a block, and the indexer) */;
  if (payer) {
    const from = (a: number, b: number) => a + Math.floor(his() * (b - a + 1)), roll = his(), t2 = t + from(5, 30) * S, w = `w${++n}`, f = (['call', 'fresh', 'patch', 'batch', 'plain', 'steps', 'deploy'] as const)[from(0, 6)], one_ = { d: 0, b: 0, k: 'press', w, f, at: 0 } as const, wrong = (t: number, f: string, ms: number, x?: number): Ev => ({ t, d: f.startsWith('pool') ? -1 : 0, b: -1, k: 'fault', f, ms, n: 1, ...(x ? { x } : {}) });
    if (roll < 0.35) events.push(wrong(t2, 'relay-reject', 60 * S), wrong(t2, 'pool-slow', 60 * S, (payer === 'sends' ? from(4, 12) : from(35, 90)) * S), { ...one_, t: t2 + 5 }, wrong(t2 + 2_500, 'window-late', 90 * S, from(20, 80) * S), his() < 0.2 && payer !== 'sends' /* (docs/LIMITS.md 36) */ ? { ...one_, t: t2 + from(6, 12) * S } : { ...one_, t: t2 + from(2_600, 4_200) /* (before the first one is pressed again) */, w: `w${++n}`, f: his() < 0.5 ? f : 'call' }); // it was refused and went, and the next one is at the wallet when it lands
    else if (roll < 0.55) for (let i = events.length - 1; i >= 0; i--) { const e = events[i]; if (e.k === 'fault' && /-never$/.test(e.f)) events.splice(i, 1); } // (its second press comes twelve minutes later: nobody would have stopped, for all that time, what never answers)
    if (roll >= 0.35 && roll < 0.55) events.push(wrong(t2, 'relay-lost', 60 * S), wrong(t2, 'pool-slow', 60 * S, 600 * S + MOVED - 15 * S), { ...one_, t: t2 + 5 }, { ...one_, t: t2 + from(724, 732) * S }); // it lands after the time that it had before it was paid
    else if (roll >= 0.55 && roll < 0.75) events.push(wrong(t2, 'window-late', 60 * S, from(9, 60) * S), wrong(t2, 'window-reject', 90 * S), { ...one_, t: t2 + 5 }, { ...one_, t: t2 + from(12, 90) * S }); // the no comes when the press is over
  }
  if (chance(0.3)) for (const e of events) if (e.k === 'press' && e.f === 'steps') e.at = 2; // steps on the contract without private state: only their own record and the envelope know of them (I383)
  // coinCheck: every third story of Node. (dice of its own, as above) In half of them, what matters of it: one is refused, another request gets its coin, and the first one is pressed again
  const hers = dice(seed ^ 0x7c01), coins = !!aim.node && (aim.coins || hers() < 1 / 3);
  if (coins && hers() < 0.5) {
    const from = (a: number, b: number) => a + Math.floor(hers() * (b - a + 1)), t2 = t + from(5, 30) * S, f = (['call', 'fresh', 'patch', 'batch', 'plain'] as const)[from(0, 4)], w = `w${++n}`, on = (t: number, w: string, f: any, at: number, b = 0): Ev => ({ t, d: 0, b, k: 'press', w, f, at }), bad = (t: number, f: string, x?: number): Ev => ({ t, d: f.startsWith('pool') ? -1 : 0, b: -1, k: 'fault', f, ms: 60 * S, n: 1, ...(x ? { x } : {}) });
    events.push(bad(t2, hers() < 0.7 ? 'relay-reject' : 'submit-reject'), bad(t2, 'pool-slow', from(35, 120) * S), on(t2 + 5, w, f, 0), bad(t2 + 9 * S, 'pool-slow', from(60, 300) * S), on(t2 + 9 * S + 5, `w${++n}`, hers() < 0.5 ? 'call' : 'fresh', 1, crowd[0].tabs > 1 ? 1 : 0), on(t2 + from(13, 40) * S, w, f, 0));
  }
  // I540: the same text in the other Unicode form at every other press. I541: circuits that hand the private state back as it was; there, one is refused and another one goes after it. (dice of its own, as above)
  const its = dice(seed ^ 0x1540541), typed = its() < 1 / 6 || !!aim.typed, same = !aim.leaves && !payer && people === 1 && devices === 1 && !crowd[0].old && its() < 1 / 4;
  if (same) { const from = (a: number, b: number) => a + Math.floor(its() * (b - a + 1)), t2 = t + from(5, 30) * S, on = (t: number, f: Feature): Ev => ({ t, d: 0, b: 0, k: 'press', w: `w${++n}`, f, at: 0 }); events.push({ t: t2, d: 0, b: -1, k: 'fault', f: its() < 0.5 ? 'submit-reject' : 'relay-reject', ms: 20 * S, n: 1 }, on(t2 + 5, (['call', 'fresh', 'patch', 'batch'] as const)[from(0, 3)]), on(t2 + from(2_300, 3_500) /* (before the first one is pressed again) */, (['call', 'fresh', 'patch', 'batch'] as const)[from(0, 3)])); }
  // I551: a request that leaves no private state, and what comes after it: a backup from before is tried, and the person takes part anew. (dice of its own, as above)
  const last = dice(seed ^ 0x1551570), leaves = !payer && !same && people === 1 && devices === 1 && !crowd[0].old && (last() < 1 / 5 || !!aim.leaves);
  if (leaves) {
    const from = (a: number, b: number) => a + Math.floor(last() * (b - a + 1)), t2 = t + from(5, 30) * S, on = (t: number, w: string, f: Feature): Ev => ({ t, d: 0, b: from(0, tabs - 1), k: 'press', w, f, at: 0 }), w = `w${++n}`, roll = last();
    events.push(on(t2 - 4 * S, `w${++n}`, 'call'), on(t2 + 5 * S, w, 'leave'), on(t2 + from(20, 60) * S, `w${++n}`, (['call', 'fresh', 'patch', 'batch', 'steps'] as const)[from(0, 4)]));
    if (roll < 0.3) events.push({ t: t2 + 5 * S - 10, d: 0, b: 0, k: 'kill', what: (['answered', 'put landed', 'hand over', 'store'] as const)[from(0, 3)], nth: 1, back: from(1, 20) * S }); else if (roll < 0.5) events.push({ t: t2 + 5 * S - 10, d: 0, b: -1, k: 'fault', f: last() < 0.5 ? 'submit-reject' : 'relay-reject', ms: 20 * S, n: 1 });
    if (last() < 0.4) events.push({ t: t2 + from(12, 40) * S, d: 0, b: from(0, tabs - 1), k: 'do', what: (['restore', 'takeOver', 'restoreOld', 'byFile'] as const)[from(0, 3)], x: last() }); if (last() < 0.4) events.push(on(t2 + from(6, 30) * S, w, 'leave'));
  }
  return { ...(leaves ? { leaves: true as const } : {}), ...(typed ? { typed: true as const } : {}), ...(same ? { same: true as const } : {}), ...(aim.node ? { node: true as const } : {}), ...(coins ? { coins: true as const } : {}), ...(payer ? { payer } : {}), seed, people: crowd, warm, events: events.map((e) => (e.k === 'fault' && e.d === -1 ? e : e)).sort((a, b) => a.t - b.t) };
}
