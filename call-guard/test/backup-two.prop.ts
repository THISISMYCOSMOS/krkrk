// start/backup.ts with two devices of one person, two tabs on each, and a store that is down, slow, loses the answer or the envelope: random histories
// of requests, take-overs, forgetBackup(), continueWithout(), another place, reloads, and events in the middle of a request (while the wallet asks,
// right before the journal says "submitting"). The judge reads no verdict of the code; it knows only which requests a state came through:
//   a  a request never goes from a state that lacks a request the other device had sent, unless a person was told on this device and pressed again
//      after it, or the store could not be reached during that press (I163, I195)
//   b  an envelope of one device is only ever replaced by one of the other when that one holds everything it led to, or a person was told that the two are apart and chose their own (I271)
//   c  while the backups go to the store, every request that goes is in the envelope that is there, or at the latest when its result is told, or that says 'behind' (I162, I196)
//   d  the wallet is not asked for a request that is stopped for the backup, when the store answered and nothing changed while it was made (I197)
//   f  the envelope of a device that keeps its backups somewhere else since says so (I198)
//   g  as it comes (without strict: false, which one history in four has), nothing goes that its envelope could not be written for: it is there at the hand-over, whatever the result says later; only what is lost between that and the hand-over goes, and says so (I248)
//   e  there is a way on: from wherever it ended, each of the ways the sentences name (the backup button, takeOver(), the question answered with 1, or with 2) leads to a request that goes, with a backup
//   j  what goes on from a backup its device has left, or from a file, asks its person once before the first new request (I273), and nobody else is asked
//   h  what a button says of the two is true: "newer" and "holds everything" only of data that came through every request in the backup, "restored" only when it is all here, "went separate ways" only
//      when each has something the other lacks, "goes on with its own data" only when nothing of it changed; nothing of this device that landed goes away unless the person was told and chose (I271, I272)
//   node test/backup-two.prop.ts          FC_RUNS=1000 FC_SEED=1 node test/backup-two.prop.ts          SURVEY=1 node test/backup-two.prop.ts
import { slow } from './virtual-clock.ts';
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { openBox } from '../portable/index.ts';
import { ADDR, memoryWorld, type Hooks } from './start.fixture.ts';
import { Device, Paper, Person, SPEC, SPEC2, edit, said, wait, type Call, type Page } from './backup-first.fixture.ts';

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
/** What each contract of a device came through; open: what its unfinished requests would lead to. */ type Logs = string[][] & { open?: Set<string> };
interface Press { d: number; dark: boolean; asked: number; mid: boolean; /** Something happened to the store, or the other device took over, in the middle of it. */ struck?: boolean; behind?: boolean; /** The store lost everything in the milliseconds after its envelope was written: nobody can know. */ lost?: boolean }
interface Side { dev: Device; /** What is here came with a file of the other one. */ byHand?: boolean; pages: (Page | undefined)[]; calls: Map<Page, Map<number, Call>>; code: string; told: boolean; apart: boolean; without: boolean; place: Way | null; paper: Paper; /** Told that what is in the store is an old one. */ older: boolean; /** What is here came from a backup that need not hold everything, and nobody was asked about it yet (I273). maybe: another one was restored since and said nothing of it: a whole one, or one with nothing new in it. */ behind: boolean | 'maybe'; /** The question was answered in this page, and the press that answered it did not go: another page knows nothing of the answer, and asks as well. */ answered?: Page; /** The store was away when it moved its backups to a file. */ darkMove: boolean; /** Every request there was when it said last that the two are apart: the answer to that stands for them, whatever was pressed in between (I271). */ knew: Set<string> }
const count = new Map<string, number>(); const saw = (k: string) => { count.set(k, (count.get(k) ?? 0) + 1); };
const IDS = /#[AB]\d+#/g, SPECS = [SPEC, SPEC2], TELLS = /press the same button once more|press the backup button once more|There is no backup of this device in the app's store|went separate ways/;
slow({ ms: 0.05 }); // (every step of WebCrypto takes a little, as on a machine at rest: where work costs nothing no envelope is ever late, and the model is blind to a request that goes before it)
const TIMING = { waitMs: 400, fileMs: 120, laterMs: 40, retryMs: 25, tidyMs: 5, backupMs: 80 };

async function run(ops: Op[], strict: boolean, route: number): Promise<void> {
  const io = memoryWorld(), p = new Person(io), log: string[] = [], went: Went[] = [], states = new Map<string, string[]>(), of = new Map<string, { c: number; led: string[] }>(); let n = 0;
  const sides: Side[] = [0, 1].map(() => ({ dev: new Device(io), pages: [undefined, undefined], calls: new Map(), code: '', told: false, apart: false, without: false, place: null, paper: new Paper(), older: false, behind: false, darkMove: false, knew: new Set<string>() }));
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
  const hear = (d: number, text: string | undefined) => { if (text && TELLS.test(text)) sides[d].told = true; if (text && /is an old one/.test(text)) sides[d].older = true; if (text && /went separate ways/.test(text)) sides[d].knew = new Set(went.map((x) => x.id)); };
  const heard = (d: number) => { for (const y of sides[d].pages) for (const t of y?.texts ?? []) hear(d, t); };
  /** Which requests the states of an envelope came through, and who wrote it. */
  const inside = async (text: string) => { const all = new Set<string>(); if (!text) return { by: undefined, all }; const { payload } = await openBox(text, sides[0].code); for (const h of JSON.stringify(payload).match(/[0-9a-f]{64}/g) ?? []) for (const x of states.get(h) ?? []) all.add(x); return { by: payload.writer?.device, all }; };
  /** What was replaced in the store by a person who had been told that the two are apart. */
  const knowingly = new Set<string>(), /** Requests that are in neither device's data any more, or will not be, since a person who had been told chose the other side. */ dropped = new Set<string>();
  const drop = async (d: number, before: string[][], text: string, own: boolean) => { const has = new Set((await logs(d)).flat()); for (const x of before.flat()) if (!has.has(x)) dropped.add(x); if (own) for (const x of (await inside(text)).all) if (!has.has(x)) dropped.add(x); };
  /** h. text: the backup this press compared this device with; before: what this device came through until then. */
  const logs = async (d: number) => { const y = await page(d, 0), out: Logs = []; for (const spec of SPECS) out.push(((await y.vault.forContract(spec.contractAddress).get(spec.privateStateId!)) as { log?: string[] } | null)?.log ?? []); out.open = new Set((await y.guard.pending()).entries.flatMap((e: any) => states.get(e.nextHash) ?? [])); return out; };
  const came = (d: number, r: { ok: boolean; advice: { code: string; text: string } }) => { if (r.ok && r.advice.code === 'restored') sides[d].behind = /requests made after that may be missing from it/.test(r.advice.text) || (sides[d].behind || sides[d].answered ? 'maybe' : false); };
  const truth = async (d: number, r: { ok: boolean; advice: { code: string; text: string } }, text: string, before: Logs, told: boolean) => {
    const now = await logs(d), has = new Set(now.flat()), had = new Set(before.flat()), sent = (x: string) => went.some((y) => y.id === x), there = [...(await inside(text)).all].filter(sent), lacks = there.filter((x) => !has.has(x)), t = r.advice.text, at = `${'AB'[d]}: ${t} (${log.join('; ')})`;
    /** Nothing changed; or what another contract lacked came in, and it says so; or a request that was here already, under way, landed. */ const kept = (say: string) => before.every((l, c) => l.join() === now[c].join() || (now[c].join().startsWith(l.join()) && (/did not have is restored/.test(say) || now[c].slice(l.length).every((x) => before.open!.has(x)))));
    if (/is newer than|holds everything in the file/.test(t)) { saw('said: newer, or the same'); assert.deepEqual(lacks, [], `h: "newer" of data that lacks ${lacks}: ${at}`); }
    if (r.advice.code === 'restored') assert.deepEqual(lacks, [], `h: "restored" without ${lacks}: ${at}`);
    if (/goes on with its own data now/.test(t)) { saw('chose this device'); assert.ok(told || (lacks.length > 0 && lacks.every((x) => sides[d].knew.has(x))), `h: nobody was told before: ${at}`); assert.ok(kept(t), `h: "its own data", which changed (${JSON.stringify(before)} -> ${JSON.stringify(now)}): ${at}`); }
    if (/went separate ways/.test(t) && !r.ok) { saw('said: apart'); assert.ok(lacks.length > 0 && [...had].some((x) => sent(x) && !there.includes(x)), `h: "separate ways", and one of the two has nothing the other lacks (${lacks}): ${at}`); }
    const lost = [...had].filter((x) => sent(x) && !has.has(x)); if (lost.length) { saw('chose the backup'); assert.ok((told || lost.every((x) => sides[d].knew.has(x))) && r.ok, `h: ${lost} of this device is gone, and nobody was told: ${at}`); }
    if (!r.ok) { assert.ok(kept(t), `h: it says that nothing changed (${JSON.stringify(before)} -> ${JSON.stringify(now)}): ${at}`); assert.ok(!/app's team/.test(t) && /press|restore|once more|try again|check your connection|Type 1/i.test(t), `h: no next step: ${at}`); }
  };
  const judge = async (x: Went) => {
    const at = `${x.id} (${log.join('; ')})`;
    if (x.dark) saw('went with the store away'); if (x.apart) saw('went beside the other device, knowingly');
    if (!x.apart && !x.dark) for (const y of went) { if (y === x) break; if (y.d !== x.d && y.c === x.c && !x.led.includes(y.id) && !y.apart && !y.without && !y.press.behind && !y.alone && !dropped.has(y.id)) assert.fail(`a: two devices from one state: ${x.id} does not come after ${y.id}, and nobody was told: ${at}`); }
    if (sides[x.d].place === 'store' && !x.without && !x.apart) { if (!(await x.held) && !x.press.behind && !x.press.lost && !(await inside(p.shelf.text)).all.has(x.id)) assert.fail(`c: it went without its envelope, and its result does not say so: ${at}`); saw(`${x.press.behind ? 'went behind' : 'went in its envelope'}${strict ? '' : ' (strict: false)'}`);
      if (strict && x.press.behind && !x.press.mid) assert.fail(`g: it went without its envelope: ${at}`);
      // (at the hand-over, not when its result is told: an envelope that came later saves nobody whose device is lost in between)
      if (strict && !x.press.struck && !x.dark) { assert.ok(await x.held, `g: it went before its envelope was there: ${at}`); saw('its envelope was there first'); } }
  };
  const vote = async (d: number, tab: number, c: number, nested = false): Promise<any> => {
    const s = sides[d]; if (!s.code) return null; const y = await page(d, tab); let calls = s.calls.get(y); if (!calls) s.calls.set(y, calls = new Map());
    let call = calls.get(c); if (!call) { const j = await y.join(SPECS[c]); if (!j.ok) { log.push(`${'AB'[d]}: ${j.advice.code}`); return null; } calls.set(c, call = j.contract.callTx as Call); }
    const puts = p.shelf.puts.length, press: Press = { d, dark: dark(), asked: 0, mid: nested }; for (const x of doing) x.mid = true; const from = went.length, mode0 = p.shelf.mode, began = performance.now(); doing.push(press);
    let r = await call.vote(`v${++n}`); if (went.some((x) => x.press === press)) assert.ok(s.behind !== true, `j: it went from an older backup, and nobody was asked: ${log.join('; ')}`);
    if (r.advice?.code === 'backup-gap') { saw('asked about requests since the backup'); assert.equal(press.asked, 0); assert.ok(s.behind || press.mid || (s.answered && s.answered !== y), `j: asked about an older backup, and none came in: ${log.join('; ')}`); s.behind = false; r = await call.vote(`v${++n}`); s.answered = went.slice(from).some((x) => x.press === press) ? undefined : y; } doing.splice(doing.indexOf(press), 1); press.dark ||= dark(); press.behind = r.backup === 'behind';
    log.push(`${'AB'[d]}${tab} vote ${c}: ${said(r)}`); heard(d); hear(d, r.advice?.text); for (const x of went.slice(from)) if (x.press === press) await judge(x);
    assert.ok(!['app-config', 'backup-failed'].includes(r.advice?.code), log.join('; ')); if (!r.ok && /^(backup-first|changed-elsewhere)$/.test(r.advice.code)) saw(`stopped: ${r.advice.code}`);
    if (!r.ok && /^(backup-first|changed-elsewhere)$/.test(r.advice.code) && !press.mid && !p.shelf.slowMs && mode0 !== 'lost answers' && began > awake && p.shelf.puts.length === puts /* (nobody wrote there meanwhile) */) assert.equal(press.asked, 0, `d: the wallet was asked for a request that was stopped for certain: ${log.join('; ')}`);
    return r;
  };
  const set = (d: number, text: string, brought: boolean, /** What is there is what this device has already: what its person knows of it stays. */ same = false) => { const s = sides[d]; heard(d); s.apart = brought ? s.older || (same && s.apart) : s.told || s.apart; s.told = s.older = false; hear(d, text); };
  const named = async (d: number) => { if (p.shelf.mode === 'up' && p.shelf.text) name[d] ??= (await openBox(p.shelf.text, sides[0].code)).payload.writer?.device; };
  /** This device read only that in this press: the other one wrote nothing in between. */ const saw1 = (d: number, from: number, text: string) => p.shelf.gave.slice(from).every((g) => g.to !== sides[d].dev.life || g.text === text || p.shelf.puts.some((w) => w.text === g.text && w.by === g.to));
  const take = async (d: number) => {
    const s = sides[d], other = sides[1 - d]; const y = await page(d, 0), before = await logs(d), text = p.shelf.text, calm = !doing.length && p.shelf.mode === 'up', from = p.shelf.gave.length; heard(d); const told = s.told; const r = s.code ? await y.takeOver() : await y.restoreBackup(null, other.code), quiet = calm && saw1(d, from, text); log.push(`${'AB'[d]} takes over: ${r.ok} ${r.advice.code}`); came(d, r); if (quiet && text) { await truth(d, r, text, before, told); const w = (await openBox(text, other.code || sides[0].code)).payload.writer; if (r.advice.code === 'restored' && w?.device !== name[d]) assert.equal(s.behind === true, !!(w?.left || w?.gap), `j: ${r.advice.text} (${log.join("; ")})`); } await whole(d, r, text, quiet); if (r.ok && (told || s.knew.size)) await drop(d, before, text, false); if (r.ok && r.advice.code === 'restored') s.knew = new Set();
    if (r.ok) { s.code ||= other.code; s.place = 'store'; s.without = false; s.apart = s.older || (/^backup-(same|older)$/.test(r.advice.code) && s.apart); /* (nothing came: what its person knows of it stays) */ if (s.older) saw('took an old one over, knowingly'); s.told = s.older = false; saw('took over'); await named(d); } hear(d, r.advice.text); return r;
  };
  /** What is in the store is here already, and it holds everything: the question of the backup before it is over. */
  const whole = async (d: number, r: { ok: boolean; advice: { code: string } }, text: string | undefined, quiet: boolean) => { const s = sides[d]; if (!r.ok || !s.behind || (r.advice.code !== 'backup-same' && (quiet || r.advice.code !== 'backup-older' /* (the other one wrote in the middle: the last look may have found the same) */))) return; if (!quiet || !text) { s.behind = 'maybe'; return; } const w = (await openBox(text, s.code || sides[0].code)).payload.writer; if (!w?.left && !w?.gap) s.behind = false; };
  const setUp = async (d: number, way: Way, pick?: '1' | '2') => {
    const s = sides[d]; if (!s.code) return; heard(d); let told = s.told; const y = await page(d, 0), before = await logs(d), text = p.shelf.text, calm = !doing.length && p.shelf.mode === 'up', from = p.shelf.puts.length, gave = p.shelf.gave.length;
    const r = await y.setUpBackup({ with: way, ...(pick ? { showCode: async () => {}, ask: async (q: string) => { if (!/Type 1 or 2/.test(q)) return null; told = s.told = true; saw(`asked, and answered ${pick}`); return pick; } } : {}) }); log.push(`${'AB'[d]} sets up ${way}${pick ? ` (${pick})` : ''}: ${r.ok} ${r.advice.code}`);
    came(d, r); const quiet = calm && saw1(d, gave, text), own = r.ok && /goes on with its own data now/.test(r.advice.text); if (own) for (const x of [text, ...p.shelf.puts.slice(from).map((w) => w.text)]) knowingly.add(x); if (quiet && text && way === 'store') await truth(d, r, text, before, told); if (way === 'store') await whole(d, r, text, quiet); if (r.ok && told) await drop(d, before, text, own);
    if (r.ok) { const brought = way === 'store' && !own && ['restored', 'backup-older', 'backup-same'].includes(r.advice.code); const was = s.place; set(d, r.advice.text, brought, /^backup-(same|older)$/.test(r.advice.code)); s.place = way; s.without = false; if (way !== 'store' && was === 'store') { s.darkMove = dark() || p.shelf.mode !== 'up'; const now = async () => (p.shelf.text && !s.darkMove ? (await openBox(p.shelf.text, sides[0].code)).payload.writer : undefined), done = (x: Awaited<ReturnType<typeof now>>) => !x || x.left || x.device !== name[d]; for (let i = 0; i < 100 && !done(await now()); i++) await wait(5); /* (waited for laterMs at most by the button) */ assert.ok(done(await now()), `f: the envelope of a device that backs up elsewhere now does not say so: ${log.join('; ')}`); } await wait(3); } else hear(d, r.advice.text);
    return r;
  };
  /** Nothing is in the store any more. A device that came by hand and backs up elsewhere never saw what was there, and nothing there says that it goes on (docs/LIMITS.md). */
  const emptied = () => { for (const s of sides) if (s.byHand && s.place !== 'store') s.apart = true; };
  /** A file the other device makes now, brought here by hand. */
  const byHand = async (d: number) => {
    const s = sides[d], other = sides[1 - d], anew = !s.code; if ((!s.place && !anew) || !other.place) return; heard(d); const told = s.told, before = await logs(d); const f = await (await page(1 - d, 0)).makeBackup(); if (!f.ok) return; const r = await (await page(d, 0)).restoreBackup(f.file, f.code); log.push(`${'AB'[d]} restores a file of the other: ${r.ok} ${r.advice.code}`); hear(d, r.advice.text); came(d, r); if (r.ok && told) await drop(d, before, '', false);
    s.byHand ||= r.ok; if (r.ok && anew) { s.code = f.code; s.place = ((await (await page(d, 0)).vault.record('backup')) as { place?: Way } | null)?.place ?? null; saw(`came by hand${s.place ? '' : ', the store away'}`); if (s.place && s.behind) s.behind = 'maybe'; /* (what the store had was taken over in the same press) */ }
    if (r.ok && r.advice.code !== 'backup-older') { s.told = s.older = false; s.apart = s.place !== 'store' && other.place !== 'store'; saw('restored by hand'); } // (two devices with files by hand only: nothing tells one of the other, docs/LIMITS.md)
  };
  const without = async (d: number) => { const s = sides[d]; if (!s.code) return; heard(d); const r = await (await page(d, 0)).continueWithout(); log.push(`${'AB'[d]} without: ${r.code}`); if (r.code === 'backup-without') { set(d, '', false); s.without = true; } else hear(d, r.text); return r; };
  const store = (m: Mode, slow = false) => { if (dark()) awake = performance.now() + 250; p.shelf.mode = m; p.shelf.slowMs = slow ? 15 : 0; for (const x of doing) if (dark()) x.dark = true; log.push(`store ${m}${slow ? ' slow' : ''}`); };
  const reload = (d: number) => { for (const y of sides[d].pages) y?.stop(); sides[d].pages = [undefined, undefined]; log.push(`${'AB'[d]} reload`); };
  try {
    const a = await page(0, 0); sides[0].code = await p.ready(a); sides[0].place = 'store'; for (const [c, spec] of SPECS.entries()) assert.ok((await a.joinAsNew(spec, { votes: 0, c, log: [] })).ok); await vote(0, 0, 0); await vote(0, 0, 1); await named(0);
    for (const o of ops) {
      if (o.t === 'vote') {
        if (o.at && o.mid) { const m = o.mid; middle = { at: m.t === 'other tab' ? 'submitting' : o.at, /* (one wallet window at a time in all tabs, I171) */ d: o.d, c: o.c, go: async () => { for (const x of doing) { x.mid = true; x.struck = m.t !== 'other tab'; } log.push(`(in the middle, ${o.at}:`); if (m.t === 'store') store(m.mode); else if (m.t === 'lose') { p.shelf.data.clear(); emptied(); log.push('lost'); if (o.at === 'submitting') for (const x of doing) x.lost = true; } else if (m.t === 'take') { if (sides[0].code) await take(1 - o.d); } else await vote(o.d, 1 - o.tab, 1 - o.c, true); log.push(')'); saw(`in the middle: ${m.t}`); } }; }
        await vote(o.d, o.tab, o.c); middle = null;
      } else if (o.t === 'store') store(o.mode, o.slow); else if (o.t === 'lose') { p.shelf.data.clear(); emptied(); log.push('lost'); } else if (o.t === 'take') await take(o.d); else if (o.t === 'setUp') await setUp(o.d, o.with); else if (o.t === 'without') await without(o.d); else if (o.t === 'reload') reload(o.d); else if (o.t === 'by hand') await byHand(o.d); else if (o.t === 'idle') await wait(40);
      else if (o.t === 'forget' && sides[o.d].code) { const r = await (await page(o.d, 0)).forgetBackup(); log.push(`${'AB'[o.d]} forgets: ${r.code}`); if (r.code === 'backup-forgotten') emptied(); if (r.code === 'backup-forgotten' || (r.code === 'backup-not-found' && sides[o.d].place === 'store')) sides[o.d].place = null; hear(o.d, r.text); }
    }
    // b: every write there was. An envelope is known by the states in it: which requests each came through
    for (const w of p.shelf.puts) if (w.ok && w.over && w.over !== w.text && !knowingly.has(w.over)) { const was = await inside(w.over), now = await inside(w.text); if (was.by !== now.by) { saw('one device wrote after the other'); for (const x of was.all) assert.ok(now.all.has(x), `b: the envelope of the other device was replaced by one that lacks ${x}: ${log.join('; ')}`); } }
    // e: the store is there again, and on either device the buttons lead on
    store('up'); await wait(260);
    for (const d of [1, 0]) if (sides[d].code) {
      let r: any = await vote(d, 0, 0); const way = (route + d) % 4;
      for (let i = 0; i < 5 && !r?.ok; i++) {
        const got: any = way === 1 && i < 3 && sides[d].place !== 'file' ? await take(d) : undefined, s = way === 1 && i < 3 ? undefined : await setUp(d, 'store', way === 2 ? '1' : way === 3 ? '2' : undefined);
        if (s?.ok && !s.confirmed) assert.ok((await sides[d].pages[0]!.confirmCode(s.code)).ok); r = await vote(d, 0, 0);
        // a request the other device stopped although its envelope had got there: this one took it over as under way, and only its time limit says that it never went. The person was told how long
        const held = [got, s, r].find((x: any) => x?.advice?.code === 'previous-call-open') as any; if (i === 1 && !r?.ok && held) { const open = (await sides[d].pages[0]!.guard.pending()).entries, gone = open.some((e: any) => !(e.txIds ?? []).some((t: string) => io.read().landed[t] !== undefined || io.read().mempool[t] !== undefined)); assert.ok(gone, `e: it waits for a request that landed: ${log.join('; ')}`); assert.match(held.advice.text, /minute|until/); saw('waited for the time limit of a request that never went'); edit(io, (x) => { x.chainTime += 40 * 60_000; }); } if (r?.ok) saw(`way on: ${['the backup button', 'takeOver()', 'the question, 1', 'the question, 2'][way]}, ${i + 1}`);
      }
      assert.ok(r?.ok, `e: no way on for ${'AB'[d]} (${way}): ${log.join('; ')}`);
    }
  } finally { for (const s of sides) for (const y of s.pages) y?.stop(); }
}

let steps = 0; const t = performance.now(), found = new Map<string, string[]>();
/** SURVEY=1: goes on after a failure and lists them (for code that is known to be wrong). */
const survey = async (go: Promise<void>) => { try { await go; } catch (e) { if (!process.env.SURVEY) throw e; const m = String((e as Error).message), k = m.slice(0, 2); found.set(k, [...(found.get(k) ?? []), m]); } };
/** Every second history begins where the two have gone separate ways, or nearly: chance alone gets there once in a hundred. A's backups move to a file, B takes the old envelope, and each goes on. */
const v = (d: number): Op => ({ t: 'vote', d, tab: 0, c: 0 }), take = (d: number): Op => ({ t: 'take', d }), moved: Op[] = [{ t: 'setUp', d: 0, with: 'window' }, take(1)], no = (d: number): Op => ({ t: 'without', d });
const BEFORE: Op[][] = [[...moved, v(0), take(1), v(1)], [...moved, v(0), take(1)], [...moved, take(1), v(1)], [...moved, v(0), take(1), v(1), { t: 'reload', d: 1 }], [take(1), v(1), no(0), no(0), v(0)], [take(1), no(0), no(0), v(0), v(1), { t: 'reload', d: 0 }],
  /* what is on B came with a file of A, the store away or not, and B's backups go somewhere else */ [{ t: 'store', mode: 'error', slow: false }, { t: 'by hand', d: 1 }, { t: 'setUp', d: 1, with: 'window' }, { t: 'store', mode: 'up', slow: false }], [take(1), v(1), { t: 'idle' }, v(0), { t: 'by hand', d: 0 }, { t: 'setUp', d: 0, with: 'file' }]];
const ops = (max: number) => fc.array(op, { minLength: 3, maxLength: max, size: 'max' }), go = async (list: Op[], loose: number) => { steps += list.length; await survey(run(list, loose !== 0, list.length)); }, o = { seed: SEED, endOnFailure: !!process.env.FC_NO_SHRINK };
/** FC_OPS='[…]': this one history, three times. */
if (process.env.FC_OPS) { for (let i = 0; i < 3; i++) await run(JSON.parse(process.env.FC_OPS), true, i); console.log('ok this history'); process.exit(0); }
/** Told that the two are apart, then another place, another contract, and then the backup after all: that is the answer (I271; seed 72710101, 2026-12-27). */
await run([{"t":"setUp","d":0,"with":"window"},{"t":"take","d":1},{"t":"vote","d":0,"tab":0,"c":0},{"t":"take","d":1},{"t":"vote","d":1,"tab":0,"c":0},{"t":"setUp","d":0,"with":"store"},{"t":"setUp","d":0,"with":"file"},{"t":"vote","d":0,"tab":0,"c":1,"at":"asked","mid":{"t":"store","mode":"up"}},{"t":"take","d":0},{"t":"vote","d":0,"tab":0,"c":0,"at":"asked","mid":{"t":"other tab"}}], false, 0);
/** I905: A moved its backups to a file, and B opened that file by hand: "same", and the two are still apart (LIMITS 45; seed 99333649, 2027-01-02). */
{ const A = { d: 0, tab: 0, c: 0 }, B = { ...A, d: 1 }, take = { t: 'take', d: 1 }, moved = [{ t: 'by hand', d: 0 }, { t: 'setUp', d: 0, with: 'file' }], open = { t: 'by hand', d: 1 }, vote = (x: object) => ({ t: 'vote', ...x });
  for (const list of [[take, ...moved, open, vote(A), vote(B)], [take, ...moved, open, vote(A)], [take, vote(B), ...moved, open, vote(A), vote(B)], [take, ...moved, vote(A), open, vote(B), vote(A), vote(B)]]) await run(list as Op[], false, 0); }
try {
  await fc.assert(fc.asyncProperty(ops(14), fc.integer({ min: 0, max: 3 }), go), { numRuns: Math.ceil(RUNS / 2), ...o });
  await fc.assert(fc.asyncProperty(ops(7), fc.integer({ min: 0, max: 3 }), fc.constantFrom(...BEFORE), (list, loose, before) => go([...before, ...list], loose)), { numRuns: Math.floor(RUNS / 2), ...o });
}
catch (e) { console.error(`FC_SEED=${SEED}`); throw e; }
console.log(`ok two devices, two tabs, one store: ${RUNS} histories, ${steps} events (FC_SEED=${SEED}, ${Math.round((performance.now() - t) / 1000)} s): ${[...count].sort().map(([k, v]) => `${k} ${v}`).join(', ')}`);
for (const [k, v] of found) console.log(`${k} ${v.length} histories, the shortest: ${v.sort((a, b) => a.length - b.length)[0]}`);
process.exit(0);
