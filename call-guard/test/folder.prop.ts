// start/backup.ts with two or three devices of one person, each with a folder of its own, and a program between the folders that brings every file late, in any order, more than once, half of it, or under
// another name, puts an older one back or takes one away (INVARIANTS I290-I293, I295): random histories of requests, take-overs, both backup buttons and reloads. The judge reads no verdict of
// the code; it knows who wrote which text, what each had taken over by then, and which requests a state came through:
//   a  a request never goes from a device in whose folder lies a readable file of another one that this one has not taken over, and the wallet is not asked for it
//   b  no name is ever written by two devices, and no device takes a file away
//   c  every request that goes is in a file in its device's folder at that moment
//   d  "another device goes on" is only said after such a file came; "cannot be read" only where one cannot be
//   h  "restored", "newer", "holds everything", "went separate ways" and "goes on with its own data" are true; nothing of a device goes away unless the person was told and chose
//   e  once the program is done, the buttons lead on, on each device; what cannot be read stays there and stops nobody
//   f  then a new device has everything back from the folder that the person did not choose against
//   g  "your backup is not in the folder any more" (I585) only where no backup lies in it, and the button that it names leads on in one press
//   node test/folder.prop.ts          FC_RUNS=400 FC_SEED=1 node test/folder.prop.ts
import { slow } from './virtual-clock.ts';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { openBox } from '../portable/index.ts';
import { memoryWorld, type Hooks } from './start.fixture.ts';
import { Device, Paper, Person, SPEC, SPEC2, said, wait, type Call, type Page } from './backup-first.fixture.ts';

const RUNS = Number(process.env.FC_RUNS ?? 40), SEED = process.env.FC_SEED ? Number(process.env.FC_SEED) : (Date.now() ^ (process.pid << 8)) >>> 0;
type How = 'over' | 'again' | 'copy' | 'half';
type Move = { t: 'bring'; k: number; how: How } | { t: 'sync' } | { t: 'back'; d: number; k: number } | { t: 'gone'; d: number } | { t: 'broken'; d: number };
type Op = { t: 'vote'; d: number; c: number; mid?: Move } | { t: 'take' | 'reload'; d: number } | { t: 'setUp'; d: number; pick?: '1' | '2' } | Move;
const D = fc.integer({ min: 0, max: 2 }), K = fc.nat(50), bring: fc.Arbitrary<Move> = fc.record({ t: fc.constant('bring' as const), k: K, how: fc.constantFrom<How>('over', 'over', 'over', 'again', 'again', 'copy', 'half') });
const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 10, arbitrary: fc.record({ t: fc.constant('vote' as const), d: D, c: fc.integer({ min: 0, max: 1 }) }) }, { weight: 3, arbitrary: fc.record({ t: fc.constant('vote' as const), d: D, c: fc.integer({ min: 0, max: 1 }), mid: bring }) },
  { weight: 7, arbitrary: fc.record({ t: fc.constant('take' as const), d: D }) }, { weight: 5, arbitrary: fc.record({ t: fc.constant('setUp' as const), d: D, pick: fc.constantFrom<'1' | '2' | undefined>('1', '2', undefined) }) as fc.Arbitrary<Op> }, { weight: 2, arbitrary: fc.record({ t: fc.constant('reload' as const), d: D }) },
  { weight: 14, arbitrary: bring }, { weight: 4, arbitrary: fc.constant({ t: 'sync' as const }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('back' as const), d: D, k: K }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('gone' as const), d: D }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('broken' as const), d: D }) });

/** taken: of each device, the number of its last text that is in here or was chosen against. */
interface Text { by: number; n: number; name: string; taken: number[]; hashes: string[]; ids: Set<string>; /** The number of the last one of its writer that held a request, or something taken over, that was not there before. */ last: number }
interface Side { d: number; dev: Device; f: Paper; page?: Page; calls: Map<number, Call>; ready: boolean; taken: number[]; /** What a press that did not come to its end may have taken as well. */ maybe: number[]; /** What lay in its folder at some time since the last button that worked. */ seen: Set<string>; told: boolean; /** Every request there was when it said last that two are apart: the answer to that stands for them, whatever was pressed in between (I271). */ knew: Set<string> }
const count = new Map<string, number>(), saw = (k: string) => { count.set(k, (count.get(k) ?? 0) + 1); }, IDS = /#[A-D]\d+#/g, SPECS = [SPEC, SPEC2], TELLS = /press the same button once more|press the backup button once more|went separate ways/;
slow({ ms: 0.05 }); // (as in backup-two.prop.ts: where work costs nothing no file is ever late)
const TIMING = { waitMs: 400, fileMs: 3_000, laterMs: 1_000, retryMs: 25, tidyMs: 5, backupMs: 80 };

async function run(ops: Op[], many: number, route: number): Promise<void> {
  const io = memoryWorld(), p = new Person(io), log: string[] = [], states = new Map<string, string[]>(), went: { d: number; id: string }[] = [], texts = new Map<string, Text>(), dropped = new Set<string>(); let n = 0, code = '', bad = '', copies = 0, done: Promise<unknown> = Promise.resolve();
  /** Which requests each text holds (known only once a request is journaled: its envelope is written before), and which of them had something new. */
  /** What of the other devices is taken over in it, counted by what was new there: to take the same once more is no news. */
  const news = (x: Text) => x.taken.map((n, i) => (i === x.by ? 0 : [...texts.values()].find((y) => y.by === i && y.n === n)?.last ?? n)).join();
  const settle = async () => { await done; const before = new Map<number, Text>(); for (const x of texts.values()) { x.ids = new Set(x.hashes.flatMap((h) => states.get(h) ?? [])); const was = before.get(x.by); x.last = was && [...x.ids].every((y) => was.ids.has(y)) && news(x) === news(was) ? was.last : x.n; before.set(x.by, x); } };
  /** What the program has still to bring. */ let queue: { to: number; name: string; text: string }[] = []; const at = () => `(${log.join('; ')})`, sides: Side[] = []; let middle: (() => void) | undefined;
  const add = (d: number) => {
    const dev = new Device(io), f = new Paper(), s: Side = { d, dev, f, calls: new Map(), ready: false, taken: [], maybe: [], seen: new Set(), told: false, knew: new Set() }, put = dev.journal.put.bind(dev.journal); sides.push(s);
    dev.journal.put = async (e) => { if (e.phase === 'submitting') states.set(e.nextHash!, JSON.stringify(e.nextPrivateState).match(IDS) ?? []); return put(e); };
    f.during = (name) => { const text = f.files.get(name)!; if (text.includes('"try":')) return; for (const x of texts.values()) if (x.name === name && x.by !== d) bad = `b: ${'ABC'[d]} wrote over the file of ${'ABC'[x.by]}`; const x: Text = { by: d, n: [...texts.values()].filter((x) => x.by === d).length + 1, name, taken: [...s.taken], hashes: [], ids: new Set(), last: 0 }; texts.set(text, x); done = done.then(async () => { for (const c of p.codes) x.hashes.push(...JSON.stringify((await openBox(text, c)).payload).match(/[0-9a-f]{64}/g) ?? []); }); for (const o of sides) if (o.d !== d) queue.push({ to: o.d, name, text }); };
    const handle = f.handle.bind(f); f.handle = () => { const h = handle(), remove = h.removeEntry; h.removeEntry = async (name) => { if (texts.has(f.files.get(name) ?? '')) bad = `b: ${'ABC'[d]} took ${name} away`; return remove(name); }; return h; }; return s;
  };
  const page = async (s: Side): Promise<Page> => {
    const hooks: Hooks = { nextState: (cur) => ({ ...cur, votes: cur.votes + 1, log: [...(cur.log ?? []), `#${'ABCD'[s.d]}${++n}#`] }), asked: () => { asked++; middle?.(); middle = undefined; }, beforeSubmit: () => { went.push({ d: s.d, id: `#${'ABCD'[s.d]}${n}#` }); } };
    return s.page ??= await p.open(s.dev, { paper: s.f, hooks, more: { timing: TIMING } });
  };
  let asked = 0; const theirs = (s: Side) => [...s.f.files.values()].map((t) => texts.get(t)).filter((x) => !!x && x.by !== s.d) as Text[], isNew = (x: Text | undefined, s: Side, than: number[]) => !!x && x.by !== s.d && x.last > (than[x.by] ?? 0), fresh = (s: Side, than = s.taken) => theirs(s).filter((x) => isNew(x, s, than)), unread = (s: Side) => [...s.f.files.values()].some((t) => !texts.has(t));
  const merge = (a: number[], b: number[]) => { const out = [...a]; for (const [i, x] of b.entries()) out[i] = Math.max(out[i] ?? 0, x ?? 0); return out; }, all = (s: Side) => theirs(s).reduce((t, x) => { const y = merge(t, x.taken); y[x.by] = Math.max(y[x.by] ?? 0, x.n); return y; }, s.taken);
  const logs = async (s: Side) => { const y = await page(s), out: string[] = []; for (const x of SPECS) out.push(...(((await y.vault.forContract(x.contractAddress).get(x.privateStateId!)) as { log?: string[] } | null)?.log ?? [])); return new Set(out); };
  const inside = (f: Paper) => new Set([...f.files.values()].flatMap((t) => [...texts.get(t)?.ids ?? []]).filter((x) => went.some((y) => y.id === x)));
  const arrived = (s: Side) => { for (const t of s.f.files.values()) s.seen.add(t); };
  const move = (m: Move) => {
    if (m.t === 'bring') { if (!queue.length) return; const i = m.k % queue.length, { to, name, text } = queue[i], s = sides[to]; log.push(`${name.slice(-17, -9)} ${texts.get(text)!.n} to ${'ABC'[to]}, ${m.how}`); saw(`brought: ${m.how}${i ? ', not the first' : ''}`);
      s.f.files.set(m.how === 'copy' ? name.replace('.cgbackup', ` (${++copies}).cgbackup`) : name, m.how === 'half' ? text.slice(0, text.length >> 1) : text); if (m.how === 'over' || m.how === 'copy') queue.splice(i, 1); arrived(s); }
    else if (m.t === 'sync') { log.push('all is brought'); queue = []; const last = new Map<string, [string, number]>(); for (const [t, x] of texts) if (x.n > (last.get(x.name)?.[1] ?? 0)) last.set(x.name, [t, x.n]); for (const s of sides) { for (const [name, [t]] of last) s.f.files.set(name, t); arrived(s); } }
    else { const s = sides[m.d % sides.length], own = [...texts].filter(([, x]) => x.by === s.d); if (!own.length) return; const [t, x] = own[('k' in m ? m.k : 0) % own.length]; log.push(`${'ABC'[s.d]}: ${m.t}`); saw(m.t); if (m.t === 'back') s.f.files.set(x.name, t); else if (m.t === 'gone') s.f.files.delete(own.at(-1)![1].name); else s.f.files.set(x.name.replace('.cgbackup', '-conflict.cgbackup'), t.slice(0, 500)); }
  };
  const heard = (s: Side) => { for (const t of s.page?.texts ?? []) if (TELLS.test(t)) s.told = true; };
  const vote = async (s: Side, c: number, mid?: Move, again = false): Promise<any> => {
    if (!s.ready) return null; const y = await page(s); if (!s.calls.has(c)) { const j = await y.join(SPECS[c]); if (!j.ok) return null; s.calls.set(c, j.contract.callTx as Call); }
    await settle(); const must = fresh(s, s.maybe).length > 0, odd = unread(s), from = went.length, was = asked; middle = mid && (() => { log.push('(in the middle)'); move(mid); });
    let r = await s.calls.get(c)!.vote(`v${n}`); if (r.advice?.code === 'backup-gap') { saw('said: cannot be read'); assert.match(r.advice.text, /cannot be read now/); assert.ok(odd || mid, `d: "cannot be read", and all can: ${at()}`); assert.equal(asked, was); assert.equal(went.length, from); r = await s.calls.get(c)!.vote(`v${n}`); assert.notEqual(r.advice?.code, 'backup-gap', `e: asked twice: ${at()}`); }
    middle = undefined; log.push(`${'ABC'[s.d]} vote ${c}: ${said(r)}`); heard(s); if (must) { saw('stopped: another device went on'); assert.ok(!r.ok && went.length === from && asked === was, `a: it went, or the wallet was asked, beside a file of another device: ${at()}`); }
    if (r.ok) saw('went'); else if (r.advice.code === 'backup-first') { // g
      assert.equal(s.f.files.size, 0, `g: a backup lies there: ${at()}`); assert.match(r.advice.text, /not in it any more.*press the backup button, and choose a folder/); assert.ok(went.length === from && asked === was, `g: it went: ${at()}`); if (again) assert.fail(`g: no way on: ${at()}`); saw('stopped: its folder is empty');
      const b = await setUp(s); assert.ok(b.ok || /changed-elsewhere|backup-parted/.test(b.advice.code), `g: ${b.advice.text} ${at()}`); return vote(s, c, undefined, true);
    } else { assert.match(said(r), /changed-elsewhere|previous-call-open/, at()); if (r.advice.code === 'changed-elsewhere') { await settle(); assert.ok([...s.seen].some((t) => isNew(texts.get(t), s, s.taken)), `d: "another device goes on", and nothing of one came: ${at()}`); if (TELLS.test(r.advice.text)) s.told = true; } } return r;
  };
  const press = async (s: Side, what: string, go: () => Promise<{ ok: boolean; advice: { code: string; text: string } }>, asks?: () => boolean) => {
    heard(s); await settle(); const written = new Set(texts.values()), before = await logs(s), had = [...before].filter((x) => went.some((y) => y.id === x)), readable = fresh(s), odd = unread(s); let r = await go(); if (r.advice.code === 'backup-gap') { assert.ok(odd, `d: ${r.advice.text} ${at()}`); assert.ok(!r.ok); r = await go(); assert.notEqual(r.advice.code, 'backup-gap', at()); }
    const now = await logs(s), there = (await settle(), inside(s.f)), told = s.told || !!asks?.(), t = r.advice.text, where = `${'ABC'[s.d]}: ${t} ${at()}`, lacks = [...there].filter((x) => !now.has(x) && !dropped.has(x)), lost = had.filter((x) => !now.has(x)), kept = () => assert.ok(/did not have is restored/.test(t) || [...now].join() === [...before].join(), `h: something changed (${[...before]} -> ${[...now]}), and it does not say so: ${where}`); log.push(`${'ABC'[s.d]} ${what}: ${r.ok} ${r.advice.code}`);
    if (lost.length) { saw('chose the backup'); assert.ok(told || lost.every((x) => s.knew.has(x)), `h: ${lost} of this device is gone, and nobody was told: ${where}`); } if (told || lost.length) for (const x of [...lost, ...(r.ok ? lacks : [])]) dropped.add(x);
    if (/went separate ways/.test(t) && !r.ok) { saw('said: apart'); assert.ok([...there].some((x) => !now.has(x)) && [...now].some((x) => went.some((y) => y.id === x)), `h: "separate ways" with nothing new there: ${where}`); }
    else if (r.ok && !told && !lost.length) assert.deepEqual(lacks, [], `h: "${r.advice.code}" without ${lacks}: ${where}`);
    if (/goes on with its own data now/.test(t)) { saw('chose this device'); assert.ok(told, `h: nobody was told: ${where}`); kept(); }
    if (!r.ok) kept();
    if (r.advice.code === 'restored') { saw('restored'); assert.ok(now.size > before.size || lost.length || [...now].some((x) => !before.has(x)) || !s.ready || readable.length > 0, `h: "restored", and nothing came: ${where}`); }
    s.maybe = all(s); if (r.ok) { s.taken = all(s); for (const x of texts.values()) if (x.by === s.d && !written.has(x) && [...now].every((y) => x.ids.has(y))) x.taken = [...s.taken]; /* written in this press, after the other one's data came in: it says so */ s.seen = new Set(s.f.files.values()); s.told = false; } if (TELLS.test(t)) s.told = true; if (/went separate ways/.test(t)) s.knew = new Set(went.map((x) => x.id)); assert.equal(bad, '', at()); return r;
  };
  const take = (s: Side) => press(s, 'takes over', async () => { const y = await page(s); if (s.ready) return y.takeOver(); const r = await y.restoreBackup(null, code); if (r.ok) { const b = await y.setUpBackup(); assert.ok(b.ok || /changed-elsewhere|backup-parted/.test(b.advice.code), b.advice.text); s.ready = true; } return r; });
  const setUp = (s: Side, pick?: '1' | '2') => { let q = false; return press(s, `sets up${pick ? ` (${pick})` : ''}`, async () => (await page(s)).setUpBackup(pick ? { showCode: async () => {}, ask: async (x) => { if (!/Type 1 or 2/.test(x)) return null; q = true; saw(`asked, and answered ${pick}`); return pick; } } : {}), () => q); };
  try {
    for (let d = 0; d < many; d++) add(d); const a = await page(sides[0]); code = await p.ready(a); sides[0].ready = true; for (const [c, spec] of SPECS.entries()) assert.ok((await a.joinAsNew(spec, { votes: 0, c, log: [] })).ok); assert.ok((await vote(sides[0], 0)).ok); move({ t: 'sync' });
    for (const o of ops) {
      if (o.t === 'vote') await vote(sides[o.d % many], o.c, o.mid); else if (o.t === 'take') { const s = sides[o.d % many]; if (s.ready || theirs(s).length) await take(s); } else if (o.t === 'setUp') { const s = sides[o.d % many]; if (s.ready) await setUp(s, o.pick); }
      else if (o.t === 'reload') { const s = sides[o.d % many]; s.page?.stop(); s.page = undefined; s.calls.clear(); log.push(`${'ABC'[s.d]} reload`); } else move(o); assert.equal(bad, '', at());
    }
    // e: the program is done
    for (const s of [...sides].reverse()) if (s.ready) {
      await wait(30); move({ t: 'sync' }); let r = await vote(s, 0); for (let i = 0; i < 5 && !r?.ok; i++) { const way = (route + s.d) % 4; await (way === 0 ? take(s) : setUp(s, way === 1 ? undefined : way === 2 ? '1' : '2')); r = await vote(s, 0); if (r?.ok) saw(`way on: ${['takeOver()', 'the backup button', 'the question, 1', 'the question, 2'][way]}, ${i + 1}`); }
      assert.ok(r?.ok, `e: no way on for ${'ABC'[s.d]}: ${at()}`);
    }
    // f: and all of it is in the folder
    await wait(30); move({ t: 'sync' }); await p.allHeld(); const x = add(3); x.f.files = new Map(sides[0].f.files); const r = await take(x), has = await logs(x); assert.ok(r.ok, `f: ${r.advice.text} ${at()}`); assert.deepEqual(went.filter((y) => !has.has(y.id) && !dropped.has(y.id)), [], `f: lost: ${at()}`); assert.equal(bad, '', at());
  } finally { for (const s of sides) s.page?.stop(); }
}
if (process.env.FC_OPS) { const [ops, many, route] = JSON.parse(process.env.FC_OPS); for (let i = 0; i < 3; i++) await run(ops, many, route); console.log('ok this history'); process.exit(0); }
let steps = 0; const t = performance.now();
/** Every second history begins with a second device that went on, and nothing of it brought yet. */
const two: Op[] = [{ t: 'take', d: 1 }, { t: 'vote', d: 1, c: 0 }, { t: 'vote', d: 0, c: 0 }];
/** Histories that were red. I871 (seed -899320759): B is told that the two are apart, and goes on with its own data while A's file is only half there; A goes on, and all of its file comes: that is a question of its own, not one B has answered. */
const FOUND: [Op[], number, number][] = [[[...two, { t: 'sync' }, { t: 'take', d: 1 }, { t: 'setUp', d: 0, pick: '1' }, { t: 'bring', k: 0, how: 'half' }, { t: 'setUp', d: 1, pick: '1' }, { t: 'vote', d: 0, c: 0 }, { t: 'vote', d: 0, c: 0 }, { t: 'bring', k: 0, how: 'over' }, { t: 'sync' }], 2, 0],
  /* I885, I886 (seed 8702): B took A's file over, made while the result of a request was saved and its entry still there; the next file of A had nothing new, and said that it had */
  [[{ t: 'vote', d: 0, c: 1, mid: { t: 'bring', k: 0, how: 'over' } }, { t: 'bring', k: 0, how: 'over' }, { t: 'take', d: 0 }, { t: 'take', d: 1 }, { t: 'sync' }], 2, 0],
  /* I886 (seed 8855): A's page is loaded anew right after its request landed, and A takes over from its own file: only the mark of that request is still there */
  [[...two, { t: 'vote', d: 0, c: 0 }, { t: 'reload', d: 0 }, { t: 'take', d: 0 }, { t: 'sync' }], 2, 0]];
for (const x of FOUND) await run(...x);
try { await fc.assert(fc.asyncProperty(fc.array(op, { minLength: 4, maxLength: 16, size: 'max' }), fc.integer({ min: 2, max: 3 }), fc.nat(3), fc.boolean(), async (list, many, route, late) => { const ops = late ? [...two, ...list] : list; steps += ops.length; await run(ops, many, route); }), { numRuns: RUNS, seed: SEED, endOnFailure: !!process.env.FC_NO_SHRINK }); }
catch (e) { console.error(`FC_SEED=${SEED}`); throw e; }
console.log(`ok two or three devices, a folder each, and a program between them: ${RUNS} histories, ${steps} events (FC_SEED=${SEED}, ${Math.round((performance.now() - t) / 1000)} s): ${[...count].sort().map(([k, v]) => `${k} ${v}`).join(', ')}`);
process.exit(0);
