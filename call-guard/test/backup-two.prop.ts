// start/backup.ts with two devices of one person, two tabs on each, and a store that is down, slow, loses the answer or the envelope: random histories
// of requests, take-overs, forgetBackup(), continueWithout(), another place, reloads, and events in the middle of a request (while the wallet asks,
// right before the journal says "submitting"). The judge reads no verdict of the code; it knows only which requests a state came through:
//   a  a request never goes from a state that lacks a request the other device had sent, unless a person was told on this device and pressed again
//      after it, or the store could not be reached during that press (I163, I195)
//   b  an envelope of one device is only ever replaced by one of the other when that one holds everything it led to
//   c  while the backups go to the store, every request that goes is in the envelope that is there, or at the latest when its result is told, or that says 'behind' (I162, I196)
//   d  the wallet is not asked for a request that is stopped for the backup, when the store answered and nothing changed while it was made (I197)
//   f  the envelope of a device that keeps its backups somewhere else since says so (I198)
//   g  as it comes (without strict: false, which one history in four has), nothing goes that its envelope could not be written for; only what is lost between that and the hand-over goes, and says so (I248)
//   e  there is a way on: from wherever it ended, the buttons the sentences name lead to a request that goes
//   node test/backup-two.prop.ts          FC_RUNS=1000 FC_SEED=1 node test/backup-two.prop.ts          SURVEY=1 node test/backup-two.prop.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { openBox } from '../portable/index.ts';
import { ADDR, memoryWorld, type Hooks } from './start.fixture.ts';
import { Device, Paper, Person, SPEC, SPEC2, said, wait, type Call, type Page } from './backup-first.fixture.ts';

const RUNS = Number(process.env.FC_RUNS ?? 60), SEED = process.env.FC_SEED ? Number(process.env.FC_SEED) : (Date.now() ^ (process.pid << 8)) >>> 0;
type Way = 'store' | 'file' | 'window';
type Mode = 'up' | 'error' | 'silent' | 'lost answers';
type Mid = { t: 'store'; mode: Mode } | { t: 'lose' } | { t: 'take' } | { t: 'other tab' };
type Op = { t: 'vote'; d: number; tab: number; c: number; at?: 'asked' | 'submitting'; mid?: Mid } | { t: 'store'; mode: Mode; slow: boolean } | { t: 'lose' } | { t: 'take' | 'without' | 'forget' | 'reload' | 'by hand'; d: number } | { t: 'setUp'; d: number; with: Way } | { t: 'idle' };
const D = fc.integer({ min: 0, max: 1 }), mode = fc.constantFrom<Mode>('up', 'up', 'up', 'error', 'silent', 'lost answers');
const mid: fc.Arbitrary<Mid> = fc.oneof({ weight: 3, arbitrary: fc.constant({ t: 'other tab' as const }) }, { weight: 2, arbitrary: fc.constant({ t: 'take' as const }) }, { weight: 2, arbitrary: fc.record({ t: fc.constant('store' as const), mode }) }, { weight: 1, arbitrary: fc.constant({ t: 'lose' as const }) });
const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 10, arbitrary: fc.record({ t: fc.constant('vote' as const), d: D, tab: D, c: D }) },
  { weight: 5, arbitrary: fc.record({ t: fc.constant('vote' as const), d: D, tab: D, c: D, at: fc.constantFrom('asked' as const, 'submitting' as const), mid }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('store' as const), mode, slow: fc.boolean() }) }, { weight: 2, arbitrary: fc.constant({ t: 'lose' as const }) },
  { weight: 5, arbitrary: fc.record({ t: fc.constant('take' as const), d: D }) }, { weight: 2, arbitrary: fc.record({ t: fc.constant('without' as const), d: D }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('forget' as const), d: D }) },
  { weight: 3, arbitrary: fc.record({ t: fc.constant('reload' as const), d: D }) }, { weight: 5, arbitrary: fc.record({ t: fc.constant('setUp' as const), d: D, with: fc.constantFrom<Way>('store', 'store', 'file', 'window') }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('by hand' as const), d: D }) }, { weight: 1, arbitrary: fc.constant({ t: 'idle' as const }) });

/** One request that was handed over. led: every request its next state came through, itself the last one. */
interface Went { d: number; c: number; id: string; led: string[]; /** The person had decided on this device to go on beside the other one. */ apart: boolean; without: boolean; /** The store could not be reached at some moment of the press. */ dark: boolean; press: Press; held: Promise<boolean>; /** Its device backs up somewhere else since, and could not tell the store so. */ alone: boolean }
interface Press { d: number; dark: boolean; asked: number; mid: boolean; behind?: boolean; /** The store lost everything in the milliseconds after its envelope was written: nobody can know. */ lost?: boolean }
interface Side { dev: Device; pages: (Page | undefined)[]; calls: Map<Page, Map<number, Call>>; code: string; told: boolean; apart: boolean; without: boolean; place: Way | null; paper: Paper; /** Told that what is in the store is an old one. */ older: boolean; /** The store was away when it moved its backups to a file. */ darkMove: boolean }
const count = new Map<string, number>(); const saw = (k: string) => { count.set(k, (count.get(k) ?? 0) + 1); };
const IDS = /#[AB]\d+#/g, SPECS = [SPEC, SPEC2], TELLS = /press the same button once more|press the backup button once more|There is no backup of this device in the app's store/;
const TIMING = { waitMs: 400, fileMs: 120, laterMs: 40, retryMs: 25, tidyMs: 5, backupMs: 80 };

async function run(ops: Op[], strict: boolean): Promise<void> {
  const io = memoryWorld(), p = new Person(io), log: string[] = [], went: Went[] = [], states = new Map<string, string[]>(), of = new Map<string, { c: number; led: string[] }>(); let n = 0;
  const sides: Side[] = [0, 1].map(() => ({ dev: new Device(io), pages: [undefined, undefined], calls: new Map(), code: '', told: false, apart: false, without: false, place: null, paper: new Paper(), older: false, darkMove: false }));
  const name: (string | undefined)[] = [undefined, undefined]; /* in the envelopes */ const doing: Press[] = []; /** What was asked of the store while it was away is given up by then. */ let awake = 0; const dark = () => p.shelf.mode === 'error' || p.shelf.mode === 'silent' || p.shelf.slowMs > 0;
  let middle: { at: 'asked' | 'submitting'; d: number; c: number; go: () => Promise<void> } | null = null;
  const inMiddle = async (at: 'asked' | 'submitting', d: number) => { if (middle?.at === at && middle.d === d) { const m = middle; middle = null; await m.go(); } };
  for (const [d, s] of sides.entries()) {
    const put = s.dev.journal.put.bind(s.dev.journal);
    s.dev.journal.put = async (e) => {
      if (e.phase === 'submitting') { const led = JSON.stringify(e.nextPrivateState).match(IDS) ?? []; states.set(e.nextHash!, led); for (const x of e.txIds ?? []) of.set(x, { c: e.contractAddress === ADDR ? 0 : 1, led }); await inMiddle('submitting', d); }
      return put(e);
    };
  }
  const page = async (d: number, tab: number): Promise<Page> => {
    const s = sides[d]; if (s.pages[tab]) return s.pages[tab]!;
    const hooks: Hooks & { balance?: Promise<unknown> } = {
      nextState: (cur) => { return { ...cur, votes: cur.votes + 1, log: [...(cur.log ?? []), `#${'AB'[d]}${++n}#`] }; },
      asked: () => { for (const x of doing) if (x.d === d) x.asked++; hooks.balance = inMiddle('asked', d); },
      beforeSubmit: () => { const tx = s.dev.life.handing, x = of.get(tx)!, press = doing.filter((y) => y.d === d).at(-1)!; went.push({ d, ...x, id: x.led.at(-1)!, apart: s.apart, without: s.without, dark: press.dark || dark(), press, held: p.holds(p.shelf.text, tx), alone: s.place !== 'store' && s.darkMove }); },
    };
    const y = await p.open(s.dev, { hooks, opts: strict ? {} : { strict: false }, more: { timing: TIMING, autoFile: s.paper.file(s.dev.life) } }); s.pages[tab] = y; return y;
  };
  const hear = (d: number, text: string | undefined) => { if (text && TELLS.test(text)) sides[d].told = true; if (text && /is an old one/.test(text)) sides[d].older = true; };
  const heard = (d: number) => { for (const y of sides[d].pages) for (const t of y?.texts ?? []) hear(d, t); };
  /** Which requests the states of an envelope came through, and who wrote it. */
  const inside = async (text: string) => { const all = new Set<string>(); if (!text) return { by: undefined, all }; const { payload } = await openBox(text, sides[0].code); for (const h of JSON.stringify(payload).match(/[0-9a-f]{64}/g) ?? []) for (const x of states.get(h) ?? []) all.add(x); return { by: payload.writer?.device, all }; };
  const judge = async (x: Went) => {
    const at = `${x.id} (${log.join('; ')})`;
    if (x.dark) saw('went with the store away'); if (x.apart) saw('went beside the other device, knowingly');
    if (!x.apart && !x.dark) for (const y of went) { if (y === x) break; if (y.d !== x.d && y.c === x.c && !x.led.includes(y.id) && !y.apart && !y.without && !y.press.behind && !y.alone) assert.fail(`a: two devices from one state: ${x.id} does not come after ${y.id}, and nobody was told: ${at}`); }
    if (sides[x.d].place === 'store' && !x.without && !x.apart) { if (!(await x.held) && !x.press.behind && !x.press.lost && !(await inside(p.shelf.text)).all.has(x.id)) assert.fail(`c: it went without its envelope, and its result does not say so: ${at}`); saw(`${x.press.behind ? 'went behind' : 'went in its envelope'}${strict ? '' : ' (strict: false)'}`);
      if (strict && x.press.behind && !x.press.mid) assert.fail(`g: it went without its envelope: ${at}`); }
  };
  const vote = async (d: number, tab: number, c: number, nested = false): Promise<any> => {
    const s = sides[d]; if (!s.code) return null; const y = await page(d, tab); let calls = s.calls.get(y); if (!calls) s.calls.set(y, calls = new Map());
    let call = calls.get(c); if (!call) { const j = await y.join(SPECS[c]); if (!j.ok) { log.push(`${'AB'[d]}: ${j.advice.code}`); return null; } calls.set(c, call = j.contract.callTx as Call); }
    const press: Press = { d, dark: dark(), asked: 0, mid: nested }; for (const x of doing) x.mid = true; const from = went.length, mode0 = p.shelf.mode, began = performance.now(); doing.push(press);
    const r = await call.vote(`v${++n}`); doing.splice(doing.indexOf(press), 1); press.dark ||= dark(); press.behind = r.backup === 'behind';
    log.push(`${'AB'[d]}${tab} vote ${c}: ${said(r)}`); heard(d); hear(d, r.advice?.text); for (const x of went.slice(from)) if (x.press === press) await judge(x);
    assert.ok(!['app-config', 'backup-failed'].includes(r.advice?.code), log.join('; ')); if (!r.ok && /^(backup-first|changed-elsewhere)$/.test(r.advice.code)) saw(`stopped: ${r.advice.code}`);
    if (!r.ok && /^(backup-first|changed-elsewhere)$/.test(r.advice.code) && !press.mid && !p.shelf.slowMs && mode0 !== 'lost answers' && began > awake) assert.equal(press.asked, 0, `d: the wallet was asked for a request that was stopped for certain: ${log.join('; ')}`);
    return r;
  };
  const set = (d: number, text: string, brought: boolean, /** What is there is what this device has already: what its person knows of it stays. */ same = false) => { const s = sides[d]; heard(d); s.apart = brought ? s.older || (same && s.apart) : s.told || s.apart; s.told = s.older = false; hear(d, text); };
  const named = async (d: number) => { if (p.shelf.mode === 'up' && p.shelf.text) name[d] ??= (await openBox(p.shelf.text, sides[0].code)).payload.writer?.device; };
  const take = async (d: number) => {
    const s = sides[d], other = sides[1 - d]; const y = await page(d, 0), r = s.code ? await y.takeOver() : await y.restoreBackup(null, other.code); log.push(`${'AB'[d]} takes over: ${r.ok} ${r.advice.code}`);
    if (r.ok) { s.code ||= other.code; s.place = 'store'; s.without = false; s.apart = s.older || (r.advice.code === 'backup-same' && s.apart); /* (the same data once more: what its person knows of it stays) */ if (s.older) saw('took an old one over, knowingly'); s.told = s.older = false; saw('took over'); await named(d); } hear(d, r.advice.text);
  };
  const setUp = async (d: number, way: Way) => {
    const s = sides[d]; if (!s.code) return; heard(d); const y = await page(d, 0), r = await y.setUpBackup({ with: way }); log.push(`${'AB'[d]} sets up ${way}: ${r.ok} ${r.advice.code}`);
    if (r.ok) { const brought = way === 'store' && ['restored', 'backup-older', 'backup-same'].includes(r.advice.code); const was = s.place; set(d, r.advice.text, brought, r.advice.code === 'backup-same'); s.place = way; s.without = false; if (way !== 'store' && was === 'store') { s.darkMove = dark() || p.shelf.mode !== 'up'; const now = async () => (p.shelf.text && !s.darkMove ? (await openBox(p.shelf.text, sides[0].code)).payload.writer : undefined), done = (x: Awaited<ReturnType<typeof now>>) => !x || x.left || x.device !== name[d]; for (let i = 0; i < 100 && !done(await now()); i++) await wait(5); /* (waited for laterMs at most by the button) */ assert.ok(done(await now()), `f: the envelope of a device that backs up elsewhere now does not say so: ${log.join('; ')}`); } await wait(3); } else hear(d, r.advice.text);
    return r;
  };
  /** A file the other device makes now, brought here by hand. */
  const byHand = async (d: number) => {
    const s = sides[d], other = sides[1 - d]; if (!s.place || !other.place) return; const f = await (await page(1 - d, 0)).makeBackup(); if (!f.ok) return; const r = await (await page(d, 0)).restoreBackup(f.file, f.code); log.push(`${'AB'[d]} restores a file of the other: ${r.ok} ${r.advice.code}`); hear(d, r.advice.text);
    if (r.ok && r.advice.code !== 'backup-older') { s.told = s.older = false; s.apart = s.place !== 'store'; saw('restored by hand'); } // (two devices with files by hand only: nothing tells one of the other, docs/LIMITS.md)
  };
  const without = async (d: number) => { const s = sides[d]; if (!s.code) return; heard(d); const r = await (await page(d, 0)).continueWithout(); log.push(`${'AB'[d]} without: ${r.code}`); if (r.code === 'backup-without') { set(d, '', false); s.without = true; } else hear(d, r.text); return r; };
  const store = (m: Mode, slow = false) => { if (dark()) awake = performance.now() + 250; p.shelf.mode = m; p.shelf.slowMs = slow ? 15 : 0; for (const x of doing) if (dark()) x.dark = true; log.push(`store ${m}${slow ? ' slow' : ''}`); };
  const reload = (d: number) => { for (const y of sides[d].pages) y?.stop(); sides[d].pages = [undefined, undefined]; log.push(`${'AB'[d]} reload`); };
  try {
    const a = await page(0, 0); sides[0].code = await p.ready(a); sides[0].place = 'store'; for (const [c, spec] of SPECS.entries()) assert.ok((await a.joinAsNew(spec, { votes: 0, c, log: [] })).ok); await vote(0, 0, 0); await vote(0, 0, 1); await named(0);
    for (const o of ops) {
      if (o.t === 'vote') {
        if (o.at && o.mid) { const m = o.mid; middle = { at: m.t === 'other tab' ? 'submitting' : o.at, /* (one wallet window at a time in all tabs, I171) */ d: o.d, c: o.c, go: async () => { for (const x of doing) x.mid = true; log.push(`(in the middle, ${o.at}:`); if (m.t === 'store') store(m.mode); else if (m.t === 'lose') { p.shelf.data.clear(); log.push('lost'); if (o.at === 'submitting') for (const x of doing) x.lost = true; } else if (m.t === 'take') { if (sides[0].code) await take(1 - o.d); } else await vote(o.d, 1 - o.tab, 1 - o.c, true); log.push(')'); saw(`in the middle: ${m.t}`); } }; }
        await vote(o.d, o.tab, o.c); middle = null;
      } else if (o.t === 'store') store(o.mode, o.slow); else if (o.t === 'lose') { p.shelf.data.clear(); log.push('lost'); } else if (o.t === 'take') await take(o.d); else if (o.t === 'setUp') await setUp(o.d, o.with); else if (o.t === 'without') await without(o.d); else if (o.t === 'reload') reload(o.d); else if (o.t === 'by hand') await byHand(o.d); else if (o.t === 'idle') await wait(40);
      else if (o.t === 'forget' && sides[o.d].code) { const r = await (await page(o.d, 0)).forgetBackup(); log.push(`${'AB'[o.d]} forgets: ${r.code}`); if (r.code === 'backup-forgotten' || (r.code === 'backup-not-found' && sides[o.d].place === 'store')) sides[o.d].place = null; hear(o.d, r.text); }
    }
    // b: every write there was. An envelope is known by the states in it: which requests each came through
    for (const w of p.shelf.puts) if (w.ok && w.over && w.over !== w.text) { const was = await inside(w.over), now = await inside(w.text); if (was.by !== now.by) { saw('one device wrote after the other'); for (const x of was.all) assert.ok(now.all.has(x), `b: the envelope of the other device was replaced by one that lacks ${x}: ${log.join('; ')}`); } }
    // e: the store is there again, and on either device the buttons lead on
    store('up'); await wait(260);
    for (const d of [1, 0]) if (sides[d].code) { let r: any = await vote(d, 0, 0); for (let i = 0; i < 4 && !r?.ok; i++) { const s = await setUp(d, 'store'); if (s?.ok && !s.confirmed) assert.ok((await sides[d].pages[0]!.confirmCode(s.code)).ok); r = await vote(d, 0, 0); } if (!r?.ok) { await without(d); await without(d); r = await vote(d, 0, 0); saw('only without a backup'); } assert.ok(r?.ok, `e: no way on for ${'AB'[d]}: ${log.join('; ')}`); }
  } finally { for (const s of sides) for (const y of s.pages) y?.stop(); }
}

let steps = 0; const t = performance.now(), found = new Map<string, string[]>();
/** SURVEY=1: goes on after a failure and lists them (for code that is known to be wrong). */
const survey = async (go: Promise<void>) => { try { await go; } catch (e) { if (!process.env.SURVEY) throw e; const m = String((e as Error).message), k = m.slice(0, 2); found.set(k, [...(found.get(k) ?? []), m]); } };
try { await fc.assert(fc.asyncProperty(fc.array(op, { minLength: 3, maxLength: 14, size: 'max' }), fc.integer({ min: 0, max: 3 }), async (ops, loose) => { steps += ops.length; await survey(run(ops, loose !== 0)); }), { numRuns: RUNS, seed: SEED, endOnFailure: !!process.env.FC_NO_SHRINK }); }
catch (e) { console.error(`FC_SEED=${SEED}`); throw e; }
console.log(`ok two devices, two tabs, one store: ${RUNS} histories, ${steps} events (FC_SEED=${SEED}, ${Math.round((performance.now() - t) / 1000)} s): ${[...count].sort().map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const [k, v] of found) console.log(`${k} ${v.length} histories, the shortest: ${v.sort((a, b) => a.length - b.length)[0]}`);
process.exit(0);
